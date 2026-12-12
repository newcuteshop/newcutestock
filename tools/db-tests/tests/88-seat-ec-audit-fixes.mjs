// supabase-fix-21 (11/12/2569 ผลตรวจระบบ — บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
//   1) แขกที่ตอบ "ไม่มา" (หรือรอตรวจ) แต่มางานจริงและเช็คอินแล้ว: ค้นชื่อเจอ + ขึ้นในรายชื่อ/จำนวน/เก้าอี้ของเพื่อนร่วมโต๊ะ
//      (เงื่อนไขเดียวกับ seat_party_need) ; ยังไม่เช็คอิน / ยกเลิกเช็คอิน = ซ่อนเหมือนเดิม ; คำตอบ "ไม่มา" ไม่ถูกแก้
//   2) ค้นชื่อไทยที่สะกด "เเ" (สระเอ 2 ตัว) / "ํา" (นิคหิต + สระอา) — พิมพ์แบบไหนก็เจอทั้ง 3 ชั้น (พับทั้งสองฝั่งตอนค้น)
//      คำค้นที่เก็บไว้ไม่ถูกแก้ ; seat_fold ตรงกับ seatFold ของแอป (seat-fold-vectors.json ชุดเดียวกัน)
//   ตารางตรวจผลทุกแถว "ถูกต้อง" (+ CRLF) · ตารางตรวจผลของ fix-12/13/18/19/20 ยังถูกต้อง · สิทธิ์ (41 ตัวเท่าเดิม, anon = 0)
//   ยังไม่รัน fix-19 = หยุดโดยไม่แก้อะไร · รัน fix-12 ซ้ำแล้วตารางตรวจผลจับได้ → รันไฟล์นี้ซ้ำกลับมาถูกต้อง
//   ตัวค้นชื่อพับคำของแขกด้วย replace() ในตัว (ไม่เรียก seat_fold ทีละคำ — เร็วใกล้เคียงรุ่นเดิม, ผลเท่า seat_fold ทุกตัวอย่าง)
// ชื่อแขกในไฟล์นี้แต่งขึ้นทั้งหมด
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDb, loadSqlFile, eq, ok, expectErr, REPO } from '../run.mjs';
import { makeUsers, seedEvent, party, reloadEvent, bkkToday, addDays, table, STAFF_FNS, ENV_FNS } from './lib/seat.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SQL_DIR = process.env.SQL_DIR ? path.resolve(process.env.SQL_DIR) : REPO;
const FIX12 = 'supabase-fix-12-seating.sql';
const FIX21 = 'supabase-fix-21-seating-search.sql';
const FOLD = JSON.parse(readFileSync(path.join(HERE, 'lib', 'seat-fold-vectors.json'), 'utf8')).cases;

const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const allOk = (rows) => rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));
const sqlText = async (file) => (await readFile(path.join(SQL_DIR, file), 'utf8')).replace(/\r\n/g, '\n');
// ส่วนตารางตรวจผล (หลัง commit; สุดท้าย) — อ่านอย่างเดียว
const selfCheckSql = async (file) => {
  const t = await sqlText(file);
  return t.slice(t.lastIndexOf('\ncommit;\n') + '\ncommit;\n'.length);
};
const pub = (ctx, fn, args) => ctx.service.rpc(fn, args);
const search = (ctx, slug, q) => pub(ctx, 'seat_pub_search', { p_slug: slug, p_q: q });
const names = (r) => r.results.map((x) => x.name).sort();
const assign = (u, eventId, moves) => u.rpc('seat_assign', { p_event_id: eventId, p_moves: moves, p_force: false });
const save = (u, id, doc, rev) => u.rpc('seat_save_layout', { p_id: id, p_layout: doc, p_rev: rev, p_unassign_removed: false });
const checkin = (u, eventId, partyId, adults) =>
  u.rpc('seat_checkin', { p_event_id: eventId, p_party_id: partyId, p_adults: adults, p_kids: 0, p_desk: 'โต๊ะ 1' });

// อักษรที่บนจอหน้าตาเหมือนกัน — เขียนเป็นรหัสอักษร
const EE = '\u0e40\u0e40'; // สระเอ 2 ตัว
const AE = '\u0e41'; // สระแอ
const NA = '\u0e4d\u0e32'; // นิคหิต + สระอา
const AM = '\u0e33'; // สระอำ
const THO = '\u0e49'; // ไม้โท

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

export function register(test) {
  test('fix-21: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ) ; รันซ้ำแบบ CRLF ของ SQL Editor ได้', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX21]);
    eq(rows.map(([n]) => n), [1, 2, 3, 4, 5]);
    ok(allOk(rows), `มีแถวที่ไม่ถูกต้อง: ${JSON.stringify(rows)}`);
    eq(rows[4][1], 'ถูกต้อง — แขกที่เช็คอินแล้วแต่เคยตอบไม่มา/รอตรวจ 0 กลุ่ม (ค้นเจอแล้ว) · ชื่อที่สะกด "' + EE + '" หรือ "' + NA
      + '" 0 กลุ่ม (ค้นแบบไหนก็เจอแล้ว) — ไม่ได้แก้');
    const again = checkRows(await ctx.db.exec((await sqlText(FIX21)).replace(/\n/g, '\r\n')));
    ok(allOk(again), JSON.stringify(again));
  });

  test('ตารางตรวจผลของ fix-12 / fix-13 / fix-18 / fix-19 / fix-20 ยังถูกต้องทุกแถวหลังรัน fix-21 (fix-20 = ฟังก์ชันที่ผู้ใช้เรียกได้ 41 ตัวเท่าเดิม)', async (ctx) => {
    for (const f of [FIX12, 'supabase-fix-13-seating-tablemates.sql', 'supabase-fix-18-seating-mate-chairs.sql',
      'supabase-fix-19-seating-spare-chairs.sql', 'supabase-fix-20-seating-merge-tables.sql']) {
      // fix-12 ใช้หัวคอลัมน์ "รายการ"/"ค่า" ไฟล์อื่นใช้ "ลำดับ"/"รายการตรวจ"/"ผล" — อ่านคอลัมน์สุดท้าย (ผล)
      const rows = (await ctx.db.exec(await selfCheckSql(f))).at(-1).rows.map((r) => [null, Object.values(r).at(-1)]);
      ok(rows.length > 0 && allOk(rows), `${f}: ${JSON.stringify(rows)}`);
    }
  });

  test('seat_fold = seatFold ของแอป: ทุกตัวอย่างใน seat-fold-vectors.json ; seat_norm / seat_query_key / seat_search_words ไม่เปลี่ยน', async (ctx) => {
    ok(FOLD.length >= 10, 'ชุดตัวอย่างน้อยผิดปกติ');
    for (const [q, want, note] of FOLD) {
      const r = await ctx.pg.one(`select public.seat_fold(public.seat_query_key($1)) as k, public.seat_fold(public.seat_fold(public.seat_query_key($1))) as k2`, [q]);
      eq(r.k, want, note);
      eq(r.k2, want, `พับซ้ำได้ผลเดิม: ${note}`);
    }
    const r = await ctx.pg.one(`select public.seat_norm($1) as n, public.seat_query_key($2) as q, public.seat_search_words($3, null, null) as w,
                                       public.seat_fold(null) as z`,
      [EE + 'พรว', 'ก' + NA + 'ธร', EE + 'พรวพรรณ ทดสอบ']);
    eq(r, { n: EE + 'พรว', q: 'ก' + NA + 'ธร', w: [EE + 'พรวพรรณทดสอบ', EE + 'พรวพรรณ', 'ทดสอบ'], z: '' }, 'ตัวทำคำค้นที่เก็บไว้เหมือนเดิม');
  });

  test('ค้นชื่อ: "เเ" = "แ" และ "ํา" = "ำ" ทั้ง 3 ชั้น (ตรงทั้งคำ / ขึ้นต้น / มีอยู่ในคำ) ทั้งสองทิศ ; คำค้นที่เก็บไว้ไม่ถูกแก้', async (ctx, st) => {
    const { event, t } = await seedEvent(st.u.sstaff, { event_date: addDays(st.today, 7) });
    const p1 = await party(st.u.sstaff, event.id, { name: EE + 'พรวพรรณ ทดสอบ', table_id: t.a1.id });
    const p2 = await party(st.u.sstaff, event.id, { name: 'ก' + NA + 'ธร ลองดู', table_id: t.a2.id });
    const p3 = await party(st.u.sstaff, event.id, { name: AE + 'พรวา ตัวอย่าง', table_id: t.a1.id });
    const p4 = await party(st.u.sstaff, event.id, { name: 'สายฝน ทดลอง', nickname: 'น' + THO + NA + 'ฝน', table_id: t.a2.id });
    const before = await ctx.pg.all(`select id::text, search_words, updated_at::text from public.seat_parties where event_id = $1 order by id`, [event.id]);

    // ชั้น 1: ตรงทั้งคำ — แขกพิมพ์ถูก เจอชื่อที่เก็บแบบ "เเ" / "ํา" และกลับกัน
    eq(names(await search(ctx, event.slug, AE + 'พรวพรรณ')), [p1.name], 'แพรวพรรณ (แอ) → เจอชื่อที่เก็บแบบ เเ');
    eq(names(await search(ctx, event.slug, EE + 'พรวพรรณ')), [p1.name], 'พิมพ์แบบ เเ ก็เจอ');
    eq(names(await search(ctx, event.slug, 'คุณ' + AE + 'พรวพรรณ ทดสอบ')), [p1.name], 'ชื่อเต็ม + คำนำหน้า');
    eq(names(await search(ctx, event.slug, EE + 'พรวา')), [p3.name], 'พิมพ์ เเ เจอชื่อที่เก็บแบบ แ');
    eq(names(await search(ctx, event.slug, 'ก' + AM + 'ธร')), [p2.name], 'กำธร (อำ) → เจอชื่อที่เก็บแบบ ํา');
    eq(names(await search(ctx, event.slug, 'ก' + NA + 'ธร')), [p2.name], 'พิมพ์แบบ ํา ก็เจอ');
    eq(names(await search(ctx, event.slug, 'น' + THO + AM + 'ฝน')), [p4.name], 'ชื่อเล่น น้ำฝน → เจอชื่อเล่นที่เก็บแบบ ้ํา');
    // ชั้น 2: ขึ้นต้นด้วย
    eq(names(await search(ctx, event.slug, AE + 'พรว')), [p1.name, p3.name].sort(), 'แพรว → ทั้ง 2 คน');
    eq(names(await search(ctx, event.slug, 'ก' + AM)), [p2.name], 'กำ (2 ตัว) → ขึ้นต้นด้วย');
    // ชั้น 3: มีอยู่ในคำ
    eq(names(await search(ctx, event.slug, 'พรรณ')), [p1.name], 'พรรณ → มีอยู่ในคำ');
    eq(names(await search(ctx, event.slug, AM + 'ธร')), [p2.name], 'ำธร → มีอยู่ในคำ');
    // คำที่ไม่มีสระ 2 แบบยังเหมือนเดิม
    eq(names(await search(ctx, event.slug, 'ทดสอบ')), [p1.name]);
    eq(names(await search(ctx, event.slug, 'สายฝน')), [p4.name]);
    // เหลือ 1 ตัวหลังพับ = สั้นเกินไป (เหมือนพิมพ์ "แ" ตัวเดียว)
    eq((await search(ctx, event.slug, EE)).state, 'too_short');
    eq((await search(ctx, event.slug, AE)).state, 'too_short');
    // ผลค้นหามีโต๊ะเหมือนเดิม
    const r1 = await search(ctx, event.slug, AE + 'พรวพรรณ');
    eq([r1.state, r1.more, r1.too_many, r1.results[0].table.code], ['ok', false, false, 'A1']);

    const after = await ctx.pg.all(`select id::text, search_words, updated_at::text from public.seat_parties where event_id = $1 order by id`, [event.id]);
    eq(after, before, 'ค้นหาไม่แก้แถวแขก / คำค้นที่เก็บไว้');
    eq((await ctx.pg.one(`select search_words from public.seat_parties where id = $1`, [p1.id])).search_words[1], EE + 'พรวพรรณ', 'ยังเก็บแบบที่พิมพ์มา');
  });

  // 11/12/2569 รอบแก้จากผู้ตรวจ: seat_fold ตั้ง search_path → Postgres ยุบเข้าคำสั่งไม่ได้ เรียกทีละคำของแขกทุกคน = ค้นช้าลงหลายเท่า
  //   ตัวค้นชื่อจึงพับคำของแขกด้วย replace() สูตรเดียวกันเขียนตรงๆ — ตรวจว่าสูตรนั้นได้ผลเท่า seat_fold ทุกตัวอย่าง และเร็วใกล้เคียงรุ่นเดิม
  test('ค้นชื่อพับคำของแขกด้วย replace() ในตัว (ผลเท่า seat_fold ทุกตัวอย่าง ไม่เรียก seat_fold ทีละคำ) ; ผลเหมือนรุ่น fix-12 และเร็วใกล้เคียง', async (ctx, st) => {
    const src = (await ctx.pg.one(`select prosrc from pg_proc where oid = 'public.seat_pub_search(text, text)'::regprocedure`)).prosrc;
    const m = src.match(/\(select (replace\(replace\(w0, .*?) as w from unnest\(p\.search_words\) as w0\) as f/);
    ok(m, 'พบสูตรพับคำของแขกในตัวค้นชื่อ');
    eq(src.split(m[0]).length - 1, 5, 'ทั้ง 3 ชั้น = 5 จุด');
    ok(!src.includes('seat_fold(w0)'), 'ไม่เรียก seat_fold ทีละคำ');
    eq(src.split('public.seat_fold(').length - 1, 1, 'เรียก seat_fold ครั้งเดียว (คำค้น)');
    for (const [q, want, note] of FOLD) {
      const r = await ctx.pg.one(`select (select ${m[1]} from (select public.seat_query_key($1) as w0) as x) as a,
                                         (select ${m[1]} from (select $1::text as w0) as x) as raw,
                                         public.seat_fold($1) as raw2`, [q]);
      eq(r.a, want, `สูตรในตัวค้นชื่อ = seat_fold: ${note}`);
      eq(r.raw, r.raw2, `ก่อนทำคำค้นก็เท่ากัน: ${note}`);
    }

    // แขก 1,000 กลุ่ม (ชื่อสะกดปกติ) — ผลเหมือนรุ่น fix-12 ทุกคำค้น และเวลาไม่เกิน 4 เท่าของรุ่นเดิม (เรียก seat_fold ทีละคำ ≈ 8 เท่า)
    const { event, t } = await seedEvent(st.u.sstaff, { event_date: addDays(st.today, 7) });
    await ctx.pg.query(`insert into public.seat_parties (event_id, name, nickname, members, side, adults, kids, table_id)
      select $1, 'ทดสอบ' || g || ' นามสกุล' || g, 'เล่น' || g, null, 'both', 2, 0, $2 from generate_series(1, 1000) as g`,
    [event.id, t.a2.id]);
    const f12 = await sqlText(FIX12);
    const i0 = f12.indexOf('create or replace function public.seat_pub_search(p_slug text, p_q text)');
    ok(i0 > 0, 'พบ seat_pub_search ใน fix-12');
    await ctx.db.exec(f12.slice(i0, f12.indexOf('\n$$;', i0) + 4).replace('public.seat_pub_search(', 'public.t88_search_fix12('));
    try {
      const call = async (fn, q) => (await ctx.pg.one(`select public.${fn}($1, $2) as r`, [event.slug, q])).r;
      for (const q of ['ทดสอบ250', 'เล่น7', 'นามสกุล99', 'ทดสอบ', 'ไม่มีชื่อนี้เลย', 'สกุล12', 'x']) {
        eq(await call('seat_pub_search', q), await call('t88_search_fix12', q), `ผลเหมือนรุ่นเดิม: ${q}`);
      }
      const once = async (fn, q) => { const t0 = performance.now(); await call(fn, q); return performance.now() - t0; };
      const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
      for (const q of ['ไม่มีชื่อนี้เลย', 'ทดสอบ250']) {
        const o = [], n = [];
        for (let i = 0; i < 7; i++) { o.push(await once('t88_search_fix12', q)); n.push(await once('seat_pub_search', q)); }
        ok(med(n) <= med(o) * 4 + 5, `${q}: ใหม่ ${med(n).toFixed(1)} ms / เดิม ${med(o).toFixed(1)} ms`);
      }
    } finally {
      await ctx.pg.query(`drop function public.t88_search_fix12(text, text)`);
    }
  });

  test('ตอบไม่มา/รอตรวจ แต่เช็คอินแล้ว: ค้นชื่อเจอ + รายชื่อ/จำนวนเพื่อนร่วมโต๊ะนับด้วย ; ยังไม่เช็คอิน/ยกเลิกเช็คอิน = ซ่อนเหมือนเดิม ; คำตอบไม่ถูกแก้', async (ctx, st) => {
    const { event, t } = await seedEvent(st.u.sstaff, { event_date: addDays(st.today, 7) });
    eq(event.show_tablemates, true);
    const x = await party(st.u.sstaff, event.id, { name: 'ปิ่นมณี ทดลองมา', nickname: 'ปิ่น', adults: 2, rsvp: 'no', table_id: t.a1.id });
    const y = await party(st.u.sstaff, event.id, { name: 'ฟ้าใส ตัวอย่าง', nickname: 'ฟ้าใส', adults: 1, table_id: t.a1.id });
    const z = await party(st.u.sstaff, event.id, { name: 'ดาวเหนือ รอตรวจ', adults: 1, table_id: t.a1.id });
    await ctx.pg.query(`update public.seat_parties set needs_review = true where id = $1`, [z.id]);
    const w = await party(st.u.sstaff, event.id, { name: 'ไม่มาจริง ตัวอย่าง', nickname: 'ไม่มาจริง', adults: 1, rsvp: 'no', table_id: t.a1.id });
    const row = async (id) => ctx.pg.one(`select rsvp, rsvp_source, needs_review, checked_in_at is not null as cin from public.seat_parties where id = $1`, [id]);
    const xBefore = await row(x.id);

    // ยังไม่เช็คอิน = ซ่อนเหมือนเดิม
    eq((await search(ctx, event.slug, 'ปิ่นมณี')).results, []);
    eq((await search(ctx, event.slug, 'ดาวเหนือ')).results, []);
    let m = (await search(ctx, event.slug, 'ฟ้าใส')).results[0];
    eq([m.tablemates, m.tablemates_total], [[], 0]);

    await checkin(st.u.sstaff, event.id, x.id, 2);
    await checkin(st.u.sstaff, event.id, z.id, 1);
    for (const q of ['ปิ่นมณี ทดลองมา', 'ปิ่นมณี', 'ปิ่น', 'ปิ่นม', 'ทดลองมา']) {
      const r = await search(ctx, event.slug, q);
      eq([r.state, names(r)], ['ok', [x.name]], `เช็คอินแล้วค้นเจอ: ${q}`);
      eq(r.results[0].table.code, 'A1');
    }
    eq(names(await search(ctx, event.slug, 'ดาวเหนือ')), [z.name], 'รอตรวจแต่เช็คอินแล้ว = ค้นเจอ');
    eq((await search(ctx, event.slug, 'ไม่มาจริง')).results, [], 'ตอบไม่มา ยังไม่เช็คอิน = ซ่อน');
    m = (await search(ctx, event.slug, 'ฟ้าใส')).results[0];
    eq([[...m.tablemates].sort(), m.tablemates_total], [['ดาวเหนือ', 'ปิ่น'].sort(), 2], 'เพื่อนร่วมโต๊ะนับคนที่เช็คอินแล้ว');
    const p = await pub(ctx, 'seat_pub_party', { p_slug: event.slug, p_token: y.token });
    eq([[...p.party.tablemates].sort(), p.party.tablemates_total], [['ดาวเหนือ', 'ปิ่น'].sort(), 2], 'ลิงก์ส่วนตัวเหมือนผลค้นหา');
    const mx = (await search(ctx, event.slug, 'ปิ่นมณี')).results[0];
    eq([[...mx.tablemates].sort(), mx.tablemates_total], [['ดาวเหนือ', 'ฟ้าใส'].sort(), 2], 'ไม่รวมตัวเอง / ไม่รวมคนตอบไม่มาที่ยังไม่มา');

    // คำตอบของแขกไม่ถูกแก้ (ยังเป็นหลักฐาน)
    eq(await row(x.id), { ...xBefore, cin: true });
    eq((await row(z.id)).needs_review, true);
    eq((await row(w.id)).rsvp, 'no');

    // ยกเลิกเช็คอิน = ซ่อนอีกครั้ง
    await st.u.sstaff.rpc('seat_undo_checkin', { p_event_id: event.id, p_party_id: x.id, p_reason: 'ทดสอบ' });
    eq((await search(ctx, event.slug, 'ปิ่นมณี')).results, []);
    m = (await search(ctx, event.slug, 'ฟ้าใส')).results[0];
    eq([m.tablemates, m.tablemates_total], [['ดาวเหนือ'], 1]);
  });

  test('ชื่อเพื่อนร่วมโต๊ะบนเก้าอี้ (mates): คนตอบไม่มา/รอตรวจที่เช็คอินแล้วขึ้นด้วย — ยังไม่เช็คอิน = ไม่ขึ้น', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { event_date: addDays(st.today, 7) });
    const e0 = await reloadEvent(st.u.sstaff, s.event.id);
    const l1 = table({ prefix: 'L', num: 1, shape: 'rect', w: 3, h: 0.9, seats: 8, x: 10, y: 10,
      seatno: { scheme: 'sides', start: 'a1', dir: 'cw', first: 1,
        labels: { a1: '1', a2: '2', a3: '3', a4: '4', b1: '5', b2: '6', b3: '7', b4: '8' } } });
    await save(st.u.sstaff, s.event.id, { ...e0.layout, items: [...e0.layout.items, l1] }, e0.layout_rev);
    const me = await party(st.u.sstaff, s.event.id, { name: 'จันทร์เพ็ญ ตัวอย่าง', nickname: 'เพ็ญ', adults: 1 });
    const no = await party(st.u.sstaff, s.event.id, { name: 'ไม่มา ร่วมโต๊ะ', adults: 1 });
    const rv = await party(st.u.sstaff, s.event.id, { name: 'ตรวจซ้ำ ร่วมโต๊ะ', adults: 1 });
    await assign(st.u.sstaff, s.event.id, [
      { party_id: me.id, table_id: l1.id, chairs: ['b1'] },
      { party_id: no.id, table_id: l1.id, chairs: ['a3'] },
      { party_id: rv.id, table_id: l1.id, chairs: ['b4'] },
    ]);
    await ctx.pg.query(`update public.seat_parties set rsvp = 'no' where id = $1`, [no.id]);
    await ctx.pg.query(`update public.seat_parties set needs_review = true where id = $1`, [rv.id]);
    let r = (await search(ctx, s.event.slug, 'เพ็ญ')).results[0];
    ok(!('mates' in r), 'ยังไม่เช็คอิน = ไม่มีชื่อบนเก้าอี้');
    await checkin(st.u.sstaff, s.event.id, no.id, 1);
    await checkin(st.u.sstaff, s.event.id, rv.id, 1);
    r = (await search(ctx, s.event.slug, 'เพ็ญ')).results[0];
    const want = [{ n: 'ไม่มา', c: [{ key: 'a3', label: '3' }] }, { n: 'ตรวจซ้ำ', c: [{ key: 'b4', label: '8' }] }];
    const byN = (a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : 0);
    eq([...r.mates].sort(byN), want.sort(byN));
    const p = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq([...p.party.mates].sort(byN), want, 'ลิงก์ส่วนตัวเหมือนผลค้นหา');
  });

  test('สิทธิ์: seat_fold เรียกตรงไม่ได้ทุกบทบาท ; ฟังก์ชัน seat_ ที่ผู้ใช้เรียกได้ = ชุดเดิม 41 ตัว ; anon = ไม่มี ; ค้นชื่อ = service_role เท่านั้น', async (ctx, st) => {
    for (const role of ['anon', 'authenticated', 'service_role']) {
      eq((await ctx.pg.one(`select has_function_privilege($1, 'public.seat_fold(text)'::regprocedure, 'EXECUTE') as x`, [role])).x, false, role);
    }
    await expectErr(() => ctx.service.all(`select public.seat_fold('x')`), 'permission denied');
    await expectErr(() => st.u.smgr.all(`select public.seat_fold('x')`), 'permission denied');
    const rows = await ctx.pg.all(`
      select p.proname, has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth,
             has_function_privilege('anon', p.oid, 'EXECUTE') as anon
        from pg_proc as p
       where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\\_%'`);
    const authList = rows.filter((r) => r.auth).map((r) => r.proname).sort();
    eq(authList, [...STAFF_FNS, ...ENV_FNS, 'seat_staff', 'seat_manager'].sort());
    eq(authList.length, 41);
    eq(rows.filter((r) => r.anon).length, 0);
    await expectErr(() => st.u.smgr.rpc('seat_pub_search', { p_slug: 'x', p_q: 'ทดสอบ' }), 'permission denied', { code: '42501' });
    const f = await ctx.pg.one(`select p.provolatile as v, p.prosecdef as d, p.proconfig as c from pg_proc as p where p.oid = 'public.seat_fold(text)'::regprocedure`);
    eq(f, { v: 'i', d: false, c: ['search_path=public'] });
  });

  test('ยังไม่ได้รัน fix-19 → หยุดทันทีพร้อมข้อความไทย และไม่แก้อะไรเลย', async () => {
    const ctx2 = await createDb({ upTo: 'supabase-fix-18-seating-mate-chairs.sql' });
    try {
      const src0 = (await ctx2.pg.one(`select pg_get_functiondef('public.seat_pub_search(text, text)'::regprocedure) as s`)).s;
      await expectErr(() => loadSqlFile(ctx2, FIX21), 'ต้องรัน supabase-fix-12 ถึง supabase-fix-19 ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)');
      eq((await ctx2.pg.one(`select to_regprocedure('public.seat_fold(text)') is null as x`)).x, true, 'ไม่มี seat_fold');
      const src1 = (await ctx2.pg.one(`select pg_get_functiondef('public.seat_pub_search(text, text)'::regprocedure) as s`)).s;
      eq(src1, src0, 'ค้นชื่อยังเป็นแบบเดิม');
    } finally {
      await ctx2.db.close();
    }
  });

  test('รัน fix-12 ซ้ำแล้วตารางตรวจผลของ fix-21 จับได้ ("ยังเป็นแบบเดิม") ; รัน fix-21 ต่อท้ายกลับมาถูกต้อง + ค้นเจอเหมือนเดิม', async () => {
    const ctx2 = await createDb();
    try {
      const u = await makeUsers(ctx2);
      const today = await bkkToday(ctx2);
      const { event, t } = await seedEvent(u.sstaff, { event_date: addDays(today, 7) });
      const g = await party(u.sstaff, event.id, { name: EE + 'พรวพรรณ ทดสอบ', table_id: t.a1.id, rsvp: 'no' });
      await checkin(u.sstaff, event.id, g.id, 1);
      eq(names(await search(ctx2, event.slug, AE + 'พรวพรรณ')), [g.name]);
      await loadSqlFile(ctx2, FIX12);
      const stale = checkRows(await ctx2.db.exec(await selfCheckSql(FIX21)));
      eq(stale.filter(([n]) => n === 1 || n === 2).map(([, v]) => v),
        ['ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย', 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย']);
      eq((await search(ctx2, event.slug, AE + 'พรวพรรณ')).results, [], 'ฟังก์ชันแบบเดิม = ไม่เจอ');
      const rows = checkRows(await loadSqlFile(ctx2, FIX21));
      ok(allOk(rows), JSON.stringify(rows));
      eq(rows[4][1], 'ถูกต้อง — แขกที่เช็คอินแล้วแต่เคยตอบไม่มา/รอตรวจ 1 กลุ่ม (ค้นเจอแล้ว) · ชื่อที่สะกด "' + EE + '" หรือ "' + NA
        + '" 1 กลุ่ม (ค้นแบบไหนก็เจอแล้ว) — ไม่ได้แก้');
      eq(names(await search(ctx2, event.slug, AE + 'พรวพรรณ')), [g.name], 'กลับมาค้นเจอ');
      eq((await ctx2.pg.one(`select rsvp from public.seat_parties where id = $1`, [g.id])).rsvp, 'no', 'คำตอบไม่ถูกแก้');
    } finally {
      await ctx2.db.close();
    }
  });
}
