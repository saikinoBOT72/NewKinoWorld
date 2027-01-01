// 音を鳴らす所。1回の音と、鳴り続ける輪を、場所と距離と壁と部屋のひびきを付けて混ぜる。画面に触れるまで、ブラウザは音を出させない。
import table from '#content/sounds.json' with { type: 'json' }
import type { Box, Point } from '#shared/boxes.ts'
import type { Place } from '#shared/move.ts'
import { airy, hidden, loudness } from './ears.ts'
import { onSettings, settings } from './settings.ts'

const FILES = import.meta.glob<string>('../../../assets/sounds/*.mp3', { eager: true, query: '?url', import: 'default' })
const LIST = table.list as unknown as Record<string, [near: number, far: number, gain: number, vary: number]>
const PAD = .1      // 輪の前後の余り (秒)。tools/sound/dsp.py の save と同じ
const MOST = 28, SPEED = 340, DULL = 750, LOST = .5      // 一度に鳴る数、音の速さ (m/秒)、壁の向こうの音のこもり (Hz) と大きさ
const REST = 1.5, KEEP = 45      // 輪が静かになってから止めるまでと、中身を捨てるまで (秒)

export interface Where { at?: Point; own?: Box; gain?: number; rate?: number; wait?: number; cut?: number; sky?: boolean; high?: boolean; reach?: number }      // reach = 聞こえる遠さに掛ける数、own = 音を出す物の箱 (自分の壁で弱めない)、high = 木の上の声 (間の幹を壁と数えない)、sky = 外の自然の音 (屋内でこもる)
interface Ring { source: AudioBufferSourceNode; cut: BiquadFilterNode; gain: GainNode; pan?: PannerNode; want: number; quiet: number; look: number; hid: boolean }

export class Mixer {
  #c = new AudioContext({ latencyHint: 'interactive' })
  #out = this.#c.createGain()
  #world = this.#c.createGain()
  #nature = this.#c.createBiquadFilter()
  #dim = this.#c.createGain()
  #wet = this.#c.createGain()
  #halls: GainNode[]
  #names = new Map<string, string[]>()
  #sounds = new Map<string, Promise<AudioBuffer>>()
  #ready = new Map<string, AudioBuffer>()
  #rings = new Map<string, Ring>()
  #spent = new Map<string, number>()      // 使わなくなった輪の中身と、その時刻
  #last = new Map<string, number>()
  #playing = 0
  #place: Place
  #eye: Point = { x: 0, y: 0, z: 0 }
  #closed = -1      // 変わったら、外の音のこもりを直す

  constructor(place: Place) {
    this.#place = place
    for (const path of Object.keys(FILES).sort()) { const name = path.match(/([^/]+)-\d+\.mp3$/)![1]!; this.#names.set(name, [...this.#names.get(name) ?? [], path]) }
    const c = this.#c, limit = new DynamicsCompressorNode(c, { threshold: -9, knee: 9, ratio: 12, attack: .002, release: .18 })
    this.#nature.type = 'lowpass'
    this.#nature.connect(this.#dim).connect(this.#out)
    this.#world.connect(this.#out)
    this.#halls = [hall(c, 1.3, .035, 2600), hall(c, .42, .004, 5200)].map(ir => { const v = new ConvolverNode(c, { buffer: ir }), g = c.createGain(); this.#wet.connect(v).connect(g).connect(this.#out); return g })      // 外 (森と丘の返り) と、部屋
    this.#out.connect(limit).connect(c.destination)
    onSettings(() => { glide(this.#out.gain, settings.volume ** 2, c.currentTime, .03); this.#closed = -1 })
    const wake = () => { if (!document.hidden && c.state !== 'running') c.resume().catch(() => {}) }
    for (const e of ['pointerup', 'touchend', 'keydown'] as const) addEventListener(e, wake, { capture: true, passive: true })
    document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend(); else wake() })
    // 1回の音は先に読んでおく。輪は、要るときに読む
    for (const [name, paths] of this.#names) if (LIST[name]?.[3]) for (const p of paths) this.#load(p)
  }

  #load(path: string) {
    let s = this.#sounds.get(path)
    if (!s) {
      s = fetch(FILES[path]!).then(r => r.arrayBuffer()).then(b => this.#c.decodeAudioData(b))
      s.then(b => this.#ready.set(path, b), () => this.#sounds.delete(path))
      this.#sounds.set(path, s)
    }
    return this.#ready.get(path)
  }

  // 聞く人。closed = 屋内のぐあい (ears.ts の shelter)。毎コマ呼ぶ
  hear(eye: Point, yaw: number, pitch: number, closed: number) {
    const { currentTime: now, listener: l } = this.#c, c = Math.cos(pitch), way = [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c] as const, up = [Math.sin(yaw) * Math.sin(pitch), c, Math.cos(yaw) * Math.sin(pitch)] as const
    this.#eye = { x: eye.x, y: eye.y, z: eye.z }
    if (l.positionX) for (const [p, v] of [[l.positionX, eye.x], [l.positionY, eye.y], [l.positionZ, eye.z], [l.forwardX, way[0]], [l.forwardY, way[1]], [l.forwardZ, way[2]], [l.upX, up[0]], [l.upY, up[1]], [l.upZ, up[2]]] as const) put(p, v)
    else { l.setPosition(eye.x, eye.y, eye.z); l.setOrientation(...way, ...up) }
    if (closed !== this.#closed) {
      this.#closed = closed
      glide(this.#nature.frequency, 20000 * (900 / 20000) ** closed, now, .15)
      glide(this.#dim.gain, (1 - .62 * closed) * settings.nature, now, .15)
      glide(this.#halls[0]!.gain, .55 * (1 - closed), now, .15)
      glide(this.#halls[1]!.gain, .7 * closed, now, .15)
    }
    this.#sweep(now)
  }

  #pan(at: Point) { return new PannerNode(this.#c, { panningModel: settings.quality ? 'HRTF' : 'equalpower', rolloffFactor: 0, positionX: at.x, positionY: at.y, positionZ: at.z }) }
  #far(at: Point) { return Math.hypot(at.x - this.#eye.x, at.y - this.#eye.y, at.z - this.#eye.z) }

  // 1回鳴らす。at が無ければ、自分の手元
  play(name: string, { at, own, gain = 1, rate = 1, wait = 0, cut = 20000, sky, high, reach = 1 }: Where = {}) {
    const [near, full, loud, vary] = LIST[name]!, far = full * reach, c = this.#c, d = at ? this.#far(at) : 0, paths = this.#names.get(name)!
    if (c.state !== 'running' || d > far || this.#playing >= MOST) return
    let n = Math.floor(Math.random() * paths.length)
    if (n === this.#last.get(name)) n = (n + 1) % paths.length      // 同じ音を続けない
    this.#last.set(name, n)
    const buffer = this.#load(paths[n]!)
    if (!buffer) return
    const hid = !!at && !high && hidden(this.#eye, at, this.#place, own), power = loud * gain * loudness(d, near, far) * (hid ? LOST : 1) * (.86 + Math.random() * .28)
    const source = new AudioBufferSourceNode(c, { buffer, playbackRate: rate * (1 + (Math.random() * 2 - 1) * vary) }), dull = new BiquadFilterNode(c, { type: 'lowpass', frequency: Math.min(cut, airy(d), hid ? DULL : 20000), Q: .3 }), level = new GainNode(c, { gain: power })
    source.connect(dull).connect(level)
    const end = sky ? this.#nature : this.#world
    if (at) level.connect(this.#pan(at)).connect(end); else level.connect(end)
    level.connect(new GainNode(c, { gain: .16 + .5 * Math.min(1, d / 50) })).connect(this.#wet)      // 遠いほど、ひびきの割合が増える
    this.#playing++
    source.onended = () => { this.#playing--; level.disconnect() }
    source.start(c.currentTime + wait + d / SPEED)
  }

  // 輪を鳴らし続ける。毎コマ呼び、呼ばなくなるか gain が0なら静かに止まる。key = 同じ音の別の所
  ring(name: string, { at, own, gain = 1, rate = 1, cut = 20000, sky }: Where, key = name) {
    const c = this.#c, now = c.currentTime, d = at ? this.#far(at) : 0, [near, far, loud] = LIST[name] ?? [1, 1, 1], path = this.#names.get(name)![0]!
    let r = this.#rings.get(key)
    const want = gain * loud * (at ? loudness(d, near, far) : 1)
    if (want < .002 && !r || c.state !== 'running') return
    if (!r) {
      const buffer = this.#load(path)
      this.#spent.delete(path)
      if (!buffer) return
      const long = Math.round(buffer.duration - PAD * 2), source = new AudioBufferSourceNode(c, { buffer, loop: true, loopStart: PAD, loopEnd: PAD + long }), level = new GainNode(c, { gain: 0 }), dull = new BiquadFilterNode(c, { type: 'lowpass', frequency: cut, Q: .3 })
      r = { source, cut: dull, gain: level, want: 0, quiet: 0, look: 0, hid: false }
      source.connect(dull).connect(level)
      const end = sky ? this.#nature : this.#world
      if (at) { r.pan = this.#pan(at); level.connect(r.pan).connect(end); level.connect(new GainNode(c, { gain: .2 })).connect(this.#wet) } else level.connect(end)
      source.start(0, PAD + Math.random() * long)
      source.onended = () => { level.disconnect(); this.#spent.set(path, c.currentTime) }
      this.#rings.set(key, r)
    }
    if (at && now > r.look) { r.look = now + .3; r.hid = hidden(this.#eye, at, this.#place, own) }
    r.want = want * (r.hid ? LOST : 1)
    r.quiet = 0
    glide(r.source.playbackRate, rate, now, .3)
    glide(r.cut.frequency, Math.min(cut, at ? airy(d) : 20000, r.hid ? DULL : 20000), now, .12)
    if (at && r.pan) { put(r.pan.positionX, at.x); put(r.pan.positionY, at.y); put(r.pan.positionZ, at.z) }
  }

  // 大きさを合わせ、呼ばれなくなった輪を止めて、使わない中身を捨てる
  #sweep(now: number) {
    for (const [key, r] of this.#rings) {
      glide(r.gain.gain, r.want, now, .18)
      if (r.want >= .002) r.quiet = 0; else r.quiet ||= now
      if (r.quiet && now - r.quiet > REST) { r.source.stop(); this.#rings.delete(key) }
      r.want = 0
    }
    for (const [path, at] of this.#spent) if (now - at > KEEP) { this.#spent.delete(path); this.#ready.delete(path); this.#sounds.delete(path) }
  }

  get state() { return `${this.#c.state} ${this.#ready.size} ${[...this.#rings.keys()].join(',')} ${this.#playing}` }      // 検査が読む
}

// 目あての値へ、なめらかに。ほとんど同じなら、何もしない (予約がたまると重い)
const aims = new WeakMap<AudioParam, number>()
function glide(p: AudioParam, v: number, now: number, slow: number) {
  const was = aims.get(p)
  if (was !== undefined && (v === was || v && Math.abs(v - was) < was * .02)) return
  aims.set(p, v)
  p.setTargetAtTime(v, now, slow)
}
const put = (p: AudioParam, v: number) => { if (Math.abs(p.value - v) > .001) p.value = v }

// ひびき。long 秒で消え、first 秒から返り始め、後ほど cut (Hz) より高い音が先に消える
function hall(c: BaseAudioContext, long: number, first: number, cut: number) {
  const n = Math.round(c.sampleRate * long), ir = c.createBuffer(2, n, c.sampleRate)
  for (let side = 0; side < 2; side++) {
    const data = ir.getChannelData(side)
    let low = 0
    for (let k = Math.round(first * c.sampleRate); k < n; k++) {
      const t = k / c.sampleRate, soft = 1 - Math.exp(-2 * Math.PI * cut * (1 - .75 * t / long) / c.sampleRate), sparse = Math.min(1, .02 + t / long * 3)      // 始めはまばらに、だんだん密に
      low += soft * ((Math.random() < sparse ? (Math.random() * 2 - 1) / Math.sqrt(sparse) : 0) - low)
      data[k] = low * Math.exp(-6.9 * t / long)
    }
  }
  return ir
}
