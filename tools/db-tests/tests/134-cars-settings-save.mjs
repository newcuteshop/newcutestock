// supabase-fix-46 — บันทึกตั้งค่าร้านเช่ารถ ; Supabase เปิด safeupdate ให้คำสั่งที่มาจากแอป:
// update/delete ที่ไม่มี where ถูกปฏิเสธ แม้อยู่ในฟังก์ชัน (PGlite ไม่มีตัวนี้ จึงตรวจจากข้อความของทุกฟังก์ชันแทน)
import { loadSqlFile, eq, ok, expectErr } from '../run.mjs';

const FILE = 'supabase-fix-46-cars-settings-save.sql';
/** คำสั่ง update/delete ที่ไม่มี where ในเนื้อฟังก์ชัน (ตัดคอมเมนต์ ข้อความในเครื่องหมายคำพูด และวงเล็บย่อยออกก่อน) */
export function noWhere(src) {
  const s = src.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/'(?:[^']|'')*'/g, "''");
  const out = [];
  for (const m of s.matchAll(/\b(?:update\s+(?!set\b)[\w."]+(?:\s+(?:as\s+)?\w+)?\s+set\b|delete\s+from\s+[\w."]+)/gi)) {
    let d = 0, j = m.index + m[0].length;
    for (; j < s.length; j++) {
      if (s[j] === '(') d++;
      else if (s[j] === ')') { if (--d < 0) break; }
      else if (s[j] === ';' && d === 0) break;
    }
    let st = s.slice(m.index, j), was;
    do { was = st; st = st.replace(/\([^()]*\)/g, ' '); } while (st !== was);
    if (!/\bwhere\b/i.test(st)) out.push(st.replace(/\s+/g, ' ').trim().slice(0, 120));
  }
  return out;
}

export async function setup(ctx, s) {
  s.boss = await ctx.makeUser({ name: 'ผู้จัดการรถ', perms: { car: true, car_manage: true } });
  s.staff = await ctx.makeUser({ name: 'พนักงานรถ', perms: { car: true } });
}

export function register(test) {
  test('ตัวตรวจจับ update/delete ที่ไม่มี where ได้จริง', async () => {
    eq(noWhere("begin update public.a set x = 1; update a set x = (select 1 from b where b.id = 1) returning x; delete from a; end").length, 3);
    eq(noWhere("update a t set x = 1 where id = 1; delete from a where (id = 2); -- update a set x = 1;\n raise exception 'update a set x = 1'; insert into a values (1) on conflict do update set x = 1; select 1 for update;"), []);
  });
  test('ทุกฟังก์ชันในระบบ: update/delete ต้องมี where', async (ctx) => {
    const rows = await ctx.pg.all("select p.proname n, p.prosrc src from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prolang in (select oid from pg_language where lanname in ('plpgsql', 'sql'))");
    ok(rows.length > 300, `อ่านฟังก์ชันได้ ${rows.length}`);
    eq(rows.flatMap((r) => noWhere(r.src).map((x) => `${r.n}: ${x}`)), []);
  });
  test('บันทึกตั้งค่า: รวมกับของเดิม ลบช่องที่ส่ง null และเรียกได้เฉพาะผู้จัดการ', async (ctx, s) => {
    await s.boss.rpc('car_save_settings', { p: { shop_name: 'ร้านสมมติ', booking_money: 1000 } });
    const r = await s.boss.rpc('car_save_settings', { p: { promptpay: '012345678901234', promptpay_name: 'ผู้รับ สมมติ', booking_money: null } });
    eq([r.shop_name, r.promptpay, r.promptpay_name, 'booking_money' in r], ['ร้านสมมติ', '012345678901234', 'ผู้รับ สมมติ', false]);
    eq((await ctx.pg.one('select count(*)::int n from public.car_settings')).n, 1);
    await expectErr(() => s.staff.rpc('car_save_settings', { p: { shop_name: 'x' } }));
    await expectErr(() => ctx.anon.rpc('car_save_settings', { p: { shop_name: 'x' } }));
    await expectErr(() => s.boss.rpc('car_save_settings', { p: [] }), 'ข้อมูลตั้งค่าไม่ถูกต้อง');
  });
  test('รันไฟล์ซ้ำได้ ค่าที่ตั้งไว้อยู่ครบ สิทธิ์เท่าเดิม', async (ctx, s) => {
    const q = "select prosecdef d, proconfig c, proacl::text a from pg_proc where oid = 'public.car_save_settings(jsonb)'::regprocedure";
    const was = await ctx.pg.one(q), data = (await ctx.pg.one('select data from public.car_settings')).data;
    for (const x of (await loadSqlFile(ctx, FILE)).at(-1).rows) eq(x['ผล'], 'ถูกต้อง');
    eq(await ctx.pg.one(q), was); eq((await ctx.pg.one('select data from public.car_settings')).data, data);
    eq(was.d, true); ok(!/anon=/.test(was.a), was.a);
    eq((await s.boss.rpc('car_save_settings', { p: { phone: '02' } })).phone, '02');
  });
}
