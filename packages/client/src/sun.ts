// 夕日と影。影は目のまわりだけ、少し進むごとに作り直す。動かない木と岩だけが落とす。画質に関係なく全員同じ。
import { DirectionalLight, HemisphereLight, ShaderChunk, Vector3 } from 'three'
import type { Wild } from './wild.ts'

export const WAY = new Vector3(-.85, .43, -.31).normalize()      // 太陽の向き (西、低い空)
const WIDE = 50, TALL = 30, FAR = 150, SIZE = [2048, 1024] as const, STEP = 5      // 影の届く幅と高さの半分、太陽までの距離 (m)、画素、作り直すまでに進む距離 (m)

// 届く所の端では、だんだん薄くして消す
const END = 'return mix( 1.0, shadow, shadowIntensity );'
if (!ShaderChunk.shadowmap_pars_fragment.includes(END)) throw new Error('three の影の式が変わった')
ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment.replaceAll(END, 'return mix( 1.0, shadow, shadowIntensity * (1. - smoothstep(.72, .96, length(shadowCoord.xy * 2. - 1.))) );')

export const sunlight = () => { const sun = new DirectionalLight(0xffbe84, 4.4); sun.position.copy(WAY); return sun }
export const skylight = (strength: number) => new HemisphereLight(0xc3c8e6, 0x94897c, strength)

export class Sun {
  light = sunlight()
  #right = new Vector3(0, 1, 0).cross(WAY).normalize()
  #up = WAY.clone().cross(this.#right)
  #from = new Vector3(Infinity, 0, 0)

  constructor() {
    const { light } = this, { shadow } = light, { camera } = shadow
    light.castShadow = true
    shadow.mapSize.set(...SIZE)
    shadow.autoUpdate = false
    shadow.bias = -.0003
    shadow.normalBias = .07
    shadow.radius = 1.6
    Object.assign(camera, { left: -WIDE, right: WIDE, top: TALL, bottom: -TALL, near: 1, far: FAR * 2 })
    camera.updateProjectionMatrix()
    camera.layers.set(1)      // 影だけの形 (wild.ts) は、ふつうのカメラには写らない
  }

  update(eye: Vector3, wild: Wild) {
    if (eye.distanceTo(this.#from) < STEP) return
    this.#from.copy(eye)
    // 影の画素の刻みにそろえ、作り直しても縁が動かないようにする
    const { light } = this, { target } = light, x = eye.dot(this.#right), y = eye.dot(this.#up), sx = WIDE * 2 / SIZE[0], sy = TALL * 2 / SIZE[1]
    target.position.copy(eye).addScaledVector(this.#right, Math.round(x / sx) * sx - x).addScaledVector(this.#up, Math.round(y / sy) * sy - y)
    target.updateMatrixWorld()
    light.position.copy(target.position).addScaledVector(WAY, FAR)
    const near = (at: Vector3, axis: Vector3, r: number) => Math.abs(axis.dot(at) - axis.dot(target.position)) < r
    wild.shade(({ center, radius: r }) => near(center, this.#right, WIDE + r) && near(center, this.#up, TALL + r) && near(center, WAY, FAR))
    light.shadow.needsUpdate = true
  }
}
