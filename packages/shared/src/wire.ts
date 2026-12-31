// 電気の線。施設のどこにつなぐか、つなげるか。サーバーと画面が同じこれを使う。数字は content/stations.json の wire。
import table from '#content/stations.json' with { type: 'json' }
import type { Point } from './boxes.ts'
import { toolOf } from './hands.ts'
import type { Hands } from './protocol.ts'
import { isStation, kindOf, type Station } from './station.ts'
import type { Store } from './store.ts'

export type Wire = [number, number]      // つないだ2つの施設の番号
export const { long: LONG, most: MOST } = table.wire

// 電線の束を持っているか
export const hasWire = (h: Hands) => !!toolOf(h)?.wire
// 線をつなげる施設か
export const isPlug = (s: Store | null | undefined): s is Station => isStation(s ?? null) && !!kindOf(s as Station).plug
// 線の付く所
export function plugOf(s: Station): Point {
  const [x, y, z] = kindOf(s).plug as [number, number, number], c = [1, 0, -1, 0][s.turn]!, n = [0, 1, 0, -1][s.turn]!
  return { x: s.x + x * c + z * n, y: s.y + y, z: s.z - x * n + z * c }
}
export const span = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const joins = ([p, q]: Wire, a: number, b: number) => p === a && q === b || p === b && q === a

// 2つをつなげるか。もうつないであれば、外せる
export function ties(a: Station, b: Station, wires: Wire[]): boolean {
  const room = (id: number) => wires.filter(w => w.includes(id)).length < MOST
  return a.id !== b.id && (wires.some(w => joins(w, a.id, b.id)) || span(plugOf(a), plugOf(b)) <= LONG && room(a.id) && room(b.id))
}
