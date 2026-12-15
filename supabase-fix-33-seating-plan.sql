-- =========================================================================
-- supabase-fix-33-seating-plan.sql — ร้านผังงานแต่ง: แท็บ "วางแผนงาน" ในหน้างาน (วางแผนงานแต่งทั้งงาน) (15/12/2569)
--
-- บอสสั่ง: "อยากปรับให้เหมือนในไฟล์ เป็นการวางแผนทั้งหมดในงานแต่ง"
--   ทำเฉพาะความสามารถ/โครงข้อมูลแบบไฟล์วางแผนงานแต่ง — ข้อความและรายการเริ่มต้นทั้งหมดเขียนขึ้นใหม่ อยู่ในแอป (ไม่อยู่ในไฟล์นี้)
--   รายการเริ่มต้นเพิ่มเมื่อผู้ใช้กดปุ่มในแท็บเท่านั้น (ผ่าน wplan_import) — ไฟล์นี้ไม่ใส่ข้อมูลให้งานไหนเลย ไม่มีงบตั้งต้น
--
-- ไฟล์นี้ทำอะไร — สร้างเฉพาะของใหม่ ไม่แก้ข้อมูลเดิม
--   (ไม่แตะงาน/แขก/โต๊ะ/ผัง/ซอง/ประวัติที่มีอยู่ ไม่แก้ตารางหรือฟังก์ชันเดิม ไม่ลบอะไร ไม่เพิ่ม/แก้แถวในตารางเดิม
--    ยกเว้นเพิ่มแถวถังไฟล์ใหม่ wplan-files ใน storage.buckets)
--   1) ตารางใหม่ 9 ตาราง (ชื่อขึ้นต้น wplan_) — ข้อมูลวางแผนของแต่ละงาน ผูกกับงาน (seat_events) ลบงาน = ลบตามไปด้วย
--        wplan_books      โควตาแขกแต่ละฝ่าย + งบประมาณตั้งต้น (1 แถวต่องาน)
--        wplan_categories หมวด + งบรายหมวด (เป็น % ของงบตั้งต้น หรือเป็นจำนวนเงิน)
--        wplan_tasks      เช็คลิสต์ตามช่วงเวลา (12 เดือนก่อนงาน … หลังงาน) — วันครบกำหนดคิดจากวันงานอัตโนมัติ หรือตั้งเอง
--        wplan_vendors    เวนเดอร์/ทีมงาน + สถานะการติดต่อ + ราคาที่เสนอ
--        wplan_payments   รายการจ่ายเงิน (มัดจำ/งวด) วันครบกำหนด วันที่จ่าย สลิป/ใบเสร็จ — ยกเลิกได้ ไม่ลบจริง
--        wplan_timeline   ลำดับงานวันจริง (เวลา กิจกรรม ผู้รับผิดชอบ เบอร์)
--        wplan_kit_items  ของที่ต้องเตรียมไปวันงาน
--        wplan_logs       ประวัติการแก้ไขของแท็บนี้ (แยกจาก seat_logs — ประวัติยอดเงินห้ามหลุดไปให้พนักงานที่ไม่เห็นยอด)
--        wplan_imports    ผลการนำเข้าจากชีต (กดซ้ำ/เน็ตหลุดแล้วส่งซ้ำ = ไม่เพิ่มซ้ำ)
--      ทุกตารางเปิด RLS ไม่มี policy — anon/ผู้ใช้ที่ล็อกอินอ่าน/เขียนตรงไม่ได้ ใช้ผ่านฟังก์ชันด้านล่างเท่านั้น
--   2) ฟังก์ชันของหน้าจอ 16 ตัว (wplan_get … wplan_import) — ผู้ใช้ที่ล็อกอินเรียกได้ / anon และเซิร์ฟเวอร์หน้าแขกเรียกไม่ได้
--      สิทธิ์: ดู/แก้ข้อมูลทั่วไป = สิทธิ์ผังงานแต่ง (seating หรือ seating_manage) ; งานเก็บถาวร/ลบข้อมูลส่วนตัวแล้ว = ดูได้อย่างเดียว
--              ยอดเงิน (งบ รายการจ่าย ราคาเวนเดอร์ รูปสลิป เทียบยอดซอง) = กติกาเดียวกับยอดเงินในแท็บซอง
--              (ผู้จัดการ หรือพนักงานเมื่อผู้จัดการเปิด "ให้พนักงานเห็นยอดเงิน" ของงานนั้น) ; กู้คืนรายการจ่ายที่ยกเลิก = ผู้จัดการ
--      ยอดรวมทุกตัวเลขคิดที่ฟังก์ชัน wplan_summary ที่เดียว (หน้าจอไม่คิดเอง) ; เงิน = numeric(12,2) บาท ไม่ปัดเศษเงียบ
--      (ปัดเฉพาะงบหมวดแบบ % = งบตั้งต้น × % ÷ 100 ปัด 2 ตำแหน่ง)
--   3) ถังไฟล์ส่วนตัว wplan-files (สลิป/ใบเสร็จ ไม่เกิน 5 MB เฉพาะ JPG/PNG/WEBP) + นโยบายดู/อัปโหลด (ไม่มีแก้/ลบ)
--      path = <รหัสงาน>/<ชื่อไฟล์>.jpg|png|webp ; ดูผ่าน signed URL ; เฉพาะคนที่เห็นยอดเงินของงานนั้น
--   4) กันลบงานที่ยังมีรายการจ่ายเงิน (trigger บนตารางใหม่ wplan_payments) — กติกาเดียวกับซอง:
--      ลบงานได้เมื่อยกเลิกรายการจ่ายครบทุกรายการแล้ว (ฟังก์ชันลบงานเดิมไม่ได้แก้)
--      งานที่ลบข้อมูลส่วนตัวไปแล้วยกเลิกรายการจ่ายไม่ได้ (เก็บยอดเงินเป็นหลักฐาน) → ข้อความบอกให้ใช้ "เก็บถาวร" แทน
--   สร้างรายการพร้อมกันหลายเครื่อง: เข้าคิวต่องาน (ล็อกแถว wplan_books) ก่อนนับเพดาน/เทียบชื่อหมวดซ้ำ — ไม่เกินเพดาน ไม่มีหมวดชื่อซ้ำ
--   พนักงานที่ไม่เห็นยอดเงิน: ข้อความปฏิเสธการลบหมวด/เวนเดอร์ไม่บอกจำนวนรายการจ่าย / ว่ามีงบหรือราคา
--   ไม่ได้แก้: สร้างงานแบบคัดลอก (ไม่คัดลอกข้อมูลวางแผน) · ลบข้อมูลส่วนตัวหลังงาน · ลบงาน · หน้าแขก seat_pub_* (แขกไม่เห็นอะไรของแท็บนี้)
--   ชื่อทุกอย่างขึ้นต้น wplan_ / wplan-files — ไม่ชนตัวนับในตารางตรวจผลของไฟล์เดิม (ฟังก์ชัน seat_ ที่ผู้ใช้เรียกได้ยัง 41 ตัว)
--
-- วิธีรัน: Supabase → SQL Editor → วางทั้งไฟล์ → Run
--   ต้องรัน supabase-fix-12-seating.sql (ระบบผังงานแต่ง) มาก่อน — ไม่มี = ไฟล์นี้หยุดทันทีโดยยังไม่แก้อะไร
--   ลำดับ: รันหลัง supabase-fix-32-integrations2.sql แล้วรัน supabase-fix-27-grants.sql ซ้ำอีกครั้งเป็นไฟล์สุดท้าย
--   รันซ้ำได้ทุกเมื่อ (ไม่สร้างซ้ำ ไม่ลบข้อมูลวางแผนที่บันทึกไว้) ; ตารางท้ายไฟล์ต้องขึ้น "ถูกต้อง" ทุกแถว
--   ยังไม่รันไฟล์นี้ = แท็บ "วางแผนงาน" ขึ้นข้อความให้ผู้ดูแลรันไฟล์ (แท็บอื่นใช้งานได้ตามปกติ)
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (ยังไม่ได้สร้าง/แก้อะไร)
-- =========================================================================
do $$
begin
  if to_regclass('public.seat_events') is null
     or to_regclass('public.seat_env_books') is null
     or to_regclass('public.seat_envelopes') is null
     or to_regclass('storage.buckets') is null
     or to_regclass('storage.objects') is null
     or to_regprocedure('public.seat_require(boolean)') is null
     or to_regprocedure('public.seat_staff()') is null
     or to_regprocedure('public.seat_manager()') is null
     or to_regprocedure('public.seat_event_for_write(uuid, boolean, boolean)') is null
     or to_regprocedure('public.seat_env_view(uuid)') is null
     or to_regprocedure('public.seat_env_totals(uuid, boolean)') is null
     or to_regprocedure('public.seat_touch()') is null
     or to_regprocedure('public.seat_check_version(timestamptz, text)') is null
     or to_regprocedure('public.seat_reason(text, text)') is null
     or to_regprocedure('public.seat_json_text(jsonb, text, integer, integer)') is null
     or to_regprocedure('public.seat_json_int(jsonb, text, integer, integer)') is null
     or to_regprocedure('public.seat_json_bool(jsonb, text)') is null
     or to_regprocedure('public.seat_json_date(jsonb, text)') is null
     or to_regprocedure('public.seat_json_time(jsonb, text)') is null
     or to_regprocedure('public.seat_json_uuid(jsonb, text)') is null
     or to_regprocedure('public.seat_json_enum(jsonb, text, text[])') is null
     or to_regprocedure('public.seat_json_phone(jsonb, text)') is null
     or to_regprocedure('public.seat_json_money(jsonb, text, numeric)') is null
     or to_regprocedure('public.pos_actor_name(uuid)') is null
     or to_regprocedure('public.pos_bkk_today()') is null
     or to_regprocedure('public.product_clean_text(text)') is null then
    raise exception 'ต้องรัน supabase-fix-12-seating.sql (ระบบผังงานแต่ง) ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end;
$$;

-- =========================================================================
-- 1) ตาราง + index + trigger
-- =========================================================================

-- โควตาแขก + งบประมาณตั้งต้น (1 แถวต่องาน — สร้างเมื่อบันทึกครั้งแรก)
create table if not exists public.wplan_books (
  event_id uuid primary key references public.seat_events (id) on delete cascade,
  quota_groom integer check (quota_groom between 0 and 100000),
  quota_bride integer check (quota_bride between 0 and 100000),
  quota_both  integer check (quota_both  between 0 and 100000),
  budget_total numeric(12,2) check (budget_total >= 0 and budget_total <= 100000000),
  settings_at timestamptz,
  settings_by uuid,
  budget_at   timestamptz,
  budget_by   uuid,
  created_at  timestamptz not null default now()
);

create table if not exists public.wplan_categories (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.seat_events (id) on delete cascade,
  client_id uuid not null default gen_random_uuid() unique,
  name text not null check (char_length(name) between 1 and 60),
  sort integer not null default 0,
  hidden boolean not null default false,
  seed_key text check (seed_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  budget_mode text not null default 'none' check (budget_mode in ('none', 'percent', 'amount')),
  budget_percent numeric(5,2) check (budget_percent >= 0 and budget_percent <= 100),
  budget_amount numeric(12,2) check (budget_amount >= 0 and budget_amount <= 100000000),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint wplan_categories_event_id_uq unique (event_id, id),
  constraint wplan_categories_budget_ck check (
       (budget_mode = 'none'    and budget_percent is null     and budget_amount is null)
    or (budget_mode = 'percent' and budget_percent is not null and budget_amount is null)
    or (budget_mode = 'amount'  and budget_amount  is not null and budget_percent is null))
);
create unique index if not exists wplan_categories_name_uq on public.wplan_categories (event_id, lower(name));
create unique index if not exists wplan_categories_seed_uq on public.wplan_categories (event_id, seed_key) where seed_key is not null;
create index if not exists wplan_categories_sort_idx on public.wplan_categories (event_id, sort);

create table if not exists public.wplan_tasks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.seat_events (id) on delete cascade,
  client_id uuid not null default gen_random_uuid() unique,
  period text not null check (period in ('m12', 'm8', 'm6', 'm4', 'm2', 'm1', 'w2', 'w1', 'day', 'after')),
  title text not null check (char_length(title) between 1 and 200),
  category_id uuid,
  owner text not null default 'both' check (owner in ('groom', 'bride', 'both', 'other')),
  owner_other text check (char_length(owner_other) between 1 and 60),
  due_date date,
  status text not null default 'todo' check (status in ('todo', 'doing', 'done', 'skip')),
  note text check (char_length(note) <= 1000),
  sort integer not null default 0,
  seed_key text check (seed_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint wplan_tasks_owner_ck check ((owner = 'other') = (owner_other is not null)),
  constraint wplan_tasks_category_fk foreign key (event_id, category_id)
    references public.wplan_categories (event_id, id)
);
create unique index if not exists wplan_tasks_seed_uq on public.wplan_tasks (event_id, seed_key) where seed_key is not null;
create index if not exists wplan_tasks_period_idx on public.wplan_tasks (event_id, period, sort);
create index if not exists wplan_tasks_category_idx on public.wplan_tasks (category_id);

create table if not exists public.wplan_vendors (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.seat_events (id) on delete cascade,
  client_id uuid not null default gen_random_uuid() unique,
  name text not null check (char_length(name) between 1 and 120),
  contact_name text check (char_length(contact_name) <= 120),
  category_id uuid,
  status text not null default 'contacted' check (status in ('contacted', 'meeting', 'quote', 'booked', 'declined')),
  address text check (char_length(address) <= 300),
  phone text check (char_length(phone) <= 30),
  website text check (char_length(website) <= 300),
  line_id text check (char_length(line_id) <= 100),
  capacity integer check (capacity between 0 and 100000),
  price numeric(12,2) check (price >= 0 and price <= 100000000),
  note text check (char_length(note) <= 1000),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint wplan_vendors_event_id_uq unique (event_id, id),
  constraint wplan_vendors_category_fk foreign key (event_id, category_id) references public.wplan_categories (event_id, id)
);
create index if not exists wplan_vendors_event_idx on public.wplan_vendors (event_id, sort);
create index if not exists wplan_vendors_category_idx on public.wplan_vendors (category_id);

create table if not exists public.wplan_payments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.seat_events (id) on delete cascade,
  client_id uuid not null unique,
  title text not null check (char_length(title) between 1 and 200),
  vendor_id uuid,
  category_id uuid,
  amount numeric(12,2) not null check (amount > 0 and amount <= 100000000),
  due_date date,
  paid_date date,
  paid_method text check (paid_method in ('cash', 'transfer', 'card', 'other')),
  note text check (char_length(note) <= 500),
  slip_path text check (char_length(slip_path) <= 300),
  receipt_path text check (char_length(receipt_path) <= 300),
  cancelled_at timestamptz,
  cancelled_by uuid,
  cancel_reason text check (char_length(cancel_reason) <= 300),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint wplan_payments_method_ck check (paid_date is not null or paid_method is null),
  constraint wplan_payments_cancel_ck check ((cancelled_at is null) = (cancel_reason is null)),
  constraint wplan_payments_vendor_fk foreign key (event_id, vendor_id) references public.wplan_vendors (event_id, id),
  constraint wplan_payments_category_fk foreign key (event_id, category_id) references public.wplan_categories (event_id, id)
);
create index if not exists wplan_payments_event_idx on public.wplan_payments (event_id, due_date);
create index if not exists wplan_payments_vendor_idx on public.wplan_payments (vendor_id);
create index if not exists wplan_payments_category_idx on public.wplan_payments (category_id);

create table if not exists public.wplan_timeline (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.seat_events (id) on delete cascade,
  client_id uuid not null default gen_random_uuid() unique,
  time_at time,
  time_end time,
  activity text not null check (char_length(activity) between 1 and 200),
  person text check (char_length(person) <= 120),
  phone text check (char_length(phone) <= 30),
  note text check (char_length(note) <= 500),
  seed_key text check (seed_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create unique index if not exists wplan_timeline_seed_uq on public.wplan_timeline (event_id, seed_key) where seed_key is not null;
create index if not exists wplan_timeline_event_idx on public.wplan_timeline (event_id, time_at);

create table if not exists public.wplan_kit_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.seat_events (id) on delete cascade,
  client_id uuid not null default gen_random_uuid() unique,
  grp text not null default 'other' check (grp in ('ceremony', 'attire', 'beauty', 'emergency', 'docs', 'reception', 'other')),
  name text not null check (char_length(name) between 1 and 120),
  qty integer check (qty between 1 and 9999),
  prepared boolean not null default false,
  note text check (char_length(note) <= 300),
  sort integer not null default 0,
  seed_key text check (seed_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create unique index if not exists wplan_kit_seed_uq on public.wplan_kit_items (event_id, seed_key) where seed_key is not null;
create index if not exists wplan_kit_event_idx on public.wplan_kit_items (event_id, grp, sort);

create table if not exists public.wplan_logs (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.seat_events (id) on delete cascade,
  entity text not null check (entity in ('book', 'category', 'task', 'vendor', 'payment', 'timeline', 'kit', 'import')),
  entity_id uuid,
  action text not null check (action in ('create', 'update', 'delete', 'cancel', 'restore', 'file', 'reorder', 'import', 'budget', 'settings')),
  money boolean not null default false,
  detail jsonb not null default '{}'::jsonb,
  actor uuid,
  actor_name text,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists wplan_logs_event_idx on public.wplan_logs (event_id, created_at desc);
create index if not exists wplan_logs_entity_idx on public.wplan_logs (event_id, entity, entity_id);

create table if not exists public.wplan_imports (
  client_id uuid primary key,
  event_id uuid not null references public.seat_events (id) on delete cascade,
  kind text not null check (kind in ('categories', 'tasks', 'vendors', 'payments', 'timeline', 'kit')),
  created_count integer not null default 0,
  result jsonb not null,
  created_by uuid,
  created_at timestamptz not null default now()
);

-- updated_at = เวอร์ชันของแถว (ใช้ seat_touch เดิม — ไม่ได้แก้)
drop trigger if exists wplan_categories_touch on public.wplan_categories;
create trigger wplan_categories_touch before update on public.wplan_categories
  for each row execute function public.seat_touch();
drop trigger if exists wplan_tasks_touch on public.wplan_tasks;
create trigger wplan_tasks_touch before update on public.wplan_tasks
  for each row execute function public.seat_touch();
drop trigger if exists wplan_vendors_touch on public.wplan_vendors;
create trigger wplan_vendors_touch before update on public.wplan_vendors
  for each row execute function public.seat_touch();
drop trigger if exists wplan_payments_touch on public.wplan_payments;
create trigger wplan_payments_touch before update on public.wplan_payments
  for each row execute function public.seat_touch();
drop trigger if exists wplan_timeline_touch on public.wplan_timeline;
create trigger wplan_timeline_touch before update on public.wplan_timeline
  for each row execute function public.seat_touch();
drop trigger if exists wplan_kit_items_touch on public.wplan_kit_items;
create trigger wplan_kit_items_touch before update on public.wplan_kit_items
  for each row execute function public.seat_touch();

-- กันลบงานที่ยังมีรายการจ่ายเงิน: ฟังก์ชันของแท็บไม่ลบรายการจ่ายเลย (ยกเลิกแทน) → ทำงานเฉพาะตอนลบงานแล้วลบตามกัน
--   งานที่ลบข้อมูลส่วนตัวไปแล้ว = ยกเลิกรายการจ่ายไม่ได้อีก (เก็บยอดเงินไว้เป็นหลักฐาน) → ข้อความบอกให้ใช้ "เก็บถาวร" แทนด้วย
--   (ตอนลบตามงาน trigger อ่านแถวงานที่กำลังถูกลบไม่ได้แน่นอน — จึงใช้ข้อความเดียวที่ครอบคลุมทั้งสองกรณี แบบเดียวกับซองใน fix-12)
create or replace function public.wplan_payments_guard_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
begin
  if old.cancelled_at is null then
    select count(*)::integer into v_n
      from public.wplan_payments as x
     where x.event_id = old.event_id and x.cancelled_at is null;
    raise exception 'งานนี้มีรายการจ่ายเงินในแท็บ "วางแผนงาน" % รายการ — ส่งออก/พิมพ์สรุปงบให้บ่าวสาวก่อน แล้วยกเลิกทุกรายการจึงจะลบงานได้ (ถ้าลบข้อมูลส่วนตัวของงานนี้ไปแล้ว ยกเลิกรายการไม่ได้ — เก็บยอดเงินไว้เป็นหลักฐาน ใช้ "เก็บถาวร" แทนการลบงาน)', v_n
      using hint = 'plan_payments_exist';
  end if;
  return old;
end;
$$;

drop trigger if exists wplan_payments_guard_delete on public.wplan_payments;
create trigger wplan_payments_guard_delete before delete on public.wplan_payments
  for each row execute function public.wplan_payments_guard_delete();

-- =========================================================================
-- 2) RLS + สิทธิ์ตาราง (ไม่มี policy = อ่าน/เขียนตรงไม่ได้ ; ใช้ผ่านฟังก์ชันเท่านั้น)
-- =========================================================================
alter table public.wplan_books enable row level security;
alter table public.wplan_categories enable row level security;
alter table public.wplan_tasks enable row level security;
alter table public.wplan_vendors enable row level security;
alter table public.wplan_payments enable row level security;
alter table public.wplan_timeline enable row level security;
alter table public.wplan_kit_items enable row level security;
alter table public.wplan_logs enable row level security;
alter table public.wplan_imports enable row level security;

revoke all on table public.wplan_books from public, anon, authenticated;
revoke all on table public.wplan_categories from public, anon, authenticated;
revoke all on table public.wplan_tasks from public, anon, authenticated;
revoke all on table public.wplan_vendors from public, anon, authenticated;
revoke all on table public.wplan_payments from public, anon, authenticated;
revoke all on table public.wplan_timeline from public, anon, authenticated;
revoke all on table public.wplan_kit_items from public, anon, authenticated;
revoke all on table public.wplan_logs from public, anon, authenticated;
revoke all on table public.wplan_imports from public, anon, authenticated;

grant all on table public.wplan_books to service_role;
grant all on table public.wplan_categories to service_role;
grant all on table public.wplan_tasks to service_role;
grant all on table public.wplan_vendors to service_role;
grant all on table public.wplan_payments to service_role;
grant all on table public.wplan_timeline to service_role;
grant all on table public.wplan_kit_items to service_role;
grant all on table public.wplan_logs to service_role;
grant all on table public.wplan_imports to service_role;

revoke all on sequence public.wplan_logs_id_seq from public, anon, authenticated;
grant usage, select on sequence public.wplan_logs_id_seq to service_role;

-- =========================================================================
-- 3) ตัวช่วยภายใน (เรียกจาก API ไม่ได้ — ดูข้อ 6)
-- =========================================================================

-- เห็น/แก้ยอดเงินของงานนี้ได้ไหม = กติกาเดียวกับยอดเงินในแท็บซอง
create or replace function public.wplan_can_money(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.seat_env_view(p_event_id) <> 'own'
$$;

create or replace function public.wplan_no_money()
returns void
language plpgsql
volatile
set search_path = public
as $$
begin
  raise exception 'ยอดเงินของงานนี้ดูได้เฉพาะผู้จัดการ หรือเมื่อผู้จัดการเปิด "ให้พนักงานเห็นยอดเงิน" ในแท็บจัดการซอง'
    using errcode = '42501', hint = 'no_money';
end;
$$;

-- งานของคำขอ: p_write = ต้องแก้ได้ (ล็อกแถวงานแบบ for share) ; p_money = ต้องเห็นยอดเงิน
create or replace function public.wplan_ctx(p_event_id uuid, p_write boolean, p_money boolean)
returns public.seat_events
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
begin
  if p_event_id is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  if p_write then
    e := public.seat_event_for_write(p_event_id, true, false);
  else
    select x.* into e from public.seat_events as x where x.id = p_event_id;
    if not found then
      raise exception 'ไม่พบงานนี้ (อาจถูกลบแล้ว)';
    end if;
  end if;
  if p_money and not public.wplan_can_money(e.id) then
    perform public.wplan_no_money();
  end if;
  return e;
end;
$$;

-- วันครบกำหนดอัตโนมัติของช่วงเวลา (เลื่อนเดือนแบบ Postgres: 31 มี.ค. − 1 เดือน = 28 ก.พ.)
create or replace function public.wplan_period_due(p_date date, p_period text)
returns date
language sql
immutable
set search_path = public
as $$
  select case p_period
           when 'm12' then (p_date - make_interval(months => 12))::date
           when 'm8' then (p_date - make_interval(months => 8))::date
           when 'm6' then (p_date - make_interval(months => 6))::date
           when 'm4' then (p_date - make_interval(months => 4))::date
           when 'm2' then (p_date - make_interval(months => 2))::date
           when 'm1' then (p_date - make_interval(months => 1))::date
           when 'w2' then p_date - 14
           when 'w1' then p_date - 7
           when 'day' then p_date
           when 'after' then p_date + 14
         end
$$;

-- ชื่อสำหรับเทียบซ้ำ: ช่องว่างพิเศษ → ช่องว่าง, ช่องว่างหลายตัว → ตัวเดียว, ตัดหัวท้าย, ตัวพิมพ์เล็ก (ตรงกับ planNorm ในแอป)
create or replace function public.wplan_norm(p text)
returns text
language sql
immutable
set search_path = public
as $$
  select lower(btrim(regexp_replace(
           regexp_replace(coalesce(p, ''), '[\xa0\x1680\x2000-\x200b\x2028\x2029\x202f\x205f\x3000\xfeff]', ' ', 'g'),
           '\s+', ' ', 'g')))
$$;

-- รหัส (uuid) ที่หน้าจอส่งมา: null = ไม่มี ; รูปแบบผิด = ข้อมูลไม่ถูกต้อง
create or replace function public.wplan_json_id(p_value jsonb)
returns uuid
language plpgsql
immutable
set search_path = public
as $$
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_value) = 'string'
     and (p_value #>> '{}') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return (p_value #>> '{}')::uuid;
  end if;
  raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
end;
$$;

-- รหัสรายการเริ่มต้น (seed_key) — null/ว่าง = ไม่มี
create or replace function public.wplan_json_seed(p_value jsonb)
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
    raise exception 'รหัสรายการเริ่มต้นไม่ถูกต้อง';
  end if;
  v := btrim(p_value #>> '{}');
  if v = '' then
    return null;
  end if;
  if v !~ '^[a-z][a-z0-9_]{0,39}$' then
    raise exception 'รหัสรายการเริ่มต้นไม่ถูกต้อง';
  end if;
  return v;
end;
$$;

-- เว็บไซต์ของเวนเดอร์: http:// หรือ https:// เท่านั้น (กันลิงก์ javascript:/data:)
create or replace function public.wplan_json_web(p_value jsonb, p_label text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text;
begin
  v := public.seat_json_text(p_value, p_label, 0, 300);
  if v is not null and v !~* '^https?://[^[:space:]]+$' then
    raise exception '%ต้องขึ้นต้นด้วย http:// หรือ https://', p_label;
  end if;
  return v;
end;
$$;

-- สัดส่วน % (0–100 ทศนิยมไม่เกิน 2 ตำแหน่ง — ไม่ปัด) ; รับตัวเลข หรือข้อความตัวเลข มี % ต่อท้ายได้
create or replace function public.wplan_json_percent(p_value jsonb, p_label text)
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
    v_text := btrim(regexp_replace(public.product_clean_text(p_value #>> '{}'), '%$', ''));
    if v_text = '' then
      return null;
    end if;
    if v_text !~ '^-?[0-9]{1,6}(\.[0-9]{1,6})?$' then
      raise exception '%ต้องอยู่ระหว่าง 0 ถึง 100 และมีทศนิยมไม่เกิน 2 ตำแหน่ง', p_label;
    end if;
    v := v_text::numeric;
  else
    raise exception '%ต้องอยู่ระหว่าง 0 ถึง 100 และมีทศนิยมไม่เกิน 2 ตำแหน่ง', p_label;
  end if;
  if v < 0 or v > 100 or v <> round(v, 2) then
    raise exception '%ต้องอยู่ระหว่าง 0 ถึง 100 และมีทศนิยมไม่เกิน 2 ตำแหน่ง', p_label;
  end if;
  return v;
end;
$$;

-- สร้างใหม่ = client_id ; แก้ไข = id (+ updated_at) — ส่งมาทั้งคู่/ไม่ส่งเลย = ข้อมูลไม่ถูกต้อง
create or replace function public.wplan_ref(p jsonb, out client_id uuid, out id uuid)
language plpgsql
immutable
set search_path = public
as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' or (p ? 'client_id') = (p ? 'id') then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  client_id := public.wplan_json_id(p -> 'client_id');
  id := public.wplan_json_id(p -> 'id');
  if client_id is null and id is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
end;
$$;

-- เวอร์ชันใหม่ของโควตา/งบตั้งต้น (มากขึ้นเสมอ แม้บันทึกสองครั้งในเสี้ยววินาทีเดียวกัน)
create or replace function public.wplan_stamp(p_old timestamptz)
returns timestamptz
language sql
volatile
set search_path = public
as $$
  select greatest(clock_timestamp(), coalesce(p_old, '-infinity'::timestamptz) + interval '1 microsecond')
$$;

-- เทียบเวอร์ชันของโควตา/งบตั้งต้น (null = ยังไม่เคยบันทึก) — ไม่ตรง = เครื่องอื่นแก้ไปแล้ว (hint version_conflict)
create or replace function public.wplan_check_stamp(p_current timestamptz, p_given jsonb)
returns void
language plpgsql
stable
set search_path = public
as $$
declare
  v_text text;
  v timestamptz;
begin
  if p_given is not null and jsonb_typeof(p_given) not in ('string', 'null') then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_text := nullif(btrim(coalesce(p_given #>> '{}', '')), '');
  if v_text is not null then
    begin
      v := v_text::timestamptz;
    exception when others then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end;
  end if;
  if v is distinct from p_current then
    raise exception 'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดใหม่' using hint = 'version_conflict';
  end if;
end;
$$;

-- เพดานต่องาน: p_total = จำนวนหลังเพิ่ม
create or replace function public.wplan_check_limit(p_total bigint, p_max integer, p_thing text)
returns void
language plpgsql
volatile
set search_path = public
as $$
begin
  if p_total > p_max then
    raise exception 'งานหนึ่งมี%ได้ไม่เกิน % รายการ', p_thing, to_char(p_max, 'FM999,999') using hint = 'limit';
  end if;
end;
$$;

-- เข้าคิวเขียนต่องาน (ล็อกแถว wplan_books ของงาน — สร้างแถวว่างถ้ายังไม่มี)
--   ใช้ก่อน "นับเพดาน / เทียบชื่อหมวดซ้ำ แล้วค่อยเพิ่ม" ทุกจุด (สร้างรายการทุกชนิด · เปลี่ยนชื่อหมวด · นำเข้า)
--   สองเครื่องกดพร้อมกัน = เครื่องหลังรอเครื่องแรกบันทึกเสร็จ แล้วนับ/เทียบจากข้อมูลล่าสุด (ไม่เกินเพดาน ไม่มีชื่อหมวดซ้ำ)
--   ลำดับล็อกเดียวกันทุกจุด: แถวงาน (for share ใน wplan_ctx) → แถว wplan_books → แถวรายการ — ไม่วนรอกัน
create or replace function public.wplan_lock_book(p_event_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  insert into public.wplan_books as x (event_id) values (p_event_id) on conflict (event_id) do nothing;
  perform 1 from public.wplan_books as x where x.event_id = p_event_id for update;
end;
$$;

-- หมวดที่อ้างถึงต้องเป็นของงานเดียวกัน (null = ไม่ระบุหมวด)
create or replace function public.wplan_check_category(p_event_id uuid, p_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_id is null then
    return null;
  end if;
  if not exists (select 1 from public.wplan_categories as x where x.id = p_id and x.event_id = p_event_id) then
    raise exception 'ไม่พบหมวดนี้ (อาจถูกลบแล้ว) — โหลดใหม่แล้วเลือกอีกครั้ง' using hint = 'not_found';
  end if;
  return p_id;
end;
$$;

-- เวนเดอร์ที่อ้างถึงต้องเป็นของงานเดียวกัน (null = ไม่ระบุ → แถวว่าง)
create or replace function public.wplan_check_vendor(p_event_id uuid, p_id uuid)
returns public.wplan_vendors
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v public.wplan_vendors;
begin
  if p_id is null then
    return v;
  end if;
  select x.* into v from public.wplan_vendors as x where x.id = p_id and x.event_id = p_event_id;
  if not found then
    raise exception 'ไม่พบเวนเดอร์นี้ (อาจถูกลบแล้ว) — โหลดใหม่แล้วเลือกอีกครั้ง' using hint = 'not_found';
  end if;
  return v;
end;
$$;

-- ช่องที่เปลี่ยน {ช่อง: [เดิม, ใหม่]} (ใช้เก็บประวัติ)
create or replace function public.wplan_diff(p_old jsonb, p_new jsonb, p_keys text[])
returns jsonb
language sql
immutable
set search_path = public
as $$
  select coalesce(jsonb_object_agg(k.key, jsonb_build_array(p_old -> k.key, p_new -> k.key)), '{}'::jsonb)
    from unnest(p_keys) as k(key)
   where (p_old -> k.key) is distinct from (p_new -> k.key)
$$;

-- สถานะรายการจ่าย: ยกเลิก → จ่ายแล้ว → ไม่มีวันครบกำหนด → เลยกำหนด (ครบกำหนดวันนี้นับเป็นเลยกำหนด) → ยังไม่ถึงกำหนด
create or replace function public.wplan_pay_state(r public.wplan_payments, p_today date)
returns text
language sql
immutable
set search_path = public
as $$
  select case
           when r.cancelled_at is not null then 'cancelled'
           when r.paid_date is not null then 'paid'
           when r.due_date is null then 'nodue'
           when r.due_date <= p_today then 'overdue'
           else 'due'
         end
$$;

-- ----- JSON ที่ส่งให้หน้าจอ (รูปแบบตรงกับ components/seating/plan/contract.ts) -----

create or replace function public.wplan_category_json(r public.wplan_categories, p_money boolean)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
           'id', r.id, 'name', r.name, 'sort', r.sort, 'hidden', r.hidden, 'seed_key', r.seed_key,
           'budget_mode', case when p_money then r.budget_mode end,
           'budget_percent', case when p_money then r.budget_percent end,
           'budget_amount', case when p_money then r.budget_amount end,
           'updated_at', r.updated_at)
$$;

create or replace function public.wplan_task_json(r public.wplan_tasks, p_event_date date, p_today date)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'id', r.id, 'period', r.period, 'title', r.title, 'category_id', r.category_id,
           'owner', r.owner, 'owner_other', r.owner_other, 'due_date', r.due_date, 'due', d.due,
           'overdue', r.status in ('todo', 'doing') and d.due < p_today,
           'status', r.status, 'note', r.note, 'sort', r.sort, 'seed_key', r.seed_key, 'done_at', r.done_at,
           'updated_at', r.updated_at, 'updated_by_name', public.pos_actor_name(r.updated_by))
    from (select coalesce(r.due_date, public.wplan_period_due(p_event_date, r.period)) as due) as d
$$;

create or replace function public.wplan_vendor_json(r public.wplan_vendors, p_money boolean)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'id', r.id, 'name', r.name, 'contact_name', r.contact_name, 'category_id', r.category_id,
           'status', r.status, 'address', r.address, 'phone', r.phone, 'website', r.website, 'line_id', r.line_id,
           'capacity', r.capacity, 'price', case when p_money then r.price end, 'note', r.note, 'sort', r.sort,
           'payments_count', case when p_money then (select count(*) from public.wplan_payments as x
                                                      where x.vendor_id = r.id and x.cancelled_at is null) end,
           'updated_at', r.updated_at, 'updated_by_name', public.pos_actor_name(r.updated_by))
$$;

create or replace function public.wplan_payment_json(r public.wplan_payments, p_today date)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'id', r.id, 'title', r.title, 'vendor_id', r.vendor_id,
           'vendor_name', (select v.name from public.wplan_vendors as v where v.id = r.vendor_id),
           'category_id', r.category_id, 'amount', r.amount, 'due_date', r.due_date,
           'paid', r.paid_date is not null, 'paid_date', r.paid_date, 'paid_method', r.paid_method, 'note', r.note,
           'slip_path', r.slip_path, 'receipt_path', r.receipt_path, 'state', s.state,
           'days', case when s.state in ('overdue', 'due') then r.due_date - p_today end,
           'cancelled', r.cancelled_at is not null, 'cancelled_at', r.cancelled_at,
           'cancelled_by_name', public.pos_actor_name(r.cancelled_by), 'cancel_reason', r.cancel_reason,
           'created_at', r.created_at, 'created_by_name', public.pos_actor_name(r.created_by),
           'updated_at', r.updated_at, 'updated_by_name', public.pos_actor_name(r.updated_by))
    from (select public.wplan_pay_state(r, p_today) as state) as s
$$;

create or replace function public.wplan_timeline_json(r public.wplan_timeline)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
           'id', r.id, 'time_at', to_char(r.time_at, 'HH24:MI'), 'time_end', to_char(r.time_end, 'HH24:MI'),
           'activity', r.activity, 'person', r.person, 'phone', r.phone, 'note', r.note, 'seed_key', r.seed_key,
           'updated_at', r.updated_at)
$$;

create or replace function public.wplan_kit_json(r public.wplan_kit_items)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
           'id', r.id, 'grp', r.grp, 'name', r.name, 'qty', r.qty, 'prepared', r.prepared, 'note', r.note,
           'sort', r.sort, 'seed_key', r.seed_key, 'updated_at', r.updated_at)
$$;

-- โควตา + งบตั้งต้น (ยังไม่เคยบันทึก = ค่าว่างทั้งหมด)
create or replace function public.wplan_book_json(p_event_id uuid, p_money boolean)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'quota_groom', b.quota_groom, 'quota_bride', b.quota_bride, 'quota_both', b.quota_both,
           'settings_at', b.settings_at, 'settings_by_name', public.pos_actor_name(b.settings_by),
           'budget_total', case when p_money then b.budget_total end,
           'budget_at', b.budget_at, 'budget_by_name', public.pos_actor_name(b.budget_by))
    from (select p_event_id as event_id) as k
    left join public.wplan_books as b on b.event_id = k.event_id
$$;

-- ----- สรุปตัวเลขทั้งหมดของแท็บ (ที่เดียวที่คิดยอดรวม) -----
create or replace function public.wplan_summary(e public.seat_events, p_money boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := public.pos_bkk_today();
  v_tasks jsonb;
  v_periods jsonb;
  v_vendors jsonb;
  v_vcats jsonb;
  v_money jsonb := null;
  v_total numeric;
  v_cats jsonb;
  v_budgeted numeric;
  v_has_budget boolean;
  v_pct numeric;
  v_tot jsonb;
  v_actual numeric;
  v_unpaid integer;
  v_overdue integer;
  v_cancelled integer;
  v_alerts jsonb;
  v_env jsonb;
  v_env_sum numeric;
begin
  -- เช็คลิสต์: ทั้งงาน + รายช่วงเวลา (ครบทุกช่วง)
  select jsonb_build_object(
           'total', count(*),
           'todo', count(*) filter (where t.status = 'todo'),
           'doing', count(*) filter (where t.status = 'doing'),
           'done', count(*) filter (where t.status = 'done'),
           'skip', count(*) filter (where t.status = 'skip'),
           'countable', count(*) filter (where t.status <> 'skip'),
           'overdue', count(*) filter (where t.status in ('todo', 'doing') and t.due < v_today),
           'percent', case when count(*) filter (where t.status <> 'skip') > 0
                           then floor(count(*) filter (where t.status = 'done') * 100.0
                                      / count(*) filter (where t.status <> 'skip'))::integer end)
    into v_tasks
    from (select x.status, coalesce(x.due_date, public.wplan_period_due(e.event_date, x.period)) as due
            from public.wplan_tasks as x
           where x.event_id = e.id) as t;

  select jsonb_agg(jsonb_build_object(
           'period', k.period, 'total', coalesce(a.total, 0), 'done', coalesce(a.done, 0), 'skip', coalesce(a.skip, 0),
           'countable', coalesce(a.countable, 0), 'overdue', coalesce(a.overdue, 0),
           'percent', case when coalesce(a.countable, 0) > 0 then floor(a.done * 100.0 / a.countable)::integer end)
         order by k.ord)
    into v_periods
    from unnest(array['m12', 'm8', 'm6', 'm4', 'm2', 'm1', 'w2', 'w1', 'day', 'after']) with ordinality as k(period, ord)
    left join (select t.period, count(*) as total,
                      count(*) filter (where t.status = 'done') as done,
                      count(*) filter (where t.status = 'skip') as skip,
                      count(*) filter (where t.status <> 'skip') as countable,
                      count(*) filter (where t.status in ('todo', 'doing') and t.due < v_today) as overdue
                 from (select x.period, x.status, coalesce(x.due_date, public.wplan_period_due(e.event_date, x.period)) as due
                         from public.wplan_tasks as x
                        where x.event_id = e.id) as t
                group by t.period) as a on a.period = k.period;
  v_tasks := v_tasks || jsonb_build_object('by_period', v_periods);

  -- เวนเดอร์: ตามสถานะ + ตามหมวด (แถวไม่ระบุหมวดเมื่อมีเวนเดอร์/งานค้างที่ไม่ระบุหมวด)
  select jsonb_build_object(
           'total', count(*),
           'by_status', jsonb_build_object(
             'contacted', count(*) filter (where v.status = 'contacted'),
             'meeting', count(*) filter (where v.status = 'meeting'),
             'quote', count(*) filter (where v.status = 'quote'),
             'booked', count(*) filter (where v.status = 'booked'),
             'declined', count(*) filter (where v.status = 'declined')))
    into v_vendors
    from public.wplan_vendors as v
   where v.event_id = e.id;

  select coalesce(jsonb_agg(jsonb_build_object('category_id', z.category_id, 'listed', z.listed, 'booked', z.booked,
                                               'open_tasks', z.open_tasks)
                            order by z.grp, z.sort, z.name, z.created_at), '[]'::jsonb)
    into v_vcats
    from (select c.id as category_id, 0 as grp, c.sort, c.name, c.created_at,
                 (select count(*) from public.wplan_vendors as v where v.event_id = e.id and v.category_id = c.id) as listed,
                 (select count(*) from public.wplan_vendors as v
                   where v.event_id = e.id and v.category_id = c.id and v.status = 'booked') as booked,
                 (select count(*) from public.wplan_tasks as t
                   where t.event_id = e.id and t.category_id = c.id and t.status in ('todo', 'doing')) as open_tasks
            from public.wplan_categories as c
           where c.event_id = e.id
          union all
          select null::uuid, 1, null::integer, null::text, null::timestamptz,
                 (select count(*) from public.wplan_vendors as v where v.event_id = e.id and v.category_id is null),
                 (select count(*) from public.wplan_vendors as v
                   where v.event_id = e.id and v.category_id is null and v.status = 'booked'),
                 (select count(*) from public.wplan_tasks as t
                   where t.event_id = e.id and t.category_id is null and t.status in ('todo', 'doing'))
           where exists (select 1 from public.wplan_vendors as v where v.event_id = e.id and v.category_id is null)
              or exists (select 1 from public.wplan_tasks as t
                          where t.event_id = e.id and t.category_id is null and t.status in ('todo', 'doing'))) as z;
  v_vendors := v_vendors || jsonb_build_object('by_category', v_vcats);

  -- ยอดเงิน (เฉพาะคนที่เห็นยอดเงิน) — รายการที่ยกเลิกไม่นับ
  if p_money then
    select b.budget_total into v_total from public.wplan_books as b where b.event_id = e.id;

    select coalesce(jsonb_agg(jsonb_build_object(
                      'category_id', z.category_id, 'budget', z.budget, 'actual', z.actual, 'diff', z.actual - z.budget,
                      'paid', z.paid, 'unpaid', z.actual - z.paid, 'overdue', z.overdue, 'count', z.cnt)
                    order by z.grp, z.sort, z.name, z.created_at), '[]'::jsonb),
           coalesce(sum(z.budget), 0),
           coalesce(bool_or(z.budget is not null), false),
           coalesce(sum(z.pct), 0)
      into v_cats, v_budgeted, v_has_budget, v_pct
      from (select c.id as category_id, 0 as grp, c.sort, c.name, c.created_at,
                   case c.budget_mode
                     when 'percent' then case when v_total is null then null
                                              else round(v_total * c.budget_percent / 100, 2) end
                     when 'amount' then c.budget_amount
                   end as budget,
                   case when c.budget_mode = 'percent' then c.budget_percent end as pct,
                   coalesce(a.actual, 0) as actual, coalesce(a.paid, 0) as paid, coalesce(a.overdue, 0) as overdue,
                   coalesce(a.cnt, 0) as cnt
              from public.wplan_categories as c
              left join (select x.category_id, sum(x.amount) as actual,
                                sum(x.amount) filter (where x.paid_date is not null) as paid,
                                sum(x.amount) filter (where x.paid_date is null and x.due_date <= v_today) as overdue,
                                count(*) as cnt
                           from public.wplan_payments as x
                          where x.event_id = e.id and x.cancelled_at is null and x.category_id is not null
                          group by x.category_id) as a on a.category_id = c.id
             where c.event_id = e.id
            union all
            select null::uuid, 1, null::integer, null::text, null::timestamptz, null::numeric, null::numeric,
                   sum(x.amount), coalesce(sum(x.amount) filter (where x.paid_date is not null), 0),
                   coalesce(sum(x.amount) filter (where x.paid_date is null and x.due_date <= v_today), 0), count(*)
              from public.wplan_payments as x
             where x.event_id = e.id and x.cancelled_at is null and x.category_id is null
            having count(*) > 0) as z;

    select jsonb_build_object(
             'budget', case when v_has_budget then v_budgeted end,
             'actual', coalesce(sum(x.amount), 0),
             'diff', case when v_has_budget then coalesce(sum(x.amount), 0) - v_budgeted end,
             'paid', coalesce(sum(x.amount) filter (where x.paid_date is not null), 0),
             'unpaid', coalesce(sum(x.amount) filter (where x.paid_date is null), 0),
             'overdue', coalesce(sum(x.amount) filter (where x.paid_date is null and x.due_date <= v_today), 0)),
           coalesce(sum(x.amount), 0),
           count(*) filter (where x.paid_date is null),
           count(*) filter (where x.paid_date is null and x.due_date <= v_today)
      into v_tot, v_actual, v_unpaid, v_overdue
      from public.wplan_payments as x
     where x.event_id = e.id and x.cancelled_at is null;

    select count(*) into v_cancelled
      from public.wplan_payments as x
     where x.event_id = e.id and x.cancelled_at is not null;

    -- ค้างจ่าย: เลยกำหนด (เก่าสุดก่อน) → ใกล้ถึงกำหนด → ไม่มีวันครบกำหนด ; ไม่เกิน 20 รายการ
    select coalesce(jsonb_agg(jsonb_build_object(
                      'payment_id', a.id, 'title', a.title, 'vendor_name', a.vendor_name, 'category_id', a.category_id,
                      'amount', a.amount, 'due_date', a.due_date, 'state', a.state, 'days', a.due_date - v_today)
                    order by a.nodue, a.due_date, a.created_at, a.id), '[]'::jsonb)
      into v_alerts
      from (select x.id, x.title, v.name as vendor_name, x.category_id, x.amount, x.due_date, x.created_at,
                   public.wplan_pay_state(x, v_today) as state, x.due_date is null as nodue
              from public.wplan_payments as x
              left join public.wplan_vendors as v on v.id = x.vendor_id
             where x.event_id = e.id and x.cancelled_at is null and x.paid_date is null
             order by x.due_date is null, x.due_date, x.created_at, x.id
             limit 20) as a;

    -- เทียบยอดซอง: ใช้ยอดรวมซองตัวเดียวกับแท็บซอง (seat_env_totals — ซองที่ยกเลิกไม่นับ)
    v_env := public.seat_env_totals(e.id, true);
    v_env_sum := coalesce((v_env ->> 'sum')::numeric, 0);

    v_money := jsonb_build_object(
      'budget_total', v_total,
      'budgeted', v_budgeted,
      'unallocated', v_total - v_budgeted,
      'percent_total', v_pct,
      'total', v_tot,
      'remaining', v_total - v_actual,
      'unpaid_count', v_unpaid,
      'overdue_count', v_overdue,
      'cancelled_count', v_cancelled,
      'by_category', v_cats,
      'alerts', v_alerts,
      'alerts_total', v_unpaid,
      'envelope', jsonb_build_object('count', coalesce((v_env ->> 'count')::integer, 0), 'sum', v_env_sum,
                                     'net', v_env_sum - v_actual));
  end if;

  return jsonb_build_object('today', v_today, 'tasks', v_tasks, 'vendors', v_vendors, 'money', v_money);
end;
$$;

-- ผลของ RPC บันทึกแถว
create or replace function public.wplan_result(e public.seat_events, p_row jsonb, p_already boolean)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('row', p_row, 'already_saved', p_already,
                            'summary', public.wplan_summary(e, public.wplan_can_money(e.id)))
$$;

-- ประวัติ (ผู้ทำ = ผู้ใช้ที่ล็อกอิน ; เวลาจริงตอนเขียน)
create or replace function public.wplan_log(p_event_id uuid, p_entity text, p_entity_id uuid, p_action text,
                                            p_detail jsonb, p_money boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  insert into public.wplan_logs (event_id, entity, entity_id, action, money, detail, actor, actor_name, created_at)
  values (p_event_id, p_entity, p_entity_id, p_action, coalesce(p_money, false), coalesce(p_detail, '{}'::jsonb),
          v_uid, public.pos_actor_name(v_uid), clock_timestamp());
end;
$$;

-- อ้างถึงหมวด/เวนเดอร์ในการนำเข้า: {"id": …} = ที่มีอยู่ ; {"new": ชื่อที่เทียบแล้ว} = สร้างในการนำเข้าครั้งนี้
create or replace function public.wplan_import_ref(p_ref jsonb, p_map jsonb)
returns uuid
language sql
immutable
set search_path = public
as $$
  select case
           when jsonb_typeof(p_ref) = 'object' and p_ref ? 'id' then (p_ref ->> 'id')::uuid
           when jsonb_typeof(p_ref) = 'object' and p_ref ? 'new' then (p_map ->> (p_ref ->> 'new'))::uuid
         end
$$;

-- ตรวจ 1 แถวของการนำเข้า (ตัวตรวจเดียวกับหน้าบันทึก) → ค่าที่พร้อมบันทึก + key = คีย์เทียบรายการซ้ำ
create or replace function public.wplan_import_row(p_kind text, r jsonb, p_today date)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  v_text text;
  v_name text;
  v_period text;
  v_owner text;
  v_other text;
  v_amount numeric;
  v_paid boolean;
  v_pdate date;
  v_due date;
  v_method text;
  v_time time;
  v_grp text;
begin
  if r is null or jsonb_typeof(r) <> 'object' then
    raise exception 'ข้อมูลแถวนี้ไม่ถูกต้อง';
  end if;
  if p_kind = 'categories' then
    v_name := public.seat_json_text(r -> 'name', 'ชื่อหมวด', 1, 60);
    return jsonb_build_object('name', v_name, 'seed_key', public.wplan_json_seed(r -> 'seed_key'),
                              'key', public.wplan_norm(v_name));
  elsif p_kind = 'tasks' then
    v_text := public.seat_json_text(r -> 'title', 'ชื่องาน', 1, 200);
    v_period := public.seat_json_enum(r -> 'period', 'ช่วงเวลา', array['m12', 'm8', 'm6', 'm4', 'm2', 'm1', 'w2', 'w1', 'day', 'after']);
    if v_period is null then
      raise exception 'กรุณาเลือกช่วงเวลา';
    end if;
    v_owner := coalesce(public.seat_json_enum(r -> 'owner', 'ผู้รับผิดชอบ', array['groom', 'bride', 'both', 'other']), 'both');
    v_other := public.seat_json_text(r -> 'owner_other', 'ชื่อผู้รับผิดชอบ', 0, 60);
    if v_owner = 'other' and v_other is null then
      raise exception 'กรุณาใส่ชื่อผู้รับผิดชอบ';
    end if;
    if v_owner <> 'other' then
      v_other := null;
    end if;
    return jsonb_build_object(
      'title', v_text, 'period', v_period, 'owner', v_owner, 'owner_other', v_other,
      'due_date', public.seat_json_date(r -> 'due_date', 'วันครบกำหนด'),
      'status', coalesce(public.seat_json_enum(r -> 'status', 'สถานะ', array['todo', 'doing', 'done', 'skip']), 'todo'),
      'note', public.seat_json_text(r -> 'note', 'หมายเหตุ', 0, 1000),
      'seed_key', public.wplan_json_seed(r -> 'seed_key'),
      'category', public.seat_json_text(r -> 'category', 'ชื่อหมวด', 0, 60),
      'category_key', public.wplan_json_seed(r -> 'category_key'),
      'key', v_period || '|' || public.wplan_norm(v_text));
  elsif p_kind = 'vendors' then
    v_name := public.seat_json_text(r -> 'name', 'ชื่อเวนเดอร์', 1, 120);
    return jsonb_build_object(
      'name', v_name,
      'contact_name', public.seat_json_text(r -> 'contact_name', 'ชื่อผู้ติดต่อ', 0, 120),
      'status', coalesce(public.seat_json_enum(r -> 'status', 'สถานะเวนเดอร์',
                                               array['contacted', 'meeting', 'quote', 'booked', 'declined']), 'contacted'),
      'address', public.seat_json_text(r -> 'address', 'ที่อยู่', 0, 300),
      'phone', public.seat_json_phone(r -> 'phone', 'เบอร์โทร'),
      'website', public.wplan_json_web(r -> 'website', 'เว็บไซต์'),
      'line_id', public.seat_json_text(r -> 'line_id', 'LINE ID', 0, 100),
      'capacity', public.seat_json_int(r -> 'capacity', 'จำนวนแขกที่รองรับ', 0, 100000),
      'price', public.seat_json_money(r -> 'price', 'ราคาที่เสนอ', 100000000),
      'note', public.seat_json_text(r -> 'note', 'หมายเหตุ', 0, 1000),
      'category', public.seat_json_text(r -> 'category', 'ชื่อหมวด', 0, 60),
      'category_key', public.wplan_json_seed(r -> 'category_key'),
      'key', public.wplan_norm(v_name));
  elsif p_kind = 'payments' then
    v_text := public.seat_json_text(r -> 'title', 'ชื่อรายการ', 1, 200);
    v_amount := public.seat_json_money(r -> 'amount', 'ยอดเงิน', 100000000);
    if v_amount is null then
      raise exception 'กรุณาใส่ยอดเงิน';
    end if;
    if v_amount <= 0 then
      raise exception 'ยอดเงินต้องมากกว่า 0';
    end if;
    v_due := public.seat_json_date(r -> 'due_date', 'วันครบกำหนดจ่าย');
    v_paid := public.seat_json_bool(r -> 'paid', 'สถานะการจ่าย');
    v_pdate := public.seat_json_date(r -> 'paid_date', 'วันที่จ่าย');
    if v_paid is false and v_pdate is not null then
      raise exception 'แถวนี้ระบุว่ายังไม่จ่าย แต่มีวันที่จ่าย — แก้ช่องใดช่องหนึ่ง';
    end if;
    if v_paid is true and v_pdate is null then
      v_pdate := p_today;
    end if;
    if v_pdate > p_today then
      raise exception 'วันที่จ่ายต้องไม่เลยวันนี้';
    end if;
    v_method := public.seat_json_enum(r -> 'paid_method', 'วิธีจ่าย', array['cash', 'transfer', 'card', 'other']);
    if v_pdate is null then
      v_method := null;
    end if;
    return jsonb_build_object(
      'title', v_text, 'amount', v_amount, 'due_date', v_due, 'paid_date', v_pdate, 'paid_method', v_method,
      'note', public.seat_json_text(r -> 'note', 'หมายเหตุ', 0, 500),
      'vendor', public.seat_json_text(r -> 'vendor', 'ชื่อเวนเดอร์', 0, 120),
      'category', public.seat_json_text(r -> 'category', 'ชื่อหมวด', 0, 60),
      'category_key', public.wplan_json_seed(r -> 'category_key'),
      'key', public.wplan_norm(v_text) || '|' || round(v_amount, 2)::text || '|' || coalesce(to_char(v_due, 'YYYY-MM-DD'), ''));
  elsif p_kind = 'timeline' then
    v_text := public.seat_json_text(r -> 'activity', 'กิจกรรม', 1, 200);
    v_time := public.seat_json_time(r -> 'time_at', 'เวลาเริ่ม');
    return jsonb_build_object(
      'time_at', v_time, 'time_end', public.seat_json_time(r -> 'time_end', 'เวลาจบ'), 'activity', v_text,
      'person', public.seat_json_text(r -> 'person', 'ผู้รับผิดชอบ', 0, 120),
      'phone', public.seat_json_phone(r -> 'phone', 'เบอร์โทร'),
      'note', public.seat_json_text(r -> 'note', 'หมายเหตุ', 0, 500),
      'seed_key', public.wplan_json_seed(r -> 'seed_key'),
      'key', coalesce(to_char(v_time, 'HH24:MI'), '') || '|' || public.wplan_norm(v_text));
  elsif p_kind = 'kit' then
    v_name := public.seat_json_text(r -> 'name', 'ชื่อของ', 1, 120);
    v_grp := coalesce(public.seat_json_enum(r -> 'grp', 'หมวดของ',
                                            array['ceremony', 'attire', 'beauty', 'emergency', 'docs', 'reception', 'other']), 'other');
    return jsonb_build_object(
      'grp', v_grp, 'name', v_name,
      'qty', public.seat_json_int(r -> 'qty', 'จำนวน', 1, 9999),
      'prepared', coalesce(public.seat_json_bool(r -> 'prepared', 'สถานะเตรียมแล้ว'), false),
      'note', public.seat_json_text(r -> 'note', 'หมายเหตุ', 0, 300),
      'seed_key', public.wplan_json_seed(r -> 'seed_key'),
      'key', v_grp || '|' || public.wplan_norm(v_name));
  end if;
  raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
end;
$$;

-- =========================================================================
-- 4) ฟังก์ชันของหน้าจอ (16 ตัว) + ตัวตรวจไฟล์ของนโยบาย storage
-- =========================================================================

-- 1. โหลดทั้งแท็บ (งานเก็บถาวร/ลบข้อมูลส่วนตัวแล้วดูได้ ; ไม่สร้างแถวอะไร)
create or replace function public.wplan_get(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v_money boolean;
  v_today date := public.pos_bkk_today();
  v_locked boolean;
begin
  perform public.seat_require(false);
  e := public.wplan_ctx(p_event_id, false, false);
  v_money := public.wplan_can_money(e.id);
  v_locked := e.archived or e.purged_at is not null;
  return jsonb_build_object(
    'event_id', e.id,
    'access', jsonb_build_object(
      'view', public.seat_env_view(e.id), 'can_money', v_money, 'can_edit', not v_locked,
      'is_manager', public.seat_manager(), 'locked', v_locked,
      'lock_reason', case when e.purged_at is not null then 'purged' when e.archived then 'archived' end),
    'book', public.wplan_book_json(e.id, v_money),
    'categories', (select coalesce(jsonb_agg(public.wplan_category_json(c, v_money) order by c.sort, c.name, c.created_at), '[]'::jsonb)
                     from public.wplan_categories as c where c.event_id = e.id),
    'tasks', (select coalesce(jsonb_agg(public.wplan_task_json(t, e.event_date, v_today)
                                        order by array_position(array['m12', 'm8', 'm6', 'm4', 'm2', 'm1', 'w2', 'w1', 'day', 'after'], t.period),
                                                 t.sort, t.created_at), '[]'::jsonb)
                from public.wplan_tasks as t where t.event_id = e.id),
    'vendors', (select coalesce(jsonb_agg(public.wplan_vendor_json(v, v_money) order by v.sort, v.created_at), '[]'::jsonb)
                  from public.wplan_vendors as v where v.event_id = e.id),
    'payments', case when v_money then
                  (select coalesce(jsonb_agg(public.wplan_payment_json(x, v_today) order by x.due_date nulls last, x.created_at), '[]'::jsonb)
                     from public.wplan_payments as x where x.event_id = e.id)
                else '[]'::jsonb end,
    'timeline', (select coalesce(jsonb_agg(public.wplan_timeline_json(l) order by l.time_at nulls last, l.created_at), '[]'::jsonb)
                   from public.wplan_timeline as l where l.event_id = e.id),
    'kit', (select coalesce(jsonb_agg(public.wplan_kit_json(k)
                                      order by array_position(array['ceremony', 'attire', 'beauty', 'emergency', 'docs', 'reception', 'other'], k.grp),
                                               k.sort, k.created_at), '[]'::jsonb)
              from public.wplan_kit_items as k where k.event_id = e.id),
    'summary', public.wplan_summary(e, v_money),
    'today', v_today,
    'server_now', now());
end;
$$;

-- 2. ประวัติของแท็บ (ล่าสุดก่อน ไม่เกิน 300 แถว) — แถวยอดเงินเห็นเฉพาะคนที่เห็นยอดเงิน
create or replace function public.wplan_history(p_event_id uuid, p_entity text default null, p_entity_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v_money boolean;
  v_rows jsonb;
  v_more boolean;
begin
  perform public.seat_require(false);
  if p_entity is not null
     and p_entity not in ('book', 'category', 'task', 'vendor', 'payment', 'timeline', 'kit', 'import') then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  e := public.wplan_ctx(p_event_id, false, coalesce(p_entity = 'payment', false));
  v_money := public.wplan_can_money(e.id);
  select coalesce(jsonb_agg(jsonb_build_object(
                    'id', l.id, 'at', l.created_at, 'entity', l.entity, 'entity_id', l.entity_id, 'action', l.action,
                    'money', l.money, 'detail', l.detail, 'actor_name', l.actor_name)
                  order by l.created_at desc, l.id desc) filter (where l.rn <= 300), '[]'::jsonb),
         count(*) > 300
    into v_rows, v_more
    from (select x.*, row_number() over (order by x.created_at desc, x.id desc) as rn
            from public.wplan_logs as x
           where x.event_id = e.id
             and (p_entity is null or x.entity = p_entity)
             and (p_entity_id is null or x.entity_id = p_entity_id)
             and (v_money or not x.money)
           order by x.created_at desc, x.id desc
           limit 301) as l;
  return jsonb_build_object('rows', v_rows, 'more', coalesce(v_more, false));
end;
$$;

-- 3. โควตาแขกแต่ละฝ่าย
create or replace function public.wplan_save_settings(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  b public.wplan_books;
  n public.wplan_books;
  v_groom integer;
  v_bride integer;
  v_both integer;
  v_diff jsonb;
  v_money boolean;
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  e := public.wplan_ctx(p_event_id, true, false);
  v_groom := public.seat_json_int(p -> 'quota_groom', 'โควตาแขกฝ่ายเจ้าบ่าว', 0, 100000);
  v_bride := public.seat_json_int(p -> 'quota_bride', 'โควตาแขกฝ่ายเจ้าสาว', 0, 100000);
  v_both := public.seat_json_int(p -> 'quota_both', 'โควตาแขกทั้งสองฝ่าย', 0, 100000);
  insert into public.wplan_books as x (event_id) values (e.id) on conflict (event_id) do nothing;
  select x.* into b from public.wplan_books as x where x.event_id = e.id for update;
  perform public.wplan_check_stamp(b.settings_at, p -> 'settings_at');
  n := b;
  if p ? 'quota_groom' then n.quota_groom := v_groom; end if;
  if p ? 'quota_bride' then n.quota_bride := v_bride; end if;
  if p ? 'quota_both' then n.quota_both := v_both; end if;
  v_diff := public.wplan_diff(to_jsonb(b), to_jsonb(n), array['quota_groom', 'quota_bride', 'quota_both']);
  if v_diff <> '{}'::jsonb then
    update public.wplan_books as x
       set quota_groom = n.quota_groom, quota_bride = n.quota_bride, quota_both = n.quota_both,
           settings_at = public.wplan_stamp(b.settings_at), settings_by = v_uid
     where x.event_id = e.id;
    perform public.wplan_log(e.id, 'book', null, 'settings', v_diff, false);
  end if;
  v_money := public.wplan_can_money(e.id);
  return jsonb_build_object('book', public.wplan_book_json(e.id, v_money), 'summary', public.wplan_summary(e, v_money));
end;
$$;

-- 4. งบประมาณตั้งต้น (ยอดเงิน)
create or replace function public.wplan_save_budget(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  b public.wplan_books;
  v_total numeric;
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' or not (p ? 'budget_total') then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  e := public.wplan_ctx(p_event_id, true, true);
  v_total := public.seat_json_money(p -> 'budget_total', 'งบประมาณตั้งต้น', 100000000);
  insert into public.wplan_books as x (event_id) values (e.id) on conflict (event_id) do nothing;
  select x.* into b from public.wplan_books as x where x.event_id = e.id for update;
  perform public.wplan_check_stamp(b.budget_at, p -> 'budget_at');
  if v_total is distinct from b.budget_total then
    update public.wplan_books as x
       set budget_total = v_total, budget_at = public.wplan_stamp(b.budget_at), budget_by = v_uid
     where x.event_id = e.id;
    perform public.wplan_log(e.id, 'book', null, 'budget', jsonb_build_object('old', b.budget_total, 'new', v_total), true);
  end if;
  return jsonb_build_object('book', public.wplan_book_json(e.id, true), 'summary', public.wplan_summary(e, true));
end;
$$;

-- 5. หมวด (ชื่อ / ซ่อน) — ชื่อซ้ำในงานเดียวกันไม่ได้ (ไม่สนตัวพิมพ์เล็ก/ใหญ่และช่องว่างซ้ำ)
create or replace function public.wplan_save_category(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  r public.wplan_categories;
  n public.wplan_categories;
  v_client uuid;
  v_id uuid;
  v_diff jsonb;
  v_con text;
begin
  v_uid := public.seat_require(false);
  select x.client_id, x.id into v_client, v_id from public.wplan_ref(p) as x;
  if v_client is not null then
    select x.* into r from public.wplan_categories as x where x.client_id = v_client;
    if found then
      if r.event_id is distinct from p_event_id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      e := public.wplan_ctx(r.event_id, false, false);
      return public.wplan_result(e, public.wplan_category_json(r, public.wplan_can_money(e.id)), true);
    end if;
    e := public.wplan_ctx(p_event_id, true, false);
    -- เข้าคิวต่องานก่อนนับเพดาน/เทียบชื่อซ้ำ แล้วดูอีกครั้งว่า client_id นี้บันทึกไปแล้วระหว่างรอหรือยัง (กดซ้ำ = ผลเดิม)
    perform public.wplan_lock_book(e.id);
    select x.* into r from public.wplan_categories as x where x.client_id = v_client;
    if found then
      if r.event_id <> e.id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return public.wplan_result(e, public.wplan_category_json(r, public.wplan_can_money(e.id)), true);
    end if;
    n.name := public.seat_json_text(p -> 'name', 'ชื่อหมวด', 1, 60);
    n.hidden := coalesce(public.seat_json_bool(p -> 'hidden', 'การซ่อนหมวด'), false);
    perform public.wplan_check_limit((select count(*) from public.wplan_categories as x where x.event_id = e.id) + 1, 60, 'หมวด');
    if exists (select 1 from public.wplan_categories as x
                where x.event_id = e.id and public.wplan_norm(x.name) = public.wplan_norm(n.name)) then
      raise exception 'มีหมวดชื่อ "%" อยู่แล้ว', n.name using hint = 'duplicate_name';
    end if;
    begin
      insert into public.wplan_categories as x (event_id, client_id, name, hidden, sort, created_by, updated_by)
      values (e.id, v_client, n.name, n.hidden,
              coalesce((select max(y.sort) from public.wplan_categories as y where y.event_id = e.id), 0) + 10, v_uid, v_uid)
      returning x.* into r;
    exception when unique_violation then
      get stacked diagnostics v_con = constraint_name;
      select x.* into r from public.wplan_categories as x where x.client_id = v_client;
      if found then
        if r.event_id <> e.id then
          raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
        end if;
        return public.wplan_result(e, public.wplan_category_json(r, public.wplan_can_money(e.id)), true);
      end if;
      if v_con = 'wplan_categories_name_uq' then
        raise exception 'มีหมวดชื่อ "%" อยู่แล้ว', n.name using hint = 'duplicate_name';
      end if;
      raise;
    end;
    perform public.wplan_log(e.id, 'category', r.id, 'create', jsonb_build_object('name', r.name, 'hidden', r.hidden), false);
    return public.wplan_result(e, public.wplan_category_json(r, public.wplan_can_money(e.id)), false);
  end if;

  select x.* into r from public.wplan_categories as x where x.id = v_id;
  if not found then
    raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
  end if;
  if r.event_id is distinct from p_event_id then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  e := public.wplan_ctx(p_event_id, true, false);
  if p ? 'name' then
    -- เปลี่ยนชื่อ = เทียบชื่อซ้ำกับหมวดอื่น → เข้าคิวต่องานเดียวกับการสร้างหมวด (ก่อนล็อกแถวหมวด — ลำดับล็อกเดียวกันทุกจุด)
    perform public.wplan_lock_book(e.id);
  end if;
  select x.* into r from public.wplan_categories as x where x.id = v_id for update;
  if not found then
    raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
  end if;
  perform public.seat_check_version(r.updated_at, p ->> 'updated_at');
  n := r;
  if p ? 'name' then
    n.name := public.seat_json_text(p -> 'name', 'ชื่อหมวด', 1, 60);
  end if;
  if p ? 'hidden' then
    n.hidden := coalesce(public.seat_json_bool(p -> 'hidden', 'การซ่อนหมวด'), false);
  end if;
  v_diff := public.wplan_diff(to_jsonb(r), to_jsonb(n), array['name', 'hidden']);
  if v_diff = '{}'::jsonb then
    return public.wplan_result(e, public.wplan_category_json(r, public.wplan_can_money(e.id)), false);
  end if;
  if exists (select 1 from public.wplan_categories as x
              where x.event_id = e.id and x.id <> r.id and public.wplan_norm(x.name) = public.wplan_norm(n.name)) then
    raise exception 'มีหมวดชื่อ "%" อยู่แล้ว', n.name using hint = 'duplicate_name';
  end if;
  begin
    update public.wplan_categories as x
       set name = n.name, hidden = n.hidden, updated_by = v_uid
     where x.id = r.id
     returning x.* into r;
  exception when unique_violation then
    raise exception 'มีหมวดชื่อ "%" อยู่แล้ว', n.name using hint = 'duplicate_name';
  end;
  perform public.wplan_log(e.id, 'category', r.id, 'update', v_diff, false);
  return public.wplan_result(e, public.wplan_category_json(r, public.wplan_can_money(e.id)), false);
end;
$$;

-- 6. งบรายหมวด (ยอดเงิน) — ตรวจเวอร์ชันทุกหมวดก่อน แล้วบันทึกพร้อมกันทั้งชุด
create or replace function public.wplan_save_category_budgets(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  c public.wplan_categories;
  v_items jsonb;
  v_item jsonb;
  v_n integer;
  v_ids uuid[];
  v_mode text;
  v_pct numeric;
  v_amt numeric;
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p -> 'items') is distinct from 'array' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_items := p -> 'items';
  v_n := jsonb_array_length(v_items);
  if v_n < 1 or v_n > 60
     or exists (select 1 from jsonb_array_elements(v_items) as t(i) where jsonb_typeof(t.i) <> 'object') then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  select array_agg(public.wplan_json_id(t.i -> 'id') order by t.o) into v_ids
    from jsonb_array_elements(v_items) with ordinality as t(i, o);
  if array_position(v_ids, null) is not null
     or (select count(distinct u.x) from unnest(v_ids) as u(x)) <> v_n then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  e := public.wplan_ctx(p_event_id, true, true);
  perform 1 from public.wplan_categories as x where x.id = any (v_ids) order by x.id for update;
  if (select count(*) from public.wplan_categories as x where x.id = any (v_ids) and x.event_id = e.id) <> v_n then
    raise exception 'ไม่พบหมวดนี้ (อาจถูกลบแล้ว) — โหลดใหม่แล้วเลือกอีกครั้ง' using hint = 'not_found';
  end if;
  -- เวอร์ชันต้องตรงทุกหมวดก่อนแก้หมวดไหน
  for v_item in select t.i from jsonb_array_elements(v_items) with ordinality as t(i, o) order by t.o loop
    select x.* into c from public.wplan_categories as x where x.id = (v_item ->> 'id')::uuid;
    perform public.seat_check_version(c.updated_at, v_item ->> 'updated_at');
  end loop;
  for v_item in select t.i from jsonb_array_elements(v_items) with ordinality as t(i, o) order by t.o loop
    select x.* into c from public.wplan_categories as x where x.id = (v_item ->> 'id')::uuid;
    v_mode := public.seat_json_enum(v_item -> 'mode', 'รูปแบบงบของหมวด "' || c.name || '" ', array['none', 'percent', 'amount']);
    if v_mode is null then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    v_pct := null;
    v_amt := null;
    if v_mode = 'percent' then
      v_pct := public.wplan_json_percent(v_item -> 'percent', 'สัดส่วนงบของหมวด "' || c.name || '" ');
      if v_pct is null then
        raise exception 'กรุณาใส่สัดส่วนงบ (%%) ของหมวด "%"', c.name;
      end if;
    elsif v_mode = 'amount' then
      v_amt := public.seat_json_money(v_item -> 'amount', 'งบของหมวด "' || c.name || '" ', 100000000);
      if v_amt is null then
        raise exception 'กรุณาใส่จำนวนเงินงบของหมวด "%"', c.name;
      end if;
    end if;
    if (c.budget_mode, c.budget_percent, c.budget_amount) is distinct from (v_mode, v_pct, v_amt) then
      update public.wplan_categories as x
         set budget_mode = v_mode, budget_percent = v_pct, budget_amount = v_amt, updated_by = v_uid
       where x.id = c.id;
      perform public.wplan_log(e.id, 'category', c.id, 'budget', jsonb_build_object(
        'name', c.name,
        'old', jsonb_build_object('mode', c.budget_mode, 'percent', c.budget_percent, 'amount', c.budget_amount),
        'new', jsonb_build_object('mode', v_mode, 'percent', v_pct, 'amount', v_amt)), true);
    end if;
  end loop;
  return jsonb_build_object(
    'categories', (select coalesce(jsonb_agg(public.wplan_category_json(x, true) order by x.sort, x.name, x.created_at), '[]'::jsonb)
                     from public.wplan_categories as x where x.event_id = e.id),
    'summary', public.wplan_summary(e, true));
end;
$$;

-- 7. เช็คลิสต์
create or replace function public.wplan_save_task(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  r public.wplan_tasks;
  n public.wplan_tasks;
  v_client uuid;
  v_id uuid;
  v_create boolean;
  v_diff jsonb;
  v_today date := public.pos_bkk_today();
begin
  v_uid := public.seat_require(false);
  select x.client_id, x.id into v_client, v_id from public.wplan_ref(p) as x;
  v_create := v_client is not null;
  if v_create then
    select x.* into r from public.wplan_tasks as x where x.client_id = v_client;
    if found then
      if r.event_id is distinct from p_event_id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      e := public.wplan_ctx(r.event_id, false, false);
      return public.wplan_result(e, public.wplan_task_json(r, e.event_date, v_today), true);
    end if;
    e := public.wplan_ctx(p_event_id, true, false);
    -- เข้าคิวต่องานก่อนนับเพดาน แล้วดูอีกครั้งว่า client_id นี้บันทึกไปแล้วระหว่างรอหรือยัง
    perform public.wplan_lock_book(e.id);
    select x.* into r from public.wplan_tasks as x where x.client_id = v_client;
    if found then
      if r.event_id <> e.id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return public.wplan_result(e, public.wplan_task_json(r, e.event_date, v_today), true);
    end if;
  else
    select x.* into r from public.wplan_tasks as x where x.id = v_id;
    if not found then
      raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
    end if;
    if r.event_id is distinct from p_event_id then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    e := public.wplan_ctx(p_event_id, true, false);
    select x.* into r from public.wplan_tasks as x where x.id = v_id for update;
    if not found then
      raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
    end if;
    perform public.seat_check_version(r.updated_at, p ->> 'updated_at');
    n := r;
  end if;

  if v_create or p ? 'period' then
    n.period := public.seat_json_enum(p -> 'period', 'ช่วงเวลา', array['m12', 'm8', 'm6', 'm4', 'm2', 'm1', 'w2', 'w1', 'day', 'after']);
    if n.period is null then
      raise exception 'กรุณาเลือกช่วงเวลา';
    end if;
  end if;
  if v_create or p ? 'title' then
    n.title := public.seat_json_text(p -> 'title', 'ชื่องาน', 1, 200);
  end if;
  if p ? 'category_id' then
    n.category_id := public.wplan_check_category(e.id, public.wplan_json_id(p -> 'category_id'));
  end if;
  if v_create or p ? 'owner' then
    n.owner := coalesce(public.seat_json_enum(p -> 'owner', 'ผู้รับผิดชอบ', array['groom', 'bride', 'both', 'other']), 'both');
  end if;
  if p ? 'owner_other' then
    n.owner_other := public.seat_json_text(p -> 'owner_other', 'ชื่อผู้รับผิดชอบ', 0, 60);
  end if;
  if n.owner = 'other' then
    if n.owner_other is null then
      raise exception 'กรุณาใส่ชื่อผู้รับผิดชอบ';
    end if;
  else
    n.owner_other := null;
  end if;
  if p ? 'due_date' then
    n.due_date := public.seat_json_date(p -> 'due_date', 'วันครบกำหนด');
  end if;
  if v_create or p ? 'status' then
    n.status := coalesce(public.seat_json_enum(p -> 'status', 'สถานะ', array['todo', 'doing', 'done', 'skip']), 'todo');
  end if;
  if p ? 'note' then
    n.note := public.seat_json_text(p -> 'note', 'หมายเหตุ', 0, 1000);
  end if;
  n.done_at := case when n.status = 'done' then coalesce(r.done_at, now()) end;

  if v_create then
    perform public.wplan_check_limit((select count(*) from public.wplan_tasks as x where x.event_id = e.id) + 1, 500,
                                     'รายการในเช็คลิสต์');
    begin
      insert into public.wplan_tasks as x (event_id, client_id, period, title, category_id, owner, owner_other, due_date,
                                           status, note, sort, done_at, created_by, updated_by)
      values (e.id, v_client, n.period, n.title, n.category_id, n.owner, n.owner_other, n.due_date, n.status, n.note,
              coalesce((select max(y.sort) from public.wplan_tasks as y where y.event_id = e.id and y.period = n.period), 0) + 10,
              n.done_at, v_uid, v_uid)
      returning x.* into r;
    exception when unique_violation then
      select x.* into r from public.wplan_tasks as x where x.client_id = v_client;
      if not found then
        raise;
      end if;
      if r.event_id <> e.id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return public.wplan_result(e, public.wplan_task_json(r, e.event_date, v_today), true);
    end;
    perform public.wplan_log(e.id, 'task', r.id, 'create', jsonb_build_object('title', r.title, 'period', r.period), false);
    return public.wplan_result(e, public.wplan_task_json(r, e.event_date, v_today), false);
  end if;

  if n.period is distinct from r.period then
    n.sort := coalesce((select max(y.sort) from public.wplan_tasks as y where y.event_id = e.id and y.period = n.period), 0) + 10;
  end if;
  v_diff := public.wplan_diff(to_jsonb(r), to_jsonb(n),
                              array['period', 'title', 'category_id', 'owner', 'owner_other', 'due_date', 'status', 'note']);
  if v_diff = '{}'::jsonb then
    return public.wplan_result(e, public.wplan_task_json(r, e.event_date, v_today), false);
  end if;
  update public.wplan_tasks as x
     set period = n.period, title = n.title, category_id = n.category_id, owner = n.owner, owner_other = n.owner_other,
         due_date = n.due_date, status = n.status, note = n.note, sort = n.sort, done_at = n.done_at, updated_by = v_uid
   where x.id = r.id
   returning x.* into r;
  perform public.wplan_log(e.id, 'task', r.id, 'update', v_diff, false);
  return public.wplan_result(e, public.wplan_task_json(r, e.event_date, v_today), false);
end;
$$;

-- 8. เวนเดอร์ (ราคาที่เสนอ = ยอดเงิน: ส่งคีย์ price มา = ต้องเห็นยอดเงิน)
create or replace function public.wplan_save_vendor(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  r public.wplan_vendors;
  n public.wplan_vendors;
  v_client uuid;
  v_id uuid;
  v_create boolean;
  v_diff jsonb;
  v_mdiff jsonb;
begin
  v_uid := public.seat_require(false);
  select x.client_id, x.id into v_client, v_id from public.wplan_ref(p) as x;
  v_create := v_client is not null;
  if v_create then
    select x.* into r from public.wplan_vendors as x where x.client_id = v_client;
    if found then
      if r.event_id is distinct from p_event_id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      e := public.wplan_ctx(r.event_id, false, false);
      return public.wplan_result(e, public.wplan_vendor_json(r, public.wplan_can_money(e.id)), true);
    end if;
    e := public.wplan_ctx(p_event_id, true, p ? 'price');
    -- เข้าคิวต่องานก่อนนับเพดาน แล้วดูอีกครั้งว่า client_id นี้บันทึกไปแล้วระหว่างรอหรือยัง
    perform public.wplan_lock_book(e.id);
    select x.* into r from public.wplan_vendors as x where x.client_id = v_client;
    if found then
      if r.event_id <> e.id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return public.wplan_result(e, public.wplan_vendor_json(r, public.wplan_can_money(e.id)), true);
    end if;
  else
    select x.* into r from public.wplan_vendors as x where x.id = v_id;
    if not found then
      raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
    end if;
    if r.event_id is distinct from p_event_id then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    e := public.wplan_ctx(p_event_id, true, p ? 'price');
    select x.* into r from public.wplan_vendors as x where x.id = v_id for update;
    if not found then
      raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
    end if;
    perform public.seat_check_version(r.updated_at, p ->> 'updated_at');
    n := r;
  end if;

  if v_create or p ? 'name' then
    n.name := public.seat_json_text(p -> 'name', 'ชื่อเวนเดอร์', 1, 120);
  end if;
  if p ? 'contact_name' then
    n.contact_name := public.seat_json_text(p -> 'contact_name', 'ชื่อผู้ติดต่อ', 0, 120);
  end if;
  if p ? 'category_id' then
    n.category_id := public.wplan_check_category(e.id, public.wplan_json_id(p -> 'category_id'));
  end if;
  if v_create or p ? 'status' then
    n.status := coalesce(public.seat_json_enum(p -> 'status', 'สถานะเวนเดอร์',
                                               array['contacted', 'meeting', 'quote', 'booked', 'declined']), 'contacted');
  end if;
  if p ? 'address' then
    n.address := public.seat_json_text(p -> 'address', 'ที่อยู่', 0, 300);
  end if;
  if p ? 'phone' then
    n.phone := public.seat_json_phone(p -> 'phone', 'เบอร์โทร');
  end if;
  if p ? 'website' then
    n.website := public.wplan_json_web(p -> 'website', 'เว็บไซต์');
  end if;
  if p ? 'line_id' then
    n.line_id := public.seat_json_text(p -> 'line_id', 'LINE ID', 0, 100);
  end if;
  if p ? 'capacity' then
    n.capacity := public.seat_json_int(p -> 'capacity', 'จำนวนแขกที่รองรับ', 0, 100000);
  end if;
  if p ? 'price' then
    n.price := public.seat_json_money(p -> 'price', 'ราคาที่เสนอ', 100000000);
  end if;
  if p ? 'note' then
    n.note := public.seat_json_text(p -> 'note', 'หมายเหตุ', 0, 1000);
  end if;

  if v_create then
    perform public.wplan_check_limit((select count(*) from public.wplan_vendors as x where x.event_id = e.id) + 1, 300, 'เวนเดอร์');
    begin
      insert into public.wplan_vendors as x (event_id, client_id, name, contact_name, category_id, status, address, phone,
                                             website, line_id, capacity, price, note, sort, created_by, updated_by)
      values (e.id, v_client, n.name, n.contact_name, n.category_id, n.status, n.address, n.phone, n.website, n.line_id,
              n.capacity, n.price, n.note,
              coalesce((select max(y.sort) from public.wplan_vendors as y where y.event_id = e.id), 0) + 10, v_uid, v_uid)
      returning x.* into r;
    exception when unique_violation then
      select x.* into r from public.wplan_vendors as x where x.client_id = v_client;
      if not found then
        raise;
      end if;
      if r.event_id <> e.id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return public.wplan_result(e, public.wplan_vendor_json(r, public.wplan_can_money(e.id)), true);
    end;
    perform public.wplan_log(e.id, 'vendor', r.id, 'create',
                             jsonb_build_object('name', r.name, 'status', r.status, 'category_id', r.category_id), false);
    if r.price is not null then
      perform public.wplan_log(e.id, 'vendor', r.id, 'create', jsonb_build_object('name', r.name, 'price', r.price), true);
    end if;
    return public.wplan_result(e, public.wplan_vendor_json(r, public.wplan_can_money(e.id)), false);
  end if;

  v_diff := public.wplan_diff(to_jsonb(r), to_jsonb(n),
                              array['name', 'contact_name', 'category_id', 'status', 'address', 'phone', 'website', 'line_id',
                                    'capacity', 'note']);
  v_mdiff := public.wplan_diff(to_jsonb(r), to_jsonb(n), array['price']);
  if v_diff = '{}'::jsonb and v_mdiff = '{}'::jsonb then
    return public.wplan_result(e, public.wplan_vendor_json(r, public.wplan_can_money(e.id)), false);
  end if;
  update public.wplan_vendors as x
     set name = n.name, contact_name = n.contact_name, category_id = n.category_id, status = n.status, address = n.address,
         phone = n.phone, website = n.website, line_id = n.line_id, capacity = n.capacity, price = n.price, note = n.note,
         updated_by = v_uid
   where x.id = r.id
   returning x.* into r;
  if v_diff <> '{}'::jsonb then
    perform public.wplan_log(e.id, 'vendor', r.id, 'update', v_diff, false);
  end if;
  if v_mdiff <> '{}'::jsonb then
    perform public.wplan_log(e.id, 'vendor', r.id, 'update', v_mdiff || jsonb_build_object('name', r.name), true);
  end if;
  return public.wplan_result(e, public.wplan_vendor_json(r, public.wplan_can_money(e.id)), false);
end;
$$;

-- 9. รายการจ่ายเงิน (ยอดเงิน) — แก้รายการที่ยกเลิกแล้วไม่ได้ ; สลิป/ใบเสร็จใช้ wplan_set_payment_file
create or replace function public.wplan_save_payment(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  r public.wplan_payments;
  n public.wplan_payments;
  ven public.wplan_vendors;
  v_client uuid;
  v_id uuid;
  v_create boolean;
  v_diff jsonb;
  v_today date := public.pos_bkk_today();
  v_paid boolean;
  v_pdate date;
  v_method text;
begin
  v_uid := public.seat_require(false);
  select x.client_id, x.id into v_client, v_id from public.wplan_ref(p) as x;
  if p ? 'slip_path' or p ? 'receipt_path' then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_create := v_client is not null;
  if v_create then
    select x.* into r from public.wplan_payments as x where x.client_id = v_client;
    if found then
      if r.event_id is distinct from p_event_id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      e := public.wplan_ctx(r.event_id, false, true);
      return public.wplan_result(e, public.wplan_payment_json(r, v_today), true);
    end if;
    e := public.wplan_ctx(p_event_id, true, true);
    -- เข้าคิวต่องานก่อนนับเพดาน แล้วดูอีกครั้งว่า client_id นี้บันทึกไปแล้วระหว่างรอหรือยัง
    perform public.wplan_lock_book(e.id);
    select x.* into r from public.wplan_payments as x where x.client_id = v_client;
    if found then
      if r.event_id <> e.id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return public.wplan_result(e, public.wplan_payment_json(r, v_today), true);
    end if;
  else
    select x.* into r from public.wplan_payments as x where x.id = v_id;
    if not found then
      raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
    end if;
    if r.event_id is distinct from p_event_id then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    e := public.wplan_ctx(p_event_id, true, true);
    select x.* into r from public.wplan_payments as x where x.id = v_id for update;
    if not found then
      raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
    end if;
    if r.cancelled_at is not null then
      raise exception 'รายการนี้ถูกยกเลิกแล้ว — กู้คืนก่อนจึงจะแก้ไขได้' using hint = 'payment_cancelled';
    end if;
    perform public.seat_check_version(r.updated_at, p ->> 'updated_at');
    n := r;
  end if;

  if v_create or p ? 'title' then
    n.title := public.seat_json_text(p -> 'title', 'ชื่อรายการ', 1, 200);
  end if;
  if p ? 'vendor_id' then
    ven := public.wplan_check_vendor(e.id, public.wplan_json_id(p -> 'vendor_id'));
    n.vendor_id := ven.id;
  end if;
  if p ? 'category_id' then
    n.category_id := public.wplan_check_category(e.id, public.wplan_json_id(p -> 'category_id'));
  elsif v_create and n.vendor_id is not null then
    n.category_id := ven.category_id;
  end if;
  if v_create or p ? 'amount' then
    n.amount := public.seat_json_money(p -> 'amount', 'ยอดเงิน', 100000000);
    if n.amount is null then
      raise exception 'กรุณาใส่ยอดเงิน';
    end if;
    if n.amount <= 0 then
      raise exception 'ยอดเงินต้องมากกว่า 0';
    end if;
  end if;
  if p ? 'due_date' then
    n.due_date := public.seat_json_date(p -> 'due_date', 'วันครบกำหนดจ่าย');
  end if;
  if p ? 'note' then
    n.note := public.seat_json_text(p -> 'note', 'หมายเหตุ', 0, 500);
  end if;
  -- จ่ายแล้ว/ยังไม่จ่าย: paid = true → วันที่จ่าย = ที่ส่งมา / วันเดิม / วันนี้ ; false → ล้างวันที่และวิธีจ่าย
  v_paid := public.seat_json_bool(p -> 'paid', 'สถานะการจ่าย');
  v_pdate := public.seat_json_date(p -> 'paid_date', 'วันที่จ่าย');
  v_method := public.seat_json_enum(p -> 'paid_method', 'วิธีจ่าย', array['cash', 'transfer', 'card', 'other']);
  if v_paid is true then
    n.paid_date := coalesce(v_pdate, r.paid_date, v_today);
    if p ? 'paid_method' then
      n.paid_method := v_method;
    end if;
  elsif v_paid is false then
    if v_pdate is not null or v_method is not null then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    n.paid_date := null;
    n.paid_method := null;
  else
    if p ? 'paid_date' and v_pdate is null and r.paid_date is not null then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    n.paid_date := coalesce(v_pdate, r.paid_date);
    if p ? 'paid_method' then
      n.paid_method := v_method;
    end if;
    if n.paid_date is null and n.paid_method is not null then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
  end if;
  if n.paid_date is distinct from r.paid_date and n.paid_date > v_today then
    raise exception 'วันที่จ่ายต้องไม่เลยวันนี้';
  end if;

  if v_create then
    perform public.wplan_check_limit((select count(*) from public.wplan_payments as x where x.event_id = e.id) + 1, 1000,
                                     'รายการจ่ายเงิน');
    begin
      insert into public.wplan_payments as x (event_id, client_id, title, vendor_id, category_id, amount, due_date, paid_date,
                                              paid_method, note, created_by, updated_by)
      values (e.id, v_client, n.title, n.vendor_id, n.category_id, n.amount, n.due_date, n.paid_date, n.paid_method, n.note,
              v_uid, v_uid)
      returning x.* into r;
    exception when unique_violation then
      select x.* into r from public.wplan_payments as x where x.client_id = v_client;
      if not found then
        raise;
      end if;
      if r.event_id <> e.id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return public.wplan_result(e, public.wplan_payment_json(r, v_today), true);
    end;
    perform public.wplan_log(e.id, 'payment', r.id, 'create', jsonb_build_object(
      'title', r.title, 'amount', r.amount, 'due_date', r.due_date, 'vendor_id', r.vendor_id, 'category_id', r.category_id,
      'paid_date', r.paid_date), true);
    return public.wplan_result(e, public.wplan_payment_json(r, v_today), false);
  end if;

  v_diff := public.wplan_diff(to_jsonb(r), to_jsonb(n),
                              array['title', 'vendor_id', 'category_id', 'amount', 'due_date', 'paid_date', 'paid_method', 'note']);
  if v_diff = '{}'::jsonb then
    return public.wplan_result(e, public.wplan_payment_json(r, v_today), false);
  end if;
  update public.wplan_payments as x
     set title = n.title, vendor_id = n.vendor_id, category_id = n.category_id, amount = n.amount, due_date = n.due_date,
         paid_date = n.paid_date, paid_method = n.paid_method, note = n.note, updated_by = v_uid
   where x.id = r.id
   returning x.* into r;
  perform public.wplan_log(e.id, 'payment', r.id, 'update', v_diff || jsonb_build_object('title', r.title), true);
  return public.wplan_result(e, public.wplan_payment_json(r, v_today), false);
end;
$$;

-- 10. ยกเลิก / กู้คืนรายการจ่าย (ยอดเงิน ; กู้คืน = ผู้จัดการ) — กดซ้ำ = ได้ผลเดิม
create or replace function public.wplan_set_payment_cancelled(p_id uuid, p_cancelled boolean, p_reason text, p_updated_at text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  r public.wplan_payments;
  v_reason text;
  v_old text;
  v_today date := public.pos_bkk_today();
begin
  v_uid := public.seat_require(false);
  if p_id is null or p_cancelled is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  select x.* into r from public.wplan_payments as x where x.id = p_id;
  if not found then
    raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
  end if;
  e := public.wplan_ctx(r.event_id, true, true);
  if not p_cancelled and not public.seat_manager() then
    raise exception 'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น' using errcode = '42501';
  end if;
  v_reason := public.seat_reason(p_reason, case when p_cancelled then 'เหตุผลที่ยกเลิกรายการ' else 'เหตุผลที่กู้คืนรายการ' end);
  select x.* into r from public.wplan_payments as x where x.id = p_id for update;
  if p_cancelled then
    if r.cancelled_at is not null then
      return public.wplan_result(e, public.wplan_payment_json(r, v_today), true);
    end if;
    perform public.seat_check_version(r.updated_at, p_updated_at);
    update public.wplan_payments as x
       set cancelled_at = now(), cancelled_by = v_uid, cancel_reason = v_reason, updated_by = v_uid
     where x.id = r.id
     returning x.* into r;
    perform public.wplan_log(e.id, 'payment', r.id, 'cancel',
                             jsonb_build_object('title', r.title, 'amount', r.amount, 'reason', v_reason), true);
  else
    if r.cancelled_at is null then
      return public.wplan_result(e, public.wplan_payment_json(r, v_today), true);
    end if;
    perform public.seat_check_version(r.updated_at, p_updated_at);
    v_old := r.cancel_reason;
    update public.wplan_payments as x
       set cancelled_at = null, cancelled_by = null, cancel_reason = null, updated_by = v_uid
     where x.id = r.id
     returning x.* into r;
    perform public.wplan_log(e.id, 'payment', r.id, 'restore',
                             jsonb_build_object('title', r.title, 'amount', r.amount, 'reason', v_reason, 'old_reason', v_old), true);
  end if;
  return public.wplan_result(e, public.wplan_payment_json(r, v_today), false);
end;
$$;

-- 11. แนบ/เอาออกรูปสลิป-ใบเสร็จ (ไฟล์ต้องอัปโหลดเข้า wplan-files ใต้รหัสงานนี้แล้ว)
create or replace function public.wplan_set_payment_file(p_id uuid, p_slot text, p_path text, p_updated_at text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  r public.wplan_payments;
  v_path text;
  v_old text;
  v_today date := public.pos_bkk_today();
begin
  v_uid := public.seat_require(false);
  if p_id is null or p_slot is null or p_slot not in ('slip', 'receipt') then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  select x.* into r from public.wplan_payments as x where x.id = p_id;
  if not found then
    raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
  end if;
  e := public.wplan_ctx(r.event_id, true, true);
  v_path := nullif(btrim(coalesce(p_path, '')), '');
  if v_path is not null then
    if v_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'
       or v_path !~* '\.(jpe?g|png|webp)$'
       or split_part(v_path, '/', 1) <> r.event_id::text then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
  end if;
  select x.* into r from public.wplan_payments as x where x.id = p_id for update;
  if r.cancelled_at is not null then
    raise exception 'รายการนี้ถูกยกเลิกแล้ว — กู้คืนก่อนจึงจะแก้ไขได้' using hint = 'payment_cancelled';
  end if;
  v_old := case p_slot when 'slip' then r.slip_path else r.receipt_path end;
  if v_old is not distinct from v_path then
    return public.wplan_result(e, public.wplan_payment_json(r, v_today), true);
  end if;
  perform public.seat_check_version(r.updated_at, p_updated_at);
  if v_path is not null
     and not exists (select 1 from storage.objects as o where o.bucket_id = 'wplan-files' and o.name = v_path) then
    raise exception 'ไม่พบไฟล์ที่อัปโหลด — แนบรูปใหม่อีกครั้ง' using hint = 'file_missing';
  end if;
  if p_slot = 'slip' then
    update public.wplan_payments as x set slip_path = v_path, updated_by = v_uid where x.id = r.id returning x.* into r;
  else
    update public.wplan_payments as x set receipt_path = v_path, updated_by = v_uid where x.id = r.id returning x.* into r;
  end if;
  perform public.wplan_log(e.id, 'payment', r.id, 'file',
                           jsonb_build_object('slot', p_slot, 'set', v_path is not null, 'title', r.title), true);
  return public.wplan_result(e, public.wplan_payment_json(r, v_today), false);
end;
$$;

-- 12. ลำดับงานวันจริง
create or replace function public.wplan_save_timeline(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  r public.wplan_timeline;
  n public.wplan_timeline;
  v_client uuid;
  v_id uuid;
  v_create boolean;
  v_diff jsonb;
begin
  v_uid := public.seat_require(false);
  select x.client_id, x.id into v_client, v_id from public.wplan_ref(p) as x;
  v_create := v_client is not null;
  if v_create then
    select x.* into r from public.wplan_timeline as x where x.client_id = v_client;
    if found then
      if r.event_id is distinct from p_event_id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      e := public.wplan_ctx(r.event_id, false, false);
      return public.wplan_result(e, public.wplan_timeline_json(r), true);
    end if;
    e := public.wplan_ctx(p_event_id, true, false);
    -- เข้าคิวต่องานก่อนนับเพดาน แล้วดูอีกครั้งว่า client_id นี้บันทึกไปแล้วระหว่างรอหรือยัง
    perform public.wplan_lock_book(e.id);
    select x.* into r from public.wplan_timeline as x where x.client_id = v_client;
    if found then
      if r.event_id <> e.id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return public.wplan_result(e, public.wplan_timeline_json(r), true);
    end if;
  else
    select x.* into r from public.wplan_timeline as x where x.id = v_id;
    if not found then
      raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
    end if;
    if r.event_id is distinct from p_event_id then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    e := public.wplan_ctx(p_event_id, true, false);
    select x.* into r from public.wplan_timeline as x where x.id = v_id for update;
    if not found then
      raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
    end if;
    perform public.seat_check_version(r.updated_at, p ->> 'updated_at');
    n := r;
  end if;

  if p ? 'time_at' then
    n.time_at := public.seat_json_time(p -> 'time_at', 'เวลาเริ่ม');
  end if;
  if p ? 'time_end' then
    n.time_end := public.seat_json_time(p -> 'time_end', 'เวลาจบ');
  end if;
  if v_create or p ? 'activity' then
    n.activity := public.seat_json_text(p -> 'activity', 'กิจกรรม', 1, 200);
  end if;
  if p ? 'person' then
    n.person := public.seat_json_text(p -> 'person', 'ผู้รับผิดชอบ', 0, 120);
  end if;
  if p ? 'phone' then
    n.phone := public.seat_json_phone(p -> 'phone', 'เบอร์โทร');
  end if;
  if p ? 'note' then
    n.note := public.seat_json_text(p -> 'note', 'หมายเหตุ', 0, 500);
  end if;

  if v_create then
    perform public.wplan_check_limit((select count(*) from public.wplan_timeline as x where x.event_id = e.id) + 1, 200,
                                     'รายการในลำดับงาน');
    begin
      insert into public.wplan_timeline as x (event_id, client_id, time_at, time_end, activity, person, phone, note,
                                              created_by, updated_by)
      values (e.id, v_client, n.time_at, n.time_end, n.activity, n.person, n.phone, n.note, v_uid, v_uid)
      returning x.* into r;
    exception when unique_violation then
      select x.* into r from public.wplan_timeline as x where x.client_id = v_client;
      if not found then
        raise;
      end if;
      if r.event_id <> e.id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return public.wplan_result(e, public.wplan_timeline_json(r), true);
    end;
    perform public.wplan_log(e.id, 'timeline', r.id, 'create',
                             jsonb_build_object('activity', r.activity, 'time_at', to_char(r.time_at, 'HH24:MI')), false);
    return public.wplan_result(e, public.wplan_timeline_json(r), false);
  end if;

  v_diff := public.wplan_diff(to_jsonb(r), to_jsonb(n), array['time_at', 'time_end', 'activity', 'person', 'phone', 'note']);
  if v_diff = '{}'::jsonb then
    return public.wplan_result(e, public.wplan_timeline_json(r), false);
  end if;
  update public.wplan_timeline as x
     set time_at = n.time_at, time_end = n.time_end, activity = n.activity, person = n.person, phone = n.phone, note = n.note,
         updated_by = v_uid
   where x.id = r.id
   returning x.* into r;
  perform public.wplan_log(e.id, 'timeline', r.id, 'update', v_diff, false);
  return public.wplan_result(e, public.wplan_timeline_json(r), false);
end;
$$;

-- 13. ของที่ต้องเตรียม
create or replace function public.wplan_save_kit_item(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  r public.wplan_kit_items;
  n public.wplan_kit_items;
  v_client uuid;
  v_id uuid;
  v_create boolean;
  v_diff jsonb;
begin
  v_uid := public.seat_require(false);
  select x.client_id, x.id into v_client, v_id from public.wplan_ref(p) as x;
  v_create := v_client is not null;
  if v_create then
    select x.* into r from public.wplan_kit_items as x where x.client_id = v_client;
    if found then
      if r.event_id is distinct from p_event_id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      e := public.wplan_ctx(r.event_id, false, false);
      return public.wplan_result(e, public.wplan_kit_json(r), true);
    end if;
    e := public.wplan_ctx(p_event_id, true, false);
    -- เข้าคิวต่องานก่อนนับเพดาน แล้วดูอีกครั้งว่า client_id นี้บันทึกไปแล้วระหว่างรอหรือยัง
    perform public.wplan_lock_book(e.id);
    select x.* into r from public.wplan_kit_items as x where x.client_id = v_client;
    if found then
      if r.event_id <> e.id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return public.wplan_result(e, public.wplan_kit_json(r), true);
    end if;
  else
    select x.* into r from public.wplan_kit_items as x where x.id = v_id;
    if not found then
      raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
    end if;
    if r.event_id is distinct from p_event_id then
      raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
    end if;
    e := public.wplan_ctx(p_event_id, true, false);
    select x.* into r from public.wplan_kit_items as x where x.id = v_id for update;
    if not found then
      raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)' using hint = 'not_found';
    end if;
    perform public.seat_check_version(r.updated_at, p ->> 'updated_at');
    n := r;
  end if;

  if v_create or p ? 'grp' then
    n.grp := coalesce(public.seat_json_enum(p -> 'grp', 'หมวดของ',
                                            array['ceremony', 'attire', 'beauty', 'emergency', 'docs', 'reception', 'other']), 'other');
  end if;
  if v_create or p ? 'name' then
    n.name := public.seat_json_text(p -> 'name', 'ชื่อของ', 1, 120);
  end if;
  if p ? 'qty' then
    n.qty := public.seat_json_int(p -> 'qty', 'จำนวน', 1, 9999);
  end if;
  if v_create or p ? 'prepared' then
    n.prepared := coalesce(public.seat_json_bool(p -> 'prepared', 'สถานะเตรียมแล้ว'), false);
  end if;
  if p ? 'note' then
    n.note := public.seat_json_text(p -> 'note', 'หมายเหตุ', 0, 300);
  end if;

  if v_create then
    perform public.wplan_check_limit((select count(*) from public.wplan_kit_items as x where x.event_id = e.id) + 1, 500,
                                     'ของที่ต้องเตรียม');
    begin
      insert into public.wplan_kit_items as x (event_id, client_id, grp, name, qty, prepared, note, sort, created_by, updated_by)
      values (e.id, v_client, n.grp, n.name, n.qty, n.prepared, n.note,
              coalesce((select max(y.sort) from public.wplan_kit_items as y where y.event_id = e.id and y.grp = n.grp), 0) + 10,
              v_uid, v_uid)
      returning x.* into r;
    exception when unique_violation then
      select x.* into r from public.wplan_kit_items as x where x.client_id = v_client;
      if not found then
        raise;
      end if;
      if r.event_id <> e.id then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return public.wplan_result(e, public.wplan_kit_json(r), true);
    end;
    perform public.wplan_log(e.id, 'kit', r.id, 'create', jsonb_build_object('name', r.name, 'grp', r.grp), false);
    return public.wplan_result(e, public.wplan_kit_json(r), false);
  end if;

  if n.grp is distinct from r.grp then
    n.sort := coalesce((select max(y.sort) from public.wplan_kit_items as y where y.event_id = e.id and y.grp = n.grp), 0) + 10;
  end if;
  v_diff := public.wplan_diff(to_jsonb(r), to_jsonb(n), array['grp', 'name', 'qty', 'prepared', 'note']);
  if v_diff = '{}'::jsonb then
    return public.wplan_result(e, public.wplan_kit_json(r), false);
  end if;
  update public.wplan_kit_items as x
     set grp = n.grp, name = n.name, qty = n.qty, prepared = n.prepared, note = n.note, sort = n.sort, updated_by = v_uid
   where x.id = r.id
   returning x.* into r;
  perform public.wplan_log(e.id, 'kit', r.id, 'update', v_diff, false);
  return public.wplan_result(e, public.wplan_kit_json(r), false);
end;
$$;

-- 14. ลบ (หมวด/เช็คลิสต์/เวนเดอร์/ลำดับงาน/ของที่ต้องเตรียม) — รายการจ่ายเงินลบไม่ได้ (ยกเลิกแทน) ; ไม่พบ = ลบไปแล้ว
create or replace function public.wplan_delete(p_kind text, p_id uuid, p_updated_at text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.seat_events;
  v_event uuid;
  v_detail jsonb;
  c public.wplan_categories;
  t public.wplan_tasks;
  v public.wplan_vendors;
  l public.wplan_timeline;
  k public.wplan_kit_items;
  v_nt integer;
  v_nv integer;
  v_np integer;
  v_money boolean;
begin
  perform public.seat_require(false);
  if p_id is null or p_kind is null or p_kind not in ('category', 'task', 'vendor', 'timeline', 'kit') then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_event := case p_kind
               when 'category' then (select x.event_id from public.wplan_categories as x where x.id = p_id)
               when 'task' then (select x.event_id from public.wplan_tasks as x where x.id = p_id)
               when 'vendor' then (select x.event_id from public.wplan_vendors as x where x.id = p_id)
               when 'timeline' then (select x.event_id from public.wplan_timeline as x where x.id = p_id)
               else (select x.event_id from public.wplan_kit_items as x where x.id = p_id)
             end;
  if v_event is null then
    return jsonb_build_object('kind', p_kind, 'id', p_id, 'already', true, 'summary', null);
  end if;
  e := public.wplan_ctx(v_event, true, false);
  -- ไม่เห็นยอดเงิน = ข้อความปฏิเสธต้องไม่บอกจำนวนรายการจ่าย / ว่ามีงบหรือราคา (ข้อมูลที่ wplan_get ซ่อนไว้)
  v_money := public.wplan_can_money(e.id);

  if p_kind = 'category' then
    select x.* into c from public.wplan_categories as x where x.id = p_id for update;
    if not found then
      return jsonb_build_object('kind', p_kind, 'id', p_id, 'already', true, 'summary', null);
    end if;
    perform public.seat_check_version(c.updated_at, p_updated_at);
    select count(*)::integer into v_nt from public.wplan_tasks as x where x.event_id = e.id and x.category_id = c.id;
    select count(*)::integer into v_nv from public.wplan_vendors as x where x.event_id = e.id and x.category_id = c.id;
    select count(*)::integer into v_np from public.wplan_payments as x where x.event_id = e.id and x.category_id = c.id;
    if v_money then
      if v_nt + v_nv + v_np > 0 then
        raise exception 'หมวดนี้ยังมีรายการใช้อยู่ (เช็คลิสต์ % · เวนเดอร์ % · รายการจ่ายเงิน %) — ย้ายรายการออกหรือซ่อนหมวดแทน',
          v_nt, v_nv, v_np using hint = 'category_in_use';
      end if;
    elsif v_nt + v_nv > 0 then
      -- ไม่เห็นยอดเงิน: บอกเฉพาะจำนวนที่ตัวเองเห็น (ไม่บอกจำนวนรายการจ่าย)
      raise exception 'หมวดนี้ยังมีรายการใช้อยู่ (เช็คลิสต์ % · เวนเดอร์ %) — ย้ายรายการออกหรือซ่อนหมวดแทน',
        v_nt, v_nv using hint = 'category_in_use';
    elsif v_np > 0 or c.budget_mode <> 'none' then
      -- ไม่เห็นยอดเงิน + หมวดมีรายการจ่าย/งบ: ข้อความกลางๆ ข้อความเดียว (ไม่บอกว่ามีรายการจ่ายกี่รายการ หรือมีงบหรือไม่)
      raise exception 'หมวดนี้ยังมีรายการใช้อยู่ — ย้ายรายการออกหรือซ่อนหมวดแทน' using hint = 'category_in_use';
    end if;
    delete from public.wplan_categories as x where x.id = c.id;
    v_detail := jsonb_build_object('name', c.name);
  elsif p_kind = 'task' then
    select x.* into t from public.wplan_tasks as x where x.id = p_id for update;
    if not found then
      return jsonb_build_object('kind', p_kind, 'id', p_id, 'already', true, 'summary', null);
    end if;
    perform public.seat_check_version(t.updated_at, p_updated_at);
    delete from public.wplan_tasks as x where x.id = t.id;
    v_detail := jsonb_build_object('title', t.title, 'period', t.period);
  elsif p_kind = 'vendor' then
    select x.* into v from public.wplan_vendors as x where x.id = p_id for update;
    if not found then
      return jsonb_build_object('kind', p_kind, 'id', p_id, 'already', true, 'summary', null);
    end if;
    perform public.seat_check_version(v.updated_at, p_updated_at);
    if v_money then
      if exists (select 1 from public.wplan_payments as x where x.event_id = e.id and x.vendor_id = v.id) then
        raise exception 'เวนเดอร์นี้มีรายการจ่ายเงินอยู่ — เปลี่ยนสถานะเป็น "ไม่เลือก" แทนการลบ' using hint = 'vendor_in_use';
      end if;
    elsif v.price is not null
          or exists (select 1 from public.wplan_payments as x where x.event_id = e.id and x.vendor_id = v.id) then
      -- ไม่เห็นยอดเงิน + เวนเดอร์มีรายการจ่าย/ราคา: ข้อความกลางๆ ข้อความเดียว (ไม่บอกว่าเป็นรายการจ่ายหรือราคา)
      raise exception 'เวนเดอร์นี้ยังมีข้อมูลที่ผูกอยู่ — เปลี่ยนสถานะเป็น "ไม่เลือก" แทนการลบ' using hint = 'vendor_in_use';
    end if;
    delete from public.wplan_vendors as x where x.id = v.id;
    v_detail := jsonb_build_object('name', v.name, 'status', v.status);
  elsif p_kind = 'timeline' then
    select x.* into l from public.wplan_timeline as x where x.id = p_id for update;
    if not found then
      return jsonb_build_object('kind', p_kind, 'id', p_id, 'already', true, 'summary', null);
    end if;
    perform public.seat_check_version(l.updated_at, p_updated_at);
    delete from public.wplan_timeline as x where x.id = l.id;
    v_detail := jsonb_build_object('activity', l.activity, 'time_at', to_char(l.time_at, 'HH24:MI'));
  else
    select x.* into k from public.wplan_kit_items as x where x.id = p_id for update;
    if not found then
      return jsonb_build_object('kind', p_kind, 'id', p_id, 'already', true, 'summary', null);
    end if;
    perform public.seat_check_version(k.updated_at, p_updated_at);
    delete from public.wplan_kit_items as x where x.id = k.id;
    v_detail := jsonb_build_object('name', k.name, 'grp', k.grp);
  end if;
  perform public.wplan_log(e.id, p_kind, p_id, 'delete', v_detail, false);
  return jsonb_build_object('kind', p_kind, 'id', p_id, 'already', false,
                            'summary', public.wplan_summary(e, v_money));
end;
$$;

-- 15. เรียงลำดับ (หมวดทั้งงาน / เช็คลิสต์ 1 ช่วงเวลา / ของที่ต้องเตรียม 1 หมวด) — รายการต้องครบชุดเดียวกับในฐานข้อมูล
create or replace function public.wplan_reorder(p_event_id uuid, p_kind text, p_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  v_n integer;
  v_scope text;
  v_changed integer := 0;
  v_rows jsonb;
begin
  v_uid := public.seat_require(false);
  v_n := coalesce(array_length(p_ids, 1), 0);
  if p_kind is null or p_kind not in ('category', 'task', 'kit') or v_n < 1 or v_n > 500
     or array_position(p_ids, null) is not null
     or (select count(distinct u.x) from unnest(p_ids) as u(x)) <> v_n then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  e := public.wplan_ctx(p_event_id, true, false);

  if p_kind = 'category' then
    perform 1 from public.wplan_categories as x where x.event_id = e.id order by x.id for update;
    if (select count(*) from public.wplan_categories as x where x.event_id = e.id) <> v_n
       or (select count(*) from public.wplan_categories as x where x.event_id = e.id and x.id = any (p_ids)) <> v_n then
      raise exception 'รายการเปลี่ยนไปแล้วจากเครื่องอื่น กรุณาโหลดใหม่' using hint = 'stale_list';
    end if;
    update public.wplan_categories as x
       set sort = o.ord * 10, updated_by = v_uid
      from unnest(p_ids) with ordinality as o(id, ord)
     where x.id = o.id and x.sort <> o.ord * 10;
    get diagnostics v_changed = row_count;
    select jsonb_agg(jsonb_build_object('id', x.id, 'sort', x.sort, 'updated_at', x.updated_at) order by x.sort, x.name, x.created_at)
      into v_rows
      from public.wplan_categories as x where x.event_id = e.id;
    if v_changed > 0 then
      perform public.wplan_log(e.id, 'category', null, 'reorder', jsonb_build_object('count', v_n), false);
    end if;
  elsif p_kind = 'task' then
    select x.period into v_scope from public.wplan_tasks as x where x.id = p_ids[1] and x.event_id = e.id;
    if v_scope is null then
      raise exception 'รายการเปลี่ยนไปแล้วจากเครื่องอื่น กรุณาโหลดใหม่' using hint = 'stale_list';
    end if;
    perform 1 from public.wplan_tasks as x where x.event_id = e.id and x.period = v_scope order by x.id for update;
    if (select count(*) from public.wplan_tasks as x where x.event_id = e.id and x.period = v_scope) <> v_n
       or (select count(*) from public.wplan_tasks as x
            where x.event_id = e.id and x.period = v_scope and x.id = any (p_ids)) <> v_n then
      raise exception 'รายการเปลี่ยนไปแล้วจากเครื่องอื่น กรุณาโหลดใหม่' using hint = 'stale_list';
    end if;
    update public.wplan_tasks as x
       set sort = o.ord * 10, updated_by = v_uid
      from unnest(p_ids) with ordinality as o(id, ord)
     where x.id = o.id and x.sort <> o.ord * 10;
    get diagnostics v_changed = row_count;
    select jsonb_agg(jsonb_build_object('id', x.id, 'sort', x.sort, 'updated_at', x.updated_at) order by x.sort, x.created_at)
      into v_rows
      from public.wplan_tasks as x where x.event_id = e.id and x.period = v_scope;
    if v_changed > 0 then
      perform public.wplan_log(e.id, 'task', null, 'reorder', jsonb_build_object('count', v_n, 'period', v_scope), false);
    end if;
  else
    select x.grp into v_scope from public.wplan_kit_items as x where x.id = p_ids[1] and x.event_id = e.id;
    if v_scope is null then
      raise exception 'รายการเปลี่ยนไปแล้วจากเครื่องอื่น กรุณาโหลดใหม่' using hint = 'stale_list';
    end if;
    perform 1 from public.wplan_kit_items as x where x.event_id = e.id and x.grp = v_scope order by x.id for update;
    if (select count(*) from public.wplan_kit_items as x where x.event_id = e.id and x.grp = v_scope) <> v_n
       or (select count(*) from public.wplan_kit_items as x
            where x.event_id = e.id and x.grp = v_scope and x.id = any (p_ids)) <> v_n then
      raise exception 'รายการเปลี่ยนไปแล้วจากเครื่องอื่น กรุณาโหลดใหม่' using hint = 'stale_list';
    end if;
    update public.wplan_kit_items as x
       set sort = o.ord * 10, updated_by = v_uid
      from unnest(p_ids) with ordinality as o(id, ord)
     where x.id = o.id and x.sort <> o.ord * 10;
    get diagnostics v_changed = row_count;
    select jsonb_agg(jsonb_build_object('id', x.id, 'sort', x.sort, 'updated_at', x.updated_at) order by x.sort, x.created_at)
      into v_rows
      from public.wplan_kit_items as x where x.event_id = e.id and x.grp = v_scope;
    if v_changed > 0 then
      perform public.wplan_log(e.id, 'kit', null, 'reorder', jsonb_build_object('count', v_n, 'grp', v_scope), false);
    end if;
  end if;
  return jsonb_build_object('kind', p_kind, 'rows', coalesce(v_rows, '[]'::jsonb));
end;
$$;

-- 16. นำเข้าจากชีต / เพิ่มรายการเริ่มต้น (dry_run = ตรวจอย่างเดียว ไม่บันทึก) — มีแถวผิด = ไม่บันทึกอะไรเลย
create or replace function public.wplan_import(p_event_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  e public.seat_events;
  imp public.wplan_imports;
  v_kind text;
  v_rows jsonb;
  v_n integer;
  v_dry boolean;
  v_newcat_ok boolean;
  v_newven_ok boolean;
  v_client uuid;
  v_money boolean;
  v_today date := public.pos_bkk_today();
  v_seed jsonb := '{}'::jsonb;
  v_keys jsonb := '{}'::jsonb;
  v_bseed jsonb := '{}'::jsonb;
  v_bkeys jsonb := '{}'::jsonb;
  v_cat_seed jsonb := '{}'::jsonb;
  v_cat_name jsonb := '{}'::jsonb;
  v_cat_new jsonb := '[]'::jsonb;
  v_cat_new_norm jsonb := '{}'::jsonb;
  v_cat_new_seed jsonb := '{}'::jsonb;
  v_ven_name jsonb := '{}'::jsonb;
  v_ven_new jsonb := '[]'::jsonb;
  v_ven_new_norm jsonb := '{}'::jsonb;
  v_ok jsonb := '[]'::jsonb;
  v_out jsonb := '[]'::jsonb;
  v_cnt_ok integer := 0;
  v_cnt_dup integer := 0;
  v_cnt_err integer := 0;
  v_item jsonb;
  v_ord bigint;
  v_rowno integer;
  v_status text;
  v_msg text;
  v_exist uuid;
  v_rec jsonb;
  v_key text;
  v_sk text;
  v_cname text;
  v_ckey text;
  v_cn text;
  v_cat jsonb;
  v_vname text;
  v_vn text;
  v_ven jsonb;
  v_result jsonb;
  v_x jsonb;
  v_catmap jsonb := '{}'::jsonb;
  v_venmap jsonb := '{}'::jsonb;
  v_sorts jsonb;
  v_sort integer;
  v_newid uuid;
  v_created integer := 0;
  v_cats_created integer := 0;
  v_vens_created integer := 0;
  v_existing bigint;
begin
  v_uid := public.seat_require(false);
  if p is null or jsonb_typeof(p) <> 'object'
     or jsonb_typeof(p -> 'kind') is distinct from 'string'
     or not ((p ->> 'kind') = any (array['categories', 'tasks', 'vendors', 'payments', 'timeline', 'kit']))
     or jsonb_typeof(p -> 'dry_run') is distinct from 'boolean'
     or jsonb_typeof(p -> 'rows') is distinct from 'array'
     or coalesce(jsonb_typeof(p -> 'create_categories'), 'null') not in ('boolean', 'null')
     or coalesce(jsonb_typeof(p -> 'create_vendors'), 'null') not in ('boolean', 'null') then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  v_kind := p ->> 'kind';
  v_rows := p -> 'rows';
  v_n := jsonb_array_length(v_rows);
  v_dry := (p ->> 'dry_run')::boolean;
  v_newcat_ok := coalesce((p ->> 'create_categories')::boolean, false);
  v_newven_ok := coalesce((p ->> 'create_vendors')::boolean, false);
  v_client := public.wplan_json_id(p -> 'client_id');
  if not v_dry and v_client is null then
    raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  end if;
  if v_n < 1 or v_n > 500 then
    raise exception 'นำเข้าได้ครั้งละ 1–500 แถว' using hint = 'limit';
  end if;
  v_money := v_kind = 'payments'
             or (v_kind = 'vendors'
                 and exists (select 1 from jsonb_array_elements(v_rows) as t(i)
                              where jsonb_typeof(t.i) = 'object'
                                and (jsonb_typeof(t.i -> 'price') = 'number'
                                     or (jsonb_typeof(t.i -> 'price') = 'string' and btrim(t.i ->> 'price') <> ''))));

  -- ส่งซ้ำ (client_id เดิม) = ผลเดิม ไม่เพิ่มซ้ำ
  if not v_dry then
    select x.* into imp from public.wplan_imports as x where x.client_id = v_client;
    if found then
      if imp.event_id is distinct from p_event_id or imp.kind is distinct from v_kind then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      e := public.wplan_ctx(imp.event_id, false, imp.kind = 'payments');
      return imp.result || jsonb_build_object('already_imported', true,
                                              'summary', public.wplan_summary(e, public.wplan_can_money(e.id)));
    end if;
  end if;
  e := public.wplan_ctx(p_event_id, true, v_money);
  if not v_dry then
    -- เข้าคิวต่องาน (คิวเดียวกับการสร้างรายการทีละแถว — นับเพดาน/เทียบซ้ำจากข้อมูลล่าสุดเสมอ)
    perform public.wplan_lock_book(e.id);
    select x.* into imp from public.wplan_imports as x where x.client_id = v_client;
    if found then
      if imp.event_id is distinct from e.id or imp.kind is distinct from v_kind then
        raise exception 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
      end if;
      return imp.result || jsonb_build_object('already_imported', true,
                                              'summary', public.wplan_summary(e, public.wplan_can_money(e.id)));
    end if;
  end if;

  -- รายการที่มีอยู่แล้ว (เทียบรายการซ้ำ)
  if v_kind = 'categories' then
    select coalesce(jsonb_object_agg(x.seed_key, x.id), '{}'::jsonb) into v_seed
      from public.wplan_categories as x where x.event_id = e.id and x.seed_key is not null;
    select coalesce(jsonb_object_agg(s.k, s.id), '{}'::jsonb) into v_keys
      from (select distinct on (s0.k) s0.k, s0.id
              from (select public.wplan_norm(x.name) as k, x.id, x.sort, x.created_at
                      from public.wplan_categories as x where x.event_id = e.id) as s0
             order by s0.k, s0.sort, s0.created_at) as s;
  elsif v_kind = 'tasks' then
    select coalesce(jsonb_object_agg(x.seed_key, x.id), '{}'::jsonb) into v_seed
      from public.wplan_tasks as x where x.event_id = e.id and x.seed_key is not null;
    select coalesce(jsonb_object_agg(s.k, s.id), '{}'::jsonb) into v_keys
      from (select distinct on (s0.k) s0.k, s0.id
              from (select x.period || '|' || public.wplan_norm(x.title) as k, x.id, x.sort, x.created_at
                      from public.wplan_tasks as x where x.event_id = e.id) as s0
             order by s0.k, s0.sort, s0.created_at) as s;
  elsif v_kind = 'vendors' then
    select coalesce(jsonb_object_agg(s.k, s.id), '{}'::jsonb) into v_keys
      from (select distinct on (s0.k) s0.k, s0.id
              from (select public.wplan_norm(x.name) as k, x.id, x.sort, x.created_at
                      from public.wplan_vendors as x where x.event_id = e.id) as s0
             order by s0.k, s0.sort, s0.created_at) as s;
  elsif v_kind = 'payments' then
    select coalesce(jsonb_object_agg(s.k, s.id), '{}'::jsonb) into v_keys
      from (select distinct on (s0.k) s0.k, s0.id
              from (select public.wplan_norm(x.title) || '|' || round(x.amount, 2)::text || '|'
                           || coalesce(to_char(x.due_date, 'YYYY-MM-DD'), '') as k, x.id, x.created_at
                      from public.wplan_payments as x where x.event_id = e.id and x.cancelled_at is null) as s0
             order by s0.k, s0.created_at, s0.id) as s;
  elsif v_kind = 'timeline' then
    select coalesce(jsonb_object_agg(x.seed_key, x.id), '{}'::jsonb) into v_seed
      from public.wplan_timeline as x where x.event_id = e.id and x.seed_key is not null;
    select coalesce(jsonb_object_agg(s.k, s.id), '{}'::jsonb) into v_keys
      from (select distinct on (s0.k) s0.k, s0.id
              from (select coalesce(to_char(x.time_at, 'HH24:MI'), '') || '|' || public.wplan_norm(x.activity) as k, x.id, x.created_at
                      from public.wplan_timeline as x where x.event_id = e.id) as s0
             order by s0.k, s0.created_at, s0.id) as s;
  else
    select coalesce(jsonb_object_agg(x.seed_key, x.id), '{}'::jsonb) into v_seed
      from public.wplan_kit_items as x where x.event_id = e.id and x.seed_key is not null;
    select coalesce(jsonb_object_agg(s.k, s.id), '{}'::jsonb) into v_keys
      from (select distinct on (s0.k) s0.k, s0.id
              from (select x.grp || '|' || public.wplan_norm(x.name) as k, x.id, x.sort, x.created_at
                      from public.wplan_kit_items as x where x.event_id = e.id) as s0
             order by s0.k, s0.sort, s0.created_at) as s;
  end if;
  if v_kind in ('tasks', 'vendors', 'payments') then
    select coalesce(jsonb_object_agg(x.seed_key, x.id), '{}'::jsonb) into v_cat_seed
      from public.wplan_categories as x where x.event_id = e.id and x.seed_key is not null;
    select coalesce(jsonb_object_agg(s.k, s.id), '{}'::jsonb) into v_cat_name
      from (select distinct on (s0.k) s0.k, s0.id
              from (select public.wplan_norm(x.name) as k, x.id, x.sort, x.created_at
                      from public.wplan_categories as x where x.event_id = e.id) as s0
             order by s0.k, s0.sort, s0.created_at) as s;
  end if;
  if v_kind = 'payments' then
    select coalesce(jsonb_object_agg(s.k, jsonb_build_object('id', s.id, 'category_id', s.category_id)), '{}'::jsonb)
      into v_ven_name
      from (select distinct on (s0.k) s0.k, s0.id, s0.category_id
              from (select public.wplan_norm(x.name) as k, x.id, x.category_id, x.sort, x.created_at
                      from public.wplan_vendors as x where x.event_id = e.id) as s0
             order by s0.k, s0.sort, s0.created_at) as s;
  end if;

  -- ตรวจทีละแถว (แถวผิดไม่ทำให้แถวอื่นหยุด — ส่งผลตรวจกลับทุกแถว)
  for v_item, v_ord in select t.i, t.o from jsonb_array_elements(v_rows) with ordinality as t(i, o) order by t.o loop
    v_rowno := v_ord::integer;
    v_status := 'ok';
    v_msg := null;
    v_exist := null;
    begin
      if jsonb_typeof(v_item) = 'object' and v_item ? 'row' then
        v_rowno := coalesce(public.seat_json_int(v_item -> 'row', 'เลขแถว', 1, 1000000), v_ord::integer);
      end if;
      v_rec := public.wplan_import_row(v_kind, v_item, v_today);
      v_sk := v_rec ->> 'seed_key';
      v_key := v_rec ->> 'key';
      if v_sk is not null and v_seed ? v_sk then
        v_status := 'duplicate';
        v_exist := (v_seed ->> v_sk)::uuid;
        v_msg := 'มีรายการนี้อยู่แล้ว';
      elsif v_sk is not null and v_bseed ? v_sk then
        v_status := 'duplicate';
        v_msg := 'ซ้ำกับแถวที่ ' || (v_bseed ->> v_sk);
      elsif v_keys ? v_key then
        v_status := 'duplicate';
        v_exist := (v_keys ->> v_key)::uuid;
        v_msg := 'มีรายการนี้อยู่แล้ว';
      elsif v_bkeys ? v_key then
        v_status := 'duplicate';
        v_msg := 'ซ้ำกับแถวที่ ' || (v_bkeys ->> v_key);
      end if;
      if v_status = 'ok' then
        -- หมวด: รหัสหมวดเริ่มต้นก่อน (หมวดที่ถูกเปลี่ยนชื่อยังจับคู่ได้) → ชื่อ → หมวดใหม่
        if v_kind in ('tasks', 'vendors', 'payments') then
          v_cat := null;
          v_cname := v_rec ->> 'category';
          v_ckey := v_rec ->> 'category_key';
          v_cn := null;
          if v_ckey is not null and v_cat_seed ? v_ckey then
            v_cat := jsonb_build_object('id', v_cat_seed -> v_ckey);
          elsif v_ckey is not null and v_cat_new_seed ? v_ckey then
            v_cn := v_cat_new_seed ->> v_ckey;
          elsif v_cname is not null then
            v_cn := public.wplan_norm(v_cname);
            if v_cat_name ? v_cn then
              v_cat := jsonb_build_object('id', v_cat_name -> v_cn);
              v_cn := null;
            elsif not (v_cat_new_norm ? v_cn) then
              v_cat_new := v_cat_new || jsonb_build_array(jsonb_build_object(
                'norm', v_cn, 'name', v_cname,
                'seed_key', case when v_ckey is not null and not (v_cat_seed ? v_ckey) and not (v_cat_new_seed ? v_ckey)
                                 then v_ckey end));
              v_cat_new_norm := v_cat_new_norm || jsonb_build_object(v_cn, v_cname);
              if v_ckey is not null and not (v_cat_seed ? v_ckey) and not (v_cat_new_seed ? v_ckey) then
                v_cat_new_seed := v_cat_new_seed || jsonb_build_object(v_ckey, v_cn);
              end if;
            end if;
          elsif v_ckey is not null then
            raise exception 'ไม่พบหมวด "%"', v_ckey;
          end if;
          if v_cn is not null then
            if not v_newcat_ok then
              raise exception 'ไม่พบหมวด "%"', v_cat_new_norm ->> v_cn;
            end if;
            v_cat := jsonb_build_object('new', v_cn);
          end if;
          v_rec := v_rec || jsonb_build_object('cat', v_cat);
        end if;
        -- เวนเดอร์ของรายการจ่าย: ชื่อ → ที่มีอยู่ (ไม่ระบุหมวด = ใช้หมวดของเวนเดอร์) → เวนเดอร์ใหม่ (สถานะจองแล้ว)
        if v_kind = 'payments' then
          v_ven := null;
          v_vname := v_rec ->> 'vendor';
          if v_vname is not null then
            v_vn := public.wplan_norm(v_vname);
            if v_ven_name ? v_vn then
              v_ven := jsonb_build_object('id', v_ven_name -> v_vn -> 'id');
              if v_cat is null and (v_ven_name -> v_vn ->> 'category_id') is not null then
                v_cat := jsonb_build_object('id', v_ven_name -> v_vn -> 'category_id');
                v_rec := v_rec || jsonb_build_object('cat', v_cat);
              end if;
            else
              if not (v_ven_new_norm ? v_vn) then
                v_ven_new := v_ven_new || jsonb_build_array(jsonb_build_object('norm', v_vn, 'name', v_vname, 'cat', v_cat));
                v_ven_new_norm := v_ven_new_norm || jsonb_build_object(v_vn, v_vname);
              end if;
              if not v_newven_ok then
                raise exception 'ไม่พบเวนเดอร์ "%"', v_vname;
              end if;
              v_ven := jsonb_build_object('new', v_vn);
              -- แถวที่ไม่ระบุหมวด = ใช้หมวดของเวนเดอร์ใหม่ (หมวดจากแถวแรกที่สร้างเวนเดอร์นี้)
              if v_cat is null then
                select t.x -> 'cat' into v_cat
                  from jsonb_array_elements(v_ven_new) as t(x)
                 where t.x ->> 'norm' = v_vn and jsonb_typeof(t.x -> 'cat') = 'object';
                if v_cat is not null then
                  v_rec := v_rec || jsonb_build_object('cat', v_cat);
                end if;
              end if;
            end if;
          end if;
          v_rec := v_rec || jsonb_build_object('ven', v_ven);
        end if;
        v_bkeys := v_bkeys || jsonb_build_object(v_key, v_rowno);
        if v_sk is not null then
          v_bseed := v_bseed || jsonb_build_object(v_sk, v_rowno);
        end if;
        v_ok := v_ok || jsonb_build_array(v_rec);
      end if;
    exception when others then
      v_status := 'error';
      v_msg := sqlerrm;
      v_exist := null;
    end;
    if v_status = 'ok' then
      v_cnt_ok := v_cnt_ok + 1;
    elsif v_status = 'duplicate' then
      v_cnt_dup := v_cnt_dup + 1;
    else
      v_cnt_err := v_cnt_err + 1;
    end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('row', v_rowno, 'status', v_status, 'message', v_msg,
                                                           'existing_id', v_exist));
  end loop;

  v_result := jsonb_build_object(
    'dry_run', v_dry, 'kind', v_kind, 'rows', v_out,
    'counts', jsonb_build_object('ok', v_cnt_ok, 'duplicate', v_cnt_dup, 'error', v_cnt_err),
    'new_categories', coalesce((select jsonb_agg(t.x ->> 'name' order by t.o)
                                  from jsonb_array_elements(v_cat_new) with ordinality as t(x, o)), '[]'::jsonb),
    'new_vendors', coalesce((select jsonb_agg(t.x ->> 'name' order by t.o)
                               from jsonb_array_elements(v_ven_new) with ordinality as t(x, o)), '[]'::jsonb),
    'created', 0, 'already_imported', false, 'summary', null);

  -- เพดานต่องาน (นับของเดิม + แถวที่จะเพิ่ม)
  v_existing := case v_kind
                  when 'categories' then (select count(*) from public.wplan_categories as x where x.event_id = e.id)
                  when 'tasks' then (select count(*) from public.wplan_tasks as x where x.event_id = e.id)
                  when 'vendors' then (select count(*) from public.wplan_vendors as x where x.event_id = e.id)
                  when 'payments' then (select count(*) from public.wplan_payments as x where x.event_id = e.id)
                  when 'timeline' then (select count(*) from public.wplan_timeline as x where x.event_id = e.id)
                  else (select count(*) from public.wplan_kit_items as x where x.event_id = e.id)
                end;
  perform public.wplan_check_limit(v_existing + v_cnt_ok,
    case v_kind when 'categories' then 60 when 'tasks' then 500 when 'vendors' then 300 when 'payments' then 1000
                when 'timeline' then 200 else 500 end,
    case v_kind when 'categories' then 'หมวด' when 'tasks' then 'รายการในเช็คลิสต์' when 'vendors' then 'เวนเดอร์'
                when 'payments' then 'รายการจ่ายเงิน' when 'timeline' then 'รายการในลำดับงาน' else 'ของที่ต้องเตรียม' end);

  if v_dry then
    return v_result;
  end if;
  if v_cnt_err > 0 then
    raise exception 'นำเข้าไม่ได้ — มี % แถวที่ต้องแก้ก่อน (ดูรายละเอียดในขั้นตรวจสอบ)', v_cnt_err using hint = 'import_invalid';
  end if;
  if jsonb_array_length(v_cat_new) > 0 then
    perform public.wplan_check_limit((select count(*) from public.wplan_categories as x where x.event_id = e.id)
                                     + jsonb_array_length(v_cat_new), 60, 'หมวด');
  end if;
  if jsonb_array_length(v_ven_new) > 0 then
    perform public.wplan_check_limit((select count(*) from public.wplan_vendors as x where x.event_id = e.id)
                                     + jsonb_array_length(v_ven_new), 300, 'เวนเดอร์');
  end if;

  -- หมวดใหม่ → เวนเดอร์ใหม่ → แถวที่นำเข้า (เรียงตามแถวในชีต ต่อท้ายของเดิม)
  if jsonb_array_length(v_cat_new) > 0 then
    v_sort := coalesce((select max(x.sort) from public.wplan_categories as x where x.event_id = e.id), 0);
    for v_x in select t.x from jsonb_array_elements(v_cat_new) with ordinality as t(x, o) order by t.o loop
      v_sort := v_sort + 10;
      insert into public.wplan_categories as c (event_id, name, sort, seed_key, created_by, updated_by)
      values (e.id, v_x ->> 'name', v_sort, v_x ->> 'seed_key', v_uid, v_uid)
      returning c.id into v_newid;
      v_catmap := v_catmap || jsonb_build_object(v_x ->> 'norm', v_newid);
      v_cats_created := v_cats_created + 1;
    end loop;
  end if;
  if jsonb_array_length(v_ven_new) > 0 then
    v_sort := coalesce((select max(x.sort) from public.wplan_vendors as x where x.event_id = e.id), 0);
    for v_x in select t.x from jsonb_array_elements(v_ven_new) with ordinality as t(x, o) order by t.o loop
      v_sort := v_sort + 10;
      insert into public.wplan_vendors as c (event_id, name, category_id, status, sort, created_by, updated_by)
      values (e.id, v_x ->> 'name', public.wplan_import_ref(v_x -> 'cat', v_catmap), 'booked', v_sort, v_uid, v_uid)
      returning c.id into v_newid;
      v_venmap := v_venmap || jsonb_build_object(v_x ->> 'norm', v_newid);
      v_vens_created := v_vens_created + 1;
    end loop;
  end if;

  if v_kind = 'categories' then
    v_sort := coalesce((select max(x.sort) from public.wplan_categories as x where x.event_id = e.id), 0);
    for v_x in select t.x from jsonb_array_elements(v_ok) with ordinality as t(x, o) order by t.o loop
      v_sort := v_sort + 10;
      insert into public.wplan_categories (event_id, name, sort, seed_key, created_by, updated_by)
      values (e.id, v_x ->> 'name', v_sort, v_x ->> 'seed_key', v_uid, v_uid);
      v_created := v_created + 1;
    end loop;
  elsif v_kind = 'tasks' then
    select coalesce(jsonb_object_agg(s.period, s.m), '{}'::jsonb) into v_sorts
      from (select x.period, max(x.sort) as m from public.wplan_tasks as x where x.event_id = e.id group by x.period) as s;
    for v_x in select t.x from jsonb_array_elements(v_ok) with ordinality as t(x, o) order by t.o loop
      v_sort := coalesce((v_sorts ->> (v_x ->> 'period'))::integer, 0) + 10;
      v_sorts := v_sorts || jsonb_build_object(v_x ->> 'period', v_sort);
      insert into public.wplan_tasks (event_id, period, title, category_id, owner, owner_other, due_date, status, note, sort,
                                      seed_key, done_at, created_by, updated_by)
      values (e.id, v_x ->> 'period', v_x ->> 'title', public.wplan_import_ref(v_x -> 'cat', v_catmap), v_x ->> 'owner',
              v_x ->> 'owner_other', (v_x ->> 'due_date')::date, v_x ->> 'status', v_x ->> 'note', v_sort, v_x ->> 'seed_key',
              case when v_x ->> 'status' = 'done' then now() end, v_uid, v_uid);
      v_created := v_created + 1;
    end loop;
  elsif v_kind = 'vendors' then
    v_sort := coalesce((select max(x.sort) from public.wplan_vendors as x where x.event_id = e.id), 0);
    for v_x in select t.x from jsonb_array_elements(v_ok) with ordinality as t(x, o) order by t.o loop
      v_sort := v_sort + 10;
      insert into public.wplan_vendors (event_id, name, contact_name, category_id, status, address, phone, website, line_id,
                                        capacity, price, note, sort, created_by, updated_by)
      values (e.id, v_x ->> 'name', v_x ->> 'contact_name', public.wplan_import_ref(v_x -> 'cat', v_catmap), v_x ->> 'status',
              v_x ->> 'address', v_x ->> 'phone', v_x ->> 'website', v_x ->> 'line_id', (v_x ->> 'capacity')::integer,
              (v_x ->> 'price')::numeric, v_x ->> 'note', v_sort, v_uid, v_uid);
      v_created := v_created + 1;
    end loop;
  elsif v_kind = 'payments' then
    for v_x in select t.x from jsonb_array_elements(v_ok) with ordinality as t(x, o) order by t.o loop
      insert into public.wplan_payments (event_id, client_id, title, vendor_id, category_id, amount, due_date, paid_date,
                                         paid_method, note, created_by, updated_by)
      values (e.id, gen_random_uuid(), v_x ->> 'title', public.wplan_import_ref(v_x -> 'ven', v_venmap),
              public.wplan_import_ref(v_x -> 'cat', v_catmap), (v_x ->> 'amount')::numeric, (v_x ->> 'due_date')::date,
              (v_x ->> 'paid_date')::date, v_x ->> 'paid_method', v_x ->> 'note', v_uid, v_uid);
      v_created := v_created + 1;
    end loop;
  elsif v_kind = 'timeline' then
    for v_x in select t.x from jsonb_array_elements(v_ok) with ordinality as t(x, o) order by t.o loop
      insert into public.wplan_timeline (event_id, time_at, time_end, activity, person, phone, note, seed_key, created_by, updated_by)
      values (e.id, (v_x ->> 'time_at')::time, (v_x ->> 'time_end')::time, v_x ->> 'activity', v_x ->> 'person',
              v_x ->> 'phone', v_x ->> 'note', v_x ->> 'seed_key', v_uid, v_uid);
      v_created := v_created + 1;
    end loop;
  else
    select coalesce(jsonb_object_agg(s.grp, s.m), '{}'::jsonb) into v_sorts
      from (select x.grp, max(x.sort) as m from public.wplan_kit_items as x where x.event_id = e.id group by x.grp) as s;
    for v_x in select t.x from jsonb_array_elements(v_ok) with ordinality as t(x, o) order by t.o loop
      v_sort := coalesce((v_sorts ->> (v_x ->> 'grp'))::integer, 0) + 10;
      v_sorts := v_sorts || jsonb_build_object(v_x ->> 'grp', v_sort);
      insert into public.wplan_kit_items (event_id, grp, name, qty, prepared, note, sort, seed_key, created_by, updated_by)
      values (e.id, v_x ->> 'grp', v_x ->> 'name', (v_x ->> 'qty')::integer, (v_x ->> 'prepared')::boolean, v_x ->> 'note',
              v_sort, v_x ->> 'seed_key', v_uid, v_uid);
      v_created := v_created + 1;
    end loop;
  end if;

  v_result := v_result || jsonb_build_object('created', v_created);
  perform public.wplan_log(e.id, 'import', null, 'import', jsonb_build_object(
    'kind', v_kind, 'created', v_created, 'duplicates', v_cnt_dup, 'categories_created', v_cats_created,
    'vendors_created', v_vens_created), v_kind = 'payments');
  insert into public.wplan_imports (client_id, event_id, kind, created_count, result, created_by)
  values (v_client, e.id, v_kind, v_created, v_result, v_uid);
  return v_result || jsonb_build_object('summary', public.wplan_summary(e, public.wplan_can_money(e.id)));
end;
$$;

-- S. ตัวตรวจไฟล์ของนโยบาย storage (ไม่ error — ข้อมูลผิดคืน false)
--    true เมื่อ: ล็อกอิน + สิทธิ์ผังงานแต่ง + path = <รหัสงานที่มีอยู่>/<ชื่อไฟล์>.jpg|jpeg|png|webp + เห็นยอดเงินของงานนั้น
--    + (อัปโหลด) งานยังไม่เก็บถาวร/ยังไม่ลบข้อมูลส่วนตัว
create or replace function public.wplan_file_ok(p_name text, p_write boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  e public.seat_events;
begin
  if auth.uid() is null or p_name is null or not public.seat_staff() then
    return false;
  end if;
  if p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'
     or p_name !~* '\.(jpe?g|png|webp)$' then
    return false;
  end if;
  select x.* into e from public.seat_events as x where x.id = split_part(p_name, '/', 1)::uuid;
  if not found then
    return false;
  end if;
  if not public.wplan_can_money(e.id) then
    return false;
  end if;
  if coalesce(p_write, true) and (e.archived or e.purged_at is not null) then
    return false;
  end if;
  return true;
end;
$$;

-- =========================================================================
-- 5) ถังไฟล์ส่วนตัว + นโยบาย (ดู + อัปโหลด เท่านั้น — ไม่มีแก้/ลบ)
-- =========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wplan-files', 'wplan-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists wplan_files_objects_select on storage.objects;
create policy wplan_files_objects_select on storage.objects for select to authenticated
  using (bucket_id = 'wplan-files' and public.wplan_file_ok(name, false));
drop policy if exists wplan_files_objects_insert on storage.objects;
create policy wplan_files_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'wplan-files' and public.wplan_file_ok(name, true));

-- =========================================================================
-- 6) สิทธิ์เรียกฟังก์ชัน: ของหน้าจอ 16 ตัว + ตัวตรวจไฟล์ = ผู้ใช้ที่ล็อกอิน ; ตัวช่วยอื่นทุกตัว = ไม่มีใครเรียกตรงได้
-- =========================================================================
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
      from pg_proc as p
     where p.pronamespace = 'public'::regnamespace and p.proname like 'wplan\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if f.proname in ('wplan_get', 'wplan_history', 'wplan_save_settings', 'wplan_save_budget', 'wplan_save_category',
                     'wplan_save_category_budgets', 'wplan_save_task', 'wplan_save_vendor', 'wplan_save_payment',
                     'wplan_set_payment_cancelled', 'wplan_set_payment_file', 'wplan_save_timeline', 'wplan_save_kit_item',
                     'wplan_delete', 'wplan_reorder', 'wplan_import', 'wplan_file_ok') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end;
$$;

notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- 7) ตารางตรวจผล (อ่านอย่างเดียว) — ทุกแถวต้องขึ้น "ถูกต้อง"
-- =========================================================================
select x.item as "รายการ", x.value as "ค่า"
  from (values
    (1, 'ตารางวางแผนงาน 9 ตาราง เปิด RLS',
        (select case when count(*) = 9 and bool_and(c.relrowsecurity) then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_class as c
          where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'wplan\_%')),
    (2, 'anon / ผู้ใช้ที่ล็อกอิน อ่านหรือเขียนตารางวางแผนงานตรงไม่ได้',
        (select case when count(*) = 9
                      and count(*) filter (where has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')
                                              or has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE')) = 0
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_class as c
          where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'wplan\_%')),
    (3, 'service_role เข้าถึงตารางวางแผนงานได้',
        (select case when count(*) = 9
                      and count(*) filter (where has_table_privilege('service_role', c.oid, 'SELECT')
                                             and has_table_privilege('service_role', c.oid, 'INSERT')
                                             and has_table_privilege('service_role', c.oid, 'UPDATE')
                                             and has_table_privilege('service_role', c.oid, 'DELETE')) = 9
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_class as c
          where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'wplan\_%')),
    (4, 'ฟังก์ชันของหน้าจอ 16 ตัว (ผู้ใช้ที่ล็อกอินเรียกได้ / anon ไม่ได้)',
        (select case when count(*) = 16 and count(distinct p.proname) = 16
                      and count(*) filter (where p.prosecdef and p.proconfig = array['search_path=public']
                                             and has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                             and not has_function_privilege('anon', p.oid, 'EXECUTE')
                                             and not has_function_privilege('service_role', p.oid, 'EXECUTE')) = 16
                     then 'ถูกต้อง (16 / 16)'
                     else 'ผิด — รันไฟล์นี้ซ้ำ ('
                          || count(*) filter (where p.prosecdef and p.proconfig = array['search_path=public']
                                                and has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                                and not has_function_privilege('anon', p.oid, 'EXECUTE')
                                                and not has_function_privilege('service_role', p.oid, 'EXECUTE'))
                          || ' / 16)' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace
            and p.proname in ('wplan_get', 'wplan_history', 'wplan_save_settings', 'wplan_save_budget',
                              'wplan_save_category', 'wplan_save_category_budgets', 'wplan_save_task',
                              'wplan_save_vendor', 'wplan_save_payment', 'wplan_set_payment_cancelled',
                              'wplan_set_payment_file', 'wplan_save_timeline', 'wplan_save_kit_item',
                              'wplan_delete', 'wplan_reorder', 'wplan_import'))),
    (5, 'ตัวช่วยภายในของวางแผนงานเรียกตรงไม่ได้',
        (select case when count(*) > 0
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')
                                              or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                              or has_function_privilege('service_role', p.oid, 'EXECUTE')) = 0
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'wplan\_%'
            and p.proname not in ('wplan_get', 'wplan_history', 'wplan_save_settings', 'wplan_save_budget',
                                  'wplan_save_category', 'wplan_save_category_budgets', 'wplan_save_task',
                                  'wplan_save_vendor', 'wplan_save_payment', 'wplan_set_payment_cancelled',
                                  'wplan_set_payment_file', 'wplan_save_timeline', 'wplan_save_kit_item',
                                  'wplan_delete', 'wplan_reorder', 'wplan_import', 'wplan_file_ok'))),
    (6, 'ตัวตรวจไฟล์ wplan_file_ok (ผู้ใช้ที่ล็อกอินเรียกได้ / anon ไม่ได้)',
        (select case when count(*) = 1
                      and bool_and(has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                   and not has_function_privilege('anon', p.oid, 'EXECUTE'))
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname = 'wplan_file_ok')),
    (7, 'ถังไฟล์ wplan-files ส่วนตัว 5 MB เฉพาะ JPG PNG WEBP',
        (select case when count(*) = 1 then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from storage.buckets as b
          where b.id = 'wplan-files' and b.public = false and b.file_size_limit = 5242880
            and b.allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'])),
    (8, 'นโยบายไฟล์ wplan-files (ดู + อัปโหลด เท่านั้น)',
        (select case when count(*) = 2
                      and count(*) filter (where pol.cmd = 'SELECT') = 1
                      and count(*) filter (where pol.cmd = 'INSERT') = 1
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_policies as pol
          where pol.schemaname = 'storage' and pol.tablename = 'objects' and pol.policyname like 'wplan\_files\_objects\_%')),
    (9, 'ฟังก์ชัน seat_ ที่ผู้ใช้เรียกได้ยังเท่าเดิม (41) และ anon เรียกไม่ได้',
        (select case when count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 41
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0
                     then 'ถูกต้อง'
                     else 'ผิด — ฟังก์ชัน seat_ ที่ผู้ใช้เรียกได้ = '
                          || count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE'))
                          || ' / anon = ' || count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%')),
    (10, 'กันลบงานที่ยังมีรายการจ่ายเงิน',
        (select case when count(*) = 1 then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_trigger as t
          where t.tgrelid = to_regclass('public.wplan_payments') and t.tgname = 'wplan_payments_guard_delete'
            and not t.tgisinternal and t.tgenabled <> 'D')),
    (11, 'วันครบกำหนดอัตโนมัติ (31/03 − 1 เดือน = 28/02 · หลังงาน = +14 วัน)',
        (select case when public.wplan_period_due(date '2027-03-31', 'm1') = date '2027-02-28'
                      and public.wplan_period_due(date '2027-12-11', 'after') = date '2027-12-25'
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end))
  ) as x(n, item, value)
 order by x.n;
