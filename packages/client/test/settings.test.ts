// 設定: 壊れた値を拾わず、キーが重ならない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { actionOf, bind, clean, first } from '../src/settings.ts'

test('壊れた設定は、元の値か、幅の中に直す', () => {
  const base = first(false)
  for (const bad of [null, 3, 'x', { turn: 'x', quality: 9, frames: NaN, keys: 5 }, { keys: { jump: 'Digit1', run: 'Escape', aim: 7 } }, { spots: { fire: [2, 0], jump: [1], aim: 3, x: [0, 0] } }, { sizes: { fire: 9, jump: 'x', x: 1 } }]) assert.deepEqual(clean(bad, base), base)
  const s = clean({ turn: 99, size: 0, quality: 0, keys: { jump: 'KeyV' }, spots: { fire: [.5, 1] }, sizes: { ring: 1.4 } }, base)
  assert.deepEqual([s.turn, s.size, s.quality, s.keys.jump, s.spots, s.sizes], [3, .8, 0, 'KeyV', { fire: [.5, 1] }, { ring: 1.4 }])
  assert.deepEqual(clean(JSON.parse(JSON.stringify(s)), base), s)
})

test('使っているキーを選ぶと入れかわり、矢印は割り当てるまで歩くキー', () => {
  const s = first(false)
  bind(s, 'jump', 'KeyC')
  assert.deepEqual([s.keys.jump, s.keys.crouch], ['KeyC', 'Space'])
  assert.equal(actionOf(s, 'ArrowUp'), 'ahead')
  bind(s, 'reload', 'ArrowUp')
  assert.equal(actionOf(s, 'ArrowUp'), 'reload')
  assert.deepEqual(clean(s, first(false)), s)
})
