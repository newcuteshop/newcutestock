// 11/12/2569 ร้าน b.oncloud: ผลตรวจบัคทั้งแอป (บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
// - R1-C17 งานเลื่อนที่ยังไม่ได้วันใหม่: งวดที่รอวันงานใหม่ (fix-26 ส่ง next_due.deferred) → ไม่บอกวันเดิม/ไม่ขึ้นเลยกำหนด
//          ทุกจุด: การ์ดสรุปเงิน · LINE แจ้งชำระ/ยืนยัน/เตือนก่อนวันงาน · ใบแจ้งชำระ · หน้าติดตามงาน
//          + รายการงวด (การ์ดงวดชำระ · ตารางงวดในเอกสาร · หน้าติดตามงาน): งวดที่รอวันใหม่ = "รอวันงานใหม่ (เดิม <วัน>)"
//            ไม่ใช่ "กำหนดชำระ <วันเดิม> · ยังไม่ถึงกำหนด" ; หัวข้อยอดของงวดที่รอ = "ชำระล่วงหน้าได้" (ตรวจซ้ำ 11/12/2569)
// - R1-C18 แผนงวดที่แก้เอง: "ชำระยอดคงเหลือภายใน" = งวดสุดท้ายของแผน (ไม่ใช่ balance_due_date ตามนโยบาย)
//          ใบเสนอราคาพิมพ์ตารางงวดจริงเมื่อแผนไม่ใช่ [มัดจำ, ยอดคงเหลือ] มาตรฐาน
// - R1-C19 งานยกเลิกไม่แสดงกำไรขั้นต้น (fix-26 ส่ง null ; หน้าจอซ่อนเองด้วยแม้ฐานข้อมูลยังไม่รัน)
// - R1-L10 การ์ดสรุปเงิน/งวดชำระของงานยกเลิก: ไม่ขึ้น "ค้างชำระ" สีแดง / "เลยกำหนด" / "ค้าง ฿…"
// - R1-L11 กระดานงานตัดต่อ: รายการของงานที่ปิดแล้วไม่นับเป็นเลยกำหนด (ตรงกับมุมมองเลยกำหนดของฐานข้อมูล)
// ฝั่งฐานข้อมูลทดสอบใน tools/db-tests/tests/86-wedding-audit-fixes.mjs · ข้อมูลสมมติทั้งหมด (ไม่ใช้ชื่อคนจริง)
import { createRequire, registerHooks } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

// BookingCards.tsx นำเข้า next/link (ใช้ในการ์ดลูกค้า/คิวงาน ไม่ใช่การ์ดเงิน/งวดที่ทดสอบ) — Node หา 'next/link' แบบไม่มีนามสกุลไม่เจอ
// → ชี้ไป next/link.js เฉพาะตอนโหลดในชุดทดสอบนี้ (ไม่แก้โค้ดแอป)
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

const TODAY = '2026-12-11'
const EVENT = '2027-02-20'

// งานสมมติแบบที่ wed_get_booking ส่งมา — override ได้ทุกคีย์ (money/installments/next_due รวมเข้าไปแทน)
function rawBooking(over = {}) {
  const base = {
    id: 'b-0001',
    booking_no: 'WD-TEST-0001',
    status: 'confirmed',
    couple_names: 'คุณทดสอบ ก & คุณทดสอบ ข',
    customer: { id: 'c-1', name: 'ลูกค้าสมมติ', phone: '0800000000' },
    package: { id: 'p-1', name: 'แพ็กเกจสมมติ', price: 45000 },
    sessions: [{ id: 's-1', session_type: 'reception', title: 'งานเลี้ยง', date: EVENT, start_time: '17:00', end_time: '22:00',
      call_time: '15:30', venue_name: 'สถานที่สมมติ', run_sheet: [], status: 'scheduled', sort_order: 1, crew: [] }],
    money: {
      package_price: 45000, addons_total: 0, travel_fee: 0, discount: 0, base_total: 45000, charges_total: 0, grand_total: 45000,
      paid: 13500, due: 31500, deposit_required: 13500, deposit_met: true, deposit_due: 0, deposit_percent: 30,
      balance_due_days: 0, balance_due_date: EVENT, balance_due_date_override: null, crew_cost_total: 8000, profit: 37000,
    },
    installments: [
      { id: 'i-1', seq: 1, label: 'มัดจำ', due_date: '2026-12-01', amount: 13500, paid_amount: 13500, amount_remaining: 0, status: 'paid', overdue: false },
      { id: 'i-2', seq: 2, label: 'ยอดคงเหลือ', due_date: EVENT, amount: 31500, paid_amount: 0, amount_remaining: 31500, status: 'upcoming', overdue: false },
    ],
    installments_custom: false,
    next_due: { seq: 2, label: 'ยอดคงเหลือ', due_date: EVENT, amount: 31500, overdue: false },
    payments: [], charges: [], deliverables: [], logs: [],
    public_token: null,
    created_at: '2026-12-01T03:00:00Z', updated_at: '2026-12-01T03:00:00Z',
  }
  const out = { ...base, ...over }
  if (over.money) out.money = { ...base.money, ...over.money }
  return out
}

export default async function (t) {
  installTsxHooks()
  installNextLinkShim()
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const h = React.createElement

  const wed = await t.load('lib/wedding.ts')
  const fmt = await t.load('lib/format.ts')
  const dk = await t.load('components/wedding/docs/docKinds.ts')
  const lm = await t.load('components/wedding/booking/lineMessages.ts')
  const cards = await t.load('components/wedding/booking/BookingCards.tsx')
  const docMod = await t.load('components/wedding/docs/WedDocument.tsx')
  const kit = await t.load('components/wedding/docs/docKit.tsx')
  const board = await t.load('components/wedding/deliverables/boardModel.ts')
  const WedDocument = docMod.default

  const booking = over => {
    const b = wed.parseWedBooking(rawBooking(over))
    t.ok(b, 'อ่านงานสมมติไม่ได้')
    return b
  }
  const settings = wed.parseWeddingSettings({ shop_name: 'ร้านสมมติ', portal_enabled: false })
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')

  // งานเลื่อน: ยอดคงเหลือรอวันงานใหม่ (fix-26)
  const postponedRaw = {
    status: 'postponed', postponed_at: '2026-12-05T03:00:00Z', status_before_postpone: 'confirmed',
    next_due: { seq: 2, label: 'ยอดคงเหลือ', due_date: null, amount: 31500, overdue: false, deferred: true },
  }
  // แผนงวดแก้เอง 2 งวด (ยอดไม่ตรงมัดจำมาตรฐาน) งวดสุดท้ายก่อนวันงาน 10 วัน
  const customRaw = {
    installments_custom: true,
    installments: [
      { id: 'i-1', seq: 1, label: 'งวดแรก', due_date: '2026-12-01', amount: 20000, paid_amount: 13500, amount_remaining: 6500, status: 'partial', overdue: true },
      { id: 'i-2', seq: 2, label: 'งวดสุดท้าย', due_date: '2027-02-10', amount: 25000, paid_amount: 0, amount_remaining: 25000, status: 'upcoming', overdue: false },
    ],
    next_due: { seq: 1, label: 'งวดแรก', due_date: '2026-12-01', amount: 6500, overdue: true },
  }
  // งานยกเลิก: ฐานข้อมูลยังเก็บงวดเดิม (งวดสุดท้ายเลยกำหนด) ; ก่อน fix-26 ยังส่งกำไรมา
  const cancelledRaw = {
    status: 'cancelled', cancel_reason: 'ลูกค้ายกเลิก',
    installments: [
      { id: 'i-1', seq: 1, label: 'มัดจำ', due_date: '2026-11-01', amount: 13500, paid_amount: 13500, amount_remaining: 0, status: 'paid', overdue: false },
      { id: 'i-2', seq: 2, label: 'ยอดคงเหลือ', due_date: '2026-12-01', amount: 31500, paid_amount: 0, amount_remaining: 31500, status: 'due', overdue: true },
    ],
    next_due: null,
  }

  // ------------------------------------------------------------ R1-C17
  t.test('parseNextDue: deferred จาก fix-26 ; ฐานข้อมูลเดิม (ไม่มีคีย์) = false', () => {
    t.eq(wed.parseNextDue({ seq: 2, label: 'ยอดคงเหลือ', due_date: null, amount: 31500, overdue: false, deferred: true }),
      { seq: 2, label: 'ยอดคงเหลือ', due_date: null, amount: 31500, overdue: false, deferred: true })
    t.eq(wed.parseNextDue({ seq: 1, label: 'มัดจำ', due_date: '2026-12-01', amount: 100, overdue: true }).deferred, false)
    t.eq(booking(postponedRaw).next_due.deferred, true)
  })

  t.test('balanceDueDeferred: งานเลื่อน = รอวันใหม่ เว้นแต่งวดสุดท้ายเลยกำหนดก่อนเลื่อน ; งานอื่น = false', () => {
    t.eq(dk.balanceDueDeferred(booking(postponedRaw)), true)
    t.eq(dk.balanceDueDeferred(booking({})), false)
    const lateBefore = booking({ ...postponedRaw, installments: [
      { id: 'i-1', seq: 1, label: 'ยอดเต็ม', due_date: '2026-11-01', amount: 45000, paid_amount: 0, amount_remaining: 45000, status: 'due', overdue: true }] })
    t.eq(dk.balanceDueDeferred(lateBefore), false, 'ค้างก่อนเลื่อน = ยังเลยกำหนดตามเดิม')
    t.eq(dk.balanceDueDeferred({ status: 'postponed', installments: [] }), true, 'ไม่มีงวด = รอวันงานใหม่')
    t.eq(dk.balanceDueDeferred({ status: 'postponed', installments: [], next_due: { overdue: false } }), true)
    t.eq(dk.balanceDueDeferred({ status: 'postponed', installments: [], next_due: { overdue: true } }), false,
      'ไม่มีงวด + ยอดคงเหลือค้างตั้งแต่ก่อนเลื่อน = เลยกำหนดตามเดิม')
  })

  t.test('LINE แจ้งชำระ / ยืนยัน / เตือนก่อนวันงาน ของงานเลื่อน: ไม่บอกวันเดิม ไม่มี "(เลยกำหนดแล้ว)"', () => {
    const b = booking(postponedRaw)
    const pay = lm.buildLineMessage('payment', b, settings, '', null)
    t.ok(pay.includes('งานเลื่อน — กำหนดชำระตามวันงานใหม่ ทีมงานจะแจ้งอีกครั้ง'), pay)
    t.ok(!pay.includes('กรุณาชำระภายใน') && !pay.includes('เลยกำหนด'), pay)
    const conf = lm.buildLineMessage('confirm', b, settings, '', null)
    t.ok(conf.includes('งวดถัดไป: ยอดคงเหลือ ฿31,500.00 (กำหนดชำระตามวันงานใหม่)') || conf.includes('(กำหนดชำระตามวันงานใหม่)'), conf)
    const rem = lm.buildLineMessage('reminder', b, settings, '', b.sessions[0])
    t.ok(rem.includes('ยอดคงเหลือที่ต้องชำระ'), rem)
    t.ok(!rem.includes(`(ภายใน ${fmt.formatThaiDate(EVENT)})`), 'เตือนก่อนวันงานของงานเลื่อนไม่บอกวันชำระเดิม')
    // งานปกติ: ข้อความเดิม
    const normal = lm.buildLineMessage('payment', booking({}), settings, '', null)
    t.ok(normal.includes('กรุณาชำระภายใน') && !normal.includes('งานเลื่อน'), normal)
  })

  t.test('ใบแจ้งชำระเงินของงานเลื่อน: เขียนว่ารอวันงานใหม่ (ไม่ใช่วันเดิม)', async () => {
    const b = booking(postponedRaw)
    const html = renderToStaticMarkup(h(WedDocument, {
      kind: 'payment_request', booking: b, settings, issuedOn: TODAY, mode: 'print',
      options: { showPrices: true, showTerms: false, forCrew: false, paymentId: null, sessionId: null },
      assets: { logoSrc: null, portalUrl: null, portalQr: null, payQr: null },
    }))
    const v = text(html)
    t.ok(v.includes('งานเลื่อน — กำหนดชำระตามวันงานใหม่'), v.slice(0, 600))
    t.ok(!v.includes('เลยกำหนด'), 'ใบแจ้งชำระของงานเลื่อนต้องไม่ขึ้นเลยกำหนด')
  })

  t.test('การ์ดสรุปเงินของงานเลื่อน: "ชำระยอดคงเหลือภายใน" = รอวันงานใหม่ (บอกวันเดิมเป็นหมายเหตุ)', () => {
    const v = text(renderToStaticMarkup(h(cards.MoneyCard, { booking: booking(postponedRaw) })))
    t.ok(v.includes('ชำระยอดคงเหลือภายใน') && v.includes('รอวันงานใหม่'), v)
    t.ok(v.includes(`งานเลื่อน — เดิม ${fmt.formatThaiDate(EVENT)}`), v)
  })

  t.test('หน้าติดตามงาน + ปุ่มจ่าย: มีข้อความรอวันงานใหม่ของงานเลื่อน', () => {
    const portal = t.readText('components/wedding/portal/PortalClient.tsx')
    t.ok(portal.includes('balanceDueDeferred(b)') && portal.includes('ชำระยอดคงเหลือตามวันงานใหม่'), 'PortalClient')
    const pay = t.readText('components/wedding/portal/PortalPayPanel.tsx')
    t.ok(pay.includes('!nd?.due_date && !!nd?.deferred') && pay.includes('กำหนดชำระตามวันงานใหม่'), 'PortalPayPanel')
    // หัวข้อยอดของงวดที่รอวันใหม่ = ชำระล่วงหน้าได้ (ยอด/QR เท่าเดิม)
    t.ok(pay.includes("{waiting ? 'ชำระล่วงหน้าได้' : 'ยอดที่ต้องชำระตอนนี้'}"), 'PortalPayPanel หัวข้อ')
    // รายการงวดในหน้าติดตามงาน: งวดที่รอ = รอวันงานใหม่ (เดิม …) + ป้าย "รอวันงานใหม่"
    t.ok(portal.includes('const waiting = installmentDeferred(b.status, it)') && portal.includes('waiting ? deferredDueText(it.due_date)')
      && portal.includes("waiting && it.status === 'upcoming' ? 'รอวันงานใหม่'"), 'PortalClient รายการงวด')
  })

  // งานเลื่อนที่วันงานเดิมผ่านไปแล้ว (หลังรัน fix-26: งวดที่รอ = upcoming + ไม่เลยกำหนด ; มัดจำที่ค้างก่อนเลื่อน = เลยกำหนด)
  const OLD_DAY = '2026-12-05'
  const postponedPastRaw = {
    status: 'postponed', postponed_at: '2026-12-06T03:00:00Z', status_before_postpone: 'confirmed', installments_custom: true,
    sessions: [],
    money: { paid: 5000, due: 40000, deposit_met: false, deposit_due: 8500, balance_due_date: OLD_DAY },
    installments: [
      { id: 'i-1', seq: 1, label: 'มัดจำ', due_date: '2026-11-20', amount: 13500, paid_amount: 5000, amount_remaining: 8500, status: 'partial', overdue: true },
      { id: 'i-2', seq: 2, label: 'งวดสุดท้าย', due_date: OLD_DAY, amount: 31500, paid_amount: 0, amount_remaining: 31500, status: 'upcoming', overdue: false },
    ],
    next_due: { seq: 1, label: 'มัดจำ', due_date: '2026-11-20', amount: 8500, overdue: true },
  }

  t.test('installmentDeferred / deferredDueText: งวดของงานเลื่อนที่ยังค้าง ไม่เลยกำหนด = รอวันงานใหม่', () => {
    const row = (over = {}) => ({ due_date: OLD_DAY, status: 'upcoming', overdue: false, amount_remaining: 31500, ...over })
    t.eq(dk.installmentDeferred('postponed', row()), true)
    t.eq(dk.installmentDeferred('postponed', row({ status: 'partial', amount_remaining: 100 })), true)
    t.eq(dk.installmentDeferred('postponed', row({ overdue: true, status: 'due' })), false, 'ค้างก่อนเลื่อน = เลยกำหนดตามเดิม')
    t.eq(dk.installmentDeferred('postponed', row({ status: 'paid', amount_remaining: 0 })), false)
    t.eq(dk.installmentDeferred('postponed', row({ status: 'due' })), false, 'ครบกำหนดวันนี้ (ก่อนรัน fix-26) = ตามเดิม')
    t.eq(dk.installmentDeferred('postponed', row({ due_date: null })), false, 'ไม่มีวันครบกำหนด = ข้อความเดิม')
    t.eq(dk.installmentDeferred('confirmed', row()), false)
    t.eq(dk.installmentDeferred('cancelled', row()), false)
    t.eq(dk.deferredDueText(OLD_DAY), `รอวันงานใหม่ (เดิม ${fmt.formatThaiDate(OLD_DAY)})`)
    t.eq(dk.deferredDueText(null), 'รอวันงานใหม่')
  })

  t.test('การ์ดงวดชำระของงานเลื่อน (วันเดิมผ่านแล้ว): งวดที่รอ = รอวันงานใหม่ (เดิม …) ไม่ใช่ "ยังไม่ถึงกำหนด" · มัดจำค้างก่อนเลื่อนยังเลยกำหนด', () => {
    const html = renderToStaticMarkup(h(cards.InstallmentsCard, { booking: booking(postponedPastRaw) }))
    const v = text(html)
    t.ok(v.includes(`รอวันงานใหม่ (เดิม ${fmt.formatThaiDate(OLD_DAY)})`), v)
    t.ok(!v.includes(`ครบกำหนด ${fmt.formatThaiDate(OLD_DAY)}`) && !v.includes(wed.INSTALLMENT_STATUS_LABELS.upcoming), v)
    t.ok(v.includes(`ครบกำหนด ${fmt.formatThaiDate('2026-11-20')}`) && v.includes('เลยกำหนด'), 'มัดจำที่ค้างก่อนเลื่อนยังเตือน')
    // ยอดค้างของงวดที่รอ = สีเทา (ไม่ใช่สีแดง) ; ของมัดจำที่เลยกำหนด = สีแดงตามเดิม
    t.ok(/text-gray-600[^"]*">ค้าง ฿31,500/.test(html) && /text-red-700[^"]*">ค้าง ฿8,500/.test(html), html)
    // งานปกติ (ไม่เลื่อน) งวดอนาคต: หน้าตาเดิม
    const normal = text(renderToStaticMarkup(h(cards.InstallmentsCard, { booking: booking({}) })))
    t.ok(normal.includes(`ครบกำหนด ${fmt.formatThaiDate(EVENT)}`) && normal.includes(wed.INSTALLMENT_STATUS_LABELS.upcoming)
      && !normal.includes('รอวันงานใหม่'), normal)
  })

  t.test('ตารางงวดในเอกสาร (สถานะการชำระ) ของงานเลื่อน: งวดที่รอ = รอวันงานใหม่ (เดิม …) ; ไม่มีแผนงวด = ยอดคงเหลือรอวันใหม่', () => {
    const v = text(renderToStaticMarkup(h(kit.PaymentStatusBlock, { booking: booking(postponedPastRaw) })))
    t.ok(v.includes(`รอวันงานใหม่ (เดิม ${fmt.formatThaiDate(OLD_DAY)})`) && v.includes('เลยกำหนด'), v)
    t.ok(!v.includes(wed.INSTALLMENT_STATUS_LABELS.upcoming), v)
    const noPlan = booking({ ...postponedRaw, installments: [], money: { balance_due_date: OLD_DAY } })
    const w = text(renderToStaticMarkup(h(kit.PaymentStatusBlock, { booking: noPlan })))
    t.ok(w.includes('ชำระยอดคงเหลือภายใน') && w.includes(`รอวันงานใหม่ (เดิม ${fmt.formatThaiDate(OLD_DAY)})`), w)
    // งานปกติ: วันที่ตามเดิม
    const std = text(renderToStaticMarkup(h(kit.InstallmentsTable, { booking: booking({}) })))
    t.ok(std.includes(fmt.formatThaiDate(EVENT)) && std.includes(wed.INSTALLMENT_STATUS_LABELS.upcoming) && !std.includes('รอวันงานใหม่'), std)
  })

  t.test('สัญญา (สถานะ ณ วันที่พิมพ์) + หน้าต่างแก้งวด: งวดที่รอวันใหม่ขึ้น "รอวันงานใหม่" (วันกำหนดชำระตามสัญญาคงไว้)', () => {
    const contract = t.readText('components/wedding/docs/ContractDoc.tsx')
    t.ok(contract.includes("installmentDeferred(b.status, i) && i.status === 'upcoming' ? 'รอวันงานใหม่'")
      && contract.includes("<td>{i.due_date ? formatThaiDate(i.due_date) : '-'}</td>"), 'ContractDoc')
    const dlg = t.readText('components/wedding/booking/InstallmentsDialog.tsx')
    t.ok(dlg.includes("installmentDeferred(booking.status, cur) && cur.status === 'upcoming' ? 'รอวันงานใหม่'"), 'InstallmentsDialog')
  })

  t.test('ใบแจ้งชำระของงวดที่รอวันใหม่: หัวข้อ "ชำระล่วงหน้าได้" (ยอดเท่าเดิม) ; งานปกติ = "ยอดที่ต้องชำระ"', () => {
    const render = b => text(renderToStaticMarkup(h(WedDocument, {
      kind: 'payment_request', booking: b, settings, issuedOn: TODAY, mode: 'print',
      options: { showPrices: true, showTerms: false, forCrew: false, paymentId: null, sessionId: null },
      assets: { logoSrc: null, portalUrl: null, portalQr: null, payQr: null },
    })))
    const v = render(booking(postponedRaw))
    t.ok(v.includes('ชำระล่วงหน้าได้ · ยอดคงเหลือ') && v.includes('31,500'), v.slice(0, 600))
    const n = render(booking({}))
    t.ok(n.includes('ยอดที่ต้องชำระ · ยอดคงเหลือ') && !n.includes('ชำระล่วงหน้าได้'), n.slice(0, 600))
    // LINE แจ้งชำระใช้หัวข้อเดียวกัน
    t.ok(lm.buildLineMessage('payment', booking(postponedRaw), settings, '', null).includes('ชำระล่วงหน้าได้ ฿31,500'), 'LINE')
  })

  // ------------------------------------------------------------ R1-C18
  t.test('balanceDueDate: แผนแก้เอง = งวดสุดท้ายของแผน ; แผนมาตรฐาน = balance_due_date', () => {
    t.eq(dk.balanceDueDate(booking(customRaw)), '2027-02-10')
    t.eq(dk.balanceDueDate(booking({})), EVENT)
    t.eq(dk.balanceDueDate(booking({ ...customRaw, installments: [] })), EVENT, 'แก้เองแต่ไม่มีงวด → วันตามนโยบาย')
  })

  t.test('การ์ดสรุปเงิน + LINE เตือนก่อนวันงาน + กล่องสถานะงาน: ใช้งวดสุดท้ายของแผนที่แก้เอง', () => {
    const b = booking(customRaw)
    const v = text(renderToStaticMarkup(h(cards.MoneyCard, { booking: b })))
    t.ok(v.includes(`ชำระยอดคงเหลือภายใน`) && v.includes('ตามงวดที่แก้เอง') && v.includes(fmt.formatThaiDate('2027-02-10')), v)
    t.ok(!v.includes(fmt.formatThaiDate(EVENT)), 'การ์ดไม่ใช้วันตามนโยบายเมื่อแผนแก้เอง')
    const rem = lm.buildLineMessage('reminder', b, settings, '', b.sessions[0])
    t.ok(rem.includes(`(ภายใน ${fmt.formatThaiDate('2027-02-10')})`), rem)
    const detail = t.readText('components/wedding/booking/BookingDetailClient.tsx')
    t.ok(detail.includes('const balDue = balanceDueDate(b)') && detail.includes('ชำระยอดคงเหลือภายใน ${formatThaiDate(balDue)}'), 'BookingDetailClient')
  })

  t.test('quoteShowsPlanTable: มาตรฐาน = ไม่ ; แก้เอง / หลายงวด / ยอดไม่ตรงมัดจำ / งวดเดียวไม่เต็ม = ตาราง', () => {
    const money = { grand_total: 45000, deposit_required: 13500 }
    const mk = (amounts, custom = false) => ({ installments_custom: custom, installments: amounts.map(amount => ({ amount })), money })
    t.eq(dk.quoteShowsPlanTable(mk([13500, 31500])), false)
    t.eq(dk.quoteShowsPlanTable(mk([])), false)
    t.eq(dk.quoteShowsPlanTable(mk([13500, 31500], true)), true)
    t.eq(dk.quoteShowsPlanTable(mk([20000, 25000])), true)
    t.eq(dk.quoteShowsPlanTable(mk([10000, 15000, 20000])), true)
    t.eq(dk.quoteShowsPlanTable(mk([45000])), false)
    t.eq(dk.quoteShowsPlanTable(mk([40000])), true)
  })

  t.test('ใบเสนอราคา: แผนแก้เอง → ตารางงวดจริง (ไม่มีแถวมัดจำมาตรฐาน) ; แผนมาตรฐาน → แถวมัดจำ/ยอดคงเหลือเดิม', () => {
    const render = b => text(renderToStaticMarkup(h(WedDocument, {
      kind: 'quote', booking: b, settings, issuedOn: TODAY, mode: 'print',
      options: { showPrices: true, showTerms: false, forCrew: false, paymentId: null, sessionId: null },
      assets: { logoSrc: null, portalUrl: null, portalQr: null, payQr: null },
    })))
    const custom = render(booking(customRaw))
    t.ok(custom.includes('แบ่งชำระ 2 งวด (ตามตารางด้านล่าง)'), custom.slice(0, 800))
    t.ok(custom.includes('งวดสุดท้าย') && !custom.includes('มัดจำเพื่อล็อกคิว'), 'ตารางงวดจริงแทนแถวมัดจำ')
    const std = render(booking({}))
    t.ok(std.includes('มัดจำเพื่อล็อกคิว') && !std.includes('แบ่งชำระ'), 'แผนมาตรฐานหน้าตาเดิม')
  })

  // ------------------------------------------------------------ R1-C19 + R1-L10
  t.test('การ์ดสรุปเงินของงานยกเลิก: ไม่มียอดต้องชำระ · ไม่มีค้างชำระ/มัดจำ/วันชำระ · ไม่มีกำไร (แม้ฐานข้อมูลยังส่งมา)', () => {
    const v = text(renderToStaticMarkup(h(cards.MoneyCard, { booking: booking(cancelledRaw) })))
    t.ok(v.includes('งานยกเลิกแล้ว') && v.includes('ไม่มียอดต้องชำระ') && v.includes('ไม่มี (ยกเลิกแล้ว)'), v)
    for (const bad of ['ค้างชำระ', 'มัดจำครบแล้ว', 'มัดจำที่ต้องชำระ', 'ชำระยอดคงเหลือภายใน', 'กำไรขั้นต้น']) {
      t.ok(!v.includes(bad), `งานยกเลิกไม่ควรมี "${bad}"`)
    }
    t.ok(v.includes('ค่าตัวทีมงาน (ต้นทุน)'), 'ต้นทุนทีมยังแสดงตามเดิม')
    // รับเกินยอดสุทธิ (ยกเลิกหลังจ่ายเกิน) ยังบอก
    const over = text(renderToStaticMarkup(h(cards.MoneyCard, { booking: booking({ ...cancelledRaw, money: { paid: 46000, due: -1000 } }) })))
    t.ok(over.includes('รับเกินยอดสุทธิ'), over)
    // งานปกติหน้าตาเดิม
    const normal = text(renderToStaticMarkup(h(cards.MoneyCard, { booking: booking({}) })))
    t.ok(normal.includes('ค้างชำระ') && normal.includes('กำไรขั้นต้น') && normal.includes('มัดจำครบแล้ว'), normal)
  })

  t.test('การ์ดงวดชำระของงานยกเลิก: ไม่มี "เลยกำหนด" / "ค้าง ฿" / พื้นแดง ; งวดที่เหลือ = ไม่เรียกเก็บ', () => {
    const html = renderToStaticMarkup(h(cards.InstallmentsCard, { booking: booking(cancelledRaw) }))
    const v = text(html)
    t.ok(v.includes('งานยกเลิกแล้ว — ไม่เรียกเก็บงวดที่เหลือ') && v.includes('ไม่เรียกเก็บ'), v)
    t.ok(!v.includes('เลยกำหนด') && !/ค้าง ฿/.test(v) && !html.includes('bg-red-50'), v)
    t.ok(v.includes('ชำระแล้ว') || v.includes(wed.INSTALLMENT_STATUS_LABELS.paid), 'งวดที่จ่ายแล้วยังขึ้นจ่ายแล้ว')
    // งานปกติที่เลยกำหนด: หน้าตาเดิม
    const late = renderToStaticMarkup(h(cards.InstallmentsCard, { booking: booking(customRaw) }))
    t.ok(text(late).includes('เลยกำหนด') && late.includes('bg-red-50') && /ค้าง ฿/.test(text(late)), 'งานปกติยังเตือนเลยกำหนด')
  })

  // ------------------------------------------------------------ R1-L11
  t.test('กระดานงานตัดต่อ: งานที่ปิดแล้วไม่นับเลยกำหนด / ไม่นับวันเลย ; งานที่ยังเปิด = เดิม', () => {
    const item = (bs, over = {}) => ({ status: 'editing', overdue: true, due_date: '2026-12-01', booking_status: bs, ...over })
    t.eq(board.isBoardOverdue(item('completed')), false)
    t.eq(board.isBoardOverdue(item('delivered')), true)
    t.eq(board.isBoardOverdue(item('confirmed', { status: 'delivered' })), false)
    t.eq(board.isBoardOverdue({ status: 'pending', overdue: true }), true, 'ไม่ส่งสถานะงาน = นับตามเดิม')
    t.eq(board.inScope(item('completed'), 'overdue'), false)
    t.eq(board.inScope(item('in_production'), 'overdue'), true)
    t.eq(board.daysLate(item('completed'), TODAY), 0)
    t.eq(board.daysLate(item('in_production'), TODAY), 10)
    t.eq(board.daysLeft(item('completed', { due_date: '2026-12-20' }), TODAY), null)
    t.eq(board.daysLeft(item('confirmed', { due_date: '2026-12-20' }), TODAY), 9)
    const client = t.readText('components/wedding/deliverables/DeliverablesBoardClient.tsx')
    t.ok(client.includes('visible.filter(isBoardOverdue).length'), 'ตัวเลขบนปุ่มเลยกำหนดใช้กฎเดียวกัน')
  })
}
