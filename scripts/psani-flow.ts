// Psaní in a real browser: a lesson written with the mouse (trace, dots, on its own), a scribble, the record, a pen
// with a palm resting on the screen, the name, „Ukaž mi“, the end of a lesson and the dark theme.
//   npx tsx scripts/psani-flow.ts [base]   (default http://127.0.0.1:5179, the dev server: npx vite --port 5179 --host 127.0.0.1)
// SHOTS=<dir> saves screenshots there.
import { chromium } from 'playwright-core'
import { write, type Pt, type Script, type Written } from '../src/psani/font'
import { lessonById, model } from '../src/psani'

const base = process.argv[2] ?? 'http://127.0.0.1:5179'
const shots = process.env.SHOTS
let failed = 0
const check = (ok: boolean, what: string) => { console.log(`${ok ? '✓' : '✗'} ${what}`); if (!ok) failed++ }

const browser = await chromium.launch({ channel: 'chrome' })
const errors: string[] = []
const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, hasTouch: true })
const p = await ctx.newPage()
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => { if (m.type() === 'error' && !/font|woff|403|Failed to load resource/i.test(m.text())) errors.push(m.text()) })
const shot = async (name: string) => { if (shots) { await p.waitForTimeout(300); await p.screenshot({ path: `${shots}/psani-${name}.png` }) } }

/** Units of the font → page pixels, from the pad's size (as Pad in src/screens/Psani.tsx lays it out). */
async function toPx(w: Written, script: Script) {
  const r = (await p.locator('.ps-pad canvas').last().boundingBox())!
  const u = r.width / (w.x1 - w.x0 + 1.4)
  const top = Math.min(script === 'tiskaci' ? -0.65 : -0.35, w.top - 0.25)
  return ([x, y]: Pt): [number, number] => [r.x + (x - (w.x0 - 0.7)) * u, r.y + (y - top) * u]
}
/** Writes strokes with the mouse. */
async function draw(strokes: Pt[][], w: Written, script: Script) {
  const at = await toPx(w, script)
  for (const s of strokes) {
    const [x, y] = at(s[0])
    await p.mouse.move(x, y)
    await p.mouse.down()
    for (let i = 2; i < s.length; i += 2) { const [a, b] = at(s[i]); await p.mouse.move(a, b) }
    const [a, b] = at(s[s.length - 1]); await p.mouse.move(a, b)
    await p.mouse.up()
  }
}
const shift = (s: Pt[][], dx: number): Pt[][] => s.map((st) => st.map(([x, y]) => [x + dx, y] as Pt))
const starsOn = () => p.locator('.ps-verdict .big-stars span.on').count()
const ask = () => p.locator('.ps-ask small').textContent()

// 1. A lesson: the first letter, i, in all three stages.
await p.goto(`${base}/psani/mala-1`)
await p.waitForSelector('.ps-item')
check(await p.locator('.ps-item').count() === lessonById('mala-1')!.items.length, 'the lesson lists its letters and words')
await shot('lesson')
await p.click('.ps-go')
await p.waitForSelector('.ps-pad canvas')
check(p.url().endsWith('/psani/mala-1/1'), '„Začít psát“ opens the first letter')
const i = model(lessonById('mala-1')!.items[0])
check((await ask())?.startsWith('písmeno i · 1/3') ?? false, 'the task says what and which step')
await shot('trace')
await draw(i.strokes, i, 'psaci')
// A full trace finishes by itself.
await p.waitForSelector('.ps-verdict', { timeout: 3000 }).catch(() => {})
check(await p.locator('.ps-verdict').count() === 1, 'a complete trace is judged without „Hotovo“')
check(await starsOn() === 3, `a neat trace gets three stars (${await starsOn()})`)
await shot('verdict')
await p.getByRole('button', { name: 'Dál' }).click()
check((await ask())?.includes('2/3 podle teček') ?? false, 'then the dots')
await shot('dots')
await draw(i.strokes, i, 'psaci')
await p.waitForSelector('.ps-verdict', { timeout: 3000 }).catch(() => {})
await p.getByRole('button', { name: 'Dál' }).click()
check((await ask())?.includes('3/3 napiš sám') ?? false, 'then on its own, with the model above')
check(await p.locator('.ps-model .ps-svg').count() === 1, 'the model is shown above the pad')
// A scribble first: few stars, „Znovu“ clears it.
await draw([[[i.x0 - 0.5, 0.6], [i.x1 + 0.5, 2.8], [i.x0 - 0.4, 2.7], [i.x1 + 0.4, 0.7], [i.x0, 1.5]].flatMap((q, k, a) => k ? Array.from({ length: 10 }, (_, j) => [a[k - 1][0] + ((q[0] - a[k - 1][0]) * (j + 1)) / 10, a[k - 1][1] + ((q[1] - a[k - 1][1]) * (j + 1)) / 10] as Pt) : [q as Pt])], i, 'psaci')
await p.getByRole('button', { name: 'Hotovo' }).click()
check(await starsOn() <= 1, `a scribble gets at most one star (${await starsOn()})`)
await p.getByRole('button', { name: 'Znovu' }).click()
check(await p.locator('.ps-verdict').count() === 0 && await p.getByRole('button', { name: 'Smazat' }).isDisabled(), '„Znovu“ clears the pad')
// Written a bit to the right of where the model would be: still right.
await draw(shift(i.strokes, 0.5), i, 'psaci')
await p.getByRole('button', { name: 'Hotovo' }).click()
check(await starsOn() >= 2, `on its own, a bit to the side, still two or three stars (${await starsOn()})`)
await shot('own')
await p.getByRole('button', { name: 'Další úkol' }).click()
await p.waitForFunction(() => location.pathname === '/psani/mala-1/2')
check(true, '„Další úkol“ goes to the next letter')
const rec = await p.evaluate(() => JSON.parse(localStorage.getItem('sprtam:psani') ?? '{}'))
check(rec['mala-1/i'] >= 80, `the result of the letter is saved (${rec['mala-1/i']})`)


// 1b. Every stroke is judged as the pen lifts: green when it counts, red where it went wrong, and a stroke that does
//     not count goes away. Printed T: stroke 2 first (out of order), then 1 and 2.
/** Pixels of the ink canvas in the green (ok) and red (bad) of the theme. */
const tones = () => p.evaluate(`(() => {
  const c = document.querySelectorAll('.ps-pad canvas')[1], g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data
  const cs = getComputedStyle(document.querySelector('.ps-board'))
  const rgb = (v) => { const e = document.createElement('i'); e.style.color = v; document.body.append(e); const m = getComputedStyle(e).color.match(/\\d+/g).map(Number); e.remove(); return m }
  const ok = rgb(cs.getPropertyValue('--ok')), bad = rgb(cs.getPropertyValue('--bad'))
  let o = 0, b = 0
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue
    const near = (q) => Math.abs(d[i] - q[0]) + Math.abs(d[i + 1] - q[1]) + Math.abs(d[i + 2] - q[2]) < 40
    if (near(ok)) o++; else if (near(bad)) b++
  }
  return { ok: o, bad: b }
})()`) as Promise<{ ok: number; bad: number }>
const note = () => p.locator('.ps-ask b').textContent()
const tIndex = lessonById('tiskaci')!.items.findIndex((x) => x.id === 'T') + 1
await p.goto(`${base}/psani/tiskaci/${tIndex}`)
await p.waitForSelector('.ps-pad canvas')
const T = write('T', 'tiskaci')
check((await ask())?.includes('tah 1 z 2') ?? false, 'the task says which stroke is on turn')
check(await p.locator('.ps-start').count() === 1, 'a ring pulses at the start of the stroke on turn')
await draw([T.strokes[1]], T, 'tiskaci')
await p.waitForTimeout(150)
check((await note())?.includes('Nejdřív tah číslo 1') ?? false, `stroke 2 first: told to write stroke 1 first (${await note()})`)
check(await p.locator('.ps-note-bad').count() === 1 && await p.locator('.ps-miss').count() === 1, 'the message is red and a red ring shows where')
const t1 = await tones()
check(t1.bad > 50, `the stroke that does not count is red (${t1.bad} red px)`)
await shot('stroke-bad')
await p.waitForTimeout(1700)
check((await tones()).bad === 0 && await p.getByRole('button', { name: 'Hotovo' }).isDisabled(), 'after a moment it goes away')
await draw([T.strokes[0]], T, 'tiskaci')
await p.waitForTimeout(150)
const t2 = await tones()
check(t2.ok > 50 && t2.bad === 0, `stroke 1 counts: green, no red (${t2.ok} green, ${t2.bad} red)`)
check(await p.locator('.ps-note-ok').count() === 1 && await p.locator('.ps-star').count() > 0, `praise and stars (${await note()})`)
check((await ask())?.includes('tah 2 z 2') ?? false, 'now stroke 2 is on turn')
await shot('stroke-ok')
// Stroke 2 from the wrong end: backwards.
await draw([[...T.strokes[1]].reverse()], T, 'tiskaci')
await p.waitForTimeout(150)
check((await note())?.includes('obráceně') ?? false, `stroke 2 backwards is noticed (${await note()})`)
// A new stroke clears the bad one at once; stroke 2 the right way finishes the letter by itself.
await draw([T.strokes[1]], T, 'tiskaci')
await p.waitForSelector('.ps-verdict', { timeout: 3000 }).catch(() => {})
check(await starsOn() === 3, `both strokes right: three stars without „Hotovo“ (${await starsOn()})`)
check((await p.locator('.ps-seen').textContent())?.includes('poznal písmeno T') ?? false, 'the network recognised the T')
await shot('stroke-done')
// A wobble off the band: the stroke counts, the wobble is red.
await p.goto(`${base}/psani/mala-1/9`)
await p.waitForSelector('.ps-pad canvas')
const L = model(lessonById('mala-1')!.items[8])
check(lessonById('mala-1')!.items[8].id === 'l', 'mala-1/9 is l')
await draw([L.strokes[0].map(([x, y], k) => (k > 25 && k < 33 ? [x + 0.4, y] : [x, y]) as Pt)], L, 'psaci')
await p.waitForTimeout(150)
const t3 = await tones()
check(t3.ok > 50 && t3.bad > 5, `a wobble: green with red where it went off (${t3.ok} green, ${t3.bad} red)`)
check((await note())?.includes('kousek ti ujel') ?? false, `and the message says so (${await note()})`)
await shot('stroke-wobble')
// „Napiš sám“: another letter than the one wanted is noticed by the network.
await p.goto(`${base}/psani/mala-1/9`)
await p.waitForSelector('.ps-pad canvas')
for (let k = 0; k < 2; k++) {
  await draw(L.strokes, L, 'psaci')
  await p.waitForSelector('.ps-verdict', { timeout: 3000 }).catch(() => {})
  await p.getByRole('button', { name: 'Dál' }).click()
}
check((await ask())?.includes('napiš sám') ?? false, 'l: on its own')
const e = write('e', 'psaci')
await draw(e.strokes, L, 'psaci')
await p.getByRole('button', { name: 'Hotovo' }).click()
check(await starsOn() <= 1, `e written for l gets at most one star (${await starsOn()})`)
check((await p.locator('.ps-seen.bad').textContent())?.includes('spíš jako e') ?? false, `the network says it looks like e (${await p.locator('.ps-seen').textContent()})`)
const t4 = await tones()
check(t4.bad > 50 && t4.ok < 5, `another letter: the ink is red (${t4.ok} green, ${t4.bad} red)`)
await shot('own-wrong')

// 2. „Ukaž mi“ animates the model; „Smazat“ clears.
await p.goto(`${base}/psani/mala-1/2`)
await p.waitForSelector('.ps-pad canvas')
await p.getByRole('button', { name: 'Ukaž mi' }).click()
await p.waitForTimeout(800)
await shot('demo')
const í = model(lessonById('mala-1')!.items[1])
await draw([í.strokes[0]], í, 'psaci')
await p.getByRole('button', { name: 'Smazat' }).click()
check(await p.getByRole('button', { name: 'Hotovo' }).isDisabled(), '„Smazat“ clears the ink')

// 3. A pen writes; then a palm (touch) on the screen does not.
const pen = async (type: 'pen' | 'touch', pts: [number, number][], id: number, lift = true) => {
  // As a string: tsx would wrap a function in helpers the page does not have.
  await p.evaluate(`(() => {
    const c = document.querySelectorAll('.ps-pad canvas')[1]
    const ev = (name, [x, y]) => c.dispatchEvent(new PointerEvent(name, { pointerId: ${id}, pointerType: '${type}', clientX: x, clientY: y, pressure: 0.5, button: 0, buttons: 1, bubbles: true, cancelable: true, isPrimary: true }))
    const pts = ${JSON.stringify(pts)}
    ev('pointerdown', pts[0]); for (const q of pts.slice(1)) ev('pointermove', q); ${lift ? "ev('pointerup', pts[pts.length - 1])" : ''}
  })()`)
}
const at = await toPx(í, 'psaci')
await pen('pen', í.strokes[0].filter((_, k) => k % 2 === 0).map(at), 11)
const enabled = await p.getByRole('button', { name: 'Hotovo' }).isEnabled()
check(enabled, 'a pen writes')
await p.getByRole('button', { name: 'Smazat' }).click()
await pen('touch', [at([í.x0, 1]), at([í.x1, 2.5])], 12)
check(await p.getByRole('button', { name: 'Hotovo' }).isDisabled(), 'after a pen, a palm (touch) does not write')
// A palm that lands before the pen (on a fresh page, no pen yet): its stroke is dropped when the pen comes.
await p.reload()
await p.waitForSelector('.ps-pad canvas')
const at2 = await toPx(í, 'psaci')
await pen('touch', [at2([í.x0, 2.6]), at2([í.x1 + 0.5, 2.9])], 21, false)
for (const [k, s] of í.strokes.entries()) await pen('pen', s.filter((_, j) => j % 2 === 0 || j === s.length - 1).map(at2), 30 + k)
await p.waitForSelector('.ps-verdict', { timeout: 3000 }).catch(() => {})
check(await starsOn() === 3, `a palm resting before the pen is dropped: the pen's trace gets three stars (${await starsOn()})`)

// 4. Moje jméno: typed, cursive, and the first letter is written.
await p.goto(`${base}/psani/jmeno`)
await p.fill('.ps-input', 'ema')
await p.getByRole('radio', { name: 'psací' }).click()
check(await p.locator('.ps-item').count() === 4, 'Ema: E, m, a and the whole name')
await shot('name')
await p.click('.ps-go')
await p.waitForSelector('.ps-pad canvas')
check((await ask())?.startsWith('písmeno E') ?? false, 'the name starts with its first letter')
await p.goto(`${base}/psani/jmeno`)
check(await p.inputValue('.ps-input') === 'Ema', 'the name is remembered (and capitalised)')
await p.fill('.ps-input', 'Zoë')
check(await p.locator('.ps-warn').count() === 1, 'a letter the font lacks is reported')

// 5. The end of a lesson: the last item of Číslice (the number 25: trace, then on its own).
await p.goto(`${base}/psani/cislice/12`)
await p.waitForSelector('.ps-pad canvas')
const n25 = write('25', 'tiskaci')
await draw(n25.strokes, n25, 'tiskaci')
await p.waitForSelector('.ps-verdict', { timeout: 3000 }).catch(() => {})
await p.getByRole('button', { name: 'Dál' }).click()
await draw(n25.strokes, n25, 'tiskaci')
await p.getByRole('button', { name: 'Hotovo' }).click()
await p.getByRole('button', { name: 'Hotovo' }).click()
await p.waitForSelector('.result')
check(await p.locator('.result h2').count() === 1 && (await p.locator('.result').textContent())!.includes('Další: Malá písmena'), 'the end of the lesson offers the next one')
await shot('done')

// 6. Unknown places, the home of the game, dark theme, a phone.
await p.goto(`${base}/psani/nic/1`)
await p.waitForSelector('.empty', { timeout: 3000 }).catch(() => {})
check(await p.locator('.empty').count() === 1, 'an unknown lesson says so')
await p.goto(`${base}/psani`)
await p.waitForSelector('.map-mode')
check(await p.locator('.map-mode').count() === 16, `the home lists Moje jméno and 15 lessons (${await p.locator('.map-mode').count()})`)
check(await p.locator('.map-mode .stars').count() >= 2, 'written lessons show stars')
await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
await shot('home-dark')
await p.goto(`${base}/psani/velka-1/6`)
await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
await shot('word-dark')
await p.setViewportSize({ width: 390, height: 844 })
await p.goto(`${base}/psani/mala-3/1`)
await p.waitForSelector('.ps-pad canvas')
const box = (await p.locator('.ps-pad').boundingBox())!
check(box.width <= 390 && box.height > 150, `the pad fits a phone (${Math.round(box.width)}×${Math.round(box.height)})`)
await shot('phone')

check(errors.length === 0, `no errors${errors.length ? `: ${errors.join(' | ')}` : ''}`)
await browser.close()
console.log(failed ? `\n${failed} failed` : '\npsani-flow: all passed')
process.exit(failed ? 1 : 0)
