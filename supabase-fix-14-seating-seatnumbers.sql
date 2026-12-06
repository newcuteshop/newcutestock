-- =========================================================================
-- supabase-fix-14-seating-seatnumbers.sql — ร้านผังงานแต่ง: เลขที่นั่งรายเก้าอี้ + จัดแขกลงเก้าอี้
--
-- บอสสั่ง 06/12/2569 (ส่งภาพตัวแก้ผัง โต๊ะยาว 18 ที่ เก้าอี้สองฝั่ง)
--   "อันนี้เป็นโต๊ะ longtable ผมต้องการกำหนดเลขที่นั่งแต่ละที่นั่งเลยครับ"
--
-- ไฟล์นี้ทำอะไร (โต๊ะที่ไม่ได้เปิด "เลขที่นั่ง" และแขกที่ไม่ได้เลือกที่นั่ง = ทำงานเหมือนเดิมทุกอย่าง)
--   1) ผัง: โต๊ะแต่ละตัวเก็บเลขที่นั่งได้ (seatno ในผัง: รูปแบบเลข วนรอบโต๊ะ/ฝั่งละชุด/คี่-คู่คนละฝั่ง, เก้าอี้เริ่มต้น, ทิศ,
--      เลขแรก, อักษรนำหน้า, เลขที่แก้เอง และเลขของเก้าอี้ทุกตัว) — ตัวแก้ผังในแอปคำนวณเลขให้ ฐานข้อมูลตรวจว่า
--      เก้าอี้ครบตามจำนวนที่นั่ง, เลขไม่ซ้ำในโต๊ะเดียวกัน, เป็นตัวอักษร/ตัวเลข 1–8 ตัว, โต๊ะกลม/สี่เหลี่ยมจัตุรัสใช้แบบวนรอบโต๊ะเท่านั้น
--      เก้าอี้แต่ละตัวมี "รหัสเก้าอี้" คงที่ (a1 = ฝั่ง a ตัวที่ 1, r3 = โต๊ะกลมตัวที่ 3) — เปลี่ยนเลข/รูปแบบเลขภายหลัง แขกไม่หลุดที่
--   2) แขก: คอลัมน์ใหม่ seat_parties.chairs = รหัสเก้าอี้ที่กลุ่มนั้นนั่ง (ว่าง = ยังไม่ระบุที่นั่ง ใช้งานแบบระบุแค่โต๊ะได้เหมือนเดิม)
--      - ย้ายโต๊ะ / เอาออกจากโต๊ะ (ทุกทาง) → ล้างที่นั่งเดิมให้เอง (trigger)
--      - เลือกที่นั่งผ่าน seat_assign เดิม (แต่ละรายการส่ง "chairs" มาได้) — ไม่มีฟังก์ชันใหม่ที่ผู้ใช้เรียกได้
--      - สองกลุ่มนั่งเก้าอี้ตัวเดียวกันไม่ได้ (ตรวจในฐานข้อมูลระหว่างล็อกงาน — สองเครื่องกดพร้อมกันก็ไม่ซ้ำ)
--      - เลือกได้ไม่เกินจำนวนที่นั่งที่กลุ่มใช้ (ผู้ใหญ่ + เด็ก ถ้างานนั้นนับเด็กเป็นที่นั่ง) ; เก้าอี้ต้องมีอยู่จริงในโต๊ะนั้น
--   3) บันทึกผัง/ใช้ผังต้นแบบที่ทำให้เก้าอี้ที่แขกเลือกไว้หายไป (ลดจำนวนที่นั่ง, ปิดเลขที่นั่ง, เปลี่ยนรูปทรง) → ถามก่อน
--      (hint seat_clear_required:N) ; ยืนยันแล้ว = ล้างเฉพาะเก้าอี้ที่หายไป แขกยังอยู่โต๊ะเดิม + จดประวัติ
--   4) หน้าแขก: ผลค้นหา/ลิงก์ส่วนตัวส่ง "chairs" = เลขที่นั่งของกลุ่มตัวเองเท่านั้น
--      (ไม่ส่งเลขที่นั่งของคนอื่น — เพื่อนร่วมโต๊ะยังเป็นชื่อสั้นอย่างเดียวเหมือน fix-13 ; โต๊ะที่ซ่อนจากแขก = ไม่มีที่นั่ง)
--   ไม่มีตารางใหม่ ไม่มีฟังก์ชันใหม่ที่ผู้ใช้/หน้าแขกเรียกตรงได้ ; ข้อมูลเดิมไม่ถูกแก้ (คอลัมน์ใหม่ว่างทุกแถว, ผังเดิมไม่มีเลขที่นั่ง)
--   ฟังก์ชันที่เขียนทับ (คัดลอกจาก fix-12/fix-13 ทุกตัวอักษร + เพิ่มเฉพาะส่วน "fix-14"):
--     seat_check_layout, seat_replace_layout, seat_assign, seat_party_json, seat_pub_match_json
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-12-seating.sql และ supabase-fix-13-seating-tablemates.sql มาก่อน
--     (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน fix-12 หรือ fix-13 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้ายทันที ก่อนมีใครแก้ผัง
--     (ตัวตรวจผังของ fix-12 ตัดเลขที่นั่งทิ้งตอนบันทึกผังครั้งถัดไป) — ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม"
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-12: ร้านผังงานแต่ง / fix-13: เพื่อนร่วมโต๊ะ)
-- =========================================================================
do $$
begin
  if to_regclass('public.seat_events') is null or to_regclass('public.seat_parties') is null
     or to_regclass('public.seat_logs') is null then
    raise exception 'ต้องรัน supabase-fix-12-seating.sql และ supabase-fix-13-seating-tablemates.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if to_regprocedure('public.seat_check_layout(jsonb)') is null
     or to_regprocedure('public.seat_layout_int(jsonb, text, text, integer, integer, boolean)') is null
     or to_regprocedure('public.seat_layout_text(jsonb, text, text, integer)') is null
     or to_regprocedure('public.seat_layout_tables(jsonb)') is null
     or to_regprocedure('public.seat_replace_layout(public.seat_events, jsonb, integer, boolean, text, jsonb)') is null
     or to_regprocedure('public.seat_assign(uuid, jsonb, boolean)') is null
     or to_regprocedure('public.seat_party_need(public.seat_parties, boolean)') is null
     or to_regprocedure('public.seat_party_json(public.seat_parties)') is null
     or to_regprocedure('public.seat_parties_json(uuid[])') is null
     or to_regprocedure('public.seat_pub_table_json(public.seat_events, text)') is null
     or to_regprocedure('public.seat_pub_match_json(public.seat_events, public.seat_parties)') is null
     or to_regprocedure('public.seat_pub_tablemates_count(uuid, text, uuid)') is null then
    raise exception 'ต้องรัน supabase-fix-12-seating.sql และ supabase-fix-13-seating-tablemates.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) แขก: ที่นั่งของกลุ่ม (รหัสเก้าอี้ในโต๊ะของกลุ่มนั้น) — ว่าง = ยังไม่ระบุที่นั่ง
--    รหัสเก้าอี้: a/b/c/d = ฝั่งของโต๊ะยาว/สี่เหลี่ยม, r = โต๊ะกลม, e = หัวโต๊ะ (สำรองไว้) + ลำดับ 1–99
-- =========================================================================
alter table public.seat_parties add column if not exists chairs text[];
alter table public.seat_parties drop constraint if exists seat_parties_chairs_check;
alter table public.seat_parties add constraint seat_parties_chairs_check check (
  chairs is null
  or (table_id is not null
      and cardinality(chairs) between 1 and 60
      and array_position(chairs, null) is null
      and array_to_string(chairs, ',') ~ '^[a-er][1-9][0-9]?(,[a-er][1-9][0-9]?)*$')
);

-- ย้ายโต๊ะโดยไม่ได้ระบุที่นั่งใหม่ = ล้างที่นั่งเดิม (ทุกทาง: จัดโต๊ะ/แก้แขก/ลบโต๊ะออกจากผัง) ; ไม่มีโต๊ะ / รายการว่าง = ไม่มีที่นั่ง
create or replace function public.seat_parties_chairs()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.table_id is distinct from old.table_id and new.chairs is not distinct from old.chairs then
    new.chairs := null;
  end if;
  if new.table_id is null or cardinality(new.chairs) = 0 then
    new.chairs := null;
  end if;
  return new;
end;
$$;

drop trigger if exists seat_parties_chairs on public.seat_parties;
create trigger seat_parties_chairs before insert or update of table_id, chairs on public.seat_parties
  for each row execute function public.seat_parties_chairs();

-- =========================================================================
-- 2) ตัวช่วย: รหัสเก้าอี้ของโต๊ะ / เลขที่นั่งของทุกโต๊ะในผัง / ตรวจเลขที่นั่ง
--    (ต้องตรงกับ chairKeys() ใน lib/seatingChairs.ts — ตำแหน่งเก้าอี้เดียวกับที่วาดในผัง)
-- =========================================================================
-- โต๊ะกลม: r1..rN (เริ่มด้านบน วนตามเข็ม) ; สี่เหลี่ยมจัตุรัส ≥ 4 ที่: 4 ด้าน a(บน) b(ขวา) c(ล่าง) d(ซ้าย) แบ่งเท่าๆ กัน
-- (ด้านแรกๆ ได้เศษ) ; โต๊ะยาว (และสี่เหลี่ยมจัตุรัส < 4 ที่): ฝั่ง a ได้ครึ่งปัดขึ้น ฝั่ง b ได้ที่เหลือ
create or replace function public.seat_chair_keys(p_shape text, p_seats integer)
returns text[]
language sql
immutable
set search_path = public
as $$
  select case
           when p_seats is null or p_seats < 1 or p_seats > 60 then '{}'::text[]
           when p_shape = 'round' then
             array(select 'r' || g from generate_series(1, p_seats) as g order by g)
           when p_shape = 'square' and p_seats >= 4 then
             array(select s.side || g
                     from (values (0, 'a'), (1, 'b'), (2, 'c'), (3, 'd')) as s(n, side)
                     cross join lateral generate_series(1, p_seats / 4 + case when s.n < p_seats % 4 then 1 else 0 end) as g
                    order by s.n, g)
           else
             array(select x.k
                     from (select 'a' || g as k, 1 as o, g from generate_series(1, (p_seats + 1) / 2) as g
                           union all
                           select 'b' || g, 2, g from generate_series(1, p_seats / 2) as g) as x
                    order by x.o, x.g)
         end
$$;

-- เลขที่นั่งของทุกโต๊ะในผังที่เปิดเลขที่นั่ง: { "<รหัสโต๊ะ>": { "<รหัสเก้าอี้>": "<เลข>", … }, … }
create or replace function public.seat_layout_chair_labels(p_layout jsonb)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select coalesce(jsonb_object_agg(i ->> 'id', i -> 'seatno' -> 'labels'), '{}'::jsonb)
    from jsonb_array_elements(coalesce(p_layout -> 'items', '[]'::jsonb)) as i
   where i ->> 'type' = 'table' and jsonb_typeof(i -> 'seatno' -> 'labels') = 'object'
$$;

-- ตรวจ + จัดรูปเลขที่นั่งของโต๊ะ 1 ตัว (เรียกจาก seat_check_layout) — p_where = "โต๊ะ A1" หรือ "รายการที่ 12 (table)"
create or replace function public.seat_check_seatno(p jsonb, p_where text, p_shape text, p_seats integer)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_scheme text;
  v_dir text;
  v_first integer;
  v_prefix text;
  v_start text;
  v_keys text[] := public.seat_chair_keys(p_shape, p_seats);
  v_labels jsonb;
  v_manual jsonb := '{}'::jsonb;
  v_seen text[] := '{}';
  v_label text;
  r record;
begin
  if jsonb_typeof(p) is distinct from 'object' then
    raise exception '%: เลขที่นั่งไม่ถูกต้อง', p_where;
  end if;
  v_scheme := p ->> 'scheme';
  if jsonb_typeof(p -> 'scheme') is distinct from 'string' or v_scheme not in ('around', 'sides', 'oddeven') then
    raise exception '%: รูปแบบเลขที่นั่งไม่ถูกต้อง', p_where;
  end if;
  if v_scheme <> 'around' and p_shape is distinct from 'rect' then
    raise exception '%: โต๊ะกลม/สี่เหลี่ยมจัตุรัสใช้เลขแบบวนรอบโต๊ะเท่านั้น', p_where;
  end if;
  if p ? 'dir' and jsonb_typeof(p -> 'dir') <> 'null' then
    v_dir := p ->> 'dir';
    if jsonb_typeof(p -> 'dir') <> 'string' or v_dir not in ('cw', 'ccw') then
      raise exception '%: ทิศทางเลขที่นั่งไม่ถูกต้อง', p_where;
    end if;
  end if;
  v_first := public.seat_layout_int(p -> 'first', p_where, 'เลขที่นั่งแรก', 0, 9999, true);
  if p ? 'prefix' and jsonb_typeof(p -> 'prefix') <> 'null' then
    v_prefix := p ->> 'prefix';
    if jsonb_typeof(p -> 'prefix') <> 'string' or v_prefix !~ '^[A-Za-zก-ฮ0-9]{0,3}$' then
      raise exception '%: อักษรนำหน้าเลขที่นั่งใช้ได้เฉพาะตัวอักษร/ตัวเลข ไม่เกิน 3 ตัว', p_where;
    end if;
    v_prefix := nullif(v_prefix, '');
  end if;

  v_labels := p -> 'labels';
  if jsonb_typeof(v_labels) is distinct from 'object' then
    raise exception '%: ยังไม่มีเลขของเก้าอี้ — เปิดตัวแก้ผังแล้วบันทึกใหม่', p_where;
  end if;
  if (select count(*) from jsonb_object_keys(v_labels)) <> cardinality(v_keys)
     or exists (select 1 from jsonb_object_keys(v_labels) as k(key) where not (k.key = any(v_keys))) then
    raise exception '%: เลขที่นั่งไม่ตรงกับเก้าอี้ของโต๊ะ (ต้องมีครบ % ที่) — เปิดตัวแก้ผังแล้วบันทึกใหม่', p_where, p_seats;
  end if;
  for r in select x.key, x.value from jsonb_each(v_labels) as x(key, value) order by x.key
  loop
    v_label := r.value #>> '{}';
    if jsonb_typeof(r.value) <> 'string' or v_label !~ '^[0-9A-Za-zก-ฮ][0-9A-Za-zก-ฮ.-]{0,7}$' then
      raise exception '%: เลขที่นั่ง "%" ใช้ได้เฉพาะตัวอักษร/ตัวเลข 1–8 ตัว', p_where, left(coalesce(v_label, ''), 12);
    end if;
    if upper(v_label) = any(v_seen) then
      raise exception '%: เลขที่นั่ง % ซ้ำกัน', p_where, v_label;
    end if;
    v_seen := v_seen || upper(v_label);
  end loop;

  v_start := p ->> 'start';
  if jsonb_typeof(p -> 'start') is distinct from 'string' or not (v_start = any(v_keys)) then
    raise exception '%: เก้าอี้เริ่มต้นไม่ถูกต้อง', p_where;
  end if;

  if p ? 'manual' and jsonb_typeof(p -> 'manual') <> 'null' then
    if jsonb_typeof(p -> 'manual') <> 'object' then
      raise exception '%: เลขที่แก้เองไม่ถูกต้อง', p_where;
    end if;
    for r in select x.key, x.value from jsonb_each(p -> 'manual') as x(key, value)
    loop
      if not (r.key = any(v_keys)) or jsonb_typeof(r.value) <> 'string'
         or (r.value #>> '{}') !~ '^[0-9A-Za-zก-ฮ][0-9A-Za-zก-ฮ.-]{0,7}$' then
        raise exception '%: เลขที่แก้เองไม่ถูกต้อง', p_where;
      end if;
      v_manual := v_manual || jsonb_build_object(r.key, r.value);
    end loop;
  end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'scheme', v_scheme,
    'start', v_start,
    'dir', coalesce(v_dir, 'cw'),
    'first', v_first,
    'prefix', v_prefix,
    'manual', case when v_manual = '{}'::jsonb then null else v_manual end,
    'labels', v_labels));
end;
$$;

-- =========================================================================
-- 3) ตรวจผัง — คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + เลขที่นั่งของโต๊ะ (ส่วน "fix-14")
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

-- =========================================================================
-- 4) บันทึกผัง/ใช้ผังต้นแบบ — คัดลอกจาก fix-12 + ตรวจเก้าอี้ที่แขกเลือกไว้ (ส่วน "fix-14")
-- =========================================================================
create or replace function public.seat_replace_layout(e public.seat_events, p_doc jsonb, p_rev integer,
                                                      p_unassign_removed boolean, p_action text, p_detail jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
  v_removed jsonb;
  v_saved timestamptz;
  v_lab jsonb;          -- fix-14
  v_c integer := 0;     -- fix-14: กลุ่มที่เก้าอี้หายไป
begin
  if p_rev is null or p_rev <> e.layout_rev then
    raise exception 'ผังนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดผังล่าสุดก่อนบันทึก';
  end if;
  select count(*)::integer, coalesce(jsonb_agg(distinct p.table_id), '[]'::jsonb) into v_n, v_removed
    from public.seat_parties as p
   where p.event_id = e.id and p.table_id is not null
     and not exists (select 1 from public.seat_layout_tables(p_doc) as t where t.id = p.table_id);
  -- fix-14: ถามครั้งเดียวให้ครบ — แขกของโต๊ะที่ถูกลบ + แขกโต๊ะที่ยังอยู่แต่เก้าอี้ที่เลือกไว้จะหายไป
  --   (hint 'unassign_required:N;chairs:M' — แอปเดิมอ่าน N ได้เหมือนเดิม)
  if v_n > 0 and not coalesce(p_unassign_removed, false) then
    v_lab := public.seat_layout_chair_labels(p_doc);
    select count(*)::integer into v_c
      from public.seat_parties as p
     where p.event_id = e.id and p.chairs is not null
       and exists (select 1 from public.seat_layout_tables(p_doc) as t where t.id = p.table_id)
       and exists (select 1 from unnest(p.chairs) as k(key) where not coalesce((v_lab -> p.table_id) ? k.key, false));
    raise exception 'มีแขก % กลุ่มนั่งโต๊ะที่ถูกลบ%', v_n,
      case when v_c > 0 then ' และแขก ' || v_c || ' กลุ่มต้องเลือกที่นั่งใหม่ (เก้าอี้ที่เลือกไว้ไม่มีแล้ว)' else '' end
      using hint = 'unassign_required:' || v_n || case when v_c > 0 then ';chairs:' || v_c else '' end;
  end if;
  if v_n > 0 then
    update public.seat_parties as p set table_id = null, updated_by = auth.uid()
     where p.event_id = e.id and p.table_id is not null
       and not exists (select 1 from public.seat_layout_tables(p_doc) as t where t.id = p.table_id);
  end if;
  -- fix-14: เก้าอี้ที่แขกเลือกไว้แต่ไม่มีแล้วในผังใหม่ (ลดที่นั่ง / ปิดเลขที่นั่ง / เปลี่ยนรูปทรง / ใช้ผังต้นแบบ)
  --   ต้องยืนยันก่อน (ธงเดียวกับลบโต๊ะ) → ล้างเฉพาะเก้าอี้ที่หายไป แขกยังอยู่โต๊ะเดิม
  --   (แขกของโต๊ะที่ถูกลบ หลุดโต๊ะไปแล้วด้านบน — trigger ล้างที่นั่งให้แล้ว)
  v_lab := public.seat_layout_chair_labels(p_doc);
  select count(*)::integer into v_c
    from public.seat_parties as p
   where p.event_id = e.id and p.chairs is not null
     and exists (select 1 from unnest(p.chairs) as k(key) where not coalesce((v_lab -> p.table_id) ? k.key, false));
  if v_c > 0 and not coalesce(p_unassign_removed, false) then
    raise exception 'มีแขก % กลุ่มเลือกที่นั่งที่ไม่มีแล้วในผังใหม่', v_c using hint = 'seat_clear_required:' || v_c;
  end if;
  if v_c > 0 then
    update public.seat_parties as p
       set chairs = (select array_agg(k.key order by k.ord)
                       from unnest(p.chairs) with ordinality as k(key, ord)
                      where coalesce((v_lab -> p.table_id) ? k.key, false)),
           updated_by = auth.uid()
     where p.event_id = e.id and p.chairs is not null
       and exists (select 1 from unnest(p.chairs) as k(key) where not coalesce((v_lab -> p.table_id) ? k.key, false));
  end if;
  v_saved := greatest(now(), e.layout_saved_at + interval '1 microsecond');
  update public.seat_events as x
     set layout = p_doc, layout_rev = e.layout_rev + 1, layout_saved_at = v_saved
   where x.id = e.id;
  if p_action = 'layout_apply_venue' then
    perform public.seat_log(e.id, null, p_action, coalesce(p_detail, '{}'::jsonb)
                                                  || jsonb_build_object('unassigned', v_n, 'removed_tables', v_removed)
                                                  || case when v_c > 0 then jsonb_build_object('chairs_cleared', v_c)
                                                          else '{}'::jsonb end);
  elsif v_n > 0 or v_c > 0 then
    perform public.seat_log(e.id, null, 'layout_save', jsonb_build_object('unassigned', v_n, 'removed_tables', v_removed)
                                                     || case when v_c > 0 then jsonb_build_object('chairs_cleared', v_c)
                                                             else '{}'::jsonb end);
  end if;
  return jsonb_build_object('rev', e.layout_rev + 1, 'saved_at', v_saved, 'unassigned', v_n, 'chairs_cleared', v_c);
end;
$$;

-- =========================================================================
-- 5) จัดโต๊ะ + เลือกที่นั่ง — คัดลอกจาก fix-12 + ที่นั่ง (ส่วน "fix-14")
-- =========================================================================
create or replace function public.seat_assign(p_event_id uuid, p_moves jsonb, p_force boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  v_n integer;
  m jsonb;
  v_pid uuid;
  v_tid text;
  v_moves jsonb := '{}'::jsonb;
  v_over jsonb;
  v_changed uuid[];
  -- fix-14: ที่นั่ง — เฉพาะรายการที่ส่ง "chairs" มา (array = ตั้งที่นั่ง / null หรือ [] = ล้าง) ; ไม่ส่ง = ไม่แตะ
  --   (ย้ายโต๊ะโดยไม่ส่ง chairs → trigger ล้างที่นั่งเดิมให้)
  v_chairs jsonb := '{}'::jsonb;
  v_ch jsonb;
  v_lab jsonb;
  v_code text;
  v_keys text[];
  v_need integer;
  r public.seat_parties;
  v_seated uuid[] := '{}';
  v_dup record;
  v_released uuid[] := '{}';
begin
  v_uid := public.seat_require(false);
  if p_moves is null or jsonb_typeof(p_moves) <> 'array' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_n := jsonb_array_length(p_moves);
  if v_n < 1 or v_n > 3000 then
    raise exception 'จัดโต๊ะได้ครั้งละ 1–3000 รายการ';
  end if;
  e := public.seat_event_for_write(p_event_id, true, true);
  v_lab := public.seat_layout_chair_labels(e.layout); -- fix-14
  for m in select x.value from jsonb_array_elements(p_moves) with ordinality as x(value, ord) order by x.ord
  loop
    if jsonb_typeof(m) <> 'object' then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    v_pid := public.seat_json_uuid(m -> 'party_id', 'แขก');
    if v_pid is null or not exists (select 1 from public.seat_parties as p where p.id = v_pid and p.event_id = p_event_id) then
      raise exception 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)';
    end if;
    if m ? 'table_id' and jsonb_typeof(m -> 'table_id') not in ('string', 'null') then
      raise exception 'โต๊ะไม่ถูกต้อง';
    end if;
    v_tid := public.seat_check_table(e.layout, nullif(m ->> 'table_id', ''));
    v_moves := v_moves || jsonb_build_object(v_pid::text, v_tid);
    -- fix-14: เปลี่ยนที่นั่งอย่างเดียว (หน้าต่างเลือกที่นั่งส่ง "same_table": true) — ถ้าแขกถูกย้ายโต๊ะจากเครื่องอื่นไปแล้ว
    --   ห้ามย้ายกลับโดยไม่รู้ตัว → ไม่บันทึกอะไร + ให้โหลดใหม่ (hint เดียวกับเก้าอี้ชน)
    if jsonb_typeof(m -> 'same_table') = 'boolean' and (m ->> 'same_table')::boolean
       and exists (select 1 from public.seat_parties as p where p.id = v_pid and p.table_id is distinct from v_tid) then
      select p.* into r from public.seat_parties as p where p.id = v_pid;
      raise exception 'แขก "%" ถูกย้ายโต๊ะจากเครื่องอื่นแล้ว — โหลดใหม่แล้วเลือกที่นั่งอีกครั้ง', r.name using hint = 'chair_taken';
    end if;
    -- fix-14: ที่นั่ง
    v_chairs := v_chairs - v_pid::text;
    if m ? 'chairs' then
      v_ch := m -> 'chairs';
      if jsonb_typeof(v_ch) = 'null' or (jsonb_typeof(v_ch) = 'array' and jsonb_array_length(v_ch) = 0) then
        v_chairs := v_chairs || jsonb_build_object(v_pid::text, null);
      else
        if jsonb_typeof(v_ch) <> 'array' or jsonb_array_length(v_ch) > 60
           or exists (select 1 from jsonb_array_elements(v_ch) as x(value) where jsonb_typeof(x.value) <> 'string') then
          raise exception 'ที่นั่งที่ส่งมาไม่ถูกต้อง';
        end if;
        if v_tid is null then
          raise exception 'เลือกที่นั่งได้เมื่อจัดแขกลงโต๊ะแล้วเท่านั้น';
        end if;
        select t.code into v_code from public.seat_layout_tables(e.layout) as t where t.id = v_tid;
        if not (v_lab ? v_tid) then
          raise exception 'โต๊ะ % ยังไม่ได้กำหนดเลขที่นั่ง (ตั้งได้ที่แท็บผัง)', v_code;
        end if;
        select array_agg(x.value order by x.ord) into v_keys
          from jsonb_array_elements_text(v_ch) with ordinality as x(value, ord);
        if exists (select 1 from unnest(v_keys) as k(key) where not ((v_lab -> v_tid) ? k.key)) then
          raise exception 'ไม่พบที่นั่งนี้ที่โต๊ะ % (ผังอาจถูกแก้) กรุณาโหลดใหม่', v_code;
        end if;
        if (select count(distinct k.key) from unnest(v_keys) as k(key)) <> cardinality(v_keys) then
          raise exception 'เลือกที่นั่งซ้ำกันในรายการเดียว';
        end if;
        select p.* into r from public.seat_parties as p where p.id = v_pid;
        v_need := public.seat_party_need(r, e.kids_take_seat);
        if v_need < 1 then
          raise exception 'กลุ่ม "%" ไม่ต้องใช้ที่นั่ง (%) — เลือกที่นั่งไม่ได้', r.name,
            case when r.arrived_adults is null and r.arrived_kids is null and r.rsvp = 'no' then 'ตอบไม่มา'
                 when r.arrived_adults is null and r.arrived_kids is null and r.needs_review then 'รอตรวจ'
                 when not e.kids_take_seat and public.seat_party_need(r, true) > 0 then 'งานนี้เด็กไม่นับที่นั่ง'
                 when r.arrived_adults is not null or r.arrived_kids is not null then 'มาถึงแล้ว 0 คน'
                 else 'จำนวนคนเป็น 0' end;
        end if;
        if cardinality(v_keys) > v_need then
          raise exception 'กลุ่ม "%" ใช้ % ที่ — เลือกที่นั่งได้ไม่เกิน % ที่', r.name, v_need, v_need;
        end if;
        v_chairs := v_chairs || jsonb_build_object(v_pid::text, to_jsonb(v_keys));
      end if;
    end if;
  end loop;

  -- ที่นั่งหลังย้าย (เฉพาะโต๊ะปลายทาง) — จำนวนที่นั่งของแขกไม่ขึ้นกับโต๊ะ จึงคิดจากแถวเดิมได้
  with dest as (
    select distinct d.value #>> '{}' as table_id
      from jsonb_each(v_moves) as d
     where jsonb_typeof(d.value) = 'string'
       -- fix-14: เลือกที่นั่งในโต๊ะเดิม (ไม่ได้ย้ายโต๊ะ) ไม่ต้องถามเรื่องโต๊ะเกิน
       and not exists (select 1 from public.seat_parties as q where q.id = d.key::uuid and q.table_id = d.value #>> '{}')
  ),
  fill as (
    select x.new_table as table_id, sum(x.need)::integer as need
      from (
        select case when v_moves ? p.id::text then v_moves ->> p.id::text else p.table_id end as new_table,
               public.seat_party_need(p, e.kids_take_seat) as need
          from public.seat_parties as p
         where p.event_id = p_event_id
      ) as x
     where x.new_table in (select dest.table_id from dest)
     group by x.new_table
  )
  select coalesce(jsonb_agg(jsonb_build_object('table_id', t.id, 'code', t.code, 'seats', t.seats, 'need', f.need)
                            order by t.code), '[]'::jsonb)
    into v_over
    from fill as f
    join public.seat_layout_tables(e.layout) as t on t.id = f.table_id
   where f.need > t.seats;

  if jsonb_array_length(v_over) > 0 and not coalesce(p_force, false) then
    return jsonb_build_object('applied', false, 'over', v_over);
  end if;

  with upd as (
    update public.seat_parties as p
       set table_id = v_moves ->> p.id::text, updated_by = v_uid
     where p.event_id = p_event_id and v_moves ? p.id::text
       and p.table_id is distinct from (v_moves ->> p.id::text)
    returning p.id
  )
  select coalesce(array_agg(upd.id), '{}'::uuid[]) into v_changed from upd;

  -- fix-14: ตั้ง/ล้างที่นั่ง (หลังย้ายโต๊ะแล้ว — ย้ายโต๊ะพร้อมเลือกที่นั่งใหม่ในครั้งเดียวได้)
  if v_chairs <> '{}'::jsonb then
    with upd as (
      update public.seat_parties as p
         set chairs = case when jsonb_typeof(v_chairs -> p.id::text) = 'array'
                           then array(select x.value from jsonb_array_elements_text(v_chairs -> p.id::text) with ordinality as x(value, ord)
                                       order by x.ord) end,
             updated_by = v_uid
       where p.event_id = p_event_id and v_chairs ? p.id::text
         and p.chairs is distinct from (case when jsonb_typeof(v_chairs -> p.id::text) = 'array'
                                             then array(select x.value from jsonb_array_elements_text(v_chairs -> p.id::text)
                                                                            with ordinality as x(value, ord) order by x.ord) end)
      returning p.id
    )
    select coalesce(array_agg(upd.id), '{}'::uuid[]) into v_seated from upd;
  end if;
  -- กลุ่มที่ไม่ต้องใช้ที่นั่งแล้ว (ตอบไม่มา/รอตรวจ/เด็กไม่นับที่นั่ง) แต่ยังถือเก้าอี้ไว้ → คืนเก้าอี้ตัวที่กลุ่มอื่นเพิ่งเลือก
  if cardinality(v_seated) > 0 then
    with taken as (
      select q.table_id, k.key
        from public.seat_parties as q
       cross join lateral unnest(q.chairs) as k(key)
       where q.id = any(v_seated) and q.chairs is not null
    ), rel as (
      update public.seat_parties as p
         set chairs = (select array_agg(k.key order by k.ord)
                         from unnest(p.chairs) with ordinality as k(key, ord)
                        where not exists (select 1 from taken as t where t.table_id = p.table_id and t.key = k.key)),
             updated_by = v_uid
       where p.event_id = p_event_id and p.chairs is not null and not (p.id = any(v_seated))
         and public.seat_party_need(p, e.kids_take_seat) < 1
         and exists (select 1 from unnest(p.chairs) as k(key)
                       join taken as t on t.table_id = p.table_id and t.key = k.key)
      returning p.id
    )
    select coalesce(array_agg(rel.id), '{}'::uuid[]) into v_released from rel;
  end if;
  -- สองกลุ่มบนเก้าอี้ตัวเดียวกัน = ไม่บันทึกอะไรเลย (งานถูกล็อกอยู่ สองเครื่องพร้อมกันต่อคิวกันที่นี่)
  if cardinality(v_seated) > 0 then
    select x.table_id, x.key, string_agg(x.name, ', ' order by x.name) as names
      into v_dup
      from (select p.table_id, k.key, p.name
              from public.seat_parties as p
             cross join lateral unnest(p.chairs) as k(key)
             where p.event_id = p_event_id and p.chairs is not null
               and p.table_id in (select q.table_id from public.seat_parties as q where q.id = any(v_seated))) as x
     group by x.table_id, x.key
    having count(*) > 1
     order by x.table_id, x.key
     limit 1;
    if found then
      select t.code into v_code from public.seat_layout_tables(e.layout) as t where t.id = v_dup.table_id;
      raise exception 'ที่นั่ง % โต๊ะ % มีแขกเลือกไว้แล้ว (%) — โหลดใหม่แล้วเลือกอีกครั้ง',
        coalesce(v_lab -> v_dup.table_id ->> v_dup.key, v_dup.key), v_code, v_dup.names using hint = 'chair_taken';
    end if;
  end if;

  perform public.seat_log(p_event_id, null, 'assign',
                          jsonb_build_object('count', cardinality(v_changed), 'forced', jsonb_array_length(v_over) > 0)
                          || case when cardinality(v_seated) > 0 then jsonb_build_object('chairs', cardinality(v_seated))
                                  else '{}'::jsonb end
                          || case when cardinality(v_released) > 0 then jsonb_build_object('chairs_released', cardinality(v_released))
                                  else '{}'::jsonb end);
  return jsonb_build_object('applied', true, 'over', v_over,
                            'parties', public.seat_parties_json(array(select distinct x.id from unnest(v_changed || v_seated || v_released) as x(id))));
end;
$$;

-- =========================================================================
-- 6) JSON ของแขก (หน้าจอ) และผลค้นหา/ลิงก์ส่วนตัว (หน้าแขก) — คัดลอกจาก fix-12 / fix-13 + ที่นั่ง
-- =========================================================================
create or replace function public.seat_party_json(p public.seat_parties)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'id', p.id, 'event_id', p.event_id, 'name', p.name, 'nickname', p.nickname, 'side', p.side,
           'group_id', p.group_id, 'adults', p.adults, 'kids', p.kids, 'members', p.members, 'phone', p.phone,
           'line_name', p.line_name, 'note', p.note, 'vip', p.vip, 'no_pork', p.no_pork, 'vegetarian', p.vegetarian,
           'wheelchair', p.wheelchair, 'allergy', p.allergy, 'high_chair', p.high_chair)
         || jsonb_build_object(
           'rsvp', p.rsvp, 'rsvp_adults', p.rsvp_adults, 'rsvp_kids', p.rsvp_kids, 'rsvp_message', p.rsvp_message,
           'rsvp_at', p.rsvp_at, 'rsvp_source', p.rsvp_source, 'needs_review', p.needs_review, 'dup_of', p.dup_of,
           'source', p.source, 'token', p.token, 'table_id', p.table_id)
         || jsonb_build_object(
           'checked_in_at', p.checked_in_at, 'arrived_adults', p.arrived_adults, 'arrived_kids', p.arrived_kids,
           'checkin_desk', p.checkin_desk, 'checked_in_by_name', public.pos_actor_name(p.checked_in_by),
           'created_at', p.created_at, 'updated_at', p.updated_at)
         -- fix-14: ที่นั่ง (รหัสเก้าอี้) — ไม่มีคีย์นี้ = ยังไม่ระบุที่นั่ง
         || case when p.chairs is not null then jsonb_build_object('chairs', to_jsonb(p.chairs)) else '{}'::jsonb end
$$;

-- เลขที่นั่งของกลุ่มตัวเองสำหรับหน้าแขก: {"chairs":[{"key":"a5","label":"5"},…]} ตามลำดับที่เลือก ; ไม่มีเลข = {}
create or replace function public.seat_pub_chairs_json(e public.seat_events, p_table_id text, p_chairs text[])
returns jsonb
language sql
stable
set search_path = public
as $$
  select case when count(*) > 0
              then jsonb_build_object('chairs', jsonb_agg(jsonb_build_object('key', k.key, 'label', l.labels ->> k.key) order by k.ord))
              else '{}'::jsonb end
    from (select public.seat_layout_chair_labels(e.layout) -> p_table_id as labels) as l
    cross join lateral unnest(coalesce(p_chairs, '{}'::text[])) with ordinality as k(key, ord)
   where l.labels ? k.key
$$;

-- ผลค้นหา/ลิงก์ส่วนตัวของแขก — คัดลอกจาก supabase-fix-13-seating-tablemates.sql ทุกตัวอักษร + เลขที่นั่งของตัวเอง
create or replace function public.seat_pub_match_json(e public.seat_events, p public.seat_parties)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'name', p.name,
           'nickname', p.nickname,
           'side', p.side,
           'group', (select g.name from public.seat_groups as g where g.id = p.group_id and g.show_public),
           'size', public.seat_party_size(p),
           'table', t.j)
         || case when e.show_tablemates and t.j is not null
                 then jsonb_build_object('tablemates', public.seat_pub_tablemates(e.id, p.table_id, p.id),
                                         'tablemates_total', public.seat_pub_tablemates_count(e.id, p.table_id, p.id))
                 else '{}'::jsonb end
         -- fix-14: เลขที่นั่งของกลุ่มตัวเอง (เฉพาะโต๊ะที่แขกเห็นได้)
         || case when t.j is not null and p.chairs is not null
                 then public.seat_pub_chairs_json(e, p.table_id, p.chairs)
                 else '{}'::jsonb end
    from (select public.seat_pub_table_json(e, p.table_id) as j) as t
$$;

-- =========================================================================
-- 7) สิทธิ์เรียกใช้ — เหมือน fix-12: ตัวช่วย = ไม่มีใครเรียกตรงได้ / seat_assign = ผู้ใช้ที่ล็อกอิน (ตรวจสิทธิ์ข้างใน)
--    ไม่มีฟังก์ชันใหม่ที่ผู้ใช้หรือหน้าแขกเรียกตรงได้ (รายการฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่ากับ fix-12)
-- =========================================================================
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.seat_parties_chairs()',
    'public.seat_chair_keys(text, integer)',
    'public.seat_layout_chair_labels(jsonb)',
    'public.seat_check_seatno(jsonb, text, text, integer)',
    'public.seat_check_layout(jsonb)',
    'public.seat_replace_layout(public.seat_events, jsonb, integer, boolean, text, jsonb)',
    'public.seat_party_json(public.seat_parties)',
    'public.seat_pub_chairs_json(public.seat_events, text, text[])',
    'public.seat_pub_match_json(public.seat_events, public.seat_parties)'
  ]
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  execute 'revoke all on function public.seat_assign(uuid, jsonb, boolean) from public, anon';
  execute 'grant execute on function public.seat_assign(uuid, jsonb, boolean) to authenticated';
end
$$;

-- ให้ API (PostgREST) โหลดโครงสร้างใหม่ทันที
notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตารางตรวจผล (อ่านอย่างเดียว) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'แขก: ช่องที่นั่ง (seat_parties.chairs) + กติกา + ล้างที่นั่งเองเมื่อย้ายโต๊ะ',
        (select case when exists (select 1 from pg_attribute as a
                                   where a.attrelid = 'public.seat_parties'::regclass and a.attname = 'chairs'
                                     and not a.attisdropped and a.atttypid = 'text[]'::regtype)
                      and exists (select 1 from pg_constraint as c
                                   where c.conrelid = 'public.seat_parties'::regclass and c.conname = 'seat_parties_chairs_check')
                      and exists (select 1 from pg_trigger as t
                                   where t.tgrelid = 'public.seat_parties'::regclass and t.tgname = 'seat_parties_chairs'
                                     and t.tgenabled <> 'D')
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end)),
    (2, 'รหัสเก้าอี้ตรงกับที่แอปวาด (โต๊ะยาว 5 ที่ / กลม 3 ที่ / สี่เหลี่ยม 6 ที่)',
        (select case when public.seat_chair_keys('rect', 5) = array['a1', 'a2', 'a3', 'b1', 'b2']
                      and public.seat_chair_keys('round', 3) = array['r1', 'r2', 'r3']
                      and public.seat_chair_keys('square', 6) = array['a1', 'a2', 'b1', 'b2', 'c1', 'd1']
                      and public.seat_chair_keys('square', 3) = array['a1', 'a2', 'b1']
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end)),
    (3, 'ผัง: บันทึกเลขที่นั่งของโต๊ะได้ (ตัวตรวจผังรุ่น fix-14)',
        (select case when public.seat_check_layout(
                            '{"room":{"w":10,"d":10},"items":[{"id":"00000000-0000-4000-8000-000000000014","type":"table",
                              "x":5,"y":5,"w":2.4,"h":0.9,"rot":0,"shape":"rect","role":"guest","seats":2,
                              "seatno":{"scheme":"oddeven","start":"a1","first":19,"labels":{"a1":"19","b1":"20"}}}]}'::jsonb)
                          #>> '{items,0,seatno,labels,b1}' = '20'
                     then 'ถูกต้อง'
                     else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ (ต้องรันหลัง fix-12 และ fix-13 เสมอ)' end)),
    (4, 'ผัง: เลขที่นั่งซ้ำในโต๊ะเดียวกัน / เก้าอี้ไม่ครบ = บันทึกไม่ได้ ; เก้าอี้ที่แขกเลือกไว้หายไป = ถามก่อน',
        (select case when count(*) filter (where p.oid = 'public.seat_check_seatno(jsonb, text, text, integer)'::regprocedure
                                             and p.prosrc like '%เลขที่นั่ง % ซ้ำกัน%'
                                             and p.prosrc like '%ต้องมีครบ % ที่%') = 1
                      and count(*) filter (where p.oid = 'public.seat_replace_layout(public.seat_events, jsonb, integer, boolean, text, jsonb)'::regprocedure
                                             and p.prosrc like '%seat_clear_required:%'
                                             and p.prosrc like '%unassign_required:%'
                                             and p.prosrc like '%;chairs:%') = 1
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ (ต้องรันหลัง fix-12 และ fix-13 เสมอ)' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname in ('seat_check_seatno', 'seat_replace_layout'))),
    (5, 'จัดที่นั่ง: seat_assign รับ chairs + สองกลุ่มนั่งเก้าอี้เดียวกันไม่ได้ + เปลี่ยนที่นั่งไม่ย้ายโต๊ะกลับ + คืนเก้าอี้ของกลุ่มที่ไม่มา',
        (select case when p.prosrc like '%chair_taken%' and p.prosrc like '%seat_layout_chair_labels%'
                      and p.prosrc like '%same_table%' and p.prosrc like '%v_released%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ (ต้องรันหลัง fix-12 และ fix-13 เสมอ)' end
           from pg_proc as p
          where p.oid = 'public.seat_assign(uuid, jsonb, boolean)'::regprocedure)),
    (6, 'หน้าจอเห็นที่นั่งของแขก / หน้าแขกเห็นเลขที่นั่งของตัวเองเท่านั้น (จำนวนเพื่อนร่วมโต๊ะของ fix-13 ยังอยู่)',
        (select case when count(*) filter (where p.oid = 'public.seat_party_json(public.seat_parties)'::regprocedure
                                             and p.prosrc like '%''chairs''%') = 1
                      and count(*) filter (where p.oid = 'public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure
                                             and p.prosrc like '%seat_pub_chairs_json(e, p.table_id, p.chairs)%'
                                             and p.prosrc like '%''tablemates_total'', public.seat_pub_tablemates_count(e.id, p.table_id, p.id)%') = 1
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ (ต้องรันหลัง fix-12 และ fix-13 เสมอ)' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname in ('seat_party_json', 'seat_pub_match_json'))),
    (7, 'สิทธิ์: ตัวช่วยใหม่เรียกตรงไม่ได้ทุกบทบาท ; seat_assign = ผู้ใช้ที่ล็อกอินเท่านั้น ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย',
        (select case when count(*) filter (where p.proname in ('seat_parties_chairs', 'seat_chair_keys', 'seat_layout_chair_labels',
                                                                 'seat_check_seatno', 'seat_pub_chairs_json')) = 5
                      and count(*) filter (where p.proname in ('seat_parties_chairs', 'seat_chair_keys', 'seat_layout_chair_labels',
                                                                 'seat_check_seatno', 'seat_pub_chairs_json')
                                             and (has_function_privilege('anon', p.oid, 'EXECUTE')
                                                  or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                                  or has_function_privilege('service_role', p.oid, 'EXECUTE'))) = 0
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0
                      and has_function_privilege('authenticated', 'public.seat_assign(uuid, jsonb, boolean)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('service_role', 'public.seat_check_layout(jsonb)'::regprocedure, 'EXECUTE')
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%')),
    (8, 'ข้อมูลตอนนี้ (ไม่ต้องแก้อะไร)',
        (select 'ถูกต้อง — งานที่มีโต๊ะเปิดเลขที่นั่ง ' ||
                (select count(*) from public.seat_events as e
                  where exists (select 1 from jsonb_array_elements(coalesce(e.layout -> 'items', '[]'::jsonb)) as i
                                 where i ? 'seatno')) ||
                ' งาน · แขกที่เลือกที่นั่งแล้ว ' ||
                (select count(*) from public.seat_parties as p where p.chairs is not null) || ' กลุ่ม'))
  ) as x(ord, item, value)
 order by x.ord;
