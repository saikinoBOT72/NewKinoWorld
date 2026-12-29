// 島の地面。assets/island.bin を読み、近くは細かく、遠くは粗い四角に分けて描く。
import * as THREE from 'three'

const GRID = 32, TOP = 1024      // 1つの四角は32×32。いちばん大きい四角は1024m
// 荒廃した世界、自然、ミリタリー、汚染地帯、離島
const SOIL = [0x7f7257, 0x55683a, 0x7c7d5c, 0x6b6a35, 0x8e9a55], SAND = [0xc4ab7c, 0xb5a583, 0xbba982, 0x9a8c55, 0xe0cda0], ROCK = [0x7d6f5c, 0x77756c, 0x7f796c, 0x6a6450, 0x8d8372]
const ROAD = 0x5f5548

export async function loadLand() {
  const [info, zip] = await Promise.all([fetch('./island.json').then(r => r.json()), fetch('./island.bin').then(r => r.arrayBuffer())])
  const raw = new Uint8Array(await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const { points: N, step, unit, areaPoints: M } = info, half = (N - 1) * step / 2, v = new Int32Array(N * N), h = new Float32Array(N * N)
  for (let k = 0, j = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const e = raw[k] | raw[N * N + k] << 8
    v[k] = (e >>> 1 ^ -(e & 1)) + (i ? v[k - 1] : 0) + (j ? v[k - N] : 0) - (i && j ? v[k - N - 1] : 0)
    h[k] = v[k] * unit
  }
  const height = (x, z) => {
    const u = THREE.MathUtils.clamp((x + half) / step, 0, N - 1.001), w = THREE.MathUtils.clamp((z + half) / step, 0, N - 1.001), i = Math.floor(u), j = Math.floor(w), k = j * N + i
    const a = u - i, b = w - j
    return a + b < 1 ? h[k] + (h[k + 1] - h[k]) * a + (h[k + N] - h[k]) * b : h[k + N + 1] + (h[k + N] - h[k + N + 1]) * (1 - a) + (h[k + 1] - h[k + N + 1]) * (1 - b)
  }
  return { ...info, half, h, height, kind: raw.subarray(2 * N * N, 3 * N * N), area: raw.subarray(3 * N * N), zone: raw.subarray(3 * N * N + 4 * M * M), N, M }
}

// plan = true なら、区画の色で塗る
function paint({ N, M, h, kind, area, zone, zones }, sharp, plan) {
  const data = new Uint8Array(N * N * 4), rgb = c => [c >> 16, c >> 8 & 255, c & 255], sets = [SOIL, SAND, ROCK].map(s => s.map(rgb)), road = rgb(ROAD)
  const tint = zones.map(z => rgb(parseInt(z.color.slice(1), 16)))
  // 8mおきの区画を、いちばん近い点で読む
  const zoneOf = (i, j) => zone[Math.min(M - 1, Math.max(0, Math.round(j / 4))) * M + Math.min(M - 1, Math.max(0, Math.round(i / 4)))]
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    let c = kind[k] === 3 ? road : null
    if (!c) {
      const set = sets[kind[k]], u = Math.min(i / 4, M - 1.001), w = Math.min(j / 4, M - 1.001), m = Math.floor(w) * M + Math.floor(u), a = u % 1, b = w % 1
      c = [...set[0]]
      for (let n = 0; n < 4; n++) {
        const o = n * M * M + m, t = ((area[o] * (1 - a) + area[o + 1] * a) * (1 - b) + (area[o + M] * (1 - a) + area[o + M + 1] * a) * b) / 255
        if (t) for (let q = 0; q < 3; q++) c[q] += (set[n + 1][q] - set[0][q]) * t
      }
    }
    if (plan && h[k] > 0) {
      const z = zoneOf(i, j)
      const line = z !== zoneOf(i + 2, j) || z !== zoneOf(i, j + 2) || z !== zoneOf(i - 2, j) || z !== zoneOf(i, j - 2)
      c = line ? [255, 255, 255] : kind[k] === 3 ? road : tint[z].map((v, q) => v * .8 + c[q] * .2)
    }
    const s = Math.imul(k ^ k >>> 9, 0x9e3779b1) >>> 24, shade = (.93 + s / 255 * .14) * (h[k] < 0 ? Math.max(.35, 1 + h[k] / 22) : 1)
    for (let q = 0; q < 3; q++) data[k * 4 + q] = Math.min(255, c[q] * shade)
    data[k * 4 + 3] = 255
  }
  const t = new THREE.DataTexture(data, N, N)
  Object.assign(t, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: sharp, needsUpdate: true })
  return t
}

export function makeLand(land, sharp) {
  const { N, h, half, step } = land, group = new THREE.Group()
  const maps = [paint(land, sharp), paint(land, sharp, true)], material = new THREE.MeshLambertMaterial({ map: maps[1], flatShading: true })
  // 垂れ幕はまっすぐ縦なので、地面と同じ明るさにして目立たなくする
  material.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      if (!(abs(dot(normal, viewMatrix[1].xyz)) > .01)) normal = viewMatrix[1].xyz;`)
  }
  const roots = []
  for (let j = 0; j < (N - 1) * step / TOP; j++) for (let i = 0; i < (N - 1) * step / TOP; i++) roots.push(node(i * TOP / step, j * TOP / step, TOP / step))

  // 四角1つ。error = 粗くしたことによる高さのずれ
  function node(i0, j0, size) {
    const s = size / GRID, me = { i0, j0, size, error: 0, kids: [], mesh: null }
    let low = Infinity, high = -Infinity
    if (s > 1) {
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) me.kids.push(node(i0 + a * size / 2, j0 + b * size / 2, size / 2))
      for (let j = 0; j < size; j += s / 2) for (let i = 0; i < size; i += s / 2) {
        const a = i % s, b = j % s
        if (!a && !b) continue
        const k = (j0 + j) * N + i0 + i, p = a && b ? [N - 1, 1 - N] : a ? [-1, 1] : [-N, N]
        me.error = Math.max(me.error, Math.abs(h[k] - (h[k + p[0] * s / 2] + h[k + p[1] * s / 2]) / 2))
      }
      me.error = Math.max(me.error, ...me.kids.map(k => k.error))
      low = Math.min(...me.kids.map(k => k.low)); high = Math.max(...me.kids.map(k => k.high))
    } else for (let j = j0; j <= j0 + size; j++) for (let i = i0; i <= i0 + size; i++) { const y = h[j * N + i]; low = Math.min(low, y); high = Math.max(high, y) }
    Object.assign(me, { low, high })
    me.box = new THREE.Box3(new THREE.Vector3(i0 * step - half, low, j0 * step - half), new THREE.Vector3((i0 + size) * step - half, high, (j0 + size) * step - half))
    return me
  }

  // まわりに垂れ幕を付け、粗さの違う隣とのすき間をかくす
  function build(me) {
    const s = me.size / GRID, n = GRID + 1, edge = [], pos = [], uv = [], index = []
    const put = (i, j, drop) => {
      const a = me.i0 + i * s, b = me.j0 + j * s
      pos.push(a * step - half, h[b * N + a] - drop, b * step - half); uv.push((a + .5) / N, (b + .5) / N)
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) put(i, j, 0)
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * n + i; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1) }
    for (let i = 0; i < GRID; i++) edge.push([i, 0])
    for (let j = 0; j < GRID; j++) edge.push([GRID, j])
    for (let i = GRID; i > 0; i--) edge.push([i, GRID])
    for (let j = GRID; j > 0; j--) edge.push([0, j])
    edge.forEach(([i, j]) => put(i, j, 1 + me.error + s * step * .5))
    edge.forEach(([i, j], e) => { const [x, y] = edge[(e + 1) % edge.length], a = j * n + i, b = y * n + x, c = n * n + e, d = n * n + (e + 1) % edge.length; index.push(a, b, c, b, d, c) })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    g.computeBoundingSphere()
    me.mesh = new THREE.Mesh(g, material)
    me.mesh.receiveShadow = true
    group.add(me.mesh)
  }

  // scale = 1mが1m先で何画素か、sloppy = 何画素のずれまで許すか
  let shown = []
  return {
    group,
    // 区画の色にするか、本当の地面の色にするか
    showPlan(on) { material.map = maps[+on] },
    update(camera, scale, sloppy) {
      for (const m of shown) m.visible = false
      shown = []
      const walk = me => {
        const d = Math.max(1, me.box.distanceToPoint(camera.position))
        if (me.kids.length && me.error * scale / d > sloppy) return me.kids.forEach(walk)
        if (!me.mesh) build(me)
        me.mesh.visible = true
        shown.push(me.mesh)
      }
      roots.forEach(walk)
    },
  }
}
