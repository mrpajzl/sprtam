// Psaní: trénink sítě, která pozná napsané písmeno (src/psani/recognize.ts). Příklady se vyrábějí z písma hry
// (src/psani/font.ts) s náhodnými změnami, jaké dělá dětská ruka, a čmáranice a nedopsaná písmena jsou třída
// „není to písmeno“. Každá epocha dostane nové příklady, takže se síť nenaučí zpaměti. Na konci se změří
// přesnost na příkladech, které síť neviděla (i na hodně rozházených), a jak často by hra omylem řekla
// „to je jiné písmeno“ správně napsanému písmenu; váhy se uloží do src/psani/model/<písmo>.json.
//   npx tsx scripts/psani-train.ts [psaci|tiskaci]   (bez argumentu obě)
import { mkdirSync, writeFileSync } from 'node:fs'
import { CHARS, write, type Pt, type Script } from '../src/psani/font'
import { features, guess, INPUTS, OTHER, pack, predict, unpack, type Net } from '../src/psani/recognize'

const HIDDEN = 128
const EPOCHS = Number(process.env.EPOCHS ?? 45)
const PER_CLASS = 140

// A repeatable random generator.
function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296) }

/** The letters a network knows: single characters of the script, no punctuation. */
const lettersOf = (script: Script) => CHARS[script].filter((ch) => /\p{L}|\p{N}/u.test(ch))

// --- Examples --------------------------------------------------------------------------------------------------

/** A letter as a child might write it: `hard` makes the changes bigger (for the check, not for training). */
function childlike(strokes: Pt[][], r: () => number, hard = 1): Pt[][] {
  const R = (a: number) => (r() - 0.5) * 2 * a * hard
  const sc = 1 + R(0.14), sx = sc * (1 + R(0.13)), sy = sc, shear = R(0.16), rot = R(0.07), ty = R(0.12)
  let cx = 0, n = 0
  for (const s of strokes) for (const [x] of s) { cx += x; n++ }
  cx /= n
  let out = strokes.map((s) => s.map(([x, y]): Pt => {
    const u = (x - cx) * sx + shear * (2 - y), v = (y - 2) * sy
    return [cx + u * Math.cos(rot) - v * Math.sin(rot), 2 + ty + u * Math.sin(rot) + v * Math.cos(rot)]
  }))
  // Shorter lead-in and tail of the main stroke (a pupil writing on their own often skips them).
  if (out[0].length > 30 && r() < 0.45) out[0] = out[0].slice(Math.floor(out[0].length * r() * 0.22))
  if (out[0].length > 30 && r() < 0.3) out[0] = out[0].slice(0, out[0].length - Math.floor(out[0].length * r() * 0.15))
  // Accents, dots and bars a little off.
  out = out.map((s, k) => (k ? s.map(([x, y]): Pt => [x, y]) : s))
  for (let k = 1; k < out.length; k++) { const dx = R(0.09), dy = R(0.07); out[k] = out[k].map(([x, y]) => [x + dx, y + dy]) }
  // A shaky hand: a slow wobble and a little tremor.
  out = out.map((s) => {
    const a = r() * 0.05 * hard, f1 = 1 + r() * 4, f2 = 1 + r() * 4, p1 = r() * 6, p2 = r() * 6
    return s.map(([x, y], i): Pt => [x + a * Math.sin(i * 0.04 * f1 + p1) + R(0.008), y + a * Math.sin(i * 0.04 * f2 + p2) + R(0.008)])
  })
  // The pen lifted in the middle of a long stroke.
  if (r() < 0.15) {
    const k = Math.floor(r() * out.length)
    if (out[k].length > 24) { const at = 8 + Math.floor(r() * (out[k].length - 16)); out.splice(k, 1, out[k].slice(0, at), out[k].slice(at + 1)) }
  }
  return out
}

/** Not a letter: a scribble, a few lines, or only the beginning of a letter. */
function notLetter(models: Pt[][][], script: Script, r: () => number): Pt[][] {
  const top = script === 'psaci' ? 0.6 : 0, h = script === 'psaci' ? 1.6 : 2
  const kind = r()
  if (kind < 0.4) {
    const n = 20 + Math.floor(r() * 80), f = [1 + r() * 5, 1 + r() * 5, 1 + r() * 9], ph = [r() * 6, r() * 6, r() * 6], w = 0.3 + r() * 1.4
    return [Array.from({ length: n }, (_, i): Pt => { const t = i / n; return [w * (0.5 + 0.5 * Math.sin(t * f[0] + ph[0])) + 0.15 * Math.sin(t * f[2] * 3 + ph[2]), top + h * (0.5 + 0.5 * Math.sin(t * f[1] * 2 + ph[1]))] })]
  }
  if (kind < 0.7) {
    return Array.from({ length: 1 + Math.floor(r() * 3) }, () => {
      const a: Pt = [r() * 1.2, top + r() * h], b: Pt = [r() * 1.2, top + r() * h]
      return Array.from({ length: 12 }, (_, i): Pt => [a[0] + ((b[0] - a[0]) * i) / 11, a[1] + ((b[1] - a[1]) * i) / 11])
    })
  }
  const m = childlike(models[Math.floor(r() * models.length)], r)
  return [m[0].slice(0, Math.max(3, Math.floor(m[0].length * (0.12 + r() * 0.25))))]
}

interface Data { x: Float32Array[]; y: number[] }

function examples(script: Script, models: Pt[][][], perClass: number, r: () => number, hard = 1): Data {
  const x: Float32Array[] = [], y: number[] = []
  models.forEach((m, c) => { for (let i = 0; i < perClass; i++) { x.push(features(childlike(m, r, hard), script)); y.push(c) } })
  for (let i = 0; i < perClass * 6; i++) { x.push(features(notLetter(models, script, r), script)); y.push(models.length) }
  return { x, y }
}

// --- Training (one hidden layer, softmax, Adam) -------------------------------------------------------------------

function train(script: Script): Net {
  const classes = [...lettersOf(script), OTHER]
  const models = lettersOf(script).map((ch) => write(ch, script).strokes)
  const C = classes.length, H = HIDDEN, I = INPUTS
  const r = rng(script === 'psaci' ? 11 : 23)
  // Normalisation from a first batch.
  const first = examples(script, models, 30, r)
  const mu = new Float32Array(I), sd = new Float32Array(I)
  for (const v of first.x) for (let i = 0; i < I; i++) mu[i] += v[i] / first.x.length
  for (const v of first.x) for (let i = 0; i < I; i++) sd[i] += (v[i] - mu[i]) ** 2 / first.x.length
  for (let i = 0; i < I; i++) sd[i] = Math.sqrt(sd[i]) + 1e-3
  const init = (n: number, fan: number) => Float32Array.from({ length: n }, () => (r() * 2 - 1) * Math.sqrt(6 / fan))
  const net: Net = { classes, hidden: H, w1: init(H * I, I + H), b1: new Float32Array(H), w2: init(C * H, H + C), b2: new Float32Array(C), mu, sd }
  const params = [net.w1, net.b1, net.w2, net.b2]
  const m1 = params.map((p) => new Float32Array(p.length)), m2 = params.map((p) => new Float32Array(p.length))
  const g = params.map((p) => new Float32Array(p.length))
  let t = 0
  const B = 64
  const xn = new Float32Array(I), h = new Float32Array(H), z = new Float32Array(C), dh = new Float32Array(H)
  for (let ep = 0; ep < EPOCHS; ep++) {
    const d = examples(script, models, PER_CLASS, r)
    const order = d.x.map((_, i) => i)
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
    const lr = 0.002 * (ep < EPOCHS * 0.7 ? 1 : 0.3)
    let loss = 0, right = 0
    for (let b0 = 0; b0 < order.length; b0 += B) {
      for (const gg of g) gg.fill(0)
      const batch = order.slice(b0, b0 + B)
      for (const idx of batch) {
        const x = d.x[idx], y = d.y[idx]
        for (let i = 0; i < I; i++) xn[i] = (x[i] - mu[i]) / sd[i]
        for (let j = 0; j < H; j++) { let s = net.b1[j]; const o = j * I; for (let i = 0; i < I; i++) s += net.w1[o + i] * xn[i]; h[j] = s > 0 ? s : 0 }
        let max = -Infinity
        for (let c = 0; c < C; c++) { let s = net.b2[c]; const o = c * H; for (let j = 0; j < H; j++) s += net.w2[o + j] * h[j]; z[c] = s; if (s > max) max = s }
        let sum = 0
        for (let c = 0; c < C; c++) { z[c] = Math.exp(z[c] - max); sum += z[c] }
        let top = 0
        for (let c = 0; c < C; c++) { z[c] /= sum; if (z[c] > z[top]) top = c }
        loss -= Math.log(z[y] + 1e-9)
        if (top === y) right++
        dh.fill(0)
        for (let c = 0; c < C; c++) {
          const e = z[c] - (c === y ? 1 : 0)
          g[3][c] += e
          const o = c * H
          for (let j = 0; j < H; j++) { g[2][o + j] += e * h[j]; dh[j] += e * net.w2[o + j] }
        }
        for (let j = 0; j < H; j++) {
          if (h[j] <= 0) continue
          g[1][j] += dh[j]
          const o = j * I
          for (let i = 0; i < I; i++) g[0][o + i] += dh[j] * xn[i]
        }
      }
      t++
      const b1 = 0.9, b2 = 0.999, wd = 1e-4
      params.forEach((p, k) => {
        const gk = g[k], a = m1[k], v = m2[k]
        for (let i = 0; i < p.length; i++) {
          const gi = gk[i] / batch.length + (k % 2 === 0 ? wd * p[i] : 0)
          a[i] = b1 * a[i] + (1 - b1) * gi
          v[i] = b2 * v[i] + (1 - b2) * gi * gi
          p[i] -= (lr * (a[i] / (1 - b1 ** t))) / (Math.sqrt(v[i] / (1 - b2 ** t)) + 1e-8)
        }
      })
    }
    if (ep % 5 === 4 || ep === EPOCHS - 1) console.log(`${script} epoch ${ep + 1}: loss ${(loss / order.length).toFixed(3)}, train ${(100 * right / order.length).toFixed(1)} %`)
  }
  return net
}

// --- The check -------------------------------------------------------------------------------------------------

function check(net: Net, script: Script) {
  const letters = lettersOf(script), models = letters.map((ch) => write(ch, script).strokes)
  for (const [hard, label] of [[1, 'like training'], [1.5, 'much messier']] as const) {
    const r = rng(9001 + hard * 10)
    let right = 0, n = 0, falseOther = 0, match = 0
    const confused = new Map<string, number>()
    models.forEach((m, c) => {
      for (let i = 0; i < 60; i++) {
        const s = childlike(m, r, hard)
        const p = predict(net, features(s, script))
        let top = 0
        for (let k = 1; k < p.length; k++) if (p[k] > p[top]) top = k
        n++
        if (top === c) right++
        else confused.set(`${letters[c]}→${net.classes[top]}`, (confused.get(`${letters[c]}→${net.classes[top]}`) ?? 0) + 1)
        const gs = guess(net, s, script, letters[c])
        if (gs.says === 'match') match++
        if (gs.says === 'other-letter' || gs.says === 'scribble') falseOther++
      }
    })
    const top = [...confused].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join(', ')
    console.log(`${script} ${label}: top-1 ${(100 * right / n).toFixed(1)} %, recognised ${(100 * match / n).toFixed(1)} %, wrongly called another letter ${(100 * falseOther / n).toFixed(2)} % · most confused: ${top}`)
  }
  // Scribbles and wrong letters are told apart.
  const r = rng(4242)
  let scr = 0
  for (let i = 0; i < 300; i++) if (guess(net, notLetter(models, script, r), script, letters[i % letters.length]).says !== 'match') scr++
  console.log(`${script}: not a letter, not taken for the letter wanted: ${(100 * scr / 300).toFixed(1)} %`)
  // Another letter written than the one wanted: how often the network notices (and how often it lets it pass).
  const fold = (ch: string) => ch.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('cs').replace('0', 'o')
  let caught = 0, passed = 0, pairs = 0
  for (let i = 0; i < 1500; i++) {
    const a = Math.floor(r() * letters.length), b = Math.floor(r() * letters.length)
    if (fold(letters[a]) === fold(letters[b])) continue
    const gs = guess(net, childlike(models[b], r), script, letters[a])
    pairs++
    if (gs.says === 'other-letter') caught++
    if (gs.says === 'match') passed++
  }
  console.log(`${script}: another letter written: noticed ${(100 * caught / pairs).toFixed(1)} %, taken for the wanted one ${(100 * passed / pairs).toFixed(2)} %`)
}

const scripts = (process.argv[2] ? [process.argv[2]] : ['psaci', 'tiskaci']) as Script[]
mkdirSync(new URL('../src/psani/model/', import.meta.url), { recursive: true })
for (const script of scripts) {
  const t0 = Date.now()
  const net = train(script)
  const packed = pack(net, script)
  // Checked as the app will load it (int8 weights).
  check(unpack(packed), script)
  writeFileSync(new URL(`../src/psani/model/${script}.json`, import.meta.url), JSON.stringify(packed))
  console.log(`${script}: saved, ${(JSON.stringify(packed).length / 1024).toFixed(0)} kB, ${((Date.now() - t0) / 1000).toFixed(0)} s`)
}
