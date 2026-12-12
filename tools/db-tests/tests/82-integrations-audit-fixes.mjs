// supabase-fix-23 (11/12/2569): ระบบเชื่อมต่อแพลตฟอร์ม — บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
//   R1-C5 ออเดอร์ที่ยกเลิกบางชิ้นก่อนส่ง แล้วถูกยกเลิกทั้งออเดอร์หลังส่งของ → ห้ามตัดสต๊อกเพิ่มชิ้นที่ไม่เคยออกจากร้าน
//         และยืนยันรับคืนชิ้นที่กลับมาจริงครบแล้วสต๊อกต้องกลับเท่าเดิม / แจ้งเตือนหาย
//         (ไฟล์ CSV ที่จำนวนยกเลิกยังเป็น 1, แพลตฟอร์มที่แจ้งยกเลิกทุกชิ้น, cancel_channel_order, สต๊อกบนชั้นเป็น 0, โหมดทดลอง)
//   R1-C6 ความหมายของปุ่ม "ไม่ต้องตัดชิ้นที่ขายเกิน" = ลูกค้าได้ของครบ → บิลยังนับชิ้นนั้น (ไม่แก้การคำนวณ — แก้ข้อความหน้าจอ)
//         ส่วนชิ้นที่ยกเลิก/คืนเงินกับลูกค้า → ยกเลิกที่แพลตฟอร์ม แล้วบิลและสต๊อกลดเอง
//         + ทางที่หน้าจอบอกแยกตามช่องทาง (แก้ตามผลรีวิว): LINE ไม่แจ้งยกเลิกบางชิ้น → ต้องกดปุ่ม (ไม่กด = ของใหม่ถูกตัด,
//           นำเข้า CSV ซ้ำก็ถูก LINE ซิงก์ทับ) ; ช่องทาง CSV → นำเข้าซ้ำ (เลข/สถานะ/จำนวนเท่าเดิม) + คอลัมน์ "ยกเลิก"
//   + แบบเดิมยังอยู่ (ออเดอร์ที่เห็นครั้งแรกในสถานะยกเลิกหลังส่ง / แถวเดิมก่อนรันไฟล์) · ตารางตรวจผล "ถูกต้อง" (+ แบบ CRLF)
//   + รันซ้ำได้ ข้อมูลไม่เปลี่ยน · รัน fix-08 ซ้ำภายหลังตารางตรวจผลจับได้ · ยังไม่รัน fix-08 = หยุดพร้อมข้อความไทย
//   + ฐานที่ยังไม่รัน fix-23 ต้องเห็นบัคจริง (ยืนยันว่าชุดทดสอบจับได้)
// ข้อมูลสมมติทั้งหมด (ชื่อสินค้า/ผู้ใช้/เลขออเดอร์ไม่ใช่ของจริง)
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, money, expectErr, REPO } from '../run.mjs';

const FIX23 = 'supabase-fix-23-integrations.sql';
const BEFORE_FIX23 = 'supabase-fix-20-seating-merge-tables.sql';
const SQL_DIR = process.env.SQL_DIR ? path.resolve(process.env.SQL_DIR) : REPO;
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);

const T0 = Date.parse('2026-12-01T03:00:00Z');
const at = (min) => new Date(T0 + min * 60000).toISOString();

let seq = 0;
// สินค้า 1 ตัว + ช่องทาง 1 ช่อง (เชื่อมต่อแล้ว) + รายการบนแพลตฟอร์มที่จับคู่กับสินค้านั้นด้วย SKU
async function world(ctx, admin, { platform = 'shopee', stock = 10, price = 100, shadow = false } = {}) {
  seq += 1;
  const tag = `IG${seq}X${Math.floor(Math.random() * 1e6)}`;
  const g = await ctx.pg.one(`insert into public.product_groups (name) values ($1) returning id`, [`เสื้อทดสอบ ${tag}`]);
  const p = await ctx.pg.one(`insert into public.products (name, sku, size, sell_price, cost_price, stock_qty, group_id)
                              values ($1, $2, 'M', $3, 40, $4, $5) returning id`,
    [`เสื้อทดสอบ ${tag}`, `${tag}-M`, price, stock, g.id]);
  const ch = await admin.rpc('create_integration_channel', { p_platform: platform, p_display_name: `ช่องทางทดสอบ ${tag}` });
  await ctx.service.rpc('server_update_channel', { p_channel_id: ch.id, p_patch: { status: 'connected' } });
  if (shadow) await admin.rpc('save_channel_options', { p_channel_id: ch.id, p_options: { shadow_mode: true } });
  await ctx.service.rpc('upsert_channel_listings', {
    p_channel_id: ch.id,
    p_rows: [{ sku_id: `${tag}-V`, item_id: `${tag}-I`, sku: `${tag}-M`, name: `เสื้อทดสอบ ${tag}` }],
  });
  return { ctx, admin, tag, pid: p.id, cid: ch.id, sku: `${tag}-M`, skuId: `${tag}-V`, itemId: `${tag}-I`, price };
}

// ออเดอร์จากแพลตฟอร์ม (webhook) 1 บรรทัด
function platformOrder(w, ext, status, minute, { qty = 3, qc = 0, qr = 0, extra = {} } = {}) {
  return {
    external_order_id: ext, status, raw_status: status.toUpperCase(), created_at: at(0), updated_at: at(minute), currency: 'THB',
    lines: [{ line_key: 'A', sku_id: w.skuId, item_id: w.itemId, sku: w.sku, name: `เสื้อทดสอบ ${w.tag}`,
              qty, qty_cancelled: qc, qty_returned: qr, unit_price: w.price }],
    ...extra,
  };
}
// ออเดอร์จากไฟล์ CSV (รูปเดียวกับที่ lib/integrations/csv.ts ส่ง — ไม่มี updated_at / sku_id)
function csvOrder(w, ext, status, { qty = 3, qc = 0 } = {}) {
  return { external_order_id: ext, status, created_at: null, currency: 'THB', total: null, raw: { source: 'csv' },
           lines: [{ sku: w.sku, qty, qty_cancelled: qc }] };
}
const rco = (w, o, source = 'webhook') =>
  w.ctx.service.rpc('record_channel_order', { p_channel_id: w.cid, p_order: o, p_source: source });
const stock = async (w) => (await w.ctx.pg.one(`select stock_qty from public.products where id = $1`, [w.pid])).stock_qty;
const lineOf = (w, ext, extraCols = ', l.qty_cancelled_active') => w.ctx.pg.one(`
  select l.id, o.id as order_id, o.status, o.attention_reasons, o.has_oversold, o.stock_applied, s.voided_at is not null as voided,
         l.qty, l.qty_cancelled, l.qty_deducted, l.qty_restocked, l.qty_deducted - l.qty_restocked as held,
         l.qty_oversold, l.qty_returned_received, l.qty_waived ${extraCols}
    from public.channel_order_lines as l
    join public.channel_orders as o on o.id = l.order_id
    left join public.sales as s on s.id = o.sale_id
   where o.channel_id = $1 and o.external_order_id = $2`, [w.cid, ext]);
const confirmReturn = (w, lineId, qty) => w.admin.rpc('confirm_return_restock', { p_line_id: lineId, p_qty_received: qty });
const maxReceivable = async (w, orderId) =>
  (await w.admin.rpc('get_channel_order', { p_order_id: orderId })).lines.map((l) => [l.held, l.max_return_receivable]);

// สถานะทุกตารางที่ออเดอร์แตะ (ใช้เทียบก่อน-หลังรันไฟล์ซ้ำ)
async function snapshot(ctx) {
  const q = async (sql) => JSON.stringify(await ctx.pg.all(sql));
  return {
    products: await q(`select id, stock_qty, updated_at from public.products order by id`),
    orders: await q(`select id, status, sale_id, stock_applied, has_oversold, has_unmapped, attention_reasons, dismissed_reasons,
                            shipped_at, updated_at from public.channel_orders order by id`),
    lines: await q(`select id, product_id, qty, qty_cancelled, qty_cancelled_active, platform_qty_returned, qty_returned_received,
                           qty_waived, qty_deducted, qty_restocked, qty_oversold, unit_price, updated_at
                      from public.channel_order_lines order by id`),
    sales: await q(`select id, total_amount, net_amount, voided_at from public.sales order by id`),
    items: await q(`select sale_id, product_id, qty, unit_price, subtotal from public.sale_items order by sale_id, product_id`),
    moves: await q(`select id, product_id, type, qty, qty_before, qty_after from public.stock_movements order by id`),
  };
}

export async function setup(ctx, st) {
  st.admin = await ctx.makeUser({ name: 'แอดมินทดสอบ', role: 'admin' });
}

export function register(test) {
  test('ตารางตรวจผลท้าย fix-23 ขึ้น "ถูกต้อง" ครบ 5 แถว', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX23]);
    eq(rows.map(([n]) => n), [1, 2, 3, 4, 5], 'ครบ 5 แถว');
    ok(rows.every(([, v]) => v === 'ถูกต้อง'), `ตารางตรวจผล: ${JSON.stringify(rows)}`);
  });

  test('R1-C5 CSV: สั่ง 3 ยกเลิก 1 ก่อนส่ง → ส่งแล้ว → ยกเลิกทั้งออเดอร์ (ยกเลิกยังเป็น 1): ไม่ตัดเพิ่ม + รับคืน 2 แล้วสต๊อกกลับ 10', async (ctx, st) => {
    const w = await world(ctx, st.admin, { platform: 'line' });
    await rco(w, csvOrder(w, 'CSV-1', 'paid', { qc: 1 }), 'csv');
    eq([await stock(w), (await lineOf(w, 'CSV-1')).qty_cancelled_active], [8, 1], 'จ่ายแล้ว: ถือ 2 ชิ้น + จำยกเลิก 1');
    await rco(w, csvOrder(w, 'CSV-1', 'shipped', { qc: 1 }), 'csv');
    eq(await stock(w), 8, 'ส่งแล้ว');
    await rco(w, csvOrder(w, 'CSV-1', 'cancelled', { qc: 1 }), 'csv');
    let l = await lineOf(w, 'CSV-1');
    eq(await stock(w), 8, 'ยกเลิกหลังส่ง: ไม่ตัดชิ้นที่ไม่เคยออกจากร้าน (เดิมเหลือ 7)');
    eq([l.qty_deducted, l.held, l.qty_oversold, l.attention_reasons, l.voided], [2, 2, 0, ['return_to_confirm'], true]);
    eq(await maxReceivable(w, l.order_id), [[2, 2]], 'หน้าจอให้รับคืนได้ 2 ชิ้น');
    await confirmReturn(w, l.id, 2);
    l = await lineOf(w, 'CSV-1');
    eq(await stock(w), 10, 'รับคืนครบ 2 ชิ้น สต๊อกกลับเท่าเดิม (เดิมได้ 9)');
    eq([l.held, l.qty_restocked, l.attention_reasons, l.stock_applied], [0, 2, [], false], 'ไม่มีของค้าง แจ้งเตือนหาย');
  });

  test('R1-C5 แพลตฟอร์มแจ้งยกเลิกทุกชิ้นตอนยกเลิกทั้งออเดอร์ (เช่น Lazada ส่งไม่สำเร็จ): ใช้จำนวนยกเลิกตอนยังขายอยู่', async (ctx, st) => {
    const w = await world(ctx, st.admin, { platform: 'lazada' });
    await rco(w, platformOrder(w, 'LZ-1', 'paid', 1, { qc: 1 }));
    await rco(w, platformOrder(w, 'LZ-1', 'shipped', 2, { qc: 1, extra: { shipped_at: at(2) } }));
    eq(await stock(w), 8);
    await rco(w, platformOrder(w, 'LZ-1', 'cancelled', 3, { qc: 3, extra: { was_shipped: true } }));
    let l = await lineOf(w, 'LZ-1');
    eq([await stock(w), l.qty_cancelled, l.qty_cancelled_active, l.held], [8, 3, 1, 2], 'ไม่ตัดเพิ่ม ; ค่าที่จำไว้ไม่ถูกทับตอนยกเลิก');
    await confirmReturn(w, l.id, 2);
    l = await lineOf(w, 'LZ-1');
    eq([await stock(w), l.held, l.attention_reasons], [10, 0, []]);
    // ส่งสถานะยกเลิกเดิมซ้ำ = ไม่มีอะไรเปลี่ยน
    await rco(w, platformOrder(w, 'LZ-1', 'cancelled', 4, { qc: 3, extra: { was_shipped: true } }));
    eq([await stock(w), (await lineOf(w, 'LZ-1')).held], [10, 0], 'ส่งซ้ำไม่ตัด/คืนซ้ำ');
  });

  test('R1-C5 ยกเลิกผ่าน cancel_channel_order (แจ้งว่าส่งของแล้ว): ไม่ตัดเพิ่ม + รับคืนครบสต๊อกกลับ', async (ctx, st) => {
    const w = await world(ctx, st.admin, { platform: 'tiktok' });
    await rco(w, platformOrder(w, 'TT-1', 'paid', 1, { qc: 1 }));
    await rco(w, platformOrder(w, 'TT-1', 'shipped', 2, { qc: 1 }));
    await ctx.service.rpc('cancel_channel_order', {
      p_channel_id: w.cid, p_external_order_id: 'TT-1', p_status: 'cancelled', p_raw_status: 'CANCELLED',
      p_was_shipped: true, p_updated_at: at(3),
    });
    let l = await lineOf(w, 'TT-1');
    eq([await stock(w), l.held, l.attention_reasons], [8, 2, ['return_to_confirm']]);
    await confirmReturn(w, l.id, 2);
    l = await lineOf(w, 'TT-1');
    eq([await stock(w), l.held, l.attention_reasons], [10, 0, []]);
  });

  test('R1-C5 สต๊อกบนชั้นเป็น 0 ตอนยกเลิกหลังส่ง: ไม่ขึ้น "ขายเกิน" ปลอม และไม่หักยอดค้างออกจากสต๊อกที่ส่งไปแพลตฟอร์ม', async (ctx, st) => {
    const w = await world(ctx, st.admin, { platform: 'lazada', stock: 2 });
    await rco(w, platformOrder(w, 'LZ-0', 'paid', 1, { qc: 1 }));
    await rco(w, platformOrder(w, 'LZ-0', 'shipped', 2, { qc: 1 }));
    eq(await stock(w), 0, 'ถือไว้ 2 ชิ้น สต๊อกบนชั้นหมด');
    await rco(w, platformOrder(w, 'LZ-0', 'cancelled', 3, { qc: 3, extra: { was_shipped: true } }));
    const l = await lineOf(w, 'LZ-0');
    eq([await stock(w), l.qty_oversold, l.has_oversold, l.attention_reasons], [0, 0, false, ['return_to_confirm']]);
    eq((await ctx.pg.one(`select public.integration_owed_qty($1) as n`, [w.pid])).n, 0, 'ยอดค้างส่ง (หักจากสต๊อกที่ส่งไปทุกช่องทาง) = 0');
  });

  test('โหมดทดลอง: จำจำนวนยกเลิกไว้ด้วย → เปลี่ยนเป็นตัดสต๊อกจริงหลังยกเลิกหลังส่ง ตัดเฉพาะ 2 ชิ้นที่ออกจากร้าน', async (ctx, st) => {
    const w = await world(ctx, st.admin, { platform: 'lazada', shadow: true });
    await rco(w, platformOrder(w, 'SH-1', 'paid', 1, { qc: 1 }));
    await rco(w, platformOrder(w, 'SH-1', 'shipped', 2, { qc: 1 }));
    await rco(w, platformOrder(w, 'SH-1', 'cancelled', 3, { qc: 3, extra: { was_shipped: true } }));
    let l = await lineOf(w, 'SH-1');
    eq([await stock(w), l.qty_deducted, l.qty_cancelled_active], [10, 0, 1], 'โหมดทดลองไม่แตะสต๊อก แต่จำยกเลิกไว้');
    await st.admin.rpc('resolve_channel_order', { p_order_id: l.order_id, p_action: 'track_stock' });
    l = await lineOf(w, 'SH-1');
    eq([await stock(w), l.held, l.attention_reasons], [8, 2, ['return_to_confirm']], 'ตัด 2 ชิ้น (เดิมตัด 3)');
    await confirmReturn(w, l.id, 2);
    eq([await stock(w), (await lineOf(w, 'SH-1')).attention_reasons], [10, []]);
  });

  test('แบบเดิมยังอยู่: ออเดอร์ที่เห็นครั้งแรกในสถานะยกเลิกหลังส่งของ ตัดตามจริง (จำนวน − ยกเว้น) แล้วรอยืนยันรับคืน', async (ctx, st) => {
    const w = await world(ctx, st.admin, { platform: 'lazada' });
    await rco(w, platformOrder(w, 'LZ-F', 'cancelled', 1, { qty: 2, qc: 2, extra: { was_shipped: true } }));
    let l = await lineOf(w, 'LZ-F');
    eq([await stock(w), l.held, l.qty_cancelled_active, l.attention_reasons], [8, 2, null, ['return_to_confirm']]);
    await confirmReturn(w, l.id, 2);
    l = await lineOf(w, 'LZ-F');
    eq([await stock(w), l.held, l.attention_reasons], [10, 0, []]);
  });

  test('แถวเดิมก่อนรันไฟล์นี้ (ค่าที่จำไว้ว่าง) คิดแบบเดิม — ไฟล์ไม่เขียนย้อนหลัง (ข้อจำกัดที่บอกไว้ในหัวไฟล์)', async (ctx, st) => {
    const w = await world(ctx, st.admin, { platform: 'shopee' });
    await rco(w, platformOrder(w, 'OLD-1', 'paid', 1, { qc: 1 }));
    await rco(w, platformOrder(w, 'OLD-1', 'shipped', 2, { qc: 1 }));
    // จำลองแถวที่บันทึกก่อนรัน fix-23 (คอลัมน์ใหม่ว่าง)
    await ctx.pg.query(`update public.channel_order_lines set qty_cancelled_active = null where id = $1`, [(await lineOf(w, 'OLD-1')).id]);
    await rco(w, platformOrder(w, 'OLD-1', 'cancelled', 3, { qc: 1, extra: { was_shipped: true } }));
    const l = await lineOf(w, 'OLD-1');
    eq([await stock(w), l.qty_deducted, l.qty_cancelled_active], [7, 3, null], 'ไม่รู้ว่ายกเลิกก่อนส่งกี่ชิ้น → แบบเดิม');
  });

  test('สถานะยังขายอยู่เหมือนเดิม: ยกเลิกบางชิ้นระหว่างขายคืนสต๊อกทันที / ยกเลิกก่อนส่งของคืนทั้งหมด + ยกเลิกบิล', async (ctx, st) => {
    const w = await world(ctx, st.admin, { platform: 'shopee' });
    await rco(w, platformOrder(w, 'ACT-1', 'paid', 1, { qc: 0 }));
    eq([await stock(w), (await lineOf(w, 'ACT-1')).qty_cancelled_active], [7, 0]);
    await rco(w, platformOrder(w, 'ACT-1', 'ready_to_ship', 2, { qc: 1 }));
    let l = await lineOf(w, 'ACT-1');
    eq([await stock(w), l.held, l.qty_cancelled_active, l.voided], [8, 2, 1, false]);
    const sale = await ctx.pg.one(`select s.net_amount from public.sales as s join public.channel_orders as o on o.sale_id = s.id where o.id = $1`, [l.order_id]);
    money(sale.net_amount, 200, 'บิลนับ 2 ชิ้น');
    await rco(w, platformOrder(w, 'ACT-1', 'cancelled', 3, { qc: 3 }));
    l = await lineOf(w, 'ACT-1');
    eq([await stock(w), l.held, l.voided, l.attention_reasons], [10, 0, true, []], 'ยกเลิกก่อนส่ง: คืนครบ ไม่ต้องยืนยันรับคืน');
  });

  test('R1-C6 ปุ่ม "ไม่ต้องตัดชิ้นที่ขายเกิน" = ลูกค้าได้ของครบ: บิลยังนับชิ้นนั้น ; ยกเลิกชิ้นที่ขาดที่แพลตฟอร์ม = บิลและสต๊อกลดเอง', async (ctx, st) => {
    const billOf = async (w, ext) => ctx.pg.one(`
      select s.net_amount, (select sum(si.qty)::int from public.sale_items as si where si.sale_id = s.id) as items
        from public.sales as s join public.channel_orders as o on o.sale_id = s.id
       where o.channel_id = $1 and o.external_order_id = $2`, [w.cid, ext]);
    // ก) ขายเกิน 1 ชิ้น แล้วกด "ไม่ต้องตัดชิ้นที่ขายเกิน"
    const a = await world(ctx, st.admin, { platform: 'line', stock: 1 });
    await rco(a, platformOrder(a, 'W-1', 'paid', 1, { qty: 2 }));
    let l = await lineOf(a, 'W-1');
    eq([await stock(a), l.held, l.qty_oversold], [0, 1, 1]);
    await st.admin.rpc('resolve_channel_order', { p_order_id: l.order_id, p_action: 'waive_owed' });
    l = await lineOf(a, 'W-1');
    eq([await stock(a), l.held, l.qty_oversold, l.qty_waived], [0, 1, 0, 1], 'ไม่ตัดชิ้นที่ขาด ยอดค้างหาย');
    let b = await billOf(a, 'W-1');
    money(b.net_amount, 200, 'บิลยังนับ 2 ชิ้น (ลูกค้าได้ของครบ)');
    eq(b.items, 2);
    // ข) ขายเกิน 1 ชิ้น แล้วยกเลิกชิ้นที่ขาดที่แพลตฟอร์ม (ซิงก์จำนวนยกเลิกมา)
    const c = await world(ctx, st.admin, { platform: 'shopee', stock: 1 });
    await rco(c, platformOrder(c, 'C-1', 'paid', 1, { qty: 2 }));
    await rco(c, platformOrder(c, 'C-1', 'paid', 2, { qty: 2, qc: 1 }));
    l = await lineOf(c, 'C-1');
    eq([await stock(c), l.held, l.qty_oversold, l.has_oversold], [0, 1, 0, false], 'สต๊อกถูก ไม่มียอดค้าง');
    b = await billOf(c, 'C-1');
    money(b.net_amount, 100, 'บิลลดเหลือ 1 ชิ้นเอง');
    eq(b.items, 1);
  });

  // ----- ทางยกเลิก/คืนเงินชิ้นที่ขาด แยกตามช่องทาง (หน้าจอ: oversoldRefundPath + OversoldHelp.tsx) -----
  const billNow = async (w, ext) => (await w.ctx.pg.one(`
    select s.net_amount from public.sales as s join public.channel_orders as o on o.sale_id = s.id
     where o.channel_id = $1 and o.external_order_id = $2`, [w.cid, ext])).net_amount;
  const owedNow = async (w) => (await w.ctx.pg.one(`select public.integration_owed_qty($1) as n`, [w.pid])).n;
  const receive = (w, n) => w.admin.rpc('move_stock', { p_product_id: w.pid, p_type: 'in', p_qty: n, p_note: 'รับของเข้า (ทดสอบ)' });

  test('R1-C6 LINE (ไม่แจ้งยกเลิกบางชิ้น): คืนเงินชิ้นที่ขาดแล้วกด "ไม่ต้องตัดชิ้นที่ขายเกิน" → รับของใหม่ + LINE ซิงก์ส่งแล้ว/สำเร็จ สต๊อกถูก ; ไม่กด = ชิ้นที่คืนเงินถูกตัดภายหลัง', async (ctx, st) => {
    // ก) ทำตามข้อความใหม่ของ LINE: กดปุ่ม
    const a = await world(ctx, st.admin, { platform: 'line', stock: 1 });
    await rco(a, platformOrder(a, 'L-1', 'paid', 1, { qty: 2 }));
    eq([await stock(a), await owedNow(a)], [0, 1], 'ขายเกิน 1 ชิ้น');
    money(await billNow(a, 'L-1'), 200);
    const l = await lineOf(a, 'L-1');
    await st.admin.rpc('resolve_channel_order', { p_order_id: l.order_id, p_action: 'waive_owed' });
    await receive(a, 5);
    eq([await stock(a), await owedNow(a)], [5, 0], 'ของเข้า 5 ส่งไปทุกช่องทางครบ 5');
    await rco(a, platformOrder(a, 'L-1', 'shipped', 2, { qty: 2 }));
    await rco(a, platformOrder(a, 'L-1', 'completed', 3, { qty: 2 }));
    eq([await stock(a), await owedNow(a)], [5, 0], 'ส่ง 1 คืนเงิน 1 → สต๊อกยัง 5');
    money(await billNow(a, 'L-1'), 200, 'บิลยังนับ 2 ชิ้น (ข้อจำกัดที่หน้าจอบอกไว้)');
    // ข) ทำตามข้อความรอบก่อน (ไม่กด รอซิงก์) — LINE ไม่ส่งจำนวนยกเลิกมา ชิ้นที่คืนเงินแล้วถูกตัดจากของใหม่
    const b = await world(ctx, st.admin, { platform: 'line', stock: 1 });
    await rco(b, platformOrder(b, 'L-2', 'paid', 1, { qty: 2 }));
    await receive(b, 5);
    eq([await stock(b), await owedNow(b)], [5, 1], 'ยอดค้างยังกดสต๊อกที่ส่งไปทุกช่องทาง');
    await rco(b, platformOrder(b, 'L-2', 'shipped', 2, { qty: 2 }));
    eq([await stock(b), await owedNow(b)], [4, 0], 'ไม่กด = ของใหม่ถูกตัดไป 1 ชิ้น (เหตุที่ LINE ต้องกดปุ่ม)');
  });

  test('R1-C6 LINE: นำเข้า CSV ซ้ำพร้อม "ยกเลิก" ใช้ไม่ได้ — LINE ซิงก์รอบถัดไปทับจำนวนยกเลิกกลับเป็น 0 (หน้าจอจึงให้ LINE กดปุ่มแทน)', async (ctx, st) => {
    const w = await world(ctx, st.admin, { platform: 'line', stock: 1 });
    await rco(w, platformOrder(w, 'LC-1', 'paid', 1, { qty: 2 }));
    await rco(w, csvOrder(w, 'LC-1', 'paid', { qty: 2, qc: 1 }), 'csv');
    let l = await lineOf(w, 'LC-1');
    eq([l.qty_cancelled, l.qty_oversold, await owedNow(w)], [1, 0, 0], 'CSV แก้บรรทัดเดียวกันได้ชั่วคราว');
    money(await billNow(w, 'LC-1'), 100);
    await rco(w, platformOrder(w, 'LC-1', 'shipped', 2, { qty: 2 }));
    l = await lineOf(w, 'LC-1');
    eq([l.qty_cancelled, l.qty_oversold, await owedNow(w)], [0, 1, 1], 'LINE ส่งจำนวนยกเลิก 0 มาทับ ยอดค้างกลับมา');
    money(await billNow(w, 'LC-1'), 200);
  });

  test('R1-C6 ช่องทาง CSV: นำเข้าออเดอร์ซ้ำ (เลข/สถานะ/จำนวนเท่าเดิม) + คอลัมน์ "ยกเลิก" → ยอดค้างหาย บิลลด สต๊อกถูก ; สถานะเก่ากว่าเดิม = ไม่เปลี่ยนอะไร', async (ctx, st) => {
    const w = await world(ctx, st.admin, { platform: 'generic', stock: 1 });
    await rco(w, csvOrder(w, 'G-1', 'paid', { qty: 2 }), 'csv');
    let l = await lineOf(w, 'G-1');
    eq([await stock(w), l.held, l.qty_oversold, await owedNow(w)], [0, 1, 1, 1], 'ขายเกิน 1 ชิ้น');
    money(await billNow(w, 'G-1'), 200);
    await rco(w, csvOrder(w, 'G-1', 'paid', { qty: 2, qc: 1 }), 'csv');
    l = await lineOf(w, 'G-1');
    eq([await stock(w), l.held, l.qty_oversold, l.has_oversold, await owedNow(w)], [0, 1, 0, false, 0], 'ยอดค้างหาย ไม่ตัดเพิ่ม');
    money(await billNow(w, 'G-1'), 100, 'บิลลดเหลือ 1 ชิ้นเอง');
    await receive(w, 5);
    await rco(w, csvOrder(w, 'G-1', 'completed', { qty: 2, qc: 1 }), 'csv');
    eq([await stock(w), await owedNow(w)], [5, 0], 'ของใหม่ไม่ถูกตัดไปให้ชิ้นที่ยกเลิก');
    money(await billNow(w, 'G-1'), 100);
    // สถานะในไฟล์เก่ากว่าที่ระบบมี (ส่งแล้ว → ไฟล์บอก ชำระแล้ว) = ข้อมูลเก่า ไม่แก้อะไร — หน้าจอจึงบอกให้ใช้สถานะเท่าเดิม
    const s = await world(ctx, st.admin, { platform: 'shopee', stock: 1 });
    await rco(s, csvOrder(s, 'G-2', 'shipped', { qty: 2 }), 'csv');
    await rco(s, csvOrder(s, 'G-2', 'paid', { qty: 2, qc: 1 }), 'csv');
    l = await lineOf(s, 'G-2');
    eq([l.qty_cancelled, l.qty_oversold, await owedNow(s)], [0, 1, 1], 'สถานะเก่ากว่า = ไม่เปลี่ยน');
    await rco(s, csvOrder(s, 'G-2', 'shipped', { qty: 2, qc: 1 }), 'csv');
    l = await lineOf(s, 'G-2');
    eq([l.qty_cancelled, l.qty_oversold, await owedNow(s)], [1, 0, 0], 'สถานะเท่าเดิม = ยอดค้างหาย');
    money(await billNow(s, 'G-2'), 100);
  });

  test('รัน fix-23 ซ้ำ 2 รอบ: ข้อมูลทุกแถวไม่เปลี่ยน (รวมค่าที่จำไว้) + ตารางตรวจผลยัง "ถูกต้อง"', async (ctx, st) => {
    const w = await world(ctx, st.admin, { platform: 'lazada' });
    await rco(w, platformOrder(w, 'RR-1', 'paid', 1, { qc: 1 }));
    const before = await snapshot(ctx);
    await loadSqlFile(ctx, FIX23);
    const res = await loadSqlFile(ctx, FIX23);
    ok(checkRows(res).every(([, v]) => v === 'ถูกต้อง'), `ตารางตรวจผลหลังรันซ้ำ: ${JSON.stringify(checkRows(res))}`);
    eq(await snapshot(ctx), before, 'ข้อมูลไม่เปลี่ยน');
    await rco(w, platformOrder(w, 'RR-1', 'cancelled', 3, { qc: 3, extra: { was_shipped: true } }));
    eq(await stock(w), 8, 'ยังใช้กติกาใหม่หลังรันซ้ำ');
  });

  test('SQL Editor เก็บไฟล์เป็น CRLF: รันทั้งไฟล์แบบ CRLF แล้วตารางตรวจผลยังถูกต้องทุกแถว + กติกาใหม่ยังทำงาน', async (ctx, st) => {
    const text = (await readFile(path.join(SQL_DIR, FIX23), 'utf8')).replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
    const rows = checkRows(await ctx.db.exec(text));
    ok(rows.length === 5 && rows.every(([, v]) => v === 'ถูกต้อง'), JSON.stringify(rows));
    const w = await world(ctx, st.admin, { platform: 'line' });
    await rco(w, csvOrder(w, 'CRLF-1', 'paid', { qc: 1 }), 'csv');
    await rco(w, csvOrder(w, 'CRLF-1', 'shipped', { qc: 1 }), 'csv');
    await rco(w, csvOrder(w, 'CRLF-1', 'cancelled', { qc: 1 }), 'csv');
    eq(await stock(w), 8);
  });

  test('รัน fix-08 ซ้ำภายหลัง → ตารางตรวจผลแถว 2 ขึ้น "ยังเป็นแบบเดิม" ; รัน fix-23 ซ้ำ → กลับมา "ถูกต้อง"', async () => {
    const ctx2 = await createDb();
    try {
      await loadSqlFile(ctx2, 'supabase-fix-08-lock-order.sql');
      const res = await ctx2.db.exec(await checkSql());
      const row2 = res.at(-1).rows.find((r) => r['ลำดับ'] === 2);
      ok(String(row2['ผล']).startsWith('ยังเป็นแบบเดิม'), `แถว 2: ${row2['ผล']}`);
      const again = await loadSqlFile(ctx2, FIX23);
      ok(checkRows(again).every(([, v]) => v === 'ถูกต้อง'), JSON.stringify(checkRows(again)));
    } finally {
      await ctx2.db.close();
    }
  });

  test('ยังไม่ได้รัน fix-08 / fix-03 → fix-23 หยุดทันทีพร้อมข้อความไทย และไม่เพิ่มคอลัมน์/ไม่แก้ฟังก์ชัน', async () => {
    const ctx2 = await createDb({ upTo: 'supabase-fix-07-wedding.sql' });
    try {
      await expectErr(() => loadSqlFile(ctx2, FIX23), 'ต้องรัน supabase-fix-08-lock-order.sql ให้เสร็จก่อน');
      const r = await ctx2.pg.one(`select (select count(*)::int from pg_attribute
                                            where attrelid = 'public.channel_order_lines'::regclass
                                              and attname = 'qty_cancelled_active') as col,
                                          (select count(*)::int from pg_proc
                                            where pronamespace = 'public'::regnamespace and prosrc like '%fix-23%') as fn`);
      eq(r, { col: 0, fn: 0 });
    } finally {
      await ctx2.db.close();
    }
    const ctx3 = await createDb({ upTo: 'supabase-fix-02.sql' });
    try {
      await expectErr(() => loadSqlFile(ctx3, FIX23), 'ต้องรัน supabase-fix-03-integrations.sql และ supabase-fix-08-lock-order.sql');
      eq((await ctx3.pg.one(`select to_regclass('public.channel_order_lines') is null as none`)).none, true);
    } finally {
      await ctx3.db.close();
    }
  });

  test('ฐานที่ยังไม่รัน fix-23 มีบัคจริง (ชุดทดสอบนี้จับได้): ยกเลิกหลังส่งตัดเพิ่ม 1 ชิ้น รับคืนครบแล้วสต๊อกยังขาด', async () => {
    const ctx2 = await createDb({ upTo: BEFORE_FIX23 });
    try {
      const admin = await ctx2.makeUser({ name: 'แอดมินทดสอบ', role: 'admin' });
      const w = await world(ctx2, admin, { platform: 'line' });
      await rco(w, csvOrder(w, 'CSV-B', 'paid', { qc: 1 }), 'csv');
      await rco(w, csvOrder(w, 'CSV-B', 'shipped', { qc: 1 }), 'csv');
      await rco(w, csvOrder(w, 'CSV-B', 'cancelled', { qc: 1 }), 'csv');
      const l = await lineOf(w, 'CSV-B', '');
      eq([await stock(w), l.qty_deducted], [7, 3], 'แบบเดิม: ตัดเพิ่มชิ้นที่ไม่เคยออกจากร้าน');
      await confirmReturn(w, l.id, 2);
      eq(await stock(w), 9, 'แบบเดิม: รับคืนครบแล้วสต๊อกยังขาด 1');
    } finally {
      await ctx2.db.close();
    }
  });
}

// คำสั่งตารางตรวจผลท้ายไฟล์ fix-23 (ตัดจากไฟล์จริง — ใช้ตรวจโดยไม่รันทั้งไฟล์)
async function checkSql() {
  const text = await readFile(path.join(SQL_DIR, FIX23), 'utf8');
  return text.slice(text.lastIndexOf('\nselect x.ord') + 1);
}
