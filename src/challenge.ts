export interface Challenge { beat: number; seed: number }

const integer = (v: string | null, max: number) => {
  if (v === null || !/^\d{1,10}$/.test(v)) return null
  const n = Number(v)
  return n <= max ? n : null
}

/** Links come from strangers' clipboards: accept plain whole numbers only. */
export function readChallenge(search: string): Challenge | null {
  const q = new URLSearchParams(search)
  const beat = integer(q.get('beat'), 9999), seed = integer(q.get('seed'), 0xffffffff)
  return beat === null || seed === null || beat < 1 ? null : { beat, seed }
}

export function challengeUrl(base: string, c: Challenge): string {
  const u = new URL(base)
  u.search = new URLSearchParams({ beat: String(c.beat), seed: String(c.seed >>> 0) }).toString()
  u.hash = ''
  return u.toString()
}
