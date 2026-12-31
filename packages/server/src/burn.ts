// 炉、たき火、かまど、精製機の燃え方。中の薪を燃やして炭を残し、鉱石を溶かすか、作物を焼くか、原油を燃料にする。電気の炉は、薪が要らず、溶かすだけ。
import table from '#content/stations.json' with { type: 'json' }
import { ticks } from '#shared/hands.ts'
import { ITEMS, blend, make, take, type Slot } from '#shared/items.ts'
import type { Kind } from '#shared/station.ts'

const { burn, melts, cooks } = table, numberOf = (id: string) => make(id).item
const WOOD = numberOf(burn.item), pairs = (all: object) => Object.entries(all).map(([id, to]) => ({ id, from: numberOf(id), to: to as string })), ORES = pairs(melts), FOODS = pairs(cooks)

// left = 今の薪が燃えきるまでの刻み、ash = まだ1つにならない炭、melt = 溶かすか焼くか砕き始めてからの刻み (堆肥箱と鍋は秒)、rest = 解体機の、まだ1つにならない材料 (crush.ts)
export interface Fire { left: number; ash: number; melt: number; rest?: Record<string, number> }
export const newFire = (): Fire => ({ left: 0, ash: 0, melt: 0 })

// 1つ入れる。入らなければ何もしない
export function pour(slots: Slot[], id: string): boolean {
  const one = make(id), { stack } = ITEMS[one.item]!, same = slots.findIndex(s => s?.item === one.item && s.count < stack), n = same < 0 ? slots.indexOf(null) : same
  if (n < 0) return false
  slots[n] = slots[n] ? blend(slots[n], one, 1) : one
  return true
}

// 1刻み進める。lit = まだ燃えている、changed = 中身が変わった
export function step(f: Fire, slots: Slot[], { melt, cook }: Pick<Kind, 'melt' | 'cook'>): { lit: boolean; changed: boolean } {
  let changed = false
  if (f.left <= 0) {
    if (f.ash >= 1) { if (!pour(slots, burn.ash)) return { lit: false, changed }; f.ash--; changed = true }      // 炭の置き場が無ければ消える
    if (!take(slots, WOOD, 1)) return { lit: false, changed }
    f.left = ticks(burn.time)
    changed = true
  }
  if (--f.left <= 0) f.ash += burn.part
  return { lit: true, changed: bake(f, slots, { melt, cook }) || changed }
}

// 熱い間の1刻み。中身が変わったら true。釜と鍋 (stew.ts) は、燃えるだけ
export function bake(f: Fire, slots: Slot[], { melt, cook }: Pick<Kind, 'melt' | 'cook'>): boolean {
  if (!melt && !cook) return false
  const ore = (melt ? ORES : FOODS.filter(o => cook?.takes.includes(o.id))).find(o => slots.some(s => s?.item === o.from))
  if (!ore) { f.melt = 0; return false }
  if (++f.melt < ticks(melt || cook!.time)) return false
  const after = [...slots]
  take(after, ore.from, 1)
  f.melt = 0
  for (let n = (!melt && cook?.count) || 1; n > 0; n--) if (!pour(after, ore.to)) return false      // できた物の置き場が空くまで待つ
  after.forEach((s, n) => { slots[n] = s })
  return true
}
