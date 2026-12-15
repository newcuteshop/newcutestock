// ===== แท็บ "วางแผนงาน" › งบ & การจ่ายเงิน (UI ส่วนที่ 1) =====
// - ช่องเงิน: ทศนิยมเกิน 2 ตำแหน่ง = แจ้ง ไม่ปัด ; ยอดรายการจ่ายต้อง > 0 ; % 0–100 ; จำนวนเต็ม
// - ตัวกรองรายการจ่าย / แถบงบ / ข้อความ "ต่าง"
// - CSV: รายการที่ยกเลิก ยอดย้ายไปคอลัมน์สุดท้าย → รวมคอลัมน์ยอดเงิน = ใช้จริง ; สรุปตามหมวด = ตัวเลขจาก summary ตรงๆ
// - เอกสาร A4: ตัวเลขทุกช่องมาจาก summary (ไม่รวมเอง) ; ไม่มีสิทธิ์ยอดเงิน = ไม่มีตัวเลข
// - ฟอร์มรายการจ่าย / ตั้งงบรายหมวด / ประวัติ / จัดการหมวด (ฟังก์ชันล้วน)
// ไม่แตะเน็ต/ฐานข้อมูล — ชื่อสมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import * as H from './lib/hook-harness.mjs'

installTsxHooks()

export default async function (t) {
  const C = await t.load('components/seating/plan/contract.ts')
  const B = await t.load('components/seating/plan/budget/budgetUi.ts')
  const V = await t.load('components/seating/plan/budget/budgetCsv.ts')
  const D = await t.load('components/seating/plan/budget/BudgetSummaryDoc.tsx')
  const HD = await t.load('components/seating/plan/budget/PlanHistoryDialog.tsx')
  const CB = await t.load('components/seating/plan/budget/CategoryBudgetsDialog.tsx')
  const CM = await t.load('components/seating/plan/budget/CategoryManagerDialog.tsx')
  const PD = await t.load('components/seating/plan/budget/PaymentDialog.tsx')

  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const h = React.createElement
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

  const cat = (id, o = {}) => ({ id, name: `หมวดทดสอบ ${id}`, sort: 10, hidden: false, seed_key: null, budget_mode: 'none', budget_percent: null, budget_amount: null, updated_at: '2027-01-01T00:00:00Z', ...o })
  const pay = (id, o = {}) => ({
    id, title: `รายการทดสอบ ${id}`, vendor_id: null, vendor_name: null, category_id: null, amount: 1000, due_date: null, paid: false,
    paid_date: null, paid_method: null, note: null, slip_path: null, receipt_path: null, state: 'nodue', days: null, cancelled: false,
    cancelled_at: null, cancelled_by_name: null, cancel_reason: null, created_at: '2027-01-01T00:00:00Z', created_by_name: null,
    updated_at: '2027-01-01T00:00:00Z', updated_by_name: null, ...o,
  })
  const vendor = (id, o = {}) => ({
    id, name: `ร้านสมมุติ ${id}`, contact_name: null, category_id: null, status: 'contacted', address: null, phone: null, website: null,
    line_id: null, capacity: null, price: null, note: null, sort: 10, payments_count: null, updated_at: '2027-01-01T00:00:00Z', updated_by_name: null, ...o,
  })

  // ---------------------------------------------------------------------------
  // ช่องกรอก
  // ---------------------------------------------------------------------------
  await t.test('readPlanMoney: รับรูปแบบที่พิมพ์ได้ / ทศนิยมเกิน 2 ตำแหน่ง = แจ้ง ไม่ปัด', async () => {
    const r = (s, o) => B.readPlanMoney(s, { label: 'ยอดเงิน', ...o })
    t.eq(r('1,234.50').value, 1234.5)
    t.eq(r('฿1,000').value, 1000)
    t.eq(r('๑๐๐๐').value, 1000, 'เลขไทย')
    t.eq(r('1.500').value, 1.5, 'ศูนย์ท้ายไม่นับเป็นทศนิยมเกิน')
    t.eq(r('').empty, true)
    t.eq(r('').value, null)
    t.eq(r('1.005').value, null)
    t.ok(r('1.005').error.includes(B.PLAN_DECIMALS_MSG), 'ทศนิยม 3 ตำแหน่ง = แจ้ง')
    t.ok(r('abc').error, 'ไม่ใช่ตัวเลข')
    t.ok(r('-5').error, 'ติดลบ')
    t.eq(r('0').value, 0, 'ศูนย์ได้ (งบ)')
    t.ok(r('0', { zero: 'deny' }).error.includes('ต้องมากกว่า 0'), 'ยอดรายการจ่ายต้อง > 0')
    t.ok(r('100000000.01').error, 'เกินเพดาน')
    t.eq(r('100000000').value, 100000000)
    // พิมพ์ตอนแป้นเป็นภาษาไทย ('ใ' = จุด) — อ่านได้เหมือนช่องเงินอื่นของแอป แต่ทศนิยมเกิน 2 ตำแหน่งต้องแจ้ง ไม่ปัดเงียบๆ
    t.eq(r('1ใ5').value, 1.5, 'แป้นไทย: 1ใ5 = 1.5')
    t.eq(r('1ใ50').value, 1.5)
    t.eq(r('1ใ005').value, null, 'แป้นไทย: 1ใ005 ต้องไม่กลายเป็น 1.01')
    t.ok((r('1ใ005').error || '').includes(B.PLAN_DECIMALS_MSG), 'แป้นไทย: ทศนิยม 3 ตำแหน่ง = แจ้ง')
    t.ok((r('๑ใ๐๐๕').error || '').includes(B.PLAN_DECIMALS_MSG), 'เลขไทย + แป้นไทย')
    t.eq(r('1,200.-').value, 1200, '100.- แบบเขียนราคาไทย')
    t.eq(r(' 1 234.50 บาท ').value, 1234.5, 'ช่องว่าง/หน่วย')
    t.eq(B.planMoneyPlainText('1ใ005'), '1.005', 'ข้อความก่อนปัด')
    t.eq(B.planMoneyPlainText('฿๑,๒๐๐'), '1200')
    t.eq(B.planMoneyPlainText('abc'), null)
    // ทุกค่าที่อ่านได้ = ค่าที่พิมพ์จริง (ไม่มีการปัด) ; ทศนิยม 3 ตำแหน่งขึ้นไปทุกแบบ = แจ้ง
    for (const s of ['0.001', '12.345', '1.0001', '99.999', '5ใ125', '1,000.555']) {
      t.eq(r(s).value, null, `"${s}" ไม่ปัด`)
      t.ok((r(s).error || '').includes(B.PLAN_DECIMALS_MSG), `"${s}" แจ้งทศนิยม`)
    }
  })

  await t.test('readPercent / readCount / moneyInputText / cleanText', async () => {
    t.eq(B.readPercent('12.5').value, 12.5)
    t.eq(B.readPercent('12.5%').value, 12.5)
    t.eq(B.readPercent('๑๐').value, 10)
    t.eq(B.readPercent('').empty, true)
    t.ok(B.readPercent('100.01').error, 'เกิน 100')
    t.ok(B.readPercent('-1').error, 'ติดลบ')
    t.ok(B.readPercent('33.333').error, 'ทศนิยมเกิน 2 ตำแหน่ง')
    t.eq(B.readPercent('100').value, 100)
    t.eq(B.readCount('1,200', 'โควตา', 0, 100000).value, 1200)
    t.ok(B.readCount('1.5', 'โควตา', 0, 100000).error)
    t.ok(B.readCount('100001', 'โควตา', 0, 100000).error)
    t.eq(B.moneyInputText(1234.5), '1234.50')
    t.eq(B.moneyInputText(1000), '1000')
    t.eq(B.moneyInputText(null), '')
    t.eq(B.cleanText('  '), null)
    t.eq(B.cleanText(' ก '), 'ก')
  })

  // ---------------------------------------------------------------------------
  // ตัวกรองรายการจ่าย / แถบงบ
  // ---------------------------------------------------------------------------
  const list = [
    pay('a', { state: 'overdue', due_date: '2027-01-01', category_id: 'c1', vendor_name: 'ร้านดอกไม้สมมุติ' }),
    pay('b', { state: 'due', due_date: '2027-02-01', category_id: 'c1', note: 'งวดที่สอง' }),
    pay('c', { state: 'nodue', category_id: null }),
    pay('d', { state: 'paid', paid: true, paid_date: '2027-01-02', category_id: 'c2' }),
    pay('e', { state: 'cancelled', cancelled: true, cancel_reason: 'บันทึกซ้ำ', category_id: 'c2', amount: 500 }),
  ]

  await t.test('filterPayments / payFilterCounts', async () => {
    t.eq(B.payFilterCounts(list), { all: 5, unpaid: 3, overdue: 1, paid: 1, cancelled: 1 })
    const ids = o => B.filterPayments(list, { filter: 'all', category: 'all', q: '', ...o }).map(p => p.id)
    t.eq(ids({}), ['a', 'b', 'c', 'd', 'e'])
    t.eq(ids({ filter: 'unpaid' }), ['a', 'b', 'c'])
    t.eq(ids({ filter: 'overdue' }), ['a'])
    t.eq(ids({ category: 'c1' }), ['a', 'b'])
    t.eq(ids({ category: 'none' }), ['c'])
    t.eq(ids({ q: 'ดอกไม้' }), ['a'], 'ค้นจากชื่อเวนเดอร์')
    t.eq(ids({ q: 'งวดที่สอง' }), ['b'], 'ค้นจากหมายเหตุ')
    t.eq(ids({ q: '  รายการทดสอบ   E ' }), ['e'], 'ไม่สนตัวพิมพ์/ช่องว่างซ้อน')
    t.eq(ids({ filter: 'paid', category: 'c1' }), [])
  })

  await t.test('budgetBar / diffText / budgetModeText / formatPercent', async () => {
    t.eq(B.budgetBar(50, 200), { pct: 25, over: false })
    t.eq(B.budgetBar(300, 200), { pct: 100, over: true })
    t.eq(B.budgetBar(100, null), null)
    t.eq(B.budgetBar(0, 0), { pct: 0, over: false })
    t.eq(B.budgetBar(10, 0), { pct: 100, over: true })
    t.eq(B.diffText(1500), '+฿1,500')
    t.eq(B.diffText(-1500.5), '-฿1,500.50')
    t.eq(B.diffText(0), '฿0')
    t.eq(B.diffText(null), '—')
    t.eq(B.budgetModeText({ budget_mode: 'percent', budget_percent: 12.5 }), '12.5%')
    t.eq(B.budgetModeText({ budget_mode: 'amount', budget_percent: null }), 'จำนวนเงิน')
    t.eq(B.budgetModeText({ budget_mode: 'none', budget_percent: null }), '—')
    t.eq(B.formatPercent(100.5), '100.5')
  })

  await t.test('vendorChoices: จองแล้วก่อน · ไม่เลือก ซ่อน (ยกเว้นที่ผูกอยู่)', async () => {
    const vs = [vendor('v1', { status: 'booked' }), vendor('v2'), vendor('v3', { status: 'declined' }), vendor('v4', { status: 'booked' })]
    const a = B.vendorChoices(vs, null)
    t.eq(a.booked.map(v => v.id), ['v1', 'v4'])
    t.eq(a.others.map(v => v.id), ['v2'])
    t.eq(B.vendorChoices(vs, 'v3').others.map(v => v.id), ['v2', 'v3'])
  })

  // ---------------------------------------------------------------------------
  // CSV
  // ---------------------------------------------------------------------------
  const cats = [cat('c1', { name: 'หมวดสมมุติ หนึ่ง', budget_mode: 'percent', budget_percent: 12.5 }), cat('c2', { name: 'หมวดสมมุติ สอง', hidden: true, budget_mode: 'amount', budget_amount: 20000 })]
  const money = {
    budget_total: 100000, budgeted: 32500, unallocated: 67500, percent_total: 12.5,
    total: { budget: 32500, actual: 4000, diff: -28500, paid: 1000, unpaid: 3000, overdue: 1000 },
    remaining: 96000, unpaid_count: 3, overdue_count: 1, cancelled_count: 1,
    by_category: [
      { category_id: 'c1', budget: 12500, actual: 2000, diff: -10500, paid: 0, unpaid: 2000, overdue: 1000, count: 2 },
      { category_id: 'c2', budget: 20000, actual: 1000, diff: -19000, paid: 1000, unpaid: 0, overdue: 0, count: 1 },
      { category_id: null, budget: null, actual: 1000, diff: null, paid: 0, unpaid: 1000, overdue: 0, count: 1 },
    ],
    alerts: [], alerts_total: 3, envelope: { count: 4, sum: 6000.5, net: 2000.5 },
  }

  await t.test('CSV รายการจ่าย: ยกเลิก = ยอดย้ายไปคอลัมน์สุดท้าย ; รวมคอลัมน์ยอดเงิน = ใช้จริง', async () => {
    const rows = V.planPaymentCsvRows(list, cats)
    t.eq(rows.length, 6)
    t.eq(rows[0], V.PLAN_PAY_CSV_HEAD)
    t.eq(rows[0].length, 15)
    t.ok(rows.every(r => r.length === 15), 'ทุกแถว 15 คอลัมน์')
    const amountCol = rows[0].indexOf('ยอดเงิน (บาท)')
    const sum = rows.slice(1).reduce((s, r) => s + (r[amountCol] === '' ? 0 : Number(r[amountCol])), 0)
    t.eq(sum, 4000, 'รวมคอลัมน์ยอดเงิน = ใช้จริง (ไม่นับที่ยกเลิก)')
    const e = rows[5]
    t.eq(e[amountCol], '')
    t.eq(e[14], '500.00')
    t.eq(e[13], 'บันทึกซ้ำ')
    t.eq(e[5], C.PLAN_PAY_STATE_LABEL.cancelled)
    t.eq(rows[1][1], 'หมวดสมมุติ หนึ่ง')
    t.eq(rows[1][2], 'ร้านดอกไม้สมมุติ')
    t.eq(rows[3][1], 'ไม่ระบุหมวด')
    t.eq(rows[1][3], '1000.00')
    t.ok(/^\d{2}\/\d{2}\/25\d{2}$/.test(rows[1][4]), `วันที่ พ.ศ. (${rows[1][4]})`)
  })

  await t.test('CSV สรุปตามหมวด: ตัวเลขจาก summary ตรงๆ + แถวรวม/งบตั้งต้น/คงเหลือ', async () => {
    const rows = V.planBudgetCsvRows(money, cats)
    t.eq(rows[0], V.PLAN_BUDGET_CSV_HEAD)
    t.eq(rows.length, 1 + 3 + 3)
    t.eq(rows[1], ['หมวดสมมุติ หนึ่ง', '', C.PLAN_BUDGET_MODE_LABEL.percent, '12.5', '12500.00', '2000.00', '-10500.00', '0.00', '2000.00', '1000.00', 2])
    t.eq(rows[2][1], 'ซ่อน')
    t.eq(rows[3][0], 'ไม่ระบุหมวด')
    t.eq(rows[3][4], '', 'ไม่ได้ตั้งงบ = ว่าง')
    t.eq(rows[4], ['รวม', '', '', '12.5', '32500.00', '4000.00', '-28500.00', '1000.00', '3000.00', '1000.00', 4])
    t.eq(rows[5][4], '100000.00')
    t.eq(rows[6][4], '96000.00')
  })

  // ---------------------------------------------------------------------------
  // เอกสาร A4
  // ---------------------------------------------------------------------------
  await t.test('เอกสารสรุปงบ: ตัวเลขจาก summary / ยังไม่จ่ายเรียงถูก / ไม่มีสิทธิ์ = ไม่มีตัวเลข', async () => {
    const event = { name1: 'ทดสอบ ก', name2: 'ทดสอบ ข', event_date: '2027-06-01' }
    const props = { event, money, categories: cats, payments: list, today: '2027-01-10', includePayments: true, showEnvelope: true, printedAt: new Date('2027-01-10T03:00:00Z') }
    const out = text(renderToStaticMarkup(h(D.default, props)))
    t.ok(out.includes('สรุปงบประมาณงานแต่ง'), 'หัวเอกสาร')
    for (const s of ['฿100,000', '฿32,500', '฿4,000', '฿96,000', '฿6,000.50', '฿2,000.50', 'หมวดสมมุติ หนึ่ง', 'เลยกำหนด 9 วัน']) t.ok(out.includes(s), `มี ${s}`)
    t.eq(D.unpaidForDoc(list).map(p => p.id), ['a', 'b', 'c'])
    const out2 = text(renderToStaticMarkup(h(D.default, { ...props, includePayments: false, showEnvelope: false })))
    t.ok(!out2.includes('฿6,000.50'), 'ไม่แสดงยอดซองเมื่อไม่เลือก')
    const out3 = text(renderToStaticMarkup(h(D.default, { ...props, money: null })))
    t.ok(out3.includes(C.PLAN_NO_MONEY_MSG))
    t.ok(!/฿/.test(out3), 'ไม่มีตัวเลขเงิน')
    const src = t.readText('components/seating/plan/budget/BudgetSummaryDoc.tsx')
    t.ok(!/\.reduce\(/.test(src), 'เอกสารไม่รวมยอดเอง')
  })

  // ---------------------------------------------------------------------------
  // ตั้งงบรายหมวด
  // ---------------------------------------------------------------------------
  await t.test('readBudgetDraft: ส่งเฉพาะหมวดที่เปลี่ยน + ตัวอย่างงบ', async () => {
    const c1 = cat('c1', { budget_mode: 'percent', budget_percent: 12.5 })
    t.eq(CB.readBudgetDraft(c1, { mode: 'percent', percent: '12.5', amount: '' }, 300000), { item: null, error: null, preview: 37500, percent: 12.5 }, 'ไม่เปลี่ยน')
    t.eq(CB.readBudgetDraft(c1, { mode: 'percent', percent: '10', amount: '' }, 300000).item, { id: 'c1', updated_at: c1.updated_at, mode: 'percent', percent: 10 })
    t.eq(CB.readBudgetDraft(c1, { mode: 'amount', percent: '', amount: '5,000' }, 300000).item, { id: 'c1', updated_at: c1.updated_at, mode: 'amount', amount: 5000 })
    t.eq(CB.readBudgetDraft(c1, { mode: 'none', percent: '', amount: '' }, 300000).item, { id: 'c1', updated_at: c1.updated_at, mode: 'none' })
    t.eq(CB.readBudgetDraft(cat('c3'), { mode: 'none', percent: '', amount: '' }, 300000).item, null)
    t.ok(CB.readBudgetDraft(c1, { mode: 'percent', percent: '', amount: '' }, 300000).error, 'เลือก % แต่ไม่ใส่')
    t.ok(CB.readBudgetDraft(c1, { mode: 'amount', percent: '', amount: '1.005' }, 300000).error, 'ทศนิยมเกิน')
    t.eq(CB.readBudgetDraft(c1, { mode: 'percent', percent: '20', amount: '' }, null).preview, null, 'ยังไม่ตั้งงบรวม = ไม่มีตัวอย่าง')
  })

  // ---------------------------------------------------------------------------
  // ฟอร์มรายการจ่าย
  // ---------------------------------------------------------------------------
  await t.test('paymentPatch: สร้างใหม่ / แก้เฉพาะช่องที่เปลี่ยน / ตรวจช่อง', async () => {
    const today = '2027-01-10'
    const blank = PD.paymentFormOf(null, today)
    t.eq(blank.paidDate, today)
    t.ok('error' in PD.paymentPatch(blank, null, today), 'ไม่มีชื่อ')
    t.ok('error' in PD.paymentPatch({ ...blank, title: 'มัดจำทดสอบ', amount: '0' }, null, today), 'ยอด 0')
    t.ok('error' in PD.paymentPatch({ ...blank, title: 'มัดจำทดสอบ', amount: '10.005' }, null, today), 'ทศนิยมเกิน')
    t.ok('error' in PD.paymentPatch({ ...blank, title: 'มัดจำทดสอบ', amount: '100', paid: true, paidDate: '2027-01-11' }, null, today), 'วันที่จ่ายเลยวันนี้')
    const created = PD.paymentPatch({ ...blank, title: ' มัดจำทดสอบ ', amount: '15,000', vendorId: 'v1', categoryId: 'c1', dueDate: '2027-02-01', note: ' ' }, null, today)
    t.eq(created, { patch: { title: 'มัดจำทดสอบ', vendor_id: 'v1', category_id: 'c1', amount: 15000, due_date: '2027-02-01', note: null, paid: false } })
    const paidNew = PD.paymentPatch({ ...blank, title: 'ค่าทดสอบ', amount: '100', paid: true, method: 'transfer' }, null, today)
    t.eq(paidNew.patch.paid_date, today)
    t.eq(paidNew.patch.paid_method, 'transfer')

    const orig = pay('p1', { title: 'มัดจำทดสอบ', amount: 15000, category_id: 'c1', due_date: '2027-02-01' })
    const f0 = PD.paymentFormOf(orig, today)
    t.eq(PD.paymentPatch(f0, orig, today), { patch: null }, 'ไม่เปลี่ยน = ไม่ส่ง')
    t.eq(PD.paymentPatch({ ...f0, amount: '15000.00' }, orig, today), { patch: null }, 'เลขเดิมต่างรูปแบบ = ไม่เปลี่ยน')
    t.eq(PD.paymentPatch({ ...f0, amount: '16000', dueDate: '' }, orig, today), { patch: { amount: 16000, due_date: null } })
    t.eq(PD.paymentPatch({ ...f0, paid: true, paidDate: '2027-01-05' }, orig, today), { patch: { paid: true, paid_date: '2027-01-05', paid_method: null } })
    const paidOrig = pay('p2', { paid: true, paid_date: '2027-01-05', paid_method: 'cash', state: 'paid' })
    const f1 = PD.paymentFormOf(paidOrig, today)
    t.eq(PD.paymentPatch({ ...f1, method: 'transfer' }, paidOrig, today), { patch: { paid: true, paid_method: 'transfer' } })
    t.eq(PD.paymentPatch({ ...f1, paid: false }, paidOrig, today), { patch: { paid: false } })
  })

  // ---------------------------------------------------------------------------
  // จัดการหมวด
  // ---------------------------------------------------------------------------
  await t.test('categoryUsage / moveId', async () => {
    const data = {
      tasks: [{ category_id: 'c1' }, { category_id: null }],
      vendors: [{ category_id: 'c1' }, { category_id: 'c2' }],
      payments: [{ category_id: 'c1' }],
    }
    t.eq(CM.categoryUsage('c1', data), { tasks: 1, vendors: 1, payments: 1, total: 3 })
    t.eq(CM.categoryUsage('c3', data).total, 0)
    t.eq(CM.moveId(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c'])
    t.eq(CM.moveId(['a', 'b', 'c'], 'b', 1), ['a', 'c', 'b'])
    t.eq(CM.moveId(['a', 'b', 'c'], 'a', -1), null)
    t.eq(CM.moveId(['a', 'b', 'c'], 'c', 1), null)
    t.eq(CM.moveId(['a'], 'x', 1), null)
  })

  // ---------------------------------------------------------------------------
  // ประวัติ
  // ---------------------------------------------------------------------------
  await t.test('historyLines: ช่องที่เปลี่ยนเป็นภาษาไทย / เงินมี ฿ / หมวด-เวนเดอร์เป็นชื่อ', async () => {
    const data = { categories: cats, vendors: [vendor('v1')] }
    const lines = HD.historyLines({ detail: { changes: { amount: [1000, 1500.5], category_id: ['c1', 'c2'], vendor_id: [null, 'v1'], paid: [false, true], due_date: [null, '2027-02-01'] } } }, data)
    t.ok(lines.includes('ยอดเงิน: ฿1,000 → ฿1,500.50'), lines.join(' | '))
    t.ok(lines.includes('หมวด: หมวดสมมุติ หนึ่ง → หมวดสมมุติ สอง'))
    t.ok(lines.includes('เวนเดอร์: ว่าง → ร้านสมมุติ v1'))
    t.ok(lines.includes('จ่ายแล้ว: ไม่ → ใช่'))
    t.ok(lines.some(l => l.startsWith('วันครบกำหนด: ว่าง → ') && /25\d{2}/.test(l)), 'วันที่ พ.ศ.')
    const b = HD.historyLines({ detail: { old: 100000, new: 150000 } }, data)
    t.eq(b, ['งบ: ฿100,000 → ฿150,000'])
    t.eq(HD.historyValue('category_id', 'gone', data), 'หมวดที่ถูกลบ')
    t.eq(HD.historyValue('note', 'ก'.repeat(100), data).length, 81, 'ข้อความยาวตัดที่ 80 ตัว')
  })

  // ---------------------------------------------------------------------------
  // รายการจ่าย: แนบรูประหว่างที่อีกรายการกำลังบันทึก = แจ้ง ไม่ทิ้งรูปเงียบๆ
  // ---------------------------------------------------------------------------
  const PL = await t.load('components/seating/plan/budget/PaymentList.tsx')
  await t.test('planRowTask: มีงานค้าง = ไม่ทำ + เรียก onBusy ; จบ/throw = ปลดล็อก', async () => {
    const gate = { current: false }
    const states = []
    let release
    const first = PL.planRowTask(gate, () => new Promise(r => { release = r }), () => states.push('busy?'), on => states.push(on))
    t.eq(gate.current, true, 'งานแรกล็อกไว้')
    let ran = false
    let told = 0
    const second = await PL.planRowTask(gate, async () => { ran = true }, () => { told++ })
    t.eq(second, false, 'งานที่สองไม่ได้ทำ')
    t.eq(ran, false)
    t.eq(told, 1, 'งานที่สองได้แจ้ง (ผู้เรียกแสดงข้อความ)')
    release()
    t.eq(await first, true)
    t.eq(gate.current, false, 'จบแล้วปลดล็อก')
    t.eq(states, [true, false])
    let threw = null
    try { await PL.planRowTask(gate, async () => { throw new Error('พลาด') }) } catch (e) { threw = e }
    t.ok(threw, 'โยน error ต่อ')
    t.eq(gate.current, false, 'throw แล้วยังปลดล็อก')
    t.eq(await PL.planRowTask(gate, async () => {}), true, 'ทำงานต่อได้')
    t.eq(PL.ROW_BUSY_ATTACH_MSG, 'รอให้รายการก่อนหน้าบันทึกเสร็จก่อน แล้วแนบรูปอีกครั้ง')
  })

  await t.test('PaymentList: แนบรูปตอนแถวอื่นกำลังบันทึก = แจ้ง ROW_BUSY_ATTACH_MSG ; ปุ่มแนบรูปกดไม่ได้ระหว่างบันทึก', async () => {
    const src = t.readText('components/seating/plan/budget/PaymentList.tsx')
    const attach = src.slice(src.indexOf('async function attach('), src.indexOf('const current = sheet'))
    t.ok(attach.includes('ROW_BUSY_ATTACH_MSG'), 'attach() ส่งตัวแจ้งเมื่อมีงานค้าง')
    t.ok(/rowTask\([^)]*\)\s*\{[\s\S]*planRowTask\(busyRef/.test(src) || src.includes('planRowTask(busyRef'), 'rowTask ใช้ planRowTask (ไม่ return เงียบๆ)')
    t.ok(!/if \(busyRef\.current \|\| locked\) return/.test(src), 'ไม่มีการทิ้งงานเงียบๆ แบบเดิม')
    t.ok(src.includes('rowBusy={rowBusy !== null}'), 'เมนูของแถวรู้ว่ามีรายการกำลังบันทึก')
    t.ok(src.includes('disabled={!canEdit || rowBusy}'), 'ปุ่มแนบรูปกดไม่ได้ระหว่างบันทึก')
  })

  // ---------------------------------------------------------------------------
  // ลิงก์รูปสลิป/ใบเสร็จ: ขอใหม่ทุก 8 นาที ระหว่างรอใช้ลิงก์เดิม ; แจ้งเปิดไม่ได้เฉพาะเมื่อไม่มีลิงก์ใช้ได้
  // ---------------------------------------------------------------------------
  const SP = await t.load('components/seating/plan/budget/useSignedProofs.ts')
  await t.test('mergeSignedProofs / planProofNextDelay', async () => {
    const now = 1_000_000_000
    const P = 'p/a.jpg'
    const old = { [P]: { url: 'https://x/old', at: now - 8 * 60_000 } }
    t.eq(SP.mergeSignedProofs(old, { [P]: { url: 'https://x/new', at: now } }, [P], now), { [P]: { url: 'https://x/new', at: now } }, 'ได้ใหม่ = ใช้ใหม่')
    const keep = SP.mergeSignedProofs(old, { [P]: { url: null, at: now } }, [P], now)
    t.eq(keep, old, 'รอบนี้พลาดแต่ลิงก์เดิมยังไม่หมดอายุ = ใช้เดิมต่อ')
    t.eq(SP.planProofNextDelay({ [P]: { url: null, at: now } }, keep, [P]), SP.PLAN_PROOF_RETRY_MS, 'ใช้ลิงก์เดิมแทนอยู่ = ลองใหม่ใน 30 วินาที')
    const expired = { [P]: { url: 'https://x/old', at: now - 11 * 60_000 } }
    const gone = SP.mergeSignedProofs(expired, { [P]: { url: null, at: now } }, [P], now)
    t.eq(gone[P].url, null, 'ลิงก์เดิมหมดอายุแล้ว + รอบนี้พลาด = เปิดไม่ได้')
    t.eq(SP.planProofNextDelay({ [P]: { url: null, at: now } }, gone, [P]), null, 'ไม่มีลิงก์ใช้ได้ = หยุด ไม่ลองวน')
    t.eq(SP.mergeSignedProofs({}, {}, [P], now)[P].url, null, 'ไม่ได้ผลของไฟล์นี้ = null')
    t.eq(SP.planProofNextDelay({ [P]: { url: 'https://x/new', at: now } }, { [P]: { url: 'https://x/new', at: now } }, [P]), C.PLAN_SIGNED_URL_REFRESH_MS, 'ได้ลิงก์ = ขอใหม่ใน 8 นาที')
    t.ok(C.PLAN_SIGNED_URL_REFRESH_MS < C.PLAN_SIGNED_URL_TTL_SEC * 1000, 'ขอใหม่ก่อนหมดอายุ')
    t.eq(SP.planProofPaths(['b', null, 'a', '', 'b', undefined]), ['a', 'b'])
  })

  H.installHookHarness()
  const SPH = await import(`${pathToFileURL(path.join(t.repo, 'components/seating/plan/budget/useSignedProofs.ts')).href}?harness`)
  const tick = () => new Promise(r => setTimeout(r, 0))
  const settle = async hk => { for (let i = 0; i < 6; i++) { await tick(); hk.flush() } }

  await t.test('useSignedPlanProofs: ขอใหม่ทุก 8 นาที — ระหว่างรอใช้ลิงก์เดิม (รูปไม่หาย) ; พลาดแต่ลิงก์เดิมใช้ได้ = ใช้ต่อ + ลองใหม่', async () => {
    await H.withDom(async dom => {
      const P = 'e1/slip.jpg'
      const calls = []
      const sign = paths => new Promise(res => calls.push({ paths, res }))
      const hk = H.mountHook(p => SPH.useSignedPlanProofs(p.sign, p.paths), { sign, paths: [P, null] })
      t.eq(hk.result.loading, true, 'ยังไม่ได้ผลรอบแรก')
      t.eq(calls.length, 1)
      t.eq(calls[0].paths, [P])
      calls.shift().res({ [P]: { url: 'https://x/1', at: Date.now() } })
      await settle(hk)
      t.eq(hk.result.loading, false)
      t.eq(hk.result.proofs[P].url, 'https://x/1')
      // เรนเดอร์ใหม่ (รอบโหลดอัตโนมัติ) ไม่ขอซ้ำ
      hk.update({ sign: paths => sign(paths), paths: [P] })
      await settle(hk)
      t.eq(calls.length, 0, 'เรนเดอร์ใหม่ไม่ขอลิงก์ซ้ำ')
      dom.tick(C.PLAN_SIGNED_URL_REFRESH_MS - 1)
      t.eq(calls.length, 0, 'ยังไม่ถึง 8 นาที')
      dom.tick(1)
      t.eq(calls.length, 1, 'ครบ 8 นาที = ขอใหม่')
      hk.flush()
      t.eq(hk.result.proofs[P].url, 'https://x/1', 'ระหว่างรอใช้ลิงก์เดิม (รูปไม่หาย)')
      t.eq(hk.result.loading, false)
      calls.shift().res({ [P]: { url: 'https://x/2', at: Date.now() } })
      await settle(hk)
      t.eq(hk.result.proofs[P].url, 'https://x/2', 'ได้ลิงก์ใหม่')
      // รอบถัดไปพลาด (เน็ตสะดุด) — ลิงก์เดิมยังไม่หมดอายุ = ใช้ต่อ ไม่แจ้งข้อผิดพลาด แล้วลองใหม่ใน 30 วินาที
      dom.tick(C.PLAN_SIGNED_URL_REFRESH_MS)
      t.eq(calls.length, 1)
      calls.shift().res({ [P]: { url: null, at: Date.now() } })
      await settle(hk)
      t.eq(hk.result.proofs[P].url, 'https://x/2', 'พลาดแต่ลิงก์เดิมใช้ได้ = ใช้ต่อ')
      dom.tick(SPH.PLAN_PROOF_RETRY_MS)
      t.eq(calls.length, 1, 'ลองใหม่ใน 30 วินาที')
      calls.shift().res({ [P]: { url: 'https://x/3', at: Date.now() } })
      await settle(hk)
      t.eq(hk.result.proofs[P].url, 'https://x/3')
      hk.unmount()
      dom.tick(C.PLAN_SIGNED_URL_REFRESH_MS * 3)
      t.eq(calls.length, 0, 'ปิดหน้าต่างแล้วไม่ขอต่อ')
    })
  })

  await t.test('useSignedPlanProofs: ไม่มีลิงก์ใช้ได้ = url null (แจ้งเปิดไม่ได้) และไม่ลองวน ; ไม่มีรูป = ไม่ขอ', async () => {
    await H.withDom(async dom => {
      const P = 'e1/gone.jpg'
      const calls = []
      const sign = paths => new Promise(res => calls.push({ paths, res }))
      const hk = H.mountHook(p => SPH.useSignedPlanProofs(p.sign, p.paths), { sign, paths: [P] })
      calls.shift().res({ [P]: { url: null, at: Date.now() } })
      await settle(hk)
      t.eq(hk.result.loading, false)
      t.eq(hk.result.proofs[P].url, null, 'รอบล่าสุดได้ null และไม่มีลิงก์เดิม = แจ้งเปิดไม่ได้')
      dom.tick(C.PLAN_SIGNED_URL_REFRESH_MS * 2)
      t.eq(calls.length, 0, 'ไม่ลองวนเอง')
      hk.unmount()
      const hk2 = H.mountHook(p => SPH.useSignedPlanProofs(p.sign, p.paths), { sign, paths: [null, ''] })
      await settle(hk2)
      t.eq(calls.length, 0, 'ไม่มีรูป = ไม่ขอลิงก์')
      t.eq(hk2.result.loading, false)
      hk2.unmount()
      // sign โยน error = นับเป็นพลาด ไม่ค้างสถานะกำลังโหลด
      const hk3 = H.mountHook(p => SPH.useSignedPlanProofs(p.sign, p.paths), { sign: async () => { throw new Error('x') }, paths: [P] })
      await settle(hk3)
      t.eq(hk3.result.loading, false)
      t.eq(hk3.result.proofs[P].url, null)
      hk3.unmount()
    })
  })

  await t.test('ดูรูป/แก้ไขรายการจ่าย ใช้ useSignedPlanProofs (ไม่ขอครั้งเดียวแล้วหมดอายุ)', async () => {
    const list = t.readText('components/seating/plan/budget/PaymentList.tsx')
    const viewer = list.slice(list.indexOf('export function ProofViewer'))
    t.ok(viewer.includes('useSignedPlanProofs(sign, [sbPath])'), 'ProofViewer ขอลิงก์ผ่าน hook ที่ขอใหม่ให้เอง')
    t.ok(!list.includes('isFreshPlanProof'), 'ไม่ตัดรูปทิ้งเมื่อครบ 8 นาที')
    const dlg = t.readText('components/seating/plan/budget/PaymentDialog.tsx')
    t.ok(/useSignedPlanProofs\(paths => signPlanProofs\(sb, paths\), \[slipPath, receiptPath\]\)/.test(dlg), 'รูปย่อในหน้าต่างแก้ไขขอใหม่ให้เอง')
  })
}
