// 釣り。さおを持っているか、えさがあるか、浮きをどこに投げられるか。サーバーと画面が同じこれを使う。数字は content/fish.json。
import table from '#content/fish.json' with { type: 'json' }
import type { Point } from './boxes.ts'
import { toolOf } from './hands.ts'
import { have, make, type Slot } from './items.ts'
import { eyeOf, type Way } from './loose.ts'
import type { Place } from './move.ts'
import type { Hands } from './protocol.ts'
import { along, wall } from './shot.ts'

// 海に出ている浮き。id = 投げた人、bite = 魚がかかっている
export interface Cast { id: number; x: number; z: number; bite: boolean }

const BAITS = table.baits.map(id => make(id).item), FISH = table.list.map(f => make(f.item).item), SUM = table.list.reduce((n, f) => n + f.often, 0), [NEAR, MOST] = table.far as [number, number], STEP = 1      // STEP = 浅ければ、先を調べる間かく (m)

// えさになる物か、釣れる物か
export const baits = (item: number) => BAITS.includes(item)
export const fishes = (item: number) => FISH.includes(item)
// 出やすさで1匹選ぶ
export function catchOne(random: () => number): string {
  let left = random() * SUM
  return (table.list.find(f => (left -= f.often) < 0) ?? table.list[0]!).item
}

export const hasRod = (h: Hands) => !!toolOf(h)?.rod
// 使うえさの、物の番号。無ければ-1
export const baitOf = (slots: Slot[]) => BAITS.find(b => have(slots, b)) ?? -1

// 見ている所に投げる。近すぎれば手前の限りへ、浅ければその先の深い所へ。届く海が無ければ null
export function castAt(me: Point & { crouch: boolean }, { yaw, pitch }: Way, { height, boxes }: Place): { x: number; z: number } | null {
  const eye = eyeOf(me), look = pitch < 0 ? eye.y / Math.tan(-pitch) : MOST
  for (let far = Math.max(NEAR, Math.min(MOST, look)); far <= MOST; far += STEP) {
    const to = { x: Math.fround(eye.x - Math.sin(yaw) * far), y: 0, z: Math.fround(eye.z - Math.cos(yaw) * far) }
    if (height(to.x, to.z) < -table.deep && wall(eye, along(eye, to, .99), { height, boxes }) > 1) return { x: to.x, z: to.z }
  }
  return null
}
