// supabase-fix-13 (06/12/2569): แขกเห็น "เพื่อนร่วมโต๊ะ" เป็นค่าเริ่มต้น — "ต้องขึ้นมาว่ามีใครนั่งโต๊ะร่วมกับเราด้วย"
//   ตารางตรวจผลทุกแถว "ถูกต้อง", ฐานข้อมูลแบบ production (fix-12 รุ่นที่รันจริง: ค่าเริ่มต้น = ปิด) → งานเดิมเปิดทุกงาน + จดประวัติ
//   + เวอร์ชันงานขยับ (หน้าจอที่เปิดค้างบันทึกทับไม่ได้), งานใหม่เปิดเอง, เจ้าภาพปิดแล้วหน้าแขกไม่เห็น, รันซ้ำไม่เปิดงานที่ปิดเอง,
//   tablemates_total + เพดาน 12 ชื่อ (ไม่รวมตัวเอง/ไม่มา/รอตรวจ), ยังไม่รัน fix-12 = หยุด, รัน fix-12 ซ้ำแล้วตารางตรวจผลจับได้
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid, REPO } from '../run.mjs';
import { makeUsers, seedEvent, party, reloadEvent, bkkToday, addDays } from './lib/seat.js';

const FIX12 = 'supabase-fix-12-seating.sql';
const FIX13 = 'supabase-fix-13-seating-tablemates.sql';
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const allOk = (rows) => rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

const pub = (ctx, fn, args) => ctx.service.rpc(fn, args);
const setTm = async (user, id, on) => {
  const e = await reloadEvent(user, id);
  return user.rpc('seat_update_event', { p: { id, updated_at: e.updated_at, show_tablemates: on } });
};

// ฐานข้อมูลแบบที่ production เป็นตอนนี้: รัน fix-12 รุ่นเดิม (ค่าเริ่มต้น = ปิด) แล้วมีงานอยู่ก่อน fix-13
async function productionLike() {
  const ctx = await createDb({ upTo: FIX12 });
  await ctx.pg.query(`alter table public.seat_events alter column show_tablemates set default false`);
  const u = await makeUsers(ctx);
  return { ctx, u };
}

export function register(test) {
  test('fix-13: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ)', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX13]);
    eq(rows.map(([n]) => n), [1, 2, 3, 4, 5, 6]);
    ok(allOk(rows), `มีแถวที่ไม่ถูกต้อง: ${JSON.stringify(rows)}`);
    eq(rows[1][1], 'ถูกต้อง — ตอนนี้เปิดอยู่ 0 จาก 0 งาน');
  });

  test('งานใหม่ (ทั้งค่าเริ่มต้นของคอลัมน์และ seat_create_event) เปิดเพื่อนร่วมโต๊ะเอง — หน้าแขกเห็นทันที', async (ctx, st) => {
    const r = await ctx.pg.one(`select pg_get_expr(d.adbin, d.adrelid) as def
                                  from pg_attribute as a join pg_attrdef as d on d.adrelid = a.attrelid and d.adnum = a.attnum
                                 where a.attrelid = 'public.seat_events'::regclass and a.attname = 'show_tablemates'`);
    eq(r.def, 'true');
    const s = await seedEvent(st.u.sstaff, { event_date: addDays(st.today, 7) });
    eq(s.event.show_tablemates, true);
    const me = await party(st.u.sstaff, s.event.id, { name: 'คุณนุ่น ใจดี', nickname: 'นุ่น', table_id: s.t.a1.id });
    await party(st.u.sstaff, s.event.id, { name: 'นาย สมชาย รักเรียน', phone: '0899999999', note: 'NOTE-SECRET', table_id: s.t.a1.id });
    await party(st.u.sstaff, s.event.id, { name: 'Mrs. Anna Lee', table_id: s.t.a1.id });
    await party(st.u.sstaff, s.event.id, { name: 'ไม่มา ร่วมโต๊ะ', table_id: s.t.a1.id, rsvp: 'no' });
    const rv = await party(st.u.sstaff, s.event.id, { name: 'รอตรวจ ร่วมโต๊ะ', table_id: s.t.a1.id });
    await ctx.pg.query(`update public.seat_parties set needs_review = true where id = $1`, [rv.id]);
    await party(st.u.sstaff, s.event.id, { name: 'โต๊ะอื่น คนละโต๊ะ', table_id: s.t.a2.id });
    const r1 = await pub(ctx, 'seat_pub_search', { p_slug: s.event.slug, p_q: 'นุ่น' });
    eq([r1.results[0].tablemates, r1.results[0].tablemates_total], [['Anna', 'สมชาย'], 2]);
    const p = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq([p.party.tablemates, p.party.tablemates_total], [['Anna', 'สมชาย'], 2]);
    const txt = JSON.stringify([r1, p]);
    for (const secret of ['0899999999', 'NOTE-SECRET', 'รักเรียน', 'Lee', 'ไม่มา', 'รอตรวจ', 'โต๊ะอื่น']) {
      ok(!txt.includes(secret), `หน้าแขกหลุด "${secret}"`);
    }
  });

  test('เกิน 12 ชื่อ: ส่ง 12 ชื่อ + tablemates_total = จำนวนจริง (หน้าแขกขึ้น "และอีก N รายชื่อ") / ไม่มีใครอื่น = [] และ 0', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'โต๊ะ', name2: 'ยาว', event_date: addDays(st.today, 7) });
    const me = await party(st.u.sstaff, s.event.id, { name: 'เจ้าของ ลิงก์', table_id: s.t.a2.id });
    const alone = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq([alone.party.tablemates, alone.party.tablemates_total], [[], 0]);
    for (let i = 1; i <= 14; i++) {
      await party(st.u.sstaff, s.event.id, { name: `เพื่อน${String(i).padStart(2, '0')} สกุลลับ`, table_id: s.t.a2.id });
    }
    const p = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq([p.party.tablemates.length, p.party.tablemates_total], [12, 14]);
    ok(p.party.tablemates.every((n) => !n.includes('สกุลลับ')), 'ส่งนามสกุลไปหน้าแขก');
  });

  test('ชื่อสั้นตัดที่ช่องว่างทุกแบบ: เว้นวรรคไม่ตัดบรรทัด/แท็บ/เว้นวรรคเต็มตัว/ช่องว่างกว้างศูนย์ ไม่ทำให้นามสกุลหลุดไปหน้าแขก', async (ctx, st) => {
    const sn = async (name, nick = null) => (await ctx.pg.one(`select public.seat_short_name($1, $2) as n`, [name, nick])).n;
    for (const sp of [' ', '	', '　', ' ', '​', '  ']) {
      eq(await sn(`สมชาย${sp}ใจดี`), 'สมชาย', `ช่องว่าง U+${sp.codePointAt(0).toString(16)}`);
      eq(await sn(`นาย${sp}สมชาย${sp}ใจดี`), 'สมชาย', `คำนำหน้า + ช่องว่าง U+${sp.codePointAt(0).toString(16)}`);
    }
    eq(await sn(' คุณสมหญิง รักดี และครอบครัว '), 'สมหญิง');
    eq(await sn('Mrs. Anna Lee'), 'Anna');
    eq(await sn('สมชาย ใจดี +2'), 'สมชาย');
    eq(await sn('สมหญิง รักดี', ' ต้น　'), 'ต้น');
    eq(await sn('พี่ ต้อม', 'พี่ ต้อม'), 'พี่ ต้อม', 'ชื่อเล่นแสดงทั้งคำเหมือนเดิม');
    eq(await sn('', null), 'แขก');
    eq(await sn(' 	', '  '), 'แขก');
    eq(await sn(null, null), 'แขก');
    // ผ่านหน้าแขกจริง: เพื่อนร่วมโต๊ะที่ชื่อมีเว้นวรรคพิเศษ (วางมาจาก LINE) เห็นแค่ชื่อแรก
    const s = await seedEvent(st.u.sstaff, { name1: 'เว้น', name2: 'วรรค', event_date: addDays(st.today, 7) });
    const me = await party(st.u.sstaff, s.event.id, { name: 'เจ้าของ ลิงก์', table_id: s.t.a1.id });
    const nb = await party(st.u.sstaff, s.event.id, { name: 'ทดสอบ ก่อน', table_id: s.t.a1.id });
    // บันทึกผ่าน RPC ทำความสะอาดชื่อให้แล้ว — จำลองแถวที่มีเว้นวรรคพิเศษค้างอยู่ (นำเข้าเก่า/แก้ตรง)
    await ctx.pg.query(`update public.seat_parties set name = $2 where id = $1`, [nb.id, 'สมศรี นามสกุลลับ']);
    const p = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq(p.party.tablemates, ['สมศรี']);
    ok(!JSON.stringify(p).includes('นามสกุลลับ'), 'นามสกุลหลุดไปหน้าแขก');
  });

  test('เจ้าภาพปิดสวิตช์ = หน้าแขกไม่มีเพื่อนร่วมโต๊ะ (ทั้งรายชื่อและจำนวน) / เปิดกลับได้', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'ปิด', name2: 'สวิตช์', event_date: addDays(st.today, 7) });
    const me = await party(st.u.sstaff, s.event.id, { name: 'ทดสอบ ปิดสวิตช์', table_id: s.t.a1.id });
    await party(st.u.sstaff, s.event.id, { name: 'เพื่อน ร่วมโต๊ะ', table_id: s.t.a1.id });
    const off = await setTm(st.u.sstaff, s.event.id, false);
    eq(off.show_tablemates, false);
    const r = await pub(ctx, 'seat_pub_search', { p_slug: s.event.slug, p_q: 'ปิดสวิตช์' });
    ok(!('tablemates' in r.results[0]) && !('tablemates_total' in r.results[0]), 'ปิดแล้วยังเห็นเพื่อนร่วมโต๊ะ');
    const p = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    ok(!('tablemates' in p.party) && !('tablemates_total' in p.party), 'ลิงก์ส่วนตัวยังเห็นเพื่อนร่วมโต๊ะ');
    await setTm(st.u.sstaff, s.event.id, true);
    const back = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq([back.party.tablemates, back.party.tablemates_total], [['เพื่อน'], 1]);
  });

  test('production: งานเดิมเปิดให้ทุกงาน + จดประวัติ + เวอร์ชันงานขยับ ; งานที่เปิดอยู่แล้วไม่แตะ ; รันซ้ำไม่เปิดงานที่เจ้าภาพปิดเอง', async () => {
    const { ctx, u } = await productionLike();
    try {
      const today = await bkkToday(ctx);
      const a = await seedEvent(u.sstaff, { name1: 'เดิม', name2: 'หนึ่ง', event_date: addDays(today, 7) });
      const b = await seedEvent(u.sstaff, { name1: 'เดิม', name2: 'สอง', event_date: addDays(today, 9) }, { publish: false });
      const c = await seedEvent(u.sstaff, { name1: 'เดิม', name2: 'สาม', event_date: addDays(today, 11) });
      eq([a.event.show_tablemates, b.event.show_tablemates, c.event.show_tablemates], [false, false, false]);
      await u.smgr.rpc('seat_set_event_archived', { p_id: c.event.id, p_archived: true }); // งานเก็บถาวรก็เปิดด้วย (เปิดกลับมาใช้ได้)
      const d = await seedEvent(u.sstaff, { name1: 'เปิด', name2: 'อยู่แล้ว', event_date: addDays(today, 5) });
      const dOn = await setTm(u.sstaff, d.event.id, true);
      const me = await party(u.sstaff, a.event.id, { name: 'แขก งานเดิม', table_id: a.t.a1.id });
      await party(u.sstaff, a.event.id, { name: 'เพื่อน งานเดิม', table_id: a.t.a1.id });
      const before = await pub(ctx, 'seat_pub_party', { p_slug: a.event.slug, p_token: me.token });
      ok(!('tablemates' in before.party), 'ก่อนรัน fix-13 งานเดิมยังปิดอยู่');
      const stale = await reloadEvent(u.sstaff, a.event.id); // หน้าจอพนักงานที่เปิดค้างไว้ก่อนรัน
      const logs0 = (await ctx.pg.one(`select count(*)::int as n from public.seat_logs where actor_name = 'ระบบ (fix-13)'`)).n;
      eq(logs0, 0);

      const res = await loadSqlFile(ctx, FIX13);
      const rows = checkRows(res);
      ok(allOk(rows), `ตารางตรวจผลไม่ถูกต้อง: ${JSON.stringify(rows)}`);
      eq(rows[1][1], 'ถูกต้อง — ตอนนี้เปิดอยู่ 4 จาก 4 งาน');

      const on = await ctx.pg.all(`select id::text as id, show_tablemates as on from public.seat_events order by created_at`);
      eq(on.map((x) => x.on), [true, true, true, true]);
      const logs = await ctx.pg.all(`select event_id::text as id, action, detail from public.seat_logs
                                      where actor_name = 'ระบบ (fix-13)' order by event_id`);
      eq(logs.map((x) => x.id).sort(), [a.event.id, b.event.id, c.event.id].sort(), 'จดประวัติเฉพาะงานที่เปลี่ยน');
      eq(logs[0].action, 'event_update');
      eq(logs[0].detail, { fields: ['show_tablemates'], by: 'supabase-fix-13' });
      // งานที่เปิดอยู่แล้วไม่ถูกแตะ (เวอร์ชันเดิม)
      eq((await reloadEvent(u.sstaff, d.event.id)).updated_at, dOn.updated_at);
      // หน้าจอที่เปิดค้างไว้บันทึกทับกลับเป็น "ปิด" ไม่ได้ ต้องโหลดใหม่ก่อน
      await expectErr(() => u.sstaff.rpc('seat_update_event', { p: { id: a.event.id, updated_at: stale.updated_at, show_tablemates: false } }),
        'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดใหม่');
      const after = await pub(ctx, 'seat_pub_party', { p_slug: a.event.slug, p_token: me.token });
      eq([after.party.tablemates, after.party.tablemates_total], [['เพื่อน'], 1]);
      // งานใหม่หลังรัน = เปิด
      const n = await seedEvent(u.sstaff, { name1: 'ใหม่', name2: 'หลังรัน', event_date: addDays(today, 3) });
      eq(n.event.show_tablemates, true);

      // เจ้าภาพปิดเอง แล้วรันไฟล์ซ้ำ 2 รอบ → ยังปิด ไม่จดประวัติเพิ่ม
      await setTm(u.sstaff, a.event.id, false);
      const r2 = checkRows(await loadSqlFile(ctx, FIX13));
      checkRows(await loadSqlFile(ctx, FIX13));
      ok(allOk(r2), `รันซ้ำแล้วตารางตรวจผลไม่ถูกต้อง: ${JSON.stringify(r2)}`);
      eq(r2[1][1], 'ถูกต้อง — ตอนนี้เปิดอยู่ 4 จาก 5 งาน');
      eq((await reloadEvent(u.sstaff, a.event.id)).show_tablemates, false, 'รันซ้ำแล้วเปิดงานที่เจ้าภาพปิดเอง');
      eq((await ctx.pg.one(`select count(*)::int as n from public.seat_logs where actor_name = 'ระบบ (fix-13)'`)).n, 3);
      const gone = await pub(ctx, 'seat_pub_party', { p_slug: a.event.slug, p_token: me.token });
      ok(!('tablemates' in gone.party), 'ปิดแล้วหน้าแขกยังเห็น');
    } finally {
      await ctx.db.close();
    }
  });

  test('รัน fix-12 ซ้ำภายหลัง: ตารางตรวจผลจับได้ ("ยังเป็นแบบเดิม") / รัน fix-13 ต่อท้ายกลับมาถูกต้อง ; สวิตช์ของงานไม่ถูกรีเซ็ต', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'รัน', name2: 'ซ้ำ', event_date: addDays(st.today, 7) });
    await setTm(st.u.sstaff, s.event.id, false);
    await loadSqlFile(ctx, FIX12);
    const q = `select p.prosrc like '%tablemates_total%' as has from pg_proc as p
                where p.oid = 'public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure`;
    eq((await ctx.pg.one(q)).has, false);
    // ตารางตรวจผลของ fix-13 (ส่วนหลัง commit — อ่านอย่างเดียว) ขึ้น "ยังเป็นแบบเดิม" ที่แถว 3
    const text = await readFile(path.join(REPO, FIX13), 'utf8');
    const check = checkRows(await ctx.db.exec(text.slice(text.lastIndexOf('commit;') + 7)));
    eq(check[2], [3, 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย']);
    eq(check[3], [4, 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย'], 'seat_short_name รุ่น fix-12 (ตัดเฉพาะเว้นวรรคธรรมดา) ต้องถูกจับได้');
    eq((await reloadEvent(st.u.sstaff, s.event.id)).show_tablemates, false);
    const rows = checkRows(await loadSqlFile(ctx, FIX13));
    ok(allOk(rows), JSON.stringify(rows));
    eq((await ctx.pg.one(q)).has, true);
    eq((await reloadEvent(st.u.sstaff, s.event.id)).show_tablemates, false, 'รันไฟล์ซ้ำแล้วเปิดงานที่ปิดเอง');
  });

  test('สิทธิ์: ตัวช่วยเพื่อนร่วมโต๊ะเรียกตรงไม่ได้ทุกบทบาท (anon / ผู้ล็อกอิน / service_role)', async (ctx, st) => {
    const args = { p_event_id: uuid(), p_table_id: 'x', p_self: uuid() };
    for (const fn of ['seat_pub_tablemates_count', 'seat_pub_tablemates']) {
      await expectErr(() => ctx.anon.rpc(fn, args), 'permission denied', { code: '42501' });
      await expectErr(() => st.u.smgr.rpc(fn, args), 'permission denied', { code: '42501' });
      await expectErr(() => st.u.admin.rpc(fn, args), 'permission denied', { code: '42501' });
      await expectErr(() => ctx.service.rpc(fn, args), 'permission denied', { code: '42501' });
    }
    for (const who of [ctx.anon, st.u.smgr, ctx.service]) {
      await expectErr(() => who.rpc('seat_short_name', { p_name: 'สมชาย ใจดี', p_nickname: null }), 'permission denied', { code: '42501' });
    }
    const r = await ctx.pg.one(`select has_function_privilege('service_role', 'public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure, 'EXECUTE') as s,
                                       has_function_privilege('authenticated', 'public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure, 'EXECUTE') as a`);
    eq(r, { s: false, a: false });
  });

  test('ยังไม่ได้รัน fix-12 → fix-13 หยุดทันทีพร้อมข้อความไทย และไม่สร้างอะไรเลย', async () => {
    const ctx2 = await createDb({ upTo: 'supabase-fix-11-wedding-source-detail.sql' });
    try {
      await expectErr(() => loadSqlFile(ctx2, FIX13), 'ต้องรัน supabase-fix-12-seating.sql ให้เสร็จก่อน');
      eq((await ctx2.pg.one(`select to_regprocedure('public.seat_pub_tablemates_count(uuid, text, uuid)') is null as none`)).none, true);
    } finally {
      await ctx2.db.close();
    }
  });
}
