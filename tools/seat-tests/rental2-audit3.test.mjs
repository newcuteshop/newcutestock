// 12/12/2569 NEWCUTE ร้านเช่าชุด รอบแก้บัค 3 กลุ่ม rental2 (บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
// - R2-C31 สัญญาเช่า: พนักงานกำหนดเงินประกันเอง (security_override) → แถวรวมของตารางพิมพ์ยอดเดียวกับสรุป (security_required)
//          + หมายเหตุ "เงินประกันกำหนดเอง… (ตามรายการชุด …)" ; ไม่กำหนดเอง = เหมือนเดิมทุกอย่าง
// - R2-L15 ใบสรุปการเงินประจำวัน (80 มม.): เวลา/ลำดับรายการ = เวลาเงินเข้าจริง (สลิป = เวลาอนุมัติ) + "แจ้งเมื่อ …" กำกับ
// แก้ฝั่งแอปอย่างเดียว (ไม่มี SQL) — ข้อสมมติฝั่งฐานข้อมูลทดสอบใน tools/db-tests/tests/83-rental2-audit3.mjs · ข้อมูลสมมติทั้งหมด
import path from 'node:path'
import { createRequire } from 'node:module'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

export default async function (t) {
  installTsxHooks()
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const h = React.createElement

  const lib = await t.load('lib/rental.ts')
  const fmt = await t.load('lib/format.ts')
  const rows = await t.load('components/rental/money/moneyRows.ts')
  const contractMod = await t.load('components/rental/docs/ContractDoc.tsx')
  const dayPrintMod = await t.load('components/rental/money/PaymentsDayPrint.tsx')
  const ContractDoc = contractMod.default?.default ?? contractMod.default
  const PaymentsDayPrint = dayPrintMod.default?.default ?? dayPrintMod.default

  // ข้อความล้วนคั่นช่องด้วย | (อ่านเป็นช่องตาราง)
  const cells = html => html.replace(/<[^>]+>/g, '|').replace(/&amp;/g, '&').replace(/\|+/g, '|')

  // ------------------------------------------------------------ R2-C31
  // การจองสมมติ 2 ชุด ประกัน 1,500 + 1,000 ; override = null (ตามชุด) / 0 / 500
  const booking = override => {
    const b = lib.parseRentalBooking({
      id: 'b-1', booking_no: 'R-ทดสอบ-1', status: 'confirmed', public_token: null,
      customer: { id: 'c-1', name: 'ลูกค้าสมมติ ใจดี', phone: '0800000000' },
      pickup_date: '2026-12-20', return_date: '2026-12-22', days: 3,
      delivery_method: 'pickup', created_at: '2026-12-11T03:00:00Z', updated_at: '2026-12-11T03:00:00Z',
      money: {
        rent_total: 3000, discount: 0, delivery_fee: 0, charges_total: 0, grand_total: 3000, paid: 1500, due: 1500,
        security_required: override ?? 2500, security_override: override, security_held: 0, deposit_required: 1500, deposit_met: true,
      },
      lines: [
        { id: 'l-1', item_id: 'i-1', item_code: 'D001', item_name: 'ชุดสมมติ 1', unit_id: 'u-1', unit_code: 'D001-1', rent_price: 2000, deposit: 1500, base_price: 2000, base_days: 3 },
        { id: 'l-2', item_id: 'i-2', item_code: 'D002', item_name: 'ชุดสมมติ 2', unit_id: 'u-2', unit_code: 'D002-1', rent_price: 1000, deposit: 1000, base_price: 1000, base_days: 3 },
      ],
      payments: [], charges: [], logs: [],
    })
    t.ok(b, 'อ่านการจองสมมติไม่ได้')
    return b
  }
  const settings = lib.parseRentalSettings({ shop_name: 'ร้านเช่าชุดสมมติ' })
  const contract = override => cells(renderToStaticMarkup(h(ContractDoc, { booking: booking(override), settings, qrDataUrl: null })))
  const totalRows = text => Array.from(text.matchAll(/\|รวม 2 รายการ\|([^|]*)\|([^|]*)\|/g)).map(m => [m[1], m[2]])
  const summaryRows = text => Array.from(text.matchAll(/\|(เงินประกันชุดที่ต้องวาง[^|]*)\|([^|]*)\|/g)).map(m => [m[1], m[2]])

  t.test('R2-C31 ไม่ได้กำหนดเงินประกันเอง: แถวรวม = ผลรวมประกันรายชุด = สรุป (เหมือนเดิม ไม่มีหมายเหตุ)', () => {
    const v = contract(null)
    t.eq(totalRows(v), [['3,000.00', '2,500.00'], ['3,000.00', '2,500.00']], 'แถวรวม 2 ฉบับ (ร้าน + ลูกค้า)')
    t.eq(summaryRows(v), [['เงินประกันชุดที่ต้องวาง', '2,500.00'], ['เงินประกันชุดที่ต้องวาง', '2,500.00']])
    t.ok(!v.includes('กำหนดเอง'), 'ไม่มีคำว่ากำหนดเอง')
    t.ok(v.includes('|1,500.00|') && v.includes('|1,000.00|'), 'ประกันรายชุดยังพิมพ์ครบ')
  })

  t.test('R2-C31 กำหนดเงินประกันเอง 0 บาท: แถวรวมพิมพ์ 0.00 ตรงกับสรุป + หมายเหตุยอดตามชุด (เดิม 2,500.00 ขัดกับ 0.00)', () => {
    const v = contract(0)
    t.eq(totalRows(v), [['3,000.00', '0.00 *'], ['3,000.00', '0.00 *']], 'แถวรวม = ยอดที่ต้องวางจริง')
    t.eq(summaryRows(v), [['เงินประกันชุดที่ต้องวาง (กำหนดเอง)', '0.00'], ['เงินประกันชุดที่ต้องวาง (กำหนดเอง)', '0.00']])
    const note = '* เงินประกันกำหนดเองสำหรับการจองนี้ 0.00 บาท (ตามรายการชุด 2,500.00 บาท)'
    t.eq(v.split(note).length - 1, 2, 'หมายเหตุครบทั้ง 2 ฉบับ')
    // 2,500.00 เหลือเฉพาะในหมายเหตุ (ไม่มีช่องตัวเลขเงินประกันรวม 2,500.00 แล้ว)
    t.eq(v.split('|2,500.00|').length - 1, 0, 'ไม่มีช่องยอด 2,500.00 ในตาราง')
    t.ok(v.includes('|1,500.00|') && v.includes('|1,000.00|'), 'ประกันรายชุดยังพิมพ์ (อ้างอิง)')
  })

  t.test('R2-C31 กำหนดเงินประกันเอง 500 บาท: แถวรวม/สรุป/หมายเหตุ = 500.00 ยอดเดียว', () => {
    const v = contract(500)
    t.eq(totalRows(v), [['3,000.00', '500.00 *'], ['3,000.00', '500.00 *']])
    t.eq(summaryRows(v).map(r => r[1]), ['500.00', '500.00'])
    t.ok(v.includes('* เงินประกันกำหนดเองสำหรับการจองนี้ 500.00 บาท (ตามรายการชุด 2,500.00 บาท)'), 'หมายเหตุ')
  })

  t.test('R2-C31 ข้อมูลจากฐานข้อมูลส่ง security_override เป็นสตริง/ไม่มีคีย์: อ่านได้ถูก (ไม่มีคีย์ = ไม่ได้กำหนดเอง)', () => {
    const fromStr = lib.parseRentalBooking({ ...rawMin(), money: { security_required: '0.00', security_override: '0.00' } })
    t.eq([fromStr.money.security_override, fromStr.money.security_required], [0, 0])
    const missing = lib.parseRentalBooking({ ...rawMin(), money: { security_required: 1200 } })
    t.eq(missing.money.security_override, null)
  })

  // ------------------------------------------------------------ R2-L15
  // วันที่ 11 ธ.ค. 2569: สลิปแจ้ง 23:10 ของวันที่ 10 (16:10Z) อนุมัติ 09:05 (02:05Z) · เงินสด 08:00 (01:00Z)
  const payRaw = (over) => ({
    id: 'p-0', receipt_no: null, kind: 'payment', method: 'cash', amount: 500, status: 'confirmed', slip_path: null,
    note: null, reject_reason: null, voided_at: null, void_reason: null, created_by_name: 'พนักงานสมมติ',
    created_at: '2026-12-11T01:00:00Z', reviewed_at: null, confirmed_at: '2026-12-11T01:00:00Z', booking_id: 'b-1',
    booking: { id: 'b-1', booking_no: 'R-ทดสอบ-1', status: 'confirmed', customer: { name: 'ลูกค้าสมมติ ใจดี', phone: null } },
    ...over,
  })
  const slip = payRaw({
    id: 'p-1', receipt_no: 'RC-0001', method: 'transfer', amount: 1500, slip_path: 'b-1/slip-a.jpg',
    created_at: '2026-12-10T16:10:00Z', reviewed_at: '2026-12-11T02:05:00Z', confirmed_at: '2026-12-11T02:05:00Z',
  })
  const cash = payRaw({ id: 'p-2', receipt_no: 'RC-0002' })

  t.test('R2-L15 slipApprovedLater: เฉพาะสลิปที่ยืนยันแล้ว และอนุมัติห่างจากเวลาแจ้งเกิน 1 นาที', () => {
    const [s, c] = rows.parsePaymentRows([slip, cash])
    t.eq(rows.slipApprovedLater(s), true, 'สลิปแจ้งเมื่อคืน อนุมัติเช้านี้')
    t.eq(rows.slipApprovedLater(c), false, 'เงินสด (ไม่มีสลิป)')
    t.eq(rows.slipApprovedLater({ ...s, status: 'pending_review', confirmed_at: null }), false, 'ยังรอตรวจ')
    t.eq(rows.slipApprovedLater({ ...s, confirmed_at: '2026-12-10T16:10:30Z' }), false, 'อนุมัติภายใน 1 นาที (พนักงานบันทึกเอง)')
    t.eq(rows.slipApprovedLater({ ...s, confirmed_at: 'ไม่ใช่วันที่' }), false, 'เวลาอ่านไม่ได้')
  })

  t.test('R2-L15 ใบสรุปประจำวัน: เวลา = เวลาอนุมัติ เรียงตามเวลาเงินเข้าจริง + "แจ้งเมื่อ" กำกับ (เดิมพิมพ์ 23:10 ขึ้นก่อนเงินสด 08:00)', () => {
    const list = rows.parsePaymentRows([slip, cash])
    const html = renderToStaticMarkup(h(PaymentsDayPrint, {
      shopName: 'ร้านเช่าชุดสมมติ', day: '2026-12-11', rows: list, totals: rows.dayMoneyTotals(list),
      pendingSlips: 0, printedAt: '2026-12-11T12:00:00Z',
    }))
    const v = cells(html)
    const tCash = fmt.formatThaiTime('2026-12-11T01:00:00Z')
    const tApproved = fmt.formatThaiTime('2026-12-11T02:05:00Z')
    const tUpload = fmt.formatThaiTime('2026-12-10T16:10:00Z')
    t.eq([tCash, tApproved, tUpload], ['08:00', '09:05', '23:10'], 'เวลาไทยของข้อมูลสมมติ')
    const iCash = v.indexOf(`|${tCash} RC-0002|`)
    const iSlip = v.indexOf(`|${tApproved} RC-0001|`)
    t.ok(iCash >= 0 && iSlip >= 0, 'พิมพ์เวลาเงินเข้าจริงของทั้ง 2 รายการ')
    t.ok(iCash < iSlip, 'เงินสด 08:00 มาก่อนสลิปที่อนุมัติ 09:05')
    t.ok(!v.includes(`|${tUpload} RC-0001|`), 'ไม่พิมพ์เวลาแจ้งเป็นเวลาของรายการ')
    t.ok(v.includes(`|แจ้งเมื่อ ${fmt.formatThaiDateTime('2026-12-10T16:10:00Z')}|`), 'มีวันเวลาแจ้งเดิมกำกับ (มีวันที่)')
    t.eq(v.split('แจ้งเมื่อ').length - 1, 1, 'เงินสดไม่มี "แจ้งเมื่อ"')
    // ยอดรวมไม่เปลี่ยน (เรียง/แสดงเวลาเท่านั้น)
    t.ok(v.includes(`|เงินเข้าสุทธิ|${fmt.baht(2000)}|`), 'เงินเข้าสุทธิ 2,000')
  })

  t.test('R2-L15 ใบสรุปประจำวัน: เวลาเท่ากันเรียงตาม id คงที่ ; รายการรอตรวจ/ไม่อนุมัติใช้เวลาแจ้ง (ไม่ขึ้นในรายการนับเงิน)', () => {
    const a = payRaw({ id: 'p-b', receipt_no: 'RC-0011', created_at: '2026-12-11T03:00:00Z', confirmed_at: '2026-12-11T03:00:00Z' })
    const b = payRaw({ id: 'p-a', receipt_no: 'RC-0010', created_at: '2026-12-11T03:00:00Z', confirmed_at: '2026-12-11T03:00:00Z' })
    const pend = payRaw({ id: 'p-c', receipt_no: null, status: 'pending_review', confirmed_at: null, slip_path: 'b-1/slip-b.jpg', created_at: '2026-12-11T02:00:00Z' })
    const list = rows.parsePaymentRows([a, b, pend])
    const v = cells(renderToStaticMarkup(h(PaymentsDayPrint, {
      shopName: 'ร้านเช่าชุดสมมติ', day: '2026-12-11', rows: list, totals: rows.dayMoneyTotals(list),
      pendingSlips: 1, printedAt: '2026-12-11T12:00:00Z',
    })))
    t.ok(v.indexOf('RC-0010|') < v.indexOf('RC-0011|'), 'id น้อยก่อน')
    t.ok(!v.includes('แจ้งเมื่อ'), 'ไม่มีสลิปอนุมัติทีหลัง')
  })

  t.test('R2-L15 หน้าการเงินใช้ slipApprovedLater ตัวเดียวกับใบพิมพ์ (ไม่มีสำเนาในหน้า)', () => {
    const page = t.readText('app/(rental)/rental/payments/PaymentsClient.tsx')
    t.ok(!/function slipApprovedLater/.test(page), 'ไม่มีฟังก์ชันซ้ำในหน้า')
    t.ok(/slipApprovedLater, type PaymentRow,\s*\} from '@\/components\/rental\/money\/moneyRows'/.test(page), 'import จาก moneyRows')
    const print = t.readText('components/rental/money/PaymentsDayPrint.tsx')
    t.ok(/formatThaiTime\(paymentMoneyTime\(p\)\)/.test(print), 'ใบพิมพ์ใช้เวลาเงินเข้าจริง')
    t.ok(!/formatThaiTime\(p\.created_at\)/.test(print), 'ไม่ใช้เวลาแจ้งเป็นเวลาของรายการแล้ว')
  })
}

// การจองขั้นต่ำสำหรับทดสอบตัวอ่าน (ข้อมูลสมมติ)
function rawMin() {
  return {
    id: 'b-2', booking_no: 'R-ทดสอบ-2', status: 'confirmed', public_token: null,
    customer: { id: 'c-2', name: 'ลูกค้าสมมติ มีสุข', phone: '0800000001' },
    pickup_date: '2026-12-20', return_date: '2026-12-22', days: 3, delivery_method: 'pickup',
    created_at: '2026-12-11T03:00:00Z', updated_at: '2026-12-11T03:00:00Z',
    lines: [], payments: [], charges: [], logs: [],
  }
}
