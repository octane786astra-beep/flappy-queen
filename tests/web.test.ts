import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { rateAt } from '../src/audio.ts'
import { challengeUrl, readChallenge } from '../src/challenge.ts'
import { config } from '../src/config.ts'
import * as store from '../src/store.ts'

test('challenge links survive a round trip', () => {
  for (const c of [{ beat: 1, seed: 0 }, { beat: 9999, seed: 4294967295 }]) assert.deepEqual(readChallenge(new URL(challengeUrl('https://x.test/?a=1#z', c)).search), c)
})
test('tampered challenge links are ignored', () => {
  for (const q of ['', '?beat=5', '?seed=5', '?beat=NaN&seed=1', '?beat=-4&seed=1', '?beat=1e9&seed=1', '?beat=0&seed=1', '?beat=99999&seed=1', '?beat=5&seed=4294967296', '?beat=<img onerror=alert(1)>&seed=1', '?beat=5.5&seed=1', '?beat=%00&seed=%FF', '?beat=٣&seed=1']) assert.equal(readChallenge(q), null, q)
})
test('music is slowest on the ground, fastest at the top, and always rises with height', () => {
  const { low, high } = config.music, speeds = Array.from({ length: 101 }, (_, i) => rateAt(i / 100, low, high))
  assert.equal(speeds[0], low)
  assert.ok(Math.abs(speeds[100]! - high) < 1e-9)
  for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i]! > speeds[i - 1]!)
  assert.equal(rateAt(-5, low, high), low, 'below the ground')
  assert.ok(Math.abs(rateAt(9, low, high) - high) < 1e-9, 'above the sky')
  assert.ok(Math.abs(speeds[50]! - 1) < 0.05, 'near original speed in the middle')
})
test('every face named in the config exists, in rising order from zero', () => {
  const { faces } = JSON.parse(readFileSync(new URL('../src/assets/manifest.json', import.meta.url), 'utf8'))
  for (const id of [config.crashFace, ...config.stages.map((s) => s.face)]) assert.ok(faces[id], id)
  assert.equal(config.stages[0]!.at, 0)
  for (let i = 1; i < config.stages.length; i++) assert.ok(config.stages[i]!.at > config.stages[i - 1]!.at)
})
test('scores work when storage is blocked or corrupted', () => {
  const fake = (getItem: () => string | null, setItem: () => void) => Object.defineProperty(globalThis, 'localStorage', { value: { getItem, setItem }, configurable: true })
  const blocked = () => { throw new Error('denied') }
  fake(blocked, blocked)
  store.setBest(12)
  assert.equal(store.getBest(), 12)
  for (const bad of ['abc', '-5', 'Infinity', '1.5', '']) { fake(() => bad, () => {}); assert.equal(store.getBest(), 0, bad) }
})
