// 保存の試験。写して戻すと同じ世界になる、いつ止めても物が増えない、出て戻ると続きから、書けないときと新しい版。
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import island from '#content/island.json' with { type: 'json' }
import { ALL, BAG, ITEMS, STATION_OF, make } from '#shared/items.ts'
import { readLand } from '#shared/land.ts'
import { linkPair } from '#shared/link.ts'
import { trapped } from '#shared/move.ts'
import { REFUSE, TICK } from '#shared/protocol.ts'
import { spotFor } from '#shared/station.ts'
import { placeOf } from '#shared/wild.ts'
import { Keeper, Newer, type Rows, type Shelf } from '#server/keep.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { sqliteShelf } from '../entry/sqlite.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

const land = readLand(gunzipSync(readFileSync(new URL('../../../assets/island.bin', import.meta.url)))), no = (id: string) => ITEMS.findIndex(i => i.id === id)
const ME = 'a1'.repeat(16), YOU = 'b2'.repeat(16)

function start(rows?: Rows) {
  const clock = new FakeClock(), place = placeOf(land), world = new World(place, island.start.spawns[0] as [number, number], seeded(3))
  if (rows) world.load(rows)
  runLoop(() => world.step(), clock)
  const join = (key?: string) => { const [a, b] = linkPair(clock), s = new Session(a, clock, placeOf(land), key); world.join(b); clock.advance(200); return s }
  const wait = (s: Session, n: number, more = {}) => { for (; n > 0; n--) { s.act({ right: 0, ahead: 0, yaw: s.me!.yaw, pitch: -.4, buttons: 0, slot: 1, ...more }); clock.advance(1000 / TICK) } }
  return { clock, world, place, join, wait }
}
const parts = (rows: Rows) => Object.fromEntries([...rows].map(([name, text]) => [name, JSON.parse(text)]))
// 名前と数の組を全部さがして、物ごとに足す。並んでいる作り物は、材料の代わりに回数を数える
function sum(rows: Rows) {
  const all: Record<string, number> = {}, add = (id: string, n: number) => { all[id] = (all[id] ?? 0) + n }
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { if (typeof v[0] === 'string' && v.length === 3) add(v[0], v[1]); else v.forEach(walk) }
    else if (v && typeof v === 'object') { if ('left' in v && 'item' in v) add(`作る ${v.item}`, v.left as number); Object.values(v).forEach(walk) }
  }
  walk(parts(rows))
  return all
}
class Memory implements Shelf {
  rows: Rows = new Map()
  puts: string[][] = []
  broken = false
  async read() { return new Map(this.rows) }
  async write(put: [string, string][], drop: string[]) {
    if (this.broken) throw new Error('書けない')
    this.puts.push(put.map(([name]) => name))
    for (const [name, text] of put) this.rows.set(name, text)
    for (const name of drop) this.rows.delete(name)
  }
}

// 施設、火、箱、落ちている物、作りかけ、減った木と岩、体の様子がそろった世界
function busy() {
  const w = start(), s = w.join(ME), man = w.world.people[0]!
  w.wait(s, 5)
  Object.assign(man, { hp: 61, food: 40.5, water: 12.25, bleed: 7, told: false })
  man.hands.belt = [make('gun_semi_rifle'), make('prop_campfire'), null, null, null, null]
  man.bag = [make('wood', 900), make('stone', 500), make('rifle_ammo', 33), ...Array(BAG - 3).fill(null)]
  w.wait(s, 5, { slot: 2 })
  for (let spin = 0; spin < 4 && !w.world.builds.length; spin++) { s.build(1, spotFor(STATION_OF[no('prop_campfire')]!, s.me!, spin, w.place)); w.wait(s, 5, { slot: 2, yaw: s.me!.yaw + .8 }) }
  assert.equal(w.world.builds.length, 1)
  const fire = w.world.builds[0]!.id
  s.open(fire); w.wait(s, 5, { slot: 2 })
  assert.ok(s.store.length)
  s.move(6, ALL, 50); w.wait(s, 5); s.light(fire); w.wait(s, 40)
  s.craft(3, 5); w.wait(s, 100)
  s.drop(7, 30); w.wait(s, 10)
  return { ...w, s, man }
}

test('写して戻すと、同じ世界になり、続きが進む', () => {
  const { world } = busy(), rows = world.save(), p = parts(rows)
  assert.ok(p.builds[0].lit && p.builds[0].fire.left && p.floor.length && p['man 0'].works.all[0].left < 5, JSON.stringify([p.builds, p.floor, p['man 0'].works]))
  const still = new World(placeOf(land), [0, 0])
  still.load(rows)
  assert.deepEqual(parts(still.save()), p)
  const next = start(rows)
  const s = next.join(ME), man = next.world.people[0]!
  assert.deepEqual([man.hp, man.bleed, man.hands.slot, s.works.length, s.loose.size], [p['man 0'].hp, p['man 0'].bleed, 1, 1, p.floor.length])
  assert.ok(Math.hypot(man.x - p['man 0'].x, man.y - p['man 0'].y, man.z - p['man 0'].z) < .1)
  assert.deepEqual(s.slots.map(x => x?.count), [...man.hands.belt, ...man.bag].map(x => x?.count))
  next.wait(s, 400)
  assert.equal(s.works.length, 0)
  assert.ok(next.world.builds[0]!.lit)
})

test('木と岩の減りと、漁る箱の中身も残る', () => {
  const { world, place } = start(), node = place.nodes.findIndex(n => n.kind.stages && n.kind.stages.length > 1), rows = world.save(), at = `${place.nodes[node]!.stages[0]!.model} ${place.nodes[node]!.stages[0]!.x.toFixed(2)} ${place.nodes[node]!.stages[0]!.z.toFixed(2)}`
  rows.set('tick', '1000').set('harvest', JSON.stringify([{ at, stage: 1, hp: 5, back: 1060, yaw: 1 }, { at: '無い木 0 0', stage: 1, hp: 5, back: 1060, yaw: 1 }]))
  const next = start(rows)
  assert.equal(next.place.nodes[node]!.stage, 1)
  assert.equal(parts(next.world.save()).harvest.length, 1)
  assert.equal(next.world.save().get('stores'), rows.get('stores'))
  assert.equal(new Set(parts(rows).stores.map((b: { at: string }) => b.at)).size, world.stores.length)      // 名前が重ならない
  assert.equal(new Set(place.nodes.map(({ stages: [t] }) => `${t!.model} ${t!.x.toFixed(2)} ${t!.z.toFixed(2)}`)).size, place.nodes.length)
  next.clock.advance(4000)
  assert.equal(next.place.nodes[node]!.stage, 0)
})

test('でたらめに動かし、どの刻みで写しても、物は増えも減りもしない', () => {
  const { world, wait, s, man } = busy(), random = seeded(9), n = (k: number) => Math.floor(random() * k)
  man.works.all = []
  Object.assign(man, { bleed: 0, food: 100, water: 100, hp: 100 })
  for (const b of world.stores) if (b.at.id >= 256) b.slots = b.slots.map(() => null)      // 火は物を替えるので、消えるまで待つ
  wait(s, 60)
  const was = sum(world.save())
  for (let k = 0; k < 600; k++) {
    const all = s.slots.length
    if (!s.store.length) s.open(world.builds[0]!.id)
    if (random() < .7) s.move(n(all), n(all), 1 + n(60)); else if (random() < .5) s.drop(n(all), 1 + n(60)); else for (const l of s.loose.values()) s.take(l.id)
    wait(s, 1)
    const rows = world.save()
    assert.deepEqual(sum(rows), was)
    if (k % 100 === 0) assert.deepEqual(sum(start(rows).world.save()), was)
  }
})

test('出て戻ると続きから。鍵が無い人は忘れ、同じ鍵の2つ目が入ると前の画面が閉じる', () => {
  const { clock, world, join, wait } = start(), s = join(ME), other = join(YOU), guest = join()
  wait(s, 60, { ahead: 1 })
  const { x, z } = world.people[0]!
  s.leave(); guest.leave(); clock.advance(200)
  assert.equal(world.people.length, 1)
  assert.deepEqual([...world.save().keys()].filter(k => k.startsWith('man')), ['man 0', 'man 1'])
  const back = join(ME)
  assert.ok(Math.hypot(back.me!.x - x, back.me!.z - z) < .1)
  const twin = join(ME)
  assert.deepEqual([back.status, back.refused, twin.status, world.people.length], ['lost', REFUSE.taken, 'on', 2])
  assert.equal(other.status, 'on')
})

test('いない間に箱が置かれて出られなければ、上に乗る', () => {
  const { clock, world, place, join, wait } = start(), s = join(ME)
  wait(s, 5)
  const { x, y, z } = world.people[0]!
  s.leave(); clock.advance(200)
  // 四方をふさぎ、押し出す所を無くす
  for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) place.boxes.add({ low: [x + dx * 3 - 1.6, y - 1, z + dz * 3 - 1.6], high: [x + dx * 3 + 1.6, y + 2, z + dz * 3 + 1.6] })
  join(ME)
  assert.equal(trapped(world.people[0]!, place).length, 0)
  assert.ok(Math.abs(world.people[0]!.y - y - 2) < .1)
})

test('変わった分だけ書き、書けなければ次に書き、新しい版と消えた物に備える', async () => {
  const { clock, world, join, wait } = start(), shelf = new Memory(), keeper = await Keeper.open(world, shelf), s = join(ME)
  await keeper.save()
  assert.deepEqual(shelf.puts[0]!.sort(), ['builds', 'floor', 'harvest', 'man 0', 'pieces', 'stores', 'tick', 'version', 'wires'])
  clock.advance(100)
  shelf.broken = true
  s.drop(0, 1); wait(s, 5)
  await assert.rejects(keeper.save())
  shelf.broken = false
  await keeper.save()
  assert.deepEqual(shelf.puts[1]!.sort(), ['floor', 'man 0', 'tick'])
  const rows = shelf.rows, man = JSON.parse(rows.get('man 0')!)
  man.bag[0] = ['もう無い物', 5, 0]
  rows.set('man 0', JSON.stringify(man))
  const next = start().world
  await Keeper.open(next, shelf)
  assert.equal(parts(next.save())['man 0'].bag[0], 0)
  rows.delete('pieces')
  rows.set('version', '1')      // 部品を建てられなかった頃の保存
  const old = start().world
  await Keeper.open(old, shelf)
  assert.deepEqual([old.pieces, parts(old.save())['man 0'].bag[1]], [[], man.bag[1]])
  rows.set('version', '99')
  await assert.rejects(Keeper.open(start().world, shelf), Newer)
})

test('決まった間かくで書き続け、いつ突然止まっても、失うのはその間かくの分まで。書けない間があっても続く', async () => {
  const { clock, world } = start(), shelf = new Memory(), keeper = await Keeper.open(world, shelf), kept = () => Number(shelf.rows.get('tick') ?? 0)
  let failed = 0
  keeper.every(30, clock, () => failed++)
  for (let k = 0; k < 150; k++) {
    shelf.broken = k > 60 && k < 95
    clock.advance(1000)
    await new Promise(setImmediate)      // 書き終わるのを待つ
    if (k <= 60 || k > 125) assert.ok(world.tick - kept() <= 31 * TICK, `${k}秒: ${(world.tick - kept()) / TICK}秒前`)
  }
  assert.equal(failed, 1)
})

test('SQLite: 書いて閉じずに開き直しても残り、2つのサーバーは同時に開けない', async () => {
  const dir = mkdtempSync(path(tmpdir(), 'save-')), file = path(dir, 'a/world.sqlite')
  try {
    const shelf = sqliteShelf(file)
    await shelf.write([['x', '1'], ['y', '2']], [])
    await assert.rejects(shelf.write([['x', '3'], ['y', null as unknown as string]], []))      // 途中でだめなら、何も書かない
    await shelf.write([['z', '4']], ['y'])
    assert.deepEqual([...await shelf.read()], [['x', '1'], ['z', '4']])
    assert.throws(() => sqliteShelf(file), /locked/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('後から島に足した木は、前からある家に重なれば出ず、家が無くなると出る', () => {
  const { place } = start(), tree = place.nodes.find(n => n.kind.name === '枯れ木')!, { low, high } = tree.stages[0]!.boxes[0]!, x = (low[0]! + high[0]!) / 2, z = (low[2]! + high[2]!) / 2
  const i = Math.floor(x / .5) - 1, j = Math.floor(z / .5) - 1, h = Math.ceil(tree.stages[0]!.y / .5), rows = start().world.save()
  rows.set('pieces', JSON.stringify([[1, 'base', 'wood', i, h, j, 0, 10, 0]]))
  const { place: after, world, clock } = start(rows), mine = after.nodes[tree.id]!
  assert.equal(world.pieces.length, 1)
  assert.equal(mine.stage, 1)
  clock.advance(3000)
  assert.equal(mine.stage, 1)
  after.frame.drop(1)
  clock.advance(3000)
  assert.equal(mine.stage, 0)
})
