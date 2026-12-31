// 人ひとりの中身。目覚める、保存する、前の続きに戻る。
import body from '#content/body.json' with { type: 'json' }
import { heldOf, newHands, swap, ticks, toolOf } from '#shared/hands.ts'
import { lampOf, litOf } from '#shared/lamp.ts'
import { BAG, BELT, newSlots, type Slot } from '#shared/items.ts'
import { move, newBody, trapped, type Place } from '#shared/move.ts'
import { newGait } from '#shared/gait.ts'
import { seen, type Outfit } from '#shared/outfit.ts'
import { BUTTON, TICK, type Gait, type Me, type Person } from '#shared/protocol.ts'
import { useOf, useTime } from '#shared/use.ts'
import { KINDS, kindOf, wakeYaw, type Station } from '#shared/station.ts'
import { packSlots, takeSlots, type Packed } from './keep.ts'
import { spoil } from './spoil.ts'
import { newLife, type Life } from './vital.ts'
import { Works } from './works.ts'

const SPREAD = 2.4, APART = 1.2, ROUND = 64      // 目覚める所は、浜の印のまわりに渦の形で散らす

// id = 入っている間の番号、who = ずっと変わらない番号 (端末の鍵が無い人は負)、down = 倒れてからの刻み、naps = 寝袋で起きた跡、told = かばんの中身を知らせてある、look = 始めに選んだ格好
export type Man = Me & Life & { id: number; who: number; down: number; aim: boolean; gait: Gait; bag: Slot[]; told: boolean; works: Works; naps: Nap[]; look: Outfit }
export interface Nap { x: number; z: number; ends: number }      // 寝袋か寝台で起きた所と、近くの寝袋でまた起きられる刻み

// ほかの人から見た姿。弾の当たりも、これで調べる
export function guise({ id, x, y, z, yaw, pitch, crouch, ground, hands, aim, gait, look, bag }: Man): Person {
  const tool = toolOf(hands), use = useOf(hands), swing = tool || use ? Math.min(1, hands.draw / (tool ? ticks(tool.wait) : useTime(use!))) : 0
  return { id, x, y, z, yaw, pitch, crouch, ground, weapon: heldOf(hands), aim: lampOf(hands) ? litOf(hands) : tool || use ? swing > 0 : aim, ...gait, swing, ...seen(look, bag) }
}

// 持っている食べ物が、1つ古くなる。手の物が腐ったら、持ちかえと同じ
export function age(man: Man) {
  const { hands } = man, held = () => hands.belt[hands.slot - 1]?.item, was = held(), any = [hands.belt, man.bag].map(spoil)
  if (any.includes(true)) man.told = false
  if (held() !== was) swap(hands)
}

// 島の真ん中を向いて、始めの物を持って目覚める
export function wake(id: number, spawn: [number, number], place: Place): Omit<Man, 'works' | 'who' | 'naps' | 'look'> {
  const slots = newSlots(), n = id % ROUND, far = Math.sqrt(n) * APART
  const x = spawn[0] + Math.cos(n * SPREAD) * far, z = spawn[1] + Math.sin(n * SPREAD) * far
  return { id, ...newBody(x, z, place), yaw: Math.atan2(x, z), ...newLife(), hands: newHands(slots.slice(0, BELT)), bag: slots.slice(BELT), told: false, down: 0, aim: false, gait: newGait() }
}

// 寝袋か寝台で起きる。上に物が置かれていれば、その上に出る。跡は、いちばん長く待つ物が使えるまで残す
const LONG = Math.max(...KINDS.map(k => k.bed?.wait ?? 0))
export function rise(man: Man, bed: Station, tick: number, place: Place) {
  Object.assign(man, { x: Math.fround(bed.x), y: Math.fround(place.boxes.floor(bed.x, bed.z, body.foot, bed.outer.high[1])), z: Math.fround(bed.z), yaw: wakeYaw(bed) })
  climb(man, place)
  man.naps = [...man.naps.filter(n => n.ends > tick), { x: bed.x, z: bed.z, ends: tick + LONG * TICK }]
}
// そこで起きられるまでの刻み。寝台は早い。近くで起きたばかりなら、置き直しても待つ
export const restOf = ({ naps }: Man, bed: Station, tick: number) => {
  const { wait, share } = kindOf(bed).bed!
  return Math.max(0, ...naps.filter(n => Math.hypot(n.x - bed.x, n.z - bed.z) <= share).map(n => n.ends - (LONG - wait) * TICK - tick))
}

// 前にいた所に戻る。いない間に物が置かれたり木が戻ったりして、出られなければ、その上に乗せる
export function rejoin(man: Man, id: number, place: Place) {
  const { slot, belt } = man.hands
  Object.assign(man, { id, vx: 0, vy: 0, vz: 0, aim: false, told: false, hands: { ...newHands(belt), slot } })
  man.works.told = false
  move(man, { right: 0, ahead: 0, yaw: man.yaw, pitch: man.pitch, buttons: man.crouch ? BUTTON.crouch : 0 }, place)
  climb(man, place)
}
// 体が箱に入りこんでいれば、その上に乗せる
function climb(man: Man, place: Place) {
  for (let found = trapped(man, place); found.length; found = trapped(man, place)) man.y = Math.fround(Math.max(...found.map(b => b.high[1])))
}

const NUMBERS = ['x', 'y', 'z', 'yaw', 'pitch', 'hp', 'food', 'water', 'bleed', 'ache', 'leak', 'down'] as const
type Numbers = Record<typeof NUMBERS[number], number>
export interface KeptMan extends Numbers { crouch: boolean; ground: boolean; slot: number; belt: Packed[]; bag: Packed[]; works: ReturnType<Works['save']>; naps?: Nap[] }

export const packMan = (man: Man): KeptMan => ({
  ...Object.fromEntries(NUMBERS.map(k => [k, man[k]])) as Numbers, crouch: man.crouch, ground: man.ground,
  slot: man.hands.slot, belt: packSlots(man.hands.belt), bag: packSlots(man.bag), works: man.works.save(), naps: man.naps,
})
export function takeMan({ slot, belt, bag, works, naps = [], ...rest }: KeptMan): Omit<Man, 'who'> {
  const line = new Works()
  line.load(works)
  return { ...rest, hp: Math.min(body.health, rest.hp), id: 0, vx: 0, vy: 0, vz: 0, aim: false, gait: newGait(), told: false, hands: { ...newHands(takeSlots(belt, BELT)), slot }, bag: takeSlots(bag, BAG), works: line, naps, look: { hat: 0, wear: 0 } }
}
