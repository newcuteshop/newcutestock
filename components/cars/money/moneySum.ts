// ===== การเงินร้านเช่ารถ: รวมยอดจากรายการเงิน (car_money) — ใช้ทั้งหน้าการเงิน รายงาน และไฟล์ส่งออก =====
// ไม่มี 'use client' และไม่แตะฐานข้อมูล ; วันของทุกยอด = วันที่เงินเข้า-ออกจริง (paid_on / day)
import { reportRangeProblem } from '@/components/wedding/money/reportRange'
import { incomeOf, type CarExpense, type CarPayMethod, type CarPayment } from '@/lib/cars'
import { num, round2, sumBy } from '@/lib/money'

export interface MoneyData { payments: CarPayment[]; expenses: CarExpense[] }
export interface DayRange { from: string; to: string }

export function parseMoney(raw: unknown): MoneyData {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<MoneyData>
  return { payments: Array.isArray(o.payments) ? o.payments : [], expenses: Array.isArray(o.expenses) ? o.expenses : [] }
}

/** ช่วงวันจากลิงก์ (?day= หรือ ?from=&to=) ; ใช้ไม่ได้ = ค่าเริ่มต้น */
export function rangeFromQuery(q: Record<string, string | string[] | undefined> | undefined, fallback: DayRange): DayRange {
  const pick = (k: string) => { const v = q?.[k]; return typeof v === 'string' ? v.trim() : '' }
  const from = pick('from') || pick('day'), to = pick('to') || pick('day')
  return reportRangeProblem(from, to) === null ? { from, to } : fallback
}

/** ช่วงของหน้าการเงิน: พนักงานดูได้ทีละวัน ; วันล่วงหน้า = วันนี้ (ใช้ทั้งเซิร์ฟเวอร์และตอนย้อนกลับมา) */
export function moneyRange(q: Record<string, string | string[] | undefined> | undefined, today: string, manager: boolean): DayRange {
  const now = { from: today, to: today }, asked = rangeFromQuery(q, now)
  return asked.from > today || (!manager && asked.from !== asked.to) ? now : asked
}

/** ผลของรายการเงิน 1 รายการ: cash = เงินเข้า(+)/ออก(-) จริง · income = รายได้ · held = เงินประกันที่ถือ เพิ่ม/ลด ; ยกเลิกแล้ว = 0 ทั้งหมด */
export function effectOf(p: CarPayment): { cash: number; income: number; held: number } {
  if (p.void_at) return { cash: 0, income: 0, held: 0 }
  const n = num(p.amount)
  // หัก ณ ที่จ่าย และหักจากเงินประกัน ไม่มีเงินเข้าใหม่
  const moves = p.method !== 'wht' && p.kind !== 'deposit_use'
  return {
    cash: !moves ? 0 : p.kind === 'refund' || p.kind === 'deposit_out' ? -n : n,
    income: incomeOf(p.kind, n),
    held: p.kind === 'deposit_in' ? n : p.kind === 'deposit_out' || p.kind === 'deposit_use' ? -n : 0,
  }
}

export interface MethodSum { method: CarPayMethod; count: number; in: number; out: number; net: number }
export function moneySum({ payments, expenses }: MoneyData) {
  const live = payments.filter(p => !p.void_at)
  const real = live.filter(p => effectOf(p).cash !== 0)
  const sum = (rows: readonly CarPayment[], ...kinds: string[]) => sumBy(rows.filter(p => kinds.includes(p.kind)), p => p.amount)
  const methods: MethodSum[] = (['transfer', 'cash', 'card', 'other'] as const).map(method => {
    const rows = real.filter(p => p.method === method)
    const a = sum(rows, 'rent', 'deposit_in'), b = sum(rows, 'refund', 'deposit_out')
    return { method, count: rows.length, in: a, out: b, net: round2(a - b) }
  })
  return {
    methods,
    in: sumBy(methods, m => m.in),
    out: sumBy(methods, m => m.out),
    // รายได้ = rentIn + wht + used - refund
    income: sumBy(live, p => effectOf(p).income),
    rentIn: sum(real, 'rent'),
    refund: sum(real, 'refund'),
    wht: sumBy(live.filter(p => p.method === 'wht'), p => effectOf(p).income),
    used: sum(live, 'deposit_use'),
    depIn: sum(live, 'deposit_in'),
    depOut: sum(live, 'deposit_out'),
    expense: sumBy(expenses.filter(e => !e.void_at), e => e.amount),
  }
}

/** ยอดรายวัน (ใหม่ → เก่า) เฉพาะวันที่มีรายการ */
export function moneyDays(d: MoneyData): { day: string; cash: number; income: number; expense: number }[] {
  const days = Array.from(new Set([...d.payments.filter(p => !p.void_at).map(p => p.paid_on), ...d.expenses.filter(e => !e.void_at).map(e => e.day)]))
  return days.sort((a, b) => (a < b ? 1 : -1)).map(day => {
    const pays = d.payments.filter(p => p.paid_on === day)
    return {
      day,
      cash: sumBy(pays, p => effectOf(p).cash),
      income: sumBy(pays, p => effectOf(p).income),
      expense: sumBy(d.expenses.filter(e => e.day === day && !e.void_at), e => e.amount),
    }
  })
}
