'use client'
// กันช่วงที่รถไม่ว่าง (เข้าศูนย์ / ใช้เอง): เพิ่ม แก้ ลบ — ฐานข้อมูลเป็นคนตัดสินว่าชนกับใบเช่าหรือไม่
import { useId, useRef, useState } from 'react'
import { Loader2, Save, Trash2, Wrench } from 'lucide-react'
import { carTitle, fromBkkParts, toBkkParts, type Car, type CarBlock } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { addDaysToKey, bangkokTodayKey, isDayKey } from '@/lib/format'
import { newUuid } from '@/lib/products'
import { ICON_SM } from '@/components/theme/icons'
import ConfirmDialog from '@/components/integrations/ConfirmDialog'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import { Field } from '@/components/cars/kit/ui'
import { DateField, SwitchRow, TimeField } from '@/components/wedding/booking-form/fields'
import { blockWhen, wholeDays } from './calendarModel'

const REASONS = ['เข้าศูนย์/ซ่อม', 'ใช้เอง', 'ล้าง/เตรียมรถ']

export default function BlockDialog({ cars, carId, initial, day, onClose, onSaved }: {
  cars: readonly Car[]
  carId: string                        // '' = ให้เลือกรถในป็อปอัป
  initial: CarBlock | null             // null = เพิ่มใหม่
  day?: string                         // วันเริ่มที่เลือกไว้ให้
  onClose(): void
  onSaved(b: CarBlock | null): void    // null = ลบช่วงนี้แล้ว
}) {
  const uid = useId()
  const [id] = useState(() => initial?.id ?? newUuid())   // กดซ้ำหลังเน็ตหลุด = ช่วงเดิม ไม่เกิดช่วงใหม่
  const options = cars.filter(c => c.status !== 'off' || c.id === (initial?.car_id ?? carId))
  const [f, setF] = useState(() => {
    const car = initial?.car_id ?? (carId || (options.length === 1 ? options[0].id : ''))
    const reason = initial?.reason ?? ''
    if (initial) {
      const w = wholeDays(initial), s = toBkkParts(initial.start_at), e = toBkkParts(initial.end_at)
      return { car, reason, all: w !== null, startDay: s.day, endDay: w ? w.to : e.day, startTime: w ? '09:00' : s.time, endTime: w ? '18:00' : e.time }
    }
    const d = isDayKey(day) ? day : bangkokTodayKey()
    return { car, reason, all: true, startDay: d, endDay: d, startTime: '09:00', endTime: '18:00' }
  })
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [asking, setAsking] = useState(false)
  const busyRef = useRef(false)

  const start = fromBkkParts(f.startDay, f.all ? '00:00' : f.startTime)
  const end = f.all ? fromBkkParts(addDaysToKey(f.endDay, 1), '00:00') : fromBkkParts(f.endDay, f.endTime)
  const errs = {
    car: f.car ? '' : 'เลือกรถก่อน',
    start: start ? '' : f.all ? 'เลือกวันเริ่ม' : 'ใส่วันและเวลาเริ่มให้ครบ',
    end: !end ? (f.all ? 'เลือกวันสุดท้าย' : 'ใส่วันและเวลาจบให้ครบ') : start && Date.parse(end) <= Date.parse(start) ? (f.all ? 'วันสุดท้ายต้องไม่ก่อนวันเริ่ม' : 'เวลาจบต้องหลังเวลาเริ่ม') : '',
  }
  const show = (k: keyof typeof errs) => (tried ? errs[k] : '')
  const set = (p: Partial<typeof f>) => { setF(v => ({ ...v, ...p })); setMsg('') }
  const setStart = (v: string) => set({ startDay: v, ...(isDayKey(v) && f.endDay < v ? { endDay: v } : {}) })

  async function run(call: () => ReturnType<typeof carRpc>, done: CarBlock | null) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setMsg('')
    const res = await call()
    busyRef.current = false
    setBusy(false)
    if (res.ok) { onSaved(done); return }
    setAsking(false)
    setMsg(res.clash && f.all ? `${res.error}\nถ้าจะงดเฉพาะบางเวลา ให้ปิด "งดทั้งวัน" แล้วใส่เวลา` : res.error)
  }
  function save() {
    setTried(true)
    const bad = (['car', 'start', 'end'] as const).find(k => errs[k])
    if (bad || !start || !end) { document.getElementById(`${uid}-${bad}`)?.focus(); return }
    const reason = f.reason.trim()
    void run(() => carRpc('car_save_block', { p_id: id, p_car: f.car, p_from: start, p_to: end, p_reason: reason }), { id, car_id: f.car, start_at: start, end_at: end, reason })
  }

  // สลับแทนการซ้อน: ป็อปอัปยืนยันอยู่ชั้นต่ำกว่าป็อปอัปฟอร์ม
  if (asking && initial) {
    return (
      <ConfirmDialog open title="ลบช่วงงดให้เช่านี้?" confirmLabel="ลบช่วงนี้" tone="danger" busy={busy} onCancel={() => setAsking(false)}
        onConfirm={() => void run(() => carRpc('car_delete_block', { p_id: id }), null)}>
        <p>{carTitle(cars.find(c => c.id === initial.car_id))} · {blockWhen(initial)}</p>
        <p>ลบแล้วลูกค้าจองรถคันนี้ในช่วงดังกล่าวได้ทันที</p>
      </ConfirmDialog>
    )
  }
  return (
    <CarDialog
      title={initial ? 'แก้ช่วงงดให้เช่า' : 'งดให้เช่าชั่วคราว'}
      subtitle="ช่วงนี้จะจองรถคันนี้ไม่ได้"
      icon={<Wrench {...ICON_SM} />}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          {msg && <DialogMessage tone="err" text={msg} />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {initial && <button type="button" onClick={() => { setMsg(''); setAsking(true) }} disabled={busy} className="btn-danger-soft w-full px-4 sm:mr-auto sm:w-auto"><Trash2 {...ICON_SM} />ลบช่วงนี้</button>}
            <button type="button" onClick={onClose} disabled={busy} className="btn-secondary w-full px-5 sm:w-auto">ปิด</button>
            <button type="button" onClick={save} disabled={busy} className="btn-primary w-full px-6 sm:w-auto">
              {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
              {busy ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
          </div>
        </>
      }
    >
      <div>
        <label htmlFor={`${uid}-car`} className="field-label">รถ</label>
        <select id={`${uid}-car`} className="input" value={f.car} disabled={busy} aria-invalid={show('car') ? true : undefined} aria-describedby={show('car') ? `${uid}-car-err` : undefined} onChange={e => set({ car: e.target.value })}>
          <option value="">เลือกรถ</option>
          {options.map(c => <option key={c.id} value={c.id}>{carTitle(c)}</option>)}
        </select>
        {show('car') && <p id={`${uid}-car-err`} role="alert" className="mt-1 text-sm font-medium text-red-700">{errs.car}</p>}
      </div>
      <SwitchRow checked={f.all} onChange={v => set({ all: v })} disabled={busy} label="งดทั้งวัน" sub="ปิดเพื่อใส่เวลาเริ่มและเวลาจบเอง" />
      <div className={f.all ? 'grid gap-3 sm:grid-cols-2' : 'grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3'}>
        <DateField id={`${uid}-start`} label="เริ่มวันที่" value={f.startDay} onChange={setStart} disabled={busy} error={show('start') || null} />
        {!f.all && <TimeField id={`${uid}-start-t`} label="เวลา" value={f.startTime} onChange={v => set({ startTime: v })} disabled={busy} />}
        <DateField id={`${uid}-end`} label="ถึงวันที่" min={f.startDay || undefined} value={f.endDay} onChange={v => set({ endDay: v })} disabled={busy} error={show('end') || null} />
        {!f.all && <TimeField id={`${uid}-end-t`} label="เวลา" value={f.endTime} onChange={v => set({ endTime: v })} disabled={busy} />}
      </div>
      <div className="space-y-2">
        <Field label="เหตุผล" hint="ไม่บังคับ แต่ช่วยให้คนอื่นรู้ว่ารถไปไหน">
          {p => <input {...p} type="text" className="input" maxLength={200} autoComplete="off" placeholder="เช่น เช็กระยะที่ศูนย์" value={f.reason} disabled={busy} onChange={e => set({ reason: e.target.value })} />}
        </Field>
        <div className="flex flex-wrap gap-2" role="group" aria-label="เหตุผลที่ใช้บ่อย">
          {REASONS.map(r => <button key={r} type="button" className="chip-toggle" aria-pressed={f.reason.trim() === r} disabled={busy} onClick={() => set({ reason: r })}>{r}</button>)}
        </div>
      </div>
    </CarDialog>
  )
}
