// 箱の試験。開けた人だけが出し入れでき、物は増えも減りもしない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Boxes } from '#shared/boxes.ts'
import { ALL, BAG, across, halfTo, make } from '#shared/items.ts'
import { DEV_LAG, lagged } from '#shared/lag.ts'
import { linkPair } from '#shared/link.ts'
import { eyeOf } from '#shared/loose.ts'
import { TICK } from '#shared/protocol.ts'
import { settle } from '#shared/settle.ts'
import { faced } from '#shared/store.ts'
import { World } from '#server/world.ts'
import { runLoop } from '#server/loop.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

// 目覚める所の2m北に、小さい箱
function start(people: number) {
  const height = () => 0, clock = new FakeClock(), boxes = new Boxes(), stores = [{ ...settle('prop_storage_small', -1, -5, 0, height), id: 1 }], place = { height, boxes, stores }
  stores[0]!.boxes.forEach(b => boxes.add(b))
  const world = new World(place, [0, 0])
  runLoop(() => world.step(), clock)
  const all = Array.from({ length: people }, (_, n) => { const [a, b] = linkPair(clock); world.join(b); return new Session(lagged(a, DEV_LAG, clock, seeded(n + 1)), clock, place) })
  clock.advance(1000)
  world.people.forEach(p => Object.assign(p, { x: 0, y: 0, z: 0, yaw: 0 }))
  const wait = (n = 15) => { for (; n > 0; n--) { for (const s of all) if (s.me) s.act({ right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: 0, slot: 1 }); clock.advance(1000 / TICK) } }
  const total = () => [...world.people.flatMap(p => [...p.hands.belt, ...p.bag]), ...world.loose, ...world.stores.flatMap(s => s.slots)].reduce((n, s) => n + (s?.count ?? 0), 0)
  wait()
  return { world, boxes, place, all, wait, total }
}

test('見て開け、入れて、出す。開けた2人に同じ中身が見え、閉じた人は触れない', () => {
  const { world, place, all: [a, b, c], wait } = start(3), eye = eyeOf(a!.me!)
  assert.equal(faced(eye, { yaw: 0, pitch: -.6 }, place.stores, place)?.id, 1)
  assert.equal(faced(eye, { yaw: 0, pitch: 0 }, place.stores, place), null)
  a!.move(2, ALL, 1); wait()
  assert.ok(a!.slots[2], '開けていなければ入らない')
  a!.open(1); b!.open(1); wait()
  assert.deepEqual([a!.store.length, b!.store.length, c!.store.length], [12, 12, 0])
  a!.move(0, ALL + 11, 1); wait()
  assert.deepEqual([a!.slots[0], b!.store[11]?.item, world.stores[0]!.slots[11]?.item], [null, 0, 0])
  b!.shut(); wait()
  b!.move(ALL + 11, 20, 1); wait()
  assert.deepEqual([b!.store.length, b!.slots[20]], [0, null])
  a!.move(ALL + 11, 0, 1); a!.move(0, ALL + 12, 1); wait(50)
  assert.deepEqual([a!.slots[0]?.item, a!.store[11]], [0, null])
})

test('出すのは1つずつ時間がかかる。入れるのはすぐ。入れかえも待ち、やめる、閉じる、先に取られると出ない', () => {
  const { world, all: [a, b], wait, total } = start(2), box = () => world.stores[0]!.slots, before = total() + 2
  box()[0] = make('gun_semi_rifle'); box()[1] = make('wood', 1)
  a!.open(1); b!.open(1); wait()
  a!.move(ALL, 10, 1); a!.move(ALL + 1, 10, 1); a!.move(3, ALL + 5, 1); wait(20)
  assert.deepEqual([a!.grabs, a!.slots[10], box()[5]?.item], [[ALL, ALL + 1], null, 19], '入れるのはすぐ')
  wait(30)
  assert.deepEqual([a!.slots[10]?.item, a!.grabs], [2, [ALL + 1]], '銃は1.2秒')
  wait(20)
  assert.deepEqual([box()[1], a!.grabs], [null, []])
  assert.ok(a!.slots.slice(0, ALL).some((s, n) => s?.item === 3 && n !== 10), '埋まった行き先のかわりに、空きへ')
  a!.move(0, ALL + 5, 1); wait(15)
  assert.equal(a!.slots[0]?.item, 0, '入れかえは待つ')
  wait(30)
  assert.deepEqual([a!.slots[0]?.item, box()[5]?.item], [19, 0])
  a!.move(ALL + 5, 20, 1); wait(10); a!.move(ALL + 5, ALL + 5, 0); wait(50)
  assert.deepEqual([a!.slots[20], a!.grabs], [null, []], 'やめる')
  a!.drop(ALL + 5, 1); wait(10); a!.shut(); wait(50)
  assert.deepEqual([world.loose.length, box()[5]?.item], [0, 0], '閉じる')
  a!.open(1); wait(); a!.move(ALL + 5, 20, 1); wait(5); b!.move(ALL + 5, 20, 1); wait(60)
  assert.deepEqual([a!.slots[20]?.item, b!.slots[20], b!.grabs, total()], [0, null, [], before], '早い者勝ち')
  a!.move(20, ALL + 5, 1); wait(5); a!.drop(ALL + 5, 1); wait(50)
  assert.deepEqual([world.loose.length, box()[5]], [1, null], '時間をかけて落とす')
})

test('遠い、壁の向こう、倒れているときは開かず、離れると閉じる', () => {
  const { world, boxes, all: [a], wait } = start(1), man = world.people[0]!, opens = () => { a!.open(1); wait(); return a!.store.length > 0 }
  assert.ok(opens())
  man.x += 6; wait()
  assert.equal(a!.store.length, 0)
  assert.ok(!opens())
  man.x -= 6; wait()
  assert.ok(opens())
  a!.open(9); wait()
  assert.ok(opens())
  man.hp = 0; wait(5)
  assert.equal(a!.store.length, 0)
  man.hp = 100
  boxes.add({ low: [-3, 0, -1.2], high: [3, 3, -1.1] })
  assert.ok(!opens())
})

test('2人がでたらめに出し入れ、落とす、拾うをしても増減しない', () => {
  const { world, all, wait, total } = start(2), random = seeded(5), any = (n: number) => Math.floor(random() * n)
  world.people.forEach(p => { p.bag[0] = make('wood', 800); p.bag[1] = make('stone', 500) })
  const before = total()
  for (let n = 0; n < 1500; n++) {
    const s = all[n % 2]!, ids = world.loose.map(l => l.id), dice = random()
    if (dice < .01) s.shut(); else if (dice < .2) { if (!s.store.length) s.open(1) } else if (dice < .8) s.move(any(44), any(44), any(600)); else if (dice < .9) s.drop(any(44), any(600)); else if (ids.length) s.take(ids[any(ids.length)]!)
    wait(1)
  }
  assert.equal(total(), before)
  assert.ok(world.people.every(p => p.hands.belt.length === 6 && p.bag.length === BAG) && world.stores[0]!.slots.length === 12)
})

test('箱を開けているときの、もう片方と半分の行き先', () => {
  const s = Array.from({ length: ALL + 12 }, (_, n) => n === 0 ? make('wood', 10) : n === ALL + 2 ? make('wood', 990) : n === ALL + 3 ? make('gun_semi_rifle') : null)
  assert.deepEqual([across(s, 0), across(s, ALL + 2), across(s, ALL + 3), halfTo(s, 0), halfTo(s, ALL + 2)], [ALL + 2, 0, 1, 6, ALL])
})
