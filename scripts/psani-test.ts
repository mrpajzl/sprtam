// Psaní (src/psani): the font writes every character and lesson, and the scoring tells a good trace from a bad one.
// Run: npx tsx scripts/psani-test.ts
import { CHARS, write, type Pt, type Script } from '../src/psani/font'
import { cleanName, evaluate, LESSONS, model, nameLesson, unwritable, type Stage } from '../src/psani/index'

let failed = 0
const ok = (cond: boolean, msg: string) => { if (!cond) { failed++; console.log('✗', msg) } }

// A repeatable random generator, so a failure can be reproduced.
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

// 1. Every character of both scripts is written: strokes, finite points, inside the lines (accents above them).
for (const script of ['psaci', 'tiskaci'] as Script[]) {
  for (const ch of CHARS[script]) {
    const w = write(ch, script)
    const pts = w.strokes.flat()
    ok(w.strokes.length > 0 && pts.length > 1, `${script} ${ch}: has strokes`)
    ok(pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)), `${script} ${ch}: finite points`)
    ok(pts.every(([, y]) => y >= -0.6 && y <= 3.1), `${script} ${ch}: between the lines (${Math.min(...pts.map((p) => p[1])).toFixed(2)}…${Math.max(...pts.map((p) => p[1])).toFixed(2)})`)
    // Points are evenly spaced (the scoring relies on it).
    for (const s of w.strokes) for (let i = 1; i < s.length; i++) {
      const d = Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1])
      if (d > 0.045) { ok(false, `${script} ${ch}: points too far apart (${d.toFixed(3)})`); break }
    }
  }
}

// 2. Cursive joins letters: a word is fewer strokes than its letters, the diacritics come after the joined part.
ok(write('mele', 'psaci').strokes.length === 1, 'mele is one stroke')
ok(write('voda', 'psaci').strokes.length === 1, 'voda (high join after v and o) is one stroke')
const tata = write('táta', 'psaci').strokes
ok(tata.length === 4 && tata[0][0][0] < tata[1][0][0] + 2, 'táta: the joined word, then the bars and the accent')
ok(write('Ema má', 'psaci').strokes.length === 3, 'Ema má: two words and the accent')
ok(write('ma ', 'psaci').strokes[0].length === write('ma', 'psaci').strokes[0].length, 'a word before a space ends with one tail, not two')
ok(write('EMA', 'tiskaci').strokes.length === 1 + 3 + 1 + 1 + 1, 'EMA printed: every stroke on its own')

// 3. Every lesson item has a model; ids are unique within a lesson.
for (const l of LESSONS) {
  ok(new Set(l.items.map((x) => x.id)).size === l.items.length, `${l.id}: unique item ids`)
  for (const it of l.items) {
    const w = model(it)
    ok(w.strokes.length > 0 && w.x1 > w.x0 - 0.01, `${l.id}/${it.id}: model`)
    ok(it.stages.length > 0, `${l.id}/${it.id}: stages`)
  }
}

// 4. The model itself scores 100 in every stage; a shaky hand still scores well; shifted along the lines it is still
//    right in „sám“, but not when tracing.
// A shaky hand: a slow wobble of ±a and a little tremor, not a new random point every 0.04.
const jitter = (s: Pt[][], a: number): Pt[][] => s.map((st) => {
  const f1 = 2 + rnd() * 3, f2 = 2 + rnd() * 3, p1 = rnd() * 6, p2 = rnd() * 6
  return st.map(([x, y], i) => [x + a * Math.sin(i * 0.04 * f1 + p1) + (rnd() - 0.5) * 0.02, y + a * Math.sin(i * 0.04 * f2 + p2) + (rnd() - 0.5) * 0.02] as Pt)
})
const shift = (s: Pt[][], dx: number, dy = 0): Pt[][] => s.map((st) => st.map(([x, y]) => [x + dx, y + dy] as Pt))
for (const l of LESSONS) {
  for (const it of l.items) {
    const w = model(it)
    for (const st of it.stages) {
      const v = evaluate(w, w.strokes, st)
      ok(v.pct === 100 && !v.reversed, `${l.id}/${it.id} ${st}: the model scores 100 (${v.pct})`)
      const shaky = evaluate(w, jitter(w.strokes, 0.07), st)
      ok(shaky.pct >= 90, `${l.id}/${it.id} ${st}: a shaky trace scores ≥ 90 (${shaky.pct})`)
    }
    if (it.stages.includes('sam')) {
      const moved = evaluate(w, shift(w.strokes, 3.4), 'sam')
      ok(moved.pct >= 95 && Math.abs(moved.dx + 3.4) < 0.25, `${l.id}/${it.id}: written further along the line is fine in „sám“ (${moved.pct}, dx ${moved.dx.toFixed(2)})`)
    }
    ok(evaluate(w, shift(w.strokes, 0.45, 0.45), 'obtahni').pct < 40, `${l.id}/${it.id}: beside the model is not a trace`)
  }
}

// 5. Wrong letters, scribbles, a dot and nothing score low.
const wrong: [string, string, Script][] = [['l', 'o', 'psaci'], ['m', 'o', 'psaci'], ['a', 'l', 'psaci'], ['e', 'j', 'psaci'], ['máma', 'táta', 'psaci'], ['O', 'I', 'tiskaci'], ['A', 'O', 'tiskaci'], ['3', '1', 'tiskaci']]
for (const [want, got, script] of wrong) {
  const w = write(want, script)
  for (const st of ['obtahni', 'sam'] as Stage[]) {
    const v = evaluate(w, write(got, script).strokes, st)
    ok(v.pct <= 50, `${got} for ${want} (${st}) scores ≤ 50, never two stars (${v.pct})`)
  }
}
for (const it of LESSONS.flatMap((l) => l.items).slice(0, 40)) {
  const w = model(it)
  const scribble: Pt[][] = [Array.from({ length: 60 }, () => [w.x0 + rnd() * (w.x1 - w.x0), 0.5 + rnd() * 2] as Pt)]
  ok(evaluate(w, scribble, 'obtahni').pct < 40 && evaluate(w, scribble, 'sam').pct < 40, `${it.id}: a scribble scores < 40`)
  ok(evaluate(w, [[[w.x0, 1.5]]], 'obtahni').pct === 0, `${it.id}: a dot scores 0`)
}
ok(evaluate(write('a', 'psaci'), [], 'obtahni').pct === 0, 'nothing written scores 0')

// 6. Writing the main stroke backwards is noticed (the score is the same: the shape is right).
for (const ch of ['l', 'a', 'm', 'o']) {
  const w = write(ch, 'psaci')
  const back = [[...w.strokes[0]].reverse(), ...w.strokes.slice(1)]
  ok(evaluate(w, back, 'obtahni').reversed, `${ch} written backwards is noticed`)
}

// 7. Names: cleaned, letters once and then the whole name; characters the font lacks are reported.
ok(cleanName('  ema  ') === 'Ema' && cleanName('a'.repeat(40)).length === 14, 'names are trimmed, capitalised and short')
const ema = nameLesson('Ema', 'tiskaci')
ok(ema.map((x) => x.text).join(',') === 'E,M,A,EMA', 'the printed name lesson: E, M, A, then EMA')
ok(nameLesson('Anna', 'psaci').map((x) => x.id).join(',') === 'psaci-A,psaci-n,psaci-a,psaci-*', 'the cursive name lesson: every letter once')
ok(unwritable('Zoë', 'psaci').join('') === 'ë' && unwritable('Kristýna Nováková', 'psaci').length === 0, 'unwritable characters are reported')
ok(nameLesson('Kristýna Nováková', 'tiskaci').every((it) => model(it).strokes.length > 0), 'a long name with a space is written')

console.log(failed ? `\n${failed} failed` : 'psani-test: all passed')
process.exit(failed ? 1 : 0)
