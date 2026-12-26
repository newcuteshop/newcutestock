-- supabase-fix-38-newcute-read.sql : NEWCUTE อ่านบิลขายและราคาทุนได้ตามสิทธิ์ (26/12/2569)
-- รันหลัง fix-01, 02, 04, 08, 22, 27 ; รันซ้ำได้ ; ไม่แก้ข้อมูลแถวไหนเลย
-- รัน fix-01, 02, 04, 27 ซ้ำ หรือเพิ่มคอลัมน์ใน 4 ตารางของข้อ 3 = ต้องรันไฟล์นี้ตาม
--   บิลขาย : "ขายหน้าร้าน" หรือ "รายงาน" ; ประวัติสต๊อก : "สต๊อก" หรือ "รายงาน" ; ราคาทุน : "สินค้า" หรือ "รายงาน" ; Admin ทุกอย่าง
begin;

do $$ begin
  if num_nulls(to_regprocedure('public.has_perm(text)'), to_regprocedure('public.get_product_group(uuid)'),
       to_regprocedure('public.get_sale_detail(uuid)'), to_regprocedure('public.pos_count_item_rows(uuid, uuid)'),
       to_regprocedure('public.pos_stock_count_json(uuid)'), to_regprocedure('public.pos_require_stock_count()'),
       to_regclass('public.sale_returns'), to_regclass('public.sale_return_items'), to_regclass('public.stock_counts')) > 0 then
    raise exception 'ต้องรัน supabase-fix-01, 02 และ 04 ให้ครบก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)';
  end if;
end $$;

-- 1) ใครเห็นราคาทุน (ใช้ภายใน)
create or replace function public.pos_can_cost()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_perm('products') or public.has_perm('reports')
$$;

-- สรุปรอบตรวจนับ: ไม่มีสิทธิ์เห็นราคาทุน = มูลค่าส่วนต่างเป็น 0
create or replace function public.pos_count_summary(p_summary jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when p_summary is null or (select public.pos_can_cost()) then p_summary
              else p_summary || '{"value_diff": 0}'::jsonb end
$$;

-- "ยกเลิกบิล / คืนสินค้า" ต้องมีสิทธิ์ขายหน้าร้านด้วย (เหมือนหน้าผู้ใช้งาน)
create or replace function public.has_perm(p text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select up.role = 'admin' or coalesce(up.permissions -> $1 = 'true'::jsonb
             and ($1 <> 'refunds' or up.permissions -> 'sales' = 'true'::jsonb), false)
      from public.user_profiles as up where up.id = auth.uid()), false)
$$;

-- สินค้าเก่าที่มีค่าติดลบ (เดิมก็บันทึกไม่ได้): แจ้งข้อความที่ไม่มีราคาทุนติดมา
create or replace function public.products_price_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if least(new.cost_price, new.sell_price, new.min_stock) < 0 then
    raise exception 'สินค้า % มีราคาหรือจำนวนขั้นต่ำติดลบ กรุณาแก้ในเมนูสินค้าก่อน', new.sku using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists products_price_guard on public.products;
create trigger products_price_guard before insert or update on public.products
  for each row execute function public.products_price_guard();

-- 2) ใครอ่านแถวไหนได้
drop policy if exists "sales_select" on public.sales;
create policy "sales_select" on public.sales for select to authenticated
  using ((select public.has_perm('sales')) or (select public.has_perm('reports')));
drop policy if exists "sale_items_select" on public.sale_items;
create policy "sale_items_select" on public.sale_items for select to authenticated
  using ((select public.has_perm('sales')) or (select public.has_perm('reports')));
drop policy if exists "sale_returns_select" on public.sale_returns;
create policy "sale_returns_select" on public.sale_returns for select to authenticated
  using ((select public.has_perm('sales')) or (select public.has_perm('reports')));
drop policy if exists "sale_return_items_select" on public.sale_return_items;
create policy "sale_return_items_select" on public.sale_return_items for select to authenticated
  using ((select public.has_perm('sales')) or (select public.has_perm('reports')));
drop policy if exists "stock_movements_select" on public.stock_movements;
create policy "stock_movements_select" on public.stock_movements for select to authenticated
  using ((select public.has_perm('stock')) or (select public.has_perm('reports')));

-- 3) คอลัมน์ราคาทุนอ่านตรงไม่ได้ (คอลัมน์อื่นเหมือนเดิม) — คนที่มีสิทธิ์อ่านผ่านข้อ 4
do $$
declare
  t record;
  v_cols text;
begin
  for t in select * from (values ('products', 'cost_price'), ('sale_items', 'unit_cost'),
                                 ('sale_return_items', 'unit_cost'), ('stock_counts', 'summary')) as x(tbl, hid) loop
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_cols
      from pg_attribute as a
     where a.attrelid = format('public.%I', t.tbl)::regclass and a.attnum > 0 and not a.attisdropped and a.attname <> t.hid;
    execute format('revoke select on table public.%I from public, anon, authenticated', t.tbl);
    execute format('grant select (%s) on table public.%I to authenticated', v_cols, t.tbl);
  end loop;
end $$;

-- 4) ราคาทุนของสินค้าทุกตัว {รหัสสินค้า: ราคาทุน}
create or replace function public.product_costs()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.pos_can_cost() then
    raise exception 'ไม่มีสิทธิ์ดูราคาทุน' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_object_agg(p.id, p.cost_price), '{}'::jsonb) from public.products as p);
end;
$$;

-- สรุปของรอบตรวจนับ {รหัสรอบ: สรุป}
create or replace function public.stock_count_summaries(p_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.pos_require_stock_count();
  return (select coalesce(jsonb_object_agg(sc.id, public.pos_count_summary(sc.summary)), '{}'::jsonb)
            from public.stock_counts as sc where sc.id = any(p_ids) and sc.summary is not null);
end;
$$;

-- 5) ฟังก์ชันเดิม 4 ตัว — คัดลอกทุกบรรทัด เปลี่ยนเฉพาะบรรทัดที่มีคำว่า fix-38
create or replace function public.get_product_group(p_group_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'กรุณาเข้าสู่ระบบใหม่';
  end if;
  if not public.pos_can_cost() then -- fix-38
    raise exception 'ไม่มีสิทธิ์ดูข้อมูลสินค้า';
  end if;
  if p_group_id is null then
    return null;
  end if;
  return public.product_group_json(p_group_id);
end;
$$;

create or replace function public.get_sale_detail(p_sale_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'กรุณาเข้าสู่ระบบใหม่' using errcode = '42501';
  end if;
  if not (public.has_perm('sales') or public.has_perm('reports')) then -- fix-38
    raise exception 'ไม่มีสิทธิ์ดูบิล' using errcode = '42501';
  end if;
  v_result := public.pos_sale_detail(p_sale_id);
  if v_result is null then
    raise exception 'ไม่พบบิลนี้';
  end if;
  return v_result;
end;
$$;

create or replace function public.pos_count_item_rows(p_count_id uuid, p_product_id uuid)
returns table (sort_name text, sort_rank integer, sort_size text, sort_sku text,
               counted integer, diff integer, value_diff numeric, item jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select pr.name,
         public.product_size_rank(pr.size),
         lower(pr.size),
         pr.sku,
         ci.counted_qty,
         d.diff,
         d.diff * case when (select public.pos_can_cost()) then coalesce(pr.cost_price, 0) else 0 end, -- fix-38
         jsonb_build_object(
           'product_id', pr.id,
           'group_id', pr.group_id,
           'name', pr.name,
           'sku', pr.sku,
           'barcode', pr.barcode,
           'size', pr.size,
           'color', pr.color,
           'category_id', pr.category_id,
           'is_active', coalesce(pr.is_active, false),
           'is_archived', coalesce(pr.is_archived, false),
           'recount_needed', (sc.status = 'open'
                              and public.pos_count_line_stale(sc.id, ci.product_id, ci.updated_at) is not null),
           'cost_price', case when (select public.pos_can_cost()) then pr.cost_price else 0 end, -- fix-38
           'counted_qty', ci.counted_qty,
           'system_qty_at_count', ci.system_qty_at_count,
           'current_qty', pr.stock_qty,
           'expected_after', d.expected_after,
           'diff', d.diff,
           'applied_before', ci.applied_before,
           'applied_after', ci.applied_after,
           'updated_at', ci.updated_at
         )
    from public.stock_count_items as ci
    join public.stock_counts as sc on sc.id = ci.count_id
    join public.products as pr on pr.id = ci.product_id
    cross join lateral (
      select e.expected_after,
             case when sc.status = 'applied'
                  then coalesce(ci.applied_after, 0) - coalesce(ci.applied_before, 0)
                  else e.expected_after - pr.stock_qty end as diff
        from (select case when sc.status = 'applied' then coalesce(ci.applied_after, 0)
                          else greatest(0, pr.stock_qty + ci.counted_qty - ci.system_qty_at_count) end as expected_after) as e
    ) as d
   where ci.count_id = p_count_id
     and (p_product_id is null or ci.product_id = p_product_id)
$$;

create or replace function public.pos_stock_count_json(p_count_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', sc.id,
    'name', sc.name,
    'note', sc.note,
    'category_id', sc.category_id,
    'category_name', c.name,
    'status', sc.status,
    'created_at', sc.created_at,
    'created_by_name', coalesce(sc.created_by_name, public.pos_actor_name(sc.created_by)),
    'applied_at', sc.applied_at,
    'applied_by_name', coalesce(sc.applied_by_name, public.pos_actor_name(sc.applied_by)),
    'cancelled_at', sc.cancelled_at,
    'summary', public.pos_count_summary(sc.summary), -- fix-38
    'items', coalesce(
      (select jsonb_agg(r.item order by r.sort_name, r.sort_rank, r.sort_size, r.sort_sku)
         from public.pos_count_item_rows(sc.id, null) as r),
      '[]'::jsonb),
    -- diff_minus = จำนวนที่ลดลงรวม (เป็นบวก) / value_diff = มูลค่าส่วนต่างตามราคาทุน (บวก-ลบหักกันแล้ว)
    'totals', (
      select jsonb_build_object(
               'lines', count(*)::integer,
               'counted_qty', coalesce(sum(r.counted), 0)::integer,
               'diff_plus', coalesce(sum(r.diff) filter (where r.diff > 0), 0)::integer,
               'diff_minus', coalesce(-sum(r.diff) filter (where r.diff < 0), 0)::integer,
               'value_diff', round(coalesce(sum(r.value_diff), 0), 2))
        from public.pos_count_item_rows(sc.id, null) as r)
  )
  from public.stock_counts as sc
  left join public.categories as c on c.id = sc.category_id
  where sc.id = p_count_id
$$;

revoke all on function public.pos_can_cost(), public.pos_count_summary(jsonb), public.pos_count_item_rows(uuid, uuid),
  public.pos_stock_count_json(uuid) from public, anon, authenticated;
revoke all on function public.product_costs(), public.stock_count_summaries(uuid[]), public.get_product_group(uuid),
  public.get_sale_detail(uuid) from public, anon;
grant execute on function public.product_costs(), public.stock_count_summaries(uuid[]), public.get_product_group(uuid),
  public.get_sale_detail(uuid) to authenticated;

commit;
notify pgrst, 'reload schema';

-- ตรวจผล (อ่านอย่างเดียว) — ทุกแถวต้องขึ้น "ถูกต้อง"
with pol as (
  select tablename as t, count(*) as n, bool_and(cmd = 'SELECT' and qual like '%has_perm%' and qual not like '%is_member%') as ok
    from pg_policies where schemaname = 'public'
     and tablename in ('sales', 'sale_items', 'sale_returns', 'sale_return_items', 'stock_movements') group by tablename),
hid as (
  select bool_and(not has_column_privilege('authenticated', 'public.' || x.t, x.c, 'SELECT')
                  and not has_column_privilege('anon', 'public.' || x.t, x.c, 'SELECT')) as ok
    from (values ('products', 'cost_price'), ('sale_items', 'unit_cost'), ('sale_return_items', 'unit_cost'), ('stock_counts', 'summary')) as x(t, c)),
seen as (
  select bool_and(has_column_privilege('authenticated', a.attrelid, a.attnum, 'SELECT')) as ok
    from pg_attribute as a
   where a.attnum > 0 and not a.attisdropped
     and a.attrelid in ('public.products'::regclass, 'public.sale_items'::regclass, 'public.sale_return_items'::regclass, 'public.stock_counts'::regclass)
     and a.attname not in ('cost_price', 'unit_cost', 'summary')),
f as (
  select count(*) as n, bool_and(p.prosecdef and has_function_privilege('authenticated', p.oid, 'EXECUTE')
         and not has_function_privilege('anon', p.oid, 'EXECUTE')) as ok
    from pg_proc as p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('product_costs', 'stock_count_summaries', 'get_product_group', 'get_sale_detail'))
select n as "ลำดับ", i as "รายการ", case when ok then 'ถูกต้อง' else 'ผิด - ส่งภาพตารางนี้ให้ผู้ดูแลระบบ' end as "ผล" from (
  select 1 as n, 'บิลขาย การคืนสินค้า ประวัติสต๊อก อ่านได้เฉพาะคนที่มีสิทธิ์' as i,
         (select count(*) = 5 and bool_and(pol.ok and pol.n = 1) from pol) as ok
  union all select 2, 'ราคาทุนอ่านตรงจากตารางไม่ได้แล้ว', (select hid.ok from hid)
  union all select 3, 'ชื่อ ราคาขาย จำนวน และข้อมูลอื่น อ่านได้เหมือนเดิม', (select seen.ok from seen)
  union all select 4, 'หน้าสินค้า รายงาน บิล และตรวจนับ มีทางอ่านที่ตรวจสิทธิ์แล้ว', (select f.n = 4 and f.ok from f)
         and exists (select from pg_trigger where tgname = 'products_price_guard')) as x
order by 1;
