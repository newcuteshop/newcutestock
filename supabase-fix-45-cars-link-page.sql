-- supabase-fix-45-cars-link-page.sql : ร้านเช่ารถ ลิงก์ลูกค้า ส่วนหน้าลูกค้า: ดูรายละเอียด อ่าน/เซ็นสัญญาออนไลน์ แชร์ตำแหน่ง (29/12/2569)
-- รันหลัง fix-44 ; รันซ้ำได้ ; สร้างฟังก์ชันเท่านั้น ไม่แตะข้อมูลที่มีอยู่
begin;
do $$ begin
  if to_regprocedure('public.car__my_grants()') is null then raise exception 'ต้องรัน supabase-fix-44-cars-link.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)'; end if;
end $$;

-- ===== หน้าลูกค้า /my-car (เรียกผ่านเซิร์ฟเวอร์ของแอปเท่านั้น) =====
-- เบอร์โทร 4 ตัวท้าย ; ผิด 8 ครั้งใน 1 ชม. = พัก 1 ชม. (คืนค่า ไม่ raise เพื่อให้ตัวนับถูกบันทึก)
-- ใส่ถูกไม่ล้างตัวนับ: หน้าลูกค้าส่งเบอร์ที่จำไว้เองเป็นระยะ ถ้าล้าง คนอื่นที่ได้ลิงก์ไปจะเดาได้เรื่อยๆ
create or replace function public.mycar__pin(p_booking uuid, p_pin text) returns text language plpgsql as $$
declare l public.car_links;
begin
  if coalesce(p_pin, '') = '' then return ''; end if;
  select * into l from public.car_links where booking_id = p_booking for update;
  if l.tries >= 8 and l.tries_at > now() - interval '1 hour' then return 'locked'; end if;
  if exists (select 1 from public.car_customers c join public.car_bookings b on b.customer_id = c.id where b.id = p_booking and (p_pin = car__tail(c.phone) or p_pin = car__tail(c.phone2))) then
    return 'ok';
  end if;
  update public.car_links set tries = case when tries_at > now() - interval '1 hour' then tries + 1 else 1 end, tries_at = now() where booking_id = p_booking;
  return 'wrong';
end $$;

-- ข้อมูลส่วนตัวและตัวสัญญาส่งให้เมื่อ p_pin ถูกเท่านั้น
create or replace function public.mycar_open(p_token text, p_pin text default null, p_seen boolean default false) returns jsonb language plpgsql as $$
declare l public.car_links; b public.car_bookings; c public.car_cars; k public.car_contracts; s jsonb; r jsonb; v_pin text; v_state text; v_all boolean; v_prev boolean; m record;
begin
  select * into l from public.car_links where token = p_token;
  if not found then return '{"state": "none"}'; end if;
  select * into b from public.car_bookings where id = l.booking_id;
  select data into s from public.car_settings;
  r := jsonb_build_object('now', now(), 'code', b.code, 'shop', (select coalesce(jsonb_object_agg(x, s -> x), '{}') from unnest(array['shop_name', 'logo_path', 'phone', 'email', 'line_id', 'facebook']) x));
  if l.closed_at is not null or car__link_over(b) then return r - 'code' || '{"state": "closed"}'; end if;
  if b.status = 'cancelled' then return r || '{"state": "cancelled"}'; end if;
  v_pin := mycar__pin(b.id, p_pin);
  v_state := car__link_state(l, b);
  v_all := v_pin = 'ok';
  if p_seen then update public.car_links set seen_at = now(), seen_n = seen_n + 1 where booking_id = b.id and (seen_at > now() - interval '10 minutes') is not true; end if;
  select * into c from public.car_cars where id = b.car_id;
  -- ฉบับล่าสุดที่ลูกค้าคนนี้เซ็น ; ใบเช่าถูกแก้หลังเซ็น (เช่น ต่อวัน) = ส่งเป็น prev ลูกค้ายังเปิดฉบับที่ตัวเองเซ็นได้
  select * into k from public.car_contracts x where x.booking_id = b.id and (v_state = 'signed' or x.snap #>> '{booking,customer_id}' = b.customer_id::text) order by x.no desc limit 1;
  v_prev := v_state <> 'signed' and k.id is not null;
  m := car__sum(b.id);
  r := r || jsonb_build_object('state', 'ok', 'pin', v_pin, 'status', b.status, 'start_at', b.start_at, 'end_at', b.end_at, 'out_at', b.out_at, 'in_at', b.in_at, 'hold_until', b.hold_until,
    'days', b.days, 'day_price', b.day_price, 'discount', b.discount, 'extras', b.extras, 'charges', b.charges, 'total', b.total, 'paid', m.paid, 'due', b.total - m.paid, 'deposit', b.deposit, 'held', m.held,
    'dep_used', (select coalesce(sum(p.amount), 0) from public.car_payments p where p.booking_id = b.id and p.kind = 'deposit_use' and p.void_at is null), 'dep_back', (select coalesce(sum(p.amount), 0) from public.car_payments p where p.booking_id = b.id and p.kind = 'deposit_out' and p.void_at is null),
    'km_per_day', b.km_per_day, 'over_km_fee', b.over_km_fee, 'late_fee_hour', b.late_fee_hour, 'deductible', b.deductible,
    -- สถานที่อาจเป็นบ้านหรือห้องพักของลูกค้า: ก่อนใส่เบอร์ส่งเฉพาะจุดที่ร้านตั้งไว้เอง
    'pickup_place', case when v_all or b.pickup_place = '' or s -> 'places' ? b.pickup_place then b.pickup_place end, 'return_place', case when v_all or b.return_place = '' or s -> 'places' ? b.return_place then b.return_place end,
    'car', (select jsonb_object_agg(x, to_jsonb(c) -> x) from unnest(array['brand', 'model', 'plate', 'province', 'color', 'year', 'seats', 'fuel', 'gear', 'features', 'photos', 'ins_company', 'ins_policy', 'ins_class']) x),
    'terms', (select coalesce(jsonb_object_agg(x, s -> x), '{}') from unnest(array['banks', 'promptpay', 'booking_money', 'grace_hours', 'late_day_after', 'clean_fee', 'smoke_fee', 'energy_fee', 'energy_rule', 'area']) x)
      || coalesce(case when v_state = 'wait' then l.snap else k.snap end -> 'terms', '{}') || coalesce(b.out_info -> 'rule', '{}'),
    'out', case when b.out_info is not null then jsonb_build_object('odo', b.out_info -> 'odo', 'energy', b.out_info -> 'energy', 'damage', case when v_all then b.out_info -> 'damage' end) end,
    'in', case when b.in_info is not null then jsonb_build_object('odo', b.in_info -> 'odo', 'energy', b.in_info -> 'energy', 'damage', case when v_all then b.in_info -> 'damage' end) end,
    'contract', jsonb_build_object('state', v_state, 'no', case when not v_prev then k.no end, 'at', case when not v_prev then k.created_at end, 'key', case when v_state = 'wait' then md5(extract(epoch from l.made_at)::text || l.snap::text) end),
    'prev', case when v_prev then jsonb_build_object('no', k.no, 'at', k.created_at) end,
    'share', jsonb_build_object('can', car__can_share(b), 'on', l.share_at is not null and l.share_off is null, 'at', (select max(p.at) from public.car_points p where p.booking_id = b.id)));
  if not v_all then return r; end if;
  k.signs := k.signs #- '{online,ip}' #- '{online,ua}' #- '{online,shop_by}';
  if v_prev then r := jsonb_set(r, '{prev}', r -> 'prev' || jsonb_build_object('snap', k.snap - 'booking', 'signs', k.signs, 'sha', k.sha)); end if;
  return r || jsonb_build_object('name', (select x.name from public.car_customers x where x.id = b.customer_id),
    'snap', case v_state when 'wait' then l.snap when 'signed' then k.snap - 'booking' end,
    'signs', case v_state when 'wait' then jsonb_build_object('shop', l.shop -> 'sign', 'names', jsonb_build_object('shop', l.shop -> 'name')) when 'signed' then k.signs end,
    'sha', case when not v_prev then k.sha end, 'photos', jsonb_build_object('out', coalesce(b.out_info -> 'photos', '[]'), 'in', coalesce(b.in_info -> 'photos', '[]')));
end $$;

create or replace function public.mycar_sign(p_token text, p_pin text, p_contract uuid, p_key text, p_name text, p_sign text, p_online jsonb) returns jsonb language plpgsql as $$
declare l public.car_links; b public.car_bookings; v_snap jsonb; v_signs jsonb; v_pin text;
begin
  perform pg_advisory_xact_lock(hashtextextended('car-shop', 0));
  select * into l from public.car_links where token = p_token and closed_at is null;
  if not found then return mycar_open(p_token); end if;
  select * into b from public.car_bookings where id = l.booking_id;
  if b.contract_ok or b.status not in ('hold', 'booked', 'out') then return mycar_open(p_token, p_pin); end if; -- ส่งซ้ำ / จบแล้ว
  v_pin := mycar__pin(b.id, p_pin);
  if v_pin <> 'ok' then return mycar_open(p_token) || jsonb_build_object('pin', v_pin); end if;
  if car__link_state(l, b) <> 'wait' or p_key is distinct from md5(extract(epoch from l.made_at)::text || l.snap::text) then
    raise exception 'ร้านแก้ไขสัญญาหลังจากที่เปิดหน้านี้ กรุณาอ่านฉบับล่าสุดแล้วเซ็นอีกครั้ง' using errcode = 'CR409';
  end if;
  if b.status = 'hold' and b.hold_until < now() then raise exception 'เลยเวลาเก็บคิวรถแล้ว ติดต่อร้านก่อนเซ็นสัญญา'; end if; -- รถอาจถูกจองให้คนอื่นไปแล้ว
  if btrim(coalesce(p_name, '')) = '' then raise exception 'ใส่ชื่อผู้เซ็น'; end if;
  if (length(p_sign) between 21 and 100000 and p_sign ~ '^[ML0-9 .-]+$') is not true then raise exception 'เซ็นชื่อในช่องลายเซ็นก่อน'; end if;
  v_snap := l.snap || jsonb_build_object('booking', to_jsonb(b));
  v_signs := jsonb_build_object('customer', p_sign, 'shop', l.shop -> 'sign', 'names', jsonb_build_object('customer', left(btrim(p_name), 120), 'shop', l.shop -> 'name'),
    'online', jsonb_build_object('ip', left(p_online ->> 'ip', 64), 'ua', left(p_online ->> 'ua', 300), 'shop_at', l.made_at, 'shop_by', l.made_by));
  insert into public.car_contracts (id, booking_id, no, snap, signs, sha, by_name)
  values (case when exists (select 1 from public.car_contracts x where x.id = p_contract) then gen_random_uuid() else p_contract end, b.id, (select coalesce(max(x.no), 0) + 1 from public.car_contracts x where x.booking_id = b.id), v_snap, v_signs,
    encode(sha256(convert_to(v_snap::text || v_signs::text, 'UTF8')), 'hex'), 'ลูกค้าเซ็นผ่านลิงก์');
  update public.car_bookings set contract_ok = true, updated_at = clock_timestamp() where id = b.id;
  update public.car_links set snap = null, shop = null where booking_id = b.id;
  insert into public.car_logs (by_name, booking_id, car_id, customer_id, what) values ('ลูกค้าเซ็นผ่านลิงก์', b.id, b.car_id, b.customer_id, 'sign');
  return mycar_open(p_token, p_pin);
end $$;

-- p_start = ลูกค้ากดปุ่มแชร์เอง (ยินยอม) ; จุดถัดๆ ไปส่งได้จนกว่าจะกดหยุด คืนรถ หรือร้านปิดลิงก์
create or replace function public.mycar_point(p_token text, p_lat double precision, p_lng double precision, p_acc double precision, p_start boolean default false) returns jsonb language plpgsql as $$
declare l public.car_links; b public.car_bookings; v_at timestamptz;
begin
  select * into l from public.car_links where token = p_token and closed_at is null for update;
  select * into b from public.car_bookings where id = l.booking_id;
  if b.id is null or car__can_share(b) is not true or (p_start is not true and (l.share_at is null or l.share_off is not null)) then return '{"on": false}'; end if;
  if l.share_at is null or l.share_off is not null then
    update public.car_links set share_at = now(), share_off = null where booking_id = b.id;
    insert into public.car_logs (by_name, booking_id, what) values ('ลูกค้า', b.id, 'ลูกค้ากดแชร์ตำแหน่ง');
  end if;
  select max(p.at) into v_at from public.car_points p where p.booking_id = b.id;
  if (v_at > clock_timestamp() - interval '20 seconds') is not true then
    insert into public.car_points (booking_id, lat, lng, acc) values (b.id, p_lat, p_lng, least(greatest(round(coalesce(p_acc, 0)), 0), 100000)) returning at into v_at;
    delete from public.car_points where booking_id = b.id and id <= (select p.id from public.car_points p where p.booking_id = b.id order by p.id desc offset 3000 limit 1);
  end if;
  return jsonb_build_object('on', true, 'at', v_at);
end $$;
create or replace function public.mycar_stop(p_token text) returns jsonb language plpgsql as $$
declare v uuid;
begin
  update public.car_links set share_off = now() where token = p_token and share_at is not null and share_off is null returning booking_id into v;
  if v is not null then insert into public.car_logs (by_name, booking_id, what) values ('ลูกค้า', v, 'ลูกค้าหยุดแชร์ตำแหน่ง'); end if;
  return '{"on": false}';
end $$;

select public.car__my_grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select 1 as "ลำดับ", 'หน้าลูกค้า: เรียกได้เฉพาะเซิร์ฟเวอร์ของแอป' as "รายการ", public.car__my_ok(6) as "ผล";
