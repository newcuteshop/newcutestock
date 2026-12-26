'use client'
// ผังรถทั้งเดือน (จอกว้าง): FleetTimeline + แตะช่องว่าง = จอง/งดให้เช่า, แตะแถบลาย = แก้ช่วงงด, แตะเลขวัน = ดูวันนั้น
// คนที่ใช้คีย์บอร์ดทำเรื่องเดียวกันได้จากรายการของวันที่เลือกใต้ผัง
import { useEffect, useRef, type MouseEvent } from 'react'
import clsx from 'clsx'
import { RENTAL_STATUS_LABEL, toBkkParts, type Car, type CarBlock, type RentalRow } from '@/lib/cars'
import FleetTimeline from '@/components/cars/kit/FleetTimeline'
import { STATUS_TONE } from '@/components/cars/kit/ui'
import { dayOfMonth, monthFirstDay, monthLastDay, monthOfDay } from '@/components/rental/calendar/dates'
import { addDaysToKey } from '@/lib/format'
import { dayBounds } from './calendarModel'

export default function FleetBoard({ month, today, cars, rows, blocks, now, onDay, onSlot, onBlock }: {
  month: string; today: string; cars: readonly Car[]; rows: readonly RentalRow[]; blocks: readonly CarBlock[]; now: number
  onDay(day: string): void; onSlot(car: Car, day: string): void; onBlock(b: CarBlock): void
}) {
  const box = useRef<HTMLDivElement>(null)
  const from = monthFirstDay(month), to = monthLastDay(month)
  const grid = () => box.current?.querySelector('.table-wrap > div') ?? null

  // เดือนนี้: เลื่อนให้เห็นตั้งแต่เมื่อวานเป็นต้นไป
  useEffect(() => {
    const g = grid(), wrap = g?.parentElement, first = g?.children[0]?.children[0]?.clientWidth ?? 0
    if (!wrap) return
    wrap.scrollLeft = monthOfDay(today) === month ? Math.max(0, ((wrap.scrollWidth - first) / dayOfMonth(to)) * (dayOfMonth(today) - 2)) : 0
  }, [month, today, to])

  function pick(e: MouseEvent<HTMLDivElement>) {
    const el = e.target as Element
    if (el.closest('a')) return
    const lines = Array.from(grid()?.children ?? []), at = lines.findIndex(x => x.contains(el))
    if (at === 0) {
      const i = Array.from(lines[0].children).indexOf(el)
      if (i > 0) onDay(addDaysToKey(from, i - 1))
      return
    }
    const track = lines[at]?.lastElementChild, car = cars[at - 1]
    if (!track || !car || !track.contains(el)) return
    const r = track.getBoundingClientRect(), a = dayBounds(from)[0], z = dayBounds(to)[1]
    const t = Math.min(z - 1, Math.max(a, a + ((e.clientX - r.left) / r.width) * (z - a)))
    const hit = blocks.find(b => b.car_id === car.id && Date.parse(b.start_at) <= t && Date.parse(b.end_at) > t)
    if (hit) onBlock(hit)
    else onSlot(car, toBkkParts(t).day)
  }

  return (
    <div>
      <div ref={box} onClick={pick} className="[&_.h-14]:cursor-pointer">
        <FleetTimeline cars={cars} rows={rows} blocks={blocks} from={from} to={to} today={today} now={now} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-gray-200 px-4 py-3 text-xs text-gray-700">
        {(['hold', 'booked', 'out', 'done'] as const).map(s => <Key key={s} className={STATUS_TONE[s]} label={RENTAL_STATUS_LABEL[s]} />)}
        <Key className="border-red-300 bg-red-100" label="เลยกำหนดคืน" />
        <Key className="border-gray-300 bg-gray-200" label="งดให้เช่า (แถบลาย)" />
        <span className="text-gray-600">แตะช่องว่างเพื่อจองหรืองดให้เช่า แตะเลขวันเพื่อดูงานของวันนั้น</span>
      </div>
    </div>
  )
}
const Key = ({ className, label }: { className: string; label: string }) => (
  <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={clsx('h-3.5 w-5 rounded border', className)} />{label}</span>
)
