// 見ている物の名前。落ちている物、摘める物、箱と施設、木と岩とドラム缶。
import loot from '#content/loot.json' with { type: 'json' }
import type { Node } from '#shared/gather.ts'
import { ITEMS } from '#shared/items.ts'
import { FALLEN, isStation, isCell, kindOf } from '#shared/station.ts'
import type { Store } from '#shared/store.ts'

export const itemName = (item: number) => ITEMS[item]?.name ?? ''
// 数は、2つ以上のときだけ
export const heapName = ({ item, count = 1 }: { item: number; count?: number }) => itemName(item) + (count > 1 ? ` ${count}` : '')
export const nodeName = ({ kind }: Node) => kind.name ?? ITEMS.find(i => i.id === kind.item)?.name ?? ''
export function storeName(s: Store) {
  if (typeof s.stock === 'string') { const k = loot.kinds[s.stock as keyof typeof loot.kinds]; return 'name' in k ? k.name : '' }
  if (isStation(s)) return s.kind === FALLEN ? '倒れた人の袋' : (ITEMS.find(i => i.id === kindOf(s).id)?.name ?? '') + (isCell(s) ? ` ${s.sprouts}%` : '')
  return ITEMS.find(i => i.id === s.model)?.name ?? ''
}
