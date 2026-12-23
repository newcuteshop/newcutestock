// supabase-fix-34 (23/12/2569 ร้านที่ 5 "ตารางงานของฉัน") — บอส: "ต้องสร้างร้านระบบตารางงานประจำตัวไว้ที่หลังบ้านด้วย"
//   ติดตั้ง: ตารางตรวจผลถูกต้องทุกแถว · รันซ้ำ/CRLF ไม่ลบข้อมูล · ยังไม่รัน fix-04 = หยุดไม่สร้างอะไร · โหมดไม่ให้สิทธิ์ตารางอัตโนมัติ · ไฟล์ < 16,000 ไบต์ (ส่งทางแชต)
//   สิทธิ์: แอดมิน/พนักงานที่มีสิทธิ์ agenda เท่านั้น · ทุกคนเห็นเฉพาะงานตัวเอง (แอดมิน 2 คนก็ไม่เห็นของกัน) · anon ไม่ได้เลย
//   งาน: เพิ่มวันเดียว/หลายวัน · แก้/ย้าย/สำเนา/ทั้งชุด · ส่งซ้ำ-กดพร้อมกันไม่ซ้ำ · ลบ/กู้คืน · ค้นหา % _ \ · ข้ามคืน · เพดาน
//   โทเคน (เครื่องที่จำไว้/widget): เซิร์ฟเวอร์เท่านั้น · ยกเลิกแล้วใช้ไม่ได้ · เจ้าของหมดสิทธิ์ = ใช้ไม่ได้
// ฐานข้อมูลของไฟล์นี้หยุดที่ fix-34 (ยังไม่มี fix-35 ตารางร่วมกัน = ระบบจริงก่อนรัน fix-35) ; registerCommon = ข้อที่ต้องได้ผลเดิมหลัง fix-35 ด้วย (121-agenda-team.mjs เรียกซ้ำ)
// ชื่อทั้งหมดในไฟล์นี้แต่งขึ้น
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid, REPO } from '../run.mjs';

const SQL_DIR = process.env.SQL_DIR ? path.resolve(process.env.SQL_DIR) : REPO;
export const FIX34 = 'supabase-fix-34-agenda.sql';
export const FIX27 = 'supabase-fix-27-grants.sql';
export const EARLIER = [
  'supabase-fix-12-seating.sql',
  'supabase-fix-20-seating-merge-tables.sql',
  'supabase-fix-21-seating-search.sql',
  'supabase-fix-28-seating-post.sql',
  'supabase-fix-33-seating-plan.sql',
];
export const dbOptions = { preparedTransactions: 4, upTo: FIX34 };

const TABLES = ['agd_jobs', 'agd_links'];
export const PUBLIC_FNS = ['agd_delete', 'agd_done', 'agd_link_new', 'agd_link_off', 'agd_links', 'agd_list', 'agd_ping', 'agd_restore', 'agd_save', 'agd_search'];
export const HELPERS = ['agd__cap', 'agd__get', 'agd__json', 'agd__owner', 'agd__pick'];
const JOB_KEYS = ['color', 'day', 'done', 'end', 'group', 'group_size', 'id', 'note', 'place', 'start', 'title', 'updated_at'];
export const NOT_FOUND = 'ไม่พบงานนี้ (อาจถูกลบไปแล้ว)';
export const NO_PERM = 'ไม่มีสิทธิ์ใช้ตารางงาน';
const BAD_TOKEN = 'การเชื่อมนี้ใช้ไม่ได้แล้ว';

export const checkRows = (res) => res.at(-1).rows.map((r) => ('ผล' in r ? [r['ลำดับ'], r['ผล']] : [r['รายการ'], r['ค่า']]));
export const allOk = (rows) => rows.length > 0 && rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));
export const sqlText = async (file) => (await readFile(path.join(SQL_DIR, file), 'utf8')).replace(/\r\n/g, '\n');
export const selfCheckSql = async (file) => {
  const t = await sqlText(file);
  return t.slice(t.lastIndexOf('\ncommit;\n') + '\ncommit;\n'.length);
};

// ชนิดของพารามิเตอร์ (PostgREST แปลงให้เองจากลายเซ็นฟังก์ชัน — ที่นี่ต้องระบุ)
const TYPES = { p_req: 'uuid', p_job: 'jsonb', p_days: 'date[]', p_ids: 'uuid[]', p_id: 'uuid', p_from: 'date', p_to: 'date',
  p_q: 'text', p_done: 'boolean', p_scope: 'text', p_kind: 'text', p_label: 'text', p_token: 'text', p_user: 'uuid' };
function bind(fn, args) {
  const keys = Object.keys(args);
  return {
    sql: `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}::${TYPES[k]}`).join(', ')}) as r`,
    vals: keys.map((k) => (k === 'p_job' && args[k] !== null ? JSON.stringify(args[k]) : args[k])),
  };
}
export const call = async (s, fn, args = {}) => {
  const { sql, vals } = bind(fn, args);
  return (await s.query(sql, vals))[0].r;
};

export const draft = (x = {}) => ({ title: 'งานทดสอบ', start: null, end: null, note: '', place: '', color: 0, ...x });
export const save = (s, job, days, extra = {}) => call(s, 'agd_save', { p_req: uuid(), p_job: draft(job), p_days: days, ...extra });
export const list = (s, from = '2027-01-01', to = '2027-03-31', extra = {}) => call(s, 'agd_list', { p_from: from, p_to: to, ...extra });
export const search = (s, q, extra = {}) => call(s, 'agd_search', { p_q: q, ...extra });
export const titles = (jobs) => jobs.map((j) => j.title);
export const days = (jobs) => jobs.map((j) => j.day);
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const newUser = (ctx, perms = { agenda: true }, role = 'staff', name = 'ผู้ใช้สมมุติ') => ctx.makeUser({ name, role, perms });
export const rowsOf = (ctx, s) => ctx.pg.all('select * from public.agd_jobs where owner = $1 order by day, id', [s.uid]);
export const bulk = (ctx, s, n, day = '2026-01-01') => ctx.pg.query(
  `insert into public.agd_jobs (owner, day, title, req_id, req_day)
   select $1, $2::date, 'งานจำนวนมาก', gen_random_uuid(), $2::date from generate_series(1, $3::int)`, [s.uid, day, n]);

// อีกเครื่องที่ยังไม่ commit (ถือคิวของคนนั้นอยู่) — แบบเดียวกับ 114-plan-concurrency
export async function hold(ctx, s, fn, args, name) {
  const db = ctx.db;
  const { sql, vals } = bind(fn, args);
  await db.exec('begin');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true),
                           set_config('role', 'authenticated', true)`, [s.uid]);
    const r = (await db.query(sql, vals)).rows[0].r;
    await db.exec(`prepare transaction '${name}'`);
    return r;
  } catch (e) {
    await db.exec('rollback');
    throw e;
  }
}
const queueFree = async (ctx, s) =>
  (await ctx.pg.one(`select pg_try_advisory_xact_lock(hashtextextended('agd:' || $1::uuid, 0)) as x`, [s.uid])).x;

export async function setup(ctx, st) {
  st.a = await newUser(ctx, { agenda: true }, 'staff', 'พนักงานสมมุติ ก');
  st.b = await newUser(ctx, { agenda: true }, 'staff', 'พนักงานสมมุติ ข');
  st.admin1 = await newUser(ctx, {}, 'admin', 'แอดมินสมมุติ ก');
  st.admin2 = await newUser(ctx, {}, 'admin', 'แอดมินสมมุติ ข');
  st.none = await newUser(ctx, { products: true, seating: true, users: true });
  st.today = (await ctx.pg.one(`select public.pos_bkk_today()::text as d`)).d;
}

export function register(test) {
  // ----- ติดตั้ง -----
  test('ไฟล์ SQL สั้นกว่า 16,000 ไบต์ (บอสคัดลอกจากแชต ยาวกว่านี้โดนตัด) ; ตารางตรวจผล 5 แถวถูกต้อง', async (ctx) => {
    const size = Buffer.byteLength(await sqlText(FIX34), 'utf8');
    ok(size < 16000, `ไฟล์ยาว ${size} ไบต์`);
    const res = ctx.loadResults[FIX34];
    eq(Object.keys(res.at(-1).rows[0]), ['ลำดับ', 'รายการ', 'ผล']);
    eq(checkRows(res).map(([n]) => n), [1, 2, 3, 4, 5]);
    ok(allOk(checkRows(res)), JSON.stringify(res.at(-1).rows));
  });

  test('รันซ้ำ 2 รอบ + CRLF: ตารางตรวจผลถูกต้อง งาน/การเชื่อมไม่หาย', async (ctx) => {
    const u = await newUser(ctx);
    await save(u, { title: 'ก่อนรันซ้ำ' }, ['2027-01-05', '2027-01-06']);
    const token = await call(u, 'agd_link_new', { p_kind: 'widget', p_label: 'ทดสอบ' });
    const before = await rowsOf(ctx, u);
    for (let i = 0; i < 2; i += 1) ok(allOk(checkRows(await loadSqlFile(ctx, FIX34))), `รอบ ${i + 1}`);
    ok(allOk(checkRows(await ctx.db.exec((await sqlText(FIX34)).replace(/\n/g, '\r\n')))), 'CRLF');
    eq(await rowsOf(ctx, u), before);
    eq(titles(await list(ctx.service, '2027-01-01', '2027-01-31', { p_token: token })), ['ก่อนรันซ้ำ', 'ก่อนรันซ้ำ']);
  });

  test('ตารางตรวจผลของไฟล์เดิม (fix-12/20/21/28/33) และ fix-27 ที่รันซ้ำยังถูกต้อง ; ตารางตรวจผลของไฟล์นี้หลัง fix-27 ยังถูกต้อง', async (ctx) => {
    ok(allOk(checkRows(await loadSqlFile(ctx, FIX27))), 'fix-27');
    for (const f of [...EARLIER, FIX34]) {
      const rows = checkRows(await ctx.db.exec(await selfCheckSql(f)));
      ok(allOk(rows), `${f}: ${JSON.stringify(rows.filter(([, v]) => !String(v).startsWith('ถูกต้อง')))}`);
    }
  });

  test('ยังไม่รัน fix-04: หยุดด้วยข้อความไทย ไม่สร้างอะไร ; รันครบถึง fix-04 แล้วติดตั้งได้', async () => {
    const early = await createDb({ upTo: 'supabase-fix-03-integrations.sql' });
    try {
      await expectErr(loadSqlFile(early, FIX34), 'ต้องรัน supabase-fix-01 ถึง 04 ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)');
      eq(await early.pg.one(`select (select count(*)::int from pg_class where relname like 'agd\\_%') as t,
                                    (select count(*)::int from pg_proc where proname like 'agd\\_%') as f`), { t: 0, f: 0 });
      await loadSqlFile(early, 'supabase-fix-04-pos.sql');
      ok(allOk(checkRows(await loadSqlFile(early, FIX34))), 'หลัง fix-04');
      const u = await newUser(early);
      eq(titles(await save(u, { title: 'ใช้ได้ทันที' }, ['2027-01-01'])), ['ใช้ได้ทันที']);
    } finally { await early.db.close(); }
  });

  test('Supabase แบบไม่ให้สิทธิ์ตารางอัตโนมัติ: ตารางตรวจผลถูกต้อง ใช้งานได้ อ่านตารางตรงไม่ได้ service_role ได้', async () => {
    const c = await createDb({ tableGrants: 'none', upTo: FIX34 });
    try {
      ok(allOk(checkRows(c.loadResults[FIX34])), JSON.stringify(checkRows(c.loadResults[FIX34])));
      const u = await newUser(c);
      await save(u, {}, ['2027-01-01']);
      eq((await list(u)).length, 1);
      for (const t of TABLES) {
        for (const s of [c.anon, u]) await expectErr(s.query(`select * from public.${t}`), 'permission denied', { code: '42501' });
        await c.service.query(`select * from public.${t}`);
      }
    } finally { await c.db.close(); }
  });

  test('ตาราง: เปิด RLS ไม่มี policy ; anon/ผู้ใช้/แอดมิน อ่าน-เขียนตรงไม่ได้ ; service_role ได้', async (ctx, st) => {
    await save(st.a, {}, ['2027-03-30']);
    await call(st.a, 'agd_link_new', { p_kind: 'device', p_label: 'ตาราง' });
    for (const t of TABLES) {
      for (const s of [ctx.anon, st.a, st.admin1]) {
        await expectErr(s.query(`select * from public.${t}`), 'permission denied', { code: '42501' });
        await expectErr(s.query(`delete from public.${t}`), 'permission denied', { code: '42501' });
      }
      ok((await ctx.service.one(`select count(*)::int as n from public.${t}`)).n > 0, t);
    }
    eq(await ctx.pg.one(`select (select count(*)::int from pg_policies where tablename like 'agd\\_%') as p,
                                (select bool_and(relrowsecurity) from pg_class where relname in ('agd_jobs', 'agd_links')) as rls`), { p: 0, rls: true });
  });

  test('ฟังก์ชัน: 10 ตัวของหน้าจอ = ผู้ล็อกอิน+เซิร์ฟเวอร์ (anon ไม่ได้) ; ตัวช่วยเรียกตรงไม่ได้ ; security definer + search_path ครบทุกตัว', async (ctx, st) => {
    const r = await ctx.pg.all(`select p.proname as n, p.prosecdef as d, p.proconfig as c,
        has_function_privilege('anon', p.oid, 'EXECUTE') as an, has_function_privilege('authenticated', p.oid, 'EXECUTE') as au,
        has_function_privilege('service_role', p.oid, 'EXECUTE') as sr
        from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'agd\\_%' order by p.proname collate "C"`);
    eq(r.map((x) => x.n), [...HELPERS, ...PUBLIC_FNS].sort());
    for (const x of r) {
      const pub = PUBLIC_FNS.includes(x.n);
      eq([x.d, x.c, x.an, x.au, x.sr], [true, ['search_path=public'], false, pub, pub], x.n);
    }
    for (const s of [st.a, st.admin1, ctx.service, ctx.anon]) {
      await expectErr(s.query(`select public.agd__owner(null, false)`), 'permission denied', { code: '42501' });
      await expectErr(s.query(`select public.agd__pick($1, array[]::uuid[])`, [st.b.uid]), 'permission denied', { code: '42501' });
    }
    // p_token เป็นพารามิเตอร์ตัวสุดท้ายเสมอ
    const args = await ctx.pg.all(`select p.proname as n, p.proargnames as a from pg_proc p where p.proname like 'agd\\_%' and 'p_token' = any (p.proargnames) and p.proname not like 'agd\\_\\_%'`);
    eq(args.length, 7);
    for (const x of args) eq(x.a.at(-1), 'p_token', x.n);
  });

  test('ไฟล์นี้ไม่แตะของเดิม: คำสั่งระดับบนสุดมีแต่ agd_ ; is_member ไม่นับสิทธิ์ agenda (เห็นแต่ตารางงาน ไม่เห็นข้อมูลร้าน)', async (ctx, st) => {
    const top = (await sqlText(FIX34)).replace(/\$\$[\s\S]*?\$\$/g, '').replace(/--[^\n]*/g, '');
    for (const m of top.matchAll(/\b(?:create or replace function|create table if not exists|alter table|on|revoke all on|grant all on)\s+(public\.\w+)/g)) {
      ok(m[1].startsWith('public.agd_'), m[0]);
    }
    ok(!/^\s*(insert|update|delete|drop|truncate)\b/im.test(top), 'มีคำสั่งแก้ข้อมูลระดับบนสุด');
    eq((await st.a.one('select public.is_member() as m')).m, false);
    eq((await st.a.all('select id from public.sales')).length, 0);
  });

  registerCommon(test);
}

/** พฤติกรรมของคนที่ไม่ได้ใช้ร่วมกับใคร — ต้องเหมือนกันทั้งก่อนและหลัง fix-35 (ต่างแค่มีช่อง by = null เพิ่ม) */
export function registerCommon(test, { by = false } = {}) {
  const jobKeys = by ? [...JOB_KEYS, 'by'].sort() : JOB_KEYS;

  // ----- สิทธิ์ + แยกของใครของมัน -----
  test('สิทธิ์: พนักงานที่ไม่มี agenda / anon / ผู้ใช้ไม่มีโปรไฟล์ / เซิร์ฟเวอร์ไม่มีโทเคน ใช้ไม่ได้ทุกฟังก์ชัน ; แอดมินใช้ได้ ; "true" แบบข้อความไม่นับ', async (ctx, st) => {
    const calls = [
      ['agd_list', { p_from: '2027-01-01', p_to: '2027-01-02' }], ['agd_search', { p_q: 'ก' }],
      ['agd_save', { p_req: uuid(), p_job: draft(), p_days: ['2027-01-01'] }], ['agd_done', { p_id: uuid(), p_done: true }],
      ['agd_delete', { p_id: uuid(), p_scope: 'one' }], ['agd_restore', { p_ids: [uuid()] }],
      ['agd_link_new', { p_kind: 'device', p_label: '' }], ['agd_links', {}], ['agd_link_off', { p_id: uuid() }], ['agd_ping', {}],
    ];
    eq(calls.map(([f]) => f).sort(), PUBLIC_FNS);
    const text = await newUser(ctx, { agenda: 'true' });
    const ghost = ctx.asUser(uuid());
    for (const [fn, args] of calls) {
      for (const s of [st.none, text, ghost, ctx.service]) await expectErr(call(s, fn, args), NO_PERM, { code: '42501' });
      await expectErr(call(ctx.anon, fn, args), 'permission denied', { code: '42501' });
    }
    eq(titles(await save(st.admin1, { title: 'งานของแอดมิน' }, ['2027-02-01'])), ['งานของแอดมิน']);
    eq(await call(st.admin1, 'agd_ping'), { name: 'แอดมินสมมุติ ก', kind: 'user', today: st.today });
  });

  test('ถอนสิทธิ์ agenda แล้วใช้ไม่ได้ทันที ; ให้สิทธิ์คืนงานเดิมยังอยู่ ; ลบผู้ใช้ = งานของคนนั้นหายตาม', async (ctx) => {
    const u = await newUser(ctx);
    await save(u, {}, ['2027-01-01']);
    const set = (v) => ctx.pg.query(`update public.user_profiles set permissions = permissions || jsonb_build_object('agenda', $2::boolean) where id = $1`, [u.uid, v]);
    await set(false);
    await expectErr(list(u), NO_PERM, { code: '42501' });
    await set(true);
    eq((await list(u)).length, 1);
    await call(u, 'agd_link_new', { p_kind: 'device', p_label: '' });
    await ctx.pg.query('delete from auth.users where id = $1', [u.uid]);
    eq((await rowsOf(ctx, u)).length, 0);
    eq((await ctx.pg.all('select 1 from public.agd_links where owner = $1', [u.uid])).length, 0);
  });

  test('ของใครของมัน: พนักงาน 2 คน และแอดมิน 2 คน ไม่เห็น/แก้/ติ๊ก/ลบ/กู้คืน/ยกเลิกการเชื่อมของกัน ; id ของคนอื่น = เหมือนไม่มี', async (ctx, st) => {
    for (const [mine, other] of [[st.a, st.b], [st.admin1, st.admin2], [st.a, st.admin1]]) {
      const [j1, j2] = await save(mine, { title: 'ลับของฉัน', note: 'โน้ตลับ' }, ['2027-02-10', '2027-02-11']);
      const before = await rowsOf(ctx, mine);
      ok(!titles(await list(other)).includes('ลับของฉัน'), 'เห็นในรายการ');
      eq(await search(other, 'ลับ'), []);
      for (const id of [j1.id, uuid()]) {
        await expectErr(call(other, 'agd_save', { p_req: uuid(), p_job: draft({ id, title: 'แอบแก้' }), p_days: ['2027-02-10'] }), NOT_FOUND, { code: 'P0001' });
        await expectErr(call(other, 'agd_save', { p_req: uuid(), p_job: draft({ id, scope: 'group' }), p_days: [] }), NOT_FOUND, { code: 'P0001' });
        await expectErr(call(other, 'agd_done', { p_id: id, p_done: true }), NOT_FOUND, { code: 'P0001' });
        await expectErr(call(other, 'agd_delete', { p_id: id, p_scope: 'group' }), NOT_FOUND, { code: 'P0001' });
        eq(await call(other, 'agd_restore', { p_ids: [id] }), []);
      }
      await call(mine, 'agd_delete', { p_id: j2.id, p_scope: 'one' });
      eq(await call(other, 'agd_restore', { p_ids: [j2.id] }), []);
      ok((await rowsOf(ctx, mine)).find((r) => r.id === j2.id).deleted_at, 'คนอื่นกู้คืนงานของฉันได้');
      eq((await call(mine, 'agd_restore', { p_ids: [j2.id] })).length, 1);
      eq((await rowsOf(ctx, mine)).map((r) => [r.id, r.title, r.done_at, r.deleted_at]), before.map((r) => [r.id, r.title, r.done_at, r.deleted_at]));
      await call(mine, 'agd_link_new', { p_kind: 'device', p_label: 'ของฉัน' });
      const link = (await call(mine, 'agd_links'))[0];
      ok(!(await call(other, 'agd_links')).some((l) => l.id === link.id), 'เห็นการเชื่อม');
      eq(await call(other, 'agd_link_off', { p_id: link.id }), false);
      eq(await call(mine, 'agd_link_off', { p_id: link.id }), true);
      await call(mine, 'agd_delete', { p_id: j1.id, p_scope: 'group' });
    }
  });

  test('ผู้ใช้ 2 คนส่ง p_req เดียวกัน: ต่างคนต่างได้งานของตัวเอง', async (ctx, st) => {
    const req = uuid();
    const args = (t) => ({ p_req: req, p_job: draft({ title: t }), p_days: ['2027-03-01'] });
    eq(titles(await call(st.a, 'agd_save', args('ของ ก'))), ['ของ ก']);
    eq(titles(await call(st.b, 'agd_save', args('ของ ข'))), ['ของ ข']);
  });

  // ----- เพิ่ม / แก้ -----
  test('เพิ่มงานวันเดียว: รูปแบบ AgendaJob ครบ ; ตัดช่องว่างหัวท้ายชื่อ ; ขึ้นบรรทัดใหม่ในรายละเอียดอยู่ครบ', async (ctx) => {
    const u = await newUser(ctx);
    const r = await save(u, { title: '  ประชุม   ทีม \n', start: '09:05', end: '10:30', note: ' บรรทัด 1\n\n  บรรทัด 2 \n', place: ' ห้องสมมุติ ', color: 5 }, ['2027-01-15']);
    eq(r.length, 1);
    const [j] = r;
    eq(Object.keys(j).sort(), jobKeys);
    eq({ ...j, id: 0, updated_at: 0 }, {
      id: 0, day: '2027-01-15', start: '09:05', end: '10:30', title: 'ประชุม   ทีม', note: ' บรรทัด 1\n\n  บรรทัด 2 \n', place: 'ห้องสมมุติ',
      color: 5, done: false, group: null, group_size: 1, updated_at: 0, ...(by ? { by: null } : {}),
    });
    ok(!Number.isNaN(Date.parse(j.updated_at)), j.updated_at);
    eq(await list(u), [j]);
    // ค่าว่าง/ไม่ส่ง = ค่าเริ่มต้น
    const [k] = await call(u, 'agd_save', { p_req: uuid(), p_job: { title: 'สั้น', start: '', end: '' }, p_days: ['2027-01-16'] });
    eq([k.start, k.end, k.note, k.place, k.color], [null, null, '', '', 0]);
  });

  test('เพิ่มหลายวัน (วันซ้ำ/ไม่เรียง): วันละ 1 งาน ชุดเดียวกัน ; ครบ 62 วันได้', async (ctx) => {
    const u = await newUser(ctx);
    const r = await save(u, { title: 'หลายวัน' }, ['2027-02-03', '2027-01-31', '2027-02-03', '2027-02-01']);
    eq(days(r), ['2027-01-31', '2027-02-01', '2027-02-03']);
    ok(r[0].group && r.every((j) => j.group === r[0].group && j.group_size === 3), JSON.stringify(r));
    const many = Array.from({ length: 62 }, (_, i) => addDays('2027-05-01', i));
    eq(days(await save(u, {}, many)), many);
    await expectErr(save(u, {}, [...many, '2028-01-01']), 'เลือกได้ครั้งละ 1-62 วัน', { code: 'P0001' });
  });

  test('ลำดับ: วัน → ทั้งวันก่อน → เวลาเริ่ม → ชื่อ ; ช่วงวันที่รวมหัวท้าย ; ช่วงผิด/ยาวเกินไม่ได้', async (ctx) => {
    const u = await newUser(ctx);
    await save(u, { title: 'b สาย', start: '13:00' }, ['2027-01-02']);
    await save(u, { title: 'b เช้า', start: '08:00' }, ['2027-01-02']);
    await save(u, { title: 'a เช้า', start: '08:00', end: '09:00' }, ['2027-01-02']);
    await save(u, { title: 'z ทั้งวัน' }, ['2027-01-02']);
    await save(u, { title: 'เที่ยงคืน', start: '00:00' }, ['2027-01-02']);
    await save(u, { title: 'วันแรก', start: '23:00' }, ['2027-01-01']);
    await save(u, { title: 'วันท้าย' }, ['2027-01-03']);
    eq(titles(await list(u, '2027-01-01', '2027-01-03')), ['วันแรก', 'z ทั้งวัน', 'เที่ยงคืน', 'a เช้า', 'b เช้า', 'b สาย', 'วันท้าย']);
    eq((await list(u, '2027-01-02', '2027-01-02')).length, 5);
    eq(await list(u, '2027-01-04', '2027-04-13'), []);
    const bad = 'ช่วงวันที่ไม่ถูกต้อง';
    await expectErr(list(u, '2027-01-01', '2027-04-12'), bad, { code: 'P0001' });
    await expectErr(list(u, '2027-01-02', '2027-01-01'), bad, { code: 'P0001' });
    await expectErr(list(u, null, '2027-01-01'), bad, { code: 'P0001' });
    await expectErr(list(u, '-infinity', 'infinity'), bad, { code: 'P0001' });
  });

  test('ตรวจค่าก่อนบันทึก: ข้อความไทย P0001 ทุกกรณี และไม่บันทึกอะไร', async (ctx) => {
    const u = await newUser(ctx);
    const D = ['2027-01-01'];
    const bad = async (job, msg, d = D) => expectErr(save(u, job, d), msg, { code: 'P0001' });
    await bad({ title: ' \n\t ' }, 'ใส่ชื่องานก่อน');
    await bad({ title: null }, 'ใส่ชื่องานก่อน');
    await bad({ title: 'ก'.repeat(201) }, 'ยาวเกิน 200 ตัวอักษร');
    await bad({ place: 'ก'.repeat(201) }, 'ยาวเกิน 200 ตัวอักษร');
    await bad({ note: 'ก'.repeat(4001) }, 'รายละเอียดยาวเกิน 4,000 ตัวอักษร');
    await bad({ end: '10:00' }, 'ใส่เวลาเริ่มก่อนเวลาเลิก');
    await bad({ end: '00:00' }, 'ใส่เวลาเริ่มก่อนเวลาเลิก');
    await bad({ start: '10:00', end: '10:00' }, 'เวลาเริ่มกับเลิกต้องไม่เท่ากัน');
    for (const t of ['24:00', '25:00', '10:60', 'เช้า', '10']) await bad({ start: t }, 'ไม่ถูกต้อง');
    for (const c of [6, -1, 1.5, 99999, 'แดง']) await bad({ color: c }, 'ไม่ถูกต้อง');
    await bad({ id: 'ไม่ใช่-uuid' }, 'ไม่ถูกต้อง');
    await bad({}, 'เลือกได้ครั้งละ 1-62 วัน', []);
    await bad({}, 'เลือกได้ครั้งละ 1-62 วัน', null);
    await bad({}, 'วันที่ไม่ถูกต้อง', ['2027-01-01', null]);
    await bad({}, 'วันที่ไม่ถูกต้อง', ['1999-12-31']);
    await bad({}, 'วันที่ไม่ถูกต้อง', ['2101-01-01']);
    await bad({}, 'วันที่ไม่ถูกต้อง', ['infinity']);
    await expectErr(call(u, 'agd_save', { p_req: null, p_job: draft(), p_days: D }), 'ข้อมูลงานไม่ถูกต้อง', { code: 'P0001' });
    for (const p of [null, [], 'x']) await expectErr(call(u, 'agd_save', { p_req: uuid(), p_job: p, p_days: D }), 'ใส่ชื่องานก่อน', { code: 'P0001' });
    eq((await rowsOf(ctx, u)).length, 0);
    // พอดีขอบ = ได้
    const [j] = await save(u, { title: 'ก'.repeat(200), place: 'ข'.repeat(200), note: 'ค'.repeat(4000), start: '23:59', end: '00:00', color: 5 }, ['2100-12-31']);
    eq([j.title.length, j.place.length, j.note.length, j.start, j.end], [200, 200, 4000, '23:59', '00:00']);
  });

  test('ข้ามคืน: เลิกน้อยกว่าเริ่ม = วันถัดไป (งานอยู่วันที่เริ่ม)', async (ctx) => {
    const u = await newUser(ctx);
    const [j] = await save(u, { start: '22:00', end: '01:30' }, ['2027-01-31']);
    eq([j.day, j.start, j.end], ['2027-01-31', '22:00', '01:30']);
    eq((await list(u, '2027-02-01', '2027-02-01')).length, 0);
  });

  test('แก้งาน: เปลี่ยนรายละเอียด + ย้ายวัน (days[0]) ; ติ๊กเสร็จไว้ยังอยู่ ; ล้างเวลาได้ ; ไม่เกิดงานใหม่', async (ctx) => {
    const u = await newUser(ctx);
    const [j] = await save(u, { title: 'เดิม', start: '10:00', end: '11:00', note: 'x' }, ['2027-01-10']);
    await call(u, 'agd_done', { p_id: j.id, p_done: true });
    const r = await save(u, { id: j.id, title: 'ใหม่', color: 3 }, ['2027-01-20']);
    eq(r.map((x) => [x.id, x.day, x.title, x.start, x.end, x.note, x.color, x.done, x.group]), [[j.id, '2027-01-20', 'ใหม่', null, null, '', 3, true, null]]);
    ok(Date.parse(r[0].updated_at) >= Date.parse(j.updated_at), 'updated_at');
    eq(days(await list(u)), ['2027-01-20']);
  });

  test('แก้งาน + เลือกหลายวัน: วันแรกที่ส่งมา = ย้ายงานเดิม วันที่เหลือ = สำเนาในชุดเดียวกัน (ยังไม่เสร็จ) ; ส่งซ้ำไม่เพิ่ม', async (ctx) => {
    const u = await newUser(ctx);
    const [j] = await save(u, { title: 'ตั้งต้น' }, ['2027-01-10']);
    await call(u, 'agd_done', { p_id: j.id, p_done: true });
    const args = { p_req: uuid(), p_job: draft({ id: j.id, title: 'แก้แล้ว' }), p_days: ['2027-01-15', '2027-01-12', '2027-01-15', '2027-01-13'] };
    const r = await call(u, 'agd_save', args);
    eq(r.map((x) => [x.day, x.id === j.id, x.done, x.title, x.group_size]), [
      ['2027-01-12', false, false, 'แก้แล้ว', 3], ['2027-01-13', false, false, 'แก้แล้ว', 3], ['2027-01-15', true, true, 'แก้แล้ว', 3]]);
    eq(new Set(r.map((x) => x.group)).size, 1);
    const again = await call(u, 'agd_save', args);
    eq(again.map((x) => [x.id, x.day, x.group]), r.map((x) => [x.id, x.day, x.group]));
    eq((await rowsOf(ctx, u)).length, 3);
    // งานที่อยู่ในชุดแล้ว เพิ่มวัน = ชุดเดิม
    const more = await save(u, { id: r[0].id, title: 'แก้แล้ว' }, ['2027-01-12', '2027-01-20']);
    eq(more.map((x) => [x.day, x.group === r[0].group, x.group_size]), [['2027-01-12', true, 4], ['2027-01-20', true, 4]]);
  });

  test('แก้ทั้งชุด: เปลี่ยนชื่อ/เวลา/โน้ต/ที่/สี ทุกวันที่ยังไม่ลบ วันไม่เปลี่ยน ติ๊กเสร็จไม่เปลี่ยน ไม่ใช้ days ; งานเดี่ยว = แก้งานเดียว ; ชุดอื่นไม่โดน', async (ctx) => {
    const u = await newUser(ctx);
    const g = await save(u, { title: 'ชุด' }, ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04']);
    const other = await save(u, { title: 'ชุดอื่น' }, ['2027-01-01', '2027-01-02']);
    await call(u, 'agd_done', { p_id: g[1].id, p_done: true });
    await call(u, 'agd_delete', { p_id: g[3].id, p_scope: 'one' });
    const job = { id: g[0].id, title: 'ชุดใหม่', start: '09:00', end: '10:00', note: 'น', place: 'ท', color: 2, scope: 'group' };
    for (const d of [['2027-03-01', '2027-03-02'], [], null]) {
      const r = await save(u, job, d);
      eq(r.map((x) => [x.id, x.day, x.title, x.start, x.end, x.note, x.place, x.color, x.done, x.group_size]),
        [0, 1, 2].map((i) => [g[i].id, g[i].day, 'ชุดใหม่', '09:00', '10:00', 'น', 'ท', 2, i === 1, 3]));
    }
    eq((await call(u, 'agd_restore', { p_ids: [g[3].id] }))[0].title, 'ชุด', 'วันที่ลบไปแล้วไม่ถูกแก้');
    eq(titles((await list(u)).filter((x) => x.group === other[0].group)), ['ชุดอื่น', 'ชุดอื่น']);
    const [s] = await save(u, { title: 'เดี่ยว' }, ['2027-01-09']);
    eq((await save(u, { id: s.id, title: 'เดี่ยวใหม่', scope: 'group' }, [])).map((x) => [x.id, x.day, x.title, x.group]), [[s.id, '2027-01-09', 'เดี่ยวใหม่', null]]);
    eq((await list(u)).length, 7);
    // แก้เฉพาะวัน (one) = วันอื่นในชุดไม่เปลี่ยน
    await save(u, { id: g[2].id, title: 'เฉพาะวัน', scope: 'one' }, ['2027-01-03']);
    eq(titles((await list(u)).filter((x) => x.group === g[0].group)), ['ชุดใหม่', 'ชุดใหม่', 'เฉพาะวัน', 'ชุด']);
  });

  test('แก้ทั้งชุด = เขียนเฉพาะช่องที่เปลี่ยน: รายละเอียด/เวลา/ที่ ที่พิมพ์แยกของวันอื่นในชุดไม่หาย', async (ctx) => {
    const u = await newUser(ctx);
    const g = await save(u, { title: 'ถ่ายงาน' }, ['2027-01-04', '2027-01-05', '2027-01-06']);
    await save(u, { id: g[1].id, title: 'ถ่ายงาน', note: 'รายละเอียด ข', place: 'ห้อง 2', start: '10:00', color: 4 }, ['2027-01-05']);
    await save(u, { id: g[2].id, title: 'ถ่ายงาน', note: 'รายละเอียด ค' }, ['2027-01-06']);
    const view = (r) => r.map((x) => [x.title, x.start, x.end, x.note, x.place, x.color]);
    eq(view(await save(u, { id: g[0].id, title: 'ถ่ายงานใหม่', scope: 'group' }, [])), [['ถ่ายงานใหม่', null, null, '', '', 0],
      ['ถ่ายงานใหม่', '10:00', null, 'รายละเอียด ข', 'ห้อง 2', 4], ['ถ่ายงานใหม่', null, null, 'รายละเอียด ค', '', 0]]);
    // เปลี่ยนเวลาทั้งชุด = เริ่ม+เลิกไปคู่กัน ; ช่องอื่นของวันอื่นคงเดิม
    eq(view(await save(u, { id: g[0].id, title: 'ถ่ายงานใหม่', start: '08:00', end: '09:00', scope: 'group' }, [])), [['ถ่ายงานใหม่', '08:00', '09:00', '', '', 0],
      ['ถ่ายงานใหม่', '08:00', '09:00', 'รายละเอียด ข', 'ห้อง 2', 4], ['ถ่ายงานใหม่', '08:00', '09:00', 'รายละเอียด ค', '', 0]]);
    // ล้างช่องที่เปิดอยู่ให้ว่าง = ล้างทุกวัน (ตั้งใจเปลี่ยน)
    eq((await save(u, { id: g[1].id, title: 'ถ่ายงานใหม่', start: '08:00', end: '09:00', place: 'ห้อง 2', color: 4, scope: 'group' }, [])).map((x) => x.note), ['', '', '']);
  });

  test('แก้จากหน้าจอที่ค้างข้อมูลเก่า (was): ช่องที่อีกเครื่องเพิ่งพิมพ์ไม่โดนทับ ; วันที่เพิ่มได้ค่าล่าสุด ; ส่งซ้ำได้ผลเดิม', async (ctx) => {
    const u = await newUser(ctx);
    const [j] = await save(u, { title: 'ประชุม', start: '09:00' }, ['2027-01-10']);
    const was = { title: 'ประชุม', note: '', place: '', color: 0, start_min: 540, end_min: null };
    await save(u, { id: j.id, title: 'ประชุม', note: 'พิมพ์จากไอโฟน', start: '09:30' }, ['2027-01-10']);
    const args = { p_req: uuid(), p_job: draft({ id: j.id, title: 'ประชุม', start: '09:00', color: 3, scope: 'one', was }), p_days: ['2027-01-10', '2027-01-11'] };
    for (let i = 0; i < 2; i += 1) {
      eq((await call(u, 'agd_save', args)).map((x) => [x.day, x.title, x.start, x.note, x.color]),
        [['2027-01-10', 'ประชุม', '09:30', 'พิมพ์จากไอโฟน', 3], ['2027-01-11', 'ประชุม', '09:30', 'พิมพ์จากไอโฟน', 3]]);
    }
    eq((await rowsOf(ctx, u)).length, 2);
  });

  test('เพิ่มวันให้ชุดเดิม: วันที่ชุดนั้นมีงานอยู่แล้วไม่ได้งานซ้ำ (หน้าจอรู้แค่เดือนที่เปิดดู) ; วันที่ลบไปแล้วเพิ่มใหม่ได้', async (ctx) => {
    const u = await newUser(ctx);
    const g = await save(u, { title: 'รายสัปดาห์' }, ['2027-01-12', '2027-02-09', '2027-02-16']);
    await call(u, 'agd_delete', { p_id: g[2].id, p_scope: 'one' });
    await save(u, { id: g[0].id, title: 'รายสัปดาห์' }, ['2027-01-12', '2027-02-09', '2027-02-16', '2027-02-23']);
    eq(days(await list(u)), ['2027-01-12', '2027-02-09', '2027-02-16', '2027-02-23']);
    eq((await list(u)).map((x) => x.group_size), [4, 4, 4, 4]);
  });

  test('ย้ายงานไปทับวันของงานที่เพิ่มพร้อมกันได้ (unique ใช้วันที่ขอ ไม่ใช่วันปัจจุบัน) และส่งคำสั่งเพิ่มเดิมซ้ำหลังย้ายก็ไม่เพิ่ม', async (ctx) => {
    const u = await newUser(ctx);
    const args = { p_req: uuid(), p_job: draft({ title: 'คู่' }), p_days: ['2027-01-01', '2027-01-02'] };
    const [a, b] = await call(u, 'agd_save', args);
    eq(days(await save(u, { id: a.id, title: 'คู่' }, ['2027-01-02'])), ['2027-01-02']);
    eq((await call(u, 'agd_save', args)).map((x) => x.id).sort(), [a.id, b.id].sort());
    eq((await rowsOf(ctx, u)).length, 2);
  });

  // ----- ส่งซ้ำ / พร้อมกัน -----
  test('ส่ง p_req เดิมซ้ำ: เพิ่มครั้งเดียว ได้แถวเดิม ; ลบแล้วส่งซ้ำไม่โผล่กลับมา', async (ctx) => {
    const u = await newUser(ctx);
    const args = { p_req: uuid(), p_job: draft({ title: 'ครั้งเดียว' }), p_days: ['2027-01-01', '2027-01-02'] };
    const first = await call(u, 'agd_save', args);
    for (let i = 0; i < 3; i += 1) eq(await call(u, 'agd_save', args), first);
    eq((await rowsOf(ctx, u)).length, 2);
    await call(u, 'agd_delete', { p_id: first[0].id, p_scope: 'group' });
    eq(await call(u, 'agd_save', args), []);
    eq((await rowsOf(ctx, u)).length, 2);
  });

  test('กดพร้อมกัน: อีกคำสั่งที่ยังไม่ commit ถือคิวของคนนั้น (ต้องรอ) คนอื่นไม่ต้องรอ ; commit แล้วได้แถวเดียวกัน ; ล้มเหลวแล้วส่งซ้ำ = เพิ่มจริง', async (ctx, st) => {
    const u = await newUser(ctx);
    const args = { p_req: uuid(), p_job: draft({ title: 'พร้อมกัน' }), p_days: ['2027-01-01', '2027-01-02'] };
    const held = await hold(ctx, u, 'agd_save', args, 'agd1');
    try {
      eq(await queueFree(ctx, u), false);
      eq(await queueFree(ctx, st.b), true);
      eq((await save(st.b, {}, ['2027-03-20'])).length, 1);
      eq(await list(u), [], 'อ่านได้โดยไม่ต้องรอ');
    } finally { await ctx.db.exec(`commit prepared 'agd1'`); }
    eq(await queueFree(ctx, u), true);
    eq(await call(u, 'agd_save', args), held);
    eq((await rowsOf(ctx, u)).length, 2);

    const args2 = { p_req: uuid(), p_job: draft({ title: 'ล้มเหลว' }), p_days: ['2027-01-05'] };
    await hold(ctx, u, 'agd_save', args2, 'agd2');
    await ctx.db.exec(`rollback prepared 'agd2'`);
    eq((await call(u, 'agd_save', args2)).length, 1);
    eq((await rowsOf(ctx, u)).length, 3);

    // ทุกคำสั่งที่เขียน เข้าคิวเดียวกัน (กันสองคำสั่งล็อกแถวไขว้กัน)
    for (const [fn, a] of [['agd_done', { p_id: held[0].id, p_done: true }], ['agd_delete', { p_id: held[0].id, p_scope: 'group' }],
      ['agd_restore', { p_ids: held.map((x) => x.id) }], ['agd_link_new', { p_kind: 'device', p_label: '' }]]) {
      await hold(ctx, u, fn, a, 'agd3');
      eq(await queueFree(ctx, u), false, fn);
      await ctx.db.exec(`commit prepared 'agd3'`);
    }
    // เข้าคิวก่อนอ่านข้อมูลเสมอ (บรรทัดแรกของ declare)
    const src = await ctx.pg.all(`select proname as n, prosrc as s from pg_proc where proname = any ($1)`, [['agd_save', 'agd_done', 'agd_delete', 'agd_restore', 'agd_link_new']]);
    eq(src.length, 5);
    for (const x of src) ok(/^\s*declare\s+\w+ [\w.]+ := (agd__get\()?agd__owner\((p_token|null), true\)/.test(x.s), x.n);
  });

  // ----- ติ๊ก / ลบ / กู้คืน -----
  test('ติ๊กเสร็จ/ยกเลิก: คืนงานนั้น ; ติ๊กซ้ำเวลาเดิม ; ลบแล้วติ๊กไม่ได้', async (ctx) => {
    const u = await newUser(ctx);
    const [j, k] = await save(u, {}, ['2027-01-01', '2027-01-02']);
    const r = await call(u, 'agd_done', { p_id: j.id, p_done: true });
    eq([Array.isArray(r), Object.keys(r).sort(), r.id, r.done, r.group_size], [false, jobKeys, j.id, true, 2]);
    const at = (await rowsOf(ctx, u))[0].done_at;
    await call(u, 'agd_done', { p_id: j.id, p_done: true });
    eq((await rowsOf(ctx, u)).map((x) => x.done_at), [at, null]);
    eq((await call(u, 'agd_done', { p_id: j.id, p_done: false })).done, false);
    await call(u, 'agd_delete', { p_id: k.id, p_scope: 'one' });
    await expectErr(call(u, 'agd_done', { p_id: k.id, p_done: true }), NOT_FOUND, { code: 'P0001' });
  });

  test('ลบ 1 วัน / ทั้งชุด + กู้คืน: คืน id ที่ลบ ; group_size ลดตาม ; ลบซ้ำ = ไม่พบ ; กู้คืนซ้ำได้ ; ขอบเขตแปลก = ลบแค่วันเดียว', async (ctx) => {
    const u = await newUser(ctx);
    const g = await save(u, { title: 'ชุดลบ' }, ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04']);
    const ids = g.map((x) => x.id);
    eq(await call(u, 'agd_delete', { p_id: ids[0], p_scope: 'one' }), [ids[0]]);
    eq((await list(u)).map((x) => [x.id, x.group_size]), ids.slice(1).map((id) => [id, 3]));
    eq(await search(u, 'ชุดลบ'), await list(u));
    await expectErr(call(u, 'agd_delete', { p_id: ids[0], p_scope: 'one' }), NOT_FOUND, { code: 'P0001' });
    eq((await call(u, 'agd_delete', { p_id: ids[1], p_scope: 'group' })).sort(), ids.slice(1).sort());
    eq(await list(u), []);
    const back = await call(u, 'agd_restore', { p_ids: ids.slice(1) });
    eq(back.map((x) => [x.id, x.day, x.group_size]), g.slice(1).map((x) => [x.id, x.day, 3]));
    eq(days(await call(u, 'agd_restore', { p_ids: [...ids, uuid()] })), days(g));
    eq((await list(u)).map((x) => x.id), ids);
    eq(await call(u, 'agd_delete', { p_id: ids[2], p_scope: 'อื่น' }), [ids[2]]);
    eq(await call(u, 'agd_delete', { p_id: ids[3], p_scope: null }), [ids[3]]);
    // งานเดี่ยว scope group = ลบงานเดียว
    const [s] = await save(u, {}, ['2027-02-01']);
    const [s2] = await save(u, {}, ['2027-02-01']);
    eq(await call(u, 'agd_delete', { p_id: s.id, p_scope: 'group' }), [s.id]);
    ok((await list(u)).some((x) => x.id === s2.id), 'งานเดี่ยวอื่นต้องไม่หาย');
  });

  test('งานที่ลบเกิน 30 วัน: ลบถาวรตอนบันทึกครั้งถัดไป เฉพาะของคนนั้น ; ไม่ถึง 30 วันยังกู้ได้', async (ctx) => {
    const u = await newUser(ctx);
    const w = await newUser(ctx);
    const age = async (s, title, n) => {
      const [j] = await save(s, { title }, ['2027-01-01']);
      await ctx.pg.query(`update public.agd_jobs set deleted_at = now() - make_interval(days => $2) where id = $1`, [j.id, n]);
      return j.id;
    };
    const fresh = await age(u, 'เพิ่งลบ', 29);
    await age(w, 'ของคนอื่น', 40);
    await age(u, 'ลบนานแล้ว', 31);
    eq(titles(await rowsOf(ctx, u)).sort(), ['ลบนานแล้ว', 'เพิ่งลบ'].sort());
    await save(u, { title: 'บันทึกใหม่' }, ['2027-01-02']);
    eq(titles(await rowsOf(ctx, u)).sort(), ['บันทึกใหม่', 'เพิ่งลบ'].sort());
    eq((await rowsOf(ctx, w)).length, 1);
    eq(titles(await call(u, 'agd_restore', { p_ids: [fresh] })), ['เพิ่งลบ']);
  });

  // ----- ค้นหา -----
  test('ค้นหา: ชื่อ/รายละเอียด/สถานที่ ไม่สนตัวพิมพ์ ; % _ \\ = ตัวอักษรธรรมดา ; ว่าง = ไม่มีผล ; ไม่เจองานที่ลบ', async (ctx) => {
    const u = await newUser(ctx);
    await save(u, { title: 'Meeting ลูกค้า' }, ['2027-01-01']);
    await save(u, { title: 'ลด 50% วันนี้' }, ['2027-01-02']);
    await save(u, { title: 'ไฟล์ a_b', note: 'เส้นทาง C:\\งาน' }, ['2027-01-03']);
    await save(u, { title: 'อื่นๆ', place: 'Bangkok Hall' }, ['2027-01-04']);
    const [d] = await save(u, { title: 'Meeting ลบแล้ว' }, ['2027-01-05']);
    await call(u, 'agd_delete', { p_id: d.id, p_scope: 'one' });
    eq(titles(await search(u, '  mEETing ')), ['Meeting ลูกค้า']);
    eq(titles(await search(u, '%')), ['ลด 50% วันนี้']);
    eq(titles(await search(u, '_')), ['ไฟล์ a_b']);
    eq(titles(await search(u, '\\')), ['ไฟล์ a_b']);
    eq(titles(await search(u, 'bangkok h')), ['อื่นๆ']);
    eq(await search(u, "' or 1=1 --"), []);
    for (const q of ['', '   ', null]) eq(await search(u, q), []);
  });

  test('ค้นหา: งานที่จะถึงใกล้สุดก่อน (รวมวันนี้) แล้วงานที่เพิ่งผ่าน ; ไม่เกิน 100 รายการ', async (ctx, st) => {
    const u = await newUser(ctx);
    const at = [-400, -2, -1, 0, 1, 40, 400];
    for (const n of at) await save(u, { title: `นัด ${n}`, start: '10:00' }, [addDays(st.today, n)]);
    await save(u, { title: 'นัด 0 ทั้งวัน' }, [st.today]);
    eq(titles(await search(u, 'นัด')), ['นัด 0 ทั้งวัน', 'นัด 0', 'นัด 1', 'นัด 40', 'นัด 400', 'นัด -1', 'นัด -2', 'นัด -400']);
    await bulk(ctx, u, 150);
    eq((await search(u, 'งานจำนวน')).length, 100);
  });

  // ----- เพดาน -----
  test('เพดาน 20,000 งานต่อคน: เต็มแล้วเพิ่ม/กู้คืนไม่ได้ (ไม่บันทึกครึ่งๆ) แต่แก้/ลบได้ ; คนอื่นไม่กระทบ', async (ctx) => {
    const u = await newUser(ctx);
    await bulk(ctx, u, 19998);
    const [a, b] = await save(u, { title: 'สองงานสุดท้าย' }, ['2027-01-01', '2027-01-02']);
    const live = async () => (await ctx.pg.one(`select count(*)::int as n from public.agd_jobs where owner = $1 and deleted_at is null`, [u.uid])).n;
    eq(await live(), 20000);
    const cap = 'เก็บได้ไม่เกิน 20,000 งาน';
    await expectErr(save(u, {}, ['2027-01-03']), cap, { code: 'P0001' });
    await expectErr(save(u, { id: a.id, title: 'แก้+เพิ่ม' }, ['2027-01-01', '2027-01-04']), cap, { code: 'P0001' });
    eq(titles(await list(u)), ['สองงานสุดท้าย', 'สองงานสุดท้าย']);
    eq((await save(u, { id: a.id, title: 'แก้ได้' }, ['2027-01-09'])).length, 1);
    await call(u, 'agd_delete', { p_id: b.id, p_scope: 'one' });
    await save(u, { title: 'แทนที่' }, ['2027-01-03']);
    await expectErr(call(u, 'agd_restore', { p_ids: [b.id] }), cap, { code: 'P0001' });
    eq(await live(), 20000);
    eq((await call(u, 'agd_restore', { p_ids: [a.id] })).length, 1, 'กู้คืนงานที่ไม่ได้ลบ = ไม่ติดเพดาน');
    eq((await save(await newUser(ctx), {}, ['2027-01-03'])).length, 1);
  });

  // ----- เครื่องที่จำไว้ / widget -----
  test('โทเคน: รูปแบบ d_/w_ + 64 ตัว ไม่ซ้ำ ; เก็บเฉพาะ sha256 ; รายการเรียงใหม่สุดก่อน ; ยกเลิกแล้วหายจากรายการ', async (ctx) => {
    const u = await newUser(ctx);
    const t1 = await call(u, 'agd_link_new', { p_kind: 'device', p_label: `  ${'ย'.repeat(100)}  ` });
    await ctx.pg.query(`update public.agd_links set created_at = created_at - interval '1 minute' where owner = $1`, [u.uid]);
    const t2 = await call(u, 'agd_link_new', { p_kind: 'widget', p_label: null });
    ok(/^d_[0-9a-f]{64}$/.test(t1) && /^w_[0-9a-f]{64}$/.test(t2), `${t1.length} ${t2.length}`);
    ok(t1.slice(2) !== t2.slice(2), 'โทเคนซ้ำ');
    const raw = await ctx.pg.all(`select *, encode(token_hash, 'hex') as h, encode(sha256(convert_to(case kind when 'device' then $2 else $3 end, 'UTF8')), 'hex') as want
                                    from public.agd_links where owner = $1`, [u.uid, t1, t2]);
    eq(raw.map((x) => x.h), raw.map((x) => x.want));
    ok(!JSON.stringify(raw).includes(t1.slice(2)) && !JSON.stringify(raw).includes(t2.slice(2)), 'เก็บตัวโทเคนไว้');
    const l = await call(u, 'agd_links');
    eq(l.map((x) => [Object.keys(x).sort(), x.kind, x.label.length, x.last_used_at]), [
      [['created_at', 'id', 'kind', 'label', 'last_used_at'], 'widget', 0, null],
      [['created_at', 'id', 'kind', 'label', 'last_used_at'], 'device', 80, null]]);
    eq(await call(u, 'agd_link_off', { p_id: l[0].id }), true);
    eq(await call(u, 'agd_link_off', { p_id: l[0].id }), false);
    eq((await call(u, 'agd_links')).map((x) => x.kind), ['device']);
    await expectErr(call(u, 'agd_link_new', { p_kind: 'อื่น', p_label: '' }), /./);
    await expectErr(call(u, 'agd_link_new', { p_kind: null, p_label: '' }), /./);
    eq((await call(u, 'agd_links')).length, 1);
  });

  test('โทเคนใช้ได้ครบทุกคำสั่งผ่านเซิร์ฟเวอร์ เห็นเฉพาะงานของเจ้าของ ; จัดการการเชื่อมด้วยโทเคนไม่ได้', async (ctx, st) => {
    const u = await newUser(ctx, { agenda: true }, 'staff', ' เจ้าของสมมุติ ');
    const p_token = await call(u, 'agd_link_new', { p_kind: 'device', p_label: 'เครื่อง' });
    const w = await call(u, 'agd_link_new', { p_kind: 'widget', p_label: 'วิดเจ็ต' });
    const s = ctx.service;
    eq(await call(s, 'agd_ping', { p_token }), { name: 'เจ้าของสมมุติ', kind: 'device', today: st.today });
    eq((await call(s, 'agd_ping', { p_token: w })).kind, 'widget');
    const [j] = await save(s, { title: 'ผ่านเครื่อง' }, ['2027-01-01'], { p_token });
    eq(await list(u), [j]);
    eq(await list(s, '2027-01-01', '2027-01-31', { p_token: w }), [j]);
    eq(await search(s, 'เครื่อง', { p_token }), [j]);
    eq((await call(s, 'agd_done', { p_id: j.id, p_done: true, p_token: w })).done, true);
    eq(await call(s, 'agd_delete', { p_id: j.id, p_scope: 'one', p_token }), [j.id]);
    eq((await call(s, 'agd_restore', { p_ids: [j.id], p_token })).length, 1);
    const [other] = await save(st.b, { title: 'ของคนอื่น' }, ['2027-01-01']);
    await expectErr(call(s, 'agd_done', { p_id: other.id, p_done: true, p_token }), NOT_FOUND, { code: 'P0001' });
    await call(st.b, 'agd_delete', { p_id: other.id, p_scope: 'one' });
    for (const [fn, a] of [['agd_links', {}], ['agd_link_new', { p_kind: 'device', p_label: '' }], ['agd_link_off', { p_id: uuid() }]]) {
      await expectErr(call(s, fn, a), NO_PERM, { code: '42501' });
    }
  });

  test('โทเคนจากเบราว์เซอร์ (ผู้ใช้ที่ล็อกอิน แม้เป็นเจ้าของ/แอดมิน) ใช้ไม่ได้ ; โทเคนผิด/ว่าง/ยกเลิกแล้ว = 28000', async (ctx, st) => {
    const u = await newUser(ctx);
    const p_token = await call(u, 'agd_link_new', { p_kind: 'device', p_label: '' });
    for (const s of [u, st.b, st.admin1]) {
      await expectErr(call(s, 'agd_ping', { p_token }), BAD_TOKEN, { code: '28000' });
      await expectErr(save(s, {}, ['2027-01-01'], { p_token }), BAD_TOKEN, { code: '28000' });
    }
    await expectErr(call(ctx.anon, 'agd_ping', { p_token }), 'permission denied', { code: '42501' });
    await expectErr(call(ctx.pg, 'agd_ping', { p_token }), BAD_TOKEN, { code: '28000' });
    for (const t of ['', 'd_', `d_${'0'.repeat(64)}`, p_token.toUpperCase(), `w_${p_token.slice(2)}`, `${p_token} `]) {
      await expectErr(call(ctx.service, 'agd_ping', { p_token: t }), BAD_TOKEN, { code: '28000' });
    }
    eq((await call(ctx.service, 'agd_ping', { p_token })).kind, 'device');
    await call(u, 'agd_link_off', { p_id: (await call(u, 'agd_links'))[0].id });
    await expectErr(list(ctx.service, '2027-01-01', '2027-01-02', { p_token }), BAD_TOKEN, { code: '28000' });
    eq((await rowsOf(ctx, u)).length, 0);
  });

  test('เจ้าของโทเคนหมดสิทธิ์ agenda = ใช้ไม่ได้ (42501) จนกว่าจะได้สิทธิ์คืน ; แอดมินไม่ต้องมี agenda', async (ctx) => {
    const u = await newUser(ctx);
    const p_token = await call(u, 'agd_link_new', { p_kind: 'widget', p_label: '' });
    const set = (sql) => ctx.pg.query(`update public.user_profiles set ${sql} where id = $1`, [u.uid]);
    await call(ctx.service, 'agd_ping', { p_token });
    for (const p of [`'{"agenda": false}'`, `'{"agenda": "true"}'`, `'{}'`, 'null']) {
      await set(`permissions = ${p}::jsonb`);
      await expectErr(call(ctx.service, 'agd_ping', { p_token }), NO_PERM, { code: '42501' });
    }
    await set(`role = 'admin'`);
    eq((await call(ctx.service, 'agd_ping', { p_token })).kind, 'widget');
    await set(`role = 'staff', permissions = '{"agenda": true}'::jsonb`);
    eq((await call(ctx.service, 'agd_ping', { p_token })).kind, 'widget');
  });

  test('ใช้ล่าสุด: บันทึกไม่ถี่กว่าชั่วโมงละครั้ง', async (ctx) => {
    const u = await newUser(ctx);
    const p_token = await call(u, 'agd_link_new', { p_kind: 'widget', p_label: '' });
    const last = async () => (await call(u, 'agd_links'))[0].last_used_at;
    const back = (m) => ctx.pg.query(`update public.agd_links set last_used_at = now() - make_interval(mins => $2) where owner = $1`, [u.uid, m]);
    eq(await last(), null);
    await list(ctx.service, '2027-01-01', '2027-01-02', { p_token });
    const first = await last();
    ok(first && Math.abs(Date.now() - Date.parse(first)) < 120000, String(first));
    await list(ctx.service, '2027-01-01', '2027-01-02', { p_token });
    eq(await last(), first);
    await back(59);
    const b59 = await last();
    await call(ctx.service, 'agd_ping', { p_token });
    eq(await last(), b59);
    await back(61);
    await call(ctx.service, 'agd_ping', { p_token });
    ok(Date.now() - Date.parse(await last()) < 120000, 'เกินชั่วโมงแล้วต้องบันทึกใหม่');
  });

  test('เพดาน 20 การเชื่อมต่อคน: ครบแล้วต้องยกเลิกก่อน ; ที่ยกเลิกไม่นับ ; คนอื่นไม่กระทบ', async (ctx) => {
    const u = await newUser(ctx);
    const add = (s) => call(s, 'agd_link_new', { p_kind: 'device', p_label: '' });
    for (let i = 0; i < 20; i += 1) await add(u);
    await expectErr(add(u), 'เชื่อมไว้ครบ 20 แล้ว', { code: 'P0001' });
    const l = await call(u, 'agd_links');
    eq(l.length, 20);
    await call(u, 'agd_link_off', { p_id: l[5].id });
    await add(u);
    await expectErr(add(u), 'เชื่อมไว้ครบ 20 แล้ว');
    await add(await newUser(ctx));
  });
}
