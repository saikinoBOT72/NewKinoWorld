// 建てる試験。つながる所と置けない所、2階建てを歩いて登る、段階を混ぜてもすき間とずれが無い、通信と保存、材料。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import info from '#assets/models.json' with { type: 'json' }
import table from '#content/pieces.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { Frame } from '#shared/frame.ts'
import { lands, newHands, ticks, toolOf } from '#shared/hands.ts'
import { BAG, BELT, have, make } from '#shared/items.ts'
import { DEV_LAG, lagged } from '#shared/lag.ts'
import { linkPair } from '#shared/link.ts'
import { eyeOf } from '#shared/loose.ts'
import { move, newBody } from '#shared/move.ts'
import { PIECES, TALL, joins, type Cell, type Raised } from '#shared/piece.ts'
import { TICK } from '#shared/protocol.ts'
import { wall } from '#shared/shot.ts'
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
    if (ok) frame.add({ ...at, id: ++id, kind: K(kind), grade })
    return !!ok
  }
  return { place, frame, put }
}

test('部品の表: モデルの大きさがマスに合い、壁と床は継ぎ目で5cmよりずれない', () => {
  const size = { slab: [3, 1, 3], edge: [3, 6, 1], stairs: [3, 6, 6], roof: [3, 3, 3] }
  for (const { id, shape, models } of PIECES) for (const m of models) {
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

function start(people: number, wood = 1000) {
  const clock = new FakeClock(), ground = () => ({ height: () => 1, boxes: new Boxes() }), world = new World(ground(), [0, 0])
  runLoop(() => world.step(), clock)
  const join = (n: number) => { const [a, b] = linkPair(clock); world.join(b); return new Session(lagged(a, DEV_LAG, clock, seeded(n)), clock, ground()) }
  const all = Array.from({ length: people }, (_, n) => join(n + 1))
  clock.advance(1000)
  world.people.forEach((p, n) => { Object.assign(p, { x: n * 4, z: 0, told: false }); p.hands.belt = Array(BELT).fill(null); p.bag = Array.from({ length: BAG }, (_, k) => k || n ? null : make('wood', wood)) })
  const wait = (n = 15) => { for (; n > 0; n--) { for (const s of all) if (s.me) s.act({ right: 0, ahead: 0, yaw: 0, pitch: -.7, buttons: 0, slot: 1 }); clock.advance(1000 / TICK) } }
  wait()
  return { clock, world, all, join, wait }
}
const flat = (all: Raised[]) => all.map(({ id, kind, grade, i, h, j, turn }) => [id, kind, grade, i, h, j, turn])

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

test('2万枚あっても、置く所はすぐ決まる', () => {
  const { place, frame } = yard()
  for (let n = 0; n < table.most; n++) frame.add({ ...cell(n % 200 * 3, 1, Math.floor(n / 200) * 3), id: n + 1, kind: 0, grade: 0 })
  const me = man(150, 1.5, 75, 0, -.5), from = performance.now()
  for (let n = 0; n < 50; n++) frame.aim(K('wall'), { ...me, yaw: n }, 0, [])
  assert.ok((performance.now() - from) / 50 < 15 && place.boxes.ray(eyeOf(me), { x: 150, y: .8, z: 60 }) < 1, `${(performance.now() - from) / 50}ミリ秒`)
})
