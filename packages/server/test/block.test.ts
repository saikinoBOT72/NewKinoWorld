// まとめ置きの試験。広がる向き、置けない所を抜く、坂、材料、サーバーに全部届く、早さ。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { have, make } from '#shared/items.ts'
import type { Piece } from '#shared/piece.ts'
import type { Session } from '../../client/src/session.ts'
import { K, cell, man, start, yard } from './yard.ts'

const yes = () => true
const spots = (all: Piece[]) => all.map(({ i, h, j }) => [i, h, j].join()).sort()
const floor = (put: ReturnType<typeof yard>['put'], n = 2) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) assert.ok(put('base', cell(i * 3, 1, j * 3))) }

test('土台は、見ている方へ2×2枚。試しただけでは、何も変わらない', () => {
  const { frame, put } = yard()
  const { pieces, ok } = frame.block(K('base'), man(.3, 1, 3.3, 0, -.7), 0, [], 9, yes), [a] = pieces as [Piece]
  assert.ok(ok && pieces.length === 4 && frame.size === 0 && frame.weak.length === 0)
  assert.ok(pieces.every(p => p.j <= a.j && p.h === 1), '人から遠い方へ')
  assert.deepEqual(spots(frame.block(K('base'), man(.3, 1, 3.3, 0, -.7), 0, [], 9, yes).pieces), spots(pieces))
  for (const p of pieces) assert.ok(put('base', p))
  assert.equal(frame.size, 4)
})

test('壁と階段は横に2枚、戸口は1枚。床は支えがつながる分だけ。屋根は2段', () => {
  const { frame, put } = yard(), me = man(1.5, 1.5, 1.5)
  floor(put)
  const look = (kind: string, yaw: number, pitch: number) => frame.block(K(kind), { ...me, yaw, pitch }, 0, [], 9, yes).pieces
  assert.deepEqual(spots(look('wall', 0, -.5)), ['0,2,0', '3,2,0'])
  assert.deepEqual(spots(look('window', Math.PI / 2, -.5)), ['0,2,0', '0,2,3'])
  assert.equal(look('doorway', 0, -.5).length, 1)
  assert.deepEqual(spots(look('stairs', 0, -.9)), ['0,2,0', '3,2,0'])
  for (const i of [0, 3]) assert.ok(put('wall', cell(i, 2, 0)))
  assert.deepEqual(spots(look('floor', 0, 1)), ['0,7,0', '0,7,3', '3,7,0', '3,7,3'], '壁から遠い床は、手前の床が支える')
  const roof = look('roof', 0, 1.2)
  assert.ok(roof.length === 4 && new Set(roof.map(p => p.h)).size === 2 && new Set(roof.map(p => p.turn)).size === 1, spots(roof).join(' '))
  for (const p of roof) assert.ok(put('roof', p), '並びの順に置ける')
  assert.equal(frame.weak.length, 0)
})

test('ふさがった所、よその土地、足りない材料の分は抜く。先頭がだめなら置けない', () => {
  const { frame, put } = yard(), me = man(1.5, 1.5, 1.5, 0, -.5)
  floor(put)
  const count = (most: number, may = (_: Piece) => true) => { const { pieces, ok } = frame.block(K('wall'), me, 0, [], most, may); return [pieces.length, ok] }
  assert.deepEqual([count(9), count(1), count(0)], [[2, true], [1, true], [1, false]])
  const [a] = frame.block(K('wall'), me, 0, [], 9, yes).pieces as [Piece]
  assert.deepEqual([count(9, p => p.i === a.i), count(9, p => p.i !== a.i)], [[1, true], [1, false]])
  assert.ok(put('wall', cell(3, 2, 0)))
  assert.deepEqual(spots(frame.block(K('wall'), { ...me, x: .75 }, 0, [], 9, yes).pieces), ['0,2,0'])
})

test('坂では、いちばん高い所に合わせて4枚とも置ける', () => {
  const { frame } = yard((_, z) => 1 - z * .3), me = man(0, 1, 0, 0, -.6)
  const { pieces, ok } = frame.block(K('base'), me, 0, [], 9, yes)
  assert.ok(ok && pieces.length === 4 && new Set(pieces.map(p => p.h)).size === 1, `${pieces.length}枚`)
})

test('1回で送った分が全部建ち、材料が枚数ぶん減る', () => {
  const { world, all, wait } = start(1, 130), [s] = all as [Session], wood = () => have(world.people[0]!.bag, make('wood').item)
  const put = (kind: string, cost: number) => { const { pieces } = s.frame.block(K(kind), s.me!, 0, [s.me!], Math.floor(wood() / cost), yes); for (const p of pieces) s.raise(K(kind), p); wait(); return pieces.length }
  assert.deepEqual([put('base', 20), world.pieces.length, wood()], [4, 4, 50])
  assert.deepEqual([put('wall', 20), world.pieces.length, wood(), s.frame.size], [2, 6, 10, 6])
})

test('組で試しても、すぐ決まる', () => {
  const { frame } = yard()
  for (let n = 0; n < 2500; n++) frame.add({ ...cell(n % 50 * 3, 1, Math.floor(n / 50) * 3), id: n + 1, kind: 0, grade: 0, hp: 10, open: 0, lock: 0 })
  const from = performance.now()
  for (let n = 0; n < 100; n++) frame.block(K('wall'), man(37, 1.5, 37, n, -.5), 0, [], 9, yes)
  assert.ok((performance.now() - from) / 100 < 15, `${(performance.now() - from) / 100}ミリ秒`)
  console.log(`# まとめ置き ${((performance.now() - from) / 100).toFixed(2)}ミリ秒`)
})
