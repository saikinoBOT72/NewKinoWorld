// 採れる物 (木と鉱石の岩) と、叩き割るドラム缶。どれに当たるかと、減った分の形と当たりの箱。サーバーと画面が同じこれを使う。
import table from '#content/gather.json' with { type: 'json' }
import kit from '#content/tools.json' with { type: 'json' }
import type { Boxes, Point } from './boxes.ts'
import { ITEMS } from './items.ts'
import type { Place } from './move.ts'
import type { Thing } from './settle.ts'
import { along, wall } from './shot.ts'
import { first } from './store.ts'

export interface Kind { by: string; name?: string; item?: string; hp: number; per?: number; loot?: string; models?: string[]; stages?: string[] }      // loot = 壊れると散らばる中身の種類
// stage = 今の形の番号。stages の数と同じなら、無くなった
export interface Node { id: number; kind: Kind; stages: Thing[]; stage: number }
export type Grove = Place & { nodes: Node[] }

const KINDS: Kind[] = table.kinds
const NEAR = 6, SAME = .02      // 調べる広さ、壁と物が同じ所とみなす幅 (m)

// 手で摘める物を、落ちている物と同じように狙うための点
export interface Ripe extends Point { node: Node; item: number; stuck: null }
const LOW = .1      // 根元から狙う点までの高さ (m)。loose.ts がさらに少し上げる
export function ripeOf(node: Node): Ripe | null {
  const { soft, x, y, z } = node.stages[0]!
  return soft && !node.stage ? { node, item: ITEMS.findIndex(i => i.id === node.kind.item), x, y: y + LOW, z, stuck: null } : null
}
export const ripeBy = (eye: Point, nodes: Node[]) => nodes.flatMap(n => Math.abs(n.stages[0]!.x - eye.x) < NEAR && Math.abs(n.stages[0]!.z - eye.z) < NEAR ? ripeOf(n) ?? [] : [])

export const kindFor = (model: string) => KINDS.find(k => k.models?.includes(model) || k.stages?.[0] === model)

// 形を替える。当たりの箱も替わる
export function setStage(node: Node, stage: number, boxes: Boxes) {
  if (node.stage === stage) return
  const was = node.stages[node.stage], now = node.stages[stage]
  if (was) { was.off = true; if (!was.soft) was.boxes.forEach(b => boxes.drop(b)) }
  if (now) { now.off = false; if (!now.soft) now.boxes.forEach(b => boxes.add(b)) }
  node.stage = stage
}

// 見ている線が、道具の届く所で最初に当たる物と、その点。手前に壁があれば null
export function reached(eye: Point, { yaw, pitch }: { yaw: number; pitch: number }, { nodes, ...place }: Grove): { node: Node; at: Point } | null {
  const { reach } = kit, c = Math.cos(pitch) * reach, to = { x: eye.x - Math.sin(yaw) * c, y: eye.y + Math.sin(pitch) * reach, z: eye.z - Math.cos(yaw) * c }
  let best = Infinity, node: Node | null = null
  for (const n of nodes) {
    const thing = n.stages[n.stage]
    if (!thing || thing.soft || Math.abs(thing.x - eye.x) > NEAR || Math.abs(thing.z - eye.z) > NEAR) continue
    const t = first(eye, to, thing)
    if (t < best) { best = t; node = n }
  }
  return node && best <= 1 && best <= wall(eye, to, place) + SAME / reach ? { node, at: along(eye, to, best) } : null
}
