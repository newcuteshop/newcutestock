-- =========================================================================
-- supabase-fix-18-seating-mate-chairs.sql — ร้านผังงานแต่ง: หน้าแขกเห็นชื่อเพื่อนร่วมโต๊ะบนเก้าอี้ของเขา (ผัง 3 มิติ)
--
-- บอสสั่ง 09/12/2569 (ส่งภาพหน้าต่างเลือกโต๊ะ 3 มิติ ชื่อแขกบางคนหายไป)
--   "ต้องทำให้ซูมเข้าไปได้อีก ให้เห็นชื่อคนที่นั่งให้ครบๆ รวมถึงตรงหน้าสแกนของแขกด้วย"
--   บอสเลือก "ซูมได้มากขึ้น + ชื่อเพื่อนร่วมโต๊ะบนเก้าอี้"
--
-- ไฟล์นี้ทำอะไร
--   1) public.seat_pub_mates_json(งาน, โต๊ะ, แขกเอง) — ตัวช่วย (เรียกตรงไม่ได้ทุกบทบาท):
--      {"mates":[{"n":"ชื่อสั้น","c":[{"key":"a5","label":"5"},…]},…]} = เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว
--      - ชื่อสั้นแบบเดียวกับรายชื่อเพื่อนร่วมโต๊ะที่หน้าแขกแสดงอยู่แล้ว (seat_short_name) ไม่มีชื่อเต็ม/เบอร์/หมายเหตุ
--      - คัดคนแบบเดียวกับรายชื่อเพื่อนร่วมโต๊ะ: ไม่รวมตัวเอง, ไม่รวมคนที่ตอบว่าไม่มา, ไม่รวมคนที่ต้องตรวจซ้ำ
--      - เฉพาะเก้าอี้ที่มีเลขอยู่ในผังตอนนี้ (โต๊ะที่ไม่ได้เปิดเลขที่นั่ง = ไม่มีคีย์นี้)
--   2) seat_pub_match_json (ผลค้นหา/ลิงก์ส่วนตัวของแขก) ส่ง "mates" เพิ่ม
--      - เฉพาะงานที่เปิด "แสดงชื่อเล่นเพื่อนร่วมโต๊ะ" และโต๊ะที่แขกเห็นได้ (เงื่อนไขเดียวกับรายชื่อเพื่อนร่วมโต๊ะเดิม)
--      คัดลอกจาก supabase-fix-14-seating-seatnumbers.sql ทุกตัวอักษร + เพิ่มเฉพาะส่วน "fix-18"
--   ไม่มีตารางใหม่ ไม่แก้ข้อมูลแขกคนไหน ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41) ; หน้าแขกไม่มีฟังก์ชันใหม่
--
-- สำคัญ: แอปรุ่นใหม่ใช้ได้ทันทีโดยไม่ต้องรอไฟล์นี้ (ซูมลึกขึ้น + ชื่อในหน้าต่างเลือกโต๊ะไม่หาย)
--   ส่วน "ชื่อเพื่อนร่วมโต๊ะบนเก้าอี้ในหน้าแขก" ขึ้นหลังรันไฟล์นี้ — ยังไม่รัน = หน้าแขกเหมือนเดิม (ไม่พัง)
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-12, fix-13 และ fix-14 มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน fix-12, fix-13 หรือ fix-14 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย
--     (ไฟล์เหล่านั้นเขียนผลค้นหาของแขกกลับเป็นแบบเดิม) — ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม"
--     รัน fix-15 ถึง fix-17 ซ้ำไม่กระทบไฟล์นี้
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-12 ผังงานแต่ง · fix-13 เพื่อนร่วมโต๊ะ · fix-14 เลขที่นั่ง)
-- =========================================================================
do $$
begin
  if to_regclass('public.seat_parties') is null
     or to_regprocedure('public.seat_short_name(text, text)') is null
     or to_regprocedure('public.seat_pub_tablemates(uuid, text, uuid)') is null
     or to_regprocedure('public.seat_pub_tablemates_count(uuid, text, uuid)') is null
     or to_regprocedure('public.seat_pub_table_json(public.seat_events, text)') is null
     or to_regprocedure('public.seat_layout_chair_labels(jsonb)') is null
     or to_regprocedure('public.seat_pub_chairs_json(public.seat_events, text, text[])') is null
     or to_regprocedure('public.seat_pub_match_json(public.seat_events, public.seat_parties)') is null then
    raise exception 'ต้องรัน supabase-fix-12-seating.sql, supabase-fix-13-seating-tablemates.sql และ supabase-fix-14-seating-seatnumbers.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) ตัวช่วย: เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว — ชื่อสั้น + เก้าอี้ (รหัส + เลขในผังตอนนี้) ; ไม่มีใคร = {}
--    คัดคนแบบเดียวกับ seat_pub_tablemates (fix-12) ; เก้าอี้ที่ไม่มีเลขในผัง (ปิดเลขที่นั่งแล้ว) = ข้าม
--    เรียงตามชื่อ ; โต๊ะหนึ่งไม่เกิน 60 ที่ = ไม่เกิน 60 คน
-- =========================================================================
create or replace function public.seat_pub_mates_json(e public.seat_events, p_table_id text, p_self uuid)
returns jsonb
language sql
stable
set search_path = public
as $$
  select case when count(*) > 0
              then jsonb_build_object('mates', jsonb_agg(jsonb_build_object('n', m.n, 'c', m.c) order by m.name, m.id))
              else '{}'::jsonb end
    from (
      select p.id, p.name, public.seat_short_name(p.name, p.nickname) as n,
             (select jsonb_agg(jsonb_build_object('key', k.key, 'label', l.labels ->> k.key) order by k.ord)
                from unnest(p.chairs) with ordinality as k(key, ord)
               where l.labels ? k.key) as c
        from public.seat_parties as p
       cross join (select public.seat_layout_chair_labels(e.layout) -> p_table_id as labels) as l
       where p.event_id = e.id and p.table_id = p_table_id and p.id <> p_self
         and p.rsvp <> 'no' and not p.needs_review
         and p.chairs is not null and l.labels is not null
       order by p.name, p.id
       limit 60
    ) as m
   where m.c is not null
$$;

-- =========================================================================
-- 2) ผลค้นหา/ลิงก์ส่วนตัวของแขก — คัดลอกจาก supabase-fix-14-seating-seatnumbers.sql ทุกตัวอักษร + ส่วน "fix-18"
-- =========================================================================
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
         -- fix-18: เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว (ชื่อสั้น + เก้าอี้) — เฉพาะงานที่เปิดแสดงเพื่อนร่วมโต๊ะ + โต๊ะที่แขกเห็นได้
         || case when e.show_tablemates and t.j is not null
                 then public.seat_pub_mates_json(e, p.table_id, p.id)
                 else '{}'::jsonb end
    from (select public.seat_pub_table_json(e, p.table_id) as j) as t
$$;

-- =========================================================================
-- 3) สิทธิ์ (เหมือน fix-14): ตัวช่วยเรียกตรงไม่ได้ทุกบทบาท ; ผลค้นหาของแขกยังเรียกผ่าน seat_pub_* เดิมเท่านั้น
-- =========================================================================
revoke all on function public.seat_pub_mates_json(public.seat_events, text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.seat_pub_match_json(public.seat_events, public.seat_parties) from public, anon, authenticated, service_role;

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
    (1, 'ผลค้นหาของแขกส่งเพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว (mates)',
        (select case when pg_get_functiondef('public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure) like '%seat_pub_mates_json%'
                      and pg_get_functiondef('public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure) like '%seat_pub_chairs_json%'
                      and pg_get_functiondef('public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure) like '%tablemates_total%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end)),
    (2, 'สิทธิ์: ตัวช่วยเรียกตรงไม่ได้ทุกบทบาท ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41)',
        (select case when count(*) filter (where p.proname = 'seat_pub_mates_json') = 1
                      and count(*) filter (where p.proname in ('seat_pub_mates_json', 'seat_pub_match_json')
                                             and (has_function_privilege('anon', p.oid, 'EXECUTE')
                                                  or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                                  or has_function_privilege('service_role', p.oid, 'EXECUTE'))) = 0
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0
                      and count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 41
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%')),
    (3, 'ข้อมูลตอนนี้ (ไฟล์นี้ไม่แก้แขกคนไหน)',
        (select 'ถูกต้อง — งานที่เปิดแสดงเพื่อนร่วมโต๊ะ ' ||
                (select count(*) from public.seat_events as e where e.show_tablemates) || ' งาน · แขกที่เลือกที่นั่งแล้ว ' ||
                (select count(*) from public.seat_parties as p where p.chairs is not null) || ' กลุ่ม (ไม่ได้แก้)'))
  ) as x(ord, item, value)
 order by x.ord;
