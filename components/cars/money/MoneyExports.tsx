'use client'
// ปุ่มส่งออกรายการเงิน/ค่าใช้จ่ายให้นักบัญชี (ผู้จัดการ) — ดึงใหม่ทุกครั้ง แล้วเทียบยอดในไฟล์กับยอดบนหน้าจอ
import { useRef } from 'react'
import CarExportButton, { type Col } from '@/components/cars/kit/CarExportButton'
import { CAR_EXPENSE_LABEL, CAR_PAY_KIND_LABEL, CAR_PAY_METHOD_LABEL, carTitle, type Car, type CarExpense, type CarPayment } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { excelTextCell } from '@/lib/csvCore'
import { baht, formatThaiDate, formatThaiDateTime } from '@/lib/format'
import { num, sameMoney } from '@/lib/money'
import { effectOf, moneySum, parseMoney } from './moneySum'

type Result = { ok: boolean; text: string }
const voidCols = [
  { header: 'ผู้บันทึก', cell: r => r.by_name },
  { header: 'บันทึกเมื่อ', cell: r => formatThaiDateTime(r.created_at) },
  { header: 'มีรูปบิล/สลิป', cell: r => (r.slip ? 'มี' : 'ไม่มี') },
  { header: 'สถานะ', cell: r => (r.void_at ? 'ยกเลิกแล้ว' : 'ปกติ') },
  { header: 'เหตุผลที่ยกเลิก', cell: r => r.void_reason },
] satisfies Col<CarPayment | CarExpense>[]

export function paymentCols(cars: readonly Car[]): readonly Col<CarPayment>[] {
  return [
    { header: 'วันที่เงินเข้า-ออก', cell: p => formatThaiDate(p.paid_on) },
    { header: 'เลขที่ใบเช่า', cell: p => excelTextCell(p.code) },
    { header: 'ลูกค้า', cell: p => p.name },
    { header: 'รถ', cell: p => carTitle(cars.find(c => c.id === p.car_id)) },
    { header: 'รายการ', cell: p => CAR_PAY_KIND_LABEL[p.kind] },
    { header: 'วิธีจ่าย', cell: p => (p.kind === 'deposit_use' ? '' : CAR_PAY_METHOD_LABEL[p.method]) },
    { header: 'จำนวนเงิน', cell: p => num(p.amount) },
    { header: 'เงินเข้า(+)/ออก(-) จริง', cell: p => effectOf(p).cash },
    { header: 'นับเป็นรายได้', cell: p => effectOf(p).income },
    { header: 'หัก ณ ที่จ่าย', cell: p => (p.method === 'wht' ? effectOf(p).income : 0) },
    { header: 'เงินประกันที่ถือ เพิ่ม(+)/ลด(-)', cell: p => effectOf(p).held },
    { header: 'หมายเหตุ', cell: p => p.note },
    ...voidCols,
  ]
}
export function expenseCols(cars: readonly Car[]): readonly Col<CarExpense>[] {
  return [
    { header: 'วันที่จ่าย', cell: e => formatThaiDate(e.day) },
    { header: 'ประเภท', cell: e => CAR_EXPENSE_LABEL[e.cat] },
    { header: 'รถ', cell: e => (e.car_id ? carTitle(cars.find(c => c.id === e.car_id)) : 'ส่วนกลางของร้าน') },
    { header: 'จ่ายให้', cell: e => e.vendor },
    { header: 'จำนวนเงิน', cell: e => num(e.amount) },
    { header: 'นับเป็นรายจ่าย', cell: e => (e.void_at ? 0 : num(e.amount)) },
    { header: 'หมายเหตุ', cell: e => e.note },
    ...voidCols,
  ]
}

/** เทียบยอดในไฟล์กับหน้าจอ */
export function checkText(name: string, file: number, screen: number): string {
  return `${name}รวม ${baht(file)} ${sameMoney(file, screen) ? 'ตรงกับหน้าจอ' : `(หน้าจอเดิม ${baht(screen)} มีคนแก้รายการหลังเปิดหน้านี้ จึงโหลดยอดล่าสุดให้แล้ว)`}`
}

export default function MoneyExports({ from, to, cars, income, expense, disabled, onResult, onStale }: {
  from: string; to: string; cars: readonly Car[]
  income?: number  // ยอดบนหน้าจอ ; ไม่ส่ง = ไม่มีปุ่มนั้น
  expense?: number
  disabled?: boolean
  onResult(r: Result): void
  onStale(): void  // ยอดในไฟล์ไม่ตรงกับหน้าจอ = หน้าจอเก่า ให้โหลดใหม่
}) {
  const check = useRef('')
  const load = async () => {
    const res = await carRpc('car_money', { p_from: from, p_to: to })
    if (!res.ok) throw new Error(res.error)
    return parseMoney(res.data)
  }
  const compare = (name: string, file: number, screen: number) => {
    check.current = checkText(name, file, screen)
    if (!sameMoney(file, screen)) onStale()
  }
  const done = (r: Result) => onResult(r.ok ? { ok: true, text: `${r.text} · ${check.current}` } : r)
  return (
    <>
      {income !== undefined && (
        <CarExportButton label="รายการเงิน (Excel)" filename={`car-payments-${from}-${to}.csv`} cols={paymentCols(cars)} disabled={disabled} onResult={done}
          load={async () => { const d = await load(); compare('รายได้', moneySum(d).income, income); return d.payments }} />
      )}
      {expense !== undefined && (
        <CarExportButton label="ค่าใช้จ่าย (Excel)" filename={`car-expenses-${from}-${to}.csv`} cols={expenseCols(cars)} disabled={disabled} onResult={done}
          load={async () => { const d = await load(); compare('ค่าใช้จ่าย', moneySum(d).expense, expense); return d.expenses }} />
      )}
    </>
  )
}
