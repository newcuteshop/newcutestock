-- =========================================================================
-- supabase-fix-12-seating.sql — ร้านที่ 4 "ผังงานแต่ง" (จัดผังโต๊ะงานแต่ง + แขกสแกน QR หาโต๊ะของตัวเอง)
--
-- ที่มา (06/12/2569) บอสขอว่า: "สร้างระบบจัดผังงานแต่งเพิ่มมาอีกร้านให้ด้วยครับ ใส่ฟังชันครบๆมาได้เลย
--   เพื่อให้แขกที่งานรู้ว่าตำแหน่งอะไรอยู่ตรงไหน ต้องนั่งโต๊ะไหน โดยการสแกน qr ได้เลย
--   โดยสถานที่จัดงานของผมคือร้านหมูกระทะในวันสุขอยุธยา"
--
-- ไฟล์นี้ทำอะไร
--   1) สิทธิ์ใหม่ "seating" (จัดผัง/แขก/ตอบรับ/เช็คอินหน้างาน/พิมพ์) และ "seating_manage" (ผังสถานที่/ตั้งค่าร้าน/
--      เก็บถาวร-ลบงาน/เปลี่ยนลิงก์หน้าแขก/ลบข้อมูลส่วนตัวหลังงาน) — seating_manage ทำได้ทุกอย่างที่ seating ทำได้; แอดมินทำได้ทุกอย่าง
--      — is_member() (พนักงานร้าน NEWCUTE) ไม่นับ 2 สิทธิ์นี้ และไฟล์นี้ไม่แตะ is_member() เลย
--        (พนักงานผังงานแต่งอย่างเดียวอ่านข้อมูล NEWCUTE / ร้านเช่าชุด / b.oncloud ไม่ได้ และกลับกันก็ไม่ได้)
--   2) ตารางใหม่ 11 ตาราง (เปิด RLS ทุกตาราง + ให้สิทธิ์แบบระบุชัด — Supabase เลิกให้สิทธิ์ตารางใหม่อัตโนมัติตั้งแต่ 30 ต.ค. 2026)
--        seat_settings   ตั้งค่าร้าน (1 แถว — ชื่อร้านอ่านจากที่นี่เสมอ, ลิงก์หลักของหน้าแขก, ค่าเริ่มต้นของงานใหม่)
--        seat_venues     ผังสถานที่ต้นแบบ (มีผังร้านในวันสุข อยุธยา ให้พร้อมใช้ 1 ผัง)
--        seat_events     งาน (ชื่อบ่าวสาว, วันเวลา, ผังของงานเอง, ลิงก์/QR หน้าแขก, การตอบรับ, กำหนดการ)
--        seat_groups     กลุ่มแขกของงาน (เพื่อนที่ทำงาน, ญาติฝ่ายเจ้าสาว ฯลฯ)
--        seat_parties    แขก 1 รายการ = 1 ครอบครัว/กลุ่มที่มาด้วยกัน (จำนวนผู้ใหญ่/เด็ก, โต๊ะ, ตอบรับ, เช็คอิน)
--        seat_logs       ประวัติการเปลี่ยนแปลง (ลบงานแล้วประวัติการลบยังอยู่)
--        seat_imports    กันนำเข้ารายชื่อซ้ำเวลากดซ้ำ/เน็ตหลุด
--        seat_env_books / seat_envelopes / seat_env_counts / seat_env_logs  บันทึกซองช่วยงาน (ข้อ 5) — ไม่มีใครอ่านตารางตรงได้
--        (+ ถังไฟล์ seating-public สำหรับโลโก้ร้านและรูปแปลนพื้นหลัง)
--   3) ฟังก์ชันของหน้าจอ seat_* (ผู้ใช้ที่ล็อกอินและมีสิทธิ์เท่านั้น) และฟังก์ชันหน้าแขก seat_pub_* (เรียกได้เฉพาะเซิร์ฟเวอร์ของแอป
--      ผ่านคีย์ service_role — แขกไม่ได้เรียกฐานข้อมูลตรง) หน้าแขกไม่เคยได้เบอร์โทร หมายเหตุ ข้อมูลอาหารของคนอื่น หรือรหัสลิงก์ของใครเลย
--      ค้นชื่อได้ทีละคน (ผลลัพธ์มากเกิน 8 รายการ = ให้พิมพ์ชื่อให้ชัดขึ้น) ดูรายชื่อทั้งหมดไม่ได้
--   4) ผังร้าน "ในวันสุข หมูกระทะ อยุธยา (ผังโดยประมาณ)" 58 โต๊ะแขก + โต๊ะบ่าวสาว = 490 ที่นั่ง
--      (ใส่ครั้งแรกครั้งเดียว — รันไฟล์ซ้ำไม่ทับผังที่แก้ไว้)
--   5) บันทึกซองช่วยงาน (06/12/2569 บอสขอ "อยากให้มีบันทึกซอง"): เลขซองรันต่องาน สองโต๊ะรับซองพร้อมกันไม่ซ้ำ, ยอดใส่หรือไม่ใส่ก็ได้,
--      แก้/ยกเลิกมีประวัติ (ไม่ลบจริง), นับเงินปิดยอด ; ผู้จัดการเห็นยอดทั้งหมด พนักงานเห็นเฉพาะซองที่ตัวเองบันทึก (ผู้จัดการเปิดให้เห็นได้รายงาน)
--   เงินมีเฉพาะซองช่วยงานของบ่าวสาว — ไม่ใช่รายได้ร้าน ไม่เชื่อมระบบขาย/ปิดยอด/บัญชี ; ไม่มีราคา/ค่าบริการในระบบนี้
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-01 → 02 → 04 → 06 มาก่อนแล้ว (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--     fix-07 ถึง fix-11 (b.oncloud / ล็อกออเดอร์) ไม่เกี่ยวกัน รันก่อนหรือหลังก็ได้
--   - รันซ้ำได้ปลอดภัย ไม่ทำให้ข้อมูลเสีย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย)
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้น "ถูกต้อง" (ถ้ามีแถว "ผิด — รันไฟล์นี้ซ้ำ" ให้รันทั้งไฟล์อีกครั้ง)
--   - จากนั้นเปิดสิทธิ์ "ผังงานแต่ง" ให้ทีมในหน้าจัดการผู้ใช้ของแอป
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-01: สิทธิ์ / fix-02: ตัดช่องว่าง / fix-04: ชื่อผู้ทำรายการ + วันไทย / fix-06: ตัวนับจำนวนครั้ง)
-- =========================================================================
do $$
begin
  if to_regprocedure('public.has_perm(text)') is null
     or to_regprocedure('public.product_clean_text(text)') is null
     or to_regprocedure('public.pos_actor_name(uuid)') is null
     or to_regprocedure('public.pos_bkk_today()') is null
     or to_regprocedure('public.rental_rate_hit(text, integer, integer)') is null
     or to_regclass('public.user_profiles') is null
     or to_regclass('storage.buckets') is null
     or to_regclass('storage.objects') is null then
    raise exception 'ต้องรัน supabase-fix-01, 02, 04 และ 06 ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) สิทธิ์ (has_perm นับแอดมินให้แล้ว) — ใช้ใน RLS จึงให้ authenticated เรียกได้
-- =========================================================================
create or replace function public.seat_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_perm('seating') or public.has_perm('seating_manage')
$$;

create or replace function public.seat_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_perm('seating_manage')
$$;

revoke all on function public.seat_staff() from public, anon;
grant execute on function public.seat_staff() to authenticated;
revoke all on function public.seat_manager() from public, anon;
grant execute on function public.seat_manager() to authenticated;

-- รหัสลิงก์ (slug งาน / token แขก) = ตัวเลขฐาน 16 ตัวเล็ก 32 ตัว (สุ่ม 122 บิต) — ใช้เป็นค่าเริ่มต้นของคอลัมน์ จึงสร้างก่อนตาราง
create or replace function public.seat_new_key()
returns text
language sql
volatile
set search_path = public
as $$
  select replace(gen_random_uuid()::text, '-', '')
$$;

-- =========================================================================
-- 2) ตาราง
-- =========================================================================

-- ----- ตั้งค่าร้าน (มีแถวเดียวเสมอ: id = true) -----
create table if not exists public.seat_settings (
  id boolean primary key default true check (id),
  shop_name text not null default 'ผังงานแต่ง' check (char_length(shop_name) between 1 and 100),
  logo_path text check (logo_path is null or logo_path ~ '^logo/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'),
  phone text check (phone is null or char_length(phone) <= 50),
  line_url text check (line_url is null or (char_length(line_url) <= 300 and line_url ~ '^https://')),
  public_base_url text check (public_base_url is null
                              or (char_length(public_base_url) <= 200 and public_base_url ~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?$')),
  default_window_days integer not null default 30 check (default_window_days between 1 and 365),
  default_retention_days integer not null default 90 check (default_retention_days between 7 and 3650),
  default_spare_seats integer not null default 1 check (default_spare_seats between 0 and 10),
  kids_take_seat boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.seat_settings (id) values (true) on conflict (id) do nothing;

-- ----- ผังสถานที่ต้นแบบ (งานคัดลอกผังไปเก็บเอง — แก้ต้นแบบทีหลังไม่กระทบงานที่สร้างไปแล้ว) -----
create table if not exists public.seat_venues (
  id uuid primary key default gen_random_uuid(),
  client_id uuid unique,
  name text not null check (char_length(name) between 1 and 120),
  note text check (note is null or char_length(note) <= 2000),
  address text check (address is null or char_length(address) <= 300),
  map_url text check (map_url is null or (char_length(map_url) <= 500 and map_url ~ '^https://')),
  layout jsonb not null check (jsonb_typeof(layout) = 'object'),
  is_seed boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists idx_seat_venues_list on public.seat_venues (archived, updated_at desc);

-- ----- งาน -----
--   updated_at = เวอร์ชันของข้อมูลงาน / layout_rev = เวอร์ชันของผัง (แยกกัน — แก้ข้อมูลแขกกับบันทึกผังอัตโนมัติไม่ชนกัน)
create table if not exists public.seat_events (
  id uuid primary key default gen_random_uuid(),
  client_id uuid unique,
  slug text not null unique default public.seat_new_key() check (slug ~ '^[0-9a-f]{32}$'),
  name1 text not null check (char_length(name1) between 1 and 80),
  name2 text not null check (char_length(name2) between 1 and 80),
  name1_en text check (name1_en is null or char_length(name1_en) <= 80),
  name2_en text check (name2_en is null or char_length(name2_en) <= 80),
  event_date date not null,
  start_time time,
  venue_id uuid references public.seat_venues (id) on delete set null,
  venue_name text check (venue_name is null or char_length(venue_name) <= 120),
  venue_address text check (venue_address is null or char_length(venue_address) <= 300),
  map_url text check (map_url is null or (char_length(map_url) <= 500 and map_url ~ '^https://')),
  status text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  archived boolean not null default false,
  layout jsonb not null default '{"v": 1, "room": {"w": 30, "d": 20}, "grid": 0.5, "view_rot": 0, "bg": null, "items": []}'::jsonb
    check (jsonb_typeof(layout) = 'object'),
  layout_rev integer not null default 1 check (layout_rev >= 1),
  layout_saved_at timestamptz not null default now(),
  lookup_enabled boolean not null default true,
  rsvp_enabled boolean not null default false,
  rsvp_open_enabled boolean not null default false,
  rsvp_deadline date,
  rsvp_allow_more boolean not null default false,
  show_tablemates boolean not null default true, -- fix-13 (06/12/2569): ค่าเริ่มต้น = เปิด (ฐานข้อมูลเดิมเปลี่ยนด้วย fix-13)
  en_enabled boolean not null default true,
  welcome_text text check (welcome_text is null or char_length(welcome_text) <= 300),
  welcome_text_en text check (welcome_text_en is null or char_length(welcome_text_en) <= 300),
  schedule jsonb not null default '[]'::jsonb check (jsonb_typeof(schedule) = 'array' and jsonb_array_length(schedule) <= 20),
  announcement text check (announcement is null or char_length(announcement) <= 300),
  announcement_en text check (announcement_en is null or char_length(announcement_en) <= 300),
  wifi_name text check (wifi_name is null or char_length(wifi_name) <= 64),
  wifi_pass text check (wifi_pass is null or char_length(wifi_pass) <= 64),
  guest_window_days integer not null default 30 check (guest_window_days between 1 and 365),
  spare_seats integer not null default 1 check (spare_seats between 0 and 10),
  kids_take_seat boolean not null default true,
  note text check (note is null or char_length(note) <= 2000),
  purged_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists idx_seat_events_list on public.seat_events (archived, event_date desc, created_at desc);

-- ----- กลุ่มแขก (ชื่อซ้ำในงานเดียวกันไม่ได้ ไม่สนตัวพิมพ์เล็ก/ใหญ่) -----
create table if not exists public.seat_groups (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.seat_events (id) on delete cascade,
  client_id uuid unique,
  name text not null check (char_length(name) between 1 and 60),
  color text not null default '#8C6A4F' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  show_public boolean not null default true,
  sort integer not null default 0 check (sort between 0 and 9999),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists uq_seat_groups_name on public.seat_groups (event_id, lower(name));

-- ----- แขก (1 แถว = 1 ครอบครัว/กลุ่มที่มาด้วยกัน) -----
create table if not exists public.seat_parties (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.seat_events (id) on delete cascade,
  client_id uuid unique,
  name text not null check (char_length(name) between 1 and 120),
  nickname text check (nickname is null or char_length(nickname) <= 60),
  side text not null default 'both' check (side in ('groom', 'bride', 'both')),
  group_id uuid references public.seat_groups (id) on delete set null,
  adults integer not null default 1 check (adults between 0 and 50),
  kids integer not null default 0 check (kids between 0 and 50),
  members text check (members is null or char_length(members) <= 1000),
  phone text check (phone is null or (char_length(phone) <= 30 and phone ~ '^[0-9+ -]+$')),
  line_name text check (line_name is null or char_length(line_name) <= 60),
  note text check (note is null or char_length(note) <= 1000),
  vip boolean not null default false,
  no_pork boolean not null default false,
  vegetarian boolean not null default false,
  wheelchair boolean not null default false,
  allergy text check (allergy is null or char_length(allergy) <= 200),
  high_chair integer not null default 0 check (high_chair between 0 and 10),
  rsvp text not null default 'pending' check (rsvp in ('pending', 'yes', 'no', 'maybe')),
  rsvp_adults integer check (rsvp_adults is null or rsvp_adults between 0 and 50),
  rsvp_kids integer check (rsvp_kids is null or rsvp_kids between 0 and 50),
  rsvp_message text check (rsvp_message is null or char_length(rsvp_message) <= 500),
  rsvp_at timestamptz,
  rsvp_source text check (rsvp_source is null or rsvp_source in ('staff', 'guest')),
  rsvp_changes integer not null default 0 check (rsvp_changes between 0 and 1000),
  needs_review boolean not null default false,
  dup_of uuid,
  consent_at timestamptz,
  source text not null default 'staff' check (source in ('staff', 'import', 'walkin', 'rsvp_open')),
  token text not null unique default public.seat_new_key() check (token ~ '^[0-9a-f]{32}$'),
  table_id text check (table_id is null or table_id ~ '^[0-9a-f-]{36}$'),
  search_words text[] not null default '{}',
  checked_in_at timestamptz,
  arrived_adults integer check (arrived_adults is null or arrived_adults between 0 and 99),
  arrived_kids integer check (arrived_kids is null or arrived_kids between 0 and 99),
  checkin_desk text check (checkin_desk is null or char_length(checkin_desk) <= 40),
  checked_in_by uuid,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists idx_seat_parties_changes on public.seat_parties (event_id, updated_at);
create index if not exists idx_seat_parties_table on public.seat_parties (event_id, table_id);
create index if not exists idx_seat_parties_review on public.seat_parties (event_id) where needs_review;

-- ----- ประวัติ (party_id ไม่ผูก FK — ลบแขกแล้วประวัติยังอยู่ / ลบงาน = เหลือแถว event_delete ที่ event_id ว่าง 1 แถว) -----
create table if not exists public.seat_logs (
  id bigint generated always as identity primary key,
  event_id uuid references public.seat_events (id) on delete cascade,
  party_id uuid,
  action text not null check (char_length(action) <= 40),
  detail jsonb not null default '{}'::jsonb,
  actor uuid,
  actor_name text,
  created_at timestamptz not null default now()
);
create index if not exists idx_seat_logs_event on public.seat_logs (event_id, created_at desc);
create index if not exists idx_seat_logs_action on public.seat_logs (event_id, action, created_at);

-- ----- กันนำเข้ารายชื่อซ้ำ (รหัสคำขอเดิมส่งซ้ำ = ตอบผลเดิม ไม่สร้างซ้ำ) -----
create table if not exists public.seat_imports (
  client_id uuid primary key,
  event_id uuid not null references public.seat_events (id) on delete cascade,
  created_count integer not null,
  created_at timestamptz default now()
);

-- =========================================================================
-- 2.1) trigger: updated_at = เวอร์ชันของแถว (ต้องมากขึ้นเสมอ แม้แก้สองครั้งในเสี้ยววินาทีเดียวกัน)
-- =========================================================================
create or replace function public.seat_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := greatest(now(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;

-- งาน: บันทึกผัง (layout / layout_rev / layout_saved_at) ไม่ขยับ updated_at — หน้าแก้ข้อมูลงานจะไม่ชนกับการบันทึกผังอัตโนมัติ
create or replace function public.seat_events_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (to_jsonb(new) - 'layout' - 'layout_rev' - 'layout_saved_at' - 'updated_at')
     is distinct from (to_jsonb(old) - 'layout' - 'layout_rev' - 'layout_saved_at' - 'updated_at') then
    new.updated_at := greatest(now(), old.updated_at + interval '1 microsecond');
  else
    new.updated_at := old.updated_at;
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['seat_settings', 'seat_venues', 'seat_groups', 'seat_parties']
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.seat_touch()',
                   t || '_touch', t);
  end loop;
end
$$;
drop trigger if exists seat_events_touch on public.seat_events;
create trigger seat_events_touch before update on public.seat_events
  for each row execute function public.seat_events_touch();

-- =========================================================================
-- 2.2) RLS + สิทธิ์ตาราง: อ่านได้เฉพาะพนักงานผังงานแต่ง / เขียนผ่านฟังก์ชันเท่านั้น / anon อ่านไม่ได้เลย
--      (หน้าแขกใช้ฟังก์ชัน seat_pub_* ผ่านเซิร์ฟเวอร์ของแอป)
-- =========================================================================
do $$
declare
  t text;
begin
  foreach t in array array['seat_settings', 'seat_venues', 'seat_events', 'seat_groups', 'seat_parties', 'seat_logs',
                           'seat_imports']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.seat_staff()))',
                   t || '_select', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end
$$;

revoke all on sequence public.seat_logs_id_seq from anon, authenticated;
grant usage, select on sequence public.seat_logs_id_seq to service_role;

-- =========================================================================
-- 3) ตัวช่วยภายใน (เรียกจาก API ไม่ได้)
-- =========================================================================

-- ผู้ใช้ที่ล็อกอิน + สิทธิ์ผังงานแต่ง (p_manager = ต้องเป็นผู้จัดการ) → uid
create or replace function public.seat_require(p_manager boolean)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบใหม่' using errcode = '42501';
  end if;
  if not public.seat_staff() then
    raise exception 'ไม่มีสิทธิ์ใช้งานระบบผังงานแต่ง' using errcode = '42501';
  end if;
  if p_manager and not public.seat_manager() then
    raise exception 'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

create or replace function public.seat_settings_row()
returns public.seat_settings
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.seat_settings;
begin
  select x.* into s from public.seat_settings as x where x.id;
  if not found then
    insert into public.seat_settings as x (id) values (true) on conflict (id) do nothing;
    select x.* into s from public.seat_settings as x where x.id;
  end if;
  return s;
end;
$$;

-- ประวัติ: ผู้ทำรายการ = ผู้ใช้ที่ล็อกอิน / ไม่มี (หน้าแขกผ่านเซิร์ฟเวอร์) = 'แขก'
create or replace function public.seat_log(p_event_id uuid, p_party_id uuid, p_action text, p_detail jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  insert into public.seat_logs (event_id, party_id, action, detail, actor, actor_name)
  values (p_event_id, p_party_id, p_action, coalesce(p_detail, '{}'::jsonb), v_uid,
          coalesce(public.pos_actor_name(v_uid), 'แขก'));
end;
$$;

-- ----- อ่านค่าจาก JSON — ข้อความ error ภาษาไทยบอกชื่อช่อง -----
-- ข้อความ: null/ไม่มี/ว่าง = null (p_min > 0 = บังคับใส่), ตัดช่องว่างหัวท้าย (เก็บการขึ้นบรรทัดข้างใน), ตัวเลขรับเป็นข้อความ
create or replace function public.seat_json_text(p_value jsonb, p_label text, p_min integer, p_max integer)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    v := null;
  elsif jsonb_typeof(p_value) in ('string', 'number') then
    v := nullif(public.product_clean_text(p_value #>> '{}'), '');
  else
    raise exception '%ไม่ถูกต้อง', p_label;
  end if;
  if v is null then
    if p_min > 0 then
      raise exception 'กรุณาใส่%', p_label;
    end if;
    return null;
  end if;
  if char_length(v) < p_min then
    raise exception '%ต้องมีอย่างน้อย % ตัวอักษร', p_label, p_min;
  end if;
  if char_length(v) > p_max then
    raise exception '%ยาวเกินไป (สูงสุด % ตัวอักษร)', p_label, p_max;
  end if;
  return v;
end;
$$;

create or replace function public.seat_json_int(p_value jsonb, p_label text, p_min integer, p_max integer)
returns integer
language plpgsql
immutable
set search_path = public
as $$
declare
  v_text text;
  v numeric;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_value) = 'number' then
    v := (p_value #>> '{}')::numeric;
  elsif jsonb_typeof(p_value) = 'string' then
    v_text := public.product_clean_text(p_value #>> '{}');
    if v_text = '' then
      return null;
    end if;
    if v_text !~ '^-?[0-9]{1,9}$' then
      raise exception '%ต้องเป็นจำนวนเต็ม % ถึง %', p_label, p_min, p_max;
    end if;
    v := v_text::numeric;
  else
    raise exception '%ต้องเป็นจำนวนเต็ม % ถึง %', p_label, p_min, p_max;
  end if;
  if v <> trunc(v) or v < p_min or v > p_max then
    raise exception '%ต้องเป็นจำนวนเต็ม % ถึง %', p_label, p_min, p_max;
  end if;
  return v::integer;
end;
$$;

create or replace function public.seat_json_bool(p_value jsonb, p_label text)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_value) = 'boolean' then
    return (p_value #>> '{}')::boolean;
  end if;
  raise exception '%ไม่ถูกต้อง', p_label;
end;
$$;

create or replace function public.seat_json_date(p_value jsonb, p_label text)
returns date
language plpgsql
immutable
set search_path = public
as $$
declare
  v text;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_value) <> 'string' then
    raise exception '%ไม่ถูกต้อง', p_label;
  end if;
  v := public.product_clean_text(p_value #>> '{}');
  if v = '' then
    return null;
  end if;
  if v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception '%ไม่ถูกต้อง', p_label;
  end if;
  begin
    return v::date;
  exception when others then
    raise exception '%ไม่ถูกต้อง', p_label;
  end;
end;
$$;

-- เวลา 'HH:MM' (หรือ 'HH:MM:SS') 00:00–23:59
create or replace function public.seat_json_time(p_value jsonb, p_label text)
returns time
language plpgsql
immutable
set search_path = public
as $$
declare
  v text;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_value) <> 'string' then
    raise exception '%ไม่ถูกต้อง', p_label;
  end if;
  v := public.product_clean_text(p_value #>> '{}');
  if v = '' then
    return null;
  end if;
  if v !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' then
    raise exception '%ต้องเป็นเวลาแบบ ชั่วโมง:นาที (เช่น 17:30)', p_label;
  end if;
  return v::time;
end;
$$;

create or replace function public.seat_json_uuid(p_value jsonb, p_label text)
returns uuid
language plpgsql
immutable
set search_path = public
as $$
declare
  v text;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_value) = 'string' then
    v := public.product_clean_text(p_value #>> '{}');
    if v = '' then
      return null;
    end if;
    if v ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return v::uuid;
    end if;
  end if;
  raise exception '%ไม่ถูกต้อง', p_label;
end;
$$;

-- ค่าที่ต้องเป็นหนึ่งในรายการ (null/ไม่มี = null)
create or replace function public.seat_json_enum(p_value jsonb, p_label text, p_allowed text[])
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_value) <> 'string' then
    raise exception '%ไม่ถูกต้อง', p_label;
  end if;
  v := public.product_clean_text(p_value #>> '{}');
  if v = '' then
    return null;
  end if;
  if not (v = any(p_allowed)) then
    raise exception '%ไม่ถูกต้อง', p_label;
  end if;
  return v;
end;
$$;

-- ลิงก์ https:// เท่านั้น (กันลิงก์ javascript:/data: ที่หน้าเว็บเปิดแล้วอันตราย)
create or replace function public.seat_json_url(p_value jsonb, p_label text, p_max integer)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text;
begin
  v := public.seat_json_text(p_value, p_label, 0, p_max);
  if v is not null and v !~ '^https://[^[:space:]]+$' then
    raise exception '%ต้องขึ้นต้นด้วย https://', p_label;
  end if;
  return v;
end;
$$;

-- เบอร์โทร: ตัวเลข + - ช่องว่าง ไม่เกิน 30 ตัว (เก็บตามที่พิมพ์ — แค่ตัดช่องว่างหัวท้าย)
create or replace function public.seat_json_phone(p_value jsonb, p_label text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text;
begin
  v := public.seat_json_text(p_value, p_label, 0, 30);
  if v is not null and v !~ '^[0-9+ -]+$' then
    raise exception '%ใส่ได้เฉพาะตัวเลข + - และช่องว่าง', p_label;
  end if;
  return v;
end;
$$;

-- เหตุผล (บังคับ 2..300 ตัวอักษร)
create or replace function public.seat_reason(p_value text, p_label text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text := nullif(public.product_clean_text(coalesce(p_value, '')), '');
begin
  if v is null or char_length(v) < 2 or char_length(v) > 300 then
    raise exception 'กรุณาระบุ% (2–300 ตัวอักษร)', p_label;
  end if;
  return v;
end;
$$;

-- เทียบเวอร์ชันแถว (updated_at ที่หน้าจอโหลดมา) — ไม่ตรง = มีเครื่องอื่นแก้ไปแล้ว
create or replace function public.seat_check_version(p_current timestamptz, p_given text)
returns void
language plpgsql
immutable
set search_path = public
as $$
declare
  v timestamptz;
begin
  if p_given is null or btrim(p_given) = '' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  begin
    v := p_given::timestamptz;
  exception when others then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end;
  if v is distinct from p_current then
    raise exception 'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดใหม่';
  end if;
end;
$$;

-- ----- ค้นชื่อภาษาไทย (ต้องตรงกับ lib/seatingSearch.ts และ tools/norm_vectors.py ทุกตัวอักษร) -----
-- clean: ช่องว่างทุกแบบ (เว้นวรรคไม่ตัดบรรทัด U+00A0, U+0085, ช่องว่างกว้างศูนย์ ฯลฯ ชุดเดียวกับ product_clean_text) = เว้นวรรคธรรมดา
--        → ตัวเล็ก + ตัดช่องว่างหัวท้าย → ตัดคำนำหน้า 1 ครั้ง → ตัดคำท้าย (ครอบครัว/+3/(2)) 2 ครั้ง
--        (ไม่พึ่ง \s ของแต่ละภาษา — Postgres กับ JavaScript นับช่องว่างไม่เหมือนกัน)
create or replace function public.seat_clean(p text)
returns text
language sql
immutable
set search_path = public
as $$
  select regexp_replace(
           regexp_replace(
             regexp_replace(
               regexp_replace(
                 lower(btrim(regexp_replace(coalesce(p, ''),
                   '[\x09-\x0d\x20\x85\xa0\x1680\x180e\x2000-\x200f\x2028-\x202f\x205f-\x2064\x3000\xfeff]+', ' ', 'g'), ' ')),
                 '^(นางสาว|นาง|นาย|น\.ส\.|นส\.|คุณ|ดร\.|ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|mrs\.?|mr\.?|ms\.?|miss|dr\.?)\s*', ''),
               '\s*(และครอบครัว|ครอบครัว|และคณะ|และแฟน|\+\s*\d+|\(\s*\d+\s*\))\s*$', ''),
             '\s*(และครอบครัว|ครอบครัว|และคณะ|และแฟน|\+\s*\d+|\(\s*\d+\s*\))\s*$', ''),
           '^[[:space:]]+|[[:space:]]+$', '', 'g')
$$;

-- norm: ตัวเล็ก → ตัดวรรณยุกต์/ไม้ไต่คู้/การันต์ (U+0E47..U+0E4C) → เก็บเฉพาะ 0-9 a-z และอักษรไทย U+0E01..U+0E5B
create or replace function public.seat_norm(s text)
returns text
language sql
immutable
set search_path = public
as $$
  select regexp_replace(
           regexp_replace(lower(coalesce(s, '')), '[็-์]', '', 'g'),
           '[^0-9a-zก-๛]', '', 'g')
$$;

-- คำค้นของแขก 1 รายการ (ชื่อ, ชื่อเล่น, ชื่อคนที่มาด้วย) — ไม่ซ้ำ ยาว ≥ 2 ตัว ไม่เกิน 40 คำ เรียงตามลำดับที่พบ
create or replace function public.seat_search_words(p_name text, p_nickname text, p_members text)
returns text[]
language plpgsql
immutable
set search_path = public
as $$
declare
  v_out text[] := '{}';
  v_parts text[];
  v_p text;
  v_t text;
  v_c text;
  v_cands text[];
begin
  v_parts := array[p_name, p_nickname] || regexp_split_to_array(coalesce(p_members, ''), '[,;\n]+');
  foreach v_p in array v_parts
  loop
    v_t := public.seat_clean(v_p);
    continue when v_t = '';
    v_cands := array[public.seat_norm(v_t)]
               || coalesce((select array_agg(public.seat_norm(w.word) order by w.ord)
                              from regexp_split_to_table(v_t, '\s+') with ordinality as w(word, ord)), '{}'::text[])
               || array[public.seat_norm(regexp_replace(v_t,
                          '^(พี่|น้อง|ลุง|ป้า|น้า|ยาย|ปู่|ย่า|ครู|อาจารย์|หมอ|เฮีย|เจ๊)\s*', ''))];
    foreach v_c in array v_cands
    loop
      if char_length(v_c) >= 2 and not (v_c = any(v_out)) then
        v_out := v_out || v_c;
      end if;
    end loop;
  end loop;
  return v_out[1:40];
end;
$$;

create or replace function public.seat_query_key(q text)
returns text
language sql
immutable
set search_path = public
as $$
  select public.seat_norm(public.seat_clean(q))
$$;

-- คำค้นอัปเดตเองทุกครั้งที่ชื่อ/ชื่อเล่น/คนที่มาด้วยเปลี่ยน
create or replace function public.seat_parties_words()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.search_words := public.seat_search_words(new.name, new.nickname, new.members);
  return new;
end;
$$;

drop trigger if exists seat_parties_words on public.seat_parties;
create trigger seat_parties_words before insert or update of name, nickname, members on public.seat_parties
  for each row execute function public.seat_parties_words();

-- ----- ผัง (LayoutDoc) -----
-- ชนิดของในผัง 42 แบบตามรายการในสเปก §4.10 (ต้องตรงกับ SEAT_ITEM_TYPES ใน lib/seatingItems.ts ทุกตัว ลำดับเดียวกัน)
create or replace function public.seat_item_types()
returns text[]
language sql
immutable
set search_path = public
as $$
  select array['table',
               'stage', 'aisle', 'arch', 'dance-floor', 'backdrop', 'photo-booth', 'monk-seats', 'water-pouring',
               'led-screen', 'speaker', 'dj',
               'buffet', 'food-station', 'bar', 'dessert', 'refill', 'dish-return', 'cake',
               'registration', 'gift', 'souvenir', 'guestbook', 'sign',
               'entrance', 'exit', 'emergency-exit', 'restroom', 'parking', 'kitchen', 'cashier', 'smoking', 'playground',
               'building', 'wall', 'pillar', 'door', 'tree', 'plant', 'water',
               'zone', 'label']::text[]
$$;

-- ชนิดที่ค่าเริ่มต้น "ไม่แสดงให้แขกเห็น" (pub ไม่ได้ตั้ง) — ตรงกับ ITEM_CATALOG[type].pub = false
create or replace function public.seat_item_hidden_types()
returns text[]
language sql
immutable
set search_path = public
as $$
  select array['speaker', 'kitchen', 'cashier']::text[]
$$;

-- ตัวเลขของรายการในผัง: ต้องเป็น number จริงในช่วงที่กำหนด → ปัด 3 ตำแหน่ง
create or replace function public.seat_layout_num(p_value jsonb, p_where text, p_label text, p_min numeric, p_max numeric,
                                                  p_required boolean)
returns numeric
language plpgsql
immutable
set search_path = public
as $$
declare
  v numeric;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    if p_required then
      raise exception '%: กรุณาใส่%', p_where, p_label;
    end if;
    return null;
  end if;
  if jsonb_typeof(p_value) <> 'number' then
    raise exception '%: %ต้องเป็นตัวเลข', p_where, p_label;
  end if;
  v := (p_value #>> '{}')::numeric;
  if v < p_min or v > p_max then
    raise exception '%: %ต้องอยู่ระหว่าง % ถึง %', p_where, p_label, trim_scale(p_min), trim_scale(p_max);
  end if;
  return trim_scale(round(v, 3));
end;
$$;

create or replace function public.seat_layout_int(p_value jsonb, p_where text, p_label text, p_min integer, p_max integer,
                                                  p_required boolean)
returns integer
language plpgsql
immutable
set search_path = public
as $$
declare
  v numeric;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    if p_required then
      raise exception '%: %ต้องเป็น %–%', p_where, p_label, p_min, p_max;
    end if;
    return null;
  end if;
  if jsonb_typeof(p_value) <> 'number' then
    raise exception '%: %ต้องเป็น %–%', p_where, p_label, p_min, p_max;
  end if;
  v := (p_value #>> '{}')::numeric;
  if v <> trunc(v) or v < p_min or v > p_max then
    raise exception '%: %ต้องเป็น %–%', p_where, p_label, p_min, p_max;
  end if;
  return v::integer;
end;
$$;

create or replace function public.seat_layout_text(p_value jsonb, p_where text, p_label text, p_max integer)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_value) <> 'string' then
    raise exception '%: %ไม่ถูกต้อง', p_where, p_label;
  end if;
  v := nullif(public.product_clean_text(p_value #>> '{}'), '');
  if v is not null and char_length(v) > p_max then
    raise exception '%: %ยาวเกินไป (สูงสุด % ตัวอักษร)', p_where, p_label, p_max;
  end if;
  return v;
end;
$$;

create or replace function public.seat_layout_bool(p_value jsonb, p_where text, p_label text)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_value) <> 'boolean' then
    raise exception '%: %ไม่ถูกต้อง', p_where, p_label;
  end if;
  return (p_value #>> '{}')::boolean;
end;
$$;

-- ตรวจ + จัดรูปผังทั้งเอกสาร → คืนผังที่จัดรูปแล้ว (ตัดคีย์ที่ไม่รู้จัก, มุมหมุน mod 360, ตัวเลขปัด 3 ตำแหน่ง)
--   error บอกลำดับรายการ เช่น "รายการที่ 12 (table): จำนวนที่นั่งต้องเป็น 1–60"
create or replace function public.seat_check_layout(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_types text[] := public.seat_item_types();
  v_room_w numeric;
  v_room_d numeric;
  v_grid numeric;
  v_rot integer;
  v_bg jsonb;
  v_b jsonb;
  v_items jsonb := '[]'::jsonb;
  v_it jsonb;
  v_n integer;
  v_i integer := 0;
  v_where text;
  v_type text;
  v_id text;
  v_ids text[] := '{}';
  v_codes text[] := '{}';
  v_code text;
  v_num integer;
  v_prefix text;
  v_name text;
  v_out jsonb;
  v_r numeric;
  v_txt text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ผังไม่ถูกต้อง';
  end if;
  if pg_column_size(p) > 600000 then
    raise exception 'ผังใหญ่เกินไป (สูงสุดประมาณ 600 KB) — ลดจำนวนรายการหรือข้อความในผัง';
  end if;
  if p ? 'v' and p -> 'v' <> '1'::jsonb then
    raise exception 'ผังไม่ถูกต้อง (รุ่นของผังไม่รองรับ)';
  end if;
  if jsonb_typeof(p -> 'room') is distinct from 'object' then
    raise exception 'ผังไม่ถูกต้อง: ไม่มีขนาดพื้นที่';
  end if;
  v_room_w := public.seat_layout_num(p -> 'room' -> 'w', 'ขนาดพื้นที่', 'ความกว้าง (เมตร)', 2, 300, true);
  v_room_d := public.seat_layout_num(p -> 'room' -> 'd', 'ขนาดพื้นที่', 'ความลึก (เมตร)', 2, 300, true);
  v_grid := coalesce(public.seat_layout_num(p -> 'grid', 'ผัง', 'ระยะตาราง (เมตร)', 0.1, 5, false), 0.5);
  v_rot := coalesce(public.seat_layout_int(p -> 'view_rot', 'ผัง', 'มุมมองของแขก', 0, 270, false), 0);
  if v_rot not in (0, 90, 180, 270) then
    raise exception 'ผัง: มุมมองของแขกต้องเป็น 0, 90, 180 หรือ 270 องศา';
  end if;

  v_b := p -> 'bg';
  if v_b is null or jsonb_typeof(v_b) = 'null' then
    v_bg := null;
  elsif jsonb_typeof(v_b) <> 'object' then
    raise exception 'รูปพื้นหลังไม่ถูกต้อง';
  else
    v_txt := v_b ->> 'path';
    if jsonb_typeof(v_b -> 'path') is distinct from 'string' or v_txt !~ '^bg/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$' then
      raise exception 'รูปพื้นหลังไม่ถูกต้อง (ที่อยู่ไฟล์)';
    end if;
    v_bg := jsonb_build_object(
      'path', v_txt,
      'x', public.seat_layout_num(v_b -> 'x', 'รูปพื้นหลัง', 'ตำแหน่ง x', -1000, 1000, true),
      'y', public.seat_layout_num(v_b -> 'y', 'รูปพื้นหลัง', 'ตำแหน่ง y', -1000, 1000, true),
      'w', public.seat_layout_num(v_b -> 'w', 'รูปพื้นหลัง', 'ความกว้าง', 0.001, 2000, true),
      'h', public.seat_layout_num(v_b -> 'h', 'รูปพื้นหลัง', 'ความสูง', 0.001, 2000, true),
      'opacity', coalesce(public.seat_layout_num(v_b -> 'opacity', 'รูปพื้นหลัง', 'ความทึบ', 0, 1, false), 1),
      'locked', coalesce(public.seat_layout_bool(v_b -> 'locked', 'รูปพื้นหลัง', 'การล็อก'), false));
  end if;

  if p ? 'items' and jsonb_typeof(p -> 'items') = 'null' then
    v_n := 0;
  elsif jsonb_typeof(p -> 'items') is distinct from 'array' and p ? 'items' then
    raise exception 'ผังไม่ถูกต้อง: รายการของในผังต้องเป็นรายการ';
  else
    v_n := coalesce(jsonb_array_length(p -> 'items'), 0);
  end if;
  if v_n > 1500 then
    raise exception 'ของในผังมากเกินไป (% รายการ — สูงสุด 1500)', v_n;
  end if;

  for v_it in select x.value from jsonb_array_elements(coalesce(p -> 'items', '[]'::jsonb)) with ordinality as x(value, ord)
                 order by x.ord
  loop
    v_i := v_i + 1;
    if jsonb_typeof(v_it) <> 'object' then
      raise exception 'รายการที่ %: ข้อมูลไม่ถูกต้อง', v_i;
    end if;
    v_type := v_it ->> 'type';
    if jsonb_typeof(v_it -> 'type') is distinct from 'string' or not (v_type = any(v_types)) then
      raise exception 'รายการที่ %: ชนิดของไม่ถูกต้อง (%)', v_i, coalesce(left(v_type, 40), '-');
    end if;
    v_where := 'รายการที่ ' || v_i || ' (' || v_type || ')';
    v_id := v_it ->> 'id';
    if jsonb_typeof(v_it -> 'id') is distinct from 'string'
       or v_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception '%: รหัสรายการไม่ถูกต้อง', v_where;
    end if;
    if v_id = any(v_ids) then
      raise exception '%: รหัสรายการซ้ำกับรายการอื่น', v_where;
    end if;
    v_ids := v_ids || v_id;

    v_r := public.seat_layout_num(v_it -> 'rot', v_where, 'มุมหมุน', -1000000, 1000000, false);
    v_r := coalesce(v_r, 0);
    v_r := v_r - 360 * floor(v_r / 360);

    v_out := jsonb_build_object(
      'id', v_id,
      'type', v_type,
      'x', public.seat_layout_num(v_it -> 'x', v_where, 'ตำแหน่ง x', -20, v_room_w + 20, true),
      'y', public.seat_layout_num(v_it -> 'y', v_where, 'ตำแหน่ง y', -20, v_room_d + 20, true),
      'w', public.seat_layout_num(v_it -> 'w', v_where, 'ความกว้าง', 0.1, 300, true),
      'h', public.seat_layout_num(v_it -> 'h', v_where, 'ความยาว', 0.1, 300, true),
      'rot', trim_scale(round(v_r, 3)),
      'label', public.seat_layout_text(v_it -> 'label', v_where, 'ข้อความ', 80),
      'label_en', public.seat_layout_text(v_it -> 'label_en', v_where, 'ข้อความภาษาอังกฤษ', 80),
      'locked', public.seat_layout_bool(v_it -> 'locked', v_where, 'การล็อก'),
      'fixed', public.seat_layout_bool(v_it -> 'fixed', v_where, 'การยึดตำแหน่ง'),
      'pub', public.seat_layout_bool(v_it -> 'pub', v_where, 'การแสดงให้แขกเห็น'),
      'main', public.seat_layout_bool(v_it -> 'main', v_where, 'ทางเข้าหลัก'));
    v_txt := v_it ->> 'color';
    if v_it ? 'color' and jsonb_typeof(v_it -> 'color') <> 'null' then
      if jsonb_typeof(v_it -> 'color') <> 'string' or v_txt !~ '^#[0-9A-Fa-f]{6}$' then
        raise exception '%: สีไม่ถูกต้อง', v_where;
      end if;
      v_out := v_out || jsonb_build_object('color', v_txt);
    end if;

    if v_type = 'table' then
      v_txt := v_it ->> 'shape';
      if jsonb_typeof(v_it -> 'shape') is distinct from 'string' or v_txt not in ('round', 'rect', 'square') then
        raise exception '%: รูปทรงโต๊ะไม่ถูกต้อง', v_where;
      end if;
      v_out := v_out || jsonb_build_object('shape', v_txt);
      v_txt := v_it ->> 'role';
      if jsonb_typeof(v_it -> 'role') is distinct from 'string'
         or v_txt not in ('guest', 'head', 'vip', 'kids', 'cocktail', 'lounge') then
        raise exception '%: ประเภทโต๊ะไม่ถูกต้อง', v_where;
      end if;
      v_out := v_out || jsonb_build_object('role', v_txt);
      v_prefix := null;
      if v_it ? 'prefix' and jsonb_typeof(v_it -> 'prefix') <> 'null' then
        v_prefix := v_it ->> 'prefix';
        if jsonb_typeof(v_it -> 'prefix') <> 'string' or v_prefix !~ '^[A-Za-zก-ฮ0-9]{0,4}$' then
          raise exception '%: อักษรนำหน้าเลขโต๊ะใช้ได้เฉพาะตัวอักษร/ตัวเลข ไม่เกิน 4 ตัว', v_where;
        end if;
        v_prefix := nullif(v_prefix, '');
      end if;
      v_num := public.seat_layout_int(v_it -> 'num', v_where, 'เลขโต๊ะ', 0, 9999, false);
      v_name := public.seat_layout_text(v_it -> 'name', v_where, 'ชื่อโต๊ะ', 60);
      v_out := v_out || jsonb_build_object(
        'prefix', v_prefix,
        'num', v_num,
        'name', v_name,
        'name_en', public.seat_layout_text(v_it -> 'name_en', v_where, 'ชื่อโต๊ะภาษาอังกฤษ', 60),
        'seats', public.seat_layout_int(v_it -> 'seats', v_where, 'จำนวนที่นั่ง', 1, 60, true),
        'stoves', public.seat_layout_int(v_it -> 'stoves', v_where, 'จำนวนเตา', 0, 10, false),
        'hint', public.seat_layout_text(v_it -> 'hint', v_where, 'คำบอกทาง', 120),
        'hint_en', public.seat_layout_text(v_it -> 'hint_en', v_where, 'คำบอกทางภาษาอังกฤษ', 120));
      if v_num is not null then
        v_code := coalesce(v_prefix, '') || v_num::text;
        if upper(v_code) = any(v_codes) then
          raise exception 'เลขโต๊ะ % ซ้ำกัน', v_code;
        end if;
        v_codes := v_codes || upper(v_code);
      end if;
    end if;
    v_items := v_items || jsonb_build_array(jsonb_strip_nulls(v_out));
  end loop;

  return jsonb_build_object('v', 1,
                            'room', jsonb_build_object('w', v_room_w, 'd', v_room_d),
                            'grid', v_grid,
                            'view_rot', v_rot,
                            'bg', v_bg,
                            'items', v_items);
end;
$$;

-- ผังว่าง (ห้อง กว้าง × ลึก เมตร)
create or replace function public.seat_empty_layout(p_w numeric, p_d numeric)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select jsonb_build_object('v', 1, 'room', jsonb_build_object('w', coalesce(p_w, 30), 'd', coalesce(p_d, 20)),
                            'grid', 0.5, 'view_rot', 0, 'bg', null, 'items', '[]'::jsonb)
$$;

-- โต๊ะในผัง: code = name ถ้าไม่มีเลข / prefix+เลข ; title = name ถ้ามี / 'โต๊ะ ' + code
create or replace function public.seat_layout_tables(p jsonb)
returns table (id text, code text, title text, seats integer)
language sql
immutable
set search_path = public
as $$
  select t.id, t.code, coalesce(t.name, 'โต๊ะ ' || t.code), t.seats
    from (
      select i ->> 'id' as id,
             case when i ? 'num' then coalesce(i ->> 'prefix', '') || (i ->> 'num')
                  else coalesce(i ->> 'name', '') end as code,
             nullif(i ->> 'name', '') as name,
             coalesce((i ->> 'seats')::integer, 0) as seats
        from jsonb_array_elements(coalesce(p -> 'items', '[]'::jsonb)) as i
       where i ->> 'type' = 'table'
    ) as t
$$;

-- ----- ที่นั่งที่แขก 1 รายการใช้ (ต้องตรงกับ partyNeed() ใน lib/seating.ts) -----
--   เช็คอินแล้ว = จำนวนที่มาจริง (มาถึงงานแล้วนั่งโต๊ะจริง แม้เคยตอบไม่มา/ยังรอตรวจ) ; ไม่มา / รอตรวจ = 0 ;
--   ตอบมาพร้อมจำนวน = จำนวนที่ตอบ ; อื่นๆ = จำนวนที่เชิญ
create or replace function public.seat_party_need(p public.seat_parties, p_kids_take_seat boolean)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
           when p.arrived_adults is not null or p.arrived_kids is not null
             then coalesce(p.arrived_adults, 0) + case when p_kids_take_seat then coalesce(p.arrived_kids, 0) else 0 end
           when p.rsvp = 'no' or p.needs_review then 0
           when p.rsvp = 'yes' and p.rsvp_adults is not null
             then p.rsvp_adults + case when p_kids_take_seat then coalesce(p.rsvp_kids, 0) else 0 end
           else p.adults + case when p_kids_take_seat then p.kids else 0 end
         end
$$;

-- จำนวนคนของแขก 1 รายการ (ผู้ใหญ่ + เด็ก ตามตัวเลขที่รู้ล่าสุด — ไม่สนว่าตอบไม่มา)
create or replace function public.seat_party_size(p public.seat_parties)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
           when p.arrived_adults is not null or p.arrived_kids is not null
             then coalesce(p.arrived_adults, 0) + coalesce(p.arrived_kids, 0)
           when p.rsvp = 'yes' and p.rsvp_adults is not null then p.rsvp_adults + coalesce(p.rsvp_kids, 0)
           else p.adults + p.kids
         end
$$;

-- ที่นั่งที่ใช้แล้วต่อโต๊ะของงาน
create or replace function public.seat_table_fill(p_event_id uuid)
returns table (table_id text, fill integer)
language sql
stable
security definer
set search_path = public
as $$
  select p.table_id, sum(public.seat_party_need(p, e.kids_take_seat))::integer
    from public.seat_parties as p
    join public.seat_events as e on e.id = p.event_id
   where p.event_id = p_event_id and p.table_id is not null
   group by p.table_id
$$;

-- ----- งานสำหรับเขียน: ไม่พบ / เก็บถาวร / ลบข้อมูลส่วนตัวแล้ว (p_party_write) → error ภาษาไทย
--       p_exclusive = ล็อกแถวงานแบบ for update (จัดโต๊ะ/บันทึกผัง — สองเครื่องพร้อมกันต้องต่อคิว)
create or replace function public.seat_event_for_write(p_id uuid, p_party_write boolean, p_exclusive boolean)
returns public.seat_events
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
begin
  if p_exclusive then
    select x.* into e from public.seat_events as x where x.id = p_id for update;
  else
    select x.* into e from public.seat_events as x where x.id = p_id for share;
  end if;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  if e.archived then
    raise exception 'งานนี้ถูกเก็บถาวรแล้ว — เปิดกลับก่อนแก้ไข';
  end if;
  if p_party_write and e.purged_at is not null then
    raise exception 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว แก้ไขไม่ได้';
  end if;
  return e;
end;
$$;

-- โต๊ะนี้อยู่ในผังของงานไหม (null = ไม่นั่งโต๊ะ ผ่าน)
create or replace function public.seat_check_table(p_layout jsonb, p_table_id text)
returns text
language plpgsql
immutable
set search_path = public
as $$
begin
  if p_table_id is null then
    return null;
  end if;
  if not exists (select 1 from public.seat_layout_tables(p_layout) as t where t.id = p_table_id) then
    raise exception 'ไม่พบโต๊ะนี้ในผัง (อาจถูกลบออกจากผังแล้ว) กรุณาโหลดใหม่';
  end if;
  return p_table_id;
end;
$$;

-- =========================================================================
-- 4) JSON ที่หน้าจอใช้ (คีย์ตรงกับ type ใน lib/seating.ts)
-- =========================================================================
create or replace function public.seat_hhmm(p time)
returns text
language sql
immutable
set search_path = public
as $$
  select to_char(p, 'HH24:MI')
$$;

create or replace function public.seat_settings_json()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'shop_name', s.shop_name,
           'logo_path', s.logo_path,
           'logo_url_path', case when s.logo_path is null then null
                                 else '/storage/v1/object/public/seating-public/' || s.logo_path end,
           'phone', s.phone,
           'line_url', s.line_url,
           'public_base_url', s.public_base_url,
           'default_window_days', s.default_window_days,
           'default_retention_days', s.default_retention_days,
           'default_spare_seats', s.default_spare_seats,
           'kids_take_seat', s.kids_take_seat,
           'updated_at', s.updated_at)
    from public.seat_settings_row() as s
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
           'created_at', v.created_at, 'updated_at', v.updated_at)
         || case when p_with_layout then jsonb_build_object('layout', v.layout) else '{}'::jsonb end
$$;

-- สถานะหน้าแขก: closed (เก็บถาวร/ปิดงาน/ลบข้อมูลแล้ว/เลยช่วงเปิดหลังวันงาน) / draft / ok
create or replace function public.seat_pub_state(e public.seat_events)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
           when e.archived or e.status = 'closed' or e.purged_at is not null
                or public.pos_bkk_today() > e.event_date + e.guest_window_days then 'closed'
           when e.status = 'draft' then 'draft'
           else 'ok'
         end
$$;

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
$$;

create or replace function public.seat_group_json(g public.seat_groups)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select jsonb_build_object('id', g.id, 'event_id', g.event_id, 'name', g.name, 'color', g.color,
                            'show_public', g.show_public, 'sort', g.sort, 'updated_at', g.updated_at)
$$;

-- แขก (ไม่มี search_words / rsvp_changes / consent_at)
create or replace function public.seat_party_json(p public.seat_parties)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'id', p.id, 'event_id', p.event_id, 'name', p.name, 'nickname', p.nickname, 'side', p.side,
           'group_id', p.group_id, 'adults', p.adults, 'kids', p.kids, 'members', p.members, 'phone', p.phone,
           'line_name', p.line_name, 'note', p.note, 'vip', p.vip, 'no_pork', p.no_pork, 'vegetarian', p.vegetarian,
           'wheelchair', p.wheelchair, 'allergy', p.allergy, 'high_chair', p.high_chair)
         || jsonb_build_object(
           'rsvp', p.rsvp, 'rsvp_adults', p.rsvp_adults, 'rsvp_kids', p.rsvp_kids, 'rsvp_message', p.rsvp_message,
           'rsvp_at', p.rsvp_at, 'rsvp_source', p.rsvp_source, 'needs_review', p.needs_review, 'dup_of', p.dup_of,
           'source', p.source, 'token', p.token, 'table_id', p.table_id)
         || jsonb_build_object(
           'checked_in_at', p.checked_in_at, 'arrived_adults', p.arrived_adults, 'arrived_kids', p.arrived_kids,
           'checkin_desk', p.checkin_desk, 'checked_in_by_name', public.pos_actor_name(p.checked_in_by),
           'created_at', p.created_at, 'updated_at', p.updated_at)
$$;

-- แขกหลายรายการ (เรียงตามเวลาที่เพิ่ม)
create or replace function public.seat_parties_json(p_ids uuid[])
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(public.seat_party_json(p) order by p.created_at, p.id), '[]'::jsonb)
    from public.seat_parties as p
   where p.id = any(p_ids)
$$;

-- ของในผังที่แขกเห็นได้ (pub จริง หรือไม่ได้ตั้ง + ชนิดนั้นแสดงโดยค่าเริ่มต้น) — ไม่มีรูปพื้นหลัง/ล็อก/เลขดิบ/จำนวนคน
create or replace function public.seat_pub_items(p_layout jsonb)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select coalesce(jsonb_agg(
           jsonb_strip_nulls(jsonb_build_object(
             'id', i ->> 'id', 'type', i ->> 'type', 'x', i -> 'x', 'y', i -> 'y', 'w', i -> 'w', 'h', i -> 'h',
             'rot', i -> 'rot', 'shape', i -> 'shape', 'role', i -> 'role', 'label', i -> 'label',
             'label_en', i -> 'label_en',
             'code', case when i ->> 'type' = 'table' then
                            case when i ? 'num' then coalesce(i ->> 'prefix', '') || (i ->> 'num')
                                 else coalesce(i ->> 'name', '') end
                     end,
             'name', i -> 'name', 'name_en', i -> 'name_en', 'seats', i -> 'seats', 'hint', i -> 'hint',
             'hint_en', i -> 'hint_en', 'main', i -> 'main', 'color', i -> 'color'))
           order by x.ord), '[]'::jsonb)
    from jsonb_array_elements(coalesce(p_layout -> 'items', '[]'::jsonb)) with ordinality as x(i, ord)
   where case when jsonb_typeof(i -> 'pub') = 'boolean' then (i ->> 'pub')::boolean
              else not ((i ->> 'type') = any(public.seat_item_hidden_types())) end
$$;

-- โต๊ะของแขก (หน้าแขก): {id, code, title, title_en, hint, hint_en, seats, free}
-- โต๊ะที่ปิด "แสดงให้แขกเห็น" = null (เกณฑ์เดียวกับ seat_pub_items — แขกเห็นว่ายังไม่ได้จัดโต๊ะ ไม่เห็นชื่อ/คำบอกทาง/เพื่อนร่วมโต๊ะ)
create or replace function public.seat_pub_table_json(e public.seat_events, p_table_id text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'id', i ->> 'id',
           'code', case when i ? 'num' then coalesce(i ->> 'prefix', '') || (i ->> 'num') else coalesce(i ->> 'name', '') end,
           'title', coalesce(i ->> 'name', 'โต๊ะ ' || case when i ? 'num' then coalesce(i ->> 'prefix', '') || (i ->> 'num')
                                                          else '' end),
           'title_en', coalesce(i ->> 'name_en',
                                case when i ? 'num' then 'Table ' || coalesce(i ->> 'prefix', '') || (i ->> 'num') end),
           'hint', i ->> 'hint',
           'hint_en', i ->> 'hint_en',
           'seats', coalesce((i ->> 'seats')::integer, 0),
           'free', greatest(0, coalesce((i ->> 'seats')::integer, 0)
                               - coalesce((select f.fill from public.seat_table_fill(e.id) as f where f.table_id = p_table_id), 0)))
    from jsonb_array_elements(coalesce(e.layout -> 'items', '[]'::jsonb)) as i
   where p_table_id is not null and i ->> 'type' = 'table' and i ->> 'id' = p_table_id
     and case when jsonb_typeof(i -> 'pub') = 'boolean' then (i ->> 'pub')::boolean
              else not ((i ->> 'type') = any(public.seat_item_hidden_types())) end
   limit 1
$$;

-- ชื่อสั้นของเพื่อนร่วมโต๊ะ: ชื่อเล่น หรือคำแรกของชื่อหลังตัดคำนำหน้า (คงตัวพิมพ์เดิม)
create or replace function public.seat_short_name(p_name text, p_nickname text)
returns text
language sql
immutable
set search_path = public
as $$
  select coalesce(
           nullif(btrim(p_nickname), ''),
           nullif(split_part(
             regexp_replace(
               regexp_replace(
                 regexp_replace(regexp_replace(coalesce(p_name, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g'),
                   '^(นางสาว|นาง|นาย|น\.ส\.|นส\.|คุณ|ดร\.|ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|mrs\.?|mr\.?|ms\.?|miss|dr\.?)\s*', '', 'i'),
                 '\s*(และครอบครัว|ครอบครัว|และคณะ|และแฟน|\+\s*\d+|\(\s*\d+\s*\))\s*$', ''),
               '^[[:space:]]+', ''),
             ' ', 1), ''),
           'แขก')
$$;

-- เพื่อนร่วมโต๊ะ (เฉพาะงานที่เปิดให้เห็น) — ไม่เกิน 12 ชื่อ ไม่รวมตัวเอง ไม่รวมคนตอบไม่มา/รอตรวจ
create or replace function public.seat_pub_tablemates(p_event_id uuid, p_table_id text, p_self uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(t.n order by t.n), '[]'::jsonb)
    from (
      select public.seat_short_name(p.name, p.nickname) as n
        from public.seat_parties as p
       where p.event_id = p_event_id and p.table_id = p_table_id and p.id <> p_self
         and p.rsvp <> 'no' and not p.needs_review
       order by p.name
       limit 12
    ) as t
$$;

-- ผลค้นหา/ลิงก์ส่วนตัวของแขก (ส่วนที่ใช้ร่วมกัน) — โต๊ะที่ซ่อนจากแขก = ไม่มีโต๊ะ + ไม่มีเพื่อนร่วมโต๊ะ
create or replace function public.seat_pub_match_json(e public.seat_events, p public.seat_parties)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'name', p.name,
           'nickname', p.nickname,
           'side', p.side,
           'group', (select g.name from public.seat_groups as g where g.id = p.group_id and g.show_public),
           'size', public.seat_party_size(p),
           'table', t.j)
         || case when e.show_tablemates and t.j is not null
                 then jsonb_build_object('tablemates', public.seat_pub_tablemates(e.id, p.table_id, p.id))
                 else '{}'::jsonb end
    from (select public.seat_pub_table_json(e, p.table_id) as j) as t
$$;

-- หน้าลิงก์ส่วนตัว: ผล + จำนวนที่เชิญ + คำตอบของตัวเอง + แก้คำตอบได้ไหม
create or replace function public.seat_pub_party_json(e public.seat_events, p public.seat_parties)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select public.seat_pub_match_json(e, p)
         || jsonb_build_object(
              'invited', jsonb_build_object('adults', p.adults, 'kids', p.kids),
              'checked_in', p.checked_in_at is not null,
              'rsvp', jsonb_build_object('status', p.rsvp, 'adults', p.rsvp_adults, 'kids', p.rsvp_kids,
                                         'no_pork', p.no_pork, 'vegetarian', p.vegetarian, 'allergy', p.allergy,
                                         'message', p.rsvp_message, 'answered_at', p.rsvp_at),
              'rsvp_editable', e.rsvp_enabled and public.seat_pub_state(e) = 'ok'
                               and (e.rsvp_deadline is null or public.pos_bkk_today() <= e.rsvp_deadline)
                               and p.rsvp_changes < 30,
              'rsvp_allow_more', e.rsvp_allow_more)
$$;

-- งานจาก slug ของลิงก์ (รูปแบบผิด / ไม่พบ = null — ตอบแขกแบบเดียวกัน)
create or replace function public.seat_pub_find_event(p_slug text)
returns public.seat_events
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  e public.seat_events;
begin
  if p_slug is null or p_slug !~ '^[0-9a-f]{32}$' then
    return null;
  end if;
  select x.* into e from public.seat_events as x where x.slug = p_slug;
  if not found then
    return null;
  end if;
  return e;
end;
$$;

-- ชื่อร้าน + โลโก้สำหรับหน้าแขก
create or replace function public.seat_pub_shop_json()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object('name', s.shop_name,
                            'logo_url', case when s.logo_path is null then null
                                             else '/storage/v1/object/public/seating-public/' || s.logo_path end)
    from public.seat_settings_row() as s
$$;

-- =========================================================================
-- 5) ตั้งค่าร้าน / ตัวเลขบนเมนู
-- =========================================================================
create or replace function public.seat_get_settings()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seat_require(false);
  return public.seat_settings_json();
end;
$$;

-- แก้เฉพาะคีย์ที่ส่งมา / ส่ง updated_at มาด้วย = กันเขียนทับเครื่องอื่น
create or replace function public.seat_save_settings(p_settings jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  s public.seat_settings;
  v_txt text;
begin
  v_uid := public.seat_require(true);
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  perform public.seat_settings_row();
  select x.* into s from public.seat_settings as x where x.id for update;
  if p_settings ? 'updated_at' then
    perform public.seat_check_version(s.updated_at, p_settings ->> 'updated_at');
  end if;
  if p_settings ? 'shop_name' then
    s.shop_name := public.seat_json_text(p_settings -> 'shop_name', 'ชื่อร้าน', 1, 100);
  end if;
  if p_settings ? 'logo_path' then
    s.logo_path := public.seat_json_text(p_settings -> 'logo_path', 'โลโก้', 0, 140);
    if s.logo_path is not null and s.logo_path !~ '^logo/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$' then
      raise exception 'ไฟล์โลโก้ไม่ถูกต้อง';
    end if;
  end if;
  if p_settings ? 'phone' then
    s.phone := public.seat_json_text(p_settings -> 'phone', 'เบอร์โทรร้าน', 0, 50);
  end if;
  if p_settings ? 'line_url' then
    s.line_url := public.seat_json_url(p_settings -> 'line_url', 'ลิงก์ LINE', 300);
  end if;
  if p_settings ? 'public_base_url' then
    v_txt := public.seat_json_text(p_settings -> 'public_base_url', 'ลิงก์หลักของหน้าแขก', 0, 201);
    v_txt := regexp_replace(v_txt, '/$', '');
    if v_txt is not null and (char_length(v_txt) > 200 or v_txt !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?$') then
      raise exception 'ลิงก์หลักของหน้าแขกต้องเป็น https://ชื่อเว็บ เท่านั้น (ไม่มี / หรือหน้าต่อท้าย)';
    end if;
    s.public_base_url := nullif(v_txt, '');
  end if;
  if p_settings ? 'default_window_days' then
    s.default_window_days := coalesce(public.seat_json_int(p_settings -> 'default_window_days', 'จำนวนวันที่เปิดหน้าแขกหลังวันงาน', 1, 365),
                                      s.default_window_days);
  end if;
  if p_settings ? 'default_retention_days' then
    s.default_retention_days := coalesce(public.seat_json_int(p_settings -> 'default_retention_days', 'จำนวนวันที่เก็บข้อมูลแขก', 7, 3650),
                                         s.default_retention_days);
  end if;
  if p_settings ? 'default_spare_seats' then
    s.default_spare_seats := coalesce(public.seat_json_int(p_settings -> 'default_spare_seats', 'ที่นั่งเผื่อต่อโต๊ะ', 0, 10),
                                      s.default_spare_seats);
  end if;
  if p_settings ? 'kids_take_seat' then
    s.kids_take_seat := coalesce(public.seat_json_bool(p_settings -> 'kids_take_seat', 'เด็กนับที่นั่ง'), s.kids_take_seat);
  end if;
  update public.seat_settings as x
     set shop_name = s.shop_name, logo_path = s.logo_path, phone = s.phone, line_url = s.line_url,
         public_base_url = s.public_base_url, default_window_days = s.default_window_days,
         default_retention_days = s.default_retention_days, default_spare_seats = s.default_spare_seats,
         kids_take_seat = s.kids_take_seat, updated_by = v_uid
   where x.id;
  perform public.seat_log(null, null, 'settings_save',
                          jsonb_build_object('keys', (select coalesce(jsonb_agg(k order by k), '[]'::jsonb)
                                                        from jsonb_object_keys(p_settings) as k where k <> 'updated_at')));
  return public.seat_settings_json();
end;
$$;

create or replace function public.seat_badges()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seat_require(false);
  return jsonb_build_object('rsvp_review',
           (select count(*)::integer
              from public.seat_parties as p
              join public.seat_events as e on e.id = p.event_id
             where p.needs_review and not e.archived));
end;
$$;

-- =========================================================================
-- 6) ผังสถานที่ต้นแบบ (ผู้จัดการแก้ / พนักงานดูและใช้สร้างงานได้)
-- =========================================================================
create or replace function public.seat_list_venues(p_include_archived boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seat_require(false);
  return (select coalesce(jsonb_agg(public.seat_venue_json(v, true) order by v.is_seed desc, v.updated_at desc), '[]'::jsonb)
            from public.seat_venues as v
           where coalesce(p_include_archived, false) or not v.archived);
end;
$$;

create or replace function public.seat_get_venue(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.seat_venues;
begin
  perform public.seat_require(false);
  select x.* into v from public.seat_venues as x where x.id = p_id;
  if not found then
    raise exception 'ไม่พบผังสถานที่นี้';
  end if;
  return public.seat_venue_json(v, true);
end;
$$;

-- สร้าง: client_id + name (+ note/address/map_url/layout) / แก้: id + updated_at + คีย์ที่ต้องการแก้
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
  end if;
  perform public.seat_log(null, null, 'venue_save', jsonb_build_object('venue_id', v.id, 'venue_name', v.name, 'created', v_new));
  return public.seat_venue_json(v, true) || jsonb_build_object('already_saved', false);
end;
$$;

create or replace function public.seat_set_venue_archived(p_id uuid, p_archived boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v public.seat_venues;
begin
  v_uid := public.seat_require(true);
  update public.seat_venues as x set archived = coalesce(p_archived, false), updated_by = v_uid
   where x.id = p_id
  returning x.* into v;
  if not found then
    raise exception 'ไม่พบผังสถานที่นี้';
  end if;
  return public.seat_venue_json(v, true);
end;
$$;

-- ลบผังต้นแบบ: งานที่สร้างจากผังนี้ยังมีผังของตัวเองครบ (venue_id กลายเป็นว่าง)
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
  delete from public.seat_venues as x where x.id = p_id returning x.* into v;
  if not found then
    raise exception 'ไม่พบผังสถานที่นี้';
  end if;
  perform public.seat_log(null, null, 'venue_delete', jsonb_build_object('venue_id', v.id, 'venue_name', v.name, 'reason', v_reason));
  return jsonb_build_object('deleted', true);
end;
$$;

-- =========================================================================
-- 7) งาน
-- =========================================================================
create or replace function public.seat_list_events(p_include_archived boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seat_require(false);
  return (
    select coalesce(jsonb_agg(
             jsonb_build_object(
               'id', e.id, 'slug', e.slug, 'name1', e.name1, 'name2', e.name2, 'event_date', e.event_date,
               'start_time', public.seat_hhmm(e.start_time), 'venue_name', e.venue_name, 'status', e.status,
               'archived', e.archived, 'public_state', public.seat_pub_state(e),
               'parties', coalesce(pc.parties, 0), 'people_expected', coalesce(pc.people, 0),
               'assigned_parties', coalesce(pc.assigned, 0), 'checked_in_people', coalesce(pc.arrived, 0),
               'tables', (select count(*) from public.seat_layout_tables(e.layout)),
               'seats', (select coalesce(sum(t.seats), 0) from public.seat_layout_tables(e.layout) as t),
               'needs_review', coalesce(pc.review, 0), 'updated_at', e.updated_at)
             order by e.event_date desc, e.created_at desc), '[]'::jsonb)
      from public.seat_events as e
      left join lateral (
        select count(*)::integer as parties,
               sum(public.seat_party_need(p, true))::integer as people,
               (count(*) filter (where p.table_id is not null))::integer as assigned,
               sum(case when p.checked_in_at is not null
                        then coalesce(p.arrived_adults, 0) + coalesce(p.arrived_kids, 0) else 0 end)::integer as arrived,
               (count(*) filter (where p.needs_review))::integer as review
          from public.seat_parties as p
         where p.event_id = e.id
      ) as pc on true
     where coalesce(p_include_archived, false) or not e.archived);
end;
$$;

create or replace function public.seat_get_event(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
begin
  perform public.seat_require(false);
  select x.* into e from public.seat_events as x where x.id = p_id;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  return jsonb_build_object(
    'event', public.seat_event_json(e),
    'groups', (select coalesce(jsonb_agg(public.seat_group_json(g) order by g.sort, g.name), '[]'::jsonb)
                 from public.seat_groups as g where g.event_id = e.id),
    'parties', (select coalesce(jsonb_agg(public.seat_party_json(p) order by p.created_at, p.id), '[]'::jsonb)
                  from public.seat_parties as p where p.event_id = e.id),
    'server_now', now());
end;
$$;

-- ส่วนที่เปลี่ยนตั้งแต่เวลา p_since (หน้าจอส่ง server_now ครั้งก่อน − 2 วินาที)
create or replace function public.seat_event_changes(p_id uuid, p_since timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v_since timestamptz := coalesce(p_since, '-infinity'::timestamptz);
begin
  perform public.seat_require(false);
  select x.* into e from public.seat_events as x where x.id = p_id;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  return jsonb_build_object(
    'server_now', now(),
    'event', case when e.updated_at > v_since or e.layout_saved_at > v_since then public.seat_event_json(e) end,
    'groups', case when exists (select 1 from public.seat_groups as g where g.event_id = e.id and g.updated_at > v_since)
                        or exists (select 1 from public.seat_logs as l
                                    where l.event_id = e.id and l.action = 'group_delete' and l.created_at > v_since)
                   then (select coalesce(jsonb_agg(public.seat_group_json(g) order by g.sort, g.name), '[]'::jsonb)
                           from public.seat_groups as g where g.event_id = e.id)
              end,
    'parties', (select coalesce(jsonb_agg(public.seat_party_json(p) order by p.updated_at, p.id), '[]'::jsonb)
                  from public.seat_parties as p where p.event_id = e.id and p.updated_at > v_since),
    'deleted_party_ids', (select coalesce(jsonb_agg(distinct l.party_id), '[]'::jsonb)
                            from public.seat_logs as l
                           where l.event_id = e.id and l.action in ('party_delete', 'purge')
                             and l.party_id is not null and l.created_at > v_since));
end;
$$;

-- สร้างงาน: จากผังต้นแบบ (venue_id) / คัดลอกงานเดิม (copy_from_event_id [+ copy_guests]) / ห้องเปล่า (room_w, room_d)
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
    select x.* into v_venue from public.seat_venues as x where x.id = v_venue_id;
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

  begin
    insert into public.seat_events as x (client_id, name1, name2, name1_en, name2_en, event_date, start_time, venue_id,
                                         venue_name, venue_address, map_url, layout, guest_window_days, spare_seats,
                                         kids_take_seat, created_by, updated_by)
    values (v_client, e.name1, e.name2, e.name1_en, e.name2_en, e.event_date, e.start_time, e.venue_id,
            e.venue_name, e.venue_address, e.map_url, e.layout, s.default_window_days, s.default_spare_seats,
            s.kids_take_seat, v_uid, v_uid)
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
                                             'copy_guests', v_copy_guests and v_source = 'copy'));
  return public.seat_event_json(e) || jsonb_build_object('already_saved', false);
end;
$$;

-- กำหนดการ: [{time 'HH:MM', label, label_en}] ไม่เกิน 20 แถว
create or replace function public.seat_read_schedule(p_value jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_out jsonb := '[]'::jsonb;
  r jsonb;
  v_i integer := 0;
  v_time time;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return '[]'::jsonb;
  end if;
  if jsonb_typeof(p_value) <> 'array' then
    raise exception 'กำหนดการไม่ถูกต้อง';
  end if;
  if jsonb_array_length(p_value) > 20 then
    raise exception 'กำหนดการได้ไม่เกิน 20 แถว';
  end if;
  for r in select x.value from jsonb_array_elements(p_value) with ordinality as x(value, ord) order by x.ord
  loop
    v_i := v_i + 1;
    if jsonb_typeof(r) <> 'object' then
      raise exception 'กำหนดการแถวที่ % ไม่ถูกต้อง', v_i;
    end if;
    v_time := public.seat_json_time(r -> 'time', 'เวลาในกำหนดการแถวที่ ' || v_i || ' ');
    if v_time is null then
      raise exception 'กรุณาใส่เวลาในกำหนดการแถวที่ %', v_i;
    end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'time', public.seat_hhmm(v_time),
      'label', public.seat_json_text(r -> 'label', 'รายการในกำหนดการแถวที่ ' || v_i || ' ', 1, 80),
      'label_en', public.seat_json_text(r -> 'label_en', 'รายการภาษาอังกฤษแถวที่ ' || v_i || ' ', 0, 80)));
  end loop;
  return v_out;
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

  update public.seat_events as x
     set name1 = e.name1, name2 = e.name2, name1_en = e.name1_en, name2_en = e.name2_en, event_date = e.event_date,
         start_time = e.start_time, venue_name = e.venue_name, venue_address = e.venue_address, map_url = e.map_url,
         lookup_enabled = e.lookup_enabled, rsvp_enabled = e.rsvp_enabled, rsvp_open_enabled = e.rsvp_open_enabled,
         rsvp_deadline = e.rsvp_deadline, rsvp_allow_more = e.rsvp_allow_more, show_tablemates = e.show_tablemates,
         en_enabled = e.en_enabled, welcome_text = e.welcome_text, welcome_text_en = e.welcome_text_en,
         schedule = e.schedule, announcement = e.announcement, announcement_en = e.announcement_en,
         wifi_name = e.wifi_name, wifi_pass = e.wifi_pass, guest_window_days = e.guest_window_days,
         spare_seats = e.spare_seats, kids_take_seat = e.kids_take_seat, note = e.note, updated_by = v_uid
   where x.id = v_id
  returning x.* into e;
  select coalesce(jsonb_agg(k order by k), '[]'::jsonb) into v_keys
    from jsonb_object_keys(p) as k where k not in ('id', 'updated_at');
  perform public.seat_log(e.id, null, 'event_update', jsonb_build_object('fields', v_keys));
  return public.seat_event_json(e);
end;
$$;

-- เปลี่ยนสถานะ: ร่าง ↔ เปิดให้แขกดู, เปิด → ปิดงาน, ปิดงาน → เปิดอีกครั้ง (สถานะเดิมอยู่แล้ว = ตอบงานเดิม)
create or replace function public.seat_set_event_status(p_id uuid, p_status text, p_updated_at text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  v_from text;
begin
  v_uid := public.seat_require(false);
  if p_status is null or p_status not in ('draft', 'published', 'closed') then
    raise exception 'สถานะไม่ถูกต้อง';
  end if;
  select x.* into e from public.seat_events as x where x.id = p_id for update;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  if e.archived then
    raise exception 'งานนี้ถูกเก็บถาวรแล้ว — เปิดกลับก่อนแก้ไข';
  end if;
  if e.status = p_status then
    return public.seat_event_json(e);
  end if;
  perform public.seat_check_version(e.updated_at, p_updated_at);
  if not ((e.status = 'draft' and p_status = 'published') or (e.status = 'published' and p_status in ('draft', 'closed'))
          or (e.status = 'closed' and p_status = 'published')) then
    raise exception 'เปลี่ยนสถานะงานจากนี้ไปเป็นสถานะนั้นไม่ได้';
  end if;
  if e.purged_at is not null and p_status <> 'closed' then
    raise exception 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว แก้ไขไม่ได้';
  end if;
  v_from := e.status;
  update public.seat_events as x set status = p_status, updated_by = v_uid where x.id = p_id returning x.* into e;
  perform public.seat_log(e.id, null, 'event_status', jsonb_build_object('from', v_from, 'to', p_status));
  return public.seat_event_json(e);
end;
$$;

create or replace function public.seat_set_event_archived(p_id uuid, p_archived boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
begin
  v_uid := public.seat_require(true);
  select x.* into e from public.seat_events as x where x.id = p_id for update;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  if e.archived is distinct from coalesce(p_archived, false) then
    update public.seat_events as x set archived = coalesce(p_archived, false), updated_by = v_uid
     where x.id = p_id returning x.* into e;
    perform public.seat_log(e.id, null, 'event_archive', jsonb_build_object('archived', e.archived));
  end if;
  return public.seat_event_json(e);
end;
$$;

-- ลบงาน (แขก/กลุ่ม/ประวัติของงานหายตาม) — เหลือประวัติการลบ 1 แถว (event_id ว่าง)
create or replace function public.seat_delete_event(p_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v_reason text;
  v_n integer;
begin
  perform public.seat_require(true);
  v_reason := public.seat_reason(p_reason, 'เหตุผลที่ลบ');
  select x.* into e from public.seat_events as x where x.id = p_id for update;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  -- งานที่ยังมีซอง (ไม่นับที่ยกเลิก) ลบไม่ได้ — เงินของบ่าวสาวห้ามหายไปกับการลบงาน
  select count(*)::integer into v_n from public.seat_envelopes as x where x.event_id = p_id and x.void_at is null;
  if v_n > 0 and e.purged_at is not null then
    -- ลบข้อมูลส่วนตัวแล้ว = แก้/ยกเลิกซองไม่ได้อีก → ไม่บอกให้ไปยกเลิกซอง (ทำไม่ได้) ยอดเงินเก็บไว้เป็นหลักฐาน
    raise exception 'งานนี้ลบข้อมูลส่วนตัวไปแล้ว และยังมีบันทึกซอง % ซอง (เก็บยอดเงินไว้เป็นหลักฐาน) — ลบงานไม่ได้ ใช้ "เก็บถาวร" แทน', v_n;
  end if;
  if v_n > 0 then
    raise exception 'งานนี้มีบันทึกซอง % ซอง — พิมพ์/ส่งออกสรุปซองให้บ่าวสาวก่อน แล้วยกเลิกซองทุกซองในแท็บ "ซอง" จึงจะลบงานได้', v_n;
  end if;
  select count(*)::integer into v_n from public.seat_parties as p where p.event_id = p_id;
  delete from public.seat_events as x where x.id = p_id;
  perform public.seat_log(null, null, 'event_delete',
                          jsonb_build_object('event_id', e.id, 'names', e.name1 || ' & ' || e.name2,
                                             'event_date', e.event_date, 'reason', v_reason, 'parties', v_n));
  return jsonb_build_object('deleted', true);
end;
$$;

-- เปลี่ยนลิงก์หน้าแขก (QR / ลิงก์เดิมใช้ไม่ได้ทันที)
create or replace function public.seat_rotate_event_slug(p_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  v_reason text;
begin
  v_uid := public.seat_require(true);
  v_reason := public.seat_reason(p_reason, 'เหตุผลที่เปลี่ยนลิงก์');
  update public.seat_events as x set slug = public.seat_new_key(), updated_by = v_uid
   where x.id = p_id returning x.* into e;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  perform public.seat_log(e.id, null, 'slug_rotate', jsonb_build_object('reason', v_reason));
  return public.seat_event_json(e);
end;
$$;

-- ลบข้อมูลส่วนตัวหลังวันงาน: เบอร์/LINE/หมายเหตุ/คนที่มาด้วย/แพ้อาหาร/ข้อความ = ว่าง, ชื่อ = 'แขก N', ลิงก์ส่วนตัวเปลี่ยนหมด,
--   ชื่อในประวัติของงานถูกตัด, ปิดงาน (ตัวเลขจำนวนคน/โต๊ะ/เช็คอินยังอยู่ให้ดูสรุป)
create or replace function public.seat_purge_event_personal(p_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  v_reason text;
  v_n integer;
  v_env integer;
begin
  v_uid := public.seat_require(true);
  v_reason := public.seat_reason(p_reason, 'เหตุผลที่ลบข้อมูลส่วนตัว');
  select x.* into e from public.seat_events as x where x.id = p_id for update;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  if e.purged_at is not null then
    return public.seat_event_json(e);
  end if;
  if not (e.event_date < public.pos_bkk_today()) then
    raise exception 'ลบข้อมูลส่วนตัวได้หลังวันงานเท่านั้น';
  end if;
  with r as (
    select p.id, row_number() over (order by p.name, p.created_at, p.id) as n
      from public.seat_parties as p where p.event_id = p_id
  )
  update public.seat_parties as p
     set phone = null, line_name = null, note = null, members = null, allergy = null, rsvp_message = null,
         name = 'แขก ' || r.n, nickname = null, token = public.seat_new_key(), updated_by = v_uid
    from r
   where p.id = r.id;
  get diagnostics v_n = row_count;
  v_env := public.seat_env_purge(p_id);   -- บันทึกซอง: ชื่อผู้ให้/หมายเหตุ/พยาน/เหตุผล หาย ยอดยังอยู่ (ข้อ 14.5)
  update public.seat_logs as l set detail = l.detail - 'name' - 'names' where l.event_id = p_id;
  update public.seat_events as x set purged_at = now(), status = 'closed', updated_by = v_uid
   where x.id = p_id returning x.* into e;
  perform public.seat_log(e.id, null, 'purge', jsonb_build_object('reason', v_reason, 'parties', v_n, 'envelopes', v_env));
  return public.seat_event_json(e);
end;
$$;

-- =========================================================================
-- 8) ผังของงาน
-- =========================================================================
-- แทนผังของงานด้วยผังใหม่ (ใช้ร่วมกันระหว่างบันทึกผัง/ใช้ผังต้นแบบ) — โต๊ะที่หายไปแต่ยังมีแขก: ต้องยืนยันก่อน
create or replace function public.seat_replace_layout(e public.seat_events, p_doc jsonb, p_rev integer,
                                                      p_unassign_removed boolean, p_action text, p_detail jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
  v_removed jsonb;
  v_saved timestamptz;
begin
  if p_rev is null or p_rev <> e.layout_rev then
    raise exception 'ผังนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดผังล่าสุดก่อนบันทึก';
  end if;
  select count(*)::integer, coalesce(jsonb_agg(distinct p.table_id), '[]'::jsonb) into v_n, v_removed
    from public.seat_parties as p
   where p.event_id = e.id and p.table_id is not null
     and not exists (select 1 from public.seat_layout_tables(p_doc) as t where t.id = p.table_id);
  if v_n > 0 and not coalesce(p_unassign_removed, false) then
    raise exception 'มีแขก % กลุ่มนั่งโต๊ะที่ถูกลบ', v_n using hint = 'unassign_required:' || v_n;
  end if;
  if v_n > 0 then
    update public.seat_parties as p set table_id = null, updated_by = auth.uid()
     where p.event_id = e.id and p.table_id is not null
       and not exists (select 1 from public.seat_layout_tables(p_doc) as t where t.id = p.table_id);
  end if;
  v_saved := greatest(now(), e.layout_saved_at + interval '1 microsecond');
  update public.seat_events as x
     set layout = p_doc, layout_rev = e.layout_rev + 1, layout_saved_at = v_saved
   where x.id = e.id;
  if p_action = 'layout_apply_venue' then
    perform public.seat_log(e.id, null, p_action, coalesce(p_detail, '{}'::jsonb)
                                                  || jsonb_build_object('unassigned', v_n, 'removed_tables', v_removed));
  elsif v_n > 0 then
    perform public.seat_log(e.id, null, 'layout_save', jsonb_build_object('unassigned', v_n, 'removed_tables', v_removed));
  end if;
  return jsonb_build_object('rev', e.layout_rev + 1, 'saved_at', v_saved, 'unassigned', v_n);
end;
$$;

create or replace function public.seat_save_layout(p_id uuid, p_layout jsonb, p_rev integer, p_unassign_removed boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v_doc jsonb;
begin
  perform public.seat_require(false);
  e := public.seat_event_for_write(p_id, false, true);
  v_doc := public.seat_check_layout(p_layout);
  return public.seat_replace_layout(e, v_doc, p_rev, p_unassign_removed, 'layout_save', null);
end;
$$;

-- ใช้ผังต้นแบบแทนผังของงาน (โต๊ะรหัสเดียวกัน = แขกยังนั่งโต๊ะเดิม)
create or replace function public.seat_apply_venue(p_id uuid, p_venue_id uuid, p_rev integer, p_unassign_removed boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v public.seat_venues;
begin
  perform public.seat_require(false);
  e := public.seat_event_for_write(p_id, false, true);
  select x.* into v from public.seat_venues as x where x.id = p_venue_id;
  if not found then
    raise exception 'ไม่พบผังสถานที่นี้';
  end if;
  return public.seat_replace_layout(e, public.seat_check_layout(v.layout), p_rev, p_unassign_removed, 'layout_apply_venue',
                                    jsonb_build_object('venue_id', v.id, 'venue_name', v.name));
end;
$$;

-- เก็บผังของงานเป็นผังต้นแบบใหม่ / ทับผังต้นแบบเดิม (ส่ง p_venue_id + updated_at ของผังนั้น)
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

-- =========================================================================
-- 9) กลุ่มแขก
-- =========================================================================
create or replace function public.seat_save_group(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.seat_groups;
  v_id uuid;
  v_client uuid;
  v_event uuid;
  v_new boolean;
begin
  perform public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_id := public.seat_json_uuid(p -> 'id', 'กลุ่ม');
  v_new := v_id is null;
  if v_new then
    v_client := public.seat_json_uuid(p -> 'client_id', 'รหัสคำขอ');
    v_event := public.seat_json_uuid(p -> 'event_id', 'งาน');
    if v_client is null or v_event is null then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    select x.* into g from public.seat_groups as x where x.client_id = v_client;
    if found then
      return public.seat_group_json(g) || jsonb_build_object('already_saved', true);
    end if;
    perform public.seat_event_for_write(v_event, true, false);
    if (select count(*) from public.seat_groups as x where x.event_id = v_event) >= 100 then
      raise exception 'งานหนึ่งมีกลุ่มได้ไม่เกิน 100 กลุ่ม';
    end if;
    g.event_id := v_event;
    g.color := '#8C6A4F';
    g.show_public := true;
    g.sort := 0;
  else
    select x.* into g from public.seat_groups as x where x.id = v_id for update;
    if not found then
      raise exception 'ไม่พบกลุ่มนี้ (อาจถูกลบแล้ว)';
    end if;
    perform public.seat_event_for_write(g.event_id, true, false);
  end if;
  if v_new or p ? 'name' then
    g.name := public.seat_json_text(p -> 'name', 'ชื่อกลุ่ม', 1, 60);
  end if;
  if p ? 'color' and jsonb_typeof(p -> 'color') <> 'null' then
    g.color := public.seat_json_text(p -> 'color', 'สีกลุ่ม', 1, 7);
    if g.color !~ '^#[0-9A-Fa-f]{6}$' then
      raise exception 'สีกลุ่มไม่ถูกต้อง';
    end if;
  end if;
  if p ? 'show_public' then
    g.show_public := coalesce(public.seat_json_bool(p -> 'show_public', 'แสดงชื่อกลุ่มให้แขกเห็น'), g.show_public);
  end if;
  if p ? 'sort' then
    g.sort := coalesce(public.seat_json_int(p -> 'sort', 'ลำดับกลุ่ม', 0, 9999), g.sort);
  end if;
  if exists (select 1 from public.seat_groups as x
              where x.event_id = g.event_id and lower(x.name) = lower(g.name) and x.id is distinct from v_id) then
    raise exception 'มีกลุ่มชื่อนี้แล้ว';
  end if;
  begin
    if v_new then
      insert into public.seat_groups as x (event_id, client_id, name, color, show_public, sort)
      values (g.event_id, v_client, g.name, g.color, g.show_public, g.sort)
      returning x.* into g;
    else
      update public.seat_groups as x set name = g.name, color = g.color, show_public = g.show_public, sort = g.sort
       where x.id = v_id returning x.* into g;
    end if;
  exception when unique_violation then
    if v_new then
      select x.* into g from public.seat_groups as x where x.client_id = v_client;
      if found then
        return public.seat_group_json(g) || jsonb_build_object('already_saved', true);
      end if;
    end if;
    raise exception 'มีกลุ่มชื่อนี้แล้ว';
  end;
  perform public.seat_log(g.event_id, null, 'group_save', jsonb_build_object('group_id', g.id, 'group', g.name, 'created', v_new));
  return public.seat_group_json(g) || jsonb_build_object('already_saved', false);
end;
$$;

create or replace function public.seat_delete_group(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.seat_groups;
begin
  perform public.seat_require(false);
  select x.* into g from public.seat_groups as x where x.id = p_id;
  if not found then
    raise exception 'ไม่พบกลุ่มนี้ (อาจถูกลบแล้ว)';
  end if;
  perform public.seat_event_for_write(g.event_id, true, false);
  delete from public.seat_groups as x where x.id = p_id;
  perform public.seat_log(g.event_id, null, 'group_delete', jsonb_build_object('group_id', g.id, 'group', g.name));
  return jsonb_build_object('deleted', true);
end;
$$;

-- =========================================================================
-- 10) แขก
-- =========================================================================
-- อ่านช่องของแขกที่ส่งมา (ใช้ร่วมกันระหว่างเพิ่ม/แก้ไข) — p_new = ช่องที่ไม่ส่งมาใช้ค่าเริ่มต้น
create or replace function public.seat_read_party(p jsonb, r public.seat_parties, e public.seat_events, p_new boolean)
returns public.seat_parties
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b boolean;
  v_rsvp text;
begin
  if p_new or p ? 'name' then r.name := public.seat_json_text(p -> 'name', 'ชื่อแขก', 1, 120); end if;
  if p ? 'nickname' then r.nickname := public.seat_json_text(p -> 'nickname', 'ชื่อเล่น', 0, 60); end if;
  if p ? 'side' then
    r.side := coalesce(public.seat_json_enum(p -> 'side', 'ฝ่าย', array['groom', 'bride', 'both']), 'both');
  end if;
  if p ? 'group_id' then
    r.group_id := public.seat_json_uuid(p -> 'group_id', 'กลุ่ม');
    if r.group_id is not null
       and not exists (select 1 from public.seat_groups as g where g.id = r.group_id and g.event_id = e.id) then
      raise exception 'กลุ่มนี้ไม่ได้อยู่ในงานนี้ กรุณาโหลดใหม่';
    end if;
  end if;
  if p ? 'adults' then r.adults := coalesce(public.seat_json_int(p -> 'adults', 'จำนวนผู้ใหญ่', 0, 50), 0); end if;
  if p ? 'kids' then r.kids := coalesce(public.seat_json_int(p -> 'kids', 'จำนวนเด็ก', 0, 50), 0); end if;
  if p ? 'members' then r.members := public.seat_json_text(p -> 'members', 'ชื่อคนที่มาด้วย', 0, 1000); end if;
  if p ? 'phone' then r.phone := public.seat_json_phone(p -> 'phone', 'เบอร์โทร'); end if;
  if p ? 'line_name' then r.line_name := public.seat_json_text(p -> 'line_name', 'ชื่อ LINE', 0, 60); end if;
  if p ? 'note' then r.note := public.seat_json_text(p -> 'note', 'หมายเหตุ', 0, 1000); end if;
  if p ? 'vip' then r.vip := coalesce(public.seat_json_bool(p -> 'vip', 'VIP'), false); end if;
  if p ? 'no_pork' then r.no_pork := coalesce(public.seat_json_bool(p -> 'no_pork', 'ไม่ทานหมู'), false); end if;
  if p ? 'vegetarian' then r.vegetarian := coalesce(public.seat_json_bool(p -> 'vegetarian', 'มังสวิรัติ'), false); end if;
  if p ? 'wheelchair' then r.wheelchair := coalesce(public.seat_json_bool(p -> 'wheelchair', 'วีลแชร์'), false); end if;
  if p ? 'allergy' then r.allergy := public.seat_json_text(p -> 'allergy', 'แพ้อาหาร', 0, 200); end if;
  if p ? 'high_chair' then r.high_chair := coalesce(public.seat_json_int(p -> 'high_chair', 'เก้าอี้เด็ก', 0, 10), 0); end if;
  if p ? 'rsvp_adults' then r.rsvp_adults := public.seat_json_int(p -> 'rsvp_adults', 'จำนวนผู้ใหญ่ที่ตอบมา', 0, 50); end if;
  if p ? 'rsvp_kids' then r.rsvp_kids := public.seat_json_int(p -> 'rsvp_kids', 'จำนวนเด็กที่ตอบมา', 0, 50); end if;
  if p ? 'rsvp_message' then r.rsvp_message := public.seat_json_text(p -> 'rsvp_message', 'ข้อความตอบรับ', 0, 500); end if;
  if p ? 'rsvp' then
    v_rsvp := coalesce(public.seat_json_enum(p -> 'rsvp', 'สถานะตอบรับ', array['pending', 'yes', 'no', 'maybe']), 'pending');
    r.rsvp := v_rsvp;
    r.rsvp_source := 'staff';
    r.rsvp_at := now();
  end if;
  if p ? 'table_id' then
    if jsonb_typeof(p -> 'table_id') not in ('string', 'null') then
      raise exception 'โต๊ะไม่ถูกต้อง';
    end if;
    r.table_id := public.seat_check_table(e.layout, nullif(p ->> 'table_id', ''));
  end if;
  if p ? 'needs_review' then
    v_b := public.seat_json_bool(p -> 'needs_review', 'รอตรวจ');
    if v_b is distinct from false then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    r.needs_review := false;
  end if;
  return r;
end;
$$;

create or replace function public.seat_save_party(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  r public.seat_parties;
  e public.seat_events;
  v_id uuid;
  v_client uuid;
  v_event uuid;
  v_new boolean;
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_id := public.seat_json_uuid(p -> 'id', 'แขก');
  v_new := v_id is null;
  if v_new then
    v_client := public.seat_json_uuid(p -> 'client_id', 'รหัสคำขอ');
    v_event := public.seat_json_uuid(p -> 'event_id', 'งาน');
    if v_client is null or v_event is null then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    select x.* into r from public.seat_parties as x where x.client_id = v_client;
    if found then
      return public.seat_party_json(r) || jsonb_build_object('already_saved', true);
    end if;
    e := public.seat_event_for_write(v_event, true, false);
    if (select count(*) from public.seat_parties as x where x.event_id = v_event) >= 3000 then
      raise exception 'งานหนึ่งมีแขกได้ไม่เกิน 3000 รายการ';
    end if;
    r.event_id := v_event;
    r.side := 'both'; r.adults := 1; r.kids := 0; r.vip := false; r.no_pork := false; r.vegetarian := false;
    r.wheelchair := false; r.high_chair := 0; r.rsvp := 'pending'; r.needs_review := false; r.rsvp_changes := 0;
  else
    select x.* into r from public.seat_parties as x where x.id = v_id for update;
    if not found then
      raise exception 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)';
    end if;
    e := public.seat_event_for_write(r.event_id, true, false);
    perform public.seat_check_version(r.updated_at, p ->> 'updated_at');
  end if;
  r := public.seat_read_party(p, r, e, v_new);

  if v_new then
    begin
      insert into public.seat_parties as x (event_id, client_id, name, nickname, side, group_id, adults, kids, members, phone,
                                            line_name, note, vip, no_pork, vegetarian, wheelchair, allergy, high_chair,
                                            rsvp, rsvp_adults, rsvp_kids, rsvp_message, rsvp_at, rsvp_source, source,
                                            table_id, created_by, updated_by)
      values (r.event_id, v_client, r.name, r.nickname, r.side, r.group_id, r.adults, r.kids, r.members, r.phone,
              r.line_name, r.note, r.vip, r.no_pork, r.vegetarian, r.wheelchair, r.allergy, r.high_chair,
              r.rsvp, r.rsvp_adults, r.rsvp_kids, r.rsvp_message, r.rsvp_at, r.rsvp_source, 'staff',
              r.table_id, v_uid, v_uid)
      returning x.* into r;
    exception when unique_violation then
      select x.* into r from public.seat_parties as x where x.client_id = v_client;
      if not found then
        raise;
      end if;
      return public.seat_party_json(r) || jsonb_build_object('already_saved', true);
    end;
    perform public.seat_log(r.event_id, r.id, 'party_create', jsonb_build_object('name', r.name));
  else
    update public.seat_parties as x
       set name = r.name, nickname = r.nickname, side = r.side, group_id = r.group_id, adults = r.adults, kids = r.kids,
           members = r.members, phone = r.phone, line_name = r.line_name, note = r.note, vip = r.vip,
           no_pork = r.no_pork, vegetarian = r.vegetarian, wheelchair = r.wheelchair, allergy = r.allergy,
           high_chair = r.high_chair, rsvp = r.rsvp, rsvp_adults = r.rsvp_adults, rsvp_kids = r.rsvp_kids,
           rsvp_message = r.rsvp_message, rsvp_at = r.rsvp_at, rsvp_source = r.rsvp_source, table_id = r.table_id,
           needs_review = r.needs_review, updated_by = v_uid
     where x.id = v_id
    returning x.* into r;
    perform public.seat_log(r.event_id, r.id, 'party_update',
                            jsonb_build_object('name', r.name,
                                               'fields', (select coalesce(jsonb_agg(k order by k), '[]'::jsonb)
                                                            from jsonb_object_keys(p) as k where k not in ('id', 'updated_at'))));
  end if;
  return public.seat_party_json(r) || jsonb_build_object('already_saved', false);
end;
$$;

-- ลบแขกหลายรายการ (ต้องระบุเหตุผล — ประวัติ 1 แถวต่อแขก)
create or replace function public.seat_delete_parties(p_event_id uuid, p_ids uuid[], p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text;
  r record;
  v_n integer := 0;
begin
  perform public.seat_require(false);
  if p_ids is null or cardinality(p_ids) < 1 or cardinality(p_ids) > 1000 then
    raise exception 'เลือกแขกที่จะลบได้ 1–1000 รายการ';
  end if;
  v_reason := public.seat_reason(p_reason, 'เหตุผลที่ลบ');
  perform public.seat_event_for_write(p_event_id, true, false);
  for r in delete from public.seat_parties as p where p.event_id = p_event_id and p.id = any(p_ids)
           returning p.id, p.name
  loop
    v_n := v_n + 1;
    perform public.seat_log(p_event_id, r.id, 'party_delete', jsonb_build_object('name', r.name, 'reason', v_reason));
  end loop;
  return jsonb_build_object('deleted', v_n);
end;
$$;

-- แก้หลายรายการพร้อมกัน: ฝ่าย / กลุ่ม / ป้าย (VIP ไม่ทานหมู มังสวิรัติ) / สถานะตอบรับ / ตรวจแล้ว
create or replace function public.seat_bulk_update_parties(p_event_id uuid, p_ids uuid[], p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_k text;
  v_side text;
  v_group uuid;
  v_vip boolean;
  v_pork boolean;
  v_veg boolean;
  v_rsvp text;
  v_review boolean;
  v_n integer;
begin
  v_uid := public.seat_require(false);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  if p_ids is null or cardinality(p_ids) < 1 or cardinality(p_ids) > 3000 then
    raise exception 'เลือกแขกได้ 1–3000 รายการ';
  end if;
  for v_k in select jsonb_object_keys(p_patch)
  loop
    if v_k not in ('side', 'group_id', 'vip', 'no_pork', 'vegetarian', 'rsvp', 'needs_review') then
      raise exception 'แก้พร้อมกันได้เฉพาะ ฝ่าย/กลุ่ม/ป้าย/สถานะตอบรับ';
    end if;
  end loop;
  perform public.seat_event_for_write(p_event_id, true, false);
  if p_patch ? 'side' then
    v_side := public.seat_json_enum(p_patch -> 'side', 'ฝ่าย', array['groom', 'bride', 'both']);
    if v_side is null then raise exception 'ฝ่ายไม่ถูกต้อง'; end if;
  end if;
  if p_patch ? 'group_id' then
    v_group := public.seat_json_uuid(p_patch -> 'group_id', 'กลุ่ม');
    if v_group is not null
       and not exists (select 1 from public.seat_groups as g where g.id = v_group and g.event_id = p_event_id) then
      raise exception 'กลุ่มนี้ไม่ได้อยู่ในงานนี้ กรุณาโหลดใหม่';
    end if;
  end if;
  if p_patch ? 'vip' then
    v_vip := public.seat_json_bool(p_patch -> 'vip', 'VIP');
    if v_vip is null then raise exception 'VIPไม่ถูกต้อง'; end if;
  end if;
  if p_patch ? 'no_pork' then
    v_pork := public.seat_json_bool(p_patch -> 'no_pork', 'ไม่ทานหมู');
    if v_pork is null then raise exception 'ไม่ทานหมูไม่ถูกต้อง'; end if;
  end if;
  if p_patch ? 'vegetarian' then
    v_veg := public.seat_json_bool(p_patch -> 'vegetarian', 'มังสวิรัติ');
    if v_veg is null then raise exception 'มังสวิรัติไม่ถูกต้อง'; end if;
  end if;
  if p_patch ? 'rsvp' then
    v_rsvp := public.seat_json_enum(p_patch -> 'rsvp', 'สถานะตอบรับ', array['pending', 'yes', 'no', 'maybe']);
    if v_rsvp is null then raise exception 'สถานะตอบรับไม่ถูกต้อง'; end if;
  end if;
  if p_patch ? 'needs_review' then
    v_review := public.seat_json_bool(p_patch -> 'needs_review', 'รอตรวจ');
    if v_review is distinct from false then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
  end if;
  update public.seat_parties as p
     set side = case when p_patch ? 'side' then v_side else p.side end,
         group_id = case when p_patch ? 'group_id' then v_group else p.group_id end,
         vip = case when p_patch ? 'vip' then v_vip else p.vip end,
         no_pork = case when p_patch ? 'no_pork' then v_pork else p.no_pork end,
         vegetarian = case when p_patch ? 'vegetarian' then v_veg else p.vegetarian end,
         rsvp = case when p_patch ? 'rsvp' then v_rsvp else p.rsvp end,
         rsvp_source = case when p_patch ? 'rsvp' then 'staff' else p.rsvp_source end,
         rsvp_at = case when p_patch ? 'rsvp' then now() else p.rsvp_at end,
         needs_review = case when p_patch ? 'needs_review' then false else p.needs_review end,
         updated_by = v_uid
   where p.event_id = p_event_id and p.id = any(p_ids);
  get diagnostics v_n = row_count;
  perform public.seat_log(p_event_id, null, 'party_bulk',
                          jsonb_build_object('count', v_n,
                                             'keys', (select jsonb_agg(k order by k) from jsonb_object_keys(p_patch) as k)));
  return jsonb_build_object('updated', v_n);
end;
$$;

-- ตัวเลขเบอร์โทร (เฉพาะตัวเลข) — ใช้หาแขกซ้ำ (≥ 9 หลักเท่านั้น)
create or replace function public.seat_phone_digits(p text)
returns text
language sql
immutable
set search_path = public
as $$
  select case when char_length(regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g')) >= 9
              then regexp_replace(p, '[^0-9]', '', 'g') end
$$;

-- นำเข้ารายชื่อ: ตรวจทุกแถวก่อน (p_dry_run = ดูตัวอย่างอย่างเดียว) — บันทึกจริงต้องผ่านทุกแถว ไม่งั้นไม่บันทึกอะไรเลย
create or replace function public.seat_import_parties(p_event_id uuid, p_rows jsonb, p_client_id uuid, p_dry_run boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  v_imp public.seat_imports;
  v_n integer;
  v_i integer := 0;
  r jsonb;
  v_rowno integer;
  v_status text;
  v_msg text;
  v_existing uuid;
  v_key text;
  v_phone text;
  v_keys text[] := '{}';
  v_phones text[] := '{}';
  v_results jsonb := '[]'::jsonb;
  v_valid jsonb := '[]'::jsonb;
  v_bad integer := 0;
  v_groups_new text[] := '{}';
  v_gname text;
  v_table text;
  v_pt record;
  v_created integer := 0;
  v_gid uuid;
  v_name text;
begin
  v_uid := public.seat_require(false);
  if p_client_id is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_n := jsonb_array_length(p_rows);
  if v_n < 1 or v_n > 2000 then
    raise exception 'นำเข้าได้ครั้งละ 1–2000 แถว';
  end if;
  select x.* into v_imp from public.seat_imports as x where x.client_id = p_client_id;
  if found then
    if v_imp.event_id <> p_event_id then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    return jsonb_build_object('already_saved', true, 'created', v_imp.created_count);
  end if;
  e := public.seat_event_for_write(p_event_id, true, not coalesce(p_dry_run, false));

  for r in select x.value from jsonb_array_elements(p_rows) with ordinality as x(value, ord) order by x.ord
  loop
    v_i := v_i + 1;
    v_status := 'ok';
    v_msg := null;
    v_existing := null;
    v_rowno := v_i;
    begin
      if jsonb_typeof(r) <> 'object' then
        raise exception 'ข้อมูลแถวไม่ถูกต้อง';
      end if;
      v_rowno := coalesce(public.seat_json_int(r -> 'row', 'เลขแถว', 0, 1000000), v_i);
      v_name := public.seat_json_text(r -> 'name', 'ชื่อแขก', 1, 120);
      perform public.seat_json_text(r -> 'nickname', 'ชื่อเล่น', 0, 60);
      perform public.seat_json_enum(r -> 'side', 'ฝ่าย', array['groom', 'bride', 'both']);
      v_gname := public.seat_json_text(r -> 'group_name', 'ชื่อกลุ่ม', 0, 60);
      perform public.seat_json_int(r -> 'adults', 'จำนวนผู้ใหญ่', 0, 50);
      perform public.seat_json_int(r -> 'kids', 'จำนวนเด็ก', 0, 50);
      v_phone := public.seat_json_phone(r -> 'phone', 'เบอร์โทร');
      perform public.seat_json_text(r -> 'note', 'หมายเหตุ', 0, 1000);
      perform public.seat_json_text(r -> 'members', 'ชื่อคนที่มาด้วย', 0, 1000);
      perform public.seat_json_bool(r -> 'vip', 'VIP');
      perform public.seat_json_bool(r -> 'no_pork', 'ไม่ทานหมู');
      perform public.seat_json_bool(r -> 'vegetarian', 'มังสวิรัติ');
      perform public.seat_json_bool(r -> 'allow_dup', 'ยืนยันชื่อซ้ำ');
      v_table := public.seat_json_text(r -> 'table_code', 'โต๊ะ', 0, 70);
      if v_table is not null then
        select t.id into v_pt from public.seat_layout_tables(e.layout) as t where upper(t.code) = upper(v_table) limit 1;
        if not found then
          raise exception 'ไม่พบโต๊ะ % ในผัง', v_table;
        end if;
        r := r || jsonb_build_object('_table_id', v_pt.id);
      end if;
      if v_gname is not null
         and not exists (select 1 from public.seat_groups as g where g.event_id = p_event_id and lower(g.name) = lower(v_gname))
         and not (lower(v_gname) = any(select lower(x) from unnest(v_groups_new) as x)) then
        v_groups_new := v_groups_new || v_gname;
      end if;
      -- ซ้ำ: ชื่อเดียวกัน (หลังตัดคำนำหน้า/วรรณยุกต์) หรือเบอร์เดียวกัน กับแขกที่มีอยู่ หรือแถวก่อนหน้าในไฟล์
      v_key := nullif(public.seat_norm(public.seat_clean(v_name)), '');
      v_phone := public.seat_phone_digits(v_phone);
      select p.id into v_existing
        from public.seat_parties as p
       where p.event_id = p_event_id
         and ((v_key is not null and public.seat_norm(public.seat_clean(p.name)) = v_key)
              or (v_phone is not null and public.seat_phone_digits(p.phone) = v_phone))
       order by p.created_at
       limit 1;
      if v_existing is not null then
        v_status := 'duplicate';
        v_msg := 'ชื่อหรือเบอร์โทรซ้ำกับแขกที่มีอยู่แล้ว';
      elsif (v_key is not null and v_key = any(v_keys)) or (v_phone is not null and v_phone = any(v_phones)) then
        v_status := 'duplicate';
        v_msg := 'ชื่อหรือเบอร์โทรซ้ำกับแถวก่อนหน้าในรายการนี้';
      end if;
      if v_key is not null then v_keys := v_keys || v_key; end if;
      if v_phone is not null then v_phones := v_phones || v_phone; end if;
    exception when others then
      v_status := 'error';
      v_msg := sqlerrm;
      v_existing := null;
    end;
    v_results := v_results || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
                   'row', v_rowno, 'status', v_status, 'message', v_msg, 'existing_id', v_existing)));
    if v_status = 'error' or (v_status = 'duplicate' and coalesce((r ->> 'allow_dup')::boolean, false) is not true) then
      v_bad := v_bad + 1;
    else
      v_valid := v_valid || jsonb_build_array(r);
    end if;
  end loop;

  if (select count(*) from public.seat_parties as x where x.event_id = p_event_id) + jsonb_array_length(v_valid) > 3000 then
    raise exception 'งานหนึ่งมีแขกได้ไม่เกิน 3000 รายการ';
  end if;

  if coalesce(p_dry_run, false) then
    return jsonb_build_object('dry_run', true, 'created', jsonb_array_length(v_valid), 'rows', v_results,
                              'groups_created', to_jsonb(v_groups_new));
  end if;
  if v_bad > 0 then
    raise exception 'นำเข้าไม่สำเร็จ: มีแถวที่ต้องแก้ % แถว (ยังไม่ได้บันทึกอะไร)', v_bad;
  end if;

  foreach v_gname in array v_groups_new
  loop
    insert into public.seat_groups (event_id, name) values (p_event_id, v_gname);
  end loop;
  for r in select x.value from jsonb_array_elements(v_valid) with ordinality as x(value, ord) order by x.ord
  loop
    v_gname := public.seat_json_text(r -> 'group_name', 'ชื่อกลุ่ม', 0, 60);
    v_gid := null;
    if v_gname is not null then
      select g.id into v_gid from public.seat_groups as g where g.event_id = p_event_id and lower(g.name) = lower(v_gname);
    end if;
    insert into public.seat_parties (event_id, name, nickname, side, group_id, adults, kids, phone, note, members, vip, no_pork,
                                     vegetarian, table_id, source, created_by, updated_by)
    values (p_event_id,
            public.seat_json_text(r -> 'name', 'ชื่อแขก', 1, 120),
            public.seat_json_text(r -> 'nickname', 'ชื่อเล่น', 0, 60),
            coalesce(public.seat_json_enum(r -> 'side', 'ฝ่าย', array['groom', 'bride', 'both']), 'both'),
            v_gid,
            coalesce(public.seat_json_int(r -> 'adults', 'จำนวนผู้ใหญ่', 0, 50), 1),
            coalesce(public.seat_json_int(r -> 'kids', 'จำนวนเด็ก', 0, 50), 0),
            public.seat_json_phone(r -> 'phone', 'เบอร์โทร'),
            public.seat_json_text(r -> 'note', 'หมายเหตุ', 0, 1000),
            public.seat_json_text(r -> 'members', 'ชื่อคนที่มาด้วย', 0, 1000),
            coalesce(public.seat_json_bool(r -> 'vip', 'VIP'), false),
            coalesce(public.seat_json_bool(r -> 'no_pork', 'ไม่ทานหมู'), false),
            coalesce(public.seat_json_bool(r -> 'vegetarian', 'มังสวิรัติ'), false),
            r ->> '_table_id', 'import', v_uid, v_uid);
    v_created := v_created + 1;
  end loop;
  begin
    insert into public.seat_imports (client_id, event_id, created_count) values (p_client_id, p_event_id, v_created);
  exception when unique_violation then
    raise exception 'รายการนำเข้านี้กำลังบันทึกจากอีกเครื่อง กรุณาโหลดใหม่';
  end;
  perform public.seat_log(p_event_id, null, 'import', jsonb_build_object('created', v_created,
                                                                        'groups_created', to_jsonb(v_groups_new)));
  return jsonb_build_object('dry_run', false, 'created', v_created, 'rows', v_results, 'groups_created', to_jsonb(v_groups_new));
end;
$$;

-- จัดโต๊ะ: [{party_id, table_id|null}] — โต๊ะปลายทางจะเกินที่นั่ง = ไม่บันทึก ตอบรายการโต๊ะที่เกิน (p_force = ยืนยันบันทึก)
create or replace function public.seat_assign(p_event_id uuid, p_moves jsonb, p_force boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  v_n integer;
  m jsonb;
  v_pid uuid;
  v_tid text;
  v_moves jsonb := '{}'::jsonb;
  v_over jsonb;
  v_changed uuid[];
begin
  v_uid := public.seat_require(false);
  if p_moves is null or jsonb_typeof(p_moves) <> 'array' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_n := jsonb_array_length(p_moves);
  if v_n < 1 or v_n > 3000 then
    raise exception 'จัดโต๊ะได้ครั้งละ 1–3000 รายการ';
  end if;
  e := public.seat_event_for_write(p_event_id, true, true);
  for m in select x.value from jsonb_array_elements(p_moves) with ordinality as x(value, ord) order by x.ord
  loop
    if jsonb_typeof(m) <> 'object' then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    v_pid := public.seat_json_uuid(m -> 'party_id', 'แขก');
    if v_pid is null or not exists (select 1 from public.seat_parties as p where p.id = v_pid and p.event_id = p_event_id) then
      raise exception 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)';
    end if;
    if m ? 'table_id' and jsonb_typeof(m -> 'table_id') not in ('string', 'null') then
      raise exception 'โต๊ะไม่ถูกต้อง';
    end if;
    v_tid := public.seat_check_table(e.layout, nullif(m ->> 'table_id', ''));
    v_moves := v_moves || jsonb_build_object(v_pid::text, v_tid);
  end loop;

  -- ที่นั่งหลังย้าย (เฉพาะโต๊ะปลายทาง) — จำนวนที่นั่งของแขกไม่ขึ้นกับโต๊ะ จึงคิดจากแถวเดิมได้
  with dest as (
    select distinct d.value #>> '{}' as table_id
      from jsonb_each(v_moves) as d
     where jsonb_typeof(d.value) = 'string'
  ),
  fill as (
    select x.new_table as table_id, sum(x.need)::integer as need
      from (
        select case when v_moves ? p.id::text then v_moves ->> p.id::text else p.table_id end as new_table,
               public.seat_party_need(p, e.kids_take_seat) as need
          from public.seat_parties as p
         where p.event_id = p_event_id
      ) as x
     where x.new_table in (select dest.table_id from dest)
     group by x.new_table
  )
  select coalesce(jsonb_agg(jsonb_build_object('table_id', t.id, 'code', t.code, 'seats', t.seats, 'need', f.need)
                            order by t.code), '[]'::jsonb)
    into v_over
    from fill as f
    join public.seat_layout_tables(e.layout) as t on t.id = f.table_id
   where f.need > t.seats;

  if jsonb_array_length(v_over) > 0 and not coalesce(p_force, false) then
    return jsonb_build_object('applied', false, 'over', v_over);
  end if;

  with upd as (
    update public.seat_parties as p
       set table_id = v_moves ->> p.id::text, updated_by = v_uid
     where p.event_id = p_event_id and v_moves ? p.id::text
       and p.table_id is distinct from (v_moves ->> p.id::text)
    returning p.id
  )
  select coalesce(array_agg(upd.id), '{}'::uuid[]) into v_changed from upd;
  perform public.seat_log(p_event_id, null, 'assign',
                          jsonb_build_object('count', cardinality(v_changed), 'forced', jsonb_array_length(v_over) > 0));
  return jsonb_build_object('applied', true, 'over', v_over, 'parties', public.seat_parties_json(v_changed));
end;
$$;

-- =========================================================================
-- 11) หน้างาน: เช็คอิน / ยกเลิกเช็คอิน / แขกไม่มีชื่อ (walk-in) / เปลี่ยนลิงก์ส่วนตัว
-- =========================================================================
create or replace function public.seat_checkin(p_event_id uuid, p_party_id uuid, p_adults integer, p_kids integer, p_desk text,
                                               p_update boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  r public.seat_parties;
  v_desk text;
  v_from jsonb;
begin
  v_uid := public.seat_require(false);
  perform public.seat_event_for_write(p_event_id, true, false);
  select x.* into r from public.seat_parties as x where x.id = p_party_id and x.event_id = p_event_id for update;
  if not found then
    raise exception 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)';
  end if;
  if r.checked_in_at is not null and not coalesce(p_update, false) then
    return jsonb_build_object('already', true, 'party', public.seat_party_json(r));
  end if;
  if p_adults is null or p_kids is null or p_adults < 0 or p_adults > 99 or p_kids < 0 or p_kids > 99 then
    raise exception 'จำนวนผู้ใหญ่/เด็กต้องเป็น 0–99';
  end if;
  if p_adults + p_kids < 1 then
    raise exception 'จำนวนคนที่มาต้องอย่างน้อย 1 คน';
  end if;
  v_desk := public.seat_json_text(to_jsonb(p_desk), 'ชื่อจุดลงทะเบียน', 0, 40);
  if r.checked_in_at is not null then
    v_from := jsonb_build_object('adults', r.arrived_adults, 'kids', r.arrived_kids);
    update public.seat_parties as x
       set arrived_adults = p_adults, arrived_kids = p_kids, checkin_desk = coalesce(v_desk, x.checkin_desk), updated_by = v_uid
     where x.id = r.id returning x.* into r;
    perform public.seat_log(p_event_id, r.id, 'checkin_update',
                            jsonb_build_object('name', r.name, 'from', v_from,
                                               'to', jsonb_build_object('adults', p_adults, 'kids', p_kids)));
  else
    update public.seat_parties as x
       set checked_in_at = now(), arrived_adults = p_adults, arrived_kids = p_kids, checkin_desk = v_desk,
           checked_in_by = v_uid, updated_by = v_uid
     where x.id = r.id returning x.* into r;
    perform public.seat_log(p_event_id, r.id, 'checkin',
                            jsonb_build_object('name', r.name, 'adults', p_adults, 'kids', p_kids, 'desk', v_desk));
  end if;
  return jsonb_build_object('already', false, 'party', public.seat_party_json(r));
end;
$$;

create or replace function public.seat_undo_checkin(p_event_id uuid, p_party_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  r public.seat_parties;
  v_reason text;
begin
  v_uid := public.seat_require(false);
  v_reason := public.seat_reason(p_reason, 'เหตุผลที่ยกเลิกเช็คอิน');
  perform public.seat_event_for_write(p_event_id, true, false);
  select x.* into r from public.seat_parties as x where x.id = p_party_id and x.event_id = p_event_id for update;
  if not found then
    raise exception 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)';
  end if;
  if r.checked_in_at is null then
    return public.seat_party_json(r);
  end if;
  update public.seat_parties as x
     set checked_in_at = null, arrived_adults = null, arrived_kids = null, checkin_desk = null, checked_in_by = null,
         updated_by = v_uid
   where x.id = r.id returning x.* into r;
  perform public.seat_log(p_event_id, r.id, 'checkin_undo', jsonb_build_object('name', r.name, 'reason', v_reason));
  return public.seat_party_json(r);
end;
$$;

-- แขกไม่มีชื่อในรายการ: เพิ่ม + ตอบมา + เช็คอินทันที ในรายการเดียว (client_id เดิมส่งซ้ำ = แขกรายเดิม)
create or replace function public.seat_walkin(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  r public.seat_parties;
  v_client uuid;
  v_desk text;
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_client := public.seat_json_uuid(p -> 'client_id', 'รหัสคำขอ');
  if v_client is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  select x.* into r from public.seat_parties as x where x.client_id = v_client;
  if found then
    if r.event_id <> p_event_id then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    return public.seat_party_json(r) || jsonb_build_object('already_saved', true);
  end if;
  e := public.seat_event_for_write(p_event_id, true, false);
  if (select count(*) from public.seat_parties as x where x.event_id = p_event_id) >= 3000 then
    raise exception 'งานหนึ่งมีแขกได้ไม่เกิน 3000 รายการ';
  end if;
  r.event_id := p_event_id;
  r.side := 'both'; r.adults := 1; r.kids := 0; r.vip := false; r.no_pork := false; r.vegetarian := false;
  r.wheelchair := false; r.high_chair := 0; r.needs_review := false;
  r := public.seat_read_party(p - 'rsvp' - 'rsvp_adults' - 'rsvp_kids' - 'rsvp_message' - 'needs_review'
                                - 'phone' - 'members' - 'allergy' - 'line_name', r, e, true);
  if r.adults + r.kids < 1 then
    raise exception 'จำนวนคนที่มาต้องอย่างน้อย 1 คน';
  end if;
  v_desk := public.seat_json_text(p -> 'desk', 'ชื่อจุดลงทะเบียน', 0, 40);
  begin
    insert into public.seat_parties as x (event_id, client_id, name, nickname, side, group_id, adults, kids, note, rsvp,
                                          rsvp_adults, rsvp_kids, rsvp_at, rsvp_source, source, table_id, checked_in_at,
                                          arrived_adults, arrived_kids, checkin_desk, checked_in_by, created_by, updated_by)
    values (p_event_id, v_client, r.name, r.nickname, r.side, r.group_id, r.adults, r.kids, r.note, 'yes',
            r.adults, r.kids, now(), 'staff', 'walkin', r.table_id, now(),
            r.adults, r.kids, v_desk, v_uid, v_uid, v_uid)
    returning x.* into r;
  exception when unique_violation then
    select x.* into r from public.seat_parties as x where x.client_id = v_client;
    if not found then
      raise;
    end if;
    return public.seat_party_json(r) || jsonb_build_object('already_saved', true);
  end;
  perform public.seat_log(p_event_id, r.id, 'walkin',
                          jsonb_build_object('name', r.name, 'adults', r.adults, 'kids', r.kids, 'table_id', r.table_id,
                                             'desk', v_desk));
  return public.seat_party_json(r) || jsonb_build_object('already_saved', false);
end;
$$;

create or replace function public.seat_rotate_party_token(p_party_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  r public.seat_parties;
begin
  v_uid := public.seat_require(false);
  select x.* into r from public.seat_parties as x where x.id = p_party_id for update;
  if not found then
    raise exception 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)';
  end if;
  perform public.seat_event_for_write(r.event_id, true, false);
  update public.seat_parties as x set token = public.seat_new_key(), updated_by = v_uid
   where x.id = r.id returning x.* into r;
  perform public.seat_log(r.event_id, r.id, 'token_rotate', jsonb_build_object('name', r.name));
  return public.seat_party_json(r);
end;
$$;

-- =========================================================================
-- 12) หน้าแขก (ไม่ต้องล็อกอิน) — เรียกได้เฉพาะเซิร์ฟเวอร์ของแอป (service_role) ผ่าน /api/seat/* และหน้า /seat/**
--     ไม่เคยตอบ: เบอร์โทร, ชื่อ LINE, หมายเหตุ, ชื่อคนที่มาด้วย, แพ้อาหาร/ข้อความของคนอื่น, รหัสลิงก์, รหัสแขก,
--               สีกลุ่ม, ข้อมูลเช็คอินของคนอื่น, ประวัติ, รูปพื้นหลัง, ของที่ซ่อนจากแขก
--     slug ผิดรูปแบบ / ไม่พบ = 'not_found' แบบเดียวกัน
-- =========================================================================
create or replace function public.seat_pub_event(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v_state text;
begin
  e := public.seat_pub_find_event(p_slug);
  if e.id is null then
    return jsonb_build_object('state', 'not_found', 'shop', public.seat_pub_shop_json());
  end if;
  v_state := public.seat_pub_state(e);
  if v_state = 'draft' then
    return jsonb_build_object('state', v_state, 'shop', public.seat_pub_shop_json());
  end if;
  if v_state = 'closed' then
    return jsonb_build_object('state', v_state, 'shop', public.seat_pub_shop_json(),
                              'names', jsonb_build_object('name1', e.name1, 'name2', e.name2,
                                                          'name1_en', e.name1_en, 'name2_en', e.name2_en),
                              'event_date', e.event_date);
  end if;
  return jsonb_build_object(
    'state', 'ok',
    'shop', public.seat_pub_shop_json(),
    'names', jsonb_build_object('name1', e.name1, 'name2', e.name2, 'name1_en', e.name1_en, 'name2_en', e.name2_en),
    'event_date', e.event_date,
    'start_time', public.seat_hhmm(e.start_time),
    'venue', jsonb_build_object('name', e.venue_name, 'address', e.venue_address, 'map_url', e.map_url),
    'welcome', jsonb_build_object('th', e.welcome_text, 'en', e.welcome_text_en),
    'schedule', e.schedule,
    'announcement', jsonb_build_object('th', e.announcement, 'en', e.announcement_en),
    'wifi', case when e.wifi_name is null then null
                 else jsonb_build_object('name', e.wifi_name, 'pass', e.wifi_pass) end,
    'flags', jsonb_build_object('lookup', e.lookup_enabled, 'rsvp', e.rsvp_enabled, 'rsvp_open', e.rsvp_open_enabled,
                                'rsvp_deadline', e.rsvp_deadline, 'en', e.en_enabled, 'tablemates', e.show_tablemates),
    'map', jsonb_build_object('room', e.layout -> 'room', 'view_rot', coalesce((e.layout ->> 'view_rot')::integer, 0),
                              'items', public.seat_pub_items(e.layout)),
    'updated_at', greatest(e.updated_at, e.layout_saved_at));
end;
$$;

-- ค้นชื่อ: ตรงทั้งคำก่อน (สูงสุด 8 + more) / ไม่มี → ขึ้นต้นด้วย + มีคำนี้อยู่ (≥ 3 ตัว) ถ้าไม่เกิน 8 รายการ / เกิน = too_many
create or replace function public.seat_pub_search(p_slug text, p_q text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v_state text;
  v_k text;
  v_n integer;
  v_res jsonb;
begin
  if p_q is not null and char_length(p_q) > 60 then
    raise exception 'คำค้นยาวเกินไป (สูงสุด 60 ตัวอักษร)';
  end if;
  e := public.seat_pub_find_event(p_slug);
  if e.id is null then
    return jsonb_build_object('state', 'not_found', 'results', '[]'::jsonb, 'more', false, 'too_many', false);
  end if;
  v_state := public.seat_pub_state(e);
  if v_state <> 'ok' then
    return jsonb_build_object('state', v_state, 'results', '[]'::jsonb, 'more', false, 'too_many', false);
  end if;
  if not e.lookup_enabled then
    return jsonb_build_object('state', 'lookup_off', 'results', '[]'::jsonb, 'more', false, 'too_many', false);
  end if;
  v_k := public.seat_query_key(p_q);
  if char_length(v_k) < 2 then
    return jsonb_build_object('state', 'too_short', 'results', '[]'::jsonb, 'more', false, 'too_many', false);
  end if;
  -- ชั้น 1: ตรงทั้งคำ (ไม่นับโควตาของงาน — คนกวนใช้โควตาจนหมดก็ยังกันแขกที่พิมพ์ชื่อเต็มไม่ให้เจอโต๊ะไม่ได้)
  select count(*)::integer into v_n
    from public.seat_parties as p
   where p.event_id = e.id and p.rsvp <> 'no' and not p.needs_review and v_k = any(p.search_words);
  if v_n > 0 then
    select coalesce(jsonb_agg(public.seat_pub_match_json(e, x) order by x.name, x.id), '[]'::jsonb) into v_res
      from (select p.* from public.seat_parties as p
             where p.event_id = e.id and p.rsvp <> 'no' and not p.needs_review and v_k = any(p.search_words)
             order by p.name, p.id limit 8) as x;
    return jsonb_build_object('state', 'ok', 'results', v_res, 'more', v_n > 8, 'too_many', false);
  end if;

  -- ชั้น 2 + 3: ขึ้นต้นด้วย / มีคำนี้อยู่ (คำค้นยาว ≥ 3 ตัว) — ชั้นที่ใช้ไล่เดารายชื่อได้ จึงนับโควตาต่องาน 3000 ครั้ง/ชม.
  if not public.rental_rate_hit('seat-ev:' || e.id::text, 3000, 3600) then
    return jsonb_build_object('state', 'busy', 'results', '[]'::jsonb, 'more', false, 'too_many', false);
  end if;
  select count(*)::integer into v_n
    from public.seat_parties as p
   where p.event_id = e.id and p.rsvp <> 'no' and not p.needs_review
     and exists (select 1 from unnest(p.search_words) as w
                  where strpos(w, v_k) = 1 or (char_length(v_k) >= 3 and strpos(w, v_k) > 0));
  if v_n > 8 then
    return jsonb_build_object('state', 'ok', 'results', '[]'::jsonb, 'more', false, 'too_many', true);
  end if;
  select coalesce(jsonb_agg(public.seat_pub_match_json(e, x.p) order by x.tier, (x.p).name, (x.p).id), '[]'::jsonb) into v_res
    from (select p,
                 case when exists (select 1 from unnest(p.search_words) as w where strpos(w, v_k) = 1) then 2 else 3 end as tier
            from public.seat_parties as p
           where p.event_id = e.id and p.rsvp <> 'no' and not p.needs_review
             and exists (select 1 from unnest(p.search_words) as w
                          where strpos(w, v_k) = 1 or (char_length(v_k) >= 3 and strpos(w, v_k) > 0))) as x;
  return jsonb_build_object('state', 'ok', 'results', v_res, 'more', false, 'too_many', false);
end;
$$;

-- ลิงก์ส่วนตัวของแขก /seat/<slug>/p/<token>
create or replace function public.seat_pub_party(p_slug text, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  r public.seat_parties;
  v_state text;
begin
  e := public.seat_pub_find_event(p_slug);
  if e.id is null then
    return jsonb_build_object('state', 'not_found', 'party', null);
  end if;
  v_state := public.seat_pub_state(e);
  if v_state <> 'ok' then
    return jsonb_build_object('state', v_state, 'party', null);
  end if;
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return jsonb_build_object('state', 'not_found', 'party', null);
  end if;
  select x.* into r from public.seat_parties as x where x.event_id = e.id and x.token = p_token;
  if not found then
    return jsonb_build_object('state', 'not_found', 'party', null);
  end if;
  return jsonb_build_object('state', 'ok', 'party', public.seat_pub_party_json(e, r));
end;
$$;

-- แขกตอบรับผ่านลิงก์ส่วนตัว (เขียนทับคำตอบของตัวเอง — ส่งซ้ำได้ ไม่ต้องมีรหัสคำขอ)
create or replace function public.seat_pub_rsvp(p_slug text, p_token text, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  r public.seat_parties;
  v_state text;
  v_status text;
  v_adults integer;
  v_kids integer;
begin
  e := public.seat_pub_find_event(p_slug);
  if e.id is null or p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return jsonb_build_object('state', 'not_found', 'party', null);
  end if;
  v_state := public.seat_pub_state(e);
  if v_state <> 'ok' then
    return jsonb_build_object('state', v_state, 'party', null);
  end if;
  select x.* into r from public.seat_parties as x where x.event_id = e.id and x.token = p_token for update;
  if not found then
    return jsonb_build_object('state', 'not_found', 'party', null);
  end if;
  if not e.rsvp_enabled then
    raise exception 'ปิดรับการตอบรับแล้ว';
  end if;
  if e.rsvp_deadline is not null and public.pos_bkk_today() > e.rsvp_deadline then
    raise exception 'เลยกำหนดตอบรับแล้ว ติดต่อเจ้าภาพได้เลย';
  end if;
  if r.rsvp_changes >= 30 then
    raise exception 'แก้คำตอบครบจำนวนครั้งแล้ว กรุณาติดต่อเจ้าภาพ';
  end if;
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_status := public.seat_json_enum(p -> 'status', 'คำตอบ', array['yes', 'no', 'maybe']);
  if v_status is null then
    raise exception 'กรุณาเลือกว่าจะมาร่วมงานหรือไม่';
  end if;
  v_adults := coalesce(public.seat_json_int(p -> 'adults', 'จำนวนผู้ใหญ่', 0, 50), case when v_status = 'no' then 0 else r.adults end);
  v_kids := coalesce(public.seat_json_int(p -> 'kids', 'จำนวนเด็ก', 0, 50), case when v_status = 'no' then 0 else r.kids end);
  if v_status = 'yes' and v_adults + v_kids = 0 then
    raise exception 'กรุณาระบุจำนวนคนที่จะมาอย่างน้อย 1 คน';
  end if;
  if not e.rsvp_allow_more and v_status <> 'no' and (v_adults > r.adults or v_kids > r.kids) then
    raise exception 'จำนวนเกินที่เชิญไว้ (ผู้ใหญ่ % เด็ก %)', r.adults, r.kids;
  end if;
  update public.seat_parties as x
     set rsvp = v_status, rsvp_adults = v_adults, rsvp_kids = v_kids,
         no_pork = coalesce(public.seat_json_bool(p -> 'no_pork', 'ไม่ทานหมู'), false),
         vegetarian = coalesce(public.seat_json_bool(p -> 'vegetarian', 'มังสวิรัติ'), false),
         allergy = public.seat_json_text(p -> 'allergy', 'แพ้อาหาร', 0, 200),
         rsvp_message = public.seat_json_text(p -> 'message', 'ข้อความถึงเจ้าภาพ', 0, 500),
         rsvp_at = now(), rsvp_source = 'guest', rsvp_changes = x.rsvp_changes + 1, updated_by = null
   where x.id = r.id
  returning x.* into r;
  perform public.seat_log(e.id, r.id, 'rsvp_guest',
                          jsonb_build_object('name', r.name, 'status', v_status, 'adults', v_adults, 'kids', v_kids));
  return jsonb_build_object('state', 'ok', 'party', public.seat_pub_party_json(e, r));
end;
$$;

-- ตอบรับแบบเปิด (ผ่าน QR งาน — ไม่มีลิงก์ส่วนตัว): เพิ่มเป็นรายการ "รอตรวจ" เสมอ ไม่แก้รายการเดิม ไม่ตอบโต๊ะหรือข้อมูลใครกลับ
create or replace function public.seat_pub_rsvp_open(p_slug text, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v_state text;
  v_client uuid;
  v_name text;
  v_phone text;
  v_status text;
  v_adults integer;
  v_kids integer;
  v_consent boolean;
  v_key text;
  v_digits text;
  v_dup uuid;
  v_id uuid;
  v_day_start timestamptz;
begin
  e := public.seat_pub_find_event(p_slug);
  if e.id is null then
    return jsonb_build_object('state', 'not_found', 'received', false);
  end if;
  v_state := public.seat_pub_state(e);
  if v_state <> 'ok' then
    return jsonb_build_object('state', v_state, 'received', false);
  end if;
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_client := public.seat_json_uuid(p -> 'client_id', 'รหัสคำขอ');
  if v_client is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  if exists (select 1 from public.seat_parties as x where x.client_id = v_client) then
    return jsonb_build_object('state', 'ok', 'received', true, 'already_saved', true);
  end if;
  if not e.rsvp_open_enabled then
    raise exception 'ปิดรับการตอบรับแล้ว';
  end if;
  if e.rsvp_deadline is not null and public.pos_bkk_today() > e.rsvp_deadline then
    raise exception 'เลยกำหนดตอบรับแล้ว ติดต่อเจ้าภาพได้เลย';
  end if;
  v_name := public.seat_json_text(p -> 'name', 'ชื่อ', 2, 120);
  v_phone := public.seat_json_phone(p -> 'phone', 'เบอร์โทร');
  v_consent := coalesce(public.seat_json_bool(p -> 'consent', 'การยินยอม'), false);
  if v_phone is not null and not v_consent then
    raise exception 'กรุณากดยินยอมให้เก็บเบอร์โทรก่อนส่ง';
  end if;
  v_status := public.seat_json_enum(p -> 'status', 'คำตอบ', array['yes', 'no']);
  if v_status is null then
    raise exception 'กรุณาเลือกว่าจะมาร่วมงานหรือไม่';
  end if;
  v_adults := coalesce(public.seat_json_int(p -> 'adults', 'จำนวนผู้ใหญ่', 0, 20), case when v_status = 'yes' then 1 else 0 end);
  v_kids := coalesce(public.seat_json_int(p -> 'kids', 'จำนวนเด็ก', 0, 20), 0);
  if v_status = 'yes' and v_adults + v_kids = 0 then
    raise exception 'กรุณาระบุจำนวนคนที่จะมาอย่างน้อย 1 คน';
  end if;

  -- เพดานต่องาน (ล็อกแถวงาน = นับพร้อมกันหลายเครื่องไม่หลุด)
  perform 1 from public.seat_events as x where x.id = e.id for update;
  v_day_start := (public.pos_bkk_today()::timestamp) at time zone 'Asia/Bangkok';
  if (select count(*) from public.seat_parties as x
       where x.event_id = e.id and x.source = 'rsvp_open' and x.created_at >= v_day_start) >= 300
     or (select count(*) from public.seat_parties as x where x.event_id = e.id and x.needs_review) >= 1000
     or (select count(*) from public.seat_parties as x where x.event_id = e.id) >= 3000 then
    raise exception 'ส่งคำตอบไม่ได้ตอนนี้ กรุณาติดต่อเจ้าภาพ';
  end if;

  v_key := nullif(public.seat_norm(public.seat_clean(v_name)), '');
  v_digits := public.seat_phone_digits(v_phone);
  select x.id into v_dup
    from public.seat_parties as x
   where x.event_id = e.id
     and ((v_key is not null and public.seat_norm(public.seat_clean(x.name)) = v_key)
          or (v_digits is not null and public.seat_phone_digits(x.phone) = v_digits))
   order by x.needs_review, x.created_at, x.id
   limit 1;

  begin
    insert into public.seat_parties as x (event_id, client_id, name, nickname, side, adults, kids, phone, no_pork, vegetarian,
                                          allergy, rsvp, rsvp_adults, rsvp_kids, rsvp_message, rsvp_at, rsvp_source,
                                          needs_review, dup_of, consent_at, source)
    values (e.id, v_client, v_name, public.seat_json_text(p -> 'nickname', 'ชื่อเล่น', 0, 60),
            coalesce(public.seat_json_enum(p -> 'side', 'ฝ่าย', array['groom', 'bride', 'both']), 'both'),
            v_adults, v_kids, v_phone,
            coalesce(public.seat_json_bool(p -> 'no_pork', 'ไม่ทานหมู'), false),
            coalesce(public.seat_json_bool(p -> 'vegetarian', 'มังสวิรัติ'), false),
            public.seat_json_text(p -> 'allergy', 'แพ้อาหาร', 0, 200),
            v_status, v_adults, v_kids, public.seat_json_text(p -> 'message', 'ข้อความถึงเจ้าภาพ', 0, 500), now(), 'guest',
            true, v_dup, case when v_phone is not null and v_consent then now() end, 'rsvp_open')
    returning x.id into v_id;
  exception when unique_violation then
    if exists (select 1 from public.seat_parties as x where x.client_id = v_client) then
      return jsonb_build_object('state', 'ok', 'received', true, 'already_saved', true);
    end if;
    raise;
  end;
  perform public.seat_log(e.id, v_id, 'rsvp_open', jsonb_build_object('name', v_name, 'status', v_status, 'dup_of', v_dup));
  return jsonb_build_object('state', 'ok', 'received', true);
end;
$$;

-- =========================================================================
-- 13) Supabase Storage: seating-public (สาธารณะ — โลโก้ร้าน + รูปแปลนพื้นหลัง) ไม่เกิน 3 MB, JPG/PNG/WEBP เท่านั้น
--     logo/<ไฟล์> = ผู้จัดการ / bg/<ไฟล์> = พนักงาน / แทนที่-ลบ = ผู้จัดการ — ไม่รับ SVG (มีสคริปต์ได้)
-- =========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('seating-public', 'seating-public', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "seating_public_objects_select" on storage.objects;
create policy "seating_public_objects_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'seating-public' and (select public.seat_staff()));

drop policy if exists "seating_public_objects_insert" on storage.objects;
create policy "seating_public_objects_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'seating-public'
    and name ~* '\.(jpe?g|png|webp)$'
    and ((name ~ '^logo/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$' and (select public.seat_manager()))
         or (name ~ '^bg/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$' and (select public.seat_staff())))
  );

drop policy if exists "seating_public_objects_update" on storage.objects;
create policy "seating_public_objects_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'seating-public' and (select public.seat_manager()))
  with check (
    bucket_id = 'seating-public'
    and (select public.seat_manager())
    and name ~* '\.(jpe?g|png|webp)$'
    and (name ~ '^logo/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$' or name ~ '^bg/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$')
  );

drop policy if exists "seating_public_objects_delete" on storage.objects;
create policy "seating_public_objects_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'seating-public' and (select public.seat_manager()));

-- =========================================================================
-- 14) ผังสถานที่ตั้งต้น: ในวันสุข หมูกระทะ อยุธยา (ใส่ครั้งแรกครั้งเดียว — รันซ้ำไม่ทับผังที่แก้ไว้ / ลบทิ้งแล้วรันซ้ำ = ได้คืน)
-- =========================================================================
insert into public.seat_venues (id, name, note, address, map_url, layout, is_seed)
values (
  '0c6f1d2e-5a7b-4c3d-9e8f-a1b2c3d4e5f6',
  'ในวันสุข หมูกระทะ อยุธยา (ผังโดยประมาณ)',
  'ผังโดยประมาณจากภาพถ่ายดาวเทียมและรูปรีวิว (อาคาร ±1 ม., โซน ±2 ม.) — ตำแหน่งห้องน้ำและครัวยังไม่ยืนยัน กรุณาเทียบกับร้านจริงแล้วปรับก่อนใช้งาน · สนามเด็กเล่นอยู่ติดศาลาบาร์เครื่องดื่ม ด้านหน้าร้าน (บอสยืนยัน 06/12/2569) · โซน A = โถงหลัก (มีหลังคา) · B = ลานกลาง (กลางแจ้ง ไม่มีเต็นท์แล้ว) · C = สนามหญ้า (กลางแจ้ง) · ที่นั่งมีหลังคาเฉพาะโซน A 120 ที่ = แผนสำรองกรณีฝนตก',
  '95 หมู่ 7 ถนนคลองสวนพลู ต.คลองสวนพลู อ.พระนครศรีอยุธยา จ.พระนครศรีอยุธยา 13000',
  'https://www.google.com/maps/search/?api=1&query=14.3311136,100.5925315',
  public.seat_check_layout($seed$
{"v":1,"room":{"w":56,"d":66},"grid":0.5,"view_rot":180,"bg":null, "items": [
  {"id":"e5290dad-7e55-5353-8930-3816f8fc6383","type":"zone","x":28,"y":7.75,"w":56,"h":15.5,"rot":0,"label":"ลานหน้าร้าน (กรวด) – ทางเดินจากลานจอดรถ","locked":true,"fixed":true},
  {"id":"2e22b3ef-2ad4-5fa5-897b-ee1f85b66d0d","type":"entrance","x":25.75,"y":0.5,"w":3.5,"h":1,"rot":0,"label":"ทางเข้าหลัก (มาจากลานจอดรถทิศเหนือ)","label_en":"Main entrance","main":true,"locked":true,"fixed":true},
  {"id":"0cd526ea-dcae-591c-8466-81d7c1a7921e","type":"wall","x":12,"y":0.2,"w":24,"h":0.4,"rot":0,"label":"แนวรั้วต้นไม้/รั้ว ติดลานจอดรถ","locked":true,"fixed":true},
  {"id":"e408a962-60fe-50ae-bcee-5146d2a5d68e","type":"wall","x":33.75,"y":0.2,"w":12.5,"h":0.4,"rot":0,"label":"แนวรั้วต้นไม้/รั้ว ติดลานจอดรถ","locked":true,"fixed":true},
  {"id":"b27b47a2-a6d1-5d27-89ba-22d0ac7b7db2","type":"playground","x":7.05,"y":12.4,"w":8,"h":5.6,"rot":0,"label":"สนามเด็กเล่น (ติดศาลาบาร์เครื่องดื่ม ด้านหน้าร้าน)","label_en":"Playground (next to the drinks bar)","locked":true,"fixed":true},
  {"id":"709bdaf5-637e-563f-8dec-3266f4648762","type":"building","x":7.05,"y":23.75,"w":8.5,"h":16.5,"rot":0,"label":"ศาลาบาร์เครื่องดื่ม + แคชเชียร์ (หลังคาขาว เปิดโล่ง)","locked":true,"fixed":true},
  {"id":"5f4d0880-62bc-5cbe-9f03-6d841bcfce3e","type":"bar","x":10.5,"y":22,"w":1.2,"h":8,"rot":0,"label":"เคาน์เตอร์บาร์/ตู้เครื่องดื่ม (หันเข้าลานกลาง)","label_en":"Drinks bar","locked":true,"fixed":true},
  {"id":"e8d1e43f-5e59-57f0-bbff-4b57450b8d43","type":"cashier","x":10.5,"y":27.3,"w":1.2,"h":2,"rot":0,"label":"แคชเชียร์ (โดยประมาณ)","pub":false,"locked":true,"fixed":true},
  {"id":"052ee69c-27de-5a1e-8c5b-d75f1605623a","type":"zone","x":18.25,"y":23.5,"w":13.9,"h":17,"rot":0,"label":"ลานกลาง โซน B (พื้นกรวด กลางแจ้ง ไม่มีหลังคา)","locked":true,"fixed":true},
  {"id":"73876bd3-e3f4-5213-9994-0550d1f0ce3a","type":"building","x":37.75,"y":28.5,"w":25.1,"h":26,"rot":0,"label":"อาคารหลัก (หลังคาจั่ว ผนังครีม)","locked":true,"fixed":true},
  {"id":"78990cea-df91-5b74-835e-93e65dee3bdb","type":"backdrop","x":37.5,"y":15.5,"w":15,"h":0.4,"rot":0,"label":"ผนังป้ายไฟ \"ในวันสุข\" ด้านลานจอดรถ (จุดถ่ายรูปเดิม)","label_en":"Photo wall","locked":true,"fixed":true},
  {"id":"36621da7-ddb4-5f19-b545-854f709010ec","type":"zone","x":33.6,"y":33.75,"w":16.8,"h":15.5,"rot":0,"label":"โถงหลัก โซน A (มีหลังคา เปิดโล่งด้านใต้ หันออกสนามหญ้า)","locked":true,"fixed":true},
  {"id":"5180c64f-0dfd-5dbb-a3a9-4d3c5a620d78","type":"kitchen","x":33.6,"y":20.75,"w":16.8,"h":10.5,"rot":0,"label":"ส่วนหลังโถง: ครัว/ทางเดิน (ยังไม่ยืนยัน)","pub":false,"locked":true,"fixed":true},
  {"id":"58500450-47fe-5847-9679-e926f4335990","type":"kitchen","x":46.15,"y":27.5,"w":8.3,"h":24,"rot":0,"label":"หลังร้าน/ครัว (สันนิษฐาน)","pub":false,"locked":true,"fixed":true},
  {"id":"302049d9-93a1-5e47-835f-b2ed50086a9a","type":"building","x":46.4,"y":43.1,"w":8.8,"h":7.2,"rot":0,"label":"อาคารต่อเติมฝั่งตะวันออก (ห้องน้ำ/สำนักงาน – สันนิษฐาน)","locked":true,"fixed":true},
  {"id":"595efe58-59fa-5399-a561-b7fc147f88b7","type":"restroom","x":46.5,"y":44.7,"w":4,"h":3.4,"rot":0,"label":"ห้องน้ำ (ยังไม่ยืนยัน ถามร้าน)","label_en":"Restrooms","locked":true,"fixed":true},
  {"id":"ed5c345c-2592-5f41-acdc-759c7483c725","type":"zone","x":53.25,"y":30.5,"w":5.5,"h":35,"rot":0,"label":"ทางเดินบริการฝั่งตะวันออก","locked":true,"fixed":true},
  {"id":"77986de8-24a0-5b93-a9a3-d62accdd7f51","type":"zone","x":12.85,"y":43.25,"w":24.7,"h":22.5,"rot":0,"label":"สนามหญ้า โซน C ฝั่งตะวันตก","locked":true,"fixed":true},
  {"id":"8ebf8f75-3321-5ec1-81d8-4dcb02c6fac6","type":"zone","x":37.75,"y":48,"w":25.1,"h":13,"rot":0,"label":"สนามหญ้า โซน C หน้าโถงหลัก","locked":true,"fixed":true},
  {"id":"fe0cb2af-5f1f-5d43-a9e1-cf34397f3abe","type":"zone","x":28,"y":58.75,"w":56,"h":8.5,"rot":0,"label":"คันดิน/ตลิ่งลาดลงบ่อ (มีต้นไม้)","locked":true,"fixed":true},
  {"id":"3c1bc339-f30a-5b98-9367-2f1e0a268652","type":"water","x":27,"y":64.5,"w":46,"h":3,"rot":0,"label":"บ่อน้ำ (กั้นแนว ห้ามเด็กเข้าใกล้)","label_en":"Pond","locked":true,"fixed":true},
  {"id":"c1709890-cf63-52a4-b374-e906b44c9b2b","type":"dj","x":10.6,"y":31,"w":2,"h":2,"rot":0,"label":"มุมดนตรีสดเดิม (ข้างบาร์)","label_en":"Live music corner","locked":true,"fixed":true},
  {"id":"bb685b1e-b150-53e7-9e33-ff316da9acea","type":"tree","x":16,"y":39,"w":1.4,"h":1.4,"rot":0,"label":"ต้นไม้ 1 (โดยประมาณ)","locked":true,"fixed":true},
  {"id":"9aac62fe-6856-55dc-bd26-88ed1e460a58","type":"tree","x":11,"y":49.5,"w":1.4,"h":1.4,"rot":0,"label":"ต้นไม้ 2 (โดยประมาณ)","locked":true,"fixed":true},
  {"id":"e2ab31b5-b848-5952-b0e5-87457e88292b","type":"tree","x":30.3,"y":42.6,"w":1.4,"h":1.4,"rot":0,"label":"ต้นไม้ 3 (โดยประมาณ)","locked":true,"fixed":true},
  {"id":"caf06752-840a-5dd0-9686-1c8fa0b06cce","type":"tree","x":33.5,"y":47.5,"w":1.4,"h":1.4,"rot":0,"label":"ต้นไม้ 4 (โดยประมาณ)","locked":true,"fixed":true},
  {"id":"a62c0dc8-3af9-5afe-8d04-944793531763","type":"tree","x":15.5,"y":7,"w":1.4,"h":1.4,"rot":0,"label":"ต้นไม้ 5 (โดยประมาณ)","locked":true,"fixed":true},
  {"id":"562aa6d3-ab64-581f-8c23-f861db4b3ad6","type":"tree","x":35,"y":6.5,"w":1.4,"h":1.4,"rot":0,"label":"ต้นไม้ 6 (โดยประมาณ)","locked":true,"fixed":true},
  {"id":"7364afd1-f0c4-53dd-bf4b-b5c5a1132e80","type":"tree","x":1.5,"y":40,"w":1.4,"h":1.4,"rot":0,"label":"ต้นไม้ 7 (โดยประมาณ)","locked":true,"fixed":true},
  {"id":"ceede60f-e147-5570-9501-2122066e7ea5","type":"tree","x":1.5,"y":47,"w":1.4,"h":1.4,"rot":0,"label":"ต้นไม้ 8 (โดยประมาณ)","locked":true,"fixed":true},
  {"id":"96cc623e-53e7-5f62-bde6-d5a5801860d4","type":"stage","x":24,"y":51.8,"w":8,"h":4,"rot":0,"label":"เวที (ฉากหลังบ่อน้ำ/พระอาทิตย์ตก)","label_en":"Stage"},
  {"id":"15d9408c-9077-58c3-b176-d7968c588ecf","type":"led-screen","x":24,"y":54.1,"w":6,"h":0.4,"rot":0,"label":"จอ LED หลังเวที","label_en":"LED screen"},
  {"id":"a0eb8b7c-fa1d-51a7-b580-c09084359df8","type":"speaker","x":19.4,"y":50.3,"w":0.6,"h":0.6,"rot":0,"label":"ลำโพงซ้าย","pub":false},
  {"id":"8b6f6ff7-c81f-5130-8c0d-676cedaa98dc","type":"speaker","x":28.6,"y":50.3,"w":0.6,"h":0.6,"rot":0,"label":"ลำโพงขวา","pub":false},
  {"id":"fe1dc141-0a83-5416-a7de-93bf9b3b5e27","type":"arch","x":24,"y":49.2,"w":3,"h":0.6,"rot":0,"label":"ซุ้มดอกไม้ (หน้าเวที)","label_en":"Flower arch"},
  {"id":"79b21c19-8555-526b-8dab-4ddf5a13ee2b","type":"dance-floor","x":24,"y":46.6,"w":7,"h":4.4,"rot":0,"label":"ฟลอร์/พื้นที่พิธี หน้าเวที","label_en":"Dance floor"},
  {"id":"199aace2-1880-572b-a5fa-6aa1b7446027","type":"aisle","x":24,"y":38.4,"w":1.6,"h":12,"rot":0,"label":"ทางเดินบ่าวสาว (จากลานกลางสู่เวที)","label_en":"Aisle"},
  {"id":"9a9d0b5b-8655-50bd-9dc4-2453f3f3e283","type":"table","x":16.2,"y":51.2,"w":2.4,"h":0.9,"rot":0,"shape":"rect","role":"head","name":"โต๊ะบ่าวสาว","seats":2,"stoves":0,"label_en":"Couple table"},
  {"id":"18f835f8-0bd1-5326-b37d-42699cc108a7","type":"cake","x":31.8,"y":51.2,"w":1.2,"h":1.2,"rot":0,"label":"โต๊ะเค้ก","label_en":"Cake table"},
  {"id":"fbae1334-6ccf-56c7-a2a0-dbd8861ce3ff","type":"registration","x":29.5,"y":4.5,"w":2.4,"h":0.8,"rot":0,"label":"โต๊ะลงทะเบียน + เช็คอิน QR","label_en":"Registration desk"},
  {"id":"e8d3fbb3-ed96-5a9a-aba3-c90a83433ce4","type":"gift","x":33,"y":4.5,"w":1.8,"h":0.8,"rot":0,"label":"โต๊ะรับซอง/ของขวัญ","label_en":"Gifts & envelopes"},
  {"id":"bd4fb192-3305-5ad3-b3ed-1df229c8fbec","type":"sign","x":22,"y":3,"w":1.2,"h":0.4,"rot":0,"label":"ป้ายต้อนรับ + QR หาโต๊ะ","label_en":"Welcome sign"},
  {"id":"3c9132a7-29ef-5bb8-828f-ae7573f83fc4","type":"photo-booth","x":37.5,"y":11.2,"w":3,"h":2,"rot":0,"label":"โฟโต้บูธ (หน้าผนังป้ายไฟ)","label_en":"Photo booth"},
  {"id":"5610269d-8daf-56ae-9da5-d308ddf6bbf5","type":"dessert","x":13.2,"y":31,"w":2.4,"h":0.8,"rot":0,"label":"ซุ้มของหวาน/ไอศกรีม (ข้างบาร์)","label_en":"Desserts & ice cream"},
  {"id":"449b36e6-5699-58f2-84c7-0203245905e0","type":"table","x":28.4,"y":28.6,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":1,"seats":10,"stoves":3},
  {"id":"976b97c0-56d8-5479-9ffd-80f0c230d58d","type":"table","x":28.4,"y":32,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":2,"seats":10,"stoves":3},
  {"id":"74966d4a-bfa8-5d3a-a367-682f73cd398f","type":"table","x":28.4,"y":35.4,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":3,"seats":10,"stoves":3},
  {"id":"6f0c4770-768e-515e-913b-0ec477695124","type":"table","x":28.4,"y":38.8,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":4,"seats":10,"stoves":3},
  {"id":"fdb8a6ac-5222-52eb-beba-219b1f6041f9","type":"table","x":33.6,"y":28.6,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":5,"seats":10,"stoves":3},
  {"id":"604b395a-1c25-5b6a-bff1-1c20335c1355","type":"table","x":33.6,"y":32,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":6,"seats":10,"stoves":3},
  {"id":"18eef402-051f-585a-8434-3017786dac3b","type":"table","x":33.6,"y":35.4,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":7,"seats":10,"stoves":3},
  {"id":"3a633a62-4f00-5aa2-98d9-4fc4f5c41979","type":"table","x":33.6,"y":38.8,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":8,"seats":10,"stoves":3},
  {"id":"27dd3c18-97f8-512d-817b-a076abb2fa37","type":"table","x":38.8,"y":28.6,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":9,"seats":10,"stoves":3},
  {"id":"ad4a2416-d11d-55d7-a72b-646aca557143","type":"table","x":38.8,"y":32,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":10,"seats":10,"stoves":3},
  {"id":"d931efa2-6792-5013-a302-2045428dedfc","type":"table","x":38.8,"y":35.4,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":11,"seats":10,"stoves":3},
  {"id":"7824dd6d-acb3-53d6-8321-b2682f168aed","type":"table","x":38.8,"y":38.8,"w":2.4,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"A","num":12,"seats":10,"stoves":3},
  {"id":"7fd91b44-021c-515e-835b-b53b11b7ac20","type":"table","x":14.2,"y":18.2,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":1,"seats":8,"stoves":2},
  {"id":"42350f1a-e7bc-52c6-aefb-8ded3bc4a1eb","type":"table","x":14.2,"y":21.6,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":2,"seats":8,"stoves":2},
  {"id":"626b52a3-ffb4-595c-92f0-93c253254524","type":"table","x":14.2,"y":25,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":3,"seats":8,"stoves":2},
  {"id":"1070700d-b5cd-59b3-aea2-3fbbed182416","type":"table","x":14.2,"y":28.4,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":4,"seats":8,"stoves":2},
  {"id":"13c1fe22-ad4c-5dac-ba82-21cdc7b5a8dc","type":"table","x":17.8,"y":18.2,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":5,"seats":8,"stoves":2},
  {"id":"d67b63d5-26c0-5608-9187-f1f3e374f46c","type":"table","x":17.8,"y":21.6,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":6,"seats":8,"stoves":2},
  {"id":"33f9e7f9-7753-5144-89f8-7f907e346cde","type":"table","x":17.8,"y":25,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":7,"seats":8,"stoves":2},
  {"id":"d630979d-8de8-5a99-b027-058b06767d14","type":"table","x":17.8,"y":28.4,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":8,"seats":8,"stoves":2},
  {"id":"258795af-bd4f-5a48-afe7-2a3c6cd3c9df","type":"table","x":21.4,"y":18.2,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":9,"seats":8,"stoves":2},
  {"id":"afc61911-9a97-556b-b20a-078b257fcadf","type":"table","x":21.4,"y":21.6,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":10,"seats":8,"stoves":2},
  {"id":"7414a2b6-8c75-589a-aca3-e8afac7e0f8b","type":"table","x":21.4,"y":25,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":11,"seats":8,"stoves":2},
  {"id":"87498240-79b1-5f5d-a69c-309b426a97da","type":"table","x":21.4,"y":28.4,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"B","num":12,"seats":8,"stoves":2},
  {"id":"3149d0de-6244-5513-893d-91658a003ea5","type":"table","x":4.6,"y":35.2,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":1,"seats":8,"stoves":2},
  {"id":"3e60c66e-7c7c-557f-b855-d1c2ff9b6f97","type":"table","x":4.6,"y":38.6,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":2,"seats":8,"stoves":2},
  {"id":"c9b9bdad-32a4-5985-a7e7-06b93a5feed8","type":"table","x":4.6,"y":42,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":3,"seats":8,"stoves":2},
  {"id":"0c1c11b9-6c1c-5806-949c-9116a48e99dd","type":"table","x":4.6,"y":45.4,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":4,"seats":8,"stoves":2},
  {"id":"2868119f-8531-5719-bce3-14cb6b4a29b5","type":"table","x":4.6,"y":48.8,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":5,"seats":8,"stoves":2},
  {"id":"cc7e1e4e-80ce-5266-8124-64892eca2c8b","type":"table","x":4.6,"y":52.2,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":6,"seats":8,"stoves":2},
  {"id":"999c6468-6ca2-5472-af43-e2dcef5bcc28","type":"table","x":8.4,"y":35.2,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":7,"seats":8,"stoves":2},
  {"id":"2ad6f7f2-c71e-50fb-8617-948501830472","type":"table","x":8.4,"y":38.6,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":8,"seats":8,"stoves":2},
  {"id":"20ed7fbe-383d-5cab-bce3-0ad4761b26d6","type":"table","x":8.4,"y":42,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":9,"seats":8,"stoves":2},
  {"id":"504de8db-31d8-56be-bce9-425cd08d6798","type":"table","x":8.4,"y":45.4,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":10,"seats":8,"stoves":2},
  {"id":"7651ab2c-e62d-5a8c-b797-2991b00e1cee","type":"table","x":8.4,"y":48.8,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":11,"seats":8,"stoves":2},
  {"id":"6e7a3d4c-2474-562e-af46-57c67b32087c","type":"table","x":8.4,"y":52.2,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":12,"seats":8,"stoves":2},
  {"id":"b257567f-aaf7-59ba-a0a2-808dd2c98d7a","type":"table","x":12.2,"y":35.2,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":13,"seats":8,"stoves":2},
  {"id":"832515a7-ba58-5fc0-9a0e-b75adb27b3bc","type":"table","x":12.2,"y":38.6,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":14,"seats":8,"stoves":2},
  {"id":"bfdedbd8-c104-5afb-92f7-5e3cb756bc33","type":"table","x":12.2,"y":42,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":15,"seats":8,"stoves":2},
  {"id":"4aaac136-9285-5af1-b143-ef8a3d171c09","type":"table","x":12.2,"y":45.4,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":16,"seats":8,"stoves":2},
  {"id":"cd4cd6e1-9c10-57ee-80b7-4976774af841","type":"table","x":12.2,"y":52.2,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":17,"seats":8,"stoves":2},
  {"id":"e439850d-c635-5975-907f-9f7d70675b7d","type":"table","x":16,"y":35.2,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":18,"seats":8,"stoves":2},
  {"id":"68aacf24-0c9d-5fc3-8e03-33e7e0fc2bd3","type":"table","x":16,"y":42,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":19,"seats":8,"stoves":2},
  {"id":"1c07d8ac-edb3-580b-b586-e032c2bd2195","type":"table","x":16,"y":45.4,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":20,"seats":8,"stoves":2},
  {"id":"56ae01fd-bb9c-5b5a-b009-d6b85206b986","type":"table","x":16,"y":48.8,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":21,"seats":8,"stoves":2},
  {"id":"5e9d93b6-f926-539a-962b-99cc488ea933","type":"table","x":19.8,"y":35.2,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":22,"seats":8,"stoves":2},
  {"id":"d67a15ba-44aa-5d40-80d4-b2399f2b6004","type":"table","x":19.8,"y":38.6,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":23,"seats":8,"stoves":2},
  {"id":"baff8f41-1f48-5e7c-9251-4ea56e03593a","type":"table","x":19.8,"y":42,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":24,"seats":8,"stoves":2},
  {"id":"33fd7760-3e71-57ec-8a4a-826c103b5aee","type":"table","x":31,"y":47.4,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":25,"seats":8,"stoves":2},
  {"id":"f8cf2493-1626-5963-b35a-5a4c335f3627","type":"table","x":35,"y":43.8,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":26,"seats":8,"stoves":2},
  {"id":"c1f74078-6f30-50d2-916d-bd7a9a519357","type":"table","x":35,"y":51,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":27,"seats":8,"stoves":2},
  {"id":"011eb460-b5c3-53b4-ab73-59116f92b1df","type":"table","x":39,"y":43.8,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":28,"seats":8,"stoves":2},
  {"id":"64de702a-8a08-5ae5-99ea-f7196f9c229d","type":"table","x":39,"y":47.4,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":29,"seats":8,"stoves":2},
  {"id":"f5b51a4d-76b4-594f-b418-f33f96c02439","type":"table","x":39,"y":51,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":30,"seats":8,"stoves":2},
  {"id":"cf1d69cf-5e7d-50b4-ad45-871b7570964e","type":"table","x":43.5,"y":49,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":31,"seats":8,"stoves":2},
  {"id":"add4b13b-f521-526e-b816-b2cfd2a97768","type":"table","x":43.5,"y":52.4,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":32,"seats":8,"stoves":2},
  {"id":"8c7b6c38-5593-5641-857e-19adf182fdf8","type":"table","x":47.4,"y":49,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":33,"seats":8,"stoves":2},
  {"id":"477c1908-a8ea-53dd-8c15-0c7957333bad","type":"table","x":47.4,"y":52.4,"w":1.6,"h":1.4,"rot":0,"shape":"rect","role":"guest","prefix":"C","num":34,"seats":8,"stoves":2}
]}
$seed$::jsonb),
  true
)
on conflict (id) do nothing;

-- =========================================================================
-- 14.5) บันทึกซองช่วยงาน (06/12/2569 บอสขอเพิ่ม: "อยากให้มีบันทึกซอง")
--   เงินในซองเป็นของบ่าวสาว ไม่ใช่รายได้ของร้าน — ไม่เชื่อมระบบขาย/ปิดยอด NEWCUTE/บัญชีใดๆ
--   ตาราง 4 ตารางนี้ไม่มีใครอ่านหรือเขียนตรงได้ (ไม่ให้สิทธิ์ anon / authenticated / service_role) — ผ่านฟังก์ชัน seat_env_* เท่านั้น
--   ใครเห็นอะไร: ผู้จัดการ (seating_manage) + แอดมิน = ทุกอย่าง / พนักงาน (seating) = บันทึกได้ เห็นซองที่ตัวเองบันทึก + จำนวนซองรวม
--     (ผู้จัดการเปิด "ให้พนักงานเห็นยอดทั้งหมด" เป็นรายงานได้ — ค่าเริ่มต้นปิด)
--   หน้าแขก (seat_pub_*) ไม่แตะตารางซองเลย ; ลบข้อมูลส่วนตัวหลังงาน = ชื่อผู้ให้/หมายเหตุ/พยาน/เหตุผล หาย ยอดเงินยังอยู่
--   เลขซองรันต่อเนื่องต่องาน ออกโดยฐานข้อมูล (สองโต๊ะรับซองพร้อมกันไม่ได้เลขซ้ำ) ; กดซ้ำด้วย client_id เดิม = ซองเดิม เลขเดิม
-- =========================================================================

-- ----- สมุดซองของงาน (1 แถวต่องาน: เลขซองล่าสุด + ตั้งค่า) — สร้างเองตอนบันทึกซองแรกหรือตั้งค่าครั้งแรก -----
create table if not exists public.seat_env_books (
  event_id uuid primary key references public.seat_events (id) on delete cascade,
  last_no integer not null default 0 check (last_no between 0 and 99999),
  staff_see_all boolean not null default false,
  settings_at timestamptz,
  settings_by uuid,
  created_at timestamptz not null default now()
);

-- ----- ซอง 1 แถว = 1 ซอง (ไม่ลบจริง — ยกเลิกพร้อมเหตุผลแทน) -----
create table if not exists public.seat_envelopes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.seat_events (id) on delete cascade,
  client_id uuid not null unique,
  env_no integer not null check (env_no between 1 and 99999),
  party_id uuid references public.seat_parties (id) on delete set null,
  giver_name text not null check (char_length(giver_name) between 1 and 120),
  side text not null check (side in ('groom', 'bride', 'both')),
  amount numeric(12, 2) check (amount is null or (amount > 0 and amount <= 10000000)),
  method text not null default 'cash' check (method in ('cash', 'transfer', 'other')),
  note text check (note is null or char_length(note) <= 300),
  desk text check (desk is null or char_length(desk) <= 40),
  received_at timestamptz not null default now(),
  recorded_by uuid not null,
  void_at timestamptz,
  void_by uuid,
  void_reason text check (void_reason is null or char_length(void_reason) <= 300),
  edit_count integer not null default 0 check (edit_count between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint seat_envelopes_void_ck check ((void_at is null) = (void_reason is null)),
  constraint seat_envelopes_no_uq unique (event_id, env_no)
);
create index if not exists idx_seat_envelopes_changes on public.seat_envelopes (event_id, updated_at);
create index if not exists idx_seat_envelopes_party on public.seat_envelopes (party_id) where party_id is not null;

-- ----- นับเงินปิดยอด (เพิ่มอย่างเดียว — นับใหม่ = แถวใหม่ ; แถวล่าสุด = ผลที่ใช้) -----
create table if not exists public.seat_env_counts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.seat_events (id) on delete cascade,
  client_id uuid not null unique,
  mode text not null check (mode in ('sides', 'total')),
  counted_groom numeric(12, 2) check (counted_groom is null or counted_groom between 0 and 100000000),
  counted_bride numeric(12, 2) check (counted_bride is null or counted_bride between 0 and 100000000),
  counted_both numeric(12, 2) check (counted_both is null or counted_both between 0 and 100000000),
  counted_total numeric(12, 2) not null check (counted_total between 0 and 100000000),
  recorded jsonb not null check (jsonb_typeof(recorded) = 'object'),
  recorded_total numeric(12, 2) not null,
  diff_total numeric(12, 2) not null,
  witnesses text check (witnesses is null or char_length(witnesses) <= 200),
  note text check (note is null or char_length(note) <= 500),
  counted_by uuid not null,
  created_at timestamptz not null default now(),
  constraint seat_env_counts_mode_ck check (
    (mode = 'total' and counted_groom is null and counted_bride is null and counted_both is null)
    or (mode = 'sides' and num_nonnulls(counted_groom, counted_bride, counted_both) >= 1))
);
create index if not exists idx_seat_env_counts_event on public.seat_env_counts (event_id, created_at desc);

-- ----- ประวัติของซอง (ใคร/เมื่อไร/ค่าเดิม→ค่าใหม่) — แยกจาก seat_logs เพราะ seat_logs พนักงานทุกคนอ่านได้ -----
create table if not exists public.seat_env_logs (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.seat_events (id) on delete cascade,
  envelope_id uuid,
  action text not null check (action in ('record', 'update', 'void', 'unvoid', 'settings', 'count', 'purge')),
  detail jsonb not null default '{}'::jsonb,
  actor uuid,
  actor_name text,
  created_at timestamptz not null default now()
);
create index if not exists idx_seat_env_logs_event on public.seat_env_logs (event_id, id desc);

drop trigger if exists seat_envelopes_touch on public.seat_envelopes;
create trigger seat_envelopes_touch before update on public.seat_envelopes
  for each row execute function public.seat_touch();

-- RLS เปิด + ไม่มีนโยบาย + ไม่ให้สิทธิ์ใครเลย (ตั้งใจ — อย่า "แก้" ด้วยการ grant select ให้ authenticated/service_role)
do $$
declare
  t text;
begin
  foreach t in array array['seat_env_books', 'seat_envelopes', 'seat_env_counts', 'seat_env_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', t);
  end loop;
end
$$;
revoke all on sequence public.seat_env_logs_id_seq from public, anon, authenticated, service_role;

-- ----- ตัวช่วย -----

-- จำนวนเงินจาก JSON: ตัวเลข หรือข้อความตัวเลข (ไม่มีจุลภาค — หน้าจอแปลงด้วย parseMoneyInput ก่อนส่ง) ; ว่าง/null = null
create or replace function public.seat_json_money(p_value jsonb, p_label text, p_max numeric)
returns numeric
language plpgsql
immutable
set search_path = public
as $$
declare
  v_text text;
  v numeric;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_value) = 'number' then
    v := (p_value #>> '{}')::numeric;
  elsif jsonb_typeof(p_value) = 'string' then
    v_text := public.product_clean_text(p_value #>> '{}');
    if v_text = '' then
      return null;
    end if;
    if v_text !~ '^-?[0-9]{1,12}(\.[0-9]{1,6})?$' then
      raise exception '%ไม่ถูกต้อง', p_label;
    end if;
    v := v_text::numeric;
  else
    raise exception '%ไม่ถูกต้อง', p_label;
  end if;
  if v < 0 then
    raise exception '%ต้องไม่ติดลบ', p_label;
  end if;
  if v <> round(v, 2) then
    raise exception '%ใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง', p_label;
  end if;
  if v > p_max then
    raise exception '%ต้องไม่เกิน % บาท', p_label, to_char(p_max, 'FM999,999,999');
  end if;
  return v;
end;
$$;

-- ผู้ใช้คนนี้เห็นซองของงานนี้แบบไหน: manager (ทุกอย่าง) / all (พนักงาน — ผู้จัดการเปิดให้เห็นทั้งหมด) / own (เฉพาะที่ตัวเองบันทึก)
create or replace function public.seat_env_view(p_event_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
           when public.seat_manager() then 'manager'
           when coalesce((select b.staff_see_all from public.seat_env_books as b where b.event_id = p_event_id), false) then 'all'
           else 'own'
         end
$$;

create or replace function public.seat_env_json(r public.seat_envelopes, p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  -- client_id ส่งให้เฉพาะคนที่บันทึกซองนั้น (หน้าจอใช้จับคู่ซองที่ตัวเองกดค้างไว้) — คนอื่นได้ไปจะเอาไปเรียกซ้ำอ่านซองหลังถูกปิดสิทธิ์ได้
  select jsonb_build_object(
           'id', r.id, 'event_id', r.event_id, 'client_id', case when r.recorded_by = p_uid then r.client_id end,
           'no', r.env_no, 'party_id', r.party_id,
           'giver_name', r.giver_name, 'side', r.side, 'amount', r.amount, 'method', r.method, 'note', r.note,
           'desk', r.desk, 'received_at', r.received_at)
         || jsonb_build_object(
           'recorded_by_name', public.pos_actor_name(r.recorded_by), 'mine', coalesce(r.recorded_by = p_uid, false),
           'voided', r.void_at is not null, 'void_at', r.void_at, 'void_by_name', public.pos_actor_name(r.void_by),
           'void_reason', r.void_reason, 'edit_count', r.edit_count, 'created_at', r.created_at, 'updated_at', r.updated_at)
$$;

-- ยอดรวมของงาน: จำนวนซองเห็นได้ทุกคน / ยอดเงิน (sum/avg/cells.sum) = null เมื่อ p_sums = false
create or replace function public.seat_env_totals(p_event_id uuid, p_sums boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_last timestamptz;
  v jsonb;
begin
  select max(c.created_at) into v_last from public.seat_env_counts as c where c.event_id = p_event_id;
  select jsonb_build_object(
           'count', count(*) filter (where x.void_at is null),
           'void_count', count(*) filter (where x.void_at is not null),
           'no_amount', count(*) filter (where x.void_at is null and x.amount is null),
           'sum', case when p_sums then coalesce(sum(x.amount) filter (where x.void_at is null), 0) end,
           'avg', case when p_sums then round(avg(x.amount) filter (where x.void_at is null and x.amount is not null), 2) end,
           'after_count', case when v_last is null then 0
                               else count(*) filter (where x.void_at is null and x.received_at > v_last) end)
    into v
    from public.seat_envelopes as x
   where x.event_id = p_event_id;
  return v || jsonb_build_object(
    'last_count_at', v_last,
    'changed_after_count',
      case when v_last is null then 0
           else (select count(*) from public.seat_env_logs as l
                  where l.event_id = p_event_id and l.action in ('update', 'void', 'unvoid') and l.created_at > v_last) end,
    'cells',
      (select coalesce(jsonb_agg(jsonb_build_object(
                'side', s.side, 'method', m.method, 'count', coalesce(a.n, 0), 'no_amount', coalesce(a.na, 0),
                'sum', case when p_sums then coalesce(a.total, 0) end)
              order by s.ord, m.ord), '[]'::jsonb)
         from (values ('groom', 1), ('bride', 2), ('both', 3)) as s(side, ord)
        cross join (values ('cash', 1), ('transfer', 2), ('other', 3)) as m(method, ord)
         left join (select x.side, x.method, count(*) as n, count(*) filter (where x.amount is null) as na,
                           sum(x.amount) as total
                      from public.seat_envelopes as x
                     where x.event_id = p_event_id and x.void_at is null
                     group by x.side, x.method) as a on a.side = s.side and a.method = m.method));
end;
$$;

create or replace function public.seat_env_count_json(c public.seat_env_counts)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  -- client_id ส่งให้เฉพาะคนที่นับ (เหตุผลเดียวกับ seat_env_json)
  select jsonb_build_object(
           'id', c.id, 'event_id', c.event_id, 'client_id', case when c.counted_by = auth.uid() then c.client_id end,
           'mode', c.mode,
           'counted_groom', c.counted_groom, 'counted_bride', c.counted_bride, 'counted_both', c.counted_both,
           'counted_total', c.counted_total, 'recorded', c.recorded, 'recorded_total', c.recorded_total,
           'diff_total', c.diff_total, 'witnesses', c.witnesses, 'note', c.note,
           'counted_by_name', public.pos_actor_name(c.counted_by), 'created_at', c.created_at)
$$;

create or replace function public.seat_env_log(p_event_id uuid, p_envelope_id uuid, p_action text, p_detail jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  -- เวลาจริงตอนเขียน (ไม่ใช่ now() = เวลาเริ่มรายการ) — เทียบกับเวลานับเงินปิดยอดได้ถูก แม้รายการเริ่มก่อนการนับ
  insert into public.seat_env_logs (event_id, envelope_id, action, detail, actor, actor_name, created_at)
  values (p_event_id, p_envelope_id, p_action, coalesce(p_detail, '{}'::jsonb), v_uid, public.pos_actor_name(v_uid),
          clock_timestamp());
end;
$$;

-- แก้/ยกเลิกซองได้ไหม: ผู้จัดการ = ได้เสมอ / พนักงาน = เฉพาะซองที่ตัวเองบันทึก และยังไม่มีการนับเงินปิดยอด
create or replace function public.seat_env_check_editor(r public.seat_envelopes, p_uid uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.seat_manager() then
    return;
  end if;
  if r.recorded_by is distinct from p_uid then
    raise exception 'แก้ไข/ยกเลิกได้เฉพาะซองที่คุณบันทึกเอง — ให้ผู้จัดการระบบผังงานแต่งแก้ให้' using errcode = '42501';
  end if;
  if exists (select 1 from public.seat_env_counts as c where c.event_id = r.event_id) then
    raise exception 'ปิดยอดซองแล้ว — แก้ไข/ยกเลิกได้เฉพาะผู้จัดการระบบผังงานแต่ง' using errcode = '42501';
  end if;
end;
$$;

-- ลบข้อมูลส่วนตัวของซอง (เรียกจาก seat_purge_event_personal เท่านั้น): ชื่อ → "ผู้ให้ซอง N", ตัดหมายเหตุ/พยาน/เหตุผล/ลิงก์แขก
--   ยอดเงิน ฝ่าย วิธีรับ เลขซอง และการนับเงินยังอยู่
create or replace function public.seat_env_purge(p_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
begin
  update public.seat_envelopes as x
     set giver_name = 'ผู้ให้ซอง ' || x.env_no, party_id = null, note = null,
         void_reason = case when x.void_reason is null then null else '(ลบข้อมูลส่วนตัวแล้ว)' end
   where x.event_id = p_event_id;
  get diagnostics v_n = row_count;
  update public.seat_env_counts as c set witnesses = null, note = null where c.event_id = p_event_id;
  update public.seat_env_logs as l
     set detail = (l.detail - 'giver_name' - 'note' - 'reason' - 'old_reason' - 'witnesses')
                  || case when jsonb_typeof(l.detail -> 'old') = 'object'
                          then jsonb_build_object('old', (l.detail -> 'old') - 'giver_name' - 'note') else '{}'::jsonb end
                  || case when jsonb_typeof(l.detail -> 'new') = 'object'
                          then jsonb_build_object('new', (l.detail -> 'new') - 'giver_name' - 'note') else '{}'::jsonb end
   where l.event_id = p_event_id;
  if v_n > 0 then
    perform public.seat_env_log(p_event_id, null, 'purge', jsonb_build_object('envelopes', v_n));
  end if;
  return v_n;
end;
$$;

-- ----- ฟังก์ชันของหน้าจอ (ผู้ใช้ที่ล็อกอิน + สิทธิ์ผังงานแต่ง) -----

-- อ่านสมุดซอง: p_since = null → ทั้งหมด / มีค่า → เฉพาะซองที่เปลี่ยนหลังเวลานั้น (หน้าจอส่ง server_now ครั้งก่อน − 2 วินาที)
create or replace function public.seat_env_get(p_event_id uuid, p_since timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  b public.seat_env_books;
  v_view text;
begin
  v_uid := public.seat_require(false);
  select x.* into e from public.seat_events as x where x.id = p_event_id;
  if not found then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  select x.* into b from public.seat_env_books as x where x.event_id = e.id;
  v_view := public.seat_env_view(e.id);
  return jsonb_build_object(
    'event_id', e.id,
    'view', v_view,
    'settings', jsonb_build_object('staff_see_all', coalesce(b.staff_see_all, false), 'settings_at', b.settings_at,
                                   'settings_by_name', public.pos_actor_name(b.settings_by)),
    'last_no', coalesce(b.last_no, 0),
    'full', p_since is null,
    'envelopes', (select coalesce(jsonb_agg(public.seat_env_json(x, v_uid) order by x.env_no desc), '[]'::jsonb)
                    from public.seat_envelopes as x
                   where x.event_id = e.id
                     and (v_view <> 'own' or x.recorded_by = v_uid)
                     and (p_since is null or x.updated_at > p_since)),
    'totals', public.seat_env_totals(e.id, v_view <> 'own'),
    'counts', case when v_view = 'own' then '[]'::jsonb
                   else (select coalesce(jsonb_agg(public.seat_env_count_json(c) order by c.created_at desc), '[]'::jsonb)
                           from public.seat_env_counts as c where c.event_id = e.id) end,
    'server_now', now());
end;
$$;

-- บันทึกซอง: client_id (บังคับ) + party_id? / giver_name (บังคับเมื่อไม่มี party_id) + side? amount? method? note? desk?
--   เลขซอง = ฐานข้อมูลออกให้ (สมุดซองล็อกแถว → สองเครื่องพร้อมกันได้เลขต่อกัน ไม่ซ้ำ ไม่ข้าม)
create or replace function public.seat_env_record(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  r public.seat_envelopes;
  pt public.seat_parties;
  v_client uuid;
  v_party uuid;
  v_name text;
  v_side text;
  v_amount numeric;
  v_method text;
  v_note text;
  v_desk text;
  v_no integer;
  v_key text;
  v_same jsonb;
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_client := public.seat_json_uuid(p -> 'client_id', 'รหัสคำขอ');
  if v_client is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  select x.* into r from public.seat_envelopes as x where x.client_id = v_client;
  if found then
    -- ซองของคนอื่น + ผู้เรียกเห็นเฉพาะของตัวเอง = ไม่คืนข้อมูล (กันเอา client_id เก่ามาอ่านซองหลังถูกปิดสิทธิ์)
    if r.event_id <> p_event_id
       or (r.recorded_by is distinct from v_uid and public.seat_env_view(r.event_id) = 'own') then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    return jsonb_build_object('envelope', public.seat_env_json(r, v_uid), 'already_saved', true, 'same_giver_nos', '[]'::jsonb,
                              'totals', public.seat_env_totals(r.event_id, public.seat_env_view(r.event_id) <> 'own'));
  end if;
  e := public.seat_event_for_write(p_event_id, true, false);
  if (select count(*) from public.seat_envelopes as x where x.event_id = e.id) >= 5000 then
    raise exception 'งานหนึ่งบันทึกซองได้ไม่เกิน 5,000 ซอง';
  end if;
  v_party := public.seat_json_uuid(p -> 'party_id', 'แขก');
  if v_party is not null then
    select x.* into pt from public.seat_parties as x where x.id = v_party and x.event_id = e.id;
    if not found then
      raise exception 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)';
    end if;
  end if;
  v_name := public.seat_json_text(p -> 'giver_name', 'ชื่อผู้ให้ซอง', case when v_party is null then 1 else 0 end, 120);
  if v_name is null then
    v_name := left(pt.name || coalesce(' (' || pt.nickname || ')', ''), 120);
  end if;
  v_side := coalesce(public.seat_json_enum(p -> 'side', 'ฝ่าย', array['groom', 'bride', 'both']), pt.side, 'both');
  v_amount := nullif(public.seat_json_money(p -> 'amount', 'ยอดเงิน', 10000000), 0);
  v_method := coalesce(public.seat_json_enum(p -> 'method', 'วิธีรับ', array['cash', 'transfer', 'other']), 'cash');
  v_note := public.seat_json_text(p -> 'note', 'หมายเหตุ', 0, 300);
  v_desk := public.seat_json_text(p -> 'desk', 'ชื่อจุดรับซอง', 0, 40);
  begin
    insert into public.seat_env_books as b (event_id, last_no) values (e.id, 1)
    on conflict (event_id) do update set last_no = b.last_no + 1
    returning b.last_no into v_no;
    -- received_at = เวลาจริงตอนบันทึก (หลังได้ล็อกงานแล้ว) — ซองที่รอล็อกอยู่ระหว่างนับเงินจะนับเป็น "หลังนับ" ได้ถูก
    insert into public.seat_envelopes as x (event_id, client_id, env_no, party_id, giver_name, side, amount, method, note,
                                             desk, received_at, recorded_by, updated_by)
    values (e.id, v_client, v_no, v_party, v_name, v_side, v_amount, v_method, v_note, v_desk, clock_timestamp(), v_uid, v_uid)
    returning x.* into r;
  exception when unique_violation then
    -- client_id เดิมจากอีกคำขอที่ commit ไปก่อน (เน็ตหลุดแล้วกดซ้ำ) — เลขที่เพิ่งจองถูกคืนพร้อม savepoint
    select x.* into r from public.seat_envelopes as x where x.client_id = v_client;
    if not found or r.event_id <> e.id then
      raise;
    end if;
    if r.recorded_by is distinct from v_uid and public.seat_env_view(r.event_id) = 'own' then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    return jsonb_build_object('envelope', public.seat_env_json(r, v_uid), 'already_saved', true, 'same_giver_nos', '[]'::jsonb,
                              'totals', public.seat_env_totals(e.id, public.seat_env_view(e.id) <> 'own'));
  end;
  perform public.seat_env_log(e.id, r.id, 'record',
                              jsonb_build_object('no', r.env_no, 'giver_name', r.giver_name, 'party_id', r.party_id,
                                                 'side', r.side, 'amount', r.amount, 'method', r.method, 'desk', r.desk,
                                                 'note', r.note));
  v_key := public.seat_norm(public.seat_clean(r.giver_name));
  select coalesce(jsonb_agg(x.env_no order by x.env_no), '[]'::jsonb) into v_same
    from public.seat_envelopes as x
   where x.event_id = e.id and x.id <> r.id and x.void_at is null
     and ((r.party_id is not null and x.party_id = r.party_id)
          or (v_key <> '' and public.seat_norm(public.seat_clean(x.giver_name)) = v_key));
  return jsonb_build_object('envelope', public.seat_env_json(r, v_uid), 'already_saved', false, 'same_giver_nos', v_same,
                            'totals', public.seat_env_totals(e.id, public.seat_env_view(e.id) <> 'own'));
end;
$$;

-- แก้ซอง: id + updated_at (กันเขียนทับ) + คีย์ที่ส่งมา: party_id, giver_name, side, amount, method, note, reason
--   หลังมีการนับเงินปิดยอด: แก้ amount/method/side ต้องมีเหตุผล (และพนักงานแก้ไม่ได้แล้ว — seat_env_check_editor)
create or replace function public.seat_env_update(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  r public.seat_envelopes;
  n public.seat_envelopes;
  pt public.seat_parties;
  v_id uuid;
  v_text text;
  v_old jsonb := '{}'::jsonb;
  v_new jsonb := '{}'::jsonb;
  v_reason text;
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_id := public.seat_json_uuid(p -> 'id', 'รหัสซอง');
  if v_id is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  select x.* into r from public.seat_envelopes as x where x.id = v_id for update;
  if not found then
    raise exception 'ไม่พบบันทึกซองนี้ (อาจถูกลบไปพร้อมงานแล้ว)';
  end if;
  perform public.seat_event_for_write(r.event_id, true, false);
  perform public.seat_env_check_editor(r, v_uid);
  if r.void_at is not null then
    raise exception 'ซองนี้ถูกยกเลิกแล้ว แก้ไขไม่ได้';
  end if;
  perform public.seat_check_version(r.updated_at, p ->> 'updated_at');
  n := r;
  if p ? 'party_id' then
    n.party_id := public.seat_json_uuid(p -> 'party_id', 'แขก');
    if n.party_id is not null then
      select x.* into pt from public.seat_parties as x where x.id = n.party_id and x.event_id = r.event_id;
      if not found then
        raise exception 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)';
      end if;
    end if;
  end if;
  if p ? 'giver_name' then
    n.giver_name := public.seat_json_text(p -> 'giver_name', 'ชื่อผู้ให้ซอง', 1, 120);
  elsif n.party_id is not null and n.party_id is distinct from r.party_id then
    n.giver_name := left(pt.name || coalesce(' (' || pt.nickname || ')', ''), 120);
  end if;
  if p ? 'side' then
    v_text := public.seat_json_enum(p -> 'side', 'ฝ่าย', array['groom', 'bride', 'both']);
    if v_text is null then
      raise exception 'ฝ่ายไม่ถูกต้อง';
    end if;
    n.side := v_text;
  end if;
  if p ? 'method' then
    v_text := public.seat_json_enum(p -> 'method', 'วิธีรับ', array['cash', 'transfer', 'other']);
    if v_text is null then
      raise exception 'วิธีรับไม่ถูกต้อง';
    end if;
    n.method := v_text;
  end if;
  if p ? 'amount' then
    n.amount := nullif(public.seat_json_money(p -> 'amount', 'ยอดเงิน', 10000000), 0);
  end if;
  if p ? 'note' then
    n.note := public.seat_json_text(p -> 'note', 'หมายเหตุ', 0, 300);
  end if;
  if n.party_id is distinct from r.party_id then
    v_old := v_old || jsonb_build_object('party_id', r.party_id);
    v_new := v_new || jsonb_build_object('party_id', n.party_id);
  end if;
  if n.giver_name is distinct from r.giver_name then
    v_old := v_old || jsonb_build_object('giver_name', r.giver_name);
    v_new := v_new || jsonb_build_object('giver_name', n.giver_name);
  end if;
  if n.side is distinct from r.side then
    v_old := v_old || jsonb_build_object('side', r.side);
    v_new := v_new || jsonb_build_object('side', n.side);
  end if;
  if n.amount is distinct from r.amount then
    v_old := v_old || jsonb_build_object('amount', r.amount);
    v_new := v_new || jsonb_build_object('amount', n.amount);
  end if;
  if n.method is distinct from r.method then
    v_old := v_old || jsonb_build_object('method', r.method);
    v_new := v_new || jsonb_build_object('method', n.method);
  end if;
  if n.note is distinct from r.note then
    v_old := v_old || jsonb_build_object('note', r.note);
    v_new := v_new || jsonb_build_object('note', n.note);
  end if;
  if v_new = '{}'::jsonb then
    return jsonb_build_object('envelope', public.seat_env_json(r, v_uid), 'changed', false,
                              'totals', public.seat_env_totals(r.event_id, public.seat_env_view(r.event_id) <> 'own'));
  end if;
  if (v_new ?| array['amount', 'method', 'side'])
     and exists (select 1 from public.seat_env_counts as c where c.event_id = r.event_id) then
    v_reason := public.seat_reason(p ->> 'reason', 'เหตุผลที่แก้ยอดหลังปิดยอด');
  else
    v_reason := public.seat_json_text(p -> 'reason', 'เหตุผล', 0, 300);
  end if;
  update public.seat_envelopes as x
     set party_id = n.party_id, giver_name = n.giver_name, side = n.side, amount = n.amount, method = n.method,
         note = n.note, edit_count = x.edit_count + 1, updated_by = v_uid
   where x.id = r.id
  returning x.* into n;
  perform public.seat_env_log(n.event_id, n.id, 'update',
                              jsonb_build_object('no', n.env_no, 'old', v_old, 'new', v_new)
                              || case when v_reason is null then '{}'::jsonb else jsonb_build_object('reason', v_reason) end);
  return jsonb_build_object('envelope', public.seat_env_json(n, v_uid), 'changed', true,
                            'totals', public.seat_env_totals(n.event_id, public.seat_env_view(n.event_id) <> 'own'));
end;
$$;

-- ยกเลิกซอง (p_void = true: เจ้าของก่อนปิดยอด/ผู้จัดการ) / กู้คืน (p_void = false: ผู้จัดการเท่านั้น) — ต้องมีเหตุผลเสมอ
--   ทำซ้ำ (ยกเลิกแล้วกดยกเลิกอีก) = คืนสถานะเดิม already: true
create or replace function public.seat_env_set_void(p_id uuid, p_void boolean, p_reason text, p_updated_at text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  r public.seat_envelopes;
  v_reason text;
  v_old_reason text;
begin
  v_uid := public.seat_require(false);
  if p_void is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  if not p_void and not public.seat_manager() then
    raise exception 'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น' using errcode = '42501';
  end if;
  select x.* into r from public.seat_envelopes as x where x.id = p_id for update;
  if not found then
    raise exception 'ไม่พบบันทึกซองนี้ (อาจถูกลบไปพร้อมงานแล้ว)';
  end if;
  perform public.seat_event_for_write(r.event_id, true, false);
  if p_void then
    perform public.seat_env_check_editor(r, v_uid);
    v_reason := public.seat_reason(p_reason, 'เหตุผลที่ยกเลิกซอง');
    if r.void_at is not null then
      return jsonb_build_object('envelope', public.seat_env_json(r, v_uid), 'already', true,
                                'totals', public.seat_env_totals(r.event_id, public.seat_env_view(r.event_id) <> 'own'));
    end if;
    perform public.seat_check_version(r.updated_at, p_updated_at);
    update public.seat_envelopes as x
       set void_at = now(), void_by = v_uid, void_reason = v_reason, updated_by = v_uid
     where x.id = r.id
    returning x.* into r;
    perform public.seat_env_log(r.event_id, r.id, 'void',
                                jsonb_build_object('no', r.env_no, 'giver_name', r.giver_name, 'amount', r.amount,
                                                   'reason', v_reason));
  else
    v_reason := public.seat_reason(p_reason, 'เหตุผลที่กู้คืนซอง');
    if r.void_at is null then
      return jsonb_build_object('envelope', public.seat_env_json(r, v_uid), 'already', true,
                                'totals', public.seat_env_totals(r.event_id, public.seat_env_view(r.event_id) <> 'own'));
    end if;
    perform public.seat_check_version(r.updated_at, p_updated_at);
    v_old_reason := r.void_reason;
    update public.seat_envelopes as x
       set void_at = null, void_by = null, void_reason = null, updated_by = v_uid
     where x.id = r.id
    returning x.* into r;
    perform public.seat_env_log(r.event_id, r.id, 'unvoid',
                                jsonb_build_object('no', r.env_no, 'reason', v_reason, 'old_reason', v_old_reason));
  end if;
  return jsonb_build_object('envelope', public.seat_env_json(r, v_uid), 'already', false,
                            'totals', public.seat_env_totals(r.event_id, public.seat_env_view(r.event_id) <> 'own'));
end;
$$;

-- ตั้งค่าซองของงาน (ผู้จัดการ): { staff_see_all: bool } — ค่าเดียว บันทึกทับได้เลย (ไม่ต้องกันเขียนทับ)
create or replace function public.seat_env_save_settings(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  b public.seat_env_books;
  v_new boolean;
  v_old boolean;
begin
  v_uid := public.seat_require(true);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_new := public.seat_json_bool(p -> 'staff_see_all', 'การให้พนักงานเห็นยอดซอง');
  if v_new is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  e := public.seat_event_for_write(p_event_id, false, false);
  v_old := coalesce((select x.staff_see_all from public.seat_env_books as x where x.event_id = e.id), false);
  insert into public.seat_env_books as x (event_id, staff_see_all, settings_at, settings_by)
  values (e.id, v_new, now(), v_uid)
  on conflict (event_id) do update
     set staff_see_all = excluded.staff_see_all, settings_at = excluded.settings_at, settings_by = excluded.settings_by
  returning x.* into b;
  if v_old is distinct from v_new then
    perform public.seat_env_log(e.id, null, 'settings',
                                jsonb_build_object('old', jsonb_build_object('staff_see_all', v_old),
                                                   'new', jsonb_build_object('staff_see_all', v_new)));
  end if;
  return jsonb_build_object('staff_see_all', b.staff_see_all, 'settings_at', b.settings_at,
                            'settings_by_name', public.pos_actor_name(b.settings_by));
end;
$$;

-- นับเงินปิดยอด: { client_id, mode: 'sides' | 'total', counted_groom?, counted_bride?, counted_both? | counted_total, witnesses?, note? }
--   เทียบกับ "เงินสดในซอง" ที่บันทึกไว้ (ไม่รวมโอน/อื่นๆ/ซองที่ยกเลิก) — เก็บภาพยอดตอนนับไว้ใน recorded
create or replace function public.seat_env_save_count(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  c public.seat_env_counts;
  v_client uuid;
  v_mode text;
  v_g numeric;
  v_b numeric;
  v_o numeric;
  v_total numeric;
  v_rec jsonb;
  v_rec_total numeric;
  v_w text;
  v_note text;
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_client := public.seat_json_uuid(p -> 'client_id', 'รหัสคำขอ');
  if v_client is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  select x.* into c from public.seat_env_counts as x where x.client_id = v_client;
  if found then
    if c.event_id <> p_event_id then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    -- เรียกซ้ำก็ต้องผ่านสิทธิ์เห็นยอดเหมือนตอนนับ (ปิดสิทธิ์แล้วเอา client_id เก่ามาอ่านยอดล่าสุดไม่ได้)
    if public.seat_env_view(c.event_id) = 'own' then
      raise exception 'นับเงินปิดยอดได้เฉพาะผู้จัดการ หรือเมื่อผู้จัดการเปิดให้พนักงานเห็นยอดซองของงานนี้' using errcode = '42501';
    end if;
    return jsonb_build_object('count', public.seat_env_count_json(c), 'already_saved', true,
                              'totals', public.seat_env_totals(c.event_id, true));
  end if;
  -- ล็อกงานแบบผูกขาด: รอบันทึก/แก้/ยกเลิกซองที่กำลังทำอยู่ (ล็อกแบบแชร์) ให้เสร็จก่อน แล้วค่อยรวมยอด
  --   และระหว่างนับไม่มีซองใหม่แทรก → ยอด "ในระบบ" ตอนนับตรงกับซองที่ commit แล้วทั้งหมด
  e := public.seat_event_for_write(p_event_id, true, true);
  if public.seat_env_view(e.id) = 'own' then
    raise exception 'นับเงินปิดยอดได้เฉพาะผู้จัดการ หรือเมื่อผู้จัดการเปิดให้พนักงานเห็นยอดซองของงานนี้' using errcode = '42501';
  end if;
  if (select count(*) from public.seat_env_counts as x where x.event_id = e.id) >= 200 then
    raise exception 'บันทึกการนับเงินได้ไม่เกิน 200 ครั้งต่องาน';
  end if;
  v_mode := public.seat_json_enum(p -> 'mode', 'แบบการนับ', array['sides', 'total']);
  if v_mode is null then
    raise exception 'กรุณาเลือกแบบการนับ (แยกฝ่าย หรือ รวมกล่องเดียว)';
  end if;
  if v_mode = 'sides' then
    v_g := public.seat_json_money(p -> 'counted_groom', 'เงินที่นับได้ ฝ่ายเจ้าบ่าว ', 100000000);
    v_b := public.seat_json_money(p -> 'counted_bride', 'เงินที่นับได้ ฝ่ายเจ้าสาว ', 100000000);
    v_o := public.seat_json_money(p -> 'counted_both', 'เงินที่นับได้ ทั้งสองฝ่าย ', 100000000);
    if v_g is null and v_b is null and v_o is null then
      raise exception 'กรุณาใส่ยอดเงินที่นับได้อย่างน้อย 1 ฝ่าย';
    end if;
    v_total := coalesce(v_g, 0) + coalesce(v_b, 0) + coalesce(v_o, 0);
  else
    v_total := public.seat_json_money(p -> 'counted_total', 'เงินที่นับได้ทั้งหมด ', 100000000);
    if v_total is null then
      raise exception 'กรุณาใส่ยอดเงินที่นับได้';
    end if;
  end if;
  select jsonb_object_agg(s.side, jsonb_build_object('sum', coalesce(a.total, 0), 'count', a.n, 'no_amount', a.na))
    into v_rec
    from (values ('groom'), ('bride'), ('both'), ('total')) as s(side)
   cross join lateral (
     select sum(x.amount) as total, count(*) as n, count(*) filter (where x.amount is null) as na
       from public.seat_envelopes as x
      where x.event_id = e.id and x.void_at is null and x.method = 'cash' and (s.side = 'total' or x.side = s.side)
   ) as a;
  if v_mode = 'total' then
    v_rec_total := (v_rec -> 'total' ->> 'sum')::numeric;
  else
    v_rec_total := case when v_g is null then 0 else (v_rec -> 'groom' ->> 'sum')::numeric end
                 + case when v_b is null then 0 else (v_rec -> 'bride' ->> 'sum')::numeric end
                 + case when v_o is null then 0 else (v_rec -> 'both' ->> 'sum')::numeric end;
  end if;
  v_w := public.seat_json_text(p -> 'witnesses', 'ชื่อผู้นับเงิน/พยาน', 0, 200);
  v_note := public.seat_json_text(p -> 'note', 'หมายเหตุ', 0, 500);
  begin
    insert into public.seat_env_counts as x (event_id, client_id, mode, counted_groom, counted_bride, counted_both, counted_total,
                                              recorded, recorded_total, diff_total, witnesses, note, counted_by, created_at)
    values (e.id, v_client, v_mode, v_g, v_b, v_o, v_total, v_rec, v_rec_total, v_total - v_rec_total, v_w, v_note, v_uid,
            clock_timestamp())
    returning x.* into c;
  exception when unique_violation then
    select x.* into c from public.seat_env_counts as x where x.client_id = v_client;
    if not found or c.event_id <> e.id then
      raise;
    end if;
    return jsonb_build_object('count', public.seat_env_count_json(c), 'already_saved', true,
                              'totals', public.seat_env_totals(e.id, true));
  end;
  perform public.seat_env_log(e.id, null, 'count',
                              jsonb_build_object('count_id', c.id, 'mode', c.mode, 'counted_total', c.counted_total,
                                                 'recorded_total', c.recorded_total, 'diff_total', c.diff_total));
  return jsonb_build_object('count', public.seat_env_count_json(c), 'already_saved', false,
                            'totals', public.seat_env_totals(e.id, true));
end;
$$;

-- ประวัติซอง (ผู้จัดการ): ทั้งงาน หรือเฉพาะซองเดียว — ใหม่สุดก่อน สูงสุด 1000 แถว
create or replace function public.seat_env_history(p_event_id uuid, p_envelope_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seat_require(true);
  if not exists (select 1 from public.seat_events as x where x.id = p_event_id) then
    raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'envelope_id', l.envelope_id, 'action', l.action,
                                                 'detail', l.detail, 'actor_name', l.actor_name, 'created_at', l.created_at)
                              order by l.id desc), '[]'::jsonb)
      from (select y.* from public.seat_env_logs as y
             where y.event_id = p_event_id and (p_envelope_id is null or y.envelope_id = p_envelope_id)
             order by y.id desc
             limit 1000) as l);
end;
$$;

-- สิทธิ์เรียกฟังก์ชันของส่วนบันทึกซอง: ตัวช่วย = ไม่มีใครเรียกตรงได้ / หน้าจอ = ผู้ใช้ที่ล็อกอินเท่านั้น
--   (ไม่ให้ service_role — เซิร์ฟเวอร์ของหน้าแขกใช้คีย์นี้ จึงเรียกข้อมูลซองไม่ได้แม้เขียนโค้ดผิด)
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.seat_json_money(jsonb, text, numeric)',
    'public.seat_env_view(uuid)',
    'public.seat_env_json(public.seat_envelopes, uuid)',
    'public.seat_env_totals(uuid, boolean)',
    'public.seat_env_count_json(public.seat_env_counts)',
    'public.seat_env_log(uuid, uuid, text, jsonb)',
    'public.seat_env_check_editor(public.seat_envelopes, uuid)',
    'public.seat_env_purge(uuid)'
  ]
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;

  foreach f in array array[
    'public.seat_env_get(uuid, timestamptz)',
    'public.seat_env_record(uuid, jsonb)',
    'public.seat_env_update(jsonb)',
    'public.seat_env_set_void(uuid, boolean, text, text)',
    'public.seat_env_save_settings(uuid, jsonb)',
    'public.seat_env_save_count(uuid, jsonb)',
    'public.seat_env_history(uuid, uuid)'
  ]
  loop
    execute format('revoke all on function %s from public, anon, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$$;

-- =========================================================================
-- 15) สิทธิ์เรียกฟังก์ชัน (Supabase เลิกให้สิทธิ์ฟังก์ชันใหม่อัตโนมัติ — ระบุให้ชัดทุกตัว)
--     ตัวช่วย = ไม่มีใครเรียกตรงได้ / ฟังก์ชันของหน้าจอ = ผู้ใช้ที่ล็อกอิน (ตรวจสิทธิ์ข้างใน) /
--     หน้าแขก = service_role เท่านั้น (เซิร์ฟเวอร์ของแอป) — anon เรียกฟังก์ชัน seat_ ไม่ได้เลย
-- =========================================================================
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.seat_new_key()',
    'public.seat_touch()',
    'public.seat_events_touch()',
    'public.seat_parties_words()',
    'public.seat_require(boolean)',
    'public.seat_settings_row()',
    'public.seat_log(uuid, uuid, text, jsonb)',
    'public.seat_json_text(jsonb, text, integer, integer)',
    'public.seat_json_int(jsonb, text, integer, integer)',
    'public.seat_json_bool(jsonb, text)',
    'public.seat_json_date(jsonb, text)',
    'public.seat_json_time(jsonb, text)',
    'public.seat_json_uuid(jsonb, text)',
    'public.seat_json_enum(jsonb, text, text[])',
    'public.seat_json_url(jsonb, text, integer)',
    'public.seat_json_phone(jsonb, text)',
    'public.seat_reason(text, text)',
    'public.seat_check_version(timestamptz, text)',
    'public.seat_clean(text)',
    'public.seat_norm(text)',
    'public.seat_search_words(text, text, text)',
    'public.seat_query_key(text)',
    'public.seat_item_types()',
    'public.seat_item_hidden_types()',
    'public.seat_layout_num(jsonb, text, text, numeric, numeric, boolean)',
    'public.seat_layout_int(jsonb, text, text, integer, integer, boolean)',
    'public.seat_layout_text(jsonb, text, text, integer)',
    'public.seat_layout_bool(jsonb, text, text)',
    'public.seat_check_layout(jsonb)',
    'public.seat_empty_layout(numeric, numeric)',
    'public.seat_layout_tables(jsonb)',
    'public.seat_party_need(public.seat_parties, boolean)',
    'public.seat_party_size(public.seat_parties)',
    'public.seat_table_fill(uuid)',
    'public.seat_event_for_write(uuid, boolean, boolean)',
    'public.seat_check_table(jsonb, text)',
    'public.seat_hhmm(time)',
    'public.seat_settings_json()',
    'public.seat_venue_json(public.seat_venues, boolean)',
    'public.seat_pub_state(public.seat_events)',
    'public.seat_event_json(public.seat_events)',
    'public.seat_group_json(public.seat_groups)',
    'public.seat_party_json(public.seat_parties)',
    'public.seat_parties_json(uuid[])',
    'public.seat_pub_items(jsonb)',
    'public.seat_pub_table_json(public.seat_events, text)',
    'public.seat_short_name(text, text)',
    'public.seat_pub_tablemates(uuid, text, uuid)',
    'public.seat_pub_match_json(public.seat_events, public.seat_parties)',
    'public.seat_pub_party_json(public.seat_events, public.seat_parties)',
    'public.seat_pub_find_event(text)',
    'public.seat_pub_shop_json()',
    'public.seat_read_schedule(jsonb)',
    'public.seat_replace_layout(public.seat_events, jsonb, integer, boolean, text, jsonb)',
    'public.seat_read_party(jsonb, public.seat_parties, public.seat_events, boolean)',
    'public.seat_phone_digits(text)'
  ]
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;

  foreach f in array array[
    'public.seat_get_settings()',
    'public.seat_save_settings(jsonb)',
    'public.seat_badges()',
    'public.seat_list_venues(boolean)',
    'public.seat_get_venue(uuid)',
    'public.seat_save_venue(jsonb)',
    'public.seat_set_venue_archived(uuid, boolean)',
    'public.seat_delete_venue(uuid, text)',
    'public.seat_list_events(boolean)',
    'public.seat_get_event(uuid)',
    'public.seat_event_changes(uuid, timestamptz)',
    'public.seat_create_event(jsonb)',
    'public.seat_update_event(jsonb)',
    'public.seat_set_event_status(uuid, text, text)',
    'public.seat_set_event_archived(uuid, boolean)',
    'public.seat_delete_event(uuid, text)',
    'public.seat_rotate_event_slug(uuid, text)',
    'public.seat_purge_event_personal(uuid, text)',
    'public.seat_save_layout(uuid, jsonb, integer, boolean)',
    'public.seat_apply_venue(uuid, uuid, integer, boolean)',
    'public.seat_save_venue_from_event(uuid, text, uuid, text)',
    'public.seat_save_group(jsonb)',
    'public.seat_delete_group(uuid)',
    'public.seat_save_party(jsonb)',
    'public.seat_delete_parties(uuid, uuid[], text)',
    'public.seat_bulk_update_parties(uuid, uuid[], jsonb)',
    'public.seat_import_parties(uuid, jsonb, uuid, boolean)',
    'public.seat_assign(uuid, jsonb, boolean)',
    'public.seat_checkin(uuid, uuid, integer, integer, text, boolean)',
    'public.seat_undo_checkin(uuid, uuid, text)',
    'public.seat_walkin(uuid, jsonb)',
    'public.seat_rotate_party_token(uuid)'
  ]
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;

  foreach f in array array[
    'public.seat_pub_event(text)',
    'public.seat_pub_search(text, text)',
    'public.seat_pub_party(text, text)',
    'public.seat_pub_rsvp(text, text, jsonb)',
    'public.seat_pub_rsvp_open(text, jsonb)'
  ]
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end
$$;

-- =========================================================================
-- 16) ให้ API (PostgREST) โหลดโครงสร้างใหม่ทันที
-- =========================================================================
notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้) — ทุกแถวต้องเป็น "ถูกต้อง"
-- =========================================================================
--
-- (ไม่บังคับ) ให้สิทธิ์ผังงานแต่งแก่ผู้ใช้ (ปกติใช้หน้า "ผู้ใช้งาน" ในแอป):
-- update public.user_profiles
--    set permissions = coalesce(permissions, '{}'::jsonb) || '{"seating": true}'::jsonb
--  where id = '<uuid ผู้ใช้>';

select x.item as "รายการ", x.value as "ค่า"
  from (values
    (1, 'ตาราง seat_* ครบ 11 ตาราง (รวมบันทึกซอง 4 ตาราง)',
        (select case when count(*) = 11 then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from unnest(array['seat_settings', 'seat_venues', 'seat_events', 'seat_groups', 'seat_parties', 'seat_logs',
                             'seat_imports', 'seat_env_books', 'seat_envelopes', 'seat_env_counts', 'seat_env_logs']) as t(name)
          where to_regclass('public.' || t.name) is not null)),
    (2, 'ทุกตาราง seat_* เปิด RLS (11 ตาราง)',
        (select case when count(*) = 11 and count(*) filter (where not c.relrowsecurity) = 0 then 'ถูกต้อง'
                     else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_class as c
          where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'seat\_%')),
    (3, 'นโยบายอ่านตาราง 7 ข้อ (ตารางซองไม่มีนโยบาย — ตั้งใจ อ่านผ่านฟังก์ชันเท่านั้น) + นโยบายถังไฟล์ 4 ข้อ',
        (select case when (select count(*) from pg_policies as p
                            where p.schemaname = 'public' and p.tablename like 'seat\_%') = 7
                      and (select count(*) from pg_policies as p
                            where p.schemaname = 'storage' and p.policyname like 'seating\_public\_objects\_%') = 4
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end)),
    (4, 'ฟังก์ชันของหน้าจอ 32 ตัว + บันทึกซอง 7 ตัว + หน้าแขก 5 ตัว ครบ',
        (select case when count(*) = 44 then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace
            and p.proname in ('seat_get_settings', 'seat_save_settings', 'seat_badges', 'seat_list_venues', 'seat_get_venue',
                              'seat_save_venue', 'seat_set_venue_archived', 'seat_delete_venue', 'seat_list_events',
                              'seat_get_event', 'seat_event_changes', 'seat_create_event', 'seat_update_event',
                              'seat_set_event_status', 'seat_set_event_archived', 'seat_delete_event',
                              'seat_rotate_event_slug', 'seat_purge_event_personal', 'seat_save_layout', 'seat_apply_venue',
                              'seat_save_venue_from_event', 'seat_save_group', 'seat_delete_group', 'seat_save_party',
                              'seat_delete_parties', 'seat_bulk_update_parties', 'seat_import_parties', 'seat_assign',
                              'seat_checkin', 'seat_undo_checkin', 'seat_walkin', 'seat_rotate_party_token',
                              'seat_env_get', 'seat_env_record', 'seat_env_update', 'seat_env_set_void',
                              'seat_env_save_settings', 'seat_env_save_count', 'seat_env_history',
                              'seat_pub_event', 'seat_pub_search', 'seat_pub_party', 'seat_pub_rsvp', 'seat_pub_rsvp_open'))),
    (5, 'ผู้ใช้ที่ล็อกอินเรียกได้เฉพาะฟังก์ชันของหน้าจอ (ตัวช่วย/หน้าแขกเรียกตรงไม่ได้)',
        (select case when count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                             <> (p.proname in ('seat_staff', 'seat_manager', 'seat_get_settings',
                                                  'seat_save_settings', 'seat_badges', 'seat_list_venues', 'seat_get_venue',
                                                  'seat_save_venue', 'seat_set_venue_archived', 'seat_delete_venue',
                                                  'seat_list_events', 'seat_get_event', 'seat_event_changes',
                                                  'seat_create_event', 'seat_update_event', 'seat_set_event_status',
                                                  'seat_set_event_archived', 'seat_delete_event', 'seat_rotate_event_slug',
                                                  'seat_purge_event_personal', 'seat_save_layout', 'seat_apply_venue',
                                                  'seat_save_venue_from_event', 'seat_save_group', 'seat_delete_group',
                                                  'seat_save_party', 'seat_delete_parties', 'seat_bulk_update_parties',
                                                  'seat_import_parties', 'seat_assign', 'seat_checkin', 'seat_undo_checkin',
                                                  'seat_walkin', 'seat_rotate_party_token',
                                                  'seat_env_get', 'seat_env_record', 'seat_env_update', 'seat_env_set_void',
                                                  'seat_env_save_settings', 'seat_env_save_count', 'seat_env_history'))) = 0
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%')),
    (6, 'anon (ไม่ได้ล็อกอิน) เรียกฟังก์ชัน seat_ ไม่ได้เลย',
        (select case when count(*) = 0 then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%'
            and has_function_privilege('anon', p.oid, 'EXECUTE'))),
    (7, 'ฟังก์ชันหน้าแขก 5 ตัว เรียกได้เฉพาะเซิร์ฟเวอร์ของแอป (service_role)',
        (select case when count(*) = 5
                      and count(*) filter (where has_function_privilege('service_role', p.oid, 'EXECUTE')
                                             and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                             and not has_function_privilege('anon', p.oid, 'EXECUTE')) = 5
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_pub\_%'
            and p.proname in ('seat_pub_event', 'seat_pub_search', 'seat_pub_party', 'seat_pub_rsvp', 'seat_pub_rsvp_open'))),
    (8, 'ตาราง seat_* ที่ anon อ่านตรงได้ = ไม่มี',
        (select case when count(*) = 0 then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_class as c
          where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'seat\_%'
            and has_table_privilege('anon', c.oid, 'SELECT'))),
    (9, 'ถังไฟล์ seating-public (3 MB, JPG/PNG/WEBP)',
        (select case when count(*) = 1 then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from storage.buckets as b
          where b.id = 'seating-public' and b.public and b.file_size_limit = 3145728
            and b.allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'])),
    (10, 'ผังตั้งต้นในวันสุข อยุธยา (59 โต๊ะ — หรือบอสแก้ผังแล้ว)',
        (select case when count(*) = 1 then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from public.seat_venues as v
          where v.id = '0c6f1d2e-5a7b-4c3d-9e8f-a1b2c3d4e5f6' and v.is_seed
            and ((select count(*) from jsonb_array_elements(v.layout -> 'items') as i where i ->> 'type' = 'table') = 59
                 or v.updated_at > v.created_at))),
    (11, 'พนักงานผังงานแต่งอย่างเดียวอ่านข้อมูล NEWCUTE ไม่ได้ (is_member ไม่มีคีย์ seating)',
        (select case when pg_get_functiondef('public.is_member()'::regprocedure) not like '%seating%'
                     then 'ถูกต้อง' else 'ผิด — ตรวจ is_member()' end)),
    (12, 'ค้นชื่อพิมพ์วรรณยุกต์ผิดได้ (นุ้น = นุ่น)',
        (select case when public.seat_norm('นุ้น') = 'นุน' and public.seat_norm('นุ่น') = 'นุน' then 'ถูกต้อง'
                     else 'ผิด — รันไฟล์นี้ซ้ำ' end)),
    (13, 'ตารางบันทึกซอง 4 ตาราง: เปิด RLS และอ่าน/เขียนตรงไม่ได้ทุกบทบาท (anon / ผู้ใช้ที่ล็อกอิน / เซิร์ฟเวอร์หน้าแขก)',
        (select case when count(*) = 4
                      and count(*) filter (where c.relrowsecurity
                                             and not has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')
                                             and not has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE')
                                             and not has_table_privilege('service_role', c.oid, 'SELECT, INSERT, UPDATE, DELETE')) = 4
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_class as c
          where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
            and c.relname in ('seat_env_books', 'seat_envelopes', 'seat_env_counts', 'seat_env_logs'))),
    (14, 'ฟังก์ชันบันทึกซอง 7 ตัว เรียกได้เฉพาะผู้ใช้ที่ล็อกอิน (หน้าแขก/เซิร์ฟเวอร์ของแอปเรียกไม่ได้)',
        (select case when count(*) = 7
                      and count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                             and not has_function_privilege('service_role', p.oid, 'EXECUTE')
                                             and not has_function_privilege('anon', p.oid, 'EXECUTE')) = 7
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace
            and p.proname in ('seat_env_get', 'seat_env_record', 'seat_env_update', 'seat_env_set_void',
                              'seat_env_save_settings', 'seat_env_save_count', 'seat_env_history'))),
    (15, 'ลบข้อมูลส่วนตัวหลังงานล้างชื่อผู้ให้ซองด้วย / ลบงานที่ยังมีซองไม่ได้',
        (select case when pg_get_functiondef('public.seat_purge_event_personal(uuid, text)'::regprocedure) like '%seat_env_purge%'
                      and pg_get_functiondef('public.seat_delete_event(uuid, text)'::regprocedure) like '%seat_envelopes%'
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end))
  ) as x(ord, item, value)
 order by x.ord;
