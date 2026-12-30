// 地図と「よく使う」の検査。地図を開き、印を付け、動かし、寄り、消す。入り直しても残る。包帯を作ると、よく使うに並ぶ。
import { PC, PHONE, at, bad, clash, crate, facts, only, open, press } from './base.mjs'

export async function atlas() {
  const SIZES = [['PC', { ...PC, viewport: { width: 1366, height: 650 } }], ['iPhone', PHONE], ['小さいiPhone', { ...PHONE, viewport: { width: 667, height: 375 } }]]
  await Promise.all(SIZES.filter(only).map(async ([name, device]) => {
    const page = await open(`地図 ${name}`, device, 'alone', '?lag=100,2'), touch = name !== 'PC', cdp = await page.context().newCDPSession(page), say = text => bad.push(`地図 ${name}: ${text}`)
    const until = (what, run, arg, timeout = 8000) => page.waitForFunction(run, arg, { timeout }).catch(async () => { const f = await facts(page); say(`${what} ${f.atlas}、${f.bag}`); throw new Error(`地図 ${name}: 続けられない`) })
    const key = async (q, code) => { if (touch) await page.tap(q); else await page.keyboard.press(code) }, scene = (what, want) => until(what, w => document.body.dataset.scene === w, want)
    const read = async () => { await page.waitForTimeout(200); const [marks, scale] = (await facts(page)).atlas.split(';'); return { marks: marks ? marks.split(' ').map(m => m.split(',').map(Number)) : [], scale: Number(scale) } }
    const fingers = (type, ...all) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: all.map(([x, y], id) => ({ x, y, id })) })
    const tap = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)

    await key('#where', 'KeyM'); await scene('開かない', 'atlas')
    for (const c of await clash(page)) say(c)
    const { x, y, width, height } = await page.locator('#atlas').boundingBox(), cx = x + width / 2, cy = y + height / 2, me = await at(page)
    await tap(cx + 80, cy - 60)
    const one = await read(), [mark = [NaN, NaN]] = one.marks
    if (one.marks.length !== 1 || Math.abs((mark[0] - me.x) * one.scale - 80) > 2 || Math.abs((mark[1] - me.z) * one.scale + 60) > 2) say(`印の場所 ${mark} ${me.x} ${me.z} ${one.scale}`)
    // 右へ60動かすと、印も右へ60
    const pin = async () => { const r = await page.locator('#atlas .mark').boundingBox(); return { x: r.x, y: r.y } }, svg = () => page.evaluate(() => { const r = document.querySelector('#atlas .mark svg').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }), before = await pin()
    if (touch) { await fingers('touchStart', [cx, cy]); await fingers('touchMove', [cx + 20, cy]); await fingers('touchMove', [cx + 60, cy]); await fingers('touchEnd') }
    else { await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 60, cy, { steps: 4 }); await page.mouse.up() }
    const two = await read(), after = await pin()
    if (two.marks.length !== 1 || Math.abs(after.x - before.x - 60) > 2 || Math.abs(after.y - before.y) > 2) say(`動かない ${JSON.stringify([before, after, two])}`)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/atlas-${name}.png` })
    if (touch) { await fingers('touchStart', [cx - 40, cy], [cx + 40, cy]); await fingers('touchMove', [cx - 60, cy], [cx + 60, cy]); await fingers('touchMove', [cx - 80, cy], [cx + 80, cy]); await fingers('touchEnd') }
    else { await page.mouse.move(cx, cy); await page.mouse.wheel(0, -400) }
    const three = await read()
    if (three.marks.length !== 1 || !(three.scale > two.scale * 1.500)) say(`寄らない ${two.scale} → ${three.scale}`)
    // いちばん引いて、描く時間を見る
    if (!touch) await page.mouse.wheel(0, 9000); else for (let n = 0; n < 4; n++) { await fingers('touchStart', [cx - 120, cy], [cx + 120, cy]); await fingers('touchMove', [cx - 60, cy], [cx + 60, cy]); await fingers('touchMove', [cx - 25, cy], [cx + 25, cy]); await fingers('touchEnd') }
    const wide = await read()
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/atlas-wide-${name}.png` })
    const p = await svg(); await tap(p.x, p.y)
    if ((await read()).marks.length) say('印が消えない')
    await tap(cx - 70, cy + 40); await read()
    await key('#shut', 'KeyM'); await scene('閉じない', 'play')

    // 包帯を作る
    await crate(name, page, touch, cdp, device, until)
    await press(page, '[data-slot="35"]'); await press(page, '#bag .hand')
    await until('布が出ない', () => document.documentElement.dataset.bag.split(' ').slice(0, 30).includes('7:200'))
    await page.waitForTimeout(500); await key('#shut', 'KeyE'); await scene('閉じない', 'play'); await page.waitForTimeout(500)
    const star = '#craft [data-kind=often]', shown = () => page.evaluate(() => [...document.querySelectorAll('#craft .grid img')].filter(e => e.offsetWidth).length)
    await key('#open', 'Tab'); await scene('持ち物が開かない', 'bag')
    for (const c of await clash(page)) say(`持ち物 ${c}`)
    if (await page.getAttribute(star, 'aria-disabled') !== 'true') say('作る前から、よく使うが押せる')
    await press(page, '#craft [data-kind=tool]'); await press(page, '#craft .grid .cell >> nth=4'); await page.waitForTimeout(200); await press(page, '#craft .go')
    await until('作り始めない', () => document.documentElement.dataset.works)
    await key('#shut', 'Tab'); await scene('閉じない', 'play'); await page.waitForTimeout(500)
    await key('#open', 'Tab'); await scene('持ち物が開かない', 'bag'); await press(page, star); await page.waitForTimeout(200)
    if (await shown() !== 1 || await page.getAttribute(star, 'aria-pressed') !== 'true') say(`よく使うに ${await shown()} 個`)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/often-${name}.png` })
    const kept = await page.evaluate(() => [localStorage['marks alone'], localStorage.often])
    if (JSON.parse(kept[0]).length !== 1 || !kept[1].includes('bandage')) say(`残らない ${kept}`)
    console.log(`地図 ${name}: 印 ${mark}、1m ${one.scale} → ${three.scale} → ${wide.scale}画素、残した ${kept}`)
    await page.context().close()
  }))
}
