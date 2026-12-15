// ===== แท็บ "วางแผนงาน" › งบ & การจ่ายเงิน → CSV (เปิดด้วย Excel / Google Sheets) — เฉพาะผู้มีสิทธิ์ยอดเงิน =====
// - รายการจ่ายเงิน: ทุกรายการรวมที่ยกเลิก เรียงเหมือนบนจอ ; รายการที่ยกเลิก = ช่อง "ยอดเงิน (บาท)" ว่าง ยอดเดิมย้ายไปคอลัมน์สุดท้าย
//   → รวมคอลัมน์ยอดเงินแล้วได้เท่ายอด "ใช้จริง" บนจอ (แบบเดียวกับ CSV ซอง)
// - สรุปตามหมวด: ตัวเลขทุกช่องมาจาก summary ของเซิร์ฟเวอร์ตรงๆ (ไม่คำนวณใหม่) + แถวรวม + งบประมาณตั้งต้น + งบคงเหลือ
// - เงิน = '1234.50' (planMoneyCsv) ; วันที่ = พ.ศ. dd/MM/yyyy ; ชื่อไฟล์ seating-plan-payments-YYYYMMDD.csv / seating-plan-budget-YYYYMMDD.csv
import { downloadCsv, type CsvRow } from '@/lib/csvCore'
import { formatThaiDate } from '@/lib/format'
import type { SeatEvent } from '@/lib/seating'
import { csvBase } from '@/components/seating/guests/ExportMenu'
import {
  PLAN_BUDGET_MODE_LABEL, PLAN_PAY_METHOD_LABEL, PLAN_PAY_STATE_LABEL, planCategoryName, planMoneyCsv,
  type PlanCategory, type PlanMoneySummary, type PlanPayment,
} from '../contract'

export const PLAN_PAY_CSV_HEAD: CsvRow = [
  'ชื่อรายการ', 'หมวด', 'เวนเดอร์', 'ยอดเงิน (บาท)', 'วันครบกำหนด', 'สถานะ', 'วันที่จ่าย', 'วิธีจ่าย', 'หมายเหตุ', 'มีสลิป', 'มีใบเสร็จ',
  'ผู้บันทึก', 'แก้ไขล่าสุดโดย', 'เหตุผลที่ยกเลิก', 'ยอดของรายการที่ยกเลิก (บาท)',
]

export const PLAN_BUDGET_CSV_HEAD: CsvRow = [
  'หมวด', 'ซ่อน', 'ตั้งงบแบบ', 'สัดส่วน (%)', 'งบที่ตั้ง (บาท)', 'ใช้จริง (บาท)', 'ต่าง (บาท)', 'จ่ายแล้ว (บาท)', 'ยังไม่จ่าย (บาท)',
  'ค้างจ่าย (บาท)', 'จำนวนรายการ',
]

function dateCell(key: string | null): string {
  return key ? formatThaiDate(key) : ''
}

/** แถว CSV ของรายการจ่ายเงิน (แถวแรก = หัวตาราง) — rows เรียงตามที่ส่งมา (ลำดับบนจอ) */
export function planPaymentCsvRows(rows: readonly PlanPayment[], categories: readonly PlanCategory[]): CsvRow[] {
  return [PLAN_PAY_CSV_HEAD, ...rows.map((p): CsvRow => [
    p.title,
    planCategoryName(categories, p.category_id),
    p.vendor_name ?? '',
    p.cancelled ? '' : planMoneyCsv(p.amount),
    dateCell(p.due_date),
    PLAN_PAY_STATE_LABEL[p.state],
    dateCell(p.paid_date),
    p.paid_method ? PLAN_PAY_METHOD_LABEL[p.paid_method] : '',
    p.note ?? '',
    p.slip_path ? 'มี' : '',
    p.receipt_path ? 'มี' : '',
    p.created_by_name ?? '',
    p.updated_by_name ?? '',
    p.cancel_reason ?? '',
    p.cancelled ? planMoneyCsv(p.amount) : '',
  ])]
}

/** แถว CSV ของสรุปงบตามหมวด (ตัวเลขจาก summary.money ตรงๆ) */
export function planBudgetCsvRows(money: PlanMoneySummary, categories: readonly PlanCategory[]): CsvRow[] {
  const byId = new Map(categories.map(c => [c.id, c]))
  const rows: CsvRow[] = [PLAN_BUDGET_CSV_HEAD]
  for (const r of money.by_category) {
    const c = r.category_id ? byId.get(r.category_id) ?? null : null
    const mode = c?.budget_mode ?? null
    rows.push([
      planCategoryName(categories, r.category_id),
      c?.hidden ? 'ซ่อน' : '',
      mode && mode !== 'none' ? PLAN_BUDGET_MODE_LABEL[mode] : '',
      mode === 'percent' && c?.budget_percent !== null && c?.budget_percent !== undefined ? String(c.budget_percent) : '',
      planMoneyCsv(r.budget),
      planMoneyCsv(r.actual),
      planMoneyCsv(r.diff),
      planMoneyCsv(r.paid),
      planMoneyCsv(r.unpaid),
      planMoneyCsv(r.overdue),
      r.count,
    ])
  }
  const t = money.total
  rows.push(['รวม', '', '', money.percent_total ? String(money.percent_total) : '', planMoneyCsv(t.budget), planMoneyCsv(t.actual),
    planMoneyCsv(t.diff), planMoneyCsv(t.paid), planMoneyCsv(t.unpaid), planMoneyCsv(t.overdue),
    money.by_category.reduce((s, r) => s + r.count, 0)])
  rows.push(['งบประมาณตั้งต้น', '', '', '', planMoneyCsv(money.budget_total), '', '', '', '', '', ''])
  rows.push(['งบคงเหลือ (งบตั้งต้น − ใช้จริง)', '', '', '', planMoneyCsv(money.remaining), '', '', '', '', '', ''])
  return rows
}

export function downloadPlanPaymentsCsv(event: Pick<SeatEvent, 'event_date'>, rows: readonly PlanPayment[], categories: readonly PlanCategory[]): void {
  downloadCsv(csvBase(event, 'plan-payments'), planPaymentCsvRows(rows, categories))
}

export function downloadPlanBudgetCsv(event: Pick<SeatEvent, 'event_date'>, money: PlanMoneySummary, categories: readonly PlanCategory[]): void {
  downloadCsv(csvBase(event, 'plan-budget'), planBudgetCsvRows(money, categories))
}
