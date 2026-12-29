-- supabase-fix-44-cars-link.sql : ร้านเช่ารถ ลิงก์ลูกค้า ส่วนหลังร้าน: สร้าง/ปิดลิงก์ ดูตำแหน่งที่ลูกค้าแชร์ (29/12/2569)
-- รันหลัง fix-43 แล้วรัน fix-45 ต่อ ; รันซ้ำได้ ; สร้างของใหม่เท่านั้น ไม่แตะข้อมูลที่มีอยู่
begin;
do $$ begin
  if to_regprocedure('public.car_job_files()') is null then raise exception 'ต้องรัน supabase-fix-43-cars-driver.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)'; end if;
end $$;

-- ใบเช่าละ 1 ลิงก์ ; snap + shop = สัญญาที่ร้านเซ็นแล้ว รอลูกค้าเซ็น (เซ็นครบ = ย้ายไป car_contracts)
create table if not exists public.car_links (
  booking_id uuid primary key references public.car_bookings (id),
  token text not null unique check (token ~ '^[0-9a-f]{32}$'),
  snap jsonb, shop jsonb, terms text,
  made_by public.car_text,
  made_at timestamptz not null default now(),
  closed_at timestamptz,
  seen_at timestamptz, seen_n int not null default 0,
  tries int not null default 0, tries_at timestamptz,
  share_at timestamptz, share_off timestamptz, -- ลูกค้ากดยอมแชร์ตำแหน่ง / กดหยุด
  created_at timestamptz not null default now()
);
create table if not exists public.car_points (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.car_bookings (id),
  at timestamptz not null default clock_timestamp(),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  acc int not null default 0 check (acc between 0 and 100000)
);
create index if not exists car_points_booking on public.car_points (booking_id, id desc);

do $$ declare t text; begin
  foreach t in array array['links', 'points'] loop
    execute format('alter table public.car_%1$s enable row level security;
      revoke all on public.car_%1$s from public, anon, authenticated; grant all on public.car_%1$s to service_role', t);
  end loop;
end $$;

-- ข้อมูลที่เปลี่ยนแล้วร้านต้องส่งสัญญาใหม่: เงื่อนไขชุดเดียวกับที่ car_save_booking ยกเลิก contract_ok + ข้อมูลลูกค้าที่พิมพ์ในสัญญา
create or replace function public.car__terms(b public.car_bookings) returns text language sql stable as $$
  select md5(jsonb_build_array(b.car_id, b.customer_id, extract(epoch from b.start_at), extract(epoch from b.end_at), b.days, b.day_price, b.discount, b.extras,
    b.deposit, b.km_per_day, b.over_km_fee, b.late_fee_hour, b.deductible, b.drivers,
    (select jsonb_build_array(c.kind, c.name, c.id_no, c.contact_name, c.address, c.license_no) from public.car_customers c where c.id = b.customer_id))::text)
$$;
create or replace function public.car__link_state(l public.car_links, b public.car_bookings) returns text language sql stable as $$
  select case when b.contract_ok then 'signed' when l.snap is null then 'none' when l.terms is distinct from car__terms(b) then 'stale' else 'wait' end
$$;
create or replace function public.car__tail(p text) returns text language sql immutable as $$
  select substring(regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') from '[0-9]{4}$')
$$;
-- แชร์ได้ตั้งแต่ 1 วันก่อนรับรถจนคืนรถ
create or replace function public.car__can_share(b public.car_bookings) returns boolean language sql stable as $$
  select b.status = 'out' or (b.status = 'booked' and now() between b.start_at - interval '1 day' and b.end_at)
$$;

-- จบเกิน 30 วัน (รวมใบที่จองไว้แล้วไม่มารับรถและไม่มีใครกดยกเลิก) = ลิงก์ปิดเอง ตำแหน่งและสัญญาที่ไม่ได้เซ็นถูกลบ
create or replace function public.car__link_over(b public.car_bookings) returns boolean language sql stable as $$
  select case when b.status in ('done', 'cancelled') then coalesce(b.in_at, b.updated_at) when b.status in ('hold', 'booked') then b.end_at end < now() - interval '30 days' is true
$$;
-- เรียกจากงานประจำวัน และทุกครั้งที่สร้างลิงก์
create or replace function public.mycar_sweep() returns int language plpgsql as $$
declare n int;
begin
  update public.car_links l set snap = null, shop = null from public.car_bookings b where b.id = l.booking_id and l.snap is not null
    and (b.contract_ok or car__link_over(b));
  delete from public.car_points p using public.car_bookings b where b.id = p.booking_id and car__link_over(b);
  get diagnostics n = row_count;
  return n;
end $$;

-- mycar_* = เรียกได้เฉพาะเซิร์ฟเวอร์ของแอป (service_role) ; mycar__* = ใช้ภายในเท่านั้น
create or replace function public.car__my_grants() returns void language plpgsql as $$
declare f regprocedure; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'mycar\_%' loop
    execute format('alter function %1$s security definer set search_path = public; revoke all on function %1$s from public, anon, authenticated, service_role', f);
    if f::text !~ 'mycar__' then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
end $$;
create or replace function public.car__my_ok(p_n int) returns text language sql stable as $$
  select case when count(*) >= p_n and bool_and(p.prosecdef and not has_function_privilege('anon', p.oid, 'EXECUTE') and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
      and has_function_privilege('service_role', p.oid, 'EXECUTE') = (p.proname not like 'mycar\_\_%')) then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'mycar\_%'
$$;

-- ลบเลขบัตรลูกค้า (car_wipe_customer) = ลบออกจากสัญญาที่ค้างรอเซ็นด้วย ; แก้เบอร์โทร = ลูกค้าที่ใส่เบอร์ผิดจนถูกพักลองใหม่ได้ทันที
create or replace function public.car__link_cus() returns trigger language plpgsql as $$
begin
  if old.id_no <> '' and new.id_no = '' then
    update public.car_links l set snap = null, shop = null from public.car_bookings b where b.id = l.booking_id and b.customer_id = new.id and l.snap is not null;
  end if;
  if (old.phone, old.phone2) is distinct from (new.phone, new.phone2) then
    update public.car_links l set tries = 0 from public.car_bookings b where b.id = l.booking_id and b.customer_id = new.id and l.tries > 0;
  end if;
  return null;
end $$;
drop trigger if exists car_link_cus on public.car_customers;
create trigger car_link_cus after update of id_no, phone, phone2 on public.car_customers for each row execute function public.car__link_cus();

-- ส่งรถ: กติกาคืนช้าและค่าพลังงานที่ใช้คิดเงิน = ตามสัญญาที่ลูกค้าเซ็น (ร้านอาจแก้ตั้งค่าหลังเซ็น) ; สัญญาแบบเดิมไม่มี terms = เหมือนเดิม
create or replace function public.car__rule_keep() returns trigger language plpgsql as $$
declare t jsonb := (select x.snap -> 'terms' from public.car_contracts x where x.booking_id = new.id order by x.no desc limit 1);
begin
  if jsonb_typeof(t -> 'grace_hours') = 'number' and jsonb_typeof(t -> 'late_day_after') = 'number' and jsonb_typeof(t -> 'energy_fee') = 'number' then
    new.out_info := new.out_info || jsonb_build_object('rule', jsonb_build_object('grace_hours', t -> 'grace_hours', 'late_day_after', t -> 'late_day_after', 'energy_fee', t -> 'energy_fee'));
  end if;
  return new;
end $$;
drop trigger if exists car_rule_keep on public.car_bookings;
create trigger car_rule_keep before update of out_info on public.car_bookings for each row when (new.contract_ok and old.out_info is null and new.out_info is not null) execute function public.car__rule_keep();

-- ===== หลังร้าน =====
create or replace function public.car_link(p_id uuid) returns jsonb language plpgsql stable as $$
begin
  perform car__need();
  return (select jsonb_build_object('token', l.token, 'open', l.closed_at is null, 'state', car__link_state(l, b), 'made_by', l.made_by, 'made_at', l.made_at,
      'seen_at', l.seen_at, 'seen_n', l.seen_n, 'locked', l.tries >= 8 and l.tries_at > now() - interval '1 hour', 'can_share', car__can_share(b), 'over', car__link_over(b),
      'share_at', l.share_at, 'share_off', l.share_off, 'ready', to_regprocedure('public.mycar_stop(text)') is not null,
      'points', to_jsonb(array(select jsonb_build_object('at', p.at, 'lat', p.lat, 'lng', p.lng, 'acc', p.acc) from public.car_points p where p.booking_id = b.id order by p.id desc limit 50)))
    from public.car_links l join public.car_bookings b on b.id = l.booking_id where l.booking_id = p_id);
end $$;

-- สร้างลิงก์ หรือส่งสัญญาชุดใหม่เข้าลิงก์เดิม ; p_snap = สัญญาทั้งฉบับ, p_shop = {name, sign, cus_at} ลายเซ็นฝั่งร้าน + updated_at ของลูกค้าที่หน้าจอเห็น (เซ็นสัญญาแล้ว = ไม่ต้องส่ง)
create or replace function public.car_link_make(p_id uuid, p_snap jsonb, p_shop jsonb, p_seen timestamptz) returns jsonb language plpgsql as $$
declare b public.car_bookings;
begin
  perform car__lock();
  select * into b from public.car_bookings where id = p_id;
  if b.status is null or b.status not in ('hold', 'booked', 'out') then raise exception 'ใบเช่านี้จบแล้ว สร้างลิงก์ไม่ได้'; end if;
  if p_seen is distinct from b.updated_at then raise exception 'ข้อมูลใบเช่าเปลี่ยนไปแล้ว โหลดหน้าใหม่แล้วสร้างลิงก์อีกครั้ง' using errcode = 'CR409'; end if;
  if not exists (select 1 from public.car_customers c where c.id = b.customer_id and coalesce(car__tail(c.phone), car__tail(c.phone2)) is not null) then
    raise exception 'ใส่เบอร์โทรลูกค้าก่อน ลูกค้าต้องใช้เบอร์ 4 ตัวท้ายยืนยันตัวตนตอนเซ็น';
  end if;
  if not b.contract_ok and (jsonb_typeof(p_snap) = 'object' and pg_column_size(p_snap) < 300000 and btrim(p_shop ->> 'name') <> ''
      and length(p_shop ->> 'sign') between 21 and 100000) is not true then raise exception 'เซ็นชื่อฝั่งร้านก่อนสร้างลิงก์'; end if;
  if not b.contract_ok and (p_shop ->> 'cus_at')::timestamptz is distinct from (select c.updated_at from public.car_customers c where c.id = b.customer_id) then
    raise exception 'ข้อมูลลูกค้าเปลี่ยนไปแล้ว ตรวจแล้วกดอีกครั้ง' using errcode = 'CR409';
  end if;
  insert into public.car_links (booking_id, token) values (p_id, replace(gen_random_uuid()::text, '-', '')) on conflict do nothing;
  update public.car_links set token = case when closed_at is null then token else replace(gen_random_uuid()::text, '-', '') end, closed_at = null, tries = 0,
    seen_at = case when closed_at is null then seen_at end, seen_n = case when closed_at is null then seen_n else 0 end,
    snap = case when not b.contract_ok then p_snap end, terms = car__terms(b),
    shop = case when not b.contract_ok then jsonb_build_object('name', left(btrim(p_shop ->> 'name'), 120), 'sign', p_shop ->> 'sign') end,
    made_by = car__me(), made_at = clock_timestamp() where booking_id = p_id;
  perform car__log(p_id, b.car_id, b.customer_id, case when b.contract_ok then 'สร้างลิงก์ให้ลูกค้า' else 'ส่งสัญญาเข้าลิงก์ให้ลูกค้าเซ็น' end);
  perform mycar_sweep();
  return car_link(p_id);
end $$;

-- close = ปิดลิงก์ ; new = เปลี่ยนที่อยู่ลิงก์ (อันเก่าใช้ไม่ได้) ; forget = ลบตำแหน่งทั้งหมดของใบนี้
create or replace function public.car_link_set(p_id uuid, p_what text) returns jsonb language plpgsql as $$
begin
  perform car__lock();
  if p_what = 'close' then update public.car_links set closed_at = now(), share_off = coalesce(share_off, now()) where booking_id = p_id and closed_at is null;
  elsif p_what = 'new' then update public.car_links set token = replace(gen_random_uuid()::text, '-', ''), closed_at = null, tries = 0, seen_at = null, seen_n = 0, share_off = coalesce(share_off, now()) where booking_id = p_id;
  elsif p_what = 'forget' then delete from public.car_points where booking_id = p_id;
  else raise exception 'คำสั่งไม่ถูกต้อง'; end if;
  if found then perform car__log(p_id, null, null, case p_what when 'close' then 'ปิดลิงก์ลูกค้า' when 'new' then 'เปลี่ยนลิงก์ลูกค้าใหม่' else 'ลบตำแหน่งของลูกค้า' end); end if;
  return car_link(p_id);
end $$;

-- ตำแหน่งล่าสุดของทุกใบที่ยังไม่จบ
create or replace function public.car_where() returns jsonb language plpgsql stable as $$
begin
  perform car__need();
  return to_jsonb(array(select jsonb_build_object('id', b.id, 'code', b.code, 'car_id', b.car_id, 'name', c.name, 'status', b.status, 'end_at', b.end_at, 'on', l.share_off is null and l.closed_at is null and car__can_share(b), 'at', p.at, 'lat', p.lat, 'lng', p.lng, 'acc', p.acc)
    from public.car_links l join public.car_bookings b on b.id = l.booking_id join public.car_customers c on c.id = b.customer_id
      cross join lateral (select * from public.car_points x where x.booking_id = b.id order by x.id desc limit 1) p
    where b.status in ('booked', 'out') order by p.at desc));
end $$;

select public.car__grants();
select public.car__my_grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select * from public.car__check(array['links', 'points'], 35)
union all select 4, 'งานลบตำแหน่งเก่า: เรียกได้เฉพาะเซิร์ฟเวอร์ของแอป', public.car__my_ok(1)
order by 1;
