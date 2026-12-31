// 建てる部品の、立体のマスへのそろえ方。どの場所をふさぎ、何に支えられ、何の隣に置けるか。長さの単位は、ことわりが無ければマス (50cm)。
import table from '#content/pieces.json' with { type: 'json' }
import { ONE, TWO, bolt, hang, type Leaf, type Wings } from './door.ts'
import { curtain, latch, type Lift } from './gate.ts'
import { clasp, lidBox, rungs, type Lid } from './hatch.ts'
import type { Box, Point } from './boxes.ts'
import { CODE_LOCK, ITEMS, KEY_LOCK } from './items.ts'
import { settle, type Thing } from './settle.ts'

export interface Kind { id: string; shape: 'slab' | 'edge' | 'stairs' | 'roof' | 'door' | 'gate' | 'pair' | 'fence'; ground?: boolean; single?: boolean; cost: number; item?: string; grade?: string; lift?: Lift; lid?: Lid; mate?: string[]; tough?: number; long?: number; slope?: number; wings?: Wings; models: (string | null)[] }
export interface Cell { i: number; h: number; j: number; turn: number }      // 西、下、北の角のマスと向き。壁と扉は、turn が偶数なら東西、奇数なら南北の境目
export interface Raised extends Cell { id: number; kind: number; grade: number; hp: number; open: number; lock: number }      // 通信と保存の形。open = 扉の開き方 (door.ts)、lock = 扉の錠 (LOCK)
export interface Piece extends Raised, Thing { firm: number }      // firm = 支えの強さ。frame.ts が決める

export const PIECES = table.list as Kind[]
export const BUILT = PIECES.flatMap((p, n) => p.item ? [] : n)      // ハンマーで選べる部品の番号
export const GRADES = table.grades.map(g => ({ id: g.id, hp: g.hp, times: g.times, rot: g.rot, item: ITEMS.findIndex(i => i.id === g.item), by: `${g.id}_wall` }))      // by = 適正の表の列 (damage.json)
// 置いたときの段階。物として置く部品は、始めから決まっている
export const gradeOf = (kind: number) => Math.max(0, GRADES.findIndex(g => g.id === PIECES[kind]!.grade))
// 戸口にはめて、横に回る扉か。HOST = はまる戸口
const HOST: Partial<Record<Kind['shape'], string>> = { door: 'doorway', pair: 'gateway' }
export const isLeaf = (kind: number) => PIECES[kind]!.shape in HOST
// 開け閉めできて、錠を付けられる部品か
export const isDoor = (kind: number) => isLeaf(kind) || !!PIECES[kind]!.lift || !!PIECES[kind]!.lid || !!PIECES[kind]!.wings
// 地面にじかに立つ、外壁か門か
export const isFence = (kind: number) => PIECES[kind]!.shape === 'fence'
// 横に回る扉の大きさ
export const leafOf = (kind: number): Leaf => { const { wings, shape } = PIECES[kind]!; return wings ? { ...wings, two: true } : shape === 'pair' ? TWO : ONE }
// p が、at に置く部品を支えるか。扉は、同じ所の戸口だけが支える
export const bears = (p: Raised, kind: number, at: Cell) => isLeaf(kind) ? PIECES[p.kind]!.id === HOST[PIECES[kind]!.shape] && p.i === at.i && p.j === at.j : PIECES[p.kind]!.shape !== 'stairs'
export const LOCK = { none: 0, fresh: 1, shut: 2, keyed: 3 } as const      // 錠が無い、番号を決めていない、番号が要る、鍵が要る。番号そのものは、サーバーだけが知る
export const lockItem = (lock: number) => lock === LOCK.keyed ? KEY_LOCK : CODE_LOCK
// 建てた物にする仕事。上げる段階が先に並び、番号を通信で使う
export const JOBS = [...table.grades.slice(1).map(g => g.id), 'raze', 'turn', 'mend']
export const WIDE = 3, TALL = 6, CELL = .5      // 1枚の幅、1階の高さ、1マス (m)
const LOW = 128, HIGH = 512, HALF = 3072, ALL = HALF * 2      // 海の底からの段、高さの段の数、世界の半分の幅
const SIDES = [[WIDE, 0], [-WIDE, 0], [0, WIDE], [0, -WIDE]] as const
export const DOWN = [[0, WIDE], [WIDE, 0], [0, -WIDE], [-WIDE, 0]] as const      // 向きごとの、屋根の低い側

type Corner = [number, number]
const WALL = PIECES.findIndex(p => p.shape === 'edge'), DOOR = PIECES.findIndex(p => p.shape === 'door')
// 壁2枚ぶんの部品を、1枚ずつの壁や扉とみなす
const halves = <T extends Cell>(at: T): T[] => [at, at.turn % 2 ? { ...at, j: at.j + WIDE } : { ...at, i: at.i + WIDE }]
const type = { slab: 0, fill: 1, along: 2, across: 3, alongDoor: 4, acrossDoor: 5, foot: 6, joint: 7, fenceAlong: 8, fenceAcross: 9 }      // 場所の種類。fill = 部屋の中 (高さ3マス)、along = 東西の境目、across = 南北の境目、foot と joint = 柱の付く点 (posts.ts)
export const spot = (t: keyof typeof type, i: number, h: number, j: number) => ((type[t] * HIGH + h + LOW) * ALL + i + HALF) * ALL + j + HALF
const edges = (i: number, h: number, j: number) => [spot('along', i, h, j), spot('along', i, h, j + WIDE), spot('across', i, h, j), spot('across', i + WIDE, h, j)]
// 階段が立つ、2つの部屋の角
const rooms = ({ i, j, turn }: Cell): [Corner, Corner] => [[i, j], turn % 2 ? [i + WIDE, j] : [i, j + WIDE]]
// 壁の両側の部屋の角
const beside = ({ i, j, turn }: Cell): [Corner, Corner] => [[i, j], turn % 2 ? [i - WIDE, j] : [i, j - WIDE]]

// 外壁の両はし。はしどうしで、まっすぐにも直角にもつながる
const tips = (kind: number, { i, j, turn }: Cell): [Corner, Corner] => [[i, j], turn % 2 ? [i, j + PIECES[kind]!.long!] : [i + PIECES[kind]!.long!, j]]
export const inside = ({ i, h, j }: Cell) => [i, h, j].every(Number.isInteger) && Math.abs(i) < HALF - TALL && Math.abs(j) < HALF - TALL && h >= -LOW + TALL && h < HIGH - LOW - TALL * 2

// ふさぐ場所。先頭が自分の場所で、残りは、一緒に置けない物の場所
export function takes(kind: number, at: Cell): number[] {
  const { i, h, j, turn } = at, { shape, lid } = PIECES[kind]!
  if (shape === 'slab') return [spot('slab', i, h, j), ...lid ? [spot('fill', i, h - 5, j), spot('fill', i, h - 2, j)] : []]      // はしごは、下の部屋もふさぐ
  if (shape === 'edge') return [spot(turn % 2 ? 'across' : 'along', i, h, j)]
  if (shape === 'gate' || shape === 'pair') return halves(at).flatMap(c => takes(shape === 'gate' ? WALL : DOOR, c))
  if (shape === 'door') return [spot(turn % 2 ? 'acrossDoor' : 'alongDoor', i, h, j)]
  if (shape === 'fence') return [spot(turn % 2 ? 'fenceAcross' : 'fenceAlong', i, h, j)]
  if (shape === 'roof') return [spot('fill', i, h, j), spot('slab', i, h + 2, j)]
  const [[a, b], [c, d]] = rooms(at)      // 階段は、2部屋の中、その間の境目、上の床
  return [spot('fill', a, h, b), spot('fill', c, h, d), spot('fill', a, h + 3, b), spot('fill', c, h + 3, d), spot(turn % 2 ? 'across' : 'along', c, h, d), spot('slab', a, h + 5, b), spot('slab', c, h + 5, d)]
}

// takes のうち、本当に立っていて、ほかを支える場所。階段と屋根の残りは、ふさいでいるだけ
export const stands = (kind: number, at: Cell) => takes(kind, at).slice(0, PIECES[kind]!.shape === 'gate' ? 2 : 1)

// 支えになる場所と、そこから減る強さ。組ごとにいちばん強い1つを選び、弱い方の組で決まる。土台と外壁は地面が支える
const { up: UP, out: OUT } = table.hold
export type Prop = [key: number, loss: number]
export function props(kind: number, at: Cell): Prop[][] {
  const { i, h, j, turn } = at, { shape, ground } = PIECES[kind]!, up = (k: number): Prop => [k, UP], out = (k: number): Prop => [k, OUT]
  if (ground || shape === 'fence') return []
  if (shape === 'gate') return halves(at).flatMap(c => props(WALL, c))
  if (shape === 'slab') return [[...edges(i, h - 5, j).map(up), ...SIDES.map(([x, z]) => out(spot('slab', i + x, h, j + z)))]]
  if (shape === 'edge') return [[spot(turn % 2 ? 'across' : 'along', i, h - TALL, j), ...beside(at).map(([a, b]) => spot('slab', a, h - 1, b))].map(up)]
  if (isLeaf(kind)) return [[[spot(turn % 2 ? 'across' : 'along', i, h, j), 0]]]
  if (shape === 'stairs') return rooms(at).map(([a, b]) => [up(spot('slab', a, h - 1, b))])
  const [x, z] = DOWN[turn]!
  return [[...[spot('slab', i, h - 1, j), ...edges(i, h - TALL, j)].map(up), ...[spot('fill', i + x, h - 3, j + z), ...SIDES.map(([x, z]) => spot('fill', i + x, h, j + z))].map(out)]]
}
// props の逆。この部品が支えているかもしれない場所
export function rests(kind: number, at: Cell): number[] {
  const { i, h, j, turn } = at, { shape } = PIECES[kind]!, round = (t: 'slab' | 'fill', y: number) => SIDES.map(([x, z]) => spot(t, i + x, y, j + z))
  if (shape === 'gate') return halves(at).flatMap(c => rests(WALL, c))
  if (shape === 'slab') return [...round('slab', h), ...edges(i, h + 1, j), spot('fill', i, h + 1, j), spot('fill', i - WIDE, h + 1, j), spot('fill', i, h + 1, j - WIDE)]
  if (shape === 'edge') return [spot(turn % 2 ? 'across' : 'along', i, h + TALL, j), spot(turn % 2 ? 'acrossDoor' : 'alongDoor', i, h, j), ...beside(at).flatMap(([a, b]) => [spot('slab', a, h + 5, b), spot('fill', a, h + TALL, b)])]
  return shape === 'roof' ? [...round('fill', h), ...round('fill', h + 3)] : []
}

// 部品 from につなげて置ける所。turn = 置く人の向き。壁の表裏は、置く人の側で決める (faced)
export function joins(kind: number, from: Raised, turn: number): Cell[] {
  const { i, h, j } = from, { shape, ground } = PIECES[kind]!, was = PIECES[from.kind]!, put = (x: number, y: number, z: number, t = turn): Cell => ({ i: x, h: y, j: z, turn: t })
  if (shape === 'fence' || was.shape === 'fence') {      // 高さは、地面から決まる (frame.ts)
    const long = PIECES[kind]!.long!
    return shape === was.shape ? tips(from.kind, from).flatMap(([a, b]) => [put(a, h, b, 0), put(a - long, h, b, 0), put(a, h, b, 1), put(a, h, b - long, 1)]) : []
  }
  const round = (y: number) => SIDES.map(([x, z]) => put(i + x, y, j + z))
  if (shape === 'pair') return was.id === HOST.pair ? [put(i, h, j, from.turn % 2)] : []
  if (was.shape === 'gate') return halves(from).flatMap(c => joins(kind, { ...c, kind: WALL }, turn))
  if (shape === 'gate') return joins(WALL, from, turn).flatMap(c => [c, c.turn % 2 ? { ...c, j: c.j - WIDE } : { ...c, i: c.i - WIDE }])
  if (ground) return was.ground ? [h, h + TALL, h - TALL].flatMap(round) : []      // 坂では、1階ずらせる
  if (was.shape === 'slab') {
    if (shape === 'slab') return round(h)
    if (shape === 'edge') return [put(i, h + 1, j, 0), put(i, h + 1, j + WIDE, 0), put(i, h + 1, j, 1), put(i + WIDE, h + 1, j, 1)]
    if (shape === 'roof') return [put(i, h + 1, j)]
    return [put(i, h + 1, j), turn % 2 ? put(i - WIDE, h + 1, j) : put(i, h + 1, j - WIDE)]
  }
  if (shape === 'door') return was.id === 'doorway' ? [put(i, h, j, from.turn % 2)] : []
  if (was.shape === 'edge') {
    if (shape === 'edge') return [put(i, h + TALL, j, from.turn % 2)]
    return shape === 'stairs' ? [] : beside(from).map(([a, b]) => put(a, h + (shape === 'slab' ? 5 : TALL), b))
  }
  if (was.shape !== 'roof' || shape !== 'roof') return []
  const [x, z] = DOWN[turn]!
  return [...round(h), put(i - x, h + 3, j - z)]
}

// 真ん中の縦の線 (m)
export function middle(kind: number, { i, h, j, turn }: Cell) {
  const { shape, long } = PIECES[kind]!, odd = turn % 2 > 0, half = long ? long / 2 : shape === 'gate' || shape === 'pair' ? WIDE : WIDE / 2, edge = ['edge', 'gate', 'fence'].includes(shape) || isLeaf(kind)
  const x = edge && odd ? 0 : shape === 'stairs' && odd ? WIDE : half, z = edge && !odd ? 0 : shape === 'stairs' && !odd ? WIDE : half
  return { x: (i + x) * CELL, z: (j + z) * CELL, low: h * CELL, high: (h + { slab: 1, edge: TALL, stairs: TALL, roof: 3, door: 4, gate: TALL, pair: 4, fence: TALL * 2 }[shape]) * CELL }
}

export const center = (kind: number, at: Cell) => { const { x, z, low } = middle(kind, at); return { x, y: low, z } }

// 同じ家のマスにそろうか。外壁は、はしを合わせて直角につなぐ物だけ。そろう物どうしは takes だけで分かり、そろわない物は当たりの箱で比べる
export function aligned(a: Raised, b: Raised) {
  if (isFence(a.kind) || isFence(b.kind)) return isFence(a.kind) && isFence(b.kind) && (a.turn + b.turn) % 2 > 0 && tips(a.kind, a).some(p => tips(b.kind, b).some(q => p[0] === q[0] && p[1] === q[1]))
  const floor = ({ kind, h }: Raised) => PIECES[kind]!.shape === 'slab' ? h : h - 1, step = [a, b].some(p => PIECES[p.kind]!.shape === 'roof') ? 3 : TALL
  return (a.i - b.i) % WIDE === 0 && (a.j - b.j) % WIDE === 0 && (floor(a) - floor(b)) % step === 0
}

const around = (h: ReturnType<typeof hang>) => { const far = (k: 'low' | 'high', pick: typeof Math.min) => [0, 1, 2].map(n => pick(...h.boxes.map(b => b[k][n]!))) as Box['low']; return { ...h, outer: { low: far('low', Math.min), high: far('high', Math.max) } } }
// 形と、当たりの箱
export function pieceOf({ id, kind, grade, hp, open, lock, i, h, j, turn }: Raised): Piece {
  const { shape, models, lift, lid, wings } = PIECES[kind]!, model = models[grade] ?? models[0]!, own = { id, kind, grade, hp, open, lock, i, h, j, turn, firm: 0 }, off = shape === 'fence' ? 1 : shape === 'edge' || shape === 'gate' ? .5 : 0, odd = turn % 2
  const { drop: _, ...thing } = isLeaf(kind) ? { ...around(hang(center(kind, own), turn, open, leafOf(kind))), model, y: h * CELL, drop: 0 } : settle(model, i - (odd ? off : 0), j - (odd ? 0 : off), turn, () => h * CELL), piece = { ...thing, ...own }
  if (lift && !open) piece.boxes = [...piece.boxes, curtain(lift, piece, turn)]
  if (wings) piece.boxes = [...piece.boxes, ...hang(piece, turn, open, leafOf(kind)).boxes]
  if (lid) piece.boxes = [...piece.boxes, lidBox(lid, piece, turn, open > 0), rungs(lid, piece, turn)]
  for (const b of piece.boxes) b.of = piece
  return piece
}

// 扉の、錠の真ん中
export const boltOf = (p: Piece): Point => { const { lift, lid, wings } = PIECES[p.kind]!, part = +(p.open > 0); return wings ? bolt({ ...p, ...hang(p, p.turn, p.open, leafOf(p.kind)) }, wings.lock) : lift ? latch(lift, p, p.turn, part) : lid ? clasp(lid, p, p.turn, part) : bolt(p) }

// 傷の無いときのHP
export const fullOf = (kind: number, grade: number) => (GRADES[grade]?.hp ?? 0) * (PIECES[kind]?.tough ?? 1)
// HPの残り (0〜255)。画面とサーバーが同じ値で材料を数える
export const FULL = 255
const TINY = 1e-6
export const partOf = (hp: number, full: number) => Math.max(0, Math.min(FULL, Math.ceil(hp / full * FULL - TINY)))
export const leftOf = ({ kind, grade, hp }: Raised) => partOf(hp, fullOf(kind, grade))
// 残り (1〜255) から、見せるHP。いちばん少ないと1
export const seenHp = (left: number, full: number) => Math.round(1 + (left - 1) / (FULL - 1) * (full - 1))
export const hpOf = (kind: number, grade: number, left: number) => fullOf(kind, grade) * left / FULL
// 建てるか、段階を上げる材料
export const priceOf = (kind: number, grade: number) => ({ item: GRADES[grade]!.item, count: PIECES[kind]!.cost * GRADES[grade]!.times })
// 仕事の材料。することが無ければ null。錠の付いた扉は、外すまで壊せない。物として置いた部品は、直してからでないと外せず、上げられない。回せるかは、frame.ts が見る
export function jobOf(p: Raised, job: number): { item: number; count: number } | null {
  const { item: laid, models } = PIECES[p.kind]!, name = JOBS[job], left = leftOf(p), { item, count } = priceOf(p.kind, p.grade)
  if (name === 'raze' && (p.lock || laid && left < FULL)) return null
  if (name === 'raze' || name === 'turn') return { item, count: 0 }
  if (name === 'mend') return left < FULL ? { item, count: Math.ceil(count * table.mend * (1 - left / FULL)) } : null
  return name && !laid && job + 1 > p.grade && models[job + 1] !== null ? priceOf(p.kind, job + 1) : null
}
