// 重い世界の試験。部品が上限の2万枚、炉が82、人が30人いて、家を撃ちながら歩いても、1回の計算が間に合う。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import island from '#content/island.json' with { type: 'json' }
import { make } from '#shared/items.ts'
import { readLand } from '#shared/land.ts'
import { linkPair } from '#shared/link.ts'
import { BUTTON, KIND, TICK, kindOf, packHello, packInputs, readState } from '#shared/protocol.ts'
import { placeOf } from '#shared/wild.ts'
import { World } from '#server/world.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'
import { town } from './town.ts'

const STEP = 40, SECONDS = 20, SLOW = 20      // 家どうしの間かく (マス)、測る長さ (秒)、段階1の基準 (ミリ秒)

test('2万枚の町で30人が歩いて撃っても、刻みは20ミリ秒以内。保存も1刻みに収まる', t => {
  const place = placeOf(readLand(gunzipSync(readFileSync(new URL('../../../assets/island.bin', import.meta.url))))), clock = new FakeClock(), world = new World(place, island.start.spawns[0] as [number, number], seeded(3)), { rows, homes, count } = town(place, STEP), random = seeded(7)
  world.load(rows)
  assert.ok(count > 19500 && world.pieces.length === count, `崩れずに建つ ${world.pieces.length}/${count}`)
  const bots = Array.from({ length: 30 }, () => {
    const [mine, theirs] = linkPair(clock), b = { seq: 0, seen: 0, yaw: random() * 6, mine }
    world.join(theirs)
    mine.onData = d => { if (kindOf(d) === KIND.state) b.seen = readState(d).tick }
    mine.send(packHello())
    return b
  })
  clock.advance(100)
  world.people.forEach((p, n) => { const { i, j } = homes[n]!, x = i / 2 + 3.75, z = j / 2 + 9; Object.assign(p, { x, z, y: place.height(x, z) }); p.hands.belt[2] = make('gun_semi_rifle'); p.bag.fill(null).forEach((_, k) => { p.bag[k] = make('rifle_ammo', 60) }) })
  const times: number[] = [], timed = (run: () => void) => { const from = performance.now(); run(); return performance.now() - from }
  for (let n = 0; n < TICK * SECONDS; n++) {
    bots.forEach((b, k) => { b.yaw += (random() - .5) * .3; b.mine.send(packInputs(++b.seq, [{ right: 0, ahead: 1, yaw: b.yaw, pitch: (random() - .5) * .5, buttons: k % 3 || n % 6 > 2 ? 0 : BUTTON.fire, slot: 3, seen: b.seen }])) })
    clock.advance(1000 / TICK)
    times.push(timed(() => world.step()))
  }
  assert.ok(world.pieces.length < count, '弾が家に当たっている')
  const save = timed(() => world.save()), late = times.sort((a, b) => a - b)[Math.floor(times.length * .99)]!
  t.diagnostic(`町の計算: 中央値 ${times[times.length >> 1]!.toFixed(2)}、遅いとき ${late.toFixed(2)}、保存 ${save.toFixed(1)} ミリ秒`)
  assert.ok(late < SLOW && save < 1000 / TICK, `${late} ${save}`)
})
