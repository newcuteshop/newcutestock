// supabase-fix-48 — สัญญาเป็นข้อมูลล่าสุดเสมอ + เปิดให้เซ็นใหม่ได้เอง ; ชื่อ เบอร์ ทะเบียน เลขบัตร สมมติทั้งหมด
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO, createDb, loadSqlFile, eq, ok, expectErr, uuid } from '../run.mjs';

const FILE = 'supabase-fix-48-cars-contract-fresh.sql';
const at = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const INK = 'M10 10L40 90L80 20L120 80';
let n = 0;
async function book(s, over = {}) {
  const car = uuid(), cus = uuid();
  await s.boss.rpc('car_save_car', { p_id: car, p: { brand: 'BYD', model: 'SEALION 7', plate: `${++n}ชช ${4000 + n}`, province: 'ภูเก็ต', fuel: 'ev', vin: 'V1', rates: [{ min: 1, price: 1000 }], buy_price: 987654 } });
  await s.staff.rpc('car_save_customer', { p_id: cus, p: { name: 'ลูกค้า สมมติ', phone: '081-234-5678', id_no: '1100000000016', address: 'ก' } });
  return s.staff.rpc('car_save_booking', { p_id: uuid(), p: { car_id: car, customer_id: cus, start_at: at(48), end_at: at(96), days: 2, day_price: 1000, deposit: 3000, ...over } });
}
const load = (s, r) => s.staff.rpc('car_booking', { p_id: r.id });
const snap = (r, over = {}) => ({ title: 'สัญญา', seen: r.seen, ...over });
const make = (s, r, over = {}) => s.staff.rpc('car_link_make', { p_id: r.id, p_snap: snap(r), p_shop: { name: 'ก', sign: INK, cus_at: r.customer.updated_at }, p_seen: r.updated_at, ...over });
const sign = (u, r, over = {}) => u.rpc('car_sign', { p_id: r.id, p_contract: uuid(), p_snap: snap(r), p_signs: { customer: INK, shop: INK, names: { customer: 'ก', shop: 'ข' } }, p_seen: r.updated_at, ...over });
const resign = (u, r, over = {}) => u.rpc('car_resign', { p_id: r.id, p_reason: 'ข้อมูลรถผิด', p_seen: r.updated_at, ...over });
const open = (ctx, token) => ctx.service.rpc('mycar_open', { p_token: token, p_pin: '5678', p_seen: false });
const put = { car: (s, r, p) => s.boss.rpc('car_save_car', { p_id: r.car_id, p }), shop: (s, r, p) => s.boss.rpc('car_save_settings', { p }), cus: (s, r, p) => s.staff.rpc('car_save_customer', { p_id: r.customer_id, p }) };

export async function setup(ctx, s) {
  s.boss = await ctx.makeUser({ name: 'ผู้จัดการรถ', perms: { car: true, car_manage: true } });
  s.staff = await ctx.makeUser({ name: 'พนักงานรถ', perms: { car: true } });
  s.drive = await ctx.makeUser({ name: 'คนส่งรถ', perms: { car_drive: true } });
  s.other = await ctx.makeUser({ name: 'ร้านเช่าชุด', perms: { rental: true, rental_manage: true } });
  await s.boss.rpc('car_save_settings', { p: { lessor_name: 'ผู้ให้เช่า สมมติ', lessor_id_no: '1100000000008', lessor_address: 'ก', phone: '020000000', sign_name: 'ลายเซ็นลับ', sign_ink: INK } });
}

export function register(test) {
  test('ตารางตรวจผลถูกต้อง ไฟล์เล็กพอ รันซ้ำได้ แก้ฟังก์ชันเดิมเฉพาะที่บอก และไม่แตะข้อมูล', async (ctx) => {
    for (const r of ctx.loadResults[FILE].at(-1).rows) eq(r['ผล'], 'ถูกต้อง', r['รายการ']);
    ok(Buffer.byteLength(await readFile(path.join(REPO, FILE), 'utf8')) < 16000);
    const old = await createDb({ upTo: 'supabase-fix-46-cars-settings-save.sql', tableGrants: 'none' });
    try {
      await expectErr(() => loadSqlFile(old, FILE), 'ต้องรัน supabase-fix-47');
      await loadSqlFile(old, 'supabase-fix-47-cars-slips.sql');
      const FNS = `select p.oid::regprocedure::text f, p.prosrc src, p.prosecdef d, p.proconfig::text c, p.provolatile v, has_function_privilege('authenticated', p.oid, 'EXECUTE') a, has_function_privilege('anon', p.oid, 'EXECUTE') x, has_function_privilege('service_role', p.oid, 'EXECUTE') z
        from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'car\\_%' or p.proname like 'mycar\\_%') order by 1`;
      const before = await old.pg.all(FNS);
      const boss = await old.makeUser({ name: 'ก', perms: { car: true, car_manage: true } }), s = { boss, staff: boss }, r = await book(s); // สัญญาที่ส่งไว้ก่อนรันไฟล์
      const l = await make(s, r), rows = () => old.pg.one(`select (select md5(string_agg(x::text, '|')) from public.car_bookings x) b, (select md5(string_agg(x::text, '|')) from public.car_links x) l, (select count(*) from public.car_logs) g`), data = await rows();
      for (let i = 0; i < 2; i++) for (const x of (await loadSqlFile(old, FILE)).at(-1).rows) eq(x['ผล'], 'ถูกต้อง', `รอบ ${i + 1}`);
      const after = new Map((await old.pg.all(FNS)).map((f) => [f.f, f])), changed = before.filter((f) => JSON.stringify(after.get(f.f)) !== JSON.stringify(f)).map((f) => f.f.split('(')[0]);
      eq(changed, ['car__terms', 'car_booking', 'car_customer_docs', 'car_link_make', 'car_sign']);
      for (const f of before) eq([after.get(f.f).d, after.get(f.f).c, after.get(f.f).v, after.get(f.f).a, after.get(f.f).x, after.get(f.f).z], [f.d, f.c, f.v, f.a, f.x, f.z], `สิทธิ์ของ ${f.f}`);
      eq(await rows(), data, 'ข้อมูลเดิมไม่ถูกแก้');
      eq((await open(old, l.token)).contract.state, 'stale', 'ฉบับที่รอเซ็นก่อนรัน = ส่งใหม่ 1 ครั้ง');
      eq((await make(s, await load(s, r))).state, 'wait');
    } finally { await old.close?.(); }
  });

  test('ใบเช่ามาพร้อมข้อมูลรถและร้านล่าสุด ตรงกับ car_boot ; ไม่มีลายเซ็นร้าน ราคาซื้อ หรือของรถคันอื่น', async (ctx, s) => {
    const r = await book(s), boot = await s.drive.rpc('car_boot'), car = boot.cars.find((c) => c.id === r.car_id);
    for (const [k, v] of Object.entries(r.who.car)) eq(v, car[k], `รถ ${k}`);
    const { sign_name, sign_ink, ...shop } = boot.settings;
    eq(r.who.shop, shop); eq([sign_name, 'sign_name' in r.who.shop, JSON.stringify(r.who).includes('987654')], ['ลายเซ็นลับ', false, false]);
    ok(/^[0-9a-f]{32}-[0-9a-f]{32}\.[0-9a-f]{32}$/.test(r.seen)); eq([(await load(s, r)).seen, r.sign_old], [r.seen, false]);
  });

  test('แก้รถ ร้าน หรือลูกค้าหลังเปิดหน้า: ส่งและเซ็นด้วยข้อมูลเก่าไม่ได้ ; อ่านใหม่แล้วได้ ; หน้าจอรุ่นก่อน (ไม่มีรหัส) ทำงานเดิม', async (ctx, s) => {
    for (const [w, p] of [['car', { plate: '9ฮฮ 9999' }], ['car', { vin: 'V2' }], ['car', { tax_due: '2027-05-05' }], ['shop', { lessor_address: 'ที่ใหม่' }], ['shop', { grace_hours: 3 }], ['cus', { license_no: '5' }], ['cus', { phone2: '0899999999' }]]) {
      const r = await book(s), what = `${w} ${Object.keys(p)}`;
      await put[w](s, r, p);
      const now = await load(s, r); eq(now.updated_at, r.updated_at, 'เวลาแก้ใบเช่าไม่เปลี่ยน จึงต้องมีรหัส');
      ok(now.seen !== r.seen, what);
      await expectErr(() => make(s, r, { p_shop: { name: 'ก', sign: INK, cus_at: now.customer.updated_at } }), 'อ่านสัญญาฉบับล่าสุดก่อน', { code: 'CR409' });
      await expectErr(() => sign(s.staff, r), 'อ่านสัญญาฉบับล่าสุดก่อน', { code: 'CR409' });
      eq([(await make(s, now)).state, (await sign(s.staff, await load(s, r))).contract_ok], ['wait', true], what);
      const old = await book(s); await put.car(s, old, { color: 'แดง' });
      eq((await sign(s.staff, old, { p_snap: { title: 'รุ่นก่อน' } })).contract_ok, true);
    }
    const r = await book(s); await put.car(s, r, { note: 'โน้ตภายใน', features: 'ก' }); await put.shop(s, r, { sign_name: 'ชื่อใหม่' });
    eq((await sign(s.staff, r)).contract_ok, true, 'แก้สิ่งที่ไม่อยู่ในสัญญา = ไม่ต้องอ่านใหม่');
  });

  test('ส่งสัญญาแล้วแก้รถหรือผู้ให้เช่า: ลูกค้าเซ็นฉบับเดิมไม่ได้ ; แก้ไมล์ วันหมดอายุภาษี หรือกติกาอื่น = ยังเซ็นได้', async (ctx, s) => {
    const customer = async (l) => { const v = await open(ctx, l.token); return { state: v.contract.state, sign: () => ctx.service.rpc('mycar_sign', { p_token: l.token, p_pin: '5678', p_contract: uuid(), p_key: v.contract.key, p_name: 'ก', p_sign: INK, p_online: {} }) }; };
    for (const [w, p] of [['cus', { phone: '081-999-5678' }], ['cus', { license_exp: '2031-01-01' }], ['car', { plate: '8ฮฮ 8888' }], ['car', { ins_policy: 'P2' }], ['shop', { lessor_id_no: '1100000000024' }], ['shop', { phone: '021111111' }]]) {
      const r = await book(s), l = await make(s, r), seen = await customer(l); eq(seen.state, 'wait');
      await put[w](s, r, p);
      await expectErr(seen.sign, 'ร้านแก้ไขสัญญา', { code: 'CR409' });
      eq([(await customer(l)).state, (await s.staff.rpc('car_link', { p_id: r.id })).state], ['stale', 'stale'], `${w} ${Object.keys(p)}`);
      const again = await customer(await make(s, await load(s, r))); await again.sign();
      const done = await load(s, r); eq([done.contract_ok, done.sign_old], [true, false]);
    }
    const r = await book(s), l = await make(s, r), v = await customer(l);
    await put.car(s, r, { odo: 777, tax_due: '2027-06-06', color: '' }); await put.shop(s, r, { hold_hours: 9 });
    await v.sign(); eq((await load(s, r)).contract_ok, true);
    // หลังเซ็น: เปลี่ยนเบอร์ ใบขับขี่ หรือที่คืนรถเป็นเรื่องปกติ ไม่ขึ้นว่าสัญญาเป็นข้อมูลเดิม
    await put.cus(s, r, { phone: '081-777-5678', license_exp: '2032-01-01' }); const b = await load(s, r);
    await s.staff.rpc('car_save_booking', { p_id: r.id, p: { return_place: 'สนามบิน' }, p_seen: b.updated_at }); const after = await load(s, r); eq([after.return_place, after.contract_ok, after.sign_old], ['สนามบิน', true, false]);
    await put.cus(s, r, { name: 'ชื่อใหม่ สมมติ' }); eq((await load(s, r)).sign_old, true);
  });

  test('ส่งลิงก์แล้วมาเซ็นที่ร้าน จากนั้นเปิดให้เซ็นใหม่: ฉบับที่ค้างในลิงก์ต้องไม่กลับมาให้เซ็น', async (ctx, s) => {
    const r = await book(s), l = await make(s, r), key = (await open(ctx, l.token)).contract.key, other = await book(s), l2 = await make(s, other);
    const done = await sign(s.staff, await load(s, r)); eq(done.contract_ok, true);
    await put.car(s, r, { tax_due: '2027-07-07' }); await resign(s.staff, await load(s, r));
    eq([(await s.staff.rpc('car_link', { p_id: r.id })).state, (await open(ctx, l.token)).contract.state], ['none', 'none']);
    await expectErr(() => ctx.service.rpc('mycar_sign', { p_token: l.token, p_pin: '5678', p_contract: uuid(), p_key: key, p_name: 'ก', p_sign: INK, p_online: {} }), /./);
    eq([(await load(s, r)).contract_ok, (await open(ctx, l2.token)).contract.state], [false, 'wait'], 'ลิงก์ของใบอื่นไม่ถูกแตะ');
  });

  test('คนส่งรถเติมเบอร์โทร ผู้ลงนาม และวันออกใบขับขี่ได้ตอนส่งรถ ; ชื่อและโน้ตแก้ไม่ได้', async (ctx, s) => {
    const r = await book(s, { start_at: at(1), end_at: at(25), send_by: 'คนส่งรถ' });
    const c = (await s.drive.rpc('car_customer_docs', { p_id: r.id, p: { phone: '0811112222', contact_name: 'ผู้ลงนาม สมมติ', license_day: '2020-01-01', name: 'แก้ชื่อ', note: 'x', black: true } })).customer;
    eq([c.phone, c.contact_name, c.license_day, c.name, !!c.black], ['0811112222', 'ผู้ลงนาม สมมติ', '2020-01-01', 'ลูกค้า สมมติ', false]);
  });

  test('แก้ข้อมูลหลังเซ็น: ใบเช่าบอกว่าสัญญาเป็นข้อมูลเดิม สัญญาที่เซ็นไม่เปลี่ยน ; ส่งรถและคืนรถไม่ทำให้ขึ้นผิด', async (ctx, s) => {
    const r = await book(s), done = await sign(s.staff, r), kept = () => ctx.pg.all('select x::text t from public.car_contracts x where booking_id = $1', [r.id]), before = await kept();
    eq(done.sign_old, false); await put.car(s, r, { odo: 9000 }); eq((await load(s, r)).sign_old, false);
    const info = { id_ok: true, odo: 9000, energy: 80, checks: [{ name: 'ก', ok: true }], photos: Array.from({ length: 8 }, (_, i) => ({ spot: `${i}`, path: `rent/x/${i}.jpg` })), sign: INK };
    const out = await s.boss.rpc('car_move', { p_id: r.id, p_to: 'out', p: { info, skip: 'ทดสอบ' } }); eq([out.status, out.contract_ok, out.sign_old], ['out', true, false]);
    await put.car(s, r, { plate: '7ฮฮ 7777' });
    eq([(await load(s, r)).sign_old, (await load(s, r)).contract_ok], [true, true]); eq(await kept(), before);
    const b = await book(s); await sign(s.staff, b, { p_snap: { title: 'รุ่นก่อน' } }); await put.car(s, b, { plate: '6ฮฮ 6666' }); eq((await load(s, b)).sign_old, false, 'สัญญารุ่นก่อนไม่มีรหัส = ไม่เตือน');
  });

  test('เปิดให้เซ็นใหม่: ต้องมีเหตุผล ใบยังไม่จบ ข้อมูลล่าสุด ; ฉบับเดิมอยู่ครบ ; ส่งซ้ำไม่จดซ้ำ ; เซ็นฉบับที่ 2 ได้', async (ctx, s) => {
    const r = await sign(s.staff, await book(s)), logs = async () => (await load(s, r)).logs.filter((l) => l.what === 'ให้ลูกค้าเซ็นสัญญาใหม่').length;
    for (const u of [s.drive, s.other, ctx.anon]) await expectErr(() => resign(u, r), /ไม่มีสิทธิ์|permission denied/);
    await expectErr(() => resign(s.staff, r, { p_reason: '  ' }), 'ใส่เหตุผล');
    await expectErr(() => resign(s.staff, r, { p_seen: at(-1) }), 'โหลดหน้าใหม่', { code: 'CR409' });
    await expectErr(() => resign(s.staff, r, { p_id: uuid() }), 'จบแล้ว');
    const next = await resign(s.staff, r); eq([next.contract_ok, next.contracts.length, await logs()], [false, 1, 1]);
    eq([(await resign(s.staff, r)).contract_ok, await logs()], [false, 1], 'กดซ้ำ');
    const l = await make(s, next); eq(l.state, 'wait');
    const two = await sign(s.staff, await load(s, r)); eq([two.contract_ok, two.contracts.map((c) => c.no)], [true, [2, 1]]);
    await s.boss.rpc('car_move', { p_id: r.id, p_to: 'cancelled', p: { reason: 'ก' } }); await expectErr(async () => resign(s.staff, await load(s, r)), 'จบแล้ว');
  });
}
