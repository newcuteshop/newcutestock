// ===== ร้านผังงานแต่ง: ข้อมูลสำหรับเอกสารพิมพ์ (ฟังก์ชันล้วน) =====
import { partyNeed, tableCode, tableTitle, type LayoutItem, type SeatNeedInput, type SeatEvent, type SeatGroup, type SeatParty, type SeatSide, type SeatTableShape } from '@/lib/seating'
import { partyChairs, tableSeatExtras, tableSeatMarks, type SeatExtra } from '@/components/seating/guests/chairMoves'
import { byFileOrder, seatClean, thaiCollator } from '@/lib/seatingSearch'
import { zoneOf } from '@/lib/seatingGeo'
import { chairsText, heldChairs, seatLabel, seatLabelCompare } from '@/lib/seatingChairs'
import { codeCollator, sortedTables } from '@/components/seating/onsite/onsiteModel'

export type SideFilter = 'all' | SeatSide

export const SIDE_FILTER_LABEL: Record<SideFilter, string> = {
  all: 'ทุกฝ่าย', groom: 'ฝ่ายเจ้าบ่าว', bride: 'ฝ่ายเจ้าสาว', both: 'ทั้งสองฝ่าย',
}

// 12/12/2569 (ผลตรวจรอบ 3) เครื่องหมายนำหน้าชื่อ เช่น "แขกพิเศษ" ในเครื่องหมายคำพูด / (ครอบครัว) …
//   ตัวเรียงภาษาไทยข้ามเครื่องหมายไปเรียงตามตัวอักษร แต่หัวหมวดเดิมได้ "#" → บอร์ด ก–ฮ มีหัว "#" ซ้ำกลางหมวด ข/ค
//   ตอนนี้ตัดเครื่องหมายนำหน้าออกจากคีย์ที่ใช้ทั้ง "เรียง" และ "หัวหมวด" (คีย์เดียวกัน = หัวหมวดตรงกับที่ชื่ออยู่เสมอ)
const LEAD_MARK_RE = /^[^0-9A-Za-zÀ-ɏก-๛]+/

/** ชื่อสำหรับเรียง ก–ฮ (ตัดคำนำหน้า เช่น คุณ/นาย ออก + เครื่องหมายนำหน้า เช่น " ( [) */
export function sortKey(p: Pick<SeatParty, 'name'>): string {
  return (seatClean(p.name) || p.name.toLowerCase()).replace(LEAD_MARK_RE, '')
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

/**
 * แขกที่จะมา (ไม่รวม ไม่มา/รอตรวจ)
 * 11/12/2569 เช็คอินแล้ว = มาจริง แม้ตอบไม่มา/รอตรวจ (มาหน้างานแล้วจัดโต๊ะให้) → มีการ์ดชื่อ/อยู่บนบอร์ด/ชื่อในแปลน
 * เหมือนใบสรุปต่อโต๊ะ (เดิมหายจากเอกสารพิมพ์ทั้งที่นั่งโต๊ะอยู่) ; คนที่ยังไม่เช็คอิน = กติกาเดิมทุกอย่าง
 */
export function comingParties(parties: readonly SeatParty[]): SeatParty[] {
  return parties.filter(p => !!p.checked_in_at || (!p.needs_review && p.rsvp !== 'no'))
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

/** 11/12/2569 ชื่อทรงโต๊ะ (ชุดเดียวกับ SHAPE_TH ใน lib/seatingMerge.ts) */
const PRINT_SHAPE_TH: Record<SeatTableShape, string> = { round: 'โต๊ะกลม', rect: 'โต๊ะยาว', square: 'โต๊ะเหลี่ยม' }

/**
 * 11/12/2569 ป้ายโต๊ะในเอกสารพิมพ์ (การ์ดชื่อ/บอร์ด/รายชื่อลงทะเบียน/ใบสรุปต่อโต๊ะ) = รหัสโต๊ะ (หรือชื่อเมื่อไม่มีเลข)
 * ไม่มีทั้งเลขและชื่อ (เช่น โต๊ะยาว 18 ที่ของงานจริง) เดิมพิมพ์ว่าง ("โต๊ะ · ที่นั่ง 1–2") แขกไม่รู้ว่าต้องไปโต๊ะไหน
 * → "โต๊ะยาว 18 ที่ (ไม่มีเลข)" ; ไม่เปลี่ยน TableInfo.code (ป้ายเลขโต๊ะ/การเรียงโต๊ะใช้ค่าเดิม)
 */
export function printCode(t: Pick<TableInfo, 'code' | 'table'>): string {
  if (t.code.trim()) return t.code
  const shape = PRINT_SHAPE_TH[t.table.shape ?? 'round'] ?? 'โต๊ะ'
  const seats = t.table.seats ? ` ${t.table.seats} ที่` : ''
  return `${shape}${seats} (ไม่มีเลข)`
}

/** 11/12/2569 "โต๊ะ A1" ; ป้ายที่ขึ้นต้นด้วย "โต๊ะ" อยู่แล้ว (โต๊ะไม่มีเลข / ชื่อโต๊ะ เช่น โต๊ะประธาน) ไม่ใส่คำว่าโต๊ะซ้ำ */
export function tableWord(code: string): string {
  return code.startsWith('โต๊ะ') ? code : `โต๊ะ ${code}`
}

/**
 * 11/12/2569 คนที่ไม่มีเก้าอี้ในผังของโต๊ะที่มีเลขที่นั่ง (ใบสรุปต่อโต๊ะ) — กติกาเดียวกับหน้าต่างเลือกโต๊ะ (chairMoves.tableSeatExtras)
 * full = เก้าอี้ของโต๊ะมีคนนั่งครบแล้ว → นั่ง "เก้าอี้เสริม" (จัดเกินที่นั่ง) ; ยังมีเก้าอี้ว่าง → "ยังไม่ระบุที่นั่ง"
 * ps = แขกที่โต๊ะนี้ ; ชื่อที่คืน = ชื่อเล่น หรือชื่อ
 */
export function sheetSeatExtras(table: LayoutItem, ps: readonly SeatParty[], kts: boolean): SeatExtra[] {
  const chairs = new Map<string, SeatParty>()
  for (const p of ps) {
    if (p.table_id !== table.id || partyNeed(p, kts) <= 0) continue
    for (const k of partyChairs(table, p, kts)) if (!chairs.has(k)) chairs.set(k, p)
  }
  const names = new Map(ps.map(p => [p.id, p.nickname || p.name]))
  const marks = tableSeatMarks(table, chairs, ps, kts, names)
  return tableSeatExtras(marks, ps, table.id, table.seats ?? 0, kts, names)
}

/** 11/12/2569 จำนวนคนที่เกินที่นั่งของโต๊ะ (ผลรวม partyNeed − ที่นั่ง ; ไม่เกิน = 0) — นับแบบเดียวกับสี "เกิน" ของแปลน (tableFills) */
export function overSeats(table: LayoutItem, ps: readonly SeatParty[], kts: boolean): number {
  let need = 0
  for (const p of ps) if (p.table_id === table.id) need += partyNeed(p, kts)
  return Math.max(0, need - (table.seats ?? 0))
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
