-- =========================================================================
-- supabase-fix-13-seating-tablemates.sql — ร้านผังงานแต่ง: แขกเห็น "เพื่อนร่วมโต๊ะ" เป็นค่าเริ่มต้น
--
-- บอสสั่ง 06/12/2569
--   "เวลาแขกค้นหาชื่อตัวเองแล้วขึ้นโต๊ะ ให้เป็นกรอบสีแดงๆบอกตำแหน่งโต๊ะด้วย แล้วต้องขึ้นมาว่ามีใครนั่งโต๊ะร่วมกับเราด้วย"
--   (กรอบสีแดงรอบโต๊ะในแผนที่ = แก้ที่หน้าเว็บอย่างเดียว ไม่ต้องใช้ไฟล์นี้ ; ไฟล์นี้ทำส่วน "มีใครนั่งโต๊ะร่วมกับเรา")
--
-- ไฟล์นี้ทำอะไร (ไม่แตะรายชื่อแขก/โต๊ะ/ผัง/ซอง ไม่เพิ่มข้อมูลที่แขกเห็นนอกจากที่ fix-12 ให้เห็นอยู่แล้วเมื่อเปิดสวิตช์)
--   1) ค่าเริ่มต้นของสวิตช์ "แสดงชื่อเล่นเพื่อนร่วมโต๊ะ" (seat_events.show_tablemates) = เปิด — งานที่สร้างใหม่เปิดเองทุกงาน
--   2) งานที่มีอยู่แล้วตอนรันไฟล์นี้ครั้งแรก → เปิดให้ทุกงาน (บอสเพิ่งเริ่มใช้ร้านนี้ ยังไม่มีเจ้าภาพคนไหนตั้งใจปิดไว้)
--      - ทำครั้งเดียวเท่านั้น: รันไฟล์นี้ซ้ำภายหลัง จะไม่เปิดให้งานที่เจ้าภาพปิดเองทีหลัง
--        (รู้ว่าเคยรันแล้วจากค่าเริ่มต้นของคอลัมน์ที่เป็น "เปิด" แล้ว)
--      - จดในประวัติของงาน (seat_logs: event_update, ผู้ทำ "ระบบ (fix-13)") ; เวอร์ชันของงาน (updated_at) ขยับตาม
--        → หน้าจอพนักงานที่เปิดค้างไว้จะโหลดค่าใหม่ ไม่บันทึกทับกลับเป็น "ปิด" โดยไม่รู้ตัว
--      - เจ้าภาพยังปิดได้ทุกงานเหมือนเดิม (หน้างาน > ข้อมูลงาน > แท็บหน้าแขก > "แสดงชื่อเล่นเพื่อนร่วมโต๊ะ")
--   3) ผลค้นหา / ลิงก์ส่วนตัวของแขก ส่งจำนวนเพื่อนร่วมโต๊ะทั้งหมดเพิ่ม (tablemates_total) ให้หน้าแขกขึ้น "เพื่อนร่วมโต๊ะ (N)"
--      และ "และอีก N รายชื่อ" เมื่อเกิน 12 ชื่อ (รายชื่อยังส่งไม่เกิน 12 ชื่อเหมือน fix-12 ; นับเป็นกลุ่มแขก ไม่ใช่จำนวนคน)
--        seat_pub_tablemates_count  ฟังก์ชันใหม่ นับด้วยเงื่อนไขเดียวกับรายชื่อ: ไม่รวมตัวเอง / คนตอบไม่มา / รายชื่อรอตรวจ
--        seat_pub_match_json        คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร เพิ่มเฉพาะบรรทัด tablemates_total
--      ชื่อที่แขกเห็น = ชื่อเล่น หรือคำแรกของชื่อหลังตัดคำนำหน้า — ไม่มีเบอร์/หมายเหตุ/นามสกุล
--   4) seat_short_name (ชื่อสั้นที่เพื่อนร่วมโต๊ะเห็น) ตัดคำที่ช่องว่าง "ทุกแบบ" แล้ว — รุ่นของ fix-12 ตัดเฉพาะเว้นวรรคธรรมดา
--      ชื่อที่วางมาจาก LINE/เว็บแล้วมีเว้นวรรคแบบพิเศษ (เช่น "สมชาย<เว้นวรรคไม่ตัดบรรทัด>ใจดี", แท็บ, เว้นวรรคเต็มตัว U+3000)
--      เคยขึ้นทั้งชื่อ+นามสกุลให้แขกคนอื่นที่โต๊ะเห็น → ตอนนี้ขึ้นแค่ "สมชาย" (ใช้ชุดช่องว่างเดียวกับ seat_clean / product_clean_text)
--      ชื่อเล่นยังแสดงทั้งคำเหมือนเดิม (แค่เปลี่ยนช่องว่างพิเศษเป็นเว้นวรรคธรรมดาและตัดหัวท้าย)
--      ชื่อที่พิมพ์ติดกันไม่มีเว้นวรรคเลย (เช่น "สมชายใจดี") แยกนามสกุลไม่ได้ — ใส่ชื่อเล่นให้แขกคนนั้นแทน
--      โต๊ะที่ร้านซ่อนจากแขก = ไม่มีโต๊ะ ไม่มีเพื่อนร่วมโต๊ะ (เหมือน fix-12)
--   สิทธิ์เรียกใช้ไม่เปลี่ยน: ตัวช่วยทั้งหมดเรียกตรงไม่ได้ทุกบทบาท หน้าแขกได้ผ่าน seat_pub_search / seat_pub_party เท่านั้น
--
-- เรื่องภาษา (บอสสั่ง 06/12/2569 "ลิ้งค์หาโต๊ะ คำต่างๆให้มีเฉพาะภาษาไทยเท่านั้น"): แก้ที่หน้าเว็บอย่างเดียว ไฟล์นี้ไม่แตะ
--   หน้าแขกไม่มีปุ่มภาษาอังกฤษและไม่แสดงช่อง *_en อีกแล้ว ; คอลัมน์ *_en / en_enabled ยังเก็บไว้ตามเดิม (ไม่ลบข้อมูล ไม่มีผลกับหน้าแขก)
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-12-seating.sql มาก่อนแล้ว (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - ถ้ารัน supabase-fix-12-seating.sql ซ้ำภายหลัง seat_pub_match_json และ seat_short_name จะกลับเป็นแบบเดิม
--     (ไม่มี "และอีก N รายชื่อ" + ชื่อที่มีเว้นวรรคพิเศษขึ้นทั้งนามสกุล) → รันไฟล์นี้ซ้ำต่อท้ายเสมอ
--     (ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม") ; สวิตช์ของแต่ละงานไม่ถูกรีเซ็ต
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-12: ร้านผังงานแต่ง)
-- =========================================================================
do $$
begin
  -- ตรวจตารางก่อน (ไม่มีตาราง = ชื่อชนิด public.seat_events ใช้ตรวจฟังก์ชันต่อไม่ได้)
  if to_regclass('public.seat_events') is null or to_regclass('public.seat_parties') is null
     or to_regclass('public.seat_logs') is null then
    raise exception 'ต้องรัน supabase-fix-12-seating.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if not exists (select 1 from pg_attribute as a
                  where a.attrelid = to_regclass('public.seat_events') and a.attname = 'show_tablemates' and not a.attisdropped)
     or to_regprocedure('public.seat_short_name(text, text)') is null
     or to_regprocedure('public.seat_pub_tablemates(uuid, text, uuid)') is null
     or to_regprocedure('public.seat_pub_table_json(public.seat_events, text)') is null
     or to_regprocedure('public.seat_party_size(public.seat_parties)') is null
     or to_regprocedure('public.seat_pub_match_json(public.seat_events, public.seat_parties)') is null
     or to_regprocedure('public.seat_pub_search(text, text)') is null
     or to_regprocedure('public.seat_pub_party(text, text)') is null then
    raise exception 'ต้องรัน supabase-fix-12-seating.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) เปิด "เพื่อนร่วมโต๊ะ" ให้งานที่มีอยู่แล้ว (ครั้งแรกครั้งเดียว) + ค่าเริ่มต้นของงานใหม่ = เปิด
--    ค่าเริ่มต้นของคอลัมน์ยังเป็น "ปิด" = ยังไม่เคยรันไฟล์นี้ → เปิดให้ทุกงาน แล้วตั้งค่าเริ่มต้นเป็น "เปิด" (ครั้งต่อไปข้าม)
-- =========================================================================
do $$
declare
  v_def text;
  r record;
begin
  select pg_get_expr(d.adbin, d.adrelid) into v_def
    from pg_attribute as a
    join pg_attrdef as d on d.adrelid = a.attrelid and d.adnum = a.attnum
   where a.attrelid = 'public.seat_events'::regclass and a.attname = 'show_tablemates' and not a.attisdropped;

  if v_def is distinct from 'true' then
    for r in
      update public.seat_events as e
         set show_tablemates = true
       where not e.show_tablemates
      returning e.id
    loop
      insert into public.seat_logs (event_id, party_id, action, detail, actor, actor_name)
      values (r.id, null, 'event_update',
              jsonb_build_object('fields', jsonb_build_array('show_tablemates'), 'by', 'supabase-fix-13'),
              null, 'ระบบ (fix-13)');
    end loop;
    alter table public.seat_events alter column show_tablemates set default true;
  end if;
end
$$;

-- =========================================================================
-- 2) ชื่อสั้นที่เพื่อนร่วมโต๊ะเห็น — ช่องว่างทุกแบบ (ชุดเดียวกับ seat_clean ของ fix-12) = เว้นวรรคธรรมดาก่อน แล้วค่อยตัดคำนำหน้า/คำแรก
--      เหมือน fix-12 ทุกอย่างนอกจากนั้น (คำนำหน้า/คำท้ายชุดเดิม, ไม่มีชื่อ = "แขก")
-- =========================================================================
create or replace function public.seat_short_name(p_name text, p_nickname text)
returns text
language sql
immutable
set search_path = public
as $$
  select coalesce(
           nullif(btrim(regexp_replace(coalesce(p_nickname, ''),
             '[\x09-\x0d\x20\x85\xa0\x1680\x180e\x2000-\x200f\x2028-\x202f\x205f-\x2064\x3000\xfeff]+', ' ', 'g'), ' '), ''),
           nullif(split_part(
             btrim(
               regexp_replace(
                 regexp_replace(
                   btrim(regexp_replace(coalesce(p_name, ''),
                     '[\x09-\x0d\x20\x85\xa0\x1680\x180e\x2000-\x200f\x2028-\x202f\x205f-\x2064\x3000\xfeff]+', ' ', 'g'), ' '),
                   '^(นางสาว|นาง|นาย|น\.ส\.|นส\.|คุณ|ดร\.|ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|mrs\.?|mr\.?|ms\.?|miss|dr\.?) *', '', 'i'),
                 ' *(และครอบครัว|ครอบครัว|และคณะ|และแฟน|\+ *\d+|\( *\d+ *\)) *$', ''),
               ' '),
             ' ', 1), ''),
           'แขก')
$$;

-- =========================================================================
-- 3) จำนวนเพื่อนร่วมโต๊ะทั้งหมด (เงื่อนไขเดียวกับ seat_pub_tablemates ของ fix-12 — ไม่มีเพดาน 12)
-- =========================================================================
create or replace function public.seat_pub_tablemates_count(p_event_id uuid, p_table_id text, p_self uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
    from public.seat_parties as p
   where p.event_id = p_event_id and p.table_id = p_table_id and p.id <> p_self
     and p.rsvp <> 'no' and not p.needs_review
$$;

-- =========================================================================
-- 4) ผลค้นหา/ลิงก์ส่วนตัวของแขก (ส่วนที่ใช้ร่วมกัน) — fix-12 + tablemates_total
--    โต๊ะที่ซ่อนจากแขก = ไม่มีโต๊ะ + ไม่มีเพื่อนร่วมโต๊ะ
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
    from (select public.seat_pub_table_json(e, p.table_id) as j) as t
$$;

-- =========================================================================
-- 5) สิทธิ์เรียกใช้ — เหมือน fix-12: ตัวช่วยหน้าแขก = ไม่มีใครเรียกตรงได้ (ฟังก์ชันหน้าแขกเรียกให้ข้างใน)
-- =========================================================================
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.seat_short_name(text, text)',
    'public.seat_pub_tablemates_count(uuid, text, uuid)',
    'public.seat_pub_match_json(public.seat_events, public.seat_parties)'
  ]
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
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
    (1, 'งานใหม่เปิด "แสดงชื่อเล่นเพื่อนร่วมโต๊ะ" เป็นค่าเริ่มต้น (seat_events.show_tablemates)',
        (select case when count(*) = 1 then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_attribute as a
           join pg_attrdef as d on d.adrelid = a.attrelid and d.adnum = a.attnum
          where a.attrelid = 'public.seat_events'::regclass and a.attname = 'show_tablemates' and not a.attisdropped
            and a.attnotnull and pg_get_expr(d.adbin, d.adrelid) = 'true')),
    (2, 'งานที่มีอยู่ก่อนรันไฟล์นี้ครั้งแรกเปิดให้แล้ว (รันซ้ำไม่เปิดงานที่เจ้าภาพปิดเองภายหลัง)',
        (select case when exists (select 1 from pg_attribute as a
                                    join pg_attrdef as d on d.adrelid = a.attrelid and d.adnum = a.attnum
                                   where a.attrelid = 'public.seat_events'::regclass and a.attname = 'show_tablemates'
                                     and pg_get_expr(d.adbin, d.adrelid) = 'true')
                     then 'ถูกต้อง — ตอนนี้เปิดอยู่ ' || count(*) filter (where e.show_tablemates) || ' จาก ' || count(*) || ' งาน'
                     else 'ยังไม่ได้เปิด — รันไฟล์นี้ซ้ำ' end
           from public.seat_events as e)),
    (3, 'ผลค้นหา/ลิงก์ส่วนตัวส่งจำนวนเพื่อนร่วมโต๊ะทั้งหมด (หน้าแขกขึ้น "และอีก N รายชื่อ" เมื่อเกิน 12 ชื่อ)',
        (select case when p.prosrc like '%''tablemates_total'', public.seat_pub_tablemates_count(e.id, p.table_id, p.id)%'
                      and p.prosrc like '%when e.show_tablemates and t.j is not null%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p
          where p.oid = 'public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure)),
    (4, 'ชื่อที่แขกเห็นเป็นชื่อสั้น (ชื่อเล่น / คำแรกหลังตัดคำนำหน้า — ตัดที่ช่องว่างทุกแบบ ไม่มีนามสกุล) ไม่รวมตัวเอง คนตอบไม่มา และรายชื่อรอตรวจ',
        (select case when not (public.seat_short_name('นาย สมชาย ใจดี', null) = 'สมชาย'
                               and public.seat_short_name('Mr. John Smith', null) = 'John'
                               and public.seat_short_name('สมหญิง รักดี', 'ต้น') = 'ต้น'
                               and public.seat_short_name('สมชาย' || chr(160) || 'ใจดี', null) = 'สมชาย'
                               and public.seat_short_name('สมชาย' || chr(9) || 'ใจดี', null) = 'สมชาย'
                               and public.seat_short_name('สมชาย' || chr(12288) || 'ใจดี', null) = 'สมชาย'
                               and public.seat_short_name('นาย' || chr(160) || 'สมชาย ใจดี', null) = 'สมชาย'
                               and public.seat_short_name(chr(160) || 'คุณสมหญิง' || chr(8203) || 'รักดี ', null) = 'สมหญิง')
                     then 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย'
                     when count(*) filter (where p.prosrc like '%p.id <> p_self%' and p.prosrc like '%p.rsvp <> ''no''%'
                                             and p.prosrc like '%not p.needs_review%') = 2
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in ('public.seat_pub_tablemates(uuid, text, uuid)'::regprocedure,
                          'public.seat_pub_tablemates_count(uuid, text, uuid)'::regprocedure))),
    (5, 'ฟังก์ชันเพื่อนร่วมโต๊ะ 3 ตัว เป็น security definer + search_path = public',
        (select case when count(*) filter (where p.prosecdef and p.proconfig @> array['search_path=public']) = 3
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in ('public.seat_pub_tablemates(uuid, text, uuid)'::regprocedure,
                          'public.seat_pub_tablemates_count(uuid, text, uuid)'::regprocedure,
                          'public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure))),
    (6, 'ตัวช่วยเพื่อนร่วมโต๊ะ (รวม seat_short_name) เรียกตรงไม่ได้ทุกบทบาท — หน้าแขกได้ผ่าน seat_pub_search / seat_pub_party (เซิร์ฟเวอร์ของแอป) เท่านั้น',
        (select case when count(*) = 4
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')
                                              or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                              or has_function_privilege('service_role', p.oid, 'EXECUTE')) = 0
                      and has_function_privilege('service_role', 'public.seat_pub_search(text, text)'::regprocedure, 'EXECUTE')
                      and has_function_privilege('service_role', 'public.seat_pub_party(text, text)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('anon', 'public.seat_pub_search(text, text)'::regprocedure, 'EXECUTE')
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in ('public.seat_short_name(text, text)'::regprocedure,
                          'public.seat_pub_tablemates(uuid, text, uuid)'::regprocedure,
                          'public.seat_pub_tablemates_count(uuid, text, uuid)'::regprocedure,
                          'public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure)))
  ) as x(ord, item, value)
 order by x.ord;
