// 自動で付く柱の試験。どこに付くか、足の当たり、組んだ順によらないこと。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import info from '#assets/models.json' with { type: 'json' }
import { GRADES } from '#shared/piece.ts'
import { cell, yard } from './yard.ts'
import { seeded } from '../../shared/test/fake.ts'

type Yard = ReturnType<typeof yard>
const named = ({ frame }: Yard, kind: string) => [...frame.posts.all.values()].filter(p => p.name.includes(`_${kind}_`)).map(p => `${p.x},${p.y},${p.z} ${p.name.split('_').at(-1)}`).sort()

test('柱のモデルが全部の段階にある', () => {
  for (const { id } of GRADES) for (const kind of ['corner', 'leg', 'seam']) assert.ok(`building_post_${kind}_${id}` in info.models, `${kind} ${id}`)
})

test('壁が直角に2枚なら角の柱、まっすぐなら継ぎ目の芯、T字と十字も芯。高い方の段階になる', () => {
  const y = yard(), { frame, put } = y
  for (const i of [0, 3]) for (const j of [0, 3]) put('base', cell(i, 1, j))
  put('wall', cell(0, 2, 0)); assert.equal(frame.posts.all.size, 0, '1枚では付かない')
  put('wall', cell(0, 2, 0, 1), 2); assert.deepEqual(named(y, 'corner'), ['0,1,0 stone'])
  put('doorway', cell(3, 2, 0)); assert.deepEqual(named(y, 'seam'), ['1.5,1,0 twig'])
  put('wall', cell(3, 2, 0, 1)); assert.deepEqual([named(y, 'seam'), named(y, 'corner')], [['1.5,1,0 twig'], ['0,1,0 stone']])
  put('wall', cell(0, 8, 0)); put('wall', cell(0, 8, 0, 3)); assert.deepEqual(named(y, 'corner'), ['0,1,0 stone', '0,4,0 twig'], '上の階')
  frame.drop(frame.all.find(p => p.turn === 1 && p.i === 0)!.id); assert.deepEqual(named(y, 'corner'), ['0,4,0 twig'])
})

test('足: 平らな地面には付かず、浮けば土台の角と3mおき。当たって、撃てば土台に当たる。片付ければ消える', () => {
  const low = yard(() => 1); low.put('base', cell(0, 1, 0)); assert.deepEqual(named(low, 'leg'), [])
  const y = yard(() => 1), { place, frame, put } = y, box = () => [...new Set(place.boxes.near(0, 0, .1, 1, 2))]
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) assert.ok(put('base', cell(i * 3, 5, j * 3)))
  assert.deepEqual(named(y, 'leg').length, 16, '5×5枚なら、角4、縁8、中4')
  assert.deepEqual([box().length, box()[0]!.of!.id, box()[0]!.high[1]], [1, 1, 2.5])
  assert.equal(frame.struck({ x: -2, y: 1.5, z: 0 }, { x: 2, y: 1.5, z: 0 }, (2 - .13) / 4)?.piece.id, 1)
  frame.clear()
  assert.deepEqual([frame.posts.all.size, box().length], [0, 0])
})

test('でたらめな順に建てて壊しても、柱と当たりは同じ', () => {
  const random = seeded(3), y = yard(() => 1), { frame, put } = y
  for (let n = 0; n < 900; n++) {
    const i = Math.floor(random() * 5) * 3, j = Math.floor(random() * 5) * 3
    if (random() < .35 && frame.size) frame.drop(frame.all[Math.floor(random() * frame.size)]!.id)
    else if (random() < .5) put('base', cell(i, 3, j), Math.floor(random() * 4)); else put('wall', cell(i, 4, j, Math.floor(random() * 4)), Math.floor(random() * 4))
  }
  const other = yard(() => 1); for (const p of frame.all.reverse()) other.frame.add({ ...p })
  const all = ({ frame }: Yard) => [...frame.posts.all].map(([key, { name, box }]) => [key, name, box?.of?.id]).sort((a, b) => Number(a[0]) - Number(b[0]))
  assert.ok(all(y).length > 20); assert.deepEqual(all(y), all(other))
  for (const p of frame.all) frame.drop(p.id)
  assert.deepEqual([frame.posts.all.size, y.place.boxes.near(3, 3, 20, -9, 9).length], [0, 0])
})
