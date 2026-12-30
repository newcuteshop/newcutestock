-- supabase-fix-48-cars-contract-fresh.sql : ร้านเช่ารถ สัญญาต้องเป็นข้อมูลล่าสุดเสมอ + เปิดให้เซ็นใหม่ได้เอง (30/12/2569)
-- รันหลัง fix-47 ; รันซ้ำได้ ; ไม่แตะข้อมูลที่มีอยู่ ; ถ้ารัน fix-41, 43, 44 หรือ 47 ซ้ำ ต้องรันไฟล์นี้ตาม
-- สัญญาที่ส่งไว้ก่อนรันและลูกค้ายังไม่เซ็น = ขึ้นให้ส่งฉบับใหม่ 1 ครั้ง
begin;
do $$ begin
  if to_regprocedure('public.car__slips(uuid)') is null then raise exception 'ต้องรัน supabase-fix-47-cars-slips.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)'; end if;
end $$;

-- ข้อมูลที่เปลี่ยนแล้วสัญญาที่ส่งไปใช้ไม่ได้ (รอลูกค้าเซ็น = ต้องส่งใหม่) : ของใบเช่าและลูกค้าเหมือน fix-44 + ตัวรถ + ผู้ให้เช่า
-- ส่วนหลังเครื่องหมาย - คือ สถานที่ เบอร์ อีเมล ใบขับขี่ ผู้ติดต่อฉุกเฉิน : เปลี่ยนตอนรอเซ็น = ส่งใหม่ ; เปลี่ยนหลังเซ็น = เรื่องปกติ ไม่ขึ้นเตือน
-- ไม่รวมวันหมดอายุภาษี/พ.ร.บ./ประกัน เลขไมล์ และข้อสัญญา : เปลี่ยนแล้วฉบับที่ส่งไปยังถูกต้องตามวันที่ส่ง
create or replace function public.car__terms(b public.car_bookings) returns text language sql stable as $$
  select md5(jsonb_build_array(b.car_id, b.customer_id, extract(epoch from b.start_at), extract(epoch from b.end_at), b.days, b.day_price, b.discount, b.extras,
    b.deposit, b.km_per_day, b.over_km_fee, b.late_fee_hour, b.deductible, b.drivers,
    (select jsonb_build_array(c.kind, c.name, c.id_no, c.contact_name, c.address, c.license_no) from public.car_customers c where c.id = b.customer_id),
    (select jsonb_build_array(c.plate, c.province, c.brand, c.model, c.year, c.color, c.vin, c.engine_no, c.engine_size, c.ins_company, c.ins_policy, c.ins_class) from public.car_cars c where c.id = b.car_id),
    (select jsonb_agg(coalesce(s.data ->> x, '') order by x) from public.car_settings s, unnest(array['shop_name', 'lessor_name', 'lessor_id_no', 'lessor_address', 'phone', 'email', 'signer']) x))::text)
    || '-' || md5(jsonb_build_array(b.pickup_place, b.return_place, b.dest,
      (select jsonb_build_array(c.phone, c.phone2, c.email, c.license_kind, c.license_day, c.license_exp, c.sos_name, c.sos_phone) from public.car_customers c where c.id = b.customer_id))::text)
$$;

-- ข้อมูลรถและร้านที่ใช้พิมพ์สัญญา ส่งไปกับใบเช่าทุกครั้ง หน้าที่เปิดค้างไว้จะได้ไม่ใช้ของเก่า (ลายเซ็นร้านรูปใหญ่ ไม่ส่ง)
create or replace function public.car__who(p_car uuid) returns jsonb language sql stable as $$
  select jsonb_build_object('shop', (select s.data - 'sign_name' - 'sign_ink' from public.car_settings s),
    'car', (select jsonb_build_object('plate', c.plate, 'province', c.province, 'brand', c.brand, 'model', c.model, 'year', c.year, 'color', c.color, 'gear', c.gear, 'fuel', c.fuel, 'vin', c.vin,
      'engine_no', c.engine_no, 'engine_size', c.engine_size, 'odo', c.odo, 'ins_company', c.ins_company, 'ins_policy', c.ins_policy, 'ins_class', c.ins_class, 'ins_due', c.ins_due, 'tax_due', c.tax_due, 'prb_due', c.prb_due)
      from public.car_cars c where c.id = p_car))
$$;
-- รหัสของข้อมูลทั้งชุด : ส่วนหน้า = car__terms ส่วนหลัง = รถและร้านทั้งหมดที่พิมพ์ในสัญญา
create or replace function public.car__seen(b public.car_bookings) returns text language sql stable as $$
  select car__terms(b) || '.' || md5(car__who(b.car_id)::text)
$$;
-- หน้าจอรุ่นก่อนไม่ส่งรหัสมา = ผ่านแบบเดิม
create or replace function public.car__fresh(b public.car_bookings, p_snap jsonb) returns void language plpgsql stable as $$
begin
  if p_snap ->> 'seen' <> car__seen(b) then raise exception 'ข้อมูลรถ ร้าน หรือลูกค้าเพิ่งถูกแก้ อ่านสัญญาฉบับล่าสุดก่อน' using errcode = 'CR409'; end if;
end $$;

-- เพิ่มในฟังก์ชันเดิม (แก้เฉพาะจุดที่ระบุ จุดอื่นเหมือนเดิมทุกตัวอักษร)
do $$ declare x record; d text; begin
  for x in select * from (values
    ('public.car_booking(uuid)', $a$'slips', car__slips(b.id),$a$, $a$'who', car__who(b.car_id), 'seen', car__seen(b), 'sign_old', coalesce(b.contract_ok and (select split_part(k.snap ->> 'seen', '-', 1) <> split_part(car__terms(b), '-', 1) from public.car_contracts k where k.booking_id = b.id order by k.no desc limit 1), false), 'slips', car__slips(b.id),$a$),
    ('public.car_link_make(uuid,jsonb,jsonb,timestamptz)', $a$  insert into public.car_links (booking_id, token) values$a$, $a$  perform car__fresh(b, p_snap);
  insert into public.car_links (booking_id, token) values$a$),
    ('public.car_sign(uuid,uuid,jsonb,jsonb,timestamptz)', $a$  v_snap := p_snap || jsonb_build_object('booking', to_jsonb(b));$a$, $a$  perform car__fresh(b, p_snap);
  v_snap := p_snap || jsonb_build_object('booking', to_jsonb(b));$a$),
    ('public.car_customer_docs(uuid,jsonb)', $a$array['id_no', 'address',$a$, $a$array['phone', 'contact_name', 'id_no', 'address',$a$)
  ) v(f, was, new) loop
    d := pg_get_functiondef(x.f::regprocedure);
    if strpos(d, x.new) = 0 then
      if (length(d) - length(replace(d, x.was, ''))) <> length(x.was) then raise exception 'ฟังก์ชัน % ไม่ตรงกับที่คาดไว้ แจ้งผู้ดูแล (ยังไม่ได้แก้อะไรในฐานข้อมูล)', x.f; end if;
      execute replace(d, x.was, x.new);
    end if;
  end loop;
end $$;

-- เซ็นไปแล้วแต่ข้อมูลในสัญญาผิด: เปิดให้ส่งฉบับใหม่หรือเซ็นที่ร้านใหม่ ; ฉบับเดิมยังเก็บไว้ทุกตัวอักษร
create or replace function public.car_resign(p_id uuid, p_reason text, p_seen timestamptz) returns jsonb language plpgsql as $$
declare b public.car_bookings;
begin
  perform car__lock();
  select * into b from public.car_bookings where id = p_id;
  if b.status is null or b.status not in ('hold', 'booked', 'out') then raise exception 'ใบเช่านี้จบแล้ว ให้เซ็นสัญญาใหม่ไม่ได้'; end if;
  if not b.contract_ok then return car_booking(p_id); end if; -- ส่งซ้ำ
  if p_seen is distinct from b.updated_at then raise exception 'ข้อมูลใบเช่าเปลี่ยนไปแล้ว โหลดหน้าใหม่แล้วกดอีกครั้ง' using errcode = 'CR409'; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'ใส่เหตุผลที่ให้เซ็นใหม่'; end if;
  update public.car_bookings set contract_ok = false, updated_at = clock_timestamp() where id = p_id;
  update public.car_links set snap = null, shop = null where booking_id = p_id; -- ฉบับที่ค้างอยู่ในลิงก์ก็เป็นข้อมูลเดิม
  perform car__log(p_id, b.car_id, b.customer_id, 'ให้ลูกค้าเซ็นสัญญาใหม่', jsonb_build_object('reason', left(btrim(p_reason), 300)));
  return car_booking(p_id);
end $$;

select public.car__grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select 1 as "ลำดับ", 'ส่งและเซ็นสัญญาได้เฉพาะข้อมูลล่าสุด' as "รายการ",
  case when pg_get_functiondef('public.car_link_make(uuid,jsonb,jsonb,timestamptz)'::regprocedure) like '%car\_\_fresh(b, p\_snap)%' and pg_get_functiondef('public.car_sign(uuid,uuid,jsonb,jsonb,timestamptz)'::regprocedure) like '%car\_\_fresh(b, p\_snap)%'
    and pg_get_functiondef('public.car_booking(uuid)'::regprocedure) like '%car\_\_seen(b)%' and pg_get_functiondef('public.car__terms(public.car_bookings)'::regprocedure) like '%lessor\_id\_no%' then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end as "ผล"
union all
select 2, 'พนักงานร้านเปิดให้ลูกค้าเซ็นใหม่ได้ คนนอกทำไม่ได้',
  case when has_function_privilege('authenticated', 'public.car_resign(uuid,text,timestamptz)', 'execute') and not has_function_privilege('anon', 'public.car_resign(uuid,text,timestamptz)', 'execute')
    and not has_function_privilege('authenticated', 'public.car__who(uuid)', 'execute') and not has_function_privilege('authenticated', 'public.car__seen(public.car_bookings)', 'execute') then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end
order by 1;
