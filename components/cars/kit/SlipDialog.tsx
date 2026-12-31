'use client'
// ตรวจสลิปที่ลูกค้าส่งจากลิงก์ (car_slip_set ใน supabase-fix-47): ดูรูป เทียบยอด แล้วกดรับเงิน หรือแจ้งว่าไม่ผ่าน
// โอนก้อนเดียวเป็นค่าเช่า + เงินประกันได้ : ลงเป็น 2 รายการในครั้งเดียว ; กดบันทึกซ้ำตอนเน็ตหลุดไม่ลงเงินซ้ำ
import { useState } from 'react'
import { ImageOff, Loader2, ReceiptText, RefreshCw } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { carWhen, toBkkParts, type CarSlip, type Rental } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { addDaysToKey, baht, bangkokTodayKey } from '@/lib/format'
import { parseMoneyInput, round2 } from '@/lib/money'
import CarDialog, { DialogMessage } from './CarDialog'
import { payMax } from './PayDialog'
import { PhotoViewer, useCarUrls } from './Photos'
import { Field } from './ui'

const REASONS = ['ยอดเงินไม่ตรง', 'ยังไม่เห็นเงินเข้าบัญชี', 'โอนผิดบัญชี', 'รูปไม่ชัด', 'ไม่ใช่สลิปของรายการนี้'] as const
type Owe = Pick<Rental, 'status' | 'due' | 'paid' | 'held' | 'deposit'>

/** แบ่งเงินก้อนเดียว: ค่าเช่าที่ค้างก่อน ที่เหลือเป็นเงินประกันเท่าที่ยังขาด (ลำดับเดียวกับยอดที่หน้าลูกค้าขอ) */
export function splitSlip(r: Owe, amount: number): { rent: number; deposit: number } {
  const owe = payMax(r, 'rent'), short = r.status === 'done' || r.status === 'cancelled' ? 0 : Math.max(0, round2(r.deposit - r.held))
  const all = amount > 0 ? amount : round2(owe + short), rent = Math.min(all, owe)
  return { rent, deposit: Math.min(round2(all - rent), short) }
}
/** ลงเงินไปแล้วจากปุ่มรับเงินปกติ (หลังลูกค้าส่งสลิป หรือก่อนหน้าไม่เกิน 24 ชม.) หรือไม่มียอดให้รับ = ปิดสลิปโดยไม่ลงเงินซ้ำได้ */
export function canClose(r: Owe & Pick<Rental, 'payments'>, slip: Pick<CarSlip, 'at'>): boolean {
  const { rent, deposit } = splitSlip(r, 0)
  return rent + deposit <= 0 || r.payments.some(p => !p.void_at && (p.kind === 'rent' || p.kind === 'deposit_in') && Date.parse(p.created_at) > Date.parse(slip.at) - 86_400_000)
}

export default function SlipDialog({ rental: r, slip, today: loaded, manager, onClose, onSaved, onReload }: {
  rental: Rental; slip: CarSlip; today: string; manager: boolean; onClose(): void; onSaved(r: Rental, text: string): void; onReload(): void
}) {
  // ไม่มียอดที่ขอให้โอน (สลิปใบที่สอง) = ให้พนักงานใส่ตามสลิป ไม่เดายอดให้
  const all = useState(() => splitSlip(r, 0))[0], first = slip.amount > 0 ? splitSlip(r, slip.amount) : { rent: 0, deposit: 0 }, close = canClose(r, slip), takes = all.rent + all.deposit > 0
  const [today] = useState(() => { const d = bangkokTodayKey(); return d > loaded ? d : loaded }) // หน้าอาจเปิดค้างข้ามคืน
  const text = (n: number) => (n > 0 ? String(n) : '')
  const [rent, setRent] = useState(text(first.rent))
  const [deposit, setDeposit] = useState(text(first.deposit))
  // วันที่รับเงิน = วันที่ลูกค้าส่งสลิป ; พนักงานลงย้อนหลังได้ไม่เกิน 3 วัน (car__pay)
  const [day, setDay] = useState(() => { const d = toBkkParts(slip.at).day; return d > today || (!manager && d < addDaysToKey(today, -3)) ? today : d })
  const [no, setNo] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState('')
  const [fail, setFail] = useState<{ error: string; stale?: boolean } | null>(null)
  const [big, setBig] = useState(false)
  const url = useCarUrls([slip.path])[slip.path]

  const value = (v: string) => (v.trim() === '' ? 0 : parseMoneyInput(v)), a = value(rent), b = value(deposit), max = payMax(r, 'rent')
  const badRent = a === null || a < 0 ? 'ใส่เป็นตัวเลข' : a > max + 0.004 ? `ค่าเช่าค้างอยู่ ${baht(max)}` : ''
  const badDeposit = b === null || b < 0 ? 'ใส่เป็นตัวเลข' : b > payMax(r, 'deposit_in') ? 'ยอดสูงเกินไป' : ''
  const sum = round2((a ?? 0) + (b ?? 0)), ok = !badRent && !badDeposit && sum > 0

  async function save(what: 'ok' | 'no', p: Record<string, unknown>, done: string) {
    if (busy) return
    setBusy(what)
    setFail(null)
    const res = await carRpc<Rental>('car_slip_set', { p_id: slip.id, p_what: what, p })
    setBusy('')
    if (res.ok) onSaved(res.data, done)
    else setFail(res)
  }
  const spin = (what: string) => busy === what && <Loader2 {...ICON_SM} className="animate-spin" />

  return (
    <CarDialog
      title={no ? 'แจ้งว่าสลิปไม่ผ่าน' : 'ตรวจสลิปจากลูกค้า'} subtitle={`${r.code} · ${r.name}`} icon={<ReceiptText {...ICON_SM} />} busy={busy !== ''} onClose={onClose}
      footer={
        <>
          <DialogMessage tone="err" text={fail?.error ?? ''} />
          {fail?.stale && <button type="button" className="btn-soft w-full" onClick={onReload}><RefreshCw {...ICON_SM} />โหลดข้อมูลล่าสุด</button>}
          {no ? (
            <div className="flex gap-2">
              <button type="button" className="btn-secondary px-5" disabled={busy !== ''} onClick={() => { setNo(false); setFail(null) }}>กลับ</button>
              <button type="button" className="btn-danger flex-1" disabled={busy !== '' || !reason.trim()} onClick={() => void save('no', { reason: reason.trim() }, 'แจ้งลูกค้าว่าสลิปไม่ผ่านแล้ว')}>{spin('no')}แจ้งลูกค้า</button>
            </div>
          ) : (
            <>
              {takes && <button type="button" className="btn-primary min-h-[48px] w-full" disabled={busy !== '' || !ok} onClick={() => void save('ok', { rent: a, deposit_in: b, paid_on: day }, `รับเงิน ${baht(sum)} แล้ว`)}>{spin('ok')}{ok ? `เงินเข้าแล้ว บันทึกรับ ${baht(sum)}` : 'ใส่จำนวนเงินที่รับ'}</button>}
              {close && <button type="button" className={takes ? 'btn-secondary w-full' : 'btn-primary min-h-[48px] w-full'} disabled={busy !== ''} onClick={() => void save('ok', { closed: true }, 'ปิดสลิปแล้ว')}>{!takes && spin('ok')}{takes ? 'ลงเงินก้อนนี้ไว้แล้ว ปิดสลิป' : 'ปิดสลิปโดยไม่ลงเงินเพิ่ม'}</button>}
              <button type="button" className="btn-danger-soft w-full" disabled={busy !== ''} onClick={() => { setNo(true); setFail(null) }}>สลิปไม่ผ่าน</button>
            </>
          )}
        </>
      }
    >
      {slip.dup && <DialogMessage tone="err" text={`รูปนี้มีอยู่ในใบเช่า ${slip.dup} ด้วย ตรวจว่าเป็นการโอนคนละครั้งก่อนรับเงิน`} />}
      <button type="button" className="mx-auto block max-w-full overflow-hidden rounded-xl border border-gray-200 bg-gray-50" disabled={!url} aria-label="ดูสลิปเต็มจอ" onClick={() => setBig(true)}>
        {url === undefined ? <span className="flex h-40 w-40 items-center justify-center text-gray-500"><Loader2 {...ICON} className="animate-spin" /></span>
          : url === '' ? <span className="flex h-40 w-56 flex-col items-center justify-center gap-1 text-sm text-gray-700"><ImageOff {...ICON} />เปิดรูปไม่ได้ ปิดแล้วเปิดใหม่</span>
          // eslint-disable-next-line @next/next/no-img-element
          : <img src={url} alt="สลิปจากลูกค้า" className="max-h-[36vh] max-w-full object-contain" />}
      </button>
      <p className="text-center text-sm text-gray-700">ส่งเมื่อ {carWhen(slip.at, true)}{slip.amount > 0 && <> · หน้าลูกค้าขอให้โอน <b className="tabular-nums text-gray-900">{baht(slip.amount)}</b></>}</p>
      {no ? (
        <Field label="เหตุผลที่ลูกค้าจะเห็น" required hint="ข้อความนี้ขึ้นในลิงก์ของลูกค้า ให้แนบสลิปใหม่">
          {p => (
            <>
              <div className="mb-2 flex flex-wrap gap-2">{REASONS.map(x => <button key={x} type="button" className="chip-toggle" aria-pressed={reason === x} disabled={busy !== ''} onClick={() => setReason(x)}>{x}</button>)}</div>
              <input {...p} className="input" maxLength={200} value={reason} disabled={busy !== ''} onChange={e => setReason(e.target.value)} />
            </>
          )}
        </Field>
      ) : takes ? (
        <>
          <DialogMessage tone="info" text="เปิดแอปธนาคารดูว่าเงินเข้าจริงก่อนกดรับ ระบบไม่ได้ตรวจสลิปกับธนาคารให้" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="ค่าเช่า/มัดจำ" error={badRent}>{p => <input {...p} className="input text-right text-lg font-semibold" inputMode="decimal" value={rent} disabled={busy !== ''} onChange={e => setRent(e.target.value)} />}</Field>
            {r.status !== 'done' && <Field label="เงินประกัน" error={badDeposit}>{p => <input {...p} className="input text-right text-lg font-semibold" inputMode="decimal" value={deposit} disabled={busy !== ''} onChange={e => setDeposit(e.target.value)} />}</Field>}
          </div>
          <p className="flex items-baseline justify-between gap-3 text-base text-gray-900"><span>{sum > 0 ? 'รวม ต้องเท่ากับยอดในสลิป' : 'ใส่ยอดตามที่เห็นในสลิป'}</span><b className="money text-xl">{baht(sum)}</b></p>
          {slip.amount > 0 && sum > 0 && Math.abs(sum - slip.amount) > 0.004 && <DialogMessage tone="warn" text={`ไม่เท่ายอดที่ขอให้โอน ${baht(slip.amount)}`} />}
          <Field label="วันที่เงินเข้า" hint={manager ? undefined : 'ย้อนหลังได้ไม่เกิน 3 วัน'}>{p => <input {...p} type="date" className="input" value={day} max={today} disabled={busy !== ''} onChange={e => setDay(e.target.value || today)} />}</Field>
        </>
      ) : (
        <DialogMessage tone="warn" text={r.status === 'cancelled' ? 'ใบนี้ยกเลิกแล้ว จึงลงรับเงินไม่ได้ ถ้าเงินเข้าจริง ให้คืนลูกค้า หรือกู้คืนใบเช่าก่อนแล้วค่อยรับ' : 'ใบนี้ไม่มียอดค้างแล้ว ถ้าลงเงินก้อนนี้ไว้แล้ว ให้ปิดสลิป ถ้าลูกค้าโอนเกินมา ต้องคืนลูกค้า'} />
      )}
      {big && url && <PhotoViewer url={url} alt="สลิปจากลูกค้า" onClose={() => setBig(false)} />}
    </CarDialog>
  )
}
