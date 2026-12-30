// 遠くの家: つながった家ごとに分かれ、変わった家だけが替わる。塊には、外から見える面だけが、置いた場所に残る。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BoxGeometry, Sphere, Vector3 } from 'three'
import { lump, type Form } from '../src/lump.ts'
import { Village, type Member } from '../src/village.ts'

const one = (x: number, z = 0): Member => ({ ball: new Sphere(new Vector3(x, 1, z), 1) })
const sizes = (v: Village<Member>) => [...v.all].map(h => h.ones.length).sort()
const box = (w: number, h: number, d: number): Form => {
  const g = new BoxGeometry(w, h, d), { position, normal, uv } = g.attributes
  return { pos: new Float32Array(position!.array), normal: new Int8Array(Array.from({ length: position!.count * 4 }, (_, i) => i % 4 < 3 ? normal!.array[(i >> 2) * 3 + i % 4]! * 127 : 0)), uv: new Float32Array(uv!.array), index: g.index!.array }
}

test('つながった部品は1軒になり、離れた家は替わらない', () => {
  const v = new Village<Member>(), left = [one(1), one(2.5), one(4)], far = one(40), link = one(5.5), right = one(7)
  v.change([...left, right, far], [])
  assert.deepEqual(sizes(v), [1, 4])
  const kept = far.house
  v.change([link], [])
  assert.equal(link.house, right.house)
  assert.equal(far.house, kept)
  const old = v.change([], [left[2]!, link])
  assert.deepEqual([old.size, sizes(v)], [1, [1, 1, 2]])
  assert.equal(far.house, kept)
  v.change([], [...left.slice(0, 2), right, far])
  assert.equal(v.all.size, 0)
})

test('大きすぎる拠点は分ける', () => {
  const v = new Village<Member>()
  v.change(Array.from({ length: 100 }, (_, n) => one(n * 1.5)), [])
  assert.ok(v.all.size > 3 && v.all.size < 12, `${v.all.size}`)
  for (const h of v.all) assert.ok(h.box.max.x - h.box.min.x < 40)
})

test('箱の中の物は消え、外の面は残る', () => {
  const forms = [box(4, 4, 4), box(1, 1, 1)], alone = lump(forms, new Float32Array([0, 1, 0, 10, 2, 5])), both = lump(forms, new Float32Array([0, 1, 0, 10, 2, 5, 1, 1, 0, 10, 2, 5]))
  assert.equal(both.index.length, alone.index.length)
  assert.equal(alone.index.length / 3, 12)
  assert.equal(lump(forms, new Float32Array([0, 1, 0, 10, 2, 5, 1, 1, 0, 14, 2, 5])).index.length / 3, 24)
})

test('向きを変えると、点と面の向きが一緒に回る', () => {
  const { pos, normal, index } = lump([box(2, 1, 6)], new Float32Array([0, 0, 1, 100, 0, 0]))      // 90度
  let wide = 0
  for (const v of Array.from(index)) {
    const n = [0, 1, 2].map(k => normal[v * 4 + k]! / 127), p = [pos[v * 3]! - 100, pos[v * 3 + 1]!, pos[v * 3 + 2]!]
    wide = Math.max(wide, Math.abs(p[0]!))
    assert.ok(p.reduce((sum, c, k) => sum + c * n[k]!, 0) > .4)
  }
  assert.ok(Math.abs(wide - 3) < 1e-4)
})
