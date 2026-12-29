// supabase-fix-47 — ลูกค้าแนบสลิปในลิงก์ ร้านตรวจแล้วกดรับเงิน ; ชื่อ เบอร์ ยอด สมมติทั้งหมด
// ฝั่งลูกค้าเรียกด้วย service_role เหมือน lib/carsLinkServer.ts
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO, createDb, loadSqlFile, eq, ok, expectErr, uuid } from '../run.mjs';

const FILE = 'supabase-fix-47-cars-slips.sql';
const H = 3600e3, at = (h) => new Date(Date.now() + h * H).toISOString();
const INK = 'M10 10L40 90L80 20L120 80', sha = (c) => c.repeat(64);
let n = 0;
async function book(s, over = {}) {
  const car = uuid(), cus = uuid();
  await s.boss.rpc('car_save_car', { p_id: car, p: { brand: 'BYD', model: 'SEALION 7', plate: `${++n}งจ ${3000 + n}`, province: 'ภูเก็ต', fuel: 'ev', rates: [{ min: 1, price: 1000 }] } });
  await s.staff.rpc('car_save_customer', { p_id: cus, p: { name: 'ลูกค้า สมมติ', phone: '081-234-5678' } });
  const r = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: { car_id: car, customer_id: cus, start_at: at(48), end_at: at(96), days: 2, day_price: 1000, deposit: 3000, status: 'hold', hold_until: at(2), ...over } });
  const snap = { v: 1, title: 'สัญญา', code: r.code, clauses: [{ title: 'ก', body: 'ข' }] };
  const l = await s.staff.rpc('car_link_make', { p_id: r.id, p_snap: snap, p_shop: { name: 'พนักงาน', sign: INK, cus_at: r.customer.updated_at }, p_seen: r.updated_at });
  return { ...r, token: l.token };
}
const send = (ctx, r, over = {}) => ctx.service.rpc('mycar_slip', { p_token: r.token, p_pin: null, p_id: uuid(), p_sha: sha('a'), p_ext: 'jpg', p_kind: 'book', p_amount: 500, p_save: true, ...over });
const load = (s, r) => s.staff.rpc('car_booking', { p_id: r.id });
const set = (u, id, what, p = {}) => u.rpc('car_slip_set', { p_id: id, p_what: what, p });

export async function setup(ctx, s) {
  s.boss = await ctx.makeUser({ name: 'ผู้จัดการรถ', perms: { car: true, car_manage: true } });
  s.staff = await ctx.makeUser({ name: 'พนักงานรถ', perms: { car: true } });
  s.drive = await ctx.makeUser({ name: 'คนส่งรถ', perms: { car_drive: true } });
  s.other = await ctx.makeUser({ name: 'ร้านเช่าชุด', perms: { rental: true, rental_manage: true } });
}

export function register(test) {
  test('ตารางตรวจผลถูกต้อง ไฟล์เล็กพอ รันซ้ำได้ และแก้ฟังก์ชันเดิมเฉพาะจุดที่บอก', async (ctx) => {
    for (const r of ctx.loadResults[FILE].at(-1).rows) eq(r['ผล'], 'ถูกต้อง', r['รายการ']);
    ok(Buffer.byteLength(await readFile(path.join(REPO, FILE), 'utf8')) < 16000);
    const old = await createDb({ upTo: 'supabase-fix-44-cars-link.sql', tableGrants: 'none' });
    try {
      await expectErr(() => loadSqlFile(old, FILE), 'ต้องรัน supabase-fix-45');
      await loadSqlFile(old, 'supabase-fix-45-cars-link-page.sql');
      const FNS = `select p.oid::regprocedure::text f, p.prosrc src, p.prosecdef d, p.proconfig::text c, p.provolatile v, has_function_privilege('authenticated', p.oid, 'EXECUTE') a, has_function_privilege('anon', p.oid, 'EXECUTE') x, has_function_privilege('service_role', p.oid, 'EXECUTE') z
        from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'car\\_%' or p.proname like 'mycar\\_%') order by 1`;
      const before = await old.pg.all(FNS);
      for (let i = 0; i < 2; i++) for (const r of (await loadSqlFile(old, FILE)).at(-1).rows) eq(r['ผล'], 'ถูกต้อง', `รอบ ${i + 1}`);
      const after = new Map((await old.pg.all(FNS)).map((r) => [r.f, r]));
      const changed = before.filter((r) => after.get(r.f).src !== r.src).map((r) => r.f);
      eq(changed.sort(), ['car__slim(car_bookings)', 'car_badges()', 'car_booking(uuid)', 'car_home()', 'car_void_payment(uuid,text)', 'mycar_open(text,text,boolean)']);
      for (const r of before) { const { src: _a, ...x } = r, { src: _b, ...y } = after.get(r.f); eq(y, x, `สิทธิ์ ${r.f}`); }
      eq([...after.keys()].filter((f) => !before.some((r) => r.f === f)).sort(), ['car__slips(uuid)', 'car_slip_set(uuid,text,jsonb)', 'mycar__slips(uuid)', 'mycar_slip(text,text,uuid,text,text,text,numeric,boolean)']);
      await expectErr(() => old.anon.all('select 1 from public.car_slips'), /permission denied/);
    } finally { await old.db.close(); }
  });

  test('ฟังก์ชันเดิมไม่ตรงกับที่คาด = หยุด ไม่แก้อะไร', async () => {
    const old = await createDb({ upTo: 'supabase-fix-45-cars-link-page.sql' });
    try {
      await old.pg.query(`create or replace function public.car_badges() returns jsonb language sql stable as $$ select '{}'::jsonb $$`);
      await expectErr(() => loadSqlFile(old, FILE), 'ไม่ตรงกับที่คาดไว้');
      eq((await old.pg.one(`select to_regclass('public.car_slips') is null y`)).y, true);
    } finally { await old.db.close(); }
  });

  test('สิทธิ์: ส่งสลิปได้เฉพาะเซิร์ฟเวอร์ ; ตรวจได้เฉพาะพนักงานร้าน ; คนส่งรถเห็นแต่กดรับไม่ได้', async (ctx, s) => {
    const r = await book(s), id = uuid();
    const arg = { p_token: r.token, p_pin: null, p_id: id, p_sha: sha('0'), p_ext: 'jpg', p_kind: 'book', p_amount: 500, p_save: true };
    for (const u of [ctx.anon, s.boss, s.staff, s.drive]) await expectErr(() => u.rpc('mycar_slip', arg), /permission denied/, { code: '42501' });
    await ctx.service.rpc('mycar_slip', arg);
    for (const u of [s.drive, s.other]) await expectErr(() => set(u, id, 'ok', { rent: 500 }), 'ไม่มีสิทธิ์ใช้ร้านเช่ารถ', { code: '42501' });
    await expectErr(() => ctx.anon.rpc('car_slip_set', { p_id: id, p_what: 'ok', p: { rent: 1 } }), /permission denied/);
    for (const u of [ctx.anon, s.boss]) await expectErr(() => u.all('select 1 from public.car_slips'), /permission denied/);
    eq((await s.drive.rpc('car_booking', { p_id: r.id })).slips.map((x) => [x.state, x.amount]), [['wait', 500]]);
    for (const f of ['car__slips', 'mycar__slips']) eq((await ctx.pg.one(`select bool_or(has_function_privilege(x, p.oid, 'EXECUTE')) y from pg_proc p, unnest(array['anon', 'authenticated', 'service_role']) x where p.proname = $1`, [f])).y, false, f);
  });

  test('ลูกค้าส่งสลิป: ตรวจก่อนไม่บันทึก ส่งซ้ำไม่ซ้ำแถว ไม่ส่งที่อยู่รูปกลับ และเก็บคิวต่อ 24 ชม.', async (ctx, s) => {
    const r = await book(s), id = uuid();
    eq(await send(ctx, r, { p_id: id, p_save: false }), { path: `pay/${r.id}/${id}.jpg` });
    eq((await load(s, r)).slips, []);
    const v = (await send(ctx, r, { p_id: id })).view;
    eq([v.state, v.slips.length, Object.keys(v.slips[0]).sort()], ['ok', 1, ['amount', 'at', 'kind', 'reason', 'state']]);
    for (const again of [{ p_id: id }, { p_id: id, p_save: false }, {}, { p_id: id, p_sha: sha('b') }]) eq((await send(ctx, r, again)).view.slips.length, 1, 'ส่งซ้ำ');
    const b = await load(s, r);
    eq([b.slips.length, b.slips[0].path, b.slip, b.slips[0].dup, 'sha' in b.slips[0], b.updated_at], [1, `pay/${r.id}/${id}.jpg`, 1, null, false, r.updated_at]);
    ok(Date.parse(b.hold_until) > Date.now() + 23.9 * H && Date.parse(b.hold_until) < Date.now() + 24.1 * H, b.hold_until);
    eq([b.status, b.paid, b.payments.length], ['hold', 0, 0], 'ส่งสลิปอย่างเดียวเงินยังไม่ลง');
    eq(b.logs.filter((l) => l.what === 'ลูกค้าส่งสลิป').map((l) => l.by_name), ['ลูกค้า']);
    // ใบที่สองไม่ต่อคิวให้อีก
    await ctx.pg.query(`update public.car_bookings set hold_until = now() + interval '1 hour' where id = $1`, [r.id]);
    await send(ctx, r, { p_sha: sha('c') });
    ok(Date.parse((await load(s, r)).hold_until) < Date.now() + 1.1 * H);
    // คิวหมดเวลาไปแล้ว: รับสลิป แต่ไม่ปลุกคิวกลับมา ; ล็อกไว้นานกว่า 24 ชม. = ไม่ลดลง
    const late = await book(s); await ctx.pg.query(`update public.car_bookings set hold_until = now() - interval '1 hour' where id = $1`, [late.id]);
    await send(ctx, late, { p_sha: sha('d') });
    const far = await book(s, { hold_until: at(40) }); await send(ctx, far, { p_sha: sha('e') });
    ok(Date.parse((await load(s, late)).hold_until) < Date.now()); ok(Date.parse((await load(s, far)).hold_until) > Date.now() + 39 * H);
  });

  test('ส่งไม่ได้: ลิงก์ผิด ปิดแล้ว ยกเลิกแล้ว ค่าผิดรูป รหัสของใบอื่น หรือส่งเกินจำนวน', async (ctx, s) => {
    const r = await book(s), other = await book(s), id = uuid();
    for (const [over, msg] of [[{ p_token: 'f'.repeat(32) }, 'ลิงก์นี้ปิดแล้ว'], [{ p_id: null }, 'ไม่ถูกต้อง'], [{ p_sha: 'x' }, 'ไม่ถูกต้อง'], [{ p_ext: 'svg' }, 'ไม่ถูกต้อง'], [{ p_kind: 'free' }, 'ไม่ถูกต้อง']]) for (const p_save of [true, false]) await expectErr(() => send(ctx, r, { ...over, p_save }), msg);
    await send(ctx, other, { p_id: id, p_sha: sha('1') });
    await expectErr(() => send(ctx, r, { p_id: id, p_sha: sha('2') }), 'ไม่ถูกต้อง');
    for (const [amount, want] of [[-5, 0], [null, 0], [1e12, 9999999]]) eq((await send(ctx, await book(s), { p_amount: amount, p_sha: sha('3') })).view.slips[0].amount, want);
    for (const c of '45678') await send(ctx, r, { p_sha: sha(c) });
    await expectErr(() => send(ctx, r, { p_sha: sha('9') }), 'รอร้านตรวจก่อน');
    await s.staff.rpc('car_link_set', { p_id: other.id, p_what: 'close' });
    await expectErr(() => send(ctx, other, { p_sha: sha('9') }), 'ลิงก์นี้ปิดแล้ว');
    await s.staff.rpc('car_move', { p_id: r.id, p_to: 'cancelled', p: { reason: 'ทดสอบ' } });
    await expectErr(() => send(ctx, r, { p_sha: sha('9') }), 'ถูกยกเลิกแล้ว');
  });

  test('ร้านกดรับเงิน: แยกค่าเช่ากับประกันในครั้งเดียว กดซ้ำไม่ลงซ้ำ คิวยืนยัน และหน้าลูกค้าเปลี่ยน', async (ctx, s) => {
    const r = await book(s), id = uuid();
    await send(ctx, r, { p_id: id, p_kind: 'rest', p_amount: 5000 });
    eq((await s.staff.rpc('car_home')).rows.find((x) => x.id === r.id).slip, 1);
    const badge = (await s.staff.rpc('car_badges')).rentals;
    for (const bad of [{}, { rent: 0 }, { rent: 'x' }, { rent: -5 }, { rent: 2001 }]) await expectErr(() => set(s.staff, id, 'ok', bad));
    eq([(await load(s, r)).payments.length, (await load(s, r)).slip], [0, 1], 'ผิดพลาด = ไม่ลงเงิน สลิปยังรอตรวจ');
    for (let i = 0; i < 2; i++) await set(s.staff, id, 'ok', { rent: 2000, deposit_in: 3000 });
    const b = await load(s, r);
    eq([b.status, b.paid, b.held, b.due, b.slip, b.payments.length], ['booked', 2000, 3000, 0, 0, 2]);
    eq(b.payments.map((p) => [p.kind, p.amount, p.method, p.slip, p.by_name]).sort(), [['deposit_in', 3000, 'transfer', `pay/${r.id}/${id}.jpg`, 'พนักงานรถ'], ['rent', 2000, 'transfer', `pay/${r.id}/${id}.jpg`, 'พนักงานรถ']]);
    eq([b.slips[0].state, b.slips[0].by_name], ['ok', 'พนักงานรถ']);
    ok((await s.staff.rpc('car_badges')).rentals < badge, 'ตัวเลขที่เมนูลดลง');
    const v = await ctx.service.rpc('mycar_open', { p_token: r.token });
    eq([v.paid, v.held, v.slips[0].state], [2000, 3000, 'ok']);
    await expectErr(() => send(ctx, r, {}), 'ร้านรับเงินแล้ว');
    await expectErr(() => set(s.staff, id, 'no', { reason: 'x' }), 'รับเงินไปแล้ว', { code: 'CR409' });
    // ลงผิด: ยกเลิกรายการเงินก่อน แล้วเปิดตรวจใหม่ได้
    await expectErr(() => set(s.staff, id, 'wait'), 'ยกเลิกรายการเงินของสลิปนี้ก่อน');
    await s.boss.rpc('car_void_payment', { p_pay: b.payments[0].id, p_reason: 'ลงผิด' });
    eq((await load(s, r)).slips[0].state, 'ok', 'ยังมีรายการเงินของสลิปนี้อยู่');
    await s.boss.rpc('car_void_payment', { p_pay: b.payments[1].id, p_reason: 'ลงผิด' });
    const back = await load(s, r); eq([back.slips[0].state, back.slips[0].by_name, back.slips[0].done_at, back.slip], ['wait', '', null, 1], 'ยกเลิกครบ = กลับไปรอตรวจ');
    eq((await ctx.service.rpc('mycar_open', { p_token: r.token })).slips[0].state, 'wait');
    await set(s.staff, id, 'wait');
    eq((await set(s.staff, id, 'ok', { rent: 1500 })).paid, 1500);
  });

  test('สลิปไม่ผ่าน: ต้องมีเหตุผล ลูกค้าเห็น ส่งรูปเดิมใหม่ได้ ; ลงเงินไว้แล้วปิดสลิปได้ ; รูปซ้ำข้ามใบมีคำเตือน', async (ctx, s) => {
    const r = await book(s), id = uuid();
    await send(ctx, r, { p_id: id, p_sha: sha('f') });
    await expectErr(() => set(s.staff, id, 'no', { reason: '  ' }), 'ใส่เหตุผล');
    await expectErr(() => set(s.staff, id, 'ลบ'), 'คำสั่งไม่ถูกต้อง'); await expectErr(() => set(s.staff, uuid(), 'no', { reason: 'x' }), 'ไม่พบสลิปนี้');
    const b = await set(s.staff, id, 'no', { reason: 'ยอดไม่ตรง' });
    eq([b.slip, b.slips[0].state, b.payments.length], [0, 'no', 0]);
    eq(b.logs[0].data, { reason: 'ยอดไม่ตรง' });
    eq((await ctx.service.rpc('mycar_open', { p_token: r.token })).slips.map((x) => [x.state, x.reason]), [['no', 'ยอดไม่ตรง']]);
    await expectErr(() => set(s.staff, id, 'ok', { rent: 500 }), 'ไม่ผ่านแล้ว', { code: 'CR409' });
    eq((await send(ctx, r, { p_sha: sha('f') })).view.slips.map((x) => x.state), ['wait', 'no']);
    const two = (await load(s, r)).slips[0];
    eq(two.dup, null, 'รูปที่เคยไม่ผ่านไม่นับว่าใช้ซ้ำ');
    const other = await book(s); await send(ctx, other, { p_sha: sha('f') });
    eq((await load(s, other)).slips[0].dup, r.code);
    eq((await load(s, r)).slips[0].dup, (await load(s, other)).code, 'เตือนทั้งสองใบ ไม่ว่าใบไหนส่งก่อน');
    await s.staff.rpc('car_pay', { p_id: r.id, p: { id: uuid(), kind: 'rent', amount: 500, method: 'transfer' } });
    const c = await set(s.staff, two.id, 'ok', { closed: true });
    eq([c.paid, c.payments.length, c.slip], [500, 1, 0]);
  });
}
