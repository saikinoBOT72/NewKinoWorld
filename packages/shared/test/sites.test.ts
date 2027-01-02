// 手で置いた物: 店は歩いて通り抜けられ、壁は弾を止め、どの箱もどこかに立って開けられる。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import body from '#content/body.json' with { type: 'json' }
import { gunzipSync } from 'node:zlib'
import { readLand } from '#shared/land.ts'
import { castAt } from '#shared/fish.ts'
import { ripeOf } from '#shared/gather.ts'
import { eyeOf } from '#shared/loose.ts'
import { move, newBody } from '#shared/move.ts'
import { BUTTON, TICK, type Me } from '#shared/protocol.ts'
import { wall } from '#shared/shot.ts'
import { faced } from '#shared/store.ts'
import { draw, wants, waterBy } from '#shared/salt.ts'
import { make } from '#shared/items.ts'
import { PONDS, type Pond } from '#shared/water.ts'
import { placeOf } from '#shared/wild.ts'

const place = placeOf(readLand(gunzipSync(readFileSync(new URL('../../../assets/island.bin', import.meta.url)))))
const store = place.things.find(t => t.model === 'building_store')!
// 店の中の位置 (右、奥。正面の入口から見て) を、島の位置に
const at = (right: number, back: number) => { const c = [1, 0, -1, 0][store.turn]!, s = [0, 1, 0, -1][store.turn]!; return { x: store.x + right * c - back * s, z: store.z - right * s - back * c } }

test('食料品店: 塀の門を通って正面から入り、奥の部屋を通って裏へ、塀の切れ目から外へ抜けられる。床は地面より上', () => {
  const start = at(-3.45, -16), b = newBody(start.x, start.z, place)
  for (const [right, back] of [[-3.45, -6], [-3.45, -2], [-2.4, 1.3], [2.5, 1.3], [2.5, 2.45], [-2.55, 2.45], [-2.55, 11]] as const) {
    const to = at(right, back)
    for (let n = 0; n < TICK * 5 && Math.hypot(to.x - b.x, to.z - b.z) > .15; n++) move(b, { right: 0, ahead: 1, yaw: Math.atan2(b.x - to.x, b.z - to.z), pitch: 0, buttons: 0 }, place)
    assert.ok(Math.hypot(to.x - b.x, to.z - b.z) <= .15, `${right}, ${back} で止まる`)
    if (Math.abs(back) < 3) assert.ok(b.y > place.height(b.x, b.z) + .1)
  }
  const y = store.y + 1.4, a = at(0, 0), side = at(8, 0)
  assert.ok(wall({ ...a, y }, { ...side, y }, place) < 1)
})

test('どの箱も、そばに立って見れば開けられる', () => {
  for (const s of place.stores) {
    const { low, high } = s.outer, wide = Math.max(high[0] - low[0], high[2] - low[2]) / 2, away = wide > 1 ? wide + .8 : 1.3      // 車は、外側に立つ
    const ok = Array.from({ length: 16 }, (_, n) => n * Math.PI / 8).some(yaw => {
      const b = newBody(s.x, s.z, place)
      Object.assign(b, { x: s.x + Math.sin(yaw) * away, z: s.z + Math.cos(yaw) * away })
      b.y = Math.max(place.height(b.x, b.z), place.boxes.floor(b.x, b.z, .4, Math.max(place.height(b.x, b.z) + .7, s.y + .1)))      // 寝泊まり車の床は62cm、農家は2階もある
      if (place.boxes.near(b.x, b.z, .4, b.y + .3, b.y + body.stand.height).length) return false
      const eye = eyeOf(b), down = Math.atan2(eye.y - s.y - .5, away)
      return faced(eye, { yaw, pitch: -down }, place.stores, place) === s
    })
    assert.ok(ok, `${s.model} ${s.x} ${s.z}`)
  }
})

test('目覚める浜: 砂から桟橋へ歩いて上がり、先まで行け、海へ糸を投げられる', () => {
  const tip = place.things.find(t => t.model === 'building_jetty_tip')!, b = newBody(tip.x - 18, tip.z, place), east = { yaw: -Math.PI / 2, pitch: 0 }
  for (let n = 0; n < TICK * 10 && b.x < tip.x + 1; n++) move(b, { right: 0, ahead: 1, ...east, buttons: 0 }, place)
  assert.ok(b.x >= tip.x + 1 && Math.abs(b.y - tip.y - 1.25) < .01, `${b.x} ${b.y}`)
  assert.ok(castAt({ ...b, crouch: false }, east, place))
})

test('廃トラックは、後ろに立って荷を見れば開けられる', () => {
  const s = place.stores.find(s => s.model === 'prop_wrecked_truck')!, b = newBody(s.x, s.outer.low[2] - .8, place)
  assert.equal(faced(eyeOf(b), { yaw: Math.PI, pitch: -.1 }, place.stores, place), s)
})

test('野営跡: テントと寝泊まり車へ、たき火の側から歩いて入り、中の物を開けられる', () => {
  for (const [model, loot, way] of [['building_tent_cloth', 'building_tent_crate', [[.1, 3.2], [.1, 1], [.1, -.4]]], ['prop_wrecked_camper_shell', 'prop_wrecked_camper_kitchen', [[2.4, -.1], [.8, -.1], [-.4, -.1]]]] as const) {
    const t = place.things.find(t => t.model === model)!, s = place.stores.find(s => s.model === loot)!, [first, ...rest] = way.map(([x, z]) => ({ x: t.x + z, z: t.z - x })), b = newBody(first!.x, first!.z, place)
    for (const to of rest) {
      for (let n = 0; n < TICK * 4 && Math.hypot(to.x - b.x, to.z - b.z) > .15; n++) move(b, { right: 0, ahead: 1, yaw: Math.atan2(b.x - to.x, b.z - to.z), pitch: 0, buttons: 0 }, place)
      assert.ok(Math.hypot(to.x - b.x, to.z - b.z) <= .15, `${model} ${to.x - t.x}, ${to.z - t.z} で止まる`)
    }
    const eye = eyeOf(b), { low, high } = s.outer, x = (low[0] + high[0]) / 2, z = (low[2] + high[2]) / 2
    assert.equal(faced(eye, { yaw: Math.atan2(b.x - x, b.z - z), pitch: -Math.atan2(eye.y - high[1] + .2, Math.hypot(b.x - x, b.z - z)) }, place.stores, place), s, loot)
  }
})

// 建物の中を、真ん中から見た [右、手前] の点をたどって歩く。seen = そこから、その箱を見て開けられる
function visit(model: string) {
  const t = place.things.find(t => t.model === model)!, c = [1, 0, -1, 0][t.turn]!, s = [0, 1, 0, -1][t.turn]!
  const go = (way: number[][]) => {
    const [first, ...rest] = way.map(([x, z]) => ({ x: t.x + x! * c + z! * s, z: t.z - x! * s + z! * c })), b = newBody(first!.x, first!.z, place)
    rest.forEach((to, k) => {
      for (let n = 0; n < TICK * 9 && Math.hypot(to.x - b.x, to.z - b.z) > .15; n++) move(b, { right: 0, ahead: 1, yaw: Math.atan2(b.x - to.x, b.z - to.z), pitch: 0, buttons: 0 }, place)
      assert.ok(Math.hypot(to.x - b.x, to.z - b.z) <= .15, `${model} ${way[k + 1]} で止まる`)
    })
    return b
  }
  const seen = (b: ReturnType<typeof newBody>, model: string) => {
    const eye = eyeOf(b), s = place.stores.filter(s => s.model === model).sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0]!, { low, high } = s.outer, x = (low[0] + high[0]) / 2, z = (low[2] + high[2]) / 2
    assert.equal(faced(eye, { yaw: Math.atan2(b.x - x, b.z - z), pitch: Math.atan2(Math.min(0, high[1] - .1 - eye.y), Math.hypot(b.x - x, b.z - z)) }, place.stores, place), s, model)
  }
  return { t, go, seen }
}

test('給油所: 売店へ歩いて入って工具箱を、外では燃料タンクを開けられる。落ちた屋根は坂になり、上まで登れる', () => {
  const { t, go, seen } = visit('building_fuel_stop')
  go([[-4.1, 1.5], [-4.1, -1.8], [-.1, -1.8], [-.1, -2.6]])
  seen(go([[-4.1, 1.5], [-4.1, -1.8], [-3.2, -2.1]]), 'prop_loot_crate_toolbox')
  seen(go([[-7.5, 5], [-7.5, 2.6]]), 'prop_fuel_tank')
  const top = go([[6.5, 2.2], [0, 2.2]])
  assert.ok(Math.abs(top.y - t.y - 4.02) < .01, `屋根の上 ${top.y - t.y}`)
})

test('民家: 町の民家は全部の部屋と車庫へ、農家は階段で2階へ歩いて行けて、漁る家具を開けられる', () => {
  const town = visit('building_town_house_shell'), farm = visit('building_farmhouse_shell'), hall = [[-1.55, 5], [-1.55, 1], [-1.7, 0], [-1.7, -1.5]]
  town.seen(town.go([...hall, [-1.95, -1.95]]), 'building_town_house_kitchen')
  town.seen(town.go([[-1.55, 5], [-1.55, 0], [0, 0], [0, -1.7], [1.45, -1.8]]), 'building_town_house_dresser')
  town.seen(town.go([[2.3, 5], [2.3, .6]]), 'building_town_house_bench')
  farm.seen(farm.go([[0, 5.5], [0, 2.6], [0, .8], [-1.5, 0]]), 'building_farmhouse_kitchen')
  const up = [[0, 5.5], [0, 2.6], [0, .8], [1, -.4], [1.5, -1.6], [2.6, -1.68], [2.6, -2.7], [-1.1, -2.7], [-1.1, -1], [-1.5, .2]], b = farm.go(up)
  assert.ok(Math.abs(b.y - farm.t.y - 3.15) < .02, `2階 ${b.y - farm.t.y}`)
  farm.seen(b, 'building_farmhouse_seeds')
  farm.seen(farm.go([...up, [-2.3, .2]]), 'building_farmhouse_dresser')
})

test('宿: 1階の3部屋と、外階段から2階の3部屋へ歩いて入り、漁る物7つを開けられる。プールはくずれた縁から入れる', () => {
  const { t, go, seen } = visit('building_motel_shell'), up = [[3.4, 3.2], [3.4, -3.95], [2.23, -3.95], [2.23, .5]]
  seen(go([[-6.65, 5], [-6.65, -.9], [-5.8, -1]]), 'building_motel_desk')
  seen(go([[-3.65, 4], [-3.65, -.9], [-3.3, -1.35]]), 'building_motel_closet')
  seen(go([[-.65, 4], [-.65, -.9], [.3, -1]]), 'building_motel_desk')
  seen(go([[2.2, 4], [2.2, 1]]), 'building_motel_vending')
  const b = go([...up, [-.65, .5], [-.65, -.7], [-.1, -.75]])
  assert.ok(Math.abs(b.y - t.y - 2.62) < .02, `2階 ${b.y - t.y}`)
  seen(b, 'building_motel_trunk')
  const next = [...up, [-3.65, .5], [-3.65, -1.14]]
  seen(go([...next, [-2.7, -1]]), 'building_motel_desk')
  seen(go([...next, [-5.3, -1.14], [-6.35, -1.3]]), 'building_motel_closet')
  go([[3.4, 3.2], [3.4, -.2], [5, -.2], [5.85, 1]])
})

test('納屋: 前の扉から奥の穴へ通り抜け、机と堆肥を開け、はしごで2階へ登って種の箱を開けられる。床の穴から下の干し草へ降り、そこから出られる', () => {
  const { t, go, seen } = visit('building_barn_silo_shell'), m = -1.5
  go([[m, 6], [m, 0], [m, -5.5]])
  seen(go([[m, 6], [m, 2.8], [.3, 2.7]]), 'building_barn_silo_bench')
  seen(go([[m, 6], [m, .8], [-2.9, .8]]), 'building_barn_silo_compost')
  const up = [[m, 6], [m, 1.2], [.56, 1.2], [.56, -.7]], b = go(up)
  assert.ok(Math.abs(b.y - t.y - 3.05) < .03, `2階 ${b.y - t.y}`)
  seen(go([...up, [.2, -1.5], [0, -2.3]]), 'building_barn_silo_seeds')
  const low = go([...up, [-2, -1.05], [-3.95, -1.05]])
  for (let n = 0; n < TICK * 4; n++) move(low, { right: 0, ahead: +(n > TICK * 2), yaw: Math.PI, pitch: 0, buttons: n > TICK * 2 && n % 20 === 0 ? BUTTON.jump : 0 }, place)
  assert.ok(low.y - t.y < 1 && low.z - t.z > -2.5, `通路 ${low.y - t.y} ${low.z - t.z}`)
})

test('荒れた畑: 実った株は通り抜けられて摘め、トラクターを開けられる', () => {
  const ripe = place.nodes.filter(n => n.kind.stages?.[0]!.startsWith('nature_crops'))
  assert.equal(ripe.length, 15)
  for (const n of ripe) {
    const t = n.stages[0]!, b = newBody(t.x, t.z + 1, place)
    for (let k = 0; k < TICK; k++) move(b, { right: 0, ahead: 1, yaw: 0, pitch: 0, buttons: 0 }, place)
    assert.ok(b.z < t.z && n.stages[1]!.off && ripeOf(n))
  }
  assert.ok(place.stores.some(s => s.model === 'prop_tractor'))
})

test('墜落した飛行機: 外れた扉から操縦席へ、胴の割れ目から後ろの胴へ歩いて入り、漁る物4つを開けられる。赤い尾は道から見える', () => {
  const { t, go, seen } = visit('building_plane_wreck_shell'), n = 'building_plane_wreck_', inn = [[-3.6, 5.6], [-2.9, 3.83], [0, 3.83]]
  seen(go([...inn, [0, 4.75]]), n + 'panel')
  const b = go([...inn, [0, .2], [.5, -.9], [1.05, -2.1], [1.15, -2.6]])
  assert.ok(Math.abs(b.y - t.y - .5) < .02, `床 ${b.y - t.y}`)
  seen(b, n + 'cargo')
  go([...inn, [0, .2], [0, -.9], [-1.35, -1.1]])
  seen(go([[-4, 3], [-4, 1.4]]), n + 'suitcase')
  seen(go([[-7.6, 6], [-7.3, 3.4]]), n + 'engine')
  const tip = { x: t.x + 7.6, y: t.y + 6.8, z: t.z - .6 }
  assert.ok([[740, -345], [765, -342], [790, -339]].some(([x, z]) => wall({ x: x!, y: place.height(x!, z!) + 1.6, z: z! }, tip, place) >= 1), '尾が見えない')
})

test('壊れた食堂: 道から正面の入口へ入り、カウンターのわきを通って台所へ、裏の勝手口から抜けられる。漁る物3つを開けられる', () => {
  const { t, go, seen } = visit('building_diner_shell'), n = 'building_diner_', inn = [[0, 9], [0, 2.6], [0, .5]]
  const b = go([...inn, [-2, .35]])
  assert.ok(Math.abs(b.y - t.y - .3) < .02, `床 ${b.y - t.y}`)
  seen(b, n + 'case')
  seen(go([...inn, [1, .35]]), n + 'register')
  const back = [...inn, [4.5, .4], [4.5, -2.3], [2.5, -2.3]]
  seen(go([...back, [1.5, -2.2]]), n + 'pantry')
  go([...back, [2.5, -5]])
})

test('送電鉄塔: 東から、折れた塔、立った塔3基、倒れた塔と、60mおきに並ぶ (霧の中でも次が見える)。折れた塔の下の木箱を開けられ、立った塔の脚は止まり、倒れた塔は骨のすき間から中へ入れる', () => {
  const n = 'building_power_pylon_', camp = visit(n + 'broken'), up = visit(n + 'whole'), down = visit(n + 'fallen')
  assert.deepEqual(place.things.filter(t => /pylon_(whole|broken|fallen)/.test(t.model)).map(t => t.x).sort((a, b) => b - a), [500, 440, 380, 320, 260])
  camp.seen(camp.go([[.6, 6], [.6, 3.4], [1.3, 2.9]]), n + 'chest')
  assert.throws(() => up.go([[2.5, 6], [2.5, 0]]))
  const b = down.go([[5, 10.5], [-.2, 10.5]])
  assert.ok(Math.abs(b.y - down.t.y) < .5, `骨の中 ${b.y - down.t.y}`)
})

test('見張りやぐら: 後ろからくぐって入り、はしごで台へ登って弾薬箱を開け、はしごで降りて出られる', () => {
  const { t, go, seen } = visit('building_watchtower_stand'), up = [[0, -4], [0, -.9], [0, .3]], b = go(up)
  assert.ok(b.ground && Math.abs(b.y - t.y - 5.1) < .02, `台 ${b.y - t.y}`)
  seen(go([...up, [-.5, .2]]), 'building_watchtower_crate')
  const down = go([...up, [0, -.86]])
  let fast = 0
  for (let n = 0, last = down.y; n < TICK * 4; n++, last = down.y) { move(down, { right: 0, ahead: 1, yaw: down.yaw, pitch: 0, buttons: 0 }, place); fast = Math.max(fast, last - down.y) }
  assert.ok(down.ground && Math.abs(down.y - place.height(down.x, down.z)) < .06 && fast < .2, `下 ${down.y - t.y} 速さ ${fast}`)
})

test('給水塔: 正面のはしごで12mの床へ登り、タンクのまわりを1周して木箱を開け、かごの中をはしごで降りられる。下の風呂おけで真水をくむ', () => {
  const { t, go, seen } = visit('building_water_tower_stand'), up = [[0, 7], [0, 3.3]], b = go(up)
  assert.ok(b.ground && Math.abs(b.y - t.y - 12) < .02, `床 ${b.y - t.y}`)
  seen(go([...up, [-3.3, 3.3], [-3.3, -3.3], [3.3, -3.3], [3.3, 2.6], [1.5, 2.9]]), 'building_water_tower_chest')
  const out = Math.atan2(b.x - t.x, b.z - t.z) + Math.PI
  let fast = 0
  for (let n = 0, last = b.y; n < TICK * 9; n++, last = b.y) { move(b, { right: 0, ahead: 1, yaw: out, pitch: 0, buttons: 0 }, place); fast = Math.max(fast, last - b.y) }
  assert.ok(b.ground && Math.abs(b.y - place.height(b.x, b.z)) < .15 && fast < .2, `下 ${b.y - t.y} 速さ ${fast}`)
  const near = go([[1, 7], [1, 2.9]]), tub = place.wells.find(w => w.model === 'building_water_tower_tub')!
  assert.equal(waterBy(eyeOf(near), { yaw: Math.atan2(near.x - tub.x, near.z - tub.z), pitch: -.8 }, place), 'tub')
})

test('水場: 池は、岸から歩いて入って出られ、中は1mほど。池と井戸からは真水を、海からは海水をくむ', () => {
  const [{ at: [x, z], level }] = PONDS as [Pond], b = newBody(x! - 20, z! + 2, place), east = { yaw: -Math.PI / 2, pitch: 0 }
  let low = Infinity
  for (let n = 0; n < TICK * 20 && b.x < x! + 20; n++) { move(b, { right: 0, ahead: 1, ...east, buttons: 0 }, place); low = Math.min(low, b.y) }
  assert.ok(b.x >= x! + 20 && low < level - .8 && low > level - 1.15, `${b.x} ${low}`)
  const by = (x: number, z: number, yaw: number, pitch: number) => waterBy(eyeOf(newBody(x, z, place)), { yaw, pitch }, place)
  assert.equal(by(x! - 11.5, z! + 2, -Math.PI / 2, -.8), 'pond')
  assert.equal(by(x! - 20, z! + 2, -Math.PI / 2, -.8), null)
  const [well] = place.wells
  for (const k of [0, 1, 2, 3]) { const yaw = k * Math.PI / 2; assert.equal(by(well!.x + Math.sin(yaw) * 1.5, well!.z + Math.cos(yaw) * 1.5, yaw, -.5), 'well') }
  const spot = Array.from({ length: 60 }, (_, n) => 775 + n).find(x => place.height(x, -775) < -.3)!
  assert.equal(by(spot, -775, 0, -1.2), 'sea')
  const flask = make('water_canteen'), me = { water: 50, hands: { slot: 1, belt: [flask] } } as unknown as Me
  flask.load = 40
  draw('well', me)
  assert.deepEqual([flask.load, me.water], [100, 50], '水筒をいっぱいにする')
  draw('pond', me)
  assert.deepEqual([flask.load, me.water], [100, 75], '水筒がいっぱいなら、じかに飲む')
  Object.assign(flask, { load: 0 }); draw('sea', me)
  assert.deepEqual([flask.item, me.water, wants('sea', me), wants('pond', me)], [make('water_salt').item, 75, false, true])
})

test('安全地帯への道: 北の平地の道から枝道へ入り、道の上だけを歩いて、安全地帯 北の真ん中まで止まらずに着く', () => {
  const b = newBody(146, -589, place), land = readLand(gunzipSync(readFileSync(new URL('../../../assets/island.bin', import.meta.url))))
  for (const [x, z] of [[116, -589.6], [101, -589.5], [97.7, -578], [95, -566], [87.6, -544.5], [79.6, -534.4], [71.3, -527], [62.8, -519.3], [56, -512], [48, -498], [40, -481]] as const) {
    for (let n = 0; n < TICK * 15 && Math.hypot(x - b.x, z - b.z) > .5; n++) {
      move(b, { right: 0, ahead: 1, yaw: Math.atan2(b.x - x, b.z - z), pitch: 0, buttons: 0 }, place)
      const k = Math.round((b.z + land.half) / land.step) * land.points + Math.round((b.x + land.half) / land.step)
      assert.equal(land.kind[k], 3, `道の外: ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`)
    }
    assert.ok(Math.hypot(x - b.x, z - b.z) <= .5, `${x}, ${z} で止まる`)
  }
})

test('港: 道から岸壁へ歩いて入り、ふちのどこへ進んでも、海へ落ちずに止まる。石の堤からは海へ下りて、また上がれる。灯台のがけまで道で行ける', () => {
  const walk = (b: ReturnType<typeof newBody>, [x, z]: readonly [number, number], run = 0) => { for (let n = 0; n < TICK * 40 && Math.hypot(x - b.x, z - b.z) > .5; n++) move(b, { right: 0, ahead: 1, yaw: Math.atan2(b.x - x, b.z - z), pitch: 0, buttons: run }, place); return Math.hypot(x - b.x, z - b.z) <= .5 }
  const b = newBody(112, 540, place)
  for (const p of [[170, 568], [240, 580], [235, 600], [235, 642], [306, 642], [306, 704]] as const) assert.ok(walk(b, p), `${p} で止まる: ${b.x}, ${b.z}`)
  assert.ok(Math.abs(b.y - 2.4) < .15, `桟橋の先 ${b.y}`)
  for (const [x, z, yaw] of [[192, 638, Math.PI], [250, 638, Math.PI], [270, 638, Math.PI], [306, 690, Math.PI / 2], [306, 690, -Math.PI / 2], [306, 700, Math.PI], [306, 700, Math.PI * .75], [300, 700, -Math.PI * .75]] as const) for (const buttons of [0, BUTTON.run | BUTTON.jump]) {
    const b = newBody(x, z, place)
    for (let n = 0; n < TICK * 6; n++) move(b, { right: 0, ahead: 1, yaw, pitch: 0, buttons }, place)
    assert.ok(b.y > 2.3 && Math.hypot(b.x - x, b.z - z) > 4, `ふち ${b.x}, ${b.y}, ${b.z}`)
  }
  const m = newBody(169, 690, place), top = m.y
  for (let n = 0; n < TICK * 5; n++) move(m, { right: 0, ahead: 1, yaw: -Math.PI / 2, pitch: 0, buttons: 0 }, place)
  assert.ok(m.y < -.8, `堤の下 ${m.y}`)
  for (let n = 0; n < TICK * 6; n++) move(m, { right: 0, ahead: 1, yaw: Math.PI / 2, pitch: 0, buttons: 0 }, place)
  assert.ok(m.y > top - 1, `堤へ戻る ${m.y}`)
  const c = newBody(240, 580, place)
  for (const p of [[290, 573], [340, 572], [390, 596], [430, 628], [458, 665], [480, 700], [512, 732]] as const) assert.ok(walk(c, p, BUTTON.run), `${p} で止まる: ${c.x}, ${c.z}`)
  assert.ok(c.y > 13, `がけの上 ${c.y}`)
})

test('貨物船: 岸壁から渡し板で甲板へ乗り、階段で船倉へ、外階段で船員の部屋と操舵室へ歩いて行ける。漁る物5つを開けられ、ふちから海へは落ちない', () => {
  const { t, go, seen } = visit('building_cargo_ship_hull'), deck = [[-6.8, -9], [-6.8, -3.8]], up = [...deck, [-6.8, 4.5], [-11.9, 4.5]], floor = (b: ReturnType<typeof newBody>, y: number) => assert.ok(b.ground && Math.abs(b.y - t.y - y) < .05, `床 ${b.y - t.y} (${y})`)
  floor(go(deck), 6)
  const hold = [...deck, [3.9, -4.2], [6, -2], [10.6, -1.6], [10.6, 0], [5.2, 0]], low = go(hold)
  floor(low, 3)
  seen(go([...hold, [3, -2.4]]), 'building_cargo_ship_crate')
  seen(go([...hold, [-3.6, -2.7], [-5.9, -2.7], [-5.9, -.4]]), 'building_cargo_ship_chest')
  seen(go([...deck, [-6.8, 0], [-11.8, -.6], [-14, -.6], [-14.6, 2.1]]), 'building_cargo_ship_galley')
  const crew = go(up)
  floor(crew, 8.6)
  seen(go([...up, [-14.3, 4.3], [-14.3, 1]]), 'building_cargo_ship_locker')
  const top = [...up, [-16.6, 4.3], [-16.6, -4.5], [-14, -4.5], [-9, -4.5], [-9, -3.3], [-12, -3.2], [-12, -.4]]
  seen(go([...top, [-12.3, .2]]), 'building_cargo_ship_desk')
  floor(go([...deck, [3.9, -4.2], [6, -2], [10.6, -1.7], [13.6, -1.7], [14.4, 1.8]]), 7.5)
  for (const way of [deck.slice(0, 1), [[-6.8, -9], [-6.8, -6.5]], deck, hold.slice(0, 5), up, top]) for (let k = 0; k < 16; k++) {      // 走って跳び続けても
    const b = go(way)
    for (let n = 0; n < TICK * 8; n++) { move(b, { right: 0, ahead: 1, yaw: k * Math.PI / 8 + Math.floor(n / 90) * .7, pitch: 0, buttons: BUTTON.run | BUTTON.jump }, place); assert.ok(b.y > -1.2, `海へ落ちる ${k}: ${b.x - t.x}, ${b.y}, ${b.z - t.z}`) }
  }
})

test('港のクレーン2基: 階段で通路へ登り、機械室と運転室へ入れ、はしごで24mの見張り台へ出られる。青緑は腕の先まで歩ける。腕から深い海へは落ちない', () => {
  const climb = [[7.55, 4.6], [7.55, -3.1], [8.75, -3.1], [8.75, 3.1], [7.55, 3.1], [7.55, -3.1], [8.75, -3.1], [8.75, 3.1], [4.6, 3.1]], floor = (b: ReturnType<typeof newBody>, y: number, t: { y: number }) => assert.ok(b.ground && Math.abs(b.y - t.y - y) < .06, `床 ${b.y - t.y} (${y})`)
  const room = [...climb, [2.9, 3.1], [2.9, -9.55], [0, -9.55]], cab = [...climb, [2.9, 3.1], [2.9, 7.4], [4.2, 7.4]], top = [...climb, [4.1, 3.9], [4.1, 5.9], [1, 6.1]]
  for (const [model, loot, way] of [['building_dock_crane_work', 'building_dock_crane_chest', room], ['building_dock_crane_worn', 'building_dock_crane_locker', cab]] as const) {
    const { t, go, seen } = visit(model)
    seen(go(way), loot)
    floor(go(room), 14.6, t)
    floor(go(cab), 13.55, t)
    floor(go(top), 24, t)
    const end = [...climb, [2.9, 3.1], ...model.endsWith('work') ? [[2.9, 24.6], [-1.5, 24.6]] : [[2.9, 11.5]]]
    floor(go(end), 13.5, t)
    for (const way of [end, cab, top]) for (let k = 0; k < 16; k++) {      // 走って跳び続けても、海に沈まない
      const b = go(way)
      for (let n = 0; n < TICK * 8; n++) { move(b, { right: 0, ahead: 1, yaw: k * Math.PI / 8 + Math.floor(n / 90) * .7, pitch: 0, buttons: BUTTON.run | BUTTON.jump }, place); assert.ok(b.y > -1.2, `海へ落ちる ${k}: ${b.x - t.x}, ${b.y}, ${b.z - t.z}`) }
    }
  }
})

test('コンテナの山: 道2本と横道を歩け、両はしの開いたコンテナを通り抜けられる。傾いたコンテナの中を登って屋根へ出て、板の橋で西の屋根へ渡れる。漁る物3つを開けられる', () => {
  const { t, go, seen } = visit('building_container_yard_stack'), n = 'building_container_yard_', floor = (b: ReturnType<typeof newBody>, y: number) => assert.ok(b.ground && Math.abs(b.y - t.y - y) < .06, `床 ${b.y - t.y} (${y})`)
  const side = [[.35, 12], [.35, 5], [.35, -2.3]], up = [[4, 11.5], [4, 9.2], [4, 2.4]]
  go([[-18, -2.3], [0, -2.3], [15.5, -2.3]])
  go([[-16, 5.2], [.35, 5.2]])
  go([...side, [-1.5, -2.3], [-1.5, -11.5]])
  seen(go([[16.5, -5.7], [12, -5.7]]), n + 'crate')
  seen(go([[.35, 12], [.35, 2.6], [-3.6, 2.6], [-4.4, 2.1]]), n + 'shelf')
  floor(go(up), 2.42)
  const b = go([...up, [6.6, 2.3], [9.4, 2.1]])
  floor(b, 2.59)
  seen(b, n + 'chest')
  floor(go([...up, [4, -.3], [-5, -.3], [-13, -.3]]), 2.42)
})

test('港の倉庫2棟と事務所: 坂から入って大棚の間を抜け、引き戸から中2階へ登り、裏の破れから外へ出られる。事務所は1階を通り抜け、外の階段で2階と屋上へ行ける。漁る物5つを開けられる', () => {
  const at = (b: ReturnType<typeof newBody>, t: { y: number }, y: number) => assert.ok(b.ground && Math.abs(b.y - t.y - y) < .06, `床 ${b.y - t.y} (${y})`)
  const teal = visit('building_warehouse_teal'), red = visit('building_warehouse_red'), house = visit('building_harbor_office_house'), w = 'building_warehouse_', o = 'building_harbor_office_'
  const ramp = [[8, 4.49], [3.4, 4.49], [3.2, 3.4]], maze = [...ramp, [-4.8, 3.4], [-4.8, -4.85], [-2.4, -4.85], [-2.4, 1.75], [0, 1.75], [0, -4.85], [2.4, -4.85], [2.4, 1.75], [4.8, 1.75]]
  const rack = teal.go([...maze, [4.8, -4.3]])
  at(rack, teal.t, .9)
  teal.seen(rack, w + 'rack')
  teal.go([...maze, [4.8, 3.4]])
  const door = [[0, 7], [0, -2.6]]
  red.go([...door, [3, -2.6], [4.25, -3.3], [4.25, -7]])
  red.go([[0, 7], [0, 0], [-2, -.3], [-3.3, -.8], [-3.3, -2.6]])
  red.seen(red.go([[0, 7], [0, -.5], [2.2, -.5]]), w + 'crate')
  const loft = red.go([...door, [2.2, -2.6], [2.2, -4.1], [-3.25, -4.1], [-3.25, -3.3], [-5, -3.3]])
  at(loft, red.t, 2.75)
  red.seen(loft, w + 'locker')
  const hall = [[-.6, 5.5], [-.6, .8], [-.3, -1.8]]
  house.seen(house.go([...hall, [.6, -1.8], [2.4, -1.7]]), o + 'files')
  house.go([...hall, [3.3, -1.9], [4, -2.2], [4, -5]])
  const up = [[5.74, 5], [5.74, -2.3], [4.9, -2.3], [3.2, -2.25]], room = house.go([...up, [.8, -2.25], [-.2, -1.9], [-1.2, -1.2], [-1.8, -.3]])
  at(room, house.t, 3.6)
  house.seen(room, o + 'desk')
  at(house.go([...up, [3.2, 1]]), house.t, 3.6)
})

test('小さい船着き場と引き船: 浜から渡りを歩いて台の先へ行け、海へ糸を投げられる。渡し板で引き船へ乗り、機関の部屋へ入り、階段で上の甲板と操縦室へ行ける。漁る物3つを開けられる', () => {
  const at = (b: ReturnType<typeof newBody>, t: { y: number }, y: number) => assert.ok(b.ground && Math.abs(b.y - t.y - y) < .06, `床 ${b.y - t.y} (${y})`)
  const pier = visit('building_harbor_pier'), tug = visit('building_harbor_tug'), n = 'building_harbor_'
  const walk = [[-2.2, -16], [-2.2, -12], [-2.2, 0], [-1.8, 5.4]], tip = pier.go([...walk, [-1.5, 12.2], [1, 12.3]])
  at(tip, pier.t, 3.6)
  assert.ok(castAt({ ...tip, crouch: false }, { yaw: Math.PI, pitch: 0 }, place))
  const shed = pier.go([...walk, [0, 7.4], [1.4, 7.7], [2.2, 7.4], [2.8, 6.6], [2.8, 2]])
  at(shed, pier.t, 3.74)
  pier.seen(shed, n + 'shelf')
  at(pier.go([...walk, [-5.4, 5.5]]), pier.t, 3.6)
  const aft = [[6.2, -3.5], [2.5, -3.6]], room = tug.go([...aft, [.87, -3.6], [.87, -1.8], [.6, -.8], [.6, .3]])
  at(room, tug.t, 3.63)
  tug.seen(room, n + 'chest')
  tug.go([...aft, [2.5, 2.2], [1.4, 4.3], [-1.4, 4.3], [-2.5, 2.2], [-2.5, -2]])
  const top = [...aft, [2, -6], [1.4, -6.9], [-2.35, -6.95], [-2.35, -2.4], [-1.6, -1.6], [-.72, -1.1]], helm = tug.go([...top, [-.72, .7], [.2, 1.4]])
  at(helm, tug.t, 6.13)
  tug.seen(helm, n + 'locker')
  at(tug.go([...top.slice(0, -2), [-2.25, 3]]), tug.t, 6.1)
})

test('港の門と金網: 外から門を通って港へ入れ、裏の戸から守衛所へ入って鍵の戸棚を開けられる。金網は、破れた所とたおれた所だけ抜けられる', () => {
  const { t, go, seen } = visit('building_harbor_gate_house'), n = 'building_harbor_fence_'
  go([[1.2, 8], [1.2, 3.2], [1.2, 0], [1.2, -3.2], [1.2, -12]])
  const b = go([[1.2, -4.6], [5.55, -4.8], [5.55, -3.2], [5.55, -1.9], [5.9, -1.5]])
  assert.ok(b.ground && Math.abs(b.y - t.y - .2) < .06, `床 ${b.y - t.y}`)
  seen(b, 'building_harbor_gate_keys')
  for (const way of [[[.98, 2.5], [.98, -2]], [[.98, -2], [.98, 2.5]]]) visit(n + 'torn').go(way)
  for (const way of [[[0, 3.5], [0, -2]], [[0, -2], [0, 3.5]]]) visit(n + 'fallen').go(way)
  for (const k of ['whole', 'patched']) for (const way of [[[.9, 2.5], [.9, -2]], [[.9, -2], [.9, 2.5]]]) assert.throws(() => visit(n + k).go(way))
})
