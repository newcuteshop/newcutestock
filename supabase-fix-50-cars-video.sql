-- supabase-fix-50-cars-video.sql : ร้านเช่ารถ วิดีโอรอบคันตอนส่งรถและรับรถคืน + ค่ารอยใหม่ที่ตกลงไว้ (31/12/2569)
-- รันหลัง fix-49 ; รันซ้ำได้ ; เพิ่มที่เก็บวิดีโอและฟังก์ชัน ไม่แก้และไม่ลบข้อมูลที่มีอยู่
-- ถ้ารัน fix-42 หรือ fix-44 ซ้ำทีหลัง ให้รันไฟล์นี้ซ้ำด้วย
begin;
do $$ begin
  if to_regprocedure('public.car_job_files()') is null or to_regprocedure('public.car__rule_keep()') is null or to_regprocedure('public.car_info_ok(uuid,timestamptz)') is null then
    raise exception 'ต้องรันไฟล์ fix-39 ถึง fix-49 ให้ครบก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end $$;

-- ที่เก็บวิดีโอ (ส่วนตัว) แยกจากรูป : rent/<ใบเช่า>/<ไฟล์> ไม่เกิน 50 MB ต่อคลิป
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('car-video', 'car-video', false, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- พื้นที่รวมทุกร้านใกล้เต็ม = ไม่รับวิดีโอเพิ่ม (เต็มจริงแล้ว Supabase ระงับทั้งโปรเจกต์ ทุกร้านจะใช้ไม่ได้) ; เปลี่ยนแพ็กเกจแล้วแก้ตัวเลขที่นี่ที่เดียว
create or replace function public.car__video_max() returns bigint language sql immutable as $$ select 900000000::bigint $$;
create or replace function public.car__video_used() returns bigint language sql stable as $$
  select coalesce(sum(case when o.metadata ->> 'size' ~ '^[0-9]{1,15}$' then (o.metadata ->> 'size')::bigint end), 0)::bigint from storage.objects o
$$;
create or replace function public.car_video_room() returns boolean language sql stable as $$ select public.car__video_used() < public.car__video_max() $$;

-- พนักงานร้านเห็นทุกคลิป คนส่งรถเห็นและส่งได้เฉพาะงานช่วงนี้ ลบได้เฉพาะผู้จัดการ
drop policy if exists "car_video_select" on storage.objects;
create policy "car_video_select" on storage.objects for select to authenticated using (bucket_id = 'car-video'
  and ((select public.car_staff()) or split_part(name, '/', 2) = any ((select public.car_job_files())::text[])));
drop policy if exists "car_video_insert" on storage.objects;
create policy "car_video_insert" on storage.objects for insert to authenticated with check (bucket_id = 'car-video'
  and name ~ '^rent/[0-9a-f-]{36}/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$' and (select public.car_video_room())
  and ((select public.car_staff()) or split_part(name, '/', 2) = any ((select public.car_job_files())::text[])));
drop policy if exists "car_video_delete" on storage.objects;
create policy "car_video_delete" on storage.objects for delete to authenticated using (bucket_id = 'car-video' and (select public.car_manager()));

-- แนบคลิปหลังกดยืนยันแล้ว (สัญญาณอ่อน คลิปส่งถึงทีหลัง หรือถ่ายไว้ในเครื่องก่อน) : เพิ่มได้อย่างเดียว บอกเวลาที่แนบและคนแนบ
create or replace function public.car_video_add(p_id uuid, p_to text, p jsonb) returns jsonb language plpgsql as $$
declare b public.car_bookings; i jsonb; v jsonb; f text := p ->> 'path';
begin
  perform car__lock('car_drive');
  select * into b from public.car_bookings where id = p_id;
  if not found or not car__sees(b) then raise exception 'ใบเช่านี้ไม่ใช่งานส่ง-รับรถช่วงนี้' using errcode = 'P0002'; end if;
  i := case p_to when 'out' then b.out_info when 'done' then b.in_info end;
  if i is null then raise exception '%', case p_to when 'done' then 'ใบเช่านี้ยังไม่ได้รับรถคืน' else 'ใบเช่านี้ยังไม่ได้ส่งรถ' end; end if;
  v := case when jsonb_typeof(i -> 'videos') = 'array' then i -> 'videos' else '[]' end;
  if v @> jsonb_build_array(jsonb_build_object('path', f)) then return car_booking(p_id); end if; -- ส่งซ้ำ
  if not exists (select 1 from storage.objects o where o.bucket_id = 'car-video' and o.name = f and split_part(o.name, '/', 2) = p_id::text) then
    raise exception 'ไม่พบวิดีโอในระบบ ส่งอีกครั้ง';
  end if;
  if jsonb_array_length(v) >= 6 then raise exception 'แนบวิดีโอได้ไม่เกิน 6 คลิป'; end if;
  i := i || jsonb_build_object('videos', v || jsonb_strip_nulls(jsonb_build_object('path', f, 'at', now(), 'by', car__me(), 'late', true,
    'sec', case when jsonb_typeof(p -> 'sec') = 'number' then p -> 'sec' end)));
  update public.car_bookings set out_info = case p_to when 'out' then i else out_info end, in_info = case p_to when 'done' then i else in_info end where id = p_id;
  perform car__log(p_id, b.car_id, b.customer_id, case p_to when 'out' then 'แนบวิดีโอตอนส่งรถเพิ่ม' else 'แนบวิดีโอตอนรับคืนเพิ่ม' end);
  return car_booking(p_id);
end $$;

-- คลิปที่ลบได้ (ดูรายการเท่านั้น ลบจริงเมื่อผู้จัดการกดในหน้ารายงาน) : ใบที่จบแล้ว เงินลงตัวแล้ว และเก่ากว่าจำนวนวันที่เลือก
create or replace function public.car_video_old(p_days int default 90) returns jsonb language plpgsql stable as $$
begin
  perform car__need('car_manage');
  return (select jsonb_build_object('used', car__video_used(), 'max', car__video_max(), 'all_n', count(*), 'all_size', coalesce(sum(x.size), 0),
      'old', coalesce(jsonb_agg(jsonb_build_object('path', x.name, 'size', x.size) order by x.created_at) filter (where x.old), '[]'))
    from (select o.name, o.created_at, coalesce((o.metadata ->> 'size')::bigint, 0) size,
        o.created_at < now() - make_interval(days => greatest(30, coalesce(p_days, 90))) and (b.id is null or (b.status in ('done', 'cancelled')
          and coalesce(b.in_at, b.updated_at) < now() - make_interval(days => greatest(30, coalesce(p_days, 90))) and s.held = 0 and (b.status = 'cancelled' or abs(b.total - s.paid) < 0.01))) old
      from storage.objects o left join public.car_bookings b on b.id::text = split_part(o.name, '/', 2) left join lateral car__sum(b.id) s on true
      where o.bucket_id = 'car-video') x);
end $$;

-- ค่ารอยใหม่ที่ลูกค้าตกลงตอนรับรถ อยู่กับใบเช่านั้นเสมอ (หน้าลูกค้าอ่านจาก rule) ; ที่เหลือเหมือน fix-44
create or replace function public.car__rule_keep() returns trigger language plpgsql as $$
declare t jsonb := (select x.snap -> 'terms' from public.car_contracts x where x.booking_id = new.id order by x.no desc limit 1);
begin
  if jsonb_typeof(t -> 'grace_hours') = 'number' and jsonb_typeof(t -> 'late_day_after') = 'number' and jsonb_typeof(t -> 'energy_fee') = 'number' then
    new.out_info := new.out_info || jsonb_build_object('rule', jsonb_build_object('grace_hours', t -> 'grace_hours', 'late_day_after', t -> 'late_day_after', 'energy_fee', t -> 'energy_fee')
      || case when jsonb_typeof(new.out_info -> 'scratch_fee') = 'number' then jsonb_build_object('scratch_fee', new.out_info -> 'scratch_fee') else '{}' end);
  end if;
  return new;
end $$;

-- รายงานพื้นที่เก็บไฟล์นับวิดีโอด้วย (แก้เฉพาะจุดนี้ ที่เหลือของฟังก์ชันเหมือนเดิม)
do $$
declare d text := pg_get_functiondef('public.car_report(date,date)'::regprocedure); w text := $a$o.bucket_id in ('car-public', 'car-files')$a$;
begin
  if strpos(d, '''car-video''') = 0 then
    if length(d) - length(replace(d, w, '')) <> length(w) then raise exception 'ฟังก์ชันรายงานไม่ตรงกับที่คาดไว้ แจ้งผู้ดูแล (ยังไม่ได้แก้อะไรในฐานข้อมูล)'; end if;
    execute replace(d, w, $a$o.bucket_id in ('car-public', 'car-files', 'car-video')$a$);
  end if;
end $$;

-- หน้าลูกค้า: ใบที่ส่งรถก่อนรันไฟล์นี้ก็เห็นข้อตกลงค่ารอยที่เซ็นไว้ (แก้เฉพาะจุดนี้)
do $$
declare d text := pg_get_functiondef('public.mycar_open(text,text,boolean)'::regprocedure); w text := $a$|| coalesce(b.out_info -> 'rule', '{}')$a$;
begin
  if strpos(d, 'scratch_fee') = 0 then
    if length(d) - length(replace(d, w, '')) <> length(w) then raise exception 'ฟังก์ชันหน้าลูกค้าไม่ตรงกับที่คาดไว้ แจ้งผู้ดูแล (ยังไม่ได้แก้อะไร)'; end if;
    execute replace(d, w, w || $a$ || jsonb_strip_nulls(jsonb_build_object('scratch_fee', b.out_info -> 'scratch_fee'))$a$);
  end if;
end $$;

select public.car__grants();
commit;
notify pgrst, 'reload schema';

-- ตรวจผล
select 1 as "ลำดับ", 'ที่เก็บวิดีโอ (ส่วนตัว)' as "รายการ",
  case when exists (select 1 from storage.buckets where id = 'car-video' and not public and file_size_limit = 52428800)
    and (select count(*) from pg_policies where schemaname = 'storage' and policyname like 'car\_video\_%') = 3 then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end as "ผล"
union all
select 2, 'แนบวิดีโอและค่ารอยใหม่',
  case when has_function_privilege('authenticated', 'public.car_video_add(uuid,text,jsonb)', 'execute') and not has_function_privilege('anon', 'public.car_video_add(uuid,text,jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.car_video_old(int)', 'execute') and has_function_privilege('authenticated', 'public.car_video_room()', 'execute') and pg_get_functiondef('public.car__rule_keep()'::regprocedure) like '%scratch\_fee%'
    and pg_get_functiondef('public.car_report(date,date)'::regprocedure) like '%car-video%'
    and pg_get_functiondef('public.mycar_open(text,text,boolean)'::regprocedure) like '%scratch\_fee%' then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end
order by 1;
