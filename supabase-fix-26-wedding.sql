-- =========================================================================
-- supabase-fix-26-wedding.sql — ร้าน b.oncloud: ยอดค้างของงานที่เลื่อน + กำไรขั้นต้นของงานที่ยกเลิก
--
-- ผลตรวจบัคทั้งแอป 11/12/2569 (บอสสั่ง "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
--
-- ปัญหา
--   1) งาน "เลื่อนงาน" ที่ยังไม่ได้วันใหม่ (คิวยังเป็นวันเดิม) — งวด "ยอดคงเหลือ" ยังผูกกับวันงานเดิม (ชำระ ณ วันงาน)
--      พอวันเดิมผ่านไป ระบบขึ้น "เลยกำหนด" ทั้งที่งานยังไม่ได้จัด:
--        ตัวเลขบนเมนู / ภาพรวมวันนี้ / หน้ารับเงิน นับเป็นงวดเลยกำหนดที่ต้องตามเก็บ
--        หน้าติดตามงานของลูกค้าขึ้นตัวแดง "เลยกำหนดชำระตั้งแต่ <วันเดิม>" พร้อม QR ยอดเต็ม
--        ใบแจ้งชำระเงิน / ข้อความ LINE "แจ้งชำระเงิน" ต่อท้าย "(เลยกำหนดแล้ว)"
--      (ก่อนวันเดิมจะถึง ก็ขึ้น "กรุณาชำระภายใน <วันเดิม>" ซึ่งไม่ใช่วันงานแล้ว)
--      รวมถึงงานที่วันงานผ่านไปแล้วค่อยกดเลื่อน (เช่น งานถูกเลื่อนกะทันหัน ทีมงานมากดเลื่อนวันรุ่งขึ้น)
--      ขัดกับเงื่อนไขของร้าน "ชำระยอดคงเหลือ ณ วันงาน" และ "เลื่อนวันได้หากทางทีมมีคิวว่าง"
--   2) "กำไรขั้นต้น" ของงานที่ยกเลิก (หน้ารายละเอียดงาน ส่วนเฉพาะผู้จัดการ + คอลัมน์ในไฟล์ส่งออกงาน)
--      = ยอดเต็มตามสัญญา − ค่าตัวทีม ทั้งที่งานไม่ได้เกิดขึ้น → รวมคอลัมน์ใน Excel ได้กำไรเกินจริง
--      และไม่ตรงกับการ์ดกำไรในหน้ารายงาน (ซึ่งไม่นับงานยกเลิก)
--
-- ไฟล์นี้ทำอะไร (แก้เฉพาะ "ผลที่ฟังก์ชันส่งไปแสดง" — ไม่แก้ตาราง ไม่เพิ่ม/แก้/ลบข้อมูลงาน งวด เงิน แถวไหนเลย)
--   - ฟังก์ชันใหม่ 1 ตัว wed_due_deferred (ตัวช่วยภายใน เรียกตรงไม่ได้):
--       งวดของงานที่เลื่อน ซึ่งครบกำหนดตั้งแต่ "วันงานเดิม (วันงานแรก) หรือวันที่กดเลื่อน — แล้วแต่วันไหนถึงก่อน" เป็นต้นไป
--       = "รอวันงานใหม่" — ไม่ถึงกำหนด ไม่เลยกำหนด (กดเลื่อนหลังวันงานผ่านไปแล้ว งวดที่ครบกำหนดวันงานก็รอวันใหม่ด้วย)
--       งวดที่ครบกำหนดก่อนวันนั้น (เช่น มัดจำที่ค้างอยู่แล้ว) ยังถึงกำหนด/เลยกำหนดตามเดิม
--       กด "กลับมาจัดงาน" แล้ว = งวดกลับมาคิดตามวันครบกำหนดตามปกติ (ตามวันงานใหม่)
--   - wed_installment_rows (งวดชำระทุกหน้าจอ + หน้าติดตามงาน + ตัวเลขบนเมนู) คัดลอกจาก fix-07 ทุกตัวอักษร + บรรทัด "fix-26"
--   - wed_next_due_json (งวดถัดไป) คัดลอกจาก fix-07 + บรรทัด "fix-26": งวดที่รอวันงานใหม่ไม่ส่งวันครบกำหนดเดิม (due_date = null)
--       และส่ง "deferred": true ให้หน้าจอเขียนว่ารอวันงานใหม่ (งวดอื่นส่งหน้าตาเดิมทุกคีย์)
--   - wed_today (ภาพรวมวันนี้ / หน้ารับเงิน "งวดที่ต้องตาม") คัดลอกจาก fix-07 + บรรทัด "fix-26": ไม่ใส่งวดที่รอวันงานใหม่
--   - wed_booking_json (งานแบบเต็ม) คัดลอกจาก supabase-fix-11-wedding-source-detail.sql + บรรทัด "fix-26":
--       งานยกเลิก → กำไรขั้นต้น = null (หน้าจอไม่แสดงบรรทัดกำไร) ; ค่าตัวทีมงาน (ต้นทุน) แสดงเหมือนเดิม
--   - wed_export_bookings (ส่งออกงาน CSV) คัดลอกจาก fix-07 + บรรทัด "fix-26": งานยกเลิก → ช่องกำไรขั้นต้นว่าง
--       (งานสอบถาม/ล็อกคิว/เลื่อน ยังเป็นกำไรโดยประมาณตามเดิม ; คอลัมน์อื่นและลำดับคอลัมน์เหมือนเดิมทุกช่อง)
--   ชื่อพารามิเตอร์/ผลลัพธ์/security definer/search_path/สิทธิ์เรียกใช้ เหมือนเดิมทุกตัว
--   ตัวเลขบนเมนู (wed_badges) และหน้าติดตามงาน (wed_public_booking) ใช้ wed_installment_rows / wed_next_due_json อยู่แล้ว
--   → ถูกต้องตามไปเองโดยไม่ต้องแก้
--
-- แอปรุ่นใหม่ใช้ได้ทั้งก่อนและหลังรันไฟล์นี้ (ยังไม่รัน = หน้าจอเห็นแบบเดิม ไม่พัง)
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-07-wedding.sql และ supabase-fix-11-wedding-source-detail.sql มาก่อน
--     (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน fix-07 หรือ fix-11 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย
--     (ไฟล์เหล่านั้นเขียนฟังก์ชันกลับเป็นแบบเดิม — ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม")
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้น "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-07 ระบบ b.oncloud + fix-11 ชื่อช่องทางติดต่อ)
-- =========================================================================
do $$
begin
  if to_regclass('public.wed_bookings') is null or to_regclass('public.wed_installments') is null
     or to_regclass('public.wed_customers') is null then
    raise exception 'ต้องรัน supabase-fix-07-wedding.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if not exists (select 1 from pg_attribute as a
                  where a.attrelid = 'public.wed_bookings'::regclass and a.attname = 'postponed_at' and not a.attisdropped)
     or not exists (select 1 from pg_attribute as a
                     where a.attrelid = 'public.wed_bookings'::regclass and a.attname = 'deposit_override' and not a.attisdropped)
     or to_regprocedure('public.pos_bkk_day(timestamptz)') is null
     or to_regprocedure('public.pos_bkk_today()') is null
     or to_regprocedure('public.wed_installment_rows(uuid)') is null
     or to_regprocedure('public.wed_installments_json(uuid)') is null
     or to_regprocedure('public.wed_next_due_json(uuid)') is null
     or to_regprocedure('public.wed_today(date)') is null
     or to_regprocedure('public.wed_export_bookings(date, date, integer, integer)') is null
     or to_regprocedure('public.wed_booking_json(uuid)') is null
     or to_regprocedure('public.wed_booking_mini(uuid)') is null
     or to_regprocedure('public.wed_day_session_json(uuid, boolean)') is null
     or to_regprocedure('public.wed_conflict_json(date, date, boolean)') is null
     or to_regprocedure('public.wed_charges_open(text, text)') is null then
    raise exception 'ต้องรัน supabase-fix-07-wedding.sql (รุ่นล่าสุด) ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if not exists (select 1 from pg_attribute as a
                  where a.attrelid = 'public.wed_bookings'::regclass and a.attname = 'source_detail' and not a.attisdropped) then
    raise exception 'ต้องรัน supabase-fix-11-wedding-source-detail.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) ตัวช่วยใหม่: งวดของงานที่เลื่อนซึ่ง "รอวันงานใหม่"
-- =========================================================================
--   งานสถานะ "เลื่อนงาน" + งวดที่ครบกำหนดตั้งแต่ "วันเริ่มรอ" เป็นต้นไป = วันครบกำหนดผูกกับวันงานเดิม
--   (เช่น ยอดคงเหลือ ชำระ ณ วันงาน) → ยังไม่ถึงกำหนด/ไม่เลยกำหนด จนกว่าจะได้วันใหม่แล้วกด "กลับมาจัดงาน"
--   วันเริ่มรอ = วันที่กดเลื่อน (ตามเวลาไทย) หรือวันงานแรกเดิม (p_first_day = first_session_date) แล้วแต่วันไหนถึงก่อน
--     → กดเลื่อนก่อนวันงาน = นับจากวันที่กดเลื่อน (งวดที่ค้างอยู่ก่อนกดเลื่อนยังเลยกำหนด)
--     → กดเลื่อนหลังวันงานผ่านไปแล้ว (งานเลื่อนกะทันหัน มากดทีหลัง) = นับจากวันงานเดิม (ยอดที่ครบกำหนดวันงานรอวันใหม่ด้วย)
--     ไม่มีวันงาน (ลบวันที่ของคิวระหว่างรอ) = นับจากวันที่กดเลื่อน (least() ข้ามค่า null)
--   งวดที่ครบกำหนดก่อนวันเริ่มรอ (เช่น มัดจำที่ค้างอยู่แล้ว) ไม่ใช่งวดที่รอ — ถึงกำหนด/เลยกำหนดตามเดิม
--   ไม่มีวันที่เลื่อน (ข้อมูลที่ไม่ได้เลื่อนผ่านระบบ) / ไม่มีวันครบกำหนด = ไม่ใช่งวดที่รอ (แสดงแบบเดิม)
create or replace function public.wed_due_deferred(p_status text, p_postponed_at timestamptz, p_first_day date,
                                                   p_due_date date)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(p_status = 'postponed' and p_postponed_at is not null and p_due_date is not null
                  and p_due_date >= least(public.pos_bkk_day(p_postponed_at), p_first_day), false)
$$;

-- =========================================================================
-- 2) งวดชำระ — คัดลอกจาก supabase-fix-07-wedding.sql ทุกตัวอักษร + บรรทัด "fix-26" (งวดที่รอวันงานใหม่)
-- =========================================================================
-- งวดชำระพร้อมยอดที่จ่ายแล้วของแต่ละงวด: เงินที่รับแล้ว (สุทธิหลังคืนเงิน) ไล่ตัดงวดแรกก่อนเสมอ
--   status: paid = จ่ายครบ / partial = จ่ายบางส่วน / due = ถึงกำหนด (วันนี้หรือเลยแล้ว) / upcoming = ยังไม่ถึงกำหนด
--   overdue = เลยกำหนดแล้วยังค้าง (วันตามเวลาไทย)
create or replace function public.wed_installment_rows(p_booking_id uuid)
returns table (id uuid, seq integer, label text, due_date date, amount numeric, paid_amount numeric,
               amount_remaining numeric, status text, overdue boolean)
language sql
stable
security definer
set search_path = public
as $$
  with b as (
    select greatest(x.paid, 0) as paid, -- fix-26
           x.status as bstatus, x.postponed_at, x.first_session_date -- fix-26
      from public.wed_bookings as x where x.id = p_booking_id -- fix-26
  ), i as (
    select n.id, n.seq, n.label, n.due_date, n.amount,
           sum(n.amount) over (order by n.seq rows between unbounded preceding and current row) as cum
      from public.wed_installments as n
     where n.booking_id = p_booking_id
  ), a as (
    select i.*, greatest(0, least(i.amount, b.paid - (i.cum - i.amount))) as pa, -- fix-26
           public.wed_due_deferred(b.bstatus, b.postponed_at, b.first_session_date, i.due_date) as deferred -- fix-26
      from i cross join b
  )
  select a.id, a.seq, a.label, a.due_date, a.amount, a.pa, a.amount - a.pa,
         case when a.amount - a.pa <= 0.005 then 'paid'
              when a.pa > 0.005 then 'partial'
              when a.deferred then 'upcoming' -- fix-26 งานเลื่อน: งวดที่รอวันงานใหม่ยังไม่ถึงกำหนด
              when a.due_date is not null and a.due_date <= public.pos_bkk_today() then 'due'
              else 'upcoming' end,
         (a.amount - a.pa > 0.005 and a.due_date is not null and a.due_date < public.pos_bkk_today() -- fix-26
          and not a.deferred) -- fix-26 งวดที่รอวันงานใหม่ไม่เลยกำหนด
    from a
   order by a.seq
$$;

-- =========================================================================
-- 3) งวดถัดไป — คัดลอกจาก supabase-fix-07-wedding.sql ทุกตัวอักษร + บรรทัด "fix-26"
-- =========================================================================
-- งวดถัดไปที่ต้องชำระ = งวดแรกที่ยังค้าง (ไม่มีงวด แต่ยังค้าง = ยอดคงเหลือทั้งหมด) / งานยกเลิกหรือไม่ค้าง = null
create or replace function public.wed_next_due_json(p_booking_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
           when b.status = 'cancelled' or b.due <= 0.005 then null
           else coalesce(
                  -- fix-26 งานเลื่อน: งวดที่รอวันงานใหม่ไม่ส่งวันครบกำหนดเดิม (due_date = null) + "deferred": true
                  -- fix-26 (งวดอื่นส่งหน้าตาเดิมทุกคีย์ — ไม่มีคีย์ deferred)
                  (select jsonb_build_object('seq', r.seq, 'label', r.label, -- fix-26
                                             'due_date', case when r.deferred then null else r.due_date end, -- fix-26
                                             'amount', least(r.amount_remaining, b.due), 'overdue', r.overdue)
                          || case when r.deferred then jsonb_build_object('deferred', true) else '{}'::jsonb end -- fix-26
                     from (select x.*, public.wed_due_deferred(b.status, b.postponed_at, b.first_session_date, -- fix-26
                                                               x.due_date) as deferred -- fix-26
                             from public.wed_installment_rows(b.id) as x) as r -- fix-26
                    where r.amount_remaining > 0.005
                    order by r.seq
                    limit 1),
                  jsonb_build_object('seq', null, 'label', 'ยอดคงเหลือ', -- fix-26
                                     'due_date', case when public.wed_due_deferred(b.status, b.postponed_at, b.first_session_date, -- fix-26
                                                                                   b.balance_due_date) -- fix-26
                                                      then null else b.balance_due_date end, -- fix-26
                                     'amount', b.due, -- fix-26
                                     'overdue', b.balance_due_date is not null and b.balance_due_date < public.pos_bkk_today() -- fix-26
                                                and not public.wed_due_deferred(b.status, b.postponed_at, b.first_session_date, -- fix-26
                                                                                b.balance_due_date)) -- fix-26
                  || case when public.wed_due_deferred(b.status, b.postponed_at, b.first_session_date, b.balance_due_date) -- fix-26
                          then jsonb_build_object('deferred', true) else '{}'::jsonb end) -- fix-26
         end
    from public.wed_bookings as b
   where b.id = p_booking_id
$$;

-- =========================================================================
-- 4) ภาพรวมวันนี้ — คัดลอกจาก supabase-fix-07-wedding.sql ทุกตัวอักษร + บรรทัด "fix-26" (งวดที่ต้องตามเก็บ)
-- =========================================================================
-- ภาพรวมวันนี้ (p_day ไม่ส่ง = วันนี้ตามเวลาไทย)
create or replace function public.wed_today(p_day date default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date;
  v_mgr boolean;
  v_month_start date;
  v_month_end date;
  v_month jsonb;
begin
  perform public.wed_require(false);
  perform public.wed_expire_holds();
  v_day := coalesce(p_day, public.pos_bkk_today());
  v_mgr := public.wed_manager();
  v_month_start := date_trunc('month', v_day::timestamp)::date;
  v_month_end := (v_month_start + interval '1 month')::date - 1;

  v_month := jsonb_build_object(
    'month', to_char(v_month_start, 'YYYY-MM'),
    'bookings_confirmed', (select count(*) from public.wed_bookings as b
                            where b.confirmed_at is not null and b.status not in ('cancelled', 'inquiry')
                              and public.pos_bkk_day(b.confirmed_at) between v_month_start and v_month_end),
    'jobs', (select count(distinct b.id) from public.wed_sessions as ss
               join public.wed_bookings as b on b.id = ss.booking_id
              where ss.date between v_month_start and v_month_end and ss.status <> 'cancelled'
                and public.wed_counting(b.status)),
    'inquiries_new', (select count(*) from public.wed_bookings as b
                       where public.pos_bkk_day(b.created_at) between v_month_start and v_month_end));
  if v_mgr then
    v_month := v_month || jsonb_build_object(
      'revenue', (select coalesce(sum(case when p.kind = 'payment' then p.amount else -p.amount end), 0)
                    from public.wed_payments as p
                   where p.voided_at is null and p.paid_on between v_month_start and v_month_end));
  end if;

  return jsonb_build_object(
    'day', v_day,
    'capacity', (select s.max_jobs_per_day from public.wed_settings as s where s.id),
    'today_sessions', coalesce((select jsonb_agg(public.wed_day_session_json(ss.id, v_mgr)
                                                 order by coalesce(ss.call_time, ss.start_time) nulls last, b.booking_no, ss.id)
                                  from public.wed_sessions as ss
                                  join public.wed_bookings as b on b.id = ss.booking_id
                                 where ss.date = v_day and ss.status <> 'cancelled' and public.wed_counting(b.status)),
                               '[]'::jsonb),
    'next7', coalesce((select jsonb_agg(public.wed_session_mini(ss.id)
                                        order by ss.date, coalesce(ss.call_time, ss.start_time) nulls last, b.booking_no, ss.id)
                         from public.wed_sessions as ss
                         join public.wed_bookings as b on b.id = ss.booking_id
                        where ss.date between v_day + 1 and v_day + 7 and ss.status <> 'cancelled'
                          and public.wed_counting(b.status)), '[]'::jsonb),
    'followups', coalesce((select jsonb_agg(public.wed_booking_mini(b.id) order by b.followup_date, b.booking_no)
                             from public.wed_bookings as b
                            where b.followup_date is not null and b.followup_date <= v_day
                              and b.status in ('inquiry', 'hold', 'confirmed', 'postponed')), '[]'::jsonb),
    'holds_expiring', coalesce((select jsonb_agg(public.wed_booking_mini(b.id) order by b.hold_until, b.booking_no)
                                  from public.wed_bookings as b
                                 where b.status = 'hold' and b.hold_until is not null
                                   and b.hold_until <= now() + interval '24 hours'), '[]'::jsonb),
    'installments_due', coalesce((select jsonb_agg(jsonb_build_object(
                                           'booking_id', b.id, 'booking_no', b.booking_no, 'couple_names', b.couple_names,
                                           'status', b.status, 'status_label', public.wed_status_label(b.status),
                                           'installment_id', r.id, 'seq', r.seq, 'label', r.label, 'due_date', r.due_date,
                                           'amount', r.amount, 'amount_remaining', r.amount_remaining,
                                           'overdue', r.due_date < v_day)
                                         order by r.due_date, b.booking_no, r.seq)
                                    from public.wed_bookings as b
                                   cross join lateral public.wed_installment_rows(b.id) as r
                                   where b.status in ('hold', 'confirmed', 'in_production', 'delivered', 'postponed')
                                     and r.amount_remaining > 0.005 and r.due_date is not null
                                     and r.due_date <= v_day + 7 -- fix-26
                                     -- fix-26 งานเลื่อน: งวดที่รอวันงานใหม่ไม่ใช่งวดที่ต้องตามเก็บ (งวดที่ค้างก่อนเลื่อนยังอยู่)
                                     and not public.wed_due_deferred(b.status, b.postponed_at, b.first_session_date, -- fix-26
                                                                     r.due_date)), '[]'::jsonb), -- fix-26
    'deliverables_due', coalesce((select jsonb_agg(public.wed_deliverable_json(d.id)
                                                   || jsonb_build_object('booking_no', b.booking_no,
                                                                         'couple_names', b.couple_names,
                                                                         'booking_status', b.status)
                                                   order by d.due_date, b.booking_no, d.sort_order)
                                    from public.wed_deliverables as d
                                    join public.wed_bookings as b on b.id = d.booking_id
                                   where d.status <> 'delivered' and d.due_date is not null and d.due_date <= v_day + 7
                                     and b.status not in ('cancelled', 'completed')), '[]'::jsonb),
    'conflicts', public.wed_conflict_json(v_day, v_day + 30, true),
    'month', v_month);
end;
$$;

-- =========================================================================
-- 5) งานแบบเต็ม — คัดลอกจาก supabase-fix-11-wedding-source-detail.sql ทุกตัวอักษร + บรรทัด "fix-26" (กำไรของงานยกเลิก)
-- =========================================================================
-- งานแบบเต็ม (หน้ารายละเอียดงาน / ผลของทุกฟังก์ชันที่แก้งาน)
create or replace function public.wed_booking_json(p_booking_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  b public.wed_bookings%rowtype;
  c public.wed_customers%rowtype;
  v_mgr boolean := public.wed_manager();
  v_today date := public.pos_bkk_today();
  v_conf jsonb;
  v_sessions jsonb;
  v_crew_cost numeric;
  v_money jsonb;
  v_dated boolean;
  v_future boolean;
  v_dates date[];
  v_can jsonb;
  v_reasons jsonb;
  v_deliv_open integer;
  v_deliv_total integer;
  v_undated boolean;
begin
  select x.* into b from public.wed_bookings as x where x.id = p_booking_id;
  if not found then
    return null;
  end if;
  select x.* into c from public.wed_customers as x where x.id = b.customer_id;

  -- งานยกเลิก/เลื่อนงานไม่กันคิว → ไม่มีทีมชนคิวให้แก้ (คนอื่นก็ไม่เห็นงานนี้ชน) / สอบถามยังเตือนไว้ล่วงหน้า
  v_conf := case when b.status in ('cancelled', 'postponed') then '[]'::jsonb
                 else public.wed_conflicts(public.wed_session_rows(b.id), b.id, b.booking_no, b.couple_names) end;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', ss.id, 'session_type', ss.session_type, 'type_label', public.wed_type_label(ss.session_type),
           'title', ss.title, 'date', ss.date, 'start_time', public.wed_hhmm(ss.start_time),
           'end_time', public.wed_hhmm(ss.end_time), 'call_time', public.wed_hhmm(ss.call_time),
           'venue_name', ss.venue_name, 'venue_address', ss.venue_address, 'map_url', ss.map_url,
           'venue_contact', ss.venue_contact, 'dress_code', ss.dress_code, 'notes', ss.notes, 'run_sheet', ss.run_sheet,
           'status', ss.status, 'sort_order', ss.sort_order,
           'crew', public.wed_session_crew_json(ss.id, v_mgr),
           'conflicts', coalesce((select jsonb_agg(cf.elem) from jsonb_array_elements(v_conf) as cf(elem)
                                   where cf.elem ->> 'this_session_id' = ss.id::text), '[]'::jsonb))
           order by ss.sort_order, ss.date nulls last, ss.start_time nulls last, ss.id), '[]'::jsonb),
         coalesce(bool_or(ss.status <> 'cancelled' and ss.date is not null), false),
         coalesce(bool_or(ss.status = 'scheduled' and (ss.date is null or ss.date > v_today)), false),
         array_agg(ss.date) filter (where ss.status <> 'cancelled' and ss.date is not null),
         coalesce(bool_or(ss.status <> 'cancelled' and ss.date is null), false)
    into v_sessions, v_dated, v_future, v_dates, v_undated
    from public.wed_sessions as ss
   where ss.booking_id = b.id;

  select count(*), count(*) filter (where d.status <> 'delivered')
    into v_deliv_total, v_deliv_open
    from public.wed_deliverables as d where d.booking_id = b.id;

  v_money := jsonb_build_object(
    'package_price', b.package_price, 'addons_total', b.addons_total, 'travel_fee', b.travel_fee,
    'discount', b.discount, 'discount_note', b.discount_note,
    'pre_discount_total', b.package_price + b.addons_total + b.travel_fee,
    'base_total', b.base_total, 'charges_total', b.charges_total, 'grand_total', b.grand_total,
    'paid', b.paid, 'due', b.due, 'deposit_required', b.deposit_required, 'deposit_met', b.deposit_met,
    'deposit_due', greatest(b.deposit_required - b.paid, 0),
    'deposit_percent', b.deposit_percent, 'min_deposit', b.min_deposit, 'balance_due_days', b.balance_due_days,
    'balance_due_date', b.balance_due_date, 'balance_due_date_override', b.balance_due_date_override,
    -- มัดจำกำหนดเอง: deposit_source = 'manual' → หน้าจอ/เอกสารห้ามเขียนว่า "N% ของยอดงาน"
    'deposit_override', b.deposit_override,
    'deposit_source', case when b.deposit_override is null then 'auto' else 'manual' end);
  if v_mgr then
    -- ค่าตัวของคิวที่ไม่ยกเลิก + ค่าตัวที่จ่ายไปแล้ว (จ่ายแล้วเป็นต้นทุนจริงเสมอ แม้คิวถูกยกเลิกทีหลัง)
    select coalesce(sum(sc.fee), 0) into v_crew_cost
      from public.wed_session_crew as sc
      join public.wed_sessions as ss on ss.id = sc.session_id
     where ss.booking_id = b.id and (ss.status <> 'cancelled' or sc.fee_paid_on is not null);
    -- fix-26 งานยกเลิก: ไม่มีกำไรขั้นต้นของงาน (กฎเดียวกับการ์ดกำไรในหน้ารายงาน) → null = หน้าจอไม่แสดงบรรทัดกำไร
    v_money := v_money || jsonb_build_object('crew_cost_total', v_crew_cost,
                                             'profit', case when b.status = 'cancelled' then null -- fix-26
                                                            else b.base_total + b.charges_total - v_crew_cost end); -- fix-26
  end if;

  v_can := jsonb_build_object(
    'can_edit', b.status in ('inquiry', 'hold', 'confirmed', 'postponed', 'in_production'),
    'can_hold', b.status = 'inquiry' and v_dated and not v_undated,
    'can_extend_hold', b.status = 'hold',
    'can_release', b.status = 'hold',
    'can_confirm', b.status in ('inquiry', 'hold') and v_dated and not v_undated,
    'can_mark_shot', b.status = 'confirmed',
    'can_mark_delivered', b.status = 'in_production',
    'can_complete', b.status = 'delivered' and abs(b.due) < 0.005,
    'can_reopen', b.status = 'completed' and v_mgr,
    'can_postpone', b.status in ('hold', 'confirmed'),
    'can_resume', b.status = 'postponed',
    'can_cancel', b.status in ('inquiry', 'hold', 'confirmed', 'postponed')
                  or (b.status in ('in_production', 'delivered') and v_mgr),
    'can_pay', b.status <> 'cancelled' and b.due > 0.005,
    'can_refund', b.paid > 0.005 and b.status <> 'completed',
    'can_add_charge', public.wed_charges_open(b.status, b.status_before_postpone),
    'can_set_installments', b.status not in ('cancelled', 'completed'),
    'can_edit_deliverables', b.status <> 'cancelled',
    'can_set_followup', b.status <> 'cancelled');

  v_reasons := jsonb_build_object(
    'hold', case when b.status <> 'inquiry' then 'ล็อกคิวได้เฉพาะงานที่ยังเป็น "สอบถาม"'
                 when not v_dated then 'ต้องมีคิวงานที่ระบุวันที่อย่างน้อย 1 คิวก่อน'
                 when v_undated then 'กรุณาระบุวันที่ของทุกคิวงานก่อน (หรือยกเลิกคิวที่ยังไม่มีวัน)' end,
    'confirm', case when b.status not in ('inquiry', 'hold') then 'ยืนยันได้เฉพาะงานที่สอบถามหรือล็อกคิวอยู่'
                    when not v_dated then 'ต้องมีคิวงานที่ระบุวันที่อย่างน้อย 1 คิวก่อน'
                    when v_undated then 'กรุณาระบุวันที่ของทุกคิวงานก่อน (หรือยกเลิกคิวที่ยังไม่มีวัน)' end,
    'confirm_warning', case when b.status in ('inquiry', 'hold') and not b.deposit_met
                            then 'ยังไม่ได้รับมัดจำครบ (ขาด ' || public.wed_baht(greatest(b.deposit_required - b.paid, 0))
                                 || ') — ยืนยันได้ด้วยการกดยืนยันแบบบังคับ' end,
    'mark_shot', case when b.status <> 'confirmed' then 'บันทึกถ่ายเสร็จได้เฉพาะงานที่ยืนยันแล้ว' end,
    'mark_shot_warning', case when b.status = 'confirmed' and v_future
                              then 'ยังมีคิวงานที่ยังไม่ถึงวัน (หรือยังไม่ระบุวัน) — ต้องกดยืนยันแบบบังคับ' end,
    'mark_delivered', case when b.status <> 'in_production' then 'บันทึกส่งงานได้เฉพาะงานที่ถ่ายเสร็จแล้ว' end,
    'complete', case when b.status not in ('delivered', 'in_production') then 'ปิดงานได้หลังส่งงานแล้วเท่านั้น'
                     when b.due > 0.005 then 'ยังค้างชำระ ' || public.wed_baht(b.due)
                     when b.due < -0.005 then 'รับเงินเกิน ' || public.wed_baht(-b.due) || ' ต้องคืนเงินก่อน' end,
    'complete_warning', case when b.status = 'in_production'
                             then 'ยังไม่ได้บันทึกส่งงาน (ค้าง ' || v_deliv_open || ' รายการ) — ต้องกดยืนยันแบบบังคับ' end,
    'cancel', case when b.status = 'cancelled' then 'งานนี้ยกเลิกแล้ว'
                   when b.status = 'completed' then 'งานที่ปิดแล้วยกเลิกไม่ได้'
                   when b.status in ('in_production', 'delivered') and not v_mgr
                     then 'งานที่ถ่ายแล้วยกเลิกได้เฉพาะผู้จัดการ' end,
    'pay', case when b.status = 'cancelled' then 'งานที่ยกเลิกรับชำระไม่ได้ (บันทึกคืนเงินได้)'
                when b.due <= 0.005 then 'ไม่มียอดค้างชำระ' end,
    'refund', case when b.status = 'completed' then 'งานที่ปิดแล้วคืนเงินไม่ได้ (เปิดงานใหม่ก่อน)'
                   when b.paid <= 0.005 then 'ยังไม่มีเงินที่ชำระไว้ให้คืน' end,
    'add_charge', case when not public.wed_charges_open(b.status, b.status_before_postpone)
                       then 'เพิ่มค่าใช้จ่ายได้ตั้งแต่ยืนยันงานจนถึงส่งงาน (รวมงานที่ยืนยันแล้วถูกเลื่อน)' end);

  return public.wed_booking_mini(b.id)
    || jsonb_build_object(
      'status_before_postpone', b.status_before_postpone,
      'source_detail', b.source_detail,
      'public_token', b.public_token,
      'public_url_path', '/wedding-status/' || b.public_token,
      'customer', jsonb_build_object('id', c.id, 'name', c.name, 'partner_name', c.partner_name, 'phone', c.phone,
                                     'phone2', c.phone2, 'line_id', c.line_id, 'instagram', c.instagram,
                                     'facebook', c.facebook, 'email', c.email, 'address', c.address,
                                     'source', c.source, 'source_label', public.wed_source_label(c.source), 'note', c.note),
      'package', jsonb_build_object('id', b.package_id, 'name', b.package_name, 'price', b.package_price,
                                    'hours', b.package_hours, 'description', b.package_description),
      'deliverables_plan', b.deliverables_plan,
      'addons', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'addon_id', a.addon_id, 'name', a.name,
                                                              'unit', a.unit, 'qty', a.qty, 'unit_price', a.unit_price,
                                                              'amount', a.amount, 'sort_order', a.sort_order)
                                           order by a.sort_order, a.id)
                            from public.wed_booking_addons as a where a.booking_id = b.id), '[]'::jsonb),
      'travel_fee', b.travel_fee, 'discount', b.discount, 'discount_note', b.discount_note,
      'sessions', v_sessions,
      'crew_conflicts', v_conf,
      'capacity_warnings', case when public.wed_counting(b.status)
                                then public.wed_capacity_check(b.id, v_dates) else '[]'::jsonb end,
      'money', v_money,
      'installments', public.wed_installments_json(b.id),
      'installments_custom', b.installments_custom,
      'next_due', public.wed_next_due_json(b.id))
    || jsonb_build_object(
      'charges', coalesce((select jsonb_agg(jsonb_build_object(
                                   'id', ch.id, 'kind', ch.kind, 'kind_label', public.wed_charge_label(ch.kind),
                                   'description', ch.description, 'amount', ch.amount, 'voided_at', ch.voided_at,
                                   'void_reason', ch.void_reason, 'created_by_name', ch.created_by_name,
                                   'created_at', ch.created_at) order by ch.created_at, ch.id)
                             from public.wed_charges as ch where ch.booking_id = b.id), '[]'::jsonb),
      'payments', coalesce((select jsonb_agg(public.wed_payment_json(p.id) - 'booking_id' - 'booking_no' - 'couple_names'
                                             order by p.created_at, p.id)
                              from public.wed_payments as p where p.booking_id = b.id), '[]'::jsonb),
      'deliverables', coalesce((select jsonb_agg(public.wed_deliverable_json(d.id) order by d.sort_order, d.due_date nulls last, d.id)
                                  from public.wed_deliverables as d where d.booking_id = b.id), '[]'::jsonb),
      'deliverables_summary', jsonb_build_object('total', v_deliv_total, 'open', v_deliv_open,
                                                 'delivered', v_deliv_total - v_deliv_open),
      'logs', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'action', z.action, 'detail', z.detail,
                                                            'actor_name', z.actor_name, 'created_at', z.created_at)
                                         order by z.id desc)
                          from (select lg.* from public.wed_logs as lg where lg.booking_id = b.id
                                 order by lg.id desc limit 200) as z), '[]'::jsonb),
      'coordinator_name', b.coordinator_name, 'coordinator_phone', b.coordinator_phone, 'mood_link', b.mood_link,
      'customer_note', b.customer_note, 'note', b.note, 'cancel_reason', b.cancel_reason,
      'postpone_reason', b.postpone_reason,
      'actions', v_can || jsonb_build_object('block_reasons', v_reasons),
      'created_by_name', b.created_by_name, 'confirmed_at', b.confirmed_at, 'shot_at', b.shot_at,
      'delivered_at', b.delivered_at, 'completed_at', b.completed_at, 'cancelled_at', b.cancelled_at,
      'postponed_at', b.postponed_at);
end;
$$;

-- =========================================================================
-- 6) ส่งออกงาน CSV — คัดลอกจาก supabase-fix-07-wedding.sql ทุกตัวอักษร + บรรทัด "fix-26" (กำไรของงานยกเลิก)
-- =========================================================================
create or replace function public.wed_export_bookings(p_from date, p_to date,
                                                      p_offset integer default null, p_limit integer default null)
returns table (
  booking_no text, status text, status_label text, source text, source_label text, created_at timestamptz,
  customer_name text, customer_phone text, couple_names text, first_session_date date, last_session_date date,
  sessions_count integer, sessions text, package_name text, package_price numeric, addons text, addons_total numeric,
  travel_fee numeric, discount numeric, base_total numeric, charges_total numeric, grand_total numeric, paid numeric,
  due numeric, deposit_required numeric, crew_cost_total numeric, profit numeric, cancel_reason text, note text,
  created_by_name text
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  perform public.wed_require(true);
  perform public.pos_check_range(p_from, p_to);
  perform public.pos_check_page(p_offset, p_limit);
  return query
    with pagerows as (
      select b.*
        from public.wed_bookings as b
       where b.first_session_date between p_from and p_to
       order by b.first_session_date, b.booking_no, b.id
      offset coalesce(p_offset, 0)
       limit p_limit
    ), cost as (
      select pr.id, coalesce((select sum(sc.fee) from public.wed_session_crew as sc
                                join public.wed_sessions as ss on ss.id = sc.session_id
                               where ss.booking_id = pr.id
                                 and (ss.status <> 'cancelled' or sc.fee_paid_on is not null)), 0) as v
        from pagerows as pr
    )
    select pr.booking_no::text, pr.status::text, public.wed_status_label(pr.status), pr.source::text,
           public.wed_source_label(pr.source), pr.created_at, c.name::text, c.phone::text, pr.couple_names::text,
           pr.first_session_date, pr.last_session_date,
           (select count(*)::integer from public.wed_sessions as ss where ss.booking_id = pr.id and ss.status <> 'cancelled'),
           (select string_agg(public.wed_thai_date(ss.date) || ' ' || public.wed_type_label(ss.session_type)
                              || coalesce(' ' || public.wed_hhmm(ss.start_time), '')
                              || coalesce(' @ ' || ss.venue_name, ''), '; ' order by ss.sort_order, ss.date, ss.id)
              from public.wed_sessions as ss where ss.booking_id = pr.id and ss.status <> 'cancelled'),
           pr.package_name::text, pr.package_price::numeric,
           -- จำนวนทศนิยม (เช่น 1.5 ชม.) แสดงตามจริง ตัดศูนย์ท้าย ('#' ไม่ใช่รูปแบบทศนิยมของ to_char — เคยปัดเป็นจำนวนเต็ม)
           (select string_agg(a.name || ' x' || rtrim(to_char(a.qty, 'FM9999990.99'), '.'), '; ' order by a.sort_order, a.id)
              from public.wed_booking_addons as a where a.booking_id = pr.id),
           pr.addons_total::numeric, pr.travel_fee::numeric, pr.discount::numeric, pr.base_total::numeric,
           pr.charges_total::numeric, pr.grand_total::numeric, pr.paid::numeric, pr.due::numeric,
           pr.deposit_required::numeric, co.v::numeric, -- fix-26
           -- fix-26 งานยกเลิก: ช่องกำไรขั้นต้นว่าง (รวมคอลัมน์ใน Excel แล้วไม่นับยอดเต็มของงานที่ไม่ได้จัด)
           (case when pr.status = 'cancelled' then null else pr.base_total + pr.charges_total - co.v end)::numeric, -- fix-26
           pr.cancel_reason::text, pr.note::text, pr.created_by_name::text
      from pagerows as pr
      join public.wed_customers as c on c.id = pr.customer_id
      join cost as co on co.id = pr.id
     order by pr.first_session_date, pr.booking_no, pr.id;
end;
$$;

-- =========================================================================
-- 7) สิทธิ์เรียกใช้ — เหมือน fix-07/fix-11: ตัวช่วย = ไม่มีใครเรียกตรงได้ / ภาพรวมวันนี้ + ส่งออก = ผู้ใช้ที่ล็อกอิน (ตรวจสิทธิ์ข้างใน)
--    (create or replace คงสิทธิ์เดิมไว้อยู่แล้ว — ระบุซ้ำให้ชัด และให้ฟังก์ชันใหม่ไม่ได้สิทธิ์อัตโนมัติของ Supabase)
-- =========================================================================
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.wed_due_deferred(text, timestamptz, date, date)',
    'public.wed_installment_rows(uuid)',
    'public.wed_next_due_json(uuid)',
    'public.wed_booking_json(uuid)'
  ]
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;

  foreach f in array array[
    'public.wed_today(date)',
    'public.wed_export_bookings(date, date, integer, integer)'
  ]
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$$;

-- ให้ API (PostgREST) โหลดโครงสร้างใหม่ทันที
notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตารางตรวจผล (อ่านอย่างเดียว ไม่แก้ข้อมูล รันซ้ำได้) — ทุกแถวต้องขึ้น "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'ตัวช่วยงวดที่รอวันงานใหม่ (wed_due_deferred): งานเลื่อน + ครบกำหนดตั้งแต่วันที่เลื่อนหรือวันงานเดิม (วันไหนก่อน) = รอ / ก่อนหน้านั้น หรือไม่ใช่งานเลื่อน = ไม่รอ',
        (select case when public.wed_due_deferred('postponed', now(), null, public.pos_bkk_today())
                      and public.wed_due_deferred('postponed', now(), null, public.pos_bkk_today() + 30)
                      and not public.wed_due_deferred('postponed', now(), null, public.pos_bkk_today() - 1)
                      and not public.wed_due_deferred('postponed', now(), public.pos_bkk_today() + 10, public.pos_bkk_today() - 1)
                      and public.wed_due_deferred('postponed', now(), public.pos_bkk_today() - 3, public.pos_bkk_today() - 3)
                      and not public.wed_due_deferred('postponed', now(), public.pos_bkk_today() - 3, public.pos_bkk_today() - 4)
                      and not public.wed_due_deferred('confirmed', now(), public.pos_bkk_today() - 3, public.pos_bkk_today() + 30)
                      and not public.wed_due_deferred('postponed', null, public.pos_bkk_today() - 3, public.pos_bkk_today())
                      and not public.wed_due_deferred('postponed', now(), public.pos_bkk_today() - 3, null)
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end)),
    (2, 'งวดชำระ / งวดถัดไป / ภาพรวมวันนี้ ไม่นับงวดที่รอวันงานใหม่ของงานที่เลื่อนเป็นเลยกำหนด',
        (select case when count(*) filter (where p.prosrc like '%wed_due_deferred(%postponed_at, b.first_session_date,%'
                                             and p.prosrc like '%fix-26%') = 3
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p
          where p.oid in ('public.wed_installment_rows(uuid)'::regprocedure,
                          'public.wed_next_due_json(uuid)'::regprocedure,
                          'public.wed_today(date)'::regprocedure))),
    (3, 'งานยกเลิกไม่มีกำไรขั้นต้น (หน้ารายละเอียดงาน + ส่งออกงาน CSV) ; งานแบบเต็มยังส่งชื่อช่องทางติดต่อ (fix-11)',
        (select case when count(*) filter (where p.prosrc like '%fix-26%' and p.prosrc like '%''cancelled'' then null%') = 2
                      and count(*) filter (where p.proname = 'wed_booking_json'
                                             and p.prosrc like '%''source_detail'', b.source_detail,%') = 1
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p
          where p.oid in ('public.wed_booking_json(uuid)'::regprocedure,
                          'public.wed_export_bookings(date, date, integer, integer)'::regprocedure))),
    (4, 'ทั้ง 6 ฟังก์ชันเป็น security definer + search_path = public',
        (select case when count(*) filter (where p.prosecdef and p.proconfig @> array['search_path=public']) = 6
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in ('public.wed_due_deferred(text, timestamptz, date, date)'::regprocedure,
                          'public.wed_installment_rows(uuid)'::regprocedure,
                          'public.wed_next_due_json(uuid)'::regprocedure,
                          'public.wed_today(date)'::regprocedure,
                          'public.wed_booking_json(uuid)'::regprocedure,
                          'public.wed_export_bookings(date, date, integer, integer)'::regprocedure))),
    (5, 'ลูกค้า/คนนอก (anon) เรียกทั้ง 6 ฟังก์ชันไม่ได้ · ผู้ล็อกอินเรียกภาพรวมวันนี้/ส่งออกได้ · ตัวช่วยเรียกตรงไม่ได้',
        (select case when count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0 and count(*) = 6
                      and has_function_privilege('authenticated', 'public.wed_today(date)'::regprocedure, 'EXECUTE')
                      and has_function_privilege('authenticated', 'public.wed_export_bookings(date, date, integer, integer)'::regprocedure, 'EXECUTE')
                      and count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 2
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in ('public.wed_due_deferred(text, timestamptz, date, date)'::regprocedure,
                          'public.wed_installment_rows(uuid)'::regprocedure,
                          'public.wed_next_due_json(uuid)'::regprocedure,
                          'public.wed_today(date)'::regprocedure,
                          'public.wed_booking_json(uuid)'::regprocedure,
                          'public.wed_export_bookings(date, date, integer, integer)'::regprocedure)))
  ) as x(ord, item, value)
 order by x.ord;
