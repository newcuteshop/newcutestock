// ===== ชนิดเอกสารของร้าน b.oncloud ที่ส่งเป็นรูปให้ลูกค้า/ทีมงาน (DocumentCenter) =====
// ไฟล์นี้ไม่มี JSX/hook — ใช้ได้ทั้ง server และ client
import { bangkokTodayKey, formatThaiDate } from '@/lib/format'
import { sessionsByDate, type WedBooking, type WedDeliverableStatus, type WedPayment, type WedSession } from '@/lib/wedding'

/**
 * confirmation    = ใบยืนยันการจอง (แบบฟอร์มของร้าน: ลูกค้า วันงาน รายการบริการ เงื่อนไข สรุปยอด ช่องลงชื่อ)
 * quote           = ใบเสนอราคา
 * payment_request = ใบแจ้งชำระเงิน (ยอดที่ต้องชำระตอนนี้ + QR พร้อมเพย์ + บัญชีธนาคาร)
 * receipt         = ใบเสร็จรับเงิน / ใบคืนเงิน (เลือกรายการเงิน)
 * schedule        = ตารางคิววันงาน (เลือกคิว — แบบคู่บ่าวสาว / แบบทีมงาน)
 * delivery        = สรุปการส่งงาน (ชิ้นงาน + ลิงก์)
 */
export type DocKind = 'confirmation' | 'quote' | 'payment_request' | 'receipt' | 'schedule' | 'delivery'

export const DOC_KINDS: readonly DocKind[] = ['confirmation', 'quote', 'payment_request', 'receipt', 'schedule', 'delivery'] as const

export const DOC_KIND_LABELS: Readonly<Record<DocKind, string>> = {
  confirmation: 'ใบยืนยันการจอง',
  quote: 'ใบเสนอราคา',
  payment_request: 'ใบแจ้งชำระเงิน',
  receipt: 'ใบเสร็จรับเงิน',
  schedule: 'ตารางคิววันงาน',
  delivery: 'สรุปการส่งงาน',
}

/** คำอธิบายสั้นใต้ชื่อเอกสารในตัวเลือก */
export const DOC_KIND_HINTS: Readonly<Record<DocKind, string>> = {
  confirmation: 'วันงาน รายการบริการ ยอดเงิน เงื่อนไข ช่องลงชื่อ',
  quote: 'ราคาแพ็กเกจและบริการเสริม',
  payment_request: 'ยอดที่ต้องชำระ + QR พร้อมเพย์',
  receipt: 'รายการรับเงิน/คืนเงิน 1 รายการ',
  schedule: 'เวลา สถานที่ กำหนดการวันงาน',
  delivery: 'ชิ้นงานและลิงก์ส่งงาน',
}

/** สถานะผลงานที่คู่บ่าวสาวเห็น (หน้าติดตามงาน + เอกสารสรุปการส่งงาน) — หลังร้านใช้ DELIVERABLE_STATUS_LABELS ตามเดิม */
export const PUBLIC_DELIVERABLE_LABEL: Readonly<Record<WedDeliverableStatus, string>> = {
  pending: 'รอเริ่มตัดต่อ',
  editing: 'กำลังตัดต่อ',
  review: 'ร้านกำลังตรวจงาน',
  delivered: 'ส่งแล้ว',
}

/** คำในชื่อไฟล์รูป (ละตินล้วน — ชื่อไฟล์ภาษาไทยบันทึก/แชร์ไม่ได้ในบางเครื่อง) */
export const DOC_FILE_SLUG: Readonly<Record<DocKind, string>> = {
  confirmation: 'confirmation',
  quote: 'quotation',
  payment_request: 'payment-request',
  receipt: 'receipt',
  schedule: 'schedule',
  delivery: 'delivery',
}

export function isDocKind(v: unknown): v is DocKind {
  return typeof v === 'string' && (DOC_KINDS as readonly string[]).includes(v)
}

/** ตัวเลือกบนเอกสาร */
export interface DocOptions {
  /** แสดงราคา/ยอดเงิน (ใช้กับใบยืนยัน / ตารางคิวแบบคู่บ่าวสาว / สรุปส่งงาน — เอกสารเงินแสดงเสมอ ตารางทีมงานไม่แสดงเสมอ) */
  showPrices: boolean
  /** แสดงเงื่อนไข (ใบยืนยัน / ใบเสนอราคา / ใบแจ้งชำระ) */
  showTerms: boolean
  /** ตารางคิวแบบทีมงาน: แสดงทีม + เวลาทีมถึงงาน + เบอร์ติดต่อ ซ่อนเงินทั้งหมด */
  forCrew: boolean
  /** ใบเสร็จ: รายการเงินที่เลือก */
  paymentId: string | null
  /** ตารางคิว: คิวที่เลือก (null = ทุกคิว) */
  sessionId: string | null
}

/** ตัวเลือก "แสดงราคา" ใช้กับเอกสารนี้ไหม (false = เอกสารกำหนดเอง) */
export function pricesToggleApplies(kind: DocKind, forCrew: boolean): boolean {
  return kind === 'confirmation' || kind === 'delivery' || (kind === 'schedule' && !forCrew)
}

/** ราคาบนเอกสารนี้แสดงจริงไหม (หลังรวมกฎของชนิดเอกสาร) */
export function pricesShown(kind: DocKind, o: Pick<DocOptions, 'showPrices' | 'forCrew'>): boolean {
  if (kind === 'quote' || kind === 'payment_request' || kind === 'receipt') return true
  if (kind === 'schedule' && o.forCrew) return false
  return o.showPrices
}

/** ตัวเลือก "แสดงเงื่อนไข" ใช้กับเอกสารนี้ไหม */
export function termsToggleApplies(kind: DocKind): boolean {
  return kind === 'confirmation' || kind === 'quote' || kind === 'payment_request'
}

/** คิวที่ยังไม่ยกเลิก เรียงตามวัน/เวลา */
export function activeSessions(b: WedBooking): WedSession[] {
  return sessionsByDate(b.sessions.filter(s => s.status !== 'cancelled'))
}

/** คิวเริ่มต้นของตารางคิว: คิวถัดไปที่ยังไม่ถึง (วันนี้หรือหลังจากนี้) → ไม่มีก็คิวแรก ; ไม่มีคิวเลย → null (ทุกคิว) */
export function defaultSessionId(b: WedBooking, today = bangkokTodayKey()): string | null {
  const list = activeSessions(b)
  if (list.length <= 1) return list[0]?.id ?? null
  const upcoming = list.find(s => s.date && s.date >= today)
  return (upcoming ?? list[0]).id
}

/**
 * วันครบกำหนดชำระยอดสุดท้าย: งวดสุดท้ายของแผนงวด (บอสแก้แผนงวดเองได้ — balance_due_date ของงานอาจไม่ตรงกับแผนแล้ว)
 * ไม่มีแผนงวด → balance_due_date · ใช้ได้ทั้งงานเต็ม (wed_get_booking) และหน้าติดตามงาน (wed_public_booking)
 */
export function finalDueDate(b: {
  installments: readonly { due_date: string | null }[]
  money: { balance_due_date: string | null }
}): string | null {
  const last = b.installments.length > 0 ? b.installments[b.installments.length - 1] : null
  return last?.due_date ?? b.money.balance_due_date ?? null
}

/**
 * 11/12/2569 วัน "ชำระยอดคงเหลือภายใน" ของการ์ดสรุปเงิน · กล่องสถานะงานยืนยันแล้ว · ข้อความ LINE เตือนก่อนวันงาน
 * แผนงวดที่บอสแก้เอง → งวดสุดท้ายของแผน (balance_due_date ของงานยังเป็นวันตามนโยบาย ไม่ได้ตามแผนที่แก้)
 * แผนงวดมาตรฐาน → balance_due_date ตามเดิม
 */
export function balanceDueDate(b: {
  installments_custom: boolean
  installments: readonly { due_date: string | null }[]
  money: { balance_due_date: string | null }
}): string | null {
  return b.installments_custom ? finalDueDate(b) : b.money.balance_due_date
}

/**
 * 11/12/2569 งานที่เลื่อน (รอวันใหม่): วันชำระยอดคงเหลือผูกกับวันงานเดิม → แสดง "รอวันงานใหม่" แทนวันเดิม
 * เว้นแต่งวดสุดท้ายเลยกำหนดไปแล้วก่อนเลื่อน (ฐานข้อมูลบอกด้วย overdue — fix-26 ไม่นับงวดที่รอวันใหม่เป็นเลยกำหนด)
 * ใช้ได้ทั้งงานเต็มและหน้าติดตามงาน
 */
export function balanceDueDeferred(b: {
  status: string | null
  installments: readonly { overdue: boolean }[]
  next_due?: { overdue: boolean } | null
}): boolean {
  if (b.status !== 'postponed') return false
  const last = b.installments.length > 0 ? b.installments[b.installments.length - 1] : null
  // ไม่มีแผนงวด: งวดถัดไป = ยอดคงเหลือทั้งงาน → ใช้ overdue ของงวดถัดไปแทน (ค้างตั้งแต่ก่อนเลื่อน = ไม่ใช่รอวันใหม่)
  if (!last) return !b.next_due?.overdue
  return !last.overdue
}

/**
 * 11/12/2569 งวดแต่ละงวดของงานที่เลื่อน (รอวันใหม่): ยังค้าง + มีวันครบกำหนด + ไม่เลยกำหนด + ไม่ใช่ "ถึงกำหนดวันนี้"
 * = วันครบกำหนดผูกกับวันงานเดิม → แสดง "รอวันงานใหม่ (เดิม <วัน>)" แทนวันเดิม และป้าย "รอวันงานใหม่" แทน "ยังไม่ถึงกำหนด"
 * หลังรัน fix-26 ตรงกับ wed_due_deferred ของฐานข้อมูลทุกงวด (งวดที่ไม่รอ = ครบกำหนดก่อนวันเริ่มรอ ซึ่งไม่เกินวันนี้ → เลยกำหนดเสมอ)
 * ก่อนรัน fix-26 = งวดที่ยังไม่ถึงวัน (ผูกกับวันงานที่เลื่อนไปแล้วเช่นกัน) ; ไม่ได้เขียนอะไรลงฐานข้อมูล
 * ใช้ได้ทั้งงานเต็ม (การ์ดงวดชำระ/เอกสาร) และหน้าติดตามงาน (ไม่ต้องใช้ postponed_at)
 */
export function installmentDeferred(
  status: string | null,
  i: { due_date: string | null; status: string; overdue: boolean; amount_remaining: number },
): boolean {
  return status === 'postponed' && !!i.due_date && !i.overdue && i.amount_remaining > 0.005
    && (i.status === 'upcoming' || i.status === 'partial')
}

/** 11/12/2569 ข้อความวันครบกำหนดของงวดที่รอวันงานใหม่ เช่น "รอวันงานใหม่ (เดิม 21 ธ.ค. 2569)" */
export function deferredDueText(due: string | null): string {
  return due ? `รอวันงานใหม่ (เดิม ${formatThaiDate(due)})` : 'รอวันงานใหม่'
}

/**
 * 11/12/2569 ใบเสนอราคา: แผนงวดไม่ใช่แบบมาตรฐาน [มัดจำ, ยอดคงเหลือ] (บอสแก้เอง / แบ่งหลายงวด / ยอดงวดไม่ตรงมัดจำ)
 * → พิมพ์ตารางงวดจริงแทนแถว "มัดจำ / ยอดคงเหลือ" ที่คิดจากมัดจำมาตรฐาน (ยอดบนเอกสารต้องตรงกับแผนที่ลูกค้าจ่ายจริง)
 */
export function quoteShowsPlanTable(b: {
  installments_custom: boolean
  installments: readonly { amount: number }[]
  money: { grand_total: number; deposit_required: number }
}): boolean {
  const list = b.installments
  if (list.length === 0) return false
  if (b.installments_custom || list.length > 2) return true
  const near = (a: number, c: number) => Math.abs(a - c) < 0.005
  const dep = Math.max(b.money.deposit_required, 0)
  if (list.length === 2) return !(near(list[0].amount, dep) && near(list[1].amount, b.money.grand_total - dep))
  // งวดเดียว = ชำระเต็มจำนวน / ยอดชำระทั้งหมด
  return !near(list[0].amount, b.money.grand_total)
}

/** รายการเงินที่ทำใบเสร็จได้ (ล่าสุดก่อน — ยกเลิกแล้วอยู่ท้าย) */
export function receiptPayments(b: WedBooking): WedPayment[] {
  return [...b.payments].sort((a, c) => {
    const va = a.voided_at ? 1 : 0
    const vc = c.voided_at ? 1 : 0
    if (va !== vc) return va - vc
    return (c.created_at || '').localeCompare(a.created_at || '')
  })
}

/** ใบเสร็จเริ่มต้น: ตามที่ขอมา (ถ้ามีจริง) → รายการล่าสุดที่ไม่ถูกยกเลิก → รายการล่าสุด */
export function defaultPaymentId(b: WedBooking, wanted?: string | null): string | null {
  if (wanted && b.payments.some(p => p.id === wanted)) return wanted
  return receiptPayments(b)[0]?.id ?? null
}

/** ชื่อไฟล์รูปของเอกสาร เช่น 'WD-20261123-001-receipt-WR-20261123-002' (ยังไม่มีนามสกุล) */
export function docFileBase(b: WedBooking, kind: DocKind, extra?: string | null): string {
  const parts = [b.booking_no || 'booking', DOC_FILE_SLUG[kind]]
  if (extra) parts.push(extra)
  return parts.join('-')
}
