-- =========================================================================
-- supabase-fix-32-integrations2.sql — ระบบเชื่อมต่อแพลตฟอร์ม: หน้า "จับคู่สินค้า" + ตัวนับบนหน้าช่องทาง (แก้จากผลตรวจรอบ 3, 12/12/2569)
--
-- บอสสั่ง "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
--
-- อาการที่แก้
--   1) กด "ยกเลิกจับคู่" แล้ว พอกด "ดึงรายการจากแพลตฟอร์ม" หรือ "จับคู่อัตโนมัติด้วย SKU" รอบถัดไป ระบบจับคู่กลับให้เองเงียบๆ
--      (เช่น รายการบน LINE ที่ใช้รหัส "001" ตรงกับ SKU สินค้าอื่นในแอปโดยบังเอิญ → แอดมินยกเลิกแล้วก็กลับมาส่งสต๊อก/ตัดสต๊อกผิดตัวอีก)
--      ตอนนี้: ยกเลิกจับคู่จากรายการที่จับคู่อยู่ = จำไว้ว่าแอดมินยกเลิกเอง (match_source = 'manual' ในคอลัมน์เดิม ไม่เพิ่มคอลัมน์)
--              → การจับคู่อัตโนมัติไม่แตะรายการนี้อีกจนกว่าแอดมินจะ "เลือกสินค้า" เอง
--              เลิก "ไม่ซิงก์" ยังให้ระบบจับคู่อัตโนมัติต่อได้เหมือนเดิม (ตามข้อความบนหน้าจอ)
--              รายการแทนจากไฟล์ CSV (รหัส sku:…) ที่ยกเลิกจับคู่ไว้ พอดึงรายการจริงที่ SKU เดียวกันมา = รวมเข้ารายการจริงเหมือนเดิม
--              และรายการจริงจำการยกเลิกต่อ (ไม่จับคู่อัตโนมัติกลับไปที่สินค้าเดิม) — ถ้ารายการจริงถูกจับคู่อัตโนมัติไว้ก่อนแล้ว ไม่แตะ
--   2) เปลี่ยนสินค้าที่จับคู่ (แก้คู่ที่จับผิด) แล้วไม่มีอะไรบอกว่าออเดอร์ที่ "ตัดสต๊อกไปแล้ว" ยังตัดจากสินค้าเดิม
--      ตอนนี้: คืนรายละเอียดออเดอร์เหล่านั้น (held_stock: สินค้าเดิม / ชิ้นที่ตัดไป / ชิ้นค้างส่ง / เลขออเดอร์) ให้หน้าจอเตือน
--              พร้อมบอกทางแก้ — ระบบไม่ย้ายสต๊อกให้เอง (อ่านอย่างเดียว ไม่แก้ออเดอร์/สต๊อก/บิล)
--              เตือนเฉพาะตอนเปลี่ยนเป็นสินค้าอื่นจริง (กดเลือกสินค้าเดิมซ้ำ = ไม่เตือนซ้ำ)
--   3) ข้อความ "สินค้านี้จับคู่กับรายการ … อยู่แล้ว" บอกแค่ SKU ซึ่งมักซ้ำกับรายการที่กำลังจับคู่ → บอกชื่อ · ตัวเลือก (SKU) ของรายการนั้น
--   4) ตัวกรอง "ส่งไม่สำเร็จ" ขึ้นรายการที่ยกเลิกจับคู่/หายจากแพลตฟอร์มไปแล้ว (ข้อความเก่าค้าง) ทั้งที่ตัวเลขบนปุ่มนับเฉพาะที่จับคู่แล้ว
--      ตอนนี้: ตัวกรองนับแบบเดียวกับตัวเลขบนปุ่ม ; ยกเลิกจับคู่แล้วล้างข้อความส่งไม่สำเร็จของรายการนั้น (เหมือนตอนตั้ง "ไม่ซิงก์")
--   5) "ออเดอร์วันนี้" นับตามเวลาที่บันทึกเข้าระบบ → นำเข้า CSV ออเดอร์เดือนก่อนวันนี้ ขึ้นเป็นออเดอร์วันนี้ทั้งหมด
--      ตอนนี้: นับตามวันที่สั่งบนแพลตฟอร์ม (ออเดอร์ที่ไม่มีวันที่สั่ง = ใช้เวลาที่บันทึกเหมือนเดิม)
--   6) รายการ "SKU ซ้ำ" บอกพนักงานว่า "ตรงกับสินค้าในแอปมากกว่า 1 ตัว" ทั้งที่ส่วนใหญ่เกิดจาก SKU ซ้ำกันบนแพลตฟอร์มเอง
--      ตอนนี้: ส่งสาเหตุ (conflict_reason) + ชื่อรายการที่ชนกัน (conflict_other) ให้หน้าจอบอกให้ตรงเรื่อง
--
-- ไฟล์นี้ทำอะไร (แก้เฉพาะฟังก์ชัน — ไม่เพิ่ม/ลบคอลัมน์ ไม่ insert/update/delete แถวใดตอนรัน ไม่ลบอะไร)
--   ฟังก์ชันที่แก้ 5 ตัว (คัดลอกจาก supabase-fix-03-integrations.sql ทุกตัวอักษร แล้วแก้เฉพาะบรรทัดที่มีป้าย "fix-32"):
--     set_listing_mapping (ข้อ 1–4) · list_channel_listings (ข้อ 4) · integration_channel_json (ข้อ 5) · integration_listing_json (ข้อ 6)
--     · integration_auto_match (ข้อ 1: รายการแทนจาก CSV)
--   ค่าที่คืนเพิ่มคีย์ใหม่เฉพาะเมื่อมีเรื่องต้องบอก (held_stock / conflict_reason) — กรณีอื่นคืนเหมือนเดิมทุกตัวอักษร
--   สิทธิ์เรียกใช้ไม่เปลี่ยน: set_listing_mapping / list_channel_listings = Admin ที่ล็อกอิน + เซิร์ฟเวอร์ ;
--     integration_channel_json / integration_listing_json / integration_auto_match = ตัวช่วยภายใน ไม่มีใครเรียกตรงได้
--   ข้อมูลเดิมไม่ถูกแก้: รายการที่เคยกดยกเลิกจับคู่ก่อนรันไฟล์นี้ยังเป็นแบบเดิม (ระบบไม่รู้ว่าแถวไหนแอดมินยกเลิกเอง)
--     ถ้าเจอรายการแบบนั้นถูกจับคู่กลับ ให้กด "ยกเลิกจับคู่" ซ้ำอีกครั้งหลังรันไฟล์นี้ (หรือ "ไม่ซิงก์" ถ้าไม่ขายรายการนั้น)
--     ข้อความส่งไม่สำเร็จเก่าของรายการที่ไม่ได้จับคู่ยังอยู่ในฐานข้อมูล (แค่ไม่ขึ้นในตัวกรอง/การ์ดแล้ว)
--
-- แอปใช้ได้ทั้งก่อนและหลังรันไฟล์นี้: หน้าจออ่านคีย์ใหม่ถ้ามี ไม่มีก็ใช้ข้อความกลางแบบเดิม
--   ระหว่างยังไม่ได้รัน: กด "ยกเลิกจับคู่" แล้วหน้าจอเตือนว่าระบบอาจจับคู่กลับให้อีก (แนะนำ "ไม่ซิงก์" แทน)
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-02.sql และ supabase-fix-03-integrations.sql มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน supabase-fix-03-integrations.sql ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย
--     (ไฟล์นั้นเขียน 5 ฟังก์ชันนี้กลับเป็นแบบเดิม — ตารางตรวจผลท้ายไฟล์จะขึ้น "ยังเป็นแบบเดิม")
--     รันไฟล์อื่น (fix-08, fix-23 ฯลฯ) ซ้ำไม่กระทบไฟล์นี้
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-02: ตัวช่วยชื่อ/SKU สินค้า · fix-03: ระบบเชื่อมต่อแพลตฟอร์ม)
-- =========================================================================
do $$
begin
  if to_regclass('public.products') is null
     or to_regclass('public.integration_channels') is null
     or to_regclass('public.channel_listings') is null
     or to_regclass('public.channel_orders') is null
     or to_regclass('public.channel_order_lines') is null then
    raise exception 'ต้องรัน supabase-fix-02.sql และ supabase-fix-03-integrations.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if (select count(*) from pg_attribute as a
       where not a.attisdropped
         and ((a.attrelid = 'public.channel_listings'::regclass
               and a.attname in ('external_sku_norm', 'external_variant_name', 'match_source', 'last_error', 'last_error_at'))
              or (a.attrelid = 'public.channel_orders'::regclass and a.attname in ('platform_created_at', 'external_order_id'))
              or (a.attrelid = 'public.channel_order_lines'::regclass
                  and a.attname in ('listing_id', 'qty_deducted', 'qty_restocked', 'qty_oversold')))) <> 11
     or to_regprocedure('public.product_label_text(text, text, text)') is null
     or to_regprocedure('public.product_clean_text(text)') is null
     or to_regprocedure('public.integration_require(boolean)') is null
     or to_regprocedure('public.integration_log(uuid, text, boolean, text, jsonb, uuid, integer)') is null
     or to_regprocedure('public.integration_platform_label(text)') is null
     or to_regprocedure('public.integration_channel_options(text, jsonb)') is null
     or to_regprocedure('public.integration_owed_qty(uuid)') is null
     or to_regprocedure('public.integration_push_qty(jsonb, integer, integer, boolean, boolean, integer)') is null
     or to_regprocedure('public.integration_auto_match(uuid, uuid)') is null
     or to_regprocedure('public.integration_channel_json(uuid, boolean)') is null
     or to_regprocedure('public.integration_listing_json(uuid)') is null
     or to_regprocedure('public.set_listing_mapping(uuid, uuid, boolean)') is null
     or to_regprocedure('public.list_channel_listings(uuid, text, text, integer, integer)') is null then
    raise exception 'ต้องรัน supabase-fix-02.sql และ supabase-fix-03-integrations.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) set_listing_mapping — ยกเลิกจับคู่จำไว้ / เตือนสต๊อกที่ตัดจากสินค้าเดิม / ชื่อรายการที่ชนกัน
--    คัดลอกจาก supabase-fix-03-integrations.sql ทุกตัวอักษร + บรรทัดที่มีป้าย "fix-32"
-- =========================================================================
-- จับคู่ด้วยมือ: p_product_id = สินค้าในแอป / p_ignore = true "ไม่ซิงก์รายการนี้"
--   ทั้งคู่ว่าง = ยกเลิกการจับคู่ (ให้การจับคู่อัตโนมัติตัดสินใหม่รอบถัดไป)
--   การจับคู่ด้วยมือไม่ถูกการจับคู่อัตโนมัติทับ; จับคู่แล้วเข้าคิวส่งสต๊อกเอง (ถ้าส่งสต๊อกครั้งแรกแล้ว)
--   คืน affected_order_ids = ออเดอร์ที่ยังไม่ได้ตัดสต๊อกของรายการนี้ (กด "ประมวลผลใหม่" เพื่อตัดสต๊อก)
--   fix-32: ยกเลิกจับคู่ (จากรายการที่จับคู่อยู่) = จำว่าแอดมินยกเลิกเอง (match_source = 'manual') → การจับคู่อัตโนมัติไม่จับคู่กลับให้อีก
--           เลิก "ไม่ซิงก์" = ให้ระบบจับคู่อัตโนมัติต่อได้ (match_source ว่าง เหมือนเดิม) ; ยกเลิกจับคู่แล้วล้างข้อความส่งไม่สำเร็จเก่า
--   fix-32: เปลี่ยนไปจับคู่กับสินค้าอื่น → คืน held_stock = ออเดอร์ของรายการนี้ที่ "ตัดสต๊อกจากสินค้าอื่นไปแล้ว" (ไม่ย้ายให้เอง —
--           ยกเลิก/คืนของต้องคืนเข้าสินค้าที่ถูกตัดจริง) ให้หน้าจอเตือนแอดมิน ; มีคีย์นี้เฉพาะเมื่อมีออเดอร์แบบนั้น (อ่านอย่างเดียว)
--   fix-32: ข้อความ "สินค้านี้จับคู่กับรายการอื่นอยู่แล้ว" บอกชื่อ · ตัวเลือกของรายการนั้น (SKU มักซ้ำกับรายการนี้ — บอกแค่ SKU แล้วไม่รู้ว่ารายการไหน)
create or replace function public.set_listing_mapping(
  p_listing_id uuid,
  p_product_id uuid default null,
  p_ignore boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_l public.channel_listings%rowtype;
  v_p record;
  v_other public.channel_listings%rowtype;
  v_summary text;
  v_affected jsonb;
  v_other_label text;                                   -- fix-32
  v_held jsonb := '[]'::jsonb;                          -- fix-32
begin
  v_uid := public.integration_require(true);
  select * into v_l from public.channel_listings as l where l.id = p_listing_id for update;
  if not found then
    raise exception 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว) กรุณาโหลดหน้าใหม่';
  end if;

  if coalesce(p_ignore, false) then
    if p_product_id is not null then
      raise exception 'เลือกได้อย่างเดียว: จับคู่กับสินค้า หรือ ไม่ซิงก์รายการนี้';
    end if;
    update public.channel_listings as l
       set product_id = null, mapping_status = 'ignored', match_source = 'manual', last_error = null, last_error_at = null
     where l.id = v_l.id;
    v_summary := 'ตั้ง "ไม่ซิงก์" รายการ ' || coalesce(v_l.external_sku, v_l.external_sku_id);
  elsif p_product_id is not null then
    select p.id, p.sku, p.is_archived, public.product_label_text(p.name, p.size, p.color) as label into v_p
      from public.products as p
     where p.id = p_product_id;
    if not found then
      raise exception 'ไม่พบสินค้าที่เลือก (อาจถูกลบไปแล้ว) กรุณาโหลดหน้าใหม่';
    end if;
    if v_p.is_archived then
      raise exception 'สินค้า "%" เป็นไซส์ที่เลิกใช้แล้ว จับคู่ไม่ได้', v_p.label;
    end if;
    select * into v_other
      from public.channel_listings as l
     where l.channel_id = v_l.channel_id and l.product_id = p_product_id and l.id <> v_l.id;
    if found then
      v_other_label := nullif(concat_ws(' · ', nullif(btrim(v_other.external_name), ''),
                                        nullif(btrim(v_other.external_variant_name), '')), '');  -- fix-32
      raise exception 'สินค้า "%" จับคู่กับรายการ "%" ของช่องทางนี้อยู่แล้ว — ยกเลิกการจับคู่รายการนั้นก่อน',
        v_p.label, coalesce(v_other_label || coalesce(' (SKU ' || v_other.external_sku || ')', ''),  -- fix-32
                            v_other.external_sku, v_other.external_sku_id);                         -- fix-32
    end if;
    update public.channel_listings as l
       set product_id = p_product_id, mapping_status = 'mapped', match_source = 'manual',
           last_error = null, last_error_at = null
     where l.id = v_l.id;
    v_summary := 'จับคู่ ' || coalesce(v_l.external_sku, v_l.external_sku_id) || ' กับ ' || v_p.label || ' (SKU ' || v_p.sku || ')';
    -- fix-32: ออเดอร์ของรายการนี้ที่ยังถือสต๊อกของสินค้าอื่นไว้ (ตัดไปแล้ว ยังไม่คืน) — บรรทัดพวกนี้ไม่ย้ายสินค้า
    --   (channel_order_resolve_products ย้ายเฉพาะบรรทัดที่ยังไม่ได้ตัดสต๊อก) → แจ้งหน้าจอให้แอดมินรู้ว่าต้องปรับสต๊อกเองไหม
    --   เฉพาะตอนเปลี่ยนสินค้าจริง — กดเลือกสินค้าเดิมซ้ำ = ไม่เตือนซ้ำ (คืนค่าเหมือนฐานเดิม)
    if v_l.product_id is distinct from p_product_id then                                            -- fix-32
    select coalesce(jsonb_agg(jsonb_build_object(                                                   -- fix-32
             'product_id', h.product_id, 'label', public.product_label_text(p.name, p.size, p.color),  -- fix-32
             'sku', p.sku, 'held_qty', h.held_qty, 'oversold_qty', h.oversold_qty,                    -- fix-32
             'order_count', h.order_count, 'order_refs', to_jsonb(h.order_refs[1:5]))                 -- fix-32
             order by h.held_qty desc, p.sku), '[]'::jsonb)                                            -- fix-32
      into v_held                                                                                      -- fix-32
      from (select ol.product_id,                                                                      -- fix-32
                   sum(ol.qty_deducted - ol.qty_restocked)::integer as held_qty,                       -- fix-32
                   sum(ol.qty_oversold)::integer as oversold_qty,                                      -- fix-32
                   count(distinct ol.order_id)::integer as order_count,                                -- fix-32
                   array_agg(distinct o.external_order_id order by o.external_order_id) as order_refs  -- fix-32
              from public.channel_order_lines as ol                                                    -- fix-32
              join public.channel_orders as o on o.id = ol.order_id                                    -- fix-32
             where ol.listing_id = v_l.id                                                              -- fix-32
               and ol.product_id is not null                                                           -- fix-32
               and ol.product_id <> p_product_id                                                       -- fix-32
               and ol.qty_deducted > ol.qty_restocked                                                  -- fix-32
             group by ol.product_id) as h                                                              -- fix-32
      join public.products as p on p.id = h.product_id;                                                -- fix-32
    end if;                                                                                           -- fix-32
  else
    update public.channel_listings as l
       set product_id = null, mapping_status = 'unmapped',
           match_source = case when v_l.mapping_status = 'ignored' then null else 'manual' end,  -- fix-32
           last_error = null, last_error_at = null                                              -- fix-32
     where l.id = v_l.id;
    v_summary := 'ยกเลิกการจับคู่ ' || coalesce(v_l.external_sku, v_l.external_sku_id);
  end if;

  select coalesce(jsonb_agg(distinct o.id), '[]'::jsonb) into v_affected
    from public.channel_order_lines as ol
    join public.channel_orders as o on o.id = ol.order_id
   where ol.listing_id = v_l.id
     and o.status not in ('cancelled', 'expired')
     and ol.qty_deducted = ol.qty_restocked
     and ol.product_id is distinct from (select l.product_id from public.channel_listings as l where l.id = v_l.id);

  perform public.integration_log(v_l.channel_id, 'admin', true, v_summary,
    jsonb_build_object('listing_id', v_l.id, 'product_id', p_product_id, 'ignore', coalesce(p_ignore, false),
                       'affected_orders', jsonb_array_length(v_affected))
    || case when jsonb_array_length(v_held) > 0                                                  -- fix-32
            then jsonb_build_object('held_elsewhere_qty',                                         -- fix-32
                   (select sum((h.v ->> 'held_qty')::integer) from jsonb_array_elements(v_held) as h(v)))  -- fix-32
            else '{}'::jsonb end,                                                                 -- fix-32
    v_uid, null);
  return public.integration_listing_json(v_l.id) || jsonb_build_object('affected_order_ids', v_affected)
    || case when jsonb_array_length(v_held) > 0 then jsonb_build_object('held_stock', v_held)  -- fix-32
            else '{}'::jsonb end;                                                              -- fix-32
end;
$$;

-- =========================================================================
-- 2) list_channel_listings — ตัวกรอง "ส่งไม่สำเร็จ" = เฉพาะที่จับคู่แล้ว (ตรงกับตัวเลขบนปุ่ม)
--    คัดลอกจาก supabase-fix-03-integrations.sql ทุกตัวอักษร + บรรทัดที่มีป้าย "fix-32"
-- =========================================================================
-- รายการสินค้าบนแพลตฟอร์ม (หน้า "จับคู่สินค้า")
--   p_filter: all | mapped | unmapped | conflict | ignored | gone | errors | todo (ยังไม่จับคู่ + ขัดแย้ง)
--   fix-32: errors = รายการที่จับคู่แล้วและส่งสต๊อกไม่สำเร็จ (นับแบบเดียวกับตัวเลขบนปุ่ม push_errors —
--           รายการที่ยกเลิกจับคู่/หายจากแพลตฟอร์มไปแล้ว ไม่ได้ส่งสต๊อกแล้ว ไม่ขึ้นในตัวกรองนี้)
create or replace function public.list_channel_listings(
  p_channel_id uuid,
  p_filter text default 'all',
  p_search text default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_filter text;
  v_pat text;
  v_limit integer;
  v_offset integer;
  v_total integer;
  v_rows jsonb;
begin
  perform public.integration_require(true);
  v_filter := lower(coalesce(nullif(btrim(p_filter), ''), 'all'));
  if v_filter not in ('all', 'mapped', 'unmapped', 'conflict', 'ignored', 'gone', 'errors', 'todo') then
    raise exception 'ตัวกรองไม่ถูกต้อง: %', left(p_filter, 20);
  end if;
  v_pat := nullif(public.product_clean_text(p_search), '');
  if v_pat is not null then
    v_pat := '%' || replace(replace(replace(left(v_pat, 100), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  v_limit := least(greatest(coalesce(p_limit, 100), 1), 500);
  v_offset := greatest(coalesce(p_offset, 0), 0);

  with f as (
    select l.id, l.mapping_status, l.external_name, l.external_sku_id
      from public.channel_listings as l
      left join public.products as p on p.id = l.product_id
     where l.channel_id = p_channel_id
       and (v_filter = 'all'
            or (v_filter = 'todo' and l.mapping_status in ('unmapped', 'conflict'))
            or (v_filter = 'errors' and l.mapping_status = 'mapped' and l.last_error is not null)  -- fix-32
            or l.mapping_status = v_filter)
       and (v_pat is null
            or l.external_sku ilike v_pat or l.external_name ilike v_pat or l.external_variant_name ilike v_pat
            or p.sku ilike v_pat or p.name ilike v_pat)
  )
  select (select count(*) from f),
         coalesce((select jsonb_agg(public.integration_listing_json(pg.id) order by pg.ord)
                     from (select f.id,
                                  row_number() over (order by case f.mapping_status when 'conflict' then 0 when 'unmapped' then 1
                                                                   when 'mapped' then 2 when 'ignored' then 3 else 4 end,
                                                              lower(coalesce(f.external_name, '')), f.external_sku_id) as ord
                             from f
                            order by 2
                           offset v_offset
                            limit v_limit) as pg),
                  '[]'::jsonb)
    into v_total, v_rows;
  return jsonb_build_object('total', v_total, 'offset', v_offset, 'limit', v_limit, 'rows', v_rows);
end;
$$;

-- =========================================================================
-- 3) integration_channel_json — "ออเดอร์วันนี้" นับตามวันที่สั่งบนแพลตฟอร์ม
--    คัดลอกจาก supabase-fix-03-integrations.sql ทุกตัวอักษร + บรรทัดที่มีป้าย "fix-32"
-- =========================================================================
-- ช่องทาง: ข้อมูลทั่วไป + ตัวเลือก + ชื่อคีย์ที่ตั้งไว้แล้วพร้อมคำใบ้ (ไม่มีค่าลับ) + ตัวนับ (ถ้าขอ)
--   fix-32: "ออเดอร์วันนี้" นับตามวันที่สั่งบนแพลตฟอร์ม (ไม่มี = วันที่บันทึกเข้าระบบ) — นำเข้า CSV ออเดอร์เก่าไม่นับเป็นของวันนี้
create or replace function public.integration_channel_json(p_channel_id uuid, p_with_counts boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c public.integration_channels%rowtype;
  v jsonb;
  v_today timestamptz;
begin
  select * into c from public.integration_channels as x where x.id = p_channel_id;
  if not found then
    return null;
  end if;

  v := jsonb_build_object(
         'id', c.id,
         'platform', c.platform,
         'platform_label', public.integration_platform_label(c.platform),
         'display_name', c.display_name,
         'environment', c.environment,
         'status', c.status,
         'status_reason', c.status_reason,
         'options', public.integration_channel_options(c.platform, c.options),
         'settings', c.settings,
         'db_capabilities', jsonb_build_object(
           'push_stock', c.platform <> 'generic',
           'pull_orders', c.platform not in ('meta', 'generic')),
         'external_shop_id', c.external_shop_id,
         'external_shop_name', c.external_shop_name,
         'token_expires_at', c.token_expires_at,
         'refresh_expires_at', c.refresh_expires_at,
         'auth_expires_at', c.auth_expires_at)
    || jsonb_build_object(
         'last_sync_at', c.last_sync_at,
         'last_orders_sync_at', c.last_orders_sync_at,
         'last_stock_push_at', c.last_stock_push_at,
         'last_catalog_sync_at', c.last_catalog_sync_at,
         'last_test_at', c.last_test_at,
         'last_test_ok', c.last_test_ok,
         'last_error', c.last_error,
         'last_error_at', c.last_error_at,
         'consecutive_failures', c.consecutive_failures,
         'paused_until', c.paused_until,
         'has_feed_token', c.feed_token_hash is not null,
         'feed_token_rotated_at', c.feed_token_rotated_at,
         'created_at', c.created_at,
         'updated_at', c.updated_at,
         'credentials', coalesce(
           (select jsonb_agg(jsonb_build_object('name', k.name, 'hint', k.hint, 'updated_at', k.updated_at)
                             order by k.name)
              from public.integration_credentials as k
             where k.channel_id = c.id and k.name <> 'feed_token'),
           '[]'::jsonb));

  if coalesce(p_with_counts, false) then
    v_today := date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok';
    v := v || jsonb_build_object('counts',
      (select jsonb_build_object(
                'listings', count(*),
                'mapped', count(*) filter (where l.mapping_status = 'mapped'),
                'unmapped', count(*) filter (where l.mapping_status = 'unmapped'),
                'conflict', count(*) filter (where l.mapping_status = 'conflict'),
                'ignored', count(*) filter (where l.mapping_status = 'ignored'),
                'gone', count(*) filter (where l.mapping_status = 'gone'),
                'push_errors', count(*) filter (where l.mapping_status = 'mapped' and l.last_error is not null))
         from public.channel_listings as l
        where l.channel_id = c.id)
      || (select jsonb_build_object(
                   'outbox_pending', count(*) filter (where o.status in ('pending', 'processing')),
                   'outbox_failed', count(*) filter (where o.status = 'failed'),
                   'outbox_dead', count(*) filter (where o.status = 'dead'))
            from public.stock_sync_outbox as o
           where o.channel_id = c.id
             and o.status in ('pending', 'processing', 'failed', 'dead'))
      || (select jsonb_build_object(
                   'orders_total', count(*),
                   'orders_today', count(*) filter (where coalesce(o.platform_created_at, o.created_at) >= v_today          -- fix-32
                                                      and coalesce(o.platform_created_at, o.created_at) < v_today + interval '1 day'),  -- fix-32
                   'orders_attention', count(*) filter (where o.needs_attention),
                   'oversold_orders', count(*) filter (where o.has_oversold),
                   'unmapped_orders', count(*) filter (where o.has_unmapped),
                   'return_to_confirm', count(*) filter (where 'return_to_confirm' = any (o.attention_reasons)))
            from public.channel_orders as o
           where o.channel_id = c.id));
  end if;
  return v;
end;
$$;

-- =========================================================================
-- 4) integration_listing_json — สาเหตุที่ "SKU ซ้ำ" (เฉพาะรายการที่ขัดแย้ง)
--    คัดลอกจาก supabase-fix-03-integrations.sql ทุกตัวอักษร + บรรทัดที่มีป้าย "fix-32"
-- =========================================================================
-- รายการบนแพลตฟอร์ม + สินค้าในแอปที่จับคู่ + จำนวนที่จะส่งตอนนี้
--   fix-32: รายการ "SKU ซ้ำ" (conflict) มีคีย์เพิ่ม conflict_reason + conflict_other ให้หน้าจอบอกสาเหตุให้ตรงเรื่อง
--           (รายการสถานะอื่นไม่มีคีย์นี้ — ค่าที่คืนเหมือนเดิมทุกตัวอักษร)
create or replace function public.integration_listing_json(p_listing_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'id', l.id,
           'channel_id', l.channel_id,
           'external_item_id', l.external_item_id,
           'external_sku_id', l.external_sku_id,
           'external_sku', l.external_sku,
           'external_inventory_id', l.external_inventory_id,
           'external_name', l.external_name,
           'external_variant_name', l.external_variant_name,
           'external_status', l.external_status,
           'platform_qty', l.platform_qty,
           'platform_reserved', l.platform_reserved,
           'platform_qty_at', l.platform_qty_at,
           'mapping_status', l.mapping_status,
           'match_source', l.match_source,
           'push_enabled', l.push_enabled,
           'buffer_override', l.buffer_override,
           'last_seen_at', l.last_seen_at,
           'last_pushed_qty', l.last_pushed_qty,
           'last_pushed_at', l.last_pushed_at,
           'last_error', l.last_error,
           'last_error_at', l.last_error_at,
           'updated_at', l.updated_at)
      || jsonb_build_object(
           'product', case when p.id is null then null else jsonb_build_object(
             'id', p.id,
             'group_id', p.group_id,
             'sku', p.sku,
             'name', p.name,
             'size', p.size,
             'color', p.color,
             'label', public.product_label_text(p.name, p.size, p.color),
             'stock_qty', p.stock_qty,
             'is_active', coalesce(p.is_active, false),
             'is_archived', p.is_archived) end,
           'owed_qty', case when p.id is null then null else public.integration_owed_qty(p.id) end,
           'push_qty', case when p.id is null then null else public.integration_push_qty(
             public.integration_channel_options(c.platform, c.options), l.buffer_override, p.stock_qty,
             p.is_active, p.is_archived, public.integration_owed_qty(p.id)) end)
      -- fix-32: สาเหตุที่ "SKU ซ้ำ" (ลำดับเดียวกับ integration_auto_match)
      --   platform_dup  = SKU ซ้ำกับรายการอื่นบนช่องทางนี้ (เช่น 2 ประกาศใช้ SKU เดียวกัน) → เลือกสินค้าให้แต่ละรายการเอง / "ไม่ซิงก์" รายการที่ไม่ใช้
      --   stand_in      = รายการจากไฟล์ CSV ซ้อนกับรายการจริงบนแพลตฟอร์มที่ SKU เดียวกัน
      --   multi_product = SKU ตรงกับสินค้าในแอปมากกว่า 1 ตัว
      --   product_taken = สินค้าในแอปที่ SKU ตรงกัน จับคู่กับรายการอื่นของช่องทางนี้อยู่แล้ว
      --   null          = สถานะเก่า (กด "จับคู่อัตโนมัติด้วย SKU" ตรวจใหม่ได้) ; conflict_other = ชื่อ · ตัวเลือกของรายการที่ชนกัน
      || case when l.mapping_status <> 'conflict' then '{}'::jsonb                                        -- fix-32
              else (select jsonb_build_object(                                                            -- fix-32
                             'conflict_reason', x.reason,                                                -- fix-32
                             'conflict_other', case when x.reason in ('platform_dup', 'stand_in') then x.dup_label  -- fix-32
                                                    when x.reason = 'product_taken' then x.taken_label end)       -- fix-32
                      from (select case when d.id is not null                                             -- fix-32
                                          then case when l.external_sku_id like 'sku:%' then 'stand_in'    -- fix-32
                                                    else 'platform_dup' end                                -- fix-32
                                        when pr.n > 1 then 'multi_product'                                 -- fix-32
                                        when tk.id is not null then 'product_taken'                        -- fix-32
                                   end as reason,                                                          -- fix-32
                                   d.label as dup_label, tk.label as taken_label                           -- fix-32
                              from (select 1) as one                                                       -- fix-32
                              left join lateral (                                                          -- fix-32
                                select k.id,                                                               -- fix-32
                                       coalesce(nullif(concat_ws(' · ', nullif(btrim(k.external_name), ''),  -- fix-32
                                                                 nullif(btrim(k.external_variant_name), '')), '')  -- fix-32
                                                  || coalesce(' (SKU ' || k.external_sku || ')', ''),      -- fix-32
                                                k.external_sku, k.external_sku_id) as label                -- fix-32
                                  from public.channel_listings as k                                        -- fix-32
                                 where k.channel_id = l.channel_id                                         -- fix-32
                                   and k.id <> l.id                                                        -- fix-32
                                   and k.external_sku_norm = l.external_sku_norm                           -- fix-32
                                   and k.external_sku_id not like 'sku:%'                                  -- fix-32
                                   and k.mapping_status <> 'gone'                                          -- fix-32
                                   and (k.mapping_status <> 'ignored' or l.external_sku_id like 'sku:%')   -- fix-32
                                 order by (k.mapping_status = 'mapped') desc, k.created_at, k.id           -- fix-32
                                 limit 1) as d on true                                                     -- fix-32
                              left join lateral (                                                          -- fix-32
                                select count(*)::integer as n, (array_agg(p2.id order by p2.id))[1] as pid -- fix-32
                                  from public.products as p2                                               -- fix-32
                                 where not p2.is_archived                                                  -- fix-32
                                   and l.external_sku_norm is not null                                     -- fix-32
                                   and lower(public.product_clean_text(p2.sku)) = l.external_sku_norm) as pr on true  -- fix-32
                              left join lateral (                                                          -- fix-32
                                select t.id,                                                               -- fix-32
                                       coalesce(nullif(concat_ws(' · ', nullif(btrim(t.external_name), ''),  -- fix-32
                                                                 nullif(btrim(t.external_variant_name), '')), '')  -- fix-32
                                                  || coalesce(' (SKU ' || t.external_sku || ')', ''),      -- fix-32
                                                t.external_sku, t.external_sku_id) as label                -- fix-32
                                  from public.channel_listings as t                                        -- fix-32
                                 where pr.n = 1                                                            -- fix-32
                                   and t.channel_id = l.channel_id                                         -- fix-32
                                   and t.product_id = pr.pid                                               -- fix-32
                                   and t.id <> l.id                                                        -- fix-32
                                 limit 1) as tk on true) as x)                                             -- fix-32
         end                                                                                               -- fix-32
    from public.channel_listings as l
    join public.integration_channels as c on c.id = l.channel_id
    left join public.products as p on p.id = l.product_id
   where l.id = p_listing_id
$$;

-- =========================================================================
-- 5) integration_auto_match — รายการแทนจาก CSV ที่แอดมินยกเลิกจับคู่ไว้ ส่งต่อการตัดสินใจให้รายการจริงที่ SKU เดียวกัน
--    คัดลอกจาก supabase-fix-03-integrations.sql ทุกตัวอักษร + บรรทัดที่มีป้าย "fix-32"
--    (ข้อ 1 ทำให้ยกเลิกจับคู่รายการแทนแล้วจำไว้ — เดิมรายการแทนที่จำไว้จะไม่ถูกรวมเข้ารายการจริงเลย
--     ค้างอยู่ใน "ยังไม่จับคู่" ตลอด ส่วนรายการจริงถูกจับคู่อัตโนมัติกลับไปที่สินค้าที่แอดมินเพิ่งยกเลิก)
-- =========================================================================
-- จับคู่อัตโนมัติด้วย SKU (ตรงกันทุกตัวอักษรแบบไม่สนตัวพิมพ์ + ตัดช่องว่าง/อักขระที่มองไม่เห็นหัวท้าย)
--   ไม่แตะรายการที่แอดมินจับคู่เอง / สั่งไม่ซิงก์ / หายจากแพลตฟอร์ม
--   SKU ซ้ำกันบนแพลตฟอร์ม / ตรงสินค้าในแอปหลายตัว / สินค้านั้นจับคู่กับรายการอื่นอยู่แล้ว = "ขัดแย้ง" (ต้องเลือกเอง)
--   ไม่จับคู่กับไซส์ที่เลิกใช้ (archived) — จับคู่อัตโนมัติไว้แล้วแต่ SKU เปลี่ยน/สินค้าเลิกใช้ = ยกเลิกแล้วตัดสินใหม่
--   p_listing_id = ทำเฉพาะรายการนั้น (null = ทั้งช่องทาง); คืนตัวนับของทั้งช่องทาง
--   รายการแทน 'sku:<sku>' (สร้างจากบรรทัดออเดอร์ที่มีแต่ SKU เช่น ไฟล์ CSV) ไม่ใช่รายการจริงบนแพลตฟอร์ม:
--     ไม่นับเป็น "SKU ซ้ำบนแพลตฟอร์ม" และหลีกทางให้รายการจริงที่ SKU เดียวกันเสมอ
--     (ย้ายบรรทัดออเดอร์ไปที่รายการจริงแล้วลบรายการแทน — ไม่ทำให้รายการจริงกลายเป็น "ขัดแย้ง")
create or replace function public.integration_auto_match(p_channel_id uuid, p_listing_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_changed integer;
  r record;
begin
  update public.channel_listings as l
     set product_id = null,
         mapping_status = 'unmapped',
         match_source = null
   where l.channel_id = p_channel_id
     and (p_listing_id is null or l.id = p_listing_id)
     and l.mapping_status = 'mapped'
     and l.match_source = 'auto'
     and not exists (
       select 1 from public.products as p
        where p.id = l.product_id
          and not p.is_archived
          and l.external_sku_norm is not null
          and lower(public.product_clean_text(p.sku)) = l.external_sku_norm);

  -- รายการแทนจากไฟล์ CSV ที่แพลตฟอร์มมีรายการจริง SKU เดียวกันแล้ว = หมดหน้าที่
  --   (ที่แอดมินจับคู่เอง/สั่งไม่ซิงก์ไว้ ไม่แตะ; บรรทัดที่ตัดสต๊อกไปแล้วยังถือสินค้าเดิม)
  --   fix-32: ที่แอดมิน "ยกเลิกจับคู่" ไว้ = รวมเข้ารายการจริงเหมือนเดิม แต่ส่งต่อการตัดสินใจให้รายการจริง (ไม่จับคู่อัตโนมัติ)
  --           รายการจริงที่ระบบจับคู่อัตโนมัติไว้แล้ว = ไม่แตะทั้งคู่ (แอดมินยกเลิกจับคู่รายการจริงเองได้)
  for r in
    select s.id as sid,
           (s.match_source = 'manual') as kept,                                                    -- fix-32
           (select k.id
              from public.channel_listings as k
             where k.channel_id = p_channel_id
               and k.external_sku_id not like 'sku:%'
               and k.external_sku_norm = s.external_sku_norm
               and k.mapping_status not in ('gone', 'ignored')
             order by (k.mapping_status = 'mapped') desc, k.created_at, k.id
             limit 1) as kid
      from public.channel_listings as s
     where s.channel_id = p_channel_id
       and s.external_sku_id like 'sku:%'
       and s.external_sku_norm is not null
       and (s.match_source is distinct from 'manual' or s.mapping_status = 'unmapped')            -- fix-32
       and (p_listing_id is null
            or exists (select 1 from public.channel_listings as t
                        where t.id = p_listing_id
                          and t.external_sku_id not like 'sku:%'
                          and t.external_sku_norm = s.external_sku_norm))
  loop
    continue when r.kid is null;
    if r.kept then                                                                                  -- fix-32
      continue when exists (select 1 from public.channel_listings as k                             -- fix-32
                             where k.id = r.kid and k.mapping_status = 'mapped'                     -- fix-32
                               and k.match_source is distinct from 'manual');                       -- fix-32
      update public.channel_listings as k                                                           -- fix-32
         set product_id = null, mapping_status = 'unmapped', match_source = 'manual'                -- fix-32
       where k.id = r.kid and k.mapping_status <> 'mapped' and k.match_source is distinct from 'manual';  -- fix-32
    end if;                                                                                         -- fix-32
    update public.channel_order_lines as ol set listing_id = r.kid where ol.listing_id = r.sid;
    delete from public.channel_listings as s where s.id = r.sid;
  end loop;

  with cand as (
    select l.id, l.external_sku_norm as k, (l.external_sku_id like 'sku:%') as stand_in
      from public.channel_listings as l
     where l.channel_id = p_channel_id
       and (p_listing_id is null or l.id = p_listing_id)
       and l.mapping_status in ('unmapped', 'conflict')
       and l.match_source is distinct from 'manual'
  ),
  dup as (
    select l.external_sku_norm as k
      from public.channel_listings as l
     where l.channel_id = p_channel_id
       and l.external_sku_norm in (select cand.k from cand)
       and l.mapping_status not in ('gone', 'ignored')
       and l.external_sku_id not like 'sku:%'
     group by l.external_sku_norm
    having count(*) > 1
  ),
  prod as (
    select lower(public.product_clean_text(p.sku)) as k, count(*) as n, (array_agg(p.id order by p.id))[1] as pid
      from public.products as p
     where not p.is_archived
       and lower(public.product_clean_text(p.sku)) in (select cand.k from cand)
     group by 1
  ),
  decided as (
    select cand.id,
           case when cand.k is null then 'unmapped'
                when cand.k in (select dup.k from dup) then 'conflict'
                when cand.stand_in
                     and exists (select 1 from public.channel_listings as t
                                  where t.channel_id = p_channel_id
                                    and t.external_sku_id not like 'sku:%'
                                    and t.external_sku_norm = cand.k
                                    and t.mapping_status <> 'gone') then 'conflict'
                when prod.pid is null then 'unmapped'
                when prod.n > 1 then 'conflict'
                when exists (select 1 from public.channel_listings as t
                              where t.channel_id = p_channel_id and t.product_id = prod.pid and t.id <> cand.id)
                  then 'conflict'
                else 'mapped'
           end as st,
           prod.pid
      from cand
      left join prod on prod.k = cand.k
  )
  update public.channel_listings as l
     set mapping_status = d.st,
         product_id = case when d.st = 'mapped' then d.pid end,
         match_source = case when d.st = 'mapped' then 'auto' end
    from decided as d
   where l.id = d.id
     and (l.mapping_status is distinct from d.st
          or l.product_id is distinct from (case when d.st = 'mapped' then d.pid end));
  get diagnostics v_changed = row_count;

  return (select jsonb_build_object(
                   'changed', v_changed,
                   'total', count(*),
                   'mapped', count(*) filter (where l.mapping_status = 'mapped'),
                   'unmapped', count(*) filter (where l.mapping_status = 'unmapped'),
                   'conflict', count(*) filter (where l.mapping_status = 'conflict'),
                   'ignored', count(*) filter (where l.mapping_status = 'ignored'),
                   'gone', count(*) filter (where l.mapping_status = 'gone'))
            from public.channel_listings as l
           where l.channel_id = p_channel_id);
end;
$$;

-- =========================================================================
-- 6) สิทธิ์เดิม (เหมือน fix-03) — create or replace ไม่เปลี่ยนสิทธิ์อยู่แล้ว ตั้งซ้ำให้แน่ใจ
-- =========================================================================
-- ตัวช่วยภายใน: ไม่มีใครเรียกตรงได้
revoke all on function public.integration_channel_json(uuid, boolean) from public, anon, authenticated, service_role;
revoke all on function public.integration_listing_json(uuid) from public, anon, authenticated, service_role;
revoke all on function public.integration_auto_match(uuid, uuid) from public, anon, authenticated, service_role;
-- หน้าตั้งค่า: Admin ที่ล็อกอินอยู่ (ตรวจ is_admin() ในฟังก์ชัน) + เซิร์ฟเวอร์
revoke all on function public.set_listing_mapping(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_listing_mapping(uuid, uuid, boolean) to authenticated, service_role;
revoke all on function public.list_channel_listings(uuid, text, text, integer, integer) from public, anon;
grant execute on function public.list_channel_listings(uuid, text, text, integer, integer) to authenticated, service_role;

-- ให้ API (PostgREST) โหลดโครงสร้างใหม่ทันที
notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
--   แถว 1–5 ขึ้น "ยังเป็นแบบเดิม" = มีคนรัน supabase-fix-03-integrations.sql ซ้ำหลังไฟล์นี้ → รันไฟล์นี้อีกครั้ง
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'ยกเลิกจับคู่ = จำไว้ (จับคู่อัตโนมัติไม่จับคู่กลับ) ; เลิก "ไม่ซิงก์" = จับคู่อัตโนมัติต่อได้ ; เปลี่ยนเป็นสินค้าอื่นแล้วเตือนสต๊อกที่ตัดจากสินค้าเดิม (ไม่ย้ายให้เอง) ; บอกชื่อรายการที่ชนกัน',
        (select case
                  when count(*) = 0 then 'ไม่มีฟังก์ชัน — รัน supabase-fix-03-integrations.sql แล้วรันไฟล์นี้ซ้ำ'
                  when bool_and(p.prosrc like '%match_source = case when v_l.mapping_status = ''ignored'' then null else ''manual'' end%'
                                and p.prosrc like '%last_error = null, last_error_at = null                                              -- fix-32%'
                                and p.prosrc like '%jsonb_build_object(''held_stock'', v_held)%'
                                and p.prosrc like '%if v_l.product_id is distinct from p_product_id then%'
                                and p.prosrc like '%and ol.qty_deducted > ol.qty_restocked%'
                                and p.prosrc like '%coalesce(v_other_label || coalesce('' (SKU '' || v_other.external_sku || '')'', ''''),%'
                                and p.prosrc like '%and ol.qty_deducted = ol.qty_restocked%')
                    then 'ถูกต้อง'
                  else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย'
                end
           from pg_proc as p
          where p.oid = to_regprocedure('public.set_listing_mapping(uuid, uuid, boolean)'))),
    (2, 'ตัวกรอง "ส่งไม่สำเร็จ" = รายการที่จับคู่แล้วและส่งไม่สำเร็จ (ตรงกับตัวเลขบนปุ่ม)',
        (select case
                  when count(*) = 0 then 'ไม่มีฟังก์ชัน — รัน supabase-fix-03-integrations.sql แล้วรันไฟล์นี้ซ้ำ'
                  when bool_and(p.prosrc like '%(v_filter = ''errors'' and l.mapping_status = ''mapped'' and l.last_error is not null)%')
                    then 'ถูกต้อง'
                  else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย'
                end
           from pg_proc as p
          where p.oid = to_regprocedure('public.list_channel_listings(uuid, text, text, integer, integer)'))),
    (3, '"ออเดอร์วันนี้" นับตามวันที่สั่งบนแพลตฟอร์ม (ไม่มีวันที่สั่ง = เวลาที่บันทึก)',
        (select case
                  when count(*) = 0 then 'ไม่มีฟังก์ชัน — รัน supabase-fix-03-integrations.sql แล้วรันไฟล์นี้ซ้ำ'
                  when bool_and(p.prosrc like '%''orders_today'', count(*) filter (where coalesce(o.platform_created_at, o.created_at) >= v_today%'
                                and p.prosrc like '%and coalesce(o.platform_created_at, o.created_at) < v_today + interval ''1 day''),%'
                                and p.prosrc like '%''push_errors'', count(*) filter (where l.mapping_status = ''mapped'' and l.last_error is not null)%')
                    then 'ถูกต้อง'
                  else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย'
                end
           from pg_proc as p
          where p.oid = to_regprocedure('public.integration_channel_json(uuid, boolean)'))),
    (4, 'รายการ "SKU ซ้ำ" บอกสาเหตุ (conflict_reason / conflict_other) — รายการสถานะอื่นคืนเหมือนเดิม',
        (select case
                  when count(*) = 0 then 'ไม่มีฟังก์ชัน — รัน supabase-fix-03-integrations.sql แล้วรันไฟล์นี้ซ้ำ'
                  when bool_and(p.prosrc like '%''conflict_reason'', x.reason%'
                                and p.prosrc like '%case when l.mapping_status <> ''conflict'' then ''{}''::jsonb%')
                    then 'ถูกต้อง'
                  else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย'
                end
           from pg_proc as p
          where p.oid = to_regprocedure('public.integration_listing_json(uuid)'))),
    (5, 'รายการแทนจาก CSV ที่ยกเลิกจับคู่ไว้ รวมเข้ารายการจริงที่ SKU เดียวกันแล้วรายการจริงจำการยกเลิกต่อ (ไม่จับคู่อัตโนมัติกลับ)',
        (select case
                  when count(*) = 0 then 'ไม่มีฟังก์ชัน — รัน supabase-fix-03-integrations.sql แล้วรันไฟล์นี้ซ้ำ'
                  when bool_and(p.prosrc like '%and (s.match_source is distinct from ''manual'' or s.mapping_status = ''unmapped'')%'
                                and p.prosrc like '%where k.id = r.kid and k.mapping_status <> ''mapped'' and k.match_source is distinct from ''manual'';%')
                    then 'ถูกต้อง'
                  else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำเป็นไฟล์สุดท้าย'
                end
           from pg_proc as p
          where p.oid = to_regprocedure('public.integration_auto_match(uuid, uuid)'))),
    (6, 'ทั้ง 5 ฟังก์ชันเป็น security definer + search_path = public',
        (select case when count(*) filter (where p.prosecdef and p.proconfig = array['search_path=public']) = 5
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in (to_regprocedure('public.set_listing_mapping(uuid, uuid, boolean)'),
                          to_regprocedure('public.list_channel_listings(uuid, text, text, integer, integer)'),
                          to_regprocedure('public.integration_channel_json(uuid, boolean)'),
                          to_regprocedure('public.integration_listing_json(uuid)'),
                          to_regprocedure('public.integration_auto_match(uuid, uuid)')))),
    (7, 'สิทธิ์: จับคู่/รายการ = Admin ที่ล็อกอิน + เซิร์ฟเวอร์ (anon ไม่ได้) ; ตัวช่วยภายใน (JSON / จับคู่อัตโนมัติ) เรียกตรงไม่ได้ทุกบทบาท',
        (select case
                  when count(*) <> 5 then 'ไม่มีฟังก์ชัน — รัน supabase-fix-03-integrations.sql แล้วรันไฟล์นี้ซ้ำ'
                  when count(*) filter (where p.proname in ('set_listing_mapping', 'list_channel_listings')
                                          and has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                          and has_function_privilege('service_role', p.oid, 'EXECUTE')
                                          and not has_function_privilege('anon', p.oid, 'EXECUTE')) = 2
                   and count(*) filter (where p.proname in ('integration_channel_json', 'integration_listing_json', 'integration_auto_match')
                                          and not has_function_privilege('anon', p.oid, 'EXECUTE')
                                          and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                          and not has_function_privilege('service_role', p.oid, 'EXECUTE')) = 3
                   and count(*) filter (where exists (select 1
                                                        from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as a
                                                       where a.grantee = 0 and a.privilege_type = 'EXECUTE')) = 0
                    then 'ถูกต้อง'
                  else 'ผิด — รันไฟล์นี้ซ้ำ'
                end
           from pg_proc as p
          where p.oid in (to_regprocedure('public.set_listing_mapping(uuid, uuid, boolean)'),
                          to_regprocedure('public.list_channel_listings(uuid, text, text, integer, integer)'),
                          to_regprocedure('public.integration_channel_json(uuid, boolean)'),
                          to_regprocedure('public.integration_listing_json(uuid)'),
                          to_regprocedure('public.integration_auto_match(uuid, uuid)')))),
    (8, 'ข้อมูลตอนนี้ (ไฟล์นี้ไม่แก้แถวไหน)',
        (select 'ถูกต้อง — รายการ "SKU ซ้ำ" ' || count(*) filter (where l.mapping_status = 'conflict')
                || ' รายการ (หน้าจอบอกสาเหตุแล้ว) · รายการที่ไม่ได้จับคู่แต่มีข้อความส่งไม่สำเร็จเก่า '
                || count(*) filter (where l.mapping_status <> 'mapped' and l.last_error is not null)
                || ' รายการ (ไม่ขึ้นในตัวกรอง "ส่งไม่สำเร็จ" แล้ว ข้อความยังอยู่) · รายการที่แอดมินยกเลิกจับคู่ไว้ (จำไว้แล้ว) '
                || count(*) filter (where l.mapping_status = 'unmapped' and l.match_source = 'manual')
                || ' รายการ — ไม่ได้แก้'
           from public.channel_listings as l))
  ) as x(ord, item, value)
 order by x.ord;
