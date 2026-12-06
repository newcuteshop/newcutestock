// ผังงานแต่ง หน้างาน: เช็คอินกดซ้ำ/สองเครื่องไม่นับซ้ำ, แก้จำนวน (p_update), ยกเลิกเช็คอินต้องมีเหตุผล, แขกไม่มีชื่อ (walk-in),
// แขกงานอื่น, งานเก็บถาวร/ลบข้อมูลแล้ว, ตัวเลขรวม = ผลรวมรายชื่อ
import { eq, ok, expectErr, uuid } from '../run.mjs';
import { makeUsers, seedEvent, party, bkkToday, addDays } from './lib/seat.js';

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  const s = await seedEvent(st.u.sstaff);
  st.ev = s.event;
  st.t = s.t;
  st.other = (await seedEvent(st.u.sstaff, { name1: 'อีก', name2: 'งาน' })).event;
}

const checkin = (u, ev, p, a, k, desk = 'โต๊ะ 1', upd = false) =>
  u.rpc('seat_checkin', { p_event_id: ev, p_party_id: p, p_adults: a, p_kids: k, p_desk: desk, p_update: upd });

export function register(test) {
  test('เช็คอิน: ครั้งแรกบันทึก / ครั้งที่สอง (อีกเครื่อง) = already ไม่เปลี่ยนจำนวน / p_update = แก้จำนวน + ประวัติ', async (ctx, st) => {
    const p = await party(st.u.sstaff, st.ev.id, { name: 'สมปอง', adults: 3, kids: 1, table_id: st.t.a1.id });
    const desk2 = await ctx.makeUser({ name: 'โต๊ะลงทะเบียน 2', perms: { seating: true } });
    const r1 = await checkin(st.u.sstaff, st.ev.id, p.id, 2, 1, 'หน้าประตู');
    eq([r1.already, r1.party.arrived_adults, r1.party.arrived_kids, r1.party.checkin_desk, r1.party.checked_in_by_name],
      [false, 2, 1, 'หน้าประตู', 'พนักงานผังงาน']);
    ok(r1.party.checked_in_at, 'เวลาเช็คอิน');
    const r2 = await checkin(desk2, st.ev.id, p.id, 5, 0, 'โต๊ะ 2');
    eq([r2.already, r2.party.arrived_adults, r2.party.arrived_kids, r2.party.checkin_desk, r2.party.checked_in_at],
      [true, 2, 1, 'หน้าประตู', r1.party.checked_in_at]);
    const r3 = await checkin(desk2, st.ev.id, p.id, 4, 0, null, true);
    eq([r3.already, r3.party.arrived_adults, r3.party.arrived_kids, r3.party.checked_in_at, r3.party.checkin_desk],
      [false, 4, 0, r1.party.checked_in_at, 'หน้าประตู']);
    const logs = await ctx.pg.all(`select action, detail, actor_name from public.seat_logs where party_id = $1 and action like 'checkin%' order by id`, [p.id]);
    eq(logs.map((l) => l.action), ['checkin', 'checkin_update']);
    eq([logs[1].detail.from, logs[1].detail.to, logs[1].actor_name], [{ adults: 2, kids: 1 }, { adults: 4, kids: 0 }, 'โต๊ะลงทะเบียน 2']);
    // ตรวจจำนวน
    for (const [a, k, msg] of [[0, 0, 'จำนวนคนที่มาต้องอย่างน้อย 1 คน'], [-1, 2, 'จำนวนผู้ใหญ่/เด็กต้องเป็น 0–99'], [100, 0, '0–99'], [null, 1, '0–99']]) {
      const q = await party(st.u.sstaff, st.ev.id, { name: 'ตรวจจำนวน' });
      await expectErr(() => checkin(st.u.sstaff, st.ev.id, q.id, a, k), msg);
      await st.u.sstaff.rpc('seat_delete_parties', { p_event_id: st.ev.id, p_ids: `{${q.id}}`, p_reason: 'ล้างทดสอบ' });
    }
    await expectErr(() => checkin(st.u.sstaff, st.ev.id, uuid(), 1, 0), 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)');
  });

  test('ยกเลิกเช็คอิน: ต้องมีเหตุผล / ล้างข้อมูลเช็คอิน + ประวัติ / เช็คอินใหม่ได้', async (ctx, st) => {
    const p = await party(st.u.sstaff, st.ev.id, { name: 'กดผิด' });
    await checkin(st.u.sstaff, st.ev.id, p.id, 1, 0);
    await expectErr(() => st.u.sstaff.rpc('seat_undo_checkin', { p_event_id: st.ev.id, p_party_id: p.id, p_reason: '' }), 'กรุณาระบุเหตุผลที่ยกเลิกเช็คอิน');
    const r = await st.u.sstaff.rpc('seat_undo_checkin', { p_event_id: st.ev.id, p_party_id: p.id, p_reason: 'กดผิดคน' });
    eq([r.checked_in_at, r.arrived_adults, r.arrived_kids, r.checkin_desk, r.checked_in_by_name], [null, null, null, null, null]);
    eq((await ctx.pg.one(`select detail->>'reason' as r from public.seat_logs where party_id = $1 and action = 'checkin_undo'`, [p.id])).r, 'กดผิดคน');
    eq((await checkin(st.u.sstaff, st.ev.id, p.id, 1, 0)).already, false);
  });

  test('แขกไม่มีชื่อ (walk-in): เพิ่ม + ตอบมา + เช็คอิน + นั่งโต๊ะในครั้งเดียว / client_id เดิม = รายการเดิม', async (ctx, st) => {
    const cid = uuid();
    const body = { client_id: cid, name: 'เพื่อนเจ้าบ่าว', nickname: 'บิ๊ก', side: 'groom', adults: 2, kids: 1, table_id: st.t.a2.id, desk: 'หน้าประตู', note: 'มาเพิ่ม' };
    const r = await st.u.sstaff.rpc('seat_walkin', { p_event_id: st.ev.id, p: body });
    eq([r.already_saved, r.source, r.rsvp, r.rsvp_adults, r.rsvp_kids, r.arrived_adults, r.arrived_kids, r.table_id, r.checkin_desk, r.side],
      [false, 'walkin', 'yes', 2, 1, 2, 1, st.t.a2.id, 'หน้าประตู', 'groom']);
    ok(r.checked_in_at && r.checked_in_by_name === 'พนักงานผังงาน', 'เช็คอินแล้ว');
    const again = await st.u.sstaff.rpc('seat_walkin', { p_event_id: st.ev.id, p: { ...body, name: 'ชื่ออื่น' } });
    eq([again.already_saved, again.id, again.name], [true, r.id, 'เพื่อนเจ้าบ่าว']);
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_parties where client_id = $1`, [cid])).n, 1);
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_logs where party_id = $1 and action = 'walkin'`, [r.id])).n, 1);
    await expectErr(() => st.u.sstaff.rpc('seat_walkin', { p_event_id: st.ev.id, p: { client_id: uuid(), name: 'ไม่มีคน', adults: 0, kids: 0 } }),
      'จำนวนคนที่มาต้องอย่างน้อย 1 คน');
    await expectErr(() => st.u.sstaff.rpc('seat_walkin', { p_event_id: st.ev.id, p: { name: 'ไม่มีรหัส' } }), 'ข้อมูลที่ส่งมาไม่ถูกต้อง');
    await expectErr(() => st.u.sstaff.rpc('seat_walkin', { p_event_id: st.ev.id, p: { client_id: uuid(), name: 'โต๊ะผิด', table_id: uuid() } }), 'ไม่พบโต๊ะนี้ในผัง');
    // client_id เดิมแต่ส่งมางานอื่น = ไม่ถูกต้อง (ไม่คืนแขกข้ามงาน)
    await expectErr(() => st.u.sstaff.rpc('seat_walkin', { p_event_id: st.other.id, p: body }), 'ข้อมูลที่ส่งมาไม่ถูกต้อง');
  });

  test('แขกของงานอื่น: เช็คอิน/ยกเลิก ด้วยรหัสงานนี้ไม่ได้', async (ctx, st) => {
    const o = await party(st.u.sstaff, st.other.id, { name: 'คนงานอื่น' });
    await expectErr(() => checkin(st.u.sstaff, st.ev.id, o.id, 1, 0), 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)');
    await expectErr(() => st.u.sstaff.rpc('seat_undo_checkin', { p_event_id: st.ev.id, p_party_id: o.id, p_reason: 'ทดสอบ' }), 'ไม่พบแขกรายนี้');
    eq((await ctx.pg.one(`select checked_in_at from public.seat_parties where id = $1`, [o.id])).checked_in_at, null);
  });

  test('งานเก็บถาวร / ลบข้อมูลส่วนตัวแล้ว: เช็คอิน/walk-in/จัดโต๊ะ/ยกเลิก ไม่ได้', async (ctx, st) => {
    const today = await bkkToday(ctx);
    const a = await seedEvent(st.u.sstaff, { name1: 'ถาวร', name2: 'งาน' });
    const pa = await party(st.u.sstaff, a.event.id, { name: 'แขกถาวร' });
    await st.u.smgr.rpc('seat_set_event_archived', { p_id: a.event.id, p_archived: true });
    const archived = 'งานนี้ถูกเก็บถาวรแล้ว — เปิดกลับก่อนแก้ไข';
    await expectErr(() => checkin(st.u.sstaff, a.event.id, pa.id, 1, 0), archived);
    await expectErr(() => st.u.sstaff.rpc('seat_walkin', { p_event_id: a.event.id, p: { client_id: uuid(), name: 'x' } }), archived);
    await expectErr(() => st.u.sstaff.rpc('seat_assign', { p_event_id: a.event.id, p_moves: [{ party_id: pa.id, table_id: a.t.a1.id }] }), archived);
    await expectErr(() => st.u.sstaff.rpc('seat_save_layout', { p_id: a.event.id, p_layout: a.event.layout, p_rev: a.rev }), archived);
    await st.u.smgr.rpc('seat_set_event_archived', { p_id: a.event.id, p_archived: false });
    eq((await checkin(st.u.sstaff, a.event.id, pa.id, 1, 0)).already, false, 'เปิดกลับแล้วใช้ได้');

    const g = await seedEvent(st.u.sstaff, { name1: 'ลบ', name2: 'แล้ว', event_date: addDays(today, -2) });
    const pg = await party(st.u.sstaff, g.event.id, { name: 'แขกลบ' });
    await checkin(st.u.sstaff, g.event.id, pg.id, 1, 0);
    await st.u.smgr.rpc('seat_purge_event_personal', { p_id: g.event.id, p_reason: 'ครบกำหนด' });
    const purged = 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว แก้ไขไม่ได้';
    await expectErr(() => checkin(st.u.sstaff, g.event.id, pg.id, 2, 0, null, true), purged);
    await expectErr(() => st.u.sstaff.rpc('seat_undo_checkin', { p_event_id: g.event.id, p_party_id: pg.id, p_reason: 'ทดสอบ' }), purged);
    await expectErr(() => st.u.sstaff.rpc('seat_walkin', { p_event_id: g.event.id, p: { client_id: uuid(), name: 'x' } }), purged);
    await expectErr(() => st.u.sstaff.rpc('seat_assign', { p_event_id: g.event.id, p_moves: [{ party_id: pg.id, table_id: g.t.a1.id }] }), purged);
    await expectErr(() => st.u.sstaff.rpc('seat_rotate_party_token', { p_party_id: pg.id }), purged);
  });

  test('ตัวเลขหน้างาน: คนที่มาแล้วในรายการงาน = ผลรวมจำนวนที่มาจริงของทุกแขกที่เช็คอิน', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'นับ', name2: 'คน' });
    const ps = [];
    for (let i = 0; i < 6; i++) ps.push(await party(st.u.sstaff, s.event.id, { name: 'นับ ' + i, adults: 2, kids: i % 2 }));
    await checkin(st.u.sstaff, s.event.id, ps[0].id, 2, 1);
    await checkin(st.u.sstaff, s.event.id, ps[1].id, 3, 0);
    await checkin(st.u.sstaff, s.event.id, ps[1].id, 9, 9);            // กดซ้ำ ไม่นับ
    await checkin(st.u.sstaff, s.event.id, ps[2].id, 1, 0);
    await st.u.sstaff.rpc('seat_undo_checkin', { p_event_id: s.event.id, p_party_id: ps[2].id, p_reason: 'ผิดคน' });
    await st.u.sstaff.rpc('seat_walkin', { p_event_id: s.event.id, p: { client_id: uuid(), name: 'วอล์กอิน', adults: 1, kids: 2 } });
    const b = await st.u.sstaff.rpc('seat_get_event', { p_id: s.event.id });
    const sum = b.parties.filter((p) => p.checked_in_at).reduce((a, p) => a + p.arrived_adults + p.arrived_kids, 0);
    eq(sum, 9);
    const row = (await st.u.sstaff.rpc('seat_list_events')).find((x) => x.id === s.event.id);
    eq([row.checked_in_people, row.parties], [9, 7]);
  });
}
