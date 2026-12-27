import './style.css'
import * as audio from './audio.ts'
import { challengeUrl, readChallenge } from './challenge.ts'
import { config } from './config.ts'
import { Clock } from './loop.ts'
import manifest from './assets/manifest.json'
import trackUrl from './assets/track.mp3?url'
import { Renderer, faceUrl } from './render.ts'
import { BUILDING_W, GROUND, HEAD_R, flap, newGame, step, type Game } from './sim.ts'
import * as store from './store.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const ui = { score: $('score'), toast: $('toast'), start: $('start'), pause: $('pause'), card: $('card'), dare: $('dare'), mute: $('mute'), link: $<HTMLInputElement>('link'), again: $<HTMLButtonElement>('again') }

const canvas = $<HTMLCanvasElement>('game')
const view = new Renderer(canvas)
const clock = new Clock()
const shapes = manifest.buildings
const challenge = readChallenge(location.search)
const freshSeed = () => challenge?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!

let game: Game
let paused = false
let queued = 0 // taps waiting for the next simulation step
let freeze = 0 // brief hold on impact, so the crash registers
let lockedUntil = 0
let cardTimer = 0
let toastTimer = 0
let oldBest = 0 // before this run
let culprit = '' // what she hit, for the score card
let muted = store.getMuted()

function buildTitle() {
  const paper = ['#fff9ec', '#f7b32b', '#ee5340', '#fff9ec', '#3f7fc1', '#f39bbf', '#1f2a44']
  let n = 0
  for (const word of config.title) {
    const row = document.createElement('span')
    for (const letter of word) {
      const b = document.createElement('b'), bg = paper[(n * 3 + 1) % paper.length]!
      b.textContent = letter
      b.style.background = bg
      b.style.color = bg === '#3f7fc1' || bg === '#1f2a44' || bg === '#ee5340' ? '#fff9ec' : '#1f2a44'
      b.style.setProperty('--r', `${[-5, 3, -2, 5, -4, 2, 4][n % 7]}deg`)
      b.style.setProperty('--y', `${[0, 5, -4, 3, -2][n % 5]}%`)
      b.style.setProperty('--d', `${n * 35}ms`)
      row.append(b)
      n++
    }
    $('title').append(row)
  }
}

const stageFor = (score: number) => config.stages.findLast((s) => score >= s.at) ?? config.stages[0]!

/** Every face as a little sticker, with the ones not reached yet left as silhouettes. */
function drawFaces(best: number) {
  $('faces').replaceChildren(...config.stages.map((s) => {
    const img = new Image()
    img.src = faceUrl(s.face)
    img.alt = best >= s.at ? s.say || 'Starting face' : `Locked until ${s.at} points`
    img.className = best >= s.at ? '' : 'locked'
    return img
  }))
  const next = config.stages.find((s) => s.at > best)
  $('caption').textContent = next ? `Reach ${next.at} to unlock the next face.` : 'You have unlocked every face.'
}

function toast(text: string, ms = 1900) {
  ui.toast.textContent = text
  ui.toast.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => ui.toast.classList.remove('show'), ms)
}

function reset(first = false) {
  clearTimeout(cardTimer)
  if (rebake) { rebake = false; view.resize() }
  oldBest = store.getBest()
  game = newGame(freshSeed(), shapes, view.ahead)
  view.newRun()
  view.setFace(stageFor(0).face, true)
  clock.reset()
  queued = 0
  freeze = 0
  ui.card.hidden = true
  ui.link.hidden = true
  ui.start.hidden = false
  ui.score.hidden = true
  ui.toast.classList.remove('show')
  if (!first) { ui.start.classList.add('again'); ui.again.blur() }
}

function press() {
  const now = performance.now()
  if (now < lockedUntil) {
    // Still tapping from the crash: keep the score card up until the tapping stops.
    if (game.phase === 'over') lockedUntil = Math.max(lockedUntil, now + 400)
    return
  }
  if (paused) { paused = false; ui.pause.hidden = true; clock.reset() }
  if (game.phase === 'over') return reset()
  if (game.phase === 'ready') { ui.start.hidden = true; ui.score.hidden = false; ui.score.textContent = '0' }
  queued = Math.min(queued + 1, 2)
}

function pause() {
  if (game?.phase !== 'playing' || paused) return
  paused = true
  queued = 0
  ui.pause.hidden = false
}

function tick() {
  if (freeze > 0) { freeze--; game.py = game.y; game.pDistance = game.distance; for (const g of game.gates) g.px = g.x; return }
  while (queued > 0) { queued--; flap(game) }
  step(game, shapes, view.ahead)
  for (const e of game.events) {
    if (e === 'flap') { audio.playFlap(); view.onFlap(game.y) }
    if (e === 'score') onScore()
    if (e === 'crash') { nameCulprit(); clearTimeout(toastTimer); ui.toast.classList.remove('show'); audio.playCrash(); view.onCrash(game.y); view.setFace(config.crashFace); freeze = 10; lockedUntil = Infinity; navigator.vibrate?.(40) }
    if (e === 'land') { audio.playLand(); view.onLand(); lockedUntil = performance.now() + 1050; cardTimer = window.setTimeout(showCard, 320) }
  }
  game.events.length = 0
}

function nameCulprit() {
  const gate = game.gates.find((o) => Math.abs(o.x) < BUILDING_W / 2 + HEAD_R)
  const hit = gate && manifest.buildings[game.y > (gate.gapTop + gate.gapBottom) / 2 ? gate.lower : gate.upper]
  culprit = !hit || game.y >= GROUND - HEAD_R ? config.hitGround : config.crashInto[hit.id] ?? ''
}

function onScore() {
  const n = game.score
  ui.score.textContent = String(n)
  ui.score.classList.remove('pop')
  void ui.score.offsetWidth // restart the animation
  ui.score.classList.add('pop')
  audio.playScore()
  view.onScore(game.y)
  if (n > store.getBest()) store.setBest(n) // straight away, in case the phone closes the tab
  const stage = stageFor(n)
  const beaten = challenge !== null && n === challenge.beat + 1
  if (stage.at === n) {
    view.setFace(stage.face)
    view.burst(game.y)
    audio.playNewFace()
    const last = stage === config.stages.at(-1)
    toast(beaten ? `You beat ${challenge.beat}! ${stage.say}` : stage.say, last ? 4200 : 1700)
    if (last || beaten) view.celebrate()
  } else if (beaten) { toast(`You beat ${challenge.beat}!`); view.celebrate() }
}

function showCard() {
  if (game.phase !== 'over') return
  const { score } = game, old = oldBest
  const lines = config.crashLines
  $('line').textContent = challenge
    ? score > challenge.beat ? `You beat ${challenge.beat}. Send it back.` : `${challenge.beat + 1 - score} more to win the challenge.`
    : score > old && old > 0 ? 'New best score!' : culprit || (lines[Math.floor(Math.random() * lines.length)] ?? 'Ouch.')
  $('final').textContent = String(score)
  $('best').textContent = String(Math.max(score, old))
  // The single-file preview has no address of its own to share.
  $('share').hidden = score === 0 || import.meta.env.MODE === 'preview'
  drawFaces(Math.max(score, old))
  ui.score.hidden = true
  ui.card.hidden = false
  focusAgain()
}

/** Only once tapping has stopped, or the space bar would press the button by accident. */
function focusAgain() {
  if (ui.card.hidden) return
  const wait = lockedUntil - performance.now()
  if (wait > 0) setTimeout(focusAgain, wait + 10)
  else ui.again.focus({ preventScroll: true })
}

async function share() {
  const url = challengeUrl(location.href, { beat: game.score, seed: game.seed })
  const text = `I scored ${game.score} in ${config.title.join(' ')}. Same buildings, your turn.`
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: config.title.join(' '), text, url }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Challenge link copied') } catch { ui.link.value = url; ui.link.hidden = false; ui.link.select() }
}

function toggleMute() {
  muted = !muted
  store.setMuted(muted)
  audio.setMute(muted)
  ui.mute.setAttribute('aria-pressed', String(muted))
}

/** If frames are slow, try a lower resolution once. Undo it if it did not help (e.g. low-power mode). */
let rebake = false // applied between runs, because redrawing every sprite takes a moment
const watch = { frames: 0, time: 0, before: 0, state: 'measure' as 'measure' | 'compare' | 'done' }
function watchSpeed(dt: number) {
  if (rebake || watch.state === 'done' || game.phase !== 'playing' || dt >= 0.1) return
  watch.frames++
  watch.time += dt
  if (watch.frames < 150) return
  const average = watch.time / watch.frames
  watch.frames = watch.time = 0
  if (watch.state === 'measure') {
    if (average < 0.0195 || devicePixelRatio <= 1) return
    watch.before = average
    watch.state = 'compare'
    view.quality = 1.25
  } else {
    watch.state = 'done'
    if (average < watch.before * 0.85) return
    view.quality = 2
  }
  rebake = true
}

/** Low is slow, high is fast. Crashing or pausing stops the record; the start screen idles gently. */
function musicTarget() {
  if (paused || game.phase === 'falling' || game.phase === 'over') return 0
  const height = game.phase === 'ready' ? 0.3 : 1 - (game.y - HEAD_R) / (GROUND - HEAD_R * 2)
  return audio.rateAt(height, config.music.low, config.music.high)
}

let lastFrame = 0
let resized = false
function frame(now: number) {
  requestAnimationFrame(frame)
  // Resizing clears the canvas, so it has to happen just before drawing or the screen flashes black.
  if (resized) { resized = false; view.resize() }
  const rate = audio.followRate(musicTarget(), Math.min(0.1, Math.max(0, (now - lastFrame) / 1000)))
  lastFrame = now
  if (paused) { view.draw(game, 1, 0); return }
  const { alpha, dt } = clock.advance(now, tick)
  watchSpeed(dt)
  view.draw(game, alpha, dt, rate, audio.bass())
}

const onButton = (e: Event) => e.target instanceof Element && e.target.closest('button, input, #card') !== null

function listen() {
  addEventListener('pointerdown', (e) => { audio.unlock(); if (e.button === 0 && !onButton(e)) press() })
  // Safari only counts the end of a touch as permission to play sound.
  for (const type of ['pointerup', 'touchend', 'click']) addEventListener(type, () => audio.unlock(), { passive: true })
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'KeyM' && !e.repeat) return toggleMute()
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) return pause()
    if (!['Space', 'ArrowUp', 'KeyW'].includes(e.code)) return
    if (e.target instanceof HTMLButtonElement) { if (e.repeat) e.preventDefault(); return }
    e.preventDefault()
    audio.unlock()
    if (!e.repeat) press()
  })
  addEventListener('contextmenu', (e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault() })
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); audio.sleep() } else { resized = true; clock.reset(); audio.unlock() } })
  addEventListener('blur', pause)
  addEventListener('pagehide', audio.sleep)
  addEventListener('resize', () => { resized = true })
  // Android can clear graphics memory while the game is in the background, so sprites are redrawn on return.
  canvas.addEventListener('contextrestored', () => { resized = true })
  screen.orientation?.addEventListener('change', pause)
  ui.again.addEventListener('click', () => { if (performance.now() >= lockedUntil) reset() })
  $('share').addEventListener('click', () => void share())
  ui.mute.addEventListener('click', () => { toggleMute(); ui.mute.blur() })
}

/** Mobile data drops out, so try a few times. The game is playable throughout. */
function loadMusic(tries = 3) {
  audio.loadTrack(trackUrl).catch((e) => { console.warn('No music yet:', e); if (tries > 0) setTimeout(() => loadMusic(tries - 1), 4000) })
}

async function boot() {
  buildTitle()
  $('friend').textContent = config.friendName
  if (challenge) { ui.dare.hidden = false; ui.dare.textContent = `Score to beat: ${challenge.beat}` }
  audio.setMute(muted)
  ui.mute.setAttribute('aria-pressed', String(muted))
  document.body.classList.add('loading')
  ui.start.hidden = false
  await Promise.all([view.load(), document.fonts.load('40px Bowlby'), document.fonts.load('600 17px Schibsted')])
  document.body.classList.remove('loading')
  reset(true)
  canvas.hidden = false
  listen()
  requestAnimationFrame(frame)
  loadMusic()
}

// Lets tests drive the real game. Removed from production builds.
if (import.meta.env.DEV) Object.assign(window, { __game: { get state() { return game }, view, press, audio: audio.status, bass: audio.bass } })

boot().catch((e) => {
  console.error(e)
  ui.toast.textContent = 'The game could not load. Check your connection and refresh.'
  ui.toast.classList.add('show')
})
