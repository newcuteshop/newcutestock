-- supabase-fix-41-cars-flow.sql : ร้านเช่ารถ ไฟล์ที่ 3 จาก 4 (26/12/2569) ; รันหลัง fix-40 ; รันซ้ำได้
begin;
do $$ begin
  if to_regprocedure('public.car__pay(uuid, jsonb)') is null then raise exception 'ต้องรัน supabase-fix-40-cars-rent.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)'; end if;
end $$;

-- สัญญาที่เซ็นแล้ว: เพิ่มได้อย่างเดียว แก้/ลบไม่ได้
create table if not exists public.car_contracts (
  id uuid primary key,
  booking_id uuid not null references public.car_bookings (id),
  no int not null,
  snap jsonb not null, signs jsonb not null, sha text not null,
  by_name public.car_text,
  created_at timestamptz not null default now(),
  unique (booking_id, no)
);

alter table public.car_contracts enable row level security;
revoke all on public.car_contracts from public, anon, authenticated;
grant all on public.car_contracts to service_role;

create or replace function public.car_void_payment(p_pay uuid, p_reason text) returns jsonb language plpgsql as $$
declare n public.car_payments; s record;
begin
  perform car__lock();
  select * into n from public.car_payments where id = p_pay;
  if not found then raise exception 'ไม่พบรายการเงินนี้'; end if;
  if n.void_at is null then
    if btrim(coalesce(p_reason, '')) = '' then raise exception 'ใส่เหตุผลที่ยกเลิกก่อน'; end if;
    if not car_manager() and (n.by_id is distinct from auth.uid() or (n.created_at at time zone 'Asia/Bangkok')::date <> pos_bkk_today()) then
      raise exception 'รายการของคนอื่นหรือของวันก่อน ยกเลิกได้เฉพาะผู้จัดการ';
    end if;
    update public.car_payments set void_at = now(), void_by = car__me(), void_reason = left(p_reason, 500) where id = p_pay;
    s := car__sum(n.booking_id);
    if least(s.paid, s.held) < 0 then raise exception 'ยกเลิกไม่ได้ เงินก้อนนี้ถูกคืนหรือหักไปแล้ว ยกเลิกรายการนั้นก่อน'; end if;
    perform car__log(n.booking_id, null, null, 'void:' || n.kind, jsonb_build_object('amount', n.amount, 'reason', p_reason));
  end if;
  return car_booking(n.booking_id);
end $$;

-- เปลี่ยนสถานะใบเช่า: booked ยืนยัน/ย้อนส่งมอบ/กู้คืน ; cancelled ยกเลิก ; out ส่งมอบรถ (หรือย้อนรับคืน) ; done รับคืนรถ
-- p = {at, info: {odo, energy, checks, photos: [{spot, path}], damage, sign, id_ok}, charges, days (คืนก่อนกำหนด: ลดวันเช่า), pay: [รายการเงิน], reason,
--      skip: เหตุผลที่ข้าม}
create or replace function public.car_move(p_id uuid, p_to text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare b public.car_bookings; c public.car_cars; v_at timestamptz; v_odo int; v_from text; m text; v_skip text; x jsonb;
begin
  perform car__lock('car_drive');
  select * into b from public.car_bookings where id = p_id;
  if not found then raise exception 'ไม่พบใบเช่านี้'; end if;
  select * into c from public.car_cars where id = b.car_id;
  v_from := b.status;
  if v_from = p_to then return car_booking(p_id); end if; -- ส่งซ้ำ
  begin
    v_at := coalesce((p ->> 'at')::timestamptz, now());
    v_odo := (p -> 'info' ->> 'odo')::int;
  exception when data_exception then raise exception 'เวลาหรือเลขไมล์ไม่ถูกต้อง'; end;
  if p_to in ('out', 'done') and (v_at > now() + interval '15 minutes' or pg_column_size(p -> 'info') > 100000) then raise exception 'เวลาส่งมอบ/รับคืนเป็นเวลาล่วงหน้าไม่ได้'; end if;
  if p_to not in ('out', 'done') then perform car__need(); end if;
  if (v_from in ('out', 'done') and p_to in ('booked', 'out')) or v_from = 'cancelled' then perform car__need('car_manage'); end if;

  if p_to = 'booked' and v_from in ('hold', 'cancelled') then
    perform car__clash(b.car_id, b.start_at, b.end_at, b.id);
    update public.car_bookings set status = 'booked', cancel_reason = '' where id = p_id;
  elsif p_to = 'booked' and v_from = 'out' then
    update public.car_bookings set status = 'booked', out_at = null, out_info = null where id = p_id;
  elsif p_to = 'cancelled' and v_from in ('hold', 'booked') then
    if btrim(coalesce(p ->> 'reason', '')) = '' then raise exception 'ใส่เหตุผลที่ยกเลิกก่อน'; end if;
    update public.car_bookings set status = 'cancelled', cancel_reason = left(p ->> 'reason', 500) where id = p_id;
  elsif p_to = 'out' and v_from in ('hold', 'booked') then
    if c.status <> 'ready' then raise exception 'รถคันนี้อยู่สถานะ "ซ่อม" หรือ "เลิกใช้" แก้ที่เมนูรถก่อน'; end if;
    if v_at >= b.end_at then raise exception 'เวลาส่งมอบอยู่หลังกำหนดคืน แก้วันเช่าก่อน'; end if;
    select k.code into m from public.car_bookings k where k.car_id = b.car_id and k.status = 'out' limit 1;
    if m is not null then raise exception 'รถคันนี้ยังไม่ได้รับคืนจาก % รับคืนก่อนจึงส่งมอบได้', m; end if;
    perform car__clash(b.car_id, least(v_at, b.start_at), b.end_at, b.id);
    update public.car_bookings set status = 'out', out_at = v_at, out_info = coalesce(p -> 'info', '{}') || jsonb_build_object('by', car__me()) where id = p_id;
  elsif p_to = 'out' and v_from = 'done' then
    select k.code into m from public.car_bookings k where k.car_id = b.car_id and k.status = 'out' limit 1;
    if m is not null then raise exception 'ย้อนไม่ได้ รถถูกส่งมอบให้ % ไปแล้ว', m; end if;
    perform car__clash(b.car_id, b.out_at, b.end_at, b.id);
    update public.car_bookings set status = 'out', in_at = null, in_info = null where id = p_id;
  elsif p_to = 'done' and v_from = 'out' then
    if v_at < b.out_at then raise exception 'เวลารับคืนก่อนเวลาส่งมอบ'; end if;
    if v_odo < (b.out_info ->> 'odo')::int then raise exception 'เลขไมล์ตอนคืนน้อยกว่าตอนส่งมอบ (% กม.)', b.out_info ->> 'odo'; end if;
    if (p ->> 'days')::int > b.days then raise exception 'จำนวนวันเกินที่ตกลงไว้ ใช้ค่าปรับคืนช้าแทน'; end if;
    perform car__put('car_bookings', p_id, jsonb_strip_nulls(p), array['charges', 'days']);
    update public.car_bookings set status = 'done', in_at = v_at, in_info = coalesce(p -> 'info', '{}') || jsonb_build_object('by', car__me()) where id = p_id;
  else raise exception 'เปลี่ยนสถานะนี้ไม่ได้ โหลดหน้าใหม่แล้วลองอีกครั้ง';
  end if;
  -- ขั้นตอนที่ต้องทำทุกครั้ง (ข้ามได้เฉพาะผู้จัดการ พร้อมเหตุผล)
  if (p_to = 'out' and v_from <> 'done') or p_to = 'done' then
    m := concat_ws(', ', case when p_to = 'out' and (p #>> '{info,id_ok}' = 'true') is not true then 'ตรวจบัตรตัวจริง' end,
      case when p_to = 'out' and not b.contract_ok then 'เซ็นสัญญา' end,
      case when v_odo is null or (jsonb_typeof(p #> '{info,energy}') = 'number') is not true then 'เลขไมล์และแบต/น้ำมัน' end,
      case when (jsonb_array_length(p #> '{info,photos}') >= coalesce((select (data ->> 'min_photos')::int from public.car_settings), 8)) is not true then 'รูปรถ' end,
      case when (jsonb_array_length(p #> '{info,checks}') > 0) is not true then 'รายการตรวจรถ' end,
      case when (length(p #>> '{info,sign}') > 20) is not true then 'ลายเซ็นลูกค้า' end);
    if m <> '' then
      if (car_manager() and btrim(p ->> 'skip') <> '') is not true then raise exception 'ยังทำไม่ครบ: %', m; end if;
      v_skip := m || ' - ' || (p ->> 'skip');
    end if;
  end if;
  update public.car_bookings set updated_at = clock_timestamp() where id = p_id;
  if v_odo is not null and p_to in ('out', 'done') then update public.car_cars set odo = greatest(odo, v_odo), updated_at = now() where id = b.car_id; end if;
  perform car__log(p_id, b.car_id, b.customer_id, v_from || '>' || p_to, jsonb_strip_nulls(jsonb_build_object('reason', p ->> 'reason', 'skip', v_skip, 'at', p ->> 'at', 'odo', v_odo)));
  for x in select * from jsonb_array_elements(case when jsonb_typeof(p -> 'pay') = 'array' then p -> 'pay' else '[]' end) loop perform car__pay(p_id, x); end loop;
  return car_booking(p_id);
end $$;

-- เก็บสัญญาที่เซ็นแล้ว: ข้อความทั้งฉบับ + ลายเซ็น + รหัสกันแก้ (sha256)
create or replace function public.car_sign(p_id uuid, p_contract uuid, p_snap jsonb, p_signs jsonb, p_seen timestamptz) returns jsonb language plpgsql as $$
declare b public.car_bookings; v_snap jsonb;
begin
  perform car__lock('car_drive');
  if exists (select 1 from public.car_contracts where id = p_contract) then return car_booking(p_id); end if;
  select * into b from public.car_bookings where id = p_id;
  if b.status is null or b.status = 'cancelled' then raise exception 'ใบเช่านี้ถูกยกเลิกแล้ว เซ็นสัญญาไม่ได้'; end if;
  if p_seen is distinct from b.updated_at then raise exception 'ข้อมูลใบเช่าเปลี่ยนไปแล้ว โหลดหน้าใหม่ให้ลูกค้าอ่านอีกครั้งก่อนเซ็น' using errcode = 'CR409'; end if;
  if length(p_signs ->> 'customer') > 20 is not true or pg_column_size(p_signs) > 300000 or pg_column_size(p_snap) > 300000 or jsonb_typeof(p_snap) <> 'object' then
    raise exception 'ยังไม่มีลายเซ็นลูกค้า';
  end if;
  v_snap := p_snap || jsonb_build_object('booking', to_jsonb(b));
  insert into public.car_contracts (id, booking_id, no, snap, signs, sha, by_name)
  values (p_contract, p_id, (select coalesce(max(k.no), 0) + 1 from public.car_contracts k where k.booking_id = p_id), v_snap, p_signs,
    encode(sha256(convert_to(v_snap::text || p_signs::text, 'UTF8')), 'hex'), car__me());
  update public.car_bookings set contract_ok = true, updated_at = clock_timestamp() where id = p_id;
  perform car__log(p_id, b.car_id, b.customer_id, 'sign');
  return car_booking(p_id);
end $$;

create or replace function public.car_contract(p_contract uuid) returns jsonb language plpgsql stable as $$
begin
  perform car__need('car_drive');
  return (select to_jsonb(k) from public.car_contracts k where k.id = p_contract);
end $$;

-- พนักงานส่งรถเพิ่มบัตร/ใบขับขี่หน้างาน
create or replace function public.car_customer_docs(p_id uuid, p jsonb) returns jsonb language plpgsql as $$
declare c uuid;
begin
  perform car__need('car_drive');
  select customer_id into c from public.car_bookings where id = p_id and status in ('hold', 'booked', 'out');
  if c is null then raise exception 'ใบเช่านี้จบแล้ว'; end if;
  perform car__put('car_customers', c, p, array['id_no', 'address', 'license_no', 'license_kind', 'license_day', 'license_exp', 'id_photo', 'license_photo']);
  perform car__log(p_id, null, c, 'เพิ่มเอกสารลูกค้า');
  return car_booking(p_id);
end $$;

create or replace function public.car_save_block(p_id uuid, p_car uuid, p_from timestamptz, p_to timestamptz, p_reason text) returns void language plpgsql as $$
begin
  perform car__lock();
  if p_to > p_from is not true then raise exception 'เวลาสิ้นสุดต้องหลังเวลาเริ่ม'; end if;
  perform car__clash(p_car, p_from, p_to, p_id);
  insert into public.car_blocks as k (id, car_id, start_at, end_at, reason) values (p_id, p_car, p_from, p_to, left(coalesce(p_reason, ''), 200))
  on conflict (id) do update set car_id = p_car, start_at = p_from, end_at = p_to, reason = excluded.reason where k.deleted_at is null;
  perform car__log(null, p_car, null, 'block', jsonb_build_object('from', p_from, 'to', p_to, 'reason', p_reason));
end $$;
create or replace function public.car_delete_block(p_id uuid) returns void language plpgsql as $$
begin
  perform car__lock();
  update public.car_blocks set deleted_at = now() where id = p_id and deleted_at is null;
end $$;

-- ลบรูปบัตร + เลขบัตรของลูกค้า (PDPA) → คืนรายชื่อไฟล์ให้หน้าจอลบออกจากที่เก็บ
create or replace function public.car_wipe_customer(p_id uuid) returns jsonb language plpgsql as $$
begin
  perform car__lock('car_manage');
  if exists (select 1 from public.car_bookings where customer_id = p_id and status in ('hold', 'booked', 'out')) then raise exception 'ลูกค้าคนนี้ยังมีใบเช่าที่ไม่จบ ลบข้อมูลไม่ได้'; end if;
  update public.car_customers set id_photo = null, license_photo = null, id_no = '', license_no = '', address = '', updated_at = now() where id = p_id;
  perform car__log(null, null, p_id, 'ลบรูปบัตรและเลขบัตร');
  return to_jsonb(array(select name from storage.objects where bucket_id = 'car-files' and name like 'cust/' || p_id || '/%'));
end $$;

-- ไฟล์: car-public = รูปรถ/โลโก้ (ผู้จัดการ) ; car-files = รูปบัตร รูปรับ-คืนรถ สลิป (ส่วนตัว)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
select b, b, b = 'car-public', 5242880, array['image/jpeg', 'image/png', 'image/webp'] from unnest(array['car-public', 'car-files']) b
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "car_objects_select" on storage.objects;
create policy "car_objects_select" on storage.objects for select to authenticated
  using (bucket_id in ('car-public', 'car-files') and (select public.car_staff('car_drive')));
drop policy if exists "car_objects_insert" on storage.objects;
create policy "car_objects_insert" on storage.objects for insert to authenticated
  with check (name ~ '^[a-z]{2,8}/[0-9a-f-]{36}/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'
    and ((bucket_id = 'car-files' and (select public.car_staff('car_drive'))) or (bucket_id = 'car-public' and (select public.car_manager()))));
drop policy if exists "car_objects_delete" on storage.objects;
create policy "car_objects_delete" on storage.objects for delete to authenticated
  using (bucket_id in ('car-public', 'car-files') and (select public.car_manager()));

select public.car__grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select * from public.car__check(array['contracts'], 18);
