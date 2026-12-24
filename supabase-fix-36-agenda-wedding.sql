-- supabase-fix-36-agenda-wedding.sql : งานของ b.oncloud ขึ้นในตารางงานเอง (24/12/2569) — รันหลัง fix-35
-- อ่านจาก b.oncloud สดทุกครั้ง ไม่คัดลอก: ลูกค้ายืนยัน + มัดจำครบ = ขึ้น ; เลื่อน/ยกเลิก/คืนมัดจำ = หายเอง ; แก้วันเวลาสถานที่ = เปลี่ยนตาม
-- ไม่เปลี่ยนข้อมูลและฟังก์ชันของ b.oncloud และงานเดิมในตาราง ; รันซ้ำได้ ; ถ้ารัน fix-34 หรือ fix-35 ซ้ำ ต้องรันไฟล์นี้ตาม
-- ทุกแถวของผลต้องขึ้น "ถูกต้อง"
begin;

do $$ begin
  if num_nulls(to_regprocedure('public.agd__team(uuid)'), to_regclass('public.wed_sessions'), to_regclass('public.wed_bookings'),
     to_regprocedure('public.wed_type_label(text)')) > 0 then
    raise exception 'ต้องรัน supabase-fix-07-wedding.sql และ supabase-fix-35-agenda-team.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end $$;

-- ติ๊ก "เสร็จแล้ว" ของงาน b.oncloud ในตารางงาน (ไม่เปลี่ยนสถานะใน b.oncloud เห็นเฉพาะกลุ่มของคนติ๊ก) ; day = วันที่ติ๊กไว้ ย้ายวันแล้วติ๊กไม่ตามไป
-- ไม่ผูก foreign key: b.oncloud ลบ/แก้คิวได้เหมือนเดิมทุกอย่าง
create table if not exists public.agw_done (
  session_id uuid not null,
  owner uuid not null,
  day date not null,
  done_at timestamptz not null default now(),
  primary key (session_id, owner)
);
-- ยอดมัดจำที่ลูกค้าเคยจ่ายครบ: ขายบริการเพิ่ม/ขึ้นราคาทีหลัง มัดจำที่ต้องจ่ายสูงขึ้นเอง งานที่จ่ายครบไปแล้วต้องไม่หายจากตาราง
create table if not exists public.agw_paid (booking_id uuid primary key, need numeric not null);
alter table public.agw_done enable row level security;
alter table public.agw_paid enable row level security;
revoke all on public.agw_done, public.agw_paid from public, anon, authenticated;
grant all on public.agw_done, public.agw_paid to service_role;

create or replace function public.agw_paid_keep() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into agw_paid (booking_id, need) values (new.id, new.deposit_required)
  on conflict (booking_id) do update set need = excluded.need where agw_paid.need <> excluded.need;
  return null;
exception when others then
  return null; -- ตารางงานต้องไม่ทำให้ b.oncloud บันทึกงานหรือรับเงินไม่ได้
end $$;
create or replace trigger agw_paid_keep after insert or update of status, paid, deposit_required, deposit_met on public.wed_bookings
  for each row when (new.deposit_met and new.confirmed_at is not null) execute function public.agw_paid_keep();

-- งานที่ยืนยันไว้ก่อนมีไฟล์นี้ (มัดจำครบอยู่ หรือครบตอนกดยืนยัน)
insert into public.agw_paid (booking_id, need)
select b.id, case when b.deposit_met then b.deposit_required else l.paid end
  from public.wed_bookings b
  left join lateral (select (x.detail ->> 'paid')::numeric as paid from public.wed_logs x
     where x.booking_id = b.id and x.action = 'confirm' and x.detail ->> 'deposit_met' = 'true' order by x.id desc limit 1) l on true
 where b.confirmed_at is not null and (b.deposit_met or l.paid is not null)
on conflict do nothing;

-- งานนี้ขึ้นในตารางงานไหม
create or replace function public.agw_ok(b public.wed_bookings) returns boolean
language sql stable set search_path = public as $$
  select b.status in ('confirmed', 'in_production', 'delivered', 'completed') and (b.deposit_met
    or exists (select 1 from agw_paid k where k.booking_id = b.id and k.need > 0 and b.paid >= k.need - 0.005))
$$;

-- คิวของ b.oncloud ที่ p เห็นในตารางงาน (p หรือคนในกลุ่มเดียวกันต้องมีสิทธิ์ b.oncloud) — ไม่มียอดเงิน เบอร์โทร ผู้ติดต่อ
-- เวลาเริ่ม = เวลาทีมถึง (ไม่ได้ใส่ = เวลาเริ่มงาน) ; wed.booking มีเฉพาะคนที่เปิด b.oncloud ได้เอง
-- เสร็จ = ติ๊กในตารางงาน หรือ b.oncloud บันทึกถ่ายเสร็จตั้งแต่วันงานเป็นต้นไป (กดถ่ายเสร็จก่อนถึงวัน = ยังไม่เสร็จ งานต้องไม่ถูกขีดฆ่า)
create or replace function public.agw_jobs(p uuid, p_from date, p_to date, p_id uuid default null) returns setof jsonb
language sql stable security definer set search_path = public as $$
  with me as (
    select t.ids, bool_or(u.ok) as ours, bool_or(u.ok and u.id = p) as mine
      from (select agd__team(p) as ids) t, lateral (
        select x.id, (x.role = 'admin' or x.permissions -> 'wedding' = 'true' or x.permissions -> 'wedding_manage' = 'true') is true as ok
          from user_profiles x where x.id = any (t.ids)) u
     group by t.ids
  )
  select jsonb_build_object('id', s.id, 'day', s.date,
    'start', to_char(coalesce(s.call_time, s.start_time), 'HH24:MI'),
    'end', case when s.end_time > coalesce(s.call_time, s.start_time) then to_char(s.end_time, 'HH24:MI') end,
    'title', b.couple_names || ' · ' || coalesce(nullif(btrim(s.title), ''),
      case when s.session_type = 'other' then 'งานแต่ง' else wed_type_label(s.session_type) end),
    'place', coalesce(nullif(btrim(s.venue_name), ''), left(btrim(s.venue_address), 200), ''),
    'note', concat_ws(chr(10),
      'ทีมถึง ' || to_char(s.call_time, 'HH24:MI') || coalesce(' เริ่มงาน ' || to_char(s.start_time, 'HH24:MI'), ''),
      'แพ็กเกจ ' || nullif(btrim(b.package_name), ''),
      'เลขที่งาน ' || b.booking_no,
      'ที่อยู่: ' || nullif(btrim(s.venue_address), ''),
      'การแต่งกาย: ' || nullif(btrim(s.dress_code), ''),
      'หมายเหตุ: ' || nullif(btrim(s.notes), ''),
      'กำหนดการ' || chr(10) || (select string_agg(concat_ws(' ', r.x ->> 'time', r.x ->> 'text'), chr(10) order by r.n)
        from jsonb_array_elements(case when jsonb_typeof(s.run_sheet) = 'array' then s.run_sheet else '[]' end) with ordinality r(x, n))),
    'color', 3, 'done', (s.status = 'done' and coalesce((b.shot_at at time zone 'Asia/Bangkok')::date, pos_bkk_today()) >= s.date)
      or exists (select 1 from agw_done d
      where d.session_id = s.id and d.day = s.date and d.owner = any (me.ids)), 'group', null, 'group_size', 1,
    'updated_at', b.updated_at, 'by', 'b.oncloud',
    'wed', jsonb_build_object('booking', case when me.mine then b.id end, 'map', s.map_url))
  from me
  join wed_sessions s on me.ours and s.date between p_from and p_to and s.status <> 'cancelled' and (p_id is null or s.id = p_id)
  join wed_bookings b on b.id = s.booking_id and agw_ok(b)
$$;
revoke all on function public.agw_jobs(uuid, date, date, uuid), public.agw_ok(public.wed_bookings), public.agw_paid_keep()
  from public, anon, authenticated, service_role;

create or replace function public.agd_list(p_from date, p_to date, p_token text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v uuid := agd__owner(p_token, false);
  t uuid[] := agd__team(v);
begin
  if (isfinite(p_from) and isfinite(p_to) and p_to - p_from between 0 and 100) is not true then
    raise exception 'ช่วงวันที่ไม่ถูกต้อง (ไม่เกิน 100 วัน)';
  end if;
  return to_jsonb(array(select q.x from (
      select jsonb_array_elements(agd__pick(v, array(select j.id from agd_jobs j
        where j.owner = any (t) and j.day between p_from and p_to and j.deleted_at is null)))
      union all select agw_jobs(v, p_from, p_to)) q(x)
    order by q.x ->> 'day', q.x ->> 'start' nulls first, q.x ->> 'title', q.x ->> 'id'));
end $$;

create or replace function public.agd_search(p_q text, p_token text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v uuid := agd__owner(p_token, false);
  w uuid[] := agd__team(v);
  t date := pos_bkk_today();
  q text := lower(btrim(left(p_q, 200)));
begin
  if (q <> '') is not true then return '[]'; end if;
  return to_jsonb(array(select a.x from (
      (select agd__json(j) from agd_jobs j
        where j.owner = any (w) and j.deleted_at is null
          and strpos(lower(concat_ws(chr(10), j.title, j.place, j.note)), q) > 0
        order by j.day < t, abs(j.day - t), j.start_min nulls first, j.title, j.id limit 100)
      union all select g.x from agw_jobs(v, '-infinity', 'infinity') g(x)
        -- ไม่ค้นหัวข้อที่ระบบเติมให้ในรายละเอียด (ค้น "ทีม" ต้องไม่ได้งานแต่งทุกงาน)
        where strpos(lower(concat_ws(chr(10), g.x ->> 'title', g.x ->> 'place', regexp_replace(g.x ->> 'note',
          '^(ทีมถึง (?=\d\d:\d\d)|แพ็กเกจ |เลขที่งาน |ที่อยู่: |การแต่งกาย: |หมายเหตุ: |กำหนดการ$)| เริ่มงาน (?=\d\d:\d\d$)', '', 'gn'))), q) > 0) a(x)
    order by (a.x ->> 'day')::date < t, abs((a.x ->> 'day')::date - t), a.x ->> 'start' nulls first, a.x ->> 'title', a.x ->> 'id'
    limit 100));
end $$;

create or replace function public.agd_done(p_id uuid, p_done boolean, p_token text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v uuid := agd__owner(p_token, true);
  j public.agd_jobs;
  g jsonb := (select x from agw_jobs(v, '-infinity', 'infinity', p_id) x where p_id is not null);
begin
  if g is null then
    j := agd__get(v, p_id);
    update agd_jobs x set done_at = case when p_done then coalesce(x.done_at, now()) end, updated_at = now()
     where x.id = j.id returning * into j;
    return agd__json(j);
  end if;
  if p_done then
    insert into agw_done (session_id, owner, day) values (p_id, v, (g ->> 'day')::date)
    on conflict (session_id, owner) do update set day = excluded.day, done_at = now() where agw_done.day <> excluded.day;
  else
    delete from agw_done d where d.session_id = p_id and d.owner = any (agd__team(v));
    if exists (select 1 from agw_jobs(v, '-infinity', 'infinity', p_id) x where x -> 'done' = 'true') then
      raise exception 'งานนี้บันทึกว่าถ่ายเสร็จแล้วที่ b.oncloud เอาติ๊กออกที่นี่ไม่ได้';
    end if;
  end if;
  return g || jsonb_build_object('done', p_done is true);
end $$;

commit;
notify pgrst, 'reload schema';

-- ตรวจผล
with f as (
  select p.proname as n, p.prosecdef as d, p.prosrc, array(select has_function_privilege(r, p.oid, 'EXECUTE')
           from unnest(array['anon', 'authenticated', 'service_role']) r)::text as g
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('agw_jobs', 'agw_ok', 'agw_paid_keep', 'agd_list', 'agd_search', 'agd_done')),
k as (
  select count(*) filter (where public.agw_ok(b)) as y, string_agg(distinct b.booking_no, ', ') filter (where not public.agw_ok(b)) as z
    from public.wed_sessions s join public.wed_bookings b on b.id = s.booking_id
   where s.date is not null and s.status <> 'cancelled' and b.status in ('confirmed', 'in_production', 'delivered', 'completed'))
select n as "ลำดับ", i as "รายการ", case when ok then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end as "ผล" from (
  select 1 as n, 'ตารางของไฟล์นี้ เปิด RLS และอ่าน/เขียนตรงไม่ได้' as i, count(*) = 2 and bool_and(c.relrowsecurity
      and not has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
      and not has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')) as ok
    from pg_class c where c.oid in ('public.agw_done'::regclass, 'public.agw_paid'::regclass)
  union all select 2, 'ตัวดึงงาน b.oncloud เรียกตรงไม่ได้', count(*) = 3 and bool_and(g = '{f,f,f}') from f where n like 'agw%'
  union all select 3, 'รายการ ค้นหา ติ๊กเสร็จ รวมงาน b.oncloud แล้ว', count(*) = 3 and bool_and(d and g = '{f,t,t}' and prosrc like '%agw_jobs(%') from f where n like 'agd%'
  union all select 4, 'จำยอดมัดจำที่จ่ายครบแล้วของแต่ละงาน', exists (select 1 from pg_trigger
      where tgrelid = 'public.wed_bookings'::regclass and tgname = 'agw_paid_keep' and tgenabled = 'O')
  union all select 5, format('ขึ้นในตารางงานแล้ว %s คิว ; ยืนยันแล้วแต่มัดจำยังไม่ครบ จึงยังไม่ขึ้น: %s', y, coalesce(z, 'ไม่มี')), true from k) x
order by 1;
