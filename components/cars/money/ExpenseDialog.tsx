'use client'
// ลงค่าใช้จ่าย 1 รายการ (car_save_expense) — ใช้ในหน้าการเงินและหน้ารายละเอียดรถ
import { useId, useRef, useState } from 'react'
import { Loader2, ReceiptText } from 'lucide-react'
import { DateField } from '@/components/wedding/booking-form/fields'
import { ICON_SM } from '@/components/theme/icons'
import { CAR_EXPENSE_LABEL, carTitle, type Car, type CarExpense, type CarExpenseCat } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { baht, isDayKey } from '@/lib/format'
import { parseMoneyInput } from '@/lib/money'
import { newUuid } from '@/lib/products'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import ConfirmDialog from '@/components/cars/kit/ConfirmDialog'
import PhotoPicker from '@/components/cars/kit/Photos'
import { Field } from '@/components/cars/kit/ui'

const SHOP = 'shop' // ค่าใช้จ่ายกลาง ไม่ผูกกับรถ (car_id = null)
const CATS = Object.keys(CAR_EXPENSE_LABEL) as CarExpenseCat[]

export default function ExpenseDialog({ cars, carId, today, day, cat, initial, onClose, onSaved }: {
  cars: readonly Car[]
  carId?: string | null                // เลือกคันไว้ให้ (null/ไม่ส่ง = ค่าใช้จ่ายส่วนกลางหรือให้เลือกเอง)
  today: string
  day?: string                         // วันที่จ่ายที่ใส่ให้ก่อน (ไม่ส่ง = วันนี้)
  cat?: CarExpenseCat                  // ประเภทที่เลือกให้ก่อน
  initial?: CarExpense                 // แก้รายการเดิม
  onClose(): void
  onSaved(e: CarExpense): void
}) {
  const uid = useId()
  // รหัสสร้างครั้งเดียวต่อการเปิด 1 ครั้ง: เน็ตหลุดแล้วกดบันทึกใหม่ = แถวเดิม
  const [id] = useState(() => initial?.id ?? newUuid())
  const [f, setF] = useState(() => {
    const active = cars.filter(c => c.status !== 'off')
    return {
      cat: (initial?.cat ?? cat ?? '') as CarExpenseCat | '',
      amount: initial ? String(initial.amount) : '',
      day: initial?.day ?? day ?? today,
      // ร้านมีรถคันเดียว = เลือกให้เลย ; หลายคัน = ต้องเลือกเอง กันลงผิดคัน
      car: initial ? initial.car_id ?? SHOP : carId ?? (cars.length === 0 ? SHOP : active.length === 1 ? active[0].id : ''),
      vendor: initial?.vendor ?? '',
      note: initial?.note ?? '',
      slip: initial?.slip ? [initial.slip] : [] as string[],
    }
  })
  const [was] = useState(f)
  const [ask, setAsk] = useState(false)
  const [tried, setTried] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const box = useRef<HTMLDivElement>(null)

  const n = parseMoneyInput(f.amount)
  const errs = {
    cat: f.cat ? '' : 'เลือกประเภทค่าใช้จ่าย',
    amount: n === null || n <= 0 ? 'ใส่จำนวนเงินเป็นตัวเลขมากกว่า 0' : n > 9_999_999 ? 'จำนวนเงินมากเกินไป' : '',
    day: !isDayKey(f.day) ? 'เลือกวันที่จ่าย' : f.day > today ? 'เลือกวันล่วงหน้าไม่ได้ ลงเมื่อจ่ายเงินจริง' : '',
    car: f.car ? '' : 'เลือกรถ หรือเลือกส่วนกลางของร้าน',
  }
  const show = (k: keyof typeof errs) => (tried ? errs[k] : '')
  const set = (p: Partial<typeof f>) => { setF(v => ({ ...v, ...p })); setError('') }

  async function save() {
    if (lock.current || uploading) return
    setTried(true)
    if (Object.values(errs).some(Boolean)) {
      requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-bad]')?.focus())
      return
    }
    lock.current = true
    setBusy(true)
    setError('')
    const res = await carRpc<CarExpense>('car_save_expense', { p_id: id, p: {
      car_id: f.car === SHOP ? null : f.car, day: f.day, cat: f.cat, amount: n, vendor: f.vendor.trim(), note: f.note.trim(), slip: f.slip[0] ?? null,
    } })
    lock.current = false
    setBusy(false)
    if (res.ok) onSaved(res.data)
    else setError(res.error)
  }

  /** แตะนอกกล่องเพื่อเก็บแป้นพิมพ์บ่อย: กรอกแล้วต้องถามก่อนปิด */
  const close = () => { if (uploading || JSON.stringify(f) !== JSON.stringify(was)) setAsk(true); else onClose() }

  return (
    <CarDialog
      title={initial ? 'แก้ค่าใช้จ่าย' : 'ลงค่าใช้จ่าย'}
      icon={<ReceiptText {...ICON_SM} />}
      busy={busy}
      onClose={close}
      footer={
        <>
          <DialogMessage tone="err" text={error} />
          <button type="button" className="btn-primary w-full" disabled={busy || uploading} onClick={() => void save()}>
            {busy && <Loader2 {...ICON_SM} className="animate-spin" />}
            {uploading ? 'รอรูปอัปโหลดก่อน' : busy ? 'กำลังบันทึก...' : `บันทึกค่าใช้จ่าย${n && !errs.amount ? ` ${baht(n)}` : ''}`}
          </button>
        </>
      }
    >
      <div ref={box} className="space-y-4">
        <div role="group" aria-labelledby={`${uid}-cat`} tabIndex={-1} data-bad={show('cat') || undefined} className="outline-none">
          <span id={`${uid}-cat`} className="field-label">ประเภท<span className="text-red-700"> *</span></span>
          <div className="flex flex-wrap gap-2">
            {CATS.map(c => <button key={c} type="button" className="chip-toggle" aria-pressed={c === f.cat} disabled={busy} onClick={() => set({ cat: c })}>{CAR_EXPENSE_LABEL[c]}</button>)}
          </div>
          {show('cat') && <p role="alert" className="mt-1 text-xs font-medium text-red-700">{show('cat')}</p>}
        </div>
        <Field label="จำนวนเงิน (บาท)" required error={show('amount')}>
          {p => <input {...p} className="input text-right text-xl font-semibold" inputMode="decimal" autoComplete="off" maxLength={16} placeholder="0" value={f.amount} disabled={busy} onChange={e => set({ amount: e.target.value })} />}
        </Field>
        <Field label="ค่าใช้จ่ายของ" required error={show('car')}>
          {p => (
            <select {...p} className="input" value={f.car} disabled={busy} onChange={e => set({ car: e.target.value })}>
              <option value="" disabled>เลือกรถ</option>
              <option value={SHOP}>ส่วนกลางของร้าน (ไม่ระบุคัน)</option>
              {cars.map(c => <option key={c.id} value={c.id}>{carTitle(c)}</option>)}
              {f.car && f.car !== SHOP && !cars.some(c => c.id === f.car) && <option value={f.car}>รถที่ลบแล้ว</option>}
            </select>
          )}
        </Field>
        <DateField id={`${uid}-day`} label="วันที่จ่าย" max={today} value={f.day} disabled={busy} error={show('day')} onChange={v => set({ day: v })} />
        <Field label="จ่ายให้ร้าน/ใคร">
          {p => <input {...p} className="input" maxLength={120} placeholder="เช่น ศูนย์บริการ" value={f.vendor} disabled={busy} onChange={e => set({ vendor: e.target.value })} />}
        </Field>
        <Field label="หมายเหตุ">
          {p => <textarea {...p} rows={2} maxLength={300} className="input" value={f.note} disabled={busy} onChange={e => set({ note: e.target.value })} />}
        </Field>
        <div>
          <span className="field-label">รูปบิล/สลิป</span>
          <PhotoPicker folder="exp" ownerId={id} value={f.slip} onChange={slip => set({ slip })} max={1} alt="บิล" addLabel="แนบรูป" disabled={busy} onBusy={setUploading} />
        </div>
      </div>
      {ask && (
        <div className="relative z-[70] !mt-0">
          <ConfirmDialog open title="ยังไม่ได้บันทึก" confirmLabel="ออกโดยไม่บันทึก" tone="danger" onConfirm={onClose} onCancel={() => setAsk(false)}>
            <p>ค่าใช้จ่ายที่กรอกไว้จะหาย</p>
          </ConfirmDialog>
        </div>
      )}
    </CarDialog>
  )
}
