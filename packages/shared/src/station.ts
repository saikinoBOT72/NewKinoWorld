// 自分で置く施設 (作業台、研究台、修理台、解体機、炉、たき火、かまど、管理箱、寝袋、収納箱、ランタン、食卓と長いす、敷物、看板、水のおけ、海水の釜、畑、堆肥箱、魚とりのかご、鍋、冷蔵庫、精製機、発電機) と、倒れた人の袋。どのマスに置くか、置けるか、作業台が近いか。サーバーと画面が同じこれを使う。
import info from '#assets/models.json' with { type: 'json' }
import body from '#content/body.json' with { type: 'json' }
import table from '#content/stations.json' with { type: 'json' }
import { crosses, type Box, type Point } from './boxes.ts'
import { baits } from './fish.ts'
import { ALL, ITEMS } from './items.ts'
import { eyeOf } from './loose.ts'
import type { Place } from './move.ts'
import type { Built } from './protocol.ts'
import { settle } from './settle.ts'
import { along, wall } from './shot.ts'
import { gap, openable, type Store } from './store.ts'

interface Tough { hp: number; by: string }      // 壊せる物の丈夫さ
export interface Crush { time: number; part: number; back: number; into: number }
export interface Compost extends Tough { takes: string[]; need: number; time: number; gives: string; into: number; most: number }
export interface Trap extends Tough { deep: number[]; time: number; into: number; most: number }
export interface Pot { most: number; deep: number; takes: string[]; time: number; water: number; wood: number; gives: string; count: number }
export interface Power { item: string; time: number; give: number }
export interface Kind { id: string; power?: Power; pot?: Pot; compost?: Compost; trap?: Trap; bench?: number; study?: boolean; mend?: boolean; crush?: Crush; melt?: number; cook?: { time: number; takes: string[]; count?: number }; light?: number[]; guard?: Tough; chest?: Tough; cold?: number; post?: boolean; lamp?: Tough; home?: Tough; rug?: boolean; sign?: Tough & { face: number[] }; tub?: Tough & { hour: number; most: number; sip: number; deep: number }; still?: { hour: number; most: number; deep: number }; plot?: Tough & { most: number; dry: number; deep: number; spots: number[][]; heap: number[] }; bed?: Tough & { wait: number; share: number }; last?: number; model?: string }
export interface Spot { i: number; j: number; turn: number }      // 角の場所 (25cmおき) と向き
export interface Station extends Store { kind: number; lit: boolean; level: number; brine: number; sprouts: number; rich: number; at: Spot }      // level = おけか釜か鍋か畑の真水か、堆肥箱の中身の高さか、とれた魚の数、brine = 釜の海水の高さか、かごのえさの数か、鍋の具と煮込みの数 (0〜FULL)、sprouts = 畑の株、rich = 肥料の効き目が残る株の数 (plot.ts)
type Man = Point & { yaw: number; pitch: number; crouch: boolean }

export const KINDS: Kind[] = table.list
export const FIRST = 256      // 施設の番号の始め。これより小さい番号は、島に始めからある箱
export const isStation = (s: Store | null): s is Station => !!s && s.id >= FIRST
export const kindOf = (s: Station) => KINDS[s.kind]!
export const modelOf = ({ id, model }: Kind) => model ?? id
export const FALLEN = KINDS.findIndex(k => k.last)      // 倒れた人の袋

export const isBed = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).bed
export const isLamp = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).lamp
export const isHome = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).home
export const isSign = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).sign
export const isTub = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).tub
export const isPlot = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).plot
export const FULL = 15      // 水の高さの段
export const toughOf = (s: Station) => kindOf(s).guard ?? kindOf(s).bed ?? kindOf(s).chest ?? kindOf(s).lamp ?? kindOf(s).home ?? kindOf(s).sign ?? kindOf(s).tub ?? kindOf(s).plot ?? kindOf(s).compost ?? kindOf(s).trap
// 箱の n 番目のマスに、その物がいくつまで入るか。かごは、えさだけを少し入れられ、魚のマスには入れられない。発電機は燃料だけ
export const mostIn = (s: Store, n: number, item: number) => { const { trap: t, power }: Partial<Kind> = isStation(s) ? kindOf(s) : {}; return power && ITEMS[item]?.id !== power.item ? 0 : !t ? Infinity : n < t.into && baits(item) ? t.most : 0 }
export const wakeYaw = ({ turn }: Store) => (turn / 2 + 1) * Math.PI      // 寝袋で起きた人の向き。足の方を見る

const HALF = .25, CELL = .5, FAR = 1.7, SPACE = .1      // 置く刻み、モデルの1マス、目の前から施設の手前の面までの最大、体から離す幅 (m)
const STEEP = .45, SEA = .1, SKIN = .04, FOOT = .1, INSET = .12, STEP = .5, TABLE = 1.2, BUMP = .1      // 下の地面の高低差と高さの下限、触れてもよい幅、床を探す太さ、角より内側を見る幅、自分の足より高い床の上限と、ランタンを置ける机の上限、敷物の下の高低差の上限 (m)

export function stationOf({ id, kind, i, j, turn, y, lit, level = 0, brine = 0, sprouts = 0, rich = 0 }: Omit<Built, 'gone' | 'level' | 'brine' | 'sprouts' | 'rich'> & { level?: number; brine?: number; sprouts?: number; rich?: number }): Station {
  const { drop: _, ...thing } = settle(modelOf(KINDS[kind]!), i * HALF / CELL, j * HALF / CELL, turn, () => y)
  return { ...thing, id, kind, lit, level, brine, sprouts, rich, at: { i, j, turn }, ...kind === FALLEN && { soft: true, room: ALL }, ...KINDS[kind]!.rug && { soft: true } }      // 敷物は当たりを持たず、上の家具は同じ床に立つ
}

// 倒れた人の足元に置く袋。宙や水の中なら、下に落とす
export function fallen({ x, y, z, yaw }: Point & { yaw: number }, place: Place): Station {
  const { size } = info.models[modelOf(KINDS[FALLEN]!) as 'prop_workbench'], turn = Math.round(yaw / (Math.PI / 2)) & 3, odd = turn % 2
  const s = { id: 0, kind: FALLEN, i: Math.round((x - size[odd ? 2 : 0]! * CELL / 2) / HALF), j: Math.round((z - size[odd ? 0 : 2]! * CELL / 2) / HALF), turn, y: Math.fround(y), lit: false }
  return stationOf({ ...s, y: landing(stationOf(s), place) ?? s.y })
}

// 見ている所の、いちばん近いマス。前をこちらへ向け、spin の数だけ90度回す
export function spotFor(kind: number, me: Man, spin: number, place: Place): Spot {
  const { size } = info.models[modelOf(KINDS[kind]!) as 'prop_workbench'], turn = (Math.round(me.yaw / (Math.PI / 2)) + spin & 3), odd = turn % 2 > 0
  const wide = (odd ? size[2]! : size[0]!) * CELL, deep = (odd ? size[0]! : size[2]!) * CELL, sx = -Math.sin(me.yaw), sz = -Math.cos(me.yaw)
  const half = Math.min(wide / 2 / Math.max(.001, Math.abs(sx)), deep / 2 / Math.max(.001, Math.abs(sz))), near = body.radius + SPACE + half, far = FAR + half
  const eye = eyeOf(me), flat = Math.max(.1, Math.cos(me.pitch)), to = { x: eye.x + sx * far, y: eye.y + Math.sin(me.pitch) / flat * far, z: eye.z + sz * far }
  const hit = along(eye, to, Math.min(1, wall(eye, to, place))), long = Math.max(near, Math.min(far, Math.hypot(hit.x - eye.x, hit.z - eye.z)))
  return { i: Math.round((me.x + sx * long - wide / 2) / HALF), j: Math.round((me.z + sz * long - deep / 2) / HALF), turn }
}

// その場所に立てた形と、置けるか。people = 重なってはいけない人、more = 通信の遅れに備えて広げる分
export function plan(kind: number, spot: Spot, me: Man, people: Point[], place: Place, more = 0): { station: Station; ok: boolean } {
  const flat = stationOf({ id: 0, kind, ...spot, y: 0, lit: false }), { low, high } = flat.outer, top = me.y + (KINDS[kind]!.lamp ? TABLE : STEP)
  let y = Infinity, peak = -Infinity
  for (const x of [low[0] + INSET, (low[0] + high[0]) / 2, high[0] - INSET]) for (const z of [low[2] + INSET, (low[2] + high[2]) / 2, high[2] - INSET]) {
    const h = Math.max(place.height(x, z), place.boxes.floor(x, z, FOOT, top))
    y = Math.min(y, h)
    peak = Math.max(peak, h)
  }
  const station = stationOf({ id: 0, kind, ...spot, y: Math.fround(y), lit: false })
  const deep = KINDS[kind]!.trap?.deep, wet = deep ? -peak >= deep[0]! && -y <= deep[1]! : y >= SEA
  const ok = peak - y <= (KINDS[kind]!.rug ? BUMP : STEEP) && wet && openable(eyeOf(me), station, place, more)
    && !place.boxes.meets(shrink(station.outer, peak - y)) && !people.some(p => crosses(station.outer, p))
  return { station, ok }
}
export const shrink = ({ low, high }: Box, drop = 0): Box => ({ low: [low[0] + SKIN, low[1] + drop + SKIN, low[2] + SKIN], high: [high[0] - SKIN, high[1] - SKIN, high[2] - SKIN] })

// 下の床が無くなっていれば、落ちた先の高さ。乗ったままなら null。自分の箱は、先に外しておく
export function landing({ outer: { low, high }, y }: Station, place: Place): number | null {
  const all = [low[0] + INSET, (low[0] + high[0]) / 2, high[0] - INSET].flatMap(x => [low[2] + INSET, (low[2] + high[2]) / 2, high[2] - INSET].map(z => Math.max(place.height(x, z), place.boxes.floor(x, z, FOOT, y))))
  const top = Math.max(...all), least = Math.min(...all)
  return top >= y - SKIN ? null : Math.fround(top - least > STEEP ? top : least)
}

// 近くの作業台の、いちばん高い段階。無ければ0
export function benchBy(me: Point & { crouch: boolean }, all: Iterable<Store>, more = 0) {
  let best = 0
  for (const s of all) if (isStation(s) && (kindOf(s).bench ?? 0) > best && gap(eyeOf(me), s) <= table.near + more) best = kindOf(s).bench!
  return best
}
// 研究台か修理台が近いか
export const deskBy = (what: 'study' | 'mend', me: Point & { crouch: boolean }, all: Iterable<Store>, more = 0) => [...all].some(s => isStation(s) && kindOf(s)[what] && gap(eyeOf(me), s) <= table.near + more)
