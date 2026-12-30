// 維持費の払い方。材料は1つずつしか引けないので、先に引いた分の余りを覚えておく。
import { ITEMS, take, type Slot } from '#shared/items.ts'
import type { Bill } from '#shared/upkeep.ts'

export interface Purse { rest: Map<number, number>; short: Set<number> }      // 余り、足りなかった材料 (物の番号)

// 1日分の part だけ払う。箱の中身が変わったら true
export function pay({ rest, short }: Purse, bill: Bill, slots: Slot[], part: number): boolean {
  let changed = false
  short.clear()
  for (const [item, count] of bill) {
    const left = (rest.get(item) ?? 0) - count * part, got = left < 0 ? take(slots, item, Math.ceil(-left)) : 0
    if (got) changed = true
    if (left + got < 0) short.add(item)
    rest.set(item, Math.max(0, left + got))
  }
  return changed
}

export const packPurse = ({ rest }: Purse) => Object.fromEntries([...rest].map(([item, n]) => [ITEMS[item]!.id, n]))
export const takePurse = (all: Record<string, number>): Purse => ({ rest: new Map(Object.entries(all).map(([id, n]) => [ITEMS.findIndex(i => i.id === id), n])), short: new Set() })
