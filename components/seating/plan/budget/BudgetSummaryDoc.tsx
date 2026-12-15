// ===== แท็บ "วางแผนงาน" › เอกสาร "สรุปงบประมาณงานแต่ง" A4 แนวตั้ง (ให้บ่าวสาว) =====
// ตัวเลขทุกช่องมาจาก summary ของเซิร์ฟเวอร์ (wplan_summary) ตรงๆ — เอกสารไม่คำนวณยอดเอง → ตรงกับหน้าจอ/CSV เสมอ
// รายการที่ยังไม่จ่าย: เลยกำหนดก่อน (เก่าสุดก่อน) → ใกล้ถึงกำหนด → ไม่ระบุวัน ; รายการที่ยกเลิกขีดฆ่า ไม่นับในยอด
import { formatThaiDate, formatThaiDateTime, formatThaiDayLong } from '@/lib/format'
import { coupleTitle } from '@/lib/seating'
import { DocHead, SeatDocFrame, u } from '@/components/seating/print/SeatDocKit'
import {
  PLAN_NO_MONEY_MSG, PLAN_PAY_METHOD_LABEL, PLAN_PAY_STATE_LABEL, planCategoryName, planDueText, planMoney,
  type PlanCategory, type PlanEventInfo, type PlanMoneySummary, type PlanPayment,
} from '../contract'
import { budgetModeText, diffText } from './budgetUi'

export interface BudgetDocProps {
  event: Pick<PlanEventInfo, 'name1' | 'name2' | 'event_date'>
  money: PlanMoneySummary | null
  categories: readonly PlanCategory[]
  /** รายการจ่ายทั้งหมด (ลำดับเดียวกับบนจอ) */
  payments: readonly PlanPayment[]
  /** วันนี้ (เวลาไทยของเซิร์ฟเวอร์) — ใช้กับข้อความ "เลยกำหนด N วัน" */
  today: string
  includePayments: boolean
  showEnvelope: boolean
  printedAt: Date
}

const STRIKE = { opacity: 0.55, textDecoration: 'line-through' } as const

/** รายการที่ยังไม่จ่าย เรียง: เลยกำหนด (เก่าสุดก่อน) → มีวันครบกำหนด → ไม่ระบุวัน */
export function unpaidForDoc(payments: readonly PlanPayment[]): PlanPayment[] {
  const rank = (p: PlanPayment) => (p.state === 'overdue' ? 0 : p.state === 'due' ? 1 : 2)
  return payments
    .filter(p => p.state === 'overdue' || p.state === 'due' || p.state === 'nodue')
    .slice()
    .sort((a, b) => rank(a) - rank(b) || (a.due_date ?? '').localeCompare(b.due_date ?? '') || a.created_at.localeCompare(b.created_at))
}

export default function BudgetSummaryDoc({
  event, money, categories, payments, today, includePayments, showEnvelope, printedAt,
}: BudgetDocProps) {
  const head = (
    <DocHead
      title="สรุปงบประมาณงานแต่ง"
      sub={`${coupleTitle(event)} · ${formatThaiDayLong(event.event_date)}`}
      meta={<>พิมพ์เมื่อ {formatThaiDateTime(printedAt)}</>}
    />
  )
  if (!money) {
    return (
      <SeatDocFrame paper="A4" orientation="portrait" label="สรุปงบประมาณงานแต่ง">
        {head}
        <p>{PLAN_NO_MONEY_MSG}</p>
      </SeatDocFrame>
    )
  }
  const t = money.total
  const byId = new Map(categories.map(c => [c.id, c]))
  const unpaid = unpaidForDoc(payments)
  const figures: { label: string; value: string; sub?: string }[] = [
    { label: 'งบประมาณตั้งต้น', value: money.budget_total === null ? 'ยังไม่ตั้ง' : planMoney(money.budget_total) },
    { label: 'ยอดใช้จริง', value: planMoney(t.actual) },
    { label: 'จ่ายแล้ว', value: planMoney(t.paid) },
    { label: 'ยังไม่จ่าย', value: planMoney(t.unpaid), sub: `${money.unpaid_count.toLocaleString('en-US')} รายการ` },
    { label: 'ค้างจ่ายเลยกำหนด', value: planMoney(t.overdue), sub: `${money.overdue_count.toLocaleString('en-US')} รายการ` },
    {
      label: 'งบคงเหลือ',
      value: money.remaining === null ? '—' : planMoney(money.remaining),
      sub: money.remaining !== null && money.remaining < 0 ? 'เกินงบ' : undefined,
    },
  ]

  return (
    <SeatDocFrame paper="A4" orientation="portrait" label="สรุปงบประมาณงานแต่ง">
      {head}

      <h2 className="sdoc-h2">ยอดรวม</h2>
      <table className="sdoc-table sdoc-keep">
        <thead>
          <tr>{figures.map(f => <th key={f.label} className="c">{f.label}</th>)}</tr>
        </thead>
        <tbody>
          <tr>
            {figures.map(f => (
              <td key={f.label} className="c" style={{ fontWeight: 700 }}>
                {f.value}
                {f.sub && <div className="sdoc-small" style={{ fontWeight: 400 }}>{f.sub}</div>}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      {money.cancelled_count > 0 && (
        <p className="sdoc-small" style={{ marginTop: u(1.5) }}>
          ยกเลิก {money.cancelled_count.toLocaleString('en-US')} รายการ — ไม่นับในยอด
        </p>
      )}

      <h2 className="sdoc-h2">งบตามหมวด</h2>
      <table className="sdoc-table">
        <thead>
          <tr>
            <th>หมวด</th>
            <th className="c">ตั้งงบ</th>
            <th className="c">งบที่ตั้ง</th>
            <th className="c">ใช้จริง</th>
            <th className="c">ต่าง</th>
            <th className="c">จ่ายแล้ว</th>
            <th className="c">ยังไม่จ่าย</th>
            <th className="c">ค้างจ่าย</th>
          </tr>
        </thead>
        <tbody>
          {money.by_category.map(r => {
            const c = r.category_id ? byId.get(r.category_id) ?? null : null
            return (
              <tr key={r.category_id ?? 'none'}>
                <td>{planCategoryName(categories, r.category_id)}{c?.hidden ? ' (ซ่อน)' : ''}</td>
                <td className="c">{c ? budgetModeText(c) : '—'}</td>
                <td className="c">{planMoney(r.budget)}</td>
                <td className="c">{planMoney(r.actual)}</td>
                <td className="c" style={r.diff !== null && r.diff > 0 ? { fontWeight: 700 } : undefined}>
                  {diffText(r.diff)}{r.diff !== null && r.diff > 0 ? ' เกินงบ' : ''}
                </td>
                <td className="c">{planMoney(r.paid)}</td>
                <td className="c">{planMoney(r.unpaid)}</td>
                <td className="c">{planMoney(r.overdue)}</td>
              </tr>
            )
          })}
          <tr style={{ fontWeight: 700 }}>
            <td>รวม</td>
            <td className="c">{money.percent_total > 0 ? `${money.percent_total.toLocaleString('en-US', { maximumFractionDigits: 2 })}%` : ''}</td>
            <td className="c">{planMoney(t.budget)}</td>
            <td className="c">{planMoney(t.actual)}</td>
            <td className="c">{diffText(t.diff)}</td>
            <td className="c">{planMoney(t.paid)}</td>
            <td className="c">{planMoney(t.unpaid)}</td>
            <td className="c">{planMoney(t.overdue)}</td>
          </tr>
        </tbody>
      </table>
      {money.by_category.length === 0 && <p style={{ marginTop: u(3) }}>ยังไม่มีหมวด</p>}

      <h2 className="sdoc-h2">รายการที่ยังไม่จ่าย</h2>
      {unpaid.length === 0 ? (
        <p>ไม่มีรายการค้างจ่าย</p>
      ) : (
        <table className="sdoc-table">
          <thead>
            <tr>
              <th>รายการ</th>
              <th>เวนเดอร์</th>
              <th className="nw">หมวด</th>
              <th className="c">ครบกำหนด</th>
              <th className="c">ยอด</th>
            </tr>
          </thead>
          <tbody>
            {unpaid.map(p => (
              <tr key={p.id} style={p.state === 'overdue' ? { fontWeight: 700 } : undefined}>
                <td>{p.title}</td>
                <td>{p.vendor_name ?? ''}</td>
                <td className="nw">{planCategoryName(categories, p.category_id)}</td>
                <td className="c">
                  {p.due_date ? formatThaiDate(p.due_date) : 'ไม่ระบุ'}
                  {p.due_date && <div className="sdoc-small">{planDueText(p.due_date, today)}</div>}
                </td>
                <td className="c">{planMoney(p.amount)}</td>
              </tr>
            ))}
            <tr style={{ fontWeight: 700 }}>
              <td colSpan={4}>รวมยังไม่จ่าย {money.unpaid_count.toLocaleString('en-US')} รายการ</td>
              <td className="c">{planMoney(t.unpaid)}</td>
            </tr>
          </tbody>
        </table>
      )}

      {includePayments && (
        <>
          <h2 className="sdoc-h2">รายการจ่ายเงินทั้งหมด</h2>
          {payments.length === 0 ? (
            <p>ยังไม่มีรายการจ่ายเงิน</p>
          ) : (
            <table className="sdoc-table">
              <thead>
                <tr>
                  <th>รายการ</th>
                  <th>เวนเดอร์ / หมวด</th>
                  <th className="c">ครบกำหนด</th>
                  <th className="c">สถานะ</th>
                  <th className="c">ยอด</th>
                </tr>
              </thead>
              <tbody>
                {payments.map(p => (
                  <tr key={p.id} style={p.cancelled ? STRIKE : undefined}>
                    <td>
                      {p.title}
                      {p.note && <div className="sdoc-small">{p.note}</div>}
                    </td>
                    <td>
                      {p.vendor_name ?? '—'}
                      <div className="sdoc-small">{planCategoryName(categories, p.category_id)}</div>
                    </td>
                    <td className="c">{p.due_date ? formatThaiDate(p.due_date) : '—'}</td>
                    <td className="c">
                      {PLAN_PAY_STATE_LABEL[p.state]}
                      {p.paid_date && (
                        <div className="sdoc-small">
                          {formatThaiDate(p.paid_date)}{p.paid_method ? ` · ${PLAN_PAY_METHOD_LABEL[p.paid_method]}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="c">{planMoney(p.amount)}</td>
                  </tr>
                ))}
                <tr style={{ fontWeight: 700 }}>
                  <td colSpan={4}>รวมใช้จริง (ไม่นับรายการที่ยกเลิก)</td>
                  <td className="c">{planMoney(t.actual)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </>
      )}

      {showEnvelope && (
        <div className="sdoc-keep">
          <h2 className="sdoc-h2">ยอดซองเทียบค่าใช้จ่าย</h2>
          <table className="sdoc-table">
            <tbody>
              <tr>
                <td>ยอดซองรวม ({money.envelope.count.toLocaleString('en-US')} ซอง)</td>
                <td className="c">{planMoney(money.envelope.sum)}</td>
              </tr>
              <tr>
                <td>ค่าใช้จ่ายรวม (ใช้จริง)</td>
                <td className="c">{planMoney(t.actual)}</td>
              </tr>
              <tr style={{ fontWeight: 700 }}>
                <td>{money.envelope.net >= 0 ? 'ยอดซองมากกว่าค่าใช้จ่าย' : 'ค่าใช้จ่ายมากกว่ายอดซอง'}</td>
                <td className="c">{planMoney(money.envelope.net)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <p className="sdoc-small" style={{ marginTop: u(6) }}>
        ตัวเลขจากระบบ ณ เวลาพิมพ์ · ค้างจ่าย = ยังไม่จ่ายและถึงวันครบกำหนดแล้ว · รายการที่ยกเลิกไม่นับในยอด
      </p>
    </SeatDocFrame>
  )
}
