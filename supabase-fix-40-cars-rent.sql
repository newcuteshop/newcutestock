-- supabase-fix-40-cars-rent.sql : ร้านเช่ารถ ไฟล์ที่ 2 จาก 4 (26/12/2569) ; รันหลัง fix-39 ; รันซ้ำได้
begin;
do $$ begin
  if to_regprocedure('public.car__grants()') is null then raise exception 'ต้องรัน supabase-fix-39-cars.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)'; end if;
end $$;

create table if not exists public.car_bookings (
  id uuid primary key,
  code text not null unique,
  car_id uuid not null references public.car_cars (id),
  customer_id uuid not null references public.car_customers (id),
  status text not null default 'booked' check (status in ('hold', 'booked', 'out', 'done', 'cancelled')),
  start_at timestamptz not null,
  end_at timestamptz not null,
  days int not null default 1 check (days between 1 and 1000),
  day_price public.car_money not null default 0,
  discount public.car_money not null default 0,
  extras jsonb not null default '[]' check (public.car__lines_ok(extras)),   -- [{name, amount}] บริการเสริม
  charges jsonb not null default '[]' check (public.car__lines_ok(charges)), -- [{name, amount}] ค่าปรับ/ค่าเสียหาย
  total numeric(12,2) generated always as (days * day_price - discount + public.car__lines(extras) + public.car__lines(charges)) stored,
  deposit public.car_money not null default 0,
  km_per_day int check (km_per_day between 1 and 5000),
  over_km_fee public.car_money not null default 0,
  late_fee_hour public.car_money not null default 0,
  deductible public.car_money not null default 0,
  pickup_place public.car_text,
  return_place public.car_text,
  dest public.car_text,
  send_by public.car_text, take_by public.car_text, -- พนักงานส่งรถ / รับรถคืน
  drivers jsonb not null default '[]' check (jsonb_typeof(drivers) = 'array' and jsonb_array_length(drivers) <= 10),
  source public.car_text,
  note public.car_text,
  hold_until timestamptz,
  out_at timestamptz, out_info jsonb,
  in_at timestamptz, in_info jsonb,
  contract_ok boolean not null default false,
  cancel_reason public.car_text,
  created_by public.car_text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint "เวลาคืนก่อนเวลารับ" check (end_at > start_at),
  constraint "ส่วนลดเกินค่าเช่า" check (total >= 0)
);
create index if not exists car_bookings_car on public.car_bookings (car_id, start_at);
create index if not exists car_bookings_customer on public.car_bookings (customer_id);
create index if not exists car_bookings_start on public.car_bookings (start_at desc, id);

-- rent รับค่าเช่า/มัดจำ ; refund คืนค่าเช่า ; deposit_in รับเงินประกัน ; deposit_out คืนเงินประกัน ; deposit_use หักประกันเป็นค่าใช้จ่ายของลูกค้า
create table if not exists public.car_payments (
  id uuid primary key,
  booking_id uuid not null references public.car_bookings (id),
  kind text not null check (kind in ('rent', 'refund', 'deposit_in', 'deposit_out', 'deposit_use')),
  amount numeric(12,2) not null check (amount > 0),
  method text not null default 'transfer' check (method in ('transfer', 'cash', 'card', 'wht', 'other')) -- wht = ลูกค้าบริษัทหัก ณ ที่จ่าย
 ,
  paid_on date not null,
  slip text, note public.car_text,
  by_id uuid, by_name public.car_text,
  created_at timestamptz not null default now(),
  void_at timestamptz, void_by public.car_text, void_reason public.car_text
);
create index if not exists car_payments_booking on public.car_payments (booking_id);
create index if not exists car_payments_day on public.car_payments (paid_on);

do $$ declare t text; begin
  foreach t in array array['bookings', 'payments'] loop
    execute format('alter table public.car_%1$s enable row level security;
      revoke all on public.car_%1$s from public, anon, authenticated; grant all on public.car_%1$s to service_role', t);
  end loop;
end $$;

-- เขียนทีละคนทั้งร้าน = ไม่มีทางจองรถซ้อน
create or replace function public.car__lock(p text default 'car') returns void language plpgsql as $$
begin
  perform car__need(p);
  perform pg_advisory_xact_lock(hashtextextended('car-shop', 0));
end $$;

create or replace function public.car__sum(p uuid, out paid numeric, out held numeric) language sql stable as $$
  select coalesce(sum(case when kind in ('rent', 'deposit_use') then amount when kind = 'refund' then -amount end), 0),
         coalesce(sum(case when kind = 'deposit_in' then amount when kind in ('deposit_out', 'deposit_use') then -amount end), 0)
    from public.car_payments where booking_id = p and void_at is null
$$;

create or replace function public.car__slim(b public.car_bookings) returns jsonb language sql stable as $$
  select jsonb_build_object('id', b.id, 'code', b.code, 'status', b.status, 'car_id', b.car_id, 'customer_id', b.customer_id, 'name', c.name,
      'phone', c.phone, 'line', c.line, 'black', c.black, 'start_at', b.start_at, 'end_at', b.end_at, 'out_at', b.out_at, 'in_at', b.in_at,
      'days', b.days, 'total', b.total, 'deposit', b.deposit, 'paid', s.paid, 'held', s.held, 'contract_ok', b.contract_ok, 'hold_until', b.hold_until,
      'due', case when b.status = 'cancelled' then 0 else b.total - s.paid end, 'pickup_place', b.pickup_place, 'return_place', b.return_place, 'send_by', b.send_by, 'take_by', b.take_by,
      'created_at', b.created_at)
    from public.car_customers c, car__sum(b.id) s where c.id = b.customer_id
$$;

-- รถไม่ว่างในช่วงนี้ = แจ้งว่าชนกับใบไหน (ล็อกคิวที่หมดเวลาแล้วไม่นับ ; รถที่เลยกำหนดคืนนับถึงตอนนี้)
create or replace function public.car__clash(p_car uuid, p_from timestamptz, p_to timestamptz, p_skip uuid) returns void language plpgsql as $$
declare m text;
begin
  select x.n || to_char(x.s at time zone 'Asia/Bangkok', ' (DD/MM HH24:MI') || to_char(x.e at time zone 'Asia/Bangkok', ' - DD/MM HH24:MI)') into m from (
    select b.code n, b.start_at s, case b.status when 'done' then least(b.in_at, b.end_at) when 'out' then greatest(b.end_at, now()) else b.end_at end e
      from public.car_bookings b where b.car_id = p_car and b.id is distinct from p_skip
       and (b.status in ('booked', 'out', 'done') or (b.status = 'hold' and (b.hold_until < now()) is not true))
    union all select 'ช่วงงดให้เช่า ' || k.reason, k.start_at, k.end_at from public.car_blocks k
     where k.car_id = p_car and k.id is distinct from p_skip and k.deleted_at is null) x
   where x.s < p_to and x.e > p_from order by x.s limit 1;
  if m is not null then raise exception 'รถไม่ว่าง ชนกับ %', m using errcode = '23P01'; end if;
end $$;

create or replace function public.car_booking(p_id uuid) returns jsonb language plpgsql stable as $$
declare b public.car_bookings;
begin
  perform car__need('car_drive');
  select * into b from public.car_bookings where id = p_id;
  if not found then raise exception 'ไม่พบใบเช่านี้' using errcode = 'P0002'; end if;
  return car__slim(b) || to_jsonb(b) || jsonb_build_object(
    'customer', (select to_jsonb(c) - 'deleted_at' from public.car_customers c where c.id = b.customer_id),
    'payments', to_jsonb(array(select to_jsonb(p) from public.car_payments p where p.booking_id = b.id order by p.created_at desc, p.id)),
    'contracts', to_jsonb(array(select to_jsonb(k) - 'snap' - 'signs' from public.car_contracts k where k.booking_id = b.id order by k.no desc)),
    'logs', to_jsonb(array(select to_jsonb(l) from public.car_logs l where l.booking_id = b.id order by l.id desc limit 100)),
    'next', (select car__slim(x) from public.car_bookings x where x.car_id = b.car_id and x.id <> b.id and (x.status = 'booked' or x.status = 'hold' and (x.hold_until < now()) is not true)
              and x.start_at >= b.start_at order by x.start_at limit 1));
end $$;

create or replace function public.car__pay(p_booking uuid, p jsonb) returns void language plpgsql as $$
declare
  b public.car_bookings; s record; n public.car_payments; v_due numeric; e text;
begin
  select * into b from public.car_bookings where id = p_booking;
  if not found then raise exception 'ไม่พบใบเช่านี้'; end if;
  begin
    n := jsonb_populate_record(null::public.car_payments, jsonb_build_object('method', 'transfer', 'paid_on', pos_bkk_today(), 'note', '', 'by_name', '',
      'void_by', '', 'void_reason', '') || jsonb_strip_nulls(p));
  exception when others then raise exception 'ข้อมูลการเงินไม่ถูกต้อง'; end;
  if exists (select 1 from public.car_payments where id = n.id) then return; end if; -- ส่งซ้ำ
  s := car__sum(b.id);
  v_due := case when b.status = 'cancelled' then 0 else b.total - s.paid end;
  e := case when n.id is null or (n.amount between 0.01 and 9999999) is not true then 'ใส่จำนวนเงินให้ถูกต้อง'
    when n.kind = 'rent' and n.amount > v_due then 'รับเกินยอดค้างชำระ (ค้าง ' || v_due || ' บาท)'
    when n.kind = 'deposit_out' and n.amount > s.held then 'คืนเกินเงินประกันที่ถืออยู่ (' || s.held || ' บาท)'
    when n.kind = 'deposit_use' and n.amount > least(s.held, v_due) then 'หักเงินประกันได้ไม่เกิน ' || greatest(least(s.held, v_due), 0) || ' บาท'
    when n.kind = 'refund' and n.amount > s.paid then 'คืนเกินยอดที่รับมา (' || s.paid || ' บาท)'
    when n.paid_on > pos_bkk_today() then 'วันที่รับเงินเป็นวันล่วงหน้าไม่ได้'
    when n.paid_on < pos_bkk_today() - 3 and not car_manager() then 'ลงเงินย้อนหลังเกิน 3 วันได้เฉพาะผู้จัดการ' end;
  if e is not null then raise exception '%', e; end if;
  begin
    insert into public.car_payments (id, booking_id, kind, amount, method, paid_on, slip, note, by_id, by_name)
    values (n.id, b.id, n.kind, n.amount, n.method, n.paid_on, n.slip, n.note, auth.uid(), car__me());
  exception when check_violation or not_null_violation then raise exception 'ข้อมูลการเงินไม่ถูกต้อง'; end;
  if b.status = 'hold' and n.kind in ('rent', 'deposit_in') then
    perform car__clash(b.car_id, b.start_at, b.end_at, b.id);
    update public.car_bookings set status = 'booked', updated_at = clock_timestamp() where id = b.id;
  end if;
  perform car__log(b.id, b.car_id, b.customer_id, 'pay:' || n.kind, jsonb_build_object('amount', n.amount, 'method', n.method));
end $$;

create or replace function public.car_pay(p_id uuid, p jsonb) returns jsonb language plpgsql as $$
begin
  perform car__lock('car_drive');
  perform car__pay(p_id, p);
  return car_booking(p_id);
end $$;

-- เพิ่ม/แก้ใบเช่า ; p_seen = updated_at ที่หน้าจอเห็น (กันทับกัน) ; p.pay = [รายการเงิน] รับพร้อมกันได้
create or replace function public.car_save_booking(p_id uuid, p jsonb, p_seen timestamptz default null) returns jsonb language plpgsql as $$
declare b public.car_bookings; d jsonb; v_new boolean; v_pre text; x jsonb;
begin
  perform car__lock();
  select * into b from public.car_bookings where id = p_id;
  v_new := not found;
  if v_new then
    v_pre := 'CR' || to_char(pos_bkk_today() + interval '543 years', 'YYMM') || '-';
    begin
      insert into public.car_bookings (id, code, car_id, customer_id, start_at, end_at, status, created_by)
      select p_id, v_pre || lpad((coalesce(max(substr(k.code, 8)::int), 0) + 1)::text, 3, '0'), (p ->> 'car_id')::uuid, (p ->> 'customer_id')::uuid,
        (p ->> 'start_at')::timestamptz, (p ->> 'end_at')::timestamptz, case when p ->> 'status' = 'hold' then 'hold' else 'booked' end, car__me()
        from public.car_bookings k where k.code like v_pre || '%';
    exception when integrity_constraint_violation or data_exception then raise exception 'เลือกรถ ลูกค้า และวันเวลาให้ครบ (เวลาคืนต้องหลังเวลารับ)'; end;
  elsif p_seen is null then return car_booking(p_id); -- ส่งซ้ำ: บันทึกไปแล้ว
  elsif p_seen <> b.updated_at then raise exception 'มีคนแก้ใบเช่านี้ไปแล้ว โหลดหน้าใหม่ก่อนแก้อีกครั้ง' using errcode = 'CR409';
  end if;
  d := car__put('car_bookings', p_id, p, case when v_new or b.status in ('hold', 'booked') then array['car_id', 'customer_id', 'start_at', 'end_at', 'days',
      'day_price', 'discount', 'extras', 'deposit', 'km_per_day', 'over_km_fee', 'late_fee_hour', 'deductible', 'pickup_place', 'return_place', 'dest',
      'drivers', 'source', 'note', 'hold_until', 'send_by', 'take_by']
    when b.status = 'out' then array['end_at', 'days', 'day_price', 'discount', 'extras', 'return_place', 'dest', 'drivers', 'note', 'take_by'] else array['note'] end);
  select * into b from public.car_bookings where id = p_id;
  if v_new or d ?| array['car_id', 'start_at', 'end_at', 'hold_until'] then
    if not exists (select 1 from public.car_cars c where c.id = b.car_id and c.deleted_at is null and c.status <> 'off') then raise exception 'รถคันนี้เลิกใช้แล้ว'; end if;
    perform car__clash(b.car_id, b.start_at, b.end_at, b.id);
  end if;
  if b.contract_ok and d - array['return_place', 'pickup_place', 'dest', 'source', 'note', 'hold_until', 'send_by', 'take_by'] <> '{}' then
    update public.car_bookings set contract_ok = false where id = p_id;
  end if;
  if v_new or d <> '{}' then perform car__log(p_id, b.car_id, b.customer_id, case when v_new then 'create' else 'edit' end, case when not v_new then d end); end if;
  for x in select * from jsonb_array_elements(case when jsonb_typeof(p -> 'pay') = 'array' then p -> 'pay' else '[]' end) loop perform car__pay(p_id, x); end loop;
  return car_booking(p_id);
end $$;

create or replace function public.car_set_charges(p_id uuid, p_charges jsonb, p_seen timestamptz) returns jsonb language plpgsql as $$
declare b public.car_bookings; d jsonb;
begin
  perform car__lock();
  select * into b from public.car_bookings where id = p_id;
  if b.status is null or b.status not in ('out', 'done') then raise exception 'เพิ่มค่าปรับได้หลังส่งมอบรถแล้วเท่านั้น'; end if;
  if p_charges = b.charges then return car_booking(p_id); end if;
  if p_seen is distinct from b.updated_at then raise exception 'มีคนแก้ใบเช่านี้ไปแล้ว โหลดหน้าใหม่ก่อนแก้อีกครั้ง' using errcode = 'CR409'; end if;
  d := car__put('car_bookings', p_id, jsonb_build_object('charges', p_charges), array['charges']);
  perform car__log(p_id, b.car_id, b.customer_id, 'charges', d);
  return car_booking(p_id);
end $$;

select public.car__grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select * from public.car__check(array['bookings', 'payments'], 10);
