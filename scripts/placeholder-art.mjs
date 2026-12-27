// Draws the stand-in face and buildings as SVG files. Only used until real photos are added.
import { mkdirSync, writeFileSync } from 'node:fs'

const INK = '#1f2a44', PAPER = '#fff9ec', CORAL = '#ee5340', GOLD = '#f7b32b', MINT = '#3fa77c', PINK = '#f39bbf', BLUE = '#3f7fc1', CRUST = '#d98d3c'
const rect = (x, y, w, h, f, r = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${extra}/>`
const oval = (x, y, rx, ry, f, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${extra}/>`
const path = (d, f, extra = '') => `<path d="${d}" fill="${f}" ${extra}/>`
const line = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const shade = (x, y, w, h) => rect(x, y, w, h, INK, 0, 'opacity=".12"')

function windows(x, y, cols, rows, dx, dy, w, h, lit = GOLD, dark = INK) {
  let s = ''
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const on = (r * 3 + c * 5) % 4 === 0
    s += rect(x + c * dx, y + r * dy, w, h, on ? lit : dark, 3)
  }
  return s
}

const buildings = {
  // The Leaning Tower of Pizza
  pizza() {
    let s = ''
    for (let i = 0; i < 6; i++) {
      const y = 64 + i * 92, x = 34 - i * 3
      s += rect(x, y, 204, 92, i % 2 ? '#f6d27a' : '#f9dd93')
      for (let a = 0; a < 4; a++) s += path(`M${x + 16 + a * 46} ${y + 92}v-38a17 17 0 0 1 34 0v38z`, i % 2 ? '#a9432f' : INK)
      s += rect(x - 10, y - 4, 224, 22, CRUST, 11)
      s += shade(x + 172, y + 18, 32, 74)
    }
    s += path('M18 62Q132 -46 250 62z', '#f9c846')
    s += path('M18 58h232v16q-10 34-22 4t-24 10-26 20-24-22-26 14-28-8-24 22-22-20-22 6z', '#f9c846')
    s += oval(92, 40, 19, 13, CORAL) + oval(150, 28, 19, 13, CORAL) + oval(196, 52, 17, 11, CORAL) + oval(124, 60, 12, 7, MINT)
    return s
  },
  // Loo Roll Heights
  loo() {
    let s = ''
    for (let i = 0; i < 3; i++) {
      const y = 34 + i * 196
      s += path(`M22 ${y}v170a110 32 0 0 0 220 0v-170z`, i === 1 ? '#e6eef2' : '#f4f7f8')
      s += path(`M196 ${y + 20}v174q46-8 46-24v-170z`, INK, 'opacity=".1"')
      s += windows(48, y + 56, 4, 2, 46, 58, 28, 36)
      s += oval(132, y, 110, 32, '#dfe8ec') + oval(132, y, 42, 13, '#b98a5a') + oval(132, y + 3, 30, 8, '#6d4b2e')
    }
    s += path('M22 34v210l14-12 14 12 14-12 14 12v-184q-50-6-56-26z', PAPER) + line('M22 110h56M22 176h56', '#c9d5da', 3)
    return s
  },
  // The Cactus Inn
  cactus() {
    let s = path('M78 600V74a54 54 0 0 1 108 0V600z', MINT)
    s += path('M78 330H50a40 40 0 0 1-40-40v-76a20 20 0 0 1 40 0v66q0 10 10 10h18z', MINT) + path('M186 270h22q8 0 8-10v-84a20 20 0 0 1 40 0v90a44 44 0 0 1-44 44h-26z', MINT)
    s += path('M156 26q30 14 30 48V600h-30z', INK, 'opacity=".13"')
    for (let y = 70; y < 590; y += 34) s += line(`M94 ${y}l-7 9M172 ${y + 16}l7 9`, '#d8f0d6', 4)
    s += windows(104, 96, 2, 7, 34, 68, 22, 34, GOLD, '#1c5a43')
    s += oval(132, 34, 100, 15, CORAL) + path('M90 32q4-32 42-32t42 32z', CORAL) + rect(90, 22, 84, 11, GOLD)
    return s
  },
  // Toaster Towers
  toaster() {
    let s = ''
    for (const [x, y] of [[52, 8], [142, 30]]) {
      s += path(`M${x} ${y + 24}q-8-26 22-26h30q30 0 22 26v110h-74z`, CRUST) + path(`M${x + 9} ${y + 28}q-6-20 15-20h26q21 0 15 20v100h-56z`, '#f8dfae')
      s += oval(x + 26, y + 42, 5, 6, INK) + oval(x + 48, y + 42, 5, 6, INK) + line(`M${x + 28} ${y + 58}q9 9 18 0`, INK, 4)
    }
    s += rect(12, 98, 240, 190, CORAL, 34) + rect(30, 112, 204, 12, INK, 6) + shade(212, 130, 28, 150) + rect(238, 150, 22, 34, INK, 6)
    s += oval(74, 206, 30, 30, PAPER) + line('M74 206l12-16', INK, 6) + rect(120, 184, 76, 12, '#b83528', 6) + rect(120, 208, 76, 12, '#b83528', 6)
    s += rect(28, 280, 208, 330, PAPER) + shade(204, 280, 32, 330) + windows(48, 306, 4, 5, 46, 60, 28, 38, GOLD, BLUE)
    return s
  },
  // Birthday Cake Court
  cake() {
    let s = ''
    for (const [i, x] of [70, 132, 194].entries()) {
      s += path(`M${x} 0q15 20 0 32q-15-12 0-32z`, GOLD) + rect(x - 8, 30, 16, 52, [BLUE, CORAL, MINT][i]) + line(`M${x - 6} 50l12-9M${x - 6} 68l12-9`, PAPER, 4)
    }
    const tier = (y, x, w, h, c) => {
      let t = rect(x, y, w, h, c, 6) + shade(x + w - 28, y, 28, h), d = `M${x - 6} ${y + 10}q0-14 14-14h${w - 16}q14 0 14 14`
      const n = 6, step = (w + 12) / n
      for (let k = 0; k < n; k++) d += `v${k % 2 ? 14 : 26}q${-step / 2} 20 ${-step} 0v${k % 2 ? -14 : -26}`
      return t + path(d + 'z', PAPER)
    }
    s += tier(82, 38, 188, 160, PINK) + windows(58, 142, 4, 1, 42, 0, 24, 58, GOLD, '#a8416f')
    s += tier(242, 24, 216, 180, '#8b5637') + windows(44, 306, 4, 1, 49, 0, 28, 70, GOLD, '#4c2b1a')
    s += tier(422, 12, 240, 190, PINK) + windows(36, 490, 5, 1, 43, 0, 24, 76, GOLD, '#a8416f')
    return s
  },
  // Duck & Partners LLP
  duck() {
    let s = path('M28 96q28 26 66 8q56-26 104 10q48-22 56-52q22 128-88 144H96Q8 206 28 96z', GOLD)
    s += oval(88, 64, 58, 58, GOLD) + path('M42 58q-44-4-40 14q4 20 48 18z', CORAL) + oval(72, 46, 10, 12, INK) + oval(75, 42, 3.5, 4, PAPER)
    s += line('M118 142q46 42 92-8', '#d98f12', 8)
    s += rect(20, 194, 224, 22, INK, 4) + rect(30, 214, 204, 396, '#6fa8cf') + shade(200, 214, 34, 396)
    s += rect(52, 228, 160, 34, PAPER, 4) + line('M66 245h130', INK, 6)
    s += windows(48, 282, 4, 5, 45, 62, 28, 40, '#ffe39a', '#254a70')
    return s
  },
  // Cola Heights
  bottle() {
    let s = path('M100 40h64l4 120q6 60 40 104q28 40 24 100q-4 34-18 60q-6 20 6 50q14 30 12 70v68H32v-68q-2-40 12-70q12-30 6-50q-14-26-18-60q-4-60 24-100q34-44 40-104z', '#bfe0dc')
    s += path('M103 150h58q10 66 38 108q26 40 22 96q-4 34-17 58q-7 24 6 56q12 30 11 66v78H43v-78q-1-36 11-66q13-32 6-56q-13-24-17-58q-4-56 22-96q28-42 38-108z', '#4a2318')
    s += rect(92, 0, 80, 34, CORAL, 6) + rect(94, 34, 76, 16, '#9fcac5', 8)
    for (let x = 98; x < 170; x += 12) s += rect(x, 4, 4, 26, '#b83528', 2)
    s += path('M34 316q98 26 196 0q4 50-10 88q-88 24-176 0q-14-38-10-88z', CORAL) + `<text x="132" y="386" font-family="Arial Black, Arial" font-weight="900" font-size="54" text-anchor="middle" fill="${PAPER}">FIZZ</text>`
    s += windows(76, 458, 3, 2, 44, 64, 26, 40, GOLD, '#8a5138') + path('M116 60h12l-6 110q-10 60-36 96q-10 8-10-4q36-60 40-202z', PAPER, 'opacity=".5"')
    for (const [x, y, r] of [[150, 214, 7], [120, 250, 5], [168, 274, 6], [140, 290, 4]]) s += oval(x, y, r, r, '#a8694a')
    return s
  },
  // Cat Tower
  cat() {
    const GREY = '#8d8a86', TAN = '#e3b27c'
    let s = path('M196 196q58-6 50-70q-4-26-20-22q-14 6-6 26q8 30-30 28z', GREY)
    s += path('M52 204q-14-70 30-104h96q46 34 34 104z', PAPER) + path('M150 100h28q46 34 34 104h-52q24-60-10-104z', TAN) + path('M52 204q-10-56 20-90q14 50-2 90z', GREY)
    s += path('M56 72L52 4l44 30h48l44-30l-4 68q10 62-64 66q-74-4-64-66z', PAPER) + path('M52 4l44 30h22q0 40-58 48q-6-16-4-22z', GREY) + path('M188 4l-44 30q0 34 42 44q0-6-2-14z', TAN)
    s += oval(94, 76, 14, 15, GOLD) + oval(148, 76, 14, 15, GOLD) + oval(94, 77, 5, 12, INK) + oval(148, 77, 5, 12, INK) + path('M114 94h14l-7 9z', PINK) + line('M121 103q-8 12-16 4M121 103q8 12 16 4', INK, 4) + line('M78 98l-34-6M78 106l-32 6M164 98l34-6M164 106l32 6', GREY, 3)
    s += rect(16, 200, 232, 26, '#b98a5a', 10) + rect(34, 224, 196, 388, '#dcc09a') + shade(198, 224, 32, 388)
    for (let y = 236; y < 612; y += 14) s += line(`M36 ${y}l192 7`, '#c4a274', 3)
    s += oval(132, 312, 54, 54, '#6b4a31') + oval(112, 304, 9, 11, GOLD) + oval(152, 304, 9, 11, GOLD) + oval(112, 304, 3, 9, INK) + oval(152, 304, 3, 9, INK)
    s += rect(10, 392, 244, 24, '#b98a5a', 10) + oval(132, 500, 54, 54, '#6b4a31') + line('M132 416v34', CORAL, 4) + oval(132, 462, 13, 13, CORAL)
    return s
  },
  // Homework Tower
  notebooks() {
    let s = path('M60 22l118-14l22 12l-22 14l-116 10z', GOLD) + path('M178 8l22 12l-22 14z', '#f6d9a8') + path('M192 15l9 5l-9 6z', INK) + path('M60 22l2 22l-14 1q-8-10-2-22z', PINK)
    const c = [BLUE, CORAL, GOLD, MINT, PINK, INK, CORAL, BLUE]
    for (let i = 0; i < 8; i++) {
      const x = [18, 34, 10, 28, 16, 36, 12, 26][i], y = 44 + i * 71
      s += rect(x, y, 214, 71, c[i], 7) + rect(x + 16, y + 11, 198, 49, PAPER, 3)
      for (let k = 0; k < 4; k++) s += line(`M${x + 20} ${y + 19 + k * 11}h190`, '#d5cdbb', 2)
      s += windows(x + 40, y + 19, 4, 1, 42, 0, 24, 33, GOLD, i % 2 ? '#254a70' : INK)
      for (let k = 0; k < 3; k++) s += line(`M${x - 6} ${y + 18 + k * 17}h18`, '#8c94a6', 5)
    }
    return s
  },
  // Sneaker Plaza
  shoes() {
    const shoe = (x, y, k, c, d) => `<g transform="translate(${x} ${y}) scale(${k})">` + path('M4 0h56q6 26 34 34l40 12q22 8 22 30H4z', c) + path('M4 0h22v76H4z', d) + rect(0, 74, 160, 17, PAPER, 7) + line('M58 22l18-10M70 32l18-10M84 40l16-10', PAPER, 6) + path('M112 40q26 8 40 20l4 16h-40z', PAPER, 'opacity=".55"') + '</g>'
    let s = shoe(22, 0, 1.38, CORAL, '#b83528') + rect(10, 124, 244, 24, '#8b5637', 5) + rect(20, 146, 224, 466, '#c98f5c')
    const c = [[BLUE, '#254a70'], [GOLD, '#d98f12'], [MINT, '#1c5a43'], [PINK, '#a8416f']]
    for (let i = 0; i < 4; i++) { const y = 156 + i * 116; s += rect(32, y, 200, 98, '#6d4b2e', 4) + shoe(50, y + 13, 0.93, ...c[i]) + rect(12, y + 98, 240, 18, '#8b5637', 5) }
    return s
  },
  // The Wobbly Teacups
  teacups() {
    let s = line('M112 34q-14-16 0-30M146 34q14-16 0-30', PAPER, 9)
    const colours = [CORAL, PAPER, BLUE, PINK]
    for (let i = 0; i < 4; i++) {
      const y = 44 + i * 142, x = i % 2 ? 12 : 0, c = colours[i], d = i === 1 ? CORAL : PAPER
      s += line(`M${206 + x} ${y + 34}q44-8 36 26t-52 32`, c, 15)
      s += path(`M${22 + x} ${y}h192q0 116-66 124h-60q-66-8-66-124z`, c) + path(`M${178 + x} ${y}h36q0 116-66 124h-14q44-30 44-124z`, INK, 'opacity=".12"')
      s += rect(18 + x, y - 6, 200, 15, i === 1 ? '#e3dccb' : PAPER, 7)
      for (let k = 0; k < 4; k++) s += oval(56 + x + k * 40, y + 46, 11, 11, d)
      s += rect(8 + x, y + 122, 224, 15, i === 1 ? '#e3dccb' : PAPER, 7)
    }
    return s
  },
}

function face(mood) {
  const skin = '#e8a878', dark = '#c98355', hair = '#3a2418'
  let s = oval(18, 118, 18, 24, skin) + oval(202, 118, 18, 24, skin) + oval(18, 118, 8, 13, dark) + oval(202, 118, 8, 13, dark)
  s += path('M22 92q0-78 88-78t88 78v34q0 92-88 92t-88-92z', skin)
  s += path('M16 100Q4 4 104 4q104-6 100 98q-12-10-18-40q-50 14-92-14q-24 36-64 34q-6 6-14 18z', hair)
  const eye = (x) => oval(x, 108, 21, 23, PAPER)
  if (mood === 'hit') s += line('M58 94l28 28M86 94l-28 28M134 94l28 28M162 94l-28 28', INK, 8)
  else {
    const y = mood === 'flap' ? 101 : 110
    s += eye(72) + eye(148) + oval(78, y, 9, 11, INK) + oval(154, y, 9, 11, INK) + oval(81, y - 4, 3, 3.5, PAPER) + oval(157, y - 4, 3, 3.5, PAPER)
  }
  s += line(mood === 'flap' ? 'M52 68q18-12 36-2M132 66q18-10 36 2' : 'M52 78q18-10 36 0M132 78q18-10 36 0', hair, 9)
  s += path('M104 118q-16 26 4 28q16 2 18-8', dark) + oval(46, 146, 14, 9, '#ea7f6b', 'opacity=".6"') + oval(174, 146, 14, 9, '#ea7f6b', 'opacity=".6"')
  if (mood === 'fly') s += path('M72 160q38 14 78 0q-6 38-40 38t-38-38z', '#7c2326') + path('M80 163q32 9 62 0l-3 12q-28 6-56 0z', PAPER)
  if (mood === 'flap') s += oval(110, 178, 25, 27, '#7c2326') + oval(110, 194, 16, 9, '#ea7f6b')
  if (mood === 'hit') s += line('M70 184q10-16 20 0t20 0 20 0 20 0', '#7c2326', 9)
  return s
}

const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 2}" height="${h * 2}">${body}</svg>\n`
const root = new URL('../placeholder-art/', import.meta.url)
mkdirSync(new URL('face/', root), { recursive: true })
mkdirSync(new URL('buildings/', root), { recursive: true })
for (const [name, draw] of Object.entries(buildings)) writeFileSync(new URL(`buildings/${name}.svg`, root), svg(264, 612, draw()))
for (const mood of ['fly', 'flap', 'hit']) writeFileSync(new URL(`face/${mood}.svg`, root), svg(220, 224, face(mood)))
console.log('Placeholder art written.')
