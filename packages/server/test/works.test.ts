// 作る、弾を込める、の試験。材料と弾は、使った分だけ減り、勝手に増えない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Boxes } from '#shared/boxes.ts'
import { LINE, MOST, RECIPES, times } from '#shared/craft.ts'
import table from '#content/recipes.json' with { type: 'json' }
import { ALL, BELT, ITEMS, WEAPON_OF, have, make, type Slot } from '#shared/items.ts'
import { DEV_LAG, lagged } from '#shared/lag.ts'
import { linkPair } from '#shared/link.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

const PLACE = { height: () => 0, boxes: new Boxes() }, no = (id: string) => ITEMS.findIndex(i => i.id === id), recipe = (id: string) => RECIPES.findIndex(r => r.item === no(id))

function start(...bag: Slot[]) {
  const clock = new FakeClock(), world = new World(PLACE, [0, 0]), [a, b] = linkPair(clock)
  runLoop(() => world.step(), clock)
  world.join(b)
  const s = new Session(lagged(a, DEV_LAG, clock, seeded(1)), clock, PLACE)
  clock.advance(1000)
  const man = world.people[0]!
  man.bag = Array.from({ length: ALL - BELT }, (_, n) => bag[n] ?? null)
  man.told = false
  const play = (n: number, buttons = 0, slot = 3) => { let shots = 0; for (; n > 0; n--) { if (s.act({ right: 0, ahead: 0, yaw: 0, pitch: 0, buttons, slot })) shots++; clock.advance(1000 / TICK) } return shots }
  play(15)
  return { world, man, s, play, mine: () => [...man.hands.belt, ...man.bag], count: (id: string) => have([...man.hands.belt, ...man.bag], no(id)) }
}

test('作り方の表: 種類があり、材料は4つまでで、通信に収まる', () => {
  assert.ok(RECIPES.length < 255)
  for (const k of table.kinds) assert.ok(RECIPES.filter(r => r.kind === k).length <= table.cells, `${k}: 画面のマスに入りきらない`)
  for (const r of RECIPES) assert.ok(table.kinds.includes(r.kind) && r.needs.length >= 1 && r.needs.length <= 4 && r.count <= ITEMS[r.item]!.stack && r.time > 0 && r.needs.every(n => n.count > 0 && n.item !== r.item), ITEMS[r.item]!.id)
  assert.equal(times([make('wood', 60), make('stone', 500)], RECIPES[recipe('arrow')]!), 2)
})

test('材料は先に減り、1回ずつできて、やめると残りが戻る', () => {
  const { s, play, count, man } = start(make('wood', 100), make('stone', 40), make('cloth', 10))
  s.craft(recipe('gun_hunting_bow'), 1); s.craft(recipe('arrow'), 5); s.craft(200, 1); s.craft(recipe('arrow'), 0); play(10)
  assert.deepEqual([s.works.length, count('wood')], [0, 100], '足りない、でたらめは無視')
  s.craft(recipe('arrow'), 2); s.craft(recipe('arrow'), 2); play(15)
  assert.deepEqual([s.works.length, s.works[0]!.left, count('wood'), count('stone'), count('arrow')], [1, 4, 0, 0, 0])
  play(TICK * 3)
  assert.deepEqual([s.works[0]!.left, count('arrow')], [3, 2])
  assert.ok(s.gots.some(g => g.item === no('arrow') && g.count === 2))
  s.stop(99); s.stop(s.works[0]!.id); play(15)
  assert.deepEqual([s.works.length, count('wood'), count('stone'), count('arrow')], [0, 75, 30, 2])
  man.hp = 0
  s.craft(recipe('arrow'), 1); play(10)
  assert.equal(s.works.length, 0, '倒れている間は作れない')
})

test('順に作り、並べる数に上限があり、いっぱいなら足元に落ちる。作った銃は空', () => {
  const { world, s, play, count, man, mine } = start(...['wood', 'stone', 'iron', 'charcoal', 'sulfur', 'gunpowder', 'scrap', 'cloth'].map(id => make(id, 1000)))
  for (let n = 0; n < LINE + 2; n++) s.craft(recipe(n % 2 ? 'arrow' : 'gunpowder'), 1)
  play(15)
  assert.equal(s.works.length, LINE)
  play(TICK * 24)
  assert.deepEqual([s.works.length, count('arrow'), count('gunpowder')], [0, 8, 1030], '最後と同じ物は、いっぱいでも足せる')
  s.craft(recipe('arrow'), MOST + 1); s.craft(recipe('gun_hunting_bow'), 1); play(TICK * 32)
  const gun = mine().filter(x => x && WEAPON_OF[x.item] === 0)
  assert.deepEqual(gun.map(g => g!.load).sort(), [0, 1])
  man.hands.belt = man.hands.belt.map(x => x ?? make('stone', 1000)); man.bag = man.bag.map(x => x ?? make('stone', 1000)); man.told = false
  s.craft(recipe('gun_hunting_bow'), 1); play(TICK * 32)
  assert.deepEqual(world.loose.map(l => ITEMS[l.item]!.id), ['gun_hunting_bow'])
})

test('装填で弾が減り、無くなると撃てず、先読みもずれない', () => {
  const { s, play, count, mine } = start(make('rifle_ammo', 20)), load = () => mine()[2]!.load
  assert.equal(play(TICK * 20, BUTTON.fire), 36, '入っていた16と、持っていた20')
  assert.deepEqual([load(), count('rifle_ammo')], [0, 0])
  assert.deepEqual([s.slots, s.worst < .001], [mine(), true])
  assert.equal(play(TICK * 4, BUTTON.fire | BUTTON.reload), 0)
  assert.equal(s.me!.hands.reload, 0)
})

test('途中の装填は、足りない分だけ使う', () => {
  const { s, play, count, mine } = start(make('rifle_ammo', 3), null, make('rifle_ammo', 6))
  let shots = 0
  while (shots < 5) shots += play(1, BUTTON.fire)
  play(5); play(5, BUTTON.reload); play(TICK * 3)
  assert.deepEqual([mine()[2]!.load, count('rifle_ammo')], [16, 9 - shots])
  assert.deepEqual(s.slots, mine())
})
