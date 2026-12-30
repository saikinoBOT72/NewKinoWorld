// はしごと床の戸の試験。床1枚の所にはまり、下から登って開け、上の床へ出て、また降りる。錠が付き、外すと物に戻る。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import info from '#assets/models.json' with { type: 'json' }
import { ITEMS, PIECE_OF, have, make } from '#shared/items.ts'
import { move, newBody } from '#shared/move.ts'
import { GRADES, LOCK, PIECES, boltOf } from '#shared/piece.ts'
import { BUTTON } from '#shared/protocol.ts'
import { wall } from '#shared/shot.ts'
import { J, K, cell, man, start, yard } from './yard.ts'

const HATCH = K('hatch'), ITEM = PIECE_OF.indexOf(HATCH), METAL = GRADES.findIndex(g => g.id === 'metal')
const UP = 4      // 上の床の高さ (m)

// 部屋の四方を壁で囲み (extra = 上の階も)、床の戸をかぶせる。隣 (はしごの奥) に、床をもう1枚
function tower(turn: number, extra: boolean) {
  const { place, frame, put } = yard(), [x, z] = [[0, -3], [-3, 0], [0, 3], [3, 0]][turn]!
  const round = (h: number) => [cell(0, h, 0), cell(0, h, 3), cell(0, h, 0, 1), cell(3, h, 0, 1)].forEach(at => assert.ok(put('wall', at)))
  assert.ok(put('base', cell(0, 1, 0)) && put('base', cell(x!, 1, z!)))
  assert.ok(!put('hatch', cell(0, 1, 0)) && !put('hatch', cell(-x!, 1, -z!)), '下に部屋が無ければ、置けない')
  round(2)
  assert.ok(put('hatch', cell(0, 7, 0, turn), METAL) && put('floor', cell(x!, 7, z!)))
  if (extra) [cell(0, 8, 0), cell(0, 8, 3), cell(0, 8, 0, 1), cell(3, 8, 0, 1)].filter((_, n) => n !== [0, 2, 1, 3][turn]).forEach(at => assert.ok(put('wall', at)))
  const hatch = () => frame.all.find(p => p.kind === HATCH)!
  const swing = (me: ReturnType<typeof man>, people = [me]) => { const to = frame.swung(hatch(), me, people); if (to) { frame.drop(to.id); frame.add(to) } return !!to }
  const walk = (me: ReturnType<typeof newBody>, seconds: number, ahead: number, more = {}) => { for (let n = 0; n < seconds * 30; n++) move(me, { right: 0, ahead, yaw: turn * Math.PI / 2, pitch: 0, buttons: 0, ...more }, place); return me }
  return { place, frame, put, hatch, swing, walk, x: x!, z: z! }
}

test('床の戸: 四方が壁でも、下から登って開け、奥の床へ出て、また降りる', () => {
  const { hit, box } = info.models.building_ladder_hatch_frame
  assert.ok(hit.box.length === 4 && Math.abs(box[1]! + 2.5) < .01, 'はしごは、下の床まで届く')
  for (const turn of [0, 1, 2, 3]) for (const extra of [false, true]) {
    const { place, frame, put, hatch, swing, walk, x, z } = tower(turn, extra), me = { ...newBody(0, 0, place), x: .75, y: 1, z: .75, ground: true }, say = `向き${turn} ${extra} `, off = () => say + JSON.stringify([me.x, me.y, me.z])
    assert.ok(!put('stairs', cell(0, 2, 0, turn)) && !put('roof', cell(0, 2, 0)) && !put('floor', cell(0, 7, 0)), 'はしごの部屋と、床の所をふさぐ')
    walk(me, 3, 1)
    assert.ok(me.y > 1.9 && me.y < UP - 1.8, `閉じていれば、頭がつかえる ${off()}`)
    const high = me.y
    walk(me, 1, 0); assert.ok(Math.abs(me.y - high) < .01, `つかまったまま止まる ${off()}`)
    assert.ok(wall({ x: .75, y: 3, z: .75 }, { x: .75, y: 5, z: .75 }, place) < 1)
    assert.ok(swing(me) && hatch().open === 1)
    assert.ok(wall({ x: .75, y: 3, z: .75 }, { x: .75, y: 5, z: .75 }, place) > 1, '開けば、弾も通る')
    walk(me, 1, 1); assert.ok(!swing(me), `穴に体があれば、閉まらない ${off()}`)
    for (let n = 0; n < 60 && Math.hypot(me.x - .75, me.z - .75) < 1.3; n++) walk(me, .03, 1)
    assert.ok(me.ground && Math.abs(me.y - UP) < .06 && (me.x - .75) * x + (me.z - .75) * z > 3.8, `奥の床へ出る ${off()}`)
    // 振り返って穴へ進むと、落ちずに降りる
    let fast = 0, last = me.y
    for (let n = 0; n < 120; n++) { walk(me, .034, 1, { yaw: (turn + 2) * Math.PI / 2 }); fast = Math.max(fast, last - me.y); last = me.y }
    assert.ok(me.ground && Math.abs(me.y - 1) < .06 && fast < .2, `下へ降りる ${fast} ${off()}`)
    assert.ok(swing(me) && !hatch().open, `下から、はしごに手を伸ばして閉める ${off()}`)
    frame.drop(hatch().id); assert.equal(frame.weak.length, 0)
  }
})

test('床の戸: 跳べば放し、足もとを見て進めば降り、横へは離れられる。閉じたふたの上は歩ける', () => {
  const { place, swing, walk, frame } = tower(0, false), me = { ...newBody(0, 0, place), x: .75, y: 1, z: .75, ground: true }
  walk(me, .8, 1); const high = me.y
  walk(me, .5, 1, { pitch: -1.2 }); assert.ok(me.y < high - .7, `${high} ${me.y}`)
  walk(me, 1, 1); walk(me, .4, 0, { buttons: BUTTON.jump }); assert.ok(me.y < high - .5)
  walk(me, 1, -1); assert.equal(me.y, 1)
  // 輪を浅く倒しても、上の床へ出られる
  assert.ok(swing(me))
  for (const ahead of [.35, .6, .9]) { const me = { ...newBody(0, 0, place), x: .75, y: 1, z: .75, ground: true }; walk(me, .1, 1); for (let n = 0; n < 300 && !(me.ground && me.y > UP - .1); n++) walk(me, .03, ahead); assert.ok(me.y > UP - .1, `${ahead} ${me.y} ${me.z}`) }
  assert.ok(swing(me))
  const top = { ...newBody(0, 0, place), x: .75, y: UP, z: -1, ground: true }
  let peak = 0
  while (top.z < 1.3 && top.y > 3) { walk(top, .034, 1, { yaw: Math.PI }); peak = Math.max(peak, top.y) }
  assert.ok(Math.abs(peak - UP - .15) < .02 && top.y > UP - .1, `${peak} ${top.y}`)
  assert.ok(!swing({ ...man(.75, UP, 1.2), pitch: -1 }), 'ふたの立つ所に人がいれば、開かない')
  assert.ok(swing({ ...man(.75, UP, -.3), pitch: -1 }))
  // 横から穴へ歩いても、落ちずに渡れる
  const side = { ...newBody(0, 0, place), x: .1, y: UP, z: .67, ground: true }
  walk(side, .5, 1, { yaw: -Math.PI / 2 }); assert.ok(side.y > UP - .4, `${side.x} ${side.y}`)
  const at = boltOf(frame.all.find(p => p.kind === HATCH)!)
  assert.ok(at.y > UP + .7 && at.z > 1.1)
})

test('床の戸: 作って置くと減り、錠が付き、保存に残る。外すと物に戻る', () => {
  const { world, all, wait } = start(2, 600, ['building_ladder_hatch', 'tool_framing_hammer', 'prop_code_lock']), [s] = all, me = world.people[0]!, hatch = () => world.pieces.find(p => p.kind === HATCH)
  s!.raise(K('base'), cell(0, 1, -4)); wait(); s!.raise(K('wall'), cell(0, 2, -4)); wait()
  s!.raise(HATCH, cell(0, 7, -4)); wait()
  assert.deepEqual([hatch()!.grade, me.hands.belt[0]], [METAL, null])
  const { id } = hatch()!, stay = (more = {}) => { for (let n = 0; n < 15; n++) { Object.assign(me, { x: .75, y: UP, z: -2.2 }); wait(1, more) } }      // 床の縁の先に留める
  stay(); s!.swing(id); stay(); s!.fix(id, 2); stay()
  assert.deepEqual([hatch()!.open, hatch()!.lock], [1, LOCK.fresh])
  for (const o of all) assert.equal(o.frame.get(id)!.open, 1)
  s!.unfix(id); stay({ slot: 2 }); s!.rework(id, J('raze')); stay({ slot: 2 })
  assert.deepEqual([hatch(), have([...me.hands.belt, ...me.bag], ITEM)], [undefined, 1])
  assert.ok(make('building_ladder_hatch') && ITEMS[ITEM]!.model && PIECES[HATCH]!.lid)
})
