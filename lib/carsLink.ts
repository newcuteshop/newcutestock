// ===== ร้านเช่ารถ: ลิงก์ลูกค้า /my-car/<โทเคน> (supabase-fix-44, 45) =====
// ใบเช่าละ 1 ลิงก์: ลูกค้าอ่านและเซ็นสัญญาเอง ดูรายละเอียดระหว่างเช่า และกดแชร์ตำแหน่งให้ร้าน (เฉพาะตอนที่เปิดหน้านี้และกดยอม)
// ใช้ได้ทั้งเซิร์ฟเวอร์และเบราว์เซอร์ — ไม่มีการเรียกฐานข้อมูลในไฟล์นี้
import { DEFAULT_CAR_SETTINGS, type Car, type CarBank, type CarCustomer, type MoneyLine, type RentalStatus } from '@/lib/cars'
import type { ContractSigns, ContractSnap } from '@/lib/carsContract'

export const LINK_MISSING_MSG = 'ลิงก์ลูกค้ายังใช้ไม่ได้ ต้องรันไฟล์ supabase-fix-44 และ 45 ก่อน'
/** ลูกค้าใส่เบอร์โทร 4 ตัวท้ายผิดครบเท่านี้ใน 1 ชม. = พัก 1 ชม. (ฐานข้อมูลเป็นคนนับ) */
export const PIN_TRIES = 8
/** ส่งตำแหน่งถี่สุดทุกกี่วินาที (ฐานข้อมูลไม่รับถี่กว่า 20 วินาที) */
export const SHARE_EVERY_S = 60
/** ลบตำแหน่งหลังจบการเช่ากี่วัน (mycar_sweep) */
export const SHARE_KEEP_DAYS = 30

export const isCarToken = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v)
export const myCarPath = (token: string) => `/my-car/${token}`
/** ลิงก์ที่ส่งให้ลูกค้า: openExternalBrowser = แอป LINE เปิดด้วย Safari/Chrome แทนเบราว์เซอร์ในแอป (ขอตำแหน่งและบันทึกรูปได้แน่นอนกว่า) */
export const customerLink = (origin: string, token: string) => {
  const base = origin.replace(/\/+$/, '')
  return `${CAR_HOST_READY && base === MAIN_ORIGIN ? `https://${CAR_HOST}/${token}` : `${base}${myCarPath(token)}`}?openExternalBrowser=1`
}

// ---------- ชื่อเว็บของลูกค้า: https://maxevcars.vercel.app/<โทเคน> ----------
// ชื่อเว็บนี้เปิดได้แค่หน้าลูกค้า (middleware.ts) ; ลิงก์เดิม /my-car/<โทเคน> บนเว็บหลักใช้ได้ต่อ
export const CAR_HOST = 'maxevcars.vercel.app'
export const MAIN_ORIGIN = 'https://newcutestock.vercel.app'
/** true หลังเพิ่มชื่อเว็บนี้ในโปรเจกต์ Vercel แล้วเท่านั้น (Settings → Domains) ไม่งั้นลิงก์ที่ส่งลูกค้าเปิดไม่ได้ */
export const CAR_HOST_READY: boolean = true
export const isCarHost = (host: string | null | undefined) => String(host ?? '').trim().toLowerCase().replace(/:\d+$/, '') === CAR_HOST
/** ที่อยู่บนชื่อเว็บนี้ → หน้าจริง ; null = ไม่ใช่หน้าของลูกค้า (พากลับหน้าแรก) */
export function carHostRewrite(pathname: string): string | null {
  const m = /^\/([^/]*)\/*$/.exec(pathname)
  return m ? (m[1] ? `/my-car/${m[1]}` : '/my-car') : null
}
/** เปิดหน้าเลือกแชตของ LINE พร้อมข้อความ (ใช้ได้บนมือถือที่มีแอป LINE) */
export const lineShareUrl = (text: string) => `https://line.me/R/share?text=${encodeURIComponent(text)}`

// ---------- ตำแหน่ง ----------
export interface CarPoint { at: string; lat: number; lng: number; acc: number }
const spot = (p: Pick<CarPoint, 'lat' | 'lng'>) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`
export const mapHref = (p: Pick<CarPoint, 'lat' | 'lng'>) => `https://www.google.com/maps/search/?api=1&query=${spot(p)}`
export const mapEmbed = (p: Pick<CarPoint, 'lat' | 'lng'>) => `https://maps.google.com/maps?q=${spot(p)}&z=15&hl=th&output=embed`
/** "เมื่อ 5 นาทีที่แล้ว" */
export function agoText(at: string, now: number): string {
  const min = Math.floor((now - Date.parse(at)) / 60_000)
  if (!Number.isFinite(min)) return ''
  if (min < 1) return 'เมื่อสักครู่'
  if (min < 60) return `${min} นาทีที่แล้ว`
  if (min < 48 * 60) return `${Math.floor(min / 60)} ชม. ${min % 60 ? `${min % 60} นาที` : ''}ที่แล้ว`
  return `${Math.floor(min / 1440)} วันที่แล้ว`
}
/** ความคลาดเคลื่อนของจุด */
export const accText = (acc: number) => (acc <= 0 ? '' : acc < 1000 ? `คลาดเคลื่อนราว ${Math.max(5, Math.round(acc / 5) * 5)} ม.` : `คลาดเคลื่อนราว ${(acc / 1000).toFixed(1)} กม.`)

// ---------- ตัวอ่านค่า ----------
type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
const opt = (v: unknown) => (typeof v === 'string' && v ? v : null)
const optNum = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const strs = (v: unknown) => arr(v).filter((x): x is string => typeof x === 'string' && x.trim() !== '')
const money = (v: unknown): MoneyLine[] => arr(v).map(obj).filter(x => str(x.name)).map(x => ({ name: str(x.name), amount: num(x.amount) }))
const point = (v: unknown): CarPoint | null => {
  const o = obj(v), lat = optNum(o.lat), lng = optNum(o.lng), at = str(o.at)
  return lat === null || lng === null || !at ? null : { at, lat, lng, acc: num(o.acc) }
}

// ---------- หลังร้าน (car_link / car_link_make / car_link_set / car_where) ----------
/** none = ยังไม่ได้ส่งสัญญา ; wait = รอลูกค้าเซ็น ; stale = ใบเช่าเปลี่ยนหลังส่ง ต้องส่งชุดใหม่ ; signed = เซ็นแล้ว */
export type LinkState = 'none' | 'wait' | 'stale' | 'signed'
const linkState = (v: unknown): LinkState => (v === 'wait' || v === 'stale' || v === 'signed' ? v : 'none')
export interface CarLink {
  token: string
  open: boolean
  state: LinkState
  made_by: string
  made_at: string
  seen_at: string | null
  seen_n: number
  locked: boolean          // ลูกค้าใส่เบอร์ผิดเกินกำหนด พักอยู่
  ready: boolean           // หน้าลูกค้าพร้อมใช้ (รัน fix-45 แล้ว)
  over: boolean            // จบเกิน 30 วัน (หรือจองแล้วไม่มารับ) ลิงก์ปิดเองแล้ว ลูกค้าเปิดไม่ได้
  can_share: boolean       // อยู่ในช่วงที่แชร์ตำแหน่งได้ (1 วันก่อนรับรถ จนคืนรถ)
  share_at: string | null
  share_off: string | null
  points: CarPoint[]       // ใหม่ → เก่า สูงสุด 50 จุด
  asks: boolean            // ให้ลูกค้ากรอกข้อมูลเองได้แล้ว (รัน fix-49 แล้ว)
  info_at: string | null   // ลูกค้าส่งข้อมูลส่วนตัวครั้งล่าสุด
  info: boolean            // ส่งแล้ว ร้านยังไม่ได้ตรวจหรือส่งสัญญา
  twin: { id: string; name: string; phone: string; black: boolean; reason: string } | null // ลูกค้าคนอื่นที่ใช้เลขบัตรเดียวกัน
}
export function parseCarLink(raw: unknown): CarLink | null {
  const o = obj(raw)
  if (!isCarToken(o.token)) return null
  const w = obj(o.twin)
  return {
    token: o.token, open: o.open === true, state: linkState(o.state), made_by: str(o.made_by), made_at: str(o.made_at), seen_at: opt(o.seen_at), seen_n: num(o.seen_n),
    locked: o.locked === true, ready: o.ready === true, can_share: o.can_share === true, over: o.over === true, share_at: opt(o.share_at), share_off: opt(o.share_off),
    points: arr(o.points).map(point).filter((p): p is CarPoint => p !== null),
    asks: 'info' in o, info_at: opt(o.info_at), info: o.info === true, twin: str(w.id) ? { id: str(w.id), name: str(w.name), phone: str(w.phone), black: w.black === true, reason: str(w.reason) } : null,
  }
}
export const isSharing = (l: Pick<CarLink, 'open' | 'can_share' | 'share_at' | 'share_off'>) => l.open && l.can_share && l.share_at !== null && l.share_off === null

export interface CarWhere extends CarPoint { id: string; code: string; car_id: string; name: string; status: RentalStatus; end_at: string; on: boolean }
export function parseCarWhere(raw: unknown): CarWhere[] {
  return arr(raw).flatMap(v => {
    const o = obj(v), p = point(v)
    return p && str(o.id) ? [{ ...p, id: str(o.id), code: str(o.code), car_id: str(o.car_id), name: str(o.name), status: str(o.status) as RentalStatus, end_at: str(o.end_at), on: o.on === true }] : []
  })
}

// ---------- หน้าลูกค้า (mycar_open ผ่าน /api/my-car) ----------
export interface MyCarShop { shop_name: string; logo_path: string; phone: string; email: string; line_id: string; facebook: string }
/** '' = ยังไม่ได้ใส่ ; ok ; wrong ; locked = ผิดเกินกำหนด พัก 1 ชม. */
export type PinState = '' | 'ok' | 'wrong' | 'locked'
/** สลิปที่ลูกค้าส่งจากหน้านี้ ; amount = ยอดที่หน้าเว็บขอให้โอนตอนนั้น ; wait ร้านยังไม่ตรวจ, ok ร้านรับเงินแล้ว, no ไม่ผ่าน (reason) */
export type SlipState = 'wait' | 'ok' | 'no'
export interface MySlip { at: string; kind: 'book' | 'rest'; amount: number; state: SlipState; reason: string }
/** ช่องที่ลูกค้ากรอกเองได้ (เบอร์โทรและประเภทลูกค้า ร้านเป็นคนแก้) — ตรงกับ mycar_info */
export const INFO_KEYS = ['name', 'id_no', 'contact_name', 'address', 'email', 'license_no', 'license_kind', 'license_day', 'license_exp', 'sos_name', 'sos_phone'] as const
export type InfoKey = (typeof INFO_KEYS)[number]
export type InfoPatch = Partial<Record<InfoKey, string | null>> // null = ล้างช่องวัน
/** ข้อมูลของลูกค้าเอง ; รูปบอกแค่ว่าส่งแล้วหรือยัง */
export interface MyCarMe extends Pick<CarCustomer, 'kind' | InfoKey> { id_photo: boolean; license_photo: boolean }
export interface MyCarCondition { odo: number | null; energy: number | null; damage: string }
export interface MyCar {
  now: string
  code: string
  shop: MyCarShop
  pin: PinState
  status: RentalStatus
  start_at: string
  end_at: string
  out_at: string | null
  in_at: string | null
  hold_until: string | null
  days: number
  day_price: number
  discount: number
  extras: MoneyLine[]
  charges: MoneyLine[]
  total: number
  paid: number
  due: number      // ติดลบ = ร้านต้องคืนลูกค้า
  deposit: number
  held: number
  dep_used: number // หักจากเงินประกันไปเป็นค่าใช้จ่ายแล้ว (รวมอยู่ใน paid)
  dep_back: number // คืนเงินประกันให้ลูกค้าแล้ว
  km_per_day: number | null
  over_km_fee: number
  late_fee_hour: number
  deductible: number
  pickup_place: string
  return_place: string
  place_hidden: boolean // มีสถานที่ที่จะเห็นหลังใส่เบอร์ (อาจเป็นบ้านหรือห้องพักของลูกค้า)
  car: Pick<Car, 'brand' | 'model' | 'plate' | 'province' | 'color' | 'year' | 'seats' | 'fuel' | 'gear' | 'features' | 'photos' | 'ins_company' | 'ins_policy' | 'ins_class'>
  terms: { banks: CarBank[]; promptpay: string; promptpay_name: string; booking_money: number; grace_hours: number; late_day_after: number; clean_fee: number; smoke_fee: number; scratch_fee?: number; energy_fee: number; energy_min?: number; energy_rule: string; area: string }
  out: MyCarCondition | null
  in: MyCarCondition | null
  contract: { state: LinkState; no: number | null; at: string | null; key: string }
  /** ฉบับที่ลูกค้าเซ็นไว้เดิม แต่ร้านแก้ใบเช่าหลังเซ็น (contract.state ไม่ใช่ signed) ; snap/signs/sha มีเมื่อ pin = 'ok' */
  prev: { no: number; at: string; snap: ContractSnap | null; signs: ContractSigns | null; sha: string } | null
  share: { can: boolean; on: boolean; at: string | null }
  slips: MySlip[] | null // ใหม่ → เก่า ; null = ยังแนบสลิปในหน้านี้ไม่ได้ (ยังไม่ได้รัน fix-47)
  /** กรอกข้อมูลเองได้ตอนนี้ ; miss = ช่องที่สัญญายังขาด, lic = ต้องมีใบขับขี่ของผู้เช่า, at = ส่งครั้งล่าสุด ; null = กรอกไม่ได้ (เซ็นแล้ว / คิวหมดเวลา / จบแล้ว / ยังไม่ได้รัน fix-49) */
  info: { miss: InfoKey[]; lic: boolean; at: string | null } | null
  // มีเฉพาะเมื่อ pin = 'ok'
  me: MyCarMe | null
  name: string
  snap: ContractSnap | null
  signs: ContractSigns | null
  sha: string
  photos: { out: number; in: number } // จำนวนรูปรับ-คืนรถ (ลิงก์รูปขอแยกด้วย op 'photos')
}
/** none = ไม่พบ/ลิงก์ถูกเปลี่ยน ; closed = ร้านปิดหรือจบเกิน 30 วัน ; cancelled = ใบเช่าถูกยกเลิก */
export type MyCarView = { state: 'none' } | { state: 'closed' | 'cancelled'; shop: MyCarShop; code: string } | { state: 'ok'; rent: MyCar }

const shopOf = (v: unknown): MyCarShop => { const o = obj(v); return { shop_name: str(o.shop_name), logo_path: str(o.logo_path), phone: str(o.phone), email: str(o.email), line_id: str(o.line_id), facebook: str(o.facebook) } }
const condition = (v: unknown): MyCarCondition | null => (v && typeof v === 'object' ? { odo: optNum(obj(v).odo), energy: optNum(obj(v).energy), damage: str(obj(v).damage) } : null)

const slip = (v: unknown): MySlip => { const o = obj(v); return { at: str(o.at), kind: o.kind === 'book' ? 'book' : 'rest', amount: num(o.amount), state: o.state === 'ok' || o.state === 'no' ? o.state : 'wait', reason: str(o.reason) } }
const isInfoKey = (k: unknown): k is InfoKey => (INFO_KEYS as readonly unknown[]).includes(k)
const meOf = (v: unknown): MyCarMe | null => {
  const o = obj(v)
  if (typeof o.name !== 'string') return null
  return {
    kind: o.kind === 'company' ? 'company' : 'person', name: o.name, id_no: str(o.id_no), contact_name: str(o.contact_name), address: str(o.address), email: str(o.email),
    license_no: str(o.license_no), license_kind: str(o.license_kind), license_day: opt(o.license_day), license_exp: opt(o.license_exp), sos_name: str(o.sos_name), sos_phone: str(o.sos_phone),
    id_photo: o.id_photo === true, license_photo: o.license_photo === true,
  }
}
const papers = (o: Obj, pin: PinState) => ({
  snap: pin === 'ok' && Array.isArray(obj(o.snap).clauses) ? o.snap as ContractSnap : null,
  signs: pin === 'ok' && o.signs && typeof o.signs === 'object' ? o.signs as ContractSigns : null, sha: str(o.sha),
})

export function parseMyCar(raw: unknown): MyCarView {
  const o = obj(raw)
  if (o.state === 'closed' || o.state === 'cancelled') return { state: o.state, shop: shopOf(o.shop), code: str(o.code) }
  if (o.state !== 'ok') return { state: 'none' }
  // ค่าที่ร้านไม่เคยแก้ในตั้งค่า ฐานข้อมูลไม่มี (null) = ใช้ค่าเริ่มต้นชุดเดียวกับในสัญญา
  const c = obj(o.car), t: Obj = { ...DEFAULT_CAR_SETTINGS, ...Object.fromEntries(Object.entries(obj(o.terms)).filter(([, v]) => v !== null)) }, k = obj(o.contract), s = obj(o.share), ph = obj(o.photos), pv = obj(o.prev)
  const payTo = obj(t.pay_to) // ชื่อบัญชีพร้อมเพย์ตอนส่งสัญญา ; ร้านเปลี่ยนเลขแล้ว = ไม่แสดงชื่อเดิม
  const pin = o.pin === 'ok' || o.pin === 'wrong' || o.pin === 'locked' ? o.pin : ''
  const count = (v: unknown) => (Array.isArray(v) ? v.length : num(v))
  return {
    state: 'ok',
    rent: {
      now: str(o.now), code: str(o.code), shop: shopOf(o.shop), pin, status: str(o.status) as RentalStatus,
      start_at: str(o.start_at), end_at: str(o.end_at), out_at: opt(o.out_at), in_at: opt(o.in_at), hold_until: opt(o.hold_until),
      days: num(o.days), day_price: num(o.day_price), discount: num(o.discount), extras: money(o.extras), charges: money(o.charges),
      total: num(o.total), paid: num(o.paid), due: num(o.due), deposit: num(o.deposit), held: num(o.held), dep_used: num(o.dep_used), dep_back: num(o.dep_back),
      km_per_day: optNum(o.km_per_day), over_km_fee: num(o.over_km_fee), late_fee_hour: num(o.late_fee_hour), deductible: num(o.deductible),
      pickup_place: str(o.pickup_place), return_place: str(o.return_place), place_hidden: o.pickup_place === null || o.return_place === null,
      car: {
        brand: str(c.brand), model: str(c.model), plate: str(c.plate), province: str(c.province), color: str(c.color), year: optNum(c.year), seats: optNum(c.seats),
        fuel: c.fuel, gear: c.gear, features: str(c.features), photos: strs(c.photos), ins_company: str(c.ins_company), ins_policy: str(c.ins_policy), ins_class: str(c.ins_class),
      } as MyCar['car'],
      terms: {
        banks: arr(t.banks).map(obj).filter(b => str(b.no).trim()).map(b => ({ bank: str(b.bank), no: str(b.no), name: str(b.name) })), promptpay: str(t.promptpay), promptpay_name: payTo.id && payTo.id === str(t.promptpay) ? str(payTo.name) : '',
        booking_money: num(t.booking_money), grace_hours: num(t.grace_hours), late_day_after: num(t.late_day_after), clean_fee: num(t.clean_fee), smoke_fee: num(t.smoke_fee),
        ...((optNum(obj(o.terms).scratch_fee) ?? 0) > 0 ? { scratch_fee: optNum(obj(o.terms).scratch_fee) ?? 0 } : {}), // เฉพาะที่ลูกค้าตกลงแล้ว ไม่ใช้ค่าเริ่มต้นของร้าน
        energy_fee: num(t.energy_fee), energy_min: optNum(t.energy_min) ?? undefined, energy_rule: str(t.energy_rule), area: str(t.area),
      },
      out: condition(o.out), in: condition(o.in),
      contract: { state: linkState(k.state), no: optNum(k.no), at: opt(k.at), key: str(k.key) },
      prev: pv.at ? { no: num(pv.no), at: str(pv.at), ...papers(pv, pin) } : null,
      share: { can: s.can === true, on: s.on === true, at: opt(s.at) },
      slips: Array.isArray(o.slips) ? o.slips.map(slip) : null,
      info: o.info && typeof o.info === 'object' ? { miss: arr(obj(o.info).miss).filter(isInfoKey), lic: obj(o.info).lic === true, at: opt(obj(o.info).at) } : null,
      me: pin === 'ok' ? meOf(o.me) : null,
      name: str(o.name),
      ...papers(o, pin), photos: { out: count(ph.out), in: count(ph.in) },
    },
  }
}

/** คำสั่งของ POST /api/my-car ; แนบสลิปและรูปบัตร = multipart (postSlip, postCard ใน components/cars/portal/api.ts) (ตอบ { ok: true, data } | { ok: false, message, stale? }) */
export type MyCarOp =
  | { op: 'open'; token: string; pin?: string; seen?: boolean }                                        // data = MyCarView ดิบ → parseMyCar
  | { op: 'sign'; token: string; pin: string; id: string; key: string; name: string; sign: string }     // data = MyCarView ดิบ ; stale = ร้านแก้สัญญาแล้ว ให้เปิดใหม่
  | { op: 'info'; token: string; pin: string; p: InfoPatch }                                            // data = MyCarView ดิบ ; p = เฉพาะช่องที่แก้
  | { op: 'point'; token: string; lat: number; lng: number; acc: number; start?: boolean }              // data = { on, at? } ; on = false → หยุดส่ง
  | { op: 'stop'; token: string }                                                                       // data = { on: false }
  | { op: 'live'; token: string; pin?: string; seen?: boolean }                                        // data ดิบ → parseMyLive (lib/carsLive.ts)
  | { op: 'receive'; token: string; pin: string; key: string; name: string; sign: string }              // เซ็นรับรถ / รับทราบตอนคืนรถ ; data เหมือน live ; stale = พนักงานเพิ่งแก้ข้อมูล
  | { op: 'shots'; token: string; pin: string }                                                         // รูปที่พนักงานถ่ายไว้ระหว่างส่ง-รับ ; data = { list: { spot, url }[] }
  | { op: 'photos'; token: string; pin: string }                                                        // data = { out: { spot, url }[], in: { spot, url }[] }
