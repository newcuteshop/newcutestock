// รอบแก้บัค 3 (12/12/2569) กลุ่ม rental2 — ร้านเช่าชุด (บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
//   กลุ่มนี้แก้ฝั่งแอปอย่างเดียว — supabase-fix-31-rental2.sql มีแต่หมายเหตุ (ไม่มีคำสั่ง) ; ไฟล์นี้ทดสอบข้อสมมติฝั่งฐานข้อมูลที่การแก้พึ่ง
//   (ก) fix-31 รันได้ (รันซ้ำได้) ไม่แตะข้อมูลร้านเช่าสักแถว
//   (ข) R2-C31 สัญญาเช่าพิมพ์ security_required เป็นยอดเงินประกันยอดเดียว:
//       rental_get_booking ส่ง security_override + security_required = coalesce(override, ผลรวมประกันรายชุด) ;
//       ประกันรายชุด (lines[].deposit) ไม่เปลี่ยนตาม override (จึงต้องพิมพ์ยอดรวมจาก security_required ไม่ใช่ผลรวมรายชุด)
//   (ค) R2-L15 ใบสรุปการเงินประจำวัน: อนุมัติสลิปแล้ว confirmed_at = เวลาอนุมัติ, created_at = เวลาที่ลูกค้าแจ้ง (คงเดิม)
//       → หน้าการเงินนับสลิปที่แจ้งเมื่อคืนแต่อนุมัติวันนี้เป็นเงินของวันนี้ (ใบพิมพ์ต้องใช้ confirmed_at เป็นเวลาของรายการ)
// ข้อมูลสมมติทั้งหมด (ชื่อลูกค้า/เบอร์/ชุด ไม่ใช่ของจริง)
import { loadSqlFile, eq, ok, money, uuid } from '../run.mjs';
import { addDays, bkkToday } from './lib/wed.js';

const FIX31 = 'supabase-fix-31-rental2.sql';

async function makeUsers(ctx) {
  return {
    mgr: await ctx.makeUser({ name: 'ผู้จัดการเช่าทดสอบ', perms: { rental: true, rental_manage: true } }),
    staff: await ctx.makeUser({ name: 'พนักงานเช่าทดสอบ', perms: { rental: true } }),
  };
}

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
}

let seq = 0;
async function makeItem(u, deposit) {
  seq += 1;
  const code = `TC${seq}${uuid().slice(0, 4)}`.toUpperCase();
  return u.mgr.rpc('rental_save_item', {
    p_item: { client_id: uuid(), code, name: `ชุดทดสอบ ${code}`, base_price: 1000, base_days: 3, security_deposit: deposit },
    p_units: [{ size: 'M' }],
  });
}

let phone = 813450000;
async function staffBooking(st, items, over = {}) {
  phone += 1;
  const r = await st.u.staff.rpc('rental_create_booking', {
    p_client_id: uuid(),
    p_payload: {
      customer: { name: `ลูกค้าสมมติ ${phone}`, phone: `0${phone}` },
      pickup_date: addDays(st.today, 5), return_date: addDays(st.today, 7),
      lines: items.map((it) => ({ item_id: it.id })),
      ...over,
    },
  });
  return r.booking;
}

async function dataSnapshot(ctx) {
  const out = {};
  for (const t of ['rental_items', 'rental_units', 'rental_customers', 'rental_bookings', 'rental_booking_lines',
    'rental_payments', 'rental_charges', 'rental_logs', 'rental_settings']) {
    out[t] = await ctx.pg.one(`select count(*)::int as n, coalesce(md5(string_agg(x::text, '|' order by x::text)), '') as h
                                 from public.${t} as x`);
  }
  return out;
}

export function register(test) {
  // ---------------------------------------------------------------- (ก)
  test('(ก) fix-31 ไม่มีคำสั่งเปลี่ยนฐานข้อมูล: รันซ้ำ 2 รอบ ข้อมูลร้านเช่าไม่เปลี่ยนสักแถว', async (ctx, st) => {
    const a = await makeItem(st.u, 700);
    await staffBooking(st, [a], { payments: [{ kind: 'payment', method: 'cash', amount: 300 }] });
    const before = await dataSnapshot(ctx);
    await loadSqlFile(ctx, FIX31);
    await loadSqlFile(ctx, FIX31);
    eq(await dataSnapshot(ctx), before, 'ข้อมูลหลังรันซ้ำ');
  });

  // ---------------------------------------------------------------- (ข) R2-C31
  test('(ข) R2-C31 ไม่ได้กำหนดเงินประกันเอง: security_override = null, security_required = ผลรวมประกันรายชุด', async (ctx, st) => {
    const a = await makeItem(st.u, 1500);
    const b = await makeItem(st.u, 1000);
    const bk = await staffBooking(st, [a, b]);
    const g = await st.u.staff.rpc('rental_get_booking', { p_booking_id: bk.id });
    eq(g.money.security_override, null, 'security_override');
    money(g.money.security_required, 2500, 'security_required');
    money(g.lines.reduce((s, l) => s + Number(l.deposit), 0), 2500, 'ผลรวมประกันรายชุด');
  });

  test('(ข) R2-C31 กำหนดเงินประกันเอง 0 / 500: security_required = ค่าที่กำหนด แต่ประกันรายชุดยังเป็นค่าตามชุด (สัญญาต้องพิมพ์ยอดรวมจาก security_required)', async (ctx, st) => {
    for (const ov of [0, 500]) {
      const a = await makeItem(st.u, 1500);
      const b = await makeItem(st.u, 1000);
      const bk = await staffBooking(st, [a, b], { security_override: ov });
      const g = await st.u.staff.rpc('rental_get_booking', { p_booking_id: bk.id });
      money(g.money.security_override, ov, `security_override ${ov}`);
      money(g.money.security_required, ov, `security_required ${ov}`);
      money(g.lines.reduce((s, l) => s + Number(l.deposit), 0), 2500, `ผลรวมประกันรายชุด (override ${ov}) ไม่ตาม override`);
      ok(Math.abs(g.lines.reduce((s, l) => s + Number(l.deposit), 0) - Number(g.money.security_required)) > 0.005,
        'ผลรวมรายชุด ≠ ยอดที่ต้องวาง (สัญญาเดิมจึงพิมพ์ 2 ยอดขัดกัน)');
      // ค่าในตาราง = ค่าที่ส่งออกมา (หน้าจอ/สัญญาอ่านจาก rental_get_booking)
      const row = await ctx.pg.one(`select security_override, security_required from public.rental_bookings where id = $1`, [bk.id]);
      money(row.security_required, ov, 'ตาราง rental_bookings');
    }
  });

  // ---------------------------------------------------------------- (ค) R2-L15
  test('(ค) R2-L15 สลิปแจ้ง 23:10 เมื่อวาน อนุมัติวันนี้: confirmed_at = เวลาอนุมัติ (วันนี้) created_at คงเดิม → นับเป็นเงินของวันนี้', async (ctx, st) => {
    const a = await makeItem(st.u, 0);
    const bk = await staffBooking(st, [a], { status: 'pending', hold_hours: 24 });
    // สลิปรอตรวจของการจองนี้ (ทางเดียวกับลูกค้าแนบสลิป) — สร้างด้วยฟังก์ชันหลักของ fix-05 ในฐานข้อมูลทดสอบ
    const pid = (await ctx.pg.one(
      `select public.rental_add_payment_core($1::uuid, $2::uuid, 'payment', 'transfer', 500, null, 'pending_review', $3, 'ลูกค้า') as id`,
      [bk.id, uuid(), `${bk.id}/slip-test.jpg`])).id;
    // จำลองลูกค้าแนบสลิปเมื่อคืน 23:10 (เวลาไทย) ของเมื่อวาน
    await ctx.pg.query(`update public.rental_payments
                           set created_at = (public.pos_bkk_today()::timestamp - interval '50 minutes') at time zone 'Asia/Bangkok'
                         where id = $1`, [pid]);
    await st.u.staff.rpc('rental_review_slip', { p_payment_id: pid, p_approve: true });
    const r = await ctx.pg.one(
      `select status,
              (created_at at time zone 'Asia/Bangkok')::date::text as created_day,
              to_char(created_at at time zone 'Asia/Bangkok', 'HH24:MI') as created_hm,
              (confirmed_at at time zone 'Asia/Bangkok')::date::text as confirmed_day,
              abs(extract(epoch from (confirmed_at - reviewed_at))) < 1 as confirmed_eq_reviewed,
              receipt_no is not null as has_receipt
         from public.rental_payments where id = $1`, [pid]);
    eq(r, { status: 'confirmed', created_day: addDays(st.today, -1), created_hm: '23:10', confirmed_day: st.today,
            confirmed_eq_reviewed: true, has_receipt: true });
    // ตัวกรองของหน้าการเงิน (PaymentsClient.loadDay): ยืนยันแล้ว → confirmed_at ในวัน · อื่นๆ → created_at ในวัน
    const dayRows = async (day) => (await ctx.pg.all(
      `select p.id from public.rental_payments as p
        where p.booking_id = $2
          and ((p.status = 'confirmed' and (p.confirmed_at at time zone 'Asia/Bangkok')::date = $1::date)
            or (p.status <> 'confirmed' and (p.created_at at time zone 'Asia/Bangkok')::date = $1::date))`, [day, bk.id])).map((x) => x.id);
    eq(await dayRows(st.today), [pid], 'อยู่ในรายการเงินของวันนี้');
    eq(await dayRows(addDays(st.today, -1)), [], 'ไม่อยู่ในรายการเงินของเมื่อวาน');
  });
}
