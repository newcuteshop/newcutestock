// supabase-fix-20 (10/12/2569): รวมโต๊ะ / แยกโต๊ะ — บอส: "เพิ่มปุ่มรวมโต๊ะด้วย ... หมายเลขโต๊ะก็จะขึ้นว่า c22,c23
//   แล้วสามารถกดแยกโต๊ะได้อีกครั้ง แล้วเมนูผังสถานที่ก็ต้องเปลี่ยนไปตามนี้ด้วย"
//   ตัวตรวจผังเก็บ merge ของโต๊ะ (ตรวจรูปแบบ) · ช่องย่อยที่ไม่รู้จักถูกทิ้ง · ผังสถานที่ที่ผูกได้ merge ไปด้วย ·
//   แขก/เก้าอี้ไม่เปลี่ยน · แยกโต๊ะ (ไม่มี merge) = หายไปจริง · ตารางตรวจผลทุกแถว "ถูกต้อง"
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { eq, ok, expectErr, uuid, REPO } from '../run.mjs';
import { makeUsers, party, reloadEvent, bkkToday, addDays, table, layout } from './lib/seat.js';

const FIX20 = 'supabase-fix-20-seating-merge-tables.sql';
const save = (u, id, doc, rev) => u.rpc('seat_save_layout', { p_id: id, p_layout: doc, p_rev: rev, p_unassign_removed: false });
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const allOk = (rows) => rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));
const assign = (u, eventId, moves) => u.rpc('seat_assign', { p_event_id: eventId, p_moves: moves, p_force: false });

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

async function linkedEvent(st) {
  const c22 = table({ prefix: 'C', num: 22, seats: 8, x: 5, y: 5 });
  const c23 = table({ prefix: 'C', num: 23, seats: 8, x: 12, y: 9 });
  const v = await st.u.smgr.rpc('seat_save_venue', { p: { client_id: uuid(), name: `ร้านรวมโต๊ะ ${uuid().slice(0, 6)}`, address: 'อยุธยา', layout: layout([c22, c23]) } });
  const e = await st.u.smgr.rpc('seat_create_event', { p: { client_id: uuid(), name1: 'แม็ก', name2: 'บิว', event_date: addDays(st.today, 10), venue_id: v.id } });
  return { v, e, c22, c23 };
}
const merged = (doc, c22, c23) => ({
  ...doc,
  items: doc.items.map((it) => it.id === c22.id ? { ...it, merge: { g: c22.id, ox: 5, oy: 5, orot: 0, code: 'C22,C23' } }
    : it.id === c23.id ? { ...it, x: 7.9, y: 5, merge: { g: c22.id, ox: 12, oy: 9, orot: 0, code: 'C22,C23', junk: 'x' } } : it),
});

export function register(test) {
  test('รวมโต๊ะ: บันทึกแล้ว merge อยู่ครบ (ช่องย่อยที่ไม่รู้จักถูกทิ้ง) + ผังสถานที่ที่ผูกได้ด้วย ; แขกไม่ขยับ', async (ctx, st) => {
    const { v, e, c22, c23 } = await linkedEvent(st);
    eq(e.layout_linked, true);
    const g = await party(st.u.smgr, e.id, { name: 'มานี มีนา', adults: 2 });
    await assign(st.u.smgr, e.id, [{ party_id: g.id, table_id: c23.id }]);
    const e0 = await reloadEvent(st.u.smgr, e.id);
    await save(st.u.smgr, e.id, merged(e0.layout, c22, c23), e0.layout_rev);
    const e1 = await reloadEvent(st.u.smgr, e.id);
    const by = new Map(e1.layout.items.map((it) => [it.id, it]));
    eq(by.get(c22.id).merge, { g: c22.id, ox: 5, oy: 5, orot: 0, code: 'C22,C23' });
    eq(by.get(c23.id).merge, { g: c22.id, ox: 12, oy: 9, orot: 0, code: 'C22,C23' }, 'junk ถูกทิ้ง');
    eq([by.get(c23.id).x, by.get(c23.id).y, by.get(c23.id).num], [7.9, 5, 23], 'ตำแหน่งใหม่ + เลขโต๊ะเดิม');
    const vv = await st.u.smgr.rpc('seat_get_venue', { p_id: v.id });
    eq(vv.layout.items.find((it) => it.id === c23.id).merge.code, 'C22,C23', 'ผังสถานที่เปลี่ยนตาม');
    const parties = (await st.u.smgr.rpc('seat_get_event', { p_id: e.id })).parties;
    eq(parties.find((p) => p.id === g.id).table_id, c23.id, 'แขกยังอยู่โต๊ะเดิม');
    // แยกโต๊ะ: ไม่มี merge + กลับตำแหน่งเดิม
    const split = { ...e1.layout, items: e1.layout.items.map((it) => { const { merge, ...rest } = it; return merge ? { ...rest, x: merge.ox, y: merge.oy, rot: merge.orot } : it; }) };
    await save(st.u.smgr, e.id, split, e1.layout_rev);
    const e2 = await reloadEvent(st.u.smgr, e.id);
    ok(e2.layout.items.every((it) => !('merge' in it)), 'แยกแล้วไม่มี merge');
    eq([e2.layout.items.find((it) => it.id === c23.id).x, e2.layout.items.find((it) => it.id === c23.id).y], [12, 9]);
    const v2 = await st.u.smgr.rpc('seat_get_venue', { p_id: v.id });
    ok(v2.layout.items.every((it) => !('merge' in it)), 'ผังสถานที่แยกตาม');
  });

  test('merge ผิดรูปแบบ = ไม่บันทึก (ข้อความไทย) ; ผังสถานที่บันทึก merge ได้เอง', async (ctx, st) => {
    const { v, e, c22, c23 } = await linkedEvent(st);
    const e0 = await reloadEvent(st.u.smgr, e.id);
    const bad = (m) => ({ ...e0.layout, items: e0.layout.items.map((it) => it.id === c23.id ? { ...it, merge: m } : it) });
    await expectErr(() => save(st.u.smgr, e.id, bad({ g: 'x', ox: 1, oy: 1, orot: 0, code: 'C' }), e0.layout_rev), 'ข้อมูลการรวมโต๊ะไม่ถูกต้อง');
    await expectErr(() => save(st.u.smgr, e.id, bad('C22'), e0.layout_rev), 'ข้อมูลการรวมโต๊ะไม่ถูกต้อง');
    await expectErr(() => save(st.u.smgr, e.id, bad({ g: c22.id, ox: 1, oy: 1, orot: 0 }), e0.layout_rev), 'รหัสโต๊ะที่รวม');
    await expectErr(() => save(st.u.smgr, e.id, bad({ g: c22.id, ox: 'a', oy: 1, orot: 0, code: 'C22,C23' }), e0.layout_rev), 'ตำแหน่ง x ก่อนรวมโต๊ะ');
    await expectErr(() => save(st.u.smgr, e.id, bad({ g: c22.id, ox: 1, oy: 1, orot: 0, code: 'x'.repeat(61) }), e0.layout_rev), 'ยาวเกินไป');
    const vv = await st.u.smgr.rpc('seat_get_venue', { p_id: v.id });
    const res = await st.u.smgr.rpc('seat_save_venue', { p: { id: v.id, updated_at: vv.updated_at, layout: merged(vv.layout, c22, c23) } });
    ok(res, 'บันทึกผังสถานที่');
    const e1 = await reloadEvent(st.u.smgr, e.id);
    eq(e1.layout.items.find((it) => it.id === c22.id).merge.code, 'C22,C23', 'งานที่ผูกเปลี่ยนตาม');
    eq(e1.layout.items.find((it) => it.id === c23.id).merge.orot, 0);
  });

  test('มุมเดิมทำมาตรฐาน (mod 360) · ไม่ใช่โต๊ะ = merge ถูกทิ้ง', async (ctx, st) => {
    const out = await ctx.pg.one(`select public.seat_check_layout($1::jsonb) as d`, [JSON.stringify({
      v: 1, room: { w: 30, d: 20 }, items: [
        { id: uuid(), type: 'table', x: 1, y: 1, w: 1.8, h: 1.8, rot: 0, shape: 'round', role: 'guest', seats: 8, merge: { g: uuid(), ox: 1, oy: 1, orot: -90, code: 'A1,A2' } },
        { id: uuid(), type: 'stage', x: 5, y: 5, w: 3, h: 2, rot: 0, merge: { g: uuid(), ox: 1, oy: 1, orot: 0, code: 'X' } },
      ],
    })]);
    eq(out.d.items[0].merge.orot, 270);
    ok(!('merge' in out.d.items[1]), 'ของที่ไม่ใช่โต๊ะไม่มี merge');
  });

  test('ตารางตรวจผลท้ายไฟล์ทุกแถว "ถูกต้อง" (รันพร้อมไฟล์อื่น) ; รันซ้ำแบบ CRLF ของ SQL Editor ได้', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX20]);
    eq(rows.map(([n]) => n), [1, 2, 3]);
    ok(allOk(rows), JSON.stringify(rows));
    const text = (await readFile(path.join(REPO, FIX20), 'utf8')).replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
    const again = checkRows(await ctx.db.exec(text));
    ok(allOk(again), JSON.stringify(again));
  });
}
