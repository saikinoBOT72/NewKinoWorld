// 管理箱の試験。置ける所、登録した人だけが建てる、全員の登録を消す、壊すと守りが消える、保存する。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import table from '#content/stations.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { Frame } from '#shared/frame.ts'
import { allowed, settled } from '#shared/guard.ts'
import { ALL, BELT, make } from '#shared/items.ts'
import { INK } from '#shared/ink.ts'
import { BUTTON } from '#shared/protocol.ts'
import { FIRST, KINDS, stationOf } from '#shared/station.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { J, K, cell, start, yard } from './yard.ts'

const KIND = KINDS.findIndex(k => k.guard), FAR = table.guard, ON = { i: -1, j: -7, turn: 0 }
const box = (i: number, j: number, y = 1, id = 0) => stationOf({ id, kind: KIND, i, j, turn: 0, y, lit: false })

test('管理箱は、建てた床に四隅が乗り、ほかの管理箱と守る所が重ならない所にだけ置ける', () => {
  const { place, put } = yard()
  assert.ok(put('base', cell(-1, 1, -4)) && put('wall', cell(-1, 2, -4)))
  const ok = (s: ReturnType<typeof box>, all = [] as ReturnType<typeof box>[]) => settled(s, all, place)
  assert.deepEqual([ok(box(-1, -7)), ok(box(1, -7)), ok(box(-1, -9)), ok(box(20, 20)), ok(box(-1, -8, 4))], [true, false, false, false, false])
  assert.deepEqual([ok(box(-1, -7), [box(FAR * 8 - 9, -7, 1, FIRST)]), ok(box(-1, -7), [box(FAR * 8 + 1, -7, 1, FIRST)])], [false, true])
  const all = [box(-1, -7, 1, FIRST)], at = (x: number) => ({ x: all[0]!.x + x, z: all[0]!.z })
  assert.deepEqual([allowed(at(FAR - 1), all, new Set()), allowed(at(FAR + 1), all, new Set()), allowed(at(1), all, new Set([FIRST]))], [false, true, true])
})

test('守る所では、登録した人だけが建て、上げ、壊せる。登録した人は全員の登録を消せ、片付けられる', () => {
  const { world, all, wait } = start(2, 900, ['tool_framing_hammer', 'prop_base_cabinet']), [a, b] = all as [Session, Session], [, you] = world.people
  Object.assign(you!, { x: 1.4, z: 0 }); you!.bag[0] = make('wood', 900); wait()
  const count = () => world.pieces.length, mine = () => all.map(s => s.mine.size), raise = (s: Session, i: number) => { const was = count(); s.raise(K('base'), cell(i, 1, -4)); wait(); return count() - was }
  a.build(1, ON); wait()
  assert.equal(world.builds.length, 0, '地面には置けない')
  assert.equal(raise(a, -1), 1)
  a.build(1, ON); wait()
  assert.deepEqual([world.builds.length, mine()], [1, [1, 0]], '置いた人は登録される')
  assert.deepEqual([raise(b, 2), raise(a, 2)], [0, 1])
  const id = world.pieces.at(-1)!.id
  b.rework(id, J('wood')); b.rework(id, J('raze')); b.enlist(FIRST, true); b.raze(FIRST); wait()
  assert.deepEqual([count(), world.pieces.at(-1)!.grade, world.builds.length, mine()], [2, 0, 1, [1, 0]], '登録していなければ、何もできない')
  b.enlist(FIRST); wait()
  assert.deepEqual([mine(), raise(b, 5)], [[1, 1], 1])
  b.enlist(FIRST, true); wait()
  assert.deepEqual([mine(), raise(a, 8), raise(b, 8)], [[0, 0], 0, 0], '全員が消える')
  Object.assign(you!, { x: 30 }); wait(); b.enlist(FIRST); wait()
  assert.deepEqual([mine(), raise(b, 58)], [[0, 0], 1], '遠くからは登録できず、守る所の外には建てられる')
  a.enlist(FIRST); wait(); a.raze(FIRST); wait()
  assert.deepEqual([world.builds.length, mine(), a.slots.filter(s => s?.item === make('prop_base_cabinet').item).length], [0, [0, 0], 1])
})

test('管理箱は、登録していない人でも道具で壊せ、壊すと建てられる', () => {
  const { world, all, wait } = start(2, 900, ['tool_framing_hammer', 'prop_base_cabinet']), [a, b] = all as [Session, Session], [me, you] = world.people
  a.raise(K('base'), cell(-1, 1, -4)); wait(); a.build(1, ON); wait()
  Object.assign(me!, { x: 9 }); Object.assign(you!, { x: .25, z: 0 }); you!.hands.belt[0] = make('tool_metal_axe'); you!.bag[0] = make('wood', 100); you!.told = false
  const raise = () => { b.raise(K('base'), cell(2, 1, -4)); wait(); return world.pieces.length }
  assert.equal(raise(), 1)
  let beats = 0
  for (; world.builds.length && beats < 15000; beats += 30) wait(30, { buttons: BUTTON.fire, pitch: -.3 })
  assert.ok(beats > 9000 && beats < 12000, `${beats}`)
  assert.deepEqual([a.mine.size, raise()], [0, 2])
})

test('登録とHPは保存に残り、鍵が無い人は残さない。前の保存も読める', () => {
  const load = (more: object) => { const boxes = new Boxes(), place = { height: () => 1, boxes, frame: new Frame({ height: () => 1, boxes }) }, w = new World(place, [0, 0]), rows = new World({ height: () => 1, boxes: new Boxes() }, [0, 0]).save(); w.load(rows.set('builds', JSON.stringify([{ id: FIRST, kind: KINDS[KIND]!.id, ...ON, y: 1, lit: false, fire: {}, ...more }]))); return JSON.parse(w.save().get('builds')!)[0] }
  const { hp, known } = load({ hp: 40, known: [0, 3, -2] }), old = load({})
  assert.deepEqual([hp, known, old.hp, old.known], [40, [0, 3], KINDS[KIND]!.guard!.hp, []])
})

test('郵便受けは、誰でも入れられ、出すのと片付けるのは、そこを守る管理箱に登録した人だけ', () => {
  const { world, all, wait } = start(2, 900, ['tool_framing_hammer', 'prop_base_cabinet', 'prop_curb_fixtures_mailbox']), [a, b] = all as [Session, Session], [, you] = world.people, POST = FIRST + 1
  a.raise(K('base'), cell(-1, 1, -4)); wait(); a.build(1, ON); wait(); a.build(2, { i: 4, j: -6, turn: 0 }); wait()
  assert.equal(world.builds.length, 2)
  Object.assign(you!, { x: 1.4, z: 0 }); you!.bag[0] = make('stone', 50); you!.bag[1] = make('iron', 5); you!.told = false; wait()
  const inside = () => world.stores.find(s => s.at.id === POST)!.slots.map(s => s?.count ?? 0).slice(0, 2)
  b.open(POST); wait(); b.move(BELT, ALL, 50); wait()
  assert.deepEqual([b.store.length, inside()], [8, [50, 0]], '入れられる')
  b.move(ALL, BELT, 50); b.move(ALL, ALL + 1, 50); b.move(BELT + 1, ALL, 5); b.drop(ALL, 50); wait(60)
  assert.deepEqual([inside(), world.loose.length, b.grabs.length], [[50, 0], 0, 0], '出す、動かす、入れかえる、落とすは、できない')
  a.open(POST); wait(); a.move(ALL, BELT + 5, 50); wait(60)
  assert.deepEqual([inside(), a.slots[BELT + 5]?.count], [[0, 0], 50])
  b.raze(POST); wait()
  assert.equal(world.builds.length, 2, '空でも、人の物は片付けられない')
  a.raze(POST); wait()
  assert.equal(world.builds.length, 1)
})

test('看板は、そこの管理箱に登録した人だけが、絵をかき、外せる', () => {
  const { world, all, wait } = start(2, 900, ['tool_framing_hammer', 'prop_base_cabinet', 'prop_sign_boards_stand']), [a, b] = all as [Session, Session], SIGN = FIRST + 1, ink = (v: number) => new Uint8Array(INK).fill(v)
  a.raise(K('base'), cell(-1, 1, -4)); wait(); a.build(1, ON); wait(); a.build(2, { i: 4, j: -6, turn: 0 }); wait()
  assert.equal(world.builds.length, 2)
  Object.assign(world.people[1]!, { x: 1.4, z: 0 }); wait()
  b.draw(SIGN, ink(1)); b.raze(SIGN); wait()
  assert.deepEqual([b.inks.size, world.builds.length], [0, 2])
  a.draw(SIGN, ink(2)); wait()
  assert.deepEqual(b.inks.get(SIGN), ink(2))
  a.raze(SIGN); wait()
  assert.equal(world.builds.length, 1)
})
