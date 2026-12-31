// 鍋。燃えている間、2種類以上の具3つと、水と、椀になる木で、煮込みを作る。どれかが足りないか、できた物の置き場が無ければ、始めからになる。
import { have, make, take, type Slot } from '#shared/items.ts'
import type { Pot } from '#shared/station.ts'
import { pour } from './burn.ts'

const WOOD = make('wood').item
// 鍋の中に見せる、具と煮込みの数
export const solid = (slots: Slot[], { takes, gives }: Pot) => [...takes, gives].reduce((n, id) => n + have(slots, make(id).item), 0)

// 次に使う具3つ。多い物から2つと、ほかの1つ。どれも1つずつなら3種類。足りなければ null
function pick(slots: Slot[], takes: string[]): number[] | null {
  const [a, b, c] = takes.map(id => make(id).item).map(item => ({ item, n: have(slots, item) })).filter(o => o.n).sort((a, b) => b.n - a.n)
  if (!a || !b) return null
  return a.n > 1 ? [a.item, a.item, b.item] : c ? [a.item, b.item, c.item] : null
}

// 1秒進める。age = 煮ている秒、wet = 鍋の水、used = 使った水。中身が変わったら changed
export function simmer(age: number, slots: Slot[], wet: number, p: Pot): { age: number; used: number; changed: boolean } {
  const parts = pick(slots, p.takes), after = [...slots], idle = { age: 0, used: 0, changed: false }
  if (!parts || wet < p.water || take(after, WOOD, p.wood) < p.wood) return idle
  for (const item of parts) take(after, item, 1)
  for (let n = 0; n < p.count; n++) if (!pour(after, p.gives)) return idle
  if (++age < p.time) return { age, used: 0, changed: false }
  after.forEach((s, n) => { slots[n] = s })
  return { age: 0, used: p.water, changed: true }
}
