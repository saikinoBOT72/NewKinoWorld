// 発電機。動いている間、燃料を time 秒に1つ使う。止めると、使いかけの1つは残る。
import { ticks } from '#shared/hands.ts'
import { ITEMS, take, type Slot } from '#shared/items.ts'
import type { Power } from '#shared/station.ts'
import type { Fire } from './burn.ts'

// 1刻み進める。lit = まだ動いている、changed = 中身が変わった。燃料が切れたら止まる
export function power(f: Fire, slots: Slot[], { item, time }: Power): { lit: boolean; changed: boolean } {
  const empty = f.left <= 0
  if (empty) {
    if (!take(slots, ITEMS.findIndex(i => i.id === item), 1)) return { lit: false, changed: false }
    f.left = ticks(time)
  }
  f.left--
  return { lit: true, changed: empty }
}
