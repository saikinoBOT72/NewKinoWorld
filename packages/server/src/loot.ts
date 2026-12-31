// 漁る箱とドラム缶の中身を、表 (content/loot.json) から選ぶ。
import table from '#content/loot.json' with { type: 'json' }
import { ITEMS, make, type Slot } from '#shared/items.ts'

type Range = [number, number]
export interface Kind { stay?: boolean; sure?: { item: string; count: Range }; picks: Range; list: { item: string; often: number; count: Range; part?: number }[] }
export type Random = () => number      // 0以上1未満

export const NEAR = table.near      // この距離 (m) に人がいる間は、元に戻らない
export const KINDS = table.kinds as unknown as Record<string, Kind>

const whole = ([low, high]: Range, random: Random) => low + Math.floor(random() * (high - low + 1))
export const backIn = (random: Random) => whole(table.back as Range, random)      // 元に戻るまでの秒

// 同じ物は2回選ばない
export function fill(kind: string, room: number, random: Random): Slot[] {
  const found = KINDS[kind]
  if (!found) throw new Error(`中身の表に無い: ${kind}`)
  const left = [...found.list], slots = Array<Slot>(room).fill(null), { sure } = found, first = sure ? 1 : 0
  if (sure) slots[0] = make(sure.item, whole(sure.count, random))
  for (let n = Math.min(first + whole(found.picks, random), room, first + left.length), k = first; k < n; k++) {
    let at = random() * left.reduce((sum, l) => sum + l.often, 0)
    const [l] = left.splice(Math.max(0, left.findIndex(l => (at -= l.often) < 0)), 1)
    const s = slots[k] = make(l!.item, whole(l!.count, random))
    if (l!.part) s.load = ITEMS[s.item]!.holds! * l!.part
  }
  return slots
}
