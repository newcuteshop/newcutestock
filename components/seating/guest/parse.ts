// ===== ร้านผังงานแต่ง: อ่านคำตอบของฟังก์ชันหน้าแขก seat_pub_* (ไม่ throw) =====
// ใช้ทั้งฝั่งเซิร์ฟเวอร์ (หน้า SSR) และเบราว์เซอร์ (ผลจาก /api/seat/*) — รูปร่างตาม SeatPublic* ใน lib/seating.ts (§10.2)
// ค่าที่ผิดรูปแบบถูกทิ้ง/ใช้ค่าเริ่มต้น ; ลิงก์โลโก้รับเฉพาะ http(s) (เซิร์ฟเวอร์แปลงเป็นลิงก์เต็มก่อนส่งแล้ว)
// หน้าแขกเป็นภาษาไทยเท่านั้น (บอสสั่ง 06/12/2569): ช่องภาษาอังกฤษ (*_en / welcome.en / announcement.en) ถูกทิ้งที่นี่ — ไม่ถึงหน้าจอ
// ไม่มี import ตอนรัน (หน้าแขกครั้งแรกไม่โหลด lib/seating.ts ทั้งก้อน — งบขนาดหน้า §13.1)
import type {
  SeatItemType, SeatPublicChair, SeatPublicEvent, SeatPublicItem, SeatPublicMatch, SeatPublicMate, SeatPublicParty,
  SeatPublicSearch, SeatPublicTable, SeatRsvp, SeatScheduleRow, SeatSide,
} from '@/lib/seating'

type Obj = Record<string, unknown>

// ชนิดของในผัง: ฐานข้อมูลตรวจกับรายการจริงแล้ว (seat_check_layout) — ที่นี่ตรวจแค่รูปแบบ ; ชนิดที่ไม่รู้จัก ItemShape วาดเป็นกล่องธรรมดา
const TYPE_RE = /^[a-z][a-z-]{1,23}$/
const SIDES: readonly SeatSide[] = ['groom', 'bride', 'both']
const RSVPS: readonly SeatRsvp[] = ['pending', 'yes', 'no', 'maybe']
const EVENT_STATES = ['ok', 'draft', 'closed', 'not_found'] as const
const SEARCH_STATES = ['ok', 'lookup_off', 'too_short', 'busy', 'draft', 'closed', 'not_found'] as const

function obj(v: unknown): Obj | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null
}
function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : []
}
function s(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : ''
}
function sN(v: unknown): string | null {
  const x = s(v).trim()
  return x ? s(v) : null
}
function n(v: unknown, def = 0): number {
  const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(x) ? x : def
}
function nN(v: unknown): number | null {
  const x = n(v, NaN)
  return Number.isFinite(x) ? Math.trunc(x) : null
}
function b(v: unknown): boolean {
  return v === true || v === 'true'
}
function pick<T extends string>(v: unknown, list: readonly T[], def: T): T {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : def
}
function day(v: unknown): string | null {
  const x = s(v).trim()
  return /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : null
}
function hhmm(v: unknown): string | null {
  const m = /^(\d{2}):(\d{2})/.exec(s(v).trim())
  return m ? `${m[1]}:${m[2]}` : null
}
function httpUrl(v: unknown): string | null {
  const x = s(v).trim()
  return /^https?:\/\/\S+$/i.test(x) ? x : null
}
function thOnly(v: unknown): { th: string | null; en: string | null } | undefined {
  const o = obj(v)
  return o ? { th: sN(o.th), en: null } : undefined
}

function parseItem(v: unknown): SeatPublicItem | null {
  const o = obj(v)
  if (!o) return null
  const id = s(o.id)
  const type = s(o.type)
  if (!id || !TYPE_RE.test(type)) return null
  const w = n(o.w)
  const h = n(o.h)
  if (!(w > 0) || !(h > 0)) return null
  const it: SeatPublicItem = { id, type: type as SeatItemType, x: n(o.x), y: n(o.y), w, h, rot: n(o.rot) }
  const shape = s(o.shape)
  if (shape === 'round' || shape === 'rect' || shape === 'square') it.shape = shape
  const role = s(o.role)
  if (['guest', 'head', 'vip', 'kids', 'cocktail', 'lounge'].includes(role)) it.role = role as SeatPublicItem['role']
  for (const k of ['label', 'code', 'name', 'hint'] as const) {
    const x = sN(o[k])
    if (x) it[k] = x
  }
  if (typeof o.seats === 'number' && Number.isFinite(o.seats)) it.seats = Math.trunc(o.seats)
  if (o.main === true) it.main = true
  const color = s(o.color)
  if (/^#[0-9A-Fa-f]{6}$/.test(color)) it.color = color
  return it
}

function parseSchedule(v: unknown): SeatScheduleRow[] {
  const out: SeatScheduleRow[] = []
  for (const r of arr(v)) {
    const o = obj(r)
    if (!o) continue
    const label = s(o.label).trim()
    if (!label) continue
    out.push({ time: hhmm(o.time) ?? '', label, label_en: null })
  }
  return out
}

/** seat_pub_event → SeatPublicEvent ; อ่านไม่ได้ → null */
export function parsePubEvent(raw: unknown): SeatPublicEvent | null {
  const o = obj(raw)
  if (!o) return null
  const state = pick(o.state, EVENT_STATES, 'not_found')
  const shopO = obj(o.shop)
  const ev: SeatPublicEvent = {
    state,
    shop: { name: s(shopO?.name).trim(), logo_url: httpUrl(shopO?.logo_url) },
  }
  const names = obj(o.names)
  if (names) ev.names = { name1: s(names.name1), name2: s(names.name2), name1_en: null, name2_en: null }
  const date = day(o.event_date)
  if (date) ev.event_date = date
  if (state !== 'ok') return ev
  ev.start_time = hhmm(o.start_time)
  const venue = obj(o.venue)
  if (venue) ev.venue = { name: sN(venue.name), address: sN(venue.address), map_url: httpUrl(venue.map_url) }
  ev.welcome = thOnly(o.welcome)
  ev.schedule = parseSchedule(o.schedule)
  ev.announcement = thOnly(o.announcement)
  const wifi = obj(o.wifi)
  ev.wifi = wifi && s(wifi.name).trim() ? { name: s(wifi.name), pass: sN(wifi.pass) } : null
  const f = obj(o.flags)
  ev.flags = {
    lookup: f ? b(f.lookup) : true,
    rsvp: f ? b(f.rsvp) : false,
    rsvp_open: f ? b(f.rsvp_open) : false,
    rsvp_deadline: f ? day(f.rsvp_deadline) : null,
    en: false,
    tablemates: f ? b(f.tablemates) : false,
  }
  const map = obj(o.map)
  const room = obj(map?.room)
  const rot = n(map?.view_rot)
  ev.map = {
    room: { w: Math.max(2, n(room?.w, 30)), d: Math.max(2, n(room?.d, 20)) },
    view_rot: (rot === 90 || rot === 180 || rot === 270 ? rot : 0) as 0 | 90 | 180 | 270,
    items: arr(map?.items).map(parseItem).filter((x): x is SeatPublicItem => x !== null),
  }
  const up = s(o.updated_at)
  if (up) ev.updated_at = up
  return ev
}

function parseTable(v: unknown): SeatPublicTable | null {
  const o = obj(v)
  if (!o || !s(o.id)) return null
  return {
    id: s(o.id),
    code: s(o.code),
    title: s(o.title),
    title_en: null,
    hint: sN(o.hint),
    hint_en: null,
    seats: Math.max(0, Math.trunc(n(o.seats))),
    free: Math.max(0, Math.trunc(n(o.free))),
  }
}

function parseMatchInto(o: Obj): SeatPublicMatch {
  const m: SeatPublicMatch = {
    name: s(o.name),
    nickname: sN(o.nickname),
    side: pick(o.side, SIDES, 'both'),
    group: sN(o.group),
    size: Math.max(0, Math.trunc(n(o.size))),
    table: parseTable(o.table),
  }
  if (Array.isArray(o.tablemates)) {
    m.tablemates = o.tablemates.map(s).filter(Boolean).slice(0, 12)
    // จำนวนเพื่อนร่วมโต๊ะทั้งหมด (fix-13) — ไม่มี/ผิดรูปแบบ = เท่าจำนวนรายชื่อ
    const total = nN(o.tablemates_total)
    m.tablemates_total = total !== null && total >= m.tablemates.length ? total : m.tablemates.length
  }
  // ที่นั่งของแขกเอง (fix-14) — รหัสเก้าอี้ + เลข ; ไม่มี/ผิดรูปแบบ = ไม่มีคีย์
  if (Array.isArray(o.chairs)) {
    const chairs: SeatPublicChair[] = []
    for (const c of o.chairs) {
      const co = obj(c)
      const key = co ? s(co.key) : ''
      const label = co ? s(co.label) : ''
      if (/^[a-er][1-9][0-9]?$/.test(key) && label.length >= 1 && label.length <= 8 && chairs.length < 60) chairs.push({ key, label })
    }
    if (chairs.length > 0) m.chairs = chairs
  }
  // 09/12/2569 เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว (fix-18) — ชื่อสั้น + เก้าอี้ ; เจ้าภาพปิดการแสดงเพื่อนร่วมโต๊ะ = ไม่มีคีย์
  if (Array.isArray(o.mates)) {
    const mates: SeatPublicMate[] = []
    let total = 0
    for (const x of o.mates) {
      const xo = obj(x)
      const name = xo ? s(xo.n).slice(0, 40) : ''
      if (!xo || !name || !Array.isArray(xo.c)) continue
      const chairs: SeatPublicChair[] = []
      for (const c of xo.c) {
        const co = obj(c)
        const key = co ? s(co.key) : ''
        const label = co ? s(co.label) : ''
        if (/^[a-er][1-9][0-9]?$/.test(key) && label.length >= 1 && label.length <= 8 && chairs.length < 60 && total < 200) { chairs.push({ key, label }); total++ }
      }
      if (chairs.length > 0) mates.push({ name, chairs })
    }
    if (mates.length > 0) m.mates = mates
  }
  return m
}

/** seat_pub_search → SeatPublicSearch ; อ่านไม่ได้ → null */
export function parsePubSearch(raw: unknown): SeatPublicSearch | null {
  const o = obj(raw)
  if (!o) return null
  const results: SeatPublicMatch[] = []
  for (const r of arr(o.results)) {
    const ro = obj(r)
    if (ro && s(ro.name)) results.push(parseMatchInto(ro))
  }
  return { state: pick(o.state, SEARCH_STATES, 'not_found'), results, more: b(o.more), too_many: b(o.too_many) }
}

/** party ใน seat_pub_party / seat_pub_rsvp → SeatPublicParty ; ไม่มี → null */
export function parsePubParty(raw: unknown): SeatPublicParty | null {
  const o = obj(raw)
  if (!o || !s(o.name)) return null
  const base = parseMatchInto(o)
  const inv = obj(o.invited)
  const r = obj(o.rsvp)
  return {
    ...base,
    invited: { adults: Math.max(0, Math.trunc(n(inv?.adults))), kids: Math.max(0, Math.trunc(n(inv?.kids))) },
    checked_in: b(o.checked_in),
    rsvp: {
      status: pick(r?.status, RSVPS, 'pending'),
      adults: nN(r?.adults),
      kids: nN(r?.kids),
      no_pork: b(r?.no_pork),
      vegetarian: b(r?.vegetarian),
      allergy: sN(r?.allergy),
      message: sN(r?.message),
      answered_at: sN(r?.answered_at),
    },
    rsvp_editable: b(o.rsvp_editable),
    rsvp_allow_more: b(o.rsvp_allow_more),
  }
}

/** {state, party} ของ seat_pub_party / seat_pub_rsvp */
export function parsePubPartyResult(raw: unknown): { state: SeatPublicEvent['state']; party: SeatPublicParty | null } | null {
  const o = obj(raw)
  if (!o) return null
  return { state: pick(o.state, EVENT_STATES, 'not_found'), party: parsePubParty(o.party) }
}

/** ผลลัพธ์ที่หน้าจอแสดงเป็น "โต๊ะของคุณ" (ผลค้นหา หรือ ลิงก์ส่วนตัว) */
export type GuestResult = Omit<SeatPublicMatch, 'group'> & { group?: string | null; checked_in?: boolean }
