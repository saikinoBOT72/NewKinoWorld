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
    assert.ok(seen.get(list[0]!.item)! > seen.get(list.at(-1)!.item)! * 5)
  }
  assert.equal(fill('crate', 1, seeded(1)).length, 1)
})

test('開けてから10〜20分で元に戻る。近くに人がいる間と、開けていない箱と、普通の箱は変わらない', () => {
  const height = () => 0, at = (id: number, x: number, stock: string | Record<string, number>) => ({ ...settle('prop_storage_small', x, -4, 0, height), id, stock })
  const stores = new Stores({ height, boxes: new Boxes() }, [at(1, -1, 'crate'), at(2, 1, 'crate'), at(3, -3, { wood: 5 })], seeded(2)), [a, b, c] = stores.all
  const me = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, crouch: false } as Parameters<Stores['open']>[0], away = [{ x: NEAR + 5, z: 0 }], untouched = b!.slots
  let tick = 0
  const pass = (seconds: number, people: { x: number; z: number }[]) => { for (const end = tick + seconds * TICK; tick < end;) stores.step(tick += TICK, people) }
  const full = () => a!.slots.some(s => s)
  pass(3000, away)
  for (const id of [1, 3]) stores.open(me, id)!.box.slots = Array(12).fill(null)
  pass(599, away); assert.ok(!full(), '早すぎる')
  stores.open(me, 1)      // もう一度開けても、待つ時間は延びない
  pass(602, [me]); assert.ok(!full(), '人がいるのに戻った')
  pass(1, away); assert.ok(full(), '戻らない')
  const again = a!.slots
  pass(3000, away)
  assert.ok(a!.slots === again && b!.slots === untouched && !c!.slots.some(s => s))
})
