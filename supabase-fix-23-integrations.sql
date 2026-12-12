-- =========================================================================
-- supabase-fix-23-integrations.sql — ระบบเชื่อมต่อแพลตฟอร์ม: ออเดอร์ที่ "ยกเลิกบางชิ้นก่อนส่ง" แล้วถูกยกเลิกทั้งออเดอร์หลังส่งของ
--
-- บอสสั่ง 11/12/2569 "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
--
-- อาการที่แก้ (R1-C5)
--   ออเดอร์สั่ง 3 ชิ้น ยกเลิกไป 1 ชิ้นก่อนส่งของ → ระบบถือสต๊อกไว้ 2 ชิ้น (ถูกต้อง)
--   ส่งของแล้ว ภายหลังทั้งออเดอร์ถูกยกเลิก (เช่น ส่งไม่สำเร็จ ของตีกลับ) → ระบบเดิมคิด "ของที่ออกจากร้าน" = 3 − ยกเว้น
--   (ไม่สนชิ้นที่ยกเลิกไปตั้งแต่ก่อนส่ง) จึงตัดสต๊อกบนชั้นเพิ่มอีก 1 ชิ้นที่ไม่เคยออกจากร้าน
--   → แอดมินยืนยันรับคืน 2 ชิ้นที่กลับมาจริง สต๊อกยังขาด 1 ชิ้นถาวร (ถ้าสต๊อกบนชั้นเป็น 0 ตอนนั้น
--     ออเดอร์ที่ยกเลิกแล้วกลับขึ้นว่า "ขายเกิน" และส่งสต๊อกที่ต่ำลงไปทุกช่องทาง)
--   เกิดได้ทั้งออเดอร์จากไฟล์ CSV (จำนวนยกเลิกยังเป็น 1) และจาก Lazada/TikTok (แจ้งยกเลิกทุกชิ้นตอนยกเลิกทั้งออเดอร์)
--
-- ไฟล์นี้ทำอะไร
--   1) channel_order_lines เพิ่มคอลัมน์ qty_cancelled_active (integer ว่างได้ ไม่มีค่าเริ่มต้น)
--      = "จำนวนที่ยกเลิก ตอนที่ออเดอร์ยังขายอยู่ครั้งล่าสุด" — เพิ่มคอลัมน์เปล่าเท่านั้น ไม่เขียนค่าใดลงแถวเดิม (ทุกแถวเดิม = ว่าง)
--   2) channel_order_apply คัดลอกจาก supabase-fix-08-lock-order.sql ทุกตัวอักษร + บรรทัดที่มีป้าย "fix-23":
--      - ทุกครั้งที่ออเดอร์ยังขายอยู่ จำจำนวนที่ยกเลิกของแต่ละบรรทัดไว้ (qty_cancelled_active)
--      - ยกเลิก/หมดอายุ "หลังส่งของ": ของที่ออกจากร้าน = จำนวน − ที่ยกเลิกไว้ตอนยังขายอยู่ − ยกเว้น
--        (เดิม = จำนวน − ยกเว้น) → ตอนยกเลิกไม่ตัดสต๊อกเพิ่ม และยืนยันรับคืนครบแล้วสต๊อกกลับเท่าเดิม/แจ้งเตือนหาย
--      - บรรทัดที่ไม่เคยเห็นตอนยังขายอยู่ (ค่าว่าง — รวมทุกแถวเดิมก่อนรันไฟล์นี้) = แบบเดิมทุกอย่าง
--        (เช่น ออเดอร์ที่เห็นครั้งแรกในสถานะยกเลิกหลังส่งของ ยังตัดตามจริงแล้วรอแอดมินยืนยันรับคืน)
--      สิทธิ์เรียกใช้เหมือนเดิม: ไม่มีใครเรียกตรงได้ (เรียกผ่าน record_channel_order / cancel_channel_order /
--      confirm_return_restock / resolve_channel_order เท่านั้น)
--   ไม่แก้ข้อมูลเดิม: ไม่ insert/update/delete แถวใดตอนรันไฟล์นี้ ; ออเดอร์ที่โดนบัคไปแล้วคงเดิม
--   (ถ้าต้องการแก้ให้ปรับสต๊อกที่เมนูรับ-จ่ายสต๊อกเอง) ; ค่าในคอลัมน์ใหม่ถูกเขียนเฉพาะตอนออเดอร์ถูกประมวลผลครั้งถัดไป
--   ข้อจำกัด: ออเดอร์ที่ส่งของไปแล้วก่อนรันไฟล์นี้ และถูกยกเลิกทั้งออเดอร์โดยไม่มีอัปเดตสถานะ "ยังขายอยู่" มาอีกเลย
--   ยังคิดแบบเดิม (ระบบไม่รู้ว่าตอนยังขายอยู่ยกเลิกไปกี่ชิ้น) — ให้ตรวจออเดอร์แบบนี้ที่แท็บ "รอยืนยันรับคืน"
--
-- แอปไม่ต้องรอไฟล์นี้: หน้าจอ/worker ไม่ได้อ่านคอลัมน์ใหม่ ใช้ได้ทั้งก่อนและหลังรัน
--
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > กด Run
--   - ต้องรัน supabase-fix-03-integrations.sql และ supabase-fix-08-lock-order.sql มาก่อน
--     (ไฟล์นี้ตรวจให้ ถ้ายังไม่ได้รันจะหยุดทันทีโดยไม่แก้อะไร)
--   - รันซ้ำได้ปลอดภัย (ทั้งไฟล์สำเร็จทั้งหมดหรือไม่เปลี่ยนอะไรเลย) ไม่ต้องหยุดร้าน
--   - สำคัญ: ถ้ารัน supabase-fix-03-integrations.sql หรือ supabase-fix-08-lock-order.sql ซ้ำภายหลัง
--     ต้องรันไฟล์นี้ซ้ำต่อท้าย (ไฟล์เหล่านั้นเขียน channel_order_apply กลับเป็นแบบเดิม — ตารางตรวจผลจะขึ้น "ยังเป็นแบบเดิม")
--   - รันเสร็จแล้ว SQL Editor จะแสดงตารางตรวจผล — ทุกแถวต้องเป็น "ถูกต้อง"
-- =========================================================================

begin;

-- =========================================================================
-- 0) ตรวจของที่ต้องมีก่อน (fix-03: ระบบเชื่อมต่อแพลตฟอร์ม, fix-08: channel_order_apply แบบล็อกสินค้าก่อนเขียนบิล)
-- =========================================================================
do $$
begin
  if to_regclass('public.channel_orders') is null
     or to_regclass('public.channel_order_lines') is null
     or to_regclass('public.integration_channels') is null
     or to_regprocedure('public.channel_order_apply(uuid, uuid)') is null
     or to_regprocedure('public.record_channel_order(uuid, jsonb, text)') is null
     or to_regprocedure('public.cancel_channel_order(uuid, text, text, text, boolean, timestamptz)') is null
     or to_regprocedure('public.confirm_return_restock(uuid, integer)') is null
     or to_regprocedure('public.resolve_channel_order(uuid, text)') is null
     or to_regprocedure('public.integration_channel_options(text, jsonb)') is null
     or to_regprocedure('public.integration_platform_label(text)') is null
     or to_regprocedure('public.integration_enqueue(uuid, uuid, text, timestamptz)') is null then
    raise exception 'ต้องรัน supabase-fix-03-integrations.sql และ supabase-fix-08-lock-order.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
  -- channel_order_apply ต้องเป็นแบบ fix-08 (ล็อกสินค้าแบบ no key update) — ไฟล์นี้คัดลอกต่อจากแบบนั้น
  if position('for no key update' in (select p.prosrc from pg_proc as p
                                       where p.oid = to_regprocedure('public.channel_order_apply(uuid, uuid)'))) = 0 then
    raise exception 'ต้องรัน supabase-fix-08-lock-order.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end
$$;

-- =========================================================================
-- 1) คอลัมน์ใหม่ (ว่างได้ ไม่มีค่าเริ่มต้น = ไม่เขียนทับแถวเดิม ไม่ต้องเขียนตารางใหม่ทั้งตาราง)
--    สิทธิ์ตามตารางเดิม (ผู้ดูแลอ่านได้ / service_role ทั้งหมด) — ไม่ต้อง grant เพิ่ม
-- =========================================================================
alter table public.channel_order_lines add column if not exists qty_cancelled_active integer;

comment on column public.channel_order_lines.qty_cancelled_active is
  'fix-23: จำนวนที่ยกเลิก ณ ตอนที่ออเดอร์ยังขายอยู่ครั้งล่าสุด (ว่าง = ไม่เคยเห็นตอนยังขายอยู่) — ใช้คิดของที่ออกจากร้านเมื่อออเดอร์ถูกยกเลิก/หมดอายุหลังส่งของ';

-- =========================================================================
-- 2) channel_order_apply — คัดลอกจาก supabase-fix-08-lock-order.sql ทุกตัวอักษร + บรรทัดที่มีป้าย "fix-23"
-- =========================================================================
-- หัวใจของระบบออเดอร์: ทำให้ "สต๊อกที่ออเดอร์นี้ถือไว้" และบิล ตรงกับสถานะล่าสุดของออเดอร์
--   ต่อบรรทัด (เฉพาะที่จับคู่สินค้าแล้ว):
--     ต้องออกจากร้าน (out) = สถานะยังขายอยู่ → จำนวน − ยกเลิก − ยกเว้น
--                            ยกเลิก/หมดอายุ "หลังส่งของ" → จำนวน − ยกเลิกไว้ตอนยังขายอยู่ − ยกเว้น (fix-23)
--                              (ของยังไม่กลับ จนกว่าแอดมินยืนยันรับคืน ; ชิ้นที่ยกเลิกก่อนส่งไม่เคยออกจากร้าน
--                               — ไม่ใช้จำนวนยกเลิกตอนนี้ เพราะแพลตฟอร์มแจ้งยกเลิกทุกชิ้นตอนยกเลิกทั้งออเดอร์)
--                            ยกเลิก/หมดอายุก่อนส่งของ, ยังไม่จ่าย (ตั้ง "ตัดเมื่อจ่ายแล้ว") → 0
--     เป้าหมาย = max(0, out − รับของคืนแล้ว) — ออเดอร์ที่เพิ่งเห็นครั้งแรกในสถานะคืนของ/ยกเลิกหลังส่ง ก็ตัดตามจริง
--       (ของออกจากร้านไปแล้ว) แล้วค่อยคืนเมื่อแอดมินยืนยันรับของ
--     ถือไว้ < เป้าหมาย → ตัดเท่าที่สต๊อกมี ส่วนที่ขาด = ขายเกิน / ถือไว้ > เป้าหมาย → คืนส่วนเกิน
--   สต๊อกไม่มีทางติดลบ และไม่มีทางคืนเกินที่เคยตัดไป
create or replace function public.channel_order_apply(p_order_id uuid, p_actor uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.channel_orders%rowtype;
  c public.integration_channels%rowtype;
  v_opts jsonb;
  v_label text;
  v_restock text;
  v_live boolean;
  v_active boolean;
  v_closed boolean;
  r record;
  v_pids uuid[];
  v_held integer;
  v_out integer;
  v_target integer;
  v_take integer;
  v_give integer;
  v_new_os integer;
  v_before integer;
  v_after integer;
  v_deducted integer := 0;
  v_restocked integer := 0;
  v_would integer := 0;
  v_os_changed uuid[] := '{}';
  v_lines jsonb := '[]'::jsonb;
  v_sale_id uuid;
  v_total numeric;
  v_ref uuid;
  v_note text;
  v_reasons text[] := '{}';
  v_has_unmapped boolean;
  v_has_oversold boolean;
  v_applied boolean;
begin
  select * into o from public.channel_orders as x where x.id = p_order_id for update;
  if not found then
    raise exception 'ไม่พบออเดอร์นี้ (อาจถูกลบไปแล้ว)';
  end if;
  select * into c from public.integration_channels as x where x.id = o.channel_id;
  v_opts := public.integration_channel_options(c.platform, c.options);
  v_label := public.integration_platform_label(c.platform);
  v_restock := v_opts ->> 'restock_returns';
  v_live := o.stock_tracking = 'live' and o.status <> 'unknown';
  v_active := o.status in ('paid', 'ready_to_ship', 'shipped', 'completed', 'cancel_pending', 'return_requested', 'returned')
              or (o.status = 'unpaid' and (v_opts ->> 'deduct_on') = 'created');
  v_closed := o.status in ('cancelled', 'expired');

  -- fix-23: ตอนออเดอร์ยังขายอยู่ จำจำนวนที่ยกเลิกของทุกบรรทัดไว้ (ทุกโหมด รวมโหมดทดลอง — เผื่อเปลี่ยนเป็นตัดสต๊อกจริงภายหลัง)
  --   ชิ้นที่ยกเลิกตอนนี้ = ไม่เคยออกจากร้าน → ถ้าภายหลังทั้งออเดอร์ถูกยกเลิก/หมดอายุหลังส่งของ ใช้ค่านี้แทนจำนวนยกเลิกล่าสุด
  --   (แถวหัวออเดอร์ล็อกไว้แล้ว ; ไม่แตะ product_id จึงไม่ล็อกแถวสินค้า — ลำดับล็อกของ fix-08 ไม่เปลี่ยน)
  if v_active then                                                           -- fix-23
    update public.channel_order_lines as l                                   -- fix-23
       set qty_cancelled_active = l.qty_cancelled                            -- fix-23
     where l.order_id = o.id                                                 -- fix-23
       and l.qty_cancelled_active is distinct from l.qty_cancelled;          -- fix-23
  end if;                                                                    -- fix-23

  -- คืนของอัตโนมัติ (ถ้าตั้งไว้): แพลตฟอร์มแจ้งว่าของถึงร้าน = รับคืนแล้ว (ไม่เกินที่ถือไว้)
  if v_live and v_restock = 'auto' then
    update public.channel_order_lines as l
       set qty_returned_received = least(l.platform_qty_returned, l.qty_returned_received + (l.qty_deducted - l.qty_restocked))
     where l.order_id = o.id
       and l.platform_qty_returned > l.qty_returned_received;
  end if;

  if v_live then
    -- ----- ล็อกสินค้าทุกตัวที่ออเดอร์นี้จะแตะ เรียงตาม id ก่อนเขียนบิลหรือสต๊อกใดๆ (fix-08) -----
    --   ต้องมาก่อนสร้างบิล (trigger เลขบิลล็อกตัวนับของวัน) และก่อนเขียนรายการในบิล (FK ล็อกแถวสินค้าแบบ key share)
    --   = ลำดับเดียวกับ record_sale (สินค้าเรียงตาม id → ตัวนับเลขบิล) → ขายหน้าร้านพร้อมออเดอร์แพลตฟอร์มไม่รอกันเป็นวง
    --   ครอบคลุม: สินค้าของบรรทัดที่จับคู่แล้ว (รายการในบิล + ตัด/คืนสต๊อก)
    --            + สินค้าในบิลเดิมของออเดอร์นี้ (บรรทัดที่ย้ายสินค้า/เอาออก → แก้/ลบรายการในบิล)
    --   ล็อกแบบ no key update (แก้แค่ stock_qty ไม่แตะคีย์) — กันแก้สต๊อกพร้อมกันได้เท่าแบบเดิม
    --   แต่ไม่ชนกับ key share ที่ออเดอร์อื่นถือไว้จากการบันทึกบรรทัดสินค้าเดียวกัน (สองออเดอร์จึงไม่รอกันเป็นวง)
    select array_agg(distinct x.pid order by x.pid) into v_pids
      from (select l.product_id as pid
              from public.channel_order_lines as l
             where l.order_id = o.id and l.product_id is not null
            union all
            select si.product_id
              from public.sale_items as si
              join public.sales as s on s.id = si.sale_id
             where s.id = o.sale_id
                or (s.channel_id = o.channel_id and s.external_order_id = o.external_order_id)) as x;
    if v_pids is not null then
      perform 1 from public.products as p where p.id = any (v_pids) order by p.id for no key update;
    end if;

    -- ----- บิล (สร้างครั้งแรกที่ออเดอร์ยังขายอยู่และมีบรรทัดที่จับคู่แล้ว; ยกเลิกทั้งใบ = voided_at) -----
    if v_active then
      select coalesce(sum(x.q * x.price), 0) into v_total
        from (
          select greatest(l.qty - l.qty_cancelled, 0) as q, coalesce(l.unit_price, p.sell_price, 0) as price
            from public.channel_order_lines as l
            join public.products as p on p.id = l.product_id
           where l.order_id = o.id
        ) as x;
      if v_total > 99999999.99 then
        raise exception 'ยอดรวมของออเดอร์ % #% เกินขีดจำกัดของระบบ', v_label, o.external_order_id;
      end if;

      if exists (select 1 from public.channel_order_lines as l
                  where l.order_id = o.id and l.product_id is not null and l.qty - l.qty_cancelled > 0) then
        v_sale_id := o.sale_id;
        if v_sale_id is null then
          v_note := left(v_label || ' #' || o.external_order_id, 500);
          insert into public.sales as s
            (total_amount, discount, net_amount, payment_method, note, created_by, channel, channel_id, external_order_id)
          values
            (0, 0, 0, 'marketplace', v_note, null, c.platform, c.id, o.external_order_id)
          on conflict (channel_id, external_order_id) where external_order_id is not null
          do update set voided_at = s.voided_at
          returning s.id into v_sale_id;
          update public.channel_orders as x set sale_id = v_sale_id where x.id = o.id;
          o.sale_id := v_sale_id;
        end if;

        for r in
          select l.product_id,
                 sum(greatest(l.qty - l.qty_cancelled, 0))::integer as q,
                 sum(greatest(l.qty - l.qty_cancelled, 0) * coalesce(l.unit_price, p.sell_price, 0)) as amt
            from public.channel_order_lines as l
            join public.products as p on p.id = l.product_id
           where l.order_id = o.id
           group by l.product_id
        loop
          if r.q > 0 then
            update public.sale_items as si
               set qty = r.q,
                   unit_price = round(r.amt / r.q, 2),
                   subtotal = round(r.amt / r.q, 2) * r.q
             where si.sale_id = v_sale_id and si.product_id = r.product_id;
            if not found then
              insert into public.sale_items (sale_id, product_id, qty, unit_price, unit_cost, subtotal)
              select v_sale_id, r.product_id, r.q, round(r.amt / r.q, 2), p.cost_price, round(r.amt / r.q, 2) * r.q
                from public.products as p
               where p.id = r.product_id;
            end if;
          else
            delete from public.sale_items as si where si.sale_id = v_sale_id and si.product_id = r.product_id;
          end if;
        end loop;
        delete from public.sale_items as si
         where si.sale_id = v_sale_id
           and not exists (select 1 from public.channel_order_lines as l
                            where l.order_id = o.id and l.product_id = si.product_id);

        select coalesce(sum(si.subtotal), 0) into v_total from public.sale_items as si where si.sale_id = v_sale_id;
        update public.sales as s
           set total_amount = v_total,
               discount = 0,
               net_amount = v_total,
               voided_at = null
         where s.id = v_sale_id
           and (s.total_amount is distinct from v_total or s.net_amount is distinct from v_total
                or s.discount <> 0 or s.voided_at is not null);
      elsif o.sale_id is not null then
        update public.sales as s set voided_at = coalesce(s.voided_at, now()) where s.id = o.sale_id and s.voided_at is null;
      end if;
    elsif v_closed and o.sale_id is not null then
      update public.sales as s set voided_at = coalesce(s.voided_at, now()) where s.id = o.sale_id and s.voided_at is null;
    end if;

    -- ----- สต๊อก: สินค้าทุกตัวล็อกไว้แล้วตั้งแต่ต้น (เรียงตาม id ก่อนเขียนบิล) — ไม่ล็อกซ้ำตรงนี้ -----
    v_ref := coalesce(o.sale_id, o.id);

    for r in
      select l.*
        from public.channel_order_lines as l
       where l.order_id = o.id and l.product_id is not null
       order by l.line_key
    loop
      v_held := r.qty_deducted - r.qty_restocked;
      if v_active then
        v_out := greatest(r.qty - r.qty_cancelled - r.qty_waived, 0);
      elsif v_closed and o.shipped_at is not null then
        -- fix-23: ชิ้นที่ยกเลิกไว้ตอนยังขายอยู่ไม่เคยออกจากร้าน (ว่าง = ไม่เคยเห็นตอนยังขายอยู่ → แบบเดิม: จำนวน − ยกเว้น)
        v_out := greatest(r.qty - coalesce(r.qty_cancelled_active, 0) - r.qty_waived, 0);  -- fix-23
      else
        v_out := 0;
      end if;
      v_target := greatest(v_out - r.qty_returned_received, 0);

      v_take := 0;
      v_give := 0;
      if v_target > v_held then
        select p.stock_qty into v_before from public.products as p where p.id = r.product_id;
        v_take := least(v_target - v_held, greatest(coalesce(v_before, 0), 0));
        if v_take > 0 then
          update public.products as p
             set stock_qty = v_before - v_take
           where p.id = r.product_id
          returning p.stock_qty into v_after;
          insert into public.stock_movements (product_id, type, qty, qty_before, qty_after, note, ref_id, created_by)
          values (r.product_id, 'out', v_take, v_before, v_after,
                  left('ขาย ' || v_label || ' #' || o.external_order_id, 500), v_ref, p_actor);
        end if;
      elsif v_target < v_held then
        v_give := v_held - v_target;
        select p.stock_qty into v_before from public.products as p where p.id = r.product_id;
        update public.products as p
           set stock_qty = coalesce(v_before, 0) + v_give
         where p.id = r.product_id
        returning p.stock_qty into v_after;
        insert into public.stock_movements (product_id, type, qty, qty_before, qty_after, note, ref_id, created_by)
        values (r.product_id, 'return', v_give, coalesce(v_before, 0), v_after,
                left(case when v_closed and o.shipped_at is null then 'ยกเลิก '
                          when r.qty_returned_received > 0 then 'รับคืน '
                          when r.qty_cancelled > 0 then 'ยกเลิก '
                          else 'คืนสต๊อก ' end
                     || v_label || ' #' || o.external_order_id, 500),
                v_ref, p_actor);
      end if;

      v_new_os := greatest(v_target - (v_held + v_take - v_give), 0);
      if v_take <> 0 or v_give <> 0 or r.qty_oversold <> v_new_os then
        update public.channel_order_lines as l
           set qty_deducted = l.qty_deducted + v_take,
               qty_restocked = l.qty_restocked + v_give,
               qty_oversold = v_new_os
         where l.id = r.id;
      end if;
      if r.qty_oversold <> v_new_os then
        v_os_changed := v_os_changed || r.product_id;
      end if;
      v_deducted := v_deducted + v_take;
      v_restocked := v_restocked + v_give;
      v_lines := v_lines || jsonb_build_array(jsonb_build_object(
                   'line_key', r.line_key, 'product_id', r.product_id,
                   'deducted_now', v_take, 'restocked_now', v_give,
                   'held', v_held + v_take - v_give, 'oversold', v_new_os));
    end loop;
  elsif o.stock_tracking = 'shadow' and o.status <> 'unknown' then
    -- โหมดทดลอง: ไม่แตะสต๊อก/บิล — แค่บอกว่า "ถ้าเปิดจริงจะตัดกี่ชิ้น"
    select coalesce(sum(greatest(
             case when v_active then greatest(l.qty - l.qty_cancelled - l.qty_waived, 0) else 0 end
             - l.qty_returned_received, 0)), 0)::integer
      into v_would
      from public.channel_order_lines as l
     where l.order_id = o.id and l.product_id is not null;
  end if;

  -- ----- ธงแจ้งเตือน -----
  select coalesce(bool_or(l.product_id is null and l.qty - l.qty_cancelled > 0), false) and not v_closed,
         coalesce(bool_or(l.qty_oversold > 0), false),
         coalesce(sum(l.qty_deducted - l.qty_restocked), 0) > 0
    into v_has_unmapped, v_has_oversold, v_applied
    from public.channel_order_lines as l
   where l.order_id = o.id;

  if v_has_unmapped then
    v_reasons := v_reasons || 'unmapped_sku'::text;
  end if;
  if v_has_oversold then
    v_reasons := v_reasons || 'oversold'::text;
  end if;
  if o.status = 'unknown' then
    v_reasons := v_reasons || 'unknown_status'::text;
  end if;
  if o.stock_tracking = 'live' and v_restock = 'manual'
     and (exists (select 1 from public.channel_order_lines as l
                   where l.order_id = o.id and l.product_id is not null
                     and l.platform_qty_returned > l.qty_returned_received
                     and l.qty_deducted - l.qty_restocked > 0)
          or (v_closed and o.shipped_at is not null and v_applied)) then
    v_reasons := v_reasons || 'return_to_confirm'::text;
  end if;

  -- ที่แอดมินกด "ปิดการแจ้งเตือน" ไว้: ยังซ่อนอยู่ถ้าเหตุเดิมยังอยู่ / เหตุหายไปแล้วลืมได้ (ถ้าเกิดใหม่จะเตือนอีก)
  update public.channel_orders as x
     set attention_reasons = array(select a from unnest(v_reasons) as a where not (a = any (x.dismissed_reasons))),
         dismissed_reasons = array(select a from unnest(x.dismissed_reasons) as a where a = any (v_reasons)),
         has_unmapped = v_has_unmapped,
         has_oversold = v_has_oversold,
         stock_applied = v_applied
   where x.id = o.id
     and (x.attention_reasons is distinct from array(select a from unnest(v_reasons) as a where not (a = any (x.dismissed_reasons)))
          or x.dismissed_reasons is distinct from array(select a from unnest(x.dismissed_reasons) as a where a = any (v_reasons))
          or x.has_unmapped is distinct from v_has_unmapped
          or x.has_oversold is distinct from v_has_oversold
          or x.stock_applied is distinct from v_applied);

  -- ของค้างส่งจากการขายเกินเปลี่ยน → ส่งสต๊อกใหม่ทันทีทุกช่องทาง (สต๊อกอาจเป็น 0 อยู่แล้ว trigger จึงไม่ยิง)
  if cardinality(v_os_changed) > 0 then
    perform public.integration_enqueue(null, u.pid, 'oversold', now())
       from (select distinct x.pid from unnest(v_os_changed) as x(pid)) as u;
  end if;

  return jsonb_build_object(
    'deducted', v_deducted,
    'restocked', v_restocked,
    'shadow_would_deduct', v_would,
    'lines', v_lines);
end;
$$;

-- สิทธิ์เดิม (เหมือน fix-03 / fix-08) — ฟังก์ชันภายในของระบบออเดอร์ ไม่มีใครเรียกตรงได้
revoke all on function public.channel_order_apply(uuid, uuid) from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';

commit;

-- =========================================================================
-- ตรวจสอบหลังรัน (คำสั่งสุดท้ายของไฟล์ อ่านอย่างเดียว รันซ้ำได้) — ทุกแถวต้องเป็น "ถูกต้อง"
--   แถว 2 เป็น "ยังเป็นแบบเดิม" = มีคนรัน fix-03 / fix-08 ซ้ำหลังไฟล์นี้ → รันไฟล์นี้อีกครั้ง
-- =========================================================================
select x.ord as "ลำดับ", x.item as "รายการตรวจ", x.value as "ผล"
  from (values
    (1, 'คอลัมน์ qty_cancelled_active ของบรรทัดออเดอร์ (ว่างได้ ไม่มีค่าเริ่มต้น)',
        (select case when count(*) = 1 and bool_and(not a.attnotnull and not a.atthasdef and a.atttypid = 'integer'::regtype)
                     then 'ถูกต้อง' else 'ผิด — รันไฟล์นี้ซ้ำ' end
           from pg_attribute as a
          where a.attrelid = 'public.channel_order_lines'::regclass
            and a.attname = 'qty_cancelled_active' and not a.attisdropped)),
    (2, 'channel_order_apply: ยกเลิกหลังส่งของไม่นับชิ้นที่ยกเลิกไว้ก่อนส่ง (fix-23) + ยังล็อกสินค้าก่อนเขียนบิล (fix-08)',
        (select case
                  when count(*) = 0 then 'ไม่มีฟังก์ชัน — รัน supabase-fix-03-integrations.sql / fix-08 แล้วรันไฟล์นี้ซ้ำ'
                  when count(*) > 1 then 'มี ' || count(*) || ' แบบ — ตรวจฐานข้อมูล'
                  when bool_and(p.prosrc like '%fix-23%'
                                and p.prosrc like '%r.qty - coalesce(r.qty_cancelled_active, 0) - r.qty_waived%'
                                and p.prosrc like '%set qty_cancelled_active = l.qty_cancelled%'
                                and p.prosrc like '%order by p.id for no key update%') then 'ถูกต้อง'
                  else 'ยังเป็นแบบเดิม — รันไฟล์นี้ซ้ำ'
                end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname = 'channel_order_apply')),
    (3, 'channel_order_apply เรียกตรงไม่ได้ (public / anon / authenticated / service_role)',
        (select case
                  when count(*) = 0 then 'ไม่มีฟังก์ชัน'
                  when bool_or(has_function_privilege('anon', p.oid, 'EXECUTE')
                               or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                               or has_function_privilege('service_role', p.oid, 'EXECUTE')
                               or exists (select 1
                                            from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as a
                                           where a.grantee = 0 and a.privilege_type = 'EXECUTE'))
                    then 'ผิด — รันไฟล์นี้ซ้ำ'
                  else 'ถูกต้อง'
                end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname = 'channel_order_apply')),
    (4, 'channel_order_apply เป็น security definer + search_path = public',
        (select case
                  when count(*) = 0 then 'ไม่มีฟังก์ชัน'
                  when bool_and(p.prosecdef and p.proconfig = array['search_path=public']) then 'ถูกต้อง'
                  else 'ผิด — รันไฟล์นี้ซ้ำ'
                end
           from pg_proc as p
          where p.pronamespace = 'public'::regnamespace and p.proname = 'channel_order_apply')),
    (5, 'ฟังก์ชันที่เรียก channel_order_apply ยังอยู่ครบ 4 ตัว',
        (select case
                  when count(*) filter (where to_regprocedure(f.sig) is null) = 0 then 'ถูกต้อง'
                  else 'ขาด ' || count(*) filter (where to_regprocedure(f.sig) is null)
                       || ' ตัว — รัน supabase-fix-03-integrations.sql แล้วรันไฟล์นี้ซ้ำ'
                end
           from unnest(array['public.record_channel_order(uuid, jsonb, text)',
                             'public.cancel_channel_order(uuid, text, text, text, boolean, timestamptz)',
                             'public.confirm_return_restock(uuid, integer)',
                             'public.resolve_channel_order(uuid, text)']) as f(sig)))
  ) as x(ord, item, value)
 order by x.ord;
