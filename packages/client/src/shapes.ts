// たくさん置く物の形。モデルを読み、細かさの段ごとに1つの形へまとめる。
import { BufferAttribute, BufferGeometry, Matrix3, Mesh, Vector3, type Object3D } from 'three'
import info from '#assets/models.json' with { type: 'json' }
import { loader } from './models.ts'

const FILES: Record<string, URL> = {
  nature_conifer_large_green: new URL('../../../assets/models/nature_conifer_large_green.glb', import.meta.url),
  nature_conifer_large_red: new URL('../../../assets/models/nature_conifer_large_red.glb', import.meta.url),
  nature_conifer_large_twin: new URL('../../../assets/models/nature_conifer_large_twin.glb', import.meta.url),
  nature_conifer_medium_broken: new URL('../../../assets/models/nature_conifer_medium_broken.glb', import.meta.url),
  nature_conifer_medium_green: new URL('../../../assets/models/nature_conifer_medium_green.glb', import.meta.url),
  nature_conifer_medium_red: new URL('../../../assets/models/nature_conifer_medium_red.glb', import.meta.url),
  nature_conifer_small_clump: new URL('../../../assets/models/nature_conifer_small_clump.glb', import.meta.url),
  nature_conifer_small_green: new URL('../../../assets/models/nature_conifer_small_green.glb', import.meta.url),
  nature_conifer_small_red: new URL('../../../assets/models/nature_conifer_small_red.glb', import.meta.url),
  nature_fallen_log_log: new URL('../../../assets/models/nature_fallen_log_log.glb', import.meta.url),
  nature_fallen_log_stump: new URL('../../../assets/models/nature_fallen_log_stump.glb', import.meta.url),
  nature_rock_flat: new URL('../../../assets/models/nature_rock_flat.glb', import.meta.url),
  nature_rock_large: new URL('../../../assets/models/nature_rock_large.glb', import.meta.url),
  nature_rock_medium: new URL('../../../assets/models/nature_rock_medium.glb', import.meta.url),
  nature_rock_small: new URL('../../../assets/models/nature_rock_small.glb', import.meta.url),
}

// lods = 近くから順の形、error = 2段目からの、形のずれ (m)
export interface Shape { lods: BufferGeometry[]; error: number[] }

export async function loadShapes(): Promise<Record<string, Shape>> {
  return Object.fromEntries(await Promise.all(Object.entries(FILES).map(async ([name, file]) => {
    const { scene } = await loader.loadAsync(file.href), { error } = info.models[name as 'nature_rock_large']
    scene.updateMatrixWorld(true)
    return [name, { error, lods: Array.from({ length: error.length + 1 }, (_, lod) => merge(scene, lod)) }] as const
  })))
}

export function merge(scene: Object3D, lod: number) {
  const meshes: Mesh[] = []
  scene.traverse(o => { if (o instanceof Mesh && Number(o.name.match(/_LOD(\d)$/)?.[1] ?? 0) === lod) meshes.push(o) })
  const count = meshes.reduce((n, m) => n + m.geometry.attributes.position!.count, 0), pos = new Float32Array(count * 3), normal = new Int8Array(count * 4), uv = new Float32Array(count * 2)
  const index: number[] = [], v = new Vector3(), turn = new Matrix3()
  let p = 0
  for (const { geometry, matrixWorld } of meshes) {
    const { position, normal: side, uv: spot } = geometry.attributes, order = geometry.index!
    turn.getNormalMatrix(matrixWorld)
    for (let i = 0; i < position!.count; i++, p++) {
      v.fromBufferAttribute(position!, i).applyMatrix4(matrixWorld).toArray(pos, p * 3)
      v.fromBufferAttribute(side!, i).applyMatrix3(turn).normalize().multiplyScalar(127).toArray(normal, p * 4)
      uv[p * 2] = spot!.getX(i)
      uv[p * 2 + 1] = spot!.getY(i)
    }
    for (let i = 0; i < order.count; i++) index.push(order.getX(i) + p - position!.count)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('normal', new BufferAttribute(normal, 4, true))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}
