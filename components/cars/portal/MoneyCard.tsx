'use client'
// ค่าเช่า เงินประกัน และช่องทางโอน
import type { ReactNode } from 'react'
import clsx from 'clsx'
import { MessageCircle, Wallet } from 'lucide-react'
import CopyButton from '@/components/book/CopyButton'
import { lineHref } from '@/components/book/links'
import { ICON_SM } from '@/components/theme/icons'
import type { MyCar } from '@/lib/carsLink'
import { baht } from '@/lib/format'
import { formatPromptPayId, isValidPromptPayId, parsePromptPayId } from '@/lib/promptpay'
import { Message, Section } from './parts'
import { bookingDue, depositLeft, holdOver } from './portalModel'
import { shopContact } from './Shell'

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
        {refund > 0 ? <Line name="ร้านต้องคืนให้คุณ" amount={refund} strong /> : <Line name={owe > 0 ? 'เหลือจ่าย' : 'เหลือจ่าย (ครบแล้ว)'} amount={owe} strong />}
        {r.dep_back > 0 && <Line name="คืนเงินประกันให้คุณแล้ว" amount={r.dep_back} strong note={placed} />}
        {r.status === 'done'
          ? r.held > 0 && <Line name="เงินประกันที่ยังอยู่กับร้าน" amount={r.held} strong note={r.dep_used > 0 && r.dep_back <= 0 ? placed : undefined} />
          : r.deposit > 0 && <Line name="เงินประกัน" amount={r.deposit} strong note={`${left <= 0 ? 'วางครบแล้ว' : r.held > 0 ? `วางแล้ว ${baht(r.held)} เหลืออีก ${baht(left)}` : 'ยังไม่ได้วาง'} ไม่ใช่ค่าเช่า ได้คืนเมื่อคืนรถเรียบร้อย`} />}
      </ul>
      {(owe > 0 || left > 0) && (holdOver(r, now) ? <Message tone="warn">เลยเวลาเก็บคิวรถแล้ว ยังไม่ต้องโอนเงิน ติดต่อร้านก่อน</Message> : <PayTo rent={r} />)}
    </Section>
  )
}

function PayTo({ rent: r }: { rent: MyCar }) {
  const first = bookingDue(r), pp = parsePromptPayId(r.terms.promptpay)
  const contact = shopContact(r.shop), line = lineHref(contact.line_url, contact.line_id)
  const any = r.terms.banks.length > 0 || pp !== null
  const account = (key: string, title: string, no: string, name: string, copy: ReactNode) => (
    <li key={key} className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="break-words text-sm text-gray-600">{title}</p>
        <p className="break-words text-xl font-semibold tabular-nums text-gray-900">{no}</p>
        {name && <p className="break-words text-base text-gray-800">{name}</p>}
      </div>
      {copy}
    </li>
  )
  return (
    <div className="space-y-2 border-t border-gray-200 pt-4">
      <h3 className="text-base font-semibold text-gray-900">{first > 0 ? <>มัดจำที่ต้องโอนตอนนี้ <span className="whitespace-nowrap text-xl">{baht(first)}</span></> : 'โอนเงินให้ร้านได้ที่'}</h3>
      {any ? (
        <ul className="divide-y divide-gray-100">
          {isValidPromptPayId(r.terms.promptpay) && pp && account('pp', 'พร้อมเพย์', formatPromptPayId(r.terms.promptpay), '', <CopyButton text={pp.display} ariaLabel="คัดลอกเลขพร้อมเพย์" className="shrink-0" />)}
          {r.terms.banks.map((b, i) => account(`b${i}`, b.bank, b.no, b.name, <CopyButton text={b.no.replace(/[^0-9]/g, '') || b.no} ariaLabel={`คัดลอกเลขบัญชี ${b.bank} ${b.no}`} className="shrink-0" />))}
        </ul>
      ) : <p className="text-base text-gray-700">สอบถามเลขบัญชีจากร้านก่อนโอน</p>}
      <p className="text-base text-gray-700">โอนแล้วส่งสลิปให้ร้านทาง LINE</p>
      {line && <a href={line} rel="noreferrer" referrerPolicy="no-referrer" className="btn-secondary w-full"><MessageCircle {...ICON_SM} />เปิด LINE ของร้าน</a>}
    </div>
  )
}
