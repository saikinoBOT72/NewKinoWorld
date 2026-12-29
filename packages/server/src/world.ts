// 世界の進行。正しい状態はここだけが持つ。届いた物は信じず、必ず確かめる。
import type { Link } from '#shared/link.ts'
import { move, newBody, type Place } from '#shared/move.ts'
import { BUTTON, KIND, REFUSE, SEND, SIGHT, TICK, VERSION, kindOf, packRefuse, packState, packWelcome, readHello, readInputs, type Body, type Input } from '#shared/protocol.ts'

export const MAX_PEOPLE = 64
const AHEAD = 8              // 通信の乱れで、まとめて進めてよい刻み
const WAITING = 30           // ためておける操作
const TALK = 90              // 続けて受け取れる通信の数。1刻みに2つずつ戻る
const HELLO = 10 * TICK      // あいさつを待つ時間
const QUIET = 10             // 操作がこれだけ届かなければ、手を放したものとして進める
const SPREAD = 2.4, APART = 1.2      // 目覚める所は、浜の印のまわりに渦の形で散らす

type Man = Body & { id: number }

interface Guest {
  link: Link
  since: number
  talk: number
  me: Man | null
  waiting: { seq: number; input: Input }[]
  heard: number      // 受け取った最後の操作
  ack: number        // 進めた最後の操作
  least: number      // この1秒で、いちばん少なかった待ちの数
  quiet: number      // 操作が届かない刻み
  credit: number     // 進めてよい刻みの残り。速く送っても速く動けない
}

export class World {
  tick = 0
  #guests = new Set<Guest>()
  #lastId = 0
  #place: Place
  #spawn: [number, number]

  constructor(place: Place, spawn: [number, number]) { this.#place = place; this.#spawn = spawn }

  get people() { return [...this.#guests].flatMap(g => g.me ?? []) }

  join(link: Link) {
    const guest: Guest = { link, since: this.tick, talk: TALK, me: null, waiting: [], heard: 0, ack: 0, least: Infinity, quiet: 0, credit: 0 }
    this.#guests.add(guest)
    link.onClose = () => this.#guests.delete(guest)
    link.onData = data => {
      if (!this.#guests.has(guest) || guest.talk < 1) return
      guest.talk--
      try { this.#hear(guest, data) } catch (e) {
        if (!(e instanceof RangeError)) throw e
        this.#drop(guest)      // こわれたデータ
      }
    }
  }

  step() {
    this.tick++
    for (const g of this.#guests) {
      g.talk = Math.min(g.talk + 2, TALK)
      if (!g.me) { if (this.tick - g.since > HELLO) this.#drop(g); continue }
      g.credit = Math.min(g.credit + 1, AHEAD)
      while (g.credit > 0 && g.waiting.length) {
        const { seq, input } = g.waiting.shift()!
        move(g.me, input, this.#place)
        g.ack = seq
        g.quiet = 0
        g.credit--
      }
      // ずっと待ちが残るなら、その分だけ捨てる。遅れたままにしない
      g.least = Math.min(g.least, g.waiting.length)
      if (this.tick % TICK === 0) { g.waiting.splice(0, g.least); g.least = Infinity }
      if (++g.quiet > QUIET && g.credit > 0) {
        move(g.me, { right: 0, ahead: 0, yaw: g.me.yaw, pitch: g.me.pitch, buttons: g.me.crouch ? BUTTON.crouch : 0 }, this.#place)
        g.credit--
      }
    }
    if (Math.floor(this.tick * SEND / TICK) !== Math.floor((this.tick - 1) * SEND / TICK)) this.#tell()
  }

  #hear(g: Guest, data: Uint8Array) {
    if (kindOf(data) === KIND.hello) {
      if (g.me) return
      const reason = readHello(data).version !== VERSION ? REFUSE.version : this.people.length >= MAX_PEOPLE ? REFUSE.full : 0
      if (reason) { g.link.send(packRefuse(reason)); this.#drop(g); return }
      g.me = this.#wake()
      g.link.send(packWelcome(g.me.id))
    } else if (kindOf(data) === KIND.input && g.me) {
      const { seq, inputs } = readInputs(data)
      inputs.forEach((input, n) => {
        const at = seq - inputs.length + 1 + n
        if (at <= g.heard) return
        g.heard = at
        g.waiting.push({ seq: at, input })
      })
      if (g.waiting.length > WAITING) g.waiting.splice(0, g.waiting.length - WAITING)
    }
  }

  #tell() {
    const people = this.people
    for (const { me, ack, link } of this.#guests)
      if (me) link.send(packState({ tick: this.tick, ack, me, people: people.filter(p => p !== me && Math.hypot(p.x - me.x, p.z - me.z) <= SIGHT) }))
  }

  // 島の真ん中を向いて目覚める
  #wake(): Man {
    const id = this.#newId(), n = id % MAX_PEOPLE, far = Math.sqrt(n) * APART
    const x = this.#spawn[0] + Math.cos(n * SPREAD) * far, z = this.#spawn[1] + Math.sin(n * SPREAD) * far
    return { id, ...newBody(x, z, this.#place), yaw: Math.atan2(x, z) }
  }

  #drop(g: Guest) { this.#guests.delete(g); g.link.close() }

  #newId() {
    const used = new Set(this.people.map(p => p.id))
    do this.#lastId = this.#lastId % 65535 + 1; while (used.has(this.#lastId))
    return this.#lastId
  }
}
