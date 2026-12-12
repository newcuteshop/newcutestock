// supabase-fix-25 (11/12/2569): ร้านเช่าชุด เบอร์โทร/บัญชีดำ + หน้าจองออนไลน์ — บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
//   R1-C11 เบอร์ไทยแบบสากล (+66...) = เบอร์เดียวกัน: บันทึกเป็น 0... ; ตรวจบัญชีดำ (พนักงาน) เจอทั้งแบบ 0... และข้อมูลเก่า 66...
//   R1-C14 คำขอจองออนไลน์ด้วยเบอร์สำรอง/เบอร์ 66... ของลูกค้าบัญชีดำ → ติดธง blacklist_flag (ยังรับคำขอ)
//   R1-C13 สลิปปลอมยอดเล็ก (0.01 บาท) ไม่ทำให้พ้นโควตา "ถือชุดได้ไม่เกินครึ่งหนึ่ง" ; สลิปยอดครบมัดจำยังยกเว้นเหมือนเดิม
//   R1-C15 ร้านปฏิเสธสลิปหลังเลยเวลาถือ → การจองยังรอยืนยัน ต่อเวลาถือให้ ลูกค้าส่งสลิปใหม่ได้
//   R1-C16 rental_public_range_free: จำนวนชิ้นที่ว่างตลอดช่วง (ตรงกับที่ส่งคำขอได้จริง) ต่างจากปฏิทินรายวัน
//   + ตารางตรวจผลท้ายไฟล์ "ถูกต้อง" ทุกแถว · รันซ้ำได้ ข้อมูลไม่เปลี่ยน · ยังไม่รัน fix-05/06 = หยุดพร้อมข้อความไทย
//   + ฐานที่ยังไม่รัน fix-25 ต้องเห็นบัคจริง (ยืนยันว่าชุดทดสอบจับได้)
// ข้อมูลสมมติทั้งหมด (ชื่อลูกค้า/เบอร์/ชุด ไม่ใช่ของจริง)
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, money, expectErr, uuid, REPO } from '../run.mjs';
import { addDays, bkkToday } from './lib/wed.js';

const FIX25 = 'supabase-fix-25-rental-online.sql';
const BEFORE_FIX25 = 'supabase-fix-24-rental.sql';
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const selfCheckSql = async () => (await readFile(path.join(process.env.SQL_DIR ? path.resolve(process.env.SQL_DIR) : REPO, FIX25), 'utf8'))
  .replace(/\r\n/g, '\n').split('\ncommit;\n')[1];

async function makeUsers(ctx) {
  return {
    mgr: await ctx.makeUser({ name: 'ผู้จัดการเช่าทดสอบ', perms: { rental: true, rental_manage: true } }),
    staff: await ctx.makeUser({ name: 'พนักงานเช่าทดสอบ', perms: { rental: true } }),
  };
}

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

let seq = 0;
// ชุดทดสอบ (เปิดบนหน้าจองออนไลน์) — sizes = ['M', 'M', ...] หนึ่งตัวต่อหนึ่งชิ้น
async function makeItem(u, sizes, over = {}) {
  seq += 1;
  const code = `TB${seq}${uuid().slice(0, 4)}`.toUpperCase();
  return u.mgr.rpc('rental_save_item', {
    p_item: { client_id: uuid(), code, name: `ชุดทดสอบ ${code}`, base_price: 1000, base_days: 3, security_deposit: 0, ...over },
    p_units: sizes.map((size) => ({ size })),
  });
}

function onlinePayload(item, size, pickup, ret, phone, over = {}) {
  return {
    name: 'ลูกค้าออนไลน์ทดสอบ', phone, pickup_date: pickup, return_date: ret,
    lines: [{ item_id: item.id, size }], consent: true, accept_terms: true, website: '', ...over,
  };
}
const request = (ctx, payload, clientId = uuid()) =>
  ctx.service.rpc('rental_public_request', { p_client_id: clientId, p_payload: payload });
const bookingId = async (ctx, token) => (await ctx.pg.one(`select id from public.rental_bookings where public_token = $1`, [token])).id;
async function addSlip(ctx, token, amount) {
  const id = await bookingId(ctx, token);
  return ctx.service.rpc('rental_public_add_slip', {
    p_token: token, p_path: `${id}/slip-${uuid().slice(0, 8)}.jpg`, p_amount: amount, p_note: null,
  });
}
const logs = (ctx, id) => ctx.pg.all(`select action, detail from public.rental_logs where booking_id = $1 order by id`, [id]);

// ลูกค้าเก่าที่เก็บเบอร์แบบ 66... (ข้อมูลที่บันทึกก่อน fix-25) — ใส่ตรงด้วยเจ้าของฐานข้อมูล เพื่อจำลองข้อมูลเดิมในระบบ
async function legacyCustomer(ctx, { name, phone, phone2 = null, blacklisted = false, reason = null }) {
  return (await ctx.pg.one(`insert into public.rental_customers (name, phone, phone2, is_blacklisted, blacklist_reason, source)
                             values ($1, $2, $3, $4, $5, 'walkin') returning id`, [name, phone, phone2, blacklisted, reason])).id;
}

// สถานะตารางร้านเช่าทั้งหมด (ใช้เทียบก่อน-หลังรันไฟล์ซ้ำ)
async function rentalSnapshot(ctx) {
  const out = {};
  for (const t of ['rental_customers', 'rental_bookings', 'rental_booking_lines', 'rental_payments', 'rental_logs', 'rental_units', 'rental_items']) {
    out[t] = await ctx.pg.one(`select count(*)::int as n, coalesce(md5(string_agg(x::text, '|' order by x::text)), '') as h from public.${t} as x`);
  }
  return out;
}

export function register(test) {
  test('ตารางตรวจผลท้าย fix-25 ถูกต้องทุกแถว', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX25]);
    eq(rows.length, 5);
    for (const [ord, val] of rows) ok(String(val).startsWith('ถูกต้อง'), `แถว ${ord}: ${val}`);
  });

  test('รัน fix-25 ซ้ำ 2 รอบ: ข้อมูลร้านเช่าไม่เปลี่ยนสักแถว (รวมลูกค้าเก่าที่เก็บเบอร์ 66...) และตารางตรวจผลยังถูกต้อง', async (ctx, st) => {
    await legacyCustomer(ctx, { name: 'ลูกค้าเก่าเบอร์สากล', phone: '66899990001', phone2: '66899990002' });
    const item = await makeItem(st.u, ['M', 'M']);
    const r = await request(ctx, onlinePayload(item, 'M', addDays(st.today, 5), addDays(st.today, 6), '0899990003'));
    await addSlip(ctx, r.token, 500);
    const before = await rentalSnapshot(ctx);
    await loadSqlFile(ctx, FIX25);
    const again = await loadSqlFile(ctx, FIX25);
    eq(await rentalSnapshot(ctx), before, 'ข้อมูลหลังรันซ้ำ');
    for (const [ord, val] of checkRows(again)) ok(String(val).startsWith('ถูกต้อง'), `แถว ${ord}: ${val}`);
    // เบอร์เก่าไม่ถูกแปลง (ไฟล์นี้ไม่แก้ข้อมูลเดิม)
    eq((await ctx.pg.one(`select count(*)::int as n from public.rental_customers where phone = '66899990001'`)).n, 1);
  });

  test('ยังไม่ได้รัน fix-05 / fix-06 → fix-25 หยุดทันทีพร้อมข้อความไทย และไม่สร้างอะไรเลย', async () => {
    const a = await createDb({ upTo: 'supabase-fix-04-pos.sql' });
    try {
      await expectErr(() => loadSqlFile(a, FIX25), 'ต้องรัน supabase-fix-05-rental.sql ให้เสร็จก่อน');
      eq((await a.pg.one(`select to_regprocedure('public.rental_norm_phone(text)') is null as none`)).none, true);
    } finally {
      await a.db.close();
    }
    const b = await createDb({ upTo: 'supabase-fix-05-rental.sql' });
    try {
      await expectErr(() => loadSqlFile(b, FIX25), 'ต้องรัน supabase-fix-06-rental-online.sql ให้เสร็จก่อน');
      const r = await b.pg.one(`select to_regprocedure('public.rental_norm_phone(text)') is null as none,
                                       to_regprocedure('public.rental_public_range_free(uuid, date, date)') is null as nofn,
                                       pg_get_functiondef('public.rental_json_phone(jsonb, text)'::regprocedure) not like '%fix-25%' as old`);
      eq(r, { none: true, nofn: true, old: true });
    } finally {
      await b.db.close();
    }
  });

  // ---------------------------------------------------------------- R1-C11
  test('R1-C11 พนักงานบันทึกเบอร์ +66 → เก็บเป็น 0... ; เบอร์ต่างประเทศ/เบอร์ปกติคงเดิม', async (ctx, st) => {
    const c = await st.u.staff.rpc('rental_save_customer', {
      p_customer: { client_id: uuid(), name: 'ลูกค้าทดสอบสากล', phone: '+66 81 000 1111', phone2: '(+66) 2-123-4567' },
    });
    eq([c.phone, c.phone2], ['0810001111', '021234567']);
    const f = await st.u.staff.rpc('rental_save_customer', {
      p_customer: { client_id: uuid(), name: 'ลูกค้าต่างประเทศทดสอบ', phone: '+1 415 555 0100' },
    });
    eq(f.phone, '14155550100');
  });

  test('R1-C11 ลูกค้าบัญชีดำเก็บเบอร์ 66... (ข้อมูลเก่า) → จองเป็นลูกค้าใหม่ด้วย 081... ต้องยืนยันก่อน + บันทึกว่าตรงบัญชีดำ', async (ctx, st) => {
    const bad = await legacyCustomer(ctx, { name: 'ลูกค้าบัญชีดำทดสอบหนึ่ง', phone: '66810002222', blacklisted: true, reason: 'ค้างค่าเสียหาย' });
    const item = await makeItem(st.u, ['M']);
    const p = {
      customer: { name: 'ชื่อใหม่ทดสอบ', phone: '081-000-2222' },
      pickup_date: addDays(st.today, 3), return_date: addDays(st.today, 4), lines: [{ item_id: item.id }],
    };
    await expectErr(() => st.u.staff.rpc('rental_create_booking', { p_client_id: uuid(), p_payload: p }),
      'เบอร์โทรนี้เป็นของลูกค้า ลูกค้าบัญชีดำทดสอบหนึ่ง ที่อยู่ในบัญชีดำ (ค้างค่าเสียหาย)');
    const r = await st.u.staff.rpc('rental_create_booking', { p_client_id: uuid(), p_payload: { ...p, force: true } });
    const lg = (await logs(ctx, r.booking.id)).find((x) => x.action === 'blacklist_override');
    ok(lg, 'ต้องมีบันทึก blacklist_override');
    eq([lg.detail.phone_match, lg.detail.blacklisted_customer_id], [true, bad]);
  });

  test('R1-C11 กลับด้าน: บัญชีดำเบอร์ 0... → จองลูกค้าใหม่ด้วย +66 (เบอร์หลักหรือเบอร์สำรอง) ต้องยืนยันก่อน', async (ctx, st) => {
    await legacyCustomer(ctx, { name: 'ลูกค้าบัญชีดำทดสอบสอง', phone: '0822223333', blacklisted: true });
    const item = await makeItem(st.u, ['M']);
    const base = { pickup_date: addDays(st.today, 3), return_date: addDays(st.today, 4), lines: [{ item_id: item.id }] };
    await expectErr(() => st.u.staff.rpc('rental_create_booking', {
      p_client_id: uuid(), p_payload: { ...base, customer: { name: 'ชื่อใหม่ทดสอบ', phone: '+66 82 222 3333' } },
    }), 'ที่อยู่ในบัญชีดำ');
    // เบอร์สำรองของลูกค้าใหม่ตรงกับบัญชีดำ (แบบสากล) ก็ต้องยืนยัน
    await expectErr(() => st.u.staff.rpc('rental_create_booking', {
      p_client_id: uuid(), p_payload: { ...base, customer: { name: 'ชื่อใหม่ทดสอบ', phone: '0899998888', phone2: '66822223333' } },
    }), 'ที่อยู่ในบัญชีดำ');
    // เบอร์อื่นจองได้ตามปกติ
    const okr = await st.u.staff.rpc('rental_create_booking', {
      p_client_id: uuid(), p_payload: { ...base, customer: { name: 'ชื่อใหม่ทดสอบ', phone: '0899998887' } },
    });
    eq(okr.already_saved, false);
  });

  // ---------------------------------------------------------------- R1-C14
  test('R1-C14 คำขอออนไลน์ด้วยเบอร์สำรองของลูกค้าบัญชีดำ → ติดธง blacklist_flag (ยังรับคำขอ ไม่ผูกกับคนนั้น)', async (ctx, st) => {
    const bad = await legacyCustomer(ctx, { name: 'ลูกค้าบัญชีดำทดสอบสาม', phone: '0811111110', phone2: '0822222220', blacklisted: true, reason: 'ไม่คืนชุด' });
    const item = await makeItem(st.u, ['M', 'M']);
    const r = await request(ctx, onlinePayload(item, 'M', addDays(st.today, 5), addDays(st.today, 6), '082-222-2220'));
    const id = await bookingId(ctx, r.token);
    const cust = await ctx.pg.one(`select c.id, c.is_blacklisted from public.rental_bookings as b join public.rental_customers as c on c.id = b.customer_id where b.id = $1`, [id]);
    ok(cust.id !== bad, 'ไม่ผูกการจองกับลูกค้าบัญชีดำด้วยเบอร์สำรอง');
    eq(cust.is_blacklisted, false);
    const lg = await logs(ctx, id);
    const flag = lg.find((x) => x.action === 'blacklist_flag');
    ok(flag, 'ต้องมีธง blacklist_flag');
    eq([flag.detail.phone_match, flag.detail.blacklisted_customer_id, flag.detail.blacklisted_name, flag.detail.reason],
      [true, bad, 'ลูกค้าบัญชีดำทดสอบสาม', 'ไม่คืนชุด']);
    eq(lg.find((x) => x.action === 'online_request').detail.blacklist_phone_match, true);
  });

  test('R1-C14 คำขอออนไลน์ 08... ตรงกับลูกค้าบัญชีดำที่เก็บเบอร์ 66... → ผูกกับคนนั้น + ติดธง ; ส่งซ้ำด้วยรหัสเดิมได้คำขอเดิม', async (ctx, st) => {
    const bad = await legacyCustomer(ctx, { name: 'ลูกค้าบัญชีดำทดสอบสี่', phone: '66833333330', blacklisted: true });
    const item = await makeItem(st.u, ['M', 'M']);
    const cid = uuid();
    const payload = onlinePayload(item, 'M', addDays(st.today, 5), addDays(st.today, 6), '+66 83 333 3330');
    const r = await request(ctx, payload, cid);
    const id = await bookingId(ctx, r.token);
    eq((await ctx.pg.one(`select customer_id from public.rental_bookings where id = $1`, [id])).customer_id, bad);
    const lg = await logs(ctx, id);
    ok(lg.some((x) => x.action === 'blacklist_flag'), 'ต้องมีธง blacklist_flag');
    eq(lg.find((x) => x.action === 'online_request').detail.blacklisted, true);
    // ไม่สร้างลูกค้าซ้ำ
    eq((await ctx.pg.one(`select count(*)::int as n from public.rental_customers where phone in ('0833333330', '66833333330')`)).n, 1);
    // ส่งซ้ำ (เน็ตหลุด) ด้วยรหัสเดิม = คำขอเดิม ไม่ใช่ "คำขอนี้ถูกใช้ไปแล้ว"
    const again = await request(ctx, payload, cid);
    eq([again.already_saved, again.token], [true, r.token]);
  });

  // รีวิว: หน้าการจองอ่าน logs ใหม่ → เก่า แล้วหยุดที่ "เปลี่ยนลูกค้า" (ธงที่เก่ากว่าเป็นของลูกค้าคนเดิม)
  //   ยืนยันกับฐานข้อมูลจริงว่าลำดับ logs ใน rental_booking_json เป็นแบบนั้น (การแก้ไขเป็นการใช้งานปกติของพนักงาน ไม่ใช่การแก้ข้อมูลเดิม)
  test('รีวิว R1-C14 เปลี่ยนลูกค้าหลังติดธง: update(customer_changed) มาก่อนธงเดิม ; เปลี่ยนเป็นคนใหม่ที่เบอร์ตรงบัญชีดำ → ธงใหม่มาก่อน update', async (ctx, st) => {
    const bad = await legacyCustomer(ctx, { name: 'ลูกค้าบัญชีดำทดสอบเจ็ด', phone: '0811117770', phone2: '0822227770', blacklisted: true, reason: 'ไม่คืนชุด' });
    const item = await makeItem(st.u, ['M', 'M']);
    const pick = addDays(st.today, 5);
    const ret = addDays(st.today, 6);
    const r = await request(ctx, onlinePayload(item, 'M', pick, ret, '0822227770'));
    const id = await bookingId(ctx, r.token);
    const lines = [{ item_id: item.id, size: 'M' }];
    // พนักงานโทรถามแล้ว ผู้เช่าจริงคือลูกค้าอีกคน → เปลี่ยนลูกค้าของการจอง
    const real = await st.u.staff.rpc('rental_save_customer', {
      p_customer: { client_id: uuid(), name: 'ลูกค้าตัวจริงทดสอบ', phone: '0833337770' },
    });
    let b = await st.u.staff.rpc('rental_get_booking', { p_booking_id: id });
    eq(b.logs.findIndex((x) => x.action === 'blacklist_flag' && x.detail.phone_match === true) >= 0, true, 'มีธงตอนส่งคำขอ');
    b = await st.u.staff.rpc('rental_update_booking', {
      p_booking_id: id, p_updated_at: b.updated_at, p_payload: { customer_id: real.id, pickup_date: pick, return_date: ret, lines },
    });
    eq(b.customer.id, real.id);
    eq([b.logs[0].action, b.logs[0].detail.customer_changed], ['update', true], 'ประวัติล่าสุด = เปลี่ยนลูกค้า');
    ok(b.logs.findIndex((x) => x.action === 'blacklist_flag') > 0, 'ธงเดิมอยู่หลัง (เก่ากว่า) การเปลี่ยนลูกค้า');
    // เปลี่ยนอีกครั้งเป็นลูกค้าใหม่ที่เบอร์สำรอง (+66) ตรงเบอร์ของคนในบัญชีดำ → ต้องยืนยัน แล้วธงใหม่มาก่อน update ในคำสั่งเดียวกัน
    const next = { customer: { name: 'ลูกค้าใหม่ทดสอบเจ็ด', phone: '0844447770', phone2: '+66 81 111 7770' }, pickup_date: pick, return_date: ret, lines };
    await expectErr(() => st.u.staff.rpc('rental_update_booking', { p_booking_id: id, p_updated_at: b.updated_at, p_payload: next }),
      'ที่อยู่ในบัญชีดำ');
    b = await st.u.staff.rpc('rental_update_booking', {
      p_booking_id: id, p_updated_at: b.updated_at, p_payload: { ...next, force: true },
    });
    eq([b.logs[0].action, b.logs[0].detail.phone_match, b.logs[0].detail.blacklisted_customer_id], ['blacklist_override', true, bad]);
    eq([b.logs[1].action, b.logs[1].detail.customer_changed], ['update', true]);
    eq(b.logs[0].created_at, b.logs[1].created_at, 'คำสั่งเดียวกัน เวลาเท่ากัน — ต้องใช้ลำดับ ไม่ใช่เวลา');
  });

  test('R1-C14 ลูกค้าเดิม (ไม่ติดบัญชีดำ) เก็บเบอร์ 66... → คำขอออนไลน์ผูกกับประวัติเดิม และนับโควตา 3 คำขอต่อเบอร์รวมกัน', async (ctx, st) => {
    const old = await legacyCustomer(ctx, { name: 'ลูกค้าเดิมทดสอบ', phone: '66844444440' });
    const item = await makeItem(st.u, ['M', 'M', 'M', 'M', 'M', 'M', 'M', 'M']);
    for (let i = 0; i < 3; i += 1) {
      const r = await request(ctx, onlinePayload(item, 'M', addDays(st.today, 5 + i * 3), addDays(st.today, 6 + i * 3), '0844444440'));
      eq((await ctx.pg.one(`select customer_id from public.rental_bookings where public_token = $1`, [r.token])).customer_id, old);
    }
    await expectErr(() => request(ctx, onlinePayload(item, 'M', addDays(st.today, 20), addDays(st.today, 21), '0844444440')),
      'เบอร์นี้มีคำขอจองที่รอร้านยืนยันอยู่ 3 รายการแล้ว');
    eq((await ctx.pg.one(`select count(*)::int as n from public.rental_customers where phone in ('0844444440', '66844444440')`)).n, 1);
  });

  // ---------------------------------------------------------------- R1-C13
  test('R1-C13 สลิป 0.01 บาททุกคำขอ ถือชุดเกินครึ่งหนึ่งไม่ได้ (4 ชิ้น → คำขอที่ 3 ถูกปฏิเสธ) และร้านยังจองหน้าร้านได้', async (ctx, st) => {
    const item = await makeItem(st.u, ['M', 'M', 'M', 'M']);
    const pick = addDays(st.today, 5);
    const ret = addDays(st.today, 6);
    for (let i = 0; i < 2; i += 1) {
      const r = await request(ctx, onlinePayload(item, 'M', pick, ret, `08700000${10 + i}`));
      await addSlip(ctx, r.token, 0.01);
    }
    await expectErr(() => request(ctx, onlinePayload(item, 'M', pick, ret, '0870000012')),
      'มีคำขอจองออนไลน์ที่ยังไม่ชำระมัดจำในช่วงวันที่นี้ครบจำนวน');
    // ยังเหลือชิ้นให้ลูกค้าหน้าร้าน
    const walk = await st.u.staff.rpc('rental_create_booking', {
      p_client_id: uuid(),
      p_payload: { customer: { name: 'ลูกค้าหน้าร้านทดสอบ', phone: '0870000013' }, pickup_date: pick, return_date: ret, lines: [{ item_id: item.id, size: 'M' }] },
    });
    eq(walk.already_saved, false);
  });

  test('R1-C13 ลูกค้าที่โอนมัดจำครบแล้ว (สลิปรอตรวจ) ยังไม่นับในโควตา — ชุด 2 ชิ้น คนที่สองยังจองได้', async (ctx, st) => {
    const item = await makeItem(st.u, ['M', 'M']);
    const pick = addDays(st.today, 5);
    const ret = addDays(st.today, 6);
    const a = await request(ctx, onlinePayload(item, 'M', pick, ret, '0871111110'));
    money(a.deposit_required, 500);
    await addSlip(ctx, a.token, 500);
    const b = await request(ctx, onlinePayload(item, 'M', pick, ret, '0871111111'));
    eq(b.already_saved, false);
  });

  test('R1-C13 สลิปรอตรวจยอดไม่ถึงมัดจำ = ยังนับในโควตา (ชุด 2 ชิ้น คนที่สองถูกปฏิเสธ)', async (ctx, st) => {
    const item = await makeItem(st.u, ['M', 'M']);
    const pick = addDays(st.today, 5);
    const ret = addDays(st.today, 6);
    const a = await request(ctx, onlinePayload(item, 'M', pick, ret, '0872222220'));
    await addSlip(ctx, a.token, 200);
    await addSlip(ctx, a.token, 299.99);
    await expectErr(() => request(ctx, onlinePayload(item, 'M', pick, ret, '0872222221')), 'ครบจำนวนที่เปิดให้จองออนไลน์แล้ว');
    // สลิปใบที่ 3 ทำให้ยอดรอตรวจรวมถึงมัดจำ → ไม่นับแล้ว
    await addSlip(ctx, a.token, 0.01);
    const b = await request(ctx, onlinePayload(item, 'M', pick, ret, '0872222221'));
    eq(b.already_saved, false);
  });

  // ---------------------------------------------------------------- R1-C15
  test('R1-C15 ร้านปฏิเสธสลิปหลังเลยเวลาถือ → ยังรอยืนยัน ต่อเวลาถือ ลูกค้าส่งสลิปใหม่ได้', async (ctx, st) => {
    const item = await makeItem(st.u, ['M']);
    const r = await request(ctx, onlinePayload(item, 'M', addDays(st.today, 5), addDays(st.today, 6), '0873333330'));
    const slip = await addSlip(ctx, r.token, 500);
    const id = await bookingId(ctx, r.token);
    // จำลองร้านตรวจช้า: เวลาถือเลยไปแล้ว (สลิปยังรอตรวจ → ระบบยังไม่ปล่อยชุด)
    await ctx.pg.query(`update public.rental_bookings set expires_at = now() - interval '2 hours' where id = $1`, [id]);
    eq((await ctx.anon.rpc('rental_public_booking', { p_token: r.token })).status, 'pending');
    const after = await st.u.staff.rpc('rental_review_slip', { p_payment_id: slip.payment_id, p_approve: false, p_reason: 'สลิปไม่ชัด' });
    eq(after.status, 'pending');
    const pub = await ctx.anon.rpc('rental_public_booking', { p_token: r.token });
    eq([pub.status, pub.can_upload_slip], ['pending', true]);
    const left = await ctx.pg.one(`select extract(epoch from (expires_at - now())) / 3600 as h from public.rental_bookings where id = $1`, [id]);
    ok(Number(left.h) > 23.9 && Number(left.h) <= 24.01, `เวลาถือที่ต่อให้ ${left.h} ชม.`);
    eq((await ctx.pg.one(`select count(*)::int as n from public.rental_booking_lines where booking_id = $1 and blocking`, [id])).n, 1);
    const rej = (await logs(ctx, id)).find((x) => x.action === 'slip_reject');
    ok(rej.detail.hold_until, 'บันทึกเวลาถือใหม่ไว้ในประวัติ');
    const again = await addSlip(ctx, r.token, 500);
    eq(again.ok, true);
  });

  test('R1-C15 ปฏิเสธภายในเวลาถือ: เวลาถือไม่ถูกย่อ ; การจองที่ยืนยันแล้วไม่เปลี่ยนเวลาถือ', async (ctx, st) => {
    const item = await makeItem(st.u, ['M', 'M', 'M', 'M']);
    const r = await request(ctx, onlinePayload(item, 'M', addDays(st.today, 5), addDays(st.today, 6), '0874444440'));
    const id = await bookingId(ctx, r.token);
    await ctx.pg.query(`update public.rental_bookings set expires_at = now() + interval '100 hours' where id = $1`, [id]);
    const slip = await addSlip(ctx, r.token, 500);
    const before = (await ctx.pg.one(`select expires_at from public.rental_bookings where id = $1`, [id])).expires_at;
    await st.u.staff.rpc('rental_review_slip', { p_payment_id: slip.payment_id, p_approve: false, p_reason: 'ยอดไม่ตรง' });
    eq((await ctx.pg.one(`select expires_at from public.rental_bookings where id = $1`, [id])).expires_at, before);
    // ยืนยันแล้ว → ปฏิเสธสลิปเพิ่มเติมไม่ตั้งเวลาถือ
    const r2 = await request(ctx, onlinePayload(item, 'M', addDays(st.today, 5), addDays(st.today, 6), '0874444441'));
    const id2 = await bookingId(ctx, r2.token);
    const s1 = await addSlip(ctx, r2.token, 500);
    await st.u.staff.rpc('rental_review_slip', { p_payment_id: s1.payment_id, p_approve: true });
    eq((await ctx.pg.one(`select status, expires_at from public.rental_bookings where id = $1`, [id2])), { status: 'confirmed', expires_at: null });
    const s2 = await addSlip(ctx, r2.token, 100);
    await st.u.staff.rpc('rental_review_slip', { p_payment_id: s2.payment_id, p_approve: false, p_reason: 'โอนซ้ำ' });
    eq((await ctx.pg.one(`select status, expires_at from public.rental_bookings where id = $1`, [id2])), { status: 'confirmed', expires_at: null });
  });

  // ---------------------------------------------------------------- R1-C16
  test('R1-C16 ว่างทีละวันแต่ไม่มีตัวไหนว่างทั้งช่วง → range_free = 0 ตรงกับที่ส่งคำขอไม่ผ่าน', async (ctx, st) => {
    const item = await makeItem(st.u, ['M', 'M']);
    const u = item.units.map((x) => x.id);
    const staffBook = (unit, from, to, phone) => st.u.staff.rpc('rental_create_booking', {
      p_client_id: uuid(),
      p_payload: { customer: { name: 'ลูกค้าหน้าร้านทดสอบ', phone }, pickup_date: addDays(st.today, from), return_date: addDays(st.today, to), lines: [{ item_id: item.id, unit_id: unit }] },
    });
    await staffBook(u[0], 3, 4, '0875555550');
    await staffBook(u[1], 8, 9, '0875555551');
    const pick = addDays(st.today, 5);
    const ret = addDays(st.today, 7);
    const days = await ctx.anon.rpc('rental_public_availability', { p_item_id: item.id, p_from: pick, p_to: ret });
    eq(days.days.map((d) => d.sizes[0].free), [1, 2, 1], 'ปฏิทินรายวัน');
    const rf = await ctx.anon.rpc('rental_public_range_free', { p_item_id: item.id, p_pickup: pick, p_return: ret });
    eq(rf.sizes, [{ size: 'M', free: 0 }]);
    await expectErr(() => request(ctx, onlinePayload(item, 'M', pick, ret, '0875555552')), 'ไม่ว่างในช่วงวันที่เลือก');
    // ช่วงที่ว่างจริง → ตรงกับที่ส่งคำขอผ่าน
    const rf2 = await ctx.anon.rpc('rental_public_range_free', { p_item_id: item.id, p_pickup: addDays(st.today, 6), p_return: addDays(st.today, 6) });
    eq(rf2.sizes, [{ size: 'M', free: 2 }]);
    const okr = await request(ctx, onlinePayload(item, 'M', addDays(st.today, 6), addDays(st.today, 6), '0875555553'));
    eq(okr.already_saved, false);
    const rf3 = await ctx.anon.rpc('rental_public_range_free', { p_item_id: item.id, p_pickup: addDays(st.today, 6), p_return: addDays(st.today, 6) });
    eq(rf3.sizes, [{ size: 'M', free: 1 }], 'ถูกจองไป 1 ตัว');
  });

  test('R1-C16 range_free: หลายไซส์ + ฟรีไซส์ ; วันผิดกติกา/ชุดที่ปิด/ปิดจองออนไลน์ = ข้อความไทย ; ลูกค้า (anon) เรียกได้ ไม่เห็นรหัสชิ้น', async (ctx, st) => {
    const item = await makeItem(st.u, ['S', 'M', 'M', null]);
    const pick = addDays(st.today, 10);
    const rf = await ctx.anon.rpc('rental_public_range_free', { p_item_id: item.id, p_pickup: pick, p_return: addDays(st.today, 11) });
    const bySize = Object.fromEntries(rf.sizes.map((s) => [s.size ?? 'ฟรีไซส์', s.free]));
    eq(bySize, { S: 1, M: 2, 'ฟรีไซส์': 1 });
    ok(!JSON.stringify(rf).includes('unit'), 'ไม่คืนรหัสชิ้น');
    await expectErr(() => ctx.anon.rpc('rental_public_range_free', { p_item_id: item.id, p_pickup: st.today, p_return: st.today }), 'จองออนไลน์ต้องจองล่วงหน้าอย่างน้อย');
    await expectErr(() => ctx.anon.rpc('rental_public_range_free', { p_item_id: uuid(), p_pickup: pick, p_return: pick }), 'ไม่พบชุดนี้');
    const hidden = await makeItem(st.u, ['M'], { is_public: false });
    await expectErr(() => ctx.anon.rpc('rental_public_range_free', { p_item_id: hidden.id, p_pickup: pick, p_return: pick }), 'ไม่พบชุดนี้');
    await st.u.mgr.rpc('rental_save_settings', { p_settings: { online_enabled: false } });
    try {
      await expectErr(() => ctx.anon.rpc('rental_public_range_free', { p_item_id: item.id, p_pickup: pick, p_return: pick }), 'ร้านปิดรับจองออนไลน์ชั่วคราว');
    } finally {
      await st.u.mgr.rpc('rental_save_settings', { p_settings: { online_enabled: true } });
    }
    // ตัวช่วยเบอร์โทรเรียกตรงไม่ได้
    await expectErr(() => ctx.anon.rpc('rental_norm_phone', { p_phone: '66812345678' }), 'permission denied');
    await expectErr(() => st.u.staff.rpc('rental_norm_phone', { p_phone: '66812345678' }), 'permission denied');
  });

  // ---------------------------------------------------------------- ฐานที่ยังไม่รัน fix-25
  test('ฐานที่ยังไม่รัน fix-25 เห็นบัคจริง (ชุดทดสอบจับได้) แล้วรัน fix-25 → หาย โดยข้อมูลเดิมไม่เปลี่ยน', async () => {
    const db = await createDb({ upTo: BEFORE_FIX25 });
    try {
      const u = await makeUsers(db);
      const today = await bkkToday(db);
      // R1-C11: บัญชีดำ 66... ไม่ถูกจับ
      await legacyCustomer(db, { name: 'ลูกค้าบัญชีดำทดสอบห้า', phone: '66810009999', blacklisted: true });
      const item = await makeItem(u, ['M', 'M', 'M', 'M']);
      const p = (phone) => ({ customer: { name: 'ชื่อใหม่ทดสอบ', phone }, pickup_date: addDays(today, 3), return_date: addDays(today, 3), lines: [{ item_id: item.id }] });
      const r = await u.staff.rpc('rental_create_booking', { p_client_id: uuid(), p_payload: p('0810009999') });
      eq(r.already_saved, false, 'ก่อน fix-25 จองผ่านโดยไม่ต้องยืนยัน (บัค)');
      // R1-C13: สลิป 0.01 บาท พ้นโควตา
      const pick = addDays(today, 6);
      for (let i = 0; i < 3; i += 1) {
        const q = await request(db, onlinePayload(item, 'M', pick, pick, `08766666${60 + i}`));
        await addSlip(db, q.token, 0.01);
      }
      // R1-C16: ยังไม่มีฟังก์ชัน
      eq((await db.pg.one(`select to_regprocedure('public.rental_public_range_free(uuid, date, date)') is null as none`)).none, true);

      const before = await rentalSnapshot(db);
      const res = await loadSqlFile(db, FIX25);
      for (const [ord, val] of checkRows(res)) ok(String(val).startsWith('ถูกต้อง'), `แถว ${ord}: ${val}`);
      eq(await rentalSnapshot(db), before, 'รัน fix-25 แล้วข้อมูลเดิมไม่เปลี่ยน');
      await expectErr(() => u.staff.rpc('rental_create_booking', { p_client_id: uuid(), p_payload: p('0810009999') }), 'ที่อยู่ในบัญชีดำ');
      await expectErr(() => request(db, onlinePayload(item, 'M', pick, pick, '0876666663')), 'ครบจำนวนที่เปิดให้จองออนไลน์แล้ว');
      // ตารางตรวจผลรันแยก (อ่านอย่างเดียว) ได้ผลเดิม
      const again = await db.pg.all(await selfCheckSql());
      eq(again.map((x) => x['ผล']).every((v) => String(v).startsWith('ถูกต้อง')), true);
    } finally {
      await db.db.close();
    }
  });
}
