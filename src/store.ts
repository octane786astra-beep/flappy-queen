// localStorage throws in some private modes, so fall back to memory.
const memory = new Map<string, string>()
const read = (k: string) => { try { return localStorage.getItem(k) ?? memory.get(k) ?? null } catch { return memory.get(k) ?? null } }
const write = (k: string, v: string) => { memory.set(k, v); try { localStorage.setItem(k, v) } catch { /* kept in memory */ } }

export const getBest = () => { const n = Number(read('fb-best')); return Number.isSafeInteger(n) && n > 0 ? n : 0 }
export const setBest = (n: number) => write('fb-best', String(n))
export const getMuted = () => read('fb-muted') === '1'
export const setMuted = (m: boolean) => write('fb-muted', m ? '1' : '0')
