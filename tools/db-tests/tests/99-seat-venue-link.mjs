// supabase-fix-15 (07/12/2569): ผูกผังของงานกับผังสถานที่ — แก้ฝั่งไหน อีกฝั่งเปลี่ยนตาม
//   บอส: "ผังร้านสองฟังชันนี้ไม่ตรงกันครับ ทำให้ตรงกันทุกจุดด้วย" (ผังสถานที่ = ผังที่ถูกต้อง ; ต่อจากนี้ผูกกัน)
//   ตารางตรวจผลทุกแถว "ถูกต้อง" (+ แบบ CRLF ของ SQL Editor), ใช้ผังสถานที่ = ผูก, สร้างจากผังสถานที่ = ผูก (ผู้จัดการ),
//   ผังสถานที่ผูกได้ทีละงาน, บันทึกผังงาน → ผังสถานที่เปลี่ยนตาม, บันทึกผังสถานที่ → งานเปลี่ยนตาม (ถามก่อนด้วย hint เดิม),
//   เลิกผูก, งานปิด/เก็บถาวร/ลบข้อมูล/ผังสถานที่ถูกลบ = เลิกผูกเองและไม่เปลี่ยนตาม, ล็อกเวอร์ชัน (rev / updated_at),
//   เก็บเป็นผังสถานที่ทับผังที่ผูกกับงานอื่นไม่ได้, สิทธิ์ (ไม่มีฟังก์ชันใหม่ที่ผู้ใช้เรียกได้), รันซ้ำ 2 รอบ / รัน fix-12 ซ้ำแล้วตรวจจับได้,
//   ยังไม่รัน fix-14 = หยุด
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid, REPO } from '../run.mjs';
import { makeUsers, party, reloadEvent, bkkToday, addDays, table, item, layout, STAFF_FNS, ENV_FNS } from './lib/seat.js';

const FIX12 = 'supabase-fix-12-seating.sql';
const FIX13 = 'supabase-fix-13-seating-tablemates.sql';
const FIX14 = 'supabase-fix-14-seating-seatnumbers.sql';
const FIX15 = 'supabase-fix-15-seating-venue-link.sql';
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const allOk = (rows) => rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));
const selfCheckSql = async () => (await readFile(path.join(REPO, FIX15), 'utf8')).replace(/\r\n/g, '\n').split('\ncommit;\n')[1];

// เลขที่นั่งแบบ "ฝั่งละชุด" ของโต๊ะยาว
function sides(seats) {
  const labels = {};
  const a = Math.ceil(seats / 2);
  let n = 1;
  for (let i = 1; i <= a; i++) labels[`a${i}`] = String(n++);
  for (let i = 1; i <= seats - a; i++) labels[`b${i}`] = String(n++);
  return { scheme: 'sides', start: 'a1', dir: 'cw', first: 1, labels };
}

// ผังสถานที่ทดสอบ: โต๊ะกลม A1 (8) / A2 (10) / โต๊ะยาว L1 4 ที่มีเลขที่นั่ง + ทางเข้า
let venueNo = 0;
async function mkVenue(st) {
  const t = {
    a1: table({ prefix: 'A', num: 1, seats: 8, x: 5, y: 5 }),
    a2: table({ prefix: 'A', num: 2, seats: 10, x: 9, y: 5 }),
    l1: table({ prefix: 'L', num: 1, shape: 'rect', w: 3, h: 0.9, seats: 4, x: 15, y: 10, seatno: sides(4) }),
  };
  const v = await st.u.smgr.rpc('seat_save_venue', {
    p: { client_id: uuid(), name: `ร้านทดสอบ ${++venueNo}`, address: 'อยุธยา',
      layout: layout([t.a1, t.a2, t.l1, item('entrance', { main: true, x: 15, y: 0.5 })]) },
  });
  return { v, t };
}
async function mkEvent(st, venueId, user = st.u.smgr, over = {}) {
  return user.rpc('seat_create_event', {
    p: { client_id: uuid(), name1: 'แม็ก', name2: 'บิว', event_date: addDays(st.today, 10), venue_id: venueId, ...over },
  });
}
const getVenue = (st, id) => st.u.smgr.rpc('seat_get_venue', { p_id: id });
const saveLayout = (u, id, doc, rev, unassign = false) =>
  u.rpc('seat_save_layout', { p_id: id, p_layout: doc, p_rev: rev, p_unassign_removed: unassign });
const saveVenueLayout = (st, v, doc, extra = {}) =>
  st.u.smgr.rpc('seat_save_venue', { p: { id: v.id, updated_at: v.updated_at, layout: doc, ...extra } });
const apply = (u, eventId, venueId, rev, unassign = false) =>
  u.rpc('seat_apply_venue', { p_id: eventId, p_venue_id: venueId, p_rev: rev, p_unassign_removed: unassign });
const assign = (u, eventId, moves) => u.rpc('seat_assign', { p_event_id: eventId, p_moves: moves, p_force: false });
const logs = (ctx, eventId, action) =>
  ctx.pg.all(`select action, detail from public.seat_logs where event_id = $1 and action = $2 order by id`, [eventId, action]);
const brief = (e) => ({ id: e.id, name1: e.name1, name2: e.name2, event_date: e.event_date });
const withItems = (doc, fn) => ({ ...doc, items: fn(doc.items) });

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

export function register(test) {
  test('fix-15: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ) ; ไม่ผูกงานเดิมให้เอง', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX15]);
    eq(rows.map(([n]) => n), [1, 2, 3, 4, 5, 6, 7]);
    ok(allOk(rows), `มีแถวที่ไม่ถูกต้อง: ${JSON.stringify(rows)}`);
    eq(rows[6][1], 'ถูกต้อง — งานที่ผูกกับผังสถานที่ 0 งาน · งานที่สร้างจากผังสถานที่ (ยังไม่ผูก) 0 งาน');
  });

  test('SQL Editor เก็บไฟล์เป็น CRLF: รันทั้งไฟล์แบบ CRLF แล้วตารางตรวจผลยังถูกต้องทุกแถว', async () => {
    const ctx = await createDb({ upTo: FIX14 });
    const text = (await readFile(path.join(REPO, FIX15), 'utf8')).replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
    const rows = checkRows(await ctx.db.exec(text));
    ok(allOk(rows), JSON.stringify(rows));
  });

  test('สร้างงานจากผังสถานที่: ผู้จัดการ = ผูกเป็นค่าเริ่มต้น / เลือกไม่ผูกได้ / พนักงาน = ไม่ผูก / ห้องเปล่า-คัดลอก = ไม่ผูก', async (ctx, st) => {
    const { v } = await mkVenue(st);
    const e1 = await mkEvent(st, v.id);
    eq([e1.layout_linked, e1.layout_venue_name, e1.unlinked_event, e1.venue_id], [true, v.name, null, v.id]);
    eq(e1.layout, v.layout);
    eq((await getVenue(st, v.id)).linked_event, brief(e1));
    const lg = await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'event_create'`, [e1.id]);
    eq([lg.detail.layout_linked, lg.detail.unlinked_event], [true, null]);
    // เลือกไม่ผูก → งานที่ผูกอยู่เดิมไม่ถูกแตะ
    const e2 = await mkEvent(st, v.id, st.u.smgr, { layout_linked: false });
    eq([e2.layout_linked, e2.layout_venue_name], [false, v.name]);
    eq((await reloadEvent(st.u.smgr, e1.id)).layout_linked, true);
    // พนักงาน (ไม่ใช่ผู้จัดการ) = ใช้ผังได้แต่ไม่ผูก (ส่ง true มาก็ไม่ผูก)
    const e3 = await mkEvent(st, v.id, st.u.sstaff, { layout_linked: true });
    eq(e3.layout_linked, false);
    eq((await reloadEvent(st.u.smgr, e1.id)).layout_linked, true);
    const blank = await st.u.smgr.rpc('seat_create_event', { p: { client_id: uuid(), name1: 'ก', name2: 'ข', event_date: '2099-05-05' } });
    eq([blank.layout_linked, blank.layout_venue_name], [false, null]);
    const copy = await st.u.smgr.rpc('seat_create_event', { p: { client_id: uuid(), name1: 'ค', name2: 'ง', event_date: '2099-05-05', copy_from_event_id: e1.id } });
    eq([copy.layout_linked, copy.venue_id], [false, v.id]);
    await expectErr(() => mkEvent(st, v.id, st.u.smgr, { layout_linked: 'ใช่' }), 'ผูกผังกับผังสถานที่ไม่ถูกต้อง');
    // client_id เดิม = งานเดิม (ไม่ผูกซ้ำ ไม่เลิกผูกใคร)
    const cid = uuid();
    const a = await mkEvent(st, v.id, st.u.smgr, { client_id: cid });
    const again = await mkEvent(st, v.id, st.u.smgr, { client_id: cid });
    eq([again.id, again.already_saved, again.layout_linked], [a.id, true, true]);
  });

  test('ผังสถานที่ผูกได้ทีละงาน: สร้างงานใหม่จากผังเดียวกัน = งานเดิมเลิกผูก (ตอบกลับ unlinked_event + ประวัติในงานเดิม)', async (ctx, st) => {
    const { v } = await mkVenue(st);
    const a = await mkEvent(st, v.id);
    const b = await mkEvent(st, v.id, st.u.smgr, { name1: 'ต้น', name2: 'ปลา' });
    eq([b.layout_linked, b.unlinked_event], [true, brief(a)]);
    eq((await reloadEvent(st.u.smgr, a.id)).layout_linked, false);
    eq((await getVenue(st, v.id)).linked_event, brief(b));
    const lg = await logs(ctx, a.id, 'layout_unlink');
    eq(lg.length, 1);
    // ประวัติรูปแบบเดียวกับตอนใช้ผังสถานที่ (by_event = งานแบบย่อของงานที่มาผูกแทน)
    eq([lg[0].detail.reason, lg[0].detail.venue_id, lg[0].detail.by_event], ['linked_other', v.id, brief(b)]);
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_events where venue_id = $1 and layout_linked`, [v.id])).n, 1);
    // ใส่ตรงเกิน 1 งานไม่ได้ (ดัชนีไม่ซ้ำ)
    await expectErr(() => ctx.pg.query(`update public.seat_events set layout_linked = true where id = $1`, [a.id]), 'uq_seat_events_linked_venue');
  });

  test('บันทึกผังของงานที่ผูกไว้ → ผังสถานที่เปลี่ยนตามทุกจุด + เวอร์ชันผังสถานที่ขยับ (หน้าแก้ผังสถานที่ที่เปิดค้าง = ชน) ; พนักงานบันทึกก็ตาม', async (ctx, st) => {
    const { v, t } = await mkVenue(st);
    const e = await mkEvent(st, v.id);
    const doc = withItems(e.layout, (items) => [...items, table({ prefix: 'B', num: 1, seats: 6, x: 20, y: 5 })]);
    const r = await saveLayout(st.u.smgr, e.id, doc, e.layout_rev);
    eq([r.rev, r.venue_synced, r.venue_id], [e.layout_rev + 1, true, v.id]);
    const ev1 = await reloadEvent(st.u.smgr, e.id);
    const v1 = await getVenue(st, v.id);
    eq(v1.layout, ev1.layout);
    eq(v1.tables, 4);
    ok(v1.updated_at !== v.updated_at, 'updated_at ของผังสถานที่ขยับ');
    eq(ev1.updated_at, e.updated_at, 'เวอร์ชันข้อมูลงานไม่ขยับ (บันทึกผังเหมือนเดิม)');
    // หน้าแก้ผังสถานที่ที่เปิดค้างไว้ (updated_at เดิม) บันทึก = ชนเวอร์ชัน
    await expectErr(() => saveVenueLayout(st, v, v.layout), /ถูกแก้ไขจากเครื่องอื่น/);
    // พนักงานบันทึกผังของงานที่ผูกไว้ → ผังสถานที่ตามด้วย
    const doc2 = withItems(ev1.layout, (items) => items.map((i) => (i.id === t.a1.id ? { ...i, x: 6 } : i)));
    await saveLayout(st.u.sstaff, e.id, doc2, ev1.layout_rev);
    eq((await getVenue(st, v.id)).layout, (await reloadEvent(st.u.sstaff, e.id)).layout);
    // บันทึกผังเดิมซ้ำ (ผังเท่ากัน) → ผังสถานที่ไม่ขยับเวอร์ชัน
    const v2 = await getVenue(st, v.id);
    const ev2 = await reloadEvent(st.u.sstaff, e.id);
    await saveLayout(st.u.sstaff, e.id, ev2.layout, ev2.layout_rev);
    eq((await getVenue(st, v.id)).updated_at, v2.updated_at);
    // งานที่ไม่ผูก: บันทึกผังแล้วผังสถานที่ไม่เปลี่ยน
    const other = await mkEvent(st, v.id, st.u.smgr, { layout_linked: false });
    const r2 = await saveLayout(st.u.smgr, other.id, layout([table()]), other.layout_rev);
    eq(r2.venue_synced, undefined);
    eq((await getVenue(st, v.id)).updated_at, v2.updated_at);
  });

  test('บันทึกผังสถานที่ที่ผูกไว้ → ผังของงานเปลี่ยนตาม (rev + 1) ; แก้แค่ชื่อ/ผังเท่าเดิม = ไม่แตะงาน ; หน้าผังงานที่เปิดค้าง = ชน', async (ctx, st) => {
    const { v, t } = await mkVenue(st);
    const e = await mkEvent(st, v.id);
    const doc = withItems(v.layout, (items) => items.map((i) => (i.id === t.a2.id ? { ...i, seats: 12, x: 10 } : i)));
    const r = await saveVenueLayout(st, v, doc);
    eq([r.synced_event.event_id, r.synced_event.rev, r.synced_event.unassigned, r.synced_event.chairs_cleared], [e.id, e.layout_rev + 1, 0, 0]);
    eq(r.linked_event, brief(e));
    const ev1 = await reloadEvent(st.u.smgr, e.id);
    eq(ev1.layout, r.layout);
    eq(ev1.layout_rev, e.layout_rev + 1);
    const lg = await ctx.pg.one(`select detail from public.seat_logs where action = 'venue_save' and detail->>'venue_id' = $1 order by id desc limit 1`, [v.id]);
    eq(lg.detail.synced_event_id, e.id);
    // หน้าผังของงานที่เปิดค้างไว้ (rev เดิม) บันทึก = ชน ไม่ทับ
    await expectErr(() => saveLayout(st.u.sstaff, e.id, e.layout, e.layout_rev), 'ผังนี้ถูกแก้ไขจากเครื่องอื่นแล้ว');
    // แก้แค่ชื่อ = ไม่แตะงาน
    const r2 = await st.u.smgr.rpc('seat_save_venue', { p: { id: v.id, updated_at: r.updated_at, name: 'ร้านชื่อใหม่' } });
    eq(r2.synced_event, undefined);
    eq((await reloadEvent(st.u.smgr, e.id)).layout_rev, ev1.layout_rev);
    eq((await reloadEvent(st.u.smgr, e.id)).layout_venue_name, 'ร้านชื่อใหม่');
    // ส่งผังเท่าเดิม = ไม่แตะงาน
    const r3 = await saveVenueLayout(st, r2, r2.layout);
    eq(r3.synced_event, undefined);
    eq((await reloadEvent(st.u.smgr, e.id)).layout_rev, ev1.layout_rev);
  });

  test('บันทึกผังสถานที่ลบโต๊ะที่แขกงานที่ผูกไว้นั่ง → ถามก่อน (hint unassign_required:N เดิม) ไม่มีอะไรเปลี่ยน → ยืนยัน = แขกหลุดโต๊ะ', async (ctx, st) => {
    const { v, t } = await mkVenue(st);
    const e = await mkEvent(st, v.id);
    const g = await party(st.u.sstaff, e.id, { name: 'ก ไก่', adults: 2 });
    await assign(st.u.sstaff, e.id, [{ party_id: g.id, table_id: t.a2.id }]);
    const doc = withItems(v.layout, (items) => items.filter((i) => i.id !== t.a2.id));
    await expectErr(() => saveVenueLayout(st, v, doc), 'งานที่ผูกกับผังนี้ (แม็ก & บิว): มีแขก 1 กลุ่มนั่งโต๊ะที่ถูกลบ', { hint: 'unassign_required:1' });
    eq((await getVenue(st, v.id)).layout, v.layout, 'ผังสถานที่ไม่ถูกบันทึก');
    eq((await reloadEvent(st.u.smgr, e.id)).layout_rev, e.layout_rev);
    await expectErr(() => saveVenueLayout(st, v, doc, { unassign_removed: 'ใช่' }), 'ยืนยันให้แขกหลุดโต๊ะไม่ถูกต้อง');
    const r = await saveVenueLayout(st, v, doc, { unassign_removed: true });
    eq([r.synced_event.unassigned, r.synced_event.rev], [1, e.layout_rev + 1]);
    const b = await st.u.smgr.rpc('seat_get_event', { p_id: e.id });
    eq(b.parties.find((p) => p.id === g.id).table_id, null);
    eq(b.event.layout, r.layout);
    const lg = await logs(ctx, e.id, 'layout_save');
    eq([lg.at(-1).detail.unassigned, lg.at(-1).detail.removed_tables], [1, [t.a2.id]]);
  });

  test('บันทึกผังสถานที่ทำให้เก้าอี้ที่แขกเลือกไว้หายไป → seat_clear_required:N ; ลบโต๊ะ + เก้าอี้หายในครั้งเดียว → unassign_required:N;chairs:M', async (ctx, st) => {
    const { v, t } = await mkVenue(st);
    const e = await mkEvent(st, v.id);
    const g1 = await party(st.u.sstaff, e.id, { name: 'ก ไก่', adults: 2 });
    const g2 = await party(st.u.sstaff, e.id, { name: 'ข ไข่', adults: 1 });
    await assign(st.u.sstaff, e.id, [{ party_id: g1.id, table_id: t.l1.id, chairs: ['a2', 'b2'] }, { party_id: g2.id, table_id: t.a2.id }]);
    // L1 เหลือ 2 ที่ (a1, b1) → เก้าอี้ a2/b2 หาย
    const shrink = (items) => items.map((i) => (i.id === t.l1.id ? { ...i, seats: 2, seatno: { ...sides(2) } } : i));
    await expectErr(() => saveVenueLayout(st, v, withItems(v.layout, shrink)), 'งานที่ผูกกับผังนี้ (แม็ก & บิว): มีแขก 1 กลุ่มเลือกที่นั่งที่ไม่มีแล้วในผังใหม่',
      { hint: 'seat_clear_required:1' });
    // ลบ A2 (มีแขก) + ลดเก้าอี้ L1 พร้อมกัน
    const both = withItems(v.layout, (items) => shrink(items).filter((i) => i.id !== t.a2.id));
    await expectErr(() => saveVenueLayout(st, v, both), /มีแขก 1 กลุ่มนั่งโต๊ะที่ถูกลบ และแขก 1 กลุ่มต้องเลือกที่นั่งใหม่/,
      { hint: 'unassign_required:1;chairs:1' });
    const r = await saveVenueLayout(st, v, both, { unassign_removed: true });
    eq([r.synced_event.unassigned, r.synced_event.chairs_cleared], [1, 1]);
    const ps = (await st.u.smgr.rpc('seat_get_event', { p_id: e.id })).parties;
    const p1 = ps.find((p) => p.id === g1.id);
    eq([p1.table_id, 'chairs' in p1], [t.l1.id, false], 'แขกยังอยู่โต๊ะเดิม ที่นั่งถูกล้าง');
    eq(ps.find((p) => p.id === g2.id).table_id, null);
  });

  test('เลิกผูก (seat_update_event layout_linked: false) → ต่างคนต่างแก้ ; ผูกกลับทางนี้ไม่ได้ (ต้องใช้ผังสถานที่) ; ค่าผิด = error', async (ctx, st) => {
    const { v } = await mkVenue(st);
    const e = await mkEvent(st, v.id);
    await expectErr(() => st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, layout_linked: 'no' } }),
      'ผูกผังกับผังสถานที่ไม่ถูกต้อง');
    await expectErr(() => st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, layout_linked: null } }),
      'ผูกผังกับผังสถานที่ไม่ถูกต้อง');
    // ผูกอยู่แล้วส่ง true = ไม่เปลี่ยนอะไร
    const same = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, layout_linked: true } });
    eq(same.layout_linked, true);
    const u = await st.u.sstaff.rpc('seat_update_event', { p: { id: same.id, updated_at: same.updated_at, layout_linked: false } });
    eq([u.layout_linked, u.venue_id, u.layout_venue_name], [false, v.id, v.name]);
    ok(u.updated_at !== same.updated_at, 'เวอร์ชันข้อมูลงานขยับ (หน้าอื่นเห็นการเลิกผูก)');
    eq((await logs(ctx, e.id, 'layout_unlink')).map((l) => l.detail.reason), ['user']);
    eq((await getVenue(st, v.id)).linked_event, null);
    await expectErr(() => st.u.sstaff.rpc('seat_update_event', { p: { id: u.id, updated_at: u.updated_at, layout_linked: true } }),
      'ผูกผังกับผังสถานที่ได้จากปุ่ม "ใช้ผังสถานที่" ในแท็บผังเท่านั้น');
    // ต่างคนต่างแก้
    const ev = await reloadEvent(st.u.smgr, e.id);
    await saveLayout(st.u.smgr, e.id, layout([table()]), ev.layout_rev);
    eq((await getVenue(st, v.id)).layout, v.layout);
    const r = await saveVenueLayout(st, v, layout([table({ seats: 4 })]));
    eq(r.synced_event, undefined);
    eq((await reloadEvent(st.u.smgr, e.id)).layout_rev, ev.layout_rev + 1);
  });

  test('ใช้ผังสถานที่ (ผู้จัดการ) = แทนผังด้วยผังสถานที่ล่าสุด + ผูก + เลิกผูกงานเดิมของผังนั้น ; ผังสถานที่ = ผังของงานทุกจุด', async (ctx, st) => {
    const { v } = await mkVenue(st);
    const old = await mkEvent(st, v.id, st.u.smgr, { name1: 'ก', name2: 'ข' });
    // งานที่สร้างก่อน fix-15 (ไม่ผูก) แล้วผังสถานที่ถูกแก้ทีหลัง = ผังไม่ตรงกัน (เคสของบอส)
    const e = await mkEvent(st, v.id, st.u.smgr, { layout_linked: false });
    const vNew = await saveVenueLayout(st, (await getVenue(st, v.id)), withItems(v.layout, (items) => [...items, table({ prefix: 'C', num: 1, x: 22, y: 12 })]));
    ok(JSON.stringify((await reloadEvent(st.u.smgr, e.id)).layout) !== JSON.stringify(vNew.layout), 'ก่อนกด: ไม่ตรงกัน');
    const r = await apply(st.u.smgr, e.id, v.id, e.layout_rev);
    eq([r.rev, r.layout_linked, r.venue_id, r.unlinked_event], [e.layout_rev + 1, true, v.id, brief(old)]);
    const ev = await reloadEvent(st.u.smgr, e.id);
    const vv = await getVenue(st, v.id);
    eq([ev.layout_linked, ev.layout_venue_name], [true, vv.name]);
    eq(ev.layout, vv.layout, 'หลังกด: ตรงกันทุกจุด');
    eq(vv.linked_event, brief(ev));
    eq((await reloadEvent(st.u.smgr, old.id)).layout_linked, false);
    eq((await logs(ctx, old.id, 'layout_unlink'))[0].detail.by_event, brief(e));
    const ll = await logs(ctx, e.id, 'layout_link');
    eq([ll.length, ll[0].detail.venue_id, ll[0].detail.unlinked_event.id], [1, v.id, old.id]);
    // กดซ้ำ (ผูกอยู่แล้ว) = ไม่จดประวัติผูกซ้ำ ไม่เลิกผูกใคร
    const r2 = await apply(st.u.smgr, e.id, v.id, ev.layout_rev);
    eq([r2.layout_linked, r2.unlinked_event], [true, null]);
    eq((await logs(ctx, e.id, 'layout_link')).length, 1);
    // ใช้ผังสถานที่อื่น (ผู้จัดการ) = ย้ายการผูกไปผังนั้น ; ผังเดิมไม่มีงานผูก
    const { v: w } = await mkVenue(st);
    const r3 = await apply(st.u.smgr, e.id, w.id, r2.rev, true);
    eq(r3.layout_linked, true);
    const ev3 = await reloadEvent(st.u.smgr, e.id);
    eq([ev3.venue_id, ev3.layout_venue_name], [w.id, w.name]);
    eq((await getVenue(st, v.id)).linked_event, null);
    eq((await getVenue(st, w.id)).linked_event.id, e.id);
    eq((await logs(ctx, e.id, 'layout_link')).at(-1).detail.from_venue_id, v.id);
  });

  test('ใช้ผังสถานที่ (พนักงาน) = แทนผังอย่างเดียวไม่ผูก ; ใช้ผังอื่นกับงานที่ผูกอยู่ = เลิกผูก ; ใช้ผังเดิมที่ผูกอยู่ = ยังผูก', async (ctx, st) => {
    const { v } = await mkVenue(st);
    const e0 = await mkEvent(st, v.id, st.u.smgr, { layout_linked: false });
    const r0 = await apply(st.u.sstaff, e0.id, v.id, e0.layout_rev);
    eq(r0.layout_linked, false);
    eq((await reloadEvent(st.u.sstaff, e0.id)).layout_linked, false);
    const e = await mkEvent(st, v.id);
    const r1 = await apply(st.u.sstaff, e.id, v.id, e.layout_rev);
    eq(r1.layout_linked, true);
    eq((await reloadEvent(st.u.sstaff, e.id)).layout_linked, true);
    const { v: w } = await mkVenue(st);
    const r2 = await apply(st.u.sstaff, e.id, w.id, r1.rev);
    eq(r2.layout_linked, false);
    const ev = await reloadEvent(st.u.sstaff, e.id);
    eq([ev.layout_linked, ev.venue_id], [false, v.id], 'venue_id เดิม (พนักงานไม่ย้ายการผูก)');
    eq((await logs(ctx, e.id, 'layout_unlink')).map((l) => [l.detail.reason, l.detail.applied_venue_id]), [['applied_other_venue', w.id]]);
    eq(r2.layout, ev.layout, 'ตอบกลับผังที่บันทึกจริง (ไม่ผูกก็ตอบ)');
    // ผังสถานที่เดิมไม่ถูกผังอื่นทับ
    eq((await getVenue(st, v.id)).layout, v.layout);
  });

  test('ใช้ผังสถานที่: ตอบกลับผังที่บันทึกจริงจากผังสถานที่ล่าสุด (หน้าต่างโหลดรายการไว้ก่อน แล้วอีกเครื่องแก้ผังสถานที่) — ผังที่ผูกไม่หาย', async (ctx, st) => {
    const { v } = await mkVenue(st);
    const e = await mkEvent(st, v.id, st.u.smgr, { layout_linked: false });
    // 1) หน้าต่าง "ใช้ผังสถานที่" โหลดรายการ (สำเนาเก่า)
    const listed = (await st.u.smgr.rpc('seat_list_venues', { p_include_archived: false })).find((x) => x.id === v.id);
    // 2) อีกเครื่องเพิ่มโต๊ะ C1 ในผังสถานที่
    const vNew = await saveVenueLayout(st, await getVenue(st, v.id), withItems(v.layout, (items) => [...items, table({ prefix: 'C', num: 1, x: 22, y: 12 })]));
    // 3) กดใช้ผัง → ผังที่ตอบกลับ = ผังสถานที่ล่าสุด = ผังของงาน (ไม่ใช่สำเนาในหน้าต่าง)
    const r = await apply(st.u.smgr, e.id, v.id, e.layout_rev);
    const ev = await reloadEvent(st.u.smgr, e.id);
    eq(r.layout, ev.layout);
    eq(r.layout, (await getVenue(st, v.id)).layout);
    eq(r.layout, vNew.layout);
    ok(JSON.stringify(r.layout) !== JSON.stringify(listed.layout), 'สำเนาในหน้าต่างเก่ากว่า');
    // 4) หน้าจอใช้ผังที่ตอบกลับแล้วแก้ต่อ → C1 ยังอยู่ทั้งสองฝั่ง
    const next = withItems(r.layout, (items) => [...items, table({ prefix: 'D', num: 1, x: 25, y: 15 })]);
    await saveLayout(st.u.smgr, e.id, next, r.rev);
    const vv = await getVenue(st, v.id);
    eq(vv.layout, (await reloadEvent(st.u.smgr, e.id)).layout);
    ok(vv.layout.items.some((it) => it.type === 'table' && it.prefix === 'C'), 'โต๊ะ C1 ของอีกเครื่องไม่หาย');
  });

  test('ใช้ผังสถานที่ลบโต๊ะที่มีแขก → ยังถามก่อนเหมือนเดิม (ไม่ผูก ไม่เลิกผูกใครจนกว่าจะยืนยัน)', async (ctx, st) => {
    const { v } = await mkVenue(st);
    const keep = await mkEvent(st, v.id);
    const ev = await st.u.smgr.rpc('seat_create_event', { p: { client_id: uuid(), name1: 'ก', name2: 'ข', event_date: '2099-06-06' } });
    const t = table({ prefix: 'Z', num: 9 });
    const s = await saveLayout(st.u.smgr, ev.id, layout([t]), ev.layout_rev);
    const g = await party(st.u.sstaff, ev.id, { name: 'ค ควาย' });
    await assign(st.u.sstaff, ev.id, [{ party_id: g.id, table_id: t.id }]);
    await expectErr(() => apply(st.u.smgr, ev.id, v.id, s.rev), 'มีแขก 1 กลุ่มนั่งโต๊ะที่ถูกลบ', { hint: 'unassign_required:1' });
    eq((await reloadEvent(st.u.smgr, keep.id)).layout_linked, true);
    eq((await reloadEvent(st.u.smgr, ev.id)).layout_linked, false);
    const r = await apply(st.u.smgr, ev.id, v.id, s.rev, true);
    eq([r.layout_linked, r.unassigned, r.unlinked_event.id], [true, 1, keep.id]);
  });

  test('งานปิด / เก็บถาวร / ลบข้อมูลส่วนตัว / ผังสถานที่ถูกลบ = เลิกผูกเอง (ประวัติ) และไม่เปลี่ยนตามกันอีก แม้เปิดงานกลับ', async (ctx, st) => {
    const { v } = await mkVenue(st);
    // ปิดงาน
    const e = await mkEvent(st, v.id);
    let x = await st.u.smgr.rpc('seat_set_event_status', { p_id: e.id, p_status: 'published', p_updated_at: e.updated_at });
    eq(x.layout_linked, true);
    x = await st.u.smgr.rpc('seat_set_event_status', { p_id: e.id, p_status: 'closed', p_updated_at: x.updated_at });
    eq(x.layout_linked, false);
    eq((await logs(ctx, e.id, 'layout_unlink')).map((l) => l.detail.reason), ['closed']);
    const vv = await getVenue(st, v.id);
    const r = await saveVenueLayout(st, vv, layout([table({ seats: 2 })]));
    eq(r.synced_event, undefined);
    eq((await reloadEvent(st.u.smgr, e.id)).layout, e.layout, 'งานปิดไม่ถูกแตะ');
    // งานปิดแล้วใช้ผังสถานที่ (ผู้จัดการ) = แทนผังอย่างเดียว ไม่ผูก
    const ra = await apply(st.u.smgr, e.id, v.id, e.layout_rev);
    eq(ra.layout_linked, false);
    // งานปิดบันทึกผัง → ผังสถานที่ไม่เปลี่ยน
    const vBefore = await getVenue(st, v.id);
    await saveLayout(st.u.smgr, e.id, layout([table({ seats: 9 })]), ra.rev);
    eq((await getVenue(st, v.id)).updated_at, vBefore.updated_at);
    x = await st.u.smgr.rpc('seat_set_event_status', { p_id: e.id, p_status: 'published', p_updated_at: (await reloadEvent(st.u.smgr, e.id)).updated_at });
    eq(x.layout_linked, false, 'เปิดงานกลับ = ยังไม่ผูก');
    // เก็บถาวร
    const e2 = await mkEvent(st, v.id);
    eq((await st.u.smgr.rpc('seat_set_event_archived', { p_id: e2.id, p_archived: true })).layout_linked, false);
    eq((await logs(ctx, e2.id, 'layout_unlink')).map((l) => l.detail.reason), ['archived']);
    eq((await st.u.smgr.rpc('seat_set_event_archived', { p_id: e2.id, p_archived: false })).layout_linked, false);
    // ลบข้อมูลส่วนตัว (หลังวันงาน)
    const e3 = await mkEvent(st, v.id, st.u.smgr, { event_date: addDays(st.today, -2) });
    eq(e3.layout_linked, true);
    const pg = await st.u.smgr.rpc('seat_purge_event_personal', { p_id: e3.id, p_reason: 'ครบกำหนดเก็บข้อมูล' });
    eq(pg.layout_linked, false);
    eq((await logs(ctx, e3.id, 'layout_unlink')).map((l) => l.detail.reason), ['purged'], 'ลบข้อมูลส่วนตัว (ปิดงานด้วย) จดเหตุผล purged');
    // ผังสถานที่ถูกลบ
    const { v: w } = await mkVenue(st);
    const e4 = await mkEvent(st, w.id);
    await st.u.smgr.rpc('seat_delete_venue', { p_id: w.id, p_reason: 'ปิดร้าน' });
    const e4b = await reloadEvent(st.u.smgr, e4.id);
    eq([e4b.layout_linked, e4b.venue_id, e4b.layout_venue_name], [false, null, null]);
    eq((await logs(ctx, e4.id, 'layout_unlink')).map((l) => [l.detail.reason, l.detail.venue_id]), [['venue_removed', w.id]]);
    // ตั้งค่าตรงให้งานที่ปิด/ลบข้อมูลแล้วผูกไม่ได้ (กติกาในฐานข้อมูล — trigger ล้างให้เอง)
    await ctx.pg.query(`update public.seat_events set layout_linked = true where id = $1`, [e3.id]);
    eq((await ctx.pg.one(`select layout_linked from public.seat_events where id = $1`, [e3.id])).layout_linked, false);
    // ไม่ผ่าน trigger (ปิด trigger) ก็ยังผิดกติกา check
    await ctx.pg.query(`alter table public.seat_events disable trigger seat_events_link_guard`);
    await expectErr(() => ctx.pg.query(`update public.seat_events set layout_linked = true where id = $1`, [e3.id]),
      'seat_events_layout_linked_check');
    await ctx.pg.query(`alter table public.seat_events enable trigger seat_events_link_guard`);
  });

  test('เก็บเป็นผังสถานที่: ทับผังที่ผูกกับงานอื่นไม่ได้ (บอกชื่องาน+วันที่ พ.ศ.) ; ทับผังที่ผูกกับงานตัวเอง / ผังที่ไม่ผูก = ได้', async (ctx, st) => {
    const { v } = await mkVenue(st);
    const linked = await mkEvent(st, v.id, st.u.smgr, { event_date: '2026-12-20' });
    const other = await st.u.smgr.rpc('seat_create_event', { p: { client_id: uuid(), name1: 'ก', name2: 'ข', event_date: '2099-06-06' } });
    const vv = await getVenue(st, v.id);
    await expectErr(() => st.u.smgr.rpc('seat_save_venue_from_event', { p_event_id: other.id, p_name: null, p_venue_id: v.id, p_venue_updated_at: vv.updated_at }),
      'ผังสถานที่นี้ผูกกับงาน แม็ก & บิว (20/12/2569) อยู่ — แก้ผังที่งานนั้น หรือเลิกผูกในงานนั้นก่อน');
    const ok1 = await st.u.smgr.rpc('seat_save_venue_from_event', { p_event_id: linked.id, p_name: null, p_venue_id: v.id, p_venue_updated_at: vv.updated_at });
    eq(ok1.linked_event.id, linked.id);
    const fresh = await st.u.smgr.rpc('seat_save_venue_from_event', { p_event_id: other.id, p_name: 'ผังใหม่จากงาน' });
    eq(fresh.linked_event, null);
  });

  test('ล็อกเวอร์ชัน: ผังสถานที่ด้วย updated_at / ผังงานด้วย rev — ทั้งสองทางหลังเปลี่ยนตามกันต้องโหลดใหม่ก่อน ; สองฝั่งสลับกันแก้ ผังตรงกันตลอด', async (ctx, st) => {
    const { v, t } = await mkVenue(st);
    let e = await mkEvent(st, v.id);
    let vv = v;
    for (let i = 0; i < 3; i++) {
      // ฝั่งงาน
      const r = await saveLayout(st.u.sstaff, e.id, withItems(e.layout, (items) => items.map((it) => (it.id === t.a1.id ? { ...it, x: 4 + i } : it))), e.layout_rev);
      await expectErr(() => saveVenueLayout(st, vv, vv.layout), /ถูกแก้ไขจากเครื่องอื่น/);
      vv = await getVenue(st, v.id);
      e = await reloadEvent(st.u.smgr, e.id);
      eq([e.layout_rev, vv.layout], [r.rev, e.layout]);
      // ฝั่งผังสถานที่
      vv = await saveVenueLayout(st, vv, withItems(vv.layout, (items) => items.map((it) => (it.id === t.a2.id ? { ...it, y: 6 + i } : it))));
      await expectErr(() => saveLayout(st.u.sstaff, e.id, e.layout, e.layout_rev), 'ผังนี้ถูกแก้ไขจากเครื่องอื่นแล้ว');
      e = await reloadEvent(st.u.smgr, e.id);
      eq(e.layout, vv.layout);
    }
    // เวอร์ชันข้อมูลงาน (updated_at) ไม่ขยับจากการเปลี่ยนผังตามกัน — หน้าแก้ข้อมูลงานไม่ชน
    const info = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, note: 'ok' } });
    eq(info.note, 'ok');
  });

  test('สิทธิ์: ตัวช่วยใหม่เรียกตรงไม่ได้ทุกบทบาท ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเป็นชุดเดิม (ไม่มีฟังก์ชันใหม่) ; ผู้ไม่มีสิทธิ์ทำอะไรไม่ได้', async (ctx, st) => {
    for (const f of ['seat_events_link_guard()', 'seat_event_brief(public.seat_events)', 'seat_unlink_others(uuid, uuid, uuid, text, jsonb)']) {
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const r = await ctx.pg.one(`select has_function_privilege($1, $2::regprocedure, 'EXECUTE') as x`, [role, `public.${f}`]);
        eq(r.x, false, `${role} ${f}`);
      }
    }
    await expectErr(() => st.u.smgr.rpc('seat_unlink_others', { p_venue_id: uuid(), p_keep_id: null, p_keep_client: null, p_reason: 'x', p_detail: {} }),
      'permission denied');
    const rows = await ctx.pg.all(`select p.proname from pg_proc as p where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\\_%'
                                    and has_function_privilege('authenticated', p.oid, 'EXECUTE') order by 1`);
    eq(rows.map((r) => r.proname), [...STAFF_FNS, ...ENV_FNS, 'seat_staff', 'seat_manager'].sort());
    const { v } = await mkVenue(st);
    for (const u of [st.u.none, st.u.wedding, st.u.newcute]) {
      await expectErr(() => mkEvent(st, v.id, u), 'ไม่มีสิทธิ์ใช้งานระบบผังงานแต่ง', { code: '42501' });
    }
    // พนักงานแก้ผังสถานที่ตรงไม่ได้ (เหมือนเดิม)
    await expectErr(() => st.u.sstaff.rpc('seat_save_venue', { p: { id: v.id, updated_at: v.updated_at, layout: v.layout } }),
      'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น', { code: '42501' });
  });

  test('รันไฟล์ซ้ำ 2 รอบ: การผูกอยู่ครบ ; รัน fix-12 ซ้ำแล้วตารางตรวจผลจับได้ ("ยังเป็นแบบเดิม") ; รัน fix-15 ต่อท้ายกลับมาถูกต้อง', async () => {
    const ctx = await createDb();
    const u = await makeUsers(ctx);
    const st = { u, today: await bkkToday(ctx) };
    const { v } = await mkVenue(st);
    const e = await mkEvent(st, v.id);
    await mkEvent(st, v.id, u.smgr, { layout_linked: false });
    for (let i = 0; i < 2; i++) {
      const rows = checkRows(await loadSqlFile(ctx, FIX15));
      ok(allOk(rows), JSON.stringify(rows));
      eq(rows[6][1], 'ถูกต้อง — งานที่ผูกกับผังสถานที่ 1 งาน · งานที่สร้างจากผังสถานที่ (ยังไม่ผูก) 1 งาน');
      eq((await reloadEvent(u.smgr, e.id)).layout_linked, true);
    }
    // รัน fix-12 ซ้ำ → ฟังก์ชันกลับเป็นรุ่นเดิม → ตารางตรวจผลฟ้อง
    await loadSqlFile(ctx, FIX12);
    const rows = checkRows(await ctx.db.exec(await selfCheckSql()));
    eq(rows.filter(([n]) => [2, 3, 4, 5].includes(n)).map(([, val]) => val.startsWith('ยังเป็นแบบเดิม')), [true, true, true, true]);
    eq((await ctx.pg.one(`select layout_linked from public.seat_events where id = $1`, [e.id])).layout_linked, true, 'ข้อมูลการผูกไม่หาย');
    await loadSqlFile(ctx, FIX13);
    await loadSqlFile(ctx, FIX14);
    ok(allOk(checkRows(await loadSqlFile(ctx, FIX15))), 'รัน fix-15 ต่อท้ายแล้วถูกต้อง');
    const ev = await reloadEvent(u.smgr, e.id);
    await saveLayout(u.sstaff, e.id, withItems(ev.layout, (items) => [...items, table({ x: 25, y: 15 })]), ev.layout_rev);
    eq((await getVenue(st, v.id)).layout, (await reloadEvent(u.smgr, e.id)).layout);
  });

  test('ยังไม่ได้รัน fix-14 → fix-15 หยุดทันทีพร้อมข้อความไทย และไม่สร้างอะไรเลย', async () => {
    const ctx = await createDb({ upTo: FIX13 });
    await expectErr(() => loadSqlFile(ctx, FIX15),
      'ต้องรัน supabase-fix-12-seating.sql, supabase-fix-13-seating-tablemates.sql และ supabase-fix-14-seating-seatnumbers.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)');
    eq((await ctx.pg.one(`select count(*)::int as n from pg_attribute where attrelid = 'public.seat_events'::regclass and attname = 'layout_linked'`)).n, 0);
    eq((await ctx.pg.one(`select count(*)::int as n from pg_proc where proname in ('seat_unlink_others', 'seat_event_brief', 'seat_events_link_guard')`)).n, 0);
  });
}
