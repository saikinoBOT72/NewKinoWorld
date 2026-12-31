// ほかの人の体: 見える形と、弾が当たる形が、どの姿勢でも合っている。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Mesh, MeshBasicMaterial, Ray, SkinnedMesh, Triangle, Vector3 } from 'three'
import { newGait } from '#shared/gait.ts'
import { pose } from '#shared/pose.ts'
import { struck } from '#shared/shot.ts'
import { HATS, WEARS, seen } from '#shared/outfit.ts'
import { BAG, GRID, ITEMS, make } from '#shared/items.ts'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { Figure, gearOf } from '../src/body.ts'
import { loader } from '../src/models.ts'

const bytes = readFileSync(new URL('../../../assets/models/person.glb', import.meta.url))
const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '')
scene.traverse(o => { if (o instanceof SkinnedMesh) o.material = new MeshBasicMaterial() })

test('見えている体のどの点も、弾が当たる形から5cm以上はみ出さず、体から10cm離れた所には当たらない', () => {
  const still = { x: 0, y: 0, z: 0, yaw: .7, pitch: 0, crouch: false, ground: true, aim: false, weapon: -1, ...newGait() }
  for (const man of [still, { ...still, pace: 5.5, step: .25 }, { ...still, weapon: 2, aim: true, pitch: .6 }, { ...still, weapon: 0 }, { ...still, weapon: 2, low: 1, step: .3, pace: 1.6 }, { ...still, air: 1, way: 1 }]) {
    const f = new Figure(scene), p = new Vector3(), points: Vector3[] = []
    f.dress({ hat: 0, wear: 0 }); f.set(pose(man)); f.root.rotation.y = man.yaw; f.root.updateMatrixWorld(true)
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

test('着る物は、どれも着た形と、絵と落ちている時の形があり、絵の形は体に残らない', () => {
  const body = clone(scene), all = gearOf(body), worn = ITEMS.filter(i => i.wear)
  assert.deepEqual(all.map(g => g[0]), worn.map(i => i.id))
  assert.ok(worn.length >= 12 && all.every(([, m]) => (m.near.children[0] as Mesh).geometry.index!.count > 300))
  for (const { id, wear } of worn) assert.ok(body.getObjectByName(`${wear === 'head' ? 'Hat' : 'Wear'}_${id}`), `${id} の着た形が無い`)
  body.traverse(o => assert.ok(!o.name.startsWith('Item_')))
})

test('格好は、頭と服が1つずつ。16組とも部品がそろい、着替えると前の物は消え、ほかの人の服は替わらない', () => {
  const parts = (f: Figure) => { const all: string[] = []; f.root.traverse(o => { if (/^(Hat|Wear)_/.test(o.name)) all.push(o.name) }); return all.sort().join(' ') }, f = new Figure(scene), other = new Figure(scene)
  other.dress({ hat: 3, wear: 9 })
  HATS.forEach((h, hat) => WEARS.forEach((w, wear) => { f.dress({ hat, wear }); assert.equal(parts(f), `Hat_${h} Wear_${w}`) }))
  assert.equal(parts(other), 'Hat_Cap Wear_Sailor')
  const bag = Array(BAG).fill(null)
  assert.deepEqual(seen({ hat: 3, wear: 9 }, bag), { hat: 3, wear: 9 }, '何も着ていなければ、始めの格好')
  assert.deepEqual(seen({ hat: 3, wear: 9 }, bag.with(GRID + 1, make('wood'))), { hat: 3, wear: 16 + make('wood').item }, '着ているマスだけ上書き')
})
