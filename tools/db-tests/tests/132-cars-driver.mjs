// supabase-fix-43 — ร้านเช่ารถ: คนส่งรถ (car_drive) เห็นและทำได้เฉพาะงานช่วงนี้ ตรงกับคำอธิบายสิทธิ์ใน types/index.ts
import { eq, ok, expectErr, uuid } from '../run.mjs';

const H = 3600e3, DAY = 24;
const at = (h) => new Date(Date.now() + h * H).toISOString();
const day = (n) => new Date(Date.now() + 7 * H + n * 24 * H).toISOString().slice(0, 10);
const full = (over = {}) => ({ id_ok: true, odo: 5000, energy: 80, checks: [{ name: 'กุญแจ', ok: true }], photos: Array.from({ length: 8 }, (_, i) => ({ spot: `มุม ${i}`, path: 'x' })), sign: 'M0 0L10 10L20 20L30 30', ...over });
const pay = (kind, amount, over = {}) => ({ id: uuid(), kind, amount, method: 'transfer', ...over });
const skip = { skip: 'ทดสอบ' };
const GONE = { code: 'P0002' };

let n = 0;
/** ใบเช่า 1 ใบ รถและลูกค้าใหม่ทุกครั้ง : a,z = ชั่วโมงนับจากตอนนี้ */
async function book(s, a, z, over = {}, pays = []) {
  const car = uuid(), cus = uuid();
  await s.boss.rpc('car_save_car', { p_id: car, p: { brand: 'BYD', model: 'SEALION 7', plate: `${++n}ขค ${1000 + n}`, province: 'กรุงเทพมหานคร', fuel: 'ev', rates: [{ min: 1, price: 1000 }], buy_price: 1234567 } });
  await s.staff.rpc('car_save_customer', { p_id: cus, p: { name: `ลูกค้า ${n}`, phone: '081-234-5678', id_no: '1100000000001' } });
  const r = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: { car_id: car, customer_id: cus, start_at: at(a), end_at: at(z), days: Math.max(1, Math.round((z - a) / 24)), day_price: 1000, deposit: 3000, ...over, ...(pays.length ? { pay: pays } : {}) } });
  return { ...r, cus, car };
}
const out = (s, r, h) => s.boss.rpc('car_move', { p_id: r.id, p_to: 'out', p: { at: at(h), info: full({ rule: { grace_hours: 1, late_day_after: 5 } }), ...skip } });
const age = (ctx, id) => ctx.pg.query(`update public.car_bookings set updated_at = now() - interval '40 days' where id = $1`, [id]);

export async function setup(ctx, s) {
  s.boss = await ctx.makeUser({ name: 'ผู้จัดการรถ', perms: { car: true, car_manage: true } });
  s.staff = await ctx.makeUser({ name: 'พนักงานรถ', perms: { car: true } });
  s.staff2 = await ctx.makeUser({ name: 'พนักงานรถ 2', perms: { car: true } });
  s.drive = await ctx.makeUser({ name: 'คนส่งรถ', perms: { car_drive: true } });
  s.other = await ctx.makeUser({ name: 'ร้านเช่าชุด', perms: { rental: true, rental_manage: true } });
  s.today = await book(s, 2, 2 + 3 * DAY, {}, [pay('rent', 1000)]);
  s.week = await book(s, 6 * DAY, 8 * DAY);
  s.far = await book(s, 60 * DAY, 62 * DAY, {}, [pay('rent', 2000), pay('deposit_in', 3000)]);
  s.late = await book(s, -5 * DAY, -1 * DAY, {}, [pay('rent', 4000), pay('deposit_in', 3000)]);
  await out(s, s.late, -5 * DAY);
  s.old = await book(s, -45 * DAY, -43 * DAY, {}, [pay('rent', 2000)]);
  await out(s, s.old, -45 * DAY);
  s.old = await s.boss.rpc('car_sign', { p_id: s.old.id, p_contract: uuid(), p_snap: { t: 'x' }, p_signs: { customer: 'M0 0L10 10L20 20L30 30' }, p_seen: (await s.boss.rpc('car_booking', { p_id: s.old.id })).updated_at });
  await s.boss.rpc('car_move', { p_id: s.old.id, p_to: 'done', p: { at: at(-43 * DAY), info: full(), ...skip } });
  await age(ctx, s.old.id);
}

export function register(test) {
  test('รายการงาน: คนส่งรถได้เฉพาะงานช่วงนี้ พนักงานร้านได้ครบเหมือนเดิม', async (ctx, s) => {
    const ids = async (u, a, z) => (await u.rpc('car_calendar', { p_from: day(a), p_to: day(z) })).rows.map((r) => r.id);
    const mine = [...await ids(s.drive, -60, 7), ...await ids(s.drive, 8, 100)];
    eq([s.today, s.week, s.late].map((r) => mine.includes(r.id)), [true, true, true]);
    eq([s.far, s.old].map((r) => mine.includes(r.id)), [false, false]);
    const all = [...await ids(s.staff, -60, 7), ...await ids(s.staff, 8, 100)];
    eq([s.today, s.week, s.late, s.far, s.old].every((r) => all.includes(r.id)), true);
  });

  test('เปิดและแก้ใบที่ไม่ใช่งานช่วงนี้ไม่ได้ทุกทาง และไม่มีอะไรถูกบันทึก', async (ctx, s) => {
    const k = (await s.boss.rpc('car_booking', { p_id: s.old.id })).contracts[0].id;
    eq(await s.drive.rpc('car_contract', { p_contract: k }), null, 'สัญญาเก่า');
    ok(await s.staff.rpc('car_contract', { p_contract: k }), 'พนักงานร้านเปิดสัญญาเก่าได้');
    for (const r of [s.far, s.old]) {
      const before = await s.boss.rpc('car_booking', { p_id: r.id });
      await expectErr(() => s.drive.rpc('car_booking', { p_id: r.id }), 'ไม่ใช่งานส่ง-รับรถช่วงนี้', GONE);
      await expectErr(() => s.drive.rpc('car_sign', { p_id: r.id, p_contract: uuid(), p_snap: { a: 1 }, p_signs: { customer: 'M0 0L10 10L20 20L30 30' }, p_seen: before.updated_at }), /ช่วงนี้/, GONE);
      await expectErr(() => s.drive.rpc('car_move', { p_id: r.id, p_to: 'out', p: { info: full() } }), /ช่วงนี้/, GONE);
      await expectErr(() => s.drive.rpc('car_pay', { p_id: r.id, p: pay('deposit_in', 10) }), /ช่วงนี้/, GONE);
      await expectErr(() => s.drive.rpc('car_customer_docs', { p_id: r.id, p: { id_no: '9', id_photo: null } }), /ช่วงนี้|จบแล้ว/);
      eq(await s.boss.rpc('car_booking', { p_id: r.id }), before, 'ใบเช่าต้องไม่เปลี่ยน');
    }
  });

  test('งานของวันนี้: ข้อมูลที่ต้องใช้ครบ แต่ไม่มีประวัติแก้ไข และไม่เห็นเบอร์/ยอดของคิวถัดไป', async (ctx, s) => {
    const next = uuid();
    await s.staff.rpc('car_save_booking', { p_id: next, p: { car_id: s.today.car, customer_id: s.week.cus, start_at: at(5 * DAY), end_at: at(6 * DAY), days: 1, day_price: 1000, deposit: 3000 } });
    const a = await s.drive.rpc('car_booking', { p_id: s.today.id }), b = await s.staff.rpc('car_booking', { p_id: s.today.id });
    eq([a.customer.id_no, a.customer.phone, a.payments.length, a.due], ['1100000000001', '081-234-5678', 1, 2000]);
    eq([a.logs.length, a.next.id, a.next.name, a.next.phone, a.next.total], [0, next, b.next.name, '', 0]);
    ok(b.logs.length > 0 && b.next.phone && b.next.total === 1000, 'พนักงานร้านเห็นเหมือนเดิม');
    eq(Object.keys(a.next).sort(), Object.keys(b.next).sort());
    ok(!JSON.stringify([a, await s.drive.rpc('car_boot')]).includes('1234567'), 'ไม่มีราคาซื้อรถ');
  });

  test('เงินออก: ประกันคืนได้หลังรับรถคืน ค่าเช่าคืนได้เท่าที่ลูกค้าจ่ายเกิน ; รับเงินได้ปกติ', async (ctx, s) => {
    const r = await book(s, 3, 3 + 2 * DAY, {}, [pay('rent', 1500), pay('deposit_in', 3000)]);
    await expectErr(() => s.drive.rpc('car_pay', { p_id: r.id, p: pay('deposit_out', 3000) }), 'หลังรับรถคืนแล้ว');
    await expectErr(() => s.drive.rpc('car_pay', { p_id: r.id, p: pay('deposit_use', 500) }), 'หลังรับรถคืนแล้ว');
    await expectErr(() => s.drive.rpc('car_pay', { p_id: r.id, p: pay('refund', 1) }), 'ไม่เกินส่วนที่ลูกค้าจ่ายเกิน');
    eq((await s.drive.rpc('car_pay', { p_id: r.id, p: pay('rent', 500) })).due, 0);
    await s.staff.rpc('car_save_booking', { p_id: r.id, p: { discount: 300 }, p_seen: (await s.staff.rpc('car_booking', { p_id: r.id })).updated_at });
    await expectErr(() => s.drive.rpc('car_pay', { p_id: r.id, p: pay('refund', 301) }), '300');
    eq((await s.drive.rpc('car_pay', { p_id: r.id, p: pay('refund', 300) })).due, 0, 'คืนส่วนที่จ่ายเกินได้');
    eq((await s.staff.rpc('car_pay', { p_id: r.id, p: pay('refund', 100) })).due, 100, 'พนักงานร้านคืนได้เหมือนเดิม');
    await s.staff.rpc('car_move', { p_id: r.id, p_to: 'cancelled', p: { reason: 'ลูกค้ายกเลิก' } });
    await expectErr(() => s.drive.rpc('car_pay', { p_id: r.id, p: pay('refund', 100) }), 'ไม่เกินส่วนที่ลูกค้าจ่ายเกิน (0 บาท)');
  });

  test('รับรถคืน: ลดวัน/ลบค่าใช้จ่ายที่ร้านใส่/ย้อนเวลา เกินจริงไม่ได้ ; คืนตรงเวลาทำได้ครบในคำสั่งเดียว', async (ctx, s) => {
    const r = await s.staff.rpc('car_set_charges', { p_id: s.late.id, p_charges: [{ name: ' ใบสั่งจราจร ', amount: 500 }], p_seen: (await s.staff.rpc('car_booking', { p_id: s.late.id })).updated_at });
    eq([r.total, r.due, r.held], [4500, 500, 3000]);
    const done = (p) => s.drive.rpc('car_move', { p_id: r.id, p_to: 'done', p: { info: full({ odo: 5200 }), ...p } });
    const fine = { name: 'ใบสั่งจราจร', amount: 500 };
    await expectErr(() => done({ days: 1, charges: [fine], pay: [pay('refund', 2500)] }), 'ลดวันเช่าได้ไม่เกิน');
    await expectErr(() => done({ days: 3, charges: [fine] }), 'ลดวันเช่าได้ไม่เกิน');
    await expectErr(() => done({ charges: [] }), 'ค่าใช้จ่ายที่ร้านใส่ไว้ (ใบสั่งจราจร)');
    await expectErr(() => done({ charges: [{ ...fine, amount: 499 }] }), 'ลดหรือลบได้เฉพาะพนักงานร้าน');
    await expectErr(() => done({ at: at(-30), days: 3, charges: [fine] }), 'ย้อนหลังเกิน 24 ชั่วโมง');
    eq((await s.boss.rpc('car_booking', { p_id: r.id })).status, 'out', 'ยังไม่มีอะไรถูกบันทึก');
    const z = await done({ charges: [{ name: 'คืนรถช้า 1 วัน', amount: 1000 }, fine], pay: [pay('deposit_use', 1500), pay('deposit_out', 1500)] });
    eq([z.status, z.total, z.due, z.held], ['done', 5500, 0, 0]);
    const log = (await s.boss.rpc('car_booking', { p_id: r.id })).logs.filter((l) => l.what === 'charges');
    eq(log.length, 2, 'ประวัติ: ร้านใส่ 1 ครั้ง ตอนรับคืน 1 ครั้ง'); eq(log[0].data.charges[1].length, 2);
    ok((await s.drive.rpc('car_calendar', { p_from: day(-60), p_to: day(7) })).rows.some((x) => x.id === r.id), 'เพิ่งรับคืน ยังเปิดดูเอกสารได้');
  });

  test('คืนก่อนกำหนดจริง: ลดวันและคืนเงินได้ตามจริง ; คืนเมื่อคืนแล้วเพิ่งบันทึกก็ได้', async (ctx, s) => {
    const r = await book(s, -2 * DAY + 2, 3 * DAY + 2, {}, [pay('rent', 5000), pay('deposit_in', 3000)]);
    await out(s, r, -2 * DAY + 2);
    const args = (days, back) => ({ p_id: r.id, p_to: 'done', p: { at: at(-3), info: full({ odo: 5100 }), charges: [], days, pay: [pay('deposit_out', 3000), pay('refund', back)] } });
    await expectErr(() => s.drive.rpc('car_move', args(1, 4000)), 'ลดวันเช่าได้ไม่เกิน');
    await expectErr(() => s.drive.rpc('car_move', args(2, 3500)), /ไม่เกินส่วนที่ลูกค้าจ่ายเกิน \(3000/);
    const z = await s.drive.rpc('car_move', args(2, 3000));
    eq([z.status, z.days, z.total, z.due, z.held], ['done', 2, 2000, 0, 0]);
    // ผู้จัดการย้อนแล้วรับใหม่: รายการที่ระบบคิดเองเปลี่ยนได้
    const b = await book(s, -3 * DAY, -20, {}, [pay('rent', 2000)]);
    await out(s, b, -3 * DAY);
    await s.drive.rpc('car_move', { p_id: b.id, p_to: 'done', p: { info: full(), charges: [{ name: 'คืนรถช้า 20 ชม.', amount: 1000 }] } });
    await s.boss.rpc('car_move', { p_id: b.id, p_to: 'out', p: { reason: 'ใส่เวลาผิด' } });
    eq((await s.drive.rpc('car_move', { p_id: b.id, p_to: 'done', p: { at: at(-19), info: full(), charges: [] } })).total, 2000);
  });

  test('เช่าหลายวัน ใบเช่าไม่ถูกแก้มานาน: คนส่งรถยังเซ็น ส่ง รับเงิน และรับคืนได้จนจบ', async (ctx, s) => {
    const r = await book(s, -4 * DAY, 1, {}, [pay('rent', 3000)]);
    const load = () => s.drive.rpc('car_booking', { p_id: r.id });
    await age(ctx, r.id);
    await s.drive.rpc('car_customer_docs', { p_id: r.id, p: { id_no: '1100000000002', id_photo: null } });
    await age(ctx, r.id);
    await s.drive.rpc('car_sign', { p_id: r.id, p_contract: uuid(), p_snap: { t: 'x' }, p_signs: { customer: 'M0 0L10 10L20 20L30 30' }, p_seen: (await load()).updated_at });
    await age(ctx, r.id);
    await s.drive.rpc('car_move', { p_id: r.id, p_to: 'out', p: { at: at(-4 * DAY), info: full(), pay: [pay('rent', 1000), pay('deposit_in', 3000)] } });
    await age(ctx, r.id);
    const z = await s.drive.rpc('car_move', { p_id: r.id, p_to: 'done', p: { info: full({ odo: 5300 }), pay: [pay('deposit_out', 3000)] } });
    eq([z.status, z.due, z.held], ['done', 0, 0]);
    await age(ctx, r.id);
    await expectErr(load, /ช่วงนี้/, GONE);
    await expectErr(() => s.drive.rpc('car_customer_docs', { p_id: r.id, p: { id_no: '9', id_photo: null } }), /ช่วงนี้|จบแล้ว/);
  });

  test('ที่เก็บรูป: คนส่งรถเห็นเฉพาะรูปของงานช่วงนี้ ; รูปบิลของคนอื่น เฉพาะผู้จัดการ', async (ctx, s) => {
    const put = (u, name) => u.query(`insert into storage.objects (bucket_id, name) values ('car-files', $1)`, [name]);
    const e1 = uuid(), e2 = uuid(), f = (dir, id) => `${dir}/${id}/a.jpg`;
    for (const x of [f('cust', s.today.cus), f('pay', s.today.id), f('rent', s.week.id), f('cust', s.far.cus), f('pay', s.far.id), f('cust', s.old.customer_id), f('rent', s.old.id), f('exp', e1)]) await put(s.boss, x);
    await put(s.staff, f('exp', e2));
    await put(s.drive, `rent/${s.today.id}/mine.jpg`);
    await s.boss.rpc('car_save_expense', { p_id: e1, p: { day: day(0), cat: 'installment', amount: 1, slip: f('exp', e1) } });
    await s.staff.rpc('car_save_expense', { p_id: e2, p: { day: day(0), cat: 'wash', amount: 1, slip: f('exp', e2) } });
    const see = async (u) => (await u.all(`select name from storage.objects where bucket_id = 'car-files'`)).map((r) => r.name);
    const d = await see(s.drive);
    eq(d.sort(), [f('cust', s.today.cus), f('pay', s.today.id), f('rent', s.week.id), `rent/${s.today.id}/mine.jpg`].sort());
    const st = await see(s.staff), st2 = await see(s.staff2), boss = await see(s.boss);
    eq([boss.length, st.length, st2.length], [10, 9, 8]);
    eq([st.includes(f('exp', e2)), st.includes(f('exp', e1)), st2.includes(f('exp', e2)), boss.includes(f('exp', e1))], [true, false, false, true]);
    eq([(await see(s.other)).length, (await see(ctx.anon)).length], [0, 0]);
    eq(await s.other.rpc('car_job_files'), [], 'คนร้านอื่นเรียกตรงก็ไม่ได้อะไร');
    eq((await s.drive.all(`select 1 from storage.objects where bucket_id = 'car-files' and name like 'exp/%'`)).length, 0);
  });
}
