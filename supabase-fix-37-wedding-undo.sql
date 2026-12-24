-- supabase-fix-37-wedding-undo.sql : ปุ่ม "ยกเลิกถ่ายเสร็จ" และ "ยกเลิกส่งงาน" ในหน้างานของ b.oncloud (24/12/2569) — รันหลัง fix-07
-- สร้าง/แทนฟังก์ชันเท่านั้น ไม่แก้งาน เงิน มัดจำ หรือรายการส่งงานที่มีอยู่ ; รันซ้ำได้ ; ถ้ารัน fix-07 ซ้ำ ต้องรันไฟล์นี้ตาม
-- กดได้เฉพาะผู้จัดการ b.oncloud (เหมือน "เปิดงานใหม่") ; ทุกแถวของผลต้องขึ้น "ถูกต้อง"
begin;

do $$ begin
  if num_nulls(to_regprocedure('public.wed_mark_shot(uuid, boolean)'), to_regprocedure('public.wed_mark_delivered(uuid)'),
     to_regprocedure('public.wed_booking_json(uuid)')) > 0 then
    raise exception 'ต้องรัน supabase-fix-07-wedding.sql ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end $$;

-- ถ่ายเสร็จ — คัดลอกจาก fix-07 ทุกบรรทัด + จดว่ากดครั้งนี้เปลี่ยนคิวไหนบ้าง (บรรทัด "fix-37") เพื่อยกเลิกกลับได้ตรงคิว
create or replace function public.wed_mark_shot(p_booking_id uuid, p_force boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.wed_bookings;
  v_today date := public.pos_bkk_today();
  v_future integer;
  v_done integer;
  v_ids jsonb; -- fix-37
begin
  perform public.wed_require(false);
  perform public.wed_expire_holds();
  b := public.wed_lock_booking(p_booking_id);
  if b.status = 'in_production' then
    return public.wed_booking_json(b.id) || jsonb_build_object('already', true);
  end if;
  if b.status <> 'confirmed' then
    raise exception 'บันทึกถ่ายเสร็จได้เฉพาะงานที่ยืนยันแล้ว (สถานะตอนนี้: %)', public.wed_status_label(b.status);
  end if;
  select count(*) into v_future from public.wed_sessions as ss
   where ss.booking_id = b.id and ss.status = 'scheduled' and (ss.date is null or ss.date > v_today);
  if v_future > 0 and not coalesce(p_force, false) then
    raise exception 'ยังมีคิวงานที่ยังไม่ถึงวันหรือยังไม่ระบุวัน % คิว — ต้องกดยืนยันแบบบังคับ', v_future
      using hint = 'wed_future_sessions';
  end if;
  with u as ( -- fix-37
    update public.wed_sessions as ss
       set status = 'done'
     where ss.booking_id = b.id and ss.status = 'scheduled'
       and (coalesce(p_force, false) or (ss.date is not null and ss.date <= v_today))
    returning ss.id)
  select count(*), coalesce(jsonb_agg(u.id), '[]'::jsonb) into v_done, v_ids from u; -- fix-37
  update public.wed_bookings as x set status = 'in_production', shot_at = now() where x.id = b.id;
  perform public.wed_make_deliverables(b.id);
  perform public.wed_log(b.id, 'mark_shot', jsonb_build_object('sessions_done', v_done, 'future_sessions', v_future,
                                                              'forced', coalesce(p_force, false) and v_future > 0,
                                                              'session_ids', v_ids)); -- fix-37
  perform public.wed_sync_delivered(b.id);
  return public.wed_booking_json(b.id) || jsonb_build_object('already', false);
end;
$$;

-- ยกเลิกถ่ายเสร็จ (ถ่ายเสร็จ รอส่งงาน → ยืนยันแล้ว) — คิวที่ปุ่มถ่ายเสร็จเปลี่ยนไว้กลับเป็น "รอถ่าย" ; คิวที่ตั้งเป็นถ่ายแล้วเองไม่แตะ
--   ส่งครบทุกรายการตั้งแต่ก่อนกดถ่ายเสร็จ = กดครั้งเดียวข้ามไป "ส่งงานแล้ว" (เวลาถ่าย = เวลาส่งพอดี) → ยกเลิกกลับได้ในขั้นเดียว
create or replace function public.wed_unmark_shot(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.wed_bookings;
  d jsonb;
  v_n integer;
  v_del integer;
begin
  perform public.wed_require(true);
  b := public.wed_lock_booking(p_booking_id);
  if b.status = 'confirmed' then
    return public.wed_booking_json(b.id) || jsonb_build_object('already', true);
  end if;
  if b.status = 'delivered' and b.delivered_at is distinct from b.shot_at then
    raise exception 'งานนี้บันทึกส่งงานแล้ว — กด "ยกเลิกส่งงาน" ก่อน แล้วค่อยยกเลิกถ่ายเสร็จ';
  end if;
  if b.status not in ('in_production', 'delivered') then
    raise exception 'ยกเลิกถ่ายเสร็จได้เฉพาะงานที่ถ่ายเสร็จ รอส่งงาน (สถานะตอนนี้: %)', public.wed_status_label(b.status);
  end if;
  select l.detail into d from public.wed_logs as l where l.booking_id = b.id and l.action = 'mark_shot' order by l.id desc limit 1;
  -- กดไว้ก่อนมีไฟล์นี้ (จดแค่จำนวน ไม่ได้จดคิว): คืนคิวที่วันหลังสุดตามจำนวนนั้น (คิวที่ตั้งเองไว้ก่อนคือคิวที่ถ่ายไปก่อน)
  update public.wed_sessions as ss
     set status = 'scheduled'
   where ss.booking_id = b.id and ss.status = 'done'
     and case when d ? 'session_ids' then d -> 'session_ids' ? ss.id::text
              else ss.id in (select z.id from public.wed_sessions as z where z.booking_id = b.id and z.status = 'done'
                              order by z.date desc nulls first, z.start_time desc nulls last, z.sort_order desc
                              limit (d ->> 'sessions_done')::integer) end;
  get diagnostics v_n = row_count;
  -- งานที่ไม่มีรายการส่งงานเลย ปุ่มถ่ายเสร็จสร้างให้ตามแพ็กเกจ (เวลาสร้าง = เวลากดพอดี) → เอาออกเฉพาะที่ยังไม่มีใครแก้ ; กดใหม่ก็สร้างให้ใหม่
  delete from public.wed_deliverables as x
   where x.booking_id = b.id and x.created_at = b.shot_at and x.updated_at = x.created_at and x.status = 'pending';
  get diagnostics v_del = row_count;
  update public.wed_bookings as x set status = 'confirmed', shot_at = null, delivered_at = null where x.id = b.id;
  perform public.wed_log(b.id, 'unmark_shot', jsonb_build_object('sessions_back', v_n, 'items_removed', v_del, 'shot_at', b.shot_at));
  return public.wed_booking_json(b.id) || jsonb_build_object('already', false);
end;
$$;

-- ยกเลิกส่งงาน (ส่งงานแล้ว → ถ่ายเสร็จ รอส่งงาน)
create or replace function public.wed_unmark_delivered(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.wed_bookings;
  v_total integer;
  v_open integer;
begin
  perform public.wed_require(true);
  b := public.wed_lock_booking(p_booking_id);
  if b.status = 'in_production' then
    return public.wed_booking_json(b.id) || jsonb_build_object('already', true);
  end if;
  if b.status = 'completed' then
    raise exception 'งานนี้ปิดแล้ว — กด "เปิดงานใหม่" ก่อน แล้วค่อยยกเลิกส่งงาน';
  end if;
  if b.status <> 'delivered' then
    raise exception 'ยกเลิกส่งงานได้เฉพาะงานที่ส่งงานแล้ว (สถานะตอนนี้: %)', public.wed_status_label(b.status);
  end if;
  select count(*), count(*) filter (where x.status <> 'delivered') into v_total, v_open
    from public.wed_deliverables as x where x.booking_id = b.id;
  if v_total > 0 and v_open = 0 then
    raise exception 'ทุกรายการใน "งานที่ต้องส่ง" เป็น "ส่งแล้ว" — เปลี่ยนรายการที่ยังไม่ได้ส่งจริงกลับก่อน แล้วงานจะกลับเป็นรอส่งงานเอง';
  end if;
  update public.wed_bookings as x set status = 'in_production', delivered_at = null where x.id = b.id;
  perform public.wed_log(b.id, 'unmark_delivered', jsonb_build_object('delivered_at', b.delivered_at, 'open', v_open));
  return public.wed_booking_json(b.id) || jsonb_build_object('already', false);
end;
$$;

revoke all on function public.wed_mark_shot(uuid, boolean), public.wed_unmark_shot(uuid), public.wed_unmark_delivered(uuid) from public, anon;
grant execute on function public.wed_mark_shot(uuid, boolean), public.wed_unmark_shot(uuid), public.wed_unmark_delivered(uuid) to authenticated;

commit;
notify pgrst, 'reload schema';

-- ตรวจผล
with f as (
  select p.proname as n, p.prosrc as s, p.prosecdef and has_function_privilege('authenticated', p.oid, 'EXECUTE')
         and not has_function_privilege('anon', p.oid, 'EXECUTE') as ok
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('wed_mark_shot', 'wed_unmark_shot', 'wed_unmark_delivered'))
select n as "ลำดับ", i as "รายการ", case when ok then 'ถูกต้อง' else 'ผิด - รันไฟล์นี้ซ้ำ' end as "ผล" from (
  select 1 as n, 'ปุ่ม "ยกเลิกถ่ายเสร็จ" ใช้ได้ เฉพาะผู้จัดการ b.oncloud' as i,
         count(*) = 1 and bool_and(ok and s like '%wed_require(true)%') as ok from f where n = 'wed_unmark_shot'
  union all select 2, 'ปุ่ม "ยกเลิกส่งงาน" ใช้ได้ เฉพาะผู้จัดการ b.oncloud',
         count(*) = 1 and bool_and(ok and s like '%wed_require(true)%') from f where n = 'wed_unmark_delivered'
  union all select 3, 'ปุ่ม "บันทึกถ่ายเสร็จ" จดคิวที่เปลี่ยนไว้ เพื่อยกเลิกกลับได้ตรงคิว',
         count(*) = 1 and bool_and(ok and s like '%session_ids%') from f where n = 'wed_mark_shot') x
order by 1;
