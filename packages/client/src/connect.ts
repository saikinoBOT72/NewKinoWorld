// つなぎ方を選ぶ。1人用は、隠れたときと閉じる前にも保存させる。alone は裏側のサーバー (1人用)、online はこのページを配ったサーバー。?lag=遅れ,取りこぼし%,ばらつき。
import type { Clock } from '#shared/clock.ts'
import { DEV_LAG, lagged, parseLag } from '#shared/lag.ts'
import type { Link } from '#shared/link.ts'

export type Mode = 'alone' | 'online'

const ALONE = '1'.repeat(32), KEY = 'key'
let mine = ''
// 自分だと分かる鍵。みんなで遊ぶ分は、初めに作って端末に置く
export function keyFor(mode: Mode): string {
  if (mode === 'alone') return ALONE
  try { mine ||= localStorage.getItem(KEY) ?? '' } catch { /* 置けないときは、開いている間だけ */ }
  if (!mine) {
    mine = [...crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, '0')).join('')
    try { localStorage.setItem(KEY, mine) } catch { /* 同じ */ }
  }
  return mine
}

const SLOW = 1000, GIVE_UP = 3000      // 保存を待つ、終わるのを待つ長さ (ミリ秒)
let saving: (() => Promise<void>) | null = null
// 1人用なら、今すぐ保存して待つ。読み直す前に使う
export const saved = async () => { await saving?.() }

function workerLink(): Link {
  navigator.storage?.persist?.().catch(() => {})      // 端末の空きが減っても、消されにくくする
  const worker = new Worker(new URL('../../server/entry/worker.ts', import.meta.url), { type: 'module' })
  const save = () => worker.postMessage('save'), hide = () => { if (document.hidden) save() }
  let heard = () => {}
  const over = () => { heard(); saving = null; worker.onmessage = worker.onerror = null; document.removeEventListener('visibilitychange', hide); removeEventListener('beforeunload', save); link.onClose() }
  const link: Link = { send: data => worker.postMessage(data), close: () => { worker.postMessage('bye'); setTimeout(() => worker.terminate(), GIVE_UP); over() }, onData() {}, onClose() {} }
  worker.onmessage = (e: MessageEvent<Uint8Array | 'saved' | null>) => { if (e.data === 'saved') heard(); else if (e.data) link.onData(e.data); else over() }
  worker.onerror = over
  saving = () => new Promise(done => { heard = done; setTimeout(done, SLOW); save() })
  document.addEventListener('visibilitychange', hide)
  addEventListener('beforeunload', save)
  return link
}

function socketLink(url: string): Link {
  const socket = new WebSocket(url), early: Uint8Array[] = []
  socket.binaryType = 'arraybuffer'
  const link: Link = {
    send(data) {
      if (socket.readyState === WebSocket.CONNECTING) early.push(data)
      else if (socket.readyState === WebSocket.OPEN) socket.send(data as Uint8Array<ArrayBuffer>)
    },
    close: () => socket.close(),
    onData() {},
    onClose() {},
  }
  socket.onopen = () => early.forEach(data => link.send(data))
  socket.onmessage = e => link.onData(new Uint8Array(e.data as ArrayBuffer))
  socket.onclose = () => link.onClose()
  return link
}

export function connect(mode: Mode, query: URLSearchParams, clock: Clock, dev: boolean): Link {
  const link = mode === 'online' ? socketLink(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`) : workerLink()
  const text = query.get('lag'), lag = text === null ? (dev ? DEV_LAG : null) : parseLag(text)
  return lag ? lagged(link, lag, clock) : link
}
