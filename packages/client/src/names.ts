// 見ている物の名前。落ちている物、摘める物、箱と施設、水、木と岩とドラム缶。
import loot from '#content/loot.json' with { type: 'json' }
import type { Node } from '#shared/gather.ts'
import { ITEMS } from '#shared/items.ts'
import { FALLEN, isStation, itemOf, kindOf } from '#shared/station.ts'
import type { Store } from '#shared/store.ts'

export const itemName = (item: number) => ITEMS[item]?.name ?? ''
export const SOURCES = { sea: '', pond: '池', well: '井戸', tub: '水のたまった風呂おけ' }
// 数は、2つ以上のときだけ
export const heapName = ({ item, count = 1 }: { item: number; count?: number }) => itemName(item) + (count > 1 ? ` ${count}` : '')
export const nodeName = ({ kind }: Node) => kind.name ?? ITEMS.find(i => i.id === kind.item)?.name ?? ''
// mine = 登録してある管理箱
export function storeName(s: Store, mine: Set<number>) {
  if (typeof s.stock === 'string') { const k = loot.kinds[s.stock as keyof typeof loot.kinds]; return 'name' in k ? k.name : '' }
  if (isStation(s)) return s.kind === FALLEN ? '倒れた人の袋' : itemName(itemOf(s.kind)) + (kindOf(s).cell ? ` ${s.sprouts}%` : kindOf(s).guard && !mine.has(s.id) ? ' 未登録' : '')
  return ITEMS.find(i => i.id === s.model)?.name ?? ''
}
