-- supabase-fix-39-cars.sql : ร้านที่ 6 "เช่ารถ" ไฟล์ที่ 1 จาก 4 (26/12/2569) ; รันต่อด้วย fix-40, 41, 42
-- สร้างเฉพาะของใหม่ car_* ไม่แตะข้อมูลเดิม ; รันซ้ำได้ ; ทุกแถวของผลต้องขึ้น "ถูกต้อง"
begin;

do $$ begin
  if num_nulls(to_regclass('public.user_profiles'), to_regclass('storage.objects'), to_regprocedure('public.has_perm(text)'),
     to_regprocedure('public.pos_bkk_today()')) > 0 then
    raise exception 'ต้องรัน supabase-fix-01 ถึง 04 ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end $$;

do $$ begin
  if to_regtype('public.car_text') is null then
    create domain public.car_text as text not null default '' check (char_length(value) <= 4000);
    create domain public.car_money as numeric(12,2) check (value >= 0);
  end if;
end $$;

create or replace function public.car__lines(p jsonb) returns numeric language sql immutable as $$
  select coalesce(sum((x ->> 'amount')::numeric), 0) from jsonb_array_elements(p) x
$$;
create or replace function public.car__lines_ok(p jsonb) returns boolean language sql immutable as $$
  select case when jsonb_typeof(p) = 'array' then jsonb_array_length(p) <= 40 and not exists (
    select 1 from jsonb_array_elements(p) x where (jsonb_typeof(x -> 'amount') = 'number'
      and (x ->> 'amount')::numeric between 0 and 9999999 and btrim(x ->> 'name') <> '') is not true) else false end
$$;

create table if not exists public.car_settings (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 200000),
  updated_at timestamptz not null default now()
);
insert into public.car_settings default values on conflict do nothing;

create table if not exists public.car_cars (
  id uuid primary key,
  plate public.car_text,
  province public.car_text,
  brand public.car_text,
  model public.car_text,
  year smallint check (year between 1950 and 2100),
  color public.car_text,
  seats smallint not null default 5 check (seats between 1 and 60),
  fuel text not null default 'petrol' check (fuel in ('ev', 'petrol', 'diesel', 'hybrid', 'gas')),
  gear text not null default 'auto' check (gear in ('auto', 'manual')),
  vin public.car_text,
  engine_no public.car_text,
  engine_size public.car_text,
  features public.car_text,
  rates jsonb not null default '[]', -- [{min, price}] ราคาต่อวันตามจำนวนวัน
  deposit public.car_money not null default 0,
  km_per_day int check (km_per_day between 1 and 5000), -- ว่าง = ไม่จำกัด
  over_km_fee public.car_money not null default 0,
  late_fee_hour public.car_money not null default 0,
  photos text[] not null default '{}' check (cardinality(photos) <= 12),
  status text not null default 'ready' check (status in ('ready', 'repair', 'off')),
  odo int not null default 0 check (odo between 0 and 3000000),
  tax_due date, prb_due date, ins_due date,
  ins_company public.car_text,
  ins_policy public.car_text,
  ins_class public.car_text,
  deductible public.car_money not null default 0,
  service_day date,
  service_odo int check (service_odo between 0 and 3000000),
  note public.car_text,
  owner_name public.car_text,
  buy_day date,
  buy_price public.car_money,
  month_cost public.car_money,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists car_cars_plate on public.car_cars (replace(lower(plate), ' ', ''), province)
  where deleted_at is null and plate <> '';

create table if not exists public.car_customers (
  id uuid primary key,
  kind text not null default 'person' check (kind in ('person', 'company')),
  name public.car_text,
  id_no public.car_text,
  contact_name public.car_text,
  phone public.car_text,
  phone2 public.car_text,
  line public.car_text,
  email public.car_text,
  address public.car_text,
  license_no public.car_text,
  license_kind public.car_text,
  license_day date, license_exp date,
  sos_name public.car_text,
  sos_phone public.car_text,
  id_photo text, license_photo text,
  black boolean not null default false,
  black_reason public.car_text,
  note public.car_text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ช่วงที่รถไม่ว่าง (ซ่อม / ใช้เอง)
create table if not exists public.car_blocks (
  id uuid primary key,
  car_id uuid not null references public.car_cars (id),
  start_at timestamptz not null,
  end_at timestamptz not null,
  reason public.car_text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (end_at > start_at)
);
create index if not exists car_blocks_car on public.car_blocks (car_id, start_at) where deleted_at is null;

create table if not exists public.car_logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by_name text not null default '',
  booking_id uuid, car_id uuid, customer_id uuid,
  what text not null,
  data jsonb
);
create index if not exists car_logs_booking on public.car_logs (booking_id, id);

do $$ declare t text; begin
  foreach t in array array['settings', 'cars', 'customers', 'blocks', 'logs'] loop
    execute format('alter table public.car_%1$s enable row level security;
      revoke all on public.car_%1$s from public, anon, authenticated; grant all on public.car_%1$s to service_role', t);
  end loop;
end $$;

-- car_drive = พนักงานส่ง-รับรถ (เห็นเฉพาะเมนูส่ง-รับรถ)
create or replace function public.car_staff(p text default 'car') returns boolean language sql stable as $$
  select has_perm('car_manage') or (p <> 'car_manage' and has_perm('car')) or (p = 'car_drive' and has_perm(p))
$$;
create or replace function public.car_manager() returns boolean language sql stable as $$ select has_perm('car_manage') $$;
create or replace function public.car__need(p text default 'car') returns void language plpgsql as $$
begin
  if auth.uid() is null or not car_staff(p) then
    raise exception '%', case when p = 'car_manage' then 'ทำได้เฉพาะผู้จัดการร้านเช่ารถ' else 'ไม่มีสิทธิ์ใช้ร้านเช่ารถ' end using errcode = '42501';
  end if;
end $$;
create or replace function public.car__me() returns text language sql stable as $$
  select coalesce((select coalesce(nullif(btrim(u.full_name), ''), split_part(a.email, '@', 1))
    from auth.users a left join public.user_profiles u on u.id = a.id where a.id = auth.uid()), '')
$$;
create or replace function public.car__log(p_booking uuid, p_car uuid, p_customer uuid, p_what text, p_data jsonb default null)
returns void language sql as $$
  insert into public.car_logs (by_name, booking_id, car_id, customer_id, what, data)
  values (car__me(), p_booking, p_car, p_customer, p_what, p_data)
$$;

-- แก้แถวตามคีย์ที่ส่งมา (เฉพาะคีย์ใน p_keys) แล้วคืนสิ่งที่เปลี่ยน {คีย์: [เดิม, ใหม่]}
create or replace function public.car__put(p_tbl text, p_id uuid, p jsonb, p_keys text[]) returns jsonb language plpgsql as $$
declare
  k text[] := array(select x from jsonb_object_keys(p) x where x = any (p_keys) order by x);
  a jsonb; b jsonb; c text; d text;
begin
  if cardinality(k) = 0 then return '{}'; end if;
  execute format('select to_jsonb(t) from public.%I t where t.id = $1', p_tbl) into a using p_id;
  execute format('update public.%1$I t set (%2$s) = (select %3$s from jsonb_populate_record(t, $1) r), updated_at = clock_timestamp()
    where t.id = $2 returning to_jsonb(t)', p_tbl, (select string_agg(format('%I', x), ', ') from unnest(k) x),
    (select string_agg(format('r.%I', x), ', ') from unnest(k) x)) into b using p, p_id;
  return (select coalesce(jsonb_object_agg(x, jsonb_build_array(a -> x, b -> x)), '{}') from unnest(k) x where a -> x is distinct from b -> x);
exception
  when unique_violation then raise exception 'ทะเบียนรถนี้มีในระบบแล้ว';
  when check_violation or not_null_violation or data_exception then
    get stacked diagnostics c = constraint_name, d = column_name;
    raise exception 'ข้อมูลบางช่องไม่ถูกต้องหรือยาวเกินไป (%)', coalesce(nullif(c, ''), nullif(d, ''), sqlerrm);
end $$;

create or replace function public.car__car(c public.car_cars) returns jsonb language sql stable as $$
  select to_jsonb(c) - 'deleted_at' - case when car_manager() then '{}'::text[] else array['owner_name', 'buy_day', 'buy_price', 'month_cost'] end
$$;

create or replace function public.car_boot() returns jsonb language plpgsql stable as $$
begin
  perform car__need('car_drive');
  return jsonb_build_object('now', now(), 'today', pos_bkk_today(), 'manager', car_manager(), 'me', car__me(),
    'settings', (select data from public.car_settings),
    'cars', to_jsonb(array(select car__car(c) from public.car_cars c where c.deleted_at is null order by c.status = 'off', c.sort, c.created_at)));
end $$;

create or replace function public.car_brand() returns jsonb language plpgsql stable as $$
begin
  perform car__need('car_drive');
  return (select jsonb_build_object('shop_name', data ->> 'shop_name', 'logo_path', data ->> 'logo_path') from public.car_settings);
end $$;

create or replace function public.car_save_settings(p jsonb) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform car__need('car_manage');
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'ข้อมูลตั้งค่าไม่ถูกต้อง'; end if;
  update public.car_settings set data = jsonb_strip_nulls(data || p), updated_at = now() returning data into r;
  perform car__log(null, null, null, 'แก้การตั้งค่าร้าน', to_jsonb(array(select jsonb_object_keys(p))));
  return r;
end $$;

create or replace function public.car_save_car(p_id uuid, p jsonb) returns jsonb language plpgsql as $$
declare c public.car_cars; d jsonb; v_new boolean;
begin
  perform car__need('car_manage');
  insert into public.car_cars (id, sort) values (p_id, (select coalesce(max(sort), 0) + 1 from public.car_cars)) on conflict do nothing;
  v_new := found;
  d := car__put('car_cars', p_id, p, array['plate', 'province', 'brand', 'model', 'year', 'color', 'seats', 'fuel', 'gear', 'vin', 'engine_no', 'engine_size',
    'features', 'rates', 'deposit', 'km_per_day', 'over_km_fee', 'late_fee_hour', 'photos', 'status', 'odo', 'tax_due', 'prb_due', 'ins_due',
    'ins_company', 'ins_policy', 'ins_class', 'deductible', 'service_day', 'service_odo', 'note', 'owner_name', 'buy_day', 'buy_price', 'month_cost', 'sort']);
  select * into c from public.car_cars where id = p_id;
  if c.deleted_at is not null then raise exception 'รถคันนี้ถูกลบไปแล้ว'; end if;
  if btrim(c.brand || c.model) = '' then raise exception 'ใส่ยี่ห้อหรือรุ่นรถก่อน'; end if;
  if (jsonb_typeof(c.rates) = 'array' and jsonb_array_length(c.rates) <= 12 and not exists (select 1
      from jsonb_array_elements(c.rates) with ordinality x(r, n) where ((r ->> 'min')::int >= 1 and (r ->> 'price')::numeric between 1 and 999999
        and (n > 1 or (r ->> 'min')::int = 1) and (n = 1 or (r ->> 'min')::int > (c.rates -> (n - 2)::int ->> 'min')::int)) is not true)) is not true then
    raise exception 'ตารางราคาไม่ถูกต้อง (เริ่มที่ 1 วัน และจำนวนวันต้องเรียงจากน้อยไปมาก)';
  end if;
  if d <> '{}' then perform car__log(null, p_id, null, case when v_new then 'เพิ่มรถ' else 'แก้ข้อมูลรถ' end, d); end if;
  return car__car(c);
end $$;

create or replace function public.car_save_customer(p_id uuid, p jsonb) returns jsonb language plpgsql as $$
declare c public.car_customers; d jsonb; v_new boolean;
begin
  perform car__need();
  insert into public.car_customers (id) values (p_id) on conflict do nothing;
  v_new := found;
  d := car__put('car_customers', p_id, p, array['kind', 'name', 'id_no', 'contact_name', 'phone', 'phone2', 'line', 'email', 'address', 'license_no',
    'license_kind', 'license_day', 'license_exp', 'sos_name', 'sos_phone', 'id_photo', 'license_photo', 'note', 'black', 'black_reason']);
  select * into c from public.car_customers where id = p_id;
  if c.deleted_at is not null then raise exception 'ลูกค้าคนนี้ถูกลบไปแล้ว'; end if;
  if btrim(c.name) = '' then raise exception 'ใส่ชื่อลูกค้าก่อน'; end if;
  if d ?| array['black', 'black_reason'] then perform car__need('car_manage'); end if;
  if d <> '{}' then perform car__log(null, null, p_id, case when v_new then 'เพิ่มลูกค้า' else 'แก้ข้อมูลลูกค้า' end,
    d - array['id_no', 'address', 'license_no', 'id_photo', 'license_photo']); end if;
  return to_jsonb(c) - 'deleted_at';
end $$;

create or replace function public.car__grants() returns void language plpgsql as $$
declare f regprocedure; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'car\_%' loop
    execute format('alter function %1$s security definer set search_path = public; revoke all on function %1$s from public, anon, authenticated, service_role', f);
    if f::text !~ 'car__' then execute format('grant execute on function %s to authenticated, service_role', f); end if;
  end loop;
end $$;

create or replace function public.car__check(p_tables text[], p_fns int) returns table ("ลำดับ" int, "รายการ" text, "ผล" text) language sql stable as $$
  select n, i, case when ok then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end from (
    select 1 as n, 'ตาราง ' || cardinality(p_tables) || ' ตาราง อ่าน/เขียนตรงไม่ได้' as i, bool_and(c.relrowsecurity and not has_table_privilege('anon', c.oid, 'SELECT')
        and not has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE')) and count(*) = cardinality(p_tables) as ok
      from pg_class c where c.oid in (select to_regclass('public.car_' || t) from unnest(p_tables) t)
    union all select 2, 'ฟังก์ชัน: พนักงานเรียกได้ คนนอกไม่ได้', count(*) filter (where p.proname not like 'car\_\_%') >= p_fns
        and bool_and(p.prosecdef and not has_function_privilege('anon', p.oid, 'EXECUTE') and has_function_privilege('authenticated', p.oid, 'EXECUTE') = (p.proname not like 'car\_\_%'))
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'car\_%'
    union all select 3, 'ที่เก็บรูป 2 ที่ (รูปบัตร/สลิปเป็นส่วนตัว)', count(*) = 2 and count(*) filter (where public) = 1
      from storage.buckets where id in ('car-public', 'car-files') having 'contracts' = any (p_tables)) x order by 1
$$;
select public.car__grants();

commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select * from public.car__check(array['settings', 'cars', 'customers', 'blocks', 'logs'], 6);
