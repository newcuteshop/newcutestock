'use client'
// ปฏิทินเดือนแบบย่อ (มือถือ/แท็บเล็ตแนวตั้ง): แต่ละวันบอกว่ารถว่างกี่คัน + มีรถออก/รถคืนหรือไม่ — แตะวันเพื่อดูรายคันด้านล่าง
import clsx from 'clsx'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { rentalFlag, type Car, type CarBlock, type RentalRow } from '@/lib/cars'
import { formatThaiDayLong } from '@/lib/format'
import { THAI_WEEKDAYS_FULL, THAI_WEEKDAYS_SHORT, dayOfMonth, dayRange, monthGridRange, monthOfDay } from '@/components/rental/calendar/dates'
import { carDay, eventsOf } from './calendarModel'

export default function MonthGrid({ month, today, selected, cars, rows, blocks, now, onSelect }: {
  month: string; today: string; selected: string; cars: readonly Car[]; rows: readonly RentalRow[]; blocks: readonly CarBlock[]; now: number; onSelect(day: string): void
}) {
  const { from, to } = monthGridRange(month)
  // ลูกศรรถออก/รถคืน: เฉพาะรถที่กำลังดู และไม่นับคิวที่หมดเวลาล็อกแล้ว
  const jobs = rows.filter(r => cars.some(c => c.id === r.car_id) && rentalFlag(r, now) !== 'hold_expired')
  return (
    <div className="p-2 sm:p-3">
      <div className="grid grid-cols-7 pb-1 text-center text-xs font-medium text-gray-600">
        {THAI_WEEKDAYS_SHORT.map((d, i) => <span key={d}><span aria-hidden="true">{d}</span><span className="sr-only">{THAI_WEEKDAYS_FULL[i]}</span></span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {dayRange(from, to).map(day => {
          const free = cars.filter(c => c.status === 'ready' && carDay(c.id, day, rows, blocks, now).open).length
          const events = eventsOf(jobs, day), out = events.filter(e => e.kind === 'out').length, back = events.length - out
          const label = day < today ? '' : cars.length === 1 ? (free ? 'ว่าง' : 'ไม่ว่าง') : free ? `ว่าง ${free}` : 'เต็ม'
          return (
            <button key={day} type="button" onClick={() => onSelect(day)} aria-pressed={day === selected} aria-current={day === today ? 'date' : undefined}
              aria-label={[formatThaiDayLong(day), label && (free === 0 ? 'ไม่มีรถว่าง' : `ว่าง ${free} คัน`), out > 0 && `รถออก ${out}`, back > 0 && `รถคืน ${back}`].filter(Boolean).join(' ')}
              className={clsx('flex min-h-[58px] min-w-0 flex-col items-center gap-0.5 rounded-lg border py-1 transition',
                day === selected ? 'relative z-10 -translate-y-0.5 scale-105 border-brand-600 shadow-lg ring-1 ring-brand-600' : 'border-gray-200',
                label === '' || monthOfDay(day) !== month ? 'bg-white' : free === 0 ? 'bg-gray-150' : 'bg-brand-50')}>
              <span className={clsx('flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm tabular-nums', day === today ? 'bg-brand-600 font-semibold text-white' : monthOfDay(day) === month && day >= today ? 'font-medium text-gray-900' : 'text-gray-500')}>{dayOfMonth(day)}</span>
              <span className={clsx('whitespace-nowrap text-[11px] leading-none', free === 0 ? 'text-gray-600' : 'font-medium text-brand-800')}>{label}</span>
              <span className="flex h-3.5 items-center text-gray-700" aria-hidden="true">
                {out > 0 && <ArrowUpRight size={14} strokeWidth={2.2} />}
                {back > 0 && <ArrowDownLeft size={14} strokeWidth={2.2} />}
              </span>
            </button>
          )
        })}
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pt-2 text-xs text-gray-600">
        <span>ว่าง = เริ่มเช่าวันนั้นได้</span>
        <span className="inline-flex items-center gap-1"><ArrowUpRight size={14} strokeWidth={2.2} aria-hidden="true" />มีรถออก</span>
        <span className="inline-flex items-center gap-1"><ArrowDownLeft size={14} strokeWidth={2.2} aria-hidden="true" />มีรถคืน</span>
      </p>
    </div>
  )
}
