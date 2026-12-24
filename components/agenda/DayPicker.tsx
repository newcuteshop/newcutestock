'use client'
// เลือกวันของงาน: ปฏิทินเดือนเล็ก แตะเลือก/แตะซ้ำเอาออก ได้หลายวัน (ปุ่มลัด 7 วัน/ทุกสัปดาห์/ทุกเดือน/ล้าง บอสสั่งเอาออก 24/12/2569)
// ทำประจำ: แตะ = เปลี่ยนวันเริ่ม ; วันที่ทำซ้ำโชว์เป็นสีอ่อน
// แก้งานเดิม: ปกติแตะวันใหม่ = ย้ายวัน ; เปิด "เลือกหลายวัน" = เพิ่มสำเนาให้วันอื่น
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import clsx from 'clsx'
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react'
import { AGENDA_DAYS_MAX } from '@/lib/agenda'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { addMonths, dayOfMonth, isMonthKey, monthLabel, monthOfDay, weekdayOf } from '@/components/rental/calendar/dates'
import { WeekdayRow } from './MonthGrid'
import { dayFromKey, daysText, fullDayLabel, gridDays, repeatText, toggleDay } from './model'

export default function DayPicker({ days, repeat = null, today, editDay, taken, onDays }: {
  days: readonly string[]
  /** ทุกวันที่ทำซ้ำ (เรียงแล้ว) ; ไม่ได้ทำประจำ = null */
  repeat?: readonly string[] | null
  today: string
  /** วันเดิมของงานที่กำลังแก้ ; งานใหม่ = null */
  editDay: string | null
  /** วันที่มีงานชุดเดียวกันอยู่แล้ว (เลือกซ้ำไม่ได้) */
  taken: ReadonlySet<string>
  onDays(days: readonly string[]): void
}) {
  const [month, setMonth] = useState(monthOfDay(days[0] ?? editDay ?? today))
  const [many, setMany] = useState(editDay === null)
  const [cursor, setCursor] = useState(days[0] ?? today)
  const [note, setNote] = useState('')
  const gridRef = useRef<HTMLDivElement>(null)
  const focusNext = useRef(false)
  const grid = gridDays(month)
  const again = new Set(repeat)
  const total = (repeat ?? days).length

  useEffect(() => {
    if (!focusNext.current) return
    focusNext.current = false
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus()
  }, [cursor, month])

  function pick(d: string) {
    if (taken.has(d)) return
    setCursor(d)
    setNote('')
    if (monthOfDay(d) !== month) setMonth(monthOfDay(d))
    if (!many || repeat) { onDays([d]); return }
    const next = toggleDay(days, d)
    if (next === days) setNote(`เลือกได้ครั้งละไม่เกิน ${AGENDA_DAYS_MAX} วัน`)
    else onDays(next)
  }
  function onKey(e: KeyboardEvent) {
    const next = dayFromKey(e.key, cursor)
    if (!next || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    focusNext.current = true
    setCursor(next)
    setMonth(monthOfDay(next))
  }
  function turn(step: number) {
    const m = addMonths(month, step)
    if (!isMonthKey(m)) return
    setMonth(m)
    setCursor(`${m}-01`)
  }
  function toggleMany() {
    if (many && days.length > 1) onDays([editDay !== null && days.includes(editDay) ? editDay : days[0]])
    setMany(!many)
  }

  return (
    <div className="agd-pick">
      <div className="agd-pick-head">
        <span className="agd-label" id="agd-days-label">{repeat ? 'วันเริ่ม' : 'วันที่'}</span>
        <span className={clsx('agd-count', total === 0 && 'agd-count-0')} role="status">{total === 0 ? 'ยังไม่ได้เลือกวัน' : `${repeat ? 'รวม' : 'เลือก'} ${total} วัน`}</span>
      </div>
      <div className="agd-pick-nav">
        <button type="button" className="agd-round" aria-label="เดือนก่อน" onClick={() => turn(-1)}><ChevronLeft {...ICON} /></button>
        <span aria-live="polite">{monthLabel(month)}</span>
        <button type="button" className="agd-round" aria-label="เดือนถัดไป" onClick={() => turn(1)}><ChevronRight {...ICON} /></button>
      </div>
      <WeekdayRow />
      <div ref={gridRef} role="group" aria-labelledby="agd-days-label" className="agd-pick-grid" onKeyDown={onKey}>
        {grid.map(d => {
          const wd = weekdayOf(d)
          const off = taken.has(d)
          return (
            <button
              key={d}
              type="button"
              data-day={d}
              data-field={d === cursor ? 'days' : undefined}
              tabIndex={d === (grid.includes(cursor) ? cursor : `${month}-01`) ? 0 : -1}
              aria-disabled={off || undefined}
              aria-pressed={repeat ? d === repeat[0] : days.includes(d)}
              aria-current={d === today ? 'date' : undefined}
              aria-label={`${fullDayLabel(d)}${d === today ? ' วันนี้' : ''}${off ? ' มีงานชุดนี้อยู่แล้ว' : again.has(d) ? ' ทำซ้ำ' : ''}`}
              onClick={() => pick(d)}
              className={clsx('agd-pick-day', monthOfDay(d) !== month && 'agd-out', again.has(d) && 'agd-again', wd === 0 && 'agd-sun', wd === 6 && 'agd-sat')}
            >
              {dayOfMonth(d)}
            </button>
          )
        })}
      </div>
      {editDay !== null && !repeat && (
        <button type="button" className="agd-key" aria-pressed={many} onClick={toggleMany}>
          <CalendarPlus {...ICON_SM} />เลือกหลายวัน (เพิ่มสำเนา)
        </button>
      )}
      {(note || days.length > 0) && <p className={clsx('agd-hint', note && 'agd-hint-err')} role={note ? 'alert' : undefined}>{note || (repeat ? repeatText(repeat, days[0]) : daysText(days))}</p>}
    </div>
  )
}
