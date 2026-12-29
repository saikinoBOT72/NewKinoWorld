// 島に置いた木と岩 (assets/wild.json) と、手で置いた物 (sites.ts)。サーバーと画面が同じ物を使う。
import wild from '#assets/wild.json' with { type: 'json' }
import { Boxes } from './boxes.ts'
import type { Land } from './land.ts'
import { settle, type Thing } from './settle.ts'
import { sitesOf } from './sites.ts'

// 人と弾が当たる所と、置いてある物
export function placeOf({ height }: Pick<Land, 'height'>) {
  const boxes = new Boxes(), things: Thing[] = []
  for (const [model, at] of Object.entries(wild.things as Record<string, number[]>))
    for (let n = 0; n < at.length; n += 3) things.push(settle(model, at[n]!, at[n + 1]!, at[n + 2]!, height))
  const { things: fixed, stores } = sitesOf(height)
  things.push(...fixed, ...stores)
  for (const t of things) t.boxes.forEach(b => boxes.add(b))
  return { height, boxes, things, stores }
}
