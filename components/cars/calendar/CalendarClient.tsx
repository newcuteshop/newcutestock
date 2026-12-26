'use client'
// ปฏิทินรถ: จอกว้าง = ผังรถทั้งเดือน (1 แถว 1 คัน) · มือถือ/แท็บเล็ต = ปฏิทินเดือนย่อ — ใต้ลงมาเป็นรายคันของวันที่เลือก
// เดือนและรถที่กรองเขียนลง URL (?month= ?car=) เปิดลิงก์แล้วอยู่ที่เดิม
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import { CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, Plus, RefreshCw, Search, Wrench, XCircle } from 'lucide-react'
import { carTitle, type Car, type CarBlock, type CarBoot } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { bangkokTodayKey, formatThaiDayLong } from '@/lib/format'
import { ICON_SM } from '@/components/theme/icons'
import CarDialog from '@/components/cars/kit/CarDialog'
import { addMonths, monthFirstDay, monthGridRange, monthLabel, monthOfDay } from '@/components/rental/calendar/dates'
import { useNow } from '@/components/rental/calendar/useNow'
import { monthLabelShort } from '@/components/wedding/calendar/calendarModel'
import MonthPickerDialog from '@/components/wedding/calendar/MonthPickerDialog'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import BlockDialog from './BlockDialog'
import DayPanel, { DayItems } from './DayPanel'
import FleetBoard from './FleetBoard'
import FreeFinder from './FreeFinder'
import MonthGrid from './MonthGrid'
import { carDay, gapText, newRentalHref, parseCal, type CalData } from './calendarModel'

const STALE_MS = 60_000   // กลับมาที่แท็บนานกว่านี้ → โหลดใหม่เงียบๆ (มีคนรับจองจากเครื่องอื่น)
type Cal = { month: string; data: CalData }

export default function CalendarClient({ boot, initialMonth, initialCar, initial }: { boot: CarBoot; initialMonth: string; initialCar: string; initial: CalData }) {
  const router = useRouter()
  const [today, setToday] = useState(boot.today)
  const [month, setMonth] = useState(initialMonth)
  const [day, setDay] = useState(monthOfDay(boot.today) === initialMonth ? boot.today : monthFirstDay(initialMonth))
  const [carId, setCarId] = useState(initialCar)
  const [cal, setCal] = useState<Cal>({ month: initialMonth, data: initial })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<'month' | 'find' | null>(null)
  const [slot, setSlot] = useState<{ car: Car; day: string } | null>(null)
  const [block, setBlock] = useState<{ carId: string; day?: string; initial: CarBlock | null } | null>(null)
  const [toast, setToast] = useToast()
  const seq = useRef(0)
  const loadedAt = useRef(0)
  const served = useRef(initial)
  const monthRef = useRef(month)
  monthRef.current = month
  const now = useNow(30_000) ?? (Date.parse(cal.data.now) || 0)

  const load = useCallback(async (m: string, silent = false) => {
    const me = ++seq.current
    if (!silent) { setLoading(true); setError('') }
    const { from, to } = monthGridRange(m)
    const res = await carRpc('car_calendar', { p_from: from, p_to: to })
    if (me !== seq.current) return
    setLoading(false)
    if (res.ok) { setCal({ month: m, data: parseCal(res.data) }); setError(''); loadedAt.current = Date.now() }
    else if (!silent) setError(res.error)
  }, [])

  useEffect(() => {
    loadedAt.current = Date.now()
    function onVisible() {
      if (document.visibilityState !== 'visible') return
      setToday(bangkokTodayKey())
      if (Date.now() - loadedAt.current > STALE_MS) void load(monthRef.current, true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])
  // เซิร์ฟเวอร์ส่งข้อมูลชุดใหม่ (กดลิงก์ไปเดือนอื่น / router.refresh) ; URL เปลี่ยนไปเดือนอื่นแล้ว = คำตอบมาช้า ทิ้ง
  useEffect(() => {
    if (served.current === initial) return
    served.current = initial
    if ((new URLSearchParams(window.location.search).get('month') ?? monthOfDay(boot.today)) !== initialMonth) return
    seq.current++
    loadedAt.current = Date.now()
    setLoading(false)
    setError('')
    setCal({ month: initialMonth, data: initial })
    setCarId(initialCar)
    if (initialMonth !== monthRef.current) { setMonth(initialMonth); setDay(monthOfDay(boot.today) === initialMonth ? boot.today : monthFirstDay(initialMonth)) }
  }, [initial, initialMonth, initialCar, boot.today])
  useEffect(() => {
    const url = new URL(window.location.href)
    if (month === monthOfDay(today)) url.searchParams.delete('month'); else url.searchParams.set('month', month)
    if (carId) url.searchParams.set('car', carId); else url.searchParams.delete('car')
    window.history.replaceState(null, '', url.pathname + url.search)
  }, [month, carId, today])

  function goMonth(m: string, d?: string) {
    setOpen(null)
    setDay(d ?? (monthOfDay(today) === m ? today : monthFirstDay(m)))
    if (m === month) return
    setMonth(m)
    void load(m)
  }
  const goDay = (d: string) => (monthOfDay(d) === month ? setDay(d) : goMonth(monthOfDay(d), d))
  function saved(b: CarBlock | null) {
    const was = block?.initial
    setBlock(null)
    setToast({ ok: true, text: b ? (was ? 'แก้ช่วงงดให้เช่าแล้ว' : 'งดให้เช่าช่วงนี้แล้ว') : 'ลบช่วงงดให้เช่าแล้ว' })
    void load(month, true)
    router.refresh()
  }

  const { rows, blocks } = cal.data
  // รถเลิกใช้แล้วยังแสดง ถ้าเดือนนี้มีประวัติอยู่
  const listed = boot.cars.filter(c => c.status !== 'off' || rows.some(r => r.car_id === c.id))
  const cars = carId ? boot.cars.filter(c => c.id === carId) : listed
  const ready = cal.month === month
  const shared = { today, cars, rows, blocks, now }
  const slotDay = slot && carDay(slot.car.id, slot.day, rows, blocks, now)
  const editBlock = (b: CarBlock) => { setSlot(null); setBlock({ carId: b.car_id, initial: b }) }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0"><h1 className="page-title">ปฏิทินรถ</h1><p className="page-subtitle">ดูว่ารถคันไหนว่างวันไหน แล้วจองได้เลย</p></div>
        {listed.length > 0 && (
          <div className="page-actions">
            <button type="button" onClick={() => setOpen('find')} className="btn-primary flex-1 px-4 sm:flex-none"><Search {...ICON_SM} />หารถว่าง</button>
            <button type="button" onClick={() => setBlock({ carId, day, initial: null })} className="btn-secondary flex-1 px-4 sm:flex-none"><Wrench {...ICON_SM} />งดให้เช่า</button>
          </div>
        )}
      </div>

      {listed.length === 0 ? (
        <div className="card empty-state">
          <p className="empty-state-title">ยังไม่มีรถในร้าน</p>
          <p className="text-sm text-gray-600">{boot.manager ? 'เพิ่มรถคันแรกก่อน ปฏิทินจะแสดงวันว่างให้เอง' : 'ให้ผู้จัดการร้านเพิ่มรถก่อน ปฏิทินจะแสดงวันว่างให้เอง'}</p>
          {boot.manager && <Link href="/cars/fleet/new" className="btn-primary mt-3 px-5"><Plus {...ICON_SM} />เพิ่มรถ</Link>}
        </div>
      ) : (
        <>
          <section className="card flex flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:items-center" aria-label="เลือกเดือนและรถ">
            <div className="flex flex-1 items-center gap-1.5 sm:gap-2">
              <button type="button" onClick={() => goMonth(addMonths(month, -1))} className="btn-icon shrink-0" aria-label="เดือนก่อนหน้า"><ChevronLeft {...ICON_SM} /></button>
              <button type="button" onClick={() => setOpen('month')} aria-label={`เดือน${monthLabel(month)} กดเพื่อเลือกเดือนอื่น`}
                className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-1 text-[15px] font-semibold text-gray-900 active:bg-gray-100 sm:text-lg [@media(hover:hover)]:hover:bg-gray-50">
                <span className="sm:hidden">{monthLabelShort(month)}</span><span className="hidden truncate sm:inline">{monthLabel(month)}</span><ChevronDown {...ICON_SM} className="shrink-0 text-gray-500" />
              </button>
              <button type="button" onClick={() => goMonth(addMonths(month, 1))} className="btn-icon shrink-0" aria-label="เดือนถัดไป"><ChevronRight {...ICON_SM} /></button>
              <button type="button" onClick={() => goMonth(monthOfDay(today))} disabled={day === today && month === monthOfDay(today)} className="btn-secondary shrink-0 px-3 text-sm">วันนี้</button>
              <button type="button" onClick={() => void load(month)} disabled={loading} className="btn-icon btn-icon-plain shrink-0" aria-label="โหลดปฏิทินใหม่"><RefreshCw {...ICON_SM} className={loading ? 'animate-spin' : undefined} /></button>
            </div>
            {listed.length > 1 && (
              <select className="input lg:w-72" value={carId} onChange={e => setCarId(e.target.value)} aria-label="เลือกรถที่จะดู">
                <option value="">รถทุกคัน ({listed.length})</option>
                {boot.cars.filter(c => c.id === carId || listed.includes(c)).map(c => <option key={c.id} value={c.id}>{carTitle(c)}</option>)}
              </select>
            )}
          </section>

          {error && (
            <div role="alert" className="alert-err">
              <XCircle {...ICON_SM} />
              <div className="min-w-0 space-y-2"><p className="break-words">{error}</p><button type="button" onClick={() => void load(month)} disabled={loading} className="btn-secondary px-4 text-sm"><RefreshCw {...ICON_SM} />ลองใหม่</button></div>
            </div>
          )}
          {!ready && loading && (
            <div className="card space-y-3 p-4" role="status"><span className="sr-only">กำลังโหลดปฏิทิน...</span>{[0, 1, 2, 3, 4].map(i => <div key={i} className="skeleton h-14 rounded-lg" />)}</div>
          )}
          {ready && (
            <div className={clsx('space-y-4 transition-opacity', loading && 'opacity-60')} aria-busy={loading}>
              <section className="card overflow-hidden" aria-label={`ปฏิทินรถเดือน${monthLabel(month)}`}>
                <div className="lg:hidden"><MonthGrid month={month} selected={day} onSelect={goDay} {...shared} /></div>
                <div className="hidden lg:block"><FleetBoard month={month} onDay={goDay} onBlock={editBlock} onSlot={(car, d) => { goDay(d); if (d >= today) setSlot({ car, day: d }) }} {...shared} /></div>
              </section>
              <DayPanel day={day} onDay={goDay} onAdd={(id, d) => setBlock({ carId: id, day: d, initial: null })} onBlock={editBlock} {...shared} />
            </div>
          )}
        </>
      )}

      {open === 'month' && <MonthPickerDialog month={month} todayMonth={monthOfDay(today)} onPick={m => goMonth(m)} onClose={() => setOpen(null)} />}
      {open === 'find' && <FreeFinder cars={boot.cars} settings={boot.settings} today={today} day={day < today ? today : day} onClose={() => setOpen(null)} />}
      {block && <BlockDialog cars={boot.cars} carId={block.carId} initial={block.initial} day={block.day} onClose={() => setBlock(null)} onSaved={saved} />}
      {slot && slotDay && (
        <CarDialog title={carTitle(slot.car)} subtitle={formatThaiDayLong(slot.day)} icon={<CalendarPlus {...ICON_SM} />} onClose={() => setSlot(null)}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-secondary w-full px-5 sm:w-auto" onClick={() => { setSlot(null); setBlock({ carId: slot.car.id, day: slot.day, initial: null }) }}><Wrench {...ICON_SM} />งดให้เช่า</button>
              {slot.car.status === 'ready' && <Link href={newRentalHref(slot.car.id, slot.day)} className="btn-primary w-full px-5 sm:w-auto"><CalendarPlus {...ICON_SM} />จองคันนี้</Link>}
            </div>
          }>
          <p className="font-medium text-gray-900">{slot.car.status === 'ready' ? gapText(slotDay, slot.day) : 'รถคันนี้อยู่สถานะซ่อม/งดให้เช่า เปลี่ยนได้ที่เมนูรถ'}</p>
          <DayItems d={slotDay} day={slot.day} now={now} onBlock={editBlock} />
        </CarDialog>
      )}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
