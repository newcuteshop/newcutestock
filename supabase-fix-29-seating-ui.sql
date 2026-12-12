-- =========================================================================
-- supabase-fix-29-seating-ui.sql — ร้านผังงานแต่ง: "จัดโต๊ะแล้ว X%" บนการ์ดงาน นับเฉพาะแขกที่ต้องมีที่นั่ง
--   (แก้จากผลตรวจระบบรอบ 3 — 12/12/2569)
--
-- บอสสั่ง: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
--
-- ไฟล์นี้ทำอะไร (แก้เฉพาะฟังก์ชัน 1 ตัว — ไม่แก้รายชื่อแขก/โต๊ะ/ผัง/ซอง ไม่เพิ่มตาราง/คอลัมน์ ไม่ลบอะไร)
--   การ์ดงานในหน้ารายการงาน (/seating) แสดง "จัดโต๊ะแล้ว X%"
--   เดิม: ตัวหาร = แขกทุกกลุ่ม รวมคนที่ตอบ "ไม่มา" และรายชื่อ "รอตรวจ" (ซึ่งไม่ต้องจัดโต๊ะ)
--         → แขก 10 กลุ่ม มา 6 (จัดโต๊ะครบแล้ว) ไม่มา 4 = การ์ดขึ้น 60% ตลอดไป ทั้งที่แท็บสรุปขึ้นว่าจัดครบ
--   ตอนนี้: seat_list_events ส่งตัวเลขเพิ่ม 2 ช่อง (ช่องเดิมทุกช่องค่าเท่าเดิม — แอปรุ่นก่อนยังใช้ได้)
--           seatable_parties  = แขกที่ต้องมีที่นั่ง: เช็คอินแล้ว หรือ (ไม่ได้ตอบไม่มา และไม่รอตรวจ)
--                                (กติกาเดียวกับ seat_party_need / seatEligible ในแอป / ตัวจัดที่นั่งอัตโนมัติ)
--           assigned_seatable = แขกกลุ่มข้างบนที่มีโต๊ะแล้ว
--           แอปคิด X% = assigned_seatable ÷ seatable_parties (มีแขกแต่ไม่มีใครต้องจัด = 100%)
--   คัดลอก seat_list_events จาก supabase-fix-12-seating.sql ทุกตัวอักษร แล้วแก้เฉพาะบรรทัดที่มี "fix-29"
--   สิทธิ์เรียกใช้ไม่เปลี่ยน (ผู้ใช้ที่ล็อกอินเท่านั้น) ; ฟังก์ชัน seat_ ที่ผู้ใช้เรียกได้ยังเท่าเดิม (41) ; anon เรียกไม่ได้เลย
--
-- แอปใช้ได้ทั้งก่อนและหลังรันไฟล์นี้: ยังไม่รัน = การ์ดคิดแบบเดิม (แขกทุกกลุ่ม) ; รันแล้ว = นับเฉพาะแขกที่ต้องมีที่นั่ง
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-12 ถึง fix-21 มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน ไม่แก้ข้อมูลแขกคนไหน
--   - ถ้ารัน supabase-fix-12 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย (fix-12 เขียน seat_list_events กลับเป็นแบบเดิม
--     — ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม") ; รันไฟล์อื่นซ้ำไม่กระทบไฟล์นี้
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-12 ผังงานแต่ง ... fix-21 ค้นชื่อ)
-- =========================================================================
do $$
begin
  -- ตรวจตารางก่อน (ไม่มีตาราง = ชื่อชนิด public.seat_events ใช้ตรวจฟังก์ชันต่อไม่ได้)
  if to_regclass('public.seat_events') is null or to_regclass('public.seat_parties') is null then
    raise exception 'ต้องรัน supabase-fix-12 ถึง supabase-fix-21 ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if (select count(*) from pg_attribute as a
       where a.attrelid = 'public.seat_parties'::regclass and not a.attisdropped
         and a.attname in ('table_id', 'rsvp', 'needs_review', 'arrived_adults', 'arrived_kids', 'checked_in_at')) <> 6
     or to_regprocedure('public.seat_require(boolean)') is null
     or to_regprocedure('public.seat_hhmm(time)') is null
     or to_regprocedure('public.seat_pub_state(public.seat_events)') is null
     or to_regprocedure('public.seat_layout_tables(jsonb)') is null
     or to_regprocedure('public.seat_party_need(public.seat_parties, boolean)') is null
     or to_regprocedure('public.seat_list_events(boolean)') is null
     or to_regprocedure('public.seat_layout_chair_labels(jsonb)') is null
     or to_regprocedure('public.seat_fold(text)') is null then
    raise exception 'ต้องรัน supabase-fix-12 ถึง supabase-fix-21 ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) รายการงาน — คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + บรรทัด "fix-29"
--    เพิ่ม seatable_parties / assigned_seatable (แขกที่ต้องมีที่นั่ง ทั้งหมด / ที่มีโต๊ะแล้ว) — ช่องเดิมไม่เปลี่ยน
-- =========================================================================
create or replace function public.seat_list_events(p_include_archived boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seat_require(false);
  return (
    select coalesce(jsonb_agg(
             jsonb_build_object(
               'id', e.id, 'slug', e.slug, 'name1', e.name1, 'name2', e.name2, 'event_date', e.event_date,
               'start_time', public.seat_hhmm(e.start_time), 'venue_name', e.venue_name, 'status', e.status,
               'archived', e.archived, 'public_state', public.seat_pub_state(e),
               'parties', coalesce(pc.parties, 0), 'people_expected', coalesce(pc.people, 0),
               'assigned_parties', coalesce(pc.assigned, 0), 'checked_in_people', coalesce(pc.arrived, 0),
               'tables', (select count(*) from public.seat_layout_tables(e.layout)),
               'seats', (select coalesce(sum(t.seats), 0) from public.seat_layout_tables(e.layout) as t),
               'needs_review', coalesce(pc.review, 0), 'updated_at', e.updated_at,  -- fix-29
               'seatable_parties', coalesce(pc.seatable, 0), 'assigned_seatable', coalesce(pc.assigned_seatable, 0))  -- fix-29
             order by e.event_date desc, e.created_at desc), '[]'::jsonb)
      from public.seat_events as e
      left join lateral (
        select count(*)::integer as parties,
               sum(public.seat_party_need(p, true))::integer as people,
               (count(*) filter (where p.table_id is not null))::integer as assigned,
               sum(case when p.checked_in_at is not null
                        then coalesce(p.arrived_adults, 0) + coalesce(p.arrived_kids, 0) else 0 end)::integer as arrived,
               (count(*) filter (where p.needs_review))::integer as review,  -- fix-29
               -- fix-29: แขกที่ต้องมีที่นั่ง = เช็คอินแล้ว หรือ (ไม่ได้ตอบไม่มา และไม่รอตรวจ) — กติกาเดียวกับ seat_party_need
               (count(*) filter (where p.arrived_adults is not null or p.arrived_kids is not null
                                       or (p.rsvp <> 'no' and not p.needs_review)))::integer as seatable,  -- fix-29
               (count(*) filter (where p.table_id is not null
                                   and (p.arrived_adults is not null or p.arrived_kids is not null
                                        or (p.rsvp <> 'no' and not p.needs_review))))::integer as assigned_seatable  -- fix-29
          from public.seat_parties as p
         where p.event_id = e.id
      ) as pc on true
     where coalesce(p_include_archived, false) or not e.archived);
end;
$$;

-- =========================================================================
-- 2) สิทธิ์เรียกใช้ — เหมือน fix-12 ทุกอย่าง (ผู้ใช้ที่ล็อกอินเท่านั้น)
-- =========================================================================
revoke all on function public.seat_list_events(boolean) from public, anon;
grant execute on function public.seat_list_events(boolean) to authenticated;

-- ให้ API (PostgREST) โหลดโครงสร้างใหม่ทันที
notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'รายการงานส่ง "แขกที่ต้องมีที่นั่ง" (seatable_parties / assigned_seatable) — การ์ด "จัดโต๊ะแล้ว X%" ไม่นับคนตอบไม่มา/รอตรวจ',
        (select case when p.prosrc like '%''seatable_parties'', coalesce(pc.seatable, 0)%'
                      and p.prosrc like '%''assigned_seatable'', coalesce(pc.assigned_seatable, 0)%'
                      and p.prosrc like '%''assigned_parties'', coalesce(pc.assigned, 0)%'
                      and (length(p.prosrc) - length(replace(p.prosrc, 'or (p.rsvp <> ''no'' and not p.needs_review)', '')))
                          / length('or (p.rsvp <> ''no'' and not p.needs_review)') = 2
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p
          where p.oid = 'public.seat_list_events(boolean)'::regprocedure)),
    (2, 'รายการงานเป็น security definer + search_path = public (เหมือนเดิม)',
        (select case when p.prosecdef and p.proconfig @> array['search_path=public']
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid = 'public.seat_list_events(boolean)'::regprocedure)),
    (3, 'สิทธิ์: รายการงาน = ผู้ใช้ที่ล็อกอินเท่านั้น ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41)',
        (select case when has_function_privilege('authenticated', 'public.seat_list_events(boolean)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('anon', 'public.seat_list_events(boolean)'::regprocedure, 'EXECUTE')
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0
                      and count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 41
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%')),
    (4, 'ข้อมูลตอนนี้ (ไฟล์นี้ไม่แก้แขกคนไหน)',
        (select 'ถูกต้อง — แขกทั้งหมด ' || count(*) || ' กลุ่ม · ต้องมีที่นั่ง '
                || count(*) filter (where p.arrived_adults is not null or p.arrived_kids is not null
                                          or (p.rsvp <> 'no' and not p.needs_review))
                || ' กลุ่ม · ตอบไม่มา/รอตรวจ (ไม่นับในเปอร์เซ็นต์จัดโต๊ะ) '
                || count(*) filter (where not (p.arrived_adults is not null or p.arrived_kids is not null
                                               or (p.rsvp <> 'no' and not p.needs_review)))
                || ' กลุ่ม — ไม่ได้แก้'
           from public.seat_parties as p))
  ) as x(ord, item, value)
 order by x.ord;
