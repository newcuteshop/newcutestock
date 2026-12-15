// supabase-fix-33 (15/12/2569 แท็บ "วางแผนงาน" — บอส: "อยากปรับให้เหมือนในไฟล์ เป็นการวางแผนทั้งหมดในงานแต่ง")
//   ติดตั้ง: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว · รันซ้ำ (รวม CRLF ของ SQL Editor) ไม่ลบ/ไม่ซ้ำข้อมูล
//   ไฟล์เดิม: ตารางตรวจผลของ fix-12/20/21/28 + fix-27 (รันซ้ำ) ยังถูกต้อง · ฟังก์ชัน seat_ ที่ผู้ใช้เรียกได้ยัง 41 ตัว
//   ยังไม่รัน fix-12 = หยุดโดยไม่สร้างอะไร · ฐานข้อมูลที่รันถึง fix-32 แล้วรันไฟล์นี้ได้ · Supabase แบบไม่ให้สิทธิ์ตารางอัตโนมัติ
//   วงจรงาน: สร้างงานแบบคัดลอกไม่คัดลอกข้อมูลวางแผน · ลบงานไม่ได้เมื่อยังมีรายการจ่ายเงิน · หน้าแขกไม่เห็นอะไรของแท็บนี้
// ชื่อทั้งหมดในไฟล์นี้แต่งขึ้น
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid, REPO } from '../run.mjs';
import { makeUsers, seedEvent, party, addDays, bkkToday } from './lib/seat.js';

const SQL_DIR = process.env.SQL_DIR ? path.resolve(process.env.SQL_DIR) : REPO;
const FIX33 = 'supabase-fix-33-seating-plan.sql';
const FIX27 = 'supabase-fix-27-grants.sql';
const EARLIER = [
  'supabase-fix-12-seating.sql',
  'supabase-fix-20-seating-merge-tables.sql',
  'supabase-fix-21-seating-search.sql',
  'supabase-fix-28-seating-post.sql',
];
const PREREQ_MSG = 'ต้องรัน supabase-fix-12-seating.sql (ระบบผังงานแต่ง) ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
export const PLAN_TABLES = ['wplan_books', 'wplan_categories', 'wplan_tasks', 'wplan_vendors', 'wplan_payments', 'wplan_timeline',
  'wplan_kit_items', 'wplan_logs', 'wplan_imports'];
const ITEMS = [
  'ตารางวางแผนงาน 9 ตาราง เปิด RLS',
  'anon / ผู้ใช้ที่ล็อกอิน อ่านหรือเขียนตารางวางแผนงานตรงไม่ได้',
  'service_role เข้าถึงตารางวางแผนงานได้',
  'ฟังก์ชันของหน้าจอ 16 ตัว (ผู้ใช้ที่ล็อกอินเรียกได้ / anon ไม่ได้)',
  'ตัวช่วยภายในของวางแผนงานเรียกตรงไม่ได้',
  'ตัวตรวจไฟล์ wplan_file_ok (ผู้ใช้ที่ล็อกอินเรียกได้ / anon ไม่ได้)',
  'ถังไฟล์ wplan-files ส่วนตัว 5 MB เฉพาะ JPG PNG WEBP',
  'นโยบายไฟล์ wplan-files (ดู + อัปโหลด เท่านั้น)',
  'ฟังก์ชัน seat_ ที่ผู้ใช้เรียกได้ยังเท่าเดิม (41) และ anon เรียกไม่ได้',
  'กันลบงานที่ยังมีรายการจ่ายเงิน',
  'วันครบกำหนดอัตโนมัติ (31/03 − 1 เดือน = 28/02 · หลังงาน = +14 วัน)',
];

// fix-12/33 ใช้หัวคอลัมน์ "รายการ"/"ค่า" ; ไฟล์อื่นใช้ "ลำดับ"/"ผล"
const checkRows = (res) => res.at(-1).rows.map((r) => ('ผล' in r ? [r['ลำดับ'], r['ผล']] : [r['รายการ'], r['ค่า']]));
const allOk = (rows) => rows.length > 0 && rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));
const sqlText = async (file) => (await readFile(path.join(SQL_DIR, file), 'utf8')).replace(/\r\n/g, '\n');
const selfCheckSql = async (file) => {
  const t = await sqlText(file);
  return t.slice(t.lastIndexOf('\ncommit;\n') + '\ncommit;\n'.length);
};
const counts = async (ctx) => {
  const out = {};
  for (const t of PLAN_TABLES) out[t] = Number((await ctx.pg.one(`select count(*)::int as n from public.${t}`)).n);
  return out;
};

// ข้อมูลวางแผนตัวอย่างครบทุกตาราง (ผ่าน RPC จริง)
async function seedPlan(u, eventId) {
  const cat = (await u.smgr.rpc('wplan_save_category', { p_event_id: eventId, p: { client_id: uuid(), name: 'หมวดทดสอบ ก' } })).row;
  await u.smgr.rpc('wplan_save_settings', { p_event_id: eventId, p: { quota_groom: 100, quota_bride: 120, settings_at: null } });
  await u.smgr.rpc('wplan_save_budget', { p_event_id: eventId, p: { budget_total: '250000.00', budget_at: null } });
  await u.smgr.rpc('wplan_save_task', { p_event_id: eventId, p: { client_id: uuid(), period: 'm6', title: 'งานทดสอบ ก', category_id: cat.id } });
  const ven = (await u.smgr.rpc('wplan_save_vendor', {
    p_event_id: eventId, p: { client_id: uuid(), name: 'ร้านดอกไม้สมมุติ', category_id: cat.id, price: '30000' },
  })).row;
  const pay = (await u.smgr.rpc('wplan_save_payment', {
    p_event_id: eventId, p: { client_id: uuid(), title: 'มัดจำสมมุติ', vendor_id: ven.id, amount: '5000.00', due_date: '2099-01-01' },
  })).row;
  await u.smgr.rpc('wplan_save_timeline', { p_event_id: eventId, p: { client_id: uuid(), time_at: '07:00', activity: 'กิจกรรมทดสอบ' } });
  await u.smgr.rpc('wplan_save_kit_item', { p_event_id: eventId, p: { client_id: uuid(), grp: 'docs', name: 'ของทดสอบ' } });
  await u.smgr.rpc('wplan_import', {
    p_event_id: eventId, p: { client_id: uuid(), kind: 'kit', dry_run: false, rows: [{ row: 1, grp: 'other', name: 'ของนำเข้าทดสอบ' }] },
  });
  return { cat, ven, pay };
}

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
}

export function register(test) {
  test('fix-33: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (11 แถว รันพร้อมไฟล์อื่นตามลำดับ)', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX33]);
    eq(rows.map(([n]) => n), ITEMS);
    ok(allOk(rows), `มีแถวที่ไม่ถูกต้อง: ${JSON.stringify(rows)}`);
    eq(rows[3][1], 'ถูกต้อง (16 / 16)');
  });

  test('รันซ้ำ 2 รอบ + แบบ CRLF ของ SQL Editor: ตารางตรวจผลยังถูกต้อง ข้อมูลวางแผนไม่หาย/ไม่ซ้ำ ไฟล์แนบยังอยู่', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'รันซ้ำ', name2: 'ทดสอบ' });
    const { pay } = await seedPlan(st.u, event.id);
    const before = await counts(ctx);
    ok(Object.values(before).every((n) => n > 0), JSON.stringify(before));
    const bucketBefore = await ctx.pg.one(`select count(*)::int as n from storage.buckets where id = 'wplan-files'`);
    for (let i = 0; i < 2; i += 1) {
      const rows = checkRows(await loadSqlFile(ctx, FIX33));
      ok(allOk(rows), JSON.stringify(rows));
    }
    const crlf = checkRows(await ctx.db.exec((await sqlText(FIX33)).replace(/\n/g, '\r\n')));
    ok(allOk(crlf), JSON.stringify(crlf));
    eq(await counts(ctx), before);
    eq((await ctx.pg.one(`select count(*)::int as n from storage.buckets where id = 'wplan-files'`)).n, bucketBefore.n);
    const got = await st.u.smgr.rpc('wplan_get', { p_event_id: event.id });
    eq(got.book.quota_groom, 100);
    eq(Number(got.book.budget_total), 250000);
    eq(got.payments.map((p) => p.id), [pay.id]);
  });

  test('ตารางตรวจผลของไฟล์ผังงานแต่งเดิม (fix-12/20/21/28) ยังถูกต้อง ; รัน fix-27 ซ้ำแล้วตารางตรวจผลของทั้ง fix-27 และ fix-33 ยังถูกต้อง', async (ctx) => {
    for (const f of EARLIER) {
      const rows = checkRows(await ctx.db.exec(await selfCheckSql(f)));
      ok(allOk(rows), `${f}: ${JSON.stringify(rows.filter(([, v]) => !String(v).startsWith('ถูกต้อง')))}`);
    }
    const g = checkRows(await loadSqlFile(ctx, FIX27));
    ok(allOk(g), `fix-27: ${JSON.stringify(g)}`);
    const again = checkRows(await ctx.db.exec(await selfCheckSql(FIX33)));
    ok(allOk(again), JSON.stringify(again));
    for (const f of EARLIER) {
      const rows = checkRows(await ctx.db.exec(await selfCheckSql(f)));
      ok(allOk(rows), `หลัง fix-27 ${f}: ${JSON.stringify(rows.filter(([, v]) => !String(v).startsWith('ถูกต้อง')))}`);
    }
    // ชื่อใหม่ทั้งหมดไม่ขึ้นต้น seat_ (ตัวนับ 41 ของไฟล์เดิม)
    const seat = await ctx.pg.one(`select count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE'))::int as auth,
                                          count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE'))::int as anon
                                     from pg_proc as p where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\\_%'`);
    eq(seat, { auth: 41, anon: 0 });
    const wplan = await ctx.pg.all(`select p.proname from pg_proc as p where p.pronamespace = 'public'::regnamespace
                                        and p.proname like 'wplan\\_%' and has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                      order by 1`);
    eq(wplan.length, 17);
  });

  test('ยังไม่รัน fix-12: ไฟล์นี้หยุดทันทีด้วยข้อความไทย ไม่สร้างตาราง/ฟังก์ชัน/ถังไฟล์', async () => {
    const ctx2 = await createDb({ upTo: 'supabase-fix-11-wedding-source-detail.sql' });
    try {
      await expectErr(loadSqlFile(ctx2, FIX33), PREREQ_MSG);
      const r = await ctx2.pg.one(`select to_regclass('public.wplan_books') is null as no_table,
                                          (select count(*)::int from pg_proc where proname like 'wplan\\_%') as fns,
                                          (select count(*)::int from storage.buckets where id = 'wplan-files') as buckets,
                                          (select count(*)::int from pg_policies where policyname like 'wplan\\_%') as policies`);
      eq(r, { no_table: true, fns: 0, buckets: 0, policies: 0 });
    } finally {
      await ctx2.db.close();
    }
  });

  test('ฐานข้อมูลที่รันถึง fix-32 (ยังไม่มีแท็บวางแผนงาน) แล้วรันไฟล์นี้ได้ ตารางตรวจผลถูกต้อง และใช้งานได้ทันที', async () => {
    const ctx2 = await createDb({ upTo: 'supabase-fix-32-integrations2.sql' });
    try {
      ok(!(await ctx2.pg.one(`select to_regclass('public.wplan_books') is not null as x`)).x, 'ยังไม่ควรมีตาราง');
      const rows = checkRows(await loadSqlFile(ctx2, FIX33));
      ok(allOk(rows), JSON.stringify(rows));
      const u = await makeUsers(ctx2);
      const { event } = await seedEvent(u.sstaff, { name1: 'ก่อน', name2: 'ติดตั้ง' });
      const got = await u.sstaff.rpc('wplan_get', { p_event_id: event.id });
      eq(got.categories, []);
      eq(got.summary.tasks.total, 0);
      const g = checkRows(await loadSqlFile(ctx2, FIX27));
      ok(allOk(g), `fix-27: ${JSON.stringify(g)}`);
    } finally {
      await ctx2.db.close();
    }
  });

  test('Supabase แบบไม่ให้สิทธิ์ตารางอัตโนมัติ: ฟังก์ชันใช้ได้ ; anon/ผู้ใช้อ่านตารางตรงไม่ได้ ; service_role อ่านได้', async () => {
    const ctx2 = await createDb({ tableGrants: 'none' });
    try {
      const rows = checkRows(ctx2.loadResults[FIX33]);
      ok(allOk(rows), JSON.stringify(rows));
      const u = await makeUsers(ctx2);
      const { event } = await seedEvent(u.smgr, { name1: 'ไม่มี', name2: 'สิทธิ์อัตโนมัติ' });
      await seedPlan(u, event.id);
      const got = await u.sstaff.rpc('wplan_get', { p_event_id: event.id });
      eq(got.categories.length, 1);
      for (const t of PLAN_TABLES) {
        await expectErr(ctx2.anon.query(`select * from public.${t} limit 1`), 'permission denied', { code: '42501' });
        await expectErr(u.sstaff.query(`select * from public.${t} limit 1`), 'permission denied', { code: '42501' });
        await ctx2.service.query(`select * from public.${t} limit 1`);
      }
    } finally {
      await ctx2.db.close();
    }
  });

  test('ตารางวางแผนงาน: anon และผู้ใช้ทุกแบบ (รวมผู้จัดการ/แอดมิน) อ่าน/เขียนตรงไม่ได้ ; service_role ได้ ; ฟังก์ชันตัวช่วยเรียกตรงไม่ได้', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'ตาราง', name2: 'ตรง' });
    await seedPlan(st.u, event.id);
    for (const t of PLAN_TABLES) {
      for (const s of [ctx.anon, st.u.sstaff, st.u.smgr, st.u.admin]) {
        await expectErr(s.query(`select * from public.${t} limit 1`), 'permission denied', { code: '42501' });
      }
      await expectErr(st.u.smgr.query(`delete from public.${t}`), 'permission denied', { code: '42501' });
      const n = await ctx.service.one(`select count(*)::int as n from public.${t}`);
      ok(n.n > 0, t);
    }
    await expectErr(st.u.smgr.query(`insert into public.wplan_logs (event_id, entity, action) values ($1, 'book', 'settings')`, [event.id]),
      'permission denied', { code: '42501' });
    for (const [fn, args] of [
      ['wplan_summary', `(select e from public.seat_events as e limit 1), true`],
      ['wplan_can_money', `'${event.id}'::uuid`],
      ['wplan_log', `'${event.id}'::uuid, 'book', null, 'settings', '{}'::jsonb, false`],
      ['wplan_period_due', `date '2027-03-31', 'm1'`],
    ]) {
      await expectErr(st.u.smgr.query(`select public.${fn}(${args})`), 'permission denied', { code: '42501' });
      await expectErr(ctx.service.query(`select public.${fn}(${args})`), 'permission denied', { code: '42501' });
    }
    // anon เรียกฟังก์ชันของหน้าจอไม่ได้ (หน้าแขก/เซิร์ฟเวอร์หน้าแขกไม่เห็นข้อมูลวางแผน)
    await expectErr(ctx.anon.rpc('wplan_get', { p_event_id: event.id }), 'permission denied', { code: '42501' });
    await expectErr(ctx.service.rpc('wplan_get', { p_event_id: event.id }), 'permission denied', { code: '42501' });
  });

  test('ข้อมูลเดิมไม่ถูกแตะ: ไฟล์นี้ไม่มี UPDATE/DELETE/INSERT ระดับบนสุดกับตารางเดิม (มีแค่ถังไฟล์ใหม่) ; ไม่สร้างฟังก์ชัน seat_ ใหม่', async () => {
    const text = await sqlText(FIX33);
    // ตัดเนื้อในฟังก์ชัน/บล็อก $$ ออก เหลือคำสั่งระดับบนสุด
    const top = text.replace(/\$\$[\s\S]*?\$\$/g, '$$$$').replace(/--[^\n]*/g, '');
    const writes = top.match(/^\s*(insert|update|delete)\b[^;]*/gim) ?? [];
    eq(writes.map((w) => w.trim().split(/\s+/).slice(0, 3).join(' ')), ['insert into storage.buckets']);
    ok(!/create\s+(or\s+replace\s+)?function\s+public\.seat_/i.test(text), 'ห้ามสร้าง/แก้ฟังก์ชัน seat_');
    ok(!/alter\s+table\s+public\.seat_/i.test(text), 'ห้ามแก้ตาราง seat_');
  });

  test('ฟังก์ชันใหม่ไม่มีคำว่า fix-NN ในเนื้อฟังก์ชัน (ตัวนับของไฟล์ทดสอบเดิม) และตั้ง search_path ตายตัวทุกตัว', async (ctx) => {
    const r = await ctx.pg.one(`select count(*) filter (where p.prosrc ~ 'fix-[0-9]')::int as tagged,
                                       count(*) filter (where p.proconfig is distinct from array['search_path=public'])::int as no_path,
                                       count(*)::int as total
                                  from pg_proc as p where p.pronamespace = 'public'::regnamespace and p.proname like 'wplan\\_%'`);
    eq(r.tagged, 0);
    eq(r.no_path, 0);
    ok(r.total >= 40, `จำนวนฟังก์ชัน ${r.total}`);
  });

  test('สร้างงานแบบคัดลอกงานเดิม (+แขก) ไม่คัดลอกข้อมูลวางแผน', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'ต้นฉบับ', name2: 'วางแผน' });
    await party(st.u.smgr, event.id, { name: 'แขกสมมุติ ก' });
    await seedPlan(st.u, event.id);
    const copy = await st.u.smgr.rpc('seat_create_event', {
      p: { client_id: uuid(), name1: 'สำเนา', name2: 'งาน', event_date: '2099-02-02', copy_from_event_id: event.id, copy_guests: true },
    });
    ok(copy.id && copy.id !== event.id, 'ต้องได้งานใหม่');
    for (const t of PLAN_TABLES.filter((x) => x !== 'wplan_logs')) {
      eq((await ctx.pg.one(`select count(*)::int as n from public.${t} where event_id = $1`, [copy.id])).n, 0, t);
    }
    eq((await ctx.pg.one(`select count(*)::int as n from public.wplan_logs where event_id = $1`, [copy.id])).n, 0);
    const got = await st.u.smgr.rpc('wplan_get', { p_event_id: copy.id });
    eq([got.categories, got.tasks, got.vendors, got.payments, got.timeline, got.kit], [[], [], [], [], [], []]);
    eq(got.book.budget_total, null);
  });

  test('ลบงาน: ยังมีรายการจ่ายเงินที่ไม่ยกเลิก = ลบไม่ได้ (hint plan_payments_exist) ; ยกเลิกครบแล้วลบได้ และข้อมูลวางแผนหายตามงาน', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'ลบ', name2: 'งาน' }, { publish: false });
    const { pay } = await seedPlan(st.u, event.id);
    const pay2 = (await st.u.smgr.rpc('wplan_save_payment', {
      p_event_id: event.id, p: { client_id: uuid(), title: 'งวดสองสมมุติ', amount: '1200.50' },
    })).row;
    await st.u.smgr.rpc('wplan_set_payment_cancelled', { p_id: pay2.id, p_cancelled: true, p_reason: 'ทดสอบยกเลิก', p_updated_at: pay2.updated_at });
    await expectErr(st.u.smgr.rpc('seat_delete_event', { p_id: event.id, p_reason: 'ทดสอบลบงาน' }),
      'งานนี้มีรายการจ่ายเงินในแท็บ "วางแผนงาน" 1 รายการ', { hint: 'plan_payments_exist' });
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_events where id = $1`, [event.id])).n, 1);
    eq((await ctx.pg.one(`select count(*)::int as n from public.wplan_payments where event_id = $1`, [event.id])).n, 2);
    const cur = (await st.u.smgr.rpc('wplan_get', { p_event_id: event.id })).payments.find((p) => p.id === pay.id);
    await st.u.smgr.rpc('wplan_set_payment_cancelled', { p_id: pay.id, p_cancelled: true, p_reason: 'ทดสอบยกเลิก', p_updated_at: cur.updated_at });
    await st.u.smgr.rpc('seat_delete_event', { p_id: event.id, p_reason: 'ทดสอบลบงาน' });
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_events where id = $1`, [event.id])).n, 0);
    for (const t of PLAN_TABLES) {
      eq((await ctx.pg.one(`select count(*)::int as n from public.${t} where event_id = $1`, [event.id])).n, 0, t);
    }
    // งานที่ไม่มีรายการจ่ายเลย ลบได้ตามปกติ
    const { event: ev2 } = await seedEvent(st.u.smgr, { name1: 'ไม่มี', name2: 'รายการจ่าย' }, { publish: false });
    await st.u.smgr.rpc('wplan_save_task', { p_event_id: ev2.id, p: { client_id: uuid(), period: 'w1', title: 'งานทดสอบ' } });
    await st.u.smgr.rpc('seat_delete_event', { p_id: ev2.id, p_reason: 'ทดสอบลบงาน' });
    eq((await ctx.pg.one(`select count(*)::int as n from public.wplan_tasks where event_id = $1`, [ev2.id])).n, 0);
  });

  test('ลบข้อมูลส่วนตัวแล้วยังมีรายการจ่าย: ยกเลิกรายการไม่ได้ → ข้อความลบงานบอกให้ใช้ "เก็บถาวร" ด้วย ; เก็บถาวรได้ ยอดเงินยังอยู่', async (ctx, st) => {
    const today = await bkkToday(ctx);
    const m = st.u.smgr;
    const { event } = await seedEvent(m, { name1: 'ลบข้อมูล', name2: 'แล้ว', event_date: addDays(today, -3) }, { publish: false });
    const p = (await m.rpc('wplan_save_payment', { p_event_id: event.id, p: { client_id: uuid(), title: 'ค่าสถานที่สมมุติ', amount: 5000 } })).row;
    await m.rpc('seat_purge_event_personal', { p_id: event.id, p_reason: 'ทดสอบลบข้อมูลส่วนตัว' });
    await expectErr(m.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: true, p_reason: 'ยกเลิกทดสอบ', p_updated_at: p.updated_at }),
      'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว แก้ไขไม่ได้');
    const err = await expectErr(m.rpc('seat_delete_event', { p_id: event.id, p_reason: 'ทดสอบลบงาน' }),
      'งานนี้มีรายการจ่ายเงินในแท็บ "วางแผนงาน" 1 รายการ', { hint: 'plan_payments_exist' });
    // ข้อความไม่สั่งให้ทำสิ่งที่ทำไม่ได้อย่างเดียว — บอกทางออกของงานที่ลบข้อมูลส่วนตัวแล้ว (แบบซองใน fix-12)
    ok(err.message.includes('ถ้าลบข้อมูลส่วนตัวของงานนี้ไปแล้ว ยกเลิกรายการไม่ได้') && err.message.includes('ใช้ "เก็บถาวร" แทนการลบงาน'), err.message);
    // ทางออกที่บอกใช้ได้จริง: เก็บถาวรได้ ; รายการจ่าย (หลักฐานยอดเงิน) ยังอยู่ครบ
    await m.rpc('seat_set_event_archived', { p_id: event.id, p_archived: true });
    const r = await ctx.pg.one(`select e.archived, e.purged_at is not null as purged,
                                       (select count(*)::int from public.wplan_payments as x where x.event_id = e.id and x.cancelled_at is null) as live
                                  from public.seat_events as e where e.id = $1`, [event.id]);
    eq([r.archived, r.purged, r.live], [true, true, 1]);
    const g = await m.rpc('wplan_get', { p_event_id: event.id });
    eq([g.access.locked, g.access.lock_reason, g.payments.length, Number(g.summary.money.total.actual)], [true, 'purged', 1, 5000]);
  });

  test('หน้าแขก (seat_pub_event) ไม่มีข้อมูลวางแผนงานเลย', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'หน้า', name2: 'แขก' });
    await seedPlan(st.u, event.id);
    const pub = await ctx.service.rpc('seat_pub_event', { p_slug: event.slug });
    const text = JSON.stringify(pub);
    for (const s of ['wplan', 'budget', 'หมวดทดสอบ ก', 'ร้านดอกไม้สมมุติ', 'มัดจำสมมุติ', 'กิจกรรมทดสอบ', 'ของทดสอบ', 'quota']) {
      ok(!text.includes(s), `หน้าแขกมี "${s}"`);
    }
  });
}
