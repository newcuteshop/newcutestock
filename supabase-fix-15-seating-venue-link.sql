-- =========================================================================
-- supabase-fix-15-seating-venue-link.sql — ร้านผังงานแต่ง: ผูกผังของงานกับผังสถานที่ (แก้ฝั่งไหน อีกฝั่งเปลี่ยนตาม)
--
-- บอสสั่ง 07/12/2569 (ส่งภาพแท็บผังของงาน "แม็ก & บิว" เทียบกับผังสถานที่ "ในวันสุข อยุธยา")
--   "ผังร้านสองฟังชันนี้ไม่ตรงกันครับ ทำให้ตรงกันทุกจุดด้วย"
--   สาเหตุ: งานคัดลอกผังสถานที่ไปเก็บเองตอนสร้างงาน แล้วผังสถานที่ถูกแก้ทีหลัง (fix-12 ตั้งใจให้แยกกัน)
--   บอสตัดสิน: ผังสถานที่คือผังที่ถูกต้อง และต่อจากนี้ต้อง "ผูก" กัน — แก้ฝั่งไหน อีกฝั่งเปลี่ยนตาม
--
-- ไฟล์นี้ทำอะไร
--   1) งาน: คอลัมน์ใหม่ seat_events.layout_linked (ผูกผังกับผังสถานที่ venue_id ของงาน) — ค่าเริ่มต้น = ไม่ผูก
--      - ผังสถานที่ 1 ผังผูกได้ทีละ 1 งาน (ร้านเดียวใช้จัดหลายงาน — แก้ผังงาน B ต้องไม่ไปเปลี่ยนงาน A):
--        ผูกงานใหม่ = งานที่ผูกอยู่เดิมถูกเลิกผูกให้เอง (จดประวัติ + หน้าจอบอกว่างานไหนถูกเลิกผูก)
--      - งานที่ปิดงาน / เก็บถาวร / ลบข้อมูลส่วนตัว / ผังสถานที่ถูกลบ = เลิกผูกให้เอง (จดประวัติ) ไม่เปลี่ยนตามกันอีก
--        (เปิดงานกลับมาแล้วอยากผูกอีก = กด "ใช้ผังสถานที่" ใหม่)
--   2) ผูกได้ทางเดียว: ผู้จัดการกด "ใช้ผังสถานที่" (seat_apply_venue — แทนผังของงานด้วยผังสถานที่ล่าสุดแล้วผูก
--      กติกาเดิมทุกอย่าง: โต๊ะที่หายไปแต่มีแขก / เก้าอี้ที่แขกเลือกไว้หายไป = ถามก่อน)
--      และสร้างงานจากผังสถานที่ = ผูกไว้เป็นค่าเริ่มต้น (ฟอร์มเลือกไม่ผูกได้) ; พนักงานที่ไม่ใช่ผู้จัดการ = ใช้ผังได้แต่ไม่ผูก
--      เลิกผูก: seat_update_event ส่ง "layout_linked": false (ผังของงานยังอยู่ครบ)
--   3) บันทึกผังของงานที่ผูกไว้ → ผังสถานที่เปลี่ยนตาม (ผังเดียวกันทุกจุด) และเวอร์ชันของผังสถานที่ขยับ
--      (หน้าแก้ผังสถานที่ที่เปิดค้างไว้จะขึ้น "ผังถูกแก้จากเครื่องอื่น" → โหลดผังล่าสุด ตามปกติ)
--   4) บันทึกผังสถานที่ที่ผูกกับงาน → ผังของงานเปลี่ยนตามด้วยกติกาเดียวกับบันทึกผังของงาน (rev ขยับ ;
--      โต๊ะที่ถูกลบยังมีแขก / เก้าอี้ที่แขกเลือกไว้หายไป = ถามก่อนด้วย hint เดิม unassign_required:N[;chairs:M] / seat_clear_required:N
--      → ยืนยันโดยส่ง "unassign_removed": true มาพร้อมผัง)
--      ไม่มี trigger ส่งต่อกันไปมา — ทั้งสองทางเขียนอีกฝั่งตรงในฟังก์ชัน จึงไม่วนกลับ
--   5) JSON: งาน + layout_linked, layout_venue_name (ชื่อผังสถานที่ต้นแบบ) ; ผังสถานที่ + linked_event {id, name1, name2, event_date}
--   6) "เก็บเป็นผังสถานที่" ทับผังที่ผูกกับงานอื่นอยู่ = ไม่ได้ (บอกชื่องานนั้น)
--   ไม่มีตารางใหม่ ไม่มีฟังก์ชันใหม่ที่ผู้ใช้/หน้าแขกเรียกตรงได้ (รายการฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่ากับ fix-12)
--   ฟังก์ชันที่เขียนทับ (คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + เพิ่มเฉพาะส่วน "fix-15"):
--     seat_event_json, seat_venue_json, seat_save_venue, seat_create_event, seat_update_event,
--     seat_save_layout, seat_apply_venue, seat_save_venue_from_event, seat_delete_venue
--     (seat_delete_venue: ล็อกงานที่ใช้ผังนี้ก่อนลบ — ลำดับล็อก งาน → ผังสถานที่ เหมือนการบันทึกผัง กันชนกันจนค้าง)
--
-- สำคัญ: ไฟล์นี้ไม่แก้ผังของงานไหนเลย และไม่ผูกงานเดิมให้เอง (ทุกงานเดิม = ไม่ผูก เหมือนก่อนรัน)
--   รันเสร็จ + อัปเดตแอปแล้ว → เปิดงาน "แม็ก & บิว" แท็บผัง กด "ใช้ผังสถานที่ล่าสุด + ผูกไว้" 1 ครั้ง
--   ผังของงานจะเหมือนผังสถานที่ทุกจุด และผูกกันต่อจากนี้
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-12-seating.sql, supabase-fix-13-seating-tablemates.sql และ supabase-fix-14-seating-seatnumbers.sql มาก่อน
--     (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน — การผูกที่ตั้งไว้แล้วไม่หาย
--   - สำคัญ: ถ้ารัน fix-12 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้ายทันที (ฟังก์ชันของ fix-12 ไม่รู้จักการผูก)
--     — ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม" ; รัน fix-13/fix-14 ซ้ำไม่กระทบไฟล์นี้
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-12: ร้านผังงานแต่ง / fix-13: เพื่อนร่วมโต๊ะ / fix-14: เลขที่นั่ง)
-- =========================================================================
do $$
begin
  if to_regclass('public.seat_events') is null or to_regclass('public.seat_venues') is null
     or to_regclass('public.seat_parties') is null or to_regclass('public.seat_logs') is null then
    raise exception 'ต้องรัน supabase-fix-12-seating.sql, supabase-fix-13-seating-tablemates.sql และ supabase-fix-14-seating-seatnumbers.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if to_regprocedure('public.seat_replace_layout(public.seat_events, jsonb, integer, boolean, text, jsonb)') is null
     or to_regprocedure('public.seat_check_layout(jsonb)') is null
     or to_regprocedure('public.seat_layout_tables(jsonb)') is null
     or to_regprocedure('public.seat_event_for_write(uuid, boolean, boolean)') is null
     or to_regprocedure('public.seat_log(uuid, uuid, text, jsonb)') is null
     or to_regprocedure('public.seat_pub_tablemates_count(uuid, text, uuid)') is null
     or to_regprocedure('public.seat_layout_chair_labels(jsonb)') is null
     or not exists (select 1 from pg_attribute as a
                     where a.attrelid = 'public.seat_parties'::regclass and a.attname = 'chairs' and not a.attisdropped) then
    raise exception 'ต้องรัน supabase-fix-12-seating.sql, supabase-fix-13-seating-tablemates.sql และ supabase-fix-14-seating-seatnumbers.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) งาน: ผูกผังกับผังสถานที่ (venue_id ของงาน) — ค่าเริ่มต้น = ไม่ผูก (งานเดิมทุกงานไม่ผูก)
--    ผูกได้เฉพาะงานที่มีผังสถานที่ + ยังไม่ปิดงาน/ไม่เก็บถาวร/ไม่ลบข้อมูลส่วนตัว ; ผังสถานที่ 1 ผัง ผูกได้ทีละ 1 งาน
-- =========================================================================
alter table public.seat_events add column if not exists layout_linked boolean not null default false;

-- งานเปลี่ยนเป็นปิดงาน / เก็บถาวร / ลบข้อมูลส่วนตัว / ผังสถานที่ถูกลบ (venue_id ว่าง) → เลิกผูกให้เอง + จดประวัติ
--   (trigger นี้แก้แค่แถวของตัวเอง ไม่เขียนผังของใคร — การเปลี่ยนผังตามกันอยู่ในฟังก์ชันบันทึกผังเท่านั้น)
--   ชื่อเรียงก่อน seat_events_touch → ทำงานก่อน (เวอร์ชันข้อมูลงานขยับตามปกติ)
create or replace function public.seat_events_link_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text;
begin
  if new.layout_linked then
    v_reason := case when new.venue_id is null then 'venue_removed'
                     when new.purged_at is not null then 'purged'
                     when new.archived then 'archived'
                     when new.status = 'closed' then 'closed' end;
    if v_reason is not null then
      new.layout_linked := false;
      if tg_op = 'UPDATE' and old.layout_linked then
        perform public.seat_log(new.id, null, 'layout_unlink',
                                jsonb_build_object('venue_id', coalesce(new.venue_id, old.venue_id), 'reason', v_reason));
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists seat_events_link_guard on public.seat_events;
create trigger seat_events_link_guard before insert or update on public.seat_events
  for each row execute function public.seat_events_link_guard();

alter table public.seat_events drop constraint if exists seat_events_layout_linked_check;
alter table public.seat_events add constraint seat_events_layout_linked_check check (
  not layout_linked
  or (venue_id is not null and status <> 'closed' and not archived and purged_at is null)
);
create unique index if not exists uq_seat_events_linked_venue on public.seat_events (venue_id) where layout_linked;

-- =========================================================================
-- 2) ตัวช่วย: งานแบบย่อ (บอกว่าผังสถานที่ผูกกับงานไหน) / เลิกผูกงานอื่นที่ผูกกับผังสถานที่นี้อยู่
-- =========================================================================
create or replace function public.seat_event_brief(e public.seat_events)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object('id', e.id, 'name1', e.name1, 'name2', e.name2, 'event_date', e.event_date)
$$;

-- เลิกผูกงานที่ผูกกับผังสถานที่ p_venue_id อยู่ (ยกเว้นงาน p_keep_id / งานที่สร้างด้วย client_id p_keep_client)
--   → งานแบบย่อของงานที่ถูกเลิกผูก (null = ไม่มี) ; จดประวัติในงานนั้น (reason + งานที่มาผูกแทน)
--   ผู้เรียกต้องล็อกงานพวกนั้นไว้ก่อนล็อกผังสถานที่ (ลำดับ งาน → ผังสถานที่)
create or replace function public.seat_unlink_others(p_venue_id uuid, p_keep_id uuid, p_keep_client uuid, p_reason text,
                                                     p_detail jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.seat_events;
  v_out jsonb;
begin
  for o in
    select x.* from public.seat_events as x
     where x.venue_id = p_venue_id and x.layout_linked
       and x.id is distinct from p_keep_id
       and (p_keep_client is null or x.client_id is distinct from p_keep_client)
     order by x.id
       for update
  loop
    update public.seat_events as x set layout_linked = false, updated_by = auth.uid() where x.id = o.id;
    perform public.seat_log(o.id, null, 'layout_unlink',
                            jsonb_build_object('venue_id', p_venue_id, 'reason', p_reason) || coalesce(p_detail, '{}'::jsonb));
    v_out := public.seat_event_brief(o);
  end loop;
  return v_out;
end;
$$;

-- =========================================================================
-- 3) JSON ของงาน/ผังสถานที่ — คัดลอกจาก supabase-fix-12-seating.sql ทุกตัวอักษร + ส่วน "fix-15"
-- =========================================================================
create or replace function public.seat_event_json(e public.seat_events)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'id', e.id, 'slug', e.slug, 'name1', e.name1, 'name2', e.name2, 'name1_en', e.name1_en, 'name2_en', e.name2_en,
           'event_date', e.event_date, 'start_time', public.seat_hhmm(e.start_time), 'venue_id', e.venue_id,
           'venue_name', e.venue_name, 'venue_address', e.venue_address, 'map_url', e.map_url,
           'status', e.status, 'archived', e.archived, 'layout', e.layout, 'layout_rev', e.layout_rev,
           'layout_saved_at', e.layout_saved_at)
         || jsonb_build_object(
           'lookup_enabled', e.lookup_enabled, 'rsvp_enabled', e.rsvp_enabled, 'rsvp_open_enabled', e.rsvp_open_enabled,
           'rsvp_deadline', e.rsvp_deadline, 'rsvp_allow_more', e.rsvp_allow_more, 'show_tablemates', e.show_tablemates,
           'en_enabled', e.en_enabled, 'welcome_text', e.welcome_text, 'welcome_text_en', e.welcome_text_en,
           'schedule', e.schedule, 'announcement', e.announcement, 'announcement_en', e.announcement_en,
           'wifi_name', e.wifi_name, 'wifi_pass', e.wifi_pass)
         || jsonb_build_object(
           'guest_window_days', e.guest_window_days, 'spare_seats', e.spare_seats, 'kids_take_seat', e.kids_take_seat,
           'note', e.note, 'purged_at', e.purged_at, 'public_state', public.seat_pub_state(e),
           'created_at', e.created_at, 'updated_at', e.updated_at)
         || jsonb_build_object(   -- fix-15: ผูกผังกับผังสถานที่ + ชื่อผังสถานที่ต้นแบบของงาน (ว่าง = ไม่มี/ถูกลบ)
           'layout_linked', e.layout_linked,
           'layout_venue_name', (select v.name from public.seat_venues as v where v.id = e.venue_id))
$$;

create or replace function public.seat_venue_json(v public.seat_venues, p_with_layout boolean)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
           'id', v.id, 'name', v.name, 'note', v.note, 'address', v.address, 'map_url', v.map_url,
           'is_seed', v.is_seed, 'archived', v.archived,
           'tables', (select count(*) from public.seat_layout_tables(v.layout)),
           'seats', (select coalesce(sum(t.seats), 0) from public.seat_layout_tables(v.layout) as t),
           'created_at', v.created_at, 'updated_at', v.updated_at,
           'linked_event', (select public.seat_event_brief(x) from public.seat_events as x   -- fix-15: งานที่ผูกอยู่ (มีได้งานเดียว)
                             where x.venue_id = v.id and x.layout_linked limit 1))
         || case when p_with_layout then jsonb_build_object('layout', v.layout) else '{}'::jsonb end
$$;

-- =========================================================================
-- 4) บันทึกผังสถานที่ → งานที่ผูกไว้เปลี่ยนตาม — คัดลอกจาก fix-12 + ส่วน "fix-15"
-- =========================================================================
create or replace function public.seat_save_venue(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v public.seat_venues;
  v_id uuid;
  v_client uuid;
  v_new boolean;
  v_ev public.seat_events;     -- fix-15: งานที่ผูกกับผังนี้
  v_link_id uuid;              -- fix-15
  v_link_now uuid;             -- fix-15
  v_sync jsonb;                -- fix-15: ผลการเปลี่ยนผังของงานที่ผูกไว้
  v_msg text;                  -- fix-15
  v_hint text;                 -- fix-15
begin
  v_uid := public.seat_require(true);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_id := public.seat_json_uuid(p -> 'id', 'ผังสถานที่');
  v_new := v_id is null;
  if v_new then
    v_client := public.seat_json_uuid(p -> 'client_id', 'รหัสคำขอ');
    if v_client is null then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    select x.* into v from public.seat_venues as x where x.client_id = v_client;
    if found then
      return public.seat_venue_json(v, true) || jsonb_build_object('already_saved', true);
    end if;
    v.layout := public.seat_empty_layout(30, 20);
  else
    -- fix-15: ส่งผังมาแก้ + ผังนี้ผูกกับงาน → ล็อกงานก่อน แล้วค่อยล็อกผังสถานที่
    --   (ลำดับเดียวกับบันทึกผังของงาน งาน → ผังสถานที่ — สองเครื่องแก้คนละฝั่งพร้อมกันไม่ค้างกันเอง)
    if p ? 'layout' and jsonb_typeof(p -> 'layout') <> 'null' then
      select x.id into v_link_id from public.seat_events as x where x.venue_id = v_id and x.layout_linked;
      if v_link_id is not null then
        select x.* into v_ev from public.seat_events as x where x.id = v_link_id for update;
      end if;
    end if;
    select x.* into v from public.seat_venues as x where x.id = v_id for update;
    if not found then
      raise exception 'ไม่พบผังสถานที่นี้';
    end if;
    perform public.seat_check_version(v.updated_at, p ->> 'updated_at');
  end if;

  if v_new or p ? 'name' then
    v.name := public.seat_json_text(p -> 'name', 'ชื่อผังสถานที่', 1, 120);
  end if;
  if p ? 'note' then
    v.note := public.seat_json_text(p -> 'note', 'หมายเหตุ', 0, 2000);
  end if;
  if p ? 'address' then
    v.address := public.seat_json_text(p -> 'address', 'ที่อยู่', 0, 300);
  end if;
  if p ? 'map_url' then
    v.map_url := public.seat_json_url(p -> 'map_url', 'ลิงก์แผนที่', 500);
  end if;
  if p ? 'layout' and jsonb_typeof(p -> 'layout') <> 'null' then
    v.layout := public.seat_check_layout(p -> 'layout');
  end if;

  if v_new then
    begin
      insert into public.seat_venues as x (client_id, name, note, address, map_url, layout, created_by, updated_by)
      values (v_client, v.name, v.note, v.address, v.map_url, v.layout, v_uid, v_uid)
      returning x.* into v;
    exception when unique_violation then
      select x.* into v from public.seat_venues as x where x.client_id = v_client;
      return public.seat_venue_json(v, true) || jsonb_build_object('already_saved', true);
    end;
  else
    update public.seat_venues as x
       set name = v.name, note = v.note, address = v.address, map_url = v.map_url, layout = v.layout, updated_by = v_uid
     where x.id = v_id
    returning x.* into v;
    -- fix-15: ผังสถานที่ผูกกับงาน → ผังของงานเปลี่ยนตาม ด้วยกติกาเดียวกับบันทึกผังของงาน (seat_replace_layout):
    --   rev ของงานขยับ ; โต๊ะที่ถูกลบยังมีแขก / เก้าอี้ที่แขกเลือกไว้หายไป = ถามก่อน (hint unassign_required:N[;chairs:M] /
    --   seat_clear_required:N เหมือนหน้าผังของงาน) → ส่ง "unassign_removed": true มาพร้อมผังเพื่อยืนยัน
    --   เขียนผังของงานตรง ไม่เรียก seat_save_layout → ไม่วนกลับมาเขียนผังสถานที่อีก ; งานปิด/เก็บถาวร/ลบข้อมูลแล้ว = ไม่ผูก (ไม่แตะ)
    if p ? 'layout' and jsonb_typeof(p -> 'layout') <> 'null' then
      select x.id into v_link_now from public.seat_events as x where x.venue_id = v_id and x.layout_linked;
      if v_link_now is not null and v_link_now is distinct from v_link_id then
        raise exception 'การผูกผังของงานกับผังสถานที่นี้เพิ่งเปลี่ยนจากอีกเครื่อง — กรุณาบันทึกอีกครั้ง';
      end if;
      if v_link_now is not null and v_ev.layout is distinct from v.layout then
        begin
          v_sync := public.seat_replace_layout(v_ev, v.layout, v_ev.layout_rev,
                                               coalesce(public.seat_json_bool(p -> 'unassign_removed', 'ยืนยันให้แขกหลุดโต๊ะ'), false),
                                               'layout_venue_sync', null);
        exception when raise_exception then
          get stacked diagnostics v_msg = message_text, v_hint = pg_exception_hint;
          if v_hint like 'unassign_required:%' or v_hint like 'seat_clear_required:%' then
            raise exception 'งานที่ผูกกับผังนี้ (% & %): %', v_ev.name1, v_ev.name2, v_msg using hint = v_hint;
          end if;
          raise;
        end;
        v_sync := v_sync || jsonb_build_object('event_id', v_ev.id);
      end if;
    end if;
  end if;
  perform public.seat_log(null, null, 'venue_save', jsonb_build_object('venue_id', v.id, 'venue_name', v.name, 'created', v_new)
                                                      || case when v_sync is not null then jsonb_build_object('synced_event_id', v_ev.id)   -- fix-15
                                                              else '{}'::jsonb end);
  return public.seat_venue_json(v, true) || jsonb_build_object('already_saved', false)
         || case when v_sync is not null then jsonb_build_object('synced_event', v_sync) else '{}'::jsonb end;   -- fix-15
end;
$$;

-- =========================================================================
-- 5) สร้างงานจากผังสถานที่ = ผูกไว้ / เลิกผูก — คัดลอกจาก fix-12 + ส่วน "fix-15"
-- =========================================================================
create or replace function public.seat_create_event(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  s public.seat_settings;
  e public.seat_events;
  v_client uuid;
  v_venue public.seat_venues;
  v_src public.seat_events;
  v_venue_id uuid;
  v_src_id uuid;
  v_copy_guests boolean;
  v_w numeric;
  v_d numeric;
  v_source text;
  g record;
  v_gid uuid;
  v_map jsonb := '{}'::jsonb;
  v_link boolean := false;     -- fix-15: งานใหม่ผูกกับผังสถานที่
  v_other jsonb;               -- fix-15: งานที่เคยผูกกับผังนี้ (ถูกเลิกผูก)
  v_new_id uuid := gen_random_uuid();   -- fix-15: id ของงานใหม่ (จดในประวัติของงานที่ถูกเลิกผูก ก่อน insert)
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_client := public.seat_json_uuid(p -> 'client_id', 'รหัสคำขอ');
  if v_client is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  select x.* into e from public.seat_events as x where x.client_id = v_client;
  if found then
    return public.seat_event_json(e) || jsonb_build_object('already_saved', true);
  end if;
  s := public.seat_settings_row();

  e.name1 := public.seat_json_text(p -> 'name1', 'ชื่อเจ้าบ่าว/เจ้าสาว (คนที่ 1)', 1, 80);
  e.name2 := public.seat_json_text(p -> 'name2', 'ชื่อเจ้าบ่าว/เจ้าสาว (คนที่ 2)', 1, 80);
  e.name1_en := public.seat_json_text(p -> 'name1_en', 'ชื่อภาษาอังกฤษ (คนที่ 1)', 0, 80);
  e.name2_en := public.seat_json_text(p -> 'name2_en', 'ชื่อภาษาอังกฤษ (คนที่ 2)', 0, 80);
  e.event_date := public.seat_json_date(p -> 'event_date', 'วันงาน');
  if e.event_date is null then
    raise exception 'กรุณาใส่วันงาน';
  end if;
  e.start_time := public.seat_json_time(p -> 'start_time', 'เวลาเริ่มงาน');
  e.venue_name := public.seat_json_text(p -> 'venue_name', 'ชื่อสถานที่', 0, 120);
  e.venue_address := public.seat_json_text(p -> 'venue_address', 'ที่อยู่สถานที่', 0, 300);
  e.map_url := public.seat_json_url(p -> 'map_url', 'ลิงก์แผนที่', 500);

  v_venue_id := public.seat_json_uuid(p -> 'venue_id', 'ผังสถานที่');
  v_src_id := public.seat_json_uuid(p -> 'copy_from_event_id', 'งานต้นแบบ');
  v_copy_guests := coalesce(public.seat_json_bool(p -> 'copy_guests', 'คัดลอกรายชื่อแขก'), false);
  if v_venue_id is not null and v_src_id is not null then
    raise exception 'เลือกต้นแบบได้อย่างเดียว (ผังสถานที่ หรือ คัดลอกงานเดิม)';
  end if;
  if v_venue_id is not null then
    -- fix-15: สร้างจากผังสถานที่ = ผูกไว้เป็นค่าเริ่มต้น (ส่ง "layout_linked": false = ไม่ผูก) ; ผูกได้เฉพาะผู้จัดการ
    --   ผังสถานที่ผูกได้ทีละงาน → งานที่ผูกอยู่เดิมถูกเลิกผูก (จดประวัติ + ตอบกลับ unlinked_event)
    --   ล็อกงานที่ผูกอยู่เดิมก่อน แล้วค่อยล็อกผังสถานที่ (ลำดับเดียวกับบันทึกผัง)
    v_link := coalesce(public.seat_json_bool(p -> 'layout_linked', 'ผูกผังกับผังสถานที่'), true) and public.seat_manager();
    if v_link then
      perform 1 from public.seat_events as x where x.venue_id = v_venue_id and x.layout_linked for update;
      select x.* into v_venue from public.seat_venues as x where x.id = v_venue_id for update;
    else
    select x.* into v_venue from public.seat_venues as x where x.id = v_venue_id;
    end if;
    if not found then
      raise exception 'ไม่พบผังสถานที่นี้';
    end if;
    e.layout := v_venue.layout;
    e.venue_id := v_venue.id;
    if not (p ? 'venue_name') then e.venue_name := left(v_venue.name, 120); end if;
    if not (p ? 'venue_address') then e.venue_address := v_venue.address; end if;
    if not (p ? 'map_url') then e.map_url := v_venue.map_url; end if;
    v_source := 'venue';
  elsif v_src_id is not null then
    select x.* into v_src from public.seat_events as x where x.id = v_src_id;
    if not found then
      raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
    end if;
    e.layout := v_src.layout;
    e.venue_id := v_src.venue_id;
    if not (p ? 'venue_name') then e.venue_name := v_src.venue_name; end if;
    if not (p ? 'venue_address') then e.venue_address := v_src.venue_address; end if;
    if not (p ? 'map_url') then e.map_url := v_src.map_url; end if;
    v_source := 'copy';
  else
    v_w := public.seat_layout_num(p -> 'room_w', 'ขนาดห้อง', 'ความกว้าง (เมตร)', 2, 300, false);
    v_d := public.seat_layout_num(p -> 'room_d', 'ขนาดห้อง', 'ความลึก (เมตร)', 2, 300, false);
    e.layout := public.seat_empty_layout(coalesce(v_w, 30), coalesce(v_d, 20));
    v_source := 'blank';
  end if;

  if v_link then   -- fix-15
    v_other := public.seat_unlink_others(v_venue_id, null, v_client, 'linked_other',
                                         jsonb_build_object('by_event', jsonb_build_object('id', v_new_id, 'name1', e.name1,
                                                                                           'name2', e.name2,
                                                                                           'event_date', e.event_date)));
  end if;
  begin
    insert into public.seat_events as x (client_id, name1, name2, name1_en, name2_en, event_date, start_time, venue_id,
                                         venue_name, venue_address, map_url, layout, guest_window_days, spare_seats,
                                         kids_take_seat, created_by, updated_by,
                                         layout_linked, id)   -- fix-15
    values (v_client, e.name1, e.name2, e.name1_en, e.name2_en, e.event_date, e.start_time, e.venue_id,
            e.venue_name, e.venue_address, e.map_url, e.layout, s.default_window_days, s.default_spare_seats,
            s.kids_take_seat, v_uid, v_uid,
            v_link, v_new_id)   -- fix-15
    returning x.* into e;
  exception when unique_violation then
    select x.* into e from public.seat_events as x where x.client_id = v_client;
    if not found then
      raise;
    end if;
    return public.seat_event_json(e) || jsonb_build_object('already_saved', true);
  end;

  if v_source = 'copy' then
    for g in select x.* from public.seat_groups as x where x.event_id = v_src.id order by x.sort, x.name
    loop
      insert into public.seat_groups as x (event_id, name, color, show_public, sort)
      values (e.id, g.name, g.color, g.show_public, g.sort)
      returning x.id into v_gid;
      v_map := v_map || jsonb_build_object(g.id::text, v_gid);
    end loop;
    if v_copy_guests then
      insert into public.seat_parties (event_id, name, nickname, side, group_id, adults, kids, members, phone, line_name, note,
                                       vip, no_pork, vegetarian, wheelchair, allergy, high_chair, source, created_by, updated_by)
      select e.id, x.name, x.nickname, x.side, (v_map ->> x.group_id::text)::uuid, x.adults, x.kids, x.members, x.phone,
             x.line_name, x.note, x.vip, x.no_pork, x.vegetarian, x.wheelchair, x.allergy, x.high_chair, 'staff', v_uid, v_uid
        from public.seat_parties as x
       where x.event_id = v_src.id and not x.needs_review
       order by x.created_at, x.id;
    end if;
  end if;

  perform public.seat_log(e.id, null, 'event_create',
                          jsonb_build_object('names', e.name1 || ' & ' || e.name2, 'source', v_source,
                                             'venue_id', v_venue_id, 'copy_from_event_id', v_src_id,
                                             'copy_guests', v_copy_guests and v_source = 'copy')
                          || jsonb_build_object('layout_linked', v_link, 'unlinked_event', v_other));   -- fix-15
  return public.seat_event_json(e) || jsonb_build_object('already_saved', false)
         || jsonb_build_object('unlinked_event', v_other);   -- fix-15
end;
$$;

create or replace function public.seat_update_event(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  v_id uuid;
  v_keys jsonb;
  v_b boolean;
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_id := public.seat_json_uuid(p -> 'id', 'งาน');
  if v_id is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  select x.* into e from public.seat_events as x where x.id = v_id for update;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  if e.archived then
    raise exception 'งานนี้ถูกเก็บถาวรแล้ว — เปิดกลับก่อนแก้ไข';
  end if;
  perform public.seat_check_version(e.updated_at, p ->> 'updated_at');

  if p ? 'name1' then e.name1 := public.seat_json_text(p -> 'name1', 'ชื่อเจ้าบ่าว/เจ้าสาว (คนที่ 1)', 1, 80); end if;
  if p ? 'name2' then e.name2 := public.seat_json_text(p -> 'name2', 'ชื่อเจ้าบ่าว/เจ้าสาว (คนที่ 2)', 1, 80); end if;
  if p ? 'name1_en' then e.name1_en := public.seat_json_text(p -> 'name1_en', 'ชื่อภาษาอังกฤษ (คนที่ 1)', 0, 80); end if;
  if p ? 'name2_en' then e.name2_en := public.seat_json_text(p -> 'name2_en', 'ชื่อภาษาอังกฤษ (คนที่ 2)', 0, 80); end if;
  if p ? 'event_date' then
    e.event_date := public.seat_json_date(p -> 'event_date', 'วันงาน');
    if e.event_date is null then
      raise exception 'กรุณาใส่วันงาน';
    end if;
  end if;
  if p ? 'start_time' then e.start_time := public.seat_json_time(p -> 'start_time', 'เวลาเริ่มงาน'); end if;
  if p ? 'venue_name' then e.venue_name := public.seat_json_text(p -> 'venue_name', 'ชื่อสถานที่', 0, 120); end if;
  if p ? 'venue_address' then e.venue_address := public.seat_json_text(p -> 'venue_address', 'ที่อยู่สถานที่', 0, 300); end if;
  if p ? 'map_url' then e.map_url := public.seat_json_url(p -> 'map_url', 'ลิงก์แผนที่', 500); end if;
  if p ? 'lookup_enabled' then
    v_b := public.seat_json_bool(p -> 'lookup_enabled', 'เปิดให้แขกค้นชื่อ');
    if v_b is null then raise exception 'เปิดให้แขกค้นชื่อไม่ถูกต้อง'; end if;
    e.lookup_enabled := v_b;
  end if;
  if p ? 'rsvp_enabled' then
    v_b := public.seat_json_bool(p -> 'rsvp_enabled', 'เปิดรับการตอบรับ');
    if v_b is null then raise exception 'เปิดรับการตอบรับไม่ถูกต้อง'; end if;
    e.rsvp_enabled := v_b;
  end if;
  if p ? 'rsvp_open_enabled' then
    v_b := public.seat_json_bool(p -> 'rsvp_open_enabled', 'เปิดรับการตอบรับจาก QR งาน');
    if v_b is null then raise exception 'เปิดรับการตอบรับจาก QR งานไม่ถูกต้อง'; end if;
    e.rsvp_open_enabled := v_b;
  end if;
  if p ? 'rsvp_deadline' then e.rsvp_deadline := public.seat_json_date(p -> 'rsvp_deadline', 'วันสุดท้ายของการตอบรับ'); end if;
  if p ? 'rsvp_allow_more' then
    v_b := public.seat_json_bool(p -> 'rsvp_allow_more', 'ให้ตอบจำนวนเกินที่เชิญ');
    if v_b is null then raise exception 'ให้ตอบจำนวนเกินที่เชิญไม่ถูกต้อง'; end if;
    e.rsvp_allow_more := v_b;
  end if;
  if p ? 'show_tablemates' then
    v_b := public.seat_json_bool(p -> 'show_tablemates', 'แสดงชื่อเพื่อนร่วมโต๊ะ');
    if v_b is null then raise exception 'แสดงชื่อเพื่อนร่วมโต๊ะไม่ถูกต้อง'; end if;
    e.show_tablemates := v_b;
  end if;
  if p ? 'en_enabled' then
    v_b := public.seat_json_bool(p -> 'en_enabled', 'หน้าแขกภาษาอังกฤษ');
    if v_b is null then raise exception 'หน้าแขกภาษาอังกฤษไม่ถูกต้อง'; end if;
    e.en_enabled := v_b;
  end if;
  if p ? 'welcome_text' then e.welcome_text := public.seat_json_text(p -> 'welcome_text', 'ข้อความต้อนรับ', 0, 300); end if;
  if p ? 'welcome_text_en' then
    e.welcome_text_en := public.seat_json_text(p -> 'welcome_text_en', 'ข้อความต้อนรับภาษาอังกฤษ', 0, 300);
  end if;
  if p ? 'schedule' then e.schedule := public.seat_read_schedule(p -> 'schedule'); end if;
  if p ? 'announcement' then e.announcement := public.seat_json_text(p -> 'announcement', 'ประกาศ', 0, 300); end if;
  if p ? 'announcement_en' then
    e.announcement_en := public.seat_json_text(p -> 'announcement_en', 'ประกาศภาษาอังกฤษ', 0, 300);
  end if;
  if p ? 'wifi_name' then e.wifi_name := public.seat_json_text(p -> 'wifi_name', 'ชื่อ Wi-Fi', 0, 64); end if;
  if p ? 'wifi_pass' then e.wifi_pass := public.seat_json_text(p -> 'wifi_pass', 'รหัส Wi-Fi', 0, 64); end if;
  if p ? 'guest_window_days' then
    e.guest_window_days := coalesce(public.seat_json_int(p -> 'guest_window_days', 'จำนวนวันที่เปิดหน้าแขกหลังวันงาน', 1, 365),
                                    e.guest_window_days);
  end if;
  if p ? 'spare_seats' then
    e.spare_seats := coalesce(public.seat_json_int(p -> 'spare_seats', 'ที่นั่งเผื่อต่อโต๊ะ', 0, 10), e.spare_seats);
  end if;
  if p ? 'kids_take_seat' then
    e.kids_take_seat := coalesce(public.seat_json_bool(p -> 'kids_take_seat', 'เด็กนับที่นั่ง'), e.kids_take_seat);
  end if;
  if p ? 'note' then e.note := public.seat_json_text(p -> 'note', 'หมายเหตุภายใน', 0, 2000); end if;
  -- fix-15: เลิกผูกผังกับผังสถานที่ ("layout_linked": false) — ผังของงานยังอยู่ครบ แค่ไม่เปลี่ยนตามกันอีก
  --   ผูกใหม่ทำได้ทางเดียว: ปุ่ม "ใช้ผังสถานที่" (seat_apply_venue — แทนผังของงานด้วยผังสถานที่ล่าสุดก่อน แล้วจึงผูก)
  if p ? 'layout_linked' then
    v_b := public.seat_json_bool(p -> 'layout_linked', 'ผูกผังกับผังสถานที่');
    if v_b is null then raise exception 'ผูกผังกับผังสถานที่ไม่ถูกต้อง'; end if;
    if v_b and not e.layout_linked then
      raise exception 'ผูกผังกับผังสถานที่ได้จากปุ่ม "ใช้ผังสถานที่" ในแท็บผังเท่านั้น (ผังของงานจะถูกแทนด้วยผังสถานที่ล่าสุดก่อน)';
    end if;
    if not v_b and e.layout_linked then
      e.layout_linked := false;
      perform public.seat_log(e.id, null, 'layout_unlink', jsonb_build_object('venue_id', e.venue_id, 'reason', 'user'));
    end if;
  end if;

  update public.seat_events as x
     set name1 = e.name1, name2 = e.name2, name1_en = e.name1_en, name2_en = e.name2_en, event_date = e.event_date,
         start_time = e.start_time, venue_name = e.venue_name, venue_address = e.venue_address, map_url = e.map_url,
         lookup_enabled = e.lookup_enabled, rsvp_enabled = e.rsvp_enabled, rsvp_open_enabled = e.rsvp_open_enabled,
         rsvp_deadline = e.rsvp_deadline, rsvp_allow_more = e.rsvp_allow_more, show_tablemates = e.show_tablemates,
         en_enabled = e.en_enabled, welcome_text = e.welcome_text, welcome_text_en = e.welcome_text_en,
         schedule = e.schedule, announcement = e.announcement, announcement_en = e.announcement_en,
         wifi_name = e.wifi_name, wifi_pass = e.wifi_pass, guest_window_days = e.guest_window_days,
         spare_seats = e.spare_seats, kids_take_seat = e.kids_take_seat, note = e.note, updated_by = v_uid,
         layout_linked = e.layout_linked   -- fix-15
   where x.id = v_id
  returning x.* into e;
  select coalesce(jsonb_agg(k order by k), '[]'::jsonb) into v_keys
    from jsonb_object_keys(p) as k where k not in ('id', 'updated_at');
  perform public.seat_log(e.id, null, 'event_update', jsonb_build_object('fields', v_keys));
  return public.seat_event_json(e);
end;
$$;

-- =========================================================================
-- 6) บันทึกผังของงาน → ผังสถานที่เปลี่ยนตาม / ใช้ผังสถานที่ = ผูก / เก็บเป็นผังสถานที่ — คัดลอกจาก fix-12 + ส่วน "fix-15"
-- =========================================================================
create or replace function public.seat_save_layout(p_id uuid, p_layout jsonb, p_rev integer, p_unassign_removed boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v_doc jsonb;
  v_res jsonb;   -- fix-15
begin
  perform public.seat_require(false);
  e := public.seat_event_for_write(p_id, false, true);
  v_doc := public.seat_check_layout(p_layout);
  v_res := public.seat_replace_layout(e, v_doc, p_rev, p_unassign_removed, 'layout_save', null);   -- fix-15: เดิม return ตรงนี้
  -- fix-15: งานที่ผูกกับผังสถานที่ → ผังสถานที่เปลี่ยนตาม (ผังเดียวกันทุกจุด) และ updated_at ของผังสถานที่ขยับ
  --   (หน้าแก้ผังสถานที่ที่เปิดค้างไว้จะชนเวอร์ชันตามปกติ → โหลดผังล่าสุด) ; ผังเท่ากันอยู่แล้ว = ไม่แตะ (เวอร์ชันไม่ขยับ)
  --   เขียนที่ตารางตรง ไม่เรียก seat_save_venue → ไม่วนกลับมาเขียนผังของงานอีก
  if e.layout_linked and e.venue_id is not null then
    update public.seat_venues as x set layout = v_doc, updated_by = auth.uid()
     where x.id = e.venue_id and x.layout is distinct from v_doc;
    v_res := v_res || jsonb_build_object('venue_synced', true, 'venue_id', e.venue_id);
  end if;
  return v_res;
end;
$$;

create or replace function public.seat_apply_venue(p_id uuid, p_venue_id uuid, p_rev integer, p_unassign_removed boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v public.seat_venues;
  v_link boolean;          -- fix-15: ผู้จัดการใช้ผัง = ผูกไว้ด้วย
  v_linked boolean;        -- fix-15: หลังใช้ผังแล้วงานผูกกับผังนี้อยู่ไหม
  v_res jsonb;             -- fix-15
  v_doc jsonb;             -- fix-15
  v_other jsonb;           -- fix-15: งานที่เคยผูกกับผังนี้ (ถูกเลิกผูก)
begin
  perform public.seat_require(false);
  e := public.seat_event_for_write(p_id, false, true);
  -- fix-15: ผู้จัดการใช้ผังสถานที่ = แทนผัง + ผูกไว้ (แก้ฝั่งไหนอีกฝั่งเปลี่ยนตาม) ; งานปิดแล้ว/ลบข้อมูลแล้ว = แทนผังอย่างเดียว
  --   ล็อกงานที่ผูกอยู่เดิมก่อน แล้วค่อยล็อกผังสถานที่ (ลำดับเดียวกับบันทึกผัง งาน → ผังสถานที่)
  v_link := public.seat_manager() and e.status <> 'closed' and e.purged_at is null;
  if v_link then
    perform 1 from public.seat_events as x where x.venue_id = p_venue_id and x.layout_linked and x.id <> e.id for update;
    select x.* into v from public.seat_venues as x where x.id = p_venue_id for update;
  else
  select x.* into v from public.seat_venues as x where x.id = p_venue_id;
  end if;
  if not found then
    raise exception 'ไม่พบผังสถานที่นี้';
  end if;
  v_res := public.seat_replace_layout(e, public.seat_check_layout(v.layout), p_rev, p_unassign_removed, 'layout_apply_venue',
                                    jsonb_build_object('venue_id', v.id, 'venue_name', v.name));   -- fix-15: เดิม return ตรงนี้
  -- fix-15: ผูก / เลิกผูก
  v_linked := v_link or (e.layout_linked and e.venue_id = v.id);
  if v_link then
    v_other := public.seat_unlink_others(v.id, e.id, null, 'linked_other',
                                         jsonb_build_object('by_event', public.seat_event_brief(e)));
    if not (e.layout_linked and e.venue_id = v.id) then
      update public.seat_events as x set venue_id = v.id, layout_linked = true, updated_by = auth.uid() where x.id = e.id;
      perform public.seat_log(e.id, null, 'layout_link',
                              jsonb_build_object('venue_id', v.id, 'venue_name', v.name)
                              || case when e.layout_linked then jsonb_build_object('from_venue_id', e.venue_id) else '{}'::jsonb end
                              || case when v_other is not null then jsonb_build_object('unlinked_event', v_other) else '{}'::jsonb end);
    end if;
  elsif e.layout_linked and e.venue_id is distinct from v.id then
    -- พนักงาน (ไม่ใช่ผู้จัดการ) ใช้ผังสถานที่อื่นกับงานที่ผูกอยู่ → เลิกผูก (ไม่อย่างนั้นผังที่ผูกไว้เดิมจะถูกทับด้วยผังอื่น)
    update public.seat_events as x set layout_linked = false, updated_by = auth.uid() where x.id = e.id;
    perform public.seat_log(e.id, null, 'layout_unlink',
                            jsonb_build_object('venue_id', e.venue_id, 'reason', 'applied_other_venue', 'applied_venue_id', v.id));
  end if;
  -- ผังที่บันทึกจริง (จากแถวผังสถานที่ล่าสุดตอนกด ไม่ใช่สำเนาที่หน้าจอโหลดไว้ตอนเปิดหน้าต่าง) → ตอบกลับให้หน้าจอใช้ผังนี้
  select x.layout into v_doc from public.seat_events as x where x.id = e.id;
  if v_linked then
    -- ผังสถานที่ = ผังของงานทุกจุด (ผังที่ตรวจ/จัดรูปแล้ว) — เท่ากันอยู่แล้ว = ไม่แตะ (เวอร์ชันไม่ขยับ)
    update public.seat_venues as x set layout = v_doc, updated_by = auth.uid()
     where x.id = v.id and x.layout is distinct from v_doc;
  end if;
  return v_res || jsonb_build_object('layout_linked', v_linked, 'venue_id', v.id, 'unlinked_event', v_other, 'layout', v_doc);
end;
$$;

create or replace function public.seat_save_venue_from_event(p_event_id uuid, p_name text, p_venue_id uuid default null,
                                                             p_venue_updated_at text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  v public.seat_venues;
  v_name text;
  o public.seat_events;   -- fix-15
begin
  v_uid := public.seat_require(true);
  select x.* into e from public.seat_events as x where x.id = p_event_id;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  v_name := public.seat_json_text(to_jsonb(p_name), 'ชื่อผังสถานที่', case when p_venue_id is null then 1 else 0 end, 120);
  if p_venue_id is null then
    insert into public.seat_venues as x (name, address, map_url, layout, created_by, updated_by)
    values (v_name, e.venue_address, e.map_url, e.layout, v_uid, v_uid)
    returning x.* into v;
  else
    -- fix-15: ผังสถานที่ที่ผูกกับงานอื่นอยู่ ทับจากงานนี้ไม่ได้ (งานที่ผูกไว้จะไม่ตรงกับผังสถานที่อีก)
    select x.* into o from public.seat_events as x where x.venue_id = p_venue_id and x.layout_linked and x.id <> e.id;
    if found then
      raise exception 'ผังสถานที่นี้ผูกกับงาน % & % (%) อยู่ — แก้ผังที่งานนั้น หรือเลิกผูกในงานนั้นก่อน',
        o.name1, o.name2, to_char(o.event_date, 'DD/MM/') || (extract(year from o.event_date)::integer + 543);
    end if;
    select x.* into v from public.seat_venues as x where x.id = p_venue_id for update;
    if not found then
      raise exception 'ไม่พบผังสถานที่นี้';
    end if;
    perform public.seat_check_version(v.updated_at, p_venue_updated_at);
    update public.seat_venues as x set layout = e.layout, name = coalesce(v_name, x.name), updated_by = v_uid
     where x.id = p_venue_id returning x.* into v;
  end if;
  perform public.seat_log(e.id, null, 'venue_save',
                          jsonb_build_object('venue_id', v.id, 'venue_name', v.name, 'created', p_venue_id is null,
                                             'from_event', true));
  return public.seat_venue_json(v, true);
end;
$$;

-- ลบผังสถานที่ — คัดลอกจาก fix-12 + ส่วน "fix-15"
--   ลบแล้วงานที่ใช้ผังนี้ venue_id ว่าง (FK set null) → trigger เลิกผูกให้ ; ล็อกงานพวกนั้นก่อนลบ (ลำดับ งาน → ผังสถานที่
--   เหมือนบันทึกผังของงานที่ผูกไว้ — ไม่อย่างนั้นลบพร้อมกับงานที่ผูกกำลังบันทึกผัง = ฐานข้อมูลตัดสินว่าค้างกัน แล้วยกเลิกฝั่งหนึ่ง)
create or replace function public.seat_delete_venue(p_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.seat_venues;
  v_reason text;
begin
  perform public.seat_require(true);
  v_reason := public.seat_reason(p_reason, 'เหตุผลที่ลบ');
  perform 1 from public.seat_events as x where x.venue_id = p_id order by x.id for update;   -- fix-15
  delete from public.seat_venues as x where x.id = p_id returning x.* into v;
  if not found then
    raise exception 'ไม่พบผังสถานที่นี้';
  end if;
  perform public.seat_log(null, null, 'venue_delete', jsonb_build_object('venue_id', v.id, 'venue_name', v.name, 'reason', v_reason));
  return jsonb_build_object('deleted', true);
end;
$$;

-- =========================================================================
-- 7) สิทธิ์เรียกใช้ — เหมือน fix-12: ตัวช่วย = ไม่มีใครเรียกตรงได้ / ฟังก์ชันหน้าจอ = ผู้ใช้ที่ล็อกอิน (ตรวจสิทธิ์ข้างใน)
--    ไม่มีฟังก์ชันใหม่ที่ผู้ใช้หรือหน้าแขกเรียกตรงได้ (รายการฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่ากับ fix-12)
-- =========================================================================
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.seat_events_link_guard()',
    'public.seat_event_brief(public.seat_events)',
    'public.seat_unlink_others(uuid, uuid, uuid, text, jsonb)',
    'public.seat_event_json(public.seat_events)',
    'public.seat_venue_json(public.seat_venues, boolean)'
  ]
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;

  foreach f in array array[
    'public.seat_save_venue(jsonb)',
    'public.seat_create_event(jsonb)',
    'public.seat_update_event(jsonb)',
    'public.seat_save_layout(uuid, jsonb, integer, boolean)',
    'public.seat_apply_venue(uuid, uuid, integer, boolean)',
    'public.seat_save_venue_from_event(uuid, text, uuid, text)',
    'public.seat_delete_venue(uuid, text)'
  ]
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$$;

-- ให้ API (PostgREST) โหลดโครงสร้างใหม่ทันที
notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตารางตรวจผล (อ่านอย่างเดียว) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'งาน: ช่องผูกผัง (seat_events.layout_linked) + กติกา + ผังสถานที่ผูกได้ทีละงาน + เลิกผูกเองเมื่อปิด/เก็บ/ลบข้อมูล',
        (select case when exists (select 1 from pg_attribute as a
                                   where a.attrelid = 'public.seat_events'::regclass and a.attname = 'layout_linked'
                                     and not a.attisdropped and a.atttypid = 'boolean'::regtype and a.attnotnull)
                      and exists (select 1 from pg_constraint as c
                                   where c.conrelid = 'public.seat_events'::regclass and c.conname = 'seat_events_layout_linked_check')
                      and exists (select 1 from pg_index as i
                                   where i.indexrelid = to_regclass('public.uq_seat_events_linked_venue') and i.indisunique)
                      and exists (select 1 from pg_trigger as t
                                   where t.tgrelid = 'public.seat_events'::regclass and t.tgname = 'seat_events_link_guard'
                                     and t.tgenabled <> 'D')
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end)),
    (2, 'บันทึกผังของงานที่ผูกไว้ → ผังสถานที่เปลี่ยนตาม',
        (select case when p.prosrc like '%update public.seat_venues as x set layout = v_doc, updated_by = auth.uid()%'
                      and p.prosrc like '%venue_synced%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ (ต้องรันหลัง fix-12, fix-13 และ fix-14 เสมอ)' end
           from pg_proc as p
          where p.oid = 'public.seat_save_layout(uuid, jsonb, integer, boolean)'::regprocedure)),
    (3, 'บันทึกผังสถานที่ → งานที่ผูกไว้เปลี่ยนตาม (ถามก่อนเหมือนหน้าผังของงาน: unassign_removed)',
        (select case when p.prosrc like '%layout_venue_sync%' and p.prosrc like '%unassign_removed%'
                      and p.prosrc like '%seat_replace_layout(v_ev, v.layout, v_ev.layout_rev,%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ (ต้องรันหลัง fix-12, fix-13 และ fix-14 เสมอ)' end
           from pg_proc as p
          where p.oid = 'public.seat_save_venue(jsonb)'::regprocedure)),
    (4, 'ผูก: ใช้ผังสถานที่ / สร้างงานจากผังสถานที่ ; เลิกผูก: แก้ข้อมูลงาน ; ทับผังที่ผูกกับงานอื่นไม่ได้ ; ลบผังสถานที่ล็อกงานก่อน',
        (select case when count(*) filter (where p.oid = 'public.seat_apply_venue(uuid, uuid, integer, boolean)'::regprocedure
                                             and p.prosrc like '%seat_unlink_others%' and p.prosrc like '%''layout_link''%'
                                             and p.prosrc like '%''layout'', v_doc)%') = 1
                      and count(*) filter (where p.oid = 'public.seat_create_event(jsonb)'::regprocedure
                                             and p.prosrc like '%seat_unlink_others%' and p.prosrc like '%layout_linked, id)%') = 1
                      and count(*) filter (where p.oid = 'public.seat_update_event(jsonb)'::regprocedure
                                             and p.prosrc like '%layout_linked = e.layout_linked%') = 1
                      and count(*) filter (where p.oid = 'public.seat_save_venue_from_event(uuid, text, uuid, text)'::regprocedure
                                             and p.prosrc like '%ผังสถานที่นี้ผูกกับงาน%') = 1
                      and count(*) filter (where p.oid = 'public.seat_delete_venue(uuid, text)'::regprocedure
                                             and p.prosrc like '%where x.venue_id = p_id order by x.id for update%') = 1
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ (ต้องรันหลัง fix-12, fix-13 และ fix-14 เสมอ)' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace
            and p.proname in ('seat_apply_venue', 'seat_create_event', 'seat_update_event', 'seat_save_venue_from_event',
                              'seat_delete_venue'))),
    (5, 'หน้าจอเห็นการผูก: งาน (layout_linked + ชื่อผังสถานที่) / ผังสถานที่ (linked_event)',
        (select case when count(*) filter (where p.oid = 'public.seat_event_json(public.seat_events)'::regprocedure
                                             and p.prosrc like '%''layout_linked'', e.layout_linked%'
                                             and p.prosrc like '%''layout_venue_name''%') = 1
                      and count(*) filter (where p.oid = 'public.seat_venue_json(public.seat_venues, boolean)'::regprocedure
                                             and p.prosrc like '%''linked_event''%') = 1
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ (ต้องรันหลัง fix-12, fix-13 และ fix-14 เสมอ)' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname in ('seat_event_json', 'seat_venue_json'))),
    (6, 'สิทธิ์: ตัวช่วยใหม่เรียกตรงไม่ได้ทุกบทบาท ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41) ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย',
        (select case when count(*) filter (where p.proname in ('seat_events_link_guard', 'seat_event_brief', 'seat_unlink_others')) = 3
                      and count(*) filter (where p.proname in ('seat_events_link_guard', 'seat_event_brief', 'seat_unlink_others')
                                             and (has_function_privilege('anon', p.oid, 'EXECUTE')
                                                  or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                                  or has_function_privilege('service_role', p.oid, 'EXECUTE'))) = 0
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0
                      and count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 41
                      and has_function_privilege('authenticated', 'public.seat_save_venue(jsonb)'::regprocedure, 'EXECUTE')
                      and not has_function_privilege('authenticated', 'public.seat_event_json(public.seat_events)'::regprocedure, 'EXECUTE')
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%')),
    (7, 'ข้อมูลตอนนี้ (ไฟล์นี้ไม่แก้ผังและไม่ผูกงานเดิมให้เอง — กด "ใช้ผังสถานที่" ในงานที่ต้องการผูก)',
        (select 'ถูกต้อง — งานที่ผูกกับผังสถานที่ ' ||
                (select count(*) from public.seat_events as e where e.layout_linked) || ' งาน · งานที่สร้างจากผังสถานที่ (ยังไม่ผูก) ' ||
                (select count(*) from public.seat_events as e where e.venue_id is not null and not e.layout_linked) || ' งาน'))
  ) as x(ord, item, value)
 order by x.ord;
