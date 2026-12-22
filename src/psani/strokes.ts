import { resample, type Pt, type Written } from './font'
import { TOLERANCE, type Stage } from './index'

// Psaní: hodnocení každého tahu hned, jak dítě zvedne pero (kroky Obtáhni a Podle teček, kde je předloha s čísly).
// Tah se porovná s tahem předlohy, který je na řadě: každý bod čáry je zelený, když leží na předloze a vede stejným
// směrem, a červený, když z ní ujel nebo jede obráceně. Tah, který začal jinde než u puntíku, jel obráceně, ujel
// z předlohy nebo byl jiný než ten s číslem na řadě, se nepočítá (hra ho po chvíli smaže a dítě ho napíše znovu).
// Dlouhý tah (spojené psací slovo) se smí psát i po kouscích: další kousek navazuje tam, kde předchozí skončil.
//
// Bez API prohlížeče, testy: scripts/psani-test.ts.

/** Why a stroke does not count. */
export type Mistake = 'start' | 'reversed' | 'off' | 'order'

/** How far the strokes of the model are written: for each, which of its points the ink already covered. */
export interface Progress {
  /** The stroke to write now (= strokes.length when all are written). */
  k: number
  covered: boolean[][]
}

export interface Judgement {
  ok: boolean
  mistake?: Mistake
  /** For each point of the ink as it was written: on the model (green) or not (red). */
  marks: boolean[]
  /** The model stroke this one was meant to be (for the messages: „tah číslo 2“). */
  stroke: number
  /** A model stroke got finished by this ink. */
  finished: boolean
  /** Where the mistake is (the first red point), in units; for the effects. */
  at?: Pt
  progress: Progress
}

export const startProgress = (w: Written): Progress => ({ k: 0, covered: w.strokes.map((s) => s.map(() => false)) })

/** A stroke this short is a dot (of i, j) or a tiny mark: written by any short touch near it. */
const isDot = (s: Pt[]) => s.length <= 4
/** A stroke counts as written when this share of it is covered. */
const DONE = 0.9
const STEP = 0.04

/** Direction of a polyline at each point (unit vectors, [0, 0] where it does not move). */
function dirs(s: Pt[]): Pt[] {
  return s.map((_, i) => {
    const a = s[Math.max(0, i - 2)], b = s[Math.min(s.length - 1, i + 2)]
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy)
    return l ? [dx / l, dy / l] : [0, 0]
  })
}

/** The ink resampled evenly, and for each original point the index of its resampled point. */
function even(raw: Pt[]): { pts: Pt[]; of: number[] } {
  const pts = resample(raw, STEP)
  let t = 0
  const of = raw.map((p, i) => {
    if (i) t += Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1])
    return Math.min(pts.length - 1, Math.round(t / STEP))
  })
  return { pts, of }
}

const done = (c: boolean[]) => c.length > 0 && c.filter(Boolean).length / c.length >= DONE
/** The first stroke not written yet. */
const nextOf = (covered: boolean[][], from = 0) => { let k = from; while (k < covered.length && done(covered[k])) k++; return k }
/** Where on a stroke writing goes on: the first point not covered yet. */
const frontier = (c: boolean[]) => { const i = c.indexOf(false); return i < 0 ? c.length : i }

interface Match {
  /** Per ink point: index of the model point it runs along (in the right direction), or -1. */
  j: number[]
  /** Per ink point: near the model, but running the other way. */
  back: boolean[]
}

/** How the ink runs along one model stroke. */
function along(m: Pt[], md: Pt[], pts: Pt[], pd: Pt[], tol: number, from: number): Match {
  const j: number[] = [], back: boolean[] = []
  const t2 = tol * tol
  let prev = -1
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i], [ux, uy] = pd[i]
    let best = -1, bestCost = Infinity, against = false
    for (let q = 0; q < m.length; q++) {
      const d2 = (m[q][0] - x) ** 2 + (m[q][1] - y) ** 2
      if (d2 > t2) continue
      const dot = ux * md[q][0] + uy * md[q][1]
      const still = (!ux && !uy) || (!md[q][0] && !md[q][1])
      if (still || dot > 0.45) {
        // Of the model points near enough, the one that follows the previous match (a loop crosses itself, an oval
        // ends where it starts); the first one where writing is to go on.
        const cost = Math.abs(q - (prev < 0 ? from : prev + 1)) * 0.02 + d2
        if (cost < bestCost) { bestCost = cost; best = q }
      } else if (dot < -0.45) against = true
    }
    j.push(best)
    back.push(best < 0 && against)
    if (best >= 0) prev = best
  }
  return { j, back }
}

/** Marks the model points within `tol` of matched ink points (and the ones between consecutive matches). */
function cover(m: Pt[], pts: Pt[], j: number[], tol: number, into: boolean[]) {
  const t2 = tol * tol
  let last = -1
  for (let i = 0; i < pts.length; i++) {
    const q = j[i]
    if (q < 0) { last = -1; continue }
    for (let r = Math.max(0, q - 4); r <= Math.min(m.length - 1, q + 4); r++) {
      if ((m[r][0] - pts[i][0]) ** 2 + (m[r][1] - pts[i][1]) ** 2 <= t2) into[r] = true
    }
    // A fast pen leaves gaps between samples: what lies between two neighbouring matches is covered too.
    if (last >= 0 && q > last && q - last < 8) for (let r = last; r <= q; r++) into[r] = true
    last = q
  }
}

/**
 * Judges one stroke the pupil just wrote (points in units, as written) against the model stroke that is on turn,
 * and moves the progress on when it counts.
 */
export function judgeStroke(w: Written, progress: Progress, raw: Pt[], stage: Stage): Judgement {
  const tol = TOLERANCE[stage]
  const k = progress.k
  const covered = progress.covered.map((c) => c.slice())
  const { pts, of } = even(raw)
  const pd = dirs(pts)
  const len = pts.length * STEP
  const fail = (mistake: Mistake, green: boolean[], stroke = k): Judgement => {
    const bad = green.findIndex((g) => !g)
    return { ok: false, mistake, marks: of.map((i) => green[i]), stroke, finished: false, at: pts[bad < 0 ? 0 : bad], progress }
  }
  if (k >= w.strokes.length) return fail('off', pts.map(() => false), w.strokes.length - 1)

  const m = w.strokes[k]
  // A dot: any short touch near it.
  if (isDot(m)) {
    const near = pts.map(([x, y]) => Math.hypot(x - m[0][0], y - m[0][1]) <= tol * 1.6)
    if (len <= 0.45 && near.some(Boolean)) {
      covered[k] = m.map(() => true)
      return { ok: true, marks: of.map(() => true), stroke: k, finished: true, progress: { k: nextOf(covered, k), covered } }
    }
    // Written as a longer line somewhere else: perhaps another stroke first.
  }

  // The ink against every stroke not written yet (and the written ones: going over them again is not wrong).
  const md = w.strokes.map(dirs)
  const matches = w.strokes.map((s, q) => (isDot(s) ? null : along(s, md[q], pts, pd, tol, frontier(covered[q]))))
  const good = pts.map((_, i) => matches.some((mt) => mt && mt.j[i] >= 0))
  const back0 = pts.map((_, i) => !good[i] && matches.some((mt) => mt?.back[i]))
  // Against the model for a moment (at the tip of a turn, where the stroke goes back up its own line) is not yet
  // going backwards: only a run of points is.
  const back = back0.map((b, i) => b && back0.slice(Math.max(0, i - 2), i + 3).filter(Boolean).length >= 3)
  // Green is ink on the model (not running against it); at a sharp turn the direction is vague, so nearness is enough.
  const t2 = tol * tol
  const near = pts.map(([x, y], i) => good[i] || (!back[i] && w.strokes.some((s) => s.some((p) => (p[0] - x) ** 2 + (p[1] - y) ** 2 <= t2))))
  const share = (f: boolean[]) => f.filter(Boolean).length / Math.max(1, f.length)
  const prec = share(good)

  // Along the line but the wrong way round: mostly against its direction, or from its end back to its start (a
  // stroke that goes down and up the same stem, like u, runs along itself both ways).
  const d = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1])
  const open = d(m[0], m[m.length - 1]) > tol * 3
  if (share(back) >= 0.45 || (!isDot(m) && open && d(pts[0], m[m.length - 1]) <= tol * 1.5 && d(pts[pts.length - 1], m[0]) <= tol * 1.5 && len >= 0.6 * m.length * STEP)) {
    return fail('reversed', pts.map(() => false))
  }

  const mk = matches[k]
  const onK = mk ? share(mk.j.map((q) => q >= 0)) : 0
  // Another stroke than the one on turn (the pupil skipped a number).
  if (!isDot(m) || len > 0.45) {
    for (let q = k + 1; q < w.strokes.length; q++) {
      const mq = matches[q]
      const onQ = mq ? share(mq.j.map((x) => x >= 0)) : 0
      if (!done(covered[q]) && onQ >= 0.6 && onQ > onK + 0.25) return fail('order', pts.map(() => false), q)
    }
  }
  if (isDot(m) || prec < 0.72 || onK < 0.3) return fail('off', near)

  // Where it started: at the green dot (or where the previous piece of this stroke ended), not halfway along.
  const first = mk!.j.findIndex((q) => q >= 0)
  const from = frontier(covered[k])
  const slack = Math.round(0.25 / STEP)
  if (first < 0 || first > Math.round(0.2 / STEP) || mk!.j[first] > from + slack) {
    const marks = near.map((g, i) => g && i > slack)
    return { ...fail('start', marks), at: pts[0] }
  }

  // It counts: cover the stroke on turn and the strokes the ink went on to without lifting (print letters).
  // A start a little after the dot (or after where the last piece ended) still counts from there.
  for (let r = from; r < mk!.j[first]; r++) covered[k][r] = true
  cover(m, pts, mk!.j, tol, covered[k])
  if (done(covered[k])) {
    for (let q = k + 1; q < w.strokes.length; q++) {
      const mq = matches[q]
      if (mq && share(mq.j.map((x) => x >= 0)) >= 0.15) cover(w.strokes[q], pts, mq.j, tol, covered[q])
    }
  }
  const nk = nextOf(covered, k)
  return { ok: true, marks: of.map((i) => near[i]), stroke: k, finished: nk > k, progress: { k: nk, covered } }
}

/** All strokes of the model written. */
export const allWritten = (w: Written, p: Progress) => p.k >= w.strokes.length

/**
 * After „Napiš sám“: which points of the ink lie on the model where the verdict fitted it (green) and which do
 * not (red). `fit` maps the ink onto the model (Verdict.fit).
 */
export function marksOnModel(w: Written, raw: Pt[], fit: { left: number; k: number; dx: number; dy: number }, tol: number): boolean[] {
  const mapped = raw.map(([x, y]): Pt => [fit.left + (x - fit.left) * fit.k + fit.dx, 2 + (y - 2) * fit.k + fit.dy])
  const t2 = tol * tol
  return mapped.map(([x, y]) => w.strokes.some((s) => s.some((p) => (p[0] - x) ** 2 + (p[1] - y) ** 2 <= t2)))
}
