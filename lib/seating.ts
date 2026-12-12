// ===== ร้านผังงานแต่ง (ร้านที่ 4) — ชนิดข้อมูล + ตัวอ่าน JSON + ตัวช่วยคำนวณที่ใช้ร่วมกันทุกหน้า =====
// สัญญาข้อมูลกับฐานข้อมูล: supabase-fix-12-seating.sql (ชื่อช่องแบบ snake_case ตรงกับ JSON ที่ RPC คืน)
// กติกาไฟล์นี้ (สำคัญ): ไม่มี import ตอนรันเลย (ใช้ได้แค่ import type) และไม่มีไวยากรณ์เฉพาะ TS ที่ต้องแปลง (enum/namespace)
//   เพราะ tools/seat-tests/run.mjs โหลดไฟล์นี้ตรงด้วย Node (ตัดชนิดข้อมูลทิ้งเอง) — ห้ามเพิ่ม import ของจริง
// ตัวอ่าน (parse*) ไม่ throw เด็ดขาด: ข้อมูลเสีย/ขาด → ค่าเริ่มต้น หรือ null (รายการที่ไม่มี id)
// เงินมีเฉพาะบันทึกซองช่วยงานของบ่าวสาว (lib/seatingEnvelopes.ts) — ไม่ใช่รายได้ร้าน

export const DEFAULT_SEATING_SHOP_NAME = 'ผังงานแต่ง'
export const SEATING_SHOP_KIND = 'ผังที่นั่งงานแต่ง · QR หาโต๊ะ'
export const FIX12_MISSING_MSG = 'ระบบผังงานแต่งยังไม่พร้อม — ต้องรันไฟล์ supabase-fix-12-seating.sql ใน Supabase ก่อน'
export const SEAT_KEY_RE = /^[0-9a-f]{32}$/
export const SEAT_ITEM_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export const LAYOUT_LIMITS = { maxItems: 1500, roomMin: 2, roomMax: 300, sizeMin: 0.1, sizeMax: 300, margin: 20, seatsMax: 60, labelMax: 80, hintMax: 120, nameMax: 60 } as const
/** ขนาดเอกสารผังสูงสุด (ไบต์ UTF-8 ของ JSON) — ฐานข้อมูลตรวจ pg_column_size ≤ 600000 ; ฝั่งนี้ตรวจขนาด JSON แบบเผื่อไว้ */
export const LAYOUT_MAX_BYTES = 600000

export type SeatSide = 'groom' | 'bride' | 'both'
export type SeatRsvp = 'pending' | 'yes' | 'no' | 'maybe'
export type SeatEventStatus = 'draft' | 'published' | 'closed'
export type SeatTableShape = 'round' | 'rect' | 'square'
export type SeatTableRole = 'guest' | 'head' | 'vip' | 'kids' | 'cocktail' | 'lounge'
/** รูปแบบเลขที่นั่ง (fix-14): วนรอบโต๊ะ / ฝั่งละชุด / คี่-คู่ คนละฝั่ง (สองแบบหลัง = โต๊ะยาวเท่านั้น) */
export type SeatNoScheme = 'around' | 'sides' | 'oddeven'
/**
 * เลขที่นั่งของโต๊ะ (supabase-fix-14) — ไม่มี = โต๊ะนี้ไม่ได้กำหนดเลขที่นั่ง (ทำงานแบบเดิม)
 * labels = เลขของเก้าอี้ทุกตัว (รหัสเก้าอี้ a1/b3/r5 → เลข) ตัวแก้ผังคำนวณให้ด้วย lib/seatingChairs.ts ; หน้าอื่นอ่าน labels ตรงๆ
 */
export interface SeatNo {
  scheme: SeatNoScheme; start: string; dir: 'cw' | 'ccw'; first: number; prefix?: string
  manual?: Record<string, string>; labels: Record<string, string>
}
export type SeatItemType = 'table' | 'stage' | 'aisle' | 'arch' | 'dance-floor' | 'backdrop' | 'photo-booth' | 'monk-seats' | 'water-pouring'
  | 'led-screen' | 'speaker' | 'dj' | 'buffet' | 'food-station' | 'bar' | 'dessert' | 'refill' | 'dish-return' | 'cake'
  | 'registration' | 'gift' | 'souvenir' | 'guestbook' | 'sign' | 'entrance' | 'exit' | 'emergency-exit' | 'restroom' | 'parking'
  | 'kitchen' | 'cashier' | 'smoking' | 'playground' | 'building' | 'wall' | 'pillar' | 'door' | 'tree' | 'plant' | 'water' | 'zone' | 'label'
  // 08/12/2569 +50 ชนิด (supabase-fix-16-seating-more-items.sql)
  | 'road' | 'garden-path' | 'lawn' | 'flower-bed' | 'fence' | 'gate' | 'fountain' | 'bench' | 'umbrella' | 'tent' | 'pavilion' | 'bridge'
  | 'lamp-post' | 'string-lights' | 'palm'
  | 'window' | 'stairs' | 'ramp' | 'elevator' | 'canopy' | 'partition' | 'room' | 'storeroom'
  | 'counter' | 'hand-sink' | 'fridge' | 'water-station' | 'ice-bucket' | 'trash' | 'staff-point' | 'grill' | 'service-station' | 'high-chair' | 'coffee'
  | 'money-gate' | 'altar' | 'elders-seat' | 'bride-room' | 'prewedding' | 'podium' | 'band' | 'champagne' | 'wedding-car' | 'bouquet-toss'
  | 'first-aid' | 'nursing-room' | 'charging' | 'security' | 'generator' | 'cooling-fan'
export type SeatLandmark = 'restroom' | 'food' | 'drinks' | 'photo' | 'stage' | 'registration' | 'parking' | 'exit' | 'entrance'

export interface LayoutItem {
  id: string; type: SeatItemType; x: number; y: number; w: number; h: number; rot: number
  label?: string; label_en?: string; color?: string
  locked?: boolean; fixed?: boolean; pub?: boolean; main?: boolean
  shape?: SeatTableShape; role?: SeatTableRole; prefix?: string; num?: number
  name?: string; name_en?: string; seats?: number; stoves?: number; hint?: string; hint_en?: string
  seatno?: SeatNo
  /** รวมโต๊ะ (supabase-fix-20) — ไม่มี = โต๊ะเดี่ยว */
  merge?: TableMerge
}
/**
 * รวมโต๊ะ (supabase-fix-20, บอส 10/12/2569): โต๊ะแต่ละตัวยังเป็นชิ้นของตัวเอง (แขก/เก้าอี้/เลขที่นั่งไม่เปลี่ยน)
 *   g = กลุ่ม (id โต๊ะหลัก) ; ox/oy/orot = ตำแหน่งก่อนรวม (แยกโต๊ะ = กลับที่เดิม) ; code = รหัสที่แสดง เช่น "C22,C23"
 */
export interface TableMerge { g: string; ox: number; oy: number; orot: number; code: string }
/** รหัสโต๊ะที่รวมยาวสุด (ตรงกับฐานข้อมูล fix-20) */
export const MERGE_CODE_MAX = 60
export interface LayoutBg { path: string; x: number; y: number; w: number; h: number; opacity: number; locked: boolean }
export interface LayoutDoc { v: 1; room: { w: number; d: number }; grid: number; view_rot: 0 | 90 | 180 | 270; bg: LayoutBg | null; items: LayoutItem[] }

export interface SeatSettings {
  shop_name: string; logo_path: string | null; logo_url_path: string | null; phone: string | null; line_url: string | null
  public_base_url: string | null; default_window_days: number; default_retention_days: number; default_spare_seats: number
  kids_take_seat: boolean; updated_at: string
}
export interface SeatVenue {
  id: string; name: string; note: string | null; address: string | null; map_url: string | null; layout: LayoutDoc
  is_seed: boolean; archived: boolean; tables: number; seats: number; created_at: string; updated_at: string
  /** งานที่ผูกผังกับผังสถานที่นี้ (แก้ฝั่งไหน อีกฝั่งเปลี่ยนตาม — fix-15) ; null = ไม่มี */
  linked_event: SeatEventBrief | null
}
/** งานแบบย่อ (บอกว่าผังสถานที่ผูกกับงานไหน / งานไหนถูกเลิกผูก — fix-15) */
export interface SeatEventBrief { id: string; name1: string; name2: string; event_date: string }
export interface SeatScheduleRow { time: string; label: string; label_en: string | null }
export interface SeatEvent {
  id: string; slug: string; name1: string; name2: string; name1_en: string | null; name2_en: string | null
  event_date: string; start_time: string | null; venue_id: string | null; venue_name: string | null; venue_address: string | null; map_url: string | null
  status: SeatEventStatus; archived: boolean; layout: LayoutDoc; layout_rev: number; layout_saved_at: string
  lookup_enabled: boolean; rsvp_enabled: boolean; rsvp_open_enabled: boolean; rsvp_deadline: string | null; rsvp_allow_more: boolean
  show_tablemates: boolean; en_enabled: boolean; welcome_text: string | null; welcome_text_en: string | null
  schedule: SeatScheduleRow[]; announcement: string | null; announcement_en: string | null; wifi_name: string | null; wifi_pass: string | null
  guest_window_days: number; spare_seats: number; kids_take_seat: boolean; note: string | null; purged_at: string | null
  public_state: 'ok' | 'draft' | 'closed'; created_at: string; updated_at: string
  /** ผังของงานผูกกับผังสถานที่ venue_id (แก้ฝั่งไหน อีกฝั่งเปลี่ยนตาม — fix-15) */
  layout_linked: boolean
  /** ชื่อผังสถานที่ต้นแบบของงาน (venue_id) ปัจจุบัน — null = ไม่มี/ถูกลบ */
  layout_venue_name: string | null
}
export interface SeatEventSummary {
  id: string; slug: string; name1: string; name2: string; event_date: string; start_time: string | null; venue_name: string | null
  status: SeatEventStatus; archived: boolean; public_state: 'ok' | 'draft' | 'closed'
  parties: number; people_expected: number; assigned_parties: number; checked_in_people: number
  tables: number; seats: number; needs_review: number; updated_at: string
  /** 12/12/2569 (supabase-fix-29) แขกที่ต้องมีที่นั่ง (เช็คอินแล้ว หรือ ไม่ตอบไม่มาและไม่รอตรวจ) / ที่มีโต๊ะแล้ว — ยังไม่รัน fix-29 = null */
  seatable_parties?: number | null; assigned_seatable?: number | null
}
export interface SeatGroup { id: string; event_id: string; name: string; color: string; show_public: boolean; sort: number; updated_at: string }
export interface SeatParty {
  id: string; event_id: string; name: string; nickname: string | null; side: SeatSide; group_id: string | null
  adults: number; kids: number; members: string | null; phone: string | null; line_name: string | null; note: string | null
  vip: boolean; no_pork: boolean; vegetarian: boolean; wheelchair: boolean; allergy: string | null; high_chair: number
  rsvp: SeatRsvp; rsvp_adults: number | null; rsvp_kids: number | null; rsvp_message: string | null; rsvp_at: string | null
  rsvp_source: 'staff' | 'guest' | null; needs_review: boolean; dup_of: string | null; source: 'staff' | 'import' | 'walkin' | 'rsvp_open'
  token: string; table_id: string | null
  /** ที่นั่งที่เลือกไว้ (รหัสเก้าอี้ในโต๊ะ table_id) — null = ยังไม่ระบุที่นั่ง (fix-14) */
  chairs: string[] | null
  checked_in_at: string | null; arrived_adults: number | null; arrived_kids: number | null; checkin_desk: string | null; checked_in_by_name: string | null
  created_at: string; updated_at: string
}
export interface SeatEventBundle { event: SeatEvent; groups: SeatGroup[]; parties: SeatParty[]; server_now: string }
export interface SeatChanges { server_now: string; event: SeatEvent | null; groups: SeatGroup[] | null; parties: SeatParty[]; deleted_party_ids: string[] }

// ----- public -----
export interface SeatPublicItem {
  id: string; type: SeatItemType; x: number; y: number; w: number; h: number; rot: number
  shape?: SeatTableShape; role?: SeatTableRole; label?: string; label_en?: string; code?: string
  name?: string; name_en?: string; seats?: number; hint?: string; hint_en?: string; main?: boolean; color?: string
}
/** เลขที่นั่งของแขกเอง (หน้าแขก) — key = รหัสเก้าอี้ (ไฮไลต์ในแผนที่), label = เลขที่แสดง */
export interface SeatPublicChair { key: string; label: string }
/** 09/12/2569 เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว (fix-18) — ชื่อสั้นแบบเดียวกับรายชื่อเพื่อนร่วมโต๊ะ + เก้าอี้ของเขา (ป้ายในผัง 3 มิติของหน้าแขก) */
export interface SeatPublicMate { name: string; chairs: SeatPublicChair[] }
export interface SeatPublicTable { id: string; code: string; title: string; title_en: string | null; hint: string | null; hint_en: string | null; seats: number; free: number }
export interface SeatPublicEvent {
  state: 'ok' | 'draft' | 'closed' | 'not_found'
  shop: { name: string; logo_url: string | null }
  names?: { name1: string; name2: string; name1_en: string | null; name2_en: string | null }
  event_date?: string; start_time?: string | null
  venue?: { name: string | null; address: string | null; map_url: string | null }
  welcome?: { th: string | null; en: string | null }
  schedule?: SeatScheduleRow[]
  announcement?: { th: string | null; en: string | null }
  wifi?: { name: string; pass: string | null } | null
  flags?: { lookup: boolean; rsvp: boolean; rsvp_open: boolean; rsvp_deadline: string | null; en: boolean; tablemates: boolean }
  map?: { room: { w: number; d: number }; view_rot: 0 | 90 | 180 | 270; items: SeatPublicItem[] }
  updated_at?: string
}
export interface SeatPublicMatch { name: string; nickname: string | null; side: SeatSide; group: string | null; size: number; table: SeatPublicTable | null; tablemates?: string[]; tablemates_total?: number; chairs?: SeatPublicChair[]; mates?: SeatPublicMate[] }
export interface SeatPublicSearch { state: 'ok' | 'lookup_off' | 'too_short' | 'busy' | 'draft' | 'closed' | 'not_found'; results: SeatPublicMatch[]; more: boolean; too_many: boolean }
export interface SeatPublicParty {
  name: string; nickname: string | null; side: SeatSide; invited: { adults: number; kids: number }; size: number
  table: SeatPublicTable | null; tablemates?: string[]; tablemates_total?: number; chairs?: SeatPublicChair[]; mates?: SeatPublicMate[]; checked_in: boolean
  rsvp: { status: SeatRsvp; adults: number | null; kids: number | null; no_pork: boolean; vegetarian: boolean; allergy: string | null; message: string | null; answered_at: string | null }
  rsvp_editable: boolean; rsvp_allow_more: boolean
}

// ----- ตัวช่วยเพิ่มเติม (ไม่อยู่ในฐานข้อมูล) -----
export type SeatFillState = 'free' | 'near' | 'full' | 'over'
export interface SeatTableFill { seats: number; fill: number; free: number; state: SeatFillState }
export type SeatLang = 'th' | 'en'
/** ช่องที่ partyNeed / partySize ใช้ (SeatParty ทั้งก้อนส่งได้) */
export type SeatNeedInput = Pick<SeatParty, 'rsvp' | 'needs_review' | 'adults' | 'kids' | 'rsvp_adults' | 'rsvp_kids' | 'arrived_adults' | 'arrived_kids'>
  & { checked_in_at?: string | null }

export const SIDE_LABEL: Record<SeatSide, string> = { groom: 'ฝ่ายเจ้าบ่าว', bride: 'ฝ่ายเจ้าสาว', both: 'ทั้งสองฝ่าย' }
export const RSVP_LABEL: Record<SeatRsvp, string> = { pending: 'ยังไม่ตอบ', yes: 'มา', no: 'ไม่มา', maybe: 'ยังไม่แน่ใจ' }
export const STATUS_LABEL: Record<SeatEventStatus, string> = {
  draft: 'ฉบับร่าง (แขกยังเปิดไม่ได้)',
  published: 'เปิดให้แขกดูแล้ว',
  closed: 'ปิดงานแล้ว',
}
/** ข้อความสถานะโต๊ะ (คู่กับสี — ห้ามใช้สีอย่างเดียว) */
export const FILL_STATE_LABEL: Record<SeatFillState, string> = { free: 'ว่าง', near: 'ใกล้เต็ม', full: 'เต็ม', over: 'เกิน' }

// รายการชนิดของในผัง — ชุดเดียวกับ SEAT_ITEM_TYPES ใน lib/seatingItems.ts (ไฟล์นี้ import ของจริงไม่ได้ จึงมีสำเนา
// tools/seat-tests/core.test.mjs ตรวจว่าสองชุดตรงกันทุกตัวและเรียงเหมือนกัน)
const ITEM_TYPE_LIST: readonly SeatItemType[] = [
  'table',
  'stage', 'aisle', 'arch', 'dance-floor', 'backdrop', 'photo-booth', 'monk-seats', 'water-pouring',
  'led-screen', 'speaker', 'dj',
  'buffet', 'food-station', 'bar', 'dessert', 'refill', 'dish-return', 'cake',
  'registration', 'gift', 'souvenir', 'guestbook', 'sign',
  'entrance', 'exit', 'emergency-exit', 'restroom', 'parking', 'kitchen', 'cashier', 'smoking', 'playground',
  'building', 'wall', 'pillar', 'door', 'tree', 'plant', 'water',
  'zone', 'label',
  // 08/12/2569 +50 ชนิด (ต่อท้าย ลำดับเดียวกับ SEAT_ITEM_TYPES และ public.seat_item_types() ของ fix-16)
  'road', 'garden-path', 'lawn', 'flower-bed', 'fence', 'gate', 'fountain', 'bench', 'umbrella', 'tent', 'pavilion', 'bridge',
  'lamp-post', 'string-lights', 'palm',
  'window', 'stairs', 'ramp', 'elevator', 'canopy', 'partition', 'room', 'storeroom',
  'counter', 'hand-sink', 'fridge', 'water-station', 'ice-bucket', 'trash', 'staff-point', 'grill', 'service-station', 'high-chair', 'coffee',
  'money-gate', 'altar', 'elders-seat', 'bride-room', 'prewedding', 'podium', 'band', 'champagne', 'wedding-car', 'bouquet-toss',
  'first-aid', 'nursing-room', 'charging', 'security', 'generator', 'cooling-fan',
]
const ITEM_TYPE_SET: ReadonlySet<string> = new Set(ITEM_TYPE_LIST)
/** สำเนารายการชนิด (สำหรับชุดทดสอบเทียบกับ lib/seatingItems.ts) */
export const SEAT_ITEM_TYPE_LIST: readonly SeatItemType[] = ITEM_TYPE_LIST

const SHAPES: readonly SeatTableShape[] = ['round', 'rect', 'square']
const ROLES: readonly SeatTableRole[] = ['guest', 'head', 'vip', 'kids', 'cocktail', 'lounge']
const VIEW_ROTS: readonly (0 | 90 | 180 | 270)[] = [0, 90, 180, 270]
const COLOR_RE = /^#[0-9A-Fa-f]{6}$/
const PREFIX_RE = /^[A-Za-zก-ฮ0-9]{0,4}$/
const BG_PATH_RE = /^bg\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
// เลขที่นั่ง (fix-14) — ชุดเดียวกับ lib/seatingChairs.ts และ seat_check_seatno ในฐานข้อมูล
const SEATNO_SCHEMES: readonly SeatNoScheme[] = ['around', 'sides', 'oddeven']
const CHAIR_KEY_RE = /^[a-er][1-9][0-9]?$/
const SEAT_LABEL_RE = /^[0-9A-Za-zก-ฮ][0-9A-Za-zก-ฮ.-]{0,7}$/
const SEAT_PREFIX_RE = /^[A-Za-zก-ฮ0-9]{0,3}$/

/**
 * รหัสเก้าอี้ทั้งหมดของโต๊ะ — สำเนาของ chairKeys() ใน lib/seatingChairs.ts (ไฟล์นี้ import ของจริงไม่ได้ ;
 * tools/seat-tests/chairs.test.mjs เทียบสองชุดให้ และตรงกับ seat_chair_keys() ในฐานข้อมูล)
 */
export function seatChairKeys(shape: string | undefined, seats: number | undefined): string[] {
  const n = seats ?? 0
  if (!Number.isInteger(n) || n < 1 || n > 60) return []
  const out: string[] = []
  if (shape === 'round' || !shape) {
    for (let i = 1; i <= n; i++) out.push(`r${i}`)
    return out
  }
  if (shape === 'square' && n >= 4) {
    ['a', 'b', 'c', 'd'].forEach((s, k) => {
      const per = Math.floor(n / 4) + (k < n % 4 ? 1 : 0)
      for (let i = 1; i <= per; i++) out.push(`${s}${i}`)
    })
    return out
  }
  const top = Math.ceil(n / 2)
  for (let i = 1; i <= top; i++) out.push(`a${i}`)
  for (let i = 1; i <= n - top; i++) out.push(`b${i}`)
  return out
}

// ---------------------------------------------------------------------------
// ตัวอ่านค่าพื้นฐาน (ไม่ throw)
// ---------------------------------------------------------------------------
function asObj(v: unknown): Record<string, unknown> | null {
  let x = v
  if (typeof x === 'string') {
    try { x = JSON.parse(x) } catch { return null }
  }
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null
}
function asArr(v: unknown): unknown[] {
  let x = v
  if (typeof x === 'string') {
    try { x = JSON.parse(x) } catch { return [] }
  }
  return Array.isArray(x) ? x : []
}
function str(v: unknown, def = ''): string {
  if (typeof v === 'string') return v
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return def
}
function strN(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() === '' ? null : v
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return null
}
function numOr(v: unknown, def: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? n : def
}
function intOr(v: unknown, def: number): number {
  const n = numOr(v, NaN)
  return Number.isFinite(n) ? Math.trunc(n) : def
}
function intN(v: unknown): number | null {
  const n = numOr(v, NaN)
  return Number.isFinite(n) ? Math.trunc(n) : null
}
function bool(v: unknown, def = false): boolean {
  if (typeof v === 'boolean') return v
  if (v === 'true') return true
  if (v === 'false') return false
  return def
}
function oneOf<T extends string>(v: unknown, list: readonly T[], def: T): T {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : def
}
function oneOfN<T extends string>(v: unknown, list: readonly T[]): T | null {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : null
}
function dateKey(v: unknown): string {
  const s = str(v).trim()
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ''
}
function dateKeyN(v: unknown): string | null {
  return dateKey(v) || null
}
/** เวลา 'HH:MM' (ฐานข้อมูลอาจส่ง 'HH:MM:SS') ; อ่านไม่ได้ → null */
function hhmmN(v: unknown): string | null {
  const m = /^(\d{2}):(\d{2})/.exec(str(v).trim())
  return m ? `${m[1]}:${m[2]}` : null
}
function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}
function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n))
}
function normRot(n: number): number {
  const r = ((n % 360) + 360) % 360
  return round3(r) === 360 ? 0 : round3(r)
}
function idList(v: unknown): string[] {
  return asArr(v).map(x => str(x).trim()).filter(Boolean)
}

/** อ่านรายการ (array) ด้วยตัวอ่านรายตัว ทิ้งตัวที่อ่านไม่ได้ (null) */
export function parseSeatList<T>(raw: unknown, parse: (v: unknown) => T | null): T[] {
  const out: T[] = []
  for (const x of asArr(raw)) {
    const v = parse(x)
    if (v) out.push(v)
  }
  return out
}

// ---------------------------------------------------------------------------
// ผัง (LayoutDoc)
// ---------------------------------------------------------------------------
/** ผังเปล่า ห้องกว้าง w × ลึก d เมตร */
export function emptyLayout(w = 30, d = 20): LayoutDoc {
  return {
    v: 1,
    room: { w: clamp(numOr(w, 30), LAYOUT_LIMITS.roomMin, LAYOUT_LIMITS.roomMax), d: clamp(numOr(d, 20), LAYOUT_LIMITS.roomMin, LAYOUT_LIMITS.roomMax) },
    grid: 0.5,
    view_rot: 0,
    bg: null,
    items: [],
  }
}

/**
 * 12/12/2569 ขอบเขตรูปพื้นหลัง (เมตร) — ตรงกับ seat_check_layout ในฐานข้อมูล (fix-12: x, y −1000…1000 ; กว้าง/สูง 0.001…2000)
 * เทียบสเกล 2 จุดกรอกผิดหน่วย (เช่น เซนติเมตร) / ใส่ความกว้างมากกับรูปแนวตั้ง → เกินขอบเขต
 */
export const BG_LIMITS = { posMin: -1000, posMax: 1000, sizeMin: 0.001, sizeMax: 2000 } as const

/** ข้อผิดพลาดของรูปพื้นหลังที่เกินขอบเขต (ว่าง = บันทึกได้) — ตรวจค่าที่ปัด 3 ตำแหน่งแล้ว (ค่าที่ส่งจริง) */
export function bgLimitErrors(bg: Pick<LayoutBg, 'x' | 'y' | 'w' | 'h'>): string[] {
  const L = BG_LIMITS
  const out: string[] = []
  const hint = ' — กด "พอดีห้อง" ในหน้าต่างรูปพื้นหลัง หรือกดย้อนกลับ'
  const pos = (v: number) => Number.isFinite(v) && v >= L.posMin && v <= L.posMax
  const size = (v: number) => Number.isFinite(v) && v >= L.sizeMin && v <= L.sizeMax
  if (!pos(round3(bg.x)) || !pos(round3(bg.y))) out.push(`รูปพื้นหลัง: ตำแหน่งต้องอยู่ระหว่าง ${L.posMin} ถึง ${L.posMax} เมตร${hint}`)
  if (!size(round3(bg.w))) out.push(`รูปพื้นหลัง: ความกว้างต้องอยู่ระหว่าง ${L.sizeMin} ถึง ${L.sizeMax} เมตร${hint}`)
  if (!size(round3(bg.h))) out.push(`รูปพื้นหลัง: ความสูงต้องอยู่ระหว่าง ${L.sizeMin} ถึง ${L.sizeMax} เมตร${hint}`)
  return out
}

function parseBg(raw: unknown): LayoutBg | null {
  const o = asObj(raw)
  if (!o) return null
  const path = str(o.path).trim()
  if (!BG_PATH_RE.test(path)) return null
  const w = numOr(o.w, NaN)
  const h = numOr(o.h, NaN)
  if (!(w > 0) || !(h > 0)) return null
  return {
    path,
    x: numOr(o.x, 0),
    y: numOr(o.y, 0),
    w,
    h,
    opacity: clamp(numOr(o.opacity, 0.5), 0, 1),
    locked: bool(o.locked),
  }
}

/** เลขที่นั่งจาก JSON (ไม่ throw) — ไม่มี labels = ไม่มีเลขที่นั่ง */
function parseSeatNo(v: unknown): SeatNo | undefined {
  const o = asObj(v)
  const lo = o ? asObj(o.labels) : null
  if (!o || !lo) return undefined
  const labels: Record<string, string> = {}
  for (const [k, x] of Object.entries(lo)) if (CHAIR_KEY_RE.test(k) && typeof x === 'string' && x !== '') labels[k] = x
  const manual: Record<string, string> = {}
  for (const [k, x] of Object.entries(asObj(o.manual) ?? {})) {
    if (CHAIR_KEY_RE.test(k) && typeof x === 'string' && SEAT_LABEL_RE.test(x)) manual[k] = x
  }
  const prefix = typeof o.prefix === 'string' && o.prefix !== '' && SEAT_PREFIX_RE.test(o.prefix) ? o.prefix : undefined
  const first = intN(o.first)
  return {
    scheme: oneOf(o.scheme, SEATNO_SCHEMES, 'around'),
    start: typeof o.start === 'string' && CHAIR_KEY_RE.test(o.start) ? o.start : Object.keys(labels)[0] ?? 'a1',
    dir: o.dir === 'ccw' ? 'ccw' : 'cw',
    first: first !== null && first >= 0 && first <= 9999 ? first : 1,
    ...(prefix ? { prefix } : {}),
    ...(Object.keys(manual).length > 0 ? { manual } : {}),
    labels,
  }
}

function optText(o: Record<string, unknown>, key: string, max: number): string | undefined {
  const s = typeof o[key] === 'string' ? (o[key] as string) : ''
  return s.trim() === '' ? undefined : s.slice(0, max)
}

/** อ่านข้อมูลรวมโต๊ะ (fix-20) — ผิดรูปแบบ = null (ถือเป็นโต๊ะเดี่ยว) */
function parseMerge(v: unknown): TableMerge | null {
  const o = asObj(v)
  if (!o) return null
  const g = str(o.g).trim().toLowerCase()
  if (!SEAT_ITEM_ID_RE.test(g)) return null
  const ox = numOr(o.ox, NaN)
  const oy = numOr(o.oy, NaN)
  const orot = o.orot === undefined || o.orot === null ? 0 : numOr(o.orot, NaN)
  if (![ox, oy, orot].every(Number.isFinite) || Math.abs(ox) > 1000 || Math.abs(oy) > 1000) return null
  const code = typeof o.code === 'string' ? o.code.trim() : ''
  if (!code || textLen(code) > MERGE_CODE_MAX) return null
  return { g, ox: round3(ox), oy: round3(oy), orot: normRot(orot), code }
}

/** อ่านของ 1 ชิ้น (ตัวอ่านแบบยอมให้ผ่าน — เติมค่าเริ่มต้น/ตัดให้อยู่ในช่วง) ; id/ชนิดผิด หรือพิกัดไม่ใช่ตัวเลข → null */
function parseItem(raw: unknown): LayoutItem | null {
  const o = asObj(raw)
  if (!o) return null
  const id = str(o.id).trim().toLowerCase()
  if (!SEAT_ITEM_ID_RE.test(id)) return null
  const type = str(o.type)
  if (!ITEM_TYPE_SET.has(type)) return null
  const x = numOr(o.x, NaN)
  const y = numOr(o.y, NaN)
  const w = numOr(o.w, NaN)
  const h = numOr(o.h, NaN)
  if (![x, y, w, h].every(Number.isFinite)) return null
  const it: LayoutItem = {
    id,
    type: type as SeatItemType,
    x: round3(x),
    y: round3(y),
    w: round3(clamp(w, LAYOUT_LIMITS.sizeMin, LAYOUT_LIMITS.sizeMax)),
    h: round3(clamp(h, LAYOUT_LIMITS.sizeMin, LAYOUT_LIMITS.sizeMax)),
    rot: normRot(numOr(o.rot, 0)),
  }
  const label = optText(o, 'label', LAYOUT_LIMITS.labelMax)
  if (label !== undefined) it.label = label
  const labelEn = optText(o, 'label_en', LAYOUT_LIMITS.labelMax)
  if (labelEn !== undefined) it.label_en = labelEn
  if (typeof o.color === 'string' && COLOR_RE.test(o.color)) it.color = o.color
  if (o.locked === true) it.locked = true
  if (o.fixed === true) it.fixed = true
  if (typeof o.pub === 'boolean') it.pub = o.pub
  if (o.main === true) it.main = true
  if (it.type === 'table') {
    it.shape = oneOf(o.shape, SHAPES, 'round')
    it.role = oneOf(o.role, ROLES, 'guest')
    const prefix = str(o.prefix).trim()
    if (prefix && PREFIX_RE.test(prefix)) it.prefix = prefix
    const num = intN(o.num)
    if (num !== null && num >= 0 && num <= 9999) it.num = num
    const name = optText(o, 'name', LAYOUT_LIMITS.nameMax)
    if (name !== undefined) it.name = name
    const nameEn = optText(o, 'name_en', LAYOUT_LIMITS.nameMax)
    if (nameEn !== undefined) it.name_en = nameEn
    it.seats = clamp(intOr(o.seats, 10), 1, LAYOUT_LIMITS.seatsMax)
    const stoves = intN(o.stoves)
    if (stoves !== null && stoves > 0) it.stoves = clamp(stoves, 0, 10)
    const hint = optText(o, 'hint', LAYOUT_LIMITS.hintMax)
    if (hint !== undefined) it.hint = hint
    const hintEn = optText(o, 'hint_en', LAYOUT_LIMITS.hintMax)
    if (hintEn !== undefined) it.hint_en = hintEn
    const seatno = parseSeatNo(o.seatno)
    if (seatno) it.seatno = seatno
    const merge = parseMerge(o.merge)
    if (merge) it.merge = merge
  }
  return it
}

/**
 * อ่านผังจาก JSON (object หรือข้อความ) — ไม่ throw: ของที่อ่านไม่ได้ถูกทิ้ง, id ซ้ำเก็บตัวแรก, ค่าที่ขาดเติมค่าเริ่มต้น
 * อ่านไม่ได้ทั้งก้อน → ผังเปล่า 30 × 20 ม.
 */
export function parseLayoutDoc(raw: unknown): LayoutDoc {
  const o = asObj(raw)
  if (!o) return emptyLayout()
  const room = asObj(o.room) ?? {}
  const vr = intOr(o.view_rot, 0)
  const doc: LayoutDoc = {
    v: 1,
    room: {
      w: round3(clamp(numOr(room.w, 30), LAYOUT_LIMITS.roomMin, LAYOUT_LIMITS.roomMax)),
      d: round3(clamp(numOr(room.d, 20), LAYOUT_LIMITS.roomMin, LAYOUT_LIMITS.roomMax)),
    },
    grid: round3(clamp(numOr(o.grid, 0.5), 0.1, 5)),
    view_rot: (VIEW_ROTS as readonly number[]).includes(vr) ? (vr as 0 | 90 | 180 | 270) : 0,
    bg: parseBg(o.bg),
    items: [],
  }
  const seen = new Set<string>()
  for (const r of asArr(o.items)) {
    const it = parseItem(r)
    if (!it || seen.has(it.id)) continue
    seen.add(it.id)
    doc.items.push(it)
    if (doc.items.length >= LAYOUT_LIMITS.maxItems) break
  }
  doc.items = syncMerges(doc.items)
  return doc
}

function itemTag(i: number, type: unknown): string {
  return `รายการที่ ${i + 1} (${typeof type === 'string' && type ? type : '?'})`
}
// ช่องว่าง/อักขระมองไม่เห็นหัวท้าย — ชุดเดียวกับ product_clean_text ในฐานข้อมูล (ผังที่ทำมาตรฐานแล้วต้องตรงกับที่ฐานข้อมูลเก็บทุกตัวอักษร)
const EDGE_SPACE_RE = /^[\u0009-\u000d\u0020\u0085\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]+|[\u0009-\u000d\u0020\u0085\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]+$/g
function textErr(o: Record<string, unknown>, key: string, max: number, tag: string, label: string, errors: string[]): string | undefined {
  const raw = o[key]
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'string') { errors.push(`${tag}: ${label}ต้องเป็นข้อความ`); return undefined }
  const v = raw.replace(EDGE_SPACE_RE, '')
  if (v === '') return undefined
  if (Array.from(v).length > max) { errors.push(`${tag}: ${label}ยาวเกิน ${max} ตัวอักษร`); return undefined }
  return v
}
/** ตรวจเลขที่นั่งของโต๊ะ 1 ตัว (เกณฑ์/ข้อความเดียวกับ seat_check_seatno ในฐานข้อมูล) — ผิด = ใส่ errors ; คืนค่าที่ทำมาตรฐานแล้ว */
function checkSeatNo(raw: unknown, where: string, shape: SeatTableShape, seats: number, errors: string[]): SeatNo | undefined {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null
  if (!o) { errors.push(`${where}: เลขที่นั่งไม่ถูกต้อง`); return undefined }
  const scheme = oneOfN(o.scheme, SEATNO_SCHEMES)
  if (!scheme) { errors.push(`${where}: รูปแบบเลขที่นั่งไม่ถูกต้อง`); return undefined }
  if (scheme !== 'around' && shape !== 'rect') errors.push(`${where}: โต๊ะกลม/สี่เหลี่ยมจัตุรัสใช้เลขแบบวนรอบโต๊ะเท่านั้น`)
  let dir: 'cw' | 'ccw' = 'cw'
  if (o.dir !== undefined && o.dir !== null) {
    if (o.dir === 'cw' || o.dir === 'ccw') dir = o.dir
    else errors.push(`${where}: ทิศทางเลขที่นั่งไม่ถูกต้อง`)
  }
  const first = typeof o.first === 'number' && Number.isInteger(o.first) && o.first >= 0 && o.first <= 9999 ? o.first : null
  if (first === null) errors.push(`${where}: เลขที่นั่งแรกต้องเป็น 0–9999`)
  let prefix: string | undefined
  if (o.prefix !== undefined && o.prefix !== null) {
    if (typeof o.prefix === 'string' && SEAT_PREFIX_RE.test(o.prefix)) prefix = o.prefix || undefined
    else errors.push(`${where}: อักษรนำหน้าเลขที่นั่งใช้ได้เฉพาะตัวอักษร/ตัวเลข ไม่เกิน 3 ตัว`)
  }
  const lo = o.labels && typeof o.labels === 'object' && !Array.isArray(o.labels) ? (o.labels as Record<string, unknown>) : null
  if (!lo) { errors.push(`${where}: ยังไม่มีเลขของเก้าอี้ — เปิดตัวแก้ผังแล้วบันทึกใหม่`); return undefined }
  const keys = seatChairKeys(shape, seats)
  const lk = Object.keys(lo)
  if (lk.length !== keys.length || lk.some(k => !keys.includes(k))) {
    errors.push(`${where}: เลขที่นั่งไม่ตรงกับเก้าอี้ของโต๊ะ (ต้องมีครบ ${seats} ที่) — เปิดตัวแก้ผังแล้วบันทึกใหม่`)
  }
  const labels: Record<string, string> = {}
  const seen = new Set<string>()
  for (const k of lk.slice().sort()) {
    const v = lo[k]
    if (typeof v !== 'string' || !SEAT_LABEL_RE.test(v)) {
      errors.push(`${where}: เลขที่นั่ง "${String(v ?? '').slice(0, 12)}" ใช้ได้เฉพาะตัวอักษร/ตัวเลข 1–8 ตัว`)
      continue
    }
    if (seen.has(v.toUpperCase())) errors.push(`${where}: เลขที่นั่ง ${v} ซ้ำกัน`)
    seen.add(v.toUpperCase())
    labels[k] = v
  }
  const start = typeof o.start === 'string' && keys.includes(o.start) ? o.start : null
  if (!start) errors.push(`${where}: เก้าอี้เริ่มต้นไม่ถูกต้อง`)
  let manual: Record<string, string> | undefined
  if (o.manual !== undefined && o.manual !== null) {
    const mo = typeof o.manual === 'object' && !Array.isArray(o.manual) ? (o.manual as Record<string, unknown>) : null
    const entries = mo ? Object.entries(mo) : []
    if (!mo || entries.some(([k, v]) => !keys.includes(k) || typeof v !== 'string' || !SEAT_LABEL_RE.test(v))) {
      errors.push(`${where}: เลขที่แก้เองไม่ถูกต้อง`)
    } else if (entries.length > 0) {
      manual = Object.fromEntries(entries) as Record<string, string>
    }
  }
  return {
    scheme, start: start ?? keys[0] ?? 'a1', dir, first: first ?? 1,
    ...(prefix ? { prefix } : {}), ...(manual ? { manual } : {}), labels,
  }
}
function utf8Bytes(s: string): number {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length
  return s.length * 3
}

/**
 * ตรวจ + ทำผังให้เป็นรูปแบบมาตรฐาน ด้วยเกณฑ์เดียวกับ seat_check_layout ในฐานข้อมูล (บันทึกแล้วจะไม่ถูกปฏิเสธเพราะรูปแบบ)
 * คืน doc ที่ทำมาตรฐานแล้ว (ทิ้งช่องที่ไม่รู้จัก, มุมหมุน mod 360, ตัวเลขปัด 3 ตำแหน่ง) + errors ภาษาไทย (ว่าง = ส่งบันทึกได้)
 * ไม่ throw ; ข้อผิดพลาดบอกลำดับและชนิดของชิ้น เช่น "รายการที่ 12 (table): จำนวนที่นั่งต้องเป็น 1–60"
 */
export function normalizeLayout(input: unknown): { doc: LayoutDoc; errors: string[] } {
  const errors: string[] = []
  const L = LAYOUT_LIMITS
  const o = asObj(input)
  if (!o) return { doc: emptyLayout(), errors: ['ข้อมูลผังไม่ถูกต้อง'] }
  if (o.v !== undefined && o.v !== 1) errors.push('รุ่นของผังไม่รองรับ')
  const room = asObj(o.room)
  const rw = numOr(room?.w, NaN)
  const rd = numOr(room?.d, NaN)
  if (!Number.isFinite(rw) || rw < L.roomMin || rw > L.roomMax) errors.push(`ความกว้างห้องต้องเป็น ${L.roomMin}–${L.roomMax} เมตร`)
  if (!Number.isFinite(rd) || rd < L.roomMin || rd > L.roomMax) errors.push(`ความลึกห้องต้องเป็น ${L.roomMin}–${L.roomMax} เมตร`)
  const roomW = Number.isFinite(rw) ? round3(clamp(rw, L.roomMin, L.roomMax)) : 30
  const roomD = Number.isFinite(rd) ? round3(clamp(rd, L.roomMin, L.roomMax)) : 20
  const gridRaw = o.grid === undefined || o.grid === null ? 0.5 : numOr(o.grid, NaN)
  if (!Number.isFinite(gridRaw) || gridRaw < 0.1 || gridRaw > 5) errors.push('ขนาดช่องกริดต้องเป็น 0.1–5 เมตร')
  const vr = o.view_rot === undefined || o.view_rot === null ? 0 : numOr(o.view_rot, NaN)
  if (!(VIEW_ROTS as readonly number[]).includes(vr)) errors.push('ทิศของแผนที่แขกต้องเป็น 0, 90, 180 หรือ 270 องศา')
  let bg: LayoutBg | null = null
  if (o.bg !== undefined && o.bg !== null) {
    bg = parseBg(o.bg)
    if (!bg) errors.push('ข้อมูลรูปพื้นหลังไม่ถูกต้อง')
    else {
      bg = { ...bg, x: round3(bg.x), y: round3(bg.y), w: round3(bg.w), h: round3(bg.h), opacity: round3(bg.opacity) }
      // 12/12/2569 (ผลตรวจรอบ 3) ขอบเขตเดียวกับ seat_check_layout — เดิมไม่ตรวจ ส่งไปแล้วฐานข้อมูลปฏิเสธทุกครั้ง (บันทึกอัตโนมัติวนพัง)
      errors.push(...bgLimitErrors(bg))
    }
  }
  const rawItems = o.items === undefined ? [] : o.items
  if (!Array.isArray(rawItems)) errors.push('รายการของในผังไม่ถูกต้อง')
  const list = Array.isArray(rawItems) ? rawItems : []
  if (list.length > L.maxItems) errors.push(`ของในผังมากเกินไป (สูงสุด ${L.maxItems} ชิ้น)`)
  const items: LayoutItem[] = []
  const ids = new Set<string>()
  const codes = new Map<string, number>()
  list.forEach((r, i) => {
    const io = asObj(r)
    if (!io) { errors.push(`รายการที่ ${i + 1}: ข้อมูลไม่ถูกต้อง`); return }
    const tag = itemTag(i, io.type)
    const id = str(io.id).trim()
    if (!SEAT_ITEM_ID_RE.test(id)) { errors.push(`${tag}: รหัสไม่ถูกต้อง`); return }
    if (ids.has(id)) { errors.push(`${tag}: รหัสซ้ำกับชิ้นอื่น`); return }
    ids.add(id)
    if (typeof io.type !== 'string' || !ITEM_TYPE_SET.has(io.type)) { errors.push(`${tag}: ชนิดของไม่รู้จัก`); return }
    const type = io.type as SeatItemType
    const nums = { x: numOr(io.x, NaN), y: numOr(io.y, NaN), w: numOr(io.w, NaN), h: numOr(io.h, NaN), rot: io.rot === undefined ? 0 : numOr(io.rot, NaN) }
    if (!Object.values(nums).every(Number.isFinite)) { errors.push(`${tag}: ตำแหน่ง/ขนาด/มุมต้องเป็นตัวเลข`); return }
    if (nums.x < -L.margin || nums.x > roomW + L.margin || nums.y < -L.margin || nums.y > roomD + L.margin) {
      errors.push(`${tag}: อยู่นอกห้องเกิน ${L.margin} เมตร`)
    }
    if (nums.w < L.sizeMin || nums.w > L.sizeMax || nums.h < L.sizeMin || nums.h > L.sizeMax) {
      errors.push(`${tag}: กว้าง/ยาวต้องเป็น ${L.sizeMin}–${L.sizeMax} เมตร`)
    }
    const it: LayoutItem = {
      id, type,
      x: round3(nums.x), y: round3(nums.y),
      w: round3(clamp(nums.w, L.sizeMin, L.sizeMax)), h: round3(clamp(nums.h, L.sizeMin, L.sizeMax)),
      rot: normRot(nums.rot),
    }
    const label = textErr(io, 'label', L.labelMax, tag, 'ชื่อที่แสดง', errors)
    if (label !== undefined) it.label = label
    const labelEn = textErr(io, 'label_en', L.labelMax, tag, 'ชื่อภาษาอังกฤษ', errors)
    if (labelEn !== undefined) it.label_en = labelEn
    if (io.color !== undefined && io.color !== null) {
      if (typeof io.color === 'string' && COLOR_RE.test(io.color)) it.color = io.color
      else errors.push(`${tag}: สีต้องเป็นรูปแบบ #RRGGBB`)
    }
    for (const k of ['locked', 'fixed', 'pub', 'main'] as const) {
      const v = io[k]
      if (v === undefined || v === null) continue
      if (typeof v !== 'boolean') { errors.push(`${tag}: ค่า ${k} ต้องเป็นจริง/เท็จ`); continue }
      if (k === 'pub') it.pub = v
      else if (v) it[k] = true
    }
    if (type === 'table') {
      const shape = oneOfN(io.shape, SHAPES)
      if (!shape) errors.push(`${tag}: รูปทรงโต๊ะต้องเป็น กลม/ยาว/สี่เหลี่ยม`)
      it.shape = shape ?? 'round'
      const role = oneOfN(io.role, ROLES)
      if (!role) errors.push(`${tag}: ประเภทโต๊ะไม่ถูกต้อง`)
      it.role = role ?? 'guest'
      if (io.prefix !== undefined && io.prefix !== null && io.prefix !== '') {
        if (typeof io.prefix === 'string' && PREFIX_RE.test(io.prefix)) it.prefix = io.prefix
        else errors.push(`${tag}: อักษรนำหน้าเลขโต๊ะต้องเป็นตัวอักษร/ตัวเลข ไม่เกิน 4 ตัว`)
      }
      if (io.num !== undefined && io.num !== null) {
        const n = numOr(io.num, NaN)
        if (Number.isInteger(n) && n >= 0 && n <= 9999) it.num = n
        else errors.push(`${tag}: เลขโต๊ะต้องเป็นจำนวนเต็ม 0–9999`)
      }
      const name = textErr(io, 'name', L.nameMax, tag, 'ชื่อโต๊ะ', errors)
      if (name !== undefined) it.name = name
      const nameEn = textErr(io, 'name_en', L.nameMax, tag, 'ชื่อโต๊ะภาษาอังกฤษ', errors)
      if (nameEn !== undefined) it.name_en = nameEn
      const seats = numOr(io.seats, NaN)
      if (!Number.isInteger(seats) || seats < 1 || seats > L.seatsMax) {
        errors.push(`${tag}: จำนวนที่นั่งต้องเป็น 1–${L.seatsMax}`)
        it.seats = clamp(Number.isFinite(seats) ? Math.round(seats) : 10, 1, L.seatsMax)
      } else it.seats = seats
      if (io.stoves !== undefined && io.stoves !== null) {
        const s = numOr(io.stoves, NaN)
        if (Number.isInteger(s) && s >= 0 && s <= 10) { if (s > 0) it.stoves = s }
        else errors.push(`${tag}: จำนวนเตาต้องเป็น 0–10`)
      }
      const hint = textErr(io, 'hint', L.hintMax, tag, 'คำบอกทาง', errors)
      if (hint !== undefined) it.hint = hint
      const hintEn = textErr(io, 'hint_en', L.hintMax, tag, 'คำบอกทางภาษาอังกฤษ', errors)
      if (hintEn !== undefined) it.hint_en = hintEn
      if (io.seatno !== undefined && io.seatno !== null) {
        const where = it.num !== undefined ? `โต๊ะ ${tableCode(it)}` : it.name ? `โต๊ะ ${it.name}` : tag
        const seatno = checkSeatNo(io.seatno, where, it.shape, it.seats ?? 0, errors)
        if (seatno) it.seatno = seatno
      }
      if (it.num !== undefined) {
        const code = tableCode(it)
        const prev = codes.get(code.toLowerCase())
        if (prev !== undefined) errors.push(`เลขโต๊ะ ${code} ซ้ำกัน`)
        else codes.set(code.toLowerCase(), i)
      }
      if (io.merge !== undefined && io.merge !== null) {
        const merge = parseMerge(io.merge)
        if (merge) it.merge = merge
        else errors.push(`${tag}: ข้อมูลการรวมโต๊ะไม่ถูกต้อง`)
      }
    }
    items.push(it)
  })
  const doc: LayoutDoc = {
    v: 1,
    room: { w: roomW, d: roomD },
    grid: Number.isFinite(gridRaw) ? round3(clamp(gridRaw, 0.1, 5)) : 0.5,
    view_rot: (VIEW_ROTS as readonly number[]).includes(vr) ? (vr as 0 | 90 | 180 | 270) : 0,
    bg,
    items: syncMerges(items),
  }
  if (utf8Bytes(JSON.stringify(doc)) > LAYOUT_MAX_BYTES) errors.push('ผังใหญ่เกินไป — ลดจำนวนของหรือข้อความในผัง')
  // ข้อผิดพลาดซ้ำ (เช่นเลขโต๊ะซ้ำหลายคู่) แสดงครั้งเดียว
  return { doc, errors: Array.from(new Set(errors)) }
}

// ---------------------------------------------------------------------------
// โต๊ะ
// ---------------------------------------------------------------------------
type TableLike = Pick<LayoutItem, 'type'> & Partial<Pick<LayoutItem, 'prefix' | 'num' | 'name'>> & { code?: string }

export function isTable(item: { type: string } | null | undefined): boolean {
  return !!item && item.type === 'table'
}

/** โต๊ะทั้งหมดในผัง (ตามลำดับในผัง) */
export function tablesOf(doc: Pick<LayoutDoc, 'items'> | null | undefined): LayoutItem[] {
  return (doc?.items ?? []).filter(it => it.type === 'table')
}

/** รหัสโต๊ะ: มีเลข = อักษรนำหน้า + เลข ("A1", "12") ; ไม่มีเลข = ชื่อโต๊ะ ; ของสาธารณะที่มี code อยู่แล้วใช้ตามนั้น */
export function tableCode(item: TableLike): string {
  if (typeof item.code === 'string' && item.code) return item.code
  if (typeof item.num === 'number' && Number.isFinite(item.num)) return `${item.prefix ?? ''}${item.num}`
  return (item.name ?? '').trim()
}

// ---------------------------------------------------------------------------
// รวมโต๊ะ (supabase-fix-20) — ตัวช่วยที่ไม่ต้องใช้รูปทรงเก้าอี้ (ย้ายโต๊ะมาต่อกัน/แยก อยู่ที่ lib/seatingMerge.ts)
// ---------------------------------------------------------------------------
/** เรียงรหัสโต๊ะแบบคน (C2 ก่อน C10) */
export function compareTableCodes(a: string, b: string): number {
  return a.localeCompare(b, 'th', { numeric: true, sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0)
}

/** ความยาวข้อความแบบนับตัวอักษรจริง (อีโมจิ = 1 ตัว เหมือน char_length ของฐานข้อมูล) */
export function textLen(s: string): number {
  return Array.from(s).length
}

/** รหัสรวมของกลุ่ม เช่น "C22,C23" (เรียงแบบคน) — ยาวเกิน MERGE_CODE_MAX ตัดท้ายเป็น "…" (ตัดทีละตัวอักษรจริง ไม่ผ่าอีโมจิ) */
export function mergeCodeOf(list: readonly TableLike[]): string {
  const joined = list.map(t => tableCode(t) || '?').sort(compareTableCodes).join(',')
  const cps = Array.from(joined)
  return cps.length <= MERGE_CODE_MAX ? joined : `${cps.slice(0, MERGE_CODE_MAX - 1).join('')}…`
}

/** รหัสโต๊ะที่แสดงบนผังภาพรวม/ผังสถานที่: โต๊ะที่รวมกัน = "C22,C23" ; โต๊ะเดี่ยว = รหัสของตัวเอง */
export function displayCode(item: TableLike & { merge?: TableMerge }): string {
  return item.merge?.code || tableCode(item)
}

/** กลุ่มโต๊ะที่รวมกัน: id กลุ่ม → โต๊ะในกลุ่ม (ตามลำดับในผัง) — เฉพาะกลุ่มที่มี ≥ 2 ตัว */
export function mergeGroups(items: readonly LayoutItem[]): Map<string, LayoutItem[]> {
  const m = new Map<string, LayoutItem[]>()
  for (const it of items) {
    if (it.type !== 'table' || !it.merge) continue
    const a = m.get(it.merge.g)
    if (a) a.push(it)
    else m.set(it.merge.g, [it])
  }
  for (const [g, a] of Array.from(m.entries())) if (a.length < 2) m.delete(g)
  return m
}

/** โต๊ะทั้งกลุ่มของโต๊ะนี้ (ไม่ได้รวม = [ตัวเอง]) */
export function mergeGroupOf(items: readonly LayoutItem[], id: string): LayoutItem[] {
  const it = items.find(x => x.id === id)
  if (!it) return []
  if (it.type !== 'table' || !it.merge) return [it]
  const g = it.merge.g
  const list = items.filter(x => x.type === 'table' && x.merge?.g === g)
  return list.length >= 2 ? list : [it]
}

/**
 * ทำกลุ่มรวมโต๊ะให้ถูกต้องเสมอ (เรียกทุกครั้งที่อ่าน/ตรวจผัง) — ไม่ขยับตำแหน่งโต๊ะ
 *   รูปทรงปนกัน (เปลี่ยนทรงโต๊ะหนึ่งตัว) = เฉพาะตัวที่ต่างทรงหลุดจากกลุ่ม (ทรงที่มีมากสุดอยู่ต่อ ; เท่ากัน = ทรงของโต๊ะหลัก)
 *   เหลือตัวเดียว = เลิกรวม ; โต๊ะหลักหายไป/หลุด = ใช้ตัวแรกในผังเป็นโต๊ะหลัก ; รหัสรวมคำนวณใหม่จากเลขโต๊ะปัจจุบัน
 *   ไม่มีอะไรเปลี่ยน = คืน array เดิม
 */
export function syncMerges(items: LayoutItem[]): LayoutItem[] {
  const groups = new Map<string, LayoutItem[]>()
  let stray = false
  for (const it of items) {
    if (!it.merge) continue
    if (it.type !== 'table') { stray = true; continue }
    const a = groups.get(it.merge.g)
    if (a) a.push(it)
    else groups.set(it.merge.g, [it])
  }
  if (groups.size === 0 && !stray) return items
  const fix = new Map<string, TableMerge | null>()
  for (const it of items) if (it.merge && it.type !== 'table') fix.set(it.id, null)
  for (const [g, all] of Array.from(groups.entries())) {
    const shapeOf = (t: LayoutItem) => t.shape ?? 'round'
    const count = new Map<SeatTableShape, number>()
    for (const t of all) count.set(shapeOf(t), (count.get(shapeOf(t)) ?? 0) + 1)
    let keep = shapeOf(all.find(t => t.id === g) ?? all[0])
    for (const [s, n] of Array.from(count.entries())) if (n > (count.get(keep) ?? 0)) keep = s
    const list = all.filter(t => shapeOf(t) === keep)
    for (const t of all) if (shapeOf(t) !== keep) fix.set(t.id, null)
    if (list.length < 2) {
      for (const t of list) fix.set(t.id, null)
      continue
    }
    const g2 = list.some(t => t.id === g) ? g : list[0].id
    const code = mergeCodeOf(list)
    for (const t of list) {
      const m = t.merge as TableMerge
      if (m.g !== g2 || m.code !== code) fix.set(t.id, { ...m, g: g2, code })
    }
  }
  if (fix.size === 0) return items
  return items.map(it => {
    if (!fix.has(it.id)) return it
    const m = fix.get(it.id)
    const next: LayoutItem = { ...it }
    delete next.merge
    if (m) next.merge = m
    return next
  })
}

/** ชื่อโต๊ะที่แสดง: มีชื่อ = ชื่อ (อังกฤษใช้ name_en ถ้ามี) ; ไม่มี = "โต๊ะ A1" / "Table A1" */
export function tableTitle(item: TableLike & { name_en?: string }, lang: SeatLang = 'th'): string {
  const name = (item.name ?? '').trim()
  const nameEn = (item.name_en ?? '').trim()
  if (lang === 'en' && nameEn) return nameEn
  if (name) return name
  const code = tableCode(item)
  return lang === 'en' ? `Table ${code}`.trim() : `โต๊ะ ${code}`.trim()
}

/** สถานะความเต็มของโต๊ะ (§6) */
export function fillState(fill: number, seats: number): SeatFillState {
  if (fill > seats) return 'over'
  if (fill === seats) return 'full'
  if (fill <= seats - 2 || (seats > 0 && fill / seats < 0.8)) return 'free'
  return 'near'
}

/** ข้อความความเต็มที่แสดงคู่กับสี: "8/10", "เต็ม 10/10", "เกิน 2 (12/10)" */
export function fillText(f: Pick<SeatTableFill, 'fill' | 'seats' | 'state'>): string {
  if (f.state === 'over') return `เกิน ${f.fill - f.seats} (${f.fill}/${f.seats})`
  if (f.state === 'full') return `เต็ม ${f.fill}/${f.seats}`
  return `${f.fill}/${f.seats}`
}

function bestCounts(p: SeatNeedInput): [number, number] {
  // เหมือน seat_party_need: มีตัวเลขมาจริงช่องใดช่องหนึ่ง = เช็คอินแล้ว
  const arrived = (p.arrived_adults !== null && p.arrived_adults !== undefined) || (p.arrived_kids !== null && p.arrived_kids !== undefined)
  if (arrived) {
    return [Math.max(0, p.arrived_adults ?? 0), Math.max(0, p.arrived_kids ?? 0)]
  }
  if (p.rsvp === 'yes' && p.rsvp_adults !== null && p.rsvp_adults !== undefined) {
    return [Math.max(0, p.rsvp_adults), Math.max(0, p.rsvp_kids ?? 0)]
  }
  return [Math.max(0, p.adults ?? 0), Math.max(0, p.kids ?? 0)]
}

/**
 * จำนวนที่นั่งที่กลุ่มนี้ใช้ (§6 ตรงกับ seat_party_need ในฐานข้อมูล):
 * เช็คอินแล้ว = จำนวนที่มาจริง (นั่งโต๊ะจริง แม้เคยตอบไม่มา/ยังรอตรวจ) ; ไม่มา หรือรอตรวจ = 0 ;
 * นอกนั้น จำนวนที่ตอบรับว่ามา > จำนวนที่เชิญ ; เด็กนับที่นั่งเมื่อ kidsTakeSeat
 */
export function partyNeed(p: SeatNeedInput, kidsTakeSeat: boolean): number {
  const arrived = (p.arrived_adults !== null && p.arrived_adults !== undefined) || (p.arrived_kids !== null && p.arrived_kids !== undefined)
  if (!arrived && (p.rsvp === 'no' || p.needs_review)) return 0
  const [a, k] = bestCounts(p)
  return a + (kidsTakeSeat ? k : 0)
}

/** จำนวนคนของกลุ่ม (ผู้ใหญ่ + เด็ก) จากตัวเลขที่รู้ล่าสุด — ไม่สนใจสถานะไม่มา/รอตรวจ */
export function partySize(p: SeatNeedInput): number {
  const [a, k] = bestCounts(p)
  return a + k
}

/** ความเต็มของทุกโต๊ะในผัง (โต๊ะไม่มีแขก = fill 0) — แขกที่ table_id ไม่อยู่ในผังไม่ถูกนับ */
export function tableFills(
  doc: Pick<LayoutDoc, 'items'> | null | undefined,
  parties: readonly (SeatNeedInput & { table_id: string | null })[],
  kidsTakeSeat: boolean,
): Map<string, SeatTableFill> {
  const sums = new Map<string, number>()
  const tables = tablesOf(doc)
  for (const t of tables) sums.set(t.id, 0)
  for (const p of parties) {
    if (!p.table_id || !sums.has(p.table_id)) continue
    sums.set(p.table_id, (sums.get(p.table_id) ?? 0) + partyNeed(p, kidsTakeSeat))
  }
  const out = new Map<string, SeatTableFill>()
  for (const t of tables) {
    const seats = t.seats ?? 0
    const fill = sums.get(t.id) ?? 0
    out.set(t.id, { seats, fill, free: Math.max(0, seats - fill), state: fillState(fill, seats) })
  }
  return out
}

// ---------------------------------------------------------------------------
// ตัวอ่านข้อมูลจาก RPC
// ---------------------------------------------------------------------------
export const DEFAULT_SEAT_SETTINGS: SeatSettings = {
  shop_name: DEFAULT_SEATING_SHOP_NAME,
  logo_path: null,
  logo_url_path: null,
  phone: null,
  line_url: null,
  public_base_url: null,
  default_window_days: 30,
  default_retention_days: 90,
  default_spare_seats: 1,
  kids_take_seat: true,
  updated_at: '',
}

/** ตั้งค่าร้าน (seat_get_settings / seat_save_settings) — อ่านไม่ได้ = ค่าเริ่มต้นทุกช่อง */
export function parseSeatSettings(raw: unknown): SeatSettings {
  const o = asObj(raw)
  if (!o) return { ...DEFAULT_SEAT_SETTINGS }
  const d = DEFAULT_SEAT_SETTINGS
  return {
    shop_name: str(o.shop_name).trim() || d.shop_name,
    logo_path: strN(o.logo_path),
    logo_url_path: strN(o.logo_url_path),
    phone: strN(o.phone),
    line_url: strN(o.line_url),
    public_base_url: strN(o.public_base_url),
    default_window_days: clamp(intOr(o.default_window_days, d.default_window_days), 1, 365),
    default_retention_days: clamp(intOr(o.default_retention_days, d.default_retention_days), 7, 3650),
    default_spare_seats: clamp(intOr(o.default_spare_seats, d.default_spare_seats), 0, 10),
    kids_take_seat: bool(o.kids_take_seat, d.kids_take_seat),
    updated_at: str(o.updated_at),
  }
}

function layoutTotals(doc: LayoutDoc): { tables: number; seats: number } {
  const t = tablesOf(doc)
  return { tables: t.length, seats: t.reduce((s, x) => s + (x.seats ?? 0), 0) }
}

export function parseSeatVenue(raw: unknown): SeatVenue | null {
  const o = asObj(raw)
  if (!o) return null
  const id = str(o.id).trim()
  if (!id) return null
  const layout = parseLayoutDoc(o.layout)
  const totals = layoutTotals(layout)
  return {
    id,
    name: str(o.name),
    note: strN(o.note),
    address: strN(o.address),
    map_url: strN(o.map_url),
    layout,
    is_seed: bool(o.is_seed),
    archived: bool(o.archived),
    tables: intOr(o.tables, totals.tables),
    seats: intOr(o.seats, totals.seats),
    created_at: str(o.created_at),
    updated_at: str(o.updated_at),
    linked_event: parseSeatEventBrief(o.linked_event),
  }
}

/** งานแบบย่อ {id, name1, name2, event_date} (fix-15) — ไม่มี/อ่านไม่ได้ = null */
export function parseSeatEventBrief(raw: unknown): SeatEventBrief | null {
  const o = asObj(raw)
  if (!o) return null
  const id = str(o.id).trim()
  if (!id) return null
  return { id, name1: str(o.name1), name2: str(o.name2), event_date: dateKey(o.event_date) }
}

const PUBLIC_STATES = ['ok', 'draft', 'closed'] as const
const EVENT_STATUSES: readonly SeatEventStatus[] = ['draft', 'published', 'closed']

function parseSchedule(raw: unknown): SeatScheduleRow[] {
  const out: SeatScheduleRow[] = []
  for (const r of asArr(raw)) {
    const o = asObj(r)
    if (!o) continue
    const label = str(o.label).trim()
    const time = hhmmN(o.time) ?? ''
    if (!label && !time) continue
    out.push({ time, label, label_en: strN(o.label_en) })
    if (out.length >= 20) break
  }
  return out
}

export function parseSeatEvent(raw: unknown): SeatEvent | null {
  const o = asObj(raw)
  if (!o) return null
  const id = str(o.id).trim()
  if (!id) return null
  return {
    id,
    slug: str(o.slug),
    name1: str(o.name1),
    name2: str(o.name2),
    name1_en: strN(o.name1_en),
    name2_en: strN(o.name2_en),
    event_date: dateKey(o.event_date),
    start_time: hhmmN(o.start_time),
    venue_id: strN(o.venue_id),
    venue_name: strN(o.venue_name),
    venue_address: strN(o.venue_address),
    map_url: strN(o.map_url),
    status: oneOf(o.status, EVENT_STATUSES, 'draft'),
    archived: bool(o.archived),
    layout: parseLayoutDoc(o.layout),
    layout_rev: Math.max(1, intOr(o.layout_rev, 1)),
    layout_saved_at: str(o.layout_saved_at),
    lookup_enabled: bool(o.lookup_enabled, true),
    rsvp_enabled: bool(o.rsvp_enabled),
    rsvp_open_enabled: bool(o.rsvp_open_enabled),
    rsvp_deadline: dateKeyN(o.rsvp_deadline),
    rsvp_allow_more: bool(o.rsvp_allow_more),
    show_tablemates: bool(o.show_tablemates, true),
    en_enabled: bool(o.en_enabled, true),
    welcome_text: strN(o.welcome_text),
    welcome_text_en: strN(o.welcome_text_en),
    schedule: parseSchedule(o.schedule),
    announcement: strN(o.announcement),
    announcement_en: strN(o.announcement_en),
    wifi_name: strN(o.wifi_name),
    wifi_pass: strN(o.wifi_pass),
    guest_window_days: clamp(intOr(o.guest_window_days, 30), 1, 365),
    spare_seats: clamp(intOr(o.spare_seats, 1), 0, 10),
    kids_take_seat: bool(o.kids_take_seat, true),
    note: strN(o.note),
    purged_at: strN(o.purged_at),
    public_state: oneOf(o.public_state, PUBLIC_STATES, 'draft'),
    created_at: str(o.created_at),
    updated_at: str(o.updated_at),
    layout_linked: bool(o.layout_linked),
    layout_venue_name: strN(o.layout_venue_name),
  }
}

export function parseSeatEventSummary(raw: unknown): SeatEventSummary | null {
  const o = asObj(raw)
  if (!o) return null
  const id = str(o.id).trim()
  if (!id) return null
  return {
    id,
    slug: str(o.slug),
    name1: str(o.name1),
    name2: str(o.name2),
    event_date: dateKey(o.event_date),
    start_time: hhmmN(o.start_time),
    venue_name: strN(o.venue_name),
    status: oneOf(o.status, EVENT_STATUSES, 'draft'),
    archived: bool(o.archived),
    public_state: oneOf(o.public_state, PUBLIC_STATES, 'draft'),
    parties: Math.max(0, intOr(o.parties, 0)),
    people_expected: Math.max(0, intOr(o.people_expected, 0)),
    assigned_parties: Math.max(0, intOr(o.assigned_parties, 0)),
    checked_in_people: Math.max(0, intOr(o.checked_in_people, 0)),
    tables: Math.max(0, intOr(o.tables, 0)),
    seats: Math.max(0, intOr(o.seats, 0)),
    needs_review: Math.max(0, intOr(o.needs_review, 0)),
    updated_at: str(o.updated_at),
    // 12/12/2569 fix-29: ฐานข้อมูลรุ่นก่อนไม่มีสองช่องนี้ = null (การ์ดคิดแบบเดิม)
    seatable_parties: intN(o.seatable_parties) === null ? null : Math.max(0, intN(o.seatable_parties) as number),
    assigned_seatable: intN(o.assigned_seatable) === null ? null : Math.max(0, intN(o.assigned_seatable) as number),
  }
}

export function parseSeatGroup(raw: unknown): SeatGroup | null {
  const o = asObj(raw)
  if (!o) return null
  const id = str(o.id).trim()
  if (!id) return null
  const color = str(o.color)
  return {
    id,
    event_id: str(o.event_id),
    name: str(o.name),
    color: COLOR_RE.test(color) ? color : '#8C6A4F',
    show_public: bool(o.show_public, true),
    sort: intOr(o.sort, 0),
    updated_at: str(o.updated_at),
  }
}

const SIDES: readonly SeatSide[] = ['groom', 'bride', 'both']
const RSVPS: readonly SeatRsvp[] = ['pending', 'yes', 'no', 'maybe']
const SOURCES = ['staff', 'import', 'walkin', 'rsvp_open'] as const

/** รหัสเก้าอี้ของแขก (ไม่มี/ผิดรูปแบบ = null) */
function chairList(v: unknown): string[] | null {
  const out = Array.from(new Set(asArr(v).filter((x): x is string => typeof x === 'string' && CHAIR_KEY_RE.test(x)))).slice(0, 60)
  return out.length > 0 ? out : null
}

export function parseSeatParty(raw: unknown): SeatParty | null {
  const o = asObj(raw)
  if (!o) return null
  const id = str(o.id).trim()
  if (!id) return null
  const tableId = str(o.table_id).trim()
  return {
    id,
    event_id: str(o.event_id),
    name: str(o.name),
    nickname: strN(o.nickname),
    side: oneOf(o.side, SIDES, 'both'),
    group_id: strN(o.group_id),
    adults: Math.max(0, intOr(o.adults, 1)),
    kids: Math.max(0, intOr(o.kids, 0)),
    members: strN(o.members),
    phone: strN(o.phone),
    line_name: strN(o.line_name),
    note: strN(o.note),
    vip: bool(o.vip),
    no_pork: bool(o.no_pork),
    vegetarian: bool(o.vegetarian),
    wheelchair: bool(o.wheelchair),
    allergy: strN(o.allergy),
    high_chair: Math.max(0, intOr(o.high_chair, 0)),
    rsvp: oneOf(o.rsvp, RSVPS, 'pending'),
    rsvp_adults: intN(o.rsvp_adults),
    rsvp_kids: intN(o.rsvp_kids),
    rsvp_message: strN(o.rsvp_message),
    rsvp_at: strN(o.rsvp_at),
    rsvp_source: oneOfN(o.rsvp_source, ['staff', 'guest'] as const),
    needs_review: bool(o.needs_review),
    dup_of: strN(o.dup_of),
    source: oneOf(o.source, SOURCES, 'staff'),
    token: str(o.token),
    table_id: tableId || null,
    chairs: tableId ? chairList(o.chairs) : null,
    checked_in_at: strN(o.checked_in_at),
    arrived_adults: intN(o.arrived_adults),
    arrived_kids: intN(o.arrived_kids),
    checkin_desk: strN(o.checkin_desk),
    checked_in_by_name: strN(o.checked_in_by_name),
    created_at: str(o.created_at),
    updated_at: str(o.updated_at),
  }
}

/** ผลของ seat_get_event — ไม่มี event = null */
export function parseSeatBundle(raw: unknown): SeatEventBundle | null {
  const o = asObj(raw)
  if (!o) return null
  const event = parseSeatEvent(o.event)
  if (!event) return null
  return {
    event,
    groups: parseSeatList(o.groups, parseSeatGroup),
    parties: parseSeatList(o.parties, parseSeatParty),
    server_now: str(o.server_now),
  }
}

/** ผลของ seat_event_changes — อ่านไม่ได้/ไม่มี server_now = null */
export function parseSeatChanges(raw: unknown): SeatChanges | null {
  const o = asObj(raw)
  if (!o) return null
  const serverNow = str(o.server_now)
  if (!serverNow) return null
  return {
    server_now: serverNow,
    event: o.event === null || o.event === undefined ? null : parseSeatEvent(o.event),
    groups: o.groups === null || o.groups === undefined ? null : parseSeatList(o.groups, parseSeatGroup),
    parties: parseSeatList(o.parties, parseSeatParty),
    deleted_party_ids: idList(o.deleted_party_ids),
  }
}

// ---------------------------------------------------------------------------
// ข้อความ / ลิงก์
// ---------------------------------------------------------------------------
/** ข้อความฝากจากฟอร์มสร้างงานถึงแท็บผังของงานใหม่ (งานอื่นถูกเลิกผูกผัง — fix-15) — เก็บใน sessionStorage ไม่ใส่ใน URL */
export function seatLinkFlashKey(eventId: string): string {
  return `seat-link-flash:${eventId}`
}

/**
 * 12/12/2569 (ผลตรวจรอบ 3) ลิงก์ที่ขึ้นต้นด้วย "Https://" / "HTTPS://" (มือถือพิมพ์ตัวใหญ่ให้เอง) → "https://" ก่อนส่ง
 * ช่องกรอกรับทุกแบบ (/^https:\/\//i) แต่ฐานข้อมูล (seat_json_url) รับเฉพาะตัวเล็ก → เดิมบันทึกไม่ได้ ขึ้น "ต้องขึ้นต้นด้วย https://"
 * ตัดช่องว่างหัวท้ายด้วย ; ส่วนอื่นของลิงก์ไม่แตะ
 */
export function httpsLower(v: string): string {
  return v.trim().replace(/^https:\/\//i, 'https://')
}

/** "name1 & name2" (ช่องว่างหนึ่งช่องรอบ &) ; ช่องใดว่างแสดงช่องเดียว */
export function coupleTitle(e: { name1?: string | null; name2?: string | null } | null | undefined): string {
  const a = (e?.name1 ?? '').trim()
  const b = (e?.name2 ?? '').trim()
  return a && b ? `${a} & ${b}` : a || b
}

const enc = (s: string) => encodeURIComponent(s)
/** หน้าแขก (QR ทางเข้า → ค้นหาชื่อ) */
export function seatEventPath(slug: string): string { return `/seat/${enc(slug)}` }
/** ลิงก์ส่วนตัวของแขกหนึ่งกลุ่ม (เห็นโต๊ะทันที + ตอบรับ) */
export function seatPartyPath(slug: string, token: string): string { return `/seat/${enc(slug)}/p/${enc(token)}` }
/** QR บนโต๊ะ ("คุณอยู่ที่โต๊ะ …") */
export function seatTablePath(slug: string, tableId: string): string { return `/seat/${enc(slug)}/t/${enc(tableId)}` }
/** ฟอร์มตอบรับแบบเปิด (แขกที่ยังไม่มีชื่อ) */
export function seatRsvpPath(slug: string): string { return `/seat/${enc(slug)}/rsvp` }

function trimBase(base: string): string {
  return base.trim().replace(/\/+$/, '')
}

/**
 * ต้นทางของลิงก์/QR ที่ส่งให้แขก — ใช้ฝั่งเบราว์เซอร์เท่านั้น: ที่อยู่เว็บหลักที่ตั้งไว้ (public_base_url) หรือที่อยู่หน้าที่เปิดอยู่
 * (ฝั่งเซิร์ฟเวอร์ไม่มี window → คืน public_base_url หรือ '')
 */
export function seatBaseUrl(settings: Pick<SeatSettings, 'public_base_url'> | null | undefined): string {
  const configured = trimBase(settings?.public_base_url ?? '')
  if (configured) return configured
  if (typeof window !== 'undefined' && window.location) return trimBase(window.location.origin)
  return ''
}

// ===== ชื่อเว็บเฉพาะงาน (ร้านผังงานแต่ง) — เปิดชื่อเว็บนี้แล้วเข้าหน้าหาโต๊ะของงานนั้นทันที =====
// บอสสั่ง 06/12/2569: "เปลี่ยนชื่อลิงค์เฉพาะระบบนี้เป็น maxbewwedding" → https://maxbewwedding.vercel.app
//   (ชื่อเว็บนี้ต้องเพิ่มในโปรเจกต์ Vercel ของแอปนี้: Settings → Domains → maxbewwedding.vercel.app)
// ชื่อเว็บเหล่านี้เป็นของแขกเท่านั้น: "/" = หน้าหาโต๊ะของงาน, /p/<โทเคน> = ลิงก์ส่วนตัว, /t/<โต๊ะ> = QR บนโต๊ะ, /rsvp = ตอบรับ
//   หน้าทีมงาน (/login, /seating, /select ฯลฯ) เปิดจากชื่อเว็บนี้ไม่ได้ — พากลับหน้าหาโต๊ะ
// สำคัญ: ค่า slug ต้องตรงกับลิงก์แขกของงาน — ถ้ากด "เปลี่ยนลิงก์แขกใหม่" ของงานนี้ ต้องแก้ค่าที่นี่ด้วย ไม่งั้นชื่อเว็บนี้จะขึ้น "ไม่พบงาน"
// ใช้ได้ทั้ง middleware (edge) และเบราว์เซอร์ (ไม่มี import ตามกติกาของไฟล์นี้)

/** ชื่อเว็บ (ตัวเล็ก ไม่มีพอร์ต) → slug ของงาน (32 ตัวอักษรฐาน 16) */
export const SEAT_HOST_EVENTS: Readonly<Record<string, string>> = {
  'maxbewwedding.vercel.app': '2db78aef301b4c0193346daad3501878',
}

/** slug ของงานตามชื่อเว็บ (host จาก header — ตัดพอร์ต/ตัวพิมพ์ใหญ่) ; ไม่ใช่ชื่อเว็บเฉพาะงาน = null */
export function seatEventForHost(host: string | null | undefined): string | null {
  const h = String(host ?? '').trim().toLowerCase().replace(/:\d+$/, '')
  if (!h) return null
  return Object.prototype.hasOwnProperty.call(SEAT_HOST_EVENTS, h) ? SEAT_HOST_EVENTS[h] : null
}

/**
 * path บนชื่อเว็บเฉพาะงาน → path จริงในแอป (สำหรับ rewrite) ; ไม่ใช่ path ของแขก = null (ให้พากลับหน้าหาโต๊ะ)
 *   "/" → /seat/<slug> · "/p/<token>" → /seat/<slug>/p/<token> · "/t/<id>" → /seat/<slug>/t/<id> · "/rsvp" → /seat/<slug>/rsvp
 */
export function seatHostRewrite(slug: string, pathname: string): string | null {
  const p = pathname.replace(/\/+$/, '') || '/'
  if (p === '/') return `/seat/${slug}`
  if (p === '/rsvp') return `/seat/${slug}/rsvp`
  const m = /^\/(p|t)\/([^/]+)$/.exec(p)
  if (m) return `/seat/${slug}/${m[1]}/${m[2]}`
  return null
}

/**
 * ย่อลิงก์แขกเมื่อต้นทาง (base) เป็นชื่อเว็บเฉพาะงานของงานเดียวกัน:
 *   https://maxbewwedding.vercel.app + /seat/<slug>/p/<token> → https://maxbewwedding.vercel.app/p/<token>
 * งานอื่น/ชื่อเว็บอื่น → คืน path เดิม
 */
export function seatShortPath(base: string, path: string): string {
  let host = ''
  try { host = new URL(base).host } catch { return path }
  const slug = seatEventForHost(host)
  if (!slug) return path
  const prefix = `/seat/${slug}`
  if (path === prefix || path === `${prefix}/`) return '/'
  if (path.startsWith(`${prefix}/`)) return path.slice(prefix.length)
  return path
}

/**
 * ต่อต้นทาง + path — ต้นทางเป็นชื่อเว็บเฉพาะงาน (SEAT_HOST_EVENTS) ของงานเดียวกัน → ลิงก์สั้นไม่มี /seat/<slug>
 *   เช่น https://maxbewwedding.vercel.app (หน้าหาโต๊ะ) / https://maxbewwedding.vercel.app/p/<token> (ลิงก์ส่วนตัว)
 */
export function seatAbsUrl(base: string, path: string): string {
  const raw = path.startsWith('/') ? path : `/${path}`
  const p = seatShortPath(base, raw)
  return `${trimBase(base)}${p === '/' ? '' : p}`
}

/**
 * คำเตือนเมื่อต้นทางของลิงก์ไม่ใช่ที่อยู่ถาวร (QR ที่พิมพ์ไปแล้วจะเปิดไม่ได้):
 * ที่อยู่ของการ deploy ชั่วคราว (มี "-git-") หรือ *.vercel.app ที่ไม่ใช่ที่อยู่เว็บหลักที่ตั้งไว้ → ข้อความไทย ; ปกติ → null
 * configured = settings.public_base_url (ส่งมาเพื่อไม่เตือนที่อยู่ที่ร้านตั้งไว้เอง)
 */
export function seatBaseUrlWarning(base: string, configured?: string | null): string | null {
  const b = trimBase(base)
  if (!b) return 'ยังไม่รู้ที่อยู่เว็บสำหรับลิงก์แขก — ตั้ง "ที่อยู่เว็บหลัก" ในตั้งค่าร้านก่อนพิมพ์ QR'
  const conf = trimBase(configured ?? '')
  if (conf && conf.toLowerCase() === b.toLowerCase()) return null
  let host = ''
  try { host = new URL(b).hostname.toLowerCase() } catch { return 'ที่อยู่เว็บสำหรับลิงก์แขกไม่ถูกต้อง — ตรวจ "ที่อยู่เว็บหลัก" ในตั้งค่าร้าน' }
  if (host.includes('-git-') || host.endsWith('.vercel.app')) {
    return `ลิงก์/QR จะใช้ที่อยู่ ${host} ซึ่งอาจเป็นที่อยู่ชั่วคราวของการอัปเดตเว็บ — QR ที่พิมพ์ไว้อาจเปิดไม่ได้ ตั้ง "ที่อยู่เว็บหลัก" ในตั้งค่าร้านก่อนพิมพ์`
  }
  return null
}

/**
 * 11/12/2569 ลิงก์สั้นบนชื่อเว็บเฉพาะงาน (SEAT_HOST_EVENTS เช่น https://maxbewwedding.vercel.app/p/<token>) = ลิงก์ที่แอปแจกเมื่อ
 * "ที่อยู่เว็บหลัก" เป็นชื่อนี้ → แปลงเป็น path เต็ม /seat/<slug>/… ด้วยกติกาเดียวกับ middleware (seatHostRewrite)
 * ไม่ใช่ลิงก์ของชื่อเว็บเฉพาะงาน / path ที่ไม่ใช่ของแขก → คืนข้อความเดิม
 */
function seatQrLongForm(s: string): string {
  if (s.startsWith('/')) return s
  let u: URL
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`)
  } catch {
    return s
  }
  const hostSlug = seatEventForHost(u.host)
  if (!hostSlug) return s
  return seatHostRewrite(hostSlug, u.pathname) ?? s
}

/**
 * อ่านข้อความจาก QR ที่สแกนที่โต๊ะลงทะเบียน: ลิงก์ส่วนตัวเต็ม (…/seat/<slug>/p/<token>) หรือโทเคน 32 ตัวเปล่าๆ
 * + ลิงก์สั้นบนชื่อเว็บเฉพาะงาน (…/p/<token>, /t/<โต๊ะ>, "/") — 11/12/2569
 * ลิงก์ของงานอื่น → 'QR นี้เป็นของงานอื่น'
 */
export function parseSeatQrText(text: string, slug: string): { token: string } | { error: string } {
  const raw = String(text ?? '').trim()
  if (!raw) return { error: 'อ่าน QR ไม่ได้ ลองสแกนอีกครั้ง' }
  const bare = raw.toLowerCase()
  if (SEAT_KEY_RE.test(bare)) return { token: bare }
  const s = seatQrLongForm(raw)
  const m = /\/seat\/([0-9a-fA-F]{32})\/p\/([0-9a-fA-F]{32})(?:[/?#]|$)/.exec(s)
  if (m) {
    if (m[1].toLowerCase() !== String(slug ?? '').toLowerCase()) return { error: 'QR นี้เป็นของงานอื่น' }
    return { token: m[2].toLowerCase() }
  }
  const t = /\/seat\/([0-9a-fA-F]{32})\/t\//.exec(s)
  if (t) {
    if (t[1].toLowerCase() !== String(slug ?? '').toLowerCase()) return { error: 'QR นี้เป็นของงานอื่น' }
    return { error: 'นี่คือ QR ของโต๊ะ ไม่ใช่ QR ของแขก' }
  }
  const e = /\/seat\/([0-9a-fA-F]{32})(?:[/?#]|$)/.exec(s)
  if (e) {
    if (e[1].toLowerCase() !== String(slug ?? '').toLowerCase()) return { error: 'QR นี้เป็นของงานอื่น' }
    return { error: 'นี่คือ QR หน้างาน ไม่ใช่ QR ส่วนตัวของแขก — ค้นหาด้วยชื่อแทน' }
  }
  return { error: 'QR นี้ไม่ใช่ QR ของแขกในระบบนี้' }
}
