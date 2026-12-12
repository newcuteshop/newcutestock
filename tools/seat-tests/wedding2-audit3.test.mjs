// 12/12/2569 ร้าน b.oncloud: ผลตรวจบัคทั้งแอป รอบ 3 (บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
// - R2-C30 หน้าติดตามงาน: กล่องสถานะดูยอดที่ชำระแล้ว (มัดจำครบ/ไม่ต้องมัดจำ/จ่ายบางส่วน/ล็อกคิวเลยเวลาแต่รับเงินแล้ว)
//          + งานยืนยันแล้วที่ยังค้างงวดก่อนวันชำระยอดคงเหลือ → บอกงวดนั้น
// - R2-L6  วันครบกำหนดงวด / กำหนดส่งงาน / วันชำระยอดคงเหลือ: กันปีผิด (ปี พ.ศ.) ย้อนหลัง 2 ปี ล่วงหน้า 4 ปี (วันที่เดิมไม่ตรวจ)
// - R2-L7  หน้าติดตามงานแสดงรายละเอียดแพ็กเกจ (fix-30 ส่ง package_description)
// - R2-L8/L9/L10 ฟอร์มลูกค้า: ล็อกหลังบันทึกใหม่ · ได้ลูกค้าจากการกดครั้งก่อนแต่ค่าไม่ตรง → กลายเป็นแก้ไข · ตรวจเบอร์ซ้ำทั้งเบอร์หลัก/สำรอง
// - R2-L11 ลิงก์ LINE ของบัญชีทางการ (@id) · R2-L12 ค้นลูกค้าในฟอร์มจองด้วยไอจีแบบมี @
// - R2-L13 ประวัติ "deliverables_shift" เป็นภาษาไทย · R2-L14 กระดานงานตัดต่อ: ส่งแล้ว = ส่งล่าสุดก่อน · ทั้งหมด = ยังไม่ส่งก่อน
// ฝั่งฐานข้อมูลทดสอบใน tools/db-tests/tests/37-wedding2-audit3.mjs · ข้อมูลสมมติทั้งหมด (ไม่ใช้ชื่อคนจริง)
import { createRequire, registerHooks } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

// โหลดคอมโพเนนต์ที่นำเข้า next/link / next/image — Node หาแบบไม่มีนามสกุลไม่เจอ → ชี้ไปไฟล์ .js เฉพาะในชุดทดสอบนี้
let nextShim = false
function installNextShim() {
  if (nextShim) return
  nextShim = true
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'next/link') return next('next/link.js', context)
      if (specifier === 'next/image') return next('next/image.js', context)
      if (specifier === 'next/navigation') return next('next/navigation.js', context)
      return next(specifier, context)
    },
  })
}

const TODAY = '2026-12-12'
const EVENT = '2027-03-20'

// ข้อมูลหน้าติดตามงานแบบที่ wed_public_booking ส่งมา (ชื่อสมมติ) — override ได้ทุกคีย์
function rawPublic(over = {}) {
  const base = {
    state: 'ok',
    shop: { name: 'ร้านทดสอบ', phone: '020000000' },
    booking_no: 'WD-TEST-0301',
    status: 'confirmed',
    status_label: 'ยืนยันแล้ว',
    couple_names: 'คุณทดสอบ ก & คุณทดสอบ ข',
    customer_name_masked: 'ทด*** ส.',
    phone_masked: '08xxxx0000',
    sessions: [{ session_type: 'reception', type_label: 'งานเลี้ยง', title: 'งานเลี้ยง', date: EVENT, start_time: '17:00', end_time: '22:00',
      venue_name: 'สถานที่สมมติ', run_sheet: [] }],
    package_name: 'แพ็กเกจสมมติ',
    package_hours: 6,
    addons: [], deliverables_plan: [], deliverables: [],
    money: { grand_total: 45000, paid: 13500, due: 31500, deposit_required: 13500, deposit_met: true, deposit_due: 0, balance_due_date: EVENT },
    installments: [
      { label: 'มัดจำ', due_date: '2026-12-01', amount: 13500, paid_amount: 13500, amount_remaining: 0, status: 'paid', overdue: false },
      { label: 'ยอดคงเหลือ', due_date: EVENT, amount: 31500, paid_amount: 0, amount_remaining: 31500, status: 'upcoming', overdue: false },
    ],
    next_due: { seq: 2, label: 'ยอดคงเหลือ', due_date: EVENT, amount: 31500, overdue: false },
    payment_info: { promptpay_id: null, promptpay_name: null, bank_accounts: [] },
    booking_note: null, terms_text: '', hold_until: null,
    created_at: '2026-12-01T03:00:00Z', confirmed_at: '2026-12-02T03:00:00Z',
  }
  const out = { ...base, ...over }
  if (over.money) out.money = { ...base.money, ...over.money }
  return out
}

export default async function (t) {
  installTsxHooks()
  installNextShim()
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const h = React.createElement

  const wed = await t.load('lib/wedding.ts')
  const fmt = await t.load('lib/format.ts')
  const board = await t.load('components/wedding/deliverables/boardModel.ts')
  const bf = await t.load('components/wedding/booking-form/model.ts')
  const search = await t.load('components/wedding/booking-form/search.ts')
  const cm = await t.load('components/wedding/customers/customerModel.ts')
  const logs = await t.load('components/wedding/booking/logs.ts')
  const PortalClient = (await t.load('components/wedding/portal/PortalClient.tsx')).default

  const portal = (over) => {
    const initial = wed.parseWedPublicBooking(rawPublic(over))
    return renderToStaticMarkup(h(PortalClient, { token: 'a'.repeat(32), initial }))
  }
  const future = new Date(Date.now() + 2 * 86400000).toISOString()
  const past = new Date(Date.now() - 2 * 86400000).toISOString()

  // ---------------- R2-C30 กล่องสถานะหน้าติดตามงาน ----------------
  // ป้ายสถานะจากฐานข้อมูลจริง: wed_status_label('hold') = 'ล็อกคิว รอมัดจำ'
  const HOLD_LABEL = 'ล็อกคิว รอมัดจำ'
  // ชิปหัวหน้า (span ที่ตามด้วยข้อความป้าย) — ตัดเฉพาะส่วนหัวก่อนกล่องสถานะ
  const headChip = (html) => {
    const head = html.slice(0, html.indexOf('ขั้นตอนงาน') > 0 ? html.indexOf('ขั้นตอนงาน') : html.length)
    const m = head.match(/h-7 px-3 text-sm">([^<]*)</)
    return m ? m[1] : null
  }

  await t.test('R2-C30 ล็อกคิว + มัดจำครบแล้ว: ไม่ขึ้น "รอชำระมัดจำ" · ไม่ขึ้นเวลาหมดล็อก · บอกว่าได้รับมัดจำแล้ว · ชิปหัว = ล็อกคิว', async () => {
    const html = portal({ status: 'hold', status_label: HOLD_LABEL, hold_until: future })
    t.ok(html.includes('ได้รับมัดจำแล้ว รอร้านยืนยันคิว'), 'ต้องบอกว่าได้รับมัดจำแล้ว')
    t.ok(!html.includes('รอชำระมัดจำ'), 'ห้ามขึ้นรอชำระมัดจำ')
    t.ok(!html.includes('ร้านล็อกคิวไว้ถึง'), 'จ่ายแล้ว ไม่ต้องบอกเวลาหมดล็อก')
    t.eq(headChip(html), 'ล็อกคิว', 'ชิปหัวไม่ขึ้น "รอมัดจำ" หลังจ่ายมัดจำครบ')
    t.ok(!html.includes(HOLD_LABEL), 'ทั้งหน้าไม่มี "ล็อกคิว รอมัดจำ"')
  })

  await t.test('R2-C30 ล็อกคิว ยังไม่จ่าย: รอชำระมัดจำ + ยอด + เวลาหมดล็อก + ชิปหัวเดิม (เหมือนเดิม)', async () => {
    const html = portal({ status: 'hold', status_label: HOLD_LABEL, hold_until: future,
      money: { paid: 0, due: 45000, deposit_met: false, deposit_due: 13500 } })
    t.ok(html.includes('ล็อกคิวไว้ให้แล้ว รอชำระมัดจำ'), 'หัวข้อรอชำระมัดจำ')
    t.ok(html.includes('ชำระมัดจำ ฿13,500') || html.includes('ชำระมัดจำ 13,500'), 'ยอดมัดจำ')
    t.ok(html.includes('ร้านล็อกคิวไว้ถึง'), 'เวลาหมดล็อก')
    t.eq(headChip(html), HOLD_LABEL, 'ยังไม่จ่าย = ชิปป้ายเต็มจากฐานข้อมูล')
  })

  await t.test('R2-C30 ล็อกคิว ยังไม่ได้ตั้งราคา/เลือกแพ็กเกจ (ยอด 0 → มัดจำ 0): ไม่บอกว่า "ไม่ต้องชำระมัดจำ" · ข้อความรอชำระมัดจำแบบเดิม', async () => {
    const html = portal({ status: 'hold', status_label: HOLD_LABEL, hold_until: future, package_name: null, package_hours: null,
      money: { grand_total: 0, paid: 0, due: 0, deposit_required: 0, deposit_met: true, deposit_due: 0 },
      installments: [], next_due: null })
    t.ok(!html.includes('ไม่ต้องชำระมัดจำ'), 'ห้ามสัญญาว่าไม่ต้องมัดจำ ทั้งที่ร้านยังไม่ได้ตั้งราคา')
    t.ok(!html.includes('รอร้านยืนยันคิว'), 'ไม่ใช่ข้อความงานที่ไม่เก็บมัดจำ')
    t.ok(html.includes('ล็อกคิวไว้ให้แล้ว รอชำระมัดจำ'), 'ข้อความเดิม')
    t.ok(!html.includes('ชำระมัดจำ ฿0'), 'ไม่มีบรรทัดยอดมัดจำ ฿0')
    t.eq(headChip(html), HOLD_LABEL, 'ชิปหัวยังเป็นป้ายเต็ม')
    const inq = portal({ status: 'inquiry', status_label: 'สอบถาม', package_name: null,
      money: { grand_total: 0, paid: 0, due: 0, deposit_required: 0, deposit_met: true, deposit_due: 0 }, installments: [], next_due: null })
    t.ok(inq.includes('ยังไม่ได้ล็อกคิว ติดต่อร้านเพื่อยืนยันวันและชำระมัดจำ'), 'สอบถามที่ยังไม่ตั้งราคา = ข้อความเดิม')
  })

  await t.test('R2-C30 ล็อกคิว จ่ายบางส่วน + เลยเวลาล็อก (ระบบไม่ปล่อยคิวที่รับเงินแล้ว): บอกมัดจำส่วนที่เหลือ ไม่บอกเวลาที่ผ่านไปแล้ว', async () => {
    const html = portal({ status: 'hold', hold_until: past,
      money: { paid: 5000, due: 40000, deposit_met: false, deposit_due: 8500 } })
    t.ok(html.includes('ชำระมัดจำส่วนที่เหลือ'), 'มัดจำส่วนที่เหลือ')
    t.ok(!html.includes('ร้านล็อกคิวไว้ถึง'), 'เวลาล็อกผ่านไปแล้ว ห้ามบอกว่าล็อกไว้ถึงเวลานั้น')
    t.ok(html.includes('ร้านยังล็อกคิวไว้ให้ (ได้รับเงินแล้ว'), 'บอกว่ายังล็อกคิวไว้เพราะรับเงินแล้ว')
  })

  await t.test('R2-C30 สอบถาม + มัดจำครบแล้ว: ไม่ขอให้ชำระมัดจำอีก · สอบถามปกติยังเหมือนเดิม', async () => {
    const paid = portal({ status: 'inquiry', status_label: 'สอบถาม' })
    t.ok(paid.includes('ร้านได้รับมัดจำแล้ว — รอร้านยืนยันคิว'), 'มัดจำครบ')
    t.ok(!paid.includes('ชำระมัดจำ'), 'ห้ามขอมัดจำซ้ำ')
    const plain = portal({ status: 'inquiry', money: { paid: 0, due: 45000, deposit_met: false, deposit_due: 13500 } })
    t.ok(plain.includes('ยังไม่ได้ล็อกคิว ติดต่อร้านเพื่อยืนยันวันและชำระมัดจำ'), 'ข้อความเดิม')
  })

  await t.test('R2-C30 ล็อกคิว งานไม่ต้องมัดจำ (ตั้งราคาแล้ว มัดจำ ฿0): ไม่ขึ้นรอชำระมัดจำ · ชิปหัว = ล็อกคิว', async () => {
    const html = portal({ status: 'hold', status_label: HOLD_LABEL, hold_until: future,
      money: { paid: 0, due: 45000, deposit_required: 0, deposit_met: true, deposit_due: 0 } })
    t.ok(html.includes('งานนี้ไม่ต้องชำระมัดจำ'), 'บอกว่าไม่ต้องมัดจำ')
    t.ok(!html.includes('รอชำระมัดจำ'), 'ห้ามขึ้นรอชำระมัดจำ')
    t.ok(html.includes('ร้านล็อกคิวไว้ถึง'), 'ยังไม่จ่ายและยังไม่หมดเวลา = บอกเวลาล็อก')
    t.eq(headChip(html), 'ล็อกคิว', 'ชิปหัวไม่ขึ้น "รอมัดจำ"')
  })

  await t.test('R2-C30 ยืนยันแล้วแต่มัดจำยังค้าง (ยืนยันก่อนได้เงิน): บอกงวดที่ค้างก่อนยอดคงเหลือ', async () => {
    const html = portal({
      money: { paid: 0, due: 45000, deposit_met: false, deposit_due: 13500 },
      installments: [
        { label: 'มัดจำ', due_date: '2026-12-10', amount: 13500, paid_amount: 0, amount_remaining: 13500, status: 'overdue', overdue: true },
        { label: 'ยอดคงเหลือ', due_date: EVENT, amount: 31500, paid_amount: 0, amount_remaining: 31500, status: 'upcoming', overdue: false },
      ],
      next_due: { seq: 1, label: 'มัดจำ', due_date: '2026-12-10', amount: 13500, overdue: true },
    })
    t.ok(html.includes('ยืนยันคิวงานเรียบร้อย'), 'หัวข้อเดิม')
    t.ok(html.includes('มัดจำ ฿13,500 เลยกำหนดชำระตั้งแต่') || html.includes('มัดจำ 13,500 เลยกำหนดชำระตั้งแต่'), 'บอกงวดที่เลยกำหนด')
    // บรรทัดยอดค้าง = ยอดรวม (รวมงวดข้างต้น) ไม่ใช่ "ยอดคงเหลือ" อีกก้อน (ตารางงวดใช้ "ยอดคงเหลือ" กับงวดสุดท้าย ฿31,500)
    t.ok(html.includes(`ยอดค้างทั้งหมด ${fmt.baht(45000)} (รวมมัดจำข้างต้นแล้ว) ชำระครบภายใน`), 'บอกว่าเป็นยอดรวม ชำระครบภายในวันสุดท้าย')
    t.ok(!html.includes(`ยอดคงเหลือ ${fmt.baht(45000)}`), 'ห้ามเรียกยอดรวมว่า "ยอดคงเหลือ" ซ้อนกับงวดสุดท้าย')
    const normal = portal({})
    t.ok(normal.includes('ยืนยันคิวงานเรียบร้อย') && normal.includes(`ยอดคงเหลือ ${fmt.baht(31500)} ชำระภายใน`), 'งานปกติยังบอกยอดคงเหลือแบบเดิม')
    t.ok(!normal.includes('เลยกำหนดชำระตั้งแต่') && !normal.includes('ยอดค้างทั้งหมด'), 'งานปกติไม่มีบรรทัดงวดค้าง')
  })

  // ---------------- R2-L7 รายละเอียดแพ็กเกจ ----------------
  await t.test('R2-L7 รายละเอียดแพ็กเกจ: อ่านจากฐานข้อมูล (ตัดช่องว่างหัวท้าย) · แสดงในการ์ดแพ็กเกจ · ไม่มี = ไม่แสดง', async () => {
    const desc = '-ถ่ายภาพ 6 ชม.\n-ช่างภาพ 2 คน'
    t.eq(wed.parseWedPublicBooking(rawPublic({ package_description: `\n${desc}\n ` })).package_description, desc)
    t.eq(wed.parseWedPublicBooking(rawPublic({ package_description: '   ' })).package_description, null)
    t.eq(wed.parseWedPublicBooking(rawPublic({})).package_description, null, 'ฐานข้อมูลยังไม่รัน fix-30 = null')
    const html = portal({ package_description: desc })
    t.ok(html.includes('-ถ่ายภาพ 6 ชม.') && html.includes('whitespace-pre-line'), 'แสดงรายละเอียดแบบขึ้นบรรทัด')
    t.ok(!portal({}).includes('whitespace-pre-line break-words text-sm text-gray-700'), 'ไม่มีรายละเอียด = ไม่มีกล่อง')
  })

  // ---------------- R2-L6 กันปีผิด ----------------
  await t.test('R2-L6 wedDueDateProblem: ปี พ.ศ. / เก่ากว่า 2 ปี / เกิน 4 ปี → ข้อความบอกปี ค.ศ. · ขอบช่วงผ่าน', async () => {
    t.eq(wed.wedDueDateProblem('2027-01-10', TODAY), null)
    t.eq(wed.wedDueDateProblem('2024-12-12', TODAY), null, 'ย้อนหลัง 730 วันพอดี')
    t.eq(wed.wedDueDateProblem('2031-01-20', TODAY), null, 'ล่วงหน้า 1500 วันพอดี')
    const be = wed.wedDueDateProblem('2570-01-10', TODAY)
    t.eq(be, 'ล่วงหน้าได้ไม่เกิน 4 ปี — ตรวจปีที่กรอก (ใช้ปี ค.ศ. เช่น 2026 ไม่ใช่ พ.ศ. 2569)')
    const old = wed.wedDueDateProblem('2020-01-10', TODAY)
    t.eq(old, 'ย้อนหลังได้ไม่เกิน 2 ปี — ตรวจปีที่กรอก (ใช้ปี ค.ศ. เช่น 2026 ไม่ใช่ พ.ศ. 2569)')
    t.ok(wed.wedDueDateProblem('2024-12-11', TODAY) !== null && wed.wedDueDateProblem('2031-01-21', TODAY) !== null, 'เลยขอบ 1 วัน')
    t.eq(wed.wedDueDateProblem('', TODAY), null)
  })

  await t.test('R2-L6 รายการส่งงาน (กระดาน): กำหนดส่งปีผิดขึ้นข้อความ · วันเดิมไม่ตรวจ · ไม่ส่ง today = ไม่ตรวจช่วง', async () => {
    const f = { name: 'ภาพตกแต่ง', qty: '1', unit: 'ภาพ', due_date: '2570-01-10', status: 'pending', link_url: '', note: '', editor_crew_id: '' }
    const e = board.validateDeliverable(f, { today: TODAY, original: '2027-01-10' })
    t.ok(e.due_date && e.due_date.startsWith('กำหนดส่งล่วงหน้าได้ไม่เกิน 4 ปี'), `ข้อความ: ${e.due_date}`)
    t.eq(board.validateDeliverable(f, { today: TODAY, original: '2570-01-10' }).due_date, undefined, 'วันเดิมที่ผิดอยู่แล้ว ไม่ตรวจ')
    t.eq(board.validateDeliverable({ ...f, due_date: '2027-02-01' }, { today: TODAY, original: null }).due_date, undefined)
    t.eq(board.validateDeliverable({ ...f, due_date: '' }, { today: TODAY, original: null }).due_date, undefined)
    t.eq(board.validateDeliverable({ ...f, due_date: '2027-02-31' }, { today: TODAY, original: null }).due_date, 'วันที่ไม่ถูกต้อง')
  })

  await t.test('R2-L6 ฟอร์มจอง: วันชำระยอดคงเหลือ (กำหนดเอง) ปี พ.ศ. → ขึ้นข้อความ · วันเดิมไม่ตรวจ', async () => {
    const base = bf.emptyDraft(24, EVENT)
    const ctx = { mode: 'edit', planOpen: true, today: TODAY, requireDates: false, manager: true }
    const bad = bf.checkCore({ ...base, balanceDueOverride: '2570-03-10' }, ctx)
    t.ok((bad.money.balanceDueOverride ?? '').startsWith('วันชำระยอดคงเหลือล่วงหน้าได้ไม่เกิน 4 ปี'), `ข้อความ: ${bad.money.balanceDueOverride}`)
    t.eq(bf.checkCore({ ...base, balanceDueOverride: '2570-03-10' }, { ...ctx, originalBalanceDueOverride: '2570-03-10' }).money.balanceDueOverride, undefined)
    t.eq(bf.checkCore({ ...base, balanceDueOverride: '2027-03-10' }, ctx).money.balanceDueOverride, undefined)
  })

  await t.test('R2-L6 หน้าจองานรายการส่งงาน/งวดชำระ: ใช้ wedDueDateProblem และข้ามวันที่เดิม (ตรวจโค้ด)', async () => {
    const dd = t.readText('components/wedding/booking/DeliverableDialog.tsx')
    t.ok(dd.includes('wedDueDateProblem(due, bangkokTodayKey())') && dd.includes("due !== (item?.due_date ?? '')"), 'DeliverableDialog งาน')
    const inst = t.readText('components/wedding/booking/InstallmentsDialog.tsx')
    t.ok(inst.includes('wedDueDateProblem') && inst.includes('knownDues'), 'InstallmentsDialog')
    const bd = t.readText('components/wedding/deliverables/DeliverableDialog.tsx')
    t.ok(bd.includes('original: item.due_date'), 'DeliverableDialog กระดาน')
  })

  // ---------------- R2-L14 กระดานงานตัดต่อ ----------------
  await t.test('R2-L14 compareBoardItems: ยังไม่ส่งก่อน (กำหนดส่งใกล้สุดก่อน) · ส่งแล้วเรียงส่งล่าสุดก่อน', async () => {
    const it = (no, status, due, at, sort = 1) => ({ booking_no: no, status, due_date: due, delivered_at: at, sort_order: sort })
    const items = [
      it('WD-1', 'delivered', '2026-10-01', '2026-10-02T03:00:00Z'),
      it('WD-2', 'pending', null, null),
      it('WD-3', 'delivered', '2026-08-01', '2026-12-11T03:00:00Z'),
      it('WD-4', 'editing', '2026-12-20', null),
      it('WD-5', 'review', '2026-12-15', null),
      it('WD-6', 'delivered', '2026-09-01', null),
    ]
    t.eq([...items].sort(wed.compareBoardItems).map((x) => x.booking_no), ['WD-5', 'WD-4', 'WD-2', 'WD-3', 'WD-1', 'WD-6'])
    const parsed = wed.parseDeliverablesBoard(items.map((x, i) => ({ ...x, id: `d-${i}`, booking_id: `b-${i}`, name: 'งาน', qty: 1,
      couple_names: 'คู่สมมติ', booking_status: 'confirmed', overdue: false })))
    t.eq(parsed.map((x) => x.booking_no), ['WD-5', 'WD-4', 'WD-2', 'WD-3', 'WD-1', 'WD-6'], 'โหลดจากฐานข้อมูลเดิมก็เรียงแบบใหม่')
  })

  await t.test('R2-L14 ข้อความเพดาน 1,000 รายการตามมุมมอง', async () => {
    t.ok(board.boardLimitNote('delivered', '1,000').includes('รายการที่ส่งล่าสุด'))
    t.ok(board.boardLimitNote('all', '1,000').includes('งานที่ยังไม่ส่งขึ้นก่อน'))
    t.ok(board.boardLimitNote('open', '1,000').includes('รายการแรกตามกำหนดส่ง'))
    const client = t.readText('components/wedding/deliverables/DeliverablesBoardClient.tsx')
    t.ok(client.includes('compareBoardItems') && client.includes('boardLimitNote('), 'กระดานใช้ลำดับ/ข้อความใหม่')
  })

  // ---------------- R2-L10/L11 ลูกค้า ----------------
  await t.test('R2-L10 dupPhonesToCheck: ตรวจทั้งเบอร์หลักและเบอร์สำรอง · ไม่ซ้ำกัน · แก้ไขไม่เตือนเบอร์ของตัวเอง', async () => {
    t.eq(cm.dupPhonesToCheck({ phone: '081-111-2222', phone2: '02-333-4444' }, null), ['0811112222', '023334444'])
    t.eq(cm.dupPhonesToCheck({ phone: '081-111-2222', phone2: '0811112222' }, null), ['0811112222'])
    t.eq(cm.dupPhonesToCheck({ phone: '1234', phone2: '' }, null), [], 'สั้นเกิน = ไม่ตรวจ')
    t.eq(cm.dupPhonesToCheck({ phone: '081-111-2222', phone2: '089-999-0000' }, { phone: '0899990000', phone2: '0811112222' }), [],
      'สลับเบอร์หลัก/สำรองของตัวเอง = ไม่เตือน')
    t.eq(cm.dupPhonesToCheck({ phone: '081-111-2222', phone2: '089-555-6666' }, { phone: '0811112222', phone2: null }), ['0895556666'])
  })

  await t.test('R2-L10 เบอร์ซ้ำแยกตามช่อง: ซ้ำที่เบอร์สำรอง → เตือนใต้เบอร์สำรอง (ไม่ใช่เบอร์หลัก) · ข้ามตัวเอง · ไม่ขึ้นซ้ำในช่องเดียว', async () => {
    const checks = cm.dupPhoneChecks({ phone: '089-999-9999', phone2: '081-234-5678' }, null)
    t.eq(checks, [{ field: 'phone', digits: '0899999999' }, { field: 'phone2', digits: '0812345678' }])
    t.eq(cm.dupPhoneChecks({ phone: '081-111-2222', phone2: '0811112222' }, null), [{ field: 'phone', digits: '0811112222' }],
      'เบอร์สำรองเหมือนเบอร์หลัก = ตรวจครั้งเดียวในช่องเบอร์หลัก')
    t.eq(cm.dupPhoneChecks({ phone: '081-111-2222', phone2: '089-555-6666' }, { phone: '0811112222', phone2: null }),
      [{ field: 'phone2', digits: '0895556666' }], 'แก้ไข: เบอร์หลักของตัวเองไม่ตรวจ เบอร์สำรองใหม่ยังเป็นช่องเบอร์สำรอง')
    const other = { id: 'c-other', name: 'คุณสมมติ ข' }
    const byField = cm.dupHitsByField(checks, [[], [other]], [null, undefined])
    t.eq(byField, { phone: [], phone2: [{ id: 'c-other', name: 'คุณสมมติ ข' }] }, 'เบอร์สำรองซ้ำ → ขึ้นใต้เบอร์สำรองเท่านั้น')
    const self = { id: 'C-SELF', name: 'คุณสมมติ ก' }
    t.eq(cm.dupHitsByField(checks, [[self, other, other], [other]], ['c-self']),
      { phone: [{ id: 'c-other', name: 'คุณสมมติ ข' }], phone2: [{ id: 'c-other', name: 'คุณสมมติ ข' }] },
      'ข้ามลูกค้าที่กำลังแก้ (ไม่สนตัวพิมพ์) · คนเดียวไม่ขึ้นซ้ำในช่องเดียว · ตรงทั้ง 2 เบอร์ขึ้นทั้ง 2 ช่อง')
    t.eq(cm.dupHitsByField([], [], []), { phone: [], phone2: [] })
    // ผลมาช้า: เบอร์สำรองถูกแก้ระหว่างรอ → ทิ้งผลของเบอร์สำรอง (ค่าเก่า) แต่เบอร์หลักยังเตือน
    t.eq(cm.dupHitsByField(checks, [[other], [other]], [], { phone: '089-999-9999', phone2: '081-234-567' }),
      { phone: [{ id: 'c-other', name: 'คุณสมมติ ข' }], phone2: [] }, 'ช่องที่ถูกแก้ระหว่างรอผลไม่เตือน')
    t.eq(cm.dupHitsByField(checks, [[other], [other]], [], { phone: '0899999999', phone2: '081 234 5678' }),
      { phone: [{ id: 'c-other', name: 'คุณสมมติ ข' }], phone2: [{ id: 'c-other', name: 'คุณสมมติ ข' }] }, 'รูปแบบต่างแต่เลขเดิม = ยังเตือน')
  })

  await t.test('R2-L11 lineHref: บัญชีทางการ (@id) ไม่มี ~ · บัญชีส่วนตัวเหมือนเดิม', async () => {
    t.eq(cm.lineHref('@shoptest'), 'https://line.me/R/ti/p/%40shoptest')
    t.eq(cm.lineHref(' mewtest '), 'https://line.me/R/ti/p/~mewtest')
    t.eq(cm.lineHref(''), '')
    t.eq(cm.lineHref(null), '')
  })

  await t.test('R2-L8/L9 ฟอร์มลูกค้า: ล็อกหลังบันทึกใหม่ · ได้ลูกค้าเดิมที่ค่าไม่ตรง → แก้ไข (ตรวจโค้ด)', async () => {
    const src = t.readText('components/wedding/customers/CustomerForm.tsx')
    t.ok(src.includes('doneRef.current') && src.includes('disabled={busy || !!done}'), 'ล็อกปุ่มหลังบันทึกใหม่')
    t.ok(src.includes('adopt(') && src.includes('matchesPayload') && src.includes('ALREADY_DIFFERENT_MSG'), 'กดครั้งก่อนบันทึกแล้วแต่ค่าไม่ตรง → แก้ไข')
    t.ok(src.includes("onBlur: () => void checkDuplicatePhone()") && src.includes('dupPhoneChecks('), 'ตรวจเบอร์สำรองด้วย')
    t.ok(src.includes("dupWarning('phone')") && src.includes("after: dupWarning('phone2')") && src.includes("hint: dups.phone2.length > 0 ? dupId('phone2')"),
      'คำเตือนเบอร์ซ้ำขึ้นใต้ช่องที่ซ้ำ + aria-describedby ของช่องนั้น')
    t.ok(!src.includes('`${uid}-dups`'), 'ไม่มีคำเตือนรวมก้อนเดียวใต้เบอร์หลักแล้ว')
    t.ok(cm.ALREADY_DIFFERENT_MSG.includes('กดบันทึกอีกครั้ง'), 'ข้อความ')
  })

  // ---------------- R2-L12 ค้นลูกค้าด้วยไอจีแบบมี @ ----------------
  await t.test('R2-L12 customerOrFilter: ตัด @ หน้าไอจี/LINE · เบอร์/ชื่อเหมือนเดิม', async () => {
    t.eq(search.customerOrFilter('@mew.test'),
      'name.ilike.%mew.test%,partner_name.ilike.%mew.test%,line_id.ilike.%mew.test%,instagram.ilike.%mew.test%')
    t.eq(search.customerOrFilter('@'), null)
    t.eq(search.customerOrFilter('ใจดี'), 'name.ilike.%ใจดี%,partner_name.ilike.%ใจดี%,line_id.ilike.%ใจดี%,instagram.ilike.%ใจดี%')
    t.ok(String(search.customerOrFilter('081-234-5678')).startsWith('phone.ilike.%0812345678%'))
  })

  // ---------------- R2-L13 ประวัติเลื่อนกำหนดส่งอัตโนมัติ ----------------
  await t.test('R2-L13 describeLog deliverables_shift: ภาษาไทย + จำนวน/วัน/วันงานเดิม→ใหม่', async () => {
    const fmtDay = (k) => `[${k}]`
    const v = logs.describeLog({ id: 'l1', action: 'deliverables_shift', detail: { from: '2027-01-10', to: '2027-01-17', days: 7, items: 2 },
      created_at: '2026-12-12T03:00:00Z', actor_name: null }, (n) => String(n), fmtDay, (s) => s)
    t.eq(v.label, 'เลื่อนกำหนดส่งงานตามวันงานใหม่ (อัตโนมัติ)')
    t.eq(v.lines, ['กำหนดส่ง 2 รายการที่ยังไม่ส่ง เลื่อนออกไป 7 วัน', 'วันงานวันสุดท้าย [2027-01-10] → [2027-01-17]'])
    const back = logs.describeLog({ id: 'l2', action: 'deliverables_shift', detail: { from: '2027-01-17', to: '2027-01-10', days: -7, items: 1 },
      created_at: '2026-12-12T03:00:00Z', actor_name: null }, (n) => String(n), fmtDay, (s) => s)
    t.eq(back.lines[0], 'กำหนดส่ง 1 รายการที่ยังไม่ส่ง เลื่อนเร็วขึ้น 7 วัน')
  })
}
