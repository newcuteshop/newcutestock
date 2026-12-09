// ===== ร้านผังงานแต่ง: เสนอเก้าอี้ให้แขกที่ย้ายลงโต๊ะที่มีเลขที่นั่ง (fix-14) =====
// ใช้ตอนลาก/แตะจัดโต๊ะ · จัดทั้งกลุ่ม · ให้ระบบจัดให้ · ย้ายโต๊ะหน้างาน — ฟังก์ชันล้วน (ไม่มี React)
// - โต๊ะปลายทางที่เปิดเลขที่นั่ง: กันเก้าอี้ของแขกที่นั่งอยู่แล้ว (และไม่ได้ย้ายออก) → แขกที่ย้ายเข้าได้เก้าอี้ติดกันตามลำดับ
// - ย้ายภายในโต๊ะเดิม / โต๊ะไม่มีเลขที่นั่ง / เอาออกจากโต๊ะ = ไม่แตะ (เซิร์ฟเวอร์ล้างที่นั่งเองเมื่อเปลี่ยนโต๊ะ)
// - เก้าอี้ของกลุ่มที่ไม่ต้องใช้ที่นั่งแล้ว (ตอบไม่มา/รอตรวจ/เด็กไม่นับ) = ว่าง — เซิร์ฟเวอร์คืนเก้าอี้ตัวที่ถูกเลือกให้เอง
// - 09/12/2569 แตะเก้าอี้ว่างในผัง 3 มิติของหน้าต่างเลือกโต๊ะ = withChairsFrom (เริ่มที่เก้าอี้ที่แตะ)
import type { LayoutDoc, LayoutItem, SeatNeedInput, SeatParty } from '@/lib/seating'
import { partyNeed } from '@/lib/seating'
import { chairsText, hasSeatNumbers, planChairs, seatLabel, suggestChairsFrom, validChairs } from '@/lib/seatingChairs'
import type { AssignMove } from './useAssign'

export function tableItemOf(doc: LayoutDoc | null | undefined, tableId: string | null | undefined): LayoutItem | null {
  if (!doc || !tableId) return null
  return doc.items.find(i => i.id === tableId && i.type === 'table') ?? null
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
      if (p.table_id === tid && !moving.has(p.id) && partyNeed(p, kidsTakeSeat) > 0) rows.push({ id: p.id, need: 0, chairs: p.chairs, keep: true })
    }
    const incoming = out.filter(m => m.table_id === tid && (byId.get(m.party_id)?.table_id ?? null) !== tid && m.chairs === undefined)
    // แขกที่ย้ายภายในโต๊ะเดิม (อยู่ใน moves แต่ไม่เปลี่ยนโต๊ะ) ยังนั่งเก้าอี้เดิม
    for (const m of out) {
      const p = byId.get(m.party_id)
      if (m.table_id === tid && p && p.table_id === tid && partyNeed(p, kidsTakeSeat) > 0) rows.push({ id: p.id, need: 0, chairs: m.chairs === undefined ? p.chairs : m.chairs, keep: true })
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
    if (p.table_id === tableId && !moving.has(p.id) && partyNeed(p, kidsTakeSeat) > 0) for (const k of validChairs(item, p.chairs)) taken.add(k)
  }
  const incoming = out.filter(m => m.table_id === tableId && m.chairs === undefined)
  const needs = incoming.map(m => { const p = byId.get(m.party_id); return p ? partyNeed(p, kidsTakeSeat) : 0 })
  const pick = suggestChairsFrom(item, taken, startKey, needs.reduce((s, n) => s + n, 0))
  let k = 0
  incoming.forEach((m, i) => {
    if (needs[i] <= 0) return
    m.chairs = pick.slice(k, k + needs[i])
    k += needs[i]
  })
  return out
}

/** ข้อความที่นั่งของแขก ("5–8") — ไม่มี = '' */
export function seatTextOf(doc: LayoutDoc | null | undefined, p: Pick<SeatParty, 'table_id' | 'chairs'>): string {
  return chairsText(tableItemOf(doc, p.table_id), p.chairs)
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
  if (have > need) return { text: `เลือกไว้เกิน ${have - need} ที่`, tone: 'warn' }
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
