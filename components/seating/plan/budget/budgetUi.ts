// ===== แท็บ "วางแผนงาน" › งบ & การจ่ายเงิน: ตัวช่วยล้วน (อ่านช่องกรอก / กรองรายการจ่าย / แถบงบ) =====
// - ช่องเงิน: ทศนิยมเกิน 2 ตำแหน่ง = แจ้ง (ไม่ปัดเงียบๆ) ; ฐานข้อมูลตรวจซ้ำทุกครั้ง (seat_json_money / wplan_json_percent)
// - ไม่มียอดรวมใดๆ คำนวณที่นี่ — ยอดบนจอมาจาก summary ของเซิร์ฟเวอร์ (wplan_summary) เท่านั้น
//   (ยกเว้นตัวอย่าง "ประมาณ" ในหน้าต่างตั้งงบรายหมวดที่ใช้ planCategoryBudget ของสัญญากลาง)
import { normalizeScannedCode } from '@/lib/barcode'
import { parseMoneyInput } from '@/lib/money'
import {
  PLAN_MAX_MONEY, planMoney, planNorm,
  type PlanCategory, type PlanPayState, type PlanPayment, type PlanVendor,
} from '../contract'

// ---------------------------------------------------------------------------
// อ่านช่องกรอก
// ---------------------------------------------------------------------------

export interface NumRead {
  value: number | null
  error: string | null
  /** ช่องว่าง */
  empty: boolean
}

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙'
function asciiDigits(s: string): string {
  return s.replace(/[๐-๙]/g, ch => String(THAI_DIGITS.indexOf(ch)))
}

export const PLAN_DECIMALS_MSG = 'ใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง'

const THAI_LETTER_RE = /[฀-๿]/
const PLAIN_MONEY_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/

/**
 * ข้อความจำนวนเงินหลังแปลงแบบเดียวกับ parseMoneyInput (เลขไทย · ฿/บาท · ช่องว่างทุกชนิด · พิมพ์ตอนคีย์บอร์ดเป็นภาษาไทย
 * 'ใ' → '.' · คอมมา · 100.-) แต่ "ยังไม่ปัด" — ใช้ตรวจทศนิยมเกิน 2 ตำแหน่ง ; อ่านไม่ได้ = null
 * (parseMoneyInput ปัด 2 ตำแหน่งให้เสมอ → ตรวจจากข้อความที่พิมพ์ตรงๆ ไม่ได้เมื่อจุดทศนิยมมาจากแป้นภาษาไทย)
 */
export function planMoneyPlainText(text: string): string | null {
  let t = asciiDigits(String(text ?? ''))
  t = t.replace(/฿|บาท/g, '').replace(/[\s ​-‍⁠﻿]+/g, '')
  if (!t) return null
  if (THAI_LETTER_RE.test(t)) t = normalizeScannedCode(t).replace(/\s+/g, '')
  t = t.replace(/,/g, '').replace(/\.-$/, '')
  return PLAIN_MONEY_RE.test(t) ? t : null
}

/**
 * อ่านจำนวนเงินที่พิมพ์ (1,234.50 / ฿1,000 / ๑๐๐๐ / 100.- / พิมพ์ตอนแป้นเป็นภาษาไทย) — ว่าง = value null + empty
 * ทศนิยมเกิน 2 ตำแหน่ง (เช่น 1.005 หรือ 1ใ005) = error ไม่ปัด ; ติดลบ = error ; zero: 'allow' | 'deny' (ยอดรายการจ่ายต้อง > 0)
 */
export function readPlanMoney(
  text: string,
  opts: { label: string; zero?: 'allow' | 'deny'; max?: number } = { label: 'ยอดเงิน' },
): NumRead {
  const label = opts.label
  const raw = String(text ?? '').trim()
  if (!raw) return { value: null, error: null, empty: true }
  const n = parseMoneyInput(raw)
  const plain = planMoneyPlainText(raw)
  if (n === null || plain === null) return { value: null, error: `${label}ไม่ถูกต้อง`, empty: false }
  // ตรวจทศนิยมจากข้อความที่แปลงแล้วแต่ยังไม่ปัด (ศูนย์ท้ายไม่นับ: 1.500 = 1.5)
  const frac = (/\.(\d*)$/.exec(plain)?.[1] ?? '').replace(/0+$/, '')
  if (frac.length > 2) return { value: null, error: `${label}: ${PLAN_DECIMALS_MSG}`, empty: false }
  // กันตัวแปลงสองตัวเห็นไม่ตรงกัน (ไม่ควรเกิด) — ไม่ใช้ค่าที่ถูกปัดไปแล้วเงียบๆ
  if (Math.abs(Number(plain) - n) > 0.000001) return { value: null, error: `${label}ไม่ถูกต้อง`, empty: false }
  if (n < 0) return { value: null, error: `${label}ต้องไม่ติดลบ`, empty: false }
  if (n === 0 && opts.zero === 'deny') return { value: null, error: `${label}ต้องมากกว่า 0`, empty: false }
  const max = opts.max ?? PLAN_MAX_MONEY
  if (n > max) return { value: null, error: `${label}ต้องไม่เกิน ${planMoney(max)}`, empty: false }
  return { value: n, error: null, empty: false }
}

/** จำนวนเงิน → ข้อความในช่องแก้ไข (ไม่มีคอมมา ; มีสตางค์ = 2 ตำแหน่ง) */
export function moneyInputText(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return ''
  return Number.isInteger(n) ? String(n) : n.toFixed(2)
}

/** สัดส่วนงบ (%) 0–100 ทศนิยมไม่เกิน 2 ตำแหน่ง — รับ "12.5" / "12.5%" / เลขไทย ; ไม่ปัด */
export function readPercent(text: string): NumRead {
  const raw = asciiDigits(String(text ?? '')).replace(/[%\s]/g, '')
  if (!raw) return { value: null, error: null, empty: true }
  if (!/^\d+(\.\d+)?$/.test(raw)) return { value: null, error: 'สัดส่วนงบไม่ถูกต้อง (ใส่ตัวเลข 0–100)', empty: false }
  if (/\.\d{2}\d*[1-9]/.test(raw)) return { value: null, error: `สัดส่วนงบ: ${PLAN_DECIMALS_MSG}`, empty: false }
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0 || n > 100) return { value: null, error: 'สัดส่วนงบต้องอยู่ระหว่าง 0 ถึง 100', empty: false }
  return { value: n, error: null, empty: false }
}

/** จำนวนเต็มไม่ติดลบ (เลขไทยได้ / คอมมาได้) ภายใน [min, max] — ใช้กับโควตาแขก */
export function readCount(text: string, label: string, min: number, max: number): NumRead {
  const raw = asciiDigits(String(text ?? '')).replace(/[,\s]/g, '')
  if (!raw) return { value: null, error: null, empty: true }
  if (!/^\d+$/.test(raw)) return { value: null, error: `${label}ต้องเป็นจำนวนเต็ม`, empty: false }
  const n = Number(raw)
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    return { value: null, error: `${label}ต้องอยู่ระหว่าง ${min.toLocaleString('en-US')} ถึง ${max.toLocaleString('en-US')}`, empty: false }
  }
  return { value: n, error: null, empty: false }
}

/** ข้อความสั้น 1 บรรทัด: ตัดหัวท้าย ; ว่าง = null */
export function cleanText(s: string): string | null {
  const t = String(s ?? '').trim()
  return t === '' ? null : t
}

// ---------------------------------------------------------------------------
// รายการจ่ายเงิน: ตัวกรอง / ค้นหา
// ---------------------------------------------------------------------------

export type PayFilter = 'all' | 'unpaid' | 'overdue' | 'paid' | 'cancelled'
export const PAY_FILTERS: readonly PayFilter[] = ['all', 'unpaid', 'overdue', 'paid', 'cancelled']
export const PAY_FILTER_LABEL: Readonly<Record<PayFilter, string>> = {
  all: 'ทั้งหมด',
  unpaid: 'ยังไม่จ่าย',
  overdue: 'ค้างจ่าย',
  paid: 'จ่ายแล้ว',
  cancelled: 'ยกเลิก',
}

/** ตรงตัวกรองไหม (ตามสถานะที่เซิร์ฟเวอร์คำนวณ — state) ; ยังไม่จ่าย = due / nodue / overdue */
export function payMatches(state: PlanPayState, f: PayFilter): boolean {
  if (f === 'all') return true
  if (f === 'unpaid') return state === 'due' || state === 'nodue' || state === 'overdue'
  return state === f
}

/** จำนวนรายการต่อตัวกรอง (ตัวเลขบนชิป — นับรายการ ไม่ใช่ยอดเงิน) */
export function payFilterCounts(list: readonly Pick<PlanPayment, 'state'>[]): Record<PayFilter, number> {
  const out: Record<PayFilter, number> = { all: 0, unpaid: 0, overdue: 0, paid: 0, cancelled: 0 }
  for (const p of list) for (const f of PAY_FILTERS) if (payMatches(p.state, f)) out[f]++
  return out
}

/** หมวดที่เลือกกรอง: 'all' = ทุกหมวด · 'none' = ไม่ระบุหมวด · อื่นๆ = id หมวด */
export type PayCategoryFilter = 'all' | 'none' | string

export function filterPayments(
  list: readonly PlanPayment[],
  opt: { filter: PayFilter; category: PayCategoryFilter; q: string },
): PlanPayment[] {
  const q = planNorm(opt.q)
  return list.filter(p => {
    if (!payMatches(p.state, opt.filter)) return false
    if (opt.category === 'none' ? p.category_id !== null : opt.category !== 'all' && p.category_id !== opt.category) return false
    if (!q) return true
    return [p.title, p.vendor_name, p.note].some(s => planNorm(s).includes(q))
  })
}

/** ชิปสถานะรายการจ่าย (สีมาคู่กับข้อความเสมอ) */
export function payStateChip(state: PlanPayState): string {
  if (state === 'overdue') return 'bg-red-50 text-red-700 border-red-200'
  if (state === 'paid') return 'bg-green-50 text-green-800 border-green-200'
  if (state === 'cancelled') return 'bg-gray-100 text-gray-600 border-gray-200'
  return 'bg-amber-50 text-amber-800 border-amber-200'
}

// ---------------------------------------------------------------------------
// แถบงบเทียบใช้จริง (CSS ล้วน)
// ---------------------------------------------------------------------------

/** ความกว้างแถบใช้จริง (% ของงบ, 0–100) + เกินงบไหม ; ไม่ได้ตั้งงบ = null (ไม่มีแถบ) */
export function budgetBar(actual: number, budget: number | null): { pct: number; over: boolean } | null {
  if (budget === null || !Number.isFinite(budget) || !Number.isFinite(actual)) return null
  if (budget <= 0) return { pct: actual > 0 ? 100 : 0, over: actual > 0 }
  const over = actual > budget
  return { pct: over ? 100 : Math.max(0, Math.min(100, (actual / budget) * 100)), over }
}

/** ป้ายวิธีตั้งงบของหมวด: '12.5%' / 'จำนวนเงิน' / '—' */
export function budgetModeText(c: Pick<PlanCategory, 'budget_mode' | 'budget_percent'>): string {
  if (c.budget_mode === 'percent' && c.budget_percent !== null) return `${formatPercent(c.budget_percent)}%`
  if (c.budget_mode === 'amount') return 'จำนวนเงิน'
  return '—'
}

/** % แบบไม่ปัด (สูงสุด 2 ตำแหน่งตามฐานข้อมูล) */
export function formatPercent(n: number): string {
  if (!Number.isFinite(n)) return '—'
  return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}

/** ต่าง = ใช้จริง − งบ : บวก = เกินงบ "+฿x" ; ติดลบ = เหลือ "-฿x" ; ไม่มีงบ = '—' */
export function diffText(diff: number | null): string {
  if (diff === null || !Number.isFinite(diff)) return '—'
  if (diff > 0) return `+${planMoney(diff)}`
  return planMoney(diff)
}

// ---------------------------------------------------------------------------
// เวนเดอร์ในช่องเลือกของรายการจ่าย (จองแล้วก่อน แล้วค่อยเวนเดอร์อื่น — ตามลำดับในรายการเวนเดอร์)
// ---------------------------------------------------------------------------

export function vendorChoices(vendors: readonly PlanVendor[], currentId?: string | null): { booked: PlanVendor[]; others: PlanVendor[] } {
  const booked = vendors.filter(v => v.status === 'booked')
  const others = vendors.filter(v => v.status !== 'booked' && (v.status !== 'declined' || v.id === currentId))
  return { booked, others }
}
