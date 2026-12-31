'use client'
// ต่ออายุเอกสารรถเร็ว (ภาษี พ.ร.บ. ประกัน เช็กระยะ): วันครบกำหนดใหม่ แล้วลงค่าใช้จ่ายต่อได้เลย
import { useId, useRef, useState } from 'react'
import { CalendarClock, Loader2, Save } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiDate, isDayKey } from '@/lib/format'
import { parseMoneyInput } from '@/lib/money'
import { carTitle, type Car } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import { Field } from '@/components/cars/kit/ui'
import { DateField, SwitchRow } from '@/components/wedding/booking-form/fields'
import { yearBad } from '@/components/cars/customers/customerModel'
import { PAPER_DUE, PAPER_LABEL, changedOnly, nextYear, type CarPatch, type PaperKind } from './fleetModel'

export default function RenewDialog({ car, kind, today, onClose, onSaved }: { car: Car; kind: PaperKind; today: string; onClose(): void; onSaved(expense: boolean): void }) {
  const uid = useId()
  const service = kind === 'service', old = car[PAPER_DUE[kind]]
  const first = !old && !(service && car.service_odo) // ยังไม่เคยใส่กำหนด = แค่ลงข้อมูล ไม่ได้เพิ่งต่ออายุ
  const [day, setDay] = useState(() => (service || !old ? '' : nextYear(old)))
  const [odo, setOdo] = useState('')
  const [ins, setIns] = useState({ ins_company: car.ins_company, ins_policy: car.ins_policy, ins_class: car.ins_class })
  const [expense, setExpense] = useState(!first)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const busyRef = useRef(false)

  const km = odo.trim() ? parseMoneyInput(odo) : null
  const dayErr = !day ? (service && odo.trim() ? '' : service ? 'ใส่วันหรือเลขไมล์ครั้งต่อไป' : 'เลือกวันครบกำหนดใหม่') : yearBad(day) || (!isDayKey(day) || day <= today ? 'ต้องเป็นวันหลังจากวันนี้' : '')
  const odoErr = odo.trim() && (km === null || !Number.isInteger(km) || km <= car.odo || km > 3000000) ? `ต้องมากกว่าเลขไมล์ตอนนี้ (${car.odo.toLocaleString('en-US')} กม.)` : ''

  async function save() {
    if (busyRef.current) return
    setTried(true)
    if (dayErr || odoErr) { document.getElementById(`${uid}-day`)?.focus(); return }
    busyRef.current = true
    setBusy(true)
    setMsg('')
    const patch: CarPatch = { [PAPER_DUE[kind]]: day || null, ...(service ? { service_odo: km } : {}), ...(kind === 'ins' ? ins : {}) }
    const res = await carRpc('car_save_car', { p_id: car.id, p: changedOnly(patch, car) })
    busyRef.current = false
    setBusy(false)
    if (!res.ok) { setMsg(res.error); return }
    onSaved(expense)
  }

  return (
    <CarDialog title={first ? `ใส่กำหนด${service ? '' : ' '}${PAPER_LABEL[kind]}` : service ? 'เช็กระยะเสร็จแล้ว' : `ต่ออายุ ${PAPER_LABEL[kind]}`} subtitle={carTitle(car)} icon={<CalendarClock {...ICON_SM} />} busy={busy} onClose={onClose} footer={
      <>
        <DialogMessage tone="err" text={msg} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary w-full px-5 sm:w-auto">ยกเลิก</button>
          <button type="button" onClick={() => void save()} disabled={busy} className="btn-primary w-full px-6 sm:w-auto">{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}{busy ? 'กำลังบันทึก...' : 'บันทึก'}</button>
        </div>
      </>
    }>
      {old && <p className="text-sm text-gray-600">กำหนดเดิม {formatThaiDate(old)}</p>}
      <DateField id={`${uid}-day`} label={service ? 'เช็กระยะครั้งต่อไปวันที่' : first ? 'หมดอายุวันที่' : 'หมดอายุครั้งต่อไป'} value={day} onChange={setDay} disabled={busy} error={tried ? dayErr : null} hint={service ? 'ไม่รู้วันก็เว้นได้ ใส่เลขไมล์แทน' : undefined} />
      {service && (
        <Field label="หรือเมื่อครบ (กม.)" error={tried ? odoErr : undefined} hint={`เลขไมล์ตอนนี้ ${car.odo.toLocaleString('en-US')} กม.`}>
          {p => <input {...p} className="input text-right" inputMode="numeric" value={odo} maxLength={10} disabled={busy} onChange={e => setOdo(e.target.value)} />}
        </Field>
      )}
      {kind === 'ins' && ([['ins_company', 'บริษัทประกัน'], ['ins_policy', 'เลขกรมธรรม์ใหม่'], ['ins_class', 'ประกันชั้น']] as const).map(([k, label]) => (
        <Field key={k} label={label} hint={k === 'ins_policy' ? 'เลขนี้พิมพ์ลงในสัญญาเช่า' : k === 'ins_class' ? 'กรมธรรม์ต้องระบุว่าใช้ให้เช่าได้' : undefined}>
          {p => <input {...p} className="input" value={ins[k]} maxLength={100} disabled={busy} onChange={e => setIns(v => ({ ...v, [k]: e.target.value }))} />}
        </Field>
      ))}
      <SwitchRow checked={expense} onChange={setExpense} disabled={busy} label="ลงค่าใช้จ่ายต่อเลย" sub="บันทึกแล้วเปิดหน้าลงค่าใช้จ่ายของรถคันนี้" />
    </CarDialog>
  )
}
