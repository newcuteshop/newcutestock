// 09/12/2569 บอส: "แก้เลยครับ" (เก้าอี้ค้าง) — fix-19
//   กลุ่มที่เลือกที่นั่งแล้วคนน้อยลงทีหลัง: N ตัวแรกตามลำดับที่เลือก = ของเขา ; ตัวที่เกิน = สำรอง กลุ่มอื่นเลือกได้ (ถอดให้เอง)
//   ชนตัวที่ใช้อยู่จริง = ไม่บันทึกอะไรเลยเหมือนเดิม ; คนกลับมาครบ (ยังไม่มีใครเลือก) = ตัวสำรองยังเป็นของเขา
import { eq, ok, expectErr } from '../run.mjs';
import { makeUsers, seedEvent, party, reloadEvent, bkkToday, addDays, table } from './lib/seat.js';

const assign = (u, eventId, moves) => u.rpc('seat_assign', { p_event_id: eventId, p_moves: moves, p_force: false });
const save = (u, id, doc, rev) => u.rpc('seat_save_layout', { p_id: id, p_layout: doc, p_rev: rev, p_unassign_removed: false });
const R4 = { a1: '1', a2: '2', b1: '3', b2: '4' };
const getParties = async (u, eventId) => new Map((await u.sstaff.rpc('seat_get_event', { p_id: eventId })).parties.map((p) => [p.id, p]));
const chairsOf = async (u, eventId) => new Map([...(await getParties(u, eventId))].map(([id, p]) => [id, [p.table_id, p.chairs ?? null]]));
const setAdults = async (u, eventId, id, adults) => {
  const p = (await getParties(u, eventId)).get(id);
  return u.sstaff.rpc('seat_save_party', { p: { id, updated_at: p.updated_at, adults } });
};

// โต๊ะ C5 4 ที่ (เลข 1–4) ; "มานี" 3 คนเลือก 3 ตัวตามลำดับ picked → ลดเหลือ 2 คน
async function shrunk(u, today, picked = ['a1', 'a2', 'b1']) {
  const s = await seedEvent(u.sstaff, { event_date: addDays(today, 5) });
  const e0 = await reloadEvent(u.sstaff, s.event.id);
  const c = table({ prefix: 'C', num: 5, shape: 'rect', w: 1.6, h: 0.9, seats: 4, x: 10, y: 10,
    seatno: { scheme: 'sides', start: 'a1', dir: 'cw', first: 1, labels: R4 } });
  await save(u.sstaff, s.event.id, { ...e0.layout, items: [...e0.layout.items, c] }, e0.layout_rev);
  const big = await party(u.sstaff, s.event.id, { name: 'มานี มีนา', adults: 3 });
  const other = await party(u.sstaff, s.event.id, { name: 'ชูใจ รักเรียน', adults: 1 });
  await assign(u.sstaff, s.event.id, [{ party_id: big.id, table_id: c.id, chairs: picked }]);
  await setAdults(u, s.event.id, big.id, 2);
  return { s, c, big, other };
}

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

export function register(test) {
  test('คนน้อยลง: ข้อมูลไม่ถูกแก้เอง ; กลุ่มอื่นเลือกเก้าอี้สำรองได้ → ถอดเฉพาะตัวนั้นออกจากกลุ่มเดิม', async (ctx, st) => {
    const { s, c, big, other } = await shrunk(st.u, st.today);
    eq((await chairsOf(st.u, s.event.id)).get(big.id), [c.id, ['a1', 'a2', 'b1']], 'ลดคนเฉยๆ ไม่แตะเก้าอี้');
    const res = await assign(st.u.sstaff, s.event.id, [{ party_id: other.id, table_id: c.id, chairs: ['b1'] }]);
    ok(res.applied !== false, `บันทึกได้: ${JSON.stringify(res)}`);
    const m = await chairsOf(st.u, s.event.id);
    eq(m.get(other.id), [c.id, ['b1']], 'คนใหม่ได้เก้าอี้สำรอง');
    eq(m.get(big.id), [c.id, ['a1', 'a2']], 'กลุ่มเดิมเหลือ 2 ตัวแรก (ตามจำนวนคน)');
    ok((res.parties ?? []).some((p) => p.id === big.id), 'ส่งกลุ่มเดิมที่ถูกถอดกลับมาให้แอปด้วย');
  });

  test('ชนเก้าอี้ที่ใช้อยู่จริง (N ตัวแรก) = ไม่บันทึกอะไรเลย', async (ctx, st) => {
    const { s, c, big, other } = await shrunk(st.u, st.today);
    await expectErr(() => assign(st.u.sstaff, s.event.id, [{ party_id: other.id, table_id: c.id, chairs: ['a2'] }]),
      /ที่นั่ง|มีแขกเลือกไว้แล้ว/, 'เก้าอี้ที่ 2 ยังเป็นของกลุ่มเดิม');
    const m = await chairsOf(st.u, s.event.id);
    eq(m.get(big.id), [c.id, ['a1', 'a2', 'b1']], 'กลุ่มเดิมไม่ถูกแตะ');
    eq(m.get(other.id), [null, null], 'คนใหม่ไม่ได้ลงโต๊ะ');
  });

  test('สำรอง = ตัวท้ายตามลำดับที่เลือก (ไม่ใช่ตามเลข) ; คนกลับมาครบ = ตัวสำรองยังเป็นของเขา', async (ctx, st) => {
    const { s, c, big, other } = await shrunk(st.u, st.today, ['b1', 'a1', 'a2']);
    await expectErr(() => assign(st.u.sstaff, s.event.id, [{ party_id: other.id, table_id: c.id, chairs: ['b1'] }]),
      /ที่นั่ง|มีแขกเลือกไว้แล้ว/, 'b1 เลือกเป็นตัวแรก = ใช้อยู่จริง');
    await setAdults(st.u, s.event.id, big.id, 3);
    eq((await chairsOf(st.u, s.event.id)).get(big.id), [c.id, ['b1', 'a1', 'a2']], 'กลับมา 3 คน = 3 ตัวเดิมครบ');
    await setAdults(st.u, s.event.id, big.id, 2);
    const res = await assign(st.u.sstaff, s.event.id, [{ party_id: other.id, table_id: c.id, chairs: ['a2'] }]);
    ok(res.applied !== false, 'a2 (เลือกเป็นตัวที่ 3) = สำรอง เลือกได้');
    eq((await chairsOf(st.u, s.event.id)).get(big.id), [c.id, ['b1', 'a1']]);
  });

  test('หน้าแขก: เลขที่นั่งของตัวเอง + ชื่อบนเก้าอี้ของเพื่อนร่วมโต๊ะ = เฉพาะเก้าอี้ที่ใช้อยู่จริง (ตรงกับที่พนักงานเห็น)', async (ctx, st) => {
    const { s, c, big, other } = await shrunk(st.u, st.today);
    await assign(st.u.sstaff, s.event.id, [{ party_id: other.id, table_id: c.id, chairs: ['b2'] }]);
    const e = await reloadEvent(st.u.sstaff, s.event.id);
    await st.u.sstaff.rpc('seat_update_event', { p: { id: s.event.id, updated_at: e.updated_at, show_tablemates: true } });
    const mine = await ctx.service.rpc('seat_pub_party', { p_slug: s.event.slug, p_token: big.token });
    eq((mine.party.chairs ?? []).map((x) => x.label), ['1', '2'], 'กลุ่มที่ลดคน เห็นแค่ 1–2 (ไม่เห็นเก้าอี้สำรอง 3)');
    const theirs = await ctx.service.rpc('seat_pub_party', { p_slug: s.event.slug, p_token: other.token });
    eq((theirs.party.mates ?? []).map((m) => m.c.map((x) => x.label)), [['1', '2']], 'ชื่อเพื่อนร่วมโต๊ะอยู่บนเก้าอี้ 1–2 เท่านั้น');
    eq((theirs.party.chairs ?? []).map((x) => x.label), ['4']);
    // คนกลับมาครบ = เห็นเก้าอี้ 3 อีกครั้ง
    await setAdults(st.u, s.event.id, big.id, 3);
    const back = await ctx.service.rpc('seat_pub_party', { p_slug: s.event.slug, p_token: big.token });
    eq((back.party.chairs ?? []).map((x) => x.label), ['1', '2', '3']);
  });

  test('ตารางตรวจผลของ fix-19 ขึ้น "ถูกต้อง" ทุกแถว', async (ctx) => {
    const sql = (await import('node:fs')).readFileSync(new URL('../../../supabase-fix-19-seating-spare-chairs.sql', import.meta.url), 'utf8');
    const q = sql.slice(sql.lastIndexOf('select x.ord'));
    const r = await ctx.db.query(q);
    eq(r.rows.length, 4);
    for (const row of r.rows) ok(String(row['ผล']).startsWith('ถูกต้อง'), `${row['รายการตรวจ']}: ${row['ผล']}`);
  });
}
