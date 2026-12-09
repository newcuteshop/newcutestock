// supabase-fix-14 (06/12/2569): เลขที่นั่งรายเก้าอี้ + จัดแขกลงเก้าอี้
//   บอส: "อันนี้เป็นโต๊ะ longtable ผมต้องการกำหนดเลขที่นั่งแต่ละที่นั่งเลยครับ"
//   ตารางตรวจผลทุกแถว "ถูกต้อง", รหัสเก้าอี้ตรงกับแอป (ชุดเดียวกับ tools/seat-tests/chairs.test.mjs), ตรวจ/จัดรูปเลขที่นั่งในผัง,
//   บันทึก/คัดลอกเป็นผังต้นแบบ/สร้างงานจากผังต้นแบบ, เลือกที่นั่งผ่าน seat_assign (ซ้ำไม่ได้ ไม่เกินจำนวนที่ใช้ ต้องมีเก้าอี้จริง
//   สลับที่ในครั้งเดียวได้ ย้ายโต๊ะ = ล้างที่นั่งเดิม), แก้ผังจนเก้าอี้หาย = ถามก่อน (seat_clear_required:N), หน้าแขกเห็นเฉพาะที่นั่งตัวเอง,
//   สิทธิ์ตัวช่วยใหม่, รันซ้ำ / รัน fix-12 ซ้ำแล้วตารางตรวจผลจับได้, ยังไม่รัน fix-13 = หยุด
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid, REPO } from '../run.mjs';
import { makeUsers, seedEvent, party, reloadEvent, bkkToday, addDays, table, layout } from './lib/seat.js';

const FIX12 = 'supabase-fix-12-seating.sql';
const FIX13 = 'supabase-fix-13-seating-tablemates.sql';
const FIX14 = 'supabase-fix-14-seating-seatnumbers.sql';
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const allOk = (rows) => rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));

// รหัสเก้าอี้ของโต๊ะ — ชุดเดียวกับ CHAIR_KEY_VECTORS ใน tools/seat-tests/chairs.test.mjs (แอปวาดเก้าอี้ลำดับนี้)
const range = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
export const CHAIR_KEY_VECTORS = [
  ['rect', 1, ['a1']],
  ['rect', 2, ['a1', 'b1']],
  ['rect', 5, ['a1', 'a2', 'a3', 'b1', 'b2']],
  ['rect', 18, [...range('a', 9), ...range('b', 9)]],
  ['rect', 60, [...range('a', 30), ...range('b', 30)]],
  ['square', 2, ['a1', 'b1']],
  ['square', 3, ['a1', 'a2', 'b1']],
  ['square', 4, ['a1', 'b1', 'c1', 'd1']],
  ['square', 6, ['a1', 'a2', 'b1', 'b2', 'c1', 'd1']],
  ['square', 7, ['a1', 'a2', 'b1', 'b2', 'c1', 'c2', 'd1']],
  ['square', 9, ['a1', 'a2', 'a3', 'b1', 'b2', 'c1', 'c2', 'd1', 'd2']],
  ['round', 1, ['r1']],
  ['round', 10, range('r', 10)],
  ['round', 60, range('r', 60)],
];

// เลขแบบ "ฝั่งละชุด" (ฝั่ง a ต่อด้วยฝั่ง b) สำหรับสร้างผังทดสอบ
function sideLabels(seats, first = 1, prefix = '') {
  const out = {};
  let n = first;
  const a = Math.ceil(seats / 2);
  for (let i = 1; i <= a; i++) out[`a${i}`] = `${prefix}${n++}`;
  for (let i = 1; i <= seats - a; i++) out[`b${i}`] = `${prefix}${n++}`;
  return out;
}
const sides = (seats, over = {}) => ({ scheme: 'sides', start: 'a1', dir: 'cw', first: over.first ?? 1,
  labels: sideLabels(seats, over.first ?? 1, over.prefix ?? ''), ...over });

// ตัวช่วย SQL เรียกตรงได้เฉพาะเจ้าของฐานข้อมูล
const check = (ctx, doc) => ctx.pg.one('select public.seat_check_layout($1::jsonb) as d', [JSON.stringify(doc)]).then((r) => r.d);
const pub = (ctx, fn, args) => ctx.service.rpc(fn, args);
const assign = (u, eventId, moves, force = false) => u.rpc('seat_assign', { p_event_id: eventId, p_moves: moves, p_force: force });
const save = (u, id, doc, rev, unassign = false) =>
  u.rpc('seat_save_layout', { p_id: id, p_layout: doc, p_rev: rev, p_unassign_removed: unassign });
const withItem = (doc, id, fn) => ({ ...doc, items: doc.items.map((i) => (i.id === id ? fn(i) : i)) });

// งานทดสอบ (seedEvent: โต๊ะกลม A1 8 / A2 10 ไม่มีเลขที่นั่ง) + โต๊ะยาว L1 18 ที่ (เลข 1–18) + L2 8 ที่ (เลข 19–26 ต่อจาก L1)
async function seatEvent(st, user = st.u.sstaff) {
  const s = await seedEvent(user, { event_date: addDays(st.today, 7) });
  const e0 = await reloadEvent(user, s.event.id);
  const l1 = table({ prefix: 'L', num: 1, shape: 'rect', w: 6, h: 0.9, seats: 18, x: 10, y: 10, seatno: sides(18) });
  const l2 = table({ prefix: 'L', num: 2, shape: 'rect', w: 3, h: 0.9, seats: 8, x: 10, y: 13, seatno: sides(8, { first: 19 }) });
  const saved = await save(user, s.event.id, { ...e0.layout, items: [...e0.layout.items, l1, l2] }, e0.layout_rev);
  return { ...s, l1, l2, rev: saved.rev };
}
async function partyRow(user, eventId, id) {
  return (await user.rpc('seat_get_event', { p_id: eventId })).parties.find((p) => p.id === id);
}

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

export function register(test) {
  test('fix-14: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ)', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX14]);
    eq(rows.map(([n]) => n), [1, 2, 3, 4, 5, 6, 7, 8]);
    ok(allOk(rows), `มีแถวที่ไม่ถูกต้อง: ${JSON.stringify(rows)}`);
    eq(rows[7][1], 'ถูกต้อง — งานที่มีโต๊ะเปิดเลขที่นั่ง 0 งาน · แขกที่เลือกที่นั่งแล้ว 0 กลุ่ม');
  });

  test('รหัสเก้าอี้ต่อรูปทรง/จำนวนที่นั่ง ตรงกับที่แอปวาด (ชุดเดียวกับ chairs.test.mjs) ; นอกช่วง 1–60 = ว่าง', async (ctx) => {
    for (const [shape, n, keys] of CHAIR_KEY_VECTORS) {
      eq((await ctx.pg.one('select public.seat_chair_keys($1, $2) as k', [shape, n])).k, keys, `${shape} ${n}`);
    }
    for (const n of [0, 61, null]) eq((await ctx.pg.one('select public.seat_chair_keys($1, $2) as k', ['rect', n])).k, [], `rect ${n}`);
  });

  test('ตรวจผัง: เก็บ + จัดรูปเลขที่นั่ง (ทิศเริ่มต้น cw, ตัดอักษรนำหน้าว่าง/เลขแก้เองว่าง/คีย์แปลก) ; โต๊ะไม่มีเลข = เหมือนเดิม', async (ctx) => {
    const t = table({ prefix: 'L', num: 1, shape: 'rect', w: 6, h: 0.9, seats: 4,
      seatno: { scheme: 'oddeven', start: 'b2', first: 19, prefix: '', manual: {}, labels: { a1: '19', a2: '21', b1: '20', b2: 'VIP' }, junk: 1 } });
    const d = await check(ctx, layout([t]));
    eq(d.items[0].seatno, { scheme: 'oddeven', start: 'b2', dir: 'cw', first: 19, labels: { a1: '19', a2: '21', b1: '20', b2: 'VIP' } });
    const r = await check(ctx, layout([table({ shape: 'round', seats: 3,
      seatno: { scheme: 'around', start: 'r1', dir: 'ccw', first: 1, prefix: 'ก', manual: { r2: 'X1' }, labels: { r1: 'ก1', r2: 'X1', r3: 'ก2' } } })]));
    eq(r.items[0].seatno, { scheme: 'around', start: 'r1', dir: 'ccw', first: 1, prefix: 'ก', manual: { r2: 'X1' }, labels: { r1: 'ก1', r2: 'X1', r3: 'ก2' } });
    const plain = table({ seats: 8 });
    ok(!('seatno' in (await check(ctx, layout([plain]))).items[0]), 'โต๊ะไม่มีเลขที่นั่ง');
    ok(!('seatno' in (await check(ctx, layout([{ ...plain, seatno: null }]))).items[0]), 'seatno: null = ไม่มีเลขที่นั่ง');
    const sq = await check(ctx, layout([table({ shape: 'square', seats: 6, seatno: { scheme: 'around', start: 'c1', first: 1,
      labels: { a1: '1', a2: '2', b1: '3', b2: '4', c1: '5', d1: '6' } } })]));
    eq(sq.items[0].seatno.labels.d1, '6');
  });

  test('ตรวจผัง: เลขซ้ำ (ไม่สนตัวพิมพ์) / เก้าอี้ไม่ครบหรือรหัสผิด / ตัวอักษรต้องห้าม / รูปแบบผิดรูปทรง / ช่องอื่นผิด → ข้อความไทยบอกโต๊ะ', async (ctx) => {
    const L = (seatno, over = {}) => layout([table({ prefix: 'L', num: 1, shape: 'rect', w: 6, h: 0.9, seats: 4, seatno, ...over })]);
    const good = sides(4);
    const cases = [
      [L({ ...good, labels: { ...good.labels, b2: '1' } }), 'โต๊ะ L1: เลขที่นั่ง 1 ซ้ำกัน'],
      [L({ ...good, labels: { a1: 'a', a2: 'A', b1: '3', b2: '4' } }), 'โต๊ะ L1: เลขที่นั่ง A ซ้ำกัน'],
      [L({ ...good, labels: { a1: '1', a2: '2', b1: '3' } }), 'โต๊ะ L1: เลขที่นั่งไม่ตรงกับเก้าอี้ของโต๊ะ (ต้องมีครบ 4 ที่) — เปิดตัวแก้ผังแล้วบันทึกใหม่'],
      [L({ ...good, labels: { a1: '1', a2: '2', b1: '3', r1: '4' } }), 'เลขที่นั่งไม่ตรงกับเก้าอี้ของโต๊ะ'],
      [L(good, { seats: 5 }), 'โต๊ะ L1: เลขที่นั่งไม่ตรงกับเก้าอี้ของโต๊ะ (ต้องมีครบ 5 ที่)'],
      [L({ ...good, labels: { ...good.labels, a1: '5 6' } }), 'โต๊ะ L1: เลขที่นั่ง "5 6" ใช้ได้เฉพาะตัวอักษร/ตัวเลข 1–8 ตัว'],
      [L({ ...good, labels: { ...good.labels, a1: '123456789' } }), 'ใช้ได้เฉพาะตัวอักษร/ตัวเลข 1–8 ตัว'],
      [L({ ...good, labels: { ...good.labels, a1: 'ข้าว' } }), 'ใช้ได้เฉพาะตัวอักษร/ตัวเลข 1–8 ตัว'],
      [L({ ...good, labels: { ...good.labels, a1: 5 } }), 'ใช้ได้เฉพาะตัวอักษร/ตัวเลข 1–8 ตัว'],
      [L({ ...good, scheme: 'zigzag' }), 'โต๊ะ L1: รูปแบบเลขที่นั่งไม่ถูกต้อง'],
      [layout([table({ num: 7, shape: 'round', seats: 2, seatno: { scheme: 'sides', start: 'r1', first: 1, labels: { r1: '1', r2: '2' } } })]),
        'โต๊ะ 7: โต๊ะกลม/สี่เหลี่ยมจัตุรัสใช้เลขแบบวนรอบโต๊ะเท่านั้น'],
      [L({ ...good, dir: 'up' }), 'โต๊ะ L1: ทิศทางเลขที่นั่งไม่ถูกต้อง'],
      [L({ ...good, first: 10000 }), 'โต๊ะ L1: เลขที่นั่งแรกต้องเป็น 0–9999'],
      [L({ ...good, first: undefined }), 'โต๊ะ L1: เลขที่นั่งแรกต้องเป็น 0–9999'],
      [L({ ...good, prefix: 'ABCD' }), 'โต๊ะ L1: อักษรนำหน้าเลขที่นั่งใช้ได้เฉพาะตัวอักษร/ตัวเลข ไม่เกิน 3 ตัว'],
      [L({ ...good, start: 'a9' }), 'โต๊ะ L1: เก้าอี้เริ่มต้นไม่ถูกต้อง'],
      [L({ ...good, manual: { r1: 'X' } }), 'โต๊ะ L1: เลขที่แก้เองไม่ถูกต้อง'],
      [L({ ...good, labels: undefined }), 'โต๊ะ L1: ยังไม่มีเลขของเก้าอี้ — เปิดตัวแก้ผังแล้วบันทึกใหม่'],
      [L('x'), 'โต๊ะ L1: เลขที่นั่งไม่ถูกต้อง'],
      [layout([table({ name: 'บ่าวสาว', shape: 'rect', seats: 2, seatno: { scheme: 'sides', start: 'a1', first: 1, labels: { a1: '1', b1: '1' } } })]),
        'โต๊ะ บ่าวสาว: เลขที่นั่ง 1 ซ้ำกัน'],
      [layout([table({ shape: 'rect', seats: 2, seatno: { scheme: 'sides', start: 'a1', first: 1, labels: { a1: '1', b1: '1' } } })]),
        'รายการที่ 1 (table): เลขที่นั่ง 1 ซ้ำกัน'],
    ];
    for (const [doc, msg] of cases) await expectErr(() => check(ctx, doc), msg);
  });

  test('บันทึกผังแล้วอ่านกลับเหมือนเดิม ; เก็บเป็นผังต้นแบบ + สร้างงานจากผังต้นแบบ = เลขที่นั่งตามไปด้วย', async (ctx, st) => {
    const s = await seatEvent(st);
    const e = await reloadEvent(st.u.sstaff, s.event.id);
    const L1 = e.layout.items.find((i) => i.id === s.l1.id);
    eq([L1.seatno.labels.a1, L1.seatno.labels.a9, L1.seatno.labels.b1, L1.seatno.labels.b9], ['1', '9', '10', '18']);
    eq(e.layout.items.find((i) => i.id === s.l2.id).seatno.labels.a1, '19');
    ok(!('seatno' in e.layout.items.find((i) => i.id === s.t.a1.id)), 'โต๊ะกลมเดิมไม่มีเลขที่นั่ง');
    const v = await st.u.smgr.rpc('seat_save_venue_from_event', { p_event_id: s.event.id, p_name: 'ผังโต๊ะยาวมีเลขที่นั่ง' });
    eq(v.layout.items.find((i) => i.id === s.l1.id).seatno, L1.seatno);
    const e2 = await st.u.sstaff.rpc('seat_create_event', {
      p: { client_id: uuid(), name1: 'ก', name2: 'ข', event_date: addDays(st.today, 30), venue_id: v.id },
    });
    eq(e2.layout.items.find((i) => i.id === s.l1.id).seatno, L1.seatno);
  });

  test('เลือกที่นั่ง: ตั้ง / ไม่มีคีย์ chairs เมื่อยังไม่เลือก / ซ้ำกับคนอื่น = ไม่บันทึกอะไร (chair_taken) / สลับที่ในครั้งเดียว / ประวัติ', async (ctx, st) => {
    const s = await seatEvent(st);
    const a = await party(st.u.sstaff, s.event.id, { name: 'ลุงสมชาย', adults: 3, kids: 1 });
    const r1 = await assign(st.u.sstaff, s.event.id, [{ party_id: a.id, table_id: s.l1.id, chairs: ['a5', 'a6', 'a7', 'a8'] }]);
    eq([r1.applied, r1.parties.length, r1.parties[0].table_id, r1.parties[0].chairs], [true, 1, s.l1.id, ['a5', 'a6', 'a7', 'a8']]);
    const b = await party(st.u.sstaff, s.event.id, { name: 'ป้าแดง', adults: 2, table_id: s.l1.id });
    ok(!('chairs' in b), 'ยังไม่เลือกที่นั่ง = ไม่มีคีย์ chairs (ข้อมูลเหมือนก่อน fix-14)');
    await expectErr(() => assign(st.u.sstaff, s.event.id, [{ party_id: b.id, table_id: s.l1.id, chairs: ['a6', 'a9'] }]),
      'ที่นั่ง 6 โต๊ะ L1 มีแขกเลือกไว้แล้ว (ป้าแดง, ลุงสมชาย) — โหลดใหม่แล้วเลือกอีกครั้ง', { hint: 'chair_taken' });
    ok(!('chairs' in (await partyRow(st.u.sstaff, s.event.id, b.id))), 'ชนแล้วไม่บันทึกอะไรเลย');
    // สลับ: ลุงสมชายไป 1–4, ป้าแดงได้ 5–6 (เก้าอี้เดิมของลุง) — ในคำขอเดียว
    const r2 = await assign(st.u.sstaff, s.event.id, [
      { party_id: b.id, table_id: s.l1.id, chairs: ['a5', 'a6'] },
      { party_id: a.id, table_id: s.l1.id, chairs: ['a1', 'a2', 'a3', 'a4'] },
    ]);
    eq(r2.parties.map((p) => [p.name, p.chairs]).sort(), [['ป้าแดง', ['a5', 'a6']], ['ลุงสมชาย', ['a1', 'a2', 'a3', 'a4']]]);
    const logs = await ctx.pg.all(`select detail from public.seat_logs where event_id = $1 and action = 'assign' order by id`, [s.event.id]);
    eq(logs.map((l) => l.detail), [{ count: 1, forced: false, chairs: 1 }, { count: 0, forced: false, chairs: 2 }]);
    // ส่งที่นั่งเดิมซ้ำ = ไม่มีอะไรเปลี่ยน
    const r3 = await assign(st.u.sstaff, s.event.id, [{ party_id: b.id, table_id: s.l1.id, chairs: ['a5', 'a6'] }]);
    eq([r3.applied, r3.parties], [true, []]);
  });

  test('เลือกที่นั่ง: เกินจำนวนที่ใช้ (เด็กไม่นับเมื่อปิด) / ไม่มา / เก้าอี้ไม่มีจริง / ซ้ำในรายการ / โต๊ะไม่มีเลข / ไม่มีโต๊ะ / รูปแบบผิด', async (ctx, st) => {
    const s = await seatEvent(st);
    const b = await party(st.u.sstaff, s.event.id, { name: 'ป้าแดง', adults: 2 });
    const go = (chairs, table_id = s.l1.id) => assign(st.u.sstaff, s.event.id, [{ party_id: b.id, table_id, chairs }]);
    await expectErr(() => go(['a7', 'a8', 'a9']), 'กลุ่ม "ป้าแดง" ใช้ 2 ที่ — เลือกที่นั่งได้ไม่เกิน 2 ที่');
    await expectErr(() => go(['a7', 'a7']), 'เลือกที่นั่งซ้ำกันในรายการเดียว');
    await expectErr(() => go(['r1']), 'ไม่พบที่นั่งนี้ที่โต๊ะ L1 (ผังอาจถูกแก้) กรุณาโหลดใหม่');
    await expectErr(() => go(['a10']), 'ไม่พบที่นั่งนี้ที่โต๊ะ L1');
    await expectErr(() => go(['r1'], s.t.a1.id), 'โต๊ะ A1 ยังไม่ได้กำหนดเลขที่นั่ง (ตั้งได้ที่แท็บผัง)');
    await expectErr(() => go(['a1'], null), 'เลือกที่นั่งได้เมื่อจัดแขกลงโต๊ะแล้วเท่านั้น');
    await expectErr(() => go('a1'), 'ที่นั่งที่ส่งมาไม่ถูกต้อง');
    await expectErr(() => go([1]), 'ที่นั่งที่ส่งมาไม่ถูกต้อง');
    ok(!('chairs' in (await partyRow(st.u.sstaff, s.event.id, b.id))) && (await partyRow(st.u.sstaff, s.event.id, b.id)).table_id === null,
      'ผิดแล้วไม่บันทึกอะไร (ทั้งโต๊ะและที่นั่ง)');
    // เด็กไม่นับเป็นที่นั่ง: ผู้ใหญ่ 2 เด็ก 2 → เลือกได้ 2
    const e = await reloadEvent(st.u.sstaff, s.event.id);
    await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, kids_take_seat: false } });
    const c = await party(st.u.sstaff, s.event.id, { name: 'ครอบครัวเด็ก', adults: 2, kids: 2 });
    await expectErr(() => assign(st.u.sstaff, s.event.id, [{ party_id: c.id, table_id: s.l1.id, chairs: ['b1', 'b2', 'b3'] }]),
      'กลุ่ม "ครอบครัวเด็ก" ใช้ 2 ที่ — เลือกที่นั่งได้ไม่เกิน 2 ที่');
    const ok2 = await assign(st.u.sstaff, s.event.id, [{ party_id: c.id, table_id: s.l1.id, chairs: ['b1', 'b2'] }]);
    eq(ok2.parties[0].chairs, ['b1', 'b2']);
    const no = await party(st.u.sstaff, s.event.id, { name: 'ตอบไม่มา', adults: 2, rsvp: 'no' });
    await expectErr(() => assign(st.u.sstaff, s.event.id, [{ party_id: no.id, table_id: s.l1.id, chairs: ['b5'] }]),
      'กลุ่ม "ตอบไม่มา" ไม่ต้องใช้ที่นั่ง (ตอบไม่มา) — เลือกที่นั่งไม่ได้');
    // เหตุผลตรงกับแถวจริง: งานนี้เด็กไม่นับที่นั่ง (กลุ่มเด็กล้วน) ไม่ใช่ "ตอบไม่มา/รอตรวจ"
    const kidsOnly = await party(st.u.sstaff, s.event.id, { name: 'เด็ก', adults: 0, kids: 2 });
    await expectErr(() => assign(st.u.sstaff, s.event.id, [{ party_id: kidsOnly.id, table_id: s.l1.id, chairs: ['b6'] }]),
      'กลุ่ม "เด็ก" ไม่ต้องใช้ที่นั่ง (งานนี้เด็กไม่นับที่นั่ง) — เลือกที่นั่งไม่ได้');
  });

  test('ล้างที่นั่ง ([] / null) ; ย้ายโต๊ะโดยไม่ส่ง chairs = ล้างเอง ; ย้ายโต๊ะพร้อมที่นั่งใหม่ (รหัสเดิมก็ได้) ; แก้แขก/ย้ายโต๊ะในหน้าแก้แขก', async (ctx, st) => {
    const s = await seatEvent(st);
    const a = await party(st.u.sstaff, s.event.id, { name: 'ลุงสมชาย', adults: 2 });
    const set = (table_id, chairs) => assign(st.u.sstaff, s.event.id, [{ party_id: a.id, table_id, ...(chairs === undefined ? {} : { chairs }) }]);
    eq((await set(s.l1.id, ['a1', 'a2'])).parties[0].chairs, ['a1', 'a2']);
    ok(!('chairs' in (await set(s.l1.id, [])).parties[0]), 'ล้างด้วย []');
    await set(s.l1.id, ['a1', 'a2']);
    ok(!('chairs' in (await set(s.l1.id, null)).parties[0]), 'ล้างด้วย null');
    await set(s.l1.id, ['a1', 'a2']);
    const moved = (await set(s.l2.id)).parties[0];
    eq([moved.table_id, 'chairs' in moved], [s.l2.id, false]);
    const both = (await set(s.l1.id, ['a1', 'a2'])).parties[0];
    eq([both.table_id, both.chairs], [s.l1.id, ['a1', 'a2']]);
    const same = (await set(s.l2.id, ['a1', 'a2'])).parties[0];
    eq([same.table_id, same.chairs], [s.l2.id, ['a1', 'a2']], 'ย้ายโต๊ะ + รหัสเก้าอี้เดิมในครั้งเดียว');
    // หน้าแก้แขก (seat_save_party): แก้ช่องอื่น = ที่นั่งคงเดิม ; เปลี่ยนโต๊ะ = ล้างที่นั่ง
    const p1 = await st.u.sstaff.rpc('seat_save_party', { p: { id: a.id, updated_at: same.updated_at, note: 'ญาติ' } });
    eq(p1.chairs, ['a1', 'a2']);
    const p2 = await st.u.sstaff.rpc('seat_save_party', { p: { id: a.id, updated_at: p1.updated_at, table_id: s.l1.id } });
    eq([p2.table_id, 'chairs' in p2], [s.l1.id, false]);
    // ฐานข้อมูลกันเอง: ไม่มีโต๊ะ = ไม่มีที่นั่ง ; รหัสผิดรูปแบบ = ไม่ได้
    await ctx.pg.query(`update public.seat_parties set chairs = '{a1}' where id = $1`, [a.id]);
    await ctx.pg.query(`update public.seat_parties set table_id = null, chairs = '{a1}' where id = $1`, [a.id]);
    eq((await ctx.pg.one(`select chairs from public.seat_parties where id = $1`, [a.id])).chairs, null);
    await ctx.pg.query(`update public.seat_parties set table_id = $2 where id = $1`, [a.id, s.l1.id]);
    await expectErr(() => ctx.pg.query(`update public.seat_parties set chairs = '{zz}' where id = $1`, [a.id]), 'seat_parties_chairs_check');
  });

  test('แก้ผังจนเก้าอี้ที่แขกเลือกหาย: ถามก่อน (seat_clear_required:N) → ยืนยัน = ล้างเฉพาะเก้าอี้ที่หาย ; เปลี่ยนเลข/รูปแบบ = แขกไม่หลุดที่', async (ctx, st) => {
    const s = await seatEvent(st);
    const a = await party(st.u.sstaff, s.event.id, { name: 'ก ไก่', adults: 2 });
    const b = await party(st.u.sstaff, s.event.id, { name: 'ข ไข่', adults: 2 });
    const c = await party(st.u.sstaff, s.event.id, { name: 'ค ควาย', adults: 1 });
    await assign(st.u.sstaff, s.event.id, [
      { party_id: a.id, table_id: s.l2.id, chairs: ['a3', 'a4'] },
      { party_id: b.id, table_id: s.l2.id, chairs: ['b1', 'b2'] },
      { party_id: c.id, table_id: s.l1.id, chairs: ['b9'] },
    ]);
    // 1) เปลี่ยนรูปแบบเลข L2 เป็นคี่-คู่ เริ่ม 101 — รหัสเก้าอี้เดิม → ไม่ถาม ไม่มีใครหลุดที่
    let e = await reloadEvent(st.u.sstaff, s.event.id);
    const odd = { scheme: 'oddeven', start: 'a1', dir: 'cw', first: 101,
      labels: { a1: '101', b1: '102', a2: '103', b2: '104', a3: '105', b3: '106', a4: '107', b4: '108' } };
    const r1 = await save(st.u.sstaff, s.event.id, withItem(e.layout, s.l2.id, (i) => ({ ...i, seatno: odd })), e.layout_rev);
    eq([r1.unassigned, r1.chairs_cleared], [0, 0]);
    eq((await partyRow(st.u.sstaff, s.event.id, a.id)).chairs, ['a3', 'a4']);
    const found = await pub(ctx, 'seat_pub_search', { p_slug: s.event.slug, p_q: 'ไก่' });
    eq(found.results[0].chairs, [{ key: 'a3', label: '105' }, { key: 'a4', label: '107' }]);
    // 2) ลด L2 เหลือ 6 ที่ (a1–a3, b1–b3) → a เสีย a4 → ถามก่อน
    e = await reloadEvent(st.u.sstaff, s.event.id);
    const six = withItem(e.layout, s.l2.id, (i) => ({ ...i, seats: 6, seatno: sides(6, { first: 19 }) }));
    await expectErr(() => save(st.u.sstaff, s.event.id, six, e.layout_rev), 'มีแขก 1 กลุ่มเลือกที่นั่งที่ไม่มีแล้วในผังใหม่',
      { hint: 'seat_clear_required:1' });
    const r2 = await save(st.u.sstaff, s.event.id, six, e.layout_rev, true);
    eq([r2.unassigned, r2.chairs_cleared], [0, 1]);
    const a2 = await partyRow(st.u.sstaff, s.event.id, a.id);
    eq([a2.table_id, a2.chairs], [s.l2.id, ['a3']], 'ยังอยู่โต๊ะเดิม เหลือเก้าอี้ที่ยังมี');
    eq((await partyRow(st.u.sstaff, s.event.id, b.id)).chairs, ['b1', 'b2']);
    const log = await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'layout_save' order by id desc limit 1`, [s.event.id]);
    eq(log.detail, { unassigned: 0, removed_tables: [], chairs_cleared: 1 });
    // 3) ปิดเลขที่นั่งของ L1 → c หลุดที่นั่ง (ยังอยู่โต๊ะ)
    e = await reloadEvent(st.u.sstaff, s.event.id);
    const off = withItem(e.layout, s.l1.id, (i) => { const { seatno, ...rest } = i; return rest; });
    await expectErr(() => save(st.u.sstaff, s.event.id, off, e.layout_rev), 'มีแขก 1 กลุ่ม', { hint: 'seat_clear_required:1' });
    await save(st.u.sstaff, s.event.id, off, e.layout_rev, true);
    const c2 = await partyRow(st.u.sstaff, s.event.id, c.id);
    eq([c2.table_id, 'chairs' in c2], [s.l1.id, false]);
    // 4) ลบโต๊ะ L2 ทั้งตัว → ถามเรื่องโต๊ะก่อน (เหมือน fix-12) → ยืนยัน = หลุดโต๊ะ + ที่นั่งหายตาม
    e = await reloadEvent(st.u.sstaff, s.event.id);
    const gone = { ...e.layout, items: e.layout.items.filter((i) => i.id !== s.l2.id) };
    await expectErr(() => save(st.u.sstaff, s.event.id, gone, e.layout_rev), 'มีแขก 2 กลุ่มนั่งโต๊ะที่ถูกลบ', { hint: 'unassign_required:2' });
    const r4 = await save(st.u.sstaff, s.event.id, gone, e.layout_rev, true);
    eq([r4.unassigned, r4.chairs_cleared], [2, 0]);
    const a4 = await partyRow(st.u.sstaff, s.event.id, a.id);
    eq([a4.table_id, 'chairs' in a4], [null, false]);
    const log4 = await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'layout_save' order by id desc limit 1`, [s.event.id]);
    eq(log4.detail, { unassigned: 2, removed_tables: [s.l2.id] });
  });

  test('ใช้ผังต้นแบบที่ไม่มีเลขที่นั่ง → ถามก่อน (seat_clear_required) → ยืนยัน = แขกยังอยู่โต๊ะเดิม ไม่มีที่นั่ง + ประวัติ', async (ctx, st) => {
    const s = await seatEvent(st);
    const a = await party(st.u.sstaff, s.event.id, { name: 'ก ไก่', adults: 2 });
    await assign(st.u.sstaff, s.event.id, [{ party_id: a.id, table_id: s.l1.id, chairs: ['a1', 'a2'] }]);
    let e = await reloadEvent(st.u.sstaff, s.event.id);
    const plain = { ...e.layout, items: e.layout.items.map((i) => { const { seatno, ...rest } = i; return rest; }) };
    const v = await st.u.smgr.rpc('seat_save_venue', { p: { client_id: uuid(), name: 'ผังไม่มีเลขที่นั่ง', layout: plain } });
    await expectErr(() => st.u.sstaff.rpc('seat_apply_venue', { p_id: s.event.id, p_venue_id: v.id, p_rev: e.layout_rev }),
      'มีแขก 1 กลุ่มเลือกที่นั่งที่ไม่มีแล้วในผังใหม่', { hint: 'seat_clear_required:1' });
    const r = await st.u.sstaff.rpc('seat_apply_venue', { p_id: s.event.id, p_venue_id: v.id, p_rev: e.layout_rev, p_unassign_removed: true });
    eq([r.unassigned, r.chairs_cleared], [0, 1]);
    const a2 = await partyRow(st.u.sstaff, s.event.id, a.id);
    eq([a2.table_id, 'chairs' in a2], [s.l1.id, false]);
    const log = await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'layout_apply_venue'`, [s.event.id]);
    eq([log.detail.venue_id, log.detail.unassigned, log.detail.chairs_cleared], [v.id, 0, 1]);
  });

  test('หน้าแขก: ผลค้นหา/ลิงก์ส่วนตัวมีเลขที่นั่งของตัวเองเท่านั้น ; เพื่อนร่วมโต๊ะยังเป็นชื่ออย่างเดียว ; แผนที่ไม่มีเลข ; โต๊ะซ่อน = ไม่มี', async (ctx, st) => {
    const s = await seatEvent(st);
    const me = await party(st.u.sstaff, s.event.id, { name: 'คุณนุ่น ใจดี', nickname: 'นุ่น', adults: 2 });
    const mate = await party(st.u.sstaff, s.event.id, { name: 'นาย สมชาย รักเรียน', adults: 2 });
    const none = await party(st.u.sstaff, s.event.id, { name: 'ต้นกล้า ยังไม่เลือก', table_id: s.l1.id });
    await assign(st.u.sstaff, s.event.id, [
      { party_id: me.id, table_id: s.l1.id, chairs: ['b2', 'b1'] },
      { party_id: mate.id, table_id: s.l1.id, chairs: ['a1', 'a2'] },
    ]);
    const r = await pub(ctx, 'seat_pub_search', { p_slug: s.event.slug, p_q: 'นุ่น' });
    eq(r.results.length, 1);
    eq([r.results[0].table.code, r.results[0].chairs], ['L1', [{ key: 'b2', label: '11' }, { key: 'b1', label: '10' }]]);
    eq([...r.results[0].tablemates].sort(), ['ต้นกล้า', 'สมชาย']);
    // fix-18 (09/12/2569): ที่นั่งของเพื่อนร่วมโต๊ะอยู่ในคีย์ mates เท่านั้น (ทดสอบใน 102-seat-mate-chairs.mjs) — นอกนั้นไม่มีที่นั่งของคนอื่น
    const { mates, ...rest } = r.results[0];
    eq(mates, [{ n: 'สมชาย', c: [{ key: 'a1', label: '1' }, { key: 'a2', label: '2' }] }]);
    const txt = JSON.stringify({ ...r, results: [rest] });
    ok(!txt.includes('"a1"') && !txt.includes('"a2"') && !txt.includes('seatno'), 'ไม่มีที่นั่งของคนอื่น/เลขที่นั่งทั้งโต๊ะ');
    const p = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq(p.party.chairs, [{ key: 'b2', label: '11' }, { key: 'b1', label: '10' }]);
    const n = await pub(ctx, 'seat_pub_search', { p_slug: s.event.slug, p_q: 'ต้นกล้า' });
    ok(n.results[0].table && !('chairs' in n.results[0]), 'ยังไม่เลือกที่นั่ง = ไม่มีคีย์ chairs (หน้าแขกเหมือนเดิม)');
    const ev = await pub(ctx, 'seat_pub_event', { p_slug: s.event.slug });
    const evTxt = JSON.stringify(ev);
    ok(!evTxt.includes('seatno') && !evTxt.includes('labels'), 'แผนที่ของแขกไม่มีเลขที่นั่ง');
    eq(ev.map.items.find((i) => i.id === s.l1.id).seats, 18);
    // ซ่อนโต๊ะ L1 จากแขก → ไม่มีโต๊ะ ไม่มีที่นั่ง
    const e = await reloadEvent(st.u.sstaff, s.event.id);
    await save(st.u.sstaff, s.event.id, withItem(e.layout, s.l1.id, (i) => ({ ...i, pub: false })), e.layout_rev);
    const h = await pub(ctx, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq([h.party.table, 'chairs' in h.party, 'tablemates' in h.party], [null, false, false]);
  });

  test('โต๊ะที่จัดเกินไว้แล้ว: เลือก/สลับที่นั่งในโต๊ะเดิมไม่ถามเรื่องโต๊ะเกินซ้ำ ; ย้ายคนใหม่เข้ายังถามเหมือนเดิม', async (ctx, st) => {
    const s = await seatEvent(st);
    const a = await party(st.u.sstaff, s.event.id, { name: 'ก ไก่', adults: 6 });
    const b = await party(st.u.sstaff, s.event.id, { name: 'ข ไข่', adults: 4 });
    const f = await assign(st.u.sstaff, s.event.id, [{ party_id: a.id, table_id: s.l2.id }, { party_id: b.id, table_id: s.l2.id }], true);
    eq([f.applied, f.over.length], [true, 1]);
    const r = await assign(st.u.sstaff, s.event.id, [{ party_id: a.id, table_id: s.l2.id, chairs: ['a1', 'a2', 'a3', 'a4', 'b1', 'b2'] }]);
    eq([r.applied, r.over, r.parties[0].chairs.length], [true, [], 6]);
    const c = await party(st.u.sstaff, s.event.id, { name: 'ค ควาย', adults: 1 });
    const r2 = await assign(st.u.sstaff, s.event.id, [{ party_id: c.id, table_id: s.l2.id }]);
    eq([r2.applied, r2.over.map((o) => [o.code, o.need])], [false, [['L2', 11]]]);
  });

  test('ลบโต๊ะที่มีแขก + ลดเก้าอี้โต๊ะอื่นในการบันทึกเดียว: ถามครั้งเดียวบอกครบทั้งสองเรื่อง (unassign_required:N;chairs:M)', async (ctx, st) => {
    const s = await seatEvent(st);
    const a = await party(st.u.sstaff, s.event.id, { name: 'ก ไก่', adults: 2 });
    const b = await party(st.u.sstaff, s.event.id, { name: 'ข ไข่', adults: 2 });
    const c = await party(st.u.sstaff, s.event.id, { name: 'ค ควาย', adults: 2 });
    await assign(st.u.sstaff, s.event.id, [
      { party_id: a.id, table_id: s.l1.id, chairs: ['a8', 'a9'] },
      { party_id: c.id, table_id: s.l1.id, chairs: ['a1', 'a2'] },
      { party_id: b.id, table_id: s.l2.id, chairs: ['a1', 'a2'] },
    ]);
    const e = await reloadEvent(st.u.sstaff, s.event.id);
    // L2 ถูกลบ (แขก b) + L1 เหลือ 14 ที่ (a1–a7, b1–b7) → a เสีย a8/a9 ; c ไม่กระทบ
    const doc = { ...e.layout, items: e.layout.items.filter((i) => i.id !== s.l2.id)
      .map((i) => (i.id === s.l1.id ? { ...i, seats: 14, seatno: sides(14) } : i)) };
    await expectErr(() => save(st.u.sstaff, s.event.id, doc, e.layout_rev),
      'มีแขก 1 กลุ่มนั่งโต๊ะที่ถูกลบ และแขก 1 กลุ่มต้องเลือกที่นั่งใหม่ (เก้าอี้ที่เลือกไว้ไม่มีแล้ว)', { hint: 'unassign_required:1;chairs:1' });
    eq((await partyRow(st.u.sstaff, s.event.id, a.id)).chairs, ['a8', 'a9'], 'ยังไม่ยืนยัน = ไม่แตะอะไร');
    const r = await save(st.u.sstaff, s.event.id, doc, e.layout_rev, true);
    eq([r.unassigned, r.chairs_cleared], [1, 1]);
    const a2 = await partyRow(st.u.sstaff, s.event.id, a.id);
    eq([a2.table_id, 'chairs' in a2], [s.l1.id, false]);
    eq((await partyRow(st.u.sstaff, s.event.id, c.id)).chairs, ['a1', 'a2']);
    const b2 = await partyRow(st.u.sstaff, s.event.id, b.id);
    eq([b2.table_id, 'chairs' in b2], [null, false]);
  });

  test('หน้าต่างเลือกที่นั่ง (same_table): แขกถูกย้ายโต๊ะจากเครื่องอื่นแล้ว = ไม่ย้ายกลับ ไม่บันทึกอะไร (hint chair_taken)', async (ctx, st) => {
    const s = await seatEvent(st);
    const a = await party(st.u.sstaff, s.event.id, { name: 'ก ไก่', adults: 2 });
    const b = await party(st.u.sstaff, s.event.id, { name: 'ข ไข่', adults: 2 });
    await assign(st.u.sstaff, s.event.id, [
      { party_id: a.id, table_id: s.l1.id, chairs: ['a1', 'a2'] },
      { party_id: b.id, table_id: s.l1.id, chairs: ['b1', 'b2'] },
    ]);
    // อยู่โต๊ะเดิม = เปลี่ยนที่นั่งได้ตามปกติ
    eq((await assign(st.u.sstaff, s.event.id, [{ party_id: a.id, table_id: s.l1.id, chairs: ['a5', 'a6'], same_table: true }])).parties[0].chairs, ['a5', 'a6']);
    // เครื่องอื่นย้าย a ไป A1 → หน้าต่างเลือกที่นั่ง (ข้อมูลเก่า) กดบันทึก
    await assign(st.u.smgr, s.event.id, [{ party_id: a.id, table_id: s.t.a1.id }]);
    await expectErr(() => assign(st.u.sstaff, s.event.id, [
      { party_id: b.id, table_id: s.l1.id, chairs: ['b5', 'b6'], same_table: true },
      { party_id: a.id, table_id: s.l1.id, chairs: ['a3', 'a4'], same_table: true },
    ]), 'แขก "ก ไก่" ถูกย้ายโต๊ะจากเครื่องอื่นแล้ว — โหลดใหม่แล้วเลือกที่นั่งอีกครั้ง', { hint: 'chair_taken' });
    const a2 = await partyRow(st.u.sstaff, s.event.id, a.id);
    eq([a2.table_id, 'chairs' in a2], [s.t.a1.id, false]);
    eq((await partyRow(st.u.sstaff, s.event.id, b.id)).chairs, ['b1', 'b2'], 'ทั้งรายการไม่บันทึก');
    // ไม่ส่ง same_table (ลากย้ายโต๊ะปกติ) = ย้ายได้เหมือนเดิม
    eq((await assign(st.u.sstaff, s.event.id, [{ party_id: a.id, table_id: s.l1.id, chairs: ['a3', 'a4'] }])).parties[0].table_id, s.l1.id);
  });

  test('กลุ่มที่ตอบไม่มาแต่ยังถือเก้าอี้: กลุ่มอื่นเลือกเก้าอี้นั้นได้ (คืนเฉพาะตัวที่ถูกเลือก) ; กลุ่มที่ยังมาอยู่ = ยังชนเหมือนเดิม', async (ctx, st) => {
    const s = await seatEvent(st);
    const c = await party(st.u.sstaff, s.event.id, { name: 'ค ควาย', adults: 2 });
    const d = await party(st.u.sstaff, s.event.id, { name: 'ง งู', adults: 2 });
    const f = await party(st.u.sstaff, s.event.id, { name: 'จ จาน', adults: 2 });
    await assign(st.u.sstaff, s.event.id, [
      { party_id: c.id, table_id: s.l1.id, chairs: ['b2', 'b3'] },
      { party_id: f.id, table_id: s.l1.id, chairs: ['b5', 'b6'] },
    ]);
    const c0 = await partyRow(st.u.sstaff, s.event.id, c.id);
    await st.u.sstaff.rpc('seat_save_party', { p: { id: c.id, updated_at: c0.updated_at, rsvp: 'no' } });
    const r = await assign(st.u.sstaff, s.event.id, [{ party_id: d.id, table_id: s.l1.id, chairs: ['b2', 'b4'] }]);
    eq(r.applied, true);
    const byId = new Map(r.parties.map((p) => [p.id, p]));
    eq(byId.get(d.id).chairs, ['b2', 'b4']);
    eq(byId.get(c.id).chairs, ['b3'], 'คืนเฉพาะ b2 และส่งแถวที่เปลี่ยนกลับมาให้หน้าจอ');
    const log = await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'assign' order by id desc limit 1`, [s.event.id]);
    eq([log.detail.chairs, log.detail.chairs_released], [1, 1]);
    await assign(st.u.sstaff, s.event.id, [{ party_id: d.id, table_id: s.l1.id, chairs: ['b3', 'b4'] }]);
    eq('chairs' in (await partyRow(st.u.sstaff, s.event.id, c.id)), false, 'คืนหมดแล้ว = ไม่มีที่นั่ง');
    await expectErr(() => assign(st.u.sstaff, s.event.id, [{ party_id: d.id, table_id: s.l1.id, chairs: ['b5', 'b4'] }]),
      'ที่นั่ง 14 โต๊ะ L1 มีแขกเลือกไว้แล้ว', { hint: 'chair_taken' });
  });

  test('สิทธิ์: ตัวช่วยใหม่เรียกตรงไม่ได้ทุกบทบาท ; ผู้ไม่มีสิทธิ์ผังงานแต่งเลือกที่นั่งไม่ได้', async (ctx, st) => {
    const fns = ['seat_parties_chairs()', 'seat_chair_keys(text, integer)', 'seat_layout_chair_labels(jsonb)',
      'seat_check_seatno(jsonb, text, text, integer)', 'seat_pub_chairs_json(public.seat_events, text, text[])'];
    for (const f of fns) {
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const r = await ctx.pg.one(`select has_function_privilege($1, $2::regprocedure, 'EXECUTE') as x`, [role, `public.${f}`]);
        eq(r.x, false, `${role} ${f}`);
      }
    }
    await expectErr(() => st.u.sstaff.rpc('seat_chair_keys', { p_shape: 'rect', p_seats: 4 }), 'permission denied');
    const s = await seatEvent(st);
    const a = await party(st.u.sstaff, s.event.id, { name: 'ก ไก่', adults: 2 });
    for (const u of [st.u.none, st.u.wedding, st.u.newcute]) {
      await expectErr(() => assign(u, s.event.id, [{ party_id: a.id, table_id: s.l1.id, chairs: ['a1'] }]),
        'ไม่มีสิทธิ์ใช้งานระบบผังงานแต่ง', { code: '42501' });
    }
    eq((await assign(st.u.smgr, s.event.id, [{ party_id: a.id, table_id: s.l1.id, chairs: ['a1'] }])).parties[0].chairs, ['a1']);
  });

  test('รันไฟล์ซ้ำ: ข้อมูลอยู่ครบ ; รัน fix-12 ซ้ำแล้วตารางตรวจผลจับได้ ("ยังเป็นแบบเดิม") ; รัน fix-13 + fix-14 ต่อท้ายกลับมาถูกต้อง', async () => {
    const ctx = await createDb();
    const u = await makeUsers(ctx);
    const st = { u, today: await bkkToday(ctx) };
    const s = await seatEvent(st);
    const a = await party(u.sstaff, s.event.id, { name: 'ก ไก่', adults: 2 });
    await assign(u.sstaff, s.event.id, [{ party_id: a.id, table_id: s.l1.id, chairs: ['a1', 'a2'] }]);
    const again = checkRows(await loadSqlFile(ctx, FIX14));
    ok(allOk(again), JSON.stringify(again));
    eq(again[7][1], 'ถูกต้อง — งานที่มีโต๊ะเปิดเลขที่นั่ง 1 งาน · แขกที่เลือกที่นั่งแล้ว 1 กลุ่ม');
    eq((await partyRow(u.sstaff, s.event.id, a.id)).chairs, ['a1', 'a2']);
    // รัน fix-12 ซ้ำ → ฟังก์ชันกลับเป็นรุ่นเดิม ตารางตรวจผลของไฟล์นี้ต้องฟ้อง
    await loadSqlFile(ctx, FIX12);
    const selfCheck = (await readFile(path.join(REPO, FIX14), 'utf8')).replace(/\r\n/g, '\n').split('\ncommit;\n')[1];
    const rows = checkRows(await ctx.db.exec(selfCheck));
    eq(rows.filter(([n]) => [3, 4, 5, 6].includes(n)).map(([, v]) => v.startsWith('ยังเป็นแบบเดิม')), [true, true, true, true]);
    eq((await ctx.pg.one(`select chairs from public.seat_parties where id = $1`, [a.id])).chairs, ['a1', 'a2'], 'ข้อมูลที่นั่งไม่หาย');
    await loadSqlFile(ctx, FIX13);
    ok(allOk(checkRows(await loadSqlFile(ctx, FIX14))), 'รัน fix-14 ต่อท้ายแล้วถูกต้อง');
    eq((await partyRow(u.sstaff, s.event.id, a.id)).chairs, ['a1', 'a2']);
  });

  test('ยังไม่ได้รัน fix-13 → fix-14 หยุดทันทีพร้อมข้อความไทย และไม่สร้างอะไรเลย', async () => {
    const ctx = await createDb({ upTo: FIX12 });
    await expectErr(() => loadSqlFile(ctx, FIX14),
      'ต้องรัน supabase-fix-12-seating.sql และ supabase-fix-13-seating-tablemates.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)');
    eq((await ctx.pg.one(`select count(*)::int as n from pg_attribute where attrelid = 'public.seat_parties'::regclass and attname = 'chairs'`)).n, 0);
    eq((await ctx.pg.one(`select count(*)::int as n from pg_proc where proname in ('seat_chair_keys', 'seat_check_seatno')`)).n, 0);
  });
}
