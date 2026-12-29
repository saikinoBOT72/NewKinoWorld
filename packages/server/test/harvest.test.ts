// 木と岩を採る試験。本番の島で、振る、減る、光る所、消える、戻る。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import table from '#content/gather.json' with { type: 'json' }
import { reached, setStage, type Node } from '#shared/gather.ts'
import { TOOLS } from '#shared/hands.ts'
import { ITEMS, have, make } from '#shared/items.ts'
import { readLand } from '#shared/land.ts'
import { linkPair } from '#shared/link.ts'
import { eyeOf } from '#shared/loose.ts'
import { newBody } from '#shared/move.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { placeOf } from '#shared/wild.ts'
import { Harvest, type Spot } from '#server/harvest.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

const land = readLand(gunzipSync(readFileSync(new URL('../../../assets/island.bin', import.meta.url)))), place = placeOf(land)
const tool = (id: string) => TOOLS.find(t => t.id === id)!, find = (item: string, hp: number) => place.nodes.filter(n => n.kind.item === item && n.kind.hp === hp)
// 物のそばに立ち、そちらを向く。届く所が無ければ null
function stand(n: Node) {
  const t = n.stages[0]!, box = t.boxes[0]!, x = (box.low[0] + box.high[0]) / 2, z = (box.low[2] + box.high[2]) / 2
  for (let k = 0; k < 8; k++) for (const far of [1.3, 1.7]) {
    const a = k * Math.PI / 4, b = newBody(x + Math.sin(a) * far, z + Math.cos(a) * far, place)
    if (Math.abs(b.y - place.height(b.x, b.z)) > .3 || place.boxes.near(b.x, b.z, .4, b.y + .31, b.y + 1.9).length) continue
    const me = { ...b, yaw: a, pitch: n.kind.by === 'wood' ? -.2 : -.8 }
    if (reached(eyeOf(me), me, place)?.node === n) return me
  }
  return null
}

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
    for (; n.stages[n.stage] && hits < 199; hits++) {
      const at: { yaw: number; pitch: number } = me
      if (aim && spot) { const { x, y, z } = spot.at, dx = x - eye.x, dz = z - eye.z; Object.assign(at, { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(y - eye.y, Math.hypot(dx, dz)) }) }
      const r = h.hit(me, tool(id), spot, 0)
      if (!r) { Object.assign(me, stand(n) ?? {}); continue }
      assert.equal(ITEMS[r.got.item]!.id, n.kind.item)
      if (aim && spot) assert.ok(r.good)
      sum += r.got.count
      spot = r.spot
      if (stages.at(-1) !== n.stage) stages.push(n.stage)
    }
    assert.equal(sum, n.kind.hp * n.kind.per)
    const box = n.stages[0]!.boxes[0]!, mid = { x: (box.low[0] + box.high[0]) / 2, z: (box.low[2] + box.high[2]) / 2 }
    assert.equal(place.boxes.near(mid.x, mid.z, .1, box.low[1] + .4, box.high[1]).length, 0, '当たりが残る')
    h.step(table.back[1]! * TICK, [mid]); assert.equal(n.stage, n.stages.length, '人がいる間は戻らない')
    h.step(table.back[1]! * TICK, []); assert.equal(n.stage, 0)
    assert.deepEqual([h.changed, h.news().at(-1)?.stage], [[], 0])
    return { hits, stages }
  }
  const tree = find('wood', 600).find(stand)!, rock = find('stone', 1000).find(stand)!
  const slow = run(tree, 'tool_stone_axe', false).hits, fast = run(tree, 'tool_stone_axe', true).hits
  assert.ok(slow === 15 && fast < slow * .65, `${slow} ${fast}`)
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
  for (let k = 0; k < TICK * 12; k++) {
    s.act({ right: 0, ahead: 0, yaw: me.yaw, pitch: me.pitch, buttons: BUTTON.fire, slot: 4 })
    clock.advance(1000 / TICK)
    for (const p of s.spots.splice(0)) { spots++; good += +p.good }
  }
  clock.advance(200)
  assert.deepEqual([n.stage, mine.nodes[n.id]!.stage, have(s.slots, wood), have([...man.hands.belt, ...man.bag], wood)], [1, 1, 100, 100])
  assert.ok(spots >= 6 && spots <= 10 && good < spots, `${spots} ${good}`)      // 石で10回。たまたま光る所に当たれば減る
  assert.equal(s.changes[0]?.node.id, n.id)
  assert.ok(Math.abs(Math.cos(s.changes[0]!.yaw - me.yaw) - 1) < .001)
  const late = placeOf(land)
  setStage(late.nodes[0]!, 1, late.boxes)      // 前に入ったときの残り
  join(late)
  clock.advance(200)
  assert.deepEqual(late.nodes.filter(o => o.stage).map(o => o.id), [n.id])
  setStage(n, 0, place.boxes)
})
