import { subjectMeta, type KeyColor } from './content/curriculum'
import type { GradeId, SubjectId, YearId } from './content/types'
import { ELEMENTS_PATH } from './chem'
import { CROSSWORD_PATH } from './crossword'
import { DIKTAT_PATH } from './diktat'
import { NEURO_PATH } from './neuro'
import { EXAM } from './exam'
import { MAPS_PATH } from './maps'
import { OSA_PATH } from './osa'
import { PSANI_PATH } from './psani'
import { LANGS, vocabPath } from './vocab/langs'
import type { Level, VocabLang } from './vocab/types'

// Learning games and other extras beside the topics (Slepá mapa, Periodická tabulka, Matematické křížovky, Časová osa, Diktát, Neuronová síť, slovíčka, přijímačky).
// One registry, and each extra says where it belongs: the subjects it is part of, optionally only some grades.
// Every screen that offers extras asks the registry instead of linking them by hand: the home screen (the
// pupil's school), a grade, a subject and the Hry tab (games) or Učivo (preparation). A new game is one entry
// here; the app and the server pages (server/pages.ts) both read it.

export interface Extra {
  id: string
  /** hra = a game (the Hry tab), priprava = preparation for an exam (Učivo). */
  kind: 'hra' | 'priprava'
  name: string
  hint: string
  /** Shown on the key: an emoji, or `glyph` in the mono font (Aa). */
  emoji?: string
  glyph?: string
  c: KeyColor
  path: string
  /** The subjects it belongs to. */
  s: SubjectId[]
  /** Only in these grades; without it wherever one of the subjects is taught. */
  g?: YearId[]
  /** Topics it is offered in too (keys `<grade>/<subject>/<topic>`): the topic screen links it under the practice. */
  t?: string[]
}

const WORDS = 'slovicka-'
const range = (ls: Level[]) => (ls.length > 1 ? `${ls[0]}–${ls[ls.length - 1]}` : ls[0])

/**
 * Every extra of the release. `levels` = levels of a language's vocabulary in the release (src/vocab levelsOf in
 * the app, the release's files on the server): a language without words has no entry.
 */
export function extras(levels: (lang: VocabLang) => Level[]): Extra[] {
  return [
    { id: 'slepa-mapa', kind: 'hra', name: 'Slepá mapa', hint: 'kraje, Evropa, svět', emoji: '🗺️', c: 'teal', path: MAPS_PATH, s: ['zemepis', 'vlastiveda'] },
    { id: 'matematicke-krizovky', kind: 'hra', name: 'Matematické křížovky', hint: 'od sčítání do 10 po záporná čísla', emoji: '🔢', c: subjectMeta('matematika').c, path: CROSSWORD_PATH, s: ['matematika'] },
    { id: 'casova-osa', kind: 'hra', name: 'Časová osa', hint: 'co se stalo dřív? Česko, svět, vynálezy', emoji: '⏳', c: subjectMeta('dejepis').c, path: OSA_PATH, s: ['dejepis', 'vlastiveda'] },
    { id: 'diktat', kind: 'hra', name: 'Diktát', hint: 'i/y, shoda, předpony, mě/mně, velká písmena', emoji: '📝', c: subjectMeta('cestina').c, path: DIKTAT_PATH, s: ['cestina'], g: ['z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'z9', 's1', 's2', 's3', 's4'] },
    { id: 'neuronova-sit', kind: 'hra', name: 'Neuronová síť', hint: 'nauč počítač poznávat tvary', emoji: '🧠', c: 'magenta', path: NEURO_PATH, s: ['informatika', 'programovani'], t: ['z8/prirodopis/nervy-smysly', 's3/biologie/nervy-hormony'] },
    { id: 'psani', kind: 'hra', name: 'Psaní', hint: 'jméno, písmena a slova prstem nebo perem', emoji: '✏️', c: subjectMeta('cestina').c, path: PSANI_PATH, s: ['cestina'], g: ['z1', 'z2', 'z3'] },
    { id: 'periodicka-tabulka', kind: 'hra', name: 'Periodická tabulka', hint: 'prvky, značky a hra na slepou tabulku', emoji: '🧪', c: 'green', path: ELEMENTS_PATH, s: ['chemie'] },
    ...LANGS.flatMap((l): Extra[] => {
      const ls = levels(l.id)
      return ls.length ? [{ id: `${WORDS}${l.id}`, kind: 'hra', name: l.title, hint: `${range(ls)} · psaní, poslech, kartičky`, glyph: 'Aa', c: subjectMeta(l.subject).c, path: vocabPath(l.id), s: [l.subject] }] : []
    }),
    { id: EXAM.id, kind: 'priprava', name: EXAM.name, hint: EXAM.hint, emoji: EXAM.emoji, c: 'orange', path: `/${EXAM.id}`, s: ['cestina', 'matematika'], g: ['z9'] },
  ]
}

const fits = (x: Extra, g: GradeId, s: SubjectId) => x.s.includes(s) && (!x.g || (x.g as GradeId[]).includes(g))

/** Extras of a subject in a grade. */
export const extrasOf = (all: Extra[], g: GradeId, s: SubjectId) => all.filter((x) => fits(x, g, s))

/** Extras offered in a topic (`<grade>/<subject>/<topic>`). */
export const extrasOfTopic = (all: Extra[], key: string) => all.filter((x) => x.t?.includes(key))

/** Extras of any of the subjects of a grade (the grade screen, the pupil's school on the home screen). */
export const extrasFor = (all: Extra[], g: GradeId, subjects: SubjectId[]) => all.filter((x) => subjects.some((s) => fits(x, g, s)))

/** For a whole year: the words of several languages are one key, Slovíčka, which lists the languages. */
export function merged(list: Extra[]): Extra[] {
  const words = list.filter((x) => x.id.startsWith(WORDS))
  if (words.length < 2) return list
  const one: Extra = { id: 'slovicka', kind: 'hra', name: 'Slovíčka', hint: words.map((x) => subjectMeta(x.s[0]).name.toLowerCase()).join(', '), glyph: 'Aa', c: 'purple', path: '/slovicka', s: words.flatMap((x) => x.s) }
  return list.flatMap((x) => (x === words[0] ? [one] : words.includes(x) ? [] : [x]))
}
