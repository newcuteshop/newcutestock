'use client'
// หารถว่าง: ใส่วันเวลารับ-คืน → คันที่ว่างพร้อมราคาตามจำนวนวัน (ลูกค้าโทรมาถาม ตอบได้เลย)
import { useId, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, CalendarPlus, Loader2, Search } from 'lucide-react'
import { CAR_FUEL_LABEL, carTitle, fromBkkParts, rentDays, type Car, type CarSettings } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { addDaysToKey, baht, daysBetweenKeys, isDayKey } from '@/lib/format'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import { DateField, TimeField } from '@/components/wedding/booking-form/fields'
import { findFree, firstPickup, newRentalHref, parseCal, searchRange, type FreeCar } from './calendarModel'

export default function FreeFinder({ cars, settings, today, day, onClose }: { cars: readonly Car[]; settings: CarSettings; today: string; day: string; onClose(): void }) {
  const uid = useId()
  const [f, setF] = useState(() => { const a = firstPickup(day, day === today ? Date.now() : 0); return { from: a.day, fromTime: a.time, to: addDaysToKey(a.day, 1), toTime: a.time } })
  const [list, setList] = useState<FreeCar[] | null>(null)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const seq = useRef(0)

  const start = fromBkkParts(f.from, f.fromTime), end = fromBkkParts(f.to, f.toTime)
  const errs = {
    from: start ? '' : 'ใส่วันและเวลารับรถให้ครบ',
    to: !end ? 'ใส่วันและเวลาคืนรถให้ครบ' : start && Date.parse(end) <= Date.parse(start) ? 'เวลาคืนต้องหลังเวลารับ' : daysBetweenKeys(f.from, f.to) > 98 ? 'หาได้ครั้งละไม่เกิน 98 วัน' : '',
  }
  function set(p: Partial<typeof f>) {
    seq.current++                                            // เปลี่ยนวันแล้ว = ผลเดิมใช้ไม่ได้
    setF(v => ({ ...v, ...p }))
    setList(null)
    setBusy(false)
    setMsg('')
  }
  const setFrom = (v: string) => set({ from: v, ...(isDayKey(v) && f.to <= v ? { to: addDaysToKey(v, 1) } : {}) })

  async function search() {
    setTried(true)
    const bad = errs.from ? 'from' : errs.to ? 'to' : null
    if (bad || !start || !end) { document.getElementById(`${uid}-${bad}`)?.focus(); return }
    const me = ++seq.current
    setBusy(true)
    setMsg('')
    const res = await carRpc('car_calendar', searchRange(f.from, f.to, today))
    if (me !== seq.current) return
    setBusy(false)
    if (!res.ok) { setMsg(res.error); return }
    const cal = parseCal(res.data)
    setList(findFree(cars, cal, start, end, Date.parse(cal.now) || Date.now(), settings))
  }
  const free = list?.filter(x => !x.no) ?? []

  return (
    <CarDialog wide title="หารถว่าง" subtitle="ใส่วันเวลาที่ลูกค้าต้องการ แล้วกดหา" icon={<Search {...ICON_SM} />} onClose={onClose}
      footer={list ? undefined : ( // ได้ผลแล้ว: เปลี่ยนวันหรือเวลา ปุ่มค้นหากลับมาเอง
        <>
          {msg && <DialogMessage tone="err" text={msg} />}
          <button type="button" onClick={() => void search()} disabled={busy} className="btn-primary w-full">
            {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Search {...ICON_SM} />}{busy ? 'กำลังหา...' : 'หารถว่าง'}
          </button>
        </>
      )}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
          <DateField id={`${uid}-from`} label="รับรถวันที่" value={f.from} onChange={setFrom} error={tried ? errs.from || null : null} />
          <TimeField id={`${uid}-from-t`} label="เวลา" value={f.fromTime} onChange={v => set({ fromTime: v })} />
        </div>
        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
          <DateField id={`${uid}-to`} label="คืนรถวันที่" min={f.from || undefined} value={f.to} onChange={v => set({ to: v })} error={tried ? errs.to || null : null} />
          <TimeField id={`${uid}-to-t`} label="เวลา" value={f.toTime} onChange={v => set({ toTime: v })} />
        </div>
      </div>
      {start && end && !errs.to && <p className="text-sm text-gray-700">คิดค่าเช่า <b className="font-semibold text-gray-900">{rentDays(start, end, settings.grace_hours)} วัน</b></p>}
      <div aria-live="polite" className={list ? 'space-y-3 pb-[env(safe-area-inset-bottom)]' : 'space-y-3'}>
        {list && <p className="text-sm font-semibold text-gray-900">{free.length > 0 ? `ว่าง ${free.length} คัน` : 'ไม่มีรถว่างในช่วงนี้ ลองเปลี่ยนวันหรือเวลา'}</p>}
        {list?.map(x => (
          <div key={x.car.id} className="panel p-3 sm:flex sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0 space-y-0.5">
              <p className="break-words font-semibold text-gray-900">{carTitle(x.car)}</p>
              {x.no ? <p className="break-words text-sm text-gray-600">{x.no}</p> : (
                <>
                  <p className="text-sm text-gray-700">{x.price > 0 ? <>{baht(x.price)} x {x.days} วัน = <b className="money font-semibold text-gray-900">{baht(x.total)}</b></> : 'ยังไม่ได้ตั้งราคาค่าเช่า'}</p>
                  <p className="text-xs text-gray-600">{x.car.seats > 0 && `${x.car.seats} ที่นั่ง · `}{CAR_FUEL_LABEL[x.car.fuel]} · เงินประกัน {baht(x.car.deposit)}</p>
                  {x.warn && <p className="flex items-start gap-1.5 text-xs font-medium text-amber-900"><AlertTriangle {...ICON_XS} className="mt-px shrink-0" />{x.warn}</p>}
                </>
              )}
            </div>
            {!x.no && <Link href={newRentalHref(x.car.id, f.from, f.to, f.fromTime, f.toTime)} className="btn-soft mt-3 w-full shrink-0 px-4 sm:mt-0 sm:w-auto"><CalendarPlus {...ICON_SM} />จองคันนี้</Link>}
          </div>
        ))}
      </div>
    </CarDialog>
  )
}
