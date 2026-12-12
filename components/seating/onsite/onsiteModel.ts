// ===== ร้านผังงานแต่ง: ตัวคำนวณของหน้างาน/สรุป/พิมพ์ (ฟังก์ชันล้วน ไม่มี hook) =====
// - ตัวเลข "มาแล้ว / คาดว่า" คิดจากรายการแขกชุดเดียวกับที่หน้าจอแสดง → ผลรวมของทุกโต๊ะลงทะเบียน = ตัวเลขบนหัว
// - คาดว่ามา = จำนวนที่นั่งของกลุ่ม (partyNeed เด็กนับด้วย) ; กลุ่มที่ตอบไม่มาแต่มาจริง = นับตามที่มาจริง
import {
  partyNeed, tableCode, tablesOf,
  type LayoutDoc, type LayoutItem, type SeatParty, type SeatSide, type SeatTableFill,
} from '@/lib/seating'
import { seatNorm, seatSearchWords } from '@/lib/seatingSearch'

/** เรียงรหัสโต๊ะแบบตัวเลขธรรมชาติ (A2 ก่อน A10) */
export const codeCollator = new Intl.Collator('th', { numeric: true, sensitivity: 'base' })

/** โต๊ะทั้งหมดเรียงตามรหัส */
export function sortedTables(doc: Pick<LayoutDoc, 'items'> | null | undefined): LayoutItem[] {
  return tablesOf(doc).slice().sort((a, b) => codeCollator.compare(tableCode(a), tableCode(b)))
}

export function isCheckedIn(p: Pick<SeatParty, 'checked_in_at'>): boolean {
  return !!p.checked_in_at
}

/** จำนวนที่เชิญ/ตอบรับล่าสุด (ไม่รวมจำนวนมาจริง) — ใช้เติมช่องเช็คอิน */
export function expectedCounts(p: SeatParty): { adults: number; kids: number } {
  if (p.rsvp === 'yes' && p.rsvp_adults !== null) return { adults: p.rsvp_adults, kids: p.rsvp_kids ?? 0 }
  return { adults: p.adults, kids: p.kids }
}

/** จำนวนคนที่มาจริง (ยังไม่เช็คอิน = 0) */
export function arrivedPeople(p: SeatParty): number {
  if (!p.checked_in_at) return 0
  return Math.max(0, p.arrived_adults ?? 0) + Math.max(0, p.arrived_kids ?? 0)
}

/** คนที่คาดว่าจะมาของกลุ่มนี้ (ไม่มา/รอตรวจ = 0 ; มาจริงแล้วใช้ตัวเลขมาจริง) */
export function expectedPeople(p: SeatParty): number {
  return Math.max(partyNeed(p, true), arrivedPeople(p))
}

export interface SideCount { arrived: number; expected: number }
export interface OnsiteCounts {
  arrivedParties: number
  arrivedPeople: number
  arrivedAdults: number
  arrivedKids: number
  expectedParties: number
  expectedPeople: number
  sides: Record<SeatSide, SideCount>
  walkinParties: number
  walkinPeople: number
}

export function onsiteCounts(parties: readonly SeatParty[]): OnsiteCounts {
  const out: OnsiteCounts = {
    arrivedParties: 0, arrivedPeople: 0, arrivedAdults: 0, arrivedKids: 0, expectedParties: 0, expectedPeople: 0,
    sides: { groom: { arrived: 0, expected: 0 }, bride: { arrived: 0, expected: 0 }, both: { arrived: 0, expected: 0 } },
    walkinParties: 0, walkinPeople: 0,
  }
  for (const p of parties) {
    const exp = expectedPeople(p)
    const arr = arrivedPeople(p)
    if (exp > 0) out.expectedParties += 1
    out.expectedPeople += exp
    out.sides[p.side].expected += exp
    if (p.checked_in_at) {
      out.arrivedParties += 1
      out.arrivedPeople += arr
      out.arrivedAdults += Math.max(0, p.arrived_adults ?? 0)
      out.arrivedKids += Math.max(0, p.arrived_kids ?? 0)
      out.sides[p.side].arrived += arr
    }
    if (p.source === 'walkin') {
      out.walkinParties += 1
      out.walkinPeople += arr
    }
  }
  return out
}

/** คนที่มาแล้วต่อโต๊ะ: people = คนที่มาจริงทั้งหมด · used = ที่นั่งที่ใช้ (งานตั้ง "เด็กไม่นับที่นั่ง" = ผู้ใหญ่อย่างเดียว) */
export interface ArrivedAtTable { people: number; used: number }

/**
 * คนที่มาแล้วต่อโต๊ะ (tableId → { people, used })
 * 11/12/2569 เด็กไม่นับที่นั่ง (kids_take_seat ปิด) → ที่นั่งที่ใช้ = ผู้ใหญ่เท่านั้น ตรงกับ tableFills / "โต๊ะนี้ x/y" ในหน้าเช็คอิน
 *   (เดิมนับเด็กด้วย → กระดานขึ้น "เกิน" สีแดงทั้งที่โต๊ะพอดี)
 */
export function arrivedByTable(parties: readonly SeatParty[], kidsTakeSeat = true): Map<string, ArrivedAtTable> {
  const m = new Map<string, ArrivedAtTable>()
  for (const p of parties) {
    if (!p.table_id || !p.checked_in_at) continue
    const cur = m.get(p.table_id) ?? { people: 0, used: 0 }
    const used = Math.max(0, p.arrived_adults ?? 0) + (kidsTakeSeat ? Math.max(0, p.arrived_kids ?? 0) : 0)
    m.set(p.table_id, { people: cur.people + arrivedPeople(p), used: cur.used + used })
  }
  return m
}

/** คำค้นของแขก: ชื่อ/ชื่อเล่น/คนที่มาด้วย + ตัวเลขเบอร์โทร + รหัสโต๊ะ (พิมพ์ "A1" = ทุกกลุ่มที่โต๊ะ A1)
 *  11/12/2569 ไม่ตัดที่ 40 คำ (ค้นในเครื่อง) — กลุ่มใหญ่ที่ใส่ชื่อคนที่มาด้วยเกิน ~13 คน ยังหาคนท้ายๆ เจอ ไม่ต้องเพิ่ม walk-in ซ้ำ */
export function partyWordsMap(parties: readonly SeatParty[], tableCodes: ReadonlyMap<string, string>): Map<string, string[]> {
  const m = new Map<string, string[]>()
  for (const p of parties) {
    const words = seatSearchWords(p.name, p.nickname, p.members, Infinity)
    const digits = (p.phone ?? '').replace(/\D+/g, '')
    if (digits.length >= 4) words.push(digits)
    const code = p.table_id ? tableCodes.get(p.table_id) : undefined
    if (code) {
      const c = seatNorm(code)
      if (c) words.push(c)
    }
    m.set(p.id, words)
  }
  return m
}

export interface TableSuggestion { table: LayoutItem; code: string; free: number; reason: string }

/**
 * โต๊ะแนะนำสำหรับแขกไม่มีชื่อ (walk-in): ว่างพอ (free ≥ size) → มีกลุ่มเดียวกันนั่งอยู่ก่อน → ฝ่ายเดียวกัน → ว่างมากสุด
 * ไม่แนะนำโต๊ะบ่าวสาว (role head)
 */
export function suggestTables(
  doc: Pick<LayoutDoc, 'items'> | null | undefined,
  parties: readonly SeatParty[],
  fills: ReadonlyMap<string, SeatTableFill>,
  size: number,
  groupId: string | null,
  side: SeatSide,
  limit = 8,
): TableSuggestion[] {
  const groupTables = new Set<string>()
  const sideTables = new Set<string>()
  for (const p of parties) {
    if (!p.table_id || partyNeed(p, true) === 0) continue
    if (groupId && p.group_id === groupId) groupTables.add(p.table_id)
    if (side !== 'both' && p.side === side) sideTables.add(p.table_id)
  }
  const rows: (TableSuggestion & { rank: number })[] = []
  for (const t of tablesOf(doc)) {
    if (t.role === 'head') continue
    const f = fills.get(t.id)
    const free = f ? f.free : t.seats ?? 0
    if (free < Math.max(1, size)) continue
    const rank = groupTables.has(t.id) ? 0 : sideTables.has(t.id) ? 1 : 2
    const reason = rank === 0 ? 'กลุ่มเดียวกันนั่งอยู่' : rank === 1 ? 'ฝ่ายเดียวกัน' : ''
    rows.push({ table: t, code: tableCode(t), free, reason, rank })
  }
  rows.sort((a, b) => a.rank - b.rank || b.free - a.free || codeCollator.compare(a.code, b.code))
  return rows.slice(0, limit).map(r => ({ table: r.table, code: r.code, free: r.free, reason: r.reason }))
}

/**
 * 11/12/2569 รอให้ได้ข้อมูลที่โหลด "หลัง" เวลาที่เรียก (ใช้หลังถูกปฏิเสธว่าที่นั่งมีแขกเลือกไว้แล้ว)
 * - store.sync() คืนทันทีถ้ามีรอบอัปเดตวิ่งอยู่ (แค่จองรอบต่อไว้) — รอบที่วิ่งอยู่เริ่มก่อนถูกปฏิเสธ อาจยังไม่มีที่นั่งที่เครื่องอื่นเพิ่งเลือก
 * - เวลาอัปเดตที่เห็นอยู่หลังจาก sync() คืนแล้ว = เป็นรอบที่วิ่งค้างอยู่ก่อน → สั่ง sync อีกครั้งแล้วรอรอบถัดไปเสร็จ (เริ่มหลังถูกปฏิเสธแน่นอน)
 * - syncedAt = store.lastSyncAt ล่าสุด (อ่านผ่าน ref เพราะค่าใน closure ไม่เปลี่ยน)
 * คืน true = ได้ข้อมูลใหม่แล้ว ; false = หมดเวลา/อัปเดตไม่สำเร็จ (ไม่รอเกิน timeoutMs นอกจากรอบที่กำลังส่งอยู่)
 */
export async function waitFreshSync(o: {
  sync(): Promise<void>
  syncedAt(): number | null
  now(): number
  sleep(ms: number): Promise<void>
  timeoutMs?: number
  stepMs?: number
}): Promise<boolean> {
  const t0 = o.now()
  const until = t0 + (o.timeoutMs ?? 5000)
  const step = o.stepMs ?? 150
  const waitPast = async (after: number): Promise<number | null> => {
    for (;;) {
      const at = o.syncedAt()
      if (at !== null && at >= after) return at
      if (o.now() >= until) return null
      await o.sleep(step)
    }
  }
  await o.sync()
  const ret = o.now()
  const at = await waitPast(t0)
  if (at === null) return false
  if (at <= ret) return true
  await o.sync()
  return (await waitPast(at + 1)) !== null
}

/** ป้ายความต้องการพิเศษของกลุ่ม (ข้อความ ไม่ใช้สีอย่างเดียว) */
export function partyFlags(p: SeatParty): string[] {
  const out: string[] = []
  if (p.vip) out.push('VIP')
  if (p.no_pork) out.push('ไม่ทานหมู')
  if (p.vegetarian) out.push('มังสวิรัติ')
  if (p.allergy) out.push(`แพ้: ${p.allergy}`)
  if (p.high_chair > 0) out.push(`เก้าอี้เด็ก ${p.high_chair}`)
  if (p.wheelchair) out.push('วีลแชร์')
  return out
}

/** "3 (เด็ก 1)" */
export function sizeText(adults: number, kids: number): string {
  const total = adults + kids
  return kids > 0 ? `${total} (เด็ก ${kids})` : String(total)
}

/** ชื่อที่ใช้เรียกบนป้าย: "ชื่อ (ชื่อเล่น)" */
export function displayName(p: Pick<SeatParty, 'name' | 'nickname'>): string {
  return p.nickname ? `${p.name} (${p.nickname})` : p.name
}

const DESK_KEY = 'seat-desk'
/** ชื่อจุดลงทะเบียนของเครื่องนี้ (จำไว้ในเครื่อง เช่น "ฝั่งเจ้าบ่าว") */
export function readDeskName(): string {
  try {
    return typeof window === 'undefined' ? '' : (window.localStorage.getItem(DESK_KEY) ?? '').slice(0, 40)
  } catch {
    return ''
  }
}
export function saveDeskName(v: string): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(DESK_KEY, v.trim().slice(0, 40))
  } catch {
    // โหมดส่วนตัวของ Safari เก็บไม่ได้ — ใช้ค่าในหน้าแทน
  }
}
