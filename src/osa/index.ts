import type { YearId } from '../content/types'
import { records } from '../progress/records'
import { EVENTS, type Event, type Theme } from './events'

// Časová osa (/casova-osa): události se jedna po druhé řadí na osu mezi ty, které už na ní jsou. Letopočet se
// ukáže až po zařazení. Děj se tak učí po souvislostech („bylo to před Husem, nebo po něm?“), ne jako seznam čísel.
// Události jsou v kódu (events.ts) jako prvky Periodické tabulky.

export const OSA_PATH = '/casova-osa'
export const OSA_INTRO = 'Zařaď událost na časovou osu: stalo se to dřív, nebo později než ostatní? Letopočet se ukáže, až událost zařadíš. Osa postupně roste, takže je to pořád těžší.'

export type SetId = 'cesko' | 'svet' | 'dvacate' | 'objevy' | 'vse'

export interface EventSet {
  id: SetId
  title: string
  hint: string
  emoji: string
  /** For which grades it is meant (the list recommends one by the pupil's grade). */
  g: YearId[]
  has: (e: Event) => boolean
}

const theme = (t: Theme) => (e: Event) => e.t === t
export const SETS: EventSet[] = [
  { id: 'cesko', title: 'České dějiny', hint: 'od Sáma po vstup do EU', emoji: '🦁', g: ['z4', 'z5', 'z7'], has: theme('cesko') },
  { id: 'svet', title: 'Svět', hint: 'od pyramid po Berlínskou zeď', emoji: '🌍', g: ['z6', 'z8'], has: theme('svet') },
  { id: 'dvacate', title: '20. a 21. století', hint: 'války, komunismus a svoboda', emoji: '📻', g: ['z9', 's3', 's4'], has: (e) => e.t !== 'objevy' && e.y >= 1900 },
  { id: 'objevy', title: 'Vynálezy a objevy', hint: 'od knihtisku po černou díru', emoji: '💡', g: [], has: theme('objevy') },
  { id: 'vse', title: 'Všechno dohromady', hint: 'dějiny Česka, světa a vynálezy', emoji: '🎲', g: ['s1', 's2'], has: () => true },
]
export const setById = (id?: string) => SETS.find((s) => s.id === id)
export const setFor = (g?: string) => SETS.find((s) => (s.g as string[]).includes(g ?? ''))
export const eventsOf = (s: EventSet) => EVENTS.filter(s.has).sort((a, b) => a.y - b.y)

/** Events to place in a round (one more is on the line from the start). */
export const ROUND = 9

/** „asi 2560 př. n. l.“, „1348“ */
export const yearText = (e: Pick<Event, 'y' | 'c'>) => `${e.c ? 'asi ' : ''}${Math.abs(e.y)}${e.y < 0 ? ' př. n. l.' : ''}`

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }

/** Is the order of two events certain? Never two of the same year; an „asi“ year needs some distance. */
export const apart = (a: Event, b: Event) => Math.abs(a.y - b.y) > (a.c || b.c ? (Math.min(a.y, b.y) < 0 ? 100 : 5) : 0)

/** Events of a new round: `ROUND` + 1 of them (or `only` and one more), every pair with a certain order. The first one starts on the line. */
export function deal(pool: Event[], only: Event[] = []): Event[] {
  const want = only.length ? only.length + 1 : ROUND + 1
  const out: Event[] = [...only]
  for (const e of shuffle(pool)) {
    if (out.length >= want) break
    if (!out.includes(e) && out.every((x) => apart(x, e))) out.push(e)
  }
  // Mistakes to repeat are all asked: the added event is the one that starts on the line.
  return only.length && out.length > only.length ? [out.at(-1)!, ...shuffle(out.slice(0, -1))] : shuffle(out)
}

/** Where an event belongs among the sorted events on the line (0 = before all of them). */
export const slotOf = (line: Event[], e: Event) => line.filter((x) => x.y < e.y).length

export const { save: saveBest, use: useBest } = records('sprtam:osa')
export type { Event }
