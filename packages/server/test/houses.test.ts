// 建てる試験。つながる所と置けない所、2階建てを歩いて登る、段階を混ぜてもすき間とずれが無い、通信と保存、材料。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import info from '#assets/models.json' with { type: 'json' }
import table from '#content/pieces.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { Frame } from '#shared/frame.ts'
import { lands, newHands, ticks, toolOf } from '#shared/hands.ts'
import { BAG, BELT, STATION_OF, have, make } from '#shared/items.ts'
import { DEV_LAG, lagged } from '#shared/lag.ts'
import { linkPair } from '#shared/link.ts'
import { eyeOf } from '#shared/loose.ts'
import { move, newBody } from '#shared/move.ts'
import { GRADES, JOBS, PIECES, TALL, jobOf, joins, type Cell, type Raised } from '#shared/piece.ts'
import { TICK } from '#shared/protocol.ts'
import { wall } from '#shared/shot.ts'
import { spotFor } from '#shared/station.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

const K = (id: string) => PIECES.findIndex(p => p.id === id)
const cell = (i: number, h: number, j: number, turn = 0): Cell => ({ i, h, j, turn })
const man = (x: number, y: number, z: number, yaw = 0, pitch = 0) => ({ x, y, z, yaw, pitch, crouch: false })

function yard(height: (x: number, z: number) => number = () => 1) {
  const place = { height, boxes: new Boxes() }, frame = new Frame(place)
  let id = 0
  // 手の長さを気にせず、決まりだけを見て置く
  const put = (kind: string, at: Cell, grade = 0) => {
    const ok = frame.free(K(kind), at, man((at.i + 1) / 2, at.h / 2, (at.j + 1) / 2), [], 9)
    if (ok) frame.add({ ...at, id: ++id, kind: K(kind), grade, hp: GRADES[grade]!.hp, open: 0 })
    return !!ok
  }
  return { place, frame, put }
}

test('部品の表: モデルの大きさがマスに合い、壁と床は継ぎ目で5cmよりずれない', () => {
  const size = { slab: [3, 1, 3], edge: [3, 6, 1], stairs: [3, 6, 6], roof: [3, 3, 3] }
  for (const { id, shape, models } of PIECES) for (const m of models) {
    if (shape === 'door' || !m) continue      // 扉の大きさは、下の試験で見る
    const { size: s, box: b } = info.models[m as 'building_floor_wood']
    assert.deepEqual(s, size[shape], `${id} ${m}`)
    if (shape === 'edge') assert.ok(b[1]! <= .01 && b[1]! >= -.06 && Math.abs(b[4]! - 3) < .05 && b[0]! < -.7 && b[3]! > .7, `${m} ${b}`)
    if (shape === 'slab') assert.ok(b[4]! >= .5 && b[4]! < .55 && b[0]! < -.7 && b[3]! > .7 && b[2]! < -.7 && b[5]! > .7, `${m} ${b}`)
  }
})

test('ハンマーは振れるが、木を採れない', () => {
  const me = { ...newBody(0, 0, yard().place), hp: 100, food: 100, water: 100, bleed: 0, hands: newHands([make('tool_framing_hammer'), make('tool_rock')]) }
  const hits = (slot: number) => { me.hands.slot = slot; const t = toolOf(me.hands)!; me.hands.draw = ticks(t.strike); return !!lands(me) }
  assert.deepEqual([toolOf(me.hands)?.build, hits(1), hits(2)], [true, false, true])
})

test('支えが無い所、ふさがった所、ずれた隣には置けない', () => {
  const { frame, put } = yard()
  assert.deepEqual([put('wall', cell(0, 2, 0)), put('floor', cell(0, 6, 0)), put('stairs', cell(0, 2, 0)), put('roof', cell(0, 2, 0))], [false, false, false, false])
  assert.ok(put('base', cell(0, 1, 0)))
  assert.deepEqual([put('base', cell(0, 1, 0)), put('base', cell(1, 1, 0)), put('base', cell(2, 1, -2))], [false, false, false])
  assert.ok(put('base', cell(3, 1, 0)) && put('base', cell(7, 1, 0)), '別の家は、1マス単位でずれてよい')
  assert.deepEqual([put('wall', cell(0, 2, 0)), put('wall', cell(0, 2, 0, 2)), put('doorway', cell(0, 2, 0)), put('wall', cell(0, 2, 6)), put('wall', cell(1, 2, 0))], [true, false, false, false, false])
  assert.ok(put('wall', cell(0, 2, 0, 1)) && put('window', cell(0, 8, 0)), '角で交わる壁と、壁の上の壁')
  assert.ok(put('floor', cell(0, 7, 0)) && put('floor', cell(3, 7, 0)) && !put('floor', cell(9, 7, 0)))
  assert.ok(put('roof', cell(0, 8, 0)) && !put('stairs', cell(0, 8, 0)))
  assert.ok(!put('stairs', cell(0, 2, 0)), '2部屋ぶんの床が要る')
  assert.ok(!put('stairs', cell(0, 2, 0, 1)), '上に床がある')
  frame.clear()
  assert.ok(put('base', cell(0, 1, 0)) && frame.size === 1)
})

test('階段と屋根', () => {
  const { put } = yard()
  for (const i of [0, 3]) for (const j of [0, 3]) assert.ok(put('base', cell(i, 1, j)))
  assert.ok(put('stairs', cell(0, 2, 0)) && !put('wall', cell(0, 2, 3)) && put('wall', cell(3, 2, 0, 1)) && put('wall', cell(3, 2, 3, 1)), '階段の間に壁は無く、横にはある')
  assert.ok(!put('floor', cell(0, 7, 0)) && put('floor', cell(3, 7, 0)), '階段の上に、床は置けない')
  assert.ok(put('wall', cell(3, 2, 6)) && !put('roof', cell(3, 7, 3)) && put('roof', cell(3, 8, 3)) && put('roof', cell(3, 11, 0)), '屋根は、低い屋根の上へ続く')
})

test('地面: 坂では足が3mまで、板の上に土は出ない、海には置けない。1階ずらしてつながる', () => {
  const { frame, put } = yard((_, z) => 10 - z), h = (j: number) => 19 - j
  assert.deepEqual([put('base', cell(0, h(0) - 2, 0)), put('base', cell(0, h(0) + 5, 0)), put('base', cell(0, h(0), 0))], [false, false, true])
  assert.ok(put('base', cell(0, h(0), 3)), '足が付く')
  assert.ok(!put('base', cell(0, h(0), 6)) && put('base', cell(0, h(0) - TALL, 6)))
  assert.ok(put('wall', cell(0, h(0) + 1 - TALL, 6)) && !put('base', cell(0, h(19), 21)))
  assert.ok(joins(K('base'), frame.all[0]!, 0).some(c => c.h === h(0) - TALL))
})

// 5×5枚、4階建て。階段は左右を入れかえながら登る。grade は階ごとの段階
function tower(put: (kind: string, at: Cell, grade: number) => boolean, grade: (k: number) => number) {
  const N = 5
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) assert.ok(put('base', cell(i * 3, 1, j * 3), grade(0)))
  for (let k = 0; k < 4; k++) {
    const h = 2 + k * TALL, g = grade(k), si = k % 2 ? 0 : 12
    assert.ok(put('stairs', cell(si, h, k % 2 ? 6 : 3, k % 2 ? 2 : 0), g), `階段 ${k}`)
    for (let n = 0; n < N; n++) for (const [kind, at] of [[k || n !== 2 ? 'wall' : 'doorway', cell(n * 3, h, 15)], ['wall', cell(n * 3, h, 0, 2)], ['wall', cell(0, h, n * 3, 3)], ['wall', cell(15, h, n * 3, 1)]] as const) assert.ok(put(kind, at, g), `${kind} ${k} ${n}`)
    // 壁につながる所から、まわりへ広げる
    const left = Array.from({ length: N * N }, (_, n) => [n % N * 3, Math.floor(n / N) * 3] as const).filter(([i, j]) => !(i === si && (k % 2 ? j === 6 || j === 9 : j === 3 || j === 6)))
    for (let was = -1; left.length && was !== left.length;) { was = left.length; for (const c of [...left]) if (put('floor', cell(c[0], h + 5, c[1]), g)) left.splice(left.indexOf(c), 1) }
    assert.equal(left.length, 0, `床 ${k}`)
  }
}

test('段階を混ぜて4階建て。どの階も外と床にすき間が無く、階段を歩いて屋上まで登れる', () => {
  for (const grade of [() => 0, (k: number) => (k * 3 + 2) % table.grades.length]) {
    const { place, frame, put } = yard()
    tower(put, grade)
    assert.equal(frame.all.filter(p => p.y !== p.h / 2 || p.x * 4 % 1 || p.z * 4 % 1).length, 0, '位置は、必ずマスの上')
    const random = seeded(4)
    for (let n = 0; n < 3000; n++) {      // 部屋の中から、外と真下へ
      const k = Math.floor(random() * 4), from = { x: 3 + random() * 1.5, y: 1.55 + k * 3 + random() * 2.2, z: 3 + random() * 1.5 }, a = random() * Math.PI * 2, up = (random() - .5) * 6
      const x = Math.sin(a) * 30, z = Math.cos(a) * 30, t = wall(from, { x: from.x + x, y: from.y + up / 10, z: from.z + z }, place)
      const out = { x: from.x + x * t, z: from.z + z * t }
      if (k) assert.ok(t < 1 && out.x > -.3 && out.x < 7.8 && out.z > -.3 && out.z < 7.8, `${k} ${JSON.stringify(from)} ${a}`)
      const i = .3 + random() * 6.9, j = .3 + random() * 6.9, well = k % 2 ? i > 6 && j > 1.75 && j < 4.5 : i < 1.5 && j > 3 && j < 5.75      // 下の階の階段の上は、開いている
      if (k) assert.equal(wall({ x: i, y: 1.4 + k * 3, z: j }, { x: i, y: .8 + k * 3, z: j }, place) <= 1, !well, `床 ${k} ${i} ${j}`)
    }
    const me = newBody(6.75, 4.9, { height: () => 1.5, boxes: new Boxes() })      // 1階、階段の手前
    const go = (x: number, z: number) => { for (let n = 0; n < 200 && Math.hypot(x - me.x, z - me.z) > .1; n++) move(me, { right: 0, ahead: 1, yaw: Math.atan2(me.x - x, me.z - z), pitch: 0, buttons: 0 }, place); assert.ok(Math.hypot(x - me.x, z - me.z) < .15, `${x} ${z} → ${me.x} ${me.y} ${me.z}`) }
    for (let k = 0; k < 4; k++) {
      const odd = k % 2 > 0, x = odd ? .75 : 6.75
      go(x, odd ? 2.25 : 5.25); go(x, odd ? 6.75 : .75)
      assert.equal(me.y, 1 + (k + 1) * 3, `${k + 1}階の上`)
      if (k < 3) { go(3.75, me.z); go(3.75, odd ? 6.75 : .75); go(odd ? 6.75 : .75, odd ? 6.75 : .75) }
    }
  }
})

test('見ている所に吸い付く。土台は離れると新しい家になり、壁は手前の縁、回すと裏返る', () => {
  const { frame, put } = yard(), me = man(.75, 1.5, .75, 0, -.9)
  const first = frame.aim(K('base'), man(.3, 1, 3.3, 0, -.7), 0, [])
  assert.ok(first.ok && first.piece.h === 1 && first.piece.y === .5)
  assert.ok(!frame.aim(K('wall'), me, 0, []).ok, '支えが無い')
  assert.ok(put('base', cell(0, 1, 0)))
  const spots = [0, 1, 2, 3].map(n => frame.aim(K('wall'), { ...me, yaw: n * Math.PI / 2 }, 0, [me])).map(({ piece: { i, h, j, turn }, ok }) => [ok, i, h, j, turn])
  assert.deepEqual(spots, [[true, 0, 2, 0, 2], [true, 0, 2, 0, 3], [true, 0, 2, 3, 0], [true, 3, 2, 0, 1]])
  assert.equal(frame.aim(K('wall'), me, 1, []).piece.turn, 0)
  const next = (x: number, z: number) => { const { ok, piece: { i, h, j } } = frame.aim(K('base'), man(x, 1, z, 0, -.7), 0, []); return [ok, i, h, j] }
  assert.deepEqual(next(2.3, 2.7), [true, 3, 1, 0])
  assert.deepEqual(next(5.6, 2.7), [true, 10, 1, 0])
  assert.ok(put('wall', cell(0, 2, 0)))
  const up = frame.aim(K('wall'), { ...me, pitch: 1 }, 0, []).piece
  assert.deepEqual([up.i, up.h, up.j], [0, 8, 0], '見上げると、壁の上')
  const roof = frame.aim(K('floor'), { ...me, pitch: 1.2 }, 0, [])
  assert.deepEqual([roof.ok, roof.piece.i, roof.piece.h, roof.piece.j], [true, 0, 7, 0])
})

function start(people: number, wood = 1000, belt: string[] = []) {
  const clock = new FakeClock(), ground = () => ({ height: () => 1, boxes: new Boxes() }), world = new World(ground(), [0, 0])
  runLoop(() => world.step(), clock)
  const join = (n: number) => { const [a, b] = linkPair(clock); world.join(b); return new Session(lagged(a, DEV_LAG, clock, seeded(n)), clock, ground()) }
  const all = Array.from({ length: people }, (_, n) => join(n + 1))
  clock.advance(1000)
  world.people.forEach((p, n) => { Object.assign(p, { x: n * 4, z: 0, told: false }); p.hands.belt = Array.from({ length: BELT }, (_, k) => belt[k] ? make(belt[k]) : null); p.bag = Array.from({ length: BAG }, (_, k) => k || n ? null : make('wood', wood)) })
  const wait = (n = 15, more = {}) => { for (; n > 0; n--) { for (const s of all) if (s.me) s.act({ right: 0, ahead: 0, yaw: 0, pitch: -.7, buttons: 0, slot: 1, ...more }); clock.advance(1000 / TICK) } }
  wait()
  return { clock, world, all, join, wait }
}
const flat = (all: Raised[]) => all.map(({ id, kind, grade, hp, i, h, j, turn }) => [id, kind, grade, Math.round(hp / GRADES[grade]!.hp * 100), i, h, j, turn])

test('建てると木が減り、全員と、後から来た人に同じ所に見える。保存して戻しても同じ', () => {
  const { clock, world, all, join, wait } = start(2, 45), [s] = all as [Session, Session], wood = () => have(world.people[0]!.bag, make('wood').item)
  const put = (kind: string) => { const { piece: { i, h, j, turn } } = s.frame.aim(K(kind), s.me!, 0, [s.me!]); s.raise(K(kind), { i, h, j, turn }); wait() }
  put('base')
  assert.deepEqual([world.pieces.length, wood()], [1, 25])
  put('wall'); put('wall')
  assert.deepEqual([world.pieces.length, wood()], [2, 5], '木が足りない')
  const late = join(9)
  clock.advance(1000)
  for (const o of [...all, late]) assert.deepEqual(flat(o.frame.all), flat(world.pieces))
  const next = new World({ height: () => 1, boxes: new Boxes() }, [0, 0])
  next.load(world.save())
  assert.deepEqual(flat(next.pieces), flat(world.pieces))
})

test('遠い所、人のいる所、でたらめな番号は、サーバーが断る', () => {
  const { world, all: [s], wait } = start(2)
  for (const [kind, at] of [[0, cell(100, 1, 0)], [0, cell(-1, 2, -1)], [0, cell(7, 2, -1)], [99, cell(0, 1, -6)], [1, cell(0, 2, -6)], [0, cell(32000, 1, -32000)], [0, cell(-1, 20, -6)]] as const) { s!.raise(kind, at); wait() }
  assert.equal(world.pieces.length, 0)
  s!.raise(0, cell(-1, 1, -6)); wait()
  assert.equal(world.pieces.length, 1)
})

const J = (id: string) => JOBS.indexOf(id)
test('ハンマーで段階を上げ、直し、回し、壊す。材料が足りない、下げる、ハンマーが無いのは断る', () => {
  const { world, all, wait } = start(2, 300, ['tool_framing_hammer', 'tool_rock']), [s] = all as [Session, Session], me = world.people[0]!, wood = () => have(me.bag, make('wood').item)
  const job = (name: string, id = 1) => { s.rework(id, J(name)); wait() }, look = () => world.pieces.map(p => [p.grade, p.hp, p.turn])
  s.raise(0, cell(-1, 1, -6)); wait()
  assert.deepEqual([look(), wood()], [[[0, 10, 0]], 280])
  job('stone'); job('mend'); job('mend', 9)
  assert.deepEqual([look(), wood()], [[[0, 10, 0]], 280], '石が無い、減っていない、番号ちがい')
  job('wood'); job('wood')
  assert.deepEqual([look(), wood()], [[[1, 250, 0]], 180])
  s.raise(1, cell(-1, 2, -3)); wait()
  assert.equal(world.pieces.length, 2)
  job('turn', 2)
  assert.deepEqual(world.pieces.map(p => p.turn), [0, 2], '壁は裏返る')
  me.bag[1] = make('stone', 400); me.told = false
  job('stone')
  assert.deepEqual([world.pieces.find(p => p.id === 1)!.hp, have(me.bag, make('stone').item)], [500, 240])
  for (const o of all) assert.deepEqual(flat(o.frame.all).sort(), flat(world.pieces).sort())
  wait(20, { slot: 2 }); s.rework(2, J('raze')); wait(15, { slot: 2 })
  assert.equal(world.pieces.length, 2, '石を持っている')
  wait(20); job('raze', 2)
  assert.deepEqual([world.pieces.length, all.map(o => o.frame.size)], [1, [1, 1]])
})

test('叩くとHPが減り、枝はすぐ、木はおのでゆっくり壊れる。減った分だけの材料で直る。保存して戻しても同じ', () => {
  const { world, all, wait } = start(1, 400, ['tool_framing_hammer', 'tool_metal_axe', 'gun_semi_rifle', 'gun_pipe_shotgun']), [s] = all as [Session], me = world.people[0]!, swing = (n: number, slot = 2) => { wait(20, { slot, pitch: -1 }); wait(n, { slot, pitch: -1, buttons: 8 }); wait(20) }
  s.raise(0, cell(-1, 1, -4)); wait()
  swing(20)
  assert.equal(world.pieces.length, 0, '枝は1回')
  s.raise(0, cell(-1, 1, -4)); wait(); s.rework(2, J('wood')); wait()
  swing(90)
  const { hp } = world.pieces[0]!, was = have(me.bag, make('wood').item)
  assert.ok(hp < 249 && hp > 245, `${hp}`)
  assert.ok(Math.abs(s.frame.all[0]!.hp - hp) < 1, '画面にも届く')
  swing(30, 3)
  assert.ok(world.pieces[0]!.hp < hp, '弾でも減る')
  const next = new World({ height: () => 1, boxes: new Boxes() }, [0, 0])
  next.load(world.save())
  assert.deepEqual(next.pieces, world.pieces)
  s.rework(2, J('mend')); wait()
  assert.equal(world.pieces[0]!.hp, 250)
  const cost = was - have(me.bag, make('wood').item)
  assert.ok(cost > 0 && cost < 5, `${cost}`)
})

test('回す: 階段は前後だけ、屋根は支えのある向きだけ。人に重なるなら回らない', () => {
  const { frame, put } = yard()
  for (const j of [0, 3]) assert.ok(put('base', cell(0, 1, j)))
  assert.ok(put('stairs', cell(0, 2, 0)))
  const p = frame.all.at(-1)!
  assert.equal(frame.turned(p, [])!.turn, 2)
  assert.equal(frame.turned(p, [{ x: .75, y: 1, z: .4 }, { x: .75, y: 1, z: 2.6 }]), null)
  assert.equal(frame.turned(frame.all[0]!, [])!.turn, 1)
})

test('扉: 戸口にだけはまり、開口をふさぐ。開ける人から遠い方へ開き、人に当たる方へは動かない', () => {
  for (const m of PIECES[K('door')]!.models) if (m) {      // ちょうつがいが原点。開口 (1.1×2.3m) に入り、すき間は5cmまで
    const { box: b } = info.models[m as 'building_door_wood']
    assert.ok(b[0]! > -.03 && b[3]! < 1.06 && b[3]! > 1.02 && b[1]! >= 0 && b[1]! < .05 && b[4]! > 2.15 && b[4]! < 2.3, `${m} ${b}`)
  }
  for (const turn of [0, 1, 2, 3]) {
    const { place, frame, put } = yard()
    for (const at of [cell(0, 1, 0), cell(-3, 1, 0), cell(0, 1, -3)]) assert.ok(put('base', at))
    assert.ok(put('wall', cell(3, 2, 0, 1)) && !put('door', cell(3, 2, 0, 1)) && !put('door', cell(0, 2, 0, turn)), '壁と、何も無い所にははまらない')
    assert.ok(put('doorway', cell(0, 2, 0, turn & 1)) && put('door', cell(0, 2, 0, turn)) && !put('door', cell(0, 2, 0, turn ^ 2)))
    const odd = turn % 2 > 0, side = (n: number) => odd ? man(n, 1, .75) : man(.75, 1, n), door = () => frame.all.at(-1)!
    const by = (n: number) => odd ? man(n, 1, door().z) : man(door().x, 1, n)      // ちょうつがいの前
    const swing = (me: ReturnType<typeof man>, people = [me]) => { const next = frame.swung(door(), me, people); if (next) { frame.drop(next.id); frame.add(next) } return !!next }
    const passes = (from: number) => { const me = { ...newBody(0, 0, place), ...side(from), vx: 0, vy: 0, vz: 0, ground: true }; for (let n = 0; n < 90; n++) move(me, { right: 0, ahead: 1, yaw: odd ? (from > 0 ? 1 : -1) * Math.PI / 2 : from > 0 ? 0 : Math.PI, pitch: 0, buttons: 0 }, place); return (odd ? me.x : me.z) * from < 0 }
    assert.ok(!passes(1) && !passes(-1), '閉じていれば通れない')
    for (const n of [1, -1]) {
      assert.ok(swing(side(n)))
      const { low, high } = door().boxes[0]!, k = odd ? 0 : 2
      assert.ok(n > 0 ? high[k]! < .01 && low[k]! < -1 : low[k]! > -.01 && high[k]! > 1, `${turn} ${n} ${low} ${high}`)
      assert.ok(passes(1) && passes(-1), '開いていれば通れる')
      assert.ok(!swing(side(n), [side(0)]), '戸口に人がいれば、閉まらない')
      assert.ok(swing(side(n)) && door().open === 0)
    }
    assert.ok(swing(side(1), [side(1), by(-.6)]) && door().boxes[0]!.high[odd ? 0 : 2] > 1, '奥に人がいれば、手前へ')
    assert.ok(swing(side(1)) && !swing(side(1), [by(.6), by(-.6)]) && !swing(side(3.9)))
    assert.ok(!swing(odd ? man(1.9, 1, .75) : man(.75, 1, -2), []) || !odd, '壁の向こうからは届かない')
    assert.equal(frame.turned(frame.all.at(-1)!, [])!.turn, turn ^ 2)
    frame.drop(frame.all.find(p => p.kind === K('doorway'))!.id)
    assert.deepEqual(frame.weak.map(p => p.kind), [K('door')])
  }
})

test('扉: 作って開け、石を飛ばして鉄に上げる。全員に同じに見え、保存に残る。戸口が壊れると無くなる', () => {
  const { world, all, wait } = start(2, 600, ['tool_framing_hammer']), [s] = all as [Session, Session], me = world.people[0]!
  const put = (kind: string, at: Cell) => { s.raise(K(kind), at); wait() }
  put('base', cell(-1, 1, -4)); put('doorway', cell(-1, 2, -4)); put('door', cell(-1, 2, -4))
  me.bag[1] = make('stone', 400); me.bag[2] = make('iron', 200); me.told = false
  assert.equal(world.pieces.length, 3)
  s.rework(3, J('stone')); wait()
  assert.equal(world.pieces.at(-1)!.grade, 0)
  s.rework(3, J('wood')); wait()
  s.swing(3); wait()
  const { grade, open } = world.pieces.at(-1)!
  assert.deepEqual([grade, open > 0], [1, true])
  assert.equal(jobOf(world.pieces.at(-1)!, J('stone')), null)
  for (const o of all) assert.deepEqual([flat(o.frame.all), o.frame.get(3)!.open], [flat(world.pieces), open])
  const next = new World({ height: () => 1, boxes: new Boxes() }, [0, 0])
  next.load(world.save())
  assert.deepEqual(next.pieces, world.pieces)
  s.rework(3, J('metal')); wait()
  assert.deepEqual([world.pieces.at(-1)!.grade, world.pieces.at(-1)!.open], [3, open], '開いたまま上がる')
  s.rework(2, J('raze')); wait()
  assert.deepEqual(all.map(o => o.frame.size), [1, 1])
})

test('支え: 上と横へ離れるほど弱く、足りないと置けない。下を壊すと、ほかに支えの無い物だけが崩れる', () => {
  const { frame, put } = yard(), firm = (h: number, i = 0) => frame.all.find(p => p.h === h && p.i === i)?.firm
  assert.ok(put('base', cell(0, 1, 0)))
  let high = 0
  while (put('wall', cell(0, 2 + high * TALL, 0))) high++
  assert.deepEqual([high, firm(2), firm(8)], [9, 90, 80])
  let far = 0
  while (put('floor', cell(far * 3, 7, 0))) far++
  assert.deepEqual([far, firm(7), firm(7, 3)], [4, 80, 60], '1階の壁から、横へ4枚')
  assert.ok(put('base', cell(9, 1, 0)) && put('wall', cell(9, 2, 0)) && put('floor', cell(12, 7, 0)))
  assert.deepEqual([3, 6, 9, 12].map(i => firm(7, i)), [60, 60, 80, 60], '柱を足すと強くなる')
  const cut = (h: number, i: number) => { frame.drop(frame.all.find(p => p.h === h && p.i === i)!.id); const n = frame.weak.length; for (const p of frame.weak) frame.drop(p.id); return n }
  assert.equal(cut(2, 0), 7, '反対の柱が、床と、その上の壁1枚までを支える')
  assert.deepEqual([3, 0, 9].map(i => firm(7, i)), [40, 20, 80])
  assert.deepEqual([cut(2, 9), frame.size], [6, 2], '最後の柱で、土台のほかは全部崩れる')
})

test('支え: でたらめな順に建てて壊しても、始めから数え直した強さと同じ', () => {
  const { frame, put } = yard((x, z) => x > 3.1 || z > 3.1 ? -5 : 1), random = seeded(7), pick = (n: number) => Math.floor(random() * n)
  let raised = 0, fell = 0
  for (let n = 0; n < 6000; n++) {
    const kind = PIECES[pick(PIECES.length)]!, k = pick(3) * TALL, h = { slab: 1, edge: 2, stairs: 2, roof: 2 + pick(2) * 3, door: 2 }[kind.shape] + k
    if (put(kind.id, cell(pick(6) * 3, h, pick(6) * 3, pick(4)), 0)) raised++
    if (n % 4 === 0 && random() * 150 < frame.size) { frame.drop(frame.all[pick(frame.size)]!.id); for (const p of frame.weak) { fell++; frame.drop(p.id) } }
    const p = frame.all[pick(frame.size)], next = p && frame.turned(p, [])
    if (next) { frame.drop(p.id); frame.add(next); assert.equal(frame.weak.length, 0, '回しても崩れない') }
    if (n % 60) continue
    const fresh = yard().frame
    for (const q of frame.all.reverse()) fresh.add(q)
    assert.deepEqual(fresh.all.map(q => q.firm).reverse(), frame.all.map(q => q.firm))
    assert.ok(frame.all.every(q => q.firm >= table.hold.least))
  }
  assert.ok(raised > 300 && fell > 100, `${raised} ${fell}`)
})

test('壁を壊すと、上の床が崩れ、箱と落ちた物は下へ落ちる。画面にも同じに見え、保存した宙の家は消える', () => {
  const { world, all, wait } = start(2, 300, ['tool_framing_hammer', 'prop_campfire']), [s] = all as [Session, Session]
  const put = (kind: string, at: Cell) => { s.raise(K(kind), at); wait() }
  put('base', cell(-1, 1, -4)); put('wall', cell(-1, 2, -4)); put('floor', cell(-1, 7, -4)); put('floor', cell(-1, 7, -7))
  assert.equal(world.pieces.length, 4)
  const me = world.people[0]!
  Object.assign(me, { x: .25, y: 4, z: -.75 }); me.told = false; wait()
  const from = me.hands.belt.findIndex(b => b?.item === make('prop_campfire').item)
  s.build(from, spotFor(STATION_OF[me.hands.belt[from]!.item]!, me, 0, { height: () => 1, boxes: new Boxes() })); wait()
  assert.deepEqual(world.builds.map(b => b.y), [4])
  s.drop(BELT, 5); wait()
  assert.ok(world.loose.some(l => l.y > 3.9))
  const saved = world.save()
  s.rework(2, J('raze')); wait(40)
  assert.deepEqual([world.pieces.length, all.map(o => o.frame.size)], [1, [1, 1]])
  assert.deepEqual([world.builds.map(b => b.y), world.loose.every(l => l.y < 1.6)], [[1], true])
  saved.set('pieces', JSON.stringify(JSON.parse(saved.get('pieces')!).filter((p: unknown[]) => p[0] !== 2)))
  const next = new World({ height: () => 1, boxes: new Boxes() }, [0, 0])
  next.load(saved)
  assert.deepEqual([next.pieces.length, next.builds[0]!.y], [1, 1])
})

test('2万枚あっても、置く所はすぐ決まる', () => {
  const { place, frame } = yard()
  for (let n = 0; n < table.most; n++) frame.add({ ...cell(n % 200 * 3, 1, Math.floor(n / 200) * 3), id: n + 1, kind: 0, grade: 0, hp: 10, open: 0 })
  const me = man(150, 1.5, 75, 0, -.5), from = performance.now()
  for (let n = 0; n < 50; n++) frame.aim(K('wall'), { ...me, yaw: n }, 0, [])
  assert.ok((performance.now() - from) / 50 < 15 && place.boxes.ray(eyeOf(me), { x: 150, y: .8, z: 60 }) < 1, `${(performance.now() - from) / 50}ミリ秒`)
})
