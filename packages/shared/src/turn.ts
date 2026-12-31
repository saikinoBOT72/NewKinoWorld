// 場所と向きの計算。向きは4つの数 [x, y, z, w]。人の姿勢 (pose.ts) と弾の当たり (shot.ts) が使う。
export type V = [number, number, number]
export type Turn = [number, number, number, number]

export const mul = (a: Turn, b: Turn): Turn => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
export const undo = (q: Turn): Turn => [-q[0], -q[1], -q[2], q[3]]
export function spin([x, y, z, w]: Turn, v: V): V {
  const a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]
}
// うなずく (正で前へ)、左右を向く (正で左へ)、かしげる (正で、下がった物の先が左へ)
export const nod = (a: number): Turn => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], yawed = (a: number): Turn => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], roll = (a: number): Turn => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], times = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: V) => times(a, 1 / (Math.hypot(...a) || 1))
// a の向きを b の向きへ (どちらも長さ1)
export function between(a: V, b: V): Turn {
  const w = 1 + dot(a, b), q: Turn = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], w], n = Math.hypot(...q)
  return n < 1e-6 ? [1, 0, 0, 0] : [q[0] / n, q[1] / n, q[2] / n, w / n]
}
export const mix = (a: number, b: number, k: number) => a + (b - a) * k
export const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k) }
