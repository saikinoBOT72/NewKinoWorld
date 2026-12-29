// 作り方の表と、材料が足りるか。サーバーと画面が同じこれを使う。
import table from '#content/recipes.json' with { type: 'json' }
import { ITEMS, have, take, type Slot } from './items.ts'

export interface Recipe { item: number; kind: string; count: number; time: number; bench?: number; needs: { item: number; count: number }[] }
// 作っている途中の物。left = あと何回
export interface Work { id: number; recipe: number; left: number }

export const LINE = 6, MOST = 99      // 並べておける数、1つで続けて作れる回数
const numberOf = (id: string) => { const n = ITEMS.findIndex(i => i.id === id); if (n < 0) throw new Error(`物の表に無い: ${id}`); return n }
export const RECIPES: Recipe[] = table.list.map(({ item, needs, ...rest }) => ({ ...rest, item: numberOf(item), needs: Object.entries(needs).map(([id, count]) => ({ item: numberOf(id), count })) }))

// 今の材料で何回作れるか
export const times = (slots: Slot[], { needs }: Recipe) => Math.min(...needs.map(n => Math.floor(have(slots, n.item) / n.count)))
// 材料を引く。足りなければ何もしない
export function pay(slots: Slot[], r: Recipe, n: number): boolean {
  if (n < 1 || times(slots, r) < n) return false
  for (const { item, count } of r.needs) take(slots, item, count * n)
  return true
}
