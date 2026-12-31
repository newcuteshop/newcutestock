'use client'
// ภาพรวมวันนี้: ตำแหน่งล่าสุดที่ลูกค้าแชร์ (car_where) ของใบที่ยังไม่จบ
// โหลดหลังหน้าแสดงแล้ว ; ไม่มีใครแชร์ อ่านไม่ได้ หรือยังไม่ได้รันไฟล์ฐานข้อมูล = ไม่แสดงอะไร หน้าภาพรวมใช้ได้ตามปกติ
import { useEffect, useState } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { MapPin, MapPinOff } from 'lucide-react'
import { ICON, ICON_SM, ICON_XS } from '@/components/theme/icons'
import { carTitle, type Car } from '@/lib/cars'
import { accText, agoText, mapHref, parseCarWhere, type CarWhere } from '@/lib/carsLink'
import { carRpc } from '@/lib/carsRpc'
import { whereShort } from './linkModel'

export default function CarWhereCard({ cars, now, stamp }: {
  cars: ReadonlyMap<string, Car>; now: number
  stamp: string // เวลาที่หน้าภาพรวมโหลดข้อมูลชุดนี้ : โหลดใหม่ = อ่านตำแหน่งใหม่ด้วย
}) {
  const [rows, setRows] = useState<CarWhere[]>([])
  useEffect(() => {
    let alive = true
    void carRpc('car_where').then(res => { if (alive && res.ok) setRows(parseCarWhere(res.data)) })
    return () => { alive = false }
  }, [stamp])
  // มีคนกำลังแชร์อยู่ = อ่านตำแหน่งใหม่ทุกนาทีเมื่อเปิดหน้านี้อยู่
  const sharing = rows.some(w => w.on)
  useEffect(() => {
    if (!sharing) return
    let alive = true
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void carRpc('car_where').then(res => { if (alive && res.ok) setRows(parseCarWhere(res.data)) })
    }, 60_000)
    return () => { alive = false; clearInterval(t) }
  }, [sharing])
  if (rows.length === 0) return null
  return (
    <section className="card overflow-hidden" aria-labelledby="car-where">
      <div className="card-header"><h2 id="car-where" className="section-title min-w-0"><MapPin {...ICON} /><span className="min-w-0">ตำแหน่งรถที่ลูกค้าแชร์<span className="ml-1 text-sm font-normal text-gray-600 tabular-nums">({rows.length})</span></span></h2></div>
      <ul className="divide-y divide-gray-200">
        {rows.map(w => { const v = whereShort(w, now); return (
          <li key={w.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:px-5">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold text-gray-900">{carTitle(cars.get(w.car_id))}</p>
              <p className="break-words text-sm text-gray-700">{w.name} · {w.code}</p>
              <p className={clsx('mt-0.5 flex items-start gap-1 text-xs', v.kind === 'on' ? 'text-emerald-800' : v.kind === 'quiet' ? 'text-amber-900' : 'text-gray-600')}>{w.on ? <MapPin {...ICON_XS} className="shrink-0" /> : <MapPinOff {...ICON_XS} className="shrink-0" />}<span className="min-w-0 break-words">{v.text} · จุดล่าสุด {agoText(w.at, now)}{accText(w.acc) && ` · ${accText(w.acc)}`}</span></p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Link href={`/cars/rentals/${w.id}`} prefetch={false} className="btn-secondary flex-1 px-4 sm:flex-none">ดูใบเช่า</Link>
              <a href={mapHref(w)} target="_blank" rel="noopener noreferrer" className="btn-secondary flex-1 px-4 sm:flex-none"><MapPin {...ICON_SM} />แผนที่</a>
            </div>
          </li>
        ) })}
      </ul>
    </section>
  )
}
