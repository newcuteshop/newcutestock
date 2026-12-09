// supabase-fix-18 (09/12/2569): หน้าแขกเห็นชื่อเพื่อนร่วมโต๊ะบนเก้าอี้ของเขา (ผัง 3 มิติ) — seat_pub_match_json ส่ง "mates"
//   บอส: "ต้องทำให้ซูมเข้าไปได้อีก ให้เห็นชื่อคนที่นั่งให้ครบๆ รวมถึงตรงหน้าสแกนของแขกด้วย"
//   ตารางตรวจผลทุกแถว "ถูกต้อง" (+ CRLF), คัดคนแบบเดียวกับรายชื่อเพื่อนร่วมโต๊ะ (ไม่รวมตัวเอง/ไม่มา/ต้องตรวจซ้ำ/ยังไม่เลือกที่นั่ง),
//   ชื่อสั้นเท่านั้น, ปิดแสดงเพื่อนร่วมโต๊ะ/โต๊ะซ่อน = ไม่มีคีย์, ลิงก์ส่วนตัวมีเหมือนผลค้นหา, สิทธิ์ตัวช่วย,
//   รันซ้ำ 2 รอบ / รัน fix-14 ซ้ำแล้วตารางตรวจผลจับได้ / ยังไม่รัน fix-14 = หยุด
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, REPO } from '../run.mjs';
import { makeUsers, seedEvent, party, reloadEvent, bkkToday, addDays, table } from './lib/seat.js';

const FIX14 = 'supabase-fix-14-seating-seatnumbers.sql';
const FIX17 = 'supabase-fix-17-seating-priority.sql';
const FIX18 = 'supabase-fix-18-seating-mate-chairs.sql';
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const allOk = (rows) => rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));
const selfCheckSql = async () => (await readFile(path.join(REPO, FIX18), 'utf8')).replace(/\r\n/g, '\n').split('\ncommit;\n')[1];
const pub = (ctx, fn, args) => ctx.service.rpc(fn, args);
const assign = (u, eventId, moves) => u.rpc('seat_assign', { p_event_id: eventId, p_moves: moves, p_force: false });
const save = (u, id, doc, rev) => u.rpc('seat_save_layout', { p_id: id, p_layout: doc, p_rev: rev, p_unassign_removed: false });
const withItem = (doc, id, fn) => ({ ...doc, items: doc.items.map((i) => (i.id === id ? fn(i) : i)) });
const setTm = async (user, id, on) => {
  const e = await reloadEvent(user, id);
  return user.rpc('seat_update_event', { p: { id, updated_at: e.updated_at, show_tablemates: on } });
};
// โต๊ะยาว L1 8 ที่ เลข 1–8 (ฝั่ง a = 1–4, ฝั่ง b = 5–8)
const L1_LABELS = { a1: '1', a2: '2', a3: '3', a4: '4', b1: '5', b2: '6', b3: '7', b4: '8' };
async function seatEvent(user, today) {
  const s = await seedEvent(user, { event_date: addDays(today, 7) });
  const e0 = await reloadEvent(user, s.event.id);
  const l1 = table({ prefix: 'L', num: 1, shape: 'rect', w: 3, h: 0.9, seats: 8, x: 10, y: 10,
    seatno: { scheme: 'sides', start: 'a1', dir: 'cw', first: 1, labels: L1_LABELS } });
  await save(user, s.event.id, { ...e0.layout, items: [...e0.layout.items, l1] }, e0.layout_rev);
  return { ...s, l1 };
}
// งาน: ฉัน (b1) + สมชาย (a1 a2) + มานี (a4) + ยังไม่เลือกที่นั่ง + ไม่มา (a3) + ต้องตรวจซ้ำ (b4)
async function seated(ctx, u, today) {
  const s = await seatEvent(u.sstaff, today);
  const me = await party(u.sstaff, s.event.id, { name: 'คุณนุ่น ใจดี', nickname: 'นุ่น', adults: 1 });
  const a = await party(u.sstaff, s.event.id, { name: 'นาย สมชาย รักเรียน', adults: 2, phone: '0812345678', note: 'ญาติฝ่ายเจ้าบ่าว' });
  const b = await party(u.sstaff, s.event.id, { name: 'มานี มีนา', nickname: 'มานี', adults: 1 });
  const none = await party(u.sstaff, s.event.id, { name: 'ต้นกล้า ยังไม่เลือก', table_id: s.l1.id });
  const no = await party(u.sstaff, s.event.id, { name: 'ไม่มา ร่วมโต๊ะ', adults: 1 });
  const rv = await party(u.sstaff, s.event.id, { name: 'ตรวจซ้ำ ร่วมโต๊ะ', adults: 1 });
  await assign(u.sstaff, s.event.id, [
    { party_id: me.id, table_id: s.l1.id, chairs: ['b1'] },
    { party_id: a.id, table_id: s.l1.id, chairs: ['a2', 'a1'] },
    { party_id: b.id, table_id: s.l1.id, chairs: ['a4'] },
    { party_id: no.id, table_id: s.l1.id, chairs: ['a3'] },
    { party_id: rv.id, table_id: s.l1.id, chairs: ['b4'] },
  ]);
  await ctx.pg.query(`update public.seat_parties set rsvp = 'no' where id = $1`, [no.id]);
  await ctx.pg.query(`update public.seat_parties set needs_review = true where id = $1`, [rv.id]);
  return { s, me, a, b, none };
}
// เรียงตามชื่อเต็ม ("นาย สมชาย …" ก่อน "มานี …") ; เก้าอี้ตามลำดับที่เลือก
const WANT = [
  { n: 'สมชาย', c: [{ key: 'a2', label: '2' }, { key: 'a1', label: '1' }] },
  { n: 'มานี', c: [{ key: 'a4', label: '4' }] },
];

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

export function register(test) {
  test('fix-18: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ)', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX18]);
    eq(rows.map(([n]) => n), [1, 2, 3]);
    ok(allOk(rows), `มีแถวที่ไม่ถูกต้อง: ${JSON.stringify(rows)}`);
    eq(rows[2][1], 'ถูกต้อง — งานที่เปิดแสดงเพื่อนร่วมโต๊ะ 0 งาน · แขกที่เลือกที่นั่งแล้ว 0 กลุ่ม (ไม่ได้แก้)');
  });

  test('ผลค้นหา/ลิงก์ส่วนตัว: เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว = ชื่อสั้น + เก้าอี้ ; ไม่รวมตัวเอง/ไม่มา/ต้องตรวจซ้ำ/ยังไม่เลือก', async (ctx, st) => {
    const { s, me } = await seated(ctx, st.u, st.today);
    const r = await pub(ctx, 'seat_pub_search', { p_slug: s.event.slug, p_q: 'นุ่น' });
    eq(r.results.length, 1);
    const m = r.results[0];
    eq(m.chairs, [{ key: 'b1', label: '5' }], 'ที่นั่งตัวเองเหมือนเดิม');
    eq(m.mates, WANT);
    eq([...m.tablemates].sort(), ['ต้นกล้า', 'มานี', 'สมชาย'], 'รายชื่อเพื่อนร่วมโต๊ะเดิมไม่เปลี่ยน');
    const txt = JSON.stringify(m.mates);
    ok(!txt.includes('0812345678') && !txt.includes('ญาติ') && !txt.includes('รักเรียน') && !txt.includes('seatno'), 'ไม่มีเบอร์/หมายเหตุ/นามสกุล/เลขทั้งโต๊ะ');
    const p = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq(p.party.mates, WANT, 'ลิงก์ส่วนตัวเหมือนผลค้นหา');
  });

  test('ปิดแสดงเพื่อนร่วมโต๊ะ = ไม่มีคีย์ mates ; ซ่อนโต๊ะจากแขก = ไม่มี ; ไม่มีใครเลือกที่นั่ง = ไม่มีคีย์', async (ctx, st) => {
    const { s, me, none } = await seated(ctx, st.u, st.today);
    await setTm(st.u.sstaff, s.event.id, false);
    const off = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq(['mates' in off.party, 'tablemates' in off.party, off.party.chairs], [false, false, [{ key: 'b1', label: '5' }]]);
    await setTm(st.u.sstaff, s.event.id, true);
    eq((await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token })).party.mates, WANT);
    const e = await reloadEvent(st.u.sstaff, s.event.id);
    await save(st.u.sstaff, s.event.id, withItem(e.layout, s.l1.id, (i) => ({ ...i, pub: false })), e.layout_rev);
    const h = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq([h.party.table, 'mates' in h.party], [null, false]);
    // งานที่ยังไม่มีใครเลือกที่นั่ง
    const s2 = await seatEvent(st.u.sstaff, st.today);
    const x = await party(st.u.sstaff, s2.event.id, { name: 'เอกชัย ทดสอบ', table_id: s2.l1.id });
    await party(st.u.sstaff, s2.event.id, { name: 'บีบี ทดสอบ', table_id: s2.l1.id });
    const q = await pub(ctx, 'seat_pub_party', { p_slug: s2.event.slug, p_token: x.token });
    eq(['mates' in q.party, q.party.tablemates.length], [false, 1]);
    ok(none, 'มีคนยังไม่เลือกที่นั่งในโต๊ะเดียวกัน (ไม่อยู่ใน mates)');
  });

  test('สิทธิ์: ตัวช่วยใหม่เรียกตรงไม่ได้ทุกบทบาท', async (ctx) => {
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const f of ['seat_pub_mates_json(public.seat_events, text, uuid)', 'seat_pub_match_json(public.seat_events, public.seat_parties)']) {
        const r = await ctx.pg.one(`select has_function_privilege($1, $2::regprocedure, 'EXECUTE') as x`, [role, `public.${f}`]);
        eq(r.x, false, `${role} ${f}`);
      }
    }
  });

  test('ไฟล์ CRLF (วางจาก Windows) ก็ถูกต้อง', async () => {
    const ctx = await createDb({ upTo: FIX17 });
    const text = (await readFile(path.join(REPO, FIX18), 'utf8')).replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
    ok(allOk(checkRows(await ctx.db.exec(text))));
  });

  test('รันไฟล์ซ้ำ 2 รอบ: ถูกต้อง ข้อมูลไม่ถูกแก้ ; รัน fix-14 ซ้ำแล้วตารางตรวจผลจับได้ ; รัน fix-18 ต่อท้ายกลับมาถูกต้อง', async () => {
    const ctx = await createDb();
    const u = await makeUsers(ctx);
    const today = await bkkToday(ctx);
    const { s, me } = await seated(ctx, u, today);
    for (let i = 0; i < 2; i++) {
      const rows = checkRows(await loadSqlFile(ctx, FIX18));
      ok(allOk(rows), JSON.stringify(rows));
      eq(rows[2][1], 'ถูกต้อง — งานที่เปิดแสดงเพื่อนร่วมโต๊ะ 1 งาน · แขกที่เลือกที่นั่งแล้ว 5 กลุ่ม (ไม่ได้แก้)');
    }
    eq((await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token })).party.mates, WANT);
    await loadSqlFile(ctx, FIX14);
    const rows = checkRows(await ctx.db.exec(await selfCheckSql()));
    eq(rows[0][1], 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ');
    ok(!('mates' in (await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token })).party));
    ok(allOk(checkRows(await loadSqlFile(ctx, FIX18))));
    eq((await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token })).party.mates, WANT);
  });

  test('ยังไม่รัน fix-14 = หยุดทันที ไม่แก้อะไร', async () => {
    const ctx = await createDb({ upTo: 'supabase-fix-13-seating-tablemates.sql' });
    await expectErr(() => loadSqlFile(ctx, FIX18), 'ต้องรัน supabase-fix-12-seating.sql, supabase-fix-13-seating-tablemates.sql และ supabase-fix-14-seating-seatnumbers.sql ให้เสร็จก่อน');
    eq((await ctx.pg.one(`select count(*)::int as n from pg_proc where proname = 'seat_pub_mates_json'`)).n, 0);
  });
}
