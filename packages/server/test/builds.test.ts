// 施設の試験。置く、置けない所、作業台が要る物、炉とたき火。物は増えも減りもしない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import body from '#content/body.json' with { type: 'json' }
import table from '#content/stations.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { RECIPES } from '#shared/craft.ts'
import { ALL, BAG, BELT, ITEMS, STATION_OF, have, make, type Slot } from '#shared/items.ts'
import { INK, at, stroke } from '#shared/ink.ts'
import { DEV_LAG, lagged } from '#shared/lag.ts'
import { linkPair } from '#shared/link.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { FIRST, KINDS, isStation, modelOf, plan, spotFor, type Spot } from '#shared/station.ts'
import { roomOf, type Store } from '#shared/store.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { fold } from './yard.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), recipe = (id: string) => RECIPES.findIndex(r => r.item === no(id))
const ground = (height = (_x: number, _z: number) => 1) => ({ height, boxes: new Boxes(), stores: [] as Store[] })

function start(people: number, belt: string[], bag: Slot[] = [], height?: (x: number, z: number) => number) {
  const clock = new FakeClock(), world = new World(ground(height), [0, 0])
  runLoop(() => world.step(), clock)
  const join = (n: number) => { const [a, b] = linkPair(clock), place = ground(height); world.join(b); return { s: new Session(lagged(a, DEV_LAG, clock, seeded(n)), clock, place), place } }
  const all = Array.from({ length: people }, (_, n) => join(n + 1))
  clock.advance(1000)
  world.people.forEach((p, n) => {
    Object.assign(p, { x: n * 1.5, z: 0, yaw: 0, told: false })
    p.hands.belt = Array.from({ length: BELT }, (_, k) => !n && belt[k] ? make(belt[k]) : null)
    p.bag = Array.from({ length: BAG }, (_, k) => !n && bag[k] || null)
  })
  const wait = (n = 15, more = {}) => { for (; n > 0; n--) { for (const { s } of all) if (s.me) s.act({ right: 0, ahead: 0, yaw: 0, pitch: -.4, buttons: 0, slot: 1, ...more }); clock.advance(1000 / TICK) } }
  wait()
  const { s, place } = all[0]!, count = (id: string) => [...world.people.flatMap(p => [...p.hands.belt, ...p.bag]), ...world.loose, ...world.stores.flatMap(b => b.slots)].reduce((n, x) => n + (x?.item === no(id) ? x.count : 0), 0)
  // 今見ている所に、手元の from 番目を置く
  const put = (from: number, more: Partial<Spot> = {}) => { s.build(from, { ...spotFor(STATION_OF[s.slots[from]!.item]!, s.me!, 0, place), ...more }); wait() }
  return { clock, world, join, all, s, place, wait, count, put }
}

test('施設の表: 物、作り方、マスの数がそろう', () => {
  for (const k of KINDS.filter(k => !k.last)) {
    const id = k.of ?? k.id
    assert.ok(no(id) >= 0 && (recipe(id) >= 0 || id === 'prop_sign_boards_stand'), k.id)      // 立て札は、もう作れない
    if (k.sign) { const [w, h] = k.sign.grid ?? [72, 54]; assert.ok(w! * h! <= INK * 4, `${k.id}: 絵が入りきらない`) }
    assert.equal(roomOf(modelOf(k)) > 0, k.melt !== undefined || !!k.guard || !!k.chest || !!k.crush || !!k.power || !!k.compost || !!k.trap, `${k.id}: 燃やす物と解体機と発電機と箱にだけ、マスがある`)
  }
  assert.ok(RECIPES.filter(r => r.bench).every(r => KINDS.some(k => k.bench! >= r.bench!)))
  assert.ok(!RECIPES[recipe('prop_workbench')]!.bench && !RECIPES[recipe('prop_mud_furnace')]!.bench, '最初の施設は手で作れる')
})

test('目の前のマスに、前をこちらへ向けて置く。全員に同じ所に見え、後から来た人にも見える。片付けると手元に戻る', () => {
  const { world, all, s, place, join, clock, wait, put } = start(2, ['prop_workbench'])
  put(0)
  const [b] = world.builds
  assert.ok(b && b.y === 1 && b.turn === 0 && !s.me!.hands.belt[0])
  assert.ok(b.i % 1 === 0 && b.j * .25 < -1 && b.j * .25 > -4, `${b.i} ${b.j}`)
  const late = join(9)
  clock.advance(1000)
  for (const { place: p } of [...all, late]) assert.deepEqual(p.stores.map(({ id, x, y, z }) => [id, x, y, z]), place.stores.map(({ id, x, y, z }) => [id, x, y, z]))
  assert.ok(place.stores.length === 1 && isStation(place.stores[0]!) && place.boxes.ray({ x: 0, y: 2, z: 0 }, { x: 0, y: 2, z: -5 }) < 1)
  fold(world, s, FIRST, wait)
  assert.deepEqual([world.builds.length, s.slots[0]?.item, place.stores.length, place.boxes.ray({ x: 0, y: 2, z: 0 }, { x: 0, y: 2, z: -5 })], [0, no('prop_workbench'), 0, Infinity])
})

test('施設に刺さった矢は、火が替わっても残り、片付けると下に落ちて拾える', () => {
  const { clock, world, s, wait, put } = start(1, ['gun_hunting_bow', 'prop_mud_furnace'])
  put(1)
  const [b] = world.builds, yaw = Math.atan2(-b!.i * .25, -b!.j * .25), look = Math.atan2(.6 - body.stand.eye, Math.hypot(b!.i, b!.j) * .25)
  for (let n = 0; n < 60; n++) { s.act({ right: 0, ahead: 0, yaw, pitch: look, buttons: n < 40 ? BUTTON.fire : 0, slot: 1 }); clock.advance(1000 / TICK) }
  const [l] = world.loose
  assert.ok(l?.stuck && l.y > 1.1, `${JSON.stringify(l)} ${JSON.stringify(b)}`)
  s.light(FIRST); wait()
  assert.equal(world.loose[0]!.id, l.id)
  fold(world, s, FIRST, wait)
  assert.deepEqual([world.builds.length, world.loose.length, world.loose[0]!.stuck, world.loose[0]!.y, s.loose.size], [0, 1, null, 1, 1])
  s.take(world.loose[0]!.id); wait()
  assert.equal(world.loose.length, 0)
})

test('重なる、人がいる、遠い、急な坂、海には置けない。画面の答えも同じ', () => {
  const { world, s, place, put, wait } = start(2, ['prop_campfire', 'prop_campfire', 'prop_workbench', 'tool_rock'])
  put(0)
  assert.equal(world.builds.length, 1)
  const { i, j } = world.builds[0]!, spots: Spot[] = [{ i: i + 1, j, turn: 0 }, { i: -2, j: -2, turn: 0 }, { i: 4, j: -2, turn: 0 }, { i: 200, j: 0, turn: 0 }, { i: 32000, j: -32000, turn: 3 }]
  for (const spot of spots) {
    put(1, spot)
    assert.deepEqual([world.builds.length, plan(STATION_OF[no('prop_campfire')]!, spot, s.me!, world.people, place).ok], [1, false], JSON.stringify(spot))
  }
  s.build(3, { i: i + 8, j, turn: 0 }); s.build(200, { i: i + 8, j, turn: 0 }); s.build(5, { i: i + 8, j, turn: 0 }); wait()
  assert.equal(world.builds.length, 1, '施設でない物、空のマス')
  put(1, { i: i - 4, j, turn: 1 })
  assert.equal(world.builds.length, 2, 'すぐ隣には置ける')
  for (const height of [(_: number, z: number) => 1 - z, () => 0]) {
    const o = start(1, ['prop_workbench'], [], height)
    o.put(0)
    assert.deepEqual([o.world.builds.length, o.s.slots[0]?.item], [0, no('prop_workbench')])
  }
})

test('作業台が要る物は、近くにあるときだけ作り始められる', () => {
  const { s, wait, put, count, world } = start(1, ['prop_workbench'], [make('wood', 1000), make('iron', 1000)])
  s.craft(recipe('tool_metal_axe'), 1); wait()
  assert.deepEqual([s.works.length, count('iron')], [0, 1000])
  put(0)
  s.craft(recipe('tool_metal_axe'), 1); wait()
  assert.deepEqual([s.works.length, count('iron')], [1, 900])
  s.stop(s.works[0]!.id); wait()
  Object.assign(world.people[0]!, { x: 30 }); wait()
  s.craft(recipe('tool_metal_axe'), 1); wait()
  assert.deepEqual([s.works.length, count('iron')], [0, 1000])
})

test('上の作業台ほど、良い物を作れる。小銃は2から。次の台は、1つ前の台で作る。上の台は、下の台も兼ねる', () => {
  for (const [bench, can] of [['prop_workbench', [1, 1, 0, 0]], ['prop_workbench_2', [1, 1, 1, 1]], ['prop_workbench_3', [1, 1, 1, 1]]] as [string, number[]][]) {
    const { s, wait, put, world } = start(1, [bench], [make('wood', 1000), make('iron', 1000), make('scrap', 1000), make('good_iron', 100)])
    put(0)
    assert.equal(world.builds.length, 1, bench)
    world.people[0]!.works.known.add(recipe('gun_semi_rifle'))
    assert.deepEqual(['tool_metal_axe', 'prop_workbench_2', 'gun_semi_rifle', 'prop_workbench_3'].map(id => {
      s.craft(recipe(id), 1); wait()
      const did = s.works.length
      if (did) { s.stop(s.works[0]!.id); wait() }
      return did
    }), can, bench)
  }
})

test('収納箱: だれでも開けられ、空なら片付けられる。叩くと壊れて、中身が散らばる', () => {
  const { clock, world, all, s, put, wait, count } = start(2, ['prop_storage_small', 'tool_metal_axe'], [make('wood', 100)]), you = all[1]!.s
  put(0)
  assert.equal(world.builds.length, 1)
  s.open(FIRST); wait()
  assert.equal(s.store.length, roomOf('prop_storage_small'))
  s.move(BELT, ALL, 100); wait(TICK)
  Object.assign(world.people[1]!, { x: .5 }); wait()
  you.open(FIRST); wait(); fold(world, you, FIRST, wait, 1)
  assert.deepEqual([you.store[0]?.count, world.builds.length], [100, 1], '中身があれば片付かない')
  const box = world.stores[0]!.at, eye = 1.6, pitch = Math.atan2(.3 - eye, Math.hypot(box.x, box.z)), yaw = Math.atan2(-box.x, -box.z)
  for (let n = 0; n < TICK * 120 && world.builds.length; n++) { s.act({ right: 0, ahead: 0, yaw, pitch, buttons: BUTTON.fire, slot: 2 }); clock.advance(1000 / TICK) }
  assert.deepEqual([world.builds.length, world.loose.reduce((n, l) => n + l.count, 0), count('wood')], [0, 100, 100])
})

test('炉: 薪が燃えて炭が残り、鉱石が溶ける。止めると止まり、いなくても進み、中身がある間は片付けられない', () => {
  const { s, wait, put, count, world } = start(1, ['prop_mud_furnace'], [make('wood', 60), make('iron_ore', 30)]), { burn: { time, part } } = table, box = () => world.stores.find(b => b.at.id >= FIRST)!.slots
  put(0)
  s.light(FIRST); wait()
  assert.equal(world.builds[0]!.lit, false, '薪が無ければ、すぐ消える')
  s.open(FIRST); wait()
  assert.equal(s.store.length, roomOf('prop_mud_furnace'))
  s.move(BELT, ALL, 60); s.move(BELT + 1, ALL + 1, 30); wait()
  fold(world, s, FIRST, wait)
  assert.equal(world.builds.length, 1)
  s.light(FIRST); wait(TICK * 15)
  assert.ok(world.builds[0]!.lit && count('iron') >= 4 && count('iron') <= 5, `鉄 ${count('iron')}`)
  assert.equal(count('iron') + count('iron_ore'), 30)
  assert.deepEqual(s.store.map(x => x?.count), box().map(x => x?.count), '開けている人に、すぐ見える')
  s.light(FIRST); wait()
  const { length } = s.store, was = count('iron')
  wait(TICK * 5)
  assert.deepEqual([count('iron'), length], [was, 6])
  s.light(FIRST); s.shut(); wait()
  Object.assign(world.people[0]!, { x: 500 })
  wait(TICK * (60 * time + 5))
  assert.deepEqual([count('iron'), count('iron_ore'), count('wood'), count('charcoal'), world.builds[0]!.lit], [30, 0, 0, 60 * part, false])
})

test('置き場が無いと、溶けず、炭が残せなければ消える。たき火は鉱石を溶かさない', () => {
  const { s, wait, put, count, world } = start(1, ['prop_campfire']), box = () => world.stores[0]!.slots
  put(0)
  const full = [make('wood', 100), make('iron_ore', 50), ...Array(4).fill(0).map(() => make('stone', 5))]
  full.forEach((x, n) => { box()[n] = x })
  s.light(FIRST); wait(TICK * 10)
  assert.deepEqual([count('iron_ore'), count('iron'), count('charcoal'), world.builds[0]!.lit], [50, 0, 0, false])
  box()[2] = null
  s.light(FIRST); wait(TICK * 10)
  assert.ok(count('charcoal') >= 3 && world.builds[0]!.lit)
  assert.equal(have(box(), no('iron_ore')), 50)
})

test('ランタンは、誰が使っても点くか消え、燃料なしで点いたまま残る。外すと物に戻る', () => {
  const { all, s, place, wait, put, count, world, join, clock } = start(2, ['prop_lanterns_oil']), lit = () => world.builds[0]!.lit
  put(0)
  assert.deepEqual([world.builds.length, lit()], [1, false])
  all[1]!.s.light(FIRST); wait(TICK * 60)
  assert.ok(lit() && place.stores.some(b => isStation(b) && b.lit))
  const late = join(9)
  clock.advance(1000)
  assert.ok(late.place.stores.some(b => isStation(b) && b.lit), '後から来た人にも点いて見える')
  const next = new World(ground(), [0, 0])
  next.load(new Map([...world.save()]))
  assert.ok(next.builds[0]!.lit, '続きでも点いている')
  s.light(FIRST); wait()
  assert.equal(lit(), false)
  fold(world, s, FIRST, wait)
  assert.deepEqual([world.builds.length, count('prop_lanterns_oil')], [0, 1])
})

test('食卓にランタンを置ける。食卓を誰かが外すと、物に戻り、ランタンは点いたまま床に落ちる。作業台は食卓に乗らない', () => {
  const { all, s, wait, put, count, world } = start(2, ['prop_plank_table_table', 'prop_lanterns_oil', 'prop_plank_table_bench', 'prop_workbench'])
  put(0)
  const [table] = world.builds
  put(1, { i: table!.i + 3, j: table!.j + 1 })
  assert.equal(world.builds.length, 2)
  const lamp = () => world.builds.find(b => KINDS[b.kind]!.lamp)!
  assert.ok(lamp().y > 1.7 && lamp().y < 1.85, `${lamp().y}`)
  put(3, { i: table!.i, j: table!.j })
  assert.equal(world.builds.length, 2, '作業台は食卓に乗らない')
  s.light(lamp().id); wait()
  fold(world, all[1]!.s, table!.id, wait, 1)
  assert.deepEqual([world.builds.length, count('prop_plank_table_table'), lamp().y, lamp().lit], [1, 1, 1, true])
  put(3, { i: lamp().i, j: lamp().j })
  assert.equal(world.builds.length, 1, '低いランタンにも、作業台は重ならない')
  put(2)
  assert.equal(world.builds.length, 2)
})

test('敷物は踏め、上に家具を置ける。家具にも敷物にも重ねて敷けない。外すと物に戻り、家具はそのまま', () => {
  const { s, place, wait, put, count, world } = start(1, ['prop_braided_rug', 'prop_plank_table_table', 'prop_braided_rug'])
  put(0)
  const [rug] = world.builds
  assert.ok(rug && !place.boxes.near(rug.i * .25 + 1, rug.j * .25 + .75, .3, 1, 2).length, '当たりが無い')
  put(2, { i: rug.i + 1, j: rug.j })
  assert.equal(world.builds.length, 1, '敷物は重ならない')
  put(1, { i: rug.i, j: rug.j - 2 })
  assert.deepEqual(world.builds.map(b => b.y), [1, 1], '家具は同じ床に立つ')
  fold(world, s, rug.id, wait)
  assert.deepEqual([world.builds.length, count('prop_braided_rug'), world.builds[0]!.y], [1, 2, 1])
  put(0, { i: rug.i, j: rug.j })
  assert.equal(world.builds.length, 1, '家具の下には敷けない')
})

test('看板の絵は、近くの人と後から近づいた人に見え、保存に残る。外すと物に戻り、絵は消える', () => {
  const { all, s, place, wait, put, count, world, join, clock } = start(2, ['prop_sign_boards_stand', 'prop_sign_boards_stand']), ink = new Uint8Array(INK)
  put(0)
  stroke(ink, { x: 5, y: 5 }, { x: 60, y: 40 }, 1.1, 2); stroke(ink, { x: 5, y: 5 }, { x: 5, y: 5 }, 3, 0)
  assert.deepEqual([at(ink, 5, 5), at(ink, 32, 22), at(ink, 60, 5)], [0, 2, 0])
  s.draw(FIRST, ink); wait()
  for (const { s: one } of all) assert.deepEqual(one.inks.get(FIRST), ink)
  const next = new World(ground(), [0, 0])
  next.load(new Map([...world.save()]))
  assert.equal(next.save().get('builds'), world.save().get('builds'))
  assert.ok(world.save().get('builds')!.includes('"ink"'))
  const late = join(9)
  while (world.people.length < 3) clock.advance(10)
  world.people.at(-1)!.x = 200
  clock.advance(1000)
  assert.ok(late.place.stores.length === 1 && !late.s.inks.size, '遠い人には送らない')
  world.people.at(-1)!.x = 3
  clock.advance(1000)
  assert.deepEqual(late.s.inks.get(FIRST), ink)
  fold(world, s, FIRST, wait)
  assert.deepEqual([world.builds.length, count('prop_sign_boards_stand'), s.inks.size, place.stores.length], [0, 2, 0, 0])
  put(1)
  assert.ok(world.builds.length === 1 && !world.save().get('builds')!.includes('"ink"'))
})

test('樹皮のおけは、1時間に50たまり、100で止まる。手の水筒に入れるか、じかに飲む。誰でも使え、外すと物に戻る', () => {
  const { all, s, place, wait, put, count, world } = start(2, ['prop_rain_catch', 'water_canteen']), [me, other] = world.people as [typeof world.people[0], typeof world.people[0]]
  // 人のいない世界で時間を進め、水の量を保存から読む
  const alone = new World(ground(), [0, 0]), wet = (w: World) => JSON.parse(w.save().get('builds')!)[0].wet ?? 0
  put(0)
  me.water = 50
  s.light(FIRST); wait()
  assert.ok(me.water < 50.1 && world.builds[0]!.level === 0, '空')
  const rows = world.save(), builds = JSON.parse(rows.get('builds')!), full = (n: number) => new Map(rows).set('builds', JSON.stringify([{ ...builds[0], wet: n }]))
  alone.load(full(20))
  for (let k = 0; k < TICK * 360; k++) alone.step()
  assert.ok(Math.abs(wet(alone) - 25) < .1 && alone.builds[0]!.level === 4, `6分で5 ${wet(alone)}`)
  alone.load(full(99.99))
  for (let k = 0; k < TICK * 5; k++) alone.step()
  assert.deepEqual([wet(alone), alone.builds[0]!.level], [100, 15])
  world.load(full(100)); wait()
  other.water = 40
  all[1]!.s.light(FIRST); wait()
  assert.ok(Math.abs(other.water - 65) < 1, `${other.water}`)
  me.hands.belt[0] = me.hands.belt[1]!; me.hands.belt[1] = null
  s.light(FIRST); wait()
  assert.deepEqual([me.hands.belt[0]!.load, world.builds[0]!.level, place.stores.some(b => isStation(b) && b.level === 0)], [75, 0, true])
  fold(world, s, FIRST, wait)
  assert.deepEqual([world.builds.length, count('prop_rain_catch')], [0, 1])
})

test('布の雨水受けは、1時間に100たまり、300で止まる。外すと物に戻る', () => {
  const { s, wait, put, count, world } = start(1, ['prop_rain_collector', 'water_canteen']), me = world.people[0]!
  const alone = new World(ground(), [0, 0]), wet = () => JSON.parse(alone.save().get('builds')!)[0].wet
  put(0)
  const rows = world.save(), builds = JSON.parse(rows.get('builds')!), full = (n: number) => new Map(rows).set('builds', JSON.stringify([{ ...builds[0], wet: n }]))
  alone.load(full(20))
  for (let k = 0; k < TICK * 360; k++) alone.step()
  assert.ok(Math.abs(wet() - 30) < .1 && alone.builds[0]!.level === 2, `6分で10 ${wet()}`)
  alone.load(full(299.99))
  for (let k = 0; k < TICK * 5; k++) alone.step()
  assert.deepEqual([wet(), alone.builds[0]!.level], [300, 15])
  world.load(full(290)); wait()
  me.hands.belt[0] = me.hands.belt[1]!; me.hands.belt[1] = null
  s.light(FIRST); wait()
  assert.deepEqual([me.hands.belt[0]!.load, world.builds[0]!.level], [100, 10])
  fold(world, s, FIRST, wait)
  assert.deepEqual([world.builds.length, count('prop_rain_collector')], [0, 1])
})

test('海水の釜は、まきを燃やす間、海水25を20秒で真水にする。海水は海からくみ、飲めず、捨てると空の水筒に戻る', () => {
  const { s, place, wait, put, clock, world } = start(1, ['water_canteen', 'prop_sea_still'], [{ ...make('wood'), count: 30 }], (_, z) => z < -1.2 && z > -6 && sea ? -1 : 1), me = world.people[0]!, flask = () => { const f = me.hands.belt[0]!; return [ITEMS[f.item]!.id, f.load] }
  const look = (pitch: number, buttons: number, n: number) => { for (; n > 0; n--) { s.act({ right: 0, ahead: 0, yaw: 0, pitch, buttons, slot: 1 }); clock.advance(1000 / TICK) } }
  sea = true
  s.flask(0); wait()
  assert.deepEqual(flask(), ['water_canteen', 0], '海を見ていない')
  me.y = .1
  look(-.9, 0, 5); s.flask(0); look(-.9, 0, 15)
  assert.deepEqual(flask(), ['water_salt', 100])
  me.water = 50
  look(-.9, BUTTON.fire, 60); look(-.9, 0, 10)
  assert.ok(me.water < 50 && flask()[0] === 'water_canteen' && flask()[1] === 0, '飲めずに捨てる')
  look(-.9, 0, 5); s.flask(0); look(-.9, 0, 15)
  sea = false
  me.y = 1
  put(1)
  s.flask(FIRST); wait()
  const b = () => { const { level, brine, lit } = world.builds[0]!; return [level, brine, lit] }
  assert.deepEqual([...flask(), ...b()], ['water_canteen', 0, 0, 8, false])
  s.open(FIRST); wait(); s.move(6, ALL, 30); wait(); s.light(FIRST); wait(TICK * 20)
  const kept = JSON.parse(world.save().get('builds')!)[0]
  assert.ok(Math.abs(kept.wet - 25) < 2 && Math.abs(kept.wet + kept.salt - 100) < .01, JSON.stringify(kept))
  s.flask(FIRST); wait()
  assert.ok(flask()[0] === 'water_canteen' && Math.abs(Number(flask()[1]) - 25) < 3 && b()[2] && place.stores.some(x => isStation(x) && x.brine === world.builds[0]!.brine))
  wait(TICK * 45)
  assert.ok(!b()[2] && JSON.parse(world.save().get('builds')!)[0].salt > 0, 'まきが切れると止まる')
})

test('木枠の畑: 種をまき、水筒の水を注ぐと、ぬれている間だけ育つ。芋は1時間で実り、3つと種が採れる。乾いても枯れない', () => {
  const { s, wait, put, count, world } = start(1, ['prop_raised_planter', 'seeds_potato', 'water_canteen']), me = world.people[0]!, alone = new World(ground(), [0, 0], () => .9)
  const kept = (w: World) => JSON.parse(w.save().get('builds')!)[0], b = () => world.builds[0]!, hold = (id: string) => { const n = me.hands.belt.findIndex(x => x?.item === no(id)), { belt } = me.hands; [belt[0], belt[n]] = [belt[n]!, belt[0]!] }
  put(0)
  s.tend(FIRST); wait()
  assert.equal(b().sprouts, 0, '手が空')
  me.hands.belt[1]!.count = 6
  hold('seeds_potato')
  for (let k = 0; k < 6; k++) { s.tend(FIRST); wait() }
  assert.deepEqual([b().sprouts, count('seeds_potato')], [0x1111, 2], '4株まで')
  hold('water_canteen'); me.hands.belt[0]!.load = 100
  const rows = world.save(), with_ = (more: object) => new Map(rows).set('builds', JSON.stringify([{ ...kept(world), ...more }])), run = (sec: number) => { for (let k = 0; k < TICK * sec; k++) alone.step() }
  alone.load(with_({})); run(60)
  assert.equal(kept(alone).row[0][1], 0, '乾いていると育たない')
  s.tend(FIRST); wait()
  assert.deepEqual([me.hands.belt[0]!.load, b().level], [0, 15])
  alone.load(with_({ wet: 50 })); run(360)
  assert.ok(kept(alone).row.every((p: [string, number]) => p[0] === 'potato' && Math.abs(p[1] - .1) < .001) && Math.abs(kept(alone).wet - 48) < .05, JSON.stringify(kept(alone)))
  alone.load(with_({ wet: .01, row: [['potato', .4995], 0, 0, 0] })); run(20)
  assert.deepEqual([kept(alone).wet, alone.builds[0]!.sprouts], [undefined, 2], '途中の形になり、乾いて止まる')
  world.load(with_({ wet: 50, row: [['potato', 1], ['potato', .2], ['no', .2], ['potato', 1]] })); wait()
  assert.equal(b().sprouts, 0x3013)
  for (const n of [1, 2]) { s.tend(FIRST); wait(); assert.equal(count('potato'), n * 3) }
  assert.ok(b().sprouts === 0x0010 && count('seeds_potato') >= 4 && count('seeds_potato') <= 6)
  // とうもろこしは40分、かぼちゃは2時間で実る
  alone.load(with_({ wet: 50, row: [['corn', 0], ['pumpkin', 0], ['corn', 1], ['pumpkin', 1]] })); run(360)
  assert.ok(Math.abs(kept(alone).row[0][1] - .15) < .001 && Math.abs(kept(alone).row[1][1] - .05) < .001 && alone.builds[0]!.sprouts === 0x9674, JSON.stringify(kept(alone)))
  world.load(with_({ wet: 50, row: [['corn', 1], ['pumpkin', 1], 0, 0] })); wait()
  for (let k = 0; k < 2; k++) { s.tend(FIRST); wait() }
  assert.deepEqual([b().sprouts, count('corn'), count('pumpkin')], [0, 2, 1])
  assert.ok(count('seeds_corn') >= 1 && count('seeds_pumpkin') >= 1)
  // 肥料は、採るより先にまかれ、次に採る4株の数を2倍にする。種はふえない
  world.load(with_({ wet: 50, rich: 1, row: [['potato', 1], ['potato', 1], 0, 0] })); wait()
  const [had, seeds] = [count('potato'), count('seeds_potato')]
  me.hands.belt[0] = make('fertilizer', 2)
  s.tend(FIRST); wait()
  assert.deepEqual([count('potato') - had, count('fertilizer'), b().rich], [6, 2, 0], '効き目が残る間は、まかない')
  s.tend(FIRST); wait()
  assert.deepEqual([count('potato') - had, count('fertilizer'), b().rich, s.me && kept(world).rich], [6, 1, 4, 4])
  s.tend(FIRST); wait()
  assert.deepEqual([count('potato') - had, b().rich, b().sprouts], [12, 3, 0])
  assert.ok(count('seeds_potato') - seeds >= 2 && count('seeds_potato') - seeds <= 4)
  fold(world, s, FIRST, wait)
  assert.deepEqual([world.builds.length, count('prop_raised_planter')], [0, 1])
})
let sea = false
