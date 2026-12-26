// ข้อความพร้อมส่ง LINE ให้ลูกค้า (คัดลอกไปวางเอง ระบบไม่ได้ส่งให้)
import { baht } from '@/lib/format'
import { formatPromptPayId, isValidPromptPayId } from '@/lib/promptpay'
import { carName, carWhen, DEFAULT_CAR_SHOP_NAME, type Car, type CarSettings, type MoneyLine, type Rental } from '@/lib/cars'

export type LineKind = 'confirm' | 'back' | 'due'
export const LINE_KIND_LABEL: Readonly<Record<LineKind, string>> = { confirm: 'ยืนยันการจอง', back: 'เตือนวันคืนรถ', due: 'แจ้งยอดค้าง' }
/** ข้อความที่ใช้ได้กับใบนี้ (ตัวแรก = ที่น่าจะใช้ตอนนี้) */
export function lineKinds(r: Rental): LineKind[] {
  const all: LineKind[] = r.status === 'out' ? ['back', 'due', 'confirm'] : r.status === 'done' ? ['due'] : r.status === 'cancelled' ? [] : ['confirm', 'due']
  return all.filter(k => k !== 'due' || r.due > 0)
}

const line = (l: MoneyLine) => `${l.name} ${baht(l.amount)}`
function payTo(s: CarSettings): string[] {
  const rows = s.banks.filter(b => b.no.trim()).map(b => `${b.bank} ${b.no} ${b.name}`.trim())
  if (isValidPromptPayId(s.promptpay)) rows.push(`พร้อมเพย์ ${formatPromptPayId(s.promptpay)}`)
  return rows.length > 0 ? ['โอนเงินได้ที่', ...rows, 'โอนแล้วส่งสลิปในแชทนี้ได้เลย'] : []
}

export function lineText(kind: LineKind, r: Rental, car: Car | undefined, s: CarSettings): string {
  const shop = s.shop_name || DEFAULT_CAR_SHOP_NAME
  const name = `${carName(car)}${car?.plate.trim() ? ` ทะเบียน ${car.plate.trim()}` : ''}`
  const back = [`คืนรถ: ${carWhen(r.end_at)} น.`, r.return_place && `ที่: ${r.return_place}`]
  const ask = s.phone ? `สอบถามโทร ${s.phone}` : ''
  const costs = [
    `ค่าเช่า ${r.days} วัน วันละ ${baht(r.day_price)}`, ...r.extras.map(line), r.discount > 0 && `ส่วนลด ${baht(r.discount)}`, ...r.charges.map(line),
    `รวม ${baht(r.total)}`, r.paid > 0 && `จ่ายแล้ว ${baht(r.paid)}`, r.due > 0 && `เหลือจ่าย ${baht(r.due)}`,
  ]
  const held = r.deposit - r.held
  let blocks: (string | false)[][]
  if (kind === 'back') {
    blocks = [
      [`${shop} แจ้งเตือนวันคืนรถ`, `ใบเช่า ${r.code}`],
      [`รถ: ${name}`, ...back],
      [s.energy_rule && `น้ำมัน/แบตเตอรี่: ${s.energy_rule}`, 'ถ้าจะใช้รถต่อ แจ้งร้านก่อนถึงเวลาคืน'],
      [ask],
    ]
  } else if (kind === 'due') {
    blocks = [
      [`${shop} แจ้งยอดค้างชำระ`, `ใบเช่า ${r.code} รถ ${name}`],
      costs,
      payTo(s),
      [ask],
    ]
  } else {
    const first = r.status === 'hold' ? Math.min(r.due, s.booking_money) : 0
    blocks = [
      [`${shop} ${r.status === 'hold' ? 'รายละเอียดการจองรถ (รอมัดจำ)' : 'ยืนยันการจองรถ'}`, `เลขที่ ${r.code}`],
      [`ผู้เช่า: ${r.customer.name}`, `รถ: ${name}`, `รับรถ: ${carWhen(r.start_at)} น.`, r.pickup_place && `ที่: ${r.pickup_place}`, ...back],
      [...costs, r.deposit > 0 && `เงินประกัน ${baht(r.deposit)}${held > 0 ? '' : ' (วางแล้ว)'} คืนให้ในวันคืนรถเมื่อรถเรียบร้อย`],
      [r.km_per_day ? `ใช้รถได้วันละ ${r.km_per_day.toLocaleString('en-US')} กม. เกินคิด กม. ละ ${baht(r.over_km_fee)}` : 'ใช้รถได้ไม่จำกัดระยะทาง', s.energy_rule && `น้ำมัน/แบตเตอรี่: ${s.energy_rule}`],
      [first > 0 && `โอนมัดจำ ${baht(first)}${r.hold_until ? ` ภายใน ${carWhen(r.hold_until)} น.` : ''} เพื่อยืนยันคิว`, ...(r.due > 0 || held > 0 ? payTo(s) : [])],
      ['วันรับรถเตรียมบัตรประชาชนและใบขับขี่ตัวจริง', ask],
    ]
  }
  return blocks.map(b => b.filter(Boolean).join('\n')).filter(Boolean).join('\n\n')
}
