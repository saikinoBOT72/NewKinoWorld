// 描画。空、光、海、島の地面 (ground.ts)、人のかわりの箱。
import { BoxGeometry, CircleGeometry, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene, WebGLRenderer, ACESFilmicToneMapping } from 'three'
import body from '#content/body.json' with { type: 'json' }
import type { Land } from '#shared/land.ts'
import type { Person } from '#shared/protocol.ts'
import { Ground } from './ground.ts'

const BOX = new BoxGeometry(body.radius * 2, 1, body.radius * 2).translate(0, .5, 0)
const SKIN = new MeshLambertMaterial({ color: 0xc8a27a }), SKY = 0xb9c4c4
const PHONE = matchMedia('(pointer: coarse)').matches

export class View {
  #renderer: WebGLRenderer
  #scene = new Scene()
  #camera = new PerspectiveCamera(70, 1, .1, 4000)
  #ground: Ground
  #people = new Map<number, Mesh>()

  constructor(canvas: HTMLCanvasElement, land: Land) {
    this.#renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.#renderer.toneMapping = ACESFilmicToneMapping
    this.#ground = new Ground(land, Math.min(4, this.#renderer.capabilities.getMaxAnisotropy()))
    const sun = new DirectionalLight(0xffe2b8, 3)
    sun.position.set(.55, .72, .42)
    const disc = new CircleGeometry(4000, 48).rotateX(-Math.PI / 2)
    const sea = new Mesh(disc, new MeshLambertMaterial({ color: 0x2f6f80, transparent: true, opacity: .78 })), deep = new Mesh(disc, new MeshLambertMaterial({ color: 0x2c281e }))
    deep.position.y = -50
    this.#scene.background = new Color(SKY)
    this.#scene.fog = new Fog(SKY, 250, 2600)
    this.#scene.add(sun, new HemisphereLight(0xcfdcf0, 0x8a6f4c, 1.5), sea, deep, this.#ground.group)
    this.#camera.rotation.order = 'YXZ'
    const fit = () => {
      this.#renderer.setPixelRatio(PHONE ? devicePixelRatio * .65 : Math.min(devicePixelRatio, 1080 / Math.min(innerWidth, innerHeight)))
      this.#renderer.setSize(innerWidth, innerHeight, false)
      this.#camera.aspect = innerWidth / innerHeight
      this.#camera.updateProjectionMatrix()
    }
    addEventListener('resize', fit)
    fit()
  }

  draw(eye: { x: number; y: number; z: number }, look: { yaw: number; pitch: number }, people: Person[]) {
    const camera = this.#camera
    for (const [id, mesh] of this.#people)
      if (!people.some(p => p.id === id)) { this.#scene.remove(mesh); this.#people.delete(id) }
    for (const p of people) {
      let mesh = this.#people.get(p.id)
      if (!mesh) { mesh = new Mesh(BOX, SKIN); this.#people.set(p.id, mesh); this.#scene.add(mesh) }
      mesh.position.set(p.x, p.y, p.z)
      mesh.rotation.y = p.yaw
      mesh.scale.y = (p.crouch ? body.crouch : body.stand).height
    }
    camera.position.set(eye.x, eye.y, eye.z)
    camera.rotation.set(look.pitch, look.yaw, 0)
    this.#ground.update(camera.position, this.#renderer.domElement.height / 2 / Math.tan(camera.fov * Math.PI / 360), PHONE ? 6 : 3)
    this.#renderer.render(this.#scene, camera)
  }
}
