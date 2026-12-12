// ===== ร้านผังงานแต่ง: เก้าอี้รอบโต๊ะ + เลขที่นั่ง (ฟังก์ชันล้วน — ไม่มี import ตอนรัน ; ทดสอบด้วย tools/seat-tests/chairs.test.mjs) =====
// supabase-fix-14-seating-seatnumbers.sql (06/12/2569) บอส: "อันนี้เป็นโต๊ะ longtable ผมต้องการกำหนดเลขที่นั่งแต่ละที่นั่งเลยครับ"
//
// รหัสเก้าอี้ (ต้องตรงกับ seat_chair_keys() ในฐานข้อมูล และ chairKeys() สำเนาใน lib/seating.ts — ชุดทดสอบเทียบให้):
//   โต๊ะกลม      r1..rN เริ่มด้านบน วนตามเข็มนาฬิกา
//   สี่เหลี่ยมจัตุรัส ≥ 4 ที่  a = ด้านบน (ซ้าย→ขวา), b = ด้านขวา (บน→ล่าง), c = ด้านล่าง (ขวา→ซ้าย), d = ด้านซ้าย (ล่าง→บน) ; ด้านแรกๆ ได้เศษ
//   โต๊ะยาว (และจัตุรัส < 4 ที่)  a = ด้านยาวฝั่งบน (โต๊ะตั้ง = ฝั่งซ้าย) ได้ครึ่งปัดขึ้น, b = อีกฝั่ง ; เรียงตามแกนยาวจากซ้าย/บน
//   (e = หัวโต๊ะ สำรองไว้ ยังไม่ใช้)
// ตำแหน่งเก้าอี้ = จุดเดียวกับที่ ItemShape วาดมาตั้งแต่ fix-12 (พิกัดของชิ้น หน่วยเมตร จุดกึ่งกลางโต๊ะ = 0,0 ก่อนหมุน)
//   ยกเว้นโต๊ะ "เหลี่ยม · นั่งรอบโต๊ะ" ('square' ≥ 4 ที่) ที่กว้าง ≠ ยาว (08/12/2569 บอส: "เลือกรูปแบบการนั่งได้ ... หรือให้นั่งรอบโต๊ะ"):
//   เดิมแบ่งเก้าอี้ด้านละเท่าๆ กัน (โต๊ะยาวดูผิด) → ตอนนี้แบ่งตามความยาวของแต่ละด้าน (squareSideCounts) แล้วเรียงรหัส a1.. b1.. c1.. d1..
//   ลงตำแหน่งตามเข็มนาฬิกาจากด้านบน — ชุดรหัสเท่าเดิมทุกตัว (ฐานข้อมูลไม่ต้องแก้) ; side ของเก้าอี้ = ด้านจริงที่เก้าอี้วางอยู่
//   (รหัส b1 อาจอยู่ด้านบน) ; โต๊ะจัตุรัส (กว้าง = ยาว) ได้ผลเหมือนเดิมทุกตัว
// แขกจำเก้าอี้ด้วย "รหัสเก้าอี้" ไม่ใช่ด้วยเลข → เปลี่ยนรูปแบบเลข/เลขแรก/แก้เลขเอง แขกไม่หลุดที่ ;
//   ลดจำนวนที่นั่ง = เก้าอี้ท้ายๆ ของแต่ละฝั่งหายไป (ฐานข้อมูลถามก่อนล้างที่นั่งของแขกที่นั่งเก้าอี้นั้น)
// เลขของเก้าอี้ทุกตัวเก็บไว้ในผัง (seatno.labels) — ตัวแก้ผังคำนวณใหม่ทุกครั้งที่แก้ (syncDocSeatNo) ; หน้าอื่นอ่าน labels ตรงๆ
import type { LayoutDoc, LayoutItem, SeatNo, SeatNoScheme } from './seating'

export const CHAIRS_MAX = 60
/** รัศมีเก้าอี้ปกติ (เมตร) และระยะห่างจากขอบโต๊ะ — ค่าเดียวกับที่ ItemShape ใช้มาตั้งแต่ fix-12 */
export const CHAIR_R = 0.17
export const CHAIR_GAP = 0.22
/** โต๊ะที่ไม่ได้เปิดเลขที่นั่ง วาดเก้าอี้เฉพาะเมื่อที่นั่ง ≤ 24 (เหมือนเดิม) */
export const CHAIRS_PLAIN_MAX = 24
export const CHAIR_KEY_RE = /^[a-er][1-9][0-9]?$/
export const SEAT_LABEL_RE = /^[0-9A-Za-zก-ฮ][0-9A-Za-zก-ฮ.-]{0,7}$/
export const SEAT_PREFIX_RE = /^[A-Za-zก-ฮ0-9]{0,3}$/
export const SEATNO_SCHEMES: readonly SeatNoScheme[] = ['around', 'sides', 'oddeven']
export const SEATNO_SCHEME_LABEL: Record<SeatNoScheme, string> = {
  around: 'วนรอบโต๊ะ',
  sides: 'ฝั่งละชุด',
  oddeven: 'คี่-คู่ คนละฝั่ง',
}

type ChairItem = Pick<LayoutItem, 'w' | 'h'> & {
  id?: string; type?: string; shape?: string; seats?: number; seatno?: SeatNo; prefix?: string; num?: number; name?: string
}
export type ChairSide = 'a' | 'b' | 'c' | 'd' | 'r'
/** side = ด้านที่เก้าอี้วางอยู่จริง (ไม่ใช่อักษรแรกของรหัสเสมอไป — โต๊ะเหลี่ยมนั่งรอบโต๊ะที่ยาว) ; i = ลำดับในด้านนั้น เริ่ม 1 */
export interface ChairSlot { key: string; side: ChairSide; i: number; x: number; y: number }
export interface SeatNoConfig { scheme: SeatNoScheme; start: string; dir: 'cw' | 'ccw'; first: number; prefix?: string; manual?: Record<string, string> }

const COLL = new Intl.Collator('th', { numeric: true, sensitivity: 'base' })
/** เรียงเลขที่นั่ง/รหัสโต๊ะแบบมีตัวเลข: "2" < "10", "A2" < "A10" */
export function seatLabelCompare(a: string, b: string): number {
  return COLL.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0)
}

function r3(n: number): number {
  return Math.round(n * 1000) / 1000
}
function seatsOf(item: { seats?: number }): number {
  const n = item.seats ?? 0
  return Number.isInteger(n) ? n : Math.floor(n)
}

/** รหัสเก้าอี้ทั้งหมดของโต๊ะ (ลำดับ: ฝั่ง/ตัวที่) — ที่นั่งนอกช่วง 1–60 = [] */
export function chairKeys(shape: string | undefined, seats: number | undefined): string[] {
  const n = seats ?? 0
  if (!Number.isInteger(n) || n < 1 || n > CHAIRS_MAX) return []
  const out: string[] = []
  if (shape === 'round' || !shape) {
    for (let i = 1; i <= n; i++) out.push(`r${i}`)
    return out
  }
  if (shape === 'square' && n >= 4) {
    const sides = ['a', 'b', 'c', 'd']
    sides.forEach((s, k) => {
      const per = Math.floor(n / 4) + (k < n % 4 ? 1 : 0)
      for (let i = 1; i <= per; i++) out.push(`${s}${i}`)
    })
    return out
  }
  const top = Math.ceil(n / 2)
  for (let i = 1; i <= top; i++) out.push(`a${i}`)
  for (let i = 1; i <= n - top; i++) out.push(`b${i}`)
  return out
}

/**
 * จำนวนเก้าอี้ต่อด้าน [บน, ขวา, ล่าง, ซ้าย] ของโต๊ะ "เหลี่ยม · นั่งรอบโต๊ะ" ('square' ≥ 4 ที่) — 08/12/2569
 * แบ่งตามสัดส่วนความยาวด้าน ปัดแบบเศษมากสุด (เศษเท่ากัน = ด้านก่อน a → b → c → d)
 * กว้าง = ยาว → ⌊n/4⌋ ทุกด้าน + เศษให้ด้านแรกๆ = เหมือนเดิมทุกตัว (เดิม i % 4) ; โต๊ะยาว 2.4 × 0.9 ม. 10 ที่ = [4, 1, 4, 1]
 */
export function squareSideCounts(w: number, h: number, seats: number): [number, number, number, number] {
  const n = Math.max(0, Math.floor(seats))
  const lens = [w, h, w, h].map(v => (Number.isFinite(v) && v > 0 ? v : 0))
  const total = lens[0] + lens[1] + lens[2] + lens[3]
  const quota = lens.map(l => (total > 0 ? (n * l) / total : n / 4))
  const per = quota.map(q => Math.floor(q + 1e-9)) as [number, number, number, number]
  const rest = quota.map((q, s) => q - per[s])
  const order = [0, 1, 2, 3].sort((p, q) => (Math.abs(rest[p] - rest[q]) <= 1e-9 ? p - q : rest[q] - rest[p]))
  let left = n - (per[0] + per[1] + per[2] + per[3])
  for (let k = 0; left > 0; k++, left--) per[order[k % 4]]++
  return per
}

/** ตำแหน่งเก้าอี้ทุกตัวของโต๊ะ (พิกัดของชิ้น) — ไม่ใช่โต๊ะ / ที่นั่งนอกช่วง = [] */
export function chairSlots(item: ChairItem): ChairSlot[] {
  if (item.type !== undefined && item.type !== 'table') return []
  const seats = seatsOf(item)
  if (seats < 1 || seats > CHAIRS_MAX) return []
  const hw = item.w / 2
  const hh = item.h / 2
  const gap = CHAIR_GAP
  const out: ChairSlot[] = []
  if (item.shape === 'round' || !item.shape) {
    for (let i = 0; i < seats; i++) {
      const a = (i / seats) * Math.PI * 2 - Math.PI / 2
      out.push({ key: `r${i + 1}`, side: 'r', i: i + 1, x: r3(Math.cos(a) * (hw + gap)), y: r3(Math.sin(a) * (hh + gap)) })
    }
    return out
  }
  if (item.shape === 'square' && seats >= 4) {
    // เหลี่ยม · นั่งรอบโต๊ะ (08/12/2569): จำนวนต่อด้านตามความยาวด้าน ; รหัสตามลำดับฐานข้อมูลเรียงลงตำแหน่งตามเข็มนาฬิกา
    const per = squareSideCounts(item.w, item.h, seats)
    const keys = chairKeys('square', seats)
    const sides: [ChairSide, number, number, number, number][] = [
      ['a', -hw, -hh - gap, hw, -hh - gap], ['b', hw + gap, -hh, hw + gap, hh], ['c', hw, hh + gap, -hw, hh + gap], ['d', -hw - gap, hh, -hw - gap, -hh],
    ]
    let j = 0
    sides.forEach(([side, x0, y0, x1, y1], s) => {
      for (let k = 0; k < per[s]; k++) {
        const t = (k + 1) / (per[s] + 1)
        out.push({ key: keys[j++], side, i: k + 1, x: r3(x0 + (x1 - x0) * t), y: r3(y0 + (y1 - y0) * t) })
      }
    })
    return out
  }
  // โต๊ะยาว: สองข้างยาว (ฝั่ง a ได้เศษ)
  const long = item.w >= item.h
  const top = Math.ceil(seats / 2)
  const bottom = seats - top
  const len = long ? item.w : item.h
  const place = (n: number, sign: 1 | -1, side: ChairSide) => {
    for (let k = 0; k < n; k++) {
      const t = -len / 2 + (len * (k + 0.5)) / n
      out.push(long
        ? { key: `${side}${k + 1}`, side, i: k + 1, x: r3(t), y: r3(sign * (hh + gap)) }
        : { key: `${side}${k + 1}`, side, i: k + 1, x: r3(sign * (hw + gap)), y: r3(t) })
    }
  }
  place(top, -1, 'a')
  place(bottom, 1, 'b')
  return out
}

/** รัศมีเก้าอี้ (เมตร): ปกติ 0.17 ; โต๊ะที่เก้าอี้แน่นจะเล็กลงไม่ให้ทับกัน (ไม่ต่ำกว่า 0.05) */
export function chairRadius(item: ChairItem): number {
  const seats = seatsOf(item)
  if (seats < 1) return CHAIR_R
  const hw = item.w / 2
  const hh = item.h / 2
  let spacing: number
  if (item.shape === 'round' || !item.shape) spacing = (2 * Math.PI * Math.min(hw + CHAIR_GAP, hh + CHAIR_GAP)) / seats
  else if (item.shape === 'square' && seats >= 4) {
    // ด้านที่เก้าอี้แน่นสุด (ความยาวด้าน ÷ จำนวนเก้าอี้ด้านนั้น) — กว้าง = ยาว ได้ค่าเดิม (ด้าน ÷ ⌈n/4⌉)
    const per = squareSideCounts(item.w, item.h, seats)
    spacing = Infinity
    per.forEach((c, s) => {
      if (c > 0) spacing = Math.min(spacing, (s % 2 === 0 ? item.w : item.h) / c)
    })
  } else spacing = (item.w >= item.h ? item.w : item.h) / Math.ceil(seats / 2)
  return Math.max(0.05, Math.min(CHAIR_R, r3(spacing * 0.42)))
}

/** โต๊ะนี้เปิดเลขที่นั่งไหม */
export function hasSeatNumbers(item: { type?: string; seatno?: SeatNo | null } | null | undefined): boolean {
  return !!item && (item.type === undefined || item.type === 'table') && !!item.seatno && typeof item.seatno.labels === 'object' && item.seatno.labels !== null
}

/** รูปแบบเลขที่ใช้ได้กับรูปทรงนี้ (ฝั่งละชุด/คี่-คู่ = โต๊ะยาวเท่านั้น — ตรงกับฐานข้อมูล) */
export function schemesFor(shape: string | undefined): SeatNoScheme[] {
  return shape === 'rect' ? [...SEATNO_SCHEMES] : ['around']
}

/** รหัสเก้าอี้เรียงรอบโต๊ะตามเข็มนาฬิกา (บนจอ ; หมุนโต๊ะแล้วยังตามเข็มเหมือนเดิม) — จุดเริ่มของวงไม่สำคัญ */
export function perimeterKeys(item: ChairItem): string[] {
  return chairSlots(item)
    .map(s => ({ k: s.key, a: Math.atan2(s.y, s.x) }))
    .sort((p, q) => p.a - q.a || (p.k < q.k ? -1 : 1))
    .map(p => p.k)
}

function sideKeys(keys: readonly string[], side: string): string[] {
  return keys.filter(k => k[0] === side).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
}

/** เก้าอี้เริ่มต้นที่ใช้จริง: วนรอบโต๊ะ = ตัวที่เลือก ; ฝั่งละชุด/คี่-คู่ = ปลายฝั่งที่ใกล้ตัวที่เลือกที่สุด (มุมโต๊ะ) */
export function normalizeStart(item: ChairItem, scheme: SeatNoScheme, start: string): string {
  const keys = chairKeys(item.shape, item.seats)
  if (keys.length === 0) return start
  const s = keys.includes(start) ? start : keys[0]
  if (scheme === 'around') return s
  const side = s[0] === 'b' ? 'b' : 'a'
  const list = sideKeys(keys, side)
  if (list.length === 0) return keys[0]
  const idx = Number(s.slice(1))
  return idx <= Math.ceil(list.length / 2) ? list[0] : list[list.length - 1]
}

/** ลำดับการให้เลข: [รหัสเก้าอี้, ลำดับที่ (0 = เลขแรก)] */
function numberingOrder(item: ChairItem, cfg: SeatNoConfig): [string, number][] {
  const keys = chairKeys(item.shape, item.seats)
  if (keys.length === 0) return []
  const scheme = schemesFor(item.shape).includes(cfg.scheme) ? cfg.scheme : 'around'
  const start = normalizeStart(item, scheme, cfg.start)
  const out: [string, number][] = []
  if (scheme === 'around') {
    const cyc = perimeterKeys(item)
    const n = cyc.length
    const s = Math.max(0, cyc.indexOf(start))
    for (let j = 0; j < n; j++) out.push([cyc[cfg.dir === 'ccw' ? (s - j + n * 2) % n : (s + j) % n], j])
    return out
  }
  const startSide = start[0] === 'b' ? 'b' : 'a'
  const S0 = sideKeys(keys, startSide)
  const O0 = sideKeys(keys, startSide === 'a' ? 'b' : 'a')
  const asc = start === S0[0]
  const S = asc ? S0 : S0.slice().reverse()
  const O = asc ? O0 : O0.slice().reverse()
  let n = 0
  if (scheme === 'sides') {
    for (const k of S) out.push([k, n++])
    for (const k of O) out.push([k, n++])
    return out
  }
  // คี่-คู่ คนละฝั่ง: ฝั่งเริ่มได้เลขแรก ฝั่งตรงข้ามได้เลขถัดไป เป็นคู่หันหน้าเข้าหากัน ; ฝั่งที่ยาวกว่าได้เลขท้ายสุด
  for (let k = 0; k < Math.max(S.length, O.length); k++) {
    if (k < S.length) out.push([S[k], n++])
    if (k < O.length) out.push([O[k], n++])
  }
  return out
}

/** เลขของเก้าอี้ทุกตัวตามรูปแบบ + เลขที่แก้เอง */
export function generateLabels(item: ChairItem, cfg: SeatNoConfig): Record<string, string> {
  const out: Record<string, string> = {}
  const prefix = cfg.prefix ?? ''
  for (const [k, j] of numberingOrder(item, cfg)) out[k] = `${prefix}${cfg.first + j}`
  if (cfg.manual) for (const [k, v] of Object.entries(cfg.manual)) if (k in out) out[k] = v
  return out
}

/** เลขที่นั่งเริ่มต้นเมื่อเพิ่งเปิด: โต๊ะยาว = ฝั่งละชุด เริ่มมุมแรก ; อื่นๆ = วนรอบโต๊ะ ตามเข็ม เริ่มตัวแรก */
export function defaultSeatNo(item: ChairItem, first = 1): SeatNo | null {
  const keys = chairKeys(item.shape, item.seats)
  if (keys.length === 0) return null
  const scheme: SeatNoScheme = item.shape === 'rect' ? 'sides' : 'around'
  const cfg: SeatNoConfig = { scheme, start: keys[0], dir: 'cw', first: clampFirst(first) }
  return { ...cfg, labels: generateLabels(item, cfg) }
}

function clampFirst(n: number): number {
  return Number.isFinite(n) ? Math.min(9999, Math.max(0, Math.round(n))) : 1
}

function sameLabels(a: Record<string, string> | undefined, b: Record<string, string> | undefined): boolean {
  const ka = Object.keys(a ?? {})
  const kb = Object.keys(b ?? {})
  return ka.length === kb.length && ka.every(k => (a as Record<string, string>)[k] === (b ?? {})[k])
}

/**
 * ทำเลขที่นั่งของโต๊ะให้ตรงกับรูปทรง/จำนวนที่นั่ง/รูปแบบปัจจุบัน (ตัวแก้ผังเรียกทุก commit)
 * ไม่มีอะไรเปลี่ยน = คืนชิ้นเดิม (ตัวเดียวกัน — memo ของ ItemShape ไม่หลุด)
 */
export function syncSeatNo<T extends ChairItem>(item: T): T {
  const sn = item.seatno
  if (!sn || (item.type !== undefined && item.type !== 'table')) return item
  const keys = chairKeys(item.shape, item.seats)
  if (keys.length === 0) return item
  const scheme: SeatNoScheme = schemesFor(item.shape).includes(sn.scheme) ? sn.scheme : 'around'
  const start = normalizeStart(item, scheme, sn.start)
  const dir: 'cw' | 'ccw' = sn.dir === 'ccw' ? 'ccw' : 'cw'
  const first = clampFirst(sn.first)
  const manualEntries = Object.entries(sn.manual ?? {}).filter(([k, v]) => keys.includes(k) && SEAT_LABEL_RE.test(v))
  const manual = manualEntries.length > 0 ? Object.fromEntries(manualEntries) : undefined
  const prefix = sn.prefix && SEAT_PREFIX_RE.test(sn.prefix) ? sn.prefix : undefined
  const cfg: SeatNoConfig = { scheme, start, dir, first, ...(prefix ? { prefix } : {}), ...(manual ? { manual } : {}) }
  const labels = generateLabels(item, cfg)
  if (sn.scheme === scheme && sn.start === start && sn.dir === dir && sn.first === first && (sn.prefix || undefined) === prefix
      && sameLabels(sn.manual, manual) && sameLabels(sn.labels, labels)) return item
  return { ...item, seatno: { ...cfg, labels } }
}

/** ทุกโต๊ะในผัง — ไม่มีอะไรเปลี่ยน = คืนผังเดิม (ตัวเดียวกัน) */
export function syncDocSeatNo(doc: LayoutDoc): LayoutDoc {
  let changed = false
  const items = doc.items.map(it => {
    if (!it.seatno) return it
    const next = syncSeatNo(it)
    if (next !== it) changed = true
    return next
  })
  return changed ? { ...doc, items } : doc
}

/** เลขของเก้าอี้ 1 ตัว (ไม่มี = null) */
export function seatLabel(item: { seatno?: SeatNo | null } | null | undefined, key: string): string | null {
  const v = item?.seatno?.labels?.[key]
  return typeof v === 'string' ? v : null
}

/** รหัสเก้าอี้เรียงตามเลข (1, 2, … 10) */
export function chairsInLabelOrder(item: { seatno?: SeatNo | null }): string[] {
  const lab = item.seatno?.labels ?? {}
  return Object.keys(lab).sort((a, b) => seatLabelCompare(lab[a], lab[b]) || (a < b ? -1 : 1))
}

/** เลขที่ซ้ำกันในโต๊ะ (ไม่สนตัวพิมพ์เล็ก/ใหญ่) — ใช้ขีดแดงในตัวแก้ผัง */
export function duplicateLabels(item: { seatno?: SeatNo | null }): string[] {
  const seen = new Map<string, number>()
  for (const v of Object.values(item.seatno?.labels ?? {})) seen.set(v.toUpperCase(), (seen.get(v.toUpperCase()) ?? 0) + 1)
  return Array.from(seen.entries()).filter(([, n]) => n > 1).map(([v]) => v).sort(seatLabelCompare)
}

/** ข้อความเลขที่นั่ง: ["5","6","7","8"] → "5–8" ; ["1","3","5"] → "1, 3, 5" ; ["A1","A2","B7"] → "A1–A2, B7" */
export function formatSeatLabels(labels: readonly string[]): string {
  const list = Array.from(new Set(labels.filter(l => typeof l === 'string' && l !== ''))).sort(seatLabelCompare)
  const parts: string[] = []
  const NUM = /^(.*?)(\d+)$/
  let i = 0
  while (i < list.length) {
    let j = i
    for (;;) {
      if (j + 1 >= list.length) break
      const p = NUM.exec(list[j])
      const q = NUM.exec(list[j + 1])
      if (!p || !q || p[1] !== q[1] || Number(q[2]) !== Number(p[2]) + 1) break
      j++
    }
    parts.push(j > i ? `${list[i]}–${list[j]}` : list[i])
    i = j + 1
  }
  return parts.join(', ')
}

/** ข้อความเลขที่นั่งของรหัสเก้าอี้ชุดหนึ่งที่โต๊ะนี้ (รหัสที่ไม่มีเลขแล้วถูกข้าม) — ไม่มี = '' */
export function chairsText(item: { seatno?: SeatNo | null } | null | undefined, keys: readonly string[] | null | undefined): string {
  if (!item || !keys || keys.length === 0) return ''
  return formatSeatLabels(keys.map(k => seatLabel(item, k)).filter((v): v is string => v !== null))
}

/**
 * 09/12/2569 เก้าอี้ที่กลุ่มนี้ "ใช้อยู่จริง" ตามจำนวนที่นั่งที่ใช้ตอนนี้ (need = partyNeed) — ตรงกับ seat_assign ใน fix-19
 * - ใช้ที่นั่ง N ที่ = N ตัวแรกตามลำดับที่เลือกไว้ ; ตัวที่เกิน (คนน้อยลงทีหลัง: ตอบรับลดคน/เช็คอินมาไม่ครบ/เด็กไม่นับที่นั่ง)
 *   = "สำรอง" แสดงเป็นเก้าอี้ว่าง คนอื่นเลือกได้ (เซิร์ฟเวอร์ถอดออกจากกลุ่มนี้ให้เอง) ; ยังไม่มีใครเลือก + คนกลับมาครบ = เป็นของเขาเหมือนเดิม
 * - ไม่ใช้ที่นั่ง (need ≤ 0: ตอบไม่มา/รอตรวจ) = ทุกตัวที่ยังถือไว้ (ผู้เรียกนับเป็นว่างอยู่แล้ว — แบบเดิม)
 */
export function heldChairs(item: { seatno?: SeatNo | null } | null | undefined, keys: readonly string[] | null | undefined, need: number): string[] {
  if (!item || !keys) return []
  return validChairs(item, need >= 1 ? keys.slice(0, need) : keys)
}

/** เก้าอี้สำรองของกลุ่ม (เลือกไว้เกินจำนวนที่ใช้ตอนนี้) — ไม่ใช้ที่นั่ง/ไม่เกิน = [] */
export function spareChairs(item: { seatno?: SeatNo | null } | null | undefined, keys: readonly string[] | null | undefined, need: number): string[] {
  if (!item || !keys || need < 1) return []
  return validChairs(item, keys.slice(need))
}

/** รหัสเก้าอี้ที่ยังมีเลขอยู่จริงในโต๊ะนี้ */
export function validChairs(item: { seatno?: SeatNo | null } | null | undefined, keys: readonly string[] | null | undefined): string[] {
  if (!item || !keys) return []
  return keys.filter(k => seatLabel(item, k) !== null)
}

function codeOf(t: ChairItem): string {
  return t.num !== undefined && t.num !== null ? `${t.prefix ?? ''}${t.num}` : (t.name ?? '')
}

/**
 * เลขแรกที่แนะนำ ("ต่อจากโต๊ะก่อนหน้า"): โต๊ะที่เปิดเลขที่นั่งซึ่งรหัสมาก่อนโต๊ะนี้ตัวสุดท้าย → เลขมากสุดที่ขึ้นต้นด้วย prefix เดียวกัน + 1
 * ไม่มีโต๊ะก่อนหน้า = 1 (เช่น โต๊ะยาว L1 ได้ 1–18 → L2 แนะนำ 19)
 */
export function nextFirstNumber(doc: Pick<LayoutDoc, 'items'>, item: ChairItem, prefix = ''): number {
  const code = codeOf(item)
  const before = doc.items
    .filter(t => t.type === 'table' && t.id !== item.id && hasSeatNumbers(t) && seatLabelCompare(codeOf(t), code) < 0)
    .sort((a, b) => seatLabelCompare(codeOf(a), codeOf(b)))
  const prev = before[before.length - 1]
  if (!prev) return 1
  let max = -1
  for (const v of Object.values(prev.seatno?.labels ?? {})) {
    if (!v.startsWith(prefix)) continue
    const rest = v.slice(prefix.length)
    if (/^\d+$/.test(rest)) max = Math.max(max, Number(rest))
  }
  return max >= 0 ? Math.min(9999, max + 1) : 1
}

/**
 * ลำดับ "นั่งติดกัน" ของโต๊ะ: คี่-คู่ = ตามเลข (1-2 หันหน้าเข้าหากัน, 3-4 ถัดไป) ; อื่นๆ = รอบโต๊ะตามเข็ม เริ่มที่เลขน้อยสุด (เป็นวง)
 */
function adjacency(item: ChairItem): { keys: string[]; cyclic: boolean } {
  if (item.seatno?.scheme === 'oddeven' && hasSeatNumbers(item)) return { keys: chairsInLabelOrder(item), cyclic: false }
  const cyc = perimeterKeys(item)
  const lab = item.seatno?.labels
  let s = 0
  if (lab) {
    cyc.forEach((k, i) => {
      if (lab[k] !== undefined && lab[cyc[s]] !== undefined && seatLabelCompare(lab[k], lab[cyc[s]]) < 0) s = i
    })
  }
  return { keys: [...cyc.slice(s), ...cyc.slice(0, s)], cyclic: true }
}

/**
 * เสนอเก้าอี้ว่าง n ตัวที่นั่งติดกัน (ไม่ซ้ำกับ taken) — เลือกช่วงว่างแรกที่พอ (เลขน้อยก่อน) ;
 * ไม่มีช่วงไหนพอ = เอาจากช่วงยาวสุดก่อน ; ว่างไม่พอ = ได้เท่าที่ว่าง ; ผลเหมือนเดิมทุกครั้ง
 */
export function suggestChairs(item: ChairItem, taken: ReadonlySet<string>, n: number): string[] {
  if (!(n > 0)) return []
  const { keys, cyclic } = adjacency(item)
  const N = keys.length
  if (N === 0) return []
  const free = keys.map(k => !taken.has(k))
  const freeCount = free.filter(Boolean).length
  if (freeCount === 0) return []
  if (freeCount === N) return keys.slice(0, Math.min(n, N))
  const runs: { start: number; keys: string[] }[] = []
  let cur: { start: number; keys: string[] } | null = null
  for (let i = 0; i < N; i++) {
    if (free[i]) {
      if (!cur) cur = { start: i, keys: [] }
      cur.keys.push(keys[i])
    } else if (cur) {
      runs.push(cur)
      cur = null
    }
  }
  if (cur) runs.push(cur)
  const fit = runs.find(r => r.keys.length >= n)
  if (fit) return fit.keys.slice(0, n)
  // วนรอบโต๊ะ: ช่วงท้าย + ช่วงแรก ต่อกันเป็นช่วงเดียว
  let all = runs
  if (cyclic && runs.length >= 2 && free[0] && free[N - 1]) {
    const last = runs[runs.length - 1]
    const merged = { start: last.start, keys: [...last.keys, ...runs[0].keys] }
    if (merged.keys.length >= n) return merged.keys.slice(0, n)
    all = [merged, ...runs.slice(1, -1)]
  }
  const out: string[] = []
  for (const r of all.slice().sort((a, b) => b.keys.length - a.keys.length || a.start - b.start)) {
    for (const k of r.keys) if (out.length < n) out.push(k)
  }
  return out
}

/**
 * 09/12/2569 แตะเก้าอี้ในผัง 3 มิติของหน้าต่างเลือกโต๊ะ (บอส: "กดเลือกตามที่นั่งได้เลย") — เก้าอี้ว่าง n ตัวที่นั่งติดกัน "เริ่มที่ตัวที่แตะ"
 * - เดินจากตัวที่แตะไปทางเพื่อนบ้านที่เลขมากกว่า (ลำดับติดกันเดียวกับ suggestChairs) จนเจอเก้าอี้ไม่ว่าง
 * - ข้างหน้าไม่พอ = ถอยกลับในช่วงว่างเดียวกัน (ยังติดกัน และยังมีตัวที่แตะ) ; ช่วงว่างทั้งช่วงไม่พอ = ทั้งช่วง + ที่เหลือตาม suggestChairs
 *   (ที่ว่างอื่นของโต๊ะเดียวกัน — ไม่ทับใคร) ; ว่างทั้งโต๊ะไม่พอ = ได้เท่าที่ว่าง (ผู้เรียกแจ้ง "ที่นั่งไม่พอ")
 * - ตัวที่แตะไม่ว่าง / ไม่มีในโต๊ะ = suggestChairs แบบเดิม ; ผลเหมือนเดิมทุกครั้ง
 */
export function suggestChairsFrom(item: ChairItem, taken: ReadonlySet<string>, start: string, n: number): string[] {
  if (!(n > 0)) return []
  const { keys, cyclic } = adjacency(item)
  const N = keys.length
  const s = keys.indexOf(start)
  if (s < 0 || taken.has(start)) return suggestChairs(item, taken, n)
  const lab = item.seatno?.labels ?? {}
  const at = (i: number): string | undefined => (cyclic ? keys[((i % N) + N) % N] : i >= 0 && i < N ? keys[i] : undefined)
  const higher = (k: string | undefined): boolean =>
    k !== undefined && lab[k] !== undefined && lab[start] !== undefined && seatLabelCompare(lab[k], lab[start]) > 0
  const d = higher(at(s + 1)) ? 1 : higher(at(s - 1)) ? -1 : 1
  const free = (k: string | undefined): k is string => k !== undefined && !taken.has(k)
  const fwd: string[] = [start]
  for (let i = 1; i < N; i++) {
    const k = at(s + d * i)
    if (!free(k)) break
    fwd.push(k)
  }
  if (fwd.length >= n) return fwd.slice(0, n)
  const back: string[] = []
  for (let i = 1; fwd.length + back.length < N; i++) {
    const k = at(s - d * i)
    if (!free(k)) break
    back.push(k)
  }
  const run = [...back.reverse(), ...fwd]
  if (run.length >= n) return run.slice(run.length - n)
  const rest = suggestChairs(item, new Set([...Array.from(taken), ...run]), n - run.length)
  return [...run, ...rest]
}

/** รหัสเก้าอี้ชุดนี้นั่งติดกันเป็นช่วงเดียวไหม (ลำดับติดกันเดียวกับ suggestChairs) — 0–1 ตัว = ติดกัน ; รหัสที่ไม่มีในโต๊ะ = ไม่ติด */
export function chairsContiguous(item: ChairItem, list: readonly string[]): boolean {
  const ks = Array.from(new Set(list))
  if (ks.length <= 1) return true
  const { keys, cyclic } = adjacency(item)
  const N = keys.length
  const pos = new Set<number>()
  for (const k of ks) {
    const i = keys.indexOf(k)
    if (i < 0) return false
    pos.add(i)
  }
  if (pos.size === N) return true
  let starts = 0
  pos.forEach(i => {
    const prev = i > 0 ? pos.has(i - 1) : cyclic && pos.has(N - 1)
    if (!prev) starts++
  })
  return starts === 1
}

/**
 * วางที่นั่งให้แขกหลายกลุ่มที่โต๊ะเดียว (ลากลงโต๊ะ / จัดทั้งกลุ่ม / ให้ระบบจัดให้ / ปุ่ม "เรียงให้อัตโนมัติ")
 * rows เรียงตามลำดับที่ต้องการ ; keep = กลุ่มที่นั่งอยู่แล้วและไม่ย้าย (กันเก้าอี้ของเขาไว้) ; คืน id → รหัสเก้าอี้ (เฉพาะแถวที่ไม่ keep)
 */
export function planChairs(
  item: ChairItem,
  rows: readonly { id: string; need: number; chairs?: readonly string[] | null; keep?: boolean }[],
): Map<string, string[]> {
  const taken = new Set<string>()
  for (const r of rows) if (r.keep) for (const k of validChairs(item, r.chairs)) taken.add(k)
  const out = new Map<string, string[]>()
  for (const r of rows) {
    if (r.keep) continue
    const pick = suggestChairs(item, taken, Math.max(0, Math.floor(r.need)))
    for (const k of pick) taken.add(k)
    out.set(r.id, pick)
  }
  return out
}

// ===== 12/12/2569 (ผลตรวจรอบ 3) แก้จำนวนที่นั่ง/รูปทรง/ขนาดโต๊ะที่เปิดเลขที่นั่ง → เลขของเก้าอี้ที่ยังอยู่เปลี่ยนเงียบๆ =====
// แขกจำเก้าอี้ด้วยรหัส (b1) — รหัสไม่หาย ฐานข้อมูลจึงไม่ถาม แต่เลขถูกคำนวณใหม่ทั้งโต๊ะ (โต๊ะยาว 10 → 12 ที่: b1 เลข 6 → 7)
// = QR/หน้าค้นหาของแขกขึ้นเลขใหม่ ไม่ตรงกับที่บอกไว้/ป้ายที่พิมพ์ ; ตัวแก้ผังไม่บอกอะไรเลย
// ตอนนี้: ตัวแก้ผังเทียบก่อน/หลังทุกครั้งที่แก้ (seatRelabels) → แถบเตือนบอกเลขเดิม → เลขใหม่ + ปุ่ม "คงเลขเดิม" (keepSeatLabels)
// ไม่แตะรหัสเก้าอี้ที่แขกเลือกไว้ ; คงเลขเดิม = ใส่เป็น "เลขที่แก้เอง" (เห็นในแผงเลขที่นั่ง ล้างกลับเป็นอัตโนมัติได้)

export interface SeatLabelChange { key: string; from: string; to: string }

/** เก้าอี้ที่ยังอยู่ (รหัสเดิม) แต่เลขต่างกันระหว่างโต๊ะ 2 สถานะ — เรียงตามเลขเดิม */
export function seatLabelChanges(before: { seatno?: SeatNo | null }, after: { seatno?: SeatNo | null }): SeatLabelChange[] {
  const a = before.seatno?.labels
  const b = after.seatno?.labels
  if (!a || !b) return []
  return Object.keys(b)
    .filter(k => Object.prototype.hasOwnProperty.call(a, k) && a[k] !== b[k])
    .map(k => ({ key: k, from: a[k], to: b[k] }))
    .sort((p, q) => seatLabelCompare(p.from, q.from) || (p.key < q.key ? -1 : 1))
}

/**
 * โต๊ะที่เลขของเก้าอี้เดิมเปลี่ยนเพราะ "รูปร่าง" ของโต๊ะเปลี่ยน (จำนวนที่นั่ง/รูปทรง/กว้าง/ยาว) — เทียบผังก่อน/หลังแก้ 1 ครั้ง
 * after ต้องผ่าน syncSeatNo แล้ว (เลขตามรูปร่างใหม่) ; ตั้งเลขในแผงเลขที่นั่งเอง (รูปร่างไม่เปลี่ยน) = ไม่นับ (เห็นเลขบนจออยู่แล้ว)
 */
export function seatRelabels(before: readonly ChairItem[], after: readonly ChairItem[]): { id: string; changes: SeatLabelChange[] }[] {
  const prev = new Map<string, ChairItem>()
  for (const it of before) if (it.id && hasSeatNumbers(it)) prev.set(it.id, it)
  const out: { id: string; changes: SeatLabelChange[] }[] = []
  for (const it of after) {
    if (!it.id || !hasSeatNumbers(it)) continue
    const old = prev.get(it.id)
    if (!old) continue
    if (!seatShapeChanged(old, it)) continue
    const changes = seatLabelChanges(old, it)
    if (changes.length > 0) out.push({ id: it.id, changes })
  }
  return out
}

/**
 * "คงเลขเดิม": เก้าอี้ที่ยังอยู่ได้เลขเดิม (จาก before) ; เก้าอี้ใหม่ได้เลขอัตโนมัติถ้าไม่ซ้ำ ไม่งั้นเลขถัดจากเลขมากสุด (อักษรนำหน้าเดิม)
 * ใส่เป็นเลขที่แก้เอง (manual) เฉพาะตัวที่ต่างจากเลขอัตโนมัติ ; ผลมีเลขครบทุกเก้าอี้ ไม่ซ้ำ รูปแบบถูก — ทำไม่ได้ = null
 * รหัสเก้าอี้/แขกไม่ถูกแตะ — เปลี่ยนแค่เลขบนเก้าอี้
 */
export function keepSeatLabels<T extends ChairItem>(before: { seatno?: SeatNo | null }, after: T): T | null {
  const old = before.seatno?.labels
  const sn = after.seatno
  if (!old || !sn || !hasSeatNumbers(after)) return null
  const keys = chairKeys(after.shape, after.seats)
  if (keys.length === 0) return null
  const prefix = sn.prefix ?? ''
  const auto = generateLabels(after, { scheme: sn.scheme, start: sn.start, dir: sn.dir, first: sn.first, ...(sn.prefix ? { prefix: sn.prefix } : {}) })
  const want: Record<string, string> = {}
  const used = new Set<string>()
  for (const k of keys) {
    if (!Object.prototype.hasOwnProperty.call(old, k)) continue
    want[k] = old[k]
    used.add(old[k].toUpperCase())
  }
  let next = 0
  used.forEach(v => {
    const rest = v.slice(prefix.length)
    if (v.startsWith(prefix.toUpperCase()) && /^\d+$/.test(rest)) next = Math.max(next, Number(rest))
  })
  for (const k of keys) {
    if (k in want) continue
    let v = sn.labels[k] ?? auto[k]
    if (!v || used.has(v.toUpperCase())) {
      do { v = `${prefix}${++next}` } while (used.has(v.toUpperCase()))
    }
    want[k] = v
    used.add(v.toUpperCase())
  }
  if (keys.some(k => !SEAT_LABEL_RE.test(want[k])) || used.size !== keys.length) return null
  const manualEntries = keys.filter(k => want[k] !== auto[k]).map(k => [k, want[k]] as [string, string])
  const { manual: _drop, ...rest } = sn
  void _drop
  const res = syncSeatNo({ ...after, seatno: { ...rest, ...(manualEntries.length > 0 ? { manual: Object.fromEntries(manualEntries) } : {}), labels: want } })
  return res.seatno && sameLabels(res.seatno.labels, want) ? res : null
}

/** รูปร่างโต๊ะที่มีผลต่อเลขอัตโนมัติเปลี่ยนไหม (จำนวนที่นั่ง/รูปทรง/กว้าง/ยาว) */
export function seatShapeChanged(a: ChairItem, b: ChairItem): boolean {
  return !(seatsOf(a) === seatsOf(b) && (a.shape ?? 'round') === (b.shape ?? 'round') && a.w === b.w && a.h === b.h)
}

/**
 * 12/12/2569 (ผลตรวจรอบ 3 รอบทวน) "ใช้เลขใหม่" ตอนเลขซ้ำ: เลขที่แก้เอง (manual — รวมที่ได้จาก "คงเลขเดิม") ไม่ขยับตามจำนวนที่นั่ง
 *   แต่เลขอัตโนมัติขยับ → เพิ่มที่นั่งทีหลังแล้วชนกัน (คงเลขเดิมที่ 12 ที่ → เพิ่มเป็น 14 ที่: a7 ได้ 7 ซ้ำกับ b2 ที่คงไว้ = 7)
 *   = ผังบันทึกไม่ได้ทั้งผัง ; เดิมปุ่ม "ใช้เลขใหม่" แค่ปิดแถบ เลขซ้ำยังอยู่
 * ตอนนี้: ตัดเลขที่แก้เองเฉพาะตัวที่ชนกัน (ให้กลับเป็นเลขอัตโนมัติ) ทำซ้ำจนไม่ซ้ำ — เลขอัตโนมัติไม่ซ้ำกันเองเสมอ จึงจบเสมอ
 *   เลขที่แก้เองที่ไม่ชนใคร (เช่น "V1") คงไว้ ; ไม่มีเลขซ้ำ = คืนชิ้นเดิม ; รหัสเก้าอี้/แขกไม่ถูกแตะ
 */
export function autoLabelsForClashes<T extends ChairItem>(item: T): T {
  let cur = syncSeatNo(item)
  for (let guard = 0; guard <= CHAIRS_MAX; guard++) {
    const sn = cur.seatno
    if (!sn || !sn.manual || !hasSeatNumbers(cur)) return cur
    const dups = new Set(duplicateLabels(cur).map(v => v.toUpperCase()))
    if (dups.size === 0) return cur
    const labels = sn.labels
    const keep = Object.entries(sn.manual).filter(([k]) => !dups.has(String(labels[k] ?? '').toUpperCase()))
    if (keep.length === Object.keys(sn.manual).length) return cur
    const { manual: _drop, ...rest } = sn
    void _drop
    cur = syncSeatNo({ ...cur, seatno: { ...rest, ...(keep.length > 0 ? { manual: Object.fromEntries(keep) } : {}) } })
  }
  return cur
}
