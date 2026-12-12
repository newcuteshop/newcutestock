// ผลตรวจบัคทั้งแอป รอบ 3 (12/12/2569) กลุ่ม b.oncloud (supabase-fix-30-wedding2.sql):
//   1) วันครบกำหนดงวด (wed_set_installments) และกำหนดส่งงาน (wed_save_deliverable) กันปีผิด (ปี พ.ศ.):
//      ย้อนหลังไม่เกิน 2 ปี / ล่วงหน้าไม่เกิน 4 ปี · วันที่มีอยู่แล้ว (งวดเดิม / วันชำระยอดคงเหลือ / กำหนดส่งเดิม) บันทึกซ้ำได้
//   2) หน้าติดตามงานของลูกค้า (anon) ส่ง package_description เพิ่ม
//   3) กระดานงานตัดต่อ: ยังไม่ส่งขึ้นก่อน (กำหนดส่งใกล้สุดก่อน) แล้วตามด้วยส่งแล้ว (ส่งล่าสุดก่อน) · เพดาน 1,000 ตัดงานเก่าที่ส่งแล้วก่อน
//   4) ไฟล์ไม่แก้ข้อมูลแถวไหนเลย · รันซ้ำได้ · ตรวจของที่ต้องมีก่อน · เนื้อฟังก์ชัน = ต้นฉบับ fix-07 + บรรทัด fix-30 เท่านั้น
// ชื่อในข้อมูลทดสอบเป็นชื่อสมมติทั้งหมด
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid, REPO } from '../run.mjs';
import { makeUsers, seed, payload, create, pay, bkkToday, addDays } from './lib/wed.js';

const FIX07 = 'supabase-fix-07-wedding.sql';
const FIX30 = 'supabase-fix-30-wedding2.sql';
const BEFORE30 = 'supabase-fix-29-seating-ui.sql';
const ALL_OK = [1, 2, 3, 4, 5].map((n) => [n, 'ถูกต้อง']);
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const FNS = ['wed_set_installments', 'wed_save_deliverable', 'wed_deliverables_board', 'wed_public_booking'];

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.d = await seed(ctx, st.u);
  st.today = await bkkToday(ctx);
  await st.u.mgr.rpc('wed_save_settings', { p_settings: { max_jobs_per_day: 0 } });
}

const get = (u, id) => u.rpc('wed_get_booking', { p_booking_id: id });
// ปีเดียวกันแต่เป็น พ.ศ. (ค.ศ. + 543) — ความผิดพลาดที่เจอจริงตอนพิมพ์วันที่
const beYear = (day) => `${Number(day.slice(0, 4)) + 543}${day.slice(4)}`;

// เนื้อฟังก์ชัน (create or replace ... $$;) จากไฟล์ SQL
async function fnBlock(file, name) {
  const text = (await readFile(path.join(REPO, file), 'utf8')).replace(/\r\n/g, '\n');
  const head = `create or replace function public.${name}(`;
  const start = text.indexOf(head);
  ok(start >= 0 && text.indexOf(head, start + 1) < 0, `หา ${name} ใน ${file} ไม่เจอ หรือมีมากกว่า 1 ที่`);
  const end = text.indexOf('\n$$;', start);
  return text.slice(start, end + 4);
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
  test('fix-30: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ)', async (ctx) => {
    eq(checkRows(ctx.loadResults[FIX30]), ALL_OK);
  });

  test('เนื้อ 4 ฟังก์ชัน = ต้นฉบับ fix-07 ทุกตัวอักษร นอกจากบรรทัดที่มีคำว่า fix-30 · ฐานข้อมูลใช้เนื้อของ fix-30', async (ctx) => {
    for (const name of FNS) {
      const orig = (await fnBlock(FIX07, name)).split('\n');
      const mine = await fnBlock(FIX30, name);
      const kept = mine.split('\n').filter((l) => !l.includes('fix-30'));
      // ทุกบรรทัดที่ไม่มีคำว่า fix-30 ต้องเป็นบรรทัดเดิมของต้นฉบับ ตามลำดับเดิม (ไม่มีบรรทัดที่แก้โดยไม่บอก)
      let j = 0;
      for (const line of kept) {
        while (j < orig.length && orig[j] !== line) j += 1;
        ok(j < orig.length, `${name}: บรรทัดนี้ไม่ใช่ของต้นฉบับ (${FIX07}) และไม่มีคำว่า fix-30: ${line.trim()}`);
        j += 1;
      }
      const marked = mine.split('\n').length - kept.length;
      ok(marked > 0, `${name} ไม่มีบรรทัด fix-30`);
      ok(orig.length - kept.length <= marked, `${name}: บรรทัดต้นฉบับหายไปมากกว่าบรรทัดที่แก้`);
      const live = (await ctx.pg.one(`select p.prosrc from pg_proc as p where p.pronamespace = 'public'::regnamespace and p.proname = $1`, [name])).prosrc;
      ok(mine.includes(live.replace(/\r\n/g, '\n')), `${name} ในฐานข้อมูลไม่ใช่เนื้อของ fix-30`);
    }
  });

  test('แก้งวดชำระ: ปี พ.ศ. / เก่ากว่า 2 ปี / เกิน 4 ปี → ข้อความไทยบอกงวด ไม่บันทึกอะไร · วันปกติและขอบช่วงบันทึกได้', async (ctx, st) => {
    const day = addDays(st.today, 60);
    const b = await create(st.u.staff, payload(st.d, day, { couple_names: 'คุณฝน & คุณฟ้า', status: 'confirmed', force: true }));
    const before = (await get(st.u.staff, b.id)).installments.map((i) => [i.label, i.due_date, i.amount]);
    const set = (items) => st.u.staff.rpc('wed_set_installments', { p_booking_id: b.id, p_items: items });
    await expectErr(() => set([{ amount: 20000, due_date: st.today }, { amount: 25000, due_date: beYear(day) }]),
      'วันครบกำหนดงวดที่ 2 ล่วงหน้าได้ไม่เกิน 4 ปี');
    await expectErr(() => set([{ amount: 20000, due_date: addDays(st.today, -731) }, { amount: 25000, due_date: day }]),
      'วันครบกำหนดงวดที่ 1 ย้อนหลังได้ไม่เกิน 2 ปี');
    await expectErr(() => set([{ amount: 45000, due_date: addDays(st.today, 1501) }]), 'ล่วงหน้าได้ไม่เกิน 4 ปี');
    const after = await get(st.u.staff, b.id);
    eq(after.installments.map((i) => [i.label, i.due_date, i.amount]), before, 'พังแล้วต้องไม่แก้งวดเดิม');
    // ขอบช่วงพอดี + ไม่มีวันครบกำหนด = บันทึกได้
    const r = await set([{ label: 'งวดแรก', amount: 10000, due_date: addDays(st.today, -730) },
      { label: 'งวดสอง', amount: 15000, due_date: addDays(st.today, 1500) }, { label: 'งวดสาม', amount: 20000, due_date: null }]);
    eq(r.installments.map((i) => [i.label, i.due_date, i.amount]),
      [['งวดแรก', addDays(st.today, -730), 10000], ['งวดสอง', addDays(st.today, 1500), 15000], ['งวดสาม', null, 20000]]);
  });

  test('เพิ่ม/แก้รายการส่งงาน: กำหนดส่งปี พ.ศ. / เก่ากว่า 2 ปี / เกิน 4 ปี → ข้อความไทย · แก้อย่างอื่นไม่โดนตรวจ', async (ctx, st) => {
    const day = addDays(st.today, 20);
    const b = await create(st.u.staff, payload(st.d, day, { couple_names: 'คุณเมฆ & คุณดาว', status: 'confirmed', force: true }));
    const save = (item) => st.u.staff.rpc('wed_save_deliverable', { p_booking_id: b.id, p_item: item });
    await expectErr(() => save({ client_id: uuid(), name: 'อัลบั้ม', due_date: beYear(addDays(day, 30)) }), 'กำหนดส่งล่วงหน้าได้ไม่เกิน 4 ปี');
    await expectErr(() => save({ client_id: uuid(), name: 'อัลบั้ม', due_date: addDays(st.today, -800) }), 'กำหนดส่งย้อนหลังได้ไม่เกิน 2 ปี');
    const g = await get(st.u.staff, b.id);
    eq(g.deliverables.length, 2, 'พังแล้วต้องไม่สร้างรายการ');
    const first = g.deliverables[0];
    await expectErr(() => save({ id: first.id, due_date: beYear(first.due_date) }), 'กำหนดส่งล่วงหน้าได้ไม่เกิน 4 ปี');
    // กำหนดส่งเดิม / ไม่ส่ง due_date / ล้างกำหนดส่ง / วันปกติ = บันทึกได้
    let r = await save({ id: first.id, due_date: first.due_date, status: 'editing' });
    eq([r.deliverable.due_date, r.deliverable.status], [first.due_date, 'editing']);
    r = await save({ id: first.id, note: 'รอเลือกภาพ' });
    eq(r.deliverable.due_date, first.due_date);
    r = await save({ id: first.id, due_date: addDays(st.today, 1500) });
    eq(r.deliverable.due_date, addDays(st.today, 1500));
    r = await save({ id: first.id, due_date: null });
    eq(r.deliverable.due_date, null);
    r = await save({ client_id: uuid(), name: 'ภาพพิมพ์', qty: 20, unit: 'ภาพ', due_date: addDays(day, 10) });
    eq([r.deliverable.name, r.deliverable.due_date], ['ภาพพิมพ์', addDays(day, 10)]);
  });

  test('ข้อมูลเดิมที่ปีผิดอยู่แล้ว (บันทึกก่อนรัน fix-30): บันทึกงวด/รายการเดิมซ้ำได้ ไม่ติดตรวจ · เปลี่ยนเป็นวันผิดใหม่ไม่ได้', async () => {
    const ctx = await createDb({ upTo: BEFORE30 });
    try {
      const u = await makeUsers(ctx);
      const d = await seed(ctx, u);
      const today = await bkkToday(ctx);
      await u.mgr.rpc('wed_save_settings', { p_settings: { max_jobs_per_day: 0 } });
      const day = addDays(today, 30);
      const b = await create(u.staff, payload(d, day, { couple_names: 'คุณแสง & คุณเงา', status: 'confirmed', force: true }));
      // ก่อน fix-30 พิมพ์ปี พ.ศ. ได้ (บัคเดิม)
      const wrong = beYear(addDays(today, 10));
      await u.staff.rpc('wed_set_installments', { p_booking_id: b.id, p_items: [{ amount: 20000, due_date: today }, { amount: 25000, due_date: wrong }] });
      const g = await get(u.staff, b.id);
      await u.staff.rpc('wed_save_deliverable', { p_booking_id: b.id, p_item: { id: g.deliverables[0].id, due_date: wrong } });
      const before = await snapshot(ctx);
      eq(checkRows(await loadSqlFile(ctx, FIX30)), ALL_OK);
      eq(await snapshot(ctx), before, 'รันไฟล์แล้วข้อมูลต้องเหมือนเดิมทุกแถว');

      // แผนงวดเดิมบันทึกซ้ำได้ (วันที่มีอยู่แล้วไม่ตรวจ) · แก้ชื่องวดก็ได้
      const r = await u.staff.rpc('wed_set_installments', { p_booking_id: b.id,
        p_items: [{ label: 'มัดจำ', amount: 20000, due_date: today }, { label: 'ส่วนที่เหลือ', amount: 25000, due_date: wrong }] });
      eq(r.installments.map((i) => [i.label, i.due_date]), [['มัดจำ', today], ['ส่วนที่เหลือ', wrong]]);
      // แต่เปลี่ยนเป็นวันผิดวันใหม่ไม่ได้
      await expectErr(() => u.staff.rpc('wed_set_installments', { p_booking_id: b.id,
        p_items: [{ amount: 20000, due_date: today }, { amount: 25000, due_date: addDays(wrong, 1) }] }), 'วันครบกำหนดงวดที่ 2 ล่วงหน้าได้ไม่เกิน 4 ปี');
      // รายการส่งงาน: วันเดิมที่ผิดอยู่แล้ว แก้สถานะได้ · ส่งวันเดิมมาด้วยก็ได้ · เปลี่ยนเป็นวันผิดใหม่ไม่ได้ · แก้เป็นวันถูกได้
      const save = (item) => u.staff.rpc('wed_save_deliverable', { p_booking_id: b.id, p_item: item });
      let x = await save({ id: g.deliverables[0].id, status: 'editing', due_date: wrong });
      eq([x.deliverable.status, x.deliverable.due_date], ['editing', wrong]);
      await expectErr(() => save({ id: g.deliverables[0].id, due_date: addDays(wrong, 1) }), 'กำหนดส่งล่วงหน้าได้ไม่เกิน 4 ปี');
      x = await save({ id: g.deliverables[0].id, due_date: addDays(day, 30) });
      eq(x.deliverable.due_date, addDays(day, 30));
    } finally {
      await ctx.db.close();
    }
  });

  test('หน้าติดตามงานของลูกค้า (anon): มีรายละเอียดแพ็กเกจ (ข้อความเดียวกับงาน) · ไม่มีรายละเอียด = null · คีย์อื่นเหมือนเดิม', async (ctx, st) => {
    const desc = '-ถ่ายภาพ 6 ชม.\n-ช่างภาพ 2 คน\n-ส่งภาพภายใน 30 วัน';
    const pkg = await st.u.mgr.rpc('wed_save_package', { p_package: { client_id: uuid(), name: 'แพ็กเกจครึ่งวัน', price: 18000, hours: 6, description: desc } });
    const day = addDays(st.today, 40);
    const b = await create(st.u.staff, payload(st.d, day, { couple_names: 'คุณใบเตย & คุณใบบัว', package_id: pkg.id }));
    eq((await get(st.u.staff, b.id)).package.description, desc);
    const r = await ctx.anon.rpc('wed_public_booking', { p_token: b.public_token });
    eq([r.state, r.package_name, r.package_hours, r.package_description], ['ok', 'แพ็กเกจครึ่งวัน', 6, desc]);
    const plain = await create(st.u.staff, payload(st.d, day, { couple_names: 'คุณข้าว & คุณหอม' }));
    eq((await ctx.anon.rpc('wed_public_booking', { p_token: plain.public_token })).package_description, null);
    // งานยกเลิก = ข้อมูลน้อยที่สุดเหมือนเดิม (ไม่มีแพ็กเกจ)
    await st.u.mgr.rpc('wed_cancel', { p_booking_id: plain.id, p_reason: 'ทดสอบ' });
    const c = await ctx.anon.rpc('wed_public_booking', { p_token: plain.public_token });
    eq([c.state, 'package_description' in c, 'package_name' in c], ['cancelled', false, false]);
  });

  test('กระดานงานตัดต่อ: "ส่งแล้ว" = ส่งล่าสุดก่อน · "ทั้งหมด" = ยังไม่ส่งก่อน (กำหนดส่งใกล้สุดก่อน) แล้วส่งล่าสุด · "ยังไม่ส่ง" เรียงเหมือนเดิม', async (ctx, st) => {
    const past = addDays(st.today, -100);
    const b = await create(st.u.staff, payload(st.d, past, { couple_names: 'คุณน้ำ & คุณลม', status: 'confirmed', force: true }));
    const save = (item) => st.u.staff.rpc('wed_save_deliverable', { p_booking_id: b.id, p_item: item });
    const mk = async (name, due) => (await save({ client_id: uuid(), name, due_date: due })).deliverable;
    const old1 = await mk('ส่งนานแล้ว', addDays(past, 5));
    const new1 = await mk('ส่งเมื่อวาน', addDays(past, 2));
    const open1 = await mk('ยังไม่ส่ง ก', addDays(st.today, 3));
    const open2 = await mk('ยังไม่ส่ง ข', null);
    for (const x of [old1, new1]) await save({ id: x.id, status: 'delivered', link_url: 'https://drive.example/x' });
    // กำหนดเวลาที่ส่ง (ฐานข้อมูลทดสอบเท่านั้น) ให้ลำดับชัด: ส่งเมื่อวานใหม่กว่าส่งนานแล้ว
    await ctx.pg.query(`update public.wed_deliverables set delivered_at = now() - interval '60 days' where id = $1`, [old1.id]);
    await ctx.pg.query(`update public.wed_deliverables set delivered_at = now() - interval '1 day' where id = $1`, [new1.id]);
    const mine = (rows) => rows.filter((x) => x.booking_id === b.id).map((x) => x.name);
    const board = (args) => st.u.staff.rpc('wed_deliverables_board', args);

    eq(mine(await board({ p_status: 'delivered' })), ['ส่งเมื่อวาน', 'ส่งนานแล้ว']);
    const all = await board({});
    eq(mine(all), ['ภาพตกแต่ง', 'วิดีโอไฮไลต์', 'ยังไม่ส่ง ก', 'ยังไม่ส่ง ข', 'ส่งเมื่อวาน', 'ส่งนานแล้ว']);
    const firstDone = all.findIndex((x) => x.status === 'delivered');
    ok(firstDone > 0 && all.slice(firstDone).every((x) => x.status === 'delivered'), 'ทั้งหมด: รายการที่ส่งแล้วต้องอยู่หลังรายการที่ยังไม่ส่งทั้งหมด');
    const openDates = all.slice(0, firstDone).map((x) => x.due_date ?? '9999');
    eq(openDates, [...openDates].sort(), 'ยังไม่ส่ง: เรียงกำหนดส่งใกล้สุดก่อน (ไม่มีกำหนดอยู่ท้าย)');
    eq(mine(await board({ p_status: 'open' })), ['ภาพตกแต่ง', 'วิดีโอไฮไลต์', 'ยังไม่ส่ง ก', 'ยังไม่ส่ง ข']);
    // ช่วงกำหนดส่งยังกรองเหมือนเดิม
    eq(mine(await board({ p_from: addDays(past, 1), p_to: addDays(past, 6) })), ['ส่งเมื่อวาน', 'ส่งนานแล้ว']);
    ok(open1 && open2);
  });

  test('กระดานงานตัดต่อเกิน 1,000 รายการ: "ทั้งหมด" ยังเห็นงานที่ยังไม่ส่งครบ (ตัดงานเก่าที่ส่งแล้วทิ้งก่อน)', async () => {
    const ctx = await createDb();
    try {
      const u = await makeUsers(ctx);
      const d = await seed(ctx, u);
      const today = await bkkToday(ctx);
      await u.mgr.rpc('wed_save_settings', { p_settings: { max_jobs_per_day: 0 } });
      const old = await create(u.staff, payload(d, addDays(today, -400), { couple_names: 'คุณเก่า & คุณแก่', status: 'confirmed', force: true }));
      // รายการเก่าที่ส่งแล้ว 1,005 รายการ (กำหนดส่งเก่ากว่างานที่ยังไม่ส่งทุกงาน) — เติมตรงในฐานข้อมูลทดสอบ
      await ctx.pg.query(`insert into public.wed_deliverables (booking_id, name, due_date, status, link_url, delivered_at, sort_order)
                          select $1::uuid, 'ไฟล์เก่า ' || g, $2::date + (g % 30), 'delivered', 'https://drive.example/' || g,
                                 now() - make_interval(days => 300 - (g % 200)), 100 + g
                            from generate_series(1, 1005) as g`, [old.id, addDays(today, -380)]);
      const fresh = await create(u.staff, payload(d, addDays(today, 10), { couple_names: 'คุณใหม่ & คุณสด', status: 'confirmed', force: true }));
      const all = await u.staff.rpc('wed_deliverables_board', {});
      eq(all.length, 1000);
      eq(all.filter((x) => x.booking_id === fresh.id).map((x) => x.name), ['ภาพตกแต่ง', 'วิดีโอไฮไลต์'], 'งานที่ยังไม่ส่งต้องไม่หลุด');
      eq(all.filter((x) => x.booking_id === old.id && x.status !== 'delivered').length, 2, 'รายการที่ยังไม่ส่งของงานเก่าต้องอยู่ครบ');
      const done = all.filter((x) => x.status === 'delivered');
      eq(done.length, 996);
      const delivered = await u.staff.rpc('wed_deliverables_board', { p_status: 'delivered' });
      eq(delivered.length, 1000);
      const stamps = (await ctx.pg.all(`select id::text as id, delivered_at from public.wed_deliverables where status = 'delivered'`))
        .reduce((m, r) => m.set(r.id, new Date(r.delivered_at).getTime()), new Map());
      const ts = delivered.map((x) => stamps.get(x.id));
      ok(ts.every((t, i) => i === 0 || ts[i - 1] >= t), 'ส่งแล้ว: ต้องเรียงส่งล่าสุดก่อน');
    } finally {
      await ctx.db.close();
    }
  });

  test('ไฟล์ไม่แก้ข้อมูลแถวไหนเลย · รันซ้ำได้ · รัน fix-07 ซ้ำทีหลังแล้วตารางตรวจผลจับได้ (รัน fix-30 ต่อ = กลับมาครบ)', async () => {
    const ctx = await createDb({ upTo: BEFORE30 });
    try {
      const u = await makeUsers(ctx);
      const d = await seed(ctx, u);
      const today = await bkkToday(ctx);
      await u.mgr.rpc('wed_save_settings', { p_settings: { max_jobs_per_day: 0 } });
      const day = addDays(today, 15);
      const a = await create(u.staff, payload(d, day, { couple_names: 'คุณก้อน & คุณเมฆ', status: 'confirmed', force: true }));
      await pay(u.staff, a.id, 13500);
      await u.staff.rpc('wed_set_installments', { p_booking_id: a.id, p_items: [{ amount: 20000, due_date: today }, { amount: 25000, due_date: addDays(day, -10) }] });
      const g = await get(u.staff, a.id);
      await u.staff.rpc('wed_save_deliverable', { p_booking_id: a.id, p_item: { id: g.deliverables[0].id, status: 'delivered', note: 'ส่งทางไดรฟ์ลูกค้า' } });
      const before = await snapshot(ctx);

      eq(checkRows(await loadSqlFile(ctx, FIX30)), ALL_OK);
      eq(checkRows(await loadSqlFile(ctx, FIX30)), ALL_OK);
      eq(await snapshot(ctx), before, 'รันไฟล์แล้วข้อมูลต้องเหมือนเดิมทุกแถว');

      // รัน fix-07 ซ้ำ → 4 ฟังก์ชันกลับเป็นแบบเดิม → ตารางตรวจผลแถว 1-3 จับได้ ; รัน fix-30 ต่อ = ครบ
      await loadSqlFile(ctx, FIX07);
      const sel = (await readFile(path.join(REPO, FIX30), 'utf8')).replace(/\r\n/g, '\n');
      const check = sel.slice(sel.lastIndexOf('select x.ord'));
      const rows = (await ctx.pg.all(check)).map((r) => [r['ลำดับ'], r['ผล']]);
      eq(rows.slice(0, 3).map((r) => r[1]), Array(3).fill('ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย'));
      eq(checkRows(await loadSqlFile(ctx, FIX30)), ALL_OK);
      const after = await snapshot(ctx);
      // รัน fix-07 ซ้ำอาจตั้งค่าตั้งต้นของตารางตั้งค่า/เวลาอัปเดตเอง — เทียบเฉพาะตารางข้อมูลงาน
      for (const t of ['wed_bookings', 'wed_installments', 'wed_payments', 'wed_sessions', 'wed_deliverables', 'wed_customers']) {
        eq(after[t], before[t], `รันซ้ำแล้วข้อมูล ${t} ต้องเหมือนเดิม`);
      }
    } finally {
      await ctx.db.close();
    }
  });

  test('ยังไม่ได้รัน fix-07 → fix-30 หยุดทันทีพร้อมข้อความไทย และไม่สร้างอะไรเลย', async () => {
    const ctx = await createDb({ upTo: 'supabase-fix-06-rental-online.sql' });
    try {
      await expectErr(() => loadSqlFile(ctx, FIX30), 'ต้องรัน supabase-fix-07-wedding.sql');
      const r = await ctx.pg.one(`select to_regprocedure('public.wed_public_booking(text)') is null as a,
                                         to_regprocedure('public.wed_set_installments(uuid, jsonb)') is null as b`);
      eq([r.a, r.b], [true, true]);
    } finally {
      await ctx.db.close();
    }
  });

  test('สิทธิ์: anon เรียกได้แค่ wed_public_booking · ผู้ไม่มีสิทธิ์ b.oncloud เรียก 3 ฟังก์ชันไม่ได้', async (ctx, st) => {
    await expectErr(() => ctx.anon.rpc('wed_deliverables_board', {}), 'permission denied');
    await expectErr(() => ctx.anon.rpc('wed_set_installments', { p_booking_id: st.d.cust.id, p_items: [] }), 'permission denied');
    await expectErr(() => ctx.anon.rpc('wed_save_deliverable', { p_booking_id: st.d.cust.id, p_item: {} }), 'permission denied');
    await expectErr(() => st.u.none.rpc('wed_deliverables_board', {}), 'ไม่มีสิทธิ์');
    await expectErr(() => st.u.newcute.rpc('wed_save_deliverable', { p_booking_id: st.d.cust.id, p_item: {} }), 'ไม่มีสิทธิ์');
    const r = await ctx.pg.all(`select p.proname from pg_proc as p
                                 where p.pronamespace = 'public'::regnamespace and p.proname like 'wed\\_%'
                                   and has_function_privilege('anon', p.oid, 'EXECUTE')`);
    eq(r.map((x) => x.proname), ['wed_public_booking']);
  });
}
