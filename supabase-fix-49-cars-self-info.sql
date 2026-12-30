-- supabase-fix-49-cars-self-info.sql : ร้านเช่ารถ ลูกค้ากรอกข้อมูลส่วนตัวและส่งรูปบัตรเองในลิงก์ ร้านตรวจแล้วส่งสัญญา (30/12/2569)
-- รันหลัง fix-48 ; รันซ้ำได้ ; ไม่แตะข้อมูลที่มีอยู่ ; ถ้ารัน fix-40, 41, 42, 43, 44, 45 หรือ 47 ซ้ำ ต้องรัน 47, 48 แล้วไฟล์นี้ตาม
begin;
do $$ begin
  if to_regprocedure('public.car_resign(uuid,text,timestamptz)') is null then raise exception 'ต้องรัน supabase-fix-48-cars-contract-fresh.sql ก่อน'; end if;
end $$;

-- info_at = ลูกค้าส่งข้อมูลล่าสุด ; info_ok = ชุดที่ร้านตรวจแล้ว (เวลาเดียวกับ info_at)
alter table public.car_links add column if not exists info_at timestamptz, add column if not exists info_ok timestamptz;

create or replace function public.car__info_can(b public.car_bookings) returns boolean language sql stable as $$
  select b.status in ('hold', 'booked', 'out') and not b.contract_ok and (b.status = 'hold' and b.hold_until < now()) is not true
$$;
-- รอร้านตรวจ ; ส่งสัญญาหรือเซ็นหลังจากนั้น = ตรวจแล้ว
create or replace function public.car__info_wait(l public.car_links, b public.car_bookings) returns boolean language sql stable as $$
  select coalesce(l.info_at > greatest(l.made_at, l.info_ok, (select max(k.created_at) from public.car_contracts k where k.booking_id = b.id)), false) and not b.contract_ok and b.status in ('hold', 'booked', 'out')
$$;
-- บริษัท หรือมีคนขับอื่นแล้ว = ไม่ต้องมีใบขับขี่ผู้เช่า
create or replace function public.car__need_lic(b public.car_bookings) returns boolean language sql stable as $$
  select c.kind = 'person' and not exists (select 1 from jsonb_array_elements(b.drivers) d where btrim(d ->> 'license_no') <> '') from public.car_customers c where c.id = b.customer_id
$$;
-- ช่องที่ยังว่าง (ตรงกับ customerGaps ใน lib/carsContract.ts)
create or replace function public.car__cus_miss(b public.car_bookings) returns text[] language sql stable as $$
  select array_remove(array[
    case when btrim(c.name) = '' then 'name' end, case when btrim(c.id_no) = '' then 'id_no' end, case when btrim(c.address) = '' then 'address' end,
    case when c.kind = 'company' and btrim(c.contact_name) = '' then 'contact_name' end, case when x.lic and btrim(c.license_no) = '' then 'license_no' end,
    case when x.lic and btrim(c.license_kind) = '' then 'license_kind' end, case when x.lic and c.license_day is null then 'license_day' end,
    case when x.lic and c.license_exp is null and c.license_kind <> 'ตลอดชีพ' then 'license_exp' end], null)
  from public.car_customers c, lateral (select car__need_lic(b) or btrim(c.license_no) <> '' lic) x where c.id = b.customer_id
$$;
-- ลูกค้าคนอื่นที่เลขบัตรเดียวกัน (บัญชีดำขึ้นก่อน)
create or replace function public.car__idn(p text) returns text language sql immutable as $$
  select upper(regexp_replace(translate(p, '๐๑๒๓๔๕๖๗๘๙', '0123456789'), '[\s-]', '', 'g'))
$$;
create or replace function public.car__twin(p uuid) returns jsonb language sql stable as $$
  select jsonb_build_object('id', o.id, 'name', o.name, 'phone', o.phone, 'black', o.black, 'reason', o.black_reason)
    from public.car_customers c join public.car_customers o on car__idn(o.id_no) = car__idn(c.id_no) and o.id <> c.id and o.deleted_at is null
    where c.id = p and length(car__idn(c.id_no)) >= 6 order by o.black desc, o.created_at desc limit 1
$$;
-- ค่าในฟอร์มลูกค้า ; ไม่มีบัญชีดำ โน้ต ที่อยู่รูป
create or replace function public.mycar__me(p uuid) returns jsonb language sql stable as $$
  select (select jsonb_object_agg(x, to_jsonb(c) -> x) from unnest(array['kind', 'name', 'id_no', 'contact_name', 'address', 'email', 'license_no', 'license_kind', 'license_day', 'license_exp', 'sos_name', 'sos_phone']) x)
    || jsonb_build_object('id_photo', c.id_photo is not null, 'license_photo', c.license_photo is not null) from public.car_customers c where c.id = p
$$;

-- เพิ่มในฟังก์ชันเดิม
do $$ declare x record; d text; begin
  for x in select * from (values
    ('public.mycar_open(text,text,boolean)', $a$'slips', mycar__slips(b.id),$a$, $a$'info', case when car__info_can(b) then jsonb_build_object('miss', car__cus_miss(b), 'lic', car__need_lic(b), 'at', l.info_at) end, 'slips', mycar__slips(b.id),$a$),
    ('public.mycar_open(text,text,boolean)', $a$'snap', case v_state when 'wait' then l.snap$a$, $a$'me', case when car__info_can(b) then mycar__me(b.customer_id) end, 'snap', case v_state when 'wait' then l.snap$a$),
    ('public.car_link(uuid)', $a$'share_at', l.share_at,$a$, $a$'info_at', l.info_at, 'info', car__info_wait(l, b), 'twin', car__twin(b.customer_id), 'share_at', l.share_at,$a$),
    ('public.car__slim(public.car_bookings)', $a$'created_at', b.created_at, 'slip'$a$, $a$'info', exists (select 1 from public.car_links y where y.booking_id = b.id and car__info_wait(y, b)), 'created_at', b.created_at, 'slip'$a$),
    ('public.car_badges()', $a$z.state = 'wait') or (b.status = 'out' and b.end_at < now())$a$, $a$z.state = 'wait') or (b.status = 'out' and b.end_at < now()) or exists (select 1 from public.car_links y where y.booking_id = b.id and car__info_wait(y, b))$a$)
  ) v(f, was, new) loop
    d := pg_get_functiondef(x.f::regprocedure);
    if strpos(d, x.new) = 0 then
      if (length(d) - length(replace(d, x.was, ''))) <> length(x.was) then raise exception 'ฟังก์ชัน % ไม่ตรงกับที่คาดไว้ แจ้งผู้ดูแล', x.f; end if;
      execute replace(d, x.was, x.new);
    end if;
  end loop;
end $$;

-- ใบเช่าที่ลูกค้ากรอกได้
create or replace function public.mycar__info_at(p_token text) returns public.car_bookings language plpgsql stable as $$
declare b public.car_bookings;
begin
  select x.* into b from public.car_links l join public.car_bookings x on x.id = l.booking_id where l.token = p_token and l.closed_at is null;
  if b.id is null or b.status = 'cancelled' or car__link_over(b) then return null; end if;
  if b.contract_ok then raise exception 'เซ็นสัญญาแล้ว แก้ข้อมูลเองไม่ได้ แจ้งร้านให้แก้ให้'; end if;
  if not car__info_can(b) then raise exception '%', case b.status when 'hold' then 'เลยเวลาเก็บคิวรถแล้ว ติดต่อร้านก่อนกรอกข้อมูล' else 'จบการเช่าแล้ว แก้ข้อมูลไม่ได้' end; end if;
  return b;
end $$;

-- p = ช่องที่ลูกค้าแก้ ; ยังไม่ครบ = ไม่บันทึก
create or replace function public.mycar_info(p_token text, p_pin text, p jsonb) returns jsonb language plpgsql as $$
declare b public.car_bookings; v jsonb; d jsonb; v_pin text;
  k text[] := array['name', 'id_no', 'contact_name', 'address', 'email', 'license_no', 'license_kind', 'license_day', 'license_exp', 'sos_name', 'sos_phone'];
begin
  perform pg_advisory_xact_lock(hashtextextended('car-shop', 0));
  b := mycar__info_at(p_token);
  if b.id is null then return mycar_open(p_token); end if;
  v_pin := mycar__pin(b.id, p_pin);
  if v_pin <> 'ok' then return mycar_open(p_token) || jsonb_build_object('pin', v_pin); end if;
  select coalesce(jsonb_object_agg(x.key, x.value), '{}') into v from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}' end) x, public.car_customers c
    where c.id = b.customer_id and x.key = any (k) and x.value is distinct from to_jsonb(c) -> x.key;
  if exists (select 1 from jsonb_each(v) x where jsonb_typeof(x.value) not in ('string', 'null') or length(x.value #>> '{}') > 1000) then raise exception 'ข้อมูลบางช่องไม่ถูกต้องหรือยาวเกินไป'; end if;
  d := car__put('car_customers', b.customer_id, v, k);
  if cardinality(car__cus_miss(b)) > 0 then raise exception 'กรอกข้อมูลให้ครบก่อนส่ง'; end if;
  if d <> '{}' or exists (select 1 from public.car_links l where l.booking_id = b.id and l.info_at is null and l.snap is null) then
    update public.car_links set info_at = clock_timestamp() where booking_id = b.id;
    insert into public.car_logs (by_name, booking_id, customer_id, what, data) values ('ลูกค้า', b.id, b.customer_id, 'ลูกค้ากรอกข้อมูลผ่านลิงก์', d - array['id_no', 'address', 'license_no']);
  end if;
  return mycar_open(p_token, p_pin);
end $$;

-- p_save = false บอกที่เก็บรูป, true = เก็บแล้ว บันทึก
create or replace function public.mycar_photo(p_token text, p_pin text, p_id uuid, p_ext text, p_what text, p_save boolean) returns jsonb language plpgsql as $$
declare b public.car_bookings; v_pin text; v_path text; v_old text; v_col text := case p_what when 'id' then 'id_photo' when 'license' then 'license_photo' end;
begin
  if p_save then perform pg_advisory_xact_lock(hashtextextended('car-shop', 0)); end if;
  b := mycar__info_at(p_token);
  if b.id is null then return jsonb_build_object('view', mycar_open(p_token)); end if;
  v_pin := mycar__pin(b.id, p_pin);
  if v_pin <> 'ok' then return jsonb_build_object('view', mycar_open(p_token) || jsonb_build_object('pin', v_pin)); end if;
  if p_id is null or v_col is null or (p_ext in ('jpg', 'png', 'webp')) is not true then raise exception 'ข้อมูลรูปไม่ถูกต้อง'; end if;
  v_path := 'cust/' || b.customer_id || '/' || p_id || '.' || p_ext;
  select to_jsonb(c) ->> v_col into v_old from public.car_customers c where c.id = b.customer_id;
  if v_old = v_path then return jsonb_build_object('view', mycar_open(p_token, p_pin)); end if; -- ส่งซ้ำ
  if v_old is not null and exists (select 1 from public.car_bookings x left join public.car_links l on l.booking_id = x.id where x.customer_id = b.customer_id and (x.status = 'out' or x.id = b.id and car__link_state(l, x) = 'wait')) then
    raise exception 'ร้านใช้รูปเดิมทำสัญญาแล้ว ถ้าต้องเปลี่ยนรูป แจ้งร้าน';
  end if;
  if not p_save then
    if (select count(*) from storage.objects o where o.bucket_id = 'car-files' and o.name like 'cust/' || b.customer_id || '/%') >= 40 then raise exception 'ส่งรูปครบจำนวนแล้ว ส่งให้ร้านโดยตรง'; end if;
    return jsonb_build_object('path', v_path);
  end if;
  perform car__put('car_customers', b.customer_id, jsonb_build_object(v_col, v_path), array[v_col]);
  -- รูปใหม่หลังข้อมูลครบ = ให้ร้านดูอีกครั้ง
  update public.car_links set info_at = clock_timestamp() where booking_id = b.id and (info_at is not null and snap is null or v_old is not null and cardinality(car__cus_miss(b)) = 0);
  insert into public.car_logs (by_name, booking_id, customer_id, what) values ('ลูกค้า', b.id, b.customer_id, case p_what when 'id' then 'ลูกค้าส่งรูปบัตรผ่านลิงก์' else 'ลูกค้าส่งรูปใบขับขี่ผ่านลิงก์' end);
  return jsonb_build_object('view', mycar_open(p_token, p_pin));
end $$;

-- เปิดอยู่แล้ว = ใช้ลิงก์เดิม
create or replace function public.car_link_ask(p_id uuid) returns jsonb language plpgsql as $$
declare b public.car_bookings;
begin
  perform car__lock();
  select * into b from public.car_bookings where id = p_id;
  if b.status is null or b.status not in ('hold', 'booked', 'out') then raise exception 'ใบเช่านี้จบแล้ว สร้างลิงก์ไม่ได้'; end if;
  if not exists (select 1 from public.car_customers c where c.id = b.customer_id and coalesce(car__tail(c.phone), car__tail(c.phone2)) is not null) then
    raise exception 'ใส่เบอร์โทรลูกค้าก่อน ลูกค้าต้องใช้เบอร์ 4 ตัวท้ายเปิดหน้ากรอกข้อมูล';
  end if;
  insert into public.car_links (booking_id, token, made_by) values (p_id, replace(gen_random_uuid()::text, '-', ''), car__me()) on conflict do nothing;
  if not found then
    update public.car_links set token = replace(gen_random_uuid()::text, '-', ''), closed_at = null, tries = 0, seen_at = null, seen_n = 0 where booking_id = p_id and closed_at is not null;
  end if;
  if found then perform car__log(p_id, b.car_id, b.customer_id, 'สร้างลิงก์ให้ลูกค้ากรอกข้อมูล'); end if;
  return car_link(p_id);
end $$;
-- p_at = info_at ของชุดที่ร้านเปิดดู ; ลูกค้าส่งใหม่ระหว่างนั้น = ยังรอตรวจ
create or replace function public.car_info_ok(p_id uuid, p_at timestamptz) returns jsonb language plpgsql as $$
begin
  perform car__lock();
  update public.car_links l set info_ok = p_at from public.car_bookings b where b.id = l.booking_id and l.booking_id = p_id and l.info_at = p_at and car__info_wait(l, b);
  if found then perform car__log(p_id, null, null, 'ตรวจข้อมูลที่ลูกค้ากรอกแล้ว'); end if;
  return car_link(p_id);
end $$;

select public.car__grants();
select public.car__my_grants();
commit;
notify pgrst, 'reload schema';

select 1 as "ลำดับ", 'หน้าลูกค้า: กรอกข้อมูลและส่งรูปบัตรได้ และเรียกได้เฉพาะเซิร์ฟเวอร์ของแอป' as "รายการ",
  case when public.car__my_ok(12) = 'ถูกต้อง' and pg_get_functiondef('public.mycar_open(text,text,boolean)'::regprocedure) like '%mycar\_\_me(b.customer\_id)%' and pg_get_functiondef('public.mycar_open(text,text,boolean)'::regprocedure) like '%car\_\_cus\_miss(b)%' then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end as "ผล"
union all
select 2, 'หลังร้าน: ขอข้อมูลและตรวจข้อมูลได้ คนนอกทำไม่ได้',
  case when has_function_privilege('authenticated', 'public.car_link_ask(uuid)', 'execute') and has_function_privilege('authenticated', 'public.car_info_ok(uuid,timestamptz)', 'execute') and not has_function_privilege('anon', 'public.car_link_ask(uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.car__twin(uuid)', 'execute') and pg_get_functiondef('public.car_link(uuid)'::regprocedure) like '%car\_\_twin(b.customer\_id)%'
    and pg_get_functiondef('public.car__slim(public.car_bookings)'::regprocedure) like '%car\_\_info\_wait(y, b)%' and pg_get_functiondef('public.car_badges()'::regprocedure) like '%car\_\_info\_wait(y, b)%' then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end
order by 1;
