import type { YearId } from '../content/types'
import { records } from '../progress/records'
import { TEXTS } from './texts'

// Diktát (/diktat): věty s vynechanými písmeny. Mezera se vyplní klepnutím a hned se ukáže, jestli je to správně
// a proč. Věty jsou v kódu (texts.ts) jako prvky Periodické tabulky.
//
// Zápis mezery ve větě: [správně/špatně/špatně:proč], např. „Kob[y/i:kobyla je vyjmenované slovo]la“.

export const DIKTAT_PATH = '/diktat'
export const DIKTAT_INTRO = 'Doplň do vět vynechaná písmena. U každého hned uvidíš, jestli je správně, a hlavně proč. Začni pravidlem, které zrovna berete ve škole.'

export type LevelId = 'mekke-tvrde' | 'vyjmenovana' | 'shoda' | 'predpony' | 'me-mne' | 'velka' | 'vse'

export interface Level {
  id: LevelId
  who: string
  title: string
  hint: string
  /** For which grades it is meant (the level list recommends one by the pupil's grade). */
  g: YearId[]
  /** The rule in short, on the result when there were mistakes. */
  rule: string
}

export const LEVELS: Level[] = [
  { id: 'mekke-tvrde', who: '2.–3. třída', title: 'Měkké a tvrdé souhlásky', hint: 'i, nebo y po č, r, k, ž…', g: ['z2'], rule: 'Po měkkých souhláskách (ž, š, č, ř, c, j, ď, ť, ň) píšeme i, po tvrdých (h, ch, k, r, d, t, n) y.' },
  { id: 'vyjmenovana', who: '3.–5. třída', title: 'Vyjmenovaná slova', hint: 'i, nebo y po b, l, m, p, s, v, z', g: ['z3', 'z4'], rule: 'Po obojetných souhláskách píšeme y ve vyjmenovaných slovech a ve slovech příbuzných. Jinde uvnitř slova píšeme i.' },
  { id: 'shoda', who: '5.–9. třída', title: 'Shoda přísudku s podmětem', hint: 'kluci běželi, holky běžely', g: ['z5', 'z6'], rule: 'Muži a zvířata rodu mužského: -li. Věci rodu mužského a rod ženský: -ly. Rod střední: -la.' },
  { id: 'predpony', who: '5.–9. třída', title: 'Předpony s-, z-, vz-', hint: 'spadl, zmrzl, vzlétl', g: ['z7'], rule: 'S- znamená dohromady nebo shora dolů a pryč, z- změnu nebo dokončení děje, vz- pohyb vzhůru.' },
  { id: 'me-mne', who: '6.–9. třída', title: 'Mě/mně, bě/bje, vě/vje', hint: 'pojď ke mně, objel, vjel', g: ['z8'], rule: 'Mě je 2. a 4. pád (tě), mně 3. a 6. pád (tobě). Bje a vje píšeme, když předpona ob- nebo v- stojí před je-.' },
  { id: 'velka', who: '5.–9. třída', title: 'Velká písmena', hint: 'Karlův most, základní škola', g: [], rule: 'Velké písmeno mají vlastní jména: lidé, místa, svátky, planety. Obecná pojmenování píšeme malým.' },
  { id: 'vse', who: '9. třída a SŠ', title: 'Velký diktát', hint: 'všechno dohromady, i na přijímačky', g: ['z9', 's1', 's2', 's3', 's4'], rule: 'Projdi si pravidla u chyb a zkus zvlášť ten diktát, který ti nešel.' },
]
export const levelById = (id?: string) => LEVELS.find((x) => x.id === id)
export const levelFor = (g?: string) => LEVELS.find((x) => (x.g as string[]).includes(g ?? ''))

export interface Gap { right: string; options: string[]; why: string }
/** A sentence: pieces of text and the gaps between them (`text.length === gaps.length + 1`). */
export interface Sentence { id: string; text: string[]; gaps: Gap[] }

/** Options always in the same order, so their order never gives the answer away. */
const ORDER = ['i', 'y', 'í', 'ý', 'a', 's', 'z', 'vz', 'mě', 'mně', 'bě', 'bje', 'vě', 'vje']
const rank = (o: string) => { const i = ORDER.indexOf(o); return i >= 0 ? i : o === o.toLowerCase() ? 90 : 91 }

export function parse(src: string): Sentence {
  const text: string[] = [], gaps: Gap[] = []
  let at = 0
  for (const m of src.matchAll(/\[([^:\]]+):([^\]]+)\]/g)) {
    text.push(src.slice(at, m.index))
    const options = m[1].split('/')
    gaps.push({ right: options[0], options: [...options].sort((a, b) => rank(a) - rank(b)), why: m[2] })
    at = m.index + m[0].length
  }
  text.push(src.slice(at))
  return { id: src, text, gaps }
}

export const sentencesOf = (lv: Level): Sentence[] =>
  (lv.id === 'vse' ? (Object.keys(TEXTS) as (keyof typeof TEXTS)[]).filter((k) => k !== 'mekke-tvrde').flatMap((k) => TEXTS[k]) : TEXTS[lv.id]).map(parse)

/** The whole word around a gap, filled in with `value` („kobyla“). */
export function wordAt(s: Sentence, g: number, value = s.gaps[g].right): string {
  const full = s.text.map((t, i) => t + (i < s.gaps.length ? (i === g ? `\u0001${value}\u0001` : s.gaps[i].right) : '')).join('')
  return (full.match(/[\p{L}\d]*\u0001[^\u0001]*\u0001[\p{L}\d]*/u)?.[0] ?? value).replace(/\u0001/g, '')
}

/** Sentences of a round. */
export const ROUND = 8

export const { save: saveBest, use: useBest } = records('sprtam:diktat')
