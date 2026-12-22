import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { subjectMeta } from '../content/curriculum'
import { shown, type Pt, type Script, type Written } from '../psani/font'
import {
  bestKey, cleanName, evaluate, lessonById, lessonFor, lessonScore, LESSONS, model, NAME_KEY, NAME_MAX, nameLesson,
  PSANI_INTRO, PSANI_PATH, saveBest, STAGES, TOLERANCE, unwritable, useBest, verdictText, type Item, type Lesson, type NameSetting, type Stage, type Verdict,
} from '../psani'
import { guess, loadNet, type Guess, type Net } from '../psani/recognize'
import { sound, setSound, soundOn } from '../psani/sound'
import { allWritten, judgeStroke, marksOnModel, startProgress, type Mistake, type Progress } from '../psani/strokes'
import { activeProfile } from '../profiles'
import { stars, useProgress } from '../progress/store'
import { back, go, Link } from '../router'
import { titles, useTitle } from '../seo'
import { Bar, BigStars, Stars } from '../ui/Bar'
import { keyStyle } from '../ui/glyphs'
import { IArrow, IClose, IPlay } from '../ui/icons'
import { Mascot } from '../ui/Mascot'

// Psaní (src/psani): /psani (lessons and Moje jméno), /psani/<lesson> (its letters), /psani/<lesson>/<n> (writing
// the n-th item, the whole screen), /psani/jmeno (the child's name) and /psani/jmeno/<n>.
//
// The pad: lines like the písanka, the model (a band to trace, dots, or nothing with the model above), and the ink.
// A finger, a pen or the mouse writes; for a few seconds after a pen (Apple Pencil) touched the pad, fingers are
// ignored so a palm resting on the screen does not write (and a palm that landed just before the pen is dropped). Ink is kept in units of the font, so it survives turning the tablet.

const STYLE = keyStyle(subjectMeta('cestina').c)
const NAME_LESSON = 'jmeno'

// --- Moje jméno: the name, kept in this device ----------------------------------------------------------------

function loadName(): NameSetting | null {
  try { const v = JSON.parse(localStorage.getItem(NAME_KEY) ?? 'null'); return v && typeof v.n === 'string' && (v.s === 'psaci' || v.s === 'tiskaci') ? { n: cleanName(v.n), s: v.s } : null } catch { return null }
}
function saveName(v: NameSetting | null) {
  try { if (v?.n) localStorage.setItem(NAME_KEY, JSON.stringify(v)); else localStorage.removeItem(NAME_KEY) } catch { /* private mode: only for now */ }
}

function forgetName() {
  try {
    const all = JSON.parse(localStorage.getItem('sprtam:psani') ?? '{}') as Record<string, number>
    for (const k of Object.keys(all)) if (k.startsWith(`${NAME_LESSON}/`)) delete all[k]
    localStorage.setItem('sprtam:psani', JSON.stringify(all))
    dispatchEvent(new Event('sprtam:psani'))
  } catch { /* private mode */ }
}

/** The items of a lesson, or of the name (null when no name is set). */
function itemsOf(id: string): { title: string; items: Item[] } | null {
  if (id === NAME_LESSON) {
    const n = loadName()
    return n?.n ? { title: 'Moje jméno', items: nameLesson(n.n, n.s) } : null
  }
  const l = lessonById(id)
  return l ? { title: l.title, items: l.items } : null
}

// --- A written text as SVG (the lesson keys, the model above the pad) -----------------------------------------

function WrittenSvg({ w, script, lines = true, class: cls }: { w: Written; script: Script; lines?: boolean; class?: string }) {
  const top = Math.min(w.top, script === 'tiskaci' ? -0.55 : 0) - 0.15, bottom = Math.max(w.bottom, script === 'tiskaci' ? 2 : 3) + 0.15
  const x0 = w.x0 - 0.3, x1 = w.x1 + 0.3
  const ys = script === 'tiskaci' ? [0, 2] : [0, 1, 2, 3]
  return (
    <svg class={`ps-svg ${cls ?? ''}`} viewBox={`${x0} ${top} ${x1 - x0} ${bottom - top}`} aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      {lines && ys.map((y) => <line key={y} x1={x0} x2={x1} y1={y} y2={y} class={y === 2 ? 'base' : 'aux'} />)}
      {w.strokes.map((s, i) => <polyline key={i} points={s.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ')} />)}
    </svg>
  )
}

// --- /psani ---------------------------------------------------------------------------------------------------

export function PsaniScreen() {
  useTitle(titles.psani())
  const best = useBest()
  const p = useProgress()
  const mine = p.g ? lessonFor(p.g, best) : undefined
  const name = loadName()
  const parts: [Lesson['part'], string][] = [['predskolaci', 'Pro předškoláky'], ['prvni', '1. třída'], ['druha', '2. třída']]
  const nameScore = name ? scoreOf(NAME_LESSON, nameLesson(name.n, name.s), best) : undefined
  return (
    <div class="page" style={STYLE}>
      <Bar title="✏️ Psaní" />
      <div class="blocks approach-about"><p>{PSANI_INTRO}</p></div>
      <div class="ps-hero" aria-hidden="true"><WrittenSvg w={model({ id: 'x', text: 'Píšu', script: 'psaci', stages: [], label: '' })} script="psaci" /></div>
      {parts.map(([part, label]) => (
        <section key={part} class="sec">
          <h2 class="label">{label}</h2>
          <div class="list">
            {part === 'predskolaci' && (
              <Link class="row map-mode" href={`${PSANI_PATH}/${NAME_LESSON}`}>
                <span class="txt"><b>Moje jméno{!p.g && <span class="tag ps-mine">začni tady</span>}</b><small>{name ? `${shown(name.n, name.s)} · ${name.s === 'psaci' ? 'psacím písmem' : 'tiskacím písmem'}` : 'napiš své jméno – tiskacím, nebo psacím písmem'}</small></span>
                {nameScore !== undefined ? <Stars n={stars(nameScore)} /> : <IArrow />}
              </Link>
            )}
            {LESSONS.filter((l) => l.part === part).map((l) => {
              const s = lessonScore(l, best)
              return (
                <Link key={l.id} class="row map-mode" href={`${PSANI_PATH}/${l.id}`}>
                  <span class="txt"><b>{l.title}{l === mine && <span class="tag ps-mine">pro tebe</span>}</b><small>{l.who} · {l.hint}</small></span>
                  {s !== undefined ? <Stars n={stars(s)} /> : <IArrow />}
                </Link>
              )
            })}
          </div>
        </section>
      ))}
      <p class="muted ps-note">Nejlíp se píše na tabletu perem (Apple Pencil) nebo prstem. Když píšeš perem, hra si dlaně na displeji nevšímá.</p>
    </div>
  )
}

/** The mean of the items' results of a lesson (or the name), undefined until one is written. */
function scoreOf(lesson: string, items: Item[], best: Record<string, number>) {
  const done = items.map((it) => best[bestKey(lesson, it.id)]).filter((x) => x !== undefined)
  return done.length ? Math.round(done.reduce((a, x) => a + x, 0) / items.length) : undefined
}

/** The item to go on with: the first one not written well yet. */
const nextItem = (lesson: string, items: Item[], best: Record<string, number>) => Math.max(0, items.findIndex((it) => (best[bestKey(lesson, it.id)] ?? 0) < 90))

// --- /psani/<lesson> and /psani/jmeno -------------------------------------------------------------------------

export function PsaniLesson({ id }: { id: string }) {
  const l = lessonById(id)
  useTitle(l ? titles.psaniLesson(l.title) : titles.psani())
  if (id === NAME_LESSON) return <NameScreen />
  if (!l) return <div class="page" style={STYLE}><Bar title="Psaní" /><div class="empty">Tahle lekce tu není.<Link class="btn" href={PSANI_PATH}>Psaní</Link></div></div>
  return (
    <div class="page" style={STYLE}>
      <Bar title={l.title} crumbs={[{ href: PSANI_PATH, label: 'Psaní' }]} />
      <p class="muted lead">{l.who} · {l.items.length} {l.items.length < 5 ? 'úkoly' : 'úkolů'}. {l.id === 'cviky' ? 'Uvolni ruku: obtáhni a pak napiš podle teček.' : 'Každé písmeno obtáhneš, napíšeš podle teček a nakonec sám.'}</p>
      <Items lesson={l.id} items={l.items} />
    </div>
  )
}

function Items({ lesson, items }: { lesson: string; items: Item[] }) {
  const best = useBest()
  const n = nextItem(lesson, items, best)
  const started = items.some((it) => best[bestKey(lesson, it.id)] !== undefined)
  return (
    <>
      <Link class="btn block ps-go" href={`${PSANI_PATH}/${lesson}/${n + 1}`} rel="nofollow">{started ? `Pokračovat: ${items[n].label}` : 'Začít psát'}</Link>
      <div class="ps-items">
        {items.map((it, i) => {
          const b = best[bestKey(lesson, it.id)]
          return (
            <Link key={it.id} class={`ps-item ${(it.text?.length ?? 2) > 2 || it.prvek ? 'wide' : ''}`} href={`${PSANI_PATH}/${lesson}/${i + 1}`} rel="nofollow" aria-label={`${it.label}${b !== undefined ? `, ${stars(b)} ze 3 hvězd` : ''}`}>
              <WrittenSvg w={model(it)} script={it.script} lines={false} />
              {b !== undefined ? <Stars n={stars(b)} /> : <span class="ps-new">nové</span>}
            </Link>
          )
        })}
      </div>
    </>
  )
}

function NameScreen() {
  const saved = loadName()
  const [text, setText] = useState(saved?.n ?? activeProfile()?.n?.split(' ')[0] ?? '')
  const [script, setScript] = useState<Script>(saved?.s ?? 'tiskaci')
  const name = cleanName(text)
  const bad = unwritable(name, script)
  const ready = name.length > 0 && !bad.length
  // Saved as it is typed, so the items below and the game agree.
  useEffect(() => {
    // Another name: the results of the former one's letters go (they were someone else's).
    if (saved && saved.n !== name) forgetName()
    saveName(ready ? { n: name, s: script } : null)
  }, [name, script, ready])
  const items = ready ? nameLesson(name, script) : []
  return (
    <div class="page" style={STYLE}>
      <Bar title="Moje jméno" crumbs={[{ href: PSANI_PATH, label: 'Psaní' }]} />
      <p class="muted lead">Napiš (nebo ať ti rodič napíše) své jméno. Pak ho budeš psát po písmenech a nakonec celé.</p>
      <label class="ps-name">
        <span class="label">Jméno</span>
        <input class="ps-input" value={text} maxLength={NAME_MAX} autocomplete="off" autocapitalize="words" spellcheck={false} placeholder="např. Ema" onInput={(e) => setText((e.target as HTMLInputElement).value)} />
      </label>
      <div class="seg" role="radiogroup" aria-label="Písmo">
        <button role="radio" aria-checked={script === 'tiskaci'} class={script === 'tiskaci' ? 'on' : ''} onClick={() => setScript('tiskaci')}>TISKACÍ</button>
        <button role="radio" aria-checked={script === 'psaci'} class={script === 'psaci' ? 'on' : ''} onClick={() => setScript('psaci')}>psací</button>
      </div>
      <p class="muted ps-note">{script === 'tiskaci' ? 'Velká tiskací písmena se většina předškoláků učí jako první.' : 'Psací písmo jako ve škole: písmena se spojují.'} Jméno zůstává jen v tomhle zařízení.</p>
      {bad.length > 0 && <p class="ps-warn">Tohle písmeno zatím neumíme napsat: {bad.join(' ')}</p>}
      {ready && <div class="ps-preview"><WrittenSvg w={model(items[items.length - 1])} script={script} /></div>}
      {ready && <Items lesson={NAME_LESSON} items={items} />}
    </div>
  )
}

// --- /psani/<lesson>/<n>: writing ----------------------------------------------------------------------------

export function PsaniGame({ lesson, n }: { lesson: string; n: string }) {
  const data = itemsOf(lesson)
  const i = /^[1-9]\d*$/.test(n) ? Number(n) - 1 : -1
  useTitle(titles.psani())
  useEffect(() => { if (lesson === NAME_LESSON && !data) go(`${PSANI_PATH}/${NAME_LESSON}`, true) }, [])
  if (!data || !Number.isInteger(i) || i < 0 || i >= data.items.length) {
    return <div class="page" style={STYLE}><Bar title="Psaní" /><div class="empty">Tohle tu není.<Link class="btn" href={PSANI_PATH}>Psaní</Link></div></div>
  }
  return <Writer key={`${lesson}/${i}`} lesson={lesson} title={data.title} items={data.items} i={i} />
}

/** When a pen (Apple Pencil) last touched the pad: for a while after that, touches are a resting palm. */
let lastPen = -Infinity
const PALM_MS = 8000

/** A stroke of the pupil: points in units and pen widths; once judged, which points lie on the model (green) and
 *  whether it does not count (it goes away after a moment). */
interface Ink { pts: Pt[]; w: number[]; marks?: boolean[]; bad?: boolean }

/** What the pad shows for a moment after a stroke: stars where it ended, or a red ring where it went wrong. */
interface Fx { id: number; at: Pt; kind: 'ok' | 'bad' | 'done' }

const PRAISE = ['Super!', 'Paráda!', 'Krásně!', 'Přesně tak!', 'Výborně!', 'Jen tak dál!']
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)]
/** How long a stroke that does not count stays on the pad (red where it went wrong). */
const BAD_MS = 1500

/** Where writing goes on: the start of the stroke on turn, or the end of the piece of it already written. */
function goOn(w: Written, p: Progress): Pt | null {
  const s = w.strokes[p.k], c = p.covered[p.k]
  if (!s) return null
  const i = c.indexOf(false)
  return i <= 0 ? s[0] : s[i - 1]
}

function mistakeText(m: Mistake, k: number, many: boolean): string {
  const n = many ? ` číslo ${k + 1}` : ''
  if (m === 'start') return many ? `Začni u zeleného puntíku ${k + 1}.` : 'Začni u zeleného puntíku.'
  if (m === 'reversed') return 'Jedeš obráceně. Sleduj šipku.'
  if (m === 'order') return `Nejdřív tah${n}, pak ten další.`
  return `Tady ti to ujelo. Zkus tah${n} ještě jednou.`
}

function Writer({ lesson, title, items, i }: { lesson: string; title: string; items: Item[]; i: number }) {
  const it = items[i]
  const w = useMemo(() => model(it), [it])
  const [stage, setStage] = useState(0)
  const st: Stage = it.stages[stage]
  /** With the model on the pad (trace, dots), every stroke is judged as the pen lifts. */
  const live = st !== 'sam'
  const [ink, setInk] = useState<Ink[]>([])
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  /** The best result of each stage. */
  const [results, setResults] = useState<number[]>([])
  const [demo, setDemo] = useState(0) // a counter: each „Ukaž mi“ restarts the animation
  const [finished, setFinished] = useState(false)
  const [progress, setProgress] = useState<Progress>(() => startProgress(w))
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null)
  const [fx, setFx] = useState<Fx | null>(null)
  const [streak, setStreak] = useState(0)
  const [seen, setSeen] = useState<Guess | null>(null)
  const [sounds, setSounds] = useState(soundOn)
  const auto = useRef(0)
  const drop = useRef(0)
  const prog = useRef(progress)
  prog.current = progress
  const row = useRef(0)
  /** The network that recognises a single letter (loaded in the background; without it the shape alone counts). */
  const net = useRef<Net | null>(null)
  const single = !!it.text && [...it.text].length === 1
  useEffect(() => { if (single) void loadNet(it.script).then((n) => { net.current = n }) }, [it])
  useEffect(() => () => { clearTimeout(auto.current); clearTimeout(drop.current) }, [])

  const counted = (all: Ink[]) => all.filter((s) => !s.bad)
  const judge = (all: Ink[]) => {
    clearTimeout(auto.current)
    clearTimeout(drop.current)
    const mine = counted(all)
    let v = evaluate(w, mine.map((s) => s.pts), st)
    let g: Guess | null = null
    if (single && net.current && mine.length) {
      // The network sees the ink where the verdict fitted it onto the lines.
      const f = v.fit
      const onModel = mine.map((s) => s.pts.map(([x, y]): Pt => (f ? [f.left + (x - f.left) * f.k + f.dx, 2 + (y - 2) * f.k + f.dy] : [x, y])))
      g = guess(net.current, onModel, it.script, it.text!)
      // Another letter than the one wanted is never two stars, however much of it lies on the model.
      if (g.says === 'other-letter' && st !== 'obtahni') v = { ...v, pct: Math.min(v.pct, 35) }
    }
    const wrongLetter = g?.says === 'other-letter' && st !== 'obtahni'
    setInk(st === 'sam' && v.fit ? mine.map((s) => ({ ...s, marks: wrongLetter ? s.pts.map(() => false) : marksOnModel(w, s.pts, v.fit!, TOLERANCE.sam) })) : mine)
    setSeen(g)
    setVerdict(v)
    setNote(null)
    setResults((r) => { const c = [...r]; c[stage] = Math.max(c[stage] ?? 0, v.pct); return c })
    if (v.pct >= 70) sound.done()
  }
  const check = () => judge(ink)

  const onStroke = (all: Ink[]) => {
    if (judged.current) return // a stroke that ended after „Hotovo“
    clearTimeout(auto.current)
    if (!live) { setInk(all); return }
    const s = all[all.length - 1]
    const before = prog.current
    const j = judgeStroke(w, before, s.pts, st)
    // A tap where no dot is meant: nothing happens.
    if (s.pts.length <= 2 && !j.ok) { setInk(all.slice(0, -1)); return }
    const next = [...all.slice(0, -1), { ...s, marks: j.marks, bad: !j.ok }]
    setInk(next)
    const many = w.strokes.length > 1
    const id = performance.now()
    if (j.ok) {
      setProgress(j.progress)
      prog.current = j.progress
      const n = ++row.current
      setStreak(n)
      const end = s.pts[s.pts.length - 1]
      const wobbly = j.marks.filter((x) => !x).length >= Math.max(3, j.marks.length * 0.04)
      const praise = wobbly ? 'Dobře! Jen kousek ti ujel.' : pick(PRAISE)
      if (allWritten(w, j.progress)) {
        setFx({ id, at: end, kind: 'done' })
        setNote({ text: praise, ok: true })
        auto.current = window.setTimeout(() => judge(next), 600)
      } else {
        setFx({ id, at: end, kind: 'ok' })
        sound.ok(n)
        setNote({ text: !j.finished ? 'Dobře, pokračuj!' : many ? `${praise} Teď tah číslo ${j.progress.k + 1}.` : praise, ok: true })
      }
    } else {
      row.current = 0
      setStreak(0)
      sound.bad()
      setFx({ id, at: j.at ?? s.pts[0], kind: 'bad' })
      setNote({ text: mistakeText(j.mistake!, before.k, many), ok: false })
      clearTimeout(drop.current)
      drop.current = window.setTimeout(() => setInk((cur) => cur.filter((x) => !x.bad)), BAD_MS)
    }
  }
  // A new stroke: the one that did not count goes at once.
  const onStart = () => { sound.warm(); clearTimeout(auto.current); clearTimeout(drop.current); setInk((cur) => (cur.some((x) => x.bad) ? cur.filter((x) => !x.bad) : cur)) }

  const judged = useRef(false)
  judged.current = !!verdict
  const [cleared, setCleared] = useState(0)
  const again = () => {
    clearTimeout(auto.current); clearTimeout(drop.current)
    setInk([]); setVerdict(null); setSeen(null); setNote(null); setFx(null)
    setProgress(startProgress(w)); prog.current = startProgress(w)
  }
  const erase = () => { again(); setCleared((c) => c + 1) }
  const next = () => {
    if (stage + 1 < it.stages.length) { setStage(stage + 1); again(); return }
    const r = it.stages.map((_, k) => results[k] ?? 0)
    saveBest(bestKey(lesson, it.id), Math.round(r.reduce((a, x) => a + x, 0) / r.length))
    if (i + 1 < items.length) go(`${PSANI_PATH}/${lesson}/${i + 2}`, true)
    else setFinished(true)
  }
  const say = () => {
    try {
      const u = new SpeechSynthesisUtterance(`${STAGES[st].title} ${it.label}.`)
      u.lang = 'cs-CZ'
      speechSynthesis.cancel()
      speechSynthesis.speak(u)
    } catch { /* no speech */ }
  }
  const toggleSound = () => { setSound(!sounds); setSounds(!sounds); if (!sounds) sound.ok() }

  if (finished) return <div class="page" style={STYLE}><LessonDone lesson={lesson} title={title} items={items} /></div>
  const s = STAGES[st]
  const many = w.strokes.length > 1
  return (
    <div class="page game ps-game" style={STYLE}>
      <div class="qtop">
        <button class="icon-btn" onClick={() => back(`${PSANI_PATH}/${lesson}`)} aria-label="Ukončit"><IClose /></button>
        <div class="steps-meter" role="img" aria-label={`Úkol ${i + 1} z ${items.length}`}>
          {items.map((_, k) => <i key={k} class={k < i ? 'done' : k === i ? 'now' : ''} />)}
        </div>
        <button class="icon-btn" onClick={toggleSound} aria-label="Zvuky" aria-pressed={sounds} title={sounds ? 'Zvuky zapnuté' : 'Zvuky vypnuté'}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" />{!sounds && <path d="M3 3l18 18" />}</svg>
        </button>
        {typeof speechSynthesis !== 'undefined' && <button class="icon-btn" onClick={say} aria-label="Přečíst úkol" title="Přečíst úkol"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11" /></svg></button>}
      </div>
      <div class="map-ask ps-ask" aria-live="polite">
        <small>{it.label} · {stage + 1}/{it.stages.length} {s.title.toLowerCase()}{live && many && !verdict ? ` · tah ${Math.min(progress.k + 1, w.strokes.length)} z ${w.strokes.length}` : ''}</small>
        <b key={`${note?.text}${fx?.id ?? ''}`} class={note ? (note.ok ? 'ps-note-ok' : 'ps-note-bad') : ''}>{verdict ? verdictText(verdict.pct) : note?.text ?? s.hint}</b>
      </div>
      <div class="ps-stages" aria-hidden="true">
        {it.stages.map((x, k) => <span key={x} class={k < stage ? 'done' : k === stage ? 'now' : ''}>{STAGES[x].title}</span>)}
        {streak >= 3 && <em key={streak} class="ps-streak">{streak}× v řadě</em>}
      </div>
      {st === 'sam' && <div class="ps-model"><small>Vzor</small><WrittenSvg w={w} script={it.script} /></div>}
      <Pad w={w} script={it.script} stage={st} ink={ink} onStart={onStart} onStroke={onStroke} locked={!!verdict || (live && allWritten(w, progress))} demo={demo} cleared={cleared}
        shownModel={verdict && st === 'sam' ? verdict.fit ?? null : null} turn={live && !verdict ? progress.k : null} from={live ? goOn(w, progress) : null} fx={fx} />
      {verdict ? (
        <div class="ps-verdict">
          <BigStars n={stars(verdict.pct)} />
          {seen?.says === 'other-letter' && st !== 'obtahni' ? <p class="ps-seen bad">Vypadá to spíš jako {shown(seen.ch, it.script)}. Podívej se na vzor.</p>
            : seen?.says === 'match' && verdict.pct >= 40 ? <p class="ps-seen">Počítač poznal písmeno {shown(it.text!, it.script)} ✓</p>
            : verdict.reversed && verdict.pct >= 40 ? <p class="ps-tip">Příště začni u zeleného puntíku a jeď po šipce.</p> : null}
          <div class="ps-actions">
            <button class={`btn ${verdict.pct >= 40 ? 'ghost' : ''}`} onClick={again}>Znovu</button>
            <button class={`btn ${verdict.pct >= 40 ? '' : 'ghost'}`} onClick={next}>{stage + 1 < it.stages.length ? 'Dál' : i + 1 < items.length ? 'Další úkol' : 'Hotovo'}</button>
          </div>
        </div>
      ) : (
        <div class="ps-actions">
          <button class="btn ghost ps-demo" onClick={() => { clearTimeout(auto.current); setDemo((d) => d + 1) }}><IPlay /> Ukaž mi</button>
          <button class="btn ghost" onClick={erase} disabled={!ink.length}>Smazat</button>
          <button class="btn" onClick={check} disabled={!counted(ink).length}>Hotovo</button>
        </div>
      )}
    </div>
  )
}

function LessonDone({ lesson, title, items }: { lesson: string; title: string; items: Item[] }) {
  const best = useBest()
  // The written items only: a pupil who opened the last one directly has not failed the others.
  const written = items.map((it) => best[bestKey(lesson, it.id)]).filter((x): x is number => x !== undefined)
  const pct = written.length ? Math.round(written.reduce((a, x) => a + x, 0) / written.length) : 0
  const k = LESSONS.findIndex((l) => l.id === lesson)
  const nextLesson = k >= 0 ? LESSONS[k + 1] : LESSONS.find((l) => l.id === 'cviky')
  return (
    <div class="result">
      <Mascot mood={pct >= 90 ? 'happy' : pct >= 60 ? 'wow' : 'sad'} size={96} />
      <BigStars n={stars(pct)} />
      <h2>{pct >= 90 ? 'Výborně!' : pct >= 60 ? 'Dobře!' : 'Ještě to procvič'}</h2>
      <div class="pct">{title} · {written.length < items.length ? `napsáno ${written.length} z ${items.length} · ` : ''}{pct} %</div>
      <div class="actions">
        {nextLesson && <Link class="btn block" href={`${PSANI_PATH}/${nextLesson.id}`}>Další: {nextLesson.title}</Link>}
        <Link class={`btn block ${nextLesson ? 'ghost' : ''}`} href={`${PSANI_PATH}/${lesson}/1`} rel="nofollow">Psát znovu</Link>
        <button class="btn ghost block" onClick={() => go(`${PSANI_PATH}/${lesson}`, true)}>Hotovo</button>
      </div>
    </div>
  )
}

// --- The pad ---------------------------------------------------------------------------------------------------

interface Frame { u: number; ox: number; oy: number; wpx: number; hpx: number }

/** The lines a script is written on (y in units) and the vertical room the pad shows. */
const linesOf = (script: Script) => (script === 'tiskaci' ? { ys: [0, 1, 2], base: 2, top: -0.65, bottom: 2.45 } : { ys: [0, 1, 2, 3], base: 2, top: -0.35, bottom: 3.3 })

function Pad({ w, script, stage, ink, onStart, onStroke, locked, demo, cleared, shownModel, turn, from, fx }: {
  w: Written; script: Script; stage: Stage; ink: Ink[]; onStart: () => void; onStroke: (all: Ink[]) => void; locked: boolean; demo: number
  /** Counts „Smazat“ presses. */
  cleared: number
  /** After the verdict: the model drawn over the ink, where the ink was fitted onto it (Verdict.fit). */
  shownModel: Verdict['fit'] | null
  /** The model stroke to write now (strokes judged one by one), or null. */
  turn: number | null
  /** Where to write on: the start of the stroke on turn, or where its first piece ended. */
  from: Pt | null
  /** The effect after the last stroke. */
  fx: Fx | null
}) {
  const box = useRef<HTMLDivElement>(null)
  const bg = useRef<HTMLCanvasElement>(null)
  const fg = useRef<HTMLCanvasElement>(null)
  const frame = useRef<Frame | null>(null)
  const live = useRef<Ink[]>(ink)
  const drawing = useRef<number | null>(null)
  const drawingTouch = useRef(false)
  const anim = useRef(0)
  const [size, setSize] = useState<Frame | null>(null)
  const L = linesOf(script)
  const top = Math.min(L.top, w.top - 0.25), bottom = Math.max(L.bottom, w.bottom + 0.25)
  const x0 = w.x0 - 0.7, x1 = w.x1 + 0.7

  // Size: as big as the box allows, never more than 140 px a unit (a single letter would fill a tablet).
  useEffect(() => {
    const el = box.current!
    const fit = () => {
      const r = el.getBoundingClientRect()
      const u = Math.max(8, Math.min(140, r.width / (x1 - x0), r.height / (bottom - top)))
      const f = { u, wpx: Math.floor((x1 - x0) * u), hpx: Math.floor((bottom - top) * u), ox: x0, oy: top }
      frame.current = f
      setSize(f)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [x0, x1, top, bottom])

  const px = (f: Frame, [x, y]: Pt): [number, number] => [(x - f.ox) * f.u, (y - f.oy) * f.u]
  const colors = () => {
    const cs = getComputedStyle(box.current!)
    const v = (n: string) => cs.getPropertyValue(n).trim()
    return { ink: v('--ink'), ink3: v('--ink-3'), line: v('--line'), accent: v('--accent'), soft: v('--accent-soft'), ok: v('--ok'), bad: v('--bad') }
  }
  const prep = (c: HTMLCanvasElement, f: Frame) => {
    const dpr = Math.min(3, devicePixelRatio || 1)
    const bw = Math.round(f.wpx * dpr), bh = Math.round(f.hpx * dpr)
    if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh }
    const g = c.getContext('2d')!
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, f.wpx, f.hpx)
    g.lineCap = 'round'
    g.lineJoin = 'round'
    return g
  }
  const path = (g: CanvasRenderingContext2D, f: Frame, s: Pt[], map: (p: Pt) => Pt = (p) => p) => {
    g.beginPath()
    s.forEach((p, k) => { const [x, y] = px(f, map(p)); if (k) g.lineTo(x, y); else g.moveTo(x, y) })
    if (s.length === 1) { const [x, y] = px(f, s[0]); g.lineTo(x + 0.1, y) }
  }

  /** Lines and the model of the stage. */
  const paintBg = (progress = -1) => {
    const f = frame.current, c = bg.current
    if (!f || !c) return
    const g = prep(c, f), col = colors()
    for (const y of L.ys) {
      const [, py] = px(f, [0, y])
      g.strokeStyle = y === L.base ? col.ink3 : col.line
      g.lineWidth = y === L.base ? 1.6 : 1.2
      g.setLineDash(y === L.base || (script === 'psaci' && y === 0) ? [] : [6, 6])
      g.beginPath(); g.moveTo(0, py); g.lineTo(f.wpx, py); g.stroke()
    }
    g.setLineDash([])
    if (stage === 'obtahni') {
      g.strokeStyle = col.soft
      g.lineWidth = Math.max(10, TOLERANCE.obtahni * 1.5 * f.u)
      for (const s of w.strokes) { path(g, f, s); g.stroke() }
      g.strokeStyle = col.ink3
      g.lineWidth = 1.5
      g.setLineDash([2, 5])
      for (const s of w.strokes) { path(g, f, s); g.stroke() }
      g.setLineDash([])
    } else if (stage === 'tecky') {
      g.fillStyle = col.ink3
      for (const s of w.strokes) s.forEach((p, k) => { if (k % 4 === 0 || k === s.length - 1) { const [x, y] = px(f, p); g.beginPath(); g.arc(x, y, Math.max(1.6, f.u * 0.03), 0, Math.PI * 2); g.fill() } })
    }
    if (stage !== 'sam') {
      // Where each stroke starts (green, numbered when there are more) and which way the one on turn goes. Strokes
      // already written lose their dot; the one on turn is bigger.
      const r = Math.max(7, Math.min(13, f.u * 0.12))
      const now = turn ?? 0
      w.strokes.forEach((s, k) => {
        if ((s.length < 2 && k > 0) || k < now) return
        const [x, y] = px(f, s[0])
        const rr = k === now ? r * 1.15 : r * 0.85
        g.globalAlpha = k === now ? 1 : 0.55
        g.fillStyle = col.ok
        g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill()
        if (w.strokes.length > 1) { g.fillStyle = '#fff'; g.font = `800 ${Math.round(rr * 1.2)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(k + 1), x, y + 0.5) }
        g.globalAlpha = 1
      })
      if (now < w.strokes.length) arrow(g, f, w.strokes[now], col.ok)
    }
    // „Ukaž mi“: the pen writes the model, stroke by stroke.
    if (progress >= 0) {
      let left = progress
      g.strokeStyle = col.accent
      g.lineWidth = Math.max(4, f.u * 0.1)
      for (const s of w.strokes) {
        if (left <= 0) break
        const part = s.slice(0, Math.max(1, Math.min(s.length, Math.ceil(left))))
        path(g, f, part); g.stroke()
        if (left < s.length) { const [x, y] = px(f, part[part.length - 1]); g.fillStyle = col.ink; g.beginPath(); g.arc(x, y, Math.max(5, f.u * 0.08), 0, Math.PI * 2); g.fill() }
        left -= s.length
      }
    }
  }
  /** An arrow a little way (half a unit) along the first stroke, pointing the way to write. */
  const arrow = (g: CanvasRenderingContext2D, f: Frame, s: Pt[], color: string) => {
    if (s.length < 8) return
    const k = Math.min(s.length - 4, 12)
    const [ax, ay] = px(f, s[k - 3]), [bx, by] = px(f, s[k + 3])
    const ang = Math.atan2(by - ay, bx - ax), h = Math.max(8, Math.min(15, f.u * 0.14))
    // Beside the line, so it does not cover what is to be traced.
    const nx = -Math.sin(ang) * h * 1.3, ny = Math.cos(ang) * h * 1.3
    const [cx, cy] = px(f, s[k])
    g.fillStyle = color
    g.beginPath()
    g.moveTo(cx + nx + Math.cos(ang) * h, cy + ny + Math.sin(ang) * h)
    g.lineTo(cx + nx + Math.cos(ang + 2.5) * h, cy + ny + Math.sin(ang + 2.5) * h)
    g.lineTo(cx + nx + Math.cos(ang - 2.5) * h, cy + ny + Math.sin(ang - 2.5) * h)
    g.closePath(); g.fill()
  }

  /** The ink (and after the verdict the model over it, thin). */
  const paintFg = () => {
    const f = frame.current, c = fg.current
    if (!f || !c) return
    const g = prep(c, f), col = colors()
    if (shownModel) {
      // Under the ink, thin: the model where the ink was fitted onto it (the fit maps the ink onto the model, the
      // model is drawn the other way, onto the ink).
      const { left, k, dx, dy } = shownModel
      const onInk = ([x, y]: Pt): Pt => [left + (x - dx - left) / k, 2 + (y - dy - 2) / k]
      g.strokeStyle = col.ink3
      g.globalAlpha = 0.6
      g.lineWidth = Math.max(2, f.u * 0.03)
      g.setLineDash([3, 5])
      for (const s of w.strokes) { path(g, f, s, onInk); g.stroke() }
      g.setLineDash([])
      g.globalAlpha = 1
    }
    // Judged ink: green where it lies on the model, red where it went wrong; a stroke that does not count fades.
    const tone = (s: Ink, k: number) => (!s.marks ? col.ink : s.marks[k] ? col.ok : col.bad)
    for (const s of live.current) {
      g.globalAlpha = s.bad ? 0.8 : 1
      for (let k = 1; k < s.pts.length; k++) {
        const [ax, ay] = px(f, s.pts[k - 1]), [bx, by] = px(f, s.pts[k])
        g.strokeStyle = tone(s, k)
        g.lineWidth = s.w[k] * f.u * (s.marks && !s.marks[k] ? 1.25 : 1)
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke()
      }
      if (s.pts.length === 1) { const [x, y] = px(f, s.pts[0]); g.fillStyle = tone(s, 0); g.beginPath(); g.arc(x, y, (s.w[0] * f.u) / 2, 0, Math.PI * 2); g.fill() }
    }
    g.globalAlpha = 1
  }

  // A demo still running would keep painting the previous stage.
  useEffect(() => () => cancelAnimationFrame(anim.current), [stage, w])
  useEffect(() => { paintBg() }, [size, stage, w, turn])
  useEffect(() => { if (drawing.current === null) { live.current = ink; paintFg() } }, [ink, size, shownModel])
  // „Smazat“ pressed while a stroke is still being written (a second finger): that stroke goes too.
  useEffect(() => { if (cleared) { drawing.current = null; live.current = []; paintFg() } }, [cleared])
  // Theme switch: repaint with the new colours.
  useEffect(() => {
    const mo = new MutationObserver(() => { paintBg(); paintFg() })
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [size, stage, w, shownModel, turn])

  useEffect(() => {
    if (!demo) return
    cancelAnimationFrame(anim.current)
    const total = w.strokes.reduce((t, s) => t + s.length, 0)
    // About 2.5 units a second (a letter in 2 s), never longer than 14 s.
    const dur = Math.min(14000, Math.max(1500, total * 0.04 * 400))
    const t0 = performance.now()
    const step = (t: number) => {
      const k = (t - t0) / dur
      paintBg(k >= 1 ? -1 : k * total)
      if (k < 1) anim.current = requestAnimationFrame(step)
    }
    anim.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(anim.current)
  }, [demo])

  const at = (e: PointerEvent): Pt => {
    const f = frame.current!, r = fg.current!.getBoundingClientRect()
    return [(e.clientX - r.left) / f.u + f.ox, (e.clientY - r.top) / f.u + f.oy]
  }
  /** Line width in units: a pen presses thicker or thinner, a finger and the mouse draw evenly. */
  const width = (e: PointerEvent) => (e.pointerType === 'pen' && e.pressure > 0 ? 0.06 + 0.07 * Math.min(1, e.pressure * 1.6) : 0.1)

  const down = (e: PointerEvent) => {
    if (locked || (e.pointerType === 'mouse' && e.button !== 0)) return
    if (e.pointerType === 'pen') {
      lastPen = performance.now()
      // A palm that touched down just before the pen: its stroke goes away.
      if (drawing.current !== null && drawingTouch.current) { live.current = live.current.slice(0, -1); drawing.current = null; paintFg() }
    } else if (e.pointerType === 'touch' && performance.now() - lastPen < PALM_MS) return
    if (drawing.current !== null) return
    onStart()
    // The stroke that did not count goes as soon as the next one starts.
    if (live.current.some((s) => s.bad)) { live.current = live.current.filter((s) => !s.bad); paintFg() }
    drawingTouch.current = e.pointerType === 'touch'
    e.preventDefault()
    try { fg.current!.setPointerCapture(e.pointerId) } catch { /* a pointer the browser no longer tracks */ }
    drawing.current = e.pointerId
    live.current = [...live.current, { pts: [at(e)], w: [width(e)] }]
    paintFg()
  }
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'pen') lastPen = performance.now()
    if (drawing.current !== e.pointerId) return
    const f = frame.current!, c = fg.current!.getContext('2d')!
    const s = live.current[live.current.length - 1]
    const evs = (e as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] }).getCoalescedEvents?.() ?? []
    c.strokeStyle = colors().ink
    for (const ev of evs.length ? evs : [e]) {
      const p = at(ev), q = s.pts[s.pts.length - 1]
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.012) continue
      s.pts.push(p); s.w.push(width(ev))
      // Only the new piece is drawn while writing (the whole ink is redrawn when the pen lifts).
      const [ax, ay] = px(f, q), [bx, by] = px(f, p)
      c.lineWidth = s.w[s.w.length - 1] * f.u
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke()
    }
  }
  const up = (e: PointerEvent) => {
    if (e.pointerType === 'pen') lastPen = performance.now()
    if (drawing.current !== e.pointerId) return
    drawing.current = null
    onStroke(live.current.map((s) => ({ ...s, pts: s.pts.slice(), w: s.w.slice() })))
  }

  return (
    <div class="ps-board" ref={box}>
      <div class="ps-pad" style={size ? { width: `${size.wpx}px`, height: `${size.hpx}px` } : undefined}>
        <canvas ref={bg} aria-hidden="true" />
        <canvas ref={fg} role="img" aria-label={ink.length ? 'Tvoje písmo' : 'Plocha na psaní: piš prstem, perem nebo myší'}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onContextMenu={(e) => e.preventDefault()} />
        {size && turn !== null && from && !locked && <span key={`start-${turn}-${from[0]}`} class="ps-start" style={{ ...spot(size, from), '--r': `${2 * Math.max(7, Math.min(13, size.u * 0.12)) * 1.15}px` }} aria-hidden="true">{w.strokes.length > 1 && from === w.strokes[turn][0] ? turn + 1 : ''}</span>}
        {size && fx && <Burst key={fx.id} fx={fx} style={spot(size, fx.at)} />}
      </div>
    </div>
  )
}

/** A point of the pad (units) as CSS position. */
const spot = (f: Frame, [x, y]: Pt) => ({ left: `${(x - f.ox) * f.u}px`, top: `${(y - f.oy) * f.u}px` })

/** Stars flying out where a good stroke ended (more of them when the letter is done), or a red ring at a mistake. */
function Burst({ fx, style }: { fx: Fx; style: Record<string, string> }) {
  if (fx.kind === 'bad') return <span class="ps-burst" style={style} aria-hidden="true"><i class="ps-miss" /></span>
  const n = fx.kind === 'done' ? 12 : 6
  return (
    <span class="ps-burst" style={style} aria-hidden="true">
      {Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2 + (fx.id % 1), d = (fx.kind === 'done' ? 70 : 40) + (k % 3) * 12
        return <i key={k} class={`ps-star ${fx.kind}`} style={{ '--dx': `${Math.cos(a) * d}px`, '--dy': `${Math.sin(a) * d}px`, '--d': `${k * 18}ms` }} />
      })}
    </span>
  )
}
