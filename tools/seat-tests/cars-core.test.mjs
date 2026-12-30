// ร้านเช่ารถ: สูตรคิดเงิน วันเวลา และการชนกันของคิว (lib/cars.ts)
import { installTsxHooks } from './lib/tsx-hooks.mjs'

export default async function (t) {
installTsxHooks()
const C = await t.load('lib/cars.ts')
let group = 'ราคาตามจำนวนวัน'
const eq = (a, b, m = '') => t.test(group + (m ? ' › ' + m : ''), () => t.eq(a, b, m))
const T = (d, t) => C.fromBkkParts(d, t)
const RATES = [{ min: 1, price: 2500 }, { min: 4, price: 2300 }, { min: 8, price: 2200 }, { min: 15, price: 2000 }]

// ราคาตามจำนวนวัน (ตรงกับใบโฆษณา: 1-3, 4-7, 8-14, 15-30)
for (const [d, p] of [[1, 2500], [3, 2500], [4, 2300], [7, 2300], [8, 2200], [14, 2200], [15, 2000], [30, 2000], [45, 2000]]) eq(C.dayPriceFor(RATES, d), p, `${d} วัน`)
eq(C.dayPriceFor([], 3), 0)
eq(RATES.map((_, i) => C.rateLabel(RATES, i)), ['1–3 วัน', '4–7 วัน', '8–14 วัน', '15 วันขึ้นไป'])
eq(C.rateLabel([{ min: 1, price: 1 }, { min: 2, price: 1 }], 0), '1 วัน')

group = 'จำนวนวันเช่า'
const s = T('2026-12-28', '10:00')
for (const [d, t, g, want] of [['2026-12-28', '15:00', 1, 1], ['2026-12-29', '10:00', 1, 1], ['2026-12-29', '11:00', 1, 1], ['2026-12-29', '11:01', 1, 2], ['2026-12-29', '10:01', 0, 2], ['2026-12-31', '10:00', 1, 3], ['2027-01-01', '09:00', 1, 4]]) eq(C.rentDays(s, T(d, t), g), want, `${d} ${t}`)
eq(C.rentDays(s, s, 1), 1); eq(C.rentDays('x', s, 1), 1)

group = 'เวลาไทย'
eq(s, '2026-12-28T03:00:00.000Z'); eq(C.toBkkParts('2026-12-31T18:30:00Z'), { day: '2027-01-01', time: '01:30' })
eq([T('2026-02-30', '10:00'), T('2026-13-01', '10:00'), T('', '10:00'), T('2026-12-01', '')], [null, null, null, null])
eq(C.carWhen(s), 'จ. 28 ธ.ค. 69 10:00'); eq(C.carWhen(s, true), 'จ. 28 ธ.ค. 10:00'); eq(C.carWhen(null), '-')
eq([C.carSpan(90 * 60e3), C.carSpan(50 * 3600e3), C.carSpan(48 * 3600e3), C.carSpan(5 * 60e3)], ['1 ชม. 30 นาที', '2 วัน 2 ชม.', '2 วัน', '5 นาที'])

group = 'ยอดรวม'
eq(C.rentalTotal({ days: 3, day_price: 2500, discount: 200, extras: [{ name: 'a', amount: 500 }], charges: [{ name: 'b', amount: 0.1 }, { name: 'c', amount: 0.2 }] }), 7800.3)

group = 'ค่าปรับตอนคืน'
const r = { end_at: T('2026-12-31', '10:00'), days: 3, day_price: 2500, late_fee_hour: 200, km_per_day: 300, over_km_fee: 5, out_info: { odo: 1000, energy: 90 } }
const set = { grace_hours: 1, late_day_after: 5, energy_fee: 10 }
const ch = (d, t, x = {}, rr = r, ss = set) => C.returnCharges(rr, { at: T(d, t), ...x }, ss).map(q => [q.key, q.amount])
eq(ch('2026-12-31', '09:00', { odo: 1900, energy: 90 }), [], 'คืนก่อนเวลา ใช้พอดีสิทธิ์')
eq(ch('2026-12-31', '11:00'), [], 'ไม่เกินเวลาผ่อนผัน')
eq(ch('2026-12-31', '11:30'), [['late', 400]], 'ช้า 1 ชม. 30 นาที = 2 ชม.')
eq(ch('2026-12-31', '14:00'), [['late', 800]])
eq([ch('2026-12-31', '13:15'), ch('2026-12-31', '13:16')], [[['late', 600]], [['late', 800]]], 'เศษไม่เกิน 15 นาทีไม่นับเป็นชั่วโมง')
eq(ch('2026-12-31', '15:00'), [['late', 1000]], 'ช้าพอดี 5 ชม.')
eq(ch('2026-12-31', '15:30'), [['late', 2500]], 'เกิน 5 ชม. = 1 วัน')
eq(ch('2027-01-01', '12:00'), [['late', 2900]], '1 วัน 2 ชม.')
eq(ch('2026-12-31', '14:00', {}, { ...r, late_fee_hour: 2000 }), [['late', 2500]], 'รายชั่วโมงไม่เกินราคา 1 วัน')
eq(ch('2026-12-31', '09:00', { odo: 1950, energy: 70 }), [['km', 250], ['energy', 200]])
eq(ch('2026-12-31', '16:00', { odo: 2200 }), [['late', 2500]], 'วันที่ช้าได้ระยะทางเพิ่ม')
eq(ch('2026-12-31', '09:00', { odo: 9000 }, { ...r, km_per_day: null }), [], 'ไม่จำกัดระยะทาง')
eq(ch('2026-12-31', '09:00', { odo: 9000, energy: 0 }, { ...r, out_info: null }), [], 'ไม่ได้จดตอนส่งมอบ')

group = 'แบตเตอรี่รถไฟฟ้า'
{
  const S = C.parseCarSettings({}), at = '2026-12-31T00:00:00Z', fee = { ...S, energy_fee: 10 }
  eq([S.energy_min, C.parseCarSettings({ energy_min: 0 }).energy_min, C.parseCarSettings({ energy_min: 900 }).energy_min], [60, 0, 100])
  eq([C.energyRule(S, 'ev').includes('60%'), C.energyRule(S, 'petrol'), C.energyRule(S), C.energyRule({ ...S, energy_min: 0 }, 'ev')], [true, 'รับเต็ม คืนเต็ม', 'รับเต็ม คืนเต็ม', 'รับเต็ม คืนเต็ม'])
  eq([C.energyRule(S, 'ev', { energy: 45 }), C.energyRule(S, 'ev', { energy: 90, energy_min: 50 }), C.energyRule(S, 'ev', { energy: null })].map(x => x.match(/\d+%/)[0]), ['45%', '50%', '60%'], 'ข้อความหลังส่งรถตรงกับที่คิดเงิน')
  const need = (o, fuel = 'ev', s = S) => C.energyNeed(o, s, fuel)
  eq([need({ energy: 100 }), need({ energy: 45 }), need({ energy: 100 }, 'petrol'), need({ energy: 100 }, 'ev', { ...S, energy_min: 0 }), need({}), need(null)], [60, 45, 100, 100, null, null], 'ส่งไม่ถึงเกณฑ์ = คืนเท่าที่รับ')
  eq([need({ energy: 100, energy_min: 50 }), need({ energy: 100, energy_min: 0 })], [50, 100], 'ใช้เกณฑ์ตอนส่งรถ ร้านแก้ทีหลังไม่กระทบ')
  const e = (energy, fuel = 'ev') => C.returnCharges({ ...r, out_info: { odo: 1000, energy: 100 } }, { at, odo: 1000, energy }, fee, fuel).map(q => [q.amount, q.name])
  eq([e(60), e(99), e(59), e(40), e(60, 'petrol')], [[], [], [[10, 'แบต/น้ำมันขาด 1%']], [[200, 'แบต/น้ำมันขาด 20%']], [[400, 'แบต/น้ำมันขาด 40%']]], '60 ขึ้นไปไม่คิด ต่ำกว่าคิดเฉพาะส่วนที่ขาดจาก 60')
}

group = 'ลายเซ็นร้านที่บันทึกไว้'
{
  const INK = 'M10 10L40 90L80 20L120 80', P = C.parseCarSettings
  eq([C.shopSign(P({})), C.shopSign(P({ sign_name: ' ', sign_ink: INK })), C.shopSign(P({ sign_name: 'ก', sign_ink: 'M1 1L1 1' })), C.shopSign(P({ sign_name: ' เจ้าของ สมมุติ ', sign_ink: INK }))], [null, null, null, { name: 'เจ้าของ สมมุติ', ink: INK }])
}

group = 'เงินประกัน'
eq(C.settleDeposit(0, 5000), { use: 0, back: 5000, more: 0, refund: 0 })
eq(C.settleDeposit(1200.5, 5000), { use: 1200.5, back: 3799.5, more: 0, refund: 0 })
eq(C.settleDeposit(8000, 5000), { use: 5000, back: 0, more: 3000, refund: 0 })
eq(C.settleDeposit(-700, 5000), { use: 0, back: 5000, more: 0, refund: 700 })
eq([C.incomeOf('rent', 5), C.incomeOf('deposit_use', 5), C.incomeOf('refund', 5), C.incomeOf('deposit_in', 5), C.incomeOf('deposit_out', 5)], [5, 5, -5, 0, 0])

eq([C.usedDays(set && { start_at: s, days: 5 }, T('2026-12-30', '10:30'), 1), C.usedDays({ start_at: s, days: 2 }, T('2027-01-05', '10:00'), 1)], [2, 2], 'คืนก่อนกำหนด')
eq(C.vatParts(1070), { base: 1000, vat: 70 }, 'แยก VAT')

group = 'สัญญา'
const K = await t.load('lib/carsContract.ts')
const settings = { ...C.parseCarSettings({ shop_name: 'ร้านทดสอบ', phone: '02-000-0000', deposit_return_days: 90 }) }
eq(settings.deposit_return_days, 45, 'คืนประกันบัตรเครดิตไม่เกิน 45 วันตามกฎหมาย')
const terms = { deposit: 5000, km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 5000 }
const cl = K.contractClauses(terms, settings)
eq([cl.length, cl.some(c => /\{\{|undefined|NaN/.test(c.body)), cl[3].body.includes('เงินประกัน 5,000 บาท'), cl[4].body.includes('300 กิโลเมตร')], [19, false, true, true], 'เติมช่องครบทุกข้อ')
eq(K.contractClauses({ ...terms, km_per_day: null }, settings)[4].body, K.UNLIMITED_KM_BODY, 'ไม่จำกัดระยะทาง')
const own = K.contractClauses({ ...terms, km_per_day: null }, { ...settings, clauses: [{ title: 'ก', body: K.DEFAULT_CAR_CLAUSES[4].body + ' ห้ามสัตว์เลี้ยง' }, { title: 'ข', body: 'วันละ {{km_per_day}} กม. ห้ามลากรถ' }] }).map(c => c.body)
eq(own, [K.UNLIMITED_KM_BODY + ' ห้ามสัตว์เลี้ยง', 'วันละ ไม่จำกัด กม. ห้ามลากรถ'], 'ข้อความที่ร้านเพิ่มเองไม่หาย')
eq([C.vatOn({ vat: true, vat_from: '2027-01-01' }, '2026-12-31'), C.vatOn({ vat: true, vat_from: '2027-01-01' }, '2027-01-01'), C.vatOn({ vat: true, vat_from: '' }, '2020-01-01'), C.vatOn({ vat: false, vat_from: '' }, '2027-01-01')], [false, true, true, false], 'แยก VAT เฉพาะเงินตั้งแต่วันจด')
eq(K.fillClause('{{ deposit }} {{x_y}}', { deposit: '1' }), '1 {{x_y}}', 'ช่องที่ไม่รู้จัก')
eq(Object.keys(K.clauseVars(terms, settings)).sort(), Object.keys(K.CLAUSE_VARS).sort(), 'ปุ่มแทรกตรงกับช่องที่เติมได้')
eq([K.checklistFor(settings, 'ev').length - K.checklistFor(settings, 'petrol').length, K.photoSpotsOf(settings).length], [3, 10], 'รายการตรวจตามชนิดรถ')
const carX = { brand: 'BYD', model: 'X', plate: '1กก 1', province: 'กรุงเทพมหานคร', color: '', year: 2025, gear: 'auto', fuel: 'ev', engine_size: '', engine_no: '', vin: 'V', odo: 1234, ins_company: 'A', ins_class: 'ชั้น 1', ins_policy: 'P', ins_due: '2027-01-01', tax_due: '2026-12-30', prb_due: null }
const rental = { ...r, ...terms, code: 'CR6912-001', days: 3, start_at: s, discount: 100, extras: [], charges: [], total: 7400, paid: 1000, drivers: [], pickup_place: 'ร้าน', return_place: '', dest: '', customer: { kind: 'person', name: 'ก', id_no: '1', phone: '1', phone2: '', email: '', address: '', license_no: '1', license_kind: '', license_day: null, license_exp: '2026-12-30', sos_name: '', sos_phone: '' } }
const snap = K.buildContractSnap(rental, carX, { ...settings, vat: true })
eq([snap.money.rows.map(x => x.amount), snap.money.vat, snap.shop.name, snap.car.rows.find(x => x.label === 'ประกันภัย').value.startsWith('A · ชั้น 1 · กรมธรรม์ P')], [[7500, -100], { base: 6915.89, vat: 484.11 }, 'ร้านทดสอบ', true], 'ฉบับที่เซ็น')
eq(K.contractGaps(rental, carX, settings).map(g => g.text), ['ชื่อผู้ให้เช่า', 'เลขประจำตัวผู้ให้เช่า', 'ที่อยู่ผู้ให้เช่า', 'ที่อยู่ลูกค้า', 'ชนิดใบขับขี่', 'วันออกใบขับขี่', 'ใบขับขี่หมดอายุก่อนวันคืนรถ', 'สีรถ', 'เลขเครื่องยนต์/มอเตอร์', 'ขนาดเครื่องยนต์/มอเตอร์', 'ภาษีรถหมดอายุก่อนวันคืนรถ', 'วันหมดอายุพ.ร.บ.', 'สถานที่คืนรถ'], 'เตือนช่องที่ว่าง')
const whole = { ...settings, lessor_name: 'เจ้าของ สมมุติ', lessor_id_no: '1-1000-00000-00-8', lessor_address: 'ก', phone: '1' }, must = (r, c = carX, s = whole) => K.mustGaps(K.contractGaps(r, c, s)).map(g => g.text)
const fine = { ...rental, return_place: 'ร้าน', customer: { ...rental.customer, id_no: '1100000000016', address: 'ก' } }, cust = (o) => ({ ...fine, customer: { ...fine.customer, ...o } })
eq(must(rental), ['ที่อยู่ลูกค้า', 'สถานที่คืนรถ'], 'บังคับเฉพาะที่ระบุตัวคนและสถานที่')
eq([must(fine), must(cust({ id_no: '1100000000017' })), must(cust({ id_no: 'AB 123456' })), must(cust({ id_no: '123456789' })), must(cust({ id_no: ' ', license_no: '' }))], [[], ['เลขบัตรประชาชนไม่ถูกต้อง'], [], [], ['เลขบัตรประชาชน/หนังสือเดินทาง', 'เลขใบขับขี่']], 'เลขบัตรพิมพ์ผิดส่งไม่ได้ พาสปอร์ตผ่าน')
eq([must(cust({ id_no: '110000000001' })), must(cust({ id_no: '11000000000161' }))], [['เลขบัตรประชาชนไม่ถูกต้อง'], ['เลขบัตรประชาชนไม่ถูกต้อง']], 'ขาดหรือเกิน 1 หลัก = พิมพ์ผิด')
eq([[{ name: 'ข', phone: '', license_no: '6' }], [{ name: 'ข', phone: '', license_no: ' ' }]].map(drivers => must({ ...cust({ license_no: '' }), drivers })), [[], ['เลขใบขับขี่']], 'ผู้เช่าไม่ขับเอง มีคนขับที่มีใบขับขี่ = ส่งได้')
eq([must(cust({ kind: 'company', license_no: '', contact_name: '' })), must(cust({ kind: 'company', license_no: '', contact_name: 'ก', id_no: '12345' }))], [['ชื่อผู้ลงนามของบริษัท'], ['เลขผู้เสียภาษีไม่ถูกต้อง']], 'ลูกค้าบริษัท')
eq([must(fine, { ...carX, plate: ' ' }), must(fine, carX, { ...whole, lessor_id_no: '110000000000' }), must(fine, carX, { ...whole, lessor_name: 'บริษัท ก จำกัด' })], [['ทะเบียนรถ'], ['เลขประจำตัวผู้ให้เช่าไม่ถูกต้อง'], ['ผู้มีอำนาจลงนาม']], 'รถและร้าน')
eq([must({ ...fine, pickup_place: '' }), must({ ...fine, pickup_place: '', status: 'out' })], [['สถานที่รับรถ'], []], 'รถออกแล้วแก้จุดรับรถไม่ได้ จึงไม่ห้าม')
const who = { car: { plate: '9กก 9' }, shop: { lessor_name: 'ใหม่', clauses: [] } }, base = { settings: { ...whole, sign_name: 'ก', sign_ink: 'M1 1' }, cars: [{ ...carX, id: 'a', photos: ['p'] }, { ...carX, id: 'b' }] }
const live = C.freshBoot(base, { car_id: 'a', who })
eq([live.cars.map(c => c.plate), live.cars[0].photos, live.settings.lessor_name, live.settings.sign_ink, C.freshBoot(base, { car_id: 'a' }) === base], [['9กก 9', '1กก 1'], ['p'], 'ใหม่', 'M1 1', true], 'ข้อมูลรถและร้านที่มากับใบเช่าแทนของที่โหลดตอนเปิดหน้า')

group = 'คิวชน'
const now = Date.parse(T('2026-12-28', '12:00'))
const row = (o) => ({ id: 'a', car_id: 'c', status: 'booked', start_at: T('2026-12-29', '10:00'), end_at: T('2026-12-30', '10:00'), in_at: null, hold_until: null, ...o })
const hit = (rows, a, z, skip) => !!C.findClash('c', Date.parse(T(...a)), Date.parse(T(...z)), rows, [], now, skip)
eq(hit([row()], ['2026-12-30', '09:00'], ['2026-12-31', '10:00']), true)
eq(hit([row()], ['2026-12-30', '10:00'], ['2026-12-31', '10:00']), false, 'ต่อกันพอดี')
eq(hit([row()], ['2026-12-29', '10:00'], ['2026-12-30', '10:00'], 'a'), false, 'ไม่ชนตัวเอง')
eq(hit([row({ status: 'hold', hold_until: T('2026-12-28', '11:00') })], ['2026-12-29', '10:00'], ['2026-12-30', '10:00']), false, 'ล็อกคิวหมดเวลา')
eq(hit([row({ status: 'out', start_at: T('2026-12-26', '10:00'), end_at: T('2026-12-28', '10:00') })], ['2026-12-28', '11:00'], ['2026-12-29', '10:00']), true, 'เลยกำหนดยังไม่คืน')
eq(hit([row({ status: 'done', in_at: T('2026-12-30', '14:00') })], ['2026-12-30', '11:00'], ['2026-12-31', '10:00']), false, 'คืนช้าแต่รับคืนแล้ว ไม่ขวางคิวถัดไป')
eq(hit([row({ status: 'done', in_at: T('2026-12-29', '15:00') })], ['2026-12-29', '16:00'], ['2026-12-30', '10:00']), false, 'คืนก่อนกำหนด')
eq(!!C.findClash('c', now, now + 1000, [], [{ id: 'b', car_id: 'c', start_at: T('2026-12-28', '00:00'), end_at: T('2026-12-29', '00:00'), reason: '' }], now), true)
eq([C.rentalFlag(row({ status: 'out', end_at: T('2026-12-28', '10:00') }), now), C.rentalFlag(row({ start_at: T('2026-12-28', '10:00') }), now), C.rentalFlag(row({ status: 'hold', hold_until: T('2026-12-28', '10:00') }), now), C.rentalFlag(row(), now)], ['overdue', 'late_pickup', 'hold_expired', null])

group = 'เตือนเอกสารรถ'
const car = { id: 'c', status: 'ready', tax_due: '2027-01-27', prb_due: '2027-01-28', ins_due: '2026-12-20', service_day: null, service_odo: 10000, odo: 9500 }
eq(C.carAlerts([car, { ...car, status: 'off' }], '2026-12-28').map(a => [a.kind, a.days, a.late]), [['ins', -8, true], ['service', null, false], ['tax', 30, false]])

group = 'ตั้งค่า: ค่าผิดชนิดกลับเป็นค่าเริ่มต้น ค่าที่ตั้งไว้ถูกใช้'
const st = C.parseCarSettings({ shop_name: ' ทดสอบ ', grace_hours: 'x', km_per_day: 0, deposit: 0, extras: [{ name: '', amount: 5 }, { name: 'ก', amount: '7' }], places: 'x' })
eq([st.shop_name, st.grace_hours, st.km_per_day, st.deposit, st.extras, st.places], ['ทดสอบ', 1, null, 0, [{ name: 'ก', amount: 7 }], ['ที่ร้าน']])
eq(C.parseCarSettings(null).deposit, C.DEFAULT_CAR_SETTINGS.deposit)
}
