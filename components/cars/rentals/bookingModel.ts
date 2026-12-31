// ===== ฟอร์มจอง/แก้ใบเช่า: ค่าที่กำลังกรอก → ข้อมูลที่ส่ง car_save_booking (ไม่มี React ทดสอบแยกได้) =====
// ช่องที่ระบบคิดให้ (จำนวนวัน ราคา เงื่อนไขของรถ ที่คืนรถ เวลาล็อกคิว ยอดมัดจำ) เก็บเป็น null จนกว่าพนักงานจะแก้เอง
// → เปลี่ยนรถหรือวันเมื่อไร ค่าพวกนี้ตามให้เสมอ โดยไม่ทับค่าที่พนักงานพิมพ์
import { addDaysToKey, baht, daysBetweenKeys, formatThaiDate, isDayKey } from '@/lib/format'
import { num, parseMoneyInput, round2, sameMoney } from '@/lib/money'
import {
  carName, carTitle, carWhen, dayPriceFor, fromBkkParts, occupiedRange, rentDays, rentalTotal, sumLines, toBkkParts, vatOn,
  type Car, type CarBlock, type CarCustomer, type CarDriver, type CarPayMethod, type CarSettings, type MoneyLine, type Rental, type RentalRow, type RentalStatus,
} from '@/lib/cars'
import { placeLines } from '@/lib/carsPlace'
import { fromDrafts, toDrafts, type LineDraft } from '@/components/cars/kit/ui'

export type TermKey = 'deposit' | 'km_per_day' | 'over_km_fee' | 'late_fee_hour' | 'deductible'
export const TERM_KEYS: readonly TermKey[] = ['deposit', 'km_per_day', 'over_km_fee', 'late_fee_hour', 'deductible']

export interface BookingDraft {
  car_id: string
  startDay: string
  startTime: string
  endDay: string
  endTime: string
  days: string | null
  price: string | null
  customer: CarCustomer | null
  pickup: string
  back: string | null // null = ที่เดียวกับที่รับรถ
  dest: string
  drivers: CarDriver[]
  sendBy: string
  takeBy: string
  source: string
  note: string
  discount: string
  extras: LineDraft[]
  terms: Partial<Record<TermKey, string>>
  hold: boolean // ล็อกคิวรอมัดจำ (เฉพาะใบใหม่)
  holdAt: { day: string; time: string } | null
  pay: { on: boolean; amount: string | null; method: CarPayMethod; slip: string[] } // รับเงินพร้อมจอง (เฉพาะใบใหม่)
}
export interface BookingCtx { cars: readonly Car[]; settings: CarSettings; now: number; rental: Rental | null }

export function blankDraft(cars: readonly Car[], s: CarSettings, pre: { car?: string; from?: string; to?: string; fromTime?: string; toTime?: string; customer?: CarCustomer | null } = {}): BookingDraft {
  const usable = cars.filter(c => c.status !== 'off')
  const car = usable.find(c => c.id === pre.car) ?? (usable.length === 1 ? usable[0] : undefined)
  const from = pre.from ?? '', to = pre.to && pre.to >= from ? pre.to : ''
  return {
    car_id: car?.id ?? '', startDay: from, startTime: pre.fromTime ?? '10:00', endDay: from ? (to > from ? to : addDaysToKey(from, 1)) : '', endTime: pre.toTime ?? '10:00', days: null, price: null,
    customer: pre.customer ?? null, pickup: s.places[0] ?? '', back: null, dest: '', drivers: [], sendBy: '', takeBy: '', source: '', note: '', discount: '', extras: [], terms: {},
    hold: false, holdAt: null, pay: { on: false, amount: null, method: 'transfer', slip: [] },
  }
}

/** ใบเดิม → ฟอร์ม ; ค่าที่ตรงกับที่ระบบคิดให้อยู่แล้ว = ให้ระบบคิดตามต่อ (เช่น ต่อวันเช่าแล้วราคาต่อวันเปลี่ยนช่วง) */
export function draftOf(r: Rental, cars: readonly Car[], s: CarSettings): BookingDraft {
  const a = toBkkParts(r.start_at), z = toBkkParts(r.end_at), h = r.hold_until ? toBkkParts(r.hold_until) : null
  const money = (n: number) => String(num(n))
  return {
    car_id: r.car_id, startDay: a.day, startTime: a.time, endDay: z.day, endTime: z.time,
    days: r.days === rentDays(r.start_at, r.end_at, s.grace_hours) ? null : String(r.days),
    price: sameMoney(r.day_price, dayPriceFor(cars.find(c => c.id === r.car_id)?.rates ?? [], r.days)) ? null : money(r.day_price),
    customer: r.customer, pickup: r.pickup_place, back: r.return_place === r.pickup_place ? null : r.return_place, dest: r.dest,
    drivers: r.drivers.map(d => ({ name: d.name ?? '', phone: d.phone ?? '', license_no: d.license_no ?? '' })), sendBy: r.send_by, takeBy: r.take_by, source: r.source, note: r.note,
    discount: num(r.discount) > 0 ? money(r.discount) : '', extras: toDrafts(r.extras),
    terms: { deposit: money(r.deposit), km_per_day: r.km_per_day ? String(r.km_per_day) : '', over_km_fee: money(r.over_km_fee), late_fee_hour: money(r.late_fee_hour), deductible: money(r.deductible) },
    hold: r.status === 'hold', holdAt: h, pay: { on: false, amount: null, method: 'transfer', slip: [] },
  }
}

/** เงื่อนไขตั้งต้น: ของรถคันนั้นก่อน ช่องที่รถไม่ได้ตั้งไว้ใช้ของร้าน (ระยะทางว่าง = รถคันนี้ไม่จำกัด) */
export function termDefault(k: TermKey, car: Car | undefined, s: CarSettings): string {
  const v = k === 'km_per_day' ? (car ? car.km_per_day : s.km_per_day) : car ? num(car[k]) : s[k] // รถเก็บตัวเลขจริงเสมอ: 0 = ไม่คิด ไม่ใช่ใช้ค่าร้าน
  return v ? String(v) : k === 'km_per_day' ? '' : '0'
}

/** เลื่อนวันรับ: เวลาคืนตามเวลารับจนกว่าจะแก้เอง ; วันคืนที่ยังว่างหรือตกก่อนวันรับ → คงจำนวนวันเดิมไว้ */
export function moveStart(d: BookingDraft, day: string, time: string): Partial<BookingDraft> {
  const out: Partial<BookingDraft> = { startDay: day, startTime: time, endTime: d.endTime === d.startTime ? time : d.endTime }
  if (isDayKey(day) && (!d.endDay || d.endDay <= day)) {
    const len = daysBetweenKeys(d.startDay, d.endDay)
    out.endDay = addDaysToKey(day, len > 0 && len <= 100 ? len : 1)
  }
  return out
}

/** คีย์ที่แก้ได้ตามสถานะ (ตรงกับ car_save_booking ในฐานข้อมูล) */
const ALL_KEYS = ['car_id', 'customer_id', 'start_at', 'end_at', 'days', 'day_price', 'discount', 'extras', 'deposit', 'km_per_day', 'over_km_fee', 'late_fee_hour', 'deductible',
  'pickup_place', 'return_place', 'dest', 'drivers', 'source', 'note', 'hold_until', 'send_by', 'take_by'] as const
export type BookingKey = (typeof ALL_KEYS)[number]
const OUT_KEYS: readonly BookingKey[] = ['end_at', 'days', 'day_price', 'discount', 'extras', 'return_place', 'dest', 'drivers', 'note', 'take_by']
export function editableKeys(status: RentalStatus | null): readonly BookingKey[] {
  return status === null || status === 'hold' || status === 'booked' ? ALL_KEYS : status === 'out' ? OUT_KEYS : ['note']
}
/** แก้แล้วไม่กระทบสัญญาที่เซ็นไว้ ; คีย์อื่นทุกตัวทำให้ต้องเซ็นใหม่ */
const FREE_KEYS: readonly BookingKey[] = ['return_place', 'pickup_place', 'dest', 'source', 'note', 'hold_until', 'send_by', 'take_by']
export const breaksContract = (r: Rental | null, patch: Values): boolean => !!r?.contract_ok && Object.keys(patch).some(k => !FREE_KEYS.includes(k as BookingKey))

export type Values = Partial<Record<BookingKey, unknown>>
export interface Worked {
  car: Car | undefined
  start: string | null
  end: string | null
  autoDays: number // 0 = ยังเลือกวันไม่ครบ
  daysText: string
  days: number
  autoPrice: number
  priceText: string
  price: number
  terms: Record<TermKey, string>
  discount: number
  extras: MoneyLine[]
  rent: number
  total: number
  back: string
  holdAt: { day: string; time: string }
  payText: string
  pay: number // 0 = ไม่รับตอนนี้
  errors: Partial<Record<BookingKey | 'pay', string>>
  values: Values
}

const whole = (t: string, max: number): number | null => { const n = parseMoneyInput(t); return n !== null && Number.isInteger(n) && n >= 1 && n <= max ? n : null }
const cash = (t: string): number | null => { const n = t.trim() === '' ? 0 : parseMoneyInput(t); return n !== null && n >= 0 && n <= 9_999_999 ? n : null }

/** คิดทุกช่องจากค่าที่กรอก + ช่องที่ยังผิด (เฉพาะช่องที่แก้ได้ในสถานะนี้) */
export function workOut(d: BookingDraft, { cars, settings: s, now, rental }: BookingCtx): Worked {
  const errors: Worked['errors'] = {}
  const car = cars.find(c => c.id === d.car_id)
  const start = fromBkkParts(d.startDay, d.startTime), end = fromBkkParts(d.endDay, d.endTime)
  const ordered = !!start && !!end && end > start
  if (!car && !rental) errors.car_id = 'เลือกรถก่อน'
  else if (car?.status === 'off' && car.id !== rental?.car_id) errors.car_id = 'รถคันนี้เลิกใช้แล้ว'
  if (!start) errors.start_at = 'เลือกวันและเวลารับรถ'
  if (!end) errors.end_at = 'เลือกวันและเวลาคืนรถ'
  else if (start && !ordered) errors.end_at = 'เวลาคืนต้องหลังเวลารับ'

  const autoDays = ordered ? rentDays(start, end, s.grace_hours) : 0
  const daysText = d.days ?? (autoDays ? String(autoDays) : '')
  const days = whole(daysText, 1000) ?? 0
  if (!days && (ordered || d.days !== null)) errors.days = 'ใส่จำนวนวัน 1 ถึง 1,000'
  const autoPrice = dayPriceFor(car?.rates ?? [], days)
  const priceText = d.price ?? (autoPrice ? String(autoPrice) : '')
  const price = priceText.trim() === '' ? null : cash(priceText)
  if (price === null && (days || d.price !== null)) errors.day_price = 'ใส่ราคาต่อวัน'

  const extras = fromDrafts(d.extras), discount = cash(d.discount)
  if (!extras) errors.extras = 'ใส่ชื่อรายการและจำนวนเงินให้ครบ'
  const rent = round2(days * (price ?? 0))
  const total = rentalTotal({ days, day_price: price ?? 0, discount: discount ?? 0, extras: extras ?? [], charges: rental?.charges })
  if (discount === null) errors.discount = 'ใส่ส่วนลดเป็นตัวเลข'
  else if (discount > 0 && total < 0) errors.discount = 'ส่วนลดเกินค่าเช่า'

  if (!d.customer) errors.customer_id = 'เลือกลูกค้าก่อน'
  const drivers = d.drivers.map(x => ({ name: x.name.trim(), phone: x.phone.trim(), license_no: x.license_no.trim() })).filter(x => x.name || x.phone || x.license_no)
  if (drivers.some(x => !x.name)) errors.drivers = 'ใส่ชื่อผู้ขับให้ครบทุกคน'

  const terms = Object.fromEntries(TERM_KEYS.map(k => [k, d.terms[k] ?? termDefault(k, car, s)])) as Record<TermKey, string>
  const km = terms.km_per_day.trim() === '' ? null : whole(terms.km_per_day, 5000)
  if (km === null && terms.km_per_day.trim() !== '') errors.km_per_day = 'ใส่ 1 ถึง 5,000 กม. หรือเว้นว่าง'
  for (const k of TERM_KEYS) if (k !== 'km_per_day' && cash(terms[k]) === null) errors[k] = 'ใส่เป็นตัวเลข'

  // ล็อกคิวตั้งต้น = ตามชั่วโมงที่ร้านตั้งไว้ แต่ไม่เลยเวลารับรถ
  const until = now + s.hold_hours * 3600_000, startMs = start ? Date.parse(start) : 0
  const holdAt = d.holdAt ?? toBkkParts(startMs > now ? Math.min(until, startMs) : until)
  const noLimit = !!rental && !d.holdAt // ใบเดิมที่ล็อกไว้โดยไม่มีเวลาหมด: ไม่ต้องตั้งให้
  const hold = d.hold && !noLimit ? fromBkkParts(holdAt.day, holdAt.time) : null
  const holdSame = rental?.hold_until && hold && sameValue('hold_until', hold, rental.hold_until)
  if (d.hold && !hold && !noLimit) errors.hold_until = 'เลือกวันและเวลาให้ครบ'
  else if (hold && Date.parse(hold) <= now && !holdSame) errors.hold_until = 'ต้องเป็นเวลาหลังจากนี้'

  const payText = d.pay.amount ?? String(Math.min(s.booking_money || total, total) || '')
  const paying = !rental && !d.hold && d.pay.on
  const pay = paying ? cash(payText) : 0
  if (paying && !pay) errors.pay = 'ใส่จำนวนเงินที่รับ'
  else if (pay && pay > total + 0.004) errors.pay = `ไม่เกินยอดรวม ${baht(total)}`

  const can = editableKeys(rental?.status ?? null)
  for (const k of Object.keys(errors)) if (k !== 'pay' && !can.includes(k as BookingKey)) delete errors[k as BookingKey]
  const back = d.back ?? d.pickup
  return {
    car, start, end, autoDays, daysText, days, autoPrice, priceText, price: price ?? 0, terms, discount: discount ?? 0, extras: extras ?? [], rent, total, back, holdAt, payText, pay: pay ?? 0, errors,
    values: {
      car_id: d.car_id, customer_id: d.customer?.id, start_at: start, end_at: end, days, day_price: price ?? 0, discount: discount ?? 0, extras: extras ?? [],
      deposit: cash(terms.deposit) ?? 0, km_per_day: km, over_km_fee: cash(terms.over_km_fee) ?? 0, late_fee_hour: cash(terms.late_fee_hour) ?? 0, deductible: cash(terms.deductible) ?? 0,
      pickup_place: d.pickup.trim(), return_place: back.trim(), dest: d.dest.trim(), drivers, source: d.source.trim(), note: d.note.trim(), send_by: d.sendBy.trim(), take_by: d.takeBy.trim(),
      ...(d.hold ? { hold_until: hold } : {}),
    },
  }
}

const minute = (v: unknown) => Math.floor(Date.parse(String(v ?? '')) / 60_000) || 0
const lines = (v: unknown) => JSON.stringify((Array.isArray(v) ? v : []).map((l: MoneyLine) => [l.name, num(l.amount)]))
const people = (v: unknown) => JSON.stringify((Array.isArray(v) ? v : []).map((x: CarDriver) => [x.name ?? '', x.phone ?? '', x.license_no ?? '']))
function sameValue(k: BookingKey, a: unknown, b: unknown): boolean {
  if (k === 'start_at' || k === 'end_at' || k === 'hold_until') return minute(a) === minute(b)
  if (k === 'extras') return lines(a) === lines(b)
  if (k === 'drivers') return people(a) === people(b)
  if (typeof a === 'number' || typeof b === 'number') return sameMoney(a, b)
  return String(a ?? '').trim() === String(b ?? '').trim()
}
/** เฉพาะช่องที่ต่างจากใบเดิมและแก้ได้ในสถานะนั้น */
export function changesOf(values: Values, r: Rental): Values {
  return Object.fromEntries(editableKeys(r.status).filter(k => k in values && !sameValue(k, values[k], r[k])).map(k => [k, values[k]]))
}

const KEY_LABEL: Readonly<Record<BookingKey, string>> = {
  car_id: 'รถ', customer_id: 'ลูกค้า', start_at: 'รับรถ', end_at: 'คืนรถ', days: 'จำนวนวัน', day_price: 'ราคาต่อวัน', discount: 'ส่วนลด', extras: 'บริการเสริม', deposit: 'เงินประกัน',
  km_per_day: 'ระยะทางต่อวัน', over_km_fee: 'ค่ากิโลเมตรเกิน', late_fee_hour: 'ค่าคืนช้าต่อชั่วโมง', deductible: 'ค่าเสียหายส่วนแรก', pickup_place: 'ที่รับรถ', return_place: 'ที่คืนรถ', dest: 'ปลายทาง',
  drivers: 'ผู้ขับ', source: 'รู้จักร้านจาก', note: 'หมายเหตุ', hold_until: 'ล็อกคิวถึง', send_by: 'คนส่งรถ', take_by: 'คนรับรถคืน',
}
/** รายการที่จะเปลี่ยน 'ราคาต่อวัน: ฿2,500 → ฿2,300' (พนักงานเห็นค่าที่ระบบปรับให้ก่อนกดบันทึก) */
export function changeTexts(patch: Values, r: Rental, cars: readonly Car[]): string[] {
  return (Object.keys(patch) as BookingKey[]).map(k => {
    const show = (v: unknown): string =>
      k === 'start_at' || k === 'end_at' || k === 'hold_until' ? carWhen(v as string | null, true)
      : k === 'days' ? `${num(v)} วัน`
      : k === 'km_per_day' ? (v ? `${num(v).toLocaleString('en-US')} กม.` : 'ไม่จำกัด')
      : k === 'extras' ? baht(sumLines(v as MoneyLine[]))
      : k === 'car_id' ? carTitle(cars.find(c => c.id === v))
      : typeof v === 'number' ? baht(v) : ''
    const a = show(r[k as keyof Rental]), z = show(patch[k])
    return a && z ? `${KEY_LABEL[k]}: ${a} → ${z}` : `แก้${KEY_LABEL[k]}`
  })
}

/** คิวที่ติดกับช่วงนี้ก่อน/หลัง (ใช้เตือนเวลาเตรียมรถ) */
export interface Neighbour { at: number; name: string }
export function neighbours(carId: string, from: number, to: number, rows: readonly RentalRow[], blocks: readonly CarBlock[], now: number, skipId?: string): { before: Neighbour | null; after: Neighbour | null } {
  let before: Neighbour | null = null, after: Neighbour | null = null
  const see = (a: number, z: number, name: string) => {
    if (z <= from && z > (before?.at ?? -Infinity)) before = { at: z, name }
    if (a >= to && a < (after?.at ?? Infinity)) after = { at: a, name }
  }
  for (const r of rows) {
    const x = r.car_id === carId && r.id !== skipId ? occupiedRange(r, now) : null
    if (x) see(x[0], x[1], `${r.code} ${r.name}`)
  }
  for (const b of blocks) if (b.car_id === carId) see(Date.parse(b.start_at), Date.parse(b.end_at), b.reason ? `งดให้เช่า ${b.reason}` : 'งดให้เช่า')
  return { before, after }
}

/** เอกสารรถที่หมดอายุก่อนวันคืน */
export function docsEnding(car: Car, endDay: string): string[] {
  return ([['ภาษีรถ', car.tax_due], ['พ.ร.บ.', car.prb_due], ['ประกันภัย', car.ins_due]] as const).filter(x => x[1] && x[1] < endDay).map(x => `${x[0]} ${formatThaiDate(x[1])}`)
}

/** ข้อความราคาไว้วางตอบลูกค้าในแชต (ส่งได้ก่อนรู้ชื่อลูกค้า) */
export function quoteText(d: BookingDraft, w: Worked, s: CarSettings): string {
  const deposit = num(w.values.deposit), book = Math.min(s.booking_money, w.total)
  return [
    `เช่ารถ ${carName(w.car)}`,
    `รับ ${carWhen(w.start)}`, ...placeLines(d.pickup),
    `คืน ${carWhen(w.end)}`, ...placeLines(w.back, w.back === d.pickup),
    `ค่าเช่า ${w.days} วัน วันละ ${baht(w.price)} = ${baht(w.rent)}`,
    ...w.extras.map(l => `${l.name} ${baht(l.amount)}`),
    w.discount > 0 ? `ส่วนลด ${baht(w.discount)}` : '',
    `รวม ${baht(w.total)}${vatOn(s, d.startDay) ? ' (รวม VAT แล้ว)' : ''}`,
    deposit > 0 ? `เงินประกัน ${baht(deposit)} (ได้คืนตอนคืนรถ)` : '',
    w.values.km_per_day ? `วิ่งได้วันละ ${num(w.values.km_per_day).toLocaleString('en-US')} กม. เกินคิด กม. ละ ${baht(num(w.values.over_km_fee))}` : 'ไม่จำกัดระยะทาง',
    book > 0 ? `มัดจำจองคิว ${baht(book)}` : '',
    ...s.banks.filter(b => b.no.trim()).map(b => `โอน ${b.bank} ${b.no} ${b.name}`.trim()),
  ].filter(Boolean).join('\n')
}
