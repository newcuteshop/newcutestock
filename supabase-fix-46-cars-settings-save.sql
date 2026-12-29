-- supabase-fix-46-cars-settings-save.sql : ร้านเช่ารถ แก้ปุ่ม "บันทึก" หน้าตั้งค่า (29/12/2569)
-- อาการ: กดบันทึกแล้วขึ้น "UPDATE requires a WHERE clause" (Supabase ไม่ยอมให้แก้ตารางโดยไม่บอกว่าแถวไหน)
-- รันหลัง fix-39 ; รันซ้ำได้ ; แก้ฟังก์ชันเดียว ไม่แตะข้อมูลที่มีอยู่
begin;
do $$ begin
  if to_regprocedure('public.car_save_settings(jsonb)') is null then raise exception 'ต้องรัน supabase-fix-39-cars.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)'; end if;
end $$;

-- เหมือนเดิมทุกอย่าง เพิ่มแค่ where id = 1 (ตารางนี้มีแถวเดียว) ; สิทธิ์เรียกใช้เดิมยังอยู่
create or replace function public.car_save_settings(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  perform car__need('car_manage');
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'ข้อมูลตั้งค่าไม่ถูกต้อง'; end if;
  update public.car_settings set data = jsonb_strip_nulls(data || p), updated_at = now() where id = 1 returning data into r;
  perform car__log(null, null, null, 'แก้การตั้งค่าร้าน', to_jsonb(array(select jsonb_object_keys(p))));
  return r;
end $$;
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select 1 as "ลำดับ", 'บันทึกตั้งค่าร้านเช่ารถ' as "รายการ",
  case when p.prosrc like '%where id = 1%' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')
    and not has_function_privilege('anon', p.oid, 'execute') and (select count(*) from public.car_settings where id = 1) = 1
  then 'ถูกต้อง' else 'ยังไม่ถูกต้อง แจ้งผู้ดูแล' end as "ผล"
from pg_proc p where p.oid = 'public.car_save_settings(jsonb)'::regprocedure;
