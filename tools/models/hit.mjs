// 当たり判定を作る。建材はマス通り、小物は細かい段の箱、岩は段の箱、入れる所は面のままか、手で書いた箱。
import { simplify, weld } from './lod.mjs'

const M = .5, C = M / 2, FINE = M / 4, TALL = 1.5      // 1マス、岩を測る細かさ、小物を測る細かさ、幹の箱1つの高さ
const r3 = v => Math.round(v * 1000) / 1000
const box = (a, b) => [0, 1, 2].map(k => r3((a[k] + b[k]) / 2)).concat([0, 1, 2].map(k => r3(b[k] - a[k])))

export function bounds(points) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], points[i]); hi[i % 3] = Math.max(hi[i % 3], points[i])
  }
  return [lo, hi]
}

// 真上から見て (x, z) にある、いちばん高い面の高さ
function above(tris, x, z) {
  let y = -Infinity
  for (const [a, b, c] of tris) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
    if (Math.abs(d) < 1e-9) continue
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
    if (u >= 0 && v >= 0 && u + v <= 1) y = Math.max(y, u * a[1] + v * b[1] + (1 - u - v) * c[1])
  }
  return y
}

// 高さ y の輪切り。つながった線ごとの、x と z の範囲
function slice(pos, index, y) {
  const up = new Map(), root = k => { while (up.get(k) !== k) k = up.get(k); return k }, ends = []
  for (let t = 0; t < index.length; t += 3) {
    const cut = []
    for (let n = 0; n < 3; n++) {
      const a = index[t + n] * 3, b = index[t + (n + 1) % 3] * 3, s = (y - pos[a + 1]) / (pos[b + 1] - pos[a + 1])
      if (pos[a + 1] < y !== pos[b + 1] < y) cut.push([pos[a] + (pos[b] - pos[a]) * s, pos[a + 2] + (pos[b + 2] - pos[a + 2]) * s])
    }
    if (cut.length < 2) continue
    const keys = cut.map(p => p.map(v => Math.round(v * 500)).join())
    for (const k of keys) if (!up.has(k)) up.set(k, k)
    up.set(root(keys[0]), root(keys[1]))
    cut.forEach((p, n) => ends.push([keys[n], p]))
  }
  const rings = new Map(), met = new Map()      // closed = 線の両はしがつながった輪 (薄い葉の切り口は、つながらない)
  for (const [k] of ends) met.set(k, (met.get(k) ?? 0) + 1)
  for (const [k, p] of ends) {
    const r = rings.get(root(k)) ?? { lo: [...p], hi: [...p], closed: true }
    if (met.get(k) < 2) r.closed = false
    for (const n of [0, 1]) { r.lo[n] = Math.min(r.lo[n], p[n]); r.hi[n] = Math.max(r.hi[n], p[n]) }
    rings.set(root(k), r)
  }
  return [...rings.values()]
}

// 部品の三角形を、物の原点からの点3つずつに
const faces = parts => parts.flatMap(({ pos, index, at }) => Array.from({ length: index.length / 3 }, (_, t) => [0, 1, 2].map(n => [0, 1, 2].map(k => pos[index[t * 3 + n] * 3 + k] + at[k]))))

// 横 w の升目に並んだ高さを、同じ高さの長方形にまとめる。0は何も無い。[x, z, 幅, 奥行, 高さ]
function merge(top, w) {
  const out = [], d = top.length / w
  for (let n = 0; n < w * d; n++) {
    const y = top[n], x = n % w, z = Math.floor(n / w)
    if (!y) continue
    let i = 1, j = 1
    while (x + i < w && top[n + i] === y) i++
    while (z + j < d && Array.from({ length: i }, (_, u) => top[n + j * w + u]).every(v => v === y)) j++
    for (let v = 0; v < j; v++) top.fill(0, n + v * w, n + v * w + i)
    out.push([x, z, i, j, y])
  }
  return out
}

// 箱は [中心x, y, z, 幅, 高さ, 奥行]
const KINDS = {
  none: () => null,

  cells({ size, hole }) {
    const [x, y, z] = [size[0] * M / 2, size[1] * M, size[2] * M / 2]
    if (!hole) return { box: [box([-x, 0, -z], [x, y, z])] }
    const [x0, y0, x1, y1] = hole, out = [box([-x, 0, -z], [x0, y, z]), box([x1, 0, -z], [x, y, z]), box([x0, y1, -z], [x1, y, z])]
    if (y0 > 0) out.push(box([x0, 0, -z], [x1, y0, z]))
    return { box: out }
  },

  // 手で書いた箱。[小さい角 x, y, z, 大きい角 x, y, z] を並べる。中に入れる建物と、炎の上に物を置かせないたき火に使う。all = 全体を囲む箱、rungs = はしごの箱と、登る人が向かう方 (x, z)
  boxes: ({ boxes, all, rungs }) => ({ box: boxes.map(b => box(b.slice(0, 3), b.slice(3))), ...all && { all: box(all.slice(0, 3), all.slice(3)) }, ...rungs && { rungs: [...box(rungs.slice(0, 3), rungs.slice(3, 6)), ...rungs.slice(6)] } }),

  // 見た目とマスの、せまい方
  box({ points, size }) {
    const [lo, hi] = bounds(points)
    lo[1] = Math.max(lo[1], size ? 0 : lo[1])
    if (size) [0, 1, 2].forEach(k => {
      const half = size[k] * M / (k === 1 ? 1 : 2)
      hi[k] = Math.min(hi[k], half)
      if (k !== 1) lo[k] = Math.max(lo[k], -half)
    })
    return { box: [box(lo, hi)] }
  },

  // 小物: 約12cmの升目ごとに、上から見た高さまでの箱。all = 全体を囲む1つの箱で、置けるかと、手が届くかに使う
  tops({ parts, points, size }) {
    const [b] = KINDS.box({ points, size }).box, lo = [0, 1, 2].map(k => b[k] - b[k + 3] / 2), hi = [0, 1, 2].map(k => b[k] + b[k + 3] / 2)
    const tris = faces(parts), [w, d] = [0, 2].map(k => Math.ceil((hi[k] - lo[k]) / FINE - .01)), [sx, sz] = [(hi[0] - lo[0]) / w, (hi[2] - lo[2]) / d]
    const top = Array.from({ length: w * d }, (_, n) => {
      // 9か所の、3番目に高い所。細い棒の先だけでは、台にならない
      const y = [1, 3, 5].flatMap(u => [1, 3, 5].map(v => above(tris, lo[0] + (n % w + u / 6) * sx, lo[2] + (Math.floor(n / w) + v / 6) * sz))).sort((a, b) => b - a)[2]
      return y < lo[1] + FINE / 2 ? 0 : hi[1] - Math.round((hi[1] - Math.min(y, hi[1])) / FINE) * FINE
    })
    return { box: merge(top, w).map(([x, z, i, j, y]) => box([lo[0] + x * sx, lo[1], lo[2] + z * sz], [lo[0] + (x + i) * sx, y, lo[2] + (z + j) * sz])), all: b }
  },

  // 12段。1段25cm、奥 (-Z) へ上る
  stairs: () => ({
    box: Array.from({ length: 12 }, (_, i) => box([-.75, Math.max(0, i * .25 - .25), 1.25 - i * .25], [.75, (i + 1) * .25, 1.5 - i * .25])),
  }),

  // 45度の屋根。奥 (-Z) が高い
  slope: () => ({ hull: [-.75, .75].flatMap(x => [x, 0, .75, x, .15, .75, x, 1.5, -.75, x, 1.3, -.75]) }),

  // 岩と丸太: 25cmの升目ごとの高さを測り、同じ高さの升目を1つの箱にまとめる。低い段は歩いて上がれる
  steps({ parts, points }) {
    const [lo, hi] = bounds(points), from = [0, 2].map(k => Math.floor(lo[k] / C)), [w, d] = [0, 2].map((k, n) => Math.ceil(hi[k] / C) - from[n])
    const tris = faces(parts)
    const top = Array.from({ length: w * d }, (_, n) => {
      const ys = [1, 3, 5].flatMap(u => [1, 3, 5].map(v => above(tris, (from[0] + n % w + u / 6) * C, (from[1] + Math.floor(n / w) + v / 6) * C))).filter(y => y > 0)
      return ys.length > 4 ? Math.round(ys.reduce((a, b) => a + b) / ys.length / C) * C : 0
    })
    return { box: merge(top, w).map(([x, z, i, j, y]) => box([(from[0] + x) * C, Math.min(0, lo[1]), (from[1] + z) * C], [(from[0] + x + i) * C, y, (from[1] + z + j) * C])) }
  },

  // 木の幹: 1.5mごとに、下から3分の2まで輪切りにし、前の段にいちばん近い輪を囲む箱。枝葉には当たらない。寄りそう幹は1本ずつ
  trunk({ parts, points }) {
    const { pos, index, at } = parts.find(p => p.name !== 'Leaves'), out = [], top = bounds(points)[1][1] * .65, wide = r => r.hi[0] - r.lo[0]
    const cut = n => slice(pos, index, (n + .5) * TALL).map(r => ({ ...r, mid: [(r.lo[0] + r.hi[0]) / 2, (r.lo[1] + r.hi[1]) / 2] })).filter(r => r.closed && Math.min(wide(r), r.hi[1] - r.lo[1]) > .1)
    const low = cut(0), thick = Math.max(...low.map(wide))
    for (const root of low.filter(r => wide(r) > thick * .55).sort((a, b) => wide(b) - wide(a))) {
      for (let n = 0, best = root; best && n * TALL < top; n++) {
        const { mid } = best, far = r => Math.hypot(r.mid[0] - mid[0], r.mid[1] - mid[1])
        if (n) best = cut(n).sort((a, b) => far(a) - far(b)).find(r => far(r) < .6)
        if (best) out.push(box([best.lo[0] + at[0], n ? n * TALL : -.1, best.lo[1] + at[2]], [best.hi[0] + at[0], (n + 1) * TALL, best.hi[1] + at[2]]))
      }
    }
    return { box: out }
  },

  // 動物は部品ごとの箱。位置は部品の支点から
  parts: ({ parts }) => ({ parts: Object.fromEntries(parts.map(p => [p.name, box(...bounds(p.pos))])) }),

  mesh({ parts }) {
    const main = parts.reduce((a, b) => a.index.length > b.index.length ? a : b)      // 扉は動くので入れない
    const m = simplify(weld(main.pos.map((v, i) => v + main.at[i % 3]), main.index), .03)
    const ids = new Map(), pos = [], index = new Uint32Array(m.index.length)
    m.index.forEach((v, i) => {
      if (!ids.has(v)) { ids.set(v, pos.length / 3); pos.push(...m.pos.subarray(v * 3, v * 3 + 3)) }
      index[i] = ids.get(v)
    })
    // 点の数、面の数、点 (f32×3)、面 (u32×3)
    const file = Buffer.concat([new Uint32Array([pos.length / 3, index.length / 3]), new Float32Array(pos), index].map(a => Buffer.from(a.buffer)))
    return { mesh: index.length / 3, file }
  },
}

const DEFAULT = { tool: 'box', gun: 'box', prop: 'tops', building: 'cells', nature: 'steps', creature: 'parts' }

export function makeHit(kind, model) {
  const name = kind ?? DEFAULT[model.type]
  if (!KINDS[name]) throw new Error(`当たり判定の種類が無い: ${name}`)
  return KINDS[name](model)
}
