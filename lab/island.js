// 島を見て回るページ。段階0だけの、捨ててよいコード。
//   npm run lab で開き、/island.html へ。上から: 回す、広げる、ずらす。地面を押すと、そこに立って歩ける
import * as THREE from 'three'
import { MapControls } from 'three/addons/controls/MapControls.js'
import { loadHomes, VIEW } from './homes.js'
import { loadLand, makeLand } from './land.js'
import { Pad } from './pad.js'
import { Sun } from './sun.js'
import { Walk } from './walk.js'

const $ = id => document.getElementById(id), phone = matchMedia('(pointer: coarse)').matches
const DANGER = ['戦えない', '危なさ ▲', '危なさ ▲▲', '危なさ ▲▲▲', '危なさ ▲▲▲▲']
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
document.body.prepend(renderer.domElement)
renderer.toneMapping = THREE.ACESFilmicToneMapping
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 1, 9000), sky = new THREE.Color(0xb9c4c4)
scene.background = sky
scene.fog = new THREE.Fog(sky, 2500, 9000)
const sun = new Sun(scene)
sun.set({ shadow: 0 })

const sea = new THREE.Mesh(new THREE.CircleGeometry(16000, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2f6f80, transparent: true, opacity: .78 }))
const bottom = new THREE.Mesh(new THREE.CircleGeometry(16000, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2c281e }))
bottom.position.y = -50
scene.add(sea, bottom)
const controls = new MapControls(camera, renderer.domElement)
Object.assign(controls, { maxPolarAngle: 1.45, minDistance: 60, maxDistance: 7000, enableDamping: true, screenSpacePanning: false })

const pad = new Pad(renderer.domElement, $('pad'))

let land, ground, walk, homes, standing = false, yaw = 0, pitch = 0
const labels = []

function resize() {
  renderer.setPixelRatio(phone ? devicePixelRatio * .65 : Math.min(devicePixelRatio, 1080 / Math.min(innerWidth, innerHeight)))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)

function overview() {
  standing = false
  pad.set(false)
  paintPlan(true)
  $('back').hidden = true
  Object.assign(camera, { near: 8, far: 16000, fov: 50 })
  Object.assign(scene.fog, { near: 7500, far: 16000 })
  resize()
  const far = Math.max(1.12, 1.45 / camera.aspect)
  camera.position.set(0, 1600 * far, 1500 * far)
  controls.target.set(0, 0, 220)
  controls.enabled = true
  controls.update()
}
function stand(x, z, toward = [0, 0]) {
  standing = true
  pad.set(true)
  paintPlan(false)
  controls.enabled = false
  $('back').hidden = false
  Object.assign(camera, { near: .3, far: 4000, fov: 70 })
  Object.assign(scene.fog, { near: 250, far: 2600 })
  walk.put(x, z)
  yaw = Math.atan2(x - toward[0], z - toward[1])
  pitch = 0
  resize()
}
$('back').onclick = overview

// 坂の上の見本の家。初めて押したときに読む
async function showHomes() {
  const text = $('live').textContent
  if (!homes) $('live').textContent = '家を読み込み中'
  homes ??= await loadHomes({ scene, renderer, sun, land, phone })
  $('live').textContent = text
  walk.boxes = homes.boxes
  stand(...VIEW.at, VIEW.toward)
  pitch = .18
}
$('homes').onclick = () => showHomes().catch(e => { $('live').textContent = `家を開けなかった: ${e.message}`; throw e })

// 区画の色と、本当の地面の色を切りかえる
let plan = true
function paintPlan(on) {
  plan = on
  ground.showPlan(on)
  $('names').hidden = !on && standing
  $('plan').textContent = on ? '地面の色' : '区画の色'
}
$('plan').onclick = () => paintPlan(!plan)

// 上から見ているときに短く押すと、そこに立つ
let hold = null, moved = 0
const el = renderer.domElement
el.addEventListener('pointerdown', e => { if (e.isPrimary) { hold = [e.clientX, e.clientY]; moved = 0 } else moved = 99 })
el.addEventListener('pointermove', e => {
  if (!hold || !e.isPrimary) return
  const dx = e.clientX - hold[0], dy = e.clientY - hold[1]
  moved += Math.abs(dx) + Math.abs(dy)
  hold = [e.clientX, e.clientY]
})
addEventListener('pointercancel', () => { hold = null })
addEventListener('pointerup', e => {
  if (hold && e.isPrimary && !standing && moved < 8 && e.target === el) {
    const ray = new THREE.Vector3(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2, .5).unproject(camera).sub(camera.position).normalize(), p = camera.position.clone()
    for (let n = 0; n < 4000 && p.y > Math.max(0, land.height(p.x, p.z)); n++) p.addScaledVector(ray, Math.max(1, (p.y - Math.max(0, land.height(p.x, p.z))) * .4))
    if (land.height(p.x, p.z) > -1) stand(p.x, p.z)
  }
  if (e.isPrimary) hold = null
})

const at = new THREE.Vector3()
function drawNames() {
  const used = []      // 重なる名前は、先に書いた方だけ出す
  for (const { el, pos, wide } of labels) {
    at.copy(pos).project(camera)
    let show = at.z < 1 && Math.abs(at.x) < 1.1 && Math.abs(at.y) < 1.1
    const x = (at.x + 1) / 2 * innerWidth - wide / 2, y = (1 - at.y) / 2 * innerHeight - 20
    if (show && used.some(u => x < u[0] + u[2] + 4 && u[0] < x + wide + 4 && Math.abs(y - u[1]) < 38)) show = false
    if (show) used.push([x, y, wide])
    el.hidden = !show
    if (show) el.style.transform = `translate(${x}px,${y}px)`
  }
}
function name(text, small, pos) {
  const el = document.createElement('span')
  el.append(text, document.createElement('small'))
  el.lastChild.textContent = small
  $('names').append(el)
  labels.push({ el, pos, wide: el.offsetWidth })
}

function step(dt) {
  const now = pad.read(dt)
  yaw -= now.turn[0]
  pitch = THREE.MathUtils.clamp(pitch - now.turn[1], -1.5, 1.5)
  walk.update(dt, now, yaw)
  camera.position.set(walk.x, walk.y + walk.eye, walk.z)
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
}
function frame(dt = 0) {
  if (standing) step(dt)
  else controls.update()
  camera.updateMatrixWorld()
  const scale = renderer.domElement.height / 2 / Math.tan(camera.fov * Math.PI / 360)
  ground.update(camera, scale, phone ? 6 : 3)
  homes?.update(camera, scale)
  renderer.render(scene, camera)
  if (!$('names').hidden) drawNames()
}

async function main() {
  land = await loadLand()
  ground = makeLand(land, Math.min(4, renderer.capabilities.getMaxAnisotropy()))
  walk = new Walk(land.height)
  scene.add(ground.group)
  for (const z of land.zones) name(z.name, `${DANGER[z.danger]}  ${z.ha}ha`, new THREE.Vector3(z.at[0], Math.max(0, land.height(...z.at)) + 5, z.at[1]))
  overview()
  $('live').textContent = ''
  if (location.search.startsWith('?still')) {      // 画像の確認用
    window.view = (from, to) => { overview(); camera.position.set(...from); controls.target.set(...to); controls.update(); frame(); return renderer.info.render }
    window.stand = (x, z, toward) => { stand(x, z, toward); frame(); return renderer.info.render }
    window.showHomes = showHomes
    window.look = (from, to) => { camera.position.set(...from); camera.lookAt(...to); standing = false; controls.enabled = false; Object.assign(camera, { near: .1, far: 4000, fov: 60 }); paintPlan(false); $('names').hidden = true; resize(); scene.fog.near = 250; const u = controls.update; controls.update = () => {}; frame(); controls.update = u; return renderer.info.render }
    window.lab = () => ({ walk, homes, land, scene, frame })
    return
  }
  let count = 0, last = performance.now(), before = last
  renderer.setAnimationLoop(now => {
    frame(Math.max(0, now - before) / 1000)
    before = now
    if (++count && now - last > 1000) {
      $('live').textContent = `${(count * 1000 / (now - last)).toFixed(0)} fps  三角形 ${(renderer.info.render.triangles / 1e4).toFixed(0)}万${standing ? `  ${walk.speed.toFixed(1)}m/秒` : ''}`
      count = 0; last = now
    }
  })
}
main().catch(e => { $('live').textContent = `開けなかった: ${e.message}`; throw e })
