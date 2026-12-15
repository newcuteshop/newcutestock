// ===== ลำดับงานวันจริง: เรียงตามเวลา / ข้อความช่วงเวลา / เบอร์โทร / ร่างฟอร์ม → ข้อมูลที่ส่ง RPC (ตัวช่วยล้วน ไม่มี React) =====
import {
  PLAN_TEXT_MAX, planTimeKey,
  type PlanImportInput, type PlanImportTimelineRow, type PlanTimelineInput, type PlanTimelineRow,
} from '../contract'
import { planAsciiDigits, planCleanText, planStableSort, planTextLen } from '../checklist/listUtil'

/** เรียงตามเวลาเริ่ม (ไม่ระบุเวลาอยู่ท้าย) ; เวลาเท่ากันคงลำดับเดิม (= ลำดับที่เพิ่ม ตามที่เซิร์ฟเวอร์ส่งมา) */
export function sortTimeline(rows: readonly PlanTimelineRow[]): PlanTimelineRow[] {
  return planStableSort(rows, (a, b) => {
    if (a.time_at === b.time_at) return 0
    if (a.time_at === null) return 1
    if (b.time_at === null) return -1
    return a.time_at < b.time_at ? -1 : 1
  })
}

/** '07:00–08:30' / '07:00' / 'ถึง 08:30' / 'ไม่ระบุเวลา' */
export function timelineTimeText(r: Pick<PlanTimelineRow, 'time_at' | 'time_end'>): string {
  if (r.time_at && r.time_end) return `${r.time_at}–${r.time_end}`
  if (r.time_at) return r.time_at
  if (r.time_end) return `ถึง ${r.time_end}`
  return 'ไม่ระบุเวลา'
}

/** จบหลังเที่ยงคืน (เวลาจบน้อยกว่าเวลาเริ่ม) */
export function timelineOvernight(r: Pick<PlanTimelineRow, 'time_at' | 'time_end'>): boolean {
  return !!r.time_at && !!r.time_end && r.time_end < r.time_at
}

/**
 * เบอร์โทรจากช่องกรอก → เหลือเฉพาะตัวเลข + - และช่องว่าง (ฐานข้อมูลรับเท่านี้)
 * เลขไทยเป็นเลขอารบิก · วงเล็บ/จุด/ตัวอื่นตัดทิ้ง · ช่องว่างซ้อนเหลือช่องเดียว
 */
export function planPhoneClean(s: string | null | undefined): string {
  if (typeof s !== 'string') return ''
  return planAsciiDigits(s)
    .replace(/[^0-9+\- ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** ลิงก์โทรออก (tel:) ; ไม่มีตัวเลข → null */
export function planTelHref(phone: string | null | undefined): string | null {
  const digits = planPhoneClean(phone).replace(/[^0-9+]/g, '')
  return /\d{3,}/.test(digits) ? `tel:${digits}` : null
}

// ---------- ฟอร์มเพิ่ม/แก้ไข ----------

export interface TimelineDraft {
  /** ค่าจาก <input type="time"> ('HH:MM' หรือ '') */
  time_at: string
  time_end: string
  activity: string
  person: string
  phone: string
  note: string
}

export function timelineDraft(row: PlanTimelineRow | null): TimelineDraft {
  return {
    time_at: row?.time_at ?? '',
    time_end: row?.time_end ?? '',
    activity: row?.activity ?? '',
    person: row?.person ?? '',
    phone: row?.phone ?? '',
    note: row?.note ?? '',
  }
}

function timeOrNull(v: string): string | null {
  return v.trim() === '' ? null : planTimeKey(v)
}

export function timelineDraftError(d: TimelineDraft): string | null {
  if (d.time_at.trim() && !planTimeKey(d.time_at)) return 'เวลาเริ่มต้องเป็นแบบ ชั่วโมง:นาที (เช่น 17:30)'
  if (d.time_end.trim() && !planTimeKey(d.time_end)) return 'เวลาจบต้องเป็นแบบ ชั่วโมง:นาที (เช่น 18:30)'
  const activity = d.activity.trim()
  if (!activity) return 'กรุณาใส่กิจกรรม'
  if (planTextLen(activity) > PLAN_TEXT_MAX.activity) return `กิจกรรมยาวได้ไม่เกิน ${PLAN_TEXT_MAX.activity} ตัวอักษร`
  if (planTextLen(d.person.trim()) > PLAN_TEXT_MAX.person) return `ผู้ดูแลยาวได้ไม่เกิน ${PLAN_TEXT_MAX.person} ตัวอักษร`
  if (planPhoneClean(d.phone).length > 30) return 'เบอร์โทรยาวได้ไม่เกิน 30 ตัว'
  if (planTextLen(d.note.trim()) > PLAN_TEXT_MAX.timelineNote) return `หมายเหตุยาวได้ไม่เกิน ${PLAN_TEXT_MAX.timelineNote} ตัวอักษร`
  return null
}

export function timelineCreateInput(d: TimelineDraft, clientId: string): PlanTimelineInput {
  return {
    client_id: clientId,
    time_at: timeOrNull(d.time_at),
    time_end: timeOrNull(d.time_end),
    activity: d.activity.trim(),
    person: planCleanText(d.person),
    phone: planCleanText(planPhoneClean(d.phone)),
    note: planCleanText(d.note),
  }
}

/** id + updated_at + เฉพาะช่องที่เปลี่ยน ; ไม่เปลี่ยน → null */
export function timelineUpdateInput(row: PlanTimelineRow, d: TimelineDraft): PlanTimelineInput | null {
  const p: PlanTimelineInput = { id: row.id, updated_at: row.updated_at }
  let changed = false
  const at = timeOrNull(d.time_at)
  if (at !== row.time_at) { p.time_at = at; changed = true }
  const end = timeOrNull(d.time_end)
  if (end !== row.time_end) { p.time_end = end; changed = true }
  const activity = d.activity.trim()
  if (activity !== row.activity) { p.activity = activity; changed = true }
  const person = planCleanText(d.person)
  if (person !== row.person) { p.person = person; changed = true }
  const phone = planCleanText(planPhoneClean(d.phone))
  if (phone !== row.phone) { p.phone = phone; changed = true }
  const note = planCleanText(d.note)
  if (note !== row.note) { p.note = note; changed = true }
  return changed ? p : null
}

/** แถวเพิ่มด่วน (เวลา + กิจกรรม) ; ผิด → ข้อความ */
export function quickAddError(time: string, activity: string): string | null {
  return timelineDraftError({ time_at: time, time_end: '', activity, person: '', phone: '', note: '' })
}

/** ข้อมูลเพิ่มด่วน (เวลาว่าง = ไม่ระบุเวลา) */
export function quickAddInput(clientId: string, time: string, activity: string): PlanTimelineInput {
  return { client_id: clientId, time_at: time.trim() ? planTimeKey(time) : null, activity: activity.trim() }
}

/** ปุ่ม "เพิ่มตัวอย่างลำดับงาน" / "ดึงจากกำหนดการหน้าแขก" — แถวที่มีอยู่แล้ว (เวลา+กิจกรรมเดียวกัน) เซิร์ฟเวอร์ข้ามให้ */
export function timelineImportInput(clientId: string, rows: PlanImportTimelineRow[]): PlanImportInput<'timeline'> {
  return { client_id: clientId, kind: 'timeline', rows, dry_run: false, create_categories: false, create_vendors: false }
}
