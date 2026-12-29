// 描画。いまは平らな地面の線と、人のかわりの箱だけ。
import { BoxGeometry, Color, DirectionalLight, GridHelper, HemisphereLight, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import body from '#content/body.json' with { type: 'json' }
import type { State } from '#shared/protocol.ts'

const BOX = new BoxGeometry(body.radius * 2, 1, body.radius * 2).translate(0, .5, 0)
const SKIN = new MeshLambertMaterial({ color: 0xc8a27a })

export class View {
  #renderer: WebGLRenderer
  #scene = new Scene()
  #camera = new PerspectiveCamera(75, 1, .05, 600)
  #people = new Map<number, Mesh>()

  constructor(canvas: HTMLCanvasElement) {
    this.#renderer = new WebGLRenderer({ canvas, antialias: true })
    this.#scene.background = new Color(0x6f8794)
    const sun = new DirectionalLight(0xfff0d8, 2)
    sun.position.set(3, 5, 2)
    this.#scene.add(sun, new HemisphereLight(0xcfe0ea, 0x57503f, 1.5), new GridHelper(384, 128, 0x3f4b52, 0x566770))      // 1ます = 土台1枚 (3m)
    this.#camera.rotation.order = 'YXZ'
    const fit = () => {
      this.#renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
      this.#renderer.setSize(innerWidth, innerHeight, false)
      this.#camera.aspect = innerWidth / innerHeight
      this.#camera.updateProjectionMatrix()
    }
    addEventListener('resize', fit)
    fit()
  }

  draw(state: State, id: number, yaw: number, pitch: number) {
    for (const [other, mesh] of this.#people)
      if (!state.people.some(p => p.id === other)) { this.#scene.remove(mesh); this.#people.delete(other) }
    for (const p of state.people) {
      const size = p.crouch ? body.crouch : body.stand
      if (p.id === id) { this.#camera.position.set(p.x, p.y + size.eye, p.z); continue }
      let mesh = this.#people.get(p.id)
      if (!mesh) { mesh = new Mesh(BOX, SKIN); this.#people.set(p.id, mesh); this.#scene.add(mesh) }
      mesh.position.set(p.x, p.y, p.z)
      mesh.rotation.y = p.yaw
      mesh.scale.y = size.height
    }
    this.#camera.rotation.set(pitch, yaw, 0)
    this.#renderer.render(this.#scene, this.#camera)
  }
}
