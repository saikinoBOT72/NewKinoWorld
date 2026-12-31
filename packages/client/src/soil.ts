// 足もとの地面のようす。種類、道からの遠さ、草の多さ。草 (cover.ts) と飾り (adorn.ts) が使う。
import type { Land } from '#shared/land.ts'
import { soft } from './grain.ts'

// kind = 0 土 (道も)、1 砂、2 岩。road = 道の真ん中からの遠さ (m)
export function soilAt({ points: N, half, step, kind, road }: Land, x: number, z: number) {
  const k = Math.round((z + half) / step) * N + Math.round((x + half) / step)
  const u = (x + half) / step, w = (z + half) / step, o = Math.floor(w) * N + Math.floor(u), a = u % 1, b = w % 1
  const at = (n: number) => (road[n]! * (1 - a) + road[n + 1]! * a) * (1 - b) + (road[n + N]! * (1 - a) + road[n + N + 1]! * a) * b - 128
  return { kind: kind[k] === 3 ? 0 : kind[k]!, road: Math.max(Math.hypot(at(o), at(N * N + o)) / 16, road[k] === 255 ? 9 : 0) }
}
// 絵の草の多い所 (paint.ts の lush) に合わせる。.43 からまばらに、.52 から多い
export const lushAt = (x: number, z: number) => soft(x / 211 + .2, z / 211 + .2) * .45 + soft(x / 61, z / 61) * .45 + soft(z / 17.3 + .37, x / 17.3 + .37) * .35 - .125
// 端の世界の割合 (0〜1)
export function edgeAt({ areaPoints: M, half, area }: Land, x: number, z: number) {
  const k = Math.round((z + half) / 8) * M + Math.round((x + half) / 8)
  return [0, 1, 2, 3].reduce((sum, n) => sum + area[n * M * M + k]!, 0) / 255
}
