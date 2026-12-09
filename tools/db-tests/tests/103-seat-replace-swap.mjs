// 09/12/2569 บอส: "สามารถกดเข้าไปที่โต๊ะนั้น แล้วเอาคนออกจากโต๊ะนั้นได้ และสามารถเอาคนที่กดอยู่เข้าไปแทนได้ตามต้องการ"
//   หน้าต่างเลือกโต๊ะ → "ให้ … นั่งแทน" ส่ง seat_assign ครั้งเดียว: [คนที่ออก → ไม่มีโต๊ะ (chairs null), คนที่เข้า → โต๊ะนั้น + เก้าอี้ของคนที่ออก]
//   ไม่ต้องแก้ฐานข้อมูล — ทดสอบว่า seat_assign ตรวจเก้าอี้ชนจาก "ผลสุดท้าย" (ไม่ใช่ก่อนย้าย) และย้อนกลับได้ครบ
import { eq, ok, expectErr } from '../run.mjs';
import { makeUsers, seedEvent, party, reloadEvent, bkkToday, addDays, table } from './lib/seat.js';

const assign = (u, eventId, moves) => u.rpc('seat_assign', { p_event_id: eventId, p_moves: moves, p_force: false });
const save = (u, id, doc, rev) => u.rpc('seat_save_layout', { p_id: id, p_layout: doc, p_rev: rev, p_unassign_removed: false });
const R4 = { a1: '1', a2: '2', b1: '3', b2: '4' };

async function seated(u, today) {
  const s = await seedEvent(u.sstaff, { event_date: addDays(today, 5) });
  const e0 = await reloadEvent(u.sstaff, s.event.id);
  const c = table({ prefix: 'C', num: 22, shape: 'rect', w: 1.6, h: 0.9, seats: 4, x: 10, y: 10,
    seatno: { scheme: 'sides', start: 'a1', dir: 'cw', first: 1, labels: R4 } });
  await save(u.sstaff, s.event.id, { ...e0.layout, items: [...e0.layout.items, c] }, e0.layout_rev);
  const out = await party(u.sstaff, s.event.id, { name: 'มานี มีนา', adults: 2 });
  const keep = await party(u.sstaff, s.event.id, { name: 'สมชาย ใจดี', adults: 2 });
  const mover = await party(u.sstaff, s.event.id, { name: 'ชูใจ รักเรียน', adults: 1 });
  await assign(u.sstaff, s.event.id, [
    { party_id: keep.id, table_id: c.id, chairs: ['a1', 'a2'] },
    { party_id: out.id, table_id: c.id, chairs: ['b1', 'b2'] },
  ]);
  return { s, c, out, keep, mover };
}
const chairsOf = async (u, eventId) => new Map((await u.sstaff.rpc('seat_get_event', { p_id: eventId })).parties.map((p) => [p.id, [p.table_id, p.chairs]]));

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

export function register(test) {
  test('นั่งแทน: คนที่ออก + คนที่เข้า ส่งครั้งเดียว ได้เก้าอี้ของคนที่ออก (โต๊ะเต็มก็ได้) ; ย้อนกลับครบทั้งสองฝั่ง', async (ctx, st) => {
    const { s, c, out, keep, mover } = await seated(st.u, st.today);
    const res = await assign(st.u.sstaff, s.event.id, [
      { party_id: out.id, table_id: null, chairs: null },
      { party_id: mover.id, table_id: c.id, chairs: ['b1'] },
    ]);
    ok(res.applied !== false, `บันทึกได้ (โต๊ะเต็ม 4/4 ก่อนย้าย แต่ผลสุดท้าย 3/4): ${JSON.stringify(res)}`);
    const m = await chairsOf(st.u, s.event.id);
    eq(m.get(out.id), [null, null], 'คนที่ออก = ไม่มีโต๊ะ ไม่มีที่นั่ง');
    eq(m.get(mover.id), [c.id, ['b1']], 'คนที่เข้า = เก้าอี้ของคนที่ออก');
    eq(m.get(keep.id), [c.id, ['a1', 'a2']], 'คนอื่นในโต๊ะไม่ขยับ');
    // ย้อนกลับ (undoMoves): ทั้งสองฝั่งกลับที่เดิมในครั้งเดียว
    await assign(st.u.sstaff, s.event.id, [
      { party_id: out.id, table_id: c.id, chairs: ['b1', 'b2'] },
      { party_id: mover.id, table_id: null },
    ]);
    const back = await chairsOf(st.u, s.event.id);
    eq(back.get(out.id), [c.id, ['b1', 'b2']]);
    eq(back.get(mover.id), [null, null]);
  });

  test('เอาคนอื่นออกไม่ได้ = ไม่เปลี่ยนใครเลย (เก้าอี้ชนคนที่ยังนั่งอยู่)', async (ctx, st) => {
    const { s, c, out, keep, mover } = await seated(st.u, st.today);
    await expectErr(() => assign(st.u.sstaff, s.event.id, [
      { party_id: out.id, table_id: null, chairs: null },
      { party_id: mover.id, table_id: c.id, chairs: ['a1'] },
    ]), /ที่นั่ง|ซ้ำ|มีคน/, 'เก้าอี้ของคนที่ยังนั่งอยู่');
    const m = await chairsOf(st.u, s.event.id);
    eq(m.get(out.id), [c.id, ['b1', 'b2']], 'คนที่จะออกยังอยู่ที่เดิม (ทั้งชุดไม่บันทึก)');
    eq(m.get(keep.id), [c.id, ['a1', 'a2']]);
    eq(m.get(mover.id), [null, null]);
  });
}
