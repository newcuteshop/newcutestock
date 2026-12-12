-- =========================================================================
-- supabase-fix-21-seating-search.sql — ร้านผังงานแต่ง: หน้าแขกค้นชื่อเจอครบขึ้น (แก้จากผลตรวจระบบ 11/12/2569)
--
-- บอสสั่ง 11/12/2569 "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
--
-- ไฟล์นี้ทำอะไร (แก้เฉพาะฟังก์ชัน — ไม่แก้รายชื่อแขก/โต๊ะ/ผัง/ซอง/คำค้นที่เก็บไว้ ไม่เพิ่มตาราง ไม่ลบอะไร)
--   1) แขกที่ "เช็คอินแล้ว" ค้นชื่อเจอ และขึ้นในรายชื่อเพื่อนร่วมโต๊ะ — แม้เคยตอบว่าไม่มา หรือเป็นรายชื่อรอตรวจ
--      เดิม: แขกตอบ "ไม่สะดวกมา" แล้วมางานจริง → พนักงานเช็คอินให้แล้ว แต่ค้นชื่อที่หน้างานขึ้น "ไม่พบชื่อนี้"
--            เพื่อนร่วมโต๊ะก็ไม่เห็นชื่อเขา ทั้งที่ตัวเลขที่นั่งว่างของโต๊ะนับเขาแล้ว
--      ตอนนี้: เงื่อนไขเดียวกับตัวนับที่นั่ง (seat_party_need) — เช็คอินแล้ว = นั่งโต๊ะจริง
--      ยังไม่เช็คอิน + ตอบไม่มา / รอตรวจ = ซ่อนจากหน้าแขกเหมือนเดิม ; คำตอบ "ไม่มา" ที่แขกตอบไว้ไม่ถูกแก้ (ยังเป็นหลักฐาน)
--      ฟังก์ชันที่แก้: seat_pub_search (ค้นชื่อ) · seat_pub_tablemates / seat_pub_tablemates_count (รายชื่อ + จำนวนเพื่อนร่วมโต๊ะ)
--                    · seat_pub_mates_json (ชื่อเพื่อนร่วมโต๊ะบนเก้าอี้)
--   2) ค้นชื่อไทยที่สะกดได้ 2 แบบแต่หน้าตาเหมือนกันบนจอ — แบบไหนก็เจอ
--        "เเ" (สระเอ 2 ตัว — พบบ่อยในรายชื่อที่พิมพ์มาจาก Excel) = "แ" (สระแอ)
--        "ํา" (นิคหิต + สระอา) = "ำ" (สระอำ)
--      เทียบแบบ "พับ" ทั้งสองฝั่งตอนค้น (คำที่แขกพิมพ์ + คำค้นของแขกแต่ละคน) — ไม่แก้คำค้นที่เก็บไว้ในฐานข้อมูล
--      ตัวช่วยใหม่ seat_fold (เรียกตรงไม่ได้ทุกบทบาท) ; ฝั่งพนักงาน (lib/seatingSearch.ts seatFold) ใช้กติกาเดียวกัน
--      ในตัวค้นชื่อ คำของแขกแต่ละคำพับด้วย replace() เขียนตรงๆ (สูตรเดียวกับ seat_fold) — ค้นเร็วเกือบเท่าเดิม
--        (เรียก seat_fold ทีละคำช้ากว่าหลายเท่าเมื่อแขกเยอะ เพราะ Postgres ยุบฟังก์ชันที่ตั้ง search_path เข้าไปในคำสั่งไม่ได้)
--   ฟังก์ชันทุกตัวคัดลอกจากรุ่นล่าสุดทุกตัวอักษร (seat_pub_search / seat_pub_tablemates = fix-12 · seat_pub_tablemates_count = fix-13
--     · seat_pub_mates_json = fix-19) แล้วแก้เฉพาะบรรทัดที่มี "fix-21"
--   สิทธิ์เรียกใช้ไม่เปลี่ยน: หน้าแขก (seat_pub_search) = เซิร์ฟเวอร์ของแอป (service_role) เท่านั้น ; ตัวช่วย = ไม่มีใครเรียกตรงได้
--     ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41) ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย
--
-- แอปใช้ได้ทั้งก่อนและหลังรันไฟล์นี้ (ช่องค้นหาของพนักงานพับ "เเ"/"ํา" เองในแอปแล้ว) — ไฟล์นี้ทำให้หน้าแขกเจอครบด้วย
--   ระหว่างยังไม่ได้รัน: พนักงานเช็คอินแขกที่ตอบ "ไม่มา" แล้ว ให้เปลี่ยนคำตอบเป็น "มา" ในจัดการแขกด้วย (ที่นั่งไม่เปลี่ยน)
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-12 ถึง fix-19 มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน ไม่แก้ข้อมูลแขกคนไหน
--   - สำคัญ: ถ้ารัน fix-12, fix-13, fix-18 หรือ fix-19 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย
--     (ไฟล์เหล่านั้นเขียนฟังก์ชันค้นชื่อ/เพื่อนร่วมโต๊ะกลับเป็นแบบเดิม) — ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม"
--     รัน fix-14 ถึง fix-17 หรือ fix-20 ซ้ำไม่กระทบไฟล์นี้
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-12 ผังงานแต่ง · fix-13 เพื่อนร่วมโต๊ะ · fix-14 เลขที่นั่ง · fix-18/19 ชื่อบนเก้าอี้)
-- =========================================================================
do $$
begin
  -- ตรวจตารางก่อน (ไม่มีตาราง = ชื่อชนิด public.seat_events ใช้ตรวจฟังก์ชันต่อไม่ได้)
  if to_regclass('public.seat_events') is null or to_regclass('public.seat_parties') is null then
    raise exception 'ต้องรัน supabase-fix-12 ถึง supabase-fix-19 ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if (select count(*) from pg_attribute as a
       where a.attrelid = 'public.seat_parties'::regclass and not a.attisdropped
         and a.attname in ('checked_in_at', 'rsvp', 'needs_review', 'search_words', 'chairs')) <> 5
     or to_regprocedure('public.seat_query_key(text)') is null
     or to_regprocedure('public.seat_short_name(text, text)') is null
     or to_regprocedure('public.seat_pub_find_event(text)') is null
     or to_regprocedure('public.seat_pub_state(public.seat_events)') is null
     or to_regprocedure('public.seat_pub_match_json(public.seat_events, public.seat_parties)') is null
     or to_regprocedure('public.seat_pub_search(text, text)') is null
     or to_regprocedure('public.seat_pub_tablemates(uuid, text, uuid)') is null
     or to_regprocedure('public.seat_pub_tablemates_count(uuid, text, uuid)') is null
     or to_regprocedure('public.seat_layout_chair_labels(jsonb)') is null
     or to_regprocedure('public.seat_pub_mates_json(public.seat_events, text, uuid)') is null
     or to_regprocedure('public.seat_held_chairs(public.seat_parties, boolean)') is null
     or to_regprocedure('public.rental_rate_hit(text, integer, integer)') is null then
    raise exception 'ต้องรัน supabase-fix-12 ถึง supabase-fix-19 ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) ตัวช่วยใหม่: พับสระที่พิมพ์ได้ 2 แบบให้เป็นแบบเดียว — ใช้ตอนเทียบคำค้นเท่านั้น (คำค้นที่เก็บไว้ไม่ถูกแก้)
--      "เเ" (U+0E40 U+0E40 สระเอ 2 ตัว) → "แ" (U+0E41 สระแอ)
--      "ํา" (U+0E4D U+0E32 นิคหิต + สระอา) → "ำ" (U+0E33 สระอำ)
--    ใช้ต่อจาก seat_norm (วรรณยุกต์ถูกตัดไปแล้ว: "ํ้า" → "ํา" → "ำ") ; พับซ้ำได้ผลเดิม
--    เขียนเป็นรหัสอักษร (chr) เพราะบนจอหน้าตาเหมือนกันทุกตัว — กันโปรแกรมแก้ข้อความ "แก้ให้" โดยไม่รู้ตัว
--    ต้องตรงกับ seatFold ใน lib/seatingSearch.ts และ replace() ที่เขียนตรงๆ ใน seat_pub_search (ข้อ 3)
-- =========================================================================
create or replace function public.seat_fold(s text)
returns text
language sql
immutable
set search_path = public
as $$
  select replace(replace(coalesce(s, ''), chr(3648) || chr(3648), chr(3649)), chr(3661) || chr(3634), chr(3635))
$$;

-- =========================================================================
-- 2) เพื่อนร่วมโต๊ะ — เช็คอินแล้ว = นั่งโต๊ะจริง แม้เคยตอบไม่มา/รอตรวจ (เหมือน seat_party_need)
-- =========================================================================
-- คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + บรรทัด "fix-21"
-- เพื่อนร่วมโต๊ะ (เฉพาะงานที่เปิดให้เห็น) — ไม่เกิน 12 ชื่อ ไม่รวมตัวเอง ไม่รวมคนตอบไม่มา/รอตรวจ (ยกเว้นเช็คอินแล้ว — fix-21)
create or replace function public.seat_pub_tablemates(p_event_id uuid, p_table_id text, p_self uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(t.n order by t.n), '[]'::jsonb)
    from (
      select public.seat_short_name(p.name, p.nickname) as n
        from public.seat_parties as p
       where p.event_id = p_event_id and p.table_id = p_table_id and p.id <> p_self
         and (p.checked_in_at is not null or (p.rsvp <> 'no' and not p.needs_review))  -- fix-21: เช็คอินแล้วนับด้วย
       order by p.name
       limit 12
    ) as t
$$;

-- คัดลอกจาก supabase-fix-13-seating-tablemates.sql ทุกตัวอักษร + บรรทัด "fix-21"
-- จำนวนเพื่อนร่วมโต๊ะทั้งหมด (เงื่อนไขเดียวกับ seat_pub_tablemates — ไม่มีเพดาน 12)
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
     and (p.checked_in_at is not null or (p.rsvp <> 'no' and not p.needs_review))  -- fix-21: เช็คอินแล้วนับด้วย
$$;

-- คัดลอกจาก supabase-fix-19-seating-spare-chairs.sql ทุกตัวอักษร + บรรทัด "fix-21"
-- ชื่อเพื่อนร่วมโต๊ะบนเก้าอี้ (คัดคนแบบเดียวกับ seat_pub_tablemates)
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
                from unnest(public.seat_held_chairs(p, e.kids_take_seat)) with ordinality as k(key, ord)  -- fix-19: เฉพาะเก้าอี้ที่ใช้อยู่จริง
               where l.labels ? k.key) as c
        from public.seat_parties as p
       cross join (select public.seat_layout_chair_labels(e.layout) -> p_table_id as labels) as l
       where p.event_id = e.id and p.table_id = p_table_id and p.id <> p_self
         and (p.checked_in_at is not null or (p.rsvp <> 'no' and not p.needs_review))  -- fix-21: เช็คอินแล้วนับด้วย
         and p.chairs is not null and l.labels is not null
       order by p.name, p.id
       limit 60
    ) as m
   where m.c is not null
$$;

-- =========================================================================
-- 3) ค้นชื่อของแขก — คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + บรรทัด "fix-21"
--    - คำค้น + คำของแขกพับ "เเ"/"ํา" ก่อนเทียบ (ทั้ง 3 ชั้น) ; ความยาวคำค้นนับหลังพับ ("เเ" สั้นเท่า "แ")
--      คำค้น = seat_fold (ครั้งเดียวต่อการค้น) ; คำของแขก = replace() สูตรเดียวกันเขียนตรงๆ (ทุกคำของทุกคน — ต้องเร็ว)
--    - เช็คอินแล้วค้นเจอ แม้เคยตอบไม่มา/รอตรวจ
-- =========================================================================
-- ค้นชื่อ: ตรงทั้งคำก่อน (สูงสุด 8 + more) / ไม่มี → ขึ้นต้นด้วย + มีคำนี้อยู่ (≥ 3 ตัว) ถ้าไม่เกิน 8 รายการ / เกิน = too_many
create or replace function public.seat_pub_search(p_slug text, p_q text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v_state text;
  v_k text;
  v_n integer;
  v_res jsonb;
begin
  if p_q is not null and char_length(p_q) > 60 then
    raise exception 'คำค้นยาวเกินไป (สูงสุด 60 ตัวอักษร)';
  end if;
  e := public.seat_pub_find_event(p_slug);
  if e.id is null then
    return jsonb_build_object('state', 'not_found', 'results', '[]'::jsonb, 'more', false, 'too_many', false);
  end if;
  v_state := public.seat_pub_state(e);
  if v_state <> 'ok' then
    return jsonb_build_object('state', v_state, 'results', '[]'::jsonb, 'more', false, 'too_many', false);
  end if;
  if not e.lookup_enabled then
    return jsonb_build_object('state', 'lookup_off', 'results', '[]'::jsonb, 'more', false, 'too_many', false);
  end if;
  v_k := public.seat_fold(public.seat_query_key(p_q));  -- fix-21: พับ "เเ" → "แ" / "ํา" → "ำ"
  if char_length(v_k) < 2 then
    return jsonb_build_object('state', 'too_short', 'results', '[]'::jsonb, 'more', false, 'too_many', false);
  end if;
  -- ชั้น 1: ตรงทั้งคำ (ไม่นับโควตาของงาน — คนกวนใช้โควตาจนหมดก็ยังกันแขกที่พิมพ์ชื่อเต็มไม่ให้เจอโต๊ะไม่ได้)
  select count(*)::integer into v_n
    from public.seat_parties as p
   where p.event_id = e.id and (p.checked_in_at is not null or (p.rsvp <> 'no' and not p.needs_review))  -- fix-21
     and exists (select 1 from (select replace(replace(w0, chr(3648) || chr(3648), chr(3649)), chr(3661) || chr(3634), chr(3635)) as w from unnest(p.search_words) as w0) as f where w = v_k);  -- fix-21
  if v_n > 0 then
    select coalesce(jsonb_agg(public.seat_pub_match_json(e, x) order by x.name, x.id), '[]'::jsonb) into v_res
      from (select p.* from public.seat_parties as p
             where p.event_id = e.id and (p.checked_in_at is not null or (p.rsvp <> 'no' and not p.needs_review))  -- fix-21
               and exists (select 1 from (select replace(replace(w0, chr(3648) || chr(3648), chr(3649)), chr(3661) || chr(3634), chr(3635)) as w from unnest(p.search_words) as w0) as f where w = v_k)  -- fix-21
             order by p.name, p.id limit 8) as x;
    return jsonb_build_object('state', 'ok', 'results', v_res, 'more', v_n > 8, 'too_many', false);
  end if;

  -- ชั้น 2 + 3: ขึ้นต้นด้วย / มีคำนี้อยู่ (คำค้นยาว ≥ 3 ตัว) — ชั้นที่ใช้ไล่เดารายชื่อได้ จึงนับโควตาต่องาน 3000 ครั้ง/ชม.
  if not public.rental_rate_hit('seat-ev:' || e.id::text, 3000, 3600) then
    return jsonb_build_object('state', 'busy', 'results', '[]'::jsonb, 'more', false, 'too_many', false);
  end if;
  select count(*)::integer into v_n
    from public.seat_parties as p
   where p.event_id = e.id and (p.checked_in_at is not null or (p.rsvp <> 'no' and not p.needs_review))  -- fix-21
     and exists (select 1 from (select replace(replace(w0, chr(3648) || chr(3648), chr(3649)), chr(3661) || chr(3634), chr(3635)) as w from unnest(p.search_words) as w0) as f  -- fix-21
                  where strpos(w, v_k) = 1 or (char_length(v_k) >= 3 and strpos(w, v_k) > 0));
  if v_n > 8 then
    return jsonb_build_object('state', 'ok', 'results', '[]'::jsonb, 'more', false, 'too_many', true);
  end if;
  select coalesce(jsonb_agg(public.seat_pub_match_json(e, x.p) order by x.tier, (x.p).name, (x.p).id), '[]'::jsonb) into v_res
    from (select p,
                 case when exists (select 1 from (select replace(replace(w0, chr(3648) || chr(3648), chr(3649)), chr(3661) || chr(3634), chr(3635)) as w from unnest(p.search_words) as w0) as f  -- fix-21
                                    where strpos(w, v_k) = 1) then 2 else 3 end as tier
            from public.seat_parties as p
           where p.event_id = e.id and (p.checked_in_at is not null or (p.rsvp <> 'no' and not p.needs_review))  -- fix-21
             and exists (select 1 from (select replace(replace(w0, chr(3648) || chr(3648), chr(3649)), chr(3661) || chr(3634), chr(3635)) as w from unnest(p.search_words) as w0) as f  -- fix-21
                          where strpos(w, v_k) = 1 or (char_length(v_k) >= 3 and strpos(w, v_k) > 0))) as x;
  return jsonb_build_object('state', 'ok', 'results', v_res, 'more', false, 'too_many', false);
end;
$$;

-- =========================================================================
-- 4) สิทธิ์เรียกใช้ — เหมือนเดิมทุกตัว (fix-12 / fix-13 / fix-19) + ตัวช่วยใหม่เรียกตรงไม่ได้ทุกบทบาท
-- =========================================================================
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.seat_fold(text)',
    'public.seat_pub_tablemates(uuid, text, uuid)',
    'public.seat_pub_tablemates_count(uuid, text, uuid)',
    'public.seat_pub_mates_json(public.seat_events, text, uuid)'
  ]
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;

  -- หน้าแขก = เซิร์ฟเวอร์ของแอป (service_role) เท่านั้น
  revoke all on function public.seat_pub_search(text, text) from public, anon, authenticated;
  grant execute on function public.seat_pub_search(text, text) to service_role;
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
    (1, 'ค้นชื่อ: "เเ" = "แ" และ "ํา" = "ำ" (พับทั้งคำค้นและคำของแขก ทั้ง 3 ชั้น) — ตัวทำคำค้นที่เก็บไว้ไม่เปลี่ยน',
        (select case when public.seat_fold(public.seat_query_key(chr(3648) || chr(3648) || 'พรว')) = public.seat_query_key('แพรว')
                      and public.seat_fold(public.seat_query_key('ก' || chr(3661) || chr(3634) || 'ธร')) = public.seat_query_key('กำธร')
                      and public.seat_fold(public.seat_query_key('น' || chr(3661) || chr(3657) || chr(3634))) = public.seat_query_key('น้ำ')
                      and public.seat_fold('แพรวกำธร') = 'แพรวกำธร'
                      and public.seat_norm(chr(3648) || chr(3648)) = chr(3648) || chr(3648)
                      and (length(p.prosrc) - length(replace(p.prosrc, f.w, ''))) / length(f.w) = 5
                      and strpos(p.prosrc, 'seat_fold(w0)') = 0
                      and p.prosrc like '%v_k := public.seat_fold(public.seat_query_key(p_q));%'
                      and strpos((select fp.prosrc from pg_proc as fp where fp.oid = 'public.seat_fold(text)'::regprocedure),
                                 f.core) > 0
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p,
                (select ', chr(3648) || chr(3648), chr(3649)), chr(3661) || chr(3634), chr(3635))' as core,
                        '(select replace(replace(w0, chr(3648) || chr(3648), chr(3649)), chr(3661) || chr(3634), chr(3635)) as w'
                        || ' from unnest(p.search_words) as w0) as f' as w) as f
          where p.oid = 'public.seat_pub_search(text, text)'::regprocedure)),
    (2, 'แขกที่เช็คอินแล้วค้นชื่อเจอ + ขึ้นในรายชื่อ/จำนวน/เก้าอี้ของเพื่อนร่วมโต๊ะ แม้เคยตอบไม่มา/รอตรวจ (ยังไม่เช็คอิน = ซ่อนเหมือนเดิม)',
        (select case when count(*) filter (where p.proname = 'seat_pub_search'
                                             and (length(p.prosrc) - length(replace(p.prosrc,
                                                    '(p.checked_in_at is not null or (p.rsvp <> ''no'' and not p.needs_review))', '')))
                                                 / length('(p.checked_in_at is not null or (p.rsvp <> ''no'' and not p.needs_review))') = 4
                                             and p.prosrc not like '%and p.rsvp <> ''no'' and not p.needs_review and%') = 1
                      and count(*) filter (where p.proname in ('seat_pub_tablemates', 'seat_pub_tablemates_count', 'seat_pub_mates_json')
                                             and p.prosrc like '%(p.checked_in_at is not null or (p.rsvp <> ''no'' and not p.needs_review))%'
                                             and p.prosrc like '%p.id <> p_self%') = 3
                      and pg_get_functiondef('public.seat_pub_mates_json(public.seat_events, text, uuid)'::regprocedure)
                            like '%seat_held_chairs(p, e.kids_take_seat)%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย' end
           from pg_proc as p
          where p.oid in ('public.seat_pub_search(text, text)'::regprocedure,
                          'public.seat_pub_tablemates(uuid, text, uuid)'::regprocedure,
                          'public.seat_pub_tablemates_count(uuid, text, uuid)'::regprocedure,
                          'public.seat_pub_mates_json(public.seat_events, text, uuid)'::regprocedure))),
    (3, 'ค้นชื่อ + เพื่อนร่วมโต๊ะ เป็น security definer + search_path = public ; ตัวช่วยใหม่ seat_fold = immutable + search_path = public',
        (select case when count(*) filter (where p.prosecdef and p.proconfig @> array['search_path=public']
                                             and p.proname in ('seat_pub_search', 'seat_pub_tablemates', 'seat_pub_tablemates_count')) = 3
                      and count(*) filter (where p.proname = 'seat_fold' and p.provolatile = 'i' and not p.prosecdef
                                             and p.proconfig @> array['search_path=public']) = 1
                      and count(*) filter (where p.proname = 'seat_pub_mates_json' and not p.prosecdef
                                             and p.proconfig @> array['search_path=public']) = 1
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace
            and p.proname in ('seat_pub_search', 'seat_pub_tablemates', 'seat_pub_tablemates_count', 'seat_pub_mates_json', 'seat_fold'))),
    (4, 'สิทธิ์: ตัวช่วย (seat_fold + เพื่อนร่วมโต๊ะ) เรียกตรงไม่ได้ทุกบทบาท ; ค้นชื่อ = เซิร์ฟเวอร์ของแอปเท่านั้น ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41)',
        (select case when count(*) filter (where p.proname in ('seat_fold', 'seat_pub_tablemates', 'seat_pub_tablemates_count', 'seat_pub_mates_json')
                                             and (has_function_privilege('anon', p.oid, 'EXECUTE')
                                                  or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                                  or has_function_privilege('service_role', p.oid, 'EXECUTE'))) = 0
                      and count(*) filter (where p.proname = 'seat_fold') = 1
                      and has_function_privilege('service_role', 'public.seat_pub_search(text, text)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('authenticated', 'public.seat_pub_search(text, text)'::regprocedure, 'EXECUTE')
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0
                      and count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 41
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%')),
    (5, 'ข้อมูลตอนนี้ (ไฟล์นี้ไม่แก้แขกคนไหน)',
        (select 'ถูกต้อง — แขกที่เช็คอินแล้วแต่เคยตอบไม่มา/รอตรวจ '
                || count(*) filter (where p.checked_in_at is not null and (p.rsvp = 'no' or p.needs_review))
                || ' กลุ่ม (ค้นเจอแล้ว) · ชื่อที่สะกด "เเ" หรือ "ํา" '
                || count(*) filter (where exists (select 1 from unnest(p.search_words) as w where public.seat_fold(w) <> w))
                || ' กลุ่ม (ค้นแบบไหนก็เจอแล้ว) — ไม่ได้แก้'
           from public.seat_parties as p))
  ) as x(ord, item, value)
 order by x.ord;
