// supabase-fix-37 (24/12/2569) — บอส: "เพิ่มสองปุ่มนี้" = ยกเลิกถ่ายเสร็จ / ยกเลิกส่งงาน ในหน้างานของ b.oncloud
//   กดแล้วต้องเหมือนไม่เคยกดปุ่มเดิม: สถานะ คิว เวลา กลับที่เดิม ; เงิน มัดจำ งวด ทีมงาน รายการส่งงานไม่เปลี่ยน ; เฉพาะผู้จัดการ
// ชื่อทั้งหมดในไฟล์นี้แต่งขึ้น
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO, createDb, loadSqlFile, eq, ok, expectErr } from '../run.mjs';
import { addDays, bkkToday, create, makeUsers, pay, payload, seed } from './lib/wed.js';

const FIX36 = 'supabase-fix-36-agenda-wedding.sql';
const FIX37 = 'supabase-fix-37-wedding-undo.sql';
const rows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const GOOD = [[1, 'ถูกต้อง'], [2, 'ถูกต้อง'], [3, 'ถูกต้อง']];

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.d = await seed(ctx, st.u);
  st.today = await bkkToday(ctx);
}

const sess = (date, extra = {}) => ({ session_type: 'reception', title: 'งานเลี้ยง', date, start_time: '17:00', end_time: '22:00', crew: [], ...extra });
const call = (s, fn, b, extra = {}) => s.rpc(fn, { p_booking_id: b.id, ...extra });
const get = (st, b) => call(st.u.mgr, 'wed_get_booking', b);
const shot = (st, b) => call(st.u.staff, 'wed_mark_shot', b, { p_force: true });
const sent = (st, b) => call(st.u.staff, 'wed_mark_delivered', b);
const undoShot = (st, b) => call(st.u.mgr, 'wed_unmark_shot', b);
const undoSent = (st, b) => call(st.u.mgr, 'wed_unmark_delivered', b);
const states = (b) => b.sessions.map((s) => s.status);
/** ทุกอย่างของงาน ยกเว้นประวัติ/เวอร์ชัน/ผลของการกดซ้ำ */
const plain = ({ logs, updated_at, already, ...b }) => b;
async function confirmed(st, sessions, over = {}) {
  const b = await create(st.u.staff, payload(st.d, null, { status: 'confirmed', force: true, sessions, ...over }));
  return (await pay(st.u.staff, b.id, 5000)).booking;
}
const setSessions = async (st, b, change) => {
  const f = await get(st, b);
  const sessions = f.sessions.map((s, i) => ({ ...s, crew: s.crew.map((c) => ({ crew_id: c.crew_id, role: c.role, fee: c.fee })), ...change(s, i) }));
  return st.u.mgr.rpc('wed_update_booking', { p_booking_id: b.id, p_updated_at: f.updated_at, p_payload: { sessions } });
};
const deliver = (st, b, d, status, link = 'https://example.com/x') => st.u.staff.rpc('wed_save_deliverable', { p_booking_id: b.id, p_item: { id: d.id, status, link_url: link } });
const TABLES = async (ctx) => (await ctx.pg.all(`select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`)).map((r) => r.n);
const snapshot = async (ctx) => {
  const out = {};
  for (const t of await TABLES(ctx)) out[t] = await ctx.pg.one(`select coalesce(md5(string_agg(x.j, '|' order by x.j)), '') as h, count(*)::int as n from (select to_jsonb(t)::text as j from public.${t} t) x`);
  return out;
};
const fns = (ctx) => ctx.pg.all(`select p.oid::regprocedure::text as f, md5(pg_get_functiondef(p.oid)) as h, p.proacl::text as a from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname not in ('wed_mark_shot', 'wed_unmark_shot', 'wed_unmark_delivered') order by 1`);

export function register(test) {
  test('ไฟล์ SQL สั้นกว่า 16,000 ไบต์ ; ตรวจผล 3 แถวถูกต้อง ; ไม่ใช่ fix-07 = หยุดด้วยข้อความไทย', async (ctx) => {
    const text = await readFile(path.join(REPO, FIX37), 'utf8');
    ok(Buffer.byteLength(text, 'utf8') < 16000, 'ยาวเกิน');
    eq(rows(ctx.loadResults[FIX37]), GOOD);
    const c = await createDb({ upTo: 'supabase-fix-06-rental-online.sql' });
    try {
      await expectErr(loadSqlFile(c, FIX37), 'ต้องรัน supabase-fix-07-wedding.sql ก่อน');
      eq((await c.pg.one(`select count(*)::int as n from pg_proc where proname like 'wed\\_%'`)).n, 0);
    } finally { await c.db.close(); }
  });

  test('ติดตั้งทับระบบที่มีงานอยู่: ข้อมูลทุกตารางและฟังก์ชันอื่นไม่เปลี่ยน ; รันซ้ำ/CRLF ; งานที่กดถ่ายเสร็จไว้ก่อนมีไฟล์นี้ยกเลิกได้', async () => {
    const c = await createDb({ upTo: FIX36 });
    try {
      const st = {};
      await setup(c, st);
      const future = addDays(st.today, 4);
      // แบบเดียวกับงานจริงที่กดผิด: งานวันข้างหน้า กดถ่ายเสร็จ (บังคับ) แล้วกดส่งงาน
      const a = await confirmed(st, [sess(future)]);
      const before = plain(await get(st, a));
      await shot(st, a);
      await sent(st, a);
      // คิวแรกตั้งเป็นถ่ายแล้วเองก่อน แล้วกดถ่ายเสร็จบังคับตอนวันแต่งยังไม่ถึง (จดไว้ 1 คิว แต่ถ่ายแล้ว 2 คิว)
      const b = await confirmed(st, [sess(addDays(st.today, -9), { session_type: 'prewedding' }), sess(future)]);
      await setSessions(st, b, (s, i) => ({ status: i === 0 ? 'done' : 'scheduled' }));
      await shot(st, b);
      // ถ่ายจริงแล้วทั้งงาน (จดไว้ 2 = ถ่ายแล้ว 2)
      const d = await confirmed(st, [sess(addDays(st.today, -2)), sess(addDays(st.today, -1))]);
      await shot(st, d);
      // คิวแรกตั้งเป็นถ่ายแล้วเอง ; คิวหลังเมื่อวาน กดถ่ายเสร็จปกติวันนี้ (จดไว้ 1 ถ่ายแล้ว 2)
      const e = await confirmed(st, [sess(addDays(st.today, -9), { session_type: 'prewedding' }), sess(addDays(st.today, -1))]);
      await setSessions(st, e, (s, i) => ({ status: i === 0 ? 'done' : 'scheduled' }));
      await call(st.u.staff, 'wed_mark_shot', e);
      const was = [await snapshot(c), await fns(c)];
      eq(rows(await loadSqlFile(c, FIX37)), GOOD);
      eq([await snapshot(c), await fns(c)], was, 'ติดตั้งแล้วไม่มีข้อมูลหรือฟังก์ชันอื่นเปลี่ยน');
      eq(rows(await loadSqlFile(c, FIX37)), GOOD, 'รันซ้ำ');
      eq(rows(await c.db.exec((await readFile(path.join(REPO, FIX37), 'utf8')).replace(/\r?\n/g, '\r\n'))), GOOD, 'CRLF');
      eq([await snapshot(c), await fns(c)], was, 'รันซ้ำแล้วก็ไม่เปลี่ยน');
      eq((await undoSent(st, a)).status, 'in_production');
      eq(plain(await undoShot(st, a)), before, 'เหมือนก่อนกดผิดทุกช่อง');
      eq(states(await undoShot(st, b)), ['done', 'scheduled'], 'คิวที่ตั้งถ่ายแล้วเองไม่แตะ');
      eq(states(await undoShot(st, d)), ['scheduled', 'scheduled']);
      eq(states(await undoShot(st, e)), ['done', 'scheduled'], 'คิวที่ปุ่มเปลี่ยนไว้กลับเป็นรอถ่าย แม้ผ่านวันงานแล้ว');
      // รัน fix-07 ซ้ำ (ปุ่มถ่ายเสร็จกลับเป็นแบบไม่จดคิว): ยกเลิกยังใช้ได้
      await loadSqlFile(c, 'supabase-fix-07-wedding.sql');
      await shot(st, a);
      eq(states(await undoShot(st, a)), ['scheduled'], 'หลังรัน fix-07 ซ้ำ');
    } finally { await c.db.close(); }
  });

  test('ถ่ายเสร็จ → ยกเลิก = เหมือนไม่เคยกด (หลายคิว: ผ่านแล้ว/ข้างหน้า/ตั้งถ่ายแล้วเอง/ยกเลิกคิว ; ทีมงาน เงิน งวด รายการส่งงานเดิม) ; กดใหม่ได้ ; กดยกเลิกซ้ำไม่มีผล', async (ctx, st) => {
    const crew = [{ crew_id: st.d.crew[0].id, fee: 2500 }];
    let b = await create(st.u.mgr, payload(st.d, null, { status: 'confirmed', force: true, sessions: [
      sess(addDays(st.today, -20), { session_type: 'prewedding', crew }), sess(addDays(st.today, -3), { session_type: 'engagement' }),
      sess(addDays(st.today, 6), { crew }), sess(addDays(st.today, 7), { session_type: 'other' })] }));
    await pay(st.u.staff, b.id, 20000);
    await setSessions(st, b, (s, i) => ({ status: ['done', 'scheduled', 'scheduled', 'cancelled'][i] }));
    await st.u.mgr.rpc('wed_mark_crew_paid', { p_items: [{ session_id: (await get(st, b)).sessions[0].id, crew_id: st.d.crew[0].id, paid_on: st.today }] });
    b = await get(st, b);
    const before = plain(b);
    for (let i = 0; i < 2; i += 1) {
      const s = await shot(st, b);
      eq([s.status, states(s)], ['in_production', ['done', 'done', 'done', 'cancelled']]);
      eq(s.logs[0].detail.session_ids.slice().sort(), [b.sessions[1].id, b.sessions[2].id].sort(), 'จดเฉพาะคิวที่เปลี่ยน');
      eq(s.logs[0].detail.sessions_done, 2);
      const u = await undoShot(st, b);
      eq([u.already, u.logs[0].action, u.logs[0].detail.sessions_back], [false, 'unmark_shot', 2]);
      eq(plain(u), before, `รอบ ${i + 1}: เหมือนก่อนกดทุกช่อง`);
    }
    const n = (await get(st, b)).logs.length;
    eq((await undoShot(st, b)).already, true);
    eq((await get(st, b)).logs.length, n, 'กดซ้ำไม่จดประวัติเพิ่ม');
  });

  test('ส่งงานแล้ว → ยกเลิกส่งงาน → ยกเลิกถ่ายเสร็จ ; ข้ามขั้นไม่ได้ ; หน้าติดตามของลูกค้าเปลี่ยนตาม', async (ctx, st) => {
    const b = await confirmed(st, [sess(addDays(st.today, 4))]);
    const before = plain(await get(st, b));
    await shot(st, b);
    const s = plain(await get(st, b));
    await sent(st, b);
    await expectErr(undoShot(st, b), 'กด "ยกเลิกส่งงาน" ก่อน');
    const u = await undoSent(st, b);
    eq(u.logs[0].detail.open, 2);
    eq(plain(u), s, 'กลับเป็นก่อนกดส่งงาน');
    eq((await undoSent(st, b)).already, true);
    eq(plain(await undoShot(st, b)), before);
    const pub = await ctx.anon.rpc('wed_public_booking', { p_token: before.public_token });
    eq([pub.status, pub.shot_at, pub.delivered_at], ['confirmed', null, null]);
  });

  test('ติ๊กส่งครบทุกรายการ (ระบบเปลี่ยนเป็นส่งงานแล้วเอง) = บอกให้แก้รายการก่อน ; แก้แล้วกลับเอง ; งานไม่มีรายการส่งงาน = ยกเลิกได้', async (ctx, st) => {
    const b = await confirmed(st, [sess(addDays(st.today, 4))]);
    await shot(st, b);
    for (const d of (await get(st, b)).deliverables) await deliver(st, b, d, 'delivered');
    let f = await get(st, b);
    eq(f.status, 'delivered');
    const snap = plain(f);
    await expectErr(undoSent(st, b), 'เปลี่ยนรายการที่ยังไม่ได้ส่งจริงกลับก่อน');
    eq(plain(await get(st, b)), snap, 'ปฏิเสธ = ไม่เปลี่ยนอะไร');
    await deliver(st, b, f.deliverables[0], 'editing', null);
    f = await get(st, b);
    eq([f.status, f.delivered_at], ['in_production', null]);
    f = await undoShot(st, b);
    eq([f.status, f.deliverables.map((d) => d.status)], ['confirmed', ['editing', 'delivered']], 'รายการที่ส่งแล้วไม่ถูกแตะ');

    const c = await confirmed(st, [sess(addDays(st.today, 4))]);
    await shot(st, c);
    for (const d of (await get(st, c)).deliverables) await st.u.staff.rpc('wed_delete_deliverable', { p_id: d.id });
    if ((await get(st, c)).status !== 'delivered') await sent(st, c);
    eq((await undoSent(st, c)).status, 'in_production');
  });

  test('ส่งครบทุกรายการก่อนกดถ่ายเสร็จ (กดครั้งเดียวข้ามไปส่งงานแล้ว) = ยกเลิกถ่ายเสร็จได้ในขั้นเดียว วันส่งของแต่ละรายการไม่เปลี่ยน', async (ctx, st) => {
    const b = await confirmed(st, [sess(addDays(st.today, 20))]);
    for (const d of (await get(st, b)).deliverables) await deliver(st, b, d, 'delivered');
    const before = plain(await get(st, b));
    eq([before.status, before.deliverables.map((d) => d.status)], ['confirmed', ['delivered', 'delivered']]);
    const s = await shot(st, b);
    eq([s.status, s.shot_at === s.delivered_at], ['delivered', true], 'หน้าจอใช้เวลาที่เท่ากันนี้เลือกปุ่ม');
    eq(plain(await undoShot(st, b)), before);
    // ส่งครบทีหลัง (คนละเวลา) ต้องทีละขั้นเหมือนเดิม
    const c = await confirmed(st, [sess(addDays(st.today, 20))]);
    await shot(st, c);
    for (const d of (await get(st, c)).deliverables) await deliver(st, c, d, 'delivered');
    const f = await get(st, c);
    eq([f.status, f.shot_at === f.delivered_at], ['delivered', false]);
    await expectErr(undoShot(st, c), 'กด "ยกเลิกส่งงาน" ก่อน');
  });

  test('งานที่ลบรายการส่งงานหมดแล้ว: รายการที่ปุ่มถ่ายเสร็จสร้างให้ถูกเอาออก ; รายการที่แก้แล้วหรือเพิ่มเองไม่ถูกลบ', async (ctx, st) => {
    const make = async () => {
      const b = await confirmed(st, [sess(addDays(st.today, 20))]);
      for (const d of (await get(st, b)).deliverables) await st.u.staff.rpc('wed_delete_deliverable', { p_id: d.id });
      return b;
    };
    const b = await make();
    const before = plain(await get(st, b));
    eq(before.deliverables, []);
    eq((await shot(st, b)).deliverables.length, 2);
    const u = await undoShot(st, b);
    eq(plain(u), before);
    eq(u.logs[0].detail.items_removed, 2);
    const c = await make();
    const s = await shot(st, c);
    await deliver(st, c, s.deliverables[0], 'editing', null);
    await st.u.staff.rpc('wed_save_deliverable', { p_booking_id: c.id, p_item: { client_id: '00000000-0000-4000-8000-0000000000c1', name: 'อัลบั้มเพิ่ม', qty: 1 } });
    eq((await undoShot(st, c)).deliverables.map((d) => d.name).sort(), [s.deliverables[0].name, 'อัลบั้มเพิ่ม'].sort());
  });

  test('สิทธิ์: เฉพาะผู้จัดการ/แอดมิน ; พนักงาน คนร้านอื่น คนไม่ล็อกอิน กดไม่ได้ และงานไม่เปลี่ยน', async (ctx, st) => {
    const b = await confirmed(st, [sess(addDays(st.today, 4))]);
    await shot(st, b);
    const snap = await get(st, b);
    for (const fn of ['wed_unmark_shot', 'wed_unmark_delivered']) {
      await expectErr(call(st.u.staff, fn, b), 'เฉพาะผู้จัดการ', { code: '42501' });
      for (const s of [st.u.none, st.u.newcute, st.u.rental]) await expectErr(call(s, fn, b), 'เฉพาะผู้จัดการ', { code: '42501' });
      for (const s of [ctx.anon, ctx.service]) await expectErr(call(s, fn, b), '', { code: '42501' });
    }
    eq(await get(st, b), snap);
    eq((await call(st.u.admin, 'wed_unmark_shot', b)).status, 'confirmed', 'แอดมินกดได้');
    // หลังยกเลิก พนักงานกดถ่ายเสร็จใหม่ได้เหมือนเดิม
    eq((await shot(st, b)).status, 'in_production');
  });

  test('สถานะอื่นกดไม่ได้: สอบถาม ล็อกคิว เลื่อน ยกเลิก ปิดงาน ; เปิดงานใหม่แล้วจึงยกเลิกได้', async (ctx, st) => {
    const day = addDays(st.today, 30);
    const q = await create(st.u.staff, payload(st.d, day));
    const h = await create(st.u.staff, payload(st.d, addDays(day, 1), { status: 'hold' }));
    const p = await confirmed(st, [sess(addDays(day, 2))]);
    await call(st.u.staff, 'wed_postpone', p, { p_reason: 'ทดสอบ' });
    const x = await confirmed(st, [sess(addDays(day, 3))]);
    await call(st.u.staff, 'wed_cancel', x, { p_reason: 'ทดสอบ' });
    const done = await confirmed(st, [sess(st.today)]);
    await shot(st, done);
    await sent(st, done);
    await pay(st.u.staff, done.id, Number((await get(st, done)).money.due));
    await call(st.u.staff, 'wed_complete', done);
    for (const b of [q, h, p, x, done]) {
      const snap = await get(st, b);
      await expectErr(undoShot(st, b), 'ยกเลิกถ่ายเสร็จได้เฉพาะงานที่ถ่ายเสร็จ');
      await expectErr(undoSent(st, b), b === done ? 'กด "เปิดงานใหม่" ก่อน' : 'ยกเลิกส่งงานได้เฉพาะงานที่ส่งงานแล้ว');
      eq(await get(st, b), snap, snap.status);
    }
    eq((await undoSent(st, p).catch(() => null)), null);
    await call(st.u.mgr, 'wed_reopen', done);
    eq((await undoSent(st, done)).status, 'in_production');
    const f = await undoShot(st, done);
    eq([f.status, states(f), Number(f.money.due)], ['confirmed', ['scheduled'], 0], 'เงินครบเหมือนเดิม');
    await expectErr(st.u.mgr.rpc('wed_unmark_shot', { p_booking_id: null }), 'ไม่พบงานนี้');
    await expectErr(st.u.mgr.rpc('wed_unmark_delivered', { p_booking_id: '00000000-0000-4000-8000-000000000000' }), 'ไม่พบงานนี้');
  });

  test('แก้งานระหว่าง "ถ่ายเสร็จ": คิวที่ยกเลิก/ตั้งเอง/เพิ่มใหม่ไม่ถูกดึงกลับ ; ใช้ประวัติของการกดครั้งล่าสุด ; กดถ่ายเสร็จปกติเฉพาะคิวที่ถึงวัน', async (ctx, st) => {
    const b = await confirmed(st, [sess(addDays(st.today, -1)), sess(addDays(st.today, 5))]);
    await shot(st, b);
    await undoShot(st, b);
    await setSessions(st, b, (s, i) => ({ status: i === 0 ? 'done' : 'scheduled' }));
    await shot(st, b);
    eq(states(await undoShot(st, b)), ['done', 'scheduled'], 'รอบสองเปลี่ยนเฉพาะคิวหลัง');
    await shot(st, b);
    await setSessions(st, b, (s, i) => (i === 1 ? { status: 'cancelled' } : {}));
    eq(states(await undoShot(st, b)), ['done', 'cancelled'], 'คิวที่ยกเลิกระหว่างนั้นยังยกเลิก');
    // ไม่บังคับ: คิวถึงวันแล้วทั้งหมด
    const c = await confirmed(st, [sess(st.today)]);
    const was = plain(await get(st, c));
    await call(st.u.staff, 'wed_mark_shot', c);
    eq(plain(await undoShot(st, c)), was);
  });

  test('ตารางงาน: ยกเลิกแล้วงานยังขึ้นและไม่ถูกขีดฆ่า', async (ctx, st) => {
    const day = st.today;
    const b = await create(st.u.staff, payload(st.d, day, { status: 'confirmed', force: true, couple_names: 'คู่ตารางงาน' }));
    await pay(st.u.staff, b.id, Number(b.money.deposit_required));
    const see = async () => (await st.u.admin.rpc('agd_list', { p_from: day, p_to: day })).filter((j) => j.title.startsWith('คู่ตารางงาน')).map((j) => j.done);
    eq(await see(), [false]);
    await shot(st, b);
    eq(await see(), [true]);
    await undoShot(st, b);
    eq(await see(), [false]);
  });
}
