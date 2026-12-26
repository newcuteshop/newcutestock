-- supabase-fix-43-cars-driver.sql : ร้านเช่ารถ สิทธิ์ "พนักงานส่ง-รับรถ" เห็นและทำได้เฉพาะงานของช่วงนี้ (26/12/2569)
-- รันหลัง fix-42 ; รันซ้ำได้ ; รัน fix-40 ถึง 42 ซ้ำเมื่อไร ต้องรันไฟล์นี้ต่อท้าย ; ไม่แตะข้อมูลที่มีอยู่
begin;
do $$ begin
  if to_regprocedure('public.car_calendar(date, date)') is null then raise exception 'ต้องรัน supabase-fix-42-cars-report.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)'; end if;
end $$;

-- คนส่งรถเปิดได้: รถที่ออกอยู่ นัดส่งไม่เกิน 7 วันข้างหน้า หรือเพิ่งจบใน 24 ชม.
create or replace function public.car__sees(b public.car_bookings) returns boolean language sql stable as $$
  select car_staff() or (car_staff('car_drive') and (b.status = 'out'
    or (b.status in ('hold', 'booked') and b.start_at < (pos_bkk_today() + 8)::timestamp at time zone 'Asia/Bangkok')
    or (b.status in ('done', 'cancelled') and b.updated_at > now() - interval '24 hours')))
$$;

create or replace function public.car_booking(p_id uuid) returns jsonb language plpgsql stable as $$
declare b public.car_bookings; s boolean := car_staff();
begin
  perform car__need('car_drive');
  select * into b from public.car_bookings where id = p_id;
  if not found or not car__sees(b) then raise exception 'ไม่พบใบเช่านี้ หรือไม่ใช่งานส่ง-รับรถช่วงนี้' using errcode = 'P0002'; end if;
  return car__slim(b) || to_jsonb(b) || jsonb_build_object(
    'customer', (select to_jsonb(c) - 'deleted_at' from public.car_customers c where c.id = b.customer_id),
    'payments', to_jsonb(array(select to_jsonb(p) from public.car_payments p where p.booking_id = b.id order by p.created_at desc, p.id)),
    'contracts', to_jsonb(array(select to_jsonb(k) - 'snap' - 'signs' from public.car_contracts k where k.booking_id = b.id order by k.no desc)),
    'logs', to_jsonb(array(select to_jsonb(l) from public.car_logs l where s and l.booking_id = b.id order by l.id desc limit 100)),
    'next', (select car__slim(x) || case when s then '{}' else '{"phone": "", "line": "", "total": 0, "deposit": 0, "paid": 0, "held": 0, "due": 0}'::jsonb end from public.car_bookings x where x.car_id = b.car_id and x.id <> b.id and (x.status = 'booked' or x.status = 'hold' and (x.hold_until < now()) is not true)
              and x.start_at >= b.start_at order by x.start_at limit 1));
end $$;

create or replace function public.car_calendar(p_from date, p_to date) returns jsonb language plpgsql stable as $$
declare a timestamptz := p_from::timestamp at time zone 'Asia/Bangkok'; z timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Bangkok';
begin
  perform car__need('car_drive');
  if (p_to - p_from between 0 and 100) is not true then raise exception 'ช่วงวันที่ไม่ถูกต้อง (ไม่เกิน 100 วัน)'; end if;
  return jsonb_build_object('now', now(),
    'rows', to_jsonb(array(select car__slim(b) from public.car_bookings b where b.status <> 'cancelled' and car__sees(b) and b.start_at < z
      and case b.status when 'done' then b.in_at when 'out' then greatest(b.end_at, now()) else b.end_at end > a order by b.start_at, b.id)),
    'blocks', to_jsonb(array(select to_jsonb(k) - 'deleted_at' from public.car_blocks k where k.deleted_at is null and k.start_at < z and k.end_at > a order by k.start_at)));
end $$;

create or replace function public.car_contract(p_contract uuid) returns jsonb language plpgsql stable as $$
begin
  perform car__need('car_drive');
  return (select to_jsonb(k) from public.car_contracts k join public.car_bookings b on b.id = k.booking_id where k.id = p_contract and car__sees(b));
end $$;

-- เงินที่คนส่งรถจ่ายออกได้
create or replace function public.car__drive_pay() returns trigger language plpgsql as $$
declare b public.car_bookings; v numeric;
begin
  if auth.uid() is null or car_staff() then return new; end if;
  select * into b from public.car_bookings where id = new.booking_id;
  if new.kind in ('deposit_out', 'deposit_use') and b.status <> 'done' then raise exception 'คืนหรือหักเงินประกันได้หลังรับรถคืนแล้ว'; end if;
  if new.kind = 'refund' then
    select greatest(s.paid - b.total, 0) into v from car__sum(b.id) s where b.status <> 'cancelled';
    if new.amount > coalesce(v, 0) then raise exception 'คืนค่าเช่าได้ไม่เกินส่วนที่ลูกค้าจ่ายเกิน (% บาท)', coalesce(v, 0); end if;
  end if;
  return new;
end $$;
create or replace function public.car__drive_book() returns trigger language plpgsql as $$ begin
  if auth.uid() is not null and not car__sees(old) then raise exception 'ใบเช่านี้ไม่ใช่งานส่ง-รับรถช่วงนี้' using errcode = 'P0002'; end if;
  return new;
end $$;
drop trigger if exists car_drive_book on public.car_bookings;
create trigger car_drive_book before update on public.car_bookings for each row execute function public.car__drive_book();
drop trigger if exists car_drive_pay on public.car_payments;
create trigger car_drive_pay before insert on public.car_payments for each row execute function public.car__drive_pay();

create or replace function public.car_move(p_id uuid, p_to text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare b public.car_bookings; c public.car_cars; v_at timestamptz; v_odo int; v_from text; m text; v_skip text; x jsonb; d jsonb; g numeric; u int;
begin
  perform car__lock('car_drive');
  select * into b from public.car_bookings where id = p_id;
  if not found or not car__sees(b) then raise exception 'ใบเช่านี้ไม่ใช่งานส่ง-รับรถช่วงนี้' using errcode = 'P0002'; end if;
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
    if c.status <> 'ready' then raise exception 'รถคันนี้อยู่สถานะ "ซ่อม" หรือ "เลิกใช้" ให้ผู้จัดการแก้ หรือเปลี่ยนรถในใบเช่าก่อน'; end if;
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
    d := car__put('car_bookings', p_id, jsonb_strip_nulls(p), array['charges', 'days']);
    if not car_staff() then
      if v_at < now() - interval '24 hours' then raise exception 'เวลาคืนย้อนหลังเกิน 24 ชั่วโมง ให้พนักงานร้านเป็นคนบันทึก'; end if;
      -- = returnMoney
      g := least(coalesce((b.out_info #>> '{rule,grace_hours}')::numeric, (select (data ->> 'grace_hours')::numeric from public.car_settings), 1), 12);
      u := least(b.days, greatest(1, ceil((extract(epoch from v_at - b.start_at) / 3600 - g) / 24)));
      if (d #>> '{days,1}')::int < greatest(u, b.days - greatest(0, greatest(1, ceil((extract(epoch from b.end_at - b.start_at) / 3600 - g) / 24)) - u)) then
        raise exception 'ลดวันเช่าได้ไม่เกินจำนวนวันที่คืนก่อนกำหนดจริง';
      end if;
      select string_agg(o.n, ', ') into m from (select left(btrim(y ->> 'name'), 120) n, sum((y ->> 'amount')::numeric) a from jsonb_array_elements(d #> '{charges,0}') y group by 1) o
       where o.n !~ '^(คืนรถช้า|ระยะทางเกิน|แบต/น้ำมันขาด) ' and o.a > (select coalesce(sum((y ->> 'amount')::numeric), 0)
         from jsonb_array_elements(d #> '{charges,1}') y where left(btrim(y ->> 'name'), 120) = o.n);
      if m is not null then raise exception 'ค่าใช้จ่ายที่ร้านใส่ไว้ (%) ลดหรือลบได้เฉพาะพนักงานร้าน', m; end if;
    end if;
    if d <> '{}' then perform car__log(p_id, b.car_id, b.customer_id, 'charges', d); end if;
    update public.car_bookings set status = 'done', updated_at = now(), in_at = v_at, in_info = coalesce(p -> 'info', '{}') || jsonb_build_object('by', car__me()) where id = p_id;
  else raise exception 'เปลี่ยนสถานะนี้ไม่ได้ โหลดหน้าใหม่แล้วลองอีกครั้ง';
  end if;
  -- ขั้นตอนที่ต้องทำทุกครั้ง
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

-- รูปส่วนตัว: คนส่งรถเห็นเฉพาะของงานช่วงนี้ ; รูปบิลของคนอื่น เฉพาะผู้จัดการ
create or replace function public.car_job_files() returns text[] language sql stable as $$
  select coalesce(array_agg(x), '{}') from public.car_bookings b, unnest(array[b.id, b.customer_id]::text[]) x where not car_staff() and car__sees(b)
$$;
create or replace function public.car_bill_ok(p text) returns boolean language sql stable as $$
  select car_manager() or (car_staff() and not exists (select 1 from public.car_expenses e where e.id::text = split_part(p, '/', 2) and e.by_id is distinct from auth.uid()))
$$;
drop policy if exists "car_objects_select" on storage.objects;
create policy "car_objects_select" on storage.objects for select to authenticated using (
  (bucket_id = 'car-public' and (select public.car_staff('car_drive')))
  or (bucket_id = 'car-files' and (select public.car_staff()) and (name not like 'exp/%' or public.car_bill_ok(name)))
  or (bucket_id = 'car-files' and split_part(name, '/', 2) = any ((select public.car_job_files())::text[])));

select public.car__grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select * from public.car__check(array['payments', 'contracts'], 31)
union all select 4, 'คนส่งรถเห็นเฉพาะงานช่วงนี้', case when (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('car_booking', 'car_calendar', 'car_contract', 'car_move', 'car_job_files') and p.prosrc like '%car\_\_sees(b)%') = 5
  and exists (select 1 from pg_policies where policyname = 'car_objects_select' and qual like '%car_job_files%')
  and exists (select 1 from pg_trigger where tgname like 'car\_drive\_%' having count(*) = 2) then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end
order by 1;
