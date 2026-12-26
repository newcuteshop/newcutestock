'use client'
// ต่อเวลาเช่า / เปลี่ยนเวลาคืน: คิดวันและราคาใหม่ให้เห็นก่อนบันทึก ; ฐานข้อมูลตรวจรถชนคิวอีกชั้น
import { useId, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { addDaysToKey, baht } from '@/lib/format'
import { parseMoneyInput, round2 } from '@/lib/money'
import { carSpan, carWhen, dayPriceFor, fromBkkParts, rentDays, rentalTotal, toBkkParts, type Car, type CarSettings, type Rental } from '@/lib/cars'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import { Field } from '@/components/cars/kit/ui'
import { DateField, MoneyInput, TimeField } from '@/components/wedding/booking-form/fields'
import { editRental, liveNext } from './logic'
import { Row, SaveFooter, useSave } from './parts'

export default function ExtendDialog({ rental: r, car, settings, now, onClose, onSaved, onReload }: {
  rental: Rental; car: Car | undefined; settings: CarSettings; now: number; onClose(): void; onSaved(r: Rental): void; onReload(): void
}) {
  const uid = useId()
  const [day, setDay] = useState(() => toBkkParts(r.end_at).day)
  const [time, setTime] = useState(() => toBkkParts(r.end_at).time)
  const [daysText, setDaysText] = useState<string | null>(null)   // null = ตามเวลาที่เลือก
  const [price, setPrice] = useState(() => String(r.day_price))
  const save = useSave(onSaved)

  const end = fromBkkParts(day, time)
  const endMs = end ? Date.parse(end) : 0
  const moved = !!end && endMs !== Date.parse(r.end_at)
  // ไม่เปลี่ยนเวลา = คงจำนวนวันที่ตกลงกันไว้ (อาจลดหรือแถมไว้ตอนจอง)
  const autoDays = moved ? rentDays(r.start_at, end, settings.grace_hours) : r.days
  const days = daysText === null ? autoDays : parseMoneyInput(daysText)
  const perDay = parseMoneyInput(price)
  const daysBad = days === null || !Number.isInteger(days) || days < 1 || days > 1000 ? 'ใส่จำนวนวันเป็นเลขเต็ม 1 ถึง 1000' : ''
  const listed = car && !daysBad ? dayPriceFor(car.rates, days as number) : 0
  const next = liveNext(r, now)
  const gap = next && end ? Date.parse(next.start_at) - endMs : Infinity
  const timeBad = !end ? 'เลือกวันและเวลาคืนให้ครบ' : endMs <= Date.parse(r.start_at) ? 'เวลาคืนต้องหลังเวลารับรถ' : next && gap < 0 ? `รถติดคิว ${next.code} รับรถ ${carWhen(next.start_at, true)}` : save.fail?.clash ? 'รถไม่ว่างช่วงนี้' : ''
  const total = !timeBad && !daysBad && perDay !== null && perDay >= 0 ? rentalTotal({ ...r, days: days as number, day_price: perDay }) : null
  const priceBad = perDay === null || perDay < 0 ? 'ใส่ราคาเป็นตัวเลข' : total !== null && total < 0 ? 'ส่วนลดมากกว่าค่าเช่า' : null
  const changed = total !== null && !priceBad && (moved || days !== r.days || perDay !== r.day_price)
  const due = total === null ? 0 : round2(total - r.paid)

  function touch(d: string, t: string) { setDay(d); setTime(t); setDaysText(null); save.setFail(null) }
  function submit() {
    if (!changed || !end) return
    void save.run(() => editRental(r, { ...(moved ? { end_at: end } : {}), ...(days !== r.days ? { days: days as number } : {}), ...(perDay !== r.day_price ? { day_price: perDay as number } : {}) }))
  }

  return (
    <CarDialog
      title="ต่อเวลา / เปลี่ยนเวลาคืน"
      subtitle={`${r.code} · ${r.name}`}
      icon={<CalendarClock {...ICON_SM} />}
      busy={save.busy}
      onClose={onClose}
      footer={<SaveFooter save={save} label="บันทึกเวลาคืนใหม่" disabled={!changed} onSave={submit} onClose={onClose} onReload={onReload} />}
    >
      <dl className="panel space-y-1 px-3.5 py-3 text-sm text-gray-700">
        <Row label="รับรถ">{carWhen(r.start_at)}</Row>
        <Row label="กำหนดคืนเดิม">{carWhen(r.end_at)}</Row>
        {next && <Row label="คิวถัดไปของรถคันนี้" sub={`${next.code} ${next.name}`}>{carWhen(next.start_at)}</Row>}
      </dl>
      <div className="flex flex-wrap gap-2" role="group" aria-label="ต่อเวลาเร็ว">
        {[1, 2, 3, 7].map(n => (
          <button key={n} type="button" className="chip-toggle" disabled={save.busy} onClick={() => { const e = toBkkParts(r.end_at); touch(addDaysToKey(e.day, n), e.time) }}>+{n} วัน</button>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
        <DateField id={`${uid}-d`} label="คืนวันที่" min={toBkkParts(r.start_at).day} value={day} disabled={save.busy} error={timeBad || null} onChange={v => touch(v, time)} />
        <TimeField id={`${uid}-t`} label="เวลา" value={time} disabled={save.busy} onChange={v => touch(day, v)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="คิดเงินกี่วัน" error={daysBad} hint={`รวมทั้งใบ ตามเวลา = ${autoDays} วัน`}>
          {p => <input {...p} className="input text-right tabular-nums" inputMode="numeric" value={daysText ?? String(autoDays)} disabled={save.busy} onChange={e => setDaysText(e.target.value.replace(/[^0-9๐-๙]/g, ''))} />}
        </Field>
        <div>
          <label htmlFor={`${uid}-p`} className="field-label">ราคาต่อวัน (บาท)</label>
          <MoneyInput id={`${uid}-p`} value={price} disabled={save.busy} error={priceBad} onChange={setPrice} />
        </div>
      </div>
      {listed > 0 && listed !== perDay && (
        <button type="button" className="btn-soft w-full" disabled={save.busy} onClick={() => setPrice(String(listed))}>ใช้ราคาตามตาราง {days} วัน = วันละ {baht(listed)}</button>
      )}
      {total !== null && !priceBad && (
        <dl className="panel space-y-1 px-3.5 py-3 text-sm text-gray-700" aria-live="polite">
          <Row label="ยอดรวมเดิม">{baht(r.total)}</Row>
          <Row label="ยอดรวมใหม่" className="font-semibold text-gray-900">{baht(total)}</Row>
          <Row label={due < 0 ? 'ต้องคืนลูกค้า' : 'ค้างชำระหลังเปลี่ยน'}>{baht(Math.abs(due))}</Row>
        </dl>
      )}
      {gap >= 0 && gap < settings.buffer_hours * 3600_000 && <DialogMessage tone="warn" text={`เหลือเวลาเตรียมรถก่อนคิวถัดไป ${carSpan(gap)} (ปกติ ${settings.buffer_hours} ชม.)`} />}
      {r.status === 'out' && end && endMs <= now && !timeBad && <DialogMessage tone="warn" text="เวลานี้ผ่านไปแล้ว ใบเช่าจะยังขึ้นว่าเลยกำหนดคืน" />}
      {r.contract_ok && changed && <DialogMessage tone="info" text="บันทึกแล้วต้องให้ลูกค้าเซ็นสัญญาใหม่ เพราะวันคืนหรือราคาเปลี่ยนไปจากฉบับที่เซ็น" />}
    </CarDialog>
  )
}
