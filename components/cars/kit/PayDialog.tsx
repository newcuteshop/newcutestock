'use client'
// รับ/คืนเงินของใบเช่า 1 รายการ (car_pay) — ใช้ร่วมกันหน้าใบเช่า หน้าแรก และหน้าการเงิน
// id รายการสร้างครั้งเดียวต่อการเปิด 1 ครั้ง → เน็ตหลุดแล้วกดบันทึกซ้ำไม่เกิดรายการซ้ำ
import { useMemo, useRef, useState } from 'react'
import { Loader2, Wallet } from 'lucide-react'
import QrImage from '@/components/rental/QrImage'
import { ICON_SM } from '@/components/theme/icons'
import { baht, bangkokTodayKey } from '@/lib/format'
import { parseMoneyInput, round2 } from '@/lib/money'
import { newUuid } from '@/lib/products'
import { isValidPromptPayId, promptPayPayload } from '@/lib/promptpay'
import { CAR_PAY_KIND_LABEL, CAR_PAY_METHOD_LABEL, payAsk, type CarPayKind, type CarPayMethod, type CarSettings, type Rental } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import CarDialog, { DialogMessage } from './CarDialog'
import PhotoPicker from './Photos'
import { Field } from './ui'

type Money = Pick<Rental, 'status' | 'due' | 'paid' | 'held' | 'deposit'>
/** ยอดสูงสุดของแต่ละชนิด (ตรงกับที่ฐานข้อมูลตรวจ) ; driver = มีแค่สิทธิ์ส่ง-รับรถ (car__drive_pay ใน fix-43) */
export function payMax(r: Money, kind: CarPayKind, driver = false): number {
  if (driver && kind === 'refund') return Math.max(0, round2(-r.due))
  if (driver && (kind === 'deposit_out' || kind === 'deposit_use') && r.status !== 'done') return 0
  if (kind === 'rent') return Math.max(0, r.due)
  if (kind === 'refund') return Math.max(0, r.paid)
  if (kind === 'deposit_out') return Math.max(0, r.held)
  if (kind === 'deposit_use') return Math.max(0, Math.min(r.held, r.due))
  return 9999999
}
/** ชนิดที่ทำได้ตอนนี้ */
export function payKinds(r: Money, driver = false): CarPayKind[] {
  const all: CarPayKind[] = ['rent', 'deposit_in', 'deposit_use', 'deposit_out', 'refund']
  return all.filter(k => (k === 'deposit_in' ? r.status !== 'cancelled' && r.status !== 'done' : payMax(r, k, driver) > 0))
}
export function firstAmount(r: Money & Pick<Rental, 'start_at'>, kind: CarPayKind, s: Pick<CarSettings, 'booking_money'>, now = Date.now()): number {
  if (kind === 'rent') { // ช่วงที่ลิงก์ลูกค้าขอเงินจอง = ตั้งต้นด้วยยอดเดียวกัน
    const ask = payAsk(r, s.booking_money, now)
    return ask?.kind === 'book' ? Math.min(ask.amount, payMax(r, kind)) : payMax(r, kind)
  }
  if (kind === 'deposit_in') return Math.max(0, round2(r.deposit - r.held))
  if (kind === 'refund') return r.status === 'cancelled' ? 0 : Math.max(0, round2(-r.due)) // ยกเลิกแล้วคืนเท่าไรให้พิมพ์เอง
  return payMax(r, kind)
}

export default function PayDialog({ rental, settings, today: loaded, manager, driver = false, initialKind, onClose, onSaved }: {
  rental: Rental
  settings: CarSettings
  today: string
  manager: boolean
  driver?: boolean
  initialKind?: CarPayKind
  onClose(): void
  onSaved(r: Rental): void
}) {
  const id = useRef(newUuid()).current
  const kinds = useMemo(() => payKinds(rental, driver), [rental, driver])
  const [kind, setKind] = useState<CarPayKind>(initialKind && kinds.includes(initialKind) ? initialKind : kinds[0] ?? 'rent')
  const text = (k: CarPayKind) => { const n = firstAmount(rental, k, settings); return n > 0 ? String(n) : '' }
  const [amount, setAmount] = useState(() => text(kind))
  const [method, setMethod] = useState<CarPayMethod>('transfer')
  const [today] = useState(() => { const d = bangkokTodayKey(); return d > loaded ? d : loaded }) // หน้าอาจเปิดค้างข้ามคืน
  const [day, setDay] = useState(today)
  const [slip, setSlip] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const n = parseMoneyInput(amount)
  const max = payMax(rental, kind, driver)
  const bad = amount.trim() === '' ? '' : n === null || n <= 0 ? 'ใส่จำนวนเงินเป็นตัวเลขมากกว่า 0' : n > max + 0.004 ? `ไม่เกิน ${baht(max)}` : ''
  const receive = kind === 'rent' || kind === 'deposit_in'
  const cashless = kind === 'deposit_use'
  const qr = receive && method === 'transfer' && n && !bad && isValidPromptPayId(settings.promptpay) ? promptPayPayload(settings.promptpay, n) : ''
  const methods: CarPayMethod[] = kind === 'rent' ? ['transfer', 'cash', 'card', 'wht', 'other'] : ['transfer', 'cash', 'card', 'other']

  async function save() {
    if (busy || uploading || !n || bad) return
    setBusy(true)
    setError('')
    const res = await carRpc<Rental>('car_pay', { p_id: rental.id, p: { id, kind, amount: n, method: cashless ? 'other' : method, paid_on: day, slip: slip[0] ?? null, note: note.trim() } })
    setBusy(false)
    if (res.ok) onSaved(res.data)
    else setError(res.error)
  }

  return (
    <CarDialog
      title={kinds.length > 1 ? 'รับ/คืนเงิน' : CAR_PAY_KIND_LABEL[kind]}
      subtitle={`${rental.code} · ${rental.name}`}
      icon={<Wallet {...ICON_SM} />}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone="err" text={error} />
          <button type="button" className="btn-primary w-full" disabled={busy || uploading || !n || !!bad} onClick={() => void save()}>
            {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : null}
            {uploading ? 'รอรูปอัปโหลดก่อน' : `บันทึก${CAR_PAY_KIND_LABEL[kind]}${n && !bad ? ` ${baht(n)}` : ''}`}
          </button>
        </>
      }
    >
      {kinds.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="ชนิดรายการเงิน">
          {kinds.map(k => (
            <button key={k} type="button" aria-pressed={k === kind} className="chip-toggle" disabled={busy} onClick={() => { setKind(k); setAmount(text(k)); if (k !== 'rent' && method === 'wht') setMethod('transfer') }}>{CAR_PAY_KIND_LABEL[k]}</button>
          ))}
        </div>
      )}
      <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-gray-50 p-3 text-center text-sm">
        <div><dt className="text-gray-600">ค้างชำระ</dt><dd className="money font-semibold">{baht(Math.max(0, rental.due))}</dd></div>
        <div><dt className="text-gray-600">รับแล้ว</dt><dd className="money font-semibold">{baht(rental.paid)}</dd></div>
        <div><dt className="text-gray-600">ถือประกัน</dt><dd className="money font-semibold">{baht(rental.held)}</dd></div>
      </dl>
      <Field label="จำนวนเงิน (บาท)" required error={bad} hint={kind === 'deposit_in' ? 'เงินประกันไม่ใช่รายได้ ต้องคืนลูกค้าในวันที่รับรถคืน' : cashless ? 'ย้ายจากเงินประกันมาจ่ายยอดค้าง ไม่มีเงินเข้าออกจริง' : undefined}>
        {p => <input {...p} className="input text-right text-xl font-semibold" inputMode="decimal" value={amount} disabled={busy} onChange={e => setAmount(e.target.value)} />}
      </Field>
      {!cashless && (
        <div>
          <span className="field-label">วิธีจ่าย</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="วิธีจ่าย">
            {methods.map(m => <button key={m} type="button" aria-pressed={m === method} className="chip-toggle" disabled={busy} onClick={() => setMethod(m)}>{CAR_PAY_METHOD_LABEL[m]}</button>)}
          </div>
          {method === 'wht' && <p className="field-hint">ลูกค้าบริษัทหักไว้ 5% ของค่าเช่า ขอหนังสือรับรอง 50 ทวิ แล้วแนบรูปด้านล่าง</p>}
        </div>
      )}
      {qr && <div className="flex flex-col items-center gap-1 rounded-2xl border border-gray-200 p-3"><QrImage text={qr} size={180} /><p className="text-sm text-gray-700">พร้อมเพย์ {baht(n ?? 0)}</p></div>}
      <Field label="วันที่" hint={manager ? undefined : 'ย้อนหลังได้ไม่เกิน 3 วัน'}>
        {p => <input {...p} type="date" className="input" value={day} max={today} disabled={busy} onChange={e => setDay(e.target.value || today)} />}
      </Field>
      {!cashless && (
        <div>
          <span className="field-label">สลิป/หลักฐาน</span>
          <PhotoPicker folder="pay" ownerId={rental.id} value={slip} onChange={setSlip} max={1} alt="สลิป" addLabel="แนบรูป" disabled={busy} onBusy={setUploading} />
        </div>
      )}
      <Field label="หมายเหตุ">{p => <input {...p} className="input" maxLength={300} value={note} disabled={busy} onChange={e => setNote(e.target.value)} />}</Field>
    </CarDialog>
  )
}
