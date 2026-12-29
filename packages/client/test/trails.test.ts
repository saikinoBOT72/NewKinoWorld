// 弾の跡: 銃は撃ってすぐ線が出て、当たったあと消える。弓には出ない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Object3D, Vector3, type InstancedBufferGeometry, type Mesh } from 'three'
import { Boxes } from '#shared/boxes.ts'
import { Flying } from '../src/flying.ts'

const count = (f: Flying) => (f.group.children.find(c => (c as Mesh<InstancedBufferGeometry>).geometry?.getAttribute('a')) as Mesh<InstancedBufferGeometry>).geometry.instanceCount
const shot = (weapon: number) => ({ weapon, seed: 1, x: 0, y: 1.7, z: 0, yaw: 0, pitch: -.02, spread: 0, power: 1 })

test('銃の弾は跡を残して消える', () => {
  for (const [weapon, lines] of [[0, 0], [1, 10], [2, 1]] as const) {
    const f = new Flying({ height: () => 0, boxes: new Boxes() }, new Object3D())
    f.add(shot(weapon), 1, new Vector3(.1, -.1, -.5))
    f.update(1 / 60, [])
    assert.equal(count(f), lines)
    for (let n = 0; n < 12; n++) f.update(1 / 60, [])
    assert.equal(count(f) > 0, lines > 0)
    for (let n = 0; n < 60; n++) f.update(1 / 60, [])
    assert.equal(count(f), 0)
  }
})
