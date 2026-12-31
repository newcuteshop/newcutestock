// supabase-fix-53 — ชื่อบัญชีใต้ QR ในลิงก์ก่อนส่งสัญญา ; สัญญาที่ส่งแล้วใช้ชื่อในสัญญา ; ประวัติบอกว่าเอารูปบัตรออก ; ไฟล์ไม่แตะข้อมูล
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO, createDb, loadSqlFile, eq, ok, uuid } from '../run.mjs';

const FILE = 'supabase-fix-53-cars-pay-name.sql';
const at = (h) => new Date(Date.now() + h * 3600e3).toISOString();
let n = 0;
async function book(s) {
  const car = uuid(), cus = uuid();
  await s.boss.rpc('car_save_car', { p_id: car, p: { brand: 'BYD', model: 'SEALION 7', plate: `${++n}ฮฮ ${7000 + n}`, province: 'ภูเก็ต', fuel: 'ev', rates: [{ min: 1, price: 1000 }] } });
  await s.staff.rpc('car_save_customer', { p_id: cus, p: { name: 'พี่ซี', phone: '081-234-5678' } });
  return s.staff.rpc('car_save_booking', { p_id: uuid(), p: { car_id: car, customer_id: cus, start_at: at(30), end_at: at(78), days: 2, day_price: 1000, deposit: 0 } });
}
const link = (pg, r) => pg.query(`insert into public.car_links (booking_id, token) values ($1, $2) on conflict (booking_id) do nothing`, [r.id, r.id.replaceAll('-', '')]);
const terms = async (pg, r) => (await pg.one(`select public.mycar_open($1) v`, [r.id.replaceAll('-', '')])).v.terms;

export async function setup(ctx, s) {
  s.boss = await ctx.makeUser({ name: 'ผู้จัดการรถ', perms: { car: true, car_manage: true } });
  s.staff = await ctx.makeUser({ name: 'พนักงานรถ', perms: { car: true } });
}

export function register(test) {
  test('ตารางตรวจผลถูกต้อง ไฟล์เล็กพอ รันซ้ำได้ แก้ 2 ฟังก์ชัน และไม่แตะข้อมูล', async (ctx) => {
    for (const r of ctx.loadResults[FILE].at(-1).rows) eq(r['ผล'], 'ถูกต้อง', r['รายการ']);
    ok(Buffer.byteLength(await readFile(path.join(REPO, FILE), 'utf8')) < 16000);
    const old = await createDb({ upTo: 'supabase-fix-52-cars-live.sql', tableGrants: 'none' });
    try {
      const FNS = `select p.oid::regprocedure::text f, p.prosrc src, p.prosecdef d, p.proconfig::text c, p.provolatile v, p.proacl::text g from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'car\\_%' or p.proname like 'mycar\\_%') order by 1`;
      const boss = await old.makeUser({ name: 'ก', perms: { car: true, car_manage: true } });
      await book({ boss, staff: boss });
      const rows = () => old.pg.one(`select (select md5(string_agg(x::text, '|')) from public.car_bookings x) b, (select md5(string_agg(x::text, '|')) from public.car_settings x) s, (select md5(string_agg(x::text, '|')) from public.car_customers x) c, (select count(*) from public.car_logs) l`);
      const before = await old.pg.all(FNS), data = await rows();
      for (let i = 0; i < 2; i++) for (const x of (await loadSqlFile(old, FILE)).at(-1).rows) eq(x['ผล'], 'ถูกต้อง', `รอบ ${i + 1}`);
      const after = new Map((await old.pg.all(FNS)).map((f) => [f.f, f]));
      eq(after.size, before.length);
      eq(before.filter((f) => after.get(f.f).src !== f.src).map((f) => f.f.split('(')[0]), ['car_customer_docs', 'mycar_open']);
      for (const f of before) eq([after.get(f.f).d, after.get(f.f).c, after.get(f.f).v, after.get(f.f).g], [f.d, f.c, f.v, f.g], `สิทธิ์ของ ${f.f}`);
      eq(await rows(), data, 'ข้อมูลเดิมไม่ถูกแก้');
    } finally { await old.close?.(); }
  });

  test('ชื่อบัญชีใต้ QR: มาจากตั้งค่าเมื่อครบทั้งเลขและชื่อ ; สัญญาที่ส่งแล้วใช้ชื่อในสัญญา', async (ctx, s) => {
    const r = await book(s), set = (p) => s.boss.rpc('car_save_settings', { p });
    await link(ctx.pg, r);
    eq((await terms(ctx.pg, r)).pay_to, undefined, 'ร้านยังไม่ตั้งพร้อมเพย์');
    await set({ promptpay: '081-111-1111' });
    eq((await terms(ctx.pg, r)).pay_to, undefined, 'ยังไม่ใส่ชื่อบัญชี');
    await set({ promptpay_name: 'ร้าน ทดสอบ' });
    eq((await terms(ctx.pg, r)).pay_to, { id: '081-111-1111', name: 'ร้าน ทดสอบ' });
    // ส่งสัญญาไปแล้ว ร้านแก้ชื่อทีหลัง = ลูกค้ายังเห็นชื่อในสัญญาที่กำลังจะเซ็น
    await ctx.pg.query(`update public.car_links set snap = $2, terms = (select public.car__terms(b) from public.car_bookings b where b.id = $1), shop = '{"name": "ร้าน"}', made_at = now() where booking_id = $1`, [r.id, JSON.stringify({ terms: { promptpay: '081-111-1111', pay_to: { id: '081-111-1111', name: 'ชื่อในสัญญา' } } })]);
    await set({ promptpay_name: 'ชื่อใหม่' });
    const v = (await ctx.pg.one(`select public.mycar_open($1) v`, [r.id.replaceAll('-', '')])).v;
    eq([v.contract.state, v.terms.pay_to.name], ['wait', 'ชื่อในสัญญา']);
  });

  test('ประวัติรูปบัตร: เอาออกกับเพิ่มใช้คนละข้อความ', async (ctx, s) => {
    const r = await book(s), put = (p) => s.staff.rpc('car_customer_docs', { p_id: r.id, p });
    const last = async () => (await ctx.pg.one(`select what from public.car_logs where booking_id = $1 order by id desc limit 1`, [r.id])).what;
    await put({ id_photo: `cust/${r.customer_id}/${uuid()}.jpg` });
    eq(await last(), 'เพิ่มหรือแก้ข้อมูลจากบัตรลูกค้า');
    await put({ id_photo: null });
    eq(await last(), 'เอารูปบัตรลูกค้าออก');
    await put({ license_photo: null });
    eq(await last(), 'เอารูปใบขับขี่ลูกค้าออก');
    await put({ id_no: '1234567890123' });
    eq(await last(), 'เพิ่มหรือแก้ข้อมูลจากบัตรลูกค้า');
  });
}
