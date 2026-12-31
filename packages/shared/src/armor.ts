// 着ている物が、弾を防ぐ割合と、受けたときの傷み。数字は content/armor.json。
import table from '#content/armor.json' with { type: 'json' }
import { ITEMS, WORN, type Slot } from './items.ts'
import { broken, wear } from './wear.ts'

// 物の番号から、防ぐ割合。着る物でなければ0
export const GUARDS = ITEMS.map(i => table.list.find(a => a.id === i.id)?.guard ?? 0)
const HEAD = 2      // 当たった部分 (shot.ts の zone)。ほかは服が守る
const over = (bag: Slot[], zone: number) => bag.at(-WORN.length + (zone === HEAD ? 0 : 1))

// 防いだあとに残る割合。壊れていれば守らない
export function through(bag: Slot[], zone: number) { const s = over(bag, zone); return s && !broken(s) ? 1 - GUARDS[s.item]! : 1 }
// 当たった部分の物が1回ずつ傷む。傷んだ物があれば true
export function batter(bag: Slot[], zones: number[]) {
  const all = new Set(zones.map(z => over(bag, z)).filter(s => s && !broken(s) && GUARDS[s.item]))
  for (const s of all) wear(s)
  return all.size > 0
}
