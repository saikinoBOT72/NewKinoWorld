// 物の表と、マスの中身の動かし方。サーバーが正しい結果を決め、画面は同じ決まりで行き先を選ぶ。
import arms from '#content/weapons.json' with { type: 'json' }
import table from '#content/items.json' with { type: 'json' }
import kit from '#content/tools.json' with { type: 'json' }
import pieces from '#content/pieces.json' with { type: 'json' }
import sites from '#content/stations.json' with { type: 'json' }

// holds = 水筒に入る水、salt = 海水が入っている、keep = 傷みきるまでの時間 (食べ物)。wear = 着る物 (頭か服)。model = 材料のモデル。武器と道具は id と同じ名前
export interface Item { id: string; name: string; stack: number; model?: string; use?: Use; holds?: number; salt?: boolean; keep?: number; flat?: boolean; wear?: typeof WORN[number] }
// 使うとどうなるか (use.ts)
export interface Use { time: number; food?: number; water?: number; hp?: number; stop?: boolean }
// used = 直してから使った回数か、食べ物の古さ (wear.ts の OLD 秒ずつ)、lost = 直すたびに下がった上限 (wear.ts)。新しい物には書かない
export interface Wear { used?: number; lost?: number }
export const wornBy = ({ used, lost }: Wear): Wear => ({ ...used && { used }, ...lost && { lost } })
// load = 銃に入っている弾。灯りなら、1で消してある。水筒なら、残りの水。鍵なら、合う錠の番号で、画面には下の1バイトしか送らない
export interface Stack extends Wear { item: number; count: number; load: number }
export type Slot = Stack | null
// a に b を n 個足す。食べ物の古さは、数でならす
export const blend = (a: Stack, b: Stack, n: number): Stack => ({ ...a, count: a.count + n, ...wornBy({ used: Math.ceil(((a.used ?? 0) * a.count + (b.used ?? 0) * n) / (a.count + n)), lost: a.lost }) })

export const WORN = ['head', 'body'] as const      // 着るマス。かばんの後ろに続き、着る物しか入らない
export const BELT = 6, GRID = 24, HOLD = BELT + GRID, BAG = GRID + WORN.length, ALL = BELT + BAG      // 手元、かばん、着るマス。番号は手元が先で、開けている箱が後ろに続く
export const ITEMS = table.list as Item[]
// 物の番号から武器の番号。武器でなければ-1
export const WEAPON_OF = ITEMS.map(i => arms.list.findIndex(w => w.id === i.id))
// 物の番号から道具の番号。道具でなければ-1
export const TOOL_OF = ITEMS.map(i => kit.list.findIndex(t => t.id === i.id))
// 物の番号から灯りの番号。灯りでなければ-1
export const LAMP_OF = ITEMS.map(i => kit.lights.findIndex(l => l.id === i.id))
// 使える物 (食べ物、水、包帯) の、物の番号
export const USES = ITEMS.flatMap((i, n) => i.use ? n : [])
// 手に見える物の番号。武器、道具、使える物、灯りの順。どれでもなければ-1
export const HELD_OF = ITEMS.map((i, n) => LAMP_OF[n]! >= 0 ? arms.list.length + kit.list.length + USES.length + LAMP_OF[n]! : i.use ? arms.list.length + kit.list.length + USES.indexOf(n) : TOOL_OF[n]! < 0 ? WEAPON_OF[n]! : arms.list.length + TOOL_OF[n]!)
// 物の番号から施設の番号。施設でなければ-1
export const STATION_OF = ITEMS.map(i => sites.list.findIndex(s => s.id === i.id))
// 物の番号から、手に持って置く建てる部品 (車庫の扉など) の番号。そうでなければ-1
export const PIECE_OF = ITEMS.map(i => pieces.list.findIndex(p => p.item === i.id))
const find = (id: string) => ITEMS.findIndex(i => i.id === id)
// 扉に付ける番号の錠と鍵の錠、鍵、合鍵の材料の、物の番号
export const CODE_LOCK = find(pieces.lock.code), KEY_LOCK = find(pieces.lock.key), KEY = find(pieces.lock.spare.item)
// 水筒と、海水の入った水筒の、物の番号
export const FLASK = find('water_canteen'), SALT = ITEMS.findIndex(i => i.salt)
export const SPARE = { item: find(pieces.lock.spare.of), count: pieces.lock.spare.count }
export const isLock = (item: number) => item === CODE_LOCK || item === KEY_LOCK
// 目の前に置く物。施設、錠、建てる部品
export const isLaid = (item: number) => STATION_OF[item]! >= 0 || isLock(item) || PIECE_OF[item]! >= 0
// 手元に入れる物。武器、道具、灯り、置く物
const handy = (item: number) => WEAPON_OF[item]! >= 0 || TOOL_OF[item]! >= 0 || LAMP_OF[item]! >= 0 || isLaid(item)
// 武器の番号から、弾の物の番号
export const AMMO_OF = arms.list.map(w => ITEMS.findIndex(i => i.id === w.ammo))

// そのマスに入れてよいか。wornAt = 着る物の行き先 (着られなければ-1)
const wornAt = (item: number) => { const { wear } = ITEMS[item]!; return wear ? HOLD + WORN.indexOf(wear) : -1 }
const may = (item: number, to: number) => to < HOLD || to >= ALL || wornAt(item) === to

export function make(id: string, count = 1): Stack {
  const item = ITEMS.findIndex(i => i.id === id)
  if (item < 0) throw new Error(`物の表に無い: ${id}`)
  return { item, count, load: arms.list[WEAPON_OF[item]!]?.clip ?? 0 }
}
export function newSlots(): Slot[] {
  const { belt, bag } = table.start, slots = Array<Slot>(ALL).fill(null)
  belt.forEach((id, n) => { slots[n] = make(id) })
  bag.forEach(([id, count], n) => { slots[BELT + n] = make(id as string, count as number) })
  return slots
}

// from から to へ count 個動かす。空いていれば置く、同じ物なら足す、ちがう物なら丸ごと入れかえる。動いたら true
export function shift(slots: Slot[], from: number, to: number, count: number): boolean {
  const a = slots[from], b = slots[to]
  if (!a || b === undefined || from === to || !may(a.item, to) || b && !may(b.item, from)) return false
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
    slots[to] = blend(b, a, move)
    slots[from] = move < a.count ? { ...a, count: a.count - move } : null
    return true
  }
  if (n < a.count) return false
  slots[to] = a
  slots[from] = b
  return true
}

// 入るだけ入れて、残った数を返す。同じ物に足し、あとは空きへ。武器、道具、施設は手元から、ほかはかばんから
export function put(slots: Slot[], { item, count, load, ...rest }: Stack): number {
  const { stack } = ITEMS[item]!, bag = handy(item) ? 0 : BELT
  const add = (n: number, had: number) => { const more = Math.min(count, stack - had); if (more > 0) { const one = { item, count: more, load, ...wornBy(rest) }, s = slots[n]; slots[n] = s ? blend(s, one, more) : one; count -= more } }
  if (stack > 1) slots.forEach((s, n) => { if (s?.item === item) add(n, s.count) })
  for (let k = 0; k < HOLD; k++) { const n = (k + bag) % HOLD; if (!slots[n]) add(n, 0) }
  return count
}
// 1つでも入るか
export const fits = (slots: Slot[], item: number) => slots.some((s, n) => !s ? n < HOLD || n >= ALL : s.item === item && s.count < ITEMS[item]!.stack)

// 全部で何個あるか
export const have = (slots: Slot[], item: number) => slots.reduce((n, s) => n + (s?.item === item ? s.count : 0), 0)
// 後ろのマスから count 個まで引き、引けた数を返す
export function take(slots: Slot[], item: number, count: number): number {
  let left = count
  for (let n = slots.length - 1; n >= 0 && left > 0; n--) if (slots[n]?.item === item) left -= pull(slots, n, left)!.count
  return count - left
}
// マスから count 個取り出す。無ければ null
export function pull(slots: Slot[], from: number, count: number): Stack | null {
  const a = slots[from], n = Math.min(count, a?.count ?? 0)
  if (!a || n < 1) return null
  slots[from] = n < a.count ? { ...a, count: a.count - n } : null
  return { ...a, count: n }
}

type Range = [number, number]
const LOW: Range = [0, BELT], HIGH: Range = [BELT, HOLD]
const seek = (slots: Slot[], ranges: Range[], ok: (s: Slot) => boolean) => { for (const [low, high] of ranges) for (let n = low; n < high; n++) if (ok(slots[n]!)) return n; return -1 }

// もう片方の行き先。箱を開けていれば箱と自分、いなければ手元とかばんで、着る物は着る。まず同じ物に足し、無ければ空き。無ければ-1
export function across(slots: Slot[], from: number): number {
  const a = slots[from]
  if (!a) return -1
  const on = wornAt(a.item)
  const ranges: Range[] = from >= ALL ? handy(a.item) ? [LOW, HIGH] : [HIGH, LOW] : slots.length > ALL ? [[ALL, slots.length]] : [...from < HOLD && on >= 0 ? [[on, on + 1] as Range] : [], from < BELT || from >= HOLD ? HIGH : LOW]
  const { stack } = ITEMS[a.item]!, same = seek(slots, ranges, s => s?.item === a.item && s.count < stack)
  return same < 0 ? seek(slots, ranges, s => !s) : same
}
// 半分に分けた行き先。箱の物は箱の空き、ほかはかばん、手元の順。無ければ-1
export function halfTo(slots: Slot[], from: number): number {
  if ((slots[from]?.count ?? 0) < 2) return -1
  return seek(slots, from >= ALL ? [[ALL, slots.length], HIGH, LOW] : [HIGH, LOW], s => !s)
}
