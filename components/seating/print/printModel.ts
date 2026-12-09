// ===== ร้านผังงานแต่ง: ข้อมูลสำหรับเอกสารพิมพ์ (ฟังก์ชันล้วน) =====
import { partyNeed, tableCode, tableTitle, type LayoutItem, type SeatNeedInput, type SeatEvent, type SeatGroup, type SeatParty, type SeatSide } from '@/lib/seating'
import { byFileOrder, seatClean, thaiCollator } from '@/lib/seatingSearch'
import { zoneOf } from '@/lib/seatingGeo'
import { chairsText, heldChairs, seatLabel, seatLabelCompare } from '@/lib/seatingChairs'
import { codeCollator, sortedTables } from '@/components/seating/onsite/onsiteModel'

export type SideFilter = 'all' | SeatSide

export const SIDE_FILTER_LABEL: Record<SideFilter, string> = {
  all: 'ทุกฝ่าย', groom: 'ฝ่ายเจ้าบ่าว', bride: 'ฝ่ายเจ้าสาว', both: 'ทั้งสองฝ่าย',
}

/** ชื่อสำหรับเรียง ก–ฮ (ตัดคำนำหน้า เช่น คุณ/นาย ออก) */
export function sortKey(p: Pick<SeatParty, 'name'>): string {
  return seatClean(p.name) || p.name.toLowerCase()
}

/** เรียงตามไฟล์รายชื่อ (ใช้กับเอกสารพิมพ์ทุกชิ้น ยกเว้นบอร์ด ก–ฮ) */
export const byFile = byFileOrder

export function byThaiName(a: SeatParty, b: SeatParty): number {
  return thaiCollator.compare(sortKey(a), sortKey(b)) || thaiCollator.compare(a.name, b.name)
}

const LEAD_VOWEL = /^[เแโใไ]/
/** ตัวอักษรหัวหมวดของบอร์ด ก–ฮ: พยัญชนะตัวแรก (ข้ามสระหน้า เ แ โ ใ ไ) ; ภาษาอังกฤษ = ตัวพิมพ์ใหญ่ ; อื่นๆ = # */
export function letterOf(p: Pick<SeatParty, 'name'>): string {
  const k = sortKey(p).replace(LEAD_VOWEL, '')
  const ch = Array.from(k)[0] ?? ''
  if (/[ก-ฮ]/.test(ch)) return ch
  if (/[a-z]/i.test(ch)) return ch.toUpperCase()
  return '#'
}

export function sideOk(p: SeatParty, f: SideFilter): boolean {
  return f === 'all' || p.side === f
}

/** แขกที่จะมา (ไม่รวม ไม่มา/รอตรวจ) */
export function comingParties(parties: readonly SeatParty[]): SeatParty[] {
  return parties.filter(p => !p.needs_review && p.rsvp !== 'no')
}

export interface TableInfo { table: LayoutItem; code: string; title: string; zone: string }

/** โต๊ะทั้งหมดเรียงรหัส + โซน (ชื่อโซน/อาคารที่ครอบโต๊ะ) */
export function tableInfos(event: SeatEvent): TableInfo[] {
  const items = event.layout.items
  return sortedTables(event.layout).map(t => {
    const z = zoneOf(t, items)
    return { table: t, code: tableCode(t), title: tableTitle(t), zone: z ? (z.label || z.name || '').trim() : '' }
  })
}

/**
 * โต๊ะที่พิมพ์ป้ายเลขโต๊ะได้ = มีรหัสหรือชื่อ (tableCode ใช้ชื่อแทนเมื่อไม่มีเลข)
 * ไม่มีทั้งคู่ (เช่น โต๊ะยาว 18 ที่ของงานจริง) = ป้ายขึ้น "-" ตัวใหญ่เหมือนแถบดำ เปลืองกระดาษ/งงหน้างาน → ไม่พิมพ์
 */
export function signTables(tables: readonly TableInfo[]): TableInfo[] {
  return tables.filter(t => t.code.trim() !== '')
}

/** ชื่อกลุ่มจาก id */
export function groupNameMap(groups: readonly SeatGroup[]): Map<string, string> {
  return new Map(groups.map(g => [g.id, g.name]))
}

/** ชื่อสั้นสำหรับใต้โต๊ะในแปลน: ชื่อเล่น หรือคำแรกของชื่อ (ตัดคำนำหน้า) */
export function shortName(p: Pick<SeatParty, 'name' | 'nickname'>): string {
  if (p.nickname && p.nickname.trim()) return p.nickname.trim()
  const t = p.name.trim().replace(/^(นางสาว|นาง|นาย|น\.ส\.|นส\.|คุณ|ดร\.|mrs\.?|mr\.?|ms\.?|miss)\s*/i, '')
  return (t.split(/\s+/)[0] ?? '') || p.name.trim()
}

/**
 * เลขที่นั่งของแขก ("5–8") จากโต๊ะของเขา (fix-14) — ไม่มี = ''
 * 09/12/2569 เฉพาะเก้าอี้ที่ใช้อยู่จริงตามจำนวนคนตอนนี้ (heldChairs — ตัวที่เกิน = ว่างให้คนอื่น fix-19)
 */
export function partySeatText(table: LayoutItem | null | undefined, p: Pick<SeatParty, 'chairs'> & SeatNeedInput, kts: boolean): string {
  return chairsText(table, heldChairs(table, p.chairs, partyNeed(p, kts)))
}

/** เลขที่นั่งน้อยสุดของแขก (เรียงตามที่นั่ง) — ไม่มี = null */
export function lowestSeat(table: LayoutItem | null | undefined, p: Pick<SeatParty, 'chairs'> & SeatNeedInput, kts: boolean): string | null {
  let best: string | null = null
  for (const k of heldChairs(table, p.chairs, partyNeed(p, kts))) {
    const l = seatLabel(table, k)
    if (l !== null && (best === null || seatLabelCompare(l, best) < 0)) best = l
  }
  return best
}

/** ในโต๊ะเดียวกัน: เรียงตามเลขที่นั่งน้อยสุด (คนที่ยังไม่เลือกที่นั่งไว้ท้าย) แล้วตามชื่อ */
export function bySeatThenName(table: LayoutItem | null | undefined, kts: boolean): (a: SeatParty, b: SeatParty) => number {
  return (a, b) => {
    const la = lowestSeat(table, a, kts)
    const lb = lowestSeat(table, b, kts)
    if (la !== null && lb !== null) return seatLabelCompare(la, lb) || byFileOrder(a, b)
    if (la !== null) return -1
    if (lb !== null) return 1
    return byFileOrder(a, b)
  }
}

export { codeCollator }
