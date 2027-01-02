// チートの試験。飛ぶ、ワープする、どの物ももらえる、空にする。入れていないサーバーでは、どれも効かない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allow } from '#cheat/server.ts'
import { cheat } from '#cheat/hook.ts'
import { DOWN, FLY, SKIES, TIMES, pack, shiftTo, type Ask } from '#cheat/kit.ts'
import { World } from '#server/world.ts'
import { runLoop } from '#server/loop.ts'
import { Boxes } from '#shared/boxes.ts'
import { ALL, ITEMS } from '#shared/items.ts'
import { hour } from '#shared/day.ts'
import { linkPair } from '#shared/link.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { sky } from '#shared/sky.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock } from '../../shared/test/fake.ts'

function start(allowed: boolean) {
  for (const k of ['fly', 'shift', 'sky'] as const) delete cheat[k]
  const clock = new FakeClock(), ground = () => { const boxes = new Boxes(); boxes.add({ low: [0, 4, -20], high: [40, 5, 20] }); boxes.add({ low: [-10, 1, -10], high: [-9, 19, -9] }); return { height: (x: number) => x < -50 ? -20 : 1, boxes } }, place = ground(), world = new World(place, [0, 0]), [a, b] = linkPair(clock)
  runLoop(() => world.step(), clock)
  world.join(b)
  if (allowed) allow(b, world, place)
  const s = new Session(a, clock, ground()), wait = (n: number, buttons = 0, ahead = 0) => { for (; n > 0; n--) { s.act({ right: 0, ahead, yaw: 0, pitch: 0, buttons, slot: 1 }); clock.advance(1000 / TICK) } }
  clock.advance(1000)
  return { s, wait, me: () => world.people[0]!, ask: (q: Ask) => { a.send(pack(q)); wait(5) } }
}

test('飛んで上がり、止まり、進み、屋根に下りる。先読みはずれない', () => {
  const { s, wait, me, ask } = start(true)
  ask({ act: 'warp', x: 20, z: 1 })
  assert.equal(me().y, 5)      // 広い屋根の上
  s.worst = 0
  wait(30, FLY | BUTTON.jump); wait(30, FLY)
  const high = me().y
  assert.ok(high > 12, `${high}`)
  wait(30, FLY)
  assert.ok(Math.abs(me().y - high) < .01)
  wait(120, FLY | DOWN)
  assert.equal(me().y, 5)
  wait(60, FLY | BUTTON.run, 1)
  assert.ok(me().z < -60, `${me().z}`)
  wait(60)
  assert.equal(me().y, 1)
  assert.ok(s.worst < .01, `${s.worst}`)
})
test('深い海へワープすると水の上、木の上なら横の地面', () => {
  const { s, wait, me, ask } = start(true)
  ask({ act: 'warp', x: -80, z: 3 })
  assert.ok(Math.hypot(me().x + 80, me().z - 3) < .01 && Math.abs(s.me!.x + 80) < .01)
  wait(90, FLY | DOWN)
  assert.equal(me().y, 0)
  ask({ act: 'warp', x: -9.5, z: -9.5 })
  assert.ok(me().y === 1 && Math.hypot(me().x + 9.5, me().z + 9.5) < 3)      // 木の上ではなく、横の地面
  ask({ act: 'warp', x: -80, z: 3 }); ask({ act: 'warp', x: 1e9, z: 0 }); ask({ act: 'warp', x: NaN, z: 0 })
  assert.ok(Math.abs(me().x + 80) < .01)
})
test('表のどの物も、1マス分もらえて、空にできる', () => {
  const { s, ask } = start(true), slots = () => s.slots
  for (let n = 0; n < ALL; n++) ask({ act: 'wipe', from: n })
  assert.ok(slots().every(v => !v))
  ITEMS.forEach(({ stack, holds, name }, item) => {
    ask({ act: 'give', item, count: 65535 })
    const at = slots().findIndex(v => v), got = slots()[at]
    assert.deepEqual([got?.item, got?.count, slots().filter(v => v).length], [item, stack, 1], name)
    if (holds) assert.equal(got!.load, holds)
    ask({ act: 'wipe', from: at })
  })
  ask({ act: 'give', item: ITEMS.length, count: 1 }); ask({ act: 'give', item: 0, count: 0 }); ask({ act: 'wipe', from: 200 })
  assert.ok(slots().every(v => !v))
})
test('時刻と天気を替え、時刻はそこから進み、もとに戻せる', () => {
  const { ask } = start(true), tick = 123456, was = [hour(tick), sky(tick)]
  assert.deepEqual(TIMES.map(([, t]) => { ask({ act: 'air', shift: shiftTo(t, tick), sky: 2 }); return [hour(tick).night, Math.round(hour(tick).way * 100), sky(tick).rain] }), [[false, 8, 1], [false, 50, 1], [false, 90, 1], [true, 50, 1]])
  assert.ok(hour(tick + 900).way > hour(tick).way)
  SKIES.forEach(([, s], n) => { ask({ act: 'air', shift: 0, sky: n }); if (s) assert.equal(sky(tick), s) })
  ask({ act: 'air', shift: 0, sky: 0 })
  assert.deepEqual([hour(tick), sky(tick)], was)
})
test('入れていないサーバーでは、飛べず、ワープも物も無い', () => {
  const { s, wait, me, ask } = start(false), had = JSON.stringify(s.slots)
  ask({ act: 'warp', x: 20, z: 20 }); ask({ act: 'give', item: 3, count: 9 }); ask({ act: 'air', shift: 999, sky: 2 })
  wait(30, FLY)
  assert.ok(s.status === 'on' && me().y === 1 && me().x < 5 && JSON.stringify(s.slots) === had && !cheat.sky && !cheat.shift)
})
