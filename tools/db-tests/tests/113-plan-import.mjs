// supabase-fix-33 แท็บ "วางแผนงาน": นำเข้าจากชีต / เพิ่มรายการเริ่มต้น (wplan_import)
//   ตรวจก่อน (dry_run) ไม่บันทึก · หมวด/เวนเดอร์ที่ไม่มี (สร้างให้หรือแจ้งผิด) · รายการซ้ำกับของเดิม/ในชุดเดียวกัน ·
//   มีแถวผิด = ไม่บันทึกอะไรเลย · ส่งซ้ำ client_id เดิม = ผลเดิม · รายการเริ่มต้นของแอป (contract.ts) นำเข้าได้ครบ กดซ้ำ = ซ้ำทั้งหมด ·
//   หมวดเริ่มต้นที่ถูกเปลี่ยนชื่อยังจับคู่ด้วยรหัส · นำเข้าราคา/รายการจ่ายต้องเห็นยอดเงิน · ผลของทุกฟังก์ชันอ่านด้วยตัวอ่านของแอปได้ครบ
// ชื่อทั้งหมดในไฟล์นี้แต่งขึ้น (รายการเริ่มต้นมาจาก components/seating/plan/contract.ts)
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { eq, ok, money, expectErr, uuid, REPO } from '../run.mjs';
import { makeUsers, seedEvent, bkkToday, addDays, uuids } from './lib/seat.js';

const INVALID = 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
const NO_MONEY = 'ยอดเงินของงานนี้ดูได้เฉพาะผู้จัดการ หรือเมื่อผู้จัดการเปิด "ให้พนักงานเห็นยอดเงิน" ในแท็บจัดการซอง';

const imp = (u, ev, p) => u.rpc('wplan_import', { p_event_id: ev, p });
const dry = (u, ev, kind, rows, over = {}) => imp(u, ev, { kind, dry_run: true, rows, ...over });
const run = (u, ev, kind, rows, over = {}) => imp(u, ev, { client_id: uuid(), kind, dry_run: false, rows, ...over });
const count = async (ctx, table, ev) => (await ctx.pg.one(`select count(*)::int as n from public.${table} where event_id = $1`, [ev])).n;
const statuses = (r) => r.rows.map((x) => [x.row, x.status, x.message]);

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
  // ต้องใช้ Node ที่โหลด .ts ได้เอง (เหมือน tools/seat-tests) — contract.ts มีแค่ import type
  st.c = await import(pathToFileURL(path.join(REPO, 'components/seating/plan/contract.ts')).href);
}

export function register(test) {
  test('รายการเริ่มต้นของแอป: หมวด 12 · เช็คลิสต์ 45 · ของ 29 · ลำดับงาน 11 นำเข้าได้ครบ ; กดซ้ำ = ซ้ำทั้งหมด ไม่เพิ่ม ; ไม่มีงบตั้งต้น', async (ctx, st) => {
    const s = st.u.sstaff;
    const { event } = await seedEvent(st.u.smgr, { name1: 'รายการ', name2: 'เริ่มต้น' });
    const ev = event.id;
    const sets = [
      ['categories', st.c.planDefaultCategoryRows(), 12, 'wplan_categories'],
      ['tasks', st.c.planDefaultTaskRows(), 45, 'wplan_tasks'],
      ['kit', st.c.planDefaultKitRows(), 29, 'wplan_kit_items'],
      ['timeline', st.c.planDefaultTimelineRows(), 11, 'wplan_timeline'],
    ];
    for (const [kind, rows, n, table] of sets) {
      eq(rows.length, n, kind);
      const d = await dry(s, ev, kind, rows);
      eq([d.dry_run, d.counts, d.new_categories, d.created, d.already_imported, d.summary], [true, { ok: n, duplicate: 0, error: 0 }, [], 0, false, null], kind);
      eq(await count(ctx, table, ev), 0, `${kind} dry run ไม่บันทึก`);
      const r = await run(s, ev, kind, rows);
      eq([r.dry_run, r.created, r.counts, r.new_categories, r.already_imported], [false, n, { ok: n, duplicate: 0, error: 0 }, [], false], kind);
      ok(r.summary && r.summary.tasks, 'summary');
      eq(await count(ctx, table, ev), n, kind);
    }
    const g = await s.rpc('wplan_get', { p_event_id: ev });
    eq(g.categories.map((c) => c.seed_key), st.c.PLAN_DEFAULT_CATEGORIES.map((c) => c.key));
    eq(g.categories.map((c) => c.sort), st.c.PLAN_DEFAULT_CATEGORIES.map((_, i) => (i + 1) * 10));
    // เช็คลิสต์ผูกหมวดตามรหัสหมวดเริ่มต้นครบทุกแถว
    const catByKey = Object.fromEntries(g.categories.map((c) => [c.seed_key, c.id]));
    for (const t of st.c.PLAN_DEFAULT_TASKS) {
      const row = g.tasks.find((x) => x.seed_key === t.key);
      eq(row.category_id, t.category ? catByKey[t.category] : null, t.key);
      eq([row.period, row.owner, row.status], [t.period, 'both', 'todo'], t.key);
    }
    eq(g.timeline.map((l) => l.seed_key), st.c.PLAN_DEFAULT_TIMELINE.map((l) => l.key));
    eq(g.kit.filter((k) => k.grp === st.c.PLAN_DEFAULT_KIT[0].grp)[0].sort, 10);
    // ไม่มีงบตั้งต้น/งบหมวด
    const mg = await st.u.smgr.rpc('wplan_get', { p_event_id: ev });
    eq([mg.book.budget_total, mg.categories.every((c) => c.budget_mode === 'none')], [null, true]);
    money(mg.summary.money.budgeted, 0);
    // กดซ้ำ (client_id ใหม่) = ซ้ำทั้งหมด ไม่เพิ่ม
    for (const [kind, rows, n, table] of sets) {
      const r = await run(s, ev, kind, rows);
      eq([r.created, r.counts], [0, { ok: 0, duplicate: n, error: 0 }], kind);
      ok(r.rows.every((x) => x.status === 'duplicate' && x.message === 'มีรายการนี้อยู่แล้ว' && x.existing_id), kind);
      eq(await count(ctx, table, ev), n, kind);
    }
    // ประวัติ: 1 แถวต่อการนำเข้า
    const h = await s.rpc('wplan_history', { p_event_id: ev, p_entity: 'import' });
    eq(h.rows.length, 8);
    eq(h.rows.at(-1).detail, { kind: 'categories', created: 12, duplicates: 0, categories_created: 0, vendors_created: 0 });
  });

  test('หมวดเริ่มต้นที่ถูกเปลี่ยนชื่อ: เช็คลิสต์เริ่มต้นยังผูกหมวดเดิมด้วยรหัส (ไม่สร้างหมวดใหม่) ; ลบหมวดแล้วนำเข้าเช็คลิสต์ = ใช้ชื่อหมวดสร้างใหม่เมื่ออนุญาต', async (ctx, st) => {
    const s = st.u.sstaff;
    const { event } = await seedEvent(st.u.smgr, { name1: 'เปลี่ยน', name2: 'ชื่อหมวด' });
    const ev = event.id;
    await run(s, ev, 'categories', st.c.planDefaultCategoryRows());
    const g = await s.rpc('wplan_get', { p_event_id: ev });
    const venue = g.categories.find((c) => c.seed_key === 'venue');
    await s.rpc('wplan_save_category', { p_event_id: ev, p: { id: venue.id, updated_at: venue.updated_at, name: 'ที่จัดงานของเรา' } });
    const ring = g.categories.find((c) => c.seed_key === 'ring');
    await s.rpc('wplan_delete', { p_kind: 'category', p_id: ring.id, p_updated_at: ring.updated_at });
    const rows = st.c.planDefaultTaskRows();
    const ringRows = rows.filter((r) => r.category_key === 'ring');
    ok(ringRows.length > 0, 'มีเช็คลิสต์หมวดแหวน');
    const d = await dry(s, ev, 'tasks', rows);
    eq(d.new_categories, [st.c.PLAN_DEFAULT_CATEGORIES.find((c) => c.key === 'ring').name]);
    eq(d.counts.error, ringRows.length);
    ok(d.rows.filter((x) => x.status === 'error').every((x) => x.message.startsWith('ไม่พบหมวด "')), JSON.stringify(d.rows.filter((x) => x.status === 'error')));
    await expectErr(() => run(s, ev, 'tasks', rows), `นำเข้าไม่ได้ — มี ${ringRows.length} แถวที่ต้องแก้ก่อน (ดูรายละเอียดในขั้นตรวจสอบ)`, { hint: 'import_invalid' });
    eq(await count(ctx, 'wplan_tasks', ev), 0);
    const r = await run(s, ev, 'tasks', rows, { create_categories: true });
    eq([r.created, r.counts.error, r.new_categories.length], [45, 0, 1]);
    const g2 = await s.rpc('wplan_get', { p_event_id: ev });
    eq(g2.categories.length, 12);
    const newRing = g2.categories.find((c) => c.seed_key === 'ring');
    ok(newRing && newRing.id !== ring.id, 'หมวดแหวนใหม่ได้รหัสเริ่มต้นกลับมา');
    const venueTasks = rows.filter((x) => x.category_key === 'venue').map((x) => x.seed_key);
    ok(venueTasks.length > 0 && g2.tasks.filter((t) => venueTasks.includes(t.seed_key)).every((t) => t.category_id === venue.id), 'ผูกหมวดที่เปลี่ยนชื่อ');
    ok(g2.tasks.filter((t) => ringRows.map((x) => x.seed_key).includes(t.seed_key)).every((t) => t.category_id === newRing.id), 'ผูกหมวดใหม่');
    eq((await s.rpc('wplan_history', { p_event_id: ev, p_entity: 'import' })).rows[0].detail.categories_created, 1);
  });

  test('ตรวจก่อนนำเข้า: สถานะรายแถว (ok / ซ้ำของเดิม / ซ้ำในชุด / ผิด) ไม่บันทึกอะไร ; มีแถวผิด = นำเข้าไม่ได้ทั้งชุด ; แถวซ้ำข้ามได้', async (ctx, st) => {
    const s = st.u.sstaff;
    const { event } = await seedEvent(st.u.smgr, { name1: 'ตรวจ', name2: 'ก่อน' });
    const ev = event.id;
    const existing = (await s.rpc('wplan_save_task', { p_event_id: ev, p: { client_id: uuid(), period: 'm6', title: 'จองร้าน สมมุติ' } })).row;
    const rows = [
      { row: 2, period: 'm6', title: '  จองร้าน  สมมุติ ' },
      { row: 3, period: 'm4', title: 'ลองชุดสมมุติ', owner: 'bride', due_date: '2099-01-01', note: 'หมายเหตุ' },
      { row: 4, period: 'm4', title: 'ลองชุดสมมุติ' },
      { row: 5, period: 'm7', title: 'ช่วงผิด' },
      { row: 6, period: 'w1', title: '' },
      { row: 7, period: 'w1', title: 'ผู้รับผิดชอบอื่น', owner: 'other' },
      { row: 8, period: 'w1', title: 'วันผิด', due_date: '31/12/2099' },
      { row: 9, period: 'day', title: 'สถานะเสร็จ', status: 'done' },
      'ไม่ใช่แถว',
    ];
    const d = await dry(s, ev, 'tasks', rows);
    eq(statuses(d), [
      [2, 'duplicate', 'มีรายการนี้อยู่แล้ว'],
      [3, 'ok', null],
      [4, 'duplicate', 'ซ้ำกับแถวที่ 3'],
      [5, 'error', 'ช่วงเวลาไม่ถูกต้อง'],
      [6, 'error', 'กรุณาใส่ชื่องาน'],
      [7, 'error', 'กรุณาใส่ชื่อผู้รับผิดชอบ'],
      [8, 'error', 'วันครบกำหนดไม่ถูกต้อง'],
      [9, 'ok', null],
      [9, 'error', 'ข้อมูลแถวนี้ไม่ถูกต้อง'],
    ]);
    eq(d.rows[0].existing_id, existing.id);
    eq(d.rows[2].existing_id, null);
    eq(d.counts, { ok: 2, duplicate: 2, error: 5 });
    eq(await count(ctx, 'wplan_tasks', ev), 1);
    const cid = uuid();
    await expectErr(() => imp(s, ev, { client_id: cid, kind: 'tasks', dry_run: false, rows }), 'นำเข้าไม่ได้ — มี 5 แถวที่ต้องแก้ก่อน', { hint: 'import_invalid' });
    eq(await count(ctx, 'wplan_tasks', ev), 1);
    eq((await ctx.pg.one(`select count(*)::int as n from public.wplan_imports where client_id = $1`, [cid])).n, 0);
    // แก้แถวผิดออกแล้วนำเข้า: แถวซ้ำถูกข้าม
    const r = await imp(s, ev, { client_id: cid, kind: 'tasks', dry_run: false, rows: rows.slice(0, 3).concat([rows[7]]) });
    eq([r.created, r.counts], [2, { ok: 2, duplicate: 2, error: 0 }]);
    const g = await s.rpc('wplan_get', { p_event_id: ev });
    const t3 = g.tasks.find((t) => t.title === 'ลองชุดสมมุติ');
    eq([t3.owner, t3.due_date, t3.note, t3.sort], ['bride', '2099-01-01', 'หมายเหตุ', 10]);
    const t9 = g.tasks.find((t) => t.title === 'สถานะเสร็จ');
    ok(t9.status === 'done' && t9.done_at, 'done_at');
    // ส่งซ้ำ client_id เดิม = ผลเดิม (already_imported) ไม่เพิ่ม
    const again = await imp(s, ev, { client_id: cid, kind: 'tasks', dry_run: false, rows: rows.slice(0, 3) });
    eq([again.already_imported, again.created, again.counts], [true, 2, r.counts]);
    ok(again.summary, 'summary');
    eq(await count(ctx, 'wplan_tasks', ev), 3);
    await expectErr(() => imp(s, ev, { client_id: cid, kind: 'kit', dry_run: false, rows: [{ row: 1, name: 'x' }] }), INVALID);
    const { event: other } = await seedEvent(st.u.smgr, { name1: 'งาน', name2: 'อื่น' });
    await expectErr(() => imp(s, other.id, { client_id: cid, kind: 'tasks', dry_run: false, rows }), INVALID);
  });

  test('รูปแบบคำขอ: ต้องมี kind / dry_run / rows ; นำเข้าจริงต้องมี client_id ; 1–500 แถวต่อครั้ง', async (ctx, st) => {
    const s = st.u.sstaff;
    const { event } = await seedEvent(st.u.smgr, { name1: 'รูป', name2: 'แบบ' });
    const ev = event.id;
    for (const p of [
      { kind: 'tasks', rows: [{ row: 1, period: 'm6', title: 'x' }] },
      { kind: 'guests', dry_run: true, rows: [{ row: 1 }] },
      { kind: 'tasks', dry_run: 'true', rows: [] },
      { kind: 'tasks', dry_run: true, rows: {} },
      { kind: 'tasks', dry_run: true, rows: [], create_categories: 'yes' },
      { kind: 'tasks', dry_run: false, rows: [{ row: 1, period: 'm6', title: 'x' }] },
      { kind: 'tasks', dry_run: false, client_id: 'abc', rows: [{ row: 1, period: 'm6', title: 'x' }] },
    ]) {
      await expectErr(() => imp(s, ev, p), INVALID).catch((e) => { throw new Error(`${JSON.stringify(p)}: ${e.message}`); });
    }
    await expectErr(() => dry(s, ev, 'kit', []), 'นำเข้าได้ครั้งละ 1–500 แถว', { hint: 'limit' });
    const many = Array.from({ length: 501 }, (_, i) => ({ row: i + 1, name: `ของ ${i + 1}` }));
    await expectErr(() => dry(s, ev, 'kit', many), 'นำเข้าได้ครั้งละ 1–500 แถว', { hint: 'limit' });
    const r = await run(s, ev, 'kit', many.slice(0, 500));
    eq(r.created, 500);
    await expectErr(() => dry(s, ev, 'kit', [{ row: 1, name: 'ของที่ 501' }]), 'งานหนึ่งมีของที่ต้องเตรียมได้ไม่เกิน 500 รายการ', { hint: 'limit' });
  });

  test('นำเข้าเวนเดอร์: หมวดที่ไม่มี (สร้างให้เมื่ออนุญาต) ; ราคา = ยอดเงิน (พนักงานที่ไม่เห็นยอดนำเข้าราคาไม่ได้ แต่นำเข้าแบบไม่มีราคาได้)', async (ctx, st) => {
    const s = st.u.sstaff;
    const m = st.u.smgr;
    const { event } = await seedEvent(m, { name1: 'นำเข้า', name2: 'เวนเดอร์' });
    const ev = event.id;
    await m.rpc('wplan_save_vendor', { p_event_id: ev, p: { client_id: uuid(), name: 'ร้านดอกไม้สมมุติ' } });
    const rows = [
      { row: 1, name: 'ร้านดอกไม้สมมุติ', category: 'ดอกไม้สมมุติ' },
      { row: 2, name: 'วงดนตรีสมมุติ', category: 'ดนตรีสมมุติ', status: 'meeting', phone: '02-000-0000', website: 'https://example.com', capacity: 200, contact_name: 'คุณสมมุติ' },
      { row: 3, name: 'ร้านแปลก', website: 'ftp://example.com' },
      { row: 4, name: 'ร้านสถานะผิด', status: 'maybe' },
    ];
    const d = await dry(s, ev, 'vendors', rows);
    eq(statuses(d), [
      [1, 'duplicate', 'มีรายการนี้อยู่แล้ว'],
      [2, 'error', 'ไม่พบหมวด "ดนตรีสมมุติ"'],
      [3, 'error', 'เว็บไซต์ต้องขึ้นต้นด้วย http:// หรือ https://'],
      [4, 'error', 'สถานะเวนเดอร์ไม่ถูกต้อง'],
    ]);
    eq(d.new_categories, ['ดนตรีสมมุติ']);
    const r = await run(s, ev, 'vendors', rows.slice(0, 2), { create_categories: true });
    eq([r.created, r.new_categories, r.counts], [1, ['ดนตรีสมมุติ'], { ok: 1, duplicate: 1, error: 0 }]);
    const g = await s.rpc('wplan_get', { p_event_id: ev });
    const band = g.vendors.find((v) => v.name === 'วงดนตรีสมมุติ');
    const cat = g.categories.find((c) => c.name === 'ดนตรีสมมุติ');
    eq([band.category_id, band.status, band.phone, band.website, band.capacity, band.contact_name, cat.seed_key],
      [cat.id, 'meeting', '02-000-0000', 'https://example.com', 200, 'คุณสมมุติ', null]);
    // ราคา
    const priced = [{ row: 1, name: 'ร้านเค้กสมมุติ', price: '15000.50' }];
    await expectErr(() => dry(s, ev, 'vendors', priced), NO_MONEY, { code: '42501', hint: 'no_money' });
    await expectErr(() => run(s, ev, 'vendors', priced), NO_MONEY, { code: '42501', hint: 'no_money' });
    eq((await dry(s, ev, 'vendors', [{ row: 1, name: 'ร้านเค้กสมมุติ', price: '  ' }])).counts.ok, 1, 'ราคาว่าง = ไม่มีราคา');
    const r2 = await run(m, ev, 'vendors', priced);
    eq(r2.created, 1);
    money((await m.rpc('wplan_get', { p_event_id: ev })).vendors.find((v) => v.name === 'ร้านเค้กสมมุติ').price, 15000.5);
    await expectErr(() => dry(m, ev, 'vendors', [{ row: 1, name: 'ร้านราคาผิด', price: '1.005' }]).then((x) => {
      if (x.rows[0].status === 'error') throw new Error(x.rows[0].message);
    }), 'ราคาที่เสนอใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง');
  });

  test('นำเข้ารายการจ่าย: เวนเดอร์ที่ไม่มี (สร้างให้เมื่ออนุญาต สถานะจองแล้ว) ; หมวดตามเวนเดอร์ ; จ่ายแล้วไม่มีวันที่ = วันนี้ ; ซ้ำ = ชื่อ+ยอด+วันครบกำหนด', async (ctx, st) => {
    const m = st.u.smgr;
    const T = st.today;
    const { event } = await seedEvent(m, { name1: 'นำเข้า', name2: 'จ่ายเงิน' });
    const ev = event.id;
    const c = (await m.rpc('wplan_save_category', { p_event_id: ev, p: { client_id: uuid(), name: 'อาหารสมมุติ' } })).row;
    await m.rpc('wplan_save_vendor', { p_event_id: ev, p: { client_id: uuid(), name: 'ร้านอาหารสมมุติ', category_id: c.id } });
    const old = (await m.rpc('wplan_save_payment', { p_event_id: ev, p: { client_id: uuid(), title: 'มัดจำอาหาร', amount: '10000', due_date: '2099-01-01' } })).row;
    const rows = [
      { row: 1, title: 'มัดจำอาหาร', amount: '10000.00', due_date: '2099-01-01' },
      { row: 2, title: 'มัดจำอาหาร', amount: '10000.00', due_date: '2099-02-01', vendor: '  ร้านอาหารสมมุติ ', paid: true, paid_method: 'transfer' },
      { row: 3, title: 'ค่าช่างแต่งหน้า', amount: 8000, vendor: 'ช่างแต่งหน้าสมมุติ', category: 'แต่งหน้าสมมุติ', paid: false, paid_method: 'cash' },
      { row: 4, title: 'ค่าช่างแต่งหน้า งวด 2', amount: '2000', vendor: 'ช่างแต่งหน้าสมมุติ', paid_date: addDays(T, -2) },
      { row: 5, title: 'ยอดศูนย์', amount: 0 },
      { row: 6, title: 'จ่ายล่วงหน้า', amount: 1, paid_date: addDays(T, 1) },
      { row: 7, title: 'ขัดกัน', amount: 1, paid: false, paid_date: T },
      { row: 8, title: 'ไม่มียอด' },
    ];
    const d0 = await dry(m, ev, 'payments', rows);
    eq(statuses(d0), [
      [1, 'duplicate', 'มีรายการนี้อยู่แล้ว'],
      [2, 'ok', null],
      [3, 'error', 'ไม่พบหมวด "แต่งหน้าสมมุติ"'],
      [4, 'error', 'ไม่พบเวนเดอร์ "ช่างแต่งหน้าสมมุติ"'],
      [5, 'error', 'ยอดเงินต้องมากกว่า 0'],
      [6, 'error', 'วันที่จ่ายต้องไม่เลยวันนี้'],
      [7, 'error', 'แถวนี้ระบุว่ายังไม่จ่าย แต่มีวันที่จ่าย — แก้ช่องใดช่องหนึ่ง'],
      [8, 'error', 'กรุณาใส่ยอดเงิน'],
    ]);
    eq(d0.rows[0].existing_id, old.id);
    const d1 = await dry(m, ev, 'payments', rows.slice(0, 4), { create_categories: true, create_vendors: true });
    eq(d1.counts, { ok: 3, duplicate: 1, error: 0 });
    eq([d1.new_categories, d1.new_vendors], [['แต่งหน้าสมมุติ'], ['ช่างแต่งหน้าสมมุติ']]);
    await expectErr(() => run(st.u.sstaff, ev, 'payments', rows.slice(0, 4)), NO_MONEY, { code: '42501', hint: 'no_money' });
    const r = await run(m, ev, 'payments', rows.slice(0, 4), { create_categories: true, create_vendors: true });
    eq([r.created, r.new_vendors], [3, ['ช่างแต่งหน้าสมมุติ']]);
    const g = await m.rpc('wplan_get', { p_event_id: ev });
    const mua = g.vendors.find((v) => v.name === 'ช่างแต่งหน้าสมมุติ');
    const muaCat = g.categories.find((x) => x.name === 'แต่งหน้าสมมุติ');
    eq([mua.status, mua.category_id, mua.payments_count], ['booked', muaCat.id, 2]);
    const p2 = g.payments.find((p) => p.due_date === '2099-02-01');
    eq([p2.vendor_name, p2.category_id, p2.paid, p2.paid_date, p2.paid_method], ['ร้านอาหารสมมุติ', c.id, true, T, 'transfer']);
    const p3 = g.payments.find((p) => p.title === 'ค่าช่างแต่งหน้า');
    eq([p3.category_id, p3.paid, p3.paid_method], [muaCat.id, false, null], 'ยังไม่จ่าย = ไม่มีวิธีจ่าย');
    const p4 = g.payments.find((p) => p.title === 'ค่าช่างแต่งหน้า งวด 2');
    eq([p4.category_id, p4.paid_date], [muaCat.id, addDays(T, -2)], 'หมวดตามเวนเดอร์ใหม่');
    money(r.summary.money.total.actual, 30000);
    const h = (await m.rpc('wplan_history', { p_event_id: ev, p_entity: 'import' })).rows[0];
    eq([h.money, h.detail], [true, { kind: 'payments', created: 3, duplicates: 1, categories_created: 1, vendors_created: 1 }]);
    eq((await st.u.sstaff.rpc('wplan_history', { p_event_id: ev, p_entity: 'import' })).rows, [], 'พนักงานไม่เห็นประวัตินำเข้ารายการจ่าย');
    // รายการจ่ายที่ยกเลิกไม่นับเป็นรายการซ้ำ
    await m.rpc('wplan_set_payment_cancelled', { p_id: old.id, p_cancelled: true, p_reason: 'ยกเลิกทดสอบ', p_updated_at: old.updated_at });
    eq((await dry(m, ev, 'payments', rows.slice(0, 1))).counts.ok, 1);
  });

  test('นำเข้าลำดับงาน/ของที่ต้องเตรียม: เวลา HH:MM, ซ้ำ = เวลา+กิจกรรม / หมวดของ+ชื่อ ; รหัสรายการเริ่มต้นซ้ำในชุด = ซ้ำ', async (ctx, st) => {
    const s = st.u.sstaff;
    const { event } = await seedEvent(st.u.smgr, { name1: 'ลำดับ', name2: 'ของ' });
    const ev = event.id;
    const d = await dry(s, ev, 'timeline', [
      { row: 1, time_at: '07:09', activity: 'ตักบาตรสมมุติ', phone: '0800000000' },
      { row: 2, time_at: '07:09', activity: 'ตักบาตรสมมุติ' },
      { row: 3, time_at: '08:00', activity: 'ตักบาตรสมมุติ' },
      { row: 4, time_at: '25:00', activity: 'เวลาผิด' },
      { row: 5, activity: 'ไม่มีเวลา', seed_key: 'x01' },
      { row: 6, activity: 'รหัสซ้ำ', seed_key: 'x01' },
      { row: 7, activity: 'รหัสผิด', seed_key: 'X-1' },
    ]);
    eq(statuses(d), [[1, 'ok', null], [2, 'duplicate', 'ซ้ำกับแถวที่ 1'], [3, 'ok', null],
      [4, 'error', 'เวลาเริ่มต้องเป็นเวลาแบบ ชั่วโมง:นาที (เช่น 17:30)'], [5, 'ok', null], [6, 'duplicate', 'ซ้ำกับแถวที่ 5'],
      [7, 'error', 'รหัสรายการเริ่มต้นไม่ถูกต้อง']]);
    const k = await run(s, ev, 'kit', [
      { row: 1, grp: 'docs', name: 'สำเนาบัตรสมมุติ', qty: 2, prepared: true },
      { row: 2, grp: 'beauty', name: 'สำเนาบัตรสมมุติ' },
      { row: 3, name: 'ไม่มีหมวด' },
    ]);
    eq(k.created, 3);
    const g = await s.rpc('wplan_get', { p_event_id: ev });
    eq(g.kit.map((x) => [x.grp, x.name, x.qty, x.prepared]),
      [['beauty', 'สำเนาบัตรสมมุติ', null, false], ['docs', 'สำเนาบัตรสมมุติ', 2, true], ['other', 'ไม่มีหมวด', null, false]]);
    const again = await dry(s, ev, 'kit', [{ row: 1, grp: 'docs', name: 'สำเนาบัตรสมมุติ ' }, { row: 2, grp: 'reception', name: 'สำเนาบัตรสมมุติ' }]);
    eq(statuses(again), [[1, 'duplicate', 'มีรายการนี้อยู่แล้ว'], [2, 'ok', null]]);
  });

  test('ผลของทุกฟังก์ชันอ่านด้วยตัวอ่านของแอป (PLAN_PARSERS ใน contract.ts) ได้ครบ ไม่มีแถวหาย ตัวเลขตรง', async (ctx, st) => {
    const P = st.c.PLAN_PARSERS;
    const m = st.u.smgr;
    const T = st.today;
    const { event } = await seedEvent(m, { name1: 'ตัว', name2: 'อ่าน' });
    const ev = event.id;
    const check = (name, raw) => {
      const parsed = P[name](raw);
      ok(parsed !== null, `${name}: ตัวอ่านคืน null ${JSON.stringify(raw).slice(0, 300)}`);
      return parsed;
    };
    const book = check('wplan_save_settings', await m.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_groom: 80, quota_both: 20 } }));
    eq([book.book.quota_groom, book.book.quota_both], [80, 20]);
    const bud = check('wplan_save_budget', await m.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: '200000.50' } }));
    money(bud.book.budget_total, 200000.5);
    const c = check('wplan_save_category', await m.rpc('wplan_save_category', { p_event_id: ev, p: { client_id: uuid(), name: 'หมวดอ่าน' } }));
    const cb = check('wplan_save_category_budgets', await m.rpc('wplan_save_category_budgets', {
      p_event_id: ev, p: { items: [{ id: c.row.id, updated_at: c.row.updated_at, mode: 'percent', percent: 12.5 }] },
    }));
    eq(cb.categories.length, 1);
    const t = check('wplan_save_task', await m.rpc('wplan_save_task', { p_event_id: ev, p: { client_id: uuid(), period: 'm2', title: 'งานอ่าน', category_id: c.row.id } }));
    eq(t.row.title, 'งานอ่าน');
    const v = check('wplan_save_vendor', await m.rpc('wplan_save_vendor', { p_event_id: ev, p: { client_id: uuid(), name: 'ร้านอ่าน', price: '999.99', category_id: c.row.id } }));
    money(v.row.price, 999.99);
    const p = check('wplan_save_payment', await m.rpc('wplan_save_payment', {
      p_event_id: ev, p: { client_id: uuid(), title: 'จ่ายอ่าน', amount: '1234.56', vendor_id: v.row.id, due_date: addDays(T, -1) },
    }));
    money(p.row.amount, 1234.56);
    const p2 = (await m.rpc('wplan_save_payment', { p_event_id: ev, p: { client_id: uuid(), title: 'จ่ายยกเลิก', amount: 5 } })).row;
    check('wplan_set_payment_cancelled', await m.rpc('wplan_set_payment_cancelled', { p_id: p2.id, p_cancelled: true, p_reason: 'ทดสอบ', p_updated_at: p2.updated_at }));
    const path1 = `${ev}/${uuid()}.png`;
    await m.query(`insert into storage.objects (bucket_id, name) values ('wplan-files', $1)`, [path1]);
    check('wplan_set_payment_file', await m.rpc('wplan_set_payment_file', { p_id: p.row.id, p_slot: 'slip', p_path: path1, p_updated_at: p.row.updated_at }));
    check('wplan_save_timeline', await m.rpc('wplan_save_timeline', { p_event_id: ev, p: { client_id: uuid(), time_at: '09:00', activity: 'กิจกรรมอ่าน' } }));
    const k = check('wplan_save_kit_item', await m.rpc('wplan_save_kit_item', { p_event_id: ev, p: { client_id: uuid(), name: 'ของอ่าน' } }));
    check('wplan_reorder', await m.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'kit', p_ids: uuids([k.row.id]) }));
    const im = check('wplan_import', await m.rpc('wplan_import', { p_event_id: ev, p: { client_id: uuid(), kind: 'kit', dry_run: false, rows: [{ row: 1, name: 'ของนำเข้าอ่าน' }] } }));
    eq(im.created, 1);
    check('wplan_import', await m.rpc('wplan_import', { p_event_id: ev, p: { kind: 'kit', dry_run: true, rows: [{ row: 1, name: 'ของนำเข้าอ่าน' }] } }));
    const k2 = (await m.rpc('wplan_get', { p_event_id: ev })).kit[0];
    check('wplan_delete', await m.rpc('wplan_delete', { p_kind: 'kit', p_id: k2.id, p_updated_at: k2.updated_at }));
    check('wplan_delete', await m.rpc('wplan_delete', { p_kind: 'kit', p_id: k2.id, p_updated_at: k2.updated_at }));
    await st.u.sstaff.rpc('seat_env_record', { p_event_id: ev, p: { client_id: uuid(), giver_name: 'แขกอ่าน', amount: 700 } });
    const rawGet = await m.rpc('wplan_get', { p_event_id: ev });
    const b = check('wplan_get', rawGet);
    for (const key of ['categories', 'tasks', 'vendors', 'payments', 'timeline', 'kit']) {
      eq(b[key].length, rawGet[key].length, `${key} ไม่มีแถวหาย`);
    }
    eq(b.access, rawGet.access);
    const sm = b.summary.money;
    ok(sm, 'summary.money');
    money(sm.total.actual, 1234.56);
    money(sm.total.overdue, 1234.56);
    money(sm.by_category[0].budget, 25000.06); // 200,000.50 × 12.5% = 25,000.0625 → 25,000.06
    money(sm.envelope.sum, 700);
    money(sm.envelope.net, 700 - 1234.56);
    eq([sm.unpaid_count, sm.cancelled_count, sm.alerts.length], [1, 1, 1]);
    eq(b.summary.tasks.by_period.length, 10);
    eq(b.payments.find((x) => x.id === p.row.id).slip_path, path1);
    const hist = check('wplan_history', await m.rpc('wplan_history', { p_event_id: ev }));
    eq(hist.rows.length, (await m.rpc('wplan_history', { p_event_id: ev })).rows.length);
    // มุมมองพนักงาน (ไม่เห็นยอด) อ่านได้เหมือนกัน
    const raw2 = await st.u.sstaff.rpc('wplan_get', { p_event_id: ev });
    const b2 = check('wplan_get', raw2);
    eq([b2.access.can_money, b2.payments.length, b2.summary.money], [false, 0, null]);
    eq(b2.vendors.length, raw2.vendors.length);
  });
}
