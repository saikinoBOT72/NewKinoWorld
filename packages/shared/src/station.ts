// 自分で置く施設 (作業台、研究台、修理台、解体機、炉、たき火、かまど、管理箱、寝袋、収納箱、ランタン、食卓と長いす、敷物、看板、水のおけ、海水の釜、畑、堆肥箱、魚とりのかご、鍋、冷蔵庫、精製機、発電機、電気の炉、電気の灯り、太陽の発電板、風車、石油のくみ上げ機、電池、スイッチ) と、倒れた人の袋。どのマスに置くか、置けるか、作業台が近いか。サーバーと画面が同じこれを使う。
import info from '#assets/models.json' with { type: 'json' }
import body from '#content/body.json' with { type: 'json' }
import table from '#content/stations.json' with { type: 'json' }
import { crosses, type Box, type Point } from './boxes.ts'
import { baits } from './fish.ts'
import { HIGH, WIDE } from './ink.ts'
import { ALL, ITEMS } from './items.ts'
import { eyeOf } from './loose.ts'
import { backed, mount } from './mount.ts'
import type { Place } from './move.ts'
import { above, hooked } from './opener.ts'
import { FULL as WHOLE, PIECES } from './piece.ts'
import type { Built } from './protocol.ts'
import { BRIGHT } from './day.ts'
import { settle } from './settle.ts'
import { along, wall } from './shot.ts'
import { gap, openable, type Store } from './store.ts'
import { GALE } from './wind.ts'

interface Tough { hp: number; by: string }      // 壊せる物の丈夫さ
export interface Crush { time: number; part: number; back: number; into: number }
export interface Compost extends Tough { takes: string[]; need: number; time: number; gives: string; into: number; most: number }
export interface Trap extends Tough { deep: number[]; time: number; into: number; most: number }
export interface Pot { most: number; deep: number; takes: string[]; time: number; water: number; wood: number; gives: string; count: number }
export interface Power { item: string; time: number; give: number }
export interface Bulb extends Tough { draw: number }
export interface Well extends Tough { gives: string; most: number }
export interface Cell extends Tough { give: number; most: number }
export interface Kind { id: string; of?: string; well?: Well; cell?: Cell; plug?: number[]; bulb?: Bulb; opener?: Bulb; sun?: Tough & { give: number }; wind?: Tough & { give: number; low: number; wide: number }; switch?: Tough & { most?: number; foot?: boolean }; wall?: boolean; power?: Power; pot?: Pot; compost?: Compost; trap?: Trap; bench?: number; study?: boolean; mend?: boolean; crush?: Crush; melt?: number; draw?: number; cook?: { time: number; takes: string[]; count?: number }; light?: number[]; guard?: Tough; chest?: Tough; cold?: number; post?: boolean; lamp?: Tough; home?: Tough; rug?: boolean; sign?: Tough & { face: number[]; grid?: number[] }; tub?: Tough & { hour: number; most: number; sip: number; deep: number; draw?: number; tube?: number }; still?: { hour: number; most: number; deep: number }; plot?: Tough & { most: number; dry: number; deep: number; spots: number[][]; heap: number[] }; bed?: Tough & { wait: number; share: number }; last?: number; model?: string }
export interface Spot { i: number; j: number; turn: number; h?: number; size?: number }      // 角の場所 (25cmおき) と向き。h = 壁に付ける物の高さ (同じ刻み)、size = 選んだ大きさ (sizesOf の番号)
export interface Station extends Store { kind: number; lit: boolean; level: number; brine: number; sprouts: number; rich: number; left: number; at: Spot }      // level = くみ上げ機に物が入っているか、おけか釜か鍋か畑の真水か、堆肥箱の中身の高さか、とれた魚の数、brine = 釜の海水の高さか、かごのえさの数か、鍋の具と煮込みの数 (0〜FULL)。スイッチは、lit = 入れてある、level = 電気が来ている (0か1)。太陽の発電板は、level = 日の強さ (0〜BRIGHT)、風車は、level = 風の強さ (0〜GALE)、電池は、lit = 電気が出入りしている、level = 出してよい (0か1)、sprouts = 残り (%)、brine = 時計の残りの分、sprouts = 畑の株、rich = 肥料の効き目が残る株の数 (plot.ts)、left = HPの残り (0〜255)
type Man = Point & { yaw: number; pitch: number; crouch: boolean }

export const KINDS: Kind[] = table.list
export const FIRST = 256      // 施設の番号の始め。これより小さい番号は、島に始めからある箱
export const isStation = (s: Store | null): s is Station => !!s && s.id >= FIRST
export const kindOf = (s: Station) => KINDS[s.kind]!
export const modelOf = ({ id, model }: Kind) => model ?? id
export const sizesOf = (kind: number) => KINDS.flatMap((k, n) => n === kind || k.of && k.of === KINDS[kind]?.id ? n : [])      // 大きさちがい
export const itemOf = (kind: number) => ITEMS.findIndex(i => i.id === (KINDS[kind]!.of ?? KINDS[kind]!.id))      // 外すと戻る物
export const gridOf = (s: Station) => (kindOf(s).sign?.grid ?? [WIDE, HIGH]) as [number, number]      // 看板の絵の升の数
export const FALLEN = KINDS.findIndex(k => k.last)      // 倒れた人の袋

export const isBed = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).bed
export const isLamp = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).lamp
export const isBulb = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).bulb
export const isOpener = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).opener      // 電気の扉開け
export const isPanel = (s: Store | null): s is Station => isStation(s) && !!(kindOf(s).sun ?? kindOf(s).wind ?? kindOf(s).cell)      // 太陽の発電板と風車と電池
export const isWell = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).well      // 石油のくみ上げ機
export const isCell = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).cell
export const isSwitch = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).switch
export const isTread = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).switch?.foot      // 踏み板
export const isHome = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).home
export const isSign = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).sign
export const isTub = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).tub
export const isPlot = (s: Store | null): s is Station => isStation(s) && !!kindOf(s).plot
export const drawOf = (s: Station) => { const k = kindOf(s); return (k.bulb ?? k.opener ?? k.tub ?? k).draw ?? 0 }      // 使う電気。使わない物は0
export const giveOf = (s: Station) => { const { power, sun, wind } = kindOf(s); return !s.lit ? 0 : sun ? sun.give * s.level / BRIGHT : wind ? wind.give * s.level / GALE : power?.give ?? 0 }      // いま出す電気
export const FULL = 15      // 水の高さの段
export const toughOf = (s: Station) => kindOf(s).guard ?? kindOf(s).bed ?? kindOf(s).chest ?? kindOf(s).lamp ?? kindOf(s).home ?? kindOf(s).sign ?? kindOf(s).tub ?? kindOf(s).plot ?? kindOf(s).compost ?? kindOf(s).trap ?? kindOf(s).bulb ?? kindOf(s).opener ?? kindOf(s).sun ?? kindOf(s).wind ?? kindOf(s).cell ?? kindOf(s).well ?? kindOf(s).switch
// 箱の n 番目のマスに、その物がいくつまで入るか。かごは、えさだけを少し入れられ、魚のマスには入れられない。発電機とくみ上げ機は、始めのマスに燃料だけ
export const mostIn = (s: Store, n: number, item: number) => { const { trap: t, power }: Partial<Kind> = isStation(s) ? kindOf(s) : {}; return power && (n || ITEMS[item]?.id !== power.item) ? 0 : !t ? Infinity : n < t.into && baits(item) ? t.most : 0 }
export const wakeYaw = ({ turn }: Store) => (turn / 2 + 1) * Math.PI      // 寝袋で起きた人の向き。足の方を見る

const HALF = .25, CELL = .5, FAR = 1.7, HUNG = 2.4, SPACE = .1      // 置く刻み、モデルの1マス、目の前から施設の手前の面までの最大と、壁に付ける物の届く長さ、体から離す幅 (m)
const STEEP = .45, SEA = .1, SKIN = .04, FOOT = .1, INSET = .12, STEP = .5, TABLE = 1.2, BUMP = .1      // 下の地面の高低差と高さの下限、触れてもよい幅、床を探す太さ、角より内側を見る幅、自分の足より高い床の上限と、ランタンを置ける机の上限、敷物と踏み板の下の高低差の上限 (m)

export function stationOf({ id, kind, i, j, turn, y, lit, level = 0, brine = 0, sprouts = 0, rich = 0, left = WHOLE }: Omit<Built, 'gone' | 'level' | 'brine' | 'sprouts' | 'rich' | 'left'> & { left?: number; level?: number; brine?: number; sprouts?: number; rich?: number }): Station {
  const { drop: _, ...thing } = settle(modelOf(KINDS[kind]!), i * HALF / CELL, j * HALF / CELL, turn, () => y)
  return { ...thing, id, kind, lit, level, brine, sprouts, rich, left, at: { i, j, turn, ...KINDS[kind]!.wall && { h: Math.round(y / HALF) } }, ...kind === FALLEN && { soft: true, room: ALL }, ...KINDS[kind]!.rug && { soft: true } }      // 敷物は当たりを持たず、上の家具は同じ床に立つ
}

// 倒れた人の足元に置く袋。宙や水の中なら、下に落とす
export function fallen({ x, y, z, yaw }: Point & { yaw: number }, place: Place): Station {
  const { size } = info.models[modelOf(KINDS[FALLEN]!) as 'prop_workbench'], turn = Math.round(yaw / (Math.PI / 2)) & 3, odd = turn % 2
  const s = { id: 0, kind: FALLEN, i: Math.round((x - size[odd ? 2 : 0]! * CELL / 2) / HALF), j: Math.round((z - size[odd ? 0 : 2]! * CELL / 2) / HALF), turn, y: Math.fround(y), lit: false }
  return stationOf({ ...s, y: landing(stationOf(s), place) ?? s.y })
}

// 見ている所の、いちばん近いマス。前をこちらへ向け、spin の数だけ90度回す。壁に付ける物は、壁の向きになる
export function spotFor(kind: number, me: Man, spin: number, place: Place): Spot {
  const { size } = info.models[modelOf(KINDS[kind]!) as 'prop_workbench'], turn = (Math.round(me.yaw / (Math.PI / 2)) + spin & 3), odd = turn % 2 > 0
  const wide = (odd ? size[2]! : size[0]!) * CELL, deep = (odd ? size[0]! : size[2]!) * CELL, sx = -Math.sin(me.yaw), sz = -Math.cos(me.yaw)
  const half = Math.min(wide / 2 / Math.max(.001, Math.abs(sx)), deep / 2 / Math.max(.001, Math.abs(sz))), near = body.radius + SPACE + half, far = FAR + half
  const eye = eyeOf(me), flat = Math.max(.1, Math.cos(me.pitch)), to = { x: eye.x + sx * far, y: eye.y + Math.sin(me.pitch) / flat * far, z: eye.z + sz * far }
  if (KINDS[kind]!.wall) { const b = along(eye, { x: eye.x + sx * flat, y: eye.y + Math.sin(me.pitch), z: eye.z + sz * flat }, HUNG), p = along(eye, b, Math.min(1, wall(eye, b, place))); return (KINDS[kind]!.opener ? above(eye, b, place) : mount(eye, b, place, size[0], size[1])) ?? { i: Math.round(p.x / HALF) - 1, j: Math.round(p.z / HALF) - 1, h: Math.round(p.y / HALF), turn } }
  const hit = along(eye, to, Math.min(1, wall(eye, to, place))), long = Math.max(near, Math.min(far, Math.hypot(hit.x - eye.x, hit.z - eye.z)))
  return { i: Math.round((me.x + sx * long - wide / 2) / HALF), j: Math.round((me.z + sz * long - deep / 2) / HALF), turn }
}

// その場所に立てた形と、置けるか。people = 重なってはいけない人、more = 通信の遅れに備えて広げる分
export function plan(kind: number, spot: Spot, me: Man, people: Point[], place: Place, more = 0): { station: Station; ok: boolean } {
  if (KINDS[kind]!.wall) { const station = stationOf({ id: 0, kind, ...spot, y: (spot.h ?? 0) * HALF, lit: false }); return { station, ok: backed(station, place) && (!KINDS[kind]!.opener || hooked(station, place)) && openable(eyeOf(me), station, place, more) && !place.boxes.meets(shrink(station.outer)) && !people.some(p => crosses(station.outer, p)) } }
  const flat = stationOf({ id: 0, kind, ...spot, y: 0, lit: false }), { low, high } = flat.outer, top = me.y + (KINDS[kind]!.lamp || KINDS[kind]!.bulb ? TABLE : STEP)
  let y = Infinity, peak = -Infinity, soil = true, earth = true      // soil = どこも、地面か土台の上、earth = どこも地面
  for (const x of [low[0] + INSET, (low[0] + high[0]) / 2, high[0] - INSET]) for (const z of [low[2] + INSET, (low[2] + high[2]) / 2, high[2] - INSET]) {
    const h = Math.max(place.height(x, z), place.boxes.floor(x, z, FOOT, top))
    y = Math.min(y, h)
    peak = Math.max(peak, h)
    earth &&= place.height(x, z) >= h
    soil &&= place.height(x, z) >= h || place.boxes.near(x, z, FOOT, h - SKIN, h).some(b => b.of && PIECES[b.of.kind]!.id === 'base')
  }
  const station = stationOf({ id: 0, kind, ...spot, y: Math.fround(y), lit: false })
  const deep = KINDS[kind]!.trap?.deep, wet = deep ? -peak >= deep[0]! && -y <= deep[1]! : y >= SEA
  const ok = peak - y <= (KINDS[kind]!.rug || KINDS[kind]!.switch?.foot ? BUMP : STEEP) && wet && (soil || !KINDS[kind]!.tub?.draw && !KINDS[kind]!.wind) && (earth || !KINDS[kind]!.well) && openable(eyeOf(me), station, place, more)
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
