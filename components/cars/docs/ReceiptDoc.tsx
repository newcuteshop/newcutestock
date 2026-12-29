'use client'
// ใบรับเงิน / ใบรับเงินประกัน / หลักฐานการคืนเงิน ของรายการเงิน 1 รายการ (ไม่ใช่ใบกำกับภาษี)
import { forwardRef } from 'react'
import { docMoney, NoteBlock, SectionTitle, type DocMode } from '@/components/wedding/docs/docKit'
import { SignatureView } from '@/components/cars/kit/Signature'
import { CAR_PAY_METHOD_LABEL, carName, carWhen, shopSign, vatOn, vatParts, type Car, type CarPayKind, type CarPayment, type CarSettings, type Rental } from '@/lib/cars'
import { formatThaiDate, formatThaiDateTime } from '@/lib/format'
import { bahtText, CarDocFrame, CarDocHead } from './carDocKit'

const TEXT: Readonly<Record<CarPayKind, { title: string; item: string; amount: string; out?: boolean }>> = {
  rent: { title: 'ใบรับเงิน', item: 'ค่าเช่ารถและค่าใช้จ่ายตามใบเช่า', amount: 'รับเงินจำนวน' },
  deposit_in: { title: 'ใบรับเงินประกัน', item: 'เงินประกันการเช่ารถ', amount: 'รับเงินประกันจำนวน' },
  deposit_use: { title: 'ใบรับเงิน', item: 'ค่าเช่ารถและค่าใช้จ่าย หักจากเงินประกันที่วางไว้', amount: 'หักจากเงินประกันจำนวน' },
  refund: { title: 'หลักฐานการคืนเงิน', item: 'คืนค่าเช่ารถ', amount: 'คืนเงินจำนวน', out: true },
  deposit_out: { title: 'หลักฐานการคืนเงินประกัน', item: 'คืนเงินประกันการเช่ารถ', amount: 'คืนเงินประกันจำนวน', out: true },
}
const isDeposit = (k: CarPayKind) => k === 'deposit_in' || k === 'deposit_out'

/** เลขที่ใบรับ = ลำดับของรายการเงินในใบเช่า (นับรายการที่ยกเลิกด้วย เลขเดิมจึงไม่เลื่อน) */
export function receiptNo(r: Rental, p: CarPayment): string {
  const all = [...r.payments].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
  return `${r.code}-R${all.findIndex(x => x.id === p.id) + 1}`
}

export default forwardRef<HTMLDivElement, { mode: DocMode; rental: Rental; car: Car; settings: CarSettings; payment: CarPayment; logoSrc: string | null; now: string }>(
  function ReceiptDoc({ mode, rental: r, car, settings: s, payment: p, logoSrc, now }, ref) {
    const t = TEXT[p.kind], c = r.customer, no = receiptNo(r, p)
    const vat = vatOn(s, p.paid_on) && !isDeposit(p.kind) ? vatParts(p.amount) : null
    // ลายเซ็นที่บันทึกไว้ = ผู้ลงชื่อแทนร้าน คนบันทึกรายการยังแสดงอยู่ ; ใบที่ยกเลิกแล้วไม่ลงชื่อ
    const shop = p.void_at ? null : shopSign(s), line = `wdoc-sign-line${shop ? ' cardoc-ink' : ''}`
    return (
      <CarDocFrame ref={ref} mode={mode} label={`${t.title} ${no}`}>
        <CarDocHead s={s} logoSrc={logoSrc} title={t.title} lessor meta={<><p>เลขที่ <b>{no}</b></p><p>วันที่ <b>{formatThaiDate(p.paid_on)}</b></p><p>ใบเช่า <b>{r.code}</b></p></>} />
        {p.void_at && <div className="wdoc-banner wdoc-banner-bad">ยกเลิกแล้ว เมื่อ {formatThaiDateTime(p.void_at)}{p.void_reason && ` (${p.void_reason})`}</div>}
        {p.kind === 'deposit_in' && <div className="wdoc-banner wdoc-banner-warn">เงินประกัน ไม่ใช่ค่าเช่าและไม่ใช่รายได้ของร้าน คืนให้เมื่อคืนรถตามสัญญา</div>}

        <section className="wdoc-sec wdoc-keep">
          <SectionTitle>{t.out ? 'คืนเงินให้' : 'ได้รับเงินจาก'}</SectionTitle>
          <div className="wdoc-kv"><span>ชื่อ</span><span>{c.name}</span></div>
          {c.id_no && c.kind === 'company' && <div className="wdoc-kv"><span>เลขผู้เสียภาษี</span><span>{c.id_no}</span></div>}
          {c.address && <div className="wdoc-kv"><span>ที่อยู่</span><span>{c.address}</span></div>}
          {c.phone && <div className="wdoc-kv"><span>โทร</span><span>{c.phone}</span></div>}
        </section>

        <section className="wdoc-sec wdoc-keep">
          <SectionTitle>รายการ</SectionTitle>
          <div className="wdoc-rows">
            <div className="wdoc-row">
              <span>{t.item}<span className="wdoc-row-sub">{carName(car)} ทะเบียน {`${car.plate} ${car.province}`.trim()}</span><span className="wdoc-row-sub">เช่า {r.days} วัน {carWhen(r.start_at)} ถึง {carWhen(r.end_at)}</span></span>
              <span>{docMoney(p.amount)}</span>
            </div>
            {vat && <><div className="wdoc-row"><span>มูลค่าก่อนภาษี</span><span>{docMoney(vat.base)}</span></div><div className="wdoc-row"><span>ภาษีมูลค่าเพิ่ม 7%</span><span>{docMoney(vat.vat)}</span></div></>}
          </div>
        </section>

        <section className="wdoc-sec wdoc-pay wdoc-keep">
          <div className="wdoc-pay-main">
            <p className="wdoc-pay-label">{t.amount}</p>
            <p className="wdoc-pay-amount">{docMoney(p.amount)}</p>
            <p className="cardoc-words">({bahtText(p.amount)})</p>
            <p className="wdoc-pay-sub">วิธี <b>{p.kind === 'deposit_use' ? 'หักจากเงินประกัน' : CAR_PAY_METHOD_LABEL[p.method]}</b></p>
          </div>
        </section>
        {p.note && <section className="wdoc-sec wdoc-keep"><NoteBlock text={p.note} title="หมายเหตุ" /></section>}

        <section className="wdoc-sec wdoc-keep">
          <SectionTitle>ยอดของใบเช่านี้ ณ {formatThaiDateTime(now)} น.</SectionTitle>
          <div className="wdoc-rows">
            <div className="wdoc-row"><span>ค่าเช่าและค่าใช้จ่ายทั้งหมด</span><span>{docMoney(r.total)}</span></div>
            <div className="wdoc-row"><span>ชำระแล้ว</span><span>{docMoney(r.paid)}</span></div>
            <div className="wdoc-row wdoc-strong"><span>{r.due < 0 ? 'ต้องคืนลูกค้า' : 'คงเหลือต้องชำระ'}</span><span>{docMoney(Math.abs(r.due))}</span></div>
            {(r.deposit > 0 || r.held > 0) && <div className="wdoc-row"><span>เงินประกันที่ร้านถืออยู่</span><span>{docMoney(r.held)}</span></div>}
          </div>
        </section>

        <div className="wdoc-sign">
          <div><div className={line} /><p>({c.name})</p><p>{t.out ? 'ผู้รับเงินคืน' : 'ผู้ชำระเงิน'}</p></div>
          <div><div className={line}>{shop && <SignatureView path={shop.ink} />}</div><p>({shop?.name || p.by_name || '..............................'})</p><p>{t.out ? 'ผู้คืนเงิน' : 'ผู้รับเงิน'}</p>{shop && p.by_name && p.by_name !== shop.name && <p>ผู้บันทึก {p.by_name}</p>}</div>
        </div>
        <div className="wdoc-foot"><p className="wdoc-foot-text">เอกสารนี้ไม่ใช่ใบกำกับภาษี เก็บไว้เป็นหลักฐาน</p></div>
      </CarDocFrame>
    )
  },
)
