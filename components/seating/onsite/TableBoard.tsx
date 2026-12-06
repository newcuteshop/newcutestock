'use client'
// กระดานโต๊ะหน้างาน: ทุกโต๊ะเป็นปุ่ม "A1 7/10" (มาแล้ว/ที่นั่ง) — สีพร้อมข้อความเสมอ ; แตะ = ดูรายชื่อของโต๊ะนั้น
import clsx from 'clsx'
import { fillState, tableCode, type LayoutItem } from '@/lib/seating'

const TONE = {
  free: 'border-green-600 bg-green-50 text-green-800',
  near: 'border-amber-600 bg-amber-50 text-amber-900',
  full: 'border-brand-600 bg-brand-100 text-brand-800',
  over: 'border-red-600 bg-red-50 text-red-700',
} as const

export default function TableBoard({
  tables, arrived, selected, onSelect,
}: {
  tables: readonly LayoutItem[]
  arrived: ReadonlyMap<string, number>
  selected: string | null
  onSelect: (id: string | null) => void
}) {
  if (tables.length === 0) return <p className="empty-state">ยังไม่มีโต๊ะในผัง</p>
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="โต๊ะทั้งหมด (มาแล้ว/ที่นั่ง)">
      {tables.map(t => {
        const seats = t.seats ?? 0
        const n = arrived.get(t.id) ?? 0
        const st = n === 0 ? null : fillState(n, seats)
        const on = selected === t.id
        const code = tableCode(t) || '-'
        return (
          <li key={t.id}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onSelect(on ? null : t.id)}
              aria-label={`โต๊ะ ${code} มาแล้ว ${n} จาก ${seats} ที่${st === 'over' ? ' (เกิน)' : ''}`}
              className={clsx(
                'flex min-h-[44px] min-w-[4.5rem] flex-col items-center justify-center rounded-lg border px-2 py-1 leading-tight',
                st ? TONE[st] : 'border-gray-300 bg-white text-gray-700',
                on && 'ring-2 ring-brand-600 ring-offset-1',
              )}
            >
              <span className="text-sm font-bold">{code}</span>
              <span className="text-xs">{n}/{seats}{st === 'over' ? ' เกิน' : st === 'full' ? ' เต็ม' : ''}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
