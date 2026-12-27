// Turns the originals in photos/ into small, game-ready sprites.
// Anything missing falls back to placeholder-art/, so the game always builds.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = process.env.ASSET_ROOT ?? fileURLToPath(new URL('..', import.meta.url))
const OUT = join(ROOT, 'src/assets/generated')
/** Results wait here, so a bad photo can never leave a half-finished set behind. */
const finished = new Map()
const IMAGE = /\.(png|jpe?g|webp|avif|svg|tiff?)$/i
const DENSITY = 3 // sprite pixels per game unit
const BUILDING_W = 132, BUILDING_MAX_H = 460, FACE_H = 78
const PAD = 8, BORDER = 4 // game units
export const SLICES = 24

async function listImages(dir) {
  const names = await readdir(dir).catch(() => [])
  for (const n of names) if (/\.hei[cf]$/i.test(n)) console.warn(`! ${n}: iPhone HEIC files are not supported. Export it as JPG or PNG.`)
  return names.filter((n) => IMAGE.test(n)).sort().map((n) => join(dir, n))
}

/** Load, apply camera rotation, and trim empty space. sharp drops EXIF, including GPS, by default. */
async function load(file) {
  try { return await open(file) } catch (e) { throw new Error(`${basename(file)} could not be used: ${e.message}`) }
}

async function open(file) {
  const upright = await sharp(file, { limitInputPixels: 120e6 }).rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true }).ensureAlpha().png().toBuffer()
  const { isOpaque } = await sharp(upright).stats()
  if (isOpaque) {
    console.warn(`! ${basename(file)}: no transparent background, so it will look like a snapshot rather than a cut-out.`)
    return upright
  }
  const { data, info } = await sharp(upright).raw().toBuffer({ resolveWithObject: true })
  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * 4 + 3] < 100) continue
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  if (x1 < 0) throw new Error('it is completely transparent.')
  return sharp(upright).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toBuffer()
}

/** Add the white die-cut border and a soft shadow. */
async function sticker(image) {
  const pad = PAD * DENSITY
  const padded = await sharp(image).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
  const { data: alpha, info } = await sharp(padded).extractChannel('alpha').raw().toBuffer({ resolveWithObject: true })
  const raw = { raw: { width: info.width, height: info.height, channels: 1 } }
  // Blur then steepen: grows the outline outwards and keeps its edge smooth.
  const grown = await sharp(alpha, raw).blur(BORDER * DENSITY * 0.62).linear(14, -255 * 0.62).extractChannel(0).raw().toBuffer()
  const soft = await sharp(grown, raw).blur(5).linear(0.34, 0).extractChannel(0).raw().toBuffer()
  const layer = (mask, rgb) => sharp({ create: { width: info.width, height: info.height, channels: 3, background: rgb } }).joinChannel(mask, raw).png().toBuffer()
  const [shadow, border] = await Promise.all([layer(soft, '#1f2a44'), layer(grown, '#ffffff')])
  // Sideways only: buildings are also drawn upside down, and a downward shadow would flip.
  const shifted = await sharp(shadow).extract({ left: 0, top: 0, width: info.width - 8, height: info.height }).png().toBuffer()
  return sharp({ create: { width: info.width, height: info.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: shifted, left: 8, top: 0 }, { input: border }, { input: padded }]).png().toBuffer({ resolveWithObject: true })
}

/** For each vertical slice, how far down (in game units) the picture starts. -1 means the slice is empty. */
async function traceTop(image) {
  const { data, info } = await sharp(image).extractChannel('alpha').raw().toBuffer({ resolveWithObject: true })
  const need = Math.max(2, Math.floor((info.width / SLICES) * 0.3)) // ignore stray specks
  return Array.from({ length: SLICES }, (_, i) => {
    const a = Math.floor((i * info.width) / SLICES), b = Math.floor(((i + 1) * info.width) / SLICES)
    for (let y = 0; y < info.height; y++) {
      let solid = 0
      for (let x = a; x < b; x++) if (data[y * info.width + x] > 128) solid++
      if (solid >= need) return Math.round((y / DENSITY) * 10) / 10
    }
    return -1
  })
}

async function mainColour(image) {
  const { data } = await sharp(image).resize(40, 40, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true })
  const buckets = new Map()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue
    const key = (data[i] >> 5) * 64 + (data[i + 1] >> 5) * 8 + (data[i + 2] >> 5)
    const b = buckets.get(key) ?? [0, 0, 0, 0]
    b[0] += data[i]; b[1] += data[i + 1]; b[2] += data[i + 2]; b[3]++
    buckets.set(key, b)
  }
  const top = [...buckets.values()].sort((a, b) => b[3] - a[3])[0] ?? [160, 160, 160, 1]
  return '#' + top.slice(0, 3).map((v) => Math.round(v / top[3]).toString(16).padStart(2, '0')).join('')
}

async function save(name, { data, info }) {
  finished.set(`src/assets/generated/${name}`, await sharp(data).webp({ quality: 86, alphaQuality: 90 }).toBuffer())
  return { file: name, w: info.width / DENSITY, h: info.height / DENSITY }
}

/**
 * faces.json is optional. For each picture it can give, in that picture's pixels: the centre of the face,
 * the head height, how big to draw it (game units), and where the hat goes ([x, y, degrees]).
 */
async function buildFace() {
  const dir = join(ROOT, 'photos/face')
  const own = await listImages(dir)
  const files = own.length ? own : await listImages(join(ROOT, 'placeholder-art/face'))
  if (!files.length) throw new Error('No face picture found.')
  const notes = own.length ? JSON.parse(await readFile(join(dir, 'faces.json'), 'utf8').catch(() => '{}')) : {}
  const faces = Object.fromEntries(await Promise.all(files.map(async (file) => {
    const id = basename(file, extname(file)).toLowerCase(), source = await load(file)
    const { width, height } = await sharp(source).metadata()
    const n = { centre: [width / 2, height / 2], headHeight: height, size: FACE_H, hat: [width / 2, height * 0.05, 4], ...notes[id] }
    const k = n.size / n.headHeight // game units per source pixel
    const image = await sharp(source).resize({ width: Math.round(width * k * DENSITY) }).png().toBuffer()
    const art = await save(`face-${id}.webp`, await sticker(image))
    const cx = n.centre[0] * k, cy = n.centre[1] * k
    return [id, { ...art, cx: cx + PAD, cy: cy + PAD, size: n.size, hat: { x: n.hat[0] * k - cx, y: n.hat[1] * k - cy, angle: n.hat[2] } }]
  })))
  return { real: own.length > 0, faces }
}

async function buildBuildings() {
  const own = await listImages(join(ROOT, 'photos/buildings'))
  const files = own.length ? own : await listImages(join(ROOT, 'placeholder-art/buildings'))
  if (!files.length) throw new Error('No building pictures found.')
  return Promise.all(files.map(async (file, i) => {
    const wide = await sharp(await load(file)).resize({ width: BUILDING_W * DENSITY }).png().toBuffer({ resolveWithObject: true })
    const height = Math.min(wide.info.height, BUILDING_MAX_H * DENSITY)
    const image = await sharp(wide.data).extract({ left: 0, top: 0, width: wide.info.width, height }).png().toBuffer()
    const [top, colour, art] = await Promise.all([traceTop(image), mainColour(image), sticker(image)])
    if (top.every((t) => t < 0)) throw new Error(`${basename(file)}: could not find the building's outline.`)
    return { id: basename(file, extname(file)).toLowerCase(), ...(await save(`building-${i}.webp`, art)), solidH: height / DENSITY, top, colour }
  }))
}

async function buildShareImage(faces, buildings) {
  const hero = faces.grin ?? Object.values(faces)[0]
  const read = (f) => finished.get(`src/assets/generated/${f}`)
  const pick = [0, 1, 2, 3].map((i) => buildings[(i * 2) % buildings.length])
  const layers = await Promise.all(pick.map(async (b, i) => {
    const input = await sharp(read(b.file)).resize({ width: 230 }).toBuffer({ resolveWithObject: true })
    const top = 210 + (i % 2) * 90, height = Math.min(input.info.height, 630 - top)
    return { input: await sharp(input.data).extract({ left: 0, top: 0, width: 230, height }).toBuffer(), left: [20, 250, 720, 950][i], top }
  }))
  const face = await sharp(read(hero.file)).resize({ height: 300 }).rotate(-10, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer({ resolveWithObject: true })
  finished.set('public/share.jpg', await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#8fd3e8' } })
    .composite([...layers, { input: face.data, left: Math.round(600 - face.info.width / 2), top: 70 }]).jpeg({ quality: 84 }).toBuffer())
const inner = (size) => sharp(read(hero.file)).resize(Math.round(size * 0.78), Math.round(size * 0.78), { fit: 'contain', background: '#8fd3e8' }).flatten({ background: '#8fd3e8' }).extend({ top: Math.floor(size * 0.11), bottom: Math.ceil(size * 0.11), left: Math.floor(size * 0.11), right: Math.ceil(size * 0.11), background: '#8fd3e8' }).png().toBuffer()
  for (const [name, size] of [['icon', 192], ['icon-512', 512]]) finished.set(`public/${name}.png`, await sharp(await inner(size)).resize(size, size).png({ palette: true, colours: 200 }).toBuffer())
}

async function main() {
  const [{ real, faces }, buildings] = await Promise.all([buildFace(), buildBuildings()])
  await buildShareImage(faces, buildings)
  // Everything worked, so it is now safe to replace the old pictures.
  await rm(OUT, { recursive: true, force: true })
  await mkdir(OUT, { recursive: true })
  await mkdir(join(ROOT, 'public'), { recursive: true })
  for (const [path, data] of finished) await writeFile(join(ROOT, path), data)
  await writeFile(join(ROOT, 'src/assets/manifest.json'), JSON.stringify({ pad: PAD, faces, buildings }, null, 1) + '\n')
  console.log(`Built ${Object.keys(faces).length} faces (${real ? 'your photos' : 'placeholders'}) and ${buildings.length} buildings.`)
}

await main().catch((e) => {
  console.error(`Stopped. Your existing pictures were not changed.\n${e.message}`)
  process.exitCode = 1
})
