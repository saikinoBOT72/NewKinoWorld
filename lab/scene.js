// 重い場面の中身: 家10軒、木1,000本、人30体、草と岩。毎回同じ並び。
import * as THREE from 'three'
import { house } from './house.js'
import { PARTS, pose } from './person.js'

const HOUSES = [-44, -22, 0, 22, 44].flatMap(x => [[x, -13, 0], [x, 13, Math.PI]])
const ROOF = 12.5
export const FAR = 420

export function randomFrom(seed) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

// 村は平ら、まわりはゆるい丘
export function ground(x, z) {
  const hill = THREE.MathUtils.smoothstep(Math.hypot(x * .7, z), 40, 170)
  return .12 * Math.sin(x * .21) * Math.cos(z * .17) + hill * (7 * Math.sin(x * .017 + 1) * Math.cos(z * .021) + 3 * Math.sin(x * .043 + z * .037) + 2)
}

export function buildScene() {
  const random = randomFrom(72), items = [], panels = []
  const add = (name, x, y, z, turn = 0, size = 1, far = Infinity, house) =>
    items.push({ name, far, house, matrix: new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(size, size, size)).setPosition(x, y, z) })

  HOUSES.forEach(([hx, hz, turn], n) => {
    const c = Math.cos(turn), s = Math.sin(turn), parts = house(n, random)
    panels.push(parts.filter(p => p.name.startsWith('building')).length)
    for (const p of parts) add(p.name, hx + p.x * c + p.z * s, p.y, hz - p.x * s + p.z * c, p.turn + turn, 1, Infinity, n)
  })
  const open = (x, z, gap) => !HOUSES.some(([hx, hz]) => Math.max(Math.abs(x - hx), Math.abs(z - hz)) < 3.75 + gap)
  const scatter = (count, near, far, gap, put) => {
    for (let n = 0; n < count;) {
      const a = random() * Math.PI * 2, r = Math.sqrt(near ** 2 + random() * (far ** 2 - near ** 2)), x = Math.cos(a) * r, z = Math.sin(a) * r
      if (!open(x, z, gap) || (gap > 1 && Math.abs(z) < 7 && Math.abs(x) < 70)) continue
      put(x, ground(x, z), z, random() * Math.PI * 2)
      n++
    }
  }
  scatter(1000, 18, 210, 3, (x, y, z, t) => add(random() < .5 ? 'nature_dying_pine' : 'nature_bare_tree', x, y, z, t, .8 + random() * .4))
  scatter(120, 20, 180, 2, (x, y, z, t) => add(['nature_boulder_large_ledge', 'nature_boulder_medium_block', 'nature_ore_rock_iron_1', 'nature_fallen_conifer_snapped'][Math.floor(random() * 4)], x, y, z, t))
  scatter(4000, 0, 120, .3, (x, y, z, t) => add(['nature_grass_tufts_tall', 'nature_grass_tufts_short', 'nature_grass_tufts_fallen'][Math.floor(random() * 3)], x, y, z, t, 1, 'grass'))

  // 人: 14体は大通り、10体は家の間を歩き、6体は屋上に立つ
  const people = Array.from({ length: 30 }, (_, n) => ({ n, phase: random() * 9, speed: n < 24 ? 1.6 + random() * 3 : 0, far: Infinity }))
  const first = items.length
  for (const p of people) {
    for (const part of PARTS) items.push({ name: `person_${part}`, matrix: new THREE.Matrix4(), moves: true, far: Infinity })
    items.push({ name: 'gun_semi_rifle', matrix: new THREE.Matrix4(), moves: true, far: Infinity })
  }
  const move = time => people.forEach((p, i) => {
    const road = i < 14, long = road ? 100 : 60
    if (i < 24) {
      const s = (time * p.speed + p.phase * 20) % (long * 2), back = s > long, d = (back ? long * 2 - s : s) - long / 2
      if (road) Object.assign(p, { x: d, z: (i - 6.5) * .9, face: back ? Math.PI / 2 : -Math.PI / 2 })
      else Object.assign(p, { x: [-33, -11, 11, 33][i % 4] + (i - 19) * .4, z: d, face: back ? 0 : Math.PI })
      p.y = ground(p.x, p.z)
    } else Object.assign(p, { x: HOUSES[i - 22][0] + 1, z: HOUSES[i - 22][1] + (HOUSES[i - 22][2] ? -2 : 2), y: ROOF, face: Math.sin(time * .4 + p.phase) * 2 })
    pose(p, time, (k, m) => items[first + i * 16 + k].matrix.copy(m))
  })
  move(0)
  return { items, move, panels }
}

// 地面。真ん中は2mおき、外ほど粗い
export function buildGround() {
  const line = [0]
  for (let d = 2; line.at(-1) < FAR; d = line.at(-1) < 90 ? 2 : d * 1.12) line.push(line.at(-1) + d)
  const axis = [...line.slice(1).reverse().map(v => -v), ...line], n = axis.length
  const pos = [], color = [], index = [], random = randomFrom(5), c = new THREE.Color()
  for (const z of axis) for (const x of axis) {
    pos.push(x, ground(x, z), z)
    const road = Math.abs(z + Math.sin(x * .1)) < 4 && Math.abs(x) < 75
    c.set(road ? 0xa08058 : 0x86754a).multiplyScalar(.9 + random() * .2)
    color.push(c.r, c.g, c.b)
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i
    index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setIndex(index)
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
  mesh.receiveShadow = true
  return mesh
}

// 測るときに毎回同じ道を通るカメラ。[x, 地面からの高さ, z, 見る x, y, z]
const PATH = [
  [-68, 1.75, 1, 0, 3, 0], [-34, 1.75, 0, 20, 4, 0], [-8, 1.75, 0, 40, 5, -4], [11, 1.75, 3, 11, 4, 40], [11, 1.75, 24, 0, 3, 90],
  [28, 1.75, 42, 20, 5, 0], [62, 6, 36, 0, 4, 0], [60, 15, 4, 0, 4, 0], [22, 14.6, -11, -60, 2, 10], [-22, 14.6, -14, -30, 0, 60], [-60, 8, -30, 0, 3, 0],
].map(p => new THREE.Vector3(p[0], p[1], p[2]).toArray().concat(p.slice(3)))
const eye = new THREE.CatmullRomCurve3(PATH.map(p => new THREE.Vector3(p[0], p[1], p[2])), true, 'centripetal')
const look = new THREE.CatmullRomCurve3(PATH.map(p => new THREE.Vector3(p[3], p[4], p[5])), true, 'centripetal')
export function placeCamera(camera, t) {
  eye.getPoint(t, camera.position)
  camera.position.y = Math.max(camera.position.y, ground(camera.position.x, camera.position.z) + 1.6)
  camera.lookAt(look.getPoint(t))
}
