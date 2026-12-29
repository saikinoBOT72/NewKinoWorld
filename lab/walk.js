// 仮の歩き。地面の高さだけを見て、歩く、走る、しゃがむ、跳ぶ。急な坂は登れず、海は胸までで止まる。
const SPEED = { run: 5.5, walk: 3, duck: 1.6 }, EYE = { stand: 1.75, duck: .85 }
const GRAVITY = 14, JUMP = Math.sqrt(2 * GRAVITY * 1.1), STEEP = Math.tan(50 * Math.PI / 180), DEEP = -1.2, STEP = 1 / 60

export class Walk {
  constructor(height) { this.height = height; this.put(0, 0) }
  put(x, z) {
    Object.assign(this, { x, z, y: this.height(x, z), vx: 0, vz: 0, vy: 0, ground: true, eye: EYE.stand, speed: 0 })
  }

  // move = [右, 手前] を見ている向き yaw に合わせて進む
  update(dt, { move, run, duck, jump }, yaw) {
    if (jump && this.ground && this.#slope() < STEEP) { this.vy = JUMP; this.ground = false }
    const fast = duck ? SPEED.duck : run ? SPEED.run : SPEED.walk, c = Math.cos(yaw), s = Math.sin(yaw)
    const wx = (move[0] * c + move[1] * s) * fast, wz = (move[1] * c - move[0] * s) * fast
    for (let left = Math.min(dt, .25); left > 1e-6; left -= STEP) this.#step(Math.min(left, STEP), wx, wz)
    this.eye += ((duck ? EYE.duck : EYE.stand) - this.eye) * (1 - Math.exp(-dt * 14))
    this.speed = Math.hypot(this.vx, this.vz)
  }

  #step(dt, wx, wz) {
    const grip = 1 - Math.exp(-dt * (this.ground ? 12 : 2.5))
    this.vx += (wx - this.vx) * grip
    this.vz += (wz - this.vz) * grip
    // 登れない所では、横へ滑れる向きだけ進む
    const dx = this.vx * dt, dz = this.vz * dt
    if (this.#free(dx, dz)) { this.x += dx; this.z += dz }
    else if (this.#free(dx, 0)) { this.x += dx; this.vz = 0 }
    else if (this.#free(0, dz)) { this.z += dz; this.vx = 0 }
    else this.vx = this.vz = 0
    const floor = this.height(this.x, this.z)
    if (this.ground && floor > this.y - .3) { this.y = floor; this.vy = 0; return }      // 下り坂で浮かない
    this.ground = false
    this.vy -= GRAVITY * dt
    this.y += this.vy * dt
    if (this.y <= floor) { this.y = floor; this.vy = 0; this.ground = true }
  }

  // 足もとの坂。急な所を跳び続けて登れないようにする
  #slope() {
    const { x, z } = this, h = this.height
    return Math.hypot(h(x + .4, z) - h(x - .4, z), h(x, z + .4) - h(x, z - .4)) / .8
  }

  #free(dx, dz) {
    const far = Math.hypot(dx, dz)
    if (!far) return true
    // 少し先の高さで坂を見る。下りはいつでも行ける
    const here = this.height(this.x, this.z), k = .4 / far, next = this.height(this.x + dx, this.z + dz), rise = this.height(this.x + dx * k, this.z + dz * k) - here
    if (next < DEEP && next < here) return false
    return rise <= STEEP * .4 || this.y > next + .05 && !this.ground
  }
}
