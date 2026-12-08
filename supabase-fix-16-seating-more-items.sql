-- =========================================================================
-- supabase-fix-16-seating-more-items.sql — ร้านผังงานแต่ง: ของในผังเพิ่ม 50 ชนิด (ที่ดิน อาคาร ร้านอาหาร งานแต่ง บริการแขก)
--
-- บอสสั่ง 08/12/2569
--   "ใส่วัตถุทุกอย่างที่เกี่ยวกับที่ดิน อาคาร ร้านอาหาร เกี่ยวกับงานแต่งเพิ่มมาให้ครบๆ"
--
-- ไฟล์นี้ทำอะไร
--   1) public.seat_item_types() — ชนิดของในผังที่ฐานข้อมูลรับ: 42 ชนิดเดิม (ลำดับเดิม) + 50 ชนิดใหม่ต่อท้าย = 92 ชนิด
--      ต้องตรงกับ SEAT_ITEM_TYPES ใน lib/seatingItems.ts ทุกตัว ลำดับเดียวกัน
--   2) public.seat_item_hidden_types() — ชนิดที่ค่าเริ่มต้น "ไม่แสดงให้แขกเห็น" (ของที่ไม่ได้ตั้ง pub เอง):
--      3 ชนิดเดิม + 9 ชนิดใหม่ = 12 ชนิด (ตรงกับ ITEM_CATALOG[ชนิด].pub = false ตามลำดับในรายการ)
--   ฟังก์ชันตรวจผัง (seat_check_layout) และหน้าแขก (seat_pub_items) เรียกสองฟังก์ชันนี้อยู่แล้ว → รับชนิดใหม่ทันที
--   ไม่มีตารางใหม่ ไม่มีฟังก์ชันใหม่ ไม่แก้ผังของงาน/ผังสถานที่ใดเลย ; สิทธิ์เหมือน fix-12 (ตัวช่วย — เรียกตรงไม่ได้ทุกบทบาท)
--
-- ชนิดใหม่ 50 ชนิด (ชื่อในแอป)
--   ที่ดินและสวน: road ถนน/ทางรถ · garden-path ทางเดินในสวน · lawn สนามหญ้า · flower-bed แปลงดอกไม้ · fence รั้ว ·
--     gate ประตูรั้ว · fountain น้ำพุ · bench ม้านั่ง · umbrella ร่มสนาม · tent เต็นท์ · pavilion ศาลา · bridge สะพาน ·
--     lamp-post เสาไฟ · string-lights ไฟประดับ · palm ต้นปาล์ม/มะพร้าว
--   อาคาร: window หน้าต่าง · stairs บันได · ramp ทางลาด · elevator ลิฟต์ · canopy กันสาด/หลังคา · partition ฉากกั้น ·
--     room ห้อง · storeroom ห้องเก็บของ (ไม่แสดงให้แขก)
--   ร้านอาหาร/งานบริการ: counter เคาน์เตอร์ · hand-sink อ่างล้างมือ · fridge ตู้แช่ (ไม่แสดง) · water-station จุดน้ำดื่ม ·
--     ice-bucket ถังน้ำแข็ง (ไม่แสดง) · trash ถังขยะ (ไม่แสดง) · staff-point จุดพนักงาน (ไม่แสดง) · grill เตาปิ้งย่าง ·
--     service-station สเตชั่นบริการ (ไม่แสดง) · high-chair เก้าอี้เด็ก · coffee ซุ้มกาแฟ
--   งานแต่ง: money-gate ประตูเงินประตูทอง · altar โต๊ะหมู่บูชา · elders-seat จุดไหว้ผู้ใหญ่ ·
--     bride-room ห้องแต่งตัวเจ้าสาว (ไม่แสดง) · prewedding จุดแสดงรูปพรีเวดดิ้ง · podium โพเดียมพิธีกร · band วงดนตรี ·
--     champagne ทาวเวอร์แชมเปญ · wedding-car รถเจ้าบ่าว/รถแต่งงาน · bouquet-toss จุดโยนช่อดอกไม้
--   บริการแขก: first-aid ปฐมพยาบาล · nursing-room ห้องให้นม · charging จุดชาร์จแบต · security จุด รปภ. ·
--     generator เครื่องปั่นไฟ (ไม่แสดง) · cooling-fan พัดลมไอเย็น (ไม่แสดง)
--
-- สำคัญ: รันไฟล์นี้ก่อน (หรือพร้อมกับ) อัปเดตแอปรุ่นที่มีของ 50 ชนิดใหม่
--   แอปอัปเดตแล้วแต่ยังไม่รันไฟล์นี้ = วางของชนิดใหม่แล้วบันทึกผังไม่ได้ ("รายการที่ N: ชนิดของไม่ถูกต้อง (…)") — ผังเดิมใช้ได้ปกติ
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-12-seating.sql มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน fix-12 ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้ายทันที (fix-12 เขียนรายชื่อกลับเป็น 42 ชนิด)
--     — ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม" ; รัน fix-13/fix-14/fix-15 ซ้ำไม่กระทบไฟล์นี้
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-12: ร้านผังงานแต่ง)
-- =========================================================================
do $$
begin
  if to_regclass('public.seat_events') is null or to_regclass('public.seat_venues') is null
     or to_regprocedure('public.seat_item_types()') is null
     or to_regprocedure('public.seat_item_hidden_types()') is null
     or to_regprocedure('public.seat_check_layout(jsonb)') is null
     or to_regprocedure('public.seat_pub_items(jsonb)') is null then
    raise exception 'ต้องรัน supabase-fix-12-seating.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) ชนิดของในผัง: 42 ชนิดเดิม (ลำดับเดิมทุกตัว) + 50 ชนิดใหม่ต่อท้าย
--    ต้องตรงกับ SEAT_ITEM_TYPES ใน lib/seatingItems.ts ทุกตัว ลำดับเดียวกัน (db-test 92 / 100 เทียบ)
-- =========================================================================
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
               'zone', 'label',
               -- fix-16 (08/12/2569): ที่ดินและสวน
               'road', 'garden-path', 'lawn', 'flower-bed', 'fence', 'gate', 'fountain', 'bench', 'umbrella', 'tent', 'pavilion', 'bridge',
               'lamp-post', 'string-lights', 'palm',
               -- อาคาร
               'window', 'stairs', 'ramp', 'elevator', 'canopy', 'partition', 'room', 'storeroom',
               -- ร้านอาหาร/งานบริการ
               'counter', 'hand-sink', 'fridge', 'water-station', 'ice-bucket', 'trash', 'staff-point', 'grill', 'service-station', 'high-chair', 'coffee',
               -- งานแต่ง
               'money-gate', 'altar', 'elders-seat', 'bride-room', 'prewedding', 'podium', 'band', 'champagne', 'wedding-car', 'bouquet-toss',
               -- บริการแขก
               'first-aid', 'nursing-room', 'charging', 'security', 'generator', 'cooling-fan']::text[]
$$;

-- =========================================================================
-- 2) ชนิดที่ค่าเริ่มต้น "ไม่แสดงให้แขกเห็น" (pub ไม่ได้ตั้ง) — ตรงกับ ITEM_CATALOG[type].pub = false (ลำดับตามรายการชนิด)
--    ร้านเปิดให้แขกเห็นเป็นรายชิ้นได้เหมือนเดิม (ช่อง "แสดงในแผนที่ของแขก" ในตัวแก้ผัง)
-- =========================================================================
create or replace function public.seat_item_hidden_types()
returns text[]
language sql
immutable
set search_path = public
as $$
  select array['speaker', 'kitchen', 'cashier',
               -- fix-16 (08/12/2569): ของหลังร้าน/ของพนักงาน
               'storeroom', 'fridge', 'ice-bucket', 'trash', 'staff-point', 'service-station', 'bride-room', 'generator', 'cooling-fan']::text[]
$$;

-- สิทธิ์: ตัวช่วยภายใน — ไม่มีใครเรียกตรงได้ (เหมือน fix-12 ; create or replace คงสิทธิ์เดิมอยู่แล้ว สั่งซ้ำเผื่อฐานข้อมูลที่สิทธิ์เพี้ยน)
do $$
declare
  f text;
begin
  foreach f in array array['public.seat_item_types()', 'public.seat_item_hidden_types()']
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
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
    (1, 'ชนิดของในผัง (seat_item_types): 42 ชนิดเดิมลำดับเดิม + 50 ชนิดใหม่ต่อท้าย',
        (select case when t = array['table',
                                    'stage', 'aisle', 'arch', 'dance-floor', 'backdrop', 'photo-booth', 'monk-seats', 'water-pouring',
                                    'led-screen', 'speaker', 'dj',
                                    'buffet', 'food-station', 'bar', 'dessert', 'refill', 'dish-return', 'cake',
                                    'registration', 'gift', 'souvenir', 'guestbook', 'sign',
                                    'entrance', 'exit', 'emergency-exit', 'restroom', 'parking', 'kitchen', 'cashier', 'smoking', 'playground',
                                    'building', 'wall', 'pillar', 'door', 'tree', 'plant', 'water',
                                    'zone', 'label',
                                    'road', 'garden-path', 'lawn', 'flower-bed', 'fence', 'gate', 'fountain', 'bench', 'umbrella', 'tent', 'pavilion', 'bridge',
                                    'lamp-post', 'string-lights', 'palm',
                                    'window', 'stairs', 'ramp', 'elevator', 'canopy', 'partition', 'room', 'storeroom',
                                    'counter', 'hand-sink', 'fridge', 'water-station', 'ice-bucket', 'trash', 'staff-point', 'grill', 'service-station', 'high-chair', 'coffee',
                                    'money-gate', 'altar', 'elders-seat', 'bride-room', 'prewedding', 'podium', 'band', 'champagne', 'wedding-car', 'bouquet-toss',
                                    'first-aid', 'nursing-room', 'charging', 'security', 'generator', 'cooling-fan']::text[]
                     then 'ถูกต้อง — ' || cardinality(t) || ' ชนิด'
                     else 'ยังเป็นแบบเดิม (' || cardinality(t) || ' ชนิด) — รันไฟล์นี้ซ้ำ (ถ้ารัน fix-12 ซ้ำมา ต้องรันไฟล์นี้ต่อท้ายเสมอ)' end
           from (select public.seat_item_types() as t) as q)),
    (2, 'ชนิดที่ค่าเริ่มต้นไม่แสดงให้แขก (seat_item_hidden_types): 3 ชนิดเดิม + 9 ชนิดใหม่',
        (select case when h = array['speaker', 'kitchen', 'cashier',
                                    'storeroom', 'fridge', 'ice-bucket', 'trash', 'staff-point', 'service-station', 'bride-room', 'generator', 'cooling-fan']::text[]
                     then 'ถูกต้อง — ' || cardinality(h) || ' ชนิด'
                     else 'ยังเป็นแบบเดิม (' || cardinality(h) || ' ชนิด) — รันไฟล์นี้ซ้ำ (ถ้ารัน fix-12 ซ้ำมา ต้องรันไฟล์นี้ต่อท้ายเสมอ)' end
           from (select public.seat_item_hidden_types() as h) as q)),
    (3, 'ตรวจผัง (seat_check_layout) รับของชนิดใหม่ทั้ง 50 ชนิด ; หน้าแขก (seat_pub_items) ซ่อน 9 ชนิดหลังร้านเอง',
        (select case when not (public.seat_item_types() @> n.types) then 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ'
                     when jsonb_array_length(public.seat_check_layout(n.doc) -> 'items') = 50
                      and jsonb_array_length(public.seat_pub_items(n.doc)) = 41
                     then 'ถูกต้อง — ผ่านการตรวจผัง 50 ชนิด · แขกเห็น 41 ชนิด (ซ่อน 9)'
                     else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from (select array_agg(t.k order by t.o) as types,
                        jsonb_build_object('v', 1, 'room', jsonb_build_object('w', 30, 'd', 20), 'grid', 0.5, 'view_rot', 0,
                                           'bg', null,
                                           'items', jsonb_agg(jsonb_build_object('id', md5('fix16:' || t.k)::uuid::text, 'type', t.k,
                                                                                 'x', 10, 'y', 10, 'w', 1, 'h', 1, 'rot', 0) order by t.o)) as doc
                   from unnest(array['road', 'garden-path', 'lawn', 'flower-bed', 'fence', 'gate', 'fountain', 'bench', 'umbrella', 'tent',
                                     'pavilion', 'bridge', 'lamp-post', 'string-lights', 'palm',
                                     'window', 'stairs', 'ramp', 'elevator', 'canopy', 'partition', 'room', 'storeroom',
                                     'counter', 'hand-sink', 'fridge', 'water-station', 'ice-bucket', 'trash', 'staff-point', 'grill',
                                     'service-station', 'high-chair', 'coffee',
                                     'money-gate', 'altar', 'elders-seat', 'bride-room', 'prewedding', 'podium', 'band', 'champagne',
                                     'wedding-car', 'bouquet-toss',
                                     'first-aid', 'nursing-room', 'charging', 'security', 'generator', 'cooling-fan']::text[])
                        with ordinality as t(k, o)) as n)),
    (4, 'สิทธิ์: สองฟังก์ชันนี้เรียกตรงไม่ได้ทุกบทบาท ; anon เรียกฟังก์ชัน seat_ ไม่ได้เลย ; ฟังก์ชันที่ผู้ใช้เรียกได้ยังเท่าเดิม (41)',
        (select case when count(*) filter (where p.proname in ('seat_item_types', 'seat_item_hidden_types')) = 2
                      and count(*) filter (where p.proname in ('seat_item_types', 'seat_item_hidden_types')
                                             and (has_function_privilege('anon', p.oid, 'EXECUTE')
                                                  or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                                  or has_function_privilege('service_role', p.oid, 'EXECUTE'))) = 0
                      and count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE')) = 0
                      and count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 41
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\_%')),
    (5, 'ข้อมูลตอนนี้ (ไฟล์นี้ไม่แก้ผังของงาน/ผังสถานที่ใดเลย)',
        (select 'ถูกต้อง — ผังของงาน ' || (select count(*) from public.seat_events) || ' งาน · ผังสถานที่ ' ||
                (select count(*) from public.seat_venues) || ' ผัง (ไม่ได้แก้)'))
  ) as x(ord, item, value)
 order by x.ord;
