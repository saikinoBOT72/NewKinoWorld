// 通しの試験。本番の島の浜に石1つで目覚め、画面と同じ操作だけで、鉄のおのまで作る。歩く分は、道のりの時間だけ待って移る。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import body from '#content/body.json' with { type: 'json' }
import island from '#content/island.json' with { type: 'json' }
import { RECIPES } from '#shared/craft.ts'
import { ALL, BAG, BELT, ITEMS, STATION_OF, have, make } from '#shared/items.ts'
import { readLand } from '#shared/land.ts'
import { linkPair } from '#shared/link.ts'
import { eyeOf } from '#shared/loose.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { plan, spotFor } from '#shared/station.ts'
import { placeOf } from '#shared/wild.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'
import { standBy } from '../../shared/test/stand.ts'

const DETOUR = 1.4, SLOW = 10      // 木や坂をよける分、これより長くかかったら遅すぎる (分)
const no = (id: string) => ITEMS.findIndex(i => i.id === id)

test('石1つから、迷わなければ10分以内に鉄のおのまで進める。何かが足りなくて止まることはない', t => {
  const land = readLand(gunzipSync(readFileSync(new URL('../../../assets/island.bin', import.meta.url)))), clock = new FakeClock(), mine = placeOf(land)
  const world = new World(placeOf(land), island.start.spawns[0] as [number, number], seeded(5)), [a, b] = linkPair(clock)
  runLoop(() => world.step(), clock)
  world.join(b)
  const s = new Session(a, clock, mine)
  clock.advance(200)
  const man = world.people[0]!, from = clock.now(), log: string[] = []
  Object.assign(man, { bag: Array(BAG).fill(null), told: false })
  man.hands.belt = [make('tool_rock'), ...Array(BELT - 1).fill(null)]

  let look = { yaw: man.yaw, pitch: 0 }, slot = 1
  const wait = (ticks: number, buttons = 0) => { for (; ticks > 0; ticks--) { s.act({ right: 0, ahead: 0, ...look, buttons, slot }); clock.advance(1000 / TICK) } }
  const count = (id: string) => have(s.slots, no(id)), note = (what: string) => log.push(`${what} ${((clock.now() - from) / 60000).toFixed(1)}分`)
  const go = (to: { x: number; y: number; z: number }) => {
    wait(Math.ceil(Math.hypot(to.x - man.x, to.z - man.z) * DETOUR / body.speed.run * TICK))
    Object.assign(man, { x: to.x, y: to.y, z: to.z, vx: 0, vy: 0, vz: 0 })
    wait(5)
  }
  // 手元に持つ。かばんにあれば手元へ移す
  const hold = (id: string) => {
    let n = s.slots.findIndex(x => x?.item === no(id))
    assert.ok(n >= 0, `${id} を持っていない`)
    if (n >= BELT) { const to = s.slots.findIndex((x, k) => k < BELT && !x); s.move(n, to < 0 ? 1 : to, 1); n = to < 0 ? 1 : to }
    slot = n + 1
    wait(10)
    assert.equal(s.slots[n]?.item, no(id))
  }
  // いちばん近い物から順に、光る所を狙って、足りるまで採る
  const gather = (id: string, enough: number, tool: string) => {
    hold(tool)
    while (count(id) < enough) {
      const near = mine.nodes.filter(n => n.kind.item === id && !n.stage).sort((p, q) => far(p) - far(q))
      const found = near.slice(0, 20).map(n => ({ n, me: standBy(n, mine) })).find(f => f.me)
      assert.ok(found, `${id} が近くに無い`)
      const { n, me } = found
      go(me!)
      look = { yaw: me!.yaw, pitch: me!.pitch }
      s.spots.length = 0
      for (let k = 0; k < TICK * 200 && n.stages[n.stage] && count(id) < enough; k++) {
        const spot = s.spots.splice(0).at(-1)
        if (spot) look = spot.at ? toward(spot.at) : { yaw: me!.yaw, pitch: me!.pitch }
        wait(1, BUTTON.fire)
      }
    }
    note(`${id} ${enough}`)
  }
  const far = (n: typeof mine.nodes[number]) => Math.hypot(n.stages[0]!.x - man.x, n.stages[0]!.z - man.z)
  const toward = (at: { x: number; y: number; z: number }) => { const e = eyeOf(s.me!), x = at.x - e.x, z = at.z - e.z; return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(at.y - e.y, Math.hypot(x, z)) } }
  const craft = (id: string) => {
    const n = RECIPES.findIndex(r => r.item === no(id)), was = count(id)
    s.craft(n, 1)
    wait(TICK * RECIPES[n]!.time + 20)
    assert.equal(count(id), was + 1, `${id} が作れない`)
    note(id)
  }
  // 置ける所が見つかるまで、まわりを見る
  const build = (id: string) => {
    hold(id)
    for (let k = 0; k < 16; k++) {
      look = { yaw: k * Math.PI / 8, pitch: -.4 }
      wait(5)
      const kind = STATION_OF[no(id)]!, spot = spotFor(kind, s.me!, 0, mine)
      if (!plan(kind, spot, s.me!, [], mine).ok) continue
      s.build(slot - 1, spot)
      wait(10)
      if (!count(id)) return world.builds.at(-1)!.id
    }
    return assert.fail(`${id} を置く所が無い`)
  }
  const at = (id: string) => s.slots.findIndex((x, n) => n < ALL && x?.item === no(id))

  wait(10)
  gather('wood', 200, 'tool_rock')
  gather('stone', 130, 'tool_rock')
  craft('tool_stone_axe')
  craft('tool_stone_pickaxe')
  gather('stone', 350, 'tool_stone_pickaxe')
  gather('iron_ore', 100, 'tool_stone_pickaxe')
  gather('wood', 700, 'tool_stone_axe')
  craft('prop_mud_furnace')
  const fire = build('prop_mud_furnace')
  s.open(fire); wait(10)
  s.move(at('wood'), ALL, 80); s.move(at('iron_ore'), ALL + 1, 100); wait(10)
  s.light(fire)
  craft('prop_workbench')
  build('prop_workbench')
  s.open(fire)
  wait(TICK * 135)
  const iron = s.store.findIndex(x => x?.item === no('iron'))
  assert.equal(s.store[iron]?.count, 100, '鉄が溶けていない')
  s.move(ALL + iron, s.slots.findIndex((x, n) => n < ALL && !x), 100); wait(TICK * 10)
  note('鉄')
  craft('tool_metal_axe')

  const minutes = (clock.now() - from) / 60000
  t.diagnostic(log.join('、'))
  assert.ok(minutes < SLOW, `${minutes.toFixed(1)}分かかる`)
  assert.ok(man.hp === body.health && man.food > 30 && man.water > 30, '食べなくても、まだ余裕がある')
})
