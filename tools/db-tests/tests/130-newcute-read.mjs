// supabase-fix-38-newcute-read.sql — ใครอ่านบิลขาย / ประวัติสต๊อก / ราคาทุนของ NEWCUTE ตรงจากฐานข้อมูลได้บ้าง
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { MIGRATIONS, REPO, loadSqlFile, eq, ok, money, expectErr, uuid } from '../run.mjs';

const FILE = 'supabase-fix-38-newcute-read.sql';
const BILL_TABLES = ['sales', 'sale_items', 'sale_returns', 'sale_return_items'];
const KEYS = ['products', 'stock', 'sales', 'labels', 'reports', 'users', 'refunds'];
const only = (key) => Object.fromEntries(KEYS.map((k) => [k, k === key]));
// อ่านคอลัมน์ที่อ่านตรงได้ (นับแถวผ่าน id/คีย์)
const sums = async (s, id) => (await s.one('select public.stock_count_summaries($1::uuid[]) as r', [[id]])).r;
const count = async (s, t) => (await s.one(`select count(*)::int as n from public.${t}`)).n;

export async function setup(ctx, state) {
  state.admin = await ctx.makeUser({ name: 'แอดมิน', role: 'admin' });
  for (const k of KEYS) state[k] = await ctx.makeUser({ name: `พนักงาน ${k}`, perms: only(k) });
  state.seller = await ctx.makeUser({ name: 'ขาย+คืน', perms: { ...only('sales'), refunds: true } });
  state.rental = await ctx.makeUser({ name: 'ร้านเช่า', perms: { ...only('none'), rental: true, rental_manage: true } });
  const g = await ctx.pg.one(`insert into public.product_groups (name) values ('เสื้อทดสอบ') returning id`);
  state.group = g.id;
  state.p1 = (await ctx.pg.one(`insert into public.products (name, sku, sell_price, cost_price, stock_qty, group_id, size) values ('เสื้อทดสอบ', 'T-1', 300, 123.45, 10, $1, 'M') returning id`, [g.id])).id;
  state.p2 = (await ctx.pg.one(`insert into public.products (name, sku, sell_price, cost_price, stock_qty, group_id, size) values ('เสื้อทดสอบ', 'T-2', 200, 50, 5, $1, 'L') returning id`, [g.id])).id;
  state.sale = await state.seller.rpc('record_sale', { p_client_id: uuid(), p_items: [{ product_id: state.p1, qty: 2 }], p_discount: 0, p_payment_method: 'cash', p_note: null, p_channel: 'store', p_cash_received: 600 });
  const item = await ctx.pg.one(`select id from public.sale_items where sale_id = $1`, [state.sale.id]);
  state.ret = await state.seller.rpc('return_sale_items', { p_client_id: uuid(), p_sale_id: state.sale.id, p_items: [{ product_id: state.p1, sale_item_id: item.id, qty: 1 }], p_refund_method: 'cash', p_reason: 'ทดสอบ', p_restock: true });
}

export function register(test) {
  test('ตารางตรวจผลท้ายไฟล์: 4 แถว ถูกต้องทุกแถว', async (ctx) => {
    const res = ctx.loadResults[FILE];
    const rows = res[res.length - 1].rows;
    eq(rows.length, 4);
    for (const r of rows) eq(r['ผล'], 'ถูกต้อง', r['รายการ']);
    eq(MIGRATIONS[MIGRATIONS.length - 1], FILE, 'ต้องรันหลัง fix-27 (fix-27 ให้สิทธิ์อ่านทั้งตารางคืน)');
  });

  test('บิลและการคืนสินค้า: เฉพาะแอดมิน / ขาย / รายงาน — คนอื่นได้ 0 แถว', async (ctx, s) => {
    for (const t of BILL_TABLES) {
      for (const k of ['admin', 'sales', 'reports', 'seller']) ok(await count(s[k], t) > 0, `${k} ต้องอ่าน ${t} ได้`);
      for (const k of ['products', 'stock', 'labels', 'users', 'rental']) eq(await count(s[k], t), 0, `${k} อ่าน ${t}`);
      const anon = await count(ctx.anon, t).catch((e) => { if (e.code !== '42501') throw e; return 0; });
      eq(anon, 0, `คนไม่ล็อกอิน อ่าน ${t}`);
    }
  });

  test('ประวัติสต๊อก (มีเลขบิล): เฉพาะแอดมิน / สต๊อก / รายงาน', async (ctx, s) => {
    for (const k of ['admin', 'stock', 'reports']) ok(await count(s[k], 'stock_movements') > 0, k);
    for (const k of ['products', 'sales', 'labels', 'users', 'rental']) eq(await count(s[k], 'stock_movements'), 0, k);
  });

  test('ราคาทุนอ่านตรงจากตารางไม่ได้เลย แม้แต่แอดมิน (หน้าเว็บอ่านผ่านฟังก์ชัน)', async (ctx, s) => {
    for (const k of ['admin', 'products', 'reports', 'sales', 'stock', 'labels']) {
      await expectErr(() => s[k].all('select cost_price from public.products'), /permission denied/, { code: '42501' });
      await expectErr(() => s[k].all('select * from public.products'), /permission denied/, { code: '42501' });
      await expectErr(() => s[k].all('select id from public.products where cost_price > 100'), /permission denied/, { code: '42501' });
      await expectErr(() => s[k].all('select id from public.products order by cost_price'), /permission denied/, { code: '42501' });
      await expectErr(() => s[k].all('select unit_cost from public.sale_items'), /permission denied/, { code: '42501' });
      await expectErr(() => s[k].all('select unit_cost from public.sale_return_items'), /permission denied/, { code: '42501' });
      await expectErr(() => s[k].all('select summary from public.stock_counts'), /permission denied/, { code: '42501' });
    }
  });

  test('สินค้า: ชื่อ ราคาขาย จำนวน ทุกคนในร้านอ่านได้เหมือนเดิม ; ร้านอื่นไม่เห็น', async (ctx, s) => {
    for (const k of ['admin', ...KEYS]) {
      const rows = await s[k].all('select id, name, sku, barcode, size, color, sell_price, stock_qty, min_stock, is_active, is_archived, group_id, category_id from public.products order by sku');
      eq(rows.length, 2, k); money(rows[0].sell_price, 300, k);
    }
    eq((await s.rental.all('select id from public.products')).length, 0);
  });

  test('product_costs: แอดมิน / สินค้า / รายงาน ได้ครบทุกตัวตรงสตางค์ ; คนอื่นถูกปฏิเสธ', async (ctx, s) => {
    for (const k of ['admin', 'products', 'reports']) {
      const r = await s[k].rpc('product_costs');
      eq(Object.keys(r).length, 2, k); money(r[s.p1], 123.45, k); money(r[s.p2], 50, k);
    }
    for (const k of ['stock', 'sales', 'labels', 'users', 'refunds', 'rental']) await expectErr(() => s[k].rpc('product_costs'), 'ไม่มีสิทธิ์ดูราคาทุน', { code: '42501' });
    await expectErr(() => ctx.anon.rpc('product_costs'), /permission denied/);
  });

  test('get_product_group (มีราคาทุน): เฉพาะแอดมิน / สินค้า / รายงาน', async (ctx, s) => {
    for (const k of ['admin', 'products', 'reports']) ok(JSON.stringify(await s[k].rpc('get_product_group', { p_group_id: s.group })).includes('123.45'), k);
    for (const k of ['stock', 'sales', 'labels', 'users', 'rental']) await expectErr(() => s[k].rpc('get_product_group', { p_group_id: s.group }), 'ไม่มีสิทธิ์');
  });

  test('get_sale_detail: เฉพาะแอดมิน / ขาย / รายงาน และไม่มีราคาทุนในผล', async (ctx, s) => {
    for (const k of ['admin', 'sales', 'reports', 'seller']) {
      const r = await s[k].rpc('get_sale_detail', { p_sale_id: s.sale.id });
      eq(r.id, s.sale.id, k); ok(!/cost|123\.45/.test(JSON.stringify(r)), `${k} ต้องไม่มีราคาทุน`);
    }
    for (const k of ['products', 'stock', 'labels', 'users', 'rental']) await expectErr(() => s[k].rpc('get_sale_detail', { p_sale_id: s.sale.id }), 'ไม่มีสิทธิ์ดูบิล', { code: '42501' });
  });

  test('ตรวจนับ: พนักงานสต๊อกนับและปรับยอดได้ครบ แต่ไม่เห็นราคาทุนทุกขั้น ; ค่าที่เก็บยังเป็นค่าจริง', async (ctx, s) => {
    const c = await s.stock.rpc('create_stock_count', { p_client_id: uuid(), p_name: 'รอบทดสอบ' });
    const line = await s.stock.rpc('set_stock_count_item', { p_count_id: c.id, p_product_id: s.p1, p_qty: 7, p_mode: 'set' });
    money(line.cost_price, 0); eq(line.diff, -2); // 10 − ขาย 2 + คืน 1 = 9 → นับได้ 7
    const open = await s.stock.rpc('get_stock_count', { p_count_id: c.id });
    money(open.items[0].cost_price, 0); money(open.totals.value_diff, 0); eq(open.totals.diff_minus, 2);
    const openBoss = await s.admin.rpc('get_stock_count', { p_count_id: c.id });
    money(openBoss.items[0].cost_price, 123.45); money(openBoss.totals.value_diff, -246.9);
    const done = await s.stock.rpc('apply_stock_count', { p_count_id: c.id });
    money(done.summary.value_diff, 0); eq(done.summary.changed, 1); ok(!/123\.45|246\.9/.test(JSON.stringify(done)), 'ไม่มีราคาทุนในผลปรับยอด');
    eq((await ctx.pg.one('select stock_qty from public.products where id = $1', [s.p1])).stock_qty, 7);
    money((await ctx.pg.one(`select summary ->> 'value_diff' as v from public.stock_counts where id = $1`, [c.id])).v, -246.9);
    const mine = await sums(s.stock, c.id);
    money(mine[c.id].value_diff, 0); eq(mine[c.id].qty_minus, 2);
    money((await sums(s.admin, c.id))[c.id].value_diff, -246.9);
    await expectErr(() => sums(s.sales, c.id), 'ไม่มีสิทธิ์ตรวจนับสต๊อก');
    ok((await s.stock.all('select id, name, status, applied_at from public.stock_counts')).length === 1, 'หัวรอบอ่านได้เหมือนเดิม');
  });

  test('งานเดิมยังทำได้: ขาย ปิดยอด ส่งออก รับเข้า แก้สินค้า', async (ctx, s) => {
    const r = await s.sales.rpc('record_sale', { p_client_id: uuid(), p_items: [{ product_id: s.p2, qty: 1 }], p_discount: 0, p_payment_method: 'transfer', p_note: null, p_channel: 'store', p_cash_received: null });
    money(r.net_amount, 200); ok(!JSON.stringify(r).includes('cost'));
    ok(await s.sales.rpc('get_day_summary', {}));
    const today = (await ctx.pg.one(`select public.pos_bkk_today()::text as d`)).d;
    const rows = await s.reports.rpcRows('export_sale_item_rows', { p_from: today, p_to: today });
    money(rows.find((x) => x.sku === 'T-1').unit_cost, 123.45, 'รายงานยังส่งออกทุนได้');
    await s.stock.rpc('move_stock', { p_product_id: s.p2, p_type: 'in', p_qty: 3, p_note: 'รับเข้า' });
  });

  test('ยกเลิกบิล / คืนสินค้า: ต้องมีสิทธิ์ขายหน้าร้านด้วย (สิทธิ์เดี่ยวค้างจากระบบเก่าอ่านบิลผ่านทางนี้ไม่ได้)', async (ctx, s) => {
    const item = await ctx.pg.one('select id from public.sale_items where sale_id = $1', [s.sale.id]);
    const back = (qty) => ({ p_client_id: uuid(), p_sale_id: s.sale.id, p_items: [{ product_id: s.p1, sale_item_id: item.id, qty }], p_refund_method: 'cash', p_reason: 'ทดสอบ', p_restock: true });
    await expectErr(() => s.refunds.rpc('void_sale', { p_sale_id: s.sale.id, p_reason: 'ทดสอบ' }), 'ไม่มีสิทธิ์');
    await expectErr(() => s.refunds.rpc('return_sale_items', back(1)), 'ไม่มีสิทธิ์');
    await expectErr(() => s.sales.rpc('return_sale_items', back(1)), 'ไม่มีสิทธิ์');
    const has = async (k, p) => (await s[k].one('select public.has_perm($1) as r', [p])).r;
    eq([await has('refunds', 'refunds'), await has('seller', 'refunds'), await has('admin', 'refunds'), await has('sales', 'refunds')], [false, true, true, false]);
    for (const k of KEYS.filter((x) => x !== 'refunds')) for (const p of KEYS) eq(await has(k, p), k === p, `${k} → ${p}`);
    eq([await has('rental', 'rental'), await has('rental', 'sales'), await has('rental', null)], [true, false, false]);
    ok(await s.seller.rpc('return_sale_items', back(1)), 'คนที่มีครบสองสิทธิ์ยังคืนสินค้าได้');
  });

  test('สินค้าเก่าที่มีค่าติดลบ: ขาย/รับเข้าไม่ได้เหมือนเดิม แต่ข้อความไม่มีราคาทุน ; แก้ค่าให้ถูกแล้วใช้ได้', async (ctx, s) => {
    // จำลองแถวจากก่อนมีข้อบังคับ (NOT VALID): ปิดข้อบังคับ + ตัวกัน → ใส่ค่าติดลบ → เปิดกลับ
    const def = "check (min_stock >= 0) not valid";
    const g = await ctx.pg.one(`insert into public.product_groups (name) values ('ของเก่า') returning id`);
    await ctx.pg.all('alter table public.products drop constraint products_min_stock_nonneg');
    await ctx.pg.all('alter table public.products disable trigger products_price_guard');
    const bad = (await ctx.pg.one(`insert into public.products (name, sku, sell_price, cost_price, stock_qty, min_stock, group_id) values ('ของเก่า', 'BAD-1', 100, 7919.13, 10, -1, $1) returning id`, [g.id])).id;
    await ctx.pg.all('alter table public.products enable trigger products_price_guard');
    await ctx.pg.all(`alter table public.products add constraint products_min_stock_nonneg ${def}`);
    const sell = { p_client_id: uuid(), p_items: [{ product_id: bad, qty: 1 }], p_discount: 0, p_payment_method: 'cash', p_note: null, p_channel: 'store', p_cash_received: 100 };
    for (const fn of [() => s.stock.rpc('move_stock', { p_product_id: bad, p_type: 'in', p_qty: 1, p_note: 'ทดสอบ' }), () => s.sales.rpc('record_sale', sell)]) {
      const e = await fn().then(() => null, (x) => x);
      ok(e && /BAD-1.*ติดลบ/.test(e.message), e?.message); eq(e.code, '23514');
      ok(!/7919/.test([e.message, e.detail, e.hint, e.where].join(' ')), 'ข้อความต้องไม่มีราคาทุน');
    }
    await ctx.pg.all('update public.products set min_stock = 0 where id = $1', [bad]);
    await s.stock.rpc('move_stock', { p_product_id: bad, p_type: 'in', p_qty: 1, p_note: 'ทดสอบ' });
    await ctx.pg.all('update public.products set is_active = false where id = $1', [bad]);
  });

  test('รันไฟล์ซ้ำได้ ไม่เปลี่ยนข้อมูล และผลตรวจยังถูกต้อง ; รัน fix-27 ทับแล้วตารางตรวจต้องจับได้', async (ctx, s) => {
    const snap = async () => JSON.stringify(await ctx.pg.all(`select (select jsonb_agg(p order by p.id) from public.products p) a, (select jsonb_agg(x order by x.id) from public.sales x) b, (select jsonb_agg(x order by x.id) from public.sale_items x) c, (select jsonb_agg(x order by x.id) from public.stock_counts x) d`));
    const before = await snap();
    const again = await loadSqlFile(ctx, FILE);
    ok(again[again.length - 1].rows.every((r) => r['ผล'] === 'ถูกต้อง'));
    eq(await snap(), before);
    await loadSqlFile(ctx, 'supabase-fix-27-grants.sql');
    ok((await s.labels.all('select unit_cost from public.sale_items')).length === 0, 'แถวยังไม่เห็น เพราะ policy');
    const checkSql = (await readFile(path.join(REPO, FILE), 'utf8')).replace(/\r\n/g, '\n').split("notify pgrst, 'reload schema';\n")[1];
    const bad = await ctx.pg.all(checkSql.trim().replace(/;$/, ''));
    eq(bad.map((r) => r['ผล'].startsWith('ผิด')), [false, true, false, false], 'ตารางตรวจต้องจับได้ว่าราคาทุนถูกเปิดคืน');
    const fixed = await loadSqlFile(ctx, FILE);
    ok(fixed[fixed.length - 1].rows.every((r) => r['ผล'] === 'ถูกต้อง'));
    await expectErr(() => s.sales.all('select unit_cost from public.sale_items'), /permission denied/);
  });
}
