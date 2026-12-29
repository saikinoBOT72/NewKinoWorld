// 変換ずみのモデルを読み、段ごとに1つの形へまとめる。全部で材質1つ。
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export async function loadModels(file = './pack.json') {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { palette, models } = await (await fetch(file)).json(), out = {}, hits = {}
  await Promise.all(Object.entries(models).map(async ([name, { error, glb, hit }]) => {
    hits[name] = hit?.box
    const bytes = Uint8Array.from(atob(glb), c => c.charCodeAt(0))
    const { scene } = await loader.parseAsync(bytes.buffer, '')
    out[name] = { lods: Array.from({ length: error.length + 1 }, (_, n) => merge(scene, n)), error }
  }))
  return { models: out, hits, material: await loadMaterial(palette) }
}

// 部品 (壁、よろい戸など) を1つにまとめる。遠い段で消えた部品は、そのまま無しにする
function merge(scene, lod) {
  const meshes = []
  scene.updateMatrixWorld(true)
  scene.traverse(o => { if (o.isMesh && +(o.name.match(/_LOD(\d)$/)?.[1] ?? 0) === lod) meshes.push(o) })
  const points = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0)
  const faces = meshes.reduce((n, m) => n + m.geometry.index.count, 0)
  const pos = new Float32Array(points * 3), normal = new Int8Array(points * 4), uv = new Uint16Array(points * 2)
  const index = points > 65535 ? new Uint32Array(faces) : new Uint16Array(faces)
  const v = new THREE.Vector3(), turn = new THREE.Matrix3()
  let p = 0, f = 0
  for (const m of meshes) {
    const g = m.geometry.attributes
    turn.getNormalMatrix(m.matrixWorld)
    for (let i = 0; i < g.position.count; i++) {
      v.fromBufferAttribute(g.position, i).applyMatrix4(m.matrixWorld).toArray(pos, (p + i) * 3)
      v.fromBufferAttribute(g.normal, i).applyMatrix3(turn).normalize()
      normal.set([v.x * 127, v.y * 127, v.z * 127], (p + i) * 4)
      uv[(p + i) * 2] = Math.round(g.uv.getX(i) * 65535)
      uv[(p + i) * 2 + 1] = Math.round(g.uv.getY(i) * 65535)
    }
    for (let i = 0; i < m.geometry.index.count; i++) index[f + i] = m.geometry.index.getX(i) + p
    p += g.position.count
    f += m.geometry.index.count
  }
  return shape(pos, normal, uv, index)
}

export function shape(pos, normal, uv, index) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  g.computeBoundingSphere()
  return g
}

async function loadMaterial({ glow, strength }) {
  const map = await new THREE.TextureLoader().loadAsync('./palette.png')
  Object.assign(map, { flipY: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter })
  const light = map.clone()
  light.offset.set(...glow)
  return new THREE.MeshLambertMaterial({ map, emissiveMap: light, emissive: 0xffffff, emissiveIntensity: strength, side: THREE.DoubleSide })
}

// 色見本の中で、いちばん近い色の場所を探す (モデルの無い物に色を付ける)
export function colorFinder(map) {
  const { width, height } = map.image, c = document.createElement('canvas')
  Object.assign(c, { width, height })
  const g = c.getContext('2d')
  g.drawImage(map.image, 0, 0)
  const y = 20, line = g.getImageData(0, y, width, 1).data      // 1番目の世界 (荒廃した世界) の、中ほどの高さ
  return hex => {
    const want = [hex >> 16, hex >> 8 & 255, hex & 255]
    let best = 0, d0 = Infinity
    for (let x = 0; x < width; x++) {
      const d = want.reduce((n, w, k) => n + (w - line[x * 4 + k]) ** 2, 0)
      if (d < d0) { d0 = d; best = x }
    }
    return [(best + .5) / width, (y + .5) / height]
  }
}
