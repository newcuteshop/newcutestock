// ===== ของที่ต้องเตรียม: จัดกลุ่ม / นับที่เตรียมแล้ว / ร่างฟอร์ม → ข้อมูลที่ส่ง RPC (ตัวช่วยล้วน ไม่มี React) =====
// สรุปของเซิร์ฟเวอร์ไม่มีตัวเลขของรายการของ → นับจากรายการในเครื่อง (เป็นจำนวนชิ้น ไม่ใช่เงิน)
import {
  PLAN_KIT_GROUPS, PLAN_KIT_GROUP_LABEL, PLAN_MAX_QTY, PLAN_TEXT_MAX, planDefaultKitRows, planPercent,
  type PlanImportInput, type PlanKitGroup, type PlanKitInput, type PlanKitItem,
} from '../contract'
import { planAsciiDigits, planCleanText, planStableSort, planTextLen } from '../checklist/listUtil'

export type KitFilter = 'all' | 'todo' | 'done'
export const KIT_FILTERS: readonly KitFilter[] = ['all', 'todo', 'done']
export const KIT_FILTER_LABEL: Readonly<Record<KitFilter, string>> = {
  all: 'ทั้งหมด',
  todo: 'ยังไม่ได้เตรียม',
  done: 'เตรียมแล้ว',
}

export interface KitProgress {
  prepared: number
  total: number
  /** floor(prepared × 100 ÷ total) ; ไม่มีรายการ → null */
  percent: number | null
}

export function kitProgress(items: readonly Pick<PlanKitItem, 'prepared'>[]): KitProgress {
  const prepared = items.filter(i => i.prepared).length
  return { prepared, total: items.length, percent: planPercent(prepared, items.length) }
}

function groupIndex(g: PlanKitGroup): number {
  const i = PLAN_KIT_GROUPS.indexOf(g)
  return i < 0 ? PLAN_KIT_GROUPS.length : i
}

/** ลำดับเดียวกับเซิร์ฟเวอร์: กลุ่ม → sort → ลำดับเดิม */
export function sortKit(items: readonly PlanKitItem[]): PlanKitItem[] {
  return planStableSort(items, (a, b) => groupIndex(a.grp) - groupIndex(b.grp) || a.sort - b.sort)
}

export function kitMatches(i: Pick<PlanKitItem, 'prepared'>, f: KitFilter): boolean {
  return f === 'all' || (f === 'done' ? i.prepared : !i.prepared)
}

export interface KitGroupView {
  grp: PlanKitGroup
  label: string
  /** รายการที่ผ่านตัวกรอง เรียงแล้ว */
  items: PlanKitItem[]
  /** นับทั้งกลุ่ม (ไม่สนตัวกรอง) */
  prepared: number
  total: number
}

/** กลุ่มตามลำดับ PLAN_KIT_GROUPS — แสดงเฉพาะกลุ่มที่มีรายการผ่านตัวกรอง */
export function groupKit(items: readonly PlanKitItem[], f: KitFilter): KitGroupView[] {
  const sorted = sortKit(items)
  const out: KitGroupView[] = []
  PLAN_KIT_GROUPS.forEach(grp => {
    const mine = sorted.filter(i => i.grp === grp)
    const shown = mine.filter(i => kitMatches(i, f))
    if (shown.length === 0) return
    const p = kitProgress(mine)
    out.push({ grp, label: PLAN_KIT_GROUP_LABEL[grp], items: shown, prepared: p.prepared, total: p.total })
  })
  return out
}

/** id ของทุกรายการในกลุ่มตามลำดับ (ชุดที่ wplan_reorder ต้องการ) */
export function kitGroupIds(items: readonly PlanKitItem[], grp: PlanKitGroup): string[] {
  return sortKit(items.filter(i => i.grp === grp)).map(i => i.id)
}

/** "× 2" ; ไม่ระบุจำนวน → '' */
export function kitQtyText(qty: number | null): string {
  return qty === null ? '' : `× ${qty.toLocaleString('en-US')}`
}

/** จำนวนจากช่องกรอก: ว่าง = ไม่ระบุ ; ตัวเลข (เลขไทยได้) 1..9999 */
export function parseKitQty(text: string): { value: number | null; error: string | null } {
  const raw = planAsciiDigits(text).replace(/[,\s]/g, '')
  if (raw === '') return { value: null, error: null }
  if (!/^\d+$/.test(raw)) return { value: null, error: 'จำนวนต้องเป็นตัวเลขจำนวนเต็ม' }
  const n = Number(raw)
  if (n < 1 || n > PLAN_MAX_QTY) return { value: null, error: `จำนวนต้องอยู่ระหว่าง 1 ถึง ${PLAN_MAX_QTY.toLocaleString('en-US')}` }
  return { value: n, error: null }
}

// ---------- ฟอร์มเพิ่ม/แก้ไข ----------

export interface KitDraft {
  grp: PlanKitGroup
  name: string
  qty: string
  prepared: boolean
  note: string
}

export function kitDraft(item: PlanKitItem | null, grp: PlanKitGroup = 'other'): KitDraft {
  return {
    grp: item?.grp ?? grp,
    name: item?.name ?? '',
    qty: item?.qty === null || item?.qty === undefined ? '' : String(item.qty),
    prepared: item?.prepared ?? false,
    note: item?.note ?? '',
  }
}

export function kitDraftError(d: KitDraft): string | null {
  const name = d.name.trim()
  if (!name) return 'กรุณาใส่ชื่อของที่ต้องเตรียม'
  if (planTextLen(name) > PLAN_TEXT_MAX.kitName) return `ชื่อของยาวได้ไม่เกิน ${PLAN_TEXT_MAX.kitName} ตัวอักษร`
  const q = parseKitQty(d.qty)
  if (q.error) return q.error
  if (planTextLen(d.note.trim()) > PLAN_TEXT_MAX.kitNote) return `หมายเหตุยาวได้ไม่เกิน ${PLAN_TEXT_MAX.kitNote} ตัวอักษร`
  return null
}

export function kitCreateInput(d: KitDraft, clientId: string): PlanKitInput {
  return {
    client_id: clientId,
    grp: d.grp,
    name: d.name.trim(),
    qty: parseKitQty(d.qty).value,
    prepared: d.prepared,
    note: planCleanText(d.note),
  }
}

/** id + updated_at + เฉพาะช่องที่เปลี่ยน ; ไม่เปลี่ยน → null */
export function kitUpdateInput(item: PlanKitItem, d: KitDraft): PlanKitInput | null {
  const p: PlanKitInput = { id: item.id, updated_at: item.updated_at }
  let changed = false
  if (d.grp !== item.grp) { p.grp = d.grp; changed = true }
  const name = d.name.trim()
  if (name !== item.name) { p.name = name; changed = true }
  const qty = parseKitQty(d.qty).value
  if (qty !== item.qty) { p.qty = qty; changed = true }
  if (d.prepared !== item.prepared) { p.prepared = d.prepared; changed = true }
  const note = planCleanText(d.note)
  if (note !== item.note) { p.note = note; changed = true }
  return changed ? p : null
}

/** กลุ่มสำหรับเอกสารพิมพ์ (เฉพาะที่ยังไม่ได้เตรียม = ตัวเลือก) */
export function kitDocGroups(items: readonly PlanKitItem[], onlyTodo: boolean): KitGroupView[] {
  return groupKit(items, onlyTodo ? 'todo' : 'all')
}

/** ติ๊ก "เตรียมแล้ว" จากรายการ = ส่งเฉพาะ prepared */
export function kitPreparedInput(i: Pick<PlanKitItem, 'id' | 'updated_at'>, prepared: boolean): PlanKitInput {
  return { id: i.id, updated_at: i.updated_at, prepared }
}

/** ปุ่ม "เพิ่มรายการเริ่มต้น" ของที่ต้องเตรียม ; seed_key กันซ้ำเมื่อกดซ้ำ */
export function kitSeedInput(clientId: string): PlanImportInput<'kit'> {
  return { client_id: clientId, kind: 'kit', rows: planDefaultKitRows(), dry_run: false, create_categories: false, create_vendors: false }
}
