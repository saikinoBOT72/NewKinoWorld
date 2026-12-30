// 食べる、飲む、包帯を巻く。押し続けると使い終わり、離すとやり直し。サーバーと画面の先読みが同じこれを使う。数字は content/items.json の use。
import body from '#content/body.json' with { type: 'json' }
import { FLASK, ITEMS, pull, type Use } from './items.ts'
import { TICK, type Hands, type Me, type Vital } from './protocol.ts'

export const useTime = (u: Use) => Math.max(1, Math.round(u.time * TICK))
// 手に持っている、使える物
export const useOf = ({ belt, slot }: Hands): Use | undefined => ITEMS[belt[slot - 1]?.item ?? -1]?.use
// 使うと、どれかが良くなるか。むだには使わない
const helps = (me: Vital, { food, water, hp, stop }: Use) =>
  !!food && Math.ceil(me.food) < body.food.full || !!water && Math.ceil(me.water) < body.water.full || !!hp && hp > 0 && me.hp < body.health || !!stop && me.bleed > 0

const thirst = (me: Vital) => body.water.full - Math.ceil(me.water)
const flaskOf = ({ belt, slot }: Hands) => { const s = belt[slot - 1]; return s && ITEMS[s.item]!.holds && !ITEMS[s.item]!.salt ? s : null }
// 手の水筒が空か。海水の入った水筒は、真水の水筒には数えない
export const dry = (h: Hands) => flaskOf(h)?.load === 0
// おけからくめる量。手の水筒に空きがあれば入るだけ、無ければじかに1口
export function room(me: Me, sip: number): number {
  const s = flaskOf(me.hands)
  return s && s.load < ITEMS[s.item]!.holds! ? ITEMS[s.item]!.holds! - s.load : Math.min(sip, thirst(me))
}
// くんだ
export function scoop(me: Me, water: number) {
  const s = flaskOf(me.hands)
  if (s && s.load < ITEMS[s.item]!.holds!) s.load += water
  else me.water = Math.min(body.water.full, me.water + water)
}

// 1刻み進める。draw = 使い始めてからの刻み。1つ使い終わったら、押し直すまで次を使わない。海水は飲めず、捨てて空の水筒にする
export function use(me: Me, u: Use, fire: boolean) {
  const h = me.hands
  const s = h.belt[h.slot - 1]!, { salt } = ITEMS[s.item]!, flask = !!ITEMS[s.item]!.holds && !salt, water = flask ? Math.min(u.water!, s.load, thirst(me)) : u.water ?? 0
  if (!fire || flask && !water || !h.draw && !(h.want && (salt || helps(me, u)))) { h.draw = 0; return }
  h.want = 0
  if (++h.draw < useTime(u)) return
  h.draw = 0
  if (flask) s.load -= water
  else if (salt) Object.assign(s, { item: FLASK, load: 0 })
  else pull(h.belt, h.slot - 1, 1)
  me.food = Math.min(body.food.full, me.food + (u.food ?? 0))
  me.water = Math.min(body.water.full, me.water + water)
  me.hp = Math.min(body.health, Math.max(Math.min(me.hp, 1), me.hp + (u.hp ?? 0)))      // 生の物は、体力を1より下げない
  if (u.stop) me.bleed = 0
}
