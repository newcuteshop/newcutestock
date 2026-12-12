// ผลตรวจบัคทั้งแอป 11/12/2569 กลุ่ม rental-a — supabase-fix-24-rental.sql (ร้านเช่าชุด หลังร้าน)
//   (ก) ตารางตรวจผลท้ายไฟล์ "ถูกต้อง" ครบ ; รันซ้ำ 2 รอบ ข้อมูลการจอง/ชุด/ชิ้น/เงิน ไม่เปลี่ยนสักแถว
//   (ข) R1-C8  รับชุดก่อนวันนัด: กันชิ้นตั้งแต่วันนี้ (วันนัดรับไม่เลื่อน ค่าเช่าคงเดิม) ; ชนการจองอื่น = ไม่ให้รับ ;
//       ต่อ/ย่นวันคืนภายหลังคิดค่าเช่าจากวันนัดรับ (ไม่คิดวันที่รับก่อนนัดเพิ่ม — เท่ากับก่อนมี fix-24) ;
//       ต่อจากวันซักของการจองก่อน ; เปลี่ยนวันคืน/รับคืนได้ ; การจองเดิมที่รับก่อนวันนัด (ข้อมูลเก่า) กันชิ้น + คืนได้
//   (ค) R1-C10 หน้าจองชุดใหม่: ชุด 300 + เครื่องประดับ 100 แบบ + บอกว่าถูกตัด
//   (ง) R1-C12 / R1-L6 รายได้ค่าเช่ารายชุดหลังหักส่วนลด ; วันที่ถูกเช่า 90 วันของชุดที่เลยกำหนดคืน = ตรงกับรายงาน
//   (จ) R1-L7  บันทึกชุด: ใช้รหัสของชิ้นที่ลบ / สลับรหัส 2 ชิ้น ได้ ; ของที่ซ้ำจริงยังถูกห้าม
//   ฐานข้อมูลก่อน fix-24 (โหลดถึง fix-23) = บัคเดิมยังอยู่จริง (ไม่ใช่ทดสอบที่ผ่านเสมอ)
import { createDb, loadSqlFile, eq, ok, money, expectErr, uuid } from '../run.mjs';

const FIX = 'supabase-fix-24-rental.sql';
const BEFORE = 'supabase-fix-23-integrations.sql';

const addDays = (d, n) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

function checkRows(res) {
  return res[res.length - 1].rows;
}
function badRows(rows) {
  return rows.filter((r) => !String(r['ผล']).startsWith('ถูกต้อง')).map((r) => `${r['ลำดับ']}=${r['ผล']}`);
}

async function todayOf(ctx) {
  return (await ctx.pg.one(`select public.pos_bkk_today()::text as d`)).d;
}

let seq = 0;
async function newItem(staff, { units = 1, price = 1000, days = 3, extra, accessory = false, code } = {}) {
  seq += 1;
  const c = code ?? `RA${String(seq).padStart(3, '0')}`;
  const it = await staff.rpc('rental_save_item', {
    p_item: { client_id: uuid(), code: c, name: `ชุดทดสอบ ${c}`, base_price: price, base_days: days, is_accessory: accessory,
              ...(extra !== undefined ? { extra_day_price: extra } : {}) },
    p_units: Array.from({ length: units }, () => ({ size: 'M' })),
  });
  return { id: it.id, code: c, units: it.units.map((u) => ({ id: u.id, code: u.unit_code })) };
}

let phone = 812340000;
async function book(staff, { item, unit, from, to, pay = 0, discount, lines }) {
  phone += 1;
  const payload = {
    customer: { name: `ลูกค้าทดสอบ ${phone}`, phone: `0${phone}` },
    pickup_date: from,
    return_date: to,
    lines: lines ?? [{ item_id: item.id, ...(unit ? { unit_id: unit.id } : {}) }],
  };
  if (discount !== undefined) payload.discount = discount;
  if (pay > 0) payload.payments = [{ kind: 'payment', method: 'cash', amount: pay }];
  const r = await staff.rpc('rental_create_booking', { p_client_id: uuid(), p_payload: payload });
  return r.booking;
}

async function lineRanges(ctx, bookingId) {
  return (await ctx.pg.all(`select l.status, lower(l.block_range)::text as lo, upper(l.block_range)::text as hi, l.blocking
                              from public.rental_booking_lines as l where l.booking_id = $1 order by l.sort_order, l.id`, [bookingId]));
}

async function bookingRow(ctx, id) {
  return ctx.pg.one(`select status, pickup_date::text as pickup, return_date::text as ret, rent_total, grand_total, due
                       from public.rental_bookings where id = $1`, [id]);
}

async function freeCodes(staff, item, from, to) {
  // p_item_ids เป็น uuid[] (ตัวช่วย rpc ส่ง array เป็น jsonb) → เรียกตรง
  const r = (await staff.one(`select public.rental_find_units($1::date, $2::date, array[$3::uuid]) as r`, [from, to, item.id])).r;
  return r.items.flatMap((it) => it.sizes.flatMap((s) => s.free_units.map((u) => u.unit_code)));
}

// ทั้งตาราง (ลายนิ้วมือ) — ใช้พิสูจน์ว่ารันไฟล์ซ้ำไม่แตะข้อมูล
async function dataSnapshot(ctx) {
  const out = {};
  for (const t of ['rental_items', 'rental_units', 'rental_customers', 'rental_bookings', 'rental_booking_lines',
    'rental_payments', 'rental_charges', 'rental_logs']) {
    out[t] = await ctx.pg.one(`select count(*)::int as n, coalesce(md5(string_agg(x::text, '|' order by x::text)), '') as h
                                 from public.${t} as x`);
  }
  return out;
}

// รับก่อนวันนัด แล้วต่อ/ย่นวันคืน (คิดค่าเช่าใหม่) — คืนยอดเงินแต่ละขั้น ใช้ได้ทั้งฐานข้อมูลก่อนและหลัง fix-24
//   ชุด 1,000 บาท 3 วัน วันเกิน 200 ; จอง +10..+12 จ่ายครบ 1,000 ; รับวันนี้ (บังคับ)
async function earlyPickupThenExtend(db, staff, today) {
  const it = await newItem(staff, { units: 1, price: 1000, days: 3, extra: 200 });
  const B = await book(staff, { item: it, from: addDays(today, 10), to: addDays(today, 12), pay: 1000 });
  const steps = [];
  const snap = async (label) => {
    const r = await bookingRow(db, B.id);
    steps.push([label, r.pickup, r.ret, Number(r.rent_total), Number(r.due)]);
  };
  await staff.rpc('rental_pickup', { p_booking_id: B.id, p_payload: { id_checked: true, force: true, force_reason: 'ลูกค้ามาก่อนวันนัด' } });
  await snap('รับ');
  await staff.rpc('rental_extend', { p_booking_id: B.id, p_new_return_date: addDays(today, 13), p_reprice: true });
  await snap('ต่อ 1 วัน');
  await staff.rpc('rental_extend', { p_booking_id: B.id, p_new_return_date: addDays(today, 11), p_reprice: true });
  await snap('ย่นวันคืน');
  return { B, it, steps };
}

export async function setup(ctx, state) {
  state.staff = await ctx.makeUser({ name: 'พนักงานร้านเช่าทดสอบ', perms: { rental: true, rental_manage: true } });
  state.mgr = await ctx.makeUser({ name: 'ผู้จัดการร้านเช่าทดสอบ', role: 'admin' });
  state.today = await todayOf(ctx);
}

export function register(test) {
  test('(ก) ตารางตรวจผลท้าย fix-24 ขึ้น "ถูกต้อง" ครบ 7 แถว', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX]);
    eq(rows.length, 7, 'จำนวนแถวตรวจผล');
    eq(badRows(rows), [], 'แถวที่ไม่ถูกต้อง');
  });

  test('(ก) รันซ้ำ 2 รอบ: ข้อมูลร้านเช่าไม่เปลี่ยนสักแถว และยังตรวจผลถูกต้อง', async (ctx, st) => {
    const it = await newItem(st.staff, { units: 2 });
    const b = await book(st.staff, { item: it, from: addDays(st.today, 3), to: addDays(st.today, 5), pay: 500 });
    ok(b.status === 'confirmed', 'สร้างการจองได้');
    const d0 = await dataSnapshot(ctx);
    const r1 = await loadSqlFile(ctx, FIX);
    const r2 = await loadSqlFile(ctx, FIX);
    eq(badRows(checkRows(r1)), [], 'ตรวจผลรอบ 1');
    eq(badRows(checkRows(r2)), [], 'ตรวจผลรอบ 2');
    eq(await dataSnapshot(ctx), d0, 'ข้อมูลต้องเหมือนเดิมทุกตัวอักษร');
  });

  test('(ข) R1-C8 รับก่อนวันนัด: กันชิ้นตั้งแต่วันนี้ วันนัดรับ/ค่าเช่าคงเดิม — จองซ้อนไม่ได้ คืนวันนี้ได้', async (ctx, st) => {
    const it = await newItem(st.staff, { units: 1, price: 1500, days: 3 });
    const B = await book(st.staff, { item: it, from: addDays(st.today, 10), to: addDays(st.today, 12), pay: 1500 });
    await expectErr(() => st.staff.rpc('rental_pickup', { p_booking_id: B.id, p_payload: { id_checked: true } }), 'ยังไม่ถึงวันรับชุด');
    const after = await st.staff.rpc('rental_pickup', {
      p_booking_id: B.id, p_payload: { id_checked: true, force: true, force_reason: 'ลูกค้ามาก่อนวันนัด' },
    });
    eq(after.status, 'picked_up', 'รับชุดแล้ว');
    eq(after.pickup_date, addDays(st.today, 10), 'วันนัดรับไม่เลื่อน (ค่าเช่ายังคิดจากวันนัดรับ)');
    eq(after.days, 3, 'จำนวนวันเช่าตามใบจองเดิม');
    eq(after.return_date, addDays(st.today, 12), 'วันคืนเดิม');
    money(after.money.rent_total, 1500, 'ค่าเช่าคงเดิม');
    money(after.money.due, 0, 'ไม่มียอดค้างเพิ่ม');
    eq((await lineRanges(ctx, B.id)).map((l) => [l.status, l.lo, l.hi]),
      [['picked_up', st.today, addDays(st.today, 14)]], 'ช่วงกันเริ่มวันนี้ (วันคืน + วันซัก 1 วัน)');
    const log = await ctx.pg.one(`select detail from public.rental_logs where booking_id = $1 and action = 'pickup'`, [B.id]);
    eq(log.detail.early_from, addDays(st.today, 10), 'บันทึกวันนัดเดิม');
    eq(log.detail.price_kept, true, 'บันทึกว่าค่าเช่าคงเดิม');

    // ช่วงวันนี้..วันนัดเดิม ไม่ว่างแล้ว (เดิมว่าง → จองซ้อนชุดที่ลูกค้าถืออยู่ได้)
    eq(await freeCodes(st.staff, it, addDays(st.today, 2), addDays(st.today, 4)), [], 'ค้นหาชุดว่าง +2..+4');
    await expectErr(() => book(st.staff, { item: it, from: addDays(st.today, 2), to: addDays(st.today, 4) }), 'ไม่ว่างในช่วงวันที่เลือก');
    // ลูกค้าคืนวันนี้ได้ (เดิม: "วันที่คืนชุดต้องไม่ก่อนวันรับชุด")
    const line = (await ctx.pg.one(`select id from public.rental_booking_lines where booking_id = $1`, [B.id])).id;
    const ret = await st.staff.rpc('rental_return', { p_booking_id: B.id, p_payload: { lines: [{ line_id: line, condition: 'ok', clean: true }] } });
    eq(ret.status, 'returned', 'บันทึกคืนวันนี้ได้');
    eq(await freeCodes(st.staff, it, addDays(st.today, 3), addDays(st.today, 4)), [it.units[0].code], 'คืนแล้วชิ้นว่างหลังวันซัก');
  });

  test('(ข) R1-C8 รับก่อนวันนัดแต่ชิ้นถูกจองไว้ในช่วงที่เพิ่ม → ไม่ให้รับ บอกเลขการจองที่ชน (ไม่เปลี่ยนอะไรเลย) ; สลับชิ้นว่างแล้วรับได้', async (ctx, st) => {
    const it = await newItem(st.staff, { units: 2, price: 1000 });
    const [u1, u2] = it.units;
    const A = await book(st.staff, { item: it, unit: u1, from: addDays(st.today, 2), to: addDays(st.today, 4) });
    const B = await book(st.staff, { item: it, unit: u1, from: addDays(st.today, 10), to: addDays(st.today, 12), pay: 1000 });
    const before = await lineRanges(ctx, B.id);
    const err = await expectErr(() => st.staff.rpc('rental_pickup', {
      p_booking_id: B.id, p_payload: { id_checked: true, force: true, force_reason: 'ลูกค้ามาก่อนวันนัด' },
    }), 'รับชุดก่อนวันนัดไม่ได้');
    ok(err.message.includes(A.booking_no), `บอกเลขการจองที่ชน: ${err.message}`);
    ok(!err.message.includes('บังคับ'), 'ข้อความไม่ไปเปิดช่องบังคับซ้ำในหน้าจอ');
    const row = await bookingRow(ctx, B.id);
    eq([row.status, row.pickup], ['confirmed', addDays(st.today, 10)], 'การจองไม่ถูกแตะ');
    eq(await lineRanges(ctx, B.id), before, 'ช่วงกันเดิม');
    eq((await lineRanges(ctx, A.id)).map((l) => l.blocking), [true], 'การจองที่ชนยังกันชิ้นเดิม');

    const after = await st.staff.rpc('rental_pickup', {
      p_booking_id: B.id,
      p_payload: { id_checked: true, force: true, force_reason: 'ลูกค้ามาก่อนวันนัด', unit_swaps: [{ line_id: B.lines[0].id, unit_id: u2.id }] },
    });
    eq([after.status, after.pickup_date, after.lines[0].unit_code], ['picked_up', addDays(st.today, 10), u2.code], 'สลับชิ้นว่างแล้วรับได้');
    eq((await lineRanges(ctx, B.id)).map((l) => l.lo), [st.today], 'ชิ้นใหม่กันตั้งแต่วันนี้');
    eq(await freeCodes(st.staff, it, st.today, st.today), [u1.code], 'ชิ้นที่สลับออกว่างตามเดิม (ก่อนการจอง A)');
  });

  test('(ข) R1-C8 รับก่อนวันนัดชิ้นที่เพิ่งคืนและอยู่ในวันซัก → ต่อช่วงจากวันซัก ; เปลี่ยนวันคืน/คืนวันนี้ได้ ไม่มีชนวันซัก', async (ctx, st) => {
    const it = await newItem(st.staff, { units: 1, price: 900, days: 2 });
    const D = await book(st.staff, { item: it, from: st.today, to: st.today, pay: 900 });
    await st.staff.rpc('rental_pickup', { p_booking_id: D.id, p_payload: { id_checked: true } });
    await st.staff.rpc('rental_return', { p_booking_id: D.id, p_payload: { lines: [{ line_id: D.lines[0].id, condition: 'ok', clean: true }] } });
    eq((await lineRanges(ctx, D.id)).map((l) => [l.lo, l.hi]), [[st.today, addDays(st.today, 2)]], 'การจองก่อนกันวันซักถึงพรุ่งนี้');

    const B = await book(st.staff, { item: it, from: addDays(st.today, 5), to: addDays(st.today, 7), pay: 900 });
    const after = await st.staff.rpc('rental_pickup', {
      p_booking_id: B.id, p_payload: { id_checked: true, force: true, force_reason: 'ลูกค้ามาก่อนวันนัด' },
    });
    eq([after.status, after.pickup_date], ['picked_up', addDays(st.today, 5)], 'รับได้ (วันนัดรับไม่เลื่อน)');
    eq((await lineRanges(ctx, B.id)).map((l) => [l.lo, l.hi]), [[addDays(st.today, 2), addDays(st.today, 9)]], 'ต่อจากวันซักของการจองก่อน');
    eq(await freeCodes(st.staff, it, addDays(st.today, 1), addDays(st.today, 1)), [], 'พรุ่งนี้ไม่ว่าง (ชุดอยู่กับลูกค้า)');

    // ต่อวันคืน 1 วัน (คิดค่าเช่าใหม่) — ต้นช่วงคงเดิม ไม่ย้อนไปทับวันซักของการจองก่อน
    const ext = await st.staff.rpc('rental_extend', { p_booking_id: B.id, p_new_return_date: addDays(st.today, 8), p_reprice: true });
    eq(ext.return_date, addDays(st.today, 8), 'ต่อวันคืนได้');
    eq((await lineRanges(ctx, B.id)).map((l) => [l.lo, l.hi]), [[addDays(st.today, 2), addDays(st.today, 10)]], 'ต้นช่วงคงเดิม');

    const ret = await st.staff.rpc('rental_return', { p_booking_id: B.id, p_payload: { lines: [{ line_id: B.lines[0].id, condition: 'ok', clean: true }] } });
    eq(ret.status, 'returned', 'คืนวันนี้ได้');
    eq((await ctx.pg.all(`select 1 from public.rental_logs where booking_id = $1 and action = 'return_buffer_clash'`, [B.id])).length, 0,
      'ไม่มีบันทึกชนวันซัก');
  });

  test('(ข) R1-C8 การจองเดิมที่รับก่อนวันนัด (ข้อมูลเก่าก่อน fix-24 ไม่แก้): ชิ้นไม่ว่างตั้งแต่วันนี้ + บันทึกคืนวันนี้ได้', async (ctx, st) => {
    const it = await newItem(st.staff, { units: 1, price: 1200 });
    const L = await book(st.staff, { item: it, from: addDays(st.today, 10), to: addDays(st.today, 12), pay: 1200 });
    // จำลองผลของ rental_pickup รุ่นก่อน fix-24 (เปลี่ยนแค่สถานะ ไม่เลื่อนวัน/ช่วง) — ข้อมูลทดสอบเท่านั้น
    await ctx.pg.query(`update public.rental_booking_lines set status = 'picked_up' where booking_id = $1`, [L.id]);
    await ctx.pg.query(`update public.rental_bookings set status = 'picked_up', picked_up_at = now() where id = $1`, [L.id]);
    eq(await freeCodes(st.staff, it, addDays(st.today, 2), addDays(st.today, 4)), [], 'ช่วงก่อนวันนัดเดิมไม่ว่าง');
    await expectErr(() => book(st.staff, { item: it, from: addDays(st.today, 2), to: addDays(st.today, 4) }), 'ไม่ว่างในช่วงวันที่เลือก');
    const ret = await st.staff.rpc('rental_return', { p_booking_id: L.id, p_payload: { lines: [{ line_id: L.lines[0].id, condition: 'ok', clean: true }] } });
    eq([ret.status, ret.pickup_date], ['returned', addDays(st.today, 10)], 'บันทึกคืนวันนี้ได้ (วันรับเดิมไม่แก้)');
    eq((await lineRanges(ctx, L.id)).map((l) => [l.lo, l.hi]), [[st.today, addDays(st.today, 2)]], 'ช่วงกันหลังคืน = วันนี้ + วันซัก');
    eq(await freeCodes(st.staff, it, addDays(st.today, 3), addDays(st.today, 12)), [it.units[0].code], 'ไม่เหลือวันกันลอยๆ ที่วันนัดเดิม');
    await expectErr(() => st.staff.rpc('rental_return', { p_booking_id: L.id, p_payload: { lines: [] } }), 'รับคืนได้เฉพาะ');
  });

  test('(ข) R1-C8 รับก่อนวันนัดแล้วต่อ/ย่นวันคืน: ค่าเช่าคิดจากวันนัดรับ (ต่อ 1 วัน = +200 เท่านั้น ; ย่นไม่ทำให้แพงขึ้น) เท่ากับก่อน fix-24', async (ctx, st) => {
    const { B, it, steps } = await earlyPickupThenExtend(ctx, st.staff, st.today);
    const t = st.today;
    eq(steps, [
      ['รับ', addDays(t, 10), addDays(t, 12), 1000, 0],
      ['ต่อ 1 วัน', addDays(t, 10), addDays(t, 13), 1200, 200],
      ['ย่นวันคืน', addDays(t, 10), addDays(t, 11), 1000, 0],
    ], 'วันนัดรับ/วันคืน/ค่าเช่า/ยอดค้าง แต่ละขั้น');
    // ต้นช่วงกันยังเป็นวันที่รับจริง (ชุดอยู่กับลูกค้า) หลังเปลี่ยนวันคืนทุกครั้ง
    eq((await lineRanges(ctx, B.id)).map((l) => [l.status, l.lo, l.hi]), [['picked_up', t, addDays(t, 13)]], 'ช่วงกัน = วันนี้..วันคืน + วันซัก');
    eq(await freeCodes(st.staff, it, addDays(t, 2), addDays(t, 4)), [], 'ช่วงก่อนวันนัดยังไม่ว่าง');
    const logs = await ctx.pg.all(`select detail from public.rental_logs where booking_id = $1 and action = 'extend' order by created_at, id`, [B.id]);
    eq(logs.map((l) => [Number(l.detail.rent_total_old), Number(l.detail.rent_total_new)]), [[1000, 1200], [1200, 1000]], 'ประวัติเปลี่ยนวันคืน');
    // ย่นวันคืนก่อนวันนัดรับเดิม = ห้ามเหมือนเดิม (คืนแล้วให้บันทึก "รับคืนชุด" — ทำได้ตั้งแต่วันที่รับจริง)
    await expectErr(() => st.staff.rpc('rental_extend', { p_booking_id: B.id, p_new_return_date: addDays(t, 5), p_reprice: true }),
      'วันคืนชุดต้องไม่ก่อนวันรับชุด');
    const row = await bookingRow(ctx, B.id);
    eq([row.ret, Number(row.rent_total)], [addDays(t, 11), 1000], 'ไม่เปลี่ยนอะไร');
    const ret = await st.staff.rpc('rental_return', { p_booking_id: B.id, p_payload: { lines: [{ line_id: B.lines[0].id, condition: 'ok', clean: true }] } });
    eq(ret.status, 'returned', 'คืนวันนี้ได้');
    money(ret.money.rent_total, 1000, 'คืนแล้วค่าเช่าคงเดิม');

    // เทียบฐานข้อมูลก่อน fix-24: ยอดเงินทุกขั้นต้องเท่ากัน (fix-24 เปลี่ยนแค่การกันชิ้น ไม่เปลี่ยนเงิน)
    const old = await createDb({ upTo: BEFORE });
    try {
      const staff = await old.makeUser({ name: 'พนักงานทดสอบ', perms: { rental: true, rental_manage: true } });
      const today = await todayOf(old);
      const r = await earlyPickupThenExtend(old, staff, today);
      eq(r.steps.map((x) => x.slice(3)), steps.map((x) => x.slice(3)), 'ค่าเช่า/ยอดค้างเท่ากับก่อน fix-24');
    } finally {
      await old.db.close();
    }
  });

  test('(ข) R1-C8 รับตามวันนัดปกติ: ไม่มีอะไรเปลี่ยน (วันรับ/ช่วง/ประวัติเหมือนเดิม)', async (ctx, st) => {
    const it = await newItem(st.staff, { units: 1, price: 800 });
    const B = await book(st.staff, { item: it, from: st.today, to: addDays(st.today, 2), pay: 800 });
    const before = await lineRanges(ctx, B.id);
    const after = await st.staff.rpc('rental_pickup', { p_booking_id: B.id, p_payload: { id_checked: true } });
    eq([after.status, after.pickup_date], ['picked_up', st.today]);
    eq((await lineRanges(ctx, B.id)).map((l) => [l.lo, l.hi]), before.map((l) => [l.lo, l.hi]), 'ช่วงกันเดิม');
    const log = await ctx.pg.one(`select detail from public.rental_logs where booking_id = $1 and action = 'pickup'`, [B.id]);
    ok(!('early_from' in log.detail) && !('price_kept' in log.detail), 'ไม่มีช่องรับก่อนวันนัด');
  });

  test('(ข) R1-C8 ก่อน fix-24 บัคยังอยู่จริง: รับก่อนวันนัดแล้วจองซ้อนได้ และคืนไม่ได้', async () => {
    const db = await createDb({ upTo: BEFORE });
    try {
      const staff = await db.makeUser({ name: 'พนักงานทดสอบ', perms: { rental: true, rental_manage: true } });
      const today = await todayOf(db);
      const it = await newItem(staff, { units: 1, price: 1500 });
      const B = await book(staff, { item: it, from: addDays(today, 10), to: addDays(today, 12), pay: 1500 });
      const after = await staff.rpc('rental_pickup', { p_booking_id: B.id, p_payload: { id_checked: true, force: true, force_reason: 'มาก่อน' } });
      eq(after.pickup_date, addDays(today, 10), 'รุ่นเดิมไม่เลื่อนวันรับ');
      const C = await book(staff, { item: it, from: addDays(today, 2), to: addDays(today, 4) });
      ok(C.status === 'confirmed', 'รุ่นเดิมจองซ้อนได้ (บัค)');
      await expectErr(() => staff.rpc('rental_return', { p_booking_id: B.id, p_payload: { lines: [{ line_id: B.lines[0].id, condition: 'ok' }] } }),
        'วันที่คืนชุดต้องไม่ก่อนวันรับชุด');
    } finally {
      await db.db.close();
    }
  });

  test('(ค) R1-C10 ค้นหาชุดว่าง: ชุดเกิน 300 แบบไม่ทำให้เครื่องประดับหาย + บอกว่าถูกตัด', async (ctx, st) => {
    // ข้อมูลทดสอบ: ชุด 305 แบบ + เครื่องประดับ 3 แบบ (ใส่ตรงเพื่อความเร็ว)
    await ctx.pg.query(`insert into public.rental_items (code, name, base_price, base_days, is_accessory)
                        select 'ZD' || lpad(g::text, 4, '0'), 'ชุดทดสอบจำนวนมาก ' || g, 500, 3, false from generate_series(1, 305) as g`);
    await ctx.pg.query(`insert into public.rental_items (code, name, base_price, base_days, is_accessory)
                        select 'ZA' || g, 'เครื่องประดับทดสอบ ' || g, 100, 3, true from generate_series(1, 3) as g`);
    await ctx.pg.query(`insert into public.rental_units (item_id, unit_code, size)
                        select i.id, i.code || '-01', 'M' from public.rental_items as i where i.code like 'Z%'`);
    const from = addDays(st.today, 20);
    const to = addDays(st.today, 22);
    const nActive = (await ctx.pg.one(`select count(*)::int as n from public.rental_items where is_active and not is_accessory`)).n;
    const all = await st.staff.rpc('rental_find_units', { p_pickup: from, p_return: to });
    const dresses = all.items.filter((x) => !x.is_accessory);
    const acc = all.items.filter((x) => x.is_accessory);
    eq(dresses.length, 300, 'ชุดสูงสุด 300 แบบ');
    ok(acc.some((x) => x.code === 'ZA1') && acc.some((x) => x.code === 'ZA3'), 'เครื่องประดับยังอยู่');
    eq(all.truncated, true, 'บอกว่าถูกตัด');
    eq(all.total, nActive + acc.length, 'จำนวนทั้งหมดที่ตรงเงื่อนไข');
    eq(all.items.slice(0, 3).map((x) => x.is_accessory), [false, false, false], 'ชุดก่อน เครื่องประดับทีหลัง (เหมือนเดิม)');
    const s = await st.staff.rpc('rental_find_units', { p_pickup: from, p_return: to, p_search: 'ZD030' });
    eq(s.items.map((x) => x.code), ['ZD0300', 'ZD0301', 'ZD0302', 'ZD0303', 'ZD0304', 'ZD0305'], 'ค้นหายังเจอชุดท้ายๆ');
    eq(s.truncated, false, 'ค้นหาแคบลง = ไม่ถูกตัด');
    eq(s.items[0].sizes[0].free_units.length, 1, 'ยังคิดชิ้นว่างให้');
  });

  test('(ง) R1-C12 รายได้ค่าเช่ารายชุดหักส่วนลดตามสัดส่วน (รายงาน + หน้าชุด) ; ยอดก่อนหักส่งมาด้วย', async (ctx, st) => {
    const a = await newItem(st.staff, { units: 1, price: 1500 });
    const b = await newItem(st.staff, { units: 1, price: 500 });
    const B = await book(st.staff, {
      from: st.today, to: addDays(st.today, 2), discount: 1000, pay: 1000,
      lines: [{ item_id: a.id }, { item_id: b.id }],
    });
    money(B.money.grand_total, 1000, 'ยอดรวมหลังส่วนลด');
    await st.staff.rpc('rental_pickup', { p_booking_id: B.id, p_payload: { id_checked: true } });
    const rep = await st.mgr.rpc('rental_report', { p_from: st.today, p_to: st.today });
    const row = (id) => rep.items.find((x) => x.item_id === id);
    money(row(a.id).rent_revenue, 750, 'ชุด A หลังหักส่วนลด');
    money(row(b.id).rent_revenue, 250, 'ชุด B หลังหักส่วนลด');
    money(row(a.id).rent_revenue_gross, 1500, 'ชุด A ก่อนหักส่วนลด');
    money(row(b.id).rent_revenue_gross, 500, 'ชุด B ก่อนหักส่วนลด');
    money(Number(row(a.id).rent_revenue) + Number(row(b.id).rent_revenue), 1000, 'รวมรายชุด = ยอดที่ลูกค้าจ่ายจริง');
    const ia = await st.staff.rpc('rental_get_item', { p_item_id: a.id });
    money(ia.stats.revenue_total, 750, 'หน้าชุด A หลังหักส่วนลด');
    money(ia.stats.revenue_gross, 1500, 'หน้าชุด A ก่อนหักส่วนลด');
    // ไม่มีส่วนลด = ตัวเลขเท่าเดิม
    const c = await newItem(st.staff, { units: 1, price: 700 });
    const C = await book(st.staff, { item: c, from: st.today, to: addDays(st.today, 2), pay: 700 });
    await st.staff.rpc('rental_pickup', { p_booking_id: C.id, p_payload: { id_checked: true } });
    const ic = await st.staff.rpc('rental_get_item', { p_item_id: c.id });
    money(ic.stats.revenue_total, 700, 'ไม่มีส่วนลด = เท่าเดิม');
    money(ic.stats.revenue_gross, 700);
  });

  test('(ง) R1-L6 หน้าชุด: วันที่ถูกเช่า 90 วันของชุดที่เลยกำหนดคืน นับถึงวันนี้ (ตรงกับรายงาน)', async (ctx, st) => {
    const it = await newItem(st.staff, { units: 1, price: 600 });
    const B = await book(st.staff, { item: it, from: st.today, to: st.today, pay: 600 });
    await st.staff.rpc('rental_pickup', { p_booking_id: B.id, p_payload: { id_checked: true } });
    // ข้อมูลทดสอบ: รับไปตั้งแต่ 10 วันก่อน กำหนดคืน 8 วันก่อน ยังไม่คืน
    await ctx.pg.query(`update public.rental_bookings set pickup_date = $2::date - 10, return_date = $2::date - 8 where id = $1`, [B.id, st.today]);
    const ig = await st.staff.rpc('rental_get_item', { p_item_id: it.id });
    eq(ig.stats.days_rented_90d, 11, 'นับวันที่ลูกค้ายังถือชุด (เดิม 3)');
    const rep = await st.mgr.rpc('rental_report', { p_from: addDays(st.today, -29), p_to: st.today });
    eq(rep.items.find((x) => x.item_id === it.id).days_rented, 11, 'รายงานช่วงเดียวกัน');
  });

  test('(จ) R1-L7 บันทึกชุด: ใส่รหัสของชิ้นที่ลบให้ชิ้นใหม่ / สลับรหัส 2 ชิ้น ได้ ; ซ้ำจริงยังห้าม', async (ctx, st) => {
    const it = await newItem(st.staff, { units: 2, code: 'PRA' });
    const get = () => st.staff.rpc('rental_get_item', { p_item_id: it.id });
    let cur = await get();
    const [u1, u2] = cur.units;
    eq([u1.unit_code, u2.unit_code], ['PRA-01', 'PRA-02']);

    // ลบ PRA-01 (ไม่เคยจอง) แล้วเพิ่มชิ้นใหม่รหัส PRA-01
    cur = await st.staff.rpc('rental_save_item', {
      p_item: { id: it.id, updated_at: cur.updated_at },
      p_units: [{ id: u2.id }, { unit_code: 'PRA-01', size: 'L' }],
    });
    const fresh = cur.units.find((u) => u.unit_code === 'PRA-01');
    ok(fresh && fresh.id !== u1.id && fresh.size === 'L', 'ชิ้นใหม่ได้รหัสเดิมของชิ้นที่ลบ');
    eq(cur.units.length, 2, 'ยังมี 2 ชิ้น');

    // สลับรหัส PRA-01 <-> PRA-02 ในครั้งเดียว
    cur = await st.staff.rpc('rental_save_item', {
      p_item: { id: it.id, updated_at: cur.updated_at },
      p_units: [{ id: fresh.id, unit_code: 'PRA-02' }, { id: u2.id, unit_code: 'PRA-01' }],
    });
    eq(cur.units.map((u) => [u.id, u.unit_code]).sort((x, y) => x[1].localeCompare(y[1])),
      [[u2.id, 'PRA-01'], [fresh.id, 'PRA-02']], 'สลับรหัสได้');
    eq((await ctx.pg.all(`select 1 from public.rental_units where unit_code like '~%'`)).length, 0, 'ไม่เหลือรหัสชั่วคราว');

    // ซ้ำจริงยังห้าม: รหัสของชิ้นที่ยังอยู่ / รหัสของชุดอื่น
    const other = await newItem(st.staff, { units: 1, code: 'PRB' });
    await expectErr(() => st.staff.rpc('rental_save_item', {
      p_item: { id: it.id, updated_at: cur.updated_at },
      p_units: [{ id: u2.id }, { id: fresh.id }, { unit_code: 'PRA-01' }],
    }), 'รหัสชิ้น PRA-01 ซ้ำกับชิ้นอื่น');
    await expectErr(() => st.staff.rpc('rental_save_item', {
      p_item: { id: it.id, updated_at: cur.updated_at },
      p_units: [{ id: u2.id, unit_code: other.units[0].code }, { id: fresh.id }],
    }), `รหัสชิ้น ${other.units[0].code} ซ้ำกับชิ้นอื่น`);
    await expectErr(() => st.staff.rpc('rental_save_item', {
      p_item: { id: it.id, updated_at: cur.updated_at },
      p_units: [{ id: u2.id, unit_code: 'PRA-09' }, { id: fresh.id, unit_code: 'PRA-09' }],
    }), 'ซ้ำกันในรายการ');

    // ชิ้นที่มีประวัติการเช่า ลบไม่ได้เหมือนเดิม (แม้จะเอารหัสไปใช้)
    await book(st.staff, { item: { id: it.id }, unit: { id: u2.id }, from: addDays(st.today, 30), to: addDays(st.today, 31) });
    cur = await get();
    await expectErr(() => st.staff.rpc('rental_save_item', {
      p_item: { id: it.id, updated_at: cur.updated_at },
      p_units: [{ id: fresh.id }, { unit_code: 'PRA-01' }],
    }), 'มีประวัติการเช่า');
    const units = (await get()).units.map((u) => [u.id, u.unit_code]).sort((x, y) => x[1].localeCompare(y[1]));
    eq(units, [[u2.id, 'PRA-01'], [fresh.id, 'PRA-02']], 'พังกลางทาง = ไม่เปลี่ยนอะไร');

    // รหัสอัตโนมัติยังทำงาน (ไม่ใส่รหัส = เลขถัดไปที่ว่าง)
    cur = await st.staff.rpc('rental_save_item', {
      p_item: { id: it.id, updated_at: cur.updated_at },
      p_units: [{ id: u2.id }, { id: fresh.id }, { size: 'S' }],
    });
    ok(cur.units.some((u) => u.unit_code === 'PRA-03'), 'รหัสอัตโนมัติ PRA-03');
  });

  test('(จ) R1-L7 ก่อน fix-24 บัคยังอยู่จริง: สลับรหัส 2 ชิ้นไม่ได้', async () => {
    const db = await createDb({ upTo: BEFORE });
    try {
      const staff = await db.makeUser({ name: 'ผู้จัดการทดสอบ', perms: { rental: true, rental_manage: true } });
      const it = await newItem(staff, { units: 2, code: 'PRC' });
      const cur = await staff.rpc('rental_get_item', { p_item_id: it.id });
      const [u1, u2] = cur.units;
      await expectErr(() => staff.rpc('rental_save_item', {
        p_item: { id: it.id, updated_at: cur.updated_at },
        p_units: [{ id: u1.id, unit_code: 'PRC-02' }, { id: u2.id, unit_code: 'PRC-01' }],
      }), 'ซ้ำกับชิ้นอื่น');
    } finally {
      await db.db.close();
    }
  });
}
