// 漁る箱の試験。中身は表の通りに出て、開けたあと、人がいなくなってから元に戻る。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import island from '#content/island.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { ITEMS } from '#shared/items.ts'
import { TICK } from '#shared/protocol.ts'
import { settle } from '#shared/settle.ts'
import { KINDS, NEAR, fill } from '#server/loot.ts'
import { Stores } from '#server/stores.ts'
import { seeded } from '../../shared/test/fake.ts'

test('中身の表: 物があり、数は1マスに収まり、出やすい順に出る', () => {
  for (const [,,,, kind] of island.stores.list) if (typeof kind === 'string') assert.ok(kind in KINDS, `${kind} が無い`)
  for (const [kind, { sure, picks: [low, high], list }] of Object.entries(KINDS)) {
    const few = low + (sure ? 1 : 0), many = high + (sure ? 1 : 0)
    assert.ok(few >= 1 && high <= list.length && !list.some(l => l.item === sure?.item) && new Set(list.map(l => l.item)).size === list.length)
    for (const { item, often, count: [low, high] } of list) assert.ok(often > 0 && low >= 1 && low <= high && high <= (ITEMS.find(i => i.id === item)?.stack ?? 0), `${kind} の ${item}`)
    const random = seeded(4), seen = new Map<string, number>()
    for (let n = 0; n < 4000; n++) {
      const all = fill(kind, 12, random).filter(s => s !== null), names = all.map(s => ITEMS[s.item]!.id)
      assert.ok(all.length >= few && all.length <= many && new Set(names).size === names.length)
      assert.ok(!sure || names[0] === sure.item)
      all.forEach((s, k) => { const { count: [low, high] } = [...sure ? [sure] : [], ...list].find(l => l.item === names[k])!; assert.ok(s.count >= low && s.count <= high); seen.set(names[k]!, (seen.get(names[k]!) ?? 0) + 1) })
    }
    assert.equal(seen.size, list.length + (sure ? 1 : 0), '出ない物がある')
    assert.ok(list.length === 1 || seen.get(list[0]!.item)! > seen.get(list.at(-1)!.item)! * 5)
  }
  assert.equal(fill('crate', 1, seeded(1)).length, 1)
})

test('空になると消え、1〜2日で戻る。残しても、開けてから同じだけで戻る。近くに人がいる間と、開けていない箱と、普通の箱は変わらない', () => {
  const height = () => 0, at = (id: number, x: number, stock: string | Record<string, number>) => ({ ...settle('prop_storage_small', x, -4, 0, height), id, stock })
  const boxes = new Boxes(), all = [at(1, -1, 'crate'), at(2, 1, 'crate'), at(3, -3, { wood: 5 }), at(4, 3, 'crate')]
  for (const s of all) s.boxes.forEach(b => boxes.add(b))
  const stores = new Stores({ height, boxes }, all, seeded(2)), [a, b, c, d] = stores.all
  const me = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, crouch: false } as Parameters<Stores['open']>[0], away = [{ x: NEAR + 5, z: 0 }], untouched = b!.slots, stands = () => boxes.meets(a!.at.outer)
  let tick = 0
  const pass = (seconds: number, people: { x: number; z: number }[]) => { for (const end = tick + seconds * TICK; tick < end;) stores.step(tick += TICK, people) }
  const full = () => a!.slots.some(s => s)
  pass(3000, away)
  for (const id of [1, 3]) stores.open(me, id)!.box.slots = Array(12).fill(null)
  stores.open(me, 4)
  const some = d!.slots = [d!.slots[0]!, ...Array(11).fill(null)]
  assert.ok(stands())
  pass(1, [me])
  assert.deepEqual([stores.news(), stores.gone, stands(), stores.open(me, 1)], [[{ id: 1, off: true }], [{ id: 1, off: true }], false, null])
  // 保存しても、消えたまま
  const next = [at(1, -1, 'crate')], kept = new Stores({ height, boxes: new Boxes() }, next, seeded(3))
  kept.load(stores.save())
  assert.deepEqual([kept.gone.length, next[0]!.off], [1, true])
  pass(3590, away); assert.ok(!full() && d!.slots === some, '早すぎる')
  pass(3700, [me]); assert.ok(!full() && d!.slots === some, '人がいるのに戻った')
  pass(1, away); assert.ok(full() && stands() && d!.slots !== some, '戻らない')
  assert.deepEqual([stores.news(), stores.gone], [[{ id: 1, off: false }], []])
  const again = a!.slots
  pass(8000, away)
  assert.ok(a!.slots === again && b!.slots === untouched && !c!.slots.some(s => s) && !c!.at.off)
})

test('車は、空になっても消えず、中身だけが同じ時間で戻る。保存しても同じ', () => {
  const height = () => 0, at = () => ({ ...settle('prop_wrecked_car_blue', 1, -4, 0, height), id: 1, stock: 'car' }), boxes = new Boxes(), car = at()
  car.boxes.forEach(b => boxes.add(b))
  const stores = new Stores({ height, boxes }, [car], seeded(2)), [a] = stores.all, me = { x: 0, y: 0, z: -1, yaw: 0, pitch: 0, crouch: false } as Parameters<Stores['open']>[0], away = [{ x: NEAR + 9, z: 0 }]
  let tick = 0
  const pass = (seconds: number) => { for (const end = tick + seconds * TICK; tick < end;) stores.step(tick += TICK, away) }
  pass(5)
  stores.open(me, 1)!.box.slots = Array(4).fill(null)
  pass(3500)
  assert.deepEqual([stores.news(), stores.gone, boxes.meets(car.outer), a!.slots.some(s => s)], [[], [], true, false])
  const kept = new Stores({ height, boxes: new Boxes() }, [at()], seeded(3))
  kept.load(stores.save())
  assert.deepEqual([kept.gone, kept.all[0]!.slots.some(s => s)], [[], false])
  pass(3800)
  assert.ok(a!.slots.some(s => s))
})
