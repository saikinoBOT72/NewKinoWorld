// 足もとの飾り: いつ見ても同じ、道と水と物の上に出ない、重くなるほど多くない。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import island from '#content/island.json' with { type: 'json' }
import { LANDS } from '#shared/bounds.ts'
import { readLand } from '#shared/land.ts'
import { placeOf } from '#shared/wild.ts'
import { planter } from '../src/adorn.ts'
import { soilAt } from '../src/soil.ts'

const CELL = 8, MOST = 420      // 升目 (m)、一度に見える円の中の上限
const land = readLand(gunzipSync(readFileSync(new URL('../../../assets/island.bin', import.meta.url)))), place = placeOf(land), plant = planter(land, place, place.things)

test('同じ場所の飾りは、いつも同じ。道と水と物に重ならず、多すぎない', t => {
  const cells = new Map<string, number>(), kinds = new Map<string, number>(), at = (i: number, j: number) => `${i} ${j}`
  for (const { x: x0, z: z0, size } of LANDS) for (let j = z0 / CELL; j < (z0 + size) / CELL; j++) for (let i = x0 / CELL; i < (x0 + size) / CELL; i++) {
    const bits = plant(i, j)
    if ((i + j) % 7 === 0) assert.deepEqual(plant(i, j), bits)
    cells.set(at(i, j), bits.length)
    for (const { model, x, y, z } of bits) {
      kinds.set(model, (kinds.get(model) ?? 0) + 1)
      assert.ok(y > 0 && soilAt(land, x, z).road > 2.5 && !place.boxes.near(x, z, .1, y, y + 1).length, `${model} ${x} ${z}`)
    }
  }
  let most = 0
  for (const { x: x0, z: z0, size } of LANDS) for (let j = z0 / CELL + 6; j < (z0 + size) / CELL - 6; j += 2) for (let i = x0 / CELL + 6; i < (x0 + size) / CELL - 6; i += 2) {
    let sum = 0
    for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) if (Math.hypot(a, b) <= 6) sum += cells.get(at(i + a, j + b))!
    most = Math.max(most, sum)
  }
  t.diagnostic(`飾り: いちばん多い所で${most}個。${[...kinds].map(([k, n]) => `${k.slice(7)} ${n}`).join('、')}`)
  assert.ok(most <= MOST, `${most}個`)
  assert.equal(kinds.size, new Set(island.adorn.groups.flatMap(g => Object.keys(g.models))).size + new Set(island.adorn.spots.map(([model]) => model)).size)
  assert.equal([...new Set(island.adorn.spots.map(([model]) => model as string))].reduce((n, m) => n + (kinds.get(m) ?? 0), 0), island.adorn.spots.length)
})
