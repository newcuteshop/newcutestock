// ===== อ่านเลขบัตรและที่อยู่จากรูปบัตรประชาชน (ไม่มี hook ไม่แตะเน็ต) =====
// ตัวอ่านตัวหนังสือ (ocr) ทำงานในเครื่องของผู้ใช้ — ดู lib/idCardBrowser.ts ; รูปและข้อความในบัตรไม่ถูกส่งออกไปไหน
// อ่านเฉพาะ 2 ช่องนี้ ช่องอื่นบนบัตร (วันเกิด ศาสนา) ไม่เก็บและไม่ส่งต่อ ; ผลที่ได้ต้องให้คนเทียบกับบัตรก่อนบันทึกเสมอ
import { thaiIdChecksumOk } from '@/components/rental/customers/customerModel'

export interface Pix { w: number; h: number; data: Uint8ClampedArray | Uint8Array }  // RGBA
export interface Gray { w: number; h: number; data: Uint8Array }
export interface Char { c: string; x0: number; y0: number; x1: number; y1: number }
export type Line = Char[]                                                            // เว้นวรรค = Char ที่ c เป็น ' '
export type OcrMode = 'block' | 'sparse' | 'digits'                                   // digits = บรรทัดเดียว มีแต่ตัวเลข / และเว้นวรรค
export type Ocr = (img: Gray, mode: OcrMode) => Promise<Line[]>
/** ค่าว่าง = อ่านไม่ออก ; doubt = ช่องที่อ่าน 2 ครั้งได้ไม่ตรงกัน ต้องดูที่บัตรให้แน่ */
export interface CardRead { idNo: string; address: string; doubt: ('id' | 'address')[] }

const MARKS = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g
export const skeleton = (s: string) => s.replace(/\u0E33/g, 'า').replace(MARKS, '').replace(/\s+/g, '')
const MARKS_ONLY = /^[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]+$/
const isMark = (c: string) => /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(c)
const tidyThai = (s: string) => s.replace(/\u0E4D([\u0E48-\u0E4B]?)\u0E32/g, '$1\u0E33')
const lineText = (l: Line) => tidyThai(l.map(x => x.c).join(''))

// ---------- ภาพ ----------
/** ตัดส่วนของรูป (จุดกลาง กว้าง สูง มุมเอียง ในพิกัดรูปเดิม) → ภาพขาวดำตัวหนังสือชัด พื้นขาว */
export function cut(p: Pix, box: { cx: number; cy: number; w: number; h: number; turn: number }, outW: number, soft = false): Gray {
  const W = Math.max(8, Math.round(outW)), H = Math.max(8, Math.round(outW * box.h / box.w)), k = box.w / W
  const cos = Math.cos(box.turn) * k, sin = Math.sin(box.turn) * k, g = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x - W / 2 + 0.5, v = y - H / 2 + 0.5, sx = box.cx + u * cos - v * sin - 0.5, sy = box.cy + u * sin + v * cos - 0.5
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0
    let sum = 0
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const X = Math.min(p.w - 1, Math.max(0, x0 + i)), Y = Math.min(p.h - 1, Math.max(0, y0 + j)), at = (Y * p.w + X) * 4
      // บัตรพื้นฟ้า ตัวหนังสือดำ: ช่องสีน้ำเงินทำให้พื้นและลายจางที่สุด
      sum += (soft ? 0.3 * p.data[at] + 0.59 * p.data[at + 1] + 0.11 * p.data[at + 2] : p.data[at + 2]) * (i ? fx : 1 - fx) * (j ? fy : 1 - fy)
    }
    g[y * W + x] = sum
  }
  // เทียบกับความสว่างรอบจุด: เงาและแสงสะท้อนไม่มีผล
  const I = new Float64Array((W + 1) * (H + 1)), R = Math.max(6, Math.round(Math.max(W / 40, Math.min(H / 2, 26))))
  for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) { s += g[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + s } }
  const data = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = Math.max(0, x - R), b = Math.min(W, x + R + 1), c = Math.max(0, y - R), d = Math.min(H, y + R + 1)
    const mean = (I[d * (W + 1) + b] - I[c * (W + 1) + b] - I[d * (W + 1) + a] + I[c * (W + 1) + a]) / ((b - a) * (d - c))
    data[y * W + x] = Math.max(0, Math.min(255, (g[y * W + x] / Math.max(1, mean) - 0.45) * 510))
  }
  return { w: W, h: H, data }
}

// ---------- ผลจากตัวอ่าน → บรรทัด ----------
interface Box { x0: number; y0: number; x1: number; y1: number }
export interface OcrBlocks { paragraphs: { lines: { text: string; words: { symbols: { text: string; bbox: Box }[] }[] }[] }[] }
/** ตัวอ่านแบ่งคำไทยทีละตัว จึงเอาเว้นวรรคจากข้อความทั้งบรรทัด แล้วจับคู่กับตำแหน่งของแต่ละตัว */
export function toLines(blocks: readonly OcrBlocks[] | null | undefined): Line[] {
  const out: Line[] = []
  for (const l of (blocks ?? []).flatMap(b => b.paragraphs).flatMap(x => x.lines)) {
    const line: Line = []
    let rest = l.text
    for (const x of l.words.flatMap(w => w.symbols)) {
      const bare = rest.trimStart(), last = line[line.length - 1]
      if (last && bare.length < rest.length) line.push({ c: ' ', x0: last.x1, x1: x.bbox.x0, y0: x.bbox.y0, y1: x.bbox.y1 })
      line.push({ c: x.text, ...x.bbox })
      rest = bare.startsWith(x.text) ? bare.slice(x.text.length) : bare
    }
    if (line.length > 0) out.push(line)
  }
  return out
}

// ---------- เลขบัตร ----------
/** เลข 13 หลักที่หลักสุดท้ายถูกต้อง ; เลขใต้รูปหน้า (1234-05-01051234 = 14 หลัก) ไม่ใช่เลขบัตร */
export function findIdNo(texts: readonly string[]): string {
  const real = (d: string) => /^[1-8]\d{12}$/.test(d) && thaiIdChecksumOk(d)
  for (const t of texts) for (const run of t.match(/\d[\d\s.]*\d/g) ?? []) {
    const all = run.replace(/\D/g, '')
    if (real(all)) return all
    // มีเศษตัวเลขติดหัวท้าย: ต้องเว้นวรรคแบบบนบัตร (1 4 5 2 1 หลัก)
    const part = run.match(/(?:^|\D)(\d ?\d{4} ?\d{5} ?\d{2} ?\d)(?!\d)/)?.[1].replace(/\D/g, '') ?? ''
    if (all.length > 13 && real(part)) return part
  }
  return ''
}

// ---------- ชื่อตำบล อำเภอ จังหวัด ----------
export type Places = { name: string; districts: { name: string; subs: string[] }[] }[]
export function parsePlaces(raw: string): Places {
  return raw.split('\n').map(line => {
    const [name, rest] = line.split('>')
    return { name, districts: rest.split(';').map(d => { const [n, s] = d.split(':'); return { name: n, subs: s.split(',') } }) }
  })
}
const weigh = (c: string) => (isMark(c) ? 0.35 : c === '.' ? 0.2 : 1)
/** หาคำในข้อความแบบยอมให้เพี้ยน → ระยะ (0 = ตรงทุกตัว) และตำแหน่งเริ่ม-จบ ; วรรณยุกต์/สระบนล่างเพี้ยนคิดน้อยกว่าพยัญชนะ */
export function near(text: string, word: string): { d: number; from: number; to: number } {
  const n = text.length, m = word.length
  let prev = new Float64Array(m + 1), cur = new Float64Array(m + 1), pf = new Int32Array(m + 1), cf = new Int32Array(m + 1)
  for (let j = 1; j <= m; j++) prev[j] = prev[j - 1] + weigh(word[j - 1])
  let best = { d: prev[m], from: 0, to: 0 }
  for (let i = 1; i <= n; i++) {
    const c = text[i - 1], wc = weigh(c)
    cur[0] = 0; cf[0] = i
    for (let j = 1; j <= m; j++) {
      const w = word[j - 1], ww = weigh(w)
      const swap = prev[j - 1] + (c === w ? 0 : Math.max(wc, ww)), skip = prev[j] + wc, miss = cur[j - 1] + ww
      if (swap <= skip && swap <= miss) { cur[j] = swap; cf[j] = pf[j - 1] } else if (skip <= miss) { cur[j] = skip; cf[j] = pf[j] } else { cur[j] = miss; cf[j] = cf[j - 1] }
    }
    if (cur[m] < best.d) best = { d: cur[m], from: cf[m], to: i }
    ;[prev, cur] = [cur, prev]; [pf, cf] = [cf, pf]
  }
  return best
}
const size = (s: string) => Array.from(s).reduce((n, c) => n + weigh(c), 0)
export interface PlaceHit { sub: string; district: string; province: string; text: string; from: number; off: number }
/** text = ที่อยู่ที่ตัดเว้นวรรคออกแล้ว ; off = สัดส่วนที่เพี้ยน (0 = ตรงทุกตัว) */
export function findPlace(text: string, places: Places): PlaceHit | null {
  const bkk = (p: string) => p === 'กรุงเทพมหานคร'
  const pTail = (p: string) => (bkk(p) ? p : `จ.${p}`)
  const top = <T,>(list: T[], word: (x: T) => string, n: number) => list.map(x => ({ x, off: near(text, word(x)).d / size(word(x)) })).sort((a, b) => a.off - b.off).slice(0, n).map(v => v.x)
  let best: PlaceHit | null = null
  for (const p of top(places, x => pTail(x.name), 5)) {
    const dTail = (d: string) => `${bkk(p.name) ? 'เขต' : 'อ.'}${d}${pTail(p.name)}`
    for (const d of top(p.districts, x => dTail(x.name), 3)) for (const sub of d.subs) {
      const word = `${bkk(p.name) ? 'แขวง' : 'ต.'}${sub}${dTail(d.name)}`, hit = near(text, word), off = hit.d / size(word)
      if (!best || off < best.off) best = { sub, district: d.name, province: p.name, from: hit.from, off, text: `${bkk(p.name) ? 'แขวง' : 'ต.'}${sub} ${bkk(p.name) ? 'เขต' : 'อ.'}${d.name} ${pTail(p.name)}` }
    }
  }
  return best && best.off <= 0.3 ? best : null
}

// ---------- บรรทัดที่อยู่ ----------
/** แบ่งบรรทัดตรงช่องว่างกว้างๆ (ขยะจากขอบบัตรและรูปหน้าอยู่ไกลจากตัวหนังสือ) */
export function pieces(l: Line): Line[] {
  const ink = l.filter(x => x.c !== ' ')
  if (ink.length === 0) return []
  const tall = ink.map(x => x.y1 - x.y0).sort((a, b) => a - b)[Math.floor(ink.length * 0.7)] || 1
  const out: Line[] = [[]]
  let last: Char | null = null
  for (const x of l) {
    if (x.c !== ' ' && last && x.x0 - last.x1 > tall * 1.6) out.push([])
    if (x.c !== ' ' || out[out.length - 1].length > 0) out[out.length - 1].push(x)
    if (x.c !== ' ') last = x
  }
  return out.filter(p => p.some(x => x.c !== ' '))
}
const LABEL = 'ที่อยู่'
/** ช่องที่อยู่: ชิ้นที่ขึ้นต้นด้วยคำว่า ที่อยู่ + อีกไม่เกิน 2 บรรทัดถัดไปที่อยู่ใต้กัน */
export function addressLines(lines: readonly Line[]): Line[] {
  let at = -1, hit: Line = [], best = 0.5
  lines.forEach((l, i) => pieces(l).forEach((p, k, all) => {
    const t = lineText(p), head = near(t.slice(0, 11), LABEL), off = head.d / size(LABEL)
    if (off >= best) return
    // ป้ายกับข้อความอาจห่างกันจนถูกแบ่งเป็นคนละชิ้น
    const own = t.replace(/\s/g, '').length > 9 ? p : [...p, { ...p[p.length - 1], c: ' ' }, ...(all[k + 1] ?? [])]
    if (!/\d/.test(lineText(own))) return
    best = off; at = i; hit = own
  }))
  if (at < 0) return []
  const x0 = hit[0].x0, x1 = Math.max(...hit.map(c => c.x1)), out = [hit]
  for (const l of lines.slice(at + 1, at + 3)) {
    const p = pieces(l).map(q => q.filter(c => c.x0 >= x0 - 4)).filter(q => q.length > 0 && q[0].x0 < x1 && q.filter(c => /[ก-ฮ]/.test(c.c)).length >= 5)
    if (p.length > 0) out.push(p[0])
  }
  return out
}

const MOO = /ห\s*ม[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*\s*[ก-ฮ]?[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*\s*(\d{1,3})(?!\d)/
/** ที่อยู่ก่อนถึงตำบล: 99/123 หมู่ที่ 5 ซ.… ถ.… */
export function tidyHead(raw: string): string {
  return tidyThai(raw).replace(/[|“”"'`‘’_~^*<>{}[\]]/g, ' ')
    .replace(MOO, ' หมู่ที่ $1 ').replace(/(^|\s)([ซถ])[ุู](?=[ก-ฮเ-ไ])/g, '$1$2.')
    .replace(/\s*(ซ\.|ซอย|ถ\.|ถนน)\s*/g, ' $1').replace(/\s+/g, ' ').replace(/\s*\/\s*/g, '/').replace(/ [ก-ฮ](?= |$)/g, '').trim()
}
export interface AddressRead { head: string; place: PlaceHit | null; house: Char[]; moo: Char[] }
export function readAddress(lines: readonly Line[], places: Places): AddressRead | null {
  const own = addressLines(lines)
  if (own.length === 0) return null
  const flat = own.flatMap((l, i) => (i > 0 ? [{ ...l[0], c: ' ' }, ...l] : l))
  // ตัดเว้นวรรคออกก่อนเทียบชื่อ แล้วจำว่าตัวไหนมาจากตรงไหน ; นิคหิต+า รวมเป็น ำ ตัวเดียว
  const ink: { c: string; at: number }[] = []
  flat.forEach((x, at) => Array.from(x.c).forEach(c => {
    const last = ink[ink.length - 1]
    if (/\s/.test(c)) return
    if (c === '\u0E32' && last?.c === '\u0E4D') last.c = '\u0E33'
    else ink.push({ c, at })
  }))
  const text = ink.map(x => x.c).join(''), label = near(text.slice(0, 11), LABEL)
  const place = findPlace(text, places), first = Math.min(label.to, ink.length - 1)
  const stop = place ? place.from : ink.findIndex((x, i) => i > first && /[ตอจแ]/.test(x.c) && ink[i + 1]?.c === '.')
  if (stop <= first) return null
  const row = flat.slice(ink[first].at, ink[stop - 1].at + 1), house: Char[] = []
  for (const x of row) { if ((x.c === ' ' && house.some(c => /\d/.test(c.c))) || /[หซถ]/.test(x.c)) break; if (x.c !== ' ') house.push(x) }
  // เลขหมู่ = ตัวที่อยู่หลังคำว่า หมู่ที่ จนถึงซอย ถนน หรือตำบล
  const m = row.findIndex((x, i) => x.c.startsWith('ห') && row.slice(i + 1).find(y => /[ก-ฮ]/.test(y.c))?.c.startsWith('ม')), tail = m < 0 ? [] : row.slice(m)
  let seen = 0
  const cut = tail.findIndex(x => /[ก-ฮ]/.test(x.c) && ++seen === 3), rest = tail.slice(cut + 1), next = rest.findIndex(x => /[ซถ]/.test(x.c))
  const moo = (cut < 0 ? [] : next < 0 ? rest : rest.slice(0, next)).filter(x => x.c !== ' ' && !MARKS_ONLY.test(x.c))
  return { head: tidyHead(row.map(x => x.c).join('')), place, house, moo }
}

// ---------- อ่านทั้งบัตร ----------
const WORDS = ['ประชาชน', 'เลขประจำตัว', 'ชื่อตัวและ', 'ชื่อสกุล', 'เกิดวันที่', 'ศาสนา', 'ที่อยู่', 'หมู่ที่', 'วันออกบัตร', 'หมดอายุ', 'เจ้าพนักงาน'].map(skeleton)
const marksOf = (lines: readonly Line[]) => lines.map(l => skeleton(lineText(l))).filter(t => WORDS.some(w => near(t, w).d <= 1))
const isCardLine = (l: Line) => { const t = skeleton(lineText(l)); return WORDS.some(w => near(t, w).d <= 1) || /\d[\d\s]{8,}/.test(lineText(l)) }

interface Frame { turn: number; cx: number; cy: number; k: number; W: number; H: number } // ภาพที่ตัดมาอ่าน อยู่ตรงไหนของรูปเดิม
interface Spot { cx: number; cy: number; w: number; h: number; turn: number }
function toPhoto(x: number, y: number, f: Frame) {
  const u = (x - f.W / 2) * f.k, v = (y - f.H / 2) * f.k
  return { cx: f.cx + u * Math.cos(f.turn) - v * Math.sin(f.turn), cy: f.cy + u * Math.sin(f.turn) + v * Math.cos(f.turn) }
}
function spot(chars: readonly Char[], f: Frame): Spot | null {
  if (chars.length === 0) return null
  const x0 = Math.min(...chars.map(c => c.x0)), x1 = Math.max(...chars.map(c => c.x1)), y0 = Math.min(...chars.map(c => c.y0)), y1 = Math.max(...chars.map(c => c.y1)), tall = Math.max(8, y1 - y0)
  return { ...toPhoto((x0 + x1) / 2, (y0 + y1) / 2, f), w: (x1 - x0 + tall * 0.9) * f.k, h: tall * 1.9 * f.k, turn: f.turn }
}
/** ช่วงเลขยาวที่น่าจะเป็นเลขบัตร: อยู่บรรทัดเดียวกับป้าย หรือเป็นช่วงแรกจากด้านบน */
function idBox(lines: readonly Line[], f: Frame): Spot | null {
  let best: Char[] = [], top = 0
  for (const l of lines) {
    let run: Char[] = [], miss = 0
    const label = near(skeleton(lineText(l)), skeleton('เลขประจำตัว')).d <= 2 ? 3 : 0
    const end = () => {
      const t = run.map(c => c.c).join(''), n = t.replace(/\D/g, '').length, score = n < 9 || n > 15 ? 0 : 1 + label + (n === 13 ? 1 : 0) + (findIdNo([t]) ? 2 : 0) - (/\d-\d/.test(t) ? 1 : 0)
      if (score > top) { best = run; top = score }
      run = []; miss = 0
    }
    for (const c of l) { if (/\d/.test(c.c)) { run.push(c); miss = 0 } else if (run.length > 0) { if (c.c === ' ' || ++miss <= 1) run.push(c); else end() } }
    end()
  }
  while (best.length > 0 && !/\d/.test(best[best.length - 1].c)) best = best.slice(0, -1)
  return spot(best, f)
}
/** เติมขอบขาวรอบภาพเล็กๆ ; times > 1 = วางซ้ำเรียงกัน (เลข 1-2 หลักโดดๆ ตัวอ่านพลาดง่าย) */
function framed(g: Gray, times: number): Gray {
  const x = 40, y = 12, step = g.w + x, w = step * times + x, h = g.h + y * 2, data = new Uint8Array(w * h).fill(255)
  for (let k = 0; k < times; k++) for (let i = 0; i < g.h; i++) data.set(g.data.subarray(i * g.w, (i + 1) * g.w), (i + y) * w + x + k * step)
  return { w, h, data }
}

/** อ่านบัตร: หาด้านที่ตั้งตรง → ขยายเฉพาะตัวบัตร → อ่านซ้ำเฉพาะจุดที่ยังไม่แน่ใจ ; late() = ใช้เวลานานแล้ว ไม่ลองวิธีเพิ่ม */
export async function readIdCard(photo: Pix, ocr: Ocr, places: Places, late: () => boolean = () => false): Promise<CardRead> {
  const { w, h } = photo, whole = { cx: w / 2, cy: h / 2 }
  const turns = h > w * 1.05 ? [1, 3, 0, 2] : [0, 2, 1, 3]
  let lines: Line[] = [], turn = 0, score = 0, scale = 1
  for (const t of turns) {
    const [bw, bh] = t % 2 ? [h, w] : [w, h], outW = bw >= bh ? 1500 : 1500 * bw / bh
    const got = await ocr(cut(photo, { ...whole, w: bw, h: bh, turn: t * Math.PI / 2 }, outW), 'block'), n = marksOf(got).length
    if (n > score) { lines = got; turn = t; score = n; scale = bw / outW }
    if (score >= 3 || (score > 0 && late())) break
  }
  if (score === 0) return { idNo: '', address: '', doubt: [] }
  let idNo = findIdNo(lines.map(lineText)), addr = readAddress(lines, places)
  let from: Frame = { turn: turn * Math.PI / 2, cx: w / 2, cy: h / 2, k: scale, W: (turn % 2 ? h : w) / scale, H: (turn % 2 ? w : h) / scale }
  const rough = idBox(lines, from)
  let idAt: Spot | null = null

  // รอบสอง: เฉพาะตัวบัตร แก้เอียง ขยายให้ตัวหนังสือใหญ่พอ
  const good = lines.filter(isCardLine)
  const slopes = good.map(l => { const i = l.filter(c => /[ก-ฮ0-9]/.test(c.c)), a = i[0], b = i[i.length - 1]; return i.length > 6 && b.x1 - a.x0 > 200 ? Math.atan2(b.y1 - a.y1, b.x0 - a.x0) : null }).filter((v): v is number => v !== null).sort((a, b) => a - b)
  const lean = slopes.length ? slopes[Math.floor(slopes.length / 2)] : 0
  const ink = good.flatMap(l => l.filter(c => c.c !== ' '))
  const bx0 = Math.min(...ink.map(c => c.x0)), bx1 = Math.max(...ink.map(c => c.x1)), by0 = Math.min(...ink.map(c => c.y0)), by1 = Math.max(...ink.map(c => c.y1))
  const mid = toPhoto((bx0 + bx1) / 2, (by0 + by1) / 2, from), bw = (bx1 - bx0) * scale * 1.12, bh = (by1 - by0) * scale * 1.3
  for (const [mode, soft] of [['block', false], ['sparse', false], ['block', true]] as const) {
    const outW = Math.min(2000, bw * 2.2), box = { ...mid, w: bw, h: bh, turn: turn * Math.PI / 2 + lean }, frame: Frame = { ...box, k: bw / outW, W: outW, H: outW * bh / bw }
    const got = await ocr(cut(photo, box, outW, soft), mode)
    if (!idAt) idAt = idBox(got, frame)
    idNo ||= findIdNo(got.map(lineText))
    const a = readAddress(got, places)
    if (a && (!addr || (a.place?.off ?? 1) <= (addr.place?.off ?? 1))) { addr = a; from = frame }
    if ((idNo && addr?.place && addr.place.off < 0.15) || late()) break
  }

  /** ขยายเฉพาะจุด แล้วอ่านซ้ำด้วยตัวอ่านตัวเลข 2 แบบ */
  const digits = async (at: Spot | null) => {
    const out: string[] = []
    if (at) for (const soft of [false, true]) {
      const times = at.w / at.h < 1.7 ? 3 : 1, text = (await ocr(framed(cut(photo, at, Math.min(1400, at.w / at.h * 84), soft), times), 'digits')).map(lineText).join(' ').trim()
      const same = text.split(/\s+/), most = same.find(v => same.filter(x => x === v).length >= 2)
      out.push(times === 1 ? text : most ?? (/^(\d+)\1\1$/.exec(text)?.[1] ?? ''))
    }
    return out
  }
  const doubt: CardRead['doubt'] = []
  const again = (await digits(idAt ?? rough)).map(t => findIdNo([t])).filter(Boolean), votes = [idNo, ...again].filter(Boolean)
  const sureId = votes.find(v => votes.filter(x => x === v).length >= 2)
  if (votes.length > 0 && (!sureId || votes.some(v => v !== sureId))) doubt.push('id')
  idNo = sureId ?? again[0] ?? idNo
  if (!addr?.place) return { idNo, address: '', doubt }

  // บ้านเลขที่และเลขหมู่ไม่มีรายชื่อให้เทียบ จึงอ่านซ้ำเฉพาะตัวเลข
  const settle = (first: string, more: string[], ok: RegExp) => {
    const good2 = more.map(t => t.replace(/\s/g, '')).filter(t => ok.test(t)), all = [first, ...good2].filter(t => ok.test(t))
    const v = all.find(x => all.filter(y => y === x).length >= 2)
    if (!v || all.some(x => x !== v) || (first && !ok.test(first))) doubt.push('address')
    return v ?? good2[0] ?? (ok.test(first) ? first : '')
  }
  const first = addr.head.match(/^[^\sหซถต]*/)?.[0] ?? ''
  const reads = await digits(spot(addr.house, from)), dash = /^\d{1,5}-\d{1,5}(\/\d{1,4})?$/.test(first) // 45-47: ตัวอ่านตัวเลขไม่เห็นขีด จึงใช้ที่อ่านรอบแรก แล้วเทียบเฉพาะตัวเลข
  const house = dash ? first : settle(first, reads, /^\d{1,5}(\/\d{1,4})?$/)
  if (dash && (reads.length === 0 || reads.some(t => t.replace(/\s/g, '') !== first.replace('-', '')))) doubt.push('address')
  let rest = addr.head.slice(first.length).trim()
  if (addr.moo.length > 0) {
    const old = rest.match(/หมู่ที่ (\d+)/)?.[1] ?? '', moo = settle(old, await digits(spot(addr.moo, from)), /^\d{1,2}$/)
    if (moo && old) rest = rest.replace(/หมู่ที่ \d+/, `หมู่ที่ ${moo}`)
    else if (moo) rest = `หมู่ที่ ${moo}${rest.match(/\s(ซ|ถ).*$/)?.[0] ?? ''}`
  }
  if (/หมู่ที่(?! ?\d)/.test(rest)) { rest = rest.replace(/หมู่ที่ ?(?!\d)/, ''); doubt.push('address') } // เห็นคำว่าหมู่ แต่อ่านเลขไม่ออก
  if (rest.replace(/หมู่ที่ \d+/, '').trim()) doubt.push('address') // ซอย ถนน: อ่านครั้งเดียว ไม่มีรายชื่อให้เทียบ
  if (!house || addr.place.off > 0.12) doubt.push('address')
  return { idNo, address: [house, rest, addr.place.text].filter(Boolean).join(' '), doubt: Array.from(new Set(doubt)) }
}
