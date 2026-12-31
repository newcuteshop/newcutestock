// ปฏิทินรถ: คิดว่าแต่ละวันรถคันไหนว่างช่วงไหน + งานออก/คืนรถของวัน (ใช้ร่วมกับหน้าภาพรวม) — ไม่แตะฐานข้อมูล
import { carWhen, dayPriceFor, findClash, occupiedRange, rentDays, rentalFlag, rentalTotal, toBkkParts, type Car, type CarBlock, type CarSettings, type RentalRow } from '@/lib/cars'
import { addDaysToKey, daysBetweenKeys } from '@/lib/format'
import { weekdayDayLabel } from '@/components/rental/calendar/dates'

export interface CalData { now: string; rows: RentalRow[]; blocks: CarBlock[] }
export function parseCal(raw: unknown): CalData {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<CalData>
  return { now: typeof o.now === 'string' ? o.now : '', rows: Array.isArray(o.rows) ? o.rows : [], blocks: Array.isArray(o.blocks) ? o.blocks : [] }
}

export const timeOf = (at: string | number) => toBkkParts(at).time
/** เวลาเริ่ม-จบของวันตามเวลาไทย (มิลลิวินาที) */
export function dayBounds(day: string): [number, number] {
  const a = Date.parse(`${day}T00:00:00+07:00`)
  return [a, a + 86_400_000]
}
/** ครึ่งชั่วโมงถัดไปตามเวลาไทย */
export const nextHalf = (ms: number): { day: string; time: string } => toBkkParts(Math.ceil(ms / 1_800_000) * 1_800_000)
/** วันเวลารับที่ใส่ให้ก่อน: 10:00 ของวันนั้น ; วันนี้เลย 10:00 แล้ว = ครึ่งชั่วโมงถัดไป */
export function firstPickup(day: string, now: number): { day: string; time: string } {
  const n = nextHalf(now)
  return n.day > day || (n.day === day && n.time > '10:00') ? n : { day, time: '10:00' }
}
export const newRentalHref = (car: string, from: string, to?: string, fromTime?: string, toTime?: string) =>
  `/cars/rentals/new?car=${car}&from=${from}${to ? `&to=${to}` : ''}${fromTime ? `&from_time=${fromTime}` : ''}${toTime ? `&to_time=${toTime}` : ''}`

/** งานรถออก/รถคืนของวันนั้น เรียงตามเวลา (งานที่ทำแล้วใช้เวลาจริง) */
export interface CarEvent { key: string; kind: 'out' | 'in'; at: number; done: boolean; row: RentalRow; place: string; staff: string }
export function eventsOf(rows: readonly RentalRow[], day: string): CarEvent[] {
  const list: CarEvent[] = []
  for (const row of rows) {
    if (row.status === 'cancelled') continue
    const out = row.out_at ?? row.start_at, back = row.in_at ?? row.end_at
    if (toBkkParts(out).day === day) list.push({ key: `${row.id}-out`, kind: 'out', at: Date.parse(out), done: row.out_at !== null, row, place: row.pickup_place, staff: row.send_by })
    // ยังไม่ได้มัดจำ = ยังไม่แน่ว่าจะเช่า จึงยังไม่นับงานรับคืน
    if (row.status !== 'hold' && toBkkParts(back).day === day) list.push({ key: `${row.id}-in`, kind: 'in', at: Date.parse(back), done: row.in_at !== null, row, place: row.return_place, staff: row.take_by })
  }
  return list.sort((a, b) => a.at - b.at)
}

export interface DayItem { key: string; from: number; to: number; row?: RentalRow; block?: CarBlock }
export interface CarDay {
  items: DayItem[]
  gaps: [number, number][] // ช่วงว่างที่เหลือของวัน (ครึ่งชั่วโมงขึ้นไป ไม่นับเวลาที่ผ่านไปแล้ว)
  open: boolean            // ว่างถึงสิ้นวัน = เริ่มเช่าวันนั้นได้
}
export function carDay(carId: string, day: string, rows: readonly RentalRow[], blocks: readonly CarBlock[], now: number): CarDay {
  const [a, z] = dayBounds(day), tonight = dayBounds(toBkkParts(now).day)[1]
  const items: DayItem[] = blocks.filter(b => b.car_id === carId).map(b => ({ key: b.id, from: Date.parse(b.start_at), to: Date.parse(b.end_at), block: b }))
  for (const row of rows) {
    const x = row.car_id === carId ? occupiedRange(row, now) : null
    // เลยกำหนดแล้วยังไม่คืน = วันนี้ยังไม่มีรถให้เช่า (ฐานข้อมูลกันไว้แค่ถึงตอนนี้)
    if (x) items.push({ key: row.id, from: x[0], to: rentalFlag(row, now) === 'overdue' ? Math.max(x[1], tonight) : x[1], row })
  }
  const list = items.filter(i => i.from < z && i.to > a).sort((p, q) => p.from - q.from)
  const gaps: [number, number][] = []
  let t = Math.max(a, Math.min(now, z))
  for (const i of [...list, { from: z, to: z }]) {
    if (i.from - t >= 1_800_000) gaps.push([t, i.from])
    t = Math.max(t, i.to)
  }
  return { items: list, gaps, open: gaps.length > 0 && gaps[gaps.length - 1][1] === z }
}
/** เวลารับที่ว่างจริงของวันนั้น: 10:00 ถ้าว่าง ไม่งั้นครึ่งชั่วโมงแรกของช่วงว่างสุดท้าย */
export function gapTime(d: CarDay, day: string): string {
  const ten = dayBounds(day)[0] + 36_000_000, last = d.gaps[d.gaps.length - 1]
  if (!last || d.gaps.some(([s, e]) => s <= ten && ten < e)) return '10:00'
  return nextHalf(last[1] <= ten ? Math.max(last[0], last[1] - 7_200_000) : last[0]).time
}
/** ทุกอย่างของวันนั้นรวมทุกคัน (ช่องวันในปฏิทินเดือน) */
export interface DayEntry extends DayItem { car: Car; first: string; last: string } // วันที่รับรถ / วันที่คืนรถ
export interface DaySum { list: DayEntry[]; ready: number; free: Car[] } // ready = คันที่ให้เช่าได้ ; free = เริ่มเช่าวันนั้นได้
export function daySum(cars: readonly Car[], day: string, rows: readonly RentalRow[], blocks: readonly CarBlock[], now: number): DaySum {
  const sum: DaySum = { list: [], ready: 0, free: [] }
  for (const car of cars) {
    const d = carDay(car.id, day, rows, blocks, now)
    for (const i of d.items) sum.list.push({ ...i, car, first: toBkkParts(i.from).day, last: toBkkParts(i.to - 1).day })
    if (car.status !== 'ready') continue
    sum.ready++
    if (d.open) sum.free.push(car)
  }
  // ช่องวันแสดงได้ไม่กี่บรรทัด : เลยกำหนดคืน แล้วงานรับ-คืนของวันนั้นตามเวลา มาก่อนรถที่อยู่กลางช่วงเช่า
  const rank = (e: DayEntry) => (!e.row ? 2 : lateOn(e, day, now) ? 0 : e.first === day || e.last === day ? 1 : 2)
  const at = (e: DayEntry) => (e.first !== day && e.last === day ? e.to : e.from)
  sum.list.sort((a, b) => rank(a) - rank(b) || at(a) - at(b))
  return sum
}
/** เลยกำหนดคืน นับตั้งแต่วันที่ต้องคืน (วันก่อนหน้านั้นยังเป็นช่วงเช่าปกติ) */
export const lateOn = (e: DayEntry, day: string, now: number) => !!e.row && rentalFlag(e.row, now) === 'overdue' && day >= toBkkParts(e.row.end_at).day
/** ข้อความสั้นในช่องวัน: "รับ 10:00 ชื่อ" / "คืน 14:00 ชื่อ" / ชื่ออย่างเดียวเมื่ออยู่กลางช่วงเช่า */
export function itemShort(e: DayEntry, day: string, now: number): string {
  if (!e.row) return `งดให้เช่า${e.block?.reason ? ` ${e.block.reason}` : ''}`
  if (lateOn(e, day, now)) return `เลยกำหนดคืน ${e.row.name}`
  return `${e.first === day ? `รับ ${timeOf(e.from)} ` : e.last === day ? `คืน ${timeOf(e.to)} ` : ''}${e.row.name}`
}
export function gapText(d: CarDay, day: string): string {
  const [a, z] = dayBounds(day)
  if (d.gaps.length === 0) return 'ไม่ว่าง'
  return `ว่าง${d.gaps.map(([s, e]) => (s === a && e === z ? 'ทั้งวัน' : e === z ? `ตั้งแต่ ${timeOf(s)}` : s === a ? `ถึง ${timeOf(e)}` : ` ${timeOf(s)} ถึง ${timeOf(e)}`)).join(' และ ')}`
}
/** ใบเช่านี้ทำอะไรในวันนั้น: รับรถ 10:00 / คืนรถ 14:00 / ทั้งวัน */
export function itemText(i: DayItem, day: string, now: number): string {
  const [a, z] = dayBounds(day)
  if (i.row && rentalFlag(i.row, now) === 'overdue') return `เลยกำหนดคืน ${carWhen(i.row.end_at, true)}`
  if (i.from >= a && i.to <= z) return `${timeOf(i.from)} ถึง ${timeOf(i.to)}`
  return i.from >= a ? `รับรถ ${timeOf(i.from)}` : i.to <= z ? `คืนรถ ${timeOf(i.to)}` : `ทั้งวัน ถึง ${carWhen(new Date(i.to).toISOString(), true)}`
}

/** งดทั้งวัน = เที่ยงคืนถึงเที่ยงคืน → วันสุดท้ายที่งด ; ระบุเวลาเอง → null */
export function wholeDays(b: Pick<CarBlock, 'start_at' | 'end_at'>): { from: string; to: string } | null {
  const s = toBkkParts(b.start_at), e = toBkkParts(b.end_at)
  return s.time === '00:00' && e.time === '00:00' ? { from: s.day, to: addDaysToKey(e.day, -1) } : null
}
export function blockWhen(b: Pick<CarBlock, 'start_at' | 'end_at'>): string {
  const w = wholeDays(b)
  if (!w) return `${carWhen(b.start_at, true)} ถึง ${toBkkParts(b.start_at).day === toBkkParts(b.end_at).day ? timeOf(b.end_at) : carWhen(b.end_at, true)}`
  return w.from === w.to ? `${weekdayDayLabel(w.from)} ทั้งวัน` : `${weekdayDayLabel(w.from)} ถึง ${weekdayDayLabel(w.to)} ทั้งวัน`
}

export interface FreeCar { car: Car; days: number; price: number; total: number; no: string; warn: string }
/** หารถว่าง: no = เหตุผลที่ไม่ว่าง ('' = ว่าง) ; warn = ว่างแต่ควรรู้ก่อนรับจอง ; คันที่ว่างอยู่บนสุด */
export function findFree(cars: readonly Car[], cal: CalData, startIso: string, endIso: string, now: number, s: Pick<CarSettings, 'grace_hours' | 'buffer_hours'>): FreeCar[] {
  const from = Date.parse(startIso), to = Date.parse(endIso), pad = s.buffer_hours * 3600_000
  const days = rentDays(startIso, endIso, s.grace_hours)
  return cars.filter(c => c.status !== 'off').map(car => {
    const price = dayPriceFor(car.rates, days)
    const hit = findClash(car.id, from, to, cal.rows, cal.blocks, now)
    const near = hit ? null : findClash(car.id, from - pad, to + pad, cal.rows, cal.blocks, now)
    const late = cal.rows.find(r => r.car_id === car.id && rentalFlag(r, now) === 'overdue')
    const till = hit?.row ? occupiedRange(hit.row, now)?.[1] : null
    return {
      car, days, price, total: rentalTotal({ days, day_price: price, discount: 0, extras: [] }),
      no: hit?.row ? `ติดคิว ${hit.row.code} ${hit.row.name} ถึง ${carWhen(till ? new Date(till).toISOString() : hit.row.end_at, true)}`
        : hit?.block ? `งดให้เช่า ${hit.block.reason} ${blockWhen(hit.block)}`.replace(/ {2,}/g, ' ')
        : car.status === 'repair' ? 'สถานะซ่อม/งดให้เช่า เปลี่ยนได้ที่เมนูรถ' : '',
      warn: late ? `คันนี้ยังไม่ได้คืน เลยกำหนดตั้งแต่ ${carWhen(late.end_at, true)}` : near ? `มีคิวติดกัน เหลือเวลาเตรียมรถไม่ถึง ${s.buffer_hours} ชม.` : '',
    }
  }).sort((a, b) => Number(a.no !== '') - Number(b.no !== ''))
}
/** ช่วงวันที่ต้องอ่านเพื่อหารถว่าง: รวมวันนี้ด้วยถ้าไม่เกินเพดาน 100 วัน (จะได้รู้ว่าคันไหนยังไม่คืน) */
export function searchRange(from: string, to: string, today: string): { p_from: string; p_to: string } {
  const a = addDaysToKey(from, -1), z = addDaysToKey(to, 1)
  return { p_from: today < a && daysBetweenKeys(today, z) <= 100 ? today : a, p_to: z }
}
