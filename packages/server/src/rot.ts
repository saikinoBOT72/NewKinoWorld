// 堆肥箱。火も人手も要らず、きのこ、実、作物を need 個ずつ、time 秒で肥料1つにする。どのマスの、どの組み合わせでもよい。肥料は、into 番目より後ろのマスに出る。
import { ITEMS, make, take, type Slot } from '#shared/items.ts'
import type { Compost } from '#shared/station.ts'

const wasteIn = (slots: Slot[], { takes }: Compost) => slots.reduce((n, s) => n + (s && takes.includes(ITEMS[s.item]!.id) ? s.count : 0), 0)
// 中身の量。肥料1つは、元の need 個と数える
export const bulk = (slots: Slot[], c: Compost) => wasteIn(slots, c) + slots.reduce((n, s) => n + (s && ITEMS[s.item]!.id === c.gives ? s.count * c.need : 0), 0)

// 1秒進める。age = 今の分が腐り始めてからの秒。中身が変わったら changed。足りなければ始めからで、出る所の空きが無ければ、空くまで待つ
export function rot(age: number, slots: Slot[], c: Compost): { age: number; changed: boolean } {
  if (wasteIn(slots, c) < c.need) return { age: 0, changed: false }
  if (++age < c.time) return { age, changed: false }
  const one = make(c.gives), { stack } = ITEMS[one.item]!
  const at = [(s: Slot) => s?.item === one.item && s.count < stack, (s: Slot) => !s].map(ok => slots.findIndex((s, n) => n >= c.into && ok(s))).find(n => n >= 0)
  if (at === undefined) return { age: c.time, changed: false }
  slots[at] = { ...one, count: (slots[at]?.count ?? 0) + 1 }
  let left = c.need
  for (const id of c.takes) left -= take(slots, make(id).item, left)
  return { age: 0, changed: true }
}
