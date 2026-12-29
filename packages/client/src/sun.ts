// 影。日か月の向きへ、目のまわりだけ落とし、少し進むか、日が少し動くごとに作り直す。動かない木と岩、建てた物、置いた施設だけが落とす。設定で、なし、低、高。届く幅は低も高も同じ。
import { ShaderChunk, Vector3, type Sphere } from 'three'
import { WAY, sunlight } from './day.ts'
import { onSettings, settings } from './settings.ts'

// 影を落とす物。届く所の分だけ、影の形を選び直す
interface Shade { shade(rough: number, inside: (ball: Sphere) => boolean): void }

const WIDE = 50, TALL = 30, FAR = 150, STEP = 5      // 影の届く幅と高さの半分、太陽までの距離、作り直すまでに進む距離 (m)
const DRIFT = .004      // 作り直すまでに日が動く角度 (ラジアン)。低い日ほど影の先が速く動くので、こまかくする
// 低と高。画素、縁のぼかし (0 なら1回だけ見るので軽い)、地面から離す分、落とす形に許すずれ (m)
const KINDS: { size: [number, number]; blur: number; off: number; rough: number }[] = [{ size: [1024, 512], blur: 0, off: .13, rough: .5 }, { size: [2048, 1024], blur: 1.6, off: .07, rough: .17 }]

// 届く所の端では、だんだん薄くして消す
const END = 'return mix( 1.0, shadow, shadowIntensity );'
const SUM = 'shadow = ('      // 5か所を見て平均する所。いちばん先にあるのが、使っている式
if (!ShaderChunk.shadowmap_pars_fragment.includes(END) || !ShaderChunk.shadowmap_pars_fragment.includes(SUM)) throw new Error('three の影の式が変わった')
ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment.replace(SUM, 'shadow = shadowRadius == 0. ? texture( shadowMap, shadowCoord.xyz ) : (').replaceAll(END, 'return mix( 1.0, shadow, shadowIntensity * (1. - smoothstep(.72, .96, length(shadowCoord.xy * 2. - 1.))) );')

export class Sun {
  light = sunlight()
  #way = new Vector3()      // 今の影の向き
  #right = new Vector3()
  #up = new Vector3()
  #kind = -1      // 0 なし、1 低、2 高
  #from = new Vector3(Infinity, 0, 0)

  constructor() {
    const { light } = this, { shadow } = light, { camera } = shadow
    shadow.autoUpdate = false
    shadow.bias = -.0003
    Object.assign(camera, { left: -WIDE, right: WIDE, top: TALL, bottom: -TALL, near: 1, far: FAR * 2 })
    camera.updateProjectionMatrix()
    camera.layers.set(1)      // 影だけの形 (wild.ts) は、ふつうのカメラには写らない
    onSettings(() => {
      if (this.#kind === settings.shadow) return
      const kind = KINDS[(this.#kind = settings.shadow) - 1]
      light.castShadow = kind !== undefined
      shadow.map?.depthTexture?.dispose()
      shadow.map?.dispose()
      shadow.map = null
      this.#from.x = Infinity      // すぐ作り直す
      if (!kind) return
      shadow.mapSize.set(...kind.size)
      shadow.radius = kind.blur
      shadow.normalBias = kind.off
    })
  }

  // 木が無くなった、部品が建った。影をすぐ作り直す
  again() { this.#from.x = Infinity }

  update(eye: Vector3, shades: Shade[]) {
    if (eye.distanceTo(this.#from) < STEP && this.#way.distanceTo(WAY) < DRIFT * Math.max(.25, Math.min(1, WAY.y * 1.5))) return
    this.#from.copy(eye)
    this.#way.copy(WAY)
    this.#right.set(0, 1, 0).cross(WAY).normalize()
    this.#up.copy(WAY).cross(this.#right)
    const { light } = this, { target } = light, kind = KINDS[this.#kind - 1]
    if (!kind) { light.position.copy(target.position).add(WAY); return }
    // 影の画素の刻みにそろえ、作り直しても縁が動かないようにする
    const x = eye.dot(this.#right), y = eye.dot(this.#up), sx = WIDE * 2 / kind.size[0], sy = TALL * 2 / kind.size[1]
    target.position.copy(eye).addScaledVector(this.#right, Math.round(x / sx) * sx - x).addScaledVector(this.#up, Math.round(y / sy) * sy - y)
    target.updateMatrixWorld()
    light.position.copy(target.position).addScaledVector(WAY, FAR)
    const near = (at: Vector3, axis: Vector3, r: number) => Math.abs(axis.dot(at) - axis.dot(target.position)) < r
    for (const s of shades) s.shade(kind.rough, ({ center, radius: r }) => near(center, this.#right, WIDE + r) && near(center, this.#up, TALL + r) && near(center, WAY, FAR))
    light.shadow.needsUpdate = true
  }
}
