// ===== แท็บวางแผนงาน: อ่านค่าทีละช่อง (ข้อความ / ใช่-ไม่ / เงิน / จำนวนเต็ม / เวลา / วันที่ / เบอร์โทร / เว็บไซต์) =====
// ฟังก์ชันล้วน (ไม่แตะ window/document) — import ตอนรันเฉพาะ ../contract ซึ่งเป็นไฟล์ล้วนเหมือนกัน
// ใช้ร่วมกันโดย หน้าต่าง "นำเข้าจากชีต" (planImportParse.ts) และหน้าต่างเวนเดอร์ (vendors/VendorDialog.tsx)
// ทดสอบด้วย tools/seat-tests/plan-import.test.mjs และ plan-vendors.test.mjs
//
// กติกาเงิน: ไม่ปัดเงียบๆ — ทศนิยมเกิน 2 ตำแหน่ง (ที่ไม่ใช่ 0 ต่อท้าย) = ผิด ; ติดลบ = ผิด ; เกิน ฿100,000,000 = ผิด
// กติกาปี: ≥ 2400 = พ.ศ. (−543) ; ปี 2 หลัก = ลองทั้ง พ.ศ. 25xx และ ค.ศ. 20xx แล้วเลือกตัวที่อยู่ในช่วง ปีงาน −3 … +2
import { PLAN_MAX_MONEY, planTimeKey } from '../contract'

/** ผลอ่านหนึ่งช่อง: value = null คือช่องว่าง ; error = ข้อความไทยพร้อมแสดง (ไม่ใส่ชื่อช่อง — ผู้เรียกเติมเอง) */
export interface PlanCell<T> {
  value: T | null
  error: string | null
}

const ok = <T>(value: T | null): PlanCell<T> => ({ value, error: null })
const bad = <T>(error: string): PlanCell<T> => ({ value: null, error })

// ช่องว่างแบบพิเศษจากการคัดลอก (NBSP / zero-width / ช่องว่างเต็มความกว้าง) — สร้างจากรหัสอักขระ ไม่ใส่ตัวอักษรตรงๆ ในซอร์ส
const WIDE_SPACE_RE = new RegExp(
  '[' +
    String.fromCharCode(0x00a0, 0x1680, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff) +
    String.fromCharCode(0x2000) + '-' + String.fromCharCode(0x200b) +
    ']',
  'g',
)

/** เลขไทย ๐-๙ → 0-9 */
export function planThaiDigits(s: string): string {
  return s.replace(/[๐-๙]/g, ch => String(ch.charCodeAt(0) - 0x0e50))
}

/** ตัดหัวท้าย + ช่องว่างทุกแบบ (รวมขึ้นบรรทัด) เป็นช่องเดียว — ไม่เปลี่ยนตัวพิมพ์ */
export function planSquash(raw: unknown): string {
  if (typeof raw !== 'string') return raw === null || raw === undefined ? '' : String(raw)
  return raw.replace(WIDE_SPACE_RE, ' ').replace(/\s+/g, ' ').trim()
}

// ค่าที่ชีตใช้แทน "ไม่มี" (ขีดเดี่ยวของรูปแบบบัญชี, #N/A ของสูตร) — ถือเป็นช่องว่าง
const BLANKISH_RE = /^(?:-|–|—|n\/a|#n\/a|null|none)$/i

/** ช่องว่าง หรือค่าที่หมายถึง "ไม่มี" (- / – / N/A / #N/A) */
export function planIsBlank(raw: unknown): boolean {
  const s = planSquash(raw)
  return s === '' || BLANKISH_RE.test(s)
}

/** จำนวนตัวอักษรแบบเดียวกับ char_length ของ Postgres (นับ code point) */
export function planCharLength(s: string): number {
  return Array.from(s).length
}

/** ข้อความหนึ่งช่อง: ตัดหัวท้าย ยุบช่องว่าง ; ว่าง → null ; ยาวเกิน max → ผิด (ไม่ตัดทิ้งเงียบๆ) */
export function planTextCell(raw: unknown, max: number): PlanCell<string> {
  const s = planSquash(raw)
  if (!s || BLANKISH_RE.test(s)) return ok<string>(null)
  // ยาวเกิน: คืนข้อความเต็มไว้แสดงให้รู้ว่าแถวไหน + ข้อผิดพลาด (แถวที่มีปัญหาไม่ถูกส่ง — ไม่ตัดเงียบๆ)
  if (planCharLength(s) > max) return { value: s, error: `ยาวเกินไป (สูงสุด ${max.toLocaleString('en-US')} ตัวอักษร)` }
  return ok(s)
}

// ----- ใช่ / ไม่ -----
const TRUE_WORDS = [
  'true', 'yes', 'y', '1', '✓', '✔', '☑', '✅', 'x', 'ใช่', 'จริง', 'มี', 'มีแล้ว',
  'จ่ายแล้ว', 'ชำระแล้ว', 'โอนแล้ว', 'paid', 'เสร็จ', 'เสร็จแล้ว', 'done', 'เตรียมแล้ว', 'ครบ', 'ok',
]
const FALSE_WORDS = [
  'false', 'no', 'n', '0', '☐', '❌', '-', 'ไม่', 'ไม่ใช่', 'เท็จ', 'ไม่มี', 'ยัง', 'ยังไม่', 'ยังไม่จ่าย', 'ยังไม่ชำระ',
  'ค้าง', 'ค้างจ่าย', 'รอจ่าย', 'unpaid', 'ยังไม่เสร็จ', 'ยังไม่เตรียม', 'pending',
]
const TRUE_SET = new Set(TRUE_WORDS)
const FALSE_SET = new Set(FALSE_WORDS)

/** ใช่/ไม่: TRUE/FALSE, ✓, ใช่, จ่ายแล้ว, ค้างจ่าย … (ไม่สนตัวพิมพ์) ; ว่าง → null ; อ่านไม่ออก → ผิด */
export function planBoolCell(raw: unknown): PlanCell<boolean> {
  const s = planSquash(raw).toLowerCase()
  if (!s) return ok<boolean>(null)
  if (TRUE_SET.has(s)) return ok(true)
  if (FALSE_SET.has(s)) return ok(false)
  return bad(`อ่านค่า "${planSquash(raw)}" ไม่ได้ (ใช่/ไม่)`)
}

// ----- เงิน -----
/**
 * จำนวนเงินจากชีต: รับ '1,234.50', '฿120', '120 บาท', 'THB 120', '100.-', เลขไทย ; ว่าง → null
 * ผิด: อ่านไม่ออก / ติดลบ (รวม '(100)') / ทศนิยมเกิน 2 ตำแหน่ง / เกิน ฿100,000,000 / positive และ = 0
 * คืน number ที่มีทศนิยมไม่เกิน 2 ตำแหน่ง (ค่าตามที่พิมพ์ ไม่ปัด)
 */
export function planMoneyCell(raw: unknown, opts: { positive?: boolean } = {}): PlanCell<number> {
  const shown = planSquash(raw)
  if (!shown || BLANKISH_RE.test(shown)) return ok<number>(null)
  let t = planThaiDigits(shown).replace(WIDE_SPACE_RE, '')
  t = t.replace(/฿|บาท|thb/gi, '').replace(/\s+/g, '')
  if (!t) return bad(`อ่านจำนวนเงิน "${shown}" ไม่ได้`)
  if (/^\(.*\)$/.test(t) || /^-/.test(t) || /^−/.test(t)) return bad('ต้องไม่ติดลบ')
  t = t.replace(/^\+/, '')
  t = t.replace(/\.-$/, '')
  // คอมมาคั่นหลักพันต้องถูกตำแหน่ง (กัน 1,5 ที่ตั้งใจเป็นทศนิยมแบบยุโรป)
  if (t.includes(',')) {
    if (!/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return bad(`อ่านจำนวนเงิน "${shown}" ไม่ได้`)
    t = t.replace(/,/g, '')
  }
  const m = /^(\d+)(?:\.(\d+))?$/.exec(t)
  if (!m) return bad(`อ่านจำนวนเงิน "${shown}" ไม่ได้`)
  const frac = (m[2] ?? '').replace(/0+$/, '')
  if (frac.length > 2) return bad('ใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง')
  const intPart = m[1].replace(/^0+(?=\d)/, '')
  if (intPart.length > 12) return bad(`ต้องไม่เกิน ฿${PLAN_MAX_MONEY.toLocaleString('en-US')}`)
  const n = Number(frac ? `${intPart}.${frac}` : intPart)
  if (!Number.isFinite(n)) return bad(`อ่านจำนวนเงิน "${shown}" ไม่ได้`)
  if (n > PLAN_MAX_MONEY) return bad(`ต้องไม่เกิน ฿${PLAN_MAX_MONEY.toLocaleString('en-US')}`)
  if (opts.positive && n <= 0) return bad('ต้องมากกว่า 0')
  return ok(n)
}

// ----- จำนวนเต็ม -----
const COUNT_UNITS_RE = /\s*(คน|ท่าน|ชิ้น|อัน|ชุด|คู่|กล่อง|ใบ|ขวด|แพ็ก|แพ็ค|pcs?|ea|guests?|people|pax)\.?$/i

/** จำนวนเต็ม min..max (เลขไทยได้ คอมมาคั่นหลักพันได้ ต่อท้ายหน่วยอย่าง "คน" "ชิ้น" ได้) ; ว่าง → null */
export function planIntCell(raw: unknown, min: number, max: number): PlanCell<number> {
  const shown = planSquash(raw)
  if (!shown || BLANKISH_RE.test(shown)) return ok<number>(null)
  let t = planThaiDigits(shown).replace(COUNT_UNITS_RE, '').trim()
  if (/^\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, '')
  t = t.replace(/\.0+$/, '')
  const range = `ต้องเป็นจำนวนเต็ม ${min.toLocaleString('en-US')} ถึง ${max.toLocaleString('en-US')}`
  if (!/^\d{1,9}$/.test(t)) return bad(`อ่านค่า "${shown}" ไม่ได้ (${range})`)
  const n = Number(t)
  if (n < min || n > max) return bad(range)
  return ok(n)
}

// ----- เวลา -----
function ampm(s: string): string | null {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)$/i.exec(s)
  if (!m) return null
  let h = Number(m[1])
  const mi = m[2] ? Number(m[2]) : 0
  if (h < 1 || h > 12 || mi > 59) return null
  const pm = m[3].toLowerCase().startsWith('p')
  if (pm && h < 12) h += 12
  if (!pm && h === 12) h = 0
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
}

/** เวลาเดียว → 'HH:MM' ; ไม่ใช่เวลา → null (รับ 7.30, 18:30 น., 18:30:00, 6 น., 6:30 PM) */
export function planTimeText(raw: unknown): string | null {
  let s = planThaiDigits(planSquash(raw)).toLowerCase()
  if (!s) return null
  s = s.replace(/\s*(นาฬิกา|น\.?)$/, '').trim()
  const k = planTimeKey(s)
  if (k) return k
  const a = ampm(s)
  if (a) return a
  const h = /^(\d{1,2})$/.exec(s)
  if (h && /น\.?$|นาฬิกา$/.test(planSquash(raw))) {
    const n = Number(h[1])
    return n <= 23 ? `${String(n).padStart(2, '0')}:00` : null
  }
  return null
}

/** ช่องเวลา: เวลาเดียว หรือช่วง "18:30–19:00" / "18.30 - 19.00 น." / "18:30 ถึง 19:00" (end = เวลาสิ้นสุด) ; ว่าง → null */
export function planTimeCell(raw: unknown): PlanCell<string> & { end: string | null } {
  const shown = planSquash(raw)
  if (!shown || BLANKISH_RE.test(shown)) return { value: null, end: null, error: null }
  const one = planTimeText(shown)
  if (one) return { value: one, end: null, error: null }
  const m = /^(.+?)\s*(?:-|–|—|~|ถึง|to)\s*(.+)$/i.exec(shown)
  if (m) {
    const a = planTimeText(m[1])
    const b = planTimeText(m[2])
    if (a && b) return { value: a, end: b, error: null }
  }
  return { value: null, end: null, error: `อ่านเวลา "${shown}" ไม่ได้ (ใช้ เช่น 18:30 หรือ 18.30 น.)` }
}

// ----- เบอร์โทร / เว็บไซต์ -----
const PHONE_LABEL_RE = /^(โทรศัพท์|โทร\.?|เบอร์โทร|เบอร์|มือถือ|tel\.?|phone|mobile|mob\.?)\s*[:：]?\s*/i

/**
 * เบอร์โทร → เหลือเฉพาะตัวเลข + - และช่องว่าง (ตามที่ฐานข้อมูลรับ) ; วงเล็บ จุด / , ; กลายเป็นช่องว่าง
 * ตัดคำนำหน้า "โทร" / "Tel:" ; ยังมีตัวอักษรอื่นเหลือ = ผิด ; เกิน 30 ตัว = ผิด ; ว่าง → null
 */
export function planCleanPhone(raw: unknown): PlanCell<string> {
  const shown = planSquash(raw)
  if (!shown || BLANKISH_RE.test(shown)) return ok<string>(null)
  let t = planThaiDigits(shown).replace(PHONE_LABEL_RE, '')
  t = t.replace(/[()./,;]+/g, ' ').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim()
  if (!t) return ok<string>(null)
  if (!/^[0-9+ -]+$/.test(t) || !/\d/.test(t)) return bad('ใส่ได้เฉพาะตัวเลข + - และช่องว่าง')
  if (t.length > 30) return bad('ยาวเกินไป (สูงสุด 30 ตัวอักษร)')
  return ok(t)
}

/** ลิงก์ tel: ของเบอร์ที่เก็บไว้ (เบอร์แรก ถ้ามีหลายเบอร์ติดกัน) ; ไม่มีตัวเลข → null */
export function planPhoneHref(phone: string | null | undefined): string | null {
  if (typeof phone !== 'string') return null
  const t = phone.trim()
  if (!/\d/.test(t)) return null
  if (t.startsWith('+')) {
    const digits = t.slice(1).replace(/\D/g, '')
    return digits.length >= 6 ? `tel:+${digits.slice(0, 12)}` : null
  }
  const digits = t.replace(/\D/g, '')
  // สั้นกว่า 3 หลักไม่ใช่เบอร์ที่โทรได้ (เบอร์สั้นอย่าง 191 / 1669 ยังได้)
  if (digits.length < 3) return null
  if (digits.length <= 10) return `tel:${digits}`
  // หลายเบอร์ติดกัน: มือถือ 06/08/09 = 10 หลัก ; อื่นๆ (เบอร์บ้าน) = 9 หลัก
  return `tel:${digits.slice(0, /^0[689]/.test(digits) ? 10 : 9)}`
}

const BARE_DOMAIN_RE = /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$/i

/**
 * เว็บไซต์: http(s):// ใช้ตามนั้น ; โดเมนเปล่า (example.com, www.x.co.th/page) → เติม https:// ; อย่างอื่น = ผิด
 * ยาวเกิน 300 = ผิด ; ว่าง → null
 */
export function planCleanWebsite(raw: unknown): PlanCell<string> {
  const s = planSquash(raw)
  if (!s || BLANKISH_RE.test(s)) return ok<string>(null)
  let url: string | null = null
  if (/^https?:\/\/\S+$/i.test(s)) url = s
  else if (BARE_DOMAIN_RE.test(s)) url = `https://${s}`
  if (!url) return bad('ต้องขึ้นต้นด้วย http:// หรือ https://')
  if (planCharLength(url) > 300) return bad('ยาวเกินไป (สูงสุด 300 ตัวอักษร)')
  return ok(url)
}

// ----- วันที่ -----
export const PLAN_THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'] as const
const THAI_MONTHS_FULL = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
]
const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const EN_MONTHS_FULL = [
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
]
const MONTH_WORDS = new Map<string, number>()
PLAN_THAI_MONTHS_SHORT.forEach((w, i) => MONTH_WORDS.set(w.replace(/\./g, ''), i + 1))
THAI_MONTHS_FULL.forEach((w, i) => MONTH_WORDS.set(w, i + 1))
EN_MONTHS.forEach((w, i) => MONTH_WORDS.set(w, i + 1))
EN_MONTHS_FULL.forEach((w, i) => MONTH_WORDS.set(w, i + 1))
MONTH_WORDS.set('sept', 9)

function monthOf(word: string): number | null {
  const w = word.toLowerCase().replace(/\./g, '').replace(/\s+/g, '')
  return MONTH_WORDS.get(w) ?? null
}

/** ชิ้นส่วนวันที่ก่อนตัดสินลำดับวัน/เดือน */
export type PlanDateToken =
  | { kind: 'empty' }
  | { kind: 'bad'; raw: string }
  /** รู้ลำดับแน่นอน (ISO / ชื่อเดือน / เลขวันที่ของชีต) — yRaw = ปีตามที่พิมพ์ ('' = ปี ค.ศ. ที่คำนวณแล้วใน y) */
  | { kind: 'fixed'; raw: string; d: number; m: number; yRaw: string }
  /** ตัวเลขล้วน p1/p2/ปี — ต้องดูทั้งคอลัมน์ว่าเป็น วัน/เดือน หรือ เดือน/วัน */
  | { kind: 'numeric'; raw: string; p1: number; p2: number; yRaw: string }

const WEEKDAY_PREFIX_RE =
  /^(?:วัน)?(?:จันทร์|อังคาร|พุธ|พฤหัสบดี|พฤหัส|ศุกร์|เสาร์|อาทิตย์)(?:ที่)?\s*|^(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\.?,?\s*/i
const TIME_SUFFIX_RE = /(?:[ T]+\d{1,2}[:.]\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:น\.?|am|pm)?(?:z|[+-]\d{2}:?\d{2})?)$/i

/** อ่านช่องวันที่เป็นชิ้นส่วน (ยังไม่ตัดสินปี/ลำดับ) */
export function planDateToken(raw: unknown): PlanDateToken {
  const shown = planSquash(raw)
  if (!shown || BLANKISH_RE.test(shown)) return { kind: 'empty' }
  let s = planThaiDigits(shown).replace(WEEKDAY_PREFIX_RE, '').trim()
  s = s.replace(TIME_SUFFIX_RE, '').trim()
  s = s.replace(/^ที่\s*/, '').replace(/^(?:พ\.ศ\.|ค\.ศ\.)\s*/, '')
  let m: RegExpExecArray | null
  // ISO / ปีขึ้นก่อน: 2026-12-11, 2569/12/11
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) {
    return { kind: 'fixed', raw: shown, d: Number(m[3]), m: Number(m[2]), yRaw: m[1] }
  }
  // เลขวันที่ของชีต (นับวันจาก 30/12/1899) 20000–80000
  if ((m = /^(\d{5})(?:\.\d+)?$/.exec(s))) {
    const n = Number(m[1])
    if (n >= 20000 && n <= 80000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000)
      return { kind: 'fixed', raw: shown, d: dt.getUTCDate(), m: dt.getUTCMonth() + 1, yRaw: String(dt.getUTCFullYear()) }
    }
    return { kind: 'bad', raw: shown }
  }
  // ตัวเลขล้วน d/m/y d-m-y d.m.y (ปี 2 หรือ 4 หลัก)
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s))) {
    return { kind: 'numeric', raw: shown, p1: Number(m[1]), p2: Number(m[2]), yRaw: m[3] }
  }
  // ชื่อเดือน: 11-Dec-2026, 11 December 2026, 11 ธ.ค. 2569, 11 ธันวาคม 69, 11ธ.ค.69
  if ((m = /^(\d{1,2})(?:st|nd|rd|th)?[\s\-/.,]*([a-z]+\.?|[ก-๙.]+?)[\s\-/.,]*(?:(?:พ\.ศ\.|ค\.ศ\.)\s*)?(\d{2}|\d{4})$/i.exec(s))) {
    const mo = monthOf(m[2])
    if (mo) return { kind: 'fixed', raw: shown, d: Number(m[1]), m: mo, yRaw: m[3] }
    return { kind: 'bad', raw: shown }
  }
  // เดือนขึ้นก่อน: Dec 11, 2026 / December 11 2026
  if ((m = /^([a-z]+\.?)\s*(\d{1,2})(?:st|nd|rd|th)?[\s,]*(\d{4})$/i.exec(s))) {
    const mo = monthOf(m[1])
    if (mo) return { kind: 'fixed', raw: shown, d: Number(m[2]), m: mo, yRaw: m[3] }
  }
  return { kind: 'bad', raw: shown }
}

/**
 * ปีที่พิมพ์ → ปี ค.ศ. : ≥ 2400 = พ.ศ. ; 2 หลัก = เลือกระหว่าง พ.ศ. 25yy กับ ค.ศ. 20yy ตัวที่อยู่ในช่วง [ปีงาน−3, ปีงาน+2]
 * ไม่ได้ผล → null
 */
export function planResolveYear(yRaw: string, eventYear: number): number | null {
  if (/^\d{4}$/.test(yRaw)) {
    let y = Number(yRaw)
    if (y >= 2400) y -= 543
    return y >= 1900 && y <= 2200 ? y : null
  }
  if (/^\d{2}$/.test(yRaw)) {
    const yy = Number(yRaw)
    const lo = eventYear - 3
    const hi = eventYear + 2
    const be = 2500 + yy - 543
    const ce = 2000 + yy
    if (be >= lo && be <= hi) return be
    if (ce >= lo && ce <= hi) return ce
    return null
  }
  return null
}

function daysIn(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/** 'YYYY-MM-DD' ของวันจริง ; ไม่มีวันนี้ในปฏิทิน → null */
export function planDayKey(y: number, m: number, d: number): string | null {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null
  if (m < 1 || m > 12 || d < 1 || d > daysIn(y, m)) return null
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export type PlanDateOrder = 'dmy' | 'mdy'

/** แปลงชิ้นส่วน → 'YYYY-MM-DD' ตามลำดับที่ตัดสินแล้ว */
export function planDateFromToken(tok: PlanDateToken, order: PlanDateOrder, eventYear: number): PlanCell<string> {
  if (tok.kind === 'empty') return ok<string>(null)
  if (tok.kind === 'bad') return bad(`อ่านวันที่ "${tok.raw}" ไม่ได้ (ใช้ เช่น 11/12/2569 หรือ 2026-12-11)`)
  const y = planResolveYear(tok.yRaw, eventYear)
  if (y === null) return bad(`ปีของวันที่ "${tok.raw}" ไม่ชัดเจน — ใส่ปี 4 หลัก เช่น 2569 หรือ 2026`)
  const d = tok.kind === 'fixed' ? tok.d : order === 'dmy' ? tok.p1 : tok.p2
  const m = tok.kind === 'fixed' ? tok.m : order === 'dmy' ? tok.p2 : tok.p1
  const key = planDayKey(y, m, d)
  if (!key) return bad(`ไม่มีวันที่ "${tok.raw}" ในปฏิทิน`)
  return ok(key)
}

/** ผลการดูทั้งคอลัมน์วันที่ (ตัวเลขล้วน) */
export interface PlanDateColumnInfo {
  order: PlanDateOrder
  /** มีค่าที่ตัวหลัง > 12 และไม่มีค่าที่ตัวแรก > 12 → อ่านทั้งคอลัมน์แบบ เดือน/วัน/ปี */
  monthFirst: boolean
  /** จำนวนแถวที่อ่านได้สองแบบ (ทั้งสองตัว ≤ 12 และไม่เท่ากัน) เมื่อทั้งคอลัมน์ไม่มีค่าที่ชี้ชัด */
  ambiguous: number
  /** ค่าแรกที่อ่านได้สองแบบ (ไว้ยกตัวอย่างในคำเตือน) */
  example: Extract<PlanDateToken, { kind: 'numeric' }> | null
}

/**
 * ตัดสินลำดับวัน/เดือนของทั้งคอลัมน์:
 * มีค่าที่ตัวแรก > 12 → วัน/เดือน แน่นอน ; ไม่มี แต่มีค่าที่ตัวหลัง > 12 → เดือน/วัน (เตือน) ;
 * ไม่มีทั้งสอง → วัน/เดือน และนับแถวที่อ่านได้สองแบบ (เตือน)
 */
export function planDateColumn(tokens: readonly PlanDateToken[]): PlanDateColumnInfo {
  let firstBig = false
  let secondBig = false
  for (const t of tokens) {
    if (t.kind !== 'numeric') continue
    if (t.p1 > 12) firstBig = true
    if (t.p2 > 12) secondBig = true
  }
  if (!firstBig && secondBig) return { order: 'mdy', monthFirst: true, ambiguous: 0, example: null }
  if (firstBig) return { order: 'dmy', monthFirst: false, ambiguous: 0, example: null }
  let ambiguous = 0
  let example: PlanDateColumnInfo['example'] = null
  for (const t of tokens) {
    if (t.kind !== 'numeric') continue
    if (t.p1 <= 12 && t.p2 <= 12 && t.p1 !== t.p2 && t.p1 >= 1 && t.p2 >= 1) {
      ambiguous++
      if (!example) example = t
    }
  }
  return { order: 'dmy', monthFirst: false, ambiguous, example }
}

/** อ่านวันที่ช่องเดียว (ลำดับ วัน/เดือน เว้นแต่ระบุ) — สำหรับช่องกรอกเดี่ยว/ทดสอบ */
export function planDateCell(raw: unknown, eventYear: number, order: PlanDateOrder = 'dmy'): PlanCell<string> {
  return planDateFromToken(planDateToken(raw), order, eventYear)
}

/** คำอธิบายตัวอย่างของวันที่ที่อ่านได้สองแบบ: '03/04/2570 = 3 เม.ย. 2570' */
export function planDateExampleText(tok: Extract<PlanDateToken, { kind: 'numeric' }>, eventYear: number): string {
  const y = planResolveYear(tok.yRaw, eventYear)
  const month = PLAN_THAI_MONTHS_SHORT[tok.p2 - 1] ?? String(tok.p2)
  return `${tok.raw} = ${tok.p1} ${month} ${y === null ? tok.yRaw : y + 543}`
}
