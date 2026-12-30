// 通しの試験。本番の島の浜に石1つで目覚め、画面と同じ操作だけで、鉄のおのまで作る。部品は、島の箱とドラム缶を回って集める。歩く分は、道のりの時間だけ待って移る。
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

const DETOUR = 1.4, PACE = [15, 60] as const      // 木や坂をよける分、かかる時間の幅 (分)。迷わず、襲われず、休まない人の時間で、ふつうの人はこの2〜3倍
const no = (id: string) => ITEMS.findIndex(i => i.id === id)

test('石1つから、迷わなければ1時間以内に鉄のおのまで進めるが、15分はかかる。何かが足りなくて止まることはない', t => {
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
  // 手で摘む
  const pick = (id: string, enough: number) => {
    while (count(id) < enough) {
      const n = mine.nodes.filter(n => n.kind.item === id && !n.stage).sort((p, q) => far(p) - far(q))[0]
      assert.ok(n, `${id} が近くに無い`)
      go({ ...n.stages[0]!, x: n.stages[0]!.x + .8 })
      const was = count(id)
      s.pick(n.id); wait(10)
      assert.ok(count(id) > was, `${id} を摘めない`)
    }
    note(`${id} ${enough}`)
  }
  // 漁る箱とドラム缶を、近い順に1回ずつ回り、欲しい物だけ取る。全部回ったら、戻るまで待つ
  const loot = (id: string, enough: number, tool: string) => {
    const stop = [...mine.stores.filter(b => typeof b.stock === 'string').map(box => ({ box, x: box.x, z: box.z })), ...mine.nodes.filter(n => n.kind.loot && standBy(n, mine)).map(drum => ({ drum, x: drum.stages[0]!.x, z: drum.stages[0]!.z }))]
    let left: typeof stop = []
    hold(tool)
    for (let k = 0; count(id) < enough; k++) {
      assert.ok(k < 300, `${id} が集まらない`)
      if (k && !left.length) { go({ x: man.x + 40, y: man.y, z: man.z }); wait(TICK * 300) }
      if (!left.length) left = [...stop]
      const next = left.reduce((p, q) => Math.hypot(p.x - man.x, p.z - man.z) < Math.hypot(q.x - man.x, q.z - man.z) ? p : q)
      left.splice(left.indexOf(next), 1)
      if ('box' in next) {
        const b = next.box
        go({ x: b.x, y: b.y, z: b.z + 1 })
        s.open(b.id); wait(10)
        for (let n = 0; n < s.store.length; n++) if (s.store[n]?.item === no(id)) { const to = s.slots.findIndex((x, k) => k >= BELT && k < ALL && (!x || x.item === no(id))); s.move(ALL + n, to, s.store[n]!.count); wait(TICK) }
        s.shut(); wait(2)
      } else {
        const n = next.drum
        if (n.stage) continue
        const me = standBy(n, mine)!
        go(me)
        look = { yaw: me.yaw, pitch: me.pitch }
        for (let k = 0; k < TICK * 12 && !n.stage; k++) wait(1, BUTTON.fire)
        assert.ok(n.stage, 'ドラム缶が割れない')
        wait(10)
        for (const l of [...s.loose.values()].filter(l => l.item === no(id) && Math.hypot(l.x - n.stages[0]!.x, l.z - n.stages[0]!.z) < 2)) { s.take(l.id); wait(10) }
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
  pick('cloth', 30)
  gather('stone', 300, 'tool_stone_pickaxe')
  gather('iron_ore', 200, 'tool_stone_pickaxe')
  gather('wood', 1020, 'tool_stone_axe')
  craft('prop_mud_furnace')
  const fire = build('prop_mud_furnace')
  s.open(fire); wait(10)
  s.move(at('wood'), ALL, 320); s.move(at('iron_ore'), ALL + 1, 200); wait(10)
  s.light(fire)
  const home = { x: man.x, y: man.y, z: man.z }, lit = clock.now()
  s.shut(); wait(2)
  loot('scrap', 25, 'tool_stone_pickaxe')
  go(home)
  wait(Math.max(0, Math.ceil((620 - (clock.now() - lit) / 1000) * TICK)))
  s.open(fire); wait(10)
  const iron = s.store.findIndex(x => x?.item === no('iron'))
  assert.equal(s.store[iron]?.count, 200, '鉄が溶けていない')
  s.move(ALL + iron, s.slots.findIndex((x, n) => n < ALL && !x), 200); wait(TICK * 10)
  note('鉄 200')
  craft('prop_workbench')
  build('prop_workbench')
  craft('tool_metal_axe')

  const minutes = (clock.now() - from) / 60000
  t.diagnostic(log.join('、'))
  assert.ok(minutes > PACE[0] && minutes < PACE[1], `${minutes.toFixed(1)}分かかる`)
  assert.ok(man.hp === body.health && man.food > 10 && man.water > 10, '食べなくても、まだ余裕がある')
})
