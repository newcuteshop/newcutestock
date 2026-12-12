// ผลตรวจบัคทั้งแอป 11/12/2569 กลุ่ม app — supabase-fix-27-grants.sql (สิทธิ์ตารางหลักสำหรับติดตั้งใหม่)
//   (ก) ตารางตรวจผลท้ายไฟล์ "ถูกต้อง" ทุกแถว และจับของผิดได้จริง (สิทธิ์เขียนตรงค้าง)
//   (ข) ฐานแบบระบบจริง (Supabase ก่อน 30 ต.ค. 2026 = ให้สิทธิ์ตารางอัตโนมัติ): รันซ้ำ 2 รอบ สิทธิ์ทุกตาราง/คอลัมน์ไม่เปลี่ยนสักตัว
//       ข้อมูลไม่เปลี่ยน — พิสูจน์ว่ารันบนระบบจริงไม่มีผลอะไร
//   (ค) ติดตั้งใหม่บน Supabase ปัจจุบัน (ไม่ให้สิทธิ์ตารางอัตโนมัติ): ก่อน fix-27 อ่านโปรไฟล์/หมวดหมู่/ยอดขายไม่ได้
//       หลัง fix-27 แอปใช้งานได้ แต่ยังเขียนตรงไม่ได้เหมือนเดิม ; service_role ที่ไม่ได้สิทธิ์อัตโนมัติก็ได้ครบ
//   (ง) ยังไม่ได้รัน fix-01 / ตารางยังไม่เปิด RLS → หยุดพร้อมข้อความไทย ไม่ให้สิทธิ์อะไรเลย
//   (จ) อ่านตัวไฟล์: มีแต่ GRANT (ไม่มี REVOKE / DROP / ALTER / CREATE / INSERT / UPDATE / DELETE) และให้เฉพาะสิทธิ์ที่ระบบจริงมีอยู่แล้ว
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid, REPO } from '../run.mjs';

const FIX = 'supabase-fix-27-grants.sql';
const BEFORE = 'supabase-fix-26-wedding.sql';
const CORE = ['user_profiles', 'categories', 'sales', 'sale_items', 'stock_movements', 'sale_counters'];

// แยกไฟล์ SQL เป็นโค้ดล้วน: ตัดหมายเหตุ (--) , ข้อความในเครื่องหมาย '...' เหลือ '' , ก้อน $$...$$ เหลือ $$ (เก็บเนื้อในไว้ใน blocks)
function splitSql(text) {
  let code = '';
  const blocks = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith('--', i)) {
      const nl = text.indexOf('\n', i);
      i = nl < 0 ? text.length : nl;
    } else if (text[i] === "'") {
      let j = i + 1;
      while (j < text.length && !(text[j] === "'" && text[j + 1] !== "'")) j += text[j] === "'" ? 2 : 1;
      code += "''";
      i = j + 1;
    } else if (text.startsWith('$$', i)) {
      const end = text.indexOf('$$', i + 2);
      blocks.push(text.slice(i + 2, end));
      code += '$$';
      i = end + 2;
    } else {
      code += text[i];
      i += 1;
    }
  }
  return { code, blocks };
}

function checkRows(res) {
  return res[res.length - 1].rows;
}

function badRows(rows) {
  return rows.filter((r) => !String(r['ผล']).startsWith('ถูกต้อง')).map((r) => `${r['ลำดับ']}=${r['ผล']}`);
}

// สิทธิ์ทั้งหมดของ schema public (ตาราง + คอลัมน์) — เทียบแบบตรงทุกตัวอักษร
async function aclSnapshot(ctx) {
  const t = await ctx.pg.all(`select c.relname, coalesce(c.relacl::text, '') as acl, c.relrowsecurity as rls
                                from pg_class as c
                               where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
                               order by 1`);
  const col = await ctx.pg.all(`select c.relname, a.attname, a.attacl::text as acl
                                  from pg_attribute as a
                                  join pg_class as c on c.oid = a.attrelid
                                 where c.relnamespace = 'public'::regnamespace and a.attacl is not null
                                 order by 1, 2`);
  const pol = await ctx.pg.all(`select tablename, policyname, cmd, roles::text as roles, qual, with_check
                                  from pg_policies where schemaname = 'public' order by 1, 2`);
  return { t, col, pol };
}

// ข้อมูลในตารางหลัก (ลายนิ้วมือทั้งตาราง) + จำนวนแถวทุกตาราง
async function dataSnapshot(ctx) {
  const out = {};
  for (const t of CORE) {
    out[t] = (await ctx.pg.one(`select count(*)::int as n, coalesce(md5(string_agg(x::text, '|' order by x::text)), '') as h
                                  from public.${t} as x`));
  }
  const all = await ctx.pg.all(`select c.relname from pg_class as c
                                 where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1`);
  for (const { relname } of all) {
    if (!out[relname]) out[relname] = (await ctx.pg.one(`select count(*)::int as n from public.${relname}`)).n;
  }
  return out;
}

async function privs(ctx, role, table) {
  const r = await ctx.pg.one(`select has_table_privilege($1, $2::regclass, 'SELECT') as s,
                                     has_any_column_privilege($1, $2::regclass, 'INSERT') as i,
                                     has_any_column_privilege($1, $2::regclass, 'UPDATE') as u,
                                     has_table_privilege($1, $2::regclass, 'DELETE') as d`, [role, `public.${table}`]);
  return [r.s, r.i, r.u, r.d];
}

// สินค้า 1 ชิ้น + ขาย 1 บิลผ่าน record_sale จริง
async function sellOne(ctx, seller, sku) {
  const g = await ctx.pg.one(`insert into public.product_groups (name) values ('เสื้อทดสอบ ' || $1) returning id`, [sku]);
  const p = await ctx.pg.one(`insert into public.products (name, sku, sell_price, cost_price, stock_qty, group_id)
                              values ('เสื้อทดสอบ', $1, 250, 100, 10, $2) returning id`, [sku, g.id]);
  const sale = await seller.rpc('record_sale', {
    p_client_id: uuid(), p_items: [{ product_id: p.id, qty: 2 }], p_discount: 0, p_payment_method: 'cash',
    p_note: null, p_channel: 'store', p_cash_received: 1000,
  });
  return { productId: p.id, sale };
}

export function register(test) {
  test('(ก) ตารางตรวจผลท้าย fix-27 ขึ้น "ถูกต้อง" ครบ 6 แถว', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX]);
    eq(rows.length, 6, 'จำนวนแถวตรวจผล');
    eq(badRows(rows), [], 'แถวที่ไม่ถูกต้อง');
  });

  test('(ก) ตารางตรวจผลจับสิทธิ์เขียนตรงที่ค้างอยู่ได้ (ไม่ได้ขึ้น "ถูกต้อง" เสมอ)', async (ctx) => {
    await ctx.pg.query(`grant insert on table public.sales to authenticated`);
    try {
      const rows = checkRows(await loadSqlFile(ctx, FIX));
      eq(badRows(rows).map((x) => x.split('=')[0]), ['5'], 'ต้องขึ้นผิดเฉพาะแถว 5');
    } finally {
      await ctx.pg.query(`revoke insert on table public.sales from authenticated`);
    }
    eq(badRows(checkRows(await loadSqlFile(ctx, FIX))), [], 'คืนสิทธิ์แล้วกลับมาถูกต้อง');
  });

  test('(ข) ฐานแบบระบบจริง: รัน fix-27 ซ้ำ 2 รอบ สิทธิ์/policy/ข้อมูลไม่เปลี่ยนเลย', async () => {
    const db = await createDb({ tableGrants: 'legacy', upTo: BEFORE });
    try {
      const seller = await db.makeUser({ name: 'พนักงานขายทดสอบ', perms: { products: true, stock: true, sales: true } });
      await db.pg.query(`insert into public.categories (name) values ('หมวดทดสอบ ก')`);
      await sellOne(db, seller, 'FIX27-L1');
      const acl0 = await aclSnapshot(db);
      const data0 = await dataSnapshot(db);
      ok(data0.sales.n === 1 && data0.sale_items.n === 1 && data0.stock_movements.n >= 1, 'มีข้อมูลก่อนรัน');
      const r1 = await loadSqlFile(db, FIX);
      const r2 = await loadSqlFile(db, FIX);
      eq(badRows(checkRows(r1)), [], 'ตรวจผลรอบ 1');
      eq(badRows(checkRows(r2)), [], 'ตรวจผลรอบ 2');
      eq(await aclSnapshot(db), acl0, 'สิทธิ์ตาราง/คอลัมน์/policy ต้องเหมือนเดิมทุกตัวอักษร');
      eq(await dataSnapshot(db), data0, 'ข้อมูลต้องเหมือนเดิม');
      // ระบบจริงยังเขียนตรงไม่ได้เหมือนเดิม (fix-01)
      await expectErr(() => seller.query(`update public.user_profiles set role = 'admin' where id = auth.uid()`), 'permission denied for table user_profiles');
      await expectErr(() => seller.query(`delete from public.sales`), 'permission denied for table sales');
    } finally {
      await db.db.close();
    }
  });

  test('(ค) ติดตั้งใหม่บน Supabase ปัจจุบัน: ก่อน fix-27 พัง → หลัง fix-27 ใช้งานได้ และยังเขียนตรงไม่ได้', async () => {
    const db = await createDb({ tableGrants: 'none', upTo: BEFORE });
    try {
      const admin = await db.makeUser({ name: 'แอดมินทดสอบ', role: 'admin' });
      const seller = await db.makeUser({ name: 'พนักงานขายทดสอบ', perms: { stock: true, sales: true } });
      const mgr = await db.makeUser({ name: 'ผู้จัดการสินค้าทดสอบ', perms: { products: true, stock: true, sales: true } });

      // ก่อน fix-27 = บัคที่เจอ
      for (const t of ['user_profiles', 'categories', 'sales', 'sale_items', 'stock_movements']) {
        await expectErr(() => admin.query(`select count(*) from public.${t}`), `permission denied for table ${t}`);
      }
      await expectErr(() => db.anon.query(`select id from public.categories limit 1`), 'permission denied for table categories');

      const res = await loadSqlFile(db, FIX);
      eq(badRows(checkRows(res)), [], 'ตรวจผลหลังติดตั้งใหม่');

      // อ่านได้: โปรไฟล์ (lib/auth/permissions.ts) — ของตัวเอง ; แอดมินเห็นทุกคน
      eq((await seller.all(`select role, permissions from public.user_profiles where id = auth.uid()`)).length, 1, 'อ่านโปรไฟล์ตัวเอง');
      eq((await seller.all(`select id from public.user_profiles`)).length, 1, 'พนักงานไม่เห็นโปรไฟล์คนอื่น (policy เดิม)');
      eq((await admin.all(`select id from public.user_profiles`)).length, 3, 'แอดมินเห็นทุกคน');

      // หมวดหมู่: ผู้มีสิทธิ์จัดการสินค้าเพิ่ม/แก้/ลบได้ ; คนอื่นอ่านอย่างเดียว (policy ของ fix-01)
      const c = await mgr.one(`insert into public.categories (name) values ('หมวดทดสอบ ข') returning id`);
      await mgr.query(`update public.categories set name = 'หมวดทดสอบ ค' where id = $1`, [c.id]);
      ok((await seller.all(`select name from public.categories`)).some((r) => r.name === 'หมวดทดสอบ ค'), 'พนักงานอ่านหมวดหมู่ได้');
      await expectErr(() => seller.query(`insert into public.categories (name) values ('หมวดทดสอบ ง')`), 'row-level security');
      eq((await seller.all(`update public.categories set name = 'แก้' where id = $1 returning id`, [c.id])).length, 0, 'ไม่มีสิทธิ์จัดการสินค้า = แก้ไม่ได้');
      eq((await mgr.all(`delete from public.categories where id = $1 returning id`, [c.id])).length, 1, 'ผู้จัดการลบได้');

      // ตัวปลุกฐานข้อมูล (anon): ไม่ error แต่ไม่เห็นแถวไหน ; ข้อมูลอื่น anon แตะไม่ได้
      await db.pg.query(`insert into public.categories (name) values ('หมวดทดสอบ จ')`);
      eq(await db.anon.all(`select id from public.categories limit 1`), [], 'anon ได้ [] ไม่ error');
      for (const t of ['user_profiles', 'sales', 'sale_items', 'stock_movements', 'sale_counters']) {
        await expectErr(() => db.anon.query(`select 1 from public.${t} limit 1`), `permission denied for table ${t}`);
      }

      // ขายผ่าน record_sale แล้วอ่านประวัติขาย/สต๊อกได้ (หน้าบิล รายงาน รับ-จ่ายสต๊อก)
      const { productId, sale } = await sellOne(db, seller, 'FIX27-N1');
      ok(/^S-\d{8}-\d{3}$/.test(sale.sale_no), `เลขบิล ${sale.sale_no}`);
      eq((await seller.all(`select sale_no from public.sales`)).map((r) => r.sale_no), [sale.sale_no], 'อ่านบิลขาย');
      eq((await seller.all(`select qty from public.sale_items`)).map((r) => r.qty), [2], 'อ่านรายการขาย');
      ok((await seller.all(`select id from public.stock_movements where product_id = $1`, [productId])).length >= 1, 'อ่านประวัติสต๊อก');

      // ยังเขียนตรงไม่ได้ (ไฟล์นี้ไม่ได้เปิดเพิ่ม)
      await expectErr(() => seller.query(`update public.user_profiles set role = 'admin' where id = auth.uid()`), 'permission denied for table user_profiles');
      await expectErr(() => admin.query(`insert into public.sales (total_amount, net_amount) values (1, 1)`), 'permission denied for table sales');
      await expectErr(() => admin.query(`delete from public.sale_items`), 'permission denied for table sale_items');
      await expectErr(() => admin.query(`update public.stock_movements set note = 'x'`), 'permission denied for table stock_movements');
      await expectErr(() => admin.query(`select * from public.sale_counters`), 'permission denied for table sale_counters');
      for (const t of ['user_profiles', 'sales', 'sale_items', 'stock_movements']) {
        eq(await privs(db, 'authenticated', t), [true, false, false, false], `authenticated ${t}`);
        eq(await privs(db, 'anon', t), [false, false, false, false], `anon ${t}`);
      }
      eq(await privs(db, 'authenticated', 'categories'), [true, true, true, true], 'authenticated categories');
      eq(await privs(db, 'anon', 'categories'), [true, false, false, false], 'anon categories อ่านอย่างเดียว');

      // service_role บน Supabase ปัจจุบันก็ไม่ได้สิทธิ์อัตโนมัติ (ตัวจำลองยังให้อยู่) → ถอดออกก่อน แล้วรัน fix-27 ซ้ำ
      await db.pg.query(`revoke all on table ${CORE.map((t) => `public.${t}`).join(', ')} from service_role`);
      await expectErr(() => db.service.query(`select count(*) from public.user_profiles`), 'permission denied for table user_profiles');
      eq(badRows(checkRows(await loadSqlFile(db, FIX))), [], 'ตรวจผลหลังรันซ้ำ');
      for (const t of CORE) eq(await privs(db, 'service_role', t), [true, true, true, true], `service_role ${t}`);
      eq((await db.service.one(`select count(*)::int as n from public.user_profiles`)).n, 3, 'service_role อ่านโปรไฟล์ได้');
      // หน้าจัดการผู้ใช้ (app/(dashboard)/users/actions.ts) แก้โปรไฟล์ด้วย service_role
      await db.service.query(`update public.user_profiles set full_name = 'พนักงานขายทดสอบ (แก้)' where id = $1`, [seller.uid]);
      eq((await db.pg.one(`select full_name from public.user_profiles where id = $1`, [seller.uid])).full_name, 'พนักงานขายทดสอบ (แก้)');
    } finally {
      await db.db.close();
    }
  });

  test('(จ) ตัวไฟล์มีแต่ GRANT ตามที่ระบบจริงมีอยู่แล้ว — ไม่มีคำสั่งแก้ตาราง/ข้อมูล/ถอนสิทธิ์', async () => {
    const dir = process.env.SQL_DIR ? path.resolve(process.env.SQL_DIR) : REPO;
    const { code, blocks } = splitSql(await readFile(path.join(dir, FIX), 'utf8'));
    eq(blocks.length, 1, 'มี do-block ตรวจของที่ต้องมีก่อน 1 ก้อน');
    ok(!/\b(insert|update|delete|drop|alter|create|revoke|truncate|grant|perform)\b/i.test(blocks[0]), 'do-block อ่าน/ตรวจอย่างเดียว');
    const stmts = code.split(';').map((s) => s.trim()).filter(Boolean);
    eq(Array.from(new Set(stmts.map((s) => s.split(/\s+/)[0].toLowerCase()))).sort(), ['begin', 'commit', 'do', 'grant', 'notify', 'select'],
      'ชนิดคำสั่งในไฟล์');
    // ทุก GRANT = ตารางหลัก 6 ตาราง → anon/authenticated/service_role ; anon อ่านหมวดหมู่อย่างเดียว ; authenticated เขียนได้เฉพาะหมวดหมู่
    const grants = stmts.filter((s) => /^grant\b/i.test(s)).map((s) => {
      const m = /^grant\s+(.+?)\s+on\s+table\s+public\.(\w+)\s+to\s+(\w+)$/i.exec(s.replace(/\s+/g, ' '));
      ok(!!m, `รูปแบบ GRANT: ${s}`);
      return m ? `${m[3]}:${m[2]}:${m[1].toLowerCase()}` : s;
    }).sort();
    eq(grants, [
      'anon:categories:select',
      'authenticated:categories:select, insert, update, delete',
      'authenticated:sale_items:select',
      'authenticated:sales:select',
      'authenticated:stock_movements:select',
      'authenticated:user_profiles:select',
      ...CORE.map((t) => `service_role:${t}:all`).sort(),
    ], 'รายการ GRANT');
  });

  test('(ง) ยังไม่ได้รัน fix-01 / ตารางยังไม่เปิด RLS → หยุดพร้อมข้อความไทย ไม่ให้สิทธิ์อะไรเลย', async () => {
    const db = await createDb({ tableGrants: 'none', upTo: 'supabase-users.sql' });
    try {
      const acl0 = await aclSnapshot(db);
      await expectErr(() => loadSqlFile(db, FIX), 'ต้องรัน supabase-schema.sql, supabase-users.sql และ supabase-fix-01.sql ให้เสร็จก่อน');
      eq(await aclSnapshot(db), acl0, 'สิทธิ์ไม่เปลี่ยน');
    } finally {
      await db.db.close();
    }
    const db2 = await createDb({ tableGrants: 'none', upTo: BEFORE });
    try {
      await db2.pg.query(`alter table public.sale_counters disable row level security`);
      const acl0 = await aclSnapshot(db2);
      await expectErr(() => loadSqlFile(db2, FIX), 'ตาราง sale_counters ยังไม่ได้เปิด RLS');
      eq(await aclSnapshot(db2), acl0, 'สิทธิ์ไม่เปลี่ยน');
      await db2.pg.query(`alter table public.sale_counters enable row level security`);
      eq(badRows(checkRows(await loadSqlFile(db2, FIX))), [], 'เปิด RLS แล้วรันผ่าน');
    } finally {
      await db2.db.close();
    }
  });
}
