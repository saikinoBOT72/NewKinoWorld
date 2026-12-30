// 武器と道具の傷み。使うと減り、無くなると使えない。直すと戻るが、減っていた分に応じて上限が下がる。たいまつは、燃えた秒が傷みになり、直せない。サーバーと画面が同じこれを使う。
import arms from '#content/weapons.json' with { type: 'json' }
import table from '#content/recipes.json' with { type: 'json' }
import kit from '#content/tools.json' with { type: 'json' }
import { RECIPES, type Recipe } from './craft.ts'
import { ITEMS, LAMP_OF, type Slot, type Stack } from './items.ts'

const { part, drop } = table.mend, TOUGH: { id: string; last?: number }[] = [...arms.list, ...kit.list, ...kit.lights]
// 物の番号から、新しい物を使える回数。0なら減らない
export const LASTS = ITEMS.map(i => TOUGH.find(t => t.id === i.id)?.last ?? 0)
// 新しい物を1とした、残りと上限
export const topOf = ({ item, lost = 0 }: Stack) => LASTS[item] ? Math.max(0, 1 - lost / LASTS[item]) : 1
export const leftOf = (s: Stack) => LASTS[s.item] ? Math.max(0, topOf(s) - (s.used ?? 0) / LASTS[s.item]!) : 1
export const broken = (s: Slot | undefined) => !!s && leftOf(s) <= 0

// 1回使った
export function wear(s: Slot | undefined) { if (s && LASTS[s.item] && !broken(s)) s.used = (s.used ?? 0) + 1 }

// 直すのに要る材料。直せないか、傷んでいなければ undefined
export function mendingOf(s: Slot | undefined): Recipe | undefined {
  const r = s?.used && LASTS[s.item] && LAMP_OF[s.item]! < 0 ? RECIPES.find(r => r.item === s.item) : undefined
  return r && { ...r, count: 0, needs: r.needs.map(n => ({ ...n, count: Math.ceil(n.count * part * s!.used! / LASTS[s!.item]!) })) }
}
// 直した物
export const mended = ({ used = 0, lost = 0, ...s }: Stack): Stack => ({ ...s, lost: lost + Math.ceil(used * drop) })
