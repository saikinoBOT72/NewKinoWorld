// 島に置いた木と岩 (assets/wild.json) と箱 (content/island.json の stores)。サーバーと画面が同じ物を使う。
import wild from '#assets/wild.json' with { type: 'json' }
import island from '#content/island.json' with { type: 'json' }
import { Boxes } from './boxes.ts'
import type { Land } from './land.ts'
import { settle, type Thing } from './settle.ts'
import type { Store } from './store.ts'

// 人と弾が当たる所と、置いてある物
export function placeOf({ height }: Pick<Land, 'height'>) {
  const boxes = new Boxes(), things: Thing[] = []
  for (const [model, at] of Object.entries(wild.things as Record<string, number[]>))
    for (let n = 0; n < at.length; n += 3) things.push(settle(model, at[n]!, at[n + 1]!, at[n + 2]!, height))
  const stores: Store[] = (island.stores.list as [string, number, number, number, Record<string, number>?][]).map(([model, i, j, turn, stock], n) => ({ ...settle(model, i, j, turn, height), id: n + 1, ...stock && { stock } }))
  things.push(...stores)
  for (const t of things) t.boxes.forEach(b => boxes.add(b))
  return { height, boxes, things, stores }
}
