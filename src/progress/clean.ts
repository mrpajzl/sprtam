import { ALL_GRADES } from '../content/curriculum'
import type { YearId } from '../content/types'
import type { Plan } from './plan'
import type { QuestionProgress } from './questions'
import type { Progress, TopicProgress } from './store'

// Progress that comes from outside this browser – a link from the old domain (#/presun/…, public/move.js) or the
// other device of a direct link (Sync.tsx) – is only data: whoever made the link chose it. Before it is merged into
// the stored progress it is rebuilt from what has the right shape; anything else is dropped. A crafted link can then
// neither break the app for good (a value the screens cannot read, stored in localStorage) nor fill the storage.

const LIMIT = { key: 200, topics: 20_000, words: 50_000, questions: 4_000, pins: 5_000, days: 120, plans: 100, planTopics: 200, planName: 120 }
/** Days since 1970 (today is about 20 500); generous on both sides. */
const DAY_MAX = 100_000

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max
const key = (k: string) => k.length > 0 && k.length <= LIMIT.key

/** The entries of a record with a usable key and a value `f` accepts, at most `max` of them. */
function record<T>(v: unknown, max: number, f: (x: unknown) => T | undefined): Record<string, T> {
  const out: Record<string, T> = {}
  if (!isObj(v)) return out
  let n = 0
  for (const [k, x] of Object.entries(v)) {
    if (n >= max) break
    if (!key(k)) continue
    const y = f(x)
    if (y === undefined) continue
    // Defined as an own property: a key "__proto__" stays a plain key.
    Object.defineProperty(out, k, { value: y, enumerable: true, writable: true, configurable: true })
    n++
  }
  return out
}

function topic(v: unknown): TopicProgress | undefined {
  if (!isObj(v) || !int(v.s, 0, 100) || !int(v.n, 0, 1_000_000) || !int(v.d, 0, DAY_MAX)) return undefined
  return { s: v.s, n: v.n, d: v.d, ...(v.e === 0 || v.e === 1 ? { e: v.e } : {}), ...(int(v.l, 0, 100) ? { l: v.l } : {}) }
}

function question(v: unknown): QuestionProgress | undefined {
  if (!isObj(v) || !int(v.b, 0, 5) || !int(v.d, 0, DAY_MAX) || !int(v.w, 0, 1_000_000)) return undefined
  return { b: v.b, d: v.d, w: v.w }
}

function plan(v: unknown): Plan | undefined {
  if (!isObj(v) || typeof v.n !== 'string' || !int(v.d, 0, DAY_MAX) || !Array.isArray(v.t) || !Number.isFinite(v.u)) return undefined
  const t = [...new Set(v.t.filter((x): x is string => typeof x === 'string' && key(x)))].slice(0, LIMIT.planTopics)
  return { n: v.n.slice(0, LIMIT.planName), d: v.d, t, u: v.u as number, ...(v.x === 1 ? { x: 1 as const } : {}) }
}

/** Clean progress from outside, or null when it is not progress at all. */
export function cleanProgress(v: unknown): Progress | null {
  if (!isObj(v) || v.v !== 1) return null
  const g = typeof v.g === 'string' && (ALL_GRADES as string[]).includes(v.g) ? (v.g as YearId) : undefined
  const days = Array.isArray(v.a) ? [...new Set(v.a.filter((d) => int(d, 0, DAY_MAX)))].sort((a, b) => a - b).slice(-LIMIT.days) : undefined
  const x = Array.isArray(v.x) && v.x.length === 2 && int(v.x[0], 0, DAY_MAX) && int(v.x[1], 0, 1_000_000) ? [v.x[0], v.x[1]] as [number, number] : undefined
  const plans = isObj(v.k) ? record(Object.fromEntries(Object.entries(v.k).filter(([id]) => /^[a-z0-9]{1,12}$/.test(id))), LIMIT.plans, plan) : undefined
  return {
    v: 1,
    ...(g ? { g } : {}),
    t: record(v.t, LIMIT.topics, topic),
    w: record(v.w, LIMIT.words, (b) => (int(b, 0, 5) ? b : undefined)),
    ...(isObj(v.f) ? { f: record(v.f, LIMIT.pins, (d) => (int(d, -DAY_MAX, DAY_MAX) ? d : undefined)) } : {}),
    ...(days ? { a: days } : {}),
    ...(isObj(v.q) ? { q: record(v.q, LIMIT.questions, question) } : {}),
    ...(int(v.o, 0, 1000) ? { o: v.o } : {}),
    ...(x ? { x } : {}),
    ...(plans ? { k: plans } : {}),
  }
}
