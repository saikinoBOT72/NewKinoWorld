// 食べ物の傷み。OLD 秒ごとに1つ古くなり、もつ時間 (items.json の keep) が過ぎると、そのマスの全部が「腐った食べ物」に変わる。持ち物、箱、落ちている物のどれも進む。
import { ITEMS, make, type Slot } from '#shared/items.ts'
import { broken } from '#shared/wear.ts'

const ROTTEN = make('rotten').item

// 1つ古くする。食べ物があれば true
export function spoil(slots: Slot[]): boolean {
  let any = false
  slots.forEach((s, n) => {
    if (!s || !ITEMS[s.item]!.keep) return
    const old = { ...s, used: (s.used ?? 0) + 1 }
    slots[n] = broken(old) ? { item: ROTTEN, count: s.count, load: 0 } : old
    any = true
  })
  return any
}
