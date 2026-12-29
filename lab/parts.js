// コードで作る3種類の部品: 角の柱、継ぎ目をふさぐ細い柱、坂の足。どれも自動で付き、置く操作は無い。
import { shape } from './models.js'

const H = 3, DEEP = 3      // 1階の高さ、足の深さ (m)
const TONES = {
  wood: [0x7f7164, 0x82583b, 0x785137, 0x897a6c], stone: [0x989080, 0x887860, 0x807060, 0x907860], metal: [0x706860, 0x705038, 0x686058, 0x784830],
}
let seed = 1
const rnd = (a, b) => a + (seed = Math.imul(seed, 48271) >>> 0) / 2 ** 32 * (b - a)

// 箱の集まり。1つ = [中心, 大きさ, 色の番号, かどの丸み]
function build(boxes, uvs) {
  const pos = [], normal = [], uv = [], index = []
  const face = (points, n, c) => {
    const k = pos.length / 3
    for (const p of points) { pos.push(...p); normal.push(...n.map(v => Math.round(v * 127)), 0); uv.push(...uvs[c % uvs.length].map(v => Math.round(v * 65535))) }
    for (let i = 2; i < points.length; i++) index.push(k, k + i - 1, k + i)
  }
  for (const [o, s, c, cut = 0] of boxes) {
    const [a, b, d] = s.map(v => v / 2), t = Math.min(cut, a * .9, d * .9)
    // 上から見た形。cut があれば8角
    const ring = t ? [[a, d - t], [a, t - d], [a - t, -d], [t - a, -d], [-a, t - d], [-a, d - t], [t - a, d], [a - t, d]] : [[a, d], [a, -d], [-a, -d], [-a, d]]
    const at = ([x, z], y) => [o[0] + x, o[1] + y, o[2] + z]
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], n = [p[1] - q[1], 0, q[0] - p[0]], l = Math.hypot(...n)
      face([at(p, -b), at(q, -b), at(q, b), at(p, b)], n.map(v => v / l), c)
    })
    face(ring.map(p => at(p, b)), [0, 1, 0], c)
    face(ring.map(p => at(p, -b)).reverse(), [0, -1, 0], c)
  }
  return shape(new Float32Array(pos), new Int8Array(normal), new Uint16Array(uv), new Uint16Array(index))
}

// 柱。y0 から y1 まで。石は大小を交互に積み、鉄は帯を巻く
const POST = {
  wood: (y0, y1) => [[[0, (y0 + y1) / 2, 0], [.43, y1 - y0, .43], 1, .06], ...bands(y0, y1, .47, .09, 3)],
  metal: (y0, y1) => [[[0, (y0 + y1) / 2, 0], [.5, y1 - y0, .5], 0, .07], ...bands(y0, y1, .54, .13, 1)],
  stone: (y0, y1) => Array.from({ length: Math.round((y1 - y0) * 4) }, (_, i) => {
    const long = i % 2 ? .62 : .54
    return [[0, y0 + .25 * i + .125, 0], [i % 4 > 1 ? long : .53, .244, i % 4 > 1 ? .53 : long], Math.floor(rnd(0, 4)), .03]
  }),
}
const bands = (y0, y1, wide, tall, c) => [.18, 1.5, 2.82].filter(y => y < y1 - y0).map(y => [[0, y0 + y, 0], [wide, tall, wide], c, .07])

// 坂の足。向こうが透けて見える柱。上の端は土台の中、下は土の中
const TOP = .47, LONG = DEEP + TOP, MID = TOP - LONG / 2
const LEG = {
  wood: [[[0, MID, 0], [.26, LONG, .26], 1, .05], [[0, -.09, 0], [.46, .18, .46], 2, .05], [[0, -.5, 0], [.3, .08, .3], 3, .05]],
  metal: [[[0, MID, 0], [.09, LONG, .24], 0], [[-.09, MID, 0], [.05, LONG, .28], 1], [[.09, MID, 0], [.05, LONG, .28], 1], [[0, -.04, 0], [.44, .08, .44], 0]],
  stone: [[[0, -.08, 0], [.56, .16, .56], 0, .04], [[0, TOP / 2, 0], [.44, TOP, .44], 2, .04], ...Array.from({ length: 10 }, (_, i) => [[(i % 3 - 1) * .008, -.3 - .28 * i, (i % 2 - .5) * .012], [i % 2 ? .4 : .44, .272, i % 2 ? .44 : .4], i % 4, .04])],
}
const plain = (m, wide, y0, y1) => [[[0, (y0 + y1) / 2, 0], [wide, y1 - y0, wide], m]]

// find = 色から、色見本の場所を探す関数
export function partModels(find) {
  const out = {}, add = (name, mat, near, mid, far = mid) => {
    seed = 7
    const uvs = TONES[mat].map(find)
    out[name] = { lods: [near, mid, far].map(b => build(b, uvs)), error: [.09, .3] }
  }
  for (const mat of Object.keys(TONES)) {
    const wide = { wood: .43, stone: .54, metal: .5 }[mat]
    add(`building_post_${mat}`, mat, POST[mat](0, H), plain(1, wide, 0, H))
    add(`building_leg_${mat}`, mat, LEG[mat], plain(1, { wood: .26, stone: .42, metal: .24 }[mat], -DEEP, TOP))
    add(`building_seam_${mat}`, mat, [[[0, H / 2, 0], [.12, H - .02, .1], 1]], [])
  }
  return out
}
