-- =========================================================================
-- supabase-fix-30-wedding2.sql — ร้าน b.oncloud: กันปีผิดในวันครบกำหนด/กำหนดส่ง + รายละเอียดแพ็กเกจในหน้าติดตามงาน
--                                + ลำดับกระดานงานตัดต่อ (ส่งแล้ว = ส่งล่าสุดก่อน)
--
-- ผลตรวจบัคทั้งแอป รอบ 3 (12/12/2569) (บอสสั่ง "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
--
-- ปัญหา
--   1) วันครบกำหนดงวด (แก้งวดชำระ) และกำหนดส่งงาน (รายการส่งงาน) รับปีอะไรก็ได้
--      พนักงานพิมพ์ปี พ.ศ. ลงช่องวันที่ (2569-12-11) → หน้าติดตามงานของลูกค้า/เอกสารขึ้น "ชำระภายใน 11/12/3112"
--      และงวดนั้นไม่มีวันเลยกำหนด (ตัวเลขเลยกำหนด/การตามเงินไม่ทำงาน) — ขณะที่วันที่ของคิวงาน/วันรับเงินกันไว้แล้ว
--   2) หน้าติดตามงานของลูกค้าไม่มีรายละเอียดแพ็กเกจ (fix-10 ใส่ให้แล้วและเอกสารพิมพ์ให้แล้ว) — ลูกค้าเห็นแค่ชื่อแพ็กเกจ + ชั่วโมง
--   3) กระดานงานตัดต่อ แท็บ "ส่งแล้ว" เรียงกำหนดส่งเก่าสุดก่อน → งานที่เพิ่งส่งเมื่อวานถูกดันไปหลังปุ่ม "แสดงเพิ่ม"
--      แท็บ "ทั้งหมด" ตัดที่ 1,000 รายการตามกำหนดส่งเก่าสุด → เมื่อร้านมีรายการเกิน 1,000 งานที่ยังไม่ส่งหลุดจากหน้าจอ
--
-- ไฟล์นี้ทำอะไร (แก้เฉพาะฟังก์ชัน — ไม่แก้ตาราง ไม่เพิ่ม/แก้/ลบข้อมูลแถวไหนเลย)
--   - wed_set_installments (แก้งวดชำระ) คัดลอกจาก supabase-fix-07-wedding.sql ทุกตัวอักษร + บรรทัด "fix-30":
--       วันครบกำหนดต้องอยู่ในช่วง 2 ปีย้อนหลัง – 4 ปีล่วงหน้า (ตามเวลาไทย)
--       วันที่มีอยู่แล้ว (งวดเดิมของงานนั้น หรือวันชำระยอดคงเหลือ) ไม่ตรวจ → แผนงวดเดิมบันทึกซ้ำได้เหมือนเดิม
--   - wed_save_deliverable (เพิ่ม/แก้รายการส่งงาน) คัดลอกจาก fix-07 + บรรทัด "fix-30":
--       กำหนดส่งที่เปลี่ยนต้องอยู่ในช่วงเดียวกัน (วันเดิมของรายการไม่ตรวจ ; รายการที่สร้างจากแพ็กเกจตอนยืนยันงานไม่เกี่ยว)
--   - wed_public_booking (หน้าติดตามงานของลูกค้า) คัดลอกจาก fix-07 + บรรทัด "fix-30": ส่ง package_description เพิ่ม
--       (ข้อความเดียวกับที่พิมพ์ในใบยืนยันการจอง/สัญญาที่ให้ลูกค้าอยู่แล้ว — คีย์อื่นเหมือนเดิมทุกคีย์)
--   - wed_deliverables_board (กระดานงานตัดต่อ) คัดลอกจาก fix-07 + บรรทัด "fix-30":
--       รายการที่ยังไม่ส่งขึ้นก่อน เรียงกำหนดส่งใกล้สุดก่อน (แท็บ "ยังไม่ส่ง"/"เลยกำหนด" ได้ลำดับเดิมทุกแถว)
--       แล้วตามด้วยที่ส่งแล้ว เรียงส่งล่าสุดก่อน — เพดาน 1,000 รายการจึงตัดงานเก่าที่ส่งแล้วทิ้งก่อน
--   ชื่อพารามิเตอร์/ผลลัพธ์/security definer/search_path/สิทธิ์เรียกใช้ เหมือนเดิมทุกตัว
--
-- แอปรุ่นใหม่ใช้ได้ทั้งก่อนและหลังรันไฟล์นี้ (ยังไม่รัน = หน้าจอกันปีผิดให้แล้ว แต่ฐานข้อมูลยังไม่กัน ;
--   หน้าติดตามงานยังไม่มีรายละเอียดแพ็กเกจ ; กระดานเรียงในเครื่องให้แล้วแต่เพดาน 1,000 รายการยังตัดแบบเดิม — ไม่พัง)
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-07-wedding.sql มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--     ไม่ต้องรันไฟล์อื่นของ b.oncloud ก่อน (ฟังก์ชันที่เรียกต่อใช้ตัวล่าสุดที่มีอยู่เสมอ) — รันหลัง fix-26 ตามลำดับเลขไฟล์ได้เลย
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน fix-07 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย
--     (fix-07 เขียนฟังก์ชันกลับเป็นแบบเดิม — ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม")
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-07 ระบบ b.oncloud รุ่นล่าสุด)
-- =========================================================================
do $$
begin
  if to_regclass('public.wed_bookings') is null or to_regclass('public.wed_installments') is null
     or to_regclass('public.wed_deliverables') is null or to_regclass('public.wed_settings') is null then
    raise exception 'ต้องรัน supabase-fix-07-wedding.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if not exists (select 1 from pg_attribute as a
                  where a.attrelid = 'public.wed_bookings'::regclass and a.attname = 'package_description' and not a.attisdropped)
     or not exists (select 1 from pg_attribute as a
                     where a.attrelid = 'public.wed_bookings'::regclass and a.attname = 'balance_due_date' and not a.attisdropped)
     or not exists (select 1 from pg_attribute as a
                     where a.attrelid = 'public.wed_deliverables'::regclass and a.attname = 'delivered_at' and not a.attisdropped)
     or to_regprocedure('public.pos_bkk_today()') is null
     or to_regprocedure('public.wed_require(boolean)') is null
     or to_regprocedure('public.wed_lock_booking(uuid)') is null
     or to_regprocedure('public.wed_recalc(uuid)') is null
     or to_regprocedure('public.wed_write_plan(uuid, jsonb)') is null
     or to_regprocedure('public.wed_json_date(jsonb, text)') is null
     or to_regprocedure('public.wed_booking_json(uuid)') is null
     or to_regprocedure('public.wed_deliverable_json(uuid)') is null
     or to_regprocedure('public.wed_sync_delivered(uuid, boolean)') is null
     or to_regprocedure('public.wed_installment_rows(uuid)') is null
     or to_regprocedure('public.wed_next_due_json(uuid)') is null
     or to_regprocedure('public.wed_expire_holds()') is null
     or to_regprocedure('public.wed_set_installments(uuid, jsonb)') is null
     or to_regprocedure('public.wed_save_deliverable(uuid, jsonb)') is null
     or to_regprocedure('public.wed_deliverables_board(text, date, date)') is null
     or to_regprocedure('public.wed_public_booking(text)') is null then
    raise exception 'ต้องรัน supabase-fix-07-wedding.sql (รุ่นล่าสุด) ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) แก้งวดชำระ — คัดลอกจาก supabase-fix-07-wedding.sql ทุกตัวอักษร + บรรทัด "fix-30" (กันปีผิดในวันครบกำหนด)
-- =========================================================================
-- ตั้งงวดชำระเอง p_items = [{label, due_date, amount}] (1..12 งวด) — ยอดรวมทุกงวดต้องเท่ากับยอดสุทธิพอดี
create or replace function public.wed_set_installments(p_booking_id uuid, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.wed_bookings;
  v_elem jsonb;
  v_idx integer := 0;
  v_plan jsonb := '[]'::jsonb;
  v_label text;
  v_amount numeric;
  v_sum numeric := 0;
  v_due date;                                    -- fix-30
  v_today date := public.pos_bkk_today();        -- fix-30
begin
  perform public.wed_require(false);
  b := public.wed_lock_booking(p_booking_id);
  if b.status in ('cancelled', 'completed') then
    raise exception 'แก้งวดชำระของงานสถานะ "%" ไม่ได้', public.wed_status_label(b.status);
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'ข้อมูลงวดชำระไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
  end if;
  if jsonb_array_length(p_items) > 12 then
    raise exception 'แบ่งชำระได้ไม่เกิน 12 งวด';
  end if;
  perform public.wed_recalc(b.id);
  select x.* into b from public.wed_bookings as x where x.id = b.id;
  for v_elem in select e.elem from jsonb_array_elements(p_items) as e(elem)
  loop
    v_idx := v_idx + 1;
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'ข้อมูลงวดชำระไม่ถูกต้อง';
    end if;
    v_label := coalesce(public.wed_json_text(v_elem -> 'label', 'ชื่องวด', 60), 'งวดที่ ' || v_idx);
    v_amount := public.wed_json_money(v_elem -> 'amount', 'ยอดงวดที่ ' || v_idx, false);
    if v_amount is null then
      raise exception 'กรุณาใส่ยอดงวดที่ %', v_idx;
    end if;
    v_sum := v_sum + v_amount;
    v_due := public.wed_json_date(v_elem -> 'due_date', 'วันครบกำหนดงวดที่ ' || v_idx);                 -- fix-30
    -- fix-30 (12/12/2569) กันพิมพ์ปีผิด (เช่น ปี พ.ศ. 2569 → ลูกค้าเห็น "ชำระภายใน 11/12/3112" และงวดไม่มีวันเลยกำหนด):
    -- fix-30   ย้อนหลังไม่เกิน 2 ปี / ล่วงหน้าไม่เกิน 4 ปี ; วันที่มีอยู่แล้ว (งวดเดิมของงานนี้ / วันชำระยอดคงเหลือ) ไม่ตรวจ
    if v_due is not null and (v_due < v_today - 730 or v_due > v_today + 1500)                        -- fix-30
       and v_due is distinct from b.balance_due_date                                                    -- fix-30
       and not exists (select 1 from public.wed_installments as i                                       -- fix-30
                        where i.booking_id = b.id and i.due_date = v_due) then                          -- fix-30
      if v_due < v_today then                                                                           -- fix-30
        raise exception 'วันครบกำหนดงวดที่ % ย้อนหลังได้ไม่เกิน 2 ปี — ตรวจปีที่กรอก (ใช้ปี ค.ศ. ไม่ใช่ พ.ศ.)', v_idx;  -- fix-30
      end if;                                                                                           -- fix-30
      raise exception 'วันครบกำหนดงวดที่ % ล่วงหน้าได้ไม่เกิน 4 ปี — ตรวจปีที่กรอก (ใช้ปี ค.ศ. ไม่ใช่ พ.ศ.)', v_idx;    -- fix-30
    end if;                                                                                             -- fix-30
    v_plan := v_plan || jsonb_build_array(jsonb_build_object(
      'seq', v_idx, 'label', v_label, 'due_date', v_due,                                                -- fix-30
      'amount', v_amount));
  end loop;
  if abs(v_sum - b.grand_total) > 0.005 then
    raise exception 'ยอดรวมงวดต้องเท่ากับยอดสุทธิ % (ตอนนี้รวมได้ %)', public.wed_baht(b.grand_total), public.wed_baht(v_sum);
  end if;
  perform public.wed_write_plan(b.id, v_plan);
  update public.wed_bookings as x set installments_custom = true where x.id = b.id;
  perform public.wed_log(b.id, 'installments_set', jsonb_build_object('count', v_idx, 'total', v_sum));
  return public.wed_booking_json(b.id);
end;
$$;

-- =========================================================================
-- 2) เพิ่ม/แก้รายการส่งงาน — คัดลอกจาก fix-07 ทุกตัวอักษร + บรรทัด "fix-30" (กันปีผิดในกำหนดส่ง)
-- =========================================================================
-- p_item = {id? (แก้) | client_id? (สร้าง — ส่งซ้ำไม่เกิดซ้ำ), name, qty, unit, due_date, status, link_url, note,
--           editor_crew_id, sort_order} — คีย์ที่ไม่ส่งมา = คงค่าเดิม (แก้)
--   "ส่งแล้ว" ต้องมีลิงก์ส่งงานหรือหมายเหตุ (เช่น ส่งทางไดรฟ์ของลูกค้า) / ทุกรายการส่งแล้ว → งานเป็น "ส่งงานแล้ว" เอง
--   คืน JSON งานแบบเต็ม + deliverable (รายการที่บันทึก) + already_saved
create or replace function public.wed_save_deliverable(p_booking_id uuid, p_item jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.wed_bookings;
  d public.wed_deliverables%rowtype;
  v_id uuid;
  v_client uuid;
  v_found record;
  v_new boolean;
  v_old_status text;
  v_text text;
  v_editor uuid;
  v_due date;                                    -- fix-30
  v_today date := public.pos_bkk_today();        -- fix-30
begin
  perform public.wed_require(false);
  b := public.wed_lock_booking(p_booking_id);
  if p_item is null or jsonb_typeof(p_item) <> 'object' then
    raise exception 'ข้อมูลงานที่ส่งไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
  end if;
  v_id := public.product_json_uuid(p_item -> 'id', 'งานที่ส่ง');
  v_client := public.product_json_uuid(p_item -> 'client_id', 'รหัสคำขอ');
  v_new := v_id is null;
  if v_new and v_client is not null then
    select x.id, x.booking_id into v_found from public.wed_deliverables as x where x.client_id = v_client;
    if found then
      if v_found.booking_id <> b.id then
        raise exception 'รหัสคำขอนี้ถูกใช้กับงานอื่นแล้ว กรุณาโหลดหน้าใหม่';
      end if;
      return public.wed_booking_json(b.id)
             || jsonb_build_object('deliverable', public.wed_deliverable_json(v_found.id), 'already_saved', true);
    end if;
  end if;
  if b.status = 'cancelled' then
    raise exception 'งานนี้ยกเลิกแล้ว แก้รายการส่งงานไม่ได้';
  end if;
  if v_new then
    d.qty := 1;
    d.status := 'pending';
    d.sort_order := coalesce((select max(x.sort_order) from public.wed_deliverables as x where x.booking_id = b.id), 0) + 1;
  else
    select x.* into d from public.wed_deliverables as x where x.id = v_id and x.booking_id = b.id for update;
    if not found then
      raise exception 'ไม่พบรายการส่งงานนี้ (อาจถูกลบไปแล้ว) กรุณาโหลดหน้าใหม่';
    end if;
  end if;
  v_old_status := d.status;

  if v_new or p_item ? 'name' then
    d.name := public.wed_json_text(p_item -> 'name', 'ชื่องานที่ส่ง', 120);
    if d.name is null then
      raise exception 'กรุณาใส่ชื่องานที่ส่ง';
    end if;
  end if;
  if p_item ? 'qty' then d.qty := coalesce(public.wed_json_int(p_item -> 'qty', 'จำนวน', 1, 100000), 1); end if;
  if v_new or p_item ? 'unit' then d.unit := public.wed_json_text(p_item -> 'unit', 'หน่วย', 30); end if;
  if v_new or p_item ? 'due_date' then                                                          -- fix-30
    v_due := public.wed_json_date(p_item -> 'due_date', 'กำหนดส่ง');                            -- fix-30
    -- fix-30 (12/12/2569) กันพิมพ์ปีผิด: กำหนดส่งที่เปลี่ยน ย้อนหลังไม่เกิน 2 ปี / ล่วงหน้าไม่เกิน 4 ปี (วันเดิมของรายการไม่ตรวจ)
    if v_due is not null and v_due is distinct from d.due_date then                             -- fix-30
      if v_due < v_today - 730 then                                                              -- fix-30
        raise exception 'กำหนดส่งย้อนหลังได้ไม่เกิน 2 ปี — ตรวจปีที่กรอก (ใช้ปี ค.ศ. ไม่ใช่ พ.ศ.)';  -- fix-30
      end if;                                                                                    -- fix-30
      if v_due > v_today + 1500 then                                                             -- fix-30
        raise exception 'กำหนดส่งล่วงหน้าได้ไม่เกิน 4 ปี — ตรวจปีที่กรอก (ใช้ปี ค.ศ. ไม่ใช่ พ.ศ.)';  -- fix-30
      end if;                                                                                    -- fix-30
    end if;                                                                                      -- fix-30
    d.due_date := v_due;                                                                         -- fix-30
  end if;                                                                                        -- fix-30
  if p_item ? 'status' then
    v_text := coalesce(public.wed_json_text(p_item -> 'status', 'สถานะงานที่ส่ง', 20), 'pending');
    if v_text not in ('pending', 'editing', 'review', 'delivered') then
      raise exception 'สถานะงานที่ส่งไม่ถูกต้อง';
    end if;
    d.status := v_text;
  end if;
  if v_new or p_item ? 'link_url' then d.link_url := public.wed_json_url(p_item -> 'link_url', 'ลิงก์ส่งงาน', 1000); end if;
  if v_new or p_item ? 'note' then d.note := public.wed_json_longtext(p_item -> 'note', 'หมายเหตุงานที่ส่ง', 1000); end if;
  if v_new or p_item ? 'editor_crew_id' then
    v_editor := public.product_json_uuid(p_item -> 'editor_crew_id', 'ผู้ตัดต่อ');
    if v_editor is not null and not exists (select 1 from public.wed_crew as c where c.id = v_editor) then
      raise exception 'ไม่พบผู้ตัดต่อที่เลือก กรุณาโหลดหน้าใหม่';
    end if;
    d.editor_crew_id := v_editor;
  end if;
  if p_item ? 'sort_order' then
    d.sort_order := coalesce(public.wed_json_int(p_item -> 'sort_order', 'ลำดับ', -100000, 100000), 0);
  end if;
  if d.status = 'delivered' and d.link_url is null and d.note is null then
    raise exception 'บันทึก "ส่งแล้ว" ต้องใส่ลิงก์ส่งงาน หรือหมายเหตุวิธีส่งงาน';
  end if;
  if d.status = 'delivered' and v_old_status is distinct from 'delivered' then
    d.delivered_at := now();
  elsif d.status <> 'delivered' then
    d.delivered_at := null;
  end if;

  begin
    if v_new then
      insert into public.wed_deliverables as x
        (client_id, booking_id, name, qty, unit, due_date, status, link_url, note, editor_crew_id, delivered_at, sort_order)
      values
        (v_client, b.id, d.name, d.qty, d.unit, d.due_date, d.status, d.link_url, d.note, d.editor_crew_id, d.delivered_at,
         d.sort_order)
      returning x.id into v_id;
    else
      update public.wed_deliverables as x
         set name = d.name, qty = d.qty, unit = d.unit, due_date = d.due_date, status = d.status, link_url = d.link_url,
             note = d.note, editor_crew_id = d.editor_crew_id, delivered_at = d.delivered_at, sort_order = d.sort_order
       where x.id = v_id;
    end if;
  exception when unique_violation then
    raise exception 'รายการนี้กำลังบันทึกจากอีกเครื่อง กรุณาโหลดหน้าใหม่';
  end;
  perform public.wed_log(b.id, case when v_new then 'deliverable_add' else 'deliverable_update' end,
    jsonb_build_object('deliverable_id', v_id, 'name', d.name, 'status', jsonb_build_array(v_old_status, d.status),
                       'link_url', d.link_url));
  -- มีงานต้องส่งเพิ่ม (รายการกลับเป็นยังไม่ส่ง หรือเพิ่มรายการใหม่ที่ยังไม่ส่ง) → งานที่ "ส่งงานแล้ว" กลับเป็นรอส่งงาน
  perform public.wed_sync_delivered(b.id, (v_new or v_old_status = 'delivered') and d.status <> 'delivered');
  return public.wed_booking_json(b.id)
         || jsonb_build_object('deliverable', public.wed_deliverable_json(v_id), 'already_saved', false);
end;
$$;

-- =========================================================================
-- 3) กระดานงานตัดต่อ — คัดลอกจาก fix-07 ทุกตัวอักษร + บรรทัด "fix-30" (ลำดับ: ยังไม่ส่งก่อน · ส่งแล้วล่าสุดก่อน)
-- =========================================================================
-- กระดานงานตัดต่อ/ส่งงาน (ทุกงานที่ไม่ยกเลิก) — p_status: pending/editing/review/delivered, 'open' = ยังไม่ส่ง,
--   'overdue' = เลยกำหนดยังไม่ส่ง, null = ทั้งหมด / p_from..p_to = ช่วงกำหนดส่ง / ไม่เกิน 1,000 รายการ
--   เรียง: ยังไม่ส่งก่อน (กำหนดส่งใกล้สุดก่อน) แล้วตามด้วยที่ส่งแล้ว (ส่งล่าสุดก่อน) — fix-30
create or replace function public.wed_deliverables_board(p_status text default null, p_from date default null,
                                                         p_to date default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := public.pos_bkk_today();
begin
  perform public.wed_require(false);
  if p_status is not null and p_status not in ('pending', 'editing', 'review', 'delivered', 'open', 'overdue') then
    raise exception 'สถานะงานที่ส่งไม่ถูกต้อง';
  end if;
  if p_from is not null and p_to is not null and p_to < p_from then
    raise exception 'ช่วงวันที่ไม่ถูกต้อง';
  end if;
  return coalesce((
    select jsonb_agg(public.wed_deliverable_json(z.id)
                     || jsonb_build_object('booking_no', z.booking_no, 'couple_names', z.couple_names,
                                           'booking_status', z.bstatus,
                                           'booking_status_label', public.wed_status_label(z.bstatus),
                                           'last_session_date', z.last_session_date)
                     -- fix-30 (12/12/2569) ยังไม่ส่งขึ้นก่อน (กำหนดส่งใกล้สุดก่อน — เหมือนเดิม) แล้วตามด้วยที่ส่งแล้ว (ส่งล่าสุดก่อน)
                     order by z.done, case when not z.done then z.due_date end nulls last,              -- fix-30
                              z.done_at desc nulls last, case when z.done then z.due_date end desc nulls last,  -- fix-30
                              z.booking_no, z.sort_order, z.id)                                           -- fix-30
      from (select d.id, d.due_date, d.sort_order, b.booking_no, b.couple_names, b.status as bstatus, b.last_session_date,  -- fix-30
                   (d.status = 'delivered') as done,                                                      -- fix-30
                   case when d.status = 'delivered' then d.delivered_at end as done_at                    -- fix-30
              from public.wed_deliverables as d
              join public.wed_bookings as b on b.id = d.booking_id
             where b.status <> 'cancelled'
               -- งานที่ปิดแล้ว (ปิดแบบบังคับทั้งที่ยังมีรายการค้าง) ไม่นับเป็น "ยังไม่ส่ง/เลยกำหนด" — กฎเดียวกับตัวเลขบนเมนู/ภาพรวมวันนี้
               and (p_status is null
                    or (p_status = 'open' and d.status <> 'delivered' and b.status <> 'completed')
                    or (p_status = 'overdue' and d.status <> 'delivered' and d.due_date < v_today and b.status <> 'completed')
                    or d.status = p_status)
               and (p_from is null or d.due_date >= p_from)
               and (p_to is null or d.due_date <= p_to)
             -- fix-30 เพดาน 1,000 รายการ: ตัดงานเก่าที่ส่งแล้วทิ้งก่อน (เดิมเรียงตามกำหนดส่งเก่าสุด → งานที่ยังไม่ส่งหลุดจาก "ทั้งหมด")
             order by (d.status = 'delivered'), case when d.status <> 'delivered' then d.due_date end nulls last,  -- fix-30
                      case when d.status = 'delivered' then d.delivered_at end desc nulls last,                     -- fix-30
                      case when d.status = 'delivered' then d.due_date end desc nulls last,                         -- fix-30
                      b.booking_no, d.sort_order, d.id                                                              -- fix-30
             limit 1000) as z), '[]'::jsonb);
end;
$$;

-- =========================================================================
-- 4) หน้าติดตามงานของคู่บ่าวสาว — คัดลอกจาก fix-07 ทุกตัวอักษร + บรรทัด "fix-30" (รายละเอียดแพ็กเกจ)
--     เฉพาะสิ่งที่ลูกค้าควรเห็น: ไม่มีทีมงาน/ค่าตัว/หมายเหตุภายใน/ประวัติ/เบอร์เต็ม/ที่อยู่ลูกค้า
--     state: 'ok' | 'cancelled' (ข้อมูลน้อยที่สุด) | 'disabled' (ร้านปิดลิงก์ลูกค้า — ไม่บอกว่ามีงานนี้หรือไม่)
--     ลิงก์ผิดรูปแบบ/ไม่พบ/ถูกเปลี่ยนลิงก์ใหม่แล้ว → error 'ไม่พบงานนี้' (ข้อความเดียวกัน)
-- =========================================================================
create or replace function public.wed_public_booking(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.wed_settings;
  v_token text := lower(btrim(coalesce(p_token, '')));
  b public.wed_bookings%rowtype;
  c public.wed_customers%rowtype;
  v_shop jsonb;
begin
  s := public.wed_settings_row();
  v_shop := jsonb_build_object(
    'name', s.shop_name, 'tagline', s.tagline, 'phone', s.phone, 'line_id', s.line_id, 'line_url', s.line_url,
    'instagram', s.instagram, 'facebook', s.facebook, 'tiktok', s.tiktok, 'email', s.email,
    'logo_url_path', case when s.logo_path is null then null
                          else '/storage/v1/object/public/wedding-public/' || s.logo_path end);
  if not coalesce(s.portal_enabled, false) then
    return jsonb_build_object('state', 'disabled', 'shop', v_shop);
  end if;
  if v_token !~ '^[0-9a-f]{64}$' then
    raise exception 'ไม่พบงานนี้ กรุณาตรวจลิงก์อีกครั้ง หรือติดต่อร้าน';
  end if;
  perform public.wed_expire_holds();
  select x.* into b from public.wed_bookings as x where x.public_token = v_token;
  if not found then
    raise exception 'ไม่พบงานนี้ กรุณาตรวจลิงก์อีกครั้ง หรือติดต่อร้าน';
  end if;
  if b.status = 'cancelled' then
    return jsonb_build_object('state', 'cancelled', 'shop', v_shop, 'booking_no', b.booking_no, 'status', b.status,
                              'status_label', 'ยกเลิกแล้ว', 'couple_names', b.couple_names);
  end if;
  select x.* into c from public.wed_customers as x where x.id = b.customer_id;

  return jsonb_build_object(
    'state', 'ok',
    'shop', v_shop,
    'booking_no', b.booking_no,
    'status', b.status,
    'status_label', public.wed_status_label(b.status),
    'couple_names', b.couple_names,
    'customer_name_masked', public.wed_mask_name(c.name),
    'phone_masked', public.wed_mask_phone(c.phone),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object(
                                   'session_type', ss.session_type, 'type_label', public.wed_type_label(ss.session_type),
                                   'title', ss.title, 'date', ss.date, 'start_time', public.wed_hhmm(ss.start_time),
                                   'end_time', public.wed_hhmm(ss.end_time), 'venue_name', ss.venue_name,
                                   'venue_address', ss.venue_address, 'map_url', ss.map_url, 'run_sheet', ss.run_sheet,
                                   'status', ss.status)
                                 order by ss.sort_order, ss.date nulls last, ss.start_time nulls last, ss.id)
                            from public.wed_sessions as ss where ss.booking_id = b.id and ss.status <> 'cancelled'), '[]'::jsonb),
    'package_name', b.package_name,
    'package_hours', b.package_hours,
    'package_description', b.package_description,  -- fix-30 (12/12/2569) รายละเอียดแพ็กเกจ ชุดเดียวกับที่พิมพ์ในเอกสารให้ลูกค้า
    'addons', coalesce((select jsonb_agg(jsonb_build_object('name', a.name, 'qty', a.qty, 'unit', a.unit)
                                         order by a.sort_order, a.id)
                          from public.wed_booking_addons as a where a.booking_id = b.id), '[]'::jsonb),
    'deliverables', coalesce((select jsonb_agg(jsonb_build_object(
                                       'name', d.name, 'qty', d.qty, 'unit', d.unit, 'due_date', d.due_date,
                                       'status', d.status, 'status_label', public.wed_deliverable_label(d.status),
                                       'link_url', case when d.status = 'delivered' then d.link_url end,
                                       'delivered_at', d.delivered_at)
                                     order by d.sort_order, d.due_date nulls last, d.id)
                                from public.wed_deliverables as d where d.booking_id = b.id), '[]'::jsonb),
    'deliverables_plan', case when exists (select 1 from public.wed_deliverables as d where d.booking_id = b.id)
                              then '[]'::jsonb else b.deliverables_plan end,
    'money', jsonb_build_object('grand_total', b.grand_total, 'paid', b.paid, 'due', b.due,
                                'deposit_required', b.deposit_required, 'deposit_met', b.deposit_met,
                                'deposit_due', greatest(b.deposit_required - b.paid, 0),
                                'balance_due_date', b.balance_due_date),
    'installments', coalesce((select jsonb_agg(jsonb_build_object('label', r.label, 'due_date', r.due_date,
                                                                  'amount', r.amount, 'paid_amount', r.paid_amount,
                                                                  'amount_remaining', r.amount_remaining,
                                                                  'status', r.status, 'overdue', r.overdue)
                                               order by r.seq)
                                from public.wed_installment_rows(b.id) as r), '[]'::jsonb),
    'next_due', public.wed_next_due_json(b.id),
    'payment_info', jsonb_build_object('promptpay_id', s.promptpay_id, 'promptpay_name', s.promptpay_name,
                                       'bank_accounts', coalesce(s.bank_accounts, '[]'::jsonb)),
    'booking_note', s.booking_note,
    'terms_text', s.terms_text,
    'hold_until', case when b.status = 'hold' then b.hold_until end,
    'created_at', b.created_at, 'confirmed_at', b.confirmed_at, 'shot_at', b.shot_at,
    'delivered_at', b.delivered_at, 'completed_at', b.completed_at);
end;
$$;

-- =========================================================================
-- 5) สิทธิ์เรียกฟังก์ชัน — แบบเดียวกับ fix-07 ทุกตัว (create or replace ไม่เปลี่ยนสิทธิ์เดิมอยู่แล้ว ใส่ซ้ำไว้ให้ชัด)
-- =========================================================================
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.wed_set_installments(uuid, jsonb)',
    'public.wed_save_deliverable(uuid, jsonb)',
    'public.wed_deliverables_board(text, date, date)'
  ]
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;

  execute 'revoke all on function public.wed_public_booking(text) from public';
  execute 'grant execute on function public.wed_public_booking(text) to anon, authenticated, service_role';
end
$$;

-- ให้ API (PostgREST) โหลดโครงสร้างใหม่ทันที
notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตารางตรวจผล (อ่านอย่างเดียว ไม่แก้ข้อมูล รันซ้ำได้) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'แก้งวดชำระ / รายการส่งงาน: วันครบกำหนดและกำหนดส่งย้อนหลังได้ไม่เกิน 2 ปี ล่วงหน้าไม่เกิน 4 ปี (กันพิมพ์ปี พ.ศ.)',
        (select case when count(*) filter (where p.prosrc like '%fix-30%' and p.prosrc like '%v_today - 730%'
                                             and p.prosrc like '%v_today + 1500%') = 2
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p
          where p.oid in ('public.wed_set_installments(uuid, jsonb)'::regprocedure,
                          'public.wed_save_deliverable(uuid, jsonb)'::regprocedure))),
    (2, 'หน้าติดตามงานของลูกค้าส่งรายละเอียดแพ็กเกจ (package_description)',
        (select case when p.prosrc like '%''package_description'', b.package_description,%' and p.prosrc like '%fix-30%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p
          where p.oid = 'public.wed_public_booking(text)'::regprocedure)),
    (3, 'กระดานงานตัดต่อ: ยังไม่ส่งขึ้นก่อน (กำหนดส่งใกล้สุดก่อน) · ส่งแล้วเรียงส่งล่าสุดก่อน · ไม่เกิน 1,000 รายการ',
        (select case when p.prosrc like '%fix-30%' and p.prosrc like '%z.done_at desc nulls last%'
                      and p.prosrc like '%limit 1000%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p
          where p.oid = 'public.wed_deliverables_board(text, date, date)'::regprocedure)),
    (4, 'ทั้ง 4 ฟังก์ชันเป็น security definer + search_path = public',
        (select case when count(*) filter (where p.prosecdef and p.proconfig @> array['search_path=public']) = 4
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in ('public.wed_set_installments(uuid, jsonb)'::regprocedure,
                          'public.wed_save_deliverable(uuid, jsonb)'::regprocedure,
                          'public.wed_deliverables_board(text, date, date)'::regprocedure,
                          'public.wed_public_booking(text)'::regprocedure))),
    (5, 'สิทธิ์: ลูกค้า/คนนอก (anon) เรียกได้เฉพาะหน้าติดตามงาน · ผู้ล็อกอินเรียกได้ทั้ง 4 ฟังก์ชัน',
        (select case when has_function_privilege('anon', 'public.wed_public_booking(text)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('anon', 'public.wed_set_installments(uuid, jsonb)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('anon', 'public.wed_save_deliverable(uuid, jsonb)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('anon', 'public.wed_deliverables_board(text, date, date)'::regprocedure, 'EXECUTE')
                      and has_function_privilege('authenticated', 'public.wed_set_installments(uuid, jsonb)'::regprocedure, 'EXECUTE')
                      and has_function_privilege('authenticated', 'public.wed_save_deliverable(uuid, jsonb)'::regprocedure, 'EXECUTE')
                      and has_function_privilege('authenticated', 'public.wed_deliverables_board(text, date, date)'::regprocedure, 'EXECUTE')
                      and has_function_privilege('authenticated', 'public.wed_public_booking(text)'::regprocedure, 'EXECUTE')
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end))
  ) as x(ord, item, value)
 order by x.ord;
