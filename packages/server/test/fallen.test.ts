// 倒れた人の袋の試験。持ち物が全部残り、誰でも取れ、空になるか時間がたつと消える。物は増えも減りもしない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import table from '#content/stations.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { ALL, BELT, ITEMS, make, type Slot } from '#shared/items.ts'
import { eyeOf } from '#shared/loose.ts'
import { RECIPES } from '#shared/craft.ts'
import { TICK } from '#shared/protocol.ts'
import { FALLEN } from '#shared/station.ts'
import { faced, type Store } from '#shared/store.ts'
import { World } from '#server/world.ts'
import { start } from './yard.ts'

const LAST = table.list[FALLEN]!.last!, no = (id: string) => ITEMS.findIndex(i => i.id === id)
const names = (slots: Slot[]) => slots.flatMap(s => s ? `${ITEMS[s.item]!.id} ${s.count}` : []).sort()
const bags = (world: World) => world.builds.filter(b => b.kind === FALLEN)
const facing = (s: { x: number; y: number; z: number }) => ({ x: s.x, y: s.y, z: s.z + 1.5 })

test('倒れると、持ち物と作りかけの材料が袋に残り、始めの物で目覚める。ほかの人が取れて、空になると消える', () => {
  const { world, all: [a, b], wait } = start(2, 300, ['tool_rock']), [dead, foe] = world.people as [typeof world.people[0], typeof world.people[0]]
  a!.craft(RECIPES.findIndex(r => r.item === no('tool_framing_hammer')), 2); wait(5)
  assert.deepEqual(names(dead.bag), ['wood 100'])
  dead.hp = 0; wait(5)
  assert.deepEqual([names(a!.slots), a!.works, bags(world).length], [[], [], 1])
  const s = world.stores[0]!, eye = () => eyeOf(b!.me!)
  assert.deepEqual([names(s.slots), s.slots.length, s.slots[0]?.item], [['tool_rock 1', 'wood 300'], ALL, no('tool_rock')], '手元は同じマス')
  assert.ok(Math.hypot(s.at.x - dead.x, s.at.z - dead.z) < .2)
  Object.assign(foe, facing(s.at)); foe.hands.belt = foe.hands.belt.map(() => null); wait()
  const { y, z } = s.at, stores: Store[] = [s.at], place = { height: () => 1, boxes: new Boxes() }
  assert.equal(faced(eye(), { yaw: 0, pitch: Math.atan2(y + .3 - eye().y, eye().z - z) }, stores, place)?.id, s.at.id)
  b!.raze(s.at.id); wait()
  assert.equal(bags(world).length, 1, '片付けられない')
  b!.open(s.at.id); wait()
  assert.equal(b!.store.length, ALL)
  for (let n = 0; n < ALL; n++) if (b!.store[n]) b!.move(ALL + n, n + 1, b!.store[n]!.count)
  wait(60)
  assert.deepEqual([names(b!.slots), b!.store.length, bags(world).length, world.stores.length], [['tool_rock 1', 'wood 300'], 0, 0, 0])
  a!.wake(0); wait(TICK * 3)
  assert.deepEqual([dead.hp, names(a!.slots).includes('gun_semi_rifle 1')], [100, true])
})

test('通り抜けられ、続きにも残り、時間がたつと消える。宙で倒れたら、下に落ちる。空手なら出ない', () => {
  const { world, all: [a], wait } = start(1, 50), [man] = world.people as [typeof world.people[0]]
  man.y = 4; man.hp = 0; wait(2)
  assert.deepEqual([bags(world).length, world.builds[0]!.y], [1, 1])
  a!.wake(0); wait(TICK * 4)
  const s = world.stores[0]!
  Object.assign(man, facing(s.at), { z: s.at.z }); wait()
  assert.deepEqual([man.y, man.x, a!.me!.y], [1, s.at.x, 1], '袋の中に立てる')
  const boxes = new Boxes(), next = new World({ height: () => 1, boxes }, [0, 0])
  next.load(world.save())
  assert.deepEqual([names(next.stores[0]!.slots), bags(next).length, next.stores[0]!.slots.length], [['wood 50'], 1, ALL])
  assert.equal(boxes.near(s.at.x, s.at.z, 1, 0, 9).length, 0)
  for (let n = TICK * (LAST - 10); n > 0; n--) next.step()
  assert.equal(bags(next).length, 1)
  for (let n = TICK * 10; n > 0; n--) next.step()
  assert.deepEqual([bags(next).length, next.stores.length, next.loose.length], [0, 0, 0])
  man.hands.belt = Array(BELT).fill(null); man.bag.fill(null); man.hp = 0; wait(5)
  assert.equal(bags(world).length, 1)
})

test('かばんがいっぱいで材料を返せない分は、足元に落ちる', () => {
  const { world, all: [a], wait } = start(1, 200), [man] = world.people as [typeof world.people[0]]
  a!.craft(RECIPES.findIndex(r => r.item === no('tool_framing_hammer')), 2); wait(5)
  man.hands.belt = man.hands.belt.map(() => make('tool_rock')); man.bag = man.bag.map(() => make('tool_rock'))
  man.hp = 0; wait(5)
  assert.deepEqual([world.stores[0]!.slots.filter(s => s).length, names(world.loose)], [ALL, ['wood 200']])
})
