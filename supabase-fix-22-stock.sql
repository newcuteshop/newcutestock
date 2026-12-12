-- =========================================================================
-- supabase-fix-22-stock.sql — NEWCUTE สต๊อก/สินค้า: ปิดช่องที่ทำให้ยอดนับหายเงียบๆ และสต๊อกไปอยู่บนไซส์ที่เลิกใช้
--
-- บอสสั่ง 11/12/2569 "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
--
-- ไฟล์นี้ทำอะไร (แก้เฉพาะฟังก์ชัน — ไม่เพิ่ม/แก้/ลบข้อมูลแถวไหนเลยตอนรัน ไม่มีตาราง/คอลัมน์ใหม่)
--   1) product_variant_rows (ตัวช่วยภายใน คัดลอกจาก supabase-fix-02.sql ทุกตัวอักษร + บรรทัดที่มีป้าย "fix-22")
--      ป้าย has_history ที่ฟอร์มสินค้าใช้บอกว่า "จะลบถาวร" หรือ "จะเก็บเป็นไซส์ที่เลิกใช้" ใช้กติกาเดียวกับข้อ 2
--   2) save_product_group (คัดลอกจาก supabase-fix-02.sql + "fix-22")
--      เดิม: เอาไซส์ที่ไม่เคยขาย/ไม่เคยรับ-จ่ายออกจากสินค้า = ลบแถวทิ้ง → บรรทัดของไซส์นั้นในรอบตรวจนับที่ยังเปิดอยู่
--      ถูกลบตาม (FK on delete cascade) แบบเงียบๆ — ของที่นับเจอบนชั้น (เช่น 3 ชิ้น) หายไปจากรอบนับ ไม่มีใครรู้
--      ใหม่: ไซส์ที่อยู่ในรอบตรวจนับที่ยังเปิดอยู่ ถือว่า "มีประวัติ" → เก็บเป็นไซส์ที่เลิกใช้แทนการลบ
--      หน้าตรวจนับจึงขึ้นเตือน "ไซส์นี้ถูกเอาออกจากสินค้าระหว่างนับ" และกดปรับยอดไม่ได้จนกว่าจะจัดการบรรทัดนั้น
--      (นำไซส์กลับมาใช้ได้ที่หน้าแก้ไขสินค้า "ไซส์ที่เลิกใช้" > "นำกลับมาใช้")
--      ข้อความที่บอกว่าทำไมเอาออก/เพิ่มใหม่ไม่ได้ บอกเหตุผล "อยู่ในรอบตรวจนับที่ยังเปิด" ด้วย
--      (ตอนเปลี่ยนเป็นแบบมีไซส์ ถ้ารายการเดิมไม่เคยขาย/รับ-จ่าย แต่อยู่ในรอบนับ จะบอกชื่อรอบนั้น)
--   3) delete_product_group (คัดลอกจาก supabase-fix-02.sql + "fix-22")
--      ลบทั้งสินค้าไม่ได้ ถ้ามีไซส์ใดอยู่ในรอบตรวจนับที่ยังเปิดอยู่ (บอกชื่อรอบ) — เดิมลบได้ และบรรทัดที่นับไว้หายเงียบๆ
--   4) move_stock (รับเข้า/จ่ายออก/ปรับยอด/รับคืน — คัดลอกจาก supabase-fix-08-lock-order.sql + "fix-22")
--      ไซส์ที่เลิกใช้ (ถูกเอาออกจากสินค้าแล้ว) รับ-จ่ายสต๊อกไม่ได้อีก — เดิมหน้ารับ-จ่ายที่เปิดค้างอีกเครื่อง
--      บันทึกรับเข้าได้ สต๊อกไปอยู่บนไซส์ที่มองไม่เห็นในหน้าสต๊อก/ตรวจนับ/รายงาน
--      ไซส์ที่แค่ "ปิดขาย" (ไม่ได้เลิกใช้) ยังรับ-จ่าย/ปรับยอดได้ตามปกติ
--   ข้อมูลเดิมไม่ถูกแตะ: แถวที่มีอยู่แล้ว (รวมไซส์ที่เลิกใช้ที่มีสต๊อกค้างจากก่อนหน้านี้) อยู่ครบเหมือนเดิม
--     ถ้ามีไซส์ที่เลิกใช้ที่ยังมีสต๊อก → หน้าแก้ไขสินค้า > ไซส์ที่เลิกใช้ > "นำกลับมาใช้" แล้วปรับยอดที่เมนูรับ-จ่ายสต๊อก
--
-- แอปรุ่นใหม่ (11/12/2569) ใช้ได้ทั้งก่อนและหลังรันไฟล์นี้ — หน้ารับ-จ่ายสต๊อกและหน้าตรวจนับแสดงสินค้าที่ "ปิดขาย"
--   ด้วยแล้ว (ป้าย "ปิดขาย") จึงปรับยอดสต๊อกที่ค้างของสินค้าที่ปิดขายเป็น 0 ได้ ไม่ต้องรอไฟล์นี้
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-01 ถึง supabase-fix-08 มาก่อน (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน supabase-fix-02.sql หรือ supabase-fix-08-lock-order.sql ซ้ำภายหลัง ต้องรันไฟล์นี้ซ้ำต่อท้าย
--     (ไฟล์เหล่านั้นเขียนฟังก์ชันทั้ง 4 ตัวกลับเป็นแบบเดิม)
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน
-- =========================================================================
do $$
begin
  if to_regprocedure('public.has_perm(text)') is null
     or to_regprocedure('public.save_product_group(jsonb, jsonb)') is null
     or to_regprocedure('public.delete_product_group(uuid)') is null
     or to_regprocedure('public.product_variant_rows(uuid)') is null
     or to_regprocedure('public.product_group_json(uuid)') is null
     or to_regprocedure('public.move_stock(uuid, text, integer, text)') is null
     or to_regclass('public.product_groups') is null
     or to_regclass('public.stock_counts') is null
     or to_regclass('public.stock_count_items') is null
     or to_regprocedure('public.apply_stock_count(uuid)') is null then
    raise exception 'ต้องรัน supabase-fix-01.sql ถึง supabase-fix-08-lock-order.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  if position('for no key update' in pg_get_functiondef('public.move_stock(uuid, text, integer, text)'::regprocedure)) = 0 then
    raise exception 'ต้องรัน supabase-fix-08-lock-order.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) product_variant_rows — คัดลอกจาก supabase-fix-02.sql ทุกตัวอักษร + บรรทัด "fix-22"
--    has_history = ถ้าเอาไซส์นี้ออก จะถูกเก็บเป็นไซส์ที่เลิกใช้ (กติกาเดียวกับ save_product_group ข้อ 2)
-- =========================================================================
create or replace function public.product_variant_rows(p_group_id uuid)
returns table (id uuid, is_archived boolean, created_at timestamptz, k1 integer, k2 numeric, k3 text, j jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select p.id,
         p.is_archived,
         p.created_at,
         public.product_size_rank(p.size),
         substring(btrim(p.size) from '^[0-9]{1,6}(?:\.[0-9]{1,3})?')::numeric,
         lower(p.size),
         jsonb_build_object(
           'id', p.id,
           'size', p.size,
           'sku', p.sku,
           'barcode', p.barcode,
           'cost_price', p.cost_price,
           'sell_price', p.sell_price,
           'min_stock', p.min_stock,
           'stock_qty', p.stock_qty,
           'is_active', coalesce(p.is_active, false),
           -- true = ถ้าเอาไซส์นี้ออกจากแบบ จะถูกเก็บเป็น archived (ปิดใช้งาน) แทนการลบ
           --        (เคยขาย / เคยรับ-จ่ายสต๊อก / สต๊อกไม่เป็น 0)
           --        fix-22: + อยู่ในรอบตรวจนับที่ยังเปิดอยู่ (กติกาเดียวกับ save_product_group)
           'has_history', (
             p.stock_qty <> 0
             or exists (select 1 from public.sale_items as si where si.product_id = p.id)
             or exists (select 1 from public.stock_movements as m where m.product_id = p.id)
             or exists (select 1                                                         -- fix-22
                          from public.stock_count_items as ci                            -- fix-22
                          join public.stock_counts as c on c.id = ci.count_id            -- fix-22
                         where ci.product_id = p.id                                      -- fix-22
                           and c.status = 'open')                                        -- fix-22
           )
         )
    from public.products as p
   where p.group_id = p_group_id
$$;

-- =========================================================================
-- 2) save_product_group — คัดลอกจาก supabase-fix-02.sql ทุกตัวอักษร + บรรทัด "fix-22"
--    ไซส์ที่อยู่ในรอบตรวจนับที่ยังเปิดอยู่ = มีประวัติ → เก็บเป็นไซส์ที่เลิกใช้ ไม่ลบแถว (บรรทัดที่นับไว้ไม่หายตาม FK)
-- =========================================================================
create or replace function public.save_product_group(p_group jsonb, p_variants jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_gid uuid;
  v_existing boolean := false;
  v_name text;
  v_category_id uuid;
  v_color text;
  v_description text;
  v_has_sizes boolean;
  v_active boolean;
  v_old_active boolean;
  v_ts text;
  v_expected timestamptz;
  v_old_updated timestamptz;
  v_client_id uuid;
  v_found_id uuid;
  v_count integer;
  v_elem jsonb;
  v_idx integer := 0;
  v_vid uuid;
  v_size text;
  v_sku text;
  v_barcode text;
  v_cost numeric;
  v_sell numeric;
  v_min numeric;
  v_vactive boolean;
  v_open numeric;
  v_prefix text;
  v_norm jsonb := '[]'::jsonb;
  v_rec record;
  v_other record;
  v_pay_ids uuid[];
  v_del_ids uuid[];
  v_keep_ids uuid[];
  v_new_id uuid;
begin
  -- ----- ผู้ใช้ + สิทธิ์ -----
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบใหม่';
  end if;
  if not public.has_perm('products') then
    raise exception 'ไม่มีสิทธิ์จัดการสินค้า';
  end if;

  -- ----- ข้อมูลแบบสินค้า -----
  if p_group is null or jsonb_typeof(p_group) <> 'object' then
    raise exception 'ข้อมูลสินค้าไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
  end if;

  v_gid := public.product_json_uuid(p_group -> 'id', 'รหัสสินค้า');

  v_name := public.product_json_text(p_group -> 'name', 'ชื่อสินค้า');
  if v_name is null then
    raise exception 'กรุณากรอกชื่อสินค้า';
  end if;
  if char_length(v_name) > 200 then
    raise exception 'ชื่อสินค้ายาวเกินไป (สูงสุด 200 ตัวอักษร)';
  end if;

  v_category_id := public.product_json_uuid(p_group -> 'category_id', 'หมวดหมู่');

  v_color := public.product_json_text(p_group -> 'color', 'สี');
  if char_length(v_color) > 100 then
    raise exception 'ชื่อสียาวเกินไป (สูงสุด 100 ตัวอักษร)';
  end if;

  v_description := public.product_json_text(p_group -> 'description', 'รายละเอียดสินค้า');
  if char_length(v_description) > 2000 then
    raise exception 'รายละเอียดสินค้ายาวเกินไป (สูงสุด 2,000 ตัวอักษร)';
  end if;

  v_has_sizes := public.product_json_bool(p_group -> 'has_sizes', 'ตัวเลือก "มีไซส์"');
  if v_has_sizes is null then
    raise exception 'กรุณาระบุว่าสินค้านี้มีไซส์หรือไม่';
  end if;

  v_active := public.product_json_bool(p_group -> 'is_active', 'สถานะเปิดขาย');

  -- เวลาแก้ไขล่าสุดของแบบ ตอนที่โหลดฟอร์ม (ส่งกลับมาตามที่ได้รับทุกตัวอักษร) — บังคับเมื่อแก้แบบเดิม ตรวจหลังล็อกแถว
  v_ts := public.product_json_text(p_group -> 'updated_at', 'เวลาแก้ไขล่าสุด');
  if v_ts is not null then
    if v_ts !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-][0-9]{2}(:?[0-9]{2})?)$' then
      raise exception 'ข้อมูลสินค้าไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
    end if;
    begin
      v_expected := v_ts::timestamptz;
    exception when others then
      raise exception 'ข้อมูลสินค้าไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
    end;
  end if;

  -- รหัสคำขอ (สุ่มครั้งเดียวต่อฟอร์มเพิ่มสินค้าใหม่) — ใช้เฉพาะตอนสร้างแบบใหม่
  v_client_id := public.product_json_uuid(p_group -> 'client_id', 'รหัสคำขอ');

  -- ----- ไซส์ / SKU -----
  if p_variants is null or jsonb_typeof(p_variants) <> 'array' then
    raise exception 'ข้อมูลไซส์และราคาไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
  end if;
  v_count := jsonb_array_length(p_variants);
  if v_has_sizes then
    if v_count < 1 then
      raise exception 'กรุณาเพิ่มไซส์อย่างน้อย 1 ไซส์';
    end if;
    if v_count > 50 then
      raise exception 'สินค้าหนึ่งแบบมีได้ไม่เกิน 50 ไซส์';
    end if;
  elsif v_count <> 1 then
    raise exception 'สินค้าแบบไม่มีไซส์ต้องมี SKU และราคาชุดเดียว (ถ้ามีหลายไซส์ ให้ติ๊ก "มีไซส์")';
  end if;

  for v_elem in
    select e.elem from jsonb_array_elements(p_variants) as e(elem)
  loop
    v_idx := v_idx + 1;
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'ข้อมูลไซส์และราคาไม่ถูกต้อง กรุณาโหลดหน้าใหม่';
    end if;

    v_vid := public.product_json_uuid(v_elem -> 'id', 'รหัสรายการสินค้า');

    v_size := public.product_json_text(v_elem -> 'size', 'ไซส์');
    if v_has_sizes then
      if v_size is null then
        raise exception 'กรุณากรอกไซส์ให้ครบทุกแถว';
      end if;
      v_prefix := 'ไซส์ ' || v_size || ': ';
    else
      if v_size is not null then
        raise exception 'สินค้าแบบไม่มีไซส์ต้องไม่ระบุไซส์ (ถ้ามีหลายไซส์ ให้ติ๊ก "มีไซส์")';
      end if;
      v_prefix := '';
    end if;

    v_sku := public.product_json_text(v_elem -> 'sku', v_prefix || 'SKU ');
    if v_sku is null then
      raise exception '%กรุณากรอก SKU', v_prefix;
    end if;

    v_barcode := public.product_json_text(v_elem -> 'barcode', v_prefix || 'บาร์โค้ด');

    v_sell := public.product_json_num(v_elem -> 'sell_price', v_prefix || 'ราคาขาย');
    if v_sell is null then
      raise exception '%กรุณากรอกราคาขาย', v_prefix;
    end if;
    v_sell := round(v_sell, 2);
    if v_sell < 0 then
      raise exception '%ราคาขายต้องไม่ติดลบ', v_prefix;
    end if;
    if v_sell > 99999999.99 then
      raise exception '%ราคาขายสูงเกินไป', v_prefix;
    end if;

    v_cost := round(coalesce(public.product_json_num(v_elem -> 'cost_price', v_prefix || 'ราคาทุน'), 0), 2);
    if v_cost < 0 then
      raise exception '%ราคาทุนต้องไม่ติดลบ', v_prefix;
    end if;
    if v_cost > 99999999.99 then
      raise exception '%ราคาทุนสูงเกินไป', v_prefix;
    end if;

    v_min := coalesce(public.product_json_num(v_elem -> 'min_stock', v_prefix || 'จำนวนขั้นต่ำ'), 0);
    if v_min <> trunc(v_min) or v_min < 0 or v_min > 1000000 then
      raise exception '%จำนวนขั้นต่ำต้องเป็นจำนวนเต็ม 0 ถึง 1,000,000', v_prefix;
    end if;

    v_vactive := coalesce(public.product_json_bool(v_elem -> 'is_active', v_prefix || 'สถานะเปิดขาย'), true);

    v_open := coalesce(public.product_json_num(v_elem -> 'opening_qty', v_prefix || 'ยอดยกมา'), 0);
    if v_open <> trunc(v_open) or v_open < 0 or v_open > 100000 then
      raise exception '%ยอดยกมาต้องเป็นจำนวนเต็ม 0 ถึง 100,000 ชิ้น', v_prefix;
    end if;
    if v_open > 0 and v_vid is not null then
      raise exception '%ใส่ยอดยกมาได้เฉพาะรายการที่เพิ่มใหม่ — ของที่มีอยู่แล้วให้รับเข้าที่เมนูรับ-จ่ายสต๊อก', v_prefix;
    end if;

    v_norm := v_norm || jsonb_build_array(jsonb_build_object(
      'idx', v_idx,
      'id', v_vid,
      'size', v_size,
      'sku', v_sku,
      'barcode', v_barcode,
      'cost_price', v_cost,
      'sell_price', v_sell,
      'min_stock', v_min::integer,
      'is_active', v_vactive,
      'opening_qty', v_open::integer,
      'prefix', v_prefix
    ));
  end loop;

  -- ----- ซ้ำกันเองในข้อมูลที่ส่งมา -----
  if exists (
    select 1
      from jsonb_to_recordset(v_norm) as x(id uuid)
     where x.id is not null
     group by x.id
    having count(*) > 1
  ) then
    raise exception 'มีรายการซ้ำกันในข้อมูลที่ส่งมา กรุณาโหลดหน้าใหม่';
  end if;

  select min(x.size) as size into v_rec
    from jsonb_to_recordset(v_norm) as x(size text)
   where x.size is not null
   group by lower(x.size)
  having count(*) > 1
   limit 1;
  if found then
    raise exception 'ไซส์ "%" ซ้ำกัน — แต่ละไซส์ต้องไม่ซ้ำกัน', v_rec.size;
  end if;

  -- รหัสของไซส์หนึ่ง (SKU หรือบาร์โค้ด) ห้ามตรงกับรหัสของอีกไซส์ (หน้าขายสแกนหาแบบไม่สนตัวพิมพ์)
  with codes as (
    select x.idx, 'sku'::text as kind, x.sku as code
      from jsonb_to_recordset(v_norm) as x(idx integer, sku text)
    union all
    select x.idx, 'barcode'::text, x.barcode
      from jsonb_to_recordset(v_norm) as x(idx integer, barcode text)
     where x.barcode is not null
  )
  select a.code, a.kind as kind_a, b.kind as kind_b into v_rec
    from codes as a
    join codes as b on lower(a.code) = lower(b.code) and a.idx < b.idx
   order by a.idx, b.idx
   limit 1;
  if found then
    if v_rec.kind_a = 'sku' and v_rec.kind_b = 'sku' then
      raise exception 'SKU "%" ซ้ำกันในสินค้านี้ — แต่ละไซส์ต้องมี SKU ของตัวเอง', v_rec.code;
    end if;
    raise exception 'รหัส "%" ใช้ซ้ำกันหลายไซส์ในสินค้านี้ — SKU และบาร์โค้ดของแต่ละไซส์ต้องไม่ซ้ำกัน', v_rec.code;
  end if;

  if not public.has_perm('stock')
     and exists (select 1 from jsonb_to_recordset(v_norm) as x(opening_qty integer) where x.opening_qty > 0) then
    raise exception 'ไม่มีสิทธิ์รับ-จ่ายสต๊อก จึงใส่ยอดยกมาไม่ได้ — เว้นช่องยอดยกมาว่างไว้ แล้วให้ผู้มีสิทธิ์รับสินค้าเข้าที่เมนูรับ-จ่ายสต๊อก';
  end if;

  -- ----- บันทึกทีละคำขอ (กันสองเครื่องตั้ง SKU เดียวกันพร้อมกัน — ตรวจซ้ำแบบไม่สนตัวพิมพ์ได้แม่นยำ) -----
  perform pg_advisory_xact_lock(hashtext('newcute_save_product_group'));

  -- กดบันทึกสินค้าใหม่ซ้ำ (ครั้งแรกสำเร็จแล้วแต่เน็ตหลุดก่อนได้คำตอบ) = คืนแบบที่สร้างไว้แล้ว ไม่สร้างซ้ำ
  if v_gid is null and v_client_id is not null then
    select g.id into v_found_id
      from public.product_groups as g
     where g.client_id = v_client_id;
    if found then
      return public.product_group_json(v_found_id) || jsonb_build_object('already_saved', true);
    end if;
  end if;

  if v_category_id is not null
     and not exists (select 1 from public.categories as c where c.id = v_category_id) then
    raise exception 'ไม่พบหมวดหมู่ที่เลือก (อาจถูกลบไปแล้ว) กรุณาโหลดหน้าใหม่';
  end if;

  if v_gid is not null then
    select g.is_active, g.updated_at into v_old_active, v_old_updated
      from public.product_groups as g
     where g.id = v_gid
       for update;
    if not found then
      raise exception 'ไม่พบสินค้านี้ (อาจถูกลบไปแล้ว) กรุณาโหลดหน้าใหม่';
    end if;
    -- ฟอร์มต้องโหลดมาจากเวอร์ชันล่าสุด (ทุกการบันทึก/เปิด-ปิดใช้งาน/ลบหมวดหมู่ของแบบนี้ เปลี่ยน updated_at;
    -- ขายของ รับ-จ่ายสต๊อก เพิ่ม/ลบ/เรียงรูป ไม่เปลี่ยน)
    if v_expected is null then
      raise exception 'ข้อมูลสินค้าไม่ครบ (ไม่มีเวลาแก้ไขล่าสุด) กรุณาโหลดหน้าใหม่แล้วแก้ไขอีกครั้ง';
    end if;
    if v_expected <> v_old_updated then
      raise exception 'สินค้านี้ถูกแก้ไขจากเครื่องอื่นหลังจากที่คุณเปิดหน้านี้ — กรุณาโหลดหน้าใหม่แล้วแก้ไขอีกครั้ง';
    end if;
    v_existing := true;
    v_active := coalesce(v_active, v_old_active, true);
    -- ล็อกทุก SKU ของแบบนี้ เรียงตาม id (ลำดับเดียวกับ record_sale — กัน deadlock)
    perform 1
       from public.products as p
      where p.group_id = v_gid
      order by p.id
        for update;
  else
    v_active := coalesce(v_active, true);
    insert into public.product_groups as g (name, category_id, color, description, has_sizes, is_active, client_id)
    values (v_name, v_category_id, v_color, v_description, v_has_sizes, v_active, v_client_id)
    returning g.id into v_gid;
  end if;

  -- รายการที่มี id ต้องเป็นของแบบนี้
  select x.id into v_vid
    from jsonb_to_recordset(v_norm) as x(id uuid)
   where x.id is not null
     and not exists (select 1 from public.products as p where p.id = x.id and p.group_id = v_gid)
   limit 1;
  if found then
    raise exception 'ไม่พบบางไซส์ของสินค้านี้ (อาจถูกลบหรือแก้ไขจากเครื่องอื่น) กรุณาโหลดหน้าใหม่';
  end if;

  -- ----- ตรวจรูปแบบรหัส/ไซส์ เฉพาะค่าที่ใหม่หรือเปลี่ยน (ค่าเก่าจากระบบเดิมที่ไม่ได้แก้ ไม่บังคับ) -----
  for v_rec in
    select x.idx, x.id, x.size, x.sku, x.barcode, x.prefix,
           p.sku as old_sku, p.barcode as old_barcode, p.size as old_size
      from jsonb_to_recordset(v_norm) as x(idx integer, id uuid, size text, sku text, barcode text, prefix text)
      left join public.products as p on p.id = x.id
     order by x.idx
  loop
    if v_rec.size is not null and (v_rec.id is null or v_rec.size is distinct from v_rec.old_size) then
      if char_length(v_rec.size) > 20 then
        raise exception 'ไซส์ "%" ยาวเกินไป (สูงสุด 20 ตัวอักษร)', v_rec.size;
      end if;
      -- อักขระที่มองไม่เห็นกลางคำ (zero-width space, NBSP, ตัวคุม ฯลฯ) ทำให้ไซส์หน้าตาเหมือนกันแต่เป็นคนละไซส์
      if v_rec.size ~ '[\x01-\x1f\x7f-\x9f\xa0\xad\x1680\x180e\x2000-\x200f\x2028-\x202f\x205f-\x206f\x3000\xfeff]' then
        raise exception 'ไซส์ "%" มีอักขระพิเศษที่มองไม่เห็นปนอยู่ (มักติดมาตอนก๊อปวาง) — ลบช่องไซส์แล้วพิมพ์ใหม่', v_rec.size;
      end if;
    end if;
    if v_rec.id is null or v_rec.sku is distinct from v_rec.old_sku then
      if v_rec.sku !~ '^[ -~]+$' then
        raise exception '%SKU "%" ต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข หรือสัญลักษณ์เท่านั้น (ห้ามภาษาไทย)', v_rec.prefix, v_rec.sku;
      end if;
      if char_length(v_rec.sku) > 64 then
        raise exception '%SKU ยาวเกินไป (สูงสุด 64 ตัวอักษร)', v_rec.prefix;
      end if;
    end if;
    if v_rec.barcode is not null and (v_rec.id is null or v_rec.barcode is distinct from v_rec.old_barcode) then
      if v_rec.barcode !~ '^[ -~]+$' then
        raise exception '%บาร์โค้ด "%" ต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข หรือสัญลักษณ์เท่านั้น', v_rec.prefix, v_rec.barcode;
      end if;
      if char_length(v_rec.barcode) > 64 then
        raise exception '%บาร์โค้ดยาวเกินไป (สูงสุด 64 ตัวอักษร)', v_rec.prefix;
      end if;
    end if;
  end loop;

  -- ----- ไซส์เดิมที่ไม่ได้ส่งมา: ไม่มีประวัติ = ลบ / มีประวัติ = ปิดใช้งานเก็บไว้เป็นไซส์ที่เลิกใช้ (is_archived) -----
  -- fix-22: อยู่ในรอบตรวจนับที่ยังเปิดอยู่ = มีประวัติด้วย — ลบแถวทิ้งแล้วบรรทัดที่นับไว้จะหายตาม FK (on delete cascade)
  --         แบบเงียบๆ ; เก็บเป็นไซส์ที่เลิกใช้แทน หน้าตรวจนับจะเตือน "ไซส์นี้ถูกเอาออกจากสินค้าระหว่างนับ" และปรับยอดไม่ได้จนกว่าจะจัดการ
  select coalesce(array_agg(x.id), '{}'::uuid[]) into v_pay_ids
    from jsonb_to_recordset(v_norm) as x(id uuid)
   where x.id is not null;

  select coalesce(array_agg(l.id order by l.id) filter (where not l.has_history), '{}'::uuid[]),
         coalesce(array_agg(l.id order by l.id) filter (where l.has_history), '{}'::uuid[])
    into v_del_ids, v_keep_ids
    from (
      select p.id,
             (p.stock_qty <> 0
              or exists (select 1 from public.sale_items as si where si.product_id = p.id)
              or exists (select 1 from public.stock_movements as m where m.product_id = p.id)  -- fix-22 (ย้ายวงเล็บปิดลงไป)
              or exists (select 1                                                        -- fix-22
                           from public.stock_count_items as ci                           -- fix-22
                           join public.stock_counts as c on c.id = ci.count_id           -- fix-22
                          where ci.product_id = p.id                                     -- fix-22
                            and c.status = 'open')) as has_history                       -- fix-22
        from public.products as p
       where p.group_id = v_gid
         and p.id <> all (v_pay_ids)
    ) as l;

  -- เปลี่ยนเป็นแบบมีไซส์: SKU เดิมที่ไม่มีไซส์และมีประวัติแล้ว ต้องใส่ไซส์ให้ (ไม่งั้นสต๊อก/ประวัติของมันจะหายจากการ์ด)
  if v_has_sizes then
    select p.sku,                                                                       -- fix-22
           (p.stock_qty <> 0                                                            -- fix-22
            or exists (select 1 from public.sale_items as si where si.product_id = p.id)  -- fix-22
            or exists (select 1 from public.stock_movements as m where m.product_id = p.id)) as old_history,  -- fix-22
           (select c.name                                                               -- fix-22
              from public.stock_count_items as ci                                       -- fix-22
              join public.stock_counts as c on c.id = ci.count_id                       -- fix-22
             where ci.product_id = p.id                                                 -- fix-22
               and c.status = 'open'                                                    -- fix-22
             order by c.created_at, c.id                                                -- fix-22
             limit 1) as count_name                                                     -- fix-22
      into v_rec                                                                        -- fix-22
      from public.products as p
     where p.id = any (v_keep_ids)
       and nullif(btrim(p.size), '') is null
     limit 1;
    if found then
      -- fix-22: ไม่เคยขาย/รับ-จ่าย/ไม่มีสต๊อก แต่อยู่ในรอบตรวจนับที่ยังเปิด → บอกชื่อรอบ (ข้อความเดิมจะบอกเหตุผลที่ไม่จริง)
      if not v_rec.old_history and v_rec.count_name is not null then                   -- fix-22
        raise exception 'สินค้าเดิม (SKU "%") อยู่ในรอบตรวจนับ "%" ที่ยังเปิดอยู่ ลบไม่ได้ — ตอนเปลี่ยนเป็นแบบมีไซส์ ให้กำหนดไซส์ให้รายการเดิมด้วย (หรือเอาสินค้านี้ออกจากรายการนับของรอบนั้นก่อน)',  -- fix-22
          v_rec.sku, v_rec.count_name;                                                  -- fix-22
      end if;                                                                           -- fix-22
      raise exception 'สินค้าเดิม (SKU "%") เคยขายหรือรับ-จ่ายสต๊อกแล้ว ลบไม่ได้ — ตอนเปลี่ยนเป็นแบบมีไซส์ ให้กำหนดไซส์ให้รายการเดิมด้วย', v_rec.sku;
    end if;
  end if;

  -- ไซส์ที่ส่งมา ห้ามชนกับไซส์เดิมที่ถูกปิดใช้งานเก็บไว้ (ให้เปิดใช้งานรายการเดิมแทนการเพิ่มใหม่)
  select k.size, k.sku into v_rec
    from public.products as k
    join jsonb_to_recordset(v_norm) as x(size text)
      on lower(coalesce(nullif(btrim(k.size), ''), '')) = lower(coalesce(x.size, ''))
   where k.id = any (v_keep_ids)
   limit 1;
  if found then
    if nullif(btrim(v_rec.size), '') is null then
      raise exception 'สินค้านี้มีรายการเดิม (SKU "%") ที่เคยขาย/รับ-จ่ายสต๊อก หรืออยู่ในรอบตรวจนับที่ยังเปิดอยู่ — ให้แก้ไขรายการเดิมแทนการเพิ่มใหม่', v_rec.sku;  -- fix-22: เพิ่มเหตุผล "รอบตรวจนับ"
    end if;
    raise exception 'ไซส์ "%" มีอยู่แล้ว (SKU "%" ปิดใช้งานอยู่เพราะเคยขาย/รับ-จ่ายสต๊อก หรืออยู่ในรอบตรวจนับที่ยังเปิดอยู่) — ให้เปิดใช้งานไซส์เดิมแทนการเพิ่มใหม่', btrim(v_rec.size), v_rec.sku;  -- fix-22: เพิ่มเหตุผล "รอบตรวจนับ"
  end if;

  -- ไซส์ที่จะถูกเก็บเป็น "เลิกใช้" แต่ราคา/จำนวนขั้นต่ำติดลบค้างจากระบบเก่า: แก้แถวนั้นไม่ได้ (ข้อบังคับของ fix-01)
  -- → บอกเป็นภาษาไทยให้แก้ค่าก่อน (ตรวจก่อนเรื่องสต๊อก เพราะแถวแบบนี้ปรับยอดสต๊อกไม่ได้จนกว่าจะแก้ราคา)
  select p.size, p.sku into v_rec
    from public.products as p
   where p.id = any (v_keep_ids)
     and (p.sell_price < 0 or p.cost_price < 0 or p.min_stock < 0)
     and (p.is_active is distinct from false
          or p.is_archived is distinct from true
          or p.name is distinct from v_name
          or p.color is distinct from v_color
          or p.category_id is distinct from v_category_id)
   order by public.product_size_rank(p.size), lower(p.size), p.id
   limit 1;
  if found then
    raise exception 'ไซส์ "%" (SKU "%") มีราคาหรือจำนวนขั้นต่ำติดลบค้างจากระบบเก่า — ใส่ไซส์นี้กลับในรายการ แก้ค่าให้ถูกแล้วบันทึกก่อน จึงจะเอาออกได้',
      coalesce(v_rec.size, 'ไม่มีไซส์'), v_rec.sku;
  end if;

  -- ไซส์ปัจจุบันที่จะเอาออกแต่ยังมีสต๊อกเหลือ: ห้าม — ถ้าเก็บเป็น "เลิกใช้" (ปิดใช้งาน) สต๊อกนั้นจะหายจาก
  -- หน้าสต๊อก มูลค่าสต๊อก และแจ้งเตือนของใกล้หมด (ไซส์ที่เลิกใช้ไปแล้วก่อนหน้านี้ไม่นับ)
  select p.size, p.sku, p.stock_qty into v_rec
    from public.products as p
   where p.id = any (v_keep_ids)
     and not p.is_archived
     and p.stock_qty <> 0
   order by public.product_size_rank(p.size), lower(p.size), p.id
   limit 1;
  if found then
    raise exception 'ไซส์ "%" (SKU "%") ยังมีสต๊อก % ชิ้น เอาออกไม่ได้ — ปรับยอดเป็น 0 ที่เมนูรับ-จ่ายสต๊อกก่อน หรือปิดขายเฉพาะไซส์นี้แทน',
      coalesce(v_rec.size, 'ไม่มีไซส์'), v_rec.sku, v_rec.stock_qty;
  end if;

  delete from public.products as p
   where p.id = any (v_del_ids);

  update public.products as p
     set is_active = false,
         is_archived = true,
         name = v_name,
         color = v_color,
         category_id = v_category_id
   where p.id = any (v_keep_ids)
     and (p.is_active is distinct from false
          or p.is_archived is distinct from true
          or p.name is distinct from v_name
          or p.color is distinct from v_color
          or p.category_id is distinct from v_category_id);

  -- ----- SKU/บาร์โค้ด ห้ามตรงกับ SKU หรือบาร์โค้ดของสินค้าอื่น (ไม่สนตัวพิมพ์เล็ก/ใหญ่) -----
  for v_rec in
    select x.idx, x.id, x.sku, x.barcode, p.sku as old_sku, p.barcode as old_barcode
      from jsonb_to_recordset(v_norm) as x(idx integer, id uuid, sku text, barcode text)
      left join public.products as p on p.id = x.id
     order by x.idx
  loop
    if v_rec.id is null or v_rec.sku is distinct from v_rec.old_sku then
      select o.name, o.size, o.color into v_other
        from public.products as o
       where o.id <> all (v_pay_ids)
         and (lower(btrim(o.sku)) = lower(v_rec.sku) or lower(btrim(o.barcode)) = lower(v_rec.sku))
       order by o.created_at, o.id
       limit 1;
      if found then
        raise exception 'SKU "%" ซ้ำกับสินค้า "%"', v_rec.sku, public.product_label_text(v_other.name, v_other.size, v_other.color);
      end if;
    end if;
    if v_rec.barcode is not null and (v_rec.id is null or v_rec.barcode is distinct from v_rec.old_barcode) then
      select o.name, o.size, o.color into v_other
        from public.products as o
       where o.id <> all (v_pay_ids)
         and (lower(btrim(o.barcode)) = lower(v_rec.barcode) or lower(btrim(o.sku)) = lower(v_rec.barcode))
       order by o.created_at, o.id
       limit 1;
      if found then
        raise exception 'บาร์โค้ด "%" ซ้ำกับสินค้า "%"', v_rec.barcode, public.product_label_text(v_other.name, v_other.size, v_other.color);
      end if;
    end if;
  end loop;

  -- ----- แก้ไซส์เดิม (2 ขั้น: SKU/บาร์โค้ดที่เปลี่ยนใส่ค่าชั่วคราวก่อน → สลับ SKU ระหว่างไซส์ได้) -----
  update public.products as p
     set name = v_name,
         color = v_color,
         category_id = v_category_id,
         size = x.size,
         sku = case when x.sku is distinct from p.sku then '~' || p.id::text else p.sku end,
         barcode = case when x.barcode is distinct from p.barcode then null else p.barcode end,
         cost_price = x.cost_price,
         sell_price = x.sell_price,
         min_stock = x.min_stock,
         is_active = (v_active and x.is_active),
         is_archived = false
    from jsonb_to_recordset(v_norm) as x(id uuid, size text, sku text, barcode text,
                                          cost_price numeric, sell_price numeric, min_stock integer, is_active boolean)
   where p.id = x.id;

  update public.products as p
     set sku = x.sku,
         barcode = x.barcode
    from jsonb_to_recordset(v_norm) as x(id uuid, sku text, barcode text)
   where p.id = x.id
     and (p.sku is distinct from x.sku or p.barcode is distinct from x.barcode);

  -- ----- เพิ่มไซส์ใหม่ (+ ยอดยกมา บันทึกเป็นรับเข้าแบบเดียวกับ move_stock) -----
  for v_rec in
    select x.idx, x.size, x.sku, x.barcode, x.cost_price, x.sell_price, x.min_stock, x.is_active, x.opening_qty
      from jsonb_to_recordset(v_norm) as x(idx integer, id uuid, size text, sku text, barcode text,
                                           cost_price numeric, sell_price numeric, min_stock integer,
                                           is_active boolean, opening_qty integer)
     where x.id is null
     order by x.idx
  loop
    insert into public.products as p
      (group_id, name, sku, barcode, category_id, size, color,
       cost_price, sell_price, stock_qty, min_stock, is_active)
    values
      (v_gid, v_name, v_rec.sku, v_rec.barcode, v_category_id, v_rec.size, v_color,
       v_rec.cost_price, v_rec.sell_price, 0, v_rec.min_stock, v_active and v_rec.is_active)
    returning p.id into v_new_id;

    if v_rec.opening_qty > 0 then
      update public.products as p
         set stock_qty = v_rec.opening_qty
       where p.id = v_new_id;

      insert into public.stock_movements
        (product_id, type, qty, qty_before, qty_after, note, created_by)
      values
        (v_new_id, 'in', v_rec.opening_qty, 0, v_rec.opening_qty, 'ยอดยกมา', v_uid);
    end if;
  end loop;

  -- ----- แก้หัวแบบสินค้า (ทำหลังสุด: ทุกไซส์ตรงกับแบบแล้ว trigger ซิงก์จึงไม่ต้องแก้อะไรเพิ่ม) -----
  if v_existing then
    update public.product_groups as g
       set name = v_name,
           category_id = v_category_id,
           color = v_color,
           description = v_description,
           has_sizes = v_has_sizes,
           is_active = v_active
     where g.id = v_gid;
  end if;

  return public.product_group_json(v_gid) || jsonb_build_object('already_saved', false);
end;
$$;

-- =========================================================================
-- 3) delete_product_group — คัดลอกจาก supabase-fix-02.sql ทุกตัวอักษร + บรรทัด "fix-22"
--    มีไซส์อยู่ในรอบตรวจนับที่ยังเปิดอยู่ = ลบไม่ได้ (บอกชื่อรอบ)
-- =========================================================================
create or replace function public.delete_product_group(p_group_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_paths text[];
  v_rec record;
begin
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบใหม่';
  end if;
  if not public.has_perm('products') then
    raise exception 'ไม่มีสิทธิ์จัดการสินค้า';
  end if;
  if p_group_id is null then
    raise exception 'กรุณาเลือกสินค้า';
  end if;

  perform 1
     from public.product_groups as g
    where g.id = p_group_id
      for update;
  if not found then
    raise exception 'ไม่พบสินค้านี้ (อาจถูกลบไปแล้ว) กรุณาโหลดหน้าใหม่';
  end if;

  -- ล็อก SKU ก่อนตรวจ: บิลที่กำลังบันทึกพร้อมกันจะรอ หรือเราจะเห็นบิลนั้นแล้ว
  perform 1
     from public.products as p
    where p.group_id = p_group_id
    order by p.id
      for update;

  if exists (
    select 1
      from public.products as p
      join public.sale_items as si on si.product_id = p.id
     where p.group_id = p_group_id
  ) then
    raise exception 'สินค้านี้มีประวัติการขาย ลบไม่ได้ — ให้ปิดใช้งานแทน';
  end if;

  -- ยังมีสต๊อกเหลือ: ห้ามลบ (ไม่งั้นสต๊อกและประวัติรับ-จ่ายหายไปทั้งหมด — ผู้มีแค่สิทธิ์จัดการสินค้า
  -- รับ-จ่ายสต๊อกไม่ได้ ก็ต้องลบสต๊อกทิ้งไม่ได้เหมือนกัน)
  select p.sku, p.stock_qty into v_rec
    from public.products as p
   where p.group_id = p_group_id
     and p.stock_qty <> 0
   order by p.is_archived, public.product_size_rank(p.size), lower(p.size), p.id
   limit 1;
  if found then
    raise exception 'สินค้านี้ยังมีสต๊อกเหลืออยู่ (SKU "%" เหลือ % ชิ้น) ลบไม่ได้ — ปรับยอดสต๊อกเป็น 0 ที่เมนูรับ-จ่ายสต๊อกก่อน หรือปิดใช้งานแทน',
      v_rec.sku, v_rec.stock_qty;
  end if;

  -- fix-22: มีไซส์อยู่ในรอบตรวจนับที่ยังเปิดอยู่ → ห้ามลบ (ลบแล้วบรรทัดที่นับไว้หายตาม FK on delete cascade แบบเงียบๆ)
  --         ล็อกสินค้าทุกไซส์ไว้แล้ว: set_stock_count_item ที่กำลังเพิ่มบรรทัดพร้อมกัน (ล็อก for share) ต้องรอ/เราเห็นบรรทัดนั้นแล้ว
  select c.name, p.sku into v_rec                                                   -- fix-22
    from public.products as p                                                       -- fix-22
    join public.stock_count_items as ci on ci.product_id = p.id                     -- fix-22
    join public.stock_counts as c on c.id = ci.count_id                             -- fix-22
   where p.group_id = p_group_id                                                    -- fix-22
     and c.status = 'open'                                                          -- fix-22
   order by c.created_at, c.id, public.product_size_rank(p.size), lower(p.size), p.id  -- fix-22
   limit 1;                                                                         -- fix-22
  if found then                                                                     -- fix-22
    raise exception 'สินค้านี้อยู่ในรอบตรวจนับ "%" ที่ยังเปิดอยู่ (SKU "%") ลบไม่ได้ — เอาสินค้านี้ออกจากรายการนับของรอบนั้น หรือปรับยอด/ยกเลิกรอบนั้นให้เสร็จก่อน',  -- fix-22
      v_rec.name, v_rec.sku;                                                        -- fix-22
  end if;                                                                           -- fix-22

  select coalesce(array_agg(i.path order by i.sort_order, i.created_at, i.id), '{}'::text[])
    into v_paths
    from public.product_images as i
   where i.group_id = p_group_id;

  -- ประวัติรับ-จ่ายสต๊อกของ SKU เหล่านี้ถูกลบตาม (stock_movements on delete cascade)
  delete from public.products as p where p.group_id = p_group_id;
  delete from public.product_images as i where i.group_id = p_group_id;
  delete from public.product_groups as g where g.id = p_group_id;

  return jsonb_build_object('deleted', true, 'id', p_group_id, 'image_paths', to_jsonb(v_paths));
end;
$$;

-- =========================================================================
-- 4) move_stock — คัดลอกจาก supabase-fix-08-lock-order.sql ทุกตัวอักษร + บรรทัด "fix-22"
--    ไซส์ที่เลิกใช้ (is_archived) รับ-จ่าย/ปรับยอดไม่ได้ ; ไซส์ที่แค่ปิดขายยังทำได้ตามปกติ
--    (ข้อความล็อก "where p.id = p_product_id for no key update" ต้องคงไว้ — ตารางตรวจท้าย fix-08 แถว 6 ค้นหาข้อความนี้)
-- =========================================================================
create or replace function public.move_stock(
  p_product_id uuid,
  p_type text,
  p_qty integer,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_note text;
  v_before integer;
  v_after integer;
  v_stored integer;
  v_move_id uuid;
  v_created_at timestamptz;
  v_archived boolean; -- fix-22
begin
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบใหม่';
  end if;
  if not public.has_perm('stock') then
    raise exception 'ไม่มีสิทธิ์รับ-จ่ายสต๊อก';
  end if;
  if p_product_id is null then
    raise exception 'กรุณาเลือกสินค้า';
  end if;
  if p_type is null or p_type not in ('in', 'out', 'adjust', 'return') then
    raise exception 'ประเภทรายการสต๊อกไม่ถูกต้อง';
  end if;
  if p_qty is null then
    raise exception 'กรุณาระบุจำนวน';
  end if;
  if p_qty > 100000 then
    raise exception 'จำนวนต้องไม่เกิน 100,000 ชิ้น';
  end if;
  if p_type = 'adjust' then
    if p_qty < 0 then
      raise exception 'ยอดที่นับได้จริงต้องไม่ติดลบ';
    end if;
  elsif p_qty < 1 then
    raise exception 'จำนวนต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป';
  end if;

  v_note := nullif(btrim(p_note), '');
  if length(v_note) > 500 then
    raise exception 'หมายเหตุยาวเกิน 500 ตัวอักษร';
  end if;

  -- ล็อกแถวสินค้า กันสองเครื่องแก้สต๊อกตัวเดียวกันพร้อมกัน
  select p.stock_qty, p.is_archived into v_before, v_archived -- fix-22: อ่านสถานะไซส์ที่เลิกใช้มาด้วย
    from public.products as p
   where p.id = p_product_id
     for no key update;
  if not found then
    raise exception 'ไม่พบสินค้านี้ (อาจถูกลบไปแล้ว)';
  end if;
  -- fix-22: ไซส์ที่ถูกเอาออกจากสินค้าแล้ว (หน้าที่เปิดค้างอีกเครื่องยังเห็นอยู่) — บันทึกไปสต๊อกจะไปอยู่บนไซส์
  --         ที่มองไม่เห็นในหน้าสต๊อก/ตรวจนับ/รายงาน ขายก็ไม่ได้ ; ไซส์ที่แค่ปิดขาย (ไม่ได้เลิกใช้) ยังทำได้ตามปกติ
  if v_archived then                                                                                     -- fix-22
    raise exception 'ไซส์นี้ถูกเอาออกจากสินค้าแล้ว — โหลดหน้าใหม่ (ถ้ายังต้องใช้ ให้กด "นำกลับมาใช้" ที่หน้าแก้ไขสินค้า)'; -- fix-22
  end if;                                                                                                -- fix-22
  v_before := coalesce(v_before, 0);

  if p_type in ('in', 'return') then
    v_after := v_before + p_qty;
    v_stored := p_qty;
    if v_after < 0 then
      -- สต๊อกติดลบค้างมาจากระบบเก่า
      raise exception 'สต๊อกสินค้านี้ติดลบอยู่ (% ชิ้น) กรุณาใช้ "ปรับยอด" ให้ตรงกับของจริงก่อน', v_before;
    end if;
  elsif p_type = 'out' then
    v_after := v_before - p_qty;
    v_stored := p_qty;
    if v_after < 0 then
      raise exception 'สต๊อกไม่พอ เหลือ % ชิ้น', v_before;
    end if;
  else
    -- adjust: p_qty คือยอดนับจริง
    if p_qty = v_before then
      raise exception 'ยอดนับเท่ากับในระบบอยู่แล้ว ไม่ต้องปรับ';
    end if;
    v_after := p_qty;
    v_stored := v_after - v_before;
  end if;

  update public.products as p
     set stock_qty = v_after
   where p.id = p_product_id;

  insert into public.stock_movements as m
    (product_id, type, qty, qty_before, qty_after, note, created_by)
  values
    (p_product_id, p_type, v_stored, v_before, v_after, v_note, v_uid)
  returning m.id, m.created_at into v_move_id, v_created_at;

  return jsonb_build_object(
    'id', v_move_id,
    'product_id', p_product_id,
    'type', p_type,
    'qty', v_stored,
    'qty_before', v_before,
    'qty_after', v_after,
    'note', v_note,
    'created_at', v_created_at
  );
end;
$$;

-- =========================================================================
-- 5) สิทธิ์เรียกใช้ — เหมือนต้นฉบับทุกตัว (create or replace คงสิทธิ์เดิมไว้อยู่แล้ว ใส่ซ้ำกันพลาด)
-- =========================================================================
revoke all on function public.product_variant_rows(uuid) from public, anon, authenticated;
revoke all on function public.save_product_group(jsonb, jsonb) from public, anon;
grant execute on function public.save_product_group(jsonb, jsonb) to authenticated;
revoke all on function public.delete_product_group(uuid) from public, anon;
grant execute on function public.delete_product_group(uuid) to authenticated;
revoke all on function public.move_stock(uuid, text, integer, text) from public, anon;
grant execute on function public.move_stock(uuid, text, integer, text) to authenticated;

notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้) — ทุกแถวต้องขึ้นต้นด้วย "ถูกต้อง"
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'เอาไซส์ออกจากสินค้า: ไซส์ที่อยู่ในรอบตรวจนับที่ยังเปิดอยู่ถูกเก็บเป็นไซส์ที่เลิกใช้ ไม่ลบทิ้ง (save_product_group + ป้ายในฟอร์ม)',
        (select case when count(*) = 2
                      and bool_and(p.prosrc like '%fix-22%' and p.prosrc like '%public.stock_count_items%'
                                   and p.prosrc like '%c.status = ''open''%')
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in ('public.save_product_group(jsonb, jsonb)'::regprocedure,
                          'public.product_variant_rows(uuid)'::regprocedure))),
    (2, 'ลบทั้งสินค้า: มีไซส์อยู่ในรอบตรวจนับที่ยังเปิดอยู่ = ลบไม่ได้ (delete_product_group)',
        (select case when p.prosrc like '%fix-22%' and p.prosrc like '%public.stock_count_items%'
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid = 'public.delete_product_group(uuid)'::regprocedure)),
    (3, 'รับ-จ่ายสต๊อก: ไซส์ที่เลิกใช้บันทึกไม่ได้ + ยังล็อกสินค้าแบบ no key update (move_stock)',
        (select case when p.prosrc like '%fix-22%' and p.prosrc like '%v_archived%'
                      and position('where p.id = p_product_id for no key update'
                                   in regexp_replace(lower(p.prosrc), '\s+', ' ', 'g')) > 0
                     then 'ถูกต้อง' else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid = 'public.move_stock(uuid, text, integer, text)'::regprocedure)),
    (4, 'สิทธิ์: ผู้ล็อกอินเรียก save_product_group / delete_product_group / move_stock ได้ ; anon และ PUBLIC เรียกไม่ได้ ; security definer + search_path = public',
        (select case when count(*) = 3
                      and bool_and(p.prosecdef and p.proconfig = array['search_path=public']
                                   and has_function_privilege('authenticated', p.oid, 'EXECUTE')
                                   and not has_function_privilege('anon', p.oid, 'EXECUTE')
                                   and not exists (select 1
                                                     from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as a
                                                    where a.grantee = 0 and a.privilege_type = 'EXECUTE'))
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid in ('public.save_product_group(jsonb, jsonb)'::regprocedure,
                          'public.delete_product_group(uuid)'::regprocedure,
                          'public.move_stock(uuid, text, integer, text)'::regprocedure))),
    (5, 'สิทธิ์: ตัวช่วยภายใน product_variant_rows เรียกตรงจาก API ไม่ได้ (anon / authenticated / PUBLIC)',
        (select case when not has_function_privilege('anon', p.oid, 'EXECUTE')
                      and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
                      and not exists (select 1
                                        from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as a
                                       where a.grantee = 0 and a.privilege_type = 'EXECUTE')
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_proc as p
          where p.oid = 'public.product_variant_rows(uuid)'::regprocedure))
  ) as x(ord, item, value)
 order by x.ord;
