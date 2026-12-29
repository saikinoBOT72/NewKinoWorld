// 時刻の光と空の色。夜は、明かりが無ければほぼ真っ暗。太陽と月の向きと色を決め、作った光の全部、霧、空、海に同じ値を渡す。
import { Color, DirectionalLight, HemisphereLight, Vector3 } from 'three'
import { hour } from '#shared/day.ts'

export const EVENING = { night: false, way: .823 }      // 始めの画面の時刻
export const WAY = new Vector3()      // 今照らしている方 (昼は太陽、夜は月) の向き
export const TONES = new Float32Array(12)      // 地平の色、真上の色、太陽のまわりに足す色、太陽の向き。画面に出す色のまま
export const MOON = { value: new Vector3() }, CLOUD = { value: new Color() }, STARS = { value: 0 }
export const GLIM = { value: new Color() }      // 光を受けない材質 (海、土ぼこり) に掛ける明るさ

// 太陽の通り道。東 (+X) から出て、少し北 (-Z) へ傾いて昇り、西へ沈む
const EAST = new Vector3(1, 0, 0), NOON = new Vector3(0, .43, -.31).normalize()
const along = (out: Vector3, turn: number) => out.copy(EAST).multiplyScalar(Math.cos(turn * Math.PI)).addScaledVector(NOON, Math.sin(turn * Math.PI))

// 太陽の高さ (-1〜1) ごとの色。間はなめらかにつなぐ。太陽と月は、どちらの光も無い高さ0で入れかわる
interface Mood { up: number; light: number; power: number; sky: number; soil: number; fill: number; low: number[]; high: number[]; glow: number[]; cloud: number[]; glim: number[]; stars: number }
const MOODS: Mood[] = [
  { up: -.25, light: 0x86a8ff, power: .07, sky: 0x5f84e6, soil: 0x3d4a70, fill: .025, low: [.026, .034, .052], high: [.012, .017, .034], glow: [0, 0, 0], cloud: [.03, .038, .058], glim: [.006, .009, .016], stars: 1 },
  { up: -.09, light: 0x86a8ff, power: .1, sky: 0x7c8ad2, soil: 0x545470, fill: .17, low: [.13, .11, .17], high: [.04, .053, .11], glow: [.12, .035, -.015], cloud: [.12, .105, .165], glim: [.07, .072, .11], stars: .35 },
  { up: 0, light: 0xff7a48, power: 0, sky: 0xaaa2cc, soil: 0x7a6a6c, fill: .6, low: [.47, .37, .43], high: [.18, .22, .39], glow: [.36, .12, -.08], cloud: [.55, .4, .43], glim: [.42, .37, .42], stars: 0 },
  { up: .14, light: 0xff9a5c, power: 3.1, sky: 0xbcbde2, soil: 0x8c7f76, fill: .88, low: [.68, .57, .59], high: [.31, .37, .55], glow: [.31, .13, -.08], cloud: [.83, .69, .66], glim: [.85, .78, .76], stars: 0 },
  { up: .429, light: 0xffbe84, power: 4.4, sky: 0xc3c8e6, soil: 0x94897c, fill: 1, low: [.70, .635, .65], high: [.36, .44, .60], glow: [.24, .115, -.06], cloud: [.83, .79, .79], glim: [1, 1, 1], stars: 0 },
  { up: .811, light: 0xffe6c6, power: 4.6, sky: 0xc6d2ec, soil: 0x968d80, fill: 1.06, low: [.69, .69, .71], high: [.33, .47, .66], glow: [.13, .09, .02], cloud: [.86, .85, .85], glim: [1.05, 1.07, 1.1], stars: 0 },
]
const PAINTS = MOODS.map(m => ({ light: new Color(m.light), sky: new Color(m.sky), soil: new Color(m.soil) }))

// 作った光の全部。景色と手の武器で、場面が違っても同じ明るさにする
const suns: DirectionalLight[] = [], skies: { light: HemisphereLight; strength: number }[] = []
export const sunlight = () => { const light = new DirectionalLight(); suns.push(light); return light }
export const skylight = (strength: number) => { const light = new HemisphereLight(); skies.push({ light, strength }); return light }

export function setHour({ night, way }: ReturnType<typeof hour>) {
  const sun = along(SUN, night ? way + 1 : way)
  along(MOON.value, .2 + way * .6)      // 月は、少し昇った所から
  WAY.copy(night ? MOON.value : sun)
  let n = 1
  while (n < MOODS.length - 1 && MOODS[n]!.up < sun.y) n++
  const a = MOODS[n - 1]!, b = MOODS[n]!, p = PAINTS[n - 1]!, q = PAINTS[n]!, t = Math.max(0, Math.min(1, (sun.y - a.up) / (b.up - a.up))), mix = (x: number, y: number) => x + (y - x) * t
  for (const light of suns) { light.color.lerpColors(p.light, q.light, t); light.intensity = mix(a.power, b.power) }
  for (const { light, strength } of skies) { light.color.lerpColors(p.sky, q.sky, t); light.groundColor.lerpColors(p.soil, q.soil, t); light.intensity = strength * mix(a.fill, b.fill) }
  for (const [k, name] of (['low', 'high', 'glow'] as const).entries()) for (let c = 0; c < 3; c++) TONES[k * 3 + c] = mix(a[name][c]!, b[name][c]!)
  sun.toArray(TONES, 9)
  for (const [to, name] of [[CLOUD.value, 'cloud'], [GLIM.value, 'glim']] as const) to.setRGB(mix(a[name][0]!, b[name][0]!), mix(a[name][1]!, b[name][1]!), mix(a[name][2]!, b[name][2]!))
  STARS.value = mix(a.stars, b.stars)
}
const SUN = new Vector3()
setHour(EVENING)
