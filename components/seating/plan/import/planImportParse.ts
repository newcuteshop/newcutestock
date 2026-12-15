// ===== แท็บวางแผนงาน: อ่านตารางที่วางจาก Google Sheets / Excel → แถวของ wplan_import =====
// ฟังก์ชันล้วน (ไม่แตะ window/document/Supabase) — import ตอนรันเฉพาะ ../contract และ ./planCells (ไฟล์ล้วนทั้งคู่)
// หน้าต่าง PlanImportDialog แยกข้อความเป็นแถวด้วย lib/csvCore (parseCsvRecords) ก่อน แล้วส่ง { line, cells } เข้ามา
// ทดสอบด้วย tools/seat-tests/plan-import.test.mjs
//
// ขั้นตอน: เดาหัวตาราง (ตรงกับชื่อเรียกใน PLAN_IMPORT_FIELDS ≥ 2 ช่อง) → จับคู่คอลัมน์ → อ่านทีละแถว (ปัญหา = แถวนั้นยังนำเข้าไม่ได้ ;
// หมายเหตุ = แจ้งให้รู้ ไม่ขวาง) → หมวด/เวนเดอร์ส่งเป็นชื่อ ให้เซิร์ฟเวอร์จับคู่ (ตรวจซ้ำ/ตรวจหมวดที่ wplan_import dry run)
// ตัวช่วยชีตจริง: แถวหัวข้อช่วงเวลา ("ล่วงหน้า 6 เดือน") / หัวข้อกลุ่มของ / หัวข้อหมวด ใช้กับแถวถัดไปแล้วไม่นำเข้าเอง ;
// แถวยอดรวมท้ายตารางรายการจ่าย ("รวม") ไม่นำเข้า
import {
  PLAN_DEFAULT_CATEGORIES, PLAN_IMPORT_FIELDS, PLAN_KIT_GROUPS, PLAN_KIT_GROUP_LABEL, PLAN_LIMITS, PLAN_MAX_CAPACITY, PLAN_MAX_QTY,
  PLAN_OWNER_LABEL, PLAN_OWNERS, PLAN_PAY_METHODS, PLAN_PAY_METHOD_LABEL, PLAN_PERIODS, PLAN_PERIOD_LABEL, PLAN_TASK_STATUSES,
  PLAN_TASK_STATUS_LABEL, PLAN_TEXT_MAX, PLAN_VENDOR_STATUSES, PLAN_VENDOR_STATUS_LABEL, planIsDayKey, planNorm, planPeriodDef,
  planPeriodForDue,
  type PlanImportFieldDef, type PlanImportKind, type PlanImportKitRow, type PlanImportPaymentRow, type PlanImportRow,
  type PlanImportTaskRow, type PlanImportTimelineRow, type PlanImportVendorRow, type PlanKitGroup, type PlanOwner,
  type PlanPayMethod, type PlanPeriod, type PlanTaskStatus, type PlanVendorStatus,
} from '../contract'
import {
  planBoolCell, planCleanPhone, planCleanWebsite, planDateColumn, planDateExampleText, planDateFromToken, planDateToken,
  planIntCell, planIsBlank, planMoneyCell, planSquash, planTextCell, planThaiDigits, planTimeCell,
  type PlanCell, type PlanDateOrder, type PlanDateToken,
} from './planCells'

export type PlanImportUiKind = Exclude<PlanImportKind, 'categories'>

/** แถวที่แยกจากข้อความแล้ว (= CsvRecord ของ lib/csvCore) — line = เลขบรรทัดในข้อความที่วาง (เริ่ม 1) */
export interface PlanSheetRecord {
  line: number
  cells: string[]
}

/** ค่าในตัวเลือกคอลัมน์ที่ไม่ใช้ */
export const PLAN_IMPORT_UNUSED = ''
/** อ่านไม่เกินกี่คอลัมน์ (ชีตกว้างกว่านี้ = คอลัมน์ท้ายๆ ไม่ใช้) */
export const PLAN_IMPORT_MAX_COLUMNS = 40
export const PLAN_IMPORT_TOO_MANY_MSG = `นำเข้าได้ครั้งละไม่เกิน ${PLAN_LIMITS.importRows} แถว — แบ่งวางหลายครั้ง`

/** ชื่อคอลัมน์แบบชีต: 0 → A, 25 → Z, 26 → AA */
export function planColumnLetter(j: number): string {
  let n = Math.max(0, Math.trunc(j)) + 1
  let s = ''
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

// ---------------------------------------------------------------------------------------------
// ช่องของแต่ละชนิด + หัวตาราง
// ---------------------------------------------------------------------------------------------

/** ช่องที่จับคู่ได้ (ช่องเงินเฉพาะผู้มีสิทธิ์ยอดเงิน) */
export function planImportFields(kind: PlanImportUiKind, canMoney: boolean): readonly PlanImportFieldDef[] {
  return PLAN_IMPORT_FIELDS[kind].filter(f => canMoney || !f.money)
}

/** ชื่อเรียกหัวคอลัมน์เพิ่มเติมที่พบบ่อยในชีต (นอกเหนือจาก aliases ในสัญญา) */
const EXTRA_ALIASES: Readonly<Record<PlanImportUiKind, Readonly<Record<string, readonly string[]>>>> = {
  tasks: {
    title: ['รายการที่ต้องทำ', 'สิ่งที่ต้องเตรียม', 'งานที่ต้องทำ', 'หัวข้อ', 'checklist', 'task name'],
    due_date: ['กำหนดส่ง', 'วันกำหนด', 'ภายในวันที่', 'by'],
    status: ['เช็ค', 'ทำแล้ว', 'check', 'completed', '✓', '✔', '☑'],
    owner: ['ผู้ดูแล', 'responsible', 'assigned to', 'assignee'],
  },
  vendors: {
    name: ['ชื่อร้าน/ทีม', 'ร้านค้า', 'ทีม', 'ผู้ให้บริการ', 'supplier', 'vendor name'],
    contact_name: ['คนติดต่อ', 'ชื่อคนติดต่อ', 'ผู้ประสานงาน'],
    phone: ['เบอร์ติดต่อ', 'มือถือ', 'mobile', 'phone number', 'tel.'],
    line_id: ['ไอดีไลน์', 'line@', 'ไลน์ไอดี'],
    website: ['facebook', 'เพจ', 'ig', 'instagram', 'เว็บ/เพจ'],
    capacity: ['รองรับแขก', 'จำนวนแขก', 'รับได้'],
    price: ['ราคาเสนอ', 'ราคาแพ็กเกจ', 'แพ็กเกจ', 'ค่าบริการ', 'quoted price', 'package price'],
  },
  payments: {
    title: ['รายการค่าใช้จ่าย', 'รายละเอียด', 'ชื่อ'],
    amount: ['ยอดที่ต้องจ่าย', 'ยอดจ่าย', 'ค่าใช้จ่ายจริง', 'ใช้จริง', 'ยอดใช้จริง', 'actual', 'actual cost', 'price'],
    due_date: ['วันที่ต้องจ่าย', 'กำหนดชำระ', 'วันกำหนดจ่าย', 'ครบกำหนดจ่าย', 'deadline'],
    paid: ['ชำระแล้ว', 'สถานะการชำระ', 'จ่าย', 'paid?'],
    paid_date: ['วันที่ชำระ', 'วันจ่าย', 'date paid'],
    paid_method: ['ช่องทางชำระ', 'วิธีชำระ', 'payment method'],
  },
  timeline: {
    time_at: ['เวลาเริ่มต้น', 'จากเวลา', 'from'],
    time_end: ['ถึงเวลา', 'เวลาจบ', 'to', 'until'],
    activity: ['ลำดับงาน', 'กำหนดการ', 'สิ่งที่ทำ', 'program', 'agenda'],
    person: ['คนดูแล', 'ผู้ประสานงาน', 'responsible', 'in charge'],
  },
  kit: {
    name: ['รายการของ', 'ของใช้', 'อุปกรณ์'],
    grp: ['ประเภท', 'category'],
    prepared: ['เช็ค', 'มีแล้ว', 'check', '✓', '✔', '☑'],
  },
}

/** หัวคอลัมน์ → คีย์เทียบ: ตัวพิมพ์เล็ก ตัดวงเล็บ/เครื่องหมาย * : # และช่องว่างทั้งหมด */
export function planHeaderKey(cell: unknown): string {
  let s = planNorm(planThaiDigits(planSquash(cell)))
  if (s.length > 1) s = s.replace(/\s*[([{【].*?[)\]}】]\s*/g, ' ')
  s = s.replace(/[*:：#?]+/g, ' ')
  return s.replace(/\s+/g, '').trim()
}

/** หัวคอลัมน์นี้ตรงกับช่องไหนของชนิดนี้ (รวมช่องเงิน — ผู้เรียกกรองสิทธิ์เอง) ; ไม่ตรง → null */
export function planHeaderField(kind: PlanImportUiKind, cell: unknown): PlanImportFieldDef | null {
  const key = planHeaderKey(cell)
  if (!key) return null
  for (const f of PLAN_IMPORT_FIELDS[kind]) {
    const names = [f.label, f.key, ...f.aliases, ...(EXTRA_ALIASES[kind][f.key] ?? [])]
    if (names.some(n => planHeaderKey(n) === key)) return f
  }
  return null
}

/**
 * แถวนี้เป็นหัวตารางไหม: ตรงกับชื่อช่องอย่างน้อย 2 ช่อง ; หรือแถวมีช่องเดียวและตรง ;
 * หรือตรง 1 ช่อง ไม่มีตัวเลขในแถวเลย และแถวถัดไปมีตัวเลข (ตารางเลข/วันที่ที่หัวเป็นตัวอักษรล้วน)
 */
export function planLooksLikeHeader(kind: PlanImportUiKind, cells: readonly string[], next?: readonly string[] | null): boolean {
  const filled = cells.map(c => planSquash(c)).filter(c => c !== '')
  if (filled.length === 0) return false
  const hits = cells.filter(c => planHeaderField(kind, c) !== null).length
  if (hits >= 2) return true
  if (hits === 1 && filled.length === 1) return true
  if (hits === 1 && !filled.some(c => /\d/.test(planThaiDigits(c))) && !!next && next.some(c => /\d/.test(planThaiDigits(c)))) return true
  return false
}

/** ความกว้างของตาราง (คอลัมน์มากสุด ไม่เกิน PLAN_IMPORT_MAX_COLUMNS) */
export function planImportWidth(records: readonly PlanSheetRecord[]): number {
  let w = 0
  for (const r of records) w = Math.max(w, r.cells.length)
  return Math.min(w, PLAN_IMPORT_MAX_COLUMNS)
}

type ColKind = 'empty' | 'date' | 'time' | 'phone' | 'bool' | 'int' | 'money' | 'text'

function columnKind(values: readonly string[]): ColKind {
  const vals = values.filter(v => !planIsBlank(v)).map(v => planSquash(v))
  if (vals.length === 0) return 'empty'
  const all = (f: (v: string) => boolean) => vals.every(f)
  if (all(v => /^(?:\+|0)\d[\d -]{7,}$/.test(planThaiDigits(v)))) return 'phone'
  if (all(v => planBoolCell(v).error === null) && vals.some(v => !/^[01]$/.test(v))) return 'bool'
  if (all(v => { const k = planDateToken(v).kind; return k === 'fixed' || k === 'numeric' })) return 'date'
  if (all(v => planTimeCell(v).value !== null)) return 'time'
  if (all(v => /^\d{1,6}$/.test(planThaiDigits(v)))) return 'int'
  if (all(v => planMoneyCell(v).value !== null)) return 'money'
  return 'text'
}

const MAIN_FIELD: Readonly<Record<PlanImportUiKind, string>> = {
  tasks: 'title',
  vendors: 'name',
  payments: 'title',
  timeline: 'activity',
  kit: 'name',
}

/** เดาจากชนิดค่าในคอลัมน์ (ตารางที่ไม่มีหัว) */
const CONTENT_GUESS: Readonly<Record<PlanImportUiKind, Readonly<Partial<Record<ColKind, readonly string[]>>>>> = {
  tasks: { text: ['title'], date: ['due_date'], bool: ['status'] },
  vendors: { text: ['name'], phone: ['phone'] },
  payments: { text: ['title'], money: ['amount'], int: ['amount'], date: ['due_date', 'paid_date'], bool: ['paid'] },
  timeline: { time: ['time_at', 'time_end'], text: ['activity'], phone: ['phone'] },
  kit: { text: ['name'], int: ['qty'], bool: ['prepared'] },
}

export interface PlanImportGuess {
  hasHeader: boolean
  /** บรรทัดบนสุดที่ข้าม (ชื่อตาราง/คำอธิบายเหนือหัวตาราง) — ใช้ records.slice(skipTop) */
  skipTop: number
  /** คีย์ช่องต่อคอลัมน์ ('' = ไม่ใช้) */
  mapping: string[]
  /** คอลัมน์ที่หัวตรงกับช่องเงิน แต่ผู้ใช้ไม่มีสิทธิ์ยอดเงิน (ตั้งเป็นไม่ใช้ให้แล้ว) */
  moneyHidden: number[]
}

/** จับคู่คอลัมน์จากแถวหัวตาราง */
export function planMappingFromHeader(
  kind: PlanImportUiKind,
  header: readonly string[],
  width: number,
  canMoney: boolean,
): { mapping: string[]; moneyHidden: number[] } {
  const used = new Set<string>()
  const moneyHidden: number[] = []
  const mapping: string[] = []
  for (let j = 0; j < width; j++) {
    const f = planHeaderField(kind, header[j] ?? '')
    if (!f || used.has(f.key)) { mapping.push(PLAN_IMPORT_UNUSED); continue }
    if (f.money && !canMoney) { moneyHidden.push(j); mapping.push(PLAN_IMPORT_UNUSED); continue }
    used.add(f.key)
    mapping.push(f.key)
  }
  return { mapping, moneyHidden }
}

/** เดาว่ามีหัวตารางไหม + คอลัมน์ไหนเป็นช่องอะไร (ผู้ใช้ปรับเองได้ในขั้นจับคู่) */
export function planGuessMapping(kind: PlanImportUiKind, allRecords: readonly PlanSheetRecord[], canMoney: boolean): PlanImportGuess {
  // หัวตารางอาจไม่ใช่บรรทัดแรก (มีชื่อตาราง/คำอธิบายอยู่ด้านบน) → หาใน 5 บรรทัดแรก
  let skipTop = 0
  let hasHeader = false
  for (let i = 0; i < Math.min(5, allRecords.length); i++) {
    if (planLooksLikeHeader(kind, allRecords[i].cells, allRecords[i + 1]?.cells ?? null)) {
      hasHeader = true
      skipTop = i
      break
    }
  }
  const records = allRecords.slice(skipTop)
  const width = planImportWidth(records)
  const first = records[0]?.cells ?? []
  const allowed = new Set(planImportFields(kind, canMoney).map(f => f.key))
  const body = (hasHeader ? records.slice(1) : records).slice(0, 50)
  const kinds: ColKind[] = []
  for (let j = 0; j < width; j++) kinds.push(columnKind(body.map(r => r.cells[j] ?? '')))

  let mapping: string[]
  let moneyHidden: number[] = []
  if (hasHeader) {
    const m = planMappingFromHeader(kind, first, width, canMoney)
    mapping = m.mapping
    moneyHidden = m.moneyHidden
    // หัวตารางไม่มีช่องหลัก (เช่น "สิ่งที่ต้องทำ") → ใช้คอลัมน์ข้อความแรกที่ยังว่าง
    const main = MAIN_FIELD[kind]
    if (!mapping.includes(main)) {
      const j = mapping.findIndex((c, k) => c === PLAN_IMPORT_UNUSED && kinds[k] === 'text' && !moneyHidden.includes(k))
      if (j >= 0) mapping[j] = main
    }
  } else {
    mapping = Array.from({ length: width }, () => PLAN_IMPORT_UNUSED)
    const used = new Set<string>()
    const plan = CONTENT_GUESS[kind]
    for (let j = 0; j < width; j++) {
      const choices = plan[kinds[j]] ?? []
      const pick = choices.find(k => !used.has(k) && allowed.has(k))
      if (pick) { mapping[j] = pick; used.add(pick) }
    }
  }
  return { hasHeader, skipTop, mapping, moneyHidden }
}

/** ตั้งคอลัมน์ j เป็นช่อง key (ช่องเดียวกันห้ามซ้ำ — คอลัมน์อื่นที่เคยเป็นช่องนั้นกลายเป็นไม่ใช้) */
export function planSetMapping(mapping: readonly string[], j: number, key: string): string[] {
  const next = mapping.slice()
  if (key !== PLAN_IMPORT_UNUSED) next.forEach((c, k) => { if (c === key) next[k] = PLAN_IMPORT_UNUSED })
  next[j] = key
  return next
}

/** ช่องบังคับที่ยังไม่ได้เลือกคอลัมน์ */
export function planMissingRequired(kind: PlanImportUiKind, mapping: readonly string[]): PlanImportFieldDef[] {
  return PLAN_IMPORT_FIELDS[kind].filter(f => f.required && !mapping.includes(f.key))
}

// ---------------------------------------------------------------------------------------------
// ค่าแบบเลือก
// ---------------------------------------------------------------------------------------------

function wordMap<T extends string>(entries: readonly (readonly [T, readonly string[]])[]): Map<string, T> {
  const m = new Map<string, T>()
  for (const [k, words] of entries) for (const w of words) m.set(planNorm(w), k)
  return m
}

const TASK_STATUS_WORDS = wordMap<PlanTaskStatus>([
  ['todo', [
    'todo', 'to do', 'ยังไม่เริ่ม', 'ยังไม่ทำ', 'รอทำ', 'not started', 'open',
    'ยังไม่ได้เริ่ม', 'ยังไม่ได้ทำ', 'ยังไม่ดำเนินการ', 'ยังไม่ได้ดำเนินการ',
  ]],
  ['doing', [
    'doing', 'กำลังทำ', 'กำลังดำเนินการ', 'ระหว่างทำ', 'ดำเนินการ', 'in progress', 'wip', 'started',
    'อยู่ระหว่างดำเนินการ', 'ระหว่างดำเนินการ', 'อยู่ระหว่างทำ', 'กำลังดำเนินการอยู่',
  ]],
  ['done', ['done', 'เสร็จแล้ว', 'เสร็จ', 'ทำแล้ว', 'เรียบร้อย', 'เรียบร้อยแล้ว', 'complete', 'completed', 'finished']],
  ['skip', ['skip', 'ไม่จำเป็น', 'ข้าม', 'ไม่ทำ', 'ยกเลิก', 'n/a', 'na', 'not needed', 'cancelled', 'canceled']],
])
const VENDOR_STATUS_WORDS = wordMap<PlanVendorStatus>([
  ['contacted', ['contacted', 'ติดต่อแล้ว', 'ติดต่อ', 'สอบถามแล้ว', 'ทักแล้ว', 'contact']],
  ['meeting', ['meeting', 'นัดหมายแล้ว', 'นัดแล้ว', 'นัดหมาย', 'นัด', 'meet', 'appointment']],
  ['quote', [
    'quote', 'รอราคาและแพ็กเกจ', 'รอราคา', 'ขอราคา', 'รอแพ็กเกจ', 'รอใบเสนอราคา', 'quotation', 'waiting for quote',
    'รอราคากับแพ็กเกจ', 'รอราคาและแพ็คเกจ', 'รอราคากับแพ็คเกจ', 'รอแพ็คเกจ',
  ]],
  ['booked', ['booked', 'จองแล้ว', 'จอง', 'มัดจำแล้ว', 'ตกลงแล้ว', 'เลือกแล้ว', 'book', 'confirmed', 'hired']],
  ['declined', ['declined', 'ไม่เลือก', 'ไม่เอา', 'ยกเลิก', 'ปฏิเสธ', 'rejected', 'decline', 'cancelled', 'canceled']],
])
const PAY_METHOD_WORDS = wordMap<PlanPayMethod>([
  ['cash', ['cash', 'เงินสด', 'สด']],
  ['transfer', ['transfer', 'โอน', 'โอนเงิน', 'bank transfer', 'พร้อมเพย์', 'promptpay', 'qr', 'qr code', 'mobile banking']],
  ['card', ['card', 'บัตร', 'บัตรเครดิต', 'บัตรเดบิต', 'เครดิต', 'credit card', 'credit', 'debit', 'debit card']],
  ['other', ['other', 'อื่นๆ', 'อื่น ๆ', 'อื่น', 'เช็ค', 'cheque', 'check']],
])
const OWNER_WORDS = wordMap<PlanOwner>([
  ['groom', ['groom', 'เจ้าบ่าว', 'บ่าว', 'ฝ่ายเจ้าบ่าว', 'ฝ่ายบ่าว']],
  ['bride', ['bride', 'เจ้าสาว', 'สาว', 'ฝ่ายเจ้าสาว', 'ฝ่ายสาว']],
  ['both', [
    'both', 'ทั้งคู่', 'ทั้งสอง', 'ทั้งสองคน', 'ทั้งสองฝ่าย', 'บ่าวสาว', 'คู่บ่าวสาว', 'เราสองคน', 'couple',
    'bride & groom', 'bride and groom', 'groom & bride', 'groom and bride',
    'เจ้าบ่าวและเจ้าสาว', 'เจ้าบ่าว เจ้าสาว', 'เจ้าบ่าว/เจ้าสาว', 'เจ้าบ่าว-เจ้าสาว', 'เจ้าบ่าว+เจ้าสาว', 'เจ้าบ่าว&เจ้าสาว',
    'เจ้าสาวและเจ้าบ่าว', 'เจ้าสาว/เจ้าบ่าว', 'เจ้าสาว-เจ้าบ่าว',
  ]],
  ['other', ['other', 'อื่นๆ', 'อื่น ๆ', 'อื่น']],
])

function enumFrom<T extends string>(
  raw: unknown,
  keys: readonly T[],
  labels: Readonly<Record<T, string>>,
  words: Map<string, T>,
): T | null {
  const s = planNorm(planSquash(raw))
  if (!s) return null
  for (const k of keys) if (s === k || s === planNorm(labels[k])) return k
  return words.get(s) ?? null
}

function labelsOf<T extends string>(keys: readonly T[], labels: Readonly<Record<T, string>>): string {
  return keys.map(k => labels[k]).join(' / ')
}

/** สถานะเช็คลิสต์: ชื่อไทย/อังกฤษ หรือ ใช่/ไม่ (ใช่ = เสร็จแล้ว ไม่ = ยังไม่เริ่ม) */
export function planParseTaskStatus(raw: unknown): PlanCell<PlanTaskStatus> {
  if (planIsBlank(raw)) return { value: null, error: null }
  const e = enumFrom(raw, PLAN_TASK_STATUSES, PLAN_TASK_STATUS_LABEL, TASK_STATUS_WORDS)
  if (e) return { value: e, error: null }
  const b = planBoolCell(raw)
  if (b.error === null && b.value !== null) return { value: b.value ? 'done' : 'todo', error: null }
  return { value: null, error: `อ่านค่า "${planSquash(raw)}" ไม่ได้ (ใช้ ${labelsOf(PLAN_TASK_STATUSES, PLAN_TASK_STATUS_LABEL)})` }
}

// สถานะ "ยังไม่ได้ติดต่อ" (ค่าเริ่มต้นของชีตแพลนงานแต่งทั่วไป) — แอปไม่มีสถานะนี้ (เวนเดอร์ = ร้านที่ติดต่อแล้ว)
// แถวที่มีชื่อ = แสดงว่าไม่นำเข้า ; แถวที่ไม่มีชื่อ (แถวว่างของเทมเพลตที่ใส่สถานะไว้ล่วงหน้า) = ข้ามเหมือนแถวว่าง
const VENDOR_NOT_CONTACTED_WORDS: ReadonlySet<string> = new Set(
  ['ยังไม่ได้ติดต่อ', 'ยังไม่ติดต่อ', 'not contacted', 'not yet contacted'].map(w => planNorm(w)),
)

/** สถานะเวนเดอร์เป็น "ยังไม่ได้ติดต่อ" */
export function planIsVendorNotContacted(raw: unknown): boolean {
  return VENDOR_NOT_CONTACTED_WORDS.has(planNorm(planSquash(raw)))
}

/** สถานะเวนเดอร์ */
export function planParseVendorStatus(raw: unknown): PlanCell<PlanVendorStatus> {
  if (planIsBlank(raw)) return { value: null, error: null }
  const e = enumFrom(raw, PLAN_VENDOR_STATUSES, PLAN_VENDOR_STATUS_LABEL, VENDOR_STATUS_WORDS)
  if (e) return { value: e, error: null }
  return { value: null, error: `อ่านค่า "${planSquash(raw)}" ไม่ได้ (ใช้ ${labelsOf(PLAN_VENDOR_STATUSES, PLAN_VENDOR_STATUS_LABEL)})` }
}

/** วิธีจ่าย */
export function planParsePayMethod(raw: unknown): PlanCell<PlanPayMethod> {
  if (planIsBlank(raw)) return { value: null, error: null }
  const e = enumFrom(raw, PLAN_PAY_METHODS, PLAN_PAY_METHOD_LABEL, PAY_METHOD_WORDS)
  if (e) return { value: e, error: null }
  return { value: null, error: `อ่านค่า "${planSquash(raw)}" ไม่ได้ (ใช้ ${labelsOf(PLAN_PAY_METHODS, PLAN_PAY_METHOD_LABEL)})` }
}

/**
 * ผู้รับผิดชอบ: เจ้าบ่าว / เจ้าสาว / ทั้งคู่ (หลายแบบ) ; ชื่ออื่น (เช่น "แม่เจ้าสาว") = อื่นๆ + ชื่อนั้น ;
 * "อื่นๆ" เฉยๆ = ผิด (ต้องมีชื่อ)
 */
export function planParseOwner(raw: unknown): { owner: PlanOwner | null; owner_other: string | null; error: string | null } {
  if (planIsBlank(raw)) return { owner: null, owner_other: null, error: null }
  const s = planSquash(raw)
  const e = enumFrom(s, PLAN_OWNERS, PLAN_OWNER_LABEL, OWNER_WORDS)
  if (e === 'other') return { owner: null, owner_other: null, error: 'ใส่ชื่อผู้รับผิดชอบแทนคำว่า "อื่นๆ"' }
  if (e) return { owner: e, owner_other: null, error: null }
  const t = planTextCell(s, PLAN_TEXT_MAX.ownerOther)
  if (t.error) return { owner: null, owner_other: null, error: `ชื่อผู้รับผิดชอบ${t.error}` }
  return { owner: 'other', owner_other: t.value, error: null }
}

// กลุ่มของที่ต้องเตรียม: ชื่อเต็มที่ใช้เป็นหัวข้อในชีตได้ (ตรงทั้งคำ)
const KIT_GROUP_EXACT = wordMap<PlanKitGroup>([
  ['ceremony', ['พิธี', 'พิธีการ', 'ของใช้ในพิธี', 'ของพิธี', 'ceremony']],
  ['attire', ['ชุด', 'การแต่งกาย', 'ชุดและเครื่องประดับ', 'เครื่องประดับ', 'เสื้อผ้า', 'attire', 'outfit', 'outfits', 'accessories']],
  ['beauty', ['แต่งหน้า', 'ทำผม', 'แต่งหน้าและทำผม', 'เครื่องสำอาง', 'beauty', 'makeup', 'make up', 'hair & makeup', 'hair and makeup']],
  ['emergency', ['ฉุกเฉิน', 'กระเป๋าฉุกเฉิน', 'ของฉุกเฉิน', 'ชุดปฐมพยาบาล', 'emergency', 'emergency kit', 'first aid']],
  ['docs', ['เอกสาร', 'เงิน', 'เงินสด', 'เอกสารสำคัญ', 'documents', 'docs', 'money']],
  ['reception', ['จุดต้อนรับ', 'ต้อนรับแขก', 'ต้อนรับ', 'โต๊ะลงทะเบียน', 'reception', 'welcome', 'guest table']],
  ['other', ['อื่นๆ', 'อื่น ๆ', 'อื่น', 'other', 'others', 'misc']],
])
// คำในช่อง "กลุ่ม" ที่ไม่ตรงทั้งคำ (ตรวจตามลำดับ — ฉุกเฉินก่อนชุด เพราะ "ชุดฉุกเฉิน")
const KIT_GROUP_KEYWORDS: readonly (readonly [PlanKitGroup, readonly string[]])[] = [
  ['emergency', ['ฉุกเฉิน', 'emergency', 'first aid', 'ปฐมพยาบาล']],
  ['beauty', ['แต่งหน้า', 'ทำผม', 'เครื่องสำอาง', 'beauty', 'makeup', 'make up', 'hair']],
  ['docs', ['เอกสาร', 'document', 'money', 'เงิน']],
  ['reception', ['ต้อนรับ', 'ลงทะเบียน', 'reception', 'welcome', 'guest']],
  ['ceremony', ['พิธี', 'ceremony', 'ขันหมาก', 'รดน้ำ']],
  ['attire', ['ชุด', 'แต่งกาย', 'เครื่องประดับ', 'รองเท้า', 'attire', 'dress', 'outfit', 'accessor', 'shoe']],
  ['other', ['อื่น', 'other', 'misc']],
]

/** กลุ่มจากชื่อที่ตรงทั้งคำ (ใช้ตรวจแถวหัวข้อกลุ่ม) */
export function planKitGroupExact(raw: unknown): PlanKitGroup | null {
  return enumFrom(raw, PLAN_KIT_GROUPS, PLAN_KIT_GROUP_LABEL, KIT_GROUP_EXACT)
}

/** ช่อง "กลุ่ม": ตรงทั้งคำ → มีคำสำคัญ → ไม่รู้จัก = อื่นๆ พร้อมหมายเหตุ (ไม่ขวางการนำเข้า) */
export function planParseKitGroup(raw: unknown): { value: PlanKitGroup | null; note: string | null } {
  if (planIsBlank(raw)) return { value: null, note: null }
  const exact = planKitGroupExact(raw)
  if (exact) return { value: exact, note: null }
  const s = planNorm(planSquash(raw))
  for (const [g, words] of KIT_GROUP_KEYWORDS) if (words.some(w => s.includes(planNorm(w)))) return { value: g, note: null }
  return { value: 'other', note: `กลุ่ม "${planSquash(raw)}" ไม่ตรงกับกลุ่มที่มี — ใส่ไว้ที่ "${PLAN_KIT_GROUP_LABEL.other}"` }
}

// ----- ช่วงเวลา -----
const UNIT_DAYS: readonly (readonly [RegExp, number])[] = [
  [/^(เดือน|months?|mos?|m)$/, 30.4375],
  [/^(สัปดาห์|อาทิตย์|weeks?|wks?|w)$/, 7],
  [/^(วัน|days?|d)$/, 1],
  [/^(ปี|years?|yrs?|y)$/, 365.25],
]
const NUM_UNIT_RE = /(\d+(?:\.\d+)?)\s*(?:(?:-|–|—|~|ถึง|to)\s*(\d+(?:\.\d+)?)\s*)?\+?\s*(เดือน|สัปดาห์|อาทิตย์|วัน|ปี|months?|mos?|weeks?|wks?|days?|years?|yrs?)(?![a-z])/
const PERIOD_WRAP_START_RE = /^(?:ช่วงเวลา|ช่วง|ล่วงหน้า|ภายใน|ประมาณ|มากกว่า|อย่างน้อย|อีก|เหลือ(?:อีก)?|within|about|at least|more than)\s*/
const PERIOD_WRAP_END_RE =
  /\s*(?:ก่อน(?:วัน)?(?:งาน|แต่ง(?:งาน)?)|ล่วงหน้า|ขึ้นไป|before(?: the)?(?: wedding)?|prior|out|to go|or more|\+)$/
const DAY_EXACT = new Set(
  ['วันงาน', 'วันจริง', 'วันแต่ง', 'วันแต่งงาน', 'เช้าวันงาน', 'ในวันงาน', 'wedding day', 'on the day', 'the day', 'day of', 'd-day', 'dday', 'day']
    .map(planNorm),
)
const AFTER_EXACT = new Set(
  ['หลังงาน', 'หลังแต่ง', 'หลังวันงาน', 'หลังจบงาน', 'หลังแต่งงาน', 'after', 'after wedding', 'after the wedding', 'post-wedding', 'post wedding']
    .map(planNorm),
)
const LAST_WEEK_RE = /สัปดาห์สุดท้าย|อาทิตย์สุดท้าย|last week|final week/

const BEFORE_PERIODS = PLAN_PERIODS.filter(p => p.key !== 'day' && p.key !== 'after')

function nearestBefore(days: number): PlanPeriod {
  let best = BEFORE_PERIODS[0]
  let bestDiff = Infinity
  for (const p of BEFORE_PERIODS) {
    const diff = Math.abs(p.months * 30.4375 + p.days - days)
    if (diff < bestDiff - 1e-9) { best = p; bestDiff = diff }
  }
  return best.key
}

/**
 * ช่วงเวลาจากข้อความ: ชื่อ/ชื่อย่อ/คีย์ ("ล่วงหน้า 6 เดือน", "6 เดือน", "m6") ; "9–11 เดือน" "1-2 สัปดาห์" "6 months" "1 ปี"
 * = ช่วงก่อนงานที่ใกล้ตัวเลขแรกที่สุด ; "วันงาน" ; "หลังงาน" / "after"
 * strict = ข้อความทั้งช่องต้องเป็นช่วงเวลาล้วน (ใช้ตรวจแถวหัวข้อในชีต) ; อ่านไม่ได้ → null
 */
export function planParsePeriod(raw: unknown, strict = false): PlanPeriod | null {
  const s = planNorm(planThaiDigits(planSquash(raw))).replace(/[:：]+$/, '').trim()
  if (!s) return null
  for (const p of PLAN_PERIODS) {
    if (s === p.key || s === planNorm(p.label) || s === planNorm(p.short)) return p.key
  }
  if (AFTER_EXACT.has(s)) return 'after'
  if (DAY_EXACT.has(s)) return 'day'
  if (LAST_WEEK_RE.test(s)) {
    if (!strict) return 'w1'
    const rest = s.replace(LAST_WEEK_RE, '').replace(PERIOD_WRAP_START_RE, '').replace(PERIOD_WRAP_END_RE, '').trim()
    return rest === '' ? 'w1' : null
  }
  const m = NUM_UNIT_RE.exec(s)
  if (m) {
    if (strict) {
      let rest = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).trim()
      rest = rest.replace(PERIOD_WRAP_START_RE, '').replace(PERIOD_WRAP_END_RE, '').replace(/[()\-–—.,]/g, '').trim()
      if (rest !== '') return null
    } else if (/หลัง|after|post/.test(s)) {
      return 'after'
    }
    const n = Math.min(Number(m[1]), m[2] !== undefined ? Number(m[2]) : Infinity)
    const unit = UNIT_DAYS.find(([re]) => re.test(m[3]))
    if (!unit || !Number.isFinite(n)) return null
    const days = n * unit[1]
    return days === 0 ? 'day' : nearestBefore(days)
  }
  if (strict) return null
  if (/หลัง(?:งาน|แต่ง|วันงาน|จบงาน)|\bafter\b|post-?wedding/.test(s)) return 'after'
  if (/วันงาน|วันจริง|วันแต่ง|wedding day|d-?day/.test(s)) return 'day'
  return null
}

/** แถวยอดรวมท้ายตาราง ("รวม", "ยอดรวม", "Total") */
export function planIsTotalRow(raw: unknown): boolean {
  const s = planNorm(planSquash(raw))
  return /^(?:รวม|ยอดรวม|รวมทั้งหมด|รวมทั้งสิ้น|รวมเงิน|รวมยอด|ยอดรวมทั้งหมด|total|grand total|sub ?total|sum)(?:\s|[:：]|$)/.test(s)
}

// ---------------------------------------------------------------------------------------------
// อ่านทั้งตาราง
// ---------------------------------------------------------------------------------------------

export interface PlanImportCtx {
  /** วันงาน (seat_events.event_date) — ใช้หาช่วงเวลาจากวันครบกำหนด และตัดสินปี 2 หลัก */
  eventDate: string
  /** วันนี้ (เวลาไทย) — วันที่จ่ายต้องไม่เลยวันนี้ */
  today: string
  canMoney: boolean
  /** ชื่อหมวดที่มีอยู่แล้วในงาน (ใช้รู้จักแถวหัวข้อหมวด) — หมวดเริ่มต้นรู้จักเสมอ */
  categoryNames?: readonly string[]
}

export interface PlanBuiltRow {
  /** เลขบรรทัดในข้อความที่วาง (ส่งเป็น row ให้เซิร์ฟเวอร์ — ผลตรวจกลับมาด้วยเลขนี้) */
  row: number
  data: PlanImportRow
  /** ปัญหาที่ต้องแก้ก่อนนำเข้า (มี = แถวนี้ส่งไม่ได้) */
  problems: string[]
  /** แจ้งให้รู้ ไม่ขวางการนำเข้า */
  notes: string[]
  /** แถวที่ระบบไม่ส่งเอง (หัวข้อช่วงเวลา/กลุ่ม/หมวด หรือแถวยอดรวม) — เหตุผล ; null = แถวข้อมูล */
  ignored: string | null
}

export interface PlanImportBuild {
  kind: PlanImportUiKind
  rows: PlanBuiltRow[]
  /** คำเตือนทั้งตาราง (อ่านวันที่แบบ เดือน/วัน/ปี, วันที่อ่านได้สองแบบ ฯลฯ) */
  warnings: string[]
  /** จำนวนแถวที่อ่าน (ไม่รวมหัวตารางและแถวว่าง ; รวมแถวหัวข้อ/ยอดรวม) */
  dataRows: number
  /** แถวที่จะนำเข้า (ไม่รวมแถวหัวข้อ/ยอดรวม) — ใช้กับเพดาน PLAN_LIMITS.importRows */
  sendRows: number
  /** เกิน PLAN_LIMITS.importRows */
  tooMany: boolean
}

function yearOf(key: string): number | null {
  return planIsDayKey(key) ? Number(key.slice(0, 4)) : null
}

type Cells = Record<string, string>

function textField(cells: Cells, key: string, label: string, max: number, problems: string[]): string | null {
  const r = planTextCell(cells[key], max)
  if (r.error) problems.push(`${label}${r.error}`)
  return r.value
}

/** แถวที่ไม่ส่ง (หัวตารางซ้ำ) — ข้อมูลขั้นต่ำไว้แสดงชื่อแถวในหน้าต่าง */
function placeholderRow(kind: PlanImportUiKind, line: number, text: string): PlanImportRow {
  switch (kind) {
    case 'tasks': return { row: line, title: text, period: 'm1' }
    case 'payments': return { row: line, title: text, amount: null }
    case 'timeline': return { row: line, activity: text }
    default: return { row: line, name: text }
  }
}

function labelOf(kind: PlanImportUiKind, key: string): string {
  return PLAN_IMPORT_FIELDS[kind].find(f => f.key === key)?.label ?? key
}

/**
 * ตาราง + การจับคู่ → แถวนำเข้า
 * - แถวที่ช่องที่ใช้ว่างหมดถูกข้าม (ไม่แสดง)
 * - วันที่ตัวเลขล้วน: ตัดสิน วัน/เดือน ทั้งคอลัมน์ (planDateColumn) แล้วเตือนเมื่อจำเป็น
 */
export function planBuildImport(
  kind: PlanImportUiKind,
  records: readonly PlanSheetRecord[],
  mapping: readonly string[],
  hasHeader: boolean,
  ctx: PlanImportCtx,
): PlanImportBuild {
  const body = hasHeader ? records.slice(1) : records.slice()
  const allowed = new Set(planImportFields(kind, ctx.canMoney).map(f => f.key))
  const colOf = new Map<string, number>()
  mapping.forEach((key, j) => { if (key && allowed.has(key) && !colOf.has(key)) colOf.set(key, j) })
  const eventYear = yearOf(ctx.eventDate) ?? yearOf(ctx.today) ?? new Date().getUTCFullYear()
  const warnings: string[] = []

  // วันที่: ตัดสินลำดับทีละคอลัมน์
  const dateOrder = new Map<string, PlanDateOrder>()
  const dateFields = PLAN_IMPORT_FIELDS[kind].filter(f => f.type === 'date' && colOf.has(f.key))
  for (const f of dateFields) {
    const j = colOf.get(f.key) as number
    const tokens: PlanDateToken[] = body.map(r => planDateToken(r.cells[j] ?? ''))
    const info = planDateColumn(tokens)
    dateOrder.set(f.key, info.order)
    if (info.monthFirst) warnings.push(`คอลัมน์วันที่อ่านแบบ เดือน/วัน/ปี (${f.label})`)
    else if (info.ambiguous > 0 && info.example) {
      warnings.push(
        `วันที่ ${info.ambiguous} แถวอ่านได้สองแบบ — ระบบอ่านเป็น วัน/เดือน/ปี (เช่น ${planDateExampleText(info.example, eventYear)}) · คอลัมน์ "${f.label}"`,
      )
    }
  }

  const knownCats = new Set<string>()
  for (const c of PLAN_DEFAULT_CATEGORIES) knownCats.add(planNorm(c.name))
  for (const n of ctx.categoryNames ?? []) knownCats.add(planNorm(n))

  const rows: PlanBuiltRow[] = []
  let curPeriod: PlanPeriod | null = null
  /** curPeriod มาจากแถวหัวข้อช่วงเวลา (true) หรือจากช่องช่วงเวลาของแถวข้อมูล = เซลล์ผสาน (false) */
  let curPeriodHeading = false
  let curGroup: PlanKitGroup | null = null
  let curCategory: string | null = null
  let defaultedPeriods = 0

  for (const rec of body) {
    const cells: Cells = {}
    let filled = 0
    colOf.forEach((j, key) => {
      const v = rec.cells[j] ?? ''
      cells[key] = v
      if (!planIsBlank(v)) filled++
    })
    if (filled === 0) continue
    const main = MAIN_FIELD[kind]
    const mainText = planSquash(cells[main] ?? '')
    const onlyKey = filled === 1 ? Array.from(colOf.keys()).find(k => !planIsBlank(cells[k])) ?? null : null
    const problems: string[] = []
    const notes: string[] = []

    // หัวตารางซ้ำกลางตาราง (ชีตที่แบ่งเป็นช่วงๆ มักมีหัวตารางทุกช่วง): ทุกช่องที่มีค่า = ชื่อช่องของคอลัมน์นั้นเอง
    if (filled >= 2) {
      let same = 0
      colOf.forEach((_j, key) => {
        const v = cells[key]
        if (!planIsBlank(v) && planHeaderField(kind, v)?.key === key) same++
      })
      if (same === filled) {
        rows.push({ row: rec.line, data: placeholderRow(kind, rec.line, mainText), problems, notes, ignored: 'หัวตารางซ้ำ' })
        continue
      }
    }

    // แถวหัวข้อในชีต: มีค่าช่องเดียว = ช่องหลักที่เป็นชื่อช่วงเวลา/กลุ่ม/หมวดล้วนๆ หรือช่องช่วงเวลา/กลุ่ม/หมวดเอง
    if (onlyKey) {
      const text = planSquash(cells[onlyKey])
      const header = (data: PlanImportRow, why: string) => {
        rows.push({ row: rec.line, data, problems, notes, ignored: why })
      }
      if (kind === 'tasks' && (onlyKey === main || onlyKey === 'period')) {
        const p = planParsePeriod(text, onlyKey === main)
        if (p) {
          curPeriod = p
          curPeriodHeading = true
          header({ row: rec.line, title: text, period: p }, `หัวข้อช่วงเวลา → ${PLAN_PERIOD_LABEL[p]}`)
          continue
        }
      }
      if (kind === 'kit' && (onlyKey === main || onlyKey === 'grp')) {
        const g = onlyKey === main ? planKitGroupExact(text) : planParseKitGroup(text).value
        if (g) {
          curGroup = g
          header({ row: rec.line, name: text, grp: g }, `หัวข้อกลุ่ม → ${PLAN_KIT_GROUP_LABEL[g]}`)
          continue
        }
      }
      if ((kind === 'payments' || kind === 'vendors') && (onlyKey === 'category' || (onlyKey === main && knownCats.has(planNorm(text))))) {
        const c = planTextCell(text, PLAN_TEXT_MAX.categoryName)
        if (!c.error && c.value) {
          curCategory = c.value
          header(kind === 'payments' ? { row: rec.line, title: text, amount: null } : { row: rec.line, name: text }, `หัวข้อหมวด → ${c.value}`)
          continue
        }
      }
    }
    if (kind === 'payments' && planIsTotalRow(mainText)) {
      rows.push({ row: rec.line, data: { row: rec.line, title: mainText, amount: null }, problems, notes, ignored: 'แถวยอดรวม' })
      continue
    }

    const date = (key: string): string | null => {
      const raw = cells[key]
      if (raw === undefined) return null
      const r = planDateFromToken(planDateToken(raw), dateOrder.get(key) ?? 'dmy', eventYear)
      if (r.error) problems.push(`${labelOf(kind, key)}: ${r.error}`)
      return r.value
    }
    // หมวด/ช่วงเวลา/กลุ่มที่ว่าง = ใช้ค่าจากแถวบน (เซลล์ที่ผสานในชีตคัดลอกมาเป็นค่าแถวแรก + ช่องว่างแถวถัดไป)
    const category = (): string | null => {
      const v = textField(cells, 'category', 'ชื่อหมวด', PLAN_TEXT_MAX.categoryName, problems)
      if (v) curCategory = v
      return v ?? curCategory
    }
    const required = (key: string, value: string | null) => {
      if (value === null && !problems.some(p => p.startsWith(labelOf(kind, key)))) problems.push(`กรุณาใส่${labelOf(kind, key)}`)
    }

    let data: PlanImportRow
    if (kind === 'tasks') {
      const title = textField(cells, 'title', labelOf(kind, 'title'), PLAN_TEXT_MAX.taskTitle, problems)
      required('title', title)
      const due = date('due_date')
      // ช่วงเวลาของแถว (สเปก §11 — ข้อความช่วงเวลา → วันครบกำหนด → 1 เดือน) เรียงตามความชัดเจน:
      //   1) ช่องช่วงเวลาของแถวนี้
      //   2) แถวหัวข้อช่วงเวลาด้านบน (ช่องว่าง) — หัวข้อ = กลุ่มที่ผู้ใช้จัดไว้เอง ; วันครบกำหนดของแถวเก็บเป็น "ตั้งเอง"
      //      (แบบเดียวกับในแอป: งานอยู่ในช่วงหนึ่ง + วันครบกำหนดตั้งเองได้)
      //   3) วันครบกำหนดของแถวนี้ (planPeriodForDue) — รวมถึงช่องช่วงเวลาที่เขียนไว้แต่อ่านไม่ได้
      //   4) ช่วงเวลาที่ยกมาจากแถวข้อมูลด้านบน (เซลล์ผสาน: ค่าอยู่แถวแรก แถวถัดไปว่าง) — เฉพาะช่องที่ว่างจริงและไม่มีวันครบกำหนด
      //   5) "1 เดือน" พร้อมหมายเหตุ
      //   ค่าจากแถวข้อมูลไม่ทับวันครบกำหนดของแถวอื่น (เดิมแถวเดียวที่มีช่วงเวลากำหนดช่วงให้ทุกแถวถัดไป)
      let period: PlanPeriod | null = null
      const periodRaw = cells.period
      const periodBlank = periodRaw === undefined || planIsBlank(periodRaw)
      if (periodRaw !== undefined && !periodBlank) {
        period = planParsePeriod(periodRaw)
        if (period) {
          curPeriod = period
          curPeriodHeading = false
        } else if (due) notes.push(`อ่านช่วงเวลา "${planSquash(periodRaw)}" ไม่ได้ — ใช้วันครบกำหนดแทน`)
        else if (curPeriod && curPeriodHeading) notes.push(`อ่านช่วงเวลา "${planSquash(periodRaw)}" ไม่ได้ — ใช้ช่วงเวลาตามหัวข้อด้านบนแทน`)
        else notes.push(`อ่านช่วงเวลา "${planSquash(periodRaw)}" ไม่ได้`)
      }
      if (!period && curPeriod && curPeriodHeading && (periodBlank || !due)) period = curPeriod
      if (!period && due) {
        period = planPeriodForDue(ctx.eventDate, due)
        notes.push(`ช่วงเวลาตามวันครบกำหนด: ${PLAN_PERIOD_LABEL[period]}`)
      }
      if (!period && periodBlank && curPeriod) period = curPeriod
      if (!period) {
        period = 'm1'
        defaultedPeriods++
        notes.push(`ไม่ระบุช่วงเวลา — ใส่ไว้ที่ "${PLAN_PERIOD_LABEL.m1}" (แก้ทีหลังได้)`)
      }
      const row: PlanImportTaskRow = { row: rec.line, title: title ?? '', period }
      const cat = category()
      if (cat) row.category = cat
      if (cells.owner !== undefined) {
        const o = planParseOwner(cells.owner)
        if (o.error) problems.push(`${labelOf(kind, 'owner')}: ${o.error}`)
        else if (o.owner) {
          row.owner = o.owner
          if (o.owner === 'other') row.owner_other = o.owner_other
        }
      }
      if (due) row.due_date = due
      if (cells.status !== undefined) {
        const st = planParseTaskStatus(cells.status)
        if (st.error) problems.push(`${labelOf(kind, 'status')}: ${st.error}`)
        else if (st.value) row.status = st.value
      }
      const note = textField(cells, 'note', labelOf(kind, 'note'), PLAN_TEXT_MAX.taskNote, problems)
      if (note) row.note = note
      data = row
    } else if (kind === 'vendors') {
      if (cells.status !== undefined && planIsVendorNotContacted(cells.status)) {
        category() // หมวดของแถวนี้ยังใช้กับแถวถัดไปที่ช่องหมวดว่าง (เซลล์ผสาน)
        if (planIsBlank(cells.name ?? '')) continue
        rows.push({
          row: rec.line,
          data: { row: rec.line, name: mainText },
          problems,
          notes,
          ignored: 'สถานะ "ยังไม่ได้ติดต่อ" (เวนเดอร์ในแอปคือร้านที่ติดต่อแล้ว)',
        })
        continue
      }
      const name = textField(cells, 'name', labelOf(kind, 'name'), PLAN_TEXT_MAX.vendorName, problems)
      required('name', name)
      const row: PlanImportVendorRow = { row: rec.line, name: name ?? '' }
      const contact = textField(cells, 'contact_name', labelOf(kind, 'contact_name'), PLAN_TEXT_MAX.contactName, problems)
      if (contact) row.contact_name = contact
      const cat = category()
      if (cat) row.category = cat
      if (cells.status !== undefined) {
        const st = planParseVendorStatus(cells.status)
        if (st.error) problems.push(`${labelOf(kind, 'status')}: ${st.error}`)
        else if (st.value) row.status = st.value
      }
      const address = textField(cells, 'address', labelOf(kind, 'address'), PLAN_TEXT_MAX.address, problems)
      if (address) row.address = address
      if (cells.phone !== undefined) {
        const p = planCleanPhone(cells.phone)
        if (p.error) problems.push(`${labelOf(kind, 'phone')}${p.error}`)
        else if (p.value) row.phone = p.value
      }
      if (cells.website !== undefined) {
        const w = planCleanWebsite(cells.website)
        if (w.error) problems.push(`${labelOf(kind, 'website')}${w.error}`)
        else if (w.value) row.website = w.value
      }
      const line = textField(cells, 'line_id', labelOf(kind, 'line_id'), PLAN_TEXT_MAX.lineId, problems)
      if (line) row.line_id = line
      if (cells.capacity !== undefined) {
        const c = planIntCell(cells.capacity, 0, PLAN_MAX_CAPACITY)
        if (c.error) problems.push(`${labelOf(kind, 'capacity')}: ${c.error}`)
        else if (c.value !== null) row.capacity = c.value
      }
      if (cells.price !== undefined && ctx.canMoney) {
        const p = planMoneyCell(cells.price)
        if (p.error) problems.push(`${labelOf(kind, 'price')}: ${p.error}`)
        else if (p.value !== null) row.price = p.value
      }
      const note = textField(cells, 'note', labelOf(kind, 'note'), PLAN_TEXT_MAX.vendorNote, problems)
      if (note) row.note = note
      data = row
    } else if (kind === 'payments') {
      const title = textField(cells, 'title', labelOf(kind, 'title'), PLAN_TEXT_MAX.paymentTitle, problems)
      required('title', title)
      let amount: number | null = null
      if (cells.amount !== undefined) {
        const a = planMoneyCell(cells.amount, { positive: true })
        if (a.error) problems.push(`${labelOf(kind, 'amount')}${a.error === 'ต้องมากกว่า 0' ? 'ต้องมากกว่า 0' : `: ${a.error}`}`)
        amount = a.value
      }
      if (amount === null && !problems.some(p => p.startsWith(labelOf(kind, 'amount')))) problems.push(`กรุณาใส่${labelOf(kind, 'amount')}`)
      const row: PlanImportPaymentRow = { row: rec.line, title: title ?? '', amount }
      const vendor = textField(cells, 'vendor', 'ชื่อเวนเดอร์', PLAN_TEXT_MAX.vendorName, problems)
      if (vendor) row.vendor = vendor
      const cat = category()
      if (cat) row.category = cat
      const due = date('due_date')
      if (due) row.due_date = due
      let paid: boolean | null = null
      if (cells.paid !== undefined) {
        const b = planBoolCell(cells.paid)
        if (b.error) problems.push(`${labelOf(kind, 'paid')}: ${b.error}`)
        else paid = b.value
      }
      const paidDate = date('paid_date')
      if (paidDate) {
        if (paid === false) problems.push('มีวันที่จ่าย แต่ช่อง "จ่ายแล้ว" บอกว่ายังไม่จ่าย')
        else {
          paid = true
          if (planIsDayKey(ctx.today) && paidDate > ctx.today) problems.push('วันที่จ่ายต้องไม่เลยวันนี้')
          row.paid_date = paidDate
        }
      }
      if (paid !== null) row.paid = paid
      if (cells.paid_method !== undefined) {
        const m = planParsePayMethod(cells.paid_method)
        if (m.error) problems.push(`${labelOf(kind, 'paid_method')}: ${m.error}`)
        else if (m.value) {
          if (paid) row.paid_method = m.value
          else notes.push(`ไม่ได้ใส่วิธีจ่าย (${PLAN_PAY_METHOD_LABEL[m.value]}) เพราะรายการนี้ยังไม่จ่าย`)
        }
      }
      if (paid && !paidDate) notes.push('จ่ายแล้วแต่ไม่มีวันที่จ่าย — ใช้วันนี้')
      const note = textField(cells, 'note', labelOf(kind, 'note'), PLAN_TEXT_MAX.paymentNote, problems)
      if (note) row.note = note
      data = row
    } else if (kind === 'timeline') {
      const activity = textField(cells, 'activity', labelOf(kind, 'activity'), PLAN_TEXT_MAX.activity, problems)
      required('activity', activity)
      const row: PlanImportTimelineRow = { row: rec.line, activity: activity ?? '' }
      let endFromRange: string | null = null
      if (cells.time_at !== undefined) {
        const t = planTimeCell(cells.time_at)
        if (t.error) problems.push(`${labelOf(kind, 'time_at')}: ${t.error}`)
        else if (t.value) {
          row.time_at = t.value
          endFromRange = t.end
        }
      }
      if (cells.time_end !== undefined && !planIsBlank(cells.time_end)) {
        const t = planTimeCell(cells.time_end)
        if (t.error) problems.push(`${labelOf(kind, 'time_end')}: ${t.error}`)
        else if (t.value) row.time_end = t.end ?? t.value
      } else if (endFromRange) {
        row.time_end = endFromRange
      }
      const person = textField(cells, 'person', labelOf(kind, 'person'), PLAN_TEXT_MAX.person, problems)
      if (person) row.person = person
      if (cells.phone !== undefined) {
        const p = planCleanPhone(cells.phone)
        if (p.error) problems.push(`${labelOf(kind, 'phone')}${p.error}`)
        else if (p.value) row.phone = p.value
      }
      const note = textField(cells, 'note', labelOf(kind, 'note'), PLAN_TEXT_MAX.timelineNote, problems)
      if (note) row.note = note
      data = row
    } else {
      const name = textField(cells, 'name', labelOf(kind, 'name'), PLAN_TEXT_MAX.kitName, problems)
      required('name', name)
      const row: PlanImportKitRow = { row: rec.line, name: name ?? '' }
      let grp: PlanKitGroup | null = null
      if (cells.grp !== undefined && !planIsBlank(cells.grp)) {
        const g = planParseKitGroup(cells.grp)
        grp = g.value
        if (grp) curGroup = grp
        if (g.note) notes.push(g.note)
      }
      if (!grp && curGroup) grp = curGroup
      if (grp) row.grp = grp
      if (cells.qty !== undefined) {
        const q = planIntCell(cells.qty, 1, PLAN_MAX_QTY)
        if (q.error) problems.push(`${labelOf(kind, 'qty')}: ${q.error}`)
        else if (q.value !== null) row.qty = q.value
      }
      if (cells.prepared !== undefined) {
        const b = planBoolCell(cells.prepared)
        if (b.error) problems.push(`${labelOf(kind, 'prepared')}: ${b.error}`)
        else if (b.value !== null) row.prepared = b.value
      }
      const note = textField(cells, 'note', labelOf(kind, 'note'), PLAN_TEXT_MAX.kitNote, problems)
      if (note) row.note = note
      data = row
    }
    rows.push({ row: rec.line, data, problems, notes, ignored: null })
  }

  if (kind === 'tasks' && defaultedPeriods > 0 && !colOf.has('period') && !colOf.has('due_date')) {
    warnings.push(`ไม่มีคอลัมน์ช่วงเวลาหรือวันครบกำหนด — ${defaultedPeriods} รายการจะอยู่ในช่วง "${PLAN_PERIOD_LABEL.m1}" (ย้ายทีหลังได้)`)
  }
  // แถวที่อ่าน (ไม่นับแถวว่าง) ; เพดาน 500 นับเฉพาะแถวที่จะส่ง (ไม่นับแถวหัวข้อ/ยอดรวม)
  const dataRows = rows.length
  const sendRows = rows.filter(r => r.ignored === null).length
  return { kind, rows, warnings, dataRows, sendRows, tooMany: sendRows > PLAN_LIMITS.importRows }
}

/** แถวที่ส่งให้เซิร์ฟเวอร์ได้ (ไม่ใช่หัวข้อ/ยอดรวม และไม่มีปัญหา) */
export function planSendableRows(build: PlanImportBuild): PlanBuiltRow[] {
  return build.rows.filter(r => r.ignored === null && r.problems.length === 0)
}

/** ช่วงเวลาที่ใช้แสดง (ป้ายสั้น) — ตัวช่วยของหน้าต่าง */
export function planPeriodShort(p: PlanPeriod): string {
  return planPeriodDef(p).short
}
