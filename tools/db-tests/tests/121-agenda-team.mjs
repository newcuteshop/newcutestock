// supabase-fix-35 (24/12/2569 ตารางงานร่วมกัน) — บอส: "ผมกับแฟนต้องเห็นและแก้งานของกันได้ทุกงาน มีชื่อคนลงงาน"
//   ติดตั้ง: ตารางตรวจผลถูกต้องทุกแถว · งานเดิมไม่เปลี่ยนแม้แต่ช่องเดียว · รันซ้ำ/CRLF กลุ่มไม่หาย · รัน fix-34 ซ้ำแล้วรัน fix-35 ตาม = กลับมาใช้ร่วมกัน · ไม่มี fix-34 = หยุด
//   ในกลุ่ม: เห็น ค้น แก้ (วันเดียว/ทั้งชุด/ย้าย/เพิ่มวัน) ติ๊ก ลบ กู้คืน งานของกันได้ ทั้งแบบเข้าสู่ระบบและแบบโทเคน · เจ้าของงานคือคนลงงานเสมอ
//   นอกกลุ่ม/กลุ่มอื่น: ไม่เห็นอะไรเลย เดา id ก็ไม่ได้ · จัดกลุ่ม: แอดมินเท่านั้น คนอื่นออกเองได้ · อยู่ในกลุ่ม = ลบบัญชีไม่ได้
//   คนที่ไม่ได้ใช้ร่วมกับใคร: ทุกข้อของ fix-34 ต้องได้ผลเดิม (registerCommon ของ 120-agenda.mjs)
// ชื่อทั้งหมดในไฟล์นี้แต่งขึ้น
import { installTsxHooks } from '../../seat-tests/lib/tsx-hooks.mjs';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid } from '../run.mjs';
import {
  EARLIER, FIX27, FIX34, HELPERS, NOT_FOUND, NO_PERM, PUBLIC_FNS, registerCommon, setup as setup34,
  allOk, bulk, call, checkRows, days, draft, hold, list, newUser, rowsOf, save, search, selfCheckSql, sqlText, titles,
} from './120-agenda.mjs';

export const dbOptions = { preparedTransactions: 4 };
export const setup = setup34;

const FIX35 = 'supabase-fix-35-agenda-team.sql';
const TEAM_FNS = ['agd_team_add', 'agd_team_get', 'agd_team_off'];
const ADMIN_ONLY = 'เฉพาะแอดมิน';

const get = (s) => call(s, 'agd_team_get');
const add = (s, who) => call(s, 'agd_team_add', { p_user: who?.uid ?? who });
const off = (s, who) => call(s, 'agd_team_off', { p_user: who?.uid ?? who });
const names = (r) => r.members.map((m) => m.name);
const edit = (s, j, over, d = [j.day], extra = {}) => save(s, { id: j.id, title: j.title, start: j.start, end: j.end, note: j.note, place: j.place, color: j.color, ...over }, d, extra);
const everything = (ctx) => ctx.pg.all('select to_jsonb(j) as j from public.agd_jobs j order by j.id');
const links = (ctx) => ctx.pg.all('select to_jsonb(l) as l from public.agd_links l order by l.id');
const teamRows = (ctx) => ctx.pg.all('select user_id, team from public.agd_team order by user_id');

/** แอดมิน + คู่ที่ใช้ตารางเดียวกันแล้ว (คนใหม่ทุกข้อ ไม่ปนกับข้ออื่น) */
async function pair(ctx, n1 = 'บอสสมมุติ', n2 = 'แฟนสมมุติ') {
  const a = await newUser(ctx, {}, 'admin', n1);
  const b = await newUser(ctx, { agenda: true }, 'staff', n2);
  await add(a, b);
  return { a, b };
}

export function register(test) {
  // ----- ติดตั้ง -----
  test('ไฟล์ SQL สั้นกว่า 16,000 ไบต์ ; ตารางตรวจผล 4 แถวถูกต้อง', async (ctx) => {
    const size = Buffer.byteLength(await sqlText(FIX35), 'utf8');
    ok(size < 16000, `ไฟล์ยาว ${size} ไบต์`);
    const res = ctx.loadResults[FIX35];
    eq(Object.keys(res.at(-1).rows[0]), ['ลำดับ', 'รายการ', 'ผล']);
    eq(checkRows(res).map(([n]) => n), [1, 2, 3, 4]);
    ok(allOk(checkRows(res)), JSON.stringify(res.at(-1).rows));
  });

  test('ติดตั้งทับระบบที่มีงานอยู่แล้ว: งาน/การเชื่อมเดิมเหมือนเดิมทุกช่อง ไม่มีใครอยู่ในกลุ่ม โทเคนเดิมใช้ได้ ; รันซ้ำ + CRLF กลุ่มและงานไม่หาย', async () => {
    const c = await createDb({ upTo: FIX34 });
    try {
      const a = await newUser(c, {}, 'admin', 'แอดมินสมมุติ');
      const b = await newUser(c, { agenda: true }, 'staff', 'พนักงานสมมุติ');
      const [j1] = await save(a, { title: 'งานเก่า ก', start: '09:00', end: '10:00', note: 'โน้ต', place: 'ที่', color: 3 }, ['2027-01-05', '2027-01-06']);
      const [j2] = await save(b, { title: 'งานเก่า ข' }, ['2027-01-05']);
      await call(a, 'agd_done', { p_id: j1.id, p_done: true });
      const [gone] = await save(b, { title: 'ลบไปแล้ว' }, ['2027-01-07']);
      await call(b, 'agd_delete', { p_id: gone.id, p_scope: 'one' });
      const p_token = await call(b, 'agd_link_new', { p_kind: 'device', p_label: 'เครื่องเดิม' });
      const before = [await everything(c), await links(c)];
      const lists = [await list(a), await list(b)];
      ok(allOk(checkRows(await loadSqlFile(c, FIX35))), 'ติดตั้ง');
      eq([await everything(c), await links(c)], before, 'ข้อมูลเดิม');
      eq(await teamRows(c), []);
      eq([await list(a), await list(b)], lists.map((l) => l.map((x) => ({ ...x, by: null }))), 'ต่างคนต่างเห็นของตัวเองเหมือนเดิม');
      eq(titles(await list(c.service, '2027-01-01', '2027-01-31', { p_token })), ['งานเก่า ข']);

      await add(a, b);
      const team = await teamRows(c);
      eq([team.length, titles(await list(b))], [2, ['งานเก่า ข', 'งานเก่า ก', 'งานเก่า ก']], 'งานเก่าเห็นด้วย');
      const shared = await list(a);
      const old = [await everything(c), await links(c)];
      for (let i = 0; i < 2; i += 1) ok(allOk(checkRows(await loadSqlFile(c, FIX35))), `รันซ้ำ ${i + 1}`);
      ok(allOk(checkRows(await c.db.exec((await sqlText(FIX35)).replace(/\n/g, '\r\n')))), 'CRLF');
      eq([await everything(c), await links(c), await teamRows(c), await list(a)], [...old, team, shared], 'หลังรันซ้ำ');
      eq(titles(await call(a, 'agd_restore', { p_ids: [gone.id, j2.id] })), ['งานเก่า ข', 'ลบไปแล้ว'], 'งานที่ลบก่อนติดตั้งยังกู้ได้');
    } finally { await c.db.close(); }
  });

  test('รัน fix-34 ซ้ำ = ต่างคนต่างเห็นของตัวเองชั่วคราว (งานไม่หาย ไม่รั่ว) ; รัน fix-35 ตามแล้วกลับมาใช้ร่วมกันเอง', async () => {
    const c = await createDb();
    try {
      const { a, b } = await pair(c);
      await save(a, { title: 'ของบอส' }, ['2027-01-05']);
      await save(b, { title: 'ของแฟน' }, ['2027-01-05']);
      const rows = await everything(c);
      await loadSqlFile(c, FIX34);
      eq([titles(await list(a)), titles(await list(b))], [['ของบอส'], ['ของแฟน']]);
      eq(checkRows(await c.db.exec(await selfCheckSql(FIX35))).map(([, v]) => v), ['ถูกต้อง', 'ถูกต้อง', 'ถูกต้อง', 'ผิด - รันไฟล์นี้ซ้ำ'], 'ตารางตรวจผลจับได้ว่าฟังก์ชันถูก fix-34 ทับ');
      ok(allOk(checkRows(await loadSqlFile(c, FIX35))), 'fix-35 หลัง fix-34');
      eq((await list(a)).map((x) => [x.title, x.by]), [['ของบอส', 'บอสสมมุติ'], ['ของแฟน', 'แฟนสมมุติ']]);
      eq(await list(b), await list(a));
      eq(await everything(c), rows);
    } finally { await c.db.close(); }
  });

  test('ยังไม่รัน fix-34: หยุดด้วยข้อความไทย ไม่สร้างอะไร ; รัน fix-34 แล้วติดตั้งได้', async () => {
    const early = await createDb({ upTo: 'supabase-fix-33-seating-plan.sql' });
    try {
      await expectErr(loadSqlFile(early, FIX35), 'ต้องรัน supabase-fix-34-agenda.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)');
      eq(await early.pg.one(`select (select count(*)::int from pg_class where relname like 'agd\\_%') as t,
                                    (select count(*)::int from pg_proc where proname like 'agd\\_%') as f`), { t: 0, f: 0 });
      await loadSqlFile(early, FIX34);
      ok(allOk(checkRows(await loadSqlFile(early, FIX35))), 'หลัง fix-34');
      const { a, b } = await pair(early);
      await save(b, { title: 'ใช้ได้ทันที' }, ['2027-01-01']);
      eq(titles(await list(a)), ['ใช้ได้ทันที']);
    } finally { await early.db.close(); }
  });

  test('ตารางตรวจผลของไฟล์เดิม และของไฟล์นี้ ยังถูกต้องหลังรัน fix-27 ซ้ำ', async (ctx) => {
    ok(allOk(checkRows(await loadSqlFile(ctx, FIX27))), 'fix-27');
    for (const f of [...EARLIER, FIX35]) {
      const rows = checkRows(await ctx.db.exec(await selfCheckSql(f)));
      ok(allOk(rows), `${f}: ${JSON.stringify(rows.filter(([, v]) => !String(v).startsWith('ถูกต้อง')))}`);
    }
  });

  test('Supabase แบบไม่ให้สิทธิ์ตารางอัตโนมัติ: ตารางตรวจผลถูกต้อง ใช้งานได้ ; ตารางกลุ่มอ่านตรงได้เฉพาะเซิร์ฟเวอร์ (หน้าจัดการผู้ใช้ใช้ตอนลบบัญชี)', async (ctx, st) => {
    const c = await createDb({ tableGrants: 'none', upTo: FIX34 });
    try {
      // โปรเจกต์ใหม่ไม่ให้สิทธิ์ตารางใหม่แม้แต่ service_role → ไฟล์นี้ต้องให้เอง
      await c.pg.query('alter default privileges in schema public revoke all on tables from service_role');
      const rows = checkRows(await loadSqlFile(c, FIX35));
      ok(allOk(rows), JSON.stringify(rows));
      const p = await pair(c);
      await save(p.b, { title: 'งาน' }, ['2027-01-01']);
      eq((await list(p.a)).length, 1);
      eq(await c.service.all('select user_id from public.agd_team where user_id = $1', [p.b.uid]), [{ user_id: p.b.uid }]);
      for (const s of [c.anon, p.a, p.b]) await expectErr(s.query('select * from public.agd_team'), 'permission denied', { code: '42501' });
    } finally { await c.db.close(); }
    const { a } = await pair(ctx);
    for (const s of [ctx.anon, st.a, a]) {
      for (const sql of ['select * from public.agd_team', 'delete from public.agd_team', `insert into public.agd_team (user_id, team) values ('${st.a.uid}', '${uuid()}')`,
        `update public.agd_team set team = '${uuid()}'`, 'truncate public.agd_team']) await expectErr(s.query(sql), 'permission denied', { code: '42501' });
    }
    eq(await ctx.pg.one(`select relrowsecurity as rls, (select count(*)::int from pg_policies where tablename = 'agd_team') as p
                           from pg_class where oid = 'public.agd_team'::regclass`), { rls: true, p: 0 });
  });

  test('ฟังก์ชัน: ครบ 13 + ตัวช่วย 7 ; ผู้ล็อกอิน+เซิร์ฟเวอร์เท่านั้น ตัวช่วยเรียกตรงไม่ได้ ; security definer + search_path ครบ ; ไฟล์แตะแต่ของ agd_', async (ctx, st) => {
    const pub = [...PUBLIC_FNS, ...TEAM_FNS];
    const r = await ctx.pg.all(`select p.proname as n, p.prosecdef as d, p.proconfig as c, has_function_privilege('anon', p.oid, 'EXECUTE') as an,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') as au, has_function_privilege('service_role', p.oid, 'EXECUTE') as sr
        from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'agd\\_%'`);
    eq(r.map((x) => x.n).sort(), [...HELPERS, 'agd__name', 'agd__team', ...pub].sort());
    for (const x of r) eq([x.d, x.c, x.an, x.au, x.sr], [true, ['search_path=public'], false, pub.includes(x.n), pub.includes(x.n)], x.n);
    for (const s of [st.a, st.admin1, ctx.service, ctx.anon]) {
      for (const f of ['agd__team', 'agd__name']) await expectErr(s.query(`select public.${f}($1)`, [st.b.uid]), 'permission denied', { code: '42501' });
    }
    const top = (await sqlText(FIX35)).replace(/\$\$[\s\S]*?\$\$/g, '').replace(/--[^\n]*/g, '');
    for (const m of top.matchAll(/\b(?:create or replace function|create table if not exists|alter table|on|revoke all on|grant all on)\s+(public\.\w+)/g)) {
      ok(m[1].startsWith('public.agd_'), m[0]);
    }
    ok(!/^\s*(insert|update|delete|drop|truncate)\b/im.test(top), 'มีคำสั่งแก้ข้อมูลระดับบนสุด');
  });

  // ----- จัดกลุ่ม -----
  test('agd_team_get: แอดมินเห็นคนที่เพิ่มได้ (มีสิทธิ์ตารางงาน ไม่ใช่ตัวเอง ยังไม่อยู่กลุ่มไหน) ; พนักงานไม่เห็นรายชื่อใคร ; ไม่มีชื่อ = ใช้ชื่อผู้ใช้', async (ctx, st) => {
    const { a, b } = await pair(ctx, ' บอสสมมุติ ', 'แฟนสมมุติ');
    const blank = await newUser(ctx, { agenda: true }, 'staff', '   ');
    const text = await newUser(ctx, { agenda: 'true' }, 'staff', 'สิทธิ์เป็นข้อความ');
    const login = `u${blank.uid.slice(0, 8)}`;
    const r = await get(st.admin1);
    eq(Object.keys(r).sort(), ['admin', 'choices', 'members']);
    eq([r.admin, r.members], [true, []]);
    const id = (s) => r.choices.find((x) => x.id === s.uid);
    eq(id(blank), { id: blank.uid, name: login, login });
    eq(id(st.a), { id: st.a.uid, name: 'พนักงานสมมุติ ก', login: `u${st.a.uid.slice(0, 8)}` });
    ok(id(st.admin2), 'แอดมินคนอื่นก็เพิ่มได้');
    for (const s of [st.admin1, st.none, text, a, b]) eq(id(s), undefined);
    eq(r.choices.map((x) => x.name), (await ctx.pg.all('select x from unnest($1::text[]) x order by x', [r.choices.map((x) => x.name)])).map((x) => x.x), 'เรียงตามชื่อ');
    eq(await get(st.a), { admin: false, members: [], choices: [] });

    const mine = await get(a);
    eq(mine.members, [{ id: a.uid, name: 'บอสสมมุติ', me: true }, { id: b.uid, name: 'แฟนสมมุติ', me: false }]);
    ok(!mine.choices.some((x) => x.id === b.uid || x.id === a.uid), 'คนในกลุ่มไม่ขึ้นให้เพิ่มซ้ำ');
    eq(await get(b), { admin: false, members: [{ id: b.uid, name: 'แฟนสมมุติ', me: true }, { id: a.uid, name: 'บอสสมมุติ', me: false }], choices: [] });
    await off(a, b);
  });

  test('เพิ่มคน: แอดมินเท่านั้น ; เพิ่มตัวเอง/คนที่ไม่มีสิทธิ์/คนที่อยู่กลุ่มอื่น/id มั่ว ไม่ได้ และไม่มีแถวค้าง', async (ctx, st) => {
    const boss = await newUser(ctx, {}, 'admin', 'แอดมินใหม่');
    const rows = await teamRows(ctx);
    for (const s of [st.a, st.b]) for (const who of [st.a, st.b, boss]) await expectErr(add(s, who), ADMIN_ONLY, { code: '42501' });
    for (const s of [st.none, ctx.service, ctx.asUser(uuid())]) {
      for (const fn of [() => add(s, st.a), () => off(s, st.a), () => get(s)]) await expectErr(fn, NO_PERM, { code: '42501' });
    }
    for (const f of TEAM_FNS) await expectErr(call(ctx.anon, f, f === 'agd_team_get' ? {} : { p_user: st.a.uid }), 'permission denied', { code: '42501' });
    for (const who of [boss, null]) await expectErr(add(boss, who), 'คนนี้ใช้ตารางร่วมอยู่แล้ว', { code: 'P0001' });
    const text = await newUser(ctx, { agenda: 'true' });
    for (const who of [st.none, text, uuid()]) await expectErr(add(boss, who), 'คนนี้ยังไม่มีสิทธิ์ "ตารางงานประจำตัว"', { code: 'P0001' });
    eq(await teamRows(ctx), rows, 'เพิ่มไม่สำเร็จ = แอดมินต้องไม่กลายเป็นกลุ่มคนเดียว');

    const { a, b } = await pair(ctx);
    await expectErr(add(a, b), 'คนนี้ใช้ตารางร่วมอยู่แล้ว', { code: 'P0001' });
    for (const who of [a, b]) await expectErr(add(boss, who), 'คนนี้ใช้ตารางร่วมกับคนอื่นอยู่', { code: 'P0001' });
    eq((await get(boss)).members, []);
    // คนที่ 3 เข้ากลุ่มเดิม ; แอดมินด้วยกันก็เพิ่มได้
    const c = await newUser(ctx, {}, 'admin', 'แอดมินคนที่สาม');
    await add(a, c);
    eq(names(await get(c)).sort(), ['บอสสมมุติ', 'แฟนสมมุติ', 'แอดมินคนที่สาม'].sort());
    eq((await teamRows(ctx)).length, rows.length + 3);
  });

  test('กลุ่มละไม่เกิน 10 คน', async (ctx) => {
    const { a } = await pair(ctx);
    for (let i = 0; i < 8; i += 1) await add(a, await newUser(ctx));
    eq((await get(a)).members.length, 10);
    await expectErr(add(a, await newUser(ctx)), 'ไม่เกิน 10 คน', { code: 'P0001' });
  });

  test('เลิกใช้ร่วมกัน: คนที่ไม่ใช่แอดมินออกเองได้แต่เอาคนอื่นออกไม่ได้ ; แอดมินเอาออกได้เฉพาะคนในกลุ่มตัวเอง ; เหลือคนเดียว = ยุบกลุ่ม', async (ctx) => {
    const { a, b } = await pair(ctx);
    const c = await newUser(ctx, { agenda: true }, 'staff', 'คนที่สาม');
    await add(a, c);
    const boss = await newUser(ctx, {}, 'admin', 'แอดมินนอกกลุ่ม');
    await expectErr(off(b, c), ADMIN_ONLY, { code: '42501' });
    await expectErr(off(b, null), ADMIN_ONLY, { code: '42501' });
    eq([await off(boss, b), await off(a, uuid()), await off(a, null), await off(boss, boss)], [false, false, false, false], 'ไม่ใช่คนในกลุ่ม = ไม่มีอะไรเปลี่ยน');
    eq((await get(a)).members.length, 3);
    await save(b, { title: 'ของแฟน' }, ['2027-01-02']);
    await save(c, { title: 'ของคนที่สาม' }, ['2027-01-03']);
    await save(a, { title: 'ของบอส' }, ['2027-01-01']);

    eq(await off(b, b), true);
    eq(await get(b), { admin: false, members: [], choices: [] });
    eq([(await list(a)).map((x) => [x.title, x.by]), (await list(b)).map((x) => [x.title, x.by])],
      [[['ของบอส', 'บอสสมมุติ'], ['ของคนที่สาม', 'คนที่สาม']], [['ของแฟน', null]]], 'ต่างคนได้งานของตัวเองกลับไป');
    eq(await off(b, b), false, 'กดซ้ำไม่พัง');
    eq(await off(a, c), true);
    eq((await ctx.pg.all('select 1 from public.agd_team where user_id = any ($1)', [[a.uid, b.uid, c.uid]])).length, 0, 'เหลือคนเดียว = ไม่มีกลุ่ม');
    eq([await list(a), await list(c)].map((l) => l.map((x) => [x.title, x.by])), [[['ของบอส', null]], [['ของคนที่สาม', null]]]);
    // กลับมาจับกลุ่มใหม่ได้ เห็นงานเก่าครบ
    await add(a, b);
    eq(titles(await list(b)), ['ของบอส', 'ของแฟน']);
    // แอดมินออกเอง
    eq(await off(a, a), true);
    eq((await get(b)).members, []);
  });

  // ----- ใช้งานร่วมกัน -----
  for (const how of ['เข้าสู่ระบบ', 'โทเคนของเครื่อง/widget']) {
    test(`ในกลุ่ม (${how}): เห็น ค้น แก้ ย้าย เพิ่มวัน ติ๊ก ลบ กู้คืน งานของอีกคนได้ ; คนลงงานคนเดิมเสมอ`, async (ctx) => {
      const { a, b } = await pair(ctx);
      const token = how.startsWith('โทเคน');
      // ทุกคำสั่งของ b ผ่านทางที่กำลังทดสอบ
      const s = token ? ctx.service : b;
      const x = token ? { p_token: await call(b, 'agd_link_new', { p_kind: 'widget', p_label: '' }) } : {};
      const g = await save(a, { title: 'ชุดของบอส', start: '09:00' }, ['2027-01-05', '2027-01-06', '2027-01-07']);
      eq(g.map((j) => [j.by, j.group_size]), [['บอสสมมุติ', 3], ['บอสสมมุติ', 3], ['บอสสมมุติ', 3]]);
      await save(s, { title: 'งานของแฟน' }, ['2027-01-05'], x);
      const seen = await list(s, '2027-01-01', '2027-01-31', x);
      eq(seen.map((j) => [j.title, j.by]), [['งานของแฟน', 'แฟนสมมุติ'], ['ชุดของบอส', 'บอสสมมุติ'], ['ชุดของบอส', 'บอสสมมุติ'], ['ชุดของบอส', 'บอสสมมุติ']]);
      eq(await list(a), seen, 'สองคนเห็นเหมือนกันทุกช่อง');
      eq(await search(s, 'ชุดของ', x), g);

      const owners = async () => (await rowsOf(ctx, a)).filter((r) => !r.deleted_at).length;
      const [day] = await edit(s, g[1], { note: 'แฟนพิมพ์', scope: 'one' }, [g[1].day], x);
      eq([day.id, day.note, day.by, day.group_size], [g[1].id, 'แฟนพิมพ์', 'บอสสมมุติ', 3], 'แก้วันเดียว');
      const all = await edit(s, g[0], { title: 'ชุดใหม่', scope: 'group' }, [], x);
      eq(all.map((j) => [j.title, j.note, j.by]), [['ชุดใหม่', '', 'บอสสมมุติ'], ['ชุดใหม่', 'แฟนพิมพ์', 'บอสสมมุติ'], ['ชุดใหม่', '', 'บอสสมมุติ']], 'แก้ทั้งชุด');
      eq(days(await edit(s, all[2], {}, ['2027-01-20'], x)), ['2027-01-20'], 'ย้ายวัน');
      const more = await edit(s, all[0], {}, ['2027-01-05', '2027-01-10', '2027-01-11'], x);
      eq(more.map((j) => [j.day, j.by, j.group === g[0].group, j.group_size]),
        [['2027-01-05', 'บอสสมมุติ', true, 5], ['2027-01-10', 'บอสสมมุติ', true, 5], ['2027-01-11', 'บอสสมมุติ', true, 5]], 'วันที่เพิ่มเป็นของคนลงงานเดิม อยู่ชุดเดิม');
      eq([await owners(), (await rowsOf(ctx, b)).length], [5, 1]);

      const t = await call(s, 'agd_done', { p_id: g[0].id, p_done: true, ...x });
      eq([t.done, t.by, (await list(a)).find((j) => j.id === g[0].id).done], [true, 'บอสสมมุติ', true], 'ติ๊กเสร็จ');
      eq(await call(s, 'agd_delete', { p_id: g[1].id, p_scope: 'one', ...x }), [g[1].id]);
      eq((await call(s, 'agd_delete', { p_id: g[0].id, p_scope: 'group', ...x })).length, 4);
      eq(titles(await list(a)), ['งานของแฟน']);
      const back = await call(s, 'agd_restore', { p_ids: [g[0].id, g[1].id], ...x });
      eq(back.map((j) => [j.id, j.by, j.group_size]), [[g[0].id, 'บอสสมมุติ', 2], [g[1].id, 'บอสสมมุติ', 2]], 'กู้คืน');
      eq(await call(a, 'agd_restore', { p_ids: [g[0].id] }), [back[0]], 'กู้คืนซ้ำจากอีกคน = ผลเดิม');
      eq((await rowsOf(ctx, a)).every((r) => r.owner === a.uid) && (await rowsOf(ctx, b)).length, 1);
    });
  }

  test('งานเดี่ยวของอีกคน + เพิ่มวัน = กลายเป็นชุดของคนลงงานเดิม ; วันที่ชุดนั้นมีอยู่แล้วไม่เพิ่มซ้ำ', async (ctx) => {
    const { a, b } = await pair(ctx);
    const [j] = await save(a, { title: 'เดี่ยว' }, ['2027-01-05']);
    const r = await edit(b, j, {}, ['2027-01-05', '2027-01-06']);
    eq(r.map((x) => [x.day, x.by, x.group_size]), [['2027-01-05', 'บอสสมมุติ', 2], ['2027-01-06', 'บอสสมมุติ', 2]]);
    await edit(a, r[0], {}, ['2027-01-05', '2027-01-06', '2027-01-07']);
    eq(days(await list(b)), ['2027-01-05', '2027-01-06', '2027-01-07']);
  });

  test('เพดาน 20,000 งานนับที่คนลงงาน: เพิ่มวันให้งานของคนที่เต็มแล้วไม่ได้ (ไม่บันทึกครึ่งๆ) ; ตัวเองยังเพิ่มงานได้ ; กู้คืนเกินเพดานไม่ได้', async (ctx) => {
    const { a, b } = await pair(ctx);
    const [j, k] = await save(b, { title: 'ของแฟน' }, ['2027-01-05', '2027-01-06']);
    await call(a, 'agd_delete', { p_id: k.id, p_scope: 'one' });
    await bulk(ctx, b, 19999);
    const cap = 'เก็บได้ไม่เกิน 20,000 งาน';
    await expectErr(edit(a, j, { title: 'แก้+เพิ่มวัน' }, ['2027-01-05', '2027-01-07']), cap, { code: 'P0001' });
    await expectErr(call(a, 'agd_restore', { p_ids: [k.id] }), cap, { code: 'P0001' });
    eq(titles(await list(a)), ['ของแฟน']);
    eq((await save(a, { title: 'ของบอส' }, ['2027-01-07'])).length, 1);
  });

  test('งานที่ลบเกิน 30 วัน: แก้งานของอีกคน = ล้างของคนลงงานนั้น ไม่ใช่ของคนที่กดบันทึก', async (ctx) => {
    const { a, b } = await pair(ctx);
    const [j] = await save(a, { title: 'ของบอส' }, ['2027-01-01']);
    for (const s of [a, b]) {
      const [old] = await save(s, { title: 'ลบนานแล้ว' }, ['2027-01-02']);
      await ctx.pg.query(`update public.agd_jobs set deleted_at = now() - interval '31 days' where id = $1`, [old.id]);
    }
    await edit(b, j, { note: 'แก้' });
    eq([titles(await rowsOf(ctx, a)), titles(await rowsOf(ctx, b))], [['ของบอส'], ['ลบนานแล้ว']]);
  });

  test('แก้งานเดียวกันพร้อมกันสองคน (was): ช่องที่อีกคนเพิ่งพิมพ์ไม่โดนทับ', async (ctx) => {
    const { a, b } = await pair(ctx);
    const [j] = await save(a, { title: 'ประชุม' }, ['2027-01-10']);
    const was = { title: 'ประชุม', note: '', place: '', color: 0, start_min: null, end_min: null };
    await save(a, { id: j.id, title: 'ประชุม', note: 'บอสพิมพ์', was }, ['2027-01-10']);
    const [r] = await save(b, { id: j.id, title: 'ประชุม', place: 'แฟนใส่ที่', was }, ['2027-01-10']);
    eq([r.note, r.place], ['บอสพิมพ์', 'แฟนใส่ที่']);
  });

  test('สองคนเปิดงานเดียวกันค้างไว้: ไม่ดึงงานที่ย้ายแล้วกลับ ; แก้ช่องเดียวกัน = หยุดบอก ไม่ทับ ; ส่งซ้ำ/ช่องว่างท้ายรายละเอียด = ผ่าน', async (ctx) => {
    const { a, b } = await pair(ctx);
    const [j] = await save(a, { title: 'นัดร้าน', note: 'เดิม \n', start: '09:00', end: '12:00' }, ['2027-01-10']);
    const was = { title: 'นัดร้าน', note: 'เดิม', place: '', color: 0, start_min: 540, end_min: 720, day: '2027-01-10' };
    const base = { id: j.id, title: 'นัดร้าน', note: 'เดิม', start: '09:00', end: '12:00' };
    const now = async () => { const [r] = await rowsOf(ctx, a); return [r.note, r.start_min, r.end_min]; };
    const day = async () => (await ctx.pg.one('select day::text as d from public.agd_jobs where id = $1', [j.id])).d;
    // บอสย้ายวัน แล้วแฟนบันทึกจากแผ่นที่เปิดค้าง (วันเดิม) → อยู่วันใหม่ ได้รายละเอียดของแฟน
    await save(a, { ...base, was }, ['2027-01-12']);
    const [r] = await save(b, { ...base, note: 'เดิม + เบอร์โทร', was }, ['2027-01-10']);
    eq([r.day, r.note], ['2027-01-12', 'เดิม + เบอร์โทร']);
    // แผ่นที่เปิดค้างของบอสเพิ่มวันอื่นได้ งานเดิมไม่ขยับ
    const more = await save(a, { ...base, was }, ['2027-01-10', '2027-01-20']);
    eq(more.map((x) => [x.day, x.note]), [['2027-01-12', 'เดิม + เบอร์โทร'], ['2027-01-20', 'เดิม + เบอร์โทร']]);
    await call(a, 'agd_delete', { p_id: more[1].id, p_scope: 'one' });
    const CLASH = 'งานนี้เพิ่งถูกแก้จากอีกเครื่อง';
    const keep = await now();
    await expectErr(save(a, { ...base, note: 'บอสพิมพ์', was }, ['2027-01-10']), CLASH);
    await expectErr(save(b, { ...base, was }, ['2027-01-15']), CLASH);
    eq([await now(), await day()], [keep, '2027-01-12'], 'ชนกัน = ไม่เขียนอะไรเลย');
    // เวลาเป็นคู่: คนหนึ่งเลื่อนเริ่ม อีกคนเลื่อนเลิก
    await save(a, { ...base, start: '10:00', was }, ['2027-01-10']);
    await expectErr(save(b, { ...base, end: '13:00', was }, ['2027-01-10']), CLASH);
    // เน็ตหลุดแล้วส่งซ้ำ = สำเร็จเหมือนเดิม ; สองคนพิมพ์ตรงกัน = ไม่ถือว่าชน
    const args = { p_req: uuid(), p_job: draft({ ...base, start: '10:00', note: 'สุดท้าย', was: { ...was, note: 'เดิม + เบอร์โทร', start_min: 600 } }), p_days: ['2027-01-10'] };
    await call(b, 'agd_save', args);
    await call(b, 'agd_save', args);
    await call(a, 'agd_save', { ...args, p_req: uuid() });
    eq([await now(), await day()], [['สุดท้าย', 600, 720], '2027-01-12']);
    // เว็บรุ่นเก่าที่เปิดค้าง (was ไม่มีวัน) ใช้ได้เหมือนเดิม: ส่งวันไหน = ย้ายไปวันนั้น
    const { day: _d, ...oldWas } = was;
    await save(a, { ...base, start: '10:00', note: 'สุดท้าย', was: { ...oldWas, note: 'สุดท้าย', start_min: 600 } }, ['2027-01-14']);
    eq(await day(), '2027-01-14');
  });

  test('ส่ง p_req เดิมซ้ำ: งานใหม่/วันที่เพิ่มให้งานของอีกคน เพิ่มครั้งเดียว ; สองคนบังเอิญใช้รหัสเดียวกัน = ต่างคนต่างได้', async (ctx) => {
    const { a, b } = await pair(ctx);
    const args = { p_req: uuid(), p_job: draft({ title: 'ครั้งเดียว' }), p_days: ['2027-01-01', '2027-01-02'] };
    const first = await call(b, 'agd_save', args);
    eq(await call(b, 'agd_save', args), first);
    const more = { p_req: uuid(), p_job: draft({ id: first[0].id, title: 'ครั้งเดียว' }), p_days: ['2027-01-01', '2027-01-05'] };
    const once = await call(a, 'agd_save', more);
    eq((await call(a, 'agd_save', more)).map((x) => [x.id, x.day]), once.map((x) => [x.id, x.day]));
    eq((await rowsOf(ctx, b)).length, 3);
    eq((await call(a, 'agd_save', args)).map((x) => [x.title, x.by]), [['ครั้งเดียว', 'บอสสมมุติ'], ['ครั้งเดียว', 'บอสสมมุติ']]);
    eq([(await rowsOf(ctx, a)).length, (await rowsOf(ctx, b)).length], [2, 3]);
  });

  test('ทำประจำทั้งปี (หน้าจอแบ่งส่งทีละ 62 วัน): ครบ 365 วันในชุดเดียว ส่งซ้ำไม่เพิ่ม งานเดิมเติมวันที่ขาดได้', async (ctx) => {
    installTsxHooks();
    const M = await import(new URL('../../../components/agenda/model.ts', import.meta.url).href);
    const { a, b } = await pair(ctx);
    const list365 = M.repeatDays('2027-03-01', 'day', 12).slice(0, 365);
    const form = { ...M.formOf(null, list365[0], 2), title: 'ออกกำลังกาย', start: '06:00', end: '07:00', note: 'วิ่ง\n  ยืด', place: 'สวน' };
    const run = async (s, req, job, list, stopAt = Infinity) => {
      const got = new Map();
      for (let i = 0; i < stopAt; i += 1) {
        const p = M.savePart(req, job, list, i, [...got.values()].find((x) => x.day === list[0]) ?? null);
        if (!p) break;
        for (const x of await call(s, 'agd_save', { p_req: p.req, p_job: p.job, p_days: p.days })) got.set(x.id, x);
      }
      return [...got.values()];
    };
    const mine = () => ctx.pg.all(`select day::text as day, title, note, place, color, start_min, end_min, group_id from public.agd_jobs where owner = '${b.uid}' and deleted_at is null order by day`);
    const req = uuid();
    eq((await run(b, req, M.draftOf(form), list365, 3)).length, 184, 'เน็ตหลุดหลังส่วนที่ 3');
    eq((await run(b, req, M.draftOf(form), list365)).length, 365, 'กดซ้ำ = ต่อจนครบ');
    await run(b, req, M.draftOf(form), list365);
    let all = await mine();
    eq(all.map((x) => x.day), list365, 'ครบทุกวัน ไม่ซ้ำ');
    eq(new Set(all.map((x) => JSON.stringify({ ...x, day: 0 }))).size, 1, 'ทุกวันเหมือนกัน อยู่ชุดเดียว');
    eq([all[200].note, all[200].start_min, all[200].place, all[200].color], ['วิ่ง\n  ยืด', 360, 'สวน', 2]);

    // เปิดงานในชุด (อีกคนก็ได้) แล้วเลือกทำประจำแบบเดิม = เติมเฉพาะวันที่ขาด
    const [day1] = (await list(b, list365[0], list365[0])).filter((x) => x.title === 'ออกกำลังกาย');
    const [gone] = (await list(b, list365[300], list365[300])).filter((x) => x.title === 'ออกกำลังกาย');
    await call(b, 'agd_delete', { p_id: gone.id, p_scope: 'one' });
    const f2 = M.formOf(day1, day1.day);
    await run(a, uuid(), { ...M.draftOf(f2, day1.id), was: M.wasOf(f2) }, M.saveDays(day1.day, M.formDays({ ...f2, repeat: 'day', span: 12 })).slice(0, 365));
    all = await mine();
    eq([all.length, new Set(all.map((x) => x.day)).size, new Set(all.map((x) => x.group_id)).size], [365, 365, 1], 'กลับมาครบ ไม่มีวันซ้ำ');
    // แบบที่ไม่ตรงกับวันของงานที่เปิด (วันจันทร์ → วันสุดสัปดาห์): งานเดิมไม่ย้าย ไม่มีวันซ้ำ
    await run(b, uuid(), { ...M.draftOf(f2, day1.id), was: M.wasOf(f2) }, M.saveDays(day1.day, M.formDays({ ...f2, repeat: 'weekend', span: 6 }), true));
    eq((await mine()).map((x) => x.day), all.map((x) => x.day), 'ชุดเดิมไม่เปลี่ยน');
    eq((await call(a, 'agd_delete', { p_id: day1.id, p_scope: 'group' })).length, 365, 'ลบทั้งชุดครั้งเดียว');
  });

  test('คนนอกและกลุ่มอื่น: ไม่เห็น ไม่เจอ เดา id แล้วแก้/ติ๊ก/ลบ/กู้คืนไม่ได้ ทั้งแบบเข้าสู่ระบบและโทเคน ; แอดมินนอกกลุ่มก็ไม่ได้ ; การเชื่อมของกันในกลุ่มก็ไม่เห็น', async (ctx, st) => {
    const one = await pair(ctx);
    const two = await pair(ctx, 'บอสกลุ่มสอง', 'พนักงานกลุ่มสอง');
    const [j, dead] = await save(one.b, { title: 'ลับของกลุ่มหนึ่ง' }, ['2027-02-10', '2027-02-11']);
    await call(one.b, 'agd_delete', { p_id: dead.id, p_scope: 'one' });
    const rows = await rowsOf(ctx, one.b);
    const p_token = await call(two.b, 'agd_link_new', { p_kind: 'device', p_label: '' });
    for (const [s, x] of [[two.a, {}], [two.b, {}], [st.admin1, {}], [st.a, {}], [ctx.service, { p_token }]]) {
      ok(!titles(await list(s, '2027-02-01', '2027-02-28', x)).includes('ลับของกลุ่มหนึ่ง'), 'เห็นในรายการ');
      eq(await search(s, 'ลับของกลุ่มหนึ่ง', x), []);
      for (const job of [{ id: j.id, title: 'แอบแก้' }, { id: j.id, scope: 'group' }, { id: dead.id }]) await expectErr(save(s, job, ['2027-02-10'], x), NOT_FOUND, { code: 'P0001' });
      await expectErr(call(s, 'agd_done', { p_id: j.id, p_done: true, ...x }), NOT_FOUND, { code: 'P0001' });
      await expectErr(call(s, 'agd_delete', { p_id: j.id, p_scope: 'group', ...x }), NOT_FOUND, { code: 'P0001' });
      eq(await call(s, 'agd_restore', { p_ids: [dead.id, j.id], ...x }), []);
    }
    eq(await rowsOf(ctx, one.b), rows, 'ไม่มีช่องไหนเปลี่ยน');
    // การเชื่อม (กุญแจ) เป็นของแต่ละคน แม้อยู่กลุ่มเดียวกัน
    const link = (await call(two.b, 'agd_links'))[0];
    eq(await call(two.a, 'agd_links'), []);
    eq([await call(two.a, 'agd_link_off', { p_id: link.id }), (await list(ctx.service, '2027-02-01', '2027-02-28', { p_token })).length], [false, 0]);
  });

  test('หมดสิทธิ์ตารางงานทั้งที่อยู่ในกลุ่ม: คนนั้นใช้ไม่ได้ (รวมโทเคน) ; อีกคนยังเห็นงานครบ และเอาออกได้', async (ctx) => {
    const { a, b } = await pair(ctx);
    await save(b, { title: 'ของแฟน' }, ['2027-01-01']);
    const p_token = await call(b, 'agd_link_new', { p_kind: 'device', p_label: '' });
    await ctx.pg.query(`update public.user_profiles set permissions = '{}' where id = $1`, [b.uid]);
    for (const fn of [() => list(b), () => get(b), () => off(b, b), () => list(ctx.service, '2027-01-01', '2027-01-02', { p_token })]) await expectErr(fn, NO_PERM, { code: '42501' });
    eq([titles(await list(a)), names(await get(a))], [['ของแฟน'], ['บอสสมมุติ', 'แฟนสมมุติ']]);
    eq(await off(a, b), true);
    eq(await list(a), []);
  });

  test('ลบบัญชีของคนที่อยู่ในกลุ่ม: ฐานข้อมูลไม่ยอม งานไม่หาย ; ออกจากกลุ่มแล้วลบได้ งานของคนนั้นหายตาม ของอีกคนอยู่ครบ', async (ctx) => {
    const { a, b } = await pair(ctx);
    await save(b, { title: 'ของแฟน' }, ['2027-01-01']);
    await save(a, { title: 'ของบอส' }, ['2027-01-01']);
    for (const who of [a, b]) await expectErr(ctx.pg.query('delete from auth.users where id = $1', [who.uid]), 'agd_team');
    eq(titles(await list(a)), ['ของบอส', 'ของแฟน']);
    await off(a, b);
    await ctx.pg.query('delete from auth.users where id = $1', [b.uid]);
    eq([titles(await list(a)), (await rowsOf(ctx, b)).length], [['ของบอส'], 0]);
  });

  test('คิวเขียนใช้ร่วมกันทั้งกลุ่ม: คนหนึ่งยังบันทึกไม่จบ อีกคนต้องรอ (กันงานซ้ำ/ล็อกไขว้) ; คนนอกไม่ต้องรอ ; ออกจากกลุ่มแล้วต่างคนต่างคิว', async (ctx, st) => {
    const { a, b } = await pair(ctx);
    const team = (await ctx.pg.one('select team from public.agd_team where user_id = $1', [a.uid])).team;
    const free = async (key) => (await ctx.pg.one(`select pg_try_advisory_xact_lock(hashtextextended('agd:' || $1::uuid, 0)) as x`, [key])).x;
    const [j] = await save(a, { title: 'ของบอส' }, ['2027-01-01']);
    for (const [s, fn, args] of [[a, 'agd_save', { p_req: uuid(), p_job: draft(), p_days: ['2027-01-02'] }], [b, 'agd_save', { p_req: uuid(), p_job: draft({ id: j.id }), p_days: ['2027-01-01'] }],
      [b, 'agd_done', { p_id: j.id, p_done: true }], [b, 'agd_delete', { p_id: j.id, p_scope: 'one' }], [b, 'agd_restore', { p_ids: [j.id] }]]) {
      await hold(ctx, s, fn, args, 'team1');
      try {
        eq([await free(team), await free(st.b.uid)], [false, true], fn);
        ok((await list(a)).length > 0, 'อ่านได้โดยไม่ต้องรอ');
      } finally { await ctx.db.exec(`commit prepared 'team1'`); }
      eq(await free(team), true, fn);
    }
    await off(a, b);
    await hold(ctx, a, 'agd_done', { p_id: j.id, p_done: false }, 'team2');
    eq([await free(a.uid), await free(b.uid), await free(team)], [false, true, true]);
    await ctx.db.exec(`commit prepared 'team2'`);
  });

  test('จับกลุ่มพร้อมกันสองที่: คำสั่งที่สองรอคำสั่งแรก แล้วเห็นว่าอยู่กลุ่มแล้ว', async (ctx) => {
    const a = await newUser(ctx, {}, 'admin', 'แอดมินหนึ่ง');
    const a2 = await newUser(ctx, {}, 'admin', 'แอดมินสอง');
    const b = await newUser(ctx, { agenda: true }, 'staff', 'คนที่ถูกเพิ่ม');
    await hold(ctx, a, 'agd_team_add', { p_user: b.uid }, 'team3');
    eq((await ctx.pg.one(`select pg_try_advisory_xact_lock(hashtextextended('agd_team', 0)) as x`)).x, false);
    await ctx.db.exec(`commit prepared 'team3'`);
    await expectErr(add(a2, b), 'คนนี้ใช้ตารางร่วมกับคนอื่นอยู่', { code: 'P0001' });
    eq(names(await get(b)), ['คนที่ถูกเพิ่ม', 'แอดมินหนึ่ง']);
  });

  // ----- คนที่ไม่ได้ใช้ร่วมกับใคร: ทุกข้อของ fix-34 ได้ผลเดิม -----
  registerCommon(test, { by: true });
}
