// ===== ร้านเช่ารถ: หน้าใบเช่า (ข้อมูลแต่งขึ้น ไม่แตะเน็ต/ฐานข้อมูล) =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-detail
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })
const ID = '11111111-1111-4111-8111-111111111111', CAR = '22222222-2222-4222-8222-222222222222'
const NOW = Date.parse('2026-12-26T05:00:00Z') // 12:00 เวลาไทย
const at = h => new Date(NOW + h * 3600_000).toISOString()

const car = { id: CAR, plate: '1กข 1234', province: 'กรุงเทพมหานคร', brand: 'BYD', model: 'SEALION 7', year: 2026, color: 'ขาว', seats: 5, fuel: 'ev', gear: 'auto', vin: '', engine_no: '', engine_size: '', features: '',
  rates: [{ min: 1, price: 2500 }, { min: 4, price: 2300 }], deposit: 5000, km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, photos: [], status: 'ready', odo: 1000, tax_due: null, prb_due: null, ins_due: null, ins_company: '', ins_policy: '', ins_class: '', deductible: 5000 }
const customer = { id: ID, kind: 'person', name: 'สมมุติ ทดสอบ', id_no: '1101700000001', contact_name: '', phone: '0812345678', phone2: '', line: 'testline', email: '', address: '', license_no: '', license_kind: '', license_day: null, license_exp: '2026-12-27', sos_name: '', sos_phone: '', id_photo: null, license_photo: null, black: false, black_reason: '', note: '' }
const rental = (over = {}) => ({
  id: ID, code: 'CR6912-001', status: 'booked', car_id: CAR, customer_id: ID, name: customer.name, phone: customer.phone, line: customer.line, black: false, start_at: at(2), end_at: at(74), out_at: null, in_at: null,
  days: 3, day_price: 2500, discount: 200, extras: [{ name: 'เบาะนั่งเด็ก', amount: 200 }], charges: [], total: 7500, deposit: 5000, paid: 1000, held: 0, due: 6500, contract_ok: false, hold_until: null,
  pickup_place: 'สนามบิน', return_place: 'ที่ร้าน', send_by: '', take_by: '', km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 5000, dest: '', drivers: [], source: '', note: '', out_info: null, in_info: null, cancel_reason: '', created_by: '', created_at: at(-48), updated_at: '2026-12-25T05:00:00.123456+00:00',
  customer, payments: [], contracts: [], logs: [], next: null, ...over,
})
const pay = (over = {}) => ({ id: 'p1', booking_id: ID, kind: 'rent', amount: 1000, method: 'transfer', paid_on: '2026-12-26', slip: null, note: '', by_id: null, by_name: 'พนักงานสมมุติ', created_at: at(-1), void_at: null, void_by: '', void_reason: '', ...over })
const out_info = { odo: 1000, energy: 90, by: 'คนส่งสมมุติ', checks: [{ name: 'ไฟหน้า', ok: false, note: 'แตก' }, { name: 'ยาง', ok: true }], photos: [{ spot: 'มุมหน้าซ้าย', path: `rent/${ID}/a.jpg` }], damage: 'รอยกันชน', sign: 'M1 1L2 2L3 3L4 4L5 5L6 6' }

export default async function (t) {
  installTsxHooks()
  globalThis.__detail = []
  registerHooks({
    resolve(specifier, context, next) {
      const from = context.parentURL ?? ''
      if (/\/(components|app|lib)\//.test(from)) {
        if (specifier === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, context)
        if (specifier === 'next/navigation') return js('export const usePathname=()=>"/cars";export const useRouter=()=>({refresh(){},push(){},replace(){}})')
        // ใช้ carsRpc ชุดแยกของไฟล์นี้ (ชุดทดสอบอื่นในโปรเซสเดียวกันมีฐานข้อมูลปลอมคนละแบบ)
        if (specifier === '@/lib/carsRpc' && from.includes('/cars/detail/')) return { url: pathToFileURL(path.join(t.repo, 'lib/carsRpc.ts')).href + '?detail', format: 'module', shortCircuit: true }
        if (specifier === '@/lib/supabase/client') return js(from.endsWith('?detail') ? 'export const createClient=()=>({rpc:(f,a)=>({abortSignal:async()=>globalThis.__detail.shift()(f,a)})})' : 'export const createClient=()=>({})')
      }
      return next(specifier, context)
    },
  })
  const { createElement: h } = createRequire(path.join(t.repo, 'package.json'))('react')
  const { renderToStaticMarkup } = createRequire(path.join(t.repo, 'package.json'))('react-dom/server')
  const D = 'components/cars/detail/'
  const { parseCarBoot, DEFAULT_CAR_SETTINGS } = await t.load('lib/cars.ts')
  const L = await t.load(D + 'logic.ts'), { logView } = await t.load(D + 'logText.ts'), { lineText, lineKinds } = await t.load(D + 'lineText.ts')
  const { default: Detail } = await t.load(D + 'RentalDetailClient.tsx'), { default: Extend } = await t.load(D + 'ExtendDialog.tsx'), { ChargesDialog, AssignDialog } = await t.load(D + 'EditDialogs.tsx')
  const boot = (over = {}) => parseCarBoot({ now: at(0), today: '2026-12-26', manager: false, me: 'ก', settings: {}, cars: [car], ...over })
  const page = (r, manager = false, b = boot()) => renderToStaticMarkup(h(Detail, { boot: b, initial: r, canManage: manager }))
  const step = r => { const s = L.nextStep(r, NOW); return [s.act, s.kind, s.label] }

  t.test('ขั้นต่อไปมีอย่างเดียวและตรงสถานะ', () => {
    t.eq(step(rental({ status: 'hold', hold_until: at(5) })), ['pay', 'rent', 'รับมัดจำ'])
    t.eq(L.nextStep(rental({ status: 'hold', hold_until: at(-1) }), NOW).tone, 'warn', 'ล็อกคิวหมดเวลา')
    t.eq(step(rental()), ['sign', undefined, 'เซ็นสัญญา'])
    t.eq(step(rental({ contract_ok: true })), ['handover', undefined, 'เริ่มส่งรถ'])
    t.eq(step(rental({ status: 'out', end_at: at(-3) })), ['handover', undefined, 'รับรถคืน'])
    t.eq(step(rental({ status: 'done', due: 1200, held: 5000 })), ['pay', 'deposit_use', 'หักจากเงินประกัน'])
    t.eq(step(rental({ status: 'done', due: 1200, held: 0 })), ['pay', 'rent', 'รับเงินที่ค้าง'])
    t.eq(step(rental({ status: 'done', due: -300, held: 5000 })), ['pay', 'refund', 'คืนเงิน'])
    t.eq(step(rental({ status: 'done', due: 0, held: 5000 })), ['pay', 'deposit_out', 'คืนเงินประกัน'])
    t.eq(step(rental({ status: 'done', due: 0, held: 0 })), [undefined, undefined, undefined])
    t.eq(step(rental({ status: 'cancelled', due: 0, paid: 1000 })), ['pay', 'refund', 'คืนเงิน'])
  })

  t.test('หน้าจองแล้ว: ปุ่มครบ ยอดจากฐานข้อมูล ลิงก์แผนที่ ใบขับขี่หมดอายุ', () => {
    const html = page(rental({ payments: [pay()] }))
    for (const x of ['CR6912-001', 'จองแล้ว', 'BYD SEALION 7', '฿7,500', '฿6,500', '-฿200', 'google.com/maps', 'ใบขับขี่หมดอายุก่อนวันคืนรถ', 'ต่อเวลา / เปลี่ยนเวลาคืน', 'ยกเลิกใบเช่า', `/cars/handover/${ID}`, `/cars/rentals/${ID}/edit`, 'ข้อมูลที่สัญญายังขาด', 'xxxxxxxxx0001']) t.ok(html.includes(x), `ต้องมี ${x}`)
    for (const x of ['1101700000001', 'เฉพาะผู้จัดการ', 'เพิ่ม/แก้ค่าใช้จ่าย', 'VAT 7%']) t.ok(!html.includes(x), `ต้องไม่มี ${x}`)
    t.ok(page(rental(), false, boot({ settings: { vat: true } })).includes('฿7,009.35'), 'แยก VAT')
  })

  t.test('สิทธิ์: พนักงานยกเลิกเงินเก่าและย้อนขั้นตอนไม่ได้', () => {
    const old = rental({ status: 'out', out_at: at(-20), out_info, payments: [pay({ created_at: at(-30) })] })
    t.ok(!page(old).includes('ยกเลิกรายการ') && !page(old).includes('ย้อนเป็น'), 'พนักงาน')
    t.ok(page(old, true).includes('ยกเลิกรายการ') && page(old, true).includes('ย้อนเป็น'), 'ผู้จัดการ')
    t.eq([L.canVoid(pay({ by_id: 'me' }), '2026-12-26', false, 'me'), L.canVoid(pay({ by_id: 'x' }), '2026-12-26', false, 'me'), L.canVoid(pay({ by_id: 'x' }), '2026-12-26', true, 'me'), L.canVoid(pay({ void_at: at(0) }), '2026-12-26', true, 'me')], [true, false, true, false], 'ของตัวเองวันนี้ / ของคนอื่น / ผู้จัดการ / ยกเลิกไปแล้ว')
    t.ok(!page(old, true).includes('ยกเลิกใบเช่า'), 'ส่งรถแล้วยกเลิกไม่ได้')
  })

  t.test('บันทึกส่ง-รับรถ: เทียบกัน ระยะทางเกิน จุดที่ไม่ผ่าน ขั้นตอนที่ข้าม', () => {
    const html = page(rental({ status: 'done', out_at: at(-80), in_at: at(-1), out_info, in_info: { odo: 2000, energy: 40, sign: '', photos: null }, held: 5000, due: 0,
      logs: [{ id: 9, at: at(-1), by_name: 'ผจก', what: 'out>done', data: { odo: 2000, skip: 'รูปรถ, ลายเซ็นลูกค้า - ลูกค้ารีบขึ้นเครื่อง' } }] }))
    for (const x of ['ใช้ไป 1,000 กม. จากสิทธิ์ 900 กม. เกิน 100 กม.', 'แบต/น้ำมันลดลง 50%', 'ไม่ผ่าน: ไฟหน้า (แตก)', 'รอยกันชน', 'ข้ามขั้นตอน: รูปรถ, ลายเซ็นลูกค้า', 'ลูกค้ารีบขึ้นเครื่อง', 'ดูรูปเทียบ']) t.ok(html.includes(x), `ต้องมี ${x}`)
    t.eq(L.photoPairs([{ spot: 'ข', path: '1' }, { spot: '', path: '2' }], [{ spot: 'ก', path: '3' }, { spot: 'ข', path: '4' }], ['ก', 'ข', 'ค']), [{ spot: 'ก', out: [], back: ['3'] }, { spot: 'ข', out: ['1'], back: ['4'] }, { spot: '', out: ['2'], back: [] }])
  })

  t.test('ข้อมูลว่างหรือแปลกไม่ทำให้หน้าล้ม', () => {
    t.ok(page(rental({ customer: { ...customer, phone: '', line: '', license_exp: null }, phone: '', line: '', pickup_place: '', out_info: {}, status: 'out', logs: [{ id: 1, at: at(0), by_name: '', what: 'อะไรใหม่', data: null }, { id: 2, at: at(0), by_name: '', what: 'new_thing', data: [1] }] }), true, boot({ cars: [] })).includes('รถไม่มีชื่อ'))
    t.ok(page(rental({ status: 'cancelled', due: 0, paid: 0, cancel_reason: 'ลูกค้าขอยกเลิก' }), true).includes('กู้คืนใบที่ยกเลิก'))
  })

  t.test('ประวัติเป็นภาษาคน', () => {
    const v = (what, data) => { const x = logView({ id: 1, at: at(0), by_name: '', what, data }, [car]); return [x.title, ...x.lines] }
    t.eq(v('edit', { days: [3, 5], km_per_day: [300, null], charges: [[], [{ name: 'ใบสั่ง', amount: 500 }]], end_at: ['2026-12-29T07:00:00+00:00', '2026-12-31T07:00:00+00:00'] }),
      ['แก้ไขใบเช่า', 'จำนวนวัน: 3 วัน → 5 วัน', 'ระยะทางต่อวัน: 300 กม. → ไม่จำกัด', 'ค่าใช้จ่ายเพิ่ม: ไม่มี → ใบสั่ง ฿500', 'เวลาคืนรถ: อ. 29 ธ.ค. 14:00 → พฤ. 31 ธ.ค. 14:00'])
    t.eq(v('pay:deposit_in', { amount: 5000, method: 'cash' }), ['รับเงินประกัน ฿5,000', 'เงินสด'])
    t.eq(v('void:rent', { amount: 1000, reason: 'ลงซ้ำ' }), ['ยกเลิกรายการรับค่าเช่า/มัดจำ ฿1,000', 'เหตุผล: ลงซ้ำ'])
  })

  t.test('ข้อความ LINE: มัดจำเมื่อยังล็อกคิว บัญชีร้าน และไม่ทวงเมื่อไม่มียอดค้าง', () => {
    const s = { ...DEFAULT_CAR_SETTINGS, shop_name: 'ร้านสมมุติ', banks: [{ bank: 'ธนาคารสมมุติ', no: '000-0-00000-0', name: 'ร้านสมมุติ' }] }
    const text = lineText('confirm', rental({ status: 'hold', hold_until: at(5), paid: 0, due: 7500 }), car, s)
    for (const x of ['ทะเบียน 1กข 1234', 'รับรถ: ส. 26 ธ.ค. 69 14:00 น.', 'ที่: สนามบิน', 'รวม ฿7,500', 'เงินประกัน ฿5,000', 'โอนมัดจำ ฿1,000', '000-0-00000-0']) t.ok(text.includes(x), `ต้องมี ${x}\n${text}`)
    const owe = o => lineText('due', rental({ status: 'booked', paid: 1000, due: 6500, deposit: 5000, held: 0, ...o }), car, s)
    t.ok(owe().includes('เงินประกันที่ยังไม่ได้วาง ฿5,000') && owe().includes('รวมที่ต้องโอน ฿11,500'), owe())
    t.ok(owe({ held: 2000 }).includes('รวมที่ต้องโอน ฿9,500') && !owe({ held: 5000 }).includes('รวมที่ต้องโอน') && !owe({ status: 'done' }).includes('เงินประกันที่ยัง'))
    t.ok(!/undefined|null|NaN/.test(text + lineText('back', rental({ status: 'out' }), undefined, DEFAULT_CAR_SETTINGS)))
    t.eq([lineKinds(rental({ status: 'done', due: 0 })), lineKinds(rental({ status: 'out' }))], [[], ['back', 'due', 'confirm']])
  })

  t.test('ต่อเวลา: คิวถัดไปที่หมดเวลาล็อกไม่กัน และป็อปอัปเปิดได้', () => {
    const next = { ...rental({ id: CAR, code: 'CR6912-002', start_at: at(60) }) }
    const show = n => renderToStaticMarkup(h(Extend, { rental: rental({ next: n }), car, settings: DEFAULT_CAR_SETTINGS, now: NOW, onClose() {}, onSaved() {}, onReload() {} }))
    t.ok(show(next).includes('รถติดคิว CR6912-002'))
    t.ok(!show({ ...next, status: 'hold', hold_until: at(-1) }).includes('รถติดคิว'))
    t.ok(renderToStaticMarkup(h(ChargesDialog, { rental: rental({ status: 'done' }), settings: DEFAULT_CAR_SETTINGS, onClose() {}, onSaved() {}, onReload() {} })).includes('ใบสั่งจราจร'))
    const out = renderToStaticMarkup(h(AssignDialog, { rental: rental({ status: 'out' }), staff: ['เอ'], onClose() {}, onSaved() {}, onReload() {} }))
    t.ok(out.includes('คนรับรถคืน') && !out.includes('คนส่งรถ'), 'ส่งรถแล้วเปลี่ยนได้แต่คนรับคืน')
  })

  t.test('บันทึกแล้วเน็ตหลุด: อ่านใบจริงมาเทียบ ไม่บอกว่าพลาดถ้าเข้าไปแล้ว', async () => {
    const lost = () => { throw new TypeError('Failed to fetch') }
    const saved = { ...rental(), end_at: '2026-12-30T07:00:00+00:00', days: 4, updated_at: 'ใหม่' }
    globalThis.__detail.push(lost, () => ({ data: saved, error: null }))
    t.eq((await L.editRental(rental(), { end_at: '2026-12-30T07:00:00.000Z', days: 4 })).ok, true, 'เข้าไปแล้ว')
    globalThis.__detail.push(lost, () => ({ data: rental(), error: null }))
    t.eq((await L.editRental(rental(), { days: 4 })).ok, false, 'ยังไม่เข้า')
    globalThis.__detail.push(() => ({ data: null, error: { code: 'CR409', message: 'มีคนแก้ใบเช่านี้ไปแล้ว' } }), () => ({ data: { ...rental(), days: 9, updated_at: 'ใหม่' }, error: null }))
    t.eq((await L.editRental(rental(), { days: 4 })).stale, true, 'คนอื่นแก้')
  })

  t.test('หน้าเปิดได้เฉพาะพนักงานร้าน', () => {
    const src = t.readText('app/(cars)/cars/rentals/[id]/page.tsx')
    t.ok(src.indexOf('await requireCar()') < src.indexOf('createClient()\n  const [boot') && src.includes('notFound()'))
  })
}
