// 手に持つ灯りの試験。たいまつは持っている間だけ燃えて無くなり、懐中電灯は押すたびに点いて消え、点いている間だけ減り、切れても直せる。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newFire } from '#server/burn.ts'
import { crush } from '#server/crush.ts'
import { packSlots, takeSlots } from '#server/keep.ts'
import { ITEMS, have, make, type Slot } from '#shared/items.ts'
import { LAMPS, lampOf, litOf } from '#shared/lamp.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { KINDS } from '#shared/station.ts'
import { LASTS, leftOf, mendingOf } from '#shared/wear.ts'
import { start } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), TORCH = 'tool_pine_torch', LIGHT = 'tool_flashlight', LAST = LASTS[no(TORCH)]!

test('たいまつは10分もつ。持っている間だけ燃え、先読みと合い、燃えつきると手が空く', () => {
  assert.equal(LAST, 600)
  const { world, all, wait } = start(1, 0, [TORCH, 'tool_rock']), h = world.people[0]!.hands, s = all[0]!
  wait(TICK * 5)
  const used = h.belt[0]!.used ?? 0
  assert.ok(used >= 4 && used <= 6 && litOf(h) && litOf(s.me!.hands), `${used}`)
  assert.ok(Math.abs(s.slots[0]!.used! - used) <= 1)
  wait(TICK * 5, { slot: 2 })
  assert.ok(h.belt[0]!.used! - used <= 1 && !lampOf(h), 'しまうと燃えない')
  h.belt[0]!.used = LAST - 2
  wait(TICK * 4)
  assert.deepEqual([h.belt[0], s.slots[0]], [null, null])
})

test('懐中電灯は、始めは点いていて、1回押すと1回だけ替わる。しまっても、保存しても残り、点いている間だけ減る', () => {
  const { world, all, wait } = start(2, 0, [LIGHT, 'tool_rock']), h = world.people[0]!.hands, seen = () => all[1]!.others.at(Infinity).find(p => p.id === all[0]!.id)!.aim
  assert.deepEqual([litOf(h), seen()], [true, true])
  wait(TICK, { buttons: BUTTON.fire }); wait()
  assert.deepEqual([litOf(h), litOf(all[0]!.me!.hands), seen()], [false, false, false])
  wait(TICK, { slot: 2 }); wait(TICK)
  assert.ok(!litOf(h))
  const used = h.belt[0]!.used ?? 0
  wait(TICK * 5)
  assert.equal(h.belt[0]!.used ?? 0, used, '消すと減らない')
  assert.deepEqual(takeSlots(JSON.parse(JSON.stringify(packSlots([h.belt[0]!]))), 1)[0], h.belt[0])
  wait(TICK, { buttons: BUTTON.fire }); wait()
  assert.deepEqual([litOf(h), seen(), h.belt[0]!.item], [true, true, no(LIGHT)])
  wait(TICK * 3)
  assert.ok(h.belt[0]!.used! >= 2, '点けている間は減る')
  h.belt[0]!.used = LASTS[no(LIGHT)]! - 2
  wait(TICK * 4)
  assert.deepEqual([litOf(h), seen(), h.belt[0]!.used, leftOf(h.belt[0]!)], [false, false, 1800, 0], '切れても、手に残る')
  assert.ok(mendingOf(h.belt[0]!)!.needs.length)
})

test('燃えたたいまつは直せない。解体機では、残りの分だけ木に戻り、消した懐中電灯も壊せる', () => {
  const half = { ...make(TORCH), used: LAST / 2 }, box: Slot[] = [half, { ...make(LIGHT), load: 1 }, ...Array(10).fill(null)], f = newFire()
  assert.deepEqual([leftOf(half), mendingOf(half)], [.5, undefined])
  while (crush(f, box, KINDS.find(k => k.crush)!.crush!).lit);
  assert.deepEqual(['wood', 'iron', 'cloth', 'scrap'].map(id => have(box, no(id))), [25, 25, 10, 7])
  assert.equal(LAMPS.length, 2)
})
