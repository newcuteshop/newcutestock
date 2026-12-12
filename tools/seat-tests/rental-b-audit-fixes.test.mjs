// 11/12/2569 NEWCUTE ร้านเช่าชุด: เบอร์โทร/บัญชีดำ + หน้าจองออนไลน์ (ผลตรวจบัคทั้งแอป — บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
// - R1-C11 เบอร์ +66 = เบอร์ 0... : ส่งบันทึกเป็น 0... ; ค้น/ตรวจเบอร์ซ้ำเจอทั้งแบบ 0... และ 66... (ข้อมูลเก่า)
// - R1-L8  เตือนเบอร์ซ้ำในฟอร์มลูกค้า เทียบเบอร์สำรองของลูกค้าคนอื่นด้วย
// - R1-C14 หน้าการจองเตือนเมื่อเบอร์ตรงลูกค้าบัญชีดำคนอื่น (จากประวัติ blacklist_flag / blacklist_override ที่ phone_match)
//          รีวิว: ไม่นับธงก่อนเปลี่ยนลูกค้า · เฉพาะก่อนส่งมอบชุด · ตรวจกับข้อมูลล่าสุด (เอาออกจากบัญชีดำ/แก้เบอร์ = ไม่เตือน)
// - R1-C15 ประวัติ "ไม่อนุมัติสลิป" บอกเวลาถือที่ต่อให้ ; หน้าสถานะชวนส่งสลิปใหม่เฉพาะตอนส่งได้
// - R1-C16 ว่างทีละวัน ≠ ว่างตลอดช่วง (rental_public_range_free + ทางสำรองจากรายการชุด ก่อนรัน fix-25)
// - R1-L9  เลยเวลาถือแต่มีสลิปรอตรวจ → ไม่ขึ้น "หมดเวลาแล้ว"
// ฝั่งฐานข้อมูลทดสอบใน tools/db-tests/tests/87-rental-b-audit-fixes.mjs · ข้อมูลสมมติทั้งหมด
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const fmtMoney = n => `฿${n}`
const fmtDay = k => `D${k}`

export default async function (t) {
  installTsxHooks()
  const lib = await t.load('lib/rental.ts')
  const cm = await t.load('components/rental/customers/customerModel.ts')
  const search = await t.load('components/rental/booking-form/search.ts')
  const bf = await t.load('components/rental/booking-form/model.ts')
  const rpc = await t.load('components/rental/booking/rpc.ts')
  const rf = await t.load('components/book/rangeFree.ts')
  const dates = await t.load('components/book/dates.ts')
  const api = await t.load('components/book/api.ts')

  // ------------------------------------------------------------ R1-C11
  t.test('rentalPhoneKey: +66 / 66 นำหน้า → 0 (กติกาเดียวกับฐานข้อมูล) ; เบอร์อื่นคงเดิม', () => {
    t.eq(lib.rentalPhoneKey('+66 81 234 5678'), '0812345678')
    t.eq(lib.rentalPhoneKey('(+66) 2-123-4567'), '021234567')
    t.eq(lib.rentalPhoneKey('๐๘๑-๒๓๔-๕๖๗๘'), '0812345678', 'เลขไทย')
    t.eq(lib.rentalPhoneKey('081-234-5678'), '0812345678')
    t.eq(lib.rentalPhoneKey('+1 415 555 0100'), '14155550100', 'ต่างประเทศคงเดิม')
    t.eq(lib.rentalPhoneKey('668123456789'), '668123456789', '66 + 10 หลัก ไม่ใช่เบอร์ไทย คงเดิม')
    t.eq(lib.rentalPhoneKey('6621234567'), '021234567', '66 + เบอร์บ้าน 8 หลัก')
    t.eq(lib.rentalPhoneKey(null), '')
    t.eq(lib.rentalPhoneKey(''), '')
    // phoneDigits เดิมไม่เปลี่ยน (b.oncloud ใช้ร่วม)
    t.eq(lib.phoneDigits('+66 81 234 5678'), '66812345678')
  })

  t.test('rentalPhoneForms: เบอร์ไทยได้ทั้งแบบ 0... และ 66... ; อื่นๆ ได้แบบเดียว ; ว่าง = []', () => {
    t.eq(lib.rentalPhoneForms('+66 81 234 5678'), ['0812345678', '66812345678'])
    t.eq(lib.rentalPhoneForms('02-123-4567'), ['021234567', '6621234567'])
    t.eq(lib.rentalPhoneForms('14155550100'), ['14155550100'])
    t.eq(lib.rentalPhoneForms(''), [])
  })

  t.test('rentalPhoneSearchDigits: เบอร์ไทยเต็มเบอร์ → ตัด 0/66 นำหน้า ; บางส่วน/ต่างประเทศคงเดิม', () => {
    t.eq(lib.rentalPhoneSearchDigits('0812345678'), '812345678')
    t.eq(lib.rentalPhoneSearchDigits('66812345678'), '812345678')
    t.eq(lib.rentalPhoneSearchDigits('5678'), '5678')
    t.eq(lib.rentalPhoneSearchDigits('14155550100'), '14155550100')
  })

  t.test('ฟอร์มลูกค้า: ส่งเบอร์ +66 เป็น 0... ; ผลบันทึกที่เก็บแบบ 66... (ฐานข้อมูลก่อน fix-25) ยังถือว่าตรง', () => {
    const f = { ...cm.emptyFields(), name: 'ลูกค้าทดสอบ', phone: '+66 81 000 1111', phone2: '+66 2 123 4567' }
    const p = cm.buildPayload(f, { mode: 'new', canManage: false, clientId: 'c1' })
    t.eq([p.phone, p.phone2], ['0810001111', '021234567'])
    const saved = { id: 'x', name: 'ลูกค้าทดสอบ', phone: '66810001111', phone2: '6621234567', line_id: null, email: null, id_card_no: null, address: null, note: null, is_blacklisted: false, blacklist_reason: null }
    t.ok(cm.matchesPayload(saved, p), 'เก็บแบบ 66... = ตรง (ไม่ขึ้นว่าบันทึกไม่สำเร็จ)')
    t.ok(!cm.matchesPayload({ ...saved, phone: '0810001112' }, p), 'เบอร์ต่างจริง = ไม่ตรง')
    const blank = cm.buildPayload({ ...f, phone2: '  ' }, { mode: 'new', canManage: false, clientId: 'c2' })
    t.eq(blank.phone2, null)
  })

  t.test('R1-L8 ตรวจเบอร์ซ้ำ: เทียบทั้งเบอร์หลัก/เบอร์สำรอง ทั้งแบบ 0... และ 66... ; เบอร์ไม่ครบ = ไม่ตรวจ', () => {
    t.eq(cm.duplicatePhoneFilter('081-000-1111'), 'phone.in.(0810001111,66810001111),phone2.in.(0810001111,66810001111)')
    t.eq(cm.duplicatePhoneFilter('+66 81 000 1111'), 'phone.in.(0810001111,66810001111),phone2.in.(0810001111,66810001111)')
    t.eq(cm.duplicatePhoneFilter('+1 415 555 0100'), 'phone.in.(14155550100),phone2.in.(14155550100)')
    t.eq(cm.duplicatePhoneFilter('0812'), null)
    t.eq(cm.duplicatePhoneFilter(''), null)
    const src = t.readText('components/rental/customers/CustomerForm.tsx')
    t.ok(/\.or\(filter\)/.test(src) && !/\.eq\('phone', d\)/.test(src), 'CustomerForm ค้นด้วยตัวกรองใหม่ (เดิม .eq(phone) อย่างเดียว)')
    t.ok(/rentalPhoneKey\(initial\.phone\) === d/.test(src), 'แก้ไขลูกค้าเดิม เบอร์เดิมแบบ 66... ไม่เตือนตัวเอง')
  })

  t.test('ค้นลูกค้าด้วยเบอร์เต็ม: เจอทั้งที่เก็บแบบ 0... และ 66... (หน้ารายชื่อลูกค้า + ฟอร์มการจอง)', () => {
    t.eq(cm.cleanCustomerSearch('+66 81 000 1111').digits, '810001111')
    t.eq(cm.cleanCustomerSearch('081-000-1111').digits, '810001111')
    t.eq(cm.cleanCustomerSearch('1111').digits, '1111')
    t.eq(search.customerOrFilter('0810001111'), 'phone.ilike.%810001111%,phone2.ilike.%810001111%')
    t.eq(search.customerOrFilter('1111'), 'phone.ilike.%1111%,phone2.ilike.%1111%')
    t.eq(search.phoneTerm('0810001111'), '0810001111', 'phoneTerm (ใช้ร่วมกับ b.oncloud) ไม่เปลี่ยน')
  })

  t.test('ฟอร์มการจอง: ลูกค้าใหม่ส่งเบอร์ 0... ; ตรวจเบอร์ซ้ำ/บัญชีดำค้นทั้ง 2 แบบ', () => {
    const p = bf.customerPayload({ name: 'ลูกค้าทดสอบ', phone: '+66 82 000 2222', line_id: '', email: '', id_card_no: '', address: '', note: '' })
    t.eq(p.phone, '0820002222')
    const src = t.readText('components/rental/booking-form/BookingWizard.tsx')
    t.ok(src.includes("phone.in.(${rentalPhoneForms(dupWanted).join(',')}),phone2.in.(${rentalPhoneForms(dupWanted).join(',')})"), 'BookingWizard ค้นทั้ง 0.../66...')
    t.ok(src.includes('rentalPhoneKey(draft.newCustomer.phone)'), 'BookingWizard ใช้เบอร์ที่แปลงแล้ว')
  })

  // ------------------------------------------------------------ R1-C14 / R1-C15 (ประวัติ + หน้าการจอง)
  const log = (action, detail, created_at = '2026-12-11T03:00:00Z') => ({ action, detail, actor_name: 'ระบบ', created_at })

  t.test('ประวัติ: ติดธงเพราะเบอร์ตรงลูกค้าบัญชีดำ / คำขอออนไลน์ / ไม่อนุมัติสลิปแล้วต่อเวลาถือ', () => {
    const v = rpc.describeLog(log('blacklist_flag', { reason: 'ไม่คืนชุด', phone_match: true, blacklisted_name: 'ลูกค้าบัญชีดำทดสอบ' }), fmtMoney, fmtDay)
    t.ok(v.lines.includes('เบอร์โทรตรงกับลูกค้าในบัญชีดำ: ลูกค้าบัญชีดำทดสอบ'), JSON.stringify(v.lines))
    t.ok(v.lines.includes('เหตุผล: ไม่คืนชุด'))
    const plain = rpc.describeLog(log('blacklist_flag', { reason: 'ไม่คืนชุด' }), fmtMoney, fmtDay)
    t.ok(!plain.lines.some(l => l.includes('เบอร์โทรตรงกับ')), 'ธงแบบเดิม (ลูกค้าติดบัญชีดำเอง) ไม่ขึ้นบรรทัดเบอร์ตรง')
    const req = rpc.describeLog(log('online_request', { blacklisted: false, blacklist_phone_match: true }), fmtMoney, fmtDay)
    t.ok(req.lines.includes('เบอร์โทรตรงกับลูกค้าในบัญชีดำ — ตรวจก่อนยืนยัน'))
    const rej = rpc.describeLog(log('slip_reject', { amount: 500, reason: 'สลิปไม่ชัด', hold_until: '2026-12-12T05:00:00Z' }), fmtMoney, fmtDay)
    t.ok(rej.lines.some(l => l.startsWith('ต่อเวลาถือให้ลูกค้าส่งสลิปใหม่ถึง ')), JSON.stringify(rej.lines))
    const rejOld = rpc.describeLog(log('slip_reject', { amount: 500, reason: 'ยอดไม่ตรง' }), fmtMoney, fmtDay)
    t.ok(!rejOld.lines.some(l => l.startsWith('ต่อเวลาถือ')), 'ประวัติเดิม (ไม่มี hold_until) แสดงเหมือนเดิม')
  })

  // ประวัติเรียงใหม่ → เก่า ตามที่เซิร์ฟเวอร์ส่ง (order by id desc)
  t.test('blacklistPhoneMatch: เลือกรายการล่าสุดที่ phone_match ; ไม่มี → null', () => {
    t.eq(rpc.blacklistPhoneMatch([]), null)
    t.eq(rpc.blacklistPhoneMatch([log('blacklist_flag', { reason: 'ก' })]), null, 'ไม่ใช่ phone_match')
    const r = rpc.blacklistPhoneMatch([
      log('payment', { amount: 1 }, '2026-12-11T05:00:00Z'),
      log('blacklist_override', { phone_match: true, blacklisted_name: 'คนหลัง', reason: 'ข', blacklisted_customer_id: 'bl-2' }, '2026-12-11T04:00:00Z'),
      log('blacklist_flag', { phone_match: true, blacklisted_name: 'คนแรก', reason: 'ก', blacklisted_customer_id: 'bl-1' }, '2026-12-11T01:00:00Z'),
    ])
    t.eq(r, { customerId: 'bl-2', name: 'คนหลัง', reason: 'ข' })
    t.eq(rpc.blacklistPhoneMatch([log('blacklist_override', { phone_match: true, reason: 'ก' })]),
      { customerId: null, name: '', reason: 'ก' }, 'ประวัติที่ไม่มีรหัสลูกค้าบัญชีดำ')
  })

  t.test('รีวิว: ธงก่อนเปลี่ยนลูกค้า (update + customer_changed) ไม่นับ ; ธงของลูกค้าคนใหม่ (คำสั่งเดียวกัน เวลาเท่ากัน) ยังนับ', () => {
    const at = '2026-12-11T06:00:00Z'
    const flag = log('blacklist_flag', { phone_match: true, blacklisted_name: 'ลูกค้าบัญชีดำทดสอบ', reason: 'ก', blacklisted_customer_id: 'bl-1' }, '2026-12-11T01:00:00Z')
    t.eq(rpc.blacklistPhoneMatch([log('update', { lines: 1, customer_changed: true }, at), flag]), null,
      'เปลี่ยนเป็นลูกค้าคนอื่นแล้ว → ไม่เตือนค้าง')
    t.ok(rpc.blacklistPhoneMatch([log('update', { lines: 2, discount: [0, 100] }, at), flag]) !== null,
      'แก้รายการอื่น (ไม่เปลี่ยนลูกค้า) → ยังเตือน')
    const r = rpc.blacklistPhoneMatch([
      log('blacklist_override', { phone_match: true, blacklisted_name: 'คนใหม่ตรงบัญชีดำ', reason: 'ข', blacklisted_customer_id: 'bl-9' }, at),
      log('update', { lines: 1, customer_changed: true }, at),
      flag,
    ])
    t.eq(r && r.customerId, 'bl-9', 'rental_update_booking จดธงของลูกค้าคนใหม่ต่อจาก update (id มากกว่า เวลาเท่ากัน)')
  })

  t.test('รีวิว: blacklistPhoneAlert เตือนเฉพาะก่อนส่งมอบชุด (รอยืนยัน/ยืนยันแล้ว) ; ลูกค้าติดบัญชีดำเอง = ใช้คำเตือนเดิม', () => {
    const logs = [log('blacklist_flag', { phone_match: true, blacklisted_name: 'ลูกค้าบัญชีดำทดสอบ', reason: 'ก', blacklisted_customer_id: 'bl-1' })]
    t.ok(rpc.blacklistPhoneAlert('pending', false, logs) !== null)
    t.ok(rpc.blacklistPhoneAlert('confirmed', false, logs) !== null)
    for (const s of ['picked_up', 'returned', 'completed', 'cancelled', 'expired', 'no_show']) {
      t.eq(rpc.blacklistPhoneAlert(s, false, logs), null, `${s} ไม่ขึ้นแดงค้าง`)
    }
    t.eq(rpc.blacklistPhoneAlert('pending', true, logs), null, 'ติดบัญชีดำเอง')
  })

  t.test('รีวิว: blacklistPhoneLive ตรวจกับข้อมูลล่าสุด — เอาออกจากบัญชีดำ/แก้เบอร์แล้ว ไม่เตือน', () => {
    const hit = { customerId: 'bl-1', name: 'ชื่อในประวัติ', reason: 'เหตุผลเดิม' }
    const row = { name: 'ลูกค้าบัญชีดำทดสอบ', phone: '0810009999', phone2: '66820001111', is_blacklisted: true, blacklist_reason: 'ไม่คืนชุด' }
    const cust = { phone: '0820001111', phone2: null }
    t.eq(rpc.blacklistPhoneLive(hit, row, cust), { customerId: 'bl-1', name: 'ลูกค้าบัญชีดำทดสอบ', reason: 'ไม่คืนชุด' },
      'เบอร์หลักตรงเบอร์สำรอง (เก็บแบบ 66...) ของคนนั้น → เตือน ชื่อ/เหตุผลล่าสุด')
    t.eq(rpc.blacklistPhoneLive(hit, { ...row, is_blacklisted: false }, cust), null, 'เอาออกจากบัญชีดำแล้ว')
    t.eq(rpc.blacklistPhoneLive(hit, null, cust), null, 'ไม่พบลูกค้าคนนั้นแล้ว')
    t.eq(rpc.blacklistPhoneLive(hit, row, { phone: '0830002222', phone2: null }), null, 'แก้เบอร์แล้ว ไม่ตรงกันแล้ว')
    t.ok(rpc.blacklistPhoneLive(hit, row, { phone: '0830002222', phone2: '+66 81 000 9999' }) !== null, 'เบอร์สำรองของการจองตรงเบอร์หลักของคนนั้น')
    t.eq(rpc.blacklistPhoneLive(hit, { ...row, phone: '', phone2: null }, cust), null, 'คนนั้นไม่มีเบอร์แล้ว')
  })

  t.test('รีวิว: การ์ดลูกค้าใช้ธงที่กรองแล้ว + ตรวจสด (อ่านแถวเดียว ไม่เขียน) ; ตรวจไม่ได้ = เตือนตามประวัติ', () => {
    const src = t.readText('components/rental/booking/BookingCards.tsx')
    t.ok(src.includes('useBlacklistPhoneCheck(') && src.includes('blacklistPhoneAlert(booking.status, c.is_blacklisted, booking.logs), c.phone, c.phone2'),
      'CustomerCard ใช้ blacklistPhoneAlert + useBlacklistPhoneCheck')
    t.ok(!src.includes('blacklistPhoneMatch(booking.logs)'), 'ไม่ใช้ธงดิบจากประวัติตรงๆ แล้ว')
    const hook = t.readText('components/rental/booking/useBlacklistPhoneCheck.ts')
    t.ok(hook.includes(".from('rental_customers')") && hook.includes(".eq('id', id)") && hook.includes('.maybeSingle()'), 'อ่านลูกค้าบัญชีดำคนนั้นแถวเดียว')
    t.ok(!/\.(insert|update|upsert|delete)\(/.test(hook) && !hook.includes('.rpc('), 'ไม่เขียนข้อมูล')
    t.ok(hook.includes('live && live.key === key ? live.result : hit'), 'ระหว่างตรวจ/ตรวจไม่ได้ เตือนตามประวัติ')
  })

  t.test('R1-C15 หน้าสถานะ: ชวนส่งสลิปใหม่เฉพาะตอนส่งได้', () => {
    const src = t.readText('components/book/StatusClient.tsx')
    t.ok(src.includes("b.can_upload_slip ? 'ส่งสลิปที่ถูกต้องอีกครั้งได้ หรือติดต่อร้านเพื่อสอบถาม' : 'ติดต่อร้านเพื่อสอบถาม'"))
  })

  // ------------------------------------------------------------ R1-L9
  t.test('R1-L9 heldPastExpiryText: เลยเวลาถือแต่มีสลิปรอตรวจ/ชำระแล้ว → ร้านยังถือคิว ; อื่นๆ = แสดงแบบเดิม', () => {
    const exp = '2026-12-11T03:00:00Z'
    const after = Date.parse('2026-12-11T05:00:00Z')
    const before = Date.parse('2026-12-11T01:00:00Z')
    t.eq(dates.heldPastExpiryText(exp, after, 1, 0), 'ร้านถือคิวชุดไว้ให้ระหว่างตรวจสลิป — ไม่ต้องส่งสลิปซ้ำ')
    t.eq(dates.heldPastExpiryText(exp, after, 0, 500), 'ร้านถือคิวชุดไว้ให้แล้ว — รอร้านยืนยันการจอง')
    t.eq(dates.heldPastExpiryText(exp, after, 0, 0), null, 'ไม่มีสลิป/ไม่ได้จ่าย = หมดเวลาจริง (แบบเดิม)')
    t.eq(dates.heldPastExpiryText(exp, before, 1, 0), null, 'ยังไม่เลยเวลา = แสดงเวลาถือแบบเดิม')
    t.eq(dates.heldPastExpiryText(null, after, 1, 0), null)
    t.eq(dates.heldPastExpiryText(exp, null, 1, 0), null, 'ยังไม่รู้เวลาเครื่อง (ตอนเรนเดอร์ฝั่งเซิร์ฟเวอร์)')
    t.eq(dates.timeLeftText(exp, after), 'หมดเวลาแล้ว', 'timeLeftText เดิมไม่เปลี่ยน')
  })

  // ------------------------------------------------------------ R1-C16
  t.test('parseRangeFree / exactFree: รวมตาม sizeKey (ไม่สนตัวพิมพ์) ; ฟรีไซส์ = "" ; ไซส์ที่ไม่มีในผล = 0 ; ผิดรูป = null', () => {
    const m = rf.parseRangeFree({ sizes: [{ size: 'M', free: 1 }, { size: 'm', free: 2 }, { size: null, free: 1 }, { size: 'S', free: 'x' }] })
    t.eq(m, { m: 3, '': 1 })
    t.eq(rf.exactFree(m, 'M'), 3)
    t.eq(rf.exactFree(m, null), 1)
    t.eq(rf.exactFree(m, 'XL'), 0)
    t.eq(rf.parseRangeFree(null), null)
    t.eq(rf.parseRangeFree({ sizes: 'x' }), null)
    t.eq(rf.parseRangeFree([]), null)
  })

  t.test('combineRangeCheck: ว่างรายวันแต่ไม่มีตัวที่ว่างตลอดช่วง → ไม่ว่าง (split) ; ตรวจไม่ได้ = ใช้ผลรายวันเดิม', () => {
    t.eq(rf.combineRangeCheck(1, 0, 1), { state: 'full', free: 0, split: true })
    t.eq(rf.combineRangeCheck(2, 1, 2), { state: 'short', free: 1, split: true })
    t.eq(rf.combineRangeCheck(2, 2, 2), { state: 'ok', free: 2, split: false })
    t.eq(rf.combineRangeCheck(0, 0, 1), { state: 'full', free: 0, split: false }, 'ไม่ว่างรายวันอยู่แล้ว = ไม่ใช่ split')
    t.eq(rf.combineRangeCheck(1, null, 1), { state: 'ok', free: 1, split: false }, 'ยังไม่รัน fix-25/ตรวจไม่ได้ = ผลรายวันเดิม')
    t.eq(rf.combineRangeCheck(1, null, 2), { state: 'short', free: 1, split: false })
    t.eq(rf.combineRangeCheck(null, null, 1), { state: 'unknown', free: null, split: false })
    t.eq(rf.combineRangeCheck(null, 0, 1), { state: 'full', free: 0, split: false })
  })

  t.test('rangeSplitText: ข้อความหน้าชุด', () => {
    t.eq(rf.rangeSplitText('M', 0, 1, 1), 'ไซส์ M ไม่มีตัวที่ว่างตลอดช่วงนี้ (ว่างสลับวันกัน) — ลองเลื่อนวันรับ/คืน หรือเลือกไซส์อื่น')
    t.eq(rf.rangeSplitText('M', 1, 2, 2), 'ไซส์ M ว่างตลอดช่วงนี้แค่ 1 ตัว (มีในรายการจองแล้ว 1 ตัว) — ลองเลื่อนวันรับ/คืน หรือเลือกไซส์อื่น')
    t.eq(rf.rangeSplitText('M', 1, 1, 1), null)
    t.eq(rf.rangeSplitText('M', null, 1, 1), null)
    t.eq(rf.rangeSplitText('M', 0, null, 1), 'ไซส์ M ไม่ว่างในช่วงนี้ — ลองเลือกวันอื่นหรือไซส์อื่น')
  })

  t.test('catalogFallbackFree: ชุดนี้ available = false → 0 ; ว่าง/ไม่พบ/ยังไม่เลือกวัน → null (ไม่รู้)', () => {
    const cat = items => ({ items, pickup_date: null, return_date: null, days: null })
    t.eq(rf.catalogFallbackFree(cat([{ id: 'a', available: false }]), 'a'), 0)
    t.eq(rf.catalogFallbackFree(cat([{ id: 'a', available: true }]), 'a'), null)
    t.eq(rf.catalogFallbackFree(cat([{ id: 'a', available: null }]), 'a'), null)
    t.eq(rf.catalogFallbackFree(cat([{ id: 'b', available: false }]), 'a'), null, 'ชุดอื่นที่รหัสคล้ายกัน ไม่นับ')
  })

  // ตัวเชื่อมปลอม (ไม่แตะเน็ต): จดว่าเรียกอะไร แล้วตอบตามที่กำหนด
  const fakeSb = reply => {
    const calls = []
    return { calls, rpc: async (fn, args) => { calls.push({ fn, args }); return reply(fn, args) } }
  }

  t.test('fetchRangeFree หลังรัน fix-25: เรียก rental_public_range_free ครั้งเดียว คืนเฉพาะไซส์ที่ขอ', async () => {
    const sb = fakeSb(() => ({ data: { item_id: 'i1', sizes: [{ size: 'M', free: 0 }, { size: null, free: 2 }] }, error: null }))
    const r = await api.fetchRangeFree({ id: 'i1', code: 'TB1' }, '2026-12-20', '2026-12-22', ['M', 'm', null, 'L'], sb)
    t.eq(r, { ok: true, data: { m: 0, '': 2, l: 0 } })
    t.eq(sb.calls, [{ fn: 'rental_public_range_free', args: { p_item_id: 'i1', p_pickup: '2026-12-20', p_return: '2026-12-22' } }])
  })

  t.test('fetchRangeFree ก่อนรัน fix-25: ใช้รายการชุด (ค้นด้วยรหัส + ไซส์ + วัน) แทน ทีละไซส์', async () => {
    const sb = fakeSb((fn, args) => {
      if (fn === 'rental_public_range_free') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }
      const avail = args.p_size === 'M' ? false : true
      return { data: { items: [{ id: 'i1', code: 'TB1', available: avail }, { id: 'i9', code: 'TB10', available: false }], pickup_date: args.p_pickup, return_date: args.p_return, days: 3 }, error: null }
    })
    const r = await api.fetchRangeFree({ id: 'i1', code: 'TB1' }, '2026-12-20', '2026-12-22', ['M', 'L'], sb)
    t.eq(r, { ok: true, data: { m: 0, l: null } })
    const cats = sb.calls.filter(c => c.fn === 'rental_public_catalog')
    t.eq(cats.length, 2)
    t.eq(cats[0].args, { p_category_id: null, p_search: 'TB1', p_pickup: '2026-12-20', p_return: '2026-12-22', p_size: 'M', p_include_accessories: true })
  })

  t.test('fetchRangeFree: ข้อผิดพลาดอื่น (วันผิดกติกา/ชุดถูกปิด) = ok:false (หน้าใช้ผลรายวันตามเดิม)', async () => {
    const sb = fakeSb(() => ({ data: null, error: { code: 'P0001', message: 'ไม่พบชุดนี้ (อาจปิดรับจองออนไลน์แล้ว)' } }))
    const r = await api.fetchRangeFree({ id: 'i1', code: 'TB1' }, '2026-12-20', '2026-12-22', ['M'], sb)
    t.eq(r.ok, false)
    t.eq(sb.calls.length, 1, 'ไม่ไปถามรายการชุดต่อ')
  })

  t.test('หน้าตะกร้า/หน้าชุด ใช้ผล "ว่างตลอดช่วง"', () => {
    const co = t.readText('components/book/CheckoutClient.tsx')
    t.ok(co.includes('combineRangeCheck(min, whole, need)'), 'CheckoutClient รวมผลรายวัน + ว่างตลอดช่วง')
    t.ok(co.includes('ไม่มีตัวที่ว่างตลอดช่วงวันที่เลือก'), 'CheckoutClient มีข้อความ split')
    const it = t.readText('components/book/ItemClient.tsx')
    t.ok(it.includes('rangeSplitText(sizeLabel(size), wholeFree, shortest, needed)'), 'ItemClient เตือนก่อนเพิ่มในรายการจอง')
  })
}
