// 車庫の扉の試験。壁2枚ぶんにはまり、上へ開いて通れ、上の階を支え、錠が付く。物として置き、外すと物に戻る。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import info from '#assets/models.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { PIECE_OF, have, make } from '#shared/items.ts'
import { move, newBody } from '#shared/move.ts'
import { GRADES, LOCK, PIECES, boltOf, jobOf } from '#shared/piece.ts'
import { wall } from '#shared/shot.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { J, K, cell, flat, man, start, yard } from './yard.ts'

const GATE = K('garage'), ITEM = PIECE_OF.indexOf(GATE), METAL = GRADES.findIndex(g => g.id === 'metal')

test('車庫の扉: 土台2枚の縁にはまり、閉じれば人も弾も通さず、開けば通れる。下に人がいれば閉まらない', () => {
  const { leaf, top, mouth } = PIECES[GATE]!.lift!, { box } = info.models[leaf as 'building_steel_shutter_leaf']
  assert.ok(box[3]! > mouth[0]! / 2 && top + box[1]! < .02 && box[4]! <= 0, '幕が口をふさぐ')
  for (const turn of [0, 1, 2, 3]) {
    const { place, frame, put } = yard(), odd = turn % 2 > 0, next = odd ? cell(0, 1, 3) : cell(3, 1, 0), at = cell(0, 2, 0, turn)
    assert.ok(put('base', cell(0, 1, 0)) && !put('garage', at), '片側だけでは、支えが足りない')
    assert.ok(put('base', next) && put('garage', at))
    const gate = () => frame.all.find(p => p.kind === GATE)!, side = (n: number, off = 1.5) => odd ? man(n, 1, off) : man(off, 1, n)
    assert.ok(!put('wall', { ...next, h: 2, turn: turn & 1 }) && !put('garage', { ...next, h: 2, turn }), '2枚目の所もふさぐ')
    const passes = (from: number) => { const me = { ...newBody(0, 0, place), ...side(from), vx: 0, vy: 0, vz: 0, ground: true }; for (let n = 0; n < 90; n++) move(me, { right: 0, ahead: 1, yaw: odd ? (from > 0 ? 1 : -1) * Math.PI / 2 : from > 0 ? 0 : Math.PI, pitch: 0, buttons: 0 }, place); return (odd ? me.x : me.z) * from < 0 }
    const shot = () => wall({ ...side(2), y: 2 }, { ...side(-2), y: 2 }, place) > 1
    const swing = (me: ReturnType<typeof man>, people = [me]) => { const to = frame.swung(gate(), me, people); if (to) { frame.drop(to.id); frame.add(to) } return !!to }
    assert.ok(!passes(1) && !passes(-1) && !shot())
    const { x, y, z } = boltOf(gate()), [far, near] = odd ? [z, x] : [x, z]
    assert.ok(Math.abs(y - 2.12) < .01 && Math.abs(near) < .03 && Math.abs(Math.abs(far - 1.5) - .9) < .01, `錠 ${x} ${y} ${z}`)
    assert.ok(swing(side(1)) && gate().open > 0 && passes(1) && passes(-1) && shot() && boltOf(gate()).y > 3.2)
    assert.ok(!swing(side(1), [side(0)]) && !swing(side(5)) && swing(side(-1)) && !gate().open, '開いていても、枠に手が届けば閉まる')
    assert.ok(put('wall', { ...at, h: 8, turn: turn & 1 }) && put('wall', { ...next, h: 8, turn: turn & 1 }) && put('floor', { ...next, h: 7 }), '両方の半分が、上を支える')
    frame.drop(gate().id)
    assert.equal(frame.weak.length, 3)
  }
})

test('車庫の扉: 手に持って置くと減り、錠が付き、保存に残る。傷があると外せず、外すと物に戻る', () => {
  const { world, all, wait } = start(2, 600, ['building_steel_shutter', 'tool_framing_hammer', 'prop_code_lock']), [s] = all as [Session, Session], me = world.people[0]!, gate = () => world.pieces.find(p => p.kind === GATE)
  for (const i of [-3, 0]) { s.raise(K('base'), cell(i, 1, -4)); wait() }
  s.raise(GATE, cell(-3, 2, -4)); wait()
  assert.deepEqual([gate()!.grade, Math.round(gate()!.hp / 10), me.hands.belt[0], have(me.bag, 3)], [METAL, 100, null, 560])
  s.raise(GATE, cell(-3, 2, -1)); wait()
  assert.equal(world.pieces.length, 3, '物が無ければ置けない')
  const { id } = gate()!
  s.swing(id); wait()
  for (const o of all) assert.deepEqual([flat(o.frame.all), o.frame.get(id)!.open], [flat(world.pieces), 1])
  const next = new World({ height: () => 1, boxes: new Boxes() }, [0, 0])
  next.load(world.save())
  assert.deepEqual(next.pieces, world.pieces)
  assert.deepEqual([jobOf(gate()!, J('metal')), jobOf(gate()!, J('stone')), jobOf({ ...gate()!, hp: 500 }, J('raze')), jobOf({ ...gate()!, hp: 500 }, J('mend'))!.count], [null, null, null, 125])
  s.fix(id, 2); wait()
  assert.equal(gate()!.lock, LOCK.fresh)
  s.rework(id, J('raze')); wait(15, { slot: 2 }); assert.ok(gate(), '錠があると外せない')
  s.unfix(id); wait(15, { slot: 2 }); s.rework(id, J('raze')); wait(15, { slot: 2 })
  assert.deepEqual([gate(), have([...me.hands.belt, ...me.bag], ITEM)], [undefined, 1])
  assert.ok(make('building_steel_shutter'))
})
