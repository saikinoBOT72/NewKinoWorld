// 落とす、拾うの試験。物は増えも減りもせず、遠くや壁の向こうからは拾えない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEV_LAG, lagged } from '#shared/lag.ts'
import { Boxes } from '#shared/boxes.ts'
import { linkPair } from '#shared/link.ts'
import { aimed, eyeOf } from '#shared/loose.ts'
import { ITEMS, make } from '#shared/items.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

function start(people: number) {
  const clock = new FakeClock(), boxes = new Boxes(), place = { height: () => 0, boxes }, world = new World(place, [0, 0])
  runLoop(() => world.step(), clock)
  const all = Array.from({ length: people }, (_, n) => { const [a, b] = linkPair(clock); world.join(b); return new Session(lagged(a, DEV_LAG, clock, seeded(n + 1)), clock, place) })
  clock.advance(1000)
  const wait = (n = 15) => { for (; n > 0; n--) { for (const s of all) if (s.me) s.act({ right: 0, ahead: 0, yaw: s.me.yaw, pitch: 0, buttons: 0, slot: 1 }); clock.advance(1000 / TICK) } }
  const total = (id: string) => { const { item } = make(id); return [...world.people.flatMap(p => [...p.hands.belt, ...p.bag]), ...world.loose].reduce((n, s) => n + (s?.item === item ? s.count : 0), 0) }
  return { clock, world, boxes, place, all, wait, total }
}

test('落とすと目の前に見え、見下ろして拾える。銃の弾も残る', () => {
  const { world, place, all: [a, b], wait } = start(2)
  world.people[0]!.hands.belt[2]!.load = 7
  a!.drop(2, 1); a!.drop(2, 1); a!.drop(77, 1); a!.drop(9, 5)
  wait()
  assert.deepEqual([a!.slots[2], a!.loose.size, b!.loose.size], [null, 1, 1])
  const eye = eyeOf(a!.me!), l = [...a!.loose.values()][0]!, yaw = Math.atan2(eye.x - l.x, eye.z - l.z)
  assert.ok(Math.abs(Math.hypot(l.x - eye.x, l.z - eye.z) - 1.4) < .3 && l.y === 0)
  assert.equal(aimed(eye, { yaw, pitch: -.85 }, a!.loose.values(), place), l)
  assert.equal(aimed(eye, { yaw, pitch: 0 }, a!.loose.values(), place), null)
  a!.take(l.id)
  wait()
  assert.deepEqual([a!.slots[2]?.load, a!.loose.size, b!.loose.size, a!.gots], [7, 0, 0, [{ item: l.item, count: 1 }]])
})

test('2人が同時に拾っても、もらえるのは1人。満杯なら、入る分だけ', () => {
  const { world, all: [a, b], wait, total } = start(2), [p, q] = world.people
  Object.assign(q!, { x: p!.x, z: p!.z })
  p!.bag[0] = make('wood', 1000)
  a!.drop(6, 700); a!.drop(6, 300)
  wait()
  assert.deepEqual([world.loose.length, world.loose[0]!.count], [1, 1000], '近くの同じ物はまとまる')
  const { id } = world.loose[0]!
  a!.take(id); b!.take(id); a!.take(id)
  wait()
  assert.deepEqual([world.loose.length, total('wood'), a!.gots.length + b!.gots.length], [0, 1000, 1])
  const rich = total('wood') && p!.bag.some(s => s?.count === 1000) ? a! : b!, man = rich === a ? p! : q!
  rich.drop(man.bag.findIndex(s => s?.count === 1000) + 6, 1000)      // どちらが先に着くかは、通信しだい
  wait()
  man.hands.belt = man.hands.belt.map(s => s ?? make('stone', 1000)); man.bag = man.bag.map((_, n) => n ? make('stone', 1000) : make('wood', 900))
  rich.take(world.loose[0]!.id)
  wait()
  assert.deepEqual([man.bag[0]!.count, world.loose[0]!.count, rich.loose.get(world.loose[0]!.id)!.count], [1000, 900, 900])
  man.hp = 0
  rich.drop(6, 10); rich.take(world.loose[0]!.id)
  wait(5)
  assert.deepEqual([world.stores[0]!.slots[6]!.count, man.bag[0]], [1000, null], '倒れると袋に残り、落とせず、拾えない')
})

test('遠くや、壁の向こうの物は拾えない。壁の手前に落ち、台の上にも乗る', () => {
  const { world, boxes, all: [a], wait } = start(1), man = world.people[0]!, face = (d: number) => [man.x - Math.sin(man.yaw) * d, man.z - Math.cos(man.yaw) * d] as const
  a!.drop(0, 1)
  wait()
  const { id, x, z } = world.loose[0]!
  man.x += 5
  a!.take(id); wait()
  assert.equal(world.loose.length, 1)
  man.x -= 5
  const wallAt = { low: [Math.min(x, man.x) - 1, 0, (z + man.z) / 2 - .05], high: [Math.max(x, man.x) + 1, 3, (z + man.z) / 2 + .05] } as const
  boxes.add({ low: [...wallAt.low], high: [...wallAt.high] })
  man.yaw = z < man.z ? 0 : Math.PI
  wait(2)
  a!.take(id); wait()
  assert.equal(world.loose.length, 1, '壁の向こう')
  a!.drop(1, 1); wait()
  const near = world.loose[1]!
  assert.ok(Math.abs(near.z - man.z) < Math.abs((z + man.z) / 2 - man.z), '壁の手前')
  man.x += 20
  const [bx, bz] = face(1.4)
  boxes.add({ low: [bx - .6, 0, bz - .6], high: [bx + .6, 1, bz + .6] })
  a!.drop(2, 1); wait()
  assert.equal(world.loose[2]!.y, 1)
})

test('遠ざかると忘れ、10分で消え、でたらめに落として拾っても増減しない', () => {
  const { world, all, wait, total } = start(3), random = seeded(9), names = ['wood', 'stone', 'gun_semi_rifle']
  world.people.forEach(p => { p.bag[0] = make('wood', 800); p.bag[1] = make('stone', 500) })
  const before = names.map(total)
  for (let n = 0; n < 1500; n++) {
    const s = all[n % 3]!, ids = world.loose.map(l => l.id)
    if (random() < .5) s.drop(Math.floor(random() * 32), Math.floor(random() * 600)); else if (ids.length) s.take(ids[Math.floor(random() * ids.length)]!)
    wait(1)
  }
  assert.deepEqual(names.map(total), before)
  assert.ok(world.loose.every(l => l.count >= 1 && l.count <= ITEMS[l.item]!.stack))
  const [a] = all, man = world.people[0]!
  wait(30)      // 送った途中の分が、届くのを待つ
  if (!world.loose.length) { man.bag[0] ??= make('wood', 1); a!.drop(6, 1); wait() }      // 全部、ほかの人が持っていることもある
  assert.ok(a!.loose.size)
  man.x += 90; wait()
  assert.equal(a!.loose.size, 0)
  man.x -= 90; wait()
  assert.equal(a!.loose.size, world.loose.length)
  world.tick += 601 * TICK; wait(60)
  assert.deepEqual([world.loose.length, a!.loose.size], [0, 0])
})

test('外れた矢は刺さって残り、1本ずつ拾える。人に当たると残らない', () => {
  const { clock, world, boxes, place, all: [a, b], total } = start(2), [man, foe] = world.people, wall = { low: [-60, 0, -8], high: [60, 6, -7] } as const
  const act = (n: number, yaw: number, pitch: number, buttons = 0) => { for (; n > 0; n--) { a!.act({ right: 0, ahead: 0, yaw, pitch, buttons, slot: 1 }); b!.act({ right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: 0, slot: 1 }); clock.advance(1000 / TICK) } }
  const shoot = (yaw: number, pitch: number) => { act(30, yaw, pitch, BUTTON.fire); act(40, yaw, pitch) }
  Object.assign(foe!, { x: 20, z: 20 }); Object.assign(man!, { x: 0, z: -5 })
  boxes.add({ low: [...wall.low], high: [...wall.high] })
  const before = total('arrow')
  act(20, 0, 0)
  shoot(0, .3); shoot(0, .1)
  const [high, low] = world.loose
  assert.deepEqual([world.loose.length, total('arrow'), a!.loose.size, b!.loose.size], [2, before, 2, 2])
  assert.ok(world.loose.every(l => l.stuck && l.count === 1 && Math.abs(l.z + 7) < .01), '壁の面に刺さる')
  const seen = a!.loose.get(low!.id)!
  assert.ok(Math.abs(Math.sin(seen.stuck!.yaw - low!.stuck!.yaw)) < .001 && Math.abs(seen.stuck!.pitch - low!.stuck!.pitch) < .001 && seen.y === low!.y)
  assert.equal(aimed(eyeOf(a!.me!), { yaw: 0, pitch: .1 }, a!.loose.values(), place)?.id, low!.id)
  a!.take(low!.id); act(15, 0, 0)
  assert.deepEqual([world.loose.map(l => l.id), total('arrow')], [[high!.id], before])
  // 人に当たる
  Object.assign(foe!, { x: 0, z: 10 }); act(20, Math.PI, 0)
  shoot(Math.PI, -.02)
  assert.ok(foe!.hp < 100 && world.loose.length === 1 && total('arrow') === before - 1, `${foe!.hp} ${world.loose.length} ${total('arrow')} ${before}`)
})
