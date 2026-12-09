-- =========================================================================
-- supabase-fix-19-seating-spare-chairs.sql — ร้านผังงานแต่ง: เก้าอี้ที่เกินจำนวนคน (คนน้อยลงทีหลัง) ให้คนอื่นเลือกได้
--
-- บอสสั่ง 09/12/2569 "แก้เลยครับ" (เรื่องเก้าอี้ค้าง)
--   กลุ่มที่เลือกที่นั่งไว้แล้ว แต่ภายหลังคนน้อยลง (ตอบรับลดคน / เช็คอินมาไม่ครบ / ปิด "เด็กนับเป็นที่นั่ง")
--   ยังถือเก้าอี้ตัวที่เกินไว้ → โต๊ะเป็นสีเขียว (ยังว่าง) แต่เก้าอี้ตัวนั้นเลือกให้ใครไม่ได้
--
-- ไฟล์นี้ทำอะไร
--   A) seat_assign — คัดลอกจาก supabase-fix-14-seating-seatnumbers.sql ทุกตัวอักษร + ส่วน "fix-19"
--   - กลุ่มที่ใช้ N ที่: เก้าอี้ N ตัวแรกตามลำดับที่เลือก = ของเขา ; ตัวที่เกิน = "สำรอง"
--   - กลุ่มอื่นเลือกเก้าอี้สำรองได้ → ถอดเฉพาะตัวนั้นออกจากกลุ่มเดิมให้เอง (เหมือนที่ทำกับกลุ่มที่ตอบไม่มามาตั้งแต่ fix-14)
--   - ยังไม่มีใครเลือก แล้วคนกลับมาครบ (เช่น แก้จำนวนเช็คอิน) = เก้าอี้ตัวนั้นยังเป็นของเขาเหมือนเดิม
--   - ชนเก้าอี้ที่ใช้อยู่จริง (N ตัวแรก) = ไม่บันทึกอะไรเลย + "โหลดใหม่" เหมือนเดิม
--   B) หน้าแขก (ผลค้นหา/ลิงก์ส่วนตัว) เห็นเลขที่นั่งเฉพาะเก้าอี้ที่ใช้อยู่จริง — ตรงกับที่พนักงานเห็น (ไม่บอกแขกว่าเก้าอี้สำรองเป็นของเขา)
--      ชื่อเพื่อนร่วมโต๊ะบนเก้าอี้ (fix-18) ก็เฉพาะเก้าอี้ที่ใช้อยู่จริง ; seat_pub_match_json / seat_pub_mates_json คัดลอกจาก fix-18 ทุกตัวอักษร + "fix-19"
--      ตัวช่วยใหม่ seat_held_chairs (เรียกตรงไม่ได้ทุกบทบาท) — กติกาเดียวกับ heldChairs ในแอป (lib/seatingChairs.ts)
--   ไม่มีตารางใหม่ ไม่แก้ข้อมูลแขกคนไหนตอนรัน ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41)
--
-- สำคัญ: แอปรุ่นใหม่แสดงเก้าอี้สำรองเป็นเก้าอี้ว่างแล้ว — ยังไม่รันไฟล์นี้ = เลือกเก้าอี้สำรองแล้วขึ้น
--   "ที่นั่ง … มีแขกเลือกไว้แล้ว" (ไม่บันทึก ไม่พัง) → รันไฟล์นี้ก่อนวันงาน
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-12, fix-13 และ fix-14 มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน fix-12, fix-13, fix-14 หรือ fix-18 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย (ไฟล์เหล่านั้นเขียนฟังก์ชันกลับเป็นแบบเดิม)
--     ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม" ; รัน fix-15 ถึง fix-17 ซ้ำไม่กระทบไฟล์นี้
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-12 ผังงานแต่ง · fix-14 เลขที่นั่ง)
-- =========================================================================
do $$
begin
  if to_regclass('public.seat_parties') is null
     or not exists (select 1 from pg_attribute as a
                     where a.attrelid = 'public.seat_parties'::regclass and a.attname = 'chairs' and not a.attisdropped)
     or to_regprocedure('public.seat_assign(uuid, jsonb, boolean)') is null
     or to_regprocedure('public.seat_party_need(public.seat_parties, boolean)') is null
     or to_regprocedure('public.seat_layout_chair_labels(jsonb)') is null
     or to_regprocedure('public.seat_parties_json(uuid[])') is null
     or to_regprocedure('public.seat_pub_chairs_json(public.seat_events, text, text[])') is null
     or to_regprocedure('public.seat_pub_mates_json(public.seat_events, text, uuid)') is null
     or to_regprocedure('public.seat_pub_match_json(public.seat_events, public.seat_parties)') is null then
    raise exception 'ต้องรัน supabase-fix-12 ถึง supabase-fix-18 ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) จัดโต๊ะ/ที่นั่ง — คัดลอกจาก supabase-fix-14-seating-seatnumbers.sql ทุกตัวอักษร + ส่วน "fix-19"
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
  -- fix-19: กลุ่มที่คนน้อยลงหลังเลือกที่นั่ง (ใช้ N ที่ แต่ถือเก้าอี้ไว้มากกว่า N ตัว) → ตัวที่ N+1 เป็นต้นไปตามลำดับที่เลือก = สำรอง
  --   กลุ่มอื่นเลือกตัวสำรองได้ → ถอดเฉพาะตัวนั้นออกจากกลุ่มนี้ ; N ตัวแรกยังเป็นของเขา (ชน = ไม่บันทึกอะไรเหมือนเดิม)
  --   ไม่ใช้ที่นั่งเลย (N = 0) = ทุกตัวเป็นสำรอง = แบบเดิมทุกอย่าง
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
                        where k.ord <= greatest(public.seat_party_need(p, e.kids_take_seat), 0)
                           or not exists (select 1 from taken as t where t.table_id = p.table_id and t.key = k.key)),
             updated_by = v_uid
       where p.event_id = p_event_id and p.chairs is not null and not (p.id = any(v_seated))
         and exists (select 1 from unnest(p.chairs) with ordinality as k(key, ord)
                       join taken as t on t.table_id = p.table_id and t.key = k.key
                      where k.ord > greatest(public.seat_party_need(p, e.kids_take_seat), 0))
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
-- 2) หน้าแขก: เฉพาะเก้าอี้ที่ใช้อยู่จริง
-- =========================================================================
-- เก้าอี้ที่กลุ่มใช้อยู่จริง: ใช้ N ที่ (N ≥ 1) = N ตัวแรกตามลำดับที่เลือก ; ไม่ใช้ที่นั่ง = ทุกตัวที่ถือไว้ (แบบเดิม) ; ไม่มี = null
create or replace function public.seat_held_chairs(p public.seat_parties, p_kids_take_seat boolean)
returns text[]
language sql
immutable
set search_path = public
as $$
  select case when p.chairs is not null and public.seat_party_need(p, p_kids_take_seat) >= 1
                   and cardinality(p.chairs) > public.seat_party_need(p, p_kids_take_seat)
              then p.chairs[1:public.seat_party_need(p, p_kids_take_seat)]
              else p.chairs end
$$;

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
         and p.rsvp <> 'no' and not p.needs_review
         and p.chairs is not null and l.labels is not null
       order by p.name, p.id
       limit 60
    ) as m
   where m.c is not null
$$;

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
                 then public.seat_pub_chairs_json(e, p.table_id, public.seat_held_chairs(p, e.kids_take_seat))  -- fix-19
                 else '{}'::jsonb end
         -- fix-18: เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว (ชื่อสั้น + เก้าอี้) — เฉพาะงานที่เปิดแสดงเพื่อนร่วมโต๊ะ + โต๊ะที่แขกเห็นได้
         || case when e.show_tablemates and t.j is not null
                 then public.seat_pub_mates_json(e, p.table_id, p.id)
                 else '{}'::jsonb end
    from (select public.seat_pub_table_json(e, p.table_id) as j) as t
$$;

-- สิทธิ์: ตัวช่วยเรียกตรงไม่ได้ทุกบทบาท (เหมือน fix-18)
revoke all on function public.seat_held_chairs(public.seat_parties, boolean) from public, anon, authenticated, service_role;
revoke all on function public.seat_pub_mates_json(public.seat_events, text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.seat_pub_match_json(public.seat_events, public.seat_parties) from public, anon, authenticated, service_role;

-- สิทธิ์เดิม (เหมือน fix-14) — ใส่ซ้ำไว้กันพลาด
revoke all on function public.seat_assign(uuid, jsonb, boolean) from public, anon;
grant execute on function public.seat_assign(uuid, jsonb, boolean) to authenticated;

notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'จัดที่นั่ง: เก้าอี้ที่เกินจำนวนคน (สำรอง) ให้กลุ่มอื่นเลือกได้ — ถอดออกจากกลุ่มเดิมให้เอง',
        (select case when p.prosrc like '%fix-19%'
                      and p.prosrc like '%k.ord <= greatest(public.seat_party_need(p, e.kids_take_seat), 0)%'
                      and p.prosrc like '%chair_taken%'
                      and p.prosrc like '%same_table%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid = 'public.seat_assign(uuid, jsonb, boolean)'::regprocedure)),
    (2, 'หน้าแขก: เลขที่นั่งของตัวเอง + ชื่อเพื่อนร่วมโต๊ะบนเก้าอี้ = เฉพาะเก้าอี้ที่ใช้อยู่จริง',
        (select case when pg_get_functiondef('public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure) like '%seat_held_chairs(p, e.kids_take_seat)%'
                      and pg_get_functiondef('public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure) like '%seat_pub_mates_json%'
                      and pg_get_functiondef('public.seat_pub_match_json(public.seat_events, public.seat_parties)'::regprocedure) like '%tablemates_total%'
                      and pg_get_functiondef('public.seat_pub_mates_json(public.seat_events, text, uuid)'::regprocedure) like '%seat_held_chairs(p, e.kids_take_seat)%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end)),
    (3, 'สิทธิ์: seat_assign = ผู้ใช้ที่ล็อกอินเท่านั้น ; ตัวช่วยเรียกตรงไม่ได้ ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41)',
        (select case when has_function_privilege('authenticated', 'public.seat_assign(uuid, jsonb, boolean)'::regprocedure, 'EXECUTE')
                      and count(*) filter (where p.proname in ('seat_held_chairs', 'seat_pub_mates_json', 'seat_pub_match_json')
                                             and (has_function_privilege('anon', p.oid, 'EXECUTE')
                                                  or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                                  or has_function_privilege('service_role', p.oid, 'EXECUTE'))) = 0
                      and count(*) filter (where p.proname = 'seat_held_chairs') = 1
                      and not has_function_privilege('anon', 'public.seat_assign(uuid, jsonb, boolean)'::regprocedure, 'EXECUTE')
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0
                      and count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 41
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%')),
    (4, 'ข้อมูลตอนนี้ (ไฟล์นี้ไม่แก้แขกคนไหน)',
        (select 'ถูกต้อง — กลุ่มที่ถือเก้าอี้เกินจำนวนคนตอนนี้ ' || count(*) || ' กลุ่ม · เก้าอี้สำรอง '
                || coalesce(sum(cardinality(p.chairs) - greatest(public.seat_party_need(p, e.kids_take_seat), 0)), 0)
                || ' ตัว (ว่างให้คนอื่นเลือกได้แล้ว ไม่ได้แก้)'
           from public.seat_parties as p
           join public.seat_events as e on e.id = p.event_id
          where p.chairs is not null
            and cardinality(p.chairs) > greatest(public.seat_party_need(p, e.kids_take_seat), 0)
            and public.seat_party_need(p, e.kids_take_seat) >= 1))
  ) as x(ord, item, value)
 order by x.ord;
