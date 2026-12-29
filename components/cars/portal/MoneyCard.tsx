'use client'
// ค่าเช่าและเงินประกัน (ช่องทางโอนอยู่ใน PayCard)
import clsx from 'clsx'
import { Wallet } from 'lucide-react'
import type { MyCar } from '@/lib/carsLink'
import { baht } from '@/lib/format'
import { Message, Section } from './parts'
import { SLIP_TEXT, depositLeft, holdOver, slipWhen } from './portalModel'

function Line({ name, amount, note, strong }: { name: string; amount: number; note?: string; strong?: boolean }) {
  return (
    <li className="py-2">
      <p className={clsx('flex items-baseline justify-between gap-4 text-base text-gray-900', strong && 'text-lg font-semibold')}>
        <span className="min-w-0 break-words">{name}</span><span className="shrink-0 tabular-nums">{baht(amount)}</span>
      </p>
      {note && <p className="text-sm text-gray-600">{note}</p>}
    </li>
  )
}

export default function MoneyCard({ rent: r, now }: { rent: MyCar; now: number }) {
  const owe = r.due > 0.005 ? r.due : 0, refund = r.due < -0.005 ? -r.due : 0, left = depositLeft(r)
  // เงินประกันที่วางไว้ทั้งหมด = หักเป็นค่าใช้จ่าย + คืนแล้ว + ยังอยู่กับร้าน
  const placed = `วางไว้ ${baht(r.dep_used + r.dep_back + r.held)}${r.dep_used > 0 ? ` หักเป็นค่าใช้จ่ายแล้ว ${baht(r.dep_used)}` : ''}`
  return (
    <Section icon={Wallet} title="ค่าเช่าและเงินประกัน">
      <ul className="divide-y divide-gray-100">
        <Line name={`ค่าเช่า ${r.days} วัน วันละ ${baht(r.day_price)}`} amount={r.days * r.day_price} />
        {r.extras.map((l, i) => <Line key={`e${i}`} {...l} />)}
        {r.discount > 0 && <Line name="ส่วนลด" amount={-r.discount} />}
        {r.charges.map((l, i) => <Line key={`c${i}`} {...l} />)}
        <Line name="รวม" amount={r.total} strong />
        <Line name="จ่ายแล้ว" amount={r.paid} note={r.dep_used > 0 ? `รวม ${baht(r.dep_used)} ที่หักจากเงินประกันแล้ว` : undefined} />
        {refund > 0 ? <Line name="ร้านต้องคืนให้คุณ" amount={refund} strong /> : <Line name={owe > 0 ? 'เหลือจ่าย' : 'เหลือจ่าย (ครบแล้ว)'} amount={owe} strong note={r.status === 'done' && owe > 0 && r.held > 0 ? 'ร้านหักจากเงินประกันที่ยังอยู่กับร้าน' : undefined} />}
        {r.dep_back > 0 && <Line name="คืนเงินประกันให้คุณแล้ว" amount={r.dep_back} strong note={placed} />}
        {r.status === 'done'
          ? r.held > 0 && <Line name="เงินประกันที่ยังอยู่กับร้าน" amount={r.held} strong note={r.dep_used > 0 && r.dep_back <= 0 ? placed : undefined} />
          : r.deposit > 0 && <Line name="เงินประกัน" amount={r.deposit} strong note={`${left <= 0 ? 'วางครบแล้ว' : r.held > 0 ? `วางแล้ว ${baht(r.held)} เหลืออีก ${baht(left)}` : 'ยังไม่ได้วาง'} ไม่ใช่ค่าเช่า ได้คืนเมื่อคืนรถเรียบร้อย`} />}
      </ul>
      {!!r.slips?.length && (
        <div>
          <h3 className="text-base font-semibold text-gray-900">สลิปที่ส่งให้ร้าน</h3>
          <ul className="divide-y divide-gray-100">
            {r.slips.map((x, i) => (
              <li key={i} className="flex items-baseline justify-between gap-4 py-2 text-base">
                <span className="min-w-0 text-gray-900">{x.state === 'wait' && x.amount > 0 && <span className="block tabular-nums">ยอดที่ขอให้โอน {baht(x.amount)}</span>}<span className="block">ส่งเมื่อ {slipWhen(x)}</span></span>
                <span className={clsx('shrink-0 font-medium', x.state === 'ok' ? 'text-green-800' : x.state === 'no' ? 'text-red-800' : 'text-amber-900')}>{SLIP_TEXT[x.state]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(owe > 0 || left > 0) && holdOver(r, now) && !r.slips?.some(x => x.state === 'wait') && <Message tone="warn">เลยเวลาเก็บคิวรถแล้ว ยังไม่ต้องโอนเงิน ติดต่อร้านก่อน</Message>}
    </Section>
  )
}
