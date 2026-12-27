// The soundtrack plus a few synthesised effects. Every call is safe before audio is unlocked, or if it never is.

let ctx: AudioContext | null = null
let out: GainNode | null = null
let noise: AudioBuffer | null = null
let muted = false

// The track plays its intro once, then repeats this section (seconds). The seam is blended in the file itself.
const LOOP_START = 8.3, LOOP_END = 51.57138
let track: AudioBuffer | null = null
let player: AudioBufferSourceNode | null = null
let volume: GainNode | null = null
let meter: AnalyserNode | null = null
let levels: Uint8Array<ArrayBuffer> | null = null
let rate = 0
let quietest = 0, loudest = 0

export function unlock() {
  try {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: 'interactive' })
      out = ctx.createGain()
      out.gain.value = muted ? 0 : 0.5
      const limiter = ctx.createDynamicsCompressor()
      out.connect(limiter).connect(ctx.destination)
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      startTrack()
    }
    // iOS adds an "interrupted" state after calls and tab switches; resume covers that too.
    if (ctx.state !== 'running' && !document.hidden) void ctx.resume().catch(() => {})
  } catch { ctx = null }
}

/** Android keeps playing audio from hidden tabs, so stop the whole audio system there. */
export function sleep() {
  rate = 0 // or the music would blurt out at full speed on return
  if (player && volume) { player.playbackRate.value = 0; volume.gain.value = 0 }
  void ctx?.suspend().catch(() => {})
}

/** Download and decode ahead of the first tap. The game never waits for this. */
export async function loadTrack(url: string) {
  // The single-file preview embeds the track, and its page may not fetch anything.
  const data = url.startsWith('data:') ? Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer : await fetch(url).then((r) => { if (!r.ok) throw new Error(`Track: ${r.status}`); return r.arrayBuffer() })
  track = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(data)
  startTrack()
}

function startTrack() {
  if (!ctx || !out || !track || player) return
  volume = ctx.createGain()
  volume.gain.value = 0
  meter = ctx.createAnalyser()
  meter.fftSize = 512
  meter.smoothingTimeConstant = 0.35
  meter.minDecibels = -70
  meter.maxDecibels = -4 // the default clips on a loud track
  levels = new Uint8Array(meter.frequencyBinCount)
  player = ctx.createBufferSource()
  player.buffer = track
  player.loop = true
  player.loopStart = LOOP_START
  player.loopEnd = LOOP_END
  player.playbackRate.value = 0
  player.connect(volume).connect(out)
  player.connect(meter)
  player.start()
}

/** Music speed for a height from 0 (ground) to 1 (top of the sky). Equal steps in height sound like equal steps in pitch. */
export const rateAt = (height: number, low: number, high: number) => low * (high / low) ** Math.min(1, Math.max(0, height))

/** Call every frame. A target of 0 winds down like a record being stopped. Returns the current speed. */
export function followRate(target: number, dt: number): number {
  // Slow enough to smooth out single flaps, quick enough to feel tied to her height.
  rate += (target - rate) * (1 - Math.exp(-dt / (target === 0 ? 0.26 : 0.2)))
  if (target === 0 && rate < 0.02) rate = 0
  if (player && volume) {
    player.playbackRate.value = rate
    volume.gain.value = Math.min(1, rate / 0.5) * 0.8
  }
  return rate
}

/** How hard the bass is hitting right now, 0 to 1. */
export function bass(): number {
  if (!meter || !levels || !ctx || ctx.state !== 'running' || rate < 0.1) return 0
  meter.getByteFrequencyData(levels)
  const now = (levels[0]! + levels[1]! + levels[2]!) / 765
  // Compare with the recent range, so beats stand out at any speed or volume.
  quietest = now < quietest ? now : quietest + (now - quietest) * 0.015
  loudest = now > loudest ? now : loudest + (now - loudest) * 0.015
  return Math.min(1, Math.max(0, (now - quietest) / Math.max(0.08, loudest - quietest) - 0.35) / 0.65)
}

export const status = () => ({ state: ctx?.state ?? 'none', loaded: track !== null, playing: player !== null, rate, volume: volume?.gain.value ?? 0 })

export function setMute(m: boolean) {
  muted = m
  if (ctx && out) out.gain.setTargetAtTime(m ? 0 : 0.5, ctx.currentTime, 0.015)
}

const ready = () => (ctx && out && ctx.state === 'running' ? { ctx, out } : null)

function tone(type: OscillatorType, from: number, to: number, length: number, volume: number) {
  const a = ready()
  if (!a) return
  const t = a.ctx.currentTime
  const osc = a.ctx.createOscillator(), gain = a.ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + length)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(gain).connect(a.out)
  osc.start(t)
  osc.stop(t + length + 0.02)
}

function hiss(freq: number, length: number, volume: number) {
  const a = ready()
  if (!a || !noise) return
  const t = a.ctx.currentTime
  const src = a.ctx.createBufferSource(), filter = a.ctx.createBiquadFilter(), gain = a.ctx.createGain()
  src.buffer = noise
  src.playbackRate.value = 0.9 + Math.random() * 0.2
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(freq, t)
  filter.frequency.exponentialRampToValueAtTime(freq * 0.5, t + length)
  gain.gain.setValueAtTime(volume, t)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  src.connect(filter).connect(gain).connect(a.out)
  src.start(t, 0, length)
}

// Effects are mostly unpitched, because the music's key moves with her height.
export const playFlap = () => hiss(1500 + Math.random() * 300, 0.09, 0.26)
export const playScore = () => { hiss(3600, 0.05, 0.4); hiss(1900, 0.09, 0.22) }
export const playNewFace = () => { tone('triangle', 420, 1260, 0.22, 0.22); hiss(4200, 0.25, 0.25) }
export const playCrash = () => { hiss(700, 0.25, 0.9); tone('triangle', 200, 55, 0.28, 0.8) }
export const playLand = () => tone('sine', 120, 48, 0.16, 0.7)
