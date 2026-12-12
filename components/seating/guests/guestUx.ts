// ===== ร้านผังงานแต่ง (แท็บแขก): สีสถานะชุดเดียว · ตัวกรองแบบกลุ่ม · นับเป็นคน · โต๊ะแนะนำ · โซนโต๊ะ · ย้อนกลับ =====
// บอสสั่ง 08/12/2569: "ต้องทำฟังชันนี้ใหม่ … ลองเพิ่มสีสันที่แตกต่างกันมากขึ้น การจัดแขกลงโต๊ะต้องง่ายและสะดวก สถานะต่างๆ ชัดเจนไม่ งง และลายตา"
// - สีมาคู่กับข้อความ/ไอคอนเสมอ (ไม่ใช้สีอย่างเดียว) ; พื้นอ่อน + ตัวอักษร/ไอคอนเข้ม ; ป้ายทุกชนิดสูงเท่ากัน
// - นับเป็น "คน" ทุกที่ (กติกาบอส 07/12/2569) — แถวเรียกว่า "รายชื่อ" (รายชื่อหนึ่งมีหลายคนได้)
// - รายชื่อรอตรวจ: ไม่อยู่ในรายการ/ตัวเลขใด ยกเว้นตัวกรอง "รอตรวจ" (มีกล่องรอตรวจแยกด้านบนอยู่แล้ว)
//   → ตัวเลขบนการ์ดสรุป = ตัวเลขในชิปตัวกรอง = จำนวนในรายการเสมอ
// - 11/12/2569 เช็คอินแล้ว = นั่งโต๊ะจริง (partyNeed นับที่นั่งแล้ว) แม้เคยตอบไม่มา/ยังรอตรวจ → อยู่ในคิว "ยังไม่มีโต๊ะ" ตัวเลข
//   และรายชื่อเพิ่มลงโต๊ะเหมือนแขกปกติ (seatEligible) ; รายชื่อที่ยังไม่มาถึง = กติกาเดิมทุกอย่าง
// ไฟล์นี้ไม่มี import ตอนรัน (import type เท่านั้น) — Node โหลดตรงในชุดทดสอบ tools/seat-tests/guestux.test.mjs
// อยู่ใน components/ (ไม่ใช่ lib/) เพราะมีชื่อคลาส Tailwind — tailwind.config สแกนเฉพาะ app/ components/
import type { SeatParty, SeatRsvp, SeatSide } from '@/lib/seating'

// ---------------------------------------------------------------------------
// ชุดสี (tone) — ใช้ร่วมกันทุกจุด: ป้ายในแถว · ชิปตัวกรอง · การ์ดสรุป · หน้าจัดที่นั่ง
// chip = ป้ายปกติ · on = ตัวกรอง/การ์ดที่เลือกอยู่ (พื้นเข้มขึ้น + ขอบสีเข้ม 2 ชั้น) · dot = จุด/แถบสี · text = ตัวอักษร/ไอคอนบนพื้นขาว
// ---------------------------------------------------------------------------
export type ToneKey =
  | 'yes' | 'no' | 'pending' | 'groom' | 'bride' | 'both' | 'checked' | 'review' | 'dup'
  | 'unseated' | 'seated' | 'prioA' | 'prioB' | 'prioC' | 'vip' | 'neutral'

export interface Tone { chip: string; on: string; dot: string; text: string }

export const TONE: Readonly<Record<ToneKey, Tone>> = {
  // ตอบรับ: มา = เขียว ✓ · ไม่มา = แดง ✕ · ยังไม่ตอบ/ยังไม่แน่ใจ = อำพัน ?
  yes: { chip: 'bg-green-50 text-green-800 border-green-200', on: 'bg-green-100 text-green-900 border-green-700 ring-1 ring-green-700', dot: 'bg-green-600', text: 'text-green-700' },
  no: { chip: 'bg-red-50 text-red-700 border-red-200', on: 'bg-red-100 text-red-800 border-red-700 ring-1 ring-red-700', dot: 'bg-red-600', text: 'text-red-700' },
  pending: { chip: 'bg-amber-50 text-amber-800 border-amber-200', on: 'bg-amber-100 text-amber-900 border-amber-700 ring-1 ring-amber-700', dot: 'bg-amber-500', text: 'text-amber-700' },
  // ฝ่าย: เจ้าบ่าว = น้ำเงิน · เจ้าสาว = ชมพู · ทั้งสองฝ่าย = เทา
  groom: { chip: 'bg-blue-50 text-blue-800 border-blue-200', on: 'bg-blue-100 text-blue-900 border-blue-700 ring-1 ring-blue-700', dot: 'bg-blue-600', text: 'text-blue-700' },
  bride: { chip: 'bg-pink-50 text-pink-800 border-pink-200', on: 'bg-pink-100 text-pink-900 border-pink-700 ring-1 ring-pink-700', dot: 'bg-pink-600', text: 'text-pink-700' },
  both: { chip: 'bg-gray-100 text-gray-700 border-gray-200', on: 'bg-gray-200 text-gray-900 border-gray-700 ring-1 ring-gray-700', dot: 'bg-gray-500', text: 'text-gray-700' },
  // เช็คอินแล้ว = ฟ้าอมเขียว · รอตรวจ = ม่วง · ชื่อซ้ำ = ส้ม (เตือน)
  checked: { chip: 'bg-teal-50 text-teal-800 border-teal-200', on: 'bg-teal-100 text-teal-900 border-teal-700 ring-1 ring-teal-700', dot: 'bg-teal-600', text: 'text-teal-700' },
  review: { chip: 'bg-violet-50 text-violet-800 border-violet-200', on: 'bg-violet-100 text-violet-900 border-violet-700 ring-1 ring-violet-700', dot: 'bg-violet-600', text: 'text-violet-700' },
  dup: { chip: 'bg-orange-50 text-orange-800 border-orange-200', on: 'bg-orange-100 text-orange-900 border-orange-700 ring-1 ring-orange-700', dot: 'bg-orange-500', text: 'text-orange-700' },
  // โต๊ะ: ยังไม่มีโต๊ะ = ส้ม (ต้องทำ) · มีโต๊ะแล้ว = สีโซนของโต๊ะในแถว / สีร้านในตัวกรอง
  unseated: { chip: 'bg-orange-50 text-orange-800 border-orange-300', on: 'bg-orange-100 text-orange-900 border-orange-700 ring-1 ring-orange-700', dot: 'bg-orange-500', text: 'text-orange-700' },
  seated: { chip: 'bg-brand-50 text-brand-800 border-brand-200', on: 'bg-brand-100 text-brand-900 border-brand-700 ring-1 ring-brand-700', dot: 'bg-brand-500', text: 'text-brand-700' },
  // ความสำคัญ A/B/C: ความเข้มต่างกัน + ตัวอักษรในป้าย (A ทึบเข้ม · B อ่อน · C ขาวขอบเทา)
  prioA: { chip: 'bg-brand-700 text-white border-brand-700', on: 'bg-brand-700 text-white border-brand-900 ring-1 ring-brand-900', dot: 'bg-brand-700', text: 'text-brand-800' },
  prioB: { chip: 'bg-brand-100 text-brand-800 border-brand-300', on: 'bg-brand-200 text-brand-900 border-brand-700 ring-1 ring-brand-700', dot: 'bg-brand-300', text: 'text-brand-800' },
  prioC: { chip: 'bg-white text-gray-600 border-gray-300', on: 'bg-gray-100 text-gray-900 border-gray-700 ring-1 ring-gray-700', dot: 'bg-gray-300', text: 'text-gray-600' },
  vip: { chip: 'bg-brand-100 text-brand-700 border-brand-200', on: 'bg-brand-200 text-brand-900 border-brand-700 ring-1 ring-brand-700', dot: 'bg-brand-400', text: 'text-brand-700' },
  neutral: { chip: 'bg-gray-100 text-gray-700 border-gray-200', on: 'bg-gray-200 text-gray-900 border-gray-700 ring-1 ring-gray-700', dot: 'bg-gray-400', text: 'text-gray-700' },
}

export function rsvpTone(r: SeatRsvp): ToneKey {
  return r === 'yes' ? 'yes' : r === 'no' ? 'no' : 'pending'
}

export function sideTone(s: SeatSide): ToneKey {
  return s === 'groom' ? 'groom' : s === 'bride' ? 'bride' : 'both'
}

/** ชื่อฝ่ายแบบสั้น (ในแถว/ชิป) */
export const SIDE_SHORT: Readonly<Record<SeatSide, string>> = { groom: 'เจ้าบ่าว', bride: 'เจ้าสาว', both: 'ทั้งสองฝ่าย' }

export function prioTone(p: string | null | undefined): ToneKey {
  return p === 'A' ? 'prioA' : p === 'B' ? 'prioB' : 'prioC'
}

// ---------------------------------------------------------------------------
// ความสำคัญจากหมายเหตุ (นำเข้าจากไฟล์รายชื่อ: "ความสำคัญ A · โต๊ะในไฟล์ A21")
// ---------------------------------------------------------------------------
const PRIO_RE = /ความสำคัญ\s*[:：]?\s*([A-Za-z])(?![A-Za-z0-9])/
const PRIO_RE_G = /ความสำคัญ\s*[:：]?\s*[A-Za-z](?![A-Za-z0-9])/g

/** อักษรความสำคัญ (ตัวใหญ่) จากหมายเหตุ ; ไม่มี = null */
export function notePriority(note: string | null | undefined): string | null {
  const m = PRIO_RE.exec(String(note ?? ''))
  return m ? m[1].toUpperCase() : null
}

/** หมายเหตุที่ตัด "ความสำคัญ X" ออก (แสดงเป็นป้ายแล้ว) — ตัวคั่น · ที่ค้างหัว/ท้ายถูกตัดด้วย */
export function noteWithoutPriority(note: string | null | undefined): string {
  const s = String(note ?? '')
  if (!PRIO_RE.test(s)) return s.trim()
  return s
    .replace(PRIO_RE_G, '\u0000')
    .replace(/\s*[·•|,;]?\s*\u0000\s*[·•|,;]?\s*/g, ' · ')
    .replace(/^\s*·\s*|\s*·\s*$/g, '')
    .trim()
}

/** อักษรความสำคัญที่ปุ่ม "ตั้งความสำคัญ" ให้เลือก (09/12/2569 — บอสใช้ A–D) */
export const PRIO_LETTERS = ['A', 'B', 'C', 'D'] as const

/**
 * 09/12/2569 ปุ่มตั้งความสำคัญ: หมายเหตุใหม่ที่มีความสำคัญ letter (null = เอาออก) — ความสำคัญเดิมทุกตัวถูกแทนที่
 * หมายเหตุส่วนอื่นอยู่ครบ (ตัดแบบเดียวกับ noteWithoutPriority) ; ความสำคัญอยู่หน้าสุดคั่นด้วย " · " ; ว่าง = null
 * ต้องได้ผลเดียวกับ seat_bulk_update_parties {"priority": …} (supabase-fix-17) — ชุดทดสอบร่วม seat-prio-vectors.json
 */
export function setNotePriority(note: string | null | undefined, letter: string | null): string | null {
  const rest = noteWithoutPriority(note)
  const L = String(letter ?? '').trim().toUpperCase()
  const out = (L ? 'ความสำคัญ ' + L : '') + (L && rest ? ' · ' : '') + rest
  return out === '' ? null : out
}

// ---------------------------------------------------------------------------
// จำนวนคน (ตัวเลขที่รู้ล่าสุด: มาจริง > ตอบรับ > เชิญ) — กติกาเดียวกับ partyCounts เดิม / RsvpSummary
// ---------------------------------------------------------------------------
type CountRow = Pick<SeatParty, 'rsvp' | 'adults' | 'kids' | 'rsvp_adults' | 'rsvp_kids' | 'arrived_adults' | 'arrived_kids'>

/** [ผู้ใหญ่, เด็ก] */
export function peopleCounts(p: CountRow): [number, number] {
  if (p.arrived_adults !== null || p.arrived_kids !== null) return [p.arrived_adults ?? 0, p.arrived_kids ?? 0]
  if (p.rsvp === 'yes' && p.rsvp_adults !== null) return [p.rsvp_adults, p.rsvp_kids ?? 0]
  return [p.adults, p.kids]
}

export function peopleOf(p: CountRow): number {
  const [a, k] = peopleCounts(p)
  return a + k
}

/** "12 รายชื่อ · 15 คน" */
export function countText(rows: number, people: number): string {
  return `${rows} รายชื่อ · ${people} คน`
}

// ---------------------------------------------------------------------------
// 11/12/2569 แขกที่ต้องใช้ที่นั่ง — กติกาเดียวกับ partyNeed (lib/seating.ts) / seat_party_need ในฐานข้อมูล
// ตอบไม่มา/รอตรวจ แต่เช็คอินแล้ว (มีตัวเลขมาจริง) = นั่งโต๊ะจริง ต้องจัดโต๊ะให้ ; ยังไม่มาถึง = กติกาเดิม
// ---------------------------------------------------------------------------
export type SeatEligibleRow = Pick<SeatParty, 'needs_review' | 'rsvp'>
  & Partial<Pick<SeatParty, 'arrived_adults' | 'arrived_kids'>>

/** เช็คอินแล้ว: มีตัวเลขมาจริงช่องใดช่องหนึ่ง (seat_checkin ตั้ง checked_in_at พร้อม arrived_* เสมอ) */
export function hasArrived(p: Partial<Pick<SeatParty, 'arrived_adults' | 'arrived_kids'>>): boolean {
  return (p.arrived_adults !== null && p.arrived_adults !== undefined) || (p.arrived_kids !== null && p.arrived_kids !== undefined)
}

/** ต้องมีที่นั่ง (มีโต๊ะหรือยังก็ได้): เช็คอินแล้ว หรือ ไม่รอตรวจและไม่ได้ตอบไม่มา */
export function seatEligible(p: SeatEligibleRow): boolean {
  return hasArrived(p) || (!p.needs_review && p.rsvp !== 'no')
}

type StatRow = CountRow & Pick<SeatParty, 'needs_review' | 'no_pork' | 'vegetarian' | 'table_id'>

/** ตัวเลขสรุปหัวแท็บ (นับเฉพาะแขกที่ไม่รอตรวจ ; ไม่ทานหมู/มังสวิรัติ/ผู้ใหญ่/เด็ก ไม่นับที่ตอบไม่มา — ยกเว้นเช็คอินแล้ว) — ย้ายมาจาก RsvpSummary */
export function rsvpCounts(parties: readonly StatRow[]) {
  const c = {
    rows: 0, total: 0, people: 0, adults: 0, kids: 0,
    yes: 0, no: 0, pending: 0, maybe: 0, noPork: 0, veg: 0, review: 0, assigned: 0,
    /** 11/12/2569 คนที่ตอบไม่มาแต่เช็คอินแล้ว — อยู่ทั้งในช่อง "ไม่มา" และใน people (บอกไว้ที่การ์ด ให้ตัวเลขบวกลบกันลงตัว) */
    noArrived: 0,
  }
  for (const p of parties) {
    // 11/12/2569 รอตรวจที่เช็คอินแล้ว = นั่งโต๊ะจริง → นับในช่องรอตรวจ + นับเหมือนแขกปกติด้วย (ตรงกับรายการ/ชิป)
    if (p.needs_review) { c.review++; if (!hasArrived(p)) continue }
    const [a, k] = peopleCounts(p)
    const n = a + k
    c.rows++
    c.total += n
    if (p.rsvp === 'yes') c.yes += n
    else if (p.rsvp === 'no') c.no += n
    else if (p.rsvp === 'maybe') c.maybe += n
    else c.pending += n
    // ตอบไม่มาแต่เช็คอินแล้ว = มาจริง → นับคน/อาหาร/มีโต๊ะ ตามปกติ
    if (!seatEligible(p)) continue
    c.adults += a
    c.kids += k
    c.people += n
    if (p.rsvp === 'no') c.noArrived += n
    if (p.no_pork) c.noPork += n
    if (p.vegetarian) c.veg += n
    if (p.table_id) c.assigned += n
  }
  return c
}

// ---------------------------------------------------------------------------
// ตัวกรองแบบกลุ่ม: เลือกได้ 1 ค่าต่อกลุ่ม · ทุกกลุ่มต้องตรงพร้อมกัน (AND)
// ตัวเลขในชิป = จำนวนคนเมื่อเลือกชิปนั้น (กลุ่มอื่นคงตามที่เลือกอยู่) — ไม่ขึ้นกับคำค้นหา
// ---------------------------------------------------------------------------
export type RsvpFacet = 'all' | 'yes' | 'no' | 'pending'
export type TableFacet = 'all' | 'unseated' | 'seated'
export type SideFacet = 'all' | SeatSide
export type OtherFacet = 'none' | 'dup' | 'review' | 'checked' | 'vip' | 'no_pork' | 'veg' | 'kids'
export interface GuestFacets {
  rsvp: RsvpFacet
  table: TableFacet
  side: SideFacet
  /** 'all' | 'none' (ไม่มีกลุ่ม) | id ของกลุ่ม */
  group: string
  /** 'all' | 'none' (ไม่ระบุ) | อักษรความสำคัญ */
  prio: string
  other: OtherFacet
}
export type FacetKey = keyof GuestFacets
export const FACET_KEYS: readonly FacetKey[] = ['rsvp', 'table', 'side', 'group', 'prio', 'other']

export const ALL_FACETS: Readonly<GuestFacets> = { rsvp: 'all', table: 'all', side: 'all', group: 'all', prio: 'all', other: 'none' }
/**
 * ตัวกรองเริ่มต้นช่วงจัดที่นั่ง = "ยังไม่มีโต๊ะ" (ตอบรับ: ทั้งหมด) — ทุกคนที่ยังต้องการที่นั่ง (มา + ยังไม่ตอบ ; ไม่รวมไม่มา/รอตรวจ ที่ยังไม่เช็คอิน)
 * เป็นคิวงาน: จัดแล้วหายจากรายการ ตัวเลขลดลงทันที ; "มา" อย่างเดียวแตะชิปเดียว (ไม่ซ่อนคนยังไม่ตอบที่ต้องกันที่ไว้)
 */
export const WORK_FACETS: Readonly<GuestFacets> = { ...ALL_FACETS, table: 'unseated' }

export function sameFacets(a: GuestFacets, b: GuestFacets): boolean {
  return FACET_KEYS.every(k => a[k] === b[k])
}

/** ตัวกรองที่ต่างจาก "ทั้งหมด" กี่กลุ่ม */
export function activeFacetCount(f: GuestFacets): number {
  return FACET_KEYS.filter(k => f[k] !== ALL_FACETS[k]).length
}

export interface FacetCtx {
  /** ชื่อซ้ำทุกตัวอักษร (dupNameCounts) */
  dups?: ReadonlyMap<string, number>
  /** id → อักษรความสำคัญ */
  prio?: ReadonlyMap<string, string>
}

export type FacetRow = CountRow & Pick<SeatParty,
  'id' | 'table_id' | 'needs_review' | 'side' | 'group_id' | 'checked_in_at' | 'vip' | 'no_pork' | 'vegetarian'>

/**
 * ยังต้องการที่นั่ง: ไม่มีโต๊ะ · ไม่รอตรวจ · ไม่ได้ตอบไม่มา (เหมือนตัวกรอง "ยังไม่มีโต๊ะ" เดิม)
 * 11/12/2569 + เช็คอินแล้วแต่ยังไม่มีโต๊ะ (แม้เคยตอบไม่มา/ยังรอตรวจ) — มาแล้วนั่งจริง ต้องอยู่ในคิวจัดโต๊ะ
 */
export function isUnseated(p: Pick<SeatParty, 'table_id'> & SeatEligibleRow): boolean {
  return !p.table_id && seatEligible(p)
}

/** ค่าที่แถวนี้ "ตรง" ในแต่ละกลุ่ม (รวม 'all'/'none' ที่หมายถึงไม่กรอง) */
export function facetBuckets(p: FacetRow, ctx: FacetCtx = {}): Record<FacetKey, string[]> {
  const rsvp = p.rsvp === 'yes' ? 'yes' : p.rsvp === 'no' ? 'no' : 'pending'
  const table = ['all']
  if (p.table_id) table.push('seated')
  if (isUnseated(p)) table.push('unseated')
  const other: string[] = []
  if (p.needs_review) other.push('review')
  // 11/12/2569 รอตรวจที่เช็คอินแล้ว = อยู่ในรายการ/ตัวเลขปกติด้วย (นั่งโต๊ะจริง) — ยังอยู่ในตัวกรอง "รอตรวจ" ด้วย
  if (!p.needs_review || hasArrived(p)) {
    other.push('none')
    if (ctx.dups?.has(p.id)) other.push('dup')
    if (p.checked_in_at) other.push('checked')
    if (p.vip) other.push('vip')
    // อาหาร = เฉพาะคนที่ไม่ได้ตอบไม่มา (ตัวเลขเดียวกับการ์ดสรุป/ใบสรุปโต๊ะของครัว) ; ตอบไม่มาแต่เช็คอินแล้ว = นับ
    if (p.no_pork && seatEligible(p)) other.push('no_pork')
    if (p.vegetarian && seatEligible(p)) other.push('veg')
    if (peopleCounts(p)[1] > 0) other.push('kids')
  }
  return {
    rsvp: ['all', rsvp],
    table,
    side: ['all', p.side],
    group: ['all', p.group_id ?? 'none'],
    prio: ['all', ctx.prio?.get(p.id) ?? 'none'],
    other,
  }
}

/** ตรงตัวกรองทุกกลุ่มไหม — includeReview = ค้นหาชื่ออยู่ (รายชื่อรอตรวจโผล่ได้ ไม่ให้หาไม่เจอ) */
export function matchFacets(p: FacetRow, f: GuestFacets, ctx: FacetCtx = {}, includeReview = false): boolean {
  const b = facetBuckets(p, ctx)
  if (includeReview && p.needs_review && f.other === 'none') b.other.push('none')
  return FACET_KEYS.every(k => b[k].includes(f[k]))
}

export interface FacetCount { rows: number; people: number }
export type FacetCounts = Record<FacetKey, Map<string, FacetCount>>

/** จำนวน (คน + รายชื่อ) ของทุกค่าในทุกกลุ่ม — นับแบบ "ถ้าเลือกค่านี้" (กลุ่มอื่นคงตามที่เลือกอยู่) */
export function facetCounts(parties: readonly FacetRow[], f: GuestFacets, ctx: FacetCtx = {}): FacetCounts {
  const out = {} as FacetCounts
  for (const k of FACET_KEYS) out[k] = new Map()
  for (const p of parties) {
    const b = facetBuckets(p, ctx)
    const hit = {} as Record<FacetKey, boolean>
    let misses = 0
    for (const k of FACET_KEYS) {
      hit[k] = b[k].includes(f[k])
      if (!hit[k]) misses++
    }
    if (misses > 1) continue
    const n = peopleOf(p)
    for (const k of FACET_KEYS) {
      // กลุ่ม k นับได้เมื่อกลุ่มอื่นตรงทั้งหมด (misses = 0 หรือพลาดแค่กลุ่ม k เอง)
      if (misses === 1 && hit[k]) continue
      const m = out[k]
      for (const v of b[k]) {
        const c = m.get(v)
        if (c) { c.rows++; c.people += n }
        else m.set(v, { rows: 1, people: n })
      }
    }
  }
  return out
}

/** จำนวนคนของค่าหนึ่ง (ไม่มี = 0) */
export function facetPeople(c: FacetCounts, k: FacetKey, v: string): number {
  return c[k].get(v)?.people ?? 0
}

// ---------------------------------------------------------------------------
// โต๊ะที่แนะนำ (หน้าต่างเลือกโต๊ะ)
// ตามไฟล์ ("โต๊ะในไฟล์ X" ในหมายเหตุ) > กลุ่มเดียวกันนั่งอยู่ > ฝ่ายเดียวกัน > ความสำคัญเดียวกัน > เติมโต๊ะที่เริ่มแล้วให้เต็มพอดี > โต๊ะว่าง
// ต้องนั่งพอ (ยกเว้นตามไฟล์ — แสดงพร้อมคำเตือนเกิน) ; โต๊ะที่มีแต่อีกฝ่าย / โต๊ะพิเศษ (บ่าวสาว ค็อกเทล เลานจ์) ไม่แนะนำ
// ---------------------------------------------------------------------------
export interface SuggestTable {
  id: string
  code: string
  seats: number
  /** ที่นั่งที่ใช้อยู่ (ไม่นับแขกที่กำลังย้าย) */
  fill: number
  /** ลำดับโต๊ะ (รหัส A1, A2 …) — เท่ากันใช้ตัดสิน */
  order: number
  role?: string
}

export interface TableOcc {
  people: number
  groups: Map<string, number>
  sides: Record<SeatSide, number>
  prio: Map<string, number>
}

export const SPECIAL_TABLE_ROLES: readonly string[] = ['head', 'cocktail', 'lounge']

/** คนที่นั่งแต่ละโต๊ะ (ไม่นับ exclude = แขกที่กำลังย้าย) — need = ที่นั่งที่ใช้ (partyNeed) */
export function tableOccupancy(
  parties: readonly Pick<SeatParty, 'id' | 'table_id' | 'group_id' | 'side'>[],
  need: (id: string) => number,
  exclude: ReadonlySet<string>,
  prio?: ReadonlyMap<string, string>,
): Map<string, TableOcc> {
  const out = new Map<string, TableOcc>()
  for (const p of parties) {
    if (!p.table_id || exclude.has(p.id)) continue
    const n = need(p.id)
    if (n <= 0) continue
    let o = out.get(p.table_id)
    if (!o) {
      o = { people: 0, groups: new Map(), sides: { groom: 0, bride: 0, both: 0 }, prio: new Map() }
      out.set(p.table_id, o)
    }
    o.people += n
    if (p.group_id) o.groups.set(p.group_id, (o.groups.get(p.group_id) ?? 0) + n)
    o.sides[p.side] += n
    const pr = prio?.get(p.id)
    if (pr) o.prio.set(pr, (o.prio.get(pr) ?? 0) + n)
  }
  return out
}

export interface SuggestInput {
  tables: readonly SuggestTable[]
  occ: ReadonlyMap<string, TableOcc>
  /** ที่นั่งที่ต้องใช้ (รายชื่อที่กำลังจัดรวมกัน) */
  need: number
  /** ฝ่ายของรายชื่อที่กำลังจัด (ทุกรายชื่อฝ่ายเดียวกัน) ; ปนกัน/ทั้งสองฝ่าย = null */
  side: SeatSide | null
  groupIds: readonly string[]
  prio: string | null
  /** รหัสโต๊ะที่หมายเหตุระบุ ("โต๊ะในไฟล์ A21") */
  fileCodes: readonly string[]
  /** โต๊ะที่ไม่แนะนำ (โต๊ะปัจจุบัน) */
  exclude?: ReadonlySet<string>
  limit?: number
}

export interface Suggestion { id: string; score: number; reasons: string[]; free: number; fits: boolean }

const codeKey = (s: string | null | undefined) => String(s ?? '').replace(/\s+/g, '').toLowerCase()

export function suggestTables(input: SuggestInput): Suggestion[] {
  const limit = input.limit ?? 6
  const files = new Set(input.fileCodes.map(codeKey).filter(Boolean))
  const other: SeatSide | null = input.side === 'groom' ? 'bride' : input.side === 'bride' ? 'groom' : null
  const sideWord = input.side === 'groom' ? 'ฝ่ายเจ้าบ่าว' : input.side === 'bride' ? 'ฝ่ายเจ้าสาว' : ''
  const scored: (Suggestion & { order: number })[] = []
  for (const t of input.tables) {
    if (input.exclude?.has(t.id)) continue
    const free = t.seats - t.fill
    const fits = input.need <= free
    const byFile = files.has(codeKey(t.code))
    if (!byFile && (!fits || t.seats <= 0 || (t.role && SPECIAL_TABLE_ROLES.includes(t.role)))) continue
    const o = input.occ.get(t.id)
    const reasons: string[] = []
    let score = 0
    if (byFile) { score += 1000; reasons.push('ตามไฟล์') }
    let mates = 0
    for (const g of input.groupIds) mates += o?.groups.get(g) ?? 0
    if (mates > 0) { score += 300 + Math.min(mates, 20) * 5; reasons.push(`กลุ่มเดียวกัน ${mates} คน`) }
    if (o && input.side && other) {
      const same = o.sides[input.side]
      const opp = o.sides[other]
      if (same > 0 && opp === 0) { score += 120; reasons.push(sideWord) }
      else if (same > 0) score += 40
      else if (opp > 0 && !byFile && mates === 0) continue // โต๊ะของอีกฝ่าย — ไม่แนะนำ
    }
    if (o && input.prio && (o.prio.get(input.prio) ?? 0) * 2 >= o.people) {
      score += 60
      reasons.push(`ความสำคัญ ${input.prio}`)
    }
    if (fits && o && o.people > 0) {
      const left = free - input.need
      if (left <= 2) { score += 80; reasons.push(left === 0 ? 'เต็มพอดี' : `เหลือ ${left} ที่`) }
      else score += 20
    } else if (fits && !o) {
      score += 5
      reasons.push('โต๊ะว่าง')
    }
    if (score <= 0) continue
    scored.push({ id: t.id, score, reasons, free, fits, order: t.order })
  }
  scored.sort((a, b) => b.score - a.score || a.order - b.order || (a.id < b.id ? -1 : 1))
  // โต๊ะว่างเปล่าแนะนำแค่ 2 ตัวแรก (ที่เหลือดูในรายการโซน) — ไม่ให้แถวแนะนำเต็มไปด้วยโต๊ะว่าง
  const out: Suggestion[] = []
  let empties = 0
  for (const s of scored) {
    if (out.length >= limit) break
    const empty = s.reasons.length === 1 && s.reasons[0] === 'โต๊ะว่าง'
    if (empty && ++empties > 2) continue
    out.push({ id: s.id, score: s.score, reasons: s.reasons, free: s.free, fits: s.fits })
  }
  return out
}

// ---------------------------------------------------------------------------
// โต๊ะตามโซน (สีโซน = สีเก้าอี้ในผัง: mapPlan → accent A–F / head / none)
// ---------------------------------------------------------------------------
export const ZONE_ORDER: readonly string[] = ['head', 'A', 'B', 'C', 'D', 'E', 'F', 'none']

export interface ZoneGroup<T> { zone: string; tables: T[] }

/** แบ่งโต๊ะตามโซน เรียง บ่าวสาว → A … F → อื่นๆ ; ในโซนคงลำดับเดิม */
export function zoneGroups<T extends { zone: string }>(tables: readonly T[]): ZoneGroup<T>[] {
  const m = new Map<string, T[]>()
  for (const t of tables) {
    const z = ZONE_ORDER.includes(t.zone) ? t.zone : 'none'
    const list = m.get(z)
    if (list) list.push(t)
    else m.set(z, [t])
  }
  return ZONE_ORDER.filter(z => m.has(z)).map(z => ({ zone: z, tables: m.get(z) as T[] }))
}

/** หัวข้อโซน: "โซน A" · "โซน C, VIP" (ชื่อจากอักษรนำหน้ารหัสโต๊ะ) · "โต๊ะบ่าวสาว" · "โต๊ะอื่นๆ" */
export function zoneTitle(zone: string, names?: readonly string[]): string {
  if (zone === 'head') return 'โต๊ะบ่าวสาว'
  if (zone === 'none') return 'โต๊ะอื่นๆ'
  const list = (names ?? []).filter(Boolean)
  if (list.length === 0 || (list.length === 1 && list[0] === zone)) return `โซน ${zone}`
  return `โซน ${list.join(', ')}`
}

/** ค้นโต๊ะด้วยรหัส/ชื่อ: รหัสตรงทั้งคำ → ขึ้นต้นด้วย → มีอยู่ในรหัส/ชื่อ ("a1" เจอ A1, A10–A19) */
export function filterTables<T extends { code: string; title?: string; order: number }>(tables: readonly T[], q: string): T[] {
  const k = codeKey(q)
  if (!k) return tables.slice()
  const rank = (t: T) => {
    const c = codeKey(t.code)
    if (c === k) return 0
    if (c.startsWith(k)) return 1
    if (c.includes(k)) return 2
    if (codeKey(t.title).includes(k)) return 3
    return -1
  }
  return tables
    .map(t => ({ t, r: rank(t) }))
    .filter(x => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.t.order - b.t.order)
    .map(x => x.t)
}

/** สีป้ายโต๊ะในแถว (สีโซน): พื้นอ่อนจากสีเก้าอี้ + ขอบกลาง + ตัวอักษรสีขอบเก้าอี้ (เข้ม) */
export function zoneChipColors(chair: string, rim: string): { bg: string; border: string; text: string; swatch: string } {
  return { bg: mixHex(chair, '#FFFFFF', 0.86), border: mixHex(chair, '#FFFFFF', 0.45), text: rim, swatch: chair }
}

function mixHex(a: string, b: string, t: number): string {
  const p = (h: string) => {
    const s = h.replace('#', '')
    return /^[0-9a-fA-F]{6}$/.test(s) ? [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)) : null
  }
  const x = p(a)
  const y = p(b)
  if (!x || !y) return a
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()
}

// ---------------------------------------------------------------------------
// ความเต็มของโต๊ะ (แถบในหน้าต่างเลือกโต๊ะ) — กติกาเดียวกับ fillState ใน lib/seating.ts
// ---------------------------------------------------------------------------
export type FillKey = 'free' | 'near' | 'full' | 'over'

export function fillKey(fill: number, seats: number): FillKey {
  if (fill > seats) return 'over'
  if (fill === seats) return 'full'
  if (fill <= seats - 2 || (seats > 0 && fill / seats < 0.8)) return 'free'
  return 'near'
}

/** ความยาวแถบ (%) 0–100 */
export function fillPct(fill: number, seats: number): number {
  if (!(seats > 0)) return fill > 0 ? 100 : 0
  return Math.max(0, Math.min(100, Math.round((fill / seats) * 100)))
}

// ---------------------------------------------------------------------------
// จัดทั้งกลุ่ม / ย้อนกลับ
// ---------------------------------------------------------------------------
/** "ทั้งกลุ่ม": รายชื่อนี้ + คนในกลุ่มเดียวกันที่ยังไม่มีโต๊ะ (ไม่รวมรอตรวจ/ไม่มา ที่ยังไม่เช็คอิน — isUnseated) — ไม่ย้ายคนในกลุ่มที่นั่งโต๊ะอื่นอยู่แล้ว */
export function groupMoveIds(
  p: Pick<SeatParty, 'id' | 'group_id'>,
  parties: readonly (Pick<SeatParty, 'id' | 'group_id' | 'table_id'> & SeatEligibleRow)[],
): string[] {
  if (!p.group_id) return [p.id]
  const out = [p.id]
  for (const q of parties) {
    if (q.id !== p.id && q.group_id === p.group_id && isUnseated(q)) out.push(q.id)
  }
  return out
}

export interface SeatSnap { party_id: string; table_id: string | null; chairs: string[] | null }
export interface UndoMove { party_id: string; table_id: string | null; chairs?: string[] | null }

/** การย้ายที่คืนทุกคนกลับโต๊ะ/ที่นั่งเดิม (เดิมไม่มีโต๊ะ = เอาออกจากโต๊ะ) */
export function undoMoves(snaps: readonly SeatSnap[]): UndoMove[] {
  return snaps.map(s => (s.table_id
    ? { party_id: s.party_id, table_id: s.table_id, chairs: s.chairs && s.chairs.length > 0 ? s.chairs.slice() : null }
    : { party_id: s.party_id, table_id: null }))
}

/** ค่าเดียวกันทุกตัว → ค่านั้น ; ปนกัน/ว่าง → null */
export function commonValue<T>(list: readonly T[]): T | null {
  if (list.length === 0) return null
  const v = list[0]
  return list.every(x => x === v) ? v : null
}
