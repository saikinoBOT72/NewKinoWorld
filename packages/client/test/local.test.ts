// 端末に残す物: 壊れた値を拾わない。よく作る物は、多く、新しく作った順に並ぶ。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clean as marks } from '../src/marks.ts'
import { clean, count, rank, type Scores } from '../src/often.ts'

test('壊れた印と点は捨てる', () => {
  assert.deepEqual(marks([[1, 2], [3], 'x', [null, 1], [NaN, 0], [-5, 9]]), [[1, 2], [-5, 9]])
  for (const bad of [null, 3, 'x', { a: 1 }]) assert.deepEqual(marks(bad), [])
  assert.deepEqual(clean({ a: 1, b: 'x', c: -1, d: null }), { a: 1 })
  for (const bad of [null, 3, []]) assert.deepEqual(clean(bad), {})
})

test('よく作る物は多い順で、作らなくなると下がって消える', () => {
  let s: Scores = {}
  for (const id of ['a', 'b', 'b', 'c', 'b', 'a']) s = count(s, id)
  assert.deepEqual(rank(s), ['b', 'a', 'c'])
  for (let n = 0; n < 5; n++) s = count(s, 'c')
  assert.equal(rank(s)[0], 'c')
  for (let n = 0; n < 200; n++) s = count(s, 'c')
  assert.deepEqual(rank(s), ['c'])
  for (let n = 0; n < 40; n++) s = count(s, `x${n}`)
  assert.equal(rank(s).length, 12)
})
