// ===== ร้านที่ 6 "เช่ารถ" (/cars/*) — ค่าคงที่ ชนิดข้อมูล และสูตรคิดเงินที่ใช้ร่วมกันทุกหน้า =====
// ไฟล์นี้ไม่มี 'use client' และไม่แตะฐานข้อมูล — ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์
// ฐานข้อมูล: supabase-fix-39 ถึง 42 (ทุกอย่างผ่านฟังก์ชัน car_* เท่านั้น อ่านตารางตรงไม่ได้) · เรียกจากหน้าจอด้วย lib/carsRpc.ts
import { num, round2 } from '@/lib/money'

/** ชื่อเริ่มต้นเมื่อยังไม่ได้ตั้งชื่อร้านในหน้าตั้งค่า */
export const DEFAULT_CAR_SHOP_NAME = 'Max EV Cars'
/** ชื่อร้านที่ใช้แสดงทุกที่: ชื่อที่ตั้งไว้ ; ยังไม่ตั้ง หรือยังเป็นคำกลางเดิม = ชื่อเริ่มต้น */
export function carShopName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim() : ''
  return !name || name === 'ร้านเช่ารถ' ? DEFAULT_CAR_SHOP_NAME : name
}
/** ประเภทร้าน (การ์ดหน้าเลือกร้าน + บรรทัดเล็กใต้ชื่อร้าน) */
export const CAR_SHOP_KIND = 'ระบบเช่ารถ · สัญญา · รับ-คืนรถ'
export const CARS_MISSING_MSG = 'ฐานข้อมูลของร้านเช่ารถยังติดตั้งไม่ครบ — รันไฟล์ supabase-fix-39, 40, 41 และ 42 ตามลำดับก่อน'

export const CAR_FILES_BUCKET = 'car-files'   // รูปบัตร รูปรับ-คืนรถ สลิป (ส่วนตัว)
export const CAR_VIDEO_BUCKET = 'car-video'   // วิดีโอรอบคันตอนส่ง-รับรถ (ส่วนตัว)
export const CAR_PUBLIC_BUCKET = 'car-public' // รูปรถ โลโก้

// ---------- รถ ----------
export type CarStatus = 'ready' | 'repair' | 'off'
export const CAR_STATUS_LABEL: Readonly<Record<CarStatus, string>> = { ready: 'พร้อมให้เช่า', repair: 'ซ่อม/งดให้เช่า', off: 'เลิกใช้' }
export type CarFuel = 'ev' | 'petrol' | 'diesel' | 'hybrid' | 'gas'
export const CAR_FUEL_LABEL: Readonly<Record<CarFuel, string>> = { ev: 'ไฟฟ้า 100%', petrol: 'เบนซิน', diesel: 'ดีเซล', hybrid: 'ไฮบริด', gas: 'แก๊ส' }
export type CarGear = 'auto' | 'manual'
export const CAR_GEAR_LABEL: Readonly<Record<CarGear, string>> = { auto: 'เกียร์อัตโนมัติ', manual: 'เกียร์ธรรมดา' }
/** ราคาต่อวันเมื่อเช่าตั้งแต่ min วันขึ้นไป (เรียงจากน้อยไปมาก ช่องแรกต้องเริ่มที่ 1) */
export interface CarRate { min: number; price: number }

export interface Car {
  id: string
  plate: string
  province: string
  brand: string
  model: string
  year: number | null
  color: string
  seats: number
  fuel: CarFuel
  gear: CarGear
  vin: string
  engine_no: string
  engine_size: string // เช่น "1500 ซีซี" "230 กิโลวัตต์"
  features: string
  rates: CarRate[]
  deposit: number
  km_per_day: number | null // null = ไม่จำกัดระยะทาง
  over_km_fee: number
  late_fee_hour: number
  photos: string[] // path ในถัง car-public (รูปแรก = รูปหลัก)
  status: CarStatus
  odo: number
  tax_due: string | null // YYYY-MM-DD
  prb_due: string | null
  ins_due: string | null
  ins_company: string
  ins_policy: string
  ins_class: string
  deductible: number
  service_day: string | null
  service_odo: number | null
  note: string
  sort: number
  created_at: string
  updated_at: string
  // เฉพาะผู้จัดการ (พนักงานไม่ได้รับคีย์เหล่านี้)
  owner_name?: string
  buy_day?: string | null
  buy_price?: number | null
  month_cost?: number | null
}

export function carName(c: Pick<Car, 'brand' | 'model'> | null | undefined): string {
  return c ? `${c.brand} ${c.model}`.trim() || 'รถไม่มีชื่อ' : 'รถไม่มีชื่อ'
}
/** 'BYD SEALION 7 · 1กข 1234' */
export function carTitle(c: Pick<Car, 'brand' | 'model' | 'plate'> | null | undefined): string {
  if (!c) return 'รถไม่มีชื่อ'
  return c.plate.trim() ? `${carName(c)} · ${c.plate.trim()}` : carName(c)
}

// ---------- ลูกค้า ----------
export interface CarCustomer {
  id: string
  kind: 'person' | 'company'
  name: string
  id_no: string // เลขบัตรประชาชน / พาสปอร์ต / เลขผู้เสียภาษีของบริษัท
  contact_name: string
  phone: string
  phone2: string
  line: string
  email: string
  address: string
  license_no: string
  license_kind: string // ชนิดใบขับขี่
  license_day: string | null // วันออกใบขับขี่
  license_exp: string | null
  sos_name: string
  sos_phone: string
  id_photo: string | null // path ในถัง car-files
  license_photo: string | null
  black: boolean
  black_reason: string
  note: string
  created_at: string
  updated_at: string
  // เฉพาะในรายการ (car_customers)
  trips?: number
  last_at?: string | null
}

// ---------- ใบเช่า ----------
export type RentalStatus = 'hold' | 'booked' | 'out' | 'done' | 'cancelled'
export const RENTAL_STATUS_LABEL: Readonly<Record<RentalStatus, string>> = {
  hold: 'รอมัดจำ', booked: 'จองแล้ว', out: 'กำลังเช่า', done: 'คืนรถแล้ว', cancelled: 'ยกเลิก',
}
export interface MoneyLine { name: string; amount: number }
export interface CarDriver { name: string; phone: string; license_no: string }

/** แถวสั้น (รายการ ปฏิทิน หน้าแรก) */
export interface RentalRow {
  id: string
  code: string
  status: RentalStatus
  car_id: string
  customer_id: string
  name: string
  phone: string
  line: string
  black: boolean
  start_at: string
  end_at: string
  out_at: string | null
  in_at: string | null
  days: number
  total: number
  deposit: number // เงินประกันที่ต้องวาง
  paid: number    // ค่าเช่าที่รับแล้วสุทธิ (รวมเงินประกันที่หัก ลบเงินที่คืน)
  held: number    // เงินประกันที่ร้านถืออยู่ตอนนี้
  due: number     // ค้างชำระ (ติดลบ = ต้องคืนลูกค้า)
  contract_ok: boolean
  hold_until: string | null
  info?: boolean  // ลูกค้ากรอกข้อมูลผ่านลิงก์แล้ว ร้านยังไม่ตรวจ (มีเมื่อรัน fix-49 แล้ว)
  slip?: number   // สลิปจากลูกค้าที่ร้านยังไม่ตรวจ (มีเมื่อรัน fix-47 แล้ว)
  pickup_place: string
  return_place: string
  send_by: string // พนักงานที่มอบหมายให้ส่งรถ
  take_by: string // พนักงานที่มอบหมายให้รับรถคืน
  created_at: string
}
export interface HandoverCheck { name: string; ok: boolean; note?: string }
/** รูปรถ 1 รูป: spot = มุมตามรายการในตั้งค่า (ใช้วางเทียบส่ง/รับ) ; '' = รูปเพิ่มเติม/ร่องรอย */
export interface HandoverPhoto { spot: string; path: string }
/** วิดีโอรอบคัน (ถัง car-video) ; late = แนบหลังกดยืนยันแล้ว (at/by มาจากฐานข้อมูล) */
export interface CarVideo { path: string; sec?: number; at?: string; by?: string; late?: boolean }
/** ข้อมูลตอนส่งมอบ (out_info) / รับคืน (in_info) — ฐานข้อมูลบังคับให้ครบ ดู handoverMissing */
export interface HandoverInfo {
  odo?: number
  energy?: number // น้ำมัน/แบตเตอรี่ 0–100 %
  checks?: HandoverCheck[]
  photos?: HandoverPhoto[] // ในถัง car-files
  videos?: CarVideo[]
  video_skip?: string // ผู้จัดการข้ามการถ่ายวิดีโอ เพราะอะไร
  damage?: string // ร่องรอย/ความเสียหายที่พบ
  scratch_fee?: number // ค่าซ่อมรอยใหม่ รอยละกี่บาท ที่ลูกค้าเซ็นตกลงตอนรับรถใบนี้ (ไม่มี = ไม่ได้ตกลงกันไว้)
  id_ok?: boolean // ตรวจบัตรประชาชน + ใบขับขี่ตัวจริงแล้ว (ตอนส่งรถ)
  sign?: string // ลายเซ็นลูกค้า (เส้น SVG)
  sign_by?: { name: string; at: string } // ลูกค้าเซ็นเองในลิงก์ (ไม่มี = เซ็นบนเครื่องพนักงาน)
  share?: string // ตอนส่งรถ: 'on' = ลูกค้าแชร์ตำแหน่งแล้ว ; อื่นๆ = เหตุผลที่ไม่ได้แชร์
  energy_min?: number // รถไฟฟ้า: คืนแบตได้ตั้งแต่กี่ % ตอนส่งรถ (ร้านแก้ตั้งค่าทีหลังไม่กระทบใบนี้)
  rule?: Pick<CarSettings, 'grace_hours' | 'late_day_after'> & Partial<Pick<CarSettings, 'energy_fee' | 'scratch_fee'>> // กติกาคืนช้าตอนเซ็นสัญญา (ร้านแก้ตั้งค่าทีหลังไม่กระทบใบที่ออกไปแล้ว)
  charges?: MoneyLine[] // ค่าใช้จ่ายที่ลูกค้าเห็นตอนเซ็นรับคืน
  by?: string
}
export type CarPayKind = 'rent' | 'refund' | 'deposit_in' | 'deposit_out' | 'deposit_use'
export const CAR_PAY_KIND_LABEL: Readonly<Record<CarPayKind, string>> = {
  rent: 'รับค่าเช่า/มัดจำ', refund: 'คืนค่าเช่า', deposit_in: 'รับเงินประกัน', deposit_out: 'คืนเงินประกัน', deposit_use: 'หักจากเงินประกัน',
}
/** wht = ลูกค้าบริษัทหักภาษี ณ ที่จ่าย 5% (นับเป็นชำระแล้ว แต่ไม่ใช่เงินที่เข้าร้าน) */
export type CarPayMethod = 'transfer' | 'cash' | 'card' | 'wht' | 'other'
export const CAR_PAY_METHOD_LABEL: Readonly<Record<CarPayMethod, string>> = { transfer: 'โอน', cash: 'เงินสด', card: 'บัตรเครดิต', wht: 'หัก ณ ที่จ่าย', other: 'อื่นๆ' }
export interface CarPayment {
  id: string
  booking_id: string
  kind: CarPayKind
  amount: number
  method: CarPayMethod
  paid_on: string
  slip: string | null
  note: string
  by_id: string | null
  by_name: string
  created_at: string
  void_at: string | null
  void_by: string
  void_reason: string
  // เฉพาะในหน้าการเงิน (car_money)
  code?: string
  car_id?: string
  name?: string
}
/** ที่ส่งไปบันทึก (id สร้างจากหน้าจอ: ส่งซ้ำไม่รับซ้ำ) */
export interface CarPayInput { id: string; kind: CarPayKind; amount: number; method: CarPayMethod; paid_on?: string; slip?: string | null; note?: string }
/** สลิปที่ลูกค้าส่งจากลิงก์ (supabase-fix-47) ; amount = ยอดที่หน้าลูกค้าขอให้โอน ไม่ใช่ยอดที่อ่านจากสลิป ; เงินลงบัญชีเมื่อร้านกดรับเท่านั้น */
export interface CarSlip {
  id: string
  at: string
  path: string
  kind: 'book' | 'rest'
  amount: number
  state: 'wait' | 'ok' | 'no'
  reason: string
  by_name: string
  done_at: string | null
  dup: string | null // เลขใบเช่าที่เคยได้รูปเดียวกันนี้แล้ว
}
/** สลิปที่ร้านยังไม่ตรวจ เก่าสุดก่อน */
export const waitingSlips = (r: { slips?: CarSlip[] }): CarSlip[] => (r.slips ?? []).filter(s => s.state === 'wait').reverse()
export interface CarContractMeta { id: string; booking_id: string; no: number; sha: string; by_name: string; created_at: string }
export interface CarLog { id: number; at: string; by_name: string; what: string; data: unknown }

export interface Rental extends RentalRow {
  day_price: number
  discount: number
  extras: MoneyLine[]
  charges: MoneyLine[]
  km_per_day: number | null
  over_km_fee: number
  late_fee_hour: number
  deductible: number
  dest: string
  drivers: CarDriver[]
  source: string
  note: string
  out_info: HandoverInfo | null
  in_info: HandoverInfo | null
  cancel_reason: string
  created_by: string
  updated_at: string // ส่งกลับเป็น p_seen ตอนแก้ (กันทับกัน)
  customer: CarCustomer
  payments: CarPayment[]
  slips?: CarSlip[]  // ใหม่ → เก่า ; undefined = ยังไม่ได้รัน fix-47
  contracts: CarContractMeta[]
  // 3 ช่องนี้มากับใบเช่าทุกครั้งที่อ่าน ; undefined = ยังไม่ได้รัน fix-48
  who?: { car: Partial<Car>; shop: unknown } // ข้อมูลรถและร้านล่าสุด (หน้าที่เปิดค้างไว้ไม่พิมพ์ข้อมูลเก่าลงสัญญา)
  seen?: string                              // รหัสของข้อมูลชุดนี้ ส่งกลับไปกับสัญญา ไม่ตรงกับฐานข้อมูล = ต้องอ่านใหม่
  sign_old?: boolean                         // แก้ข้อมูลรถ ร้าน หรือลูกค้าหลังเซ็นฉบับที่ใช้อยู่
  logs: CarLog[]
  next: RentalRow | null // ใบเช่าถัดไปของรถคันนี้
}
export interface CarBlock { id: string; car_id: string; start_at: string; end_at: string; reason: string }

export type CarExpenseCat = 'repair' | 'wash' | 'energy' | 'insurance' | 'tax' | 'installment' | 'fine' | 'delivery' | 'ads' | 'wage' | 'other'
export const CAR_EXPENSE_LABEL: Readonly<Record<CarExpenseCat, string>> = {
  repair: 'ซ่อม/บำรุงรักษา', wash: 'ล้างรถ', energy: 'น้ำมัน/ชาร์จไฟ', insurance: 'ประกันภัย', tax: 'ภาษี/พ.ร.บ.', installment: 'ค่างวดรถ',
  fine: 'ใบสั่ง/ค่าปรับ', delivery: 'ส่ง-รับรถ', ads: 'โฆษณา', wage: 'ค่าแรง', other: 'อื่นๆ',
}
export interface CarExpense {
  id: string
  car_id: string | null
  day: string
  cat: CarExpenseCat
  amount: number
  vendor: string
  note: string
  slip: string | null
  by_id: string | null
  by_name: string
  created_at: string
  void_at: string | null
  void_by: string
  void_reason: string
}

// ---------- ตั้งค่าร้าน ----------
export interface CarBank { bank: string; no: string; name: string }
export interface CarClause { title: string; body: string }
export interface CarSettings {
  shop_name: string
  lessor_name: string    // ชื่อผู้ให้เช่าในสัญญา (บุคคลหรือบริษัท)
  lessor_id_no: string
  lessor_address: string
  signer: string         // ผู้มีอำนาจลงนาม (เมื่อผู้ให้เช่าเป็นบริษัท)
  sign_name: string      // ชื่อ + ลายเซ็นฝั่งร้านที่ใส่ให้ทุกเอกสาร (อ่านผ่าน shopSign)
  sign_ink: string       // เส้น SVG จากช่องเซ็น
  vat_from: string       // วันที่เริ่มจด VAT ('' = ทุกวัน) เงินที่รับก่อนวันนี้ไม่แยก VAT
  vat: boolean           // จด VAT แล้ว = ราคาที่กรอกรวม VAT 7% และสัญญา/ใบเสร็จแยกยอดให้เห็น
  phone: string
  email: string
  line_id: string
  facebook: string
  logo_path: string
  banks: CarBank[]
  promptpay: string
  promptpay_name: string   // ชื่อบัญชีที่ขึ้นในแอปธนาคารตอนสแกน (ลูกค้าใช้เทียบก่อนโอน)
  // กติกาเริ่มต้น (รถแต่ละคันแก้เองได้)
  grace_hours: number      // คืนช้าไม่คิดเงินกี่ชั่วโมง
  late_day_after: number   // ช้าเกินกี่ชั่วโมง คิดเป็น 1 วัน
  late_fee_hour: number
  buffer_hours: number     // เวลาเตรียมรถก่อนคันถัดไป (เตือนเท่านั้น)
  hold_hours: number       // ล็อกคิวรอมัดจำกี่ชั่วโมง
  booking_money: number    // มัดจำจอง
  deposit: number          // เงินประกัน
  km_per_day: number | null
  over_km_fee: number
  energy_fee: number       // แบต/น้ำมันขาด คิด % ละกี่บาท (0 = ไม่คิดอัตโนมัติ)
  clean_fee: number
  smoke_fee: number
  scratch_fee: number      // ค่าซ่อมรอยขีดข่วนใหม่ รอยละ (0 = ไม่ใช้) — ข้อความที่ลูกค้าเห็นมาจาก scratchRule เสมอ
  deductible: number
  deposit_return_days: number // เฉพาะประกันที่รับผ่านบัตรเครดิต (กฎหมายให้ไม่เกิน 45 วัน) ; เงินสด/โอนต้องคืนในวันที่รับรถคืน
  energy_min: number       // รถไฟฟ้า: แบตเหลือกี่ % ขึ้นไปคืนได้เลย (0 = ใช้ energy_rule เหมือนรถน้ำมัน)
  energy_rule: string      // ข้อตกลงน้ำมัน/แบตเตอรี่ — แสดงให้ลูกค้าเห็นผ่าน energyRule เสมอ
  area: string             // พื้นที่ที่ใช้รถได้
  extras: MoneyLine[]      // บริการเสริมที่เลือกได้ตอนจอง
  places: string[]         // จุดรับ-คืนรถ
  sources: string[]        // ลูกค้ารู้จักจาก
  checklist: string[]      // ของที่ตรวจตอนส่งมอบ/รับคืน
  photo_spots: string[]    // มุมถ่ายรูป
  min_photos: number       // รูปรถอย่างน้อยกี่รูปถึงปิดงานส่ง/รับรถได้
  staff: string[]          // ชื่อพนักงานส่ง-รับรถ (ใช้มอบหมายงาน)
  clauses: CarClause[]     // ข้อสัญญา (ว่าง = ใช้ชุดเริ่มต้นใน lib/carsContract.ts)
}
// ตัวเลขเริ่มต้นเป็นคำแนะนำ — ผู้จัดการแก้ได้ในหน้าตั้งค่า
export const DEFAULT_CAR_SETTINGS: CarSettings = {
  shop_name: '', lessor_name: '', lessor_id_no: '', lessor_address: '', signer: '', sign_name: '', sign_ink: '', vat: false, vat_from: '', phone: '', email: '', line_id: '', facebook: '', logo_path: '', banks: [], promptpay: '', promptpay_name: '',
  grace_hours: 1, late_day_after: 5, late_fee_hour: 200, buffer_hours: 2, hold_hours: 24, booking_money: 1000, deposit: 5000, km_per_day: 300, over_km_fee: 5,
  energy_fee: 0, clean_fee: 500, smoke_fee: 2000, scratch_fee: 500, deductible: 5000, deposit_return_days: 30, energy_min: 60, energy_rule: 'รับเต็ม คืนเต็ม', area: 'ทั่วราชอาณาจักรไทย',
  extras: [
    { name: 'ส่ง-รับรถนอกสถานที่', amount: 500 },
    { name: 'เบาะนั่งเด็ก', amount: 200 },
    { name: 'เพิ่มผู้ขับ 1 คน', amount: 200 },
  ],
  places: ['ที่ร้าน'],
  sources: ['LINE', 'Facebook', 'TikTok', 'ลูกค้าเก่า', 'เพื่อนแนะนำ', 'หน้าร้าน'],
  checklist: [], photo_spots: [], min_photos: 8, staff: [], clauses: [],
}

function str(v: unknown, fallback = ''): string { return typeof v === 'string' ? v : fallback }
function list<T>(v: unknown, pick: (x: Record<string, unknown>) => T | null): T[] {
  if (!Array.isArray(v)) return []
  return v.map(x => (x && typeof x === 'object' ? pick(x as Record<string, unknown>) : null)).filter((x): x is T => x !== null)
}
function words(v: unknown, fallback: string[]): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : fallback
}
/** ค่าที่บันทึกไว้ทับค่าเริ่มต้นทีละช่อง (ช่องที่ผิดชนิด = ค่าเริ่มต้น) */
export function parseCarSettings(raw: unknown): CarSettings {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const d = DEFAULT_CAR_SETTINGS
  const n = (k: keyof CarSettings) => (typeof o[k] === 'number' && Number.isFinite(o[k]) && (o[k] as number) >= 0 ? (o[k] as number) : (d[k] as number))
  return {
    shop_name: str(o.shop_name).trim(), lessor_name: str(o.lessor_name), lessor_id_no: str(o.lessor_id_no), lessor_address: str(o.lessor_address),
    signer: str(o.signer), sign_name: str(o.sign_name).trim(), sign_ink: str(o.sign_ink), vat: o.vat === true, vat_from: str(o.vat_from), email: str(o.email), phone: str(o.phone), line_id: str(o.line_id), facebook: str(o.facebook), logo_path: str(o.logo_path), promptpay: str(o.promptpay),
    promptpay_name: str(o.promptpay_name).trim(),
    banks: list(o.banks, x => ({ bank: str(x.bank), no: str(x.no), name: str(x.name) })),
    grace_hours: n('grace_hours'), late_day_after: n('late_day_after'), late_fee_hour: n('late_fee_hour'), buffer_hours: n('buffer_hours'), hold_hours: n('hold_hours'),
    booking_money: n('booking_money'), deposit: n('deposit'),
    // 0 = ไม่จำกัด (เก็บ null ไม่ได้: ฐานข้อมูลตัดคีย์ที่เป็น null ออก)
    km_per_day: n('km_per_day') || null,
    over_km_fee: n('over_km_fee'), energy_fee: n('energy_fee'), clean_fee: n('clean_fee'), smoke_fee: n('smoke_fee'), scratch_fee: n('scratch_fee'), deductible: n('deductible'),
    deposit_return_days: Math.min(45, n('deposit_return_days')), energy_min: Math.min(100, n('energy_min')), energy_rule: str(o.energy_rule, d.energy_rule), area: str(o.area, d.area),
    extras: Array.isArray(o.extras) ? parseMoneyLines(o.extras) : d.extras,
    places: words(o.places, d.places), sources: words(o.sources, d.sources), checklist: words(o.checklist, d.checklist), photo_spots: words(o.photo_spots, d.photo_spots), min_photos: Math.min(20, Math.round(n('min_photos'))), staff: words(o.staff, d.staff),
    clauses: list(o.clauses, x => ({ title: str(x.title), body: str(x.body) })),
  }
}
/** แตะจุดเดียวไม่ใช่ลายเซ็น (ฐานข้อมูลใช้เกณฑ์เดียวกัน) */
export const inked = (path: string): boolean => path.length > 20
/** ลายเซ็นร้านที่บันทึกไว้ ; ไม่ครบทั้งชื่อและเส้น = ยังไม่มี */
export const shopSign = (s: Pick<CarSettings, 'sign_name' | 'sign_ink'>): { name: string; ink: string } | null => (s.sign_name && inked(s.sign_ink) ? { name: s.sign_name, ink: s.sign_ink } : null)
export function parseMoneyLines(v: unknown): MoneyLine[] {
  return list(v, x => (str(x.name).trim() ? { name: str(x.name).trim(), amount: round2(num(x.amount)) } : null))
}

/** ข้อมูลตั้งต้นของทุกหน้า (car_boot) */
export interface CarBoot { now: string; today: string; manager: boolean; me: string; settings: CarSettings; cars: Car[] }
export function parseCarBoot(raw: unknown): CarBoot {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    now: str(o.now), today: str(o.today), manager: o.manager === true, me: str(o.me), settings: parseCarSettings(o.settings),
    cars: Array.isArray(o.cars) ? (o.cars as Car[]).map(c => ({ ...c, rates: Array.isArray(c.rates) ? c.rates : [], photos: Array.isArray(c.photos) ? c.photos : [] })) : [],
  }
}

/** ข้อมูลรถและร้านชุดที่อ่านมาพร้อมใบเช่า (ใหม่กว่าของที่โหลดตอนเปิดหน้า) ; ลายเซ็นร้านไม่ได้มากับใบเช่า ใช้ของเดิม */
export function freshWho<C extends Car | undefined>(car: C, s: CarSettings, r: Pick<Rental, 'who'>): { car: C; settings: CarSettings } {
  if (!r.who) return { car, settings: s }
  return { car: car && { ...car, ...r.who.car }, settings: { ...parseCarSettings(r.who.shop), sign_name: s.sign_name, sign_ink: s.sign_ink } }
}
export const freshBoot = (boot: CarBoot, r: Pick<Rental, 'car_id' | 'who'>): CarBoot =>
  (r.who ? { ...boot, settings: freshWho(undefined, boot.settings, r).settings, cars: boot.cars.map(c => (c.id === r.car_id ? freshWho(c, boot.settings, r).car : c)) } : boot)

/** หน้าแรก (car_home) — คีย์ที่มี ? ได้เฉพาะผู้จัดการ */
export interface CarHome {
  now: string
  today: string
  rows: RentalRow[] // ใบที่ยังไม่จบ + คืนวันนี้ + คืนแล้วแต่เงินยังไม่ลงตัว
  blocks: CarBlock[]
  income_today: number
  income_month?: number
  income_last?: number
  expense_month?: number
  days?: { day: string; amount: number }[] // รายรับ 30 วันล่าสุด (เก่า → ใหม่)
}
export interface CarReport {
  income: { m: string; car_id: string; kind: CarPayKind; amount: number }[]
  expense: { m: string; car_id: string | null; cat: CarExpenseCat; amount: number }[]
  usage: { car_id: string; trips: number; hours: number }[]
  customers: { customer_id: string; name: string; trips: number; amount: number }[]
  sources: { source: string; trips: number }[]
  held_now: number // เงินประกันลูกค้าที่ร้านถืออยู่ตอนนี้ (ไม่ใช่รายได้)
  files: number    // ขนาดรูปทั้งหมด (ไบต์)
}
/** รายได้ = รับค่าเช่า + หักประกัน − คืนค่าเช่า (เงินประกันที่รับ/คืนไม่ใช่รายได้) */
export function incomeOf(kind: CarPayKind, amount: number): number {
  return kind === 'rent' || kind === 'deposit_use' ? amount : kind === 'refund' ? -amount : 0
}

// ---------- วันเวลา (เวลาไทยเสมอ ไม่ขึ้นกับเครื่อง) ----------
const HOUR = 3600_000
const BKK = 7 * HOUR
/** ISO → { day: 'YYYY-MM-DD', time: 'HH:MM' } เวลาไทย (ใช้กับ <input type="date|time">) */
export function toBkkParts(iso: string | number | Date): { day: string; time: string } {
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return { day: '', time: '' }
  const s = new Date(t + BKK).toISOString()
  return { day: s.slice(0, 10), time: s.slice(11, 16) }
}
/** วัน + เวลาไทย → ISO ; กรอกไม่ครบ/ผิดรูป → null */
export function fromBkkParts(day: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return null
  const t = Date.parse(`${day}T${time}:00+07:00`)
  return Number.isFinite(t) && toBkkParts(t).day === day ? new Date(t).toISOString() : null
}
const TH_MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const TH_DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']
/** 'ส. 26 ธ.ค. 69 14:00' (short = ไม่มีปี: 'ส. 26 ธ.ค. 14:00') */
export function carWhen(iso: string | null | undefined, short = false): string {
  if (!iso) return '-'
  const { day, time } = toBkkParts(iso)
  if (!day) return '-'
  const [y, m, d] = day.split('-').map(Number)
  const dow = TH_DOW[new Date(`${day}T00:00:00Z`).getUTCDay()]
  return `${dow} ${d} ${TH_MONTH[m - 1]}${short ? '' : ` ${String(y + 543).slice(2)}`} ${time}`
}
/** ระยะเวลาเป็นคำ: 90 นาที → '1 ชม. 30 นาที' ; 50 ชม. → '2 วัน 2 ชม.' */
export function carSpan(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000))
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60
  if (d > 0) return h > 0 ? `${d} วัน ${h} ชม.` : `${d} วัน`
  if (h > 0) return m > 0 ? `${h} ชม. ${m} นาที` : `${h} ชม.`
  return `${m} นาที`
}

// ---------- คิดเงิน ----------
/** จำนวนวันเช่า: 24 ชม. = 1 วัน ; เกินไม่ถึงเวลาผ่อนผัน = ไม่คิดเพิ่ม ; อย่างน้อย 1 วัน */
export function rentDays(startIso: string, endIso: string, graceHours: number): number {
  const ms = Date.parse(endIso) - Date.parse(startIso)
  if (!Number.isFinite(ms) || ms <= 0) return 1
  return Math.max(1, Math.ceil((ms - Math.max(0, graceHours) * HOUR) / (24 * HOUR)))
}
/** ราคาต่อวันตามจำนวนวัน (ช่องที่ min มากที่สุดซึ่งไม่เกินจำนวนวัน) ; ยังไม่ตั้งราคา = 0 */
export function dayPriceFor(rates: readonly CarRate[], days: number): number {
  let price = 0
  for (const r of rates) if (days >= r.min) price = num(r.price)
  return price
}
/** '1–3 วัน' '4–7 วัน' '15 วันขึ้นไป' */
export function rateLabel(rates: readonly CarRate[], i: number): string {
  const from = rates[i].min, next = rates[i + 1]
  if (!next) return `${from} วันขึ้นไป`
  return next.min - 1 === from ? `${from} วัน` : `${from}–${next.min - 1} วัน`
}
/** คืนก่อนกำหนด: จำนวนวันที่ใช้จริง (กฎหมายให้คืนค่าเช่าตามส่วน) ; ไม่เร็วกว่ากำหนดถึง 1 วันเต็ม = จำนวนวันเดิม */
export function usedDays(r: Pick<Rental, 'start_at' | 'days'>, backAt: string, graceHours: number): number {
  return Math.min(r.days, rentDays(r.start_at, backAt, graceHours))
}
/** วันนี้ (วันที่รับเงิน/วันเริ่มเช่า) อยู่ในช่วงที่ร้านจด VAT แล้วหรือยัง */
export const vatOn = (s: Pick<CarSettings, 'vat' | 'vat_from'>, day: string): boolean => s.vat && day >= s.vat_from
/** แยก VAT ออกจากยอดที่รวม VAT แล้ว */
export function vatParts(total: number): { base: number; vat: number } {
  const base = round2(total / 1.07)
  return { base, vat: round2(total - base) }
}
export function sumLines(lines: readonly MoneyLine[]): number {
  return round2(lines.reduce((n, l) => n + num(l.amount), 0))
}
/** ยอดรวมใบเช่า — สูตรเดียวกับคอลัมน์ total ในฐานข้อมูล */
export function rentalTotal(r: { days: number; day_price: number; discount: number; extras: readonly MoneyLine[]; charges?: readonly MoneyLine[] }): number {
  return round2(r.days * num(r.day_price) - num(r.discount) + sumLines(r.extras) + sumLines(r.charges ?? []))
}

export interface SuggestedCharge extends MoneyLine { key: 'late' | 'km' | 'energy'; why: string }
type LateRule = Pick<CarSettings, 'grace_hours' | 'late_day_after'>
/** กติกาคืนช้าของใบนี้ = ที่เก็บไว้ตอนส่งรถ (ตรงกับสัญญาที่เซ็น) ; ใบที่ไม่มี = ตามตั้งค่าปัจจุบัน */
export const agreedRule = <T extends LateRule>(r: Pick<Rental, 'out_info'>, s: T): T => ({ ...s, ...r.out_info?.rule })
/** เวลาที่คืนช้า แยกเป็นวันกับชั่วโมงที่คิดเงิน (อยู่ในเวลาผ่อนผัน = 0) */
export function lateParts(endAt: string, backAt: string, s: LateRule): { days: number; hours: number } {
  const ms = Date.parse(backAt) - Date.parse(endAt)
  if (!(ms > s.grace_hours * HOUR)) return { days: 0, hours: 0 }
  const hours = Math.max(0, Math.ceil((ms - HOUR / 4) / HOUR)) // เศษไม่เกิน 15 นาทีไม่นับ (ตรงกับข้อสัญญา "คืนรถช้า")
  const days = Math.floor(hours / 24), rest = hours % 24
  return s.late_day_after > 0 && rest > s.late_day_after ? { days: days + 1, hours: 0 } : { days, hours: rest }
}
/** ระยะทางที่ใช้ได้ทั้งใบ รวมวันที่คิดเงินเพิ่มเพราะคืนช้า ; null = ไม่จำกัด */
export function kmAllowed(r: Pick<Rental, 'km_per_day' | 'days' | 'end_at'>, backAt: string | null, s: LateRule): number | null {
  return r.km_per_day ? r.km_per_day * (r.days + (backAt ? lateParts(r.end_at, backAt, s).days : 0)) : null
}
/** ชื่อผู้ให้เช่าเป็นนิติบุคคล (ต้องมีผู้มีอำนาจลงนาม) */
export const isCompanyName = (name: string) => /บริษัท|บจก|หจก|ห้างหุ้นส่วน|บมจ/.test(name)
/** ข้อตกลงแบต/น้ำมันของรถชนิดนี้ (ข้อความในสัญญา หน้าลูกค้า LINE และขั้นส่งรถ) */
export function energyRule(s: Pick<CarSettings, 'energy_min' | 'energy_rule'>, fuel?: Car['fuel'], out?: { energy?: number | null; energy_min?: number } | null): string {
  const min = fuel === 'ev' ? out?.energy_min ?? s.energy_min : 0 // out = ส่งรถแล้ว: ส่งไม่ถึงเกณฑ์ บอกเท่าที่ส่งจริง (ตรงกับ energyNeed)
  return min > 0 ? `คืนได้เมื่อแบตเหลือ ${Math.min(min, out?.energy ?? min)}% ขึ้นไป ไม่ต้องชาร์จเต็ม` : s.energy_rule
}
/**
 * ข้อตกลงค่ารอยขีดข่วนใหม่: สัญญา ใบตรวจสภาพรถ และตอนอธิบายก่อนเซ็นใช้ข้อความนี้ชุดเดียว ; '' = ไม่ได้ใช้
 * แบบสัญญาเช่ารถของ สคบ. (พ.ศ. 2568 ข้อ 8.2) ให้เรียกได้เท่าที่เสียหายจริงและต้องทักท้วงตอนรับรถคืน → เป็นอัตราค่าซ่อมที่ตกลงกัน ไม่ใช่ค่าปรับตายตัว
 */
export function scratchRule(fee: number | null | undefined): string {
  if (!fee || fee <= 0) return ''
  return `รอยขีดข่วนใหม่ที่เกิดจากผู้เช่าหรือผู้ขับ คิดค่าซ่อมรอยละ ${fee.toLocaleString('en-US')} บาท ถ้าค่าซ่อมจริงถูกกว่านี้คิดเท่าที่จ่ายจริง ร้านต้องชี้รอยและเปิดรูปหรือวิดีโอก่อนและหลังให้ดูตอนรับรถคืน รอยเดิมที่บันทึกไว้ตอนส่งรถ รอยสึกหรอจากการใช้งานปกติ และรอยที่ผู้เช่าไม่ได้มีส่วนผิดไม่คิดเงิน ส่วนรอยบุบ แตก ร้าว หรือชิ้นส่วนที่ต้องเปลี่ยน คิดตามค่าซ่อมจริงแทน ไม่คิดซ้ำกับค่ารอย`
}
/** ระดับที่ลูกค้าต้องคืน (%): เท่าตอนส่งมอบ ; รถไฟฟ้าไม่เกินเกณฑ์ของร้าน ; null = ไม่ได้จดตอนส่ง */
export function energyNeed(out: HandoverInfo | null, s: Partial<Pick<CarSettings, 'energy_min'>>, fuel?: Car['fuel']): number | null {
  if (typeof out?.energy !== 'number') return null
  const min = fuel === 'ev' ? out.energy_min ?? s.energy_min ?? 0 : 0
  return min > 0 ? Math.min(out.energy, min) : out.energy
}
/** ยอดที่ลูกค้าต้องโอน: book = เงินจอง ; rest = ค่าเช่าที่เหลือ + เงินประกันที่ยังไม่วาง ; now = ถึงเวลาโอนแล้ว (rest ก่อนรับรถเปิดตั้งแต่ 1 วันก่อนวันรับรถ) */
export interface PayAsk { kind: 'book' | 'rest'; amount: number; rent: number; deposit: number; later: number; now: boolean; from: string }
export function payAsk(r: Pick<Rental, 'status' | 'due' | 'paid' | 'deposit' | 'held' | 'start_at'>, bookingMoney: number, now: number): PayAsk | null {
  if (r.status === 'cancelled') return null
  // คืนรถแล้ว: ร้านหักยอดค้างจากเงินประกันที่ถืออยู่ก่อน ขอให้โอนเฉพาะส่วนที่ไม่พอ
  const rent = Math.max(0, round2(r.due - (r.status === 'done' ? Math.max(0, r.held) : 0))), deposit = r.status === 'done' ? 0 : Math.max(0, round2(r.deposit - r.held)), all = round2(rent + deposit)
  const from = new Date(Date.parse(fromBkkParts(toBkkParts(r.start_at).day, '00:00') ?? r.start_at) - 24 * 3600_000).toISOString()
  const due = r.status === 'out' || r.status === 'done' || now >= Date.parse(from)
  // จองแล้วแต่ยังไม่รับเงินเลย = ยังขอเงินจองอยู่ จนถึงช่วงวันรับรถ
  const book = Math.min(rent, Math.max(0, round2(bookingMoney - r.paid)))
  if (book > 0 && (r.status === 'hold' || (r.status === 'booked' && r.paid <= 0 && r.held <= 0 && !due))) return { kind: 'book', amount: book, rent: book, deposit: 0, later: round2(all - book), now: true, from }
  return all > 0 ? { kind: 'rest', amount: all, rent, deposit, later: 0, now: due, from } : null
}
/** ค่าปรับที่ระบบคิดให้ตอนรับคืน (พนักงานแก้/เอาออกได้) */
export function returnCharges(
  r: Pick<Rental, 'end_at' | 'days' | 'day_price' | 'late_fee_hour' | 'km_per_day' | 'over_km_fee' | 'out_info'>,
  back: { at: string; odo?: number | null; energy?: number | null },
  s: Pick<CarSettings, 'grace_hours' | 'late_day_after' | 'energy_fee'> & Partial<Pick<CarSettings, 'energy_min'>>,
  fuel?: Car['fuel'],
): SuggestedCharge[] {
  const out: SuggestedCharge[] = []
  const lateMs = Date.parse(back.at) - Date.parse(r.end_at)
  const { days: lateDays, hours: rest } = lateParts(r.end_at, back.at, s)
  if (lateDays + rest > 0) {
    // ค่าปรับรายชั่วโมงรวมกันไม่เกินราคา 1 วัน
    const amount = round2(lateDays * r.day_price + (r.day_price > 0 ? Math.min(rest * r.late_fee_hour, r.day_price) : rest * r.late_fee_hour))
    if (amount > 0) {
      const parts = [lateDays > 0 ? `${lateDays} วัน` : '', rest > 0 ? `${rest} ชม.` : ''].filter(Boolean).join(' ')
      out.push({ key: 'late', name: `คืนรถช้า ${parts}`, amount, why: `เลยกำหนด ${carSpan(lateMs)}` })
    }
  }
  const from = r.out_info?.odo
  if (r.km_per_day && r.over_km_fee > 0 && typeof from === 'number' && typeof back.odo === 'number') {
    const used = back.odo - from, free = kmAllowed(r, back.at, s) ?? 0
    if (used > free) out.push({ key: 'km', name: `ระยะทางเกิน ${(used - free).toLocaleString('en-US')} กม.`, amount: round2((used - free) * r.over_km_fee), why: `ใช้ ${used.toLocaleString('en-US')} กม. จากสิทธิ์ ${free.toLocaleString('en-US')} กม.` })
  }
  const had = r.out_info?.energy, need = energyNeed(r.out_info, s, fuel)
  if (s.energy_fee > 0 && need !== null && typeof back.energy === 'number' && back.energy < need) {
    out.push({ key: 'energy', name: `แบต/น้ำมันขาด ${need - back.energy}%`, amount: round2((need - back.energy) * s.energy_fee), why: `ตอนส่งมอบ ${had}% ${need === had ? '' : `ต้องคืนอย่างน้อย ${need}% `}ตอนคืน ${back.energy}%` })
  }
  return out
}
/** ปิดบัญชีตอนคืนรถ: หักประกันเท่าที่ค้าง → คืนส่วนที่เหลือ ; ประกันไม่พอ = more ที่ต้องเก็บเพิ่ม ; จ่ายเกิน = refund */
export function settleDeposit(due: number, held: number): { use: number; back: number; more: number; refund: number } {
  const owe = Math.max(0, round2(due)), use = Math.min(owe, Math.max(0, round2(held)))
  return { use: round2(use), back: round2(held - use), more: round2(owe - use), refund: Math.max(0, round2(-due)) }
}

/** ขั้นตอนส่ง/รับรถที่ยังทำไม่ครบ — เงื่อนไขเดียวกับ car_move ในฐานข้อมูล (ข้ามได้เฉพาะผู้จัดการ พร้อมเหตุผล) */
export type HandoverStep = 'id' | 'contract' | 'meter' | 'photos' | 'checks' | 'sign'
export const HANDOVER_STEP_LABEL: Readonly<Record<HandoverStep, string>> = {
  id: 'ตรวจบัตรตัวจริง', contract: 'เซ็นสัญญา', meter: 'เลขไมล์และแบต/น้ำมัน', photos: 'รูปรถ', checks: 'รายการตรวจรถ', sign: 'ลายเซ็นลูกค้า',
}
export function handoverMissing(to: 'out' | 'done', info: HandoverInfo, contractOk: boolean, minPhotos: number): HandoverStep[] {
  const out: HandoverStep[] = []
  if (to === 'out' && info.id_ok !== true) out.push('id')
  if (to === 'out' && !contractOk) out.push('contract')
  if (typeof info.odo !== 'number' || typeof info.energy !== 'number') out.push('meter')
  if ((info.photos?.length ?? 0) < minPhotos) out.push('photos')
  if ((info.checks?.length ?? 0) === 0) out.push('checks')
  if ((info.sign?.length ?? 0) <= 20) out.push('sign')
  return out
}

// ---------- สถานะที่คิดตามเวลา ----------
export type RentalFlag = 'overdue' | 'late_pickup' | 'hold_expired' | null
export function rentalFlag(r: Pick<RentalRow, 'status' | 'start_at' | 'end_at' | 'hold_until'>, now: number): RentalFlag {
  if (r.status === 'out' && Date.parse(r.end_at) < now) return 'overdue'
  if (r.status === 'hold' && r.hold_until && Date.parse(r.hold_until) < now) return 'hold_expired'
  if ((r.status === 'booked' || r.status === 'hold') && Date.parse(r.start_at) < now) return 'late_pickup'
  return null
}
/** ช่วงที่รถอยู่กับใบเช่านี้จริง (ใช้วาดตาราง) ; ไม่กันรถ = null */
export function occupiedRange(r: Pick<RentalRow, 'status' | 'start_at' | 'end_at' | 'in_at' | 'hold_until'>, now: number): [number, number] | null {
  if (r.status === 'cancelled') return null
  if (r.status === 'hold' && r.hold_until && Date.parse(r.hold_until) < now) return null
  const end = Date.parse(r.end_at)
  return [Date.parse(r.start_at), r.status === 'done' ? Date.parse(r.in_at ?? r.end_at) : r.status === 'out' ? Math.max(end, now) : end]
}
/** ใบเช่า/ช่วงงดให้เช่าที่ชนกับช่วงนี้ (ไม่นับใบที่กำลังแก้) */
export function findClash(
  carId: string, from: number, to: number, rows: readonly RentalRow[], blocks: readonly CarBlock[], now: number, skipId?: string,
): { row?: RentalRow; block?: CarBlock } | null {
  for (const row of rows) {
    if (row.car_id !== carId || row.id === skipId) continue
    const x = occupiedRange(row, now)
    // ใบที่คืนแล้วกันรถถึงกำหนดคืนเท่านั้น (คืนช้าไม่ขวางคิวถัดไป) เหมือน car__clash
    if (x && x[0] < to && (row.status === 'done' ? Math.min(x[1], Date.parse(row.end_at)) : x[1]) > from) return { row }
  }
  const block = blocks.find(b => b.car_id === carId && b.id !== skipId && Date.parse(b.start_at) < to && Date.parse(b.end_at) > from)
  return block ? { block } : null
}

export interface CarAlert { car_id: string; kind: 'tax' | 'prb' | 'ins' | 'service'; label: string; day: string | null; days: number | null; late: boolean }
/** เอกสาร/เช็กระยะที่ใกล้ถึงกำหนด (เอกสารล่วงหน้า 30 วัน เช็กระยะ 14 วัน หรือ 500 กม.) — เงื่อนไขเดียวกับตัวเลขบนเมนู */
export function carAlerts(cars: readonly Car[], today: string): CarAlert[] {
  const left = (day: string) => Math.round((Date.parse(day) - Date.parse(today)) / (24 * HOUR))
  const out: CarAlert[] = []
  for (const c of cars) {
    if (c.status === 'off') continue
    for (const [kind, label, day] of [['tax', 'ภาษีรถ', c.tax_due], ['prb', 'พ.ร.บ.', c.prb_due], ['ins', 'ประกันภัย', c.ins_due]] as const) {
      if (day && left(day) <= 30) out.push({ car_id: c.id, kind, label, day, days: left(day), late: left(day) < 0 })
    }
    const byDay = c.service_day ? left(c.service_day) : null
    if (byDay !== null && byDay <= 14) out.push({ car_id: c.id, kind: 'service', label: 'เช็กระยะ', day: c.service_day, days: byDay, late: byDay < 0 })
    else if (c.service_odo !== null && c.odo >= c.service_odo - 500) out.push({ car_id: c.id, kind: 'service', label: `เช็กระยะ ${c.service_odo.toLocaleString('en-US')} กม.`, day: null, days: null, late: c.odo >= c.service_odo })
  }
  return out.sort((a, b) => (a.days ?? 0) - (b.days ?? 0))
}
