-- =========================================================================
-- supabase-fix-28-seating-post.sql — ร้านผังงานแต่ง: แก้ฝั่งฐานข้อมูลจากผลตรวจระบบรอบ 3 (12/12/2569)
--
-- บอสสั่ง 11/12/2569 "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
--
-- ไฟล์นี้ทำอะไร (แก้เฉพาะฟังก์ชัน — ไม่แก้รายชื่อแขก/โต๊ะ/ผัง/ซอง/ประวัติที่เก็บไว้ ไม่เพิ่มตาราง/คอลัมน์ ไม่ลบอะไร)
--   1) ลบข้อมูลส่วนตัวหลังวันงาน (seat_purge_event_personal): ตัดหมายเหตุเดิมของแขกที่เก็บไว้ในประวัติด้วย
--      เดิม: "ตั้งความสำคัญหลายรายชื่อ" (fix-17) เก็บหมายเหตุเดิมของแขกไว้ในประวัติ (detail.before) แต่ตอนลบข้อมูลส่วนตัว
--            ตัดแค่ชื่อ → หมายเหตุ (มักมีเบอร์โทร/แพ้อาหาร) ยังอ่านได้ ทั้งที่หน้าจอบอกว่าลบหมายเหตุแล้ว
--      เหตุผลที่ทีมงานพิมพ์ตอนลบแขก/ยกเลิกเช็คอิน ยังเก็บไว้เหมือนเดิม (เป็นประวัติการทำงาน ไม่ใช่ข้อมูลแขก)
--      งานที่ลบข้อมูลส่วนตัวไปแล้วก่อนรันไฟล์นี้ = ไม่แตะ (ตารางตรวจผลท้ายไฟล์บอกจำนวนแถวที่ยังมีหมายเหตุเดิม — ถ้ามากกว่า 0 ถามบอสก่อน)
--   2) นำเข้ารายชื่อ (seat_import_parties): เวลาเพิ่มเรียงตามแถวในไฟล์ (แถวละ 1 มิลลิวินาที)
--      เดิม: ทั้งไฟล์ได้เวลาเดียวกัน → รายชื่อแต่ละฝ่าย/ใบพิมพ์โต๊ะลงทะเบียน/CSV เรียงสลับตามรหัสสุ่ม (บอส: "อย่าสลับเด็ดขาด")
--      แขกที่นำเข้าไปแล้วก่อนรันไฟล์นี้ = ไม่แตะ (ลำดับในไฟล์เดิมไม่ได้เก็บไว้ที่ไหน)
--      สร้างงานใหม่แบบ "คัดลอกงานเดิม + แขก" (seat_create_event) ก็เหมือนกัน: แขกที่คัดลอกเรียงตามลำดับของงานเดิม (ข้อ 6)
--   3) แขกที่ตอบ "ไม่มา" ทางลิงก์ (ระบบเก็บจำนวนที่ตอบ 0/0) แล้วทีมงานตั้ง "มา" (หน้าแก้ไขแขก / ตั้งหลายรายชื่อ)
--      เดิม: ยังนับ 0 ที่นั่ง/0 คนทุกที่ (โต๊ะดูว่าง, หน้าแขกขึ้น "สำหรับ 0 ท่าน", โต๊ะลงทะเบียนตั้งต้น 1 คน)
--      ตอนนี้: ตั้งสถานะอื่นที่ไม่ใช่ "ไม่มา" โดยไม่ได้ส่งจำนวนมาด้วย + จำนวนที่ตอบรวมเป็น 0 → ล้างเป็นว่าง (= นับตามที่เชิญ)
--      จำนวนที่ตอบจริง (มากกว่า 0) ไม่แตะ ; แอปรุ่นใหม่ล้างให้เองอยู่แล้ว — ไฟล์นี้กันจากแอปรุ่นเก่า/ทุกทาง
--      ฟังก์ชันที่แก้: seat_read_party (ตัวช่วยของหน้าแก้ไขแขก) · seat_bulk_update_parties (คัดลอกจาก fix-17 — ความสำคัญยังอยู่ครบ)
--   4) จัดโต๊ะจากหน้าแก้ไขแขก (seat_save_party ส่ง table_id) และ walk-in ลงโต๊ะ (seat_walkin): ตรวจที่นั่งของโต๊ะปลายทาง
--      เดิม: ไม่ตรวจเลย → สองเครื่องดูตัวเลขโต๊ะรอบก่อน (อัปเดตทุก 15–60 วินาที) จัดคนลงโต๊ะเดียวกันจนเกินโดยไม่มีใครเห็น
--      ตอนนี้: นับแบบเดียวกับ "ย้ายโต๊ะ" (seat_assign) และล็อกงานแบบต่อคิวเหมือนกัน — จะเกิน = ไม่บันทึก + hint 'over_capacity'
--        หน้าแก้ไขแขก: ติ๊ก "จัดเกิน" แล้วกดบันทึกอีกครั้ง (แอปส่ง force: true มาในข้อมูลเดิม — ไม่มีฟังก์ชันใหม่)
--          ข้อความบอกด้วยว่า "ติ๊กแล้วยังขึ้นข้อความนี้ = โหลดหน้าใหม่ก่อน" (แอปรุ่นก่อนที่ยังเปิดค้างไม่ส่ง force)
--        แขกเดิมย้ายโต๊ะ = ตรวจเสมอ ; เพิ่มแขกใหม่ลงโต๊ะ = ตรวจเมื่อส่งช่อง force มาด้วย (หน้าแก้ไขแขกรุ่นนี้ส่ง force: true/false เสมอ)
--        walk-in: เลือกโต๊ะอื่น หรือเพิ่มโดยยังไม่ระบุโต๊ะ (หน้าต่าง walk-in แนะนำเฉพาะโต๊ะที่ว่างพออยู่แล้ว)
--      ไม่ได้เปลี่ยนโต๊ะ (อนุมัติ/แก้จำนวน/แก้ช่องอื่น) = ไม่ตรวจ แบบเดิม ; หน้าแก้ไขแขกล็อกงานก่อนแถวแขก (ลำดับเดียวกับฟังก์ชันอื่น ไม่ติดตาย)
--   5) "แก้จำนวน" ที่โต๊ะลงทะเบียน (seat_checkin p_update) ของกลุ่มที่อีกเครื่องเพิ่งยกเลิกเช็คอิน
--      เดิม: กลายเป็นเช็คอินใหม่เงียบๆ (การยกเลิกหาย + หน้าจอขึ้น "แก้จำนวนแล้ว")
--      ตอนนี้: ไม่บันทึก + "กลุ่มนี้ถูกยกเลิกเช็คอินจากเครื่องอื่นแล้ว …" (hint 'not_checked_in') ; เช็คอินใหม่จริง = กดเช็คอินตามปกติ
--   6) สร้างงานใหม่แบบ "คัดลอกงานเดิม + แขก" (seat_create_event): เวลาเพิ่มของแขกที่คัดลอกเรียงตามลำดับของงานเดิม (แถวละ 1 มิลลิวินาที)
--      เดิม: แขกที่คัดลอกได้เวลาเดียวกันทั้งหมด → รายชื่อแต่ละฝ่าย/ใบพิมพ์/CSV ของงานใหม่เรียงสลับตามรหัสสุ่ม (อาการเดียวกับข้อ 2)
--      งานที่คัดลอกไปแล้วก่อนรันไฟล์นี้ = ไม่แตะ ; ผูกผังสถานที่ (fix-15) และส่วนอื่นของการสร้างงานเหมือนเดิมทุกอย่าง
--   ฟังก์ชันทุกตัวคัดลอกจากรุ่นล่าสุดทุกตัวอักษร (seat_bulk_update_parties = fix-17 · seat_create_event = fix-15 · ที่เหลือ = fix-12)
--     แล้วแก้เฉพาะบรรทัดที่มี "fix-28"
--   ชื่อ/ชนิดพารามิเตอร์ไม่เปลี่ยน · สิทธิ์เรียกใช้เหมือนเดิม: ตัวช่วย seat_read_party = ไม่มีใครเรียกตรงได้ ; ที่เหลือ = ผู้ใช้ที่ล็อกอิน
--     ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41) ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย
--
-- แอปใช้ได้ทั้งก่อนและหลังรันไฟล์นี้ — แนะนำให้แอปรุ่นใหม่ขึ้นเว็บก่อน แล้วค่อยรันไฟล์นี้
--   (แอปรุ่นเก่าที่ยังเปิดค้าง: จัดเกินจากหน้าแก้ไขแขกจะขึ้นข้อความ "ที่นั่งไม่พอ … ติ๊กแล้วยังขึ้นข้อความนี้ = โหลดหน้าใหม่ก่อน"
--    — โหลดหน้าใหม่ (ได้แอปรุ่นใหม่) แล้วติ๊ก "จัดเกิน" ได้ ; ถ้ารันไฟล์นี้ก่อนแอปรุ่นใหม่ขึ้นเว็บ จะจัดเกินจากหน้าแก้ไขแขกไม่ได้จนกว่าแอปขึ้นเว็บ)
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-12 ถึง fix-17 มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน ไม่แก้ข้อมูลแขกคนไหน
--   - สำคัญ: ถ้ารัน fix-12, fix-15 หรือ fix-17 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย (ไฟล์เหล่านั้นเขียนฟังก์ชันกลับเป็นแบบเดิม)
--     ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม" ; รัน fix-13, fix-14, fix-16 หรือ fix-18 ถึง fix-27 ซ้ำไม่กระทบไฟล์นี้
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-12 ผังงานแต่ง · fix-15 ผูกผังสถานที่ · fix-17 ตั้งความสำคัญหลายรายชื่อ)
-- =========================================================================
do $$
begin
  -- ตรวจตารางก่อน (ไม่มีตาราง = ชื่อชนิด public.seat_parties ใช้ตรวจฟังก์ชันต่อไม่ได้)
  if to_regclass('public.seat_events') is null or to_regclass('public.seat_parties') is null
     or to_regclass('public.seat_logs') is null then
    raise exception 'ต้องรัน supabase-fix-12 ถึง supabase-fix-17 ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  -- fix-17 = มี seat_note_with_priority (ไม่ตรวจว่า seat_bulk_update_parties ยังเป็นรุ่น fix-17 — รัน fix-12 ซ้ำแล้วรันไฟล์นี้ต่อ = ได้รุ่นที่มีความสำคัญกลับมาเอง)
  if (select count(*) from pg_attribute as a
       where a.attrelid = 'public.seat_parties'::regclass and not a.attisdropped
         and a.attname in ('rsvp', 'rsvp_adults', 'rsvp_kids', 'checked_in_at', 'arrived_adults', 'arrived_kids', 'table_id')) <> 7
     or to_regprocedure('public.seat_read_party(jsonb, public.seat_parties, public.seat_events, boolean)') is null
     or to_regprocedure('public.seat_party_need(public.seat_parties, boolean)') is null
     or to_regprocedure('public.seat_layout_tables(jsonb)') is null
     or to_regprocedure('public.seat_event_for_write(uuid, boolean, boolean)') is null
     or to_regprocedure('public.seat_env_purge(uuid)') is null
     or to_regprocedure('public.seat_note_with_priority(text, text)') is null
     or to_regprocedure('public.seat_bulk_update_parties(uuid, uuid[], jsonb)') is null
     or to_regprocedure('public.seat_checkin(uuid, uuid, integer, integer, text, boolean)') is null
     or to_regprocedure('public.seat_walkin(uuid, jsonb)') is null
     or to_regprocedure('public.seat_save_party(jsonb)') is null
     or to_regprocedure('public.seat_import_parties(uuid, jsonb, uuid, boolean)') is null
     or to_regprocedure('public.seat_purge_event_personal(uuid, text)') is null
     -- fix-15 (seat_create_event รุ่นที่คัดลอกมาใช้ช่องผูกผัง + ตัวช่วยเลิกผูก)
     or to_regprocedure('public.seat_create_event(jsonb)') is null
     or to_regprocedure('public.seat_unlink_others(uuid, uuid, uuid, text, jsonb)') is null
     or not exists (select 1 from pg_attribute as a
                     where a.attrelid = 'public.seat_events'::regclass and a.attname = 'layout_linked' and not a.attisdropped) then
    raise exception 'ต้องรัน supabase-fix-12 ถึง supabase-fix-17 ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) ลบข้อมูลส่วนตัวหลังวันงาน — ตัดหมายเหตุเดิมในประวัติ (detail.before) ด้วย
-- =========================================================================
-- คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + บรรทัด "fix-28"
-- ลบข้อมูลส่วนตัวหลังวันงาน: เบอร์/LINE/หมายเหตุ/คนที่มาด้วย/แพ้อาหาร/ข้อความ = ว่าง, ชื่อ = 'แขก N', ลิงก์ส่วนตัวเปลี่ยนหมด,
--   ชื่อในประวัติของงานถูกตัด, ปิดงาน (ตัวเลขจำนวนคน/โต๊ะ/เช็คอินยังอยู่ให้ดูสรุป)
--   fix-28: หมายเหตุเดิมของแขกที่ "ตั้งความสำคัญหลายรายชื่อ" (fix-17) เก็บไว้ในประวัติ (detail.before) ถูกตัดด้วย
create or replace function public.seat_purge_event_personal(p_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  v_reason text;
  v_n integer;
  v_env integer;
begin
  v_uid := public.seat_require(true);
  v_reason := public.seat_reason(p_reason, 'เหตุผลที่ลบข้อมูลส่วนตัว');
  select x.* into e from public.seat_events as x where x.id = p_id for update;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  if e.purged_at is not null then
    return public.seat_event_json(e);
  end if;
  if not (e.event_date < public.pos_bkk_today()) then
    raise exception 'ลบข้อมูลส่วนตัวได้หลังวันงานเท่านั้น';
  end if;
  with r as (
    select p.id, row_number() over (order by p.name, p.created_at, p.id) as n
      from public.seat_parties as p where p.event_id = p_id
  )
  update public.seat_parties as p
     set phone = null, line_name = null, note = null, members = null, allergy = null, rsvp_message = null,
         name = 'แขก ' || r.n, nickname = null, token = public.seat_new_key(), updated_by = v_uid
    from r
   where p.id = r.id;
  get diagnostics v_n = row_count;
  v_env := public.seat_env_purge(p_id);   -- บันทึกซอง: ชื่อผู้ให้/หมายเหตุ/พยาน/เหตุผล หาย ยอดยังอยู่ (ข้อ 14.5)
  update public.seat_logs as l set detail = l.detail - 'name' - 'names' - 'before' where l.event_id = p_id;  -- fix-28: + 'before'
  update public.seat_events as x set purged_at = now(), status = 'closed', updated_by = v_uid
   where x.id = p_id returning x.* into e;
  perform public.seat_log(e.id, null, 'purge', jsonb_build_object('reason', v_reason, 'parties', v_n, 'envelopes', v_env));
  return public.seat_event_json(e);
end;
$$;

-- =========================================================================
-- 2) นำเข้ารายชื่อ — เวลาเพิ่มเรียงตามแถวในไฟล์
-- =========================================================================
-- คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + บรรทัด "fix-28"
-- นำเข้ารายชื่อ: ตรวจทุกแถวก่อน (p_dry_run = ดูตัวอย่างอย่างเดียว) — บันทึกจริงต้องผ่านทุกแถว ไม่งั้นไม่บันทึกอะไรเลย
--   fix-28: เวลาเพิ่ม (created_at) เรียงตามแถวในไฟล์ แถวละ 1 มิลลิวินาที — รายชื่อ/ใบพิมพ์/CSV เรียงตามไฟล์ (byFileOrder)
create or replace function public.seat_import_parties(p_event_id uuid, p_rows jsonb, p_client_id uuid, p_dry_run boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  v_imp public.seat_imports;
  v_n integer;
  v_i integer := 0;
  r jsonb;
  v_rowno integer;
  v_status text;
  v_msg text;
  v_existing uuid;
  v_key text;
  v_phone text;
  v_keys text[] := '{}';
  v_phones text[] := '{}';
  v_results jsonb := '[]'::jsonb;
  v_valid jsonb := '[]'::jsonb;
  v_bad integer := 0;
  v_groups_new text[] := '{}';
  v_gname text;
  v_table text;
  v_pt record;
  v_created integer := 0;
  v_gid uuid;
  v_name text;
begin
  v_uid := public.seat_require(false);
  if p_client_id is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_n := jsonb_array_length(p_rows);
  if v_n < 1 or v_n > 2000 then
    raise exception 'นำเข้าได้ครั้งละ 1–2000 แถว';
  end if;
  select x.* into v_imp from public.seat_imports as x where x.client_id = p_client_id;
  if found then
    if v_imp.event_id <> p_event_id then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    return jsonb_build_object('already_saved', true, 'created', v_imp.created_count);
  end if;
  e := public.seat_event_for_write(p_event_id, true, not coalesce(p_dry_run, false));

  for r in select x.value from jsonb_array_elements(p_rows) with ordinality as x(value, ord) order by x.ord
  loop
    v_i := v_i + 1;
    v_status := 'ok';
    v_msg := null;
    v_existing := null;
    v_rowno := v_i;
    begin
      if jsonb_typeof(r) <> 'object' then
        raise exception 'ข้อมูลแถวไม่ถูกต้อง';
      end if;
      v_rowno := coalesce(public.seat_json_int(r -> 'row', 'เลขแถว', 0, 1000000), v_i);
      v_name := public.seat_json_text(r -> 'name', 'ชื่อแขก', 1, 120);
      perform public.seat_json_text(r -> 'nickname', 'ชื่อเล่น', 0, 60);
      perform public.seat_json_enum(r -> 'side', 'ฝ่าย', array['groom', 'bride', 'both']);
      v_gname := public.seat_json_text(r -> 'group_name', 'ชื่อกลุ่ม', 0, 60);
      perform public.seat_json_int(r -> 'adults', 'จำนวนผู้ใหญ่', 0, 50);
      perform public.seat_json_int(r -> 'kids', 'จำนวนเด็ก', 0, 50);
      v_phone := public.seat_json_phone(r -> 'phone', 'เบอร์โทร');
      perform public.seat_json_text(r -> 'note', 'หมายเหตุ', 0, 1000);
      perform public.seat_json_text(r -> 'members', 'ชื่อคนที่มาด้วย', 0, 1000);
      perform public.seat_json_bool(r -> 'vip', 'VIP');
      perform public.seat_json_bool(r -> 'no_pork', 'ไม่ทานหมู');
      perform public.seat_json_bool(r -> 'vegetarian', 'มังสวิรัติ');
      perform public.seat_json_bool(r -> 'allow_dup', 'ยืนยันชื่อซ้ำ');
      v_table := public.seat_json_text(r -> 'table_code', 'โต๊ะ', 0, 70);
      if v_table is not null then
        select t.id into v_pt from public.seat_layout_tables(e.layout) as t where upper(t.code) = upper(v_table) limit 1;
        if not found then
          raise exception 'ไม่พบโต๊ะ % ในผัง', v_table;
        end if;
        r := r || jsonb_build_object('_table_id', v_pt.id);
      end if;
      if v_gname is not null
         and not exists (select 1 from public.seat_groups as g where g.event_id = p_event_id and lower(g.name) = lower(v_gname))
         and not (lower(v_gname) = any(select lower(x) from unnest(v_groups_new) as x)) then
        v_groups_new := v_groups_new || v_gname;
      end if;
      -- ซ้ำ: ชื่อเดียวกัน (หลังตัดคำนำหน้า/วรรณยุกต์) หรือเบอร์เดียวกัน กับแขกที่มีอยู่ หรือแถวก่อนหน้าในไฟล์
      v_key := nullif(public.seat_norm(public.seat_clean(v_name)), '');
      v_phone := public.seat_phone_digits(v_phone);
      select p.id into v_existing
        from public.seat_parties as p
       where p.event_id = p_event_id
         and ((v_key is not null and public.seat_norm(public.seat_clean(p.name)) = v_key)
              or (v_phone is not null and public.seat_phone_digits(p.phone) = v_phone))
       order by p.created_at
       limit 1;
      if v_existing is not null then
        v_status := 'duplicate';
        v_msg := 'ชื่อหรือเบอร์โทรซ้ำกับแขกที่มีอยู่แล้ว';
      elsif (v_key is not null and v_key = any(v_keys)) or (v_phone is not null and v_phone = any(v_phones)) then
        v_status := 'duplicate';
        v_msg := 'ชื่อหรือเบอร์โทรซ้ำกับแถวก่อนหน้าในรายการนี้';
      end if;
      if v_key is not null then v_keys := v_keys || v_key; end if;
      if v_phone is not null then v_phones := v_phones || v_phone; end if;
    exception when others then
      v_status := 'error';
      v_msg := sqlerrm;
      v_existing := null;
    end;
    v_results := v_results || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
                   'row', v_rowno, 'status', v_status, 'message', v_msg, 'existing_id', v_existing)));
    if v_status = 'error' or (v_status = 'duplicate' and coalesce((r ->> 'allow_dup')::boolean, false) is not true) then
      v_bad := v_bad + 1;
    else
      v_valid := v_valid || jsonb_build_array(r);
    end if;
  end loop;

  if (select count(*) from public.seat_parties as x where x.event_id = p_event_id) + jsonb_array_length(v_valid) > 3000 then
    raise exception 'งานหนึ่งมีแขกได้ไม่เกิน 3000 รายการ';
  end if;

  if coalesce(p_dry_run, false) then
    return jsonb_build_object('dry_run', true, 'created', jsonb_array_length(v_valid), 'rows', v_results,
                              'groups_created', to_jsonb(v_groups_new));
  end if;
  if v_bad > 0 then
    raise exception 'นำเข้าไม่สำเร็จ: มีแถวที่ต้องแก้ % แถว (ยังไม่ได้บันทึกอะไร)', v_bad;
  end if;

  foreach v_gname in array v_groups_new
  loop
    insert into public.seat_groups (event_id, name) values (p_event_id, v_gname);
  end loop;
  for r in select x.value from jsonb_array_elements(v_valid) with ordinality as x(value, ord) order by x.ord
  loop
    v_gname := public.seat_json_text(r -> 'group_name', 'ชื่อกลุ่ม', 0, 60);
    v_gid := null;
    if v_gname is not null then
      select g.id into v_gid from public.seat_groups as g where g.event_id = p_event_id and lower(g.name) = lower(v_gname);
    end if;
    insert into public.seat_parties (event_id, name, nickname, side, group_id, adults, kids, phone, note, members, vip, no_pork,
                                     vegetarian, table_id, source, created_by, updated_by,  -- fix-28: + created_at
                                     created_at)  -- fix-28
    values (p_event_id,
            public.seat_json_text(r -> 'name', 'ชื่อแขก', 1, 120),
            public.seat_json_text(r -> 'nickname', 'ชื่อเล่น', 0, 60),
            coalesce(public.seat_json_enum(r -> 'side', 'ฝ่าย', array['groom', 'bride', 'both']), 'both'),
            v_gid,
            coalesce(public.seat_json_int(r -> 'adults', 'จำนวนผู้ใหญ่', 0, 50), 1),
            coalesce(public.seat_json_int(r -> 'kids', 'จำนวนเด็ก', 0, 50), 0),
            public.seat_json_phone(r -> 'phone', 'เบอร์โทร'),
            public.seat_json_text(r -> 'note', 'หมายเหตุ', 0, 1000),
            public.seat_json_text(r -> 'members', 'ชื่อคนที่มาด้วย', 0, 1000),
            coalesce(public.seat_json_bool(r -> 'vip', 'VIP'), false),
            coalesce(public.seat_json_bool(r -> 'no_pork', 'ไม่ทานหมู'), false),
            coalesce(public.seat_json_bool(r -> 'vegetarian', 'มังสวิรัติ'), false),
            r ->> '_table_id', 'import', v_uid, v_uid,  -- fix-28: + created_at
            -- fix-28: แถวแรกของไฟล์เก่าสุด ไล่ทีละ 1 มิลลิวินาที แถวสุดท้าย = ตอนนี้ − 1 มิลลิวินาที (ย้อนจากเวลาเริ่มรายการ)
            --   เดิม: ทั้งไฟล์ได้เวลาเดียวกัน (now()) → เรียงสลับตามรหัสสุ่ม ; updated_at ยังเป็น now() (ฟีดการเปลี่ยนแปลงเหมือนเดิม)
            now() - ((jsonb_array_length(v_valid) - v_created) * interval '1 millisecond'));  -- fix-28
    v_created := v_created + 1;
  end loop;
  begin
    insert into public.seat_imports (client_id, event_id, created_count) values (p_client_id, p_event_id, v_created);
  exception when unique_violation then
    raise exception 'รายการนำเข้านี้กำลังบันทึกจากอีกเครื่อง กรุณาโหลดใหม่';
  end;
  perform public.seat_log(p_event_id, null, 'import', jsonb_build_object('created', v_created,
                                                                        'groups_created', to_jsonb(v_groups_new)));
  return jsonb_build_object('dry_run', false, 'created', v_created, 'rows', v_results, 'groups_created', to_jsonb(v_groups_new));
end;
$$;

-- =========================================================================
-- 3) ตั้ง "มา" ให้แขกที่เคยตอบ "ไม่มา" (จำนวนที่ตอบ 0/0) → นับตามที่เชิญ
-- =========================================================================
-- คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + บรรทัด "fix-28"
-- อ่านช่องของแขกที่ส่งมา (ใช้ร่วมกันระหว่างเพิ่ม/แก้ไข) — p_new = ช่องที่ไม่ส่งมาใช้ค่าเริ่มต้น
--   fix-28: ตั้งสถานะตอบรับอื่นที่ไม่ใช่ "ไม่มา" ทับจำนวนที่ตอบ 0/0 = ล้างจำนวนที่ตอบ (ว่าง = นับตามที่เชิญ)
create or replace function public.seat_read_party(p jsonb, r public.seat_parties, e public.seat_events, p_new boolean)
returns public.seat_parties
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b boolean;
  v_rsvp text;
begin
  if p_new or p ? 'name' then r.name := public.seat_json_text(p -> 'name', 'ชื่อแขก', 1, 120); end if;
  if p ? 'nickname' then r.nickname := public.seat_json_text(p -> 'nickname', 'ชื่อเล่น', 0, 60); end if;
  if p ? 'side' then
    r.side := coalesce(public.seat_json_enum(p -> 'side', 'ฝ่าย', array['groom', 'bride', 'both']), 'both');
  end if;
  if p ? 'group_id' then
    r.group_id := public.seat_json_uuid(p -> 'group_id', 'กลุ่ม');
    if r.group_id is not null
       and not exists (select 1 from public.seat_groups as g where g.id = r.group_id and g.event_id = e.id) then
      raise exception 'กลุ่มนี้ไม่ได้อยู่ในงานนี้ กรุณาโหลดใหม่';
    end if;
  end if;
  if p ? 'adults' then r.adults := coalesce(public.seat_json_int(p -> 'adults', 'จำนวนผู้ใหญ่', 0, 50), 0); end if;
  if p ? 'kids' then r.kids := coalesce(public.seat_json_int(p -> 'kids', 'จำนวนเด็ก', 0, 50), 0); end if;
  if p ? 'members' then r.members := public.seat_json_text(p -> 'members', 'ชื่อคนที่มาด้วย', 0, 1000); end if;
  if p ? 'phone' then r.phone := public.seat_json_phone(p -> 'phone', 'เบอร์โทร'); end if;
  if p ? 'line_name' then r.line_name := public.seat_json_text(p -> 'line_name', 'ชื่อ LINE', 0, 60); end if;
  if p ? 'note' then r.note := public.seat_json_text(p -> 'note', 'หมายเหตุ', 0, 1000); end if;
  if p ? 'vip' then r.vip := coalesce(public.seat_json_bool(p -> 'vip', 'VIP'), false); end if;
  if p ? 'no_pork' then r.no_pork := coalesce(public.seat_json_bool(p -> 'no_pork', 'ไม่ทานหมู'), false); end if;
  if p ? 'vegetarian' then r.vegetarian := coalesce(public.seat_json_bool(p -> 'vegetarian', 'มังสวิรัติ'), false); end if;
  if p ? 'wheelchair' then r.wheelchair := coalesce(public.seat_json_bool(p -> 'wheelchair', 'วีลแชร์'), false); end if;
  if p ? 'allergy' then r.allergy := public.seat_json_text(p -> 'allergy', 'แพ้อาหาร', 0, 200); end if;
  if p ? 'high_chair' then r.high_chair := coalesce(public.seat_json_int(p -> 'high_chair', 'เก้าอี้เด็ก', 0, 10), 0); end if;
  if p ? 'rsvp_adults' then r.rsvp_adults := public.seat_json_int(p -> 'rsvp_adults', 'จำนวนผู้ใหญ่ที่ตอบมา', 0, 50); end if;
  if p ? 'rsvp_kids' then r.rsvp_kids := public.seat_json_int(p -> 'rsvp_kids', 'จำนวนเด็กที่ตอบมา', 0, 50); end if;
  if p ? 'rsvp_message' then r.rsvp_message := public.seat_json_text(p -> 'rsvp_message', 'ข้อความตอบรับ', 0, 500); end if;
  if p ? 'rsvp' then
    v_rsvp := coalesce(public.seat_json_enum(p -> 'rsvp', 'สถานะตอบรับ', array['pending', 'yes', 'no', 'maybe']), 'pending');
    -- fix-28: แขกตอบ "ไม่มา" ทางลิงก์ = ระบบเก็บจำนวนที่ตอบ 0/0 → ทีมงานตั้ง "มา" ภายหลัง เดิมนับ 0 ที่นั่ง/0 คนทุกที่ (โต๊ะดูว่าง)
    --   ตั้งสถานะอื่นที่ไม่ใช่ "ไม่มา" โดยไม่ได้ส่งจำนวนมาด้วย + จำนวนที่ตอบรวมเป็น 0 → ล้างเป็นว่าง ; จำนวนที่ตอบจริง (มากกว่า 0) ไม่แตะ
    if v_rsvp <> 'no' and not (p ? 'rsvp_adults') and not (p ? 'rsvp_kids')  -- fix-28
       and r.rsvp_adults is not null and r.rsvp_adults + coalesce(r.rsvp_kids, 0) = 0 then  -- fix-28
      r.rsvp_adults := null;  -- fix-28
      r.rsvp_kids := null;  -- fix-28
    end if;  -- fix-28
    r.rsvp := v_rsvp;
    r.rsvp_source := 'staff';
    r.rsvp_at := now();
  end if;
  if p ? 'table_id' then
    if jsonb_typeof(p -> 'table_id') not in ('string', 'null') then
      raise exception 'โต๊ะไม่ถูกต้อง';
    end if;
    r.table_id := public.seat_check_table(e.layout, nullif(p ->> 'table_id', ''));
  end if;
  if p ? 'needs_review' then
    v_b := public.seat_json_bool(p -> 'needs_review', 'รอตรวจ');
    if v_b is distinct from false then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    r.needs_review := false;
  end if;
  return r;
end;
$$;

-- คัดลอกจาก supabase-fix-17-seating-priority.sql ทุกตัวอักษร + บรรทัด "fix-28"
-- แก้หลายรายการพร้อมกัน: ฝ่าย / กลุ่ม / ป้าย (VIP ไม่ทานหมู มังสวิรัติ) / สถานะตอบรับ / ตรวจแล้ว / ความสำคัญ (fix-17)
--   fix-28: ตั้งสถานะตอบรับอื่นที่ไม่ใช่ "ไม่มา" ทับจำนวนที่ตอบ 0/0 = ล้างจำนวนที่ตอบ (ว่าง = นับตามที่เชิญ) — เหมือน seat_read_party
create or replace function public.seat_bulk_update_parties(p_event_id uuid, p_ids uuid[], p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_k text;
  v_side text;
  v_group uuid;
  v_vip boolean;
  v_pork boolean;
  v_veg boolean;
  v_rsvp text;
  v_review boolean;
  v_n integer;
  -- fix-17: ความสำคัญ (อยู่ในหมายเหตุ "ความสำคัญ X")
  v_prio text;
  v_long integer;
  v_before jsonb;
begin
  v_uid := public.seat_require(false);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  if p_ids is null or cardinality(p_ids) < 1 or cardinality(p_ids) > 3000 then
    raise exception 'เลือกแขกได้ 1–3000 รายการ';
  end if;
  for v_k in select jsonb_object_keys(p_patch)
  loop
    if v_k not in ('side', 'group_id', 'vip', 'no_pork', 'vegetarian', 'rsvp', 'needs_review', 'priority') then
      raise exception 'แก้พร้อมกันได้เฉพาะ ฝ่าย/กลุ่ม/ป้าย/สถานะตอบรับ/ความสำคัญ';
    end if;
  end loop;
  perform public.seat_event_for_write(p_event_id, true, false);
  if p_patch ? 'side' then
    v_side := public.seat_json_enum(p_patch -> 'side', 'ฝ่าย', array['groom', 'bride', 'both']);
    if v_side is null then raise exception 'ฝ่ายไม่ถูกต้อง'; end if;
  end if;
  if p_patch ? 'group_id' then
    v_group := public.seat_json_uuid(p_patch -> 'group_id', 'กลุ่ม');
    if v_group is not null
       and not exists (select 1 from public.seat_groups as g where g.id = v_group and g.event_id = p_event_id) then
      raise exception 'กลุ่มนี้ไม่ได้อยู่ในงานนี้ กรุณาโหลดใหม่';
    end if;
  end if;
  if p_patch ? 'vip' then
    v_vip := public.seat_json_bool(p_patch -> 'vip', 'VIP');
    if v_vip is null then raise exception 'VIPไม่ถูกต้อง'; end if;
  end if;
  if p_patch ? 'no_pork' then
    v_pork := public.seat_json_bool(p_patch -> 'no_pork', 'ไม่ทานหมู');
    if v_pork is null then raise exception 'ไม่ทานหมูไม่ถูกต้อง'; end if;
  end if;
  if p_patch ? 'vegetarian' then
    v_veg := public.seat_json_bool(p_patch -> 'vegetarian', 'มังสวิรัติ');
    if v_veg is null then raise exception 'มังสวิรัติไม่ถูกต้อง'; end if;
  end if;
  if p_patch ? 'rsvp' then
    v_rsvp := public.seat_json_enum(p_patch -> 'rsvp', 'สถานะตอบรับ', array['pending', 'yes', 'no', 'maybe']);
    if v_rsvp is null then raise exception 'สถานะตอบรับไม่ถูกต้อง'; end if;
  end if;
  if p_patch ? 'needs_review' then
    v_review := public.seat_json_bool(p_patch -> 'needs_review', 'รอตรวจ');
    if v_review is distinct from false then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
  end if;
  -- fix-17: ความสำคัญ A–D (null = เอาออก) — เขียนในหมายเหตุ ส่วนอื่นของหมายเหตุอยู่ครบ ; หมายเหตุเดิมเก็บในประวัติ
  if p_patch ? 'priority' then
    if jsonb_typeof(p_patch -> 'priority') = 'null' then
      v_prio := null;
    elsif jsonb_typeof(p_patch -> 'priority') = 'string' and upper(btrim(p_patch ->> 'priority')) in ('A', 'B', 'C', 'D') then
      v_prio := upper(btrim(p_patch ->> 'priority'));
    else
      raise exception 'ความสำคัญต้องเป็น A, B, C หรือ D';
    end if;
    perform 1 from public.seat_parties as p where p.event_id = p_event_id and p.id = any(p_ids) for update;
    select count(*) into v_long
      from public.seat_parties as p
     where p.event_id = p_event_id and p.id = any(p_ids)
       and char_length(public.seat_note_with_priority(p.note, v_prio)) > 1000;
    if v_long > 0 then
      raise exception 'หมายเหตุของแขก % รายการยาวเกิน 1000 ตัวอักษรเมื่อเติมความสำคัญ — ย่อหมายเหตุก่อน (ยังไม่ได้แก้อะไร)', v_long;
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'note', p.note) order by p.id), '[]'::jsonb) into v_before
      from public.seat_parties as p
     where p.event_id = p_event_id and p.id = any(p_ids)
       and public.seat_note_with_priority(p.note, v_prio) is distinct from p.note;
  end if;
  update public.seat_parties as p
     set side = case when p_patch ? 'side' then v_side else p.side end,
         group_id = case when p_patch ? 'group_id' then v_group else p.group_id end,
         vip = case when p_patch ? 'vip' then v_vip else p.vip end,
         no_pork = case when p_patch ? 'no_pork' then v_pork else p.no_pork end,
         vegetarian = case when p_patch ? 'vegetarian' then v_veg else p.vegetarian end,
         rsvp = case when p_patch ? 'rsvp' then v_rsvp else p.rsvp end,
         rsvp_source = case when p_patch ? 'rsvp' then 'staff' else p.rsvp_source end,
         rsvp_at = case when p_patch ? 'rsvp' then now() else p.rsvp_at end,
         -- fix-28: แขกที่ตอบ "ไม่มา" ทางลิงก์ (0/0) แล้วตั้ง "มา" ทีละหลายรายชื่อ เดิมนับ 0 ที่นั่ง ; จำนวนที่ตอบจริง (มากกว่า 0) ไม่แตะ
         rsvp_adults = case when p_patch ? 'rsvp' and v_rsvp <> 'no' and p.rsvp_adults is not null  -- fix-28
                             and p.rsvp_adults + coalesce(p.rsvp_kids, 0) = 0 then null else p.rsvp_adults end,  -- fix-28
         rsvp_kids = case when p_patch ? 'rsvp' and v_rsvp <> 'no' and p.rsvp_adults is not null  -- fix-28
                           and p.rsvp_adults + coalesce(p.rsvp_kids, 0) = 0 then null else p.rsvp_kids end,  -- fix-28
         needs_review = case when p_patch ? 'needs_review' then false else p.needs_review end,
         note = case when p_patch ? 'priority' then public.seat_note_with_priority(p.note, v_prio) else p.note end,
         updated_by = v_uid
   where p.event_id = p_event_id and p.id = any(p_ids);
  get diagnostics v_n = row_count;
  perform public.seat_log(p_event_id, null, 'party_bulk',
                          jsonb_build_object('count', v_n,
                                             'keys', (select jsonb_agg(k order by k) from jsonb_object_keys(p_patch) as k))
                          || case when p_patch ? 'priority'
                                  then jsonb_build_object('priority', v_prio, 'before', v_before)
                                  else '{}'::jsonb end);
  return jsonb_build_object('updated', v_n);
end;
$$;

-- =========================================================================
-- 4) จัดโต๊ะจากหน้าแก้ไขแขก / walk-in ลงโต๊ะ — ตรวจที่นั่งของโต๊ะปลายทาง (เหมือน seat_assign)
-- =========================================================================
-- คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + บรรทัด "fix-28"
-- fix-28: ย้ายโต๊ะ/เพิ่มแขกลงโต๊ะ (ส่ง table_id) = ตรวจที่นั่งของโต๊ะปลายทางแบบเดียวกับ seat_assign ; ติ๊ก "จัดเกิน" = ส่ง force: true
create or replace function public.seat_save_party(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  r public.seat_parties;
  e public.seat_events;
  v_id uuid;
  v_client uuid;
  v_event uuid;
  v_new boolean;
  -- fix-28: ตรวจที่นั่งของโต๊ะปลายทาง
  v_force boolean;  -- fix-28
  v_lock boolean;  -- fix-28
  v_old_table text;  -- fix-28
  v_code text;  -- fix-28
  v_seats integer;  -- fix-28
  v_need integer;  -- fix-28
  v_fill integer;  -- fix-28
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_id := public.seat_json_uuid(p -> 'id', 'แขก');
  v_new := v_id is null;
  -- fix-28: ส่ง table_id = ล็อกงานแบบต่อคิว (เหมือน seat_assign) แล้วตรวจที่นั่ง ; force: true = ยืนยันจัดเกินแล้ว (ไม่ตรวจ)
  --   แขกเดิมย้ายโต๊ะ = ตรวจเสมอ ; เพิ่มแขกใหม่ลงโต๊ะ = ตรวจเมื่อส่งช่อง force มาด้วย (หน้าแก้ไขแขกรุ่นนี้ส่งเสมอ — ไม่ส่ง = แบบเดิม)
  v_force := coalesce(public.seat_json_bool(p -> 'force', 'จัดเกิน'), false);  -- fix-28
  v_lock := coalesce(jsonb_typeof(p -> 'table_id') = 'string', false) and not v_force and (not v_new or p ? 'force');  -- fix-28
  if v_new then
    v_client := public.seat_json_uuid(p -> 'client_id', 'รหัสคำขอ');
    v_event := public.seat_json_uuid(p -> 'event_id', 'งาน');
    if v_client is null or v_event is null then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    select x.* into r from public.seat_parties as x where x.client_id = v_client;
    if found then
      return public.seat_party_json(r) || jsonb_build_object('already_saved', true);
    end if;
    e := public.seat_event_for_write(v_event, true, v_lock);  -- fix-28: v_lock (เดิม false)
    if (select count(*) from public.seat_parties as x where x.event_id = v_event) >= 3000 then
      raise exception 'งานหนึ่งมีแขกได้ไม่เกิน 3000 รายการ';
    end if;
    r.event_id := v_event;
    r.side := 'both'; r.adults := 1; r.kids := 0; r.vip := false; r.no_pork := false; r.vegetarian := false;
    r.wheelchair := false; r.high_chair := 0; r.rsvp := 'pending'; r.needs_review := false; r.rsvp_changes := 0;
  else
    -- fix-28: ล็อกงานก่อนแถวแขก (ลำดับเดียวกับ seat_assign / เช็คอิน / walk-in — สองเครื่องพร้อมกันต่อคิวกัน ไม่ติดตาย)
    select x.event_id into v_event from public.seat_parties as x where x.id = v_id;  -- fix-28
    if not found then  -- fix-28
      raise exception 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)';  -- fix-28
    end if;  -- fix-28
    e := public.seat_event_for_write(v_event, true, v_lock);  -- fix-28 (เดิมล็อกหลังแถวแขก แบบแชร์เสมอ)
    select x.* into r from public.seat_parties as x where x.id = v_id for update;
    if not found then
      raise exception 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)';
    end if;
    v_old_table := r.table_id;  -- fix-28
    perform public.seat_check_version(r.updated_at, p ->> 'updated_at');
  end if;
  r := public.seat_read_party(p, r, e, v_new);
  -- fix-28: โต๊ะปลายทางจะเกินที่นั่ง = ไม่บันทึก (นับแบบเดียวกับ seat_assign) — hint over_capacity ให้หน้าแก้ไขแขกขึ้น "จัดเกินไหม?"
  --   เดิม: ไม่ตรวจเลย → สองเครื่องดูตัวเลขโต๊ะรอบก่อน จัดคนลงโต๊ะเดียวกันจนเกินโดยไม่มีใครเห็น
  --   แอปรุ่นก่อนที่ยังเปิดค้างไม่ส่ง force (ติ๊กจัดเกินแล้วก็ยังขึ้นข้อความนี้) → ข้อความบอกให้โหลดหน้าใหม่
  --   ไม่ได้เปลี่ยนโต๊ะ = ไม่ตรวจ (แบบเดิม — อนุมัติ/แก้จำนวน/แก้ช่องอื่นบันทึกได้เสมอ) ; คนที่ไม่ใช้ที่นั่ง (ตอบไม่มา/รอตรวจ) = ไม่ตรวจ
  if v_lock and r.table_id is not null and r.table_id is distinct from v_old_table then  -- fix-28
    select t.code, t.seats into v_code, v_seats from public.seat_layout_tables(e.layout) as t where t.id = r.table_id;  -- fix-28
    v_need := public.seat_party_need(r, e.kids_take_seat);  -- fix-28
    select coalesce(sum(public.seat_party_need(x, e.kids_take_seat)), 0)::integer into v_fill  -- fix-28
      from public.seat_parties as x  -- fix-28
     where x.event_id = e.id and x.table_id = r.table_id and x.id is distinct from r.id;  -- fix-28
    if v_need > 0 and v_fill + v_need > v_seats then  -- fix-28
      raise exception 'โต๊ะ % ที่นั่งไม่พอ: จะมี % คน (นั่งได้ %) — ติ๊ก "จัดเกิน" ใต้ช่องโต๊ะแล้วกดบันทึกอีกครั้ง หรือเลือกโต๊ะอื่น (ยังไม่ได้บันทึก ; ติ๊กแล้วยังขึ้นข้อความนี้ = โหลดหน้าใหม่ก่อน)',  -- fix-28
        v_code, v_fill + v_need, v_seats using hint = 'over_capacity';  -- fix-28
    end if;  -- fix-28
  end if;  -- fix-28

  if v_new then
    begin
      insert into public.seat_parties as x (event_id, client_id, name, nickname, side, group_id, adults, kids, members, phone,
                                            line_name, note, vip, no_pork, vegetarian, wheelchair, allergy, high_chair,
                                            rsvp, rsvp_adults, rsvp_kids, rsvp_message, rsvp_at, rsvp_source, source,
                                            table_id, created_by, updated_by)
      values (r.event_id, v_client, r.name, r.nickname, r.side, r.group_id, r.adults, r.kids, r.members, r.phone,
              r.line_name, r.note, r.vip, r.no_pork, r.vegetarian, r.wheelchair, r.allergy, r.high_chair,
              r.rsvp, r.rsvp_adults, r.rsvp_kids, r.rsvp_message, r.rsvp_at, r.rsvp_source, 'staff',
              r.table_id, v_uid, v_uid)
      returning x.* into r;
    exception when unique_violation then
      select x.* into r from public.seat_parties as x where x.client_id = v_client;
      if not found then
        raise;
      end if;
      return public.seat_party_json(r) || jsonb_build_object('already_saved', true);
    end;
    perform public.seat_log(r.event_id, r.id, 'party_create', jsonb_build_object('name', r.name));
  else
    update public.seat_parties as x
       set name = r.name, nickname = r.nickname, side = r.side, group_id = r.group_id, adults = r.adults, kids = r.kids,
           members = r.members, phone = r.phone, line_name = r.line_name, note = r.note, vip = r.vip,
           no_pork = r.no_pork, vegetarian = r.vegetarian, wheelchair = r.wheelchair, allergy = r.allergy,
           high_chair = r.high_chair, rsvp = r.rsvp, rsvp_adults = r.rsvp_adults, rsvp_kids = r.rsvp_kids,
           rsvp_message = r.rsvp_message, rsvp_at = r.rsvp_at, rsvp_source = r.rsvp_source, table_id = r.table_id,
           needs_review = r.needs_review, updated_by = v_uid
     where x.id = v_id
    returning x.* into r;
    perform public.seat_log(r.event_id, r.id, 'party_update',
                            jsonb_build_object('name', r.name,
                                               'fields', (select coalesce(jsonb_agg(k order by k), '[]'::jsonb)
                                                            from jsonb_object_keys(p) as k where k not in ('id', 'updated_at', 'force'))));  -- fix-28: + 'force'
  end if;
  return public.seat_party_json(r) || jsonb_build_object('already_saved', false);
end;
$$;

-- คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + บรรทัด "fix-28"
-- แขกไม่มีชื่อในรายการ: เพิ่ม + ตอบมา + เช็คอินทันที ในรายการเดียว (client_id เดิมส่งซ้ำ = แขกรายเดิม)
--   fix-28: ลงโต๊ะ = ล็อกงานแบบต่อคิว + ตรวจที่นั่งของโต๊ะ (เหมือน seat_assign) — ไม่ว่างพอแล้ว = ไม่บันทึก + hint over_capacity
create or replace function public.seat_walkin(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  r public.seat_parties;
  v_client uuid;
  v_desk text;
  -- fix-28: ตรวจที่นั่งของโต๊ะ
  v_lock boolean;  -- fix-28
  v_code text;  -- fix-28
  v_seats integer;  -- fix-28
  v_need integer;  -- fix-28
  v_fill integer;  -- fix-28
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_client := public.seat_json_uuid(p -> 'client_id', 'รหัสคำขอ');
  if v_client is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  select x.* into r from public.seat_parties as x where x.client_id = v_client;
  if found then
    if r.event_id <> p_event_id then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    return public.seat_party_json(r) || jsonb_build_object('already_saved', true);
  end if;
  -- fix-28: ลงโต๊ะ = ล็อกงานแบบต่อคิว (สองโต๊ะลงทะเบียนพร้อมกันได้ตัวเลขโต๊ะล่าสุดเสมอ) ; ไม่ระบุโต๊ะ = แบบเดิม
  v_lock := coalesce(jsonb_typeof(p -> 'table_id') = 'string', false);  -- fix-28
  e := public.seat_event_for_write(p_event_id, true, v_lock);  -- fix-28: v_lock (เดิม false)
  if (select count(*) from public.seat_parties as x where x.event_id = p_event_id) >= 3000 then
    raise exception 'งานหนึ่งมีแขกได้ไม่เกิน 3000 รายการ';
  end if;
  r.event_id := p_event_id;
  r.side := 'both'; r.adults := 1; r.kids := 0; r.vip := false; r.no_pork := false; r.vegetarian := false;
  r.wheelchair := false; r.high_chair := 0; r.needs_review := false;
  r := public.seat_read_party(p - 'rsvp' - 'rsvp_adults' - 'rsvp_kids' - 'rsvp_message' - 'needs_review'
                                - 'phone' - 'members' - 'allergy' - 'line_name', r, e, true);
  if r.adults + r.kids < 1 then
    raise exception 'จำนวนคนที่มาต้องอย่างน้อย 1 คน';
  end if;
  -- fix-28: โต๊ะไม่ว่างพอแล้ว (หน้าต่าง walk-in แนะนำโต๊ะจากตัวเลขรอบอัปเดตก่อน — เครื่องอื่นอาจเพิ่งจัดคนลง) = ไม่บันทึก ให้เลือกโต๊ะใหม่
  --   นับแบบเดียวกับ seat_assign ; walk-in ใช้ที่นั่งตามจำนวนที่มาจริง (ผู้ใหญ่ + เด็กถ้างานนี้เด็กนับที่นั่ง)
  if v_lock and r.table_id is not null then  -- fix-28
    select t.code, t.seats into v_code, v_seats from public.seat_layout_tables(e.layout) as t where t.id = r.table_id;  -- fix-28
    v_need := r.adults + case when e.kids_take_seat then r.kids else 0 end;  -- fix-28
    select coalesce(sum(public.seat_party_need(x, e.kids_take_seat)), 0)::integer into v_fill  -- fix-28
      from public.seat_parties as x where x.event_id = p_event_id and x.table_id = r.table_id;  -- fix-28
    if v_need > 0 and v_fill + v_need > v_seats then  -- fix-28
      raise exception 'โต๊ะ % ที่นั่งไม่พอแล้ว: จะมี % คน (นั่งได้ %) — เครื่องอื่นเพิ่งจัดคนลงโต๊ะนี้ เลือกโต๊ะอื่น หรือเพิ่มโดยยังไม่ระบุโต๊ะ (ยังไม่ได้บันทึก)',  -- fix-28
        v_code, v_fill + v_need, v_seats using hint = 'over_capacity';  -- fix-28
    end if;  -- fix-28
  end if;  -- fix-28
  v_desk := public.seat_json_text(p -> 'desk', 'ชื่อจุดลงทะเบียน', 0, 40);
  begin
    insert into public.seat_parties as x (event_id, client_id, name, nickname, side, group_id, adults, kids, note, rsvp,
                                          rsvp_adults, rsvp_kids, rsvp_at, rsvp_source, source, table_id, checked_in_at,
                                          arrived_adults, arrived_kids, checkin_desk, checked_in_by, created_by, updated_by)
    values (p_event_id, v_client, r.name, r.nickname, r.side, r.group_id, r.adults, r.kids, r.note, 'yes',
            r.adults, r.kids, now(), 'staff', 'walkin', r.table_id, now(),
            r.adults, r.kids, v_desk, v_uid, v_uid, v_uid)
    returning x.* into r;
  exception when unique_violation then
    select x.* into r from public.seat_parties as x where x.client_id = v_client;
    if not found then
      raise;
    end if;
    return public.seat_party_json(r) || jsonb_build_object('already_saved', true);
  end;
  perform public.seat_log(p_event_id, r.id, 'walkin',
                          jsonb_build_object('name', r.name, 'adults', r.adults, 'kids', r.kids, 'table_id', r.table_id,
                                             'desk', v_desk));
  return public.seat_party_json(r) || jsonb_build_object('already_saved', false);
end;
$$;

-- =========================================================================
-- 5) แก้จำนวนที่โต๊ะลงทะเบียน — กลุ่มที่อีกเครื่องเพิ่งยกเลิกเช็คอิน ไม่ถูกเช็คอินกลับเงียบๆ
-- =========================================================================
-- คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + บรรทัด "fix-28"
-- fix-28: "แก้จำนวน" (p_update) ของกลุ่มที่ไม่ได้เช็คอินอยู่แล้ว (เครื่องอื่นเพิ่งยกเลิกเช็คอิน) = ไม่บันทึก + hint not_checked_in
create or replace function public.seat_checkin(p_event_id uuid, p_party_id uuid, p_adults integer, p_kids integer, p_desk text,
                                               p_update boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  r public.seat_parties;
  v_desk text;
  v_from jsonb;
begin
  v_uid := public.seat_require(false);
  perform public.seat_event_for_write(p_event_id, true, false);
  select x.* into r from public.seat_parties as x where x.id = p_party_id and x.event_id = p_event_id for update;
  if not found then
    raise exception 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)';
  end if;
  if r.checked_in_at is not null and not coalesce(p_update, false) then
    return jsonb_build_object('already', true, 'party', public.seat_party_json(r));
  end if;
  -- fix-28: เดิมตกไปเป็นเช็คอินใหม่ → การยกเลิกเช็คอินของอีกเครื่องหายไปเงียบๆ และหน้าจอขึ้น "แก้จำนวนแล้ว"
  --   เช็คอินใหม่จริง (ตรวจกับแขกแล้ว) = ส่ง p_update = false ตามปกติ
  if coalesce(p_update, false) and r.checked_in_at is null then  -- fix-28
    raise exception 'กลุ่มนี้ถูกยกเลิกเช็คอินจากเครื่องอื่นแล้ว — ยังไม่ได้บันทึก ตรวจกับแขก ถ้ามาจริงกดเช็คอินใหม่'  -- fix-28
      using hint = 'not_checked_in';  -- fix-28
  end if;  -- fix-28
  if p_adults is null or p_kids is null or p_adults < 0 or p_adults > 99 or p_kids < 0 or p_kids > 99 then
    raise exception 'จำนวนผู้ใหญ่/เด็กต้องเป็น 0–99';
  end if;
  if p_adults + p_kids < 1 then
    raise exception 'จำนวนคนที่มาต้องอย่างน้อย 1 คน';
  end if;
  v_desk := public.seat_json_text(to_jsonb(p_desk), 'ชื่อจุดลงทะเบียน', 0, 40);
  if r.checked_in_at is not null then
    v_from := jsonb_build_object('adults', r.arrived_adults, 'kids', r.arrived_kids);
    update public.seat_parties as x
       set arrived_adults = p_adults, arrived_kids = p_kids, checkin_desk = coalesce(v_desk, x.checkin_desk), updated_by = v_uid
     where x.id = r.id returning x.* into r;
    perform public.seat_log(p_event_id, r.id, 'checkin_update',
                            jsonb_build_object('name', r.name, 'from', v_from,
                                               'to', jsonb_build_object('adults', p_adults, 'kids', p_kids)));
  else
    update public.seat_parties as x
       set checked_in_at = now(), arrived_adults = p_adults, arrived_kids = p_kids, checkin_desk = v_desk,
           checked_in_by = v_uid, updated_by = v_uid
     where x.id = r.id returning x.* into r;
    perform public.seat_log(p_event_id, r.id, 'checkin',
                            jsonb_build_object('name', r.name, 'adults', p_adults, 'kids', p_kids, 'desk', v_desk));
  end if;
  return jsonb_build_object('already', false, 'party', public.seat_party_json(r));
end;
$$;

-- =========================================================================
-- 6) สร้างงานแบบคัดลอกงานเดิม + แขก — เวลาเพิ่มของแขกเรียงตามลำดับของงานเดิม
-- =========================================================================
-- คัดลอกจาก supabase-fix-15-seating-venue-link.sql ทุกตัวอักษร + บรรทัด "fix-28"
-- fix-28: คัดลอกแขกจากงานเดิม = เวลาเพิ่ม (created_at) เรียงตามลำดับของงานเดิม แถวละ 1 มิลลิวินาที (แบบเดียวกับนำเข้า)
create or replace function public.seat_create_event(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  s public.seat_settings;
  e public.seat_events;
  v_client uuid;
  v_venue public.seat_venues;
  v_src public.seat_events;
  v_venue_id uuid;
  v_src_id uuid;
  v_copy_guests boolean;
  v_w numeric;
  v_d numeric;
  v_source text;
  g record;
  v_gid uuid;
  v_map jsonb := '{}'::jsonb;
  v_link boolean := false;     -- fix-15: งานใหม่ผูกกับผังสถานที่
  v_other jsonb;               -- fix-15: งานที่เคยผูกกับผังนี้ (ถูกเลิกผูก)
  v_new_id uuid := gen_random_uuid();   -- fix-15: id ของงานใหม่ (จดในประวัติของงานที่ถูกเลิกผูก ก่อน insert)
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_client := public.seat_json_uuid(p -> 'client_id', 'รหัสคำขอ');
  if v_client is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  select x.* into e from public.seat_events as x where x.client_id = v_client;
  if found then
    return public.seat_event_json(e) || jsonb_build_object('already_saved', true);
  end if;
  s := public.seat_settings_row();

  e.name1 := public.seat_json_text(p -> 'name1', 'ชื่อเจ้าบ่าว/เจ้าสาว (คนที่ 1)', 1, 80);
  e.name2 := public.seat_json_text(p -> 'name2', 'ชื่อเจ้าบ่าว/เจ้าสาว (คนที่ 2)', 1, 80);
  e.name1_en := public.seat_json_text(p -> 'name1_en', 'ชื่อภาษาอังกฤษ (คนที่ 1)', 0, 80);
  e.name2_en := public.seat_json_text(p -> 'name2_en', 'ชื่อภาษาอังกฤษ (คนที่ 2)', 0, 80);
  e.event_date := public.seat_json_date(p -> 'event_date', 'วันงาน');
  if e.event_date is null then
    raise exception 'กรุณาใส่วันงาน';
  end if;
  e.start_time := public.seat_json_time(p -> 'start_time', 'เวลาเริ่มงาน');
  e.venue_name := public.seat_json_text(p -> 'venue_name', 'ชื่อสถานที่', 0, 120);
  e.venue_address := public.seat_json_text(p -> 'venue_address', 'ที่อยู่สถานที่', 0, 300);
  e.map_url := public.seat_json_url(p -> 'map_url', 'ลิงก์แผนที่', 500);

  v_venue_id := public.seat_json_uuid(p -> 'venue_id', 'ผังสถานที่');
  v_src_id := public.seat_json_uuid(p -> 'copy_from_event_id', 'งานต้นแบบ');
  v_copy_guests := coalesce(public.seat_json_bool(p -> 'copy_guests', 'คัดลอกรายชื่อแขก'), false);
  if v_venue_id is not null and v_src_id is not null then
    raise exception 'เลือกต้นแบบได้อย่างเดียว (ผังสถานที่ หรือ คัดลอกงานเดิม)';
  end if;
  if v_venue_id is not null then
    -- fix-15: สร้างจากผังสถานที่ = ผูกไว้เป็นค่าเริ่มต้น (ส่ง "layout_linked": false = ไม่ผูก) ; ผูกได้เฉพาะผู้จัดการ
    --   ผังสถานที่ผูกได้ทีละงาน → งานที่ผูกอยู่เดิมถูกเลิกผูก (จดประวัติ + ตอบกลับ unlinked_event)
    --   ล็อกงานที่ผูกอยู่เดิมก่อน แล้วค่อยล็อกผังสถานที่ (ลำดับเดียวกับบันทึกผัง)
    v_link := coalesce(public.seat_json_bool(p -> 'layout_linked', 'ผูกผังกับผังสถานที่'), true) and public.seat_manager();
    if v_link then
      perform 1 from public.seat_events as x where x.venue_id = v_venue_id and x.layout_linked for update;
      select x.* into v_venue from public.seat_venues as x where x.id = v_venue_id for update;
    else
    select x.* into v_venue from public.seat_venues as x where x.id = v_venue_id;
    end if;
    if not found then
      raise exception 'ไม่พบผังสถานที่นี้';
    end if;
    e.layout := v_venue.layout;
    e.venue_id := v_venue.id;
    if not (p ? 'venue_name') then e.venue_name := left(v_venue.name, 120); end if;
    if not (p ? 'venue_address') then e.venue_address := v_venue.address; end if;
    if not (p ? 'map_url') then e.map_url := v_venue.map_url; end if;
    v_source := 'venue';
  elsif v_src_id is not null then
    select x.* into v_src from public.seat_events as x where x.id = v_src_id;
    if not found then
      raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
    end if;
    e.layout := v_src.layout;
    e.venue_id := v_src.venue_id;
    if not (p ? 'venue_name') then e.venue_name := v_src.venue_name; end if;
    if not (p ? 'venue_address') then e.venue_address := v_src.venue_address; end if;
    if not (p ? 'map_url') then e.map_url := v_src.map_url; end if;
    v_source := 'copy';
  else
    v_w := public.seat_layout_num(p -> 'room_w', 'ขนาดห้อง', 'ความกว้าง (เมตร)', 2, 300, false);
    v_d := public.seat_layout_num(p -> 'room_d', 'ขนาดห้อง', 'ความลึก (เมตร)', 2, 300, false);
    e.layout := public.seat_empty_layout(coalesce(v_w, 30), coalesce(v_d, 20));
    v_source := 'blank';
  end if;

  if v_link then   -- fix-15
    v_other := public.seat_unlink_others(v_venue_id, null, v_client, 'linked_other',
                                         jsonb_build_object('by_event', jsonb_build_object('id', v_new_id, 'name1', e.name1,
                                                                                           'name2', e.name2,
                                                                                           'event_date', e.event_date)));
  end if;
  begin
    insert into public.seat_events as x (client_id, name1, name2, name1_en, name2_en, event_date, start_time, venue_id,
                                         venue_name, venue_address, map_url, layout, guest_window_days, spare_seats,
                                         kids_take_seat, created_by, updated_by,
                                         layout_linked, id)   -- fix-15
    values (v_client, e.name1, e.name2, e.name1_en, e.name2_en, e.event_date, e.start_time, e.venue_id,
            e.venue_name, e.venue_address, e.map_url, e.layout, s.default_window_days, s.default_spare_seats,
            s.kids_take_seat, v_uid, v_uid,
            v_link, v_new_id)   -- fix-15
    returning x.* into e;
  exception when unique_violation then
    select x.* into e from public.seat_events as x where x.client_id = v_client;
    if not found then
      raise;
    end if;
    return public.seat_event_json(e) || jsonb_build_object('already_saved', true);
  end;

  if v_source = 'copy' then
    for g in select x.* from public.seat_groups as x where x.event_id = v_src.id order by x.sort, x.name
    loop
      insert into public.seat_groups as x (event_id, name, color, show_public, sort)
      values (e.id, g.name, g.color, g.show_public, g.sort)
      returning x.id into v_gid;
      v_map := v_map || jsonb_build_object(g.id::text, v_gid);
    end loop;
    if v_copy_guests then
      insert into public.seat_parties (event_id, name, nickname, side, group_id, adults, kids, members, phone, line_name, note,
                                       vip, no_pork, vegetarian, wheelchair, allergy, high_chair, source, created_by, updated_by,  -- fix-28: + created_at
                                       created_at)  -- fix-28
      select e.id, x.name, x.nickname, x.side, (v_map ->> x.group_id::text)::uuid, x.adults, x.kids, x.members, x.phone,
             x.line_name, x.note, x.vip, x.no_pork, x.vegetarian, x.wheelchair, x.allergy, x.high_chair, 'staff', v_uid, v_uid,  -- fix-28: + created_at
             -- fix-28: ตามลำดับของงานเดิม (created_at, id — ลำดับเดียวกับรายชื่อของงานเดิม) แถวแรกเก่าสุด ไล่ทีละ 1 มิลลิวินาที
             --   แถวสุดท้าย = ตอนนี้ − 1 มิลลิวินาที ; เดิม: ทุกแถวได้เวลาเดียวกัน (now()) → งานใหม่เรียงสลับตามรหัสสุ่ม
             now() - ((count(*) over () - row_number() over (order by x.created_at, x.id) + 1) * interval '1 millisecond')  -- fix-28
        from public.seat_parties as x
       where x.event_id = v_src.id and not x.needs_review
       order by x.created_at, x.id;
    end if;
  end if;

  perform public.seat_log(e.id, null, 'event_create',
                          jsonb_build_object('names', e.name1 || ' & ' || e.name2, 'source', v_source,
                                             'venue_id', v_venue_id, 'copy_from_event_id', v_src_id,
                                             'copy_guests', v_copy_guests and v_source = 'copy')
                          || jsonb_build_object('layout_linked', v_link, 'unlinked_event', v_other));   -- fix-15
  return public.seat_event_json(e) || jsonb_build_object('already_saved', false)
         || jsonb_build_object('unlinked_event', v_other);   -- fix-15
end;
$$;

-- =========================================================================
-- 7) สิทธิ์ (เหมือน fix-12/fix-15/fix-17): ตัวช่วยเรียกตรงไม่ได้ทุกบทบาท ; ฟังก์ชันของหน้าจอ = ผู้ใช้ที่ล็อกอิน (ตรวจสิทธิ์ผังงานแต่งในฟังก์ชัน)
-- =========================================================================
do $$
declare
  f text;
begin
  revoke all on function public.seat_read_party(jsonb, public.seat_parties, public.seat_events, boolean)
    from public, anon, authenticated, service_role;

  foreach f in array array[
    'public.seat_purge_event_personal(uuid, text)',
    'public.seat_import_parties(uuid, jsonb, uuid, boolean)',
    'public.seat_bulk_update_parties(uuid, uuid[], jsonb)',
    'public.seat_save_party(jsonb)',
    'public.seat_walkin(uuid, jsonb)',
    'public.seat_checkin(uuid, uuid, integer, integer, text, boolean)',
    'public.seat_create_event(jsonb)'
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
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'ลบข้อมูลส่วนตัวหลังวันงาน: ตัดชื่อ + หมายเหตุเดิมของแขก (detail.before) ออกจากประวัติ ; ซองเงินลบเหมือนเดิม',
        (select case when p.prosrc like '%set detail = l.detail - ''name'' - ''names'' - ''before'' where l.event_id = p_id;%'
                      and p.prosrc like '%public.seat_env_purge(p_id)%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p where p.oid = 'public.seat_purge_event_personal(uuid, text)'::regprocedure)),
    (2, 'นำเข้ารายชื่อ: เวลาเพิ่มเรียงตามแถวในไฟล์ (แถวละ 1 มิลลิวินาที ไม่เกินเวลาตอนนี้)',
        (select case when p.prosrc like '%now() - ((jsonb_array_length(v_valid) - v_created) * interval ''1 millisecond''));%'
                      and p.prosrc like '%vegetarian, table_id, source, created_by, updated_by,%created_at)%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p where p.oid = 'public.seat_import_parties(uuid, jsonb, uuid, boolean)'::regprocedure)),
    (3, 'ตั้งสถานะตอบรับอื่นที่ไม่ใช่ "ไม่มา" ทับจำนวนที่ตอบ 0/0 = นับตามที่เชิญ (หน้าแก้ไขแขก + ตั้งหลายรายชื่อ ; ความสำคัญหลายรายชื่อยังอยู่)',
        (select case when count(*) filter (where p.proname = 'seat_read_party'
                                             and p.prosrc like '%if v_rsvp <> ''no'' and not (p ? ''rsvp_adults'') and not (p ? ''rsvp_kids'')%'
                                             and p.prosrc like '%r.rsvp_adults := null;%r.rsvp_kids := null;%') = 1
                      and count(*) filter (where p.proname = 'seat_bulk_update_parties'
                                             and p.prosrc like '%rsvp_adults = case when p_patch ? ''rsvp'' and v_rsvp <> ''no''%'
                                             and p.prosrc like '%rsvp_kids = case when p_patch ? ''rsvp'' and v_rsvp <> ''no''%'
                                             and p.prosrc like '%seat_note_with_priority%') = 1
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p
          where p.oid in ('public.seat_read_party(jsonb, public.seat_parties, public.seat_events, boolean)'::regprocedure,
                          'public.seat_bulk_update_parties(uuid, uuid[], jsonb)'::regprocedure))),
    (4, 'จัดโต๊ะจากหน้าแก้ไขแขก / walk-in ลงโต๊ะ: ตรวจที่นั่งของโต๊ะปลายทางแบบ seat_assign (ล็อกต่อคิว ; ติ๊กจัดเกิน = force)',
        (select case when count(*) filter (where p.proname = 'seat_save_party'
                                             and p.prosrc like '%using hint = ''over_capacity''%'
                                             and p.prosrc like '%e := public.seat_event_for_write(v_event, true, v_lock);%'
                                             and p.prosrc like '%public.seat_json_bool(p -> ''force'', ''จัดเกิน'')%'
                                             and p.prosrc not like '%seat_event_for_write(r.event_id, true, false)%') = 1
                      and count(*) filter (where p.proname = 'seat_walkin'
                                             and p.prosrc like '%using hint = ''over_capacity''%'
                                             and p.prosrc like '%e := public.seat_event_for_write(p_event_id, true, v_lock);%') = 1
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p
          where p.oid in ('public.seat_save_party(jsonb)'::regprocedure, 'public.seat_walkin(uuid, jsonb)'::regprocedure))),
    (5, 'แก้จำนวนที่โต๊ะลงทะเบียน: กลุ่มที่อีกเครื่องเพิ่งยกเลิกเช็คอิน = ไม่บันทึก (ไม่เช็คอินกลับเงียบๆ)',
        (select case when p.prosrc like '%if coalesce(p_update, false) and r.checked_in_at is null then%'
                      and p.prosrc like '%using hint = ''not_checked_in''%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p where p.oid = 'public.seat_checkin(uuid, uuid, integer, integer, text, boolean)'::regprocedure)),
    (6, 'สร้างงานแบบคัดลอกงานเดิม + แขก: เวลาเพิ่มของแขกเรียงตามลำดับของงานเดิม (แถวละ 1 มิลลิวินาที) ; ผูกผังสถานที่ (fix-15) ยังอยู่',
        (select case when p.prosrc like '%row_number() over (order by x.created_at, x.id) + 1) * interval ''1 millisecond'')%'
                      and p.prosrc like '%source, created_by, updated_by,%created_at)%'
                      and p.prosrc like '%seat_unlink_others%' and p.prosrc like '%layout_linked, id)%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p where p.oid = 'public.seat_create_event(jsonb)'::regprocedure)),
    (7, 'ทั้ง 8 ฟังก์ชันเป็น security definer + search_path = public (เหมือนเดิม)',
        (select case when count(*) filter (where p.prosecdef and p.proconfig @> array['search_path=public']) = 8
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in ('public.seat_purge_event_personal(uuid, text)'::regprocedure,
                          'public.seat_import_parties(uuid, jsonb, uuid, boolean)'::regprocedure,
                          'public.seat_read_party(jsonb, public.seat_parties, public.seat_events, boolean)'::regprocedure,
                          'public.seat_bulk_update_parties(uuid, uuid[], jsonb)'::regprocedure,
                          'public.seat_save_party(jsonb)'::regprocedure,
                          'public.seat_walkin(uuid, jsonb)'::regprocedure,
                          'public.seat_checkin(uuid, uuid, integer, integer, text, boolean)'::regprocedure,
                          'public.seat_create_event(jsonb)'::regprocedure))),
    (8, 'สิทธิ์: ตัวช่วย seat_read_party เรียกตรงไม่ได้ทุกบทบาท ; 7 ฟังก์ชันของหน้าจอ = ผู้ใช้ที่ล็อกอิน ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41)',
        (select case when count(*) filter (where p.proname = 'seat_read_party'
                                             and (has_function_privilege('anon', p.oid, 'EXECUTE')
                                                  or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                                  or has_function_privilege('service_role', p.oid, 'EXECUTE'))) = 0
                      and count(*) filter (where p.proname in ('seat_purge_event_personal', 'seat_import_parties', 'seat_bulk_update_parties',
                                                               'seat_save_party', 'seat_walkin', 'seat_checkin', 'seat_create_event')
                                             and has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 7
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0
                      and count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 41
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%')),
    (9, 'ข้อมูลตอนนี้ (ไฟล์นี้ไม่แก้แขก/ประวัติคนไหน)',
        (select 'ถูกต้อง — แขกที่ตอบ "มา" แต่จำนวนที่ตอบ 0 คน (ยังไม่เช็คอิน) '
                || (select count(*) from public.seat_parties as p
                     where p.rsvp = 'yes' and p.rsvp_adults is not null and p.rsvp_adults + coalesce(p.rsvp_kids, 0) = 0
                       and p.arrived_adults is null and p.arrived_kids is null)
                || ' กลุ่ม (ยังนับ 0 ที่นั่ง — เปิดแก้ไขแขก กด "ใช้จำนวนตามที่เชิญ" แล้วบันทึก) · ประวัติของงานที่ลบข้อมูลส่วนตัวไปแล้วที่ยังมีหมายเหตุเดิม '
                || (select count(*) from public.seat_logs as l join public.seat_events as e on e.id = l.event_id
                     where e.purged_at is not null and l.detail ? 'before')
                || ' แถว (ไม่ได้ลบ — มากกว่า 0 ให้ถามบอสก่อน)'))
  ) as x(ord, item, value)
 order by x.ord;
