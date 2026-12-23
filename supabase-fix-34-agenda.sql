-- supabase-fix-34-agenda.sql : ร้านที่ 5 "ตารางงานของฉัน" (23/12/2569)
-- สร้างเฉพาะของใหม่ agd_* ไม่แตะข้อมูลเดิม ; รันซ้ำได้ ; ทุกแถวของผลต้องขึ้น "ถูกต้อง"
begin;

do $$ begin
  if num_nulls(to_regclass('public.user_profiles'), to_regprocedure('public.has_perm(text)'),
     to_regprocedure('public.pos_bkk_today()')) > 0 then
    raise exception 'ต้องรัน supabase-fix-01 ถึง 04 ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end $$;

-- req_id + req_day = กันเพิ่มซ้ำ
create table if not exists public.agd_jobs (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  day date not null check (day between '2000-01-01' and '2100-12-31'),
  start_min smallint check (start_min between 0 and 1439),
  end_min smallint check (end_min between 0 and 1439),
  title text not null check (char_length(title) between 1 and 200),
  note text not null default '' check (char_length(note) <= 4000),
  place text not null default '' check (char_length(place) <= 200),
  color smallint not null default 0 check (color between 0 and 5),
  done_at timestamptz,
  group_id uuid,
  req_id uuid not null,
  req_day date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (end_min is null or (start_min is not null and end_min <> start_min)),
  unique (owner, req_id, req_day)
);
create index if not exists agd_jobs_day on public.agd_jobs (owner, day) where deleted_at is null;
create index if not exists agd_jobs_group on public.agd_jobs (group_id) where group_id is not null;

-- device/widget tokens (sha256 only)
create table if not exists public.agd_links (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('device', 'widget')),
  label text not null default '',
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

alter table public.agd_jobs enable row level security;
alter table public.agd_links enable row level security;
revoke all on public.agd_jobs, public.agd_links from public, anon, authenticated;
grant all on public.agd_jobs, public.agd_links to service_role;

-- agd__* = internal ; security definer + grants: end of file ; p_write = one writer per owner
create or replace function public.agd__owner(p_token text, p_write boolean) returns uuid language plpgsql as $$
declare
  v uuid := auth.uid();
  h bytea := sha256(convert_to(p_token, 'UTF8'));
  v_ok boolean;
begin
  if p_token is null then
    v_ok := v is not null and has_perm('agenda');
  else
    select l.owner into v from public.agd_links l
     where auth.role() = 'service_role' and l.token_hash = h and l.revoked_at is null;
    if v is null then
      raise exception 'การเชื่อมนี้ใช้ไม่ได้แล้ว เข้าสู่ระบบใหม่' using errcode = '28000';
    end if;
    select u.role = 'admin' or u.permissions -> 'agenda' = 'true' into v_ok from public.user_profiles u where u.id = v;
  end if;
  if v_ok is not true then
    raise exception 'ไม่มีสิทธิ์ใช้ตารางงาน' using errcode = '42501';
  end if;
  update public.agd_links l set last_used_at = now()
   where l.token_hash = h and (l.last_used_at > now() - interval '1 hour') is not true;
  if p_write then perform pg_advisory_xact_lock(hashtextextended('agd:' || v, 0)); end if;
  return v;
end $$;

create or replace function public.agd__json(j public.agd_jobs) returns jsonb language sql stable as $$
  select jsonb_build_object('id', j.id, 'day', j.day,
    'start', to_char(make_interval(mins => j.start_min), 'HH24:MI'),
    'end', to_char(make_interval(mins => j.end_min), 'HH24:MI'),
    'title', j.title, 'note', j.note, 'place', j.place, 'color', j.color,
    'done', j.done_at is not null, 'group', j.group_id, 'updated_at', j.updated_at,
    'group_size', case when j.group_id is null then 1 else (select count(*) from public.agd_jobs x
      where x.owner = j.owner and x.group_id = j.group_id and x.deleted_at is null) end)
$$;

create or replace function public.agd__pick(p_owner uuid, p_ids uuid[]) returns jsonb language sql stable as $$
  select to_jsonb(array(select agd__json(j) from public.agd_jobs j
    where j.owner = p_owner and j.id = any (p_ids) and j.deleted_at is null
    order by j.day, j.start_min nulls first, j.title, j.id))
$$;

create or replace function public.agd__get(p_owner uuid, p_id uuid) returns public.agd_jobs language plpgsql as $$
declare j public.agd_jobs;
begin
  select * into j from public.agd_jobs x where x.id = p_id and x.owner = p_owner and x.deleted_at is null;
  if not found then raise exception 'ไม่พบงานนี้ (อาจถูกลบไปแล้ว)'; end if;
  return j;
end $$;

create or replace function public.agd__cap(p_owner uuid) returns void language plpgsql as $$
begin
  if (select count(*) from public.agd_jobs x where x.owner = p_owner and x.deleted_at is null) > 20000 then
    raise exception 'เก็บได้ไม่เกิน 20,000 งาน ลบงานเก่าก่อน';
  end if;
end $$;

create or replace function public.agd_list(p_from date, p_to date, p_token text default null) returns jsonb language plpgsql as $$
declare v uuid := agd__owner(p_token, false);
begin
  if (isfinite(p_from) and isfinite(p_to) and p_to - p_from between 0 and 100) is not true then
    raise exception 'ช่วงวันที่ไม่ถูกต้อง (ไม่เกิน 100 วัน)';
  end if;
  return agd__pick(v, array(select x.id from public.agd_jobs x
    where x.owner = v and x.day between p_from and p_to and x.deleted_at is null));
end $$;

create or replace function public.agd_search(p_q text, p_token text default null) returns jsonb language plpgsql as $$
declare
  v uuid := agd__owner(p_token, false);
  t date := pos_bkk_today();
  q text := lower(btrim(left(p_q, 200)));
begin
  return to_jsonb(array(select agd__json(j) from public.agd_jobs j
    where j.owner = v and j.deleted_at is null and q <> ''
      and strpos(lower(concat_ws(chr(10), j.title, j.place, j.note)), q) > 0
    order by j.day < t, abs(j.day - t), j.start_min nulls first, j.title, j.id limit 100));
end $$;

create or replace function public.agd_save(p_req uuid, p_job jsonb, p_days date[], p_token text default null) returns jsonb language plpgsql as $$
declare
  v uuid := agd__owner(p_token, true);
  n public.agd_jobs;
  j public.agd_jobs;
  b public.agd_jobs; -- before edit (as shown): write only changed fields
  v_t boolean;
  v_id uuid;
  v_all boolean;
  v_add date[] := '{}';
  e text;
begin
  begin
    v_id := nullif(p_job ->> 'id', '')::uuid;
    n.color := coalesce(p_job ->> 'color', '0')::smallint;
    n.start_min := extract(epoch from nullif(p_job ->> 'start', '')::time) / 60;
    n.end_min := extract(epoch from nullif(p_job ->> 'end', '')::time) / 60;
  exception when data_exception then e := 'ข้อมูลหรือเวลาของงานไม่ถูกต้อง'; end;
  v_all := v_id is not null and p_job @> '{"scope": "group"}';
  n.title := btrim(coalesce(p_job ->> 'title', ''), E' \t\r\n');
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
  if v_id is not null then j := agd__get(v, v_id); end if;
  b := jsonb_populate_record(j, p_job -> 'was');
  v_t := (n.start_min, n.end_min) is distinct from (b.start_min, b.end_min);
  if not v_all then
    v_add := array(select distinct d from unnest(p_days) d where (v_id is null or d <> p_days[1])
      and not exists (select 1 from public.agd_jobs x where x.owner = v and (x.req_id = p_req and x.req_day = d
        or x.group_id = j.group_id and x.day = d and x.id <> v_id and x.deleted_at is null)));
  end if;
  n.group_id := coalesce(j.group_id, case when cardinality(v_add) + (v_id is not null)::int > 1 then gen_random_uuid() end);
  delete from public.agd_jobs where owner = v and deleted_at < now() - interval '30 days';
  update public.agd_jobs x
     set day = case when v_all then x.day else p_days[1] end, group_id = n.group_id, updated_at = now(),
         start_min = case when v_t then n.start_min else x.start_min end, end_min = case when v_t then n.end_min else x.end_min end,
         title = coalesce(nullif(n.title, b.title), x.title), note = coalesce(nullif(n.note, b.note), x.note),
         place = coalesce(nullif(n.place, b.place), x.place), color = coalesce(nullif(n.color, b.color), x.color)
   where x.owner = v and x.deleted_at is null and (x.id = v_id or (v_all and x.group_id = j.group_id));
  if v_id is not null then n := agd__get(v, v_id); end if;
  insert into public.agd_jobs (owner, day, start_min, end_min, title, note, place, color, group_id, req_id, req_day)
  select v, d, n.start_min, n.end_min, n.title, n.note, n.place, n.color, n.group_id, p_req, d from unnest(v_add) d;
  if found then perform agd__cap(v); end if;
  return agd__pick(v, array(select x.id from public.agd_jobs x
    where x.owner = v and (x.id = v_id or x.req_id = p_req or (v_all and x.group_id = j.group_id))));
end $$;

create or replace function public.agd_done(p_id uuid, p_done boolean, p_token text default null) returns jsonb language plpgsql as $$
declare j public.agd_jobs := agd__get(agd__owner(p_token, true), p_id);
begin
  update public.agd_jobs x set done_at = case when p_done then coalesce(x.done_at, now()) end, updated_at = now()
   where x.id = j.id returning * into j;
  return agd__json(j);
end $$;

create or replace function public.agd_delete(p_id uuid, p_scope text, p_token text default null) returns jsonb language plpgsql as $$
declare
  j public.agd_jobs := agd__get(agd__owner(p_token, true), p_id);
  r jsonb;
begin
  with u as (update public.agd_jobs x set deleted_at = now()
    where x.owner = j.owner and x.deleted_at is null and (x.id = j.id or (p_scope = 'group' and x.group_id = j.group_id))
    returning x.id) select jsonb_agg(u.id) into r from u;
  return r;
end $$;

create or replace function public.agd_restore(p_ids uuid[], p_token text default null) returns jsonb language plpgsql as $$
declare v uuid := agd__owner(p_token, true);
begin
  update public.agd_jobs set deleted_at = null, updated_at = now()
   where owner = v and id = any (p_ids) and deleted_at is not null;
  if found then perform agd__cap(v); end if;
  return agd__pick(v, p_ids);
end $$;

create or replace function public.agd_link_new(p_kind text, p_label text) returns text language plpgsql as $$
declare
  v uuid := agd__owner(null, true);
  t text := left(p_kind, 1) || '_' || replace(gen_random_uuid()::text || gen_random_uuid(), '-', '');
begin
  if (select count(*) from public.agd_links l where l.owner = v and l.revoked_at is null) >= 20 then
    raise exception 'เชื่อมไว้ครบ 20 แล้ว ยกเลิกอันที่ไม่ใช้ก่อน';
  end if;
  insert into public.agd_links (owner, kind, label, token_hash)
  values (v, p_kind, left(btrim(coalesce(p_label, '')), 80), sha256(convert_to(t, 'UTF8')));
  return t;
end $$;

create or replace function public.agd_links() returns jsonb language plpgsql as $$
declare v uuid := agd__owner(null, false);
begin
  return to_jsonb(array(select jsonb_build_object('id', l.id, 'kind', l.kind, 'label', l.label,
      'created_at', l.created_at, 'last_used_at', l.last_used_at)
    from public.agd_links l where l.owner = v and l.revoked_at is null order by l.created_at desc, l.id));
end $$;

create or replace function public.agd_link_off(p_id uuid) returns boolean language plpgsql as $$
declare v uuid := agd__owner(null, false);
begin
  update public.agd_links set revoked_at = now() where id = p_id and owner = v and revoked_at is null;
  return found;
end $$;

create or replace function public.agd_ping(p_token text default null) returns jsonb language plpgsql as $$
declare v uuid := agd__owner(p_token, false);
begin
  return jsonb_build_object('today', pos_bkk_today(),
    'name', (select nullif(btrim(u.full_name), '') from public.user_profiles u where u.id = v),
    'kind', case left(p_token, 1) when 'd' then 'device' when 'w' then 'widget' else 'user' end);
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
  select 1 as n, 'ตาราง 2 ตาราง เปิด RLS' as i, count(*) = 2 as ok from pg_class
   where oid in ('public.agd_jobs'::regclass, 'public.agd_links'::regclass) and relrowsecurity
  union all select 2, 'อ่าน/เขียนตารางตรงไม่ได้', not bool_or(has_table_privilege(r, 'public.agd_' || t, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
    from unnest(array['anon', 'authenticated']) r, unnest(array['jobs', 'links']) t
  union all select 3, 'ฟังก์ชัน 10 ตัว ผู้ใช้/เซิร์ฟเวอร์เรียกได้ คนนอกไม่ได้', count(*) = 10 and bool_and(g = '{f,t,t}') from f where not h
  union all select 4, 'ตัวช่วยภายในเรียกตรงไม่ได้', count(*) = 5 and bool_and(g = '{f,f,f}') from f where h
  union all select 5, 'โทเคนใช้ได้เฉพาะเซิร์ฟเวอร์', count(*) = 1 from f where h and prosrc like '%auth.role() = ''service_role''%') x
order by 1;
