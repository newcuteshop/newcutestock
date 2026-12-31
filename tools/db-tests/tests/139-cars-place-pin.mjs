// supabase-fix-51 — จุดรับ-คืนรถที่ร้านปักหมุด: ลูกค้าเห็นจุดของร้านโดยไม่ต้องใส่เบอร์ บ้านลูกค้ายังต้องใส่ ; ข้อมูลสมมติทั้งหมด
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO, createDb, loadSqlFile, eq, ok, uuid } from '../run.mjs';

const FILE = 'supabase-fix-51-cars-place-pin.sql';
const at = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const pin = (name, q = '13.988952,100.618440') => `${name} https://www.google.com/maps/search/?api=1&query=${q}`.trim();
let n = 0;
async function book(s, over = {}) {
  const car = uuid(), cus = uuid();
  await s.boss.rpc('car_save_car', { p_id: car, p: { brand: 'BYD', model: 'SEALION 7', plate: `${++n}ฬฬ ${6000 + n}`, province: 'ภูเก็ต', fuel: 'ev', rates: [{ min: 1, price: 1000 }] } });
  await s.staff.rpc('car_save_customer', { p_id: cus, p: { name: 'พี่ซี', phone: '081-234-5678' } });
  return s.staff.rpc('car_save_booking', { p_id: uuid(), p: { car_id: car, customer_id: cus, start_at: at(30), end_at: at(78), days: 2, day_price: 1000, deposit: 0, ...over } });
}
/** ลิงก์ลูกค้าของใบนี้ → ที่รับ/ที่คืนที่เห็น */
async function see(pg, r, code = null) {
  await pg.query(`insert into public.car_links (booking_id, token) values ($1, $2) on conflict (booking_id) do nothing`, [r.id, r.id.replaceAll('-', '')]);
  const v = (await pg.one(`select public.mycar_open((select token from public.car_links where booking_id = $1), $2) v`, [r.id, code])).v;
  return [v.pickup_place, v.return_place];
}

export async function setup(ctx, s) {
  s.boss = await ctx.makeUser({ name: 'ผู้จัดการรถ', perms: { car: true, car_manage: true } });
  s.staff = await ctx.makeUser({ name: 'พนักงานรถ', perms: { car: true } });
}

export function register(test) {
  test('ตารางตรวจผลถูกต้อง ไฟล์เล็กพอ รันซ้ำได้ แก้เฉพาะหน้าลูกค้า และไม่แตะข้อมูลเดิม', async (ctx) => {
    for (const r of ctx.loadResults[FILE].at(-1).rows) eq(r['ผล'], 'ถูกต้อง', r['รายการ']);
    ok(Buffer.byteLength(await readFile(path.join(REPO, FILE), 'utf8')) < 16000);
    const old = await createDb({ upTo: 'supabase-fix-50-cars-video.sql', tableGrants: 'none' });
    try {
      const FNS = `select p.oid::regprocedure::text f, p.prosrc src, p.prosecdef d, p.proconfig::text c, p.provolatile v, p.proacl::text g from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'car\\_%' or p.proname like 'mycar\\_%') order by 1`;
      const boss = await old.makeUser({ name: 'ก', perms: { car: true, car_manage: true } }), s = { boss, staff: boss };
      const r = await book(s, { pickup_place: 'ที่ร้าน', return_place: 'บ้านลูกค้า' });
      const rows = () => old.pg.one(`select (select md5(string_agg(x::text, '|')) from public.car_bookings x) b, (select md5(string_agg(x::text, '|')) from public.car_settings x) s, (select count(*) from public.car_logs) g`), data = await rows(), before = await old.pg.all(FNS);
      for (let i = 0; i < 2; i++) for (const x of (await loadSqlFile(old, FILE)).at(-1).rows) eq(x['ผล'], 'ถูกต้อง', `รอบ ${i + 1}`);
      const list = await old.pg.all(FNS), after = new Map(list.map((f) => [f.f, f]));
      eq(list.length, before.length + 1, 'เพิ่มฟังก์ชันเดียว');
      eq(before.filter((f) => after.get(f.f).src !== f.src).map((f) => f.f.split('(')[0]), ['mycar_open']);
      for (const f of before) eq([after.get(f.f).d, after.get(f.f).c, after.get(f.f).v, after.get(f.f).g], [f.d, f.c, f.v, f.g], `สิทธิ์ของ ${f.f}`);
      eq(await rows(), data, 'ข้อมูลเดิมไม่ถูกแก้');
      ok(r.id);
      // รัน fix-45 ซ้ำแล้วรันไฟล์ที่ตามมาครบ = กลับมาเหมือนเดิม
      const src = list.map((f) => f.src);
      for (const f of ['supabase-fix-45-cars-link-page.sql', 'supabase-fix-47-cars-slips.sql', 'supabase-fix-48-cars-contract-fresh.sql', 'supabase-fix-49-cars-self-info.sql', 'supabase-fix-50-cars-video.sql', FILE]) await loadSqlFile(old, f);
      eq((await old.pg.all(FNS)).map((f) => f.src), src);
    } finally { await old.close?.(); }
  });

  test('ร้านปักหมุดจุดเดิม: ใบเก่าที่มีแค่ชื่อยังเห็นและได้หมุด ; บ้านลูกค้าและหมุดอื่นชื่อเดียวกันยังต้องใส่เบอร์', async (ctx, s) => {
    const set = (places) => s.boss.rpc('car_save_settings', { p: { places } }), house = pin('โรงแรมของลูกค้า', '12.5,99.9');
    const a = await book(s, { pickup_place: 'ที่ร้าน', return_place: 'สนามบิน' }), b = await book(s, { pickup_place: house, return_place: 'ที่ร้านกาแฟหน้าบ้าน' }), c = await book(s, { pickup_place: pin('', '12.5,99.9'), return_place: '' });
    await set(['ที่ร้าน', 'สนามบิน', 'โรงแรมของลูกค้า']);
    eq(await see(ctx.pg, a), ['ที่ร้าน', 'สนามบิน']);
    await set([pin('ที่ร้าน'), 'สนามบิน', 'โรงแรมของลูกค้า', pin('', '1.0,2.0')]);
    eq([await see(ctx.pg, a), await see(ctx.pg, a, '5678')], [[pin('ที่ร้าน'), 'สนามบิน'], [pin('ที่ร้าน'), 'สนามบิน']]);
    eq([await see(ctx.pg, b), await see(ctx.pg, b, '5678')], [[null, null], [house, 'ที่ร้านกาแฟหน้าบ้าน']], 'ชื่อเหมือนจุดของร้านแต่หมุดเป็นที่ของลูกค้า');
    eq([await see(ctx.pg, c), await see(ctx.pg, c, '5678')], [[null, ''], [pin('', '12.5,99.9'), '']], 'หมุดไม่มีชื่อห้ามไปตรงกับหมุดไม่มีชื่อของร้าน');
    const d = await book(s, { pickup_place: pin('ที่ร้าน'), return_place: pin('ที่ร้าน') });
    eq(await see(ctx.pg, d), [pin('ที่ร้าน'), pin('ที่ร้าน')]);
    await set(null); eq(await see(ctx.pg, a), [null, null]);
  });
}
