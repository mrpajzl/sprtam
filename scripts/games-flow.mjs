// Časová osa and Diktát in a real browser: the lists, a whole round of each by touch with a mistake on purpose, the
// result, the record, repeating the mistakes, the keyboard and the dark look.
//   node scripts/games-flow.mjs [base]   (default http://127.0.0.1:5179, the dev server: npx vite --port 5179 --host 127.0.0.1)
// SHOTS=<dir> saves screenshots there.
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'http://127.0.0.1:5179'
const shots = process.env.SHOTS
let failed = 0
const check = (ok, what) => { console.log(`${ok ? '✓' : '✗'} ${what}`); if (!ok) failed++ }
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => m.type() === 'error' && !/font|woff|403|Failed to load resource/i.test(m.text()) && errors.push(m.text()))
}
const shot = async (page, name) => { if (!shots) return; await page.waitForTimeout(450); await page.screenshot({ path: `${shots}/games-${name}.png` }) }
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
const p = await phone.newPage()
watch(p)
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)

// ── Časová osa ──
await p.goto(`${base}/casova-osa`)
await p.waitForSelector('.map-mode')
check(await p.locator('.map-mode').count() === 5, 'Časová osa lists 5 sets')
await shot(p, 'osa-list')
await p.goto(`${base}/casova-osa/cesko`)
await p.waitForSelector('.osa-slot')
check(await p.locator('.osa-event').count() === 1 && await p.locator('.osa-slot').count() === 2, 'a round starts with one event and two gaps')
check(!/\d{3,4}/.test(await p.locator('.osa-ask').innerText()), 'the asked event does not tell its year')
let right = 0
for (let i = 0; i < 9; i++) {
  await p.locator('.osa-slot').nth(i % 3 === 0 ? 0 : await p.locator('.osa-slot').count() - 1).tap()
  await p.waitForSelector('.osa-event.new')
  if (await p.locator('.osa-ask.ok').count()) right++
  const years = await p.locator('.osa-year').allInnerTexts()
  const ns = years.map((y) => Number(y.match(/\d+/)[0]) * (y.includes('př.') ? -1 : 1))
  check(ns.length === i + 2 && ns.every((n, k) => !k || n > ns[k - 1]), `event ${i + 1}: the line stays in order (${ns.join(', ')})`)
  if (i === 4) { check(!await wide(p), 'the line fits the phone'); await shot(p, 'osa-shown') }
  await p.locator('.map-next button').tap()
  if (i === 5) await shot(p, 'osa-ask')
}
await p.waitForSelector('.result')
check((await p.locator('.pct').innerText()).startsWith(`${right} / 9`), `the result counts ${right} of 9`)
check(await p.locator('.goal-done').count() === 1 && await p.evaluate(() => 'cesko' in JSON.parse(localStorage.getItem('sprtam:osa') ?? '{}')), 'the first result is a record, saved in the device')
await shot(p, 'osa-result')
if (right < 9) {
  await p.getByText(/Procvičit chyby/).tap()
  await p.waitForSelector('.osa-slot')
  check(await p.locator('.steps-meter i').count() === 9 - right, 'repeating asks only the mistakes')
}
await p.goto(`${base}/casova-osa/nic`)
check(await p.getByText('Tyhle dějiny tu nejsou').count() === 1, 'an unknown set says so')

// ── Diktát ──
await p.goto(`${base}/diktat`)
await p.waitForSelector('.map-mode')
check(await p.locator('.map-mode').count() === 7, 'Diktát lists 7 levels')
await shot(p, 'diktat-list')
for (const level of ['vyjmenovana', 'shoda', 'velka', 'vse']) {
  await p.goto(`${base}/diktat/${level}`)
  await p.waitForSelector('.dk-opts')
  let ok = 0, all = 0
  for (let s = 0; s < 8; s++) {
    while (await p.locator('.dk-opts').count()) {
      await p.locator('.dk-opts .opt').first().tap()
      all++
      await p.waitForFunction((n) => document.querySelectorAll('.dk-why li').length === n, await p.locator('.dk-gap.ok, .dk-gap.bad').count())
    }
    ok += await p.locator('.dk-gap.ok').count()
    if (s === 1) { check(!await wide(p), `${level}: the sentence fits the phone`); await shot(p, `diktat-${level}`) }
    await p.locator('.map-next button').tap()
  }
  await p.waitForSelector('.result')
  check((await p.locator('.pct').innerText()).startsWith(`${ok} / ${all}`), `${level}: the result counts ${ok} of ${all}`)
  if (level === 'shoda') await shot(p, 'diktat-result')
}

// ── Keyboard, dark, computer ──
const desk = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })
await desk.addInitScript(() => localStorage.setItem('sprtam-theme', 'dark'))
const d = await desk.newPage()
watch(d)
await d.goto(`${base}/casova-osa/objevy`)
await d.waitForSelector('.osa-slot')
await d.keyboard.press('ArrowDown'); await d.keyboard.press('ArrowDown')
check(await d.locator('.osa-slot').nth(1).evaluate((e) => e.classList.contains('sel')), 'arrows choose a gap')
await d.keyboard.press('Enter'); await d.waitForSelector('.osa-event.new')
await shot(d, 'osa-dark')
await d.keyboard.press('ArrowRight'); await d.waitForSelector('.osa-slot')
check(await d.locator('.osa-slot').count() === 3, 'the right arrow goes on')
await d.goto(`${base}/diktat/me-mne`)
await d.waitForSelector('.dk-opts')
await d.keyboard.press('1'); await d.waitForSelector('.dk-why li')
await shot(d, 'diktat-dark')
await d.keyboard.press('Enter'); await d.waitForSelector('.dk-opts')
check(await d.locator('.steps-meter i.now').count() === 1 && await d.locator('.steps-meter i').nth(1).evaluate((e) => e.classList.contains('now')), 'digits answer, Enter goes to the next sentence')
await d.goto(`${base}/hry`)
await d.waitForSelector('.extra-key, .list a')
check(await d.locator('a[href="/casova-osa"]').count() === 1 && await d.locator('a[href="/diktat"]').count() === 1, 'Hry lists both games')
check(!errors.length, `no page errors ${errors.join(' | ')}`)
await browser.close()
console.log(failed ? `${failed} failed` : 'all fine')
process.exit(failed ? 1 : 0)
