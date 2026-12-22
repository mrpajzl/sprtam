import { resample, type Pt, type Script } from './font'

// Psaní: malá neuronová síť, která pozná, jaké písmeno dítě napsalo (src/psani/model/*.json). Doplňuje geometrické
// hodnocení (src/psani/index.ts evaluate): to měří, jak přesně čára sedí na předloze, síť se dívá na celý tvar
// a pořadí tahů a pozná, když dítě napsalo jiné písmeno (b místo d, l místo e) nebo jen čmáralo, i když část čáry
// náhodou leží na předloze.
//
// Vstup: tahy v jednotkách písma (linky jako v písance) převzorkované na 32 bodů po celé dráze pera, i s přesuny
// mezi tahy: pro každý bod poloha (vodorovně od středu písmene, svisle od linek, takže velikost vůči linkám se
// počítá), směr pera a jestli pero psalo, a k tomu šířka, výška, počet tahů a délka čáry. Jedna skrytá vrstva
// (ReLU), na výstupu pravděpodobnost každého písmene písma a „není to písmeno“.
//
// Natrénovaná je na písmu hry (src/psani/font.ts) s náhodnými změnami, jaké dělá dětská ruka: jiný sklon a velikost,
// roztřesená čára, kratší náběh, přerušený tah, posunutá čárka. Trénink: scripts/psani-train.ts. Váhy jsou
// v int8 (~40 kB na písmo), načtou se až při psaní písmene. Síť běží jen v zařízení, nic se nikam neposílá
// a tahy se neukládají.

/** Points along the pen's path. */
export const N = 32
export const INPUTS = N * 5 + 4

/** The baseline-centred vertical middle of a script's letters. */
const MID: Record<Script, number> = { psaci: 1.5, tiskaci: 1 }
/** A move between strokes counts this much of its length (it is not ink, but where the next stroke starts matters). */
const JUMP = 0.35

/** The strokes as the network's input. */
export function features(strokes: Pt[][], script: Script): Float32Array {
  const ss = strokes.filter((s) => s.length).map((s) => resample(s, 0.04))
  const out = new Float32Array(INPUTS)
  if (!ss.length) return out
  // The pen's path: ink segments and the moves between strokes.
  const segs: { a: Pt; b: Pt; ink: number; len: number }[] = []
  let ink = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, sx = 0, n = 0
  ss.forEach((s, k) => {
    if (k) { const a = ss[k - 1][ss[k - 1].length - 1], b = s[0]; segs.push({ a, b, ink: 0, len: Math.hypot(b[0] - a[0], b[1] - a[1]) * JUMP }) }
    if (s.length === 1) segs.push({ a: s[0], b: s[0], ink: 1, len: 0.02 })
    for (let i = 1; i < s.length; i++) { const l = Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); segs.push({ a: s[i - 1], b: s[i], ink: 1, len: l }); ink += l }
    for (const [x, y] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); sx += x; n++ }
  })
  const cx = sx / n, total = segs.reduce((t, s) => t + s.len, 0) || 1
  const at: { p: Pt; ink: number }[] = []
  let si = 0, done = 0
  for (let i = 0; i < N; i++) {
    const t = (total * i) / (N - 1)
    while (si < segs.length - 1 && done + segs[si].len < t) { done += segs[si].len; si++ }
    const g = segs[si], u = g.len ? Math.max(0, Math.min(1, (t - done) / g.len)) : 0
    at.push({ p: [g.a[0] + (g.b[0] - g.a[0]) * u, g.a[1] + (g.b[1] - g.a[1]) * u], ink: g.ink })
  }
  for (let i = 0; i < N; i++) {
    const p = at[i].p, a = at[Math.max(0, i - 1)].p, b = at[Math.min(N - 1, i + 1)].p
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1
    out.set([p[0] - cx, p[1] - MID[script], dx / l, dy / l, at[i].ink], i * 5)
  }
  out.set([x1 - x0, y1 - y0, Math.min(ss.length, 6) / 3, Math.min(ink, 8) / 4], N * 5)
  return out
}

// --- The network -----------------------------------------------------------------------------------------------

export interface Net {
  /** The classes: every character, and last „not a letter“. */
  classes: string[]
  hidden: number
  w1: Float32Array // hidden × INPUTS
  b1: Float32Array
  w2: Float32Array // classes × hidden
  b2: Float32Array
  /** Input normalisation (mean and spread of each input over the training data). */
  mu: Float32Array
  sd: Float32Array
}

export const OTHER = '∅'

/** The probability of every class. */
export function predict(net: Net, x: Float32Array): Float32Array {
  const H = net.hidden, C = net.classes.length
  const xn = new Float32Array(INPUTS)
  for (let i = 0; i < INPUTS; i++) xn[i] = (x[i] - net.mu[i]) / net.sd[i]
  const h = new Float32Array(H)
  for (let j = 0; j < H; j++) {
    let s = net.b1[j]
    const o = j * INPUTS
    for (let i = 0; i < INPUTS; i++) s += net.w1[o + i] * xn[i]
    h[j] = s > 0 ? s : 0
  }
  const z = new Float32Array(C)
  let max = -Infinity
  for (let c = 0; c < C; c++) {
    let s = net.b2[c]
    const o = c * H
    for (let j = 0; j < H; j++) s += net.w2[o + j] * h[j]
    z[c] = s
    if (s > max) max = s
  }
  let sum = 0
  for (let c = 0; c < C; c++) { z[c] = Math.exp(z[c] - max); sum += z[c] }
  for (let c = 0; c < C; c++) z[c] /= sum
  return z
}

// --- Stored weights (int8, base64) -----------------------------------------------------------------------------

export interface Packed { v: 1; script: Script; classes: string; hidden: number; s1: number; w1: string; b1: number[]; s2: number; w2: string; b2: number[]; mu: number[]; sd: number[] }

const unb64 = (s: string) => (typeof atob === 'function' ? Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) : new Uint8Array(Buffer.from(s, 'base64')))
const r4 = (v: Float32Array) => [...v].map((x) => Math.round(x * 1e4) / 1e4)

/** Weights as signed bytes times one scale (packing runs in the training script, in Node). */
function q8(w: Float32Array): { s: number; b: string } {
  let m = 1e-8
  for (const x of w) m = Math.max(m, Math.abs(x))
  const s = m / 127
  const bytes = Uint8Array.from(w, (x) => (Math.round(x / s) + 256) % 256)
  return { s, b: Buffer.from(bytes).toString('base64') }
}
const dq8 = (b: string, s: number) => Float32Array.from(unb64(b), (x) => (x > 127 ? x - 256 : x) * s)

export function pack(net: Net, script: Script): Packed {
  const a = q8(net.w1), b = q8(net.w2)
  return { v: 1, script, classes: net.classes.join(''), hidden: net.hidden, s1: a.s, w1: a.b, b1: r4(net.b1), s2: b.s, w2: b.b, b2: r4(net.b2), mu: r4(net.mu), sd: r4(net.sd) }
}
export function unpack(p: Packed): Net {
  return { classes: [...p.classes], hidden: p.hidden, w1: dq8(p.w1, p.s1), b1: Float32Array.from(p.b1), w2: dq8(p.w2, p.s2), b2: Float32Array.from(p.b2), mu: Float32Array.from(p.mu), sd: Float32Array.from(p.sd) }
}

// --- What the network says about a letter ----------------------------------------------------------------------

/** The same letter for the network's verdict: case and diacritics aside (they are checked by the shape), and
 *  shapes that are the same letter in the font (0 and O). */
export const fold = (ch: string) => ch.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('cs').replace('0', 'o')

export interface Guess {
  /** The character the network sees (OTHER = not a letter). */
  ch: string
  /** Its probability, and that of the letter wanted. */
  p: number
  want: number
  /** The network's opinion: the letter wanted, another letter, not a letter at all, or not sure. */
  says: 'match' | 'other-letter' | 'scribble' | 'unsure'
}

export function guess(net: Net, strokes: Pt[][], script: Script, want: string): Guess {
  const p = predict(net, features(strokes, script))
  let top = 0
  for (let c = 1; c < p.length; c++) if (p[c] > p[top]) top = c
  const f = fold(want)
  const pw = net.classes.reduce((t, ch, c) => t + (ch !== OTHER && fold(ch) === f ? p[c] : 0), 0)
  const ch = net.classes[top]
  const says: Guess['says'] = pw >= 0.4 ? 'match'
    : ch === OTHER && p[top] >= 0.75 ? 'scribble'
    : ch !== OTHER && fold(ch) !== f && p[top] >= 0.6 && pw < 0.1 ? 'other-letter'
    : 'unsure'
  return { ch, p: p[top], want: pw, says }
}

const nets: Partial<Record<Script, Promise<Net | null>>> = {}

/** The network of a script, loaded once (a separate file, so the game starts without waiting for it). */
export function loadNet(script: Script): Promise<Net | null> {
  return (nets[script] ??= (script === 'psaci' ? import('./model/psaci.json') : import('./model/tiskaci.json'))
    .then((m) => unpack((m.default ?? m) as Packed))
    .catch(() => { delete nets[script]; return null }))
}
