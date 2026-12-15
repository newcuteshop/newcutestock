'use client'
// ===== แท็บ "วางแผนงาน" › งบ & การจ่ายเงิน: ตั้งงบรายหมวด (ยังไม่ตั้ง / % ของงบรวม / จำนวนเงิน) =====
// - ตัวเลข "ประมาณ" ในหน้าต่างนี้ = ตัวอย่างก่อนบันทึก (planCategoryBudget แบบเดียวกับเซิร์ฟเวอร์) — ยอดจริงบนจอมาจาก summary
// - บันทึกส่งเฉพาะหมวดที่เปลี่ยน พร้อม updated_at ที่โหลดมา (ทั้งชุดสำเร็จหรือไม่บันทึกเลย — เครื่องอื่นแก้ก่อน = เตือน + โหลดใหม่)
// - รวม % เกิน 100 บันทึกได้ (แค่เตือน) ; % ใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง ไม่ปัดให้
import { useRef, useState } from 'react'
import clsx from 'clsx'
import { Loader2, Save, SlidersHorizontal } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import {
  planCategoryBudget, planMoney,
  type PlanBudgetMode, type PlanBundle, type PlanCategory, type PlanCategoryBudgetInput, type PlanRunner,
} from '../contract'
import { sortCategories } from '../usePlan'
import { DialogError, dialogErr, type DialogErr } from './budgetBits'
import { formatPercent, moneyInputText, readPercent, readPlanMoney } from './budgetUi'

export interface Draft { mode: PlanBudgetMode; percent: string; amount: string }

const MODE_BTN: { key: PlanBudgetMode; label: string }[] = [
  { key: 'none', label: 'ยังไม่ตั้ง' },
  { key: 'percent', label: '%' },
  { key: 'amount', label: 'บาท' },
]

function draftOf(c: PlanCategory): Draft {
  return {
    mode: c.budget_mode ?? 'none',
    percent: c.budget_percent === null ? '' : String(c.budget_percent),
    amount: moneyInputText(c.budget_amount),
  }
}

export interface BudgetDraftRead {
  item: PlanCategoryBudgetInput | null
  error: string | null
  /** งบโดยประมาณ (ตัวอย่างก่อนบันทึก) */
  preview: number | null
  percent: number | null
}

/** อ่านแถวที่กรอก → รายการที่จะส่ง (null = ไม่เปลี่ยน) + ข้อผิดพลาด + ตัวอย่างงบ */
export function readBudgetDraft(c: PlanCategory, d: Draft, budgetTotal: number | null): BudgetDraftRead {
  if (d.mode === 'none') {
    const changed = (c.budget_mode ?? 'none') !== 'none'
    return { item: changed ? { id: c.id, updated_at: c.updated_at, mode: 'none' } : null, error: null, preview: null, percent: null }
  }
  if (d.mode === 'percent') {
    const r = readPercent(d.percent)
    if (r.error) return { item: null, error: r.error, preview: null, percent: null }
    if (r.value === null) return { item: null, error: `กรุณาใส่สัดส่วนงบ (%) ของหมวด "${c.name}"`, preview: null, percent: null }
    const changed = c.budget_mode !== 'percent' || c.budget_percent !== r.value
    return {
      item: changed ? { id: c.id, updated_at: c.updated_at, mode: 'percent', percent: r.value } : null,
      error: null,
      preview: planCategoryBudget('percent', r.value, null, budgetTotal),
      percent: r.value,
    }
  }
  const r = readPlanMoney(d.amount, { label: `งบของหมวด "${c.name}"` })
  if (r.error) return { item: null, error: r.error, preview: null, percent: null }
  if (r.value === null) return { item: null, error: `กรุณาใส่จำนวนเงินงบของหมวด "${c.name}"`, preview: null, percent: null }
  const changed = c.budget_mode !== 'amount' || c.budget_amount !== r.value
  return {
    item: changed ? { id: c.id, updated_at: c.updated_at, mode: 'amount', amount: r.value } : null,
    error: null,
    preview: r.value,
    percent: null,
  }
}

export default function CategoryBudgetsDialog({
  data, run, notify, onClose,
}: {
  data: PlanBundle
  run: PlanRunner
  notify: (t: { ok: boolean; text: string }) => void
  onClose: () => void
}) {
  // หมวด + updated_at ตอนเปิดหน้าต่าง (รอบอัปเดตอัตโนมัติไม่เปลี่ยนเวอร์ชันที่จะส่ง — เครื่องอื่นแก้ก่อน = เตือน ไม่ทับเงียบๆ)
  const [cats] = useState(() => sortCategories(data.categories))
  const budgetTotal = data.book.budget_total
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => Object.fromEntries(cats.map(c => [c.id, draftOf(c)])))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<DialogErr | null>(null)
  const busyRef = useRef(false)

  const reads = cats.map(c => ({ c, r: readBudgetDraft(c, drafts[c.id] ?? draftOf(c), budgetTotal) }))
  const items = reads.map(x => x.r.item).filter((x): x is PlanCategoryBudgetInput => x !== null)
  const errors = reads.filter(x => x.r.error)
  // ตัวอย่างก่อนบันทึก: รวมเป็นหน่วยเต็ม (basis point / สตางค์) กันทศนิยมคลาด เช่น 33.33 + 33.33 + 33.34 = 100 พอดี
  const pctSum = reads.reduce((s, x) => s + Math.round((x.r.percent ?? 0) * 100), 0) / 100
  const set = reads.reduce((s, x) => s + Math.round((x.r.preview ?? 0) * 100), 0) / 100
  const usesPercent = reads.some(x => (drafts[x.c.id]?.mode ?? 'none') === 'percent')

  function patch(id: string, p: Partial<Draft>) {
    setDrafts(cur => ({ ...cur, [id]: { ...(cur[id] ?? { mode: 'none', percent: '', amount: '' }), ...p } }))
  }

  async function save() {
    if (busyRef.current) return
    if (errors.length > 0) { setErr({ text: errors[0].r.error ?? 'ข้อมูลไม่ถูกต้อง', warn: false, conflict: false }); return }
    if (items.length === 0) { onClose(); return }
    busyRef.current = true
    setBusy(true)
    setErr(null)
    try {
      const res = await run('wplan_save_category_budgets', { p_event_id: data.event_id, p: { items } })
      if (!res.ok) { setErr(dialogErr(res)); return }
      notify({ ok: true, text: `บันทึกงบรายหมวดแล้ว (${items.length} หมวด)` })
      onClose()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title="ตั้งงบรายหมวด"
      subtitle={budgetTotal === null ? 'ยังไม่ได้ตั้งงบประมาณตั้งต้น' : `งบประมาณตั้งต้น ${planMoney(budgetTotal)}`}
      icon={<SlidersHorizontal {...ICON_SM} />}
      wide
      busy={busy}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          <p className="text-sm text-gray-700 tabular-nums" aria-live="polite">
            ประมาณ: รวม {formatPercent(pctSum)}% · ตั้งแล้ว {planMoney(set)}
            {budgetTotal !== null ? ` จาก ${planMoney(budgetTotal)}` : ''}
          </p>
          {pctSum > 100 && <p className="alert-warn">ตั้งงบรวมกันเกิน 100% ({formatPercent(pctSum)}%) — บันทึกได้ แต่ควรตรวจอีกครั้ง</p>}
          {budgetTotal !== null && set > budgetTotal && <p className="alert-warn">งบรายหมวดรวมเกินงบตั้งต้น</p>}
          <DialogError err={err} onReload={onClose} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={busy || cats.length === 0}>
              {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
              บันทึก{items.length > 0 ? ` (${items.length} หมวด)` : ''}
            </button>
          </div>
        </div>
      }
    >
      {usesPercent && budgetTotal === null && (
        <p className="alert-info">ยังไม่ได้ตั้งงบประมาณตั้งต้น — หมวดที่ตั้งเป็น % จะยังไม่มีตัวเลขงบจนกว่าจะตั้งงบรวม</p>
      )}
      {cats.length === 0 && <p className="empty-state">ยังไม่มีหมวด — เพิ่มหมวดก่อนจากปุ่ม &quot;จัดการหมวด&quot;</p>}
      <ul className="space-y-3">
        {reads.map(({ c, r }) => {
          const d = drafts[c.id] ?? draftOf(c)
          return (
            <li key={c.id} className={clsx('card p-3 space-y-2', c.hidden && 'bg-gray-50')}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 break-words font-medium text-gray-900">
                  {c.name}{c.hidden && <span className="ml-2 text-xs font-normal text-gray-600">(ซ่อน)</span>}
                </p>
                <p className="text-sm text-gray-700 tabular-nums">
                  {d.mode === 'none' ? 'ไม่ได้ตั้งงบ' : r.preview === null ? (d.mode === 'percent' && budgetTotal === null && !r.error ? 'รอตั้งงบรวม' : '—') : `ประมาณ ${planMoney(r.preview)}`}
                </p>
              </div>
              <div role="group" aria-label={`วิธีตั้งงบของ ${c.name}`} className="grid grid-cols-3 gap-1 rounded-xl border border-gray-200 bg-white p-1">
                {MODE_BTN.map(m => (
                  <button
                    key={m.key}
                    type="button"
                    className="chip-toggle lift-hover lift-seg min-h-[44px]"
                    aria-pressed={d.mode === m.key}
                    disabled={busy}
                    onClick={() => patch(c.id, { mode: m.key })}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {d.mode === 'percent' && (
                <div>
                  <label htmlFor={`plan-cb-p-${c.id}`} className="sr-only">สัดส่วนงบ (%) ของ {c.name}</label>
                  <div className="relative">
                    <input
                      id={`plan-cb-p-${c.id}`}
                      className={clsx('input pr-10 text-base tabular-nums', r.error && 'border-red-500')}
                      inputMode="decimal"
                      autoComplete="off"
                      value={d.percent}
                      placeholder="เช่น 12.5"
                      disabled={busy}
                      onChange={e => patch(c.id, { percent: e.target.value })}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-base text-gray-600">%</span>
                  </div>
                </div>
              )}
              {d.mode === 'amount' && (
                <div>
                  <label htmlFor={`plan-cb-a-${c.id}`} className="sr-only">งบของ {c.name} (บาท)</label>
                  <div className="relative">
                    <input
                      id={`plan-cb-a-${c.id}`}
                      className={clsx('input pr-14 text-base tabular-nums', r.error && 'border-red-500')}
                      inputMode="decimal"
                      autoComplete="off"
                      value={d.amount}
                      placeholder="0"
                      disabled={busy}
                      onChange={e => patch(c.id, { amount: e.target.value })}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-base text-gray-600">บาท</span>
                  </div>
                </div>
              )}
              {r.error && <p className="text-sm font-medium text-red-700" role="alert">{r.error}</p>}
            </li>
          )
        })}
      </ul>
    </DialogShell>
  )
}
