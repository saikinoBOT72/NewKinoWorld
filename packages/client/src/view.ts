// 描画。空、光、海、島の地面 (ground.ts)、人 (people.ts)、弾 (flying.ts)、手の武器 (gun.ts)。
import { CircleGeometry, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer, ACESFilmicToneMapping, Group } from 'three'
import { WEAPONS, weaponOf } from '#shared/hands.ts'
import type { Land } from '#shared/land.ts'
import type { Place } from '#shared/move.ts'
import type { Me, Person, Shot } from '#shared/protocol.ts'
import { Flying } from './flying.ts'
import { Ground } from './ground.ts'
import { Gun } from './gun.ts'
import { drawIcons } from './icons.ts'
import type { Model } from './models.ts'
import { People } from './people.ts'

const SKY = 0xb9c4c4, FOV = 70
const MUZZLES = [[.03, .02, -.64], [0, .066, -.602], [0, .062, -.615]]      // モデルの Socket_Muzzle
const PHONE = matchMedia('(pointer: coarse)').matches

export class View {
  #renderer: WebGLRenderer
  #scene = new Scene()
  #camera = new PerspectiveCamera(FOV, 1, .1, 4000)
  #ground: Ground
  #people: People
  #flying: Flying
  #gun: Gun
  icons: HTMLCanvasElement[]
  zoom = 1      // 狙って狭めた分 (見回す速さに使う)

  constructor(canvas: HTMLCanvasElement, land: Land, place: Place, models: Model[]) {
    this.#renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.#renderer.toneMapping = ACESFilmicToneMapping
    this.#ground = new Ground(land, Math.min(4, this.#renderer.capabilities.getMaxAnisotropy()))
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
    this.#scene.add(sun, new HemisphereLight(0xcfdcf0, 0x8a6f4c, 1.5), sea, deep, this.#ground.group, this.#people.group, this.#flying.group)
    this.#camera.rotation.order = 'YXZ'
    const fit = () => {
      this.#renderer.setPixelRatio(PHONE ? devicePixelRatio * .65 : Math.min(devicePixelRatio, 1080 / Math.min(innerWidth, innerHeight)))
      this.#renderer.setSize(innerWidth, innerHeight, false)
      for (const c of [this.#camera, this.#gun.camera]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix() }
    }
    addEventListener('resize', fit)
    fit()
  }

  // 自分の弾は手の銃口から、ほかの人の弾はその人の銃口のあたりから出す
  fire(shot: Shot, owner: number, mine: boolean) {
    if (mine) this.#gun.fire(shot.weapon)
    this.#flying.add(shot, owner, mine ? this.#gun.muzzle : OFF.set(-Math.sin(shot.yaw) * .8, -.25, -Math.cos(shot.yaw) * .8))
  }

  draw(eye: { x: number; y: number; z: number }, look: { yaw: number; pitch: number }, me: Me, buttons: number, people: Person[], dt: number) {
    const camera = this.#camera
    this.#people.update(people)
    camera.position.set(eye.x, eye.y, eye.z)
    camera.rotation.set(look.pitch, look.yaw, 0)
    const aim = this.#gun.update(me, camera.quaternion, buttons, dt), narrow = Math.tan(WEAPONS[weaponOf(me.hands)]!.fov * Math.PI / 360) / Math.tan(FOV * Math.PI / 360)
    this.zoom = 1 + (narrow - 1) * aim
    camera.zoom = 1 / this.zoom
    camera.updateProjectionMatrix()
    this.#flying.update(dt, people)
    this.#ground.update(camera.position, this.#renderer.domElement.height / 2 / Math.tan(camera.fov * Math.PI / 360) * camera.zoom, PHONE ? 6 : 3)
    this.#renderer.autoClear = true
    this.#renderer.render(this.#scene, camera)
    this.#renderer.autoClear = false
    this.#renderer.clearDepth()
    this.#renderer.render(this.#gun.scene, this.#gun.camera)
  }
}
const OFF = new Vector3()
