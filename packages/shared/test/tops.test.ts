// 施設と小物の当たり判定。見た目の無い所に立てず、すき間にはまらず、弾は低い所の上を通る。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import body from '#content/body.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { move, newBody, trapped } from '#shared/move.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { settle } from '#shared/settle.ts'
import { faced } from '#shared/store.ts'
import { seeded } from './fake.ts'

const flat = () => 0
const room = (...list: [string, number, number, number][]) => {
  const boxes = new Boxes(), things = list.map(([model, i, j, turn]) => settle(model, i, j, turn, flat))
  for (const t of things) t.boxes.forEach(b => boxes.add(b))
  return { place: { height: flat, boxes }, things }
}
const still = { right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: 0 }

test('作業台は、手前が天板の高さで、奥だけが高い。向きを変えても、囲む箱に収まる', () => {
  for (const turn of [0, 1, 2, 3]) {
    const { place, things: [t] } = room(['prop_workbench', 0, 0, turn]), { low, high } = t!.outer, a = turn * Math.PI / 2
    const top = (front: number) => place.boxes.floor(t!.x + Math.sin(a) * front, t!.z + Math.cos(a) * front, .01, 9)
    assert.ok(top(.3) > .7 && top(.3) < 1.15, `手前 ${top(.3)}`)
    assert.ok(high[1] > 1.9)
    for (const b of t!.boxes) for (const k of [0, 1, 2]) assert.ok(b.low[k]! >= low[k]! - .002 && b.high[k]! <= high[k]! + .002)
    const y = 1.6, side = (x: number) => ({ x: t!.x + Math.sin(a) * .3 + Math.cos(a) * x, y, z: t!.z + Math.cos(a) * .3 - Math.sin(a) * x })
    assert.equal(place.boxes.ray(side(-2), side(2)), Infinity, '天板の上を弾が通る')
  }
})

test('たき火の低い所の上を見ても開けられ、作業台の上の箱は、作業台より先に選ばれる', () => {
  const { place, things: [fire, bench] } = room(['prop_stone_hearth', 0, 0, 0], ['prop_workbench', 10, 0, 0]), box = settle('prop_loot_crate_toolbox', 11, .5, 0, () => 1)
  const look = (t: { x: number; y: number; z: number }, up: number, all: ReturnType<typeof settle>[]) => faced({ x: t.x, y: 1.6, z: t.z + 1.5 }, { yaw: 0, pitch: Math.atan2(up - 1.6, 1.5) }, all.map((s, n) => ({ ...s, id: n + 1 })), place)?.model
  assert.equal(look(fire!, .5, [fire!, bench!]), 'prop_stone_hearth')
  box.boxes.forEach(b => place.boxes.add(b))
  assert.equal(look(box, 1.3, [bench!, box]), 'prop_loot_crate_toolbox')
})

test('縁から25cmより外では立てず、横へ落ちる。細いすき間には落ちない', () => {
  const at = (x: number, ...more: number[][]) => {
    const boxes = new Boxes()
    for (const [a, b] of [[0, 2], ...more]) boxes.add({ low: [a!, 0, -3], high: [b!, 1, 3] })
    const place = { height: flat, boxes }, b = Object.assign(newBody(9, 9, place), { x, y: 1, z: 0 })
    for (let n = 0; n < TICK; n++) move(b, still, place)
    assert.deepEqual(trapped(b, place), [])
    return b
  }
  assert.equal(at(2.2).y, 1)
  const off = at(2.3)
  assert.ok(off.y === 0 && off.x >= 2.39 && off.x < 2.45, `${off.x} ${off.y}`)
  assert.equal(at(2.3, [2.6, 4]).y, 1, '60cmのすき間')
  assert.equal(at(2.45, [2.9, 4]).y, 0, '90cmのすき間')
})

test('家具の並ぶ部屋を、跳びながらでたらめに歩いても、めりこまず、動けなくならない', () => {
  const kinds = ['prop_workbench', 'prop_workbench_2', 'prop_workbench_3', 'prop_furnace', 'prop_mud_furnace', 'prop_recycler', 'prop_research_table', 'prop_repair_bench', 'prop_base_cabinet', 'prop_stone_hearth', 'prop_storage_large', 'prop_sleeping_bag', 'prop_barricades_stakes', 'prop_barricades_wire', 'prop_drum_fallen']
  const random = seeded(5), { place } = room(...Array.from({ length: 64 }, (_, n) => [kinds[n % kinds.length]!, (n % 8) * 6 + Math.floor(random() * 4) / 2, Math.floor(n / 8) * 6 + Math.floor(random() * 4) / 2, Math.floor(random() * 4)] as [string, number, number, number]))
  for (let n = 0; n < 60; n++) {
    const b = newBody(random() * 24, random() * 24, place)
    let yaw = 0, deep = 0, from = { x: b.x, z: b.z }
    for (let t = 1; t <= 90 * TICK; t++) {
      if (t % 20 === 1) yaw = random() * 6.3
      move(b, { ...still, ahead: 1, yaw, buttons: (random() < .05 ? BUTTON.jump : 0) | (n % 2 ? BUTTON.run : 0) }, place)
      deep = t > TICK && trapped(b, place).length ? deep + 1 : 0
      if (deep > 1) assert.fail(`めりこむ ${b.x} ${b.y} ${b.z}`)
      if (t % (15 * TICK) === 0) { assert.ok(Math.hypot(b.x - from.x, b.z - from.z) > .3, `動けない ${b.x} ${b.y} ${b.z}`); from = { x: b.x, z: b.z } }
    }
  }
  assert.ok(body.foot < body.radius)
})
