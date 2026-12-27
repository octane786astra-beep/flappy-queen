// The rules of the game. No drawing, clock, or browser access, so tests can run it directly.
// The head stays at x = 0 and the world moves left. Distances are game units, times are seconds.

export const STEP = 1 / 120
export const WORLD_H = 720
export const GROUND = 624
export const HEAD_R = 29
export const BUILDING_W = 132
export const START_Y = 330

const GRAVITY = 1500
const FLAP = -440
const MAX_FALL = 640
const FIRST_GATE = 560
const SPACING = 330
const EDGE = 78 // smallest visible piece of building
const MAX_DROP = 0.6 // share of the largest change allowed downwards: big drops clip the building above
const CLIMB = 225 // units per second a player can climb without frantic tapping

/** Collision outline. `top[i]` is how far down slice i starts, or -1 if it is empty. */
export interface Shape { top: readonly number[]; solidH: number }
export interface Gate { n: number; x: number; px: number; gapTop: number; gapBottom: number; lower: number; upper: number; passed: boolean }
export type Phase = 'ready' | 'playing' | 'falling' | 'over'
export type GameEvent = 'flap' | 'score' | 'crash' | 'land'
export interface Game {
  phase: Phase; seed: number; rng: number; score: number; distance: number; pDistance: number
  y: number; py: number; vy: number; gates: Gate[]; nextGate: number; lastCentre: number; events: GameEvent[]
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const ramp = (n: number) => Math.min(1, n / 40)
export const speedAt = (score: number) => lerp(190, 245, ramp(score))
export const gapAt = (n: number) => lerp(230, 188, ramp(n))

/** Largest height change into gate n, given the open air before it and the speed at that point. */
export const maxShiftAt = (n: number) => (CLIMB * (SPACING - BUILDING_W - HEAD_R * 2)) / speedAt(n)

/** mulberry32: small, fast, and identical in every browser. */
function random(g: Game): number {
  g.rng = (g.rng + 0x6d2b79f5) | 0
  let t = Math.imul(g.rng ^ (g.rng >>> 15), 1 | g.rng)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function newGame(seed: number, shapes: readonly Shape[], ahead: number): Game {
  const g: Game = { phase: 'ready', seed, rng: seed | 0, score: 0, distance: 0, pDistance: 0, y: START_Y, py: START_Y, vy: 0, gates: [], nextGate: 0, lastCentre: START_Y, events: [] }
  addGates(g, shapes, ahead)
  return g
}

// Always worked out from the total distance, so rounding errors cannot build up differently per device.
const gateX = (g: Game, n: number) => FIRST_GATE + n * SPACING - g.distance

function addGates(g: Game, shapes: readonly Shape[], ahead: number) {
  for (;;) {
    const last = g.gates.at(-1)
    const n = g.nextGate, x = gateX(g, n)
    if (last && x - BUILDING_W > ahead) return
    g.nextGate++
    const half = gapAt(n) / 2
    const centre = clamp(g.lastCentre + Math.min(MAX_DROP, random(g) * 2 - 1) * maxShiftAt(n), EDGE + half, GROUND - EDGE - half)
    const lower = Math.floor(random(g) * shapes.length)
    // Never the same building twice in one gate, unless there is only one.
    const upper = shapes.length > 1 ? (lower + 1 + Math.floor(random(g) * (shapes.length - 1))) % shapes.length : lower
    const gap = { gapTop: centre - half, gapBottom: centre + half }
    g.gates.push({ n, x, px: x, ...gap, lower, upper, passed: false })
    g.lastCentre = centre
  }
}

export function flap(g: Game) {
  if (g.phase === 'ready') g.phase = 'playing'
  if (g.phase !== 'playing') return
  g.vy = FLAP
  g.events.push('flap')
}

export function step(g: Game, shapes: readonly Shape[], ahead: number) {
  g.py = g.y
  g.pDistance = g.distance
  for (const o of g.gates) o.px = o.x
  if (g.phase === 'ready' || g.phase === 'over') return

  g.vy = Math.min(MAX_FALL, g.vy + GRAVITY * STEP)
  g.y += g.vy * STEP
  if (g.y < HEAD_R) { g.y = HEAD_R; g.vy = Math.max(0, g.vy) }

  if (g.phase === 'playing') {
    g.distance += speedAt(g.score) * STEP
    for (const o of g.gates) {
      o.x = gateX(g, o.n)
      if (!o.passed && o.x <= 0) { o.passed = true; g.score++; g.events.push('score') }
    }
    if (g.gates[0] && g.gates[0].x < -900) g.gates.shift()
    addGates(g, shapes, ahead)
    if (hitsAnything(g, shapes)) {
      g.phase = 'falling'
      g.vy = -330
      g.events.push('crash')
      return
    }
  }

  if (g.y >= GROUND - HEAD_R) {
    g.y = GROUND - HEAD_R
    if (g.phase === 'playing') g.events.push('crash')
    g.vy = 0
    g.phase = 'over'
    g.events.push('land')
  }
}

const hitsAnything = (g: Game, shapes: readonly Shape[]) => g.gates.some((o) =>
  Math.abs(o.x) < BUILDING_W / 2 + HEAD_R &&
  (hitsColumn(-o.x, g.y - o.gapBottom, shapes[o.lower]!) || hitsColumn(-o.x, o.gapTop - g.y, shapes[o.upper]!)))

/** Circle against a traced outline. (cx, cy) is relative to the column's top centre, with cy growing into it. */
export function hitsColumn(cx: number, cy: number, shape: Shape): boolean {
  const w = BUILDING_W / shape.top.length
  const r = HEAD_R - 2 // slightly forgiving, so stray curls do not count
  for (let i = 0; i < shape.top.length; i++) {
    const inStand = Math.abs((i + 0.5) * w - BUILDING_W / 2) < BUILDING_W * 0.42
    const traced = shape.top[i]!
    const top = traced >= 0 ? traced : inStand ? shape.solidH : -1
    if (top < 0) continue
    const left = i * w - BUILDING_W / 2
    const dx = cx - clamp(cx, left, left + w)
    const dy = Math.max(0, top - cy)
    if (dx * dx + dy * dy < r * r) return true
  }
  return false
}
