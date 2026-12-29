// 体の減り方。空腹、渇き、出血で、体力が少しずつ減る。数字は content/body.json。
import body from '#content/body.json' with { type: 'json' }
import { TICK, type Vital } from '#shared/protocol.ts'

// ache と leak = 空腹と渇き、出血で、次に体力が1減るまでにたまった刻み
export interface Life extends Vital { ache: number; leak: number }

export const newLife = (): Life => ({ hp: body.health, food: body.food.full, water: body.water.full, bleed: 0, ache: 0, leak: 0 })

// けがをした。血で、あとからさらに減る分を足す。止めなくても、その分が出たら止まる
export const cut = (me: Life, loss: number) => { me.bleed = Math.min(body.bleed.most, me.bleed + Math.round(loss)) }

// 1刻み進める
export function live(me: Life) {
  if (me.hp <= 0) return
  me.food = Math.max(0, me.food - body.food.full / (body.food.last * TICK))
  me.water = Math.max(0, me.water - body.water.full / (body.water.last * TICK))
  me.ache += Number(!me.food) + Number(!me.water)      // 両方が空なら、2倍速く減る
  if (me.ache >= body.starve * TICK) { me.ache = 0; me.hp-- }
  if (!me.bleed) { me.leak = 0; return }
  if (++me.leak < body.bleed.each * TICK || !me.hp) return
  me.leak = 0
  me.bleed--
  me.hp--
}
