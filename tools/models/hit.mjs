// 当たり判定を作る。建材はマス通り、小物は箱、岩は凸の形、入れる所は面のまま。
import { simplify, weld } from './lod.mjs'

const M = .5      // 1マス
const r3 = v => Math.round(v * 1000) / 1000
const box = (a, b) => [0, 1, 2].map(k => r3((a[k] + b[k]) / 2)).concat([0, 1, 2].map(k => r3(b[k] - a[k])))

export function bounds(points) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], points[i]); hi[i % 3] = Math.max(hi[i % 3], points[i])
  }
  return [lo, hi]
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

  // 12段。1段25cm、奥 (-Z) へ上る
  stairs: () => ({
    box: Array.from({ length: 12 }, (_, i) => box([-.75, Math.max(0, i * .25 - .25), 1.25 - i * .25], [.75, (i + 1) * .25, 1.5 - i * .25])),
  }),

  // 45度の屋根。奥 (-Z) が高い
  slope: () => ({ hull: [-.75, .75].flatMap(x => [x, 0, .75, x, .15, .75, x, 1.5, -.75, x, 1.3, -.75]) }),

  hull({ points }) {
    const picked = new Set(), N = 40
    for (let i = 0; i < N; i++) {      // 40方向で、いちばん外の点だけを取る
      const y = 1 - (i + .5) * 2 / N, r = Math.sqrt(1 - y * y), a = i * 2.399963
      let best = 0, d0 = -Infinity
      for (let k = 0; k < points.length; k += 3) {
        const d = points[k] * r * Math.cos(a) + points[k + 1] * y + points[k + 2] * r * Math.sin(a)
        if (d > d0) { d0 = d; best = k }
      }
      picked.add(best)
    }
    return { hull: [...picked].flatMap(k => [...points.slice(k, k + 3)].map(r3)) }
  },

  // 幹だけの円柱 [半径, 高さ]
  trunk({ parts, points }) {
    const far = [], { pos, at } = parts.find(p => p.name === 'Tree')
    for (let i = 0; i < pos.length; i += 3)      // 低い枝を拾わないよう、枝より下の中央の値
      if (pos[i + 1] > .3 && pos[i + 1] < 1) far.push(Math.hypot(pos[i] + at[0], pos[i + 2] + at[2]))
    far.sort((a, b) => a - b)
    return { trunk: [r3(far[far.length >> 1]), r3(bounds(points)[1][1])] }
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

const DEFAULT = { tool: 'box', gun: 'box', prop: 'box', building: 'cells', nature: 'hull', creature: 'parts' }

export function makeHit(kind, model) {
  const name = kind ?? DEFAULT[model.type]
  if (!KINDS[name]) throw new Error(`当たり判定の種類が無い: ${name}`)
  return KINDS[name](model)
}
