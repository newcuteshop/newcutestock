'use client'
// ใบยืนยันการจองรถ (รูปส่ง LINE และ A4) สีของร้าน
import { forwardRef } from 'react'
import { BankList, docMoney, SectionTitle, type DocMode } from '@/components/wedding/docs/docKit'
import { sampleNote } from '@/lib/carModelPhotos'
import { CAR_FUEL_LABEL, carName, carWhen, energyRule, payAsk, toBkkParts, vatOn, type Car, type CarSettings, type Rental } from '@/lib/cars'
import { placeDoc } from '@/lib/carsPlace'
import { baht, formatThaiDateTime } from '@/lib/format'
import { formatPromptPayId, isValidPromptPayId } from '@/lib/promptpay'
import { CarDocFrame, CarDocHead } from './carDocKit'

export interface PayNow { label: string; amount: number }
/** ยอดที่เลือกให้ลูกค้าจ่ายตอนนี้ได้ ; มัดจำจองมีเฉพาะช่วงที่หน้าลูกค้าขอเงินจอง (payAsk) */
export function payChoices(r: Rental, s: CarSettings, now = Date.now()): PayNow[] {
  if (r.status === 'cancelled') return []
  const rent = Math.max(0, r.due)
  const dep = r.status === 'done' ? 0 : Math.max(0, r.deposit - r.held)
  const ask = payAsk(r, s.booking_money, now), book = ask?.kind === 'book' ? ask.amount : 0
  return [
    { label: 'มัดจำจอง', amount: book < rent ? book : 0 },
    { label: r.paid > 0 ? 'ค่าเช่าที่เหลือ' : 'ค่าเช่าทั้งหมด', amount: rent },
    { label: rent > 0 ? 'ค่าเช่าและเงินประกัน' : 'เงินประกัน', amount: dep > 0 ? rent + dep : 0 },
  ].filter(x => x.amount > 0)
}

/** ยอดที่เลือกไว้ให้ตอนเปิด: ตรงกับที่ลูกค้าเห็นในลิงก์ ; '' = ยังไม่ถึงเวลาจ่ายหรือไม่มียอด */
export function firstChoice(r: Rental, s: CarSettings, now = Date.now()): string {
  const ask = payAsk(r, s.booking_money, now), list = payChoices(r, s, now)
  return !ask?.now ? '' : (ask.kind === 'book' ? list[0] : list[list.length - 1])?.label ?? ''
}

const TITLE: Readonly<Record<Rental['status'], string>> = { hold: 'ใบแจ้งจองรถ', booked: 'ใบยืนยันการจองรถ', out: 'ใบสรุปการเช่ารถ', done: 'ใบสรุปการเช่ารถ', cancelled: 'ใบจองรถ' }

export default forwardRef<HTMLDivElement, { mode: DocMode; rental: Rental; car: Car; settings: CarSettings; pay: PayNow | null; logoSrc: string | null; carSrc: string | null; qrSrc: string | null }>(
  function ConfirmDoc({ mode, rental: r, car, settings: s, pay, logoSrc, carSrc, qrSrc }, ref) {
    const before = r.status === 'hold' || r.status === 'booked'
    const leftDeposit = Math.max(0, r.deposit - r.held)
    const banks = s.banks.filter(b => b.no.trim()).map(b => ({ bank: b.bank, account_no: b.no, account_name: b.name }))
    const pp = isValidPromptPayId(s.promptpay)
    const energy = energyRule(s, car.fuel, r.out_info)
    const rules = [
      s.clauses.length > 0 ? 'ยกเลิก: ตามข้อตกลงในสัญญาเช่า' : 'ยกเลิกก่อนรับรถ: หักเฉพาะค่าใช้จ่ายที่เกิดขึ้นจริง ไม่เกินมัดจำจอง ส่วนที่เหลือคืนให้',
      `คืนช้า: ${s.grace_hours > 0 ? `ไม่เกิน ${s.grace_hours} ชม. ไม่คิดเงิน เกินนั้น` : ''}ชั่วโมงละ ${baht(r.late_fee_hour)} ช้าเกิน ${s.late_day_after} ชม. คิดเป็นวันละ ${baht(r.day_price)}`,
      `ระยะทาง: ${r.km_per_day ? `วันละ ${r.km_per_day.toLocaleString('en-US')} กม. เกินคิด กม. ละ ${baht(r.over_km_fee)}` : 'ไม่จำกัด'}`,
      ...(energy ? [`${car.fuel === 'ev' ? 'แบตเตอรี่' : 'น้ำมัน'}: ${energy}`] : []),
    ]
    return (
      <CarDocFrame ref={ref} mode={mode} label={`${TITLE[r.status]} ${r.code}`}>
        <CarDocHead s={s} logoSrc={logoSrc} title={TITLE[r.status]} meta={<><p>เลขที่ <b>{r.code}</b></p><p>ผู้เช่า <b>{r.customer.name}</b></p>{r.customer.phone && <p>โทร <b>{r.customer.phone}</b></p>}</>} />
        {r.status === 'cancelled' && <div className="wdoc-banner wdoc-banner-bad">ยกเลิกการจองแล้ว</div>}
        {r.status === 'hold' && <div className="wdoc-banner wdoc-banner-warn">รอมัดจำ{r.hold_until && ` เก็บคิวรถให้ถึง ${carWhen(r.hold_until)} น.`}</div>}

        <div className="cardoc-car wdoc-keep">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {carSrc && <div className="cardoc-car-pic"><img className="cardoc-photo" src={carSrc} alt="" /></div>}
          <div style={{ minWidth: 0 }}>
            <p className="cardoc-car-name">{carName(car)}</p>
            <p className="wdoc-text">ทะเบียน <b>{`${car.plate} ${car.province}`.trim()}</b></p>
            <p className="wdoc-text">{[car.color && `สี${car.color}`, car.seats && `${car.seats} ที่นั่ง`, CAR_FUEL_LABEL[car.fuel]].filter(Boolean).join(' · ')}</p>
            {carSrc && sampleNote(car) && <p className="wdoc-row-sub">{sampleNote(car)}</p>}
          </div>
        </div>
        <div className="cardoc-trip wdoc-keep">
          <div className="cardoc-stop"><p className="wdoc-kicker">รับรถ</p><b>{carWhen(r.start_at)} น.</b><p className="wdoc-sline">{placeDoc(r.pickup_place) || 'ยังไม่กำหนดสถานที่'}</p></div>
          <div className="cardoc-stop"><p className="wdoc-kicker">คืนรถ</p><b>{carWhen(r.end_at)} น.</b><p className="wdoc-sline">{placeDoc(r.return_place) || 'ยังไม่กำหนดสถานที่'}</p></div>
        </div>

        <section className="wdoc-sec wdoc-keep">
          <SectionTitle aside={vatOn(s, toBkkParts(r.start_at).day) ? 'รวมภาษีมูลค่าเพิ่ม 7% แล้ว' : undefined}>ค่าเช่า</SectionTitle>
          <div className="wdoc-rows">
            <div className="wdoc-row"><span>ค่าเช่า {r.days} วัน วันละ {baht(r.day_price)}</span><span>{docMoney(r.days * r.day_price)}</span></div>
            {[...r.extras, ...r.charges].map((l, i) => <div key={i} className="wdoc-row"><span>{l.name}</span><span>{docMoney(l.amount)}</span></div>)}
            {r.discount > 0 && <div className="wdoc-row wdoc-minus"><span>ส่วนลด</span><span>{docMoney(-r.discount)}</span></div>}
            <div className="wdoc-row wdoc-total"><span>รวมค่าเช่า</span><span>{docMoney(r.total)}</span></div>
            {r.paid !== 0 && <div className="wdoc-row"><span>ชำระแล้ว</span><span>{docMoney(r.paid)}</span></div>}
            {r.status !== 'cancelled' && <div className="wdoc-row wdoc-strong"><span>{r.due < 0 ? 'ร้านต้องคืนให้' : 'ค่าเช่าที่เหลือ'}</span><span>{docMoney(Math.abs(r.due))}</span></div>}
            {r.deposit > 0 && before && <div className="wdoc-row"><span>เงินประกัน{r.held > 0 && leftDeposit === 0 && ' (รับแล้ว)'}<span className="wdoc-row-sub">ไม่ใช่ค่าเช่า ได้คืนเมื่อคืนรถตามสัญญา</span></span><span>{docMoney(r.deposit)}</span></div>}
          </div>
        </section>

        {pay && (
          <section className="wdoc-sec wdoc-pay wdoc-keep">
            <div className="wdoc-pay-main">
              <p className="wdoc-pay-label">ยอดที่ต้องชำระตอนนี้ ({pay.label})</p>
              <p className="wdoc-pay-amount">{docMoney(pay.amount)}</p>
              {pp && <p className="wdoc-pay-sub">พร้อมเพย์ <b>{formatPromptPayId(s.promptpay)}</b>{s.promptpay_name && ` ${s.promptpay_name}`}</p>}
              <p className="wdoc-pay-sub">โอนแล้วส่งสลิปให้ร้านทาง LINE ได้เลย</p>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qrSrc && <div className="wdoc-qr wdoc-qr-lg"><img src={qrSrc} alt="" /><span>สแกนจ่ายพร้อมเพย์</span></div>}
          </section>
        )}
        {pay && banks.length > 0 && <section className="wdoc-sec wdoc-keep"><SectionTitle>บัญชีรับโอน</SectionTitle><BankList accounts={banks} /></section>}

        <div className="cardoc-cols">
          {before && (
            <section className="wdoc-sec wdoc-keep">
              <SectionTitle>สิ่งที่ต้องนำมาวันรับรถ</SectionTitle>
              <ul className="wdoc-list">
                <li>บัตรประชาชนหรือหนังสือเดินทางตัวจริง</li>
                <li>ใบขับขี่รถยนต์ตัวจริงที่ยังไม่หมดอายุ ของผู้ขับทุกคน</li>
                {leftDeposit > 0 && !pay?.label.includes('เงินประกัน') && <li>เงินประกัน {baht(leftDeposit)}</li>}
              </ul>
            </section>
          )}
          {(before || r.status === 'out') && (
            <section className="wdoc-sec wdoc-keep">
              <SectionTitle>เงื่อนไขสำคัญ</SectionTitle>
              <ul className="wdoc-list">{rules.map(x => <li key={x}>{x}</li>)}</ul>
            </section>
          )}
        </div>
        <div className="wdoc-foot"><p className="wdoc-foot-text">{before ? 'เงื่อนไขทั้งหมดอยู่ในสัญญาเช่าที่เซ็นก่อนรับรถ' : 'ขอบคุณที่ใช้บริการ'} · ข้อมูล ณ {formatThaiDateTime(new Date())} น.</p></div>
      </CarDocFrame>
    )
  },
)
