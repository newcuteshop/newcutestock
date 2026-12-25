'use client'
// ===== แท็บ "วางแผนงาน" › งบ & การจ่ายเงิน =====
// - เห็น/แก้ได้เฉพาะผู้มีสิทธิ์ยอดเงิน (กติกาเดียวกับยอดเงินในแท็บจัดการซอง) — ไม่มีสิทธิ์ = ข้อความแจ้ง + ปุ่มจัดการหมวดเท่านั้น
// - งบประมาณตั้งต้น · งบรายหมวด (% ของงบรวม / จำนวนเงิน) · ตารางงบเทียบใช้จริง + แถบ CSS · รายการจ่ายเงิน (PaymentList)
// - ตัวเลขทุกช่องในตาราง/การ์ด = summary.money ของเซิร์ฟเวอร์ (wplan_summary) — หน้าจอไม่รวมยอดเอง
// - ส่งออก CSV (รายการจ่ายเงิน / สรุปตามหมวด) · พิมพ์สรุปงบ A4
import { useRef, useState } from 'react'
import clsx from 'clsx'
import {
  ChevronDown, FileSpreadsheet, History, Loader2, Pencil, PiggyBank, Plus, Printer, Save, SlidersHorizontal, Tags,
} from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiDateTime } from '@/lib/format'
import { newUuid } from '@/lib/products'
import {
  PLAN_DEFAULT_CATEGORIES, PLAN_NO_MONEY_MSG, planCategoryName, planDefaultCategoryRows, planMoney,
  type PlanBudgetProps, type PlanBundle, type PlanCategory, type PlanMoneyCategoryRow, type PlanMoneyRow, type PlanRunner, type PlanToast,
} from '../contract'
import { Bar, DialogError, MoneyField, dialogErr, type DialogErr } from './budgetBits'
import { budgetBar, budgetModeText, diffText, formatPercent, moneyInputText, readPlanMoney } from './budgetUi'
import { downloadPlanBudgetCsv, downloadPlanPaymentsCsv } from './budgetCsv'
import BudgetPrintDialog from './BudgetPrintDialog'
import CategoryBudgetsDialog from './CategoryBudgetsDialog'
import PaymentList from './PaymentList'
import CountUp from '@/components/motion/CountUp'

type Dlg = 'total' | 'cats' | 'print' | null

export default function BudgetPanel(props: PlanBudgetProps) {
  const { event, data, locked, run, notify, openCategories, openHistory } = props
  const [dlg, setDlg] = useState<Dlg>(null)
  const [csvOpen, setCsvOpen] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const seedId = useRef<string | null>(null)
  const seedBusy = useRef(false)

  if (!data.access.can_money || !data.summary.money) {
    return (
      <div className="space-y-3">
        <p className="alert-info">{PLAN_NO_MONEY_MSG}</p>
        <button type="button" className="btn-secondary" onClick={openCategories}>
          <Tags {...ICON_SM} />
          จัดการหมวด
        </button>
      </div>
    )
  }
  const money = data.summary.money
  const byId = new Map(data.categories.map(c => [c.id, c]))

  async function seedCategories() {
    if (seedBusy.current || locked) return
    seedBusy.current = true
    setSeeding(true)
    try {
      if (!seedId.current) seedId.current = newUuid()
      const res = await run('wplan_import', {
        p_event_id: event.id,
        p: { client_id: seedId.current, kind: 'categories', rows: planDefaultCategoryRows(), dry_run: false, create_categories: false, create_vendors: false },
      })
      if (!res.ok) { notify({ ok: false, text: res.error }); return }
      seedId.current = null
      notify({ ok: true, text: `เพิ่มแล้ว ${res.data.created} หมวด (มีอยู่แล้ว ${res.data.counts.duplicate})` })
    } finally {
      seedBusy.current = false
      setSeeding(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* งบประมาณตั้งต้น */}
      <section className="card p-4 sm:p-5 space-y-3" aria-label="งบประมาณตั้งต้น">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="stat-label">งบประมาณตั้งต้น</p>
            <p className="text-2xl font-semibold tabular-nums text-gray-900">
              <CountUp text={money.budget_total === null ? 'ยังไม่ตั้ง' : planMoney(money.budget_total)} />
            </p>
            {data.book.budget_at && (
              <p className="text-xs text-gray-600">ตั้งล่าสุดโดย {data.book.budget_by_name ?? '-'} เมื่อ {formatThaiDateTime(data.book.budget_at)}</p>
            )}
          </div>
          <button type="button" className="btn-secondary" disabled={locked} onClick={() => setDlg('total')}>
            <Pencil {...ICON_SM} />
            แก้ไข
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Mini label="งบรายหมวดรวม" value={money.budgeted > 0 || money.by_category.some(r => r.budget !== null) ? planMoney(money.budgeted) : '—'} />
          <Mini label="ยังไม่ได้แบ่งหมวด" value={money.unallocated === null ? '—' : planMoney(money.unallocated)} red={money.unallocated !== null && money.unallocated < 0} />
          <Mini label="ใช้จริง" value={planMoney(money.total.actual)} />
          <Mini
            label="งบคงเหลือ"
            value={money.remaining === null ? '—' : planMoney(money.remaining)}
            red={money.remaining !== null && money.remaining < 0}
            sub={money.remaining !== null && money.remaining < 0 ? 'เกินงบ' : undefined}
          />
        </div>
        {money.percent_total > 100 && <p className="alert-warn">ตั้งงบรวมกันเกิน 100% ({formatPercent(money.percent_total)}%)</p>}
        {money.unallocated !== null && money.unallocated < 0 && <p className="alert-warn">งบรายหมวดรวมเกินงบตั้งต้น</p>}
      </section>

      {/* ปุ่มคำสั่ง */}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary" disabled={locked || data.categories.length === 0} onClick={() => setDlg('cats')}>
          <SlidersHorizontal {...ICON_SM} />
          ตั้งงบรายหมวด
        </button>
        <button type="button" className="btn-secondary" onClick={openCategories}>
          <Tags {...ICON_SM} />
          จัดการหมวด
        </button>
        <button type="button" className="btn-secondary" aria-expanded={csvOpen} onClick={() => setCsvOpen(v => !v)}>
          <FileSpreadsheet {...ICON_SM} />
          ส่งออก CSV
          <ChevronDown {...ICON_SM} className={clsx('transition-transform', csvOpen && 'rotate-180')} />
        </button>
        <button type="button" className="btn-secondary" onClick={() => setDlg('print')}>
          <Printer {...ICON_SM} />
          พิมพ์สรุปงบ (A4)
        </button>
        <button type="button" className="btn-ghost" onClick={() => openHistory('payment', null, 'รายการจ่ายเงิน')}>
          <History {...ICON_SM} />
          ประวัติ
        </button>
      </div>
      {csvOpen && (
        <div className="flex flex-wrap gap-2 rounded-xl border border-gray-200 bg-white p-2" role="group" aria-label="ส่งออก CSV">
          <button type="button" className="btn-ghost" onClick={() => { downloadPlanPaymentsCsv(event, data.payments, data.categories); setCsvOpen(false) }}>
            รายการจ่ายเงิน ({data.payments.length.toLocaleString('en-US')} รายการ)
          </button>
          <button type="button" className="btn-ghost" onClick={() => { downloadPlanBudgetCsv(event, money, data.categories); setCsvOpen(false) }}>
            สรุปตามหมวด
          </button>
        </div>
      )}

      {/* ตารางงบตามหมวด */}
      <section className="space-y-2" aria-label="งบตามหมวด">
        <h3 className="section-title">งบตามหมวด</h3>
        {data.categories.length === 0 && money.by_category.length === 0 ? (
          <div className="card empty-state">
            <p className="empty-state-title">ยังไม่มีหมวด</p>
            <p>เพิ่มหมวดพื้นฐาน {PLAN_DEFAULT_CATEGORIES.length} หมวด หรือสร้างหมวดเอง — ตั้งงบรายหมวดได้ภายหลัง</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" className="btn-primary" disabled={locked || seeding} onClick={() => void seedCategories()}>
                {seeding ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Plus {...ICON_SM} />}
                เพิ่มหมวดเริ่มต้น ({PLAN_DEFAULT_CATEGORIES.length} หมวด)
              </button>
              <button type="button" className="btn-secondary" onClick={openCategories}>
                <Tags {...ICON_SM} />
                สร้างหมวดเอง
              </button>
            </div>
          </div>
        ) : (
          <CategoryTable rows={money.by_category} total={money.total} percentTotal={money.percent_total} byId={byId} categories={data.categories} />
        )}
      </section>

      <PaymentList event={event} data={data} locked={locked} run={run} notify={notify} openHistory={openHistory} />

      {dlg === 'total' && <BudgetTotalDialog data={data} run={run} notify={notify} onClose={() => setDlg(null)} />}
      {dlg === 'cats' && <CategoryBudgetsDialog data={data} run={run} notify={notify} onClose={() => setDlg(null)} />}
      {dlg === 'print' && <BudgetPrintDialog event={event} data={data} onClose={() => setDlg(null)} />}
    </div>
  )
}

function Mini({ label, value, red, sub }: { label: string; value: string; red?: boolean; sub?: string }) {
  return (
    <div className="rounded-lg border border-gray-200 px-3 py-2">
      <p className="text-xs text-gray-600">{label}</p>
      <p className={clsx('font-semibold tabular-nums whitespace-nowrap', red ? 'text-red-700' : 'text-gray-900')}><CountUp text={value} /></p>
      {sub && <p className={clsx('text-xs', red ? 'text-red-700' : 'text-gray-600')}>{sub}</p>}
    </div>
  )
}

/** ตาราง (md ขึ้นไป) / การ์ด (มือถือ) ของงบตามหมวด — ตัวเลขจาก summary.money.by_category + แถวรวม summary.money.total */
function CategoryTable({
  rows, total, percentTotal, byId, categories,
}: {
  rows: readonly PlanMoneyCategoryRow[]
  total: PlanMoneyRow
  percentTotal: number
  byId: Map<string, PlanCategory>
  categories: readonly PlanCategory[]
}) {
  const nameOf = (r: PlanMoneyCategoryRow) => planCategoryName(categories, r.category_id)
  const catOf = (r: PlanMoneyCategoryRow) => (r.category_id ? byId.get(r.category_id) ?? null : null)
  return (
    <>
      {/* มือถือ: การ์ด */}
      <ul className="space-y-2 md:hidden">
        {rows.map(r => {
          const c = catOf(r)
          const bar = budgetBar(r.actual, r.budget)
          const over = r.diff !== null && r.diff > 0
          return (
            <li key={r.category_id ?? 'none'} className={clsx('card p-3 space-y-2', c?.hidden && 'opacity-70')}>
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 break-words font-medium text-gray-900">
                  {nameOf(r)}{c?.hidden && <span className="ml-1 text-xs font-normal text-gray-600">(ซ่อน)</span>}
                </p>
                <span className="chip shrink-0">{c ? budgetModeText(c) : '—'}</span>
              </div>
              {bar && <Bar pct={bar.pct} tone={bar.over ? 'red' : 'brand'} label={`ใช้ ${planMoney(r.actual)} จากงบ ${planMoney(r.budget)}`} />}
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm tabular-nums">
                <dt className="text-gray-600">งบที่ตั้ง</dt><dd className="text-right">{planMoney(r.budget)}</dd>
                <dt className="text-gray-600">ใช้จริง</dt><dd className="text-right font-medium">{planMoney(r.actual)}</dd>
                <dt className="text-gray-600">ต่าง</dt><dd className={clsx('text-right', over && 'font-semibold text-red-700')}>{diffText(r.diff)}{over ? ' เกินงบ' : ''}</dd>
                <dt className="text-gray-600">จ่ายแล้ว</dt><dd className="text-right">{planMoney(r.paid)}</dd>
                <dt className="text-gray-600">ยังไม่จ่าย</dt><dd className="text-right">{planMoney(r.unpaid)}</dd>
                <dt className="text-gray-600">ค้างจ่าย</dt><dd className={clsx('text-right', r.overdue > 0 && 'font-semibold text-red-700')}>{planMoney(r.overdue)}</dd>
              </dl>
            </li>
          )
        })}
        <li className="card p-3 space-y-1 border-gray-300">
          <p className="font-semibold text-gray-900">รวม{percentTotal > 0 ? ` (${formatPercent(percentTotal)}%)` : ''}</p>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm tabular-nums">
            <dt className="text-gray-600">งบที่ตั้ง</dt><dd className="text-right">{planMoney(total.budget)}</dd>
            <dt className="text-gray-600">ใช้จริง</dt><dd className="text-right font-semibold">{planMoney(total.actual)}</dd>
            <dt className="text-gray-600">ต่าง</dt><dd className={clsx('text-right', total.diff !== null && total.diff > 0 && 'font-semibold text-red-700')}>{diffText(total.diff)}</dd>
            <dt className="text-gray-600">จ่ายแล้ว</dt><dd className="text-right">{planMoney(total.paid)}</dd>
            <dt className="text-gray-600">ยังไม่จ่าย</dt><dd className="text-right">{planMoney(total.unpaid)}</dd>
            <dt className="text-gray-600">ค้างจ่าย</dt><dd className={clsx('text-right', total.overdue > 0 && 'font-semibold text-red-700')}>{planMoney(total.overdue)}</dd>
          </dl>
        </li>
      </ul>

      {/* md ขึ้นไป: ตาราง */}
      <div className="hidden md:block card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-700">
            <tr>
              <th className="px-3 py-2 font-semibold">หมวด</th>
              <th className="px-3 py-2 font-semibold text-right">ตั้งงบ</th>
              <th className="px-3 py-2 font-semibold text-right">งบที่ตั้ง</th>
              <th className="px-3 py-2 font-semibold text-right">ใช้จริง</th>
              <th className="px-3 py-2 font-semibold text-right">ต่าง</th>
              <th className="px-3 py-2 font-semibold text-right">จ่ายแล้ว</th>
              <th className="px-3 py-2 font-semibold text-right">ยังไม่จ่าย</th>
              <th className="px-3 py-2 font-semibold text-right">ค้างจ่าย</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map(r => {
              const c = catOf(r)
              const bar = budgetBar(r.actual, r.budget)
              const over = r.diff !== null && r.diff > 0
              return (
                <tr key={r.category_id ?? 'none'} className={clsx(c?.hidden && 'opacity-70')}>
                  <td className="px-3 py-2 align-top">
                    <p className="break-words font-medium text-gray-900">
                      {nameOf(r)}{c?.hidden && <span className="ml-1 text-xs font-normal text-gray-600">(ซ่อน)</span>}
                    </p>
                    {bar && <div className="mt-1 w-40"><Bar pct={bar.pct} tone={bar.over ? 'red' : 'brand'} label={`ใช้ ${planMoney(r.actual)} จากงบ ${planMoney(r.budget)}`} /></div>}
                  </td>
                  <td className="px-3 py-2 text-right align-top tabular-nums">{c ? budgetModeText(c) : '—'}</td>
                  <td className="px-3 py-2 text-right align-top tabular-nums whitespace-nowrap">{planMoney(r.budget)}</td>
                  <td className="px-3 py-2 text-right align-top tabular-nums whitespace-nowrap font-medium">{planMoney(r.actual)}</td>
                  <td className={clsx('px-3 py-2 text-right align-top tabular-nums whitespace-nowrap', over && 'font-semibold text-red-700')}>{diffText(r.diff)}</td>
                  <td className="px-3 py-2 text-right align-top tabular-nums whitespace-nowrap">{planMoney(r.paid)}</td>
                  <td className="px-3 py-2 text-right align-top tabular-nums whitespace-nowrap">{planMoney(r.unpaid)}</td>
                  <td className={clsx('px-3 py-2 text-right align-top tabular-nums whitespace-nowrap', r.overdue > 0 && 'font-semibold text-red-700')}>{planMoney(r.overdue)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot className="border-t-2 border-gray-200 bg-gray-50 font-semibold text-gray-900">
            <tr>
              <td className="px-3 py-2">รวม</td>
              <td className="px-3 py-2 text-right tabular-nums">{percentTotal > 0 ? `${formatPercent(percentTotal)}%` : ''}</td>
              <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{planMoney(total.budget)}</td>
              <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{planMoney(total.actual)}</td>
              <td className={clsx('px-3 py-2 text-right tabular-nums whitespace-nowrap', total.diff !== null && total.diff > 0 && 'text-red-700')}>{diffText(total.diff)}</td>
              <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{planMoney(total.paid)}</td>
              <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{planMoney(total.unpaid)}</td>
              <td className={clsx('px-3 py-2 text-right tabular-nums whitespace-nowrap', total.overdue > 0 && 'text-red-700')}>{planMoney(total.overdue)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="field-hint">ใช้จริง = รวมทุกรายการจ่ายที่ไม่ยกเลิก · ต่าง = ใช้จริง − งบ (บวก = เกินงบ) · ค้างจ่าย = ยังไม่จ่ายและถึงวันครบกำหนดแล้ว</p>
    </>
  )
}

/** แก้งบประมาณตั้งต้น (ว่าง = ยังไม่ตั้ง) — ส่ง budget_at ที่โหลดมา (เครื่องอื่นแก้ก่อน = เตือน + โหลดใหม่) */
function BudgetTotalDialog({ data, run, notify, onClose }: { data: PlanBundle; run: PlanRunner; notify: (t: PlanToast) => void; onClose: () => void }) {
  // งบ + เวอร์ชันตอนเปิดหน้าต่าง (รอบอัปเดตอัตโนมัติไม่เปลี่ยนเวอร์ชันที่จะส่ง)
  const [base] = useState(() => ({ at: data.book.budget_at, total: data.book.budget_total }))
  const [text, setText] = useState(() => moneyInputText(base.total))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<DialogErr | null>(null)
  const busyRef = useRef(false)

  async function save() {
    if (busyRef.current) return
    const r = readPlanMoney(text, { label: 'งบประมาณตั้งต้น' })
    if (r.error) { setErr({ text: r.error, warn: false, conflict: false }); return }
    if (r.value === base.total) { onClose(); return }
    busyRef.current = true
    setBusy(true)
    setErr(null)
    try {
      const res = await run('wplan_save_budget', { p_event_id: data.event_id, p: { budget_at: base.at, budget_total: r.value } })
      if (!res.ok) { setErr(dialogErr(res)); return }
      notify({ ok: true, text: r.value === null ? 'ล้างงบประมาณตั้งต้นแล้ว' : `ตั้งงบประมาณตั้งต้น ${planMoney(r.value)} แล้ว` })
      onClose()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title="งบประมาณตั้งต้น"
      subtitle="งบรวมทั้งงาน — หมวดที่ตั้งเป็น % คิดจากตัวเลขนี้"
      icon={<PiggyBank {...ICON_SM} />}
      busy={busy}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          <DialogError err={err} onReload={onClose} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={busy}>
              {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
              บันทึก
            </button>
          </div>
        </div>
      }
    >
      <form onSubmit={e => { e.preventDefault(); void save() }}>
        <MoneyField id="plan-budget-total" label="งบประมาณตั้งต้น" value={text} onChange={v => { setText(v); setErr(null) }} disabled={busy} blankText="ว่าง = ยังไม่ตั้ง" />
      </form>
    </DialogShell>
  )
}
