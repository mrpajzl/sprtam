// Builds every quiz mode for every topic and checks that each typed answer accepts its own key.
// npx tsx scripts/check-quiz.ts
import { readSubjects } from '../plugins/content'
import { build, checkInput, strictFor, TOPIC_MODES, type ModeId } from '../src/quiz/engine'
import { GENERATORS } from '../src/quiz/generators'
import { WIDGETS } from '../src/widgets'
let n = 0; const errs: string[] = []
for (const s of readSubjects()) {
  const topics = s.topics.map((t) => ({ key: `${s.grade}/${s.subject}/${t.id}`, t }))
  for (const tp of topics) {
    for (const m of [...TOPIC_MODES, 'test', 'mix'] as ModeId[]) { const items = build(m, m === 'test' ? topics : [tp]); if (!items.length) errs.push(`${tp.key} ${m}: empty`); n++ }
    for (const q of tp.t.questions) if (q.type === 'input') for (const a of q.answers) if (!checkInput(a, q.answers, strictFor(tp.key))) errs.push(`${tp.key}: "${a}" rejected`)
  }
}
for (const [name, gen] of Object.entries(GENERATORS)) for (let i = 0; i < 200; i++) {
  const q = gen()
  if (q.type === 'input' && !checkInput(q.answers[0], q.answers)) errs.push(`gen ${name}: own answer rejected ${q.question} ${q.answers}`)
  if (q.type === 'input' && q.answers.some((x) => /NaN|undefined|Infinity/.test(x))) errs.push(`gen ${name}: bad ${q.question} ${q.answers}`)
  if (q.type === 'input' && q.widget) errs.push(...(WIDGETS[q.widget.widget].checkQuestion?.(q.widget.props, q.answers) ?? []).map((e) => `gen ${name}: ${q.question} ${e}`))
  if (q.type === 'choice' && (q.answer < 0 || q.options.length < 2)) errs.push(`gen ${name}: bad choice ${q.question}`)
}
// Typed answers: a number may come with the unit or the unknown the question asks for, never with one it only starts from.
const ANSWERS: [string, string[], string, boolean][] = [
  ['25 m/s', ['25'], 'Převeď 90 km/h na m/s.', true], ['25 km/h', ['25'], 'Převeď 90 km/h na m/s.', false],
  ['2000 m', ['2000'], 'Převeď 2 km na m.', true], ['2000 km', ['2000'], 'Převeď 2 km na m.', false],
  ['500 m', ['500'], 'Doplň: 5 m = ___ cm', false], ['2 200 Ω', ['2200'], 'Převeď 2,2 kΩ na ohmy. Ω =', true],
  ['96 %', ['96'], 'Účinnost v % =', true], ['20 %', ['20'], 'Kolik je 25 % z 80?', false], ['25 %', ['25'], 'Kolik procent je 20 z 80?', true],
  ['1 A', ['1'], 'Primární proud v A =', true], ['1 V', ['1'], 'Primární proud v A =', false], ['120 km', ['120'], 'Kolik km ujede za 2 h při 60 km/h?', true],
  ['x = 5', ['5'], 'Řeš: 2x = 10', true], ['y = 5', ['5'], 'Řeš: 2x = 10', false], ['3x', ['3'], 'Řeš 3x = 9', false],
  ['x = 2', ['2'], 'x + y = 5, x − y = 1. Kolik je y?', false], ['y = 2', ['2'], 'x + y = 5, x − y = 1. Kolik je y?', true],
  ['+3', ['3'], 'Oxidační číslo dusíku?', true], ['-3', ['3'], 'Oxidační číslo dusíku?', false], ['5 i', ['5'], 'Vyber i nebo y', false],
  ['Et toi?', ['Et toi ?'], 'Doplň', true], ['napsal.', ['napsal'], 'Napiš sloveso', true],
]
for (const [given, accepted, question, want] of ANSWERS) if (checkInput(given, accepted, false, question) !== want) errs.push(`answer "${given}" to „${question}“ should be ${want ? 'right' : 'wrong'}`)
console.log(`${n} quizzes built, ${errs.length} problems`); errs.slice(0, 30).forEach((e) => console.log('✗', e))
