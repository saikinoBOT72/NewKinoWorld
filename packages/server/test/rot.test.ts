// 堆肥箱の試験。きのこ、実、作物の5つが、10分で肥料1つになる。つまると待ち、足りなければ始まらない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bulk, rot } from '#server/rot.ts'
import { ALL, ITEMS, STATION_OF, have, make, type Slot } from '#shared/items.ts'
import { TICK } from '#shared/protocol.ts'
import { FIRST, KINDS, spotFor } from '#shared/station.ts'
import { roomOf } from '#shared/store.ts'
import { fold, start, yard } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), KIND = STATION_OF[no('prop_compost_bin')]!, SET = KINDS[KIND]!.compost!, ROOM = roomOf('prop_compost_bin')
const box = (...all: Slot[]) => Array.from({ length: ROOM }, (_, n) => all[n] ?? null)
function run(slots: Slot[], sec: number, age = 0) { for (let n = 0; n < sec; n++) age = rot(age, slots, SET).age; return age }

test('どの組み合わせの5つでも、10分で肥料1つになる。ほかの物は残る', () => {
  assert.ok(SET.takes.every(id => no(id) >= 0) && no(SET.gives) >= 0 && SET.into < ROOM)
  const slots = box(make('mushroom', 2), make('berries', 2), make('pumpkin', 3), make('wood', 9)), was = structuredClone(slots)
  assert.equal(bulk(slots, SET), 7)
  assert.equal(run(slots, 599), 599)
  assert.deepEqual(slots, was)
  run(slots, 1, 599)
  assert.deepEqual([slots[SET.into], have(slots, no('wood')), bulk(slots, SET)], [make('fertilizer'), 9, 7])
  assert.equal(run(slots, 9), 0, '2つでは足りない')
})
test('出る所がいっぱいなら、何も減らさずに待ち、空けるとすぐ出る', () => {
  const slots = box(make('potato', 10))
  for (let n = SET.into; n < ROOM; n++) slots[n] = make('stone')
  const age = run(slots, 700)
  assert.deepEqual([age, slots[0]!.count], [SET.time, 10])
  slots[ROOM - 1] = null
  run(slots, 1, age)
  assert.deepEqual([slots[0]!.count, slots[ROOM - 1]], [5, make('fertilizer')])
})
test('置いて入れると、中身の山が高くなり、火を付けなくても進む。途中は保存に残り、中身があると外せない', () => {
  const { world, all, wait } = start(1, 0, ['prop_compost_bin', 'mushroom']), s = all[0]!, kept = () => JSON.parse(world.save().get('builds')!)[0]
  world.people[0]!.hands.belt[1]!.count = 20
  s.build(0, spotFor(KIND, s.me!, 0, yard().place)); wait()
  s.open(FIRST); wait()
  assert.deepEqual([s.store.length, world.builds[0]!.level], [ROOM, 0])
  s.move(1, ALL, 20); wait(TICK * 3)
  assert.equal(world.builds[0]!.level, 5)
  assert.ok(kept().fire.melt >= 2 && !kept().wet)
  fold(world, s, FIRST, wait)
  assert.equal(world.builds.length, 1)
  world.load(new Map(world.save()).set('builds', JSON.stringify([{ ...kept(), fire: { left: 0, ash: 0, melt: 599 } }]))); wait(TICK * 2)
  s.open(FIRST); wait()
  assert.deepEqual([have(s.store, no('fertilizer')), have(s.store, no('mushroom')), world.builds[0]!.level], [1, 15, 5])
})
