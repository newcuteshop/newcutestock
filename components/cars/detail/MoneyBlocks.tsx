'use client'
// หน้าใบเช่า: ยอดเงิน + รายการรับ/คืน (ตัวเลขมาจากฐานข้อมูล ไม่คิดใหม่)
import clsx from 'clsx'
import { Ban, Receipt, ReceiptText, RotateCcw, Wallet } from 'lucide-react'
import CountUp from '@/components/motion/CountUp'
import { ICON_SM } from '@/components/theme/icons'
import { baht, formatThaiDate } from '@/lib/format'
import { round2 } from '@/lib/money'
import { CAR_PAY_KIND_LABEL, CAR_PAY_METHOD_LABEL, carWhen, vatParts, type CarPayment, type CarSlip, type Rental } from '@/lib/cars'
import { payKinds } from '@/components/cars/kit/PayDialog'
import { canVoid } from './logic'
import { Block, PhotoButton, Row } from './parts'

export function MoneyBlock({ r, vat, onPay, onCharges, className }: { r: Rental; vat: boolean; onPay(): void; onCharges(): void; className?: string }) {
  const parts = vat ? vatParts(r.total) : null
  const need = round2(r.deposit - r.held)
  const tone = r.status === 'cancelled' ? 'off' : r.due > 0 ? 'due' : r.due < 0 ? 'over' : 'clear'
  return (
    <Block title="เงิน" icon={Wallet} className={className} action={payKinds(r).length > 0 && <button type="button" className="btn-soft px-3" onClick={onPay}><Wallet {...ICON_SM} />รับ / คืนเงิน</button>}>
      <div className="grid grid-cols-2 gap-2">
        <div className={clsx('rounded-lg border px-3 py-2.5', tone === 'due' ? 'border-red-200 bg-red-50 text-red-800' : tone === 'over' ? 'border-amber-200 bg-amber-50 text-amber-900' : tone === 'clear' ? 'border-green-200 bg-green-50 text-green-800' : 'border-gray-200 bg-gray-50 text-gray-700')}>
          <p className="text-xs font-medium">{tone === 'due' ? 'ค้างชำระ' : tone === 'over' ? 'รับเกิน ต้องคืนลูกค้า' : tone === 'clear' ? 'จ่ายครบแล้ว' : 'ยกเลิกแล้ว ไม่มียอดค้าง'}</p>
          <p className="money text-xl"><CountUp text={baht(Math.abs(r.due))} /></p>
        </div>
        <div className={clsx('rounded-lg border px-3 py-2.5', r.held > 0 ? 'border-brand-200 bg-brand-50' : 'border-gray-200 bg-gray-50')}>
          <p className="text-xs font-medium text-gray-700">ถือเงินประกัน</p>
          <p className="money text-xl text-gray-900"><CountUp text={baht(r.held)} /></p>
        </div>
      </div>
      <dl className="space-y-1.5 text-sm text-gray-700">
        <Row label={`ค่าเช่า ${r.days} วัน`} sub={`วันละ ${baht(r.day_price)}`}>{baht(round2(r.days * r.day_price))}</Row>
        {r.extras.map((l, i) => <Row key={`e${i}`} label={l.name}>{baht(l.amount)}</Row>)}
        {r.discount > 0 && <Row label="ส่วนลด">-{baht(r.discount)}</Row>}
        {r.charges.map((l, i) => <Row key={`c${i}`} label={l.name} sub="ค่าใช้จ่ายเพิ่ม">{baht(l.amount)}</Row>)}
        <Row label="ยอดรวม" className="border-t border-gray-200 pt-1.5 text-base font-semibold text-gray-900">{baht(r.total)}</Row>
        {parts && <Row label="ก่อน VAT" className="text-gray-600">{baht(parts.base)}</Row>}
        {parts && <Row label="VAT 7%" className="text-gray-600">{baht(parts.vat)}</Row>}
        <Row label="จ่ายแล้ว" sub={r.payments.some(p => p.kind === 'deposit_use' && !p.void_at) ? 'รวมที่หักจากเงินประกัน' : undefined}>{baht(r.paid)}</Row>
        <Row label="เงินประกันที่ต้องวาง" sub="ไม่ใช่รายได้ ต้องคืนลูกค้า" className="border-t border-gray-200 pt-1.5">{baht(r.deposit)}</Row>
        {need > 0 && (r.status === 'hold' || r.status === 'booked' || r.status === 'out') && <Row label="ประกันยังขาด" className="font-medium text-amber-800">{baht(need)}</Row>}
      </dl>
      {(r.status === 'out' || r.status === 'done') && <button type="button" className="btn-dashed w-full" onClick={onCharges}><ReceiptText {...ICON_SM} />เพิ่ม/แก้ค่าใช้จ่าย เช่น ใบสั่ง</button>}
    </Block>
  )
}

const SLIP_BADGE = { wait: ['badge-return', 'รอตรวจ'], no: ['badge-out', 'ไม่ผ่าน'], ok: ['badge-adjust', 'ปิดแล้ว'] } as const
/** สลิปที่ไม่มีรายการเงินรองรับ: รอตรวจ ไม่ผ่าน หรือปิดโดยไม่ลงเงิน (ที่รับเงินแล้วเปิดดูได้จากรายการเงินของมัน) */
export const looseSlips = (r: Pick<Rental, 'slips' | 'payments'>): CarSlip[] => (r.slips ?? []).filter(s => s.state !== 'ok' || !r.payments.some(p => p.slip === s.path && !p.void_at))
function Slips({ list, busy, onSlip, onReopen }: { list: CarSlip[]; busy: boolean; onSlip(s: CarSlip): void; onReopen(s: CarSlip): void }) {
  return (
    <ul className="space-y-2">
      {list.map(s => (
        <li key={s.id} className={clsx('space-y-2 rounded-lg border p-3', s.state === 'wait' ? 'border-amber-300 bg-amber-50' : 'border-gray-200')}>
          <div className="text-sm">
            <p className="font-medium text-gray-900">สลิปจากลูกค้า<span className={clsx(SLIP_BADGE[s.state][0], 'ml-2')}>{SLIP_BADGE[s.state][1]}</span></p>
            <p className="break-words text-gray-700">{carWhen(s.at, true)}{s.amount > 0 && ` · ยอดที่ขอให้โอน ${baht(s.amount)}`}</p>
            {s.reason && <p className="break-words text-red-700">{s.reason}{s.by_name && ` (${s.by_name})`}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {s.state === 'wait' ? <button type="button" className="btn-primary px-4" onClick={() => onSlip(s)}><ReceiptText {...ICON_SM} />ตรวจสลิป</button>
              : <><PhotoButton path={s.path} label="ดูสลิป" /><button type="button" className="btn-secondary px-3" disabled={busy} onClick={() => onReopen(s)}><RotateCcw {...ICON_SM} />ตรวจใหม่</button></>}
          </div>
        </li>
      ))}
    </ul>
  )
}

export function PaymentsBlock({ r, today, manager, me, busy, onSlip, onReopen, onVoid, onReceipt, className }: {
  r: Rental; today: string; manager: boolean; me: string; busy: boolean; onSlip(s: CarSlip): void; onReopen(s: CarSlip): void; onVoid(p: CarPayment): void; onReceipt?(p: CarPayment): void; className?: string
}) {
  const loose = looseSlips(r)
  return (
    <Block title="รายการเงิน" icon={Receipt} className={className}>
      {loose.length > 0 && <Slips list={loose} busy={busy} onSlip={onSlip} onReopen={onReopen} />}
      {r.payments.length === 0 ? <p className="text-sm text-gray-600">ยังไม่มีรายการเงิน กด "รับ / คืนเงิน" เมื่อรับเงินจากลูกค้า</p> : (
        <ul className="-my-3 divide-y divide-gray-150">
          {r.payments.map(p => {
            const minus = p.kind === 'refund' || p.kind === 'deposit_out'
            const receive = p.kind === 'rent' || p.kind === 'deposit_in' || p.kind === 'deposit_use'
            return (
              <li key={p.id} className="space-y-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-gray-900">{CAR_PAY_KIND_LABEL[p.kind]}{p.void_at && <span className="badge-out ml-2">ยกเลิกแล้ว</span>}</p>
                    <p className="break-words text-gray-700">{formatThaiDate(p.paid_on)}{p.kind !== 'deposit_use' && ` · ${CAR_PAY_METHOD_LABEL[p.method]}`}{p.by_name && ` · ${p.by_name}`}</p>
                    {p.note && <p className="break-words text-gray-700">{p.note}</p>}
                    {p.void_at && <p className="break-words text-red-700">ยกเลิกโดย {p.void_by || '-'}: {p.void_reason || '-'}</p>}
                  </div>
                  <span className={clsx('money shrink-0', p.void_at ? 'text-gray-500 line-through' : minus ? 'text-red-700' : 'text-gray-900')}>{minus ? '-' : ''}{baht(p.amount)}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.slip && <PhotoButton path={p.slip} label="ดูสลิป" />}
                  {receive && !p.void_at && onReceipt && <button type="button" className="btn-secondary px-3" onClick={() => onReceipt(p)}><ReceiptText {...ICON_SM} />ใบรับเงิน</button>}
                  {canVoid(p, today, manager, me) && <button type="button" className="btn-danger-soft px-3" onClick={() => onVoid(p)}><Ban {...ICON_SM} />ยกเลิกรายการ</button>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Block>
  )
}
