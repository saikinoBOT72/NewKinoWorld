// 建てた部品と、扉の錠と、自動で付く柱を描く。同じ形はまとめて1回で描き、見える物だけ、遠いほど軽い形にする。少し離れた家は、1軒を1つの塊 (lump.ts) にする。
import { Box3, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Frustum, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, type PerspectiveCamera, Sphere, Vector3 } from 'three'
import pieces from '#content/pieces.json' with { type: 'json' }
import { SWING, hang, mateOf } from '#shared/door.ts'
import { latch, rolled } from '#shared/gate.ts'
import type { Frame } from '#shared/frame.ts'
import { TILT, clasp, flat, hinge } from '#shared/hatch.ts'
import { CODE_LOCK, ITEMS, KEY_LOCK } from '#shared/items.ts'
import { PIECES, isLeaf, leafOf, lockItem, type Piece } from '#shared/piece.ts'
import type { Post } from '#shared/posts.ts'
import { ROW, type Form } from './lump.ts'
import type { Ask, Made } from './lumper.ts'
import type { Shape } from './shapes.ts'
import { Village, type House } from './village.ts'

const LOCKS = [CODE_LOCK, KEY_LOCK].map(n => ITEMS[n]!.model!)
const ROOM = 64, TINY = .004, FAST = 11, SLOW = 3.5, STILL = .01, LEAF = 65536      // 始めに空けておく数、描かない小ささ (1m先での m)、扉の速さ、巻き上げる幕の速さ、止まったとみなす角度、幕とふたと右の扉の key に足す数 (門の右の扉は2倍)
const ROUGH = [.03, .088], LEAK = 20, AWAY = 60, BUSY = 4      // 近めと遠くの塊の、形のずれ (軽い形の1段目と2段目)、影も塊にする遠さ (m。近いと、家の中に光がもれる)、近めの塊を捨てる遠さ (m)、一度に頼む数
interface Lump { body: Mesh; dark: Mesh }
interface Kind { form: number; shape: Shape; ball: Sphere; room: number; lods: InstancedMesh[]; dark: InstancedMesh | null }      // room = 今の入れ物に入る数、dark = 影だけの形、form = 塊にするときの番号 (錠は入れないので -1)
interface One { house?: House<One>; key: number; piece: Piece | Post & { turn?: undefined; open?: undefined; kind?: undefined }; kind: Kind; angle: number; matrix: Matrix4; ball: Sphere }      // key = 部品の番号で、錠なら負、幕かふたか右の扉か門の扉なら LEAF から、柱なら場所、angle = 今の扉の開きで、幕とふたなら、開いた割合

export class Homes {
  group = new Group()
  #kinds = new Map<string, Kind>()
  #all = new Map<number, One>()
  #had: object | null = null
  #moving = new Set<One>()      // 動いている扉
  #village = new Village<One>()
  #lumps = new Map<House<One>, (Lump | undefined)[]>()      // できた塊。近め、遠く
  #asked = new Map<number, { house: House<One>; level: number }>()      // 作っている塊
  #count = 0
  #worker: Worker | null = null
  #eye = new Vector3()
  #last = 0
  #view = new Frustum()
  #material: Material
  #black = new MeshBasicMaterial({ side: DoubleSide })

  constructor(shapes: Record<string, Shape>, material: Material) {
    this.#material = material
    for (const [name, shape] of Object.entries(shapes)) {
      if (!name.startsWith('building_') && !LOCKS.includes(name)) continue
      const box = new Box3().setFromBufferAttribute(shape.lods[0]!.attributes.position as never)
      this.#kinds.set(name, { form: name.startsWith('building_') ? this.#kinds.size : -1, shape, ball: box.getBoundingSphere(new Sphere()), room: 0, lods: [], dark: null })
    }
  }

  // 変わっているか、扉が動き終われば true (影を描き直す)。raised = 部品の様子の版 (session.ts)
  sync(frame: Frame, raised: object): boolean {
    const still = this.#swing()
    if (raised === this.#had) return still
    this.#had = raised
    const was = this.#all, count = new Map<Kind, number>()
    this.#all = new Map()
    const list: [number, string, One['piece']][] = [...frame.posts.all].map(([key, p]) => [key, p.name, p])
    for (const p of frame.all) { const { lift, lid, mate, wings } = PIECES[p.kind]!, leaf = (lift ?? lid)?.leaf ?? mate?.[p.grade]; list.push([p.id, p.model, p]); if (leaf) list.push([p.id + LEAF, leaf, p]); wings?.leaves.forEach((m, n) => list.push([p.id + LEAF * (n + 1), m, p])); if (p.lock) list.push([-p.id, ITEMS[lockItem(p.lock)]!.model!, p]) }
    for (const [key, model, piece] of list) {
      const kind = this.#kinds.get(model)!, old = was.get(key) ?? (key < 0 ? was.get(isLeaf(piece.kind!) ? -key : LEAF - key) : undefined)      // 付けたばかりの錠は、扉の今の開きに合わせる
      count.set(kind, (count.get(kind) ?? 0) + 1)
      if (old?.piece === piece && old.key === key) { this.#all.set(key, old); continue }
      const goal = goalOf(key, piece), one = { key, piece, kind, angle: old && old.piece.turn === piece.turn ? old.angle : goal, matrix: new Matrix4(), ball: new Sphere() }
      pose(one)
      this.#all.set(key, one)
      if (one.angle !== goal) this.#moving.add(one)
    }
    for (const o of this.#moving) if (this.#all.get(o.key) !== o) this.#moving.delete(o)
    for (const [kind, n] of count) if (n > kind.room) this.#grow(kind, n)
    const lost = this.#village.change([...this.#all.values()].filter(o => !o.house), [...was].flatMap(([key, o]) => this.#all.get(key) === o ? [] : [o]))
    for (const [id, { house }] of this.#asked) if (lost.has(house)) this.#asked.delete(id)
    for (const h of lost) { this.#toss(h, 0); this.#toss(h, 1); this.#lumps.delete(h) }
    return true
  }

  // その扉が、いま回っている角度
  angleOf(id: number) { return this.#all.get(id)?.angle ?? 0 }
  // 扉を少しずつ動かす。どれかが止まれば true
  #swing() {
    const now = performance.now(), dt = Math.min(.1, (now - this.#last) / 1000)
    let still = false
    this.#last = now
    for (const o of this.#moving) {
      const goal = goalOf(o.key, o.piece)
      o.angle += (goal - o.angle) * (1 - Math.exp(-(liftOf(o.piece) || wingsOf(o.piece) ? SLOW : FAST) * dt))
      if (Math.abs(goal - o.angle) < STILL) { o.angle = goal; this.#moving.delete(o); still = true }
      pose(o)
    }
    return still
  }

  // 入れ物を大きくする
  #grow(kind: Kind, need: number) {
    for (const m of [...kind.lods, ...kind.dark ? [kind.dark] : []]) { this.group.remove(m); m.dispose() }
    kind.room = Math.max(ROOM, need * 2)
    const make = (g: BufferGeometry, material: Material) => {
      const m = new InstancedMesh(g, material, kind.room)
      m.frustumCulled = m.matrixAutoUpdate = false
      m.count = 0
      m.instanceMatrix.setUsage(DynamicDrawUsage)
      this.group.add(m)
      return m
    }
    kind.lods = kind.shape.lods.map(g => { const m = make(g, this.#material); m.receiveShadow = true; return m })
    kind.dark = make(kind.shape.lods[0]!, this.#black)
    kind.dark.castShadow = true
    kind.dark.layers.set(1)
  }

  #toss(house: House<One>, level: number) {
    const all = this.#lumps.get(house), l = all?.[level]
    if (!l) return
    this.group.remove(l.body, l.dark)
    l.body.geometry.dispose()
    all[level] = undefined
  }

  // 家の塊を、裏側に頼む。できるまでは、細かい方で描く
  #ask(house: House<One>, level: number) {
    if (this.#asked.size >= BUSY || [...this.#asked.values()].some(a => a.house === house && a.level === level) || house.ones.some(o => this.#moving.has(o))) return
    if (!this.#worker) {
      const forms = [1, 2].map(n => [...this.#kinds.values()].map(({ shape: { lods } }): Form => { const { attributes: { position, normal, uv }, index } = lods[n] ?? lods.at(-1)!; return { pos: position!.array as Float32Array, normal: normal!.array as Int8Array, uv: uv!.array as Float32Array, index: index!.array } }))
      this.#worker = new Worker(new URL('./lumper.ts', import.meta.url), { type: 'module' })
      this.#worker.onmessage = ({ data }: MessageEvent<Made>) => this.#made(data)
      this.#worker.postMessage({ forms } satisfies Ask)
    }
    const rows = new Float32Array(house.ones.flatMap(({ key, piece, kind: { form }, matrix: { elements: e } }) => form < 0 || piece.open && isFold(key, piece) ? [] : [form, e[0]!, e[8]!, e[12]!, e[13]!, e[14]!]))
    if (rows.length < ROW * 2) return
    this.#asked.set(++this.#count, { house, level })
    this.#worker.postMessage({ id: this.#count, level, rows } satisfies Ask)
  }
  #made({ id, form }: Made) {
    const asked = this.#asked.get(id), g = new BufferGeometry()
    if (!asked) return      // 作っている間に替わった
    this.#asked.delete(id)
    g.setAttribute('position', new BufferAttribute(form.pos, 3))
    g.setAttribute('normal', new BufferAttribute(form.normal, 4, true))
    g.setAttribute('uv', new BufferAttribute(form.uv, 2))
    g.setIndex(new BufferAttribute(form.index as Uint32Array, 1))
    const body = new Mesh(g, this.#material), dark = new Mesh(g, this.#black)
    for (const m of [body, dark]) m.frustumCulled = m.matrixAutoUpdate = m.visible = false
    body.receiveShadow = dark.castShadow = true
    dark.layers.set(1)
    this.group.add(body, dark)
    const all = this.#lumps.get(asked.house) ?? []
    all[asked.level] = { body, dark }
    this.#lumps.set(asked.house, all)
  }

  // 影を落とす物を選び直す。rough = 影の形に許すずれ (m)
  shade(rough: number, inside: (ball: Sphere) => boolean) {
    const kinds = [...this.#kinds.values()]
    for (const { dark, shape: { lods, error } } of kinds) if (dark) { dark.count = 0; dark.geometry = lods[error.filter(e => e <= rough).length]! }
    for (const h of this.#village.all) {
      const near = inside(h.ball), all = this.#lumps.get(h) ?? [], lump = all[1] ?? all[0], whole = !!lump && h.box.distanceToPoint(this.#eye) > LEAK
      for (const l of all) if (l) l.dark.visible = l === lump && near && whole
      if (near && !whole) for (const { kind: { dark }, ball, matrix } of h.ones) if (inside(ball)) dark!.setMatrixAt(dark!.count++, matrix)
    }
    for (const { dark } of kinds) if (dark) { dark.visible = dark.count > 0; dark.instanceMatrix.needsUpdate = true }
  }

  // sloppy = 1m先で何mの形のずれまで許すか、zoom = 狙って狭めた分
  update(camera: PerspectiveCamera, sloppy: number, zoom: number) {
    if (!this.group.children.length) return
    camera.updateMatrixWorld()
    this.#view.setFromProjectionMatrix(SCREEN.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const kinds = [...this.#kinds.values()]
    for (const { lods } of kinds) for (const m of lods) m.count = 0
    this.#eye.copy(camera.position)
    for (const h of this.#village.all) {
      const all = this.#lumps.get(h) ?? [], seen = this.#view.intersectsSphere(h.ball), far = h.box.distanceToPoint(camera.position), level = ROUGH.filter(r => far * sloppy > r).length - 1, lump = seen && level >= 0 ? all[level] ?? all[0] : undefined
      for (const l of all) if (l) l.body.visible = l === lump
      if (seen && level >= 0 && !all[level]) this.#ask(h, level)
      if (seen && !lump) this.#pick(h.ones, camera, sloppy, zoom)
      if (all[0] && far > AWAY) this.#toss(h, 0)
    }
    for (const { lods } of kinds) for (const m of lods) {
      m.visible = m.count > 0
      if (!m.visible) continue
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, m.count * 16)
      m.instanceMatrix.needsUpdate = true
    }
  }
  // 1つずつ描く物と、その細かさを選ぶ
  #pick(ones: One[], camera: PerspectiveCamera, sloppy: number, zoom: number) {
    for (const { kind: { shape: { error }, lods }, ball, matrix } of ones) {
      const far = Math.max(1, ball.center.distanceTo(camera.position) - ball.radius)
      if (ball.radius < TINY * zoom * far || !this.#view.intersectsSphere(ball)) continue
      let n = 0
      while (n < error.length && error[n]! <= sloppy * far) n++
      const m = lods[n]!
      matrix.toArray(m.instanceMatrix.array, m.count++ * 16)
    }
  }
}
const SCREEN = new Matrix4(), TIP = new Matrix4(), SCALE = new Vector3(), BOLT = new Matrix4().makeTranslation(pieces.lock.at[0]!, pieces.lock.at[1]!, 0)
const liftOf = ({ kind }: One['piece']) => kind === undefined ? undefined : PIECES[kind]!.lift
const lidOf = ({ kind }: One['piece']) => kind === undefined ? undefined : PIECES[kind]!.lid
const wingsOf = ({ kind }: One['piece']) => kind === undefined ? undefined : PIECES[kind]!.wings
// 止まる所。門の枠は動かない。巻き上げる扉と床の戸は、枠は動かず、幕かふたと、錠が動く
const goalOf = (key: number, p: One['piece']) => liftOf(p) || lidOf(p) ? +(p.open! > 0 && key !== (p as Piece).id) : wingsOf(p) && key === (p as Piece).id ? 0 : SWING[isMate(key, p) ? mateOf(p as Piece).open : p.open ?? 0]!
// 2枚扉の右の扉か、開くと塊に入れない幕かふたか
const isMate = (key: number, p: One['piece']) => p.kind !== undefined && (wingsOf(p) ? key === (p as Piece).id + LEAF * 2 : isLeaf(p.kind) && key === (p as Piece).id + LEAF)
const isFold = (key: number, p: One['piece']) => key === (p as Piece).id + LEAF && !isMate(key, p) && !wingsOf(p)
function pose({ key, piece, kind, angle, matrix, ball }: One) {
  const { y, turn = 0 } = piece, lift = liftOf(piece), lid = lidOf(piece), wings = wingsOf(piece), side = turn * Math.PI / 2
  if (wings && key !== (piece as Piece).id) {
    const left = { ...piece as Piece, ...hang(piece, turn, 0, leafOf(piece.kind!)) }, at = isMate(key, piece) ? mateOf(left, wings) : left
    matrix.makeRotationY(side + angle).setPosition(at.x, y, at.z)
    if (key < 0) matrix.multiply(TIP.makeTranslation(wings.lock[0]!, wings.lock[1]!, wings.lock[2]!))
    return void ball.copy(kind.ball).applyMatrix4(matrix)
  }
  if (lid && key !== (piece as Piece).id) {
    const at = key < 0 ? clasp(lid, piece, turn, angle) : hinge(lid, piece, turn)
    matrix.makeRotationY(side).multiply(TIP.makeRotationX(key < 0 ? flat(angle) : angle * TILT)).setPosition(at.x, at.y, at.z)
    return void ball.copy(kind.ball).applyMatrix4(matrix)
  }
  const at = lift && key < 0 ? latch(lift, piece, turn, angle) : isMate(key, piece) ? { ...mateOf(piece as Piece), y } : piece, leaf = lift && key === (piece as Piece).id + LEAF
  matrix.makeRotationY(side + (lift ? 0 : angle)).setPosition(at.x, leaf ? y + lift.top : at.y, at.z)
  if (leaf) matrix.scale(SCALE.set(1, rolled(angle), 1))
  if (key < 0 && !lift) matrix.multiply(BOLT)
  ball.copy(kind.ball).applyMatrix4(matrix)
}
