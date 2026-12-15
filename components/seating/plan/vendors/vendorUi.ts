// ===== แท็บวางแผนงาน › เวนเดอร์: ตัวช่วยล้วน (กรอง / การ์ดหมวด / ฟอร์ม → ข้อมูลที่ส่ง wplan_save_vendor) =====
// ไม่มี state/DOM — import ตอนรันเฉพาะ ../contract และ ../import/planCells (ไฟล์ล้วน) ; ทดสอบด้วย tools/seat-tests/plan-vendors.test.mjs
// กติกาเงิน: ราคาที่เสนอส่งเฉพาะผู้มีสิทธิ์ยอดเงิน (ไม่มีสิทธิ์ = ไม่ส่งคีย์ price เลย มิฉะนั้นเซิร์ฟเวอร์ปฏิเสธ no_money)
import {
  PLAN_MAX_CAPACITY, PLAN_TEXT_MAX, PLAN_VENDOR_STATUSES, planNorm,
  type PlanCategory, type PlanVendor, type PlanVendorCategoryRow, type PlanVendorInput, type PlanVendorStatus,
} from '../contract'
import { planCharLength, planCleanPhone, planCleanWebsite, planIntCell, planMoneyCell, planPhoneHref } from '../import/planCells'

export { planCleanPhone, planCleanWebsite, planPhoneHref }

/** ตัวกรองหมวด: '' = ทุกหมวด ; '-' = ไม่ระบุหมวด ; อื่นๆ = id หมวด */
export const VENDOR_CAT_ALL = ''
export const VENDOR_CAT_NONE = '-'
export type VendorStatusFilter = PlanVendorStatus | 'all'

export interface VendorFilter {
  status: VendorStatusFilter
  category: string
  q: string
}

/** ข้อความที่ค้นได้ของเวนเดอร์ (ชื่อ ผู้ติดต่อ หมวด เบอร์ LINE เว็บ ที่อยู่ หมายเหตุ) */
export function vendorSearchText(v: PlanVendor, categoryName: string): string {
  return planNorm([v.name, v.contact_name, categoryName, v.phone, v.line_id, v.website, v.address, v.note].filter(Boolean).join(' '))
}

/** กรองตามสถานะ / หมวด / คำค้น (ทุกคำต้องเจอ) — คงลำดับเดิมของเซิร์ฟเวอร์ */
export function filterVendors(
  vendors: readonly PlanVendor[],
  categories: readonly PlanCategory[],
  f: VendorFilter,
): PlanVendor[] {
  const names = new Map<string, string>()
  categories.forEach(c => names.set(c.id, c.name))
  const words = planNorm(f.q).split(' ').filter(Boolean)
  // เบอร์โทร: ค้น "0812" เจอ "081-234-5678"
  const digitWords = words.map(w => (/^[\d+ -]+$/.test(w) ? w.replace(/\D/g, '') : ''))
  return vendors.filter(v => {
    if (f.status !== 'all' && v.status !== f.status) return false
    if (f.category === VENDOR_CAT_NONE && v.category_id !== null) return false
    if (f.category !== VENDOR_CAT_ALL && f.category !== VENDOR_CAT_NONE && v.category_id !== f.category) return false
    if (words.length === 0) return true
    const hay = vendorSearchText(v, v.category_id ? names.get(v.category_id) ?? '' : '')
    const phone = (v.phone ?? '').replace(/\D/g, '')
    return words.every((w, i) => hay.includes(w) || (digitWords[i] !== '' && phone.includes(digitWords[i])))
  })
}

/** จำนวนเวนเดอร์ตามสถานะในรายการที่ให้มา */
export function vendorStatusCounts(vendors: readonly PlanVendor[]): Record<PlanVendorStatus, number> {
  const out = {} as Record<PlanVendorStatus, number>
  for (const s of PLAN_VENDOR_STATUSES) out[s] = 0
  for (const v of vendors) out[v.status] = (out[v.status] ?? 0) + 1
  return out
}

export interface VendorCategoryCard {
  /** null = ไม่ระบุหมวด */
  categoryId: string | null
  name: string
  hidden: boolean
  listed: number
  booked: number
  openTasks: number
}

/**
 * การ์ดสรุปรายหมวดจาก summary.vendors.by_category (ตัวเลขจากเซิร์ฟเวอร์)
 * หมวดที่ซ่อนแสดงเฉพาะเมื่อยังมีเวนเดอร์หรืองานค้าง ; แถว "ไม่ระบุหมวด" แสดงเมื่อมีตัวเลข
 */
export function vendorCategoryCards(
  rows: readonly PlanVendorCategoryRow[],
  categories: readonly PlanCategory[],
): VendorCategoryCard[] {
  const byId = new Map<string, PlanCategory>()
  categories.forEach(c => byId.set(c.id, c))
  const out: VendorCategoryCard[] = []
  for (const r of rows) {
    const c = r.category_id ? byId.get(r.category_id) : undefined
    if (r.category_id && !c) continue
    const hidden = c ? c.hidden : false
    const used = r.listed > 0 || r.open_tasks > 0
    if ((hidden || r.category_id === null) && !used) continue
    out.push({
      categoryId: r.category_id,
      name: c ? c.name : 'ไม่ระบุหมวด',
      hidden,
      listed: r.listed,
      booked: r.booked,
      openTasks: r.open_tasks,
    })
  }
  return out
}

/** ลิงก์เว็บไซต์สำหรับแสดง (ตัด http(s):// และ / ท้าย ; ยาวเกิน 40 ตัวอักษรตัดด้วย …) */
export function vendorWebsiteLabel(url: string): string {
  const s = url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
  return planCharLength(s) > 40 ? `${Array.from(s).slice(0, 39).join('')}…` : s
}

// ---------------------------------------------------------------------------------------------
// ฟอร์มเวนเดอร์
// ---------------------------------------------------------------------------------------------

/** ค่าที่อยู่ในช่องกรอก (สตริงทั้งหมด — แปลงตอนบันทึก) */
export interface VendorDraft {
  name: string
  contact_name: string
  /** '' = ไม่ระบุหมวด */
  category_id: string
  status: PlanVendorStatus
  address: string
  phone: string
  website: string
  line_id: string
  capacity: string
  price: string
  note: string
}

/** ราคา → ข้อความในช่องกรอก (ไม่มีคอมมา ทศนิยมตามจริง) */
function moneyText(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return ''
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '')
}

export function vendorDraftFrom(v: PlanVendor | null, defaults: Partial<VendorDraft> = {}): VendorDraft {
  if (!v) {
    return {
      name: '', contact_name: '', category_id: '', status: 'contacted', address: '', phone: '', website: '', line_id: '',
      capacity: '', price: '', note: '', ...defaults,
    }
  }
  return {
    name: v.name,
    contact_name: v.contact_name ?? '',
    category_id: v.category_id ?? '',
    status: v.status,
    address: v.address ?? '',
    phone: v.phone ?? '',
    website: v.website ?? '',
    line_id: v.line_id ?? '',
    capacity: v.capacity === null ? '' : String(v.capacity),
    price: moneyText(v.price),
    note: v.note ?? '',
  }
}

/** ค่าของเวนเดอร์ที่ผ่านการตรวจแล้ว (ไม่มี client_id/id) */
export interface VendorValues {
  name: string
  contact_name: string | null
  category_id: string | null
  status: PlanVendorStatus
  address: string | null
  phone: string | null
  website: string | null
  line_id: string | null
  capacity: number | null
  /** undefined = ไม่ส่ง (ไม่มีสิทธิ์ยอดเงิน) */
  price?: number | null
  note: string | null
}

export type VendorField = keyof VendorDraft
export type VendorErrors = Partial<Record<VendorField, string>>

function textOrNull(s: string, max: number, label: string, errors: VendorErrors, field: VendorField, keepLines = false): string | null {
  const v = keepLines ? s.replace(/\r\n?/g, '\n').trim() : s.replace(/\s+/g, ' ').trim()
  if (!v) return null
  if (planCharLength(v) > max) errors[field] = `${label}ยาวเกินไป (สูงสุด ${max.toLocaleString('en-US')} ตัวอักษร)`
  return v
}

/** ตรวจฟอร์ม → ค่าที่จะส่ง + ข้อผิดพลาดรายช่อง (ข้อความไทย) */
export function validateVendorDraft(d: VendorDraft, canMoney: boolean): { values: VendorValues; errors: VendorErrors } {
  const errors: VendorErrors = {}
  const name = textOrNull(d.name, PLAN_TEXT_MAX.vendorName, 'ชื่อเวนเดอร์', errors, 'name')
  if (!name) errors.name = 'กรุณาใส่ชื่อเวนเดอร์'
  const phone = planCleanPhone(d.phone)
  if (phone.error) errors.phone = `เบอร์โทร${phone.error}`
  const web = planCleanWebsite(d.website)
  if (web.error) errors.website = `เว็บไซต์${web.error}`
  const cap = planIntCell(d.capacity, 0, PLAN_MAX_CAPACITY)
  if (cap.error) errors.capacity = `รับแขกได้: ${cap.error}`
  const values: VendorValues = {
    name: name ?? '',
    contact_name: textOrNull(d.contact_name, PLAN_TEXT_MAX.contactName, 'ผู้ติดต่อ', errors, 'contact_name'),
    category_id: d.category_id || null,
    status: d.status,
    address: textOrNull(d.address, PLAN_TEXT_MAX.address, 'ที่อยู่', errors, 'address', true),
    phone: phone.value,
    website: web.value,
    line_id: textOrNull(d.line_id, PLAN_TEXT_MAX.lineId, 'LINE', errors, 'line_id'),
    capacity: cap.value,
    note: textOrNull(d.note, PLAN_TEXT_MAX.vendorNote, 'หมายเหตุ', errors, 'note', true),
  }
  if (canMoney) {
    const p = planMoneyCell(d.price)
    if (p.error) errors.price = `ราคาที่เสนอ: ${p.error}`
    values.price = p.value
  }
  return { values, errors }
}

type VendorPatch = Omit<PlanVendorInput, 'client_id' | 'id' | 'updated_at'>

/**
 * ค่าที่ต้องส่ง: สร้างใหม่ = ทุกช่องที่มีค่า (+ ชื่อ/สถานะ) ; แก้ไข = เฉพาะช่องที่เปลี่ยนจากตอนเปิด (null = ล้างค่า)
 * price ส่งเฉพาะเมื่อมีสิทธิ์ยอดเงิน (values.price !== undefined)
 */
export function vendorPatch(original: PlanVendor | null, values: VendorValues): VendorPatch {
  const out: VendorPatch = {}
  const keys = ['name', 'contact_name', 'category_id', 'status', 'address', 'phone', 'website', 'line_id', 'capacity', 'note'] as const
  if (!original) {
    out.name = values.name
    out.status = values.status
    for (const k of keys) {
      const v = values[k]
      if (k === 'name' || k === 'status' || v === null) continue
      ;(out as Record<string, unknown>)[k] = v
    }
    if (values.price !== undefined && values.price !== null) out.price = values.price
    return out
  }
  for (const k of keys) {
    if (values[k] !== original[k]) (out as Record<string, unknown>)[k] = values[k]
  }
  if (values.price !== undefined) {
    const a = original.price
    const b = values.price
    const same = a === null || b === null ? a === b : Math.round(a * 100) === Math.round(b * 100)
    if (!same) out.price = b
  }
  return out
}

/** สีของป้ายสถานะ (จองแล้ว = เขียว, ไม่เลือก = เทา, รอราคา = เหลือง, อื่นๆ = brand อ่อน) */
export function vendorStatusClass(s: PlanVendorStatus): string {
  if (s === 'booked') return 'bg-green-50 text-green-800 border border-green-200'
  if (s === 'declined') return 'bg-gray-100 text-gray-600 border border-gray-200'
  if (s === 'quote') return 'bg-amber-50 text-amber-800 border border-amber-200'
  return 'bg-brand-50 text-brand-800 border border-brand-200'
}
