// supabase-fix-33 แท็บ "วางแผนงาน": สิทธิ์ทุกบทบาท × 16 ฟังก์ชัน · งานเก็บถาวร/ลบข้อมูลส่วนตัว/ปิดงาน · ใครเห็นยอดเงิน
//   ส่งซ้ำ (client_id เดิม) · เครื่องอื่นแก้ก่อน · ชื่อหมวดซ้ำ · หมวด/เวนเดอร์ที่ยังใช้อยู่ · ลบซ้ำ · เรียงลำดับ · เพดานต่องาน
//   ไฟล์สลิป/ใบเสร็จ (ถัง wplan-files: path, สิทธิ์ดู/อัปโหลด, แนบเข้ารายการ) · ประวัติ (แถวยอดเงินเห็นเฉพาะคนที่เห็นยอด)
// ชื่อทั้งหมดในไฟล์นี้แต่งขึ้น
import { eq, ok, expectErr, uuid } from '../run.mjs';
import { makeUsers, seedEvent, uuids } from './lib/seat.js';

const NO_PERM = 'ไม่มีสิทธิ์ใช้งานระบบผังงานแต่ง';
const MGR_ONLY = 'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น';
const NO_MONEY = 'ยอดเงินของงานนี้ดูได้เฉพาะผู้จัดการ หรือเมื่อผู้จัดการเปิด "ให้พนักงานเห็นยอดเงิน" ในแท็บจัดการซอง';
const ARCHIVED = 'งานนี้ถูกเก็บถาวรแล้ว — เปิดกลับก่อนแก้ไข';
const PURGED = 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว แก้ไขไม่ได้';
const CONFLICT = 'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดใหม่';
const INVALID = 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
// คนที่ไม่เห็นยอดเงิน ลบหมวด/เวนเดอร์ที่มีรายการจ่าย/งบ/ราคาผูกอยู่ = ข้อความกลางๆ ข้อความเดียว (ไม่บอกจำนวน ไม่บอกชนิด)
const GENERIC_CAT = 'หมวดนี้ยังมีรายการใช้อยู่ — ย้ายรายการออกหรือซ่อนหมวดแทน';
const GENERIC_VEN = 'เวนเดอร์นี้ยังมีข้อมูลที่ผูกอยู่ — เปลี่ยนสถานะเป็น "ไม่เลือก" แทนการลบ';
const RLS = /row-level security/;
const FNS = ['wplan_get', 'wplan_history', 'wplan_save_settings', 'wplan_save_budget', 'wplan_save_category',
  'wplan_save_category_budgets', 'wplan_save_task', 'wplan_save_vendor', 'wplan_save_payment', 'wplan_set_payment_cancelled',
  'wplan_set_payment_file', 'wplan_save_timeline', 'wplan_save_kit_item', 'wplan_delete', 'wplan_reorder', 'wplan_import'];

const cat = (u, ev, p) => u.rpc('wplan_save_category', { p_event_id: ev, p });
const task = (u, ev, p) => u.rpc('wplan_save_task', { p_event_id: ev, p });
const vendor = (u, ev, p) => u.rpc('wplan_save_vendor', { p_event_id: ev, p });
const pay = (u, ev, p) => u.rpc('wplan_save_payment', { p_event_id: ev, p });
const line = (u, ev, p) => u.rpc('wplan_save_timeline', { p_event_id: ev, p });
const kit = (u, ev, p) => u.rpc('wplan_save_kit_item', { p_event_id: ev, p });
const del = (u, kind, id, v) => u.rpc('wplan_delete', { p_kind: kind, p_id: id, p_updated_at: v });
const get = (u, ev) => u.rpc('wplan_get', { p_event_id: ev });
const upload = (s, name) => s.query(`insert into storage.objects (bucket_id, name) values ('wplan-files', $1)`, [name]);
const visible = async (s, name) =>
  (await s.all(`select o.name from storage.objects as o where o.bucket_id = 'wplan-files' and o.name = $1`, [name])).length;

// ทุกฟังก์ชันพร้อมอาร์กิวเมนต์ที่ผ่านด่านรูปแบบ (ทดสอบสิทธิ์อย่างเดียว)
function calls(ev, x) {
  return [
    ['wplan_get', { p_event_id: ev }],
    ['wplan_history', { p_event_id: ev }],
    ['wplan_save_settings', { p_event_id: ev, p: { quota_groom: 1 } }],
    ['wplan_save_budget', { p_event_id: ev, p: { budget_total: 1 } }],
    ['wplan_save_category', { p_event_id: ev, p: { client_id: uuid(), name: 'หมวดสิทธิ์' } }],
    ['wplan_save_category_budgets', { p_event_id: ev, p: { items: [{ id: x, updated_at: 'x', mode: 'none' }] } }],
    ['wplan_save_task', { p_event_id: ev, p: { client_id: uuid(), period: 'm6', title: 'งานสิทธิ์' } }],
    ['wplan_save_vendor', { p_event_id: ev, p: { client_id: uuid(), name: 'เวนเดอร์สิทธิ์' } }],
    ['wplan_save_payment', { p_event_id: ev, p: { client_id: uuid(), title: 'จ่ายสิทธิ์', amount: 1 } }],
    ['wplan_set_payment_cancelled', { p_id: x, p_cancelled: true, p_reason: 'ทดสอบสิทธิ์', p_updated_at: 'x' }],
    ['wplan_set_payment_file', { p_id: x, p_slot: 'slip', p_path: '', p_updated_at: 'x' }],
    ['wplan_save_timeline', { p_event_id: ev, p: { client_id: uuid(), activity: 'กิจกรรมสิทธิ์' } }],
    ['wplan_save_kit_item', { p_event_id: ev, p: { client_id: uuid(), name: 'ของสิทธิ์' } }],
    ['wplan_delete', { p_kind: 'task', p_id: x, p_updated_at: 'x' }],
    ['wplan_reorder', { p_event_id: ev, p_kind: 'category', p_ids: uuids([x]) }],
    ['wplan_import', { p_event_id: ev, p: { kind: 'kit', dry_run: true, rows: [{ row: 1, name: 'ของสิทธิ์' }] } }],
  ];
}

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.ev = (await seedEvent(st.u.smgr, { name1: 'สิทธิ์', name2: 'วางแผน' })).event;
}

export function register(test) {
  test('สิทธิ์: 16 ฟังก์ชัน × ผู้ใช้ที่ไม่มีสิทธิ์ผังงาน = ปฏิเสธ (42501) ; anon / service_role เรียกไม่ได้ ; พนักงาน/ผู้จัดการ/แอดมินผ่านด่านสิทธิ์', async (ctx, st) => {
    const list = calls(st.ev.id, uuid());
    eq(list.map((c) => c[0]), FNS, 'ครบ 16 ตัว');
    for (const who of ['none', 'newcute', 'rental', 'wedding']) {
      for (const [fn, args] of list) {
        await expectErr(() => st.u[who].rpc(fn, args), NO_PERM, { code: '42501' })
          .catch((e) => { throw new Error(`${who} ${fn}: ${e.message}`); });
      }
    }
    for (const [fn, args] of list) {
      await expectErr(() => ctx.anon.rpc(fn, args), 'permission denied', { code: '42501' });
      await expectErr(() => ctx.service.rpc(fn, args), 'permission denied', { code: '42501' });
      for (const who of ['smgr', 'admin']) {
        try { await st.u[who].rpc(fn, args); } catch (e) { ok(e.code !== '42501', `${who} ${fn} โดนปฏิเสธสิทธิ์ (${e.message})`); }
      }
    }
    // พนักงาน (ยังไม่เปิดให้เห็นยอดเงิน): ทุกตัวที่ไม่เกี่ยวกับเงินผ่านด่านสิทธิ์
    const money = new Set(['wplan_save_budget', 'wplan_save_category_budgets', 'wplan_save_payment']);
    for (const [fn, args] of list) {
      if (money.has(fn)) {
        await expectErr(() => st.u.sstaff.rpc(fn, args), NO_MONEY, { code: '42501', hint: 'no_money' });
      } else {
        try { await st.u.sstaff.rpc(fn, args); } catch (e) { ok(e.code !== '42501', `พนักงาน ${fn} โดนปฏิเสธสิทธิ์ (${e.message})`); }
      }
    }
  });

  test('พนักงานผังงาน: เพิ่ม/แก้/ลบ หมวด เช็คลิสต์ เวนเดอร์ ลำดับงาน ของที่ต้องเตรียม + โควตาแขก ; โหลดกลับได้ครบ', async (ctx, st) => {
    const { event } = await seedEvent(st.u.sstaff, { name1: 'พนักงาน', name2: 'แก้ได้' });
    const ev = event.id;
    const s = st.u.sstaff;
    const c = (await cat(s, ev, { client_id: uuid(), name: '  หมวด  ทดสอบ  ' })).row;
    eq(c.name, 'หมวด  ทดสอบ'); // ตัดหัวท้ายเหมือนช่องข้อความอื่นของระบบ
    eq([c.budget_mode, c.budget_percent, c.budget_amount], [null, null, null], 'ไม่เห็นยอดเงิน = งบหมวดว่าง');
    const c2 = (await cat(s, ev, { id: c.id, updated_at: c.updated_at, name: 'หมวดทดสอบ', hidden: true })).row;
    eq([c2.name, c2.hidden], ['หมวดทดสอบ', true]);
    const t = await task(s, ev, { client_id: uuid(), period: 'm4', title: 'จองช่างภาพสมมุติ', category_id: c.id, owner: 'other', owner_other: 'ญาติสมมุติ' });
    eq([t.already_saved, t.row.owner, t.row.owner_other, t.row.status, t.row.sort], [false, 'other', 'ญาติสมมุติ', 'todo', 10]);
    ok(t.summary && t.summary.tasks.total === 1 && t.summary.money === null, JSON.stringify(t.summary));
    const t2 = (await task(s, ev, { id: t.row.id, updated_at: t.row.updated_at, status: 'done', owner: 'bride' })).row;
    eq([t2.status, t2.owner, t2.owner_other], ['done', 'bride', null]);
    ok(t2.done_at, 'done_at');
    const t3 = (await task(s, ev, { id: t2.id, updated_at: t2.updated_at, status: 'doing' })).row;
    eq(t3.done_at, null);
    await expectErr(() => task(s, ev, { client_id: uuid(), period: 'm4', title: 'ไม่มีผู้รับผิดชอบ', owner: 'other' }), 'กรุณาใส่ชื่อผู้รับผิดชอบ');
    await expectErr(() => task(s, ev, { client_id: uuid(), title: 'ไม่มีช่วง' }), 'กรุณาเลือกช่วงเวลา');
    await expectErr(() => task(s, ev, { client_id: uuid(), period: 'm5', title: 'ช่วงผิด' }), 'ช่วงเวลาไม่ถูกต้อง');
    const v = (await vendor(s, ev, { client_id: uuid(), name: 'ร้านเค้กสมมุติ', phone: '081-000-0000', website: 'https://example.com/cake', status: 'quote', capacity: 300 })).row;
    eq([v.name, v.status, v.phone, v.price, v.payments_count], ['ร้านเค้กสมมุติ', 'quote', '081-000-0000', null, null]);
    await expectErr(() => vendor(s, ev, { client_id: uuid(), name: 'ลิงก์แปลก', website: 'javascript:alert(1)' }), 'เว็บไซต์ต้องขึ้นต้นด้วย http:// หรือ https://');
    await expectErr(() => vendor(s, ev, { client_id: uuid(), name: 'เบอร์แปลก', phone: '08x' }), 'เบอร์โทรใส่ได้เฉพาะตัวเลข');
    const v2 = (await vendor(s, ev, { id: v.id, updated_at: v.updated_at, status: 'booked', note: 'จองแล้ว' })).row;
    eq([v2.status, v2.note], ['booked', 'จองแล้ว']);
    const l = (await line(s, ev, { client_id: uuid(), time_at: '06:30', time_end: '07:15', activity: 'พิธีสงฆ์สมมุติ', phone: '0810000000' })).row;
    eq([l.time_at, l.time_end, l.activity], ['06:30', '07:15', 'พิธีสงฆ์สมมุติ']);
    const k = (await kit(s, ev, { client_id: uuid(), grp: 'docs', name: 'ทะเบียนสมรสสมมุติ', qty: 2 })).row;
    eq([k.grp, k.qty, k.prepared, k.sort], ['docs', 2, false, 10]);
    const k2 = (await kit(s, ev, { id: k.id, updated_at: k.updated_at, prepared: true, grp: 'ceremony' })).row;
    eq([k2.grp, k2.prepared, k2.sort], ['ceremony', true, 10]);
    const book = await s.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_groom: 150, quota_bride: 180, settings_at: null } });
    eq([book.book.quota_groom, book.book.quota_bride, book.book.quota_both, book.book.settings_by_name], [150, 180, null, 'พนักงานผังงาน']);
    const all = await get(s, ev);
    eq(all.access, { view: 'own', can_money: false, can_edit: true, is_manager: false, locked: false, lock_reason: null });
    eq([all.categories.length, all.tasks.length, all.vendors.length, all.timeline.length, all.kit.length, all.payments.length], [1, 1, 1, 1, 1, 0]);
    eq(all.tasks[0].updated_by_name, 'พนักงานผังงาน');
    ok(/^\d{4}-\d{2}-\d{2}$/.test(all.today) && all.server_now, 'today/server_now');
    // ลบได้ทั้งหมด (หมวดต้องว่างก่อน)
    await del(s, 'task', t3.id, t3.updated_at);
    const vNow = all.vendors[0];
    await vendor(s, ev, { id: vNow.id, updated_at: vNow.updated_at, category_id: c.id });
    // พนักงานไม่เห็นยอดเงิน: ข้อความบอกเฉพาะจำนวนที่ตัวเองเห็น (ไม่มีจำนวนรายการจ่าย)
    const inUse = await expectErr(() => del(s, 'category', c2.id, c2.updated_at),
      'หมวดนี้ยังมีรายการใช้อยู่ (เช็คลิสต์ 0 · เวนเดอร์ 1) — ย้ายรายการออกหรือซ่อนหมวดแทน', { hint: 'category_in_use' });
    ok(!inUse.message.includes('รายการจ่ายเงิน'), inUse.message);
    const vv = (await get(s, ev)).vendors[0];
    await del(s, 'vendor', vv.id, vv.updated_at);
    const r = await del(s, 'category', c2.id, c2.updated_at);
    eq([r.kind, r.already], ['category', false]);
    ok(r.summary, 'summary');
    await del(s, 'timeline', l.id, l.updated_at);
    await del(s, 'kit', k2.id, k2.updated_at);
    const again = await del(s, 'kit', k2.id, k2.updated_at);
    eq(again, { kind: 'kit', id: k2.id, already: true, summary: null });
    const empty = await get(s, ev);
    eq([empty.categories, empty.tasks, empty.vendors, empty.timeline, empty.kit], [[], [], [], [], []]);
    await expectErr(() => del(s, 'payment', uuid(), 'x'), INVALID);
  });

  test('งานเก็บถาวร: โหลดได้ (ล็อก) แต่บันทึกทุกอย่างไม่ได้ ; ลบข้อมูลส่วนตัวแล้ว: ล็อกด้วยข้อความลบข้อมูลส่วนตัว ; ปิดงานแล้วยังแก้ได้', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'เก็บ', name2: 'ถาวร' });
    const ev = event.id;
    const c = (await cat(st.u.smgr, ev, { client_id: uuid(), name: 'หมวดก่อนเก็บ' })).row;
    const t = (await task(st.u.smgr, ev, { client_id: uuid(), period: 'w2', title: 'งานก่อนเก็บ' })).row;
    const p = (await pay(st.u.smgr, ev, { client_id: uuid(), title: 'จ่ายก่อนเก็บ', amount: 100 })).row;
    await st.u.smgr.rpc('seat_set_event_archived', { p_id: ev, p_archived: true });
    const g = await get(st.u.sstaff, ev);
    eq([g.access.locked, g.access.can_edit, g.access.lock_reason], [true, false, 'archived']);
    const writes = (u) => [
      () => cat(u, ev, { client_id: uuid(), name: 'หมวดใหม่' }),
      () => cat(u, ev, { id: c.id, updated_at: c.updated_at, name: 'เปลี่ยนชื่อ' }),
      () => task(u, ev, { client_id: uuid(), period: 'm6', title: 'งานใหม่' }),
      () => task(u, ev, { id: t.id, updated_at: t.updated_at, status: 'done' }),
      () => vendor(u, ev, { client_id: uuid(), name: 'เวนเดอร์ใหม่' }),
      () => line(u, ev, { client_id: uuid(), activity: 'กิจกรรมใหม่' }),
      () => kit(u, ev, { client_id: uuid(), name: 'ของใหม่' }),
      () => u.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_both: 5 } }),
      () => del(u, 'task', t.id, t.updated_at),
      () => u.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'category', p_ids: uuids([c.id]) }),
      () => u.rpc('wplan_import', { p_event_id: ev, p: { kind: 'kit', dry_run: true, rows: [{ row: 1, name: 'ของนำเข้า' }] } }),
    ];
    const moneyWrites = (u) => [
      () => u.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: 10 } }),
      () => pay(u, ev, { client_id: uuid(), title: 'จ่ายใหม่', amount: 1 }),
      () => pay(u, ev, { id: p.id, updated_at: p.updated_at, amount: 2 }),
      () => u.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: true, p_reason: 'ทดสอบ', p_updated_at: p.updated_at }),
      () => u.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'slip', p_path: '', p_updated_at: p.updated_at }),
      () => u.rpc('wplan_save_category_budgets', { p_event_id: ev, p: { items: [{ id: c.id, updated_at: c.updated_at, mode: 'amount', amount: 5 }] } }),
    ];
    for (const w of [...writes(st.u.sstaff), ...writes(st.u.smgr), ...moneyWrites(st.u.smgr)]) await expectErr(w, ARCHIVED);
    // ส่งซ้ำของที่บันทึกไปแล้ว (client_id เดิม) ยังได้ผลเดิม (อ่านอย่างเดียว)
    await st.u.smgr.rpc('seat_set_event_archived', { p_id: ev, p_archived: false });
    const cid = uuid();
    const made = await task(st.u.sstaff, ev, { client_id: cid, period: 'm1', title: 'ส่งซ้ำตอนเก็บถาวร' });
    await st.u.smgr.rpc('seat_set_event_archived', { p_id: ev, p_archived: true });
    const replay = await task(st.u.sstaff, ev, { client_id: cid, period: 'm1', title: 'ส่งซ้ำตอนเก็บถาวร' });
    eq([replay.already_saved, replay.row.id], [true, made.row.id]);
    await st.u.smgr.rpc('seat_set_event_archived', { p_id: ev, p_archived: false });
    // ลบข้อมูลส่วนตัวแล้ว (จำลองในฐานข้อมูลทดสอบ — ฟังก์ชันจริงต้องรอหลังวันงาน)
    await ctx.pg.query(`update public.seat_events set purged_at = now() where id = $1`, [ev]);
    const g2 = await get(st.u.smgr, ev);
    eq([g2.access.locked, g2.access.lock_reason, g2.access.can_edit], [true, 'purged', false]);
    for (const w of [...writes(st.u.sstaff), ...moneyWrites(st.u.smgr)]) await expectErr(w, PURGED);
    await ctx.pg.query(`update public.seat_events set purged_at = null, status = 'closed' where id = $1`, [ev]);
    // ปิดงานแล้ว (status closed) ยังแก้แผนได้ (เช่น เก็บยอดจ่ายหลังงาน)
    const g3 = await get(st.u.sstaff, ev);
    eq([g3.access.locked, g3.access.can_edit], [false, true]);
    const t2 = await task(st.u.sstaff, ev, { id: t.id, updated_at: t.updated_at, status: 'done' });
    eq(t2.row.status, 'done');
    await pay(st.u.smgr, ev, { id: p.id, updated_at: p.updated_at, paid: true });
  });

  test('ยอดเงิน: พนักงาน (ยังไม่เปิดให้เห็นยอด) ไม่เห็นงบ/รายการจ่าย/ราคา/สรุปเงิน และแก้ไม่ได้ (hint no_money) ; ผู้จัดการเปิดให้เห็น → เห็น/แก้ได้', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'เงิน', name2: 'ลับ' });
    const ev = event.id;
    const m = st.u.smgr;
    const s = st.u.sstaff;
    await m.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: '100000', budget_at: null } });
    const c = (await cat(m, ev, { client_id: uuid(), name: 'หมวดเงิน' })).row;
    const cb = await m.rpc('wplan_save_category_budgets', { p_event_id: ev, p: { items: [{ id: c.id, updated_at: c.updated_at, mode: 'percent', percent: '10' }] } });
    const c1 = cb.categories[0];
    eq([c1.budget_mode, Number(c1.budget_percent)], ['percent', 10]);
    const v = (await vendor(m, ev, { client_id: uuid(), name: 'ร้านแพงสมมุติ', price: '45000.50' })).row;
    const p = (await pay(m, ev, { client_id: uuid(), title: 'มัดจำเงินลับ', amount: '1500.25', vendor_id: v.id })).row;
    eq(p.category_id, null);
    const g = await get(s, ev);
    eq([g.access.can_money, g.access.view], [false, 'own']);
    eq([g.payments, g.book.budget_total, g.summary.money], [[], null, null]);
    eq([g.categories[0].budget_mode, g.categories[0].budget_percent, g.categories[0].budget_amount], [null, null, null]);
    eq([g.vendors[0].price, g.vendors[0].payments_count], [null, null]);
    const hint = { code: '42501', hint: 'no_money' };
    await expectErr(() => s.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: 1 } }), NO_MONEY, hint);
    await expectErr(() => pay(s, ev, { client_id: uuid(), title: 'จ่ายลับ', amount: 1 }), NO_MONEY, hint);
    await expectErr(() => pay(s, ev, { id: p.id, updated_at: p.updated_at, note: 'แอบแก้' }), NO_MONEY, hint);
    await expectErr(() => s.rpc('wplan_save_category_budgets', { p_event_id: ev, p: { items: [{ id: c.id, updated_at: c1.updated_at, mode: 'none' }] } }), NO_MONEY, hint);
    await expectErr(() => vendor(s, ev, { client_id: uuid(), name: 'ร้านราคาลับ', price: 10 }), NO_MONEY, hint);
    await expectErr(() => vendor(s, ev, { id: v.id, updated_at: v.updated_at, price: null }), NO_MONEY, hint);
    await expectErr(() => s.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: true, p_reason: 'ทดสอบ', p_updated_at: p.updated_at }), NO_MONEY, hint);
    await expectErr(() => s.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'slip', p_path: '', p_updated_at: p.updated_at }), NO_MONEY, hint);
    await expectErr(() => s.rpc('wplan_history', { p_event_id: ev, p_entity: 'payment' }), NO_MONEY, hint);
    await expectErr(() => s.rpc('wplan_import', { p_event_id: ev, p: { kind: 'payments', dry_run: true, rows: [{ row: 1, title: 'x', amount: 1 }] } }), NO_MONEY, hint);
    // ลบหมวดที่มีงบ / เวนเดอร์ที่มีรายการจ่าย+ราคา: ปฏิเสธด้วยข้อความกลางๆ (ไม่บอกว่ามีงบ / รายการจ่าย / ราคา)
    eq((await expectErr(() => del(s, 'category', c1.id, c1.updated_at), GENERIC_CAT, { code: 'P0001', hint: 'category_in_use' })).message, GENERIC_CAT);
    eq((await expectErr(() => del(s, 'vendor', v.id, v.updated_at), GENERIC_VEN, { code: 'P0001', hint: 'vendor_in_use' })).message, GENERIC_VEN);
    // พนักงานแก้ช่องอื่นของเวนเดอร์ที่มีราคาได้ (ราคาเดิมไม่หาย)
    const v2 = (await vendor(s, ev, { id: v.id, updated_at: v.updated_at, status: 'booked' })).row;
    eq([v2.status, v2.price], ['booked', null]);
    // ประวัติ: พนักงานไม่เห็นแถวยอดเงิน
    const h = await s.rpc('wplan_history', { p_event_id: ev });
    ok(h.rows.length > 0 && h.rows.every((r) => r.money === false), JSON.stringify(h.rows));
    ok(!JSON.stringify(h).includes('1500.25') && !JSON.stringify(h).includes('45000.5'), 'ยอดเงินหลุดในประวัติ');
    const hm = await m.rpc('wplan_history', { p_event_id: ev });
    ok(hm.rows.some((r) => r.money && r.entity === 'payment'), 'ผู้จัดการเห็นประวัติรายการจ่าย');
    ok(hm.rows.some((r) => r.money && r.entity === 'vendor' && Number(r.detail.price) === 45000.5), 'ประวัติราคาเวนเดอร์');
    eq(hm.rows.map((r) => r.id), [...hm.rows.map((r) => r.id)].sort((a, b) => b - a), 'ล่าสุดก่อน');
    const hp = await m.rpc('wplan_history', { p_event_id: ev, p_entity: 'payment', p_entity_id: p.id });
    eq(hp.rows.map((r) => r.action), ['create']);
    await expectErr(() => m.rpc('wplan_history', { p_event_id: ev, p_entity: 'guest' }), INVALID);
    // แอดมินเห็นเสมอ
    eq((await get(st.u.admin, ev)).access.can_money, true);
    // ผู้จัดการเปิด "ให้พนักงานเห็นยอดเงิน" ในแท็บซอง
    await m.rpc('seat_env_save_settings', { p_event_id: ev, p: { staff_see_all: true } });
    const g2 = await get(s, ev);
    eq([g2.access.can_money, g2.access.view, g2.payments.length, Number(g2.book.budget_total), Number(g2.vendors[0].price)], [true, 'all', 1, 100000, 45000.5]);
    eq(g2.vendors[0].payments_count, 1);
    ok(g2.summary.money, 'summary.money');
    const p2 = (await pay(s, ev, { id: p.id, updated_at: p.updated_at, note: 'พนักงานแก้ได้แล้ว' })).row;
    eq(p2.note, 'พนักงานแก้ได้แล้ว');
    eq(p2.updated_by_name, 'พนักงานผังงาน');
    // งานอื่นยังปิดอยู่
    const { event: other } = await seedEvent(m, { name1: 'งาน', name2: 'อื่น' });
    eq((await get(s, other.id)).access.can_money, false);
    await m.rpc('seat_env_save_settings', { p_event_id: ev, p: { staff_see_all: false } });
    eq((await get(s, ev)).payments, []);
  });

  test('ไม่เห็นยอดเงิน: ข้อความปฏิเสธการลบหมวด/เวนเดอร์ไม่บอกจำนวนรายการจ่าย และแยกไม่ออกว่าเป็นรายการจ่ายหรืองบ/ราคา', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'ลบ', name2: 'ไม่เห็นยอด' });
    const ev = event.id;
    const m = st.u.smgr;
    const s = st.u.sstaff;
    // หมวดที่มีแต่รายการจ่าย 3 รายการ (1 รายการยกเลิกแล้ว) + เวนเดอร์ที่มีแต่รายการจ่าย
    const c = (await cat(m, ev, { client_id: uuid(), name: 'หมวดลับสมมุติ' })).row;
    const v = (await vendor(m, ev, { client_id: uuid(), name: 'ร้านสมมุติลับ' })).row;
    const ps = [];
    for (let i = 0; i < 3; i++) {
      ps.push((await pay(m, ev, { client_id: uuid(), title: `มัดจำลับ ${i + 1}`, amount: 1000 + i, category_id: c.id, vendor_id: v.id })).row);
    }
    await m.rpc('wplan_set_payment_cancelled', { p_id: ps[0].id, p_cancelled: true, p_reason: 'ยกเลิกทดสอบ', p_updated_at: ps[0].updated_at });
    // หมวดที่มีแต่งบ (ไม่มีรายการใช้) + เวนเดอร์ที่มีแต่ราคา
    await m.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: 50000, budget_at: null } });
    const cb0 = (await cat(m, ev, { client_id: uuid(), name: 'หมวดมีงบลับ' })).row;
    const cb = (await m.rpc('wplan_save_category_budgets', { p_event_id: ev, p: { items: [{ id: cb0.id, updated_at: cb0.updated_at, mode: 'amount', amount: 2500 }] } }))
      .categories.find((x) => x.id === cb0.id);
    const vp = (await vendor(m, ev, { client_id: uuid(), name: 'ร้านมีราคาลับ', price: 9000 })).row;

    const g = await get(s, ev);
    eq([g.access.can_money, g.payments, g.vendors.map((x) => x.payments_count), g.categories.map((x) => x.budget_mode)],
      [false, [], [null, null], [null, null]]);
    const msgs = [];
    for (const x of [c, cb]) {
      const cur = g.categories.find((y) => y.id === x.id);
      const err = await expectErr(() => del(s, 'category', cur.id, cur.updated_at), GENERIC_CAT, { code: 'P0001', hint: 'category_in_use' });
      msgs.push(err.message);
    }
    for (const x of [v, vp]) {
      const cur = g.vendors.find((y) => y.id === x.id);
      const err = await expectErr(() => del(s, 'vendor', cur.id, cur.updated_at), GENERIC_VEN, { code: 'P0001', hint: 'vendor_in_use' });
      msgs.push(err.message);
    }
    // หมวดที่มีรายการจ่าย = หมวดที่มีงบ ; เวนเดอร์ที่มีรายการจ่าย = เวนเดอร์ที่มีราคา (ข้อความเดียวกันทุกตัวอักษร)
    eq(msgs, [GENERIC_CAT, GENERIC_CAT, GENERIC_VEN, GENERIC_VEN]);
    msgs.forEach((t) => ok(!/[0-9๐-๙]/.test(t) && !t.includes('รายการจ่าย') && !t.includes('งบ') && !t.includes('ราคา'), t));
    // ผู้จัดการ (เห็นยอด) ยังได้ข้อความเต็มพร้อมจำนวน (รวมรายการที่ยกเลิก)
    const gm = await get(m, ev);
    const cm = gm.categories.find((y) => y.id === c.id);
    await expectErr(() => del(m, 'category', cm.id, cm.updated_at),
      'หมวดนี้ยังมีรายการใช้อยู่ (เช็คลิสต์ 0 · เวนเดอร์ 0 · รายการจ่ายเงิน 3) — ย้ายรายการออกหรือซ่อนหมวดแทน', { hint: 'category_in_use' });
    const vm = gm.vendors.find((y) => y.id === v.id);
    await expectErr(() => del(m, 'vendor', vm.id, vm.updated_at), 'เวนเดอร์นี้มีรายการจ่ายเงินอยู่', { hint: 'vendor_in_use' });
    // ผู้จัดการลบหมวดที่มีแค่งบ / เวนเดอร์ที่มีแค่ราคาได้ ; พนักงานที่ผู้จัดการเปิดให้เห็นยอดก็ลบได้
    eq((await del(m, 'category', cb.id, gm.categories.find((y) => y.id === cb.id).updated_at)).already, false);
    await m.rpc('seat_env_save_settings', { p_event_id: ev, p: { staff_see_all: true } });
    const gs = await get(s, ev);
    eq(gs.access.can_money, true);
    eq((await del(s, 'vendor', vp.id, gs.vendors.find((y) => y.id === vp.id).updated_at)).already, false);
    const cs = gs.categories.find((y) => y.id === c.id);
    await expectErr(() => del(s, 'category', cs.id, cs.updated_at), 'รายการจ่ายเงิน 3', { hint: 'category_in_use' });
  });

  test('ส่งซ้ำ client_id เดิม = รายการเดิม (already_saved) ไม่เพิ่มแถว ; client_id ของงานอื่น / ส่งทั้ง id และ client_id = ข้อมูลไม่ถูกต้อง', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'ส่ง', name2: 'ซ้ำ' });
    const ev = event.id;
    const { event: other } = await seedEvent(st.u.smgr, { name1: 'อีก', name2: 'งาน' });
    const m = st.u.smgr;
    const cases = [
      [cat, { name: 'หมวดส่งซ้ำ' }, 'wplan_categories'],
      [task, { period: 'day', title: 'งานส่งซ้ำ' }, 'wplan_tasks'],
      [vendor, { name: 'เวนเดอร์ส่งซ้ำ', price: 100 }, 'wplan_vendors'],
      [pay, { title: 'จ่ายส่งซ้ำ', amount: '99.99' }, 'wplan_payments'],
      [line, { activity: 'กิจกรรมส่งซ้ำ' }, 'wplan_timeline'],
      [kit, { name: 'ของส่งซ้ำ' }, 'wplan_kit_items'],
    ];
    for (const [fn, p, tbl] of cases) {
      const cid = uuid();
      const a = await fn(m, ev, { client_id: cid, ...p });
      const b = await fn(m, ev, { client_id: cid, ...p });
      eq([a.already_saved, b.already_saved, b.row.id, b.row.updated_at], [false, true, a.row.id, a.row.updated_at], tbl);
      eq((await ctx.pg.one(`select count(*)::int as n from public.${tbl} where client_id = $1`, [cid])).n, 1, tbl);
      await expectErr(() => fn(m, other.id, { client_id: cid, ...p }), INVALID);
      await expectErr(() => fn(m, ev, { client_id: uuid(), id: a.row.id, ...p }), INVALID);
      await expectErr(() => fn(m, ev, { ...p }), INVALID);
      await expectErr(() => fn(m, ev, { client_id: 'ไม่ใช่รหัส', ...p }), INVALID);
      // แก้ผ่านงานอื่น = ไม่ถูกต้อง ; ไม่พบ = not_found
      await expectErr(() => fn(m, other.id, { id: a.row.id, updated_at: a.row.updated_at }), INVALID);
      await expectErr(() => fn(m, ev, { id: uuid(), updated_at: a.row.updated_at }), 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)', { hint: 'not_found' });
    }
    // ส่งของเดิมโดยไม่เปลี่ยนอะไร = ไม่บันทึก ไม่ขึ้นประวัติ
    const t = (await task(m, ev, { client_id: uuid(), period: 'w1', title: 'ไม่เปลี่ยน' })).row;
    const logs = async () => (await ctx.pg.one(`select count(*)::int as n from public.wplan_logs where event_id = $1`, [ev])).n;
    const n0 = await logs();
    const same = await task(m, ev, { id: t.id, updated_at: t.updated_at, title: 'ไม่เปลี่ยน', period: 'w1' });
    eq([same.already_saved, same.row.updated_at], [false, t.updated_at]);
    eq(await logs(), n0);
  });

  test('เครื่องอื่นแก้ก่อน: แถวต่างๆ ใช้ updated_at ; โควตา/งบตั้งต้นใช้ settings_at/budget_at (hint version_conflict)', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'แก้', name2: 'ชน' });
    const ev = event.id;
    const m = st.u.smgr;
    const c = (await cat(m, ev, { client_id: uuid(), name: 'หมวดชน' })).row;
    const t = (await task(m, ev, { client_id: uuid(), period: 'm8', title: 'งานชน' })).row;
    const v = (await vendor(m, ev, { client_id: uuid(), name: 'เวนเดอร์ชน' })).row;
    const p = (await pay(m, ev, { client_id: uuid(), title: 'จ่ายชน', amount: 10 })).row;
    const l = (await line(m, ev, { client_id: uuid(), activity: 'กิจกรรมชน' })).row;
    const k = (await kit(m, ev, { client_id: uuid(), name: 'ของชน' })).row;
    await cat(m, ev, { id: c.id, updated_at: c.updated_at, name: 'หมวดชน 2' });
    await task(m, ev, { id: t.id, updated_at: t.updated_at, title: 'งานชน 2' });
    await vendor(m, ev, { id: v.id, updated_at: v.updated_at, name: 'เวนเดอร์ชน 2' });
    await pay(m, ev, { id: p.id, updated_at: p.updated_at, title: 'จ่ายชน 2' });
    await line(m, ev, { id: l.id, updated_at: l.updated_at, activity: 'กิจกรรมชน 2' });
    await kit(m, ev, { id: k.id, updated_at: k.updated_at, name: 'ของชน 2' });
    await expectErr(() => cat(m, ev, { id: c.id, updated_at: c.updated_at, name: 'ทับ' }), CONFLICT);
    await expectErr(() => task(m, ev, { id: t.id, updated_at: t.updated_at, title: 'ทับ' }), CONFLICT);
    await expectErr(() => vendor(m, ev, { id: v.id, updated_at: v.updated_at, name: 'ทับ' }), CONFLICT);
    await expectErr(() => pay(m, ev, { id: p.id, updated_at: p.updated_at, title: 'ทับ' }), CONFLICT);
    await expectErr(() => line(m, ev, { id: l.id, updated_at: l.updated_at, activity: 'ทับ' }), CONFLICT);
    await expectErr(() => kit(m, ev, { id: k.id, updated_at: k.updated_at, name: 'ทับ' }), CONFLICT);
    await expectErr(() => del(m, 'kit', k.id, k.updated_at), CONFLICT);
    await expectErr(() => m.rpc('wplan_save_category_budgets', { p_event_id: ev, p: { items: [{ id: c.id, updated_at: c.updated_at, mode: 'none' }] } }), CONFLICT);
    await expectErr(() => m.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: true, p_reason: 'ยกเลิกชน', p_updated_at: p.updated_at }), CONFLICT);
    await expectErr(() => task(m, ev, { id: t.id, title: 'ไม่มีเวอร์ชัน' }), INVALID);
    // โควตา: ครั้งแรก settings_at = null ; ต่อจากนั้นต้องส่งค่าล่าสุด
    const b1 = await m.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_groom: 10, settings_at: null } });
    ok(b1.book.settings_at, 'settings_at');
    await expectErr(() => m.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_groom: 11, settings_at: null } }), CONFLICT, { hint: 'version_conflict' });
    await expectErr(() => m.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_groom: 11 } }), CONFLICT, { hint: 'version_conflict' });
    const b2 = await m.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_groom: 11, settings_at: b1.book.settings_at } });
    eq(b2.book.quota_groom, 11);
    ok(b2.book.settings_at > b1.book.settings_at, 'stamp ใหม่มากกว่า');
    await expectErr(() => m.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_groom: 12, settings_at: b1.book.settings_at } }), CONFLICT, { hint: 'version_conflict' });
    await expectErr(() => m.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_groom: 12, settings_at: 'เมื่อวาน' } }), INVALID);
    await expectErr(() => m.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_groom: 100001, settings_at: b2.book.settings_at } }), 'โควตาแขกฝ่ายเจ้าบ่าวต้องเป็นจำนวนเต็ม');
    // ส่งค่าเดิม = stamp เดิม (ไม่นับเป็นการแก้)
    const b3 = await m.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_groom: 11, settings_at: b2.book.settings_at } });
    eq(b3.book.settings_at, b2.book.settings_at);
    // งบตั้งต้นแยกเวอร์ชันจากโควตา
    const g1 = await m.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: '5000', budget_at: null } });
    await expectErr(() => m.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: '6000', budget_at: null } }), CONFLICT, { hint: 'version_conflict' });
    const g2 = await m.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: null, budget_at: g1.book.budget_at } });
    eq(g2.book.budget_total, null);
    eq(g2.book.budget_by_name, 'ผู้จัดการผังงาน');
    await expectErr(() => m.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_at: g2.book.budget_at } }), INVALID);
    eq((await m.rpc('wplan_save_settings', { p_event_id: ev, p: { quota_bride: 5, settings_at: b3.book.settings_at } })).book.quota_groom, 11);
  });

  test('หมวด: ชื่อซ้ำ (ไม่สนตัวพิมพ์เล็ก/ใหญ่/ช่องว่างซ้ำ) ไม่ได้ ; หมวดที่ยังใช้อยู่ลบไม่ได้ ; เวนเดอร์ที่มีรายการจ่ายลบไม่ได้ ; หมวด/เวนเดอร์ของงานอื่นใช้ไม่ได้', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'หมวด', name2: 'ซ้ำ' });
    const ev = event.id;
    const { event: other } = await seedEvent(st.u.smgr, { name1: 'หมวด', name2: 'อื่น' });
    const m = st.u.smgr;
    const a = (await cat(m, ev, { client_id: uuid(), name: 'Photo Booth' })).row;
    await expectErr(() => cat(m, ev, { client_id: uuid(), name: 'photo booth' }), 'มีหมวดชื่อ "photo booth" อยู่แล้ว', { hint: 'duplicate_name' });
    await expectErr(() => cat(m, ev, { client_id: uuid(), name: 'PHOTO   BOOTH' }), 'อยู่แล้ว', { hint: 'duplicate_name' });
    const b = (await cat(m, ev, { client_id: uuid(), name: 'ดนตรีสมมุติ' })).row;
    await expectErr(() => cat(m, ev, { id: b.id, updated_at: b.updated_at, name: 'PHOTO BOOTH' }), 'อยู่แล้ว', { hint: 'duplicate_name' });
    const a2 = (await cat(m, ev, { id: a.id, updated_at: a.updated_at, name: 'photo booth' })).row; // เปลี่ยนตัวพิมพ์ของตัวเองได้
    eq(a2.name, 'photo booth');
    eq((await cat(m, other.id, { client_id: uuid(), name: 'Photo Booth' })).row.name, 'Photo Booth', 'งานอื่นใช้ชื่อเดียวกันได้');
    const oc = (await get(m, other.id)).categories[0];
    await expectErr(() => task(m, ev, { client_id: uuid(), period: 'm6', title: 'หมวดงานอื่น', category_id: oc.id }),
      'ไม่พบหมวดนี้ (อาจถูกลบแล้ว) — โหลดใหม่แล้วเลือกอีกครั้ง', { hint: 'not_found' });
    const ov = (await vendor(m, other.id, { client_id: uuid(), name: 'เวนเดอร์งานอื่น' })).row;
    await expectErr(() => pay(m, ev, { client_id: uuid(), title: 'จ่ายผิดงาน', amount: 1, vendor_id: ov.id }),
      'ไม่พบเวนเดอร์นี้ (อาจถูกลบแล้ว) — โหลดใหม่แล้วเลือกอีกครั้ง', { hint: 'not_found' });
    await expectErr(() => del(m, 'vendor', ov.id, 'x'), INVALID); // ลบได้เฉพาะเมื่อส่งเวอร์ชันล่าสุด
    await expectErr(() => del(m, 'vendor', ov.id, '2020-01-01T00:00:00Z'), CONFLICT);
    // หมวดที่ใช้อยู่ (รวมรายการจ่ายที่ยกเลิกแล้ว)
    const p = (await pay(m, ev, { client_id: uuid(), title: 'จ่ายในหมวด', amount: 1, category_id: b.id })).row;
    await m.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: true, p_reason: 'ยกเลิกทดสอบ', p_updated_at: p.updated_at });
    await expectErr(() => del(m, 'category', b.id, b.updated_at), 'หมวดนี้ยังมีรายการใช้อยู่ (เช็คลิสต์ 0 · เวนเดอร์ 0 · รายการจ่ายเงิน 1)', { hint: 'category_in_use' });
    const v = (await vendor(m, ev, { client_id: uuid(), name: 'เวนเดอร์มีจ่าย' })).row;
    const p2 = (await pay(m, ev, { client_id: uuid(), title: 'จ่ายเวนเดอร์', amount: 1, vendor_id: v.id })).row;
    await m.rpc('wplan_set_payment_cancelled', { p_id: p2.id, p_cancelled: true, p_reason: 'ยกเลิกทดสอบ', p_updated_at: p2.updated_at });
    await expectErr(() => del(m, 'vendor', v.id, v.updated_at), 'เวนเดอร์นี้มีรายการจ่ายเงินอยู่ — เปลี่ยนสถานะเป็น "ไม่เลือก" แทนการลบ', { hint: 'vendor_in_use' });
    // หมวดมีงบ: พนักงาน (ไม่เห็นยอด) ลบไม่ได้ ; เวนเดอร์มีราคา: พนักงานลบไม่ได้
    const c3 = (await cat(m, ev, { client_id: uuid(), name: 'หมวดมีงบ' })).row;
    const cb = await m.rpc('wplan_save_category_budgets', { p_event_id: ev, p: { items: [{ id: c3.id, updated_at: c3.updated_at, mode: 'amount', amount: '1000' }] } });
    const c3b = cb.categories.find((x) => x.id === c3.id);
    eq((await expectErr(() => del(st.u.sstaff, 'category', c3.id, c3b.updated_at), GENERIC_CAT, { hint: 'category_in_use' })).message, GENERIC_CAT);
    const v3 = (await vendor(m, ev, { client_id: uuid(), name: 'เวนเดอร์มีราคา', price: 1 })).row;
    eq((await expectErr(() => del(st.u.sstaff, 'vendor', v3.id, v3.updated_at), GENERIC_VEN, { hint: 'vendor_in_use' })).message, GENERIC_VEN);
    eq((await del(m, 'vendor', v3.id, v3.updated_at)).already, false);
    eq((await del(m, 'category', c3.id, c3b.updated_at)).already, false);
    eq((await del(m, 'category', c3.id, c3b.updated_at)).already, true);
  });

  test('เรียงลำดับ: หมวด / เช็คลิสต์ (ทีละช่วง) / ของที่ต้องเตรียม (ทีละหมวด) ; รายการไม่ครบชุด = stale_list ; ย้ายช่วง = ต่อท้าย', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'เรียง', name2: 'ลำดับ' });
    const ev = event.id;
    const s = st.u.sstaff;
    const cs = [];
    for (const n of ['หมวด ก', 'หมวด ข', 'หมวด ค']) cs.push((await cat(s, ev, { client_id: uuid(), name: n })).row);
    eq(cs.map((c) => c.sort), [10, 20, 30]);
    const r = await s.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'category', p_ids: uuids([cs[2].id, cs[0].id, cs[1].id]) });
    eq(r.kind, 'category');
    eq(r.rows.map((x) => [x.id, x.sort]), [[cs[2].id, 10], [cs[0].id, 20], [cs[1].id, 30]]);
    eq((await get(s, ev)).categories.map((c) => c.name), ['หมวด ค', 'หมวด ก', 'หมวด ข']);
    await expectErr(() => s.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'category', p_ids: uuids([cs[0].id, cs[1].id]) }),
      'รายการเปลี่ยนไปแล้วจากเครื่องอื่น กรุณาโหลดใหม่', { hint: 'stale_list' });
    await expectErr(() => s.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'category', p_ids: uuids([cs[0].id, cs[1].id, cs[2].id, uuid()]) }),
      'รายการเปลี่ยนไปแล้ว', { hint: 'stale_list' });
    await expectErr(() => s.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'category', p_ids: uuids([cs[0].id, cs[0].id, cs[1].id]) }), INVALID);
    await expectErr(() => s.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'vendor', p_ids: uuids([cs[0].id]) }), INVALID);
    await expectErr(() => s.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'category', p_ids: '{}' }), INVALID);
    // ลำดับเดิม = ไม่บันทึก ไม่ขึ้นประวัติ
    const logs = async () => (await ctx.pg.one(`select count(*)::int as n from public.wplan_logs where event_id = $1 and action = 'reorder'`, [ev])).n;
    const n0 = await logs();
    await s.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'category', p_ids: uuids([cs[2].id, cs[0].id, cs[1].id]) });
    eq(await logs(), n0);
    // เช็คลิสต์: เรียงในช่วงเดียวกัน ; ย้ายช่วงแล้วไปต่อท้ายช่วงใหม่
    const ts = [];
    for (const n of ['ก', 'ข', 'ค']) ts.push((await task(s, ev, { client_id: uuid(), period: 'm2', title: `งาน ${n}` })).row);
    const other = (await task(s, ev, { client_id: uuid(), period: 'm1', title: 'งานเดือนสุดท้าย' })).row;
    eq(other.sort, 10);
    const rt = await s.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'task', p_ids: uuids([ts[1].id, ts[2].id, ts[0].id]) });
    eq(rt.rows.map((x) => x.id), [ts[1].id, ts[2].id, ts[0].id]);
    await expectErr(() => s.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'task', p_ids: uuids([ts[1].id, ts[2].id, ts[0].id, other.id]) }), 'รายการเปลี่ยนไปแล้ว', { hint: 'stale_list' });
    const cur = (await get(s, ev)).tasks.find((t) => t.id === ts[1].id);
    const moved = (await task(s, ev, { id: cur.id, updated_at: cur.updated_at, period: 'm1' })).row;
    eq([moved.period, moved.sort], ['m1', 20]);
    eq((await get(s, ev)).tasks.map((t) => t.title), ['งาน ค', 'งาน ก', 'งานเดือนสุดท้าย', 'งาน ข']);
    // ของที่ต้องเตรียม
    const ks = [];
    for (const n of ['ก', 'ข']) ks.push((await kit(s, ev, { client_id: uuid(), grp: 'beauty', name: `ของ ${n}` })).row);
    const rk = await s.rpc('wplan_reorder', { p_event_id: ev, p_kind: 'kit', p_ids: uuids([ks[1].id, ks[0].id]) });
    eq(rk.rows.map((x) => [x.id, x.sort]), [[ks[1].id, 10], [ks[0].id, 20]]);
  });

  test('เพดานต่องาน: เช็คลิสต์ครบ 500 แล้วเพิ่มอีกไม่ได้ (hint limit) ; หมวด 60', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'เพดาน', name2: 'รายการ' });
    const ev = event.id;
    await ctx.pg.query(`insert into public.wplan_tasks (event_id, period, title, sort)
                        select $1, 'm6', 'งานเติม ' || g, g * 10 from generate_series(1, 500) as g`, [ev]);
    await expectErr(() => task(st.u.sstaff, ev, { client_id: uuid(), period: 'm6', title: 'งานที่ 501' }),
      'งานหนึ่งมีรายการในเช็คลิสต์ได้ไม่เกิน 500 รายการ', { hint: 'limit' });
    await expectErr(() => st.u.sstaff.rpc('wplan_import', { p_event_id: ev, p: { kind: 'tasks', dry_run: true, rows: [{ row: 1, period: 'm4', title: 'นำเข้าเกิน' }] } }),
      'งานหนึ่งมีรายการในเช็คลิสต์ได้ไม่เกิน 500 รายการ', { hint: 'limit' });
    await ctx.pg.query(`insert into public.wplan_categories (event_id, name, sort)
                        select $1, 'หมวดเติม ' || g, g * 10 from generate_series(1, 60) as g`, [ev]);
    await expectErr(() => cat(st.u.sstaff, ev, { client_id: uuid(), name: 'หมวดที่ 61' }), 'งานหนึ่งมีหมวดได้ไม่เกิน 60 รายการ', { hint: 'limit' });
    const g = await get(st.u.sstaff, ev);
    eq([g.tasks.length, g.categories.length, g.summary.tasks.total], [500, 60, 500]);
  });

  test('ไฟล์สลิป/ใบเสร็จ: อัปโหลดได้เฉพาะคนที่เห็นยอดเงินของงาน ที่ <รหัสงาน>/<ชื่อ>.jpg|png|webp ; งานเก็บถาวรอัปโหลดไม่ได้ ; ดูไฟล์ตามสิทธิ์เดียวกัน', async (ctx, st) => {
    const { event } = await seedEvent(st.u.smgr, { name1: 'ไฟล์', name2: 'สลิป' });
    const ev = event.id;
    const { event: other } = await seedEvent(st.u.smgr, { name1: 'ไฟล์', name2: 'งานอื่น' });
    const m = st.u.smgr;
    const good = `${ev}/${uuid()}.png`;
    await upload(m, good);
    await upload(st.u.admin, `${ev}/slip-${uuid().slice(0, 8)}.JPG`);
    await upload(m, `${ev}/${uuid()}.webp`);
    await expectErr(() => upload(st.u.sstaff, `${ev}/${uuid()}.png`), RLS);
    await expectErr(() => upload(st.u.none, `${ev}/${uuid()}.png`), RLS);
    await expectErr(() => upload(ctx.anon, `${ev}/${uuid()}.png`), RLS);
    for (const bad of [`${ev}/${uuid()}.svg`, `${ev}/${uuid()}`, `${ev}/../x.png`, `${ev}/sub/x.png`, `${ev}/.hidden.png`,
      `${uuid()}/${uuid()}.png`, `${ev.toUpperCase()}/${uuid()}.png`, `x/${ev}/${uuid()}.png`, `${ev}/${'a'.repeat(129)}.png`]) {
      await expectErr(() => upload(m, bad), RLS).catch((e) => { throw new Error(`${bad}: ${e.message}`); });
    }
    // ดู: ผู้จัดการเห็น ; พนักงาน (ไม่เห็นยอด) ไม่เห็น ; เปิดให้เห็นยอดแล้วเห็น
    eq(await visible(m, good), 1);
    eq(await visible(st.u.sstaff, good), 0);
    eq(await visible(ctx.anon, good), 0);
    await m.rpc('seat_env_save_settings', { p_event_id: ev, p: { staff_see_all: true } });
    eq(await visible(st.u.sstaff, good), 1);
    await upload(st.u.sstaff, `${ev}/${uuid()}.jpeg`);
    await m.rpc('seat_env_save_settings', { p_event_id: ev, p: { staff_see_all: false } });
    // ไม่มีนโยบายแก้/ลบไฟล์
    await m.query(`delete from storage.objects where bucket_id = 'wplan-files' and name = $1`, [good]);
    eq(await visible(m, good), 1, 'ลบไม่ได้ (ไม่มีนโยบายลบ)');
    await m.query(`update storage.objects set metadata = '{"x":1}'::jsonb where bucket_id = 'wplan-files' and name = $1`, [good]);
    eq((await ctx.pg.one(`select metadata from storage.objects where name = $1`, [good])).metadata, null, 'แก้ไม่ได้');
    // ตัวตรวจไฟล์: ไม่ error เมื่อข้อมูลผิด
    eq((await m.one(`select public.wplan_file_ok($1, true) as r`, ['ไม่ใช่ path'])).r, false);
    eq((await m.one(`select public.wplan_file_ok(null, true) as r`)).r, false);
    eq((await st.u.none.one(`select public.wplan_file_ok($1, false) as r`, [good])).r, false);
    // แนบเข้ารายการจ่าย
    const p = (await pay(m, ev, { client_id: uuid(), title: 'มัดจำมีสลิป', amount: '300' })).row;
    await expectErr(() => m.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'slip', p_path: `${ev}/${uuid()}.png`, p_updated_at: p.updated_at }),
      'ไม่พบไฟล์ที่อัปโหลด — แนบรูปใหม่อีกครั้ง', { hint: 'file_missing' });
    const otherPath = `${other.id}/${uuid()}.png`;
    await upload(m, otherPath);
    await expectErr(() => m.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'slip', p_path: otherPath, p_updated_at: p.updated_at }), INVALID);
    await expectErr(() => m.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'slip', p_path: `${ev}/x.svg`, p_updated_at: p.updated_at }), INVALID);
    await expectErr(() => m.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'photo', p_path: good, p_updated_at: p.updated_at }), INVALID);
    await expectErr(() => pay(m, ev, { id: p.id, updated_at: p.updated_at, slip_path: good }), INVALID);
    const a = await m.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'slip', p_path: good, p_updated_at: p.updated_at });
    eq([a.already_saved, a.row.slip_path, a.row.receipt_path], [false, good, null]);
    const a2 = await m.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'slip', p_path: good, p_updated_at: p.updated_at });
    eq(a2.already_saved, true, 'กดซ้ำ = เดิม');
    await expectErr(() => m.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'receipt', p_path: good, p_updated_at: p.updated_at }), CONFLICT);
    const b = await m.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'receipt', p_path: good, p_updated_at: a.row.updated_at });
    eq([b.row.slip_path, b.row.receipt_path], [good, good]);
    const c = await m.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'slip', p_path: '  ', p_updated_at: b.row.updated_at });
    eq([c.row.slip_path, c.row.receipt_path], [null, good]);
    const h = await m.rpc('wplan_history', { p_event_id: ev, p_entity: 'payment', p_entity_id: p.id });
    eq(h.rows.filter((r) => r.action === 'file').map((r) => [r.detail.slot, r.detail.set, r.money]), [['slip', false, true], ['receipt', true, true], ['slip', true, true]]);
    // ยกเลิกแล้วแนบไม่ได้
    await m.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: true, p_reason: 'ยกเลิกทดสอบ', p_updated_at: c.row.updated_at });
    await expectErr(() => m.rpc('wplan_set_payment_file', { p_id: p.id, p_slot: 'slip', p_path: good, p_updated_at: c.row.updated_at }),
      'รายการนี้ถูกยกเลิกแล้ว — กู้คืนก่อนจึงจะแก้ไขได้', { hint: 'payment_cancelled' });
    // งานเก็บถาวร: อัปโหลดไม่ได้ แต่ยังดูได้
    await m.rpc('seat_set_event_archived', { p_id: ev, p_archived: true });
    await expectErr(() => upload(m, `${ev}/${uuid()}.png`), RLS);
    eq(await visible(m, good), 1);
    await m.rpc('seat_set_event_archived', { p_id: ev, p_archived: false });
    await ctx.pg.query(`update public.seat_events set purged_at = now() where id = $1`, [ev]);
    await expectErr(() => upload(m, `${ev}/${uuid()}.png`), RLS);
    await ctx.pg.query(`update public.seat_events set purged_at = null where id = $1`, [ev]);
  });
}
