// supabase-fix-44, 45 — ร้านเช่ารถ: ลิงก์ลูกค้า /my-car (อ่านและเซ็นสัญญาออนไลน์ เบอร์ 4 ตัวท้าย แชร์ตำแหน่ง)
// ชื่อ เบอร์ ทะเบียน เลขบัตร สมมติทั้งหมด ; ฝั่งลูกค้าเรียกด้วย service_role เหมือน lib/carsLinkServer.ts
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO, createDb, loadSqlFile, eq, ok, money, expectErr, uuid } from '../run.mjs';
import { seedCars } from '../../qa/seed-cars.mjs';

const FILES = ['supabase-fix-44-cars-link.sql', 'supabase-fix-45-cars-link-page.sql'];
const H = 3600e3, DAY = 24;
const at = (h) => new Date(Date.now() + h * H).toISOString();
const INK = 'M10 10L40 90L80 20L120 80', SHOP_INK = 'M5 5L99 99L15 95L95 15';
const full = (over = {}) => ({ id_ok: true, odo: 5000, energy: 80, checks: [{ name: 'กุญแจ', ok: true }], photos: Array.from({ length: 8 }, (_, i) => ({ spot: `มุม ${i}`, path: `rent/x/${i}.jpg` })), sign: INK, ...over });
const skip = { skip: 'ทดสอบ' };
const pay = (kind, amount) => ({ id: uuid(), kind, amount, method: 'transfer' });
/** ของที่ห้ามหลุดก่อนใส่เบอร์ถูก และของที่ห้ามถึงลูกค้าเลย */
const PRIVATE = { name: 'สมหญิง ชื่อลับมาก', id_no: '1100000000077', address: '77 หมู่ 7 ตำบลลับ', email: 'lub@mail.example', license_no: '60007777', line: 'lub.line', sos_name: 'แม่ลับ' };
const INTERNAL = ['โน้ตภายในร้าน', 'บัญชีดำ', '9871230', 'เจ้าของรถลับ', 'VINLUB', 'ที่มาลับ'];

let n = 0;
async function book(s, a, z, over = {}, cusOver = {}) {
  const car = uuid(), cus = uuid();
  await s.boss.rpc('car_save_car', { p_id: car, p: { brand: 'BYD', model: 'SEALION 7', plate: `${++n}ขค ${2000 + n}`, province: 'ภูเก็ต', fuel: 'ev', vin: 'VINLUB', rates: [{ min: 1, price: 1000 }], buy_price: 9871230, owner_name: 'เจ้าของรถลับ', note: 'บัญชีดำ' } });
  await s.staff.rpc('car_save_customer', { p_id: cus, p: { ...PRIVATE, phone: '081-234-5678', ...cusOver } });
  const { pays, ...p } = over;
  const r = await s.staff.rpc('car_save_booking', { p_id: uuid(), p: { car_id: car, customer_id: cus, start_at: at(a), end_at: at(z), days: Math.max(1, Math.round((z - a) / 24)), day_price: 1000, deposit: 3000, note: 'โน้ตภายในร้าน', source: 'ที่มาลับ', ...p, ...(pays ? { pay: pays } : {}) } });
  return { ...r, cus, car };
}
const load = (s, r) => s.staff.rpc('car_booking', { p_id: r.id });
const snapOf = (r) => ({ v: 1, title: 'สัญญาเช่ารถยนต์', code: r.code, shop: { name: 'ร้านสมมติ', logo_path: '', rows: [] }, customer: { name: r.customer.name, rows: [{ label: 'เลขบัตร', value: r.customer.id_no }, { label: 'ที่อยู่', value: r.customer.address }] },
  money: { rows: [], total: r.total }, clauses: [{ title: 'ข้อตกลง', body: `ค่าเช่าวันละ ${r.day_price}` }] });
const make = async (s, r, over = {}) => { const b = await load(s, r); return s.staff.rpc('car_link_make', { p_id: r.id, p_snap: snapOf(b), p_shop: { name: ' พนักงาน หนึ่ง ', sign: SHOP_INK, cus_at: b.customer.updated_at }, p_seen: b.updated_at, ...over }); };
const save = async (s, r, p) => s.staff.rpc('car_save_booking', { p_id: r.id, p, p_seen: (await load(s, r)).updated_at });
const open = (ctx, token, pin, seen) => ctx.service.rpc('mycar_open', { p_token: token, p_pin: pin, p_seen: seen });
const sign = (ctx, token, over = {}) => ctx.service.rpc('mycar_sign', { p_token: token, p_pin: '5678', p_contract: uuid(), p_key: 'x', p_name: 'สมหญิง ผู้เซ็น', p_sign: INK, p_online: { ip: '203.0.113.9', ua: 'TestPhone/1.0' }, ...over });
const point = (ctx, token, start, lat = 7.88, lng = 98.39, acc = 12.4) => ctx.service.rpc('mycar_point', { p_token: token, p_lat: lat, p_lng: lng, p_acc: acc, p_start: start });
/** เลื่อนเวลาของใบเช่าตรงๆ (จำลองเวลาผ่านไป) */
const move = (ctx, r, set) => ctx.pg.query(`update public.car_bookings set ${set} where id = $1`, [r.id]);
const back = (ctx, r, sec) => ctx.pg.query(`update public.car_points set at = at - make_interval(secs => $2) where booking_id = $1`, [r.id, sec]);
const count = async (ctx, t, r) => (await ctx.pg.one(`select count(*)::int n from public.car_${t} where booking_id = $1`, [r.id])).n;
const link = async (s, r) => s.staff.rpc('car_link', { p_id: r.id });
const deliver = (s, r, h) => s.boss.rpc('car_move', { p_id: r.id, p_to: 'out', p: { at: at(h), info: full(), ...skip } });
const giveBack = (s, r) => s.boss.rpc('car_move', { p_id: r.id, p_to: 'done', p: { info: full({ odo: 5100 }), ...skip } });

export async function setup(ctx, s) {
  s.boss = await ctx.makeUser({ name: 'ผู้จัดการรถ', perms: { car: true, car_manage: true } });
  s.staff = await ctx.makeUser({ name: 'พนักงานรถ', perms: { car: true } });
  s.drive = await ctx.makeUser({ name: 'คนส่งรถ', perms: { car_drive: true } });
  s.other = await ctx.makeUser({ name: 'ร้านเช่าชุด', perms: { rental: true, rental_manage: true } });
  await s.boss.rpc('car_save_settings', { p: { shop_name: 'ร้านสมมติ', phone: '020000000', promptpay: '0800000000', grace_hours: 1, late_day_after: 5, staff: ['พนักงานในร้านคนลับ'], lessor_id_no: '1100000000099' } });
}

export function register(test) {
  test('ตารางตรวจผลขึ้น "ถูกต้อง" ทุกแถว ไฟล์เล็กพอให้ก๊อปวาง และเตือนเมื่อรันข้ามลำดับ', async (ctx) => {
    for (const [i, f] of FILES.entries()) {
      const rows = ctx.loadResults[f].at(-1).rows;
      eq(rows.length, [3, 1][i], f);
      for (const r of rows) eq(r['ผล'], 'ถูกต้อง', `${f} ${r['รายการ']}`);
      ok(Buffer.byteLength(await readFile(path.join(REPO, f), 'utf8')) < 16000, `${f} ใหญ่เกิน 16,000 ไบต์`);
    }
    // ฐานข้อมูลที่หยุดอยู่ก่อนไฟล์นี้ + ตารางใหม่ไม่ได้สิทธิ์อัตโนมัติ (Supabase ตั้งแต่ 30 ต.ค. 2026)
    const old = await createDb({ upTo: 'supabase-fix-42-cars-report.sql', tableGrants: 'none' });
    try {
      await expectErr(() => loadSqlFile(old, FILES[0]), 'ต้องรัน supabase-fix-43');
      await expectErr(() => loadSqlFile(old, FILES[1]), 'ต้องรัน supabase-fix-44');
      await loadSqlFile(old, 'supabase-fix-43-cars-driver.sql');
      const FNS = `select p.oid::regprocedure::text f, md5(p.prosrc) src, p.prosecdef d, has_function_privilege('authenticated', p.oid, 'EXECUTE') a, has_function_privilege('anon', p.oid, 'EXECUTE') x
        from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'car\\_%' order by 1`;
      const before = await old.pg.all(FNS);
      for (const f of FILES) for (const r of (await loadSqlFile(old, f)).at(-1).rows) eq(r['ผล'], 'ถูกต้อง', `${f} (ไม่มีสิทธิ์อัตโนมัติ)`);
      const after = await old.pg.all(FNS), had = new Set(before.map((r) => r.f));
      eq(after.filter((r) => had.has(r.f)), before, 'ฟังก์ชันเดิมของร้านเช่ารถต้องไม่ถูกแก้');
      eq(await old.service.all('select 1 from public.car_links union all select 1 from public.car_points'), [], 'เซิร์ฟเวอร์ของแอปอ่านตารางได้');
      eq(await open(old, 'f'.repeat(32)), { state: 'none' });
      await expectErr(() => old.anon.all('select 1 from public.car_points'), /permission denied/);
    } finally { await old.db.close(); }
  });

  test('สิทธิ์: mycar_* เฉพาะเซิร์ฟเวอร์ ; ลิงก์และตำแหน่งเฉพาะพนักงานร้าน ; อ่านตารางตรงไม่ได้', async (ctx, s) => {
    const r = await book(s, 5, 29), l = await make(s, r), t = { p_token: l.token };
    const all = [['mycar_open', t], ['mycar_sign', { ...t, p_pin: '5678', p_contract: uuid(), p_key: 'x', p_name: 'x', p_sign: INK, p_online: {} }], ['mycar_point', { ...t, p_lat: 1, p_lng: 1, p_acc: 1, p_start: true }], ['mycar_stop', t], ['mycar_sweep', {}], ['mycar__pin', { p_booking: r.id, p_pin: '5678' }]];
    for (const u of [ctx.anon, s.boss, s.staff, s.drive, s.other]) for (const [fn, a] of all) await expectErr(() => u.rpc(fn, a), /permission denied/, { code: '42501' });
    await expectErr(() => ctx.service.rpc('mycar__pin', { p_booking: r.id, p_pin: '5678' }), /permission denied/, { code: '42501' });
    const shop = [['car_link', { p_id: r.id }], ['car_link_make', { p_id: r.id, p_snap: {}, p_shop: {}, p_seen: at(0) }], ['car_link_set', { p_id: r.id, p_what: 'close' }], ['car_link_set', { p_id: r.id, p_what: 'forget' }], ['car_where', {}]];
    for (const [fn, a] of shop) {
      for (const u of [s.drive, s.other]) await expectErr(() => u.rpc(fn, a), 'ไม่มีสิทธิ์ใช้ร้านเช่ารถ', { code: '42501' });
      await expectErr(() => ctx.anon.rpc(fn, a), /permission denied/);
    }
    for (const f of ['car__terms', 'car__link_state', 'car__tail', 'car__can_share', 'car__my_grants', 'car__my_ok']) {
      eq((await ctx.pg.one(`select bool_or(has_function_privilege(x, p.oid, 'EXECUTE')) y from pg_proc p, unnest(array['anon', 'authenticated', 'service_role']) x where p.proname = $1`, [f])).y, false, f);
    }
    for (const tb of ['car_links', 'car_points']) {
      for (const u of [ctx.anon, s.boss, s.staff, s.drive]) {
        await expectErr(() => u.all(`select * from public.${tb}`), /permission denied/);
        await expectErr(() => u.query(`delete from public.${tb}`), /permission denied/);
      }
      ok(Array.isArray(await ctx.service.all(`select * from public.${tb}`)));
    }
    eq((await link(s, r)).open, true, 'คนที่ไม่มีสิทธิ์ปิดลิงก์ไม่ได้จริง');
  });

  test('ครบวงจร: สร้างลิงก์ → เปิด → ใส่เบอร์ → เซ็น → ส่งมอบรถได้ ; ก่อนใส่เบอร์ไม่มีข้อมูลส่วนตัวเลย', async (ctx, s) => {
    const r = await book(s, 3, 3 + 2 * DAY, { pays: [pay('rent', 500), pay('deposit_in', 1000)], extras: [{ name: 'เบาะเด็ก', amount: 200 }], drivers: [{ name: 'คนขับร่วมลับ', phone: '0890009999', license_no: '60009999' }], dest: 'จุดหมายลับ' });
    eq(await link(s, r), null, 'ยังไม่มีลิงก์');
    const l = await make(s, r);
    ok(/^[0-9a-f]{32}$/.test(l.token)); eq([l.open, l.state, l.made_by, l.seen_n, l.ready, l.locked, l.can_share, l.points], [true, 'wait', 'พนักงานรถ', 0, true, false, true, []]);
    const secrets = [...Object.values(PRIVATE), ...INTERNAL, '081-234-5678', '5678', 'คนขับร่วมลับ', '0890009999', 'จุดหมายลับ', 'ข้อตกลง', SHOP_INK, 'พนักงาน หนึ่ง', 'พนักงานในร้านคนลับ', '1100000000099', r.cus, r.car, r.id, 'rent/x', 'พนักงานรถ'];
    const quiet = (v, why) => { const raw = JSON.stringify(v); for (const w of secrets) ok(!raw.includes(w), `${why}: มี "${w}" หลุดมา`); for (const k of ['name', 'snap', 'signs', 'photos', 'sha']) ok(!(k in v), `${why}: มีช่อง ${k}`); };
    let v = await open(ctx, l.token, undefined, true);
    quiet(v, 'ยังไม่ใส่เบอร์');
    eq([v.state, v.pin, v.code, v.status, v.shop.shop_name, v.contract.state, v.contract.no], ['ok', '', r.code, 'booked', 'ร้านสมมติ', 'wait', null]);
    money(v.total, 2200); money(v.paid, 500); money(v.due, 1700); money(v.held, 1000); eq([v.car.brand, v.car.plate], ['BYD', r.car && `${n}ขค ${2000 + n}`]);
    eq(Object.keys(v.car).sort(), ['brand', 'color', 'features', 'fuel', 'gear', 'ins_class', 'ins_company', 'ins_policy', 'model', 'photos', 'plate', 'province', 'seats', 'year']);
    ok(!('staff' in v.terms) && !('lessor_id_no' in v.terms), 'ตั้งค่าภายในไม่ส่งออก');
    v = await open(ctx, l.token, '0000'); eq(v.pin, 'wrong'); quiet(v, 'เบอร์ผิด');
    const key = v.contract.key;
    v = await open(ctx, l.token, '5678');
    eq([v.pin, v.name, v.snap.clauses.length, v.snap.customer.rows[0].value, v.signs.shop, v.signs.names, v.photos], ['ok', PRIVATE.name, 1, PRIVATE.id_no, SHOP_INK, { shop: 'พนักงาน หนึ่ง' }, { in: [], out: [] }]);
    eq(v.contract.key, key);
    for (const w of INTERNAL) ok(!JSON.stringify(v).includes(w), `ของภายใน "${w}" ห้ามถึงลูกค้าแม้ใส่เบอร์ถูก`);
    // เซ็น: ตรวจเบอร์ ชื่อ ลายเซ็น และชุดสัญญาที่อ่าน
    const k = uuid(), go = (over = {}) => sign(ctx, l.token, { p_contract: k, p_key: key, ...over });
    v = await go({ p_pin: '1111' }); eq([v.pin, v.contract.state], ['wrong', 'wait']); quiet(v, 'เซ็นด้วยเบอร์ผิด');
    v = await go({ p_pin: null }); eq(v.pin, ''); quiet(v, 'เซ็นโดยไม่ใส่เบอร์');
    await expectErr(() => go({ p_name: '  ' }), 'ใส่ชื่อผู้เซ็น', { code: 'P0001' });
    for (const bad of ['', null, 'M1 1L2 2', INK + '"/><script>', `${INK}\n`, 'C'.repeat(40), 'M'.repeat(100001)]) await expectErr(() => go({ p_sign: bad }), 'เซ็นชื่อในช่องลายเซ็นก่อน', { code: 'P0001' });
    await expectErr(() => go({ p_key: 'เก่า' }), 'ร้านแก้ไขสัญญา', { code: 'CR409' });
    await expectErr(() => go({ p_key: null }), 'ร้านแก้ไขสัญญา', { code: 'CR409' });
    eq([await count(ctx, 'contracts', r), (await load(s, r)).contract_ok], [0, false], 'ยังไม่มีอะไรถูกบันทึก');
    v = await go({ p_name: '  สมหญิง ผู้เซ็น ' });
    eq([v.contract.state, v.contract.no, v.contract.key, v.pin], ['signed', 1, null, 'ok']);
    eq([v.signs.customer, v.signs.shop, v.signs.names, v.signs.online, v.sha.length], [INK, SHOP_INK, { customer: 'สมหญิง ผู้เซ็น', shop: 'พนักงาน หนึ่ง' }, { shop_at: v.signs.online.shop_at }, 64]);
    ok(!!v.signs.online.shop_at, 'ลูกค้าเห็นแค่เวลาที่ร้านเซ็น');
    ok(!('booking' in v.snap)); eq(v.snap.clauses[0].body, 'ค่าเช่าวันละ 1000');
    for (const w of [...INTERNAL, '203.0.113.9', 'TestPhone', 'พนักงานรถ']) ok(!JSON.stringify(v).includes(w), `"${w}" ห้ามถึงลูกค้าหลังเซ็น`);
    quiet(await open(ctx, l.token), 'เซ็นแล้ว ยังไม่ใส่เบอร์');
    // หลังร้าน
    let b = await load(s, r);
    eq([b.contract_ok, b.contracts.length, b.contracts[0].id, b.contracts[0].no, b.contracts[0].by_name, b.logs[0].what, b.logs[0].by_name], [true, 1, k, 1, 'ลูกค้าเซ็นผ่านลิงก์', 'sign', 'ลูกค้าเซ็นผ่านลิงก์']);
    const c = await s.staff.rpc('car_contract', { p_contract: k });
    eq([c.signs.online.ip, c.signs.online.ua, c.signs.online.shop_by, new Date(c.signs.online.shop_at).getTime() === new Date(l.made_at).getTime()], ['203.0.113.9', 'TestPhone/1.0', 'พนักงานรถ', true]);
    eq([c.snap.booking.id, c.snap.booking.note], [r.id, 'โน้ตภายในร้าน'], 'สำเนาภายในอยู่ครบสำหรับร้าน');
    eq(c.sha, (await ctx.pg.one(`select encode(sha256(convert_to(snap::text || signs::text, 'UTF8')), 'hex') h from public.car_contracts where id = $1`, [k])).h);
    eq(await ctx.pg.one('select snap, shop from public.car_links where booking_id = $1', [r.id]), { snap: null, shop: null }, 'สัญญาที่รอเซ็นถูกล้าง');
    // ส่งซ้ำ / กดจากอีกเครื่อง
    for (const id of [k, uuid()]) eq((await go({ p_contract: id })).contract.state, 'signed');
    eq([await count(ctx, 'contracts', r), (await load(s, r)).updated_at], [1, b.updated_at], 'ส่งซ้ำไม่เกิดฉบับใหม่');
    // ส่งมอบด้วยสัญญาออนไลน์ โดยคนส่งรถ ไม่ต้องข้ามขั้นตอน
    b = await s.drive.rpc('car_move', { p_id: r.id, p_to: 'out', p: { at: at(0), info: full({ rule: { grace_hours: 2 } }), pay: [pay('rent', 1700), pay('deposit_in', 2000)] } });
    eq(b.status, 'out');
    v = await open(ctx, l.token, '5678');
    eq([v.status, v.out, v.in, v.photos.out.length, v.terms.grace_hours, v.terms.late_day_after], ['out', { odo: 5000, energy: 80, damage: null }, null, 8, 2, 5]);
    money(v.due, 0);
    ok(!JSON.stringify(await open(ctx, l.token)).includes('rent/x'), 'ที่อยู่รูปไม่มีจนกว่าจะใส่เบอร์');
  });

  test('ลูกค้าใส่เบอร์: เบอร์สำรองก็ได้ เขียนเบอร์แบบไหนก็ได้ ; ผิด 8 ครั้งพัก 1 ชั่วโมง ; สร้างลิงก์อีกครั้ง = เริ่มนับใหม่', async (ctx, s) => {
    for (const [phone, phone2, pins, no] of [['+66 81 234 5678', '', ['5678'], ['1234']], ['081.234.5678', '02-111 2222', ['5678', '2222'], ['1112']], ['', '0899990001', ['0001'], ['0000']], ['(089) 999-0002 ', 'ไม่มี', ['0002'], ['9999']]]) {
      const l = await make(s, await book(s, 20, 44, {}, { phone, phone2 }));
      for (const p of pins) eq((await open(ctx, l.token, p)).pin, 'ok', `${phone} / ${phone2} → ${p}`);
      for (const p of no) eq((await open(ctx, l.token, p)).pin, 'wrong', `${phone} / ${phone2} → ${p}`);
    }
    for (const phone of ['', '-', '123', 'ไม่มีเบอร์']) await expectErr(async () => make(s, await book(s, 20, 44, {}, { phone })), 'ใส่เบอร์โทรลูกค้าก่อน', { code: 'P0001' });
    const r = await book(s, 20, 44), l = await make(s, r), pin = async (p) => (await open(ctx, l.token, p)).pin;
    const tries = async () => (await ctx.pg.one('select tries from public.car_links where booking_id = $1', [r.id])).tries;
    for (const p of [undefined, null, '']) eq(await pin(p), '');
    eq(await tries(), 0, 'เปิดเฉยๆ ไม่นับ');
    for (let i = 0; i < 7; i++) eq(await pin(`000${i}`), 'wrong');
    eq([await tries(), await pin('5678'), await tries()], [7, 'ok', 7], 'ใส่ถูกไม่ล้างตัวนับ: หน้าลูกค้าส่งเบอร์เองเป็นระยะ คนที่ได้ลิงก์ไปต้องเดาต่อไม่ได้');
    await ctx.pg.query('update public.car_links set tries = 7 where booking_id = $1', [r.id]);
    eq((await sign(ctx, l.token, { p_pin: '0000' })).pin, 'wrong', 'ผิดตอนเซ็นนับรวมด้วย');
    eq([await pin('5678'), await pin('0000'), await pin(''), await tries(), (await link(s, r)).locked], ['locked', 'locked', '', 8, true]);
    const v = await sign(ctx, l.token, { p_key: (await open(ctx, l.token)).contract.key });
    eq([v.pin, v.contract.state, 'snap' in v, await count(ctx, 'contracts', r)], ['locked', 'wait', false, 0], 'ระหว่างพักเซ็นไม่ได้แม้เบอร์ถูก');
    const ago = (m) => ctx.pg.query(`update public.car_links set tries_at = now() - make_interval(mins => $2) where booking_id = $1`, [r.id, m]);
    await ago(59); eq(await pin('5678'), 'locked');
    await ago(61); eq([await pin('0000'), await tries(), await pin('5678'), (await link(s, r)).locked], ['wrong', 1, 'ok', false], 'ครบชั่วโมงลองใหม่ได้');
    for (let i = 0; i < 8; i++) await pin('0000');
    eq(await pin('5678'), 'locked');
    const again = await make(s, r);
    eq([again.token, again.locked, await pin('5678')], [l.token, false, 'ok']);
    // แก้เบอร์ลูกค้าแล้วใช้เบอร์ใหม่ทันที
    await s.staff.rpc('car_save_customer', { p_id: r.cus, p: { phone: '0811119876' } });
    eq([await pin('9876'), await pin('5678')], ['ok', 'wrong']);
    // ร้านจดเบอร์ผิด ลูกค้าใส่เบอร์จริงจนถูกพัก: แก้เบอร์แล้วลูกค้าใช้ได้ทันที
    for (let i = 0; i < 8; i++) await pin('4321');
    eq(await pin('4321'), 'locked');
    await s.staff.rpc('car_save_customer', { p_id: r.cus, p: { phone: '0811114321' } });
    eq([await pin('4321'), (await link(s, r)).locked], ['ok', false]);
  });

  test('แก้เงื่อนไขหลังส่ง = ต้องส่งใหม่ เซ็นไม่ได้ ; แก้กลับเหมือนเดิม = เซ็นได้ ; แก้เรื่องอื่นไม่กระทบ', async (ctx, s) => {
    const r = await book(s, 30, 30 + 3 * DAY, { extras: [{ name: 'ส่งรถ', amount: 500 }], drivers: [{ name: 'มาลี', phone: '', license_no: '1' }], km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 5000 });
    const two = await book(s, 200, 230), l = await make(s, r), b0 = await load(s, r), key = (await open(ctx, l.token)).contract.key;
    const state = async () => { const a = (await link(s, r)).state, v = await open(ctx, l.token, '5678'); eq([v.contract.state, 'key' in v.contract && v.contract.key !== null, v.snap !== null], [a, a === 'wait', a === 'wait'], 'หลังร้านกับหน้าลูกค้าต้องตรงกัน'); return a; };
    eq(await state(), 'wait');
    for (const p of [{ day_price: 1000.5 }, { days: 4 }, { discount: 1 }, { extras: [] }, { extras: [{ name: 'ส่งรถ', amount: 501 }] }, { deposit: 3001 }, { km_per_day: null }, { over_km_fee: 6 }, { late_fee_hour: 0 }, { deductible: 4999 },
      { drivers: [] }, { drivers: [{ name: 'มานี', phone: '', license_no: '1' }] }, { pickup_place: 'สนามบิน' }, { return_place: 'สนามบิน' }, { dest: 'พังงา' }, { start_at: at(29) }, { end_at: at(31 + 3 * DAY) }, { car_id: two.car }, { customer_id: two.cus }]) {
      const why = JSON.stringify(p), k = Object.keys(p)[0];
      await save(s, r, p);
      eq(await state(), 'stale', why);
      await expectErr(() => sign(ctx, l.token, { p_key: key }), 'กรุณาอ่านฉบับล่าสุด', { code: 'CR409' });
      await save(s, r, { [k]: b0[k] });
      eq([await state(), (await open(ctx, l.token)).contract.key === key], ['wait', true], `แก้กลับ ${why}`);
    }
    for (const p of [{ note: 'คุยแล้ว' }, { send_by: 'น้าชัย' }, { take_by: 'น้าชัย' }, { source: 'LINE' }, { hold_until: at(10) }]) {
      await save(s, r, p); eq(await state(), 'wait', JSON.stringify(p));
    }
    await s.staff.rpc('car_pay', { p_id: r.id, p: pay('rent', 100) }); eq(await state(), 'wait', 'รับเงินเพิ่ม');
    // หน้าแก้ใบเช่าส่งค่าเดิมมาทั้งชุด: เวลาเขียนคนละโซน ตัวเลขเขียนคนละแบบ
    const zone = (iso) => new Date(Date.parse(iso) + 7 * H).toISOString().replace('Z', '+07:00');
    await save(s, r, { car_id: r.car, customer_id: r.cus, start_at: zone(b0.start_at), end_at: zone(b0.end_at), days: '3', day_price: '1000.00', discount: '0.0', deposit: 3000, extras: b0.extras, drivers: b0.drivers, km_per_day: '300', over_km_fee: '5.00', late_fee_hour: 200, deductible: '5000.00' });
    eq(await state(), 'wait', 'บันทึกค่าเดิม');
    ok((await open(ctx, l.token)).contract.key === key);
    eq((await sign(ctx, l.token, { p_key: key })).contract.state, 'signed');
  });

  test('แก้ข้อมูลลูกค้าที่พิมพ์ในสัญญาหลังส่ง = ต้องส่งใหม่ ; ไลน์หรือโน้ตไม่เกี่ยว ; เซ็นแล้วไม่กระทบ', async (ctx, s) => {
    const r = await book(s, 30, 54), l = await make(s, r), cus = (p) => s.staff.rpc('car_save_customer', { p_id: r.cus, p });
    for (const [k, p] of [['id_no', '1100000000088'], ['address', '88 ที่อยู่ใหม่'], ['name', 'สมหญิง เปลี่ยนนามสกุล'], ['license_no', '61'], ['phone2', '0899999999'], ['license_exp', '2031-01-01']]) {
      const was = (await load(s, r)).customer[k];
      await cus({ [k]: p }); eq((await link(s, r)).state, 'stale', k);
      await expectErr(async () => sign(ctx, l.token, { p_key: 'x' }), 'ร้านแก้ไขสัญญา', { code: 'CR409' });
      await cus({ [k]: was }); eq((await link(s, r)).state, 'wait', k);
    }
    await cus({ line: 'new.line', note: 'โทรตอนเย็น' }); eq((await link(s, r)).state, 'wait');
    await sign(ctx, l.token, { p_key: (await open(ctx, l.token)).contract.key });
    await cus({ address: 'ย้ายบ้านหลังเซ็น' }); eq([(await link(s, r)).state, (await load(s, r)).contract_ok], ['signed', true]);
  });

  test('สถานที่รับ-คืนที่ไม่ใช่จุดของร้าน (บ้าน/ห้องพักลูกค้า) เห็นหลังใส่เบอร์เท่านั้น', async (ctx, s) => {
    await s.boss.rpc('car_save_settings', { p: { places: ['ที่ร้าน', 'สนามบิน'] } });
    const r = await book(s, 30, 54, { pickup_place: 'โรงแรมลับ ห้อง 101', return_place: 'สนามบิน' }), l = await make(s, r);
    const see = async (pin) => { const v = await open(ctx, l.token, pin); return [v.pickup_place, v.return_place]; };
    eq([await see(), await see('0000'), await see('5678')], [[null, 'สนามบิน'], [null, 'สนามบิน'], ['โรงแรมลับ ห้อง 101', 'สนามบิน']]);
    await save(s, r, { pickup_place: '' }); eq(await see(), ['', 'สนามบิน'], 'ยังไม่กำหนด ไม่ใช่ซ่อน');
    await s.boss.rpc('car_save_settings', { p: { places: null } });
    eq(await see(), ['', null]);
  });

  test('ร้านส่งสัญญาชุดใหม่: ลิงก์เดิม ชุดเก่าที่ลูกค้าเปิดค้างใช้ไม่ได้ ; แก้หลังเซ็น = ต้องเซ็นฉบับใหม่ในลิงก์เดิม', async (ctx, s) => {
    const r = await book(s, 30, 54), l = await make(s, r), key = (await open(ctx, l.token)).contract.key;
    const l2 = await make(s, r); eq([l2.token, l2.state], [l.token, 'wait']);
    const key2 = (await open(ctx, l.token)).contract.key; ok(key2 !== key);
    await expectErr(() => sign(ctx, l.token, { p_key: key }), 'ร้านแก้ไขสัญญา', { code: 'CR409' });
    const k1 = uuid(); await sign(ctx, l.token, { p_key: key2, p_contract: k1 });
    await save(s, r, { day_price: 1200 });
    eq([(await load(s, r)).contract_ok, (await link(s, r)).state], [false, 'none']);
    let v = await open(ctx, l.token, '5678');
    eq([v.contract, v.snap, v.signs, v.sha], [{ state: 'none', no: null, at: null, key: null }, null, null, null], 'ไม่โชว์ลายเซ็นเก่าว่ายังใช้ได้');
    await expectErr(() => sign(ctx, l.token, { p_key: key2 }), 'ร้านแก้ไขสัญญา', { code: 'CR409' });
    await make(s, r); v = await open(ctx, l.token, '5678');
    eq([v.contract.state, v.snap.clauses[0].body, v.signs.customer], ['wait', 'ค่าเช่าวันละ 1200', undefined]);
    v = await sign(ctx, l.token, { p_key: v.contract.key });
    eq([v.contract.state, v.contract.no], ['signed', 2]);
    eq((await s.staff.rpc('car_contract', { p_contract: k1 })).snap.clauses[0].body, 'ค่าเช่าวันละ 1000', 'ฉบับแรกยังอยู่ครบ');
    // ขับอยู่แล้วต่อวัน → เซ็นฉบับที่ 3 ผ่านลิงก์เดิม
    await move(ctx, r, `start_at = now() - interval '2 hours'`);
    await deliver(s, r, -1); await save(s, r, { end_at: at(80), days: 4 });
    eq((await link(s, r)).state, 'none'); await make(s, r);
    eq((await sign(ctx, l.token, { p_key: (await open(ctx, l.token)).contract.key })).contract.no, 3);
  });

  test('แก้ใบเช่าหลังลูกค้าเซ็น (เช่น ต่อวัน): ลูกค้ายังเปิดฉบับที่เซ็นไว้ได้ แม้คืนรถแล้ว ; เปลี่ยนตัวผู้เช่า = ไม่เห็นของคนเดิม', async (ctx, s) => {
    const r = await book(s, 30, 54), l = await make(s, r); await sign(ctx, l.token, { p_key: (await open(ctx, l.token)).contract.key });
    eq((await open(ctx, l.token, '5678')).prev, null, 'ยังไม่แก้ = ไม่มีฉบับเดิม');
    await save(s, r, { end_at: at(78), days: 2 });
    let v = await open(ctx, l.token); eq([Object.keys(v.prev).sort(), v.prev.no], [['at', 'no'], 1], 'ก่อนใส่เบอร์รู้แค่ว่ามีฉบับเดิม');
    v = await open(ctx, l.token, '5678');
    eq([v.contract.state, v.snap, v.prev.snap.clauses[0].body, v.prev.signs.customer, 'booking' in v.prev.snap, Object.keys(v.prev.signs.online), v.prev.sha.length], ['none', null, 'ค่าเช่าวันละ 1000', INK, false, ['shop_at'], 64]);
    await make(s, r); v = await open(ctx, l.token, '5678'); eq([v.contract.state, v.prev.no, v.snap.customer.name], ['wait', 1, PRIVATE.name]);
    await move(ctx, r, `start_at = now() - interval '2 hours'`); await deliver(s, r, -1); await giveBack(s, r);
    eq((await open(ctx, l.token, '5678')).prev.no, 1);
    const x = await book(s, 200, 230), y = await book(s, 260, 284), t = await make(s, y); await sign(ctx, t.token, { p_key: (await open(ctx, t.token)).contract.key });
    await save(s, y, { customer_id: x.cus }); eq((await open(ctx, t.token, '5678')).prev, null);
  });

  test('ล็อกคิวหมดเวลาแล้ว: เซ็นไม่ได้ (รถอาจถูกจองให้คนอื่น) ; ร้านต่อเวลา = เซ็นได้', async (ctx, s) => {
    const r = await book(s, 30, 54, { status: 'hold', hold_until: at(3) }), l = await make(s, r), key = (await open(ctx, l.token)).contract.key;
    await move(ctx, r, `hold_until = now() - interval '1 minute'`);
    await expectErr(() => sign(ctx, l.token, { p_key: key }), 'เลยเวลาเก็บคิวรถ'); eq(await count(ctx, 'contracts', r), 0);
    await move(ctx, r, `hold_until = now() + interval '1 hour'`);
    eq((await sign(ctx, l.token, { p_key: key })).contract.state, 'signed');
  });

  test('ลูกค้าถูกแก้จากอีกเครื่องระหว่างร้านเซ็น: ไม่ส่งสัญญาข้อมูลเก่า', async (ctx, s) => {
    const r = await book(s, 30, 54), seen = await load(s, r);
    await s.staff.rpc('car_save_customer', { p_id: r.cus, p: { id_no: '2222222222222' } });
    eq((await load(s, r)).updated_at, seen.updated_at, 'แก้ลูกค้าไม่ขยับเวลาของใบเช่า');
    const send = (b) => s.staff.rpc('car_link_make', { p_id: r.id, p_snap: snapOf(b), p_shop: { name: 'ก', sign: SHOP_INK, cus_at: b.customer.updated_at }, p_seen: b.updated_at });
    await expectErr(() => send(seen), 'ข้อมูลลูกค้าเปลี่ยน', { code: 'CR409' }); eq(await link(s, r), null);
    eq((await send(await load(s, r))).state, 'wait');
  });

  test('ร้านแก้ตั้งค่าหลังลูกค้าเซ็น: หน้าลูกค้าและกติกาตอนส่งรถใช้ตามสัญญา ; สัญญาแบบเดิมไม่มี terms ใช้ตั้งค่า', async (ctx, s) => {
    const terms = { grace_hours: 2, late_day_after: 6, clean_fee: 400, smoke_fee: 1500, energy_fee: 7, energy_rule: 'คืนเท่าที่รับ', area: 'ภูเก็ต' }, of = (o) => Object.fromEntries(Object.keys(terms).map((k) => [k, o[k]]));
    const r = await book(s, 30, 54), old = await book(s, 30, 54), l = await make(s, r, { p_snap: { ...snapOf(await load(s, r)), terms } }), l0 = await make(s, old);
    await s.boss.rpc('car_save_settings', { p: { grace_hours: 0, late_day_after: 3, clean_fee: 999, smoke_fee: 999, energy_fee: 99, energy_rule: 'ใหม่', area: 'ใหม่' } });
    eq(of((await open(ctx, l.token)).terms), terms, 'รอเซ็น');
    for (const x of [l, l0]) await sign(ctx, x.token, { p_key: (await open(ctx, x.token)).contract.key });
    eq([of((await open(ctx, l.token)).terms), (await open(ctx, l0.token)).terms.clean_fee], [terms, 999], 'เซ็นแล้ว');
    const rule = { grace_hours: 0, late_day_after: 3 };
    for (const x of [r, old]) { await move(ctx, x, `start_at = now() - interval '2 hours'`); await s.boss.rpc('car_move', { p_id: x.id, p_to: 'out', p: { at: at(-1), info: full({ rule }), ...skip } }); }
    eq([(await load(s, r)).out_info.rule, (await load(s, old)).out_info.rule], [{ grace_hours: 2, late_day_after: 6, energy_fee: 7 }, rule]);
    eq(of((await open(ctx, l.token)).terms), terms, 'ส่งรถแล้ว');
  });

  test('คืนรถแล้วลูกค้าเห็นว่าเงินประกันไปไหน ; รอยที่จดไว้เห็นหลังใส่เบอร์เท่านั้น', async (ctx, s) => {
    const r = await book(s, -30, 5, { days: 2, pays: [pay('rent', 2000), pay('deposit_in', 3000)] }), l = await make(s, r); await deliver(s, r, -29);
    await s.boss.rpc('car_move', { p_id: r.id, p_to: 'done', p: { info: full({ odo: 5100, damage: 'ชนกับรถคุณลับ' }), charges: [{ name: 'กันชน', amount: 500 }], ...skip } });
    for (const [k, n] of [['deposit_use', 500], ['deposit_out', 2500]]) if ((await load(s, r)).payments.every((p) => p.kind !== k)) await s.staff.rpc('car_pay', { p_id: r.id, p: pay(k, n) });
    const v = await open(ctx, l.token); eq([v.total, v.paid, v.due, v.held, v.dep_used, v.dep_back].map(Number), [2500, 2500, 0, 0, 500, 2500]);
    eq([v.in.damage, JSON.stringify(v).includes('คุณลับ'), (await open(ctx, l.token, '5678')).in.damage], [null, false, 'ชนกับรถคุณลับ']);
  });

  test('ปิดลิงก์แล้วส่งสัญญาใหม่ = ลิงก์ใหม่ที่ลูกค้ายังไม่เคยเปิด', async (ctx, s) => {
    const r = await book(s, 30, 54), l = await make(s, r); await open(ctx, l.token, '', true); eq((await link(s, r)).seen_n, 1);
    eq((await make(s, r)).seen_n, 1, 'ลิงก์เดิม');
    await s.staff.rpc('car_link_set', { p_id: r.id, p_what: 'close' });
    const n2 = await make(s, r); eq([n2.token !== l.token, n2.seen_n, n2.seen_at], [true, 0, null]);
  });

  test('จองแล้วไม่มารับรถ ไม่มีใครยกเลิก: ครบ 30 วันหลังกำหนดคืน ลิงก์ปิดเอง ตำแหน่งและสัญญารอเซ็นถูกลบ', async (ctx, s) => {
    const r = await book(s, 5, 30), l = await make(s, r); await point(ctx, l.token, true);
    const set = (d) => move(ctx, r, `start_at = now() - interval '${d + 1} days', end_at = now() - interval '${d} days'`);
    await set(29); await ctx.service.rpc('mycar_sweep'); eq([(await open(ctx, l.token)).state, (await link(s, r)).over, await count(ctx, 'points', r)], ['ok', false, 1]);
    await set(31); eq([(await open(ctx, l.token)).state, (await link(s, r)).over], ['closed', true]);
    await ctx.service.rpc('mycar_sweep');
    eq([await count(ctx, 'points', r), (await ctx.pg.one('select snap from public.car_links where booking_id = $1', [r.id])).snap], [0, null]);
  });

  // ฟอร์มที่เปิดค้างอาจส่งรหัสสัญญาตัวเดิมกับฉบับใหม่ (ฉบับแรกถูกใช้รหัสนี้ไปแล้ว)
  test('เซ็นฉบับใหม่ด้วยรหัสสัญญาเดิมที่ใช้ไปแล้ว: ต้องได้ฉบับใหม่ ไม่ใช่ค้างที่ "เชื่อมต่อไม่สำเร็จ"', async (ctx, s) => {
    const r = await book(s, 30, 54), l = await make(s, r), k = uuid();
    const go = async () => sign(ctx, l.token, { p_contract: k, p_key: (await open(ctx, l.token)).contract.key });
    await go(); await save(s, r, { day_price: 1200 }); await make(s, r);
    const v = await go();
    eq([v.contract.state, v.contract.no, await count(ctx, 'contracts', r)], ['signed', 2, 2]);
  });

  test('สร้างลิงก์: ต้องมีลายเซ็นร้าน ข้อมูลล่าสุด ใบยังไม่จบ ; เซ็นที่ร้านแล้วสร้างได้เลย', async (ctx, s) => {
    const r = await book(s, 30, 54), shop = { name: 'พนักงาน', sign: SHOP_INK };
    for (const over of [{ p_shop: null }, { p_shop: {} }, { p_shop: { ...shop, name: ' ' } }, { p_shop: { ...shop, name: null } }, { p_shop: { ...shop, sign: 'M1 1' } }, { p_shop: { ...shop, sign: null } }, { p_shop: { ...shop, sign: 'M'.repeat(100001) } }, { p_snap: null }, { p_snap: [1] }]) await expectErr(() => make(s, r, over), 'เซ็นชื่อฝั่งร้านก่อนสร้างลิงก์', { code: 'P0001' });
    for (const p_seen of [new Date(Date.parse(r.updated_at) - 5).toISOString(), at(-1), null]) await expectErr(() => make(s, r, { p_seen }), 'โหลดหน้าใหม่', { code: 'CR409' });
    await expectErr(() => s.staff.rpc('car_link_make', { p_id: uuid(), p_snap: {}, p_shop: shop, p_seen: at(0) }), 'จบแล้ว');
    eq([await link(s, r), await count(ctx, 'links', r)], [null, 0]);
    // เซ็นที่ร้านแล้ว: ไม่ต้องมีลายเซ็นร้านอีก และลูกค้าเห็นฉบับที่เซ็น (ไม่มีช่องหลักฐานออนไลน์)
    await s.staff.rpc('car_sign', { p_id: r.id, p_contract: uuid(), p_snap: snapOf(await load(s, r)), p_signs: { customer: INK, shop: SHOP_INK, witness1: INK, names: { customer: 'ก', witness1: 'พยาน' } }, p_seen: (await load(s, r)).updated_at });
    const l = await make(s, r, { p_snap: null, p_shop: null });
    eq([l.state, (await load(s, r)).logs[0].what], ['signed', 'สร้างลิงก์ให้ลูกค้า']);
    const v = await open(ctx, l.token, '5678');
    eq([v.contract.state, v.contract.no, v.signs.witness1, 'online' in v.signs, 'booking' in v.snap], ['signed', 1, INK, false, false]);
    // เซ็นที่ร้านทั้งที่ส่งลิงก์รอไว้: ลูกค้ากดเซ็นซ้ำในลิงก์ไม่เกิดฉบับที่สอง
    const r2 = await book(s, 30, 54), l2 = await make(s, r2), key = (await open(ctx, l2.token)).contract.key;
    await s.staff.rpc('car_sign', { p_id: r2.id, p_contract: uuid(), p_snap: snapOf(await load(s, r2)), p_signs: { customer: INK }, p_seen: (await load(s, r2)).updated_at });
    eq([(await sign(ctx, l2.token, { p_key: key })).contract.state, await count(ctx, 'contracts', r2)], ['signed', 1]);
    // จบแล้วสร้างไม่ได้
    await s.staff.rpc('car_move', { p_id: r2.id, p_to: 'cancelled', p: { reason: 'เปลี่ยนใจ' } });
    await expectErr(() => make(s, r2), 'ใบเช่านี้จบแล้ว');
    const r3 = await book(s, -5, 20); await deliver(s, r3, -5); await giveBack(s, r3);
    await expectErr(() => make(s, r3), 'ใบเช่านี้จบแล้ว');
    // ล็อกคิวก็ส่งสัญญาให้อ่านก่อนได้
    eq((await make(s, await book(s, 40, 60, { status: 'hold', hold_until: at(5) }))).state, 'wait');
  });

  test('อายุลิงก์: ปิด เปลี่ยน ยกเลิก คืนรถแล้ว 30 วัน ; โทเคนมั่วไม่บอกอะไร', async (ctx, s) => {
    for (const t of [null, '', 'x', 'f'.repeat(32), `' or 1=1 --`]) {
      eq(await open(ctx, t, '5678', true), { state: 'none' });
      eq(await sign(ctx, t), { state: 'none' });
      eq([await point(ctx, t, true), await ctx.service.rpc('mycar_stop', { p_token: t })], [{ on: false }, { on: false }]);
    }
    const r = await book(s, 30, 54), l = await make(s, r), set = (p_what) => s.staff.rpc('car_link_set', { p_id: r.id, p_what });
    const only = async (t, state, keys) => { const v = await open(ctx, t, '5678', true); eq([v.state, Object.keys(v).sort()], [state, keys]); eq({ ...await sign(ctx, t), now: v.now }, v, 'เซ็นไม่ได้'); eq(await point(ctx, t, true), { on: false }); };
    let x = await set('close'); eq([x.open, x.token], [false, l.token]);
    await only(l.token, 'closed', ['now', 'shop', 'state']);
    const at0 = (await ctx.pg.one('select closed_at from public.car_links where booking_id = $1', [r.id])).closed_at, logs = (await load(s, r)).logs.length;
    await set('close');
    eq([(await ctx.pg.one('select closed_at from public.car_links where booking_id = $1', [r.id])).closed_at, (await load(s, r)).logs.length], [at0, logs], 'ปิดซ้ำไม่บันทึกซ้ำ');
    x = await make(s, r); ok(x.open && x.token !== l.token, 'สร้างหลังปิด = ที่อยู่ใหม่'); eq(await open(ctx, l.token), { state: 'none' });
    eq((await open(ctx, x.token)).state, 'ok');
    const y = await set('new'); ok(y.token !== x.token); eq([y.state, y.seen_n, await open(ctx, x.token)], ['wait', 0, { state: 'none' }]);
    eq((await make(s, r)).token, y.token, 'สร้างซ้ำได้ที่อยู่เดิม');
    await expectErr(() => set('ลบ'), 'คำสั่งไม่ถูกต้อง'); await expectErr(() => set(null), 'คำสั่งไม่ถูกต้อง');
    eq(await s.staff.rpc('car_link_set', { p_id: uuid(), p_what: 'new' }), null);
    // นับการเปิดดู: หน้าเดิมภายใน 10 นาทีนับครั้งเดียว ; หลังร้านเปิดดูเอง (ไม่ส่ง p_seen) ไม่นับ
    for (const seen of [false, true, true]) await open(ctx, y.token, undefined, seen);
    eq((await link(s, r)).seen_n, 1);
    await ctx.pg.query(`update public.car_links set seen_at = now() - interval '11 minutes' where booking_id = $1`, [r.id]);
    await open(ctx, y.token, undefined, true); eq((await link(s, r)).seen_n, 2);
    await s.staff.rpc('car_move', { p_id: r.id, p_to: 'cancelled', p: { reason: 'เปลี่ยนใจ' } });
    await only(y.token, 'cancelled', ['code', 'now', 'shop', 'state']);
    await set('close'); await only(y.token, 'closed', ['now', 'shop', 'state']);
    // คืนรถแล้ว: ดูได้อีก 30 วัน
    const d = await book(s, -5, 20), ld = await make(s, d);
    await deliver(s, d, -5); await giveBack(s, d);
    let v = await open(ctx, ld.token, '5678'); eq([v.state, v.status, v.in.odo, v.photos.in.length, v.share.can], ['ok', 'done', 5100, 8, false]);
    eq([(await sign(ctx, ld.token, { p_key: v.contract.key })).status, await count(ctx, 'contracts', d)], ['done', 0], 'จบแล้วเซ็นย้อนหลังไม่ได้');
    await move(ctx, d, `in_at = now() - interval '29 days'`); eq((await open(ctx, ld.token)).state, 'ok');
    await move(ctx, d, `in_at = now() - interval '31 days'`); v = await open(ctx, ld.token, '5678'); eq([v.state, 'code' in v], ['closed', false]);
  });

  test('แชร์ตำแหน่ง: ได้ตั้งแต่ 1 วันก่อนรับรถจนคืนรถ ลูกค้าต้องกดเริ่มเอง หยุดแล้วไม่รับเพิ่ม', async (ctx, s) => {
    const far = await book(s, 26, 60), lf = await make(s, far);
    eq([await point(ctx, lf.token, true), lf.can_share, (await open(ctx, lf.token)).share], [{ on: false }, false, { can: false, on: false, at: null }]);
    const hold = await book(s, 2, 60, { status: 'hold', hold_until: at(5) }); eq(await point(ctx, (await make(s, hold)).token, true), { on: false }, 'ยังไม่ยืนยันคิว');
    const r = await book(s, 5, 30), { token } = await make(s, r), share = async () => (await open(ctx, token)).share, says = async () => (await load(s, r)).logs.filter((x) => x.what.includes('แชร์ตำแหน่ง')).map((x) => x.what);
    eq([await point(ctx, token, false), await count(ctx, 'points', r)], [{ on: false }, 0], 'ยังไม่กดเริ่ม');
    let p = await point(ctx, token, true); eq([p.on, !!p.at, (await share()).on], [true, true, true]);
    eq([(await point(ctx, token, false, 7.9, 98.4)).at, await count(ctx, 'points', r)], [p.at, 1], 'ถี่กว่า 20 วินาทีไม่เก็บ');
    await back(ctx, r, 21); p = await point(ctx, token, false, 7.9, 98.4, null); eq(await count(ctx, 'points', r), 2);
    let l = await link(s, r); eq([l.points.map((x) => [x.lat, x.acc]), !!l.share_at, l.share_off], [[[7.9, 0], [7.88, 12]], true, null]);
    let w = (await s.staff.rpc('car_where')).find((x) => x.id === r.id);
    eq([w.lat, w.lng, w.on, w.name, w.status, w.code, w.car_id], [7.9, 98.4, true, PRIVATE.name, 'booked', r.code, r.car]);
    // พิกัดผิด
    await back(ctx, r, 60);
    for (const [a, o] of [[91, 0], [-90.1, 0], [0, 180.5], ['NaN', 0], [null, 0], [0, 'Infinity']]) for (const start of [true, false]) await expectErr(() => point(ctx, token, start, a, o), /violates|null value/);
    for (const acc of [-5, 'NaN', 'Infinity', 1e12]) eq((await point(ctx, token, true, 7.9, 98.4, acc)).on, true, `ความคลาดเคลื่อน ${acc}`);
    // หยุด แล้วเริ่มใหม่
    eq(await ctx.service.rpc('mycar_stop', { p_token: token }), { on: false }); await ctx.service.rpc('mycar_stop', { p_token: token });
    await back(ctx, r, 60); const n0 = await count(ctx, 'points', r);
    eq([await point(ctx, token, false), await count(ctx, 'points', r), (await share()).on], [{ on: false }, n0, false]);
    eq((await s.staff.rpc('car_where')).find((x) => x.id === r.id).on, false, 'หลังร้านเห็นจุดสุดท้าย แต่รู้ว่าหยุดแล้ว');
    eq([(await point(ctx, token, true)).on, (await share()).on], [true, true]);
    eq(await says(), ['ลูกค้ากดแชร์ตำแหน่ง', 'ลูกค้าหยุดแชร์ตำแหน่ง', 'ลูกค้ากดแชร์ตำแหน่ง'], 'บันทึกทุกครั้งที่เริ่มและหยุด ไม่บันทึกซ้ำ');
    // ระหว่างเช่า แล้วคืนรถ
    await deliver(s, r, 0); await back(ctx, r, 60); eq((await point(ctx, token, false)).on, true);
    await move(ctx, r, `start_at = now() - interval '9 days', end_at = now() - interval '2 days'`); await back(ctx, r, 60);
    eq((await point(ctx, token, false)).on, true, 'เลยกำหนดคืนแต่รถยังอยู่กับลูกค้า');
    await giveBack(s, r); await back(ctx, r, 60);
    eq([await point(ctx, token, true), await point(ctx, token, false), (await share()).can], [{ on: false }, { on: false }, false], 'คืนรถแล้วหยุดเอง');
    ok(!(await s.staff.rpc('car_where')).some((x) => x.id === r.id));
    // จองไว้แต่ไม่มารับจนเลยวันคืน
    await move(ctx, far, `start_at = now() - interval '3 days', end_at = now() - interval '1 hour'`); eq(await point(ctx, lf.token, true), { on: false });
  });

  test('ปิดลิงก์แล้วส่งตำแหน่งไม่ได้ ; เปิดลิงก์ใหม่ ลูกค้าต้องกดยอมแชร์เองอีกครั้ง', async (ctx, s) => {
    for (const how of ['new', 'close']) {
      const r = await book(s, 5, 30), a = await make(s, r);
      await point(ctx, a.token, true);
      let l = await s.staff.rpc('car_link_set', { p_id: r.id, p_what: how });
      eq([await point(ctx, a.token, true), (await s.staff.rpc('car_where')).find((x) => x.id === r.id).on], [{ on: false }, false], how);
      if (how === 'close') l = await make(s, r);
      await back(ctx, r, 60);
      eq([(await open(ctx, l.token)).share.on, await point(ctx, l.token, false)], [false, { on: false }], `${how}: ลิงก์ใหม่ต้องยังไม่แชร์`);
      eq((await point(ctx, l.token, true)).on, true);
    }
  });

  test('เก็บไม่เกิน 3,000 จุดต่อใบ ; ลบเองเมื่อจบเกิน 30 วัน ; ปุ่มลบตำแหน่งลบเฉพาะใบนั้น', async (ctx, s) => {
    const mk = async (a, z) => { const r = await book(s, a, z); const l = await make(s, r); await point(ctx, l.token, true); return { ...r, token: l.token }; };
    const [r, keep, done, gone] = [await mk(5, 30), await mk(5, 30), await mk(-5, 30), await mk(6, 30)];
    await ctx.pg.query(`insert into public.car_points (booking_id, at, lat, lng) select $1, now() - interval '1 day' + g * interval '1 second', 1, g / 100.0 from generate_series(1, 3100) g`, [r.id]);
    await back(ctx, r, 60); await point(ctx, r.token, false, 7.5, 98.5);
    ok(Math.abs(await count(ctx, 'points', r) - 3000) <= 1, 'เก็บราว 3,000 จุด'); eq([(await link(s, r)).points.length, (await link(s, r)).points[0].lat], [50, 7.5], 'จุดใหม่สุดยังอยู่'); eq(await count(ctx, 'points', keep), 1);
    await s.staff.rpc('car_link_set', { p_id: r.id, p_what: 'forget' });
    eq([await count(ctx, 'points', r), await count(ctx, 'points', keep), (await load(s, r)).logs[0].what], [0, 1, 'ลบตำแหน่งของลูกค้า']);
    ok(!(await s.staff.rpc('car_where')).some((x) => x.id === r.id));
    await deliver(s, done, -5); await giveBack(s, done); await s.staff.rpc('car_move', { p_id: gone.id, p_to: 'cancelled', p: { reason: 'x' } });
    const sweep = () => ctx.service.rpc('mycar_sweep'), left = async () => [await count(ctx, 'points', keep), await count(ctx, 'points', done), await count(ctx, 'points', gone)];
    eq([await sweep(), await left()], [0, [1, 1, 1]], 'เพิ่งจบ ยังเก็บไว้');
    await move(ctx, done, `in_at = now() - interval '29 days'`); await move(ctx, gone, `updated_at = now() - interval '31 days'`); await move(ctx, keep, `updated_at = now() - interval '90 days'`);
    eq([await sweep(), await left()], [1, [1, 1, 0]]);
    await move(ctx, done, `in_at = now() - interval '31 days'`);
    eq([await sweep(), await left(), await sweep()], [1, [1, 0, 0], 0]);
  });

  // snap มีเลขบัตรและที่อยู่ ; ฉบับที่เซ็นแล้วเป็นหลักฐาน (car_contracts) แต่ฉบับรอเซ็นของใบที่จบไปแล้วไม่มีเหตุให้เก็บ
  test('ใบจบเกิน 30 วันโดยไม่ได้เซ็นในลิงก์: สัญญาที่รอเซ็นถูกล้าง ไม่เหลือเลขบัตรค้างในตารางลิงก์', async (ctx, s) => {
    const r = await book(s, 30, 54), live = await book(s, 30, 54); await make(s, r); await make(s, live);
    await s.staff.rpc('car_move', { p_id: r.id, p_to: 'cancelled', p: { reason: 'เปลี่ยนใจ' } });
    const w = await book(s, 30, 54); await make(s, w);
    await s.staff.rpc('car_move', { p_id: w.id, p_to: 'cancelled', p: { reason: 'เปลี่ยนใจ' } });
    await s.boss.rpc('car_wipe_customer', { p_id: w.cus });
    await move(ctx, r, `updated_at = now() - interval '31 days'`); await ctx.service.rpc('mycar_sweep');
    const has = async (x) => (await ctx.pg.one('select position($2 in to_jsonb(l)::text) > 0 y from public.car_links l where booking_id = $1', [x.id, PRIVATE.id_no])).y;
    eq([await has(live), await has(r), await has(w)], [true, false, false], 'ลบเลขบัตรลูกค้า = ลบออกจากสัญญาที่ค้างทันที');
    const shop = await book(s, 30, 54); await make(s, shop);
    await s.staff.rpc('car_sign', { p_id: shop.id, p_contract: uuid(), p_snap: { t: 1 }, p_signs: { customer: INK }, p_seen: (await load(s, shop)).updated_at });
    await ctx.service.rpc('mycar_sweep'); eq(await has(shop), false, 'เซ็นที่ร้านแล้ว ไม่ต้องเก็บชุดที่รอเซ็น');
  });

  test('ของเดิมทำงานเหมือนเดิม: ใบเช่า เซ็นที่ร้าน ส่งมอบ ; พนักงานเปิดใบเช่าไม่เห็นข้อมูลลิงก์ปนมา', async (ctx, s) => {
    const a = await book(s, 5, 30), z = await book(s, 5, 30); await make(s, z);
    const [x, y] = [await load(s, a), await load(s, z)];
    eq(Object.keys(y).sort(), Object.keys(x).sort()); ok(!JSON.stringify(y).includes('snap'));
    eq([y.updated_at, y.status, y.contract_ok], [z.updated_at, 'booked', false], 'สร้างลิงก์ไม่แตะใบเช่า');
    await expectErr(() => s.staff.rpc('car_move', { p_id: z.id, p_to: 'out', p: { info: full() } }), 'ยังทำไม่ครบ: เซ็นสัญญา');
    const k = uuid(), args = { p_id: z.id, p_contract: k, p_snap: { t: 1 }, p_signs: { customer: INK }, p_seen: y.updated_at };
    const b = await s.drive.rpc('car_sign', args); eq([b.contract_ok, b.contracts[0].by_name, (await s.drive.rpc('car_sign', args)).contracts.length], [true, 'คนส่งรถ', 1]);
    eq((await s.drive.rpc('car_contract', { p_contract: k })).signs, { customer: INK });
    eq((await s.drive.rpc('car_move', { p_id: z.id, p_to: 'out', p: { info: full() } })).status, 'out');
    // ตัวจำกัดจำนวนครั้งของ API รับชื่อด่านของหน้านี้
    eq(await ctx.service.rpc('rental_rate_hit', { p_bucket: `mycar-photos:m:${'a'.repeat(32)}`, p_limit: 60, p_window_seconds: 600 }), true);
  });

  test('ข้อมูลตัวอย่างของเว็บซ้อม (tools/qa/seed-cars.mjs): ลิงก์ 4 แบบเปิดได้จริง และหน้าลูกค้าอ่านสัญญาได้ทั้งฉบับ', async (ctx) => {
    const { addDays, solidPng } = await import('../../qa/seed.mjs');
    const U = { cmgr: await ctx.makeUser({ name: 'ผู้จัดการซ้อม', perms: { car_manage: true } }), cstaff: await ctx.makeUser({ name: 'พนักงานซ้อม', perms: { car: true } }) };
    const mock = { asOwnerQuery: (q, p) => ctx.pg.query(q, p), putFile() {}, callRpc: (_, fn, a) => ctx.service.rpc(fn, a) };
    const { today } = await U.cstaff.rpc('car_boot'), { links, rentals } = await seedCars(mock, U, today, { solidPng, addDays });
    const { parseMyCar, parseCarLink, isSharing } = await import('../../../lib/carsLink.ts'), { snapParts, snapMoney } = await import('../../../components/cars/docs/contractData.ts');
    const see = {};
    for (const [k, l] of Object.entries(links)) {
      const v = see[k] = parseMyCar(await open(ctx, l.token, l.pin)).rent, raw = parseCarLink(await U.cstaff.rpc('car_link', { p_id: rentals[k] }));
      eq([l.path, v.pin, raw.state], [`/my-car/${l.token}`, 'ok', v.contract.state]);
      if (k === 'ask') { eq([v.contract.state, v.info.miss.length, v.info.lic, raw.asks, raw.info], ['none', 6, true, true, false]); continue; } // รอลูกค้ากรอกข้อมูล ยังไม่มีสัญญา
      const words = JSON.stringify([snapParts(v.snap), snapMoney(v.snap), v.snap.clauses]);
      ok(v.snap.clauses.length >= 12 && words.length > 6000 && words.includes(v.name) && !/undefined|NaN|\{\{/.test(words), `${k}: ข้อความสัญญาครบ`);
      eq(raw.points.length, k === 'back' ? 6 : 0);
      if (k === 'back') { ok(isSharing(raw)); const t = raw.points.map((p) => Date.parse(p.at)); eq([...t].sort((x, y) => y - x), t, 'ใหม่ → เก่า'); ok(t[0] - t[5] > 18 * 60e3 && t[0] - t[5] < 20 * 60e3); }
    }
    eq([see.today.contract.state, see.next.contract.state, see.back.contract.state, see.back.status, see.back.share.on, see.today.share.can, see.back.photos.out], ['wait', 'signed', 'signed', 'out', true, true, 8]);
    eq((await sign(ctx, links.today.token, { p_pin: links.today.pin, p_key: see.today.contract.key })).contract.state, 'signed');
  });

  test('รันไฟล์ซ้ำได้ ลิงก์ สัญญาที่รอเซ็น และตำแหน่งอยู่ครบ', async (ctx, s) => {
    const r = await book(s, 5, 30), l = await make(s, r); await point(ctx, l.token, true);
    const sum = () => ctx.pg.one(`select (select md5(string_agg(x::text, '|' order by booking_id)) from public.car_links x) l, (select md5(string_agg(x::text, '|' order by id)) from public.car_points x) p, (select count(*) from public.car_contracts) c, (select count(*) from public.car_logs) g`);
    const before = await sum(), key = (await open(ctx, l.token)).contract.key;
    for (const f of [...FILES, FILES[0], 'supabase-fix-48-cars-contract-fresh.sql']) for (const x of (await loadSqlFile(ctx, f)).at(-1).rows) eq(x['ผล'], 'ถูกต้อง', f);
    eq(await sum(), before);
    eq((await sign(ctx, l.token, { p_key: key })).contract.state, 'signed');
  });
}
