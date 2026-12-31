// 壁に貼る看板の試験。大きさを選んで壁に付け、はみ出すと付かず、大きさごとの升に絵をかき、ハンマーで外す。HPの残りが、みんなに見える。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ITEMS, STATION_OF } from '#shared/items.ts'
import { at, stroke } from '#shared/ink.ts'
import { FULL } from '#shared/piece.ts'
import { FIRST, KINDS, gridOf, itemOf, plan, sizesOf, spotFor } from '#shared/station.ts'
import { K, cell, fold, start, yard } from './yard.ts'

const ITEM = ITEMS.findIndex(i => i.id === 'prop_wall_canvas_small'), SIZES = sizesOf(STATION_OF[ITEM]!)
const wallYard = () => { const y = yard(); assert.ok(y.put('base', cell(-1, 1, -4)) && y.put('wall', cell(-1, 2, -4))); return y }

test('看板: 5つの大きさは、どれも同じ物で、壁の幅に収まる所にだけ付く', () => {
  assert.equal(SIZES.length, 5)
  assert.ok(SIZES.every(k => itemOf(k) === ITEM && KINDS[k]!.wall))
  const { world, all, wait } = start(1, 900, ['prop_wall_canvas_small', 'tool_framing_hammer']), s = all[0]!
  s.raise(K('base'), cell(-1, 1, -4)); wait(); s.raise(K('wall'), cell(-1, 2, -4)); wait(15, { pitch: 0 })
  assert.equal(world.pieces.length, 2)
  const { place } = wallYard(), look = { ...s.me!, x: .25, z: 0, yaw: 0, pitch: 0 }
  for (const [size, kind] of SIZES.entries()) {
    const spot = spotFor(kind, look, 0, place), { ok } = plan(kind, spot, look, [], place)
    assert.ok(ok, `${KINDS[kind]!.id} ${JSON.stringify(spot)}`)
    assert.ok(!plan(kind, { ...spot, i: spot.i + 4 }, look, [], place).ok, 'はみ出す')
    s.build(0, { ...spot, size }); wait()
    assert.deepEqual([world.builds.length, world.builds[0]?.kind, s.slots[0]], [1, kind, null])
    fold(world, s, world.builds[0]!.id, wait)
    assert.deepEqual([world.builds.length, s.slots[0]?.item], [0, ITEM])
  }
  s.build(0, { ...spotFor(SIZES[4]!, look, 0, place), size: 9 }); wait()
  assert.equal(world.builds.length, 0, '無い大きさ')
})

test('看板: 絵は大きさごとの升に収まり、叩くとHPが減って見える', () => {
  const { world, all, wait } = start(1, 900, ['prop_wall_canvas_small', 'tool_metal_axe']), s = all[0]!
  s.raise(K('base'), cell(-1, 1, -4)); wait(); s.raise(K('wall'), cell(-1, 2, -4)); wait()
  s.build(0, { ...spotFor(SIZES[4]!, { ...s.me!, x: .25, yaw: 0, pitch: 0 }, 0, wallYard().place), size: 4 }); wait()
  const seen = () => s.built && world.builds[0]!
  assert.equal(seen().left, FULL)
  const [w, h] = gridOf({ kind: SIZES[4]! } as Parameters<typeof gridOf>[0]), ink = new Uint8Array(972)
  stroke(ink, { x: w - 3, y: h - 3 }, { x: w - 3, y: h - 3 }, 2, 1, w, h)
  assert.deepEqual([at(ink, w - 3, h - 3, w, h), at(ink, 2, 2, w, h), at(ink, w, 0, w, h)], [1, 0, 0])
  s.draw(FIRST, ink); wait()
  assert.deepEqual(s.inks.get(FIRST), ink)
  wait(60, { slot: 2, pitch: 0, buttons: 8 })
  assert.ok(seen().left < FULL && seen().left > 0, `${seen().left}`)
})
