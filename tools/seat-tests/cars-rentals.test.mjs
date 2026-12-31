// ===== ร้านเช่ารถ: ฟอร์มจอง + รายการใบเช่า (ข้อมูลแต่งขึ้น ไม่แตะเน็ต/ฐานข้อมูล) =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-rentals
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })
const ID = '11111111-1111-4111-8111-111111111111', CAR = '22222222-2222-4222-8222-222222222222', CAR2 = '33333333-3333-4333-8333-333333333333'
const NOW = '2026-12-26T05:00:00Z' // 12:00 เวลาไทย
const car = { id: CAR, plate: '1กข 1234', brand: 'BYD', model: 'SEALION 7', fuel: 'ev', gear: 'auto', rates: [{ min: 1, price: 2500 }, { min: 4, price: 2300 }], deposit: 8000, km_per_day: 250, over_km_fee: 0, late_fee_hour: 200, photos: [], status: 'ready', odo: 1000, tax_due: null, prb_due: '2026-12-28', ins_due: null, deductible: 5000 }
const car2 = { ...car, id: CAR2, model: 'รุ่น 2', plate: '2กข 5678', km_per_day: null, rates: [] }
const customer = { id: ID, kind: 'person', name: 'สมมุติ ทดสอบ', phone: '0812345678', license_exp: null, black: false, black_reason: '' }
const rental = (over = {}) => ({
  id: ID, code: 'CR6912-001', status: 'booked', car_id: CAR, customer_id: ID, name: customer.name, phone: customer.phone, line: '', black: false, start_at: '2026-12-28T03:00:12Z', end_at: '2026-12-31T03:00:45Z', out_at: null, in_at: null,
  days: 3, day_price: 2500, discount: 200, extras: [{ name: 'เบาะนั่งเด็ก', amount: 200 }], charges: [], total: 7500, deposit: 5000, paid: 1000, held: 0, due: 6500, contract_ok: true, hold_until: null,
  pickup_place: 'สนามบิน', return_place: 'ที่ร้าน', send_by: '', take_by: '', km_per_day: null, over_km_fee: 5, late_fee_hour: 200, deductible: 5000, dest: '', drivers: [], source: '', note: '', out_info: null, in_info: null, cancel_reason: '', created_by: '', created_at: NOW, updated_at: 'u1',
  customer, payments: [], contracts: [], logs: [], next: null, ...over,
})

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(specifier, context, next) {
      const from = context.parentURL ?? ''
      if (/\/(components|app|lib)\//.test(from)) {
        if (specifier === 'next/dynamic') return js('export default()=>()=>null')
        if (specifier === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, context)
        if (specifier === 'next/navigation') return js('export const usePathname=()=>"/cars";export const useRouter=()=>({refresh(){},push(){},replace(){}})')
        // carsRpc ชุดแยกของไฟล์นี้ (ชุดทดสอบอื่นในโปรเซสเดียวกันมีฐานข้อมูลปลอมคนละแบบ)
        if (specifier === '@/lib/carsRpc' && from.includes('/cars/rentals/')) return { url: pathToFileURL(path.join(t.repo, 'lib/carsRpc.ts')).href + '?rentals', format: 'module', shortCircuit: true }
        if (specifier === '@/lib/supabase/client') return js(from.endsWith('?rentals') ? 'export const createClient=()=>({rpc:(f,a)=>({abortSignal:async()=>globalThis.__rentals(f,a)})})' : 'export const createClient=()=>({})')
      }
      return next(specifier, context)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { createElement: h } = require('react'), { renderToStaticMarkup } = require('react-dom/server')
  const D = 'components/cars/rentals/'
  const { parseCarBoot } = await t.load('lib/cars.ts'), M = await t.load(D + 'bookingModel.ts'), { submitBooking } = await t.load(D + 'submitBooking.ts')
  const { default: Form } = await t.load(D + 'BookingForm.tsx'), { default: List } = await t.load(D + 'RentalsClient.tsx')
  const boot = (over = {}) => parseCarBoot({ now: NOW, today: '2026-12-26', manager: false, me: 'ก', settings: {}, cars: [car], ...over })
  const B = boot({ cars: [car, car2] }), S = B.settings
  const work = (d, r = null, b = B) => M.workOut(d, { cars: b.cars, settings: b.settings, now: Date.parse(NOW), rental: r })
  const fresh = (over = {}) => ({ ...M.blankDraft(B.cars, S, { car: CAR, from: '2026-12-28', to: '2026-12-31', customer }), ...over })
  const form = (r, b = B, preset) => renderToStaticMarkup(h(Form, { boot: b, initial: r, preset }))

  t.test('วัน ราคา และเงื่อนไขตามรถให้เอง แต่ไม่ทับค่าที่พนักงานพิมพ์', () => {
    const a = work(fresh()), b = work(fresh({ endDay: '2027-01-01' }))
    t.eq([a.days, a.price, a.total], [3, 2500, 7500])
    t.eq([b.days, b.price, b.total], [4, 2300, 9200], 'ครบ 4 วันใช้ราคาช่วงถัดไป')
    const own = work(fresh({ endDay: '2027-01-01', price: '2000', days: '3', discount: '500', extras: [{ key: 'k', name: 'ส่งรถ', amount: '300' }] }))
    t.eq([own.days, own.price, own.total], [3, 2000, 5800])
    t.eq([a.terms.deposit, a.terms.km_per_day, a.terms.over_km_fee], ['8000', '250', '0'], 'ใช้ตัวเลขของรถ : 0 = ไม่คิด ไม่ย้อนไปใช้ค่าร้าน')
    t.eq(work(fresh({ car_id: CAR2 })).values.km_per_day, null, 'รถที่ไม่จำกัดระยะทาง')
    t.eq([M.blankDraft(B.cars, S).car_id, M.blankDraft([car], S).car_id, M.blankDraft([{ ...car, status: 'off' }], S, { car: CAR }).car_id], ['', CAR, ''])
  })
  t.test('ช่องที่ผิดถูกกันก่อนบันทึก', () => {
    t.eq(Object.keys(work(fresh()).errors), [])
    t.eq(Object.keys(work(M.blankDraft(B.cars, S)).errors).sort(), ['car_id', 'customer_id', 'end_at', 'start_at'])
    t.ok(work(fresh({ endDay: '2026-12-27' })).errors.end_at && work(fresh({ discount: '99999' })).errors.discount && work(fresh({ price: 'abc' })).errors.day_price)
    t.ok(work(fresh({ car_id: CAR2 })).errors.day_price, 'รถที่ยังไม่ตั้งราคาต้องใส่เอง')
    const pay = amount => work(fresh({ pay: { on: true, amount, method: 'cash', slip: [] } }))
    t.eq([pay('1000').pay, pay('1000').errors.pay], [1000, undefined])
    t.ok(pay('7501').errors.pay && pay('').errors.pay && pay('-5').errors.pay, 'มัดจำเกินยอด/ว่าง/ติดลบ')
    const soon = work(fresh({ hold: true, startDay: '2026-12-26', startTime: '14:00' }))
    t.eq([soon.holdAt.day, soon.holdAt.time], ['2026-12-26', '14:00'], 'ล็อกคิวไม่เลยเวลารับรถ')
  })
  t.test('แก้ใบเดิม: ส่งเฉพาะที่เปลี่ยน ตามสถานะ และรู้ว่าต้องเซ็นใหม่', () => {
    for (const r of [rental(), rental({ status: 'hold' }), rental({ status: 'out' }), rental({ days: 5, day_price: 1999.5 })]) t.eq(M.changesOf(work(M.draftOf(r, B.cars, S), r).values, r), {}, `ไม่แตะ = ไม่เปลี่ยน (${r.status})`)
    const r = rental(), longer = M.changesOf(work({ ...M.draftOf(r, B.cars, S), endDay: '2027-01-02' }, r).values, r)
    t.eq([longer.days, longer.day_price, Object.keys(longer).length], [5, 2300, 3])
    t.ok(M.breaksContract(r, longer) && !M.breaksContract(r, { note: 'x', send_by: 'ก' }) && !M.breaksContract(rental({ contract_ok: false }), longer))
    const all = { ...M.draftOf(r, B.cars, S), car_id: CAR2, note: 'ใหม่', takeBy: 'ข' }
    const keys = status => { const x = rental({ status }); return Object.keys(M.changesOf(work(all, x).values, x)) }
    t.ok(keys('booked').includes('car_id') && !keys('out').includes('car_id') && keys('out').includes('take_by'))
    t.eq([keys('done'), keys('cancelled')], [['note'], ['note']])
  })
  t.test('คิวก่อน/หลัง เอกสารหมดอายุ และข้อความราคา', () => {
    const at = x => Date.parse(x), row = rental()
    const n = M.neighbours(CAR, at('2026-12-31T04:00:00Z'), at('2027-01-02T04:00:00Z'), [row, rental({ id: 'x', status: 'cancelled', end_at: '2026-12-31T03:59:00Z' })], [{ id: 'b', car_id: CAR, start_at: '2027-01-02T05:00:00Z', end_at: '2027-01-03T05:00:00Z', reason: 'ล้างรถ' }], at(NOW))
    t.ok(n.before.name.startsWith('CR6912-001') && n.after.name.includes('ล้างรถ'))
    t.eq(M.neighbours(CAR, at('2026-12-31T04:00:00Z'), at('2027-01-02T04:00:00Z'), [row], [], at(NOW), ID), { before: null, after: null }, 'ไม่นับใบตัวเอง')
    t.eq([M.docsEnding(car, '2026-12-31'), M.docsEnding(car, '2026-12-28')], [['พ.ร.บ. 28/12/2569'], []])
    const q = M.quoteText(fresh(), work(fresh()), S)
    t.ok(q.includes('ค่าเช่า 3 วัน วันละ ฿2,500 = ฿7,500') && q.includes('เงินประกัน ฿8,000') && !/undefined|NaN|null/.test(q), q)
  })
  t.test('บันทึก: เน็ตหลุดแล้วไม่เกิดใบซ้ำ ข้อผิดพลาดจริงขึ้นตามเดิม', async () => {
    const w = work(fresh()), calls = []
    const run = (reply, over = {}) => { calls.length = 0; globalThis.__rentals = async (f, a) => { calls.push([f, a]); return reply(f, a, calls.length) }; return submitBooking({ id: ID, rental: null, values: w.values, patch: {}, hold: false, pay: { id: 'p', amount: 1000, method: 'cash', slip: null }, ...over }) }
    const saved = rental({ ...w.values, paid: 1000 }), good = d => ({ data: d, error: null }), bad = (code, message) => ({ data: null, error: { code, message } })
    let r = await run(() => good(saved))
    t.eq([r.res.ok, r.differs, calls.length, calls[0][1].p_id, calls[0][1].p.pay[0].kind], [true, false, 1, ID, 'rent'])
    r = await run((f) => { if (f === 'car_save_booking') throw new Error('Failed to fetch'); return good(saved) })
    t.eq([r.res.ok, r.differs, calls.map(c => c[0])], [true, false, ['car_save_booking', 'car_booking']], 'ไม่รู้ผล = อ่านใบดูก่อน')
    r = await run(() => bad('23P01', 'รถไม่ว่าง'))
    t.eq([r.res.ok, r.res.clash, calls.length], [false, true, 1])
    r = await run((f, a, n) => good(n === 1 ? rental({ ...w.values, paid: 1000, note: 'ของเก่า' }) : saved))
    t.eq([Object.keys(calls[1][1].p), calls[1][1].p_seen, r.differs], [['note'], 'u1', false], 'แก้ก่อนกดซ้ำ = ส่งเฉพาะส่วนที่แก้')
    t.eq((await run(() => good({ ...saved, paid: 0 }))).differs, true, 'เงินที่บันทึกไม่ตรง = บอกพนักงาน')
    r = await run(f => (f === 'car_booking' ? good(rental()) : bad('CR409', 'มีคนแก้ใบเช่านี้ไปแล้ว')), { rental: rental(), patch: { note: 'x' }, values: { ...w.values, note: 'x' }, pay: null })
    t.eq([r.res.ok, r.res.stale], [false, true])
  })
  t.test('เรนเดอร์จริง: ฟอร์มใหม่/แก้ทุกสถานะ และรายการ', () => {
    const html = form(null, B, { car: CAR, from: '2026-12-28', to: '2026-12-31', customer })
    t.ok(html.includes('บันทึกการจอง') && html.includes('฿7,500') && html.includes('value="2026-12-31"') && html.includes('31/12/2569') && !html.includes('ก่อน VAT'))
    t.ok(form(null, boot({ settings: { vat: true } }), { from: '2026-12-28', to: '2026-12-31' }).includes('VAT 7%'))
    t.ok(form(rental({ customer: { ...customer, black: true, black_reason: 'คืนรถช้า', license_exp: '2026-12-30' } })).includes('คืนรถช้า'), 'บัญชีดำ')
    t.ok(form(rental({ customer: { ...customer, license_exp: '2026-12-30' } })).includes('ก่อนวันคืนรถ'), 'ใบขับขี่หมดก่อนวันคืน')
    for (const status of ['hold', 'booked', 'out', 'done', 'cancelled']) {
      const x = form(rental({ status })), start = x.match(/<input[^>]*id="bk-start"[^>]*>/)?.[0] ?? ''
      t.ok(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*ยังไม่ได้แก้/.test(x) && !x.includes('รับเงินมัดจำแล้ว'), `${status}: ยังไม่แก้ = กดบันทึกไม่ได้`)
      t.eq(!start || start.includes('disabled=""'), !['hold', 'booked'].includes(status), `${status}: ล็อกวันรับรถ`)
    }
    t.ok(form(rental(), boot({ cars: [] })).length > 0 && form(null, boot({ cars: [] })).length > 0, 'ไม่มีรถ/รถหายไปแล้วไม่พัง')
    const list = manager => renderToStaticMarkup(h(List, { cars: [], serverNow: Date.parse(NOW), today: '2026-12-26', manager }))
    for (const m of [true, false]) t.ok(['ยังไม่จบ', 'กำลังเช่า', 'ค้นหาการเช่า'].every(x => list(m).includes(x)))
  })
  t.test('ทุกหน้าตรวจสิทธิ์ก่อนอ่านข้อมูล', () => {
    for (const p of ['page.tsx', 'new/page.tsx', '[id]/edit/page.tsx']) t.ok(t.readText('app/(cars)/cars/rentals/' + p).includes('await requireCar()'), p)
  })
}
