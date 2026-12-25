'use client'
// ตารางเดือน: จอแคบ = เลขวัน + จุดสีไม่เกิน 3 · จอกว้าง = แถบสี "10:00 ชื่องาน" ไม่เกิน 3 + "+2" (สลับด้วย CSS ตามความกว้างจริงของแผ่น)
// คีย์บอร์ด: Tab เข้าตารางครั้งเดียว ลูกศร/PageUp/PageDown/Home/End เปลี่ยนวัน · เมาส์: ดับเบิลคลิก = เพิ่มงานวันนั้น · มือถือ: ปัดซ้าย/ขวา = เปลี่ยนเดือน
import { useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from 'react'
import clsx from 'clsx'
import type { AgendaJob } from '@/lib/agenda'
import { THAI_WEEKDAYS_SHORT, dayOfMonth, monthOfDay, weekdayOf } from '@/components/rental/calendar/dates'
import { cellView, chipsForHeight, colorVars, dayFromKey, fullDayLabel, gridDays } from './model'

export function WeekdayRow() {
  return (
    <div className="agd-wds" aria-hidden="true">
      {THAI_WEEKDAYS_SHORT.map((w, i) => <span key={w} className={clsx(i === 0 && 'agd-sun', i === 6 && 'agd-sat')}>{w}</span>)}
    </div>
  )
}

export default function MonthGrid({ month, today, day, jobsOf, onDay, onMonth, onAdd }: {
  month: string
  today: string
  day: string
  jobsOf(day: string): readonly AgendaJob[] | null
  onDay(day: string): void
  onMonth(step: 1 | -1): void
  onAdd(day: string): void
}) {
  const days = gridDays(month)
  const weeks = days.length / 7
  const gridRef = useRef<HTMLDivElement>(null)
  const [max, setMax] = useState(3)
  const focusNext = useRef(false)
  const touch = useRef<{ x: number; y: number } | null>(null)

  // ช่องเตี้ย (โน้ตบุ๊ก) โชว์แถบงานเท่าที่ลงพอดี
  useEffect(() => {
    const el = gridRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      const cell = el.firstElementChild
      if (cell) setMax(chipsForHeight(cell.getBoundingClientRect().height, el.clientWidth >= 1000))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [weeks])

  // เปลี่ยนวันด้วยลูกศร → โฟกัสตามไปที่ช่องใหม่ (รวมข้ามเดือน)
  useEffect(() => {
    if (!focusNext.current) return
    focusNext.current = false
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus()
  }, [day])

  function onKey(e: KeyboardEvent) {
    const next = dayFromKey(e.key, day)
    if (!next || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    focusNext.current = true
    onDay(next)
  }
  function onTouchEnd(e: TouchEvent) {
    const from = touch.current
    touch.current = null
    const t = e.changedTouches[0]
    if (!from || !t) return
    const dx = t.clientX - from.x
    if (Math.abs(dx) > 56 && Math.abs(t.clientY - from.y) < Math.abs(dx) * 0.6) onMonth(dx < 0 ? 1 : -1)
  }

  // Tab หยุดที่วันที่เลือก ; วันนั้นไม่อยู่ในตาราง = วันแรกของเดือน
  const stop = days.includes(day) ? day : `${month}-01`

  return (
    <>
      <WeekdayRow />
      <div
        ref={gridRef}
        role="group"
        aria-label="เลือกวัน"
        className="agd-grid"
        data-weeks={weeks}
        onKeyDown={onKey}
        onTouchStart={e => { touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null }}
        onTouchEnd={onTouchEnd}
      >
        {days.map(d => {
          const jobs = jobsOf(d)
          const list = jobs ?? []
          const { shown, more } = cellView(list, max)
          const wd = weekdayOf(d)
          return (
            <button
              key={d}
              type="button"
              data-day={d}
              tabIndex={d === stop ? 0 : -1}
              aria-pressed={d === day}
              aria-current={d === today ? 'date' : undefined}
              aria-label={`${fullDayLabel(d)}${d === today ? ' วันนี้' : ''}${jobs ? (list.length ? ` มี ${list.length} งาน` : ' ไม่มีงาน') : ''}`}
              onClick={() => onDay(d)}
              onDoubleClick={() => { if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) onAdd(d) }}
              className={clsx('agd-cell', monthOfDay(d) !== month && 'agd-out', wd === 0 && 'agd-sun', wd === 6 && 'agd-sat')}
            >
              <span className="agd-cell-top">
                <span className="agd-num">{dayOfMonth(d)}</span>
                {more > 0 && <span className="agd-more">+{more}</span>}
              </span>
              <span className="agd-dots">
                {list.slice(0, 3).map(j => <i key={j.id} style={colorVars(j.color)} className={clsx(j.done && 'agd-off')} />)}
              </span>
              <span className="agd-chips">
                {shown.map(j => (
                  <span
                    key={j.id}
                    title={j.start ? `${j.start} ${j.title}` : j.title}
                    className={clsx('agd-chip', j.done && 'agd-off')}
                    style={colorVars(j.color)}
                  >
                    {j.start && <b>{j.start}</b>} {j.title}
                  </span>
                ))}
              </span>
            </button>
          )
        })}
      </div>
    </>
  )
}
