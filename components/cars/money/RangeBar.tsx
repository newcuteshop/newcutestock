'use client'
// เลือกช่วงวันของผู้จัดการ: ปุ่มลัด + เลือกวันเอง (หน้าการเงินและรายงาน)
import { useEffect, useId, useState } from 'react'
import { CalendarRange, Loader2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { addMonths, monthFirstDay, monthLastDay } from '@/components/rental/calendar/dates'
import { DateField } from '@/components/wedding/booking-form/fields'
import { REPORT_PRESETS, presetRange, reportRangeProblem } from '@/components/wedding/money/reportRange'
import { addDaysToKey, formatThaiDate } from '@/lib/format'

export const rangeText = (from: string, to: string) => (from === to ? formatThaiDate(from) : `${formatThaiDate(from)} – ${formatThaiDate(to)}`)

export function rangePresets(today: string, daily: boolean): { label: string; from: string; to: string }[] {
  const month = today.slice(0, 7), yesterday = addDaysToKey(today, -1)
  return [
    ...(daily ? [{ label: 'วันนี้', from: today, to: today }, { label: 'เมื่อวาน', from: yesterday, to: yesterday }] : []),
    // เดือนหน้ายังไม่มีเงินเข้า-ออก จึงไม่มีปุ่ม
    ...REPORT_PRESETS.filter(p => p.key !== 'nextMonth').map(p => ({ label: p.label, ...presetRange(p.key, today) })),
    ...(daily ? [] : [{ label: '12 เดือนล่าสุด', from: monthFirstDay(addMonths(month, -11)), to: monthLastDay(month) }]),
  ]
}

export default function RangeBar({ from, to, today, daily = false, loading, onPick }: {
  from: string; to: string; today: string
  daily?: boolean // มีปุ่ม วันนี้/เมื่อวาน
  loading: boolean
  onPick(from: string, to: string): void
}) {
  const uid = useId()
  const presets = rangePresets(today, daily)
  const preset = presets.find(p => p.from === from && p.to === to)
  const [open, setOpen] = useState(!preset)
  const [a, setA] = useState(from)
  const [b, setB] = useState(to)
  useEffect(() => { setA(from); setB(to) }, [from, to])
  const problem = reportRangeProblem(a, b)
  return (
    <section className="card space-y-3 p-4 sm:p-5" aria-label="ช่วงวันที่">
      <div className="lift-scroll flex gap-2 overflow-x-auto scrollbar-none sm:flex-wrap" role="group" aria-label="เลือกช่วงวันที่">
        {presets.map(p => (
          <button key={p.label} type="button" className="chip-toggle lift-hover lift-tab" aria-pressed={!open && p === preset} onClick={() => { setOpen(false); onPick(p.from, p.to) }}>{p.label}</button>
        ))}
        <button type="button" className="chip-toggle lift-hover lift-tab" aria-pressed={open} aria-expanded={open} onClick={() => setOpen(o => !o)}><CalendarRange {...ICON_SM} />เลือกวันเอง</button>
      </div>
      {open && (
        <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start" noValidate onSubmit={e => { e.preventDefault(); if (!problem) onPick(a, b) }}>
          <DateField id={`${uid}-a`} label="ตั้งแต่วันที่" value={a} onChange={setA} />
          <DateField id={`${uid}-b`} label="ถึงวันที่" value={b} onChange={setB} />
          <button type="submit" disabled={!!problem || loading} className="btn-primary w-full sm:mt-7 sm:w-auto">
            {loading && <Loader2 {...ICON_SM} className="animate-spin" />}ดูยอดช่วงนี้
          </button>
          {problem && <p role="alert" className="text-sm text-red-700 sm:col-span-3">{problem}</p>}
        </form>
      )}
    </section>
  )
}
