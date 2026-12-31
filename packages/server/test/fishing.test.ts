// 釣りの試験。えさがあれば深い海に投げられ、かかっている間に引けば釣れる。早すぎればえさは減らず、遅れると取られる。動くと糸が戻る。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import table from '#content/fish.json' with { type: 'json' }
import { Fishing } from '#server/fishing.ts'
import type { Man } from '#server/men.ts'
import { Boxes } from '#shared/boxes.ts'
import { castAt } from '#shared/fish.ts'
import { ITEMS, have } from '#shared/items.ts'
import { TICK, readCasts, packCasts } from '#shared/protocol.ts'
import { start } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), all = (m: Man) => [...m.hands.belt, ...m.bag]
// 北へ行くほど深い浜。z = -8 で深さ50cm
const place = { height: (_: number, z: number) => Math.max(-9, z * .15 + .7), boxes: new Boxes() }
function shore(luck = 0) {
  const { world } = start(1, 0, ['tool_branch_rod', 'mushroom']), man = world.people[0]!, fishing = new Fishing(place, () => luck)
  Object.assign(man, { x: 0, y: .7, z: 0, yaw: 0, pitch: -.2 }); man.hands.belt[1]!.count = 3
  let tick = 0
  const wait = (sec: number) => { const lost: Man[] = []; for (let n = 0; n < sec * TICK; n++) lost.push(...fishing.step(++tick, [man])); return lost.length }
  wait(1)
  return { man, fishing, wait }
}

test('投げる所: 近ければ5m、浅ければその先、水平なら15m。陸と壁の向こうには投げない', () => {
  const me = { x: 0, y: .7, z: 0, crouch: false }, far = (pitch: number, yaw = 0) => castAt(me, { yaw, pitch }, place)?.z
  assert.ok(far(-1.2)! < -8 && far(-1.2)! > -10)
  assert.equal(Math.round(far(.3)!), -15)
  assert.equal(far(-.2, Math.PI), undefined)
})
test('かかっている間に引けば釣れる。早ければ何も無く、遅れるとえさを取られる', () => {
  const { man, fishing, wait } = shore()
  assert.equal(fishing.swing(man), null)
  assert.deepEqual([fishing.all.length, fishing.all[0]!.bite], [1, false])
  wait(table.wait[0]! - 1)
  assert.equal(fishing.swing(man), null)      // 早すぎた
  assert.equal(fishing.all.length, 0)
  fishing.swing(man); wait(table.wait[0]! + 1)
  assert.equal(fishing.all[0]!.bite, true)
  assert.equal(fishing.swing(man)?.item, no('fish_aji'))
  fishing.swing(man)
  assert.equal(wait(table.wait[0]! + 3), 1)
  assert.equal(fishing.all.length, 0)
})
test('運が良ければハタ。動く、持ちかえる、えさが無いと、糸は戻るか出ない', () => {
  const { man, fishing, wait } = shore(.95)
  fishing.swing(man); wait(table.wait[0]! + 38.5)
  assert.equal(fishing.swing(man)?.item, no('fish_hata'))
  fishing.swing(man); man.x += 1; wait(1)
  assert.equal(fishing.all.length, 1)
  man.x += 1; wait(1)
  assert.equal(fishing.all.length, 0)
  fishing.swing(man); man.hands.slot = 2; wait(1)
  assert.equal(fishing.all.length, 0)
  man.hands.slot = 1; man.hands.belt[1] = null; fishing.swing(man)
  assert.equal(fishing.all.length, 0)
})
test('浮きの知らせは、同じ中身で届く', () => {
  const casts = [{ id: 7, x: 1.5, z: -900.25, bite: true }, { id: 300, x: 0, z: 2, bite: false }]
  assert.deepEqual(readCasts(packCasts(casts)), casts)
})
test('世界の中で、押すと投げ、押し続けても引かず、釣ると魚が入り、えさとさおが減る', () => {
  const { world, wait, all: [s] } = start(1, 0, ['tool_branch_rod', 'berries'], (_, z) => z < -3 ? -3 : 1, () => 0)
  const man = world.people[0]!, look = { pitch: -.1 }
  man.hands.belt[1]!.count = 2
  wait(5, look); wait(60, { ...look, buttons: 8 })
  assert.equal(s!.casts.length, 1)
  wait(table.wait[0]! * TICK - 30, look)
  assert.equal(s!.casts[0]!.bite, true)
  wait(20, { ...look, buttons: 8 })
  assert.deepEqual([have(all(man), no('fish_aji')), have(all(man), no('berries')), man.hands.belt[0]!.used, s!.casts.length], [1, 1, 1, 0])
})
