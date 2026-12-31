// 足の運び。サーバーが1刻みに1回進めてほかの人へ送り、姿勢 (pose.ts) が足の通り道を聞く。
import { TICK, type Body, type Gait } from './protocol.ts'
import { ease, mix } from './turn.ts'

export const newGait = (): Gait => ({ step: 0, pace: 0, way: 0, low: 0, air: 0, swing: 0 })
const SIDE = 1.65, BACK = 2.2      // 進む向き (ラジアン) が SIDE までは前へ、BACK からは後ずさり。間は今のまま (横へ動きながら見回しても、体が反対へ向かない)
const near = (from: number, to: number, k: number) => Math.abs(to - from) < .01 ? to : from + (to - from) * k

// 1周 (左右1歩ずつ) で進む長さ (m)。速いほど大またになり、足の回る速さはあまり変わらない。横へは、足が交差しないように小またで
const cycle = (pace: number, low: number, way: number) => (.55 + .45 * pace) * (1 - .2 * low) * (1 - .2 * Math.abs(Math.sin(way)))
// 1周のうち、足が地面についている長さ (m)。脚の届く所まで。残りは宙に浮いて進む
const planted = (pace: number, low: number, way: number) => Math.min(.62 * cycle(pace, low, way), mix(.66 + .025 * pace, .56, low) * (1 - .35 * Math.abs(Math.sin(way))))

export function stride(g: Gait, { vx, vz, yaw, crouch, ground }: Body) {
  const c = Math.cos(yaw), s = Math.sin(yaw), speed = Math.hypot(vx, vz), go = speed > .15 ? Math.atan2(vx * c - vz * s, -vx * s - vz * c) : 0
  const flip = go - Math.sign(go) * Math.PI, back = Math.abs(go) > BACK || Math.abs(go) > SIDE && Math.abs(flip - g.way) < Math.abs(go - g.way)
  g.pace = near(g.pace, speed, .3)
  g.way = near(g.way, back ? flip : go, .22)
  g.low = near(g.low, +crouch, .28)
  g.air = ground ? near(g.air, 0, .3) : Math.min(1, g.air * 1.35 + .04)      // 段差で一瞬浮いただけなら、ほとんど変わらない
  if (g.pace) g.step = (g.step + (back ? -1 : 1) * g.pace * (1 - g.air) / TICK / cycle(g.pace, g.low, g.way) + 1) % 1
}

// 片足の、いまの通り道。go = 進む向きへの場所 (m、体の下が0)、up = 足の指の付け根の高さ、tip = かかとの上がり (ラジアン)、over = 浮いて前へ運ぶ途中のぐあい (0〜1)
export interface Track { go: number; up: number; tip: number; over: number }
export interface Beat { on: number; run: number; share: number; left: Track; right: Track }      // on = 動いているぐあい、run = 両足が浮く走りのぐあい、share = 地面についている割合

export function beat({ step, pace, way, low }: Pick<Gait, 'step' | 'pace' | 'way' | 'low'>): Beat {
  const on = ease(pace / .9), far = planted(pace, low, way), share = far / cycle(pace, low, way), run = ease((.56 - share) / .26), high = (.04 + .042 * pace) * (1 - .5 * low), off = .55 + .3 * run, land = -.18 * (1 - .6 * run), set = .07 * (1 - low)      // set = 前へ着きすぎない分
  const track = (at: number): Track => {
    // 地面の上: 地面と同じ速さで後ろへ流れ、終わりにかかとから上がる
    if (at < share) { const p = at / share; return { go: on * (far * (.5 - p) - set), up: 0, tip: on * (land * (1 - ease(p / .25)) + off * ease((p - .45) / .55)), over: 0 } }
    // 宙: 後ろではね上げ、ひざから前へ
    const u = (at - share) / (1 - share), over = u * (1 - u) ** 1.6 / .177, slip = -.8 * far * (u * (1 - u) ** 2 - u * u * (1 - u))
    return { go: on * (far * (ease(u) - .5) + slip - set), up: on * high * over, tip: on * (mix(off, land, ease(u / .85)) + .55 * run * over), over: on * over }
  }
  return { on, run, share, left: track(step), right: track((step + .5) % 1) }
}
