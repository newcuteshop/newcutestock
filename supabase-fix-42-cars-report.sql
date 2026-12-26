-- supabase-fix-42-cars-report.sql : ร้านเช่ารถ ไฟล์ที่ 4 จาก 4 (26/12/2569) ; รันหลัง fix-41 ; รันซ้ำได้
begin;
do $$ begin
  if to_regprocedure('public.car_contract(uuid)') is null then raise exception 'ต้องรัน supabase-fix-41-cars-flow.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)'; end if;
end $$;

create table if not exists public.car_expenses (
  id uuid primary key,
  car_id uuid references public.car_cars (id), -- ว่าง = ค่าใช้จ่ายกลางของร้าน
  day date not null check (day between '2000-01-01' and '2100-12-31'),
  cat text not null default 'other' check (cat in ('repair', 'wash', 'energy', 'insurance', 'tax', 'installment', 'fine', 'delivery', 'ads', 'wage', 'other')),
  amount numeric(12,2) not null check (amount > 0),
  vendor public.car_text, note public.car_text, slip text,
  by_id uuid, by_name public.car_text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  void_at timestamptz, void_by public.car_text, void_reason public.car_text
);
create index if not exists car_expenses_day on public.car_expenses (day);
alter table public.car_expenses enable row level security;
revoke all on public.car_expenses from public, anon, authenticated;
grant all on public.car_expenses to service_role;

-- พนักงานแก้/ยกเลิกได้เฉพาะรายการที่ตัวเองลงวันนี้
create or replace function public.car__own_expense(p_id uuid) returns public.car_expenses language plpgsql as $$
declare x public.car_expenses;
begin
  select * into x from public.car_expenses where id = p_id;
  if found and not car_manager() and (x.by_id is distinct from auth.uid() or (x.created_at at time zone 'Asia/Bangkok')::date <> pos_bkk_today()) then
    raise exception 'แก้ค่าใช้จ่ายของวันก่อนหรือของคนอื่นได้เฉพาะผู้จัดการ';
  end if;
  return x;
end $$;
create or replace function public.car_save_expense(p_id uuid, p jsonb) returns jsonb language plpgsql as $$
declare x public.car_expenses; d jsonb;
begin
  perform car__lock();
  x := car__own_expense(p_id);
  if x.void_at is not null then raise exception 'รายการนี้ถูกยกเลิกไปแล้ว'; end if;
  begin
    insert into public.car_expenses (id, day, amount, by_id, by_name) select p_id, (p ->> 'day')::date, (p ->> 'amount')::numeric, auth.uid(), car__me() on conflict do nothing;
  exception when integrity_constraint_violation or data_exception then raise exception 'ใส่วันที่และจำนวนเงินให้ถูกต้อง'; end;
  d := car__put('car_expenses', p_id, p, array['car_id', 'day', 'cat', 'amount', 'vendor', 'note', 'slip']);
  if d <> '{}' then perform car__log(null, (p ->> 'car_id')::uuid, null, 'expense', d); end if;
  return (select to_jsonb(e) from public.car_expenses e where e.id = p_id);
end $$;
create or replace function public.car_void_expense(p_id uuid, p_reason text) returns void language plpgsql as $$
declare x public.car_expenses;
begin
  perform car__lock();
  x := car__own_expense(p_id);
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'ใส่เหตุผลที่ยกเลิกก่อน'; end if;
  update public.car_expenses set void_at = now(), void_by = car__me(), void_reason = left(p_reason, 500) where id = p_id and void_at is null;
end $$;

create or replace function public.car_delete(p_what text, p_id uuid) returns void language plpgsql as $$
begin
  perform car__lock('car_manage');
  if exists (select 1 from public.car_bookings b where p_id in (b.car_id, b.customer_id)) then
    raise exception '%', case p_what when 'car' then 'รถคันนี้มีประวัติการเช่า ลบไม่ได้ เปลี่ยนสถานะเป็น "เลิกใช้" แทน' else 'ลูกค้าคนนี้มีประวัติการเช่า ลบไม่ได้' end;
  end if;
  update public.car_cars set deleted_at = now() where id = p_id and p_what = 'car';
  update public.car_customers set deleted_at = now() where id = p_id and p_what = 'customer';
end $$;

create or replace function public.car_rentals(p_q text default '', p_status text[] default null, p_skip int default 0) returns jsonb language plpgsql stable as $$
declare q text := lower(btrim(coalesce(p_q, ''))); n text := regexp_replace(q, '[^0-9]', '', 'g'); r jsonb[];
begin
  perform car__need();
  r := array(select car__slim(b) from public.car_bookings b join public.car_customers c on c.id = b.customer_id join public.car_cars k on k.id = b.car_id
    where (p_status is null or b.status = any (p_status)) and (q = ''
      or strpos(lower(concat_ws(' ', b.code, c.name, c.contact_name, c.phone, c.line, k.plate, k.brand, k.model)), q) > 0
      or strpos(replace(lower(k.plate), ' ', ''), replace(q, ' ', '')) > 0
      or (length(n) >= 4 and strpos(regexp_replace(c.phone || ' ' || c.phone2, '[^0-9 ]', '', 'g'), n) > 0))
    order by b.start_at desc, b.id offset greatest(p_skip, 0) limit 101);
  return jsonb_build_object('rows', to_jsonb(r[1:100]), 'more', cardinality(r) > 100);
end $$;

create or replace function public.car_calendar(p_from date, p_to date) returns jsonb language plpgsql stable as $$
declare a timestamptz := p_from::timestamp at time zone 'Asia/Bangkok'; z timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Bangkok';
begin
  perform car__need('car_drive');
  if (p_to - p_from between 0 and 100) is not true then raise exception 'ช่วงวันที่ไม่ถูกต้อง (ไม่เกิน 100 วัน)'; end if;
  return jsonb_build_object('now', now(),
    'rows', to_jsonb(array(select car__slim(b) from public.car_bookings b where b.status <> 'cancelled' and b.start_at < z
      and case b.status when 'done' then b.in_at when 'out' then greatest(b.end_at, now()) else b.end_at end > a order by b.start_at, b.id)),
    'blocks', to_jsonb(array(select to_jsonb(k) - 'deleted_at' from public.car_blocks k where k.deleted_at is null and k.start_at < z and k.end_at > a order by k.start_at)));
end $$;

-- รายรับจริง = ค่าเช่าที่รับ + เงินประกันที่หัก - เงินที่คืน (เงินประกันที่ยังถือไว้ไม่ใช่รายได้)
create or replace function public.car__income(p_from date, p_to date) returns numeric language sql stable as $$
  select coalesce(sum(case when kind = 'refund' then -amount else amount end), 0) from public.car_payments
   where void_at is null and kind in ('rent', 'deposit_use', 'refund') and paid_on between p_from and p_to
$$;

create or replace function public.car_home() returns jsonb language plpgsql stable as $$
declare t date := pos_bkk_today(); m date := date_trunc('month', t)::date;
begin
  perform car__need();
  return jsonb_build_object('now', now(), 'today', t,
    'rows', to_jsonb(array(select r from (select b.start_at s, b.status st, b.in_at i, car__slim(b) r from public.car_bookings b
        where b.status not in ('done', 'cancelled') or b.updated_at > now() - interval '400 days') x
      where x.st not in ('done', 'cancelled') or (x.i at time zone 'Asia/Bangkok')::date = t or (x.r ->> 'held')::numeric <> 0 or (x.r ->> 'due')::numeric <> 0 order by x.s)),
    'blocks', to_jsonb(array(select to_jsonb(k) - 'deleted_at' from public.car_blocks k where k.deleted_at is null and k.start_at <= now() and k.end_at > now())),
    'income_today', car__income(t, t))
    || case when car_manager() then jsonb_build_object('income_month', car__income(m, t),
      'income_last', car__income((m - interval '1 month')::date, m - 1),
      'expense_month', (select coalesce(sum(e.amount), 0) from public.car_expenses e where e.void_at is null and e.day between m and t),
      'days', to_jsonb(array(select jsonb_build_object('day', d::date, 'amount', car__income(d::date, d::date)) from generate_series(t - 29, t, interval '1 day') d))) else '{}' end;
end $$;

create or replace function public.car_badges() returns jsonb language plpgsql stable as $$
declare z timestamptz := (pos_bkk_today() + 1)::timestamp at time zone 'Asia/Bangkok';
begin
  perform car__need('car_drive');
  return jsonb_build_object('jobs', (select count(*) from public.car_bookings b where (b.status in ('hold', 'booked') and b.start_at < z) or (b.status = 'out' and b.end_at < z)),
    'rentals', (select count(*) from public.car_bookings b where (b.status = 'out' and b.end_at < now())
      or (b.status = 'hold' and b.hold_until < now() + interval '24 hours') or (b.status in ('done', 'cancelled') and (car__sum(b.id)).held > 0)),
    'docs', (select count(*) from public.car_cars c where c.deleted_at is null and c.status <> 'off' and (least(c.tax_due, c.prb_due, c.ins_due) <= pos_bkk_today() + 30
      or c.service_day <= pos_bkk_today() + 14 or c.odo >= c.service_odo - 500)));
end $$;

create or replace function public.car_history(p_car uuid default null, p_customer uuid default null) returns jsonb language plpgsql stable as $$
begin
  perform car__need();
  return jsonb_build_object('customer', (select to_jsonb(c) - 'deleted_at' from public.car_customers c where c.id = p_customer and c.deleted_at is null),
    'rows', to_jsonb(array(select car__slim(b) from public.car_bookings b where b.car_id = p_car or b.customer_id = p_customer order by b.start_at desc limit 500)),
    'expenses', case when car_manager() then to_jsonb(array(select to_jsonb(e) from public.car_expenses e where e.car_id = p_car order by e.day desc, e.created_at desc limit 500)) else '[]' end,
    'logs', to_jsonb(array(select to_jsonb(l) from public.car_logs l where l.booking_id is null and (l.car_id = p_car or l.customer_id = p_customer)
      and (car_manager() or p_car is null) order by l.id desc limit 100)));
end $$;

-- p_old = รูปบัตรเก่าเกิน 1 ปีหลังเช่าครั้งสุดท้าย ถึงเวลาลบ (PDPA)
create or replace function public.car_customers(p_q text default '', p_skip int default 0, p_old boolean default false) returns jsonb language plpgsql stable as $$
declare q text := lower(btrim(coalesce(p_q, ''))); n text := regexp_replace(q, '[^0-9]', '', 'g'); r jsonb[];
begin
  perform car__need();
  r := array(select to_jsonb(c) - 'deleted_at' || (select jsonb_build_object('trips', count(*), 'last_at', max(b.start_at)) from public.car_bookings b
      where b.customer_id = c.id and b.status <> 'cancelled') from public.car_customers c
    where c.deleted_at is null and (not p_old or (coalesce(c.id_photo, c.license_photo) is not null and c.created_at < now() - interval '1 year'
        and not exists (select 1 from public.car_bookings b where b.customer_id = c.id and coalesce(b.in_at, b.end_at) > now() - interval '1 year')))
      and (q = '' or strpos(lower(concat_ws(' ', c.name, c.contact_name, c.phone, c.line, c.id_no, c.license_no)), q) > 0
      or (length(n) >= 4 and strpos(regexp_replace(concat_ws(' ', c.phone, c.phone2, c.id_no), '[^0-9 ]', '', 'g'), n) > 0))
    order by c.created_at desc, c.id offset greatest(p_skip, 0) limit 101);
  return jsonb_build_object('rows', to_jsonb(r[1:100]), 'more', cardinality(r) > 100);
end $$;

-- ใครถือรถคันนี้ ณ เวลานั้น (ใช้กับใบสั่งที่ส่งมาทางไปรษณีย์)
create or replace function public.car_who(p_car uuid, p_at timestamptz) returns jsonb language plpgsql stable as $$
begin
  perform car__need();
  return to_jsonb(array(select car__slim(b) || jsonb_build_object('customer', to_jsonb(c) - 'deleted_at', 'drivers', b.drivers) from public.car_bookings b
    join public.car_customers c on c.id = b.customer_id where b.car_id = p_car and b.status in ('out', 'done') and b.out_at <= p_at and coalesce(b.in_at, now()) >= p_at
    order by b.out_at desc));
end $$;

create or replace function public.car_money(p_from date, p_to date) returns jsonb language plpgsql stable as $$
begin
  perform car__need();
  if (p_to - p_from between 0 and 400) is not true then raise exception 'ช่วงวันที่ไม่ถูกต้อง'; end if;
  if p_to > p_from and not car_manager() then raise exception 'ดูยอดหลายวันได้เฉพาะผู้จัดการ'; end if;
  return jsonb_build_object(
    'payments', to_jsonb(array(select to_jsonb(p) || jsonb_build_object('code', b.code, 'car_id', b.car_id, 'name', c.name) from public.car_payments p
      join public.car_bookings b on b.id = p.booking_id join public.car_customers c on c.id = b.customer_id
      where p.paid_on between p_from and p_to order by p.paid_on desc, p.created_at desc, p.id)),
    'expenses', to_jsonb(array(select to_jsonb(e) from public.car_expenses e where e.day between p_from and p_to
      and (car_manager() or e.by_id = auth.uid()) order by e.day desc, e.created_at desc, e.id)));
end $$;

create or replace function public.car_report(p_from date, p_to date) returns jsonb language plpgsql stable as $$
declare a timestamptz := p_from::timestamp at time zone 'Asia/Bangkok'; z timestamptz := least((p_to + 1)::timestamp at time zone 'Asia/Bangkok', now());
begin
  perform car__need('car_manage');
  if (p_to - p_from between 0 and 800) is not true then raise exception 'ช่วงวันที่ไม่ถูกต้อง (ไม่เกิน 800 วัน)'; end if;
  return jsonb_build_object(
    'income', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (select to_char(p.paid_on, 'YYYY-MM') m, b.car_id, p.kind, sum(p.amount) amount
      from public.car_payments p join public.car_bookings b on b.id = p.booking_id where p.void_at is null and p.paid_on between p_from and p_to group by 1, 2, 3 order by 1, 2, 3) x),
    'expense', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (select to_char(e.day, 'YYYY-MM') m, e.car_id, e.cat, sum(e.amount) amount
      from public.car_expenses e where e.void_at is null and e.day between p_from and p_to group by 1, 2, 3 order by 1, 2, 3) x),
    'usage', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (select b.car_id, count(*) trips,
        round((sum(extract(epoch from least(coalesce(b.in_at, now()), z) - greatest(b.out_at, a))) / 3600)::numeric, 1) hours
      from public.car_bookings b where b.status in ('out', 'done') and b.out_at < z and coalesce(b.in_at, now()) > a group by 1) x),
    'customers', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (select b.customer_id, c.name, count(distinct b.id) trips, sum(case when p.kind = 'refund' then -p.amount else p.amount end) amount
      from public.car_payments p join public.car_bookings b on b.id = p.booking_id join public.car_customers c on c.id = b.customer_id
      where p.void_at is null and p.kind in ('rent', 'deposit_use', 'refund') and p.paid_on between p_from and p_to group by 1, 2 order by 4 desc limit 20) x),
    'sources', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (select b.source, count(*) trips from public.car_bookings b
      where b.status <> 'cancelled' and b.start_at >= a and b.start_at < z group by 1 order by 2 desc) x),
    'held_now', (select coalesce(sum(s.held), 0) from public.car_bookings b, car__sum(b.id) s),
    'files', (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o where o.bucket_id in ('car-public', 'car-files')));
end $$;

select public.car__grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select * from public.car__check(array['expenses'], 29);
