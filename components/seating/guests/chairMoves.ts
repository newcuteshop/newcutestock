// ===== ร้านผังงานแต่ง: เสนอเก้าอี้ให้แขกที่ย้ายลงโต๊ะที่มีเลขที่นั่ง (fix-14) =====
// ใช้ตอนลาก/แตะจัดโต๊ะ · จัดทั้งกลุ่ม · ให้ระบบจัดให้ · ย้ายโต๊ะหน้างาน — ฟังก์ชันล้วน (ไม่มี React)
// - โต๊ะปลายทางที่เปิดเลขที่นั่ง: กันเก้าอี้ของแขกที่นั่งอยู่แล้ว (และไม่ได้ย้ายออก) → แขกที่ย้ายเข้าได้เก้าอี้ติดกันตามลำดับ
// - ย้ายภายในโต๊ะเดิม / โต๊ะไม่มีเลขที่นั่ง / เอาออกจากโต๊ะ = ไม่แตะ (เซิร์ฟเวอร์ล้างที่นั่งเองเมื่อเปลี่ยนโต๊ะ)
// - เก้าอี้ของกลุ่มที่ไม่ต้องใช้ที่นั่งแล้ว (ตอบไม่มา/รอตรวจ/เด็กไม่นับ) = ว่าง — เซิร์ฟเวอร์คืนเก้าอี้ตัวที่ถูกเลือกให้เอง
// - 09/12/2569 เก้าอี้ที่เลือกไว้เกินจำนวนคนตอนนี้ (คนน้อยลงทีหลัง) = ว่างเหมือนกัน — กันเฉพาะ partyChairs (fix-19)
// - 09/12/2569 แตะเก้าอี้ว่างในผัง 3 มิติของหน้าต่างเลือกโต๊ะ = withChairsFrom (เริ่มที่เก้าอี้ที่แตะ)
//   · แขกที่นั่งโต๊ะนี้อยู่แล้ว = same_table (ถูกย้ายโต๊ะจากเครื่องอื่นแล้ว → เซิร์ฟเวอร์ไม่บันทึกทั้งชุด + "โหลดใหม่" แบบหน้าต่างเลือกที่นั่ง)
//   · ที่นั่งว่างไม่พอ = แขกที่นั่งโต๊ะนี้อยู่แล้วคงเก้าอี้เดิม คนที่ย้ายเข้าใหม่ได้เท่าที่เหลือ (แบบ withSuggestedChairs — ไม่ล้างที่นั่งของใคร)
import type { LayoutDoc, LayoutItem, SeatNeedInput, SeatParty } from '@/lib/seating'
import { partyNeed } from '@/lib/seating'
import {
  chairsContiguous, chairsInLabelOrder, chairsText, defaultSeatNo, formatSeatLabels, hasSeatNumbers, heldChairs, perimeterKeys, planChairs, seatLabel,
  spareChairs, suggestChairs, suggestChairsFrom, validChairs,
} from '@/lib/seatingChairs'
import type { AssignMove } from './useAssign'

export function tableItemOf(doc: LayoutDoc | null | undefined, tableId: string | null | undefined): LayoutItem | null {
  if (!doc || !tableId) return null
  return doc.items.find(i => i.id === tableId && i.type === 'table') ?? null
}

/** เก้าอี้ที่กลุ่มนี้ใช้อยู่จริงตอนนี้ (heldChairs: N ตัวแรกตามจำนวนที่ใช้ ; ตัวที่เกิน = สำรอง ว่างให้คนอื่น) */
export function partyChairs(item: LayoutItem | null | undefined, p: Pick<SeatParty, 'chairs'> & SeatNeedInput, kidsTakeSeat: boolean): string[] {
  return heldChairs(item, p.chairs, partyNeed(p, kidsTakeSeat))
}

/** moves เดิม + chairs ที่เสนอให้แขกที่ย้ายเข้าโต๊ะที่มีเลขที่นั่ง */
export function withSuggestedChairs(
  doc: LayoutDoc | null | undefined,
  parties: readonly SeatParty[],
  moves: readonly AssignMove[],
  kidsTakeSeat: boolean,
): AssignMove[] {
  if (!doc) return moves.slice()
  const byId = new Map(parties.map(p => [p.id, p]))
  const moving = new Set(moves.map(m => m.party_id))
  const out = moves.map(m => ({ ...m }))
  const dest = new Set(out.filter(m => m.table_id).map(m => m.table_id as string))
  for (const tid of Array.from(dest)) {
    const item = tableItemOf(doc, tid)
    if (!item || !hasSeatNumbers(item)) continue
    const rows: { id: string; need: number; chairs?: readonly string[] | null; keep?: boolean }[] = []
    for (const p of parties) {
      if (p.table_id === tid && !moving.has(p.id) && partyNeed(p, kidsTakeSeat) > 0) rows.push({ id: p.id, need: 0, chairs: partyChairs(item, p, kidsTakeSeat), keep: true })
    }
    const incoming = out.filter(m => m.table_id === tid && (byId.get(m.party_id)?.table_id ?? null) !== tid && m.chairs === undefined)
    // แขกที่ย้ายภายในโต๊ะเดิม (อยู่ใน moves แต่ไม่เปลี่ยนโต๊ะ) ยังนั่งเก้าอี้เดิม
    for (const m of out) {
      const p = byId.get(m.party_id)
      if (m.table_id === tid && p && p.table_id === tid && partyNeed(p, kidsTakeSeat) > 0) rows.push({ id: p.id, need: 0, chairs: m.chairs === undefined ? partyChairs(item, p, kidsTakeSeat) : m.chairs, keep: true })
    }
    for (const m of incoming) {
      const p = byId.get(m.party_id)
      if (p) rows.push({ id: p.id, need: partyNeed(p, kidsTakeSeat) })
    }
    const plan = planChairs(item, rows)
    for (const m of incoming) {
      const pick = plan.get(m.party_id)
      if (pick && pick.length > 0) m.chairs = pick
    }
  }
  return out
}

/**
 * 09/12/2569 แตะเก้าอี้ในผัง 3 มิติของหน้าต่างเลือกโต๊ะ: แขกที่จัด (1 รายชื่อ / ทั้งกลุ่ม / ที่เลือกไว้) ได้เก้าอี้ติดกัน "เริ่มที่เก้าอี้ที่แตะ"
 * - โต๊ะไม่มีเลขที่นั่ง / รหัสเก้าอี้ไม่มีเลขในโต๊ะนี้ = withSuggestedChairs แบบเดิม (จัดลงโต๊ะ ระบบเลือกที่นั่งให้)
 * - กันเก้าอี้ของแขกคนอื่นที่นั่งโต๊ะนี้ (ไม่ได้ย้าย และยังใช้ที่นั่ง) ; แขกที่จัดซึ่งนั่งโต๊ะนี้อยู่แล้ว = เปลี่ยนเก้าอี้ใหม่ตามที่แตะ (เก้าอี้เดิมของเขาว่าง)
 * - แบ่งเก้าอี้ตามลำดับรายชื่อ คนละ partyNeed ตัว (suggestChairsFrom) ; กลุ่มที่ไม่ใช้ที่นั่ง (ตอบไม่มา/รอตรวจ/เด็กไม่นับ) ไม่ได้เก้าอี้
 * - ว่างไม่พอ = ได้เท่าที่ว่าง (คนท้ายๆ ได้น้อยกว่า/ไม่ได้ — ผู้เรียกแจ้ง "ที่นั่งไม่พอ") ; ไม่ทับเก้าอี้ของใคร
 * - 09/12/2569 (ตรวจทาน) ว่างไม่พอ = แขกที่จัดซึ่งนั่งโต๊ะนี้อยู่แล้วคงเก้าอี้เดิม (ไม่ส่ง chairs) — ที่ขาดตกกับคนที่ย้ายเข้าใหม่เท่านั้น
 *   (เดิมคนท้ายรายชื่อที่นั่งโต๊ะนี้อยู่แล้วได้ chairs [] = เซิร์ฟเวอร์ล้างที่นั่งของเขา แล้วเก้าอี้เดิมของเขาไปเป็นของคนที่ย้ายเข้า)
 *   ได้เก้าอี้น้อยกว่าที่ต้องใช้จนไม่ได้เลย = ไม่ส่ง chairs (ไม่ส่ง [] ให้ใคร)
 * - แขกที่จัดซึ่งนั่งโต๊ะนี้อยู่แล้ว (ตามข้อมูลบนเครื่อง) = same_table: true — ถูกย้ายโต๊ะจากเครื่องอื่นระหว่างนั้น (ข้อมูลบนเครื่องเก่า)
 *   เซิร์ฟเวอร์ไม่บันทึกทั้งชุด + บอกให้โหลดใหม่ (กันเดียวกับหน้าต่างเลือกที่นั่ง ChairPickerDialog) ; คนที่ย้ายโต๊ะจริง = move ปกติ
 */
export function withChairsFrom(
  doc: LayoutDoc | null | undefined,
  parties: readonly SeatParty[],
  moves: readonly AssignMove[],
  kidsTakeSeat: boolean,
  tableId: string,
  startKey: string,
): AssignMove[] {
  const item = tableItemOf(doc, tableId)
  if (!item || !hasSeatNumbers(item) || seatLabel(item, startKey) === null) return withSuggestedChairs(doc, parties, moves, kidsTakeSeat)
  const byId = new Map(parties.map(p => [p.id, p]))
  const moving = new Set(moves.map(m => m.party_id))
  const out = moves.map(m => ({ ...m }))
  const taken = new Set<string>()
  for (const p of parties) {
    if (p.table_id === tableId && !moving.has(p.id) && partyNeed(p, kidsTakeSeat) > 0) for (const k of partyChairs(item, p, kidsTakeSeat)) taken.add(k)
  }
  const needOf = (m: AssignMove): number => { const p = byId.get(m.party_id); return p ? partyNeed(p, kidsTakeSeat) : 0 }
  const here = (m: AssignMove): boolean => (byId.get(m.party_id)?.table_id ?? null) === tableId
  const sum = (list: readonly AssignMove[]): number => list.reduce((s, m) => s + needOf(m), 0)
  const incoming = out.filter(m => m.table_id === tableId && m.chairs === undefined)
  let list = incoming
  let pick = suggestChairsFrom(item, taken, startKey, sum(list))
  if (pick.length < sum(list)) {
    // ว่างไม่พอ: คนที่นั่งโต๊ะนี้อยู่แล้วคงเก้าอี้เดิม (กันเก้าอี้ของเขาไว้) → แบ่งที่เหลือให้คนที่ย้ายเข้าใหม่
    //   10/12/2569 จัดกลุ่มเดียวที่นั่งโต๊ะนี้อยู่แล้ว ("นั่งที่นี่") = ไม่มีใครต้องกันให้ → ได้เก้าอี้ที่แตะ + เก้าอี้เดิมของเขา
    //   (ว่างไม่พอ suggestChairsFrom คืนเก้าอี้ว่างทุกตัวรวมของเขาเอง — ได้ไม่น้อยกว่าที่มีอยู่)
    const stay = incoming.filter(m => here(m) && needOf(m) > 0)
    const alone = stay.length === 1 && incoming.every(m => here(m))
    if (stay.length > 0 && !alone) {
      for (const m of stay) {
        const p = byId.get(m.party_id)
        if (p) for (const k of partyChairs(item, p, kidsTakeSeat)) taken.add(k)
      }
      list = incoming.filter(m => !here(m))
      pick = suggestChairsFrom(item, taken, startKey, sum(list))
    }
  }
  let k = 0
  for (const m of list) {
    const n = needOf(m)
    if (n <= 0) continue
    const mine = pick.slice(k, k + n)
    k += n
    if (mine.length > 0) m.chairs = mine
  }
  for (const m of out) if (m.table_id === tableId && here(m)) m.same_table = true
  return out
}

/**
 * 09/12/2569 หลังจัดด้วย withChairsFrom ยังขาดที่นั่งกี่ที่ (รวมทุกกลุ่มที่ใช้ที่นั่ง) — แจ้งในแถบแจ้ง "ที่นั่งว่างไม่พอ ขาด N ที่"
 * กลุ่มที่ได้ chairs = นับตามนั้น ; ไม่ได้ chairs แต่นั่งโต๊ะนี้อยู่แล้ว = นับเก้าอี้เดิมของเขา (คงไว้) ; โต๊ะไม่มีเลขที่นั่ง = 0
 */
export function seatShortOf(
  doc: LayoutDoc | null | undefined,
  parties: readonly SeatParty[],
  moves: readonly AssignMove[],
  kidsTakeSeat: boolean,
  tableId: string,
): number {
  const item = tableItemOf(doc, tableId)
  if (!item || !hasSeatNumbers(item)) return 0
  const byId = new Map(parties.map(p => [p.id, p]))
  let short = 0
  for (const m of moves) {
    if (m.table_id !== tableId) continue
    const p = byId.get(m.party_id)
    if (!p) continue
    const need = partyNeed(p, kidsTakeSeat)
    if (need <= 0) continue
    const have = m.chairs !== undefined ? validChairs(item, m.chairs).length : p.table_id === tableId ? partyChairs(item, p, kidsTakeSeat).length : 0
    short += Math.max(0, need - have)
  }
  return short
}

/**
 * 09/12/2569 การ์ดโต๊ะในผัง 3 มิติ: กลุ่มที่นั่งโต๊ะมีเลขที่นั่งนี้แต่ยังเลือกที่นั่งไม่ครบ (ใช้ที่นั่ง > 0 และมีเก้าอี้ที่ถูกต้องน้อยกว่าที่ต้องใช้)
 * missing = ยังขาดกี่ที่ — ตารางเลขที่นั่ง → ชื่อไม่มีชื่อพวกนี้ (ไม่มีเก้าอี้) จึงแสดงต่อท้าย "ยังไม่เลือกที่นั่ง: …"
 */
export function unseatedAt(
  item: LayoutItem | null | undefined,
  list: readonly SeatParty[],
  kidsTakeSeat: boolean,
): { party: SeatParty; missing: number }[] {
  if (!item || !hasSeatNumbers(item)) return []
  const out: { party: SeatParty; missing: number }[] = []
  for (const p of list) {
    if (p.table_id !== item.id) continue
    const need = partyNeed(p, kidsTakeSeat)
    if (need <= 0) continue
    const have = partyChairs(item, p, kidsTakeSeat).length
    if (have < need) out.push({ party: p, missing: need - have })
  }
  return out
}

/** เก้าอี้ที่มีคน 1 ตัวในผัง 3 มิติของหน้าต่างเลือกโต๊ะ (label ว่าง = ป้ายมีแต่ชื่อ) */
export interface SeatMark { key: string; label: string; name: string; party: string }

/**
 * 09/12/2569 ผัง 3 มิติ (หน้าต่างเลือกโต๊ะ): ใครนั่งโต๊ะนี้ → เก้าอี้ที่ระบายว่ามีคน + ป้ายชื่อ
 * - โต๊ะมีเลขที่นั่ง = เก้าอี้จริงที่เลือกไว้ ป้าย "เลข ชื่อ" (เดิม) — คนที่ยังไม่เลือกที่นั่งอยู่ในการ์ดโต๊ะ ("ยังไม่เลือกที่นั่ง")
 * - โต๊ะไม่มีเลขที่นั่ง (บอสเจอ: จัดแล้วไม่เห็นใครในผังเลย) = ไม่มีเก้าอี้ประจำตัว → ระบายเก้าอี้รอบโต๊ะตามเข็ม
 *   ทีละกลุ่มเท่าจำนวนที่ใช้ (กลุ่มเดียวกันติดกัน) ป้ายมีแต่ชื่อ — ให้เห็นว่าโต๊ะเต็มแค่ไหน/ใครนั่งด้วยกัน
 *   แตะเก้าอี้โต๊ะไม่มีเลข = แตะโต๊ะอยู่แล้ว (ไม่มีเก้าอี้ตัวไหนถูกจอง) ; ใช้ที่เกินจำนวนเก้าอี้ = ไม่มีเก้าอี้ให้วาด (โต๊ะเป็นสี "เกิน" + การ์ดบอกครบ)
 * - กลุ่มที่ไม่ใช้ที่นั่งแล้ว (ตอบไม่มา/รอตรวจ/เด็กไม่นับ) ไม่ระบาย
 */
export function tableSeatMarks(
  item: LayoutItem | null | undefined,
  chairs: ReadonlyMap<string, SeatParty>,
  list: readonly SeatParty[],
  kidsTakeSeat: boolean,
  names: ReadonlyMap<string, string>,
): SeatMark[] {
  if (!item) return []
  const out: SeatMark[] = []
  const nameOf = (p: SeatParty) => names.get(p.id) ?? p.name
  if (hasSeatNumbers(item)) {
    chairs.forEach((p, key) => out.push({ key, label: seatLabel(item, key) ?? key, name: nameOf(p), party: p.id }))
    return out
  }
  const keys = perimeterKeys(item)
  let k = 0
  for (const p of list) {
    if (p.table_id !== item.id) continue
    const need = partyNeed(p, kidsTakeSeat)
    for (let j = 0; j < need && k < keys.length; j++, k++) out.push({ key: keys[k], label: '', name: nameOf(p), party: p.id })
  }
  return out
}

/** คนที่โต๊ะนี้ที่ไม่มีเก้าอี้ในผัง: n = ขาดกี่ที่ ; full = โต๊ะไม่มีเก้าอี้ว่างแล้ว (นั่งเก้าอี้เสริม) — ยังมีเก้าอี้ว่าง = ยังไม่เลือกที่นั่ง */
export interface SeatExtra { name: string; party: string; n: number; full: boolean }

/**
 * 09/12/2569 บอส: "ทำให้โต๊ะใส่จำนวนคนเกินจำนวนที่นั่งได้ และต้องเห็นชื่ออยู่ในโต๊ะให้ครบทุกคน"
 * เดิมคนที่เกินเก้าอี้ (โต๊ะเกิน) ไม่มีป้ายในผังเลย → ผังขึ้นแค่คนที่มีเก้าอี้ ; ตอนนี้ = ป้ายชื่อกลางโต๊ะ (pickSeatLabels extras)
 * marks = ผลของ tableSeatMarks โต๊ะเดียวกัน (ใครได้เก้าอี้ในผังกี่ตัว) ; seats = จำนวนที่นั่งของโต๊ะ
 */
export function tableSeatExtras(
  marks: readonly SeatMark[], list: readonly SeatParty[], tableId: string, seats: number, kidsTakeSeat: boolean,
  names: ReadonlyMap<string, string>,
): SeatExtra[] {
  const have = new Map<string, number>()
  for (const m of marks) have.set(m.party, (have.get(m.party) ?? 0) + 1)
  const full = marks.length >= seats
  const out: SeatExtra[] = []
  for (const p of list) {
    if (p.table_id !== tableId) continue
    const n = partyNeed(p, kidsTakeSeat) - (have.get(p.id) ?? 0)
    if (n > 0) out.push({ name: names.get(p.id) ?? p.name, party: p.id, n, full })
  }
  return out
}

/**
 * 09/12/2569 บอส: "ต้องเลือกนั่งได้ตามจุดของเก้าอี้ด้วย" — แตะเก้าอี้ว่างของโต๊ะที่ยังไม่มีเลขที่นั่ง (ผัง 3 มิติของหน้าต่างเลือกโต๊ะ)
 * ฐานข้อมูลเก็บเก้าอี้ได้เฉพาะโต๊ะที่มีเลขที่นั่ง → เปิดเลขที่นั่งให้โต๊ะนี้ตัวเดียว (ค่าเริ่มต้นเดียวกับปุ่มเปิดในแท็บผัง: defaultSeatNo เริ่มที่ 1)
 * - แขกที่นั่งโต๊ะนี้อยู่แล้ว (ไม่ได้ย้าย) ได้เก้าอี้ "ตัวที่เห็นในผังตอนนี้" (ลำดับเดียวกับ tableSeatMarks) → ภาพไม่ขยับ ไม่มีใครหายจากผัง
 *   ส่ง same_table: true (ถูกย้ายโต๊ะจากเครื่องอื่นระหว่างนั้น = เซิร์ฟเวอร์ไม่บันทึกทั้งชุด)
 * - แขกที่จัด = withChairsFrom บนผังใหม่ (เริ่มที่เก้าอี้ที่แตะ ติดกัน ไม่ทับใคร)
 * - โต๊ะมีเลขอยู่แล้ว / ไม่ใช่โต๊ะ / เก้าอี้นี้ไม่มีในโต๊ะ = null (ผู้เรียกใช้ทางเดิม)
 */
export function numberTableAndSeat(
  doc: LayoutDoc | null | undefined,
  parties: readonly SeatParty[],
  moves: readonly AssignMove[],
  kidsTakeSeat: boolean,
  tableId: string,
  startKey: string,
): { doc: LayoutDoc; moves: AssignMove[]; held: number; range: string } | null {
  const item = tableItemOf(doc, tableId)
  if (!doc || !item || hasSeatNumbers(item)) return null
  // 09/12/2569 บอส: "แต่ในโต๊ะก็มีแค่ 4 ที่นั่งนะ" (โต๊ะ C23 4 ที่ ขึ้น "ที่นั่ง 8") — เปิดเลขให้เอง = เริ่มที่ 1 ทุกโต๊ะ (ไม่ต่อจากโต๊ะก่อนหน้า)
  const seatno = defaultSeatNo(item, 1)
  if (!seatno || !(startKey in seatno.labels)) return null
  const next: LayoutItem = { ...item, seatno }
  const nextDoc: LayoutDoc = { ...doc, items: doc.items.map(i => (i.id === item.id ? next : i)) }
  const moving = new Set(moves.map(m => m.party_id))
  // ตำแหน่งที่ผังแสดงอยู่ตอนนี้ (ทุกคนที่นั่งโต๊ะนี้ รวมคนที่กำลังย้าย — ภาพเดียวกับ tableSeatMarks)
  const keys = perimeterKeys(item)
  const shown = new Map<string, string[]>()
  let k = 0
  for (const p of parties) {
    if (p.table_id !== tableId) continue
    const need = partyNeed(p, kidsTakeSeat)
    const mine: string[] = []
    for (let j = 0; j < need && k < keys.length; j++, k++) mine.push(keys[k])
    if (mine.length > 0) shown.set(p.id, mine)
  }
  const hold = new Map<string, string[]>()
  shown.forEach((ks, id) => { if (!moving.has(id)) hold.set(id, ks) })
  const virt = parties.map(p => (hold.has(p.id) ? { ...p, chairs: hold.get(p.id) as string[] } : p))
  const out = withChairsFrom(nextDoc, virt, moves, kidsTakeSeat, tableId, startKey)
  hold.forEach((ks, id) => out.push({ party_id: id, table_id: tableId, chairs: ks, same_table: true }))
  return { doc: nextDoc, moves: out, held: hold.size, range: formatSeatLabels(Object.values(seatno.labels)) }
}

/**
 * 11/12/2569 (ผลตรวจ R2-C7) เติมเก้าอี้ให้กลุ่มที่มีที่นั่งแล้วแต่ยังไม่ครบ (เช่น เช็คอินมาเพิ่มหลังเลือกที่นั่ง) — ติดกับเก้าอี้เดิมก่อน
 * - เริ่มที่เก้าอี้ว่างที่ติดกับเก้าอี้ของกลุ่ม (ฝั่งเลขมากกว่าตัวท้ายก่อน เช่น 1–2 → 3) เดินต่อแบบ suggestChairsFrom ; ได้ชุดที่ยังติดกันทั้งกลุ่ม = ใช้ชุดนั้น
 * - ไม่มีเก้าอี้ว่างติดกัน = suggestChairs (ที่ว่างอื่นของโต๊ะ) ; ว่างไม่พอ = ได้เท่าที่ว่าง ; ไม่ทับ taken / เก้าอี้เดิมของกลุ่ม
 * คืนเฉพาะเก้าอี้ที่เพิ่ม — ผู้เรียกต่อท้ายเก้าอี้เดิม (เก้าอี้เดิมอยู่ก่อน = N ตัวแรกตามลำดับที่เลือก ตรงกับ heldChairs/fix-19)
 */
export function topUpChairs(item: LayoutItem, taken: ReadonlySet<string>, have: readonly string[], n: number): string[] {
  if (!(n > 0)) return []
  const order = chairsInLabelOrder(item)
  const mine = validChairs(item, have)
  const busy = new Set<string>([...Array.from(taken), ...mine])
  const free = order.filter(k => !busy.has(k))
  if (free.length === 0) return []
  if (mine.length === 0) return suggestChairs(item, busy, n)
  const last = Math.max(...mine.map(k => order.indexOf(k)))
  const touch = free.filter(k => mine.some(h => chairsContiguous(item, [h, k])))
  const rank = (k: string): number => {
    const i = order.indexOf(k)
    return i > last ? i : order.length + (order.length - i)
  }
  touch.sort((a, b) => rank(a) - rank(b))
  for (const k of touch) {
    const pick = suggestChairsFrom(item, busy, k, n)
    if (chairsContiguous(item, [...mine, ...pick])) return pick
  }
  return touch.length > 0 ? suggestChairsFrom(item, busy, touch[0], n) : suggestChairs(item, busy, n)
}

/**
 * 11/12/2569 (ผลตรวจ R2-C7) ปุ่ม "เรียงให้อัตโนมัติ" ของหน้าต่างเลือกที่นั่ง — คืน id → เก้าอี้ใหม่ (เฉพาะกลุ่มที่เปลี่ยน)
 * rows = ทุกกลุ่มที่โต๊ะนี้ตามลำดับไฟล์ ; need = partyNeed ; chairs = ร่างตอนนี้
 * - ไม่ใช้ที่นั่ง (need ≤ 0) = คืนเก้าอี้ทั้งหมด ([]) แบบเดิม
 * - มีเก้าอี้ครบ/เกิน = คงไว้ ; มีแต่ยังไม่ครบ = เติมติดกับเก้าอี้เดิม (topUpChairs — เดิมข้ามไป กลุ่มที่เช็คอินมาเพิ่มจึงไม่ได้ที่นั่งเพิ่ม)
 * - ยังไม่มีเลย = planChairs แบบเดิม (หลังเติมให้กลุ่มที่นั่งอยู่แล้ว)
 */
export function autoArrangeChairs(
  item: LayoutItem,
  rows: readonly { id: string; need: number; chairs: readonly string[] }[],
): Map<string, string[]> {
  const taken = new Set<string>()
  for (const r of rows) if (r.need > 0) for (const k of r.chairs) taken.add(k)
  const out = new Map<string, string[]>()
  for (const r of rows) {
    if (r.need <= 0 || r.chairs.length === 0 || r.chairs.length >= r.need) continue
    const extra = topUpChairs(item, taken, r.chairs, r.need - r.chairs.length)
    if (extra.length === 0) continue
    for (const k of extra) taken.add(k)
    out.set(r.id, [...r.chairs, ...extra])
  }
  const plan = planChairs(item, rows.map(r => {
    if (r.need <= 0) return { id: r.id, need: 0 }
    const c = out.get(r.id) ?? r.chairs
    return c.length > 0 ? { id: r.id, need: 0, chairs: c, keep: true } : { id: r.id, need: r.need }
  }))
  plan.forEach((keys, id) => out.set(id, keys))
  return out
}

/** ข้อความที่นั่งของแขก ("5–8") — ไม่มี = '' ; 09/12/2569 เฉพาะเก้าอี้ที่ใช้อยู่จริง (partyChairs — ตัวสำรองบอกใน seatNoteOf) */
export function seatTextOf(
  doc: LayoutDoc | null | undefined,
  p: Pick<SeatParty, 'table_id' | 'chairs'> & SeatNeedInput,
  kidsTakeSeat: boolean,
): string {
  const item = tableItemOf(doc, p.table_id)
  return chairsText(item, partyChairs(item, p, kidsTakeSeat))
}

/** หมายเหตุที่นั่งของแขกที่โต๊ะมีเลขที่นั่ง: เลือกเกิน / ยังไม่เลือก — ไม่มีอะไร = null */
export function seatNoteOf(
  doc: LayoutDoc | null | undefined,
  p: SeatParty,
  kidsTakeSeat: boolean,
): { text: string; tone: 'muted' | 'warn' } | null {
  const item = tableItemOf(doc, p.table_id)
  if (!item || !hasSeatNumbers(item)) return null
  const have = (p.chairs ?? []).filter(k => item.seatno?.labels[k] !== undefined).length
  const need = partyNeed(p, kidsTakeSeat)
  if (need === 0 && have > 0) return { text: `${needZeroReason(p, kidsTakeSeat)} แต่ยังถือที่นั่ง ${have} ที่`, tone: 'warn' }
  // 09/12/2569 คนน้อยลงหลังเลือกที่นั่ง → ตัวที่เกินว่างให้คนอื่นแล้ว (fix-19) ; ยังไม่มีใครเลือก + คนกลับมาครบ = ของเขาเหมือนเดิม
  if (have > need) {
    const spare = chairsText(item, spareChairs(item, p.chairs, need))
    return { text: spare ? `ใช้ ${need} ที่ · ที่นั่ง ${spare} ว่างให้คนอื่นนั่งได้` : `เลือกไว้เกิน ${have - need} ที่`, tone: 'warn' }
  }
  if (have < need) return { text: have === 0 ? 'ยังไม่เลือกที่นั่ง' : `ยังไม่เลือกที่นั่ง ${need - have} ที่`, tone: 'muted' }
  return null
}

/** ทำไมกลุ่มนี้ไม่ต้องใช้ที่นั่ง (partyNeed = 0) — ตรงกับข้อความของ seat_assign ใน fix-14 */
export function needZeroReason(p: SeatNeedInput, kidsTakeSeat: boolean): string {
  const arrived = (p.arrived_adults !== null && p.arrived_adults !== undefined) || (p.arrived_kids !== null && p.arrived_kids !== undefined)
  if (!arrived && p.rsvp === 'no') return 'ตอบไม่มา'
  if (!arrived && p.needs_review) return 'รอตรวจ'
  if (!kidsTakeSeat && partyNeed(p, true) > 0) return 'งานนี้เด็กไม่นับที่นั่ง'
  if (arrived) return 'มาถึงแล้ว 0 คน'
  return 'จำนวนคนเป็น 0'
}

/**
 * 09/12/2569 บอส: "เอาคนที่กดอยู่เข้าไปแทนได้ตามต้องการ" (การ์ดโต๊ะในหน้าต่างเลือกโต๊ะ → "ให้ … นั่งแทน")
 * เอา outId ออกจากโต๊ะ (ล้างที่นั่ง) + จัด ids ลงโต๊ะเดิมของเขา — moves[0] = คนที่ออก ส่งพร้อมกันครั้งเดียว
 * เก้าอี้: เริ่มที่เก้าอี้แรก (ตามเลขที่นั่ง) ของคนที่ออก ติดกันตามจำนวนคน คิดเหมือนเขาลุกแล้ว (withChairsFrom) ;
 * คนที่ออกไม่มีเก้าอี้ / โต๊ะไม่มีเลข = ระบบเลือกให้แบบเดิม (withSuggestedChairs)
 * rest = รายชื่อหลังคนนั้นลุก (ใช้นับที่นั่งขาด) ; ทำไม่ได้ (ไม่มีโต๊ะ / ไม่มีใครเข้าแทน) = null
 */
export function replaceMoves(
  doc: LayoutDoc | null | undefined,
  parties: readonly SeatParty[],
  outId: string,
  ids: readonly string[],
  kidsTakeSeat: boolean,
): { tableId: string; moves: AssignMove[]; mine: AssignMove[]; rest: SeatParty[] } | null {
  const out = parties.find(p => p.id === outId)
  const tableId = out?.table_id ?? null
  const inIds = ids.filter(id => id !== outId && parties.some(p => p.id === id))
  if (!out || !tableId || inIds.length === 0) return null
  const item = tableItemOf(doc, tableId)
  // เริ่มที่เก้าอี้ที่เขาใช้อยู่จริง (partyChairs — ตรงกับ "ที่นั่ง …" ที่การ์ดแสดง ; ตัวสำรองของเขาว่างให้คนอื่นอยู่แล้ว)
  const freed = item && hasSeatNumbers(item) ? partyChairs(item, out, kidsTakeSeat) : []
  const start = item && freed.length > 0 ? chairsInLabelOrder(item).find(k => freed.includes(k)) : undefined
  const rest = parties.map(p => (p.id === outId ? { ...p, table_id: null, chairs: null } : p))
  const base = inIds.map(id => ({ party_id: id, table_id: tableId }))
  const mine = start ? withChairsFrom(doc, rest, base, kidsTakeSeat, tableId, start) : withSuggestedChairs(doc, rest, base, kidsTakeSeat)
  return { tableId, moves: [{ party_id: outId, table_id: null, chairs: null }, ...mine], mine, rest }
}
