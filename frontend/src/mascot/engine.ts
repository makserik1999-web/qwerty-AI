/* The mascot: a blue atom-cube holding a piece of chalk.

   Ported from the approved demo (akron-mascot.html) with the animation kept as
   it was: every number of the pose is a spring, the emotion only moves the
   springs' targets, and `live` wiggles them on top. What the demo had and the
   product does not: the emotion buttons and hotkeys, the giant word behind the
   character and the page background that changed with the mood - here the
   page belongs to the app, and the app picks the emotion.

   Coordinates are the original drawing's 1024x1024 system; the <svg> shows
   the window `VIEWBOX` of it.

   It draws with SVG attributes from requestAnimationFrame, not through React:
   sixty re-renders a second of a few hundred nodes would cost more than the
   drawing itself. The loop stops while the tab is hidden or the mascot is off
   screen, so a corner of the home page does not keep a laptop busy. */

export const EMOTIONS = [
  'idle',
  'hello',
  'joy',
  'laugh',
  'surprise',
  'love',
  'think',
  'teach',
  'eureka',
  'sad',
  'angry',
  'sleep',
] as const
export type Emotion = (typeof EMOTIONS)[number]

export const VIEWBOX = { x: 110, y: 165, w: 800, h: 735 }

const NS = 'http://www.w3.org/2000/svg'
type Attrs = Record<string, string | number>

function el<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Attrs = {},
  parent?: Element,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, name)
  for (const key in attrs) node.setAttribute(key, String(attrs[key]))
  if (parent) parent.appendChild(node)
  return node
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const R = Math.PI / 180
const TAU = Math.PI * 2
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const f = (n: number) => n.toFixed(1)
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const INK = '#15233f'
/* Signs, rays and "z" float over the page, not over the character, so they
   take the page's ink: dark on the light theme, light on the dark one. The
   demo switched them by its own background colour instead. */
const PAGE_INK = 'var(--mascot-ink, #15233f)'

/* ───────────── поза по умолчанию = исходная картинка ─────────────
   Все координаты — в системе исходника 1024×1024. Любое число здесь
   плавно пружинит при смене эмоции.                                  */
// бровь: внутр. край, подъём дуги, внеш. край
const bL = (i: number, l: number, o: number) => [494, 402 + i, 474, 402 + i - l, 440, 404 + o - l, 412, 406 + o]
const bR = (i: number, l: number, o: number) => [549, 396 + i, 568, 394 + i - l, 596, 391 + o - l, 618, 393 + o]

type Layer = 'back' | 'mid' | 'top'
type HandKind = 'fist' | 'open' | 'point' | 'chalk'

const BASE = {
  off: [0, 0],
  tilt: [0],
  amp: [10],
  spd: [1.7],
  col: hex('#58b5ee'),
  //      mU  mL  наклон века, подъём щеки, зрачок x,y, размер зрачка, масштаб глаза
  eL: [0.0, 1, 0, 1, -6, 5, 1, 1],
  eR: [0.0, 1, 0, 0, -6, 5, 1, 1],
  look: [0.55],
  heart: [0],
  shine: [1],
  bL: [500, 397, 484, 420, 440, 360, 411, 392],
  bR: [554, 388, 562, 360, 586, 350, 605, 369],
  //  угол л., упр.1, упр.2, угол п., раскрытие1, раскрытие2, ширина низа
  m: [468, 491, 490, 511, 524, 519, 552, 509, 0, 0, 0],
  teeth: [0],
  grit: [0],
  tongue: [0],
  dim: [1, 0],
  chin: [1],
  frown: [1],
  blush: [0],
  aL: [313, 610, 200, 558, 0],
  aR: [769, 472, 757, 532, 0],
  rA: [493, 494, 328, 92, 34.5],
  rB: [503, 512, 302, 86, -43],
  sL: [322, 516],
  rw: [1],
  eSpeed: [1],
}
type NumKey = keyof typeof BASE
const KEYS = Object.keys(BASE) as NumKey[]

interface Pose extends Record<NumKey, number[]> {
  zL: Layer
  zR: Layer
  hL: HandKind
}
type Live = Record<NumKey, number[]> & { _sq: number; _beat: number }

interface EmotionDef {
  id: Emotion
  p: Partial<Pose>
  pose?: Pose
  enter?: (m: MascotEngine) => void
  leave?: (m: MascotEngine) => void
  live?: (t: number, p: Live, m: MascotEngine) => void
  fx?: (t: number, m: MascotEngine) => void
}

/* ───────────── эмоции ─────────────
   Demo names normal / explain / anger are idle / teach / angry here. */
const E: EmotionDef[] = [
  {
    id: 'idle',
    p: {},
    live(t, p) {
      const c = t % 5
      if (c > 3.2 && c < 3.9) {
        const k = Math.abs(Math.sin(((c - 3.2) / 0.7) * TAU))
        for (let i = 1; i < 8; i += 2) p.bR[i] -= k * 13
      }
      p.aR[4] += Math.sin(t * 1.7) * 5
      p.aR[1] += Math.sin(t * 1.7 - 0.6) * 4
    },
  },

  {
    id: 'hello',
    p: {
      tilt: [2],
      eL: [-0.22, 1, 0, 0.8, -1, 2, 1, 1],
      eR: [-0.3, 1, 0, 0, -1, 2, 1, 1],
      look: [0.8],
      bR: [553, 380, 562, 350, 588, 340, 608, 360],
      m: [460, 491, 486, 511, 538, 514, 568, 490, 36, 34, 6],
      tongue: [0.9],
      teeth: [11],
      dim: [1, 0],
      chin: [0],
      frown: [0.4],
      aL: [186, 428, 252, 560, -14],
      zL: 'back',
      sL: [330, 540],
      hL: 'open',
    },
    live(t, p) {
      const s = Math.sin(t * 9)
      p.aL[4] += s * 24
      p.aL[0] += s * 13
      p.tilt[0] += Math.sin(t * 2.2) * 2
    },
  },

  {
    id: 'joy',
    p: {
      eL: [-0.8, -0.8, 0, 0, 0, 0, 1, 1],
      eR: [-0.8, -0.8, 0, 0, 0, 0, 1, 1],
      bL: bL(-26, 16, -18),
      bR: bR(-26, 16, -18),
      m: [450, 492, 484, 508, 544, 498, 576, 480, 72, 76, 12],
      tongue: [1],
      teeth: [15],
      dim: [1, 1],
      chin: [0],
      frown: [0],
      blush: [0.7],
      aL: [172, 408, 226, 560, -30],
      zL: 'back',
      sL: [330, 540],
      hL: 'open',
      aR: [800, 372, 800, 520, 6],
      amp: [0],
      eSpeed: [2.2],
    },
    live(t, p, m) {
      const b = Math.abs(Math.sin(t * 4.6))
      p.off[1] -= b * 58 * m.calm
      p._sq = (1 - b) * 0.07 * m.calm
      p.tilt[0] += Math.sin(t * 4.6) * 5 * m.calm
      p.aL[1] += Math.sin(t * 9) * 14
      p.aR[1] -= Math.sin(t * 9) * 14
    },
    fx(_t, m) {
      m.every('a', 0.22, () => m.spark(rnd(220, 790), rnd(210, 400)))
    },
  },

  {
    id: 'laugh',
    p: {
      tilt: [-6],
      eL: [-0.7, -0.7, 0, 0, 0, 0, 1, 1],
      eR: [-0.7, -0.7, 0, 0, 0, 0, 1, 1],
      bL: bL(-20, 22, -10),
      bR: bR(-20, 22, -10),
      m: [440, 486, 478, 496, 550, 484, 586, 470, 104, 108, 10],
      tongue: [1],
      teeth: [18],
      dim: [1, 1],
      chin: [0],
      frown: [0],
      blush: [0.9],
      aL: [352, 598, 222, 600, 0],
      zL: 'mid',
      aR: [772, 566, 762, 500, 52],
      eSpeed: [1.8],
    },
    live(t, p, m) {
      const h = Math.sin(t * 21) * m.calm
      const g = 0.6 + 0.4 * Math.sin(t * 2.1)
      p.off[1] += h * 7 * g
      p._sq = h * 0.018 * g
      p.m[8] += h * 9
      p.m[9] += h * 9
      p.tilt[0] += Math.sin(t * 2.1) * 6 * m.calm
      p.aR[1] += h * 8
    },
    fx(_t, m) {
      m.every('a', 0.3, (i) =>
        m.drop(
          i % 2 ? 404 : 630,
          i % 2 ? 430 : 415,
          i % 2 ? -rnd(90, 170) : rnd(90, 170),
          -rnd(120, 200),
          '#e8f9ff',
        ),
      )
    },
  },

  {
    id: 'surprise',
    p: {
      eL: [-1, 1, 0, 0, 0, 0, 0.5, 1.2],
      eR: [-1, 1, 0, 0, 0, 0, 0.5, 1.2],
      bL: bL(-44, 24, -36),
      bR: bR(-44, 24, -36),
      m: [488, 522, 488, 490, 538, 487, 538, 519, 74, 74, 0],
      tongue: [0.4],
      dim: [0, 0],
      chin: [0],
      frown: [0],
      look: [0.4],
      aL: [206, 468, 262, 590, -52],
      zL: 'back',
      sL: [330, 545],
      hL: 'open',
      aR: [812, 452, 744, 566, 20],
      rA: [493, 494, 350, 102, 34.5],
      rB: [503, 512, 326, 96, -43],
      eSpeed: [0.4],
    },
    enter(m) {
      m.kick(-900, 0)
      for (let i = 0; i < 9; i++) m.ray((i / 9) * TAU)
    },
    live(t, p, m) {
      p.off[0] += Math.sin(t * 40) * Math.max(0, 2.4 - t * 1.2) * 2 * m.calm
    },
  },

  {
    id: 'love',
    p: {
      tilt: [-4],
      eL: [-1, 1, 0, 0, 0, 0, 1, 1.06],
      eR: [-1, 1, 0, 0, 0, 0, 1, 1.06],
      heart: [1],
      look: [0],
      bL: bL(-30, 16, -16),
      bR: bR(-30, 16, -16),
      m: [456, 496, 486, 522, 540, 516, 570, 486, 30, 32, 6],
      tongue: [1],
      dim: [1, 1],
      chin: [0],
      frown: [0],
      blush: [1],
      aL: [404, 572, 262, 680, 24],
      zL: 'top',
      sL: [332, 588],
      hL: 'open',
      aR: [746, 556, 748, 470, -30],
    },
    live(t, p, m) {
      const b = Math.pow(Math.abs(Math.sin(t * 3.2)), 6)
      p._beat = b
      p._sq = -b * 0.03 * m.calm
      p.tilt[0] += Math.sin(t * 1.6) * 4 * m.calm
    },
    fx(_t, m) {
      m.every('a', 0.38, (i) => m.heart(i % 2 ? rnd(190, 320) : rnd(680, 800), rnd(380, 620)))
    },
  },

  {
    id: 'think',
    p: {
      tilt: [6],
      eL: [-0.45, 1, 0, 0, 9, -13, 0.95, 1],
      eR: [-0.75, 1, 0, 0, 9, -13, 0.95, 1],
      look: [0.1],
      bL: bL(-2, 4, -4),
      bR: bR(-38, 20, -28),
      m: [486, 512, 500, 505, 524, 512, 546, 501, 0, 0, 0],
      dim: [0, 0],
      chin: [1],
      frown: [0.6],
      aL: [436, 574, 290, 720, 10],
      zL: 'top',
      sL: [332, 596],
      hL: 'point',
      aR: [748, 556, 752, 480, 36],
      eSpeed: [0.6],
    },
    live(t, p) {
      p.aL[4] += Math.sin(t * 5) * 5
      p.tilt[0] += Math.sin(t * 1.1) * 2
      const s = Math.sin(t * 0.8) > 0 ? 1 : -0.9
      p.eL[4] *= s
      p.eR[4] *= s
    },
    fx(_t, m) {
      m.every('a', 0.9, (i) => m.glyph(['?', 'π', 'Σ', '∞', '√', 'x'][i % 6], rnd(600, 690), 250))
    },
  },

  {
    id: 'teach',
    p: {
      off: [-96, 20],
      tilt: [2],
      eL: [-0.2, 1, 0, 0.8, 9, 1, 1, 1],
      eR: [-0.28, 1, 0, 0, 9, 1, 1, 1],
      look: [0],
      bR: [553, 380, 562, 350, 588, 340, 608, 360],
      m: [462, 492, 488, 511, 534, 513, 562, 492, 30, 30, 4],
      tongue: [0.8],
      teeth: [9],
      dim: [1, 0],
      chin: [0],
      frown: [0.4],
      zR: 'top',
    },
    live(t, p, m) {
      const k = Math.max(0, Math.sin(t * 11) * 0.55 + Math.sin(t * 7.3) * 0.45)
      p.m[8] = 8 + k * 44
      p.m[9] = 8 + k * 44
      m.write(t, p)
    },
    leave(m) {
      m.boardOff()
    },
  },

  {
    id: 'eureka',
    p: {
      eL: [-1, 1, 0, 0, 0, -3, 1.15, 1.14],
      eR: [-1, 1, 0, 0, 0, -3, 1.15, 1.14],
      shine: [1.7],
      look: [0.4],
      bL: bL(-40, 20, -30),
      bR: bR(-40, 20, -30),
      m: [452, 496, 486, 510, 544, 500, 576, 484, 74, 78, 12],
      tongue: [1],
      teeth: [15],
      dim: [1, 1],
      chin: [0],
      frown: [0],
      blush: [0.4],
      aR: [806, 356, 806, 520, -8],
      aL: [313, 610, 200, 558, 0],
      eSpeed: [4],
      rA: [493, 494, 344, 98, 34.5],
      rB: [503, 512, 318, 92, -43],
    },
    enter(m) {
      m.kick(-1100, 0)
      for (let i = 0; i < 12; i++) m.ray((i / 12) * TAU)
    },
    live(t, p, m) {
      p.aR[1] += Math.sin(t * 8) * 9
      p.off[1] -= Math.abs(Math.sin(t * 3.4)) * 22 * m.calm
    },
    fx(_t, m) {
      m.every('a', 0.16, () => m.spark(rnd(180, 830), rnd(200, 560)))
      m.every('b', 1.7, () => {
        for (let i = 0; i < 12; i++) m.ray((i / 12) * TAU)
      })
    },
  },

  {
    id: 'sad',
    p: {
      off: [0, 26],
      tilt: [7],
      amp: [5],
      spd: [1],
      col: hex('#6ba6cf'),
      eL: [-0.35, 1, -0.42, 0, -2, 12, 1.1, 1.02],
      eR: [-0.35, 1, 0.42, 0, -4, 12, 1.1, 1.02],
      look: [0.2],
      bL: [498, 374, 478, 372, 446, 392, 416, 410],
      bR: [548, 368, 570, 366, 596, 380, 620, 396],
      m: [474, 532, 490, 502, 536, 498, 556, 524, 0, 0, 0],
      dim: [0, 0],
      chin: [1],
      frown: [0],
      shine: [1.35],
      zL: 'back',
      sL: [332, 540],
      aL: [270, 650, 250, 560, 0],
      aR: [742, 640, 748, 520, 126],
      rA: [494, 560, 322, 66, 17],
      rB: [508, 576, 316, 60, -17],
      eSpeed: [0.45],
    },
    live(t, p, m) {
      const s = Math.max(0, Math.sin(t * 1.4)) * Math.sin(t * 26) * m.calm
      p.off[1] += s * 2.2
      p.m[2] += s * 3
      p.m[4] -= s * 3
    },
    fx(_t, m) {
      m.every('a', 0.75, (i) => m.drop(i % 2 ? 430 : 612, i % 2 ? 470 : 462, 0, 30, '#d9f4ff', 1.25))
    },
  },

  {
    id: 'angry',
    p: {
      tilt: [-2],
      amp: [3],
      col: hex('#f2766c'),
      eL: [-0.3, 1, 0.5, 0.6, 4, 4, 0.66, 1],
      eR: [-0.3, 1, -0.5, 0.6, -4, 4, 0.66, 1],
      look: [0.5],
      bL: [504, 424, 480, 406, 446, 390, 412, 376],
      bR: [542, 418, 564, 398, 592, 376, 614, 360],
      m: [448, 518, 462, 490, 562, 480, 578, 506, 58, 58, 0],
      teeth: [90],
      grit: [1],
      dim: [0, 0],
      chin: [0],
      frown: [1],
      aR: [800, 396, 798, 540, 8],
      eSpeed: [5],
    },
    enter(m) {
      m.kick(500, 0)
    },
    live(t, p, m) {
      p.off[0] += Math.sin(t * 47) * 3.4 * m.calm
      p.off[1] += Math.sin(t * 53) * 2 * m.calm
      p.aR[4] += Math.sin(t * 18) * 13 * m.calm
      p.aR[1] += Math.sin(t * 18) * 9 * m.calm
    },
    fx(_t, m) {
      m.every('a', 0.24, (i) => m.puff(i % 2 ? 330 : 650, i % 2 ? 320 : 296, i % 2 ? -1 : 1))
    },
  },

  {
    id: 'sleep',
    p: {
      off: [0, 44],
      tilt: [12],
      amp: [7],
      spd: [1.1],
      eL: [0.5, 0.5, 0, 0, 0, 0, 1, 1],
      eR: [0.5, 0.5, 0, 0, 0, 0, 1, 1],
      look: [0],
      bL: bL(-4, 8, 4),
      bR: bR(-4, 8, 4),
      m: [496, 522, 496, 512, 524, 509, 524, 519, 18, 18, 0],
      dim: [0, 0],
      chin: [0],
      frown: [0],
      blush: [0.4],
      zL: 'back',
      sL: [332, 540],
      aL: [272, 654, 256, 566, 0],
      aR: [742, 646, 750, 524, 118],
      rA: [490, 600, 330, 54, 9],
      rB: [508, 610, 322, 50, -9],
      eSpeed: [0.18],
    },
    live(t, p) {
      const b = Math.sin(t * 1.1)
      p._sq = -b * 0.022
      p.m[8] += b * 9
      p.m[9] += b * 9
      p.tilt[0] += b * 1.6
    },
    fx(_t, m) {
      m.every('a', 1.15, (i) => m.glyph('z', 640, 300, 0.8 + (i % 3) * 0.3))
    },
  },
]
const BASE_POSE: Pose = { ...BASE, zL: 'mid', zR: 'back', hL: 'fist' }
const byId = Object.fromEntries(E.map((e) => [e.id, e])) as Record<Emotion, EmotionDef>
for (const e of E) e.pose = { ...BASE_POSE, ...e.p }

export function isEmotion(value: unknown): value is Emotion {
  return typeof value === 'string' && value in byId
}

/* ───────────── тело ───────────── */
function roundBox(cx: number, cy: number, hw: number, hh: number, r: number, deg: number) {
  const c = Math.cos(deg * R)
  const s = Math.sin(deg * R)
  const k = r * 0.46
  const P = (x: number, y: number) => f(cx + x * c - y * s) + ' ' + f(cy + x * s + y * c)
  return `M${P(-hw + r, -hh)}L${P(hw - r, -hh)}C${P(hw - k, -hh)} ${P(hw, -hh + k)} ${P(hw, -hh + r)}L${P(hw, hh - r)}C${P(hw, hh - k)} ${P(hw - k, hh)} ${P(hw - r, hh)}L${P(-hw + r, hh)}C${P(-hw + k, hh)} ${P(-hw, hh - k)} ${P(-hw, hh - r)}L${P(-hw, -hh + r)}C${P(-hw, -hh + k)} ${P(-hw + k, -hh)} ${P(-hw + r, -hh)}Z`
}
const BODY = roundBox(498.5, 492, 185, 201, 108, -7.6)

/* руки: сначала весь контур, потом вся заливка — поэтому швов нет */
const W = 11.5
const O = 7 // полутолщина руки и контура
type Stroke = [string, number]
const HANDS: Record<HandKind, { b: Stroke[]; d?: string; chalk?: boolean; front?: Stroke[] }> = {
  fist: { b: [['M0 0l.1 0', 25]], d: 'M-28-5Q-27 9-13 14' },
  open: {
    b: [
      ['M0-4L0-18', 18],
      ['M-11-22L-22-50', 8.5],
      ['M0-26L-1-60', 8.5],
      ['M11-22L19-51', 8.5],
      ['M12-6L34-20', 8.5],
    ],
  },
  point: {
    b: [
      ['M0 0l.1 0', 24],
      ['M6-14L16-50', 9],
    ],
    d: 'M-10 4Q2-4 12 4M-8 14Q2 7 10 14',
  },
  chalk: {
    b: [
      ['M-2-8Q-13-30 1-50', 9.5],
      ['M2-8L22-8', 14],
    ],
    chalk: true,
    front: [
      ['M31-33l4-2', 9],
      ['M37-15l5-2', 8.5],
    ],
  },
}
const SH = { L: [322, 516], R: [688, 511] }

/* орбиты и электроны */
type Ring = number[]
const ringPt = (r: Ring, t: number, grow = 0): [number, number] => {
  const [cx, cy, a, b, d] = r
  const c = Math.cos(t)
  const s = Math.sin(t)
  const e = 0.9
  const x = (a + grow) * Math.sign(c) * Math.abs(c) ** e
  const y = (b + grow) * Math.sign(s) * Math.abs(s) ** e
  const C = Math.cos(d * R)
  const S = Math.sin(d * R)
  return [cx + x * C - y * S, cy + x * S + y * C]
}
const arc = (r: Ring, t0: number, t1: number, n = 72, g = 0) => {
  let d = ''
  for (let i = 0; i <= n; i++) {
    const p = ringPt(r, mix(t0, t1, i / n), g)
    d += (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])
  }
  return d
}
const near = (r: Ring, x: number, y: number) => {
  let best = 0
  let min = 1e9
  for (let t = 0; t < TAU; t += 0.004) {
    const p = ringPt(r, t)
    const d = (p[0] - x) ** 2 + (p[1] - y) ** 2
    if (d < min) {
      min = d
      best = t
    }
  }
  return best
}
/* Where on the orbits the electrons start and the dashes sit. Fixed by the
   drawing, so worked out once for every mascot on the page. */
let ringMarks: { t0: number[]; dashes: [number, number, number, number][] } | null = null
function marks() {
  if (!ringMarks) {
    ringMarks = {
      t0: [near(BASE.rA, 530, 614), near(BASE.rB, 553, 590)],
      dashes: [
        [0, near(BASE.rA, 192, 385), 0.05, 10],
        [0, near(BASE.rA, 212, 420), 0.03, 10],
        [0, near(BASE.rA, 655, 722), 0.035, 10],
        [0, near(BASE.rA, 692, 726), 0.035, 10],
        [1, near(BASE.rB, 685, 262), 0.07, 13],
        [1, near(BASE.rB, 648, 272), 0.005, 9],
      ],
    }
  }
  return ringMarks
}

/* пружины */
const SOFT: Partial<Record<NumKey, [number, number]>> = {
  col: [60, 15],
  look: [60, 14],
  blush: [60, 14],
  heart: [220, 20],
  m: [230, 20],
  eL: [260, 21],
  eR: [260, 21],
  rA: [90, 9],
  rB: [90, 9],
  amp: [40, 12],
  spd: [40, 12],
  eSpeed: [30, 11],
}

/* ───────────── доска: мел реально пишет ───────────── */
const GL: Record<string, [number, ...string[]]> = {
  E: [34, 'M30 0L0 2L1 60L31 58', 'M1 30L24 29'],
  '=': [30, 'M0 24L28 22', 'M1 40L28 39'],
  m: [38, 'M0 26L1 60M0 34Q9 18 16 32L17 60', 'M17 34Q27 18 34 32L35 60'],
  c: [30, 'M28 31Q14 18 4 34Q-2 58 14 60Q24 61 29 52'],
  '²': [18, 'M0 2Q3-8 9-7Q18-5 14 4Q11 11 0 21L17 20'],
  y: [30, 'M2 26L15 50', 'M29 26Q18 64 4 78'],
  x: [30, 'M2 27L27 60', 'M28 26L2 60'],
  π: [36, 'M0 29Q14 25 34 27', 'M10 28L7 60', 'M25 28Q22 58 32 59'],
  '≈': [34, 'M0 28Q8 18 16 26T32 24', 'M0 44Q8 34 16 42T32 40'],
  '3': [30, 'M2 6Q16-6 25 8Q28 24 10 27Q30 28 27 46Q20 64 1 54'],
  ',': [12, 'M7 55Q8 64 2 70'],
  '1': [18, 'M0 14L13 0L13 60'],
  '4': [34, 'M21 0L0 38L32 38', 'M25 20L25 60'],
}
const FORM = ['E=mc²', 'y=x²', 'π≈3,14']
/* The demo's board started at x=735 and its widest formula ran past the
   right edge of a square window; here it starts 71 units left, and the
   character, which steps aside to write, still reaches it. The demo also had
   a dark green page behind the white chalk - on the app's light page the
   chalk needs a board of its own. */
const BOARD_AT = 'translate(664 222) scale(1.06) rotate(-3)'

interface Particle {
  e: SVGElement
  x: number
  y: number
  vx: number
  vy: number
  g: number
  age: number
  life: number
  r: number
  vr: number
  s: number
  grow: number
  fade: number
  sway?: boolean
  pop?: boolean
}

interface Eye {
  n: 'L' | 'R'
  cx: number
  cy: number
  rx: number
  ry: number
  r: number
  pale: SVGEllipseElement
  g: SVGGElement
  pupil: SVGCircleElement
  hi: SVGEllipseElement
  hi2: SVGCircleElement
  hrt: SVGPathElement
  cheek: SVGEllipseElement
  lid: SVGPathElement
  clip: SVGPathElement
}

interface Arm {
  draw: (a: number[], sp?: number[]) => void
  set: (k: HandKind, z: Layer) => void
}

let instances = 0

export class MascotEngine {
  readonly calm: number

  private svg: SVGSVGElement
  private shadow: SVGEllipseElement
  private boardBg: SVGGElement
  private board: SVGGElement
  private G: SVGGElement
  private gloss: SVGGElement
  private face: SVGGElement
  private fxLayer: SVGGElement
  private Z: Record<Layer, SVGGElement>
  private blushG: SVGGElement
  private eyes: Eye[]
  private brows: SVGPathElement[]
  private frown: SVGPathElement
  private chin: SVGPathElement
  private mouthIn: SVGPathElement
  private tongue: SVGEllipseElement
  private teeth: SVGPathElement
  private grit: SVGPathElement
  private mouth: SVGPathElement
  private dims: SVGPathElement[]
  private clipM: SVGPathElement
  private armL: Arm
  private armR: Arm
  private rings: { k: 'rA' | 'rB'; back: SVGPathElement[]; front: SVGPathElement[] }[]
  private electrons: { r: number; b: SVGCircleElement; f: SVGCircleElement; th: number }[]
  private dashes: { r: number; t: number; w: number; e: SVGPathElement }[]
  private t0: number[]

  private S = {} as Record<NumKey, { x: number[]; v: number[] }>
  private sq = { x: 0, v: 0 }
  private hop = { x: 0, v: 0 }
  private parts: Particle[] = []
  private W_ = {
    i: -1,
    paths: [] as { p: SVGPathElement; L: number; x: number }[],
    start: 0,
    g: null as SVGGElement | null,
    emo: -1,
    tx: null as number | null,
    ty: null as number | null,
  }
  private M = new DOMMatrix()
  private cur: EmotionDef = E[0]
  private base: Emotion = 'idle'
  private emoStart = 0
  private ptr = { cx: 0, cy: 0, x: 0, y: 0, on: false, moved: false }
  private lookNow = { x: 0, y: 0 }
  private blinkT = 2
  private blink = 0
  private beat = 0
  private ph = 0
  private phE = 0
  private T = 0
  private timers: Record<string, { n: number; at: number }> = {}
  private back = 0

  private raf = 0
  private prev = 0
  private visible = true
  private onScreen = true
  private observer: IntersectionObserver | null = null
  private cleanups: (() => void)[] = []

  constructor(svg: SVGSVGElement, emotion: Emotion = 'idle') {
    this.svg = svg
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.calm = reduce ? 0.25 : 1
    const id = `mascot${++instances}`
    const { t0, dashes } = marks()
    this.t0 = t0

    /* ───────────── сборка персонажа ───────────── */
    svg.innerHTML = `<defs><clipPath id="${id}-body"><path/></clipPath><clipPath id="${id}-L"><path/></clipPath><clipPath id="${id}-R"><path/></clipPath><clipPath id="${id}-M"><path/></clipPath></defs>`
    svg.querySelector(`#${id}-body path`)!.setAttribute('d', BODY)
    this.shadow = el('ellipse', { cx: 512, cy: 806, rx: 162, ry: 17, fill: '#0a1c3c', opacity: 0.22 }, svg)
    this.boardBg = el('g', {}, svg)
    this.boardBg.style.opacity = '0'
    this.boardBg.style.transition = 'opacity .4s'
    el(
      'rect',
      { x: -22, y: -28, width: 262, height: 128, rx: 16, fill: '#2c6b59', stroke: INK, 'stroke-width': 8, transform: BOARD_AT },
      this.boardBg,
    )
    this.board = el(
      'g',
      { fill: 'none', stroke: '#f4fbf6', 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
      svg,
    )
    this.G = el('g', { class: 'mascot__hit' }, svg)
    const rBack = el('g', {}, this.G)
    const zBack = el('g', {}, this.G)
    const bodyG = el('g', {}, this.G)
    this.face = el('g', {}, this.G)
    const zMid = el('g', {}, this.G)
    const rFront = el('g', {}, this.G)
    const zTop = el('g', {}, this.G)
    this.fxLayer = el('g', { 'pointer-events': 'none' }, svg)
    this.Z = { back: zBack, mid: zMid, top: zTop }

    /* тело */
    el('path', { d: BODY, fill: 'var(--s)' }, bodyG)
    const bc = el('g', { 'clip-path': `url(#${id}-body)` }, bodyG)
    el(
      'path',
      { d: 'M350 270C330 350 335 400 345 450C355 520 360 560 385 595C425 655 500 655 560 642C640 632 690 615 720 575L720 250Z', fill: 'var(--m)' },
      bc,
    )
    el('path', { d: BODY, fill: 'none', stroke: INK, 'stroke-width': 13 }, bodyG)
    this.gloss = el('g', { stroke: '#c4f1fc', 'stroke-width': 15.5, 'stroke-linecap': 'round', fill: 'none' }, bodyG)
    el('path', { d: 'M573 315C606 318 630 341 634.5 369' }, this.gloss)
    el('path', { d: 'M541 316.5l.1 0', 'stroke-width': 17 }, this.gloss)

    /* лицо */
    const face = this.face
    this.blushG = el('g', { fill: '#ff7fa5' }, face)
    el('ellipse', { cx: 404, cy: 492, rx: 27, ry: 15 }, this.blushG)
    el('ellipse', { cx: 628, cy: 468, rx: 24, ry: 15 }, this.blushG)
    this.eyes = (
      [
        ['L', 456, 437, 40, 38],
        ['R', 584, 430, 33.5, 38],
      ] as const
    ).map(([n, cx, cy, rx, ry]) => {
      const pale = el('ellipse', { fill: '#fff', opacity: 0.1 }, face)
      const g = el('g', { 'clip-path': `url(#${id}-${n})` }, face)
      el('rect', { x: cx - 70, y: cy - 70, width: 140, height: 140, fill: '#fff' }, g)
      const pupil = el('circle', { fill: INK }, g)
      const hi = el('ellipse', { fill: '#fff' }, g)
      const hi2 = el('circle', { fill: '#fff' }, g)
      const hrt = el('path', { d: 'M0 9C-3 5-12-1-12-8C-12-14-4-16 0-9C4-16 12-14 12-8C12-1 3 5 0 9Z', fill: '#f0305f' }, g)
      const cheek = el('ellipse', { fill: 'var(--m)' }, g)
      const lid = el(
        'path',
        { fill: 'none', stroke: INK, 'stroke-width': 10.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
        face,
      )
      const clip = svg.querySelector<SVGPathElement>(`#${id}-${n} path`)!
      return { n, cx, cy, rx, ry, pale, g, pupil, hi, hi2, hrt, cheek, lid, clip, r: n === 'L' ? 24 : 22 }
    })
    this.brows = [0, 1].map(() => el('path', { fill: INK, stroke: INK, 'stroke-width': 4, 'stroke-linejoin': 'round' }, face))
    this.frown = el('path', { d: 'M513 391Q522 400 509 410Q516 400 513 391Z', fill: '#2f7fb8' }, face)
    this.chin = el(
      'path',
      { d: 'M496 529Q508 537 517 531Q508 534 496 529Z', fill: '#3f93cf', stroke: '#3f93cf', 'stroke-width': 3, 'stroke-linejoin': 'round' },
      face,
    )
    this.mouthIn = el('path', { fill: '#1a2750' }, face)
    const mg = el('g', { 'clip-path': `url(#${id}-M)` }, face)
    this.tongue = el('ellipse', { fill: '#ff7f92' }, mg)
    this.teeth = el('path', { fill: '#fff' }, mg)
    this.grit = el('path', { fill: 'none', stroke: INK, 'stroke-width': 5 }, mg)
    this.mouth = el(
      'path',
      { fill: 'none', stroke: INK, 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
      face,
    )
    this.dims = [0, 1].map(() =>
      el('path', { d: 'M-9 11Q-9-6 11-6', fill: 'none', stroke: INK, 'stroke-width': 8.5, 'stroke-linecap': 'round' }, face),
    )
    this.clipM = svg.querySelector<SVGPathElement>(`#${id}-M path`)!

    this.armL = this.makeArm('L')
    this.armR = this.makeArm('R')

    this.rings = (['rA', 'rB'] as const).map((k) => {
      const mk = (p: SVGGElement) =>
        ['#8ccbe0', '#aee8fa'].map((c, i) =>
          el('path', { fill: 'none', stroke: c, 'stroke-width': i ? 32 : 43, 'stroke-linejoin': 'round' }, p),
        )
      return { k, back: mk(rBack), front: mk(rFront) }
    })
    this.electrons = [23, 16].map((r) => ({
      r,
      b: el('circle', { r, fill: INK }, rBack),
      f: el('circle', { r, fill: INK }, rFront),
      th: 0,
    }))
    this.dashes = dashes.map(([r, t, w, s]) => ({
      r,
      t,
      w,
      e: el('path', { fill: 'none', stroke: '#a9a0f0', 'stroke-width': s, 'stroke-linecap': 'round' }, rFront),
    }))

    for (const k of KEYS) this.S[k] = { x: [...BASE[k]], v: BASE[k].map(() => 0) }

    this.listen()
    this.set(emotion, true)
    for (const k of KEYS) this.S[k].x = [...this.cur.pose![k]]
    this.tick(0)
    this.loop()
  }

  /** Change the emotion. Setting the one already shown changes nothing. */
  set(emotion: Emotion, first = false) {
    this.base = emotion
    this.show(emotion, first)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    clearTimeout(this.back)
    for (const undo of this.cleanups) undo()
    this.cleanups = []
    this.observer?.disconnect()
    this.svg.innerHTML = ''
  }

  /* ───────────── смена эмоции ───────────── */
  private show(id: Emotion, first = false) {
    const e = byId[id]
    if (!e) return
    const same = e === this.cur && !first
    if (same) return
    if (this.cur.leave) this.cur.leave(this)
    this.cur = e
    this.emoStart = this.T
    this.timers = {}
    if (!first) {
      this.sq.v += 2.1 * this.calm
      this.blink = 1
      e.enter?.(this)
    }
    this.armL.set(e.pose!.hL, e.pose!.zL)
    this.armR.set('chalk', e.pose!.zR)
    this.boardBg.style.opacity = id === 'teach' ? '1' : '0'
  }

  /* A poke. The demo also got angry after five pokes in a row; here the
     mascot is angry at broken things only, never at the teacher. */
  private poke() {
    this.kick(-260, 3.4)
    this.blink = 1
    if (this.cur.id === 'sleep') {
      this.show('surprise')
      const s = this.emoStart
      clearTimeout(this.back)
      this.back = window.setTimeout(() => {
        if (this.cur.id === 'surprise' && this.emoStart === s) this.show(this.base)
      }, 3500)
    }
  }

  /* ───────────── управление ───────────── */
  private listen() {
    const look = (ev: PointerEvent) => {
      this.ptr.cx = ev.clientX
      this.ptr.cy = ev.clientY
      this.ptr.on = true
      this.ptr.moved = true
    }
    const leave = () => {
      this.ptr.on = false
    }
    const poke = () => this.poke()
    const visibility = () => {
      this.visible = document.visibilityState !== 'hidden'
      this.loop()
    }
    window.addEventListener('pointermove', look)
    window.addEventListener('pointerdown', look)
    document.addEventListener('pointerleave', leave)
    document.addEventListener('visibilitychange', visibility)
    this.G.addEventListener('pointerdown', poke)
    this.cleanups.push(
      () => window.removeEventListener('pointermove', look),
      () => window.removeEventListener('pointerdown', look),
      () => document.removeEventListener('pointerleave', leave),
      () => document.removeEventListener('visibilitychange', visibility),
      () => this.G.removeEventListener('pointerdown', poke),
    )
    if (typeof IntersectionObserver === 'function') {
      this.observer = new IntersectionObserver((entries) => {
        this.onScreen = entries.some((entry) => entry.isIntersecting)
        this.loop()
      })
      this.observer.observe(this.svg)
    }
  }

  /* ───────────── цикл ───────────── */
  private loop() {
    const run = this.visible && this.onScreen
    if (!run) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
      return
    }
    if (this.raf) return
    this.prev = 0
    const frame = (now: number) => {
      const dt = this.prev ? Math.min(0.05, (now - this.prev) / 1000) : 0.016
      this.prev = now
      this.tick(dt)
      this.raf = requestAnimationFrame(frame)
    }
    this.raf = requestAnimationFrame(frame)
  }

  private tick(dt: number) {
    this.T += dt
    const n = Math.max(1, Math.ceil(dt / 0.008))
    for (let i = 0; i < n; i++) this.step(dt / n, this.cur.pose!)
    this.draw(dt)
    this.cur.fx?.(this.T - this.emoStart, this)
    this.stepParts(dt)
  }

  /* ───────────── пружины ───────────── */
  kick(v: number, s: number) {
    this.hop.v += v * this.calm
    this.sq.v += s
  }

  private step(dt: number, pose: Pose) {
    for (const k of KEYS) {
      const [K, D] = SOFT[k] || [150, 15]
      const s = this.S[k]
      const T = pose[k]
      for (let i = 0; i < T.length; i++) {
        s.v[i] += ((T[i] - s.x[i]) * K - s.v[i] * D) * dt
        s.x[i] += s.v[i] * dt
      }
    }
    const { sq, hop } = this
    sq.v += (-sq.x * 260 - sq.v * 11) * dt
    sq.x += sq.v * dt
    hop.v += (-hop.x * 95 - hop.v * 8) * dt
    hop.x += hop.v * dt
    if (hop.x > 26) {
      hop.x = 26
      sq.v += Math.abs(hop.v) * 0.004
      hop.v *= -0.3
    }
  }

  /* ───────────── частицы ───────────── */
  every(key: string, gap: number, fn: (n: number) => void) {
    const s = this.timers[key] || (this.timers[key] = { n: 0, at: this.T + 0.25 })
    if (this.T >= s.at) {
      s.at = this.T + gap / (this.calm < 1 ? 0.5 : 1)
      fn(s.n++)
    }
  }

  private part(name: 'path' | 'circle' | 'text', a: Attrs, o: Partial<Particle>, txt?: string) {
    if (this.parts.length > 60) return
    const e = el(name, a, this.fxLayer)
    if (txt) e.textContent = txt
    this.parts.push({ e, x: 0, y: 0, vx: 0, vy: 0, g: 0, age: 0, life: 1, r: 0, vr: 0, s: 1, grow: 0, fade: 0.6, ...o })
  }

  private toRoot(x: number, y: number) {
    return new DOMPoint(x, y).matrixTransform(this.M)
  }

  spark(x: number, y: number) {
    this.part(
      'path',
      { d: 'M0-15Q2-2 15 0Q2 2 0 15Q-2 2-15 0Q-2-2 0-15Z', fill: Math.random() < 0.5 ? '#fff' : '#ff7a4d', stroke: INK, 'stroke-width': 1.5 },
      { x, y, vy: -30, life: 0.8, s: rnd(0.6, 1.5), vr: 120, pop: true },
    )
  }

  heart(x: number, y: number) {
    this.part(
      'path',
      { d: 'M0 9C-3 5-12-1-12-8C-12-14-4-16 0-9C4-16 12-14 12-8C12-1 3 5 0 9Z', fill: '#f0305f', stroke: INK, 'stroke-width': 2.5 },
      { x, y, vy: -rnd(90, 140), vx: rnd(-25, 25), life: 2, s: rnd(1.2, 2.3), sway: true, pop: true },
    )
  }

  drop(x: number, y: number, vx: number, vy: number, c: string, life = 1) {
    const p = this.toRoot(x, y)
    this.part(
      'path',
      { d: 'M0-15C5-5 9 0 9 6A9 9 0 0 1-9 6C-9 0-5-5 0-15Z', fill: c, stroke: INK, 'stroke-width': 3 },
      { x: p.x, y: p.y, vx, vy, g: 420, life, s: 1.1, pop: true },
    )
  }

  puff(x: number, y: number, d: number) {
    const p = this.toRoot(x, y)
    this.part(
      'circle',
      { r: 15, fill: '#fff', stroke: INK, 'stroke-width': 2 },
      { x: p.x, y: p.y, vx: d * rnd(60, 130), vy: -rnd(110, 180), life: 0.9, s: 0.6, grow: 1.3, fade: 0.1 },
    )
  }

  glyph(c: string, x: number, y: number, s = 1) {
    const p = this.toRoot(x, y)
    this.part(
      'text',
      { fill: PAGE_INK, 'font-size': 54, 'font-weight': 800, 'text-anchor': 'middle' },
      { x: p.x, y: p.y, vx: rnd(18, 40), vy: -60, life: 2.3, s: s * 0.8, grow: 0.28, sway: true, r: rnd(-12, 12), pop: true },
      c,
    )
  }

  ray(a: number) {
    this.part(
      'path',
      { d: 'M0 0L46 0', stroke: PAGE_INK, 'stroke-width': 11, 'stroke-linecap': 'round' },
      { x: 497 + Math.cos(a) * 300, y: 480 + Math.sin(a) * 270, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, life: 0.5, r: a / R, s: 1, fade: 0.2 },
    )
  }

  private dust(x: number, y: number) {
    this.part('circle', { r: rnd(2, 4), fill: '#fff' }, { x, y, vx: rnd(-30, 30), vy: rnd(0, 30), g: 220, life: 0.7 })
  }

  private stepParts(dt: number) {
    this.parts = this.parts.filter((p) => {
      p.age += dt
      if (p.age >= p.life) {
        p.e.remove()
        return false
      }
      p.vy += p.g * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.r += p.vr * dt
      p.s += p.grow * dt
      const k = p.age / p.life
      const inn = p.pop ? clamp(p.age * 7, 0, 1) : 1
      p.e.setAttribute(
        'transform',
        `translate(${f(p.x + (p.sway ? Math.sin(p.age * 4 + p.life) * 12 : 0))} ${f(p.y)}) rotate(${f(p.r)}) scale(${(p.s * inn).toFixed(2)})`,
      )
      p.e.setAttribute('opacity', (k > p.fade ? 1 - (k - p.fade) / (1 - p.fade) : 1).toFixed(2))
      return true
    })
  }

  /* ───────────── доска ───────────── */
  boardOff() {
    this.board.style.opacity = '0'
  }

  private plan(t: number) {
    const W_ = this.W_
    W_.i++
    this.board.innerHTML = ''
    let x = 0
    const s = FORM[W_.i % FORM.length]
    const G = el('g', { transform: BOARD_AT }, this.board)
    W_.paths = []
    W_.g = G
    for (const ch of s) {
      const g = GL[ch]
      for (const d of g.slice(1) as string[]) {
        const p = el('path', { d, transform: `translate(${x} 0)` }, G)
        let L = 60
        try {
          L = p.getTotalLength() || 60
        } catch {
          /* a path that is not rendered yet has no length to give */
        }
        p.style.strokeDasharray = L + ' ' + (L + 9)
        p.style.strokeDashoffset = String(L + 4)
        W_.paths.push({ p, L, x })
      }
      x += g[0] + 9
    }
    W_.start = t
    this.board.style.opacity = '1'
  }

  write(t: number, p: Live) {
    const W_ = this.W_
    if (W_.emo !== this.emoStart) {
      W_.emo = this.emoStart
      this.plan(t + 0.35)
    }
    let q = (t - W_.start) * 150
    let last = W_.paths[0]
    let at = 0
    let writing = false
    let done = true
    for (const s of W_.paths) {
      if (q <= 0 && s !== W_.paths[0]) {
        done = false
        break
      }
      last = s
      at = clamp(q, 0, s.L)
      if (q > 0) s.p.style.strokeDashoffset = String(s.L - at + (at <= 0 ? 4 : 0))
      if (q < s.L) {
        done = false
        writing = q > 0
        break
      }
      q -= s.L + 24
    }
    if (done && q > 330) {
      this.board.style.opacity = String(clamp(1 - (q - 330) / 60, 0, 1))
      if (q > 400) this.plan(t + 0.2)
    }
    if (!last || !W_.g) return
    let pt: DOMPoint
    try {
      pt = last.p.getPointAtLength(at)
    } catch {
      return
    }
    const m = W_.g.transform.baseVal.consolidate()?.matrix
    if (!m) return
    let X = (pt.x + last.x) * m.a + pt.y * m.c + m.e
    let Y = (pt.x + last.x) * m.b + pt.y * m.d + m.f
    if (!writing) {
      X += done ? 6 : 0
      Y += done ? 34 : -5
    }
    if (writing && Math.random() < 0.3) this.dust(X, Y)
    W_.tx = W_.tx == null || t < 0.1 ? X : mix(W_.tx, X, 0.45)
    W_.ty = W_.ty == null || t < 0.1 ? Y : mix(W_.ty, Y, 0.45)
    const L = new DOMPoint(W_.tx, W_.ty).matrixTransform(this.M.inverse())
    const rot = 12
    const c = Math.cos(rot * R)
    const s = Math.sin(rot * R)
    const ox = 62 * c + 112 * s
    const oy = 62 * s - 112 * c
    const k = clamp(t * 2.4, 0, 1)
    const hx = L.x - ox
    const hy = L.y - oy
    p.aR[0] = mix(p.aR[0], hx, k)
    p.aR[1] = mix(p.aR[1], hy, k)
    p.aR[2] = mix(p.aR[2], (hx + 688) / 2 + 92, k)
    p.aR[3] = mix(p.aR[3], (hy + 511) / 2 + 86, k)
    p.aR[4] = mix(p.aR[4], rot, k)
  }

  /* ───────────── руки ───────────── */
  private makeArm(side: 'L' | 'R'): Arm {
    const Z = this.Z
    const g = el('g', {}, Z[side === 'L' ? 'mid' : 'back'])
    const out = el('g', { fill: 'none', stroke: INK, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g)
    const inn = el('g', { fill: 'none', stroke: 'var(--m)', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g)
    const a1 = el('path', { 'stroke-width': (W + O) * 2, 'stroke-linecap': 'butt' }, out)
    const h1 = el('g', {}, out)
    const a2 = el('path', { 'stroke-width': W * 2 }, inn)
    const h2 = el('g', {}, inn)
    const h3 = el('g', {}, g)
    let kind = ''
    let z = ''
    const hand = (k: HandKind) => {
      const H = HANDS[k]
      h1.innerHTML = h2.innerHTML = h3.innerHTML = ''
      for (const [d, w] of H.b) {
        el('path', { d, 'stroke-width': (w + O) * 2 }, h1)
        el('path', { d, 'stroke-width': w * 2 }, h2)
      }
      const st = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }
      if (H.d) el('path', { d: H.d, ...st, stroke: INK, 'stroke-width': 6.5 }, h3)
      if (H.chalk) {
        el('path', { d: 'M10-29L56-104', ...st, stroke: INK, 'stroke-width': 33 }, h3)
        el('path', { d: 'M12-32L56-104', ...st, stroke: '#fff', 'stroke-width': 19 }, h3)
        el('path', { d: 'M18-30L61-101', ...st, 'stroke-linecap': 'butt', stroke: '#d8d9ea', 'stroke-width': 6 }, h3)
      }
      for (const [d, w] of H.front || []) el('path', { d, ...st, stroke: INK, 'stroke-width': (w + 6) * 2 }, h3)
      for (const [d, w] of H.front || []) el('path', { d, ...st, stroke: 'var(--m)', 'stroke-width': w * 1.75 }, h3)
    }
    return {
      draw(a, sp) {
        const [sx, sy] = sp || SH[side]
        const [hx, hy, qx, qy, rot] = a
        const d = `M${sx} ${sy}Q${f(qx)} ${f(qy)} ${f(hx)} ${f(hy)}`
        a1.setAttribute('d', d)
        a2.setAttribute('d', d)
        const t = `translate(${f(hx)} ${f(hy)}) rotate(${f(rot)})`
        h1.setAttribute('transform', t)
        h2.setAttribute('transform', t)
        h3.setAttribute('transform', t)
      },
      set(k, layer) {
        if (k !== kind) {
          hand(k)
          kind = k
        }
        if (layer !== z) {
          Z[layer].appendChild(g)
          z = layer
        }
      },
    }
  }

  /* ───────────── отрисовка кадра ───────────── */
  private drawEye(e: Eye, pose: number[], bl: number) {
    let [mU, mL, k] = pose
    const [, , , ck, px, py, pr, sc] = pose
    const rx = e.rx * sc
    const ry = e.ry * sc
    const rot = -5 * R
    const c = Math.cos(rot)
    const s = Math.sin(rot)
    const cy = e.cy - (sc - 1) * 26
    const open = mL - mU
    if (open > 0.35) {
      mU = mix(mU, 0.62, bl)
      mL = mix(mL, 0.7, bl)
      k *= 1 - bl
    }
    const n = 18
    const A: [number, number][] = []
    const B: [number, number][] = []
    const P = (x: number, y: number) => f(e.cx + x * c * rx - y * s * ry) + ' ' + f(cy + x * s * rx + y * c * ry)
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * (1 - i / n)
      const x = Math.cos(a)
      const q = Math.sin(a)
      const lo = mL * q
      const hi = Math.min(Math.max(mU * q + k * x, -q), Math.max(lo, -q))
      A.push([x, hi])
      B.unshift([x, lo])
    }
    e.clip.setAttribute('d', 'M' + A.map((a) => P(...a)).join('L') + 'L' + B.map((a) => P(...a)).join('L') + 'Z')
    e.g.setAttribute('visibility', open - bl * 2 < 0.12 ? 'hidden' : 'visible')
    const flat = 1 - clamp(Math.abs(mU) * 2, 0, 1)
    const ext = 1.04 + 0.02 * flat
    const LA =
      open < 0.35 || bl > 0.4 ? A : A.filter((a, i) => B[n - i][1] - a[1] > 0.04 || (a[1] <= 0.02 && Math.abs(k) < 0.05))
    e.lid.setAttribute('d', 'M' + LA.map((a) => P(a[0] * ext, a[1] - 0.03)).join('L'))
    const h = this.S.heart.x[0]
    const lookNow = this.lookNow
    const X = e.cx + px * (1 - h) + lookNow.x * 12
    const Y = cy + py * (1 - h) + lookNow.y * 11
    const r = Math.max(0, e.r * pr * (1 - h))
    const sh = this.S.shine.x[0]
    e.pupil.setAttribute('cx', String(X))
    e.pupil.setAttribute('cy', String(Y))
    e.pupil.setAttribute('r', String(r))
    const hr = Math.max(0, (r / 24) * sh)
    e.hi.setAttribute('cx', String(X + r * 0.52))
    e.hi.setAttribute('cy', String(Y - r * mix(0.12, 0.42, clamp(-mU, 0, 1))))
    e.hi.setAttribute('rx', String(8.5 * hr))
    e.hi.setAttribute('ry', String(6.5 * hr * mix(0.9, 1.15, clamp(-mU, 0, 1))))
    e.hi2.setAttribute('cx', String(X - r * 0.42))
    e.hi2.setAttribute('cy', String(Y + r * 0.42))
    e.hi2.setAttribute('r', String(Math.max(0, (sh - 1) * 7 * hr)))
    e.hrt.setAttribute(
      'transform',
      `translate(${f(e.cx)} ${f(cy + 4)}) rotate(-5) scale(${Math.max(0, h * (1.9 + (e.n === 'L' ? 0.2 : 0)) * (1 + 0.18 * this.beat)).toFixed(2)})`,
    )
    e.cheek.setAttribute('cx', String(e.cx + 3))
    e.cheek.setAttribute('cy', String(cy + ry + 16 - ck * 3))
    e.cheek.setAttribute('rx', '26')
    e.cheek.setAttribute('ry', String(Math.max(0, 20 * ck)))
    e.pale.setAttribute(
      'opacity',
      e.n === 'L' ? (0.1 * clamp((open - 0.5) * 3, 0, 1) * clamp((1.6 - open) * 3, 0, 1)).toFixed(3) : '0',
    )
    e.pale.setAttribute('cx', String(e.cx))
    e.pale.setAttribute('cy', String(cy))
    e.pale.setAttribute('rx', String(rx))
    e.pale.setAttribute('ry', String(ry))
  }

  private draw(dt: number) {
    const p = {} as Live
    for (const k of KEYS) p[k] = this.S[k].x.slice()
    p._sq = 0
    p._beat = 0
    const t = this.T - this.emoStart
    this.cur.live?.(t, p, this)
    this.beat = p._beat

    // взгляд
    const ptr = this.ptr
    if (ptr.moved) {
      ptr.moved = false
      const r = this.svg.getBoundingClientRect()
      if (r.width > 0) {
        ptr.x = clamp((ptr.cx - r.left - r.width / 2) / (r.width * 0.3), -1, 1)
        ptr.y = clamp((ptr.cy - r.top - r.height * 0.42) / (r.height * 0.45), -1, 1)
      }
    }
    const lw = p.look[0]
    const lookNow = this.lookNow
    const T = this.T
    lookNow.x += ((ptr.on ? ptr.x : Math.sin(T * 0.5) * 0.5) * lw - lookNow.x) * Math.min(1, dt * 9)
    lookNow.y += ((ptr.on ? ptr.y : 0) * lw - lookNow.y) * Math.min(1, dt * 9)

    // корпус
    this.ph += dt * p.spd[0]
    const calm = this.calm
    const fl = Math.sin(this.ph * 1) * p.amp[0] * calm
    const q = clamp(this.sq.x + p._sq, -0.2, 0.25)
    const dy = p.off[1] + fl + this.hop.x
    const ti = p.tilt[0] + Math.sin(this.ph * 0.7) * 0.8 * calm
    const M = new DOMMatrix()
      .translate(p.off[0], dy)
      .translate(497, 690)
      .scale(1 + q * 0.8, 1 - q)
      .translate(-497, -690)
      .translate(497, 500)
      .rotate(ti)
      .translate(-497, -500)
    this.M = M
    this.G.setAttribute('transform', `matrix(${[M.a, M.b, M.c, M.d, M.e, M.f].map((v) => v.toFixed(4)).join()})`)
    const hgt = clamp(1 - (dy / -150) * 0.35, 0.6, 1.08)
    this.shadow.setAttribute('cx', String(512 + p.off[0]))
    this.shadow.setAttribute('rx', String(162 * hgt))
    this.shadow.setAttribute('ry', String(17 * hgt))
    const c = p.col.map((v) => clamp(Math.round(v), 0, 255))
    const sh = [c[0] * 0.68, c[1] * 0.875, c[2] * 0.905].map(Math.round)
    this.svg.style.setProperty('--m', `rgb(${c})`)
    this.svg.style.setProperty('--s', `rgb(${c[0] > c[2] ? c.map((v) => Math.round(v * 0.8)) : sh})`)

    // лицо
    this.face.setAttribute('transform', `translate(${f(lookNow.x * 9)} ${f(lookNow.y * 6)})`)
    this.gloss.setAttribute('transform', `translate(${f(-lookNow.x * 3)} ${f(-lookNow.y * 2)})`)
    this.blinkT -= dt
    if (this.blinkT < 0) {
      this.blinkT = rnd(2.2, 5.2)
      this.blink = 1
    }
    this.blink = Math.max(0, this.blink - dt * 5.5)
    const bl = this.blink > 0 ? Math.sin(Math.min(1, this.blink) * Math.PI) : 0
    this.drawEye(this.eyes[0], p.eL, bl)
    this.drawEye(this.eyes[1], p.eR, bl)
    this.brows[0].setAttribute('d', browPath(p.bL))
    this.brows[1].setAttribute('d', browPath(p.bR))
    this.blushG.setAttribute('opacity', String(clamp(p.blush[0], 0, 1) * 0.55))
    this.frown.setAttribute('opacity', String(clamp(p.frown[0], 0, 1) * 0.8))
    this.chin.setAttribute('opacity', String(clamp(p.chin[0], 0, 1) * 0.8))
    const m = p.m
    const d1 = Math.max(0, m[8])
    const d2 = Math.max(0, m[9])
    const op = Math.max(d1, d2)
    const top = `M${f(m[0])} ${f(m[1])}C${f(m[2])} ${f(m[3])} ${f(m[4])} ${f(m[5])} ${f(m[6])} ${f(m[7])}`
    const bot = `C${f(m[4] + m[10])} ${f(m[5] + d2)} ${f(m[2] - m[10])} ${f(m[3] + d1)} ${f(m[0])} ${f(m[1])}`
    const whole = top + (op > 3 ? bot + 'Z' : '')
    this.mouth.setAttribute('d', whole)
    const md = op > 3 ? whole : 'M0 0'
    this.mouthIn.setAttribute('d', md)
    this.clipM.setAttribute('d', md)
    const mx = (m[0] + m[6]) / 2
    const my = (m[1] + m[7]) / 2
    const by = 0.25 * my + 0.75 * ((m[3] + m[5]) / 2 + op)
    this.tongue.setAttribute('cx', String(mx))
    this.tongue.setAttribute('cy', String(by + 4))
    this.tongue.setAttribute('rx', String(Math.max(0, (m[6] - m[0]) * 0.33)))
    this.tongue.setAttribute('ry', String(Math.max(0, op * 0.38 * p.tongue[0])))
    const th = Math.max(0, p.teeth[0])
    this.teeth.setAttribute(
      'd',
      th > 1
        ? `${top}L${f(m[6] + 20)} ${f(m[7] + th)}C${f(m[4])} ${f(m[5] + th + 6)} ${f(m[2])} ${f(m[3] + th + 6)} ${f(m[0] - 20)} ${f(m[1] + th)}Z`
        : 'M0 0',
    )
    this.grit.setAttribute('opacity', String(clamp(p.grit[0], 0, 1)))
    let gd = `M${f(m[0] - 5)} ${f(my + 8)}L${f(m[6] + 5)} ${f(my - 2 + 8 - 6)}`
    for (let i = 1; i < 5; i++) {
      const x = mix(m[0], m[6], i / 5)
      gd += `M${f(x)} ${f(my - 50)}L${f(x + 6)} ${f(my + 60)}`
    }
    this.grit.setAttribute('d', gd)
    this.dims[0].setAttribute('transform', `translate(${f(m[0])} ${f(m[1])}) scale(${clamp(p.dim[0], 0, 1.2).toFixed(2)})`)
    this.dims[1].setAttribute(
      'transform',
      `translate(${f(m[6])} ${f(m[7])}) scale(${(-clamp(p.dim[1], 0, 1.2)).toFixed(2)} ${clamp(p.dim[1], 0, 1.2).toFixed(2)})`,
    )
    this.dims[0].setAttribute('visibility', p.dim[0] < 0.06 ? 'hidden' : 'visible')
    this.dims[1].setAttribute('visibility', p.dim[1] < 0.06 ? 'hidden' : 'visible')
    this.armL.draw(p.aL, p.sL)
    this.armR.draw(p.aR)

    // орбиты
    this.phE += dt * p.eSpeed[0] * 1.25 * (calm < 1 ? 0.5 : 1)
    const RR = this.rings.map((r, i) => {
      const a = p[r.k].slice()
      a[4] += Math.sin(T * 1.1 + i * 2) * 1.6 * calm
      a[3] += Math.sin(T * 1.4 + i * 3) * 4 * calm
      a[0] -= lookNow.x * 4
      a[1] -= lookNow.y * 3
      r.front.forEach((e, j) => e.setAttribute('d', arc(a, -0.02 - j * 0.06, Math.PI + 0.02 + j * 0.06)))
      const bk = arc(a, Math.PI - 0.02, TAU + 0.02)
      r.back.forEach((e) => e.setAttribute('d', bk))
      return a
    })
    const phE = this.phE
    this.electrons.forEach((e, i) => {
      const a = phE - 0.72 * Math.sin(phE)
      const th = this.t0[i] + (i ? 1 : -1) * a
      const P = ringPt(RR[i], th)
      const fr = Math.sin(th) > -0.3
      for (const [node, v] of [
        [e.f, fr],
        [e.b, !fr],
      ] as const) {
        node.setAttribute('visibility', v ? 'visible' : 'hidden')
        node.setAttribute('cx', f(P[0]))
        node.setAttribute('cy', f(P[1]))
      }
      e.th = th
    })
    const quiet = this.cur.id === 'sleep' || this.cur.id === 'sad'
    for (const d of this.dashes) {
      d.e.setAttribute('d', arc(RR[d.r], d.t - d.w, d.t + d.w, 6, d.r ? 39 : 37))
      const dd = Math.cos(this.electrons[d.r].th - d.t)
      d.e.setAttribute('opacity', (0.55 + 0.45 * dd).toFixed(2))
      d.e.setAttribute('visibility', quiet ? 'hidden' : 'visible')
    }
  }
}

const cub = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
}
function browPath(b: number[]) {
  const up: string[] = []
  const dn: string[] = []
  const n = 16
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const x = cub(b[0], b[2], b[4], b[6], t)
    const y = cub(b[1], b[3], b[5], b[7], t)
    const t2 = Math.min(1, t + 0.01)
    const t1 = t2 - 0.02
    const dx = cub(b[0], b[2], b[4], b[6], t2) - cub(b[0], b[2], b[4], b[6], t1)
    const dy = cub(b[1], b[3], b[5], b[7], t2) - cub(b[1], b[3], b[5], b[7], t1)
    const l = Math.hypot(dx, dy) || 1
    const w = mix(5.2, 1.2, t * t)
    up.push(f(x - (dy / l) * w) + ' ' + f(y + (dx / l) * w))
    dn.unshift(f(x + (dy / l) * w) + ' ' + f(y - (dx / l) * w))
  }
  return 'M' + up.concat(dn).join('L') + 'A5.2 5.2 0 0 0 ' + up[0] + 'Z'
}
