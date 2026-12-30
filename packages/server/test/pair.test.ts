// 両開きの試験。広い戸口は壁2枚ぶんで、2枚扉はその戸口にだけはまり、左右いっしょに、開ける人から遠い方へ開く。上げられ、錠が付く。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import info from '#assets/models.json' with { type: 'json' }
import { mateOf } from '#shared/door.ts'
import { move, newBody } from '#shared/move.ts'
import { LOCK, PIECES, boltOf, jobOf } from '#shared/piece.ts'
import { wall } from '#shared/shot.ts'
import type { Session } from '../../client/src/session.ts'
import { J, K, cell, flat, man, start, yard } from './yard.ts'

const WAY = K('gateway'), PAIR = K('doors')

test('両開き: 2枚の扉が、広い戸口をすき間なくふさぐ', () => {
  const { models, mate } = PIECES[PAIR]!
  assert.equal(new Set([...models, ...mate!]).size, 10)
  models.forEach((m, n) => {
    const [l, r] = [m, mate![n]!].map(id => info.models[id as 'building_gate_door_wood_l'].box) as [number[], number[]], far = 2.1
    assert.ok(l[0]! > -.05 && r[3]! < .05 && far + r[0]! - l[3]! < .02 && l[3]! < 1.08 && r[0]! > -1.1, `${m} ${l} ${r}`)
    for (const b of [l, r]) assert.ok(b[1]! >= 0 && b[1]! < .05 && b[4]! > 2.13 && b[4]! < 2.3, `${m} ${b}`)
  })
})

test('両開き: 閉じれば人も弾も通さず、開けば広く通れる。人に当たる方へは動かない', () => {
  for (const turn of [0, 1, 2, 3]) {
    const { place, frame, put } = yard(), odd = turn % 2 > 0, next = odd ? cell(0, 1, 3) : cell(3, 1, 0), at = cell(0, 2, 0, turn), half = { ...next, h: 2, turn }
    assert.ok(put('base', cell(0, 1, 0)) && !put('gateway', at) && put('base', next) && !put('doors', at), '戸口が無ければ、はまらない')
    assert.ok(put('gateway', { ...at, turn: turn & 1 }) && !put('wall', { ...half, turn: turn & 1 }) && !put('door', at) && !put('doors', half), '1枚の扉と、ずれた2枚扉は、はまらない')
    const side = (n: number, off = 1.5) => odd ? man(n, 1, off) : man(off, 1, n), pair = () => frame.all.find(p => p.kind === PAIR)!
    const passes = (from: number, off = 1.5) => { const me = { ...newBody(0, 0, place), ...side(from, off), vx: 0, vy: 0, vz: 0, ground: true }; for (let n = 0; n < 90; n++) move(me, { right: 0, ahead: 1, yaw: odd ? (from > 0 ? 1 : -1) * Math.PI / 2 : from > 0 ? 0 : Math.PI, pitch: 0, buttons: 0 }, place); return (odd ? me.x : me.z) * from < 0 }
    const shot = (off: number) => wall({ ...side(2, off), y: 2 }, { ...side(-2, off), y: 2 }, place) > 1
    const swing = (me: ReturnType<typeof man>, people = [me]) => { const to = frame.swung(pair(), me, people); if (to) { frame.drop(to.id); frame.add(to) } return !!to }
    assert.ok(passes(1) && put('doors', at) && !put('doors', at) && !put('doors', { ...at, turn: turn ^ 2 }))
    assert.ok(!passes(1) && !passes(-1, 2.2) && ![.6, 1.5, 2.4].some(shot))
    const mate = mateOf(pair()), across = odd ? 'z' : 'x', ends = [pair()[across], mate[across]].sort((a, b) => a - b)
    assert.ok(Math.abs(ends[0]! - .45) < .01 && Math.abs(ends[1]! - 2.55) < .01, `ちょうつがい ${ends}`)
    for (const n of [1, -1]) {
      assert.ok(swing(side(n)) && pair().boxes.length === 2 && passes(1) && passes(-1, .97 + .1) && passes(1, 1.95) && [.75, 1.5, 2.25].every(shot), '開けば、左右とも通れる')
      const k = odd ? 0 : 2, { x, y, z } = boltOf(pair())
      assert.ok(pair().boxes.every(({ low, high }) => n > 0 ? high[k] < .01 && low[k] < -1 : low[k] > -.01 && high[k] > 1), '奥へ、2枚とも開く')
      assert.ok(pair().boxes.some(({ low, high }) => [x, y, z].every((v, k) => v > low[k]! && v < high[k]!)), '錠は、扉の上')
      for (const off of [.8, 1.5, 2.2]) assert.ok(!swing(side(n), [side(0, off)]), '戸口に人がいれば、閉まらない')
      assert.ok(swing(side(n)) && !pair().open)
    }
    assert.ok(swing(side(1), [side(1), side(-.6, 2.55)]) && pair().boxes.every(b => b.high[odd ? 0 : 2] > 1), '右の奥に人がいれば、手前へ')
    assert.ok(swing(side(2.2)) && !swing(side(1), [side(-.6, .45), side(.6, 2.55)]) && !swing(side(5)))
    assert.equal(frame.turned(pair(), [])!.turn, turn ^ 2)
    assert.ok(put('wall', { ...at, h: 8, turn: turn & 1 }) && put('wall', { ...next, h: 8, turn: turn & 1 }), '両方の半分が、上を支える')
    frame.drop(frame.all.find(p => p.kind === WAY)!.id)
    assert.deepEqual(frame.weak.map(p => p.kind).sort(), [K('wall'), K('wall'), PAIR].sort())
  }
})

test('両開き: 木で建て、段階を上げ、錠を付ける。戸口を壊すと、扉も崩れる', () => {
  const { world, all, wait } = start(2, 600, ['tool_framing_hammer', 'prop_code_lock']), [s] = all as [Session, Session], of = (kind: number) => world.pieces.find(p => p.kind === kind)
  for (const i of [-3, 0]) { s.raise(K('base'), cell(i, 1, -4)); wait() }
  s.raise(WAY, cell(-3, 2, -4)); wait(); s.raise(PAIR, cell(-3, 2, -4)); wait()
  assert.ok(of(WAY) && of(PAIR))
  s.rework(of(PAIR)!.id, J('wood')); wait(); s.swing(of(PAIR)!.id); wait()
  assert.deepEqual([of(PAIR)!.grade, of(WAY)!.grade, of(PAIR)!.open], [1, 0, 2])
  for (const o of all) assert.deepEqual([flat(o.frame.all), o.frame.get(of(PAIR)!.id)!.open], [flat(world.pieces), 2])
  s.fix(of(PAIR)!.id, 1); wait()
  assert.deepEqual([of(PAIR)!.lock, jobOf(of(PAIR)!, J('raze')), jobOf(of(WAY)!, J('raze'))!.count], [LOCK.fresh, null, 0])
  s.rework(of(WAY)!.id, J('raze')); wait(60)
  assert.deepEqual([of(WAY), of(PAIR)], [undefined, undefined])
})
