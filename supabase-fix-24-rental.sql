-- =========================================================================
-- supabase-fix-24-rental.sql — ร้านเช่าชุด (หลังร้าน): แก้บัคจากการตรวจทั้งระบบ 11/12/2569
--
-- บอสสั่ง "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
--
-- ไฟล์นี้ทำอะไร (แทนที่ฟังก์ชันอย่างเดียว — ไม่มีตาราง/คอลัมน์ใหม่ ไม่แก้/ไม่ลบข้อมูลการจองหรือชุดใดๆ ตอนรัน)
--   ทุกฟังก์ชันคัดลอกจากตัวล่าสุด (supabase-fix-05-rental.sql / supabase-fix-06-rental-online.sql) ทุกตัวอักษร
--   แล้วแก้เฉพาะบรรทัดที่มีคำว่า "fix-24"
--
--   1) รับชุดก่อนวันนัด (กดบังคับพร้อมเหตุผล) — rental_pickup + rental_line_busy_range + rental_extend + rental_return
--      เดิม: วันรับและช่วงกันชิ้นยังเป็นวันนัดเดิม → ชุดที่ลูกค้าถืออยู่ดูว่างช่วงวันนี้..วันนัดเดิม (จองซ้อนให้ลูกค้าอื่นได้)
--            และลูกค้าคืนก่อนวันนัดเดิม บันทึกรับคืนไม่ได้เลย
--      ตอนนี้: ตรวจว่าชิ้นว่างตั้งแต่วันนี้ก่อน (ไม่ว่าง = ไม่ให้รับ บอกเลขการจองที่ชน ให้สลับชิ้นหรือรับตามวันนัด)
--              ว่าง = กันชิ้นตั้งแต่วันนี้ ; วันนัดรับและค่าเช่าคงเดิม (ต่อ/ย่นวันคืนภายหลังคิดค่าเช่าจากวันนัดรับเหมือนเดิม)
--              บันทึกคืนได้ตั้งแต่วันที่รับจริง (วันนัดเดิมบันทึกในประวัติการรับชุด ; วันที่รับจริงอยู่ใน picked_up_at)
--      การจองเดิมที่เคยรับก่อนวันนัดไปแล้ว (ข้อมูลเดิมไม่แก้): ถือว่าชิ้นไม่ว่างตั้งแต่วันนี้ และบันทึกคืนได้ตั้งแต่วันที่รับจริง
--   2) หน้าจองชุดใหม่ (ไม่ค้นหา/ไม่เลือกหมวด) — rental_find_units
--      เดิม: ตัดที่ 300 แบบเงียบๆ เครื่องประดับทุกชิ้นหายก่อน ; ตอนนี้: ชุด 300 แบบ + เครื่องประดับ 100 แบบ และบอกว่าถูกตัด
--   3) รายได้ค่าเช่ารายชุด (รายงาน + หน้าชุด) — rental_report + rental_item_json
--      เดิม: ไม่หักส่วนลดของการจอง (สูงกว่าเงินที่ร้านได้จริง) ; ตอนนี้: หักส่วนลดตามสัดส่วนค่าเช่า + ส่งยอดก่อนหักไว้ด้วย
--      หน้าชุด: วันที่ถูกเช่า 90 วัน นับชุดที่เลยกำหนดคืนถึงวันนี้ (ตรงกับรายงาน)
--   4) บันทึกชุด — rental_save_item
--      เดิม: ใส่รหัสของชิ้นที่ลบให้ชิ้นใหม่ / สลับรหัส 2 ชิ้นในครั้งเดียว ขึ้น "ซ้ำกับชิ้นอื่น" ทั้งที่ไม่ซ้ำ ; ตอนนี้: บันทึกได้
--
-- แอปรุ่นใหม่ใช้ได้ทั้งก่อนและหลังรันไฟล์นี้ (ยังไม่รัน = ทำงานแบบเดิม)
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-05-rental.sql และ supabase-fix-06-rental-online.sql มาก่อน (ไฟล์นี้ตรวจให้ ยังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน fix-05 หรือ fix-06 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย (ไฟล์เหล่านั้นเขียนฟังก์ชันกลับเป็นแบบเดิม)
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
--
-- ตรวจหาการจองที่รับก่อนวันนัดและยังไม่คืน (อ่านอย่างเดียว ไม่บังคับ — เอา "-- " ออกแล้วรันแยก):
-- select b.booking_no, b.pickup_date, public.pos_bkk_day(b.picked_up_at) as picked_up_on, b.return_date
--   from public.rental_bookings as b
--  where b.status = 'picked_up' and public.pos_bkk_day(b.picked_up_at) < b.pickup_date
--  order by b.pickup_date;
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน
-- =========================================================================
do $$
begin
  if to_regprocedure('public.rental_pickup(uuid, jsonb)') is null
     or to_regprocedure('public.rental_line_busy_range(daterange, text, uuid)') is null
     or to_regprocedure('public.rental_save_item(jsonb, jsonb)') is null
     or to_regprocedure('public.rental_item_json(uuid, boolean)') is null
     or to_regprocedure('public.rental_find_units(date, date, uuid[], text, uuid, uuid)') is null
     or to_regprocedure('public.pos_bkk_day(timestamptz)') is null then
    raise exception 'ต้องรัน supabase-fix-05-rental.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if to_regprocedure('public.rental_report(date, date)') is null then
    raise exception 'ต้องรัน supabase-fix-06-rental-online.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) ช่วงวันที่ชิ้น "ไม่ว่างจริง" — คัดลอกจาก supabase-fix-05-rental.sql ทุกตัวอักษร + ส่วน "fix-24"
--    ชิ้นที่ลูกค้ารับไปแล้ว (picked_up) ไม่ว่างตั้งแต่วันนี้ด้วย (การจองเดิมที่รับก่อนวันนัด ช่วงที่บันทึกไว้ยังเริ่มที่วันนัดเดิม)
--    ชิ้นที่รับตามปกติ ต้นช่วงอยู่ไม่หลังวันนี้อยู่แล้ว → ผลเท่าเดิมทุกอย่าง
-- =========================================================================
create or replace function public.rental_line_busy_range(p_range daterange, p_status text, p_item_id uuid)
returns daterange
language sql
stable
security definer
set search_path = public
as $$
  select case
           when p_status = 'picked_up' then
             daterange(least(lower(p_range), public.pos_bkk_today()), -- fix-24
                       greatest(upper(p_range),
                                public.pos_bkk_today() + (select bf.p_after from public.rental_item_buffers(p_item_id) as bf) + 1),
                       '[)')
           else p_range
         end
$$;

-- =========================================================================
-- 2) รับชุด — คัดลอกจาก supabase-fix-05-rental.sql ทุกตัวอักษร + ส่วน "fix-24" (รับก่อนวันนัด)
-- =========================================================================
create or replace function public.rental_pickup(p_booking_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  b public.rental_bookings;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_force boolean;
  v_force_reason text;
  v_note text;
  v_idc boolean;
  v_swap jsonb;
  v_line uuid;
  v_unit uuid;
  l public.rental_booking_lines%rowtype;
  u public.rental_units%rowtype;
  v_swapped jsonb := '[]'::jsonb;
  v_swap_lines uuid[] := '{}';
  v_warn jsonb;
  v_confirmed boolean := false;
  v_today date := public.pos_bkk_today(); -- fix-24
  v_early_from date;                      -- fix-24: วันนัดรับเดิม (รับก่อนวันนัด)
  v_lo date;                              -- fix-24
  v_cover date;                           -- fix-24
  v_range daterange;                      -- fix-24
  r record;                               -- fix-24
begin
  v_uid := public.rental_require(false);
  perform public.rental_expire_pending();
  if jsonb_typeof(v_payload) <> 'object' then
    raise exception 'ข้อมูลการรับชุดไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
  end if;
  b := public.rental_lock_booking(p_booking_id);
  if b.status = 'picked_up' then
    return public.rental_booking_json(b.id, true);
  end if;
  if b.status not in ('pending', 'confirmed') then
    raise exception 'รับชุดไม่ได้ (สถานะตอนนี้: %)', public.rental_status_label(b.status);
  end if;
  v_force := coalesce(public.product_json_bool(v_payload -> 'force', 'การยืนยัน'), false);
  v_idc := coalesce(public.product_json_bool(v_payload -> 'id_checked', 'การตรวจบัตร'), false);
  v_note := public.rental_json_text(v_payload -> 'note', 'หมายเหตุการรับชุด', 500);

  -- สลับชิ้นก่อนรับ (ชิ้นของชุดเดียวกัน ไซส์ไหนก็ได้ ต้องว่างและพร้อมให้เช่า)
  if jsonb_typeof(v_payload -> 'unit_swaps') = 'array' and jsonb_array_length(v_payload -> 'unit_swaps') > 0 then
    for v_swap in select e.elem from jsonb_array_elements(v_payload -> 'unit_swaps') as e(elem)
    loop
      v_line := public.product_json_uuid(v_swap -> 'line_id', 'รายการชุด');
      if v_line is null or v_line = any(v_swap_lines) then
        raise exception 'ข้อมูลการสลับชิ้นไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
      end if;
      v_swap_lines := v_swap_lines || v_line;
    end loop;
    update public.rental_booking_lines as x set blocking = false where x.id = any(v_swap_lines) and x.booking_id = b.id;
    for v_swap in select e.elem from jsonb_array_elements(v_payload -> 'unit_swaps') as e(elem)
    loop
      v_line := public.product_json_uuid(v_swap -> 'line_id', 'รายการชุด');
      v_unit := public.product_json_uuid(v_swap -> 'unit_id', 'ชิ้นชุด');
      select x.* into l from public.rental_booking_lines as x where x.id = v_line and x.booking_id = b.id;
      if not found then
        raise exception 'ไม่พบรายการชุดนี้ในการจอง กรุณาโหลดหน้าใหม่';
      end if;
      select x.* into u from public.rental_units as x where x.id = v_unit;
      if not found or u.item_id <> l.item_id then
        raise exception 'สลับได้เฉพาะชิ้นของชุดเดียวกัน';
      end if;
      if u.status <> 'available' and u.id <> l.unit_id then
        raise exception 'ชิ้น % ไม่พร้อมให้เช่า (%)', u.unit_code, case u.status when 'maintenance' then 'ส่งซ่อม' else 'เลิกใช้' end;
      end if;
      if not public.rental_unit_free(u.id, l.block_range, b.id) then
        raise exception '%', public.rental_conflict_text(u.id, l.block_range, b.id);
      end if;
      begin
        update public.rental_booking_lines as x
           set unit_id = u.id, size = u.size, blocking = true
         where x.id = l.id;
      exception when exclusion_violation then
        raise exception '%', public.rental_conflict_text(u.id, l.block_range, b.id);
      end;
      if u.id <> l.unit_id then
        v_swapped := v_swapped || jsonb_build_array(jsonb_build_object('line_id', l.id, 'from', l.unit_id, 'to', u.id,
                                                                       'unit_code', u.unit_code));
      end if;
    end loop;
  end if;

  -- ข้อควรระวัง (คำนวณหลังสลับชิ้น) — ชิ้นที่ยังอยู่กับลูกค้าคนอื่น = ห้ามรับ แม้กดบังคับ
  v_warn := public.rental_booking_json(b.id, true) -> 'actions' -> 'block_reasons';
  if jsonb_array_length(coalesce(v_warn -> 'pickup_blockers', '[]'::jsonb)) > 0 then
    raise exception 'รับชุดไม่ได้: %',
      (select string_agg(e.t, ' / ' order by e.ord) from jsonb_array_elements_text(v_warn -> 'pickup_blockers') with ordinality as e(t, ord));
  end if;
  v_warn := v_warn -> 'pickup_warnings';
  if jsonb_array_length(v_warn) > 0 then
    if not v_force then
      raise exception 'รับชุดไม่ได้: % — ถ้าต้องการให้รับ ให้กดยืนยันแบบบังคับพร้อมระบุเหตุผล',
        (select string_agg(e.t, ' / ' order by e.ord) from jsonb_array_elements_text(v_warn) with ordinality as e(t, ord));
    end if;
    v_force_reason := public.rental_reason(v_payload ->> 'force_reason', 'เหตุผลที่รับชุดทั้งที่ยังมีข้อควรระวัง');
  end if;

  -- fix-24: รับก่อนวันนัด (กดบังคับพร้อมเหตุผลแล้วข้างบน) — ชุดอยู่กับลูกค้าตั้งแต่วันนี้
  --   เดิมคงช่วงกันเดิมไว้ → วันนี้..วันนัดเดิม ดูว่าง (จองซ้อนชุดที่ลูกค้าถืออยู่ได้) และบันทึกคืนก่อนวันนัดเดิมไม่ได้
  --   ต้นช่วงกันใหม่ = วันนี้ (วันเตรียมก่อนรับไม่มีความหมายแล้ว) ; ชิ้นที่เพิ่งคืนจากการจองอื่นและยังอยู่ในวันซัก
  --   (ช่วงของการจองนั้นครอบวันนี้อยู่แล้ว) → ต่อช่วงจากปลายช่วงนั้น ; ชนการจองอื่นในช่วงที่เพิ่ม = ไม่ให้รับ (สลับชิ้น/รับตามวันนัด)
  --   วันนัดรับของการจอง (pickup_date) ไม่เปลี่ยน → ค่าเช่าคงเดิม และเปลี่ยนวันคืนภายหลังยังคิดค่าเช่าจากวันนัดรับเหมือนเดิม
  --   (ถ้าเลื่อนวันรับเป็นวันนี้ การต่อ/ย่นวันคืนครั้งถัดไปจะคิดค่าเช่ารวมวันที่รับก่อนนัดทั้งหมด) — วันที่รับจริงอยู่ใน picked_up_at
  if v_today < b.pickup_date then
    -- เรียงตามรหัสชิ้นเสมอ (ลำดับล็อกเดียวกับ rental_extend)
    for r in
      select x.id, x.unit_id, x.block_range
        from public.rental_booking_lines as x
       where x.booking_id = b.id and x.status = 'booked'
       order by x.unit_id, x.id
    loop
      v_lo := least(lower(r.block_range), v_today);
      select max(upper(x.block_range)) into v_cover
        from public.rental_booking_lines as x
       where x.unit_id = r.unit_id
         and x.blocking
         and x.booking_id <> b.id
         and x.status in ('returned', 'lost')
         and x.block_range @> v_today;
      if v_cover is not null and v_cover > v_lo then
        v_lo := least(v_cover, lower(r.block_range));
      end if;
      if v_lo < lower(r.block_range) then
        v_range := daterange(v_lo, upper(r.block_range), '[)');
        if not public.rental_unit_free(r.unit_id, v_range, b.id) then
          raise exception 'รับชุดก่อนวันนัดไม่ได้ — % (ถ้ารับวันนี้ ชุดจะอยู่กับลูกค้าตั้งแต่วันนี้) สลับไปชิ้นอื่นที่ว่าง หรือรับตามวันนัดเดิม',
            public.rental_conflict_text(r.unit_id, v_range, b.id);
        end if;
        begin
          update public.rental_booking_lines as x set block_range = v_range where x.id = r.id;
        exception
          when exclusion_violation then
            raise exception 'รับชุดก่อนวันนัดไม่ได้ — % (ถ้ารับวันนี้ ชุดจะอยู่กับลูกค้าตั้งแต่วันนี้) สลับไปชิ้นอื่นที่ว่าง หรือรับตามวันนัดเดิม',
              public.rental_conflict_text(r.unit_id, v_range, b.id);
          when deadlock_detected or serialization_failure then
            raise exception 'มีการจองชุดเดียวกันพร้อมกันจากอีกเครื่อง กรุณาลองใหม่อีกครั้ง';
        end;
      end if;
    end loop;
    v_early_from := b.pickup_date;
  end if;

  if b.status = 'pending' then
    v_confirmed := true;
  end if;
  update public.rental_booking_lines as x set status = 'picked_up' where x.booking_id = b.id and x.status = 'booked';
  update public.rental_bookings as x
     set status = 'picked_up', picked_up_at = now(), picked_up_by = v_uid, id_checked = v_idc,
         confirmed_at = coalesce(x.confirmed_at, now()), expires_at = null
   where x.id = b.id;
  perform public.rental_recalc(b.id);
  perform public.rental_log(b.id, 'pickup', jsonb_build_object(
    'id_checked', v_idc, 'note', v_note, 'forced', jsonb_array_length(v_warn) > 0, 'warnings', v_warn,
    'force_reason', v_force_reason, 'swaps', v_swapped, 'auto_confirmed', v_confirmed)
    || case when v_early_from is not null                                                   -- fix-24
            then jsonb_build_object('early_from', v_early_from, 'price_kept', true) else '{}'::jsonb end);
  return public.rental_booking_json(b.id, true);
end;
$$;

-- =========================================================================
-- 3) เปลี่ยนวันคืน — คัดลอกจาก supabase-fix-05-rental.sql ทุกตัวอักษร + ส่วน "fix-24"
--    ชิ้นที่ลูกค้ารับไปแล้ว คงต้นช่วงกันเดิม (ไม่คิดวันเตรียมก่อนรับย้อนหลังซ้ำ)
--    รับก่อนวันนัด: วันนัดรับไม่เลื่อน → ค่าเช่าใหม่ยังคิดจากวันนัดรับถึงวันคืนใหม่ (ไม่คิดวันที่รับก่อนนัด) เหมือนก่อนมี fix-24
-- =========================================================================
create or replace function public.rental_extend(p_booking_id uuid, p_new_return_date date, p_reprice boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.rental_bookings;
  l record;
  v_days integer;
  v_range daterange;
  v_old_rent numeric;
  v_new_rent numeric;
begin
  perform public.rental_require(false);
  perform public.rental_expire_pending();
  b := public.rental_lock_booking(p_booking_id);
  if b.status not in ('confirmed', 'picked_up') then
    raise exception 'เปลี่ยนวันคืนได้เฉพาะการจองที่ยืนยันแล้วหรือกำลังเช่า (สถานะตอนนี้: %)', public.rental_status_label(b.status);
  end if;
  if p_new_return_date is null then
    raise exception 'กรุณาเลือกวันคืนชุดใหม่';
  end if;
  if p_new_return_date < b.pickup_date then
    raise exception 'วันคืนชุดต้องไม่ก่อนวันรับชุด (%)', public.rental_thai_date(b.pickup_date);
  end if;
  -- ชุดยังอยู่กับลูกค้า: ย่นวันคืนให้เป็นวันที่ผ่านมาแล้วไม่ได้ (คิดค่าเช่าน้อยกว่าวันที่ลูกค้าถือชุดไว้จริง)
  --   — คืนแล้วให้บันทึก "รับคืนชุด" / ลูกค้าที่เลยกำหนดขอต่อวัน (เลื่อนวันคืนให้ช้าลง) ยังทำได้ตามปกติ
  if b.status = 'picked_up' and p_new_return_date < b.return_date and p_new_return_date < public.pos_bkk_today() then
    raise exception 'ลูกค้ายังไม่ได้คืนชุด ย่นวันคืนให้เป็นวันที่ผ่านมาแล้วไม่ได้ (วันคืนใหม่ต้องไม่ก่อนวันนี้ %) — ถ้าคืนชุดแล้วให้บันทึก "รับคืนชุด" แทน',
      public.rental_thai_date(public.pos_bkk_today());
  end if;
  v_days := public.rental_days(b.pickup_date, p_new_return_date);
  if v_days > 60 then
    raise exception 'เช่าได้ไม่เกิน 60 วันต่อการจอง (เลือกไว้ % วัน)', v_days;
  end if;
  if p_new_return_date = b.return_date then
    return public.rental_booking_json(b.id, true);
  end if;
  v_old_rent := b.rent_total;

  update public.rental_booking_lines as x
     set blocking = false
   where x.booking_id = b.id and x.status in ('booked', 'picked_up');
  -- เรียงตามรหัสชิ้นเสมอ (ทุกฟังก์ชันที่กันชิ้นทีละหลายชิ้นใช้ลำดับเดียวกัน → สองเครื่องพร้อมกันไม่ติดรอกันเอง)
  for l in
    select x.id, x.item_id, x.unit_id, x.base_price, x.base_days, x.extra_day_price,
           x.status, x.block_range -- fix-24
      from public.rental_booking_lines as x
     where x.booking_id = b.id and x.status in ('booked', 'picked_up')
     order by x.unit_id, x.id
  loop
    v_range := public.rental_block_range(l.item_id, b.pickup_date, p_new_return_date);
    -- fix-24: ชุดอยู่กับลูกค้าแล้ว → ต้นช่วงกันเดิมไม่ขยับ (วันเตรียมก่อนรับผ่านไปแล้ว ; รับก่อนวันนัด = ต้นช่วงคือวันที่รับจริง
    --   หรือต่อจากวันซักของการจองก่อนหน้า) — คิดต้นช่วงใหม่ = ย้อนไปทับวันซักของการจองก่อนหน้าได้ → เปลี่ยนวันคืนไม่ได้
    if l.status = 'picked_up' and lower(l.block_range) < upper(v_range) then
      v_range := daterange(lower(l.block_range), upper(v_range), '[)');
    end if;
    begin
      update public.rental_booking_lines as x
         set block_range = v_range,
             blocking = true,
             rent_price = case when coalesce(p_reprice, true)
                               then public.rental_line_price(l.base_price, l.base_days, l.extra_day_price, v_days)
                               else x.rent_price end
       where x.id = l.id;
    exception
      when exclusion_violation then
        raise exception '%', public.rental_conflict_text(l.unit_id, v_range, b.id);
      when deadlock_detected or serialization_failure then
        raise exception 'มีการจองชุดเดียวกันพร้อมกันจากอีกเครื่อง กรุณาลองใหม่อีกครั้ง';
    end;
  end loop;

  -- ส่วนลดต้องไม่เกินค่าเช่าใหม่ (เหมือนตอนสร้าง/แก้การจอง) — ไม่อย่างนั้นยอดรวมติดลบและปิดงานไม่ได้
  select coalesce(sum(x.rent_price), 0) into v_new_rent from public.rental_booking_lines as x where x.booking_id = b.id;
  if b.discount > v_new_rent then
    raise exception 'ส่วนลด (%) มากกว่าค่าเช่ารวมหลังเปลี่ยนวันคืน (%) — แก้ส่วนลดก่อน หรือเปลี่ยนวันโดยไม่คิดค่าเช่าใหม่',
      public.rental_baht(b.discount), public.rental_baht(v_new_rent);
  end if;

  update public.rental_bookings as x set return_date = p_new_return_date where x.id = b.id;
  perform public.rental_recalc(b.id);
  perform public.rental_log(b.id, 'extend', jsonb_build_object(
    'old_return_date', b.return_date, 'new_return_date', p_new_return_date, 'reprice', coalesce(p_reprice, true),
    'rent_total_old', v_old_rent,
    'rent_total_new', (select x.rent_total from public.rental_bookings as x where x.id = b.id)));
  return public.rental_booking_json(b.id, true);
end;
$$;

-- =========================================================================
-- 4) รับคืนชุด — คัดลอกจาก supabase-fix-05-rental.sql ทุกตัวอักษร + ส่วน "fix-24"
--    การจองเดิมที่รับก่อนวันนัด (ก่อนมีไฟล์นี้) บันทึกคืนได้ตั้งแต่วันที่รับจริง
-- =========================================================================
create or replace function public.rental_return(p_booking_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  b public.rental_bookings;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_today date := public.pos_bkk_today();
  v_on date;
  v_elem jsonb;
  v_line uuid;
  v_cond text;
  v_lnote text;
  v_clean boolean;
  v_seen uuid[] := '{}';
  l record;
  v_after integer;
  v_upper date;
  v_summary jsonb := '[]'::jsonb;
  v_buffer_clash jsonb := '[]'::jsonb;
  v_charges numeric := 0;
  v_note text;
  v_amount numeric;
  v_lower date;      -- fix-24
  v_min_on date;     -- fix-24
begin
  v_uid := public.rental_require(false);
  if jsonb_typeof(v_payload) <> 'object' then
    raise exception 'ข้อมูลการรับคืนไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
  end if;
  b := public.rental_lock_booking(p_booking_id);
  if b.status <> 'picked_up' then
    raise exception 'รับคืนได้เฉพาะการจองที่กำลังเช่า (สถานะตอนนี้: %)', public.rental_status_label(b.status);
  end if;
  v_on := coalesce(public.rental_json_date(v_payload -> 'returned_on', 'วันที่คืนชุด'), v_today);
  -- fix-24: วันแรกที่คืนได้ = วันรับชุด หรือวันที่รับชุดไปจริง (เวลาไทย) ถ้าเร็วกว่า
  --   (รับก่อนวันนัด วันนัดรับไม่เลื่อนตาม → เดิมบันทึกคืนก่อนวันนัดเดิมไม่ได้เลย)
  v_min_on := least(b.pickup_date, coalesce(public.pos_bkk_day(b.picked_up_at), b.pickup_date));
  if v_on < v_min_on then
    raise exception 'วันที่คืนชุดต้องไม่ก่อนวันรับชุด (%)', public.rental_thai_date(v_min_on);
  end if;
  if v_on > v_today then
    raise exception 'วันที่คืนชุดต้องไม่เกินวันนี้';
  end if;
  v_note := public.rental_json_text(v_payload -> 'note', 'หมายเหตุการรับคืน', 500);
  if jsonb_typeof(v_payload -> 'lines') is distinct from 'array' then
    raise exception 'กรุณาระบุสภาพชุดที่คืนทุกชิ้น';
  end if;

  for v_elem in select e.elem from jsonb_array_elements(v_payload -> 'lines') as e(elem)
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'ข้อมูลการรับคืนไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
    end if;
    v_line := public.product_json_uuid(v_elem -> 'line_id', 'รายการชุด');
    if v_line is null or v_line = any(v_seen) then
      raise exception 'ข้อมูลการรับคืนไม่ถูกต้อง (รายการชุดซ้ำหรือไม่ครบ) กรุณาโหลดหน้าใหม่';
    end if;
    v_seen := v_seen || v_line;
    select x.id, x.item_id, x.unit_id, x.status, x.block_range, u.unit_code
      into l
      from public.rental_booking_lines as x
      join public.rental_units as u on u.id = x.unit_id
     where x.id = v_line and x.booking_id = b.id;
    if not found or l.status <> 'picked_up' then
      raise exception 'ไม่พบรายการชุดนี้ในการจองที่รับออกไป กรุณาโหลดหน้าใหม่';
    end if;
    v_cond := public.rental_json_text(v_elem -> 'condition', 'สภาพชุด', 20);
    if v_cond is null or v_cond not in ('ok', 'dirty', 'damaged', 'lost') then
      raise exception 'กรุณาเลือกสภาพของชิ้น % (ปกติ / เปื้อน / ชำรุด / สูญหาย)', l.unit_code;
    end if;
    v_lnote := public.rental_json_text(v_elem -> 'note', 'หมายเหตุสภาพชุด', 300);
    v_clean := coalesce(public.product_json_bool(v_elem -> 'clean', 'สถานะพร้อมเช่า'), false);

    -- ช่วงที่กันชิ้นหลังคืน = ถึง วันคืนจริง + วันซัก (คืนเร็ว = ปล่อยชิ้นเร็วขึ้น / คืนช้า = กันวันซักหลังวันคืนจริงเพิ่ม)
    --   คืนช้าแล้วชนการจองถัดไปที่จองไว้ก่อน (ชิ้นต้องส่งต่อทันที ไม่มีวันซัก) → คงช่วงเดิม + บันทึกไว้ให้พนักงานเห็น
    select bf.p_after into v_after from public.rental_item_buffers(l.item_id) as bf;
    v_upper := greatest(v_on + v_after + 1, lower(l.block_range) + 1);
    -- fix-24: คืนก่อนต้นช่วงที่บันทึกไว้ (การจองเดิมที่รับก่อนวันนัดก่อนมี fix-24) → ช่วงกันหลังคืน = วันคืนจริง .. วันคืน + วันซัก
    --   (ไม่เหลือวันกันลอยๆ ที่วันนัดเดิมในอนาคต) ; ช่วงนั้นไม่ว่าง (เช่น ต่อจากวันซักของการจองก่อน) = คงต้นช่วงเดิมแบบเดิม
    --   การรับ/คืนตามปกติ วันคืนไม่ก่อนต้นช่วงเสมอ ผลเท่าเดิม
    v_lower := lower(l.block_range);
    if v_on < lower(l.block_range)
       and public.rental_unit_free(l.unit_id, daterange(v_on, v_on + v_after + 1, '[)'), b.id) then
      v_lower := v_on;
      v_upper := v_on + v_after + 1;
    end if;
    update public.rental_booking_lines as x
       set status = case when v_cond = 'lost' then 'lost' else 'returned' end,
           return_condition = v_cond,
           return_note = v_lnote
     where x.id = l.id;
    if v_upper <> upper(l.block_range) or v_lower <> lower(l.block_range) then -- fix-24
      begin
        update public.rental_booking_lines as x
           set block_range = daterange(v_lower, v_upper, '[)') -- fix-24
         where x.id = l.id;
      exception when exclusion_violation then
        v_buffer_clash := v_buffer_clash || jsonb_build_array(jsonb_build_object(
          'unit_code', l.unit_code,
          'conflict', public.rental_conflict_text(l.unit_id,
                        case when v_lower < lower(l.block_range) then daterange(v_lower, v_upper, '[)')       -- fix-24
                             else daterange(upper(l.block_range), v_upper, '[)') end, b.id)));
      end;
    end if;

    if v_cond = 'lost' then
      update public.rental_units as u
         set status = 'retired', needs_cleaning = false,
             condition_note = left('สูญหาย (' || b.booking_no || ')' || coalesce(' ' || v_lnote, ''), 500)
       where u.id = l.unit_id;
    else
      update public.rental_units as u
         set needs_cleaning = not (v_cond = 'ok' and v_clean)
       where u.id = l.unit_id;
    end if;
    v_summary := v_summary || jsonb_build_array(jsonb_build_object('unit_code', l.unit_code, 'condition', v_cond));
  end loop;

  if exists (select 1 from public.rental_booking_lines as x
              where x.booking_id = b.id and x.status = 'picked_up') then
    raise exception 'กรุณาระบุสภาพชุดที่คืนให้ครบทุกชิ้น';
  end if;

  if v_payload ? 'charges' and jsonb_typeof(v_payload -> 'charges') not in ('array', 'null') then
    raise exception 'ข้อมูลค่าปรับไม่ถูกต้อง';
  end if;
  if jsonb_typeof(v_payload -> 'charges') = 'array' then
    if jsonb_array_length(v_payload -> 'charges') > 50 then
      raise exception 'เพิ่มค่าปรับได้ไม่เกิน 50 รายการ';
    end if;
    for v_elem in select e.elem from jsonb_array_elements(v_payload -> 'charges') as e(elem)
    loop
      if jsonb_typeof(v_elem) <> 'object' then
        raise exception 'ข้อมูลค่าปรับไม่ถูกต้อง';
      end if;
      v_amount := public.product_json_num(v_elem -> 'amount', 'จำนวนเงินค่าปรับ');
      perform public.rental_insert_charge(b.id, public.product_json_uuid(v_elem -> 'line_id', 'รายการชุด'),
                                          public.rental_json_text(v_elem -> 'kind', 'ประเภทค่าใช้จ่าย', 20),
                                          public.product_json_text(v_elem -> 'description', 'รายละเอียดค่าใช้จ่าย'),
                                          v_amount);
      v_charges := v_charges + v_amount;
    end loop;
  end if;

  update public.rental_bookings as x
     set status = 'returned', returned_at = now(), returned_on = v_on, returned_by = v_uid
   where x.id = b.id;
  perform public.rental_recalc(b.id);
  perform public.rental_log(b.id, 'return', jsonb_build_object(
    'returned_on', v_on, 'late_days', greatest(0, v_on - b.return_date), 'lines', v_summary,
    'charges_added', v_charges, 'note', v_note));
  if jsonb_array_length(v_buffer_clash) > 0 then
    perform public.rental_log(b.id, 'return_buffer_clash', jsonb_build_object('units', v_buffer_clash));
  end if;
  return public.rental_booking_json(b.id, true);
end;
$$;

-- =========================================================================
-- 5) ค้นหาชุดว่าง (หน้าจองชุดใหม่) — คัดลอกจาก supabase-fix-05-rental.sql ทุกตัวอักษร + ส่วน "fix-24"
-- =========================================================================
create or replace function public.rental_find_units(p_pickup date, p_return date, p_item_ids uuid[] default null,
                                                    p_search text default null, p_category_id uuid default null,
                                                    p_exclude_booking uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_days integer;
  v_q text;
  v_items jsonb;
  v_total integer := 0;      -- fix-24
  v_more boolean := false;   -- fix-24
begin
  perform public.rental_require(false);
  perform public.rental_expire_pending();
  if p_pickup is null or p_return is null then
    raise exception 'กรุณาเลือกวันรับและวันคืนชุด';
  end if;
  if p_return < p_pickup then
    raise exception 'วันคืนชุดต้องไม่ก่อนวันรับชุด';
  end if;
  v_days := public.rental_days(p_pickup, p_return);
  if v_days > 60 then
    raise exception 'เช่าได้ไม่เกิน 60 วันต่อการจอง';
  end if;
  v_q := nullif(public.product_clean_text(p_search), '');
  if char_length(v_q) > 100 then
    v_q := left(v_q, 100);
  end if;
  v_q := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');

  -- fix-24: เดิมตัดที่ 300 แบบรวมกัน (ชุดก่อน เครื่องประดับทีหลัง) แบบเงียบๆ → ร้านที่มีชุดเกิน 300 แบบ
  --   เครื่องประดับทุกชิ้นและชุดรหัสท้ายๆ หายจากหน้าจองโดยไม่มีอะไรบอก
  --   ตอนนี้: ชุดสูงสุด 300 แบบ + เครื่องประดับสูงสุด 100 แบบ (นับแยกกัน) และบอกจำนวนทั้งหมด/ถูกตัดหรือไม่ (total / truncated)
  select coalesce(jsonb_agg(x.j order by x.is_accessory, x.code) filter (where x.keep), '[]'::jsonb), -- fix-24
         count(*)::integer, coalesce(bool_or(not x.keep), false)                                     -- fix-24
    into v_items, v_total, v_more                                                                    -- fix-24
    from (
      select cand.is_accessory, cand.code, cand.keep,                                                -- fix-24
             case when cand.keep then                                                                -- fix-24
             jsonb_build_object(
               'item_id', i.id, 'code', i.code, 'name', i.name, 'category_name', c.name, 'is_accessory', i.is_accessory,
               'cover_path', (select im.path from public.rental_item_images as im where im.item_id = i.id
                               order by im.sort_order, im.created_at, im.id limit 1),
               'base_price', i.base_price, 'base_days', i.base_days, 'extra_day_price', i.extra_day_price,
               'security_deposit', i.security_deposit,
               'rent_price', public.rental_line_price(i.base_price, i.base_days, i.extra_day_price, v_days),
               'sizes', coalesce((
                  select jsonb_agg(jsonb_build_object('size', g.size, 'free_units', g.free_units, 'total_units', g.total_units)
                                   order by public.product_size_rank(g.size), g.size)
                    from (select uu.size, count(*) as total_units,
                                 coalesce(jsonb_agg(jsonb_build_object('unit_id', uu.id, 'unit_code', uu.unit_code,
                                                                       'needs_cleaning', uu.needs_cleaning)
                                                    order by uu.unit_code) filter (where uu.is_free), '[]'::jsonb) as free_units
                            from (select u.id, u.unit_code, u.size, u.needs_cleaning,
                                         public.rental_unit_free(u.id, br.r, p_exclude_booking) as is_free
                                    from public.rental_units as u
                                   where u.item_id = i.id and u.status = 'available') as uu
                           group by uu.size) as g), '[]'::jsonb)) end as j                -- fix-24
        from (select i0.id, i0.is_accessory, i0.code,                                                -- fix-24
                     row_number() over (partition by i0.is_accessory order by i0.code)
                       <= case when i0.is_accessory then 100 else 300 end as keep
                from public.rental_items as i0
               where i0.is_active
                 and (p_item_ids is null or i0.id = any(p_item_ids))
                 and (p_category_id is null or i0.category_id = p_category_id)
                 and (v_q is null or i0.code ilike '%' || v_q || '%' or i0.name ilike '%' || v_q || '%'
                      or coalesce(i0.color, '') ilike '%' || v_q || '%' or array_to_string(i0.tags, ' ') ilike '%' || v_q || '%')
             ) as cand
        join public.rental_items as i on i.id = cand.id                                              -- fix-24
        left join public.rental_categories as c on c.id = i.category_id
        cross join lateral (select public.rental_block_range(i.id, p_pickup, p_return) as r) as br
    ) as x;                                                                                          -- fix-24

  return jsonb_build_object('days', v_days, 'pickup_date', p_pickup, 'return_date', p_return, 'items', v_items,
                            'total', v_total, 'truncated', v_more);                                  -- fix-24
end;
$$;

-- =========================================================================
-- 6) ข้อมูลชุด (หน้าชุด/สถิติ) — คัดลอกจาก supabase-fix-05-rental.sql ทุกตัวอักษร + ส่วน "fix-24"
-- =========================================================================
create or replace function public.rental_item_json(p_item_id uuid, p_already_saved boolean default false)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with today as (select public.pos_bkk_today() as d)
  select jsonb_build_object(
           'id', i.id, 'code', i.code, 'name', i.name, 'category_id', i.category_id, 'category_name', c.name,
           'description', i.description, 'color', i.color, 'base_price', i.base_price, 'base_days', i.base_days,
           'extra_day_price', i.extra_day_price, 'security_deposit', i.security_deposit,
           'replacement_cost', i.replacement_cost, 'buffer_before_days', i.buffer_before_days,
           'buffer_after_days', i.buffer_after_days, 'is_accessory', i.is_accessory, 'is_public', i.is_public,
           'is_active', i.is_active, 'tags', to_jsonb(i.tags), 'created_at', i.created_at, 'updated_at', i.updated_at,
           'already_saved', coalesce(p_already_saved, false),
           'images', coalesce((
              select jsonb_agg(jsonb_build_object('id', im.id, 'path', im.path, 'sort_order', im.sort_order,
                                                  'width', im.width, 'height', im.height)
                               order by im.sort_order, im.created_at, im.id)
                from public.rental_item_images as im
               where im.item_id = i.id), '[]'::jsonb),
           'units', coalesce((
              select jsonb_agg(jsonb_build_object(
                       'id', u.id, 'unit_code', u.unit_code, 'size', u.size, 'status', u.status,
                       'needs_cleaning', u.needs_cleaning, 'condition_note', u.condition_note,
                       'has_history', exists (select 1 from public.rental_booking_lines as l where l.unit_id = u.id),
                       'next_booking', (
                          select jsonb_build_object('booking_no', b.booking_no, 'pickup_date', b.pickup_date,
                                                    'return_date', b.return_date, 'status', b.status)
                            from public.rental_booking_lines as l
                            join public.rental_bookings as b on b.id = l.booking_id
                           where l.unit_id = u.id
                             and l.blocking
                             and b.status in ('pending', 'confirmed', 'picked_up')
                             and b.return_date >= (select d from today)
                           order by b.pickup_date, b.booking_no
                           limit 1))
                     order by public.product_size_rank(u.size), u.size, u.unit_code)
                from public.rental_units as u
               where u.item_id = i.id), '[]'::jsonb),
           'sizes', coalesce((
              select jsonb_agg(z.size order by public.product_size_rank(z.size), z.size)
                from (select distinct u.size from public.rental_units as u
                       where u.item_id = i.id and u.status = 'available') as z), '[]'::jsonb),
           'stats', (
              select jsonb_build_object(
                       'bookings_total', count(distinct b.id) filter (where b.status not in ('cancelled', 'expired')),
                       -- fix-24: รายได้ค่าเช่า = หลังหักส่วนลดของการจอง (เฉลี่ยส่วนลดตามค่าเช่าแต่ละชิ้น) ; revenue_gross = ตามราคาชุดก่อนหักส่วนลด
                       'revenue_total', coalesce(sum(greatest(0, l.rent_price
                                                  - coalesce(round(b.discount * l.rent_price / nullif(b.rent_total, 0), 2), 0)))
                                                 filter (where b.status in ('picked_up', 'returned', 'completed')), 0), -- fix-24
                       'revenue_gross', coalesce(sum(l.rent_price) filter (where b.status in ('picked_up', 'returned', 'completed')), 0), -- fix-24
                       -- fix-24: ชุดที่ยังไม่คืน (เลยกำหนด) นับวันเช่าถึงวันนี้ — แบบเดียวกับรายงาน/ปฏิทินชุด
                       'days_rented_90d', coalesce(sum(greatest(0,
                            least(case when b.status = 'picked_up' then greatest(b.return_date, (select d from today))
                                       else coalesce(b.returned_on, b.return_date) end, (select d from today)) -- fix-24
                            - greatest(b.pickup_date, (select d from today) - 89) + 1))
                            filter (where b.status in ('picked_up', 'returned', 'completed')), 0))
                from public.rental_booking_lines as l
                join public.rental_bookings as b on b.id = l.booking_id
               where l.item_id = i.id))
    from public.rental_items as i
    left join public.rental_categories as c on c.id = i.category_id
   where i.id = p_item_id
$$;

-- =========================================================================
-- 7) รายงานร้านเช่า — คัดลอกจาก supabase-fix-06-rental-online.sql ทุกตัวอักษร + ส่วน "fix-24" (รายได้ค่าเช่ารายชุดหลังหักส่วนลด)
-- =========================================================================
create or replace function public.rental_report(p_from date, p_to date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := public.pos_bkk_today();
  v_start timestamptz;
  v_end timestamptz;
  v_span integer;
  v_income jsonb;
  v_charges jsonb;
  v_bookings jsonb;
  v_items jsonb;
  v_security jsonb;
begin
  perform public.rental_require(true);
  perform public.pos_check_range(p_from, p_to);
  perform public.rental_expire_pending();
  v_span := p_to - p_from + 1;
  select x.p_start into v_start from public.pos_day_bounds(p_from) as x;
  select x.p_end into v_end from public.pos_day_bounds(p_to) as x;

  -- เงินที่ยืนยันแล้วและไม่ถูกยกเลิกในช่วง (วันตามเวลาไทย) — ผลต่อรายรับ: ชำระ/หักประกัน = +, คืนเงิน = −
  with pay as (
    select public.pos_bkk_day(p.confirmed_at) as day, p.kind, p.method, p.amount,
           case p.kind when 'refund' then -p.amount
                       when 'payment' then p.amount
                       when 'security_apply' then p.amount
                       else 0 end as income
      from public.rental_payments as p
     where p.confirmed_at >= v_start and p.confirmed_at < v_end
       and p.status = 'confirmed' and p.voided_at is null
  )
  select jsonb_build_object(
           'by_day', coalesce((
              select jsonb_agg(jsonb_build_object('day', d.day, 'payment', d.pay, 'refund', d.ref, 'net', d.pay - d.ref)
                               order by d.day)
                from (select g.day,
                             coalesce((select sum(r.amount) from pay as r
                                        where r.day = g.day and r.kind in ('payment', 'security_apply')), 0) as pay,
                             coalesce((select sum(r.amount) from pay as r
                                        where r.day = g.day and r.kind = 'refund'), 0) as ref
                        from (select p_from + s.n as day from generate_series(0, v_span - 1) as s(n)) as g) as d), '[]'::jsonb),
           'by_method', jsonb_build_object(
              'cash', coalesce(sum(pay.income) filter (where pay.method = 'cash'), 0),
              'transfer', coalesce(sum(pay.income) filter (where pay.method = 'transfer'), 0),
              'promptpay', coalesce(sum(pay.income) filter (where pay.method = 'promptpay'), 0),
              'credit', coalesce(sum(pay.income) filter (where pay.method = 'credit'), 0),
              'security_apply', coalesce(sum(pay.amount) filter (where pay.kind = 'security_apply'), 0)),
           'total_payment', coalesce(sum(pay.amount) filter (where pay.kind in ('payment', 'security_apply')), 0),
           'total_refund', coalesce(sum(pay.amount) filter (where pay.kind = 'refund'), 0),
           'total_net', coalesce(sum(pay.income), 0))
    into v_income
    from pay;

  -- เงินประกันเข้า-ออกในช่วง (ไม่ใช่รายรับ — แสดงแยกให้ตรวจเงินสดในลิ้นชัก)
  select jsonb_build_object(
           'received', coalesce(sum(p.amount) filter (where p.kind = 'security_in'), 0),
           'returned', coalesce(sum(p.amount) filter (where p.kind = 'security_out'), 0),
           'applied', coalesce(sum(p.amount) filter (where p.kind = 'security_apply'), 0))
    into v_security
    from public.rental_payments as p
   where p.confirmed_at >= v_start and p.confirmed_at < v_end
     and p.status = 'confirmed' and p.voided_at is null;

  select jsonb_build_object(
           'late', coalesce(sum(ch.amount) filter (where ch.kind = 'late'), 0),
           'damage', coalesce(sum(ch.amount) filter (where ch.kind = 'damage'), 0),
           'lost', coalesce(sum(ch.amount) filter (where ch.kind = 'lost'), 0),
           'cleaning', coalesce(sum(ch.amount) filter (where ch.kind = 'cleaning'), 0),
           'delivery', coalesce(sum(ch.amount) filter (where ch.kind = 'delivery'), 0),
           'other', coalesce(sum(ch.amount) filter (where ch.kind = 'other'), 0),
           'total', coalesce(sum(ch.amount), 0))
    into v_charges
    from public.rental_charges as ch
   where ch.created_at >= v_start and ch.created_at < v_end and ch.voided_at is null;

  select jsonb_build_object(
           'created', (select count(*) from public.rental_bookings as b where b.created_at >= v_start and b.created_at < v_end),
           'completed', (select count(*) from public.rental_bookings as b
                          where b.status = 'completed' and b.completed_at >= v_start and b.completed_at < v_end),
           'cancelled', (select count(*) from public.rental_bookings as b
                          where b.status = 'cancelled' and b.cancelled_at >= v_start and b.cancelled_at < v_end),
           'expired', (select count(*) from public.rental_bookings as b
                        where b.status = 'expired' and b.expires_at >= v_start and b.expires_at < v_end),
           'no_show', (select count(*) from public.rental_bookings as b
                        where b.status = 'no_show' and b.cancelled_at >= v_start and b.cancelled_at < v_end),
           'picked_up', (select count(*) from public.rental_bookings as b
                          where b.picked_up_at >= v_start and b.picked_up_at < v_end),
           'by_source', (select jsonb_build_object(
                                  'walkin', count(*) filter (where b.source = 'walkin'),
                                  'online', count(*) filter (where b.source = 'online'),
                                  'phone', count(*) filter (where b.source = 'phone'),
                                  'line', count(*) filter (where b.source = 'line'),
                                  'other', count(*) filter (where b.source = 'other'))
                           from public.rental_bookings as b where b.created_at >= v_start and b.created_at < v_end))
    into v_bookings;

  -- ชุดยอดนิยม: รายได้ค่าเช่า (วันรับชุดในช่วง), วันที่ถูกเช่าจริงในช่วง, อัตราการใช้ = วันถูกเช่า ÷ (ชิ้นที่ยังใช้ × วันในช่วง)
  select coalesce(jsonb_agg(z.j order by z.rev desc, z.days_rented desc, z.code), '[]'::jsonb) into v_items
    from (
      select st.code, st.rev, st.days_rented,
             jsonb_build_object(
               'item_id', st.id, 'code', st.code, 'name', st.name, 'is_accessory', st.is_accessory,
               'units', st.units, 'bookings', st.bookings, 'rent_revenue', st.rev, 'days_rented', st.days_rented,
               'rent_revenue_gross', st.rev_gross, -- fix-24
               'utilization_pct', case when st.units > 0
                                       then round(st.days_rented * 100.0 / (st.units * v_span), 1) else 0 end) as j
        from (
          select i.id, i.code, i.name, i.is_accessory,
                 (select count(*) from public.rental_units as u where u.item_id = i.id and u.status <> 'retired')::integer as units,
                 coalesce(rv.bookings, 0)::integer as bookings,
                 coalesce(rv.rev, 0) as rev,
                 coalesce(rv.rev_gross, 0) as rev_gross, -- fix-24
                 coalesce(dr.days_rented, 0)::integer as days_rented
            from public.rental_items as i
            left join lateral (
              -- fix-24: รายได้ค่าเช่า = หลังหักส่วนลดของการจอง (เฉลี่ยส่วนลดตามค่าเช่าแต่ละชิ้น) ; rev_gross = ตามราคาชุดก่อนหักส่วนลด
              select count(distinct l.booking_id) as bookings,
                     sum(greatest(0, l.rent_price
                                  - coalesce(round(b.discount * l.rent_price / nullif(b.rent_total, 0), 2), 0))) as rev, -- fix-24
                     sum(l.rent_price) as rev_gross -- fix-24
                from public.rental_booking_lines as l
                join public.rental_bookings as b on b.id = l.booking_id
               where l.item_id = i.id
                 and b.status in ('picked_up', 'returned', 'completed')
                 and b.pickup_date between p_from and p_to) as rv on true
            left join lateral (
              select sum(greatest(0,
                       least(case when b.status = 'picked_up' then greatest(b.return_date, v_today)
                                  else coalesce(b.returned_on, b.return_date) end, p_to)
                       - greatest(b.pickup_date, p_from) + 1)) as days_rented
                from public.rental_booking_lines as l
                join public.rental_bookings as b on b.id = l.booking_id
               where l.item_id = i.id
                 and l.status in ('picked_up', 'returned', 'lost')
                 and b.status in ('picked_up', 'returned', 'completed')) as dr on true
           where i.is_active or coalesce(rv.rev_gross, 0) > 0 or coalesce(dr.days_rented, 0) > 0 -- fix-24 (ชุดที่แสดงเท่าเดิม)
        ) as st
       order by st.rev desc, st.days_rented desc, st.code
       limit 50
    ) as z;

  return jsonb_build_object(
    'from', p_from, 'to', p_to, 'days', v_span,
    'income', v_income,
    'security', v_security,
    'charges', v_charges,
    'bookings', v_bookings,
    'items', v_items,
    'security_held_total', (select coalesce(sum(b.security_held), 0) from public.rental_bookings as b),
    'overdue_count', (select count(*) from public.rental_bookings as b where b.status = 'picked_up' and b.return_date < v_today),
    -- ยอดที่ลูกค้ายังค้าง (เฉพาะการจองที่ยังไม่ปิด/ไม่ยกเลิก) และยอดที่ร้านต้องคืน (รับเงินเกิน)
    'outstanding_due_total', (select coalesce(sum(greatest(b.due, 0)), 0) from public.rental_bookings as b
                               where b.status in ('pending', 'confirmed', 'picked_up', 'returned')),
    'overpaid_total', (select coalesce(sum(greatest(-b.due, 0)), 0) from public.rental_bookings as b
                        where b.status in ('pending', 'confirmed', 'picked_up', 'returned')));
end;
$$;

-- =========================================================================
-- 8) บันทึกชุด + ชิ้น — คัดลอกจาก supabase-fix-05-rental.sql ทุกตัวอักษร + ส่วน "fix-24" (ใช้รหัสชิ้นที่ลบ/สลับรหัสได้)
-- =========================================================================
create or replace function public.rental_save_item(p_item jsonb, p_units jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.rental_settings;
  it public.rental_items%rowtype;
  v_new boolean;
  v_id uuid;
  v_client uuid;
  v_found uuid;
  v_ts text;
  v_expected timestamptz;
  v_elem jsonb;
  v_tags text[];
  v_tag text;
  v_units jsonb := '[]'::jsonb;
  v_unit_ids uuid[] := '{}';
  v_codes text[] := '{}';
  v_uid2 uuid;
  v_code text;
  v_size text;
  v_status text;
  v_note text;
  u public.rental_units%rowtype;
  v_n integer;
  r record;
  v_freed uuid[] := '{}'; -- fix-24: ชิ้นของชุดนี้ที่รหัสเดิมจะว่างหลังบันทึก (ถูกลบ / เปลี่ยนรหัส)
begin
  perform public.rental_require(true);
  if p_item is null or jsonb_typeof(p_item) <> 'object' then
    raise exception 'ข้อมูลชุดไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
  end if;
  if p_units is null or jsonb_typeof(p_units) <> 'array' then
    raise exception 'ข้อมูลชิ้นชุดไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
  end if;
  if jsonb_array_length(p_units) > 200 then
    raise exception 'ชุดหนึ่งแบบมีได้ไม่เกิน 200 ชิ้น';
  end if;
  s := public.rental_settings_row();

  v_id := public.product_json_uuid(p_item -> 'id', 'รหัสชุด');
  v_client := public.product_json_uuid(p_item -> 'client_id', 'รหัสคำขอ');
  v_new := v_id is null;

  if v_new then
    -- กดบันทึกซ้ำ (เน็ตหลุด) → คืนชุดที่สร้างไว้แล้ว ไม่สร้างซ้ำ
    if v_client is not null then
      select i.id into v_found from public.rental_items as i where i.client_id = v_client;
      if found then
        return public.rental_item_json(v_found, true);
      end if;
    end if;
    it.is_accessory := false;
    it.is_public := true;
    it.is_active := true;
    it.extra_day_price := 0;
    it.security_deposit := 0;
    it.replacement_cost := 0;
    it.tags := '{}';
  else
    select i.* into it from public.rental_items as i where i.id = v_id for update;
    if not found then
      raise exception 'ไม่พบชุดนี้ (อาจถูกลบไปแล้ว) กรุณาโหลดหน้าใหม่';
    end if;
    v_ts := public.product_json_text(p_item -> 'updated_at', 'เวลาแก้ไขล่าสุด');
    if v_ts is null then
      raise exception 'ข้อมูลชุดไม่ครบ กรุณาโหลดหน้าใหม่';
    end if;
    begin
      v_expected := v_ts::timestamptz;
    exception when others then
      raise exception 'ข้อมูลชุดไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
    end;
    if v_expected <> it.updated_at then
      raise exception 'ชุดนี้ถูกแก้ไขจากเครื่องอื่น กรุณาโหลดหน้าใหม่แล้วแก้อีกครั้ง';
    end if;
  end if;

  if v_new or p_item ? 'code' then
    it.code := public.rental_json_text(p_item -> 'code', 'รหัสชุด', 30);
    if it.code is null then
      raise exception 'กรุณาใส่รหัสชุด';
    end if;
    if it.code !~ '^[!-~]{1,30}$' then
      raise exception 'รหัสชุดใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข และเครื่องหมาย (ห้ามมีช่องว่าง)';
    end if;
    if exists (select 1 from public.rental_items as i where lower(i.code) = lower(it.code) and i.id is distinct from v_id) then
      raise exception 'รหัสชุด % ซ้ำกับชุดอื่น', it.code;
    end if;
  end if;
  if v_new or p_item ? 'name' then
    it.name := public.rental_json_text(p_item -> 'name', 'ชื่อชุด', 150);
    if it.name is null then
      raise exception 'กรุณาใส่ชื่อชุด';
    end if;
  end if;
  if v_new or p_item ? 'category_id' then
    it.category_id := public.product_json_uuid(p_item -> 'category_id', 'หมวดชุด');
    if it.category_id is not null and not exists (select 1 from public.rental_categories as c where c.id = it.category_id) then
      raise exception 'ไม่พบหมวดที่เลือก (อาจถูกลบไปแล้ว) กรุณาโหลดหน้าใหม่';
    end if;
  end if;
  if v_new or p_item ? 'description' then
    it.description := public.rental_json_text(p_item -> 'description', 'รายละเอียดชุด', 3000);
  end if;
  if v_new or p_item ? 'color' then
    it.color := public.rental_json_text(p_item -> 'color', 'สี', 60);
  end if;
  if v_new or p_item ? 'base_price' then
    it.base_price := public.rental_json_money(p_item -> 'base_price', 'ค่าเช่า', true);
    if it.base_price is null then
      raise exception 'กรุณาใส่ค่าเช่า';
    end if;
  end if;
  if v_new or p_item ? 'base_days' then
    it.base_days := coalesce(public.rental_json_int(p_item -> 'base_days', 'จำนวนวันเช่าพื้นฐาน', 1, 60), s.default_base_days);
  end if;
  if p_item ? 'extra_day_price' then
    it.extra_day_price := coalesce(public.rental_json_money(p_item -> 'extra_day_price', 'ค่าเช่าวันเพิ่ม', true), 0);
  end if;
  if p_item ? 'security_deposit' then
    it.security_deposit := coalesce(public.rental_json_money(p_item -> 'security_deposit', 'ค่าประกันชุด', true), 0);
  end if;
  if p_item ? 'replacement_cost' then
    it.replacement_cost := coalesce(public.rental_json_money(p_item -> 'replacement_cost', 'ค่าชดเชยกรณีสูญหาย', true), 0);
  end if;
  if v_new or p_item ? 'buffer_before_days' then
    it.buffer_before_days := public.rental_json_int(p_item -> 'buffer_before_days', 'วันเตรียมชุดก่อนรับ', 0, 14);
  end if;
  if v_new or p_item ? 'buffer_after_days' then
    it.buffer_after_days := public.rental_json_int(p_item -> 'buffer_after_days', 'วันซัก/ตรวจชุดหลังคืน', 0, 14);
  end if;
  if p_item ? 'is_accessory' then
    it.is_accessory := coalesce(public.product_json_bool(p_item -> 'is_accessory', 'ประเภทเครื่องประดับ'), false);
  end if;
  if p_item ? 'is_public' then
    it.is_public := coalesce(public.product_json_bool(p_item -> 'is_public', 'การแสดงบนหน้าจองออนไลน์'), true);
  end if;
  if p_item ? 'is_active' then
    it.is_active := coalesce(public.product_json_bool(p_item -> 'is_active', 'สถานะเปิดให้เช่า'), true);
  end if;
  if p_item ? 'tags' then
    v_tags := '{}';
    if jsonb_typeof(p_item -> 'tags') = 'array' then
      if jsonb_array_length(p_item -> 'tags') > 20 then
        raise exception 'ใส่แท็กได้ไม่เกิน 20 แท็ก';
      end if;
      for v_elem in select e.elem from jsonb_array_elements(p_item -> 'tags') as e(elem)
      loop
        v_tag := public.rental_json_text(v_elem, 'แท็ก', 30);
        if v_tag is not null and not exists (select 1 from unnest(v_tags) as t(x) where lower(t.x) = lower(v_tag)) then
          v_tags := v_tags || v_tag;
        end if;
      end loop;
    elsif jsonb_typeof(p_item -> 'tags') <> 'null' then
      raise exception 'แท็กไม่ถูกต้อง';
    end if;
    it.tags := v_tags;
  end if;

  -- ----- ตรวจรายการชิ้นทั้งหมดก่อนเขียน -----
  for v_elem in select e.elem from jsonb_array_elements(p_units) as e(elem)
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'ข้อมูลชิ้นชุดไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
    end if;
    v_uid2 := public.product_json_uuid(v_elem -> 'id', 'รหัสชิ้น');
    u := null;
    if v_uid2 is not null then
      if v_new then
        raise exception 'ข้อมูลชิ้นชุดไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
      end if;
      select x.* into u from public.rental_units as x where x.id = v_uid2 and x.item_id = v_id;
      if not found then
        raise exception 'ไม่พบชิ้นนี้ในชุด (อาจถูกลบไปแล้ว) กรุณาโหลดหน้าใหม่';
      end if;
      if v_uid2 = any(v_unit_ids) then
        raise exception 'มีชิ้นซ้ำกันในรายการ กรุณาโหลดหน้าใหม่';
      end if;
      v_unit_ids := v_unit_ids || v_uid2;
    end if;
    v_code := public.rental_json_text(v_elem -> 'unit_code', 'รหัสชิ้น', 40);
    if v_code is not null then
      if v_code !~ '^[!-~]{1,40}$' then
        raise exception 'รหัสชิ้น "%" ใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข และเครื่องหมาย (ห้ามมีช่องว่าง)', v_code;
      end if;
      if lower(v_code) = any(v_codes) then
        raise exception 'รหัสชิ้น % ซ้ำกันในรายการ', v_code;
      end if;
      -- fix-24: ตรวจซ้ำกับชิ้นอื่นในฐานข้อมูลย้ายไปตรวจหลังอ่านรายการครบ (ดูด้านล่าง)
      v_codes := v_codes || lower(v_code);
    end if;
    if v_elem ? 'size' or u.id is null then
      v_size := public.rental_json_text(v_elem -> 'size', 'ไซส์', 20);
    else
      v_size := u.size;
    end if;
    v_status := coalesce(public.rental_json_text(v_elem -> 'status', 'สถานะชิ้น', 20), u.status, 'available');
    if v_status not in ('available', 'maintenance', 'retired') then
      raise exception 'สถานะชิ้นไม่ถูกต้อง';
    end if;
    if v_elem ? 'condition_note' or u.id is null then
      v_note := public.rental_json_text(v_elem -> 'condition_note', 'หมายเหตุสภาพชิ้น', 500);
    else
      v_note := u.condition_note;
    end if;
    v_units := v_units || jsonb_build_array(jsonb_build_object('id', v_uid2, 'unit_code', v_code, 'size', v_size,
                                                               'status', v_status, 'condition_note', v_note));
  end loop;

  -- fix-24: รหัสชิ้นซ้ำกับชิ้นอื่น — ไม่นับชิ้นของชุดนี้ที่รหัสเดิมจะว่างในการบันทึกครั้งนี้
  --   (ลบออกจากรายการ หรือเปลี่ยนรหัส) → ใส่รหัสของชิ้นที่ลบให้ชิ้นใหม่ / สลับรหัส 2 ชิ้นได้ในครั้งเดียว
  --   (เดิมตรวจกับข้อมูลก่อนลบ/ก่อนเปลี่ยน → ขึ้น "ซ้ำกับชิ้นอื่น" ทั้งที่ไม่ซ้ำจริง)
  if not v_new then
    v_freed := array(
      select x.id
        from public.rental_units as x
       where x.item_id = v_id
         and (not (x.id = any(v_unit_ids))
              or exists (select 1 from jsonb_array_elements(v_units) as e(elem)
                          where e.elem ->> 'id' = x.id::text
                            and e.elem ->> 'unit_code' is not null
                            and lower(e.elem ->> 'unit_code') <> lower(x.unit_code))));
  end if;
  for v_elem in select e.elem from jsonb_array_elements(v_units) as e(elem) where e.elem ->> 'unit_code' is not null
  loop
    v_code := v_elem ->> 'unit_code';
    if exists (select 1 from public.rental_units as x
                where lower(x.unit_code) = lower(v_code)
                  and x.id::text is distinct from (v_elem ->> 'id')
                  and not (x.id = any(v_freed))) then
      raise exception 'รหัสชิ้น % ซ้ำกับชิ้นอื่น', v_code;
    end if;
  end loop;

  -- ----- เขียนแบบชุด -----
  begin
    if v_new then
      insert into public.rental_items as i
        (client_id, code, name, category_id, description, color, base_price, base_days, extra_day_price, security_deposit,
         replacement_cost, buffer_before_days, buffer_after_days, is_accessory, is_public, is_active, tags)
      values
        (v_client, it.code, it.name, it.category_id, it.description, it.color, it.base_price, it.base_days,
         it.extra_day_price, it.security_deposit, it.replacement_cost, it.buffer_before_days, it.buffer_after_days,
         it.is_accessory, it.is_public, it.is_active, it.tags)
      returning i.id into v_id;
    else
      update public.rental_items as i
         set code = it.code, name = it.name, category_id = it.category_id, description = it.description, color = it.color,
             base_price = it.base_price, base_days = it.base_days, extra_day_price = it.extra_day_price,
             security_deposit = it.security_deposit, replacement_cost = it.replacement_cost,
             buffer_before_days = it.buffer_before_days, buffer_after_days = it.buffer_after_days,
             is_accessory = it.is_accessory, is_public = it.is_public, is_active = it.is_active, tags = it.tags
       where i.id = v_id;
    end if;
  exception when unique_violation then
    if v_new and v_client is not null then
      select i.id into v_found from public.rental_items as i where i.client_id = v_client;
      if found then
        return public.rental_item_json(v_found, true);
      end if;
    end if;
    raise exception 'รหัสชุด % ซ้ำกับชุดอื่น', it.code;
  end;

  -- ----- ชิ้นที่หายไปจากรายการ: ลบได้เฉพาะชิ้นที่ไม่เคยถูกจอง -----
  for r in
    select x.id, x.unit_code
      from public.rental_units as x
     where x.item_id = v_id and not (x.id = any(v_unit_ids))
     order by x.unit_code
  loop
    if exists (select 1 from public.rental_booking_lines as l where l.unit_id = r.id) then
      raise exception 'ชิ้น % มีประวัติการเช่า ใช้สถานะเลิกใช้แทน', r.unit_code;
    end if;
    delete from public.rental_units as x where x.id = r.id;
  end loop;

  -- ----- แก้ชิ้นเดิม แล้วเพิ่มชิ้นใหม่ (รหัสอัตโนมัติ = เลขถัดไปที่ยังไม่มีใครใช้) -----
  begin
    -- fix-24: ชิ้นที่เปลี่ยนรหัส → พักเป็นรหัสชั่วคราว (ไม่ซ้ำแน่นอน) ก่อน แล้วค่อยใส่รหัสใหม่
    --   (ดัชนีรหัสไม่ซ้ำตรวจทันทีทีละแถว — สลับรหัส 2 ชิ้นตรงๆ จะชนกันเองกลางทาง)
    update public.rental_units as x
       set unit_code = '~' || replace(x.id::text, '-', '')
     where x.item_id = v_id
       and x.id = any(v_freed)
       and x.id = any(v_unit_ids);
    for v_elem in select e.elem from jsonb_array_elements(v_units) as e(elem) where e.elem ->> 'id' is not null
    loop
      update public.rental_units as x
         set unit_code = coalesce(v_elem ->> 'unit_code', x.unit_code),
             size = v_elem ->> 'size',
             status = v_elem ->> 'status',
             condition_note = v_elem ->> 'condition_note'
       where x.id = (v_elem ->> 'id')::uuid;
    end loop;
    v_n := 0;
    for v_elem in select e.elem from jsonb_array_elements(v_units) as e(elem) where e.elem ->> 'id' is null
    loop
      v_code := v_elem ->> 'unit_code';
      if v_code is null then
        loop
          v_n := v_n + 1;
          v_code := it.code || '-' || lpad(v_n::text, 2, '0');
          exit when not exists (select 1 from public.rental_units as x where lower(x.unit_code) = lower(v_code))
                and not (lower(v_code) = any(v_codes));
        end loop;
      end if;
      insert into public.rental_units (item_id, unit_code, size, status, condition_note)
      values (v_id, v_code, v_elem ->> 'size', v_elem ->> 'status', v_elem ->> 'condition_note');
    end loop;
  exception when unique_violation then
    raise exception 'รหัสชิ้นซ้ำกับชิ้นอื่น กรุณาตรวจรหัสชิ้นแล้วบันทึกอีกครั้ง';
  end;

  return public.rental_item_json(v_id, false);
end;
$$;

-- =========================================================================
-- 9) สิทธิ์เดิม (เหมือน fix-05 / fix-06) — ตัวช่วยภายใน: ไม่มีใครเรียกตรงได้ ; ฟังก์ชันของหน้าจอ: ผู้ใช้ที่ล็อกอิน (ตรวจสิทธิ์ร้านเช่าข้างใน)
-- =========================================================================
revoke all on function public.rental_line_busy_range(daterange, text, uuid) from public, anon, authenticated;
revoke all on function public.rental_item_json(uuid, boolean) from public, anon, authenticated;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.rental_pickup(uuid, jsonb)',
    'public.rental_extend(uuid, date, boolean)',
    'public.rental_return(uuid, jsonb)',
    'public.rental_find_units(date, date, uuid[], text, uuid, uuid)',
    'public.rental_save_item(jsonb, jsonb)',
    'public.rental_report(date, date)'
  ]
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$$;

notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'รับชุดก่อนวันนัด: ตรวจชิ้นว่าง + กันชิ้นตั้งแต่วันนี้ (วันนัดรับและค่าเช่าคงเดิม)',
        (select case when p.prosrc like '%fix-24%' and p.prosrc like '%early_from%' and p.prosrc like '%rental_unit_free%'
                      and p.prosrc not like '%set pickup_date%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p where p.oid = 'public.rental_pickup(uuid, jsonb)'::regprocedure)),
    (2, 'ชิ้นที่ลูกค้ารับไปแล้วไม่ว่างตั้งแต่วันนี้ (ทดลองคำนวณ ไม่บันทึกอะไร)',
        (select case when lower(public.rental_line_busy_range(daterange(public.pos_bkk_today() + 10, public.pos_bkk_today() + 13, '[)'),
                                                              'picked_up', null::uuid)) = public.pos_bkk_today()
                      and public.rental_line_busy_range(daterange(public.pos_bkk_today() + 10, public.pos_bkk_today() + 13, '[)'),
                                                        'booked', null::uuid)
                          = daterange(public.pos_bkk_today() + 10, public.pos_bkk_today() + 13, '[)')
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end)),
    (3, 'เปลี่ยนวันคืน / รับคืนชุด: รองรับการจองที่รับก่อนวันนัด',
        (select case when count(*) = 2 then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in ('public.rental_extend(uuid, date, boolean)'::regprocedure, 'public.rental_return(uuid, jsonb)'::regprocedure)
            and p.prosrc like '%fix-24%')),
    (4, 'หน้าจองชุดใหม่: ชุด 300 + เครื่องประดับ 100 แบบ และบอกเมื่อรายการถูกตัด',
        (select case when p.prosrc like '%''truncated''%' and p.prosrc like '%partition by i0.is_accessory%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p where p.oid = 'public.rental_find_units(date, date, uuid[], text, uuid, uuid)'::regprocedure)),
    (5, 'รายได้ค่าเช่ารายชุดหลังหักส่วนลด (รายงาน + หน้าชุด) + วันที่ถูกเช่าของชุดที่เลยกำหนดคืน',
        (select case when count(*) filter (where p.oid = 'public.rental_report(date, date)'::regprocedure
                                             and p.prosrc like '%rent_revenue_gross%') = 1
                      and count(*) filter (where p.oid = 'public.rental_item_json(uuid, boolean)'::regprocedure
                                             and p.prosrc like '%revenue_gross%' and p.prosrc like '%greatest(b.return_date%') = 1
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in ('public.rental_report(date, date)'::regprocedure, 'public.rental_item_json(uuid, boolean)'::regprocedure))),
    (6, 'บันทึกชุด: ใช้รหัสของชิ้นที่ลบ / สลับรหัสชิ้นได้',
        (select case when p.prosrc like '%v_freed%' then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p where p.oid = 'public.rental_save_item(jsonb, jsonb)'::regprocedure)),
    (7, 'สิทธิ์: ฟังก์ชันของหน้าจอ 6 ตัว = ผู้ใช้ที่ล็อกอินเท่านั้น ; ตัวช่วย 2 ตัวเรียกตรงไม่ได้',
        (select case when count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                             and not has_function_privilege('anon', p.oid, 'EXECUTE')
                                             and p.proname in ('rental_pickup', 'rental_extend', 'rental_return', 'rental_find_units',
                                                               'rental_save_item', 'rental_report')) = 6
                      and count(*) filter (where (has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                                  or has_function_privilege('anon', p.oid, 'EXECUTE'))
                                             and p.proname in ('rental_line_busy_range', 'rental_item_json')) = 0
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace
            and p.proname in ('rental_pickup', 'rental_extend', 'rental_return', 'rental_find_units', 'rental_save_item',
                              'rental_report', 'rental_line_busy_range', 'rental_item_json')))
  ) as x(ord, item, value)
 order by x.ord;
