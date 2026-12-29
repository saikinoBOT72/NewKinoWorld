// 保存の検査。歩いて物を落とし、やめる、読み直す、急に閉じるのどれでも続きから始まる。2つ目のタブで開くと、前のタブは始めの画面に戻る。
import { PC, PHONE, at, bad, facts, open, press, url } from './base.mjs'

const enter = async (page, mode, what) => {
  await page.waitForFunction(() => document.body.dataset.scene === 'start')
  await press(page, `#start .${mode}`)
  await page.waitForFunction(() => document.documentElement.dataset.link === 'on' && document.documentElement.dataset.at && document.body.dataset.scene === 'play', null, { timeout: 15000 }).catch(() => bad.push(`${what}: 入れない`))
  await page.waitForTimeout(500)
}

export async function save() {
  await Promise.all([['1人用 PC', PC, 'alone'], ['1人用 iPhone', PHONE, 'alone'], ['サーバー PC', PC, 'online']].map(async ([name, device, mode]) => {
    const page = await open(`保存 ${name}`, device, mode, '?lag=0'), touch = device === PHONE, context = page.context()
    // 少し歩き、手元の2つ目を落とす
    if (touch) {
      const cdp = await context.newCDPSession(page), finger = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 100, y }] : [] })
      await finger('touchStart', 300); await finger('touchMove', 255); await page.waitForTimeout(1500); await finger('touchEnd')
    } else { await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW') }
    if (touch) await page.tap('#open'); else await page.keyboard.press('Tab')
    await press(page, '[data-slot="1"]'); await press(page, '#bag .drop')
    if (touch) await page.tap('#shut'); else await page.keyboard.press('Tab')
    await page.waitForTimeout(700)
    const was = { ...await at(page), bag: (await facts(page)).bag }
    if (was.bag.split(' ')[1]) bad.push(`保存 ${name}: 落とせない ${was.bag}`)
    const same = async (p, how) => {
      const now = { ...await at(p), ...await facts(p) }
      if (Math.hypot(now.x - was.x, now.z - was.z) > .1 || now.bag !== was.bag || !now.loose.startsWith('1 ')) bad.push(`保存 ${name}: ${how}と、続きでない ${was.x} ${was.z} → ${now.at}、${now.bag}、${now.loose}`)
    }
    if (touch) await page.tap('#gear'); else { await page.waitForTimeout(800); await page.keyboard.press('Escape'); await page.evaluate(() => document.exitPointerLock()) }
    await page.waitForFunction(() => document.body.dataset.scene === 'settings')
    await press(page, '#settings .leave')
    await enter(page, mode, `保存 ${name}`); await same(page, 'やめる')
    page.on('dialog', d => d.accept())
    await page.reload()
    await enter(page, mode, `保存 ${name}`); await same(page, '読み直す')
    await page.waitForTimeout(6000)
    const next = await context.newPage()
    next.on('pageerror', e => bad.push(`保存 ${name}: ${e.message}`))
    await next.goto(url + '?lag=0')
    await enter(next, mode, `保存 ${name} 2つ目`)
    // 裏のタブは描かないので、前に出してから見る
    await next.waitForTimeout(6000)
    await page.bringToFront()
    await page.waitForFunction(() => document.body.dataset.scene === 'start' && document.querySelector('#start').textContent.includes('別の画面'), null, { timeout: 8000 }).catch(() => bad.push(`保存 ${name}: 前のタブが閉じない`))
    await next.bringToFront(); await next.waitForTimeout(500); await same(next, '2つ目のタブで開く')
    if ((await facts(next)).link !== 'on') bad.push(`保存 ${name}: 2つ目のタブが切れる`)
    await next.close({ runBeforeUnload: false }); await page.close({ runBeforeUnload: false })
    const last = await context.newPage()
    await last.goto(url + '?lag=0')
    await enter(last, mode, `保存 ${name} 閉じた後`); await same(last, '急に閉じる')
    console.log(`保存 ${name}: ${(await facts(last)).at}、${(await facts(last)).bag.trim()}`)
    await context.close()
  }))
}
