import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Clock } from '../src/loop.ts'
import { BUILDING_W, GROUND, HEAD_R, STEP, WORLD_H, flap, gapAt, hitsColumn, maxShiftAt, newGame, step, type Game, type Shape } from '../src/sim.ts'

const { buildings } = JSON.parse(readFileSync(new URL('../src/assets/manifest.json', import.meta.url), 'utf8')) as { buildings: Shape[] }
const block: Shape = { top: Array(24).fill(0), solidH: 300 }
const AHEAD = 700

/** Aims for the next gap. Each tap lands up to `lateBy` steps after it was intended, at random. */
function bot(seed: number, shapes: Shape[], target: number, lateBy = 0, ahead = AHEAD): Game {
  const g = newGame(seed, shapes, ahead)
  let noise = seed, wait = -1
  flap(g)
  while (g.phase === 'playing' && g.score < target) {
    const next = g.gates.find((o) => o.x > -(BUILDING_W / 2 + HEAD_R))!
    const t = (lateBy / 2) * STEP, y = g.y + g.vy * t + 750 * t * t
    if (wait < 0 && y > next.gapBottom - HEAD_R - 26 && g.vy > -100) {
      noise = (Math.imul(noise, 1103515245) + 12345) >>> 0
      wait = lateBy ? (noise >>> 16) % (lateBy + 1) : 0
    }
    if (wait >= 0 && wait-- === 0) flap(g)
    step(g, shapes, ahead)
    g.events.length = 0
  }
  return g
}

test('every course is beatable: a bot passes 6,000 gates without a crash', () => {
  for (let seed = 1; seed <= 60; seed++) assert.equal(bot(seed, buildings, 100).score, 100, `seed ${seed}`)
})
test('still beatable when every building is a full solid block', () => {
  for (let seed = 1; seed <= 60; seed++) assert.equal(bot(seed * 977, [block], 100).score, 100, `seed ${seed * 977}`)
})
test('beatable with sloppy timing: taps up to 67 ms late', () => {
  for (let seed = 1; seed <= 60; seed++) assert.equal(bot(seed * 31, buildings, 100, 8).score, 100, `seed ${seed * 31}`)
})
test('gaps always stay on screen, wide enough, and reachable', () => {
  const g = newGame(42, buildings, 330 * 5000)
  assert.ok(g.gates.length > 4900)
  let last: number | null = null
  for (const o of g.gates) {
    const c = (o.gapTop + o.gapBottom) / 2
    assert.ok(o.gapTop > 60 && o.gapBottom < GROUND - 60)
    assert.ok(Math.abs(o.gapBottom - o.gapTop - gapAt(o.n)) < 1e-6)
    if (last !== null) assert.ok(Math.abs(c - last) <= maxShiftAt(o.n) + 1e-6)
    assert.notEqual(o.lower, o.upper)
    last = c
  }
})
test('same seed gives the same course on any screen width', () => {
  const run = (ahead: number) => { const g = bot(7, buildings, 60, 0, ahead); return [g.y, g.distance, ...g.gates.slice(0, 3).flatMap((o) => [o.n, o.x, o.gapTop])] }
  assert.deepEqual(run(300), run(4000))
})
test('identical play at 24, 30, 60, 90, 120, 144 and 240 Hz, and with uneven frames', () => {
  const run = (frameMs: () => number) => {
    const g = newGame(5, buildings, AHEAD), clock = new Clock()
    let now = 0, steps = 0
    clock.advance(0, () => {})
    while (steps < 480) clock.advance(now += frameMs(), () => { if (steps < 480) { if (steps % 66 === 0) flap(g); step(g, buildings, AHEAD); steps++ } })
    return [g.y, g.distance, g.score]
  }
  const reference = run(() => 1000 / 120)
  for (const hz of [24, 30, 60, 90, 144, 240]) assert.deepEqual(run(() => 1000 / hz), reference, `${hz} Hz`)
  let k = 0
  assert.deepEqual(run(() => 3 + ((k += 37) % 60)), reference)
})
test('speed in real time does not depend on refresh rate', () => {
  for (const hz of [30, 60, 144]) {
    const clock = new Clock()
    let steps = 0
    for (let i = 0; i <= hz * 10; i++) clock.advance((i * 1000) / hz, () => steps++)
    assert.ok(Math.abs(steps - 1200) <= 1, `${hz} Hz ran ${steps}`)
  }
})
test('a ten-minute pause or a clock running backwards cannot teleport the player', () => {
  const clock = new Clock()
  let steps = 0
  clock.advance(0, () => steps++)
  clock.advance(600_000, () => steps++)
  assert.ok(steps <= 12)
  clock.advance(1000, () => steps++)
  assert.ok(steps <= 12)
})
test('cannot fly over the buildings, and tapping wildly stays in bounds', () => {
  const g = newGame(3, buildings, AHEAD)
  for (let i = 0; i < 2000 && g.phase !== 'over'; i++) { flap(g); step(g, buildings, AHEAD); assert.ok(g.y >= HEAD_R && g.y <= WORLD_H && Number.isFinite(g.y)) }
  assert.equal(g.phase, 'over')
  assert.equal(g.score, 0)
})
test('doing nothing ends the run with exactly one crash and one landing', () => {
  const g = newGame(3, buildings, AHEAD), seen: string[] = []
  flap(g)
  for (let i = 0; i < 1000; i++) { step(g, buildings, AHEAD); seen.push(...g.events.splice(0)); if (g.phase !== 'playing') flap(g) }
  assert.deepEqual(seen, ['flap', 'crash', 'land'])
})
test('collision follows the outline: empty corners are safe, solid parts are not', () => {
  const spire: Shape = { top: Array.from({ length: 24 }, (_, i) => (i === 11 || i === 12 ? 0 : i < 4 || i > 19 ? -1 : 150)), solidH: 200 }
  assert.equal(hitsColumn(-50, 40, spire), false)
  assert.equal(hitsColumn(0, 10, spire), true)
  assert.equal(hitsColumn(-30, 160, spire), true)
  assert.equal(hitsColumn(-50, 260, spire), true, 'plain floors below a short building are solid')
  assert.equal(hitsColumn(0, -HEAD_R - 1, block), false)
})
test('no passing through walls at top speed', () => {
  for (let y = 0; y < GROUND; y += 7) assert.equal(hitsColumn(-BUILDING_W / 2 - 5, y, block), true)
})
