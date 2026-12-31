// ===== ร้านเช่ารถ: สิ่งที่แก้ในรอบตรวจ UX 31/12/2569 (ปุ่มที่ไม่มีผล ข้อมูลหาย ข้อความไม่ตรง) — ไม่แตะเน็ต/ฐานข้อมูล ข้อมูลแต่งขึ้น =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-audit
import fs from 'node:fs'
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(s, ctx, next) {
      if (/\/(components|app|lib)\//.test(ctx.parentURL ?? '')) {
        if (s === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, ctx)
        if (s === 'next/dynamic') return js('export default()=>()=>null')
        if (s === 'next/navigation') return js('export const usePathname=()=>"/cars";export const useSearchParams=()=>new URLSearchParams();export const useRouter=()=>({refresh(){},push(){},replace(){}})')
        if (s === '@/lib/supabase/client') return js('export const createClient=()=>({})')
      }
      return next(s, ctx)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { createElement: h } = require('react'), { renderToStaticMarkup } = require('react-dom/server')
  const html = (C, p) => renderToStaticMarkup(h(C, p)).replace(/<!-- -->/g, '').replace(/&quot;/g, '"')
  const has = (s, yes, no = []) => { for (const x of yes) t.ok(s.includes(x), `ต้องมี "${x}"`); for (const x of no) t.ok(!s.includes(x), `ต้องไม่มี "${x}"`) }
  const cars = 'components/cars/'
  const L = await t.load('lib/cars.ts'), M = await t.load(cars + 'handover/model.ts')
  const T = (d, tm = '10:00') => L.fromBkkParts(`2026-12-${d}`, tm), NOW = T(26, '12:00'), now = Date.parse(NOW), today = '2026-12-26'
  const car = { id: '1', plate: '1กข 1234', province: '', brand: 'ทดสอบ', model: 'รุ่นหนึ่ง', year: 2026, color: '', fuel: 'ev', gear: 'auto', seats: 5, rates: [{ min: 1, price: 2500 }], deposit: 5000, km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 5000, photos: [], features: '', status: 'ready', odo: 1000, tax_due: null, prb_due: null, ins_due: null, service_day: null, service_odo: null, note: '', created_at: NOW, updated_at: NOW }
  const boot = (o = {}) => L.parseCarBoot({ now: NOW, today, manager: true, me: 'ก', settings: { min_photos: 2 }, cars: [car], ...o })
  const customer = { id: 'c', kind: 'person', name: 'ลูกค้า ทดสอบ', id_no: '', phone: '0812345678', line: '', address: '', contact_name: '', license_no: '', license_kind: '', license_day: null, license_exp: '2027-05-01', id_photo: 'cust/c/1.jpg', license_photo: null, black: false, black_reason: '', note: '', created_at: NOW, updated_at: NOW }
  const row = (id, status, from, to, o = {}) => ({ id, code: `CR-${id}`, status, car_id: '1', customer_id: 'c', name: `ลูกค้า ${id}`, phone: '0812345678', line: '', black: false, start_at: from, end_at: to, out_at: status === 'out' ? from : null, in_at: null, days: 2, total: 5000, paid: 5000, due: 0, deposit: 5000, held: 5000, contract_ok: true, pickup_place: 'ที่ร้าน', return_place: 'ที่ร้าน', send_by: '', take_by: '', hold_until: null, slip: 0, ...o })
  const rental = (status, o = {}) => ({ ...row('r1', status, status === 'out' ? T(24) : T(26, '13:00'), status === 'out' ? T(26, '18:00') : T(28, '13:00')), day_price: 2500, discount: 0, extras: [], charges: [], km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 5000, note: '', drivers: [], payments: [], contracts: [], logs: [], out_info: status === 'out' ? { odo: 1000, energy: 90, photos: [], checks: [] } : null, in_info: null, cancel_reason: '', customer, next: null, updated_at: NOW, created_at: NOW, ...o })
  const ctx = (mode, r, d = {}, o = {}) => ({ mode, d: { ...M.newDraft(mode, r, now), ...d }, r, car, s: boot().settings, now, ...o })
  const idle = { queue: { shots: [], waiting: 0, add() {}, retry() {}, drop() {} }, videos: { clips: [], add() {}, retry() {}, drop() {}, fail() {} } }
  const live = { state: null, status: 'missing', url: '', poke() {} }
  const view = (C, x, o = {}) => html(C, { x, live, ...idle, boot: boot(), patch() {}, onRental() {}, onBusy() {}, onHold() {}, ...o })

  t.test('ตรวจรถ: ปุ่มปกติทั้งหมดเติมเฉพาะข้อที่ยังไม่ได้ตรวจ ครบแล้วไม่มีปุ่ม', async () => {
    const { ChecksStep } = await t.load(cars + 'handover/CarSteps.tsx'), items = M.checkItems(boot().settings, 'ev'), bad = { name: items[0], ok: false, note: 'หาย' }
    has(view(ChecksStep, ctx('out', rental('booked'))), ['ปกติทั้งหมด'], ['ข้อที่เหลือ'])
    has(view(ChecksStep, ctx('out', rental('booked'), { checks: [bad] })), ['ข้อที่เหลือปกติทั้งหมด', 'หาย'])
    has(view(ChecksStep, ctx('done', rental('out'), { checks: [bad] })), ['ข้อที่เหลือเหมือนตอนส่ง'])
    has(view(ChecksStep, ctx('out', rental('booked'), { checks: items.map(name => ({ name, ok: true, note: '' })) })), ['ตรวจครบ'], ['ปกติทั้งหมด'])
    t.ok(/v\.checks\.find\(c => c\.name === name\) \?\?/.test(t.readText(cars + 'handover/CarSteps.tsx')))
  })
  t.test('ส่งรถไม่ได้: รู้ตั้งแต่ก่อนเริ่ม ไม่ใช่ตอนกดยืนยัน', async () => {
    const p = M.problems(ctx('out', rental('booked'), {}, { car: { ...car, status: 'repair' } }))
    t.ok(p[0].step === 'id' && p[0].hard && p[0].text.includes('ซ่อมหรือเลิกใช้')); t.ok(!M.problems(ctx('out', rental('booked'))).some(x => x.text.includes('ซ่อม')))
    t.ok(!M.problems(ctx('done', rental('out'), {}, { car: { ...car, status: 'repair' } })).some(x => x.text.includes('ซ่อม')), 'รับคืนได้เสมอ')
    const { default: List } = await t.load(cars + 'handover/HandoverList.tsx'), { default: Client } = await t.load(cars + 'handover/HandoverClient.tsx')
    const list = rows => html(List, { boot: boot(), staff: true, initial: { now: NOW, rows } }), warn = 'รถคันนี้ยังไม่ได้รับคืนจาก'
    const both = list([row('ก่อน', 'out', T(24), T(26, '09:00')), row('ใหม่', 'booked', T(26, '17:00'), T(28))])
    has(both, [`${warn} CR-ก่อน`]); t.eq(both.split(warn).length, 2, 'เตือนใบที่จะส่งใบเดียว')
    has(list([row('อื่น', 'out', T(24), T(28), { car_id: '2' }), row('ใหม่', 'booked', T(26, '17:00'), T(28))]), [], [warn])
    has(html(Client, { initial: rental('booked'), boot: boot(), staff: true, before: { id: 'x', code: 'CR-9', name: 'คนก่อน' } }), [`${warn} CR-9`, '/cars/handover/x'])
    has(html(Client, { initial: rental('booked'), boot: boot(), staff: true }), [], [warn])
    t.ok(M.meterOf('done', { ...M.newDraft('done', rental('out'), now), odo: '900' }, rental('out'), car).error.includes('ผู้จัดการเว้นช่องนี้ว่าง'))
  })
  t.test('ความเสียหายที่มาจากขั้นตรวจรถ: แก้ข้อความแล้วไม่ถูกเสนอซ้ำ ; ร่างเก่ายังเทียบข้อความ', async () => {
    const { DamageStep } = await t.load(cars + 'handover/ReturnSteps.tsx'), { newMark } = await t.load(cars + 'handover/parts.tsx'), name = M.checkItems(boot().settings, 'ev')[0]
    const x = marks => ctx('done', rental('out'), { checks: [{ name, ok: false, note: 'หาย' }], marks }), ask = 'ขั้นตรวจรถพบของผิดปกติ'
    has(view(DamageStep, x([])), [ask]); has(view(DamageStep, x([{ ...newMark(`${name}: หาย`, name), note: 'ข้อความใหม่' }])), [], [ask])
    has(view(DamageStep, x([newMark(`${name}: หาย`)])), [], [ask]); has(view(DamageStep, x([newMark('คนละเรื่อง')])), [ask])
  })
  t.test('วิดีโอ: ไฟล์เสียแน่นอนไม่มีปุ่มส่งต่อ ; ที่ที่ลบคลิปไม่ได้ไม่บอกให้ลบ', async () => {
    const { ClipCard, VideoAdder } = await t.load(cars + 'kit/Videos.tsx'), V = await t.load('lib/carsVideo.ts')
    const clip = o => html(ClipCard, { no: 1, name: 'x', queue: idle.videos, onRemove() {}, clip: { key: 'a', side: 'out', url: 'blob:a', sec: 0, size: 1, path: '', stage: 'shrink', pct: 0, error: 'เปิดไม่ได้', ...o } })
    has(clip({ dead: true }), ['ลบคลิป 1'], ['ส่งต่อ']); has(clip({}), ['ส่งต่อ'])
    const kind = async f => { try { await V.prepareVideo(f, () => {}, new AbortController().signal); return 'ok' } catch (e) { return e instanceof V.BadVideo } }
    t.eq([await kind(new Blob(['x'], { type: 'image/png' })), await kind(new Blob(['x'], { type: 'video/mp4' }))], [true, 'ok'])
    const full = keep => html(VideoAdder, { side: 'out', queue: idle.videos, count: 9, keep })
    has(full(true), ['คลิปแล้ว'], ['ลบคลิปที่ไม่ใช้']); has(full(false), ['ลบคลิปที่ไม่ใช้'])
  })
  t.test('ลายเซ็น รูป และด่านสัญญา: ไม่มีปุ่มที่กดไม่ได้หรือซ้ำ', async () => {
    const { default: Pad } = await t.load(cars + 'kit/Signature.tsx'), { PhotoTile } = await t.load(cars + 'kit/Photos.tsx'), { default: Gate } = await t.load(cars + 'kit/ContractGate.tsx')
    t.eq(['', 'M10 10L40 90L80 20L120 80'].map(value => /invisible/.test(html(Pad, { label: 'ก', value, onChange() {} }))), [true, false])
    has(html(PhotoTile, { url: '', alt: 'รูปหน้า' }), ['<button', 'แตะโหลดใหม่']); has(html(PhotoTile, { url: 'https://a/b.jpg', alt: 'รูปหน้า' }), ['ดูรูปหน้า'], ['โหลดใหม่'])
    const g = gaps => html(Gate, { gate: { gaps, must: gaps.filter(x => x.must), manager: true, pass: false, setPass() {}, wrong: 'x' }, carId: '1', rentalId: 'r', onCustomer() {}, onFresh() {} })
    const s = g([{ where: 'car', text: 'ปีรถ', must: true }, { where: 'car', text: 'เลขตัวถัง' }, { where: 'customer', text: 'ที่อยู่' }])
    has(s, ['เลขตัวถัง']); t.eq([s.split('เติมข้อมูลรถ').length - 1, s.split('เติมข้อมูลลูกค้า').length - 1], [1, 1])
  })
  t.test('ตรวจบัตรและข้อมูลลูกค้า: บอกทางแก้ชื่อที่ไม่ตรง', async () => {
    const src = t.readText(cars + 'handover/SendSteps.tsx')
    t.ok(/v\[0\] \? void savePhoto\(\{ \[k\]: v\[0\] \}\) : setGone\(k\)/.test(src), 'เอารูปออกต้องถามก่อน'); has(src, ['/cars/customers/${rental.customer_id}', 'โทรให้ร้านแก้'], ['หน้านี้ไปต่อเอง'])
  })

  t.test('รถ: ปีที่พิมพ์เป็น พ.ศ. บันทึกไม่ได้ ; รถที่เลิกใช้ไม่มีปุ่มงดให้เช่า ; ใส่กำหนดครั้งแรกไม่บังคับลงค่าใช้จ่าย', async () => {
    const F = await t.load(cars + 'fleet/fleetModel.ts'), { default: Detail } = await t.load(cars + 'fleet/CarDetailClient.tsx'), { default: Renew } = await t.load(cars + 'fleet/RenewDialog.tsx'), { default: Form } = await t.load(cars + 'fleet/CarForm.tsx')
    const { yearBad } = await t.load(cars + 'customers/customerModel.ts'), src = t.readText(cars + 'fleet/fleetModel.ts')
    t.ok(yearBad('2569-12-31') && !yearBad('2026-12-31') && !yearBad('') && src.includes('yearBad(d[k])')); t.eq(F.PAPER_COST, { tax: 'tax', prb: 'tax', ins: 'insurance', service: 'repair' })
    const page = c => html(Detail, { boot: boot({ cars: [c] }), car: c, history: { rows: [], expenses: [], logs: [] }, cal: { rows: [], blocks: [] } })
    has(page(car), ['งดให้เช่า', '/cars/calendar?car=1', 'รายได้ลบค่าใช้จ่าย'], ['รายรับ']); has(page({ ...car, status: 'off' }), ['ยังไม่เคยให้เช่า'], ['งดให้เช่า</button>', '/cars/rentals/new'])
    t.eq(page(car).split('จองคันนี้').length - 1, 1, 'ปุ่มจองมีที่เดียว')
    const renew = (c, kind) => html(Renew, { car: c, kind, today, onClose() {}, onSaved() {} })
    has(renew(car, 'tax'), ['ใส่กำหนด', 'aria-checked="false"'], ['ต่ออายุ ']); has(renew({ ...car, tax_due: '2027-01-10' }, 'tax'), ['ต่ออายุ', 'aria-checked="true"'])
    has(html(Form, { car, settings: boot().settings, rented: true }), ['จึงลบไม่ได้'], ['ลบรถคันนี้']); has(html(Form, { car, settings: boot().settings }), ['ลบรถคันนี้'])
  })
  t.test('ตั้งค่า: แก้กติกาแล้วเสนอปรับเฉพาะรถที่ใช้ตัวเลขเดิมของร้าน และเฉพาะช่องที่แก้', async () => {
    const { sameAsShop } = await t.load(cars + 'settings/ownRules.ts'), was = { deposit: 5000, km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 5000 }
    const all = [car, { ...car, id: '2', deposit: 9000 }, { ...car, id: '3', status: 'off' }, { ...car, id: '4', km_per_day: null }]
    t.eq(sameAsShop(all, was, was), [])
    t.eq(sameAsShop(all, was, { ...was, deposit: 7000 }).map(x => [x.car.id, x.patch, x.text]), [['1', { deposit: 7000 }, 'เงินประกัน ฿5,000 เป็น ฿7,000'], ['4', { deposit: 7000 }, 'เงินประกัน ฿5,000 เป็น ฿7,000']])
    t.eq(sameAsShop(all, was, { ...was, km_per_day: null }).map(x => [x.car.id, x.patch.km_per_day]), [['1', null], ['2', null]])
    t.eq(sameAsShop(all, { ...was, km_per_day: null }, was).map(x => [x.car.id, x.text]), [['4', 'กม.ต่อวัน ไม่จำกัด เป็น 300']])
    const F = await t.load(cars + 'settings/settingsForm.ts'), form = F.toForm(L.parseCarSettings({})), err = o => F.collect({ ...form, ...o }).errors.vat_from
    t.ok(err({ vat: true, vat_from: '2569-01-01' })); t.eq([err({ vat: true, vat_from: '2026-01-01' }), err({ vat: false, vat_from: '2569-01-01' })], [undefined, undefined])
  })
  t.test('ลูกค้า: ค้นไม่เจอแล้วกดเพิ่ม ฟอร์มมีคำที่ค้นไว้ ; นับเป็นใบเช่า', async () => {
    const B = await t.load(cars + 'customers/CustomerBits.tsx'), src = t.readText(cars + 'customers/CustomersClient.tsx')
    t.eq(B.tripsText({ trips: 3 }).includes('3 ใบเช่า'), true); has(src, ['preset={presetFrom(adding.q)}', 'sessionStorage.setItem(STORE_KEY'], ['เช่า (ครั้ง)'])
  })

  t.test('เวลารับรถที่เติมให้: วันนี้ = ครึ่งชั่วโมงถัดไป วันอื่น = 10:00', async () => {
    const K = await t.load(cars + 'calendar/calendarModel.ts')
    t.eq(K.firstPickup(today, now + 60_000), { day: today, time: '12:30' }); t.eq(K.firstPickup(today, Date.parse(T(26, '07:00'))), { day: today, time: '10:00' })
    t.eq(K.firstPickup('2026-12-30', now), { day: '2026-12-30', time: '10:00' }); t.eq(K.firstPickup(today, Date.parse(T(26, '23:45'))), { day: '2026-12-27', time: '00:00' })
  })
  t.test('ช่วงวันของการเงิน: ที่อยู่ผิดหรืออยู่ในอนาคต = วันนี้ ; พนักงานดูได้ทีละวัน', async () => {
    const { moneyRange } = await t.load(cars + 'money/moneySum.ts'), one = d => ({ from: d, to: d })
    t.eq(moneyRange(undefined, today, true), one(today)); t.eq(moneyRange({ from: '2027-01-01', to: '2027-01-31' }, today, true), one(today))
    t.eq(moneyRange({ from: '2026-12-01', to: '2026-12-20' }, today, true), { from: '2026-12-01', to: '2026-12-20' }); t.eq(moneyRange({ from: '2026-12-01', to: '2026-12-20' }, today, false), one(today))
    t.eq(moneyRange({ from: '2026-12-20', to: '2026-12-20' }, today, false), one('2026-12-20'))
  })
  t.test('สลิปใบที่สอง: ช่องเงินว่างให้ใส่ตามสลิป ; มียอดที่ขอ = เติมให้เหมือนเดิม', async () => {
    const { default: Slip } = await t.load(cars + 'kit/SlipDialog.tsx'), r = rental('booked', { due: 1000, held: 0, deposit: 3000 })
    const s = amount => html(Slip, { rental: r, today, manager: true, onClose() {}, onSaved() {}, onReload() {}, slip: { id: 's', at: NOW, path: 'pay/x', amount, kind: 'rest', state: 'wait', reason: '', by_name: '', done_at: null, dup: null } })
    has(s(4000), ['value="1000"', 'value="3000"', 'เงินเข้าแล้ว บันทึกรับ']); has(s(0), ['ใส่ยอดตามที่เห็นในสลิป', 'ค่าเช่า/มัดจำ'], ['value="1000"', 'value="3000"', 'หน้าลูกค้าขอให้โอน'])
    has(t.readText(cars + 'portal/PayCard.tsx'), ["stage === 'wait' ? { ...slip, amount: 0 } : slip"])
  })
  t.test('หน้าลูกค้า: ปุ่มนำทางเฉพาะที่ที่ยังต้องไป ; ข้อความสัญญาไม่บอกว่าไม่ต้องทำอะไร ; ปุ่มติดต่อร้านชุดเดียว', async () => {
    const { parseMyCar } = await t.load('lib/carsLink.ts'), { default: Trip } = await t.load(cars + 'portal/TripCard.tsx'), { default: Paper } = await t.load(cars + 'portal/ContractCard.tsx'), { default: Notice } = await t.load(cars + 'portal/Notice.tsx')
    const pin = n => `${n} https://www.google.com/maps/search/?api=1&query=13.9,100.6`
    const rent = o => parseMyCar({ state: 'ok', now: NOW, code: 'CR1', status: 'booked', start_at: T(26, '13:00'), end_at: T(28), days: 2, pickup_place: pin('ร้าน'), return_place: pin('สนามบิน'), contract: { state: 'none' }, terms: {}, car: {}, share: {}, ...o }).rent
    const maps = o => html(Trip, { rent: rent(o), late: false, api: { checkPin() {} } }).split('query=13.9').length > 1 ? html(Trip, { rent: rent(o), late: false, api: { checkPin() {} } }) : ''
    const before = maps({}), out = maps({ status: 'out', out_at: T(26, '13:00') }), n = s => s.split('google.com/maps').length - 1
    t.ok(n(before) > 0 && n(out) === n(before) / 2, 'รับรถแล้วเหลือปุ่มของที่คืน'); has(out, ['ร้าน', 'สนามบิน']); t.eq(maps({ status: 'done', out_at: T(24), in_at: T(26) }), '')
    has(html(Paper, { rent: rent({}), now, onOpen() {} }), ['ร้านกำลังเตรียมสัญญา'], ['ยังไม่ต้องทำอะไร'])
    has(html(Paper, { rent: rent({ status: 'hold', hold_until: T(26, '09:00') }), now, onOpen() {} }), ['เลยเวลาเก็บคิวรถแล้ว'])
    has(html(Notice, { kind: 'closed', code: 'CR1' }), ['ลิงก์นี้ปิดแล้ว', 'CR1'], ['tel:'])
    const pay = parseMyCar({ state: 'ok', terms: { promptpay: '0811111111', pay_to: { id: '0811111111', name: 'ชื่อบัญชี' } } }).rent.terms; t.eq(pay.promptpay_name, 'ชื่อบัญชี')
  })
  t.test('บัญชีธนาคาร: มีบัญชีเดียวไม่มีปุ่มเลื่อนลำดับ', async () => {
    const { default: Bank } = await t.load('components/rental/settings/BankAccountsEditor.tsx'), acc = n => Array.from({ length: n }, (_, i) => ({ key: `k${i}`, bank: 'ก', no: '1', name: 'ข' }))
    const s = n => html(Bank, { rows: acc(n), errors: {}, onChange() {} })
    has(s(1), ['ลบบัญชีที่ 1'], ['เลื่อนบัญชี']); has(s(2), ['เลื่อนบัญชีที่ 1 ลง', 'เลื่อนบัญชีที่ 2 ขึ้น'])
  })
  t.test('กล่องและการย้อนกลับ: ร้านเช่ารถใช้กล่องของตัวเองทุกหน้า', () => {
    const files = fs.readdirSync(path.join(t.repo, 'components/cars'), { recursive: true }).map(f => String(f).replaceAll('\\', '/')).filter(f => f.endsWith('.tsx') && !/^kit\/(Confirm|Reason)Dialog/.test(f))
    t.ok(files.length > 60); t.eq(files.filter(f => /(ConfirmDialog|ReasonDialog)'/.test(t.readText(`components/cars/${f}`).split('\n').filter(l => /^import/.test(l) && !l.includes('@/components/cars/kit/') && !l.includes("'./")).join('\n'))), [])
  })
}
