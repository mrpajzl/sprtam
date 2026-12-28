import { useMemo, useState } from 'preact/hooks'
import { subjectMeta } from '../content/curriculum'
import { DIKTAT_INTRO, DIKTAT_PATH, levelById, levelFor, LEVELS, ROUND, saveBest, sentencesOf, useBest, wordAt, type Level, type Sentence } from '../diktat'
import { stars, useProgress } from '../progress/store'
import { shuffle } from '../quiz/engine'
import { back, Link } from '../router'
import { titles, useTitle } from '../seo'
import { Bar, Stars } from '../ui/Bar'
import { keyStyle } from '../ui/glyphs'
import { IArrow, IClose } from '../ui/icons'
import { digit, onControl, useKeys } from '../ui/keys'
import { RoundResult } from '../ui/RoundResult'

// Diktát (src/diktat): /diktat (the levels) and the game /diktat/<level>. The gaps of a sentence are filled in one
// after another by tapping an option; each shows at once whether it is right, and the reason below the sentence.

const STYLE = keyStyle(subjectMeta('cestina').c)

export function DiktatScreen() {
  useTitle(titles.diktat())
  const best = useBest()
  const mine = levelFor(useProgress().g)
  return (
    <div class="page" style={STYLE}>
      <Bar title="📝 Diktát" />
      <div class="blocks approach-about"><p>{DIKTAT_INTRO}</p></div>
      <h2 class="label">Vyber si diktát</h2>
      <div class="list">
        {LEVELS.map((lv) => {
          const b = best[lv.id]
          return (
            <Link key={lv.id} class="row map-mode" href={`${DIKTAT_PATH}/${lv.id}`} rel="nofollow">
              <span class="txt"><b>{lv.title}{lv === mine && <span class="tag cw-mine">pro tebe</span>}</b><small>{lv.who} · {lv.hint}</small></span>
              {b !== undefined ? <Stars n={stars(b)} /> : <IArrow />}
            </Link>
          )
        })}
      </div>
    </div>
  )
}

export function DiktatGame({ level }: { level: string }) {
  useTitle(titles.diktat())
  const lv = levelById(level)
  if (!lv) return <div class="page" style={STYLE}><Bar title="Diktát" /><div class="empty">Tenhle diktát tu není.<Link class="btn" href={DIKTAT_PATH}>Diktát</Link></div></div>
  return <Game key={lv.id} lv={lv} />
}

function Game({ lv }: { lv: Level }) {
  const pool = useMemo(() => sentencesOf(lv), [lv])
  const [round, setRound] = useState(() => ({ list: shuffle(pool).slice(0, ROUND), retry: false }))
  /** Options chosen, per sentence and gap. */
  const [given, setGiven] = useState<string[][]>([[]])
  const [start, setStart] = useState(Date.now())
  const [end, setEnd] = useState(0)

  const i = given.length - 1
  const s = round.list[i]
  const mine = given[i]
  const full = mine.length === s.gaps.length
  const gap = s.gaps[mine.length]
  const fine = (k: number) => round.list[k].gaps.every((g, j) => given[k][j] === g.right)

  const choose = (o: string) => { if (!full && gap.options.includes(o)) setGiven([...given.slice(0, -1), [...mine, o]]) }
  const next = () => { if (i + 1 === round.list.length) setEnd(Date.now()); else setGiven([...given, []]) }
  const again = (only?: Sentence[]) => { setRound({ list: shuffle(only ?? pool).slice(0, ROUND), retry: !!only }); setGiven([[]]); setEnd(0); setStart(Date.now()) }

  useKeys((ev) => {
    if (full) {
      if (ev.key !== 'ArrowRight' && (!['Enter', ' '].includes(ev.key) || onControl(ev.target))) return
      next()
      return true
    }
    // The number of the option, or its letter (when one option starts with it).
    const n = digit(ev)
    const typed = n ? gap.options[n - 1] : gap.options.length > 0 && ev.key.length === 1 ? gap.options.find((o) => o === ev.key) : undefined
    if (!typed) return
    choose(typed)
    return true
  }, !end)

  if (end) return <Result lv={lv} list={round.list} given={given} retry={round.retry} secs={Math.round((end - start) / 1000)} onAgain={again} />

  const last = mine.length - 1
  return (
    <div class="page game dk-game" style={STYLE}>
      <div class="qtop">
        <button class="icon-btn" onClick={() => back(DIKTAT_PATH)} aria-label="Ukončit"><IClose /></button>
        <div class="steps-meter" role="progressbar" aria-label="Hotové věty" aria-valuemin={0} aria-valuemax={round.list.length} aria-valuenow={full ? i + 1 : i}>
          {round.list.map((_, k) => <i key={k} class={k < i || (k === i && full) ? (fine(k) ? 'ok' : 'bad') : k === i ? 'now' : ''} />)}
        </div>
      </div>
      <div class="map-ask"><small>{lv.title}</small></div>
      <p class="dk-text">
        {s.text.flatMap((t, k) => [t, k < s.gaps.length && (
          k < mine.length
            ? <span key={k} class={`dk-gap ${mine[k] === s.gaps[k].right ? 'ok' : 'bad'}`}>{mine[k] !== s.gaps[k].right && <s aria-label={`chybně ${mine[k]}`}>{mine[k]}</s>}{s.gaps[k].right}</span>
            : <span key={k} class={`dk-gap ${k === mine.length ? 'now' : ''}`} role="img" aria-label={k === mine.length ? 'mezera, kterou doplňuješ' : 'mezera'}>&nbsp;</span>
        )])}
      </p>
      <ul class="dk-why" aria-live="polite">
        {mine.map((o, k) => { const ok = o === s.gaps[k].right; return <li key={k} class={`${ok ? 'ok' : 'bad'} ${k === last ? 'new' : ''}`}><b>{wordAt(s, k)}</b> – {s.gaps[k].why}</li> })}
      </ul>
      {full
        ? <div class="map-next"><button class="btn block" onClick={next} autoFocus>{i + 1 === round.list.length ? 'Výsledek' : 'Další věta'}</button></div>
        : (
          <div class="dk-opts" role="group" aria-label="Co patří do mezery?">
            {gap.options.map((o, k) => <button key={o} type="button" class="opt" onClick={() => choose(o)}><kbd class="key-hint">{k + 1}</kbd>{o}</button>)}
          </div>
        )}
    </div>
  )
}

function Result({ lv, list, given, retry, secs, onAgain }: { lv: Level; list: Sentence[]; given: string[][]; retry: boolean; secs: number; onAgain: (only?: Sentence[]) => void }) {
  const total = list.reduce((n, s) => n + s.gaps.length, 0)
  const wrong = list.flatMap((s, k) => s.gaps.flatMap((g, j) => (given[k][j] === g.right ? [] : [{ s, j }])))
  const again = [...new Set(wrong.map((w) => w.s))]
  const pct = Math.round(((total - wrong.length) / total) * 100)
  // Only a whole round counts as a record, not a replay of the mistakes.
  const [record] = useState(() => !retry && saveBest(lv.id, pct))
  return (
    <div class="page" style={STYLE}>
      <RoundResult pct={pct} first={total - wrong.length} total={total} secs={secs} record={record} missed={wrong.length} onRetry={() => onAgain(again)} onAgain={() => onAgain()} done={DIKTAT_PATH}>
        <h2 class="label">Tohle si zapamatuj</h2>
        <p class="muted">{lv.rule}</p>
        {wrong.map(({ s, j }) => <div key={`${s.id}${j}`} class="card"><span>{wordAt(s, j)}</span> – {s.gaps[j].why}</div>)}
      </RoundResult>
    </div>
  )
}
