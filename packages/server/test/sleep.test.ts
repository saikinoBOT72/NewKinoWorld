// 寝袋の試験。置いた人だけが、倒れたあとにそこで起きられる。起きると、近くの自分の寝袋はしばらく使えない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Boxes } from '#shared/boxes.ts'
import { ITEMS } from '#shared/items.ts'
import { TICK } from '#shared/protocol.ts'
import { KINDS, spotFor, stationOf, wakeYaw } from '#shared/station.ts'
import { World } from '#server/world.ts'
import { fold, start } from './yard.ts'

const KIND = KINDS.findIndex(k => k.bed), BED = KINDS[KIND]!.bed!, ITEM = ITEMS.findIndex(i => i.id === KINDS[KIND]!.id)

function yard(people = 1, belt = ['prop_sleeping_bag', 'prop_sleeping_bag', 'prop_sleeping_bag']) {
  const all = start(people, 10, belt), { world, wait } = all, a = all.all[0]!, man = world.people[0]!
  const put = (from: number) => { const n = a.beds.length; a.build(from, spotFor(KIND, a.me!, 0, { height: () => 1, boxes: new Boxes() })); wait(); assert.equal(a.beds.length, n + 1); return a.beds.at(-1)!.id }
  const die = (id: number, seconds = 4) => { man.hp = 0; wait(5); a.wake(id); wait(TICK * seconds) }
  const bed = (id: number) => stationOf(world.builds.find(b => b.id === id)!)
  return { ...all, a, man, put, die, bed }
}

test('自分の寝袋の上で起き、足の方を見る。待つ間は起きられず、浜なら起きられる', () => {
  const { a, man, put, die, bed, clock, wait } = yard(), id = put(0)
  assert.equal(a.beds[0]!.ready - clock.now() <= 0, true, '置いてすぐ使える')
  Object.assign(man, { x: 90, z: 90 })
  die(id, 2)
  assert.equal(man.hp, 0, '3秒は待つ')
  wait(TICK * 2)
  const s = bed(id)
  assert.deepEqual([man.hp, man.x, man.z], [100, Math.fround(s.x), Math.fround(s.z)])
  assert.ok(man.y > s.y + .1 && man.y <= s.outer.high[1], '寝袋の上に立つ')
  assert.ok(Math.cos(wakeYaw(s) - s.turn * Math.PI / 2) < -.99)
  assert.ok(Math.abs((a.beds[0]!.ready - clock.now()) / 1000 - BED.wait) < 5)
  die(id)
  assert.equal(man.hp, 0)
  a.wake(0); wait()
  assert.equal(man.hp, 100)
  assert.ok(Math.hypot(man.x, man.z) < 9)
})

test('近くの寝袋も一緒に待ち、遠い寝袋は待たない。置き直しても待つ。続きにも残る', () => {
  const { a, man, put, die, world, clock, wait } = yard(), one = put(0)
  Object.assign(man, { x: BED.share - 10 }); wait()
  const two = put(1)
  Object.assign(man, { x: 200 }); wait()
  const far = put(2), left = (id: number) => Math.max(0, Math.round((a.beds.find(b => b.id === id)!.ready - clock.now()) / 1000))
  die(one)
  assert.ok(left(one) > BED.wait - 5 && left(two) === left(one) && left(far) === 0)
  fold(world, a, one, wait)
  assert.equal(a.beds.length, 2)
  const next = new World({ height: () => 1, boxes: new Boxes() }, [0, 0])
  next.load(JSON.parse(JSON.stringify([...world.save()])).reduce((m: Map<string, string>, [k, v]: [string, string]) => m.set(k, v), new Map()))
  assert.equal(next.builds.filter(b => b.kind === KIND).length, 2)
  man.hands.belt[0] = { item: ITEM, count: 1, load: 0 }; wait()
  assert.ok(left(put(0)) > BED.wait - 60)
  wait(TICK * BED.wait)
  die(two)
  assert.deepEqual([man.hp, Math.round(man.x / 10)], [100, (BED.share - 10) / 10])
})

test('人の寝袋では起きられず、片付けられないが、叩けば壊れて、持ち主も使えなくなる', () => {
  const { a, all, man, put, die, bed, world, wait } = yard(2), id = put(0), b = all[1]!, foe = world.people[1]!, s = bed(id)
  assert.deepEqual([a.beds.length, b.beds.length], [1, 0])
  Object.assign(foe, { x: s.x, z: s.outer.high[2] + .8 }); Object.assign(man, { x: 60 })
  fold(world, b, id, wait, 1); foe.hp = 0; wait(5); b.wake(id); wait(TICK * 4)
  assert.deepEqual([foe.hp, world.builds.some(o => o.id === id)], [0, true])
  b.wake(0); wait()
  Object.assign(foe, { x: s.x, z: s.outer.high[2] + .8 })
  foe.hands.belt[0] = { item: ITEMS.findIndex(i => i.id === 'tool_stone_axe'), count: 1, load: 0 }; wait()
  wait(TICK * 8, { buttons: 8 })
  assert.deepEqual([world.builds.some(o => o.id === id), a.beds.length], [false, 0])
  die(id)
  assert.equal(man.hp, 0)
})

test('寝台は、敷布団の高さで起き、寝袋より早くまた使える。近くの寝袋で起きても待つ', () => {
  const { a, man, put, die, clock, wait, world } = yard(1, ['prop_sleeping_bag', 'prop_wood_bed']), kind = KINDS.findIndex(k => k.id === 'prop_wood_bed'), { wait: soon } = KINDS[kind]!.bed!, one = put(0)
  Object.assign(man, { x: 12 }); wait()
  a.build(1, spotFor(kind, a.me!, 0, { height: () => 1, boxes: new Boxes() })); wait()
  const s = stationOf(world.builds.find(b => b.kind === kind)!), left = (id: number) => (a.beds.find(b => b.id === id)!.ready - clock.now()) / 1000
  Object.assign(man, { x: 90 })
  die(s.id)
  assert.deepEqual([man.hp, man.x, man.z], [100, Math.fround(s.x), Math.fround(s.z)])
  assert.ok(man.y > s.y + .3 && man.y < s.outer.high[1] - .2, `寝台の上に立つ ${man.y - s.y}`)
  assert.ok(Math.abs(left(s.id) - soon) < 5 && Math.abs(left(one) - BED.wait) < 5)
  wait(TICK * soon)
  die(s.id)
  assert.equal(man.hp, 100)
  die(one)
  assert.equal(man.hp, 0)
})
