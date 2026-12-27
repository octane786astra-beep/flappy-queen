import { STEP } from './sim.ts'

/**
 * Converts uneven screen refreshes into evenly sized simulation steps.
 * `advance` returns how far we are between the last two steps, for smooth drawing.
 */
export class Clock {
  private last = -1
  private debt = 0
  reset() { this.last = -1; this.debt = 0 }
  advance(nowMs: number, run: () => void): { alpha: number; dt: number } {
    if (this.last < 0) this.last = nowMs
    // Cap long pauses: better to slow down briefly than to jump through a building.
    const dt = Math.min(0.1, Math.max(0, (nowMs - this.last) / 1000))
    this.last = nowMs
    this.debt += dt
    while (this.debt >= STEP) { run(); this.debt -= STEP }
    return { alpha: this.debt / STEP, dt }
  }
}
