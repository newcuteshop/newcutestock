// ===== สรุปการเงินประจำวันของร้านเช่าชุด สำหรับพิมพ์ (กระดาษใบเสร็จ 80 มม. ผ่าน components/pos/PrintPortal.tsx) =====
// ใช้คลาส .receipt* ใน globals.css (ตัวอักษรดำล้วน ไม่มีพื้นหลัง — เครื่องพิมพ์ความร้อนพิมพ์ได้แต่สีดำ)
// ไม่มี hook/สถานะ → ใช้ได้ทั้ง server และ client ; ชื่อร้านมาจาก rental_settings.shop_name เสมอ (ห้าม hardcode)
// ยอดเงิน: นับเฉพาะรายการที่ยืนยันแล้วและไม่ถูกยกเลิก (กติกาเดียวกับหน้าจอ — dayMoneyTotals)
// เวลาของรายการ = เวลาเงินเข้า/ออกจริง (paymentMoneyTime: สลิป = เวลาอนุมัติ) — กติกาเดียวกับหน้าจอที่เลือกรายการของวันด้วย confirmed_at
import type { ReactNode } from 'react'
import { baht, formatThaiDateTime, formatThaiDayLong, formatThaiTime } from '@/lib/format'
import {
  METHOD_LABELS, PAYMENT_KIND_LABELS, RENTAL_CASH_METHODS, RENTAL_PAYMENT_KINDS, paymentMoneyTime,
} from '@/lib/rental'
import {
  fmtCount, isCountedPayment, signedAmount, slipApprovedLater, type DayMoneyTotals, type PaymentRow,
} from './moneyRows'

// 12/12/2569 เวลาเงินเข้า/ออกจริงเป็นมิลลิวินาที (อ่านไม่ได้ = 0) — ใช้เรียงรายการบนใบพิมพ์
function moneyMs(p: PaymentRow): number {
  const t = Date.parse(paymentMoneyTime(p))
  return Number.isFinite(t) ? t : 0
}

function Row({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
  return (
    <div className={className ? `receipt-row ${className}` : 'receipt-row'}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}

// ช่องลงชื่อ (เส้นประยาวเต็มที่เหลือ)
function SignLine({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, marginTop: 20 }}>
      <span style={{ flex: 'none' }}>{label}</span>
      <span style={{ flex: '1 1 auto', borderBottom: '1px dotted #000000', height: '1em' }} />
    </div>
  )
}

function signedBaht(n: number): string {
  return n < 0 ? `-${baht(Math.abs(n))}` : baht(n)
}

export default function PaymentsDayPrint({
  shopName,
  day,
  rows,
  totals,
  pendingSlips,
  printedAt,
}: {
  shopName: string
  day: string
  /** รายการเงินทั้งหมดของวัน (รวมที่ยกเลิก/รอตรวจ — ใบพิมพ์แยกให้เอง) */
  rows: readonly PaymentRow[]
  totals: DayMoneyTotals
  /** จำนวนสลิปที่ยังรอตรวจทั้งหมด (ทุกวัน) */
  pendingSlips: number
  printedAt: string | Date
}) {
  // เรียงตามเวลาเงินเข้า/ออกจริง (เก่า → ใหม่) อ่านง่ายบนกระดาษ
  //   12/12/2569 เดิมเรียงตามเวลาแจ้ง (created_at) — สลิปแจ้งเมื่อคืนแต่อนุมัติเช้านี้ขึ้นก่อนเงินสดตอนเช้า
  const ordered = [...rows].sort((a, b) => moneyMs(a) - moneyMs(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const counted = ordered.filter(isCountedPayment)
  const voided = ordered.filter(p => !!p.voided_at)
  const methods = RENTAL_CASH_METHODS.filter(m => totals.by_method[m].count > 0 || m === 'cash')
  const kinds = RENTAL_PAYMENT_KINDS.filter(k => totals.by_kind[k].count > 0)

  return (
    <div className="receipt">
      <p className="receipt-shop">{shopName}</p>
      <hr className="receipt-sep" />
      <p className="receipt-title">สรุปการเงินประจำวัน</p>
      <p className="receipt-center receipt-bold">{formatThaiDayLong(day)}</p>
      <p className="receipt-center receipt-small">พิมพ์เมื่อ {formatThaiDateTime(printedAt)}</p>

      <hr className="receipt-sep" />
      <Row label="จำนวนรายการเงิน" value={`${fmtCount(totals.count)} รายการ`} />
      <Row label="เงินเข้า" value={baht(totals.cash_in)} />
      <Row label="เงินออก" value={totals.cash_out > 0 ? `-${baht(totals.cash_out)}` : baht(0)} />
      <Row label="เงินเข้าสุทธิ" value={signedBaht(totals.net)} className="receipt-total" />
      <Row label="รายได้ค่าเช่าสุทธิ" value={signedBaht(totals.rent_income)} className="receipt-bold" />
      <p className="receipt-small">รายได้ค่าเช่า = รับชำระ − คืนเงินค่าเช่า + หักเงินประกัน (ไม่รวมเงินประกันที่รับ/คืน)</p>

      <hr className="receipt-sep" />
      <p className="receipt-bold">แยกตามวิธีชำระ (เข้า − ออก)</p>
      {methods.map(m => (
        <Row
          key={m}
          label={`${METHOD_LABELS[m]} (${fmtCount(totals.by_method[m].count)})`}
          value={signedBaht(totals.by_method[m].net)}
        />
      ))}
      <Row label="เงินสดที่ควรเพิ่มในลิ้นชัก" value={signedBaht(totals.by_method.cash.net)} className="receipt-bold" />

      {kinds.length > 0 && (
        <>
          <hr className="receipt-sep" />
          <p className="receipt-bold">แยกตามประเภท</p>
          {kinds.map(k => (
            <Row
              key={k}
              label={`${PAYMENT_KIND_LABELS[k]} (${fmtCount(totals.by_kind[k].count)})`}
              value={baht(totals.by_kind[k].amount)}
            />
          ))}
        </>
      )}

      {counted.length > 0 && (
        <>
          <hr className="receipt-sep" />
          <p className="receipt-bold">รายการ</p>
          {counted.map(p => (
            <div key={p.id} className="receipt-item">
              <Row
                label={`${formatThaiTime(paymentMoneyTime(p))} ${p.receipt_no ?? ''}`}
                value={signedBaht(signedAmount(p))}
              />
              <p className="receipt-small">
                {PAYMENT_KIND_LABELS[p.kind]} · {METHOD_LABELS[p.method]}
                {p.booking ? ` · ${p.booking.booking_no}` : ''}
                {p.booking?.customer_name ? ` · ${p.booking.customer_name}` : ''}
              </p>
              {slipApprovedLater(p) && <p className="receipt-small">แจ้งเมื่อ {formatThaiDateTime(p.created_at)}</p>}
            </div>
          ))}
        </>
      )}

      {voided.length > 0 && (
        <>
          <hr className="receipt-sep" />
          <Row label={`รายการที่ยกเลิก (${fmtCount(totals.voided.count)})`} value={baht(totals.voided.amount)} />
          <p className="receipt-small">ไม่นับรวมในยอดด้านบน</p>
          {voided.map(p => (
            <p key={p.id} className="receipt-small">
              {p.receipt_no ?? '-'} {PAYMENT_KIND_LABELS[p.kind]} {baht(p.amount)}
              {p.void_reason ? ` — ${p.void_reason}` : ''}
            </p>
          ))}
        </>
      )}

      {(totals.pending.count > 0 || pendingSlips > 0) && (
        <>
          <hr className="receipt-sep" />
          {totals.pending.count > 0 && (
            <Row label={`สลิปที่ลูกค้าแจ้ง ยังรอตรวจ (${fmtCount(totals.pending.count)})`} value={baht(totals.pending.amount)} />
          )}
          {pendingSlips > 0 && <p className="receipt-small">สลิปรอตรวจทั้งหมด {fmtCount(pendingSlips)} ใบ — ยังไม่นับเป็นเงินเข้า</p>}
        </>
      )}

      <SignLine label="ผู้สรุปยอด" />
      <SignLine label="ผู้ตรวจสอบ" />
      <hr className="receipt-sep" />
      <p className="receipt-center receipt-small">{shopName}</p>
    </div>
  )
}
