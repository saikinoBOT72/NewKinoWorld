// ブラウザらしい動きを止めて、アプリのように見せる。全画面、横向き、画面を暗くしない、戻ったらつなぎ直す、端末に残す。
const FORM = 'input, textarea, select'      // 字を入れる所だけは、ふつうに触れる

// isLost = つながりが切れているか
export function likeApp(isLost: () => boolean) {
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

  const leave = (e: Event) => { if (navigator.userActivation?.hasBeenActive) e.preventDefault() }      // 間違って閉じる前に、確かめる
  addEventListener('beforeunload', leave)
  const again = () => { removeEventListener('beforeunload', leave); location.reload() }
  let dark = false      // 裏にいる間に、描く道具が取り上げられた
  document.addEventListener('webglcontextlost', () => { if (document.hidden) dark = true; else again() }, true)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return
    if (dark || isLost()) again(); else stayOn()
  })
  // 2回目からすぐ開き、1人用は電波が無くても遊べる
  if (import.meta.env.PROD) navigator.serviceWorker?.register('sw.js').catch(() => {})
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
