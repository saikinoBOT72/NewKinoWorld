// 形の決まった物の、遠くの形。建材 = 6つの向きから見た色を、平らな四角に分ける。木 = 枝や葉を1つずつ、板に替える。
import { simplify, weld } from './lod.mjs'

const S2 = Math.SQRT1_2, STEP = .025
// 向きの組 [右, 上, 外]。屋根は45度にたおした箱として見る
const FLAT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], SLOPE = [[1, 0, 0], [0, S2, -S2], [0, S2, S2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const mid = list => list.sort((a, b) => a - b)[list.length >> 1]

// size = 建材のマス。number = 四角の数のめやす
export function panel({ pos, uv, index }, { size, slope, number = 40, rgb }) {
  const axes = slope ? SLOPE : FLAT, p = new Float32Array(pos.length)
  for (let i = 0; i < pos.length; i += 3) axes.forEach((a, k) => { p[i + k] = dot(a, pos.subarray(i, i + 3)) })
  const lo = [0, 1, 2].map(k => p.reduce((m, v, i) => i % 3 === k ? Math.min(m, v) : m, Infinity))
  const hi = [0, 1, 2].map(k => p.reduce((m, v, i) => i % 3 === k ? Math.max(m, v) : m, -Infinity))
  const edge = size ? (slope ? [0] : [0, 1, 2]).map(k => k === 1 ? [0, size[1] / 2] : [-size[k] / 4, size[k] / 4]) : []
  edge.forEach(([a, b], k) => { lo[k] = Math.max(lo[k], a); hi[k] = Math.min(hi[k], b) })

  // 1回目で面の深さ (出っぱりとへこみの中ほど) を決め、2回目でその箱の中の色を見る
  const sides = [0, 1, 2].flatMap(k => [1, -1].map(sign => ({ k, sign })))
  const planes = sides.map(s => {
    const d = [...look(p, uv, index, s, lo, hi, rgb).depth].filter(Number.isFinite)
    if (!d.length) return null
    const at = mid(d) * s.sign, end = edge[s.k]?.[+(s.sign > 0)]
    return Math.abs(at - end) < .06 ? end : at      // となりとすき間があかないよう、マスの端にそろえる
  })
  sides.forEach(({ k, sign }, n) => { if (planes[n] !== null) (sign > 0 ? hi : lo)[k] = planes[n] })
  const area = sides.map(({ k }) => [0, 1, 2].reduce((m, j) => j === k ? m : m * (hi[j] - lo[j]), 1)), all = area.reduce((a, b) => a + b)

  const out = { pos: [], normal: [], uv: [], index: [] }
  sides.forEach((s, n) => {
    if (planes[n] === null) return
    const see = look(p, uv, index, s, lo, hi, rgb), { k, sign } = s, [a, b] = see.over
    for (const r of split(see, Math.max(1, Math.round(number * area[n] / all)))) {
      const at = out.pos.length / 3
      for (const [x, y] of [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]]) {
        const v = [0, 0, 0]
        v[a] = lo[a] + x / see.w * (hi[a] - lo[a]); v[b] = lo[b] + y / see.h * (hi[b] - lo[b]); v[k] = planes[n]
        out.pos.push(...[0, 1, 2].map(j => axes[0][j] * v[0] + axes[1][j] * v[1] + axes[2][j] * v[2]))
        out.normal.push(...axes[k].map(c => c * sign))
        out.uv.push(...r.uv)
      }
      out.index.push(...(sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(i => at + i))
    }
  })
  return typed(out)
}

// k の軸にそって外から見た絵。depth は外への高さ (何も無い所は -Infinity)、spot は色見本の位置
function look(p, uv, index, { k, sign }, lo, hi, rgb) {
  const over = [(k + 1) % 3, (k + 2) % 3], [a, b] = over
  const w = Math.max(1, Math.round((hi[a] - lo[a]) / STEP)), h = Math.max(1, Math.round((hi[b] - lo[b]) / STEP))
  const depth = new Float32Array(w * h).fill(-Infinity), spot = new Float32Array(w * h * 2)
  const X = v => (p[v * 3 + a] - lo[a]) / (hi[a] - lo[a]) * w - .5, Y = v => (p[v * 3 + b] - lo[b]) / (hi[b] - lo[b]) * h - .5
  for (let i = 0; i < index.length; i += 3) {
    const [i0, i1, i2] = index.subarray(i, i + 3), x0 = X(i0), y0 = Y(i0), x1 = X(i1), y1 = Y(i1), x2 = X(i2), y2 = Y(i2)
    const full = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    if (Math.abs(full) < 1e-9) continue
    for (let y = Math.max(0, Math.ceil(Math.min(y0, y1, y2))); y <= Math.min(h - 1, Math.max(y0, y1, y2)); y++)
      for (let x = Math.max(0, Math.ceil(Math.min(x0, x1, x2))); x <= Math.min(w - 1, Math.max(x0, x1, x2)); x++) {
        const s = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / full, t = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / full
        if (s < 0 || t < 0 || s + t > 1) continue
        const mix = (f, n, c) => f[i0 * n + c] * (1 - s - t) + f[i1 * n + c] * s + f[i2 * n + c] * t, d = mix(p, 3, k) * sign, at = y * w + x
        if (d > depth[at]) { depth[at] = d; spot[at * 2] = mix(uv, 2, 0); spot[at * 2 + 1] = mix(uv, 2, 1) }
      }
  }
  return { over, w, h, depth, spot, rgb }
}

// 色のちがいがいちばん減る所で2つに切ることを、count 個になるまでくり返す。穴も色の1つとして数える
function split({ w, h, depth, spot, rgb }, count) {
  const W = w + 1, sum = Array.from({ length: 5 }, () => new Float64Array(W * (h + 1))), color = new Float32Array(w * h * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, on = depth[i] > -Infinity, c = on ? rgb([spot[i * 2], spot[i * 2 + 1]]) : [0, 0, 0], v = [...c, on ? 1.2 : 0]
    color.set(c, i * 3)
    v.push(v.reduce((n, a) => n + a * a, 0))
    v.forEach((a, k) => { sum[k][(y + 1) * W + x + 1] = a + sum[k][y * W + x + 1] + sum[k][(y + 1) * W + x] - sum[k][y * W + x] })
  }
  const total = (k, x0, y0, x1, y1) => sum[k][y1 * W + x1] - sum[k][y0 * W + x1] - sum[k][y1 * W + x0] + sum[k][y0 * W + x0]
  const spread = (...r) => total(4, ...r) - [0, 1, 2, 3].reduce((n, k) => n + total(k, ...r) ** 2, 0) / ((r[2] - r[0]) * (r[3] - r[1]))
  const cut = (x0, y0, x1, y1) => {
    const had = spread(x0, y0, x1, y1), best = { x0, y0, x1, y1, gain: 0 }, slim = 3      // 7.5cmより細くしない
    const tryAt = (one, two) => { const gain = had - spread(...one) - spread(...two); if (gain > best.gain) Object.assign(best, { gain, one, two }) }
    for (let x = x0 + slim; x <= x1 - slim; x++) tryAt([x0, y0, x, y1], [x, y0, x1, y1])
    for (let y = y0 + slim; y <= y1 - slim; y++) tryAt([x0, y0, x1, y], [x0, y, x1, y1])
    return best
  }
  const list = [cut(0, 0, w, h)]
  while (list.length < count) {
    const r = list.reduce((a, b) => b.gain > a.gain ? b : a)
    if (r.gain < 1e-3) break
    list.splice(list.indexOf(r), 1, cut(...r.one), cut(...r.two))
  }
  return list.filter(r => total(3, r.x0, r.y0, r.x1, r.y1) / 1.2 > (r.x1 - r.x0) * (r.y1 - r.y0) / 2).map(r => {
    const on = total(3, r.x0, r.y0, r.x1, r.y1) / 1.2, want = [0, 1, 2].map(k => total(k, r.x0, r.y0, r.x1, r.y1) / on)
    let best = 0, d0 = Infinity
    for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) {
      const i = y * w + x, d = want.reduce((n, v, k) => n + (v - color[i * 3 + k]) ** 2, 0)
      if (depth[i] > -Infinity && d < d0) { d0 = d; best = i }
    }
    return { ...r, uv: spot.slice(best * 2, best * 2 + 2) }
  })
}

// 木。つながった塊ごとに、先の細い板1〜2枚に替える。板は、元の影と同じ広さにする。幹 (stem) と長い枝は面を減らすだけ。
// keep = 残す塊の数。大きい方の半分はそのまま、残りは間を抜いて、抜いた分だけ大きくする。one = 板を三角形1枚にする
export function twigs({ pos, index }, { stem, keep = Infinity, one = false, trunk = .06 }) {
  const thin = weld(pos, index), out = { pos: [], index: [] }, rest = pieces(thin)
  const add = (p, i) => { const at = out.pos.length / 3; out.pos.push(...p); out.index.push(...Array.from(i, v => v + at)) }
  const less = g => { const s = simplify({ pos: thin.pos, index: g.index }, trunk); add(s.pos, s.index) }
  if (stem) less(rest.shift())
  const big = keep < rest.length ? keep >> 1 : rest.length, every = Math.ceil((rest.length - big) / (keep - big)) || 1

  rest.forEach((g, n) => {
    if (n >= big && (n - big) % every) return
    const { center, axes, half } = lie(thin.pos, g.points), grow = n < big ? 1 : Math.sqrt(every)
    if (!one && half[0] > .6 && half[1] < half[0] * .35) return less(g)
    // 両はし1/3ずつの、横幅の半分
    const wide = (side, end) => g.points.reduce((m, v) => {
      const q = [0, 1, 2].map(k => thin.pos[v * 3 + k] - center[k])
      return dot(axes[0], q) * end > half[0] / 3 ? Math.max(m, Math.abs(dot(axes[side], q))) : m
    }, 0)
    const card = side => {
      const a = wide(side, -1), b = wide(side, 1), flat = shade(thin.pos, g.index, axes[3 - side])
      const l = half[0] * grow, w = grow * (one ? flat / half[0] / 2 : Math.min(1, flat / (2 * half[0] * (a + b) || 1)))
      const to = (d, x) => [0, 1, 2].map(k => center[k] + axes[0][k] * l * d + axes[side][k] * x)
      if (one) { const d = a > b ? -1 : 1, x = Math.min(w * 1.2, l); add([...to(d, x), ...to(d, -x), ...to(-d, 0)], [0, 1, 2]) }      // 太い方を底にした三角形
      else add([...to(-1, a * w), ...to(-1, -a * w), ...to(1, -b * w), ...to(1, b * w)], [0, 1, 2, 0, 2, 3])
    }
    card(1)
    // 両わきの垂れた薄い葉は、横から見た分も1枚立てる
    if (!one && half[2] > half[1] * (sheet(thin.pos, g.index, axes[2]) ? .2 : .6)) card(2)
  })
  return { pos: new Float32Array(out.pos), index: new Uint32Array(out.index) }
}

// 厚みの無い葉か (向きの合計が0にならない)
function sheet(pos, index, dir) {
  let all = 0, one = 0
  for (let i = 0; i < index.length; i += 3) { const d = dot(across(pos, index, i), dir); all += Math.abs(d); one += d }
  return Math.abs(one) > all * .5
}

// ある向きから見た広さ。厚みのある物は表と裏で2回数えるので半分、薄い葉 (向きの合計が0にならない) はそのまま
function shade(pos, index, dir) {
  let all = 0, one = 0
  for (let i = 0; i < index.length; i += 3) { const d = dot(across(pos, index, i), dir) / 2; all += Math.abs(d); one += d }
  return (all + Math.abs(one)) / 2
}

function across(pos, index, i) {
  const [a, b, c] = [0, 1, 2].map(k => pos.subarray(index[i + k] * 3, index[i + k] * 3 + 3)), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k])
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
}

// つながった塊。大きい順
function pieces({ pos, index }) {
  const up = Uint32Array.from({ length: pos.length / 3 }, (_, i) => i), found = new Map()
  const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) up[find(index[i + k])] = find(index[i])
  for (let i = 0; i < index.length; i += 3) {
    const id = find(index[i])
    if (!found.has(id)) found.set(id, { index: [], area: 0 })
    const g = found.get(id)
    g.index.push(index[i], index[i + 1], index[i + 2])
    g.area += Math.hypot(...across(pos, index, i))
  }
  return [...found.values()].map(g => ({ area: g.area, index: new Uint32Array(g.index), points: [...new Set(g.index)] })).sort((a, b) => b.area - a.area)
}

// 点のかたまりの向き: いちばん長い向き、次、うすい向き
function lie(pos, points) {
  const center = [0, 1, 2].map(k => points.reduce((n, v) => n + pos[v * 3 + k], 0) / points.length), m = [0, 0, 0].map(() => [0, 0, 0])
  for (const v of points) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i][j] += (pos[v * 3 + i] - center[i]) * (pos[v * 3 + j] - center[j])
  const strong = (start, off) => {
    let v = start
    for (let n = 0; n < 60; n++) {
      v = m.map(r => dot(r, v))
      if (off) { const d = dot(v, off); v = v.map((c, k) => c - off[k] * d) }
      const len = Math.hypot(...v) || 1
      v = v.map(c => c / len)
    }
    return v
  }
  const a = strong([.48, .6, .64]), b = strong([.7, -.1, -.7], a), c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], axes = [a, b, c]
  // 真ん中を、はしとはしの中点に直す
  const ends = axes.map(x => { let lo = Infinity, hi = -Infinity; for (const v of points) { const d = dot(x, [0, 1, 2].map(k => pos[v * 3 + k] - center[k])); lo = Math.min(lo, d); hi = Math.max(hi, d) } return [lo, hi] })
  return { center: center.map((c0, k) => c0 + axes.reduce((n, x, i) => n + x[k] * (ends[i][0] + ends[i][1]) / 2, 0)), axes, half: ends.map(([l, h]) => (h - l) / 2) }
}

const typed = ({ pos, normal, uv, index }) => ({ pos: new Float32Array(pos), normal: new Float32Array(normal), uv: new Float32Array(uv), index: new Uint32Array(index) })
