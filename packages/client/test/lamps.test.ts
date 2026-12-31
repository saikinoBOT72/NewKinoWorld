// 火の光: 光の数はいつも同じ。近い火から照らし、付くときも消えるときも、替わるときも、急に変わらない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { HELD_OF, ITEMS } from '#shared/items.ts'
import { newGait } from '#shared/gait.ts'
import type { Person } from '#shared/protocol.ts'
import { KINDS } from '#shared/station.ts'
import { carried } from '../src/carried.ts'
import { setHour } from '../src/day.ts'
import { Lamps, type Beam, type Fire } from '../src/lamps.ts'

const fire = (id: number, x: number): Fire => ({ id, at: new Vector3(x, 1, 0), reach: 10 }), eye = new Vector3(0, 2, 0)
const lit = (l: Lamps) => l.lights.filter(o => o.intensity > 0).map(o => o.position.x).sort((a, b) => a - b)
const wait = (l: Lamps, fires: Fire[], at = eye) => { for (let n = 0; n < 60; n++) l.update(fires, at, n * 16, .016) }

test('燃える施設とランタンと電気の灯りだけが照らす', () => { for (const k of KINDS) assert.equal(!!k.light, k.melt !== undefined || !!k.lamp || !!k.bulb) })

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

test('懐中電灯は、近い2つだけがすぐ点き、向きに付いて動く。たいまつは強さを持てる', () => {
  const l = new Lamps(), way = new Vector3(0, 0, -1), beam = (id: number, x: number): Beam => ({ id, at: new Vector3(x, 1, 0), reach: 40, power: 6, way, wide: .4 }), run = (all: Beam[]) => { for (let n = 0; n < 12; n++) l.update([], eye, n * 16, .016, all) }
  setHour({ night: true, way: .5 })
  run([beam(-1, 0), beam(-5, 60), beam(-6, 9)])
  assert.deepEqual(l.beams.map(b => [b.position.x, b.intensity > 5, b.target.position.z]), [[0, true, -1], [9, true, -1]])
  run([])
  assert.ok(l.beams.every(b => b.intensity === 0))
  const glow = (power?: number) => { wait(l, []); wait(l, [{ ...fire(1, 5), ...power && { power } }]); return l.lights.find(o => o.intensity)!.intensity }
  assert.ok(Math.abs(glow(3.25) / glow() - .5) < .01)
})

test('手に持つ灯りは、点いている人だけ照らす', () => {
  const held = (id: string) => HELD_OF[ITEMS.findIndex(i => i.id === id)]!, man = (id: number, weapon: number, aim: boolean): Person => ({ id, hat: 0, wear: 0, weapon, aim, x: id, y: 0, z: 0, yaw: Math.PI / 2, pitch: 0, crouch: false, ground: true, ...newGait() })
  const { fires, beams } = carried(null, eye, { yaw: 0, pitch: 0 }, [man(1, held('tool_pine_torch'), true), man(2, held('tool_flashlight'), true), man(3, held('tool_flashlight'), false), man(4, held('tool_rock'), true), man(5, held('bandage'), true), man(6, -1, true)])
  assert.deepEqual([fires.map(f => f.id), beams.map(b => b.id)], [[-2], [-3]])
  assert.ok(beams[0]!.way.x < -.99)
})
