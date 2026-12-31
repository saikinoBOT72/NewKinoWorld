// 手に持つ灯り。たいまつは持っている間だけ燃え、燃えつきると無くなる。懐中電灯は、撃つ印で点けたり消したりし、点いている間だけ減り、切れると直すまで点かない。サーバーと画面の先読みが同じこれを使う。数字は content/tools.json の lights。
import kit from '#content/tools.json' with { type: 'json' }
import { LAMP_OF } from './items.ts'
import { TICK, type Hands } from './protocol.ts'
import { broken, wear } from './wear.ts'

export interface Lamp { id: string; last: number; reach: number; power: number; beam?: number }
export const LAMPS: Lamp[] = kit.lights
// 手に持っている灯り
export const lampOf = ({ belt, slot }: Hands): Lamp | undefined => LAMPS[LAMP_OF[belt[slot - 1]?.item ?? -1] ?? -1]
// 点いているか
export const litOf = (h: Hands) => !!lampOf(h) && !h.belt[h.slot - 1]!.load && !broken(h.belt[h.slot - 1])

// 1刻み進める。draw = 点いて次の1秒までの刻み。たいまつが燃えつきたら、マスを空けて true
export function shine(h: Hands, lamp: Lamp): boolean {
  const s = h.belt[h.slot - 1]!, push = h.want > 0
  h.want = 0
  if (lamp.beam && push) s.load = s.load ? 0 : 1
  if (!litOf(h)) return false
  if (++h.draw < TICK) return false
  h.draw = 0
  wear(s)
  if (lamp.beam || !broken(s)) return false
  h.belt[h.slot - 1] = null
  return true
}
