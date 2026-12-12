-- =========================================================================
-- supabase-fix-27-grants.sql — สิทธิ์ตารางหลักของ NEWCUTE สำหรับติดตั้งใหม่บน Supabase รุ่นปัจจุบัน
--
-- ผลตรวจบัคทั้งแอป 11/12/2569 (บอสสั่ง "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
--
-- ปัญหา
--   ตั้งแต่ 30 ต.ค. 2026 Supabase ไม่ให้สิทธิ์ตารางใหม่กับ anon / authenticated / service_role อัตโนมัติแล้ว
--   ไฟล์ fix รุ่นหลัง (fix-02 เป็นต้นไป) ให้สิทธิ์ตารางของตัวเองครบ แต่ตารางชุดแรกใน supabase-schema.sql
--   (user_profiles, categories, sales, sale_items, stock_movements) และ sale_counters (fix-01) ไม่มีไฟล์ไหนให้สิทธิ์
--   เพราะตอนสร้างจริง (เม.ย. 2026) Supabase ให้ให้เอง → ติดตั้งใหม่ / โคลนโปรเจกต์ / กู้ระบบ ตามลำดับใน README:
--   อ่านโปรไฟล์ไม่ได้ (ทุกคนรวมถึง Admin ดูเหมือนไม่มีสิทธิ์อะไรเลย) หน้าหมวดหมู่/ผู้ใช้/ประวัติขาย/สต๊อกพัง
--   และตัวปลุกฐานข้อมูล (/api/cron/keepalive) ได้ 500
--
-- ไฟล์นี้ทำอะไร
--   ให้สิทธิ์ (GRANT) เท่าที่แอปใช้จริง และเป็นสิทธิ์ที่ระบบจริงของร้านมีอยู่แล้วทุกข้อ:
--   - พนักงาน (authenticated): อ่าน 5 ตาราง ; หมวดหมู่ เพิ่ม/แก้/ลบได้ (policy ของ fix-01 บังคับต้องมีสิทธิ์ "จัดการสินค้า")
--   - anon: อ่านหมวดหมู่ (ตัวปลุกฐานข้อมูล — ไม่มี policy ให้ anon จึงไม่เห็นแถวไหนเลย)
--   - service_role (เซิร์ฟเวอร์ เช่น หน้าจัดการผู้ใช้สร้าง/แก้โปรไฟล์): ทุกสิทธิ์ทั้ง 6 ตาราง
--   ไม่ให้สิทธิ์เขียนตรงที่ fix-01 ปิดไว้ (โปรไฟล์/บิลขาย/รายการขาย/ประวัติสต๊อก ยังเขียนผ่านฟังก์ชันเท่านั้น)
--   ไม่มี REVOKE ; ไม่สร้าง/แก้ตาราง ฟังก์ชัน หรือ policy ; ไม่แตะข้อมูลแถวไหนเลย
--
-- ระบบจริงของร้าน (สร้างก่อน 30 ต.ค. 2026): มีสิทธิ์เหล่านี้อยู่แล้วทั้งหมด → รันแล้วไม่มีอะไรเปลี่ยน (รันหรือไม่รันก็ได้)
--   แอปไม่ได้พึ่งไฟล์นี้ ; ใช้ตารางตรวจผลท้ายไฟล์ตรวจสิทธิ์ของระบบจริงได้
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ติดตั้งใหม่: รันต่อท้ายสุดหลังไฟล์อื่นทั้งหมด (ต้องรัน supabase-schema.sql, supabase-users.sql, supabase-fix-01.sql มาก่อน
--     ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (ยังไม่ได้รัน fix-01 = policy ยังเป็นแบบเปิดกว้างของ supabase-schema.sql → ห้ามให้สิทธิ์)
-- =========================================================================
do $$
declare
  v_t text;
begin
  if to_regclass('public.user_profiles') is null
     or to_regclass('public.categories') is null
     or to_regclass('public.sales') is null
     or to_regclass('public.sale_items') is null
     or to_regclass('public.stock_movements') is null
     or to_regclass('public.sale_counters') is null
     or to_regprocedure('public.has_perm(text)') is null
     or to_regprocedure('public.is_member()') is null
     or not exists (select 1 from pg_policies
                     where schemaname = 'public' and tablename = 'categories' and policyname = 'categories_insert') then
    raise exception 'ต้องรัน supabase-schema.sql, supabase-users.sql และ supabase-fix-01.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;

  -- ให้สิทธิ์ได้เฉพาะตารางที่เปิด RLS แล้วเท่านั้น
  foreach v_t in array array['user_profiles', 'categories', 'sales', 'sale_items', 'stock_movements', 'sale_counters'] loop
    if not (select c.relrowsecurity from pg_class as c where c.oid = format('public.%I', v_t)::regclass) then
      raise exception 'ตาราง % ยังไม่ได้เปิด RLS — รัน supabase-fix-01.sql ก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)', v_t;
    end if;
  end loop;
end
$$;

-- =========================================================================
-- 1) พนักงาน (authenticated) — อ่านอย่างเดียว ; แถวที่เห็นคุมด้วย policy ของ fix-01 (is_member / อ่านโปรไฟล์ตัวเอง)
--    การเขียน: โปรไฟล์ผ่านเซิร์ฟเวอร์ (service_role) ; ขาย/คืน/สต๊อกผ่านฟังก์ชัน record_sale / move_stock / ...
-- =========================================================================
grant select on table public.user_profiles to authenticated;
grant select on table public.sales to authenticated;
grant select on table public.sale_items to authenticated;
grant select on table public.stock_movements to authenticated;

-- =========================================================================
-- 2) หมวดหมู่ — แถบหมวดหมู่ (components/products/CategoryBar.tsx) เพิ่ม/แก้/ลบตรง
--    policy categories_insert / update / delete ของ fix-01 บังคับ has_perm('products') อยู่แล้ว
-- =========================================================================
grant select, insert, update, delete on table public.categories to authenticated;

-- ตัวปลุกฐานข้อมูล (app/api/cron/keepalive/route.ts) ใช้ anon key อ่านหมวดหมู่ 1 แถว
-- ไม่มี policy ให้ anon → ได้ [] กลับไป (ไม่เห็นข้อมูล) แต่ไม่ error
grant select on table public.categories to anon;

-- =========================================================================
-- 3) เซิร์ฟเวอร์ (service_role) — ทุกสิทธิ์ แบบเดียวกับตารางของไฟล์ fix รุ่นหลัง
-- =========================================================================
grant all on table public.user_profiles to service_role;
grant all on table public.categories to service_role;
grant all on table public.sales to service_role;
grant all on table public.sale_items to service_role;
grant all on table public.stock_movements to service_role;
grant all on table public.sale_counters to service_role;

notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'ตารางหลัก 6 ตาราง (โปรไฟล์ หมวดหมู่ บิลขาย รายการขาย ประวัติสต๊อก ตัวนับเลขบิล) ครบ และเปิด RLS ทุกตาราง',
        (select case when count(*) = 6 and bool_and(c.relrowsecurity)
                     then 'ถูกต้อง' else 'ผิด — รัน supabase-fix-01.sql แล้วรันไฟล์นี้ซ้ำ' end
           from pg_class as c
          where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
            and c.relname in ('user_profiles', 'categories', 'sales', 'sale_items', 'stock_movements', 'sale_counters'))),
    (2, 'พนักงาน (authenticated) อ่านได้: โปรไฟล์ หมวดหมู่ บิลขาย รายการขาย ประวัติสต๊อก (แถวที่เห็นคุมด้วย policy ของ fix-01)',
        (select case when bool_and(has_table_privilege('authenticated', format('public.%I', t)::regclass, 'SELECT'))
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from unnest(array['user_profiles', 'categories', 'sales', 'sale_items', 'stock_movements']) as t)),
    (3, 'หมวดหมู่: พนักงานเพิ่ม/แก้/ลบได้ เฉพาะผู้มีสิทธิ์ "จัดการสินค้า" (policy ของ fix-01 ครบ 3 ข้อ)',
        (select case when has_table_privilege('authenticated', 'public.categories'::regclass, 'INSERT')
                      and has_table_privilege('authenticated', 'public.categories'::regclass, 'UPDATE')
                      and has_table_privilege('authenticated', 'public.categories'::regclass, 'DELETE')
                      and (select count(*) from pg_policies as p
                            where p.schemaname = 'public' and p.tablename = 'categories'
                              and p.policyname in ('categories_insert', 'categories_update', 'categories_delete')
                              and coalesce(p.qual, '') || coalesce(p.with_check, '') like '%has_perm%products%') = 3
                     then 'ถูกต้อง' else 'ผิด — รัน supabase-fix-01.sql แล้วรันไฟล์นี้ซ้ำ' end)),
    (4, 'ตัวปลุกฐานข้อมูล (anon) อ่านหมวดหมู่ได้ ; ไม่มี policy ไหนให้ anon เห็นแถวของตารางหลัก',
        (select case when has_table_privilege('anon', 'public.categories'::regclass, 'SELECT')
                      and not exists (select 1 from pg_policies as p
                                       where p.schemaname = 'public'
                                         and p.tablename in ('user_profiles', 'categories', 'sales', 'sale_items', 'stock_movements', 'sale_counters')
                                         and p.roles && array['anon', 'public']::name[])
                     then 'ถูกต้อง' else 'ผิด — มี policy ที่เปิดให้ anon/ทุกคน (ไม่ได้มาจากไฟล์นี้) แจ้งผู้ดูแลระบบ' end)),
    (5, 'ยังเขียนตรงไม่ได้ (ไฟล์นี้ไม่ได้เปิดเพิ่ม): anon/พนักงาน เพิ่ม/แก้/ลบ โปรไฟล์ บิลขาย รายการขาย ประวัติสต๊อก ไม่ได้ ; ตัวนับเลขบิลเข้าไม่ได้เลย',
        (select case when not bool_or(has_any_column_privilege(r, format('public.%I', t)::regclass, 'INSERT')
                                   or has_any_column_privilege(r, format('public.%I', t)::regclass, 'UPDATE')
                                   or has_table_privilege(r, format('public.%I', t)::regclass, 'DELETE')
                                   or has_table_privilege(r, format('public.%I', t)::regclass, 'TRUNCATE'))
                      and not has_any_column_privilege('anon', 'public.sale_counters'::regclass, 'SELECT')
                      and not has_any_column_privilege('authenticated', 'public.sale_counters'::regclass, 'SELECT')
                     then 'ถูกต้อง' else 'ผิด — มีสิทธิ์เขียนตรงค้างอยู่ (ไม่ได้มาจากไฟล์นี้ — ไฟล์นี้ไม่ให้สิทธิ์เขียน) แจ้งผู้ดูแลระบบ' end
           from unnest(array['anon', 'authenticated']) as r,
                unnest(array['user_profiles', 'sales', 'sale_items', 'stock_movements', 'sale_counters']) as t)),
    (6, 'เซิร์ฟเวอร์ (service_role) อ่าน/เพิ่ม/แก้/ลบได้ครบทั้ง 6 ตาราง (หน้าจัดการผู้ใช้สร้าง/แก้โปรไฟล์)',
        (select case when count(*) = 24 and bool_and(has_table_privilege('service_role', format('public.%I', t)::regclass, k))
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from unnest(array['user_profiles', 'categories', 'sales', 'sale_items', 'stock_movements', 'sale_counters']) as t,
                unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) as k))
  ) as x(ord, item, value)
 order by x.ord;
