// 採れる物 (木と鉱石の岩)。どれに当たるかと、減った分の形と当たりの箱。サーバーと画面が同じこれを使う。
import table from '#content/gather.json' with { type: 'json' }
import kit from '#content/tools.json' with { type: 'json' }
import type { Boxes, Point } from './boxes.ts'
import type { Place } from './move.ts'
import type { Thing } from './settle.ts'
import { along, wall } from './shot.ts'
import { first } from './store.ts'

export interface Kind { by: string; item: string; holds: number; rate: number; models?: string[]; stages?: string[] }
// stage = 今の形の番号。stages の数と同じなら、無くなった
export interface Node { id: number; kind: Kind; stages: Thing[]; stage: number }
export type Grove = Place & { nodes: Node[] }

const KINDS: Kind[] = table.kinds
const NEAR = 6, SAME = .02      // 調べる広さ、壁と物が同じ所とみなす幅 (m)

export const kindFor = (model: string) => KINDS.find(k => k.models?.includes(model) || k.stages?.[0] === model)

// 形を替える。当たりの箱も替わる
export function setStage(node: Node, stage: number, boxes: Boxes) {
  if (node.stage === stage) return
  const was = node.stages[node.stage], now = node.stages[stage]
  if (was) { was.off = true; was.boxes.forEach(b => boxes.drop(b)) }
  if (now) { now.off = false; now.boxes.forEach(b => boxes.add(b)) }
  node.stage = stage
}

// 見ている線が、道具の届く所で最初に当たる物と、その点。手前に壁があれば null
export function reached(eye: Point, { yaw, pitch }: { yaw: number; pitch: number }, { nodes, ...place }: Grove): { node: Node; at: Point } | null {
  const { reach } = kit, c = Math.cos(pitch) * reach, to = { x: eye.x - Math.sin(yaw) * c, y: eye.y + Math.sin(pitch) * reach, z: eye.z - Math.cos(yaw) * c }
  let best = Infinity, node: Node | null = null
  for (const n of nodes) {
    const thing = n.stages[n.stage]
    if (!thing || Math.abs(thing.x - eye.x) > NEAR || Math.abs(thing.z - eye.z) > NEAR) continue
    const t = first(eye, to, thing)
    if (t < best) { best = t; node = n }
  }
  return node && best <= 1 && best <= wall(eye, to, place) + SAME / reach ? { node, at: along(eye, to, best) } : null
}
