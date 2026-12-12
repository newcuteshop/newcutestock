// 11/12/2569 NEWCUTE ร้านเช่าชุด (หลังร้าน): ผลตรวจบัคทั้งแอป กลุ่ม rental-a
//   บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
// - R1-C8  รับก่อนวันนัด: ประวัติบอกวันนัดเดิม ; คืนชุดเลือกวันตั้งแต่วันที่รับจริงได้ ; ป็อปอัปรับชุดค้นชิ้นว่างตั้งแต่วันนี้
//          วันนัดรับไม่เลื่อน → ต่อ/ย่นวันคืนคิดค่าเช่าจากวันนัดรับ (ไม่คิดวันที่รับก่อนนัดเพิ่ม)
// - R1-C9  ยกเลิก/หมดเวลา/ไม่มารับ ไม่ขึ้น "ค้างชำระ" / "คงเหลือต้องชำระ" (การ์ดเงิน · ป็อปอัปเงิน · ใบเสร็จ 2 แบบ · ข้อความ LINE)
// - R1-C10 รายการชุดว่างถูกตัด → มีข้อความบอก (ก่อนรัน fix-24: ได้ครบ 300 แบบ = ถือว่าอาจถูกตัด)
// - R1-C12 รายได้ค่าเช่ารายชุด: ป้ายบอกตามจริง (หลังหักส่วนลด / ก่อนหักส่วนลด)
// - R1-L5  รายการการจอง: มัดจำยังขาดเท่าไรจริง (ไม่ใช่ยอดค้างทั้งหมด)
// ฝั่งฐานข้อมูลทดสอบใน tools/db-tests/tests/84-rental-a-audit-fixes.mjs · ข้อมูลสมมติทั้งหมด
import { createRequire, registerHooks } from 'node:module'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

// BookingCards.tsx นำเข้า next/link (ใช้ในการ์ดลูกค้า ไม่ใช่การ์ดเงินที่ทดสอบ) — Node หา 'next/link' แบบไม่มีนามสกุลไม่เจอ
// → ชี้ไป next/link.js เฉพาะตอนโหลดในชุดทดสอบนี้ (ไม่แก้โค้ดแอป) แบบเดียวกับ wedding-audit-fixes
let nextLinkShim = false
function installNextLinkShim() {
  if (nextLinkShim) return
  nextLinkShim = true
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'next/link') return next('next/link.js', context)
      return next(specifier, context)
    },
  })
}

const fmtMoney = n => `฿${n}`
const fmtDay = k => `D${k}`

function bookingRaw(over = {}) {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    booking_no: 'RT-TEST-0001',
    status: 'confirmed',
    pickup_date: '2026-12-20',
    return_date: '2026-12-22',
    customer: { name: 'ลูกค้าทดสอบ หนึ่ง', phone: '0800000000' },
    lines: [],
    payments: [],
    logs: [],
    ...over,
    money: {
      rent_total: 3000, discount: 0, delivery_fee: 0, charges_total: 0, grand_total: 3000,
      paid: 1000, due: 2000, security_required: 0, security_held: 0, deposit_required: 1000, deposit_met: true,
      pending_review_total: 0,
      ...(over.money ?? {}),
    },
  }
}

export default async function (t) {
  installTsxHooks()
  installNextLinkShim()
  const req = createRequire(t.repo + '/package.json')
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const lib = await t.load('lib/rental.ts')
  const rpc = await t.load('components/rental/booking/rpc.ts')
  const lm = await t.load('components/rental/booking/lineMessages.ts')
  const cards = await t.load('components/rental/booking/BookingCards.tsx')
  const pay = await t.load('components/rental/booking/PaymentDialog.tsx')
  const receipt = await t.load('components/rental/docs/ReceiptDoc.tsx')
  const settings = lib.parseRentalSettings({ shop_name: 'ร้านทดสอบ' })
  const bk = over => lib.parseRentalBooking(bookingRaw(over))
  const payment = lib.parsePayment({ id: 'p1', receipt_no: 'R-TEST-1', kind: 'payment', method: 'cash', amount: 1000, status: 'confirmed', created_at: '2026-12-01T03:00:00Z' })
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

  // ------------------------------------------------------------ R1-C9
  t.test('isEndedBooking / shownDue: ยกเลิก หมดเวลา ไม่มารับ = ไม่มียอดค้าง ; รับเกินยังแสดงตามจริง', () => {
    for (const s of ['cancelled', 'expired', 'no_show']) {
      t.ok(lib.isEndedBooking(s), s)
      t.eq(lib.shownDue(s, 2000), 0, `${s} ค้าง → 0`)
      t.eq(lib.shownDue(s, -500), -500, `${s} รับเกิน คงเดิม`)
    }
    for (const s of ['pending', 'confirmed', 'picked_up', 'returned', 'completed', '', null]) {
      t.ok(!lib.isEndedBooking(s), String(s))
      t.eq(lib.shownDue(s, 2000), 2000, `${s} ค้างคงเดิม`)
    }
  })

  t.test('การ์ดสรุปเงิน: การจองยกเลิกไม่ขึ้นค้างชำระ/มัดจำขาด ; การจองปกติยังขึ้นเหมือนเดิม', () => {
    const cancelled = text(renderToStaticMarkup(React.createElement(cards.MoneyCard, {
      booking: bk({ status: 'cancelled', money: { deposit_met: false, paid: 500 } }),
    })))
    t.ok(cancelled.includes('ยกเลิก · ไม่มียอดค้างชำระ'), cancelled)
    t.ok(!cancelled.includes('ขาด ฿'), 'ไม่มีป้ายมัดจำขาด')
    t.ok(cancelled.includes('เงินที่ร้านเก็บไว้ (มัดจำ)'), 'บอกเงินที่ร้านเก็บไว้')
    t.ok(!/ค้างชำระ\s*฿\s*2,000/.test(cancelled) && !cancelled.includes('2,000.00') && !cancelled.includes('฿2,000'), 'ไม่มียอด 2,000 ค้าง')
    const open = text(renderToStaticMarkup(React.createElement(cards.MoneyCard, {
      booking: bk({ status: 'confirmed', money: { deposit_met: false, paid: 500 } }),
    })))
    t.ok(open.includes('ค้างชำระ') && open.includes('2,000') && open.includes('ขาด'), open)
    t.ok(!open.includes('เงินที่ร้านเก็บไว้'), 'การจองปกติไม่มีแถวเงินที่ร้านเก็บไว้')
    const over = text(renderToStaticMarkup(React.createElement(cards.MoneyCard, {
      booking: bk({ status: 'cancelled', money: { paid: 3500, due: -500 } }),
    })))
    t.ok(over.includes('รับเกิน ต้องคืนลูกค้า') && over.includes('500'), 'ยกเลิกแต่รับเกิน → ยังบอกให้คืน')
  })

  t.test('ป็อปอัปรายการเงิน (MoneyMini): ยกเลิก → ไม่มียอดค้างชำระ', () => {
    const h = text(renderToStaticMarkup(React.createElement(pay.MoneyMini, { booking: bk({ status: 'expired' }) })))
    t.ok(h.includes('ไม่มียอดค้างชำระ (การจองจบแล้ว)') && !h.includes('ค้างชำระ ฿'), h)
    const o = text(renderToStaticMarkup(React.createElement(pay.MoneyMini, { booking: bk({ status: 'confirmed' }) })))
    t.ok(o.includes('ค้างชำระ'), o)
  })

  t.test('ใบเสร็จ 80 มม. และ A4: ยกเลิก → ไม่พิมพ์ "คงเหลือต้องชำระ" แต่บอกเงินที่ร้านเก็บไว้ (มัดจำ)', () => {
    for (const paper of ['80', 'a4']) {
      const ended = text(renderToStaticMarkup(React.createElement(receipt.default, { booking: bk({ status: 'no_show' }), payment, settings, paper })))
      t.ok(!ended.includes('คงเหลือต้องชำระ') && !/คงเหลือ\s/.test(ended), `${paper}: ไม่มีคงเหลือ`)
      t.ok(ended.includes('สถานะการจอง: ไม่มารับชุด — ไม่มียอดค้างชำระ'), `${paper}: ${ended}`)
      t.ok(ended.includes('เงินที่ร้านเก็บไว้ (มัดจำ)'), `${paper}: เงินที่ร้านเก็บไว้`)
      const open = text(renderToStaticMarkup(React.createElement(receipt.default, { booking: bk({ status: 'confirmed' }), payment, settings, paper })))
      t.ok(open.includes(paper === 'a4' ? 'คงเหลือต้องชำระ' : 'คงเหลือ'), `${paper}: การจองปกติยังมีคงเหลือ`)
      const nothingPaid = text(renderToStaticMarkup(React.createElement(receipt.default, { booking: bk({ status: 'cancelled', money: { paid: 0, due: 3000 } }), payment, settings, paper })))
      t.ok(!nothingPaid.includes('เงินที่ร้านเก็บไว้'), `${paper}: ไม่ได้จ่าย → ไม่มีแถวเงินที่ร้านเก็บไว้`)
      const over = text(renderToStaticMarkup(React.createElement(receipt.default, { booking: bk({ status: 'cancelled', money: { paid: 3500, due: -500 } }), payment, settings, paper })))
      t.ok(over.includes('ชำระเกิน (ร้านต้องคืน)'), `${paper}: รับเกินยังพิมพ์ร้านต้องคืน`)
    }
  })

  t.test('ข้อความ LINE: การจองที่จบแล้วไม่มี "ยอดคงเหลือที่ต้องชำระ" ทุกแม่แบบ', () => {
    const b = bk({ status: 'cancelled' })
    for (const tpl of ['confirm', 'payment', 'pickup', 'return', 'thanks']) {
      const msg = lm.buildLineMessage(tpl, b, settings, '')
      t.ok(!msg.includes('ต้องชำระ') && !msg.includes('คงเหลือชำระ'), `${tpl}: ${msg}`)
    }
    t.ok(lm.buildLineMessage('thanks', b, settings, '').includes('ไม่มียอดค้างชำระ'))
    const open = bk({ status: 'returned' })
    t.ok(lm.buildLineMessage('thanks', open, settings, '').includes('ยอดคงเหลือที่ต้องชำระ'), 'การจองที่ยังเปิดอยู่ยังแจ้งยอดค้าง')
  })

  // ------------------------------------------------------------ R1-L5
  t.test('depositShortfall: มัดจำที่ยังขาด = มัดจำ − ชำระแล้ว ไม่เกินยอดค้าง (กฎเดียวกับ depositOutstanding)', () => {
    t.eq(lib.depositShortfall({ deposit_required: 1000, paid: 300, due: 2700 }), 700)
    t.eq(lib.depositShortfall({ deposit_required: 1000, paid: 300, due: 500 }), 500, 'ไม่เกินยอดค้าง')
    t.eq(lib.depositShortfall({ deposit_required: 1000, paid: 1200, due: 1800 }), 0)
    const b = bk({ money: { deposit_required: 1000, paid: 300, due: 2700, deposit_met: false } })
    t.eq(rpc.depositOutstanding(b), lib.depositShortfall(b.money))
    const src = t.readText('app/(rental)/rental/bookings/BookingsClient.tsx')
    t.ok(src.includes('depositShortfall(r)') && src.includes('มัดจำยังขาด ${baht(short)}'), 'รายการการจองใช้ยอดมัดจำที่ขาดจริง')
    t.ok(!src.includes('มัดจำยังไม่ครบ (ค้าง ${baht(r.due)})'), 'ไม่แสดงยอดค้างทั้งหมดเป็นมัดจำที่ขาดอีก')
  })

  // ------------------------------------------------------------ R1-C8
  t.test('earliestReturnKey: รับก่อนวันนัด (การจองเก่า) → คืนได้ตั้งแต่วันที่รับจริง ; ปกติ = วันนัดรับ', () => {
    t.eq(rpc.earliestReturnKey({ pickup_date: '2026-12-20', picked_up_at: '2026-12-15T10:00:00+07:00' }), '2026-12-15')
    t.eq(rpc.earliestReturnKey({ pickup_date: '2026-12-20', picked_up_at: '2026-12-14T18:30:00Z' }), '2026-12-15', 'ตามเวลาไทย')
    t.eq(rpc.earliestReturnKey({ pickup_date: '2026-12-20', picked_up_at: '2026-12-21T03:00:00Z' }), '2026-12-20', 'รับหลังวันนัด → วันนัด')
    t.eq(rpc.earliestReturnKey({ pickup_date: '2026-12-20', picked_up_at: null }), '2026-12-20')
    t.eq(rpc.earliestReturnKey({ pickup_date: '2026-12-20', picked_up_at: 'xx' }), '2026-12-20', 'ค่าแปลก → วันนัด')
    const src = t.readText('components/rental/booking/ReturnItemsDialog.tsx')
    t.ok(src.includes('earliestReturnKey(booking)') && src.includes('min={minReturn}') && src.includes('returnedOn >= minReturn'), 'ป็อปอัปคืนชุดใช้วันรับจริง')
    t.ok(!src.includes('min={booking.pickup_date}'), 'ไม่ล็อกที่วันนัดเดิม')
  })

  t.test('ประวัติรับชุด: บอกว่ารับก่อนวันนัด (วันเดิม) ค่าเช่าคงเดิม', () => {
    const log = { action: 'pickup', detail: { early_from: '2026-12-20', price_kept: true }, actor_name: 'พนักงานทดสอบ', created_at: '2026-12-15T03:00:00Z' }
    const v = rpc.describeLog(lib.parseRentalBooking(bookingRaw({ logs: [log] })).logs[0], fmtMoney, fmtDay)
    t.ok(v.lines.includes('รับก่อนวันนัด (นัดรับ D2026-12-20) — กันชุดตั้งแต่วันที่รับจริง ค่าเช่าคงเดิม (คิดจากวันนัดรับ)'), JSON.stringify(v.lines))
    const plain = rpc.describeLog({ ...log, detail: {} }, fmtMoney, fmtDay)
    t.ok(!plain.lines.some(l => l.includes('รับก่อนวันนัด')), 'รับตามนัด → ไม่มีบรรทัดนี้')
  })

  t.test('ป็อปอัปรับชุด: รับก่อนนัดค้นชิ้นว่างตั้งแต่วันนี้ ; หน้าสำเร็จบอกว่ารับก่อนนัด (วันนัดรับไม่เลื่อน) ; ข้อความชนการจองอื่นไม่เปิดช่องบังคับ', () => {
    const src = t.readText('components/rental/booking/PickupDialog.tsx')
    t.ok(src.includes("p_pickup: t && t < booking.pickup_date ? t : booking.pickup_date"), 'ค้นตั้งแต่วันนี้')
    t.ok(src.includes('earliestReturnKey(done) < done.pickup_date') && src.includes('ค่าเช่าคงเดิม คิดจากวันนัดรับถึงวันคืน'), 'หน้าสำเร็จ')
    t.ok(!src.includes('วันรับชุดเลื่อนเป็น'), 'ไม่บอกว่าวันรับเลื่อน (เซิร์ฟเวอร์ไม่เลื่อนวันนัดรับ)')
    t.ok(src.includes("res.message.includes('บังคับ')"), 'ยังเปิดช่องบังคับเฉพาะข้อความที่มีคำว่าบังคับ')
    const sql = t.readText('supabase-fix-24-rental.sql')
    const msg = /'(รับชุดก่อนวันนัดไม่ได้[^']*)'/.exec(sql)
    t.ok(msg && !msg[1].includes('บังคับ'), 'ข้อความชนจากเซิร์ฟเวอร์ไม่มีคำว่าบังคับ (ไม่เปิดช่องบังคับผิดๆ)')
  })

  t.test('เปลี่ยนวันคืนหลังรับก่อนนัด: ค่าเช่าใหม่คิดจากวันนัดรับ (ตรงกับเซิร์ฟเวอร์) ไม่คิดวันที่รับก่อนนัด', () => {
    const src = t.readText('components/rental/booking/ExtendDialog.tsx')
    t.ok(src.includes('const newDays = valid ? rentalDays(booking.pickup_date, date) : 0'), 'จำนวนวันจากวันนัดรับ')
    t.ok(src.includes('const minKey = booking.pickup_date'), 'วันคืนใหม่ไม่ก่อนวันนัดรับ (เหมือนเซิร์ฟเวอร์)')
    t.ok(src.includes('earliestReturnKey(booking)') && src.includes('ค่าเช่าคิดจากวันนัดรับ ไม่คิดวันที่รับก่อนนัดเพิ่ม'), 'บอกวันที่รับจริง')
    // ตัวอย่างราคา (ชุด 1,000 / 3 วัน / วันเกิน 200 ; นัดรับ 20 คืน 22 ; รับจริง 10) — ต่อ 1 วัน = 1,200 ไม่ใช่ 3,200
    t.eq(lib.rentalDays('2026-12-20', '2026-12-23'), 4)
    t.eq(lib.linePrice(1000, 3, 200, lib.rentalDays('2026-12-20', '2026-12-23')), 1200)
    t.eq(lib.linePrice(1000, 3, 200, lib.rentalDays('2026-12-20', '2026-12-21')), 1000, 'ย่นวันคืนไม่แพงขึ้น')
    const sql = t.readText('supabase-fix-24-rental.sql')
    const pickup = sql.slice(sql.indexOf('create or replace function public.rental_pickup('), sql.indexOf('create or replace function public.rental_extend('))
    t.ok(pickup.length > 100 && !/set\s+pickup_date/.test(pickup), 'rental_pickup ไม่เลื่อนวันนัดรับ')
    const extend = sql.slice(sql.indexOf('create or replace function public.rental_extend('), sql.indexOf('create or replace function public.rental_return('))
    t.ok(extend.includes('v_days := public.rental_days(b.pickup_date, p_new_return_date);'), 'เซิร์ฟเวอร์คิดจากวันนัดรับ')
  })

  // ------------------------------------------------------------ R1-C10
  t.test('parseFindUnits: total/truncated จาก fix-24 ; ก่อนรัน fix-24 ได้ 300 แบบ = อาจถูกตัด', () => {
    const it = i => ({ item_id: `i${i}`, code: `C${i}`, name: `ชุดทดสอบ ${i}`, sizes: [] })
    const after = lib.parseFindUnits({ days: 2, items: [it(1), it(2)], total: 450, truncated: true })
    t.eq([after.total, after.truncated, after.items.length], [450, true, 2])
    t.eq(lib.findUnitsCutNotice(after), 'แสดง 2 จาก 450 แบบ — พิมพ์ค้นหาหรือเลือกหมวดเพื่อดูชุดอื่น')
    const full = lib.parseFindUnits({ days: 2, items: [it(1)], total: 1, truncated: false })
    t.eq([full.total, full.truncated, lib.findUnitsCutNotice(full)], [1, false, ''])
    const old300 = lib.parseFindUnits({ days: 2, items: Array.from({ length: 300 }, (_, i) => it(i)) })
    t.eq([old300.total, old300.truncated], [null, true], 'ฐานข้อมูลเก่า 300 แบบ')
    t.eq(lib.findUnitsCutNotice(old300), 'แสดง 300 แบบแรก — พิมพ์ค้นหาหรือเลือกหมวดเพื่อดูชุดอื่น')
    const old10 = lib.parseFindUnits({ days: 2, items: [it(1)] })
    t.eq([old10.total, old10.truncated], [null, false])
    t.eq(lib.parseFindUnits(null), { days: 0, items: [], total: null, truncated: false })
    const src = t.readText('components/rental/booking-form/ItemsStep.tsx')
    t.ok(src.includes('setCutNotice(findUnitsCutNotice(parsed))') && src.includes('{cutNotice}'), 'หน้าเลือกชุดแสดงข้อความ')
  })

  // ------------------------------------------------------------ R1-C12 / R1-L6
  t.test('รายได้ค่าเช่ารายชุด: ช่องยอดก่อนหักส่วนลด (null = ยังไม่รัน fix-24) + ป้ายบอกตามจริง', () => {
    const rep = lib.parseReport({ items: [{ item_id: 'a', code: 'A', name: 'ชุดทดสอบ', rent_revenue: 750, rent_revenue_gross: 1500 }] })
    t.eq([rep.items[0].rent_revenue, rep.items[0].rent_revenue_gross], [750, 1500])
    const old = lib.parseReport({ items: [{ item_id: 'a', code: 'A', name: 'ชุดทดสอบ', rent_revenue: 1500 }] })
    t.eq(old.items[0].rent_revenue_gross, null)
    const item = lib.parseRentalItem({ id: 'x', code: 'X', name: 'ชุดทดสอบ', stats: { bookings_total: 2, revenue_total: 750, revenue_gross: 1500, days_rented_90d: 11 } })
    t.eq(item.stats, { bookings_total: 2, revenue_total: 750, revenue_gross: 1500, days_rented_90d: 11 })
    const oldItem = lib.parseRentalItem({ id: 'x', code: 'X', name: 'ชุดทดสอบ', stats: { revenue_total: 1500 } })
    t.eq(oldItem.stats.revenue_gross, null)
    t.eq(lib.rentRevenueLabel(true), 'รายได้ค่าเช่า (หลังหักส่วนลด)')
    t.eq(lib.rentRevenueLabel(false), 'ค่าเช่าตามราคาชุด (ก่อนหักส่วนลด)')
    const rc = t.readText('app/(rental)/rental/reports/ReportsClient.tsx')
    t.ok(rc.includes('rentRevenueLabel(revNet)') && rc.includes('<th className="text-right">{revLabel}</th>'), 'หัวตารางรายงาน')
    const ih = t.readText('components/rental/items/ItemHistory.tsx')
    t.ok(ih.includes('rentRevenueLabel(stats.revenue_gross !== null)'), 'หน้าชุด')
  })
}
