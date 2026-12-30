// 解体機。入れる所の物を少しずつ砕き、作った材料の一部を、出る所へ戻す。傷んだ物は、残りの分だけ。1つにならない分は、たまるまで覚えておく。
import { RECIPES } from '#shared/craft.ts'
import { ticks } from '#shared/hands.ts'
import { AMMO_OF, ITEMS, WEAPON_OF, make, pull, type Slot } from '#shared/items.ts'
import type { Crush } from '#shared/station.ts'
import { leftOf } from '#shared/wear.ts'
import type { Fire } from './burn.ts'

const recipeOf = (item: number) => RECIPES.find(r => r.item === item)

// from より後ろのマスへ全部入れる。入りきらなければ false
function pour(slots: Slot[], from: number, id: string, count: number): boolean {
  const one = make(id), { stack } = ITEMS[one.item]!
  for (const same of [true, false]) for (let n = from; n < slots.length && count > 0; n++) {
    const s = slots[n], more = Math.min(count, stack - (s?.count ?? 0))
    if (same ? s?.item !== one.item || more < 1 : s) continue
    slots[n] = { ...one, count: (s?.count ?? 0) + more }
    count -= more
  }
  return count <= 0
}

// 1刻み進める。lit = まだ動いている、changed = 中身が変わった。作り方の無い物は残し、砕く物か、出る所の空きが無ければ止まる
export function crush(f: Fire, slots: Slot[], { time, part, back, into }: Crush): { lit: boolean; changed: boolean } {
  const n = slots.findIndex((s, k) => k < into && s && recipeOf(s.item))
  if (n < 0) { f.melt = 0; return { lit: false, changed: false } }
  if (++f.melt < ticks(time)) return { lit: true, changed: false }
  f.melt = 0
  const after = [...slots], rest = { ...f.rest }, { item, load } = slots[n]!, { count } = pull(after, n, Math.ceil(ITEMS[item]!.stack * part))!, r = recipeOf(item)!, whole = leftOf(slots[n]!)
  let ok = !load || WEAPON_OF[item]! < 0 || pour(after, into, ITEMS[AMMO_OF[WEAPON_OF[item]!]!]!.id, load)      // 銃に入っていた弾は、全部戻す
  for (const need of r.needs) {
    const { id } = ITEMS[need.item]!, all = Math.round(((rest[id] ?? 0) + need.count * count / r.count * back * whole) * 1000) / 1000, out = Math.floor(all)
    rest[id] = all - out
    ok &&= pour(after, into, id, out)
  }
  if (!ok) return { lit: false, changed: false }
  f.rest = rest
  after.forEach((s, k) => { slots[k] = s })
  return { lit: true, changed: true }
}
