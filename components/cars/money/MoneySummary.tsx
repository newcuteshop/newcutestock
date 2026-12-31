'use client'
// แท็บ "สรุปยอด" ของหน้าการเงิน: แยกตามวิธี · รายได้มาจากอะไร · เงินประกัน · นับเงินสด / ยอดรายวัน
import type { ReactNode } from 'react'
import clsx from 'clsx'
import { Banknote, CalendarDays, Coins, ShieldCheck, Wallet } from 'lucide-react'
import CountUp from '@/components/motion/CountUp'
import GrowBar from '@/components/motion/GrowBar'
import InView from '@/components/motion/InView'
import { Field } from '@/components/cars/kit/ui'
import { ICON } from '@/components/theme/icons'
import { CAR_PAY_METHOD_LABEL } from '@/lib/cars'
import { baht, formatThaiDate } from '@/lib/format'
import { parseMoneyInput, round2 } from '@/lib/money'
import { moneyDays, type MoneyData, type moneySum } from './moneySum'

export type Sums = ReturnType<typeof moneySum>

function Line({ label, sub, value, strong, tone }: { label: string; sub?: string; value: number; strong?: boolean; tone?: 'neg' }) {
  return (
    <div className={clsx('flex items-start justify-between gap-3 py-2 text-sm', strong && 'border-t border-gray-200 pt-3')}>
      <dt className={clsx('min-w-0', strong ? 'font-semibold text-gray-900' : 'text-gray-700')}>{label}{sub && <span className="block text-xs font-normal text-gray-500">{sub}</span>}</dt>
      <dd className={clsx('money shrink-0 whitespace-nowrap', strong ? 'text-lg font-semibold' : '', (tone === 'neg' && value !== 0) || value < 0 ? 'text-red-700' : 'text-gray-900')}>
        {tone === 'neg' && value !== 0 ? '-' : ''}<CountUp text={baht(value)} />
      </dd>
    </div>
  )
}
function Box({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="card min-w-0 p-4 sm:p-5" aria-label={title}><h2 className="section-title mb-2">{icon}{title}</h2>{children}</section>
}

export default function MoneySummary({ data, sums, day, manager, heldNow, onDay, count = NO_COUNT, onCount = () => {} }: {
  data: MoneyData
  sums: Sums
  day: string | null       // ดูวันเดียว = วันนั้น ; หลายวัน = null
  manager: boolean
  heldNow: number | null   // เงินประกันที่ถืออยู่ทั้งร้านตอนนี้ (ผู้จัดการ)
  onDay(day: string): void
  count?: Count            // ตัวเลขที่นับไว้ของวันนั้น (หน้าการเงินถือไว้ให้)
  onCount?(v: Count): void
}) {
  const top = Math.max(...sums.methods.map(m => m.in))
  const cash = sums.methods.find(m => m.method === 'cash')?.net ?? 0
  return (
    <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
      <Box title="เงินเข้า-ออกจริง" icon={<Wallet {...ICON} />}>
        <InView as="ul" className="divide-y divide-gray-150">
          {sums.methods.filter(m => m.method !== 'other' || m.count > 0).map((m, i) => (
            <li key={m.method} className="space-y-1.5 py-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">{CAR_PAY_METHOD_LABEL[m.method]} <span className="text-xs font-normal text-gray-500">({m.count.toLocaleString('en-US')} รายการ)</span></p>
                  <p className="text-xs tabular-nums text-gray-600"><span className="whitespace-nowrap">รับ {baht(m.in)}</span> · <span className="whitespace-nowrap">คืนลูกค้า {baht(m.out)}</span></p>
                </div>
                <p className={clsx('money shrink-0 whitespace-nowrap font-semibold', m.net < 0 ? 'text-red-700' : 'text-gray-900')}><CountUp text={baht(m.net)} /></p>
              </div>
              <GrowBar index={i} pct={top > 0 ? (m.in / top) * 100 : 0} />
            </li>
          ))}
        </InView>
        <p className="field-hint">รวมเงินประกันที่รับและคืนด้วย ยังไม่หักค่าใช้จ่ายของร้าน</p>
      </Box>

      <Box title="รายได้คิดจาก" icon={<Coins {...ICON} />}>
        <dl>
          <Line label="ค่าเช่า/มัดจำที่รับเงินจริง" value={sums.rentIn} />
          <Line label="ลูกค้าหัก ณ ที่จ่าย" sub="ไม่มีเงินเข้าร้าน แต่นับว่าจ่ายแล้ว เก็บใบ 50 ทวิ ให้นักบัญชี" value={sums.wht} />
          <Line label="หักจากเงินประกัน" sub="เงินก้อนนี้รับไว้แล้วตั้งแต่ตอนวางประกัน" value={sums.used} />
          <Line label="คืนค่าเช่าให้ลูกค้า" value={sums.refund} tone="neg" />
          <Line label="รายได้" value={sums.income} strong />
          {manager && <Line label="ค่าใช้จ่าย" value={sums.expense} tone="neg" />}
          {manager && <Line label="กำไร" value={round2(sums.income - sums.expense)} strong />}
        </dl>
      </Box>

      <Box title="เงินประกันลูกค้า" icon={<ShieldCheck {...ICON} />}>
        <p className="text-sm text-gray-700">เงินประกันไม่ใช่รายได้ เป็นเงินของลูกค้าที่ต้องคืนเมื่อรับรถเรียบร้อย</p>
        <dl className="mt-1">
          <Line label="รับมา" value={sums.depIn} />
          <Line label="คืนลูกค้า" value={sums.depOut} tone="neg" />
          <Line label="หักเป็นค่าเช่า/ค่าปรับ" value={sums.used} tone="neg" />
          {heldNow !== null && <Line label="ถืออยู่ตอนนี้ทั้งร้าน" sub="ทุกใบเช่า ไม่เฉพาะช่วงที่เลือก" value={heldNow} strong />}
        </dl>
      </Box>

      {day ? <CashCount v={count} setV={onCount} cash={cash} note={sums.expense > 0 ? `ค่าใช้จ่ายที่${manager ? '' : 'คุณ'}ลงไว้ ${baht(sums.expense)} ใส่เฉพาะที่จ่ายจากลิ้นชัก` : undefined} /> : <Days data={data} onDay={onDay} />}
    </div>
  )
}

/** ตัวเลขที่พิมพ์ในกล่องนับเงินสด */
export interface Count { start: string; paid: string; counted: string }
export const NO_COUNT: Count = { start: '', paid: '', counted: '' }
/** นับเงินสดปิดวัน: เงินทอน + เงินสดสุทธิของวัน - ที่หยิบไปจ่าย */
function CashCount({ cash, note, v, setV }: { cash: number; note?: string; v: Count; setV(v: Count): void }) {
  const read = (s: string) => { const n = s.trim() === '' ? 0 : parseMoneyInput(s); return n === null || n < 0 ? null : n }
  const start = read(v.start), paid = read(v.paid), counted = read(v.counted)
  const want = start === null || paid === null ? null : round2(start + cash - paid)
  const diff = want === null || counted === null || v.counted.trim() === '' ? null : round2(counted - want)
  const box = (k: keyof Count, label: string, bad: boolean, hint?: string) => (
    <Field label={label} hint={hint} error={bad ? 'ใส่เป็นตัวเลข' : undefined}>
      {p => <input {...p} className="input text-right" inputMode="decimal" autoComplete="off" maxLength={16} placeholder="0" value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} />}
    </Field>
  )
  return (
    <Box title="นับเงินสดปิดวัน" icon={<Banknote {...ICON} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        {box('start', 'เงินทอนตอนเปิดร้าน', start === null)}
        {box('paid', 'หยิบเงินสดไปจ่ายของ', paid === null, note)}
      </div>
      <dl className="panel mt-3 px-3 py-1">
        <Line label="เงินสดรับ ลบ เงินสดที่คืนลูกค้า" value={cash} />
        <div className="flex items-center justify-between gap-3 border-t border-gray-200 py-2.5">
          <dt className="text-sm font-semibold text-gray-900">ควรมีในลิ้นชัก</dt>
          <dd className="money whitespace-nowrap text-lg font-semibold text-gray-900">{want === null ? '–' : baht(want)}</dd>
        </div>
      </dl>
      <div className="mt-3">{box('counted', 'นับได้จริง', counted === null)}</div>
      <div aria-live="polite" className="mt-2">
        {diff !== null && (
          <p className={diff === 0 ? 'alert-ok' : 'alert-warn'}>{diff === 0 ? 'เงินสดตรงพอดี' : diff > 0 ? `เงินเกิน ${baht(diff)} เช็กว่ามีรายการรับเงินที่ยังไม่ได้ลง` : `เงินขาด ${baht(-diff)} เช็กรายการคืนเงินและค่าใช้จ่ายที่ยังไม่ได้ลง`}</p>
        )}
      </div>
      <p className="field-hint">ใช้ช่วยคิดเลขเท่านั้น ระบบไม่ได้เก็บตัวเลขที่พิมพ์ในกล่องนี้</p>
    </Box>
  )
}

const MAX_DAYS = 31
function Days({ data, onDay }: { data: MoneyData; onDay(day: string): void }) {
  const days = moneyDays(data)
  return (
    <Box title="ยอดรายวัน" icon={<CalendarDays {...ICON} />}>
      {days.length === 0 ? <p className="py-3 text-sm text-gray-600">ยังไม่มีรายการในช่วงนี้</p> : (
        <ul className="max-h-[28rem] divide-y divide-gray-150 overflow-y-auto overscroll-contain">
          {days.slice(0, MAX_DAYS).map(d => (
            <li key={d.day}>
              <button type="button" onClick={() => onDay(d.day)} className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2 text-left">
                <span className="link min-h-0 shrink-0 text-sm tabular-nums">{formatThaiDate(d.day)}</span>
                <span className="min-w-0 text-right text-sm tabular-nums">
                  <span className="block font-semibold text-gray-900">รายได้ {baht(d.income)}</span>
                  <span className="block text-xs text-gray-600">เงินเข้า-ออกสุทธิ {baht(d.cash)} · จ่าย {baht(d.expense)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {days.length > MAX_DAYS && <p className="field-hint">แสดง {MAX_DAYS} วันล่าสุดที่มีรายการ เลือกช่วงให้สั้นลงเพื่อดูวันก่อนหน้า</p>}
    </Box>
  )
}
