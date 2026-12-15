// ===== เช็คลิสต์: ตัวกรอง / จัดกลุ่มตามช่วงเวลา / ร่างฟอร์ม → ข้อมูลที่ส่ง RPC (ตัวช่วยล้วน ไม่มี React) =====
// ความคืบหน้า (เสร็จ / นับได้ / %) อ่านจาก summary ของเซิร์ฟเวอร์เท่านั้น — ที่นี่แค่กรอง/เรียงรายการที่จะแสดง
import {
  PLAN_OWNER_LABEL, PLAN_PERIODS, PLAN_PERIOD_KEYS, PLAN_TEXT_MAX, planDefaultTaskRows, planIsDayKey, planPeriodDue,
  type PlanImportInput, type PlanOwner, type PlanPeriod, type PlanPeriodProgress, type PlanSummary, type PlanTask,
  type PlanTaskInput, type PlanTaskStatus,
} from '../contract'
import { planCleanText, planStableSort, planTextLen } from './listUtil'

export type ChecklistStatusFilter = 'all' | 'open' | 'overdue' | 'done'
export const CHECKLIST_STATUS_FILTERS: readonly ChecklistStatusFilter[] = ['all', 'open', 'overdue', 'done']
export const CHECKLIST_STATUS_FILTER_LABEL: Readonly<Record<ChecklistStatusFilter, string>> = {
  all: 'ทั้งหมด',
  open: 'ยังไม่เสร็จ',
  overdue: 'เลยกำหนด',
  done: 'เสร็จแล้ว',
}

/** ผู้รับผิดชอบ: 'all' หรือคีย์ของ PlanOwner */
export type ChecklistOwnerFilter = 'all' | PlanOwner
/** หมวด: 'all' / 'none' (ไม่ระบุหมวด) / id ของหมวด */
export type ChecklistCategoryFilter = string

export interface ChecklistQuery {
  status: ChecklistStatusFilter
  owner: ChecklistOwnerFilter
  category: ChecklistCategoryFilter
}
export const CHECKLIST_QUERY_ALL: ChecklistQuery = { status: 'all', owner: 'all', category: 'all' }

export function checklistQueryActive(q: ChecklistQuery): boolean {
  return q.status !== 'all' || q.owner !== 'all' || q.category !== 'all'
}

export function taskIsOpen(t: Pick<PlanTask, 'status'>): boolean {
  return t.status === 'todo' || t.status === 'doing'
}

export function taskMatches(t: PlanTask, q: ChecklistQuery): boolean {
  if (q.status === 'open' && !taskIsOpen(t)) return false
  if (q.status === 'overdue' && !(t.overdue && taskIsOpen(t))) return false
  if (q.status === 'done' && t.status !== 'done') return false
  if (q.owner !== 'all' && t.owner !== q.owner) return false
  if (q.category === 'none' && t.category_id !== null) return false
  if (q.category !== 'all' && q.category !== 'none' && t.category_id !== q.category) return false
  return true
}

function periodIndex(p: PlanPeriod): number {
  const i = PLAN_PERIOD_KEYS.indexOf(p)
  return i < 0 ? PLAN_PERIOD_KEYS.length : i
}

/** ลำดับเดียวกับเซิร์ฟเวอร์: ช่วงเวลา → sort → ลำดับเดิมในรายการ (แทน created_at) */
export function sortTasks(tasks: readonly PlanTask[]): PlanTask[] {
  return planStableSort(tasks, (a, b) => periodIndex(a.period) - periodIndex(b.period) || a.sort - b.sort)
}

export interface ChecklistGroup {
  period: PlanPeriod
  label: string
  /** งานที่ผ่านตัวกรอง เรียงแล้ว */
  tasks: PlanTask[]
  /** จำนวนงานทั้งหมดของช่วงนี้ (ไม่สนตัวกรอง) */
  all: number
}

/** จัดกลุ่มตามช่วงเวลา (ลำดับ PLAN_PERIODS) — แสดงเฉพาะช่วงที่มีงานผ่านตัวกรอง */
export function groupTasks(tasks: readonly PlanTask[], q: ChecklistQuery): ChecklistGroup[] {
  const sorted = sortTasks(tasks)
  const out: ChecklistGroup[] = []
  PLAN_PERIODS.forEach(def => {
    const mine = sorted.filter(t => t.period === def.key)
    const shown = mine.filter(t => taskMatches(t, q))
    if (shown.length > 0) out.push({ period: def.key, label: def.label, tasks: shown, all: mine.length })
  })
  return out
}

/** id ของทุกงานในช่วงเวลานั้นตามลำดับ (ชุดที่ wplan_reorder ต้องการ — ต้องครบทั้งช่วง) */
export function periodTaskIds(tasks: readonly PlanTask[], period: PlanPeriod): string[] {
  return sortTasks(tasks.filter(t => t.period === period)).map(t => t.id)
}

/** ติ๊กช่องสี่เหลี่ยม: ยังไม่เริ่ม/กำลังทำ/ไม่จำเป็น → เสร็จแล้ว ; เสร็จแล้ว → ยังไม่เริ่ม */
export function toggledStatus(s: PlanTaskStatus): PlanTaskStatus {
  return s === 'done' ? 'todo' : 'done'
}

/** ป้ายผู้รับผิดชอบ (อื่นๆ = ชื่อที่พิมพ์ไว้) */
export function taskOwnerText(t: Pick<PlanTask, 'owner' | 'owner_other'>): string {
  if (t.owner === 'other') return t.owner_other?.trim() || PLAN_OWNER_LABEL.other
  return PLAN_OWNER_LABEL[t.owner]
}

const EMPTY_PROGRESS = (period: PlanPeriod): PlanPeriodProgress => ({
  period, total: 0, done: 0, skip: 0, countable: 0, overdue: 0, percent: null,
})

/** ความคืบหน้าของช่วงเวลา (จาก summary ของเซิร์ฟเวอร์) */
export function periodProgress(summary: PlanSummary | null | undefined, period: PlanPeriod): PlanPeriodProgress {
  return summary?.tasks.by_period.find(p => p.period === period) ?? EMPTY_PROGRESS(period)
}

/** "ครบกำหนด 11/12/2569" ของหัวกลุ่ม — วันงานเสีย → '' */
export function periodDueKey(eventDate: string, period: PlanPeriod): string {
  return planPeriodDue(eventDate, period)
}

// ---------- ฟอร์มเพิ่ม/แก้ไข ----------

export interface TaskDraft {
  title: string
  period: PlanPeriod
  category_id: string | null
  owner: PlanOwner
  owner_other: string
  /** true = ใช้วันครบกำหนดอัตโนมัติของช่วงเวลา */
  auto_due: boolean
  due_date: string
  status: PlanTaskStatus
  note: string
}

export function taskDraft(task: PlanTask | null, period: PlanPeriod = 'm1', categoryId: string | null = null): TaskDraft {
  if (!task) {
    return {
      title: '', period, category_id: categoryId, owner: 'both', owner_other: '',
      auto_due: true, due_date: '', status: 'todo', note: '',
    }
  }
  return {
    title: task.title,
    period: task.period,
    category_id: task.category_id,
    owner: task.owner,
    owner_other: task.owner_other ?? '',
    auto_due: task.due_date === null,
    due_date: task.due_date ?? task.due ?? '',
    status: task.status,
    note: task.note ?? '',
  }
}

/** ตรวจฟอร์มก่อนส่ง (ข้อความเดียวกับฐานข้อมูลเท่าที่ทำได้) ; ผ่าน → null */
export function taskDraftError(d: TaskDraft): string | null {
  const title = d.title.trim()
  if (!title) return 'กรุณาใส่สิ่งที่ต้องทำ'
  if (planTextLen(title) > PLAN_TEXT_MAX.taskTitle) return `สิ่งที่ต้องทำยาวได้ไม่เกิน ${PLAN_TEXT_MAX.taskTitle} ตัวอักษร`
  if (d.owner === 'other') {
    const o = d.owner_other.trim()
    if (!o) return 'กรุณาใส่ชื่อผู้รับผิดชอบ'
    if (planTextLen(o) > PLAN_TEXT_MAX.ownerOther) return `ชื่อผู้รับผิดชอบยาวได้ไม่เกิน ${PLAN_TEXT_MAX.ownerOther} ตัวอักษร`
  }
  if (!d.auto_due && !planIsDayKey(d.due_date)) return 'กรุณาเลือกวันครบกำหนด หรือเปิด "ใช้วันอัตโนมัติ"'
  const note = d.note.trim()
  if (planTextLen(note) > PLAN_TEXT_MAX.taskNote) return `หมายเหตุยาวได้ไม่เกิน ${PLAN_TEXT_MAX.taskNote.toLocaleString('en-US')} ตัวอักษร`
  return null
}

function draftOwnerOther(d: TaskDraft): string | null {
  return d.owner === 'other' ? planCleanText(d.owner_other) : null
}
function draftDue(d: TaskDraft): string | null {
  return d.auto_due ? null : d.due_date
}

/** ข้อมูลสร้างงานใหม่ (client_id เดิมทุกครั้งที่ลองซ้ำ) */
export function taskCreateInput(d: TaskDraft, clientId: string): PlanTaskInput {
  return {
    client_id: clientId,
    period: d.period,
    title: d.title.trim(),
    category_id: d.category_id,
    owner: d.owner,
    owner_other: draftOwnerOther(d),
    due_date: draftDue(d),
    status: d.status,
    note: planCleanText(d.note),
  }
}

/** ข้อมูลแก้ไข = id + updated_at + เฉพาะช่องที่เปลี่ยน ; ไม่มีอะไรเปลี่ยน → null */
export function taskUpdateInput(task: PlanTask, d: TaskDraft): PlanTaskInput | null {
  const p: PlanTaskInput = { id: task.id, updated_at: task.updated_at }
  let changed = false
  const title = d.title.trim()
  if (title !== task.title) { p.title = title; changed = true }
  if (d.period !== task.period) { p.period = d.period; changed = true }
  if (d.category_id !== task.category_id) { p.category_id = d.category_id; changed = true }
  if (d.owner !== task.owner) { p.owner = d.owner; changed = true }
  const other = draftOwnerOther(d)
  if (d.owner === 'other' && (other !== task.owner_other || d.owner !== task.owner)) {
    p.owner = d.owner
    p.owner_other = other
    changed = true
  }
  const due = draftDue(d)
  if (due !== task.due_date) { p.due_date = due; changed = true }
  if (d.status !== task.status) { p.status = d.status; changed = true }
  const note = planCleanText(d.note)
  if (note !== task.note) { p.note = note; changed = true }
  return changed ? p : null
}

/** ติ๊กเสร็จ/เปลี่ยนสถานะจากรายการ = ส่งเฉพาะ status */
export function taskStatusInput(t: Pick<PlanTask, 'id' | 'updated_at'>, status: PlanTaskStatus): PlanTaskInput {
  return { id: t.id, updated_at: t.updated_at, status }
}

/** ปุ่ม "เพิ่มรายการเริ่มต้น" — สร้างหมวดเริ่มต้นที่ยังไม่มีให้ด้วย ; seed_key กันซ้ำเมื่อกดซ้ำ */
export function checklistSeedInput(clientId: string): PlanImportInput<'tasks'> {
  return {
    client_id: clientId,
    kind: 'tasks',
    rows: planDefaultTaskRows(),
    dry_run: false,
    create_categories: true,
    create_vendors: false,
  }
}

/** ข้อความแจ้งผลการเพิ่มรายการเริ่มต้น */
export function seedResultText(created: number, duplicate: number, unit: string): string {
  if (created > 0) return `เพิ่มรายการเริ่มต้น ${created} ${unit}${duplicate > 0 ? ` (มีอยู่แล้ว ${duplicate} ${unit})` : ''}`
  return `มีรายการเริ่มต้นครบแล้ว (${duplicate} ${unit})`
}
