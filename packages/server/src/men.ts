// 人ひとりの中身。目覚める、保存する、前の続きに戻る。
import body from '#content/body.json' with { type: 'json' }
import { newHands } from '#shared/hands.ts'
import { BAG, BELT, newSlots, type Slot } from '#shared/items.ts'
import { move, newBody, trapped, type Place } from '#shared/move.ts'
import { BUTTON, type Me } from '#shared/protocol.ts'
import { packSlots, takeSlots, type Packed } from './keep.ts'
import { newLife, type Life } from './vital.ts'
import { Works } from './works.ts'

const SPREAD = 2.4, APART = 1.2, ROUND = 64      // 目覚める所は、浜の印のまわりに渦の形で散らす

// id = 入っている間の番号、who = ずっと変わらない番号 (端末の鍵が無い人は負)、down = 倒れてからの刻み、told = かばんの中身を知らせてある
export type Man = Me & Life & { id: number; who: number; down: number; aim: boolean; bag: Slot[]; told: boolean; works: Works }

// 島の真ん中を向いて目覚める。死んだときの袋ができるまでは、物を持ったまま
export function wake(id: number, spawn: [number, number], place: Place, slots = newSlots()): Omit<Man, 'works' | 'who'> {
  const n = id % ROUND, far = Math.sqrt(n) * APART
  const x = spawn[0] + Math.cos(n * SPREAD) * far, z = spawn[1] + Math.sin(n * SPREAD) * far
  return { id, ...newBody(x, z, place), yaw: Math.atan2(x, z), ...newLife(), hands: newHands(slots.slice(0, BELT)), bag: slots.slice(BELT), told: false, down: 0, aim: false }
}

// 前にいた所に戻る。いない間に物が置かれたり木が戻ったりして、出られなければ、その上に乗せる
export function rejoin(man: Man, id: number, place: Place) {
  const { slot, belt } = man.hands
  Object.assign(man, { id, vx: 0, vy: 0, vz: 0, aim: false, told: false, hands: { ...newHands(belt), slot } })
  man.works.told = false
  move(man, { right: 0, ahead: 0, yaw: man.yaw, pitch: man.pitch, buttons: man.crouch ? BUTTON.crouch : 0 }, place)
  for (let found = trapped(man, place); found.length; found = trapped(man, place)) man.y = Math.fround(Math.max(...found.map(b => b.high[1])))
}

const NUMBERS = ['x', 'y', 'z', 'yaw', 'pitch', 'hp', 'food', 'water', 'bleed', 'ache', 'leak', 'down'] as const
type Numbers = Record<typeof NUMBERS[number], number>
export interface KeptMan extends Numbers { crouch: boolean; ground: boolean; slot: number; belt: Packed[]; bag: Packed[]; works: ReturnType<Works['save']> }

export const packMan = (man: Man): KeptMan => ({
  ...Object.fromEntries(NUMBERS.map(k => [k, man[k]])) as Numbers, crouch: man.crouch, ground: man.ground,
  slot: man.hands.slot, belt: packSlots(man.hands.belt), bag: packSlots(man.bag), works: man.works.save(),
})
export function takeMan({ slot, belt, bag, works, ...rest }: KeptMan): Omit<Man, 'who'> {
  const line = new Works()
  line.load(works)
  return { ...rest, hp: Math.min(body.health, rest.hp), id: 0, vx: 0, vy: 0, vz: 0, aim: false, told: false, hands: { ...newHands(takeSlots(belt, BELT)), slot }, bag: takeSlots(bag, BAG), works: line }
}
