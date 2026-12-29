// 火の光: 光の数はいつも同じ。近い火から照らし、付くときも消えるときも、替わるときも、急に変わらない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { KINDS } from '#shared/station.ts'
import { setHour } from '../src/day.ts'
import { Lamps, type Fire } from '../src/lamps.ts'

const fire = (id: number, x: number): Fire => ({ id, at: new Vector3(x, 1, 0), reach: 10 }), eye = new Vector3(0, 2, 0)
const lit = (l: Lamps) => l.lights.filter(o => o.intensity > 0).map(o => o.position.x).sort((a, b) => a - b)
const wait = (l: Lamps, fires: Fire[], at = eye) => { for (let n = 0; n < 60; n++) l.update(fires, at, n * 16, .016) }

test('燃える施設は、どれも照らす', () => { for (const k of KINDS) assert.equal(k.light?.length, k.melt === undefined ? undefined : 3) })

test('近い火から照らし、離れると別の火に替わる。遠い火は照らさない', () => {
  const l = new Lamps(), all = [40, 10, 30, 20, 500].map((x, n) => fire(n, x)), count = l.lights.length
  wait(l, all)
  assert.deepEqual(lit(l), [10, 20, 30])
  assert.equal(l.lights.length, count)
  assert.deepEqual(l.hands.map(h => h.position.y), [-1, -1, -1])      // 目を原点にする
  wait(l, all, new Vector3(45, 2, 0))
  assert.deepEqual(lit(l), [20, 30, 40])
})

test('消すと、だんだん暗くなって消える', () => {
  const l = new Lamps()
  wait(l, [fire(1, 5)])
  const full = l.lights[0]!.intensity
  l.update([], eye, 0, .016)
  assert.ok(l.lights[0]!.intensity > full * .7)
  wait(l, [])
  assert.deepEqual(lit(l), [])
})

test('昼は夜より弱い。銃口の光はすぐ消える', () => {
  const l = new Lamps(), at = (night: boolean) => { setHour({ night, way: .5 }); wait(l, [fire(1, 5)]); return l.lights[0]!.intensity }
  assert.ok(at(false) < at(true) / 2)
  l.flash(eye)
  l.update([], eye, 0, .016)
  assert.ok(l.burst.intensity > 5)
  wait(l, [])
  assert.equal(l.burst.intensity, 0)
})
