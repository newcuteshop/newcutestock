// ===== รายงานร้านเช่ารถ: จัดผลของ car_report + car_money เป็นตัวเลขที่หน้าจอใช้ (ไม่แตะฐานข้อมูล) =====
import { addMonths, monthFirstDay, monthLabel } from '@/components/rental/calendar/dates'
import { effectOf, type MoneyData } from '@/components/cars/money/moneySum'
import type { CarBar } from '@/components/cars/kit/CarBarChart'
import { CAR_EXPENSE_LABEL, carTitle, incomeOf, type Car, type CarExpenseCat, type CarReport } from '@/lib/cars'
import { num, round2, sumBy } from '@/lib/money'

export interface ReportData { report: CarReport; money: MoneyData }
export function parseCarReport(raw: unknown): CarReport {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<CarReport>
  const list = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : [])
  return { income: list(o.income), expense: list(o.expense), usage: list(o.usage), customers: list(o.customers), sources: list(o.sources), held_now: num(o.held_now), files: num(o.files) }
}

export const VAT_LIMIT = 1_800_000
/** รายได้ของช่วงนี้ใกล้/เกินเกณฑ์จด VAT ; ช่วงที่เลือกได้ไม่เกิน 1 ปี ยอดของช่วงสั้นที่ถึงเกณฑ์ก็แปลว่าทั้งปีถึงแน่ */
export function vatWarning(income: number, vat: boolean): 'near' | 'over' | null {
  if (vat || income < VAT_LIMIT * 0.8) return null
  return income > VAT_LIMIT ? 'over' : 'near'
}

const SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
export interface MonthRow extends CarBar { expense: number; wht: number }
export interface CarRow { id: string; title: string; trips: number; days: number; pct: number | null; income: number; expense: number }

const HOUR = 3600_000
/** ชั่วโมงที่รถคันนี้พร้อมให้เช่าในช่วง [a, z) ; ไม่รู้ (รถเลิกใช้/ลบแล้ว/ช่วงยังมาไม่ถึง) = null */
function openHours(c: Car | undefined, used: number, a: number, z: number): number | null {
  if (!c || c.status === 'off' || z <= a) return null
  const since = Math.min(z, Math.max(a, Date.parse(c.created_at) || a))
  const hours = (z - since) / HOUR
  // ลงใบเช่าย้อนหลังก่อนวันที่เพิ่มรถในระบบ = รถมีอยู่ก่อนแล้ว คิดเต็มช่วง
  return hours > 0 && used <= hours ? hours : (z - a) / HOUR
}

export function buildReport({ report: r, money }: ReportData, cars: readonly Car[], from: string, to: string, now: number) {
  const a = Date.parse(`${from}T00:00:00+07:00`), z = Math.min(Date.parse(`${to}T00:00:00+07:00`) + 24 * HOUR, now)
  const income = sumBy(r.income, x => incomeOf(x.kind, num(x.amount))), expense = sumBy(r.expense, x => x.amount)

  // เดือนที่ยังมาไม่ถึงและไม่มียอด ไม่ต้องแสดง
  const thisMonth = new Date(now + 7 * HOUR).toISOString().slice(0, 7)
  const last = [thisMonth, ...r.income.map(x => x.m), ...r.expense.map(x => x.m)].sort().pop() ?? thisMonth
  const end = to.slice(0, 7) < last ? to.slice(0, 7) : last
  const months: MonthRow[] = []
  for (let m = from.slice(0, 7); m === from.slice(0, 7) || m <= end; m = addMonths(m, 1)) {
    const y = Number(m.slice(0, 4)) + 543
    months.push({
      key: m, label: `${SHORT[Number(m.slice(5)) - 1]} ${String(y).slice(2)}`, title: monthLabel(m),
      income: sumBy(r.income.filter(x => x.m === m), x => incomeOf(x.kind, num(x.amount))),
      expense: sumBy(r.expense.filter(x => x.m === m), x => x.amount),
      wht: sumBy(money.payments.filter(p => p.method === 'wht' && p.paid_on.startsWith(m)), p => effectOf(p).income),
    })
  }

  // รถทุกคันที่ยังใช้อยู่ + คันที่มียอดในช่วงนี้
  const ids = Array.from(new Set([...cars.filter(c => c.status !== 'off').map(c => c.id), ...r.income.map(x => x.car_id), ...r.usage.map(x => x.car_id), ...r.expense.flatMap(x => x.car_id ?? [])]))
  let used = 0, open = 0
  const rows: CarRow[] = ids.map(id => {
    const car = cars.find(c => c.id === id), u = r.usage.find(x => x.car_id === id), hours = num(u?.hours)
    const avail = openHours(car, hours, a, z)
    if (avail !== null) { used += hours; open += avail }
    return {
      id, title: car ? carTitle(car) : 'รถที่ลบแล้ว', trips: num(u?.trips), days: Math.round((hours / 24) * 10) / 10,
      pct: avail === null ? null : Math.min(100, (hours / avail) * 100),
      income: sumBy(r.income.filter(x => x.car_id === id), x => incomeOf(x.kind, num(x.amount))),
      expense: sumBy(r.expense.filter(x => x.car_id === id), x => x.amount),
    }
  })
  const cats = (Object.keys(CAR_EXPENSE_LABEL) as CarExpenseCat[])
    .map(cat => ({ cat, label: CAR_EXPENSE_LABEL[cat], amount: sumBy(r.expense.filter(x => x.cat === cat), x => x.amount) }))
    .filter(x => x.amount > 0).sort((x, y) => y.amount - x.amount)
  return {
    income, expense, profit: round2(income - expense), months, cars: rows, cats,
    wht: sumBy(months, m => m.wht),
    shared: sumBy(r.expense.filter(x => !x.car_id), x => x.amount),
    trips: r.usage.reduce((n, x) => n + num(x.trips), 0),
    usedPct: open > 0 ? Math.min(100, (used / open) * 100) : null, // รวมทุกคันที่รู้
    customers: r.customers.filter(c => num(c.amount) > 0).slice(0, 10),
    sources: r.sources.map(s => ({ label: s.source.trim() || 'ไม่ได้ระบุ', trips: num(s.trips) })),
    sourceTrips: r.sources.reduce((n, s) => n + num(s.trips), 0),
  }
}

/** ขนาดไฟล์: 1.5 MB / 2.35 GB */
export function fileSize(bytes: number): string {
  const mb = bytes / 1024 / 1024
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`
}
