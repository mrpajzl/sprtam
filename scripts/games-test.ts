// Data and rules of Časová osa and Diktát without a browser: npx tsx scripts/games-test.ts
import { LEVELS, parse, sentencesOf, wordAt } from '../src/diktat'
import { apart, deal, eventsOf, ROUND, SETS, slotOf } from '../src/osa'
import { EVENTS } from '../src/osa/events'

let failed = 0
const check = (ok: boolean, what: string) => { if (!ok) failed++; if (!ok || !what.startsWith('·')) console.log(`${ok ? '✓' : '✗'} ${what}`) }

// ── Časová osa ──
check(new Set(EVENTS.map((e) => e.name)).size === EVENTS.length, `${EVENTS.length} events, every name once`)
const now = new Date().getFullYear()
for (const e of EVENTS) {
  check(Number.isInteger(e.y) && e.y !== 0 && e.y <= now, `· ${e.name}: year ${e.y}`)
  check(!/\b\d{3,4}\b(?! (minut|let)\b)/.test(`${e.name} ${e.n}`), `· ${e.name}: no year in the text (it would give the order away)`)
}
for (const s of SETS) {
  const pool = eventsOf(s)
  check(pool.length >= 20, `${s.title}: ${pool.length} events`)
  let fine = true
  for (let i = 0; i < 300; i++) {
    const d = deal(pool)
    if (d.length !== ROUND + 1 || new Set(d).size !== d.length || d.some((a, x) => d.some((b, y) => x < y && !apart(a, b)))) fine = false
  }
  check(fine, `${s.title}: 300 rounds of ${ROUND + 1} events with a certain order`)
}
const all = eventsOf(SETS.at(-1)!)
const again = deal(all, [all[3], all[9]])
check(again.length === 3 && !again.slice(0, 1).some((e) => e === all[3] || e === all[9]), 'repeating two mistakes asks both, a third event starts on the line')
check(slotOf([all[0], all[5]], all[2]) === 1 && slotOf([all[2]], all[0]) === 0 && slotOf([all[2]], all[5]) === 1, 'slotOf finds the place on the line')

// ── Diktát ──
for (const lv of LEVELS) {
  const list = sentencesOf(lv)
  check(list.length >= 12, `${lv.title}: ${list.length} sentences, ${list.reduce((n, s) => n + s.gaps.length, 0)} gaps`)
  for (const s of list) {
    check(s.gaps.length > 0 && s.text.length === s.gaps.length + 1 && !/[[\]]/.test(s.text.join('')), `· ${s.id}: parsed`)
    check(/^[^a-z]/.test(s.text[0] + s.gaps[0].right) && /[.!?]$/.test(s.text.at(-1)!), `· ${s.id}: a whole sentence`)
    s.gaps.forEach((g, i) => check(g.options.length >= 2 && new Set(g.options).size === g.options.length && g.options.includes(g.right) && g.why.length > 3 && wordAt(s, i).includes(g.right), `· ${s.id}: gap ${i + 1}`))
  }
}
const k = parse('Kob[y/i:kobyla je vyjmenované slovo]la stála.')
check(wordAt(k, 0) === 'Kobyla' && k.gaps[0].options.join() === 'i,y', 'a gap knows its word; the options have a fixed order')

if (process.argv.includes('--print')) for (const lv of LEVELS.slice(0, -1)) { console.log(`\n${lv.title}`); for (const s of sentencesOf(lv)) console.log('  ' + s.text.map((t, i) => t + (s.gaps[i]?.right ?? '')).join('')) }
console.log(failed ? `${failed} failed` : 'all fine')
process.exit(failed ? 1 : 0)
