'use client'
// ปฏิทินเดือนจอกว้าง: 1 ช่อง = 1 วัน ในช่องบอกใครรับ/คืนรถกี่โมง และว่างไหม
// ชี้เมาส์ (หรือกด Tab มาถึง) ช่องนูนขึ้นและขยายเป็นการ์ดรายละเอียด ; กดช่อง = เลือกวันนั้น (ปุ่มจองอยู่ในรายการของวัน)
import { useLayoutEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { RENTAL_STATUS_LABEL, carTitle, type Car, type CarBlock, type RentalRow } from '@/lib/cars'
import { placeName } from '@/lib/carsPlace'
import { baht, formatThaiDayLong } from '@/lib/format'
import { STATUS_TONE, StatusBadge } from '@/components/cars/kit/ui'
import { THAI_WEEKDAYS_FULL, dayOfMonth, dayRange, monthGridRange, monthOfDay } from '@/components/rental/calendar/dates'
import { blockWhen, carDay, daySum, gapText, itemShort, itemText, lateOn, type DayEntry, type DaySum } from './calendarModel'

type Shared = { today: string; cars: readonly Car[]; rows: readonly RentalRow[]; blocks: readonly CarBlock[]; now: number }
type Spot = { day: string; x: number; y: number; w: number; h: number }
const WIDE = 300, GROW = 8 // การ์ดที่ขยาย: กว้างอย่างน้อย 300 และล้นช่องเดิมออกมาด้านละ 8

const toneOf = (e: DayEntry, day: string, now: number) => !e.row ? 'border-gray-300 bg-gray-200 text-gray-800' : lateOn(e, day, now) ? 'border-red-300 bg-red-100 text-red-900' : STATUS_TONE[e.row.status]

export default function MonthBoard({ month, selected, onSelect, ...s }: Shared & { month: string; selected: string; onSelect(day: string): void }) {
  const [spot, setSpot] = useState<Spot | null>(null)
  const { from, to } = monthGridRange(month)
  const show = (day: string, el: HTMLElement) => setSpot({ day, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })
  return (
    <div>
      <div className="p-4">
        <div className="grid grid-cols-7 gap-2 pb-2 text-center text-sm font-medium text-gray-600">{THAI_WEEKDAYS_FULL.map(d => <span key={d}>{d}</span>)}</div>
        <div className="relative grid grid-cols-7 gap-2" onPointerLeave={() => setSpot(null)}>
          {dayRange(from, to).map(day => {
            const d = daySum(s.cars, day, s.rows, s.blocks, s.now), out = monthOfDay(day) !== month, past = day < s.today
            const some = d.list.length > 3 ? d.list.slice(0, 2) : d.list
            return (
              <button key={day} type="button" onClick={() => onSelect(day)} aria-pressed={day === selected} aria-current={day === s.today ? 'date' : undefined} aria-label={dayWords(d, day, s)}
                onPointerEnter={e => { if (e.pointerType === 'mouse') show(day, e.currentTarget) }}
                onFocus={e => { if (e.currentTarget.matches(':focus-visible')) show(day, e.currentTarget) }} onBlur={() => setSpot(s => (s?.day === day ? null : s))}
                className={clsx('flex min-h-[108px] min-w-0 flex-col gap-1 rounded-xl border p-1.5 text-left shadow-sm transition-shadow',
                  day === selected ? 'border-brand-600 ring-1 ring-brand-600' : 'border-gray-200', past || out ? 'bg-gray-50' : 'bg-white')}>
                <span className="flex items-center justify-between gap-1">
                  <DayNo day={day} today={s.today} dim={past || out} />
                  {!past && d.ready > 0 && <span className={clsx('truncate pr-1 text-xs', d.free.length ? 'font-medium text-brand-800' : 'text-gray-600')}>{freeWord(d)}</span>}
                </span>
                {some.map(e => (
                  <span key={e.key} className={clsx('block truncate rounded-md border px-1.5 text-xs leading-5', toneOf(e, day, s.now), past && 'opacity-80')}>{itemShort(e, day, s.now)}</span>
                ))}
                {some.length < d.list.length && <span className="px-1.5 text-xs text-gray-700">อีก {d.list.length - some.length} รายการ</span>}
              </button>
            )
          })}
          {spot && <Lift key={spot.day} spot={spot} {...s} />}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-gray-200 px-4 py-3 text-xs text-gray-700">
        {(['hold', 'booked', 'out', 'done'] as const).map(x => <Key key={x} className={STATUS_TONE[x]} label={RENTAL_STATUS_LABEL[x]} />)}
        <Key className="border-red-300 bg-red-100" label="เลยกำหนดคืน" />
        <Key className="border-gray-300 bg-gray-200" label="งดให้เช่า" />
      </div>
    </div>
  )
}
const Key = ({ className, label }: { className: string; label: string }) => (
  <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={clsx('h-3.5 w-5 rounded border', className)} />{label}</span>
)
const DayNo = ({ day, today, dim }: { day: string; today: string; dim: boolean }) => (
  <span className={clsx('flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-base tabular-nums', day === today ? 'bg-brand-600 font-semibold text-white' : dim ? 'text-gray-500' : 'font-semibold text-gray-900')}>{dayOfMonth(day)}</span>
)
const freeWord = (d: DaySum) => (d.ready === 1 ? (d.free.length ? 'ว่าง' : 'ไม่ว่าง') : d.free.length ? `ว่าง ${d.free.length}` : 'เต็ม')
/** สรุปวันเป็นข้อความเดียวสำหรับโปรแกรมอ่านหน้าจอ */
function dayWords(d: DaySum, day: string, s: Shared): string {
  return [formatThaiDayLong(day), day >= s.today && d.ready > 0 && (d.free.length ? `ว่าง ${d.free.length} คัน` : 'ไม่มีรถว่าง'), ...d.list.map(e => itemShort(e, day, s.now))].filter(Boolean).join(' ')
}

/** การ์ดที่นูนขึ้นมาทับช่องที่ชี้: ไม่รับเมาส์ เลื่อนไปช่องข้างๆ ได้ต่อเนื่อง ; ไม่ล้นขอบปฏิทินและขอบล่างของจอ */
function Lift({ spot, today, cars, rows, blocks, now }: Shared & { spot: Spot }) {
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ left: number; top: number; width: number; origin: string } | null>(null)
  const { day } = spot, d = daySum(cars, day, rows, blocks, now), many = cars.length > 1, some = d.list.slice(0, 5)
  useLayoutEffect(() => {
    const el = ref.current, box = el?.offsetParent
    if (!el || !box) return
    const width = Math.min(box.clientWidth, Math.max(WIDE, spot.w + GROW * 2)), room = window.innerHeight - box.getBoundingClientRect().top - 8
    el.style.width = `${width}px`
    const h = el.offsetHeight, left = Math.max(0, Math.min(box.clientWidth - width, spot.x + spot.w / 2 - width / 2))
    const top = Math.max(spot.y + GROW * 3 - h, Math.min(spot.y - GROW, room - h))
    setAt({ left, top, width, origin: `${spot.x + spot.w / 2 - left}px ${spot.y + spot.h / 2 - top}px` })
  }, [spot])
  return (
    <div ref={ref} aria-hidden="true" style={at ? { left: at.left, top: at.top, width: at.width, minHeight: spot.h + GROW * 2, transformOrigin: at.origin } : { visibility: 'hidden', minHeight: spot.h + GROW * 2 }}
      className={clsx('pointer-events-none absolute z-20 space-y-2 rounded-2xl border border-brand-300 bg-white p-3 shadow-[0_18px_40px_-12px_rgb(var(--c-gray-900)/0.35)]', at && 'animate-cell-lift')}>
      <p className="font-semibold text-gray-900">{formatThaiDayLong(day)}{day === today && <span className="ml-2 text-sm font-medium text-brand-800">วันนี้</span>}</p>
      {some.map(e => (
        <div key={e.key} className={clsx('rounded-lg border px-2.5 py-1.5 text-sm', toneOf(e, day, now))}>
          <p className="flex items-start justify-between gap-2 font-semibold"><span className="min-w-0 break-words">{e.row ? e.row.name : `งดให้เช่า${e.block?.reason ? ` ${e.block.reason}` : ''}`}</span>{e.row && <StatusBadge status={e.row.status} className="shrink-0" />}</p>
          <p>{e.block ? blockWhen(e.block) : itemText(e, day, now)}{many && ` · ${carTitle(e.car)}`}</p>
          {e.row && placeOf(e, day) && <p className="break-words">{placeOf(e, day)}</p>}
          {e.row && e.row.due > 0 && e.row.status !== 'done' && <p>ค่าเช่าค้าง {baht(e.row.due)}</p>}
        </div>
      ))}
      {some.length < d.list.length && <p className="text-sm text-gray-700">อีก {d.list.length - some.length} รายการ</p>}
      {day >= today && d.ready > 0
        ? <p className={clsx('text-sm font-medium', d.free.length ? 'text-brand-800' : 'text-gray-700')}>{many ? (d.free.length ? `ว่าง ${d.free.length} คัน: ${d.free.slice(0, 4).map(carTitle).join(', ')}${d.free.length > 4 ? ` และอีก ${d.free.length - 4} คัน` : ''}` : 'ไม่มีรถว่าง') : gapText(carDay(cars[0].id, day, rows, blocks, now), day)}</p>
        : d.list.length === 0 && <p className="text-sm text-gray-700">{day < today ? 'ไม่มีการเช่า' : 'รถอยู่สถานะซ่อม/งดให้เช่า'}</p>}
    </div>
  )
}
const placeOf = (e: DayEntry, day: string) => placeName(e.first === day ? e.row?.pickup_place : e.last === day ? e.row?.return_place : '')
