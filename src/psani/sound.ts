// Psaní: krátké tóny po každém tahu (dobře, chyba, písmeno hotové), vyrobené ve Web Audio, bez souborů. Dají se
// vypnout v rohu hry; volba zůstává jen v zařízení (sprtam-psani-zvuk, docs/SOUKROMI.md).

export const SOUND_KEY = 'sprtam-psani-zvuk'

export function soundOn(): boolean {
  try { return localStorage.getItem(SOUND_KEY) !== '0' } catch { return true }
}
export function setSound(on: boolean) {
  try { if (on) localStorage.removeItem(SOUND_KEY); else localStorage.setItem(SOUND_KEY, '0') } catch { /* private mode */ }
}

let ctx: AudioContext | null = null
function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch { return null }
}

/** Notes: [frequency Hz, start s, length s]. */
function play(notes: [number, number, number][], type: OscillatorType, gain = 0.12) {
  if (!soundOn()) return
  const a = audio()
  if (!a) return
  const t0 = a.currentTime + 0.01
  for (const [f, at, len] of notes) {
    const o = a.createOscillator(), g = a.createGain()
    o.type = type
    o.frequency.setValueAtTime(f, t0 + at)
    g.gain.setValueAtTime(0, t0 + at)
    g.gain.linearRampToValueAtTime(gain, t0 + at + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len)
    o.connect(g).connect(a.destination)
    o.start(t0 + at)
    o.stop(t0 + at + len + 0.02)
  }
}

export const sound = {
  /** On a touch of the pad: Safari lets audio start only from a gesture, and the first tone may come later. */
  warm: () => { if (soundOn()) audio() },
  /** A stroke that counts: a little rising ding (higher with each stroke in a row). */
  ok: (n = 0) => { const f = 660 * 2 ** (Math.min(n, 7) / 12); play([[f, 0, 0.16], [f * 1.5, 0.07, 0.2]], 'sine') },
  /** A stroke to write again: a soft low bonk. */
  bad: () => { play([[220, 0, 0.16], [175, 0.09, 0.22]], 'triangle', 0.14); try { navigator.vibrate?.(35) } catch { /* no vibration */ } },
  /** The whole letter written. */
  done: () => play([[523, 0, 0.18], [659, 0.09, 0.18], [784, 0.18, 0.18], [1047, 0.27, 0.36]], 'sine', 0.11),
}
