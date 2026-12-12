// ผลตรวจบัคทั้งแอป 11/12/2569 กลุ่ม b.oncloud (supabase-fix-26-wedding.sql):
//   1) งาน "เลื่อนงาน" ที่ยังไม่ได้วันใหม่: งวดที่ผูกกับวันงานเดิม (ครบกำหนดตั้งแต่วันที่เลื่อนหรือวันงานเดิม วันไหนก่อน) = รอวันงานใหม่
//      ไม่ถึงกำหนด/ไม่เลยกำหนด ทั้งในงวดชำระ งวดถัดไป ตัวเลขบนเมนู ภาพรวมวันนี้ และหน้าติดตามงานของลูกค้า
//      งวดที่ค้างอยู่ก่อนเลื่อน (มัดจำ) ยังเลยกำหนดตามเดิม ; กลับมาจัดงานแล้วคิดตามวันใหม่ตามปกติ
//      กดเลื่อนหลังวันงานผ่านไปแล้ว (งานเลื่อนกะทันหัน มากดทีหลัง) → ยอดที่ครบกำหนดวันงานเดิมก็รอวันใหม่ (ตรวจซ้ำ 11/12/2569)
//   2) งานยกเลิก: กำไรขั้นต้น = null (หน้ารายละเอียดงาน + ส่งออก CSV) — งานอื่นเหมือนเดิม ตรงกับการ์ดกำไรในหน้ารายงาน
//   3) ไฟล์ไม่แก้ข้อมูลแถวไหนเลย · รันซ้ำได้ · ตรวจของที่ต้องมีก่อน · เนื้อฟังก์ชัน = ต้นฉบับ + บรรทัด fix-26 เท่านั้น
// "เวลาผ่านไป" จำลองด้วยการเขียน pos_bkk_today() ใหม่ในฐานข้อมูลทดสอบชั่วคราว (ไม่แก้แถวข้อมูลงาน)
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, money, expectErr, REPO } from '../run.mjs';
import { makeUsers, seed, payload, create, pay, bkkToday, addDays } from './lib/wed.js';

const FIX07 = 'supabase-fix-07-wedding.sql';
const FIX11 = 'supabase-fix-11-wedding-source-detail.sql';
const FIX26 = 'supabase-fix-26-wedding.sql';
const ALL_OK = [1, 2, 3, 4, 5].map((n) => [n, 'ถูกต้อง']);
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.d = await seed(ctx, st.u);
  st.today = await bkkToday(ctx);
  await st.u.mgr.rpc('wed_save_settings', { p_settings: { max_jobs_per_day: 0 } });
}

const get = (u, id) => u.rpc('wed_get_booking', { p_booking_id: id });
const inst = (b) => b.installments.map((i) => [i.label, i.due_date, i.amount_remaining, i.status, i.overdue]);

// เนื้อฟังก์ชัน (create or replace ... $$;) จากไฟล์ SQL
async function fnBlock(file, name) {
  const text = (await readFile(path.join(REPO, file), 'utf8')).replace(/\r\n/g, '\n');
  const head = `create or replace function public.${name}(`;
  const start = text.indexOf(head);
  ok(start >= 0 && text.indexOf(head, start + 1) < 0, `หา ${name} ใน ${file} ไม่เจอ หรือมีมากกว่า 1 ที่`);
  const end = text.indexOf('\n$$;', start);
  return text.slice(start, end + 4);
}

// จำลองวันนี้ = วันจริง + n วัน (เฉพาะฐานข้อมูลทดสอบ)
async function shiftToday(ctx, n) {
  await ctx.pg.query(`create or replace function public.pos_bkk_today() returns date language sql stable security definer
                        set search_path = public as $$ select ((now() at time zone 'Asia/Bangkok')::date + ${Number(n)}) $$`);
}

// งานยืนยันแล้ว: มัดจำ 13,500 จ่ายแล้ว ยอดคงเหลือ 31,500 ชำระ ณ วันงาน (fix-09)
async function confirmedPaid(st, day, couple) {
  const b = await create(st.u.staff, payload(st.d, day, { couple_names: couple }));
  await pay(st.u.staff, b.id, 13500);
  return st.u.staff.rpc('wed_confirm', { p_booking_id: b.id });
}

// สำเนาข้อมูลทุกตารางของ b.oncloud (ไว้เทียบก่อน/หลังรันไฟล์)
async function snapshot(ctx) {
  const out = {};
  for (const t of ['wed_bookings', 'wed_installments', 'wed_payments', 'wed_sessions', 'wed_session_crew', 'wed_deliverables',
    'wed_charges', 'wed_logs', 'wed_customers', 'wed_settings', 'wed_crew', 'wed_packages', 'wed_addons', 'wed_booking_addons']) {
    out[t] = (await ctx.pg.one(`select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text), '[]'::jsonb) as v from public.${t} as x`)).v;
  }
  return out;
}

export function register(test) {
  test('fix-26: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ)', async (ctx) => {
    eq(checkRows(ctx.loadResults[FIX26]), ALL_OK);
  });

  test('เนื้อ 5 ฟังก์ชัน = ต้นฉบับ (fix-07 / fix-11) ทุกตัวอักษร นอกจากบรรทัดที่มีคำว่า fix-26 · ฐานข้อมูลใช้เนื้อของ fix-26', async (ctx) => {
    const src = { wed_installment_rows: FIX07, wed_next_due_json: FIX07, wed_today: FIX07, wed_export_bookings: FIX07, wed_booking_json: FIX11 };
    for (const [name, file] of Object.entries(src)) {
      const orig = (await fnBlock(file, name)).split('\n');
      const mine = await fnBlock(FIX26, name);
      const kept = mine.split('\n').filter((l) => !l.includes('fix-26'));
      // ทุกบรรทัดที่ไม่มีคำว่า fix-26 ต้องเป็นบรรทัดเดิมของต้นฉบับ ตามลำดับเดิม (ไม่มีบรรทัดที่แก้โดยไม่บอก)
      let j = 0;
      for (const line of kept) {
        while (j < orig.length && orig[j] !== line) j += 1;
        ok(j < orig.length, `${name}: บรรทัดนี้ไม่ใช่ของต้นฉบับ (${file}) และไม่มีคำว่า fix-26: ${line.trim()}`);
        j += 1;
      }
      const marked = mine.split('\n').length - kept.length;
      ok(marked > 0, `${name} ไม่มีบรรทัด fix-26`);
      ok(orig.length - kept.length <= marked, `${name}: บรรทัดต้นฉบับหายไปมากกว่าบรรทัดที่แก้`);
      const live = (await ctx.pg.one(`select p.prosrc from pg_proc as p where p.pronamespace = 'public'::regnamespace and p.proname = $1`, [name])).prosrc;
      ok(mine.includes(live.replace(/\r\n/g, '\n')), `${name} ในฐานข้อมูลไม่ใช่เนื้อของ fix-26`);
    }
  });

  test('งานเลื่อน (ยังไม่ได้วันใหม่): วันเดิมผ่านไป → ยอดคงเหลือไม่เลยกำหนด ทุกหน้าจอ · มัดจำที่ค้างก่อนเลื่อนยังเลยกำหนด · งานปกติเลยกำหนดตามเดิม', async () => {
    const ctx = await createDb();
    try {
      const st = { u: await makeUsers(ctx) };
      st.d = await seed(ctx, st.u);
      st.today = await bkkToday(ctx);
      await st.u.mgr.rpc('wed_save_settings', { p_settings: { max_jobs_per_day: 0 } });
      const day = addDays(st.today, 10);
      // P: มัดจำครบ ยืนยันแล้ว → เลื่อน (วันเดิมยังอยู่)
      let p = await confirmedPaid(st, day, 'คุณเอ & คุณบี');
      p = await st.u.staff.rpc('wed_postpone', { p_booking_id: p.id, p_reason: 'ลูกค้าขอเลื่อน รอฤกษ์ใหม่' });
      eq(inst(p), [['มัดจำ', st.today, 0, 'paid', false], ['ยอดคงเหลือ', day, 31500, 'upcoming', false]]);
      eq(p.next_due, { seq: 2, label: 'ยอดคงเหลือ', due_date: null, amount: 31500, overdue: false, deferred: true });
      // H: ยืนยันแบบบังคับยังไม่ได้มัดจำ + แผนงวดแก้เอง (มัดจำครบกำหนด 3 วันก่อน) → เลื่อน
      let h = await create(st.u.staff, payload(st.d, day, { couple_names: 'คุณซี & คุณดี', status: 'confirmed', force: true }));
      h = await st.u.staff.rpc('wed_set_installments', { p_booking_id: h.id, p_items: [
        { label: 'มัดจำ', amount: 13500, due_date: addDays(st.today, -3) }, { label: 'งวดสุดท้าย', amount: 31500, due_date: day }] });
      h = await st.u.staff.rpc('wed_postpone', { p_booking_id: h.id, p_reason: 'เลื่อนงาน' });
      eq(inst(h), [['มัดจำ', addDays(st.today, -3), 13500, 'due', true], ['งวดสุดท้าย', day, 31500, 'upcoming', false]]);
      eq(h.next_due, { seq: 1, label: 'มัดจำ', due_date: addDays(st.today, -3), amount: 13500, overdue: true });
      // C: งานปกติ (ไม่เลื่อน) วันเดียวกัน
      const c = await confirmedPaid(st, day, 'คุณอี & คุณเอฟ');
      eq((await st.u.staff.rpc('wed_badges')).installments_overdue, 1);

      // ผ่านไป 13 วัน (วันเดิมผ่านมาแล้ว 3 วัน)
      await shiftToday(ctx, 13);
      const now = addDays(st.today, 13);
      p = await get(st.u.staff, p.id);
      eq(inst(p), [['มัดจำ', st.today, 0, 'paid', false], ['ยอดคงเหลือ', day, 31500, 'upcoming', false]]);
      eq(p.next_due, { seq: 2, label: 'ยอดคงเหลือ', due_date: null, amount: 31500, overdue: false, deferred: true });
      h = await get(st.u.staff, h.id);
      eq(inst(h), [['มัดจำ', addDays(st.today, -3), 13500, 'due', true], ['งวดสุดท้าย', day, 31500, 'upcoming', false]]);
      const cc = await get(st.u.staff, c.id);
      eq(inst(cc)[1], ['ยอดคงเหลือ', day, 31500, 'due', true]);
      eq(cc.next_due, { seq: 2, label: 'ยอดคงเหลือ', due_date: day, amount: 31500, overdue: true });
      // ตัวเลขบนเมนู = มัดจำของ H + ยอดคงเหลือของ C (เดิมนับยอดคงเหลือของ P และ H ด้วย = 4)
      eq((await st.u.staff.rpc('wed_badges')).installments_overdue, 2);
      // ภาพรวมวันนี้ / หน้ารับเงิน: ไม่มีงวดที่รอวันงานใหม่
      const t = await st.u.staff.rpc('wed_today', {});
      eq(t.installments_due.filter((x) => [p.id, h.id, c.id].includes(x.booking_id))
        .map((x) => [x.couple_names, x.label, x.amount_remaining, x.overdue]).sort(),
      [['คุณซี & คุณดี', 'มัดจำ', 13500, true], ['คุณอี & คุณเอฟ', 'ยอดคงเหลือ', 31500, true]]);
      // ปฏิทิน/รายละเอียดวัน (วันเดิม) ใช้งวดถัดไปตัวเดียวกัน — งานเลื่อนไม่อยู่ในปฏิทิน
      // หน้าติดตามงานของลูกค้า (anon)
      const pub = await ctx.anon.rpc('wed_public_booking', { p_token: p.public_token });
      eq([pub.status, pub.next_due], ['postponed', { seq: 2, label: 'ยอดคงเหลือ', due_date: null, amount: 31500, overdue: false, deferred: true }]);
      eq(pub.installments.map((i) => [i.label, i.status, i.overdue]), [['มัดจำ', 'paid', false], ['ยอดคงเหลือ', 'upcoming', false]]);
      const pubC = await ctx.anon.rpc('wed_public_booking', { p_token: cc.public_token });
      eq([pubC.next_due.overdue, pubC.next_due.due_date, 'deferred' in pubC.next_due], [true, day, false]);

      // ไม่มีแผนงวด (งวดถัดไปแบบยอดคงเหลือทั้งงาน) ก็ใช้กฎเดียวกัน — ลบงวดในฐานข้อมูลทดสอบเพื่อดูอีกทางของฟังก์ชัน
      await ctx.pg.query(`delete from public.wed_installments where booking_id = $1`, [p.id]);
      eq((await get(st.u.staff, p.id)).next_due, { seq: null, label: 'ยอดคงเหลือ', due_date: null, amount: 31500, overdue: false, deferred: true });
      await ctx.pg.query(`delete from public.wed_installments where booking_id = $1`, [c.id]);
      eq((await get(st.u.staff, c.id)).next_due, { seq: null, label: 'ยอดคงเหลือ', due_date: day, amount: 31500, overdue: true });

      // ได้วันใหม่ → กลับมาจัดงาน: งวดกลับมาคิดตามวันใหม่ตามปกติ (ไม่มีคีย์ deferred)
      const newDay = addDays(now, 40);
      p = await get(st.u.staff, p.id);
      p = await st.u.staff.rpc('wed_update_booking', {
        p_booking_id: p.id, p_updated_at: p.updated_at, p_payload: { sessions: [{ id: p.sessions[0].id, session_type: 'reception', date: newDay }] },
      });
      p = await st.u.staff.rpc('wed_resume', { p_booking_id: p.id });
      eq(p.status, 'confirmed');
      eq(inst(p)[1], ['ยอดคงเหลือ', newDay, 31500, 'upcoming', false]);
      eq(p.next_due, { seq: 2, label: 'ยอดคงเหลือ', due_date: newDay, amount: 31500, overdue: false });
    } finally {
      await ctx.db.close();
    }
  });

  test('งานเลื่อนที่กดเลื่อนหลังวันงานผ่านไปแล้ว: ยอดที่ครบกำหนดวันงานเดิม = รอวันงานใหม่ · งวดที่ค้างก่อนวันงานยังเลยกำหนด', async () => {
    const ctx = await createDb();
    try {
      const st = { u: await makeUsers(ctx) };
      st.d = await seed(ctx, st.u);
      st.today = await bkkToday(ctx);
      await st.u.mgr.rpc('wed_save_settings', { p_settings: { max_jobs_per_day: 0 } });
      const day = addDays(st.today, 10);
      // L: มัดจำครบ ยืนยันแล้ว (ยอดคงเหลือชำระ ณ วันงาน)
      let l = await confirmedPaid(st, day, 'คุณเค & คุณแอล');
      // M: ยืนยันแบบบังคับ แผนแก้เอง — มัดจำครบกำหนดก่อนวันงาน 5 วัน (ไม่ได้จ่าย) + งวดสุดท้าย ณ วันงาน
      let m = await create(st.u.staff, payload(st.d, day, { couple_names: 'คุณเอ็ม & คุณเอ็น', status: 'confirmed', force: true }));
      m = await st.u.staff.rpc('wed_set_installments', { p_booking_id: m.id, p_items: [
        { label: 'มัดจำ', amount: 13500, due_date: addDays(day, -5) }, { label: 'งวดสุดท้าย', amount: 31500, due_date: day }] });
      // วันงานผ่านไป 1 วัน (งานถูกเลื่อนกะทันหัน) แล้วทีมงานค่อยมากดเลื่อน — จำลองวันที่กดเลื่อนในฐานข้อมูลทดสอบ
      await shiftToday(ctx, 11);
      for (const id of [l.id, m.id]) {
        await st.u.staff.rpc('wed_postpone', { p_booking_id: id, p_reason: 'เลื่อนกะทันหัน' });
        await ctx.pg.query(`update public.wed_bookings set postponed_at = now() + interval '11 days' where id = $1`, [id]);
      }
      l = await get(st.u.staff, l.id);
      eq(l.status, 'postponed');
      eq(inst(l), [['มัดจำ', st.today, 0, 'paid', false], ['ยอดคงเหลือ', day, 31500, 'upcoming', false]]);
      eq(l.next_due, { seq: 2, label: 'ยอดคงเหลือ', due_date: null, amount: 31500, overdue: false, deferred: true });
      m = await get(st.u.staff, m.id);
      eq(inst(m), [['มัดจำ', addDays(day, -5), 13500, 'due', true], ['งวดสุดท้าย', day, 31500, 'upcoming', false]]);
      eq(m.next_due, { seq: 1, label: 'มัดจำ', due_date: addDays(day, -5), amount: 13500, overdue: true });
      // ตัวเลขบนเมนู = มัดจำของ M เท่านั้น (เดิมนับยอดคงเหลือของ L และงวดสุดท้ายของ M ด้วย = 3)
      eq((await st.u.staff.rpc('wed_badges')).installments_overdue, 1);
      const t = await st.u.staff.rpc('wed_today', {});
      eq(t.installments_due.filter((x) => [l.id, m.id].includes(x.booking_id)).map((x) => [x.couple_names, x.label, x.overdue]),
        [['คุณเอ็ม & คุณเอ็น', 'มัดจำ', true]]);
      // หน้าติดตามงานของลูกค้า: ไม่ขึ้น "เลยกำหนดชำระตั้งแต่ <วันเดิม>"
      const pub = await ctx.anon.rpc('wed_public_booking', { p_token: l.public_token });
      eq(pub.next_due, { seq: 2, label: 'ยอดคงเหลือ', due_date: null, amount: 31500, overdue: false, deferred: true });
      eq(pub.installments.map((i) => [i.label, i.status, i.overdue]), [['มัดจำ', 'paid', false], ['ยอดคงเหลือ', 'upcoming', false]]);
      // ไม่มีแผนงวด (ยอดคงเหลือทั้งงาน ครบกำหนดวันงานเดิม) ก็รอวันใหม่เช่นกัน
      await ctx.pg.query(`delete from public.wed_installments where booking_id = $1`, [l.id]);
      eq((await get(st.u.staff, l.id)).next_due, { seq: null, label: 'ยอดคงเหลือ', due_date: null, amount: 31500, overdue: false, deferred: true });
    } finally {
      await ctx.db.close();
    }
  });

  test('งานเลื่อน: ลบวันที่ของคิวระหว่างรอวันใหม่ (ไม่มีวันครบกำหนด) / เลื่อนจากล็อกคิว — ไม่มีเลยกำหนด ไม่พัง', async (ctx, st) => {
    const day = addDays(st.today, 20);
    let b = await confirmedPaid(st, day, 'คุณจี & คุณเอช');
    b = await st.u.staff.rpc('wed_postpone', { p_booking_id: b.id, p_reason: 'รอฤกษ์' });
    b = await st.u.staff.rpc('wed_update_booking', {
      p_booking_id: b.id, p_updated_at: b.updated_at, p_payload: { sessions: [{ id: b.sessions[0].id, session_type: 'reception', date: null }] },
    });
    eq(inst(b)[1].slice(1), [null, 31500, 'upcoming', false]);
    eq([b.next_due.due_date, b.next_due.overdue], [null, false]);
    // ล็อกคิว (ยังไม่ได้มัดจำ) เลื่อนวันเดียวกับที่สร้าง: งวดมัดจำครบกำหนดวันที่เลื่อน = รอวันงานใหม่เช่นกัน (งานไม่กันคิวแล้ว)
    let hold = await create(st.u.staff, payload(st.d, day, { couple_names: 'คุณไอ & คุณเจ', status: 'hold' }));
    hold = await st.u.staff.rpc('wed_postpone', { p_booking_id: hold.id, p_reason: 'ลูกค้าขอเลื่อน' });
    eq(hold.installments.map((i) => [i.label, i.status, i.overdue]), [['มัดจำ', 'upcoming', false], ['ยอดคงเหลือ', 'upcoming', false]]);
    eq([hold.next_due.label, hold.next_due.due_date, hold.next_due.deferred], ['มัดจำ', null, true]);
  });

  test('งานยกเลิก: กำไรขั้นต้น = null (หน้ารายละเอียดงาน + ส่งออก CSV) · งานอื่นเหมือนเดิม · การ์ดกำไรในรายงานไม่เปลี่ยน', async (ctx, st) => {
    const day = addDays(st.today, 200);
    const range = { p_from: day, p_to: day };
    const crew = [{ crew_id: st.d.crew[0].id, fee: 4000 }];
    const conf = await create(st.u.mgr, payload(st.d, day, { couple_names: 'ยืนยัน กำไร', status: 'confirmed', force: true,
      sessions: [{ date: day, start_time: '10:00', end_time: '14:00', crew }] }));
    const inq = await create(st.u.staff, payload(st.d, day, { couple_names: 'สอบถาม กำไร' }));
    let can = await confirmedPaid(st, day, 'ยกเลิก กำไร');
    can = await st.u.mgr.rpc('wed_cancel', { p_booking_id: can.id, p_reason: 'ลูกค้ายกเลิก' });
    eq(can.status, 'cancelled');
    const gc = await get(st.u.mgr, can.id);
    eq(gc.money.profit, null);
    money(gc.money.crew_cost_total, 0);   // ค่าตัวทีม (ต้นทุน) ยังส่งมาเหมือนเดิม
    money((await get(st.u.mgr, conf.id)).money.profit, 45000 - 4000);
    money((await get(st.u.mgr, inq.id)).money.profit, 45000);   // งานสอบถาม = กำไรโดยประมาณตามเดิม
    ok(!('profit' in (await get(st.u.staff, can.id)).money), 'พนักงานต้องไม่เห็นกำไร');
    const rows = await st.u.mgr.rpcRows('wed_export_bookings', range);
    const by = Object.fromEntries(rows.map((r) => [r.couple_names, r]));
    eq(by['ยกเลิก กำไร'].profit, null);
    money(by['ยกเลิก กำไร'].paid, 13500);
    money(by['ยืนยัน กำไร'].profit, 41000);
    money(by['ยืนยัน กำไร'].crew_cost_total, 4000);
    money(by['สอบถาม กำไร'].profit, 45000);
    // รายงาน (ไม่ได้แก้): นับเฉพาะงานยืนยันแล้วขึ้นไป
    money((await st.u.mgr.rpc('wed_report', range)).profit_total, 41000);
  });

  test('ไฟล์ไม่แก้ข้อมูลแถวไหนเลย · รันซ้ำได้ · รัน fix-11 ซ้ำทีหลังแล้วตารางตรวจผลจับได้ (รัน fix-26 ต่อ = กลับมาครบ)', async () => {
    const ctx = await createDb({ upTo: 'supabase-fix-20-seating-merge-tables.sql' });
    try {
      const u = await makeUsers(ctx);
      const d = await seed(ctx, u);
      const today = await bkkToday(ctx);
      await u.mgr.rpc('wed_save_settings', { p_settings: { max_jobs_per_day: 0 } });
      const day = addDays(today, 15);
      const st = { u, d };
      const a = await confirmedPaid(st, day, 'ก่อนรัน เลื่อน');
      await u.staff.rpc('wed_postpone', { p_booking_id: a.id, p_reason: 'เลื่อน' });
      const b = await confirmedPaid(st, day, 'ก่อนรัน ยกเลิก');
      await u.mgr.rpc('wed_cancel', { p_booking_id: b.id, p_reason: 'ยกเลิก' });
      const c = await create(u.staff, payload(d, day, { couple_names: 'ก่อนรัน แก้งวด', status: 'confirmed', force: true }));
      await u.staff.rpc('wed_set_installments', { p_booking_id: c.id, p_items: [{ amount: 20000, due_date: today }, { amount: 25000, due_date: addDays(day, -10) }] });
      const before = await snapshot(ctx);
      eq((await get(u.mgr, b.id)).money.profit, 45000);   // ก่อน fix-26 = แบบเดิม

      let res = await loadSqlFile(ctx, FIX26);
      eq(checkRows(res), ALL_OK);
      res = await loadSqlFile(ctx, FIX26);
      eq(checkRows(res), ALL_OK);
      eq(await snapshot(ctx), before, 'รันไฟล์แล้วข้อมูลต้องเหมือนเดิมทุกแถว');
      eq((await get(u.mgr, b.id)).money.profit, null);
      eq((await get(u.staff, a.id)).next_due.deferred, true);

      // รัน fix-11 ซ้ำ → งานแบบเต็มกลับเป็นแบบเดิม → ตารางตรวจผลแถว 3 จับได้ ; รัน fix-26 ต่อ = ครบ
      await loadSqlFile(ctx, FIX11);
      const sel = (await readFile(path.join(REPO, FIX26), 'utf8')).replace(/\r\n/g, '\n');
      const check = sel.slice(sel.lastIndexOf('select x.ord'));
      const rows = (await ctx.pg.all(check)).map((r) => [r['ลำดับ'], r['ผล']]);
      eq(rows[2], [3, 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย']);
      eq(checkRows(await loadSqlFile(ctx, FIX26)), ALL_OK);
      eq(await snapshot(ctx), before, 'รันซ้ำแล้วข้อมูลต้องเหมือนเดิมทุกแถว');
    } finally {
      await ctx.db.close();
    }
  });

  test('ยังไม่ได้รัน fix-07 / fix-11 → fix-26 หยุดทันทีพร้อมข้อความไทย และไม่สร้างอะไรเลย', async () => {
    for (const [upTo, want] of [['supabase-fix-06-rental-online.sql', 'ต้องรัน supabase-fix-07-wedding.sql'],
      ['supabase-fix-10-wedding-package-detail.sql', 'ต้องรัน supabase-fix-11-wedding-source-detail.sql']]) {
      const ctx = await createDb({ upTo });
      try {
        await expectErr(() => loadSqlFile(ctx, FIX26), want);
        eq((await ctx.pg.one(`select to_regprocedure('public.wed_due_deferred(text, timestamptz, date, date)') is null as gone`)).gone, true);
      } finally {
        await ctx.db.close();
      }
    }
  });

  test('สิทธิ์: ตัวช่วยใหม่ wed_due_deferred เรียกตรงไม่ได้ทุกบทบาท · anon เรียกได้แค่ wed_public_booking', async (ctx, st) => {
    const args = { p_status: 'postponed', p_postponed_at: null, p_first_day: null, p_due_date: null };
    await expectErr(() => ctx.anon.rpc('wed_due_deferred', args), 'permission denied');
    await expectErr(() => st.u.mgr.rpc('wed_due_deferred', args), 'permission denied');
    await expectErr(() => st.u.admin.rpc('wed_installment_rows', { p_booking_id: st.d.cust.id }), 'permission denied');
    const r = await ctx.pg.all(`select p.proname from pg_proc as p
                                 where p.pronamespace = 'public'::regnamespace and p.proname like 'wed\\_%'
                                   and has_function_privilege('anon', p.oid, 'EXECUTE')`);
    eq(r.map((x) => x.proname), ['wed_public_booking']);
  });
}
