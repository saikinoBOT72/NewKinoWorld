// 体の減り方の試験。空腹、渇き、出血。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import body from '#content/body.json' with { type: 'json' }
import { TICK } from '#shared/protocol.ts'
import { cut, live, newLife, type Life } from '#server/vital.ts'

const pass = (me: Life, seconds: number) => { for (let n = Math.round(seconds * TICK); n > 0; n--) live(me) }

test('60分で空になり、それまで体力は減らない。空のままだと、少しずつ減って倒れる', () => {
  const me = newLife()
  pass(me, body.food.last / 2)
  assert.ok(Math.abs(me.food - 50) < .1 && Math.abs(me.water - 50) < .1)
  pass(me, body.food.last / 2 + 1)
  assert.deepEqual([me.food, me.water, me.hp], [0, 0, 100])
  me.water = 100
  me.ache = 0
  pass(me, body.starve * 10)
  assert.equal(me.hp, 90)
  me.water = 0
  pass(me, body.starve * 10)
  assert.equal(me.hp, 70, '両方が空なら2倍')
  pass(me, body.starve * 200)
  assert.equal(me.hp, 0)
})

test('出血は、決まった分だけ減って止まる。上限があり、倒れたら0より下へ行かない', () => {
  const me = newLife()
  cut(me, 8.4)
  assert.deepEqual([me.bleed, me.hp], [8, 100])
  pass(me, body.bleed.each * 3)
  assert.deepEqual([me.bleed, me.hp], [5, 97])
  pass(me, 60)
  assert.deepEqual([me.bleed, me.hp], [0, 92])
  cut(me, 999)
  assert.equal(me.bleed, body.bleed.most)
  me.hp = 3
  pass(me, 60)
  assert.equal(me.hp, 0)
})
