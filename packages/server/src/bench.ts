// 作業台、研究台、修理台ですること。できれば、変わったあとのマスを返し、できなければ null。
import { RECIPES, pay } from '#shared/craft.ts'
import { AMMO_OF, WEAPON_OF, type Slot, type Stack } from '#shared/items.ts'
import { mended, mendingOf } from '#shared/wear.ts'
import type { Builds } from './builds.ts'
import type { Man } from './men.ts'

export interface Done { slots: Slot[]; swapped?: boolean; give?: Stack }      // swapped = 手の物が無くなった、give = 渡す物
const mine = (man: Man) => [...man.hands.belt, ...man.bag]

// 材料を渡して、作り始める
export function craft(man: Man, builds: Builds, { recipe, times }: { recipe: number; times: number }): Done | null {
  const slots = mine(man)
  return builds.bench(man) >= (RECIPES[recipe]?.bench ?? 0) && man.works.add(slots, recipe, times) ? { slots } : null
}
// 現物と部品を渡して、調べ始める。銃に入っていた弾は返す
export function learn(man: Man, builds: Builds, recipe: number): Done | null {
  const slots = mine(man), held = man.hands.slot - 1, thing = slots.findLast(s => s && s.item === RECIPES[recipe]?.item)
  if (!builds.desk('study', man) || !man.works.add(slots, recipe, 1, true)) return null
  return { slots, swapped: !!man.hands.belt[held] && !slots[held], ...thing!.load && { give: { item: AMMO_OF[WEAPON_OF[thing!.item]!]!, count: thing!.load, load: 0 } } }
}
// 材料を渡して、自分のマスの物を直す
export function mend(man: Man, builds: Builds, from: number): Done | null {
  const slots = mine(man), r = mendingOf(slots[from])
  if (!r || !builds.desk('mend', man) || !pay(slots, r, 1)) return null
  slots[from] = mended(slots[from]!)
  return { slots }
}
