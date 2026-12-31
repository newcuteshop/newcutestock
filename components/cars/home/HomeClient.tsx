'use client'
// ภาพรวมวันนี้: ตัวเลขของวัน → เรื่องที่ต้องทำตอนนี้ → ตารางรถออก/รถคืน → ตำแหน่งที่ลูกค้าแชร์ → รถว่าง + เอกสารรถ → รายได้ (ผู้จัดการ)
// อ่านอย่างเดียว ทุกปุ่มพาไปหน้าที่ลงมือทำ ; กลับมาที่แท็บหลังทิ้งไว้เกิน 1 นาที = โหลดใหม่เอง
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import {
  AlertTriangle, ArrowDownLeft, ArrowUpRight, Banknote, CalendarClock, Contact, CalendarDays, CalendarPlus, Car as CarIcon, CheckCircle2, ChevronRight,
  FileSignature, FileWarning, Hourglass, KeyRound, ListChecks, Phone, Plus, ReceiptText, RefreshCw, Scale, ShieldCheck, TrendingUp, Wallet, type LucideIcon,
} from 'lucide-react'
import { carAlerts, carTitle, carWhen, type CarBoot, type CarHome, type Car } from '@/lib/cars'
import { coverPath } from '@/lib/carModelPhotos'
import { placeName } from '@/lib/carsPlace'
import { carPublicUrl } from '@/lib/carsServer'
import { addDaysToKey, baht, formatThaiDate, formatThaiDayLong } from '@/lib/format'
import { round2 } from '@/lib/money'
import { ICON, ICON_SM } from '@/components/theme/icons'
import StatCard from '@/components/cars/kit/StatCard'
import { RentalAlerts, StatusBadge } from '@/components/cars/kit/ui'
import CarWhereCard from '@/components/cars/link/CarWhereCard'
import { eventsOf, newRentalHref, nextHalf, timeOf, type CarEvent } from '@/components/cars/calendar/calendarModel'
import { useNow } from '@/components/rental/calendar/useNow'
import ContractInfo, { contractInfo } from './ContractInfo'
import IncomeChart from './IncomeChart'
import StartGuide from './StartGuide'
import { freeNow, todoList, type TodoRow } from './homeModel'

const PREVIEW = 6
const TODO_ICON: Record<TodoRow['kind'], LucideIcon> = {
  overdue: AlertTriangle, slip: ReceiptText, info: Contact, late_pickup: CalendarClock, hold: Hourglass, contract: FileSignature, due: Banknote, refund: Banknote, deposit: ShieldCheck,
}

export default function HomeClient({ boot, home }: { boot: CarBoot; home: CarHome }) {
  const router = useRouter()
  const [loading, startTransition] = useTransition()
  const [all, setAll] = useState(false)
  const loadedAt = useRef(0)
  const now = useNow(30_000) ?? (Date.parse(home.now) || 0)

  useEffect(() => { loadedAt.current = Date.now() }, [home])
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible' && Date.now() - loadedAt.current > 60_000) startTransition(() => router.refresh()) }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [router])

  const byId = new Map(boot.cars.map(c => [c.id, c]))
  const { rows, blocks, today } = home
  const tomorrow = addDaysToKey(today, 1)
  const events = eventsOf(rows, today), out = events.filter(e => e.kind === 'out'), back = events.filter(e => e.kind === 'in')
  const done = (list: CarEvent[], word: string) => (list.length === 0 ? 'ไม่มีคิว' : `${word}แล้ว ${list.filter(e => e.done).length} เหลือ ${list.filter(e => !e.done).length}`)
  const renting = new Set(rows.filter(r => r.status === 'out').map(r => r.car_id))
  const todos = todoList(rows, now), free = freeNow(boot.cars, rows, blocks, now), papers = carAlerts(boot.cars, today)
  const profit = round2((home.income_month ?? 0) - (home.expense_month ?? 0))
  const info = boot.manager ? contractInfo(boot) : []
  const from = nextHalf(now) // จองคันที่ว่างตอนนี้ = เริ่มครึ่งชั่วโมงถัดไป
  const month = home.income_month !== undefined   // คีย์นี้มาเฉพาะผู้จัดการ

  const head = (
    <div className="page-header">
      <div className="min-w-0"><h1 className="page-title">ภาพรวมวันนี้</h1><p className="page-subtitle">{formatThaiDayLong(today)}</p></div>
      {boot.cars.length > 0 && (
        <div className="page-actions">
          <Link href="/cars/rentals/new" className="btn-primary flex-1 px-4 sm:flex-none"><Plus {...ICON_SM} />จองรถ</Link>
          <Link href="/cars/calendar" className="btn-secondary flex-1 px-4 sm:flex-none"><CalendarDays {...ICON_SM} />ปฏิทินรถ</Link>
          <button type="button" onClick={() => startTransition(() => router.refresh())} disabled={loading} className="btn-icon btn-icon-plain shrink-0" aria-label="โหลดข้อมูลใหม่"><RefreshCw {...ICON_SM} className={loading ? 'animate-spin' : undefined} /></button>
        </div>
      )}
    </div>
  )
  if (boot.cars.length === 0) return <div className="space-y-4 sm:space-y-6">{head}<StartGuide manager={boot.manager} setup={boot.settings.lessor_name.trim() !== ''} /></div>

  return (
    <div className="space-y-4 sm:space-y-6">
      {head}
      <ContractInfo rows={info} must />
      <div className={clsx('grid grid-cols-2 gap-3 sm:gap-4', month ? 'lg:grid-cols-3 2xl:grid-cols-6' : 'lg:grid-cols-4 xl:gap-6')}>
        <StatCard hot icon={ArrowUpRight} label="รถออกวันนี้" value={`${out.length} คัน`} sub={done(out, 'ส่ง')} />
        <StatCard icon={ArrowDownLeft} label="รับคืนวันนี้" value={`${back.length} คัน`} sub={done(back, 'รับ')} />
        <StatCard icon={KeyRound} label="กำลังเช่าอยู่" value={`${renting.size} คัน`} sub={`จากทั้งหมด ${boot.cars.filter(c => c.status !== 'off' || renting.has(c.id)).length} คัน`} />
        <StatCard icon={Wallet} label="รายได้วันนี้" value={baht(home.income_today)} sub="ไม่รวมเงินประกัน" tone={home.income_today < 0 ? 'neg' : undefined} />
        {month && <StatCard icon={TrendingUp} label="รายได้เดือนนี้" value={baht(home.income_month ?? 0)} sub={`เดือนก่อนทั้งเดือน ${baht(home.income_last ?? 0)}`} />}
        {month && <StatCard icon={Scale} label="กำไรเดือนนี้" value={baht(profit)} sub={`หักค่าใช้จ่าย ${baht(home.expense_month ?? 0)}`} tone={profit < 0 ? 'neg' : undefined} />}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-4 sm:space-y-6 xl:col-span-2">
          <Section id="car-todo" icon={ListChecks} title="ต้องทำตอนนี้" count={todos.length}>
            {todos.length === 0 ? (
              <p className="flex items-center gap-2 px-4 py-5 text-sm text-gray-700 sm:px-5"><CheckCircle2 {...ICON} className="shrink-0 text-emerald-700" />ไม่มีเรื่องค้าง</p>
            ) : (
              <ul className="divide-y divide-gray-200">
                {(all ? todos : todos.slice(0, PREVIEW)).map(t => <TodoItem key={t.row.id} t={t} car={byId.get(t.row.car_id)} />)}
              </ul>
            )}
            {todos.length > PREVIEW && <button type="button" onClick={() => setAll(v => !v)} className="btn-ghost w-full rounded-none border-t border-gray-200 text-sm">{all ? 'แสดงน้อยลง' : `ดูทั้งหมด ${todos.length} เรื่อง`}</button>}
          </Section>

          <Section id="car-jobs" icon={CalendarClock} title="ตารางรถออก-รถคืน">
            <DayJobs title="วันนี้" list={events} cars={byId} now={now} />
            <DayJobs title={`พรุ่งนี้ ${formatThaiDate(tomorrow)}`} list={eventsOf(rows, tomorrow)} cars={byId} now={now} />
          </Section>

          <CarWhereCard cars={byId} now={now} stamp={home.now} />
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Section id="car-free" icon={CarIcon} title="รถว่างตอนนี้" count={free.length}>
            {free.length === 0 ? (
              <div className="space-y-3 px-4 py-5 text-sm text-gray-700 sm:px-5"><p>ตอนนี้ไม่มีรถว่าง</p><Link href="/cars/calendar" className="btn-secondary px-4"><CalendarDays {...ICON_SM} />ดูวันว่างในปฏิทิน</Link></div>
            ) : (
              <ul className="divide-y divide-gray-200">
                {free.map(({ car, next }) => (
                  <li key={car.id} className="flex flex-wrap items-center gap-3 p-4 sm:px-5">
                    <span className="flex h-14 w-[4.5rem] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100 text-gray-500">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {coverPath(car) ? <img src={carPublicUrl(coverPath(car))} alt="" loading="lazy" className="h-full w-full object-cover" /> : <CarIcon {...ICON} />}
                    </span>
                    <div className="min-w-[9rem] flex-1">
                      <p className="break-words text-sm font-semibold text-gray-900">{carTitle(car)}</p>
                      <p className="text-xs text-gray-600">{car.rates[0] ? `${baht(car.rates[0].price)} ต่อวัน` : 'ยังไม่ได้ตั้งราคาค่าเช่า'}</p>
                      <p className="text-xs text-gray-600">{next ? `คิวถัดไป ${carWhen(next.start_at, true)}` : 'ยังไม่มีใบจองถัดไป'}</p>
                    </div>
                    <Link href={newRentalHref(car.id, from.day, undefined, from.time, from.time)} prefetch={false} className="btn-soft flex-1 whitespace-nowrap px-4 sm:flex-none"><CalendarPlus {...ICON_SM} />จองคันนี้</Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <ContractInfo rows={info} />
          {papers.length > 0 && (
            <Section id="car-papers" icon={FileWarning} title="เอกสารรถใกล้ถึงกำหนด" count={papers.length}>
              <ul className="divide-y divide-gray-200">
                {papers.map(p => (
                  <li key={`${p.car_id}-${p.kind}`}>
                    <Link href={`/cars/fleet/${p.car_id}`} prefetch={false} className="flex min-h-[56px] items-center gap-3 px-4 py-2.5 active:bg-gray-100 sm:px-5 [@media(hover:hover)]:hover:bg-gray-50">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-gray-900">{p.label} <span className={p.late ? 'text-red-700' : 'text-amber-800'}>{p.days === null ? (p.late ? 'ถึงระยะแล้ว' : 'ใกล้ถึงระยะ') : p.days < 0 ? `เลยมา ${-p.days} วัน` : p.days === 0 ? 'ถึงกำหนดวันนี้' : `อีก ${p.days} วัน`}</span></span>
                        <span className="block truncate text-xs text-gray-600">{carTitle(byId.get(p.car_id))}{p.day && ` · ${formatThaiDate(p.day)}`}</span>
                      </span>
                      <ChevronRight {...ICON_SM} className="shrink-0 text-gray-500" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>

      {home.days && <IncomeChart days={home.days} />}
    </div>
  )
}

function Section({ id, icon: Icon, title, count, children }: { id: string; icon: LucideIcon; title: string; count?: number; children: ReactNode }) {
  return (
    <section className="card overflow-hidden" aria-labelledby={id}>
      <div className="card-header"><h2 id={id} className="section-title min-w-0"><Icon {...ICON} /><span className="min-w-0">{title}{count ? <span className="ml-1 text-sm font-normal text-gray-600 tabular-nums">({count})</span> : null}</span></h2></div>
      {children}
    </section>
  )
}

function TodoItem({ t, car }: { t: TodoRow; car: Car | undefined }) {
  const Icon = TODO_ICON[t.kind], late = t.kind === 'overdue' || t.kind === 'late_pickup', tel = (t.row.phone ?? '').replace(/[^0-9+]/g, '')
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:px-5">
      <Link href={`/cars/rentals/${t.row.id}`} prefetch={false} className="flex min-w-0 flex-1 items-start gap-3">
        <span className={clsx('icon-bubble shrink-0', late ? 'icon-bubble-err' : 'icon-bubble-warn')} aria-hidden="true"><Icon {...ICON_SM} /></span>
        <span className="min-w-0">
          <span className={clsx('block font-semibold', late ? 'text-red-700' : 'text-gray-900')}>{t.title}</span>
          <span className="block break-words text-sm text-gray-700">{t.what}</span>
          <span className="mt-0.5 block break-words text-xs text-gray-600">{[t.row.name, carTitle(car), ...t.more].join(' · ')}</span>
        </span>
      </Link>
      <div className="flex shrink-0 gap-2">
        <Link href={`/cars/${t.handover ? 'handover' : 'rentals'}/${t.row.id}`} prefetch={false} className={clsx(late ? 'btn-primary' : 'btn-secondary', 'flex-1 px-4 sm:flex-none')}>{t.action}</Link>
        {tel && <a href={`tel:${tel}`} className="btn-icon shrink-0" aria-label={`โทรหา ${t.row.name}`}><Phone {...ICON_SM} /></a>}
      </div>
    </li>
  )
}

/** งานของ 1 วันตามเวลา — งานที่ยังไม่ทำเปิดหน้าส่ง/รับรถ, ทำแล้วเปิดใบเช่า */
function DayJobs({ title, list, cars, now }: { title: string; list: readonly CarEvent[]; cars: Map<string, Car>; now: number }) {
  return (
    <div className="border-b border-gray-200 last:border-b-0">
      <h3 className="bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-800 sm:px-5">{title}</h3>
      {list.length === 0 && <p className="px-4 py-4 text-sm text-gray-600 sm:px-5">ไม่มีรถออกหรือรถคืน</p>}
      <ul className="divide-y divide-gray-200">
        {list.map(e => (
          <li key={e.key}>
            <Link href={`/cars/${e.done ? 'rentals' : 'handover'}/${e.row.id}`} prefetch={false} className="flex min-h-[64px] items-start gap-3 px-4 py-3 active:bg-gray-100 sm:px-5 [@media(hover:hover)]:hover:bg-gray-50">
              <span className={clsx('w-12 shrink-0 pt-0.5 text-base font-semibold tabular-nums', e.done ? 'text-gray-500' : e.at < now ? 'text-red-700' : 'text-gray-900')}>{timeOf(e.at)}</span>
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-gray-900">{e.kind === 'out' ? <ArrowUpRight {...ICON_SM} /> : <ArrowDownLeft {...ICON_SM} />}{e.kind === 'out' ? 'ส่งรถ' : 'รับรถคืน'}</span>
                  {e.done ? <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800"><CheckCircle2 {...ICON_SM} size={14} />{e.kind === 'out' ? 'ส่งแล้ว' : 'รับคืนแล้ว'}</span> : <StatusBadge status={e.row.status} />}
                </span>
                <span className="block break-words text-sm text-gray-900">{carTitle(cars.get(e.row.car_id))}</span>
                <span className="block break-words text-xs text-gray-600">{[e.row.name, placeName(e.place), e.staff ? `${e.kind === 'out' ? 'คนส่ง' : 'คนรับ'} ${e.staff}` : e.done ? '' : 'ยังไม่ได้มอบหมายคน'].filter(Boolean).join(' · ')}</span>
                {!e.done && <RentalAlerts row={e.row} now={now} />}
              </span>
              <ChevronRight {...ICON_SM} className="mt-1 shrink-0 text-gray-500" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
