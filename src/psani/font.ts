// Písmo hry Psaní (src/psani): tahy písmen tak, jak se píšou, ne obrysy. Každé písmeno je středová čára pera
// (cesty SVG s příkazy M, L, C), v pořadí a směru, ve kterém ho dítě píše. Z toho hra kreslí předlohu, tečky,
// animaci „Ukaž mi“ i hodnocení. Bez API prohlížeče, takže to běží i v testech (scripts/psani-test.ts).
//
// Souřadnice: výška malého písmene = 1. Horní linka y = 0, pomocná (střední) linka y = 1, základní linka y = 2,
// dolní linka y = 3 (jako linkování písanky 1. třídy). Psací písmo se kreslí rovně a nakonec se nakloní doprava.
//
// Psací písmo (podle školní předlohy, zjednodušené): malé písmeno začíná náběhem ze základní linky (lead) a končí
// tahem, který se napojí na další písmeno. `exit` říká, kde končí: low = u základní linky (u, i, a …), high = nahoře
// u pomocné linky (o, v, b, w – další písmeno se napojí shora), none = nenapojuje se (některá velká písmena).
// Háčky, čárky, tečky a příčky (x) se píšou až po dopsání spojené části slova, jako ve škole.

export type Pt = [number, number]

/** Script: psací písmo (connected cursive) or velká tiskací (hůlkové) písmena for the youngest. */
export type Script = 'psaci' | 'tiskaci'

export interface Glyph {
  /** Advance width. */
  w: number
  /** Lead-in from the baseline (0, 1.9) to the start of `d` (only cursive lower-case letters and some capitals). */
  lead?: string
  /** The main stroke (joined to its neighbours in cursive). */
  d: string
  /** Strokes written after it: dots, accents, bars, the second stroke of x. */
  x?: string[]
  /** Strokes written before it (the stem of B, H, K, P, R). */
  pre?: string[]
  exit?: 'low' | 'high' | 'none'
  /** The lead-in is part of the letter's shape (the loop of e): after a high exit the bridge goes into it. */
  loop?: boolean
}

/** The point where cursive letters join: a bit above the baseline, rising to the right. */
const J = 1.9
/** Down to the baseline and up to the join point: the end of i, u, a, t … from a down-stroke at x. */
const end = (x: number) => `L${x} 1.7 C${x} 1.95 ${x + 0.15} 2.02 ${x + 0.3} 2.02 C${x + 0.4} 2.02 ${x + 0.48} 1.97 ${x + 0.55} ${J}`
const endW = (x: number) => x + 0.55
/** The lead-in: from the join point up to (x, y), arriving steeply (into a down-stroke). */
const up = (x: number, y = 1) => `M0 ${J} C0.18 1.79 ${x - 0.06} ${y + 0.4} ${x} ${y}`
/** Diacritics of a lower-case letter centred at x (an accent sits above the midline). */
const acute = (x: number) => `M${x - 0.02} 0.78 L${x + 0.2} 0.42`
const caron = (x: number) => `M${x - 0.17} 0.45 L${x} 0.75 L${x + 0.17} 0.45`
const ring = (x: number) => `M${x} 0.42 C${x + 0.12} 0.42 ${x + 0.16} 0.5 ${x + 0.16} 0.58 C${x + 0.16} 0.68 ${x + 0.08} 0.74 ${x} 0.74 C${x - 0.09} 0.74 ${x - 0.16} 0.67 ${x - 0.16} 0.58 C${x - 0.16} 0.49 ${x - 0.09} 0.42 ${x} 0.42`
const dot = (x: number, y = 0.6) => `M${x} ${y} L${x + 0.02} ${y + 0.03}`
/** Háček of ď and ť: a short tick right of the stem top. */
const tick = (x: number, y = 0.05) => `M${x} ${y} L${x - 0.06} ${y + 0.32}`
/** Accents of capitals sit above the top line. */
const acuteC = (x: number) => `M${x - 0.05} -0.15 L${x + 0.18} -0.45`
const caronC = (x: number) => `M${x - 0.17} -0.45 L${x} -0.15 L${x + 0.17} -0.45`
const ringC = (x: number) => `M${x} -0.5 C${x + 0.12} -0.5 ${x + 0.16} -0.42 ${x + 0.16} -0.34 C${x + 0.16} -0.24 ${x + 0.08} -0.18 ${x} -0.18 C${x - 0.09} -0.18 ${x - 0.16} -0.25 ${x - 0.16} -0.34 C${x - 0.16} -0.43 ${x - 0.09} -0.5 ${x} -0.5`

// Shared shapes of cursive letters.
/** The oval of a, d, g, q: from its top right, round to the left, up the right side to the midline. */
const OVAL = 'M0.82 1.12 C0.72 0.98 0.58 0.96 0.47 0.99 C0.27 1.05 0.2 1.38 0.21 1.6 C0.23 1.86 0.37 2.01 0.52 2.01 C0.7 2.01 0.82 1.75 0.86 1.0'
const OVAL_LEAD = `M0 ${J} C0.25 1.76 0.52 1.24 0.82 1.12`
/** The upper loop of l, b, h, k, f: up the right side to the top line and down the left side. */
const LOOP = 'M0.82 0.55 C0.86 0.22 0.75 0.0 0.6 0.0 C0.45 0.0 0.4 0.22 0.4 0.55'
const LOOP_LEAD = `M0 ${J} C0.35 1.65 0.75 1.05 0.82 0.55`
/** The lower loop of j, y, g: from a down-stroke at x to the bottom line, round to the left and up to the join. */
const desc = (x: number) => `L${x} 2.6 C${x} 2.9 ${x - 0.14} 3.0 ${x - 0.28} 3.0 C${x - 0.45} 3.0 ${x - 0.45} 2.8 ${x - 0.33} 2.64 C${x - 0.18} 2.4 ${x + 0.12} 2.08 ${x + 0.45} ${J}`
/** An arch of m, n, h, p: from the baseline back up the stem at x, over to x + 0.58, down. */
const arch = (x: number) => `L${x} 1.35 C${x + 0.05} 1.1 ${x + 0.2} 1.0 ${x + 0.32} 1.0 C${x + 0.5} 1.0 ${x + 0.58} 1.15 ${x + 0.58} 1.35`
/** The bowl of v, b, w ending high: down to the baseline, up the right side, a small loop, out at the midline. */
const bowl = (x: number) => `L${x} 1.6 C${x} 1.85 ${x + 0.15} 2.02 ${x + 0.32} 2.02 C${x + 0.52} 2.02 ${x + 0.62} 1.6 ${x + 0.6} 1.05 C${x + 0.58} 1.12 ${x + 0.68} 1.12 ${x + 0.88} 1.0`

const LOWER: Record<string, Glyph> = {
  a: { w: endW(0.86), lead: OVAL_LEAD, d: `${OVAL} ${end(0.86)}` },
  b: { w: 1.28, lead: LOOP_LEAD, d: `${LOOP} ${bowl(0.4)}`, exit: 'high' },
  c: { w: 0.92, lead: `M0 ${J} C0.3 1.7 0.55 1.17 0.74 1.14`, d: 'M0.74 1.14 C0.86 1.13 0.86 1.03 0.72 0.99 C0.45 0.92 0.22 1.25 0.22 1.55 C0.22 1.85 0.38 2.02 0.58 2.02 C0.72 2.02 0.83 1.97 0.92 1.9' },
  d: { w: endW(0.86), lead: OVAL_LEAD, d: `${OVAL.replace(/ 0\.86 1\.0$/, ' 0.86 1.1')} L0.86 0.0 ${end(0.86)}` },
  e: { w: 0.92, loop: true, lead: `M0 ${J} C0.3 1.76 0.74 1.52 0.74 1.22`, d: 'M0.74 1.22 C0.74 1.02 0.62 0.95 0.5 0.95 C0.31 0.95 0.2 1.25 0.2 1.5 C0.2 1.84 0.35 2.02 0.56 2.02 C0.72 2.02 0.83 1.97 0.92 1.9' },
  f: { w: 0.98, lead: LOOP_LEAD, d: `${LOOP} L0.4 2.6 C0.4 2.88 0.5 3.0 0.6 3.0 C0.76 3.0 0.8 2.7 0.62 2.32 C0.52 2.12 0.72 1.96 0.98 ${J}` },
  g: { w: 1.31, lead: OVAL_LEAD, d: `${OVAL} ${desc(0.86)}` },
  h: { w: endW(0.98), lead: LOOP_LEAD, d: `${LOOP} L0.4 2.0 ${arch(0.4)} ${end(0.98)}` },
  i: { w: endW(0.5), lead: up(0.5), d: `M0.5 1 ${end(0.5)}`, x: [dot(0.52)] },
  j: { w: 0.95, lead: up(0.5), d: `M0.5 1 ${desc(0.5)}`, x: [dot(0.52)] },
  k: { w: 1.3, lead: LOOP_LEAD, d: `${LOOP} L0.4 2.0 L0.4 1.45 C0.55 1.08 0.95 0.95 0.95 1.2 C0.95 1.42 0.68 1.5 0.5 1.46 C0.68 1.52 0.75 1.6 0.75 1.75 ${end(0.75).replace(/^L0\.75 1\.7 /, '')}` },
  l: { w: endW(0.4), lead: LOOP_LEAD, d: `${LOOP} ${end(0.4)}` },
  m: { w: endW(1.46), lead: up(0.3), d: `M0.3 1 L0.3 2.0 ${arch(0.3)} L0.88 2.0 ${arch(0.88)} ${end(1.46)}` },
  n: { w: endW(0.88), lead: up(0.3), d: `M0.3 1 L0.3 2.0 ${arch(0.3)} ${end(0.88)}` },
  o: { w: 1.12, lead: `M0 ${J} C0.25 1.76 0.5 1.25 0.74 1.08`, d: 'M0.74 1.08 C0.6 0.95 0.36 1.0 0.26 1.3 C0.16 1.6 0.3 2.01 0.53 2.01 C0.76 2.01 0.88 1.7 0.85 1.35 C0.83 1.15 0.75 1.03 0.66 1.03 C0.6 1.03 0.62 1.11 0.75 1.11 C0.88 1.11 1.0 1.03 1.12 1.0', exit: 'high' },
  p: { w: 1.08, lead: up(0.3), d: 'M0.3 1 L0.3 3.0 L0.3 1.35 C0.35 1.1 0.5 1.0 0.62 1.0 C0.82 1.0 0.9 1.2 0.9 1.45 C0.9 1.8 0.7 2.01 0.5 2.01 C0.4 2.01 0.33 1.97 0.31 1.92 C0.55 2.04 0.82 2.0 1.08 1.9' },
  q: { w: 1.3, lead: OVAL_LEAD, d: `${OVAL} L0.86 3.0 C0.95 2.6 1.08 2.1 1.3 ${J}` },
  r: { w: endW(0.66), lead: up(0.28), d: 'M0.28 1 C0.36 1.1 0.5 1.12 0.62 1.04 C0.67 1.15 0.66 1.3 0.66 1.45 ' + end(0.66) },
  s: { w: 0.94, lead: `M0 ${J} C0.2 1.7 0.4 1.3 0.5 0.98`, d: 'M0.5 0.98 C0.66 1.25 0.82 1.5 0.77 1.75 C0.72 1.97 0.5 2.04 0.3 1.96 C0.22 1.93 0.3 1.86 0.45 1.93 C0.62 2.0 0.78 1.98 0.94 1.9' },
  t: { w: endW(0.5), lead: up(0.5, 0.35), d: `M0.5 0.35 ${end(0.5)}`, x: ['M0.22 1.0 L0.82 1.0'] },
  u: { w: endW(1.05), lead: up(0.4), d: `M0.4 1 L0.4 1.7 C0.4 1.95 0.55 2.02 0.7 2.02 C0.9 2.02 1.0 1.6 1.05 1.0 ${end(1.05)}` },
  v: { w: 1.18, lead: up(0.3), d: `M0.3 1 ${bowl(0.3)}`, exit: 'high' },
  w: { w: 1.78, lead: up(0.3), d: `M0.3 1 L0.3 1.6 C0.3 1.85 0.43 2.02 0.6 2.02 C0.8 2.02 0.9 1.6 0.9 1.0 ${bowl(0.9)}`, exit: 'high' },
  x: { w: 1.25, lead: `M0 ${J} C0.2 1.75 0.32 1.02 0.5 1.0`, d: 'M0.5 1.0 C0.68 1.0 0.72 1.3 0.72 1.5 C0.72 1.85 0.85 2.02 1.0 2.02 C1.1 2.02 1.18 1.97 1.25 1.9', x: ['M1.0 1.05 C0.82 1.0 0.72 1.3 0.72 1.5 C0.72 1.75 0.6 2.02 0.38 2.0'] },
  y: { w: 1.5, lead: up(0.4), d: `M0.4 1 L0.4 1.7 C0.4 1.95 0.55 2.02 0.7 2.02 C0.9 2.02 1.0 1.6 1.05 1.0 ${desc(1.05)}` },
  z: { w: 1.1, lead: `M0 ${J} C0.18 1.6 0.28 1.12 0.36 1.05`, d: 'M0.36 1.05 C0.5 0.95 0.76 0.95 0.8 1.1 C0.85 1.3 0.6 1.6 0.4 1.86 C0.62 1.8 0.8 1.92 0.8 2.2 C0.8 2.6 0.6 3.0 0.4 3.0 C0.26 3.0 0.26 2.8 0.4 2.6 C0.6 2.3 0.88 2.02 1.1 1.9' },
}

/** Letters with a diacritic: the base letter and the mark. */
const MARKS: Record<string, [string, string]> = {
  á: ['a', acute(0.55)], č: ['c', caron(0.52)], ď: ['d', tick(1.12)], é: ['e', acute(0.5)], ě: ['e', caron(0.5)],
  í: ['i', acute(0.5)], ň: ['n', caron(0.6)], ó: ['o', acute(0.55)], ř: ['r', caron(0.48)], š: ['s', caron(0.5)],
  ť: ['t', tick(0.78, 0.2)], ú: ['u', acute(0.72)], ů: ['u', ring(0.72)], ý: ['y', acute(0.72)], ž: ['z', caron(0.55)],
}
for (const [ch, [base, mark]] of Object.entries(MARKS)) {
  const b = LOWER[base]
  // The dot of i gives way to the accent.
  LOWER[ch] = { ...b, x: [...(b.x ?? []).filter(() => base !== 'i'), mark] }
}

/** The stem of B, D, H, K, P, R: a small hook at the top, straight down. */
const STEM = 'M0.12 0.35 C0.25 0.05 0.5 0.0 0.5 0.3 L0.45 2.0'

const UPPER: Record<string, Glyph> = {
  A: { w: endW(1.15), d: `M0.08 2.0 C0.4 1.45 0.7 0.6 0.95 0.0 L1.15 1.6 ${end(1.15).replace(/^L1\.15 1\.7 /, 'L1.15 1.7 ')}`, x: ['M0.38 1.25 C0.65 1.12 0.95 1.15 1.3 1.22'] },
  B: { w: 1.3, d: 'M0.5 0.12 C0.8 -0.05 1.12 0.1 1.12 0.45 C1.12 0.75 0.86 0.95 0.55 0.95 C0.95 0.95 1.2 1.2 1.2 1.5 C1.2 1.85 0.9 2.02 0.45 1.95', pre: [STEM], exit: 'none' },
  C: { w: 1.15, d: 'M1.0 0.3 C1.0 0.1 0.86 0.0 0.7 0.0 C0.3 0.0 0.05 0.5 0.05 1.1 C0.05 1.65 0.3 2.02 0.65 2.02 C0.85 2.02 1.0 1.96 1.15 1.9' },
  D: { w: 1.3, d: `${STEM} C0.42 2.06 0.24 2.05 0.15 1.95 C0.06 1.85 0.2 1.8 0.45 1.9 C0.8 2.05 1.26 1.7 1.26 1.0 C1.26 0.3 0.8 -0.05 0.3 0.06`, exit: 'none' },
  E: { w: 1.15, d: 'M1.0 0.3 C0.95 0.1 0.8 0.0 0.6 0.0 C0.3 0.0 0.15 0.2 0.15 0.45 C0.15 0.75 0.4 0.92 0.65 0.95 C0.35 0.95 0.05 1.15 0.05 1.5 C0.05 1.85 0.35 2.02 0.65 2.02 C0.85 2.02 1.0 1.96 1.15 1.9' },
  F: { w: 1.25, d: 'M0.65 0.12 L0.55 1.85 C0.52 2.02 0.35 2.05 0.2 1.95', x: ['M0.0 0.2 C0.3 0.0 0.6 0.15 0.9 0.05 C1.0 0.02 1.1 0.0 1.25 0.0', 'M0.32 1.0 L0.88 1.0'], exit: 'none' },
  G: { w: 1.5, d: `M1.05 0.3 C1.0 0.1 0.85 0.0 0.7 0.0 C0.3 0.0 0.05 0.5 0.05 1.05 C0.05 1.6 0.3 2.0 0.6 2.0 C0.85 2.0 1.0 1.7 1.05 1.1 ${desc(1.05)}` },
  H: { w: endW(1.12), d: `M1.2 0.0 L1.12 1.6 ${end(1.12)}`, pre: [STEM], x: ['M0.47 1.0 L1.14 1.0'] },
  I: { w: 1.0, d: 'M1.0 0.06 C0.72 -0.02 0.55 0.15 0.55 0.4 L0.5 1.8 C0.48 2.0 0.3 2.05 0.1 1.92', exit: 'none' },
  J: { w: 0.95, d: `M1.0 0.06 C0.72 -0.02 0.55 0.15 0.55 0.4 ${desc(0.5)}` },
  K: { w: endW(1.0), d: `M1.15 0.05 C0.8 0.3 0.6 0.75 0.5 1.05 C0.75 1.15 0.95 1.45 1.0 1.65 ${end(1.0)}`, pre: [STEM] },
  L: { w: 1.2, d: 'M0.9 0.2 C0.85 0.0 0.65 -0.02 0.55 0.15 C0.45 0.35 0.5 1.0 0.45 1.6 C0.4 1.9 0.2 2.05 0.1 1.95 C0.0 1.85 0.2 1.75 0.45 1.85 C0.7 1.97 0.95 2.02 1.2 1.9' },
  M: { w: endW(1.3), d: `M0.1 1.95 C0.2 1.6 0.25 0.6 0.35 0.2 C0.4 0.0 0.52 0.0 0.56 0.2 L0.78 1.6 L1.0 0.2 C1.05 0.0 1.16 0.0 1.2 0.2 L1.3 1.6 ${end(1.3)}` },
  N: { w: 1.45, d: 'M0.1 1.95 C0.2 1.6 0.25 0.6 0.35 0.2 C0.4 0.0 0.52 0.0 0.56 0.2 L0.98 1.8 C1.04 1.0 1.08 0.4 1.22 0.02 C1.28 0.14 1.36 0.1 1.45 0.05', exit: 'none' },
  O: { w: 1.3, d: 'M0.75 0.05 C0.35 -0.05 0.05 0.45 0.05 1.05 C0.05 1.65 0.35 2.02 0.65 2.02 C1.0 2.02 1.2 1.6 1.2 1.0 C1.2 0.4 0.95 0.0 0.7 0.0 C0.5 0.0 0.45 0.2 0.6 0.25 C0.75 0.3 0.95 0.2 1.1 0.1', exit: 'none' },
  P: { w: 1.25, d: 'M0.5 0.15 C0.8 -0.05 1.15 0.1 1.15 0.5 C1.15 0.85 0.85 1.05 0.48 1.0', pre: [STEM], exit: 'none' },
  Q: { w: 1.4, d: 'M0.75 0.05 C0.35 -0.05 0.05 0.45 0.05 1.05 C0.05 1.65 0.35 2.02 0.65 2.02 C1.0 2.02 1.2 1.6 1.2 1.0 C1.2 0.4 0.95 0.0 0.7 0.0', x: ['M0.62 1.62 C0.85 1.75 0.98 2.02 1.4 1.95'], exit: 'none' },
  R: { w: endW(0.95), d: `M0.5 0.15 C0.8 -0.05 1.15 0.1 1.15 0.5 C1.15 0.85 0.85 1.05 0.48 1.0 C0.75 1.1 0.9 1.4 0.95 1.65 ${end(0.95)}`, pre: [STEM] },
  S: { w: 1.1, d: 'M1.05 0.2 C0.95 0.05 0.8 0.0 0.65 0.0 C0.4 0.0 0.25 0.2 0.3 0.45 C0.38 0.8 0.9 1.0 0.95 1.45 C1.0 1.85 0.7 2.02 0.45 2.02 C0.2 2.02 0.05 1.85 0.05 1.7', exit: 'none' },
  T: { w: 1.25, d: 'M0.65 0.12 L0.55 1.85 C0.52 2.02 0.35 2.05 0.2 1.95', x: ['M0.0 0.2 C0.3 0.0 0.6 0.15 0.9 0.05 C1.0 0.02 1.1 0.0 1.25 0.0'], exit: 'none' },
  U: { w: endW(1.15), d: `M0.1 0.35 C0.2 0.05 0.4 0.0 0.45 0.25 L0.4 1.6 C0.4 1.85 0.55 2.02 0.72 2.02 C0.95 2.02 1.1 1.6 1.15 0.0 ${end(1.15)}` },
  V: { w: 1.45, d: 'M0.1 0.35 C0.2 0.05 0.4 0.0 0.45 0.25 L0.55 1.6 C0.6 1.9 0.7 2.02 0.8 2.02 C1.0 2.02 1.15 1.2 1.2 0.0 C1.25 0.2 1.35 0.1 1.45 0.05', exit: 'none' },
  W: { w: 2.05, d: 'M0.1 0.35 C0.2 0.05 0.4 0.0 0.45 0.25 L0.55 1.6 C0.6 1.9 0.7 2.02 0.8 2.02 C1.0 2.02 1.08 1.4 1.12 0.6 C1.16 1.4 1.25 2.02 1.42 2.02 C1.6 2.02 1.75 1.2 1.8 0.0 C1.85 0.2 1.95 0.1 2.05 0.05', exit: 'none' },
  X: { w: 1.25, d: 'M0.1 0.3 C0.3 0.0 0.5 0.1 0.6 0.5 L0.75 1.5 C0.85 1.9 1.0 2.05 1.25 1.9', x: ['M1.2 0.1 L0.1 1.95'], exit: 'none' },
  Y: { w: 1.6, d: `M0.1 0.35 C0.2 0.05 0.4 0.0 0.45 0.25 L0.4 1.6 C0.4 1.85 0.55 2.02 0.72 2.02 C0.95 2.02 1.1 1.6 1.15 0.0 ${desc(1.15)}` },
  Z: { w: 1.15, d: 'M0.15 0.25 C0.35 0.0 0.7 0.05 1.05 0.0 L0.2 1.85 C0.5 1.75 0.75 2.1 1.15 1.9' },
}
// Punctuation of the sentences: a full stop, a comma, a question and an exclamation mark.
LOWER['.'] = { w: 0.35, d: dot(0.1, 1.95), exit: 'none' }
LOWER[','] = { w: 0.35, d: 'M0.14 1.92 L0.04 2.25', exit: 'none' }
LOWER['?'] = { w: 0.9, d: 'M0.2 0.45 C0.25 0.15 0.45 0.0 0.65 0.0 C0.9 0.0 1.0 0.2 1.0 0.42 C1.0 0.8 0.55 0.95 0.55 1.5', x: [dot(0.55, 1.95)], exit: 'none' }
LOWER['!'] = { w: 0.5, d: 'M0.3 0.0 L0.25 1.5', x: [dot(0.24, 1.95)], exit: 'none' }

const UPPER_MARKS: Record<string, [string, string]> = {
  Á: ['A', acuteC(0.95)], Č: ['C', caronC(0.62)], Ď: ['D', caronC(0.62)], É: ['E', acuteC(0.62)], Ě: ['E', caronC(0.62)],
  Í: ['I', acuteC(0.72)], Ň: ['N', caronC(0.75)], Ó: ['O', acuteC(0.65)], Ř: ['R', caronC(0.75)], Š: ['S', caronC(0.62)],
  Ť: ['T', caronC(0.65)], Ú: ['U', acuteC(0.75)], Ů: ['U', ringC(0.75)], Ý: ['Y', acuteC(0.75)], Ž: ['Z', caronC(0.62)],
}
for (const [ch, [base, mark]] of Object.entries(UPPER_MARKS)) UPPER[ch] = { ...UPPER[base], x: [...(UPPER[base].x ?? []), mark] }

/** Velká tiskací písmena (and digits): upright, from the top line (0) to the baseline (2), no joins. */
const PRINT: Record<string, Glyph> = {
  A: { w: 1.2, d: 'M0 2 L0.6 0 L1.2 2', x: ['M0.24 1.3 L0.96 1.3'] },
  B: { w: 1.05, d: 'M0 0 L0 2', x: ['M0 0 L0.52 0 C0.82 0 0.95 0.2 0.95 0.48 C0.95 0.77 0.8 0.95 0.5 0.95 L0 0.95 M0.5 0.95 C0.88 0.95 1.05 1.2 1.05 1.48 C1.05 1.8 0.85 2 0.55 2 L0 2'] },
  C: { w: 1.1, d: 'M1.08 0.35 C0.92 0.1 0.72 0 0.56 0 C0.2 0 0 0.45 0 1 C0 1.55 0.2 2 0.56 2 C0.76 2 0.94 1.9 1.08 1.65' },
  D: { w: 1.12, d: 'M0 0 L0 2', x: ['M0 0 L0.36 0 C0.86 0 1.12 0.45 1.12 1 C1.12 1.55 0.86 2 0.36 2 L0 2'] },
  E: { w: 0.95, d: 'M0 0 L0 2', x: ['M0 0 L0.95 0', 'M0 1 L0.8 1', 'M0 2 L0.95 2'] },
  F: { w: 0.95, d: 'M0 0 L0 2', x: ['M0 0 L0.95 0', 'M0 1 L0.8 1'] },
  G: { w: 1.15, d: 'M1.08 0.35 C0.92 0.1 0.72 0 0.56 0 C0.2 0 0 0.45 0 1 C0 1.55 0.2 2 0.56 2 C0.8 2 1.0 1.88 1.1 1.7 L1.1 1.15 L0.62 1.15' },
  H: { w: 1.1, d: 'M0 0 L0 2', x: ['M1.1 0 L1.1 2', 'M0 1 L1.1 1'] },
  I: { w: 0, d: 'M0 0 L0 2' },
  J: { w: 0.85, d: 'M0.85 0 L0.85 1.5 C0.85 1.85 0.64 2 0.42 2 C0.2 2 0.05 1.85 0 1.6' },
  K: { w: 1.05, d: 'M0 0 L0 2', x: ['M1.02 0 L0.04 1.12 L1.05 2'] },
  L: { w: 0.9, d: 'M0 0 L0 2 L0.9 2' },
  M: { w: 1.35, d: 'M0 2 L0 0 L0.68 1.3 L1.35 0 L1.35 2' },
  N: { w: 1.1, d: 'M0 2 L0 0 L1.1 2 L1.1 0' },
  O: { w: 1.25, d: 'M0.62 0 C0.25 0 0 0.45 0 1 C0 1.55 0.25 2 0.62 2 C1.0 2 1.25 1.55 1.25 1 C1.25 0.45 1.0 0 0.62 0' },
  P: { w: 1.0, d: 'M0 0 L0 2', x: ['M0 0 L0.52 0 C0.84 0 1.0 0.24 1.0 0.52 C1.0 0.8 0.84 1.05 0.52 1.05 L0 1.05'] },
  Q: { w: 1.3, d: 'M0.62 0 C0.25 0 0 0.45 0 1 C0 1.55 0.25 2 0.62 2 C1.0 2 1.25 1.55 1.25 1 C1.25 0.45 1.0 0 0.62 0', x: ['M0.78 1.5 L1.3 2.1'] },
  R: { w: 1.05, d: 'M0 0 L0 2', x: ['M0 0 L0.52 0 C0.84 0 1.0 0.24 1.0 0.52 C1.0 0.8 0.84 1.05 0.52 1.05 L0 1.05 M0.5 1.05 L1.05 2'] },
  S: { w: 1.08, d: 'M1.0 0.3 C0.9 0.1 0.72 0 0.52 0 C0.25 0 0.05 0.18 0.05 0.48 C0.05 0.8 0.35 0.9 0.6 1.0 C0.9 1.1 1.08 1.25 1.08 1.52 C1.08 1.82 0.85 2 0.55 2 C0.3 2 0.1 1.9 0 1.68' },
  T: { w: 1.1, d: 'M0 0 L1.1 0', x: ['M0.55 0 L0.55 2'] },
  U: { w: 1.1, d: 'M0 0 L0 1.4 C0 1.78 0.25 2 0.55 2 C0.85 2 1.1 1.78 1.1 1.4 L1.1 0' },
  V: { w: 1.2, d: 'M0 0 L0.6 2 L1.2 0' },
  W: { w: 1.7, d: 'M0 0 L0.4 2 L0.85 0.6 L1.3 2 L1.7 0' },
  X: { w: 1.1, d: 'M0 0 L1.1 2', x: ['M1.1 0 L0 2'] },
  Y: { w: 1.2, d: 'M0 0 L0.6 1', x: ['M1.2 0 L0.6 1 L0.6 2'] },
  Z: { w: 1.05, d: 'M0 0 L1.05 0 L0 2 L1.05 2' },
  0: { w: 0.95, d: 'M0.48 0 C0.18 0 0 0.45 0 1 C0 1.55 0.18 2 0.48 2 C0.78 2 0.95 1.55 0.95 1 C0.95 0.45 0.78 0 0.48 0' },
  1: { w: 0.65, d: 'M0.05 0.5 L0.65 0 L0.65 2' },
  2: { w: 1.05, d: 'M0.05 0.45 C0.1 0.15 0.35 0 0.55 0 C0.85 0 1.0 0.22 1.0 0.5 C1.0 0.9 0.5 1.4 0 2 L1.05 2' },
  3: { w: 1.05, d: 'M0.05 0.3 C0.2 0.08 0.4 0 0.55 0 C0.82 0 0.98 0.2 0.98 0.45 C0.98 0.72 0.75 0.9 0.45 0.92 C0.8 0.95 1.05 1.15 1.05 1.45 C1.05 1.8 0.8 2 0.5 2 C0.3 2 0.1 1.9 0 1.72' },
  4: { w: 1.1, d: 'M0.75 0 L0 1.4 L1.1 1.4', x: ['M0.78 0.7 L0.78 2'] },
  5: { w: 1.05, d: 'M0.15 0 L0.08 0.9 C0.25 0.8 0.4 0.78 0.55 0.78 C0.85 0.78 1.05 1.0 1.05 1.38 C1.05 1.75 0.8 2 0.5 2 C0.3 2 0.1 1.9 0 1.72', x: ['M0.15 0 L0.95 0'] },
  6: { w: 1.05, d: 'M0.9 0.15 C0.75 0.05 0.62 0 0.5 0 C0.2 0 0.02 0.5 0.02 1.2 C0.02 1.7 0.25 2 0.55 2 C0.85 2 1.05 1.75 1.05 1.42 C1.05 1.1 0.85 0.88 0.55 0.88 C0.3 0.88 0.08 1.05 0.03 1.3' },
  7: { w: 1.05, d: 'M0 0 L1.05 0 L0.35 2' },
  8: { w: 1.05, d: 'M0.53 0.95 C0.25 0.85 0.08 0.7 0.08 0.47 C0.08 0.2 0.28 0 0.53 0 C0.78 0 0.98 0.2 0.98 0.47 C0.98 0.7 0.8 0.85 0.53 0.95 C0.22 1.05 0.02 1.25 0.02 1.5 C0.02 1.8 0.25 2 0.53 2 C0.81 2 1.04 1.8 1.04 1.5 C1.04 1.25 0.84 1.05 0.53 0.95' },
  9: { w: 1.05, d: 'M1.0 0.75 C0.95 1.0 0.75 1.1 0.5 1.1 C0.22 1.1 0.02 0.88 0.02 0.55 C0.02 0.22 0.25 0 0.52 0 C0.82 0 1.02 0.3 1.02 0.8 C1.02 1.5 0.85 2 0.45 2 C0.3 2 0.15 1.92 0.05 1.8' },
}
const PRINT_MARKS: Record<string, [string, number, 'a' | 'c' | 'r']> = {
  Á: ['A', 0.6, 'a'], Č: ['C', 0.56, 'c'], Ď: ['D', 0.5, 'c'], É: ['E', 0.45, 'a'], Ě: ['E', 0.45, 'c'], Í: ['I', 0, 'a'],
  Ň: ['N', 0.55, 'c'], Ó: ['O', 0.62, 'a'], Ř: ['R', 0.5, 'c'], Š: ['S', 0.54, 'c'], Ť: ['T', 0.55, 'c'], Ú: ['U', 0.55, 'a'],
  Ů: ['U', 0.55, 'r'], Ý: ['Y', 0.6, 'a'], Ž: ['Z', 0.52, 'c'],
}
for (const [ch, [base, x, m]] of Object.entries(PRINT_MARKS)) {
  PRINT[ch] = { ...PRINT[base], x: [...(PRINT[base].x ?? []), m === 'a' ? acuteC(x) : m === 'c' ? caronC(x) : ringC(x)] }
}

/** Psací písmo leans to the right by this much per unit of height. */
export const SLANT = 0.22
/** Gap between printed letters and the width of a space. */
const PRINT_GAP = 0.42
const SPACE = { psaci: 0.9, tiskaci: 0.9 }

/** Can this text be written in the script (letters the font has, spaces)? Lower-case letters print as capitals. */
export function writable(text: string, script: Script): boolean {
  return [...text].every((ch) => ch === ' ' || !!glyphOf(ch, script))
}

function glyphOf(ch: string, script: Script): Glyph | undefined {
  if (script === 'tiskaci') return PRINT[ch.toLocaleUpperCase('cs')] ?? PRINT[ch]
  return LOWER[ch] ?? UPPER[ch] ?? (/[0-9]/.test(ch) ? PRINT[ch] : undefined)
}

/** The text as it is written in the script: printed letters are capitals. */
export const shown = (text: string, script: Script) => (script === 'tiskaci' ? text.toLocaleUpperCase('cs') : text)

// --- Paths to points -------------------------------------------------------------------------------------------

/** The sub-paths of an SVG path (M, L, C only, absolute), as points every ~`step` units. */
export function sample(d: string, step = 0.04): Pt[][] {
  const tokens = d.match(/[MLC]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? []
  const out: Pt[][] = []
  let cur: Pt = [0, 0]
  let line: Pt[] = []
  let i = 0
  const n = () => Number(tokens[i++])
  let cmd = ''
  while (i < tokens.length) {
    if (/[MLC]/.test(tokens[i])) cmd = tokens[i++]
    if (cmd === 'M') {
      if (line.length) out.push(line)
      cur = [n(), n()]
      line = [cur]
      cmd = 'L' // further pairs after M are lines
    } else if (cmd === 'L') {
      const to: Pt = [n(), n()]
      const k = Math.max(1, Math.ceil(Math.hypot(to[0] - cur[0], to[1] - cur[1]) / step))
      for (let j = 1; j <= k; j++) line.push([cur[0] + ((to[0] - cur[0]) * j) / k, cur[1] + ((to[1] - cur[1]) * j) / k])
      cur = to
    } else if (cmd === 'C') {
      const a: Pt = [n(), n()], b: Pt = [n(), n()], to: Pt = [n(), n()]
      const p0 = cur
      const len = Math.hypot(a[0] - p0[0], a[1] - p0[1]) + Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(to[0] - b[0], to[1] - b[1])
      const k = Math.max(2, Math.ceil(len / step))
      for (let j = 1; j <= k; j++) {
        const t = j / k, u = 1 - t
        line.push([u * u * u * p0[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * to[0], u * u * u * p0[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * to[1]])
      }
      cur = to
    } else i++ // unknown token: skip
  }
  if (line.length) out.push(line)
  return out
}

/** Even spacing along a polyline (the samples of curves bunch up where they bend). */
export function resample(line: Pt[], step = 0.04): Pt[] {
  if (line.length < 2) return line.slice()
  const out: Pt[] = [line[0]]
  let left = step
  for (let i = 1; i < line.length; i++) {
    let [x0, y0] = line[i - 1]
    const [x1, y1] = line[i]
    let seg = Math.hypot(x1 - x0, y1 - y0)
    while (seg >= left) {
      const t = left / seg
      x0 += (x1 - x0) * t
      y0 += (y1 - y0) * t
      out.push([x0, y0])
      seg -= left
      left = step
    }
    left -= seg
  }
  const last = line[line.length - 1], tail = out[out.length - 1]
  if (Math.hypot(last[0] - tail[0], last[1] - tail[1]) > step / 4) out.push(last)
  return out
}

// --- Layout ----------------------------------------------------------------------------------------------------

export interface Written {
  /** The strokes in writing order (points in units, slanted). */
  strokes: Pt[][]
  /** Horizontal extent and the lines it needs. */
  x0: number
  x1: number
  top: number
  bottom: number
}

const shift = (pts: Pt[][], dx: number): Pt[][] => pts.map((s) => s.map(([x, y]) => [x + dx, y] as Pt))
const join = (a: Pt[], b: Pt[]): Pt[] => (a.length && b.length && Math.hypot(a[a.length - 1][0] - b[0][0], a[a.length - 1][1] - b[0][1]) < 1e-6 ? [...a, ...b.slice(1)] : [...a, ...b])

/** A connecting stroke from the high exit of o, v, b, w to the start of the next letter's body. */
function bridge(from: Pt, to: Pt): Pt[] {
  const [x0, y0] = from, [x1, y1] = to
  const dx = x1 - x0
  return sample(`M${x0} ${y0} C${x0 + dx * 0.45} ${y0 - 0.05} ${x1 - dx * 0.3} ${y1 + (y0 - y1) * 0.2 - 0.05} ${x1} ${y1}`, 0.02)[0]
}

/** Writes a text in a script: the strokes, joined in cursive, in the order a pupil writes them. */
export function write(text: string, script: Script): Written {
  const strokes: Pt[][] = []
  let pen: Pt[] | null = null // the stroke being written (cursive joins letters into one)
  let extras: Pt[][] = [] // accents and dots: written when the pen lifts
  let exit: Glyph['exit'] | 'start' = 'start'
  let x = 0
  const lift = () => {
    if (pen) strokes.push(pen)
    strokes.push(...extras)
    pen = null
    extras = []
  }
  const chars = [...shown(text, script)]
  chars.forEach((ch, i) => {
    if (ch === ' ') {
      lift() // (the last letter already got its tail)
      x += SPACE[script]
      exit = 'start'
      return
    }
    const g = glyphOf(ch, script)
    if (!g) return
    const body = shift(sample(g.d), x)
    const marks = (g.x ?? []).flatMap((d) => shift(sample(d), x))
    if (script === 'tiskaci' || /[0-9]/.test(ch)) {
      // Printed letters and digits: every stroke on its own.
      lift()
      strokes.push(...body, ...marks)
      x += g.w + PRINT_GAP
      exit = 'none'
      return
    }
    const pre = (g.pre ?? []).flatMap((d) => shift(sample(d), x))
    if (pre.length) { lift(); strokes.push(...pre); exit = 'start' }
    const lead = g.lead ? shift(sample(g.lead), x)[0] : null
    const start = body[0][0]
    if (pen && exit === 'low' && lead) pen = join(join(pen, lead), body[0])
    else if (pen && exit === 'high' && g.loop && lead) {
      // Into the lead-in from above, about a third of the way up, so the loop of e stays a loop.
      const k = lead.findIndex((p) => p[0] - lead[0][0] >= 0.3)
      pen = join(join(pen, bridge(pen[pen.length - 1], lead[k])), [...lead.slice(k + 1), ...body[0]])
    } else if (pen && exit === 'high') pen = join(join(pen, bridge(pen[pen.length - 1], start)), body[0])
    else {
      lift()
      pen = lead ? join(lead, body[0]) : body[0]
    }
    extras.push(...body.slice(1), ...marks)
    exit = g.exit ?? 'low'
    x += g.w
    if (exit === 'none') { lift() }
    const next = chars[i + 1]
    if (pen && exit === 'low' && (next === undefined || /[ .,?!]/.test(next))) pen = join(pen, tail(x))
  })
  lift()
  const slanted = script === 'psaci' ? strokes.map((s) => s.map(([px, py]) => [px + (2 - py) * SLANT, py] as Pt)) : strokes
  let x0 = Infinity, x1 = -Infinity, top = 0, bottom = 2
  for (const s of slanted) for (const [px, py] of s) { x0 = Math.min(x0, px); x1 = Math.max(x1, px); top = Math.min(top, py); bottom = Math.max(bottom, py) }
  return { strokes: slanted.map((s) => resample(s)), x0, x1, top, bottom }
}

/** The short up-stroke that ends the last letter of a cursive word. */
const tail = (x: number) => sample(`M${x} ${J} C${x + 0.1} 1.82 ${x + 0.2} 1.72 ${x + 0.28} 1.6`)[0]

/** Every character the font can write in a script (for the checks). */
export const CHARS = { psaci: [...Object.keys(LOWER), ...Object.keys(UPPER), ...'0123456789'], tiskaci: Object.keys(PRINT) }
