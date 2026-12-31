// ほかの人の体: 見える形と、弾が当たる形が、どの姿勢でも合っている。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { MeshBasicMaterial, Ray, SkinnedMesh, Triangle, Vector3 } from 'three'
import { newGait } from '#shared/gait.ts'
import { pose } from '#shared/pose.ts'
import { struck } from '#shared/shot.ts'
import { Figure, HATS } from '../src/body.ts'
import { loader } from '../src/models.ts'

const bytes = readFileSync(new URL('../../../assets/models/person.glb', import.meta.url))
const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '')
scene.traverse(o => { if (o instanceof SkinnedMesh) o.material = new MeshBasicMaterial() })

test('見えている体のどの点も、弾が当たる形から5cm以上はみ出さず、体から10cm離れた所には当たらない', () => {
  const still = { x: 0, y: 0, z: 0, yaw: .7, pitch: 0, crouch: false, ground: true, aim: false, weapon: -1, ...newGait() }
  for (const man of [still, { ...still, pace: 5.5, step: .25 }, { ...still, weapon: 2, aim: true, pitch: .6 }, { ...still, weapon: 0 }, { ...still, weapon: 2, low: 1, step: .3, pace: 1.6 }, { ...still, air: 1, way: 1 }]) {
    const f = new Figure(scene, 0), p = new Vector3(), points: Vector3[] = []
    f.set(pose(man)); f.root.rotation.y = man.yaw; f.root.updateMatrixWorld(true)
    f.root.traverse(o => { if (o instanceof SkinnedMesh) for (let i = 0; i < o.geometry.attributes.position!.count; i++) points.push(o.applyBoneTransform(i, p.fromBufferAttribute(o.geometry.attributes.position!, i)).clone().applyMatrix4(o.matrixWorld)) })
    assert.ok(points.length > 500)
    // 点のまわり5cmを、3つの向きの短い線で調べる
    const near = ({ x, y, z }: Vector3, r: number) => [[r, 0, 0], [0, r, 0], [0, 0, r]].some(([a, b, c]) => struck({ x: x - a!, y: y - b!, z: z - c! }, { x: x + a!, y: y + b!, z: z + c! }, man))
    const out = points.filter(q => !near(q, .05))
    assert.equal(out.length, 0, `はみ出し ${out.length}点 ${JSON.stringify(out[0])} ${JSON.stringify(man)}`)
    // 面から離れていて、上か横へ何にも当たらず抜けられる点 = 体の外
    const faces: Triangle[] = [], ray = new Ray(), hit = new Vector3(), WAYS = [new Vector3(0, 1, 0), new Vector3(1, 0, 0), new Vector3(-1, 0, 0)]
    let from = 0, empty = 0
    f.root.traverse(o => { if (o instanceof SkinnedMesh) { const { index, attributes } = o.geometry; for (let i = 0; i < index!.count; i += 3) faces.push(new Triangle(...[0, 1, 2].map(k => points[from + index!.getX(i + k)]!) as [Vector3, Vector3, Vector3])); from += attributes.position!.count } })
    for (let n = 0; n < 500; n++) {
      const q = new Vector3(Math.sin(n * 12.9) * .8, (Math.sin(n * 78.2) + 1) * .95, Math.sin(n * 37.7) * .8)
      if (faces.some(t => t.closestPointToPoint(q, hit).distanceTo(q) < .1) || !WAYS.some(w => { ray.set(q, w); return !faces.some(t => ray.intersectTriangle(t.a, t.b, t.c, false, hit)) })) continue
      empty++
      assert.ok(!struck(q, { x: q.x, y: q.y + .001, z: q.z }, man), `何も無い所に当たる ${JSON.stringify([q, man])}`)
    }
    assert.ok(empty > 200)
  }
})

test('帽子は1人に1つ', () => {
  for (let id = 0; id < 9; id++) { const f = new Figure(scene, id); assert.equal(HATS.filter(h => f.root.getObjectByName(h)).join(), HATS[id % 4]) }
})
