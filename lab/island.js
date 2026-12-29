// 島を見て回るページ。段階0だけの、捨ててよいコード。
//   npm run lab で開き、/island.html へ。上から: 回す、広げる、ずらす。地面を押すと、そこに立つ
import * as THREE from 'three'
import { MapControls } from 'three/addons/controls/MapControls.js'
import { loadLand, makeLand } from './land.js'
import { loadModels } from './models.js'
import { Sun } from './sun.js'

const $ = id => document.getElementById(id), phone = matchMedia('(pointer: coarse)').matches, EYE = 1.75
const WORLDS = [['荒廃した世界', 10, -330], ['豊かな自然', 60, -800], ['ミリタリー', 960, -200], ['汚染地帯', -860, -40], ['離島サバイバル', 180, 960], ['最初の土地', 720, -700]]
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
document.body.prepend(renderer.domElement)
renderer.toneMapping = THREE.ACESFilmicToneMapping
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 1, 9000), sky = new THREE.Color(0xb9c4c4)
scene.background = sky
scene.fog = new THREE.Fog(sky, 2500, 9000)
new Sun(scene).set({ shadow: 0 })

const sea = new THREE.Mesh(new THREE.CircleGeometry(16000, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2f6f80, transparent: true, opacity: .78 }))
const bottom = new THREE.Mesh(new THREE.CircleGeometry(16000, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2c281e }))
bottom.position.y = -50
scene.add(sea, bottom)
const controls = new MapControls(camera, renderer.domElement)
Object.assign(controls, { maxPolarAngle: 1.45, minDistance: 60, maxDistance: 7000, enableDamping: true, screenSpacePanning: false })

let land, ground, standing = false, yaw = 0, pitch = 0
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
  controls.enabled = false
  $('back').hidden = false
  Object.assign(camera, { near: .3, far: 4000, fov: 70 })
  Object.assign(scene.fog, { near: 250, far: 2600 })
  camera.position.set(x, Math.max(land.height(x, z), -1) + EYE, z)
  yaw = Math.atan2(x - toward[0], z - toward[1])
  pitch = 0
  resize()
}
$('back').onclick = overview

// 立っているときは指やマウスで見回す。上から見ているときに短く押すと、そこに立つ
let hold = null, moved = 0
const el = renderer.domElement
el.addEventListener('pointerdown', e => { if (e.isPrimary) { hold = [e.clientX, e.clientY]; moved = 0 } else moved = 99 })
el.addEventListener('pointermove', e => {
  if (!hold || !e.isPrimary) return
  const dx = e.clientX - hold[0], dy = e.clientY - hold[1]
  moved += Math.abs(dx) + Math.abs(dy)
  hold = [e.clientX, e.clientY]
  if (standing) { yaw += dx * .0045; pitch = THREE.MathUtils.clamp(pitch + dy * .0045, -1.4, 1.4) }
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
  for (const { el, pos, big, wide } of labels) {
    at.copy(pos).project(camera)
    let show = at.z < 1 && Math.abs(at.x) < 1.1 && Math.abs(at.y) < 1.1 && !(standing && (big || camera.position.distanceTo(pos) > 900))
    const x = (at.x + 1) / 2 * innerWidth - (big ? wide / 2 : 0), y = (1 - at.y) / 2 * innerHeight - (big ? 14 : 20)
    if (show && used.some(u => x < u[0] + u[2] + 4 && u[0] < x + wide + 4 && Math.abs(y - u[1]) < 22)) show = false
    if (show) used.push([x, y, wide])
    el.hidden = !show
    if (show) el.style.transform = `translate(${x}px,${y}px)`
  }
}
function name(text, pos, big) {
  const el = document.createElement('span')
  el.textContent = text
  if (big) el.className = 'big'
  $('names').append(el)
  labels.push({ el, pos, big, wide: el.offsetWidth })
  labels.sort((a, b) => !!b.big - !!a.big)
}

function frame() {
  if (standing) camera.rotation.set(pitch, yaw, 0, 'YXZ')
  else controls.update()
  camera.updateMatrixWorld()
  ground.update(camera, renderer.domElement.height / 2 / Math.tan(camera.fov * Math.PI / 360), phone ? 6 : 3)
  renderer.render(scene, camera)
  drawNames()
}

async function main() {
  land = await loadLand()
  ground = makeLand(land, Math.min(4, renderer.capabilities.getMaxAnisotropy()))
  scene.add(ground.group)
  const { models, material } = await loadModels('./island_pack.json')
  for (const p of Object.values(land.places)) {
    const [x, y, z] = p.at
    if (p.model) { const m = new THREE.Mesh(models[p.model].lods[1], material); m.position.set(x, y, z); scene.add(m) }
    name(p.name, new THREE.Vector3(x, y + (p.model ? models[p.model].lods[0].boundingSphere.radius * 2 : 4), z))
  }
  for (const [text, x, z] of WORLDS) name(text, new THREE.Vector3(x, Math.max(0, land.height(x, z)) + 20, z), true)
  overview()
  $('live').textContent = ''
  if (location.search.startsWith('?still')) {      // 画像の確認用
    window.view = (from, to) => { overview(); camera.position.set(...from); controls.target.set(...to); controls.update(); frame(); return renderer.info.render }
    window.stand = (x, z, toward) => { stand(x, z, toward); frame(); return renderer.info.render }
    return
  }
  let count = 0, last = performance.now()
  renderer.setAnimationLoop(now => {
    frame()
    if (++count && now - last > 1000) {
      $('live').textContent = `${(count * 1000 / (now - last)).toFixed(0)} fps  三角形 ${(renderer.info.render.triangles / 1e4).toFixed(0)}万`
      count = 0; last = now
    }
  })
}
main().catch(e => { $('live').textContent = `開けなかった: ${e.message}`; throw e })
