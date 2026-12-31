// ===== หน้ารถ: สถานะตอนนี้ เอกสาร กำไรต่อคัน และการแปลงแบบฟอร์มรถ (ฟังก์ชันล้วน ไม่แตะฐานข้อมูล) =====
import { baht, daysBetweenKeys, formatThaiDate, isDayKey } from '@/lib/format'
import { num, parseMoneyInput, round2 } from '@/lib/money'
import { yearBad } from '@/components/cars/customers/customerModel'
import {
  CAR_EXPENSE_LABEL, CAR_FUEL_LABEL, CAR_GEAR_LABEL, CAR_STATUS_LABEL, carAlerts, carWhen, occupiedRange, rateLabel, rentalFlag,
  type Car, type CarBlock, type CarExpense, type CarExpenseCat, type CarFuel, type CarGear, type CarLog, type CarRate, type CarSettings, type CarStatus, type RentalRow,
} from '@/lib/cars'

/** ดูคิวล่วงหน้ากี่วัน (car_calendar รับไม่เกิน 100 วัน) */
export const AHEAD_DAYS = 90
export const MAX_PHOTOS = 12
export interface CarCalendar { rows: RentalRow[]; blocks: CarBlock[] }

// ---------- สถานะตอนนี้ ----------
export type NowKey = 'free' | 'out' | 'booked' | 'stop' | 'off'
export const NOW_TONE: Readonly<Record<NowKey, string>> = { free: 'badge-in', out: 'chip-strong', booked: 'chip-outline', stop: 'badge-return', off: 'badge-adjust' }
export interface CarNow { key: NowKey; label: string; detail: string; late: boolean; next: string }

export function carNow(car: Pick<Car, 'id' | 'status'>, cal: CarCalendar, now: number): CarNow {
  const live = cal.rows.filter(r => r.car_id === car.id && r.status !== 'done' && occupiedRange(r, now))
  const blocks = cal.blocks.filter(b => b.car_id === car.id && Date.parse(b.end_at) > now)
  const first = <T extends { start_at: string }>(list: T[]) => list.filter(x => Date.parse(x.start_at) > now).sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))[0]
  const nextRent = first(live.filter(r => r.status !== 'out')), nextStop = first(blocks)
  const next = [nextRent && `จองถัดไป ${carWhen(nextRent.start_at, true)}`, nextStop && `งดให้เช่า ${carWhen(nextStop.start_at, true)}`].filter(Boolean).join(' · ')
  const is = (key: NowKey, label: string, detail: string, late = false): CarNow => ({ key, label, detail, late, next })

  const out = live.find(r => r.status === 'out')
  if (out) {
    const late = rentalFlag(out, now) === 'overdue'
    return is('out', late ? 'เลยกำหนดคืน' : 'ถูกเช่าอยู่', `${late ? 'ต้องคืนตั้งแต่' : 'ถึง'} ${carWhen(out.end_at, true)}`, late)
  }
  if (car.status === 'off') return is('off', CAR_STATUS_LABEL.off, '')
  if (car.status === 'repair') return is('stop', CAR_STATUS_LABEL.repair, '')
  const stop = blocks.find(b => Date.parse(b.start_at) <= now)
  if (stop) return is('stop', 'งดให้เช่า', `${stop.reason ? `${stop.reason} ` : ''}ถึง ${carWhen(stop.end_at, true)}`)
  const wait = live.find(r => Date.parse(r.start_at) <= now && Date.parse(r.end_at) > now)
  if (wait) return is('booked', 'รอลูกค้ารับรถ', `นัด ${carWhen(wait.start_at, true)}`)
  return is('free', 'ว่าง', next ? '' : `ยังไม่มีคิวใน ${AHEAD_DAYS} วันข้างหน้า`)
}

/** '฿2,000 – ฿2,500 ต่อวัน' */
export function rateRange(rates: readonly CarRate[]): string {
  if (rates.length === 0) return 'ยังไม่ได้ตั้งราคา'
  const p = rates.map(r => num(r.price)), lo = Math.min(...p), hi = Math.max(...p)
  return `${lo === hi ? baht(lo) : `${baht(lo)} – ${baht(hi)}`} ต่อวัน`
}

/** ข้อความจุดเด่นเก็บเป็นบรรทัดเดียวคั่นด้วยจุลภาค → รายการ */
export function splitFeatures(text: string): string[] {
  return Array.from(new Set(text.split(/[,\n]+/).map(x => x.trim()).filter(Boolean)))
}

// ---------- เอกสารรถ ----------
export type PaperKind = 'tax' | 'prb' | 'ins' | 'service'
export const PAPER_LABEL: Readonly<Record<PaperKind, string>> = { tax: 'ภาษีรถ', prb: 'พ.ร.บ.', ins: 'ประกันภัย', service: 'เช็กระยะ' }
/** ประเภทค่าใช้จ่ายของการต่ออายุแต่ละอย่าง */
export const PAPER_COST: Readonly<Record<PaperKind, CarExpenseCat>> = { tax: 'tax', prb: 'tax', ins: 'insurance', service: 'repair' }
export const PAPER_DUE = { tax: 'tax_due', prb: 'prb_due', ins: 'ins_due', service: 'service_day' } as const
export interface PaperRow { kind: PaperKind; tone: 'none' | 'ok' | 'warn' | 'late'; when: string; left: string }

export function daysLeftText(days: number, service = false): string {
  if (days < 0) return `${service ? 'เลยกำหนด' : 'หมดอายุแล้ว'} ${(-days).toLocaleString('en-US')} วัน`
  return days === 0 ? (service ? 'ถึงกำหนดวันนี้' : 'หมดอายุวันนี้') : `เหลือ ${days.toLocaleString('en-US')} วัน`
}
/** กำหนดของเอกสาร 4 อย่าง — เตือน/เลยกำหนดตามเกณฑ์เดียวกับตัวเลขบนเมนู (carAlerts) */
export function carPapers(car: Car, today: string): PaperRow[] {
  const alerts = carAlerts([{ ...car, status: 'ready' }], today)
  return (Object.keys(PAPER_LABEL) as PaperKind[]).map(kind => {
    const day = car[PAPER_DUE[kind]], odo = kind === 'service' ? car.service_odo : null
    const hit = alerts.find(a => a.kind === kind)
    const km = odo === null ? '' : odo > car.odo ? `อีก ${(odo - car.odo).toLocaleString('en-US')} กม.` : `เลยมา ${(car.odo - odo).toLocaleString('en-US')} กม.`
    return {
      kind,
      tone: hit ? (hit.late ? 'late' : 'warn') : day || odo !== null ? 'ok' : 'none',
      when: [day && formatThaiDate(day), odo !== null && `${odo.toLocaleString('en-US')} กม.`].filter(Boolean).join(' หรือ ') || 'ยังไม่ได้ใส่',
      left: [day && daysLeftText(daysBetweenKeys(today, day), kind === 'service'), km].filter(Boolean).join(' · '),
    }
  })
}
/** กำหนดปีถัดไป (29 ก.พ. → 28 ก.พ.) */
export function nextYear(day: string): string {
  return isDayKey(day) ? `${Number(day.slice(0, 4)) + 1}${day.slice(4).replace('-02-29', '-02-28')}` : ''
}

// ---------- กำไรต่อคัน (ผู้จัดการ) ----------
export interface CarProfit { income: number; expense: number; profit: number; paidBack: number; payPct: number | null; breakEvenDays: number | null; trips: number; days: number }
export function carProfit(car: Pick<Car, 'buy_price' | 'month_cost' | 'rates'>, rows: readonly RentalRow[], expenses: readonly CarExpense[]): CarProfit {
  const live = expenses.filter(e => !e.void_at)
  const income = round2(rows.reduce((n, r) => n + num(r.paid), 0))
  const expense = round2(live.reduce((n, e) => n + num(e.amount), 0))
  // ค่างวดคือการทยอยจ่ายราคาซื้อ → ไม่หักซ้ำตอนดูว่าคืนทุนไปเท่าไร
  const paidBack = round2(income - live.reduce((n, e) => n + (e.cat === 'installment' ? 0 : num(e.amount)), 0))
  const buy = num(car.buy_price), month = num(car.month_cost), low = Math.min(...car.rates.map(r => num(r.price)).filter(p => p > 0))
  const used = rows.filter(r => r.status === 'out' || r.status === 'done')
  return {
    income, expense, profit: round2(income - expense), paidBack,
    payPct: buy > 0 ? Math.max(0, (paidBack / buy) * 100) : null,
    breakEvenDays: month > 0 && Number.isFinite(low) ? Math.ceil(month / low) : null,
    trips: used.length, days: used.reduce((n, r) => n + r.days, 0),
  }
}

// ---------- แบบฟอร์มรถ ----------
export interface RateDraft { key: string; min: string; price: string }
let seq = 0
export const newRate = (min = '', price = ''): RateDraft => ({ key: `r${++seq}`, min, price })
export const RATE_TEMPLATE = [1, 4, 8, 15] // 1–3, 4–7, 8–14, 15 วันขึ้นไป
const whole = (s: string, lo: number, hi: number): number | null => {
  const n = parseMoneyInput(s)
  return n !== null && Number.isInteger(n) && n >= lo && n <= hi ? n : null
}
/** ตรวจตารางราคาแบบเดียวกับฐานข้อมูล ; errors ตรงกับลำดับแถว ('' = ผ่าน) */
export function parseRates(rows: readonly RateDraft[]): { rates: CarRate[]; labels: string[]; errors: string[]; ok: boolean } {
  const mins = rows.map(r => whole(r.min, 1, 3650)), prices = rows.map(r => parseMoneyInput(r.price))
  const errors = rows.map((_, i) => {
    const min = mins[i], price = prices[i]
    if (min === null) return 'ใส่จำนวนวันเป็นเลขเต็ม'
    if (i === 0 && min !== 1) return 'แถวแรกต้องเริ่มที่ 1 วัน'
    if (i > 0 && min <= (mins[i - 1] ?? 0)) return 'จำนวนวันต้องมากกว่าแถวก่อน'
    return price === null || price < 1 || price > 999999 ? 'ใส่ราคาต่อวัน 1 ถึง 999,999 บาท' : ''
  })
  const rates = rows.map((_, i) => ({ min: mins[i] ?? 0, price: prices[i] ?? 0 }))
  return { rates, errors, labels: rows.map((_, i) => (mins[i] === null || (i + 1 < rows.length && mins[i + 1] === null) ? '' : rateLabel(rates, i))), ok: errors.every(e => !e) }
}

/** ช่องเงินที่เว้นว่าง = ใช้ค่าของร้าน (เก็บเป็นตัวเลขจริงลงรถ หน้าอื่นอ่านได้ตรงๆ) */
export const SHOP_DEFAULTS = ['deposit', 'over_km_fee', 'late_fee_hour', 'deductible'] as const
const TEXTS = ['brand', 'model', 'color', 'plate', 'province', 'engine_size', 'vin', 'engine_no', 'ins_company', 'ins_policy', 'ins_class', 'note', 'owner_name'] as const
const DAYS = ['tax_due', 'prb_due', 'ins_due', 'service_day', 'buy_day'] as const
const COSTS = ['buy_price', 'month_cost'] as const
const INTS = { year: [1950, 2100], seats: [1, 60], odo: [0, 3000000], service_odo: [0, 3000000], km_per_day: [1, 5000] } as const
type TextKey = (typeof SHOP_DEFAULTS)[number] | (typeof TEXTS)[number] | (typeof DAYS)[number] | (typeof COSTS)[number] | keyof typeof INTS
export type CarDraft = Record<TextKey, string> & { fuel: CarFuel; gear: CarGear; status: CarStatus; unlimited: boolean; features: string[]; photos: string[]; rates: RateDraft[] }
export type DraftKey = keyof CarDraft

export function toDraft(car: Car | null, s: CarSettings): CarDraft {
  const o = {} as CarDraft
  const txt = (v: unknown) => (v === null || v === undefined ? '' : String(v))
  for (const k of [...TEXTS, ...DAYS, ...COSTS, 'year', 'odo', 'service_odo', 'km_per_day'] as const) o[k] = txt(car?.[k])
  for (const k of SHOP_DEFAULTS) o[k] = !car || num(car[k]) === s[k] ? '' : txt(car[k])
  return {
    ...o,
    seats: txt(car?.seats ?? 5), fuel: car?.fuel ?? 'ev', gear: car?.gear ?? 'auto', status: car?.status ?? 'ready',
    km_per_day: car && car.km_per_day !== s.km_per_day ? txt(car.km_per_day) : '', unlimited: car ? car.km_per_day === null : s.km_per_day === null,
    features: splitFeatures(car?.features ?? ''), photos: car?.photos ?? [], rates: (car?.rates ?? []).map(r => newRate(String(r.min), String(r.price))),
  }
}

export type CarPatch = Partial<Record<keyof Car, unknown>>
/** แบบฟอร์ม → ค่าที่จะบันทึก + ช่องที่ผิด (เงื่อนไขเดียวกับตาราง car_cars) */
export function fromDraft(d: CarDraft, s: CarSettings): { patch: CarPatch; errors: Partial<Record<DraftKey, string>> } {
  const errors: Partial<Record<DraftKey, string>> = {}, patch: CarPatch = {}
  for (const k of TEXTS) patch[k] = d[k].trim()
  if (!d.brand.trim() && !d.model.trim()) errors.brand = 'ใส่ยี่ห้อหรือรุ่นรถก่อน'
  for (const k of DAYS) { patch[k] = d[k] || null; const bad = !d[k] ? '' : !isDayKey(d[k]) ? 'วันที่ไม่ถูกต้อง' : yearBad(d[k]); if (bad) errors[k] = bad }
  for (const k of ['year', 'seats', 'odo', 'service_odo', 'km_per_day'] as const) {
    const [lo, hi] = INTS[k]
    let n = d[k].trim() ? parseMoneyInput(d[k]) : null
    if (k === 'year' && n !== null && n >= 2400) n -= 543 // พิมพ์เป็น พ.ศ.
    if (d[k].trim() && (n === null || !Number.isInteger(n) || n < lo || n > hi)) errors[k] = `ใส่เลขเต็ม ${lo.toLocaleString('en-US')} ถึง ${hi.toLocaleString('en-US')}`
    patch[k] = n
  }
  if (patch.seats === null) errors.seats = 'ใส่จำนวนที่นั่ง'
  patch.odo ??= 0
  if (d.unlimited) { patch.km_per_day = null; delete errors.km_per_day }
  else if (!d.km_per_day.trim()) { patch.km_per_day = s.km_per_day; if (s.km_per_day === null) errors.km_per_day = 'ใส่ระยะทางต่อวัน หรือเปิด "ไม่จำกัดระยะทาง"' }
  for (const k of [...SHOP_DEFAULTS, ...COSTS]) {
    const n = parseMoneyInput(d[k])
    if (d[k].trim() && (n === null || n < 0 || n > 99999999)) errors[k] = 'ใส่จำนวนเงินเป็นตัวเลข'
    patch[k] = n ?? (k === 'buy_price' || k === 'month_cost' ? null : s[k])
  }
  const r = parseRates(d.rates)
  if (!r.ok) errors.rates = 'ตารางราคายังไม่ถูกต้อง'
  Object.assign(patch, { fuel: d.fuel, gear: d.gear, status: d.status, features: d.features.join(', '), photos: d.photos, rates: r.rates })
  return { patch, errors }
}
/** ส่งเฉพาะช่องที่เปลี่ยน (คนอื่นแก้ช่องอื่นอยู่จะไม่ถูกทับ) ; รถใหม่ = ทั้งหมด */
export function changedOnly(patch: CarPatch, car: Car | null): CarPatch {
  if (!car) return patch
  return Object.fromEntries(Object.entries(patch).filter(([k, v]) => JSON.stringify(v ?? null) !== JSON.stringify(car[k as keyof Car] ?? null)))
}

// ---------- ประวัติแก้ไข ----------
const FIELD: Readonly<Record<string, string>> = {
  brand: 'ยี่ห้อ', model: 'รุ่น', year: 'ปี', color: 'สี', plate: 'ทะเบียน', province: 'จังหวัด', seats: 'ที่นั่ง', fuel: 'พลังงาน', gear: 'เกียร์', engine_size: 'ขนาดเครื่องยนต์/มอเตอร์',
  vin: 'เลขตัวถัง', engine_no: 'เลขเครื่องยนต์/มอเตอร์', features: 'จุดเด่น', rates: 'ตารางราคา', deposit: 'เงินประกัน', km_per_day: 'กม. ต่อวัน', over_km_fee: 'ค่า กม. เกิน',
  late_fee_hour: 'คืนช้าต่อชั่วโมง', deductible: 'ค่าเสียหายส่วนแรก', photos: 'รูปรถ', status: 'สถานะ', odo: 'เลขไมล์', tax_due: 'ภาษีรถถึง', prb_due: 'พ.ร.บ. ถึง', ins_due: 'ประกันภัยถึง',
  ins_company: 'บริษัทประกัน', ins_policy: 'เลขกรมธรรม์', ins_class: 'ชั้นประกัน', service_day: 'เช็กระยะวันที่', service_odo: 'เช็กระยะที่ กม.', note: 'หมายเหตุ', owner_name: 'เจ้าของ',
  buy_day: 'วันที่ซื้อ', buy_price: 'ราคาซื้อ', month_cost: 'ต้นทุนต่อเดือน', cat: 'หมวด', amount: 'จำนวนเงิน', day: 'วันที่', vendor: 'จ่ายให้',
}
const MONEY = new Set<string>([...SHOP_DEFAULTS, ...COSTS, 'amount'])
const KM = new Set(['odo', 'service_odo', 'km_per_day'])
function shown(k: string, v: unknown): string {
  if (k === 'km_per_day' && v === null) return 'ไม่จำกัด'
  if (v === null || v === undefined || v === '') return 'ว่าง'
  if (k === 'rates') return (v as CarRate[]).map((r, i, all) => `${rateLabel(all, i)} ${baht(r.price)}`).join(', ') || 'ว่าง'
  if (k === 'photos') return `${(v as unknown[]).length} รูป`
  if (k === 'fuel') return CAR_FUEL_LABEL[v as CarFuel] ?? String(v)
  if (k === 'gear') return CAR_GEAR_LABEL[v as CarGear] ?? String(v)
  if (k === 'status') return CAR_STATUS_LABEL[v as CarStatus] ?? String(v)
  if (k === 'cat') return CAR_EXPENSE_LABEL[v as CarExpenseCat] ?? String(v)
  if (MONEY.has(k)) return baht(num(v))
  if (KM.has(k)) return num(v).toLocaleString('en-US')
  return isDayKey(v) ? formatThaiDate(v) : String(v)
}
/** รายการประวัติ → หัวข้อ + บรรทัด 'ช่อง: เดิม → ใหม่' */
export function logView(l: CarLog): { title: string; lines: string[] } {
  const d = (l.data && typeof l.data === 'object' && !Array.isArray(l.data) ? l.data : {}) as Record<string, unknown>
  if (l.what === 'block') return { title: 'กันช่วงงดให้เช่า', lines: [`${carWhen(String(d.from ?? ''))} ถึง ${carWhen(String(d.to ?? ''))}${d.reason ? ` · ${String(d.reason)}` : ''}`] }
  if (l.what === 'เพิ่มรถ') return { title: l.what, lines: [] }
  const lines = Object.entries(d).filter(([k, v]) => FIELD[k] && Array.isArray(v)).map(([k, v]) => {
    const [a, b] = v as unknown[]
    return (a === null || a === '') && k !== 'km_per_day' ? `${FIELD[k]}: ${shown(k, b)}` : `${FIELD[k]}: ${shown(k, a)} → ${shown(k, b)}`
  })
  return { title: l.what === 'expense' ? 'บันทึกค่าใช้จ่าย' : l.what, lines }
}
