// 魚とりのかご。えさがあれば、time 秒に1匹とれて、えさが1つ減る。火も人手も要らない。魚は、into 番目より後ろのマスに出る。
import { baits, catchOne, fishes } from '#shared/fish.ts'
import { ITEMS, make, type Slot } from '#shared/items.ts'
import type { Trap } from '#shared/station.ts'
import type { Random } from './loot.ts'

const total = (slots: Slot[], ok: (item: number) => boolean) => slots.reduce((n, s) => n + (s && ok(s.item) ? s.count : 0), 0)
// えさと、とれた魚の数
export const inside = (slots: Slot[], { into }: Trap) => ({ bait: total(slots.slice(0, into), baits), fish: total(slots.slice(into), fishes) })

// 1秒進める。age = 前の1匹からの秒。中身が変わったら changed。えさが無ければ始めからで、とれた魚の入る所が無ければ、逃げてえさは残る
export function soak(age: number, slots: Slot[], t: Trap, random: Random): { age: number; changed: boolean } {
  const bait = slots.findIndex((s, n) => n < t.into && s && baits(s.item))
  if (bait < 0) return { age: 0, changed: false }
  if (++age < t.time) return { age, changed: false }
  const one = make(catchOne(random)), { stack } = ITEMS[one.item]!
  const at = [(s: Slot) => s?.item === one.item && s.count < stack, (s: Slot) => !s].map(ok => slots.findIndex((s, n) => n >= t.into && ok(s))).find(n => n >= 0)
  if (at === undefined) return { age: 0, changed: false }
  slots[at] = { ...one, count: (slots[at]?.count ?? 0) + 1 }
  const s = slots[bait]!
  slots[bait] = s.count > 1 ? { ...s, count: s.count - 1 } : null
  return { age: 0, changed: true }
}
