// 物の表と、マスの中身の動かし方。サーバーが正しい結果を決め、画面は同じ決まりで行き先を選ぶ。
import arms from '#content/weapons.json' with { type: 'json' }
import table from '#content/items.json' with { type: 'json' }

// model = 材料のモデル。武器は id と同じ名前
export interface Item { id: string; stack: number; model?: string }
// load = 銃に入っている弾
export interface Stack { item: number; count: number; load: number }
export type Slot = Stack | null

export const BELT = 6, BAG = 24, ALL = BELT + BAG      // 手元、かばん。番号は手元が先
export const ITEMS: Item[] = table.list
// 物の番号から武器の番号。武器でなければ-1
export const WEAPON_OF = ITEMS.map(i => arms.list.findIndex(w => w.id === i.id))

export function make(id: string, count = 1): Stack {
  const item = ITEMS.findIndex(i => i.id === id)
  if (item < 0) throw new Error(`物の表に無い: ${id}`)
  return { item, count, load: arms.list[WEAPON_OF[item]!]?.clip ?? 0 }
}
export const newSlots = (): Slot[] => Array.from({ length: ALL }, (_, n) => table.start[n] ? make(table.start[n]) : null)

// from から to へ count 個動かす。空いていれば置く、同じ物なら足す、ちがう物なら丸ごと入れかえる。動いたら true
export function shift(slots: Slot[], from: number, to: number, count: number): boolean {
  const a = slots[from], b = slots[to]
  if (!a || b === undefined || from === to) return false
  const n = Math.min(count, a.count)
  if (n < 1) return false
  if (!b) {
    slots[to] = { ...a, count: n }
    slots[from] = n < a.count ? { ...a, count: a.count - n } : null
    return true
  }
  const { stack } = ITEMS[a.item]!
  if (a.item === b.item && stack > 1) {
    const move = Math.min(n, stack - b.count)
    if (!move) return false
    slots[to] = { ...b, count: b.count + move }
    slots[from] = move < a.count ? { ...a, count: a.count - move } : null
    return true
  }
  if (n < a.count) return false
  slots[to] = a
  slots[from] = b
  return true
}

// 入るだけ入れて、残った数を返す。同じ物に足し、あとは空きへ。武器は手元から、ほかはかばんから
export function put(slots: Slot[], { item, count, load }: Stack): number {
  const { stack } = ITEMS[item]!, bag = WEAPON_OF[item]! < 0 ? BELT : 0
  const add = (n: number, had: number) => { const more = Math.min(count, stack - had); if (more > 0) { slots[n] = { item, count: had + more, load }; count -= more } }
  if (stack > 1) slots.forEach((s, n) => { if (s?.item === item) add(n, s.count) })
  for (let k = 0; k < ALL; k++) { const n = (k + bag) % ALL; if (!slots[n]) add(n, 0) }
  return count
}
// 1つでも入るか
export const fits = (slots: Slot[], item: number) => slots.some(s => !s || s.item === item && s.count < ITEMS[item]!.stack)

// マスから count 個取り出す。無ければ null
export function pull(slots: Slot[], from: number, count: number): Stack | null {
  const a = slots[from], n = Math.min(count, a?.count ?? 0)
  if (!a || n < 1) return null
  slots[from] = n < a.count ? { ...a, count: a.count - n } : null
  return { ...a, count: n }
}

// 手元とかばんの、もう片方の行き先。まず同じ物に足し、無ければ空き。無ければ-1
export function across(slots: Slot[], from: number): number {
  const a = slots[from], [low, high] = from < BELT ? [BELT, ALL] : [0, BELT]
  if (!a) return -1
  const { stack } = ITEMS[a.item]!, find = (ok: (s: Slot) => boolean) => slots.findIndex((s, n) => n >= low && n < high && ok(s)), same = find(s => s?.item === a.item && s.count < stack)
  return same < 0 ? find(s => !s) : same
}
// 半分に分けた行き先。かばんの空き、無ければ手元の空き。無ければ-1
export function halfTo(slots: Slot[], from: number): number {
  if ((slots[from]?.count ?? 0) < 2) return -1
  const bag = slots.indexOf(null, BELT)
  return bag < 0 ? slots.indexOf(null) : bag
}
