// ===== ร้านเช่ารถ: การเงิน ค่าใช้จ่าย รายงาน (ไม่แตะเน็ต/ฐานข้อมูล ; ชื่อ/ทะเบียนแต่งขึ้น) =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-money
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(specifier, context, next) {
      if (/\/(components|app|lib)\//.test(context.parentURL ?? '')) {
        if (specifier === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, context)
        if (specifier === 'next/dynamic') return js('export default ()=>()=>"[กราฟ]"')
        if (specifier === 'next/navigation') return js('export const usePathname=()=>"/cars";export const useRouter=()=>({refresh(){},push(){},replace(){}})')
        if (specifier === '@/lib/supabase/client') return js('export const createClient=()=>({rpc:()=>({abortSignal:async()=>globalThis.__reply})})')
      }
      return next(specifier, context)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { createElement: h } = require('react')
  const html = el => require('react-dom/server').renderToStaticMarkup(el).replace(/<!-- -->/g, '')
  const M = await t.load('components/cars/money/moneySum.ts')
  const R = await t.load('components/cars/reports/reportSum.ts')
  const X = await t.load('components/cars/money/MoneyExports.tsx')
  const { rangePresets } = await t.load('components/cars/money/RangeBar.tsx')
  const { default: MoneyClient } = await t.load('components/cars/money/MoneyClient.tsx')
  const { PaymentList, ExpenseList } = await t.load('components/cars/money/MoneyLists.tsx')
  const { default: MoneySummary } = await t.load('components/cars/money/MoneySummary.tsx')
  const { default: ExpenseDialog } = await t.load('components/cars/money/ExpenseDialog.tsx')
  const { default: ReportsClient } = await t.load('components/cars/reports/ReportsClient.tsx')
  const { parseCarBoot } = await t.load('lib/cars.ts')

  const DAY = '2026-12-26', NOW = Date.parse('2026-12-26T12:00:00+07:00')
  let n = 0
  const pay = (kind, method, amount, x = {}) => ({ id: `p${++n}`, booking_id: 'b1', kind, method, amount, paid_on: DAY, slip: null, note: '', by_id: 'u1', by_name: 'พนักงานสมมุติ', created_at: `${DAY}T03:00:00Z`, void_at: null, void_by: '', void_reason: '', code: 'CR6912-001', car_id: 'c1', name: 'ลูกค้าสมมุติ', ...x })
  const exp = (cat, amount, x = {}) => ({ id: `e${++n}`, car_id: 'c1', day: DAY, cat, amount, vendor: '', note: '', slip: null, by_id: 'u1', by_name: 'พนักงานสมมุติ', created_at: `${DAY}T03:00:00Z`, void_at: null, void_by: '', void_reason: '', ...x })
  const data = {
    payments: [pay('rent', 'transfer', 9500), pay('rent', 'wht', 500), pay('rent', 'cash', 1000.1), pay('deposit_in', 'cash', 5000), pay('deposit_use', 'other', 700.2), pay('deposit_out', 'transfer', 4299.8), pay('refund', 'cash', 200), pay('rent', 'cash', 99999, { void_at: `${DAY}T04:00:00Z`, void_by: 'ผู้จัดการ', void_reason: 'ลงซ้ำ' })],
    expenses: [exp('energy', 350), exp('ads', 1000, { car_id: null }), exp('wash', 8888, { void_at: `${DAY}T04:00:00Z`, void_reason: 'ลงซ้ำ' })],
  }
  const car = { id: 'c1', brand: 'ทดสอบ', model: 'รุ่น 1', plate: '1กข 1234', status: 'ready', created_at: '2026-01-01T00:00:00Z', rates: [], photos: [] }
  const boot = (x = {}) => parseCarBoot({ now: new Date(NOW).toISOString(), today: DAY, manager: true, me: 'x', settings: {}, cars: [car], ...x })
  const s = M.moneySum(data)

  t.test('ยอดเงิน: ประกันไม่ใช่รายได้ · หัก ณ ที่จ่ายไม่ใช่เงินเข้า · รายการยกเลิกไม่นับ', () => {
    t.eq([s.income, s.rentIn, s.wht, s.used, s.refund], [11500.3, 10500.1, 500, 700.2, 200])
    t.near(s.rentIn + s.wht + s.used - s.refund, s.income, 1e-9, 'บรรทัดในกล่อง "รายได้คิดจาก" ต้องบวกได้พอดี')
    t.eq([s.in, s.out, s.depIn, s.depOut, s.expense], [15500.1, 4499.8, 5000, 4299.8, 1350])
    t.eq(s.methods.find(m => m.method === 'cash'), { method: 'cash', count: 3, in: 6000.1, out: 200, net: 5800.1 }, 'เงินสดในลิ้นชัก')
    t.eq(M.moneyDays(data), [{ day: DAY, cash: 11000.3, income: 11500.3, expense: 1350 }])
    t.eq(M.moneySum(M.parseMoney(null)).income, 0, 'ไม่มีข้อมูล')
  })

  t.test('ไฟล์ส่งออก: รวมช่อง "นับเป็นรายได้/รายจ่าย" แล้วได้เท่าหน้าจอ แม้มีรายการยกเลิก', () => {
    const sum = (cols, rows, head) => rows.reduce((a, r) => a + cols.find(c => c.header === head).cell(r), 0)
    const p = X.paymentCols([car]), e = X.expenseCols([car])
    t.near(sum(p, data.payments, 'นับเป็นรายได้'), s.income, 1e-6); t.near(sum(p, data.payments, 'เงินเข้า(+)/ออก(-) จริง'), s.in - s.out, 1e-6)
    t.near(sum(p, data.payments, 'หัก ณ ที่จ่าย'), 500, 1e-6); t.near(sum(e, data.expenses, 'นับเป็นรายจ่าย'), s.expense, 1e-6)
    t.ok(X.checkText('รายได้', 100, 100).includes('ตรงกับหน้าจอ') && X.checkText('รายได้', 100, 90).includes('฿90'))
  })

  t.test('ช่วงวันจากลิงก์ + ปุ่มลัด', () => {
    const d = { from: DAY, to: DAY }
    t.eq(M.rangeFromQuery({ day: '2026-12-01' }, d), { from: '2026-12-01', to: '2026-12-01' })
    for (const bad of [undefined, { day: 'x' }, { from: '2026-12-05', to: '2026-12-01' }, { from: '2020-01-01', to: '2026-12-01' }, { day: ['a', 'b'] }]) t.eq(M.rangeFromQuery(bad, d), d)
    t.ok(!rangePresets(DAY, true).some(p => p.label === 'เดือนหน้า') && rangePresets(DAY, true)[1].from === '2026-12-25')
  })

  t.test('หน้าการเงิน: ผู้จัดการเห็นช่วง/กำไร/เงินประกันทั้งร้าน · พนักงานเห็นทีละวัน ไม่มีกำไร', () => {
    const show = (b, first = {}) => html(h(MoneyClient, { boot: b, me: 'u1', heldNow: b.manager ? 12000 : null, first: { from: DAY, to: DAY, at: NOW, data, error: '', ...first } }))
    const m = show(boot()), w = show(boot({ manager: false }))
    t.ok(m.includes('฿11,500.30') && m.includes('เดือนก่อน') && m.includes('กำไร') && m.includes('฿12,000') && m.includes('เงินประกันไม่ใช่รายได้'))
    t.ok(!w.includes('เดือนก่อน') && !w.includes('กำไร') && !w.includes('ถืออยู่ตอนนี้') && w.includes('ค่าใช้จ่ายที่คุณลง') && w.includes('type="date"'))
    t.ok(m.includes('ควรมีในลิ้นชัก') && m.includes('฿5,800.10'), 'นับเงินสดปิดวัน')
    t.ok(show(boot(), { from: '2026-12-01', to: '2026-12-31' }).includes('ยอดรายวัน'))
    const bad = show(boot(), { data: null, error: 'เน็ตหลุด' })
    t.ok(bad.includes('เน็ตหลุด') && bad.includes('ลองอีกครั้ง') && !bad.includes('฿0'), 'โหลดไม่ได้ ห้ามโชว์ ฿0')
    t.ok(show(boot({ cars: [] }), { data: M.parseMoney({}) }).includes('฿0'))
  })

  t.test('รายการ: ปุ่มยกเลิกเฉพาะที่ทำได้ · สลิป · ลิงก์ใบเช่า · รายการยกเลิกบอกเหตุผล', () => {
    const p = html(h(PaymentList, { rows: [pay('rent', 'cash', 5, { slip: 'pay/x/y.jpg' }), data.payments[7]], cars: [car], single: true, canVoid: x => !x.void_at, onVoid() {} }))
    t.eq(p.split('ยกเลิกรายการ</button>').length - 1, 1)
    t.ok(p.includes('ดูสลิป') && p.includes('/cars/rentals/b1') && p.includes('เพราะ ลงซ้ำ') && p.includes('line-through'))
    const none = html(h(ExpenseList, { rows: data.expenses, cars: [], single: false, canEdit: () => false, onEdit() {}, onVoid() {}, onAdd() {} }))
    t.ok(!none.includes('แก้ไข') && none.includes('ส่วนกลางของร้าน') && none.includes('รถไม่มีชื่อ'))
    t.ok(html(h(ExpenseList, { rows: [], cars: [], single: true, canEdit: () => true, onEdit() {}, onVoid() {}, onAdd() {} })).includes('ลงค่าใช้จ่าย'))
    t.ok(html(h(MoneySummary, { data: M.parseMoney(null), sums: M.moneySum(M.parseMoney(null)), day: null, manager: false, heldNow: null, onDay() {} })).includes('ยังไม่มีรายการในช่วงนี้'))
  })

  t.test('ฟอร์มค่าใช้จ่าย: รถคันเดียวเลือกให้ · หลายคันต้องเลือกเอง · แก้ของเดิมได้ค่าเดิม', () => {
    const form = x => html(h(ExpenseDialog, { cars: [car], today: DAY, onClose() {}, onSaved() {}, ...x }))
    t.ok(/<option value="c1" selected="">/.test(form({}))); t.ok(/<option value="" disabled="" selected="">/.test(form({ cars: [car, { ...car, id: 'c2' }] })))
    t.ok(/<option value="shop" selected="">/.test(form({ cars: [] })))
    const old = form({ initial: exp('wash', 250.5, { car_id: null, vendor: 'ร้านล้างรถ' }) })
    t.ok(old.includes('value="250.5"') && old.includes('ร้านล้างรถ') && /<option value="shop" selected="">/.test(old) && old.includes('แก้ค่าใช้จ่าย'))
  })

  const report = { income: [{ m: '2026-11', car_id: 'c1', kind: 'rent', amount: 1000 }, { m: '2026-12', car_id: 'c1', kind: 'rent', amount: 11000.1 }, { m: '2026-12', car_id: 'c1', kind: 'deposit_in', amount: 5000 }, { m: '2026-12', car_id: 'c1', kind: 'deposit_use', amount: 700.2 }, { m: '2026-12', car_id: 'c1', kind: 'refund', amount: 200 }],
    expense: [{ m: '2026-12', car_id: 'c1', cat: 'energy', amount: 350 }, { m: '2026-12', car_id: null, cat: 'ads', amount: 1000 }, { m: '2026-12', car_id: 'gone', cat: 'wash', amount: 50 }],
    usage: [{ car_id: 'c1', trips: 3, hours: 240 }], customers: [{ customer_id: 'k1', name: 'ลูกค้าสมมุติ', trips: 2, amount: 12000 }], sources: [{ source: '', trips: 1 }, { source: 'LINE', trips: 3 }], held_now: 5000, files: 1572864 }

  t.test('รายงาน: เดือนครบ ยอดแยกคันรวมกันเท่ายอดรวม % ใช้รถไม่เกินเวลาที่รู้', () => {
    const r = R.buildReport({ report, money: data }, [car], '2026-01-01', '2026-12-31', NOW)
    t.eq([r.income, r.expense, r.profit, r.wht, r.months.length], [12500.3, 1400, 11100.3, 500, 12])
    t.near(r.cars.reduce((a, c) => a + c.expense, 0) + r.shared, r.expense, 1e-9); t.near(r.months.reduce((a, m) => a + m.income, 0), r.income, 1e-6)
    t.eq(r.cars.map(c => [c.title, c.days, c.pct === null]), [['ทดสอบ รุ่น 1 · 1กข 1234', 10, false], ['รถที่ลบแล้ว', 0, true]])
    const dec = (c, now = NOW) => R.buildReport({ report, money: data }, [c], '2026-12-01', '2026-12-31', now).cars[0].pct
    t.near(dec(car), 240 / (25.5 * 24) * 100, 1e-6, 'นับถึงตอนนี้ ไม่ใช่สิ้นเดือน')
    t.near(dec({ ...car, created_at: '2026-12-11T12:00:00+07:00' }), 240 / 360 * 100, 1e-6, 'รถเพิ่มกลางเดือน')
    t.near(dec({ ...car, created_at: '2026-12-25T12:00:00+07:00' }), 240 / (25.5 * 24) * 100, 1e-6, 'ลงใบเช่าย้อนหลัง')
    t.eq([dec({ ...car, status: 'off' }), dec(car, Date.parse('2026-11-01T00:00:00Z'))], [null, null])
    t.eq([R.vatWarning(1_400_000, false), R.vatWarning(1_500_000, false), R.vatWarning(1_800_001, false), R.vatWarning(5_000_000, true)], [null, 'near', 'over', null])
    t.eq([R.fileSize(1572864), R.fileSize(0), R.fileSize(3 * 1024 ** 3)], ['1.5 MB', '0.0 MB', '3.00 GB'])
  })

  t.test('หน้ารายงาน: ยอดหลัก คำอธิบาย และช่วงว่าง/ไม่มีรถไม่พัง', () => {
    const show = (d, x = {}, b = boot()) => html(h(ReportsClient, { boot: b, first: { from: '2026-01-01', to: '2026-12-31', at: NOW, data: d, error: '', ...x } }))
    const full = show({ report, money: data })
    for (const text of ['฿12,500.30', '฿11,100.30', 'เกณฑ์เงินสด', '[กราฟ]', 'น้ำมัน/ชาร์จไฟ', '/cars/customers/k1', 'ไม่ได้ระบุ', '฿5,000', '1.5 MB', 'ธันวาคม 2569']) t.ok(full.includes(text), text)
    t.ok(!full.includes('จดทะเบียน VAT'))
    const rich = { report: { ...report, income: [{ m: '2026-12', car_id: 'c1', kind: 'rent', amount: 1_900_000 }] }, money: data }
    t.ok(show(rich).includes('ต้องจดทะเบียน VAT') && !show(rich, {}, boot({ settings: { vat: true } })).includes('ต้องจดทะเบียน VAT'))
    const empty = show({ report: R.parseCarReport(null), money: M.parseMoney(null) }, { from: '2026-12-01' }, boot({ cars: [] }))
    t.ok(empty.includes('ยังไม่มีเงินเข้า-ออกในช่วงนี้') && empty.includes('ยังไม่มีรถในระบบ') && empty.includes('–') && !/NaN|undefined|Infinity/.test(empty + full))
    t.ok(show(null, { error: 'เน็ตหลุด' }).includes('ลองอีกครั้ง'))
  })
}
