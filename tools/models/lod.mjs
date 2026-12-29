// 遠景用の形を作る。中くらい = 溶接して面を減らす。遠く = 1つの塊にしてから減らす。色は元の面から写す。
import { MeshoptSimplifier as S } from 'meshoptimizer'

await S.ready

// 同じ位置の点を1つにする (元のモデルは面ごとに点が分かれていて、そのままでは減らない)
export function weld(pos, index) {
  const map = new Map(), out = [], ids = new Uint32Array(pos.length / 3)
  for (let i = 0; i < ids.length; i++) {
    const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]
    const k = p.map(v => Math.round(v * 5000)).join()
    if (!map.has(k)) { map.set(k, out.length / 3); out.push(...p) }
    ids[i] = map.get(k)
  }
  return { pos: new Float32Array(out), index: dropFlat(index.map(i => ids[i])) }
}

function dropFlat(index) {
  const out = [], seen = new Set()
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i], index[i + 1], index[i + 2]]
    if (t[0] === t[1] || t[1] === t[2] || t[2] === t[0]) continue
    const k = [...t].sort((a, b) => a - b).join()      // 裏表で重なった面は、両面描きなので1枚でよい
    if (!seen.has(k)) { seen.add(k); out.push(...t) }
  }
  return new Uint32Array(out)
}

// つながった塊ごとに見て、小さい物 (ボルトなど) だけ消す
function dropSmall(mesh, limit) {
  const up = Uint32Array.from({ length: mesh.pos.length / 3 }, (_, i) => i), box = new Map()
  const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let i = 0; i < mesh.index.length; i += 3)
    for (const k of [1, 2]) up[find(mesh.index[i + k])] = find(mesh.index[i])
  for (const v of mesh.index) {
    const id = find(v), b = box.get(id) ?? [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]
    at(mesh.pos, v).forEach((c, k) => { b[k] = Math.min(b[k], c); b[k + 3] = Math.max(b[k + 3], c) })
    box.set(id, b)
  }
  const small = new Set([...box].filter(([, b]) => Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) < limit).map(([id]) => id))
  return { pos: mesh.pos, index: mesh.index.filter((_, i) => !small.has(find(mesh.index[i - i % 3]))) }
}

// 中くらい。error = 形のずれ (m)、keep = 残す割合の下限 (細い葉が消えないように)
export function simplify(mesh, error, keep = 0) {
  const m = dropSmall(mesh, error * 3), least = Math.ceil(m.index.length / 3 * keep) * 3
  const [index] = S.simplify(m.index, m.pos, 3, least, error, ['ErrorAbsolute', 'Permissive'])
  return { pos: m.pos, index: dropFlat(index) }
}

// 遠く。cell の細かさで1つの塊にするので、板の間に穴があかない。色の境目もなるべく残す。least 枚まで減ったら止める
export function solid(mesh, cell, error, least, color, rgb) {
  const range = [0, 1, 2].map(k => {
    let lo = Infinity, hi = -Infinity
    for (const v of mesh.index) { lo = Math.min(lo, mesh.pos[v * 3 + k]); hi = Math.max(hi, mesh.pos[v * 3 + k]) }
    return hi - lo
  })
  const long = Math.max(...range), steps = Math.min(256, Math.max(4, Math.round(long / cell)))
  const soup = S.remesh(mesh.index, mesh.pos, 3, steps)
  if (!soup.length) return { pos: soup, index: new Uint32Array() }
  const m = weld(soup, Uint32Array.from({ length: soup.length / 3 }, (_, i) => i))
  const out = new Float32Array(m.pos.length), shade = new Float32Array(m.pos.length)
  for (let i = 0; i < m.index.length; i += 3) {
    const t = [...m.index.subarray(i, i + 3)], [a, b, c] = t.map(v => at(m.pos, v))
    cross(sub(b, a), sub(c, a)).forEach((v, k) => { for (const p of t) out[p * 3 + k] += v })
  }
  for (let v = 0; v < out.length / 3; v++) {
    const n = at(out, v), len = Math.hypot(...n) || 1
    shade.set(rgb(color(at(m.pos, v), n.map(c => c / len), cell)), v * 3)
  }
  const w = .06 / long      // 色のちがい1.0を、6cmのずれと同じに数える
  const [index] = S.simplifyWithAttributes(m.index, m.pos, 3, shade, 3, [w, w, w], null, Math.min(m.index.length, Math.ceil(least) * 3), error, ['ErrorAbsolute', 'Prune'])
  return { pos: m.pos, index: dropFlat(index) }
}

const at = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// 元の表面に点をまき、色を引けるようにする
export function colorField(src, step) {
  const cells = new Map(), size = step * 2
  const key = (x, y, z) => (x + 4096) * 67108864 + (y + 4096) * 8192 + z + 4096
  for (let i = 0; i < src.index.length; i += 3) {
    const [ia, ib, ic] = src.index.subarray(i, i + 3)
    const a = at(src.pos, ia), e1 = sub(at(src.pos, ib), a), e2 = sub(at(src.pos, ic), a)
    const n = cross(e1, e2), len = Math.hypot(...n)
    if (len < 1e-10) continue
    const count = Math.max(1, Math.ceil(len / 2 / (step * step)))
    for (let s = 0; s < count; s++) {
      let u = (s + .5) / count, v = (s * .6180339887 + .5) % 1      // 毎回同じ並び
      if (u + v > 1) { u = 1 - u; v = 1 - v }
      const w = 1 - u - v
      const p = [0, 1, 2].map(k => a[k] + e1[k] * u + e2[k] * v)
      const uv = [src.uv[ia * 2], src.uv[ia * 2 + 1] * w + src.uv[ib * 2 + 1] * u + src.uv[ic * 2 + 1] * v]
      const k = key(...p.map(c => Math.floor(c / size)))
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k).push([p, n.map(c => c / len), uv])
    }
  }
  // out = 少し外から見る。レンガの間の目地など、奥の色を拾わない
  return (at, n, out = 0) => {
    const p = at.map((v, k) => v + n[k] * out)
    const c = p.map(v => Math.floor(v / size))
    let best = null, d0 = Infinity
    for (let r = 0; r < 12; r++) {
      for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) {
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue
        for (const [q, m, uv] of cells.get(key(c[0] + x, c[1] + y, c[2] + z)) ?? []) {
          const facing = m[0] * n[0] + m[1] * n[1] + m[2] * n[2]
          const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) + (1 - facing) * size
          if (d < d0) { d0 = d; best = uv }
        }
      }
      if (best && d0 < r * size) break
    }
    return best
  }
}

const SPOTS = []      // 面の中の、色を見る点
for (let a = 1; a < 7; a++) for (let b = 1; a + b < 7; b++) SPOTS.push([a / 7, b / 7])

// ほかの全部にいちばん近い色。多数決だと、レンガのように少しずつ違う色が割れて、飾りの色が勝つ
function middle(seen) {
  const far = ([, a]) => seen.reduce((n, [, b]) => n + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), 0)
  return seen.map(s => [far(s), s[0]]).reduce((a, b) => b[0] < a[0] ? b : a)[1]
}

// 面ごとに法線と色を付けて、描ける形にする
export function paint(mesh, color, rgb, out) {
  const pos = [], normal = [], uv = [], index = [], made = new Map()
  for (let i = 0; i < mesh.index.length; i += 3) {
    const t = mesh.index.subarray(i, i + 3)
    const [a, b, c] = [...t].map(k => at(mesh.pos, k))
    const e1 = sub(b, a), e2 = sub(c, a), n = cross(e1, e2), len = Math.hypot(...n)
    if (len < 1e-10) continue
    const nn = n.map(v => v / len)
    const seen = SPOTS.map(([u, v]) => color([0, 1, 2].map(k => a[k] + e1[k] * u + e2[k] * v), nn, out)).map(got => [got[0], rgb(got)])
    const u = middle(seen)
    for (const k of t) {
      const id = `${k},${u},${nn.map(v => Math.round(v * 100))}`      // 平らに続く面は点を使い回す
      if (!made.has(id)) {
        const p = at(mesh.pos, k)
        made.set(id, pos.length / 3)
        pos.push(...p); normal.push(...nn); uv.push(u, color(p, nn)[1])
      }
      index.push(made.get(id))
    }
  }
  return { pos: new Float32Array(pos), normal: new Float32Array(normal), uv: new Float32Array(uv), index: new Uint32Array(index) }
}
