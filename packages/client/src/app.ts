// ブラウザらしい動きを止めて、アプリのように見せる。全画面、横向き、画面を暗くしない、端末に残す、自動で新しい版にする。
const CHECK = 5 * 60000, FRESH = 10000, REST = 5000      // 新しい版を調べる間かく、開いてすぐとみなす時間、手を止めたとみなす時間 (ミリ秒)
const FORM = 'input, textarea, select'      // 字を入れる所だけは、ふつうに触れる

const AGAIN = 'again'
// 読み直す前に遊んでいた遊び方。1回だけ返す
export function before() {
  try { const mode = sessionStorage.getItem(AGAIN); sessionStorage.removeItem(AGAIN); return mode } catch { return null }
}

// playing = 今の遊び方。遊んでいなければ null。save = 読み直す前に、保存を待つ
export function likeApp(playing: () => string | null, save: () => Promise<void>) {
  // スクロール、長押しの虫めがねとメニュー、2本指と2回たたく拡大、なぞって選ぶ、絵を引きずる
  const block = (e: Event) => { if (e.cancelable && !(e.target instanceof Element && e.target.closest(FORM))) e.preventDefault() }
  for (const name of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu', 'selectstart', 'dragstart', 'drop', 'dragover'])
    document.addEventListener(name, block, { passive: false })
  // PCの、Ctrl+ホイールの拡大と、マウスの真ん中のボタンでのスクロール
  addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault() }, { passive: false })
  addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault() })

  // 指で触ったら全画面と横向きにする。できない機種 (iPhone) では何も起きない
  addEventListener('pointerup', e => {
    if (e.pointerType === 'mouse') return
    if (!document.fullscreenElement && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches)
      document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(sideways, () => {})
    stayOn()
  })
  sideways()
  stayOn()

  const leave = (e: Event) => { if (playing() && navigator.userActivation?.hasBeenActive) e.preventDefault() }      // 間違って閉じる前に、確かめる
  addEventListener('beforeunload', leave)
  const again = async () => {
    await save()
    const mode = playing()
    try { if (mode) sessionStorage.setItem(AGAIN, mode) } catch { /* 始めの画面から入り直す */ }
    removeEventListener('beforeunload', leave)
    location.reload()
  }
  let dark = false      // 裏にいる間に、描く道具が取り上げられた
  document.addEventListener('webglcontextlost', () => { if (document.hidden) dark = true; else again() }, true)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return
    if (dark) again(); else stayOn()
  })
  if (import.meta.env.PROD) keepNew(again)
}

function sideways() {
  const o = screen.orientation as ScreenOrientation & { lock?(to: string): Promise<void> }
  o?.lock?.('landscape').catch(() => {})
}

let lock: WakeLockSentinel | null = null, asking = false
async function stayOn() {
  if (asking || document.hidden || lock && !lock.released) return
  asking = true
  lock = await navigator.wakeLock?.request('screen').catch(() => null) ?? null
  asking = false
}

// 2回目からすぐ開き、1人用は電波が無くても遊べる。新しい版は、開いたとき、戻ったとき、5分ごとに調べる。
// 入ったら読み直す。遊んでいる最中なら、手を止めるか、戻ってくるまで待つ
function keepNew(reload: () => void) {
  const { serviceWorker } = navigator
  if (!serviceWorker) return
  let ready = false, seen = performance.now(), touched = -Infinity
  let kept = serviceWorker.controller !== null      // 初めて残したときは、読み直さない
  const fingers = new Set<number>(), look = () => { serviceWorker.getRegistration().then(r => r?.update()).catch(() => {}) }
  const change = () => {
    const now = performance.now()
    if (fingers.size) touched = now
    if (ready && !document.hidden && (now - seen < FRESH || now - touched > REST)) { ready = false; reload() }
  }
  for (const name of ['keydown', 'pointerdown', 'pointermove']) addEventListener(name, () => { touched = performance.now() }, { passive: true })
  addEventListener('pointerdown', e => fingers.add(e.pointerId), { passive: true })
  for (const name of ['pointerup', 'pointercancel'] as const) addEventListener(name, e => fingers.delete(e.pointerId), { passive: true })
  serviceWorker.addEventListener('controllerchange', () => { ready = kept; kept = true; change() })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { seen = performance.now(); change(); look() } })
  setInterval(change, 1000)
  setInterval(look, CHECK)
  serviceWorker.register('sw.js').catch(() => {})
}
