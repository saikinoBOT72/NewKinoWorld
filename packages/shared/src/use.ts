// 食べる、飲む、包帯を巻く。押し続けると使い終わり、離すとやり直し。サーバーと画面の先読みが同じこれを使う。数字は content/items.json の use。
import body from '#content/body.json' with { type: 'json' }
import { ITEMS, pull, type Use } from './items.ts'
import { TICK, type Hands, type Me, type Vital } from './protocol.ts'

export const useTime = (u: Use) => Math.max(1, Math.round(u.time * TICK))
// 手に持っている、使える物
export const useOf = ({ belt, slot }: Hands): Use | undefined => ITEMS[belt[slot - 1]?.item ?? -1]?.use
// 使うと、どれかが良くなるか。むだには使わない
const helps = (me: Vital, { food, water, hp, stop }: Use) =>
  !!food && Math.ceil(me.food) < body.food.full || !!water && Math.ceil(me.water) < body.water.full || !!hp && me.hp < body.health || !!stop && me.bleed > 0

// 1刻み進める。draw = 使い始めてからの刻み。1つ使い終わったら、押し直すまで次を使わない
export function use(me: Me, u: Use, fire: boolean) {
  const h = me.hands
  if (!fire || !h.draw && !(h.want && helps(me, u))) { h.draw = 0; return }
  h.want = 0
  if (++h.draw < useTime(u)) return
  h.draw = 0
  pull(h.belt, h.slot - 1, 1)
  me.food = Math.min(body.food.full, me.food + (u.food ?? 0))
  me.water = Math.min(body.water.full, me.water + (u.water ?? 0))
  me.hp = Math.min(body.health, me.hp + (u.hp ?? 0))
  if (u.stop) me.bleed = 0
}
