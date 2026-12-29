'use client'
// รายการรถ: การ์ดละคัน บอกว่าตอนนี้ว่าง/ถูกเช่าถึงเมื่อไร ราคา และเอกสารที่ใกล้หมดอายุ
import { useMemo, useState } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { AlertTriangle, CarFront, Plus, Search } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { useNow } from '@/components/rental/calendar/useNow'
import { coverPath } from '@/lib/carModelPhotos'
import { carAlerts, carName, type CarAlert, type CarBoot } from '@/lib/cars'
import CarCover from './CarCover'
import { NOW_TONE, carNow, daysLeftText, rateRange, type CarCalendar, type NowKey } from './fleetModel'

type Filter = 'all' | NowKey | 'papers'
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'ทั้งหมด' }, { key: 'free', label: 'ว่าง' }, { key: 'out', label: 'ถูกเช่าอยู่' }, { key: 'booked', label: 'รอรับรถ' },
  { key: 'stop', label: 'ซ่อม/งดให้เช่า' }, { key: 'off', label: 'เลิกใช้' }, { key: 'papers', label: 'ต้องต่อเอกสาร' },
]
export const alertText = (a: CarAlert) => (a.days === null ? `${a.label}${a.late ? ' ถึงกำหนดแล้ว' : ' ใกล้ถึงกำหนด'}` : `${a.label} ${daysLeftText(a.days, a.kind === 'service')}`)

export default function FleetClient({ boot, cal }: { boot: CarBoot; cal: CarCalendar }) {
  const now = useNow(60000) ?? Date.parse(boot.now)
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const list = useMemo(() => boot.cars.map(car => ({ car, now: carNow(car, cal, now), alerts: carAlerts([car], boot.today) })), [boot, cal, now])
  const count = (k: Filter) => list.filter(x => k === 'all' || (k === 'papers' ? x.alerts.length > 0 : x.now.key === k)).length
  const word = q.trim().toLowerCase()
  const rows = list.filter(x => (filter === 'all' || (filter === 'papers' ? x.alerts.length > 0 : x.now.key === filter))
    && (!word || `${x.car.brand} ${x.car.model} ${x.car.plate} ${x.car.color}`.toLowerCase().includes(word)))

  if (list.length === 0) {
    return (
      <div className="card empty-state">
        <span className="icon-bubble icon-bubble-lg"><CarFront size={28} strokeWidth={1.75} aria-hidden="true" /></span>
        <p className="empty-state-title">ยังไม่มีรถในระบบ</p>
        <p>{boot.manager ? 'เพิ่มรถคันแรกพร้อมราคาเช่า แล้วเริ่มรับจองได้เลย' : 'ให้ผู้จัดการเพิ่มรถก่อน แล้วจึงรับจองได้'}</p>
        {boot.manager && <Link href="/cars/fleet/new" className="btn-primary mt-2"><Plus {...ICON_SM} />เพิ่มรถคันแรก</Link>}
      </div>
    )
  }
  return (
    <div className="space-y-4">
      <section className="space-y-3" aria-label="กรองรายการรถ">
        {list.length > 6 && (
          <div className="input-icon"><Search {...ICON_SM} /><input type="search" className="input pl-11" placeholder="ยี่ห้อ / รุ่น / ทะเบียน / สี" aria-label="ค้นหารถ" value={q} maxLength={60} onChange={e => setQ(e.target.value)} /></div>
        )}
        <div className="lift-scroll flex gap-2 overflow-x-auto scrollbar-none sm:flex-wrap" role="group" aria-label="กรองตามสถานะ">
          {FILTERS.filter(f => f.key === 'all' || f.key === filter || count(f.key) > 0).map(f => (
            <button key={f.key} type="button" className="chip-toggle lift-hover lift-tab" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label} ({count(f.key)})</button>
          ))}
        </div>
      </section>
      {rows.length === 0 && (
        <div className="card empty-state">
          <p className="empty-state-title">ไม่มีรถตรงกับที่เลือก</p>
          <button type="button" className="btn-secondary mt-1" onClick={() => { setFilter('all'); setQ('') }}>ดูรถทั้งหมด</button>
        </div>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 w1150:grid-cols-3 2xl:grid-cols-4">
        {rows.map(({ car, now: n, alerts }) => (
          <li key={car.id} className="min-w-0">
            <Link href={`/cars/fleet/${car.id}`} prefetch={false} className={clsx('card card-hover flex h-full flex-col overflow-hidden', n.key === 'off' && 'border-off-line bg-off')}>
              <CarCover path={coverPath(car)} alt="" className={clsx('aspect-[16/10] w-full border-b border-gray-150', n.key === 'off' && 'opacity-60 grayscale')} iconSize={72} />
              <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words font-semibold leading-snug text-gray-900">{carName(car)}</p>
                    <p className="break-words text-sm text-gray-600">{[car.plate, car.color].filter(Boolean).join(' · ') || 'ยังไม่ได้ใส่ทะเบียน'}</p>
                  </div>
                  <span className={clsx(n.late ? 'badge-out' : NOW_TONE[n.key], 'shrink-0')}>{n.label}</span>
                </div>
                <div className="text-sm text-gray-700">
                  {n.detail && <p className={clsx(n.late && 'font-medium text-red-700')}>{n.detail}</p>}
                  {n.next && <p>{n.next}</p>}
                </div>
                <p className={clsx('mt-auto', car.rates.length > 0 ? 'money text-gray-900' : 'text-sm text-amber-800')}>{rateRange(car.rates)}</p>
                {alerts.length > 0 && (
                  <ul className="space-y-1 border-t border-gray-150 pt-2 text-xs font-medium">
                    {alerts.map(a => <li key={a.kind} className={clsx('flex items-center gap-1.5', a.late ? 'text-red-700' : 'text-amber-800')}><AlertTriangle size={14} strokeWidth={1.9} aria-hidden="true" className="shrink-0" />{alertText(a)}</li>)}
                  </ul>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
