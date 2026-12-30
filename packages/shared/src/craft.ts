// 作り方の表と、研究台で調べるのに要る物と、材料が足りるか。サーバーと画面が同じこれを使う。
import table from '#content/recipes.json' with { type: 'json' }
import { ITEMS, have, take, type Slot } from './items.ts'

export interface Recipe { item: number; kind: string; count: number; time: number; bench?: number; learn?: number; needs: { item: number; count: number }[] }
// 作っている途中の物。left = あと何回、learn = 作るのではなく、調べている
export interface Work { id: number; recipe: number; left: number; learn?: boolean }

export const LINE = 6, MOST = 99      // 並べておける数、1つで続けて作れる回数
const numberOf = (id: string) => { const n = ITEMS.findIndex(i => i.id === id); if (n < 0) throw new Error(`物の表に無い: ${id}`); return n }
export const RECIPES: Recipe[] = table.list.map(({ item, needs, ...rest }) => ({ ...rest, item: numberOf(item), needs: Object.entries(needs).map(([id, count]) => ({ item: numberOf(id), count })) }))
// 調べるときの、時間と要る物。できる物は無い
const STUDIES = RECIPES.map(r => r.learn ? { ...r, count: 0, time: table.study.time, needs: [{ item: r.item, count: 1 }, { item: numberOf(table.study.item), count: r.learn }] } : undefined)
export const taskOf = ({ recipe, learn }: Pick<Work, 'recipe' | 'learn'>): Recipe | undefined => (learn ? STUDIES : RECIPES)[recipe]
// 始めから作れるか、もう覚えた
export const knows = (known: Set<number>, recipe: number) => !RECIPES[recipe]?.learn || known.has(recipe)

// 今の材料で何回作れるか
export const times = (slots: Slot[], { needs }: Recipe) => Math.min(...needs.map(n => Math.floor(have(slots, n.item) / n.count)))
// 材料を引く。足りなければ何もしない
export function pay(slots: Slot[], r: Recipe, n: number): boolean {
  if (n < 1 || times(slots, r) < n) return false
  for (const { item, count } of r.needs) take(slots, item, count * n)
  return true
}
