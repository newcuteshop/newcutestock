// supabase-fix-39 ถึง 45 — ร้านเช่ารถ: สิทธิ์ กันจองซ้อน รับ-คืนรถ สัญญา เงินประกัน รายงาน
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO, loadSqlFile, eq, ok, money, expectErr, uuid } from '../run.mjs';

const FILES = ['39-cars', '40-cars-rent', '41-cars-flow', '42-cars-report', '43-cars-driver', '44-cars-link', '45-cars-link-page'].map((f) => `supabase-fix-${f}.sql`);
const RATES = [{ min: 1, price: 2500 }, { min: 4, price: 2300 }, { min: 8, price: 2200 }, { min: 15, price: 2000 }];
const H = 3600e3;
const at = (h) => new Date(Date.now() + h * H).toISOString();
const today = async (ctx) => (await ctx.pg.one(`select public.pos_bkk_today()::text as d`)).d;

async function newCar(s, over = {}) {
  const id = uuid();
  await s.boss.rpc('car_save_car', { p_id: id, p: { brand: 'BYD', model: 'SEALION 7', plate: `${1 + Math.floor(Math.random() * 9)}กข ${Math.floor(1000 + Math.random() * 8999)}`, province: 'กรุงเทพมหานคร', fuel: 'ev', rates: RATES, deposit: 5000, km_per_day: 300, over_km_fee: 5, odo: 1000, ...over } });
  return id;
}
async function newCustomer(s, over = {}) {
  const id = uuid();
  await s.staff.rpc('car_save_customer', { p_id: id, p: { name: 'ลูกค้าทดสอบ', phone: '081-234-5678', id_no: '1100000000001', ...over } });
  return id;
}
const rent = (car, cus, a, z, over = {}) => ({ car_id: car, customer_id: cus, start_at: at(a), end_at: at(z), days: 2, day_price: 2500, deposit: 5000, km_per_day: 300, over_km_fee: 5, ...over });
const full = (over = {}) => ({ id_ok: true, odo: 5000, energy: 80, checks: [{ name: 'กุญแจ', ok: true }], photos: Array.from({ length: 8 }, (_, i) => ({ spot: `มุม ${i}`, path: 'x' })), sign: 'M0 0L10 10L20 20L30 30', ...over });
const skip = { skip: 'ทดสอบ' };
const pay = (kind, amount, over = {}) => ({ id: uuid(), kind, amount, method: 'transfer', ...over });

export async function setup(ctx, state) {
  state.admin = await ctx.makeUser({ name: 'แอดมิน', role: 'admin' });
  state.boss = await ctx.makeUser({ name: 'ผู้จัดการรถ', perms: { car: true, car_manage: true } });
  state.staff = await ctx.makeUser({ name: 'พนักงานรถ', perms: { car: true } });
  state.staff2 = await ctx.makeUser({ name: 'พนักงานรถ 2', perms: { car: true } });
  state.drive = await ctx.makeUser({ name: 'คนส่งรถ', perms: { car_drive: true } });
  state.other = await ctx.makeUser({ name: 'ร้านเช่าชุด', perms: { rental: true, rental_manage: true } });
}

export function register(test) {
  test('ตารางตรวจผลท้ายไฟล์ทุกไฟล์ขึ้น "ถูกต้อง" และแต่ละไฟล์เล็กพอให้ก๊อปวาง', async (ctx) => {
    for (const [i, f] of FILES.entries()) {
      const res = ctx.loadResults[f];
      const rows = res[res.length - 1].rows;
      eq(rows.length, [2, 2, 3, 2, 4, 3, 1][i], f);
      for (const r of rows) eq(r['ผล'], 'ถูกต้อง', `${f} ${r['รายการ']}`);
      ok(Buffer.byteLength(await readFile(path.join(REPO, f), 'utf8')) < 16000, `${f} ใหญ่เกิน 16,000 ไบต์`);
    }
  });

  test('คนนอกร้าน/ไม่ล็อกอิน เรียกไม่ได้ และอ่านตารางตรงไม่ได้ทุกคน', async (ctx, s) => {
    const id = uuid();
    for (const [fn, a] of [['car_boot', {}], ['car_home', {}], ['car_badges', {}], ['car_brand', {}], ['car_rentals', {}], ['car_customers', {}], ['car_booking', { p_id: id }],
      ['car_history', { p_car: id }], ['car_contract', { p_contract: id }], ['car_who', { p_car: id, p_at: at(0) }], ['car_calendar', { p_from: '2026-12-01', p_to: '2026-12-02' }],
      ['car_money', { p_from: '2026-12-01', p_to: '2026-12-01' }], ['car_save_customer', { p_id: id, p: { name: 'x' } }], ['car_save_booking', { p_id: id, p: {} }],
      ['car_pay', { p_id: id, p: {} }], ['car_move', { p_id: id, p_to: 'out' }], ['car_save_expense', { p_id: id, p: {} }], ['car_delete_block', { p_id: id }]]) {
      await expectErr(() => s.other.rpc(fn, a), 'ไม่มีสิทธิ์ใช้ร้านเช่ารถ', { code: '42501' });
      await expectErr(() => ctx.anon.rpc(fn, a), /permission denied/);
    }
    for (const t of ['settings', 'cars', 'customers', 'blocks', 'logs', 'bookings', 'contracts', 'payments', 'expenses']) {
      await expectErr(() => s.admin.all(`select * from public.car_${t}`), /permission denied/);
      await expectErr(() => ctx.anon.all(`select * from public.car_${t}`), /permission denied/);
    }
    await expectErr(() => s.admin.rpc('car__me'), /permission denied/);
  });

  test('เฉพาะผู้จัดการ: ตั้งค่า รถ รายงาน ลบ บัญชีดำ ; พนักงานไม่เห็นต้นทุนรถ', async (ctx, s) => {
    const car = await newCar(s, { buy_price: 1200000, month_cost: 18000, owner_name: 'เจ้าของรถ' });
    const cus = await newCustomer(s);
    for (const [fn, a] of [['car_save_settings', { p: { shop_name: 'x' } }], ['car_save_car', { p_id: car, p: { color: 'แดง' } }], ['car_report', { p_from: '2026-01-01', p_to: '2026-12-31' }],
      ['car_delete', { p_what: 'car', p_id: car }], ['car_wipe_customer', { p_id: cus }], ['car_save_customer', { p_id: cus, p: { black: true, black_reason: 'x' } }]]) {
      await expectErr(() => s.staff.rpc(fn, a), 'ทำได้เฉพาะผู้จัดการร้านเช่ารถ', { code: '42501' });
    }
    const seen = (await s.staff.rpc('car_boot')).cars.find((c) => c.id === car);
    ok(!('buy_price' in seen) && !('month_cost' in seen) && !('owner_name' in seen), 'พนักงานต้องไม่เห็นต้นทุน');
    money((await s.boss.rpc('car_boot')).cars.find((c) => c.id === car).buy_price, 1200000);
    eq((await s.staff.rpc('car_boot')).manager, false); eq((await s.admin.rpc('car_boot')).manager, true);
  });

  test('ตั้งค่าร้าน: ส่งเฉพาะที่แก้ ค่าอื่นคงเดิม ; ค่า null = ลบคีย์', async (ctx, s) => {
    await s.boss.rpc('car_save_settings', { p: { shop_name: 'เช่ารถทดสอบ', phone: '02', grace_hours: 1 } });
    const r = await s.boss.rpc('car_save_settings', { p: { phone: null, grace_hours: 2 } });
    eq(r, { shop_name: 'เช่ารถทดสอบ', grace_hours: 2 });
    eq((await s.staff.rpc('car_brand')).shop_name, 'เช่ารถทดสอบ');
    await expectErr(() => s.boss.rpc('car_save_settings', { p: [1] }), 'ข้อมูลตั้งค่าไม่ถูกต้อง');
  });

  test('รถ: ส่งซ้ำไม่เกิดคันซ้ำ ทะเบียนซ้ำไม่ได้ ตารางราคาผิดรูปไม่ได้', async (ctx, s) => {
    const id = await newCar(s, { plate: '9ฮฮ 9999' });
    await s.boss.rpc('car_save_car', { p_id: id, p: { color: 'ขาว' } });
    const cars = (await s.boss.rpc('car_boot')).cars.filter((c) => c.plate === '9ฮฮ 9999');
    eq(cars.length, 1); eq(cars[0].color, 'ขาว'); eq(cars[0].rates, RATES);
    await expectErr(() => newCar(s, { plate: '9ฮฮ9999' }), 'ทะเบียนรถนี้มีในระบบแล้ว');
    for (const rates of [[{ min: 2, price: 100 }], [{ min: 1, price: 100 }, { min: 1, price: 90 }], [{ min: 1, price: 0 }], [{ min: 1 }], {}, [{ min: 1, price: 'abc' }]]) {
      await expectErr(() => newCar(s, { plate: '', rates }), /ตารางราคาไม่ถูกต้อง|invalid input syntax/);
    }
    await expectErr(() => newCar(s, { brand: '', model: ' ', plate: '' }), 'ใส่ยี่ห้อหรือรุ่นรถก่อน');
    await expectErr(() => newCar(s, { plate: '', seats: 0 }), 'ข้อมูลบางช่องไม่ถูกต้อง');
    await expectErr(() => newCar(s, { plate: '', deposit: -1 }), 'ข้อมูลบางช่องไม่ถูกต้อง');
  });

  test('จอง: คิดยอดรวมเอง เลขที่เรียงต่อกัน ส่งซ้ำได้ใบเดิม', async (ctx, s) => {
    const car = await newCar(s), cus = await newCustomer(s), id = uuid();
    const p = rent(car, cus, 24, 72, { days: 2, discount: 200, extras: [{ name: 'ส่งรถสนามบิน', amount: 500 }], total: 1, status: 'done', code: 'HACK' });
    const b = await s.staff.rpc('car_save_booking', { p_id: id, p });
    money(b.total, 5300); money(b.due, 5300); eq(b.status, 'booked'); ok(/^CR\d{4}-\d{3}$/.test(b.code), b.code);
    const again = await s.staff.rpc('car_save_booking', { p_id: id, p });
    eq(again.code, b.code);
    const b2 = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 100, 120) });
    eq(Number(b2.code.slice(7)), Number(b.code.slice(7)) + 1);
    await expectErr(() => s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 200, 190) }), 'เวลาคืนต้องหลังเวลารับ');
    await expectErr(() => s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 200, 210, { days: 1, discount: 9999 }) }), 'ส่วนลดเกินค่าเช่า');
    await expectErr(() => s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 200, 210, { extras: [{ name: 'x', amount: -5 }] }) }), 'ข้อมูลบางช่องไม่ถูกต้อง');
    await expectErr(() => s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, uuid(), 200, 210) }), 'เลือกรถ ลูกค้า');
  });

  test('กันจองซ้อน: ชนใบจอง ช่วงงดให้เช่า ; ต่อกันพอดีได้ ; ล็อกคิวหมดเวลาไม่กันที่', async (ctx, s) => {
    const car = await newCar(s), cus = await newCustomer(s);
    const a = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 48, 96) });
    await expectErr(() => s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 90, 120) }), `รถไม่ว่าง ชนกับ ${a.code}`, { code: '23P01' });
    await expectErr(() => s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 40, 200) }), 'รถไม่ว่าง');
    const z = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: { ...rent(car, cus, 96, 120), start_at: a.end_at } });
    await expectErr(() => s.staff.rpc('car_save_booking', { p_id: z.id, p: { start_at: at(95) }, p_seen: z.updated_at }), 'รถไม่ว่าง');
    const bl = uuid();
    await s.staff.rpc('car_save_block', { p_id: bl, p_car: car, p_from: at(150), p_to: at(170), p_reason: 'เข้าศูนย์' });
    await expectErr(() => s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 160, 200) }), 'ช่วงงดให้เช่า เข้าศูนย์');
    await expectErr(() => s.staff.rpc('car_save_block', { p_id: uuid(), p_car: car, p_from: at(50), p_to: at(60), p_reason: '' }), 'รถไม่ว่าง');
    await s.staff.rpc('car_delete_block', { p_id: bl });
    const h = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 160, 200, { status: 'hold', hold_until: at(2) }) });
    eq(h.status, 'hold');
    await expectErr(() => s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 160, 200) }), 'รถไม่ว่าง');
    await ctx.pg.query(`update public.car_bookings set hold_until = now() - interval '1 minute' where id = $1`, [h.id]);
    await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 160, 200) });
    await expectErr(() => s.staff.rpc('car_pay', { p_id: h.id, p: pay('rent', 1000) }), 'รถไม่ว่าง');
    money((await s.staff.rpc('car_booking', { p_id: h.id })).paid, 0, 'รับเงินไม่สำเร็จต้องไม่มีเงินค้าง');
  });

  test('แก้พร้อมกันสองเครื่อง: เครื่องที่ข้อมูลเก่าต้องถูกเตือน', async (ctx, s) => {
    const car = await newCar(s), cus = await newCustomer(s);
    const b = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 24, 48) });
    await s.staff.rpc('car_save_booking', { p_id: b.id, p: { note: 'เครื่อง 1' }, p_seen: b.updated_at });
    await expectErr(() => s.staff2.rpc('car_save_booking', { p_id: b.id, p: { note: 'เครื่อง 2' }, p_seen: b.updated_at }), 'มีคนแก้ใบเช่านี้ไปแล้ว', { code: 'CR409' });
  });

  test('ครบวงจร: มัดจำ → เซ็น → ส่งมอบ → รับคืน หักประกัน คืนประกัน → ยอดเป็นศูนย์', async (ctx, s) => {
    const car = await newCar(s), cus = await newCustomer(s);
    let b = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: { ...rent(car, cus, -1, 47, { status: 'hold' }), pay: [pay('rent', 1000)] } });
    eq(b.status, 'booked', 'รับมัดจำแล้วต้องยืนยันเอง'); money(b.due, 4000);
    await expectErr(() => s.staff.rpc('car_pay', { p_id: b.id, p: pay('rent', 4000.01) }), 'รับเกินยอดค้างชำระ');
    const same = pay('rent', 4000);
    await s.staff.rpc('car_pay', { p_id: b.id, p: same });
    b = await s.staff.rpc('car_pay', { p_id: b.id, p: same });
    money(b.paid, 5000, 'ส่งซ้ำต้องไม่รับซ้ำ'); money(b.due, 0);
    b = await s.staff.rpc('car_pay', { p_id: b.id, p: pay('deposit_in', 5000, { method: 'cash' }) }); money(b.held, 5000);
    // สัญญา
    await expectErr(() => s.staff.rpc('car_sign', { p_id: b.id, p_contract: uuid(), p_snap: { a: 1 }, p_signs: {}, p_seen: b.updated_at }), 'ยังไม่มีลายเซ็นลูกค้า');
    const k = uuid();
    b = await s.staff.rpc('car_sign', { p_id: b.id, p_contract: k, p_snap: { title: 'สัญญาเช่ารถ' }, p_signs: { customer: 'M0 0L10 10L20 20L30 30' }, p_seen: b.updated_at });
    eq(b.contract_ok, true); eq(b.contracts.length, 1); eq(b.contracts[0].no, 1); ok(!('snap' in b.contracts[0]));
    const c = await s.staff.rpc('car_contract', { p_contract: k });
    eq(c.snap.title, 'สัญญาเช่ารถ'); eq(c.snap.booking.id, b.id); eq(c.sha.length, 64);
    // ส่งมอบ
    b = await s.staff.rpc('car_move', { p_id: b.id, p_to: 'out', p: { at: at(-1), info: full({ odo: 1200, energy: 90 }) } });
    eq(b.status, 'out'); eq(b.out_info.by, 'พนักงานรถ');
    eq((await s.staff.rpc('car_boot')).cars.find((x) => x.id === car).odo, 1200);
    eq((await s.staff.rpc('car_move', { p_id: b.id, p_to: 'out' })).status, 'out', 'กดซ้ำไม่พัง');
    // ต่อวันเช่า → สัญญาต้องเซ็นใหม่
    b = await s.staff.rpc('car_save_booking', { p_id: b.id, p: { end_at: at(71), days: 3, car_id: uuid(), start_at: at(-30) }, p_seen: b.updated_at });
    money(b.total, 7500); eq(b.contract_ok, false); eq(b.car_id, car, 'ส่งมอบแล้วเปลี่ยนรถไม่ได้');
    // รับคืน
    await expectErr(() => s.staff.rpc('car_move', { p_id: b.id, p_to: 'done', p: { info: { odo: 1100 } } }), 'เลขไมล์ตอนคืนน้อยกว่าตอนส่งมอบ');
    await expectErr(() => s.staff.rpc('car_move', { p_id: b.id, p_to: 'done', p: { info: full({ odo: 1500 }), pay: [pay('deposit_out', 5001)] } }), 'คืนเกินเงินประกันที่ถืออยู่');
    eq((await s.staff.rpc('car_booking', { p_id: b.id })).status, 'out', 'รับคืนไม่สำเร็จต้องไม่เปลี่ยนสถานะ');
    b = await s.staff.rpc('car_move', { p_id: b.id, p_to: 'done', p: { info: full({ odo: 1500, energy: 50 }), charges: [{ name: 'ค่าล้างรถ', amount: 300 }], pay: [pay('deposit_use', 2800), pay('deposit_out', 2200)] } });
    eq(b.status, 'done'); money(b.total, 7800); money(b.paid, 7800); money(b.due, 0); money(b.held, 0);
    // ใบสั่งมาทีหลัง
    await expectErr(() => s.staff.rpc('car_set_charges', { p_id: b.id, p_charges: [{ name: 'ใบสั่ง', amount: 500 }], p_seen: at(0) }), 'มีคนแก้ใบเช่านี้');
    b = await s.staff.rpc('car_set_charges', { p_id: b.id, p_charges: [...b.charges, { name: 'ใบสั่ง', amount: 500 }], p_seen: b.updated_at });
    money(b.due, 500);
    const who = await s.staff.rpc('car_who', { p_car: car, p_at: at(-0.5) });
    eq(who.length, 1); eq(who[0].customer.id_no, '1100000000001');
    eq((await s.staff.rpc('car_who', { p_car: car, p_at: at(-5) })).length, 0);
    ok(b.logs.length >= 8, 'ต้องมีประวัติครบ');
  });

  test('ส่งมอบไม่ได้ถ้าคันนั้นยังไม่รับคืน / รถซ่อม ; ผู้จัดการย้อนได้', async (ctx, s) => {
    const car = await newCar(s), cus = await newCustomer(s);
    let a = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, -50, -2) });
    a = await s.boss.rpc('car_move', { p_id: a.id, p_to: 'out', p: { at: at(-50), ...skip } });
    const id = uuid();
    await expectErr(() => s.staff.rpc('car_save_booking', { p_id: id, p: rent(car, cus, -1, 20) }), `ชนกับ ${a.code}`);
    const z = await s.staff.rpc('car_save_booking', { p_id: id, p: rent(car, cus, 1, 20) });
    await expectErr(() => s.staff.rpc('car_move', { p_id: z.id, p_to: 'out' }), `ยังไม่ได้รับคืนจาก ${a.code}`);
    await expectErr(() => s.staff.rpc('car_move', { p_id: a.id, p_to: 'booked' }), 'ทำได้เฉพาะผู้จัดการ');
    a = await s.staff.rpc('car_move', { p_id: a.id, p_to: 'done', p: { info: full() } });
    await expectErr(() => s.staff.rpc('car_move', { p_id: a.id, p_to: 'out' }), 'ทำได้เฉพาะผู้จัดการ');
    eq((await s.boss.rpc('car_move', { p_id: a.id, p_to: 'out' })).in_at, null);
    await s.boss.rpc('car_move', { p_id: a.id, p_to: 'done', p: skip });
    await s.boss.rpc('car_save_car', { p_id: car, p: { status: 'repair' } });
    await expectErr(() => s.staff.rpc('car_move', { p_id: z.id, p_to: 'out' }), 'ซ่อม');
    await expectErr(() => s.staff.rpc('car_move', { p_id: z.id, p_to: 'done' }), 'เปลี่ยนสถานะนี้ไม่ได้');
    await expectErr(() => s.staff.rpc('car_move', { p_id: z.id, p_to: 'cancelled' }), 'ใส่เหตุผล');
    const x = await s.staff.rpc('car_move', { p_id: z.id, p_to: 'cancelled', p: { reason: 'ลูกค้าเลื่อน' } });
    money(x.due, 0); eq(x.cancel_reason, 'ลูกค้าเลื่อน');
  });

  test('ต่อเวลาล็อกคิวที่หมดแล้ว ต้องเช็กคิวชนใหม่ ; ยกเลิกแล้วยังถือเงินประกัน = ขึ้นหน้าแรกและตัวเลขบนเมนู', async (ctx, s) => {
    const car = await newCar(s), cus = await newCustomer(s);
    let h = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: { ...rent(car, cus, 200, 224), hold_until: at(5) } });
    await ctx.pg.query(`update public.car_bookings set status = 'hold', hold_until = now() - interval '1 hour' where id = $1`, [h.id]);
    const taken = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 210, 230) });
    h = await s.staff.rpc('car_booking', { p_id: h.id });
    await expectErr(() => s.staff.rpc('car_save_booking', { p_id: h.id, p: { hold_until: at(10) }, p_seen: h.updated_at }), `ชนกับ ${taken.code}`);
    const n0 = (await s.staff.rpc('car_badges')).rentals;
    const dep = pay('deposit_in', 4000);
    await s.staff.rpc('car_pay', { p_id: taken.id, p: dep });
    await s.staff.rpc('car_move', { p_id: taken.id, p_to: 'cancelled', p: { reason: 'เปลี่ยนใจ' } });
    const row = (await s.staff.rpc('car_home')).rows.find((x) => x.id === taken.id);
    eq([row.status, Number(row.held), Number(row.due)], ['cancelled', 4000, 0]);
    eq((await s.staff.rpc('car_badges')).rentals, n0 + 1);
    await s.staff.rpc('car_pay', { p_id: taken.id, p: pay('deposit_out', 4000) });
    ok(!(await s.staff.rpc('car_home')).rows.some((x) => x.id === taken.id), 'คืนครบแล้วหายจากหน้าแรก');
    eq((await s.staff.rpc('car_badges')).rentals, n0);
  });

  test('คันก่อนคืนช้ากว่าคิวถัดไป: รับคืนแล้วส่งให้คิวถัดไปได้ ; ย้อนรับคืนทับคิวใหม่ไม่ได้ ; คิวถัดไปไม่นับล็อกที่หมดแล้ว', async (ctx, s) => {
    const car = await newCar(s, { odo: 5000 }), cus = await newCustomer(s);
    const a = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 200, 224) });
    const b = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 225, 260) });
    await s.boss.rpc('car_move', { p_id: a.id, p_to: 'out', p: { ...skip, at: at(-30), info: full() } });
    await ctx.pg.query(`update public.car_bookings set start_at = now() - interval '30 hours', end_at = now() - interval '2 hours' where id = $1`, [a.id]);
    await ctx.pg.query(`update public.car_bookings set start_at = now() - interval '1 hour', end_at = now() + interval '40 hours' where id = $1`, [b.id]);
    await expectErr(() => s.boss.rpc('car_move', { p_id: b.id, p_to: 'out', p: { ...skip, info: full() } }), 'ยังไม่ได้รับคืนจาก');
    await s.boss.rpc('car_move', { p_id: a.id, p_to: 'done', p: { ...skip, at: at(-0.5), info: full({ odo: 5100 }) } });
    eq((await s.boss.rpc('car_move', { p_id: b.id, p_to: 'out', p: { ...skip, info: full({ odo: 5100 }) } })).status, 'out');
    // คืนก่อนกำหนด แล้วมีคนจองช่วงที่ว่าง → ย้อนรับคืนต้องถูกห้ามพร้อมบอกเลขใบ
    const car2 = await newCar(s, { odo: 5000 });
    const c = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car2, cus, -1, 60) });
    await s.boss.rpc('car_move', { p_id: c.id, p_to: 'out', p: { ...skip, at: at(-1), info: full() } });
    await s.boss.rpc('car_move', { p_id: c.id, p_to: 'done', p: { ...skip, info: full({ odo: 5050 }) } });
    const old = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: { ...rent(car2, cus, 20, 30), hold_until: at(5) } });
    await ctx.pg.query(`update public.car_bookings set status = 'hold', hold_until = now() - interval '1 hour' where id = $1`, [old.id]);
    const d = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car2, cus, 21, 50) });
    eq((await s.staff.rpc('car_booking', { p_id: c.id })).next.id, d.id, 'ข้ามล็อกคิวที่หมดเวลา');
    await expectErr(() => s.boss.rpc('car_move', { p_id: c.id, p_to: 'out', p: { reason: 'กดผิด' } }), `ชนกับ ${d.code}`);
    await s.staff.rpc('car_move', { p_id: d.id, p_to: 'cancelled', p: { reason: 'เปลี่ยนใจ' } });
    eq((await s.boss.rpc('car_move', { p_id: c.id, p_to: 'out', p: { reason: 'กดผิด' } })).status, 'out');
  });

  test('ค้นหาทะเบียน: พิมพ์ติดกันหรือเว้นวรรคก็เจอ', async (ctx, s) => {
    const cus = await newCustomer(s), find = async (q) => (await s.staff.rpc('car_rentals', { p_q: q })).rows.length;
    await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(await newCar(s, { plate: '8ฬฬ 7001' }), cus, 300, 320) });
    await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(await newCar(s, { plate: '8ฬฬ7002' }), cus, 300, 320) });
    eq([await find('8ฬฬ7001'), await find('8ฬฬ 7001'), await find('8ฬฬ 7002'), await find('8ฬฬ7002'), await find('8ฬฬ 7009')], [1, 1, 1, 1, 0]);
  });

  test('ยกเลิกรายการเงิน: ต้องมีเหตุผล วันก่อนเฉพาะผู้จัดการ และห้ามทำให้เงินประกันติดลบ', async (ctx, s) => {
    const car = await newCar(s), cus = await newCustomer(s);
    const dep = pay('deposit_in', 3000), out = pay('deposit_out', 1000), r = pay('rent', 500);
    let b = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: { ...rent(car, cus, 24, 48), pay: [dep, out, r] } });
    money(b.held, 2000);
    await expectErr(() => s.staff.rpc('car_void_payment', { p_pay: r.id, p_reason: ' ' }), 'ใส่เหตุผล');
    await expectErr(() => s.staff.rpc('car_void_payment', { p_pay: dep.id, p_reason: 'ผิด' }), 'ถูกคืนหรือหักไปแล้ว');
    b = await s.staff.rpc('car_void_payment', { p_pay: r.id, p_reason: 'พิมพ์ผิด' }); money(b.paid, 0);
    b = await s.staff.rpc('car_void_payment', { p_pay: r.id, p_reason: 'กดซ้ำ' }); eq(b.payments.find((x) => x.id === r.id).void_reason, 'พิมพ์ผิด');
    const byBoss = pay('rent', 700);
    await s.boss.rpc('car_pay', { p_id: b.id, p: byBoss });
    await expectErr(() => s.staff.rpc('car_void_payment', { p_pay: byBoss.id, p_reason: 'x' }), 'เฉพาะผู้จัดการ');
    await s.boss.rpc('car_void_payment', { p_pay: byBoss.id, p_reason: 'x' });
    await ctx.pg.query(`update public.car_payments set created_at = now() - interval '2 days' where id = $1`, [out.id]);
    await expectErr(() => s.staff.rpc('car_void_payment', { p_pay: out.id, p_reason: 'x' }), 'เฉพาะผู้จัดการ');
    money((await s.boss.rpc('car_void_payment', { p_pay: out.id, p_reason: 'x' })).held, 3000);
    await expectErr(() => s.staff.rpc('car_pay', { p_id: b.id, p: pay('rent', 1, { paid_on: '2020-01-01' }) }), 'เฉพาะผู้จัดการ');
    await expectErr(() => s.staff.rpc('car_pay', { p_id: b.id, p: pay('rent', 1, { paid_on: '2099-01-01' }) }), 'ล่วงหน้าไม่ได้');
    for (const bad of [{ amount: 0 }, { amount: -5 }, { amount: null }, { amount: 'NaN' }, { kind: 'x', amount: 5 }, { kind: null, amount: 5 }, { method: 'x', amount: 5 }]) {
      await expectErr(() => s.staff.rpc('car_pay', { p_id: b.id, p: { ...pay('rent', 5), ...bad } }), /ใส่จำนวนเงิน|ข้อมูลการเงินไม่ถูกต้อง|รับเกิน/);
    }
  });

  test('รายงาน/การเงิน/หน้าแรก: เงินประกันที่ถือไว้ไม่นับเป็นรายได้ ; พนักงานเห็นเฉพาะรายวัน', async (ctx, s) => {
    const t = await today(ctx);
    const base = await s.boss.rpc('car_home');
    const car = await newCar(s), cus = await newCustomer(s, { name: 'คนทำรายงาน' });
    let b = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: { ...rent(car, cus, -30, 18), pay: [pay('rent', 5000), pay('deposit_in', 5000)] } });
    await s.boss.rpc('car_move', { p_id: b.id, p_to: 'out', p: { at: at(-30), ...skip } });
    b = await s.staff.rpc('car_move', { p_id: b.id, p_to: 'done', p: { info: full(), charges: [{ name: 'แบตไม่ถึง', amount: 400 }], pay: [pay('deposit_use', 400), pay('deposit_out', 4600)] } });
    const h = await s.boss.rpc('car_home');
    money(h.income_today - base.income_today, 5400); eq(h.days.length, 30); money(h.days[29].amount, h.income_today);
    const hs = await s.staff.rpc('car_home');
    ok(!('income_month' in hs) && !('days' in hs), 'พนักงานไม่เห็นยอดเดือน');
    ok(hs.rows.some((x) => x.id === b.id), 'คืนวันนี้ต้องอยู่ในหน้าแรก');
    const ex = uuid();
    await s.staff.rpc('car_save_expense', { p_id: ex, p: { car_id: car, day: t, cat: 'wash', amount: 250, note: 'ล้างรถ' } });
    await expectErr(() => s.staff2.rpc('car_save_expense', { p_id: ex, p: { amount: 1, day: t } }), 'เฉพาะผู้จัดการ');
    await expectErr(() => s.staff.rpc('car_save_expense', { p_id: uuid(), p: { day: t, amount: 0 } }), 'ใส่วันที่และจำนวนเงิน');
    eq((await s.staff2.rpc('car_money', { p_from: t, p_to: t })).expenses.length, 0);
    await expectErr(() => s.staff.rpc('car_money', { p_from: '2026-12-01', p_to: '2026-12-02' }), 'เฉพาะผู้จัดการ');
    const m = await s.boss.rpc('car_money', { p_from: t, p_to: t });
    ok(m.expenses.some((x) => x.id === ex)); ok(m.payments.some((x) => x.code === b.code && x.name === 'คนทำรายงาน'));
    const r = await s.boss.rpc('car_report', { p_from: t, p_to: t });
    const inc = r.income.filter((x) => x.car_id === car);
    money(inc.filter((x) => x.kind !== 'deposit_in' && x.kind !== 'deposit_out').reduce((n, x) => n + (x.kind === 'refund' ? -1 : 1) * x.amount, 0), 5400);
    money(r.expense.find((x) => x.car_id === car).amount, 250); eq(r.usage.find((x) => x.car_id === car).trips, 1);
    money(r.customers.find((x) => x.name === 'คนทำรายงาน').amount, 5400);
    await s.boss.rpc('car_void_expense', { p_id: ex, p_reason: 'ซ้ำ' });
    ok(!(await s.boss.rpc('car_report', { p_from: t, p_to: t })).expense.some((x) => x.car_id === car));
  });

  test('พนักงานส่ง-รับรถ: ต้องทำครบทุกขั้นถึงปิดงานได้ ข้ามได้เฉพาะผู้จัดการพร้อมเหตุผล ; เห็นเฉพาะงานส่ง-รับรถ', async (ctx, s) => {
    const car = await newCar(s), cus = await newCustomer(s), d = s.drive;
    let b = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, -1, 30, { send_by: 'คนส่งรถ' }) });
    eq(b.send_by, 'คนส่งรถ');
    const out = (info, over) => d.rpc('car_move', { p_id: b.id, p_to: 'out', p: { info, ...over } });
    const doc = await d.rpc('car_customer_docs', { p_id: b.id, p: { license_photo: 'cust/x/b.jpg', license_exp: '2030-01-01', name: 'แก้ชื่อไม่ได้', black: true } });
    eq([doc.customer.license_photo, doc.customer.license_exp, doc.customer.black], ['cust/x/b.jpg', '2030-01-01', false]); ok(doc.customer.name !== 'แก้ชื่อไม่ได้');
    await expectErr(() => out({}), 'ยังทำไม่ครบ: ตรวจบัตรตัวจริง, เซ็นสัญญา, เลขไมล์และแบต/น้ำมัน, รูปรถ, รายการตรวจรถ, ลายเซ็นลูกค้า');
    await expectErr(() => out(full()), 'ยังทำไม่ครบ: เซ็นสัญญา');
    b = await d.rpc('car_sign', { p_id: b.id, p_contract: uuid(), p_snap: { title: 'x' }, p_signs: { customer: 'M0 0L10 10L20 20L30 30' }, p_seen: b.updated_at });
    await expectErr(() => out(full({ photos: full().photos.slice(1) })), 'ยังทำไม่ครบ: รูปรถ');
    for (const [k, v, m] of [['id_ok', 'ใช่', 'ตรวจบัตรตัวจริง'], ['energy', null, 'เลขไมล์'], ['checks', [], 'รายการตรวจรถ'], ['sign', '', 'ลายเซ็นลูกค้า'], ['photos', 'x', /รูปรถ|cannot get array length/]]) await expectErr(() => out(full({ [k]: v })), m);
    await expectErr(() => out({}, skip), 'ยังทำไม่ครบ');
    eq((await d.rpc('car_booking', { p_id: b.id })).status, 'booked', 'ไม่ครบต้องไม่เปลี่ยนสถานะ');
    b = await out(full(), { pay: [pay('rent', 5000), pay('deposit_in', 5000)] });
    eq(b.status, 'out'); eq(b.out_info.photos.length, 8); eq(b.out_info.by, 'คนส่งรถ');
    await expectErr(() => d.rpc('car_move', { p_id: b.id, p_to: 'done', p: { info: { odo: 5100 } } }), 'ยังทำไม่ครบ: เลขไมล์และแบต/น้ำมัน, รูปรถ, รายการตรวจรถ, ลายเซ็นลูกค้า');
    b = await d.rpc('car_move', { p_id: b.id, p_to: 'done', p: { info: full({ odo: 5100 }), pay: [pay('deposit_out', 5000)] } });
    eq(b.status, 'done'); money(b.held, 0);
    await expectErr(() => d.rpc('car_customer_docs', { p_id: b.id, p: {} }), 'ใบเช่านี้จบแล้ว');
    const day = new Date().toISOString().slice(0, 10);
    ok((await d.rpc('car_calendar', { p_from: day, p_to: day })).rows.length > 0); ok((await d.rpc('car_badges')).jobs >= 0);
    for (const [fn, a] of [['car_home', {}], ['car_rentals', {}], ['car_customers', {}], ['car_history', { p_car: car }], ['car_who', { p_car: car, p_at: at(0) }], ['car_money', { p_from: day, p_to: day }], ['car_save_booking', { p_id: b.id, p: {} }],
      ['car_move', { p_id: b.id, p_to: 'cancelled', p: { reason: 'x' } }], ['car_save_customer', { p_id: cus, p: {} }], ['car_set_charges', { p_id: b.id, p_charges: [], p_seen: at(0) }], ['car_void_payment', { p_pay: uuid(), p_reason: 'x' }], ['car_save_expense', { p_id: uuid(), p: {} }]]) {
      await expectErr(() => d.rpc(fn, a), 'ไม่มีสิทธิ์ใช้ร้านเช่ารถ', { code: '42501' });
    }
    const m = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(await newCar(s), cus, 48, 60) });
    await ctx.pg.query(`update public.car_bookings set start_at = now() - interval '1 minute' where id = $1`, [m.id]);
    await expectErr(() => s.boss.rpc('car_move', { p_id: m.id, p_to: 'out', p: { info: {} } }), 'ยังทำไม่ครบ');
    const k = await s.boss.rpc('car_move', { p_id: m.id, p_to: 'out', p: { info: {}, skip: 'ลูกค้าเก่า' } });
    ok(k.logs[0].data.skip.endsWith('- ลูกค้าเก่า') && k.logs[0].data.skip.includes('เซ็นสัญญา'), 'ต้องบันทึกว่าข้ามอะไร เพราะอะไร');
  });

  test('คืนก่อนกำหนด: ลดวันเช่าแล้วคืนเงินส่วนที่เหลือ ; ลูกค้าบริษัทหัก ณ ที่จ่ายนับเป็นรับครบ', async (ctx, s) => {
    const car = await newCar(s), cus = await newCustomer(s, { kind: 'company', license_kind: 'ส่วนบุคคล', license_day: '2024-01-01' });
    let b = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: { ...rent(car, cus, -24, 96, { days: 5, day_price: 2000 }), pay: [pay('rent', 9500), pay('rent', 500, { method: 'wht' })] } });
    money(b.due, 0);
    b = await s.boss.rpc('car_move', { p_id: b.id, p_to: 'out', p: { at: at(-24), ...skip } });
    await expectErr(() => s.staff.rpc('car_move', { p_id: b.id, p_to: 'done', p: { days: 6 } }), 'จำนวนวันเกินที่ตกลงไว้');
    b = await s.staff.rpc('car_move', { p_id: b.id, p_to: 'done', p: { info: full(), days: 2, charges: [], pay: [pay('refund', 6000)] } });
    eq(b.days, 2); money(b.total, 4000); money(b.paid, 4000); money(b.due, 0);
  });

  test('ค้นหา ประวัติ ลบ และลบรูปบัตร', async (ctx, s) => {
    const car = await newCar(s, { plate: '7ขข 7777' }), cus = await newCustomer(s, { name: 'สมชาย ค้นเจอ', phone: '089-765-4321', id_photo: 'cust/x/a.jpg' });
    for (const f of ['a', 'b']) await s.staff.query(`insert into storage.objects (bucket_id, name) values ('car-files', $1)`, [`cust/${cus}/${f}.jpg`]);
    const b = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 300, 320) });
    for (const q of [b.code, 'สมชาย', '0897654', '7ขข']) eq((await s.staff.rpc('car_rentals', { p_q: q })).rows.map((x) => x.code), [b.code], q);
    eq((await s.staff.rpc('car_customers', { p_q: '7654321' })).rows[0].trips, 1);
    eq((await s.staff.rpc('car_history', { p_customer: cus })).rows.length, 1);
    eq((await s.staff.rpc('car_history', { p_car: car })).expenses, []);
    await expectErr(() => s.boss.rpc('car_delete', { p_what: 'car', p_id: car }), 'มีประวัติการเช่า');
    await expectErr(() => s.boss.rpc('car_wipe_customer', { p_id: cus }), 'ยังมีใบเช่าที่ไม่จบ');
    const old = async () => (await s.staff.rpc('car_customers', { p_old: true })).rows.some((x) => x.id === cus);
    await ctx.pg.query(`update public.car_customers set created_at = now() - interval '2 years' where id = $1`, [cus]);
    eq(await old(), false, 'ยังมีใบเช่าอยู่');
    await ctx.pg.query(`update public.car_bookings set status = 'cancelled', start_at = now() - interval '402 days', end_at = now() - interval '400 days' where id = $1`, [b.id]);
    eq(await old(), true, 'เกิน 1 ปีหลังเช่าครั้งสุดท้าย');
    eq((await s.boss.rpc('car_wipe_customer', { p_id: cus })).length, 2, 'รวมรูปเก่าที่ถูกเปลี่ยนไปแล้ว');
    eq(await old(), false);
    eq((await s.staff.rpc('car_history', { p_customer: cus })).customer.id_no, '');
    const spare = await newCar(s, { plate: '' });
    await s.boss.rpc('car_delete', { p_what: 'car', p_id: spare });
    ok(!(await s.boss.rpc('car_boot')).cars.some((c) => c.id === spare));
    await expectErr(() => s.boss.rpc('car_save_car', { p_id: spare, p: { color: 'x' } }), 'ถูกลบไปแล้ว');
  });

  test('ตัวเลขบนเมนู: เลยกำหนดคืน / ล็อกคิวใกล้หมด / ยังไม่คืนประกัน / เอกสารรถใกล้หมดอายุ', async (ctx, s) => {
    const base = await s.staff.rpc('car_badges');
    const d = (n) => new Date(Date.now() + n * 24 * H).toISOString().slice(0, 10);
    const car = await newCar(s, { tax_due: d(10) }), cus = await newCustomer(s);
    await newCar(s, { plate: '', ins_due: d(90), service_odo: 1300 });
    await newCar(s, { plate: '', prb_due: d(-3), status: 'off' });
    await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 50, 60, { status: 'hold', hold_until: at(3) }) });
    const b = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: { ...rent(car, cus, -40, -1), pay: [pay('deposit_in', 100)] } });
    await s.boss.rpc('car_move', { p_id: b.id, p_to: 'out', p: { at: at(-40), ...skip } });
    eq(await s.staff.rpc('car_badges'), { jobs: base.jobs + 1, rentals: base.rentals + 2, docs: base.docs + 2 });
    await s.staff.rpc('car_move', { p_id: b.id, p_to: 'done', p: { info: full() } });
    eq((await s.staff.rpc('car_badges')).rentals, base.rentals + 2, 'คืนรถแล้วแต่ยังถือประกัน');
  });

  test('ปฏิทิน: เห็นเฉพาะที่คาบเกี่ยวช่วง ไม่รวมใบยกเลิก', async (ctx, s) => {
    const car = await newCar(s), cus = await newCustomer(s);
    const b = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: rent(car, cus, 24 * 40, 24 * 42) });
    const day = (n) => new Date(Date.now() + 7 * H + n * 24 * H).toISOString().slice(0, 10);
    const has = async (a, z) => (await s.staff.rpc('car_calendar', { p_from: day(a), p_to: day(z) })).rows.some((x) => x.id === b.id);
    eq([await has(30, 39), await has(41, 41), await has(42, 50), await has(43, 50)], [false, true, true, false]);
    await s.staff.rpc('car_move', { p_id: b.id, p_to: 'cancelled', p: { reason: 'x' } });
    eq(await has(41, 41), false);
    await expectErr(() => s.staff.rpc('car_calendar', { p_from: day(0), p_to: day(200) }), 'ช่วงวันที่ไม่ถูกต้อง');
  });

  test('ที่เก็บรูป: พนักงานอัปโหลดรูปบัตร/สลิปได้ รูปรถเฉพาะผู้จัดการ คนนอกไม่เห็น', async (ctx, s) => {
    const put = (u, bucket, name) => u.query('insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, name]);
    const f = `cust/${uuid()}/a.jpg`;
    await put(s.staff, 'car-files', f);
    await put(s.boss, 'car-public', `cars/${uuid()}/a.jpg`);
    await expectErr(() => put(s.staff, 'car-public', `cars/${uuid()}/b.jpg`), /row-level security/);
    await expectErr(() => put(s.other, 'car-files', `cust/${uuid()}/b.jpg`), /row-level security/);
    await expectErr(() => put(s.staff, 'car-files', '../x.jpg'), /row-level security/);
    const n = async (u) => (await u.all(`select 1 from storage.objects where bucket_id = 'car-files'`)).length;
    ok((await n(s.staff)) >= 1); eq([await n(s.other), await n(ctx.anon)], [0, 0]);
  });

  test('รันไฟล์ซ้ำได้ ข้อมูลเดิมอยู่ครบ', async (ctx, s) => {
    const before = await ctx.pg.one('select (select count(*) from public.car_bookings) b, (select count(*) from public.car_payments) p, (select data::text from public.car_settings) d');
    for (const f of FILES) {
      const res = await loadSqlFile(ctx, f);
      for (const r of res[res.length - 1].rows) eq(r['ผล'], 'ถูกต้อง', f);
    }
    eq(await ctx.pg.one('select (select count(*) from public.car_bookings) b, (select count(*) from public.car_payments) p, (select data::text from public.car_settings) d'), before);
  });
}
