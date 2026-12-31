// ประวัติใบเช่าเป็นภาษาคน (car_logs.what / data จากฐานข้อมูล)
import { SIGNED_BY_LINK } from '@/components/cars/link/linkModel'
import { baht } from '@/lib/format'
import { num } from '@/lib/money'
import { pairText, placeDoc, readPlace } from '@/lib/carsPlace'
import { CAR_PAY_KIND_LABEL, CAR_PAY_METHOD_LABEL, carTitle, carWhen, parseMoneyLines, type Car, type CarLog, type CarPayKind, type CarPayMethod } from '@/lib/cars'

const FIELD: Readonly<Record<string, string>> = {
  car_id: 'รถ', customer_id: 'ลูกค้า', start_at: 'เวลารับรถ', end_at: 'เวลาคืนรถ', days: 'จำนวนวัน', day_price: 'ราคาต่อวัน', discount: 'ส่วนลด', extras: 'บริการเสริม',
  charges: 'ค่าใช้จ่ายเพิ่ม', deposit: 'เงินประกัน', km_per_day: 'ระยะทางต่อวัน', over_km_fee: 'ค่ากิโลเมตรเกิน', late_fee_hour: 'ค่าคืนช้าต่อชั่วโมง', deductible: 'ค่าเสียหายส่วนแรก',
  pickup_place: 'จุดรับรถ', return_place: 'จุดคืนรถ', dest: 'จุดหมาย', drivers: 'ผู้ขับเพิ่ม', source: 'รู้จักร้านจาก', note: 'โน้ต', hold_until: 'ล็อกคิวถึง', send_by: 'คนส่งรถ', take_by: 'คนรับรถคืน',
}
const MONEY = ['day_price', 'discount', 'deposit', 'over_km_fee', 'late_fee_hour', 'deductible']
const MOVE: Readonly<Record<string, string>> = {
  'hold>booked': 'ยืนยันการจอง', 'hold>out': 'ส่งรถให้ลูกค้า', 'booked>out': 'ส่งรถให้ลูกค้า', 'out>done': 'รับรถคืน', 'hold>cancelled': 'ยกเลิกใบเช่า', 'booked>cancelled': 'ยกเลิกใบเช่า',
  'out>booked': 'ย้อนกลับเป็นจองแล้ว', 'done>out': 'ย้อนกลับเป็นกำลังเช่า', 'cancelled>booked': 'กู้คืนใบที่ยกเลิก',
}
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

function value(key: string, v: unknown, cars: readonly Car[]): string {
  if (key === 'extras' || key === 'charges') return parseMoneyLines(v).map(l => `${l.name} ${baht(l.amount)}`).join(', ') || 'ไม่มี'
  if (key === 'drivers') return (Array.isArray(v) ? v : []).map(d => String(obj(d).name ?? '')).filter(Boolean).join(', ') || 'ไม่มี'
  if (key === 'car_id') return carTitle(cars.find(c => c.id === v))
  if (key === 'km_per_day') return v ? `${num(v).toLocaleString('en-US')} กม.` : 'ไม่จำกัด'
  if (key === 'days') return `${num(v)} วัน`
  if (MONEY.includes(key)) return baht(num(v))
  if (key.endsWith('_at') || key === 'hold_until') return carWhen(v as string | null, true)
  if (key === 'pickup_place' || key === 'return_place') { const p = readPlace(String(v ?? '')); return p.name && p.url ? `${p.name} (${p.at ? `หมุด ${pairText(p.at)}` : p.url})` : placeDoc(String(v ?? '')) || 'ว่าง' }
  return String(v ?? '').trim() || 'ว่าง'
}

/** by_name ที่ฐานข้อมูลใส่ให้เมื่อลูกค้าทำเองจากลิงก์ (ไม่ใช่ชื่อพนักงาน) */
const BY_LINK = ['ลูกค้า', SIGNED_BY_LINK]
export interface LogView { title: string; lines: string[]; warn: boolean; by: string }
export function logView(log: CarLog, cars: readonly Car[]): LogView {
  const d = obj(log.data), [head, kind] = log.what.split(':')
  const lines: string[] = []
  let title = /[ก-๙]/.test(log.what) ? log.what : 'บันทึกรายการ'
  if (log.what === 'create') title = 'เปิดใบเช่า'
  else if (log.what === 'sign') title = log.by_name === SIGNED_BY_LINK ? 'ลูกค้าอ่านและเซ็นสัญญาผ่านลิงก์' : 'ลูกค้าเซ็นสัญญา'
  else if (log.what === 'edit' || log.what === 'charges') {
    title = log.what === 'edit' ? 'แก้ไขใบเช่า' : 'แก้ค่าใช้จ่ายเพิ่ม'
    for (const [k, pair] of Object.entries(d)) {
      // ชื่อลูกค้าเดิมไม่ได้เก็บไว้ในประวัติ (มีแต่รหัส)
      if (k === 'customer_id') lines.push('เปลี่ยนลูกค้า')
      else if (Array.isArray(pair)) lines.push(`${FIELD[k] ?? k}: ${value(k, pair[0], cars)} → ${value(k, pair[1], cars)}`)
    }
  } else if (head === 'pay' || head === 'void') {
    title = `${head === 'void' ? 'ยกเลิกรายการ' : ''}${CAR_PAY_KIND_LABEL[kind as CarPayKind] ?? 'รายการเงิน'} ${baht(num(d.amount))}`
    if (head === 'pay' && kind !== 'deposit_use') lines.push(CAR_PAY_METHOD_LABEL[d.method as CarPayMethod] ?? '')
  } else if (log.what.includes('>')) {
    title = MOVE[log.what] ?? 'เปลี่ยนสถานะ'
    if (d.at) lines.push(`เวลา ${carWhen(String(d.at), true)}`)
    if (typeof d.odo === 'number') lines.push(`เลขไมล์ ${d.odo.toLocaleString('en-US')} กม.`)
  }
  const skip = skipOf(log)
  if (skip) lines.push(`ข้ามขั้นตอน: ${skip.steps}`, `เหตุผลที่ข้าม: ${skip.reason}`)
  if (d.reason) lines.push(`เหตุผล: ${String(d.reason)}`)
  return { title, lines: lines.filter(Boolean), warn: !!skip || head === 'void' || log.what.endsWith('>cancelled'), by: BY_LINK.includes(log.by_name) ? '' : log.by_name }
}

/** ขั้นตอนส่ง/รับรถที่ผู้จัดการข้าม: ฐานข้อมูลเก็บเป็น 'รูปรถ, ลายเซ็นลูกค้า - เหตุผล' */
export function skipOf(log: CarLog): { steps: string; reason: string } | null {
  const s = obj(log.data).skip
  if (typeof s !== 'string' || !s) return null
  const i = s.indexOf(' - ')
  return i < 0 ? { steps: s, reason: '-' } : { steps: s.slice(0, i), reason: s.slice(i + 3) }
}
