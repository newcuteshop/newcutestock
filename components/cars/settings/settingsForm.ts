// ===== ตั้งค่าร้านเช่ารถ: ค่าในช่องกรอก ↔ car_settings + ตรวจข้อมูลก่อนส่ง =====
// ฐานข้อมูล (car_save_settings) ไม่ตรวจทีละช่อง มีแค่เพดานรวม 200,000 ไบต์ → กติกาทั้งหมดอยู่ที่ไฟล์นี้ (ไม่มี React)
// ส่งเฉพาะคีย์ที่แก้ ; รายการตรวจ มุมรูป และข้อสัญญาที่เหมือนชุดมาตรฐาน เก็บเป็น [] เพื่อให้ได้ข้อความใหม่เมื่อระบบปรับปรุงภายหลัง
import { yearBad } from '@/components/cars/customers/customerModel'
import { inked, parseCarSettings, type CarBank, type CarClause, type CarSettings } from '@/lib/cars'
import { CLAUSE_VARS, DEFAULT_CAR_CHECKLIST, DEFAULT_CAR_CLAUSES, DEFAULT_PHOTO_SPOTS, freshClauses } from '@/lib/carsContract'
import { parseMoneyInput } from '@/lib/money'
import { parsePromptPayId } from '@/lib/promptpay'
import { BANK_FIELD_MAX, MAX_BANK_ACCOUNTS, bankErrorKey, clean, newBankKey, type BankRow } from '@/components/rental/settings/settingsForm'
import type { LineDraft } from '@/components/cars/kit/ui'

// ---------- ช่องข้อความ: ความยาวสูงสุด ----------
export const TEXT_MAX = {
  shop_name: 80, lessor_name: 150, lessor_id_no: 40, lessor_address: 400, signer: 120, sign_name: 120, phone: 60, email: 120, line_id: 80, facebook: 200, promptpay: 30, promptpay_name: 120,
  energy_rule: 300, area: 300, vat_from: 10,
} as const
export type TextKey = keyof typeof TEXT_MAX

// ---------- ช่องตัวเลข ----------
interface NumRule { unit: string; min: number; max: number; whole?: boolean }
export const NUM_RULES = {
  grace_hours: { unit: 'ชม.', min: 0, max: 12 },
  late_fee_hour: { unit: 'บาท/ชม.', min: 0, max: 100_000 },
  late_day_after: { unit: 'ชม.', min: 1, max: 23, whole: true },
  buffer_hours: { unit: 'ชม.', min: 0, max: 72, whole: true },
  hold_hours: { unit: 'ชม.', min: 1, max: 720, whole: true },
  booking_money: { unit: 'บาท', min: 0, max: 9_999_999 },
  deposit: { unit: 'บาท', min: 0, max: 9_999_999 },
  km_per_day: { unit: 'กม./วัน', min: 0, max: 5_000, whole: true }, // 0 = ไม่จำกัด ; เพดานเดียวกับช่องของรถแต่ละคัน
  over_km_fee: { unit: 'บาท/กม.', min: 0, max: 100_000 },
  energy_min: { unit: '%', min: 0, max: 95, whole: true }, // 0 = ใช้ energy_rule เหมือนรถน้ำมัน
  energy_fee: { unit: 'บาท/1%', min: 0, max: 100_000 },
  clean_fee: { unit: 'บาท', min: 0, max: 9_999_999 },
  smoke_fee: { unit: 'บาท', min: 0, max: 9_999_999 },
  scratch_fee: { unit: 'บาท/รอย', min: 0, max: 100_000 }, // 0 = ไม่ใช้
  deductible: { unit: 'บาท', min: 0, max: 9_999_999 },
  deposit_return_days: { unit: 'วัน', min: 1, max: 45, whole: true },
  min_photos: { unit: 'รูป', min: 0, max: 20, whole: true }, // ฐานข้อมูลอ่านเป็นจำนวนเต็ม: เก็บทศนิยม = ปิดงานส่งรถไม่ได้ทั้งร้าน
} as const satisfies Record<string, NumRule>
export type NumKey = keyof typeof NUM_RULES

// ---------- รายการข้อความ ----------
export const LIST_RULES = {
  staff: { max: 40, len: 80, need: false },
  places: { max: 40, len: 600, need: false }, // ชื่อ + ลิงก์แผนที่
  sources: { max: 40, len: 80, need: false },
  checklist: { max: 60, len: 200, need: true },
  photo_spots: { max: 20, len: 120, need: true },
} as const
export type ListKey = keyof typeof LIST_RULES
export const LIST_DEFAULTS: Partial<Record<ListKey, readonly string[]>> = { checklist: DEFAULT_CAR_CHECKLIST, photo_spots: DEFAULT_PHOTO_SPOTS }

export const MAX_EXTRAS = 30
export const MAX_CLAUSES = 40
export const CLAUSE_TITLE_MAX = 150
export const CLAUSE_BODY_MAX = 3000
const SIGN_MAX = 40_000 // ลายเซ็นปกติ 2,000–8,000 ตัวอักษร ; ตั้งค่าทั้งร้านรวมกันมีเพดาน
const MAX_BYTES = 150_000 // ต่ำกว่าเพดาน 200,000 ของตาราง เผื่อส่วนหัวของข้อมูล

export interface Row { key: string; text: string }
/** base = ลำดับในชุดมาตรฐานที่ข้อนี้มาจาก (null = ข้อที่ร้านเพิ่มเอง) */
export interface ClauseRow { key: string; title: string; body: string; base: number | null }
export type SettingsForm = Record<TextKey | NumKey, string> & Record<ListKey, Row[]> & {
  vat: boolean
  logo_path: string
  sign_ink: string
  banks: BankRow[]
  extras: LineDraft[]
  clauses: ClauseRow[]
}
export type FormKey = keyof SettingsForm

// ---------- แท็บ ----------
export type TabKey = 'shop' | 'money' | 'rules' | 'handover' | 'options' | 'clauses'
export const TAB_LABEL: Readonly<Record<TabKey, string>> = { shop: 'ร้าน', money: 'การเงิน', rules: 'กติกาเช่า', handover: 'ส่ง-รับรถ', options: 'ตัวเลือก', clauses: 'ข้อสัญญา' }
export const TAB_KEYS: Readonly<Record<TabKey, readonly FormKey[]>> = {
  shop: ['logo_path', 'shop_name', 'phone', 'email', 'line_id', 'facebook', 'lessor_name', 'lessor_id_no', 'lessor_address', 'signer', 'sign_name', 'sign_ink', 'vat', 'vat_from'],
  money: ['promptpay', 'promptpay_name', 'banks'],
  rules: ['grace_hours', 'late_fee_hour', 'late_day_after', 'buffer_hours', 'hold_hours', 'booking_money', 'deposit', 'deposit_return_days', 'km_per_day', 'over_km_fee', 'energy_min', 'energy_fee', 'clean_fee', 'smoke_fee', 'scratch_fee', 'deductible', 'energy_rule', 'area'],
  handover: ['staff', 'places', 'min_photos', 'photo_spots', 'checklist'],
  options: ['extras', 'sources'],
  clauses: ['clauses'],
}
export const TABS = Object.keys(TAB_LABEL) as TabKey[]
export const FORM_KEYS = TABS.flatMap(t => TAB_KEYS[t])
export const isTab = (v: string): v is TabKey => (TABS as string[]).includes(v)

// ---------- ค่าที่บันทึกไว้ → ช่องกรอก ----------
let seq = 0
export const newKey = () => `r${++seq}`
export const toRows = (list: readonly string[]): Row[] => list.map(text => ({ key: newKey(), text }))
export function toClauseRows(list: readonly CarClause[]): ClauseRow[] {
  const used = new Set<number>()
  return list.map(c => {
    const base = DEFAULT_CAR_CLAUSES.findIndex((d, i) => !used.has(i) && (d.title === c.title || d.body === c.body))
    if (base >= 0) used.add(base)
    return { key: newKey(), title: c.title, body: c.body, base: base >= 0 ? base : null }
  })
}
const TEXT_KEYS = Object.keys(TEXT_MAX) as TextKey[]
const NUM_KEYS = Object.keys(NUM_RULES) as NumKey[]
const LIST_KEYS = Object.keys(LIST_RULES) as ListKey[]

export function toForm(s: CarSettings): SettingsForm {
  const f = { vat: s.vat, logo_path: s.logo_path, sign_ink: s.sign_ink } as SettingsForm
  for (const k of TEXT_KEYS) f[k] = s[k]
  for (const k of NUM_KEYS) f[k] = String(s[k] ?? 0) // km_per_day null = ไม่จำกัด = 0
  for (const k of LIST_KEYS) f[k] = toRows(s[k].length > 0 ? s[k] : LIST_DEFAULTS[k] ?? [])
  f.banks = s.banks.map(b => ({ key: newBankKey(), bank: b.bank, account_no: b.no, account_name: b.name }))
  f.extras = s.extras.map(x => ({ key: newKey(), name: x.name, amount: String(x.amount) }))
  f.clauses = toClauseRows(s.clauses.length > 0 ? freshClauses(s.clauses) : DEFAULT_CAR_CLAUSES)
  return f
}

// ---------- ช่องกรอก → ค่าที่ส่งไปบันทึก ----------
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const tooLong = (max: number) => `ยาวเกินไป (ไม่เกิน ${max.toLocaleString('en-US')} ตัวอักษร)`
const REQUIRED: Partial<Record<TextKey, string>> = { energy_rule: 'ใส่ข้อตกลง เช่น รับเต็ม คืนเต็ม', area: 'ใส่พื้นที่ใช้รถ เช่น ทั่วราชอาณาจักรไทย' }

function readNumber(k: NumKey, raw: string): { value?: number; error?: string } {
  const r: NumRule = NUM_RULES[k]
  if (!raw.trim()) return { error: r.min === 0 ? 'ใส่ตัวเลข (ไม่ใช้ = ใส่ 0)' : 'ใส่ตัวเลข' }
  const n = parseMoneyInput(raw)
  if (n === null) return { error: 'ใส่เป็นตัวเลขเท่านั้น' }
  if (n < r.min || n > r.max) return { error: `ใส่ได้ตั้งแต่ ${r.min.toLocaleString('en-US')} ถึง ${r.max.toLocaleString('en-US')}` }
  if (r.whole && !Number.isInteger(n)) return { error: 'ใส่เป็นจำนวนเต็ม ไม่มีจุดทศนิยม' }
  return { value: n }
}

/** จัดช่องที่ระบบเติมให้เหมือนกันหมด: {{ deposit }} → {{deposit}} (ตัวแทนที่ข้อระยะทางเทียบตัวอักษรตรงๆ) */
const tidyVars = (s: string) => s.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, '{{$1}}')
export const clauseValue = (c: ClauseRow): CarClause => ({ title: clean(c.title) ?? '', body: tidyVars(clean(c.body) ?? '') })

export type Values = Partial<Record<FormKey, unknown>>
/** errors: คีย์ = ชื่อช่อง หรือ 'ชื่อช่อง.แถว' ('clauses.<key>.title', 'staff.<key>', 'bank_accounts.0.bank') ; ช่องที่ผิดไม่มีใน values */
export function collect(f: SettingsForm): { values: Values; errors: Record<string, string> } {
  const values: Values = { vat: f.vat, logo_path: f.logo_path, sign_ink: f.sign_ink }
  const errors: Record<string, string> = {}

  for (const k of TEXT_KEYS) {
    const v = clean(f[k]) ?? ''
    if (v.length > TEXT_MAX[k]) errors[k] = tooLong(TEXT_MAX[k])
    else if (!v && REQUIRED[k]) errors[k] = REQUIRED[k] as string
    else values[k] = v
  }
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(values.email))) { errors.email = 'อีเมลไม่ถูกต้อง เช่น shop@example.com'; delete values.email }
  const late = f.vat && values.vat_from ? yearBad(String(values.vat_from)) : ''
  if (late) { errors.vat_from = late; delete values.vat_from }
  if (values.phone && String(values.phone).replace(/[^0-9๐-๙]/g, '').length < 9) { errors.phone = 'เบอร์โทรไม่ครบ (9 หลักขึ้นไป)'; delete values.phone }
  // ชื่อกับลายเซ็นร้านบันทึกคู่กันเสมอ
  if (!!values.sign_name !== !!f.sign_ink || (f.sign_ink && !inked(f.sign_ink)) || f.sign_ink.length > SIGN_MAX) {
    if (f.sign_ink && !values.sign_name) errors.sign_name ??= 'ใส่ชื่อผู้เซ็น'
    else errors.sign_ink = !f.sign_ink ? 'เซ็นชื่อในช่องนี้ หรือลบชื่อด้านบนออก' : !inked(f.sign_ink) ? 'ลายเซ็นสั้นเกินไป เซ็นใหม่อีกครั้ง' : 'ลายเซ็นยาวเกินไป กดเซ็นใหม่แล้วเซ็นให้สั้นลง'
    delete values.sign_name
    delete values.sign_ink
  }
  if (values.promptpay) {
    const id = parsePromptPayId(String(values.promptpay))
    if (id) values.promptpay = id.display
    else { errors.promptpay = 'ต้องเป็นเบอร์มือถือ 10 หลัก เลขบัตรประชาชน/เลขผู้เสียภาษี 13 หลัก หรือเลขวอลเล็ต 15 หลัก'; delete values.promptpay }
  }

  for (const k of NUM_KEYS) {
    const { value, error } = readNumber(k, f[k])
    if (error) errors[k] = error
    else values[k] = value
  }
  if (typeof values.late_day_after === 'number' && typeof values.grace_hours === 'number' && values.late_day_after < values.grace_hours) {
    errors.late_day_after = 'ต้องไม่น้อยกว่าเวลาผ่อนผัน'
    delete values.late_day_after
  }

  for (const k of LIST_KEYS) {
    const rule = LIST_RULES[k], seen = new Set<string>(), out: string[] = []
    let bad = ''
    for (const r of f[k]) {
      const v = clean(r.text)
      if (v === null) continue
      const err = v.length > rule.len ? tooLong(rule.len) : seen.has(v) ? 'ซ้ำกับบรรทัดก่อนหน้า' : ''
      if (err) { errors[`${k}.${r.key}`] = err; bad = err }
      seen.add(v)
      out.push(v)
    }
    if (rule.need && out.length === 0) errors[k] = 'ต้องมีอย่างน้อย 1 รายการ'
    else if (out.length > rule.max) errors[k] = `ใส่ได้ไม่เกิน ${rule.max} รายการ`
    // รถน้ำมันจะไม่เห็นข้อที่ลงท้าย (รถไฟฟ้า) : ถ้าไม่เหลือสักข้อ ปิดงานส่งรถไม่ได้
    else if (k === 'checklist' && out.every(x => x.includes('(รถไฟฟ้า)'))) errors[k] = 'ต้องมีข้อที่ใช้กับรถทุกแบบอย่างน้อย 1 ข้อ'
    else if (!bad) values[k] = same(out, LIST_DEFAULTS[k]) ? [] : out
  }

  const banks: CarBank[] = []
  let bankBad = false
  f.banks.forEach((b, i) => {
    const row: CarBank = { bank: clean(b.bank) ?? '', no: clean(b.account_no) ?? '', name: clean(b.account_name) ?? '' }
    if (!row.bank && !row.no && !row.name) return
    for (const [field, v, text] of [['bank', row.bank, 'ใส่ชื่อธนาคาร'], ['account_no', row.no, 'ใส่เลขบัญชี'], ['account_name', row.name, 'ใส่ชื่อบัญชี']] as const) {
      const err = !v ? text : v.length > BANK_FIELD_MAX ? tooLong(BANK_FIELD_MAX) : ''
      if (err) { errors[bankErrorKey(i, field)] = err; bankBad = true }
    }
    banks.push(row)
  })
  if (banks.length > MAX_BANK_ACCOUNTS) errors.bank_accounts = `ใส่ได้ไม่เกิน ${MAX_BANK_ACCOUNTS} บัญชี`
  else if (!bankBad) values.banks = banks

  const extras: { name: string; amount: number }[] = []
  f.extras.forEach((x, i) => {
    const name = clean(x.name) ?? '', amount = parseMoneyInput(x.amount)
    if (!name && !x.amount.trim()) return
    if (!name || amount === null) errors.extras ??= `รายการที่ ${i + 1} ต้องใส่ทั้งชื่อและราคา (ฟรี = ใส่ 0)`
    else if (amount < 0 || amount > 9_999_999) errors.extras ??= `ราคารายการที่ ${i + 1} ไม่ถูกต้อง`
    else if (extras.some(e => e.name === name)) errors.extras ??= `"${name}" มีซ้ำ`
    else extras.push({ name, amount })
  })
  if (extras.length > MAX_EXTRAS) errors.extras ??= `ใส่ได้ไม่เกิน ${MAX_EXTRAS} รายการ`
  if (!errors.extras) values.extras = extras

  const clauses = f.clauses.map(clauseValue)
  let clauseBad = false
  clauses.forEach((c, i) => {
    for (const [field, max, text] of [['title', CLAUSE_TITLE_MAX, 'ใส่ชื่อข้อ'], ['body', CLAUSE_BODY_MAX, 'ใส่ข้อความของข้อนี้']] as const) {
      const err = !c[field] ? text : c[field].length > max ? tooLong(max) : ''
      if (err) { errors[`clauses.${f.clauses[i].key}.${field}`] = err; clauseBad = true }
    }
  })
  if (clauses.length === 0) errors.clauses = 'ต้องมีอย่างน้อย 1 ข้อ (กดคืนค่าทั้งหมดเพื่อใช้ชุดมาตรฐาน)'
  else if (clauses.length > MAX_CLAUSES) errors.clauses = `ใส่ได้ไม่เกิน ${MAX_CLAUSES} ข้อ`
  else if (!clauseBad) {
    if (same(clauses, DEFAULT_CAR_CLAUSES)) values.clauses = []
    else if (new TextEncoder().encode(JSON.stringify({ ...values, clauses })).length > MAX_BYTES) errors.clauses = 'ข้อความสัญญารวมกันยาวเกินไป ตัดให้สั้นลงก่อนบันทึก'
    else values.clauses = clauses
  }
  return { values, errors }
}

/** คีย์ที่แก้แล้วยังไม่บันทึก (รวมช่องที่พิมพ์ผิดอยู่) ; ต่างแค่ช่องว่างหรือลูกน้ำ = ไม่นับ */
export const changedKeys = (now: Values, was: Values): FormKey[] => FORM_KEYS.filter(k => !same(now[k], was[k]))
/** ช่องของฟอร์มที่ข้อผิดพลาดนี้อยู่ */
export const keyOfError = (e: string): FormKey => (e.startsWith('bank_accounts') ? 'banks' : (e.split('.')[0] as FormKey))
export const tabOf = (k: FormKey): TabKey => TABS.find(t => TAB_KEYS[t].includes(k)) ?? 'shop'

/** หลังบันทึก: ช่องที่ค่าตรงกันคงไว้ตามที่พิมพ์ (แถวไม่ขยับ โฟกัสไม่หลุด) ที่เหลือใช้ค่าล่าสุดจากฐานข้อมูล */
export function mergeSaved(f: SettingsForm, next: CarSettings): SettingsForm {
  const fresh = toForm(next), changed = changedKeys(collect(f).values, collect(fresh).values)
  return { ...f, ...Object.fromEntries(changed.map(k => [k, fresh[k]])) }
}

/** ค่าที่ใช้คำนวณตัวอย่าง: ที่บันทึกไว้ ทับด้วยช่องที่พิมพ์ถูกแล้ว */
export function liveSettings(saved: CarSettings, values: Values): CarSettings {
  return parseCarSettings({ ...saved, km_per_day: saved.km_per_day ?? 0, ...values })
}

// ---------- ตรวจข้อสัญญา (เตือน ไม่ห้ามบันทึก) ----------
const own = (k: string) => Object.prototype.hasOwnProperty.call(CLAUSE_VARS, k)
/** ช่อง {…} ที่ระบบเติมให้ไม่ได้ ซึ่งจะพิมพ์ออกมาทั้งวงเล็บในสัญญา */
export function badVars(text: string): string[] {
  const group = /\{+[^{}]*\}+/g
  const bad = (text.match(group) ?? []).filter(m => { const k = /^\{\{\s*([a-z_]+)\s*\}\}$/.exec(m); return !k || !own(k[1]) })
  const loose = /[{}]/.exec(text.replace(group, ''))
  return Array.from(new Set(loose ? [...bad, loose[0]] : bad))
}
/** 'ตามข้อ 4' ที่ชี้ผิดข้อเพราะย้าย/เอาข้ออื่นออก */
export function staleRef(rows: readonly ClauseRow[], c: ClauseRow): string {
  const refs = (s: string) => Array.from(s.matchAll(/ข้อ\s*(\d+)/g), m => Number(m[1]))
  const original = c.base === null ? [] : refs(DEFAULT_CAR_CLAUSES[c.base].body)
  for (const n of refs(c.body)) {
    if (n > rows.length) return `อ้างถึงข้อ ${n} แต่สัญญามี ${rows.length} ข้อ`
    if (!original.includes(n)) continue
    const at = rows.findIndex(r => r.base === n - 1)
    if (at !== n - 1) return at < 0 ? `อ้างถึงข้อ ${n} แต่เรื่องนั้นถูกเอาออกแล้ว` : `อ้างถึงข้อ ${n} แต่เรื่องนั้นย้ายไปเป็นข้อ ${at + 1}`
  }
  return ''
}
export function clauseWarnings(rows: readonly ClauseRow[], c: ClauseRow): string[] {
  const bad = badVars(`${c.title}\n${c.body}`), ref = staleRef(rows, c)
  return [...(bad.length > 0 ? [`ระบบไม่รู้จัก ${bad.join(' ')} จะพิมพ์ออกมาตามนี้ในสัญญา`] : []), ...(ref ? [ref] : [])]
}
export const isEdited = (c: ClauseRow) => c.base !== null && !same(clauseValue(c), DEFAULT_CAR_CLAUSES[c.base])

export function moveRow<T>(rows: readonly T[], i: number, by: -1 | 1): T[] {
  const to = i + by
  if (to < 0 || to >= rows.length) return [...rows]
  const next = [...rows]
  ;[next[i], next[to]] = [next[to], next[i]]
  return next
}

// ---------- ร่างที่ยังไม่บันทึก (เผลอปัดย้อนกลับบนมือถือ/แท็บถูกปิดเพราะหน่วยความจำ) ----------
const DRAFT_KEY = 'cars-settings-draft'
export function saveDraft(f: SettingsForm, keys: readonly FormKey[]): void {
  try {
    if (keys.length === 0) sessionStorage.removeItem(DRAFT_KEY)
    else sessionStorage.setItem(DRAFT_KEY, JSON.stringify(Object.fromEntries(keys.map(k => [k, f[k]]))))
  } catch { /* โหมดส่วนตัวของ Safari เก็บไม่ได้ */ }
}
/** ทับเฉพาะช่องที่แก้ค้างไว้ ; ไม่มีร่าง/อ่านไม่ได้ → null */
export function loadDraft(current: SettingsForm): SettingsForm | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as Record<string, unknown> | null
    if (!raw) return null
    const next = { ...current } as Record<FormKey, unknown>
    for (const k of FORM_KEYS) {
      const v = raw[k]
      if (Array.isArray(current[k])) { if (Array.isArray(v)) next[k] = v.map(x => ({ ...(x as object), key: newKey() })) }
      else if (typeof v === typeof current[k]) next[k] = v
    }
    collect(next as SettingsForm) // ร่างผิดรูป (รุ่นเก่า) = โยนทิ้ง
    return next as SettingsForm
  } catch { return null }
}
