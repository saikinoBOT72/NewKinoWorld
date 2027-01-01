// 描画。時刻の光 (day.ts)、火と灯りと銃口の光 (lamps.ts、carried.ts)、影 (sun.ts)、空と霧 (air.ts)、海 (sea.ts)、島の地面 (ground.ts)、草と小石 (cover.ts)、足もとの飾り (adorn.ts)、木と岩 (wild.ts)、落ちている物 (litter.ts)、置いた施設 (sites.ts)、建てた物 (homes.ts)、人 (people.ts)、釣り糸 (casts.ts)、電線 (cables.ts)、雨と砂ぼこり (fall.ts)、弾 (flying.ts)、手の武器 (gun.ts)。
import { CircleGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer, ACESFilmicToneMapping, Group, type Object3D } from 'three'
import { WEAPONS, toolOf, weaponOf } from '#shared/hands.ts'
import type { Cast } from '#shared/fish.ts'
import type { Node } from '#shared/gather.ts'
import type { Point } from '#shared/boxes.ts'
import type { Land } from '#shared/land.ts'
import type { Loose } from '#shared/loose.ts'
import type { Place } from '#shared/move.ts'
import type { Me, Person, Shot } from '#shared/protocol.ts'
import type { Thing } from '#shared/settle.ts'
import type { Store } from '#shared/store.ts'
import type { Wire } from '#shared/wire.ts'
import type { Adorn } from './adorn.ts'
import { FAR, clock, fog, makeSky } from './air.ts'
import { Cables, type Hint } from './cables.ts'
import { carried } from './carried.ts'
import type { Casts } from './casts.ts'
import { Cover } from './cover.ts'
import { MIST, skylight } from './day.ts'
import { Fall } from './fall.ts'
import { BARK, Flying, RUST, STONE, type Ears } from './flying.ts'
import { makeGrain } from './grain.ts'
import { Ground } from './ground.ts'
import { Gun } from './gun.ts'
import type { Homes } from './homes.ts'
import { drawIcons } from './icons.ts'
import { Lamps } from './lamps.ts'
import type { Litter } from './litter.ts'
import { palm, shaftOf, type Model } from './models.ts'
import { paint } from './paint.ts'
import { makeSea } from './sea.ts'
import { Wild } from './wild.ts'
import { People } from './people.ts'
import { onSettings, settings } from './settings.ts'
import type { Frame } from '#shared/frame.ts'
import { Plan } from './plan.ts'
import { Signs } from './signs.ts'
import { doorOf } from '#shared/opener.ts'
import type { Sites } from './sites.ts'
import { Spot } from './spot.ts'
import { Sun } from './sun.ts'

const FOV = 60, SLOPPY = .0045      // 形のずれを許す細かさ (1m先での m)。画質で変えると見え方に差が出るので、全員同じ
const MUZZLES = [[.03, .02, -.64], [0, .066, -.602], [0, .062, -.615]]      // モデルの Socket_Muzzle
// 画質 (低、中、高)。スマホは実物の細かさに対する割合、PCは短い方の画素数。変えるのは画素だけで、霧も形も同じ
const FINE = [.45, .65, .85], SHORT = [720, 900, 1080]
const PHONE = matchMedia('(pointer: coarse)').matches

export class View {
  #renderer: WebGLRenderer
  #scene = new Scene()
  #camera = new PerspectiveCamera(FOV, 1, .1, FAR)
  #ground: Ground
  #cover: Cover
  #adorn: Adorn
  #sea: Group
  #wild: Wild
  #litter: Litter
  #sites: Sites
  #homes: Homes
  #casts: Casts
  #cables: Cables
  #sun = new Sun()
  #lamps = new Lamps()
  #people: People
  #flying: Flying
  #gun: Gun
  #fall: Fall
  signs = new Signs()      // 看板の絵
  spot = new Spot()
  plan = new Plan()
  icons: HTMLCanvasElement[]      // 武器と道具、材料の順
  load = ''      // 描いた回数と三角形
  aim = 0       // 狙いぐあい (0〜1)
  zoom = 1      // 狙って狭めた分 (見回す速さに使う)

  constructor(canvas: HTMLCanvasElement, land: Land, place: Place & { things: Thing[] }, models: Model[], goods: Model[], foods: Model[], lights: Model[], body: Object3D, adorn: Adorn, wild: Wild, litter: Litter, sites: Sites, homes: Homes, casts: Casts) {
    this.#renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.#renderer.toneMapping = ACESFilmicToneMapping
    this.#renderer.shadowMap.enabled = true
    const sharp = Math.min(4, this.#renderer.capabilities.getMaxAnisotropy()), grain = makeGrain(), { material, ways } = paint(land, place.things, grain, sharp)
    this.#ground = new Ground(land, material)
    this.#cover = new Cover(land, place)
    this.#adorn = adorn
    const { sea, ponds } = makeSea(land, ways, grain)
    this.#sea = sea
    this.#wild = wild
    this.#litter = litter
    this.#sites = sites
    this.#homes = homes
    this.#casts = casts
    this.#cables = new Cables(land)
    this.icons = drawIcons(this.#renderer, models, goods)
    const held = [...models, ...foods.map(palm), ...lights]      // 絵を描いたあとで、手に持つ形にする
    this.#people = new People(held, body)
    this.#flying = new Flying(place, shaftOf(models[0]!))
    this.#gun = new Gun(held, MUZZLES, new Mesh(new CircleGeometry(.07, 7), new MeshBasicMaterial({ color: 0xffe08a })))
    this.#gun.scene.add(...this.#lamps.hands, this.#lamps.spill)
    this.#fall = new Fall(place)
    this.#scene.fog = fog
    this.#scene.add(this.#sun.light, skylight(2.5), ...this.#lamps.lights, ...this.#lamps.beams.flatMap(b => [b, b.target]), this.#lamps.burst, makeSky(grain), sea, ponds, this.#ground.group, this.#cover.group, adorn.group, wild.group, litter.group, sites.group, homes.group, this.signs.group, this.plan.group, this.#people.group, this.#flying.group, casts.group, this.#cables.group, this.#fall.group, this.spot.sprite)
    sites.doorOf = s => { const p = doorOf(s, place); return p && { p, angle: homes.angleOf(p.id) } }
    wild.onLand = (foot, top) => { for (let k = .15; k < 1; k += .12) { const x = foot.x + (top.x - foot.x) * k, z = foot.z + (top.z - foot.z) * k; this.#flying.puff(x, land.height(x, z), z, 6) } }
    this.#camera.rotation.order = 'YXZ'
    const fit = () => {
      this.#renderer.setPixelRatio(PHONE ? devicePixelRatio * FINE[settings.quality]! : Math.min(devicePixelRatio, SHORT[settings.quality]! / Math.min(innerWidth, innerHeight)))
      this.#renderer.setSize(innerWidth, innerHeight, false)
      for (const c of [this.#camera, this.#gun.camera]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix() }
    }
    addEventListener('resize', fit)
    let now = -1
    onSettings(() => { if (now !== settings.quality) { now = settings.quality; fit() } })
  }

  // 自分の弾は手の銃口から、ほかの人の弾はその人の銃口のあたりから出す
  fire(shot: Shot, owner: number, mine: boolean) {
    if (mine) this.#gun.fire(shot.weapon)
    const off = mine ? this.#myMuzzle() : OFF.set(-Math.sin(shot.yaw) * .8, -.25, -Math.cos(shot.yaw) * .8)
    this.#flying.add(shot, owner, off)
    if (!WEAPONS[shot.weapon]!.draw) this.#lamps.flash(off.clone().add(shot))
  }

  set ears(e: Ears) { this.#flying.ears = e }

  // 道具が当たった。かけらが飛ぶ
  chip({ x, y, z }: Point, by: string, count: number) { this.#flying.puff(x, y, z, count, by === 'wood' ? BARK : by === 'drum' ? RUST : STONE) }
  // 木と岩の形が替わった。木は倒れ、ドラム缶は飛び散る
  change({ stages, stage, kind }: Node, yaw: number) {
    const { x, y, z } = stages[0]!
    if (stage && (kind.by === 'rock' || kind.by === 'drum')) this.chip({ x, y: y + .4, z }, kind.by, 24)
    if (kind.by === 'wood' && !stages[stage]) this.#wild.fell(stages[0]!, yaw)
    this.#sun.again()
  }

  // 漁る箱が、空になって消えたか、戻った
  vanish({ x, y, z, off }: Store) { if (off) this.chip({ x, y: y + .3, z }, 'wood', 12); this.#sun.again() }

  // 施設と線と、建てた物が替わった。hint = つなぐ途中の線
  build(all: Store[], built: object, frame: Frame, raised: object, wires: Wire[]) { this.#cables.sync(all, built, wires); this.#cover.sync(built, raised); this.#adorn.sync(built, raised); if ([this.#sites.sync(all, built), this.#homes.sync(frame, raised)].some(Boolean)) this.#sun.again() }

  hint(h: Hint | null) { this.#cables.hint(h) }

  draw(eye: { x: number; y: number; z: number }, look: { yaw: number; pitch: number }, me: Me, buttons: number, people: Person[], loose: Iterable<Loose>, casts: Cast[], id: number, dt: number) {
    const camera = this.#camera
    this.#people.update(people, casts)
    camera.position.set(eye.x, eye.y, eye.z)
    this.#litter.update(loose, camera.position, performance.now())
    camera.rotation.set(look.pitch, look.yaw, 0)
    const aim = this.#gun.update(me, camera.quaternion, buttons, dt, casts.find(c => c.id === id)), narrow = Math.tan((WEAPONS[weaponOf(me.hands)]?.fov ?? FOV) * Math.PI / 360) / Math.tan(FOV * Math.PI / 360)
    this.aim = aim
    this.#zoom(1 + (narrow - 1) * aim)
    this.#flying.update(dt, people, loose)
    this.#casts.update(casts, n => n === id ? this.#myMuzzle().clone().add(camera.position) : this.#people.tip(n), camera.position, performance.now())
    this.spot.update(camera.position, toolOf(me.hands)?.build === false, dt)
    this.#world(dt, carried(me, eye, look, people))
    this.#renderer.autoClear = false
    this.#renderer.clearDepth()
    this.#renderer.render(this.#gun.scene, this.#gun.camera)
  }

  // 始めの画面の後ろ。人と武器は出さない
  scenery(x: number, y: number, z: number, yaw: number) {
    this.#people.update([])
    this.#litter.update([], this.#camera.position, 0)
    this.#camera.position.set(x, y, z)
    this.#camera.rotation.set(-.06, yaw, 0)
    this.#zoom(1)
    this.spot.update(this.#camera.position, false, 0)
    this.plan.show(null)
    this.hint(null)
    this.#world(0, { fires: [], beams: [] })
  }

  // 画面の一部に、別の場面を重ねる
  over({ scene, camera, box }: { scene: Scene; camera: PerspectiveCamera; box: HTMLElement }) {
    const { left, bottom, width, height } = box.getBoundingClientRect()
    if (!width) return
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    this.#renderer.autoClear = false
    this.#renderer.clearDepth()
    this.#renderer.setViewport(left, innerHeight - bottom, width, height)
    this.#renderer.render(scene, camera)
    this.#renderer.setViewport(0, 0, innerWidth, innerHeight)
  }

  // 手の武器は画角の違うカメラで描くので、画面で銃口と重なる所に直す
  #myMuzzle() {
    const turn = this.#camera.quaternion, wide = Math.tan(FOV * Math.PI / 360) * this.zoom / Math.tan(this.#gun.camera.fov * Math.PI / 360)
    OFF.copy(this.#gun.muzzle).applyQuaternion(BACK.copy(turn).invert())
    OFF.x *= wide
    OFF.y *= wide
    return OFF.applyQuaternion(turn)
  }
  #zoom(zoom: number) {
    this.zoom = zoom
    this.#camera.zoom = 1 / zoom
    this.#camera.updateProjectionMatrix()
  }
  // held = 人が手に持つ灯り
  #world(dt: number, held: ReturnType<typeof carried>) {
    const camera = this.#camera, sloppy = SLOPPY * this.zoom
    clock.value = performance.now() / 1000 % 3600
    fog.density = MIST.value
    this.#fall.update(camera.position, performance.now() / 1000)
    this.#sea.position.set(camera.position.x, 0, camera.position.z)
    this.#ground.update(camera.position, sloppy)
    this.#cover.update(camera.position)
    this.#sites.update(camera.position, performance.now())
    this.signs.update(camera.position)
    this.#lamps.update([...held.fires, ...this.#sites.fires], camera.position, performance.now(), dt, held.beams)
    this.#adorn.update(camera, sloppy / 2)
    this.#sun.update(camera.position, [this.#adorn, this.#wild, this.#homes])
    this.#wild.update(camera, sloppy / 2, this.zoom, dt)
    this.#homes.update(camera, sloppy / 2, this.zoom)
    this.#renderer.autoClear = true
    this.#renderer.render(this.#scene, camera)
    const { calls, triangles } = this.#renderer.info.render
    this.load = `${calls} ${triangles}`
  }
}
const OFF = new Vector3(), BACK = new Quaternion()
