// 島に置いた木と岩、ドラム缶、木箱 (assets/wild.json) と、手で置いた物 (sites.ts)。サーバーと画面が同じ物を使う。nodes = 採れる物。
import wild from '#assets/wild.json' with { type: 'json' }
import loot from '#content/loot.json' with { type: 'json' }
import { settled } from './bounds.ts'
import { Boxes } from './boxes.ts'
import { kindFor, type Node } from './gather.ts'
import { Frame } from './frame.ts'
import type { Land } from './land.ts'
import { WELLS } from './salt.ts'
import { settle, type Thing } from './settle.ts'
import { sitesOf } from './sites.ts'
import type { Store } from './store.ts'

const STOCK = new Map(Object.entries(loot.kinds).flatMap(([kind, k]) => 'box' in k ? [[k.box, kind] as const] : []))      // 散らした箱の、中身の種類

// 人と弾が当たる所と、置いてある物
export function placeOf({ height }: Pick<Land, 'height'>) {
  const boxes = new Boxes(), things: Thing[] = [], nodes: Node[] = [], { things: fixed, stores } = sitesOf(height)
  for (const [model, at] of Object.entries(wild.things as Record<string, number[]>))
    for (let n = 0; n < at.length; n += 3) {
      const kind = kindFor(model), stock = STOCK.get(model), put = (m: string) => ({ ...settle(m, at[n]!, at[n + 1]!, at[n + 2]!, height), ...kind?.by === 'hand' && { soft: true } }), t = put(model)
      if (stock) { stores.push({ ...t, id: stores.length + 1, stock } satisfies Store); continue }
      things.push(t)
      // 小さくなった形も、始めの形と同じ高さに置く
      const rest = kind?.stages?.slice(1).map(m => { const s = put(m), up = t.y - s.y; s.y = t.y; for (const b of s.boxes) { b.low[1] += up; b.high[1] += up } return { ...s, off: true } }) ?? []
      if (kind) nodes.push({ id: nodes.length, kind, stages: [t, ...rest], stage: 0 })
    }
  for (const t of fixed) { const kind = kindFor(t.model); if (kind) nodes.push({ id: nodes.length, kind, stages: [t, ...kind.stages?.slice(1).map(model => ({ ...t, model, off: true })) ?? []], stage: 0 }) }      // 手で置いた流木は切れ、畑の作物は摘める
  things.push(...fixed, ...stores)
  for (const t of things) if (!t.soft) t.boxes.forEach(b => boxes.add(b))
  return { height, boxes, settled, things, stores, nodes, wells: fixed.filter(t => t.model in WELLS), frame: new Frame({ height, boxes, settled }) }
}
