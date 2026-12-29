-- supabase-fix-47-cars-slips.sql : ร้านเช่ารถ ลูกค้าแนบสลิปในลิงก์ ร้านตรวจแล้วกดรับเงิน (29/12/2569)
-- รันหลัง fix-45 ; รันซ้ำได้ ; ไม่แตะข้อมูลที่มีอยู่ ; ถ้ารัน fix-40, 41, 42, 43 หรือ 45 ซ้ำ ต้องรันไฟล์นี้ตาม
begin;
do $$ begin
  if to_regprocedure('public.mycar_open(text,text,boolean)') is null then raise exception 'ต้องรัน supabase-fix-45-cars-link-page.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)'; end if;
end $$;

-- 1 แถว = 1 รูปที่ลูกค้าส่ง ; amount = ยอดที่หน้าเว็บขอให้โอนตอนนั้น (ไม่ใช่ยอดที่อ่านจากสลิป) ; เงินลงบัญชีเมื่อร้านกดรับเท่านั้น
create table if not exists public.car_slips (
  id uuid primary key,
  booking_id uuid not null references public.car_bookings (id),
  at timestamptz not null default clock_timestamp(),
  path text not null, sha text not null check (sha ~ '^[0-9a-f]{64}$'),
  kind text not null check (kind in ('book', 'rest')),
  amount numeric(12,2) not null default 0 check (amount >= 0),
  state text not null default 'wait' check (state in ('wait', 'ok', 'no')),
  reason text not null default '', by_name text not null default '', done_at timestamptz
);
create index if not exists car_slips_booking on public.car_slips (booking_id, at desc);
create index if not exists car_slips_sha on public.car_slips (sha);
alter table public.car_slips enable row level security;
revoke all on public.car_slips from public, anon, authenticated;
grant all on public.car_slips to service_role;

-- หลังร้าน: dup = เลขใบเช่าอื่นที่มีรูปเดียวกันนี้ (ใบที่รับเงินไปแล้วขึ้นก่อน)
create or replace function public.car__slips(p uuid) returns jsonb language sql stable as $$
  select to_jsonb(array(select to_jsonb(s) - 'sha' || jsonb_build_object('dup', (select b.code from public.car_slips o join public.car_bookings b on b.id = o.booking_id
      where o.sha = s.sha and o.id <> s.id and o.state <> 'no' order by (o.state = 'ok') desc, o.at limit 1))
    from public.car_slips s where s.booking_id = p order by s.at desc limit 30))
$$;
-- หน้าลูกค้า: ไม่ส่งที่อยู่รูปและชื่อพนักงาน
create or replace function public.mycar__slips(p uuid) returns jsonb language sql stable as $$
  select to_jsonb(array(select jsonb_build_object('at', s.at, 'kind', s.kind, 'amount', s.amount, 'state', s.state, 'reason', s.reason)
    from public.car_slips s where s.booking_id = p order by s.at desc limit 10))
$$;

-- เพิ่มข้อมูลสลิปในฟังก์ชันเดิม (แก้เฉพาะจุดที่ระบุ จุดอื่นเหมือนเดิมทุกตัวอักษร)
do $$ declare x record; d text; begin
  for x in select * from (values
    ('public.mycar_open(text,text,boolean)', $a$'share', jsonb_build_object('can'$a$, $a$'slips', mycar__slips(b.id), 'share', jsonb_build_object('can'$a$),
    ('public.car_booking(uuid)', $a$'next', (select car__slim(x)$a$, $a$'slips', car__slips(b.id), 'next', (select car__slim(x)$a$),
    ('public.car__slim(public.car_bookings)', $a$'created_at', b.created_at)$a$, $a$'created_at', b.created_at, 'slip', (select count(*) from public.car_slips z where z.booking_id = b.id and z.state = 'wait'))$a$),
    ('public.car_home()', $a$or (x.r ->> 'held')::numeric <> 0$a$, $a$or (x.r ->> 'slip')::int > 0 or (x.r ->> 'held')::numeric <> 0$a$),
    ('public.car_badges()', $a$where (b.status = 'out' and b.end_at < now())$a$, $a$where exists (select 1 from public.car_slips z where z.booking_id = b.id and z.state = 'wait') or (b.status = 'out' and b.end_at < now())$a$),
    -- ยกเลิกรับเงินครบทุกรายการของสลิปใบนั้น = สลิปกลับไปรอตรวจ หน้าลูกค้าจะได้ไม่ขึ้นว่ารับเงินแล้ว
    ('public.car_void_payment(uuid,text)', $a$s := car__sum(n.booking_id);$a$, $a$update public.car_slips z set state = 'wait', by_name = '', done_at = null where z.booking_id = n.booking_id and z.path = n.slip and z.state = 'ok' and not exists (select 1 from public.car_payments m where m.booking_id = n.booking_id and m.slip = n.slip and m.void_at is null);
    s := car__sum(n.booking_id);$a$)
  ) v(f, was, new) loop
    d := pg_get_functiondef(x.f::regprocedure);
    if strpos(d, x.new) = 0 then
      if (length(d) - length(replace(d, x.was, ''))) <> length(x.was) then raise exception 'ฟังก์ชัน % ไม่ตรงกับที่คาดไว้ แจ้งผู้ดูแล (ยังไม่ได้แก้อะไรในฐานข้อมูล)', x.f; end if;
      execute replace(d, x.was, x.new);
    end if;
  end loop;
end $$;

-- ลูกค้าส่งสลิป (ผ่านเซิร์ฟเวอร์ของแอป) ; p_save = false ตรวจก่อนแล้วบอกที่เก็บรูป, true = เก็บรูปแล้ว บันทึก ; ได้รับแล้ว = คืนหน้าล่าสุด
create or replace function public.mycar_slip(p_token text, p_pin text, p_id uuid, p_sha text, p_ext text, p_kind text, p_amount numeric, p_save boolean) returns jsonb language plpgsql as $$
declare b public.car_bookings; v uuid; v_path text; v_was text; v_wait int; v_all int;
begin
  if p_save then perform pg_advisory_xact_lock(hashtextextended('car-shop', 0)); end if;
  select l.booking_id into v from public.car_links l where l.token = p_token and l.closed_at is null;
  select * into b from public.car_bookings where id = v;
  if v is null or car__link_over(b) then raise exception 'ลิงก์นี้ปิดแล้ว ส่งสลิปให้ร้านโดยตรง'; end if;
  if b.status = 'cancelled' then raise exception 'ใบเช่านี้ถูกยกเลิกแล้ว ติดต่อร้านโดยตรง'; end if;
  if p_id is null or p_sha !~ '^[0-9a-f]{64}$' or p_ext not in ('jpg', 'png', 'webp') or p_kind not in ('book', 'rest') then raise exception 'ข้อมูลสลิปไม่ถูกต้อง'; end if;
  select s.state into v_was from public.car_slips s where s.booking_id = b.id and (s.id = p_id or (s.sha = p_sha and s.state <> 'no')) order by s.id = p_id desc limit 1;
  if v_was = 'ok' then raise exception 'สลิปนี้ร้านรับเงินแล้ว ถ้าโอนครั้งใหม่ ให้เลือกสลิปของครั้งใหม่'; end if;
  if v_was is not null then return jsonb_build_object('view', mycar_open(p_token, p_pin)); end if;
  if exists (select 1 from public.car_slips s where s.id = p_id) then raise exception 'ข้อมูลสลิปไม่ถูกต้อง'; end if;
  select count(*) filter (where s.state = 'wait'), count(*) into v_wait, v_all from public.car_slips s where s.booking_id = b.id;
  if v_wait >= 5 then raise exception 'ส่งสลิปไว้ 5 รูปแล้ว รอร้านตรวจก่อน'; end if;
  if v_all >= 30 then raise exception 'ส่งสลิปครบจำนวนแล้ว ส่งให้ร้านโดยตรง'; end if;
  v_path := 'pay/' || b.id || '/' || p_id || '.' || p_ext;
  if not p_save then return jsonb_build_object('path', v_path); end if;
  insert into public.car_slips (id, booking_id, path, sha, kind, amount) values (p_id, b.id, v_path, p_sha, p_kind, least(greatest(coalesce(p_amount, 0), 0), 9999999));
  -- สลิปใบแรก: เก็บคิวต่อให้ร้านมีเวลาตรวจอย่างน้อย 24 ชม. (คิวที่หมดเวลาไปแล้วไม่ต่อให้)
  if v_all = 0 then
    update public.car_bookings set hold_until = greatest(hold_until, now() + interval '24 hours') where id = b.id and status = 'hold' and hold_until > now();
  end if;
  insert into public.car_logs (by_name, booking_id, what) values ('ลูกค้า', b.id, 'ลูกค้าส่งสลิป');
  return jsonb_build_object('view', mycar_open(p_token, p_pin));
end $$;

-- ร้านตรวจสลิป: ok = รับเงิน {rent, deposit_in, paid_on} หรือ {closed: true} ลงเงินไว้แล้ว ; no = ไม่ผ่าน {reason} ลูกค้าเห็นเหตุผล ; wait = เปิดกลับมาตรวจใหม่
create or replace function public.car_slip_set(p_id uuid, p_what text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare s public.car_slips; v numeric; k text; n int := 0; v_closed boolean := coalesce(p ->> 'closed' = 'true', false); v_reason text := left(btrim(coalesce(p ->> 'reason', '')), 200);
begin
  perform car__lock();
  if (p_what in ('ok', 'no', 'wait')) is not true then raise exception 'คำสั่งไม่ถูกต้อง'; end if;
  select * into s from public.car_slips where id = p_id;
  if not found then raise exception 'ไม่พบสลิปนี้'; end if;
  if s.state = p_what then return car_booking(s.booking_id); end if; -- กดซ้ำ
  if s.state <> 'wait' and p_what <> 'wait' then
    raise exception '%', case s.state when 'ok' then 'สลิปนี้รับเงินไปแล้ว โหลดหน้าใหม่' else 'สลิปนี้ถูกแจ้งว่าไม่ผ่านแล้ว โหลดหน้าใหม่' end using errcode = 'CR409';
  end if;
  if p_what = 'ok' then
    if not v_closed then
      foreach k in array array['rent', 'deposit_in'] loop
        begin v := round((p ->> k)::numeric, 2); exception when others then raise exception 'ใส่จำนวนเงินให้ถูกต้อง'; end;
        continue when coalesce(v, 0) = 0;
        perform car__pay(s.booking_id, jsonb_build_object('id', gen_random_uuid(), 'kind', k, 'amount', v, 'method', 'transfer', 'paid_on', p ->> 'paid_on', 'slip', s.path));
        n := n + 1;
      end loop;
      if n = 0 then raise exception 'ใส่จำนวนเงินที่รับ'; end if;
    end if;
  elsif p_what = 'no' then
    if v_reason = '' then raise exception 'ใส่เหตุผลที่จะบอกลูกค้าก่อน'; end if;
  elsif exists (select 1 from public.car_payments m where m.booking_id = s.booking_id and m.slip = s.path and m.void_at is null) then
    raise exception 'ยกเลิกรายการเงินของสลิปนี้ก่อน แล้วค่อยเปิดตรวจใหม่';
  end if;
  update public.car_slips set state = p_what, reason = case when p_what = 'no' then v_reason else '' end,
    by_name = case when p_what = 'wait' then '' else car__me() end, done_at = case when p_what = 'wait' then null else now() end where id = p_id;
  if p_what <> 'ok' or v_closed then
    perform car__log(s.booking_id, null, null, case p_what when 'no' then 'แจ้งลูกค้าว่าสลิปไม่ผ่าน' when 'wait' then 'เปิดสลิปกลับมาตรวจใหม่' else 'ปิดสลิป (ลงเงินไว้แล้ว)' end,
      case when p_what = 'no' then jsonb_build_object('reason', v_reason) end);
  end if;
  return car_booking(s.booking_id);
end $$;

select public.car__grants();
select public.car__my_grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select 1 as "ลำดับ", 'หน้าลูกค้า: แนบสลิปได้ และเรียกได้เฉพาะเซิร์ฟเวอร์ของแอป' as "รายการ",
  case when public.car__my_ok(8) = 'ถูกต้อง' and pg_get_functiondef('public.mycar_open(text,text,boolean)'::regprocedure) like '%mycar\_\_slips(b.id)%' then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end as "ผล"
union all
select 2, 'หลังร้าน: ตรวจสลิปและรับเงินได้',
  case when has_function_privilege('authenticated', 'public.car_slip_set(uuid,text,jsonb)', 'execute') and not has_function_privilege('anon', 'public.car_slip_set(uuid,text,jsonb)', 'execute')
    and not has_table_privilege('authenticated', 'public.car_slips', 'select') and pg_get_functiondef('public.car_booking(uuid)'::regprocedure) like '%car\_\_slips(b.id)%'
    and pg_get_functiondef('public.car__slim(public.car_bookings)'::regprocedure) like '%car\_slips z%' and pg_get_functiondef('public.car_home()'::regprocedure) like '%''slip'')::int > 0%'
    and pg_get_functiondef('public.car_badges()'::regprocedure) like '%car\_slips z%' then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end
order by 1;
