'use client'
// งานส่ง-รับรถ: เลยเวลาก่อน → วันนี้ตามเวลา → 7 วันข้างหน้าแยกวัน
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { AlertTriangle, CalendarPlus, CheckCircle2, ClipboardCheck, KeyRound, Loader2, MapPin, RefreshCw, UserRound } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { useNow } from '@/components/rental/calendar/useNow'
import { carSpan, carTitle, toBkkParts, type Car, type CarBoot } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { addDaysToKey, formatThaiDate, formatThaiDayLong } from '@/lib/format'
import { ContactRow } from './parts'
import { LIST_AHEAD, LIST_BACK, deviceStore, finishedOn, isMine, jobsOf, needsOf, pendingDrafts, placeLink, type Job, type JobRows } from './model'

const FILTERS = [['all', 'ทั้งหมด'], ['out', 'ส่งรถ'], ['done', 'รับรถ'], ['mine', 'งานของฉัน']] as const
type Filter = (typeof FILTERS)[number][0]
const FILTER_KEY = 'car-handover-filter'
const NEED_TONE = { err: 'bg-red-50 text-red-800', warn: 'bg-amber-50 text-amber-900', info: 'bg-gray-100 text-gray-700' } as const

export default function HandoverList({ boot, initial, staff }: { boot: CarBoot; initial: JobRows; staff: boolean }) {
  const [data, setData] = useState(initial)
  const [filter, setFilter] = useState<Filter>('all')
  const [drafts, setDrafts] = useState<ReadonlySet<string>>(() => new Set())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const seq = useRef(0)
  const now = useNow(30_000) ?? Date.parse(data.now), today = toBkkParts(now).day
  const cars = useMemo(() => new Map(boot.cars.map(c => [c.id, c])), [boot.cars])

  // ค่าที่จำไว้ในเครื่อง: อ่านหลังหน้าขึ้นแล้ว
  useEffect(() => {
    const saved = deviceStore()?.getItem(FILTER_KEY)
    if (FILTERS.some(f => f[0] === saved)) setFilter(saved as Filter)
  }, [])
  useEffect(() => setDrafts(pendingDrafts(deviceStore(), data.rows, Date.now())), [data])
  const choose = (f: Filter) => { setFilter(f); try { deviceStore()?.setItem(FILTER_KEY, f) } catch { /* แค่ไม่จำ */ } }

  const reload = useCallback(async () => {
    const me = ++seq.current, day = toBkkParts(Date.now()).day
    setLoading(true)
    setError('')
    const res = await carRpc<JobRows>('car_calendar', { p_from: addDaysToKey(day, -LIST_BACK), p_to: addDaysToKey(day, LIST_AHEAD) })
    if (me !== seq.current) return
    setLoading(false)
    if (res.ok) setData(res.data)
    else setError(res.error)
  }, [])
  // กลับมาที่หน้านี้หลังพักจอ: งานอาจเปลี่ยนไปแล้ว
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === 'visible') void reload() }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [reload])

  const all = jobsOf(data.rows, now, addDaysToKey(today, LIST_AHEAD))
  const fits = (j: Job, f: Filter) => f === 'all' || (f === 'mine' ? isMine(j, boot.me) : j.mode === f)
  const jobs = all.filter(j => fits(j, filter))
  const late = jobs.filter(j => j.late > 0), rest = jobs.filter(j => j.late === 0 && j.day <= today)
  const days = Array.from(new Set(jobs.filter(j => j.day > today).map(j => j.day)))
  const finished = finishedOn(data.rows, today)
  const cards = (list: Job[]) => <ul className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">{list.map(j => <JobCard key={j.row.id} job={j} car={cars.get(j.row.car_id)} now={now} today={today} draft={drafts.has(j.row.id)} before={j.mode === 'out' ? data.rows.find(x => x.car_id === j.row.car_id && x.status === 'out' && x.id !== j.row.id) : undefined} />)}</ul>

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[1fr_1fr_1fr_1.3fr] gap-1.5 sm:flex sm:gap-2" role="group" aria-label="เลือกงานที่จะดู">
        {FILTERS.map(([k, label]) => <button key={k} type="button" className="chip-toggle lift-hover lift-tab min-h-[48px] justify-center whitespace-nowrap px-1 sm:px-4" aria-pressed={filter === k} onClick={() => choose(k)}>{label} <span className="tabular-nums">{all.filter(j => fits(j, k)).length}</span></button>)}
      </div>
      <DialogMessage tone="err" text={error} />

      <section className="space-y-3" aria-label="งานวันนี้">
        <div className="flex items-center justify-between gap-2">
          <h2 className="section-title">งานวันนี้<span className="text-sm font-normal text-gray-600">{formatThaiDayLong(today)}</span></h2>
          <button type="button" className="btn-icon btn-icon-plain shrink-0" aria-label="โหลดงานล่าสุด" disabled={loading} onClick={() => void reload()}>{loading ? <Loader2 {...ICON_SM} className="animate-spin" /> : <RefreshCw {...ICON_SM} />}</button>
        </div>
        {late.length > 0 && <><p className="flex items-center gap-2 font-semibold text-red-700"><AlertTriangle {...ICON_SM} />เลยเวลา {late.length} งาน</p>{cards(late)}</>}
        {cards(rest)}
        {late.length + rest.length === 0 && (
          <div className="card empty-state">
            <span className="icon-bubble icon-bubble-lg"><ClipboardCheck size={28} strokeWidth={1.75} aria-hidden="true" /></span>
            <p className="empty-state-title">{filter === 'mine' ? 'วันนี้ยังไม่มีงานของคุณ' : filter === 'out' ? 'วันนี้ไม่มีรถต้องส่ง' : filter === 'done' ? 'วันนี้ไม่มีรถต้องรับคืน' : 'วันนี้ไม่มีงานส่งหรือรับรถ'}</p>
            <p>{filter === 'mine' ? `งานจะขึ้นเมื่อร้านเลือกชื่อ "${boot.me || 'ของคุณ'}" เป็นคนส่งหรือรับรถในใบเช่า` : 'งานจะขึ้นเองเมื่อมีการจองรถ'}</p>
            {filter === 'all' && staff && <Link href="/cars/rentals/new" className="btn-secondary mt-2"><CalendarPlus {...ICON_SM} />จองรถใหม่</Link>}
          </div>
        )}
      </section>

      {days.map(day => (
        <section key={day} className="space-y-3">
          <h2 className="section-title">{day === addDaysToKey(today, 1) ? 'พรุ่งนี้' : ''}<span className={day === addDaysToKey(today, 1) ? 'text-sm font-normal text-gray-600' : ''}>{formatThaiDayLong(day)}</span></h2>
          {cards(jobs.filter(j => j.day === day))}
        </section>
      ))}

      {finished.length > 0 && (
        <section className="card" aria-label="เสร็จแล้ววันนี้">
          <h2 className="card-header section-title">เสร็จแล้ววันนี้ {finished.length} งาน</h2>
          <ul className="divide-y divide-gray-200">
            {finished.map(f => (
              <li key={f.row.id + f.mode}>
                <Link href={`/cars/handover/${f.row.id}${f.mode === 'out' ? '?done=out' : ''}`} prefetch={false} className="flex min-h-[56px] items-center gap-3 px-4 py-2">
                  <CheckCircle2 {...ICON} className="shrink-0 text-green-700" />
                  <span className="min-w-0 flex-1"><span className="block break-words font-medium text-gray-900">{f.mode === 'out' ? 'ส่งรถ' : 'รับรถคืน'} {f.row.name}</span><span className="block break-words text-sm text-gray-600">{toBkkParts(f.at).time} · {carTitle(cars.get(f.row.car_id))}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function JobCard({ job: j, car, now, today, draft, before }: { job: Job; car: Car | undefined; now: number; today: string; draft: boolean; before?: Job['row'] }) {
  const { row, mode } = j, needs = needsOf(j, now), verb = mode === 'out' ? 'ส่งรถ' : 'รับรถ'
  return (
    <li className={clsx('card flex flex-col gap-3 p-4', j.late > 0 && 'border-red-300')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-2xl font-bold leading-tight tabular-nums text-gray-900">{toBkkParts(j.at).time} <span className="text-base font-semibold">{j.day !== today && j.late > 0 ? formatThaiDate(j.day) : ''}</span></p>
          {j.late > 0 && <p className="font-semibold text-red-700">เลยเวลา {carSpan(j.late)}</p>}
        </div>
        <span className={clsx('inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-base font-bold', mode === 'out' ? 'border-sky-300 bg-sky-100 text-sky-900' : 'border-brand-600 bg-brand-50 text-brand-800')}><KeyRound {...ICON_SM} />{verb}</span>
      </div>
      <div className="min-w-0 space-y-1">
        <p className="break-words text-lg font-semibold leading-snug text-gray-900">{row.name}</p>
        <p className="break-words text-gray-800">{carTitle(car)}</p>
        <p className="flex items-center gap-1.5 text-gray-800"><MapPin {...ICON_SM} className="shrink-0" /><span className="min-w-0 break-words">{placeLink(j.place).text}</span></p>
        <p className="flex items-center gap-1.5 text-gray-700"><UserRound {...ICON_SM} className="shrink-0" /><span className="min-w-0 break-words">{j.by ? `คน${verb}: ${j.by}` : `ยังไม่ได้เลือกคน${verb}`}</span></p>
      </div>
      <ContactRow phone={row.phone} line={row.line} place={j.place} />
      {needs.length > 0 && <ul className="flex flex-wrap gap-1.5" aria-label="ต้องทำ">{needs.map(n => <li key={n.text} className={clsx('rounded-full px-2.5 py-1 text-sm font-medium', NEED_TONE[n.tone])}>{n.text}</li>)}</ul>}
      {before && (
        <div className="alert-error flex-col !items-stretch text-sm">
          <p className="break-words">รถคันนี้ยังไม่ได้รับคืนจาก {before.code} {before.name} ต้องรับคืนก่อนจึงส่งใบนี้ได้</p>
          <Link href={`/cars/handover/${before.id}`} prefetch={false} className="btn-secondary w-full">ไปรับรถคืนใบนั้น</Link>
        </div>
      )}
      <Link href={`/cars/handover/${row.id}`} prefetch={false} className={clsx('mt-auto w-full min-h-[56px] text-lg', j.late > 0 || j.day <= today || draft ? 'btn-primary' : 'btn-secondary')}>
        {draft ? `ทำต่อ (${verb}ค้างไว้)` : mode === 'out' ? 'เริ่มส่งรถ' : 'เริ่มรับรถคืน'}
      </Link>
    </li>
  )
}
