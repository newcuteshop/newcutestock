// ===== ร้านผังงานแต่ง: วางแผนจัดที่นั่ง (ฟังก์ชันล้วน — ไม่มี import ตอนรัน ทดสอบด้วย tools/seat-tests/plan.test.mjs) =====
// - planAutoSeat: ให้ระบบจัดให้ — VIP ก่อน (โต๊ะใกล้เวทีที่สุด) แล้วเรียงตาม ฝ่าย → กลุ่ม → จำนวนคนมากก่อน
//   ลงโต๊ะที่มีกลุ่มเดียวกันอยู่แล้วก่อน → ไม่มีจึงโต๊ะฝ่ายเดียวกัน → ไม่มีจึงโต๊ะที่ว่างมากที่สุด ; ไม่แยกกลุ่มแขกเด็ดขาด
// - planGroupAssign: จัดทั้งกลุ่มลงโต๊ะที่เลือกตามลำดับ (โต๊ะแรกเต็มแล้วไปโต๊ะถัดไป)
// - ทุกโต๊ะเว้นที่ว่างไว้ spare ที่ ; กลุ่มที่ใหญ่เกินทุกโต๊ะ / ไม่มีที่พอ → unplaced (แจ้งผู้ใช้ "จัดไม่ลง N กลุ่ม")
// - ผลเหมือนเดิมทุกครั้งเมื่อข้อมูลเหมือนเดิม (เรียงทุกขั้นด้วยรหัสเป็นตัวตัดสินสุดท้าย)
import type { SeatSide } from '@/lib/seating'

export interface PlanParty {
  id: string
  name: string
  /** ที่นั่งที่ใช้ (partyNeed) — 0 = ไม่ต้องจัด (ไม่มา/รอตรวจ) */
  need: number
  vip: boolean
  side: SeatSide
  group: string | null
  /** ลำดับของกลุ่ม (SeatGroup.sort) — ไม่มีกลุ่ม = มาก่อน 1e9 */
  groupSort?: number
}

export interface PlanTable {
  id: string
  code: string
  seats: number
  /** จุดกึ่งกลางโต๊ะในผัง (เมตร) */
  x: number
  y: number
  /** ลำดับโต๊ะ (เช่น ตามเลขโต๊ะ / renumberOrder) — น้อย = ก่อน */
  order: number
  /** ที่นั่งที่มีคนนั่งอยู่แล้ว (แขกที่ไม่ได้อยู่ในรอบจัดนี้) */
  fill: number
  /** กลุ่ม/ฝ่ายของคนที่นั่งอยู่แล้ว */
  groups: readonly string[]
  sides: readonly SeatSide[]
}

export interface PlanMove { party_id: string; table_id: string }

export interface PlanResult {
  moves: PlanMove[]
  /** โต๊ะ → รหัสแขกที่จัดลง (เรียงตามลำดับที่จัด) */
  byTable: Record<string, string[]>
  /** จัดไม่ลง (ใหญ่เกินโต๊ะ/ที่ไม่พอ) */
  unplaced: string[]
  /** ไม่ต้องจัด (need = 0) */
  skipped: string[]
}

const SIDE_ORDER: Record<SeatSide, number> = { groom: 0, bride: 1, both: 2 }

/** เรียงข้อความแบบมีตัวเลข: "A2" < "A10" < "B1" ; ว่างไปท้าย */
export function naturalCompare(a: string, b: string): number {
  if (a === b) return 0
  if (!a) return 1
  if (!b) return -1
  const ra = a.match(/\d+|\D+/g) ?? []
  const rb = b.match(/\d+|\D+/g) ?? []
  const n = Math.min(ra.length, rb.length)
  for (let i = 0; i < n; i++) {
    const x = ra[i]
    const y = rb[i]
    if (x === y) continue
    const dx = /^\d/.test(x)
    const dy = /^\d/.test(y)
    if (dx && dy) {
      const d = Number(x) - Number(y)
      if (d !== 0) return d
      continue
    }
    if (dx !== dy) return dx ? -1 : 1
    return x < y ? -1 : 1
  }
  return ra.length - rb.length || (a < b ? -1 : 1)
}

/** จุดกึ่งกลางของเวที (ชิ้นแรกที่เป็น stage) ; ไม่มีเวที → null */
export function stagePoint(items: readonly { type: string; x: number; y: number }[]): { x: number; y: number } | null {
  const s = items.find(it => it.type === 'stage')
  return s ? { x: s.x, y: s.y } : null
}

function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

interface Slot {
  t: PlanTable
  used: number
  groups: Set<string>
  sides: Set<SeatSide>
  dist: number
}

function makeSlots(tables: readonly PlanTable[], stage: { x: number; y: number } | null): Slot[] {
  return tables.map(t => ({
    t,
    used: Math.max(0, t.fill),
    groups: new Set(t.groups),
    sides: new Set(t.sides),
    dist: stage ? Math.hypot(t.x - stage.x, t.y - stage.y) : t.order,
  }))
}

function capOf(s: Slot, spare: number): number {
  return s.t.seats - spare - s.used
}

function emptyResult(): PlanResult {
  return { moves: [], byTable: {}, unplaced: [], skipped: [] }
}

function place(res: PlanResult, s: Slot, p: PlanParty) {
  s.used += p.need
  if (p.group) s.groups.add(p.group)
  s.sides.add(p.side)
  res.moves.push({ party_id: p.id, table_id: s.t.id })
  const list = res.byTable[s.t.id] ?? []
  list.push(p.id)
  res.byTable[s.t.id] = list
}

const byOrder = (a: Slot, b: Slot) => a.t.order - b.t.order || cmpStr(a.t.id, b.t.id)

/**
 * ให้ระบบจัดที่นั่ง (ดูหัวไฟล์) — tables = โต๊ะที่ใช้ได้ทั้งหมด (คัดบทบาทมาแล้ว) ; spare = ที่ว่างเผื่อต่อโต๊ะ ; stage = จุดเวที
 */
export function planAutoSeat(input: {
  parties: readonly PlanParty[]
  tables: readonly PlanTable[]
  spare: number
  stage: { x: number; y: number } | null
}): PlanResult {
  const res = emptyResult()
  const spare = Math.max(0, Math.floor(input.spare || 0))
  const slots = makeSlots(input.tables, input.stage)
  const todo: PlanParty[] = []
  for (const p of input.parties) {
    if (!(p.need > 0)) res.skipped.push(p.id)
    else todo.push(p)
  }
  const tie = (a: PlanParty, b: PlanParty) => cmpStr(a.name, b.name) || cmpStr(a.id, b.id)
  const vips = todo.filter(p => p.vip).sort((a, b) => b.need - a.need || tie(a, b))
  const rest = todo.filter(p => !p.vip).sort((a, b) =>
    SIDE_ORDER[a.side] - SIDE_ORDER[b.side]
    || (a.group === null ? 1 : 0) - (b.group === null ? 1 : 0)
    || (a.groupSort ?? 1e9) - (b.groupSort ?? 1e9)
    || cmpStr(a.group ?? '', b.group ?? '')
    || b.need - a.need
    || tie(a, b))

  // VIP: โต๊ะใกล้เวทีที่สุดที่ยังพอ (กลุ่มเดียวกันนั่งด้วยกันถ้าโต๊ะนั้นยังพอ)
  const byStage = slots.slice().sort((a, b) => a.dist - b.dist || byOrder(a, b))
  for (const p of vips) {
    const fit = byStage.filter(s => capOf(s, spare) >= p.need)
    const same = p.group ? fit.find(s => s.groups.has(p.group as string)) : undefined
    const target = same ?? fit[0]
    if (target) place(res, target, p)
    else res.unplaced.push(p.id)
  }

  const ordered = slots.slice().sort(byOrder)
  for (const p of rest) {
    const fit = ordered.filter(s => capOf(s, spare) >= p.need)
    let target: Slot | undefined
    if (p.group) target = fit.find(s => s.groups.has(p.group as string))
    if (!target) target = fit.find(s => s.used > 0 && s.sides.has(p.side) && !hasOtherGroupOnly(s, p))
    if (!target) {
      // โต๊ะที่ว่างมากที่สุด (เท่ากัน = ลำดับโต๊ะ)
      for (const s of fit) {
        if (!target || capOf(s, spare) > capOf(target, spare)) target = s
      }
    }
    if (target) place(res, target, p)
    else res.unplaced.push(p.id)
  }
  return res
}

// โต๊ะฝ่ายเดียวกันแต่มีแต่กลุ่มอื่นนั่ง และแขกคนนี้มีกลุ่มของตัวเอง → ไม่แทรก (ให้กลุ่มได้โต๊ะของตัวเอง) ;
// แขกไม่มีกลุ่ม หรือโต๊ะมีแขกไม่มีกลุ่มอยู่ → แทรกได้
function hasOtherGroupOnly(s: Slot, p: PlanParty): boolean {
  if (!p.group) return false
  return s.groups.size > 0 && !s.groups.has(p.group)
}

/**
 * จัดทั้งกลุ่มลงโต๊ะที่เลือกตามลำดับ: แขกเรียงตามที่ส่งมา ; โต๊ะแรกที่ยังพอ (ไม่ย้อนกลับไปโต๊ะที่เต็มแล้ว ยกเว้นแขกเล็กกว่าที่เหลือพอ)
 */
export function planGroupAssign(parties: readonly PlanParty[], tables: readonly PlanTable[], spare: number): PlanResult {
  const res = emptyResult()
  const sp = Math.max(0, Math.floor(spare || 0))
  const slots = makeSlots(tables, null)
  for (const p of parties) {
    if (!(p.need > 0)) { res.skipped.push(p.id); continue }
    const target = slots.find(s => capOf(s, sp) >= p.need)
    if (target) place(res, target, p)
    else res.unplaced.push(p.id)
  }
  return res
}
