// ===== ส่ง-รับรถ: ขั้นตอน ร่างที่เก็บในเครื่อง สิ่งที่ยังขาด และเงินตอนรับคืน (ฟังก์ชันล้วน มีชุดทดสอบ cars-handover) =====
import {
  CAR_FUEL_LABEL, CAR_PAY_METHOD_LABEL, HANDOVER_STEP_LABEL, agreedRule, carTitle, carWhen, energyRule, fromBkkParts, handoverMissing, rentDays, rentalTotal, returnCharges, scratchRule, settleDeposit, toBkkParts, usedDays,
  type Car, type CarPayInput, type CarPayMethod, type CarSettings, type CarVideo, type HandoverCheck, type HandoverInfo, type HandoverPhoto, type HandoverStep,
  type MoneyLine, type Rental, type RentalRow, type RentalStatus, type SuggestedCharge,
} from '@/lib/cars'
import { checklistFor, photoSpotsOf } from '@/lib/carsContract'
import type { LiveDoc, LiveStep, LiveView } from '@/lib/carsLive'
import { placeHref, placeName } from '@/lib/carsPlace'
import { baht, formatThaiDate } from '@/lib/format'
import { parseMoneyInput, round2 } from '@/lib/money'
import { newUuid } from '@/lib/products'

/** out = ส่งรถให้ลูกค้า · done = รับรถคืน (ชื่อเดียวกับสถานะปลายทางของ car_move) */
export type Mode = 'out' | 'done'
export type StepKey = 'id' | 'video' | 'photos' | 'meter' | 'checks' | 'damage' | 'money' | 'contract' | 'where' | 'sign' | 'finish'
export const STEPS: Readonly<Record<Mode, readonly StepKey[]>> = {
  out: ['id', 'video', 'photos', 'meter', 'checks', 'money', 'contract', 'where', 'sign', 'finish'],
  done: ['meter', 'video', 'photos', 'checks', 'damage', 'money', 'sign', 'finish'],
}
const TITLE: Readonly<Record<StepKey, string>> = {
  id: 'ตรวจบัตรตัวจริง', video: 'ถ่ายวิดีโอรอบคัน', photos: 'ถ่ายรูปรถ', meter: 'เลขไมล์', checks: 'ตรวจรถและอุปกรณ์', damage: 'ความเสียหาย',
  money: 'รับเงิน', contract: 'เซ็นสัญญา', where: 'ให้ลูกค้าแชร์ตำแหน่ง', sign: 'อธิบายและเซ็นรับรถ', finish: 'ตรวจทานและยืนยัน',
}
export function stepTitle(mode: Mode, step: StepKey, fuel: Car['fuel']): string {
  if (step === 'meter') return `${mode === 'done' ? 'เวลาคืน ' : ''}เลขไมล์ และ${energyWord(fuel)}`
  if (mode === 'done' && step === 'money') return 'คิดเงิน'
  if (mode === 'done' && step === 'sign') return 'ลูกค้าเซ็นรับทราบ'
  return TITLE[step]
}
export const energyWord = (fuel: Car['fuel']): string => (fuel === 'ev' ? 'แบตเตอรี่' : fuel === 'gas' ? 'แก๊ส' : 'น้ำมัน')
export const modeOf = (s: RentalStatus): Mode | null => (s === 'hold' || s === 'booked' ? 'out' : s === 'out' ? 'done' : null)

// ---------- ร่างในเครื่อง ----------
/** ร่องรอยเดิม (ตอนส่ง) / ความเสียหายใหม่ (ตอนรับ) */
export interface Mark { key: string; note: string; photos: string[]; amount: string; scratch?: boolean; from?: string } // scratch = รอยใหม่ คิดตามอัตราที่ตกลงกันไว้ ; from = ชื่อข้อในขั้นตรวจรถที่เพิ่มมา
export interface Cash { method: CarPayMethod; slip: string[]; later: boolean }
export interface TextLine { key: string; name: string; amount: string }
export interface Draft {
  v: 1
  stamp: string
  savedAt: number
  step: StepKey
  /** รหัสรายการเงินสร้างครั้งเดียว: กดยืนยันซ้ำหลังเน็ตหลุดไม่เกิดรายการซ้ำ */
  payIds: Readonly<Record<'use' | 'rent' | 'out' | 'refund', string>>
  day: string // ว่าง = เวลาที่กดยืนยัน (เฉพาะตอนส่งรถ)
  time: string
  timed?: boolean // พนักงานตั้งเวลาคืนเอง
  odo: string
  odoOk: string // เลขไมล์ผิดปกติที่พนักงานยืนยันแล้ว
  energy: string
  idTicks: string[]
  videos: CarVideo[] // คลิปที่ส่งถึงร้านแล้ว (ที่กำลังส่งอยู่ใน useVideoQueue)
  photos: HandoverPhoto[]
  marks: Mark[]
  noDamage: boolean
  checks: HandoverCheck[]
  moneyOk: string // ยอดที่พนักงานยืนยันแล้ว: ตอนส่ง = ให้รถไปก่อนทั้งที่ค้าง · ตอนรับ = เก็บ/คืนเงินตามนี้แล้ว (ยอดเปลี่ยน = ยืนยันใหม่)
  told: string[]
  noFee: boolean // ลูกค้าไม่ตกลงอัตราค่ารอยใหม่ (สัญญาที่เซ็นไว้ก็ไม่มีข้อนี้) : ส่งรถได้ แต่ตอนคืนคิดตามค่าซ่อมจริง
  sign: string
  signFor: string // ข้อมูลที่ลูกค้าเห็นตอนเซ็น : เปลี่ยนแล้วต้องเซ็นใหม่
  signNo: number // กดเซ็นใหม่ = นับเพิ่ม : ลายเซ็นเดิมจากลิงก์ใช้ไม่ได้แล้ว
  signBy: { name: string; at: string; k: string } | null // ลูกค้าเซ็นในลิงก์ ; k = docKey ตอนเซ็น
  share: string // '' = ยังไม่ได้ทำ · 'on' = ตำแหน่งมาถึงร้านแล้ว · อื่นๆ = เหตุผลที่ไม่แชร์
  lines: TextLine[]
  base: MoneyLine[] // ค่าใช้จ่ายในใบเช่าที่ยกมาแล้ว : ร้านเพิ่ม/แก้ระหว่างทำ → syncLines ตามให้ทัน
  auto: Partial<Record<SuggestedCharge['key'], { amount: string; base: number }>> // ที่พนักงานแก้ (ว่าง = ไม่คิด)
  days: 'less' | 'full' | ''
  split: 'use' | 'pay'
  back: Cash
  more: Cash
}
export const stampOf = (r: Pick<RentalRow, 'car_id' | 'out_at'>, mode: Mode): string => `${r.car_id}|${mode === 'done' ? r.out_at ?? '' : ''}`
// ค่าปรับที่ระบบคิดให้ใหม่ทุกครั้ง (ใบที่ผู้จัดการย้อนรับคืนมีรายการเก่าติดอยู่ → ไม่ยกมา กันคิดซ้ำ)
const AUTO_NAME = /^(คืนรถช้า|ระยะทางเกิน|แบต\/น้ำมันขาด) /
const ownLines = (r: Pick<Rental, 'charges'>): MoneyLine[] => r.charges.filter(l => !AUTO_NAME.test(l.name))

export function newDraft(mode: Mode, r: Rental, now: string | number): Draft {
  const at = mode === 'done' ? toBkkParts(now) : { day: '', time: '' }
  const cash = (): Cash => ({ method: 'transfer', slip: [], later: false })
  return {
    v: 1, stamp: stampOf(r, mode), savedAt: 0, step: STEPS[mode][0], payIds: { use: newUuid(), rent: newUuid(), out: newUuid(), refund: newUuid() },
    day: at.day, time: at.time, odo: '', odoOk: '', energy: '', idTicks: [], videos: [], photos: [], marks: [], noDamage: false, checks: [], moneyOk: '', told: [], noFee: false, sign: '', signFor: '', signNo: 0, signBy: null, share: '',
    lines: ownLines(r).map((l, i) => ({ key: `r${i}`, name: l.name, amount: String(l.amount) })), base: ownLines(r),
    auto: {}, days: '', split: 'use', back: cash(), more: cash(),
  }
}

/** ร้านแก้ค่าใช้จ่ายในใบเช่าระหว่างที่พนักงานรับรถอยู่: เพิ่ม/เอาออกตาม โดยไม่แตะบรรทัดที่พนักงานใส่เอง */
export function syncLines(d: Draft, r: Pick<Rental, 'charges'>): Draft {
  const now = ownLines(r), gone = [...d.base], lines = [...d.lines]
  const added = now.filter(n => { const i = gone.findIndex(b => b.name === n.name && b.amount === n.amount); if (i >= 0) gone.splice(i, 1); return i < 0 })
  if (added.length === 0 && gone.length === 0) return d
  for (const g of gone) { const i = lines.findIndex(l => l.name === g.name && l.amount === String(g.amount)); if (i >= 0) lines.splice(i, 1) }
  return { ...d, base: now, lines: [...lines, ...added.map(l => ({ key: newUuid(), name: l.name, amount: String(l.amount) }))] }
}

/** บรรทัดที่ร้านใส่ไว้ในใบเช่า (คนส่งรถดูได้อย่างเดียว) */
export function shopLines(d: Pick<Draft, 'base' | 'lines'>): TextLine[] {
  const left = [...d.base]
  return d.lines.filter(l => { const i = left.findIndex(b => b.name === l.name && String(b.amount) === l.amount); if (i >= 0) left.splice(i, 1); return i >= 0 })
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>
const PREFIX = 'car-handover:'
const keyOf = (id: string, mode: Mode) => `${PREFIX}${id}:${mode}`
/** โหมดส่วนตัวของบางเบราว์เซอร์อ่าน localStorage แล้ว throw */
export function deviceStore(): Store | null {
  try { return window.localStorage } catch { return null }
}
function read(store: Store, key: string): Draft | null {
  try {
    const d = JSON.parse(store.getItem(key) ?? 'null') as Draft | null
    return d && d.v === 1 ? d : null
  } catch { return null }
}
export function saveDraft(store: Store | null, id: string, mode: Mode, d: Draft): void {
  try { store?.setItem(keyOf(id, mode), JSON.stringify({ ...d, savedAt: Date.now() })) } catch { /* ที่เก็บเต็ม: ทำงานต่อได้ แค่ปิดแล้วไม่จำ */ }
}
export function dropDrafts(store: Store | null, id: string): void {
  for (const m of ['out', 'done'] as const) { try { store?.removeItem(keyOf(id, m)) } catch { /* ไม่มีอะไรต้องลบ */ } }
}
/** ร่างที่ค้างของใบนี้ ; ใบเช่าเปลี่ยนสถานะ/เปลี่ยนรถไปแล้ว = ทิ้งร่างเก่า */
export function loadDraft(store: Store | null, mode: Mode, r: Rental): Draft | null {
  if (!store) return null
  const d = read(store, keyOf(r.id, mode))
  if (!d || d.stamp !== stampOf(r, mode)) { dropDrafts(store, r.id); return null }
  const now = newDraft(mode, r, Date.now()), out = { ...now, ...d }
  // เปิดดูไว้เฉยๆ ยังไม่ได้กรอกอะไร = เวลาคืนใช้ตอนนี้ ไม่ใช่วันที่เปิดดู
  if (mode === 'done' && !d.timed && !d.odo && !d.energy) { out.day = now.day; out.time = now.time }
  // รหัสบรรทัดของ LinesEditor เริ่มนับใหม่ทุกครั้งที่เปิดหน้า → ตั้งใหม่กันซ้ำ
  return { ...out, step: STEPS[mode].includes(out.step) ? out.step : STEPS[mode][0], lines: out.lines.map((l, i) => ({ ...l, key: `r${i}` })) }
}
/** ใบที่ทำค้างไว้ในเครื่องนี้ (ลบร่างที่ใช้ไม่ได้แล้วไปด้วย) */
export function pendingDrafts(store: Store | null, rows: readonly RentalRow[], now: number): Set<string> {
  const out = new Set<string>()
  if (!store) return out
  try {
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i)).filter((k): k is string => !!k && k.startsWith(PREFIX))
    for (const k of keys) {
      const [, id, mode] = k.split(':')
      const d = read(store, k), row = rows.find(r => r.id === id)
      const live = d && (row ? modeOf(row.status) === mode && stampOf(row, mode as Mode) === d.stamp : now - d.savedAt < 30 * 86_400_000)
      if (!live) store.removeItem(k)
      else if (row) out.add(id)
    }
  } catch { /* อ่านไม่ได้ = ไม่มีงานค้าง */ }
  return out
}

// ---------- เลขไมล์ พลังงาน เวลา ----------
const whole = (s: string): number | null => { const n = parseMoneyInput(s); return n !== null && Number.isInteger(n) && n >= 0 ? n : null }
export const km = (n: number): string => n.toLocaleString('en-US')

/** เวลาคืน/เวลาส่ง ; ว่าง = null (ใช้เวลาตอนกดยืนยัน) */
export function handAt(d: Pick<Draft, 'day' | 'time'>, r: Pick<Rental, 'out_at' | 'status'>): string | null {
  const iso = fromBkkParts(d.day, d.time)
  // ช่องเวลาไม่มีวินาที: รับคืนในนาทีเดียวกับที่ส่ง ไม่ให้กลายเป็นก่อนส่ง
  if (iso && r.status === 'out' && r.out_at && iso.slice(0, 16) === new Date(r.out_at).toISOString().slice(0, 16)) return r.out_at
  return iso
}
export interface Meter { odo: number | null; energy: number | null; from: number | null; used: number | null; error: string; warn: string }
export function meterOf(mode: Mode, d: Draft, r: Rental, car: Pick<Car, 'odo'>): Meter {
  const odo = whole(d.odo), pct = whole(d.energy)
  const energy = pct !== null && pct <= 100 ? pct : null
  const from = mode === 'done' ? r.out_info?.odo ?? null : null
  const used = odo !== null && from !== null ? odo - from : null
  let error = '', warn = ''
  if (d.odo.trim() && odo === null) error = 'ใส่เลขไมล์เป็นตัวเลขเต็ม ไม่มีจุด'
  else if (used !== null && used < 0) error = `น้อยกว่าตอนส่งรถ (${km(from ?? 0)} กม.) ดูเลขบนหน้าปัดอีกครั้ง ถ้าตอนส่งจดผิด ให้ผู้จัดการเว้นช่องนี้ว่างแล้วกดข้ามในขั้นตรวจทาน`
  else if (d.energy.trim() && energy === null) error = 'ใส่ตัวเลข 0 ถึง 100'
  if (odo !== null && !error) {
    if (mode === 'out' && odo < car.odo) warn = `ต่ำกว่าเลขที่จดไว้ล่าสุด (${km(car.odo)} กม.)`
    else if (mode === 'out' && car.odo > 0 && odo > car.odo + 3000) warn = `มากกว่าเลขที่จดไว้ล่าสุด ${km(odo - car.odo)} กม.`
    else if (used !== null && used > 1200 * r.days) warn = `วิ่งไป ${km(used)} กม. ใน ${r.days} วัน มากผิดปกติ`
  }
  return { odo, energy, from, used, error, warn }
}

// ---------- รายการตรวจ ----------
export function checkItems(s: CarSettings, fuel: Car['fuel']): string[] {
  const list = checklistFor(s, fuel)
  return list.length > 0 ? list : ['สภาพรถโดยรวม']
}
/** มุมถ่ายรูป (มุมน้อยกว่าจำนวนรูปขั้นต่ำ = เติมช่องรูปเพิ่มเติมให้ครบ) + มุมที่ถ่ายไว้แล้วแต่ถูกเอาออกจากตั้งค่าทีหลัง */
export function spotsFor(s: CarSettings, photos: readonly HandoverPhoto[]): string[] {
  const base = Array.from(new Set(photoSpotsOf(s)))
  const more = Array.from({ length: Math.max(0, s.min_photos - base.length) }, (_, i) => `รูปเพิ่มเติม ${i + 1}`)
  return Array.from(new Set([...base, ...more, ...photos.map(p => p.spot).filter(Boolean)]))
}
export const ID_TICKS = ['face', 'license', 'drivers'] as const
export const TELL_KEYS = ['use', 'back', 'smoke', 'help'] as const
export const liveMarks = (mode: Mode, d: Draft): Mark[] => (mode === 'done' && d.noDamage ? [] : d.marks.filter(m => m.note.trim() || m.photos.length > 0 || m.amount.trim()))

/** ใบขับขี่หมดอายุ/ใกล้หมดก่อนวันคืน/ยังไม่ได้จด */
export function licenseAlert(r: Pick<Rental, 'customer' | 'end_at'>, today: string): { tone: 'err' | 'warn'; text: string } | null {
  const c = r.customer
  if (c.kind === 'company' && !c.license_no) return null
  if (!c.license_exp) return /ตลอดชีพ/.test(c.license_kind) ? null : { tone: 'warn', text: 'ยังไม่ได้จดวันหมดอายุใบขับขี่ ดูจากใบจริงแล้วเติมให้ครบ' }
  if (c.license_exp < today) return { tone: 'err', text: `ใบขับขี่หมดอายุแล้วเมื่อ ${formatThaiDate(c.license_exp)} ห้ามส่งรถจนกว่าจะเห็นใบที่ยังไม่หมดอายุ` }
  if (c.license_exp < toBkkParts(r.end_at).day) return { tone: 'warn', text: `ใบขับขี่จะหมดอายุ ${formatThaiDate(c.license_exp)} ก่อนวันคืนรถ บอกลูกค้าให้ต่ออายุก่อน` }
  return null
}

// ---------- เงินตอนรับคืน ----------
export interface AutoCharge extends SuggestedCharge { text: string; on: boolean }
export interface ReturnMoney {
  at: string | null
  early: number // จำนวนวันที่ใช้จริง (0 = ไม่ได้คืนก่อนกำหนด)
  days: number
  auto: AutoCharge[]
  damages: MoneyLine[]
  charges: MoneyLine[]
  total: number
  due: number
  held: number
  use: number; back: number; more: number; refund: number
  pay: CarPayInput[]
  error: string
}
export function returnMoney(d: Draft, r: Rental, car: Pick<Car, 'odo' | 'fuel'>, settings: CarSettings): ReturnMoney {
  const s = agreedRule(r, settings), at = handAt(d, r), m = meterOf('done', d, r, car)
  const used = at ? usedDays(r, at, s.grace_hours) : r.days
  // วันที่ไม่ได้ใช้นับจากช่วงที่ตกลงกัน (ร้านอาจคิดเงินมากหรือน้อยกว่าจำนวน 24 ชม.)
  const charge = at ? Math.max(used, r.days - Math.max(0, rentDays(r.start_at, r.end_at, s.grace_hours) - used)) : r.days
  const early = charge < r.days ? charge : 0
  const days = early > 0 && d.days === 'less' ? early : r.days
  let error = ''
  const auto = at ? returnCharges({ ...r, days }, { at, odo: m.odo, energy: m.energy }, s, car.fuel).map(c => {
    const own = d.auto[c.key]
    const text = own && own.base === c.amount ? own.amount : String(c.amount) // แก้เลขไมล์/เวลาแล้ว = กลับไปใช้ยอดที่คิดใหม่
    return { ...c, text, on: text.trim() !== '' }
  }) : []
  const line = (name: string, text: string): MoneyLine | null => {
    const amount = parseMoneyInput(text)
    if (!name.trim() || amount === null || amount < 0) { error = 'รายการเงินบางบรรทัดยังไม่ครบหรือไม่ใช่ตัวเลข'; return null }
    return { name: name.trim().slice(0, 120), amount }
  }
  const has = (l: MoneyLine | null): l is MoneyLine => l !== null
  const damages = liveMarks('done', d).filter(x => x.amount.trim()).map(x => line(`${x.scratch ? 'ค่าซ่อมรอยใหม่' : 'ค่าเสียหาย'}: ${x.note.trim() || 'ดูตามรูป'}`, x.amount)).filter(has)
  const charges = [
    ...auto.filter(c => c.on).map(c => line(c.name, c.text)).filter(has), ...damages,
    ...d.lines.filter(l => l.name.trim() || l.amount.trim()).map(l => line(l.name, l.amount)).filter(has),
  ].filter(l => l.amount > 0)
  const total = rentalTotal({ ...r, days, charges })
  if (total < 0) error = 'ส่วนลดมากกว่าค่าเช่าหลังลดวัน เลือกคิดเต็มจำนวนวัน หรือให้ผู้จัดการแก้ส่วนลดก่อน'
  const due = round2(total - r.paid), held = r.held
  const x = d.split === 'use' ? settleDeposit(due, held) : { ...settleDeposit(due, 0), back: held }
  const pay: CarPayInput[] = []
  const add = (id: string, kind: CarPayInput['kind'], amount: number, c?: Cash) => { if (amount > 0) pay.push({ id, kind, amount, method: c?.method ?? 'other', slip: c?.slip[0] ?? null }) }
  add(d.payIds.use, 'deposit_use', x.use)
  if (!d.more.later || d.split === 'pay') add(d.payIds.rent, 'rent', x.more, d.more)
  if (!d.back.later) { add(d.payIds.out, 'deposit_out', x.back, d.back); add(d.payIds.refund, 'refund', x.refund, d.back) }
  return { at, early, days, auto, damages, charges, total, due, held, ...x, pay, error }
}
export const cashKey = (m: ReturnMoney): string => JSON.stringify([m.total, m.use, m.more, m.back, m.refund, m.pay.map(p => [p.kind, p.method])])
/** ประกันก้อนที่รับเป็นเงินสด/โอน ต้องคืนในวันที่รับรถคืน (บัตรเครดิตคืนทีหลังได้) */
export const cashDeposit = (r: Pick<Rental, 'payments'>): boolean => r.payments.some(p => p.kind === 'deposit_in' && !p.void_at && p.method !== 'card')
export const depositShort = (r: Pick<RentalRow, 'deposit' | 'held'>): number => Math.max(0, round2(r.deposit - r.held))
export const oweKey = (r: Pick<RentalRow, 'due' | 'deposit' | 'held'>): string => `${Math.max(0, round2(r.due))}|${depositShort(r)}`

// ---------- ข้อมูลที่ส่งบันทึก + สิ่งที่ยังขาด ----------
/** driver = มีแค่สิทธิ์ส่ง-รับรถ : แก้ของที่ร้านใส่ไว้และย้อนเวลาเกิน 1 วันไม่ได้ (car_move ใน fix-43) */
export interface Ctx { mode: Mode; d: Draft; r: Rental; car: Car; s: CarSettings; now: number; driver?: boolean; agreedMin?: number; agreedFee?: number; clips?: number; canShare?: boolean } // agreedMin, agreedFee = เกณฑ์แบตและค่ารอยในสัญญาที่เซ็นแล้ว (useAgreedTerms) ; clips = วิดีโอของงานนี้ที่ยังอยู่ในคิวส่ง
/** ค่าซ่อมรอยใหม่ รอยละกี่บาทของใบนี้ (0 = ไม่มีข้อตกลง) : สัญญาที่เซ็นแล้ว → ตั้งค่าร้าน ; ตอนรับคืนยึดที่ลูกค้าเซ็นตอนรับรถเท่านั้น */
export function scratchOf({ mode, d, r, s, agreedFee }: Ctx): number {
  if (mode === 'done') return r.out_info?.scratch_fee ?? 0
  if (!(s.scratch_fee > 0)) return 0
  return agreedFee || (d.noFee ? 0 : s.scratch_fee)
}
export const tellKeys = (x: Ctx): string[] => [...TELL_KEYS, ...(scratchOf(x) > 0 ? ['scratch'] : [])]
/** สิ่งที่ลูกค้าเห็นตอนเซ็น ; เปลี่ยนหลังเซ็น = ลายเซ็นเดิมใช้ไม่ได้ */
export function signKey(x: Ctx): string {
  const { mode, d, r, car, s } = x, fee = scratchOf(x)
  const bad = d.checks.filter(c => !c.ok).map(c => `${c.name}:${c.note ?? ''}`)
  const marks = liveMarks(mode, d).map(m => `${m.note.trim()}:${m.amount.trim()}`)
  if (mode === 'out') return JSON.stringify([d.odo.trim(), d.energy.trim(), bad, marks, r.end_at, ...(fee > 0 ? [fee] : [])])
  const m = returnMoney(d, r, car, s)
  return JSON.stringify([m.at, d.odo.trim(), d.energy.trim(), bad, marks, m.charges.map(c => [c.name, c.amount]), m.days, m.total, m.use, m.back, m.more, m.refund])
}
/** ข้อตกลงแบต/น้ำมันที่บอกลูกค้าตอนส่งรถ */
export const tellEnergy = ({ d, car, s, agreedMin }: Ctx): string => energyRule(s, car.fuel, { energy: parseMoneyInput(d.energy), energy_min: agreedMin })
/** สิ่งที่จดได้ ยังไม่นับลายเซ็น */
function notedOf({ mode, d, r, car }: Ctx) {
  const m = meterOf(mode, d, r, car), marks = liveMarks(mode, d)
  return {
    ...(m.odo !== null ? { odo: m.odo } : {}), ...(m.energy !== null ? { energy: m.energy } : {}),
    checks: d.checks.map(c => ({ name: c.name, ok: c.ok, ...(c.note?.trim() ? { note: c.note.trim() } : {}) })),
    photos: [...d.photos, ...marks.flatMap(k => k.photos.map(path => ({ spot: '', path })))],
    damage: marks.map(k => k.note.trim() + (mode === 'done' && parseMoneyInput(k.amount) ? ` (${baht(parseMoneyInput(k.amount))})` : '')).filter(Boolean).join(' · '),
  }
}
export function infoOf(x: Ctx): HandoverInfo {
  const { mode, d, car, s } = x
  const signed = !!d.sign && (d.signBy ? d.signBy.k === docKey(x) : d.signFor === signKey(x)), fee = scratchOf(x)
  // ลูกค้าไม่ได้เซ็นใบนี้ = ใช้อัตราค่ารอยได้เฉพาะเมื่ออยู่ในสัญญาที่เซ็นแล้ว
  const agreed = mode === 'out' && fee > 0 && (signed || !!x.agreedFee) ? { scratch_fee: fee } : {}
  return {
    ...notedOf(x),
    ...(mode === 'out' ? { id_ok: ID_TICKS.every(k => d.idTicks.includes(k)), rule: { grace_hours: s.grace_hours, late_day_after: s.late_day_after, ...agreed }, ...agreed, ...(car.fuel === 'ev' ? { energy_min: x.agreedMin ?? s.energy_min } : {}) } : {}),
    ...(d.videos.length > 0 ? { videos: d.videos } : {}),
    ...(signed ? { sign: d.sign, ...(d.signBy ? { sign_by: { name: d.signBy.name, at: d.signBy.at } } : {}) } : {}),
    ...(mode === 'out' && d.share ? { share: d.share } : {}),
  }
}
/** hard = ข้อมูลผิด ข้ามไม่ได้แม้เป็นผู้จัดการ */
export interface Problem { step: StepKey; text: string; hard?: true }
const STEP_OF: Readonly<Record<HandoverStep, StepKey>> = { id: 'id', contract: 'contract', meter: 'meter', photos: 'photos', checks: 'checks', sign: 'sign' }

export function problems(x: Ctx): Problem[] {
  const { mode, d, r, car, s, now } = x
  const out: Problem[] = []
  const add = (step: StepKey, text: string, hard?: true) => { out.push(hard ? { step, text, hard } : { step, text }) }
  const m = meterOf(mode, d, r, car), info = infoOf(x), at = handAt(d, r), atMs = at ? Date.parse(at) : null
  const timeStep: StepKey = mode === 'done' ? 'meter' : 'finish'

  if (mode === 'out' && car.status !== 'ready') add('id', 'รถคันนี้ตั้งสถานะซ่อมหรือเลิกใช้ ยังส่งไม่ได้ ให้ร้านแก้ที่เมนูรถก่อน', true)
  if (mode === 'out' && !info.id_ok) add('id', `ติ๊กยืนยันอีก ${ID_TICKS.filter(k => !d.idTicks.includes(k)).length} ข้อ`)
  if ((mode === 'done' || d.day || d.time) && atMs === null) add(timeStep, 'ใส่วันและเวลาให้ครบ', true)
  else if (atMs !== null && atMs > now + 14 * 60_000) add(timeStep, 'เวลาเป็นเวลาล่วงหน้า', true)
  else if (mode === 'done' && atMs !== null && r.out_at && atMs < Date.parse(r.out_at)) add('meter', `เวลาคืนก่อนเวลาส่งรถ (${carWhen(r.out_at, true)})`, true)
  else if (mode === 'done' && x.driver && atMs !== null && atMs < now - 24 * 3600_000) add('meter', 'เวลาคืนย้อนหลังเกิน 1 วัน ให้พนักงานร้านเป็นคนบันทึก', true)
  if (mode === 'out' && (atMs ?? now) >= Date.parse(r.end_at)) add('finish', 'เลยกำหนดคืนของใบนี้แล้ว ให้ร้านแก้วันเช่าก่อน', true)
  if (m.error) add('meter', m.error, true)
  else if (m.odo === null || m.energy === null) add('meter', [m.odo === null && 'ใส่เลขไมล์', m.energy === null && `ใส่ระดับ${energyWord(car.fuel)}`].filter(Boolean).join(' และ'))
  else if (m.warn && d.odoOk !== String(m.odo)) add('meter', 'เลขไมล์ผิดปกติ ดูหน้าปัดอีกครั้งแล้วกดยืนยัน')
  if (d.videos.length === 0 && !x.clips) add('video', `ยังไม่ได้ถ่ายวิดีโอรอบคัน${mode === 'out' ? 'ก่อนส่งรถ' : 'ตอนรับคืน'}`)
  const shots = info.photos?.length ?? 0
  if (shots < s.min_photos) add('photos', `ถ่ายรูปอีกอย่างน้อย ${s.min_photos - shots} รูป`)
  const left = checkItems(s, car.fuel).filter(n => !d.checks.some(c => c.name === n)).length
  if (left > 0) add('checks', `ตรวจอีก ${left} ข้อ`)
  if (d.checks.some(c => !c.ok && !c.note?.trim())) add('checks', 'ข้อที่ผิดปกติ บอกสั้นๆ ว่าเป็นอย่างไร')
  if (mode === 'out') {
    if (!r.contract_ok) add('contract', 'ลูกค้ายังไม่เซ็นสัญญา')
    if (x.canShare && !d.share) add('where', 'ให้ลูกค้าแชร์ตำแหน่ง หรือเลือกว่าทำไมไม่แชร์')
    if ((r.due > 0.005 || depositShort(r) > 0.005) && d.moneyOk !== oweKey(r)) add('money', 'ยังเก็บเงินไม่ครบ รับเงิน หรือกดยืนยันว่าให้รถไปก่อน')
    const tell = tellKeys(x).filter(k => !d.told.includes(k)).length
    if (tell > 0) add('sign', `อธิบายลูกค้าอีก ${tell} เรื่อง`)
  } else {
    if (!d.noDamage && liveMarks(mode, d).length === 0) add('damage', 'เลือกว่ารถมีความเสียหายใหม่หรือไม่')
    if (liveMarks(mode, d).some(k => !k.note.trim())) add('damage', 'บอกว่าเสียหายตรงไหน อย่างไร')
    const paid = liveMarks(mode, d).filter(k => k.scratch && (parseMoneyInput(k.amount) ?? 0) > 0), fee = scratchOf(x)
    if (paid.some(k => k.photos.length === 0)) add('damage', 'ถ่ายรูปรอยใหม่ให้เห็นชัดก่อนคิดเงิน')
    if (paid.some(k => (parseMoneyInput(k.amount) ?? 0) > fee)) add('damage', `ค่าซ่อมรอยใหม่เกินรอยละ ${baht(fee)} ที่ตกลงไว้ ถ้าเป็นรอยบุบ แตก หรือต้องเปลี่ยนชิ้นส่วน ให้เพิ่มเป็นความเสียหายอื่น`)
    const money = returnMoney(d, r, car, s)
    if (money.error) add('money', money.error, true)
    if (money.early > 0 && !d.days) add('money', 'ลูกค้าคืนก่อนกำหนด เลือกว่าจะคิดกี่วัน')
    else if (!money.error && d.moneyOk !== cashKey(money)) add('money', 'ดูยอดเงิน แล้วติ๊กยืนยันท้ายหน้า')
  }
  if (d.sign && !info.sign) add('sign', 'ข้อมูลเปลี่ยนหลังลูกค้าเซ็น ให้ลูกค้าดูและเซ็นใหม่')
  // เงื่อนไขเดียวกับฐานข้อมูล: ข้อที่ยังไม่ได้บอกด้านบน
  for (const k of handoverMissing(mode, info, r.contract_ok, s.min_photos)) if (!out.some(p => p.step === STEP_OF[k] && !(k === 'sign' && !d.sign))) add(STEP_OF[k], `ยังไม่มี${HANDOVER_STEP_LABEL[k]}`)
  const order = STEPS[mode]
  return out.sort((a, b) => order.indexOf(a.step) - order.indexOf(b.step))
}

// ---------- เงินตอนรับคืน และเรื่องที่ต้องบอกลูกค้า (ใช้ทั้งบนเครื่องพนักงานและในลิงก์ลูกค้า) ----------
/** รายการเงินที่จะเกิดเมื่อยืนยันรับรถคืน */
export function moneyRows(x: Ctx): [string, string][] {
  const m = returnMoney(x.d, x.r, x.car, x.s), { d } = x
  return [
    ...m.charges.map((c): [string, string] => [c.name, baht(c.amount)]),
    ...(m.days < x.r.days ? [[`คิดค่าเช่า ${m.days} จาก ${x.r.days} วัน`, '']] as [string, string][] : []),
    ...(m.use > 0 ? [['หักจากเงินประกัน', baht(m.use)]] as [string, string][] : []),
    ...(m.more > 0 ? [[d.more.later && d.split === 'use' ? 'ค้างไว้ ยังไม่ได้เก็บ' : `เก็บเพิ่ม (${CAR_PAY_METHOD_LABEL[d.more.method]})`, baht(m.more)]] as [string, string][] : []),
    ...(m.back + m.refund > 0 ? [[d.back.later ? 'ต้องคืนลูกค้า ยังไม่ได้คืน' : `คืนลูกค้า (${CAR_PAY_METHOD_LABEL[d.back.method]})`, baht(m.back + m.refund)]] as [string, string][] : []),
  ]
}
export function tellText(x: Ctx): Record<(typeof TELL_KEYS)[number] | 'scratch', { title: string; sub: string }> {
  const { r, car, s } = x
  return {
    scratch: { title: `ค่าซ่อมรอยใหม่ รอยละ ${baht(scratchOf(x))}`, sub: 'คิดเฉพาะรอยที่ไม่มีตอนส่งรถ ค่าซ่อมจริงถูกกว่านี้คิดตามจริง' },
    use: car.fuel === 'ev' ? { title: 'วิธีใช้รถและวิธีชาร์จ', sub: 'สตาร์ต เปลี่ยนเกียร์ เปิดช่องชาร์จ ใช้สายและตู้ชาร์จ' } : { title: 'วิธีใช้รถและชนิดน้ำมัน', sub: `สตาร์ต เปลี่ยนเกียร์ เปิดฝาถัง ${car.fuel === 'hybrid' ? 'เติมน้ำมันตามที่เขียนไว้ที่ฝาถัง' : `เติม${CAR_FUEL_LABEL[car.fuel]}`}` },
    back: { title: 'กำหนดคืนรถ', sub: [`${carWhen(r.end_at)} ${placeName(r.return_place) || 'ที่ร้าน'}`, r.late_fee_hour > 0 && `คืนช้าคิดชั่วโมงละ ${baht(r.late_fee_hour)}`, tellEnergy(x) && `${energyWord(car.fuel)}: ${tellEnergy(x)}`].filter(Boolean).join(' · ') },
    smoke: { title: 'ห้ามสูบบุหรี่ในรถ', sub: s.smoke_fee > 0 ? `ถ้ามีกลิ่นบุหรี่ คิดค่ากำจัดกลิ่นไม่เกิน ${baht(s.smoke_fee)}` : 'รวมถึงบุหรี่ไฟฟ้า' },
    help: { title: 'เบอร์ฉุกเฉิน', sub: [s.phone ? `ร้าน ${s.phone}` : 'ร้านยังไม่ได้ตั้งเบอร์ บอกเบอร์คุณให้ลูกค้าแทน', car.ins_company && `ประกัน ${car.ins_company}`, 'มีเหตุให้โทรก่อนย้ายรถ'].filter(Boolean).join(' · ') },
  }
}

// ---------- ลิงก์ลูกค้าอัปเดตตาม (lib/carsLive.ts) ----------
/** ร่องรอยที่ไม่ได้พิมพ์บอก นับเมื่อรูปถึงร้าน : เซ็นก่อนรูปถึง ลายเซ็นจะใช้ไม่ได้ */
export const shotWait = (d: Draft, shots: readonly { to: string; error: string }[]): boolean =>
  !d.sign && shots.some(q => !q.error && d.marks.some(m => q.to === `mark:${m.key}` && !m.note.trim() && m.photos.length === 0))
/** ขึ้นต้น docKey : รู้ว่าสิ่งที่ลูกค้าเห็นอยู่มาจากร่างนี้ */
export const draftKey = (d: Pick<Draft, 'payIds'>): string => `${d.payIds.use}:`
const oddOf = (checks: readonly HandoverCheck[]): string => checks.filter(c => !c.ok).map(c => `${c.name}${c.note ? ` (${c.note})` : ''}`).join(', ')
const MARK_NAME: Readonly<Record<Mode, string>> = { out: 'ร่องรอยเดิม', done: 'ความเสียหายใหม่' }
/** ข้อความทั้งหมดที่ลูกค้าอ่านก่อนเซ็นในลิงก์ */
function docOf(x: Ctx): Omit<LiveDoc, 'k'> {
  const { mode, d, r, car } = x, n = notedOf(x), tell = tellText(x), fee = mode === 'out' ? scratchOf(x) : 0, odd = oddOf(n.checks)
  return {
    title: mode === 'out' ? 'รับรถ' : 'คืนรถ',
    rows: [
      ['รถ', carTitle(car)], ['เลขไมล์', n.odo !== undefined ? `${km(n.odo)} กม.` : '-'], [energyWord(car.fuel), n.energy !== undefined ? `${n.energy}%` : '-'],
      ['อุปกรณ์', odd ? `ผิดปกติ: ${odd}` : 'ปกติทุกข้อที่ตรวจ'], [MARK_NAME[mode], n.damage || (mode === 'out' ? 'ไม่ได้จดไว้' : 'ไม่มี')],
      ...(mode === 'done' ? [['เวลาคืน', carWhen(handAt(d, r))]] as [string, string][] : []),
    ],
    money: mode === 'done' ? moneyRows(x) : [],
    lines: mode === 'out' ? [...(['back', 'smoke', 'help'] as const).map(k => `${tell[k].title}: ${tell[k].sub}`), ...(fee > 0 ? [`ข้อตกลงค่าซ่อมรอยใหม่: ${scratchRule(fee)}`] : [])] : [],
    ack: ackText(x),
  }
}
function hash(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}
/** ลายเซ็นจากลิงก์ใช้ได้กับร่างนี้ และข้อความชุดนี้ทั้งชุดเท่านั้น (เริ่มใหม่ กดเซ็นใหม่ หรือข้อความใดเปลี่ยน = ใช้ไม่ได้) */
export const docKey = (x: Ctx): string => `${draftKey(x.d)}${x.d.signNo}|${hash(JSON.stringify([signKey(x), docOf(x)]))}`
const LIVE_TITLE: Readonly<Partial<Record<StepKey, string>>> = { id: 'ตรวจบัตรและใบขับขี่', damage: 'ดูรอยหรือความเสียหายใหม่', where: 'แชร์ตำแหน่งให้ร้าน' }
/** wait = รูปร่องรอยยังส่งไม่ถึงร้าน ยังให้เซ็นไม่ได้ */
export function liveOf(x: Ctx, left: readonly Problem[], wait = false): { side: Mode; view: LiveView; doc: LiveDoc } {
  const { mode, d, r, car } = x, info = infoOf(x), word = energyWord(car.fuel), checks = info.checks ?? [], bad = checks.filter(c => !c.ok), all = checkItems(x.s, car.fuel).length
  const m = meterOf(mode, d, r, car), shots = info.photos?.length ?? 0, clips = Math.max(d.videos.length, x.clips ?? 0), owe = Math.max(0, r.due) + depositShort(r)
  const detail: Partial<Record<StepKey, string>> = {
    video: clips > 0 ? `ถ่ายแล้ว ${clips} คลิป` : '', photos: shots > 0 ? `ถ่ายแล้ว ${shots} รูป` : '',
    meter: [info.odo !== undefined && `${km(info.odo)} กม.`, info.energy !== undefined && `${word} ${info.energy}%`].filter(Boolean).join(' · '),
    checks: checks.length > 0 ? `ตรวจแล้ว ${checks.length} จาก ${Math.max(all, checks.length)} ข้อ${bad.length > 0 ? ` ผิดปกติ ${bad.length} ข้อ` : ''}` : '',
    money: mode === 'out' && owe > 0.005 ? `ยังค้าง ${baht(owe)}` : '',
  }
  const steps = STEPS[mode].filter(k => k !== 'finish' && (k !== 'where' || d.share === 'on' || (!d.share && !!x.canShare))).map((k): LiveStep => {
    const ok = k === 'where' ? d.share === 'on' : k === 'sign' ? !!info.sign : !left.some(p => p.step === k)
    return { k, t: LIVE_TITLE[k] ?? (k === 'sign' ? (mode === 'out' ? 'เซ็นรับรถ' : 'เซ็นรับทราบ') : stepTitle(mode, k, car.fuel)), s: ok ? 'done' : k === d.step ? 'now' : 'todo', ...(detail[k] ? { d: detail[k] } : {}) }
  })
  const odd = oddOf(checks)
  const ready = (d.step === 'sign' || d.step === 'finish') && m.odo !== null && m.energy !== null && !m.error && !wait && (mode === 'out' || !returnMoney(d, r, car, x.s).error)
  return {
    side: mode,
    view: { steps, notes: [odd && `ผิดปกติ: ${odd}`, info.damage && `${MARK_NAME[mode]}: ${info.damage}`].filter((v): v is string => !!v), photos: info.photos ?? [], ready, signed: !!info.sign },
    doc: { k: docKey(x), ...docOf(x) },
  }
}
export const ackText = (x: Ctx): string => (x.mode === 'out' ? `ได้รับรถและอุปกรณ์ตามข้อมูลด้านบน${scratchOf(x) > 0 ? ' และตกลงเรื่องค่าซ่อมรอยใหม่' : ''}` : 'รับทราบตามข้อมูลด้านบน')
/** รับลายเซ็นจากลิงก์เข้าร่าง ; ข้อมูลเปลี่ยนไปแล้วหรือเซ็นบนเครื่องนี้แล้ว = ไม่เอา */
export function takeSign(x: Ctx, g: { k: string; path: string; name: string; at: string } | null): Partial<Draft> | null {
  return g && g.path && g.k === docKey(x) && !infoOf(x).sign ? { sign: g.path, signFor: signKey(x), signBy: { name: g.name, at: g.at, k: g.k } } : null
}

/** พารามิเตอร์ของ car_move : ส่งซ้ำได้ (ฐานข้อมูลคืนผลเดิมเมื่อสถานะเปลี่ยนแล้ว) */
export function moveArgs(x: Ctx, skip = ''): Record<string, unknown> {
  const { mode, d, r, car, s } = x
  const at = handAt(d, r)
  const info = infoOf(x)
  const base = { ...(at ? { at } : {}), info: skip && !info.videos && !x.clips ? { ...info, video_skip: skip } : info, ...(skip ? { skip } : {}) }
  if (mode === 'out') return base
  const m = returnMoney(d, r, car, s)
  // ผู้จัดการข้ามขั้นคิดเงิน = ยังไม่มีใครยืนยันว่ารับ/คืนเงินแล้ว จึงไม่ลงรายการเงิน (ยอดค้างขึ้นเตือนต่อ)
  return { ...base, info: { ...base.info, charges: m.charges }, charges: m.charges, pay: d.moneyOk === cashKey(m) ? m.pay : [], ...(m.days < r.days ? { days: m.days } : {}) }
}

// ---------- รายการงาน ----------
/** ดึงย้อนหลัง 60 วันให้เห็นงานที่เลยเวลา และล่วงหน้า 7 วัน (car_calendar) */
export const LIST_BACK = 60
export const LIST_AHEAD = 7
export interface JobRows { now: string; rows: RentalRow[] }
export interface Job { row: RentalRow; mode: Mode; at: string; day: string; by: string; place: string; late: number }
/** งานส่ง/รับที่ยังไม่ทำ ถึงวัน lastDay เรียงตามเวลา ; late = เลยเวลามากี่ ms */
export function jobsOf(rows: readonly RentalRow[], now: number, lastDay: string): Job[] {
  return rows.flatMap((row): Job[] => {
    const mode = modeOf(row.status)
    if (!mode) return []
    const at = mode === 'out' ? row.start_at : row.end_at, day = toBkkParts(at).day
    return day > lastDay ? [] : [{ row, mode, at, day, by: (mode === 'out' ? row.send_by : row.take_by).trim(), place: (mode === 'out' ? row.pickup_place : row.return_place).trim(), late: Math.max(0, now - Date.parse(at)) }]
  }).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
}
export interface Doing { row: RentalRow; mode: Mode; at: string }
/** ส่ง/รับเสร็จแล้ววันนี้ (ใหม่สุดก่อน) */
export function finishedOn(rows: readonly RentalRow[], day: string): Doing[] {
  return rows.flatMap((row): Doing[] => [
    ...(row.out_at && toBkkParts(row.out_at).day === day ? [{ row, mode: 'out' as const, at: row.out_at }] : []),
    ...(row.in_at && toBkkParts(row.in_at).day === day ? [{ row, mode: 'done' as const, at: row.in_at }] : []),
  ]).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()
export const isMine = (j: Pick<Job, 'by'>, me: string): boolean => tidy(j.by) !== '' && tidy(j.by) === tidy(me)

/** สิ่งที่ต้องทำ/ระวังของงานนี้ */
export function needsOf({ row, mode }: Pick<Job, 'row' | 'mode'>, now: number): { text: string; tone: 'err' | 'warn' | 'info' }[] {
  const out: { text: string; tone: 'err' | 'warn' | 'info' }[] = []
  if (row.black) out.push({ text: 'บัญชีดำ', tone: 'err' })
  if (row.status === 'hold') out.push(row.hold_until && Date.parse(row.hold_until) < now ? { text: 'ล็อกคิวหมดเวลา ยังไม่ได้มัดจำ', tone: 'err' } : { text: 'ยังไม่ได้มัดจำ', tone: 'warn' })
  if (!row.contract_ok) out.push({ text: 'ยังไม่เซ็นสัญญา', tone: mode === 'done' ? 'err' : 'warn' })
  if (row.due > 0.005) out.push({ text: `เก็บเงิน ${baht(row.due)}`, tone: 'warn' })
  if (row.due < -0.005) out.push({ text: `ต้องคืนเงิน ${baht(-row.due)}`, tone: 'warn' })
  if (mode === 'out' && depositShort(row) > 0.005) out.push({ text: `เก็บประกัน ${baht(depositShort(row))}`, tone: 'warn' })
  if (mode === 'done' && row.held > 0.005) out.push({ text: `ถือประกันอยู่ ${baht(row.held)}`, tone: 'info' })
  return out
}
/** สถานที่ → ข้อความ + ลิงก์แผนที่ ('ที่ร้าน' ไม่ต้องมีลิงก์) */
export function placeLink(place: string): { text: string; href: string } {
  return { text: placeName(place) || 'ยังไม่ได้ระบุสถานที่', href: placeHref(place) }
}
