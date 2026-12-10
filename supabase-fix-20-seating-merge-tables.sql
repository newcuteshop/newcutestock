-- =========================================================================
-- supabase-fix-20-seating-merge-tables.sql — ร้านผังงานแต่ง: รวมโต๊ะ / แยกโต๊ะ
--
-- บอสสั่ง 10/12/2569 "เพิ่มปุ่มรวมโต๊ะด้วย โดยคลิกที่โต๊ะที่จะรวม การรวมโต๊ะได้ต้องเป็นโต๊ะรูปทรงเดียวกัน
--   ส่วนหมายเลขโต๊ะก็จะขึ้นว่า c22,c23 แล้วสามารถกดแยกโต๊ะได้อีกครั้ง แล้วเมนูผังสถานที่ก็ต้องเปลี่ยนไปตามนี้ด้วย"
--
-- ไฟล์นี้ทำอะไร
--   seat_check_layout (ตัวตรวจผังก่อนบันทึก — ทั้งผังของงานและผังสถานที่) คัดลอกจาก supabase-fix-14-seating-seatnumbers.sql
--   ทุกตัวอักษร + ส่วน "fix-20": เก็บช่อง merge ของโต๊ะไว้ (เดิมตัวตรวจทิ้งช่องที่ไม่รู้จัก → รวมโต๊ะแล้วหายตอนบันทึก)
--   - โต๊ะที่รวมกันยังเป็นโต๊ะของตัวเอง: แขก เก้าอี้ เลขที่นั่ง ไม่เปลี่ยน ; แยกโต๊ะ = เอา merge ออก + กลับตำแหน่งเดิม
--   - หน้าแขกไม่เปลี่ยน (แขกเห็นรหัสโต๊ะของตัวเองเหมือนเดิม) ; ไม่มีตาราง/ฟังก์ชันใหม่ ; ไม่แก้ข้อมูลงานไหนตอนรัน
--
-- สำคัญ: แอปรุ่นใหม่มีปุ่ม "รวมโต๊ะ" แล้ว — ยังไม่รันไฟล์นี้ = กดรวมแล้วแอปบอกให้รันไฟล์นี้ก่อน (ไม่บันทึก ไม่พัง)
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-12 ถึง fix-19 มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน fix-12 หรือ fix-14 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย (ไฟล์เหล่านั้นเขียนตัวตรวจผังกลับเป็นแบบเดิม)
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน
-- =========================================================================
do $$
begin
  if to_regprocedure('public.seat_check_layout(jsonb)') is null
     or to_regprocedure('public.seat_check_seatno(jsonb, text, text, integer)') is null
     or to_regprocedure('public.seat_held_chairs(public.seat_parties, boolean)') is null then
    raise exception 'ต้องรัน supabase-fix-12 ถึง supabase-fix-19 ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) ตรวจผัง — คัดลอกจาก supabase-fix-14-seating-seatnumbers.sql ทุกตัวอักษร + ส่วน "fix-20" (รวมโต๊ะ)
-- =========================================================================
create or replace function public.seat_check_layout(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_types text[] := public.seat_item_types();
  v_room_w numeric;
  v_room_d numeric;
  v_grid numeric;
  v_rot integer;
  v_bg jsonb;
  v_b jsonb;
  v_items jsonb := '[]'::jsonb;
  v_it jsonb;
  v_n integer;
  v_i integer := 0;
  v_where text;
  v_type text;
  v_id text;
  v_ids text[] := '{}';
  v_codes text[] := '{}';
  v_code text;
  v_num integer;
  v_prefix text;
  v_name text;
  v_out jsonb;
  v_r numeric;
  v_txt text;
  v_where2 text; -- fix-14
  v_m jsonb;      -- fix-20
  v_r2 numeric;   -- fix-20
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ผังไม่ถูกต้อง';
  end if;
  if pg_column_size(p) > 600000 then
    raise exception 'ผังใหญ่เกินไป (สูงสุดประมาณ 600 KB) — ลดจำนวนรายการหรือข้อความในผัง';
  end if;
  if p ? 'v' and p -> 'v' <> '1'::jsonb then
    raise exception 'ผังไม่ถูกต้อง (รุ่นของผังไม่รองรับ)';
  end if;
  if jsonb_typeof(p -> 'room') is distinct from 'object' then
    raise exception 'ผังไม่ถูกต้อง: ไม่มีขนาดพื้นที่';
  end if;
  v_room_w := public.seat_layout_num(p -> 'room' -> 'w', 'ขนาดพื้นที่', 'ความกว้าง (เมตร)', 2, 300, true);
  v_room_d := public.seat_layout_num(p -> 'room' -> 'd', 'ขนาดพื้นที่', 'ความลึก (เมตร)', 2, 300, true);
  v_grid := coalesce(public.seat_layout_num(p -> 'grid', 'ผัง', 'ระยะตาราง (เมตร)', 0.1, 5, false), 0.5);
  v_rot := coalesce(public.seat_layout_int(p -> 'view_rot', 'ผัง', 'มุมมองของแขก', 0, 270, false), 0);
  if v_rot not in (0, 90, 180, 270) then
    raise exception 'ผัง: มุมมองของแขกต้องเป็น 0, 90, 180 หรือ 270 องศา';
  end if;

  v_b := p -> 'bg';
  if v_b is null or jsonb_typeof(v_b) = 'null' then
    v_bg := null;
  elsif jsonb_typeof(v_b) <> 'object' then
    raise exception 'รูปพื้นหลังไม่ถูกต้อง';
  else
    v_txt := v_b ->> 'path';
    if jsonb_typeof(v_b -> 'path') is distinct from 'string' or v_txt !~ '^bg/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$' then
      raise exception 'รูปพื้นหลังไม่ถูกต้อง (ที่อยู่ไฟล์)';
    end if;
    v_bg := jsonb_build_object(
      'path', v_txt,
      'x', public.seat_layout_num(v_b -> 'x', 'รูปพื้นหลัง', 'ตำแหน่ง x', -1000, 1000, true),
      'y', public.seat_layout_num(v_b -> 'y', 'รูปพื้นหลัง', 'ตำแหน่ง y', -1000, 1000, true),
      'w', public.seat_layout_num(v_b -> 'w', 'รูปพื้นหลัง', 'ความกว้าง', 0.001, 2000, true),
      'h', public.seat_layout_num(v_b -> 'h', 'รูปพื้นหลัง', 'ความสูง', 0.001, 2000, true),
      'opacity', coalesce(public.seat_layout_num(v_b -> 'opacity', 'รูปพื้นหลัง', 'ความทึบ', 0, 1, false), 1),
      'locked', coalesce(public.seat_layout_bool(v_b -> 'locked', 'รูปพื้นหลัง', 'การล็อก'), false));
  end if;

  if p ? 'items' and jsonb_typeof(p -> 'items') = 'null' then
    v_n := 0;
  elsif jsonb_typeof(p -> 'items') is distinct from 'array' and p ? 'items' then
    raise exception 'ผังไม่ถูกต้อง: รายการของในผังต้องเป็นรายการ';
  else
    v_n := coalesce(jsonb_array_length(p -> 'items'), 0);
  end if;
  if v_n > 1500 then
    raise exception 'ของในผังมากเกินไป (% รายการ — สูงสุด 1500)', v_n;
  end if;

  for v_it in select x.value from jsonb_array_elements(coalesce(p -> 'items', '[]'::jsonb)) with ordinality as x(value, ord)
                 order by x.ord
  loop
    v_i := v_i + 1;
    if jsonb_typeof(v_it) <> 'object' then
      raise exception 'รายการที่ %: ข้อมูลไม่ถูกต้อง', v_i;
    end if;
    v_type := v_it ->> 'type';
    if jsonb_typeof(v_it -> 'type') is distinct from 'string' or not (v_type = any(v_types)) then
      raise exception 'รายการที่ %: ชนิดของไม่ถูกต้อง (%)', v_i, coalesce(left(v_type, 40), '-');
    end if;
    v_where := 'รายการที่ ' || v_i || ' (' || v_type || ')';
    v_id := v_it ->> 'id';
    if jsonb_typeof(v_it -> 'id') is distinct from 'string'
       or v_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception '%: รหัสรายการไม่ถูกต้อง', v_where;
    end if;
    if v_id = any(v_ids) then
      raise exception '%: รหัสรายการซ้ำกับรายการอื่น', v_where;
    end if;
    v_ids := v_ids || v_id;

    v_r := public.seat_layout_num(v_it -> 'rot', v_where, 'มุมหมุน', -1000000, 1000000, false);
    v_r := coalesce(v_r, 0);
    v_r := v_r - 360 * floor(v_r / 360);

    v_out := jsonb_build_object(
      'id', v_id,
      'type', v_type,
      'x', public.seat_layout_num(v_it -> 'x', v_where, 'ตำแหน่ง x', -20, v_room_w + 20, true),
      'y', public.seat_layout_num(v_it -> 'y', v_where, 'ตำแหน่ง y', -20, v_room_d + 20, true),
      'w', public.seat_layout_num(v_it -> 'w', v_where, 'ความกว้าง', 0.1, 300, true),
      'h', public.seat_layout_num(v_it -> 'h', v_where, 'ความยาว', 0.1, 300, true),
      'rot', trim_scale(round(v_r, 3)),
      'label', public.seat_layout_text(v_it -> 'label', v_where, 'ข้อความ', 80),
      'label_en', public.seat_layout_text(v_it -> 'label_en', v_where, 'ข้อความภาษาอังกฤษ', 80),
      'locked', public.seat_layout_bool(v_it -> 'locked', v_where, 'การล็อก'),
      'fixed', public.seat_layout_bool(v_it -> 'fixed', v_where, 'การยึดตำแหน่ง'),
      'pub', public.seat_layout_bool(v_it -> 'pub', v_where, 'การแสดงให้แขกเห็น'),
      'main', public.seat_layout_bool(v_it -> 'main', v_where, 'ทางเข้าหลัก'));
    v_txt := v_it ->> 'color';
    if v_it ? 'color' and jsonb_typeof(v_it -> 'color') <> 'null' then
      if jsonb_typeof(v_it -> 'color') <> 'string' or v_txt !~ '^#[0-9A-Fa-f]{6}$' then
        raise exception '%: สีไม่ถูกต้อง', v_where;
      end if;
      v_out := v_out || jsonb_build_object('color', v_txt);
    end if;

    if v_type = 'table' then
      v_txt := v_it ->> 'shape';
      if jsonb_typeof(v_it -> 'shape') is distinct from 'string' or v_txt not in ('round', 'rect', 'square') then
        raise exception '%: รูปทรงโต๊ะไม่ถูกต้อง', v_where;
      end if;
      v_out := v_out || jsonb_build_object('shape', v_txt);
      v_txt := v_it ->> 'role';
      if jsonb_typeof(v_it -> 'role') is distinct from 'string'
         or v_txt not in ('guest', 'head', 'vip', 'kids', 'cocktail', 'lounge') then
        raise exception '%: ประเภทโต๊ะไม่ถูกต้อง', v_where;
      end if;
      v_out := v_out || jsonb_build_object('role', v_txt);
      v_prefix := null;
      if v_it ? 'prefix' and jsonb_typeof(v_it -> 'prefix') <> 'null' then
        v_prefix := v_it ->> 'prefix';
        if jsonb_typeof(v_it -> 'prefix') <> 'string' or v_prefix !~ '^[A-Za-zก-ฮ0-9]{0,4}$' then
          raise exception '%: อักษรนำหน้าเลขโต๊ะใช้ได้เฉพาะตัวอักษร/ตัวเลข ไม่เกิน 4 ตัว', v_where;
        end if;
        v_prefix := nullif(v_prefix, '');
      end if;
      v_num := public.seat_layout_int(v_it -> 'num', v_where, 'เลขโต๊ะ', 0, 9999, false);
      v_name := public.seat_layout_text(v_it -> 'name', v_where, 'ชื่อโต๊ะ', 60);
      v_out := v_out || jsonb_build_object(
        'prefix', v_prefix,
        'num', v_num,
        'name', v_name,
        'name_en', public.seat_layout_text(v_it -> 'name_en', v_where, 'ชื่อโต๊ะภาษาอังกฤษ', 60),
        'seats', public.seat_layout_int(v_it -> 'seats', v_where, 'จำนวนที่นั่ง', 1, 60, true),
        'stoves', public.seat_layout_int(v_it -> 'stoves', v_where, 'จำนวนเตา', 0, 10, false),
        'hint', public.seat_layout_text(v_it -> 'hint', v_where, 'คำบอกทาง', 120),
        'hint_en', public.seat_layout_text(v_it -> 'hint_en', v_where, 'คำบอกทางภาษาอังกฤษ', 120));
      -- fix-14: เลขที่นั่งของโต๊ะ (ไม่มี = โต๊ะนี้ไม่ได้กำหนดเลขที่นั่ง)
      if v_it ? 'seatno' and jsonb_typeof(v_it -> 'seatno') <> 'null' then
        v_where2 := case when v_num is not null then 'โต๊ะ ' || coalesce(v_prefix, '') || v_num::text
                         when v_name is not null then 'โต๊ะ ' || v_name
                         else v_where end;
        v_out := v_out || jsonb_build_object('seatno',
                   public.seat_check_seatno(v_it -> 'seatno', v_where2, v_out ->> 'shape', (v_out ->> 'seats')::integer));
      end if;
      if v_num is not null then
        v_code := coalesce(v_prefix, '') || v_num::text;
        if upper(v_code) = any(v_codes) then
          raise exception 'เลขโต๊ะ % ซ้ำกัน', v_code;
        end if;
        v_codes := v_codes || upper(v_code);
      end if;
      -- fix-20: รวมโต๊ะ — โต๊ะแต่ละตัวยังเป็นชิ้นของตัวเอง (แขก/เก้าอี้/เลขที่นั่งไม่เปลี่ยน)
      --   merge = { g: กลุ่ม (รหัสโต๊ะหลัก), ox/oy/orot: ตำแหน่งก่อนรวม (กด "แยกโต๊ะ" = กลับที่เดิม), code: รหัสที่แสดง เช่น "C22,C23" }
      if v_it ? 'merge' and jsonb_typeof(v_it -> 'merge') <> 'null' then
        v_m := v_it -> 'merge';
        if jsonb_typeof(v_m) <> 'object' or jsonb_typeof(v_m -> 'g') is distinct from 'string'
           or (v_m ->> 'g') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
          raise exception '%: ข้อมูลการรวมโต๊ะไม่ถูกต้อง', v_where;
        end if;
        v_r2 := coalesce(public.seat_layout_num(v_m -> 'orot', v_where, 'มุมก่อนรวมโต๊ะ', -1000000, 1000000, false), 0);
        v_r2 := v_r2 - 360 * floor(v_r2 / 360);
        v_txt := public.seat_layout_text(v_m -> 'code', v_where, 'รหัสโต๊ะที่รวม', 60);
        if v_txt is null then
          raise exception '%: ข้อมูลการรวมโต๊ะไม่ถูกต้อง (รหัสโต๊ะที่รวม)', v_where;
        end if;
        v_out := v_out || jsonb_build_object('merge', jsonb_build_object(
          'g', v_m ->> 'g',
          'ox', public.seat_layout_num(v_m -> 'ox', v_where, 'ตำแหน่ง x ก่อนรวมโต๊ะ', -1000, 1000, true),
          'oy', public.seat_layout_num(v_m -> 'oy', v_where, 'ตำแหน่ง y ก่อนรวมโต๊ะ', -1000, 1000, true),
          'orot', trim_scale(round(v_r2, 3)),
          'code', v_txt));
      end if;
    end if;
    v_items := v_items || jsonb_build_array(jsonb_strip_nulls(v_out));
  end loop;

  return jsonb_build_object('v', 1,
                            'room', jsonb_build_object('w', v_room_w, 'd', v_room_d),
                            'grid', v_grid,
                            'view_rot', v_rot,
                            'bg', v_bg,
                            'items', v_items);
end;
$$;

-- สิทธิ์เดิม (เหมือน fix-14) — ตัวช่วยภายใน เรียกตรงไม่ได้ทุกบทบาท
revoke all on function public.seat_check_layout(jsonb) from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'ตรวจผัง: เก็บการรวมโต๊ะไว้ตอนบันทึก (ผังของงาน + ผังสถานที่)',
        (select case when p.prosrc like '%fix-20%' and p.prosrc like '%''merge''%' and p.prosrc like '%seat_check_seatno%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid = 'public.seat_check_layout(jsonb)'::regprocedure)),
    (2, 'ทดลองตรวจผังที่มีโต๊ะรวมกัน 2 ตัว (ไม่บันทึกอะไร)',
        (select case when (d -> 'items' -> 0 -> 'merge' ->> 'code') = 'C22,C23'
                      and (d -> 'items' -> 1 -> 'merge' ->> 'g') = '00000000-0000-4000-8000-000000000001'
                      and (d -> 'items' -> 1 -> 'merge' ->> 'ox') = '14'
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from (select public.seat_check_layout(jsonb_build_object('v', 1, 'room', jsonb_build_object('w', 30, 'd', 20), 'items', jsonb_build_array(
                   jsonb_build_object('id', '00000000-0000-4000-8000-000000000001', 'type', 'table', 'x', 10, 'y', 10, 'w', 1.8, 'h', 1.8, 'rot', 0,
                     'shape', 'round', 'role', 'guest', 'prefix', 'C', 'num', 22, 'seats', 10,
                     'merge', jsonb_build_object('g', '00000000-0000-4000-8000-000000000001', 'ox', 10, 'oy', 10, 'orot', 0, 'code', 'C22,C23')),
                   jsonb_build_object('id', '00000000-0000-4000-8000-000000000002', 'type', 'table', 'x', 12.8, 'y', 10, 'w', 1.8, 'h', 1.8, 'rot', 0,
                     'shape', 'round', 'role', 'guest', 'prefix', 'C', 'num', 23, 'seats', 10,
                     'merge', jsonb_build_object('g', '00000000-0000-4000-8000-000000000001', 'ox', 14, 'oy', 12, 'orot', 0, 'code', 'C22,C23'))))) as d) as t)),
    (3, 'สิทธิ์: ตัวตรวจผังเรียกตรงไม่ได้ทุกบทบาท ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41)',
        (select case when not has_function_privilege('authenticated', 'public.seat_check_layout(jsonb)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('service_role', 'public.seat_check_layout(jsonb)'::regprocedure, 'EXECUTE')
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0
                      and count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 41
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%'))
  ) as x(ord, item, value)
 order by x.ord;
