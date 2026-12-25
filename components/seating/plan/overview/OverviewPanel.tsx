'use client'
// ===== แท็บ "วางแผนงาน" › ภาพรวม =====
// - นับถอยหลังวันงาน · ความคืบหน้าเช็คลิสต์ (ตัวเลขจาก summary.tasks ของเซิร์ฟเวอร์) · งานถัดไป
// - การ์ดยอดเงิน + รายการจ่ายที่ต้องสนใจ (เฉพาะผู้มีสิทธิ์ยอดเงิน — summary.money ; ไม่มีสิทธิ์ = null)
// - เวนเดอร์ตามสถานะ/หมวด · สรุปแขก (คำนวณจากรายชื่อแขกใน EventStore — ไม่มี RPC เพิ่ม) + โควตาแขกต่อฝ่าย
// - ยอดซองเทียบค่าใช้จ่าย (summary.money.envelope — ตัวเลขจากเซิร์ฟเวอร์)
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { AlertTriangle, CalendarDays, ListChecks, Loader2, Mail, Save, Store, Users, Wallet } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiDate, formatThaiDayLong } from '@/lib/format'
import { coupleTitle, type SeatSide } from '@/lib/seating'
import { SIDE_SHORT, TONE, prioTone } from '@/components/seating/guests/guestUx'
import {
  PLAN_NO_MONEY_MSG, PLAN_PERIODS, PLAN_TASK_STATUS_LABEL, PLAN_VENDOR_STATUSES, PLAN_VENDOR_STATUS_LABEL,
  planCategoryName, planCountdown, planDueText, planIsDayKey, planMoney, planTodayKey,
  type PlanBundle, type PlanGuestSummary, type PlanOverviewProps, type PlanRunner, type PlanSettingsInput, type PlanTask, type PlanToast,
} from '../contract'
import { Bar, DialogError, dialogErr, type DialogErr } from '../budget/budgetBits'
import { readCount } from '../budget/budgetUi'
import { PLAN_GUEST_SIDES, planGuestSummary } from './guestSummary'
import CountUp from '@/components/motion/CountUp'

/** งานที่ยังไม่เสร็จ (todo/doing) เรียงตามวันครบกำหนด → ลำดับ — ไม่เกิน n รายการ */
export function nextTasks(tasks: readonly PlanTask[], n = 5): PlanTask[] {
  return tasks
    .filter(t => t.status === 'todo' || t.status === 'doing')
    .slice()
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.sort - b.sort || a.id.localeCompare(b.id)))
    .slice(0, n)
}

const COUNT_FMT = (n: number) => n.toLocaleString('en-US')

export default function OverviewPanel({ event, data, locked, run, notify, parties, onGo }: PlanOverviewProps) {
  const today = planIsDayKey(data.today) ? data.today : planTodayKey()
  const cd = event.event_date ? planCountdown(event.event_date, today) : null
  const tasks = data.summary.tasks
  const money = data.summary.money
  const vendors = data.summary.vendors
  const guests = useMemo(() => planGuestSummary(parties, data.book), [parties, data.book])
  const upcoming = useMemo(() => nextTasks(data.tasks), [data.tasks])
  const [quotaOpen, setQuotaOpen] = useState(false)

  return (
    <div className="space-y-4">
      {/* หัว: คู่บ่าวสาว + วันงาน + นับถอยหลัง */}
      <section className="card p-4 sm:p-5" aria-label="วันงาน">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="break-words text-lg font-semibold text-gray-900">{coupleTitle(event)}</p>
            <p className="flex items-center gap-1 text-sm text-gray-700">
              <CalendarDays {...ICON_SM} />
              {event.event_date ? formatThaiDayLong(event.event_date) : 'ยังไม่ได้ตั้งวันงาน'}
            </p>
          </div>
          {cd && cd.kind !== 'unknown' && (
            <span
              className={clsx(
                'chip border text-base font-semibold',
                cd.kind === 'before' && 'bg-brand-50 text-brand-800 border-brand-200',
                cd.kind === 'today' && 'bg-green-50 text-green-800 border-green-200',
                cd.kind === 'after' && 'bg-gray-100 text-gray-700 border-gray-200',
              )}
            >
              {cd.text}
            </span>
          )}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* เช็คลิสต์ */}
        <section className="card p-4 sm:p-5 space-y-3" aria-label="ความคืบหน้าเช็คลิสต์">
          <div className="flex items-center justify-between gap-2">
            <h3 className="section-title flex items-center gap-2"><ListChecks {...ICON_SM} />เช็คลิสต์</h3>
            {tasks.overdue > 0 && (
              <span className="chip border bg-red-50 text-red-700 border-red-200">เลยกำหนด {COUNT_FMT(tasks.overdue)} งาน</span>
            )}
          </div>
          {tasks.total === 0 ? (
            <p className="text-sm text-gray-600">ยังไม่มีงานในเช็คลิสต์</p>
          ) : (
            <>
              <div className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm text-gray-700">เสร็จ {COUNT_FMT(tasks.done)} จาก {COUNT_FMT(tasks.countable)} งาน</p>
                  <p className="text-lg font-semibold tabular-nums text-gray-900"><CountUp text={tasks.percent === null ? '—' : `${tasks.percent}%`} /></p>
                </div>
                <Bar pct={tasks.percent ?? 0} tone={tasks.percent === 100 ? 'green' : 'brand'} label={`เช็คลิสต์เสร็จ ${tasks.percent ?? 0}%`} />
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {tasks.by_period.filter(p => p.total > 0).map(p => {
                  const def = PLAN_PERIODS.find(d => d.key === p.period)
                  return (
                    <li key={p.period} className="rounded-lg border border-gray-200 px-3 py-2 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="min-w-0 break-words text-gray-800">{def?.label ?? p.period}</span>
                        <span className="tabular-nums text-gray-700">{COUNT_FMT(p.done)}/{COUNT_FMT(p.countable)}</span>
                      </div>
                      <Bar pct={p.percent ?? 0} tone={p.overdue > 0 ? 'red' : p.percent === 100 ? 'green' : 'brand'} label={`${def?.label ?? p.period} ${p.percent ?? 0}%`} />
                      {p.overdue > 0 && <p className="text-xs font-medium text-red-700">เลยกำหนด {COUNT_FMT(p.overdue)} งาน</p>}
                    </li>
                  )
                })}
              </ul>
            </>
          )}
          {upcoming.length > 0 && (
            <div className="space-y-1">
              <p className="text-sm font-semibold text-gray-800">งานถัดไป</p>
              <ul className="divide-y divide-gray-100">
                {upcoming.map(t => (
                  <li key={t.id} className="flex items-start justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0 break-words text-gray-900">
                      {t.title}
                      <span className="block text-xs text-gray-600">{planCategoryName(data.categories, t.category_id)} · {PLAN_TASK_STATUS_LABEL[t.status]}</span>
                    </span>
                    <span className={clsx('shrink-0 text-right text-xs', t.overdue ? 'font-medium text-red-700' : 'text-gray-600')}>
                      {formatThaiDate(t.due)}
                      <span className="block">{planDueText(t.due, today)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => onGo('checklist')}>ไปที่เช็คลิสต์</button>
        </section>

        {/* เวนเดอร์ */}
        <section className="card p-4 sm:p-5 space-y-3" aria-label="สรุปเวนเดอร์">
          <h3 className="section-title flex items-center gap-2"><Store {...ICON_SM} />เวนเดอร์</h3>
          {vendors.total === 0 ? (
            <p className="text-sm text-gray-600">ยังไม่มีเวนเดอร์</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {PLAN_VENDOR_STATUSES.filter(s => vendors.by_status[s] > 0).map(s => (
                  <span key={s} className={clsx('chip border', s === 'booked' ? 'bg-green-50 text-green-800 border-green-200' : s === 'declined' ? 'bg-gray-100 text-gray-600 border-gray-200' : 'bg-white text-gray-800 border-gray-200')}>
                    {PLAN_VENDOR_STATUS_LABEL[s]} {COUNT_FMT(vendors.by_status[s])}
                  </span>
                ))}
              </div>
              <ul className="space-y-1 text-sm">
                {vendors.by_category.filter(r => r.listed > 0).map(r => (
                  <li key={r.category_id ?? 'none'} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-words text-gray-800">{planCategoryName(data.categories, r.category_id)}</span>
                    <span className={clsx('shrink-0 tabular-nums', r.booked > 0 ? 'text-green-800' : 'text-gray-600')}>
                      มี {COUNT_FMT(r.listed)} · จองแล้ว {COUNT_FMT(r.booked)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => onGo('vendors')}>ไปที่เวนเดอร์</button>
        </section>
      </div>

      {/* ยอดเงิน */}
      {money ? (
        <section className="space-y-3" aria-label="สรุปยอดเงิน">
          <h3 className="section-title flex items-center gap-2"><Wallet {...ICON_SM} />งบ & การจ่ายเงิน</h3>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Stat label="งบประมาณตั้งต้น" value={money.budget_total === null ? 'ยังไม่ตั้ง' : planMoney(money.budget_total)} />
            <Stat label="ยอดใช้จริง" value={planMoney(money.total.actual)} />
            <Stat label="จ่ายแล้ว" value={planMoney(money.total.paid)} />
            <Stat label="ยังไม่จ่าย" value={planMoney(money.total.unpaid)} sub={`${COUNT_FMT(money.unpaid_count)} รายการ`} />
            <Stat
              label="ค้างจ่ายเลยกำหนด"
              value={planMoney(money.total.overdue)}
              sub={`${COUNT_FMT(money.overdue_count)} รายการ`}
              red={money.overdue_count > 0}
            />
            <Stat
              label="งบคงเหลือ"
              value={money.remaining === null ? '—' : planMoney(money.remaining)}
              sub={money.remaining !== null && money.remaining < 0 ? 'เกินงบ' : money.remaining === null ? 'ยังไม่ตั้งงบ' : undefined}
              red={money.remaining !== null && money.remaining < 0}
            />
          </div>

          <div className="card p-4 sm:p-5 space-y-2">
            <p className="text-sm font-semibold text-gray-800">รายการจ่ายที่ต้องสนใจ</p>
            {money.alerts.length === 0 ? (
              <p className="text-sm text-gray-600">ไม่มีรายการค้างจ่าย</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {money.alerts.map(a => (
                  <li key={a.payment_id} className="flex items-start justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0 break-words text-gray-900">
                      {a.state === 'overdue' && <AlertTriangle {...ICON_SM} className="mr-1 inline text-red-700" aria-hidden="true" />}
                      {a.title}
                      <span className="block text-xs text-gray-600">{a.vendor_name ?? 'ไม่ระบุเวนเดอร์'} · {planCategoryName(data.categories, a.category_id)}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-semibold tabular-nums text-gray-900">{planMoney(a.amount)}</span>
                      <span className={clsx('block text-xs', a.state === 'overdue' ? 'font-medium text-red-700' : 'text-gray-600')}>
                        {a.due_date ? `${formatThaiDate(a.due_date)} · ${planDueText(a.due_date, today)}` : 'ไม่ระบุวันครบกำหนด'}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => onGo('budget')}>
              ดูทั้งหมด{money.alerts_total > 0 ? ` (${COUNT_FMT(money.alerts_total)})` : ''}
            </button>
          </div>

          <div className="card p-4 sm:p-5 space-y-2" aria-label="ยอดซองเทียบค่าใช้จ่าย">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-800"><Mail {...ICON_SM} />ยอดซองเทียบค่าใช้จ่าย</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Mini label="ยอดซอง" value={planMoney(money.envelope.sum)} sub={`${COUNT_FMT(money.envelope.count)} ซอง`} />
              <Mini label="ค่าใช้จ่าย (ใช้จริง)" value={planMoney(money.total.actual)} />
              <Mini
                label={money.envelope.net >= 0 ? 'ซองมากกว่าค่าใช้จ่าย' : 'ค่าใช้จ่ายมากกว่าซอง'}
                value={planMoney(money.envelope.net)}
                tone={money.envelope.net >= 0 ? 'green' : 'red'}
              />
            </div>
          </div>
        </section>
      ) : (
        <p className="alert-info">{PLAN_NO_MONEY_MSG}</p>
      )}

      {/* แขก */}
      <GuestCard guests={guests} locked={locked} onQuota={() => setQuotaOpen(true)} />

      {quotaOpen && <QuotaDialog data={data} run={run} notify={notify} onClose={() => setQuotaOpen(false)} />}
    </div>
  )
}

function Stat({ label, value, sub, red }: { label: string; value: string; sub?: string; red?: boolean }) {
  return (
    <div className="stat-card justify-start">
      <p className="stat-label">{label}</p>
      <p className={clsx('stat-value tabular-nums break-words', red && 'text-red-700')}><CountUp text={value} /></p>
      {sub && <p className={clsx('stat-sub', red && 'text-red-700')}>{sub}</p>}
    </div>
  )
}

function Mini({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'green' | 'red' }) {
  return (
    <div className="rounded-lg border border-gray-200 px-3 py-2">
      <p className="text-xs text-gray-600">{label}</p>
      <p className={clsx('font-semibold tabular-nums', tone === 'green' ? 'text-green-800' : tone === 'red' ? 'text-red-700' : 'text-gray-900')}><CountUp text={value} /></p>
      {sub && <p className="text-xs text-gray-600">{sub}</p>}
    </div>
  )
}

function AnswerBar({ yes, no, wait }: { yes: number; no: number; wait: number }) {
  const all = yes + no + wait
  if (all <= 0) return null
  const part = (n: number) => ({ width: `${(n / all) * 100}%` })
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
      <div className="grow-x flex h-full gap-0.5">
        {yes > 0 && <span className="h-full rounded-full bg-green-500" style={part(yes)} />}
        {no > 0 && <span className="h-full rounded-full bg-red-500" style={part(no)} />}
        {wait > 0 && <span className="h-full rounded-full bg-gray-300" style={part(wait)} />}
      </div>
    </div>
  )
}

function GuestCard({ guests, locked, onQuota }: { guests: PlanGuestSummary; locked: boolean; onQuota: () => void }) {
  const t = guests.total
  return (
    <section className="card p-4 sm:p-5 space-y-3" aria-label="สรุปแขก">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="section-title flex items-center gap-2"><Users {...ICON_SM} />แขก</h3>
        <button type="button" className="btn-secondary" disabled={locked} onClick={onQuota}>ตั้งโควตาแขก</button>
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        {guests.sides.map(s => (
          <div key={s.side} className="rounded-lg border border-gray-200 px-3 py-2 space-y-1">
            <p className="text-sm font-semibold text-gray-900">{SIDE_SHORT[s.side]}</p>
            <p className="text-sm tabular-nums text-gray-800">
              เชิญ {COUNT_FMT(s.people)} คน{s.quota !== null ? ` / โควตา ${COUNT_FMT(s.quota)}` : ''}
              {s.over !== null && s.over > 0 && <span className="ml-1 font-semibold text-red-700">เกิน {COUNT_FMT(s.over)}</span>}
            </p>
            {/* สัดส่วนคำตอบ: เขียว = มา · แดง = ไม่มา · เทา = ยังไม่ตอบ (ตัวเลขอยู่บรรทัดล่าง) */}
            <AnswerBar yes={s.yes} no={s.no} wait={s.pending + s.maybe} />
            <p className="text-xs tabular-nums text-gray-600">
              มา {COUNT_FMT(s.yes)} · ไม่มา {COUNT_FMT(s.no)} · ยังไม่ตอบ {COUNT_FMT(s.pending + s.maybe)} · {COUNT_FMT(s.parties)} รายชื่อ
            </p>
          </div>
        ))}
      </div>
      <p className="text-sm tabular-nums text-gray-800">
        รวม {COUNT_FMT(t.people)} คน ({COUNT_FMT(t.parties)} รายชื่อ){t.quota !== null ? ` · โควตารวม ${COUNT_FMT(t.quota)}` : ''}
        {t.over !== null && t.over > 0 && <span className="ml-1 font-semibold text-red-700">เกิน {COUNT_FMT(t.over)}</span>}
      </p>
      <div className="flex flex-wrap gap-2" aria-label="ความสำคัญของแขก">
        {guests.priority.map(p => (
          <span key={p.letter ?? 'none'} className={clsx('chip border', p.letter ? TONE[prioTone(p.letter)].chip : TONE.neutral.chip)}>
            {p.letter ? `ความสำคัญ ${p.letter}` : 'ไม่ระบุ'} · {COUNT_FMT(p.parties)} รายชื่อ / {COUNT_FMT(p.people)} คน
          </span>
        ))}
      </div>
      {guests.review > 0 && <p className="text-sm text-gray-700">รอตรวจ {COUNT_FMT(guests.review)} รายชื่อ (ยังไม่นับในยอด)</p>}
    </section>
  )
}

const QUOTA_KEY: Readonly<Record<SeatSide, 'quota_groom' | 'quota_bride' | 'quota_both'>> = {
  groom: 'quota_groom',
  bride: 'quota_bride',
  both: 'quota_both',
}

/** อ่านช่องโควตา → ข้อมูลที่จะส่ง (เฉพาะช่องที่เปลี่ยน ; ว่าง = ไม่ตั้ง) */
export function quotaPatch(
  text: Readonly<Record<SeatSide, string>>,
  book: Pick<PlanBundle['book'], 'quota_groom' | 'quota_bride' | 'quota_both' | 'settings_at'>,
): { error: string } | { patch: PlanSettingsInput | null } {
  const patch: PlanSettingsInput = { settings_at: book.settings_at }
  let changed = false
  for (const side of PLAN_GUEST_SIDES) {
    const r = readCount(text[side], `โควตา${SIDE_SHORT[side]}`, 0, 100000)
    if (r.error) return { error: r.error }
    const key = QUOTA_KEY[side]
    if (r.value !== book[key]) {
      patch[key] = r.value
      changed = true
    }
  }
  return { patch: changed ? patch : null }
}

function QuotaDialog({ data, run, notify, onClose }: { data: PlanBundle; run: PlanRunner; notify: (t: PlanToast) => void; onClose: () => void }) {
  // โควตา + เวอร์ชันตอนเปิดหน้าต่าง (รอบอัปเดตอัตโนมัติไม่เปลี่ยนเวอร์ชันที่จะส่ง)
  const [base] = useState(() => data.book)
  const [text, setText] = useState<Record<SeatSide, string>>(() => ({
    groom: base.quota_groom === null ? '' : String(base.quota_groom),
    bride: base.quota_bride === null ? '' : String(base.quota_bride),
    both: base.quota_both === null ? '' : String(base.quota_both),
  }))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<DialogErr | null>(null)
  const busyRef = useRef(false)

  async function save() {
    if (busyRef.current) return
    const out = quotaPatch(text, base)
    if ('error' in out) { setErr({ text: out.error, warn: false, conflict: false }); return }
    if (!out.patch) { onClose(); return }
    busyRef.current = true
    setBusy(true)
    setErr(null)
    try {
      const res = await run('wplan_save_settings', { p_event_id: data.event_id, p: out.patch })
      if (!res.ok) { setErr(dialogErr(res)); return }
      notify({ ok: true, text: 'บันทึกโควตาแขกแล้ว' })
      onClose()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title="ตั้งโควตาแขก"
      subtitle="จำนวนคนที่แต่ละฝ่ายเชิญได้ — ว่าง = ไม่ตั้ง"
      icon={<Users {...ICON_SM} />}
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
      <form className="space-y-3" onSubmit={e => { e.preventDefault(); void save() }}>
        {PLAN_GUEST_SIDES.map(side => (
          <div key={side}>
            <label htmlFor={`plan-quota-${side}`} className="field-label">โควตา{SIDE_SHORT[side]} (คน)</label>
            <input
              id={`plan-quota-${side}`}
              className="input text-base tabular-nums"
              inputMode="numeric"
              autoComplete="off"
              value={text[side]}
              disabled={busy}
              onChange={e => { const v = e.target.value; setText(cur => ({ ...cur, [side]: v })); setErr(null) }}
            />
          </div>
        ))}
        <button type="submit" className="sr-only">บันทึก</button>
      </form>
    </DialogShell>
  )
}
