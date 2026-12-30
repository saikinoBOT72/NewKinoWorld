// 木と岩を採る試験。本番の島で、振る、減る、光る所、消える、戻る。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import table from '#content/gather.json' with { type: 'json' }
import { setStage, type Node } from '#shared/gather.ts'
import { TOOLS } from '#shared/hands.ts'
import { ITEMS, have, make } from '#shared/items.ts'
import { readLand } from '#shared/land.ts'
import { linkPair } from '#shared/link.ts'
import { eyeOf } from '#shared/loose.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { placeOf } from '#shared/wild.ts'
import { Harvest, type Spot } from '#server/harvest.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'
import { standBy } from '../../shared/test/stand.ts'

const land = readLand(gunzipSync(readFileSync(new URL('../../../assets/island.bin', import.meta.url)))), place = placeOf(land)
const tool = (id: string) => TOOLS.find(t => t.id === id)!, find = (item: string, hp: number) => place.nodes.filter(n => n.kind.item === item && n.kind.hp === hp)
const stand = (n: Node) => standBy(n, place)

test('どの木と岩も、減った形まで当たりの箱があり、ほとんどはそばに立って叩ける', () => {
  assert.ok(place.nodes.length > 500 && place.nodes.length < 65536)
  for (const n of place.nodes) for (const s of n.stages) assert.ok(s.boxes.length && s.y === n.stages[0]!.y && place.things.includes(n.stages[0]!))
  const hard = place.nodes.filter(n => n.kind.by !== 'hand'), ok = hard.filter(stand).length      // 手で摘む物は use.test.ts
  assert.ok(ok > hard.length * .95, `${ok} / ${hard.length}`)
})

test('採れる合計は決まった数。光る所を続けて当てると早く壊れる。岩は小さくなって消え、時間がたつと戻る', () => {
  const run = (n: Node, id: string, aim: boolean) => {
    const h = new Harvest(place, seeded(4)), me = stand(n)!, eye = eyeOf(me), stages = [n.stage]
    let spot: Spot | null = null, sum = 0, hits = 0
    for (; n.stages[n.stage] && hits < 299; hits++) {
      const at: { yaw: number; pitch: number } = me
      if (aim && spot) { const { x, y, z } = spot.at, dx = x - eye.x, dz = z - eye.z; Object.assign(at, { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(y - eye.y, Math.hypot(dx, dz)) }) }
      const r = h.hit(me, tool(id), spot, 0)
      if (!r) { Object.assign(me, stand(n) ?? {}); continue }
      assert.ok(r.got)
      assert.equal(ITEMS[r.got.item]!.id, n.kind.item)
      if (aim && spot) assert.ok(r.good)
      sum += r.got.count
      spot = r.spot
      if (stages.at(-1) !== n.stage) stages.push(n.stage)
    }
    assert.equal(sum, n.kind.hp * n.kind.per!)
    const box = n.stages[0]!.boxes[0]!, mid = { x: (box.low[0] + box.high[0]) / 2, z: (box.low[2] + box.high[2]) / 2 }
    assert.equal(place.boxes.near(mid.x, mid.z, .1, box.low[1] + .4, box.high[1]).length, 0, '当たりが残る')
    h.step(table.back[1]! * TICK, [mid]); assert.equal(n.stage, n.stages.length, '人がいる間は戻らない')
    h.step(table.back[1]! * TICK, []); assert.equal(n.stage, 0)
    assert.deepEqual([h.changed, h.news().at(-1)?.stage], [[], 0])
    return { hits, stages }
  }
  const tree = find('wood', 600).find(stand)!, rock = find('stone', 1000).find(stand)!
  const slow = run(tree, 'tool_stone_axe', false).hits, fast = run(tree, 'tool_stone_axe', true).hits
  assert.ok(slow === 24 && fast < slow * .65, `${slow} ${fast}`)
  assert.ok(run(tree, 'tool_rock', false).hits > slow && run(tree, 'tool_metal_axe', false).hits < slow)
  const r = run(rock, 'tool_stone_pickaxe', false)
  assert.deepEqual(r.stages, [0, 1, 2, 3])
  assert.ok(run(rock, 'tool_stone_axe', false).hits > r.hits * 2, 'おので岩は遅い')
})

test('押し続けると振り続け、木が倒れ、画面にも同じだけ伝わる。後から入った人にも', () => {
  const n = find('wood', 200).find(stand)!, me = stand(n)!, clock = new FakeClock(), world = new World(place, [me.x, me.z], seeded(1))
  runLoop(() => world.step(), clock)
  const mine = placeOf(land), join = (p = mine) => { const [a, b] = linkPair(clock); world.join(b); return new Session(a, clock, p) }, s = join()
  clock.advance(200)
  const man = world.people[0]!, wood = make('wood').item
  Object.assign(man, { x: me.x, y: me.y, z: me.z })
  let good = 0, spots = 0
  for (let k = 0; k < TICK * 18; k++) {
    s.act({ right: 0, ahead: 0, yaw: me.yaw, pitch: me.pitch, buttons: BUTTON.fire, slot: 4 })
    clock.advance(1000 / TICK)
    for (const p of s.spots.splice(0)) { spots++; good += +p.good }
  }
  clock.advance(200)
  assert.deepEqual([n.stage, mine.nodes[n.id]!.stage, have(s.slots, wood), have([...man.hands.belt, ...man.bag], wood)], [1, 1, 50, 50])
  assert.ok(spots >= 9 && spots <= 16 && good < spots, `${spots} ${good}`)      // 石で16回。たまたま光る所に当たれば減る
  assert.equal(s.changes[0]?.node.id, n.id)
  assert.ok(Math.abs(Math.cos(s.changes[0]!.yaw - me.yaw) - 1) < .001)
  const late = placeOf(land)
  setStage(late.nodes[0]!, 1, late.boxes)      // 前に入ったときの残り
  join(late)
  clock.advance(200)
  assert.deepEqual(late.nodes.filter(o => o.stage).map(o => o.id), [n.id])
  setStage(n, 0, place.boxes)
})

test('ドラム缶は数回で割れ、部品が必ず散らばる。10〜20分で、人がいなければ戻る', () => {
  const drums = place.nodes.filter(n => n.kind.loot), n = drums.find(stand)!, me = stand(n)!, clock = new FakeClock(), scrap = make('scrap').item
  assert.ok(drums.length >= 20)
  for (const [id, least, most] of [['tool_rock', 4, 6], ['tool_stone_axe', 3, 4], ['tool_stone_pickaxe', 3, 4], ['tool_metal_axe', 1, 2]] as const) {
    const h = new Harvest(place, seeded(3))
    let hits = 0, r
    do { r = h.hit(me, tool(id), null, 0); hits++; assert.ok(r && !r.got && !r.spot) } while (!r.spill)
    assert.ok(hits >= least && hits <= most && r.spill.slots.some(s => s?.item === scrap), `${id} ${hits}`)
    h.step(599 * TICK, []); assert.equal(n.stage, 1, '早すぎる')
    h.step(1201 * TICK, [me]); assert.equal(n.stage, 1, '人がいるのに戻った')
    h.step(1201 * TICK, []); assert.equal(n.stage, 0)
  }
  const world = new World(place, [me.x, me.z], seeded(1)), [a, b] = linkPair(clock), mine = placeOf(land)
  runLoop(() => world.step(), clock)
  world.join(b)
  const s = new Session(a, clock, mine)
  clock.advance(200)
  const man = world.people[0]!
  Object.assign(man, me)
  man.hands.belt[0] = make('tool_rock')
  for (let t = 0; t < 8 * TICK; t++) { s.act({ right: 0, ahead: 0, yaw: me.yaw, pitch: me.pitch, buttons: BUTTON.fire, slot: 1 } as never); clock.advance(1000 / TICK) }
  assert.ok(n.stage === 1 && mine.nodes[n.id]!.stage === 1)
  assert.ok([...s.loose.values()].some(l => l.item === scrap), '画面に部品が落ちていない')
  setStage(n, 0, place.boxes)
})
