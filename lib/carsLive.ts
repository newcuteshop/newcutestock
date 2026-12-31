// ===== ร้านเช่ารถ: ลิงก์ลูกค้าอัปเดตตามตอนพนักงานส่ง-รับรถ (supabase-fix-52) =====
// เครื่องพนักงานส่งความคืบหน้าขึ้นไป (car_handover) → หน้าลูกค้าถามเป็นระยะ (mycar_live) → ลูกค้าเซ็นในลิงก์ (mycar_receive) → ลายเซ็นกลับมาที่เครื่องพนักงาน
import type { HandoverPhoto } from '@/lib/cars'
import type { LinkState, PinState } from '@/lib/carsLink'

export type LiveSide = 'out' | 'done'
/** 1 ขั้นที่ลูกค้าเห็น ; k = ชื่อขั้นใน handover/model.ts ; d = ค่าที่จดได้แล้ว */
export interface LiveStep { k: string; t: string; s: 'done' | 'now' | 'todo'; d?: string }
/** ready = พนักงานถึงขั้นเซ็นแล้ว ลูกค้าเซ็นในลิงก์ได้ ; signed = เซ็นแล้ว (ในลิงก์หรือบนเครื่องพนักงาน) */
export interface LiveView { steps: LiveStep[]; notes: string[]; photos: HandoverPhoto[]; ready: boolean; signed: boolean }
/** ข้อความที่ลูกค้าเซ็น ; k = ชุดข้อมูลในเครื่องพนักงาน (ฐานข้อมูลไม่ส่งให้ลูกค้า) */
export interface LiveDoc { k: string; title: string; rows: [string, string][]; money: [string, string][]; lines: string[]; ack: string }

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const opt = (v: unknown) => (typeof v === 'string' && v ? v : null)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const texts = (v: unknown) => arr(v).filter((x): x is string => typeof x === 'string' && x !== '')
const pairs = (v: unknown) => arr(v).flatMap((x): [string, string][] => (Array.isArray(x) && typeof x[0] === 'string' ? [[x[0], str(x[1])]] : []))

// ---------- เครื่องพนักงาน (car_handover) ----------
export interface HandoverState {
  now: string
  link: 'none' | 'open' | 'off'   // off = ร้านปิดไว้หรือหมดอายุ
  token: string
  contract: LinkState
  ver: string                      // = updated_at ของใบเช่า
  seen: string | null              // ลูกค้าเปิดหน้านี้ตามดูล่าสุด
  k: string                        // ชุดที่ลูกค้าเห็นอยู่ (LiveDoc.k) ; '' = ยังไม่มีเครื่องไหนส่ง หรือเก่าเกิน 3 ชม.
  can: boolean                     // อยู่ในช่วงที่แชร์ตำแหน่งได้
  on: boolean
  at: string | null
  acc: number
  spot: { lat: number; lng: number } | null // มีเฉพาะพนักงานร้าน (คนส่งรถไม่เห็นพิกัด)
  sign: { k: string; name: string; at: string; path: string } | null // path '' = เครื่องนี้มีแล้ว
}
export function parseHandover(raw: unknown): HandoverState {
  const o = obj(raw), g = obj(o.sign), lat = num(o.lat), lng = num(o.lng)
  return {
    now: str(o.now), link: o.link === 'open' || o.link === 'off' ? o.link : 'none', token: str(o.token), contract: o.contract === 'wait' || o.contract === 'stale' || o.contract === 'signed' ? o.contract : 'none',
    ver: str(o.ver), seen: opt(o.seen), k: str(o.k), can: o.can === true, on: o.on === true, at: opt(o.at), acc: num(o.acc) ?? 0, spot: lat !== null && lng !== null ? { lat, lng } : null,
    sign: str(g.k) ? { k: str(g.k), name: str(g.name), at: str(g.at), path: str(g.path) } : null,
  }
}
/** ลูกค้ายังเปิดหน้านี้อยู่ (หน้าลูกค้าถามทุก 4 วินาทีระหว่างส่ง-รับรถ) */
export const isWatching = (s: Pick<HandoverState, 'seen' | 'now'>) => s.seen !== null && Date.parse(s.now) - Date.parse(s.seen) < 40_000
/** ตำแหน่งเพิ่งเข้ามา (มือถือส่งราวนาทีละครั้ง) */
export const isFresh = (s: Pick<HandoverState, 'on' | 'at' | 'now'>) => s.on && s.at !== null && Date.parse(s.now) - Date.parse(s.at) < 10 * 60_000

// ---------- หน้าลูกค้า (mycar_live ผ่าน /api/my-car) ----------
export interface MyLive {
  side: LiveSide
  at: string
  steps: LiveStep[]
  // ที่เหลือมีเมื่อใส่เบอร์แล้ว
  notes: string[]
  photos: number
  ready: boolean
  signed: boolean                                 // เซ็นแล้ว ไม่ว่าในลิงก์หรือบนเครื่องพนักงาน
  doc: Omit<LiveDoc, 'k'> | null
  key: string
  sign: { name: string; at: string } | null       // เซ็นในลิงก์
}
export interface MyLiveAnswer { pin: PinState; ver: string; now: string; live: MyLive | null }
/** null = ลิงก์ปิดหรือใบเช่าถูกยกเลิก (หน้าหลักบอกเอง) */
export function parseMyLive(raw: unknown): MyLiveAnswer | null {
  const o = obj(raw), l = obj(o.live), v = obj(l.view), d = obj(l.doc), g = obj(l.sign)
  if (o.state !== 'ok') return null
  const steps = arr(v.steps).map(obj).filter(x => str(x.t)).map((x): LiveStep => ({ k: str(x.k), t: str(x.t), s: x.s === 'done' || x.s === 'now' ? x.s : 'todo', ...(str(x.d) ? { d: str(x.d) } : {}) }))
  const doc = Array.isArray(d.rows) ? { title: str(d.title), rows: pairs(d.rows), money: pairs(d.money), lines: texts(d.lines), ack: str(d.ack) } : null
  const sign = str(g.at) ? { name: str(g.name), at: str(g.at) } : null
  return {
    pin: o.pin === 'ok' || o.pin === 'wrong' || o.pin === 'locked' ? o.pin : '', ver: str(o.ver), now: str(o.now),
    live: (l.side === 'out' || l.side === 'done') && steps.length > 0
      ? { side: l.side, at: str(l.at), steps, notes: texts(v.notes), photos: Array.isArray(v.photos) ? v.photos.length : num(v.photos) ?? 0, ready: v.ready === true, signed: v.signed === true || sign !== null, doc, key: str(l.key), sign }
      : null,
  }
}
