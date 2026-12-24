// supabase-fix-36 (24/12/2569) — บอส: "ให้ลิงก์ข้อมูล b.oncloud มาที่ตารางงานอัตโนมัติ ตอนที่ลูกค้ายืนยันและจ่ายมัดจำแล้ว"
//   ขึ้น/หาย ตามสถานะและเงินจริงทุกแบบ: ยืนยัน · มัดจำทีหลัง · คืนเงิน/ยกเลิกรับเงิน · มัดจำ 0 · เลื่อน/กลับมา · ยกเลิก · ถ่ายเสร็จ · ปิดงาน
//   วัน/เวลา/สถานที่/หลายคิว/ลบคิว เปลี่ยนตามทันที · ติ๊กเสร็จไม่ถอยไป b.oncloud · ไม่มียอดเงิน เบอร์โทร ผู้ติดต่อ โน้ตภายใน
//   ใครเห็น: คนที่มีสิทธิ์ b.oncloud และคนที่ใช้ตารางร่วมกับคนนั้นเท่านั้น · โทเคน/widget เหมือนกัน · ข้อมูล b.oncloud และงานเดิมไม่เปลี่ยน
// ชื่อทั้งหมดในไฟล์นี้แต่งขึ้น
import { createDb, loadSqlFile, eq, ok, expectErr, uuid } from '../run.mjs';
import { FIX27, FIX34, NOT_FOUND, NO_PERM, allOk, bulk, call, checkRows, list, newUser, save, search, sqlText, titles } from './120-agenda.mjs';
import { addDays, bkkToday, create, makeUsers, pay, payload, seed } from './lib/wed.js';

const FIX35 = 'supabase-fix-35-agenda-team.sql';
const FIX36 = 'supabase-fix-36-agenda-wedding.sql';
const add = (s, who) => call(s, 'agd_team_add', { p_user: who.uid });
const tick = (s, id, on, extra = {}) => call(s, 'agd_done', { p_id: id, p_done: on, ...extra });
const wedOnly = (jobs) => jobs.filter((j) => j.wed);

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.d = await seed(ctx, st.u);
  st.today = await bkkToday(ctx);
  st.boss = await newUser(ctx, {}, 'admin', 'บอสสมมุติ');
  st.mate = await newUser(ctx, { agenda: true }, 'staff', 'แฟนสมมุติ');
  st.alone = await newUser(ctx, { agenda: true }, 'staff', 'พนักงานสมมุติ');
  await add(st.boss, st.mate);
}

// แต่ละข้อใช้ช่วงวันของตัวเอง
let slot = 0;
const nextDay = (st) => addDays(st.today, 200 + 20 * (slot += 1));
const around = (day) => [addDays(day, -3), addDays(day, 16)];
const see = async (s, day, extra = {}) => wedOnly(await list(s, ...around(day), extra));
const staff = (st, fn, args) => st.u.staff.rpc(fn, args);
/** งานที่ยืนยันและจ่ายมัดจำครบแล้ว */
async function booked(st, day, over = {}) {
  const b = await create(st.u.staff, payload(st.d, day, { status: 'confirmed', force: true, ...over }));
  return (await pay(st.u.staff, b.id, Number(b.money.deposit_required))).booking;
}
/** เวลา (ไทย) ที่กดถ่ายเสร็จใน b.oncloud */
const shotAt = (ctx, id, d, t) => ctx.pg.query(`update public.wed_bookings set shot_at = ($2 || ' ' || $3)::timestamp at time zone 'Asia/Bangkok' where id = $1`, [id, d, t]);
const fresh = (st, id) => staff(st, 'wed_get_booking', { p_booking_id: id });
async function edit(st, id, sessions, over = {}) {
  const b = await fresh(st, id);
  return staff(st, 'wed_update_booking', { p_booking_id: id, p_updated_at: b.updated_at, p_payload: { sessions, ...over } });
}
/** เปลี่ยนราคา/มัดจำของงานที่ยืนยันแล้ว (คิวเดิม) */
async function reprice(st, id, change) {
  const b = await fresh(st, id);
  return st.u.mgr.rpc('wed_update_booking', { p_booking_id: id, p_updated_at: b.updated_at, p_payload: change });
}
const WED_TABLES = async (ctx) => (await ctx.pg.all(`select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
   and (relname like 'wed\\_%' or relname in ('agd_jobs', 'agd_team')) order by 1`)).map((r) => r.n);
const snapshot = async (ctx) => {
  const out = {};
  for (const t of await WED_TABLES(ctx)) out[t] = (await ctx.pg.one(`select coalesce(md5(string_agg(x.j, '|' order by x.j)), '') as h, count(*)::int as n from (select to_jsonb(t)::text as j from public.${t} t) x`));
  return out;
};
const wedFns = (ctx) => ctx.pg.all(`select p.oid::regprocedure::text as f, md5(pg_get_functiondef(p.oid)) as h, p.proacl::text as a from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname not in ('agd_list', 'agd_search', 'agd_done') and p.proname not like 'agw\\_%' order by 1`);

export function register(test) {
  // ----- ติดตั้ง -----
  test('ไฟล์ SQL สั้นกว่า 16,000 ไบต์ ; ตารางตรวจผล 5 แถวถูกต้อง', async (ctx) => {
    const size = Buffer.byteLength(await sqlText(FIX36), 'utf8');
    ok(size < 16000, `ไฟล์ยาว ${size} ไบต์`);
    const res = ctx.loadResults[FIX36];
    eq(Object.keys(res.at(-1).rows[0]), ['ลำดับ', 'รายการ', 'ผล']);
    eq(checkRows(res).map(([n]) => n), [1, 2, 3, 4, 5]);
    ok(allOk(checkRows(res)), JSON.stringify(res.at(-1).rows));
  });

  test('ติดตั้งทับระบบที่มีงานอยู่แล้ว: ข้อมูล b.oncloud/ตารางงานและฟังก์ชันอื่นไม่เปลี่ยน ; งานที่ยืนยัน+มัดจำแล้วขึ้นทันที ; รันซ้ำ/CRLF/รัน fix-34,35,27 ซ้ำ', async () => {
    const c = await createDb({ upTo: FIX35 });
    try {
      const st = {};
      await setup(c, st);
      const day = nextDay(st);
      await save(st.boss, { title: 'งานพิมพ์เอง', start: '09:00' }, [day]);
      const b = await booked(st, day);
      const owing = await create(st.u.staff, payload(st.d, day, { status: 'confirmed', force: true, couple_names: 'คู่ยังไม่จ่าย' }));
      // จ่ายครบแล้วกดยืนยัน แล้วขายบริการเพิ่มก่อนติดตั้งไฟล์นี้ (มัดจำที่ต้องจ่ายสูงกว่าที่จ่ายไว้แล้ว)
      const grown = await create(st.u.staff, payload(st.d, addDays(day, 1), { couple_names: 'คู่เพิ่มบริการ' }));
      await pay(st.u.staff, grown.id, Number(grown.money.deposit_required));
      await staff(st, 'wed_confirm', { p_booking_id: grown.id });
      await reprice(st, grown.id, { travel_fee: 9000 });
      eq((await fresh(st, grown.id)).money.deposit_met, false, 'b.oncloud บอกว่ามัดจำไม่ครบแล้ว');
      const before = [await snapshot(c), await wedFns(c)];
      eq(titles(await list(st.boss, ...around(day))), ['งานพิมพ์เอง'], 'ก่อนติดตั้ง');
      const res = await loadSqlFile(c, FIX36);
      ok(allOk(checkRows(res)), JSON.stringify(checkRows(res)));
      const last = res.at(-1).rows[4]['รายการ'];
      ok(last.includes('แล้ว 2 คิว') && last.endsWith(`ยังไม่ขึ้น: ${owing.booking_no}`), last);
      eq([await snapshot(c), await wedFns(c)], before, 'ไม่แตะของเดิม');
      eq(titles(await list(st.boss, ...around(day))), ['งานพิมพ์เอง', 'คุณมิว & คุณเจ · งานเลี้ยง', 'คู่เพิ่มบริการ · งานเลี้ยง']);
      const id = b.sessions[0].id;
      await tick(st.boss, id, true);
      const shown = await list(st.boss, ...around(day));
      for (let i = 0; i < 2; i += 1) ok(allOk(checkRows(await loadSqlFile(c, FIX36))), `รันซ้ำ ${i + 1}`);
      ok(allOk(checkRows(await c.db.exec((await sqlText(FIX36)).replace(/\n/g, '\r\n')))), 'CRLF');
      eq(await list(st.boss, ...around(day)), shown, 'รันซ้ำแล้วติ๊กไม่หาย');

      ok(allOk(checkRows(await loadSqlFile(c, FIX27))), 'fix-27');
      for (const t of ['agw_done', 'agw_paid']) await expectErr(st.boss.query(`select * from public.${t}`), 'permission denied', { code: '42501' });
      await loadSqlFile(c, FIX34);
      ok(allOk(checkRows(await loadSqlFile(c, FIX35))), 'fix-35 หลัง fix-36: ตารางตรวจผลยังถูกต้อง');
      eq(titles(await list(st.boss, ...around(day))), ['งานพิมพ์เอง'], 'รัน fix-35 ซ้ำ = งาน b.oncloud หายชั่วคราวจนรัน fix-36 ตาม');
      ok(allOk(checkRows(await loadSqlFile(c, FIX36))), 'fix-36 ตาม');
      eq(await list(st.boss, ...around(day)), shown, 'กลับมาครบ');
    } finally { await c.db.close(); }
  });

  test('ยังไม่รัน fix-35: หยุดด้วยข้อความไทย ไม่สร้างอะไร', async () => {
    const c = await createDb({ upTo: FIX34 });
    try {
      await expectErr(loadSqlFile(c, FIX36), 'supabase-fix-35-agenda-team.sql ก่อน');
      eq(await c.pg.one(`select to_regclass('public.agw_done')::text as t, (select count(*)::int from pg_proc where proname like 'agw\\_%') as f`), { t: null, f: 0 });
    } finally { await c.db.close(); }
  });

  test('สิทธิ์: ตาราง/ตัวดึงงานเรียกตรงไม่ได้ทุกบทบาท ; ไม่มีสิทธิ์ตารางงาน = ใช้ไม่ได้ แม้มีสิทธิ์ b.oncloud', async (ctx, st) => {
    for (const s of [ctx.anon, st.boss, st.mate]) {
      for (const q of ['agw_done', 'agw_paid'].flatMap((t) => [`select * from public.${t}`, `delete from public.${t}`])) await expectErr(s.query(q), 'permission denied', { code: '42501' });
    }
    for (const s of [ctx.anon, ctx.service, st.boss]) {
      await expectErr(s.query(`select public.agw_jobs($1, '2026-01-01', '2027-01-01')`, [st.boss.uid]), 'permission denied', { code: '42501' });
    }
    await expectErr(list(st.u.staff), NO_PERM);
    eq((await ctx.pg.all(`select proname from pg_proc where proname in ('agw_jobs', 'agd_list', 'agd_search', 'agd_done') and (not prosecdef or proconfig <> '{search_path=public}')`)).length, 0);
  });

  // ----- ขึ้นเมื่อไร -----
  test('สอบถาม/ล็อกคิว/ยืนยันแต่ยังไม่จ่าย = ไม่ขึ้น ; จ่ายไม่ครบมัดจำ = ไม่ขึ้น ; ครบ = ขึ้นทันที ; ยืนยันทีหลังจ่าย = ขึ้นตอนยืนยัน', async (ctx, st) => {
    const day = nextDay(st);
    const inq = await create(st.u.staff, payload(st.d, addDays(day, 1)));
    await create(st.u.staff, payload(st.d, day, { status: 'hold' }));
    const b = await create(st.u.staff, payload(st.d, day, { status: 'confirmed', force: true }));
    const dep = Number(b.money.deposit_required);
    ok(dep > 1, 'แพ็กเกจทดสอบมีมัดจำ');
    eq(await see(st.boss, day), []);
    await pay(st.u.staff, b.id, dep - 1);
    eq(await see(st.boss, day), [], 'ขาด 1 บาท');
    await pay(st.u.staff, b.id, 1);
    eq((await see(st.boss, day)).map((j) => j.id), [b.sessions[0].id], 'ครบมัดจำ');
    // จ่ายก่อนแล้วค่อยยืนยัน (ปุ่มยืนยันปกติ ไม่บังคับ)
    const paid = await pay(st.u.staff, inq.id, dep);
    ok(paid.booking.status !== 'confirmed', 'จ่ายแล้วไม่ยืนยันเอง');
    eq((await see(st.boss, day)).length, 1, 'จ่ายแล้วแต่ยังไม่ยืนยัน = ยังไม่ขึ้น');
    await staff(st, 'wed_confirm', { p_booking_id: inq.id });
    eq((await see(st.boss, day)).length, 2, 'ยืนยันแล้วขึ้น');
  });

  test('คืนเงิน/ยกเลิกรายการรับเงินจนไม่ครบมัดจำ = หายทันที ; กลับมาครบ = ขึ้นอีก ; งานไม่มีมัดจำ (0) = ขึ้นเมื่อยืนยัน', async (ctx, st) => {
    const day = nextDay(st);
    const b = await create(st.u.staff, payload(st.d, day, { status: 'confirmed', force: true }));
    const dep = Number(b.money.deposit_required);
    const p = await pay(st.u.staff, b.id, dep);
    const n = async () => (await see(st.boss, day)).length;
    eq(await n(), 1);
    const back = await pay(st.u.staff, b.id, 10, { kind: 'refund' });
    eq(await n(), 0, 'คืนเงิน');
    await staff(st, 'wed_void_payment', { p_payment_id: back.payment.id, p_reason: 'คืนผิด' });
    eq(await n(), 1, 'ยกเลิกการคืน');
    await staff(st, 'wed_void_payment', { p_payment_id: p.payment.id, p_reason: 'สลิปปลอม' });
    eq(await n(), 0, 'ยกเลิกรายการรับเงิน');
    const free = await create(st.u.staff, payload(st.d, day, { deposit_override: 0 }));
    eq(await n(), 0, 'มัดจำ 0 แต่ยังไม่ยืนยัน');
    await staff(st, 'wed_confirm', { p_booking_id: free.id });
    eq((await see(st.boss, day)).map((j) => j.id), [free.sessions[0].id], 'มัดจำ 0 ยืนยันแล้ว');
  });

  test('จ่ายมัดจำครบแล้ว ราคาขึ้นทีหลัง (บริการเสริม แพ็กเกจ ค่าเดินทาง ลดส่วนลด กำหนดมัดจำใหม่) = ยังอยู่ ; คืนเงิน/ยกเลิกรับเงินจนต่ำกว่าที่เคยครบ = หาย', async (ctx, st) => {
    const big = await st.u.mgr.rpc('wed_save_package', { p_package: { client_id: uuid(), name: 'แพ็กเกจใหญ่', price: 90000, hours: 12, crew_size: 4, deliverables: [] } });
    const n = async (day) => (await see(st.boss, day)).length;
    for (const [why, first, change] of [
      ['บริการเสริม', {}, { addons: [{ addon_id: st.d.addon.id, qty: 4 }] }],
      ['แพ็กเกจ', {}, { package_id: big.id }],
      ['ค่าเดินทาง', {}, { travel_fee: 5000 }],
      ['ส่วนลดลดลง', { discount: 10000 }, { discount: 0 }],
      ['กำหนดมัดจำใหม่', { deposit_override: 5000 }, { deposit_override: 8000 }],
    ]) {
      const day = nextDay(st);
      const b = await booked(st, day, first);
      const dep = Number(b.money.deposit_required);
      eq(await n(day), 1, why);
      await reprice(st, b.id, change);
      const m = (await fresh(st, b.id)).money;
      ok(m.deposit_met === false && Number(m.deposit_required) > dep, `${why}: มัดจำที่ต้องจ่ายสูงขึ้นจริง (${dep} → ${m.deposit_required})`);
      eq(await n(day), 1, `${why}: งานยังอยู่`);
      const back = await pay(st.u.staff, b.id, 10, { kind: 'refund' });
      eq(await n(day), 0, `${why}: คืนเงินจนต่ำกว่ามัดจำเดิม = หาย`);
      await staff(st, 'wed_void_payment', { p_payment_id: back.payment.id, p_reason: 'คืนผิด' });
      eq(await n(day), 1, `${why}: กลับมา`);
      await pay(st.u.staff, b.id, Number(m.deposit_required) - dep);
      eq([(await fresh(st, b.id)).money.deposit_met, await n(day)], [true, 1], `${why}: จ่ายส่วนเพิ่มครบ`);
      await staff(st, 'wed_postpone', { p_booking_id: b.id, p_reason: 'เลื่อน' });
      eq(await n(day), 0, `${why}: เลื่อนงานยังหายเหมือนเดิม`);
    }
    // ยืนยันแบบบังคับ ยังไม่จ่าย → ราคาขึ้น → จ่ายเท่ามัดจำเดิม = ยังไม่ครบ ไม่ขึ้น
    const day = nextDay(st);
    const f = await create(st.u.staff, payload(st.d, day, { status: 'confirmed', force: true }));
    await reprice(st, f.id, { travel_fee: 5000 });
    await pay(st.u.staff, f.id, Number(f.money.deposit_required));
    eq(await n(day), 0, 'ไม่เคยครบเลย');
    // งานไม่มีมัดจำ แล้วกำหนดมัดจำทีหลัง = รอจ่ายก่อน
    const z = await create(st.u.staff, payload(st.d, day, { deposit_override: 0 }));
    await staff(st, 'wed_confirm', { p_booking_id: z.id });
    eq(await n(day), 1, 'มัดจำ 0');
    await reprice(st, z.id, { deposit_override: 3000 });
    eq(await n(day), 0, 'มัดจำ 0 → 3,000 ยังไม่จ่าย');
  });

  test('ตารางของไฟล์นี้มีปัญหา ไม่ทำให้ b.oncloud รับเงิน/ยืนยันงานไม่ได้', async (ctx, st) => {
    const day = nextDay(st);
    await ctx.pg.query('alter table public.agw_paid rename to agw_paid_x');
    try {
      const b = await booked(st, day);
      eq([b.status, b.money.deposit_met], ['confirmed', true], 'บันทึกได้ตามปกติ');
    } finally { await ctx.pg.query('alter table public.agw_paid_x rename to agw_paid'); }
    eq((await see(st.boss, day)).length, 1);
  });

  test('เลื่อนงาน = หาย กลับมา = ขึ้นวันใหม่ ; ยกเลิก = หาย ; ถ่ายเสร็จ/ปิดงาน = ยังอยู่และขึ้นว่าเสร็จ', async (ctx, st) => {
    const day = nextDay(st);
    const b = await booked(st, day);
    await staff(st, 'wed_postpone', { p_booking_id: b.id, p_reason: 'ฤกษ์ใหม่' });
    eq(await see(st.boss, day), [], 'เลื่อน');
    await edit(st, b.id, [{ id: b.sessions[0].id, session_type: 'reception', date: null }]);
    eq(await see(st.boss, day), [], 'ยังไม่มีวัน');
    await edit(st, b.id, [{ id: b.sessions[0].id, session_type: 'reception', date: addDays(day, 5), start_time: '08:00' }]);
    await staff(st, 'wed_resume', { p_booking_id: b.id });
    const label = (await ctx.pg.one(`select public.wed_type_label('reception') as l`)).l;
    eq((await see(st.boss, day)).map((j) => [j.day, j.start, j.title]), [[addDays(day, 5), '08:00', `คุณมิว & คุณเจ · ${label}`]], 'กลับมาวันใหม่');
    await staff(st, 'wed_mark_shot', { p_booking_id: b.id, p_force: true });
    await shotAt(ctx, b.id, addDays(day, 6), '09:00');
    let [j] = await see(st.boss, day);
    eq([j.done, (await see(st.boss, day)).length], [true, 1], 'ถ่ายเสร็จ');
    await expectErr(tick(st.boss, j.id, false), 'เอาติ๊กออกที่นี่ไม่ได้');
    eq((await tick(st.boss, j.id, true)).done, true, 'ติ๊กซ้ำได้');
    for (const s of ['delivered', 'completed']) {
      await ctx.pg.query(`update public.wed_bookings set status = $2 where id = $1`, [b.id, s]);
      eq((await see(st.boss, day)).map((x) => x.done), [true], s);
    }
    const c = await booked(st, day);
    eq((await see(st.boss, day)).length, 2);
    await st.u.mgr.rpc('wed_cancel', { p_booking_id: c.id, p_reason: 'ลูกค้ายกเลิก' });
    [j] = await see(st.boss, day);
    eq([(await see(st.boss, day)).length, j.wed.booking], [1, b.id], 'ยกเลิก');
  });

  test('กดถ่ายเสร็จที่ b.oncloud ก่อนถึงวันงาน: งานต้องไม่ถูกขีดฆ่า ; ติ๊กเองและเอาออกได้ ; กดตั้งแต่วันงาน = เสร็จ', async (ctx, st) => {
    const day = nextDay(st);
    const b = await booked(st, day);
    const id = b.sessions[0].id;
    const done = async () => (await see(st.boss, day)).map((x) => x.done);
    await staff(st, 'wed_mark_shot', { p_booking_id: b.id, p_force: true });
    eq((await ctx.pg.one(`select status from public.wed_sessions where id = $1`, [id])).status, 'done');
    eq(await done(), [false], 'บังคับกดล่วงหน้า');
    eq([(await tick(st.mate, id, true)).done, await done(), (await tick(st.boss, id, false)).done, await done()], [true, [true], false, [false]], 'ติ๊กในตารางเอง');
    for (const s of ['delivered', 'completed']) {
      await ctx.pg.query(`update public.wed_bookings set status = $2 where id = $1`, [b.id, s]);
      eq(await done(), [false], s);
    }
    // ขอบวัน = เวลาไทย
    for (const [d, t, want] of [[addDays(day, -1), '23:59', false], [day, '00:01', true], [day, '23:59', true], [addDays(day, 30), '12:00', true]]) {
      await shotAt(ctx, b.id, d, t);
      eq(await done(), [want], `${d} ${t}`);
    }
    await tick(st.boss, id, true);
    await expectErr(tick(st.boss, id, false), 'เอาติ๊กออกที่นี่ไม่ได้');
    eq((await ctx.pg.one(`select count(*)::int as n from public.agw_done where session_id = $1`, [id])).n, 1, 'เอาออกไม่ได้ = ติ๊กเดิมยังอยู่');
    // ข้อมูลเก่าที่ไม่มีเวลากดถ่ายเสร็จ: ดูจากวันงาน
    await tick(st.boss, id, true);
    await ctx.pg.query(`delete from public.agw_done where session_id = $1`, [id]);
    await ctx.pg.query(`update public.wed_bookings set shot_at = null where id = $1`, [b.id]);
    eq(await done(), [false], 'ยังไม่ถึงวัน');
    await ctx.pg.query(`update public.wed_sessions set date = $2 where id = $1`, [id, st.today]);
    eq((await wedOnly(await list(st.boss, st.today, st.today)).filter((x) => x.id === id)).map((x) => x.done), [true], 'ถึงวันแล้ว');
    await ctx.pg.query(`update public.wed_sessions set date = $2 where id = $1`, [id, day]);
  });

  test('พรีเวดดิ้งถ่ายแล้วแต่วันแต่งยังไม่ถึง: เสร็จเฉพาะคิวที่ถึงวัน', async (ctx, st) => {
    const day = nextDay(st);
    const b = await booked(st, day);
    await edit(st, b.id, [{ id: b.sessions[0].id, session_type: 'prewedding', date: day }, { session_type: 'reception', date: addDays(day, 10) }]);
    await staff(st, 'wed_mark_shot', { p_booking_id: b.id, p_force: true });
    await shotAt(ctx, b.id, day, '18:00');
    eq((await see(st.boss, day)).map((x) => [x.day, x.done]), [[day, true], [addDays(day, 10), false]]);
  });

  // ----- เนื้อหา -----
  test('ข้อมูลครบ: เวลาทีมถึง วันเวลา สถานที่ แผนที่ รายละเอียด กำหนดการ ; ไม่มียอดเงิน เบอร์โทร ผู้ติดต่อ โน้ตภายใน', async (ctx, st) => {
    const day = nextDay(st);
    const b = await booked(st, day, {
      note: 'โน้ตภายในลับ', customer_note: 'ข้อความลูกค้าลับ',
      sessions: [{ session_type: 'ceremony', title: 'พิธีเช้า', date: day, start_time: '07:09', end_time: '11:30', call_time: '05:30', venue_name: 'บ้านสวนสมมุติ', venue_address: '99 ถนนสมมุติ', map_url: 'https://maps.app.goo.gl/abc',
        venue_contact: 'คุณนัท 0899999999', dress_code: 'โทนครีม', notes: 'เอาไฟไปด้วย', run_sheet: [{ time: '07:09', text: 'แห่ขันหมาก' }, { time: null, text: 'ถ่ายรวม' }], crew: [] }],
    });
    const [j] = await see(st.boss, day);
    eq(Object.keys(j).sort(), ['by', 'color', 'day', 'done', 'end', 'group', 'group_size', 'id', 'note', 'place', 'start', 'title', 'updated_at', 'wed']);
    eq({ ...j, updated_at: null, note: null }, {
      id: b.sessions[0].id, day, start: '05:30', end: '11:30', title: 'คุณมิว & คุณเจ · พิธีเช้า', place: 'บ้านสวนสมมุติ', note: null, color: 3, done: false,
      group: null, group_size: 1, updated_at: null, by: 'b.oncloud', wed: { booking: b.id, map: 'https://maps.app.goo.gl/abc' },
    });
    eq(j.note.split('\n'), ['ทีมถึง 05:30 เริ่มงาน 07:09', 'แพ็กเกจ แพ็กเกจเต็มวัน', `เลขที่งาน ${b.booking_no}`, 'ที่อยู่: 99 ถนนสมมุติ', 'การแต่งกาย: โทนครีม', 'หมายเหตุ: เอาไฟไปด้วย', 'กำหนดการ', '07:09 แห่ขันหมาก', 'ถ่ายรวม']);
    const all = JSON.stringify(j);
    for (const secret of ['0899999999', 'คุณนัท', '081-234-5678', 'มิว ใจดี', 'โน้ตภายในลับ', 'ข้อความลูกค้าลับ', '45000', '45,000', 'deposit', 'paid']) ok(!all.includes(secret), `หลุด: ${secret}`);
  });

  test('ข้อมูลน้อย: ไม่มีเวลา/สถานที่/ชื่อคิว ; มีแต่ที่อยู่ ; ชนิดงานทุกแบบมีชื่อไทย ; เวลาเริ่มอย่างเดียว', async (ctx, st) => {
    const day = nextDay(st);
    const b = await booked(st, day, { sessions: [
      { session_type: 'other', date: day, crew: [] },
      { session_type: 'reception', date: addDays(day, 1), start_time: '18:00', venue_address: '12 ซอยสมมุติ', crew: [] },
    ] });
    await ctx.pg.query(`insert into public.wed_sessions (booking_id, session_type, sort_order) values ($1, 'prewedding', 9)`, [b.id]);
    const jobs = await see(st.boss, day);
    eq(jobs.length, 2, 'คิวที่ยังไม่มีวันไม่ขึ้น');
    eq([jobs[0].title, jobs[0].start, jobs[0].end, jobs[0].place, jobs[0].wed.map], ['คุณมิว & คุณเจ · งานแต่ง', null, null, '', null]);
    eq(jobs[0].note, `แพ็กเกจ แพ็กเกจเต็มวัน\nเลขที่งาน ${b.booking_no}`);
    eq([jobs[1].start, jobs[1].end, jobs[1].place, jobs[1].note.includes('ทีมถึง')], ['18:00', null, '12 ซอยสมมุติ', false]);
    const types = await ctx.pg.all(`select t, public.wed_type_label(t) as l from unnest(regexp_split_to_array(
      (select substring(pg_get_constraintdef(oid) from 'ARRAY\\[(.*?)\\]') from pg_constraint where conrelid = 'public.wed_sessions'::regclass and pg_get_constraintdef(oid) like '%session_type%' limit 1), ',')) x(r),
      lateral (select btrim(split_part(btrim(x.r), '::', 1), '''') as t) y`);
    ok(types.length >= 3, 'ชนิดงาน');
    for (const x of types) {
      await ctx.pg.query(`update public.wed_sessions set session_type = $2 where id = $1`, [jobs[1].id, x.t]);
      const t = (await see(st.boss, day))[1].title;
      ok(/ · [฀-๿]/.test(t), `${x.t} → ${t}`);
    }
  });

  test('แก้ที่ b.oncloud เปลี่ยนตามทันที: วัน เวลา สถานที่ ชื่อคู่ ; เพิ่มคิว/ลบคิว/ยกเลิกคิว ; เรียงรวมกับงานที่พิมพ์เอง', async (ctx, st) => {
    const day = nextDay(st);
    const b = await booked(st, day);
    const s1 = b.sessions[0].id;
    await save(st.mate, { title: 'ธุระเช้า', start: '09:00' }, [day]);
    await save(st.mate, { title: 'ธุระค่ำ', start: '20:00' }, [day]);
    await save(st.mate, { title: 'ทั้งวัน' }, [day]);
    eq(titles(await list(st.boss, ...around(day))), ['ทั้งวัน', 'ธุระเช้า', 'คุณมิว & คุณเจ · งานเลี้ยง', 'ธุระค่ำ'], 'เรียงตามเวลา');
    await edit(st, b.id, [
      { id: s1, session_type: 'reception', title: 'งานเลี้ยง', date: day, start_time: '08:00', venue_name: 'ที่ใหม่' },
      { session_type: 'ceremony', title: 'พิธีสงฆ์', date: addDays(day, 1), start_time: '06:30', crew: [] },
    ], { couple_names: 'คู่ใหม่' });
    let jobs = await see(st.boss, day);
    eq(jobs.map((j) => [j.day, j.start, j.title, j.place]), [[day, '08:00', 'คู่ใหม่ · งานเลี้ยง', 'ที่ใหม่'], [addDays(day, 1), '06:30', 'คู่ใหม่ · พิธีสงฆ์', '']]);
    eq(jobs[0].id, s1, 'คิวเดิม id เดิม');
    eq((await list(st.boss, addDays(day, 1), addDays(day, 1))).map((j) => j.title), ['คู่ใหม่ · พิธีสงฆ์'], 'ช่วงวันเดียว');
    await edit(st, b.id, [{ id: jobs[1].id, session_type: 'ceremony', title: 'พิธีสงฆ์', date: addDays(day, 1) }]);
    eq((await see(st.boss, day)).map((j) => j.title), ['คู่ใหม่ · พิธีสงฆ์'], 'ลบคิวแรก');
    await ctx.pg.query(`update public.wed_sessions set status = 'cancelled' where id = $1`, [jobs[1].id]);
    eq(await see(st.boss, day), [], 'ยกเลิกคิว');
  });

  // ----- ติ๊กเสร็จ -----
  test('ติ๊กเสร็จ: เห็นทั้งกลุ่ม เอาออกได้ ไม่เปลี่ยนอะไรใน b.oncloud ; ย้ายวัน = ต้องติ๊กใหม่ ; แก้/ลบจากตารางงานไม่ได้', async (ctx, st) => {
    const day = nextDay(st);
    const b = await booked(st, day);
    const id = b.sessions[0].id;
    const before = await snapshot(ctx);
    const j = await tick(st.mate, id, true);
    eq([j.done, j.id, j.by], [true, id, 'b.oncloud']);
    eq(j, (await see(st.mate, day))[0], 'ผลของติ๊ก = รายการ');
    eq((await see(st.boss, day))[0].done, true, 'อีกคนเห็น');
    eq((await tick(st.boss, id, true)).done, true, 'ติ๊กซ้ำ');
    eq((await tick(st.boss, id, false)).done, false);
    eq([(await see(st.mate, day))[0].done, (await tick(st.boss, id, false)).done], [false, false], 'เอาออกซ้ำ');
    await tick(st.boss, id, true);
    for (const f of [
      () => call(st.boss, 'agd_delete', { p_id: id, p_scope: 'one' }),
      () => save(st.boss, { id, title: 'แอบแก้' }, [day]),
    ]) await expectErr(f(), NOT_FOUND);
    eq(await call(st.boss, 'agd_restore', { p_ids: [id] }), []);
    eq(await snapshot(ctx), before, 'b.oncloud และงานในตารางไม่เปลี่ยน');
    await edit(st, b.id, [{ id, session_type: 'reception', date: addDays(day, 2) }]);
    eq((await see(st.boss, day)).map((x) => [x.day, x.done]), [[addDays(day, 2), false]], 'ย้ายวัน = ยังไม่เสร็จ');
    await tick(st.boss, id, true);
    eq((await see(st.boss, day))[0].done, true);
    await edit(st, b.id, [{ id, session_type: 'reception', date: day }]);
    eq((await see(st.boss, day))[0].done, false, 'ย้ายกลับวันเดิม: ติ๊กล่าสุดเป็นของอีกวัน');
    // ลบคิวที่ติ๊กไว้ได้ตามปกติ (ไม่ผูก foreign key)
    await tick(st.boss, id, true);
    await edit(st, b.id, [{ session_type: 'ceremony', date: day, crew: [] }]);
    eq((await see(st.boss, day)).map((x) => x.done), [false]);
    await expectErr(tick(st.boss, id, true), NOT_FOUND);
  });

  test('ติ๊กพร้อมงานที่พิมพ์เอง: งานเดิมติ๊กได้เหมือนเดิม ; id มั่ว/ว่าง = ไม่พบ', async (ctx, st) => {
    const day = nextDay(st);
    const [j] = await save(st.boss, { title: 'พิมพ์เอง' }, [day]);
    eq([(await tick(st.mate, j.id, true)).done, (await tick(st.boss, j.id, false)).done], [true, false]);
    eq((await list(st.boss, day, day)).map((x) => [x.title, x.by, x.wed ?? null]), [['พิมพ์เอง', 'บอสสมมุติ', null]]);
    for (const id of [uuid(), null]) await expectErr(tick(st.boss, id, true), NOT_FOUND);
  });

  // ----- ใครเห็น -----
  test('ใครเห็น: มีสิทธิ์ b.oncloud เอง หรือใช้ตารางร่วมกับคนที่มี ; คนอื่นไม่เห็น ค้นไม่เจอ ติ๊กไม่ได้ ; ออกจากกลุ่ม/ถูกถอดสิทธิ์ = ไม่เห็นทันที', async (ctx, st) => {
    const day = nextDay(st);
    const b = await booked(st, day, { couple_names: 'คู่ลับเฉพาะ' });
    const id = b.sessions[0].id;
    const both = await newUser(ctx, { agenda: true, wedding: true }, 'staff', 'ช่างภาพสมมุติ');
    const mgr = await newUser(ctx, { agenda: true, wedding_manage: true }, 'staff', 'ผู้จัดการสมมุติ');
    const fake = await newUser(ctx, { agenda: true, wedding: false, wedding_manage: false, rental: true }, 'staff', 'ร้านอื่นสมมุติ');
    for (const s of [st.boss, both, mgr]) eq((await see(s, day))[0]?.wed.booking, b.id, 'มีสิทธิ์เอง = มีลิงก์ไปหน้างาน');
    const [m] = await see(st.mate, day);
    eq([m.id, m.wed.booking, m.title], [id, null, 'คู่ลับเฉพาะ · งานเลี้ยง'], 'ใช้ตารางร่วมกัน = เห็นงาน แต่ไม่มีลิงก์ไปหลังร้าน');
    for (const s of [st.alone, fake]) {
      eq([await see(s, day), await search(s, 'คู่ลับเฉพาะ')], [[], []]);
      await expectErr(tick(s, id, true), NOT_FOUND);
    }
    const a2 = await newUser(ctx, {}, 'admin', 'แอดมินอีกคน');
    const p2 = await newUser(ctx, { agenda: true }, 'staff', 'คู่ของแอดมินอีกคน');
    await add(a2, p2);
    eq((await see(p2, day)).length, 1);
    await call(p2, 'agd_team_off', { p_user: p2.uid });
    eq((await see(p2, day)).length, 0, 'ออกจากกลุ่ม');
    await ctx.pg.query(`update public.user_profiles set permissions = permissions || '{"wedding": false}' where id = $1`, [both.uid]);
    eq((await see(both, day)).length, 0, 'ถอดสิทธิ์');
  });

  test('โทเคน (widget/เครื่องที่จำไว้): เห็นเหมือนเจ้าของ ติ๊กได้ ; ยกเลิก = ใช้ไม่ได้', async (ctx, st) => {
    const day = nextDay(st);
    const b = await booked(st, day);
    for (const [s, link] of [[st.boss, b.id], [st.mate, null]]) {
      const p_token = await call(s, 'agd_link_new', { p_kind: 'widget', p_label: 'ทดสอบ' });
      const [j] = await see(ctx.service, day, { p_token });
      eq([j.id, j.wed.booking], [b.sessions[0].id, link]);
      eq((await tick(ctx.service, j.id, true, { p_token })).done, true);
      eq((await tick(ctx.service, j.id, false, { p_token })).done, false);
      eq((await search(ctx.service, b.booking_no, { p_token })).map((x) => x.id), [j.id]);
    }
    const p_token = await call(st.alone, 'agd_link_new', { p_kind: 'widget', p_label: 'ทดสอบ' });
    eq(await see(ctx.service, day, { p_token }), [], 'โทเคนของคนที่ไม่มีสิทธิ์');
    await ctx.pg.query('update public.agd_links set revoked_at = now()');
    await expectErr(list(ctx.service, day, day, { p_token }), 'ใช้ไม่ได้แล้ว', { code: '28000' });
  });

  test('ติ๊กเสร็จเห็นเฉพาะกลุ่มของคนติ๊ก: คนนอกกลุ่มที่มีสิทธิ์ b.oncloud ไม่เห็นติ๊ก และเอาติ๊กของกลุ่มอื่นออกไม่ได้', async (ctx, st) => {
    const day = nextDay(st);
    const id = (await booked(st, day)).sessions[0].id;
    const other = await newUser(ctx, { agenda: true, wedding: true }, 'staff', 'ช่างภาพนอกกลุ่ม');
    const done = async () => {
      const out = [];
      for (const s of [st.boss, st.mate, other]) out.push((await see(s, day))[0].done); // ทีละคน (ฐานทดสอบมีการเชื่อมเดียว)
      return out;
    };
    await tick(st.mate, id, true);
    eq(await done(), [true, true, false], 'แฟนติ๊ก = บอสเห็น คนนอกไม่เห็น');
    await tick(other, id, true);
    eq(await done(), [true, true, true]);
    await tick(st.boss, id, false);
    eq(await done(), [false, false, true], 'บอสเอาติ๊กของแฟนออกได้ ของคนนอกยังอยู่');
    await tick(st.boss, id, true);
    await tick(st.mate, id, true);
    await tick(st.boss, id, false);
    eq(await done(), [false, false, true], 'ติ๊กทั้งสองคนแล้วเอาออกครั้งเดียว = ออกทั้งกลุ่ม');
  });

  // ----- ค้นหา -----
  test('ค้นหา: ชื่อคู่ สถานที่ เลขที่งาน รายละเอียด ; เรียงรวมใกล้วันนี้ก่อน ; ไม่เกิน 100 ; ว่าง/ช่องว่าง = ไม่มีผล ; % _ = ตัวอักษรธรรมดา', async (ctx, st) => {
    const day = nextDay(st);
    const b = await booked(st, day, { couple_names: 'คู่หาง่าย Alpha', sessions: [{ session_type: 'reception', date: day, venue_name: 'ห้องหาง่าย', notes: 'หมายเหตุหาง่าย', crew: [] }] });
    for (const q of ['คู่หาง่าย', 'ALPHA', 'ห้องหาง่าย', 'หมายเหตุหาง่าย', b.booking_no.toLowerCase()]) eq((await search(st.mate, q)).map((j) => j.wed?.booking), [null], q);
    for (const q of ['', '   ', null, '%', 'หาง่_ย']) eq((await search(st.boss, q)).filter((j) => j.wed).length, 0, String(q));
    // หัวข้อที่ระบบเติมให้ในรายละเอียด ไม่ใช่คำค้น ; สิ่งที่พิมพ์เองหลังหัวข้อยังค้นเจอ
    const full = await booked(st, addDays(day, 1), { couple_names: 'คู่หัวข้อ', sessions: [{ session_type: 'reception', title: 'เลี้ยงเย็น', date: addDays(day, 1), call_time: '15:30', start_time: '17:00', venue_name: 'ห้องใหญ่', venue_address: '7 ซอยลึก',
      dress_code: 'ชุดครีม', notes: 'หมายเหตุสำคัญ', run_sheet: [{ time: '17:00', text: 'รวมทีมงานพี่หมี' }], crew: [] }] });
    const wedIds = async (q) => (await search(st.boss, q)).filter((j) => j.wed).map((j) => j.wed.booking);
    for (const q of ['ทีมถึง', 'เริ่มงาน', 'เลขที่งาน', 'ที่อยู่', 'การแต่งกาย', 'กำหนดการ']) eq(await wedIds(q), [], `หัวข้อ ${q}`);
    for (const q of ['ชุดครีม', 'ซอยลึก', '15:30', 'หมายเหตุสำคัญ', 'พี่หมี', '17:00 รวมทีม']) ok((await wedIds(q)).includes(full.id), `ค้นเจอ ${q}`);
    eq(await wedIds('ทีมงานพี่'), [full.id], 'คำว่าทีมที่พิมพ์เอง');
    await staff(st, 'wed_postpone', { p_booking_id: full.id, p_reason: 'จบข้อนี้' });
    await save(st.boss, { title: 'หาง่าย ใกล้' }, [addDays(st.today, 1)]);
    await save(st.boss, { title: 'หาง่าย ไกล' }, [addDays(day, 9)]);
    await save(st.boss, { title: 'หาง่าย ผ่านแล้ว' }, [addDays(st.today, -1)]);
    eq(titles(await search(st.boss, 'หาง่าย')), ['หาง่าย ใกล้', 'คู่หาง่าย Alpha · ' + (await see(st.boss, day))[0].title.split(' · ')[1], 'หาง่าย ไกล', 'หาง่าย ผ่านแล้ว']);
    await bulk(ctx, st.mate, 120, '2026-01-01');
    const r = await search(st.boss, 'งาน');
    eq(r.length, 100);
    ok(r.some((j) => j.wed) && r[0].day >= st.today, 'งานที่จะถึงมาก่อน แม้มีงานเก่าเกิน 100');
  });

  test('ช่วงวันผิดยังปฏิเสธเหมือนเดิม ; งานจำนวนมากไม่ช้า', async (ctx, st) => {
    for (const [a, z] of [['2027-01-02', '2027-01-01'], ['2027-01-01', '2027-12-31'], ['-infinity', 'infinity'], [null, '2027-01-01']]) await expectErr(list(st.boss, a, z), 'ช่วงวันที่ไม่ถูกต้อง');
    const day = nextDay(st);
    const b = await booked(st, day);
    await ctx.pg.query(`insert into public.wed_sessions (booking_id, session_type, date, sort_order)
      select $1, 'reception', $2::date + (g % 1500) - 700, g from generate_series(1, 3000) g`, [b.id, day]);
    const t0 = performance.now();
    const n = (await see(st.boss, day)).length;
    const t1 = performance.now();
    await tick(st.boss, b.sessions[0].id, true);
    const t2 = performance.now();
    ok(n >= 40 && t1 - t0 < 400 && t2 - t1 < 400, `${n} คิว · รายการ ${Math.round(t1 - t0)} ms · ติ๊ก ${Math.round(t2 - t1)} ms`);
    await ctx.pg.query('delete from public.wed_sessions where booking_id = $1 and sort_order > 0', [b.id]);
  });

  test('ข้อมูลแปลกในตาราง (กำหนดการไม่ใช่รายการ / ชื่อว่าง) ไม่ทำให้ตารางงานพัง', async (ctx, st) => {
    const day = nextDay(st);
    const b = await booked(st, day);
    const id = b.sessions[0].id;
    for (const rs of ['[]', '["ข้อความ"]', '[{"time": "09:00"}]', '[null, 5]']) {
      await ctx.pg.query(`update public.wed_sessions set run_sheet = $2::jsonb, title = '   ', venue_name = ' ' where id = $1`, [id, rs]);
      const [j] = await see(st.boss, day);
      ok(j.title.length > 'คุณมิว & คุณเจ · '.length && j.place === '', `${rs}: ${j.title}`);
    }
  });
}
