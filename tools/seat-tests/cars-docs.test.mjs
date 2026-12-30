// ร้านเช่ารถ: เอกสาร (สัญญา ใบตรวจรถ ใบรับเงิน ใบยืนยัน หนังสือแจ้งชื่อผู้ขับ) — ข้อมูลสมมุติทั้งหมด
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

export default async function (t) {
installTsxHooks()
const D = 'components/cars/docs/'
const { DEFAULT_CAR_SETTINGS } = await t.load('lib/cars.ts')
const { bahtText } = await t.load(D + 'carDocKit.tsx')
const { packPages } = await t.load(D + 'paper.tsx')
const { makeDocSnap, snapMoney } = await t.load(D + 'contractData.ts')
const Contract = await t.load(D + 'ContractDoc.tsx'), Inspect = await t.load(D + 'InspectDoc.tsx'), Receipt = await t.load(D + 'ReceiptDoc.tsx')
const Confirm = await t.load(D + 'ConfirmDoc.tsx'), Notice = await t.load(D + 'NoticeDoc.tsx')

const S = { ...DEFAULT_CAR_SETTINGS, shop_name: 'ร้านสมมุติ', lessor_name: 'บริษัท สมมุติ จำกัด', phone: '0812345678', promptpay: '0812345678' }
const CAR = { id: 'c', plate: '1กข 1234', province: 'กรุงเทพมหานคร', brand: 'BYD', model: 'SEALION 7', year: 2025, color: 'ขาว', seats: 5, fuel: 'ev', gear: 'auto', vin: 'VIN0', engine_no: 'E0', engine_size: '230 กิโลวัตต์', photos: [], rates: [], odo: 12500, tax_due: null, prb_due: null, ins_due: null, ins_company: '', ins_policy: '', ins_class: '' }
const pay = (id, kind, amount, at, x = {}) => ({ id, kind, amount, method: 'transfer', paid_on: at.slice(0, 10), created_at: at, note: '', by_name: 'พนักงาน ก', void_at: null, void_reason: '', ...x })
const R = {
  id: 'r', code: 'CR6912-001', status: 'booked', start_at: '2026-12-28T03:00:00Z', end_at: '2026-12-31T03:00:00Z', out_at: null, in_at: null, days: 3, day_price: 2500, discount: 0, extras: [{ name: 'เบาะนั่งเด็ก', amount: 200 }], charges: [],
  total: 7700, deposit: 5000, paid: 1000, held: 0, due: 6700, km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 5000, dest: '', drivers: [], pickup_place: 'ที่ร้าน', return_place: 'ที่ร้าน', hold_until: null, out_info: null, in_info: null, contracts: [],
  payments: [pay('p2', 'deposit_in', 5000, '2026-12-28T03:00:00Z', { method: 'cash' }), pay('p1', 'rent', 1000, '2026-12-26T03:00:00Z')],
  customer: { kind: 'person', name: 'ลูกค้า สมมุติ', id_no: '', contact_name: '', phone: '0898765432', phone2: '', email: '', address: '', license_no: '', license_kind: '', license_day: null, license_exp: null, sos_name: '', sos_phone: '' },
}
const html = (C, p) => renderToStaticMarkup(h(C, p)).replace(/<style>.*?<\/style>/gs, '')
const plain = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const has = (name, s, ...words) => t.test(name, () => { for (const w of words) t.ok(s.includes(w), `ต้องมี "${w}"`); t.ok(!/undefined|NaN|\[object/.test(s), 'มีค่าหลุด') })
const hasNot = (name, s, ...words) => t.test(name, () => { for (const w of words) t.ok(!s.includes(w), `ต้องไม่มี "${w}"`) })

for (const [n, want] of [[0, 'ศูนย์บาทถ้วน'], [1, 'หนึ่งบาทถ้วน'], [11, 'สิบเอ็ดบาทถ้วน'], [21, 'ยี่สิบเอ็ดบาทถ้วน'], [101, 'หนึ่งร้อยเอ็ดบาทถ้วน'], [2500, 'สองพันห้าร้อยบาทถ้วน'], [1250.5, 'หนึ่งพันสองร้อยห้าสิบบาทห้าสิบสตางค์'], [0.25, 'ยี่สิบห้าสตางค์'], [1000001, 'หนึ่งล้านเอ็ดบาทถ้วน'], [21000000, 'ยี่สิบเอ็ดล้านบาทถ้วน'], [-200, 'ลบสองร้อยบาทถ้วน'], [7476.64, 'เจ็ดพันสี่ร้อยเจ็ดสิบหกบาทหกสิบสี่สตางค์']]) t.test(`ตัวอักษร ${n}`, () => t.eq(bahtText(n), want))

t.test('แบ่งหน้า: ก้อนที่ติดกันย้ายไปด้วยกัน', () => {
  t.eq(packPages([500, 400, 300], [false, false, false], [], 1000), [0, 2])
  t.eq(packPages([500, 400, 300], [false, true, false], [], 1000), [0, 1], 'ข้อสุดท้ายไปกับช่องเซ็น')
  t.eq(packPages([500, 400, 30, 300], [false, true, true, false], [], 1000), [0, 1])
  t.eq(packPages([1500, 200], [true, false], [], 1000), [0, 1], 'ก้อนยาวเกินหน้าไม่วนไม่จบ')
  t.eq(packPages([600, 390, 10, 965, 20], [], [true, true, true, true, true], 1000), [0, 3, 4], 'เผื่อหัวตารางที่ขึ้นซ้ำ')
})
t.test('ตัวหนังสือบนกระดาษสัญญาไม่เล็กกว่าที่วัดผ่านเกณฑ์ (2 มม. / 11 ตัวต่อนิ้ว)', () => {
  const css = t.readText(D + 'paper.tsx')
  const sizes = [...css.matchAll(/font-size: ([\d.]+)px/g)].map(m => Number(m[1]))
  t.ok(sizes.length > 0 && Math.min(...sizes) >= 15.7, sizes.join())
  t.ok(/^\.cdoc \{.*letter-spacing: 0\.105em/m.test(css), 'ระยะห่างตัวอักษร')
  t.ok(!/fontSize/.test(t.readText(D + 'ContractDoc.tsx') + t.readText(D + 'InspectDoc.tsx') + t.readText(D + 'NoticeDoc.tsx')), 'ห้ามตั้งขนาดเอง')
})

// สัญญา
const snap = makeDocSnap({ ...R, held: 5000 }, CAR, S, 'สนามบินสมมุติ')
const SIGN = 'M10 10L40 90L80 20L120 80'
const signed = { snap, signs: { customer: SIGN, shop: SIGN, names: { customer: 'ลูกค้า สมมุติ', shop: 'พนักงาน ก', witness1: 'พยาน หนึ่ง' } }, meta: { no: 2, sha: 'ab12cd', at: '2026-12-28T03:05:00Z', by: 'พนักงาน ก' } }
const done = html(Contract.default, { mode: 'print', cuts: [0, 5], ...signed })
has('สัญญาที่เซ็นแล้ว', plain(done), 'ทำที่ สนามบินสมมุติ', 'วันจันทร์ที่ 28 ธ.ค. 2569', 'ฉบับผู้ให้เช่า', 'ฉบับผู้เช่า', 'หน้า 1/2', 'หน้า 2/2', 'ห้าพันบาทถ้วน', 'ครั้งที่ 2', 'AB12CD', 'พยาน หนึ่ง', 'ใบตรวจสภาพรถ', 'รับแล้ว', '(โอน)')
has('พิมพ์ฉบับที่ลูกค้ายังไม่เซ็น: ไม่มีชื่อผู้ลงนามแทนบริษัท = เส้นว่าง', plain(html(Contract.default, { mode: 'print', cuts: null, snap, signs: { customer: '', shop: SIGN, names: { customer: '', shop: 'เจ้าของ สมมุติ' } }, meta: null })), '(เจ้าของ สมมุติ)', '(....')
hasNot('ฉบับที่ยังไม่เซ็นไม่พิมพ์ชื่อเดาใต้เส้น', plain(html(Contract.default, { mode: 'print', cuts: null, snap, signs: { customer: '', shop: SIGN, names: { customer: '', shop: 'เจ้าของ สมมุติ' } }, meta: null })), '(ลูกค้า สมมุติ)')
t.test('สองฉบับข้อความเหมือนกัน', () => {
  const [a, b] = done.replace(/^<div[^>]*>/, '').split(/(?=<div data-copy="1")/).reduce((o, x, i) => { o[i ? 1 : 0] += x; return o }, ['', ''])
  const text = (x, i) => plain(x).replaceAll(Contract.COPIES[i], '').trim()
  t.ok(text(a, 0).length > 5000); t.eq(text(a, 0), text(b, 1))
})
t.test('ข้อสุดท้ายติดกับช่องเซ็น', () => { const all = Contract.contractBlocks(snap, null, null, null, ''); t.ok(all[all.length - 2].glue && !all[all.length - 1].glue) })
const blank = plain(html(Contract.default, { mode: 'print', snap: makeDocSnap(R, CAR, S), signs: null, meta: null }))
has('ยังไม่เซ็น: เส้นว่างให้เขียน', blank, 'ทำที่ ....', 'วันที่ ....', '(....', 'ผู้เช่า'); hasNot('ยังไม่เซ็น: ไม่มีรหัส', blank, 'SHA', 'หน้า 1')
const { place, pay: _pay, ...old } = snap
has('สัญญาเก่าไม่มีสถานที่/วิธีชำระ', plain(html(Contract.default, { mode: 'view', cuts: null, ...signed, snap: old })), 'CR6912-001', 'ทำที่ ....')
t.test('VAT ในตารางเงินเฉพาะร้านที่จด', () => {
  t.eq(snapMoney(snap).some(l => l.name.includes('ภาษี')), false)
  const v = snapMoney(makeDocSnap(R, CAR, { ...S, vat: true }))
  t.near(v.find(l => l.name.includes('ก่อนภาษี')).amount + v.find(l => l.name.startsWith('ภาษี')).amount, 7700, 0.001)
})

// ใบตรวจรถ
const info = (odo, energy, ok, x = {}) => ({ odo, energy, by: 'พนักงาน ก', sign: SIGN, damage: '', checks: [{ name: 'กันชนหน้า', ok, note: ok ? '' : 'รอยครูด' }], photos: [{ spot: 'มุมหน้าซ้าย', path: 'rent/r/1.jpg' }], ...x })
const back = { ...R, status: 'done', out_at: R.start_at, in_at: '2026-12-31T05:30:00Z', out_info: info(12500, 100, true), in_info: info(13230, 62, false, { damage: 'กันชนครูด' }) }
const sheet = (kind, rental) => plain(html(Inspect.default, { mode: 'print', cuts: null, kind, rental, car: CAR, settings: S, photos: {} }))
has('ใบรับคืนเทียบกับตอนส่ง', sheet('in', back), '12,500 กม.', '13,230 กม.', 'ใช้ไป 730 กม.', '-38%', 'ช้า 2 ชม. 30 นาที', 'รอยครูด', 'กันชนครูด', 'มุมหน้าซ้าย', 'ไม่มีรูปในเอกสาร')
has('ยังไม่ส่งรถ = แบบฟอร์มว่างครบรายการ', sheet('out', R), 'ไม่ปกติ', 'สายชาร์จ', 'พยาน'); has('ข้อมูลไม่ครบก็เปิดได้', sheet('in', { ...back, out_info: null, in_info: {} }), 'ตอนรับคืน')

// ใบรับเงิน
const rec = (p, s = S, r = R) => plain(html(Receipt.default, { mode: 'image', rental: r, car: CAR, settings: s, payment: p, logoSrc: null, now: '2026-12-28T04:00:00Z' }))
const [dep, rent] = R.payments, V = { ...S, vat: true }
has('ใบรับเงินประกัน', rec(dep, V), 'ใบรับเงินประกัน', 'CR6912-001-R2', 'ไม่ใช่ค่าเช่าและไม่ใช่รายได้', 'ห้าพันบาทถ้วน', 'เงินสด', 'ไม่ใช่ใบกำกับภาษี'); hasNot('เงินประกันไม่แยก VAT', rec(dep, V), 'ภาษีมูลค่าเพิ่ม')
has('ใบรับค่าเช่าร้านจด VAT', rec(rent, V), 'CR6912-001-R1', '฿934.58', '฿65.42'); hasNot('ร้านไม่จด VAT', rec(rent), 'ภาษีมูลค่าเพิ่ม')
has('คืนเงินประกัน', rec(pay('p3', 'deposit_out', 4400.5, '2026-12-31T06:00:00Z')), 'หลักฐานการคืนเงินประกัน', 'ผู้รับเงินคืน')
has('รายการที่ยกเลิก', rec({ ...rent, void_at: '2026-12-27T00:00:00Z', void_reason: 'ลงผิด' }), 'ยกเลิกแล้ว', 'ลงผิด')

// ลายเซ็นร้านที่บันทึกไว้: ขึ้นทุกใบที่มีช่องลงชื่อร้าน ; ใบที่ยกเลิกและแบบฟอร์มว่างไม่ขึ้น
{
  const { smooth } = await t.load('components/cars/kit/Signature.tsx')
  const OWN = 'M5 5L55 95L95 15L150 70L200 20', B = { ...S, sign_name: 'เจ้าของ สมมุติ', sign_ink: OWN }, d = smooth(OWN)
  const raw = (C, p) => html(C, p), count = s => s.split(`d="${d}"`).length - 1
  const receipt = (p, s = B) => raw(Receipt.default, { mode: 'image', rental: R, car: CAR, settings: s, payment: p, logoSrc: null, now: '2026-12-28T04:00:00Z' })
  const inspect = (kind, rental, s = B) => raw(Inspect.default, { mode: 'print', cuts: null, kind, rental, car: CAR, settings: s, photos: {} })
  const notice = s => raw(Notice.default, { mode: 'print', cuts: null, rental: R, car: CAR, settings: s, today: '2026-12-30', form: { day: '', time: '', no: '', place: '', unit: '', offence: '', got: '', who: -1 } })
  t.test('ลายเซ็นร้านขึ้นเองทุกเอกสาร', () => {
    t.eq([count(receipt(rent)), count(receipt(dep)), count(inspect('out', back)), count(inspect('in', back)), count(notice(B))], [1, 1, 1, 1, 1])
    t.eq([count(receipt({ ...rent, void_at: '2026-12-27T00:00:00Z', void_reason: 'ลงผิด' })), count(inspect('out', R))], [0, 0], 'ยกเลิกแล้ว / แบบฟอร์มว่าง')
    for (const s of [S, { ...B, sign_name: '' }]) t.eq([receipt(rent, s), inspect('out', back, s), notice(s)].map(x => x.includes(d)), [false, false, false], 'ยังไม่ได้บันทึก = เส้นว่างเหมือนเดิม')
  })
  has('ใบรับเงินยังบอกคนบันทึก', plain(receipt(rent)), '(เจ้าของ สมมุติ)', 'ผู้รับเงิน', 'ผู้บันทึก พนักงาน ก'); hasNot('เจ้าของบันทึกเอง ไม่ต้องบอกซ้ำ', plain(receipt({ ...rent, by_name: 'เจ้าของ สมมุติ' })), 'ผู้บันทึก')
  has('ใบตรวจรถยังบอกคนส่ง', plain(inspect('out', back)), 'ผู้ให้เช่า (ผู้ส่งมอบ พนักงาน ก)', '(เจ้าของ สมมุติ)'); has('ใบตรวจรถยังบอกคนรับ', plain(inspect('in', back)), 'ผู้ให้เช่า (ผู้รับคืน พนักงาน ก)')
  t.test('วาดลายเซ็นเป็นเส้นโค้ง: จุดหัวท้ายเดิม ข้อมูลแปลกไม่แตะ', () => {
    t.eq(smooth('M0 0L10 10L20 0'), 'M0 0L5 5Q10 10 15 5L20 0')
    t.eq(smooth('M1 2L1 2'), 'M1 2L1 2'); t.eq(smooth('M0 0L10 10L20 0 M5 5L5 5'), 'M0 0L5 5Q10 10 15 5L20 0M5 5L5 5', 'หลายเส้น')
    for (const x of ['', 'M1 2L3', 'M1 2L3 4 5']) t.eq(smooth(x), x)
  })
}

// ใบยืนยัน
const choices = (x, s = S) => Confirm.payChoices({ ...R, ...x }, s).map(c => [c.label, c.amount])
t.test('ยอดที่ให้จ่ายตอนนี้', () => {
  t.eq(choices({}), [['ค่าเช่าที่เหลือ', 6700], ['ค่าเช่าและเงินประกัน', 11700]])
  t.eq(choices({ status: 'hold', paid: 0, due: 7700 })[0], ['มัดจำจอง', 1000]); t.eq(choices({ status: 'hold', paid: 0, due: 800 })[0], ['ค่าเช่าทั้งหมด', 800])
  // ค่าเริ่มต้นตรงกับที่ลูกค้าเห็นในลิงก์: ยังไม่ถึงช่วงวันรับรถ = ไม่ขอยอด
  const N = Date.parse('2026-12-01T05:00:00Z'), day = n => new Date(N + n * 86400_000).toISOString(), first = x => Confirm.firstChoice({ ...R, ...x }, S, N)
  t.eq([first({ status: 'booked', start_at: day(14) }), first({ status: 'booked', start_at: day(1) }), first({ status: 'booked', paid: 0, due: 7700, start_at: day(14) }), first({ status: 'hold', paid: 0, due: 7700, start_at: day(14) }), first({ status: 'hold', paid: 0, due: 800, start_at: day(14) }), first({ status: 'done', due: 300, held: 5000 }), first({ status: 'done', due: 300, held: 0 })],
    ['', 'ค่าเช่าและเงินประกัน', 'มัดจำจอง', 'มัดจำจอง', 'ค่าเช่าทั้งหมด', '', 'ค่าเช่าที่เหลือ'])
  t.eq(choices({ due: 0, held: 5000 }), []); t.eq(choices({ due: 0 }), [['เงินประกัน', 5000]]); t.eq(choices({ status: 'done', due: 300, held: 0 }), [['ค่าเช่าที่เหลือ', 300]]); t.eq(choices({ status: 'cancelled' }), [])
})
const conf = (r, p = null, s = S) => plain(html(Confirm.default, { mode: 'image', rental: r, car: CAR, settings: s, pay: p, logoSrc: null, carSrc: null, qrSrc: null }))
has('ใบยืนยัน', conf(R, { label: 'ค่าเช่าที่เหลือ', amount: 6700 }), 'ใบยืนยันการจองรถ', '฿6,700.00', 'ใบขับขี่', 'ชั่วโมงละ ฿200', 'วันละ 300 กม.', '081-234-5678')
has('ใบยืนยันรถไฟฟ้า', conf(R), 'แบตเตอรี่: คืนได้เมื่อแบตเหลือ 60% ขึ้นไป'); hasNot('รถไฟฟ้าไม่บอกให้คืนเต็ม', conf(R), 'รับเต็ม คืนเต็ม')
t.test('สัญญา: กติกาแบตตามชนิดรถ และข้อความไม่ขัดกันเอง', () => {
  const energy = (car, s = S) => { const x = makeDocSnap(R, car, s); return { body: x.clauses.find(c => c.title === 'น้ำมันและแบตเตอรี่').body, rule: x.terms.energy_rule } }
  const ev = energy(CAR), gas = energy({ ...CAR, fuel: 'petrol' })
  t.ok(ev.body.includes('คืนได้เมื่อแบตเหลือ 60% ขึ้นไป') && ev.rule.includes('60%') && !ev.body.includes('คืนรถในระดับเดียวกัน'), ev.body)
  const out = (o) => makeDocSnap({ ...R, out_info: { energy: 80, energy_min: 60, rule: { grace_hours: 1, late_day_after: 5, energy_fee: 5 }, ...o } }, CAR, { ...S, energy_min: 40, grace_hours: 3, energy_fee: 20 })
  t.eq([out({}).terms.energy_min, out({}).terms.grace_hours, out({}).terms.energy_fee, JSON.stringify(out({}).clauses).includes('60%'), JSON.stringify(out({}).clauses).includes('40%'), out({ energy: 50 }).terms.energy_min], [60, 1, 5, true, false, 50], 'เซ็นใหม่ตอนรถออกแล้ว = กติกาชุดที่ใช้คิดเงินจริง ไม่ใช่ตั้งค่าใหม่')
  t.eq([makeDocSnap(R, CAR, S).terms.energy_min, makeDocSnap(R, { ...CAR, fuel: 'petrol' }, S).terms.energy_min], [60, 0], 'เก็บเกณฑ์ไว้ในสัญญา')
  t.ok(gas.body.includes('รับเต็ม คืนเต็ม') && gas.rule === 'รับเต็ม คืนเต็ม', gas.body)
  // ร้านที่เคยกดบันทึกข้อสัญญาไว้มีประโยคเดิมติดอยู่
  const old = 'หัวเรื่อง และผู้เช่าคืนรถในระดับเดียวกัน ถ้าตอนส่งมอบไม่เต็ม ให้บันทึกระดับจริงไว้และผู้เช่าคืนที่ระดับนั้น ถ้าคืนต่ำกว่าที่รับไป ร้านเรียกเก็บได้ ข้อความของร้าน'
  const fixed = energy(CAR, { ...S, clauses: [{ title: 'น้ำมันและแบตเตอรี่', body: old }] }).body
  t.ok(!fixed.includes('คืนรถในระดับเดียวกัน') && fixed.startsWith('หัวเรื่อง และบันทึกระดับจริงไว้') && fixed.endsWith('ข้อความของร้าน'), fixed)
})
has('ข้อสัญญาที่ร้านเขียนเอง: ไม่เดากติกายกเลิก', conf(R, null, { ...S, clauses: [{ title: 'x', body: 'y' }] }), 'ตามข้อตกลงในสัญญาเช่า')
hasNot('ยกเลิกแล้วไม่เรียกเก็บเงิน', conf({ ...R, status: 'cancelled' }), 'ยอดที่ต้องชำระ', 'สิ่งที่ต้องนำมา')

// หนังสือแจ้งชื่อผู้ขับ
const note = (who, x = {}) => plain(html(Notice.default, { mode: 'print', cuts: null, rental: { ...R, drivers: [{ name: 'ผู้ขับ คนที่สอง', phone: '0811111111', license_no: '55000001' }] }, car: CAR, settings: S, today: '2026-12-30', form: { day: '', time: '', no: '', place: '', unit: '', offence: '', got: '', who, ...x } }))
has('แจ้งชื่อผู้เช่า', note(-1, { day: '2026-12-29', time: '14:30', no: 'A-1' }), 'ลูกค้า สมมุติ', '29/12/2569 เวลา 14:30 น.', 'A-1', '1กข 1234', 'CR6912-001'); has('แจ้งชื่อผู้ขับเพิ่ม', note(0), 'ผู้ขับ คนที่สอง', '55000001', '....')
}
