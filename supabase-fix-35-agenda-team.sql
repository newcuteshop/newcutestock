-- supabase-fix-35-agenda-team.sql : ตารางงานร่วมกัน (24/12/2569) — รันหลัง fix-34
-- ไม่แตะงานเดิม ; รันซ้ำได้ ; ทุกแถวของผลต้องขึ้น "ถูกต้อง" (rerun after any rerun of fix-34)
begin;

do $$ begin
  if num_nulls(to_regclass('public.agd_jobs'), to_regprocedure('public.agd__owner(text,boolean)'),
     to_regprocedure('public.is_admin()')) > 0 then
    raise exception 'ต้องรัน supabase-fix-34-agenda.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end $$;

-- one team per user, all jobs shared ; agd_jobs.owner stays the creator
-- restrict: account deletion would delete shared jobs ; leave the team first
create table if not exists public.agd_team (
  user_id uuid primary key references auth.users (id) on delete restrict,
  team uuid not null,
  added_at timestamptz not null default now()
);
create index if not exists agd_team_team on public.agd_team (team);
alter table public.agd_team enable row level security;
revoke all on public.agd_team from public, anon, authenticated;
grant all on public.agd_team to service_role;

create or replace function public.agd__team(p uuid) returns uuid[] language sql stable as $$
  select array(select m.user_id from agd_team t join agd_team m on m.team = t.team
    where t.user_id = p and m.user_id <> p) || p
$$;

create or replace function public.agd__name(p uuid) returns text language sql stable as $$
  select coalesce(nullif(btrim(p2.full_name), ''), split_part(u.email, '@', 1), 'ไม่มีชื่อ')
    from auth.users u left join user_profiles p2 on p2.id = u.id where u.id = p
$$;

-- one write queue per team
create or replace function public.agd__owner(p_token text, p_write boolean) returns uuid language plpgsql as $$
declare
  v uuid := auth.uid();
  h bytea := sha256(convert_to(p_token, 'UTF8'));
  v_ok boolean;
begin
  if p_token is null then
    v_ok := v is not null and has_perm('agenda');
  else
    select l.owner into v from agd_links l
     where auth.role() = 'service_role' and l.token_hash = h and l.revoked_at is null;
    if v is null then
      raise exception 'การเชื่อมนี้ใช้ไม่ได้แล้ว เข้าสู่ระบบใหม่' using errcode = '28000';
    end if;
    select u.role = 'admin' or u.permissions -> 'agenda' = 'true' into v_ok from user_profiles u where u.id = v;
  end if;
  if v_ok is not true then
    raise exception 'ไม่มีสิทธิ์ใช้ตารางงาน' using errcode = '42501';
  end if;
  update agd_links l set last_used_at = now()
   where l.token_hash = h and (l.last_used_at > now() - interval '1 hour') is not true;
  if p_write then
    perform pg_advisory_xact_lock(hashtextextended('agd:' || coalesce((select t.team from agd_team t where t.user_id = v), v), 0));
  end if;
  return v;
end $$;

-- by = creator's name (null = no team)
create or replace function public.agd__json(j public.agd_jobs) returns jsonb language sql stable as $$
  select jsonb_build_object('id', j.id, 'day', j.day,
    'start', to_char(make_interval(mins => j.start_min), 'HH24:MI'),
    'end', to_char(make_interval(mins => j.end_min), 'HH24:MI'),
    'title', j.title, 'note', j.note, 'place', j.place, 'color', j.color,
    'done', j.done_at is not null, 'group', j.group_id, 'updated_at', j.updated_at,
    'group_size', case when j.group_id is null then 1 else (select count(*) from agd_jobs x
      where x.owner = j.owner and x.group_id = j.group_id and x.deleted_at is null) end,
    'by', (select agd__name(t.user_id) from agd_team t where t.user_id = j.owner))
$$;

create or replace function public.agd__pick(p_owner uuid, p_ids uuid[]) returns jsonb language sql stable as $$
  select to_jsonb(array(select agd__json(j) from agd_jobs j
    where j.owner = any (agd__team(p_owner)) and j.id = any (p_ids) and j.deleted_at is null
    order by j.day, j.start_min nulls first, j.title, j.id))
$$;

create or replace function public.agd__get(p_owner uuid, p_id uuid) returns public.agd_jobs language plpgsql as $$
declare j public.agd_jobs;
begin
  select * into j from agd_jobs x where x.id = p_id and x.owner = any (agd__team(p_owner)) and x.deleted_at is null;
  if not found then raise exception 'ไม่พบงานนี้ (อาจถูกลบไปแล้ว)'; end if;
  return j;
end $$;

create or replace function public.agd_list(p_from date, p_to date, p_token text default null) returns jsonb language plpgsql as $$
declare
  v uuid := agd__owner(p_token, false);
  t uuid[] := agd__team(v);
begin
  if (isfinite(p_from) and isfinite(p_to) and p_to - p_from between 0 and 100) is not true then
    raise exception 'ช่วงวันที่ไม่ถูกต้อง (ไม่เกิน 100 วัน)';
  end if;
  return agd__pick(v, array(select x.id from agd_jobs x
    where x.owner = any (t) and x.day between p_from and p_to and x.deleted_at is null));
end $$;

create or replace function public.agd_search(p_q text, p_token text default null) returns jsonb language plpgsql as $$
declare
  w uuid[] := agd__team(agd__owner(p_token, false));
  t date := pos_bkk_today();
  q text := lower(btrim(left(p_q, 200)));
begin
  return to_jsonb(array(select agd__json(j) from agd_jobs j
    where j.owner = any (w) and j.deleted_at is null and q <> ''
      and strpos(lower(concat_ws(chr(10), j.title, j.place, j.note)), q) > 0
    order by j.day < t, abs(j.day - t), j.start_min nulls first, j.title, j.id limit 100));
end $$;

-- o = row owner: copies stay with the job's creator
create or replace function public.agd_save(p_req uuid, p_job jsonb, p_days date[], p_token text default null) returns jsonb language plpgsql as $$
declare
  v uuid := agd__owner(p_token, true);
  o uuid := v;
  n public.agd_jobs;
  j public.agd_jobs;
  b public.agd_jobs;
  v_t boolean;
  v_id uuid;
  v_all boolean;
  v_add date[] := '{}';
  s text := E' \t\r\n';
  e text;
begin
  begin
    v_id := nullif(p_job ->> 'id', '')::uuid;
    n.color := coalesce(p_job ->> 'color', '0')::smallint;
    n.start_min := extract(epoch from nullif(p_job ->> 'start', '')::time) / 60;
    n.end_min := extract(epoch from nullif(p_job ->> 'end', '')::time) / 60;
  exception when data_exception then e := 'ข้อมูลหรือเวลาของงานไม่ถูกต้อง'; end;
  v_all := v_id is not null and p_job @> '{"scope": "group"}';
  n.title := btrim(coalesce(p_job ->> 'title', ''), s);
  n.place := btrim(coalesce(p_job ->> 'place', ''));
  n.note := coalesce(p_job ->> 'note', '');
  e := case when e is not null then e
    when p_req is null or n.color not between 0 and 5 or greatest(n.start_min, n.end_min) > 1439 then 'ข้อมูลงานไม่ถูกต้อง'
    when n.title = '' then 'ใส่ชื่องานก่อน'
    when greatest(char_length(n.title), char_length(n.place)) > 200 then 'ชื่องาน/สถานที่ยาวเกิน 200 ตัวอักษร'
    when char_length(n.note) > 4000 then 'รายละเอียดยาวเกิน 4,000 ตัวอักษร'
    when n.start_min is null and n.end_min is not null then 'ใส่เวลาเริ่มก่อนเวลาเลิก'
    when n.end_min = n.start_min then 'เวลาเริ่มกับเลิกต้องไม่เท่ากัน'
    when v_all then null
    when coalesce(cardinality(p_days), 0) not between 1 and 62 then 'เลือกได้ครั้งละ 1-62 วัน'
    when exists (select 1 from unnest(p_days) d where (d between '2000-01-01' and '2100-12-31') is not true) then 'วันที่ไม่ถูกต้อง'
  end;
  if e is not null then raise exception '%', e; end if;
  if v_id is not null then
    j := agd__get(v, v_id);
    o := j.owner;
  end if;
  b := jsonb_populate_record(j, p_job -> 'was');
  n.day := case when not v_all then p_days[1] end;
  -- field changed elsewhere since the sheet opened: overwrite nothing
  if exists (select 1 from (values (n.title, b.title, j.title), (n.note, b.note, j.note), (n.place, b.place, j.place), (n.day::text, b.day::text, j.day::text),
      (concat(n.start_min, '-', n.end_min), concat(b.start_min, '-', b.end_min), concat(j.start_min, '-', j.end_min))) x(n, b, j)
      where x.n <> x.b and rtrim(x.j, s) not in (rtrim(x.n, s), rtrim(x.b, s))) then
    raise exception 'งานนี้เพิ่งถูกแก้จากอีกเครื่อง คัดลอกที่พิมพ์ไว้ แล้วเปิดใหม่';
  end if;
  v_t := (n.start_min, n.end_min) is distinct from (b.start_min, b.end_min);
  if not v_all then
    v_add := array(select distinct d from unnest(p_days) d where (v_id is null or d <> p_days[1])
      and not exists (select 1 from agd_jobs x where x.owner = o and (x.req_id = p_req and x.req_day = d
        or x.group_id = j.group_id and x.day = d and x.id <> v_id and x.deleted_at is null)));
  end if;
  n.group_id := coalesce(j.group_id, case when cardinality(v_add) + (v_id is not null)::int > 1 then gen_random_uuid() end);
  delete from agd_jobs where owner = o and deleted_at < now() - interval '30 days';
  update agd_jobs x
     set day = coalesce(nullif(n.day, b.day), x.day), group_id = n.group_id, updated_at = now(),
         start_min = case when v_t then n.start_min else x.start_min end, end_min = case when v_t then n.end_min else x.end_min end,
         title = coalesce(nullif(n.title, b.title), x.title), note = coalesce(nullif(n.note, b.note), x.note),
         place = coalesce(nullif(n.place, b.place), x.place), color = coalesce(nullif(n.color, b.color), x.color)
   where x.owner = o and x.deleted_at is null and (x.id = v_id or (v_all and x.group_id = j.group_id));
  if v_id is not null then n := agd__get(v, v_id); end if;
  insert into agd_jobs (owner, day, start_min, end_min, title, note, place, color, group_id, req_id, req_day)
  select o, d, n.start_min, n.end_min, n.title, n.note, n.place, n.color, n.group_id, p_req, d from unnest(v_add) d;
  if found then perform agd__cap(o); end if;
  return agd__pick(v, array(select x.id from agd_jobs x
    where x.owner = o and (x.id = v_id or x.req_id = p_req or (v_all and x.group_id = j.group_id))));
end $$;

create or replace function public.agd_restore(p_ids uuid[], p_token text default null) returns jsonb language plpgsql as $$
declare
  v uuid := agd__owner(p_token, true);
  t uuid[] := agd__team(v);
begin
  update agd_jobs set deleted_at = null, updated_at = now()
   where owner = any (t) and id = any (p_ids) and deleted_at is not null;
  if found then perform agd__cap(x) from unnest(t) x; end if;
  return agd__pick(v, p_ids);
end $$;

-- choices = who can be added (admin only)
create or replace function public.agd_team_get() returns jsonb language plpgsql as $$
declare
  v uuid := agd__owner(null, false);
  t uuid[] := agd__team(v);
begin
  return jsonb_build_object('admin', is_admin(),
    'members', case when cardinality(t) > 1 then to_jsonb(array(select jsonb_build_object('id', m.user_id, 'name', agd__name(m.user_id), 'me', m.user_id = v)
      from agd_team m where m.user_id = any (t) order by m.user_id <> v, m.added_at, m.user_id)) else '[]' end,
    'choices', case when is_admin() then to_jsonb(array(select jsonb_build_object('id', u.id, 'name', agd__name(u.id), 'login', split_part(a.email, '@', 1))
      from user_profiles u join auth.users a on a.id = u.id
      where u.id <> all (t) and (u.role = 'admin' or u.permissions -> 'agenda' = 'true')
        and not exists (select 1 from agd_team x where x.user_id = u.id)
      order by agd__name(u.id), u.id)) else '[]' end);
end $$;

create or replace function public.agd_team_add(p_user uuid) returns void language plpgsql as $$
declare v uuid := agd__owner(null, false);
begin
  if not is_admin() then raise exception 'เฉพาะแอดมินเพิ่มคนได้' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('agd_team', 0));
  if p_user is null or p_user = any (agd__team(v)) then raise exception 'คนนี้ใช้ตารางร่วมอยู่แล้ว'; end if;
  if not exists (select 1 from user_profiles u where u.id = p_user and (u.role = 'admin' or u.permissions -> 'agenda' = 'true')) then
    raise exception 'คนนี้ยังไม่มีสิทธิ์ "ตารางงานประจำตัว" ให้ติ๊กที่เมนูจัดการผู้ใช้ก่อน';
  end if;
  if exists (select 1 from agd_team t where t.user_id = p_user) then raise exception 'คนนี้ใช้ตารางร่วมกับคนอื่นอยู่'; end if;
  if cardinality(agd__team(v)) >= 10 then raise exception 'ใช้ร่วมกันได้ไม่เกิน 10 คน'; end if;
  insert into agd_team (user_id, team) values (v, gen_random_uuid()) on conflict do nothing;
  insert into agd_team (user_id, team) select p_user, t.team from agd_team t where t.user_id = v;
end $$;

-- leave / removed by a team admin ; one left = no team
create or replace function public.agd_team_off(p_user uuid) returns boolean language plpgsql as $$
declare
  v uuid := agd__owner(null, false);
  g uuid;
begin
  if p_user is distinct from v and not is_admin() then raise exception 'เฉพาะแอดมินเอาคนอื่นออกได้' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('agd_team', 0));
  delete from agd_team where user_id = p_user and p_user = any (agd__team(v)) returning team into g;
  if g is null then return false; end if;
  delete from agd_team t where t.team = g and (select count(*) from agd_team x where x.team = g) = 1;
  return true;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'agd\_%' loop
    execute format('alter function %1$s security definer set search_path = public;
      revoke all on function %1$s from public, anon, authenticated, service_role', f);
    if f::text !~ 'agd__' then execute format('grant execute on function %s to authenticated, service_role', f); end if;
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';

-- ตรวจผล
with f as (
  select p.proname like 'agd\_\_%' as h, p.prosrc, array(select has_function_privilege(r, p.oid, 'EXECUTE')
           from unnest(array['anon', 'authenticated', 'service_role']) r)::text as g
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'agd\_%' and p.prosecdef)
select n as "ลำดับ", i as "รายการ", case when ok then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end as "ผล" from (
  select 1 as n, 'ตารางกลุ่ม เปิด RLS และอ่าน/เขียนตรงไม่ได้' as i, (select relrowsecurity from pg_class where oid = 'public.agd_team'::regclass)
      and not bool_or(has_table_privilege(r, 'public.agd_team', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')) as ok from unnest(array['anon', 'authenticated']) r
  union all select 2, 'ฟังก์ชัน 13 ตัว คนนอกเรียกไม่ได้', count(*) = 13 and bool_and(g = '{f,t,t}') from f where not h
  union all select 3, 'ตัวช่วยภายใน 7 ตัว เรียกตรงไม่ได้', count(*) = 7 and bool_and(g = '{f,f,f}') from f where h
  union all select 4, 'เห็นและแก้งานร่วมกันในกลุ่ม', count(*) >= 12 from f where prosrc ~ 'agd__?team|o := j.owner') x
order by 1;
