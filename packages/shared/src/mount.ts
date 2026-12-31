// 壁に付ける物 (奥行きは1マス)。見ている壁の、どのマスに付くか。その壁が、まだあるか。建てた壁だけに付き、扉には付かない。サーバーと画面が同じこれを使う。
import type { Box, Point } from './boxes.ts'
import type { Place } from './move.ts'
import { isDoor } from './piece.ts'
import { along, wall } from './shot.ts'

const STEP = .25, HOLD = .2, DEEP = .05, INSET = .03, THIN = .02, EACH = .5      // 付ける刻み、物の底から持つ所までの高さ、壁の中を見る深さと、角より内側を見る幅、その太さ、見る間かく (m)
export const WAYS = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const      // 向きごとの、壁から離れる方 (x z)
const solid = (b: Box | null) => !!b?.of && !isDoor(b.of.kind)

// 線 a→b が当たった壁の面の、いちばん近いマス。h = 高さ (25cmおき)。壁の横の面でなければ null
export function mount(a: Point, b: Point, place: Place, wide = 1, tall = 1): { i: number; j: number; h: number; turn: number } | null {
  const t = wall(a, b, place)
  if (t > 1 || place.boxes.ray(a, b) > t) return null
  const at = along(a, b, t), box = place.boxes.under(a, b, at)
  if (!solid(box)) return null
  const { low, high } = box!, off = [Math.abs(at.z - high[2]), Math.abs(at.x - high[0]), Math.abs(at.z - low[2]), Math.abs(at.x - low[0])], turn = off.indexOf(Math.min(...off))
  if (Math.min(...off) > THIN) return null      // 上か下の面
  const [x, z] = WAYS[turn]!, corner = (v: number, way: number) => Math.round((way ? v + way * STEP : v) / STEP) - (way ? 1 : wide)      // 真ん中から、手前の角へ
  return { i: corner(x > 0 ? high[0] : x < 0 ? low[0] : at.x, x), j: corner(z > 0 ? high[2] : z < 0 ? low[2] : at.z, z), h: Math.round((at.y - HOLD) / STEP) - tall + 1, turn }
}

// 背中の後ろに、すき間なく壁があるか。50cmおきに見る
export function backed({ outer: { low, high }, turn }: { outer: Box; turn: number }, { boxes }: Place): boolean {
  const [nx, nz] = WAYS[turn]!, along = (n: 0 | 1 | 2) => { const from = low[n] + INSET, long = high[n] - INSET - from, count = Math.ceil(long / EACH); return Array.from({ length: count + 1 }, (_, k) => from + long * k / count) }, spots = (n: 0 | 2, way: number) => way ? [(way > 0 ? low[n] : high[n]) - way * DEEP] : along(n)
  return spots(0, nx).every(x => spots(2, nz).every(z => along(1).every(y => boxes.near(x, z, THIN, y - THIN, y + THIN).some(solid))))
}
