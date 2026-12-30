// ข้อความและตัวเลขของหน้าลูกค้า (ฟังก์ชันล้วน ทดสอบได้) — กติกาคิดเงินใช้สูตรเดียวกับตอนรับคืนรถใน lib/cars.ts
import { carSpan, carWhen, energyRule, kmAllowed, payAsk, toBkkParts, rentalFlag, returnCharges, scratchRule } from '@/lib/cars'
import type { ContractSigns, ContractSnap } from '@/lib/carsContract'
import type { MyCar, MySlip } from '@/lib/carsLink'
import { baht, formatThaiDate } from '@/lib/format'

const HOUR = 3600_000
const n = (x: number) => x.toLocaleString('en-US')
const formatThaiDay = (iso: string) => formatThaiDate(toBkkParts(iso).day)
const at = (iso: string | null) => `${carWhen(iso)} น.`

/** เรียกพลังงานของรถให้ตรงคัน (คำเดียวกับ components/cars/handover/model.ts) */
export const energyWord = (r: Pick<MyCar, 'car'>) => (r.car.fuel === 'ev' ? 'แบตเตอรี่' : r.car.fuel === 'gas' ? 'แก๊ส' : 'น้ำมัน')
/** เลยเวลาเก็บคิวแล้ว รถอาจถูกจองให้คนอื่น: ลูกค้าต้องติดต่อร้านก่อนโอนเงินหรือเซ็น */
export const holdOver = (r: Pick<MyCar, 'status' | 'start_at' | 'end_at' | 'hold_until'>, now: number) => rentalFlag(r, now) === 'hold_expired'
/** มีสัญญาที่ร้านส่งมารอเซ็น */
export const waiting = (r: Pick<MyCar, 'status' | 'contract'>) => r.contract.state === 'wait' && (r.status === 'hold' || r.status === 'booked' || r.status === 'out')
/** ใบเช่าที่เซ็นสัญญาได้ตอนนี้ */
export const canSign = (r: Pick<MyCar, 'status' | 'contract' | 'start_at' | 'end_at' | 'hold_until'>, now: number) => waiting(r) && !holdOver(r, now)

/** เงินจองที่ต้องโอนเพื่อยืนยันคิว (เฉพาะใบที่รอมัดจำ) */
export function bookingDue(r: Pick<MyCar, 'status' | 'due' | 'paid' | 'terms'>): number {
  return r.status === 'hold' ? Math.min(Math.max(0, r.due), Math.max(0, r.terms.booking_money - r.paid)) : 0
}
/** เงินประกันที่ยังต้องวาง */
export const depositLeft = (r: Pick<MyCar, 'status' | 'deposit' | 'held'>) => (r.status === 'done' ? 0 : Math.max(0, r.deposit - r.held))

/** ข้อมูลผู้เช่าอยู่ขั้นไหน: fill ยังไม่ครบ ให้กรอก ; sent ลูกค้าส่งแล้ว ; check ร้านมีครบแล้ว ให้ตรวจ ; none กรอกจากหน้านี้ไม่ได้ */
export type InfoStage = 'fill' | 'sent' | 'check' | 'none'
export const infoStage = (r: Pick<MyCar, 'info'>): InfoStage => (!r.info ? 'none' : r.info.miss.length > 0 ? 'fill' : r.info.at ? 'sent' : 'check')

/** การ์ดโอนเงิน ; open = แสดง QR เลย (ยังไม่ถึงช่วงวันรับรถ = ให้กดเปิดเอง) ; label = คำบนรูป QR */
export interface PayView { kind: 'book' | 'rest'; title: string; label: string; amount: number; lines: string[]; open: boolean }
export function payView(r: MyCar, now: number): PayView | null {
  const ask = holdOver(r, now) ? null : payAsk(r, r.terms.booking_money, now)
  if (!ask) return null
  const pick = formatThaiDay(r.start_at)
  if (ask.kind === 'book') return {
    kind: 'book', title: 'โอนเงินจอง', label: 'เงินจอง', amount: ask.amount, open: true,
    lines: [r.status === 'hold' ? `โอน${r.hold_until ? `ภายใน ${at(r.hold_until)} ` : ''}เพื่อยืนยันคิวรถ` : '', ask.later > 0 ? `ที่เหลืออีก ${baht(ask.later)} โอนช่วงวันรับรถ ${pick}` : ''].filter(Boolean),
  }
  const before = r.status === 'hold' || r.status === 'booked', both = ask.rent > 0 && ask.deposit > 0
  return {
    kind: 'rest', title: before ? 'โอนเงินที่เหลือ' : 'ยอดที่ต้องโอน', label: ask.rent > 0 ? (before ? 'เงินที่เหลือ' : 'ยอดค้าง') : 'เงินประกัน', amount: ask.amount, open: ask.now,
    lines: [
      r.status === 'done' && r.held > 0 ? `ยอดค้าง ${baht(r.due)} หักจากเงินประกันที่อยู่กับร้าน ${baht(r.held)} แล้ว` : '',
      both ? `ค่าเช่า ${baht(ask.rent)} และเงินประกัน ${baht(ask.deposit)}` : '', ask.deposit > 0 ? `${both ? 'เงินประกัน' : 'เป็นเงินประกัน'}ได้คืนเมื่อคืนรถเรียบร้อย` : '',
      !before ? '' : ask.now ? `โอนก่อนรับรถ ${at(r.start_at)}` : `ยังไม่ต้องโอนตอนนี้ โอนได้ช่วงวันรับรถ ${pick}`,
    ].filter(Boolean),
  }
}

/** การ์ดโอนเงินอยู่ขั้นไหน: pay ให้โอน ; wait ส่งสลิปแล้ว รอร้านตรวจ ; late เลยเวลาเก็บคิว แนบได้เฉพาะคนที่โอนไปแล้ว ; none ไม่มีอะไรต้องโอน */
export interface PayStage {
  stage: 'pay' | 'wait' | 'late' | 'none'
  view: PayView | null
  slip: { kind: 'book' | 'rest'; amount: number } | null // null = ยังแนบสลิปในหน้านี้ไม่ได้
  waiting: MySlip[]
  rejected: MySlip | null // ใบล่าสุดร้านแจ้งว่าไม่ผ่าน
  top: boolean            // วางไว้บนๆ ของหน้า
}
export function payStage(r: MyCar, now: number): PayStage {
  const view = payView(r, now), slips = r.slips ?? [], ask = payAsk(r, r.terms.booking_money, now)
  const waiting = slips.filter(x => x.state === 'wait'), last = slips[0]
  // สลิปเงินจองไม่ผ่าน แต่ร้านรับเงินจองทางอื่นแล้ว = ไม่ต้องเตือนอีก
  const rejected = last?.state === 'no' && (last.kind === 'rest' || ask?.kind === 'book' || (r.paid <= 0 && r.held <= 0)) ? last : null
  const stage = waiting.length > 0 ? 'wait' : view ? 'pay' : r.slips && ask && holdOver(r, now) ? 'late' : 'none'
  return {
    stage, view, waiting, rejected, top: stage === 'wait' || stage === 'late' || view?.open === true,
    slip: r.slips ? { kind: ask?.kind ?? 'rest', amount: ask?.amount ?? 0 } : null,
  }
}
export const SLIP_TEXT: Readonly<Record<MySlip['state'], string>> = { wait: 'รอร้านตรวจ', ok: 'ร้านรับเงินแล้ว', no: 'ไม่ผ่าน' }
export const slipWhen = (s: Pick<MySlip, 'at'>) => at(s.at)

/** ค่าคืนช้าถ้าคืนตอนนี้ */
export function lateCost(r: MyCar, now: number): number {
  return returnCharges({ ...r, out_info: null }, { at: new Date(now).toISOString() }, r.terms).find(c => c.key === 'late')?.amount ?? 0
}

export interface Headline { title: string; sub: string; lines: string[]; tone: 'plain' | 'warn' | 'late' }
export function headline(r: MyCar, now: number): Headline {
  const flag = rentalFlag(r, now)
  if (r.status === 'hold') {
    const pay = bookingDue(r)
    if (r.slips?.some(x => x.state === 'wait')) return flag === 'hold_expired' ? { title: 'รอร้านตรวจสลิป', sub: `รับรถ ${at(r.start_at)}`, lines: ['ร้านได้รับสลิปแล้ว แต่เลยเวลาเก็บคิวรถแล้ว ติดต่อร้านเพื่อยืนยันว่ายังมีรถ'], tone: 'warn' } : { title: 'รอร้านตรวจสลิป', sub: `รับรถ ${at(r.start_at)}`, lines: ['ร้านได้รับสลิปแล้ว ตรวจเสร็จจะยืนยันคิวรถให้'], tone: 'plain' }
    if (flag === 'hold_expired') return { title: 'รอโอนเงินจอง', sub: `รับรถ ${at(r.start_at)}`, lines: ['เลยเวลาเก็บคิวรถแล้ว ติดต่อร้านก่อนโอนเงิน'], tone: 'warn' }
    return { title: pay > 0 ? 'รอโอนเงินจอง' : 'รอร้านยืนยัน', sub: `รับรถ ${at(r.start_at)}`, lines: [pay > 0 ? `โอนเงินจอง ${baht(pay)}${r.hold_until ? ` ภายใน ${at(r.hold_until)}` : ''} เพื่อยืนยันคิวรถ` : 'รอร้านยืนยันการจอง'], tone: 'plain' }
  }
  if (r.status === 'booked') return { title: 'จองแล้ว', sub: `รับรถ ${at(r.start_at)}`, lines: [flag === 'late_pickup' ? 'ถึงเวลารับรถแล้ว' : `อีก ${carSpan(Date.parse(r.start_at) - now)}`], tone: 'plain' }
  if (r.status === 'out') {
    const end = Date.parse(r.end_at)
    if (flag !== 'overdue') return { title: 'กำลังใช้รถ', sub: `คืนภายใน ${at(r.end_at)}`, lines: [`เหลือเวลา ${carSpan(end - now)}`], tone: 'plain' }
    const cost = lateCost(r, now), free = end + r.terms.grace_hours * HOUR
    const fee = r.late_fee_hour > 0 || r.day_price > 0
    return {
      title: `เลยเวลาคืนรถ ${carSpan(now - end)}`, sub: `กำหนดคืน ${at(r.end_at)}`, tone: 'late',
      lines: [cost > 0 ? `ถ้าคืนตอนนี้ ค่าคืนช้าราว ${baht(cost)} และเพิ่มขึ้นตามเวลา` : fee && now < free ? `คืนก่อน ${at(new Date(free).toISOString())} ยังไม่คิดเงินเพิ่ม` : '', 'รีบติดต่อร้าน'].filter(Boolean),
    }
  }
  return { title: 'คืนรถแล้ว ขอบคุณครับ', sub: r.in_at ? `คืนเมื่อ ${at(r.in_at)}` : '', lines: [], tone: 'plain' }
}

/** คืนช้าคิดอย่างไร — ตรงกับ lateParts/returnCharges: ผ่อนผันแล้วนับชั่วโมงตั้งแต่เวลากำหนดคืน รายชั่วโมงรวมกันไม่เกินค่าเช่า 1 วัน */
export function lateLines(r: Pick<MyCar, 'late_fee_hour' | 'day_price' | 'terms'>): string[] {
  const { grace_hours: grace, late_day_after: after } = r.terms, fee = r.late_fee_hour, day = r.day_price
  const out: string[] = []
  if (fee > 0) {
    if (grace > 0) out.push(`ช้าไม่เกิน ${grace} ชม. ไม่คิดเงิน`)
    const capped = day > 0 && fee * (after > 0 ? after : 23) > day
    out.push(`${grace > 0 ? 'ช้ากว่านั้น' : 'คืนช้า'}คิดชั่วโมงละ ${baht(fee)} นับตั้งแต่เวลากำหนดคืน${capped ? ` รวมไม่เกิน ${baht(day)}` : ''}`)
  }
  if (day > 0) out.push(...(after > 0 ? [`ช้าเกิน ${after} ชม. คิดเป็น 1 วัน ${baht(day)}`, 'ถ้าช้าหลายวัน คิดเพิ่มทุก 24 ชม. แบบเดียวกัน'] : [`ช้าทุก 24 ชม. คิดวันละ ${baht(day)}`]))
  return out
}

export interface Rule { label: string; lines: string[] }
/** เรื่องที่ต้องรู้ระหว่างใช้รถ — เฉพาะข้อที่มีข้อมูลจริง */
export function ruleRows(r: MyCar): Rule[] {
  const t = r.terms, out: Rule[] = []
  const add = (label: string, ...lines: (string | false)[]) => { const l = lines.filter((x): x is string => !!x); if (l.length > 0) out.push({ label, lines: l }) }
  const km = kmAllowed(r, null, t), odo = r.out?.odo ?? null, level = r.out?.energy ?? null
  if (km === null) add('ระยะทาง', 'ไม่จำกัด')
  else {
    add('ระยะทาง', `ใช้ได้รวม ${n(km)} กม. (วันละ ${n(r.km_per_day ?? 0)} กม. ${r.days} วัน)`,
      odo !== null && `รับรถที่เลขไมล์ ${n(odo)} ใช้ได้ถึงเลขไมล์ ${n(odo + km)}`, r.over_km_fee > 0 && `ส่วนที่เกินคิดกิโลเมตรละ ${baht(r.over_km_fee)}`)
  }
  add('คืนรถช้า', ...lateLines(r))
  // ค่าในตั้งค่าร้านคือกติกาของรถน้ำมัน : รถไฟฟ้าใช้ได้เฉพาะเมื่อมาจากสัญญา
  const known = r.car.fuel !== 'ev' || t.energy_min !== undefined || r.contract.state === 'wait' || r.contract.state === 'signed' || !!r.prev
  add(energyWord(r), known ? energyRule({ energy_min: t.energy_min ?? 0, energy_rule: t.energy_rule.trim() }, r.car.fuel, r.out) : 'คืนที่ระดับตามที่ระบุในสัญญา', level !== null && `ตอนรับรถมี ${n(level)}%`, known && t.energy_fee > 0 && `คืนต่ำกว่าที่ตกลง คิดส่วนที่ขาด 1% ละ ${baht(t.energy_fee)}`)
  add('ถ้ารถเสียหาย', `ถ้าคุณหรือผู้ขับเป็นฝ่ายผิดและประกันคุ้มครอง ${r.deductible > 0 ? `จ่ายค่าเสียหายส่วนแรกตามจริง ไม่เกิน ${baht(r.deductible)} ต่อครั้ง` : 'ไม่ต้องจ่ายค่าเสียหายส่วนแรก'}`,
    'ถ้าประกันไม่คุ้มครองเพราะทำผิดสัญญา เช่น เมาแล้วขับ หรือไม่มีใบขับขี่ ต้องจ่ายตามค่าเสียหายจริง')
  add('รอยขีดข่วนใหม่', scratchRule(t.scratch_fee))
  add('ความสะอาด', t.clean_fee > 0 && `ถ้าสกปรกจนต้องล้างหรือซักพิเศษ คิดไม่เกิน ${baht(t.clean_fee)}`)
  add('สูบบุหรี่', t.smoke_fee > 0 && `ห้ามสูบในรถ ถ้ามีกลิ่นหรือรอยไหม้ คิดไม่เกิน ${baht(t.smoke_fee)}`)
  add('พื้นที่ใช้รถ', t.area.trim())
  return out
}

// ---------- สัญญาที่เซ็นแล้ว ----------
/** หน้าย่อยของสัญญาที่เปิดอยู่: prev = ฉบับที่เซ็นไว้เดิม ; save = เปิดมาเพื่อบันทึกเป็นรูป */
export interface ContractPage { prev: boolean; save: boolean }
/** old = ฉบับเดิม ร้านแก้ใบเช่าหลังเซ็น */
export interface SignedDoc { old: boolean; code: string; no: number; at: string; snap: ContractSnap; signs: ContractSigns | null; sha: string }
/** null = ยังไม่มีข้อความสัญญา (ยังไม่ใส่เบอร์ หรือไม่มีฉบับนั้น) */
export function signedDoc(r: MyCar, old: boolean): SignedDoc | null {
  const d = old ? r.prev : { no: r.contract.no ?? 1, at: r.contract.at ?? '', snap: r.snap, signs: r.signs, sha: r.sha }
  return d?.snap ? { ...d, snap: d.snap, old, code: r.code } : null
}

// ---------- เซ็นสัญญา ----------
/** id ใช้ซ้ำทุกครั้งที่กดส่งฉบับเดิม ; name = null คือยังไม่ได้แก้ชื่อที่เติมให้ */
export interface SignDraft { id: string; key: string; read: boolean; agree: boolean; ink: string; name: string | null }

/** ยังส่งไม่ได้เพราะอะไร ('' = ส่งได้) ; เกณฑ์ลายเซ็นเดียวกับฐานข้อมูล */
export function signProblem(d: SignDraft): string {
  if (!d.read) return 'อ่านสัญญาให้จบก่อน'
  if (!d.agree) return 'ติ๊กช่องยอมรับข้อตกลงก่อน'
  if (!(d.name ?? '').trim()) return 'ใส่ชื่อผู้เซ็น'
  if (d.ink.length <= 20) return 'เซ็นชื่อในช่องลายเซ็นก่อน'
  return d.ink.length > 100_000 ? 'ลายเซ็นยาวเกินไป กดเซ็นใหม่แล้วเซ็นอีกครั้ง' : ''
}
/** บริษัทเช่า: ผู้เซ็นคือคนที่ร้านจดไว้เป็นผู้ติดต่อ/ผู้ลงนาม ไม่ใช่ชื่อบริษัท */
export function signerOf(snap: ContractSnap, rentName: string): { company: boolean; name: string } {
  const rep = snap.customer.rows.find(x => x.label.startsWith('ผู้ติดต่อ/ผู้ลงนาม'))
  const company = !!rep || /บริษัท|ห้างหุ้นส่วน|หจก|จำกัด/.test(snap.customer.name)
  return { company, name: company ? (rep && rep.value !== '-' ? rep.value : '') : rentName }
}
