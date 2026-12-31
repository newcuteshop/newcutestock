// หน้าใบเช่า: กฎที่ไม่ผูกกับหน้าจอ (ขั้นต่อไป รูปเทียบส่ง/คืน บันทึกการแก้)
import { baht, bangkokDateKey } from '@/lib/format'
import { num } from '@/lib/money'
import { carSpan, carWhen, occupiedRange, rentalFlag, settleDeposit, waitingSlips, type CarPayKind, type CarPayment, type HandoverPhoto, type Rental, type RentalRow } from '@/lib/cars'
import { carRpc, type CarResult } from '@/lib/carsRpc'
import type { CarLink } from '@/lib/carsLink'
import { hasTail, isAsking, isLive, isWaiting, lacksInfo } from '@/components/cars/link/linkModel'

export interface NextStep {
  tone: 'info' | 'warn' | 'err' | 'ok'
  title: string
  text: string
  label?: string // ข้อความบนปุ่ม ; ไม่มี = ไม่มีอะไรต้องทำ
  act?: 'pay' | 'sign' | 'handover' | 'slip' | 'ask' | 'check' // ask = ส่งลิงก์ให้ลูกค้ากรอกข้อมูล ; check = ตรวจข้อมูลที่ลูกค้ากรอก
  kind?: CarPayKind
}

/** งานถัดไปอย่างเดียวของใบนี้ ; link = ลิงก์ลูกค้าที่ใช้ได้ (null = ยังไม่มี, undefined = ยังไม่รู้หรือใช้ไม่ได้) */
export function nextStep(r: Rental, now: number, link?: CarLink | null): NextStep {
  const flag = rentalFlag(r, now), slip = waitingSlips(r)[0]
  if (slip && flag !== 'overdue') return { // รถเลยกำหนดคืนด่วนกว่า (สลิปยังอยู่ในรายการเงิน)
    tone: 'warn', title: 'ตรวจสลิปจากลูกค้า', label: 'ตรวจสลิป', act: 'slip',
    text: `ส่งมาเมื่อ ${carWhen(slip.at, true)}${slip.amount > 0 ? ` ยอดที่ขอให้โอน ${baht(slip.amount)}` : ''} ดูว่าเงินเข้าแล้วค่อยกดรับ`,
  }
  if ((r.info || link?.info) && isLive(r) && !r.contract_ok && flag !== 'overdue') {
    return { tone: 'warn', title: 'ลูกค้ากรอกข้อมูลแล้ว', text: r.status === 'hold' ? 'เทียบกับรูปบัตรว่าตรงกัน แล้วค่อยรับมัดจำ' : 'เทียบกับรูปบัตร แล้วส่งสัญญาให้ลูกค้าเซ็น', label: 'ตรวจข้อมูล', act: 'check' }
  }
  if (r.status === 'hold') {
    return {
      tone: flag === 'hold_expired' ? 'warn' : 'info', title: 'รับมัดจำเพื่อยืนยันคิว', label: 'รับมัดจำ', act: 'pay', kind: r.due > 0 ? 'rent' : 'deposit_in',
      text: flag === 'hold_expired' ? 'ล็อกคิวหมดเวลาแล้ว คนอื่นจองช่วงนี้ได้ ถ้ารถยังว่าง รับมัดจำต่อได้เลย' : r.hold_until ? `ล็อกคิวให้ถึง ${carWhen(r.hold_until, true)}` : 'รับเงินแล้วใบนี้จะเปลี่ยนเป็น "จองแล้ว" เอง',
    }
  }
  if (r.status === 'booked') {
    if (!r.contract_ok) {
      if (lacksInfo(r, now) && link !== undefined && !(link && (!link.asks || link.over || isWaiting(link, r)))) {
        return isAsking(link, r, now)
          ? { tone: 'info', title: 'รอลูกค้ากรอกข้อมูล', text: link?.seen_at ? 'ลูกค้าเปิดลิงก์แล้ว กรอกเสร็จจะขึ้นให้ตรวจตรงนี้' : 'ลูกค้ายังไม่ได้เปิดลิงก์ กรอกเสร็จจะขึ้นให้ตรวจตรงนี้', label: 'ส่งลิงก์อีกครั้ง', act: 'ask' }
          : { tone: 'info', title: 'ให้ลูกค้ากรอกข้อมูลผู้เช่า', text: hasTail(r.customer) ? 'ลูกค้ากรอกเลขบัตร ที่อยู่ และใบขับขี่เองในลิงก์ แล้วร้านค่อยส่งสัญญา' : 'ใส่เบอร์โทรลูกค้าก่อน ลูกค้าต้องใช้ 4 ตัวท้ายเปิดหน้ากรอกข้อมูล', label: hasTail(r.customer) ? 'ส่งลิงก์ให้ลูกค้ากรอก' : 'ใส่เบอร์โทร', act: 'ask' }
      }
      if (link && isWaiting(link, r)) return { tone: 'info', title: 'รอลูกค้าเซ็นสัญญาในลิงก์', text: 'เซ็นแล้วจะขึ้นที่นี่เอง ถ้าลูกค้าอยู่ที่ร้าน เซ็นบนเครื่องนี้ได้เลย', label: 'เซ็นที่ร้าน', act: 'sign' }
      return { tone: 'info', title: r.contracts.length > 0 ? 'ให้ลูกค้าเซ็นสัญญาใหม่' : 'ให้ลูกค้าเซ็นสัญญา', label: 'เซ็นสัญญา', act: 'sign',
        text: r.contracts.length > 0 ? 'ข้อมูลเปลี่ยนหลังเซ็น ฉบับเดิมใช้ไม่ได้แล้ว' : 'เซ็นตอนนี้ หรือเซ็นตอนส่งรถก็ได้' }
    }
    const owe = [r.due > 0 ? `ค่าเช่า ${baht(r.due)}` : '', r.deposit > r.held ? `ประกัน ${baht(r.deposit - r.held)}` : ''].filter(Boolean).join(' และ')
    return { tone: flag === 'late_pickup' ? 'warn' : 'info', title: 'ส่งรถให้ลูกค้า', label: 'เริ่มส่งรถ', act: 'handover',
      text: `นัดรับ ${carWhen(r.start_at, true)}${owe ? ` เก็บ${owe} ก่อนส่งกุญแจ` : ''}` }
  }
  if (r.status === 'out') {
    const left = Date.parse(r.end_at) - now
    return { tone: left < 0 ? 'err' : 'info', title: 'รับรถคืน', label: 'รับรถคืน', act: 'handover',
      text: left < 0 ? `เลยกำหนดคืนมาแล้ว ${carSpan(-left)} โทรหาลูกค้า หรือเปลี่ยนเวลาคืนถ้าตกลงใช้ต่อ` : `กำหนดคืน ${carWhen(r.end_at, true)} (อีก ${carSpan(left)})` }
  }
  // คืนรถแล้ว / ยกเลิก: เหลือแต่เรื่องเงิน
  const s = settleDeposit(r.due, r.held)
  if (s.use > 0) return { tone: 'warn', title: `หักยอดค้างจากเงินประกัน ${baht(s.use)}`, text: `ค้างชำระ ${baht(r.due)} ถือประกันอยู่ ${baht(r.held)}`, label: 'หักจากเงินประกัน', act: 'pay', kind: 'deposit_use' }
  if (s.more > 0) return { tone: 'err', title: `ยังค้างชำระ ${baht(s.more)}`, text: 'รถคืนแล้วแต่เงินยังไม่ครบ', label: 'รับเงินที่ค้าง', act: 'pay', kind: 'rent' }
  if (s.refund > 0) return { tone: 'warn', title: `ต้องคืนเงินลูกค้า ${baht(s.refund)}`, text: 'รับเงินมาเกินยอดของใบนี้', label: 'คืนเงิน', act: 'pay', kind: 'refund' }
  if (s.back > 0) return { tone: 'warn', title: `คืนเงินประกัน ${baht(s.back)}`, text: r.status === 'cancelled' ? 'ใบนี้ยกเลิกแล้ว แต่ร้านยังถือเงินประกันของลูกค้าอยู่' : 'เงินประกันที่รับเป็นเงินสดหรือโอน ต้องคืนในวันที่รับรถคืน', label: 'คืนเงินประกัน', act: 'pay', kind: 'deposit_out' }
  if (r.status === 'cancelled') {
    return r.paid > 0
      ? { tone: 'info', title: `รับเงินไว้ ${baht(r.paid)}`, text: 'ใบนี้ยกเลิกแล้ว ถ้าตกลงคืนลูกค้าให้ลงรายการคืนเงิน ถ้าไม่คืนไม่ต้องทำอะไร', label: 'คืนเงิน', act: 'pay', kind: 'refund' }
      : { tone: 'ok', title: 'ใบนี้ยกเลิกแล้ว', text: 'ไม่มีเงินค้างกับลูกค้า' }
  }
  return { tone: 'ok', title: 'จบงานแล้ว', text: 'คืนรถและเงินลงตัวครบ' }
}

/** คิวถัดไปที่ยังกันรถอยู่จริง (ล็อกคิวหมดเวลาแล้วไม่นับ) */
export function liveNext(r: Rental, now: number): RentalRow | null {
  return r.next && occupiedRange(r.next, now) ? r.next : null
}

/** พนักงานยกเลิกได้เฉพาะรายการที่ตัวเองลงวันนี้ (ฐานข้อมูลตรวจซ้ำ) */
export function canVoid(p: CarPayment, today: string, manager: boolean, me: string): boolean {
  return !p.void_at && (manager || (p.by_id === me && bangkokDateKey(p.created_at) === today))
}

/** รูปตอนส่ง/ตอนคืนจับคู่ตามมุม เรียงตามรายการในตั้งค่า ; spot '' (รูปเพิ่มเติม) อยู่ท้าย */
export function photoPairs(out: HandoverPhoto[] | undefined, back: HandoverPhoto[] | undefined, spots: readonly string[]): { spot: string; out: string[]; back: string[] }[] {
  const a = out ?? [], b = back ?? []
  const used = Array.from(new Set([...a, ...b].map(p => p.spot ?? '')))
  const names = [...spots.filter(s => used.includes(s)), ...used.filter(s => s && !spots.includes(s)), ...used.filter(s => !s)]
  const of = (list: HandoverPhoto[], spot: string) => list.filter(p => (p.spot ?? '') === spot).map(p => p.path)
  return names.map(spot => ({ spot, out: of(a, spot), back: of(b, spot) }))
}

const TIMES = ['start_at', 'end_at', 'hold_until']
function sameValue(key: string, a: unknown, b: unknown): boolean {
  if (TIMES.includes(key)) return Date.parse(String(a)) === Date.parse(String(b))
  return typeof b === 'number' ? num(a) === b : a === b
}
/** แก้ใบเช่าบางช่อง ; เน็ตหลุดหลังบันทึกเข้าไปแล้ว = อ่านใบจริงมาเทียบก่อนบอกว่าไม่สำเร็จ */
export async function editRental(r: Rental, patch: Partial<Record<'end_at' | 'days' | 'day_price' | 'send_by' | 'take_by' | 'note' | 'hold_until', string | number>>): Promise<CarResult<Rental>> {
  const res = await carRpc<Rental>('car_save_booking', { p_id: r.id, p: patch, p_seen: r.updated_at })
  if (res.ok || res.clash) return res
  const now = await carRpc<Rental>('car_booking', { p_id: r.id })
  const saved = now.ok && now.data.updated_at !== r.updated_at && Object.entries(patch).every(([k, v]) => sameValue(k, now.data[k as keyof Rental], v))
  return saved ? now : res
}
