// 描画。空、光、海、島の地面 (ground.ts)、木と岩 (wild.ts)、人 (people.ts)、弾 (flying.ts)、手の武器 (gun.ts)。
import { CircleGeometry, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer, ACESFilmicToneMapping, Group } from 'three'
import { WEAPONS, weaponOf } from '#shared/hands.ts'
import type { Land } from '#shared/land.ts'
import type { Place } from '#shared/move.ts'
import type { Me, Person, Shot } from '#shared/protocol.ts'
import { Flying } from './flying.ts'
import { Ground } from './ground.ts'
import { Gun } from './gun.ts'
import { drawIcons } from './icons.ts'
import type { Model } from './models.ts'
import { Wild } from './wild.ts'
import { People } from './people.ts'
import { onSettings, settings } from './settings.ts'

const SKY = 0xb9c4c4, FOV = 70
const MUZZLES = [[.03, .02, -.64], [0, .066, -.602], [0, .062, -.615]]      // モデルの Socket_Muzzle
// 画質 (低、中、高)。スマホは実物の細かさに対する割合、PCは短い方の画素数。見える距離は変えない
const FINE = [.45, .65, .85], SHORT = [720, 900, 1080]
const PHONE = matchMedia('(pointer: coarse)').matches

export class View {
  #renderer: WebGLRenderer
  #scene = new Scene()
  #camera = new PerspectiveCamera(FOV, 1, .1, 4000)
  #ground: Ground
  #wild: Wild
  #people: People
  #flying: Flying
  #gun: Gun
  icons: HTMLCanvasElement[]
  load = ''      // 描いた回数と三角形
  aim = 0       // 狙いぐあい (0〜1)
  zoom = 1      // 狙って狭めた分 (見回す速さに使う)

  constructor(canvas: HTMLCanvasElement, land: Land, place: Place, models: Model[], wild: Wild) {
    this.#renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.#renderer.toneMapping = ACESFilmicToneMapping
    this.#ground = new Ground(land, Math.min(4, this.#renderer.capabilities.getMaxAnisotropy()))
    this.#wild = wild
    this.icons = drawIcons(this.#renderer, models)
    this.#people = new People(models)
    const arrow = models[0]!.parts.Arrow!.clone(), shaft = new Group()
    arrow.position.set(0, 0, .78)
    shaft.add(arrow)
    this.#flying = new Flying(place, shaft)
    this.#gun = new Gun(models, MUZZLES, new Mesh(new CircleGeometry(.07, 7), new MeshBasicMaterial({ color: 0xffe08a })))
    const sun = new DirectionalLight(0xffe2b8, 3)
    sun.position.set(.55, .72, .42)
    const disc = new CircleGeometry(4000, 48).rotateX(-Math.PI / 2)
    const sea = new Mesh(disc, new MeshLambertMaterial({ color: 0x2f6f80, transparent: true, opacity: .78 })), deep = new Mesh(disc, new MeshLambertMaterial({ color: 0x2c281e }))
    deep.position.y = -50
    this.#scene.background = new Color(SKY)
    this.#scene.fog = new Fog(SKY, 250, 2600)
    this.#scene.add(sun, new HemisphereLight(0xcfdcf0, 0x8a6f4c, 1.5), sea, deep, this.#ground.group, wild.group, this.#people.group, this.#flying.group)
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
    this.#flying.add(shot, owner, mine ? this.#myMuzzle() : OFF.set(-Math.sin(shot.yaw) * .8, -.25, -Math.cos(shot.yaw) * .8))
  }

  draw(eye: { x: number; y: number; z: number }, look: { yaw: number; pitch: number }, me: Me, buttons: number, people: Person[], dt: number) {
    const camera = this.#camera
    this.#people.update(people)
    camera.position.set(eye.x, eye.y, eye.z)
    camera.rotation.set(look.pitch, look.yaw, 0)
    const aim = this.#gun.update(me, camera.quaternion, buttons, dt), narrow = Math.tan(WEAPONS[weaponOf(me.hands)]!.fov * Math.PI / 360) / Math.tan(FOV * Math.PI / 360)
    this.aim = aim
    this.#zoom(1 + (narrow - 1) * aim)
    this.#flying.update(dt, people)
    this.#world()
    this.#renderer.autoClear = false
    this.#renderer.clearDepth()
    this.#renderer.render(this.#gun.scene, this.#gun.camera)
  }

  // 始めの画面の後ろ。人と武器は出さない
  scenery(x: number, y: number, z: number, yaw: number) {
    this.#people.update([])
    this.#camera.position.set(x, y, z)
    this.#camera.rotation.set(-.06, yaw, 0)
    this.#zoom(1)
    this.#world()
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
  #world() {
    const camera = this.#camera, sloppy = (PHONE ? [9, 6, 4] : [6, 4, 3])[settings.quality]!, scale = this.#renderer.domElement.height / 2 / Math.tan(camera.fov * Math.PI / 360) * camera.zoom
    this.#ground.update(camera.position, scale, sloppy)
    this.#wild.update(camera, scale, sloppy / 2)
    this.#renderer.autoClear = true
    this.#renderer.render(this.#scene, camera)
    const { calls, triangles } = this.#renderer.info.render
    this.load = `${calls} ${triangles}`
  }
}
const OFF = new Vector3(), BACK = new Quaternion()
