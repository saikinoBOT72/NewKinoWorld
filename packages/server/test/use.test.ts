// 食べる、飲む、包帯、摘む、の試験。使った数だけ減り、押し続けないと使えない。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import table from '#content/gather.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import type { Node } from '#shared/gather.ts'
import { ITEMS, USES, have, make } from '#shared/items.ts'
import { DEV_LAG, lagged } from '#shared/lag.ts'
import { readLand } from '#shared/land.ts'
import { linkPair } from '#shared/link.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { useTime } from '#shared/use.ts'
import { placeOf } from '#shared/wild.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

const land = readLand(gunzipSync(readFileSync(new URL('../../../assets/island.bin', import.meta.url))))
const no = (id: string) => ITEMS.findIndex(i => i.id === id), time = (id: string) => useTime(ITEMS[no(id)]!.use!)

// 手元の5に物を持つ
function start(id: string, count: number) {
  const clock = new FakeClock(), world = new World({ height: () => 0, boxes: new Boxes() }, [0, 0]), [a, b] = linkPair(clock)
  runLoop(() => world.step(), clock)
  world.join(b)
  const s = new Session(lagged(a, DEV_LAG, clock, seeded(1)), clock, { height: () => 0, boxes: new Boxes() })
  clock.advance(1000)
  const man = world.people[0]!
  man.hands.belt[4] = make(id, count)
  const play = (n: number, buttons = 0, slot = 5) => { for (; n > 0; n--) { s.act({ right: 0, ahead: 0, yaw: 0, pitch: 0, buttons, slot }); clock.advance(1000 / TICK) } }
  play(20)
  return { world, man, s, play, left: () => man.hands.belt[4]?.count ?? 0 }
}

test('使える物の表: 何かが良くなり、時間は通信に収まる', () => {
  assert.ok(USES.length >= 5)
  for (const n of USES) { const u = ITEMS[n]!.use!; assert.ok((u.food || u.water || u.hp || u.stop || ITEMS[n]!.salt) && useTime(u) > 10 && useTime(u) < 255 && ITEMS[n]!.model, ITEMS[n]!.id) }
})

test('缶詰: 押し続けると1つ食べ、離すとやり直し、押し直すまで次を食べない。満タンなら食べない', () => {
  const { man, s, play, left } = start('food_can', 3), long = time('food_can')
  play(long + 20, BUTTON.fire); play(5)
  assert.equal(left(), 3, '満タン')
  man.food = 20; man.hp = 60
  play(10)
  play(long - 10, BUTTON.fire); play(5); play(long - 10, BUTTON.fire); play(5)
  assert.equal(left(), 3, '途中で離した')
  play(long + 60, BUTTON.fire); play(15)
  assert.equal(left(), 2)
  assert.ok(Math.abs(man.food - 70) < 1 && man.hp === 70, `${man.food} ${man.hp}`)
  assert.deepEqual([s.me!.hands.belt[4]?.count, s.me!.hp, s.me!.food, s.worst < .001], [2, 70, Math.ceil(man.food), true])
  play(20, BUTTON.fire); play(8, BUTTON.fire, 4); play(long - 15, BUTTON.fire); play(5)
  assert.equal(left(), 2, '持ちかえるとやり直し')
  play(long + 20, BUTTON.fire); play(5)
  assert.ok(left() === 1 && man.food > 99 && man.food <= 100, '上限で止まる')
})

test('水筒は入っている分だけ飲め、空でも残る。包帯は血を止めて体力を少し戻す。使った分だけ減る', () => {
  const { man: him, play: drink, s } = start('water_canteen', 1), long = time('water_canteen') + 20, flask = () => him.hands.belt[4]!.load
  him.water = 10
  drink(long, BUTTON.fire); drink(5)
  assert.ok(him.water < 10 && flask() === 0, '空では飲めず、水筒は残る')
  him.hands.belt[4]!.load = 40
  drink(5); drink(long, BUTTON.fire); drink(5)
  assert.ok(Math.abs(him.water - 35) < 1 && flask() === 15, `${him.water} ${flask()}`)
  drink(long, BUTTON.fire); drink(5)
  assert.ok(Math.abs(him.water - 50) < 1 && flask() === 0 && s.me!.hands.belt[4]!.load === 0 && s.worst < .001, '残りだけ飲む')
  const { world, man, play, left } = start('bandage', 2)
  man.bleed = 30
  play(time('bandage') + 15, BUTTON.fire); play(5)
  assert.deepEqual([man.bleed, left(), man.hp > 98], [0, 1, true])
  man.hp = 0
  play(time('bandage') + 20, BUTTON.fire)
  assert.equal(world.stores[0]!.slots[4]!.count, 1, '倒れている間は使えず、袋に残る')
})

test('実、きのこ、繊維の草: 手の届く所だけ摘め、通り抜けられ、2人で摘んでも1回分。実は低木が残り、時間がたつと戻る', () => {
  const place = placeOf(land), all = place.nodes.filter(n => n.kind.by === 'hand')
  assert.ok(all.length > 80 && all.every(n => n.stages[0]!.soft && n.stages[0]!.boxes.every(b => !place.boxes.near((b.low[0] + b.high[0]) / 2, (b.low[2] + b.high[2]) / 2, .1, b.low[1], b.high[1]).includes(b))))
  for (const [id, stages] of [['berries', 2], ['mushroom', 1], ['cloth', 1]] as const) {
    const n = all.find(n => n.kind.item === id)! as Node, { x, y, z } = n.stages[0]!, clock = new FakeClock(), world = new World(place, [x, z], seeded(2))
    runLoop(() => world.step(), clock)
    const join = () => { const [a, b] = linkPair(clock); world.join(b); return new Session(a, clock, placeOf(land)) }, s = [join(), join()] as const
    clock.advance(200)
    const [one, two] = world.people as [typeof world.people[0], typeof world.people[0]], sum = () => world.people.reduce((k, p) => k + have([...p.hands.belt, ...p.bag], no(id)), 0)
    Object.assign(one, { x: x + 9, y, z }); Object.assign(two, { x: x + 9, y, z })
    s[0].pick(n.id); s[0].pick(0); s[0].pick(65000); clock.advance(100)
    assert.equal(sum(), 0, '遠い')
    Object.assign(one, { x: x + 1, y, z }); Object.assign(two, { x: x - 1, y, z })
    s[0].pick(n.id); s[1].pick(n.id); clock.advance(200)
    assert.deepEqual([sum(), n.stage, n.stages.length, s[1].changes[0]?.node.stage], [n.kind.hp * n.kind.per!, 1, stages, 1])
    s[0].pick(n.id); clock.advance(100)
    assert.equal(sum(), n.kind.per)
    for (const p of world.people) Object.assign(p, { x: x + 60, y, z, hp: 100 })
    for (let k = 0; k < table.back[1]! + 5; k++) { for (const p of world.people) Object.assign(p, { x: x + 60, hp: 100 }); clock.advance(1000) }
    assert.equal(n.stage, 0, '戻る')
  }
})
