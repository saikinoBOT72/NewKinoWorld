// 島に置いた木と岩 (assets/wild.json) と、手で置いた物 (sites.ts)。サーバーと画面が同じ物を使う。nodes = 採れる物。
import wild from '#assets/wild.json' with { type: 'json' }
import { Boxes } from './boxes.ts'
import { kindFor, type Node } from './gather.ts'
import { Frame } from './frame.ts'
import type { Land } from './land.ts'
import { settle, type Thing } from './settle.ts'
import { sitesOf } from './sites.ts'

// 人と弾が当たる所と、置いてある物
export function placeOf({ height }: Pick<Land, 'height'>) {
  const boxes = new Boxes(), things: Thing[] = [], nodes: Node[] = []
  for (const [model, at] of Object.entries(wild.things as Record<string, number[]>))
    for (let n = 0; n < at.length; n += 3) {
      const kind = kindFor(model), put = (m: string) => ({ ...settle(m, at[n]!, at[n + 1]!, at[n + 2]!, height), ...kind?.by === 'hand' && { soft: true } }), t = put(model)
      things.push(t)
      // 小さくなった形も、始めの形と同じ高さに置く
      const rest = kind?.stages?.slice(1).map(m => { const s = put(m), up = t.y - s.y; s.y = t.y; for (const b of s.boxes) { b.low[1] += up; b.high[1] += up } return { ...s, off: true } }) ?? []
      if (kind) nodes.push({ id: nodes.length, kind, stages: [t, ...rest], stage: 0 })
    }
  const { things: fixed, stores } = sitesOf(height)
  things.push(...fixed, ...stores)
  for (const t of things) if (!t.soft) t.boxes.forEach(b => boxes.add(b))
  return { height, boxes, things, stores, nodes, frame: new Frame({ height, boxes }) }
}
