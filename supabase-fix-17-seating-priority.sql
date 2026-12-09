-- =========================================================================
-- supabase-fix-17-seating-priority.sql — ร้านผังงานแต่ง: ปุ่ม "ตั้งความสำคัญ" (A/B/C/D) หลายรายชื่อพร้อมกัน
--
-- บอสสั่ง 09/12/2569 (หลังรีเซ็ตความสำคัญแขกงาน "แม็ก & บิว" ทั้งหมด เพื่อจัดใหม่เอง)
--   "ทำปุ่มตั้งความสำคัญเลยครับ"
--
-- ไฟล์นี้ทำอะไร
--   1) public.seat_note_with_priority(หมายเหตุ, อักษร) — ตัวช่วย (เรียกตรงไม่ได้ทุกบทบาท):
--      หมายเหตุใหม่ที่มี "ความสำคัญ X" หน้าสุด แทนความสำคัญเดิมทุกตัว ; อักษรว่าง = เอาความสำคัญออก ;
--      หมายเหตุส่วนอื่นอยู่ครบ (ตัดแบบเดียวกับแอป noteWithoutPriority / setNotePriority ใน components/seating/guests/guestUx.ts)
--   2) seat_bulk_update_parties (แก้หลายรายการ) รับคีย์ใหม่ "priority": "A" | "B" | "C" | "D" | null (เอาออก)
--      - เขียนในช่องหมายเหตุ (ความสำคัญเก็บในหมายเหตุอยู่แล้ว — ตัวกรอง/เรียง/โต๊ะแนะนำ อ่านจากหมายเหตุ ไม่ต้องแก้)
--      - หมายเหตุเดิมของทุกคนที่เปลี่ยนเก็บในประวัติ (seat_logs action = party_bulk · detail.before) กู้คืนได้
--      - หมายเหตุยาวเกิน 1000 ตัวอักษรเมื่อเติมความสำคัญ = ไม่แก้ใครเลย + บอกจำนวน
--      คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + เพิ่มเฉพาะส่วน "fix-17"
--   ไม่มีตารางใหม่ ไม่แก้ข้อมูลแขกคนไหนตอนรัน ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41)
--
-- สำคัญ: แอปรุ่นใหม่ใช้ได้ทันทีโดยไม่ต้องรอไฟล์นี้สำหรับ "ตั้งทีละคน" (หน้าแก้ไขแขก)
--   ส่วน "ตั้งหลายรายชื่อพร้อมกัน" ต้องรันไฟล์นี้ก่อน — ยังไม่รัน = แอปบอกว่าต้องรันไฟล์นี้ (ไม่มีใครโดนแก้)
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-12-seating.sql มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน fix-12 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้ายทันที (fix-12 เขียนฟังก์ชันแก้หลายรายการกลับเป็นแบบเดิม)
--     — ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม" ; รัน fix-13 ถึง fix-16 ซ้ำไม่กระทบไฟล์นี้
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-12: ร้านผังงานแต่ง)
-- =========================================================================
do $$
begin
  if to_regclass('public.seat_parties') is null
     or to_regprocedure('public.seat_bulk_update_parties(uuid, uuid[], jsonb)') is null
     or to_regprocedure('public.seat_event_for_write(uuid, boolean, boolean)') is null
     or to_regprocedure('public.seat_log(uuid, uuid, text, jsonb)') is null then
    raise exception 'ต้องรัน supabase-fix-12-seating.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) ตัวช่วย: หมายเหตุใหม่ที่มีความสำคัญ p_letter (ว่าง/null = เอาออก) — ผลเดียวกับ setNotePriority ของแอป
--    ตัด "ความสำคัญ X" ทุกตัว (ตัวคั่น · • | , ; ข้างๆ ถูกรวมเป็น " · ") → ตัด " · " หัว/ท้าย → ตัดช่องว่างหัวท้าย
--    → ใส่ "ความสำคัญ X" หน้าสุดคั่นด้วย " · " ; ว่าง = null
--    ชุดทดสอบร่วมกับแอป: tools/db-tests/tests/lib/seat-prio-vectors.json
-- =========================================================================
create or replace function public.seat_note_with_priority(p_note text, p_letter text)
returns text
language sql
immutable
set search_path = public
as $$
  select nullif(
           case when r.l <> '' then 'ความสำคัญ ' || r.l else '' end
           || case when r.l <> '' and r.rest <> '' then ' · ' else '' end
           || r.rest,
           '')
    from (select upper(btrim(coalesce(p_letter, ''))) as l,
                 case when coalesce(p_note, '') ~ 'ความสำคัญ\s*[:：]?\s*[A-Za-z](?![A-Za-z0-9])'
                      then regexp_replace(
                             regexp_replace(
                               regexp_replace(p_note, '\s*[·•|,;]?\s*ความสำคัญ\s*[:：]?\s*[A-Za-z](?![A-Za-z0-9])\s*[·•|,;]?\s*', ' · ', 'g'),
                               '^\s*·\s*|\s*·\s*$', '', 'g'),
                             '^\s+|\s+$', '', 'g')
                      else regexp_replace(coalesce(p_note, ''), '^\s+|\s+$', '', 'g')
                 end as rest) as r
$$;

-- =========================================================================
-- 2) แก้หลายรายการ: + "priority" — คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + ส่วน "fix-17"
-- =========================================================================
-- แก้หลายรายการพร้อมกัน: ฝ่าย / กลุ่ม / ป้าย (VIP ไม่ทานหมู มังสวิรัติ) / สถานะตอบรับ / ตรวจแล้ว / ความสำคัญ (fix-17)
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
-- 3) สิทธิ์ (เหมือน fix-12): ตัวช่วยเรียกตรงไม่ได้ทุกบทบาท ; แก้หลายรายการ = ผู้ใช้ที่ล็อกอิน (ตรวจสิทธิ์ผังงานแต่งในฟังก์ชัน)
-- =========================================================================
revoke all on function public.seat_note_with_priority(text, text) from public, anon, authenticated, service_role;
revoke all on function public.seat_bulk_update_parties(uuid, uuid[], jsonb) from public, anon;
grant execute on function public.seat_bulk_update_parties(uuid, uuid[], jsonb) to authenticated;

-- =========================================================================
-- 4) ให้ API (PostgREST) โหลดโครงสร้างใหม่ทันที
-- =========================================================================
notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'แก้หลายรายการรับ "ความสำคัญ" (priority)',
        (select case when pg_get_functiondef('public.seat_bulk_update_parties(uuid, uuid[], jsonb)'::regprocedure) like '%seat_note_with_priority%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end)),
    (2, 'ตัวช่วยตั้งความสำคัญ: แทนที่ของเดิม · หมายเหตุอื่นอยู่ครบ · เอาออกได้',
        (select case when public.seat_note_with_priority('เชิญแล้ว รอตอบ · ความสำคัญ B · ข้อมูลติดต่อ: เพื่อนแม่', 'a')
                          = 'ความสำคัญ A · เชิญแล้ว รอตอบ · ข้อมูลติดต่อ: เพื่อนแม่'
                      and public.seat_note_with_priority('ความสำคัญ C', null) is null
                      and public.seat_note_with_priority(null, 'D') = 'ความสำคัญ D'
                      and public.seat_note_with_priority('ญาติ, ความสำคัญ C', '') = 'ญาติ'
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end)),
    (3, 'สิทธิ์: ตัวช่วยเรียกตรงไม่ได้ทุกบทบาท ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41)',
        (select case when count(*) filter (where p.proname = 'seat_note_with_priority') = 1
                      and count(*) filter (where p.proname = 'seat_note_with_priority'
                                             and (has_function_privilege('anon', p.oid, 'EXECUTE')
                                                  or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                                  or has_function_privilege('service_role', p.oid, 'EXECUTE'))) = 0
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0
                      and count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 41
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%')),
    (4, 'ข้อมูลตอนนี้ (ไฟล์นี้ไม่แก้แขกคนไหนตอนรัน)',
        (select 'ถูกต้อง — แขกที่มีความสำคัญอยู่ตอนนี้ ' ||
                (select count(*) from public.seat_parties as p where p.note ~ 'ความสำคัญ\s*[:：]?\s*[A-Za-z](?![A-Za-z0-9])') || ' รายการ (ไม่ได้แก้)'))
  ) as x(ord, item, value)
 order by x.ord;
