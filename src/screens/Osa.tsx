import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { subjectMeta } from '../content/curriculum'
import { deal, eventsOf, OSA_INTRO, OSA_PATH, ROUND, saveBest, setById, setFor, SETS, slotOf, useBest, yearText, type Event as HistoryEvent, type EventSet } from '../osa'
import { stars, useProgress } from '../progress/store'
import { back, Link } from '../router'
import { titles, useTitle } from '../seo'
import { Bar, Stars } from '../ui/Bar'
import { keyStyle } from '../ui/glyphs'
import { IArrow, IClose } from '../ui/icons'
import { onControl, useKeys } from '../ui/keys'
import { RoundResult } from '../ui/RoundResult'

// Časová osa (src/osa): /casova-osa (the sets) and the game /casova-osa/<set>. The asked event is placed by tapping a
// gap between the events already on the line; its year shows only then. A wrong gap: the event moves where it belongs.

const STYLE = keyStyle(subjectMeta('dejepis').c)

export function OsaScreen() {
  useTitle(titles.osa())
  const best = useBest()
  const mine = setFor(useProgress().g)
  return (
    <div class="page" style={STYLE}>
      <Bar title="⏳ Časová osa" />
      <div class="blocks approach-about"><p>{OSA_INTRO}</p></div>
      <h2 class="label">Vyber si dějiny</h2>
      <div class="list">
        {SETS.map((s) => {
          const b = best[s.id]
          return (
            <Link key={s.id} class="row map-mode" href={`${OSA_PATH}/${s.id}`} rel="nofollow">
              <span class="txt"><b>{s.emoji} {s.title}{s === mine && <span class="tag cw-mine">pro tebe</span>}</b><small>{s.hint} · {eventsOf(s).length} událostí</small></span>
              {b !== undefined ? <Stars n={stars(b)} /> : <IArrow />}
            </Link>
          )
        })}
      </div>
    </div>
  )
}

export function OsaGame({ set }: { set: string }) {
  useTitle(titles.osa())
  const s = setById(set)
  if (!s) return <div class="page" style={STYLE}><Bar title="Časová osa" /><div class="empty">Tyhle dějiny tu nejsou.<Link class="btn" href={OSA_PATH}>Časová osa</Link></div></div>
  return <Game key={s.id} set={s} />
}

function Game({ set }: { set: EventSet }) {
  const pool = useMemo(() => eventsOf(set), [set])
  const [round, setRound] = useState(() => ({ events: deal(pool), retry: false }))
  /** Events placed so far, in the order they were asked: right at the first try? */
  const [placed, setPlaced] = useState<boolean[]>([])
  /** The event just placed is shown with its year, waiting for „Dál“. */
  const [shown, setShown] = useState(false)
  /** The gap chosen with the arrow keys. */
  const [cursor, setCursor] = useState<number | null>(null)
  const [start, setStart] = useState(Date.now())
  const [end, setEnd] = useState(0)
  const lineRef = useRef<HTMLOListElement>(null)

  const [first, ...asked] = round.events
  const i = placed.length - (shown ? 1 : 0)
  const now = asked[i]
  const line = [first, ...asked.slice(0, placed.length)].sort((a, b) => a.y - b.y)

  // The placed event may be off the screen (a wrong gap): bring it into view.
  useEffect(() => {
    const el = lineRef.current?.querySelector(shown ? '.osa-event.new' : '.osa-slot.sel')
    el?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [shown, cursor])

  const place = (slot: number) => {
    if (shown || !now) return
    setPlaced([...placed, slot === slotOf(line, now)])
    setShown(true)
    setCursor(null)
  }
  const next = () => {
    setShown(false)
    if (placed.length === asked.length) setEnd(Date.now())
  }
  const again = (only?: HistoryEvent[]) => { setRound({ events: deal(pool, only), retry: !!only }); setPlaced([]); setShown(false); setCursor(null); setEnd(0); setStart(Date.now()) }

  useKeys((ev) => {
    if (shown) {
      if (ev.key !== 'ArrowRight' && (!['Enter', ' '].includes(ev.key) || onControl(ev.target))) return
      next()
      return true
    }
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      const d = ev.key === 'ArrowDown' ? 1 : -1
      setCursor(cursor === null ? (d > 0 ? 0 : line.length) : Math.max(0, Math.min(line.length, cursor + d)))
      return true
    }
    if (ev.key === 'Enter' && cursor !== null && !onControl(ev.target)) { place(cursor); return true }
  }, !end)

  if (end) {
    const missed = asked.filter((_, k) => !placed[k])
    return <Result set={set} total={asked.length} missed={missed} retry={round.retry} secs={Math.round((end - start) / 1000)} onAgain={again} />
  }

  const ok = placed.at(-1)
  const slot = (k: number) => !shown && (
    <li key={`s${k}`} class="osa-gap">
      <button type="button" class={`osa-slot ${cursor === k ? 'sel' : ''}`} onClick={() => place(k)}
        aria-label={k === 0 ? `Dřív než ${line[0].name}` : k === line.length ? `Později než ${line[k - 1].name}` : `Mezi: ${line[k - 1].name} – ${line[k].name}`}>
        {k === 0 ? 'dřív' : k === line.length ? 'později' : 'sem'}
      </button>
    </li>
  )
  return (
    <div class="page game osa-game" style={STYLE}>
      <div class="qtop">
        <button class="icon-btn" onClick={() => back(OSA_PATH)} aria-label="Ukončit"><IClose /></button>
        <div class="steps-meter" role="progressbar" aria-label="Zařazené události" aria-valuemin={0} aria-valuemax={asked.length} aria-valuenow={placed.length}>
          {asked.map((_, k) => <i key={k} class={k < placed.length ? (placed[k] ? 'ok' : 'bad') : k === i ? 'now' : ''} />)}
        </div>
      </div>
      <div class={`osa-ask ${shown ? (ok ? 'ok' : 'bad') : ''}`} aria-live="polite">
        <span class="osa-emoji" aria-hidden="true">{now.e}</span>
        <div>
          <small>{!shown ? 'Kam patří?' : `${ok ? 'Správně!' : 'Patří jinam.'} ${yearText(now)}`}</small>
          <b>{now.name}</b>
          {shown && <p>{now.n}</p>}
        </div>
      </div>
      <ol class="osa-line" ref={lineRef} aria-label="Časová osa">
        {line.flatMap((e, k) => [
          slot(k),
          <li key={e.name} class={`osa-event ${shown && e === now ? `new ${ok ? 'ok' : 'bad'}` : ''}`}>
            <span class="osa-year">{yearText(e)}</span><span class="osa-name"><i aria-hidden="true">{e.e}</i> {e.name}</span>
          </li>,
        ])}
        {slot(line.length)}
      </ol>
      {shown && <div class="map-next"><button class="btn block" onClick={next} autoFocus>{placed.length === asked.length ? 'Výsledek' : 'Dál'}</button></div>}
    </div>
  )
}

function Result({ set, total, missed, retry, secs, onAgain }: { set: EventSet; total: number; missed: HistoryEvent[]; retry: boolean; secs: number; onAgain: (only?: HistoryEvent[]) => void }) {
  const pct = Math.round(((total - missed.length) / total) * 100)
  // Only a whole round counts as a record, not a replay of the mistakes.
  const [record] = useState(() => !retry && total === ROUND && saveBest(set.id, pct))
  return (
    <div class="page" style={STYLE}>
      <RoundResult pct={pct} first={total - missed.length} total={total} secs={secs} record={record} missed={missed.length} onRetry={() => onAgain(missed)} onAgain={() => onAgain()} done={OSA_PATH}>
        <h2 class="label">Zapamatuj si</h2>
        {[...missed].sort((a, b) => a.y - b.y).map((e) => <div key={e.name} class="card"><b>{e.e} {e.name}</b> <span>{yearText(e)}</span><p class="muted">{e.n}</p></div>)}
      </RoundResult>
    </div>
  )
}
