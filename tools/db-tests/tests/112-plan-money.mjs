// supabase-fix-33 แท็บ "วางแผนงาน": ตัวเลขทั้งหมด (wplan_summary ที่เดียว) — งบตั้งต้น, งบหมวด % / จำนวนเงิน (ปัด 2 ตำแหน่งที่เดียว),
//   ยอดใช้จริง/จ่ายแล้ว/ค้างจ่าย/เลยกำหนด (วันไทย), รายการที่ยกเลิกไม่นับ, หมวดซ่อนยังนับ, แถวไม่ระบุหมวด, ยอดรวม = ผลรวมแถว,
//   เหลือติดลบ, รายการค้างจ่าย (เรียง + ไม่เกิน 20), เทียบยอดซอง (ตัวเดียวกับแท็บซอง) ; รายการจ่าย: ยอดเงิน/วันที่จ่าย/ยกเลิก/กู้คืน ;
//   วันครบกำหนดอัตโนมัติของเช็คลิสต์ + ความคืบหน้า (ปัดลง) ; สรุปเวนเดอร์
// ชื่อทั้งหมดในไฟล์นี้แต่งขึ้น
import { eq, ok, money, expectErr, uuid } from '../run.mjs';
import { makeUsers, seedEvent, bkkToday, addDays } from './lib/seat.js';

const MGR_ONLY = 'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น';
const INVALID = 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
const PERIODS = ['m12', 'm8', 'm6', 'm4', 'm2', 'm1', 'w2', 'w1', 'day', 'after'];

const cat = async (u, ev, name, over = {}) => (await u.rpc('wplan_save_category', { p_event_id: ev, p: { client_id: uuid(), name, ...over } })).row;
const pay = (u, ev, p) => u.rpc('wplan_save_payment', { p_event_id: ev, p });
const newPay = async (u, ev, p) => (await pay(u, ev, { client_id: uuid(), ...p })).row;
const cancel = (u, row, reason = 'ยกเลิกทดสอบ') =>
  u.rpc('wplan_set_payment_cancelled', { p_id: row.id, p_cancelled: true, p_reason: reason, p_updated_at: row.updated_at });
const budgets = (u, ev, items) => u.rpc('wplan_save_category_budgets', { p_event_id: ev, p: { items } });
const get = (u, ev) => u.rpc('wplan_get', { p_event_id: ev });
const task = async (u, ev, p) => (await u.rpc('wplan_save_task', { p_event_id: ev, p: { client_id: uuid(), ...p } })).row;

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

export function register(test) {
  test('สรุปงบ: งบหมวด % และจำนวนเงิน, ใช้จริง/จ่ายแล้ว/ค้าง/เลยกำหนด (ครบกำหนดวันนี้ = เลยกำหนด), ยกเลิกไม่นับ, หมวดซ่อนนับ, แถวไม่ระบุหมวด, รวม = ผลรวมแถว', async (ctx, st) => {
    const m = st.u.smgr;
    const T = st.today;
    const { event } = await seedEvent(m, { name1: 'งบ', name2: 'รวม', event_date: addDays(T, 120) });
    const ev = event.id;
    const b = await m.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: '300000', budget_at: null } });
    money(b.book.budget_total, 300000);
    const A = await cat(m, ev, 'สถานที่สมมุติ');
    const B = await cat(m, ev, 'ชุดสมมุติ');
    const C = await cat(m, ev, 'ซ่อนสมมุติ', { hidden: true });
    const D = await cat(m, ev, 'ช่างภาพสมมุติ');
    const r = await budgets(m, ev, [
      { id: A.id, updated_at: A.updated_at, mode: 'percent', percent: 12.5 },
      { id: B.id, updated_at: B.updated_at, mode: 'amount', amount: '20000.00' },
      { id: C.id, updated_at: C.updated_at, mode: 'none' },
      { id: D.id, updated_at: D.updated_at, mode: 'percent', percent: '33.33%' },
    ]);
    eq(r.categories.map((c) => [c.name, c.budget_mode]), [['สถานที่สมมุติ', 'percent'], ['ชุดสมมุติ', 'amount'], ['ซ่อนสมมุติ', 'none'], ['ช่างภาพสมมุติ', 'percent']]);
    money(r.categories[0].budget_percent, 12.5);
    money(r.categories[1].budget_amount, 20000);
    eq([r.categories[2].budget_percent, r.categories[2].budget_amount], [null, null]);
    const p1 = await newPay(m, ev, { title: 'ค่าสถานที่งวด 1', category_id: A.id, amount: '10000.10', due_date: addDays(T, -5), paid: true, paid_method: 'transfer' });
    eq([p1.paid, p1.paid_date, p1.paid_method, p1.state, p1.days], [true, T, 'transfer', 'paid', null]);
    const p2 = await newPay(m, ev, { title: 'ค่าสถานที่งวด 2', category_id: A.id, amount: '5000.25', due_date: T });
    eq([p2.state, p2.days], ['overdue', 0]);
    const p3 = await newPay(m, ev, { title: 'ค่าสถานที่งวด 3', category_id: A.id, amount: 2500, due_date: addDays(T, 1) });
    eq([p3.state, p3.days], ['due', 1]);
    const p4 = await newPay(m, ev, { title: 'ค่าชุด', category_id: B.id, amount: '7000' });
    eq([p4.state, p4.days, p4.due_date], ['nodue', null, null]);
    const p5 = await newPay(m, ev, { title: 'ค่าชุดที่ยกเลิก', category_id: B.id, amount: '3000', due_date: addDays(T, -10) });
    const p5c = (await cancel(m, p5)).row;
    eq([p5c.state, p5c.cancelled, p5c.cancel_reason, p5c.cancelled_by_name], ['cancelled', true, 'ยกเลิกทดสอบ', 'ผู้จัดการผังงาน']);
    await newPay(m, ev, { title: 'ของจากหมวดซ่อน', category_id: C.id, amount: '1234.56', paid: true, paid_date: addDays(T, -1) });
    const p7 = await newPay(m, ev, { title: 'ไม่ระบุหมวด', amount: '800.04', due_date: addDays(T, -3) });
    const s = (await get(m, ev)).summary.money;
    money(s.budget_total, 300000);
    money(s.budgeted, 157490); // 37,500 + 20,000 + 99,990
    money(s.unallocated, 142510);
    money(s.percent_total, 45.83);
    money(s.total.budget, 157490);
    money(s.total.actual, 26534.95);
    money(s.total.diff, -130955.05);
    money(s.total.paid, 11234.66);
    money(s.total.unpaid, 15300.29);
    money(s.total.overdue, 5800.29);
    money(s.remaining, 273465.05);
    eq([s.unpaid_count, s.overdue_count, s.cancelled_count, s.alerts_total], [4, 2, 1, 4]);
    const rows = s.by_category;
    eq(rows.map((x) => x.category_id), [A.id, B.id, C.id, D.id, null]);
    const expect = [
      [37500, 17500.35, -19999.65, 10000.10, 7500.25, 5000.25, 3],
      [20000, 7000, -13000, 0, 7000, 0, 1],
      [null, 1234.56, null, 1234.56, 0, 0, 1],
      [99990, 0, -99990, 0, 0, 0, 0],
      [null, 800.04, null, 0, 800.04, 800.04, 1],
    ];
    rows.forEach((x, i) => {
      const [bud, act, diff, paid, unpaid, over, count] = expect[i];
      if (bud === null) eq([x.budget, x.diff], [null, null], `แถว ${i}`); else { money(x.budget, bud, `budget ${i}`); money(x.diff, diff, `diff ${i}`); }
      money(x.actual, act, `actual ${i}`);
      money(x.paid, paid, `paid ${i}`);
      money(x.unpaid, unpaid, `unpaid ${i}`);
      money(x.overdue, over, `overdue ${i}`);
      eq(x.count, count, `count ${i}`);
    });
    // ยอดรวม = ผลรวมแถว (คิดเป็นสตางค์ ไม่ใช้ทศนิยมลอย)
    const satang = (k) => rows.reduce((a, x) => a + Math.round(Number(x[k]) * 100), 0);
    for (const k of ['actual', 'paid', 'unpaid', 'overdue']) eq(satang(k), Math.round(Number(s.total[k]) * 100), k);
    eq(Math.round(Number(s.budgeted) * 100), rows.filter((x) => x.budget !== null).reduce((a, x) => a + Math.round(Number(x.budget) * 100), 0));
    // รายการค้างจ่าย: เลยกำหนด (เก่าสุดก่อน) → ใกล้ถึงกำหนด → ไม่มีวันครบกำหนด
    eq(s.alerts.map((a) => [a.payment_id, a.state, a.days]), [[p7.id, 'overdue', -3], [p2.id, 'overdue', 0], [p3.id, 'due', 1], [p4.id, 'nodue', null]]);
    money(s.alerts[0].amount, 800.04);
    eq([s.alerts[0].title, s.alerts[0].category_id, s.alerts[0].vendor_name], ['ไม่ระบุหมวด', null, null]);
    // พนักงานที่ไม่เห็นยอด: ไม่มีส่วนเงิน
    eq((await get(st.u.sstaff, ev)).summary.money, null);
    // รายการจ่ายทั้งหมดของผู้จัดการ (รวมที่ยกเลิก) เรียงตามวันครบกำหนด (ไม่มีวันอยู่ท้าย)
    const all = (await get(m, ev)).payments;
    eq(all.length, 7);
    eq(all.at(-1).due_date, null);
  });

  test('งบหมวดแบบ %: 33.33% ของ 100,000.01 = 33,330.00 ; ยังไม่ตั้งงบตั้งต้น = งบหมวด % ว่าง (ไม่ใช่ 0) ; เหลือติดลบเมื่อใช้เกิน', async (ctx, st) => {
    const m = st.u.smgr;
    const { event } = await seedEvent(m, { name1: 'ปัด', name2: 'เศษ' });
    const ev = event.id;
    const A = await cat(m, ev, 'หมวดเปอร์เซ็นต์');
    const r = await budgets(m, ev, [{ id: A.id, updated_at: A.updated_at, mode: 'percent', percent: '33.33' }]);
    let s = r.summary.money;
    eq([s.budget_total, s.unallocated, s.remaining, s.total.budget, s.total.diff, s.by_category[0].budget], [null, null, null, null, null, null]);
    money(s.budgeted, 0);
    money(s.percent_total, 33.33);
    const b = await m.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: '100000.01', budget_at: null } });
    s = b.summary.money;
    money(s.by_category[0].budget, 33330.00);
    // ค่าที่ฐานข้อมูลส่ง (ข้อความ JSON) = 33330.00 พอดี 2 ตำแหน่ง
    eq((await ctx.pg.one(`select public.wplan_summary(e, true) #>> '{money,by_category,0,budget}' as t from public.seat_events as e where e.id = $1`, [ev])).t, '33330.00');
    money(s.unallocated, 66670.01);
    await newPay(m, ev, { title: 'จ่ายเกินงบ', category_id: A.id, amount: '100000.02' });
    s = (await get(m, ev)).summary.money;
    money(s.remaining, -0.01);
    money(s.by_category[0].diff, 66670.02);
    // 12.5% ของ 300,000 = 37,500 ; แก้งบตั้งต้นแล้วงบหมวด % เปลี่ยนตาม
    const b2 = await m.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: 300000, budget_at: b.book.budget_at } });
    const A2 = (await get(m, ev)).categories[0];
    const r2 = await budgets(m, ev, [{ id: A2.id, updated_at: A2.updated_at, mode: 'percent', percent: 12.5 }]);
    money(r2.summary.money.by_category[0].budget, 37500);
    ok(b2.book.budget_at > b.book.budget_at, 'stamp');
    // ค่าผิด
    const A3 = r2.categories[0];
    for (const [it, msg] of [
      [{ mode: 'percent', percent: '12.555' }, 'ต้องอยู่ระหว่าง 0 ถึง 100 และมีทศนิยมไม่เกิน 2 ตำแหน่ง'],
      [{ mode: 'percent', percent: 100.01 }, 'ต้องอยู่ระหว่าง 0 ถึง 100'],
      [{ mode: 'percent', percent: -1 }, 'ต้องอยู่ระหว่าง 0 ถึง 100'],
      [{ mode: 'percent', percent: 'สิบ' }, 'ต้องอยู่ระหว่าง 0 ถึง 100'],
      [{ mode: 'percent' }, 'กรุณาใส่สัดส่วนงบ (%) ของหมวด "หมวดเปอร์เซ็นต์"'],
      [{ mode: 'amount', amount: '1.005' }, 'ใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง'],
      [{ mode: 'amount', amount: -5 }, 'ต้องไม่ติดลบ'],
      [{ mode: 'amount', amount: '100000000.01' }, 'ต้องไม่เกิน'],
      [{ mode: 'amount' }, 'กรุณาใส่จำนวนเงินงบของหมวด "หมวดเปอร์เซ็นต์"'],
      [{ mode: 'half' }, 'ไม่ถูกต้อง'],
      [{}, INVALID],
    ]) {
      await expectErr(() => budgets(m, ev, [{ id: A3.id, updated_at: A3.updated_at, ...it }]), msg).catch((e) => { throw new Error(`${JSON.stringify(it)}: ${e.message}`); });
    }
    await expectErr(() => budgets(m, ev, []), INVALID);
    await expectErr(() => budgets(m, ev, [{ id: A3.id, updated_at: A3.updated_at, mode: 'none' }, { id: A3.id, updated_at: A3.updated_at, mode: 'none' }]), INVALID);
    await expectErr(() => budgets(m, ev, [{ id: uuid(), updated_at: A3.updated_at, mode: 'none' }]), 'ไม่พบหมวดนี้', { hint: 'not_found' });
    for (const [v, msg] of [['-1', 'ต้องไม่ติดลบ'], ['1.005', 'ทศนิยมได้ไม่เกิน 2 ตำแหน่ง'], ['100000000.01', 'ต้องไม่เกิน'], ['abc', 'งบประมาณตั้งต้นไม่ถูกต้อง']]) {
      await expectErr(() => m.rpc('wplan_save_budget', { p_event_id: ev, p: { budget_total: v, budget_at: b2.book.budget_at } }), msg);
    }
    // ส่งงบเดิม = ไม่บันทึก ไม่ขึ้นประวัติ
    const log = async () => (await ctx.pg.one(`select count(*)::int as n from public.wplan_logs where event_id = $1 and action = 'budget'`, [ev])).n;
    const n0 = await log();
    await budgets(m, ev, [{ id: A3.id, updated_at: A3.updated_at, mode: 'percent', percent: '12.50' }]);
    eq(await log(), n0);
  });

  test('เทียบยอดซอง: ยอดซองในแท็บวางแผน = ยอดรวมของแท็บซอง (ซองที่ยกเลิกไม่นับ) ; สุทธิ = ยอดซอง − ใช้จริง', async (ctx, st) => {
    const m = st.u.smgr;
    const { event } = await seedEvent(m, { name1: 'ซอง', name2: 'เทียบ' });
    const ev = event.id;
    const rec = (p) => st.u.sstaff.rpc('seat_env_record', { p_event_id: ev, p: { client_id: uuid(), ...p } });
    await rec({ giver_name: 'แขกซอง ก', amount: 500 });
    await rec({ giver_name: 'แขกซอง ข', amount: '1000.50', method: 'transfer' });
    await rec({ giver_name: 'แขกซอง ค', amount: '' });
    const v = await rec({ giver_name: 'แขกซอง ง', amount: 2000 });
    await m.rpc('seat_env_set_void', { p_id: v.envelope?.id ?? v.id, p_void: true, p_reason: 'บันทึกผิด', p_updated_at: v.envelope?.updated_at ?? v.updated_at });
    await newPay(m, ev, { title: 'จ่ายเทียบซอง', amount: '1200.25', paid: true });
    const envTab = await m.rpc('seat_env_get', { p_event_id: ev });
    const s = (await get(m, ev)).summary.money;
    money(envTab.totals.sum, 1500.5);
    money(s.envelope.sum, Number(envTab.totals.sum));
    eq(s.envelope.count, envTab.totals.count);
    money(s.envelope.net, 300.25);
    // ยังไม่มีซอง = 0
    const { event: e2 } = await seedEvent(m, { name1: 'ไม่มี', name2: 'ซอง' });
    const s2 = (await get(m, e2.id)).summary.money;
    eq(s2.envelope.count, 0);
    money(s2.envelope.sum, 0);
    money(s2.envelope.net, 0);
    eq(s2.alerts, []);
    eq(s2.by_category, []);
    money(s2.total.actual, 0);
  });

  test('รายการค้างจ่ายแสดงไม่เกิน 20 รายการ (alerts_total = จำนวนจริง) ; สรุปเวนเดอร์ตามสถานะ/หมวด', async (ctx, st) => {
    const m = st.u.smgr;
    const T = st.today;
    const { event } = await seedEvent(m, { name1: 'ค้าง', name2: 'จ่าย' });
    const ev = event.id;
    const c = await cat(m, ev, 'หมวดเวนเดอร์');
    const v = (await m.rpc('wplan_save_vendor', { p_event_id: ev, p: { client_id: uuid(), name: 'ร้านค้างจ่ายสมมุติ', category_id: c.id, status: 'booked', price: 99 } })).row;
    for (let i = 0; i < 25; i += 1) {
      await newPay(m, ev, { title: `งวด ${i + 1}`, vendor_id: v.id, amount: 100, due_date: addDays(T, i - 12) });
    }
    const s = (await get(m, ev)).summary;
    eq([s.money.alerts.length, s.money.alerts_total, s.money.unpaid_count, s.money.overdue_count], [20, 25, 25, 13]);
    eq(s.money.alerts[0].title, 'งวด 1');
    eq(s.money.alerts[0].vendor_name, 'ร้านค้างจ่ายสมมุติ');
    eq(s.money.alerts[0].category_id, c.id, 'หมวดตามเวนเดอร์');
    eq(s.money.alerts.at(-1).title, 'งวด 20');
    money(s.money.total.overdue, 1300);
    eq((await get(m, ev)).vendors[0].payments_count, 25);
    await m.rpc('wplan_save_vendor', { p_event_id: ev, p: { client_id: uuid(), name: 'ร้านไม่มีหมวด', status: 'quote' } });
    await m.rpc('wplan_save_vendor', { p_event_id: ev, p: { client_id: uuid(), name: 'ร้านไม่เลือก', status: 'declined', category_id: c.id } });
    await task(m, ev, { period: 'm6', title: 'งานในหมวด', category_id: c.id });
    await task(m, ev, { period: 'm6', title: 'งานเสร็จในหมวด', category_id: c.id, status: 'done' });
    const vs = (await get(m, ev)).summary.vendors;
    eq(vs.total, 3);
    eq(vs.by_status, { contacted: 0, meeting: 0, quote: 1, booked: 1, declined: 1 });
    eq(vs.by_category, [
      { category_id: c.id, listed: 2, booked: 1, open_tasks: 1 },
      { category_id: null, listed: 1, booked: 0, open_tasks: 0 },
    ]);
  });

  test('รายการจ่าย: ยอดเงินต้องมากกว่า 0 ทศนิยมไม่เกิน 2 ตำแหน่ง ; วันที่จ่ายห้ามเลยวันนี้ ; จ่ายแล้ว/ยังไม่จ่าย ; หมวดตามเวนเดอร์', async (ctx, st) => {
    const m = st.u.smgr;
    const T = st.today;
    const { event } = await seedEvent(m, { name1: 'รายการ', name2: 'จ่าย' });
    const ev = event.id;
    for (const [amount, msg] of [[0, 'ยอดเงินต้องมากกว่า 0'], ['0.00', 'ยอดเงินต้องมากกว่า 0'], [-1, 'ยอดเงินต้องไม่ติดลบ'],
      ['1.005', 'ยอดเงินใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง'], ['100000000.01', 'ยอดเงินต้องไม่เกิน'], ['', 'กรุณาใส่ยอดเงิน'], [null, 'กรุณาใส่ยอดเงิน'],
      ['หนึ่งพัน', 'ยอดเงินไม่ถูกต้อง']]) {
      await expectErr(() => pay(m, ev, { client_id: uuid(), title: 'ยอดผิด', amount }), msg).catch((e) => { throw new Error(`${amount}: ${e.message}`); });
    }
    await expectErr(() => pay(m, ev, { client_id: uuid(), amount: 1 }), 'กรุณาใส่ชื่อรายการ');
    await expectErr(() => pay(m, ev, { client_id: uuid(), title: 'จ่ายล่วงหน้า', amount: 1, paid_date: addDays(T, 1) }), 'วันที่จ่ายต้องไม่เลยวันนี้');
    await expectErr(() => pay(m, ev, { client_id: uuid(), title: 'จ่ายล่วงหน้า', amount: 1, paid: true, paid_date: addDays(T, 1) }), 'วันที่จ่ายต้องไม่เลยวันนี้');
    await expectErr(() => pay(m, ev, { client_id: uuid(), title: 'ขัดกัน', amount: 1, paid: false, paid_date: T }), INVALID);
    await expectErr(() => pay(m, ev, { client_id: uuid(), title: 'วิธีจ่ายแต่ยังไม่จ่าย', amount: 1, paid_method: 'cash' }), INVALID);
    await expectErr(() => pay(m, ev, { client_id: uuid(), title: 'วิธีจ่ายผิด', amount: 1, paid: true, paid_method: 'cheque' }), 'วิธีจ่ายไม่ถูกต้อง');
    const exact = await newPay(m, ev, { title: 'ยอดพอดี', amount: 100000000 });
    money(exact.amount, 100000000);
    // วันที่จ่ายเป็นอดีตได้ / จ่ายแล้วไม่ระบุวัน = วันนี้ (ไทย)
    const p = await newPay(m, ev, { title: 'จ่ายแล้วย้อนหลัง', amount: '1.10', paid_date: addDays(T, -30), paid_method: 'cash' });
    eq([p.paid, p.paid_date, p.paid_method, p.state], [true, addDays(T, -30), 'cash', 'paid']);
    const q = await newPay(m, ev, { title: 'ค่าเค้กสมมุติ', amount: '2500.5', due_date: addDays(T, 7) });
    eq([q.paid, q.paid_date, q.state, q.days], [false, null, 'due', 7]);
    money(q.amount, 2500.5);
    eq((await ctx.pg.one(`select amount::text as a from public.wplan_payments where id = $1`, [q.id])).a, '2500.50');
    const q2 = (await pay(m, ev, { id: q.id, updated_at: q.updated_at, paid: true, paid_method: 'card' })).row;
    eq([q2.paid, q2.paid_date, q2.paid_method], [true, T, 'card']);
    const q3 = (await pay(m, ev, { id: q2.id, updated_at: q2.updated_at, note: 'แก้หมายเหตุ' })).row;
    eq([q3.paid_date, q3.paid_method, q3.note], [T, 'card', 'แก้หมายเหตุ'], 'จ่ายแล้วยังอยู่');
    await expectErr(() => pay(m, ev, { id: q3.id, updated_at: q3.updated_at, paid_date: null }), INVALID);
    const q4 = (await pay(m, ev, { id: q3.id, updated_at: q3.updated_at, paid: false })).row;
    eq([q4.paid, q4.paid_date, q4.paid_method, q4.state], [false, null, null, 'due']);
    // วันที่จ่ายเดิมที่ตั้งไว้ไม่ถูกตรวจซ้ำเมื่อแก้ช่องอื่น
    // หมวดตามเวนเดอร์ (ตอนสร้าง ถ้าไม่ส่ง category_id) ; ส่ง category_id: null = ไม่ระบุหมวด
    const c = await cat(m, ev, 'หมวดของร้าน');
    const v = (await m.rpc('wplan_save_vendor', { p_event_id: ev, p: { client_id: uuid(), name: 'ร้านมีหมวด', category_id: c.id } })).row;
    const w1 = await newPay(m, ev, { title: 'ตามร้าน', vendor_id: v.id, amount: 1 });
    eq([w1.category_id, w1.vendor_name], [c.id, 'ร้านมีหมวด']);
    const w2 = await newPay(m, ev, { title: 'ไม่ระบุหมวด', vendor_id: v.id, category_id: null, amount: 1 });
    eq(w2.category_id, null);
    const w3 = (await pay(m, ev, { id: w2.id, updated_at: w2.updated_at, vendor_id: null })).row;
    eq([w3.vendor_id, w3.vendor_name], [null, null]);
    // ประวัติรายการจ่าย = ยอดเงิน (money = true) และเก็บยอดเดิม/ใหม่
    const w4 = (await pay(m, ev, { id: w1.id, updated_at: w1.updated_at, amount: '2.50' })).row;
    money(w4.amount, 2.5);
    const h = await m.rpc('wplan_history', { p_event_id: ev, p_entity: 'payment', p_entity_id: w1.id });
    eq(h.rows.map((r) => [r.action, r.money]), [['update', true], ['create', true]]);
    eq(h.rows[0].detail.amount, [1, 2.5]);
    eq(h.rows[0].actor_name, 'ผู้จัดการผังงาน');
  });

  test('ยกเลิก/กู้คืนรายการจ่าย: ต้องมีเหตุผล ; กดซ้ำ = ผลเดิม ; รายการที่ยกเลิกแก้ไม่ได้ ; กู้คืนเฉพาะผู้จัดการ', async (ctx, st) => {
    const m = st.u.smgr;
    const s = st.u.sstaff;
    const { event } = await seedEvent(m, { name1: 'ยกเลิก', name2: 'กู้คืน' });
    const ev = event.id;
    await m.rpc('seat_env_save_settings', { p_event_id: ev, p: { staff_see_all: true } });
    const p = await newPay(s, ev, { title: 'มัดจำร้านสมมุติ', amount: '4500' });
    await expectErr(() => s.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: true, p_reason: '', p_updated_at: p.updated_at }),
      'กรุณาระบุเหตุผลที่ยกเลิกรายการ (2–300 ตัวอักษร)');
    await expectErr(() => s.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: null, p_reason: 'ทดสอบ', p_updated_at: p.updated_at }), INVALID);
    const c1 = await s.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: true, p_reason: 'ร้านปิดกิจการ', p_updated_at: p.updated_at });
    eq([c1.already_saved, c1.row.cancelled, c1.row.cancel_reason, c1.row.cancelled_by_name], [false, true, 'ร้านปิดกิจการ', 'พนักงานผังงาน']);
    eq(c1.summary.money.cancelled_count, 1);
    money(c1.summary.money.total.actual, 0);
    const c2 = await s.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: true, p_reason: 'กดซ้ำ', p_updated_at: p.updated_at });
    eq([c2.already_saved, c2.row.cancel_reason, c2.row.updated_at], [true, 'ร้านปิดกิจการ', c1.row.updated_at]);
    await expectErr(() => pay(s, ev, { id: p.id, updated_at: c1.row.updated_at, amount: 1 }), 'รายการนี้ถูกยกเลิกแล้ว — กู้คืนก่อนจึงจะแก้ไขได้', { hint: 'payment_cancelled' });
    await expectErr(() => s.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: false, p_reason: 'ขอคืน', p_updated_at: c1.row.updated_at }), MGR_ONLY, { code: '42501' });
    await expectErr(() => m.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: false, p_reason: 'x', p_updated_at: c1.row.updated_at }),
      'กรุณาระบุเหตุผลที่กู้คืนรายการ (2–300 ตัวอักษร)');
    const r1 = await m.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: false, p_reason: 'ร้านกลับมาเปิด', p_updated_at: c1.row.updated_at });
    eq([r1.already_saved, r1.row.cancelled, r1.row.cancel_reason, r1.row.cancelled_at], [false, false, null, null]);
    money(r1.summary.money.total.actual, 4500);
    const r2 = await m.rpc('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: false, p_reason: 'ซ้ำ', p_updated_at: c1.row.updated_at });
    eq(r2.already_saved, true);
    await expectErr(() => m.rpc('wplan_set_payment_cancelled', { p_id: uuid(), p_cancelled: true, p_reason: 'ไม่มี', p_updated_at: 'x' }), 'ไม่พบรายการนี้', { hint: 'not_found' });
    const h = await m.rpc('wplan_history', { p_event_id: ev, p_entity: 'payment', p_entity_id: p.id });
    eq(h.rows.map((r) => r.action), ['restore', 'cancel', 'create']);
    eq([h.rows[0].detail.reason, h.rows[0].detail.old_reason], ['ร้านกลับมาเปิด', 'ร้านปิดกิจการ']);
    // ไม่มีทางลบรายการจ่ายจริง (wplan_delete ไม่รับ payment ; ตารางลบตรงไม่ได้)
    await expectErr(() => m.rpc('wplan_delete', { p_kind: 'payment', p_id: p.id, p_updated_at: r1.row.updated_at }), INVALID);
    await expectErr(() => ctx.service.query(`delete from public.wplan_payments where id = $1`, [p.id]), 'งานนี้มีรายการจ่ายเงินในแท็บ "วางแผนงาน" 1 รายการ', { hint: 'plan_payments_exist' });
  });

  test('วันครบกำหนดอัตโนมัติของเช็คลิสต์: เลื่อนเดือนแบบปฏิทิน (31 มี.ค. − 1 เดือน = 28 ก.พ., 29 ก.พ. − 12 เดือน = 28 ก.พ.) ; ตั้งเองชนะ ; หลังงาน +14 วัน', async (ctx, st) => {
    const m = st.u.smgr;
    const { event } = await seedEvent(m, { name1: 'ครบ', name2: 'กำหนด', event_date: '2027-03-31' });
    const ev = event.id;
    const due = {};
    for (const p of PERIODS) due[p] = (await task(m, ev, { period: p, title: `งานช่วง ${p}` })).due;
    eq(due, { m12: '2026-03-31', m8: '2026-07-31', m6: '2026-09-30', m4: '2026-11-30', m2: '2027-01-31', m1: '2027-02-28',
      w2: '2027-03-17', w1: '2027-03-24', day: '2027-03-31', after: '2027-04-14' });
    const own = await task(m, ev, { period: 'm1', title: 'ตั้งวันเอง', due_date: '2027-01-15' });
    eq([own.due_date, own.due], ['2027-01-15', '2027-01-15']);
    const { event: leap } = await seedEvent(m, { name1: 'ปี', name2: 'อธิกสุรทิน', event_date: '2028-02-29' });
    eq((await task(m, leap.id, { period: 'm12', title: 'ปีก่อน' })).due, '2027-02-28');
    eq((await task(m, leap.id, { period: 'm1', title: 'เดือนก่อน' })).due, '2028-01-29');
    // เปลี่ยนวันงาน = วันครบกำหนดอัตโนมัติเลื่อนตาม (ไม่ได้เก็บไว้)
    const e = (await m.rpc('seat_get_event', { p_id: ev })).event;
    await m.rpc('seat_update_event', { p: { id: ev, updated_at: e.updated_at, event_date: '2027-05-31' } });
    const g = await m.rpc('wplan_get', { p_event_id: ev });
    eq(g.tasks.find((t) => t.period === 'm1' && t.due_date === null).due, '2027-04-30');
    eq(g.tasks.find((t) => t.title === 'ตั้งวันเอง').due, '2027-01-15');
  });

  test('ความคืบหน้าเช็คลิสต์: ข้าม (skip) ไม่นับ ; เปอร์เซ็นต์ปัดลง ; เลยกำหนด = ยังไม่เสร็จและครบกำหนดก่อนวันนี้ ; ครบทุกช่วงเวลา', async (ctx, st) => {
    const m = st.u.smgr;
    const T = st.today;
    const { event } = await seedEvent(m, { name1: 'ความ', name2: 'คืบหน้า', event_date: addDays(T, 10) });
    const ev = event.id;
    const late = await task(m, ev, { period: 'w2', title: 'ครบกำหนดแล้ว' }); // วันงาน − 14 = 4 วันก่อน
    eq([late.due, late.overdue], [addDays(T, -4), true]);
    const doing = await task(m, ev, { period: 'w2', title: 'กำลังทำแต่เลยกำหนด', status: 'doing' });
    eq(doing.overdue, true);
    const doneLate = await task(m, ev, { period: 'w2', title: 'เสร็จแล้ว', status: 'done' });
    eq(doneLate.overdue, false);
    const todayDue = await task(m, ev, { period: 'w1', title: 'ครบวันนี้', due_date: T });
    eq(todayDue.overdue, false, 'ครบกำหนดวันนี้ยังไม่เลย');
    await task(m, ev, { period: 'w1', title: 'ข้ามไป', status: 'skip', due_date: addDays(T, -1) });
    const s = (await m.rpc('wplan_get', { p_event_id: ev })).summary.tasks;
    eq([s.total, s.todo, s.doing, s.done, s.skip, s.countable, s.overdue, s.percent], [5, 2, 1, 1, 1, 4, 2, 25]);
    eq(s.by_period.map((x) => x.period), PERIODS);
    const w2 = s.by_period.find((x) => x.period === 'w2');
    eq([w2.total, w2.done, w2.skip, w2.countable, w2.overdue, w2.percent], [3, 1, 0, 3, 2, 33]);
    const w1 = s.by_period.find((x) => x.period === 'w1');
    eq([w1.total, w1.done, w1.skip, w1.countable, w1.overdue, w1.percent], [2, 0, 1, 1, 0, 0]);
    eq(s.by_period.find((x) => x.period === 'm12'), { period: 'm12', total: 0, done: 0, skip: 0, countable: 0, overdue: 0, percent: null });
    // 2 ใน 3 = 66 (ปัดลง ไม่ใช่ 67)
    const cur = (await m.rpc('wplan_get', { p_event_id: ev })).tasks.find((t) => t.id === late.id);
    const r = await m.rpc('wplan_save_task', { p_event_id: ev, p: { id: cur.id, updated_at: cur.updated_at, status: 'done' } });
    eq(r.summary.tasks.by_period.find((x) => x.period === 'w2').percent, 66);
    eq(r.summary.tasks.percent, 50);
    // งานที่ยังไม่มีเช็คลิสต์ = ความคืบหน้าว่าง (ไม่ใช่ 0%)
    const { event: e2 } = await seedEvent(m, { name1: 'ว่าง', name2: 'เปล่า' });
    const s2 = (await m.rpc('wplan_get', { p_event_id: e2.id })).summary.tasks;
    eq([s2.total, s2.percent, s2.by_period.length], [0, null, 10]);
  });
}
