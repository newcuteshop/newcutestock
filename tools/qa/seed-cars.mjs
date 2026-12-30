// ข้อมูลตัวอย่างร้านเช่ารถ (/cars) ของเว็บซ้อม — ชื่อ เบอร์ ทะเบียน สมมติทั้งหมด
//   รถ 4 คัน: A = SEALION 7 กำลังเช่า คืนวันนี้ + คิวถัดไปเซ็นสัญญาแล้ว · B = Yaris เลยกำหนดคืน + คิวล็อกใกล้หมดเวลา
//             C = City ส่งวันนี้ ยังไม่เซ็นสัญญา ยังไม่วางประกัน · D = Fortuner ซ่อม
//   ลิงก์ลูกค้า (/my-car) อยู่ใน cars.links ของค่าที่ seedAll คืน (คำสั่ง {"op":"seed"} ของ qa-shell ก็เห็น): { path, token, pin } ; pin = เบอร์ 4 ตัวท้ายของลูกค้า
//             today = รอลูกค้าเซ็น · next = เซ็นที่ร้านแล้ว ส่งลิงก์ให้ดูอย่างเดียว · back = ขับอยู่ แชร์ตำแหน่งในภูเก็ต 6 จุดใน 20 นาทีที่ผ่านมา
import { randomUUID as id } from 'node:crypto';
import { installTsxHooks } from '../seat-tests/lib/tsx-hooks.mjs';

const H = 3600e3;
const DAY = 24;
const at = (h) => new Date(Math.round((Date.now() + h * H) / 900e3) * 900e3).toISOString(); // ปัดเป็น 15 นาที
const SIGN = 'M40 120C80 40 120 40 140 120S200 180 240 90S320 60 360 120S440 150 500 80';
const INK = 'M60 130L85 60L110 45L130 90L120 140L150 100L185 85L205 120L235 90L270 95 M300 70L330 130L365 60L395 120L440 80L520 110'; // แบบที่ช่องเซ็นสร้างจริง (หน้าสัญญาแสดงได้)
const SPOTS = ['หน้าตรง', 'หลังตรง', 'ด้านซ้าย', 'ด้านขวา', 'มุมหน้าซ้าย', 'มุมหน้าขวา', 'หน้าปัดเลขไมล์', 'ภายใน'];

export async function seedCars(mock, U, today, { solidPng, addDays }) {
  const M = U.cmgr;
  const put = async (bucket, name, png) => {
    await mock.asOwnerQuery(`insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3::jsonb) on conflict do nothing`, [bucket, name, JSON.stringify({ size: png.length, mimetype: 'image/png' })]);
    mock.putFile(bucket, name, png, 'image/png');
    return name;
  };
  await M.rpc('car_save_settings', { p: {
    shop_name: 'ทะเลใส รถเช่า', lessor_name: 'นางสาวตัวอย่าง ใจดี', lessor_id_no: '1100000000008', lessor_address: '99/9 ถนนตัวอย่าง ตำบลในเมือง อำเภอเมือง จังหวัดภูเก็ต 83000',
    phone: '0812345678', email: 'hello@cars.example', line_id: '@talaysai', banks: [{ bank: 'กสิกร', no: '000-0-00000-0', name: 'นางสาวตัวอย่าง ใจดี' }], promptpay: '0812345678',
    staff: ['พนักงานส่งรถ', 'น้าชัย'], places: ['ที่ร้าน', 'สนามบิน', 'โรงแรมของลูกค้า'],
  } });

  const rates = (a, b, c, d) => [{ min: 1, price: a }, { min: 4, price: b }, { min: 8, price: c }, { min: 15, price: d }];
  const cars = {};
  for (const [key, rgb, car] of [
    ['A', [214, 236, 238], { brand: 'BYD', model: 'SEALION 7', plate: '1กข 1234', color: 'ขาว', year: 2026, fuel: 'ev', seats: 5, rates: rates(2500, 2300, 2200, 2000), deposit: 5000, km_per_day: 300, over_km_fee: 5, odo: 8200, vin: 'TESTVIN0000000001', engine_no: 'TESTENG001', engine_size: '230 กิโลวัตต์',
      features: 'SUV ไฟฟ้า 100%\n5 ที่นั่ง\nหลังคากระจก', tax_due: addDays(today, 18), prb_due: addDays(today, 200), ins_due: addDays(today, 200), ins_company: 'ประกันตัวอย่าง', ins_policy: 'P-0001', ins_class: 'ชั้น 1', buy_price: 1249900, month_cost: 18500, buy_day: addDays(today, -200) }],
    ['B', [246, 226, 196], { brand: 'Toyota', model: 'Yaris Ativ', plate: '2ขค 5678', color: 'เทา', year: 2024, fuel: 'petrol', seats: 5, rates: rates(1200, 1100, 1000, 900), deposit: 3000, odo: 42100, prb_due: addDays(today, -2) }],
    ['C', [222, 226, 240], { brand: 'Honda', model: 'City e:HEV', plate: '3คง 9012', color: 'น้ำเงิน', year: 2025, fuel: 'hybrid', seats: 5, rates: rates(1400, 1300, 1200, 1100), deposit: 3000, odo: 15800 }],
    ['D', [232, 232, 226], { brand: 'Toyota', model: 'Fortuner', plate: '4จฉ 3456', color: 'ดำ', year: 2023, fuel: 'diesel', seats: 7, rates: rates(2800, 2600, 2400, 2200), deposit: 5000, odo: 61000, status: 'repair' }],
  ]) {
    cars[key] = id();
    const photo = await put('car-public', `cars/${cars[key]}/cover.png`, solidPng(960, 720, rgb));
    await M.rpc('car_save_car', { p_id: cars[key], p: { province: 'ภูเก็ต', gear: 'auto', photos: [photo], sort: key.charCodeAt(0), ...car } });
  }

  const cus = {};
  for (const [key, c] of [
    ['somchai', { name: 'สมชาย ใจดี', phone: '0891110001', line: 'somchai.t', email: 'somchai@mail.example', id_no: '1100000000016', address: '1 หมู่ 1 ตำบลทดสอบ อำเภอเมือง จังหวัดกระบี่', license_no: '60000001', license_kind: 'ส่วนบุคคล', license_day: addDays(today, -900), license_exp: addDays(today, 900) }],
    ['mali', { name: 'มะลิ พรหมมา', phone: '0891110002', line: 'mali.p', id_no: '1100000000024', license_no: '60000002', license_exp: addDays(today, -5) }],
    ['corp', { kind: 'company', name: 'บริษัท ตัวอย่างการค้า จำกัด', contact_name: 'คุณนก', phone: '0891110003', id_no: '0000000000001', address: '88 ถนนตัวอย่าง กรุงเทพฯ 10000', license_no: '60000003', license_exp: addDays(today, 400) }],
    ['black', { name: 'เคยมีปัญหา ทดลอง', phone: '0891110004' }],
    ['anan', { name: 'อนันต์ สายลมหนาวยาวนานนามสกุลยาวมาก', phone: '0891110005', license_no: '60000005', license_exp: addDays(today, 60) }],
    ['piti', { name: 'ปิติ ลูกค้าใหม่', phone: '0891110006' }], // ร้านใส่แค่ชื่อกับเบอร์ ที่เหลือลูกค้ากรอกเองในลิงก์
  ]) {
    cus[key] = id();
    await U.cstaff.rpc('car_save_customer', { p_id: cus[key], p: c });
  }
  await put('car-files', `cust/${cus.somchai}/id.png`, solidPng(640, 400, [226, 238, 246]));
  await put('car-files', `cust/${cus.somchai}/lic.png`, solidPng(640, 400, [238, 246, 226]));
  await M.rpc('car_save_customer', { p_id: cus.somchai, p: { id_photo: `cust/${cus.somchai}/id.png`, license_photo: `cust/${cus.somchai}/lic.png` } });
  await M.rpc('car_save_customer', { p_id: cus.black, p: { black: true, black_reason: 'คืนรถช้าและไม่จ่ายค่าปรับ' } });

  const pay = (kind, amount, over = {}) => ({ id: id(), kind, amount, method: 'transfer', ...over });
  const info = async (bid, odo, energy, over = {}) => ({
    id_ok: true, odo, energy, sign: SIGN, damage: '',
    photos: await Promise.all(SPOTS.map(async (spot, i) => ({ spot, path: await put('car-files', `rent/${bid}/${over.tag ?? 'out'}${i}.png`, solidPng(640, 480, [200 + i * 4, 224, 226])) }))),
    checks: [{ name: 'กันชนหน้า', ok: true }, { name: 'ประตูซ้าย', ok: false, note: 'รอยขีดเดิมยาว 5 ซม.' }, { name: 'กุญแจ', ok: true }, { name: 'ยางอะไหล่/ชุดปะยาง', ok: true }],
    ...over, tag: undefined,
  });
  const B = {};
  const book = async (key, car, who, a, z, days, price, over = {}) => {
    B[key] = id();
    return U.cstaff.rpc('car_save_booking', { p_id: B[key], p: { car_id: cars[car], customer_id: cus[who], start_at: at(a), end_at: at(z), days, day_price: price, deposit: 5000, km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 5000,
      pickup_place: 'ที่ร้าน', return_place: 'ที่ร้าน', dest: 'ภูเก็ต พังงา', source: 'LINE', ...over } });
  };
  // ข้อความสัญญาทั้งฉบับจากโค้ดจริงของแอป (หน้าลูกค้าและหน้าหลังร้านต้องอ่านได้เหมือนของจริง)
  installTsxHooks();
  const { makeDocSnap } = await import('../../components/cars/docs/contractData.ts');
  const { parseCarBoot } = await import('../../lib/cars.ts');
  const boot = parseCarBoot(await M.rpc('car_boot'));
  const snapOf = (b) => ({ ...makeDocSnap(b, boot.cars.find((c) => c.id === b.car_id), boot.settings, b.pickup_place), seen: b.seen });
  const sign = async (key) => {
    const b = await M.rpc('car_booking', { p_id: B[key] });
    return M.rpc('car_sign', { p_id: B[key], p_contract: id(), p_seen: b.updated_at, p_snap: snapOf(b),
      p_signs: { customer: INK, shop: INK, witness1: INK, witness2: INK, names: { customer: b.customer.name, shop: 'นางสาวตัวอย่าง ใจดี', witness1: 'พยาน หนึ่ง', witness2: 'พยาน สอง' } } });
  };
  const go = (key, to, h, p) => M.rpc('car_move', { p_id: B[key], p_to: to, p: { at: h === null ? undefined : at(h), ...p } });

  // ประวัติเก่า (กราฟ/รายงาน)
  for (const [i, [car, who, d, days, price]] of [['A', 'somchai', -58, 5, 2300], ['A', 'corp', -45, 9, 2200], ['B', 'anan', -40, 3, 1200], ['C', 'mali', -33, 4, 1300], ['A', 'anan', -26, 3, 2500], ['B', 'somchai', -20, 8, 1000], ['A', 'corp', -14, 4, 2300], ['C', 'anan', -9, 2, 1400]].entries()) {
    const k = `old${i}`;
    await book(k, car, who, d * DAY, (d + days) * DAY, days, price, { deposit: 3000, source: ['LINE', 'Facebook', 'TikTok'][i % 3] });
    const on = (n) => addDays(today, d + n);
    for (const p of [pay('rent', days * price, { paid_on: on(0), method: i % 2 ? 'cash' : 'transfer' }), pay('deposit_in', 3000, { paid_on: on(0) })]) await M.rpc('car_pay', { p_id: B[k], p });
    await go(k, 'out', d * DAY, { info: await info(B[k], 1000 + i, 100), skip: 'ข้อมูลตัวอย่าง' });
    await go(k, 'done', (d + days) * DAY, { info: await info(B[k], 1300 + i, 90, { tag: 'in' }), pay: [pay('deposit_out', 3000, { paid_on: on(days) })] });
  }
  // A: กำลังเช่า คืนวันนี้ (เซ็นแล้ว) + คิวถัดไป
  await book('back', 'A', 'somchai', -50, 5, 3, 2500, { pay: [pay('rent', 7500), pay('deposit_in', 5000)], take_by: 'พนักงานส่งรถ', return_place: 'สนามบิน' });
  await sign('back');
  await go('back', 'out', -50, { info: await info(B.back, 8300, 100) });
  await book('next', 'A', 'corp', 30, 126, 4, 2300, { pay: [pay('rent', 1000)], pickup_place: 'https://maps.example/hotel', send_by: 'น้าชัย' });
  await sign('next');
  // B: คืนแล้วยังถือประกัน (มีความเสียหาย) + เลยกำหนดคืน + คิวล็อกรอมัดจำ
  await book('held', 'B', 'mali', -8 * DAY, -6 * DAY, 2, 1200, { deposit: 3000, pay: [pay('rent', 2400), pay('deposit_in', 3000)] });
  await go('held', 'out', -8 * DAY, { info: await info(B.held, 42000, 100), skip: 'ข้อมูลตัวอย่าง' });
  await go('held', 'done', -6 * DAY, { info: await info(B.held, 42150, 60, { tag: 'in', damage: 'กันชนหลังถลอก' }), charges: [{ name: 'ทำสีกันชนหลัง', amount: 1500 }] });
  await book('late', 'B', 'anan', -80, -3, 3, 1200, { pay: [pay('rent', 3600), pay('deposit_in', 3000, { method: 'cash' })], deposit: 3000 });
  await go('late', 'out', -80, { info: await info(B.late, 42200, 100), skip: 'ข้อมูลตัวอย่าง' });
  await book('hold', 'B', 'mali', 60, 108, 2, 1200, { status: 'hold', hold_until: at(3), deposit: 3000 });
  // C: ส่งวันนี้ ยังไม่เซ็น ยังไม่วางประกัน ค้างค่าเช่า
  await book('today', 'C', 'somchai', 3, 75, 3, 1400, { pay: [pay('rent', 1000)], deposit: 3000, extras: [{ name: 'ส่ง-รับรถนอกสถานที่', amount: 500 }], drivers: [{ name: 'มาลี ใจดี', phone: '0891110009', license_no: '60000009' }], pickup_place: 'โรงแรมตัวอย่าง ห้อง 101', send_by: 'พนักงานส่งรถ' });
  await book('ask', 'C', 'piti', 120, 168, 2, 1400, { pay: [pay('rent', 1000)], deposit: 3000 });
  await book('cancel', 'C', 'anan', 200, 250, 2, 1400);
  await go('cancel', 'cancelled', null, { reason: 'ลูกค้าเปลี่ยนแผน' });
  await U.cstaff.rpc('car_save_block', { p_id: id(), p_car: cars.D, p_from: at(-24), p_to: at(96), p_reason: 'เข้าศูนย์' });
  for (const [car, d, cat, amount, vendor] of [['A', -30, 'installment', 18500, 'ไฟแนนซ์ตัวอย่าง'], ['A', -3, 'wash', 250, 'คาร์แคร์'], ['D', -1, 'repair', 6200, 'ศูนย์บริการ'], [null, 0, 'ads', 1000, 'โฆษณา'], ['B', 0, 'energy', 400, 'ปั๊ม']]) {
    await M.rpc('car_save_expense', { p_id: id(), p: { car_id: car && cars[car], day: addDays(today, d), cat, amount, vendor } });
  }
  // ลิงก์ลูกค้า
  const links = {};
  for (const key of ['today', 'next', 'back']) {
    const b = await M.rpc('car_booking', { p_id: B[key] });
    const l = await U.cstaff.rpc('car_link_make', { p_id: B[key], p_seen: b.updated_at, p_snap: b.contract_ok ? null : snapOf(b), p_shop: b.contract_ok ? null : { name: 'พนักงานส่งรถ', sign: INK, cus_at: b.customer.updated_at } });
    links[key] = { path: `/my-car/${l.token}`, token: l.token, pin: b.customer.phone.slice(-4) };
  }
  links.ask = await U.cstaff.rpc('car_link_ask', { p_id: B.ask }).then((l) => ({ path: `/my-car/${l.token}`, token: l.token, pin: '0006' }));
  // ลูกค้ากดแชร์เองเมื่อ 20 นาทีก่อน แล้วขับจากสนามบินลงมาทางตัวเมือง (จุดเรียงเก่า → ใหม่ ตามลำดับที่เก็บจริง)
  await mock.callRpc({ role: 'service_role', uid: null }, 'mycar_point', { p_token: links.back.token, p_lat: 8.1111, p_lng: 98.3065, p_acc: 18, p_start: true });
  await mock.asOwnerQuery(`update public.car_points set at = now() - interval '20 minutes' where booking_id = $1`, [B.back]);
  await mock.asOwnerQuery(`update public.car_links set share_at = now() - interval '20 minutes' where booking_id = $1`, [B.back]);
  for (const [min, lat, lng, acc] of [[16, 8.0702, 98.3347, 12], [12, 8.0221, 98.3338, 25], [8, 7.9789, 98.3636, 9], [4, 7.9266, 98.3877, 40], [1, 7.8846, 98.3893, 11]]) {
    await mock.asOwnerQuery(`insert into public.car_points (booking_id, at, lat, lng, acc) values ($1, now() - make_interval(mins => $2::int), $3::float8, $4::float8, $5::int)`, [B.back, min, lat, lng, acc]);
  }
  return { cars, customers: cus, rentals: B, links };
}
