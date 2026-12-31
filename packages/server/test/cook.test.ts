// 料理の試験。たき火は10秒、かまどは3倍の速さで1つ焼き、かぼちゃはかまどだけ。生は体に悪い。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newFire, step } from '#server/burn.ts'
import { ITEMS, have, make, type Slot } from '#shared/items.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { KINDS } from '#shared/station.ts'
import { roomOf } from '#shared/store.ts'
import { start } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), kind = (id: string) => KINDS.find(k => k.id === id)!
function bake(id: string, sec: number, ...all: Slot[]) {
  const fire = newFire(), slots = Array.from({ length: roomOf(kind(id).model ?? id) }, (_, n) => all[n] ?? null)
  for (let n = 0; n < sec * TICK; n++) step(fire, slots, kind(id))
  return (what: string) => have(slots, no(what))
}

test('たき火は10秒に1つ焼く。かぼちゃと鉄鉱石はそのまま。炉では焼けない', () => {
  const n = bake('prop_campfire', 41, make('wood', 100), make('mushroom', 2), make('potato', 9))
  assert.deepEqual(['mushroom', 'mushroom_baked', 'potato', 'potato_baked'].map(n), [0, 2, 7, 2])
  const not = bake('prop_campfire', 30, make('wood', 100), make('pumpkin'), make('iron_ore', 5))
  assert.deepEqual([not('pumpkin'), not('iron_ore')], [1, 5])
  assert.equal(bake('prop_furnace', 30, make('wood', 100), make('corn', 5))('corn'), 5)
})
test('かまどは3倍の速さで、かぼちゃも焼ける。薪が切れると止まる', () => {
  const n = bake('prop_clay_oven', 11, make('wood', 100), make('corn', 2), make('pumpkin', 3))
  assert.deepEqual(['corn_baked', 'pumpkin_baked', 'pumpkin'].map(n), [2, 1, 2])
  assert.equal(bake('prop_clay_oven', 60, make('wood', 2), make('corn', 9))('corn_baked'), 1)
})
test('精製機は、原油1つを3秒で燃料3つにする。原油は、たき火にも炉にも入れても変わらない。燃料の置き場が無ければ待つ', () => {
  const n = bake('prop_refinery', 10, make('wood', 100), make('crude_oil', 5))
  assert.deepEqual(['crude_oil', 'fuel'].map(n), [2, 9])
  for (const id of ['prop_campfire', 'prop_furnace']) assert.equal(bake(id, 10, make('wood', 100), make('crude_oil', 5))('crude_oil'), 5)
  const full = bake('prop_refinery', 10, make('wood', 100), make('crude_oil', 5), make('fuel', 498), make('stone'), make('stone'), make('charcoal', 5))
  assert.deepEqual(['crude_oil', 'fuel'].map(full), [5, 498])
})
test('生の芋は体力が5減り、1より下げない。焼くと増える。満腹なら食べない', () => {
  const { world, wait } = start(1, 0, ['potato', 'potato_baked']), me = world.people[0]!
  const eat = (slot: number) => { wait(3, { slot }); wait(TICK * 3, { slot, buttons: BUTTON.fire }); wait(3, { slot }) }
  Object.assign(me, { hp: 50, food: 100, water: 100 }); me.hands.belt[0]!.count = 9; me.hands.belt[1]!.count = 9
  me.food = 40; eat(1)
  assert.deepEqual([me.hp, Math.round(me.food), have(me.hands.belt, no('potato'))], [45, 44, 8])
  me.hp = 3; eat(1)
  assert.equal(me.hp, 1)
  eat(2)
  assert.deepEqual([me.hp, Math.round(me.food)], [3, 64])
  me.food = 100; eat(1)
  assert.equal(have(me.hands.belt, no('potato')), 7)
})
