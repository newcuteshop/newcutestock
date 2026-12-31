'use client'
// รายคันของวันที่เลือก: ใครใช้รถช่วงไหน ว่างตั้งแต่เมื่อไร + ปุ่มจอง/งดให้เช่า
import Link from 'next/link'
import { CalendarPlus, ChevronLeft, ChevronRight, Pencil, Wrench } from 'lucide-react'
import { CAR_STATUS_LABEL, carTitle, type Car, type CarBlock, type RentalRow } from '@/lib/cars'
import { addDaysToKey, formatThaiDayLong } from '@/lib/format'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { StatusBadge } from '@/components/cars/kit/ui'
import { blockWhen, carDay, gapText, gapTime, itemText, newRentalHref, type CarDay } from './calendarModel'

/** สิ่งที่อยู่บนรถคันนี้ในวันนั้น (ใบเช่า = เปิดใบเช่า, ช่วงงด = แก้ช่วงงด) */
export function DayItems({ d, day, now, onBlock }: { d: CarDay; day: string; now: number; onBlock(b: CarBlock): void }) {
  if (d.items.length === 0) return null
  return (
    <ul className="divide-y divide-gray-200 overflow-hidden rounded-lg border border-gray-200 bg-white">
      {d.items.map(i => (
        <li key={i.key}>
          {i.row ? (
            <Link href={`/cars/rentals/${i.row.id}`} prefetch={false} className="flex min-h-[52px] items-center gap-2 px-3 py-2 active:bg-gray-100 [@media(hover:hover)]:hover:bg-gray-50">
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-gray-900">{i.row.name}</span><span className="block text-xs text-gray-600">{itemText(i, day, now)}</span></span>
              <StatusBadge status={i.row.status} />
              <ChevronRight {...ICON_XS} className="shrink-0 text-gray-500" />
            </Link>
          ) : i.block && (
            <button type="button" onClick={() => i.block && onBlock(i.block)} className="flex min-h-[52px] w-full items-center gap-2 px-3 py-2 text-left active:bg-gray-100 [@media(hover:hover)]:hover:bg-gray-50">
              <Wrench {...ICON_XS} className="shrink-0 text-gray-600" />
              <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium text-gray-900">งดให้เช่า{i.block.reason && ` · ${i.block.reason}`}</span><span className="block text-xs text-gray-600">{blockWhen(i.block)}</span></span>
              <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand-800"><Pencil {...ICON_XS} />แก้</span>
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

export default function DayPanel({ day, today, cars, rows, blocks, now, onDay, onAdd, onBlock }: {
  day: string; today: string; cars: readonly Car[]; rows: readonly RentalRow[]; blocks: readonly CarBlock[]; now: number
  onDay(day: string): void; onAdd(carId: string, day: string): void; onBlock(b: CarBlock): void
}) {
  return (
    <section className="card" aria-labelledby="car-day-title">
      <div className="card-header">
        <button type="button" onClick={() => onDay(addDaysToKey(day, -1))} className="btn-icon shrink-0" aria-label="วันก่อนหน้า"><ChevronLeft {...ICON_SM} /></button>
        <h2 id="car-day-title" className="min-w-0 text-center text-base font-semibold text-gray-900" aria-live="polite">{formatThaiDayLong(day)}{day === today && <span className="block text-xs font-medium text-brand-800">วันนี้</span>}</h2>
        <button type="button" onClick={() => onDay(addDaysToKey(day, 1))} className="btn-icon shrink-0" aria-label="วันถัดไป"><ChevronRight {...ICON_SM} /></button>
      </div>
      <ul className="grid gap-3 p-3 sm:p-4 lg:grid-cols-2 w1400:grid-cols-1">
        {cars.map(car => {
          const d = carDay(car.id, day, rows, blocks, now)
          return (
            <li key={car.id} className="panel min-w-0 space-y-3 p-3">
              <div>
                <p className="break-words font-semibold text-gray-900">{carTitle(car)}</p>
                <p className={d.open && car.status === 'ready' ? 'text-sm font-medium text-brand-800' : 'text-sm text-gray-600'}>
                  {car.status !== 'ready' ? `สถานะ ${CAR_STATUS_LABEL[car.status]}` : day < today ? (d.items.length === 0 ? 'ไม่มีการเช่า' : 'วันที่ผ่านมาแล้ว') : gapText(d, day)}
                </p>
              </div>
              <DayItems d={d} day={day} now={now} onBlock={onBlock} />
              {d.gaps.length > 0 && car.status !== 'off' && (
                <div className="flex flex-wrap gap-2">
                  {car.status === 'ready' && <Link href={newRentalHref(car.id, day, undefined, gapTime(d, day), gapTime(d, day))} prefetch={false} className="btn-soft flex-1 px-3"><CalendarPlus {...ICON_SM} />จองคันนี้</Link>}
                  <button type="button" onClick={() => onAdd(car.id, day)} className="btn-secondary flex-1 px-3"><Wrench {...ICON_SM} />งดให้เช่า</button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
