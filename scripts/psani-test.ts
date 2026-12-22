// Psaní (src/psani): the font writes every character and lesson, and the scoring tells a good trace from a bad one.
// Run: npx tsx scripts/psani-test.ts
import { CHARS, write, type Pt, type Script } from '../src/psani/font'
import { cleanName, evaluate, LESSONS, model, nameLesson, unwritable, type Stage } from '../src/psani/index'
import { guess, unpack, type Packed } from '../src/psani/recognize'
import psaciNet from '../src/psani/model/psaci.json'
import tiskaciNet from '../src/psani/model/tiskaci.json'
import { allWritten, judgeStroke, startProgress, type Judgement, type Progress } from '../src/psani/strokes'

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


// 8. Every stroke is judged as soon as the pen lifts (src/psani/strokes.ts): the model written stroke by stroke in
//    order counts, all green; shaky still counts; backwards, beside the model, from the middle or out of order not.
const run = (w: ReturnType<typeof model>, strokes: Pt[][], st: Stage) => {
  let pr: Progress = startProgress(w)
  const js: Judgement[] = []
  for (const s of strokes) { const j = judgeStroke(w, pr, s, st); js.push(j); pr = j.progress }
  return { js, pr }
}
let judged = 0
for (const l of LESSONS) {
  for (const it of l.items) {
    const w = model(it)
    for (const st of it.stages.filter((x) => x !== 'sam')) {
      const a = run(w, w.strokes, st)
      ok(a.js.every((j) => j.ok && j.marks.every(Boolean)) && allWritten(w, a.pr), `${l.id}/${it.id} ${st}: the model, stroke by stroke, is all green (${a.js.map((j) => j.ok ? '✓' : j.mistake).join(' ')})`)
      const b = run(w, jitter(w.strokes, 0.06), st)
      ok(b.js.every((j) => j.ok) && allWritten(w, b.pr), `${l.id}/${it.id} ${st}: a shaky hand counts (${b.js.map((j) => j.ok ? '✓' : j.mistake).join(' ')})`)
      judged++
    }
    const w0 = w.strokes[0]
    if (w0.length > 12) {
      const back = judgeStroke(w, startProgress(w), [...w0].reverse(), 'obtahni')
      const closed = Math.hypot(w0[0][0] - w0[w0.length - 1][0], w0[0][1] - w0[w0.length - 1][1]) < 0.3
      ok(!back.ok && (back.mistake === 'reversed' || closed), `${l.id}/${it.id}: the first stroke backwards is a mistake (${back.ok ? 'ok' : back.mistake})`)
      const off = judgeStroke(w, startProgress(w), w0.map(([x, y]) => [x + 0.4, y + 0.4] as Pt), 'obtahni')
      ok(!off.ok, `${l.id}/${it.id}: beside the model does not count (${off.ok ? 'ok' : off.mistake})`)
      const half = Math.floor(w0.length / 2)
      const mid = judgeStroke(w, startProgress(w), w0.slice(half), 'obtahni')
      // (unless halfway is where the stroke crosses its first half, as in 8)
      const crosses = w0.slice(0, half - 8).some((q) => Math.hypot(q[0] - w0[half][0], q[1] - w0[half][1]) < 0.2)
      ok(crosses || (!mid.ok && mid.mistake === 'start'), `${l.id}/${it.id}: starting halfway is noticed (${mid.ok ? 'ok' : mid.mistake})`)
      // Starting a little after the dot, in two pieces: the second piece goes on where the first ended.
      const late = judgeStroke(w, startProgress(w), w0.slice(5, half + 1), 'obtahni')
      const late2 = judgeStroke(w, late.progress, w0.slice(half), 'obtahni')
      ok(late.ok && late2.ok && late2.finished, `${l.id}/${it.id}: a piece started a little late, then the rest (${late.ok ? '✓' : late.mistake}, ${late2.ok ? (late2.finished ? 'done' : '½') : late2.mistake})`)
      // In two pieces: the second goes on where the first ended.
      const p1 = judgeStroke(w, startProgress(w), w0.slice(0, half + 1), 'obtahni')
      const p2 = judgeStroke(w, p1.progress, w0.slice(half), 'obtahni')
      ok(p1.ok && !p1.finished && p2.ok && p2.finished, `${l.id}/${it.id}: a stroke may be written in two pieces (${p1.ok ? (p1.finished ? 'done' : '½') : p1.mistake}, ${p2.ok ? (p2.finished ? 'done' : '½') : p2.mistake})`)
    }
  }
}
// Skipping a number: the second stroke of a printed letter first.
for (const ch of ['T', 'E', 'H', 'A']) {
  const w = write(ch, 'tiskaci')
  const j = judgeStroke(w, startProgress(w), w.strokes[1], 'obtahni')
  ok(!j.ok && j.mistake === 'order' && j.stroke === 1, `${ch}: stroke 2 before stroke 1 is noticed (${j.ok ? 'ok' : j.mistake})`)
}
// A wobble outside the band: the stroke counts, but the wobble is red.
{
  const w = write('l', 'psaci'), s = w.strokes[0]
  const bent = s.map(([x, y], i) => (i > 20 && i < 26 ? [x + 0.35, y] : [x, y]) as Pt)
  const j = judgeStroke(w, startProgress(w), bent, 'obtahni')
  ok(j.marks.some((m) => !m) && j.marks.filter(Boolean).length > j.marks.length * 0.8, 'a small wobble off the band shows red where it went off')
}
console.log(`strokes judged in ${judged} item stages`)

// 9. The network (src/psani/recognize.ts) knows every single letter of the lessons as the model writes it, and
//    shaky; it notices another letter written instead; it never calls a well-written letter another one.
const nets = { psaci: unpack(psaciNet as Packed), tiskaci: unpack(tiskaciNet as Packed) }
let letterItems = 0
for (const l of [...LESSONS, { id: 'jmeno', items: [...nameLesson('Žofie Ďurišová', 'psaci'), ...nameLesson('Ťoňa Řehoř', 'tiskaci')] }]) {
  for (const it of l.items.filter((x) => x.text && [...x.text].length === 1)) {
    const w = model(it), net = nets[it.script]
    const g = guess(net, w.strokes, it.script, it.text!)
    ok(g.says === 'match', `${l.id}/${it.id}: the network knows the model (${g.says} ${g.ch} ${g.p.toFixed(2)})`)
    for (let k = 0; k < 3; k++) {
      const sh = guess(net, jitter(w.strokes, 0.06), it.script, it.text!)
      ok(sh.says !== 'other-letter', `${l.id}/${it.id}: shaky is never another letter (${sh.ch} ${sh.p.toFixed(2)})`)
    }
    letterItems++
  }
}
for (const [want, got, script] of [...wrong.filter(([a]) => a.length === 1), ['b', 'd', 'psaci'], ['d', 'b', 'psaci'], ['E', 'F', 'tiskaci'], ['M', 'N', 'tiskaci'], ['6', '9', 'tiskaci'], ['e', 'l', 'psaci'], ['n', 'm', 'psaci']] as [string, string, Script][]) {
  const g = guess(nets[script], write(got, script).strokes, script, want)
  ok(g.says === 'other-letter' && g.ch === got, `${got} written for ${want}: the network says ${got} (${g.says} ${g.ch} ${g.p.toFixed(2)})`)
}
{
  const g = guess(nets.psaci, [Array.from({ length: 80 }, () => [rnd() * 1.2, 0.8 + rnd() * 1.4] as Pt)], 'psaci', 'a')
  ok(g.says !== 'match', `a scribble is not an a (${g.says} ${g.ch})`)
}
console.log(`network checked on ${letterItems} letters`)

console.log(failed ? `\n${failed} failed` : 'psani-test: all passed')
process.exit(failed ? 1 : 0)
