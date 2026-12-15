// ===== สัญญากลางของแท็บ "วางแผนงาน" (ร้านผังงานแต่ง) — ใช้คู่กับ supabase-fix-33-seating-plan.sql =====
// ไฟล์นี้เป็นของผู้ออกแบบ: ผู้สร้างแต่ละส่วน import ไปใช้ได้ แต่ห้ามแก้ (ต้องการเปลี่ยน = แจ้งเป็น contractDeviations)
// กติกา: import type เท่านั้น · ไม่มี enum/namespace · ตัวอ่าน JSON ไม่ throw (ค่าเสีย = null / ค่าเริ่มต้น)
//   → tools/seat-tests โหลดไฟล์นี้ตรงด้วย Node (type stripping) ได้
// ข้อความเริ่มต้นทุกรายการ (หมวด / เช็คลิสต์ / ลำดับงาน / ของที่ต้องเตรียม) เขียนขึ้นใหม่ทั้งหมด ; งบรายหมวดเริ่มต้น = ว่าง
// เงิน = บาท ทศนิยมไม่เกิน 2 ตำแหน่ง (numeric(12,2)) · ยอดรวมทุกตัวคำนวณที่เซิร์ฟเวอร์ที่เดียว (wplan_summary) — หน้าจอแสดงตามนั้น

import type { SeatEvent, SeatParty, SeatScheduleRow, SeatSide } from '@/lib/seating'

// =====================================================================================
// 1) ค่าคงที่
// =====================================================================================

/** คีย์แท็บใน EventShell (?tab=plan) + ป้าย */
export const PLAN_TAB_KEY = 'plan' as const
export const PLAN_TAB_LABEL = 'วางแผนงาน'

/** ยังไม่ได้รัน fix-33 (PGRST202 / 42883 / 404 / ไม่มีตาราง) */
export const FIX33_MISSING_MSG =
  'แท็บวางแผนงานยังไม่พร้อม — ให้ผู้ดูแลรันไฟล์ supabase-fix-33-seating-plan.sql ใน Supabase ก่อน (แท็บอื่นใช้งานได้ตามปกติ)'

/** ไม่มีสิทธิ์ดูยอดเงินของงานนี้ (กติกาเดียวกับยอดเงินในแท็บจัดการซอง) */
export const PLAN_NO_MONEY_MSG =
  'ยอดเงินของงานนี้ดูได้เฉพาะผู้จัดการ หรือเมื่อผู้จัดการเปิด "ให้พนักงานเห็นยอดเงิน" ในแท็บจัดการซอง'

export const PLAN_LOCKED_ARCHIVED_MSG = 'งานนี้เก็บถาวรแล้ว — ดูได้อย่างเดียว (เปิดกลับในแท็บ "สรุป & ตั้งค่างาน" ก่อนแก้ไข)'
export const PLAN_LOCKED_PURGED_MSG = 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว — ดูได้อย่างเดียว'
export const PLAN_SYNC_ERROR_MSG = 'ข้อมูลอาจไม่ล่าสุด — แตะเพื่อลองใหม่'
export const PLAN_BAD_REPLY_MSG = 'ข้อมูลที่ได้จากเซิร์ฟเวอร์ไม่ถูกต้อง กรุณาโหลดใหม่'

/**
 * เพิ่มรายการใหม่แล้วไม่รู้ผล (เน็ตหลุด) → ผู้ใช้แก้ช่องแล้วกดบันทึกซ้ำด้วย client_id เดิม → เซิร์ฟเวอร์ตอบแถวเดิม (already_saved)
 * ถ้าแถวที่บันทึกไว้ต่างจากที่กรอกตอนนี้ = ไม่ปิดหน้าต่าง/ไม่แจ้งสำเร็จ — หน้าต่างกลายเป็น "แก้ไขรายการเดิม" แล้วเตือนข้อความนี้
 * detail = ข้อมูลสั้นๆ ของแถวที่บันทึกไว้ (เช่น ยอดเงิน) ช่วยให้ตรวจได้ทันที
 */
export function planAlreadySavedMsg(detail?: string | null): string {
  const d = detail ? ` (${detail})` : ''
  return `รายการนี้บันทึกไว้แล้วจากการกดครั้งก่อน${d} แต่ข้อมูลที่บันทึกไว้ต่างจากที่กรอกตอนนี้ — ตรวจแล้วกด "บันทึก" อีกครั้งเพื่อแก้รายการเดิม`
}

/** ถังไฟล์ส่วนตัวของสลิป/ใบเสร็จ — path = '<event_id>/<uuid>.<jpg|png|webp>' ดูผ่าน signed URL เท่านั้น */
export const PLAN_FILES_BUCKET = 'wplan-files'
export const PLAN_FILE_MAX_BYTES = 5 * 1024 * 1024
export const PLAN_FILE_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const
export const PLAN_FILE_PATH_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
export const PLAN_FILE_EXT_RE = /\.(jpe?g|png|webp)$/i
export const PLAN_SIGNED_URL_TTL_SEC = 600
export const PLAN_SIGNED_URL_REFRESH_MS = 8 * 60 * 1000

/** โหลดใหม่ทุก 60 วินาทีขณะเปิดแท็บและหน้าจอมองเห็นอยู่ */
export const PLAN_POLL_MS = 60000

/** เพดานต่องาน (เซิร์ฟเวอร์ตรวจซ้ำ — hint 'limit') */
export const PLAN_LIMITS = {
  categories: 60,
  tasks: 500,
  vendors: 300,
  payments: 1000,
  timeline: 200,
  kit: 500,
  importRows: 500,
  historyRows: 300,
  alerts: 20,
} as const

/** เพดานค่า (ตรงกับ SQL) */
export const PLAN_MAX_MONEY = 100000000 // ฿100,000,000.00 ต่อช่อง
export const PLAN_MAX_QUOTA = 100000
export const PLAN_MAX_CAPACITY = 100000
export const PLAN_MAX_QTY = 9999
export const PLAN_TEXT_MAX = {
  categoryName: 60,
  taskTitle: 200,
  ownerOther: 60,
  taskNote: 1000,
  vendorName: 120,
  contactName: 120,
  address: 300,
  website: 300,
  lineId: 100,
  vendorNote: 1000,
  paymentTitle: 200,
  paymentNote: 500,
  activity: 200,
  person: 120,
  timelineNote: 500,
  kitName: 120,
  kitNote: 300,
  reason: 300,
} as const

/** hint ของ error ที่ RPC ส่งมา (err.hint) */
export const PLAN_HINT = {
  noMoney: 'no_money',
  versionConflict: 'version_conflict',
  notFound: 'not_found',
  duplicateName: 'duplicate_name',
  categoryInUse: 'category_in_use',
  vendorInUse: 'vendor_in_use',
  paymentCancelled: 'payment_cancelled',
  limit: 'limit',
  staleList: 'stale_list',
  fileMissing: 'file_missing',
  importInvalid: 'import_invalid',
  planPaymentsExist: 'plan_payments_exist',
} as const
export type PlanHint = (typeof PLAN_HINT)[keyof typeof PLAN_HINT]

// =====================================================================================
// 2) ชนิดค่าแบบเลือก (+ ป้ายภาษาไทย)
// =====================================================================================

export type PlanSubTab = 'overview' | 'checklist' | 'vendors' | 'budget' | 'timetable' | 'kit'
export const PLAN_SUB_TABS: readonly PlanSubTab[] = ['overview', 'checklist', 'vendors', 'budget', 'timetable', 'kit']
export const PLAN_SUB_TAB_LABEL: Readonly<Record<PlanSubTab, string>> = {
  overview: 'ภาพรวม',
  checklist: 'เช็คลิสต์',
  vendors: 'เวนเดอร์',
  budget: 'งบ & การจ่ายเงิน',
  timetable: 'ลำดับงานวันจริง',
  kit: 'ของที่ต้องเตรียม',
}
export function parsePlanSubTab(v: unknown): PlanSubTab {
  return typeof v === 'string' && (PLAN_SUB_TABS as readonly string[]).includes(v) ? (v as PlanSubTab) : 'overview'
}

/** ช่วงเวลาของเช็คลิสต์: วันครบกำหนดอัตโนมัติ = วันงาน − months เดือน − days วัน (days ติดลบ = หลังวันงาน) */
export type PlanPeriod = 'm12' | 'm8' | 'm6' | 'm4' | 'm2' | 'm1' | 'w2' | 'w1' | 'day' | 'after'
export interface PlanPeriodDef {
  key: PlanPeriod
  label: string
  short: string
  months: number
  days: number
}
export const PLAN_PERIODS: readonly PlanPeriodDef[] = [
  { key: 'm12', label: 'ล่วงหน้า 12 เดือนขึ้นไป', short: '12 เดือน', months: 12, days: 0 },
  { key: 'm8', label: 'ล่วงหน้า 8 เดือน', short: '8 เดือน', months: 8, days: 0 },
  { key: 'm6', label: 'ล่วงหน้า 6 เดือน', short: '6 เดือน', months: 6, days: 0 },
  { key: 'm4', label: 'ล่วงหน้า 4 เดือน', short: '4 เดือน', months: 4, days: 0 },
  { key: 'm2', label: 'ล่วงหน้า 2 เดือน', short: '2 เดือน', months: 2, days: 0 },
  { key: 'm1', label: 'ล่วงหน้า 1 เดือน', short: '1 เดือน', months: 1, days: 0 },
  { key: 'w2', label: 'ล่วงหน้า 2 สัปดาห์', short: '2 สัปดาห์', months: 0, days: 14 },
  { key: 'w1', label: 'สัปดาห์สุดท้ายก่อนงาน', short: '1 สัปดาห์', months: 0, days: 7 },
  { key: 'day', label: 'วันงาน', short: 'วันงาน', months: 0, days: 0 },
  { key: 'after', label: 'หลังงาน', short: 'หลังงาน', months: 0, days: -14 },
]
export const PLAN_PERIOD_KEYS: readonly PlanPeriod[] = PLAN_PERIODS.map(p => p.key)
export const PLAN_PERIOD_LABEL: Readonly<Record<PlanPeriod, string>> = {
  m12: 'ล่วงหน้า 12 เดือนขึ้นไป',
  m8: 'ล่วงหน้า 8 เดือน',
  m6: 'ล่วงหน้า 6 เดือน',
  m4: 'ล่วงหน้า 4 เดือน',
  m2: 'ล่วงหน้า 2 เดือน',
  m1: 'ล่วงหน้า 1 เดือน',
  w2: 'ล่วงหน้า 2 สัปดาห์',
  w1: 'สัปดาห์สุดท้ายก่อนงาน',
  day: 'วันงาน',
  after: 'หลังงาน',
}

export type PlanTaskStatus = 'todo' | 'doing' | 'done' | 'skip'
export const PLAN_TASK_STATUSES: readonly PlanTaskStatus[] = ['todo', 'doing', 'done', 'skip']
export const PLAN_TASK_STATUS_LABEL: Readonly<Record<PlanTaskStatus, string>> = {
  todo: 'ยังไม่เริ่ม',
  doing: 'กำลังทำ',
  done: 'เสร็จแล้ว',
  skip: 'ไม่จำเป็น',
}

export type PlanOwner = 'groom' | 'bride' | 'both' | 'other'
export const PLAN_OWNERS: readonly PlanOwner[] = ['groom', 'bride', 'both', 'other']
export const PLAN_OWNER_LABEL: Readonly<Record<PlanOwner, string>> = {
  groom: 'เจ้าบ่าว',
  bride: 'เจ้าสาว',
  both: 'ทั้งคู่',
  other: 'อื่นๆ',
}

export type PlanVendorStatus = 'contacted' | 'meeting' | 'quote' | 'booked' | 'declined'
export const PLAN_VENDOR_STATUSES: readonly PlanVendorStatus[] = ['contacted', 'meeting', 'quote', 'booked', 'declined']
export const PLAN_VENDOR_STATUS_LABEL: Readonly<Record<PlanVendorStatus, string>> = {
  contacted: 'ติดต่อแล้ว',
  meeting: 'นัดหมายแล้ว',
  quote: 'รอราคาและแพ็กเกจ',
  booked: 'จองแล้ว',
  declined: 'ไม่เลือก',
}

export type PlanPayMethod = 'cash' | 'transfer' | 'card' | 'other'
export const PLAN_PAY_METHODS: readonly PlanPayMethod[] = ['cash', 'transfer', 'card', 'other']
export const PLAN_PAY_METHOD_LABEL: Readonly<Record<PlanPayMethod, string>> = {
  cash: 'เงินสด',
  transfer: 'โอน',
  card: 'บัตร',
  other: 'อื่นๆ',
}

/** สถานะรายการจ่าย (เซิร์ฟเวอร์คำนวณ — wplan_pay_state) */
export type PlanPayState = 'cancelled' | 'paid' | 'overdue' | 'due' | 'nodue'
export const PLAN_PAY_STATE_LABEL: Readonly<Record<PlanPayState, string>> = {
  cancelled: 'ยกเลิก',
  paid: 'จ่ายแล้ว',
  overdue: 'ค้างจ่าย',
  due: 'ยังไม่จ่าย',
  nodue: 'ยังไม่จ่าย',
}

export type PlanBudgetMode = 'none' | 'percent' | 'amount'
export const PLAN_BUDGET_MODES: readonly PlanBudgetMode[] = ['none', 'percent', 'amount']
export const PLAN_BUDGET_MODE_LABEL: Readonly<Record<PlanBudgetMode, string>> = {
  none: 'ยังไม่ตั้ง',
  percent: '% ของงบรวม',
  amount: 'จำนวนเงิน',
}

export type PlanKitGroup = 'ceremony' | 'attire' | 'beauty' | 'emergency' | 'docs' | 'reception' | 'other'
export const PLAN_KIT_GROUPS: readonly PlanKitGroup[] = ['ceremony', 'attire', 'beauty', 'emergency', 'docs', 'reception', 'other']
export const PLAN_KIT_GROUP_LABEL: Readonly<Record<PlanKitGroup, string>> = {
  ceremony: 'ของในพิธี',
  attire: 'ชุดและการแต่งกาย',
  beauty: 'แต่งหน้าทำผม',
  emergency: 'ชุดฉุกเฉิน',
  docs: 'เอกสารและเงิน',
  reception: 'จุดต้อนรับแขก',
  other: 'อื่นๆ',
}

export type PlanProofSlot = 'slip' | 'receipt'
export const PLAN_PROOF_SLOT_LABEL: Readonly<Record<PlanProofSlot, string>> = { slip: 'สลิป', receipt: 'ใบเสร็จ' }

export type PlanDeleteKind = 'category' | 'task' | 'vendor' | 'timeline' | 'kit'
export type PlanReorderKind = 'category' | 'task' | 'kit'
export type PlanImportKind = 'categories' | 'tasks' | 'vendors' | 'payments' | 'timeline' | 'kit'
/** ชนิดที่ให้เลือกในหน้าต่าง "นำเข้าจากชีต" (categories ใช้เฉพาะปุ่มเพิ่มหมวดเริ่มต้น) */
export const PLAN_IMPORT_KINDS: readonly Exclude<PlanImportKind, 'categories'>[] = ['tasks', 'vendors', 'payments', 'timeline', 'kit']
export const PLAN_IMPORT_KIND_LABEL: Readonly<Record<PlanImportKind, string>> = {
  categories: 'หมวด',
  tasks: 'เช็คลิสต์',
  vendors: 'เวนเดอร์',
  payments: 'รายการจ่ายเงิน',
  timeline: 'ลำดับงานวันจริง',
  kit: 'ของที่ต้องเตรียม',
}

export type PlanLogEntity = 'book' | 'category' | 'task' | 'vendor' | 'payment' | 'timeline' | 'kit' | 'import'
export type PlanLogAction =
  | 'create' | 'update' | 'delete' | 'cancel' | 'restore' | 'file' | 'reorder' | 'import' | 'budget' | 'settings'
export const PLAN_LOG_ACTION_LABEL: Readonly<Record<PlanLogAction, string>> = {
  create: 'เพิ่ม',
  update: 'แก้ไข',
  delete: 'ลบ',
  cancel: 'ยกเลิกรายการ',
  restore: 'กู้คืนรายการ',
  file: 'แนบ/เอารูปออก',
  reorder: 'เรียงลำดับ',
  import: 'นำเข้า',
  budget: 'ตั้งงบ',
  settings: 'ตั้งค่า',
}

/** มุมมองยอดเงิน = ผลของ seat_env_view (fix-12) — manager / all (พนักงาน เมื่อผู้จัดการเปิดให้เห็น) / own (ไม่เห็นยอด) */
export type PlanView = 'manager' | 'all' | 'own'

// =====================================================================================
// 3) แถวข้อมูล (ตรงกับ JSON ที่ RPC ส่งกลับ)
// =====================================================================================

export interface PlanAccess {
  view: PlanView
  /** view <> 'own' — เห็น/แก้ยอดเงิน งบ รายการจ่าย ราคาเวนเดอร์ รูปสลิป และเทียบยอดซอง */
  can_money: boolean
  /** มีสิทธิ์ผังงานแต่ง และงานยังไม่ถูกเก็บถาวร/ลบข้อมูลส่วนตัว */
  can_edit: boolean
  is_manager: boolean
  locked: boolean
  lock_reason: 'archived' | 'purged' | null
}

export interface PlanBook {
  quota_groom: number | null
  quota_bride: number | null
  quota_both: number | null
  /** เวอร์ชันของโควตาแขก (null = ยังไม่เคยบันทึก) — ส่งกลับมาตอนบันทึก */
  settings_at: string | null
  settings_by_name: string | null
  /** null เมื่อไม่มีสิทธิ์ดูยอดเงิน หรือยังไม่ตั้ง */
  budget_total: number | null
  /** เวอร์ชันของงบประมาณตั้งต้น (null = ยังไม่เคยบันทึก) */
  budget_at: string | null
  budget_by_name: string | null
}

export interface PlanCategory {
  id: string
  name: string
  sort: number
  hidden: boolean
  seed_key: string | null
  /** ช่องงบ = null ทั้งสามช่องเมื่อไม่มีสิทธิ์ดูยอดเงิน */
  budget_mode: PlanBudgetMode | null
  budget_percent: number | null
  budget_amount: number | null
  updated_at: string
}

export interface PlanTask {
  id: string
  period: PlanPeriod
  title: string
  category_id: string | null
  owner: PlanOwner
  owner_other: string | null
  /** วันที่ตั้งเอง (null = ใช้วันอัตโนมัติของช่วงเวลา) */
  due_date: string | null
  /** วันครบกำหนดที่ใช้จริง = due_date ?? wplan_period_due(วันงาน, period) */
  due: string
  /** status todo/doing และ due < วันนี้ (เวลาไทย) */
  overdue: boolean
  status: PlanTaskStatus
  note: string | null
  sort: number
  seed_key: string | null
  done_at: string | null
  updated_at: string
  updated_by_name: string | null
}

export interface PlanVendor {
  id: string
  name: string
  contact_name: string | null
  category_id: string | null
  status: PlanVendorStatus
  address: string | null
  phone: string | null
  website: string | null
  line_id: string | null
  capacity: number | null
  /** ราคาที่เสนอ — null เมื่อไม่มีสิทธิ์ดูยอดเงิน */
  price: number | null
  note: string | null
  sort: number
  /** จำนวนรายการจ่ายที่ยังไม่ยกเลิกของเวนเดอร์นี้ — null เมื่อไม่มีสิทธิ์ดูยอดเงิน */
  payments_count: number | null
  updated_at: string
  updated_by_name: string | null
}

export interface PlanPayment {
  id: string
  title: string
  vendor_id: string | null
  vendor_name: string | null
  category_id: string | null
  amount: number
  due_date: string | null
  paid: boolean
  paid_date: string | null
  paid_method: PlanPayMethod | null
  note: string | null
  slip_path: string | null
  receipt_path: string | null
  state: PlanPayState
  /** due_date − วันนี้ (ติดลบ = เลยกำหนด) ; null เมื่อไม่มีวันครบกำหนด/จ่ายแล้ว/ยกเลิก */
  days: number | null
  cancelled: boolean
  cancelled_at: string | null
  cancelled_by_name: string | null
  cancel_reason: string | null
  created_at: string
  created_by_name: string | null
  updated_at: string
  updated_by_name: string | null
}

export interface PlanTimelineRow {
  id: string
  /** 'HH:MM' หรือ null (ยังไม่กำหนดเวลา — อยู่ท้ายรายการ) */
  time_at: string | null
  time_end: string | null
  activity: string
  person: string | null
  phone: string | null
  note: string | null
  seed_key: string | null
  updated_at: string
}

export interface PlanKitItem {
  id: string
  grp: PlanKitGroup
  name: string
  qty: number | null
  prepared: boolean
  note: string | null
  sort: number
  seed_key: string | null
  updated_at: string
}

export interface PlanLogRow {
  id: number
  at: string
  entity: PlanLogEntity
  entity_id: string | null
  action: PlanLogAction
  money: boolean
  detail: Record<string, unknown>
  actor_name: string | null
}
export interface PlanHistory {
  rows: PlanLogRow[]
  more: boolean
}

// =====================================================================================
// 4) สรุป (wplan_summary — คำนวณที่เซิร์ฟเวอร์ที่เดียว)
// =====================================================================================

export interface PlanPeriodProgress {
  period: PlanPeriod
  total: number
  done: number
  skip: number
  /** total − skip */
  countable: number
  overdue: number
  /** floor(done × 100 ÷ countable) ; countable = 0 → null */
  percent: number | null
}
export interface PlanTaskSummary {
  total: number
  todo: number
  doing: number
  done: number
  skip: number
  countable: number
  overdue: number
  percent: number | null
  /** ครบทุกช่วงเวลาตามลำดับ PLAN_PERIODS (ช่วงที่ไม่มีงาน = 0) */
  by_period: PlanPeriodProgress[]
}
export interface PlanVendorCategoryRow {
  category_id: string | null
  listed: number
  booked: number
  /** งานในเช็คลิสต์ของหมวดนี้ที่ยังไม่เสร็จ (todo/doing) */
  open_tasks: number
}
export interface PlanVendorSummary {
  total: number
  by_status: Record<PlanVendorStatus, number>
  /** ทุกหมวดตามลำดับ sort + แถว category_id = null เมื่อมีเวนเดอร์/งานค้างที่ไม่ระบุหมวด */
  by_category: PlanVendorCategoryRow[]
}
export interface PlanMoneyRow {
  /** งบที่ตั้ง (null = ไม่ได้ตั้ง) */
  budget: number | null
  /** ใช้จริง = รวมยอดรายการที่ไม่ยกเลิก */
  actual: number
  /** actual − budget (null เมื่อ budget = null) ; บวก = เกินงบ */
  diff: number | null
  paid: number
  unpaid: number
  /** ยังไม่จ่าย และ due_date ≤ วันนี้ (เวลาไทย) */
  overdue: number
}
export interface PlanMoneyCategoryRow extends PlanMoneyRow {
  category_id: string | null
  /** จำนวนรายการที่ไม่ยกเลิก */
  count: number
}
export interface PlanPaymentAlert {
  payment_id: string
  title: string
  vendor_name: string | null
  category_id: string | null
  amount: number
  due_date: string | null
  state: 'overdue' | 'due' | 'nodue'
  days: number | null
}
export interface PlanEnvelopeCompare {
  /** ซองที่ไม่ยกเลิก (seat_env_totals) */
  count: number
  sum: number
  /** sum − actual (บวก = ยอดซองมากกว่าค่าใช้จ่าย) */
  net: number
}
export interface PlanMoneySummary {
  budget_total: number | null
  /** รวมงบรายหมวดที่ตั้งแล้ว */
  budgeted: number
  /** budget_total − budgeted ; null เมื่อยังไม่ตั้งงบรวม */
  unallocated: number | null
  /** รวม % ของหมวดที่ตั้งแบบ % (หน้าจอเตือนเมื่อ > 100) */
  percent_total: number
  /** แถวรวมท้ายตาราง: budget = budgeted (null เมื่อยังไม่มีหมวดไหนตั้งงบ) */
  total: PlanMoneyRow
  /** budget_total − actual ; null เมื่อยังไม่ตั้งงบรวม ; ติดลบ = เกินงบ */
  remaining: number | null
  unpaid_count: number
  overdue_count: number
  cancelled_count: number
  /** ทุกหมวดตามลำดับ sort (รวมหมวดที่ซ่อน) + แถว category_id = null เมื่อมีรายการไม่ระบุหมวด */
  by_category: PlanMoneyCategoryRow[]
  /** ยังไม่จ่าย: เลยกำหนดก่อน (เก่าสุดก่อน) → ใกล้ถึงกำหนด → ไม่มีวันครบกำหนด ; ไม่เกิน PLAN_LIMITS.alerts */
  alerts: PlanPaymentAlert[]
  alerts_total: number
  envelope: PlanEnvelopeCompare
}
export interface PlanSummary {
  /** วันนี้ตามเวลาไทยของเซิร์ฟเวอร์ (pos_bkk_today) */
  today: string
  tasks: PlanTaskSummary
  vendors: PlanVendorSummary
  /** null เมื่อไม่มีสิทธิ์ดูยอดเงิน */
  money: PlanMoneySummary | null
}

export interface PlanBundle {
  event_id: string
  access: PlanAccess
  book: PlanBook
  categories: PlanCategory[]
  tasks: PlanTask[]
  vendors: PlanVendor[]
  /** [] เมื่อไม่มีสิทธิ์ดูยอดเงิน */
  payments: PlanPayment[]
  timeline: PlanTimelineRow[]
  kit: PlanKitItem[]
  summary: PlanSummary
  today: string
  server_now: string
}

// =====================================================================================
// 5) RPC: ชื่อ / อาร์กิวเมนต์ / ผลลัพธ์
// =====================================================================================

export const PLAN_RPC = {
  get: 'wplan_get',
  history: 'wplan_history',
  saveSettings: 'wplan_save_settings',
  saveBudget: 'wplan_save_budget',
  saveCategory: 'wplan_save_category',
  saveCategoryBudgets: 'wplan_save_category_budgets',
  saveTask: 'wplan_save_task',
  saveVendor: 'wplan_save_vendor',
  savePayment: 'wplan_save_payment',
  setPaymentCancelled: 'wplan_set_payment_cancelled',
  setPaymentFile: 'wplan_set_payment_file',
  saveTimeline: 'wplan_save_timeline',
  saveKitItem: 'wplan_save_kit_item',
  delete: 'wplan_delete',
  reorder: 'wplan_reorder',
  import: 'wplan_import',
} as const
export type PlanRpcName = (typeof PLAN_RPC)[keyof typeof PLAN_RPC]
export const PLAN_RPC_NAMES: readonly PlanRpcName[] = [
  'wplan_get', 'wplan_history', 'wplan_save_settings', 'wplan_save_budget', 'wplan_save_category',
  'wplan_save_category_budgets', 'wplan_save_task', 'wplan_save_vendor', 'wplan_save_payment',
  'wplan_set_payment_cancelled', 'wplan_set_payment_file', 'wplan_save_timeline', 'wplan_save_kit_item',
  'wplan_delete', 'wplan_reorder', 'wplan_import',
]
/** ตัวตรวจไฟล์ของนโยบาย storage — ผู้ใช้ที่ล็อกอินเรียกได้ (คืน boolean) แต่หน้าจอไม่ต้องเรียก */
export const PLAN_FILE_CHECK_FN = 'wplan_file_ok'

/** เงินที่ส่งไปเซิร์ฟเวอร์: ตัวเลข (ทศนิยม ≤ 2) หรือสตริงตัวเลข ; null = ล้างค่า */
export type PlanMoneyInput = number | string | null

/** สร้างใหม่ = client_id (สุ่มครั้งเดียว ส่งเดิมทุกครั้งที่ลองซ้ำ) ; แก้ไข = id + updated_at ที่โหลดมา */
export interface PlanCreateRef { client_id: string; id?: undefined; updated_at?: undefined }
export interface PlanUpdateRef { id: string; updated_at: string; client_id?: undefined }
export type PlanRef = PlanCreateRef | PlanUpdateRef

/** แก้ไข = ส่งเฉพาะคีย์ที่เปลี่ยน (คีย์ที่ไม่ส่ง = คงเดิม ; ส่ง null = ล้างค่า) */
export interface PlanSettingsInput {
  settings_at: string | null
  quota_groom?: number | null
  quota_bride?: number | null
  quota_both?: number | null
}
export interface PlanBudgetInput {
  budget_at: string | null
  budget_total: PlanMoneyInput
}
export type PlanCategoryInput = PlanRef & { name?: string; hidden?: boolean }
export interface PlanCategoryBudgetInput {
  id: string
  updated_at: string
  mode: PlanBudgetMode
  percent?: number | string | null
  amount?: PlanMoneyInput
}
export type PlanTaskInput = PlanRef & {
  period?: PlanPeriod
  title?: string
  category_id?: string | null
  owner?: PlanOwner
  owner_other?: string | null
  due_date?: string | null
  status?: PlanTaskStatus
  note?: string | null
}
export type PlanVendorInput = PlanRef & {
  name?: string
  contact_name?: string | null
  category_id?: string | null
  status?: PlanVendorStatus
  address?: string | null
  phone?: string | null
  website?: string | null
  line_id?: string | null
  capacity?: number | null
  /** ต้องมีสิทธิ์ยอดเงิน — ไม่มีสิทธิ์ห้ามส่งคีย์นี้ (42501 no_money) */
  price?: PlanMoneyInput
  note?: string | null
}
export type PlanPaymentInput = PlanRef & {
  title?: string
  vendor_id?: string | null
  category_id?: string | null
  amount?: PlanMoneyInput
  due_date?: string | null
  /** true = จ่ายแล้ว (paid_date ว่าง = คงวันเดิม หรือวันนี้) ; false = ยังไม่จ่าย (ล้างวันที่/วิธีจ่าย) */
  paid?: boolean
  paid_date?: string | null
  paid_method?: PlanPayMethod | null
  note?: string | null
}
export type PlanTimelineInput = PlanRef & {
  time_at?: string | null
  time_end?: string | null
  activity?: string
  person?: string | null
  phone?: string | null
  note?: string | null
}
export type PlanKitInput = PlanRef & {
  grp?: PlanKitGroup
  name?: string
  qty?: number | null
  prepared?: boolean
  note?: string | null
}

export interface PlanImportRowBase {
  /** เลขแถวในชีต (เริ่ม 1) — เซิร์ฟเวอร์ส่งกลับในผลตรวจ */
  row: number
}
export interface PlanImportCategoryRow extends PlanImportRowBase {
  name: string
  seed_key?: string | null
}
export interface PlanImportTaskRow extends PlanImportRowBase {
  title: string
  period: PlanPeriod
  /** ชื่อหมวด (ไม่สนตัวพิมพ์เล็ก/ใหญ่) */
  category?: string | null
  /** seed_key ของหมวดเริ่มต้น (ใช้ก่อนชื่อ — หมวดที่ถูกเปลี่ยนชื่อยังจับคู่ได้) */
  category_key?: string | null
  owner?: PlanOwner | null
  owner_other?: string | null
  due_date?: string | null
  status?: PlanTaskStatus | null
  note?: string | null
  seed_key?: string | null
}
export interface PlanImportVendorRow extends PlanImportRowBase {
  name: string
  contact_name?: string | null
  category?: string | null
  category_key?: string | null
  status?: PlanVendorStatus | null
  address?: string | null
  phone?: string | null
  website?: string | null
  line_id?: string | null
  capacity?: number | null
  price?: PlanMoneyInput
  note?: string | null
}
export interface PlanImportPaymentRow extends PlanImportRowBase {
  title: string
  /** ชื่อเวนเดอร์ — จับคู่กับเวนเดอร์ของงานด้วย planNorm */
  vendor?: string | null
  category?: string | null
  category_key?: string | null
  amount: PlanMoneyInput
  due_date?: string | null
  paid?: boolean | null
  paid_date?: string | null
  paid_method?: PlanPayMethod | null
  note?: string | null
}
export interface PlanImportTimelineRow extends PlanImportRowBase {
  time_at?: string | null
  time_end?: string | null
  activity: string
  person?: string | null
  phone?: string | null
  note?: string | null
  seed_key?: string | null
}
export interface PlanImportKitRow extends PlanImportRowBase {
  grp?: PlanKitGroup | null
  name: string
  qty?: number | null
  prepared?: boolean | null
  note?: string | null
  seed_key?: string | null
}
export interface PlanImportRowsByKind {
  categories: PlanImportCategoryRow
  tasks: PlanImportTaskRow
  vendors: PlanImportVendorRow
  payments: PlanImportPaymentRow
  timeline: PlanImportTimelineRow
  kit: PlanImportKitRow
}
export type PlanImportRow = PlanImportRowsByKind[PlanImportKind]
export interface PlanImportInput<K extends PlanImportKind = PlanImportKind> {
  /** สุ่มครั้งเดียวต่อการนำเข้า 1 ครั้ง (ส่งเดิมจนสำเร็จ) — dry_run ไม่บันทึกรหัสนี้ */
  client_id: string
  kind: K
  rows: PlanImportRowsByKind[K][]
  dry_run: boolean
  /** หมวดที่ยังไม่มี → สร้างให้ (false = แถวนั้นผิด) */
  create_categories: boolean
  /** (payments) เวนเดอร์ที่ยังไม่มี → สร้างให้ สถานะ "จองแล้ว" (false = แถวนั้นผิด) */
  create_vendors: boolean
}

export type PlanImportRowStatus = 'ok' | 'duplicate' | 'error'
export interface PlanImportRowResult {
  row: number
  status: PlanImportRowStatus
  message: string | null
  existing_id: string | null
}
export interface PlanImportResult {
  dry_run: boolean
  kind: PlanImportKind
  rows: PlanImportRowResult[]
  counts: { ok: number; duplicate: number; error: number }
  new_categories: string[]
  new_vendors: string[]
  /** จำนวนแถวที่เพิ่มจริง (dry_run = 0) */
  created: number
  /** client_id นี้นำเข้าไปแล้ว — ผลเดิม ไม่เพิ่มซ้ำ */
  already_imported: boolean
  /** null เมื่อ dry_run */
  summary: PlanSummary | null
}

/** ผลของ RPC บันทึกแถว: already_saved = ส่งซ้ำ/อยู่ในสถานะนั้นอยู่แล้ว (ไม่ได้เปลี่ยนอะไร) */
export interface PlanWriteResult<T> {
  row: T
  already_saved: boolean
  summary: PlanSummary
}
export interface PlanBookResult {
  book: PlanBook
  summary: PlanSummary
}
export interface PlanCategoriesResult {
  categories: PlanCategory[]
  summary: PlanSummary
}
export interface PlanDeleteResult {
  kind: PlanDeleteKind
  id: string
  /** true = ไม่พบแถวแล้ว (ลบไปก่อนหน้า/กดซ้ำ) — ถือว่าสำเร็จ */
  already: boolean
  /** null เมื่อ already */
  summary: PlanSummary | null
}
export interface PlanReorderResult {
  kind: PlanReorderKind
  rows: { id: string; sort: number; updated_at: string }[]
}

export interface PlanRpcArgs {
  wplan_get: { p_event_id: string }
  wplan_history: { p_event_id: string; p_entity: PlanLogEntity | null; p_entity_id: string | null }
  wplan_save_settings: { p_event_id: string; p: PlanSettingsInput }
  wplan_save_budget: { p_event_id: string; p: PlanBudgetInput }
  wplan_save_category: { p_event_id: string; p: PlanCategoryInput }
  wplan_save_category_budgets: { p_event_id: string; p: { items: PlanCategoryBudgetInput[] } }
  wplan_save_task: { p_event_id: string; p: PlanTaskInput }
  wplan_save_vendor: { p_event_id: string; p: PlanVendorInput }
  wplan_save_payment: { p_event_id: string; p: PlanPaymentInput }
  wplan_set_payment_cancelled: { p_id: string; p_cancelled: boolean; p_reason: string; p_updated_at: string }
  wplan_set_payment_file: { p_id: string; p_slot: PlanProofSlot; p_path: string | null; p_updated_at: string }
  wplan_save_timeline: { p_event_id: string; p: PlanTimelineInput }
  wplan_save_kit_item: { p_event_id: string; p: PlanKitInput }
  wplan_delete: { p_kind: PlanDeleteKind; p_id: string; p_updated_at: string }
  wplan_reorder: { p_event_id: string; p_kind: PlanReorderKind; p_ids: string[] }
  wplan_import: { p_event_id: string; p: PlanImportInput }
}

export interface PlanRpcReturn {
  wplan_get: PlanBundle
  wplan_history: PlanHistory
  wplan_save_settings: PlanBookResult
  wplan_save_budget: PlanBookResult
  wplan_save_category: PlanWriteResult<PlanCategory>
  wplan_save_category_budgets: PlanCategoriesResult
  wplan_save_task: PlanWriteResult<PlanTask>
  wplan_save_vendor: PlanWriteResult<PlanVendor>
  wplan_save_payment: PlanWriteResult<PlanPayment>
  wplan_set_payment_cancelled: PlanWriteResult<PlanPayment>
  wplan_set_payment_file: PlanWriteResult<PlanPayment>
  wplan_save_timeline: PlanWriteResult<PlanTimelineRow>
  wplan_save_kit_item: PlanWriteResult<PlanKitItem>
  wplan_delete: PlanDeleteResult
  wplan_reorder: PlanReorderResult
  wplan_import: PlanImportResult
}

/** ผลการเรียก (runner ของ usePlan) — ไม่ throw */
export type PlanCallResult<T> =
  | { ok: true; data: T }
  | {
      ok: false
      /** ข้อความไทยพร้อมแสดง */
      error: string
      hint: string | null
      /** เครื่องอื่นแก้ไปแล้ว / รายการเปลี่ยน — runner สั่งโหลดใหม่ให้แล้ว */
      conflict: boolean
      /** ยังไม่ได้รัน fix-33 — runner เปลี่ยนแท็บเป็นหน้าประกาศแล้ว */
      missing: boolean
      /** false = ไม่รู้ผล (เน็ตหลุด/หมดเวลา) — ลองซ้ำด้วย client_id เดิมได้ */
      answered: boolean
    }

/** เรียก RPC ของแท็บนี้ + แปลผลด้วย PLAN_PARSERS + อัปเดตข้อมูลในหน้าจอให้อัตโนมัติ (แถว/สรุป/ลบ/เรียงลำดับ) */
export type PlanRunner = <K extends PlanRpcName>(fn: K, args: PlanRpcArgs[K]) => Promise<PlanCallResult<PlanRpcReturn[K]>>

// =====================================================================================
// 6) props ของแต่ละส่วน (ไฟล์/ชื่อ export ตายตัว — PlanTab import ตามนี้)
//    overview/OverviewPanel.tsx · checklist/ChecklistPanel.tsx · vendors/VendorsPanel.tsx · budget/BudgetPanel.tsx
//    timetable/TimetablePanel.tsx · kit/KitPanel.tsx  (ทุกไฟล์ export default)
//    budget/CategoryManagerDialog.tsx · budget/PlanHistoryDialog.tsx · import/PlanImportDialog.tsx (export default)
// =====================================================================================

export type PlanEventInfo = Pick<SeatEvent, 'id' | 'name1' | 'name2' | 'event_date' | 'archived' | 'purged_at' | 'status' | 'schedule'>

/** โทสต์ของแท็บ (= ToastValue ของ PageToast ที่ไม่เป็น null) */
export interface PlanToast {
  ok: boolean
  text: string
}

export interface PlanPanelProps {
  event: PlanEventInfo
  data: PlanBundle
  /** access.locked หรือ event.archived หรือ event.purged_at — ปิดปุ่มเขียนทุกปุ่ม */
  locked: boolean
  run: PlanRunner
  /**
   * โหลดใหม่ทั้งชุด (ไม่ throw) — สำหรับปุ่ม "โหลดข้อมูลล่าสุด" เท่านั้น ;
   * บันทึกไม่สำเร็จแบบ conflict / not_found / no_money / สิทธิ์ถูกถอน / ไม่รู้ผล → runner โหลดใหม่ให้เอง
   * (usePlan.planShouldReload) — แผงต้องไม่สั่งซ้ำ
   */
  reload: () => Promise<void>
  notify: (t: PlanToast) => void
  /** เปิดหน้าต่างจัดการหมวด (เพิ่ม/เปลี่ยนชื่อ/เรียง/ซ่อน/ลบ) */
  openCategories: () => void
  /** เปิดหน้าต่าง "นำเข้าจากชีต" โดยเลือกชนิดไว้ให้ */
  openImport: (kind: Exclude<PlanImportKind, 'categories'>) => void
  /** เปิดประวัติ (entityId = null → ทั้งงานของชนิดนั้น) */
  openHistory: (entity: PlanLogEntity, entityId: string | null, title: string) => void
}

export interface PlanOverviewProps extends PlanPanelProps {
  /** รายชื่อแขกจาก EventStore (useSeatEvent().parties) — สรุปแขกคำนวณฝั่งเครื่อง ไม่มี RPC เพิ่ม */
  parties: readonly SeatParty[]
  onGo: (tab: PlanSubTab) => void
}
export type PlanChecklistProps = PlanPanelProps
export type PlanVendorsProps = PlanPanelProps
export type PlanBudgetProps = PlanPanelProps
/** ใช้ event.schedule (กำหนดการหน้าแขก) สำหรับปุ่ม "ดึงจากกำหนดการหน้าแขก" */
export type PlanTimetableProps = PlanPanelProps
export type PlanKitProps = PlanPanelProps

export interface PlanCategoryManagerProps {
  event: PlanEventInfo
  data: PlanBundle
  locked: boolean
  run: PlanRunner
  notify: (t: PlanToast) => void
  onClose: () => void
}

export interface PlanHistoryDialogProps {
  eventId: string
  entity: PlanLogEntity
  entityId: string | null
  title: string
  data: PlanBundle
  run: PlanRunner
  onClose: () => void
}

export interface PlanImportDialogProps {
  event: PlanEventInfo
  data: PlanBundle
  locked: boolean
  initialKind: Exclude<PlanImportKind, 'categories'>
  run: PlanRunner
  onClose: () => void
  /**
   * นำเข้าสำเร็จ — เรียกตอนผู้ใช้กดปิดหน้าสรุปผล (ไม่ใช่ทันทีที่บันทึกเสร็จ) ;
   * runner โหลดข้อมูลใหม่ให้ตั้งแต่ตอนบันทึกแล้ว — ผู้เรียกแค่ปิดหน้าต่าง + แจ้งผล
   */
  onDone: (r: PlanImportResult) => void
}

/** สรุปแขกของภาพรวม (overview/guestSummary.ts คำนวณจาก parties ด้วย rsvpCounts / notePriority ของ guestUx) */
export interface PlanGuestSideRow {
  side: SeatSide
  /** จำนวนกลุ่ม (ไม่นับรอตรวจที่ยังไม่มาถึง) */
  parties: number
  /** จำนวนคน = rsvpCounts(...).total ของฝ่ายนั้น */
  people: number
  yes: number
  no: number
  maybe: number
  pending: number
  quota: number | null
  /** people − quota (บวก = เกินโควตา) ; null เมื่อไม่ได้ตั้งโควตา */
  over: number | null
}
export interface PlanGuestPriorityRow {
  /** 'A'..'D' หรือ null = ไม่ระบุ */
  letter: string | null
  parties: number
  people: number
}
export interface PlanGuestSummary {
  sides: PlanGuestSideRow[]
  total: Omit<PlanGuestSideRow, 'side'>
  priority: PlanGuestPriorityRow[]
  /** กลุ่มที่รอตรวจ (needs_review) */
  review: number
}

// =====================================================================================
// 7) รายการเริ่มต้น (เขียนขึ้นใหม่ทั้งหมด — เพิ่มเมื่อผู้ใช้กดปุ่มเท่านั้น ผ่าน wplan_import ; ไม่มีงบตั้งต้น)
// =====================================================================================

export interface PlanDefaultCategory {
  key: string
  name: string
}
export const PLAN_DEFAULT_CATEGORIES: readonly PlanDefaultCategory[] = [
  { key: 'venue', name: 'สถานที่และอาหาร' },
  { key: 'attire', name: 'ชุดและการแต่งหน้า' },
  { key: 'photo', name: 'ภาพนิ่งและวิดีโอ' },
  { key: 'decor', name: 'ดอกไม้และตกแต่ง' },
  { key: 'ceremony', name: 'พิธีการและของในพิธี' },
  { key: 'music', name: 'ดนตรีและพิธีกร' },
  { key: 'print', name: 'การ์ดและของชำร่วย' },
  { key: 'ring', name: 'แหวนและเครื่องประดับ' },
  { key: 'dowry', name: 'สินสอดและของหมั้น' },
  { key: 'travel', name: 'การเดินทางและที่พัก' },
  { key: 'honeymoon', name: 'ฮันนีมูน' },
  { key: 'misc', name: 'อื่นๆ' },
]

export interface PlanDefaultTask {
  key: string
  period: PlanPeriod
  title: string
  /** key ของ PLAN_DEFAULT_CATEGORIES หรือ null = ไม่ระบุหมวด */
  category: string | null
}
export const PLAN_DEFAULT_TASKS: readonly PlanDefaultTask[] = [
  { key: 't01', period: 'm12', title: 'คุยกับครอบครัวทั้งสองฝ่ายเรื่องรูปแบบงานและช่วงเวลาที่สะดวก', category: null },
  { key: 't02', period: 'm12', title: 'ตั้งงบประมาณรวม และตกลงกันว่าแต่ละฝ่ายดูแลส่วนไหน', category: null },
  { key: 't03', period: 'm12', title: 'หาฤกษ์และเลือกวันงานที่ผู้ใหญ่ทั้งสองบ้านสะดวก', category: 'ceremony' },
  { key: 't04', period: 'm12', title: 'ประมาณจำนวนแขกคร่าวๆ ของแต่ละฝ่าย', category: null },
  { key: 't05', period: 'm12', title: 'ดูสถานที่จัดงานอย่างน้อย 2–3 แห่ง แล้ววางมัดจำแห่งที่เลือก', category: 'venue' },
  { key: 't06', period: 'm8', title: 'เลือกและจองช่างภาพกับทีมวิดีโอ', category: 'photo' },
  { key: 't07', period: 'm8', title: 'ติดต่อทีมออแกไนซ์หรือทีมตกแต่งสถานที่', category: 'decor' },
  { key: 't08', period: 'm8', title: 'หาร้านชุดและนัดลองชุดรอบแรก', category: 'attire' },
  { key: 't09', period: 'm8', title: 'จองช่างแต่งหน้าและทำผมสำหรับวันงาน', category: 'attire' },
  { key: 't10', period: 'm8', title: 'วางแผนถ่ายภาพก่อนแต่ง: สถานที่ ชุด และวันถ่าย', category: 'photo' },
  { key: 't11', period: 'm6', title: 'ทำรายชื่อแขกฉบับแรกในแท็บรายชื่อแขก แยกฝ่ายเจ้าบ่าวและเจ้าสาว', category: null },
  { key: 't12', period: 'm6', title: 'จองวงดนตรีหรือดีเจ และพิธีกร', category: 'music' },
  { key: 't13', period: 'm6', title: 'เลือกโทนสีและสไตล์ดอกไม้ของงาน', category: 'decor' },
  { key: 't14', period: 'm6', title: 'เลือกแบบแหวนแต่งงานและสั่งทำ', category: 'ring' },
  { key: 't15', period: 'm6', title: 'จองที่พักให้ญาติที่เดินทางมาจากต่างจังหวัด', category: 'travel' },
  { key: 't16', period: 'm6', title: 'วางแผนฮันนีมูนและลางานให้ตรงกัน', category: 'honeymoon' },
  { key: 't17', period: 'm4', title: 'ออกแบบการ์ดเชิญและสั่งพิมพ์', category: 'print' },
  { key: 't18', period: 'm4', title: 'เลือกของชำร่วยและสั่งเผื่อจำนวนไว้เล็กน้อย', category: 'print' },
  { key: 't19', period: 'm4', title: 'ชิมอาหารและสรุปเมนูกับสถานที่', category: 'venue' },
  { key: 't20', period: 'm4', title: 'นิมนต์พระสำหรับพิธีช่วงเช้า (ถ้ามี)', category: 'ceremony' },
  { key: 't21', period: 'm4', title: 'เตรียมรายการของในขบวนขันหมากและพิธีช่วงเช้า', category: 'ceremony' },
  { key: 't22', period: 'm4', title: 'นัดผู้ใหญ่คุยเรื่องสินสอดและของหมั้น', category: 'dowry' },
  { key: 't23', period: 'm2', title: 'ส่งการ์ดเชิญพร้อมลิงก์ตอบรับให้แขก', category: 'print' },
  { key: 't24', period: 'm2', title: 'ลองชุดรอบสองและนัดแก้ทรง', category: 'attire' },
  { key: 't25', period: 'm2', title: 'เลือกเพลงสำหรับช่วงสำคัญของงาน', category: 'music' },
  { key: 't26', period: 'm2', title: 'เตรียมวิดีโอหรือสไลด์ภาพเรื่องราวของบ่าวสาว', category: 'photo' },
  { key: 't27', period: 'm2', title: 'ชวนเพื่อนเจ้าบ่าวเพื่อนเจ้าสาวและแบ่งหน้าที่กัน', category: null },
  { key: 't28', period: 'm1', title: 'สรุปจำนวนแขกที่ตอบรับแล้วแจ้งยอดกับสถานที่', category: 'venue' },
  { key: 't29', period: 'm1', title: 'จัดผังที่นั่งแขกในแท็บผังและรายชื่อแขก', category: null },
  { key: 't30', period: 'm1', title: 'ยืนยันเวลานัดกับทีมงานทุกเจ้า', category: null },
  { key: 't31', period: 'm1', title: 'จองคิวจดทะเบียนสมรส (ถ้าวางแผนจดช่วงเดียวกับงาน)', category: null },
  { key: 't32', period: 'w2', title: 'ลองชุดครั้งสุดท้ายพร้อมรองเท้าและเครื่องประดับ', category: 'attire' },
  { key: 't33', period: 'w2', title: 'ซ้อมลำดับพิธีกับพิธีกรและผู้ใหญ่ที่เกี่ยวข้อง', category: 'ceremony' },
  { key: 't34', period: 'w2', title: 'ทำลำดับงานวันจริงแล้วส่งให้ทีมงานทุกคน', category: null },
  { key: 't35', period: 'w2', title: 'ตรวจยอดค้างจ่ายและเตรียมเงินงวดสุดท้าย', category: null },
  { key: 't36', period: 'w1', title: 'จัดของที่ต้องใช้ในวันงานตามแท็บ "ของที่ต้องเตรียม"', category: null },
  { key: 't37', period: 'w1', title: 'ยืนยันรถรับส่งและที่จอดรถสำหรับแขก', category: 'travel' },
  { key: 't38', period: 'w1', title: 'เตรียมซองค่าจ้างทีมงานแยกตามเจ้า', category: null },
  { key: 't39', period: 'w1', title: 'พักผ่อนให้พอและเลี่ยงนัดที่ไม่จำเป็น', category: null },
  { key: 't40', period: 'day', title: 'มอบหมายคนดูแลซองและของขวัญ', category: null },
  { key: 't41', period: 'day', title: 'เดินตรวจสถานที่ก่อนแขกมาถึง', category: 'venue' },
  { key: 't42', period: 'after', title: 'คืนชุดและของที่เช่ามา', category: 'attire' },
  { key: 't43', period: 'after', title: 'จ่ายยอดคงเหลือให้ทีมงานที่ยังค้าง', category: null },
  { key: 't44', period: 'after', title: 'ส่งข้อความขอบคุณแขกและผู้ใหญ่ที่มาร่วมงาน', category: null },
  { key: 't45', period: 'after', title: 'รับไฟล์ภาพและวิดีโอจากช่างภาพ', category: 'photo' },
]

export interface PlanDefaultKitItem {
  key: string
  grp: PlanKitGroup
  name: string
  qty: number | null
}
export const PLAN_DEFAULT_KIT: readonly PlanDefaultKitItem[] = [
  { key: 'k01', grp: 'ceremony', name: 'พานแหวนหมั้นและกล่องแหวน', qty: null },
  { key: 'k02', grp: 'ceremony', name: 'มงคลแฝดและแป้งเจิม', qty: null },
  { key: 'k03', grp: 'ceremony', name: 'ซองใส่ปัจจัยถวายพระ', qty: null },
  { key: 'k04', grp: 'ceremony', name: 'ผ้าขนหนูผืนเล็กสำหรับพิธีรดน้ำ', qty: 2 },
  { key: 'k05', grp: 'ceremony', name: 'ปากกาสำหรับเซ็นทะเบียนสมรส', qty: 2 },
  { key: 'k06', grp: 'attire', name: 'ชุดสำรองอย่างละหนึ่งชุด', qty: null },
  { key: 'k07', grp: 'attire', name: 'รองเท้าคู่ที่ใส่สบายไว้เปลี่ยน', qty: null },
  { key: 'k08', grp: 'attire', name: 'เข็มกลัด กิ๊บ และยางรัดผม', qty: null },
  { key: 'k09', grp: 'attire', name: 'ถุงน่องสำรอง', qty: 2 },
  { key: 'k10', grp: 'beauty', name: 'ลิปสติกสีเดียวกับที่ใช้ในงาน', qty: null },
  { key: 'k11', grp: 'beauty', name: 'แป้งพัฟและกระดาษซับมัน', qty: null },
  { key: 'k12', grp: 'beauty', name: 'สเปรย์จัดทรงผมขนาดพกพา', qty: null },
  { key: 'k13', grp: 'beauty', name: 'น้ำหอม', qty: null },
  { key: 'k14', grp: 'emergency', name: 'ยาประจำตัวและยาแก้ปวด', qty: null },
  { key: 'k15', grp: 'emergency', name: 'พลาสเตอร์ปิดแผล', qty: null },
  { key: 'k16', grp: 'emergency', name: 'เข็มและด้ายสีเดียวกับชุด', qty: null },
  { key: 'k17', grp: 'emergency', name: 'กรรไกรเล็ก', qty: null },
  { key: 'k18', grp: 'emergency', name: 'สายชาร์จและแบตสำรอง', qty: null },
  { key: 'k19', grp: 'emergency', name: 'ร่มพับ', qty: null },
  { key: 'k20', grp: 'docs', name: 'บัตรประชาชนของบ่าวสาว', qty: null },
  { key: 'k21', grp: 'docs', name: 'เงินสดย่อยสำหรับค่าใช้จ่ายหน้างาน', qty: null },
  { key: 'k22', grp: 'docs', name: 'ซองค่าจ้างทีมงาน (แยกตามเจ้า)', qty: null },
  { key: 'k23', grp: 'docs', name: 'ลำดับงานวันจริงฉบับพิมพ์', qty: null },
  { key: 'k24', grp: 'docs', name: 'ผังที่นั่งแขกฉบับพิมพ์', qty: null },
  { key: 'k25', grp: 'reception', name: 'สมุดอวยพรและปากกาหลายด้าม', qty: null },
  { key: 'k26', grp: 'reception', name: 'กล่องรับซอง', qty: 1 },
  { key: 'k27', grp: 'reception', name: 'ป้ายต้อนรับหน้างาน', qty: 1 },
  { key: 'k28', grp: 'reception', name: 'ของชำร่วยตามจำนวนแขก', qty: null },
  { key: 'k29', grp: 'reception', name: 'ป้ายชื่อโต๊ะ', qty: null },
]

export interface PlanDefaultTimelineRow {
  key: string
  time: string
  activity: string
}
/** ตัวอย่างลำดับงาน (ปุ่ม "เพิ่มตัวอย่างลำดับงาน" ตอนยังว่าง) — ไม่มีชื่อคน/เบอร์ */
export const PLAN_DEFAULT_TIMELINE: readonly PlanDefaultTimelineRow[] = [
  { key: 'l01', time: '06:00', activity: 'ช่างแต่งหน้าเริ่มเตรียมตัวเจ้าสาว' },
  { key: 'l02', time: '07:00', activity: 'พระสงฆ์มาถึง เริ่มพิธีช่วงเช้า' },
  { key: 'l03', time: '08:30', activity: 'ตั้งขบวนขันหมาก' },
  { key: 'l04', time: '09:30', activity: 'พิธีหมั้นและสวมแหวน' },
  { key: 'l05', time: '10:30', activity: 'พิธีรดน้ำสังข์' },
  { key: 'l06', time: '12:00', activity: 'พักรับประทานอาหารกลางวัน' },
  { key: 'l07', time: '17:30', activity: 'เปิดลงทะเบียนต้อนรับแขก' },
  { key: 'l08', time: '18:30', activity: 'เริ่มงานเลี้ยง' },
  { key: 'l09', time: '19:30', activity: 'บ่าวสาวขึ้นกล่าวขอบคุณ' },
  { key: 'l10', time: '20:30', activity: 'ถ่ายภาพร่วมกับแขก' },
  { key: 'l11', time: '21:30', activity: 'ปิดงาน' },
]

function defaultCategoryName(key: string | null): string | null {
  if (!key) return null
  const c = PLAN_DEFAULT_CATEGORIES.find(x => x.key === key)
  return c ? c.name : null
}

/** แถวนำเข้าของปุ่ม "เพิ่มหมวดเริ่มต้น" (kind 'categories') */
export function planDefaultCategoryRows(): PlanImportCategoryRow[] {
  return PLAN_DEFAULT_CATEGORIES.map((c, i) => ({ row: i + 1, name: c.name, seed_key: c.key }))
}
/** แถวนำเข้าของปุ่ม "เพิ่มรายการเริ่มต้น" ในเช็คลิสต์ (kind 'tasks', create_categories: true) */
export function planDefaultTaskRows(): PlanImportTaskRow[] {
  return PLAN_DEFAULT_TASKS.map((t, i) => ({
    row: i + 1,
    title: t.title,
    period: t.period,
    category: defaultCategoryName(t.category),
    category_key: t.category,
    owner: 'both',
    status: 'todo',
    seed_key: t.key,
  }))
}
/** แถวนำเข้าของปุ่ม "เพิ่มรายการเริ่มต้น" ในของที่ต้องเตรียม (kind 'kit') */
export function planDefaultKitRows(): PlanImportKitRow[] {
  return PLAN_DEFAULT_KIT.map((k, i) => ({ row: i + 1, grp: k.grp, name: k.name, qty: k.qty, prepared: false, seed_key: k.key }))
}
/** แถวนำเข้าของปุ่ม "เพิ่มตัวอย่างลำดับงาน" (kind 'timeline') */
export function planDefaultTimelineRows(): PlanImportTimelineRow[] {
  return PLAN_DEFAULT_TIMELINE.map((l, i) => ({ row: i + 1, time_at: l.time, activity: l.activity, seed_key: l.key }))
}
/** แถวนำเข้าของปุ่ม "ดึงจากกำหนดการหน้าแขก" — ข้ามแถวที่ไม่มีชื่อกิจกรรม ; เวลาไม่ใช่ HH:MM = ไม่ระบุเวลา */
export function planScheduleRows(schedule: readonly SeatScheduleRow[] | null | undefined): PlanImportTimelineRow[] {
  const out: PlanImportTimelineRow[] = []
  ;(schedule ?? []).forEach((s, i) => {
    const activity = typeof s?.label === 'string' ? s.label.trim() : ''
    if (!activity) return
    out.push({ row: i + 1, time_at: planTimeKey(s.time), activity: activity.slice(0, PLAN_TEXT_MAX.activity) })
  })
  return out
}

// =====================================================================================
// 8) ช่องของหน้าต่างนำเข้า (หัวคอลัมน์ที่รู้จัก — ตัวพิมพ์เล็ก ตัดช่องว่าง ; ใช้คู่กับ planNorm)
// =====================================================================================

export type PlanImportFieldType = 'text' | 'date' | 'time' | 'money' | 'int' | 'bool' | 'enum' | 'period' | 'category' | 'vendor'
export interface PlanImportFieldDef {
  key: string
  label: string
  type: PlanImportFieldType
  required: boolean
  /** ช่องเงิน: แสดง/จับคู่ได้เฉพาะผู้มีสิทธิ์ยอดเงิน */
  money: boolean
  aliases: readonly string[]
}
export const PLAN_IMPORT_FIELDS: Readonly<Record<Exclude<PlanImportKind, 'categories'>, readonly PlanImportFieldDef[]>> = {
  tasks: [
    { key: 'title', label: 'สิ่งที่ต้องทำ', type: 'text', required: true, money: false, aliases: ['สิ่งที่ต้องทำ', 'งาน', 'รายการ', 'task', 'to do', 'todo', 'item'] },
    { key: 'period', label: 'ช่วงเวลา', type: 'period', required: false, money: false, aliases: ['ช่วงเวลา', 'ช่วง', 'ระยะเวลา', 'period', 'timeline', 'when'] },
    { key: 'category', label: 'หมวด', type: 'category', required: false, money: false, aliases: ['หมวด', 'หมวดหมู่', 'ประเภท', 'category'] },
    { key: 'owner', label: 'ผู้รับผิดชอบ', type: 'enum', required: false, money: false, aliases: ['ผู้รับผิดชอบ', 'คนทำ', 'ใครทำ', 'owner', 'who'] },
    { key: 'due_date', label: 'วันครบกำหนด', type: 'date', required: false, money: false, aliases: ['วันครบกำหนด', 'ครบกำหนด', 'กำหนดเสร็จ', 'วันที่', 'due', 'due date', 'deadline'] },
    { key: 'status', label: 'สถานะ', type: 'enum', required: false, money: false, aliases: ['สถานะ', 'เสร็จ', 'status', 'done'] },
    { key: 'note', label: 'หมายเหตุ', type: 'text', required: false, money: false, aliases: ['หมายเหตุ', 'โน้ต', 'note', 'notes'] },
  ],
  vendors: [
    { key: 'name', label: 'ชื่อเวนเดอร์', type: 'text', required: true, money: false, aliases: ['ชื่อเวนเดอร์', 'เวนเดอร์', 'ชื่อร้าน', 'ร้าน', 'ชื่อ', 'vendor', 'name', 'company'] },
    { key: 'contact_name', label: 'ผู้ติดต่อ', type: 'text', required: false, money: false, aliases: ['ผู้ติดต่อ', 'ชื่อผู้ติดต่อ', 'contact', 'contact person'] },
    { key: 'category', label: 'หมวด', type: 'category', required: false, money: false, aliases: ['หมวด', 'หมวดหมู่', 'ประเภท', 'category'] },
    { key: 'status', label: 'สถานะ', type: 'enum', required: false, money: false, aliases: ['สถานะ', 'status'] },
    { key: 'address', label: 'ที่อยู่', type: 'text', required: false, money: false, aliases: ['ที่อยู่', 'address'] },
    { key: 'phone', label: 'เบอร์โทร', type: 'text', required: false, money: false, aliases: ['เบอร์โทร', 'โทร', 'เบอร์', 'โทรศัพท์', 'phone', 'tel'] },
    { key: 'website', label: 'เว็บไซต์', type: 'text', required: false, money: false, aliases: ['เว็บไซต์', 'เว็บ', 'website', 'url', 'link'] },
    { key: 'line_id', label: 'LINE', type: 'text', required: false, money: false, aliases: ['ไลน์', 'line', 'line id'] },
    { key: 'capacity', label: 'รับแขกได้ (คน)', type: 'int', required: false, money: false, aliases: ['รับแขกได้', 'จำนวนแขกที่รับได้', 'ความจุ', 'capacity', 'guests'] },
    { key: 'price', label: 'ราคาที่เสนอ', type: 'money', required: false, money: true, aliases: ['ราคาที่เสนอ', 'ราคา', 'ใบเสนอราคา', 'price', 'quote'] },
    { key: 'note', label: 'หมายเหตุ', type: 'text', required: false, money: false, aliases: ['หมายเหตุ', 'โน้ต', 'note', 'notes'] },
  ],
  payments: [
    { key: 'title', label: 'ชื่อรายการ', type: 'text', required: true, money: true, aliases: ['ชื่อรายการ', 'รายการ', 'ค่าใช้จ่าย', 'item', 'expense', 'description'] },
    { key: 'vendor', label: 'เวนเดอร์', type: 'vendor', required: false, money: true, aliases: ['เวนเดอร์', 'ร้าน', 'ผู้ให้บริการ', 'จ่ายให้', 'vendor', 'supplier', 'payee'] },
    { key: 'category', label: 'หมวด', type: 'category', required: false, money: true, aliases: ['หมวด', 'หมวดหมู่', 'ประเภท', 'category'] },
    { key: 'amount', label: 'ยอดเงิน', type: 'money', required: true, money: true, aliases: ['ยอดเงิน', 'ยอด', 'จำนวนเงิน', 'ราคา', 'amount', 'cost'] },
    { key: 'due_date', label: 'วันครบกำหนด', type: 'date', required: false, money: true, aliases: ['วันครบกำหนด', 'ครบกำหนด', 'กำหนดจ่าย', 'due', 'due date'] },
    { key: 'paid', label: 'จ่ายแล้ว', type: 'bool', required: false, money: true, aliases: ['จ่ายแล้ว', 'สถานะการจ่าย', 'สถานะ', 'paid'] },
    { key: 'paid_date', label: 'วันที่จ่าย', type: 'date', required: false, money: true, aliases: ['วันที่จ่าย', 'จ่ายวันที่', 'paid date', 'payment date'] },
    { key: 'paid_method', label: 'วิธีจ่าย', type: 'enum', required: false, money: true, aliases: ['วิธีจ่าย', 'ช่องทางจ่าย', 'method'] },
    { key: 'note', label: 'หมายเหตุ', type: 'text', required: false, money: true, aliases: ['หมายเหตุ', 'โน้ต', 'note', 'notes'] },
  ],
  timeline: [
    { key: 'time_at', label: 'เวลา', type: 'time', required: false, money: false, aliases: ['เวลา', 'เริ่ม', 'เวลาเริ่ม', 'time', 'start'] },
    { key: 'time_end', label: 'ถึงเวลา', type: 'time', required: false, money: false, aliases: ['ถึงเวลา', 'ถึง', 'สิ้นสุด', 'เวลาสิ้นสุด', 'end'] },
    { key: 'activity', label: 'กิจกรรม', type: 'text', required: true, money: false, aliases: ['กิจกรรม', 'รายการ', 'activity', 'event'] },
    { key: 'person', label: 'ผู้ดูแล/ติดต่อ', type: 'text', required: false, money: false, aliases: ['ผู้ดูแล', 'ผู้รับผิดชอบ', 'ติดต่อ', 'person', 'contact'] },
    { key: 'phone', label: 'เบอร์โทร', type: 'text', required: false, money: false, aliases: ['เบอร์โทร', 'โทร', 'เบอร์', 'phone', 'tel'] },
    { key: 'note', label: 'หมายเหตุ', type: 'text', required: false, money: false, aliases: ['หมายเหตุ', 'โน้ต', 'note', 'notes'] },
  ],
  kit: [
    { key: 'grp', label: 'กลุ่ม', type: 'enum', required: false, money: false, aliases: ['กลุ่ม', 'หมวด', 'group'] },
    { key: 'name', label: 'ของที่ต้องเตรียม', type: 'text', required: true, money: false, aliases: ['ของที่ต้องเตรียม', 'ของ', 'สิ่งของ', 'รายการ', 'item', 'name'] },
    { key: 'qty', label: 'จำนวน', type: 'int', required: false, money: false, aliases: ['จำนวน', 'qty', 'quantity'] },
    { key: 'prepared', label: 'เตรียมแล้ว', type: 'bool', required: false, money: false, aliases: ['เตรียมแล้ว', 'เสร็จ', 'prepared', 'packed', 'done'] },
    { key: 'note', label: 'หมายเหตุ', type: 'text', required: false, money: false, aliases: ['หมายเหตุ', 'โน้ต', 'note', 'notes'] },
  ],
}

// =====================================================================================
// 9) ตัวช่วย (pure — ไม่แตะ window/document)
// =====================================================================================

const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/

function splitKey(k: unknown): { y: number; m: number; d: number } | null {
  if (typeof k !== 'string') return null
  const m = DAY_KEY_RE.exec(k)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null
  return { y, m: mo, d }
}
function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}
function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}
function keyFromUTC(dt: Date): string {
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`
}

/** 'YYYY-MM-DD' ที่เป็นวันจริง */
export function planIsDayKey(v: unknown): v is string {
  return splitKey(v) !== null
}

/** วันนี้ตามเวลาไทย (UTC+7 ไม่มี DST) — ใส่ now เพื่อทดสอบได้ */
export function planTodayKey(now: Date = new Date()): string {
  return keyFromUTC(new Date(now.getTime() + 7 * 3600 * 1000))
}

/** เลื่อนวัน n วัน ; key เสีย → '' */
export function planAddDays(key: string, n: number): string {
  const p = splitKey(key)
  if (!p) return ''
  const step = Number.isFinite(n) ? Math.trunc(n) : 0
  return keyFromUTC(new Date(Date.UTC(p.y, p.m - 1, p.d + step)))
}

/**
 * เลื่อนเดือนแบบ Postgres (date ± interval 'N months'): วันที่เกินสิ้นเดือนปลายทาง → วันสุดท้ายของเดือนนั้น
 * เช่น planAddMonths('2027-03-31', -1) = '2027-02-28' ; key เสีย → ''
 */
export function planAddMonths(key: string, n: number): string {
  const p = splitKey(key)
  if (!p) return ''
  const step = Number.isFinite(n) ? Math.trunc(n) : 0
  const idx = p.y * 12 + (p.m - 1) + step
  const y = Math.floor(idx / 12)
  const m = idx - y * 12 + 1
  const d = Math.min(p.d, daysInMonth(y, m))
  return `${String(y).padStart(4, '0')}-${pad2(m)}-${pad2(d)}`
}

/** จำนวนวันจาก from ถึง to (วันเดียวกัน = 0) ; key เสีย → NaN */
export function planDaysBetween(fromKey: string, toKey: string): number {
  const a = splitKey(fromKey)
  const b = splitKey(toKey)
  if (!a || !b) return NaN
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000)
}

export function planPeriodDef(period: PlanPeriod): PlanPeriodDef {
  return PLAN_PERIODS.find(p => p.key === period) ?? PLAN_PERIODS[PLAN_PERIODS.length - 1]
}

/** วันครบกำหนดอัตโนมัติของช่วงเวลา = วันงาน − months เดือน − days วัน (ตรงกับ SQL wplan_period_due) ; วันงานเสีย → '' */
export function planPeriodDue(eventDate: string, period: PlanPeriod): string {
  const def = planPeriodDef(period)
  const m = planAddMonths(eventDate, -def.months)
  return m ? planAddDays(m, -def.days) : ''
}

/** วันครบกำหนดที่ใช้จริงของงาน (override ก่อน) */
export function planTaskDue(eventDate: string, task: Pick<PlanTask, 'period' | 'due_date'>): string {
  return task.due_date && planIsDayKey(task.due_date) ? task.due_date : planPeriodDue(eventDate, task.period)
}

/**
 * ช่วงเวลาที่เหมาะกับวันครบกำหนด (ใช้ตอนนำเข้าแถวที่มีแต่วันที่) = ช่วงแรกที่วันครบกำหนดอัตโนมัติ ≥ due
 * ไม่มีช่วงไหน (หลังช่วง "หลังงาน") → 'after' ; key เสีย → 'm1'
 */
export function planPeriodForDue(eventDate: string, due: string): PlanPeriod {
  if (!planIsDayKey(eventDate) || !planIsDayKey(due)) return 'm1'
  for (const p of PLAN_PERIODS) {
    const auto = planPeriodDue(eventDate, p.key)
    if (auto && auto >= due) return p.key
  }
  return 'after'
}

export interface PlanCountdown {
  kind: 'before' | 'today' | 'after' | 'unknown'
  /** จำนวนวัน (บวกเสมอ) ; unknown = 0 */
  days: number
  text: string
}
/** "อีก N วัน" / "วันงาน" / "ผ่านมาแล้ว N วัน" */
export function planCountdown(eventDate: string, today: string): PlanCountdown {
  const n = planDaysBetween(today, eventDate)
  if (!Number.isFinite(n)) return { kind: 'unknown', days: 0, text: '—' }
  if (n > 0) return { kind: 'before', days: n, text: `อีก ${n.toLocaleString('en-US')} วัน` }
  if (n === 0) return { kind: 'today', days: 0, text: 'วันงาน' }
  return { kind: 'after', days: -n, text: `ผ่านมาแล้ว ${(-n).toLocaleString('en-US')} วัน` }
}

/** ข้อความวันครบกำหนดของรายการจ่าย/งาน เทียบวันนี้: "เลยกำหนด N วัน" / "ครบกำหนดวันนี้" / "อีก N วัน" */
export function planDueText(due: string | null, today: string): string {
  if (!due) return 'ไม่ระบุวันครบกำหนด'
  const n = planDaysBetween(today, due)
  if (!Number.isFinite(n)) return '—'
  if (n < 0) return `เลยกำหนด ${(-n).toLocaleString('en-US')} วัน`
  if (n === 0) return 'ครบกำหนดวันนี้'
  return `อีก ${n.toLocaleString('en-US')} วัน`
}

/** เวลา 'H:MM' / 'HH:MM' / 'HH:MM:SS' / 'HH.MM' → 'HH:MM' ; ไม่ใช่เวลา → null */
export function planTimeKey(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const m = /^\s*(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(น\.?)?\s*$/.exec(v)
  if (!m) return null
  const h = Number(m[1])
  const mi = Number(m[2])
  if (h > 23 || mi > 59) return null
  return `${pad2(h)}:${pad2(mi)}`
}

/** ตัวเลขเงินจาก JSON (number/สตริงตัวเลข) → number ; อย่างอื่น → null */
export function planMoneyValue(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

function hasAtMostTwoDecimals(abs: number): boolean {
  const cents = Math.round(abs * 100)
  return Math.abs(abs * 100 - cents) < 1e-6
}

/**
 * แสดงเงิน: '฿12,345' (ไม่มีสตางค์) / '฿12,345.50' (มีสตางค์ — 2 ตำแหน่งเสมอ) / '-฿1,000' ; null → empty
 * ค่าที่มีทศนิยมเกิน 2 ตำแหน่ง (ไม่ควรเกิด) แสดงตามจริงสูงสุด 6 ตำแหน่ง — ไม่ปัดเงียบๆ
 */
export function planMoney(v: number | null | undefined, empty = '—'): string {
  if (v === null || v === undefined || typeof v !== 'number' || !Number.isFinite(v)) return empty
  const abs = Math.abs(v)
  let text: string
  if (hasAtMostTwoDecimals(abs)) {
    const cents = Math.round(abs * 100)
    const whole = cents % 100 === 0
    text = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(cents / 100)
  } else {
    text = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(abs)
  }
  const isZero = abs === 0
  return v < 0 && !isZero ? `-฿${text}` : `฿${text}`
}

/** เงินสำหรับ CSV: '12345.50' (ไม่มีคอมมา ไม่มี ฿) ; null → '' ; ทศนิยมเกิน 2 ตำแหน่ง → ตามจริง */
export function planMoneyCsv(v: number | null | undefined): string {
  if (v === null || v === undefined || typeof v !== 'number' || !Number.isFinite(v)) return ''
  if (hasAtMostTwoDecimals(Math.abs(v))) {
    const cents = Math.round(Math.abs(v) * 100)
    const s = `${Math.floor(cents / 100)}.${pad2(cents % 100)}`
    return v < 0 && cents !== 0 ? `-${s}` : s
  }
  return String(v)
}

/** % ความคืบหน้า = floor(done × 100 ÷ countable) ; countable ≤ 0 → null (ตรงกับ SQL) */
export function planPercent(done: number, countable: number): number | null {
  if (!Number.isFinite(done) || !Number.isFinite(countable) || countable <= 0) return null
  return Math.floor((Math.max(0, done) * 100) / countable)
}

/**
 * งบของหมวด (ไว้แสดงตัวอย่างในหน้าต่างตั้งงบก่อนบันทึก — ตัวเลขจริงใช้ summary จากเซิร์ฟเวอร์เสมอ)
 * percent → round(งบรวม × % ÷ 100, 2) ปัดครึ่งออกจากศูนย์แบบ Postgres round(numeric) ; amount → amount ; none / ไม่มีงบรวม → null
 */
export function planCategoryBudget(
  mode: PlanBudgetMode | null,
  percent: number | null,
  amount: number | null,
  budgetTotal: number | null,
): number | null {
  if (mode === 'amount') return amount === null || !Number.isFinite(amount) ? null : amount
  if (mode !== 'percent' || percent === null || budgetTotal === null) return null
  if (!Number.isFinite(percent) || !Number.isFinite(budgetTotal)) return null
  const totalCents = Math.round(budgetTotal * 100)
  const bp = Math.round(percent * 100) // basis points (12.5% = 1250)
  const sign = totalCents * bp < 0 ? -1 : 1
  const prod = Math.abs(totalCents * bp) // ≤ 1e10 × 1e4 — แม่นยำใน double
  const cents = Math.floor((prod + 5000) / 10000)
  return (sign * cents) / 100
}

// ช่องว่างแบบพิเศษ (เว้นวรรคไม่ตัดบรรทัด ช่องว่างกว้างศูนย์ ฯลฯ) — สร้างจากรหัสอักขระ (ไม่ใส่อักขระพวกนี้ในซอร์สตรงๆ)
const PLAN_WIDE_SPACE_RE = new RegExp(
  '[' +
    String.fromCharCode(0x00a0, 0x1680, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff) +
    String.fromCharCode(0x2000) + '-' + String.fromCharCode(0x200b) +
    ']',
  'g',
)

/** ตัวพิมพ์เล็ก + ช่องว่างทุกแบบเป็นช่องเดียว + ตัดหัวท้าย (ใช้เทียบชื่อซ้ำ — ตรงกับ SQL wplan_norm) */
export function planNorm(s: unknown): string {
  if (typeof s !== 'string') return ''
  return s
    .replace(PLAN_WIDE_SPACE_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/** ลิงก์เว็บที่เปิดได้ปลอดภัย (http/https เท่านั้น) ; อย่างอื่น → null */
export function planSafeUrl(v: string | null | undefined): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim()
  return /^https?:\/\/[^\s]+$/i.test(s) ? s : null
}

/** หมวดที่เลือกได้ในรายการใหม่ (ไม่ซ่อน) + หมวดปัจจุบันของแถว (แม้ซ่อนอยู่) ตามลำดับ sort */
export function planCategoryOptions(categories: readonly PlanCategory[], currentId?: string | null): PlanCategory[] {
  return categories
    .filter(c => !c.hidden || c.id === currentId)
    .slice()
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'th'))
}

/** ชื่อหมวด (null = "ไม่ระบุหมวด" ; หาไม่เจอ = "หมวดที่ถูกลบ") */
export function planCategoryName(categories: readonly PlanCategory[], id: string | null | undefined): string {
  if (!id) return 'ไม่ระบุหมวด'
  const c = categories.find(x => x.id === id)
  return c ? c.name : 'หมวดที่ถูกลบ'
}

// =====================================================================================
// 10) ตัวอ่าน JSON (ไม่ throw)
// =====================================================================================

type Obj = Record<string, unknown>
function isObj(v: unknown): v is Obj {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
function str(v: unknown, def = ''): string {
  return typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : def
}
function strOrNull(v: unknown): string | null {
  if (typeof v === 'string') return v === '' ? null : v
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return null
}
function num(v: unknown, def = 0): number {
  const n = planMoneyValue(v)
  return n === null ? def : n
}
function numOrNull(v: unknown): number | null {
  return planMoneyValue(v)
}
function int(v: unknown, def = 0): number {
  const n = planMoneyValue(v)
  return n === null ? def : Math.trunc(n)
}
function intOrNull(v: unknown): number | null {
  const n = planMoneyValue(v)
  return n === null ? null : Math.trunc(n)
}
function bool(v: unknown): boolean {
  return v === true
}
function oneOf<T extends string>(v: unknown, allowed: readonly T[], def: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : def
}
function oneOfOrNull<T extends string>(v: unknown, allowed: readonly T[]): T | null {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : null
}
function dayOrNull(v: unknown): string | null {
  return planIsDayKey(v) ? v : null
}
function arr<T>(v: unknown, parse: (x: unknown) => T | null): T[] {
  if (!Array.isArray(v)) return []
  const out: T[] = []
  for (const x of v) {
    const r = parse(x)
    if (r !== null) out.push(r)
  }
  return out
}
function strArr(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
}

const VIEWS: readonly PlanView[] = ['manager', 'all', 'own']
const LOG_ENTITIES: readonly PlanLogEntity[] = ['book', 'category', 'task', 'vendor', 'payment', 'timeline', 'kit', 'import']
const LOG_ACTIONS: readonly PlanLogAction[] = [
  'create', 'update', 'delete', 'cancel', 'restore', 'file', 'reorder', 'import', 'budget', 'settings',
]
const PAY_STATES: readonly PlanPayState[] = ['cancelled', 'paid', 'overdue', 'due', 'nodue']
const DELETE_KINDS: readonly PlanDeleteKind[] = ['category', 'task', 'vendor', 'timeline', 'kit']
const REORDER_KINDS: readonly PlanReorderKind[] = ['category', 'task', 'kit']
const IMPORT_KINDS: readonly PlanImportKind[] = ['categories', 'tasks', 'vendors', 'payments', 'timeline', 'kit']
const IMPORT_ROW_STATUSES: readonly PlanImportRowStatus[] = ['ok', 'duplicate', 'error']

export function parsePlanAccess(v: unknown): PlanAccess {
  const o = isObj(v) ? v : {}
  const view = oneOf(o.view, VIEWS, 'own')
  const lock = oneOfOrNull(o.lock_reason, ['archived', 'purged'] as const)
  return {
    view,
    can_money: bool(o.can_money) && view !== 'own',
    can_edit: bool(o.can_edit),
    is_manager: bool(o.is_manager),
    locked: bool(o.locked) || lock !== null,
    lock_reason: lock,
  }
}

export function parsePlanBook(v: unknown): PlanBook {
  const o = isObj(v) ? v : {}
  return {
    quota_groom: intOrNull(o.quota_groom),
    quota_bride: intOrNull(o.quota_bride),
    quota_both: intOrNull(o.quota_both),
    settings_at: strOrNull(o.settings_at),
    settings_by_name: strOrNull(o.settings_by_name),
    budget_total: numOrNull(o.budget_total),
    budget_at: strOrNull(o.budget_at),
    budget_by_name: strOrNull(o.budget_by_name),
  }
}

export function parsePlanCategory(v: unknown): PlanCategory | null {
  if (!isObj(v) || typeof v.id !== 'string' || !v.id) return null
  return {
    id: v.id,
    name: str(v.name),
    sort: int(v.sort),
    hidden: bool(v.hidden),
    seed_key: strOrNull(v.seed_key),
    budget_mode: oneOfOrNull(v.budget_mode, PLAN_BUDGET_MODES),
    budget_percent: numOrNull(v.budget_percent),
    budget_amount: numOrNull(v.budget_amount),
    updated_at: str(v.updated_at),
  }
}

export function parsePlanTask(v: unknown): PlanTask | null {
  if (!isObj(v) || typeof v.id !== 'string' || !v.id) return null
  return {
    id: v.id,
    period: oneOf(v.period, PLAN_PERIOD_KEYS, 'm1'),
    title: str(v.title),
    category_id: strOrNull(v.category_id),
    owner: oneOf(v.owner, PLAN_OWNERS, 'both'),
    owner_other: strOrNull(v.owner_other),
    due_date: dayOrNull(v.due_date),
    due: dayOrNull(v.due) ?? '',
    overdue: bool(v.overdue),
    status: oneOf(v.status, PLAN_TASK_STATUSES, 'todo'),
    note: strOrNull(v.note),
    sort: int(v.sort),
    seed_key: strOrNull(v.seed_key),
    done_at: strOrNull(v.done_at),
    updated_at: str(v.updated_at),
    updated_by_name: strOrNull(v.updated_by_name),
  }
}

export function parsePlanVendor(v: unknown): PlanVendor | null {
  if (!isObj(v) || typeof v.id !== 'string' || !v.id) return null
  return {
    id: v.id,
    name: str(v.name),
    contact_name: strOrNull(v.contact_name),
    category_id: strOrNull(v.category_id),
    status: oneOf(v.status, PLAN_VENDOR_STATUSES, 'contacted'),
    address: strOrNull(v.address),
    phone: strOrNull(v.phone),
    website: strOrNull(v.website),
    line_id: strOrNull(v.line_id),
    capacity: intOrNull(v.capacity),
    price: numOrNull(v.price),
    note: strOrNull(v.note),
    sort: int(v.sort),
    payments_count: intOrNull(v.payments_count),
    updated_at: str(v.updated_at),
    updated_by_name: strOrNull(v.updated_by_name),
  }
}

export function parsePlanPayment(v: unknown): PlanPayment | null {
  if (!isObj(v) || typeof v.id !== 'string' || !v.id) return null
  const cancelled = bool(v.cancelled)
  const paid = bool(v.paid)
  return {
    id: v.id,
    title: str(v.title),
    vendor_id: strOrNull(v.vendor_id),
    vendor_name: strOrNull(v.vendor_name),
    category_id: strOrNull(v.category_id),
    amount: num(v.amount),
    due_date: dayOrNull(v.due_date),
    paid,
    paid_date: dayOrNull(v.paid_date),
    paid_method: oneOfOrNull(v.paid_method, PLAN_PAY_METHODS),
    note: strOrNull(v.note),
    slip_path: strOrNull(v.slip_path),
    receipt_path: strOrNull(v.receipt_path),
    state: oneOf(v.state, PAY_STATES, cancelled ? 'cancelled' : paid ? 'paid' : 'nodue'),
    days: intOrNull(v.days),
    cancelled,
    cancelled_at: strOrNull(v.cancelled_at),
    cancelled_by_name: strOrNull(v.cancelled_by_name),
    cancel_reason: strOrNull(v.cancel_reason),
    created_at: str(v.created_at),
    created_by_name: strOrNull(v.created_by_name),
    updated_at: str(v.updated_at),
    updated_by_name: strOrNull(v.updated_by_name),
  }
}

export function parsePlanTimelineRow(v: unknown): PlanTimelineRow | null {
  if (!isObj(v) || typeof v.id !== 'string' || !v.id) return null
  return {
    id: v.id,
    time_at: planTimeKey(v.time_at),
    time_end: planTimeKey(v.time_end),
    activity: str(v.activity),
    person: strOrNull(v.person),
    phone: strOrNull(v.phone),
    note: strOrNull(v.note),
    seed_key: strOrNull(v.seed_key),
    updated_at: str(v.updated_at),
  }
}

export function parsePlanKitItem(v: unknown): PlanKitItem | null {
  if (!isObj(v) || typeof v.id !== 'string' || !v.id) return null
  return {
    id: v.id,
    grp: oneOf(v.grp, PLAN_KIT_GROUPS, 'other'),
    name: str(v.name),
    qty: intOrNull(v.qty),
    prepared: bool(v.prepared),
    note: strOrNull(v.note),
    sort: int(v.sort),
    seed_key: strOrNull(v.seed_key),
    updated_at: str(v.updated_at),
  }
}

function parsePeriodProgress(v: unknown): PlanPeriodProgress | null {
  if (!isObj(v)) return null
  const period = oneOfOrNull(v.period, PLAN_PERIOD_KEYS)
  if (!period) return null
  return {
    period,
    total: int(v.total),
    done: int(v.done),
    skip: int(v.skip),
    countable: int(v.countable),
    overdue: int(v.overdue),
    percent: intOrNull(v.percent),
  }
}
function parseMoneyRow(o: Obj): PlanMoneyRow {
  return {
    budget: numOrNull(o.budget),
    actual: num(o.actual),
    diff: numOrNull(o.diff),
    paid: num(o.paid),
    unpaid: num(o.unpaid),
    overdue: num(o.overdue),
  }
}
function parseMoneyCategoryRow(v: unknown): PlanMoneyCategoryRow | null {
  if (!isObj(v)) return null
  return { ...parseMoneyRow(v), category_id: strOrNull(v.category_id), count: int(v.count) }
}
function parseAlert(v: unknown): PlanPaymentAlert | null {
  if (!isObj(v) || typeof v.payment_id !== 'string') return null
  return {
    payment_id: v.payment_id,
    title: str(v.title),
    vendor_name: strOrNull(v.vendor_name),
    category_id: strOrNull(v.category_id),
    amount: num(v.amount),
    due_date: dayOrNull(v.due_date),
    state: oneOf(v.state, ['overdue', 'due', 'nodue'] as const, 'nodue'),
    days: intOrNull(v.days),
  }
}
function parseVendorCategoryRow(v: unknown): PlanVendorCategoryRow | null {
  if (!isObj(v)) return null
  return { category_id: strOrNull(v.category_id), listed: int(v.listed), booked: int(v.booked), open_tasks: int(v.open_tasks) }
}

export function parsePlanSummary(v: unknown): PlanSummary | null {
  if (!isObj(v)) return null
  const t = isObj(v.tasks) ? v.tasks : {}
  const vs = isObj(v.vendors) ? v.vendors : {}
  const bs = isObj(vs.by_status) ? vs.by_status : {}
  const byStatus = {} as Record<PlanVendorStatus, number>
  for (const s of PLAN_VENDOR_STATUSES) byStatus[s] = int(bs[s])
  let money: PlanMoneySummary | null = null
  if (isObj(v.money)) {
    const m = v.money
    const env = isObj(m.envelope) ? m.envelope : {}
    money = {
      budget_total: numOrNull(m.budget_total),
      budgeted: num(m.budgeted),
      unallocated: numOrNull(m.unallocated),
      percent_total: num(m.percent_total),
      total: parseMoneyRow(isObj(m.total) ? m.total : {}),
      remaining: numOrNull(m.remaining),
      unpaid_count: int(m.unpaid_count),
      overdue_count: int(m.overdue_count),
      cancelled_count: int(m.cancelled_count),
      by_category: arr(m.by_category, parseMoneyCategoryRow),
      alerts: arr(m.alerts, parseAlert),
      alerts_total: int(m.alerts_total),
      envelope: { count: int(env.count), sum: num(env.sum), net: num(env.net) },
    }
  }
  return {
    today: dayOrNull(v.today) ?? '',
    tasks: {
      total: int(t.total),
      todo: int(t.todo),
      doing: int(t.doing),
      done: int(t.done),
      skip: int(t.skip),
      countable: int(t.countable),
      overdue: int(t.overdue),
      percent: intOrNull(t.percent),
      by_period: arr(t.by_period, parsePeriodProgress),
    },
    vendors: { total: int(vs.total), by_status: byStatus, by_category: arr(vs.by_category, parseVendorCategoryRow) },
    money,
  }
}

export function parsePlanBundle(v: unknown): PlanBundle | null {
  if (!isObj(v) || typeof v.event_id !== 'string' || !v.event_id) return null
  const summary = parsePlanSummary(v.summary)
  if (!summary) return null
  const access = parsePlanAccess(v.access)
  return {
    event_id: v.event_id,
    access,
    book: parsePlanBook(v.book),
    categories: arr(v.categories, parsePlanCategory),
    tasks: arr(v.tasks, parsePlanTask),
    vendors: arr(v.vendors, parsePlanVendor),
    payments: access.can_money ? arr(v.payments, parsePlanPayment) : [],
    timeline: arr(v.timeline, parsePlanTimelineRow),
    kit: arr(v.kit, parsePlanKitItem),
    summary,
    today: dayOrNull(v.today) ?? summary.today,
    server_now: str(v.server_now),
  }
}

export function parsePlanLogRow(v: unknown): PlanLogRow | null {
  if (!isObj(v)) return null
  const id = intOrNull(v.id)
  if (id === null) return null
  return {
    id,
    at: str(v.at),
    entity: oneOf(v.entity, LOG_ENTITIES, 'import'),
    entity_id: strOrNull(v.entity_id),
    action: oneOf(v.action, LOG_ACTIONS, 'update'),
    money: bool(v.money),
    detail: isObj(v.detail) ? v.detail : {},
    actor_name: strOrNull(v.actor_name),
  }
}
export function parsePlanHistory(v: unknown): PlanHistory | null {
  if (!isObj(v)) return null
  return { rows: arr(v.rows, parsePlanLogRow), more: bool(v.more) }
}

function writeResult<T>(v: unknown, parseRow: (x: unknown) => T | null): PlanWriteResult<T> | null {
  if (!isObj(v)) return null
  const row = parseRow(v.row)
  const summary = parsePlanSummary(v.summary)
  if (row === null || !summary) return null
  return { row, already_saved: bool(v.already_saved), summary }
}
function bookResult(v: unknown): PlanBookResult | null {
  if (!isObj(v)) return null
  const summary = parsePlanSummary(v.summary)
  if (!summary || !isObj(v.book)) return null
  return { book: parsePlanBook(v.book), summary }
}
function categoriesResult(v: unknown): PlanCategoriesResult | null {
  if (!isObj(v)) return null
  const summary = parsePlanSummary(v.summary)
  if (!summary || !Array.isArray(v.categories)) return null
  return { categories: arr(v.categories, parsePlanCategory), summary }
}
function deleteResult(v: unknown): PlanDeleteResult | null {
  if (!isObj(v) || typeof v.id !== 'string') return null
  const kind = oneOfOrNull(v.kind, DELETE_KINDS)
  if (!kind) return null
  return { kind, id: v.id, already: bool(v.already), summary: parsePlanSummary(v.summary) }
}
function reorderResult(v: unknown): PlanReorderResult | null {
  if (!isObj(v)) return null
  const kind = oneOfOrNull(v.kind, REORDER_KINDS)
  if (!kind) return null
  const rows = arr(v.rows, (x): { id: string; sort: number; updated_at: string } | null =>
    isObj(x) && typeof x.id === 'string' ? { id: x.id, sort: int(x.sort), updated_at: str(x.updated_at) } : null,
  )
  return { kind, rows }
}
function importRowResult(v: unknown): PlanImportRowResult | null {
  if (!isObj(v)) return null
  return {
    row: int(v.row),
    status: oneOf(v.status, IMPORT_ROW_STATUSES, 'error'),
    message: strOrNull(v.message),
    existing_id: strOrNull(v.existing_id),
  }
}
export function parsePlanImportResult(v: unknown): PlanImportResult | null {
  if (!isObj(v)) return null
  const kind = oneOfOrNull(v.kind, IMPORT_KINDS)
  if (!kind) return null
  const c = isObj(v.counts) ? v.counts : {}
  return {
    dry_run: bool(v.dry_run),
    kind,
    rows: arr(v.rows, importRowResult),
    counts: { ok: int(c.ok), duplicate: int(c.duplicate), error: int(c.error) },
    new_categories: strArr(v.new_categories),
    new_vendors: strArr(v.new_vendors),
    created: int(v.created),
    already_imported: bool(v.already_imported),
    summary: parsePlanSummary(v.summary),
  }
}

/** ตัวอ่านผลของแต่ละ RPC (runner ใช้ — คืน null = ข้อมูลเสีย → PLAN_BAD_REPLY_MSG) */
export const PLAN_PARSERS: { readonly [K in PlanRpcName]: (raw: unknown) => PlanRpcReturn[K] | null } = {
  wplan_get: parsePlanBundle,
  wplan_history: parsePlanHistory,
  wplan_save_settings: bookResult,
  wplan_save_budget: bookResult,
  wplan_save_category: v => writeResult(v, parsePlanCategory),
  wplan_save_category_budgets: categoriesResult,
  wplan_save_task: v => writeResult(v, parsePlanTask),
  wplan_save_vendor: v => writeResult(v, parsePlanVendor),
  wplan_save_payment: v => writeResult(v, parsePlanPayment),
  wplan_set_payment_cancelled: v => writeResult(v, parsePlanPayment),
  wplan_set_payment_file: v => writeResult(v, parsePlanPayment),
  wplan_save_timeline: v => writeResult(v, parsePlanTimelineRow),
  wplan_save_kit_item: v => writeResult(v, parsePlanKitItem),
  wplan_delete: deleteResult,
  wplan_reorder: reorderResult,
  wplan_import: parsePlanImportResult,
}
