// ข้อความพร้อมส่ง LINE ให้ลูกค้า (คัดลอกไปวางเอง ระบบไม่ได้ส่งให้)
import { baht } from '@/lib/format'
import { formatPromptPayId, isValidPromptPayId } from '@/lib/promptpay'
import { carName, carShopName, carWhen, energyRule, payAsk, rentalFlag, type Car, type CarSettings, type MoneyLine, type Rental } from '@/lib/cars'
import { SHARE_KEEP_DAYS, type CarLink } from '@/lib/carsLink'
import { placeLines } from '@/lib/carsPlace'

export type LineKind = 'confirm' | 'back' | 'due' | 'link' | 'where'
export const LINE_KIND_LABEL: Readonly<Record<LineKind, string>> = { confirm: 'ยืนยันการจอง', back: 'เตือนวันคืนรถ', due: 'แจ้งยอดค้าง', link: 'ลิงก์ลูกค้า', where: 'ขอตำแหน่ง' }
/** ลิงก์ลูกค้าที่ใส่ในข้อความ ; sign = ในลิงก์มีสัญญารอเซ็น ; fill = ให้ลูกค้ากรอกข้อมูลผู้เช่าก่อน */
export interface LineLink { url: string; sign: boolean; fill?: boolean }
/** คืนรถแล้ว ยอดค้างหักจากเงินประกันที่ร้านถืออยู่ก่อน เหลือเท่าไรจึงให้ลูกค้าโอน */
const cover = (r: Pick<Rental, 'status' | 'due' | 'held'>) => (r.status === 'done' ? Math.min(Math.max(0, r.held), Math.max(0, r.due)) : 0)
/** ข้อความที่ใช้ได้กับใบนี้ (ตัวแรก = ที่น่าจะใช้ตอนนี้) ; แบบที่มีลิงก์ใช้ได้เมื่อลูกค้าเปิดลิงก์ได้ */
export function lineKinds(r: Rental, link?: Pick<CarLink, 'open' | 'over' | 'can_share'> | null): LineKind[] {
  const all: LineKind[] = r.status === 'out' ? ['back', 'due', 'confirm'] : r.status === 'done' ? ['due'] : r.status === 'cancelled' ? [] : ['confirm', 'due']
  if (link?.open && !link.over && r.status !== 'cancelled') all.push('link', ...(link.can_share ? ['where' as const] : []))
  return all.filter(k => k !== 'due' || r.due - cover(r) > 0)
}

const line = (l: MoneyLine) => `${l.name} ${baht(l.amount)}`
function payTo(s: CarSettings): string[] {
  const rows = s.banks.filter(b => b.no.trim()).map(b => `${b.bank} ${b.no} ${b.name}`.trim())
  if (isValidPromptPayId(s.promptpay)) rows.push(`พร้อมเพย์ ${formatPromptPayId(s.promptpay)} ${s.promptpay_name}`.trim())
  return rows.length > 0 ? ['โอนเงินได้ที่', ...rows, 'โอนแล้วส่งสลิปในแชทนี้ได้เลย'] : []
}

export function lineText(kind: LineKind, r: Rental, car: Car | undefined, s: CarSettings, link?: LineLink, now = Date.now()): string {
  const shop = carShopName(s.shop_name)
  const name = `${carName(car)}${car?.plate.trim() ? ` ทะเบียน ${car.plate.trim()}` : ''}`
  const back = [`คืนรถ: ${carWhen(r.end_at)} น.`, ...placeLines(r.return_place, kind === 'confirm' && r.return_place === r.pickup_place)]
  const ask = s.phone ? `สอบถามโทร ${s.phone}` : ''
  const rule = energyRule(s, car?.fuel, r.out_info), energy = rule && `${car?.fuel === 'ev' ? 'แบตเตอรี่' : 'น้ำมัน/แบตเตอรี่'}: ${rule}`
  const costs = [
    `ค่าเช่า ${r.days} วัน วันละ ${baht(r.day_price)}`, ...r.extras.map(line), r.discount > 0 && `ส่วนลด ${baht(r.discount)}`, ...r.charges.map(line),
    `รวม ${baht(r.total)}`, r.paid > 0 && `จ่ายแล้ว ${baht(r.paid)}`, r.due > 0 && `เหลือจ่าย ${baht(r.due)}`,
  ]
  const held = r.deposit - r.held, used = cover(r)
  let blocks: (string | false)[][]
  if (kind === 'back') {
    const over = rentalFlag(r, now) === 'overdue'
    blocks = [
      [over ? `${shop} แจ้งว่าเลยกำหนดคืนรถแล้ว` : `${shop} แจ้งเตือนวันคืนรถ`, `ใบเช่า ${r.code}`],
      [`รถ: ${name}`, ...back],
      [energy, over ? 'เลยกำหนดคืนรถแล้ว กรุณาติดต่อร้านทันที' : 'ถ้าจะใช้รถต่อ แจ้งร้านก่อนถึงเวลาคืน'],
      [ask],
    ]
  } else if (kind === 'due') {
    blocks = [
      [`${shop} แจ้งยอดค้างชำระ`, `ใบเช่า ${r.code} รถ ${name}`],
      [...costs, used > 0 && `หักจากเงินประกัน ${baht(used)}`, used > 0 && `ที่ต้องโอน ${baht(r.due - used)}`],
      r.status !== 'done' && held > 0 ? [`เงินประกันที่ยังไม่ได้วาง ${baht(held)} (คืนให้เมื่อคืนรถเรียบร้อย)`, `รวมที่ต้องโอน ${baht(Math.max(0, r.due) + held)}`] : [],
      payTo(s),
      [ask],
    ]
  } else if (kind === 'link') {
    const sign = !!link?.sign, fill = !sign && !!link?.fill, pay = rentalFlag(r, now) === 'hold_expired' || !isValidPromptPayId(s.promptpay) ? null : payAsk(r, s.booking_money, now)
    blocks = [
      [sign ? `${shop} ส่งสัญญาเช่ารถให้อ่านและเซ็นชื่อ` : fill ? `${shop} ขอข้อมูลผู้เช่าเพื่อทำสัญญาเช่ารถ` : `${shop} ส่งรายละเอียดการเช่ารถ`, `ใบเช่า ${r.code}`],
      [`รถ: ${name}`, `รับรถ: ${carWhen(r.start_at)} น.`, `คืนรถ: ${carWhen(r.end_at)} น.`],
      [sign ? 'เปิดลิงก์เพื่ออ่านสัญญาและเซ็นชื่อ' : fill ? 'เปิดลิงก์เพื่อกรอกข้อมูลและส่งรูปบัตร เตรียมบัตรประชาชนและใบขับขี่ไว้ใกล้ตัว' : r.contract_ok ? 'เปิดลิงก์เพื่อดูรายละเอียดการเช่าและสัญญาที่เซ็นแล้ว' : 'เปิดลิงก์เพื่อดูรายละเอียดการเช่า', link?.url ?? ''],
      [!!pay?.now && `${pay.kind === 'book' ? 'โอนเงินจอง' : 'โอนเงินที่เหลือ'} ${baht(pay.amount)} ได้จาก QR ในลิงก์ ${r.slips ? 'โอนแล้วแนบสลิปในลิงก์เดียวกันได้เลย' : 'โอนแล้วส่งสลิปในแชตนี้'}`],
      [fill && 'ตอนกรอกข้อมูล ใช้เบอร์โทร 4 ตัวท้ายที่ให้ไว้กับร้าน', fill && 'กรอกแล้วร้านจะส่งสัญญาให้อ่านและเซ็นในลิงก์เดียวกัน', (sign || r.contract_ok) && 'ตอนเปิดสัญญา ใช้เบอร์โทร 4 ตัวท้ายที่ให้ไว้กับร้าน', sign && 'ลิงก์นี้เปิดดูรายละเอียดระหว่างเช่าได้ด้วย เก็บไว้ในแชตนี้ได้เลย'],
      [ask],
    ]
  } else if (kind === 'where') {
    blocks = [
      [`${shop} ขอดูตำแหน่งรถ`, `ใบเช่า ${r.code} รถ ${name}`],
      ['รบกวนเปิดลิงก์นี้ แล้วกดปุ่ม "แชร์ตำแหน่งให้ร้าน"', link ? `${link.url}#share` : ''], // #share = เปิดมาที่หัวข้อแชร์ตำแหน่งเลย
      [r.status === 'out' ? 'ร้านใช้ตำแหน่งเพื่อนัดรับรถคืนให้ถูกจุด และช่วยได้เร็วถ้ารถมีปัญหา' : 'ร้านใช้ตำแหน่งเพื่อนำรถไปส่งให้ถูกจุด', `มือถือส่งตำแหน่งเฉพาะตอนที่เปิดหน้านี้อยู่ และกดหยุดได้ทุกเมื่อ จุดที่ส่งไปแล้วร้านยังดูได้ และจะถูกลบเมื่อครบ ${SHARE_KEEP_DAYS} วันหลังคืนรถ`],
      [ask],
    ]
  } else {
    const first = r.status === 'hold' ? Math.min(r.due, s.booking_money) : 0
    blocks = [
      [`${shop} ${r.status === 'hold' ? 'รายละเอียดการจองรถ (รอมัดจำ)' : 'ยืนยันการจองรถ'}`, `เลขที่ ${r.code}`],
      [`ผู้เช่า: ${r.customer.name}`, `รถ: ${name}`, `รับรถ: ${carWhen(r.start_at)} น.`, ...placeLines(r.pickup_place), ...back],
      [...costs, r.deposit > 0 && `เงินประกัน ${baht(r.deposit)}${held > 0 ? '' : ' (วางแล้ว)'} คืนให้ในวันคืนรถเมื่อรถเรียบร้อย`],
      [r.km_per_day ? `ใช้รถได้วันละ ${r.km_per_day.toLocaleString('en-US')} กม. เกินคิด กม. ละ ${baht(r.over_km_fee)}` : 'ใช้รถได้ไม่จำกัดระยะทาง', energy],
      [first > 0 && `โอนมัดจำ ${baht(first)}${r.hold_until ? ` ภายใน ${carWhen(r.hold_until)} น.` : ''} เพื่อยืนยันคิว`, ...(r.due > 0 || held > 0 ? payTo(s) : [])],
      ['วันรับรถเตรียมบัตรประชาชนและใบขับขี่ตัวจริง', ask],
    ]
  }
  return blocks.map(b => b.filter(Boolean).join('\n')).filter(Boolean).join('\n\n')
}
