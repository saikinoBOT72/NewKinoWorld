// 管理箱の守り。まわりの部品は、登録した人だけが建て、上げ、直し、回し、壊せる。サーバーと画面が同じこれを使う。
import table from '#content/stations.json' with { type: 'json' }
import type { Point } from './boxes.ts'
import type { Place } from './move.ts'
import { PIECES } from './piece.ts'
import { along } from './shot.ts'
import { isStation, isTread, kindOf, shrink, toughOf, type Station } from './station.ts'
import { first, type Store } from './store.ts'

export const FAR = table.guard      // 守る広さ (m)
const FOOT = .1, SOLE = .05, RUG = .1      // 足元の床を探す太さと厚み、敷物と踏み板の下と、踏み板の上に、物が無いか見る幅 (m)

export const isGuard = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).guard
// 管理箱が守る広さの中か
export const within = (s: { x: number; z: number }, { x, z }: { x: number; z: number }) => Math.hypot(s.x - x, s.z - z) <= FAR
// そこを守る管理箱の全部に、登録してあるか。mine = 登録してある箱の番号
export const allowed = (at: { x: number; z: number }, all: Iterable<Store>, mine: { has(id: number): boolean }) => {
  for (const s of all) if (isGuard(s) && !mine.has(s.id) && within(s, at)) return false
  return true
}
// その箱から出し、片付けてよいか。郵便受けと看板は、そこを建ててよい人に限る。看板に絵をかくのも同じ
export const takes = (s: Store, all: Iterable<Store>, mine: { has(id: number): boolean }) => !isStation(s) || !kindOf(s).post && !kindOf(s).sign || allowed(s, all, mine)
// 管理箱は、建てた床に四隅が乗り、ほかの管理箱と守る所が重ならない所にだけ置ける。どの施設も、低い施設 (寝袋、ランタン、踏み板) に重ねない。敷物の上には置けるが、敷物は、ほかの施設にも敷物にも重ねない
export function settled(s: Station, all: Iterable<Store>, { boxes }: Place): boolean {
  const { rug } = kindOf(s), mine = shrink(s.outer), thin = rug || isTread(s)
  if (thin) { mine.low[1] = s.outer.low[1] - RUG; mine.high[1] = s.outer.high[1] }
  for (const o of all) if (isStation(o) && (!o.soft || rug && kindOf(o).rug) && o.boxes.some(b => [0, 1, 2].every(k => b.low[k]! < mine.high[k]! && b.high[k]! + (k === 1 && isTread(o) ? RUG : 0) > mine.low[k]!))) return false
  if (!kindOf(s).guard) return true      // 置く前の見本は、番号がまだ無い
  for (const o of all) if (isGuard(o) && Math.hypot(o.x - s.x, o.z - s.z) < FAR * 2) return false
  const { low, high } = s.outer
  return [low[0] + FOOT, high[0] - FOOT].every(x => [low[2] + FOOT, high[2] - FOOT].every(z => boxes.near(x, z, FOOT, s.y - SOLE, s.y).some(b => b.of && PIECES[b.of.kind]!.shape === 'slab' && Math.abs(b.high[1] - s.y) < SOLE)))
}
// 線 a→b が t で当たった、壊せる施設 (管理箱と寝袋) と、その点
export function struck(a: Point, b: Point, t: number, all: Iterable<Store>): { site: Station; at: Point } | null {
  if (t <= 1) for (const s of all) if (isStation(s) && toughOf(s) && first(a, b, s) <= t) return { site: s, at: along(a, b, t) }
  return null
}
