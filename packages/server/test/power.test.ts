// 発電機の試験。燃料1つで1分動く。止めると使いかけは残り、燃料だけが入る。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newFire } from '#server/burn.ts'
import { power } from '#server/power.ts'
import { ALL, ITEMS, STATION_OF, make, type Slot } from '#shared/items.ts'
import { TICK } from '#shared/protocol.ts'
import { FIRST, KINDS, spotFor } from '#shared/station.ts'
import { start, yard } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), KIND = STATION_OF[no('prop_fuel_generator')]!, SET = KINDS[KIND]!.power!

test('燃料1つで1分動き、切れると止まる。燃料でない物では動かない', () => {
  const slots: Slot[] = [make('fuel', 2)], f = newFire()
  let n = 0
  while (n < 1e5 && power(f, slots, SET).lit) n++
  assert.deepEqual([n, slots[0]], [120 * TICK, null])
  assert.equal(power(newFire(), [make('wood', 9)], SET).lit, false)
})
test('置いて燃料を入れると動き、使うたびに止まるか動く。使いかけは保存に残り、燃料でない物は入らない', () => {
  const { world, all, wait } = start(1, 0, ['prop_fuel_generator', 'fuel', 'wood']), s = all[0]!, belt = world.people[0]!.hands.belt, left = () => JSON.parse(world.save().get('builds')!)[0].fire.left
  belt[1]!.count = 3
  s.build(0, spotFor(KIND, s.me!, 0, yard().place)); wait()
  s.open(FIRST); wait()
  s.light(FIRST); wait()
  assert.equal(world.builds[0]!.lit, false, '空')
  s.move(2, ALL, 1); wait()
  assert.deepEqual([s.store, belt[2]!.item], [[null], no('wood')])
  s.move(1, ALL, 3); wait(); s.light(FIRST); wait(TICK)
  assert.deepEqual([world.builds[0]!.lit, s.store[0]?.count], [true, 2])
  s.light(FIRST); wait()
  const was = left()
  wait(TICK)
  assert.ok(!world.builds[0]!.lit && was > 0 && was < SET.time * TICK && left() === was)
  s.light(FIRST); wait(SET.time * TICK * 3)
  assert.deepEqual([world.builds[0]!.lit, s.store], [false, [null]])
})
