// ===== ร้านเช่ารถ: หน้ารถ (สถานะตอนนี้ แบบฟอร์ม ตารางราคา กำไรต่อคัน รูปโฆษณา) — ไม่แตะเน็ต/ฐานข้อมูล ชื่อและเบอร์แต่งขึ้น =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-fleet
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })
const NOW = '2026-12-27T05:00:00Z' // เที่ยงวันเวลาไทย
const now = Date.parse(NOW)
const RATES = [{ min: 1, price: 2500 }, { min: 4, price: 2300 }, { min: 8, price: 2200 }, { min: 15, price: 2000 }]

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(specifier, context, next) {
      if (/\/(components|app|lib)\//.test(context.parentURL ?? '')) {
        if (specifier === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, context)
        if (specifier === 'next/dynamic') return js('export default () => () => null')
        if (specifier === 'next/navigation') return js('export const usePathname=()=>"/cars";export const useRouter=()=>({refresh(){},push(){},replace(){}})')
        if (specifier === '@/lib/supabase/client') return js('export const createClient=()=>({})')
      }
      return next(specifier, context)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { createElement: h } = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const C = await t.load('lib/cars.ts')
  const M = await t.load('components/cars/fleet/fleetModel.ts')
  const P = await t.load('components/cars/fleet/posterModel.ts')
  const page = async (f, props) => renderToStaticMarkup(h((await t.load(`components/cars/fleet/${f}.tsx`)).default, props)).replace(/&quot;/g, '"')

  const car = {
    id: 'c1', plate: '1กข 1234', province: 'กรุงเทพมหานคร', brand: 'BYD', model: 'SEALION 7', year: 2026, color: 'ขาว', seats: 5, fuel: 'ev', gear: 'auto', vin: 'VIN1', engine_no: 'E1',
    engine_size: '230 กิโลวัตต์', features: 'กล้องรอบคัน, หลังคากระจก', rates: RATES, deposit: 5000, km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, photos: [], status: 'ready', odo: 1000,
    tax_due: '2027-01-10', prb_due: '2026-12-20', ins_due: '2027-12-01', ins_company: '', ins_policy: '', ins_class: '', deductible: 5000, service_day: null, service_odo: null, note: '', sort: 1,
    created_at: NOW, updated_at: NOW,
  }
  const boss = { ...car, owner_name: '', buy_day: null, buy_price: 100000, month_cost: 18000 }
  const row = (id, status, start_at, end_at, o = {}) => ({ id, code: id, status, car_id: 'c1', customer_id: 'u', name: 'ลูกค้าสมมุติ', phone: '0812345678', line: '', black: false, start_at, end_at, out_at: null, in_at: null, days: 2, total: 5000, deposit: 5000, paid: 5000, held: 0, due: 0, contract_ok: true, hold_until: null, pickup_place: '', return_place: '', send_by: '', take_by: '', created_at: NOW, ...o })
  const settings = C.parseCarSettings({ shop_name: 'ร้านรถสมมุติ', phone: '0812345678', line_id: '@somsi' })
  const boot = (cars, manager = true) => ({ now: NOW, today: '2026-12-27', manager, me: 'ผู้ทดสอบ', settings, cars })
  const none = { rows: [], blocks: [] }

  t.test('สถานะตอนนี้: ว่าง / ถูกเช่า / เลยกำหนด / ล็อกคิวหมดเวลาไม่นับ / กันช่วง / ซ่อม', () => {
    const at = (rows, blocks = [], c = car) => { const x = M.carNow(c, { rows, blocks }, now); return [x.key, x.label, x.late] }
    t.eq(at([]), ['free', 'ว่าง', false])
    t.eq(at([row('a', 'out', '2026-12-26T02:00:00Z', '2026-12-29T02:00:00Z')]), ['out', 'ถูกเช่าอยู่', false])
    t.eq(at([row('a', 'out', '2026-12-20T02:00:00Z', '2026-12-27T02:00:00Z')], [], { ...car, status: 'repair' }), ['out', 'เลยกำหนดคืน', true], 'รถยังไม่กลับมา สำคัญกว่าสถานะซ่อม')
    t.eq(at([row('a', 'hold', '2026-12-27T02:00:00Z', '2026-12-29T02:00:00Z', { hold_until: '2026-12-27T01:00:00Z' })])[0], 'free')
    t.eq(at([row('a', 'booked', '2026-12-27T02:00:00Z', '2026-12-29T02:00:00Z')])[0], 'booked')
    t.eq(at([], [{ id: 'b', car_id: 'c1', start_at: '2026-12-27T01:00:00Z', end_at: '2026-12-28T01:00:00Z', reason: 'ล้างรถ' }])[0], 'stop')
    t.eq(at([], [], { ...car, status: 'off' })[0], 'off')
    t.ok(M.carNow(car, { rows: [row('a', 'booked', '2027-01-05T02:00:00Z', '2027-01-06T02:00:00Z')], blocks: [] }, now).next.startsWith('จองถัดไป'), 'บอกคิวถัดไป')
  })

  t.test('ตารางราคา: ตรวจแบบเดียวกับฐานข้อมูล', () => {
    const err = list => M.parseRates(list.map(([a, b]) => M.newRate(a, b))).errors.map(Boolean)
    t.eq(err([['1', '2500'], ['4', '2,300']]), [false, false])
    t.eq(err([['2', '2500']]), [true], 'ต้องเริ่มที่ 1 วัน')
    t.eq(err([['1', '2500'], ['1', '2300'], ['8', '']]), [false, true, true])
    t.eq(err([['1', '0'], ['4.5', '100'], ['', '100']]), [true, true, true])
    t.eq(M.parseRates(RATES.map(r => M.newRate(String(r.min), String(r.price)))).labels, ['1–3 วัน', '4–7 วัน', '8–14 วัน', '15 วันขึ้นไป'])
  })

  t.test('แบบฟอร์ม: ไม่แก้อะไร = ไม่ส่งอะไร · เว้นว่าง = ค่าของร้าน · พ.ศ. · ไม่จำกัดระยะทาง', () => {
    const save = (p, c = boss) => { const x = M.fromDraft({ ...M.toDraft(c, settings), ...p }, settings); return { errors: x.errors, patch: M.changedOnly(x.patch, c) } }
    t.eq(save({}), { errors: {}, patch: {} })
    t.eq(M.toDraft(boss, settings).deposit, '', 'เท่ากับค่าของร้าน = ช่องว่าง เห็นค่าร้านเป็นตัวจาง')
    t.eq(save({ deposit: '0', year: '2568', unlimited: true, tax_due: '' }).patch, { deposit: 0, year: 2025, km_per_day: null, tax_due: null })
    t.eq(save({ brand: ' ', model: '', seats: '99', odo: '1.5', buy_price: 'x', rates: [M.newRate('2', '5')] }).errors, { brand: 'ใส่ยี่ห้อหรือรุ่นรถก่อน', seats: 'ใส่เลขเต็ม 1 ถึง 60', odo: 'ใส่เลขเต็ม 0 ถึง 3,000,000', buy_price: 'ใส่จำนวนเงินเป็นตัวเลข', rates: 'ตารางราคายังไม่ถูกต้อง' })
    const fresh = save({ brand: 'ทดสอบ' }, null).patch
    t.eq([fresh.deposit, fresh.km_per_day, fresh.odo, fresh.buy_price, fresh.rates], [settings.deposit, 300, 0, null, []], 'รถใหม่ได้ค่าของร้าน')
  })

  t.test('กำไรต่อคัน: ไม่นับที่ยกเลิก · ค่างวดไม่หักซ้ำตอนดูคืนทุน', () => {
    const e = (cat, amount, void_at = null) => ({ cat, amount, void_at })
    const p = M.carProfit(boss, [row('a', 'done', NOW, NOW), row('b', 'cancelled', NOW, NOW, { paid: 1000 })], [e('wash', 500), e('installment', 3000), e('repair', 9999, NOW)])
    t.eq([p.income, p.expense, p.profit, p.paidBack, p.payPct, p.breakEvenDays, p.trips], [6000, 3500, 2500, 5500, 5.5, 9, 1])
    t.eq(M.carProfit({ rates: [] }, [], []), { income: 0, expense: 0, profit: 0, paidBack: 0, payPct: null, breakEvenDays: null, trips: 0, days: 0 })
    t.eq(M.logView({ id: 1, at: NOW, by_name: '', what: 'แก้ข้อมูลรถ', data: { odo: [1000, 2000], tax_due: [null, '2027-01-10'], km_per_day: [null, 300] } }).lines, ['เลขไมล์: 1,000 → 2,000', 'ภาษีรถถึง: 10/01/2570', 'กม. ต่อวัน: ไม่จำกัด → 300'])
    t.eq([M.nextYear('2028-02-29'), M.nextYear('2026-12-27'), M.nextYear('')], ['2029-02-28', '2027-12-27', ''])
  })

  t.test('รายการรถ: เตือนเอกสาร ราคา และปุ่มตามสิทธิ์', async () => {
    const html = await page('FleetClient', { boot: boot([car, { ...car, id: 'c2', rates: [], tax_due: null, prb_due: null }]), cal: none })
    t.ok(['พ.ร.บ. หมดอายุแล้ว 7 วัน', 'ภาษีรถ เหลือ 14 วัน', '฿2,000 – ฿2,500 ต่อวัน', 'ยังไม่ได้ตั้งราคา', '/cars/fleet/c1'].every(x => html.includes(x)), html.slice(0, 300))
    t.ok((await page('FleetClient', { boot: boot([]), cal: none })).includes('/cars/fleet/new'), 'ผู้จัดการเห็นปุ่มเพิ่มรถ')
    t.ok(!(await page('FleetClient', { boot: boot([], false), cal: none })).includes('/cars/fleet/new'), 'พนักงานไม่เห็น')
  })

  t.test('หน้ารถ: พนักงานไม่เห็นเงินและปุ่มต่ออายุ · ข้อมูลว่างไม่พัง', async () => {
    const history = { rows: [row('a', 'done', NOW, NOW)], expenses: [], logs: [] }
    const seen = await page('CarDetailClient', { boot: boot([boss]), car: boss, history, cal: none })
    t.ok(['กำไรสะสม', 'คืนทุนแล้ว 5%', 'ต่ออายุ', 'ประวัติแก้ไข', 'รูปโฆษณา', '/cars/rentals/new?car=c1'].every(x => seen.includes(x)), 'ผู้จัดการ')
    const staff = await page('CarDetailClient', { boot: boot([car], false), car: { ...car, rates: [], features: '' }, history: { rows: [], expenses: [], logs: [] }, cal: none })
    t.ok(!/กำไรสะสม|ต่ออายุ|ประวัติแก้ไข|เจ้าของรถ|ราคาซื้อ/.test(staff) && staff.includes('ยังไม่เคยให้เช่า'), 'พนักงาน')
  })

  t.test('แบบฟอร์มและต่ออายุ: ค่าของร้านเป็นตัวจาง · เตือน รย.11 · วันใหม่ +1 ปี', async () => {
    const form = await page('CarForm', { car: boss, settings })
    t.ok(['ค่าของร้าน ฿5,000', 'รย.11', 'ลบรถ', 'ใช้เมื่อเช่า 4–7 วัน'].every(x => form.includes(x)))
    t.ok(!(await page('CarForm', { car: null, settings })).includes('ลบรถ'), 'รถใหม่ยังลบไม่ได้')
    t.ok((await page('RenewDialog', { car: boss, kind: 'tax', today: '2026-12-27', onClose() {}, onSaved() {} })).includes('value="2028-01-10"'))
  })

  t.test('รูปโฆษณา: ราคาจากฐานข้อมูล เน้นราคาต่ำสุดช่องเดียว · เบอร์จากตั้งค่า · ไม่มีรูป/ไม่มีราคาก็ทำได้', async () => {
    t.eq(P.posterRates(car, [3, 0]), [{ label: '1–3 วัน', price: '฿2,500', best: false }, { label: '15 วันขึ้นไป', price: '฿2,000', best: true }])
    t.eq(P.posterRates({ rates: [{ min: 1, price: 900 }] }, [0, 7]), [{ label: '1 วันขึ้นไป', price: '฿900', best: false }])
    const d = P.posterDefaults(car, settings)
    t.eq([d.headline, d.tagline, d.contact], ['BYD SEALION 7', 'ให้เช่ารถไฟฟ้า 100% | 5 ที่นั่ง', 'LINE @somsi  โทร 081-234-5678'])
    t.ok(P.posterCaption(d, P.posterRates(car, d.rates), 'ร้านรถสมมุติ').includes('4–7 วัน วันละ ฿2,300'))
    const poster = async (kind, rates) => page('Poster', { kind, text: d, rates, shopName: 'ร้านรถสมมุติ', logo: null, shots: [] })
    t.ok((await poster('post', P.posterRates(car, d.rates))).includes('width:1080px;height:1350px') && (await poster('story', [])).includes('สอบถามราคา'))
    t.ok((await page('PosterDialog', { car: { ...car, rates: [] }, settings: C.parseCarSettings(null), onClose() {} })).includes('ยังไม่มีเบอร์หรือ LINE ของร้าน'))
  })
}
