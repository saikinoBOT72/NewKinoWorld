// 扉の錠の試験。番号を決める、聞かれる、まちがえる、外す、保存する。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Boxes } from '#shared/boxes.ts'
import { bolt } from '#shared/door.ts'
import { Frame } from '#shared/frame.ts'
import { LOCK_ITEM } from '#shared/items.ts'
import { eyeOf } from '#shared/loose.ts'
import { LOCK, jobOf, type Cell } from '#shared/piece.ts'
import { ASK, BOLT } from '#shared/protocol.ts'
import { Houses } from '#server/houses.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { K, cell, man, yard, start, J } from './yard.ts'

test('番号の錠: 付けて決めると、ほかの人は番号が要る。まちがえると体力が減り、合えば次からは聞かない。保存に残り、番号は送らない', () => {
  const { world, all, wait } = start(2, 600, ['tool_framing_hammer', 'prop_code_lock']), [a, b] = all as [Session, Session], [me, you] = world.people as [typeof world.people[0], typeof world.people[0]]
  for (const [kind, at] of [['base', cell(-1, 1, -4)], ['doorway', cell(-1, 2, -4)], ['door', cell(-1, 2, -4)]] as const) { a.raise(K(kind), at); wait() }
  Object.assign(you!, { x: .9, z: 0 }); you!.hands.belt[1] = null; wait()
  const door = () => world.pieces.find(p => p.id === 3)!, asked = (s: Session, run: () => void) => { run(); wait(); return s.asks.splice(0).map(q => q.ask) }, swung = (s: Session) => { const was = door().open; const got = asked(s, () => s.swing(3)); return [door().open !== was, got] }
  assert.deepEqual(asked(b, () => b.touch(3)), [], '錠が無い')
  assert.deepEqual([asked(b, () => b.fix(3, 1)), door().lock], [[], LOCK.none], '錠を持っていない')
  assert.deepEqual([asked(a, () => a.fix(3, 1)), door().lock, me!.hands.belt[1]], [[ASK.choose], LOCK.fresh, null])
  assert.equal(asked(a, () => a.fix(3, 1)).length, 0, '2つは付かない')
  assert.deepEqual([swung(b), swung(b)], [[true, []], [true, []]], '番号を決めるまでは、誰でも開く')
  assert.deepEqual([asked(a, () => a.code(3, 10000)), asked(a, () => a.code(3, 420)), door().lock], [[], [ASK.done], LOCK.shut])
  assert.deepEqual([swung(a), swung(a), swung(b)], [[true, []], [true, []], [false, [ASK.enter]]])
  assert.deepEqual([asked(b, () => b.touch(3)), asked(b, () => b.unfix(3)), asked(a, () => a.touch(3))], [[ASK.enter], [], [ASK.choose]])
  a.rework(3, J('raze')); wait(); a.rework(3, J('wood')); wait()
  assert.deepEqual([door().grade, door().lock, jobOf(door(), J('raze'))], [1, LOCK.shut, null], '壊せないが、上げても錠は残る')
  const { hp } = you!
  assert.deepEqual([asked(b, () => b.code(3, 421)), hp - you!.hp, door().open], [[ASK.wrong], 10, 0])
  assert.deepEqual([asked(b, () => b.code(3, 420)), door().open > 0, swung(b)], [[ASK.done], true, [true, []]], '合えば、すぐ開く')
  for (const o of all) assert.deepEqual([o.frame.get(3)!.lock, JSON.stringify(o.frame.get(3), (k, v) => k === 'of' ? 0 : v).includes('420')], [LOCK.shut, false])
  const next = new World({ height: () => 1, boxes: new Boxes() }, [0, 0])
  next.load(world.save())
  assert.deepEqual(next.pieces, world.pieces)
  asked(a, () => a.code(3, 7))
  assert.deepEqual(swung(b), [false, [ASK.enter]], '決め直すと、入れ直し')
  assert.deepEqual([asked(a, () => a.unfix(3)), door().lock, me!.hands.belt.filter(s => s?.item === LOCK_ITEM).length], [[ASK.done], LOCK.none, 1], '外すと戻る')
  Object.assign(you!, { x: 0, z: 9 }); a.fix(3, me!.hands.belt.findIndex(s => s?.item === LOCK_ITEM)); wait(); a.code(3, 1); wait()
  assert.deepEqual([asked(b, () => b.touch(3)), asked(b, () => b.code(3, 1)), swung(b)], [[], [], [false, []]], '遠い')
})

test('番号の錠: 開いていても閉じていても、そこを見たときだけ、錠を見ている', () => {
  for (const turn of [0, 1, 2, 3]) for (const open of [0, 1, 2]) {
    const { frame } = yard(), p = frame.add({ ...cell(0, 2, 0, turn), id: 1, kind: K('door'), grade: 0, hp: 9, open, lock: LOCK.shut }), at = bolt(p), me = man(at.x + 1, 1, at.z + 1), eye = eyeOf(me)
    const look = (up: number) => ({ ...me, yaw: Math.PI / 4, pitch: Math.atan2(at.y + up - eye.y, Math.SQRT2) })
    assert.deepEqual([frame.bolted(look(0), p), frame.bolted(look(.4), p), frame.bolted({ ...look(0), yaw: Math.PI * 1.25 }, p)], [true, false, false], `${turn} ${open}`)
  }
})

test('番号の錠: 端末の鍵がある人は、保存して戻しても覚えられている', () => {
  const frame = () => { const place = { height: () => 1, boxes: new Boxes() }; return new Frame(place) }, me = { ...man(-.2 + .5, 1, 0), ground: true, who: 0 }
  const one = new Houses(frame()), at = (id: number, kind: string, c: Cell, lock?: [string, number | null, number[]]) => [id, kind, 'wood', c.i, c.h, c.j, c.turn, 250, 0, lock] as const
  one.load([at(1, 'base', cell(-1, 1, -4)), at(2, 'doorway', cell(-1, 2, -4)), at(3, 'door', cell(-1, 2, -4), ['prop_code_lock', 5, [0]])] as never)
  assert.deepEqual([one.swing(3, { ...me, who: 1 }, []), one.swing(3, me, []), one.all.at(-1)!.open > 0], [ASK.enter, null, true])
  assert.equal(one.bolt(3, BOLT.code, 5, { ...me, who: -1 }, []), ASK.done)
  assert.deepEqual(one.save().at(-1)![9], ['prop_code_lock', 5, [0]], '鍵が無い人は残さない')
})
