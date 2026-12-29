// 重さを測るページ。段階0だけの、捨ててよいコード。
//   npm run lab で開く
import * as THREE from 'three'
import { makeDraw } from './draw.js'
import { Meter } from './meter.js'
import { colorFinder, loadModels } from './models.js'
import { personModels } from './person.js'
import { buildGround, buildScene, FAR, placeCamera } from './scene.js'
import { Sun } from './sun.js'

const $ = id => document.getElementById(id), LAP = 24
const phone = matchMedia('(pointer: coarse)').matches
// size = 画面の細かさ (実物の何割か)、most = 縦の画素の上限、sloppy = 遠景用に替えるときに許すずれ (画素)
const LOW = { name: '低', size: phone ? .65 : 1, most: phone ? 9999 : 720, sloppy: 2, shadow: 1024, reach: 24, grass: 18 }
const HIGH = { name: '標準', size: phone ? .65 : 1, most: phone ? 9999 : 1080, sloppy: 1.4, shadow: 2048, reach: 45, grass: 40 }
// 描く方式。A = 同じ形ごと、B = 全部を1回で、塊 = 遠くの家を1つにする
const WAYS = { A: { way: 'instanced', lump: false }, 'A塊': { way: 'instanced' }, 'B塊': { way: 'batched' } }
const TESTS = [[LOW, 'A'], [LOW, 'A塊'], [LOW, 'B塊'], [{ ...LOW, name: '低 影なし', shadow: 0 }, 'A塊'], [HIGH, 'A塊'], [HIGH, 'B塊']]

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
document.body.prepend(renderer.domElement)
renderer.info.autoReset = false
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, .1, FAR), sky = new THREE.Color(0xcfc3a8)
scene.background = sky
scene.fog = new THREE.Fog(sky, 60, FAR * .8)
const sun = new Sun(scene), meter = new Meter(renderer.getContext())
let quality = LOW, world, draw, setWay

// 影の地図を描く間だけ、影用の形に入れかえる
let shade = 0
const drawShadow = renderer.shadowMap.render
renderer.shadowMap.render = (...a) => {
  const before = renderer.info.render.triangles
  draw.main.visible = false; draw.shadow.visible = true
  drawShadow.apply(renderer.shadowMap, a)
  draw.main.visible = true; draw.shadow.visible = false
  shade = renderer.info.render.triangles - before
}

function setQuality(q) {
  quality = q
  sun.set(q)
  resize()
}
function resize() {
  const w = innerWidth, h = innerHeight, real = devicePixelRatio
  renderer.setPixelRatio(Math.min(real * quality.size, quality.most / Math.min(w, h)))
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)

let last = 0
function frame(now, time) {
  meter.begin()
  renderer.info.reset()
  world.move(time)
  placeCamera(camera, time / LAP % 1)
  camera.updateMatrixWorld()
  if (quality.shadow) sun.follow(camera)
  const scale = renderer.domElement.height / 2 / Math.tan(camera.fov * Math.PI / 360)
  draw.update(camera, quality.shadow ? sun : null, { scale, ...quality })
  shade = 0
  renderer.render(scene, camera)
  const { triangles, calls } = renderer.info.render
  meter.end(now - last, { tris: triangles, shade, calls })
  last = now
}

const pixels = () => `${renderer.domElement.width}×${renderer.domElement.height}`
const wan = n => `${(n / 1e4).toFixed(0)}万`
const line = r => `${quality.name}  ${pixels()}\n${r.fps.toFixed(0)} fps  CPU ${r.cpu.toFixed(1)}ms${r.gpu ? `  GPU ${r.gpu.toFixed(1)}ms` : ''}\n三角形 ${wan(r.trisMid)}  描画 ${r.calls}`

// seconds 秒走らせ、結果を返す。step は約1秒ごとに呼ぶ
function run(seconds, step) {
  return new Promise(done => {
    let begin = 0, shown = 0
    meter.reset()
    last = performance.now()
    const tick = now => {
      begin ||= now
      const t = (now - begin) / 1000
      if (t >= seconds) return done(meter.result())
      if (document.hidden) last = now
      frame(now, t)
      if (t > shown + 1) { shown = t; step(t) }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

async function quick() {
  const rows = []
  for (const [q, way] of TESTS) {
    setWay(way)
    setQuality(q)
    await run(1.5, () => {})      // 最初のもたつきは数えない
    const r = await run(LAP * .5, () => $('live').textContent = line(meter.result()))
    rows.push([`${q.name} ${way}`, r.fps.toFixed(0), r.slow.toFixed(0), r.cpu.toFixed(1), r.gpu ? r.gpu.toFixed(1) : '—', wan(r.tris), r.calls, pixels()])
  }
  show(['', 'fps', '遅い時', 'CPU ms', 'GPU ms', '三角形', '描画', '画素'], rows)
}

async function long() {
  const rows = []
  setWay('A塊')
  setQuality(phone ? LOW : HIGH)
  for (let m = 1; m <= 10; m++) {
    const r = await run(60, t => $('live').textContent = `${m}分目 ${t.toFixed(0)}秒\n${line(meter.result())}`)
    rows.push([`${m}分目`, r.fps.toFixed(0), r.slow.toFixed(0)])
  }
  show([quality.name, 'fps', '遅い時'], rows)
}

function show(head, rows) {
  const table = document.createElement('table')
  for (const [n, r] of [head, ...rows].entries()) {
    const tr = table.insertRow()
    for (const c of r) tr.appendChild(document.createElement(n ? 'td' : 'th')).textContent = c
  }
  $('table').replaceChildren(table)
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info')
  $('say').textContent = `${gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)}`
}

async function start(job) {
  $('panel').hidden = true
  const lock = await navigator.wakeLock?.request('screen').catch(() => null)      // 途中で画面を消さない
  await job()
  lock?.release()
  $('live').textContent = ''
  $('panel').hidden = false
}

async function main() {
  renderer.domElement.addEventListener('webglcontextlost', () => { $('panel').hidden = false; $('say').textContent = '描画が落ちた。この画面を教えてください' })
  world = buildScene()
  const { models, material } = await loadModels()
  Object.assign(models, personModels(colorFinder(material.map)))
  scene.add(buildGround())
  setWay = name => {
    if (draw) { scene.remove(draw.main, draw.shadow); draw.dispose() }
    draw = makeDraw(models, material, world.items, WAYS[name])
    scene.add(draw.main, draw.shadow)
  }
  setWay(new URLSearchParams(location.search).get('way') ?? 'A塊')

  if (location.search.startsWith('?still')) {      // 画像の確認用。at('low', 0.3) で、その画質とその場所の1枚
    $('panel').hidden = true
    window.at = (q, t) => {
      setQuality({ low: LOW, high: HIGH }[q])
      meter.reset()
      frame(performance.now(), t * LAP)
      return { ...meter.result(), pixels: pixels(), kinds: draw.count() }
    }
    return
  }
  setQuality(phone ? LOW : HIGH)
  frame(performance.now(), 2)
  $('say').textContent = phone && innerWidth < innerHeight ? '横向きにして押してください' : '家10軒、木1000本、人30体。約1分半'
  $('test').onclick = () => start(quick)
  $('long').onclick = () => start(long)
  $('test').disabled = $('long').disabled = false
}
main().catch(e => { $('say').textContent = `開けなかった: ${e.message}`; throw e })
