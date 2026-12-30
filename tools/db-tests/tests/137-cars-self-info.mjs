// supabase-fix-49 — ลูกค้ากรอกข้อมูลส่วนตัวและส่งรูปบัตรเองในลิงก์ ร้านตรวจแล้วส่งสัญญา ; ชื่อ เบอร์ ทะเบียน เลขบัตร สมมติทั้งหมด
// ฝั่งลูกค้าเรียกด้วย service_role เหมือน lib/carsLinkServer.ts
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO, createDb, loadSqlFile, eq, ok, expectErr, uuid } from '../run.mjs';

const FILE = 'supabase-fix-49-cars-self-info.sql';
const at = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const INK = 'M10 10L40 90L80 20L120 80';
const FULL = { name: 'ลูกค้า ตามบัตร', id_no: '1100000000016', address: '1 หมู่ 1 ต.สมมติ', license_no: '60001111', license_kind: 'ส่วนบุคคล', license_day: '2025-01-01', license_exp: '2030-01-01' };
let n = 0;
async function book(s, over = {}, cusOver = {}) {
  const car = uuid(), cus = uuid();
  await s.boss.rpc('car_save_car', { p_id: car, p: { brand: 'BYD', model: 'SEALION 7', plate: `${++n}ซซ ${5000 + n}`, province: 'ภูเก็ต', fuel: 'ev', rates: [{ min: 1, price: 1000 }] } });
  await s.staff.rpc('car_save_customer', { p_id: cus, p: { name: 'พี่เอ', phone: '081-234-5678', ...cusOver } });
  return s.staff.rpc('car_save_booking', { p_id: uuid(), p: { car_id: car, customer_id: cus, start_at: at(48), end_at: at(96), days: 2, day_price: 1000, deposit: 3000, ...over } });
}
const infoOk = async (s, r, p_at) => s.staff.rpc('car_info_ok', { p_id: r.id, p_at: p_at === undefined ? (await link(s, r)).info_at : p_at });
const load = (s, r) => s.staff.rpc('car_booking', { p_id: r.id });
const ask = (u, r) => u.rpc('car_link_ask', { p_id: r.id });
const link = (s, r) => s.staff.rpc('car_link', { p_id: r.id });
const open = (ctx, token, pin = '5678') => ctx.service.rpc('mycar_open', { p_token: token, p_pin: pin, p_seen: false });
const info = (ctx, token, p, pin = '5678') => ctx.service.rpc('mycar_info', { p_token: token, p_pin: pin, p });
const photo = (ctx, token, over = {}) => ctx.service.rpc('mycar_photo', { p_token: token, p_pin: '5678', p_id: uuid(), p_ext: 'jpg', p_what: 'id', p_save: true, ...over });
const make = async (s, r) => { const b = await load(s, r); return s.staff.rpc('car_link_make', { p_id: r.id, p_snap: { title: 'สัญญา', seen: b.seen, clauses: [] }, p_shop: { name: 'ก', sign: INK, cus_at: b.customer.updated_at }, p_seen: b.updated_at }); };
const flags = async (s, r) => { const l = await link(s, r), b = await load(s, r), h = (await s.staff.rpc('car_home')).rows.find((x) => x.id === r.id); eq([b.info, h?.info ?? l.info], [l.info, l.info], 'ทุกหน้าบอกตรงกัน'); return l.info; };

export async function setup(ctx, s) {
  s.boss = await ctx.makeUser({ name: 'ผู้จัดการรถ', perms: { car: true, car_manage: true } });
  s.staff = await ctx.makeUser({ name: 'พนักงานรถ', perms: { car: true } });
  s.drive = await ctx.makeUser({ name: 'คนส่งรถ', perms: { car_drive: true } });
  s.other = await ctx.makeUser({ name: 'ร้านเช่าชุด', perms: { rental: true, rental_manage: true } });
}

export function register(test) {
  test('ตารางตรวจผลถูกต้อง ไฟล์เล็กพอ รันซ้ำได้ แก้ฟังก์ชันเดิมเฉพาะที่บอก และไม่แตะข้อมูลเดิม', async (ctx) => {
    for (const r of ctx.loadResults[FILE].at(-1).rows) eq(r['ผล'], 'ถูกต้อง', r['รายการ']);
    ok(Buffer.byteLength(await readFile(path.join(REPO, FILE), 'utf8')) < 16000);
    const old = await createDb({ upTo: 'supabase-fix-47-cars-slips.sql', tableGrants: 'none' });
    try {
      await expectErr(() => loadSqlFile(old, FILE), 'ต้องรัน supabase-fix-48');
      await loadSqlFile(old, 'supabase-fix-48-cars-contract-fresh.sql');
      const FNS = `select p.oid::regprocedure::text f, p.prosrc src, p.prosecdef d, p.proconfig::text c, p.provolatile v, has_function_privilege('authenticated', p.oid, 'EXECUTE') a, has_function_privilege('anon', p.oid, 'EXECUTE') x, has_function_privilege('service_role', p.oid, 'EXECUTE') z
        from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'car\\_%' or p.proname like 'mycar\\_%') order by 1`;
      const boss = await old.makeUser({ name: 'ก', perms: { car: true, car_manage: true } }), s = { boss, staff: boss }, r = await book(s, {}, FULL), l = await make(s, r); // สัญญาที่รอเซ็นอยู่ก่อนรันไฟล์
      const before = await old.pg.all(FNS), rows = () => old.pg.one(`select (select md5(string_agg(x::text, '|')) from public.car_bookings x) b, (select md5(string_agg(x::text, '|')) from public.car_customers x) c, (select md5(string_agg(concat(x.token, x.snap, x.shop, x.terms, x.made_at, x.tries), '|')) from public.car_links x) l, (select count(*) from public.car_logs) g`), data = await rows();
      for (let i = 0; i < 2; i++) for (const x of (await loadSqlFile(old, FILE)).at(-1).rows) eq(x['ผล'], 'ถูกต้อง', `รอบ ${i + 1}`);
      const after = new Map((await old.pg.all(FNS)).map((f) => [f.f, f])), changed = before.filter((f) => after.get(f.f).src !== f.src).map((f) => f.f.split('(')[0]);
      eq(changed, ['car__slim', 'car_badges', 'car_link', 'mycar_open']);
      for (const f of before) eq([after.get(f.f).d, after.get(f.f).c, after.get(f.f).v, after.get(f.f).a, after.get(f.f).x, after.get(f.f).z], [f.d, f.c, f.v, f.a, f.x, f.z], `สิทธิ์ของ ${f.f}`);
      eq(await rows(), data, 'ข้อมูลเดิมไม่ถูกแก้');
      eq([(await open(old, l.token)).contract.state, (await link(s, r)).info], ['wait', false], 'สัญญาที่ส่งไว้ยังเซ็นได้');
      // รันไฟล์ก่อนหน้าซ้ำแล้วรันไฟล์นี้ตาม = กลับมาเหมือนเดิม
      for (const f of ['supabase-fix-47-cars-slips.sql', 'supabase-fix-48-cars-contract-fresh.sql', FILE]) for (const x of (await loadSqlFile(old, f)).at(-1).rows) eq(x['ผล'], 'ถูกต้อง', f);
      eq((await old.pg.all(FNS)).map((f) => f.src), [...after.values()].map((f) => f.src));
    } finally { await old.db.close(); }
  });

  test('สิทธิ์: หน้าลูกค้าเรียกได้เฉพาะเซิร์ฟเวอร์ ; ขอข้อมูลและตรวจได้เฉพาะพนักงานร้าน', async (ctx, s) => {
    const r = await book(s);
    for (const u of [s.drive, s.other]) for (const [f, more] of [['car_link_ask'], ['car_info_ok', { p_at: at(0) }]]) await expectErr(() => u.rpc(f, { p_id: r.id, ...more }), 'ไม่มีสิทธิ์ใช้ร้านเช่ารถ', { code: '42501' });
    for (const [f, more] of [['car_link_ask'], ['car_info_ok', { p_at: at(0) }]]) await expectErr(() => ctx.anon.rpc(f, { p_id: r.id, ...more }), /permission denied/);
    const { token } = await ask(s.staff, r);
    for (const u of [ctx.anon, s.boss, s.drive]) {
      await expectErr(() => info(({ service: u }), token, FULL), /permission denied/, { code: '42501' });
      await expectErr(() => photo(({ service: u }), token), /permission denied/, { code: '42501' });
    }
    for (const f of ['mycar__me', 'mycar__info_at', 'car__twin', 'car__cus_miss', 'car__info_can', 'car__info_wait', 'car__need_lic', 'car__idn']) eq((await ctx.pg.one(`select bool_or(has_function_privilege(x, p.oid, 'EXECUTE')) y from pg_proc p, unnest(array['anon', 'authenticated', 'service_role']) x where p.proname = $1`, [f])).y, false, f);
  });

  test('ร้านขอข้อมูล: กดเดียวได้ลิงก์ ไม่ต้องมีสัญญา กดซ้ำได้ลิงก์เดิม ปิดแล้วเปิดใหม่ได้ลิงก์ใหม่ ; ไม่มีเบอร์หรือใบจบแล้ว = ไม่ได้', async (ctx, s) => {
    const r = await book(s), a = await ask(s.staff, r), b = await ask(s.boss, r);
    eq([a.open, a.state, a.made_by, a.info, a.info_at, a.twin, b.token, b.made_at], [true, 'none', 'พนักงานรถ', false, null, null, a.token, a.made_at]);
    eq((await load(s, r)).logs.filter((l) => l.what === 'สร้างลิงก์ให้ลูกค้ากรอกข้อมูล').length, 1);
    await s.staff.rpc('car_link_set', { p_id: r.id, p_what: 'close' });
    const c = await ask(s.staff, r); ok(c.open && c.token !== a.token);
    eq((await open(ctx, a.token)).state, 'none');
    // มีสัญญารอเซ็นอยู่ = ไม่ถูกลบ
    const w = await book(s, {}, FULL), m = await make(s, w); eq([(await ask(s.staff, w)).state, (await ask(s.staff, w)).token], ['wait', m.token]);
    const noTel = await book(s, {}, { phone: '', line: 'x' }); await expectErr(() => ask(s.staff, noTel), 'ใส่เบอร์โทรลูกค้าก่อน');
    await s.staff.rpc('car_move', { p_id: r.id, p_to: 'cancelled', p: { reason: 'ทดสอบ' } }); await expectErr(() => ask(s.staff, r), 'จบแล้ว');
  });

  test('ก่อนใส่เบอร์เห็นแค่ว่าขาดช่องไหน ; ใส่เบอร์ถูกจึงเห็นค่า ; ไม่มีบัญชีดำ โน้ต หรือที่อยู่รูป', async (ctx, s) => {
    const r = await book(s, {}, { ...FULL, license_no: '', license_day: null, note: 'โน้ตลับ', id_photo: 'cust/x/ลับ.jpg', line: 'lineลับ' });
    await s.boss.rpc('car_save_customer', { p_id: r.customer_id, p: { black: true, black_reason: 'เหตุลับ' } });
    const { token } = await ask(s.staff, r);
    for (const pin of [null, '0000']) { const v = await open(ctx, token, pin); eq([v.info, 'me' in v], [{ miss: ['license_no', 'license_day'], lic: true, at: null }, false]); ok(!JSON.stringify(v).includes('1100000000016') && !JSON.stringify(v).includes('หมู่ 1')); }
    const v = await open(ctx, token);
    eq(v.me, { ...FULL, kind: 'person', license_no: '', license_day: null, contact_name: '', email: '', sos_name: '', sos_phone: '', id_photo: true, license_photo: false });
    ok(!/ลับ/.test(JSON.stringify(v)));
  });

  test('ลูกค้ากรอก: ครบแล้วบันทึก ร้านเห็นว่ารอตรวจทุกหน้า ; ตรวจแล้วหาย ; ส่งสัญญาได้ ; แก้หลังส่ง = ต้องส่งใหม่', async (ctx, s) => {
    const r = await book(s), { token } = await ask(s.staff, r), badge = (await s.staff.rpc('car_badges')).rentals;
    const v = await info(ctx, token, FULL);
    eq([v.state, v.pin, v.info.miss, !!v.info.at, v.me.name], ['ok', 'ok', [], true, FULL.name]);
    let b = await load(s, r);
    eq(Object.keys(FULL).map((k) => b.customer[k]), Object.values(FULL)); eq([b.customer.phone, b.customer.kind, b.updated_at], ['081-234-5678', 'person', r.updated_at]);
    eq([await flags(s, r), (await s.staff.rpc('car_badges')).rentals], [true, badge + 1]);
    const log = b.logs.find((l) => l.what === 'ลูกค้ากรอกข้อมูลผ่านลิงก์'); eq(log.by_name, 'ลูกค้า'); ok(!JSON.stringify(b.logs).includes(FULL.id_no) && !JSON.stringify(b.logs).includes('หมู่ 1') && !JSON.stringify(b.logs).includes(FULL.license_no));
    // ร้านเปิดดูชุดเก่าอยู่ แล้วลูกค้าส่งชุดใหม่ = ยังรอตรวจ
    const seen = (await link(s, r)).info_at; await info(ctx, token, { address: '1 หมู่ 1 ต.สมมติ ใหม่' });
    for (const p_at of [seen, null, at(1)]) eq((await infoOk(s, r, p_at)).info, true, `${p_at}`);
    for (let i = 0; i < 2; i++) eq((await infoOk(s, r)).info, false);
    eq([await flags(s, r), (await s.staff.rpc('car_badges')).rentals, (await load(s, r)).logs.filter((l) => l.what === 'ตรวจข้อมูลที่ลูกค้ากรอกแล้ว').length], [false, badge, 1]);
    await info(ctx, token, {}); eq(await flags(s, r), false, 'กดส่งซ้ำโดยไม่ได้แก้ = ไม่ต้องตรวจอีก');
    await info(ctx, token, { address: '2 หมู่ 2' }); eq(await flags(s, r), true);
    eq([(await make(s, r)).state, await flags(s, r)], ['wait', false], 'ส่งสัญญาแล้ว = ตรวจแล้ว');
    eq((await info(ctx, token, { address: '2 หมู่ 2' })).contract.state, 'wait', 'ค่าเท่าเดิม สัญญาไม่เสีย');
    await photo(ctx, token, { p_what: 'license' }); eq([(await open(ctx, token)).contract.state, await flags(s, r)], ['wait', false], 'ส่งรูปเพิ่ม สัญญาไม่เสีย');
    const own = await book(s, {}, FULL), w1 = await make(s, own); eq([(await info(ctx, w1.token, {})).contract.state, await flags(s, own)], ['wait', false], 'ร้านกรอกให้และส่งสัญญาแล้ว ลูกค้ากดส่งโดยไม่ได้แก้ = ไม่ต้องตรวจ');
    eq([(await info(ctx, token, { address: '3 หมู่ 3' })).contract.state, await flags(s, r)], ['stale', true]);
    await make(s, r); const w = await open(ctx, token);
    await ctx.service.rpc('mycar_sign', { p_token: token, p_pin: '5678', p_contract: uuid(), p_key: w.contract.key, p_name: 'ก', p_sign: INK, p_online: {} });
    const done = await open(ctx, token); eq([done.contract.state, done.info, done.me, await flags(s, r)], ['signed', null, null, false]);
    await expectErr(() => info(ctx, token, { address: 'ใหม่' }), 'เซ็นสัญญาแล้ว'); await expectErr(() => photo(ctx, token), 'เซ็นสัญญาแล้ว');
    await s.staff.rpc('car_resign', { p_id: r.id, p_reason: 'ทดสอบ', p_seen: (await load(s, r)).updated_at }); eq(await flags(s, r), false, 'ข้อมูลชุดที่อยู่ในสัญญาที่เซ็นแล้ว ไม่ต้องตรวจอีก');
    eq((await load(s, r)).customer.address, '3 หมู่ 3');
  });

  test('กรอกไม่ครบ ค่าผิดรูป หรือช่องที่ห้ามแก้ = ไม่บันทึกอะไรเลย', async (ctx, s) => {
    const r = await book(s), { token } = await ask(s.staff, r);
    for (const k of Object.keys(FULL)) if (k !== 'name') { const { [k]: _, ...p } = FULL; await expectErr(() => info(ctx, token, p), 'กรอกข้อมูลให้ครบ'); }
    for (const p of [{ ...FULL, name: ' ' }, { ...FULL, id_no: '' }]) await expectErr(() => info(ctx, token, p), 'กรอกข้อมูลให้ครบ');
    for (const p of [{ ...FULL, name: { a: 1 } }, { ...FULL, address: 5 }, { ...FULL, address: 'ก'.repeat(1001) }, { ...FULL, license_day: '2026-13-45' }, { ...FULL, name: null }]) await expectErr(() => info(ctx, token, p), 'ไม่ถูกต้อง');
    for (const p of [null, []]) await expectErr(() => info(ctx, token, p), 'กรอกข้อมูลให้ครบ');
    eq([(await load(s, r)).customer.name, await flags(s, r)], ['พี่เอ', false]);
    await info(ctx, token, { ...FULL, phone: '0999999999', kind: 'company', black: true, note: 'x', id_photo: 'cust/y.jpg', deleted_at: '2020-01-01', id: uuid() });
    const c = (await load(s, r)).customer; eq([c.phone, c.kind, c.black, c.note, c.id_photo, c.id], ['081-234-5678', 'person', false, '', null, r.customer_id]);
  });

  test('ใบขับขี่: ตลอดชีพไม่ต้องมีวันหมดอายุ ; มีคนขับอื่น หรือเป็นบริษัท = ไม่ต้องใส่ ; บริษัทต้องมีผู้ลงนาม', async (ctx, s) => {
    const life = await book(s), a = await ask(s.staff, life); eq((await info(ctx, a.token, { ...FULL, license_kind: 'ตลอดชีพ', license_exp: null })).info.miss, []);
    const only = { name: 'ก', id_no: '1100000000016', address: 'ข' };
    const drv = await book(s, { drivers: [{ name: 'คนขับ', phone: '', license_no: '123' }] }), b = await ask(s.staff, drv); eq((await open(ctx, b.token)).info, { miss: ['id_no', 'address'], lic: false, at: null }); eq((await info(ctx, b.token, only)).info.miss, []);
    const com = await book(s, {}, { kind: 'company' }), c = await ask(s.staff, com); eq((await open(ctx, c.token)).info.miss, ['id_no', 'address', 'contact_name']);
    await expectErr(() => info(ctx, c.token, only), 'กรอกข้อมูลให้ครบ'); eq((await info(ctx, c.token, { ...only, contact_name: 'ค' })).info, { ...(await open(ctx, c.token)).info, miss: [], lic: false });
  });

  test('เบอร์ผิดไม่บันทึก นับครั้ง และพัก ; ลิงก์ปิด ยกเลิก คิวหมดเวลา หรือลิงก์มั่ว = ไม่บันทึก', async (ctx, s) => {
    const r = await book(s), { token } = await ask(s.staff, r);
    for (const pin of ['0000', null, '']) { const v = await info(ctx, token, FULL, pin); eq([v.pin, 'me' in v], [pin ? 'wrong' : '', false]); eq((await photo(ctx, token, { p_pin: pin })).view.pin, pin ? 'wrong' : ''); }
    for (let i = 0; i < 6; i++) await info(ctx, token, FULL, '1111');
    eq((await info(ctx, token, FULL)).pin, 'locked'); eq((await load(s, r)).customer.name, 'พี่เอ');
    eq([(await info(ctx, 'f'.repeat(32), FULL)).state, (await photo(ctx, 'f'.repeat(32))).view.state], ['none', 'none']);
    await s.staff.rpc('car_link_set', { p_id: r.id, p_what: 'close' }); eq((await info(ctx, token, FULL)).state, 'closed');
    const h = await book(s, { status: 'hold', hold_until: at(2) }), l = await ask(s.staff, h); eq((await info(ctx, l.token, FULL)).info.miss, []);
    await ctx.pg.query(`update public.car_bookings set hold_until = now() - interval '1 minute' where id = $1`, [h.id]);
    eq((await open(ctx, l.token)).info, null); await expectErr(() => info(ctx, l.token, { address: 'ใหม่' }), 'เลยเวลาเก็บคิวรถแล้ว');
    await s.staff.rpc('car_move', { p_id: h.id, p_to: 'cancelled', p: { reason: 'ทดสอบ' } }); eq([(await info(ctx, l.token, { address: 'ใหม่' })).state, (await load(s, h)).customer.address], ['cancelled', FULL.address]);
  });

  test('รูปบัตร: ตรวจก่อนไม่บันทึก บอกที่เก็บของลูกค้าคนนี้ ส่งซ้ำไม่ซ้ำ ; ส่งเพิ่มหลังร้านตรวจ = ให้ดูอีกครั้ง ; เกิน 40 รูปไม่รับ', async (ctx, s) => {
    const r = await book(s), { token } = await ask(s.staff, r), id = uuid(), p = `cust/${r.customer_id}/${id}.jpg`;
    eq(await photo(ctx, token, { p_id: id, p_save: false }), { path: p }); eq((await load(s, r)).customer.id_photo, null);
    const v = (await photo(ctx, token, { p_id: id })).view; eq([v.me.id_photo, v.me.license_photo, await flags(s, r)], [true, false, false]); ok(!JSON.stringify(v).includes('cust/'));
    for (const p_save of [false, true]) eq((await photo(ctx, token, { p_id: id, p_save })).view.state, 'ok');
    eq((await load(s, r)).logs.filter((l) => l.what === 'ลูกค้าส่งรูปบัตรผ่านลิงก์').length, 1);
    await info(ctx, token, FULL); await infoOk(s, r); eq(await flags(s, r), false);
    await photo(ctx, token, { p_what: 'license', p_ext: 'webp' }); ok((await load(s, r)).customer.license_photo.endsWith('.webp')); eq(await flags(s, r), true);
    for (const over of [{ p_what: 'x' }, { p_what: null }, { p_ext: 'svg' }, { p_ext: null }, { p_id: null }]) for (const p_save of [false, true]) await expectErr(() => photo(ctx, token, { ...over, p_save }), 'ข้อมูลรูปไม่ถูกต้อง');
    await ctx.pg.query(`insert into storage.objects (bucket_id, name) select 'car-files', 'cust/' || $1 || '/' || i || '.jpg' from generate_series(1, 40) i`, [r.customer_id]);
    await expectErr(() => photo(ctx, token, { p_save: false }), 'ส่งรูปครบจำนวนแล้ว');
  });

  test('เปลี่ยนรูปที่ร้านมีแล้ว: ก่อนส่งสัญญา = ให้ร้านดูอีกครั้ง ; สัญญารอเซ็นหรือรถออกไปแล้ว = แจ้งร้าน ; เพิ่มรูปที่ยังไม่มีได้เสมอ', async (ctx, s) => {
    const r = await book(s, {}, FULL), { token } = await ask(s.staff, r), pic = async () => (await load(s, r)).customer.id_photo;
    await photo(ctx, token); eq(await flags(s, r), false); const first = await pic();
    await photo(ctx, token); eq(await flags(s, r), true, 'ร้านกรอกให้ครบแล้ว ลูกค้าเปลี่ยนรูป'); const now = await pic(); ok(now !== first);
    await infoOk(s, r); await make(s, r);
    for (const p_save of [false, true]) await expectErr(() => photo(ctx, token, { p_save }), 'ร้านใช้รูปเดิมทำสัญญาแล้ว');
    eq([await pic(), (await photo(ctx, token, { p_id: now.split('/')[2].slice(0, 36) })).view.state], [now, 'ok'], 'ส่งรูปเดิมซ้ำไม่ถือว่าเปลี่ยน');
    await info(ctx, token, { address: 'ที่อยู่ใหม่' }); await photo(ctx, token); ok((await pic()) !== now); eq(await flags(s, r), true, 'สัญญาต้องส่งใหม่อยู่แล้ว เปลี่ยนรูปได้');
    await ctx.pg.query(`update public.car_bookings set status = 'out', out_at = now() where id = $1`, [r.id]);
    await expectErr(() => photo(ctx, token), 'ร้านใช้รูปเดิมทำสัญญาแล้ว'); await photo(ctx, token, { p_what: 'license' });
  });

  test('เลขบัตรเดียวกับลูกค้าคนอื่น: ร้านเห็น (บัญชีดำขึ้นก่อน) ลูกค้าไม่เห็น', async (ctx, s) => {
    const id_no = '1100000000024', old = uuid(), bad = uuid();
    await s.staff.rpc('car_save_customer', { p_id: bad, p: { name: 'คนติดดำ', phone: '0800000001', id_no: '1 1000 ๐0000-02-4' } }); await s.boss.rpc('car_save_customer', { p_id: bad, p: { black: true, black_reason: 'ไม่คืนรถ' } });
    await s.staff.rpc('car_save_customer', { p_id: old, p: { name: 'คนเดิม', phone: '0800000002', id_no } });
    const r = await book(s), { token } = await ask(s.staff, r), v = await info(ctx, token, { ...FULL, id_no });
    eq((await link(s, r)).twin, { id: bad, name: 'คนติดดำ', phone: '0800000001', black: true, reason: 'ไม่คืนรถ' }); ok(!JSON.stringify(v).includes('คนติดดำ'));
  });
}
