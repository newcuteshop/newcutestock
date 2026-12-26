'use client'
// ผังรถว่าง: 1 แถว = 1 คัน, แกนนอน = วัน (วางแท่งตามชั่วโมงจริง → คันที่คืนเช้า รับบ่ายวันเดียวกันเห็นช่องว่าง)
import clsx from 'clsx'
import Link from 'next/link'
import { RENTAL_STATUS_LABEL, carTitle, carWhen, occupiedRange, rentalFlag, type Car, type CarBlock, type RentalRow } from '@/lib/cars'
import { STATUS_TONE } from '@/components/cars/kit/ui'
import { addDaysToKey, daysBetweenKeys, formatThaiDayLong } from '@/lib/format'

const FIRST = 132                                                // ความกว้างคอลัมน์ชื่อรถ (px)
const HATCH = { backgroundImage: 'repeating-linear-gradient(135deg, rgb(var(--c-gray-300)) 0 4px, transparent 4px 9px)' }

export default function FleetTimeline({ cars, rows, blocks, from, to, today, now }: {
  cars: readonly Car[]; rows: readonly RentalRow[]; blocks: readonly CarBlock[]; from: string; to: string; today: string; now: number
}) {
  const days = Array.from({ length: daysBetweenKeys(from, to) + 1 }, (_, i) => addDaysToKey(from, i))
  const a = Date.parse(`${from}T00:00:00+07:00`), z = Date.parse(`${addDaysToKey(to, 1)}T00:00:00+07:00`)
  const place = (x: number, y: number) => ({ left: `${(Math.max(0, x - a) / (z - a)) * 100}%`, width: `${((Math.min(z, y) - Math.max(a, x)) / (z - a)) * 100}%` })
  return (
    <div className="table-wrap">
      <div className="[--col:44px] lg:[--col:34px]" style={{ minWidth: `calc(${FIRST}px + ${days.length} * var(--col))` }}>
        <div className="flex border-b border-gray-200 text-xs text-gray-600">
          <span className="sticky left-0 z-20 shrink-0 border-r border-gray-200 bg-white p-2 font-medium" style={{ width: FIRST }}>รถ</span>
          {days.map(d => <span key={d} title={formatThaiDayLong(d)} className={clsx('min-w-0 flex-1 py-2 text-center tabular-nums', d === today && 'bg-brand-100 font-semibold text-brand-800')}>{Number(d.slice(8))}</span>)}
        </div>
        {cars.map(c => (
          <div key={c.id} className="flex border-b border-gray-150">
            <span className="sticky left-0 z-10 shrink-0 break-words border-r border-gray-200 bg-white p-2 text-xs text-gray-900" style={{ width: FIRST }}>{carTitle(c)}</span>
            <span className="relative block h-14 flex-1 overflow-hidden">
              {days.map((d, i) => <span key={d} aria-hidden="true" className={clsx('absolute inset-y-0 border-r border-gray-150', d === today && 'bg-brand-50')} style={{ left: `${(i / days.length) * 100}%`, width: `${100 / days.length}%` }} />)}
              {blocks.filter(b => b.car_id === c.id && Date.parse(b.start_at) < z && Date.parse(b.end_at) > a).map(b => (
                <span key={b.id} role="img" aria-label={`งดให้เช่า ${b.reason} ${carWhen(b.start_at)} ถึง ${carWhen(b.end_at)}`} className="absolute inset-y-1 rounded border border-gray-300 bg-gray-100" style={{ ...HATCH, ...place(Date.parse(b.start_at), Date.parse(b.end_at)) }} />
              ))}
              {rows.map(r => {
                const x = r.car_id === c.id ? occupiedRange(r, now) : null
                if (!x || x[0] >= z || x[1] <= a) return null
                const late = rentalFlag(r, now) === 'overdue'
                return (
                  <Link key={r.id} href={`/cars/rentals/${r.id}`} prefetch={false} style={place(x[0], x[1])} aria-label={`${r.code} ${r.name} ${RENTAL_STATUS_LABEL[r.status]} ${carWhen(r.start_at)} ถึง ${carWhen(r.end_at)}`}
                    className={clsx('absolute inset-y-1 flex min-w-[8px] items-center overflow-hidden whitespace-nowrap rounded border px-1.5 text-xs font-medium', late ? 'border-red-300 bg-red-100 text-red-900' : STATUS_TONE[r.status])}>{r.name}</Link>
                )
              })}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
