// 魚とりのかごの試験。浅い海にだけ置ける。えさは5つまでで、10分に1匹とれて、えさが1つ減る。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inside, soak } from '#server/trap.ts'
import { ALL, ITEMS, STATION_OF, have, make, type Slot } from '#shared/items.ts'
import { TICK } from '#shared/protocol.ts'
import { FIRST, KINDS, plan, spotFor } from '#shared/station.ts'
import { roomOf } from '#shared/store.ts'
import { start, yard } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), KIND = STATION_OF[no('prop_fish_trap')]!, SET = KINDS[KIND]!.trap!, ROOM = roomOf('prop_fish_trap')
const box = (...all: Slot[]) => Array.from({ length: ROOM }, (_, n) => all[n] ?? null)
const run = (slots: Slot[], sec: number, age = 0, luck = 0) => { for (let n = 0; n < sec; n++) age = soak(age, slots, SET, () => luck).age; return age }

test('10分に1匹で、えさが1つ減る。えさが切れると止まり、魚の入る所が無ければ、えさは残る', () => {
  const slots = box(make('mushroom', 2))
  assert.equal(run(slots, 599), 599)
  assert.deepEqual(inside(slots, SET), { bait: 2, fish: 0 })
  run(slots, 1, 599)
  assert.deepEqual([slots[0]!.count, slots[SET.into]], [1, make('fish_aji')])
  assert.equal(run(slots, 700, 0, .99), 0)
  assert.deepEqual([slots[0], slots[SET.into + 1], inside(slots, SET)], [null, make('fish_hata'), { bait: 0, fish: 2 }])
  const full = box(make('corn'), ...Array.from({ length: ROOM - 1 }, () => make('stone')))
  assert.equal(run(full, 600), 0)
  assert.equal(full[0]!.count, 1)
})
test('底の深さが40cmから1.2mの海にだけ置け、ほかの施設は海に置けない', () => {
  for (const [y, may] of [[.5, false], [-.3, false], [-.5, true], [-1.1, true], [-1.3, false]] as const) {
    const { place } = yard(() => y), me = { x: 0, y, z: 0, yaw: 0, pitch: -.7, crouch: false }
    assert.equal(plan(KIND, spotFor(KIND, me, 0, place), me, [], place).ok, may, `${y}`)
    const other = STATION_OF[no('prop_compost_bin')]!
    assert.equal(plan(other, spotFor(other, me, 0, place), me, [], place).ok, y > 0, `堆肥箱 ${y}`)
  }
})
test('えさは5つまで、魚のマスには何も入れられない。魚とえさの数が見え、途中は保存に残る', () => {
  const height = () => -.8, { world, all, wait } = start(1, 0, ['prop_fish_trap', 'mushroom', 'stone', 'berries'], height), s = all[0]!, at = (n: number) => s.store[n] ?? null, kept = () => JSON.parse(world.save().get('builds')!)[0], b = () => [world.builds[0]!.level, world.builds[0]!.brine]
  const belt = () => world.people[0]!.hands.belt
  belt()[1]!.count = 7; belt()[3]!.count = 9
  s.build(0, spotFor(KIND, s.me!, 0, yard(height).place)); wait()
  s.open(FIRST); wait()
  assert.deepEqual([s.store.length, b()], [ROOM, [0, 0]])
  s.move(2, ALL, 1); s.move(1, ALL + 1, 7); wait()
  assert.ok(!s.store.some(x => x), 'えさでない物、魚のマス')
  s.move(1, ALL, 3); wait(); s.move(1, ALL, 4); wait(TICK * 2)
  assert.deepEqual([at(0)?.count, belt()[1]!.count, b()], [5, 2, [0, 5]])
  s.move(1, ALL, 2); s.move(3, ALL, 9); wait(TICK * 2)
  assert.deepEqual([at(0)?.item, at(0)?.count, belt()[1]!.count, belt()[3]!.count], [no('mushroom'), 5, 2, 9], '多すぎる物とは入れかわらない')
  world.load(new Map(world.save()).set('builds', JSON.stringify([{ ...kept(), fire: { left: 0, ash: 0, melt: 599 } }]))); wait(TICK * 2)
  s.open(FIRST); wait()
  assert.deepEqual([b(), at(0)?.count, ['fish_aji', 'fish_tai', 'fish_hata'].reduce((n, f) => n + have(s.store, no(f)), 0)], [[1, 4], 4, 1])
  const fish = at(1)?.item
  s.move(ALL + 1, 5, 1); wait(TICK * 2)
  assert.deepEqual([belt()[5]?.item, b()], [fish, [0, 4]])
})
