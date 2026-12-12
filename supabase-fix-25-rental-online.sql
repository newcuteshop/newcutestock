-- =========================================================================
-- supabase-fix-25-rental-online.sql — ร้านเช่าชุด: เบอร์โทร/บัญชีดำ + หน้าจองออนไลน์ (ผลตรวจบัคทั้งระบบ 11/12/2569 กลุ่ม rental-b)
--
-- บอสสั่ง 11/12/2569 "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
--
-- ไฟล์นี้ทำอะไร (แก้เฉพาะฟังก์ชัน — ไม่แก้/ไม่ลบข้อมูลแถวไหนเลยตอนรัน ไม่มีตาราง/คอลัมน์ใหม่)
--   1) เบอร์ไทยแบบสากล (+66 81 234 5678) = เบอร์เดียวกับ 081-234-5678
--      เดิมพนักงานบันทึกเป็น 66812345678 ส่วนหน้าจองออนไลน์แปลงเป็น 0812345678 → เทียบกันไม่เจอ
--      ลูกค้าบัญชีดำจองผ่านได้โดยไม่ต้องยืนยัน และลูกค้าคนเดียวกันถูกสร้างซ้ำ
--      - rental_norm_phone (ใหม่ ตัวช่วยภายใน): 66 + 8-9 หลัก → 0 + 8-9 หลัก (กติกาเดียวกับหน้าจองออนไลน์)
--      - rental_json_phone: บันทึกเบอร์ใหม่/ที่แก้เป็นแบบ 0... เสมอ (แถวเดิมไม่ถูกแก้ตอนรันไฟล์นี้)
--      - rental_blacklist_phone_match: เทียบเบอร์หลัก/สำรองแบบแปลงแล้ว → เบอร์เก่าที่เก็บแบบ 66... ก็ยังเจอ
--   2) rental_public_request (ส่งคำขอจองออนไลน์)
--      - หาลูกค้าเดิม/นับคำขอค้างต่อเบอร์ ด้วยเบอร์ทั้งแบบ 0... และ 66... (ข้อมูลเก่าที่พนักงานบันทึกแบบ 66...)
--      - เบอร์ตรงกับเบอร์หลัก/เบอร์สำรองของลูกค้าบัญชีดำคนอื่น → ติดธง "blacklist_flag" ให้พนักงานเห็น (ยังรับคำขอตามเดิม)
--      - โควตา "คำขอที่ยังไม่จ่ายมัดจำถือชุดได้ไม่เกินครึ่งหนึ่ง": สลิปรอตรวจที่ยอดยังไม่ถึงมัดจำ (เช่น สลิป 0.01 บาท)
--        ไม่ได้รับยกเว้นอีกต่อไป (เดิมแนบรูปอะไรก็ได้ 0.01 บาท แล้วถือชุดได้ทุกตัว) — สลิปยอดครบมัดจำยังยกเว้นเหมือนเดิม
--   3) rental_review_slip: ร้านปฏิเสธสลิปของการจองที่ยังรอยืนยัน → ต่อเวลาถือให้ลูกค้าส่งสลิปใหม่อีก online_hold_hours
--      (เดิมร้านตรวจช้าเกินเวลาถือ แล้วกดปฏิเสธ = การจองหมดเวลาทันที ชุดหลุด ลูกค้าส่งสลิปใหม่ไม่ได้)
--   4) rental_public_range_free (ใหม่ หน้าจองออนไลน์เรียกได้ อ่านอย่างเดียว): จำนวนชิ้นที่ว่าง "ตลอดช่วง" รับ–คืน แยกไซส์
--      หน้าเลือกชุด/หน้าส่งคำขอใช้ตรวจก่อนส่ง (เดิมดูวันว่างทีละวัน → ขึ้นว่า "ว่าง" ทั้งที่ไม่มีตัวไหนว่างทั้งช่วง แล้วส่งไม่ผ่าน)
--
-- สำคัญ: แอปรุ่นใหม่ทำงานได้ทั้งก่อนและหลังรันไฟล์นี้ (ยังไม่รัน = หน้าจองใช้วิธีตรวจแบบเดิม + ตรวจจากแคตตาล็อกแทน)
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-05-rental.sql และ supabase-fix-06-rental-online.sql มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน supabase-fix-05-rental.sql หรือ supabase-fix-06-rental-online.sql ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย
--     (ไฟล์เหล่านั้นเขียนฟังก์ชันกลับเป็นแบบเดิม)
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
--   - (ไม่บังคับ อ่านอย่างเดียว) ดูว่ามีลูกค้าที่เก็บเบอร์แบบ 66... กี่คน — ไฟล์นี้ไม่แปลงให้ (ไม่แก้ข้อมูลเดิม) และระบบเทียบเจออยู่แล้ว:
--       select count(*) from public.rental_customers
--        where phone ~ '^66[0-9]{8,9}$' or phone2 ~ '^66[0-9]{8,9}$';
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน
-- =========================================================================
do $$
begin
  if to_regclass('public.rental_customers') is null
     or to_regclass('public.rental_bookings') is null
     or to_regclass('public.rental_payments') is null
     or to_regprocedure('public.rental_json_phone(jsonb, text)') is null
     or to_regprocedure('public.rental_blacklist_phone_match(uuid)') is null
     or to_regprocedure('public.rental_customer_write(uuid, jsonb, text, boolean, uuid)') is null
     or to_regprocedure('public.rental_create_core(uuid, jsonb, uuid, text, text, integer, text, integer)') is null
     or to_regprocedure('public.rental_review_slip(uuid, boolean, numeric, text, boolean)') is null
     or to_regprocedure('public.rental_unit_free(uuid, daterange, uuid)') is null then
    raise exception 'ต้องรัน supabase-fix-05-rental.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if to_regprocedure('public.rental_public_request(uuid, jsonb)') is null
     or to_regprocedure('public.rental_public_require_open()') is null
     or to_regprocedure('public.rental_public_check_dates(date, date, public.rental_settings)') is null
     or to_regprocedure('public.rental_public_item_ok(uuid)') is null
     or to_regprocedure('public.rental_public_availability(uuid, date, date)') is null then
    raise exception 'ต้องรัน supabase-fix-06-rental-online.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) เบอร์โทร: แบบสากลของไทย = เบอร์เดียวกัน
-- =========================================================================

-- fix-25: (ใหม่) เบอร์สำหรับเทียบ — ตัวเลขล้วนที่เป็นเบอร์ไทยแบบสากล 66 + 8-9 หลัก → 0 + 8-9 หลัก ; อื่นๆ คืนตามเดิม
--   กติกาเดียวกับหน้าจองออนไลน์ (rental_public_request) และแอป (lib/rental.ts rentalPhoneKey)
create or replace function public.rental_norm_phone(p_phone text)
returns text
language sql
immutable
set search_path = public
as $$
  select case when p_phone ~ '^66[0-9]{8,9}$' then '0' || substr(p_phone, 3) else p_phone end
$$;

-- เบอร์โทร: เก็บเฉพาะตัวเลข 9-15 หลัก (ขีด/ช่องว่าง/วงเล็บตัดทิ้ง)
--   คัดลอกจาก supabase-fix-05-rental.sql ทุกตัวอักษร + ส่วน "fix-25": เบอร์ไทยแบบสากลเก็บเป็นแบบ 0...
create or replace function public.rental_json_phone(p_value jsonb, p_label text)
returns text
language plpgsql
immutable
security definer
set search_path = public
as $$
declare
  v text;
begin
  v := public.product_json_text(p_value, p_label);
  if v is null then
    return null;
  end if;
  if v !~ '^[0-9 ()+.-]+$' then
    raise exception '%ใส่ได้เฉพาะตัวเลข', p_label;
  end if;
  v := regexp_replace(v, '[^0-9]', '', 'g');
  if v !~ '^[0-9]{9,15}$' then
    raise exception '%ต้องเป็นตัวเลข 9-15 หลัก', p_label;
  end if;
  return public.rental_norm_phone(v); -- fix-25: +66 81 234 5678 → 0812345678 (เดิม 66812345678)
end;
$$;

-- ลูกค้าในบัญชีดำที่ใช้เบอร์เดียวกับลูกค้าคนนี้ (เบอร์หลัก/สำรอง สลับกันได้ · เทียบตัวเลขตรงตัว เหมือนหน้าฟอร์มที่ค้นเบอร์ซ้ำ)
--   กันกรณีกรอก "ลูกค้าใหม่" ด้วยเบอร์ของคนในบัญชีดำ → ได้ลูกค้าคนใหม่ที่ไม่ติดบัญชีดำ แล้วจองผ่านโดยไม่มีใครยืนยัน
--   ไม่พบ = คืนแถวว่าง (id เป็น null)
--   คัดลอกจาก supabase-fix-05-rental.sql ทุกตัวอักษร + ส่วน "fix-25": เทียบแบบแปลงเบอร์สากลแล้ว (ข้อมูลเก่าที่เก็บ 66... ก็เจอ)
create or replace function public.rental_blacklist_phone_match(p_customer_id uuid)
returns public.rental_customers
language sql
stable
security definer
set search_path = public
as $$
  select x.*
    from public.rental_customers as x
    join public.rental_customers as me on me.id = p_customer_id
   where x.is_blacklisted
     and x.id <> me.id
     -- fix-25: เทียบแบบแปลงเบอร์สากลแล้วทั้งสองฝั่ง (เดิม: x.phone in (me.phone, me.phone2) or x.phone2 in (me.phone, me.phone2))
     and (public.rental_norm_phone(x.phone) in (public.rental_norm_phone(me.phone), public.rental_norm_phone(me.phone2))
          or public.rental_norm_phone(x.phone2) in (public.rental_norm_phone(me.phone), public.rental_norm_phone(me.phone2)))
   order by x.updated_at desc, x.id
   limit 1;
$$;

-- =========================================================================
-- 2) ส่งคำขอจองออนไลน์ — คัดลอกจาก supabase-fix-06-rental-online.sql ทุกตัวอักษร + ส่วน "fix-25"
-- =========================================================================

-- ส่งคำขอจองออนไลน์ → การจอง "รอยืนยัน" (ถือชิ้นไว้ตามเวลาถือของร้าน)
--   p_client_id = สุ่มจากเครื่องลูกค้าครั้งเดียวต่อฟอร์ม → กดส่งซ้ำ/เน็ตหลุด ได้การจองเดิม (ต้องเป็นเบอร์เดียวกัน)
--   payload = {name, phone, line_id?, note?, event_date?, pickup_date, return_date, lines:[{item_id, size}] (1..10),
--              consent: true, accept_terms: true, website: '' (ช่องดักบอท ต้องว่าง)}
--   ส่วนลด/ค่าส่ง/สถานะ/รหัสชิ้น ที่แนบมาในคำขอจะถูกละทิ้ง (ลูกค้ากำหนดราคาเองไม่ได้)
create or replace function public.rental_public_request(p_client_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.rental_settings;
  v_today date := public.pos_bkk_today();
  v_actor constant text := 'ลูกค้าออนไลน์';
  v_found record;
  v_raw text;
  v_name text;
  v_phone text;
  v_line text;
  v_note text;
  v_event date;
  v_pick date;
  v_ret date;
  v_lines jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_item uuid;
  v_size text;
  it public.rental_items%rowtype;
  v_range daterange;
  v_unit uuid;
  v_chosen uuid[] := '{}';
  v_items_seen text[] := '{}';
  v_req_n integer;
  v_units_n integer;
  v_free_n integer;
  v_cust uuid;
  v_existing boolean := false;
  c public.rental_customers%rowtype;
  v_id uuid;
  b public.rental_bookings%rowtype;
  v_phone66 text; -- fix-25: เบอร์เดียวกันแบบสากล (ข้อมูลเก่าที่พนักงานบันทึกแบบ 66...)
  v_bl public.rental_customers%rowtype; -- fix-25: ลูกค้าบัญชีดำคนอื่นที่ใช้เบอร์นี้ (เบอร์หลัก/สำรอง)
begin
  -- ส่งคำขอจองผ่าน API ของแอปเท่านั้น (จำกัดจำนวนครั้งต่อ IP ก่อนถึงฐานข้อมูล) — แม้มีคนเผลอให้สิทธิ์ anon ภายหลัง ก็ยังเรียกตรงไม่ได้
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    raise exception 'ส่งคำขอจองผ่านหน้าจองออนไลน์ของร้านเท่านั้น' using errcode = '42501';
  end if;
  if p_client_id is null then
    raise exception 'รหัสคำขอไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'ข้อมูลการจองไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
  end if;
  -- ช่องดักบอท (ซ่อนจากคนจริง): มีค่า = ปฏิเสธด้วยข้อความกลางๆ ไม่บอกเหตุผล
  if nullif(public.product_clean_text(p_payload ->> 'website'), '') is not null then
    raise exception 'ส่งคำขอไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  end if;

  -- เบอร์มือถือ/เบอร์บ้านไทย 9-10 หลัก (+66 แปลงเป็น 0)
  v_raw := public.product_json_text(p_payload -> 'phone', 'เบอร์โทร');
  if v_raw is null then
    raise exception 'กรุณากรอกเบอร์โทร';
  end if;
  if v_raw !~ '^[0-9 ()+.-]+$' then
    raise exception 'เบอร์โทรใส่ได้เฉพาะตัวเลข';
  end if;
  v_phone := regexp_replace(v_raw, '[^0-9]', '', 'g');
  if v_phone ~ '^66[0-9]{8,9}$' then
    v_phone := '0' || substr(v_phone, 3);
  end if;
  if v_phone !~ '^0[0-9]{8,9}$' then
    raise exception 'เบอร์โทรต้องเป็นเบอร์ไทย 9-10 หลัก ขึ้นต้นด้วย 0 (เช่น 0812345678)';
  end if;
  v_phone66 := '66' || substr(v_phone, 2); -- fix-25

  -- ส่งซ้ำด้วยรหัสคำขอเดิม → คืนการจองเดิม (เฉพาะการจองออนไลน์ของเบอร์เดียวกัน — ไม่ให้เดารหัสแล้วได้ลิงก์ของคนอื่น)
  select b2.id, b2.source, c2.phone into v_found
    from public.rental_bookings as b2
    join public.rental_customers as c2 on c2.id = b2.customer_id
   where b2.client_id = p_client_id;
  if found then
    if v_found.source = 'online' and public.rental_norm_phone(v_found.phone) = v_phone then -- fix-25: ลูกค้าเดิมเก็บเบอร์แบบ 66...
      select x.* into b from public.rental_bookings as x where x.id = v_found.id;
      return jsonb_build_object('already_saved', true, 'booking_no', b.booking_no, 'token', b.public_token,
                                'status_path', '/book/status/' || b.public_token, 'status', b.status,
                                'expires_at', b.expires_at, 'deposit_required', b.deposit_required,
                                'grand_total', b.grand_total);
    end if;
    raise exception 'คำขอนี้ถูกใช้ไปแล้ว กรุณาโหลดหน้าใหม่แล้วส่งอีกครั้ง';
  end if;

  s := public.rental_public_require_open();

  if p_payload -> 'consent' is distinct from 'true'::jsonb then
    raise exception 'กรุณายินยอมให้ร้านเก็บและใช้ข้อมูลส่วนบุคคลเพื่อการจอง (PDPA)';
  end if;
  if p_payload -> 'accept_terms' is distinct from 'true'::jsonb then
    raise exception 'กรุณาอ่านและยอมรับข้อตกลงการเช่าชุด';
  end if;

  v_name := public.rental_json_text(p_payload -> 'name', 'ชื่อ', 100);
  if v_name is null then
    raise exception 'กรุณากรอกชื่อผู้จอง';
  end if;
  v_line := public.rental_json_text(p_payload -> 'line_id', 'LINE ID', 50);
  v_note := public.rental_json_text(p_payload -> 'note', 'ข้อความถึงร้าน', 500);
  v_event := public.rental_json_date(p_payload -> 'event_date', 'วันงาน');
  if v_event is not null and (v_event < v_today or v_event > v_today + 730) then
    raise exception 'วันงานต้องไม่ก่อนวันนี้ และไม่เกิน 2 ปีข้างหน้า';
  end if;
  v_pick := public.rental_json_date(p_payload -> 'pickup_date', 'วันรับชุด');
  v_ret := public.rental_json_date(p_payload -> 'return_date', 'วันคืนชุด');
  perform public.rental_public_check_dates(v_pick, v_ret, s);

  if jsonb_typeof(p_payload -> 'lines') is distinct from 'array' or jsonb_array_length(p_payload -> 'lines') = 0 then
    raise exception 'กรุณาเลือกชุดอย่างน้อย 1 รายการ';
  end if;
  if jsonb_array_length(p_payload -> 'lines') > 10 then
    raise exception 'จองออนไลน์ได้ไม่เกิน 10 รายการต่อครั้ง';
  end if;

  -- จำกัดจำนวนคำขอค้าง: ทำทีละคำขอ (สองคำขอพร้อมกันจะไม่เกินโควตาเพราะนับหลังได้ล็อก)
  perform pg_advisory_xact_lock(hashtext('public.rental_public_request'));
  perform public.rental_expire_pending();
  if exists (select 1 from public.rental_bookings as x where x.client_id = p_client_id) then
    raise exception 'คำขอนี้กำลังบันทึกอยู่ กรุณาโหลดหน้าใหม่';
  end if;
  if (select count(*) from public.rental_bookings as x
        join public.rental_customers as y on y.id = x.customer_id
       where x.status = 'pending' and x.source = 'online' and y.phone in (v_phone, v_phone66)) >= 3 then -- fix-25: + แบบ 66...
    raise exception 'เบอร์นี้มีคำขอจองที่รอร้านยืนยันอยู่ 3 รายการแล้ว กรุณารอร้านติดต่อกลับ หรือติดต่อร้านโดยตรง';
  end if;
  if (select count(*) from public.rental_bookings as x where x.status = 'pending' and x.source = 'online') >= 200 then
    raise exception 'ขณะนี้มีคำขอจองรอร้านยืนยันจำนวนมาก กรุณาติดต่อร้านโดยตรง';
  end if;
  -- เบอร์เดียวถือชุดที่ยังรอยืนยันได้รวมไม่เกิน 10 ชิ้น (กันคนส่งคำขอเต็มโควตาเพื่อกันชุดทั้งร้านไว้)
  if (select count(*) from public.rental_booking_lines as l
        join public.rental_bookings as x on x.id = l.booking_id
        join public.rental_customers as y on y.id = x.customer_id
       where x.status = 'pending' and x.source = 'online' and y.phone in (v_phone, v_phone66)) -- fix-25: + แบบ 66...
     + jsonb_array_length(p_payload -> 'lines') > 10 then
    raise exception 'เบอร์นี้มีชุดที่รอร้านยืนยันรวมเกิน 10 ชิ้นแล้ว กรุณารอร้านติดต่อกลับ หรือติดต่อร้านโดยตรง';
  end if;

  -- รายการชุด: เฉพาะชุดที่แสดงบนหน้าจองออนไลน์ / ไม่ระบุไซส์ = ชุดฟรีไซส์เท่านั้น (เลือกชิ้นฟรีไซส์ที่ว่างให้)
  for v_elem in select e.elem from jsonb_array_elements(p_payload -> 'lines') as e(elem)
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'ข้อมูลรายการชุดไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
    end if;
    v_item := public.product_json_uuid(v_elem -> 'item_id', 'ชุด');
    v_size := public.rental_json_text(v_elem -> 'size', 'ไซส์', 20);
    select i.* into it from public.rental_items as i where i.id = v_item;
    if v_item is null or not found or not public.rental_public_item_ok(v_item) then
      raise exception 'ไม่พบชุดที่เลือก หรือชุดนี้ปิดรับจองออนไลน์แล้ว กรุณาโหลดหน้าใหม่';
    end if;
    -- คำขอออนไลน์ที่ยังไม่จ่ายมัดจำ (ไม่มีเงิน/ไม่มีสลิปรอตรวจ) ถือชุดแบบ+ไซส์เดียวกันในช่วงวันที่ทับกันได้ไม่เกินครึ่งหนึ่ง
    --   ของชิ้นไซส์นั้น (อย่างน้อย 1 ชิ้น) — เหลือชิ้นให้ลูกค้าหน้าร้าน/ลูกค้าที่โอนแล้วเสมอ แม้มีคนส่งคำขอปลอมจำนวนมาก
    --   fix-25: "มีสลิปรอตรวจ" ยกเว้นเฉพาะเมื่อยอดในสลิปรอตรวจรวมแล้วถึงมัดจำ — สลิปยอดเล็ก (เช่น 0.01 บาท แนบรูปอะไรก็ได้)
    --   ไม่ทำให้พ้นโควตาอีก (เดิมส่งสลิป 0.01 บาททุกคำขอ แล้วถือชุดได้ทุกตัว) ; ลูกค้าที่โอนมัดจำครบแล้วรอร้านตรวจ ยังไม่นับเหมือนเดิม
    if not ((it.id::text || '|' || lower(coalesce(v_size, ''))) = any(v_items_seen)) then
      v_items_seen := v_items_seen || (it.id::text || '|' || lower(coalesce(v_size, '')));
      v_range := public.rental_block_range(it.id, v_pick, v_ret);
      -- นับด้วยตัวอ่านเดียวกับลูป (uuid ตัวพิมพ์ใหญ่/มีวงเล็บ หรือไซส์มีช่องว่าง ก็นับเป็นชุด+ไซส์เดียวกัน — เลี่ยงโควตาไม่ได้)
      select count(*) into v_req_n
        from jsonb_array_elements(p_payload -> 'lines') as e(x)
       where jsonb_typeof(e.x) = 'object'
         and public.product_json_uuid(e.x -> 'item_id', 'ชุด') = it.id
         and lower(coalesce(public.rental_json_text(e.x -> 'size', 'ไซส์', 20), '')) = lower(coalesce(v_size, ''));
      select count(*), count(*) filter (where public.rental_unit_free(u.id, v_range))
        into v_units_n, v_free_n
        from public.rental_units as u
       where u.item_id = it.id and u.status = 'available'
         and lower(coalesce(u.size, '')) = lower(coalesce(v_size, ''));
      -- ขอมากกว่าจำนวนชิ้นที่ว่าง = ไม่ว่างอยู่แล้ว (ให้ข้อความ "ไม่ว่าง" ตามปกติด้านล่าง)
      if v_req_n <= v_free_n
         and v_req_n + (select count(*)
              from public.rental_booking_lines as l
              join public.rental_units as u on u.id = l.unit_id
              join public.rental_bookings as x on x.id = l.booking_id
             where l.item_id = it.id and l.blocking and l.block_range && v_range
               and lower(coalesce(u.size, '')) = lower(coalesce(v_size, ''))
               and x.status = 'pending' and x.source = 'online' and x.paid <= 0.005
               -- fix-25: เดิม "and not exists (สลิปรอตรวจใดๆ)" → นับ ถ้าเงินที่จ่าย + สลิปรอตรวจ ยังไม่ถึงมัดจำ
               and x.paid + coalesce((select sum(p.amount) from public.rental_payments as p
                                       where p.booking_id = x.id and p.status = 'pending_review' and p.voided_at is null
                                         and p.kind = 'payment'), 0)
                   < greatest(x.deposit_required, 0.01) - 0.005)
         > greatest(1, ceil(v_units_n / 2.0)) then
        raise exception '%', format('ชุด %s %s%s มีคำขอจองออนไลน์ที่ยังไม่ชำระมัดจำในช่วงวันที่นี้ครบจำนวนที่เปิดให้จองออนไลน์แล้ว กรุณาติดต่อร้านโดยตรง หรือลองใหม่ภายหลัง',
          it.code, it.name, case when v_size is null then '' else ' ไซส์ ' || v_size end);
      end if;
    end if;
    if v_size is not null then
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('item_id', it.id, 'size', v_size));
    else
      if not exists (select 1 from public.rental_units as u
                      where u.item_id = it.id and u.status = 'available' and u.size is null) then
        raise exception 'กรุณาเลือกไซส์ของชุด % %', it.code, it.name;
      end if;
      v_range := public.rental_block_range(it.id, v_pick, v_ret);
      select u.id into v_unit
        from public.rental_units as u
       where u.item_id = it.id and u.status = 'available' and u.size is null
         and not (u.id = any(v_chosen))
         and public.rental_unit_free(u.id, v_range)
       order by u.unit_code, u.id
       limit 1;
      if v_unit is null then
        raise exception 'ชุด % % (ฟรีไซส์) ไม่ว่างในช่วงวันที่เลือก กรุณาเลือกวันอื่น', it.code, it.name;
      end if;
      v_chosen := v_chosen || v_unit;
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('item_id', it.id, 'unit_id', v_unit));
    end if;
  end loop;

  -- ลูกค้า: เบอร์ที่มีอยู่แล้ว = ผูกกับลูกค้าเดิม (ไม่แก้ข้อมูลเดิม ไม่เปิดเผยข้อมูลเดิม; ถ้ามีหลายคน เลือกคนที่ติดบัญชีดำก่อน
  --   เพื่อให้พนักงานเห็นธง) / ไม่มี = สร้างลูกค้าใหม่ ช่องทาง "ออนไลน์"
  select x.* into c
    from public.rental_customers as x
   where x.phone in (v_phone, v_phone66) -- fix-25: เดิม x.phone = v_phone (ลูกค้าที่พนักงานบันทึกเบอร์แบบ 66... ไม่เจอ → สร้างซ้ำ)
   order by x.is_blacklisted desc, x.updated_at desc, x.id
   limit 1;
  if found then
    v_cust := c.id;
    v_existing := true;
  else
    v_cust := public.rental_customer_write(null, jsonb_build_object('name', v_name, 'phone', v_phone, 'line_id', v_line),
                                           'online', false, null);
    select x.* into c from public.rental_customers as x where x.id = v_cust;
  end if;

  -- fix-25: เบอร์นี้เป็นเบอร์หลัก/เบอร์สำรองของลูกค้าบัญชีดำคนอื่น (เทียบทั้งแบบ 0... และ 66...) → ติดธงให้พนักงานเห็น
  --   (ผูกลูกค้าด้วยเบอร์หลักเท่านั้นเหมือนเดิม — เบอร์สำรองมักเป็นเบอร์ญาติ ไม่ผูกการจองให้คนนั้น)
  if not coalesce(c.is_blacklisted, false) then
    select x.* into v_bl
      from public.rental_customers as x
     where x.is_blacklisted
       and x.id <> v_cust
       and (x.phone in (v_phone, v_phone66) or x.phone2 in (v_phone, v_phone66))
     order by x.updated_at desc, x.id
     limit 1;
  end if;

  -- สร้างการจองด้วยตัวช่วยเดียวกับพนักงาน — ส่งเฉพาะช่องที่ลูกค้ากำหนดได้
  --   (ชนกับการจองอื่นในเสี้ยววินาทีเดียวกัน → ข้อความกลางๆ ไม่บอกเลขการจองของคนอื่น)
  begin
    v_id := public.rental_create_core(
      p_client_id,
      jsonb_build_object('pickup_date', v_pick, 'return_date', v_ret, 'event_date', v_event,
                         'customer_note', v_note, 'lines', v_lines),
      v_cust, 'online', 'pending', s.online_hold_hours, v_actor, 10);
  exception when others then
    if sqlerrm like '%ชนกับการจอง%' or sqlerrm like '%เพิ่งถูกจองจากเครื่องอื่น%' or sqlerrm like '%ยังไม่ได้คืนจากการจอง%' then
      raise exception 'ชุดที่เลือกเพิ่งถูกจองไป กรุณาเลือกวันหรือไซส์อื่น';
    end if;
    raise;
  end;

  -- ชื่อที่ลูกค้าพิมพ์ (หน้าสถานะใช้ชื่อนี้ ไม่ใช่ชื่อที่ร้านบันทึกไว้ของเบอร์นั้น)
  update public.rental_bookings as x set online_name = v_name where x.id = v_id;

  perform public.rental_log(v_id, 'online_request', jsonb_build_object(
    'name', v_name, 'line_id', v_line, 'linked_existing_customer', v_existing,
    'name_differs', v_existing and lower(c.name) <> lower(v_name),
    'blacklisted', c.is_blacklisted,
    'blacklist_phone_match', v_bl.id is not null), v_actor); -- fix-25
  if c.is_blacklisted then
    -- รับคำขอไว้ตามปกติ (ไม่บอกลูกค้า) แต่ติดธงให้พนักงานเห็นก่อนยืนยัน
    perform public.rental_log(v_id, 'blacklist_flag', jsonb_build_object('reason', c.blacklist_reason), v_actor);
  elsif v_bl.id is not null then
    -- fix-25: เบอร์ตรงกับลูกค้าบัญชีดำคนอื่น — รับคำขอไว้ตามปกติ (ไม่บอกลูกค้า) แต่ติดธงพร้อมชื่อคนนั้นให้พนักงานตรวจก่อนยืนยัน
    perform public.rental_log(v_id, 'blacklist_flag', jsonb_build_object(
      'reason', v_bl.blacklist_reason, 'phone_match', true,
      'blacklisted_customer_id', v_bl.id, 'blacklisted_name', v_bl.name), v_actor);
  end if;

  select x.* into b from public.rental_bookings as x where x.id = v_id;
  return jsonb_build_object('already_saved', false, 'booking_no', b.booking_no, 'token', b.public_token,
                            'status_path', '/book/status/' || b.public_token, 'status', b.status,
                            'expires_at', b.expires_at, 'deposit_required', b.deposit_required,
                            'grand_total', b.grand_total);
end;
$$;

-- =========================================================================
-- 3) ตรวจสลิป — คัดลอกจาก supabase-fix-05-rental.sql ทุกตัวอักษร + ส่วน "fix-25"
--    ปฏิเสธสลิปของการจองที่ยังรอยืนยัน → ต่อเวลาถือให้ลูกค้าส่งสลิปใหม่ (นับจากตอนปฏิเสธ ไม่ใช่ตอนลูกค้าส่ง)
-- =========================================================================

-- ตรวจสลิปจากลูกค้า: อนุมัติ (แก้ยอดได้) / ปฏิเสธ (ต้องมีเหตุผล)
--   p_confirm_booking = true → การจองที่รอยืนยันจะถูกยืนยันอัตโนมัติ "เมื่อเงินถึงมัดจำแล้ว"
--   (ยอดในสลิปคือเงินที่เข้ามาจริง จึงอนุมัติได้แม้เกินยอดค้าง — ส่วนเกินให้บันทึกคืนเงิน)
create or replace function public.rental_review_slip(p_payment_id uuid, p_approve boolean, p_amount numeric default null,
                                                     p_reason text default null, p_confirm_booking boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  p public.rental_payments%rowtype;
  b public.rental_bookings;
  v_amount numeric;
  v_reason text;
  v_confirmed boolean := false;
  v_warning text;
  v_hold_until timestamptz; -- fix-25
begin
  v_uid := public.rental_require(false);
  perform public.rental_expire_pending();
  if p_approve is null then
    raise exception 'กรุณาเลือกอนุมัติหรือปฏิเสธ';
  end if;
  select x.* into p from public.rental_payments as x where x.id = p_payment_id;
  if not found then
    raise exception 'ไม่พบสลิปนี้';
  end if;
  b := public.rental_lock_booking(p.booking_id);
  select x.* into p from public.rental_payments as x where x.id = p_payment_id for update;
  if p.status <> 'pending_review' or p.voided_at is not null then
    raise exception 'สลิปนี้ตรวจไปแล้ว กรุณาโหลดหน้าใหม่';
  end if;

  if p_approve then
    -- ปิดงานแล้ว (ปกติเกิดไม่ได้: ปิดงานต้องตรวจสลิปให้หมดก่อน) — กันไว้อีกชั้นไม่ให้ยอดของงานที่ปิดแล้วเปลี่ยน
    if b.status = 'completed' then
      raise exception 'การจองนี้ปิดงานแล้ว อนุมัติสลิปไม่ได้ — ถ้าเงินเข้ามาจริงให้ติดต่อลูกค้าเรื่องคืนเงิน แล้วกด "ปฏิเสธ" พร้อมเหตุผล';
    end if;
    v_amount := public.rental_check_money(coalesce(p_amount, p.amount), 'ยอดเงินในสลิป', false);
    update public.rental_payments as x
       set status = 'confirmed', amount = v_amount, reviewed_by = v_uid, reviewed_at = now(), confirmed_at = now(),
           receipt_no = public.rental_next_no('rental_receipt')
     where x.id = p.id;
    perform public.rental_recalc(b.id);
    select x.* into b from public.rental_bookings as x where x.id = b.id;
    if coalesce(p_confirm_booking, true) and b.status = 'pending' and b.deposit_met then
      update public.rental_bookings as x
         set status = 'confirmed', confirmed_at = now(), expires_at = null
       where x.id = b.id;
      v_confirmed := true;
    end if;
    perform public.rental_log(b.id, 'slip_approve', jsonb_build_object('payment_id', p.id, 'claimed', p.amount,
                                                                      'amount', v_amount, 'auto_confirmed', v_confirmed,
                                                                      'booking_status', b.status));
    -- เงินเข้าการจองที่ยกเลิก/หมดเวลา/ไม่มารับ: รับเงินไว้ตามจริง แต่บอกหน้าจอให้เตือนเรื่องคืนเงิน
    if b.status in ('cancelled', 'expired', 'no_show') then
      v_warning := format('การจองนี้%s ยอดนี้ถูกบันทึกเป็นเงินที่รับไว้ — ถ้าไม่ได้ริบมัดจำ ต้องบันทึก "คืนเงิน" ให้ลูกค้า',
                          case b.status when 'cancelled' then 'ถูกยกเลิกแล้ว' when 'expired' then 'หมดเวลาถือแล้ว'
                                        else 'ถูกบันทึกว่าไม่มารับชุด' end);
    end if;
    if v_confirmed then
      perform public.rental_log(b.id, 'confirm', jsonb_build_object('by_slip', p.id, 'paid', b.paid));
    end if;
  else
    v_reason := public.rental_reason(p_reason, 'เหตุผลที่ปฏิเสธสลิป');
    update public.rental_payments as x
       set status = 'rejected', reject_reason = v_reason, reviewed_by = v_uid, reviewed_at = now()
     where x.id = p.id;
    perform public.rental_recalc(b.id);
    -- fix-25: การจองยังรอยืนยัน → ต่อเวลาถือให้อย่างน้อยอีก online_hold_hours นับจากตอนนี้ ให้ลูกค้าส่งสลิปใบใหม่ทัน
    --   (เดิมเวลาถือนับจากตอนลูกค้าส่งสลิป — ร้านตรวจช้าเกินเวลาถือแล้วกดปฏิเสธ = หมดเวลาทันที ชุดหลุด ส่งสลิปใหม่ไม่ได้)
    if b.status = 'pending' then
      update public.rental_bookings as x
         set expires_at = greatest(coalesce(x.expires_at, now()),
                                   now() + make_interval(hours => (select coalesce(s.online_hold_hours, 24)
                                                                     from public.rental_settings as s where s.id)))
       where x.id = b.id
      returning x.expires_at into v_hold_until;
    end if;
    perform public.rental_log(b.id, 'slip_reject', jsonb_build_object('payment_id', p.id, 'amount', p.amount, 'reason', v_reason)
                                                   || jsonb_strip_nulls(jsonb_build_object('hold_until', v_hold_until))); -- fix-25
  end if;
  return public.rental_booking_json(b.id, true) || jsonb_build_object('review_warning', v_warning);
end;
$$;

-- =========================================================================
-- 4) fix-25: (ใหม่) จำนวนชิ้นที่ว่าง "ตลอดช่วง" รับ–คืน แยกไซส์ — หน้าจองออนไลน์เรียกได้ (อ่านอย่างเดียว)
--    นับแบบเดียวกับตอนส่งคำขอจองทุกอย่าง: ชิ้นพร้อมให้เช่า + ไม่มีการจองทับช่วงรับ–คืนที่รวมวันเตรียม/ซักชุด
--    (rental_public_availability นับทีละวัน — วันละตัวคนละตัวกันได้ จึงขึ้น "ว่าง" ทั้งที่ไม่มีตัวไหนว่างทั้งช่วง)
--    ไม่คืนรหัสชิ้นจริง/การจองของคนอื่น — คืนแค่ไซส์ + จำนวน
-- =========================================================================
create or replace function public.rental_public_range_free(p_item_id uuid, p_pickup date, p_return date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.rental_settings;
  v_range daterange;
  v_sizes jsonb;
begin
  s := public.rental_public_require_open();
  perform public.rental_expire_pending();
  perform public.rental_public_check_dates(p_pickup, p_return, s);
  if p_item_id is null or not public.rental_public_item_ok(p_item_id) then
    raise exception 'ไม่พบชุดนี้ (อาจปิดรับจองออนไลน์แล้ว)';
  end if;
  v_range := public.rental_block_range(p_item_id, p_pickup, p_return);

  select coalesce(jsonb_agg(jsonb_build_object('size', g.size, 'free', g.free)
                            order by public.product_size_rank(g.size), g.size), '[]'::jsonb)
    into v_sizes
    from (select u.size, count(*) filter (where public.rental_unit_free(u.id, v_range))::integer as free
            from public.rental_units as u
           where u.item_id = p_item_id and u.status = 'available'
           group by u.size) as g;

  return jsonb_build_object('item_id', p_item_id, 'pickup_date', p_pickup, 'return_date', p_return, 'sizes', v_sizes);
end;
$$;

-- =========================================================================
-- 5) สิทธิ์เรียกฟังก์ชัน (เหมือนไฟล์เดิมของแต่ละตัว — create or replace คงสิทธิ์เดิมไว้อยู่แล้ว ใส่ซ้ำกันพลาด)
-- =========================================================================
-- ตัวช่วยภายใน: ไม่มีใครเรียกตรงจาก API ได้ (ใหม่ — Supabase ให้สิทธิ์ฟังก์ชันใหม่อัตโนมัติ จึงต้อง revoke ให้ครบทุกบทบาท)
revoke all on function public.rental_norm_phone(text) from public, anon, authenticated, service_role;
-- เหมือน supabase-fix-05-rental.sql
revoke all on function public.rental_json_phone(jsonb, text) from public, anon, authenticated;
revoke all on function public.rental_blacklist_phone_match(uuid) from public, anon, authenticated;
revoke all on function public.rental_review_slip(uuid, boolean, numeric, text, boolean) from public, anon;
grant execute on function public.rental_review_slip(uuid, boolean, numeric, text, boolean) to authenticated;
-- เหมือน supabase-fix-06-rental-online.sql: ส่งคำขอจอง = service role (API ของแอป) เท่านั้น
revoke all on function public.rental_public_request(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.rental_public_request(uuid, jsonb) to service_role;
-- หน้าจองออนไลน์ (เหมือน rental_public_availability)
revoke all on function public.rental_public_range_free(uuid, date, date) from public;
grant execute on function public.rental_public_range_free(uuid, date, date) to anon, authenticated, service_role;

notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้ ไม่บันทึกอะไร) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'เบอร์ไทยแบบสากลเป็นเบอร์เดียวกัน: +66 81 234 5678 → 0812345678 ; เบอร์ต่างประเทศ/เบอร์ 0... คงเดิม',
        (select case when public.rental_json_phone(to_jsonb('+66 81 234 5678'::text), 'เบอร์โทร') = '0812345678'
                      and public.rental_json_phone(to_jsonb('66-2-123-4567'::text), 'เบอร์โทร') = '021234567'
                      and public.rental_json_phone(to_jsonb('081-234-5678'::text), 'เบอร์โทร') = '0812345678'
                      and public.rental_json_phone(to_jsonb('+1 415 555 0100'::text), 'เบอร์โทร') = '14155550100'
                      and public.rental_norm_phone('668123456789') = '668123456789'
                      and public.rental_norm_phone(null) is null
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end)),
    (2, 'ตรวจบัญชีดำด้วยเบอร์ (พนักงาน) เทียบแบบแปลงเบอร์สากลแล้ว',
        (select case when p.prosrc like '%fix-25%' and p.prosrc like '%rental_norm_phone(x.phone2)%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p where p.oid = 'public.rental_blacklist_phone_match(uuid)'::regprocedure)),
    (3, 'ส่งคำขอจองออนไลน์: เบอร์ 66... + ธงบัญชีดำจากเบอร์สำรอง + โควตาครึ่งหนึ่งไม่ยกเว้นสลิปยอดเล็ก',
        (select case when p.prosrc like '%v_phone66%' and p.prosrc like '%''phone_match'', true%'
                      and p.prosrc like '%greatest(x.deposit_required, 0.01) - 0.005%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p where p.oid = 'public.rental_public_request(uuid, jsonb)'::regprocedure)),
    (4, 'ปฏิเสธสลิปของการจองที่รอยืนยัน = ต่อเวลาถือให้ส่งสลิปใหม่',
        (select case when p.prosrc like '%fix-25%' and p.prosrc like '%returning x.expires_at into v_hold_until%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p where p.oid = 'public.rental_review_slip(uuid, boolean, numeric, text, boolean)'::regprocedure)),
    (5, 'สิทธิ์: ตรวจวันว่างตลอดช่วง ลูกค้าเรียกได้ ; ตัวช่วยเบอร์โทร/ตรวจบัญชีดำ เรียกตรงไม่ได้ ; ส่งคำขอจอง = API ของแอปเท่านั้น ; ตรวจสลิป = พนักงาน',
        (select case when has_function_privilege('anon', 'public.rental_public_range_free(uuid, date, date)'::regprocedure, 'EXECUTE')
                      and has_function_privilege('authenticated', 'public.rental_public_range_free(uuid, date, date)'::regprocedure, 'EXECUTE')
                      and has_function_privilege('service_role', 'public.rental_public_range_free(uuid, date, date)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('anon', 'public.rental_norm_phone(text)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('authenticated', 'public.rental_norm_phone(text)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('service_role', 'public.rental_norm_phone(text)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('anon', 'public.rental_json_phone(jsonb, text)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('authenticated', 'public.rental_json_phone(jsonb, text)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('anon', 'public.rental_blacklist_phone_match(uuid)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('authenticated', 'public.rental_blacklist_phone_match(uuid)'::regprocedure, 'EXECUTE')
                      and has_function_privilege('service_role', 'public.rental_public_request(uuid, jsonb)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('anon', 'public.rental_public_request(uuid, jsonb)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('authenticated', 'public.rental_public_request(uuid, jsonb)'::regprocedure, 'EXECUTE')
                      and has_function_privilege('authenticated', 'public.rental_review_slip(uuid, boolean, numeric, text, boolean)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('anon', 'public.rental_review_slip(uuid, boolean, numeric, text, boolean)'::regprocedure, 'EXECUTE')
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end))
  ) as x(ord, item, value)
 order by x.ord;
