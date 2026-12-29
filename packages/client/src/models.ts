// 変換ずみのモデルを読む。近くの形 (near) と、軽い形 (far) に分ける。全部で材質1つ。
import { Group, LinearFilter, Mesh, MeshLambertMaterial, SRGBColorSpace, TextureLoader, DoubleSide, type Material, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const FILES: Record<string, URL> = {
  gun_hunting_bow: new URL('../../../assets/models/gun_hunting_bow.glb', import.meta.url),
  gun_pipe_shotgun: new URL('../../../assets/models/gun_pipe_shotgun.glb', import.meta.url),
  gun_semi_rifle: new URL('../../../assets/models/gun_semi_rifle.glb', import.meta.url),
}
export const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const GLOW = { at: [0, .5], strength: 1.6 } as const      // 色見本の光る段 (assets/models.json の palette)

// parts = 動かす部品 (弾倉、弦など)。near の中の物
export interface Model { near: Group; far: Group; parts: Record<string, Object3D> }

export async function loadMaterial() {
  const map = await new TextureLoader().loadAsync(new URL('../../../assets/palette.png', import.meta.url).href)
  Object.assign(map, { flipY: false, colorSpace: SRGBColorSpace, generateMipmaps: false, minFilter: LinearFilter })
  const light = map.clone()
  light.offset.set(...GLOW.at)
  return new MeshLambertMaterial({ map, emissiveMap: light, emissive: 0xffffff, emissiveIntensity: GLOW.strength, side: DoubleSide })
}

export async function loadModels(names: string[], material: Material): Promise<Model[]> {
  return Promise.all(names.map(async name => {
    const { scene } = await loader.loadAsync(FILES[name]!.href), near = new Group(), far = new Group(), parts: Record<string, Object3D> = {}
    for (const o of [...scene.children]) {
      const lod = Number(o.name.match(/_LOD(\d)$/)?.[1] ?? 0)
      if (!(o instanceof Mesh) || lod > 1) continue
      o.material = material
      ;(lod ? far : near).add(o)
      if (!lod) parts[o.name] = o
    }
    return { near, far, parts }
  }))
}
