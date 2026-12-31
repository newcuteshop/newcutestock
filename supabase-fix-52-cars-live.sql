-- supabase-fix-52-cars-live.sql : ร้านเช่ารถ ลิงก์ลูกค้าอัปเดตตามตอนส่ง-รับรถ เซ็นรับรถในลิงก์ แชร์ตำแหน่ง + ลิงก์ GPS ของรถ (31/12/2569)
-- รันหลัง fix-51 ; รันซ้ำได้ ; สร้างของใหม่เท่านั้น ไม่แก้และไม่ลบข้อมูลที่มีอยู่
begin;
do $$ begin
  if to_regprocedure('public.car__place_open(text,jsonb)') is null or to_regprocedure('public.mycar_stop(text)') is null then
    raise exception 'ต้องรันไฟล์ fix-39 ถึง fix-51 ให้ครบก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end $$;

-- ลิงก์ดู GPS ของรถ : ใครมีลิงก์ก็เห็นรถ จึงแยกจาก car_cars ที่คนส่งรถอ่านได้
create table if not exists public.car_gps (
  car_id uuid primary key references public.car_cars (id),
  url public.car_text,
  by_name public.car_text,
  updated_at timestamptz not null default now()
);
alter table public.car_gps enable row level security;
revoke all on public.car_gps from public, anon, authenticated;
grant all on public.car_gps to service_role;

create or replace function public.car_gps_read(p_car uuid) returns text language plpgsql stable as $$
begin
  perform car__need();
  return coalesce((select g.url from public.car_gps g where g.car_id = p_car), '');
end $$;

-- ว่าง = เอาลิงก์ออก ; ประวัติไม่เก็บตัวลิงก์
create or replace function public.car_gps_save(p_car uuid, p_url text) returns text language plpgsql as $$
declare v text := btrim(coalesce(p_url, '')); v_old text := car_gps_read(p_car);
begin
  perform car__lock('car_manage');
  if v <> '' and (length(v) > 1000 or v !~ '^https?://[^[:space:]/@]+(/[^[:space:]]*|[?#][^[:space:]]*)?$') then raise exception 'ลิงก์ GPS ไม่ถูกต้อง ต้องขึ้นต้นด้วย https:// และไม่มีรหัสผ่านในลิงก์'; end if;
  if not exists (select 1 from public.car_cars c where c.id = p_car and c.deleted_at is null) then raise exception 'ไม่พบรถคันนี้'; end if;
  if v = v_old then return v; end if;
  insert into public.car_gps (car_id, url, by_name) values (p_car, v, car__me())
    on conflict (car_id) do update set url = excluded.url, by_name = excluded.by_name, updated_at = now();
  perform car__log(null, p_car, null, case when v = '' then 'เอาลิงก์ GPS ของรถออก' when v_old = '' then 'ใส่ลิงก์ GPS ของรถ' else 'เปลี่ยนลิงก์ GPS ของรถ' end);
  return v;
end $$;

-- งานส่ง-รับรถที่กำลังทำ : view = ความคืบหน้าที่ลูกค้าเห็นในลิงก์, doc = ข้อความที่ให้ลูกค้าเซ็น (k = ชุดข้อมูลในเครื่องพนักงาน)
-- เซ็นแล้วเก็บ sign_doc ไว้คู่กันเป็นหลักฐาน ; doc เปลี่ยนชุด (k ไม่ตรง) = ต้องเซ็นใหม่
create table if not exists public.car_handovers (
  booking_id uuid not null references public.car_bookings (id),
  side text not null check (side in ('out', 'done')),
  view jsonb not null, doc jsonb,
  by_name public.car_text,
  at timestamptz not null default now(),
  open_at timestamptz, -- ลูกค้าเปิดหน้านี้ตามดูอยู่
  sign text, sign_doc jsonb, sign_name public.car_text, sign_at timestamptz, sign_online jsonb,
  primary key (booking_id, side)
);
alter table public.car_handovers enable row level security;
revoke all on public.car_handovers from public, anon, authenticated;
grant all on public.car_handovers to service_role;

create or replace function public.car__side(p_status text) returns text language sql immutable as $$
  select case when p_status in ('hold', 'booked') then 'out' when p_status = 'out' then 'done' end
$$;

-- ปิดงานหรือย้อนสถานะ = งานที่ค้างบนลิงก์จบ (ลายเซ็นยังเก็บไว้)
create or replace function public.car__hand_end() returns trigger language plpgsql as $$
begin
  if car__side(old.status) is distinct from car__side(new.status) then update public.car_handovers set at = '-infinity' where booking_id = new.id; end if;
  return null;
end $$;
drop trigger if exists car_hand_end on public.car_bookings;
create trigger car_hand_end after update of status on public.car_bookings for each row execute function public.car__hand_end();

-- เครื่องพนักงาน: p = {view, doc} ส่งความคืบหน้าขึ้นลิงก์ (null = ถามอย่างเดียว) ; คืนลายเซ็นจากลิงก์ สถานะสัญญา และตำแหน่งมาถึงหรือยัง
-- คนส่งรถรู้แค่ว่าตำแหน่งมาแล้ว ไม่เห็นพิกัด ; p_make = ยังไม่มีลิงก์ให้สร้าง (ไม่แตะสัญญา ลิงก์ที่ร้านปิดไว้ไม่เปิดให้เอง) ; p_got = เวลาของลายเซ็นที่เครื่องนี้มีแล้ว ; คืน k = ชุดที่ลูกค้าเห็นอยู่ (รู้ว่าเป็นของเครื่องไหน)
create or replace function public.car_handover(p_id uuid, p jsonb default null, p_make boolean default false, p_got text default null) returns jsonb language plpgsql as $$
declare b public.car_bookings; l public.car_links; k public.car_points; h public.car_handovers; v_open boolean; v_side text;
begin
  perform car__need('car_drive');
  select * into b from public.car_bookings where id = p_id;
  if not found or not car__sees(b) then raise exception 'ไม่พบใบเช่านี้ หรือไม่ใช่งานส่ง-รับรถช่วงนี้' using errcode = 'P0002'; end if;
  v_side := car__side(b.status);
  if p_make and v_side is not null then
    insert into public.car_links (booking_id, token, made_by) values (p_id, replace(gen_random_uuid()::text, '-', ''), car__me()) on conflict do nothing;
    if found then perform car__log(p_id, b.car_id, b.customer_id, 'สร้างลิงก์ให้ลูกค้า'); end if;
  end if;
  if p is not null and p ->> 'side' = v_side then
    if (jsonb_typeof(p -> 'view') = 'object' and jsonb_typeof(p -> 'doc') = 'object' and length(p #>> '{doc,k}') > 0 and pg_column_size(p) < 60000) is not true then raise exception 'ข้อมูลที่ส่งขึ้นลิงก์ลูกค้าไม่ถูกต้อง'; end if;
    insert into public.car_handovers (booking_id, side, view, doc, by_name) values (p_id, v_side, p -> 'view', p -> 'doc', car__me())
      on conflict (booking_id, side) do update set view = excluded.view, doc = excluded.doc, by_name = excluded.by_name, at = now();
  end if;
  select * into l from public.car_links where booking_id = p_id;
  select * into k from public.car_points where booking_id = p_id order by id desc limit 1;
  select * into h from public.car_handovers where booking_id = p_id and side = v_side;
  v_open := l.booking_id is not null and l.closed_at is null and not car__link_over(b) and b.status <> 'cancelled';
  return jsonb_build_object('now', clock_timestamp(), 'link', case when l.booking_id is null then 'none' when v_open then 'open' else 'off' end, 'token', case when v_open then l.token end,
      'contract', car__link_state(l, b), 'ver', b.updated_at, 'seen', h.open_at, 'k', case when h.at > now() - interval '3 hours' then h.doc ->> 'k' end,
      'can', car__can_share(b), 'on', v_open and car__can_share(b) and l.share_at is not null and l.share_off is null, 'at', k.at, 'acc', k.acc,
      'sign', case when h.sign is not null and h.sign_doc = h.doc then jsonb_build_object('k', h.doc ->> 'k', 'name', h.sign_name, 'at', h.sign_at,
        'path', case when to_jsonb(h.sign_at) #>> '{}' is distinct from p_got then h.sign end) end)
    || case when k.id is not null and car_staff() then jsonb_build_object('lat', k.lat, 'lng', k.lng) else '{}' end;
end $$;

-- หน้าลูกค้า: ความคืบหน้าตอนนี้ (ถามทุกไม่กี่วินาที จึงเล็กที่สุด) ; ver เปลี่ยน = โหลดทั้งหน้าใหม่ ; ใส่เบอร์แล้วจึงเห็นรายละเอียดและเซ็นได้
create or replace function public.mycar_live(p_token text, p_pin text default null, p_seen boolean default false) returns jsonb language plpgsql as $$
declare l public.car_links; b public.car_bookings; h public.car_handovers; v_pin text;
begin
  select * into l from public.car_links where token = p_token;
  select * into b from public.car_bookings where id = l.booking_id;
  if b.id is null or l.closed_at is not null or b.status = 'cancelled' or car__link_over(b) then return '{"state": "none"}'; end if;
  v_pin := mycar__pin(b.id, p_pin);
  select * into h from public.car_handovers where booking_id = b.id and side = car__side(b.status) and at > now() - interval '3 hours';
  if p_seen and h.side is not null and (h.open_at > now() - interval '10 seconds') is not true then
    update public.car_handovers set open_at = clock_timestamp() where booking_id = b.id and side = h.side;
  end if;
  return jsonb_build_object('state', 'ok', 'now', clock_timestamp(), 'pin', v_pin, 'ver', md5(concat_ws('|', b.updated_at, l.made_at)),
    'live', case when h.side is not null then jsonb_build_object('side', h.side, 'at', h.at) || case when v_pin <> 'ok' then jsonb_build_object('view', jsonb_build_object('steps', (select jsonb_agg(s - 'd') from jsonb_array_elements(h.view -> 'steps') s)))
      else jsonb_build_object('view', h.view, 'doc', h.doc - 'k', 'key', md5(h.doc::text), 'sign', case when h.sign is not null and h.sign_doc = h.doc then jsonb_build_object('name', h.sign_name, 'at', h.sign_at) end) end end);
end $$;

-- ลูกค้าเซ็นรับรถ / รับทราบตอนคืนรถ ในลิงก์
create or replace function public.mycar_receive(p_token text, p_pin text, p_key text, p_name text, p_sign text, p_online jsonb) returns jsonb language plpgsql as $$
declare l public.car_links; b public.car_bookings; h public.car_handovers; v_pin text;
begin
  select * into l from public.car_links where token = p_token and closed_at is null;
  select * into b from public.car_bookings where id = l.booking_id;
  if b.id is null then return '{"state": "none"}'; end if;
  v_pin := mycar__pin(b.id, p_pin);
  if v_pin <> 'ok' then return mycar_live(p_token) || jsonb_build_object('pin', v_pin); end if;
  select * into h from public.car_handovers where booking_id = b.id and side = car__side(b.status) and at > now() - interval '3 hours' for update;
  if h.side is null then raise exception 'พนักงานปิดงานนี้ไปแล้ว'; end if;
  if h.sign is not null and h.sign_doc = h.doc then return mycar_live(p_token, p_pin); end if; -- ส่งซ้ำ
  if p_key is distinct from md5(h.doc::text) or (h.view ->> 'ready' = 'true') is not true then
    raise exception 'พนักงานเพิ่งแก้ข้อมูล ดูข้อมูลล่าสุดแล้วเซ็นอีกครั้ง' using errcode = 'CR409';
  end if;
  if btrim(coalesce(p_name, '')) = '' then raise exception 'ใส่ชื่อผู้เซ็น'; end if;
  if (length(p_sign) between 21 and 100000 and p_sign ~ '^[ML0-9 .-]+$') is not true then raise exception 'เซ็นชื่อในช่องลายเซ็นก่อน'; end if;
  update public.car_handovers set sign = p_sign, sign_doc = h.doc, sign_name = left(btrim(p_name), 120), sign_at = clock_timestamp(),
    sign_online = jsonb_build_object('ip', left(p_online ->> 'ip', 64), 'ua', left(p_online ->> 'ua', 300)) where booking_id = b.id and side = h.side;
  insert into public.car_logs (by_name, booking_id, car_id, customer_id, what) values ('ลูกค้า', b.id, b.car_id, b.customer_id, case h.side when 'out' then 'ลูกค้าเซ็นรับรถในลิงก์' else 'ลูกค้าเซ็นรับทราบตอนคืนรถในลิงก์' end);
  return mycar_live(p_token, p_pin);
end $$;

select public.car__my_grants();
select public.car__grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select 1 as "ลำดับ", 'ลิงก์ GPS และงานส่ง-รับรถ: อ่านตรงไม่ได้' as "รายการ",
  case when (select bool_and(c.relrowsecurity and not has_table_privilege('anon', c.oid, 'SELECT') and not has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE')) and count(*) = 2
    from pg_class c where c.oid in ('public.car_gps'::regclass, 'public.car_handovers'::regclass)) then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end as "ผล"
union all
select 2, 'หลังร้าน: พนักงานใช้ได้ คนนอกไม่ได้',
  case when count(*) = 3 and bool_and(p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('car_handover', 'car_gps_read', 'car_gps_save')
union all
select 3, 'หน้าลูกค้า: ดูความคืบหน้าและเซ็นได้ผ่านเซิร์ฟเวอร์ของแอปเท่านั้น',
  case when public.car__my_ok(14) = 'ถูกต้อง' and to_regprocedure('public.mycar_live(text,text,boolean)') is not null and to_regprocedure('public.mycar_receive(text,text,text,text,text,jsonb)') is not null then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end
order by 1;
