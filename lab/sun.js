// 太陽と影。影はカメラのまわりだけ。影の地図には、影用の軽い形だけを描く。
import * as THREE from 'three'

export class Sun {
  dir = new THREE.Vector3(.55, .72, .42).normalize()
  constructor(scene) {
    this.scene = scene
    scene.add(new THREE.HemisphereLight(0xcfdcf0, 0x8a6f4c, 1.5))
    this.light = new THREE.DirectionalLight(0xffe2b8, 3)
    scene.add(this.light, this.light.target)
  }

  set({ shadow, reach }) {
    const l = this.light, s = l.shadow
    l.castShadow = !!shadow
    this.reach = reach
    if (!shadow) return
    s.map?.dispose()
    s.map = null
    s.mapSize.set(shadow, shadow)
    Object.assign(s.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 260 })
    s.camera.updateProjectionMatrix()
    s.bias = -.0004
    s.normalBias = .06
  }

  // 影の地図の1画素ずつ動かす (ちらつきを防ぐ)
  follow(camera) {
    const step = this.reach * 2 / (this.light.shadow.mapSize.x || 1024), c = this.center ??= new THREE.Vector3()
    camera.getWorldDirection(c).setY(0).normalize().multiplyScalar(this.reach * .7).add(camera.position)
    this.right ??= new THREE.Vector3(0, 1, 0).cross(this.dir).normalize()
    this.up ??= this.dir.clone().cross(this.right)
    const a = Math.round(c.dot(this.right) / step) * step, b = Math.round(c.dot(this.up) / step) * step, d = c.dot(this.dir)
    c.set(0, 0, 0).addScaledVector(this.right, a).addScaledVector(this.up, b).addScaledVector(this.dir, d)
    this.a = a; this.b = b
    this.light.target.position.copy(c)
    this.light.position.copy(c).addScaledVector(this.dir, 130)
  }

  covers = (x, y, z, r) => {
    const u = this.right, v = this.up, far = this.reach + r
    return Math.abs(x * u.x + y * u.y + z * u.z - this.a) < far && Math.abs(x * v.x + y * v.y + z * v.z - this.b) < far
  }
}
