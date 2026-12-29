// 弾の跡: 銃は撃ってすぐ線が出て、当たったあと消える。弓には出ない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Object3D, Vector3, type InstancedBufferGeometry, type Mesh } from 'three'
import { Boxes } from '#shared/boxes.ts'
import type { Loose } from '#shared/loose.ts'
import { Flying } from '../src/flying.ts'

const count = (f: Flying) => (f.group.children.find(c => (c as Mesh<InstancedBufferGeometry>).geometry?.getAttribute('a')) as Mesh<InstancedBufferGeometry>).geometry.instanceCount
const shot = (weapon: number) => ({ weapon, seed: 1, x: 0, y: 1.7, z: 0, yaw: 0, pitch: -.02, spread: 0, power: 1 })

// 線の点を、始まりから順に
const line = (f: Flying) => {
  const { a, b } = (f.group.children.find(c => (c as Mesh<InstancedBufferGeometry>).geometry?.getAttribute('a')) as Mesh<InstancedBufferGeometry>).geometry.attributes, n = count(f), at = (t: typeof a, k: number) => new Vector3(t!.getX(k), t!.getY(k), t!.getZ(k))
  return Array.from({ length: n + 1 }, (_, k) => k < n ? at(a, k) : at(b, n - 1))
}

test('銃口から落ちる所まで、折れずに進む', () => {
  const f = new Flying({ height: () => 0, boxes: new Boxes() }, new Object3D()), ways: Vector3[] = []
  f.add({ ...shot(2), pitch: -.08 }, 1, new Vector3(.2, -.15, -.6))
  for (let n = 0; n < 5; n++) { f.update(1 / 120, [], []); const p = line(f); for (let k = 1; k < p.length; k++) ways.push(p[k]!.clone().sub(p[k - 1]!).normalize()) }
  assert.ok(ways.length > 5)
  for (const w of ways) assert.ok(w.angleTo(ways[0]!) < .004, `${w.angleTo(ways[0]!)}`)
})

test('銃の弾は跡を残して消える', () => {
  for (const [weapon, lines] of [[0, 0], [1, 10], [2, 1]] as const) {
    const f = new Flying({ height: () => 0, boxes: new Boxes() }, new Object3D())
    f.add(shot(weapon), 1, new Vector3(.1, -.1, -.5))
    f.update(1 / 60, [], [])
    assert.equal(count(f), lines)
    for (let n = 0; n < 12; n++) f.update(1 / 60, [], [])
    assert.equal(count(f) > 0, lines > 0)
    for (let n = 0; n < 60; n++) f.update(1 / 60, [], [])
    assert.equal(count(f), 0)
  }
})

test('刺さった矢は、サーバーの矢が届くまで残り、少し重なってから替わる', () => {
  const fly = (loose: (f: Flying) => Loose[]) => {
    const f = new Flying({ height: () => 0, boxes: new Boxes() }, new Object3D()), arrows = () => f.group.children.length - 2
    f.add({ ...shot(0), pitch: -.5 }, 1, new Vector3())
    let left = 0
    for (let n = 0; n < 300; n++) { f.update(1 / 60, [], loose(f)); if (arrows()) left++ }
    assert.equal(arrows(), 0)
    return left / 60
  }
  const real = (f: Flying): Loose[] => { const p = f.group.children[2]?.position; return p && p.y < .001 ? [{ id: 1, item: 0, count: 1, fresh: true, stuck: { yaw: 0, pitch: -.5 }, x: p.x, y: p.y, z: p.z }] : [] }
  const alone = fly(() => []), met = fly(real)
  assert.ok(alone > 2 && alone - met > 1.5 && met > .3, `${alone} ${met}`)
})
