// หน้าภาพรวมวันนี้: เรื่องที่ต้องทำตอนนี้ (ด่วนสุดก่อน) + รถที่ว่างอยู่ตอนนี้ — คิดจากข้อมูล car_home ล้วน ไม่แตะฐานข้อมูล
import { carSpan, carWhen, findClash, rentalFlag, type Car, type CarBlock, type CarHome, type RentalRow } from '@/lib/cars'
import { baht } from '@/lib/format'
import { num } from '@/lib/money'

const HOUR = 3600_000
export function parseHome(raw: unknown): CarHome {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<CarHome>
  return { ...o, now: o.now ?? '', today: o.today ?? '', rows: Array.isArray(o.rows) ? o.rows : [], blocks: Array.isArray(o.blocks) ? o.blocks : [], income_today: num(o.income_today) }
}

const RANK = ['overdue', 'slip', 'info', 'late_pickup', 'hold', 'contract', 'due', 'refund', 'deposit'] as const
export interface Todo { kind: (typeof RANK)[number]; title: string; what: string; action: string; handover?: boolean; at: string }
/** 1 ใบเช่า = 1 แถว (เรื่องด่วนสุดเป็นหัว เรื่องอื่นของใบเดียวกันต่อท้าย) */
export interface TodoRow extends Todo { row: RentalRow; more: string[] }

function todosOf(r: RentalRow, rows: readonly RentalRow[], now: number): Todo[] {
  const out: Todo[] = [], flag = rentalFlag(r, now), start = Date.parse(r.start_at)
  const soon = r.status === 'booked' && start >= now && start <= now + 48 * HOUR
  if (flag === 'overdue') {
    const next = rows.find(x => x.id !== r.id && x.car_id === r.car_id && (x.status === 'booked' || (x.status === 'hold' && rentalFlag(x, now) !== 'hold_expired')) && Date.parse(x.start_at) <= now + 24 * HOUR)
    out.push({ kind: 'overdue', title: `เลยกำหนดคืน ${carSpan(now - Date.parse(r.end_at))}`, what: next ? `คันนี้มีคิวต่อ ${carWhen(next.start_at, true)} (${next.name}) รีบโทรตามรถคืน` : 'โทรตามลูกค้า แล้วรับรถคืน', action: 'รับรถคืน', handover: true, at: r.end_at })
  }
  if (r.slip) out.push({ kind: 'slip', title: 'ลูกค้าส่งสลิปแล้ว รอตรวจ', what: r.status === 'cancelled' ? 'ใบนี้ยกเลิกแล้ว ถ้าเงินเข้าจริงต้องคืนลูกค้า' : 'ดูว่าเงินเข้าแล้วกดรับในใบเช่า', action: 'ตรวจสลิป', at: r.start_at })
  if (r.info) out.push({ kind: 'info', title: 'ลูกค้ากรอกข้อมูลแล้ว', what: r.status === 'hold' ? 'เทียบข้อมูลกับรูปบัตรว่าตรงกัน' : 'ตรวจข้อมูล แล้วส่งสัญญาให้ลูกค้าเซ็น', action: 'ตรวจข้อมูล', at: r.start_at })
  if (r.status === 'booked' && flag === 'late_pickup') out.push({ kind: 'late_pickup', title: `เลยเวลารับรถ ${carSpan(now - start)}`, what: 'โทรถามลูกค้า แล้วส่งรถ หรือยกเลิกใบนี้', action: 'ส่งรถ', handover: true, at: r.start_at })
  if (r.status === 'hold') {
    const left = r.hold_until ? Date.parse(r.hold_until) - now : Infinity
    if (flag === 'late_pickup') out.push({ kind: 'late_pickup', title: 'ถึงเวลารับรถแล้ว ยังไม่ได้รับมัดจำ', what: 'รับมัดจำก่อนส่งรถ หรือยกเลิกใบนี้', action: 'รับมัดจำ', at: r.start_at })
    else if (left < 24 * HOUR) out.push({ kind: 'hold', title: left < 0 ? 'ล็อกคิวหมดเวลาแล้ว' : `ล็อกคิวเหลืออีก ${carSpan(left)}`, what: left < 0 ? 'รับมัดจำต่อ หรือยกเลิกใบนี้' : 'ตามเงินมัดจำจากลูกค้า', action: 'รับมัดจำ', at: r.hold_until ?? r.start_at })
  }
  if (!r.contract_ok && !r.info && (soon || r.status === 'out' || (r.status === 'booked' && flag === 'late_pickup'))) {
    out.push({ kind: 'contract', title: 'ยังไม่เซ็นสัญญา', what: soon ? `เริ่มเช่าใน ${carSpan(start - now)} ให้ลูกค้าอ่านและเซ็นก่อนรับรถ` : 'ให้ลูกค้าเซ็นสัญญาฉบับล่าสุด', action: 'ไปเซ็นสัญญา', at: r.start_at })
  }
  const back = r.status === 'done' ? `คืนรถแล้ว ${carSpan(now - Date.parse(r.in_at ?? r.end_at))}` : ''
  if ((back || r.status === 'out') && r.due > 0.005) out.push({ kind: 'due', title: `ค้างชำระ ${baht(r.due)}`, what: back ? (r.held > 0.005 ? `${back} หักจากเงินประกัน ${baht(r.held)} ได้` : `${back} เก็บเงินส่วนที่เหลือ`) : 'รถออกไปแล้ว ยังเก็บเงินไม่ครบ', action: 'รับเงิน', at: r.in_at ?? r.end_at })
  if (back && r.due < -0.005) out.push({ kind: 'refund', title: `ต้องคืนเงินลูกค้า ${baht(-r.due)}`, what: back, action: 'คืนเงิน', at: r.in_at ?? r.end_at })
  if (back && r.held > 0.005) out.push({ kind: 'deposit', title: `ยังไม่คืนเงินประกัน ${baht(r.held)}`, what: back, action: 'คืนเงินประกัน', at: r.in_at ?? r.end_at })
  if (r.status === 'cancelled' && r.held > 0.005) out.push({ kind: 'deposit', title: `ยังไม่คืนเงินประกัน ${baht(r.held)}`, what: 'ใบเช่านี้ยกเลิกแล้ว คืนเงินประกันให้ลูกค้า', action: 'คืนเงินประกัน', at: r.start_at })
  return out
}
export function todoList(rows: readonly RentalRow[], now: number): TodoRow[] {
  return rows.flatMap(row => {
    const [first, ...rest] = todosOf(row, rows, now)
    return first ? [{ ...first, row, more: rest.map(t => t.title) }] : []
  }).sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || Date.parse(a.at) - Date.parse(b.at))
}

/** รถที่ให้เช่าได้เดี๋ยวนี้ + คิวถัดไป ; รถที่ยังไม่คืน (รวมคันที่เลยกำหนด) ไม่นับว่าว่าง */
export function freeNow(cars: readonly Car[], rows: readonly RentalRow[], blocks: readonly CarBlock[], now: number): { car: Car; next: RentalRow | null }[] {
  return cars.filter(c => c.status === 'ready' && !rows.some(r => r.car_id === c.id && r.status === 'out') && !findClash(c.id, now, now + 1, rows, blocks, now))
    .map(car => ({
      car,
      next: rows.filter(r => r.car_id === car.id && (r.status === 'booked' || r.status === 'hold') && rentalFlag(r, now) === null).sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))[0] ?? null,
    }))
}
