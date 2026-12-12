// supabase-fix-28 (12/12/2569 ผลตรวจระบบรอบ 3 — บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
//   1) ลบข้อมูลส่วนตัวหลังวันงาน: ตัดหมายเหตุเดิมที่ "ตั้งความสำคัญหลายรายชื่อ" เก็บไว้ในประวัติ (detail.before) ; เหตุผลที่ทีมงานพิมพ์ยังอยู่
//   2) นำเข้ารายชื่อ: เวลาเพิ่มเรียงตามแถวในไฟล์ (แถวละ 1 มิลลิวินาที ไม่เกินเวลาตอนนี้ ; updated_at = ตอนนี้แบบเดิม)
//   3) ตั้งสถานะอื่นที่ไม่ใช่ "ไม่มา" ทับจำนวนที่ตอบ 0/0 = ล้างเป็นว่าง (นับตามที่เชิญ) — หน้าแก้ไขแขก + ตั้งหลายรายชื่อ
//   4) จัดโต๊ะจากหน้าแก้ไขแขก / walk-in ลงโต๊ะ: ตรวจที่นั่งของโต๊ะปลายทาง (hint over_capacity) ; ติ๊กจัดเกิน = force
//   5) แก้จำนวน (p_update) ของกลุ่มที่อีกเครื่องเพิ่งยกเลิกเช็คอิน = ไม่บันทึก (hint not_checked_in)
//   6) สร้างงานแบบคัดลอกงานเดิม + แขก: เวลาเพิ่มของแขกเรียงตามลำดับของงานเดิม (แถวละ 1 มิลลิวินาที) ; ผูกผังสถานที่ยังเหมือนเดิม
//   ตารางตรวจผลทุกแถว "ถูกต้อง" (+ CRLF) · ตารางตรวจผลของ fix-12/13/15/17/18/19/20/21 ยังถูกต้อง · สิทธิ์ (41 ตัวเท่าเดิม, anon = 0)
//   ยังไม่รัน fix-17 = หยุดโดยไม่แก้อะไร · รัน fix-12/fix-15/fix-17 ซ้ำแล้วตารางตรวจผลจับได้ → รันไฟล์นี้ซ้ำกลับมาถูกต้อง (ความสำคัญยังอยู่)
// ชื่อแขกในไฟล์นี้แต่งขึ้นทั้งหมด
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid, REPO } from '../run.mjs';
import { makeUsers, seedEvent, party, reloadEvent, bkkToday, addDays, uuids, STAFF_FNS, ENV_FNS } from './lib/seat.js';

const SQL_DIR = process.env.SQL_DIR ? path.resolve(process.env.SQL_DIR) : REPO;
const FIX12 = 'supabase-fix-12-seating.sql';
const FIX15 = 'supabase-fix-15-seating-venue-link.sql';
const FIX17 = 'supabase-fix-17-seating-priority.sql';
const FIX28 = 'supabase-fix-28-seating-post.sql';
const EARLIER = [
  FIX12,
  'supabase-fix-13-seating-tablemates.sql',
  FIX15,
  FIX17,
  'supabase-fix-18-seating-mate-chairs.sql',
  'supabase-fix-19-seating-spare-chairs.sql',
  'supabase-fix-20-seating-merge-tables.sql',
  'supabase-fix-21-seating-search.sql',
];
const STALE = 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย';
const PREREQ_MSG = 'ต้องรัน supabase-fix-12 ถึง supabase-fix-17 ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';

// fix-12 ใช้หัวคอลัมน์ "รายการ"/"ค่า" ; ไฟล์หลังจากนั้นใช้ "ลำดับ"/"ผล"
const checkRows = (res) => res.at(-1).rows.map((r) => ('ผล' in r ? [r['ลำดับ'], r['ผล']] : [r['รายการ'], r['ค่า']]));
const allOk = (rows) => rows.length > 0 && rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));
const sqlText = async (file) => (await readFile(path.join(SQL_DIR, file), 'utf8')).replace(/\r\n/g, '\n');
// ส่วนตารางตรวจผล (หลัง commit; สุดท้าย) — อ่านอย่างเดียว
const selfCheckSql = async (file) => {
  const t = await sqlText(file);
  return t.slice(t.lastIndexOf('\ncommit;\n') + '\ncommit;\n'.length);
};
// v = updated_at แบบข้อความเต็มไมโครวินาที (ส่งกลับเป็นตัวล็อกเวอร์ชันได้ตรงทุกหลัก)
const row = (ctx, id) => ctx.pg.one(`select p.*, to_jsonb(p.updated_at) #>> '{}' as v from public.seat_parties as p where p.id = $1`, [id]);
const need = async (ctx, id) =>
  (await ctx.pg.one(`select public.seat_party_need(p, true) as n from public.seat_parties as p where p.id = $1`, [id])).n;
// แขกตอบ "ไม่มา" ทางลิงก์ = ระบบเก็บจำนวนที่ตอบ 0/0 (จำลองด้วยการตั้งค่าในฐานข้อมูลทดสอบ)
const answeredNo = (ctx, id) =>
  ctx.pg.query(`update public.seat_parties set rsvp = 'no', rsvp_adults = 0, rsvp_kids = 0, rsvp_source = 'guest' where id = $1`, [id]);
const fnDef = async (ctx, sig) => (await ctx.pg.one(`select pg_get_functiondef($1::regprocedure) as s`, [sig])).s;

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

export function register(test) {
  test('fix-28: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ) ; รันซ้ำแบบ CRLF ของ SQL Editor ได้', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX28]);
    eq(rows.map(([n]) => n), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    ok(allOk(rows), `มีแถวที่ไม่ถูกต้อง: ${JSON.stringify(rows)}`);
    eq(rows[8][1], 'ถูกต้อง — แขกที่ตอบ "มา" แต่จำนวนที่ตอบ 0 คน (ยังไม่เช็คอิน) 0 กลุ่ม (ยังนับ 0 ที่นั่ง — เปิดแก้ไขแขก กด "ใช้จำนวนตามที่เชิญ" แล้วบันทึก)'
      + ' · ประวัติของงานที่ลบข้อมูลส่วนตัวไปแล้วที่ยังมีหมายเหตุเดิม 0 แถว (ไม่ได้ลบ — มากกว่า 0 ให้ถามบอสก่อน)');
    const again = checkRows(await ctx.db.exec((await sqlText(FIX28)).replace(/\n/g, '\r\n')));
    ok(allOk(again), JSON.stringify(again));
  });

  test('ตารางตรวจผลของไฟล์ผังงานแต่งก่อนหน้า (fix-12/13/15/17/18/19/20/21) ถูกต้องทุกแถว และได้ผลเท่ากันก่อน/หลังรัน fix-28 ; แอปรุ่นใหม่ใช้กับฐานข้อมูลที่ยังไม่รัน fix-28 ได้', async (ctx) => {
    for (const f of EARLIER) {
      const rows = checkRows(await ctx.db.exec(await selfCheckSql(f)));
      ok(allOk(rows), `${f}: ${JSON.stringify(rows.filter(([, v]) => !String(v).startsWith('ถูกต้อง')))}`);
    }
    const ctx2 = await createDb({ upTo: 'supabase-fix-26-wedding.sql' }); // ไฟล์ก่อน fix-28 ใน MIGRATIONS (fix-27 อยู่ท้ายสุดเสมอ)
    try {
      // ยังไม่รัน fix-28: ช่อง force ที่แอปรุ่นใหม่ส่งไม่มีผล (บันทึกได้แบบเดิม — จัดเกินได้โดยไม่ถาม)
      const u = await makeUsers(ctx2);
      const { event, t } = await seedEvent(u.sstaff, { name1: 'ฐาน', name2: 'เก่า' });
      const big = await party(u.sstaff, event.id, { name: 'สมมติ เก้า', adults: 9, table_id: t.a1.id, force: false });
      eq(big.table_id, t.a1.id);
      const more = await party(u.sstaff, event.id, { name: 'สมมติ เพิ่ม', adults: 2 });
      eq((await u.sstaff.rpc('seat_save_party', { p: { id: more.id, updated_at: more.updated_at, table_id: t.a1.id, force: true } })).table_id, t.a1.id);
      const before = [];
      for (const f of EARLIER) before.push(checkRows(await ctx2.db.exec(await selfCheckSql(f))));
      await loadSqlFile(ctx2, FIX28);
      const after = [];
      for (const f of EARLIER) after.push(checkRows(await ctx2.db.exec(await selfCheckSql(f))));
      eq(after, before);
    } finally {
      await ctx2.db.close();
    }
  });

  test('สิทธิ์: ฟังก์ชัน seat_ ที่ผู้ใช้เรียกได้ = ชุดเดิม 41 ตัว ; anon = ไม่มี ; seat_read_party เรียกตรงไม่ได้ทุกบทบาท ; ชื่อ/ชนิดพารามิเตอร์เดิม', async (ctx, st) => {
    const rows = await ctx.pg.all(`
      select p.proname, has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth,
             has_function_privilege('anon', p.oid, 'EXECUTE') as anon
        from pg_proc as p
       where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\\_%'`);
    const authList = rows.filter((r) => r.auth).map((r) => r.proname).sort();
    eq(authList, [...STAFF_FNS, ...ENV_FNS, 'seat_staff', 'seat_manager'].sort());
    eq(authList.length, 41);
    eq(rows.filter((r) => r.anon).length, 0);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      eq((await ctx.pg.one(`select has_function_privilege($1, 'public.seat_read_party(jsonb, public.seat_parties, public.seat_events, boolean)'::regprocedure, 'EXECUTE') as x`, [role])).x,
        false, role);
    }
    // ไม่มีฟังก์ชันซ้ำชื่อ (ไม่ได้สร้างรุ่นพารามิเตอร์ใหม่)
    const dup = await ctx.pg.all(`
      select p.proname, count(*)::int as n from pg_proc as p
       where p.pronamespace = 'public'::regnamespace
         and p.proname in ('seat_purge_event_personal', 'seat_import_parties', 'seat_read_party', 'seat_bulk_update_parties',
                           'seat_save_party', 'seat_walkin', 'seat_checkin', 'seat_create_event')
       group by p.proname order by p.proname`);
    eq(dup.map((d) => d.n), [1, 1, 1, 1, 1, 1, 1, 1]);
    eq((await ctx.pg.one(`select has_function_privilege('authenticated', 'public.seat_create_event(jsonb)'::regprocedure, 'EXECUTE') as x`)).x, true);
    await expectErr(() => st.u.sstaff.all(`select public.seat_read_party('{}'::jsonb, null::public.seat_parties, null::public.seat_events, true)`), 'permission denied');
  });

  test('ลบข้อมูลส่วนตัวหลังงาน: หมายเหตุเดิมในประวัติ "ตั้งความสำคัญ" (detail.before) หายด้วย ; เหตุผลที่ทีมงานพิมพ์ยังอยู่', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'ลบ', name2: 'โน้ต', event_date: st.today });
    const a = await party(st.u.sstaff, s.event.id, { name: 'สมมติ หนึ่ง', note: 'NOTE-SECRET โทร 0811111111 แพ้กุ้ง' });
    const b = await party(st.u.sstaff, s.event.id, { name: 'สมมติ สอง', note: 'NOTE-SECRET-2' });
    const c = await party(st.u.sstaff, s.event.id, { name: 'สมมติ สาม' });
    await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: s.event.id, p_ids: uuids([a.id, b.id]), p_patch: { priority: 'A' } });
    await st.u.sstaff.rpc('seat_delete_parties', { p_event_id: s.event.id, p_ids: uuids([c.id]), p_reason: 'ลบตามที่ขอ' });
    const before = await ctx.pg.all(`select detail from public.seat_logs where event_id = $1 and detail ? 'before'`, [s.event.id]);
    ok(before.length === 1 && JSON.stringify(before).includes('NOTE-SECRET'), 'ก่อนลบ: ประวัติเก็บหมายเหตุเดิมไว้ (fix-17)');
    await ctx.pg.query(`update public.seat_events set event_date = $2 where id = $1`, [s.event.id, addDays(st.today, -1)]);
    await st.u.smgr.rpc('seat_purge_event_personal', { p_id: s.event.id, p_reason: 'ครบกำหนด' });
    const logs = await st.u.sstaff.all(`select action, detail from public.seat_logs where event_id = '${s.event.id}'`);
    const text = JSON.stringify(logs);
    ok(!text.includes('NOTE-SECRET') && !text.includes('0811111111'), `หมายเหตุยังอ่านได้หลังลบ: ${text}`);
    ok(!logs.some((l) => 'before' in l.detail), 'ยังมี detail.before');
    const bulk = logs.find((l) => l.action === 'party_bulk');
    eq(bulk.detail.priority, 'A', 'ประวัติว่าตั้งความสำคัญอะไรยังอยู่');
    eq(logs.find((l) => l.action === 'party_delete').detail.reason, 'ลบตามที่ขอ', 'เหตุผลที่ทีมงานพิมพ์ยังอยู่');
    eq(logs.find((l) => l.action === 'purge').detail.reason, 'ครบกำหนด');
    const p = await row(ctx, a.id);
    eq(p.note, null);
    ok(/^แขก \d+$/.test(p.name), p.name);
    // งานอื่น (ยังไม่ลบข้อมูลส่วนตัว) ไม่ถูกแตะ
    const o = await seedEvent(st.u.sstaff, { name1: 'งาน', name2: 'อื่น' });
    const x = await party(st.u.sstaff, o.event.id, { name: 'สมมติ อื่น', note: 'โน้ตงานอื่น' });
    await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: o.event.id, p_ids: uuids([x.id]), p_patch: { priority: 'B' } });
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_logs where event_id = $1 and detail ? 'before'`, [o.event.id])).n, 1);
  });

  test('นำเข้า: เวลาเพิ่มเรียงตามแถวในไฟล์ (ห่างแถวละ 1 มิลลิวินาที ไม่เกินตอนนี้) ; updated_at = ตอนนี้แบบเดิม ; ดูตัวอย่างไม่บันทึก', async (ctx, st) => {
    const { event } = await seedEvent(st.u.sstaff, { name1: 'เรียง', name2: 'ไฟล์' });
    const rows = Array.from({ length: 30 }, (_, i) => ({ row: i + 1, name: `แขกสมมติ ลำดับ${String(i + 1).padStart(2, '0')}`, side: i % 3 === 0 ? 'bride' : 'groom' }));
    const dry = await st.u.sstaff.rpc('seat_import_parties', { p_event_id: event.id, p_rows: rows, p_client_id: uuid(), p_dry_run: true });
    eq([dry.dry_run, dry.created], [true, 30]);
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_parties where event_id = $1`, [event.id])).n, 0);
    const res = await st.u.sstaff.rpc('seat_import_parties', { p_event_id: event.id, p_rows: rows, p_client_id: uuid(), p_dry_run: false });
    eq(res.created, 30);
    const got = await ctx.pg.all(`
      select name, created_at, updated_at, (extract(epoch from (updated_at - created_at)) * 1000)::numeric(10, 3) as ms
        from public.seat_parties where event_id = $1 order by created_at, id`, [event.id]);
    eq(got.map((g) => g.name), rows.map((r) => r.name), 'เรียงตามเวลาเพิ่ม = ลำดับในไฟล์');
    eq(got.map((g) => Number(g.ms)), Array.from({ length: 30 }, (_, i) => 30 - i), 'แถวแรกเก่าสุด 30 มิลลิวินาที ... แถวสุดท้าย 1 มิลลิวินาที');
    eq(new Set(got.map((g) => String(g.updated_at))).size, 1, 'updated_at = เวลาเดียวกันทั้งไฟล์ (ฟีดการเปลี่ยนแปลงเหมือนเดิม)');
    // seat_get_event (รายชื่อของแอป) เรียงตามไฟล์ด้วย
    const b = await st.u.sstaff.rpc('seat_get_event', { p_id: event.id });
    const bySide = (side) => b.parties.filter((p) => p.side === side).sort((x, y) => (x.created_at < y.created_at ? -1 : x.created_at > y.created_at ? 1 : 0)).map((p) => p.name);
    eq(bySide('groom'), rows.filter((r) => r.side === 'groom').map((r) => r.name));
    eq(bySide('bride'), rows.filter((r) => r.side === 'bride').map((r) => r.name));
  });

  test('ตอบ "ไม่มา" (0/0) แล้วทีมงานตั้ง "มา": หน้าแก้ไขแขก + ตั้งหลายรายชื่อ = ล้างจำนวนที่ตอบ (นับตามที่เชิญ) ; ส่งจำนวนมาเอง / จำนวนจริง / ไม่มา = ไม่แตะ', async (ctx, st) => {
    const { event } = await seedEvent(st.u.sstaff, { name1: 'ตอบ', name2: 'ใหม่' });
    const mk = (name) => party(st.u.sstaff, event.id, { name, adults: 3, kids: 1 });
    const [a, b, c, d, e, f] = await Promise.all(['สมมติ ก', 'สมมติ ข', 'สมมติ ค', 'สมมติ ง', 'สมมติ จ', 'สมมติ ฉ'].map(mk));
    for (const p of [a, b, c, d, e]) await answeredNo(ctx, p.id);
    // ตั้งหลายรายชื่อ "มา" → a, b ล้างเป็นว่าง (นับ 3+1)
    await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: event.id, p_ids: uuids([a.id, b.id]), p_patch: { rsvp: 'yes' } });
    for (const p of [a, b]) {
      const r = await row(ctx, p.id);
      eq([r.rsvp, r.rsvp_adults, r.rsvp_kids, r.rsvp_source], ['yes', null, null, 'staff']);
      eq(await need(ctx, p.id), 4, 'นับตามที่เชิญ');
    }
    // หน้าแก้ไขแขก: ตั้ง "มา" อย่างเดียว → ล้าง ; ตั้ง "มา" + ส่งจำนวนมาเอง → ใช้ตามที่ส่ง ; "ไม่แน่ใจ" → ล้างเหมือนกัน
    let r = await row(ctx, c.id);
    await st.u.sstaff.rpc('seat_save_party', { p: { id: c.id, updated_at: r.v, rsvp: 'yes' } });
    r = await row(ctx, c.id);
    eq([r.rsvp, r.rsvp_adults, r.rsvp_kids], ['yes', null, null]);
    eq(await need(ctx, c.id), 4);
    r = await row(ctx, d.id);
    await st.u.sstaff.rpc('seat_save_party', { p: { id: d.id, updated_at: r.v, rsvp: 'yes', rsvp_adults: 2, rsvp_kids: 0 } });
    r = await row(ctx, d.id);
    eq([r.rsvp, r.rsvp_adults, r.rsvp_kids], ['yes', 2, 0], 'ส่งจำนวนมาเอง = ใช้ตามที่ส่ง');
    r = await row(ctx, e.id);
    await st.u.sstaff.rpc('seat_save_party', { p: { id: e.id, updated_at: r.v, rsvp: 'maybe' } });
    r = await row(ctx, e.id);
    eq([r.rsvp, r.rsvp_adults, r.rsvp_kids], ['maybe', null, null]);
    // จำนวนที่ตอบจริง (มากกว่า 0) ไม่แตะ ; ตั้ง "ไม่มา" ไม่แตะ 0/0
    await ctx.pg.query(`update public.seat_parties set rsvp = 'maybe', rsvp_adults = 2, rsvp_kids = 1 where id = $1`, [f.id]);
    await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: event.id, p_ids: uuids([f.id]), p_patch: { rsvp: 'yes' } });
    r = await row(ctx, f.id);
    eq([r.rsvp, r.rsvp_adults, r.rsvp_kids], ['yes', 2, 1]);
    const g = await mk('สมมติ ช');
    await answeredNo(ctx, g.id);
    await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: event.id, p_ids: uuids([g.id]), p_patch: { rsvp: 'no' } });
    r = await row(ctx, g.id);
    eq([r.rsvp, r.rsvp_adults, r.rsvp_kids], ['no', 0, 0], 'ตั้ง "ไม่มา" = ไม่แตะ');
    // แก้ช่องอื่น (ไม่ส่ง rsvp) = ไม่แตะจำนวนที่ตอบ
    r = await row(ctx, g.id);
    await st.u.sstaff.rpc('seat_save_party', { p: { id: g.id, updated_at: r.v, vip: true } });
    r = await row(ctx, g.id);
    eq([r.rsvp, r.rsvp_adults, r.rsvp_kids, r.vip], ['no', 0, 0, true]);
    // ตั้งความสำคัญหลายรายชื่อยังทำงาน (คัดลอกจาก fix-17 ครบ)
    await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: event.id, p_ids: uuids([g.id]), p_patch: { priority: 'C' } });
    eq((await row(ctx, g.id)).note, 'ความสำคัญ C');
  });

  test('หน้าแก้ไขแขกย้ายโต๊ะ: โต๊ะปลายทางเกินที่นั่ง = ไม่บันทึก (hint over_capacity) ; force = บันทึก ; ไม่เปลี่ยนโต๊ะ/ไม่ใช้ที่นั่ง = ไม่ตรวจ', async (ctx, st) => {
    const { event, t } = await seedEvent(st.u.sstaff, { name1: 'เกิน', name2: 'โต๊ะ' });
    // เพิ่มใหม่ลงโต๊ะแบบแอปรุ่นเก่า (ไม่ส่ง force) = ไม่ตรวจ แบบเดิม
    const six = await party(st.u.sstaff, event.id, { name: 'สมมติ หก', adults: 6, table_id: t.a1.id });
    const three = await party(st.u.sstaff, event.id, { name: 'สมมติ สาม', adults: 3 });
    // แอปรุ่นก่อนที่เปิดค้างไม่ส่ง force (ติ๊กจัดเกินแล้วก็ยังขึ้น) → ข้อความบอกให้โหลดหน้าใหม่
    const msg = 'โต๊ะ A1 ที่นั่งไม่พอ: จะมี 9 คน (นั่งได้ 8) — ติ๊ก "จัดเกิน" ใต้ช่องโต๊ะแล้วกดบันทึกอีกครั้ง หรือเลือกโต๊ะอื่น (ยังไม่ได้บันทึก ; ติ๊กแล้วยังขึ้นข้อความนี้ = โหลดหน้าใหม่ก่อน)';
    await expectErr(() => st.u.sstaff.rpc('seat_save_party', { p: { id: three.id, updated_at: three.updated_at, table_id: t.a1.id, note: 'แก้พร้อมกัน' } }),
      msg, { code: 'P0001', hint: 'over_capacity' });
    let r = await row(ctx, three.id);
    eq([r.table_id, r.note], [null, null], 'ไม่บันทึกอะไรเลย');
    await expectErr(() => st.u.sstaff.rpc('seat_save_party', { p: { id: three.id, updated_at: three.updated_at, table_id: t.a1.id, force: false } }),
      msg, { hint: 'over_capacity' });
    await expectErr(() => st.u.sstaff.rpc('seat_save_party', { p: { id: three.id, updated_at: three.updated_at, table_id: t.a1.id, force: 'x' } }),
      'จัดเกินไม่ถูกต้อง');
    const moved = await st.u.sstaff.rpc('seat_save_party', { p: { id: three.id, updated_at: three.updated_at, table_id: t.a1.id, force: true } });
    eq(moved.table_id, t.a1.id, 'ติ๊กจัดเกิน = บันทึก');
    const log = await ctx.pg.one(`select detail from public.seat_logs where party_id = $1 and action = 'party_update' order by id desc limit 1`, [three.id]);
    eq(log.detail.fields, ['table_id'], 'ประวัติไม่นับ force เป็นช่องที่แก้');
    // โต๊ะเกินอยู่แล้ว: แก้ช่องอื่น/เพิ่มจำนวน (ไม่เปลี่ยนโต๊ะ) = บันทึกได้แบบเดิม ; ส่ง table_id เดิมซ้ำ = ไม่นับว่าเปลี่ยน
    const vip = await st.u.sstaff.rpc('seat_save_party', { p: { id: six.id, updated_at: six.updated_at, adults: 7, vip: true } });
    eq([vip.adults, vip.vip], [7, true]);
    const same = await st.u.sstaff.rpc('seat_save_party', { p: { id: vip.id, updated_at: vip.updated_at, table_id: t.a1.id, kids: 1 } });
    eq([same.table_id, same.kids], [t.a1.id, 1]);
    // ไม่ใช้ที่นั่ง (ตอบไม่มา) ย้ายเข้าโต๊ะเต็มได้ ; ย้ายออกจากโต๊ะ (null) ได้เสมอ
    const no = await party(st.u.sstaff, event.id, { name: 'สมมติ ไม่มา', adults: 2, rsvp: 'no' });
    eq((await st.u.sstaff.rpc('seat_save_party', { p: { id: no.id, updated_at: no.updated_at, table_id: t.a1.id } })).table_id, t.a1.id);
    r = await row(ctx, three.id);
    eq((await st.u.sstaff.rpc('seat_save_party', { p: { id: three.id, updated_at: r.v, table_id: null } })).table_id, null);
    // ย้ายไปโต๊ะที่ว่างพอ = บันทึก
    r = await row(ctx, three.id);
    eq((await st.u.sstaff.rpc('seat_save_party', { p: { id: three.id, updated_at: r.v, table_id: t.a2.id } })).table_id, t.a2.id);
    // เพิ่มแขกใหม่ลงโต๊ะจากหน้าแก้ไขแขกรุ่นนี้ (ส่ง force) : false = ตรวจ / true = บันทึก
    const cid = uuid();
    await expectErr(() => party(st.u.sstaff, event.id, { client_id: cid, name: 'สมมติ ใหม่', adults: 2, table_id: t.a1.id, force: false }),
      'โต๊ะ A1 ที่นั่งไม่พอ: จะมี 10 คน (นั่งได้ 8)', { hint: 'over_capacity' });
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_parties where client_id = $1`, [cid])).n, 0);
    const forced = await party(st.u.sstaff, event.id, { client_id: cid, name: 'สมมติ ใหม่', adults: 2, table_id: t.a1.id, force: true });
    eq(forced.table_id, t.a1.id);
    const fits = await party(st.u.sstaff, event.id, { name: 'สมมติ พอดี', adults: 2, table_id: t.a2.id, force: false });
    eq(fits.table_id, t.a2.id, 'ว่างพอ = บันทึก');
    // เด็กไม่นับที่นั่ง: นับแบบ seat_assign
    const k = await seedEvent(st.u.sstaff, { name1: 'เด็ก', name2: 'ไม่นับ' });
    const ke = await reloadEvent(st.u.sstaff, k.event.id);
    eq((await st.u.sstaff.rpc('seat_update_event', { p: { id: ke.id, updated_at: ke.updated_at, kids_take_seat: false } })).kids_take_seat, false);
    await party(st.u.sstaff, k.event.id, { name: 'สมมติ เจ็ด', adults: 7, table_id: k.t.a1.id });
    const kids = await party(st.u.sstaff, k.event.id, { name: 'สมมติ เด็ก', adults: 1, kids: 3, table_id: k.t.a1.id, force: false });
    eq(kids.table_id, k.t.a1.id, 'เด็ก 3 คนไม่นับที่นั่ง = 8/8 พอดี');
  });

  test('walk-in ลงโต๊ะ: โต๊ะเพิ่งเต็ม = ไม่บันทึก (hint over_capacity) ; ไม่ระบุโต๊ะ / ว่างพอ = บันทึก ; client_id เดิม = รายการเดิม', async (ctx, st) => {
    const { event, t } = await seedEvent(st.u.sstaff, { name1: 'วอล์ก', name2: 'อิน' });
    await party(st.u.sstaff, event.id, { name: 'สมมติ เจ็ด', adults: 7, table_id: t.a1.id });
    const count = async () => (await ctx.pg.one(`select count(*)::int as n from public.seat_parties where event_id = $1`, [event.id])).n;
    const n0 = await count();
    const body = { client_id: uuid(), name: 'สมมติ วอล์กอิน', adults: 2, kids: 0, table_id: t.a1.id, desk: 'โต๊ะ 1' };
    await expectErr(() => st.u.sstaff.rpc('seat_walkin', { p_event_id: event.id, p: body }),
      'โต๊ะ A1 ที่นั่งไม่พอแล้ว: จะมี 9 คน (นั่งได้ 8) — เครื่องอื่นเพิ่งจัดคนลงโต๊ะนี้ เลือกโต๊ะอื่น หรือเพิ่มโดยยังไม่ระบุโต๊ะ (ยังไม่ได้บันทึก)',
      { code: 'P0001', hint: 'over_capacity' });
    eq(await count(), n0, 'ไม่บันทึกอะไรเลย');
    const one = await st.u.sstaff.rpc('seat_walkin', { p_event_id: event.id, p: { ...body, adults: 1 } });
    eq([one.table_id, one.arrived_adults, one.already_saved], [t.a1.id, 1, false], 'พอดี 8/8 = บันทึก');
    const again = await st.u.sstaff.rpc('seat_walkin', { p_event_id: event.id, p: { ...body, adults: 1 } });
    eq([again.id, again.already_saved], [one.id, true], 'กดซ้ำ = รายการเดิม (ไม่ตรวจซ้ำ)');
    const free = await st.u.sstaff.rpc('seat_walkin', { p_event_id: event.id, p: { ...body, client_id: uuid(), table_id: null } });
    eq(free.table_id, null, 'ไม่ระบุโต๊ะ = บันทึก');
    const a2 = await st.u.sstaff.rpc('seat_walkin', { p_event_id: event.id, p: { ...body, client_id: uuid(), table_id: t.a2.id } });
    eq(a2.table_id, t.a2.id);
  });

  test('แก้จำนวน (p_update) หลังอีกเครื่องยกเลิกเช็คอิน = ไม่บันทึก (hint not_checked_in) ; เช็คอินใหม่ตามปกติได้ ; แก้จำนวนตอนเช็คอินอยู่ = แบบเดิม', async (ctx, st) => {
    const { event, t } = await seedEvent(st.u.sstaff, { name1: 'เช็ค', name2: 'อิน' });
    const p = await party(st.u.sstaff, event.id, { name: 'สมมติ เช็คอิน', adults: 3, table_id: t.a1.id });
    const ci = (adults, upd) => st.u.sstaff.rpc('seat_checkin', { p_event_id: event.id, p_party_id: p.id, p_adults: adults, p_kids: 0, p_desk: 'โต๊ะ 1', p_update: upd });
    const first = await ci(3, false);
    ok(first.party.checked_in_at, 'เช็คอินแล้ว');
    const upd = await ci(2, true);
    eq(upd.party.arrived_adults, 2, 'แก้จำนวนตอนเช็คอินอยู่ = แบบเดิม');
    await st.u.sstaff.rpc('seat_undo_checkin', { p_event_id: event.id, p_party_id: p.id, p_reason: 'กดผิดคน' });
    await expectErr(() => ci(4, true), 'กลุ่มนี้ถูกยกเลิกเช็คอินจากเครื่องอื่นแล้ว — ยังไม่ได้บันทึก ตรวจกับแขก ถ้ามาจริงกดเช็คอินใหม่',
      { code: 'P0001', hint: 'not_checked_in' });
    const r = await row(ctx, p.id);
    eq([r.checked_in_at, r.arrived_adults], [null, null], 'ยังไม่เช็คอิน (การยกเลิกไม่หาย)');
    const again = await ci(4, false);
    eq([!!again.party.checked_in_at, again.party.arrived_adults], [true, 4], 'กดเช็คอินใหม่ = ได้ตามปกติ');
  });

  test('สร้างงานแบบคัดลอกงานเดิม + แขก: เวลาเพิ่มเรียงตามลำดับของงานเดิม (ห่างแถวละ 1 มิลลิวินาที ไม่เกินตอนนี้) ; รอตรวจไม่คัดลอก ; เวลาเท่ากันในงานเดิม = ตามรหัส', async (ctx, st) => {
    const { event } = await seedEvent(st.u.sstaff, { name1: 'ต้น', name2: 'แบบ' });
    const rows = Array.from({ length: 14 }, (_, i) => ({ row: i + 1, name: `แขกสมมติ ต้นแบบ${String(i + 1).padStart(2, '0')}`, side: i % 3 === 1 ? 'bride' : 'groom' }));
    eq((await st.u.sstaff.rpc('seat_import_parties', { p_event_id: event.id, p_rows: rows, p_client_id: uuid(), p_dry_run: false })).created, 14);
    const late = await party(st.u.sstaff, event.id, { name: 'สมมติ เพิ่มทีหลัง', side: 'bride' });
    const review = await party(st.u.sstaff, event.id, { name: 'สมมติ รอตรวจ', side: 'groom' });
    // จำลองข้อมูลเดิม (ฐานข้อมูลทดสอบ): แขกรอตรวจ + แขกที่นำเข้าก่อนรัน fix-28 (เวลาเพิ่มเท่ากัน)
    await ctx.pg.query(`update public.seat_parties set needs_review = true where id = $1`, [review.id]);
    await ctx.pg.query(`update public.seat_parties as p set created_at = x.c
                           from (select min(created_at) as c from public.seat_parties where event_id = $1) as x
                          where p.event_id = $1 and p.name in ('แขกสมมติ ต้นแบบ03', 'แขกสมมติ ต้นแบบ04', 'แขกสมมติ ต้นแบบ05')`, [event.id]);
    const srcOrder = (await ctx.pg.all(`select name from public.seat_parties where event_id = $1 and not needs_review order by created_at, id`, [event.id]))
      .map((r) => r.name);
    eq(srcOrder.length, 15);
    eq(srcOrder.at(-1), late.name);
    const srcBefore = await ctx.pg.all(`select id, created_at, updated_at from public.seat_parties where event_id = $1 order by id`, [event.id]);
    const cp = await st.u.sstaff.rpc('seat_create_event', { p: { client_id: uuid(), name1: 'คัด', name2: 'ลอก', event_date: '2099-03-01', copy_from_event_id: event.id, copy_guests: true } });
    eq(cp.already_saved, false);
    const got = await ctx.pg.all(`
      select name, side, created_at <= now() as le, (extract(epoch from (updated_at - created_at)) * 1000)::numeric(10, 3) as ms
        from public.seat_parties where event_id = $1 order by created_at, id`, [cp.id]);
    eq(got.map((g) => g.name), srcOrder, 'เรียงตามงานเดิม (รวมแถวเวลาเท่ากัน = ตามรหัสของงานเดิม)');
    eq(got.map((g) => Number(g.ms)), Array.from({ length: 15 }, (_, i) => 15 - i), 'แถวแรกเก่าสุด 15 มิลลิวินาที ... แถวสุดท้าย 1 มิลลิวินาที');
    ok(got.every((g) => g.le), 'ไม่เกินเวลาตอนนี้');
    // รายชื่อของแอป (seat_get_event + เรียงตามเวลาเพิ่มในแต่ละฝ่าย) = เหมือนงานเดิม
    const b = await st.u.sstaff.rpc('seat_get_event', { p_id: cp.id });
    const a = await st.u.sstaff.rpc('seat_get_event', { p_id: event.id });
    const bySide = (list, side) => list.filter((p) => p.side === side && !p.needs_review).map((p) => p.name);
    for (const side of ['groom', 'bride']) eq(bySide(b.parties, side), bySide(a.parties, side), side);
    // งานเดิมไม่ถูกแตะ
    eq(await ctx.pg.all(`select id, created_at, updated_at from public.seat_parties where event_id = $1 order by id`, [event.id]), srcBefore);
    // คัดลอกเฉพาะผัง (ไม่เอาแขก) / ส่งซ้ำ client_id เดิม = งานเดิม (แบบเดิม)
    const cid = uuid();
    const noGuests = await st.u.sstaff.rpc('seat_create_event', { p: { client_id: cid, name1: 'ผัง', name2: 'อย่างเดียว', event_date: '2099-03-02', copy_from_event_id: event.id } });
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_parties where event_id = $1`, [noGuests.id])).n, 0);
    const again = await st.u.sstaff.rpc('seat_create_event', { p: { client_id: cid, name1: 'ผัง', name2: 'อย่างเดียว', event_date: '2099-03-02', copy_from_event_id: event.id } });
    eq([again.id, again.already_saved], [noGuests.id, true]);
    // งานเดิมไม่มีแขก = คัดลอกได้ (ไม่มีแถว)
    const empty = await seedEvent(st.u.sstaff, { name1: 'ว่าง', name2: 'เปล่า' });
    const cpEmpty = await st.u.sstaff.rpc('seat_create_event', { p: { client_id: uuid(), name1: 'คัด', name2: 'ว่าง', event_date: '2099-03-03', copy_from_event_id: empty.event.id, copy_guests: true } });
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_parties where event_id = $1`, [cpEmpty.id])).n, 0);
    // ประวัติการสร้างงานเหมือนเดิม
    const log = await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'event_create'`, [cp.id]);
    eq([log.detail.source, log.detail.copy_guests, log.detail.layout_linked], ['copy', true, false]);
  });

  test('ยังไม่ได้รัน fix-17 → หยุดทันทีพร้อมข้อความไทย และไม่แก้อะไรเลย', async () => {
    const ctx2 = await createDb({ upTo: 'supabase-fix-16-seating-more-items.sql' });
    try {
      const sigs = ['public.seat_save_party(jsonb)', 'public.seat_checkin(uuid, uuid, integer, integer, text, boolean)',
        'public.seat_purge_event_personal(uuid, text)', 'public.seat_create_event(jsonb)'];
      const src0 = await Promise.all(sigs.map((s) => fnDef(ctx2, s)));
      await expectErr(() => loadSqlFile(ctx2, FIX28), PREREQ_MSG);
      const src1 = await Promise.all(sigs.map((s) => fnDef(ctx2, s)));
      eq(src1, src0, 'ฟังก์ชันยังเป็นแบบเดิม');
      ok(!src1.some((s) => s.includes('fix-28')));
    } finally {
      await ctx2.db.close();
    }
  });

  test('รัน fix-12 / fix-15 / fix-17 ซ้ำแล้วตารางตรวจผลของ fix-28 จับได้ ("ยังเป็นแบบเดิม") ; รัน fix-28 ต่อท้ายกลับมาถูกต้อง (ความสำคัญหลายรายชื่อกลับมาด้วย)', async () => {
    const ctx2 = await createDb();
    try {
      const u = await makeUsers(ctx2);
      const { event } = await seedEvent(u.sstaff, { name1: 'รัน', name2: 'ซ้ำ' });
      const p = await party(u.sstaff, event.id, { name: 'สมมติ รันซ้ำ', adults: 2 });
      await loadSqlFile(ctx2, FIX12);
      const stale = checkRows(await ctx2.db.exec(await selfCheckSql(FIX28)));
      eq(stale.filter(([n]) => n <= 6).map(([, v]) => v), [STALE, STALE, STALE, STALE, STALE, STALE]);
      const rows = checkRows(await loadSqlFile(ctx2, FIX28));
      ok(allOk(rows), JSON.stringify(rows));
      const f17 = checkRows(await ctx2.db.exec(await selfCheckSql(FIX17)));
      ok(allOk(f17), `fix-17: ${JSON.stringify(f17)}`);
      await u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: event.id, p_ids: uuids([p.id]), p_patch: { priority: 'B' } });
      eq((await ctx2.pg.one(`select note from public.seat_parties where id = $1`, [p.id])).note, 'ความสำคัญ B');
      // รัน fix-17 ซ้ำ = ตั้งหลายรายชื่อกลับเป็นแบบเดิม → แถว 3 จับได้ ; รัน fix-28 ซ้ำกลับมาถูกต้อง
      await loadSqlFile(ctx2, FIX17);
      const s3 = checkRows(await ctx2.db.exec(await selfCheckSql(FIX28)));
      eq(s3.find(([n]) => n === 3)[1], STALE);
      ok(allOk(checkRows(await loadSqlFile(ctx2, FIX28))));
      // รัน fix-15 ซ้ำ = สร้างงานกลับเป็นแบบเดิม → แถว 6 จับได้ (แถวอื่นไม่กระทบ) ; รัน fix-28 ซ้ำกลับมาถูกต้อง
      await loadSqlFile(ctx2, FIX15);
      const s6 = checkRows(await ctx2.db.exec(await selfCheckSql(FIX28)));
      eq(s6.filter(([, v]) => !v.startsWith('ถูกต้อง')), [[6, STALE]]);
      ok(allOk(checkRows(await loadSqlFile(ctx2, FIX28))));
      const f15 = checkRows(await ctx2.db.exec(await selfCheckSql(FIX15)));
      ok(allOk(f15), `fix-15: ${JSON.stringify(f15)}`);
    } finally {
      await ctx2.db.close();
    }
  });
}
