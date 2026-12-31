// 武器の扱いと弾の試験。連射、装填、弓、弾の落ち方、壁と人への当たり。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Boxes, type Box } from '#shared/boxes.ts'
import { WEAPONS, act, newHands, ticks } from '#shared/hands.ts'
import { make } from '#shared/items.ts'
import { newBody } from '#shared/move.ts'
import { BUTTON, TICK, type Me, type Shot } from '#shared/protocol.ts'
import { beat, newGait, stride } from '#shared/gait.ts'
import { BONES, PARTS, pose } from '#shared/pose.ts'
import { spin } from '#shared/turn.ts'
import { along, bullets, wound, fly, struck, wall, type Bullet } from '#shared/shot.ts'
import { seeded } from './fake.ts'

const FLAT = { height: () => 0, boxes: new Boxes() }
const man = (slot: number): Me => ({ ...newBody(0, 0, FLAT), hp: 100, food: 100, water: 100, bleed: 0, hands: { ...newHands(), slot } })
// 刻みごとに押す印を決めて進め、撃った刻みと弾のもとを返す
function play(me: Me, count: number, press: (n: number) => number) {
  const shots: { n: number; shot: Shot }[] = [], bag = [make('arrow', 64), make('shell', 64), make('rifle_ammo', 128)]
  for (let n = 0; n < count; n++) {
    const shot = act(me, { right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: press(n), slot: me.hands.slot, seen: 0 }, FLAT, n, bag)
    if (shot) shots.push({ n, shot })
  }
  return shots
}

test('小銃は、押し続けても速く押しても決まった間かく、空なら自動で装填', () => {
  assert.equal(play(man(3), TICK, () => BUTTON.fire).length, 6, '押し続けて1秒に6発')
  assert.equal(play(man(3), TICK, n => n < 1 ? BUTTON.fire : 0).length, 1)
  const rifle = WEAPONS[2]!, me = man(3), shots = play(me, TICK * 9, n => n % 2 ? BUTTON.fire : 0)
  const gaps = shots.slice(1).map((s, k) => s.n - shots[k]!.n)
  assert.ok(gaps.slice(0, rifle.clip - 1).every(g => g >= ticks(rifle.wait) && g <= ticks(rifle.wait) + 1), `${gaps}`)
  assert.ok(gaps[rifle.clip - 1]! >= ticks(rifle.reload), `装填 ${gaps[rifle.clip - 1]}`)
})

test('途中の装填、持ちかえると装填はやり直し', () => {
  const me = man(3)
  play(me, 20, n => n === 0 ? BUTTON.fire : 0)
  play(me, 30, () => BUTTON.reload)
  assert.ok(me.hands.reload && me.hands.belt[2]!.load === 15)
  me.hands.slot = 3
  act(me, { right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: 0, slot: 2, seen: 0 }, FLAT, 0, [])
  act(me, { right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: 0, slot: 9, seen: 0 }, FLAT, 0, [])
  assert.deepEqual([me.hands.slot, me.hands.reload, me.hands.belt[2]!.load], [2, 0, 15])
  act(me, { right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: 0, slot: 3, seen: 0 }, FLAT, 0, [])
  play(me, 100, n => n > 20 && n < 23 ? BUTTON.reload : 0)
  assert.equal(me.hands.belt[2]!.load, 16)
})

test('弓は引いて放す。引きが足りなければ飛ばず、長く引くほど速い', () => {
  const pull = (count: number) => play(man(1), count + 5, n => n < count ? BUTTON.fire : 0)[0]?.shot.power
  assert.equal(pull(4), undefined)
  assert.ok(pull(12)! < .6)
  assert.equal(pull(60), 1)
})

test('倒れた人は撃てない。同じ番号なら同じ散り方', () => {
  const me = man(2)
  me.hp = 0
  assert.equal(play(me, 30, n => n % 2 * BUTTON.fire).length, 0)
  const { shot } = play(man(2), 3, () => BUTTON.fire)[0]!
  assert.equal(bullets(shot).length, 10)
  assert.deepEqual(bullets(shot), bullets({ ...shot }))
  for (const b of bullets(shot)) assert.ok(Math.hypot(b.vx, b.vy) / -b.vz <= Math.tan(3.7 * Math.PI / 180))
})

test('弾は落ちる。刻みの長さが違っても同じ所を通る', () => {
  const from = { weapon: 2, seed: 1, x: 0, y: 2, z: 0, yaw: 0, pitch: 0, spread: 0, power: 1 }
  const go = (dt: number) => { const b = bullets(from)[0]!; for (let t = 0; t < .3 - 1e-9; t += dt) fly(b, dt); return b }
  const a = go(1 / 30), b = go(1 / 60)
  assert.ok(Math.abs(a.z + 114) < .01 && Math.abs(a.y - 2 + 9.81 * .09 / 2) < .01, `${a.y} ${a.z}`)
  assert.ok(Math.abs(a.y - b.y) < 1e-6)
})

test('線と箱の当たりは、細かく刻んで調べた結果と合う', () => {
  const random = seeded(3), boxes = new Boxes(), all: Box[] = []
  for (let n = 0; n < 60; n++) {
    const low = [random() * 40 - 20, random() * 5, random() * 40 - 20] as [number, number, number]
    all.push({ low, high: low.map(v => v + .3 + random() * 4) as [number, number, number] })
    boxes.add(all[n]!)
  }
  let hits = 0
  for (let n = 0; n < 400; n++) {
    const p = () => ({ x: random() * 50 - 25, y: random() * 8, z: random() * 50 - 25 }), a = p(), b = p(), t = boxes.ray(a, b)
    let slow = Infinity
    for (let k = 0; k <= 4000 && slow > 1; k++) { const { x, y, z } = along(a, b, k / 4000); if (all.some(({ low, high }) => [x, y, z].every((v, i) => v >= low[i]! && v <= high[i]!))) slow = k / 4000 }
    if (slow <= 1) { hits++; assert.ok(Math.abs(t - slow) < .002 || t < slow, `${t} ${slow}`) }
    if (t <= 1) { const q = along(a, b, t); assert.ok(all.some(({ low, high }) => [q.x, q.y, q.z].every((v, i) => v >= low[i]! - 1e-6 && v <= high[i]! + 1e-6))) }
  }
  assert.ok(hits > 100)
  const hill = { height: (x: number) => x > 10 ? 5 : 0, boxes: new Boxes() }
  assert.ok(Math.abs(wall({ x: 0, y: 1, z: 0 }, { x: 20, y: 1, z: 0 }, hill) - .5) < .001)
  assert.equal(wall({ x: 0, y: 6, z: 0 }, { x: 20, y: 6, z: 0 }, hill), Infinity)
})

test('頭、胴、足を見分け、しゃがむと上を抜ける。横からは、正面より細い', () => {
  const man = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, crouch: false, ground: true, aim: false, weapon: -1, ...newGait() }, low = { ...man, crouch: true, low: 1 }
  const at = (y: number, who = man, x = 0) => struck({ x, y, z: 5 }, { x, y, z: -5 }, who)?.zone, side = { ...man, yaw: Math.PI / 2 }
  assert.deepEqual([at(1.6), at(1.2), at(.4, man, .1), at(1.8), at(1.6, low), at(1.2, man, .6)], [2, 1, 0, undefined, undefined, undefined])
  assert.ok([.8, .9, .95].some(y => at(y, low) === 2), 'しゃがんだ頭')
  assert.deepEqual([at(1.2, man, .3), at(1.2, side, .3), at(.25, man, 0)], [0, undefined, undefined], '腕、横向き、脚の間')
  const down = struck({ x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: 0 }, man)
  assert.ok(down && down.zone === 2 && Math.abs(down.t - (1 - 1.71 / 5)) < .01)
})

test('腕を抜けて胴に当たれば、胴に当たったことになる。どこを向いても同じ', () => {
  const man = { x: 3, y: 1, z: -2, pitch: 0, crouch: false, ground: true, aim: false, weapon: -1, ...newGait() }
  for (let yaw = 0; yaw < 6.3; yaw += .5) {
    const c = Math.cos(yaw), s = Math.sin(yaw), to = (side: number, y: number) => ({ x: man.x + c * side, y: man.y + y, z: man.z - s * side })
    assert.deepEqual([struck(to(2, 1.1), to(-2, 1.1), { ...man, yaw })?.zone, struck(to(2, 1.1), to(.45, 1.1), { ...man, yaw })], [1, null])
  }
})

test('足の運び: 進んだ分だけ足が動き、止まると戻る。値は送っても、ほぼ同じ', () => {
  for (const speed of [1.6, 3, 5.5]) {
    const g = newGait(), me = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, crouch: false, ground: true, vx: 0, vy: 0, vz: -speed }
    let steps = 0
    for (let n = 0; n < TICK * 4; n++) { const was = g.step; stride(g, me); if (g.step < was) steps++ }
    assert.ok(steps >= 3 && steps <= 12 && Math.abs(g.pace - speed) < .02 && Math.abs(g.way) < .02, `${speed} ${steps}`)
    for (let n = 0; n < TICK * 2; n++) stride(g, { ...me, vz: 0 })
    assert.deepEqual([g.pace, g.way, g.low, g.air], [0, 0, 0, 0])
  }
})

test('ついている足は、地面の上をすべらない。足も腰も、とびとびに動かない', () => {
  const foot = BONES.indexOf('Foot_L'), hip = BONES.indexOf('Hips'), still = { way: 0, air: 0, swing: 0, pitch: 0, aim: false, weapon: -1 }
  for (const [speed, low] of [[1.6, 1], [3, 0], [5.5, 0]] as const) {
    const g = { ...newGait(), pace: speed, low }, me = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, crouch: !!low, ground: true, vx: 0, vy: 0, vz: -speed }
    let was = pose({ ...still, ...g }), slid = 0, held = 0
    for (let n = 1; n < TICK * 4; n++) {
      const step = g.step
      stride(g, me)
      const now = pose({ ...still, ...g }), at = now.spots[foot]!, from = was.spots[foot]!
      if (step > .02 && g.step > step && g.step < beat(g).share * .5) { slid = Math.max(slid, Math.abs(at[2] - from[2] + speed / TICK)); held++ }
      assert.ok(Math.hypot(...at.map((v, k) => v - from[k]!)) < .1 + speed * .06 && Math.abs(now.spots[hip]![1] - was.spots[hip]![1]) < .03, `${speed} とぶ`)
      was = now
    }
    assert.ok(held > 3 && slid < .02, `${speed} すべり ${slid} (${held})`)
  }
})

test('横へ走っても足は大きく交差しない。横へ動きながら見回しても、体は反対へ向かない', () => {
  const [l, r] = ['Foot_L', 'Foot_R'].map(n => BONES.indexOf(n)) as [number, number]
  for (const weapon of [-1, 0, 2]) for (const way of [-1.57, -.79, .79, 1.57]) for (let step = 0; step < 1; step += .05) {
    const { spots, ways } = pose({ ...newGait(), step, pace: 5.5, way, pitch: 0, aim: false, weapon }), x = spin(ways[0]!, [1, 0, 0]), apart = [0, 2].reduce((n, k) => n + (spots[l]![k]! - spots[r]![k]!) * x[k]!, 0)
    assert.ok(apart > -.15, `${weapon} ${way} ${step} ${apart}`)
  }
  const g = newGait(), go = (a: number) => { for (let n = 0; n < TICK; n++) stride(g, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, crouch: false, ground: true, vx: Math.sin(a) * 5.5, vy: 0, vz: -Math.cos(a) * 5.5 }); return g.way }
  assert.ok(go(1.57) > 1.5 && go(2) > 1.9 && go(2.36) < -.7 && go(2) < -1 && go(1.57) > 1.5)
})

test('どの姿勢でも、骨は離れず、手は持つ所に届き、足は地面にめりこまない', () => {
  const list = [-1, ...Array.from({ length: 24 }, (_, n) => n)]
  for (const weapon of list) for (const low of [0, .5, 1]) for (const aim of [false, true]) for (const pitch of [-1.5, 0, 1.5]) for (const step of [0, .3, .6, .9]) {
    const { spots, ways, held } = pose({ step, pace: 5.5, way: 1.2, low, air: 0, swing: aim ? .4 : 0, pitch, aim, weapon }), say = `${weapon} ${low} ${aim} ${pitch} ${step}`
    assert.ok([...spots, ...ways].flat().every(Number.isFinite), say)
    PARTS.forEach((p, n) => { if (p.up) assert.ok(Math.abs(Math.hypot(...p.joint) - Math.hypot(...spots[n]!.map((v, k) => v - spots[BONES.indexOf(p.up!)]![k]!))) < .001, say) })
    for (const s of ['L', 'R']) assert.ok(spots[BONES.indexOf(`Foot_${s}`)]![1]! > .13, `${say} 足 ${spots[BONES.indexOf(`Foot_${s}`)]![1]}`)
    if (held && !(weapon < 1)) { const n = BONES.indexOf('Hand_R'), palm = spin(ways[n]!, [0, -.1, .01]).map((v, k) => v + spots[n]![k]!); assert.ok(Math.hypot(...palm.map((v, k) => v - held.at[k]!)) < .06, `${say} 手 ${Math.hypot(...palm.map((v, k) => v - held.at[k]!))}`) }
  }
})

test('倒すまでの数: 小銃は頭2発、体4発。散弾は近いと一撃、遠いと弱い', () => {
  const hit = (weapon: number, zone: number, flown: number) => wound({ weapon, flown, power: 1 } as Bullet, zone)
  assert.deepEqual([Math.ceil(100 / hit(2, 2, 10)), Math.ceil(100 / hit(2, 1, 10)), Math.ceil(100 / hit(2, 0, 10))], [2, 4, 5])
  assert.ok(hit(1, 1, 5) * 10 >= 100 && hit(1, 1, 40) * 10 < 40)
})
