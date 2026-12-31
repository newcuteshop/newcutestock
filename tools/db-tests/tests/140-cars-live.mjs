// supabase-fix-52 — ลิงก์ลูกค้าอัปเดตตามตอนส่ง-รับรถ เซ็นรับรถในลิงก์ แชร์ตำแหน่ง + ลิงก์ GPS ของรถ ; ข้อมูลสมมติทั้งหมด
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO, createDb, loadSqlFile, eq, ok, expectErr, uuid } from '../run.mjs';

const FILE = 'supabase-fix-52-cars-live.sql';
const at = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const INK = 'M10 10L40 90L80 20L120 80';
let n = 0;
async function book(s, over = {}, cusOver = {}) {
  const car = uuid(), cus = uuid();
  await s.boss.rpc('car_save_car', { p_id: car, p: { brand: 'BYD', model: 'SEALION 7', plate: `${++n}ฌฌ ${7000 + n}`, province: 'ภูเก็ต', fuel: 'ev', rates: [{ min: 1, price: 1000 }] } });
  await s.staff.rpc('car_save_customer', { p_id: cus, p: { name: 'พี่ดี', phone: '081-234-5678', ...cusOver } });
  return s.staff.rpc('car_save_booking', { p_id: uuid(), p: { car_id: car, customer_id: cus, start_at: at(1), end_at: at(49), days: 2, day_price: 1000, deposit: 0, ...over } });
}
const body = (k, over = {}, side = 'out') => ({ side, view: { steps: [{ k: 'photos', t: 'ถ่ายรูปรถ', s: 'now' }], notes: ['ร่องรอยเดิม: ประตูซ้าย'], photos: [{ spot: 'หน้า', path: 'rent/a.jpg' }], ready: true, ...over }, doc: { k, title: 'รับรถ', rows: [['เลขไมล์', '1,000 กม.']] } });
const ho = (u, r, p = null, over = {}) => u.rpc('car_handover', { p_id: r.id, p, ...over });
const live = (ctx, token, pin = null, seen = false) => ctx.service.rpc('mycar_live', { p_token: token, p_pin: pin, p_seen: seen });
const take = (ctx, token, key, over = {}) => ctx.service.rpc('mycar_receive', { p_token: token, p_pin: '5678', p_key: key, p_name: 'ผู้รับ รถ', p_sign: INK, p_online: { ip: '1.2.3.4', ua: 'ทดสอบ' }, ...over });
const logs = async (s, r) => (await s.staff.rpc('car_booking', { p_id: r.id })).logs.map((l) => l.what);

export async function setup(ctx, s) {
  s.boss = await ctx.makeUser({ name: 'ผู้จัดการรถ', perms: { car: true, car_manage: true } });
  s.staff = await ctx.makeUser({ name: 'พนักงานรถ', perms: { car: true } });
  s.drive = await ctx.makeUser({ name: 'คนส่งรถ', perms: { car_drive: true } });
  s.other = await ctx.makeUser({ name: 'ร้านเช่าชุด', perms: { rental: true, rental_manage: true } });
}

export function register(test) {
  test('ตารางตรวจผลถูกต้อง ไฟล์เล็กพอ รันซ้ำได้ ไม่แก้ฟังก์ชันเดิมและไม่แตะข้อมูลเดิม', async (ctx) => {
    for (const r of ctx.loadResults[FILE].at(-1).rows) eq(r['ผล'], 'ถูกต้อง', r['รายการ']);
    ok(Buffer.byteLength(await readFile(path.join(REPO, FILE), 'utf8')) < 16000);
    const old = await createDb({ upTo: 'supabase-fix-51-cars-place-pin.sql', tableGrants: 'none' });
    try {
      const FNS = `select p.oid::regprocedure::text f, p.prosrc src, p.prosecdef d, p.proconfig::text c, p.proacl::text g from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'car\\_%' or p.proname like 'mycar\\_%') order by 1`;
      const boss = await old.makeUser({ name: 'ก', perms: { car: true, car_manage: true } }), s = { boss, staff: boss };
      await book(s);
      const rows = () => old.pg.one(`select (select md5(string_agg(x::text, '|')) from public.car_bookings x) b, (select md5(string_agg(x::text, '|')) from public.car_cars x) c, (select count(*) from public.car_logs) g`), data = await rows(), before = await old.pg.all(FNS);
      for (let i = 0; i < 2; i++) for (const x of (await loadSqlFile(old, FILE)).at(-1).rows) eq(x['ผล'], 'ถูกต้อง', `รอบ ${i + 1}`);
      const after = new Map((await old.pg.all(FNS)).map((f) => [f.f, f]));
      eq(after.size, before.length + 7, 'เพิ่ม 7 ฟังก์ชัน');
      for (const f of before) eq(after.get(f.f), f, f.f);
      eq(await rows(), data, 'ข้อมูลเดิมไม่ถูกแก้');
    } finally { await old.close?.(); await old.db?.close?.(); }
  });

  test('สิทธิ์: คนนอกและร้านอื่นใช้ไม่ได้ ; หน้าลูกค้าผ่านเซิร์ฟเวอร์เท่านั้น ; ลิงก์ GPS คนส่งรถอ่านไม่ได้', async (ctx, s) => {
    const r = await book(s);
    for (const u of [s.other, ctx.anon].filter(Boolean)) await expectErr(() => ho(u, r));
    for (const [f, a] of [['mycar_live', { p_token: 'x' }], ['mycar_receive', { p_token: 'x', p_pin: '', p_key: '', p_name: '', p_sign: '', p_online: {} }]]) await expectErr(() => s.boss.rpc(f, a));
    for (const u of [s.drive, s.other]) await expectErr(() => u.rpc('car_gps_read', { p_car: r.car_id }));
    await expectErr(() => s.staff.rpc('car_gps_save', { p_car: r.car_id, p_url: 'https://gps.example/1' }), 'ผู้จัดการ');
    const far = await book(s, { start_at: at(24 * 20), end_at: at(24 * 21) });
    await expectErr(() => ho(s.drive, far), 'ช่วงนี้');
  });

  test('ลิงก์ GPS ของรถ: ใส่ แก้ เอาออก ; ลิงก์แปลกไม่รับ ; ประวัติไม่มีตัวลิงก์', async (ctx, s) => {
    const r = await book(s), put = (u) => s.boss.rpc('car_gps_save', { p_car: r.car_id, p_url: u }), read = () => s.staff.rpc('car_gps_read', { p_car: r.car_id });
    eq(await read(), '');
    for (const u of ['javascript:alert(1)', 'https://user:pass@gps.example/', 'https://a b.example', 'gps.example', `https://gps.example/${'x'.repeat(1000)}`]) await expectErr(() => put(u), 'ไม่ถูกต้อง');
    await put(' https://gps.example/track?id=SECRET '); await put('https://gps.example/track?id=SECRET');
    eq(await read(), 'https://gps.example/track?id=SECRET');
    await put('http://1.2.3.4:8080/x'); await put('');
    eq(await read(), '');
    const l = await ctx.pg.all(`select what, data::text d from public.car_logs where car_id = $1 and what like '%GPS%' order by id`, [r.car_id]);
    eq(l.map((x) => x.what), ['ใส่ลิงก์ GPS ของรถ', 'เปลี่ยนลิงก์ GPS ของรถ', 'เอาลิงก์ GPS ของรถออก']);
    ok(!JSON.stringify(l).includes('SECRET'));
    await expectErr(() => s.boss.rpc('car_gps_save', { p_car: uuid(), p_url: 'https://gps.example' }), 'ไม่พบรถ');
  });

  test('ส่งรถ: ลูกค้าเห็นตามทุกขั้น ใส่เบอร์แล้วเห็นรายละเอียด เซ็นในลิงก์แล้วเครื่องพนักงานได้ลายเซ็น', async (ctx, s) => {
    const r = await book(s);
    eq([(await ho(s.drive, r)).link, (await ho(s.drive, r)).token], ['none', null]);
    await ho(s.drive, r, body('k1', { ready: false }));
    const a = await ho(s.drive, r, null, { p_make: true });
    eq([a.link, a.contract, a.sign, a.seen, (await ho(s.staff, r, null, { p_make: true })).token], ['open', 'none', null, null, a.token], 'สร้างครั้งเดียว');
    eq((await logs(s, r)).filter((x) => x === 'สร้างลิงก์ให้ลูกค้า').length, 1);
    const v0 = await live(ctx, a.token, null, true);
    eq([v0.pin, v0.live.side, Object.keys(v0.live.view), v0.live.doc, v0.live.key], ['', 'out', ['steps'], undefined, undefined], 'ยังไม่ใส่เบอร์เห็นแค่ขั้นตอน');
    ok((await ho(s.drive, r)).seen, 'พนักงานรู้ว่าลูกค้าเปิดอยู่');
    const v1 = await live(ctx, a.token, '5678');
    eq([v1.pin, v1.live.view.photos.length, v1.live.doc.k, v1.live.sign], ['ok', 1, undefined, null]);
    await expectErr(() => take(ctx, a.token, v1.live.key), 'เพิ่งแก้ข้อมูล'); // พนักงานยังไม่ถึงขั้นเซ็น
    await ho(s.drive, r, body('k1'));
    const v2 = await live(ctx, a.token, '5678');
    eq(v2.live.key, v1.live.key, 'ข้อความที่เซ็นไม่ได้เปลี่ยน');
    eq((await take(ctx, a.token, v2.live.key, { p_pin: '0000' })).pin, 'wrong');
    await expectErr(() => take(ctx, a.token, 'x'), 'เพิ่งแก้ข้อมูล');
    await expectErr(() => take(ctx, a.token, v2.live.key, { p_name: ' ' }), 'ใส่ชื่อ');
    await expectErr(() => take(ctx, a.token, v2.live.key, { p_sign: '<svg onload=1>aaaaaaaaaaaaaaaa' }), 'เซ็นชื่อ');
    const done = await take(ctx, a.token, v2.live.key);
    eq(done.live.sign.name, 'ผู้รับ รถ');
    eq((await take(ctx, a.token, v2.live.key, { p_name: 'คนอื่น' })).live.sign.name, 'ผู้รับ รถ', 'ส่งซ้ำไม่ทับ');
    const got = await ho(s.drive, r);
    eq([got.sign.k, got.sign.path, got.sign.name], ['k1', INK, 'ผู้รับ รถ']);
    eq((await ho(s.drive, r, null, { p_got: got.sign.at })).sign.path, null, 'มีแล้วไม่ส่งซ้ำ');
    eq((await logs(s, r)).filter((x) => x === 'ลูกค้าเซ็นรับรถในลิงก์').length, 1);
    // แก้ข้อมูลหลังเซ็น = ต้องเซ็นใหม่
    eq((await ho(s.drive, r, body('k2'))).sign, null);
    eq((await live(ctx, a.token, '5678')).live.sign, null);
    const kept = await ctx.pg.one(`select sign_doc ->> 'k' k, sign_online ->> 'ip' ip from public.car_handovers where booking_id = $1`, [r.id]);
    eq(kept, { k: 'k1', ip: '1.2.3.4' });
  });

  test('ส่งรถแล้วหน้าลูกค้าหยุดตาม ; ตอนรับคืนเป็นคนละงาน ; งานค้างเกิน 3 ชม. ไม่แสดง ; ข้อมูลผิดรูปไม่รับ', async (ctx, s) => {
    const r = await book(s), { token } = await ho(s.staff, r, body('a'), { p_make: true });
    for (const p of [{ side: 'out' }, { ...body('a'), doc: {} }, { ...body('a'), view: [] }, body('a', { big: Array.from({ length: 9000 }, (_, i) => `${i}-${uuid()}`) })]) await expectErr(() => ho(s.staff, r, p), 'ไม่ถูกต้อง');
    const v = await live(ctx, token, '5678');
    await ctx.pg.query(`update public.car_bookings set status = 'out', out_at = now(), updated_at = clock_timestamp() where id = $1`, [r.id]);
    const w = await live(ctx, token, '5678');
    eq([w.live, w.ver === v.ver], [null, false]);
    await ho(s.staff, r, body('ช้าไป')); // เครื่องเก่ายังส่งของขั้นก่อน
    eq((await live(ctx, token, '5678')).live, null);
    await expectErr(() => take(ctx, token, v.live.key), 'ปิดงานนี้ไปแล้ว');
    await ho(s.staff, r, body('b', {}, 'done'));
    const z = await live(ctx, token, '5678');
    eq(z.live.side, 'done');
    await take(ctx, token, z.live.key);
    ok((await logs(s, r)).includes('ลูกค้าเซ็นรับทราบตอนคืนรถในลิงก์'));
    await ctx.pg.query(`update public.car_handovers set at = now() - interval '4 hours' where booking_id = $1`, [r.id]);
    eq((await live(ctx, token, '5678')).live, null);
    await s.staff.rpc('car_link_set', { p_id: r.id, p_what: 'close' });
    eq([(await live(ctx, token, '5678')).state, (await ho(s.staff, r, null, { p_make: true })).link, (await ho(s.staff, r)).token], ['none', 'off', null], 'ลิงก์ที่ร้านปิดไม่เปิดให้เอง');
    eq((await live(ctx, 'ไม่มี')).state, 'none');
  });

  test('ตำแหน่ง: คนส่งรถรู้แค่ว่ามาแล้ว พนักงานร้านเห็นพิกัด ; ยังไม่ยืนยันจองหรืออีกหลายวันแชร์ไม่ได้', async (ctx, s) => {
    const r = await book(s), { token } = await ho(s.drive, r, null, { p_make: true }), st = (await s.staff.rpc('car_booking', { p_id: r.id })).status;
    if (st === 'hold') { eq((await ho(s.drive, r)).can, false); await ctx.pg.query(`update public.car_bookings set status = 'booked' where id = $1`, [r.id]); }
    eq([(await ho(s.drive, r)).can, (await ho(s.drive, r)).on], [true, false]);
    await ctx.service.rpc('mycar_point', { p_token: token, p_lat: 7.9, p_lng: 98.3, p_acc: 12, p_start: true });
    const d = await ho(s.drive, r), b = await ho(s.staff, r);
    eq([d.on, d.acc, 'lat' in d, b.lat, b.lng], [true, 12, false, 7.9, 98.3]);
    ok(Math.abs(Date.parse(d.at) - Date.parse(d.now)) < 60000);
    await ctx.service.rpc('mycar_stop', { p_token: token });
    eq((await ho(s.drive, r)).on, false);
  });

  test('สัญญา: เซ็นผ่านลิงก์แล้วเครื่องพนักงานรู้จาก ver และ contract', async (ctx, s) => {
    const r = await book(s, {}, { id_no: '1100000000016', address: '1 หมู่ 1', license_no: '60001111', license_kind: 'ส่วนบุคคล', license_exp: '2030-01-01' });
    const b = await s.staff.rpc('car_booking', { p_id: r.id }), was = await ho(s.staff, r);
    eq(was.ver, b.updated_at, 'รูปแบบเวลาเดียวกับใบเช่า');
    const l = await s.staff.rpc('car_link_make', { p_id: r.id, p_snap: { title: 'สัญญา', seen: b.seen, clauses: [] }, p_shop: { name: 'ก', sign: INK, cus_at: b.customer.updated_at }, p_seen: b.updated_at });
    eq((await ho(s.staff, r)).contract, 'wait');
    const open = await ctx.service.rpc('mycar_open', { p_token: l.token, p_pin: '5678', p_seen: false });
    await ctx.service.rpc('mycar_sign', { p_token: l.token, p_pin: '5678', p_contract: uuid(), p_key: open.contract.key, p_name: 'พี่ดี', p_sign: INK, p_online: {} });
    const now = await ho(s.staff, r);
    eq([now.contract, now.ver === was.ver], ['signed', false]);
  });

  test('ย้อนสถานะ = งานบนลิงก์จบ เซ็นย้อนหลังไม่ได้ ; k บอกว่าลูกค้าเห็นของเครื่องไหน ; ข้อความเปลี่ยนแม้ k เดิม ลายเซ็นใช้ไม่ได้', async (ctx, s) => {
    const r = await book(s), { token } = await ho(s.staff, r, body('a:0|1'), { p_make: true }), set = (status) => ctx.pg.query(`update public.car_bookings set status = $2, out_at = case when $2 = 'out' then now() end where id = $1`, [r.id, status]);
    eq((await ho(s.drive, r)).k, 'a:0|1');
    const v = await live(ctx, token, '5678');
    await take(ctx, token, v.live.key);
    ok((await ho(s.staff, r)).sign);
    await ctx.pg.query(`update public.car_bookings set status = 'hold' where id = $1`, [r.id]);
    ok((await live(ctx, token)).live, 'ล็อกคิว ↔ จองแล้ว เป็นงานเดิม');
    await set('out'); await set('booked');
    eq([(await live(ctx, token, '5678')).live, (await ho(s.staff, r)).k], [null, null]);
    await expectErr(() => take(ctx, token, v.live.key), 'ปิดงานนี้ไปแล้ว');
    eq((await ctx.pg.one(`select sign from public.car_handovers where booking_id = $1`, [r.id])).sign, INK, 'หลักฐานเดิมยังอยู่');
    const b = body('a:0|1'); b.doc.lines = ['ข้อความใหม่'];
    eq((await ho(s.staff, r, b)).sign, null);
    eq((await live(ctx, token, '5678')).live.sign, null);
    const p = body('z'); p.view.steps[0].d = 'ยังค้าง ฿500';
    await ho(s.staff, r, p);
    eq([JSON.stringify(await live(ctx, token)).includes('฿500'), JSON.stringify(await live(ctx, token, '5678')).includes('฿500')], [false, true], 'ยอดเงินเห็นหลังใส่เบอร์');
  });
}
