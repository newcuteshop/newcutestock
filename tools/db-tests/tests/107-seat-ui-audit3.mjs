// supabase-fix-29 (12/12/2569 ผลตรวจระบบรอบ 3 กลุ่ม seat-ui — บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
//   การ์ดงาน "จัดโต๊ะแล้ว X%": seat_list_events ส่ง seatable_parties / assigned_seatable เพิ่ม
//   (แขกที่ต้องมีที่นั่ง = เช็คอินแล้ว หรือ ไม่ตอบไม่มาและไม่รอตรวจ — กติกาเดียวกับ seat_party_need) ; ช่องเดิมค่าเท่าเดิมทุกช่อง
//   ตารางตรวจผลทุกแถว "ถูกต้อง" (+ CRLF) · สิทธิ์ (41 ตัวเท่าเดิม, anon = 0) · ยังไม่รัน fix-21 = หยุดโดยไม่แก้อะไร
//   รัน fix-12 ซ้ำแล้วตารางตรวจผลจับได้ → รันไฟล์นี้ซ้ำกลับมาถูกต้อง · รันซ้ำไม่แก้แถวแขก/งาน
// ชื่อแขกในไฟล์นี้แต่งขึ้นทั้งหมด
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, REPO } from '../run.mjs';
import { makeUsers, seedEvent, party, bkkToday, addDays } from './lib/seat.js';

const SQL_DIR = process.env.SQL_DIR ? path.resolve(process.env.SQL_DIR) : REPO;
const FIX12 = 'supabase-fix-12-seating.sql';
const FIX29 = 'supabase-fix-29-seating-ui.sql';
const STOP = 'ต้องรัน supabase-fix-12 ถึง supabase-fix-21 ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
const STALE = 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย';

const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const allOk = (rows) => rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));
const sqlText = async (file) => (await readFile(path.join(SQL_DIR, file), 'utf8')).replace(/\r\n/g, '\n');
const selfCheckSql = async (file) => {
  const t = await sqlText(file);
  return t.slice(t.lastIndexOf('\ncommit;\n') + '\ncommit;\n'.length);
};
const listOf = async (u, id) => (await u.rpc('seat_list_events', { p_include_archived: true })).find((e) => e.id === id);
const checkin = (u, eventId, partyId, adults) =>
  u.rpc('seat_checkin', { p_event_id: eventId, p_party_id: partyId, p_adults: adults, p_kids: 0, p_desk: 'โต๊ะ 1' });

// งาน: มา 6 กลุ่ม (นั่งโต๊ะครบ) + ตอบไม่มา 3 (1 กลุ่มยังมีโต๊ะค้าง) + รอตรวจ 1 + ตอบไม่มาแต่มาจริง (เช็คอินแล้ว ยังไม่มีโต๊ะ) 1
async function seedMix(ctx, u, today) {
  const { event, t } = await seedEvent(u.sstaff, { event_date: addDays(today, 5) });
  const come = [];
  for (let i = 0; i < 6; i++) {
    come.push(await party(u.sstaff, event.id, { name: `แขกมาแน่ ${i + 1}`, adults: 1, rsvp: 'yes', table_id: i < 3 ? t.a1.id : t.a2.id }));
  }
  const no1 = await party(u.sstaff, event.id, { name: 'แขกไม่มา หนึ่ง', adults: 2, rsvp: 'no' });
  const no2 = await party(u.sstaff, event.id, { name: 'แขกไม่มา สอง', adults: 1, rsvp: 'no' });
  const no3 = await party(u.sstaff, event.id, { name: 'แขกไม่มา สาม', adults: 1, rsvp: 'no', table_id: t.a2.id });
  const review = await party(u.sstaff, event.id, { name: 'แขกรอตรวจ', adults: 1 });
  // รอตรวจ = เกิดจากนำเข้า/แขกตอบเอง (หน้าแก้ไขแขกตั้งเองไม่ได้) — ฐานข้อมูลทดสอบเท่านั้น
  await ctx.pg.query(`update public.seat_parties set needs_review = true where id = $1`, [review.id]);
  const walk = await party(u.sstaff, event.id, { name: 'แขกตอบไม่มาแต่มา', adults: 1, rsvp: 'no' });
  await checkin(u.sstaff, event.id, walk.id, 1);
  return { event, t, come, no1, no2, no3, review, walk };
}

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

export function register(test) {
  test('fix-29: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ) ; รันซ้ำแบบ CRLF ของ SQL Editor ได้', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX29]);
    eq(rows.map(([n]) => n), [1, 2, 3, 4]);
    ok(allOk(rows), `มีแถวที่ไม่ถูกต้อง: ${JSON.stringify(rows)}`);
    const again = checkRows(await ctx.db.exec((await sqlText(FIX29)).replace(/\n/g, '\r\n')));
    ok(allOk(again), JSON.stringify(again));
  });

  test('ตารางตรวจผลของ fix-12 / fix-13 / fix-19 / fix-20 / fix-21 ยังถูกต้องทุกแถวหลังรัน fix-29', async (ctx) => {
    for (const f of [FIX12, 'supabase-fix-13-seating-tablemates.sql', 'supabase-fix-19-seating-spare-chairs.sql',
      'supabase-fix-20-seating-merge-tables.sql', 'supabase-fix-21-seating-search.sql']) {
      const rows = (await ctx.db.exec(await selfCheckSql(f))).at(-1).rows.map((r) => [null, Object.values(r).at(-1)]);
      ok(rows.length > 0 && allOk(rows), `${f}: ${JSON.stringify(rows)}`);
    }
  });

  test('รายการงาน: seatable_parties / assigned_seatable นับเฉพาะแขกที่ต้องมีที่นั่ง ; ช่องเดิมค่าเท่าเดิม', async (ctx, st) => {
    const m = await seedMix(ctx, st.u, st.today);
    const e = await listOf(st.u.sstaff, m.event.id);
    // ช่องเดิม (เหมือน fix-12): แขกทุกกลุ่ม 11 · มีโต๊ะ 7 (รวมคนไม่มาที่มีโต๊ะค้าง) · รอตรวจ 1
    eq([e.parties, e.assigned_parties, e.needs_review], [11, 7, 1], 'ช่องเดิม');
    // ต้องมีที่นั่ง = มา 6 + ตอบไม่มาแต่เช็คอินแล้ว 1 = 7 ; มีโต๊ะแล้ว 6 (คนเช็คอินยังไม่มีโต๊ะ)
    eq([e.seatable_parties, e.assigned_seatable], [7, 6], 'ช่องใหม่');
    // ให้โต๊ะคนที่มาจริง → 7/7 = 100% ทั้งที่ยังมีคนตอบไม่มา 3 กลุ่ม + รอตรวจ 1 กลุ่ม
    await st.u.sstaff.rpc('seat_assign', { p_event_id: m.event.id, p_moves: [{ party_id: m.walk.id, table_id: m.t.a2.id }], p_force: true });
    const e2 = await listOf(st.u.sstaff, m.event.id);
    eq([e2.parties, e2.assigned_parties, e2.seatable_parties, e2.assigned_seatable], [11, 8, 7, 7]);
    // คนตอบไม่มา/รอตรวจ ไม่ถูกแก้
    const row = (id) => ctx.pg.one(`select rsvp, needs_review, table_id from public.seat_parties where id = $1`, [id]);
    eq(await row(m.no1.id), { rsvp: 'no', needs_review: false, table_id: null }, 'แขกไม่มา หนึ่ง');
    eq(await row(m.no3.id), { rsvp: 'no', needs_review: false, table_id: m.t.a2.id }, 'แขกไม่มา สาม ยังมีโต๊ะค้าง');
    eq((await row(m.review.id)).needs_review, true, 'แขกรอตรวจ');
    // งานที่ยังไม่มีแขก = 0/0
    const { event: empty } = await seedEvent(st.u.sstaff, { event_date: addDays(st.today, 9) });
    const e3 = await listOf(st.u.sstaff, empty.id);
    eq([e3.parties, e3.seatable_parties, e3.assigned_seatable], [0, 0, 0]);
  });

  test('รันไฟล์นี้ซ้ำไม่แก้แถวแขก/งาน (เฉพาะฟังก์ชัน) ; ผลรายการงานเหมือนเดิม', async (ctx, st) => {
    const m = await seedMix(ctx, st.u, st.today);
    const snap = async () => ({
      p: await ctx.pg.all(`select id::text, rsvp, needs_review, table_id, chairs, arrived_adults, updated_at::text
                             from public.seat_parties order by id`),
      e: await ctx.pg.all(`select id::text, layout, updated_at::text from public.seat_events order by id`),
    });
    const before = await snap();
    const l0 = await listOf(st.u.sstaff, m.event.id);
    const rows = checkRows(await loadSqlFile(ctx, FIX29));
    ok(allOk(rows), JSON.stringify(rows));
    eq(await snap(), before, 'ไม่แก้ข้อมูล');
    eq(await listOf(st.u.sstaff, m.event.id), l0, 'ผลเหมือนเดิม');
  });

  test('สิทธิ์: รายการงาน = ผู้ใช้ที่ล็อกอิน (ไม่มีสิทธิ์ผังงาน = ถูกปฏิเสธ) ; ฟังก์ชัน seat_ ที่ผู้ใช้เรียกได้ 41 ตัว ; anon = ไม่มี', async (ctx, st) => {
    const r = await ctx.pg.one(`select
        has_function_privilege('authenticated', 'public.seat_list_events(boolean)'::regprocedure, 'EXECUTE') as auth,
        has_function_privilege('anon', 'public.seat_list_events(boolean)'::regprocedure, 'EXECUTE') as anon,
        (select count(*)::int from pg_proc as p where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\\_%'
            and has_function_privilege('authenticated', p.oid, 'EXECUTE')) as n_auth,
        (select count(*)::int from pg_proc as p where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\\_%'
            and has_function_privilege('anon', p.oid, 'EXECUTE')) as n_anon`);
    eq(r, { auth: true, anon: false, n_auth: 41, n_anon: 0 });
    await expectErr(() => st.u.none.rpc('seat_list_events', { p_include_archived: false }), '');
  });

  test('ยังไม่ได้รัน fix-21 → หยุดทันทีพร้อมข้อความไทย และไม่แก้อะไรเลย', async () => {
    const ctx2 = await createDb({ upTo: 'supabase-fix-20-seating-merge-tables.sql' });
    try {
      const src0 = (await ctx2.pg.one(`select pg_get_functiondef('public.seat_list_events(boolean)'::regprocedure) as s`)).s;
      await expectErr(() => loadSqlFile(ctx2, FIX29), STOP);
      const src1 = (await ctx2.pg.one(`select pg_get_functiondef('public.seat_list_events(boolean)'::regprocedure) as s`)).s;
      eq(src1, src0, 'รายการงานยังเป็นแบบเดิม');
      ok(!src1.includes('seatable_parties'), 'ไม่มีช่องใหม่');
    } finally {
      await ctx2.db.close();
    }
  });

  test('ไม่มีตารางผังงานเลย (ยังไม่รัน fix-12) → หยุดทันทีพร้อมข้อความไทย', async () => {
    const ctx2 = await createDb({ upTo: 'supabase-fix-11-wedding-source-detail.sql' });
    try {
      await expectErr(() => loadSqlFile(ctx2, FIX29), STOP);
      eq((await ctx2.pg.one(`select to_regprocedure('public.seat_list_events(boolean)') is null as x`)).x, true);
    } finally {
      await ctx2.db.close();
    }
  });

  test('รัน fix-12 ซ้ำแล้วตารางตรวจผลของ fix-29 จับได้ ("ยังเป็นแบบเดิม") ; รัน fix-29 ต่อท้ายกลับมาถูกต้อง', async () => {
    const ctx2 = await createDb();
    try {
      const u = await makeUsers(ctx2);
      const today = await bkkToday(ctx2);
      const m = await seedMix(ctx2, u, today);
      await loadSqlFile(ctx2, FIX12);
      const stale = checkRows(await ctx2.db.exec(await selfCheckSql(FIX29)));
      eq(stale.find(([n]) => n === 1)[1], STALE);
      const old = await listOf(u.sstaff, m.event.id);
      eq([old.seatable_parties, old.assigned_seatable], [undefined, undefined], 'แบบเดิมไม่มีช่องใหม่ (แอปคิดแบบเดิม)');
      const rows = checkRows(await loadSqlFile(ctx2, FIX29));
      ok(allOk(rows), JSON.stringify(rows));
      eq(rows[3][1], 'ถูกต้อง — แขกทั้งหมด 11 กลุ่ม · ต้องมีที่นั่ง 7 กลุ่ม · ตอบไม่มา/รอตรวจ (ไม่นับในเปอร์เซ็นต์จัดโต๊ะ) 4 กลุ่ม — ไม่ได้แก้');
      const now = await listOf(u.sstaff, m.event.id);
      eq([now.seatable_parties, now.assigned_seatable], [7, 6]);
    } finally {
      await ctx2.db.close();
    }
  });
}
