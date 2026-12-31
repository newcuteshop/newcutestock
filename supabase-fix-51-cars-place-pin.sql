-- supabase-fix-51-cars-place-pin.sql : ร้านเช่ารถ จุดรับ-คืนรถที่ร้านปักหมุดบนแผนที่ (31/12/2569)
-- รันหลัง fix-50 ; รันซ้ำได้ ; เปลี่ยนเฉพาะฟังก์ชันหน้าลูกค้า ไม่แก้และไม่ลบข้อมูลที่มีอยู่
-- ถ้ารัน fix-45 ซ้ำทีหลัง ให้รัน 47 48 49 50 แล้วรันไฟล์นี้ซ้ำด้วย
begin;
do $$ begin
  if to_regprocedure('public.mycar_open(text,text,boolean)') is null or to_regprocedure('public.car_video_room()') is null then
    raise exception 'ต้องรันไฟล์ fix-39 ถึง fix-50 ให้ครบก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end $$;

-- จุดที่ร้านตั้งไว้เอง = บอกลูกค้าได้เลยไม่ต้องใส่เบอร์ ; ใบเดิมที่มีแค่ชื่อจุดนั้น ได้หมุดล่าสุดของร้านไปด้วย ; ที่อื่น (อาจเป็นบ้านลูกค้า) = null
create or replace function public.car__place_open(p_place text, p_places jsonb) returns text language sql immutable as $$
  select case when p_place = '' or p_places ? p_place then p_place else (
    select x.v from jsonb_array_elements_text(case when jsonb_typeof(p_places) = 'array' then p_places else '[]' end) with ordinality x(v, n)
    where btrim(regexp_replace(x.v, 'https?://\S+', '')) = btrim(p_place) and btrim(p_place) <> '' order by x.n limit 1) end
$$;

do $$
declare d text := pg_get_functiondef('public.mycar_open(text,text,boolean)'::regprocedure); w text; k text;
begin
  if strpos(d, 'car__place_open') = 0 then
    foreach k in array array['pickup_place', 'return_place'] loop
      w := replace($a$case when v_all or b.@ = '' or s -> 'places' ? b.@ then b.@ end$a$, '@', k);
      if length(d) - length(replace(d, w, '')) <> length(w) then raise exception 'ฟังก์ชันหน้าลูกค้าไม่ตรงกับที่คาดไว้ แจ้งผู้ดูแล (ยังไม่ได้แก้อะไร)'; end if;
      d := replace(d, w, replace($a$coalesce(car__place_open(b.@, s -> 'places'), case when v_all then b.@ end)$a$, '@', k));
    end loop;
    execute d;
  end if;
end $$;

select public.car__grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select 1 as "ลำดับ", 'หน้าลูกค้า: จุดของร้านที่ปักหมุดแล้วเปิดแผนที่ได้' as "รายการ",
  case when pg_get_functiondef('public.mycar_open(text,text,boolean)'::regprocedure) like '%car\_\_place\_open(b.pickup\_place%car\_\_place\_open(b.return\_place%'
    and not has_function_privilege('anon', 'public.car__place_open(text,jsonb)', 'execute')
    and has_function_privilege('service_role', 'public.mycar_open(text,text,boolean)', 'execute') and not has_function_privilege('anon', 'public.mycar_open(text,text,boolean)', 'execute')
    then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end as "ผล";
