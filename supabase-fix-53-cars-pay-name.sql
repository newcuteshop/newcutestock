-- supabase-fix-53-cars-pay-name.sql : ร้านเช่ารถ ชื่อบัญชีใต้ QR ในลิงก์ลูกค้าก่อนส่งสัญญา และข้อความประวัติของรูปบัตร (31/12/2569)
-- รันหลัง fix-52 ; รันซ้ำได้ ; เปลี่ยนเฉพาะฟังก์ชัน ไม่แก้และไม่ลบข้อมูลที่มีอยู่
-- ถ้ารัน fix-41 หรือ fix-45 ซ้ำทีหลัง ให้รัน 47 48 49 50 51 แล้วรันไฟล์นี้ซ้ำด้วย
begin;
do $$ begin
  if to_regprocedure('public.mycar_open(text,text,boolean)') is null or to_regprocedure('public.car__place_open(text,jsonb)') is null or to_regprocedure('public.car_customer_docs(uuid,jsonb)') is null then
    raise exception 'ต้องรันไฟล์ fix-39 ถึง fix-52 ให้ครบก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end $$;

-- แก้เฉพาะจุดที่ระบุ จุดอื่นเหมือนเดิมทุกตัวอักษร
do $$ declare x record; d text; begin
  for x in select * from (values
    -- ชื่อบัญชีจากตั้งค่า ใช้เมื่อยังไม่มีสัญญา ; สัญญาที่ส่งหรือเซ็นแล้วใช้ชื่อในสัญญาตามเดิม
    ('public.mycar_open(text,text,boolean)', $a$      || coalesce(case when v_state = 'wait' then l.snap else k.snap end -> 'terms', '{}')$a$,
     $a$      || case when coalesce(s ->> 'promptpay', '') <> '' and coalesce(s ->> 'promptpay_name', '') <> '' then jsonb_build_object('pay_to', jsonb_build_object('id', s -> 'promptpay', 'name', s -> 'promptpay_name')) else '{}' end
      || coalesce(case when v_state = 'wait' then l.snap else k.snap end -> 'terms', '{}')$a$),
    -- เอารูปออกเคยถูกบันทึกในประวัติว่า "เพิ่มเอกสาร"
    ('public.car_customer_docs(uuid,jsonb)', $a$perform car__log(p_id, null, c, 'เพิ่มเอกสารลูกค้า');$a$,
     $a$perform car__log(p_id, null, c, case when jsonb_typeof(p -> 'id_photo') = 'null' then 'เอารูปบัตรลูกค้าออก' when jsonb_typeof(p -> 'license_photo') = 'null' then 'เอารูปใบขับขี่ลูกค้าออก' else 'เพิ่มหรือแก้ข้อมูลจากบัตรลูกค้า' end);$a$)
  ) v(f, was, new) loop
    d := pg_get_functiondef(x.f::regprocedure);
    if strpos(d, x.new) = 0 then
      if length(d) - length(replace(d, x.was, '')) <> length(x.was) then raise exception 'ฟังก์ชัน % ไม่ตรงกับที่คาดไว้ แจ้งผู้ดูแล (ยังไม่ได้แก้อะไรในฐานข้อมูล)', x.f; end if;
      execute replace(d, x.was, x.new);
    end if;
  end loop;
end $$;

select public.car__grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select 1 as "ลำดับ", 'หน้าลูกค้า: เห็นชื่อบัญชีใต้ QR ก่อนส่งสัญญา' as "รายการ",
  case when strpos(pg_get_functiondef('public.mycar_open(text,text,boolean)'::regprocedure), $a$'name', s -> 'promptpay_name'$a$) > 0
    and has_function_privilege('service_role', 'public.mycar_open(text,text,boolean)', 'execute') and not has_function_privilege('anon', 'public.mycar_open(text,text,boolean)', 'execute')
    then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end as "ผล"
union all
select 2, 'ประวัติ: บอกว่าเอารูปบัตรออก', case when strpos(pg_get_functiondef('public.car_customer_docs(uuid,jsonb)'::regprocedure), 'เอารูปบัตรลูกค้าออก') > 0
    and not has_function_privilege('anon', 'public.car_customer_docs(uuid,jsonb)', 'execute') then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end
order by 1;
