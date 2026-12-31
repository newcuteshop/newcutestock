'use client'
// หน้าการเงินของร้านเช่ารถ: พนักงานดูทีละวัน · ผู้จัดการดูได้ทุกช่วง (ฐานข้อมูลบังคับซ้ำใน car_money)
import { useEffect, useId, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Ban, ChevronLeft, ChevronRight, Coins, Loader2, Plus, ReceiptText, RefreshCw, Wallet } from 'lucide-react'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import StatCard from '@/components/cars/kit/StatCard'
import ReasonDialog from '@/components/cars/kit/ReasonDialog'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { DateField } from '@/components/wedding/booking-form/fields'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import TabBar, { tabPanelProps } from '@/components/wedding/settings/TabBar'
import { CAR_EXPENSE_LABEL, CAR_PAY_KIND_LABEL, type CarBoot, type CarExpense, type CarPayment } from '@/lib/cars'
import { carRpc, type CarResult } from '@/lib/carsRpc'
import { addDaysToKey, baht, bangkokDateKey, daysBetweenKeys, formatThaiDate, formatThaiDayLong, isDayKey } from '@/lib/format'
import { round2 } from '@/lib/money'
import ExpenseDialog from './ExpenseDialog'
import MoneyExports from './MoneyExports'
import { ExpenseList, PaymentList } from './MoneyLists'
import MoneySummary, { NO_COUNT, type Count } from './MoneySummary'
import RangeBar, { rangeText } from './RangeBar'
import { moneyRange, moneySum, parseMoney, type MoneyData } from './moneySum'
import { setQuery, useRangeData, useToday, type RangeFirst } from './useRangeData'

type Tab = 'sum' | 'pay' | 'exp'
const TABS = [{ key: 'sum', label: 'สรุปยอด', icon: Wallet }, { key: 'pay', label: 'รับ-คืนเงิน', icon: ArrowLeftRight }, { key: 'exp', label: 'ค่าใช้จ่าย', icon: ReceiptText }] as const

async function getMoney(from: string, to: string): Promise<CarResult<MoneyData>> {
  const res = await carRpc('car_money', { p_from: from, p_to: to })
  return res.ok ? { ok: true, data: parseMoney(res.data) } : res
}

export default function MoneyClient({ boot, me, first, heldNow }: {
  boot: CarBoot
  me: string // id ผู้ใช้ (พนักงานยกเลิก/แก้ได้เฉพาะของตัวเองที่ลงวันนี้)
  first: RangeFirst<MoneyData>
  heldNow: number | null
}) {
  const router = useRouter()
  const today = useToday(boot.today)
  const { want, view, loading, error, load } = useRangeData(getMoney, first, q => moneyRange(q, boot.today, boot.manager))
  const [tab, showTab] = useState<Tab>('sum')
  const setTab = (t: Tab) => { showTab(t); setQuery({ tab: t === 'sum' ? '' : t }) }
  useEffect(() => { const t = new URLSearchParams(window.location.search).get('tab'); if (t === 'pay' || t === 'exp') showTab(t) }, []) // ย้อนกลับมา = แท็บเดิม
  const [counts, setCounts] = useState<Record<string, Count>>({}) // เงินสดที่นับไว้ของแต่ละวัน สลับแท็บไปเช็กรายการแล้วไม่หาย
  const [edit, setEdit] = useState<CarExpense | 'new' | null>(null)
  const [voiding, setVoiding] = useState<{ pay: CarPayment } | { exp: CarExpense } | null>(null)
  const [toast, setToast] = useToast()
  const { manager, cars } = boot

  const mine = (r: { by_id: string | null; created_at: string; void_at: string | null }) => !r.void_at && (manager || (r.by_id === me && bangkokDateKey(r.created_at) === today))
  const go = (from: string, to = from) => void load(from, to)
  // ยอดเปลี่ยน = โหลดรายการใหม่ + ตัวเลขบนเมนูและเงินประกันที่ถือ (มาจากเซิร์ฟเวอร์)
  const changed = (text: string) => { setToast({ ok: true, text }); void load(want.from, want.to); router.refresh() }

  const single = want.from === want.to
  const s = view && moneySum(view.data)
  const voidRow = voiding && ('pay' in voiding ? voiding.pay : voiding.exp)

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0"><h1 className="page-title">การเงิน</h1><p className="page-subtitle">เงินรับ-คืนลูกค้า ค่าใช้จ่าย และนับเงินสดปิดวัน</p></div>
        <div className="page-actions"><button type="button" className="btn-primary" onClick={() => setEdit('new')}><Plus {...ICON_SM} />ลงค่าใช้จ่าย</button></div>
      </div>

      {manager && <RangeBar daily from={want.from} to={want.to} today={today} loading={loading} onPick={go} />}
      <DayStep day={single ? want.from : null} today={today} onGo={go}>
        {manager
          ? <p className="text-center font-semibold text-gray-900" aria-live="polite">{single ? `${formatThaiDayLong(want.from)}${want.from === today ? ' (วันนี้)' : ''}` : `${rangeText(want.from, want.to)} (${(daysBetweenKeys(want.from, want.to) + 1).toLocaleString('en-US')} วัน)`}</p>
          : <DayPick day={want.from} today={today} onGo={go} />}
      </DayStep>

      {error && (
        <div className="space-y-2">
          <DialogMessage tone="err" text={view ? `${error}\nตัวเลขด้านล่างเป็นของ ${rangeText(view.from, view.to)}` : error} />
          <button type="button" className="btn-secondary" onClick={() => go(want.from, want.to)}><RefreshCw {...ICON_SM} />ลองอีกครั้ง</button>
        </div>
      )}
      {!view && loading && <p role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-gray-600"><Loader2 {...ICON} className="animate-spin" />กำลังโหลดยอด...</p>}

      {view && s && (
        <div aria-busy={loading} className={clsx('space-y-4 sm:space-y-6', loading && 'opacity-60')}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:gap-6">
            <StatCard hot label="รายได้" value={baht(s.income)} sub="ไม่รวมเงินประกัน" icon={Coins} tone={s.income < 0 ? 'neg' : undefined} />
            <StatCard label="เงินเข้าจริง" value={baht(s.in)} sub={s.depIn > 0 ? `เป็นเงินประกัน ${baht(s.depIn)}` : 'โอน เงินสด บัตร'} icon={ArrowDownLeft} />
            <StatCard label="คืนลูกค้า" value={baht(s.out)} sub={s.depOut > 0 ? `เป็นเงินประกัน ${baht(s.depOut)}` : undefined} icon={ArrowUpRight} />
            {manager
              ? <StatCard label="ค่าใช้จ่าย" value={baht(s.expense)} sub={`${s.income < s.expense ? 'ขาดทุน' : 'กำไร'} ${baht(Math.abs(round2(s.income - s.expense)))}`} icon={ReceiptText} />
              : <StatCard label="ค่าใช้จ่ายที่คุณลง" value={baht(s.expense)} icon={ReceiptText} />}
          </div>

          <TabBar tabs={TABS} value={tab} onChange={setTab} idPrefix="car-money" label="ส่วนของหน้าการเงิน" />
          <div {...tabPanelProps('car-money', tab)}>
            {tab === 'sum' && <MoneySummary data={view.data} sums={s} day={view.from === view.to ? view.from : null} manager={manager} heldNow={heldNow} onDay={go} count={counts[view.from] ?? NO_COUNT} onCount={c => setCounts(o => ({ ...o, [view.from]: c }))} />}
            {tab === 'pay' && (
              <Card title="รายการรับ-คืนเงิน" count={view.data.payments.length} aside={manager && <MoneyExports from={view.from} to={view.to} cars={cars} income={s.income} disabled={loading} onResult={setToast} onStale={() => go(view.from, view.to)} />}>
                <PaymentList key={`${view.from}${view.to}`} rows={view.data.payments} cars={cars} single={view.from === view.to} canVoid={mine} onVoid={pay => setVoiding({ pay })} />
              </Card>
            )}
            {tab === 'exp' && (
              <Card title={manager ? 'ค่าใช้จ่าย' : 'ค่าใช้จ่ายที่คุณลง'} count={view.data.expenses.length} aside={manager && <MoneyExports from={view.from} to={view.to} cars={cars} expense={s.expense} disabled={loading} onResult={setToast} onStale={() => go(view.from, view.to)} />}>
                <ExpenseList rows={view.data.expenses} cars={cars} single={view.from === view.to} canEdit={mine} onEdit={setEdit} onVoid={exp => setVoiding({ exp })} onAdd={() => setEdit('new')} />
              </Card>
            )}
          </div>
          <p className="field-hint">ทุกยอดนับตามวันที่เงินเข้า-ออกจริง ไม่ใช่วันที่เช่ารถ รายการที่ยกเลิกแล้วไม่นับ</p>
        </div>
      )}

      {edit && (
        <ExpenseDialog cars={cars} today={today} day={edit === 'new' && single ? want.from : undefined} initial={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} onSaved={e => {
          setEdit(null)
          setTab('exp')
          changed(`บันทึกค่าใช้จ่าย ${baht(e.amount)} แล้ว${e.day < want.from || e.day > want.to ? ` ดูได้ที่วันที่ ${formatThaiDate(e.day)}` : ''}`)
        }} />
      )}
      {voiding && voidRow && (
        <ReasonDialog title="ยกเลิกรายการนี้" icon={<Ban {...ICON_SM} />} label="ยกเลิกเพราะอะไร" quickReasons={['ลงซ้ำ', 'ใส่ยอดผิด', 'เลือกผิดรายการ']} confirmLabel="ยกเลิกรายการ" keep={'exp' in voiding ? 'แสดงใต้รายการที่ยกเลิก' : undefined} onClose={() => setVoiding(null)}
          onSubmit={async reason => {
            const res = 'pay' in voiding ? await carRpc('car_void_payment', { p_pay: voiding.pay.id, p_reason: reason }) : await carRpc('car_void_expense', { p_id: voiding.exp.id, p_reason: reason })
            if (!res.ok) return { error: res.error }
            setVoiding(null)
            changed('ยกเลิกรายการแล้ว')
            return null
          }}>
          <p><b>{'pay' in voiding ? `${CAR_PAY_KIND_LABEL[voiding.pay.kind]} ${voiding.pay.code ?? ''}` : CAR_EXPENSE_LABEL[voiding.exp.cat]} {baht(voidRow.amount)}</b></p>
          <p>{'pay' in voiding ? 'ยอดค้างและเงินประกันของใบเช่านี้จะคิดใหม่ทันที' : 'รายการนี้จะไม่นับเป็นค่าใช้จ่าย'} รายการยังแสดงอยู่ให้ตรวจย้อนหลัง ถ้ายกเลิกผิดต้องลงใหม่</p>
        </ReasonDialog>
      )}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

function Card({ title, count, aside, children }: { title: string; count: number; aside: ReactNode; children: ReactNode }) {
  return (
    <section className="card overflow-hidden" aria-label={title}>
      <div className="card-header flex-wrap"><h2 className="section-title">{title} <span className="chip tabular-nums">{count.toLocaleString('en-US')} รายการ</span></h2>{aside}</div>
      {children}
    </section>
  )
}

/** ปุ่มวันก่อน/วันถัดไป (เฉพาะตอนดูวันเดียว) */
function DayStep({ day, today, onGo, children }: { day: string | null; today: string; onGo(day: string): void; children: ReactNode }) {
  return (
    <div className="flex items-center justify-center gap-2">
      {day && <button type="button" className="btn-icon" aria-label="วันก่อนหน้า" onClick={() => onGo(addDaysToKey(day, -1))}><ChevronLeft {...ICON} /></button>}
      <div className="min-w-0 flex-1 sm:max-w-sm">{children}</div>
      {day && <button type="button" className="btn-icon" aria-label="วันถัดไป" disabled={day >= today} onClick={() => onGo(addDaysToKey(day, 1))}><ChevronRight {...ICON} /></button>}
    </div>
  )
}
/** พนักงานเลือกวัน: พิมพ์ปีทีละตัวได้ (ค่าที่ยังไม่ครบไม่ถูกโหลด) */
function DayPick({ day, today, onGo }: { day: string; today: string; onGo(day: string): void }) {
  const [draft, setDraft] = useState(day)
  useEffect(() => setDraft(day), [day])
  return <DateField id={useId()} label={day === today ? 'ยอดวันนี้' : 'ยอดของวันที่'} max={today} value={draft} error={draft > today ? 'เลือกได้ถึงวันนี้' : null} onChange={v => { setDraft(v); if (isDayKey(v) && v >= '2020' && v <= today) onGo(v) }} />
}
