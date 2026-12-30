// 維持費。管理箱が守る部品の、1日分の材料と、箱の中身でもつ時間。サーバーと画面が同じこれを使う。
import table from '#content/pieces.json' with { type: 'json' }
import { FAR, within } from './guard.ts'
import { have, type Slot } from './items.ts'
import type { Place } from './move.ts'
import { center, priceOf, type Piece, type Raised } from './piece.ts'

const { hours, rates } = table.keep
export const DAY = hours * 3600      // 維持費の1回分の長さ (秒)
export type Bill = Map<number, number>      // 物の番号から、1日分の数

// 管理箱が守る部品
export const tended = (at: { x: number; z: number }, { boxes }: Place): Piece[] => [...new Set(boxes.near(at.x, at.z, FAR, -Infinity, Infinity).flatMap(b => b.of ?? []))].filter(p => within(at, center(p.kind, p)))

// 全部の枚数で決まる割合を、建てた材料に掛ける
export function billOf(all: Pick<Raised, 'kind' | 'grade'>[]): Bill {
  const bill: Bill = new Map()
  let part = 0, from = 0
  for (const [to, rate] of rates) { const end = Math.min(all.length, to ?? Infinity); part += Math.max(0, end - from) * rate! / all.length; from = Math.max(from, end) }
  for (const { kind, grade } of all) { const { item, count } = priceOf(kind, grade); bill.set(item, (bill.get(item) ?? 0) + count * part) }
  return bill
}
// いちばん先に切れる材料が無くなるまでの秒。守る部品が無ければ Infinity
export const lasts = (bill: Bill, slots: Slot[]) => Math.min(...[...bill].map(([item, count]) => have(slots, item) / count * DAY))
