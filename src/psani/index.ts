import type { YearId } from '../content/types'
import { records } from '../progress/records'
import { resample, SLANT, write, writable, type Pt, type Script, type Written } from './font'

// Psaní (/psani): hra na psaní rukou prstem nebo perem (Apple Pencil) na dotykovém displeji. Předškoláci začnou
// svým jménem (velkými tiskacími písmeny, nebo psacím písmem) a uvolňovacími cviky; školáci jdou po lekcích jako
// v písance 1. a 2. třídy podle RVP: grafické prvky, malá psací písmena, slova, číslice, velká psací písmena a věty.
//
// Každé písmeno se píše ve třech krocích: obtáhni (předloha s puntíkem a šipkou, kde začít), podle teček a sám
// (vzor je nahoře, linky prázdné). Hodnocení porovná, kolik předlohy tah pokryl a kolik tahu leží na předloze
// (src/psani/index.ts evaluate), takže nezáleží na tloušťce čáry ani na drobném chvění ruky. Při obtahování a podle
// teček se navíc hodnotí každý tah hned po zvednutí pera (src/psani/strokes.ts) a u písmen pozná malá neuronová síť,
// jestli je napsané opravdu to písmeno (src/psani/recognize.ts).
//
// Písmo (tahy, pořadí, napojování) je v src/psani/font.ts. Bez API prohlížeče, testy: scripts/psani-test.ts.

export const PSANI_PATH = '/psani'
export const PSANI_INTRO = 'Nauč se psát rukou: prstem, nebo perem na tabletu. Předškoláci začnou svým jménem a uvolňovacími cviky, školáci jdou po lekcích jako v písance – od prvních čar přes malá psací písmena a slova až po velká písmena a věty. Každé písmeno nejdřív obtáhneš, pak napíšeš podle teček a nakonec sám.'

export type Stage = 'obtahni' | 'tecky' | 'sam'
export const STAGES: Record<Stage, { title: string; hint: string }> = {
  obtahni: { title: 'Obtáhni', hint: 'Začni u zeleného puntíku a jeď po šipce.' },
  tecky: { title: 'Podle teček', hint: 'Spoj tečky jedním tahem, jako bys psal.' },
  sam: { title: 'Napiš sám', hint: 'Podívej se na vzor a napiš ho na linky.' },
}

// --- Uvolňovací cviky: grafické prvky písma ---------------------------------------------------------------------

export type PrvekId = 'cary' | 'cikcak' | 'vlnky' | 'oblouky-horni' | 'oblouky-dolni' | 'ovaly' | 'sneci' | 'klicky-horni' | 'klicky-dolni' | 'smycky'

const curve = (n: number, f: (t: number) => Pt): Pt[] => Array.from({ length: n + 1 }, (_, i) => f(i / n))
const TAU = Math.PI * 2

/** The elements, in the order of the písanka (from straight lines to loops). */
export const PRVKY: { id: PrvekId; title: string; strokes: () => Pt[][]; slant: boolean }[] = [
  { id: 'cary', title: 'Svislé čáry', slant: true, strokes: () => Array.from({ length: 7 }, (_, i) => [[0.3 + i * 0.75, 1], [0.3 + i * 0.75, 2]]) },
  { id: 'cikcak', title: 'Cik cak', slant: false, strokes: () => [Array.from({ length: 11 }, (_, i) => [i * 0.5, i % 2 ? 1 : 2] as Pt)] },
  { id: 'vlnky', title: 'Vlnky', slant: false, strokes: () => [curve(240, (t) => [t * 5.4, 1.5 - 0.42 * Math.sin(t * TAU * 3)])] },
  { id: 'oblouky-horni', title: 'Horní oblouky', slant: true, strokes: () => [curve(300, (t) => [t * 4.8, 2 - Math.abs(Math.sin(t * Math.PI * 6)) * 0.98])] },
  { id: 'oblouky-dolni', title: 'Dolní oblouky', slant: true, strokes: () => [curve(300, (t) => [t * 4.8, 1 + Math.abs(Math.sin(t * Math.PI * 6)) * 0.98])] },
  // Ovals like the o of psací písmo: from the top right, round to the left.
  { id: 'ovaly', title: 'Ovály', slant: true, strokes: () => Array.from({ length: 4 }, (_, i) => curve(90, (t) => { const a = -Math.PI / 2 - 0.5 - t * TAU; return [0.55 + i * 1.25 + 0.34 * Math.cos(a), 1.5 + 0.5 * Math.sin(a)] })) },
  // Snails: a spiral from the middle out, three of them.
  { id: 'sneci', title: 'Šneci', slant: false, strokes: () => Array.from({ length: 3 }, (_, i) => curve(160, (t) => { const a = t * TAU * 2.25, r = 0.06 + t * 0.86; return [1.0 + i * 2.2 + r * Math.cos(a), 1.5 + r * Math.sin(a)] })) },
  // Loops up to the top line like l, down to the bottom line like j, and small ones like e.
  { id: 'klicky-horni', title: 'Horní kličky', slant: true, strokes: () => [curve(400, (t) => { const s = Math.PI + t * TAU * 5; return [0.12 * s - 0.32 * Math.sin(s) - 0.36, 1 - 0.95 * Math.cos(s)] })] },
  { id: 'klicky-dolni', title: 'Dolní kličky', slant: true, strokes: () => [curve(400, (t) => { const s = t * TAU * 5; return [0.12 * s + 0.32 * Math.sin(s), 2 - Math.cos(s)] })] },
  { id: 'smycky', title: 'Malé smyčky', slant: true, strokes: () => [curve(400, (t) => { const s = Math.PI + t * TAU * 6; return [0.13 * s - 0.24 * Math.sin(s) - 0.4, 1.5 - 0.48 * Math.cos(s)] })] },
]

function prvek(id: PrvekId): Written {
  const p = PRVKY.find((x) => x.id === id)!
  const strokes = p.strokes().map((s) => resample(p.slant ? s.map(([x, y]) => [x + (2 - y) * SLANT, y] as Pt) : s))
  let x0 = Infinity, x1 = -Infinity
  for (const s of strokes) for (const [x] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x) }
  return { strokes, x0, x1, top: 0, bottom: 3 }
}

// --- Lekce -----------------------------------------------------------------------------------------------------

export interface Item {
  id: string
  /** What is written: text in a script, or a graphic element. */
  text?: string
  prvek?: PrvekId
  script: Script
  stages: Stage[]
  /** How it is called (shown and read aloud): „písmeno e“, „slovo máma“. */
  label: string
}

export type LessonId = 'cviky' | 'tiskaci' | 'cislice' | 'mala-1' | 'mala-2' | 'mala-3' | 'mala-4' | 'mala-5' | 'mala-6' | 'velka-1' | 'velka-2' | 'velka-3' | 'velka-4' | 'velka-5' | 'vety'

export interface Lesson {
  id: LessonId
  title: string
  hint: string
  /** For whom, in words. */
  who: string
  /** The grades it is meant for (none = předškoláci; the home of the game recommends one by the pupil's grade). */
  g: YearId[]
  items: Item[]
  /** The part of the list it belongs to. */
  part: 'predskolaci' | 'prvni' | 'druha'
}

const ALL3: Stage[] = ['obtahni', 'tecky', 'sam']
const WORD: Stage[] = ['obtahni', 'sam']

const letters = (chars: string, script: Script = 'psaci'): Item[] => [...chars].map((ch) => ({ id: ch, text: ch, script, stages: ALL3, label: `písmeno ${ch}` }))
const digits = (chars: string): Item[] => [...chars].map((ch) => ({ id: ch, text: ch, script: 'tiskaci' as const, stages: ALL3, label: `číslice ${ch}` }))
const words = (list: string[], script: Script = 'psaci'): Item[] => list.map((w) => ({ id: w, text: w, script, stages: WORD, label: w.includes(' ') ? 'věta' : `slovo ${w}` }))

export const LESSONS: Lesson[] = [
  {
    id: 'cviky', part: 'predskolaci', title: 'Uvolňovací cviky', hint: 'čáry, vlnky, oblouky, šneci a kličky', who: 'předškoláci a 1. třída', g: ['z1'],
    items: PRVKY.map((p) => ({ id: p.id, prvek: p.id, script: 'psaci', stages: ['obtahni', 'tecky'], label: p.title })),
  },
  {
    id: 'tiskaci', part: 'predskolaci', title: 'Velká tiskací písmena', hint: 'od A do Z, jako na obrázkových knížkách', who: 'předškoláci', g: [],
    items: [...letters('AEIOUMLTSPVNKDJRBCHZYFGXWQ', 'tiskaci'), ...words(['MÁMA', 'TÁTA', 'AUTO', 'LES'], 'tiskaci')],
  },
  { id: 'cislice', part: 'prvni', title: 'Číslice', hint: 'od 0 do 9', who: '1. třída', g: ['z1'], items: [...digits('1234567890'), ...words(['10', '25'], 'tiskaci').map((x) => ({ ...x, label: `číslo ${x.text}` }))] },
  { id: 'mala-1', part: 'prvni', title: 'Malá písmena: i, u, e, l', hint: 'i í u ú ů e é ě l · úl, lilie', who: '1. třída', g: ['z1'], items: [...letters('iíuúůeéěl'), ...words(['úl', 'lilie'])] },
  { id: 'mala-2', part: 'prvni', title: 'Malá písmena: t, j, m, n', hint: 't ť j m n ň · jet, tele, tuleň', who: '1. třída', g: ['z1'], items: [...letters('tťjmnň'), ...words(['jet', 'tele', 'tuleň', 'mlít'])] },
  { id: 'mala-3', part: 'prvni', title: 'Malá písmena: a, o, d', hint: 'a á o ó d ď · máma, táta, doma', who: '1. třída', g: ['z1'], items: [...letters('aáoódď'), ...words(['máma', 'táta', 'doma', 'auto'])] },
  { id: 'mala-4', part: 'prvni', title: 'Malá písmena: y, p, s, r', hint: 'y ý p s š r ř · pes, myš, moře', who: '1. třída', g: ['z1'], items: [...letters('yýpsšrř'), ...words(['pyl', 'lípa', 'pes', 'myš', 'moře'])] },
  { id: 'mala-5', part: 'prvni', title: 'Malá písmena: v, c, z, k', hint: 'v w c č z ž k · voda, ovce, kočka', who: '1. třída', g: ['z1'], items: [...letters('vwcčzžk'), ...words(['voda', 'ovce', 'kočka', 'zima', 'nůžky'])] },
  { id: 'mala-6', part: 'prvni', title: 'Malá písmena: h, b, f, g', hint: 'h b f g x q · bota, žába, kniha', who: '1. třída', g: ['z1'], items: [...letters('hbfgxq'), ...words(['bota', 'žába', 'kniha', 'guma', 'fazole', 'taxi'])] },
  { id: 'velka-1', part: 'druha', title: 'Velká písmena: O, A, C, E', hint: 'O A C E G · Ema, Ola, Adam', who: '2. třída', g: ['z1', 'z2'], items: [...letters('OACEG'), ...words(['Ema', 'Ola', 'Adam', 'Cyril'])] },
  { id: 'velka-2', part: 'druha', title: 'Velká písmena: I, J, U, V', hint: 'I J U Ú Y V W · Ivan, Jana, Věra', who: '2. třída', g: ['z2'], items: [...letters('IJUÚYVW'), ...words(['Ivan', 'Jana', 'Věra', 'Ústí'])] },
  { id: 'velka-3', part: 'druha', title: 'Velká písmena: M, N, P, R', hint: 'M N P R B D · Marek, Pavel, Brno', who: '2. třída', g: ['z2'], items: [...letters('MNPRBD'), ...words(['Marek', 'Nela', 'Pavel', 'Brno', 'David'])] },
  { id: 'velka-4', part: 'druha', title: 'Velká písmena: T, H, K, L', hint: 'T F H K L S Z X Q · Tomáš, Hana, Karel', who: '2. třída', g: ['z2'], items: [...letters('TFHKLSZXQ'), ...words(['Tomáš', 'Filip', 'Hana', 'Karel', 'Lucie', 'Sára', 'Zuzana'])] },
  { id: 'velka-5', part: 'druha', title: 'Velká písmena s háčkem', hint: 'Č Š Ř Ž Ď Ť Ň · Čechy, Šimon, Řím', who: '2. třída', g: ['z2'], items: [...letters('ČŠŘŽĎŤŇ'), ...words(['Čechy', 'Šimon', 'Řím', 'Žofie'])] },
  { id: 'vety', part: 'druha', title: 'Věty', hint: 'Ema má mísu. Mám psa.', who: '2.–3. třída', g: ['z2', 'z3'], items: words(['Ema má mísu.', 'Mám psa.', 'Pes štěká.', 'Jdu domů.', 'Kde je Ota?', 'Máme rádi zimu.']) },
]

export const lessonById = (id?: string) => LESSONS.find((x) => x.id === id)

/** The lesson to continue with in a grade: the first one meant for it that is not finished yet. */
export function lessonFor(g: string | undefined, best: Record<string, number>): Lesson | undefined {
  const mine = LESSONS.filter((l) => (l.g as string[]).includes(g ?? ''))
  return mine.find((l) => lessonScore(l, best) === undefined || l.items.some((it) => (best[bestKey(l.id, it.id)] ?? 0) < 70)) ?? mine[mine.length - 1]
}

/** The written model of an item. */
export const model = (it: Item): Written => (it.prvek ? prvek(it.prvek) : write(it.text!, it.script))

// --- Moje jméno -----------------------------------------------------------------------------------------------

export const NAME_MAX = 14

/** The name the child writes and its script; in this device only (docs/SOUKROMI.md). */
export const NAME_KEY = 'sprtam-psani-jmeno'
export interface NameSetting { n: string; s: Script }

/** Letters and spaces only, at most NAME_MAX characters, the first letter capital. */
export function cleanName(raw: string): string {
  const t = raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)
  return t.charAt(0).toLocaleUpperCase('cs') + t.slice(1)
}

/** What can not be written of a name (characters the font does not have), to tell the parent. */
export const unwritable = (name: string, script: Script) => [...new Set([...name].filter((ch) => ch !== ' ' && !writable(ch, script)))]

/** The name lesson: every letter of the name once (in order), then the whole name. Ids carry the script (E is a
 *  different letter in print and in cursive) but never the name, so no former name stays in the records. */
export function nameLesson(name: string, script: Script): Item[] {
  const text = script === 'tiskaci' ? name.toLocaleUpperCase('cs') : name
  const seen = new Set<string>()
  const each = [...text].filter((ch) => ch !== ' ' && !seen.has(ch) && seen.add(ch)).map((ch) => ({ id: `${script}-${ch}`, text: ch, script, stages: ALL3, label: `písmeno ${ch}` }))
  return [...each, { id: `${script}-*`, text, script, stages: ['obtahni', 'tecky', 'sam'], label: 'celé jméno' }]
}

// --- Hodnocení -------------------------------------------------------------------------------------------------

/** How far from the model a stroke may run, in units of the small letter height. */
export const TOLERANCE: Record<Stage, number> = { obtahni: 0.17, tecky: 0.19, sam: 0.25 }

/** A point of a line and the direction the line runs there (unit vector; its sign does not matter). */
type Dir = [number, number, number, number]

/** Points of strokes with their direction (strokes are evenly resampled first). */
function directed(strokes: Pt[][]): Dir[] {
  return strokes.flatMap((s) => s.map(([x, y], i): Dir => {
    const a = s[Math.max(0, i - 2)], b = s[Math.min(s.length - 1, i + 2)]
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy)
    return l ? [x, y, dx / l, dy / l] : [x, y, 0, 0]
  }))
}

/** Points within `r` of a point running in about the same direction, fast: a grid of buckets. */
class Near {
  private cells = new Map<string, Dir[]>()
  constructor(pts: Dir[], private r: number) {
    for (const p of pts) {
      const k = `${Math.floor(p[0] / r)},${Math.floor(p[1] / r)}`
      const c = this.cells.get(k)
      if (c) c.push(p)
      else this.cells.set(k, [p])
    }
  }
  /** A point of the other line nearby that runs within ~55° of this one (a dot, with no direction, matches any). */
  has([x, y, ux, uy]: Dir): boolean {
    const cx = Math.floor(x / this.r), cy = Math.floor(y / this.r), r2 = this.r * this.r
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const p of this.cells.get(`${cx + i},${cy + j}`) ?? []) {
        if ((p[0] - x) ** 2 + (p[1] - y) ** 2 > r2) continue
        if ((!ux && !uy) || (!p[2] && !p[3]) || Math.abs(ux * p[2] + uy * p[3]) >= 0.57) return true
      }
    }
    return false
  }
}

export interface Verdict {
  /** 0–100. */
  pct: number
  /** Share of the model the ink covered, and share of the ink lying on the model. */
  cover: number
  prec: number
  /** The first stroke was written from the wrong end. */
  reversed: boolean
  /** The ink shifted by this much to fit the model (only „sám“). */
  dx: number
  /** How the ink was fitted onto the model in „sám“: x' = left + (x − left)·k + dx, y' = 2 + (y − 2)·k + dy. */
  fit?: { left: number; k: number; dx: number; dy: number }
}

/** Both must be good: mostly the worse of the two. */
const fit = (cover: number, prec: number) => Math.min(cover, prec) * 0.7 + ((cover + prec) / 2) * 0.3
const covered = (m: Dir[], near: Near) => (m.length ? m.filter((p) => near.has(p)).length / m.length : 0)
const moved = (pts: Dir[], dx: number, dy: number) => pts.map(([x, y, a, b]): Dir => [x + dx, y + dy, a, b])
const length = (strokes: Pt[][]) => strokes.reduce((t, s) => t + s.slice(1).reduce((u, p, i) => u + Math.hypot(p[0] - s[i][0], p[1] - s[i][1]), 0), 0)

/**
 * Compares the pupil's ink (strokes in units) with the model: how much of the model the ink covers and how much of
 * the ink lies on the model, both counting only ink running in the model's direction there (so a stick over an oval
 * does not cover it). In „sám“ the ink may be anywhere along the lines and a little above or below them.
 */
export function evaluate(w: Written, ink: Pt[][], stage: Stage): Verdict {
  const tol = TOLERANCE[stage]
  const m = directed(w.strokes)
  const strokes = ink.filter((s) => s.length).map((s) => resample(s, 0.04))
  const u0 = directed(strokes)
  if (u0.length < 2) return { pct: 0, cover: 0, prec: 0, reversed: false, dx: 0 }
  const mNear = new Near(m, tol)
  const score = (u: Dir[]) => fit(covered(m, new Near(u, tol)), covered(u, mNear))
  let dx = 0, dy = 0, k = 1
  if (stage === 'sam') {
    // Slide the ink along the lines (and a bit up and down) to where it fits the model best; a word written a bit
    // smaller or bigger is scaled to the model's size first (from its left end on the baseline).
    let left = Infinity, right = -Infinity
    for (const p of u0) { left = Math.min(left, p[0]); right = Math.max(right, p[0]) }
    let bestFit = -1
    for (const kk of [1, 0.88, 1.14]) {
      const us = u0.map(([x, y, a, b]): Dir => [left + (x - left) * kk, 2 + (y - 2) * kk, a, b])
      let best = [(w.x0 + w.x1) / 2 - (left + (left + (right - left) * kk)) / 2, 0], f0 = score(moved(us, best[0], 0))
      for (let step = 0.4; step >= 0.04; step /= 2) {
        for (let n = 0; n < 2; n++) for (const [ddx, ddy] of [[-step, 0], [step, 0], [0, -step], [0, step]]) {
          const c = [best[0] + ddx, Math.max(-0.25, Math.min(0.25, best[1] + ddy))]
          const f = score(moved(us, c[0], c[1]))
          if (f > f0) { best = c; f0 = f }
        }
      }
      if (f0 > bestFit + 0.01) { bestFit = f0; k = kk; [dx, dy] = best }
    }
  }
  const left0 = u0.reduce((a, p) => Math.min(a, p[0]), Infinity)
  const scaled = k === 1 ? u0 : u0.map(([x, y, a, b]): Dir => [left0 + (x - left0) * k, 2 + (y - 2) * k, a, b])
  const u = moved(scaled, dx, dy)
  const cover = covered(m, new Near(u, tol))
  const prec = covered(u, mNear)
  const f = fit(cover, prec)
  let pct = Math.max(0, Math.min(1, (f - 0.64) / (0.93 - 0.64)))
  // Far more ink than the model has is scribbling, however much of it lies on the lines.
  const ratio = length(strokes) / Math.max(0.1, length(w.strokes))
  if (ratio > 1.6) pct *= 1.6 / ratio
  if (cover < 0.6) pct = Math.min(pct, 0.35)
  // Direction of the first (main) stroke: the ink stroke that runs along it should start at its start.
  const first = w.strokes[0], a = first[0], b = first[first.length - 1]
  let reversed = false
  const d = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1])
  if (d(a, b) > 0.5) {
    const sh = strokes.map((s) => s.map(([x, y]) => [left0 + (x - left0) * k + dx, 2 + (y - 2) * k + dy] as Pt))
    const s = sh.reduce((x, y) => (Math.min(d(y[0], a), d(y[y.length - 1], a)) < Math.min(d(x[0], a), d(x[x.length - 1], a)) ? y : x))
    reversed = d(s[s.length - 1], a) + 0.2 < d(s[0], a) && d(s[0], b) < tol * 2.5
  }
  return { pct: Math.round(pct * 100), cover, prec, reversed, dx, fit: { left: left0, k, dx, dy } }
}

export const verdictText = (pct: number) => (pct >= 90 ? 'Krásně napsané!' : pct >= 70 ? 'Dobře!' : pct >= 40 ? 'Skoro. Zkus to ještě jednou.' : 'Tohle ještě nebylo ono. Zkus to znovu.')

// --- Rekordy ---------------------------------------------------------------------------------------------------

// The best result (0–100) per `<lesson>/<item>` and `jmeno/<name>` stays in this device only (docs/SOUKROMI.md).
const best = records('sprtam:psani')
export const saveBest = best.save
export const useBest = best.use
export const bestKey = (lesson: string, item: string) => `${lesson}/${item}`

/** The result of a lesson: the mean of its items, undefined until one is written. */
export function lessonScore(l: Lesson, b: Record<string, number>): number | undefined {
  const done = l.items.map((it) => b[bestKey(l.id, it.id)]).filter((x) => x !== undefined)
  return done.length ? Math.round(done.reduce((a, x) => a + x, 0) / l.items.length) : undefined
}
