import { config } from './config.ts'
import manifest from './assets/manifest.json'
import { BUILDING_W, GROUND, WORLD_H, speedAt, type Game } from './sim.ts'

type Bitmap = HTMLCanvasElement
interface Face { file: string; w: number; h: number; cx: number; cy: number; size: number; hat: { x: number; y: number; angle: number } }
interface Scrap { x: number; y: number; vx: number; vy: number; spin: number; angle: number; life: number; size: number; colour: string }

const PAPER = '#fff9ec'
const CONFETTI = ['#ee5340', '#f7b32b', '#3fa77c', '#f39bbf', '#3f7fc1', PAPER]
/** The sky moves through a day: morning, afternoon, sunset, night. */
const SKIES = [[143, 211, 232], [250, 205, 98], [244, 139, 112], [45, 62, 112]] as const
const FACES: Record<string, Face> = manifest.faces
/** A mistyped name in config.ts falls back to the first picture instead of crashing. */
const known = (id: string) => (FACES[id] ? id : Object.keys(FACES)[0]!)

const urls = import.meta.glob('./assets/generated/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

export const faceUrl = (id: string) => urls[`./assets/generated/${FACES[known(id)]!.file}`]!

async function loadImage(file: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = urls[`./assets/generated/${file}`]!
  await img.decode()
  return img
}

function sheet(w: number, h: number): [Bitmap, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w))
  c.height = Math.max(1, Math.ceil(h))
  return [c, c.getContext('2d')!]
}

export class Renderer {
  /** Extra resolution for sharp screens. Lowered automatically on slow devices. */
  quality = 2
  headX = 110
  viewW = 400
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private s = 1 // screen pixels per game unit
  private offY = 0
  private viewH = WORLD_H
  private faceArt = {} as Record<string, HTMLImageElement>
  private heads = {} as Record<string, Bitmap>
  private face = known(config.stages[0]!.face)
  private nextFace = this.face
  private flip = 1
  private record!: Bitmap
  private recordAngle = 0
  private beat = 0
  /** The hat, once a crash has knocked it off. */
  private loose: { x: number; y: number; vy: number; angle: number } | null = null
  private art: HTMLImageElement[] = []
  private columns: Bitmap[] = []
  private dots!: Bitmap
  private skyline!: Bitmap
  private hills!: Bitmap
  private ground!: Bitmap
  private sun!: Bitmap
  private moon!: Bitmap
  private cloud!: Bitmap
  private wing!: Bitmap
  private hat!: Bitmap

  private scraps: Scrap[] = []
  private time = 0
  private drift = 0
  private popUp = 0
  private warm = 0
  private sky = 0
  private angle = 0
  private stretch = 0
  private stretchV = 0
  private hatLag = 0
  private wingBeat = 1
  private shake = 0
  private flash = 0

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })!
  }

  async load() {
    const ids = Object.keys(FACES)
    const [faces, art] = await Promise.all([
      Promise.all(ids.map((id) => loadImage(FACES[id]!.file))),
      Promise.all(manifest.buildings.map((b) => loadImage(b.file))),
    ])
    ids.forEach((id, i) => { this.faceArt[id] = faces[i]! })
    this.art = art
    this.resize()
  }

  /** How far to the right the world must exist. */
  get ahead() { return this.viewW - this.headX + 120 }

  resize() {
    const cssW = Math.max(1, innerWidth), cssH = Math.max(1, innerHeight)
    const dpr = Math.min(devicePixelRatio || 1, this.quality, 3840 / Math.max(cssW, cssH))
    this.canvas.width = Math.round(cssW * dpr)
    this.canvas.height = Math.round(cssH * dpr)
    this.s = Math.min(cssH / WORLD_H, cssW / 360) * dpr
    this.viewW = this.canvas.width / this.s
    this.viewH = this.canvas.height / this.s
    this.offY = Math.min((this.viewH - WORLD_H) * 0.55, 300)
    this.headX = Math.min(330, Math.max(96, this.viewW * 0.27))
    if (this.art.length) this.bake()
  }

  // ---------- pre-rendering: everything expensive is drawn once, here ----------

  private bake() {
    const s = this.s
    this.columns = this.art.map((img, i) => this.bakeColumn(img, i))
    for (const [id, img] of Object.entries(this.faceArt)) {
      const [c, x] = sheet(FACES[id]!.w * s, FACES[id]!.h * s)
      x.imageSmoothingQuality = 'high'
      x.drawImage(img, 0, 0, c.width, c.height)
      this.heads[id] = c
    }

    const [record, v] = sheet(56 * s, 56 * s)
    v.scale(s, s); v.translate(28, 28)
    for (const [r, colour] of [[26, '#fff'], [23, '#1f2a44'], [9, '#ee5340'], [2, '#fff']] as const) { v.fillStyle = colour; v.beginPath(); v.arc(0, 0, r, 0, 7); v.fill() }
    v.strokeStyle = 'rgba(255,255,255,.28)'; v.lineWidth = 1.2
    for (const r of [13, 16.5, 20]) for (const a of [0.3, 3.44]) { v.beginPath(); v.arc(0, 0, r, a, a + 1); v.stroke() }
    v.fillStyle = PAPER; v.fillRect(3.5, -1.2, 4, 2.4)
    this.record = record

    // Printed dots that grow towards the horizon.
    const [dots, d] = sheet(this.canvas.width, (GROUND + this.offY) * s)
    d.scale(s, s)
    d.fillStyle = 'rgba(255,255,255,.2)'
    const cell = 13, rows = Math.ceil((GROUND + this.offY) / cell)
    d.beginPath()
    for (let r = Math.floor(rows * 0.25); r < rows; r++) for (let c = 0; c * cell < this.viewW + cell; c++) {
      const x = c * cell + (r % 2) * cell / 2, y = r * cell, size = Math.max(0, (r / rows - 0.25) / 0.75) * 4.6
      d.moveTo(x + size, y)
      d.arc(x, y, size, 0, 7)
    }
    d.fill()
    this.dots = dots

    // Both layers touch the ground line at their edges, so tiles join without a seam.
    const [skyline, k] = sheet(900 * s, 260 * s)
    k.scale(s, s)
    k.fillStyle = 'rgba(255,255,255,.3)'
    const blocks = [[20, 60, 120], [84, 44, 180], [132, 74, 96], [214, 50, 214], [270, 66, 140], [348, 40, 170], [396, 90, 104], [494, 54, 236], [554, 58, 126], [624, 46, 190], [676, 80, 110], [764, 44, 160], [814, 62, 90]]
    for (const [i, [x, w, h]] of (blocks as [number, number, number][]).entries()) {
      k.fillRect(x, 260 - h, w, h)
      if (i % 3 === 1) { k.beginPath(); k.moveTo(x, 260 - h); k.lineTo(x + w / 2, 236 - h); k.lineTo(x + w, 260 - h); k.fill() }
      else if (i % 4 === 3) k.fillRect(x + w / 2 - 2, 234 - h, 4, 26)
    }
    this.skyline = skyline

    const [hills, l] = sheet(760 * s, 120 * s)
    l.scale(s, s)
    l.fillStyle = 'rgba(255,255,255,.42)'
    l.beginPath()
    l.moveTo(0, 120)
    for (const [x0, x1, h] of [[0, 210, 84], [210, 330, 50], [330, 590, 108], [590, 760, 62]] as const) l.quadraticCurveTo((x0 + x1) / 2, 120 - h * 2 + 8, x1, 120)
    l.fill()
    this.hills = hills

    // Wrapping-paper ground with a torn edge.
    const gh = this.viewH - this.offY - GROUND + 12
    const [ground, g] = sheet(480 * s, gh * s)
    g.scale(s, s)
    const torn = (y: number) => {
      g.beginPath(); g.moveTo(-2, gh)
      for (let x = 0; x <= 480; x += 12) g.lineTo(x, y + Math.sin((x / 480) * Math.PI * 14) * 1.6 + Math.sin((x / 480) * Math.PI * 38) * 1.7)
      g.lineTo(482, gh); g.fill()
    }
    g.fillStyle = PAPER; torn(5)
    g.fillStyle = '#ee5340'; torn(12)
    g.save(); g.clip()
    g.fillStyle = '#f7b32b'
    for (let x = -Math.ceil(gh / 60) * 60 - 60; x < 540; x += 60) { g.beginPath(); g.moveTo(x, gh); g.lineTo(x + gh, 0); g.lineTo(x + gh + 22, 0); g.lineTo(x + 22, gh); g.fill() }
    g.restore()
    this.ground = ground

    const [sun, u] = sheet(190 * s, 190 * s)
    u.scale(s, s); u.translate(95, 95)
    u.fillStyle = '#ffe39a'
    u.beginPath()
    for (let i = 0; i < 32; i++) { const r = i % 2 ? 66 : 90, a = (i / 32) * Math.PI * 2; u.lineTo(Math.cos(a) * r, Math.sin(a) * r) }
    u.fill()
    u.fillStyle = '#f7b32b'; u.beginPath(); u.arc(0, 0, 54, 0, 7); u.fill()
    this.sun = sun

    const [moon, o] = sheet(150 * s, 150 * s)
    o.scale(s, s); o.translate(75, 75)
    o.fillStyle = '#fff'; o.beginPath(); o.arc(0, 0, 60, 0, 7); o.fill()
    o.fillStyle = '#ffe9b0'; o.beginPath(); o.arc(0, 0, 54, 0, 7); o.fill()
    o.fillStyle = '#ecd08a'
    for (const [x, y, r] of [[-20, -14, 13], [18, 16, 17], [22, -26, 7], [-16, 26, 8]] as const) { o.beginPath(); o.arc(x, y, r, 0, 7); o.fill() }
    this.moon = moon

    const [cloud, c] = sheet(180 * s, 90 * s)
    c.scale(s, s)
    c.shadowColor = 'rgba(31,42,68,.22)'; c.shadowBlur = 6 * s; c.shadowOffsetX = 3 * s
    c.fillStyle = PAPER
    c.beginPath(); c.moveTo(38, 74); c.arc(38, 54, 20, Math.PI / 2, Math.PI * 1.4); c.arc(74, 40, 28, Math.PI * 1.1, Math.PI * 1.8); c.arc(114, 44, 22, Math.PI * 1.3, Math.PI * 1.95); c.arc(144, 58, 16, Math.PI * 1.4, Math.PI / 2); c.fill()
    this.cloud = cloud

    const [wing, w] = sheet(60 * s, 50 * s)
    w.scale(s, s)
    w.shadowColor = 'rgba(31,42,68,.3)'; w.shadowBlur = 3 * s
    w.fillStyle = PAPER
    w.beginPath(); w.moveTo(54, 24); w.quadraticCurveTo(30, 0, 5, 7); w.quadraticCurveTo(5, 17, 13, 19); w.quadraticCurveTo(9, 28, 20, 30); w.quadraticCurveTo(20, 40, 32, 38); w.quadraticCurveTo(46, 42, 54, 32); w.fill()
    w.shadowColor = 'transparent'
    w.strokeStyle = '#c9c2b2'; w.lineWidth = 1.6; w.lineCap = 'round'
    w.beginPath(); w.moveTo(15, 19); w.lineTo(36, 23); w.moveTo(22, 30); w.lineTo(38, 29); w.stroke()
    this.wing = wing

    const [hat, h] = sheet(60 * s, 72 * s)
    h.scale(s, s)
    h.lineJoin = 'round'
    h.beginPath(); h.moveTo(30, 14); h.lineTo(52, 64); h.quadraticCurveTo(30, 71, 8, 64); h.closePath()
    h.strokeStyle = '#fff'; h.lineWidth = 7; h.stroke()
    h.fillStyle = '#3f7fc1'; h.fill()
    h.save(); h.clip()
    h.fillStyle = '#f7b32b'
    for (let y = 24; y < 90; y += 18) { h.beginPath(); h.moveTo(0, y + 10); h.lineTo(60, y - 10); h.lineTo(60, y - 2); h.lineTo(0, y + 18); h.fill() }
    h.restore()
    h.fillStyle = '#fff'; h.beginPath(); h.arc(30, 13, 10, 0, 7); h.fill()
    h.fillStyle = '#ee5340'; h.beginPath(); h.arc(30, 13, 7.5, 0, 7); h.fill()
    this.hat = hat
  }

  /** One building on top of as many plain floors as it needs. */
  private bakeColumn(img: HTMLImageElement, i: number): Bitmap {
    const info = manifest.buildings[i]!, pad = manifest.pad, s = this.s
    const total = 470 + this.offY + pad
    const [c, x] = sheet((BUILDING_W + pad * 2) * s, total * s)
    x.scale(s, s)
    const top = pad + info.solidH - 6, w = BUILDING_W * 0.84, left = pad + (BUILDING_W - w) / 2
    if (top < total) {
      x.shadowColor = 'rgba(31,42,68,.3)'; x.shadowBlur = 4 * s; x.shadowOffsetX = 2.5 * s
      x.fillStyle = '#fff'; x.fillRect(left - 4, top, w + 8, total)
      x.shadowColor = 'transparent'
      x.fillStyle = info.colour; x.fillRect(left, top, w, total)
      for (let y = top + 18, r = 0; y < total; y += 40, r++) {
        x.fillStyle = 'rgba(31,42,68,.16)'; x.fillRect(left, y + 30, w, 3)
        for (let k = 0; k < 3; k++) { x.fillStyle = (r + k) % 3 ? 'rgba(31,42,68,.62)' : '#ffe39a'; x.fillRect(left + 15 + k * 31, y, 19, 21) }
      }
    }
    x.imageSmoothingQuality = 'high'
    x.drawImage(img, 0, 0, info.w, info.h)
    if (top < total) { x.fillStyle = '#1f2a44'; x.fillRect(left - 4, top + 3, w + 8, 9) } // a ledge hides the join
    return c
  }

  // ---------- reactions to game events ----------

  onFlap(y: number) {
    this.stretchV = 5.5
    this.wingBeat = 0
    for (let i = 0; i < 2; i++) this.addScrap(this.headX - 36, y + 14, -70, 60, 60, 0.5, PAPER)
  }
  onScore(y: number) { for (let i = 0; i < 7; i++) this.addScrap(this.headX, y - 20, 0, -120, 160, 0.8) }
  onCrash(y: number) {
    if (!this.calm) { this.shake = 1; this.flash = 1 }
    this.stretchV = -9
    if (config.hat && !this.calm) this.loose = { x: this.headX, y: y - 60, vy: -620, angle: 0 }
    for (let i = 0; i < 26; i++) this.addScrap(this.headX + 16, y, -40, -120, 300, 1.2)
  }
  onLand() { this.stretchV = -7; if (!this.calm) this.shake = Math.max(this.shake, 0.35) }
  celebrate() {
    const n = this.calm ? 24 : 110
    for (let i = 0; i < n; i++) this.addScrap(Math.random() * this.viewW, -this.offY - Math.random() * 160, 0, 90, 90, 3.6)
  }
  newRun() { this.angle = 0; this.stretch = 0; this.stretchV = 0; this.shake = 0; this.flash = 0; this.loose = null }

  /** Turn the cut-out over like a card, with the new face on the other side. */
  setFace(id: string, instantly = false) {
    this.nextFace = known(id)
    if (instantly) { this.face = this.nextFace; this.flip = 1 } else if (this.face !== this.nextFace) this.flip = 0
  }
  burst(y: number) { for (let i = 0; i < 22; i++) this.addScrap(this.headX, y, 0, -60, 260, 1.1) }

  private addScrap(x: number, y: number, vx: number, vy: number, spread: number, life: number, colour?: string) {
    if (this.scraps.length > 220) return
    const j = () => (Math.random() * 2 - 1) * spread
    this.scraps.push({ x, y, vx: vx + j(), vy: vy + j(), spin: (Math.random() * 2 - 1) * 9, angle: Math.random() * 6, life: life * (0.7 + Math.random() * 0.5), size: 4 + Math.random() * 5, colour: colour ?? CONFETTI[(Math.random() * CONFETTI.length) | 0]! })
  }

  // ---------- drawing one frame ----------

  /** `rate` is the music speed and `bass` its current punch, both 0 when silent. */
  draw(g: Game, alpha: number, dt: number, rate = 0, bass = 0) {
    const { ctx, s } = this
    this.time += dt
    this.beat = this.calm ? 0 : Math.max(bass, this.beat - dt * 4)
    this.recordAngle += dt * rate * 3.5
    const ready = g.phase === 'ready'
    const dead = g.phase === 'falling' || g.phase === 'over'
    const y = ready ? g.y + Math.sin(this.time * 3.2) * 9 : g.py + (g.y - g.py) * alpha
    // The scenery drifts on the start screen, which makes the first tap seamless.
    if (ready) this.drift += dt * speedAt(0)
    const scroll = this.drift + g.pDistance + (g.distance - g.pDistance) * alpha

    let sx = 0, sy = 0
    if (this.shake > 0) {
      const k = this.shake * this.shake * 9
      sx = Math.sin(this.time * 91) * k; sy = Math.sin(this.time * 77 + 1) * k
      this.shake = Math.max(0, this.shake - dt * 3.4)
    }

    // Sky
    const target = Math.floor(g.score / 10)
    this.sky = target < this.sky ? target : Math.min(target, this.sky + dt * 0.5)
    const a = SKIES[Math.floor(this.sky) % 4]!, b = SKIES[(Math.floor(this.sky) + 1) % 4]!, m = this.sky % 1
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    // Touch one building per frame while waiting, so none is uploaded to the GPU mid-game. The sky covers it.
    if (ready) { const all = [...this.columns, ...Object.values(this.heads)]; ctx.drawImage(all[this.warm++ % all.length]!, 0, 0) }
    ctx.fillStyle = `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * m)).join()})`
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.drawImage(this.dots, 0, 0)

    ctx.setTransform(s, 0, 0, s, sx * s, (this.offY + sy) * s)
    const spin = this.calm ? 0 : this.time * 0.08
    // The sun sets into the skyline as night comes, and the moon takes its place.
    const cycle = this.sky % 4, night = cycle < 2 ? 0 : cycle < 3 ? cycle - 2 : 4 - cycle
    if (night < 0.6) this.blit(this.sun, this.viewW * 0.8, 128 + (night / 0.6) ** 2 * 620, spin, 1 + this.beat * 0.16)
    if (night > 0.4) this.blit(this.moon, this.viewW * 0.8, 128 - ((1 - night) / 0.6) ** 2 * 260, 0, 1 + this.beat * 0.12)
    for (let i = 0; i < 3; i++) {
      const span = this.viewW + 240, x = ((i * span) / 3 + 60 - scroll * (0.1 + i * 0.025)) % span
      const cx = (x < 0 ? x + span : x) - 100, cy = 88 + ((i * 71) % 130)
      ctx.fillStyle = 'rgba(31,42,68,.28)'
      ctx.fillRect(cx - 24, -this.offY - 20, 1.2, cy + this.offY); ctx.fillRect(cx + 28, -this.offY - 20, 1.2, cy + this.offY)
      this.blit(this.cloud, cx, cy, 0)
    }
    this.tile(this.skyline, scroll * 0.18, 900, GROUND - 254, false, 1 + this.beat * 0.13)
    this.tile(this.hills, scroll * 0.4, 760, GROUND - 114, false, 1 + this.beat * 0.2)

    // Buildings
    const pad = manifest.pad, colW = BUILDING_W + pad * 2
    this.popUp = ready ? 0 : this.popUp + dt
    for (const o of g.gates) {
      // The opening buildings spring up like a pop-up book, well before the first can be reached.
      const t = Math.min(1, Math.max(0, this.popUp - o.n * 0.09) / 0.5) - 1
      if (t <= -1) continue
      const hidden = -(2.4 * t * t * t + 1.4 * t * t) * 420
      const x = this.headX + o.px + (o.x - o.px) * alpha - colW / 2
      if (x > this.viewW + 20 || x < -colW - 20) continue
      const px = Math.round((x + sx) * s)
      const low = this.columns[o.lower]!, up = this.columns[o.upper]!
      ctx.setTransform(1, 0, 0, 1, px, Math.round((o.gapBottom - pad + hidden + this.offY + sy) * s))
      ctx.drawImage(low, 0, 0)
      ctx.setTransform(1, 0, 0, -1, px, Math.round((o.gapTop + pad - hidden + this.offY + sy) * s))
      ctx.drawImage(up, 0, 0)
    }

    this.tile(this.ground, scroll, 480, GROUND - 8, true)
    ctx.setTransform(s, 0, 0, s, sx * s, (this.offY + sy) * s)
    // A paper trail when she is high and the music races.
    if (g.phase === 'playing' && !this.calm && rate > 1.1 && Math.random() < dt * 24) this.addScrap(this.headX - 44, y + 6, -150, 0, 40, 0.6)
    this.drawScraps(dt)
    this.drawHead(g, y, dt, dead)
    if (!ready) this.blit(this.record, 38 - sx, 38 - this.offY - sy, this.recordAngle, 1 + this.beat * 0.1)

    if (this.flash > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = this.flash * 0.55
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
      ctx.globalAlpha = 1
      this.flash = Math.max(0, this.flash - dt * 7)
    }
  }

  private blit(img: Bitmap, x: number, y: number, angle: number, size = 1) {
    const { ctx, s } = this, w = (img.width / s) * size, h = (img.height / s) * size
    if (!angle) { ctx.drawImage(img, x - w / 2, y - h / 2, w, h); return }
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore()
  }

  /** Repeat a strip. Fast layers snap to whole pixels for crisp edges; slow ones do not, so they never judder. */
  private tile(img: Bitmap, scroll: number, width: number, y: number, snap: boolean, stretch = 1) {
    const { ctx, s } = this
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const w = snap ? img.width : width * s, h = img.height * stretch, top = Math.round((y + this.offY) * s) - (h - img.height)
    let x = -((scroll * (w / width)) % w)
    if (snap) x = Math.round(x)
    for (; x < this.canvas.width; x += w) ctx.drawImage(img, x, top, img.width, h)
    ctx.setTransform(s, 0, 0, s, 0, this.offY * s)
  }

  private drawScraps(dt: number) {
    const { ctx, scraps } = this
    for (let i = scraps.length - 1; i >= 0; i--) {
      const p = scraps[i]!
      p.life -= dt
      if (p.life <= 0 || p.y > GROUND) { scraps[i] = scraps[scraps.length - 1]!; scraps.pop(); continue }
      p.vy += 420 * dt
      const drag = Math.exp(-1.9 * dt)
      p.vx *= drag; p.vy *= drag
      p.x += p.vx * dt; p.y += p.vy * dt; p.angle += p.spin * dt
      ctx.save()
      ctx.translate(p.x, p.y); ctx.rotate(p.angle)
      ctx.scale(1, Math.abs(Math.cos(p.angle * 1.7)) * 0.8 + 0.2) // tumbling paper
      ctx.globalAlpha = Math.min(1, p.life * 4)
      ctx.fillStyle = p.colour
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7)
      ctx.restore()
    }
  }

  private drawHead(g: Game, y: number, dt: number, dead: boolean) {
    const { ctx } = this
    // Springy squash and stretch. Small fixed slices keep the spring stable at low frame rates.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120)
      this.stretchV += (-520 * this.stretch - 20 * this.stretchV) * h
      this.stretch += this.stretchV * h
    }
    const want = g.phase === 'falling' ? this.angle + 9 * dt : g.phase === 'over' ? this.angle : g.phase === 'ready' ? Math.sin(this.time * 3.2 + 1) * 0.06 : Math.max(-0.38, Math.min(1.05, g.vy / 620 - (g.vy < 0 ? 0 : 0.12)))
    this.angle += (want - this.angle) * (dead ? 1 : 1 - Math.exp(-(want > this.angle ? 7 : 20) * dt))
    this.hatLag += (Math.max(-0.3, Math.min(0.3, -g.vy / 1900)) - this.hatLag) * (1 - Math.exp(-14 * dt))
    this.flip = Math.min(1, this.flip + dt * 3.4)
    if (this.flip >= 0.5) this.face = this.nextFace
    this.wingBeat = Math.min(1, this.wingBeat + dt * 4.2)
    const idle = g.phase === 'ready' ? Math.sin(this.time * 9) * 0.35 : 0
    const wing = dead ? 0.7 : -0.25 + idle + Math.sin(this.wingBeat * Math.PI * 2) * 0.95 * (1 - this.wingBeat * 0.5)

    ctx.save()
    ctx.translate(this.headX, y)
    ctx.rotate(this.angle)
    const k = Math.max(-0.3, Math.min(0.3, this.stretch))
    ctx.scale((1 - k * 0.8) * (this.calm ? 1 : Math.max(0.04, Math.abs(Math.cos(this.flip * Math.PI)))), 1 + k)
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(side * 36, 12); ctx.scale(-side, 1); ctx.rotate(wing)
      ctx.drawImage(this.wing, -52, -28, 60, 50)
      ctx.restore()
    }
    const f = FACES[this.face]!
    ctx.drawImage(this.heads[this.face]!, -f.cx, -f.cy, f.w, f.h)
    if (config.hat && !this.loose) {
      const size = f.size * 0.5
      ctx.translate(f.hat.x, f.hat.y)
      ctx.rotate((f.hat.angle * Math.PI) / 180 + this.hatLag)
      ctx.translate(0, -this.beat * 7) // it hops to the bass
      ctx.drawImage(this.hat, -size / 2, -size * 1.08, size, size * 1.2)
    }
    ctx.restore()
    const hat = this.loose
    if (hat) {
      const floor = GROUND - 27
      hat.vy += 1500 * dt
      hat.y = Math.min(floor, hat.y + hat.vy * dt)
      if (hat.y < floor) hat.x += 70 * dt
      hat.angle = Math.min(Math.PI * 2, hat.angle + 7 * dt)
      this.blit(this.hat, hat.x, hat.y, hat.angle, 0.82)
    }
  }
}
