// ผังงานแต่ง: ตรวจผัง (seat_check_layout) + จัดรูป, บันทึกผังกันชน (rev), โต๊ะที่ถูกลบแต่มีแขก (unassign_required:N),
// ใช้ผังต้นแบบ, ผังต้นแบบแยกจากงาน, เก็บผังงานเป็นต้นแบบ, เวอร์ชันข้อมูลงาน/ผังแยกกัน, รายชื่อชนิดของในผัง
import { eq, ok, expectErr, uuid } from '../run.mjs';
import { makeUsers, seedEvent, party, table, item, layout, ITEM_TYPES, HIDDEN_TYPES, SEED_VENUE_ID, reloadEvent } from './lib/seat.js';

const check = (ctx, doc) => ctx.pg.one(`select public.seat_check_layout($1::jsonb) as d`, [JSON.stringify(doc)]).then((r) => r.d);

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
}

export function register(test) {
  // 42 ชนิดแรกตามรายการในสเปก §4.10 (สเปกเขียนว่า 45 แต่รายการจริงมี 42) + 50 ชนิดของ fix-16 (08/12/2569) ต่อท้าย
  test('รายชื่อชนิดของในผังใน SQL = SEAT_ITEM_TYPES ทุกตัว ลำดับเดียวกัน (42 ชนิดของ fix-12 + 50 ชนิดของ fix-16 = 92)', async (ctx) => {
    const r = await ctx.pg.one(`select public.seat_item_types() as t, public.seat_item_hidden_types() as h`);
    eq(r.t, ITEM_TYPES);
    eq(r.t.length, 92);
    eq(r.h, HIDDEN_TYPES);
  });

  test('seat_check_layout: error ภาษาไทยบอกลำดับรายการ', async (ctx) => {
    const cases = [
      [layout([item('rocket')]), 'รายการที่ 1: ชนิดของไม่ถูกต้อง (rocket)'],
      [layout([table({ id: 'aaa' })]), 'รายการที่ 1 (table): รหัสรายการไม่ถูกต้อง'],
      [layout([table({ id: uuid().toUpperCase() })]), 'รหัสรายการไม่ถูกต้อง'],
      [(() => { const t = table(); return layout([t, { ...table(), id: t.id }]); })(), 'รายการที่ 2 (table): รหัสรายการซ้ำกับรายการอื่น'],
      [layout([table({ x: 'NaN' })]), 'รายการที่ 1 (table): ตำแหน่ง xต้องเป็นตัวเลข'],
      [layout([table({ x: 51 })]), 'รายการที่ 1 (table): ตำแหน่ง xต้องอยู่ระหว่าง -20 ถึง 50'],
      [layout([item('stage'), table({ y: -20.5 })]), 'รายการที่ 2 (table): ตำแหน่ง yต้องอยู่ระหว่าง'],
      [layout([table({ w: 0.05 })]), 'ความกว้างต้องอยู่ระหว่าง 0.1 ถึง 300'],
      [layout([table({ seats: 0 })]), 'รายการที่ 1 (table): จำนวนที่นั่งต้องเป็น 1–60'],
      [layout([table({ seats: 61 })]), 'รายการที่ 1 (table): จำนวนที่นั่งต้องเป็น 1–60'],
      [layout([table({ seats: 2.5 })]), 'จำนวนที่นั่งต้องเป็น 1–60'],
      [layout([table({ seats: undefined })]), 'จำนวนที่นั่งต้องเป็น 1–60'],
      [layout([table({ shape: 'oval' })]), 'รูปทรงโต๊ะไม่ถูกต้อง'],
      [layout([table({ role: 'boss' })]), 'ประเภทโต๊ะไม่ถูกต้อง'],
      [layout([table({ prefix: 'ABCDE', num: 1 })]), 'อักษรนำหน้าเลขโต๊ะ'],
      [layout([table({ num: 10000 })]), 'เลขโต๊ะต้องเป็น 0–9999'],
      [layout([table({ prefix: 'A', num: 1 }), table({ prefix: 'a', num: 1 })]), 'เลขโต๊ะ a1 ซ้ำกัน'],
      [layout([table({ prefix: 'A', num: 7 }), table({ prefix: 'A', num: 7 })]), 'เลขโต๊ะ A7 ซ้ำกัน'],
      [layout([item('label', { label: 'ก'.repeat(81) })]), 'รายการที่ 1 (label): ข้อความยาวเกินไป (สูงสุด 80 ตัวอักษร)'],
      [layout([item('zone', { color: 'red' })]), 'รายการที่ 1 (zone): สีไม่ถูกต้อง'],
      [layout([item('stage', { pub: 'yes' })]), 'การแสดงให้แขกเห็นไม่ถูกต้อง'],
      [layout([table({ hint: 'ท'.repeat(121) })]), 'คำบอกทางยาวเกินไป'],
      [layout([], { room: { w: 1, d: 20 } }), 'ขนาดพื้นที่: ความกว้าง (เมตร)ต้องอยู่ระหว่าง 2 ถึง 300'],
      [layout([], { room: { w: 30, d: 301 } }), 'ความลึก (เมตร)ต้องอยู่ระหว่าง 2 ถึง 300'],
      [layout([], { view_rot: 45 }), 'มุมมองของแขกต้องเป็น 0, 90, 180 หรือ 270 องศา'],
      [layout([], { grid: 9 }), 'ระยะตาราง (เมตร)ต้องอยู่ระหว่าง 0.1 ถึง 5'],
      [layout([], { bg: { path: 'logo/x.png', x: 0, y: 0, w: 1, h: 1 } }), 'รูปพื้นหลังไม่ถูกต้อง (ที่อยู่ไฟล์)'],
      [layout([], { v: 2 }), 'รุ่นของผังไม่รองรับ'],
      [{ v: 1, items: [] }, 'ไม่มีขนาดพื้นที่'],
      [[], 'ผังไม่ถูกต้อง'],
      [layout([], { items: 'x' }), 'รายการของในผังต้องเป็นรายการ'],
      [layout(Array.from({ length: 1501 }, () => item('plant', { w: 0.6, h: 0.6 }))), 'ของในผังมากเกินไป (1501 รายการ — สูงสุด 1500)'],
      [layout([item('label', { junk: 'x'.repeat(700000) })]), 'ผังใหญ่เกินไป'],
    ];
    for (const [doc, msg] of cases) {
      await expectErr(() => check(ctx, doc), msg).catch((e) => { throw new Error(`${msg}: ${e.message}`); });
    }
    // 1500 รายการพอดีผ่าน
    eq((await check(ctx, layout(Array.from({ length: 1500 }, () => item('plant', { w: 0.6, h: 0.6 }))))).items.length, 1500);
  });

  test('จัดรูปผัง: มุมหมุน mod 360, ปัด 3 ตำแหน่ง, ตัดคีย์ที่ไม่รู้จัก/คีย์โต๊ะของของอื่น, ค่าเริ่มต้น', async (ctx) => {
    const t = table({ rot: -90, x: 1.23456, prefix: '', num: 3, seats: 10, secret: 'x', stoves: 2 });
    const s = item('stage', { rot: 725, seats: 9, shape: 'round', role: 'guest', name: 'x', pub: false, color: '#AbCdEf' });
    const d = await check(ctx, { room: { w: 30, d: 20 }, items: [t, s], extra: 1 });
    eq(Object.keys(d).sort(), ['bg', 'grid', 'items', 'room', 'v', 'view_rot']);
    eq([d.v, d.grid, d.view_rot, d.bg], [1, 0.5, 0, null]);
    eq(d.items[0], { id: t.id, type: 'table', x: 1.235, y: 5, w: 1.8, h: 1.8, rot: 270, shape: 'round', role: 'guest', num: 3, seats: 10, stoves: 2 });
    eq(d.items[1], { id: s.id, type: 'stage', x: 10, y: 10, w: 2, h: 1, rot: 5, pub: false, color: '#AbCdEf' });
    const bg = await check(ctx, layout([], { bg: { path: 'bg/a.png', x: -1, y: 2, w: 30, h: 20, extra: 1 } }));
    eq(bg.bg, { path: 'bg/a.png', x: -1, y: 2, w: 30, h: 20, opacity: 1, locked: false });
  });

  test('บันทึกผัง: rev ไม่ตรง = ข้อความชนกัน / สำเร็จ = rev + 1 และ updated_at ของงานไม่ขยับ', async (ctx, st) => {
    const { event, t, rev } = await seedEvent(st.u.sstaff);
    const e0 = await reloadEvent(st.u.sstaff, event.id);
    const doc = { ...e0.layout, items: [...e0.layout.items, table({ prefix: 'B', num: 1 })] };
    await expectErr(() => st.u.sstaff.rpc('seat_save_layout', { p_id: event.id, p_layout: doc, p_rev: rev - 1 }),
      'ผังนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดผังล่าสุดก่อนบันทึก');
    const r = await st.u.sstaff.rpc('seat_save_layout', { p_id: event.id, p_layout: doc, p_rev: rev });
    eq([r.rev, r.unassigned], [rev + 1, 0]);
    const e1 = await reloadEvent(st.u.sstaff, event.id);
    eq(e1.updated_at, e0.updated_at, 'บันทึกผังไม่ขยับ updated_at');
    eq(e1.layout_rev, rev + 1);
    ok(e1.layout_saved_at > e0.layout_saved_at, 'layout_saved_at ขยับ');
    eq(e1.layout.items.length, 9);
    // แก้ข้อมูลงานไม่ขยับ layout_rev
    const e2 = await st.u.sstaff.rpc('seat_update_event', { p: { id: event.id, updated_at: e1.updated_at, welcome_text: 'ยินดีต้อนรับ' } });
    eq([e2.layout_rev, e2.layout_saved_at], [e1.layout_rev, e1.layout_saved_at]);
    ok(e2.updated_at > e1.updated_at, 'แก้ข้อมูลงาน = updated_at ขยับ');
    // แก้ข้อมูลงานด้วย updated_at เก่า = ชนกัน
    await expectErr(() => st.u.sstaff.rpc('seat_update_event', { p: { id: event.id, updated_at: e1.updated_at, note: 'x' } }),
      /ถูกแก้ไขจากเครื่องอื่น/);
    // ผังไม่ถูกต้องผ่าน RPC = error ไทย ไม่บันทึก
    await expectErr(() => st.u.sstaff.rpc('seat_save_layout', { p_id: event.id, p_layout: layout([table({ seats: 0 })]), p_rev: e2.layout_rev }),
      'จำนวนที่นั่งต้องเป็น 1–60');
    eq((await reloadEvent(st.u.sstaff, event.id)).layout_rev, e2.layout_rev);
    ok(t.a1.id, 'มีโต๊ะ');
  });

  test('ลบโต๊ะที่มีแขก: hint unassign_required:N → ยืนยัน = แขกหลุดโต๊ะ + ประวัติ', async (ctx, st) => {
    const { event, t } = await seedEvent(st.u.sstaff);
    const p1 = await party(st.u.sstaff, event.id, { name: 'หนึ่ง', table_id: t.a1.id });
    const p2 = await party(st.u.sstaff, event.id, { name: 'สอง', table_id: t.a1.id });
    const p3 = await party(st.u.sstaff, event.id, { name: 'สาม', table_id: t.a2.id });
    const e0 = await reloadEvent(st.u.sstaff, event.id);
    const doc = { ...e0.layout, items: e0.layout.items.filter((i) => i.id !== t.a1.id).map((i) => (i.id === t.a2.id ? { ...i, seats: 4 } : i)) };
    await expectErr(() => st.u.sstaff.rpc('seat_save_layout', { p_id: event.id, p_layout: doc, p_rev: e0.layout_rev }),
      'มีแขก 2 กลุ่มนั่งโต๊ะที่ถูกลบ', { hint: 'unassign_required:2' });
    eq((await reloadEvent(st.u.sstaff, event.id)).layout_rev, e0.layout_rev, 'ยังไม่บันทึก');
    const r = await st.u.sstaff.rpc('seat_save_layout', { p_id: event.id, p_layout: doc, p_rev: e0.layout_rev, p_unassign_removed: true });
    eq(r.unassigned, 2);
    const b = await st.u.sstaff.rpc('seat_get_event', { p_id: event.id });
    const byId = Object.fromEntries(b.parties.map((p) => [p.id, p.table_id]));
    eq([byId[p1.id], byId[p2.id], byId[p3.id]], [null, null, t.a2.id]);
    const log = await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'layout_save'`, [event.id]);
    eq(log.detail, { unassigned: 2, removed_tables: [t.a1.id] });
  });

  test('ใช้ผังต้นแบบ: โต๊ะรหัสเดียวกัน = แขกยังนั่งโต๊ะเดิม / โต๊ะที่ไม่มีในต้นแบบต้องยืนยัน', async (ctx, st) => {
    const { event, t } = await seedEvent(st.u.sstaff);
    const keep = await party(st.u.sstaff, event.id, { name: 'อยู่ต่อ', table_id: t.a1.id });
    const lose = await party(st.u.sstaff, event.id, { name: 'หลุด', table_id: t.a2.id });
    const v = await st.u.smgr.rpc('seat_save_venue', {
      p: { client_id: uuid(), name: 'ห้องจัดเลี้ยง', layout: layout([{ ...t.a1, seats: 12, x: 20 }, item('stage')]) },
    });
    const e0 = await reloadEvent(st.u.sstaff, event.id);
    await expectErr(() => st.u.sstaff.rpc('seat_apply_venue', { p_id: event.id, p_venue_id: v.id, p_rev: e0.layout_rev }),
      'มีแขก 1 กลุ่มนั่งโต๊ะที่ถูกลบ', { hint: 'unassign_required:1' });
    const r = await st.u.sstaff.rpc('seat_apply_venue', { p_id: event.id, p_venue_id: v.id, p_rev: e0.layout_rev, p_unassign_removed: true });
    eq(r.unassigned, 1);
    const b = await st.u.sstaff.rpc('seat_get_event', { p_id: event.id });
    eq(b.event.layout, v.layout);
    eq(b.parties.find((p) => p.id === keep.id).table_id, t.a1.id);
    eq(b.parties.find((p) => p.id === lose.id).table_id, null);
    eq(b.event.updated_at, e0.updated_at, 'ใช้ผังต้นแบบไม่ขยับ updated_at');
    const log = await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'layout_apply_venue'`, [event.id]);
    eq([log.detail.venue_id, log.detail.unassigned], [v.id, 1]);
  });

  test('ผังต้นแบบแยกจากงาน: แก้ผังตั้งต้นหลังสร้างงาน ผังของงานไม่เปลี่ยน', async (ctx, st) => {
    const seed = await st.u.sstaff.rpc('seat_get_venue', { p_id: SEED_VENUE_ID });
    const ev = await st.u.sstaff.rpc('seat_create_event', {
      p: { client_id: uuid(), name1: 'มิว', name2: 'เจ', event_date: '2099-03-03', venue_id: SEED_VENUE_ID },
    });
    eq([ev.venue_id, ev.venue_name, ev.venue_address, ev.map_url], [SEED_VENUE_ID, seed.name, seed.address, seed.map_url]);
    eq(ev.layout, seed.layout);
    await st.u.smgr.rpc('seat_save_venue', { p: { id: SEED_VENUE_ID, updated_at: seed.updated_at, layout: layout([item('stage')]) } });
    eq((await reloadEvent(st.u.sstaff, ev.id)).layout, seed.layout);
    // พนักงานแก้ผังต้นแบบไม่ได้
    await expectErr(() => st.u.sstaff.rpc('seat_save_venue', { p: { client_id: uuid(), name: 'x' } }),
      'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น', { code: '42501' });
    // แก้ผังต้นแบบด้วย updated_at เก่า = ชนกัน
    await expectErr(() => st.u.smgr.rpc('seat_save_venue', { p: { id: SEED_VENUE_ID, updated_at: seed.updated_at, name: 'x' } }),
      /ถูกแก้ไขจากเครื่องอื่น/);
  });

  test('เก็บผังของงานเป็นผังต้นแบบ: สร้างใหม่ / ทับของเดิม (กันชนด้วย updated_at)', async (ctx, st) => {
    const { event } = await seedEvent(st.u.sstaff);
    const e = await reloadEvent(st.u.sstaff, event.id);
    const v1 = await st.u.smgr.rpc('seat_save_venue_from_event', { p_event_id: event.id, p_name: 'ผังจากงานปลา' });
    eq([v1.name, v1.tables, v1.seats, v1.is_seed], ['ผังจากงานปลา', 3, 20, false]);
    eq(v1.layout, e.layout);
    await expectErr(() => st.u.smgr.rpc('seat_save_venue_from_event', { p_event_id: event.id, p_name: ' ' }), 'กรุณาใส่ชื่อผังสถานที่');
    const target = await st.u.smgr.rpc('seat_save_venue', { p: { client_id: uuid(), name: 'ผังเก่า' } });
    eq([target.tables, target.layout.room], [0, { w: 30, d: 20 }]);
    await expectErr(() => st.u.smgr.rpc('seat_save_venue_from_event', {
      p_event_id: event.id, p_name: null, p_venue_id: target.id, p_venue_updated_at: '2000-01-01T00:00:00Z' }), /ถูกแก้ไขจากเครื่องอื่น/);
    const v2 = await st.u.smgr.rpc('seat_save_venue_from_event', {
      p_event_id: event.id, p_name: null, p_venue_id: target.id, p_venue_updated_at: target.updated_at });
    eq([v2.id, v2.name, v2.tables], [target.id, 'ผังเก่า', 3]);
    await expectErr(() => st.u.sstaff.rpc('seat_save_venue_from_event', { p_event_id: event.id, p_name: 'x' }),
      'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น');
  });

  test('ผังต้นแบบ: สร้างซ้ำด้วย client_id เดิม = รายการเดิม, เก็บถาวร/ลบ (ต้องมีเหตุผล)', async (ctx, st) => {
    const cid = uuid();
    const a = await st.u.smgr.rpc('seat_save_venue', { p: { client_id: cid, name: 'ห้อง A', map_url: 'https://maps.example/a' } });
    const b = await st.u.smgr.rpc('seat_save_venue', { p: { client_id: cid, name: 'ห้อง A' } });
    eq([a.already_saved, b.already_saved, b.id], [false, true, a.id]);
    await expectErr(() => st.u.smgr.rpc('seat_save_venue', { p: { client_id: uuid(), name: 'x', map_url: 'javascript:alert(1)' } }),
      'ลิงก์แผนที่ต้องขึ้นต้นด้วย https://');
    const arch = await st.u.smgr.rpc('seat_set_venue_archived', { p_id: a.id, p_archived: true });
    eq(arch.archived, true);
    ok(!(await st.u.sstaff.rpc('seat_list_venues')).some((v) => v.id === a.id), 'เก็บถาวรแล้วไม่อยู่ในรายการปกติ');
    ok((await st.u.sstaff.rpc('seat_list_venues', { p_include_archived: true })).some((v) => v.id === a.id), 'อยู่ในรายการรวมเก็บถาวร');
    await expectErr(() => st.u.smgr.rpc('seat_delete_venue', { p_id: a.id, p_reason: ' ' }), 'กรุณาระบุเหตุผลที่ลบ');
    eq(await st.u.smgr.rpc('seat_delete_venue', { p_id: a.id, p_reason: 'ไม่ใช้แล้ว' }), { deleted: true });
    await expectErr(() => st.u.sstaff.rpc('seat_get_venue', { p_id: a.id }), 'ไม่พบผังสถานที่นี้');
  });
}
