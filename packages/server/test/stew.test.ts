// 鍋の試験。水30と、2種類以上の具3つと、木10で、30秒に煮込み2杯。真水だけを注げ、水と具の数が見える。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { simmer } from '#server/stew.ts'
import { ALL, ITEMS, STATION_OF, have, make, type Slot } from '#shared/items.ts'
import { TICK } from '#shared/protocol.ts'
import { FIRST, FULL, KINDS, spotFor } from '#shared/station.ts'
import { roomOf } from '#shared/store.ts'
import { start, yard } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), KIND = STATION_OF[no('prop_tripod_pot')]!, SET = KINDS[KIND]!.pot!, ROOM = roomOf('prop_tripod_pot')
function cook(sec: number, wet: number, ...all: Slot[]) {
  const slots = Array.from({ length: ROOM }, (_, n) => all[n] ?? null)
  for (let n = 0, age = 0; n < sec; n++) { const o = simmer(age, slots, wet, SET); age = o.age; wet -= o.used }
  return { wet, slots, n: (...ids: string[]) => ids.map(id => have(slots, no(id))) }
}

test('30秒で2杯。水30、木10、多い具から2つとほかの1つを使う', () => {
  const all = () => [make('wood', 25), make('potato', 4), make('corn'), make('mushroom')]
  assert.deepEqual(cook(29, 90, ...all()).n('stew', 'potato', 'wood'), [0, 4, 25])
  const one = cook(30, 90, ...all()), two = cook(200, 90, ...all())
  assert.deepEqual([one.wet, one.n('stew', 'potato', 'wood')], [60, [2, 2, 15]])
  assert.deepEqual([two.wet, two.n('stew', 'potato', 'corn', 'mushroom', 'wood')], [30, [4, 0, 0, 0, 5]])
  assert.deepEqual(cook(30, 30, make('wood', 10), make('potato'), make('corn'), make('fish_aji')).n('stew', 'potato', 'corn', 'fish_aji'), [2, 0, 0, 0])
})
test('1種類だけ、具が2つ、水不足、木不足、かぼちゃ、置き場なしでは、何も減らない', () => {
  const wood = make('wood', 100), potato = make('potato', 5), corn = make('corn'), full = Array.from({ length: ROOM - 3 }, () => make('stone', 1000))
  for (const [wet, ...all] of [[90, wood, potato], [90, wood, make('potato'), corn], [29, wood, potato, corn], [90, make('wood', 9), potato, corn], [90, wood, potato, make('pumpkin')], [90, wood, potato, make('corn', 3), ...full]] as [number, ...Slot[]][]) {
    const o = cook(99, wet, ...all)
    assert.deepEqual([o.wet, o.slots.filter(s => s)], [wet, all])
  }
})
test('真水だけを注げる。火を付けると煮え、保存しても途中が残る', () => {
  const { world, all, wait } = start(1, 0, ['prop_tripod_pot', 'water_canteen', 'potato', 'corn', 'wood']), s = all[0]!, b = () => [world.builds[0]!.level, world.builds[0]!.brine], belt = () => world.people[0]!.hands.belt
  Object.assign(belt()[2]!, { count: 2 }); belt()[4]!.count = 100
  s.build(0, spotFor(KIND, s.me!, 0, yard().place)); wait()
  Object.assign(belt()[1]!, { item: no('water_salt'), load: 100 }); wait(5, { slot: 2 }); s.flask(FIRST); wait(15, { slot: 2 })
  assert.deepEqual([b(), belt()[1]!.load], [[0, 0], 100], '海水')
  belt()[1]!.item = no('water_canteen'); s.flask(FIRST); wait(15, { slot: 2 })
  assert.deepEqual([b(), belt()[1]!.load], [[FULL, 0], 10])
  s.flask(FIRST); wait(15, { slot: 2 })
  assert.equal(belt()[1]!.load, 10, 'いっぱい')
  s.open(FIRST); wait()
  s.move(2, ALL, 2); s.move(3, ALL + 1, 1); s.move(4, ALL + 2, 100); wait(TICK * 2)
  assert.deepEqual(b(), [FULL, 3])
  s.light(FIRST); wait(TICK * 20)
  world.load(new Map(world.save())); s.open(FIRST); wait(TICK * 8)
  assert.equal(have(s.store, no('stew')), 0)
  wait(TICK * 5)
  assert.deepEqual([have(s.store, no('stew')), b()], [2, [10, 2]])
})
