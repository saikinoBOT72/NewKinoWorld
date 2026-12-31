// 食べ物の傷みの試験。もつ時間で腐った食べ物に変わり、混ぜると古さがならされ、冷蔵庫では10倍もつ。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pour } from '#server/burn.ts'
import { Floor } from '#server/floor.ts'
import { rot } from '#server/rot.ts'
import { spoil } from '#server/spoil.ts'
import { ALL, ITEMS, STATION_OF, make, put, shift, type Slot } from '#shared/items.ts'
import { linkPair } from '#shared/link.ts'
import { TICK } from '#shared/protocol.ts'
import { FIRST, KINDS, spotFor } from '#shared/station.ts'
import { LASTS, OLD, leftOf } from '#shared/wear.ts'
import { Session } from '../../client/src/session.ts'
import { man, start, yard } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), old = (id: string, count: number, used: number): Slot => ({ ...make(id, count), used }), LAST = LASTS[no('fish_aji')]!

test('生魚は2時間で、マスの全部が腐った食べ物に変わる。缶詰、種、ほかの物は変わらない', () => {
  const slots: Slot[] = [make('fish_aji', 3), make('food_can'), make('seeds_corn'), make('tool_stone_axe'), null], rest = structuredClone(slots.slice(1))
  assert.equal(LAST * OLD, 7200)
  for (let n = 0; n < LAST - 1; n++) assert.ok(spoil(slots))
  assert.ok(slots[0]!.item === no('fish_aji') && leftOf(slots[0]!) > 0)
  spoil(slots)
  assert.deepEqual(slots, [make('rotten', 3), ...rest])
  assert.ok(!spoil(slots), 'もう変わらない')
  for (const i of ITEMS) if (i.keep) assert.ok(i.use?.food && i.keep * 3600 / OLD < 65536 && i.stack <= ITEMS[no('rotten')]!.stack, i.id)
})
test('足すと、古さは数でならされる。分けても、入れ直しても、新しくならない', () => {
  const s: Slot[] = [...[old('corn', 3, 100), old('corn', 1, 20), old('corn', 5, 90)], ...Array<Slot>(ALL - 3).fill(null)]
  shift(s, 1, 0, 1); assert.deepEqual(s[0], old('corn', 4, 80))
  shift(s, 0, 9, 2); assert.deepEqual([s[0], s[9]], [old('corn', 2, 80), old('corn', 2, 80)])
  put(s, make('corn', 2)!); assert.deepEqual(s[0], old('corn', 4, 40))
  const box: Slot[] = [old('corn_baked', 1, 50), null]
  pour(box, 'corn_baked'); assert.deepEqual(box[0], old('corn_baked', 2, 25), '焼けた物を足す')
})
test('落ちている物も古くなり、腐ると替わる。まとまると、ならされる', () => {
  const floor = new Floor(yard().place), me = { ...man(0, 1, 0), ground: true }
  floor.drop(me, old('fish_aji', 1, LAST - 2)!, 1); floor.drop(me, old('fish_aji', 1, LAST - 4)!, 1)
  assert.deepEqual(floor.all.map(l => [l.count, l.used]), [[2, LAST - 3]])
  for (let n = 1; n <= 3; n++) floor.step(n * OLD * TICK)
  assert.deepEqual(floor.all.map(l => [l.item, l.count, l.used]), [[no('rotten'), 2, undefined]])
})
test('腐った食べ物は、堆肥箱で先に使われる', () => {
  const slots: Slot[] = [make('berries', 5), make('rotten', 5), ...Array<Slot>(6).fill(null)], { time } = KINDS[STATION_OF[no('prop_compost_bin')]!]!.compost!
  for (let n = 0, age = 0; n < time; n++) age = rot(age, slots, KINDS[STATION_OF[no('prop_compost_bin')]!]!.compost!).age
  assert.deepEqual([slots[0], slots[1], slots[6]], [make('berries', 5), null, make('fertilizer')])
})
test('冷蔵庫では10倍もつ。手の物は画面にも伝わり、保存に残る', () => {
  const { world, all, wait } = start(1, 0, ['prop_fridge', 'fish_aji', 'fish_aji']), s = all[0]!, me = world.people[0]!, KIND = STATION_OF[no('prop_fridge')]!
  s.build(0, spotFor(KIND, s.me!, 0, yard().place)); wait()
  s.open(FIRST); wait()
  s.move(1, ALL, 1); wait(TICK * 101)
  const used = me.hands.belt[2]!.used!
  assert.ok(used >= 10 && used <= 11 && world.stores[0]!.slots[0]!.used! <= 2 && world.stores[0]!.slots[0]!.used! >= 1)
  assert.deepEqual([s.slots[2], s.store[0]], [me.hands.belt[2], world.stores[0]!.slots[0]])
  me.hands.belt[2]!.used = LAST - 1; wait(TICK * (OLD + 1))
  assert.deepEqual(s.slots[2], make('rotten'))
  const kept = JSON.parse(world.save().get('stores')!)[0].slots[0]
  assert.ok(kept[0] === 'fish_aji' && kept[3] >= 1)
})
test('出ている間も進み、戻ると古くなっている', () => {
  const { clock, world } = start(0), [a, b] = linkPair(clock), KEY = 'a1'.repeat(16)
  world.join(b); new Session(a, clock, yard().place, KEY); clock.advance(200)
  const me = world.people[0]!
  me.bag[0] = make('potato')
  a.close(); clock.advance(200)
  assert.equal(world.people.length, 0)
  clock.advance(OLD * 5000)
  assert.equal(me.bag[0]!.used, 5)
})
