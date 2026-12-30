// 高い外壁と門の試験。地面にじかに立ち、坂では低い方に合わせ、はしどうしでまっすぐにも直角にもつながる。門は2枚いっしょに開き、錠が付く。外すと物に戻る。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import info from '#assets/models.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { SWING, hang, mateOf } from '#shared/door.ts'
import { PIECE_OF, have } from '#shared/items.ts'
import { move, newBody } from '#shared/move.ts'
import { GRADES, LOCK, PIECES, boltOf, fullOf, jobOf, leafOf } from '#shared/piece.ts'
import { wall } from '#shared/shot.ts'
import { World } from '#server/world.ts'
import type { Session } from '../../client/src/session.ts'
import { J, K, cell, flat, man, start, yard } from './yard.ts'

const WALLS = ['fence_wood', 'fence_stone'], GATES = ['fort_wood', 'fort_stone'], box = (m: string) => info.models[m as 'building_wall_wood'].box as number[]

test('外壁と門: 大きさがマスに合い、扉のモデルが、門柱の間をすき間なくふさぐ', () => {
  for (const { id, long, models } of PIECES.filter(p => p.shape === 'fence')) { const b = box(models[0]!); assert.ok(b[0]! + long! / 4 > -.15 && b[3]! - long! / 4 < .15 && b[3]! - b[0]! > long! / 2 - .02 && b[1]! <= .01 && Math.abs(b[4]! - 6) < .1, `${id} ${b}`) }
  for (const id of GATES) {
    const { hinge, wide, tall, leaves } = PIECES[K(id)]!.wings!, [l, r] = leaves.map(box) as [number[], number[]]
    assert.ok(-2 * hinge + r[0]! - l[3]! < .05 && l[3]! < wide + .03 && r[0]! > -wide - .03, `${id} ${l} ${r}`)
    for (const b of [l, r]) assert.ok(b[1]! < .15 && Math.abs(b[4]! - tall) < .15, `${id} ${b}`)
  }
})

test('外壁: 平らな所はそのまま、坂では低い方に合わせてうまる。急すぎる所、海、家の壁には立てられない', () => {
  for (const id of WALLS) for (const turn of [0, 1, 2, 3]) {
    const flatland = yard(), along = (x: number, z: number) => turn % 2 ? z : x
    assert.ok(!flatland.put(id, cell(0, 3, 0, turn)) && !flatland.put(id, cell(0, 1, 0, turn)) && flatland.put(id, cell(0, 2, 0, turn)))
    assert.ok(!flatland.put(id, cell(0, 2, 0, turn)) && !flatland.put(id, turn % 2 ? cell(0, 2, 2, turn) : cell(2, 2, 0, turn)), '重ならない')
    const [p] = flatland.frame.all, k = turn % 2 ? 2 : 0
    assert.deepEqual([p!.boxes[0]!.low[k], p!.boxes[0]!.high[k], p!.firm], [0, 3, 100])
    const slope = yard((x, z) => 1.2 + along(x, z) * .5)
    assert.ok(!slope.put(id, cell(0, 3, 0, turn)) && slope.put(id, cell(0, 2, 0, turn)))
    assert.ok(!yard((x, z) => 1 + along(x, z)).put(id, cell(0, 2, 0, turn)) && !yard(() => 0).put(id, cell(0, 0, 0, turn)))
  }
  const { put } = yard()
  assert.ok(put('base', cell(0, 1, 0)) && put('wall', cell(0, 2, 0)) && !put('fence_wood', cell(0, 2, 0)) && put('fence_wood', cell(0, 2, -1)))
  assert.ok(!put('base', cell(0, 1, -3)), '外壁の上に土台は置けない')
})

test('外壁と門: 見ている所で、はしからまっすぐにも直角にもつながり、表は外を向く', () => {
  const { frame, place } = yard(), out = (turn: number) => [[0, 1], [1, 0], [0, -1], [-1, 0]][turn]!
  const lay = (id: string, me: ReturnType<typeof man>, spin = 0) => { const { piece, ok } = frame.aim(K(id), me, spin, [me]); if (ok) frame.add({ ...piece, id: frame.size + 1 }); return ok ? piece : null }
  const first = lay('fence_wood', man(1.5, 1, 3, 0, -.6))!
  assert.ok(first && first.turn === 2 && out(first.turn)[1]! < 0)
  const z = first.j / 2, right = lay('fence_stone', man(first.x + 3, 1, z + 2.5, 0, -.5))!
  assert.deepEqual([right.i, right.j, right.turn], [first.i + 6, first.j, 2])
  const corner = lay('fort_stone', man(first.i / 2 + 2.2, 1, z + 2.5, Math.PI / 2, -.6))!
  assert.deepEqual([corner.i, corner.j, corner.turn], [first.i, first.j, 3], '直角につながる門')
  assert.equal(new Set(place.boxes.near(first.i / 2, z, .2, 1, 2).map(b => b.of)).size, 2)
  assert.ok(!frame.free(K('fence_wood'), cell(first.i + 3, 2, first.j, 1), man(first.x, 1, z + 1), [], 9), '途中からは、直角につなげない')
})

test('門: 閉じれば人も弾も通さず、開けば広く通れる。開ける人から遠い方へ、2枚いっしょに開く', () => {
  for (const id of GATES) for (const turn of [0, 1, 2, 3]) {
    const { place, frame, put } = yard(), odd = turn % 2 > 0, k = odd ? 0 : 2, side = (n: number, off = 2.5) => odd ? man(n, 1, off) : man(off, 1, n), gate = () => frame.all[0]!
    assert.ok(put(id, cell(0, 2, 0, turn)))
    const passes = (from: number, off = 2.5) => { const me = { ...newBody(0, 0, place), ...side(from, off), vx: 0, vy: 0, vz: 0, ground: true }; for (let n = 0; n < 90; n++) move(me, { right: 0, ahead: 1, yaw: odd ? (from > 0 ? 1 : -1) * Math.PI / 2 : from > 0 ? 0 : Math.PI, pitch: 0, buttons: 0 }, place); return (odd ? me.x : me.z) * from < 0 }
    const shot = (off: number) => wall({ ...side(2, off), y: 2 }, { ...side(-2, off), y: 2 }, place) > 1
    const swing = (me: ReturnType<typeof man>, people = [me]) => { const to = frame.swung(gate(), me, people); if (to) { frame.drop(to.id); frame.add(to) } return !!to }
    assert.ok(!passes(1.5) && !passes(-1.5, 3.5) && ![.4, 1, 2.5, 4, 4.6].some(shot))
    for (const n of [1.5, -1.5]) {
      assert.ok(swing(side(n)) && passes(1.5) && passes(-1.5, 1.35) && passes(1.5, 3.65) && !passes(1.5, .4) && [1, 2.5, 4].every(shot))
      const doors = gate().boxes.slice(-2), { x, y, z } = boltOf(gate())
      assert.ok(doors.every(({ low, high }) => n > 0 ? high[k] < 0 && low[k] < -1.6 : low[k] > 0 && high[k] > 1.6), '奥へ開く')
      assert.ok(doors.some(({ low, high }) => [x, y, z].every((v, a) => v > low[a]! - .06 && v < high[a]! + .06)), '錠は、扉の上')
      assert.ok(!swing(side(n), [side(0)]) && swing(side(n)) && !gate().open)
    }
    // 絵の扉の先が、当たりの箱の先に合う
    const { wings } = PIECES[gate().kind]!, left = { ...gate(), ...hang(gate(), turn, 1, leafOf(gate().kind)), open: 1 }, right = mateOf(left, wings!)
    for (const [at, far] of [[left, 1.6], [right, -1.6]] as const) { const a = turn * Math.PI / 2 + SWING[at.open]!, tip = [at.x + far * Math.cos(a), at.z - far * Math.sin(a)]; assert.ok(left.boxes.some(({ low, high }) => tip[0]! > low[0] - .11 && tip[0]! < high[0] + .11 && tip[1]! > low[2] - .11 && tip[1]! < high[2] + .11), `${id} ${turn} ${tip}`) }
    assert.equal(frame.turned(gate(), [])!.turn, turn ^ 2)
  }
})

test('外壁と門: 手に持って置くと1つ減り、HPは家の2倍。錠が付き、保存に残り、外すと物に戻る', () => {
  const { world, all, wait } = start(2, 600, ['building_log_gate', 'tool_framing_hammer', 'prop_code_lock', 'building_block_rampart_wall']), [s] = all as [Session, Session], me = world.people[0]!, of = (id: string) => world.pieces.find(p => p.kind === K(id))
  s.raise(K('fort_wood'), cell(-5, 2, -4)); wait(); s.raise(K('fence_stone'), cell(-5, 2, -4, 1)); wait()
  assert.deepEqual([of('fort_wood')!.hp, of('fence_stone')!.hp, GRADES[of('fence_stone')!.grade]!.id, me.hands.belt[0], me.hands.belt[3]], [500, 1000, 'stone', null, null])
  const { id } = of('fort_wood')!
  s.swing(id); wait()
  for (const o of all) assert.deepEqual([flat(o.frame.all), o.frame.get(id)!.open, o.frame.get(id)!.hp], [flat(world.pieces), 2, 500])
  const next = new World({ height: () => 1, boxes: new Boxes() }, [0, 0])
  next.load(world.save())
  assert.deepEqual(next.pieces, world.pieces)
  assert.deepEqual([fullOf(K('fence_wood'), 1), jobOf({ ...of('fort_wood')!, hp: 250 }, J('mend'))!.count, jobOf(of('fort_wood')!, J('metal'))], [500, 125, null])
  s.fix(id, 2); wait()
  assert.equal(of('fort_wood')!.lock, LOCK.fresh)
  s.rework(id, J('raze')); wait(15, { slot: 2 }); assert.ok(of('fort_wood'), '錠があると外せない')
  s.unfix(id); wait(15, { slot: 2 }); s.rework(id, J('raze')); wait(15, { slot: 2 }); s.rework(of('fence_stone')!.id, J('raze')); wait(15, { slot: 2 })
  assert.deepEqual([world.pieces.length, ...[...GATES.slice(0, 1), 'fence_stone'].map(k => have([...me.hands.belt, ...me.bag], PIECE_OF.indexOf(K(k))))], [0, 1, 1])
})
