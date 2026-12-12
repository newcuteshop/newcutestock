// supabase-fix-32 (12/12/2569 ผลตรวจรอบ 3 — บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
//   ระบบเชื่อมต่อแพลตฟอร์ม หน้า "จับคู่สินค้า" + ตัวนับบนหน้าช่องทาง
//   R2-C34 กด "ยกเลิกจับคู่" แล้ว ดึงรายการ/จับคู่อัตโนมัติรอบถัดไปต้องไม่จับคู่กลับให้เอง (จำในคอลัมน์ match_source เดิม)
//          เลิก "ไม่ซิงก์" ยังให้จับคู่อัตโนมัติต่อได้ ; เลือกสินค้าเองได้ตามปกติ
//   R2-D0  เปลี่ยนสินค้าที่จับคู่ (แก้คู่ที่จับผิด): คืน held_stock เตือนออเดอร์ที่ตัดสต๊อกจากสินค้าเดิมไปแล้ว — ไม่ย้ายสต๊อกให้เอง
//   R2-C32 ข้อความ "สินค้านี้จับคู่กับรายการอื่นอยู่แล้ว" บอกชื่อ · ตัวเลือก (SKU) ของรายการนั้น
//   R2-L19 ตัวกรอง "ส่งไม่สำเร็จ" = ตัวเลขบนปุ่ม (เฉพาะที่จับคู่แล้ว) ; ยกเลิกจับคู่แล้วล้างข้อความเก่า
//   R2-L20 "ออเดอร์วันนี้" นับตามวันที่สั่งบนแพลตฟอร์ม (นำเข้า CSV ออเดอร์เก่าไม่นับเป็นวันนี้)
//   R2-L18 รายการ "SKU ซ้ำ" บอกสาเหตุ (conflict_reason / conflict_other) — รายการสถานะอื่นคืนเหมือนเดิมทุกคีย์
//   + ตารางตรวจผลถูกต้องทุกแถว (+ CRLF) · รันซ้ำข้อมูลไม่เปลี่ยน · ยังไม่รัน fix-03 = หยุดพร้อมข้อความไทยไม่แก้อะไร
//   + รัน fix-03 ซ้ำภายหลัง ตารางตรวจผลจับได้ → รันไฟล์นี้ซ้ำกลับมาถูกต้อง · ฐานที่ยังไม่รัน fix-32 ต้องเห็นบัคจริง
// ข้อมูลสมมติทั้งหมด (ชื่อสินค้า/ผู้ใช้/เลขออเดอร์ไม่ใช่ของจริง)
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, REPO } from '../run.mjs';

const FIX32 = 'supabase-fix-32-integrations2.sql';
const BEFORE_FIX32 = 'supabase-fix-31-rental2.sql'; // ไฟล์ก่อน fix-32 ใน MIGRATIONS (fix-27 อยู่ท้ายสุดเสมอ)
const SQL_DIR = process.env.SQL_DIR ? path.resolve(process.env.SQL_DIR) : REPO;
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const allOk = (rows) => rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));
const sqlText = async (file) => (await readFile(path.join(SQL_DIR, file), 'utf8')).replace(/\r\n/g, '\n');
const selfCheckSql = async () => {
  const t = await sqlText(FIX32);
  return t.slice(t.lastIndexOf('\ncommit;\n') + '\ncommit;\n'.length);
};

let seq = 0;
// สินค้าในแอปหลายตัว (SKU ตามที่ส่งมา) + ช่องทาง LINE (เชื่อมต่อแล้ว)
async function world(ctx, admin, skus, { stock = {}, platform = 'line' } = {}) {
  seq += 1;
  const tag = `IG3${seq}X${Math.floor(Math.random() * 1e6)}`;
  const g = await ctx.pg.one(`insert into public.product_groups (name) values ($1) returning id`, [`เสื้อทดสอบ ${tag}`]);
  const pid = {};
  for (const [i, s] of skus.entries()) {
    const sku = `${tag}-${s}`;
    const p = await ctx.pg.one(`insert into public.products (name, sku, size, sell_price, cost_price, stock_qty, group_id)
                                values ($1, $2, $3, 100, 40, $4, $5) returning id`,
      [`เสื้อทดสอบ ${tag}`, sku, `S${i}`, stock[s] ?? 10, g.id]);
    pid[s] = p.id;
  }
  const ch = await admin.rpc('create_integration_channel', { p_platform: platform, p_display_name: `ช่องทางทดสอบ ${tag}` });
  await ctx.service.rpc('server_update_channel', { p_channel_id: ch.id, p_patch: { status: 'connected' } });
  return { ctx, admin, tag, pid, cid: ch.id, sku: (s) => `${tag}-${s}` };
}
// รายการบนแพลตฟอร์ม (ดึงรายการสินค้า) — rows: [{ id, sku, name, variant }]
const fetchCatalog = (w, rows) => w.ctx.service.rpc('upsert_channel_listings', {
  p_channel_id: w.cid,
  p_rows: rows.map((r) => ({ sku_id: `${w.tag}-${r.id}`, item_id: `${w.tag}-ITEM`, sku: r.sku ?? null,
                             name: r.name ?? `เสื้อทดสอบ ${w.tag}`, variant_name: r.variant ?? null })),
});
const listingId = async (w, id) =>
  (await w.ctx.pg.one(`select id from public.channel_listings where channel_id = $1 and external_sku_id = $2`, [w.cid, `${w.tag}-${id}`])).id;
const listingRow = async (w, id) => w.ctx.pg.one(`
  select l.mapping_status, l.match_source, p.sku, l.last_error
    from public.channel_listings as l left join public.products as p on p.id = l.product_id
   where l.channel_id = $1 and l.external_sku_id = $2`, [w.cid, `${w.tag}-${id}`]);
const setMapping = async (w, id, product, ignore = false) => w.admin.rpc('set_listing_mapping', {
  p_listing_id: await listingId(w, id), p_product_id: product ? w.pid[product] : null, p_ignore: ignore,
});
const autoMatch = (w) => w.admin.rpc('auto_match_channel_listings', { p_channel_id: w.cid });
const stockOf = async (w, s) => (await w.ctx.pg.one(`select stock_qty from public.products where id = $1`, [w.pid[s]])).stock_qty;
const order = (w, ext, status, lines, extra = {}) => w.ctx.service.rpc('record_channel_order', {
  p_channel_id: w.cid,
  p_order: { external_order_id: ext, status, currency: 'THB', ...extra,
             lines: lines.map(([id, qty], i) => ({ line_key: `K${i}`, sku_id: `${w.tag}-${id}`, item_id: `${w.tag}-ITEM`, qty, unit_price: 100 })) },
  p_source: 'webhook',
});
const listPage = (w, filter) => w.admin.rpc('list_channel_listings', {
  p_channel_id: w.cid, p_filter: filter, p_search: null, p_limit: 100, p_offset: 0,
});
const counts = async (w) => (await w.admin.rpc('get_integration_channel', { p_channel_id: w.cid })).counts;
// ออเดอร์จากไฟล์ CSV ที่มีแต่ SKU (ไม่มีรหัสรายการบนแพลตฟอร์ม) → ระบบสร้าง "รายการแทน" sku:<sku ตัวเล็ก>
const csvSkuOrder = (w, ext, s, qty = 1) => w.ctx.service.rpc('record_channel_order', {
  p_channel_id: w.cid, p_source: 'csv',
  p_order: { external_order_id: ext, status: 'paid', currency: 'THB', raw: { source: 'csv' }, lines: [{ sku: w.sku(s), qty }] },
});
const standIn = async (w, s) => (await w.ctx.pg.all(`
  select id, mapping_status, match_source, product_id from public.channel_listings
   where channel_id = $1 and external_sku_id = $2`, [w.cid, `sku:${w.sku(s).toLowerCase()}`]))[0] ?? null;

async function snapshot(ctx) {
  const q = async (sql) => JSON.stringify(await ctx.pg.all(sql));
  return {
    listings: await q(`select id, product_id, mapping_status, match_source, push_enabled, last_error, last_error_at, updated_at
                         from public.channel_listings order by id`),
    orders: await q(`select id, status, sale_id, stock_applied, has_oversold, has_unmapped, attention_reasons, updated_at
                       from public.channel_orders order by id`),
    lines: await q(`select id, product_id, listing_id, qty_deducted, qty_restocked, qty_oversold, updated_at
                      from public.channel_order_lines order by id`),
    products: await q(`select id, stock_qty, updated_at from public.products order by id`),
    moves: await q(`select id, product_id, qty_before, qty_after from public.stock_movements order by id`),
    log: await q(`select id, summary from public.integration_sync_log order by id`),
  };
}

export async function setup(ctx, st) {
  st.admin = await ctx.makeUser({ name: 'แอดมินทดสอบ', role: 'admin' });
}

export function register(test) {
  test('fix-32: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ) ; รันซ้ำแบบ CRLF ของ SQL Editor ได้', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX32]);
    eq(rows.map(([n]) => n), [1, 2, 3, 4, 5, 6, 7, 8], 'ครบ 8 แถว');
    ok(allOk(rows), `มีแถวที่ไม่ถูกต้อง: ${JSON.stringify(rows)}`);
    const again = checkRows(await ctx.db.exec((await sqlText(FIX32)).replace(/\n/g, '\r\n')));
    ok(allOk(again), JSON.stringify(again));
  });

  test('R2-C34 ยกเลิกจับคู่รายการที่จับคู่อัตโนมัติ → จับคู่อัตโนมัติ/ดึงรายการรอบถัดไปไม่จับคู่กลับ ; เลือกสินค้าเองได้', async (ctx, st) => {
    const w = await world(ctx, st.admin, ['001', 'RED']);
    await fetchCatalog(w, [{ id: 'V1', sku: w.sku('001'), name: 'กระเป๋าผ้า', variant: 'ลายดอก' }]);
    eq(await listingRow(w, 'V1'), { mapping_status: 'mapped', match_source: 'auto', sku: w.sku('001'), last_error: null }, 'จับคู่อัตโนมัติด้วย SKU');
    const r = await setMapping(w, 'V1', null);
    eq([r.mapping_status, r.match_source, r.product, r.affected_order_ids], ['unmapped', 'manual', null, []], 'จำว่าแอดมินยกเลิกเอง');
    ok(!('held_stock' in r), 'ไม่มีคีย์ held_stock เมื่อไม่มีเรื่องต้องเตือน');
    const am = await autoMatch(w);
    eq([am.changed, (await listingRow(w, 'V1')).mapping_status], [0, 'unmapped'], 'จับคู่อัตโนมัติไม่แตะ (เดิม: จับคู่กลับ)');
    await fetchCatalog(w, [{ id: 'V1', sku: w.sku('001'), name: 'กระเป๋าผ้า', variant: 'ลายดอก' }]);
    eq(await listingRow(w, 'V1'), { mapping_status: 'unmapped', match_source: 'manual', sku: null, last_error: null }, 'ดึงรายการรอบถัดไปไม่จับคู่กลับ');
    // ออเดอร์ใหม่ของรายการนี้ไม่ตัดสต๊อกสินค้า 001
    await order(w, 'O-C34', 'paid', [['V1', 1]]);
    eq(await stockOf(w, '001'), 10, 'ไม่ตัดสต๊อกสินค้าที่ยกเลิกจับคู่ไปแล้ว');
    // เลือกสินค้าเองได้ตามปกติ (สินค้าที่ถูกต้อง) แล้วประมวลผลออเดอร์ที่ค้าง
    const m = await setMapping(w, 'V1', 'RED');
    eq([m.mapping_status, m.match_source, m.product.sku, m.affected_order_ids.length], ['mapped', 'manual', w.sku('RED'), 1]);
    await st.admin.rpc('resolve_channel_order', { p_order_id: m.affected_order_ids[0], p_action: 'reprocess' });
    eq([await stockOf(w, '001'), await stockOf(w, 'RED')], [10, 9], 'ตัดสต๊อกสินค้าที่เลือกเอง');
    // ยกเลิกจับคู่ที่เลือกเองก็จำไว้เหมือนกัน
    const u2 = await setMapping(w, 'V1', null);
    eq([u2.mapping_status, u2.match_source], ['unmapped', 'manual']);
    eq((await autoMatch(w)).changed, 0);
  });

  test('R2-C34 เลิก "ไม่ซิงก์" = ให้จับคู่อัตโนมัติต่อได้ (ตามข้อความบนหน้าจอ) ; ไม่ซิงก์ → เลิก → จับคู่อัตโนมัติจับคู่ให้', async (ctx, st) => {
    const w = await world(ctx, st.admin, ['002']);
    await fetchCatalog(w, [{ id: 'V2', sku: w.sku('002') }]);
    const ig = await setMapping(w, 'V2', null, true);
    eq([ig.mapping_status, ig.match_source], ['ignored', 'manual']);
    const un = await setMapping(w, 'V2', null);
    eq([un.mapping_status, un.match_source], ['unmapped', null], 'เลิกไม่ซิงก์ = match_source ว่างเหมือนเดิม');
    await autoMatch(w);
    eq(await listingRow(w, 'V2'), { mapping_status: 'mapped', match_source: 'auto', sku: w.sku('002'), last_error: null });
    // รายการที่ยกเลิกจับคู่ไว้ → ไม่ซิงก์ → เลิกไม่ซิงก์ = กลับไปให้จับคู่อัตโนมัติได้อีก (ทางคืนสู่ระบบอัตโนมัติ)
    await setMapping(w, 'V2', null);
    await setMapping(w, 'V2', null, true);
    await setMapping(w, 'V2', null);
    await autoMatch(w);
    eq((await listingRow(w, 'V2')).mapping_status, 'mapped');
  });

  test('R2-C34 ฐานที่ยังไม่รัน fix-32 มีบัคจริง (ชุดทดสอบนี้จับได้): ยกเลิกจับคู่แล้วจับคู่อัตโนมัติจับคู่กลับ (รายการจริงและรายการแทนจาก CSV)', async () => {
    const ctx2 = await createDb({ upTo: BEFORE_FIX32 });
    try {
      const admin = await ctx2.makeUser({ name: 'แอดมินทดสอบ', role: 'admin' });
      const w = await world(ctx2, admin, ['001']);
      await fetchCatalog(w, [{ id: 'V1', sku: w.sku('001') }]);
      const r = await setMapping(w, 'V1', null);
      eq([r.mapping_status, r.match_source], ['unmapped', null]);
      await autoMatch(w);
      eq((await listingRow(w, 'V1')).mapping_status, 'mapped', 'แบบเดิม: จับคู่กลับเงียบๆ');
      // รายการแทนจาก CSV: ยกเลิกแล้วจับคู่อัตโนมัติจับคู่กลับ ; ดึงรายการจริงมา = รายการจริงจับคู่กับสินค้าที่เพิ่งยกเลิก
      const w2 = await world(ctx2, admin, ['XA']);
      await csvSkuOrder(w2, 'CSV-OLD-1', 'XA');
      const si = await standIn(w2, 'XA');
      await admin.rpc('set_listing_mapping', { p_listing_id: si.id, p_product_id: null, p_ignore: false });
      await autoMatch(w2);
      eq((await standIn(w2, 'XA')).mapping_status, 'mapped', 'แบบเดิม: รายการแทนก็จับคู่กลับ');
      await admin.rpc('set_listing_mapping', { p_listing_id: si.id, p_product_id: null, p_ignore: false });
      await fetchCatalog(w2, [{ id: 'REAL', sku: w2.sku('XA'), name: 'กระเป๋าสาน', variant: 'ครีม' }]);
      eq([await standIn(w2, 'XA'), (await listingRow(w2, 'REAL')).mapping_status], [null, 'mapped'],
        'แบบเดิม: รวมรายการแทนแล้วรายการจริงจับคู่กับสินค้าที่แอดมินเพิ่งยกเลิก');
    } finally {
      await ctx2.db.close();
    }
  });

  test('R2-C34 รายการแทนจาก CSV (sku:…) ที่ยกเลิกจับคู่ไว้: จับคู่อัตโนมัติไม่จับคู่กลับ ; ดึงรายการจริง SKU เดียวกัน = รวมเข้ารายการจริง + รายการจริงจำการยกเลิกต่อ', async (ctx, st) => {
    const w = await world(ctx, st.admin, ['XA', 'OK']);
    await csvSkuOrder(w, 'CSV-1', 'XA');
    const si = await standIn(w, 'XA');
    eq([si.mapping_status, si.match_source, si.product_id], ['mapped', 'auto', w.pid.XA], 'รายการแทนจับคู่อัตโนมัติด้วย SKU');
    eq(await stockOf(w, 'XA'), 9);
    const u = await st.admin.rpc('set_listing_mapping', { p_listing_id: si.id, p_product_id: null, p_ignore: false });
    eq([u.mapping_status, u.match_source], ['unmapped', 'manual'], 'จำว่าแอดมินยกเลิกเอง');
    eq((await autoMatch(w)).changed, 0, 'จับคู่อัตโนมัติไม่แตะรายการแทนที่ยกเลิกไว้');
    await csvSkuOrder(w, 'CSV-2', 'XA');
    eq([(await standIn(w, 'XA')).mapping_status, await stockOf(w, 'XA')], ['unmapped', 9], 'ออเดอร์ CSV ใหม่ไม่ตัดสินค้าที่ยกเลิกไป');
    // ดึงรายการจริงที่ SKU เดียวกันมา → รวมรายการแทนเข้ารายการจริง (เหมือนเดิม) แต่รายการจริงไม่จับคู่กลับไปที่ XA (เดิม: จับคู่)
    await fetchCatalog(w, [{ id: 'REAL', sku: w.sku('XA'), name: 'กระเป๋าสาน', variant: 'ครีม' }]);
    eq(await standIn(w, 'XA'), null, 'รายการแทนถูกรวมแล้ว (ไม่ค้างใน "ยังไม่จับคู่")');
    eq(await listingRow(w, 'REAL'), { mapping_status: 'unmapped', match_source: 'manual', sku: null, last_error: null }, 'รายการจริงจำการยกเลิกต่อ');
    const lines = await ctx.pg.all(`select ol.listing_id, ol.product_id, ol.qty_deducted from public.channel_order_lines as ol
                                      join public.channel_orders as o on o.id = ol.order_id where o.channel_id = $1 order by o.external_order_id`, [w.cid]);
    const realId = await listingId(w, 'REAL');
    eq(lines.map((l) => [l.listing_id === realId, l.product_id === w.pid.XA, l.qty_deducted]), [[true, true, 1], [true, false, 0]],
      'บรรทัดออเดอร์ย้ายไปรายการจริง ; บรรทัดที่ตัดสต๊อกไปแล้วยังถือสินค้าเดิม');
    const c = await counts(w);
    eq([c.unmapped, c.mapped, await stockOf(w, 'XA')], [1, 0, 9]);
    eq((await autoMatch(w)).changed, 0, 'จับคู่อัตโนมัติรอบถัดไปไม่แตะรายการจริง');
    // ออเดอร์ CSV ถัดไป (มีแต่ SKU) ใช้รายการจริง → ไม่ตัดสต๊อก XA ; แอดมินเลือกสินค้าเองได้
    await csvSkuOrder(w, 'CSV-3', 'XA');
    eq(await stockOf(w, 'XA'), 9);
    const m = await setMapping(w, 'REAL', 'OK');
    eq([m.mapping_status, m.match_source, m.product.sku, m.affected_order_ids.length], ['mapped', 'manual', w.sku('OK'), 2]);
  });

  test('R2-C34 รายการแทนที่ยกเลิกไว้ + รายการจริงจับคู่อัตโนมัติอยู่ก่อน = ไม่แตะทั้งคู่ ; รายการจริงที่แอดมินเลือกเอง = รวมโดยไม่เปลี่ยนการจับคู่ ; ออเดอร์มีรหัสจริงสร้างรายการจริง = ส่งต่อการยกเลิก', async (ctx, st) => {
    const w = await world(ctx, st.admin, ['XB', 'YB']);
    await csvSkuOrder(w, 'CSV-B1', 'XB');
    const si = await standIn(w, 'XB');
    await st.admin.rpc('set_listing_mapping', { p_listing_id: si.id, p_product_id: w.pid.YB, p_ignore: false }); // เลือกเอง (แบบเดิม: ไม่แตะ)
    await fetchCatalog(w, [{ id: 'RB', sku: w.sku('XB'), name: 'หมวกสาน' }]);
    eq((await listingRow(w, 'RB')).mapping_status, 'mapped', 'รายการจริงจับคู่อัตโนมัติ (เหมือนเดิม)');
    await st.admin.rpc('set_listing_mapping', { p_listing_id: si.id, p_product_id: null, p_ignore: false });
    eq((await autoMatch(w)).changed, 0);
    eq([(await standIn(w, 'XB')).mapping_status, await listingRow(w, 'RB')],
      ['unmapped', { mapping_status: 'mapped', match_source: 'auto', sku: w.sku('XB'), last_error: null }], 'ไม่แตะทั้งคู่');
    // แอดมินเลือกสินค้าให้รายการจริงเอง → รวมรายการแทนเข้า (บรรทัดย้าย) การจับคู่ของรายการจริงไม่เปลี่ยน
    await setMapping(w, 'RB', 'XB');
    await autoMatch(w);
    eq([await standIn(w, 'XB'), await listingRow(w, 'RB')],
      [null, { mapping_status: 'mapped', match_source: 'manual', sku: w.sku('XB'), last_error: null }]);
    // ออเดอร์ที่มีรหัสรายการจริง (สร้างรายการจริงใหม่ระหว่างรับออเดอร์) → รายการแทนที่ยกเลิกไว้รวมเข้า + ส่งต่อการยกเลิก
    const w2 = await world(ctx, st.admin, ['XC']);
    await csvSkuOrder(w2, 'CSV-C1', 'XC');
    await st.admin.rpc('set_listing_mapping', { p_listing_id: (await standIn(w2, 'XC')).id, p_product_id: null, p_ignore: false });
    await ctx.service.rpc('record_channel_order', {
      p_channel_id: w2.cid, p_source: 'webhook',
      p_order: { external_order_id: 'WH-C2', status: 'paid', currency: 'THB',
                 lines: [{ line_key: 'K0', sku_id: `${w2.tag}-RC`, item_id: `${w2.tag}-ITEM`, sku: w2.sku('XC'), qty: 1, unit_price: 100 }] },
    });
    eq([await standIn(w2, 'XC'), (await listingRow(w2, 'RC')).mapping_status, (await listingRow(w2, 'RC')).match_source, await stockOf(w2, 'XC')],
      [null, 'unmapped', 'manual', 9], 'ออเดอร์ใหม่ไม่ตัดสินค้าที่แอดมินยกเลิกไว้');
  });

  test('R2-D0 จับคู่ผิดแล้วแก้: เตือนออเดอร์ที่ตัดจากสินค้าเดิม (held_stock) — สต๊อกไม่ถูกย้ายให้เอง ไม่มีอะไรเปลี่ยนนอกจากการจับคู่', async (ctx, st) => {
    const w = await world(ctx, st.admin, ['BLUE', 'RED', 'GREEN'], { stock: { BLUE: 10, RED: 10, GREEN: 1 } });
    await fetchCatalog(w, [{ id: 'VR', sku: 'LINE-RED-M', name: 'เสื้อยืดคอกลม', variant: 'แดง · M' }]);
    await setMapping(w, 'VR', 'BLUE'); // จับคู่ผิด
    await order(w, 'O-1', 'paid', [['VR', 2]]);
    await order(w, 'O-2', 'paid', [['VR', 1]]);
    eq(await stockOf(w, 'BLUE'), 7, 'ตัดจากสินค้าที่จับคู่ผิด');
    const before = await snapshot(ctx);
    const m = await setMapping(w, 'VR', 'RED');
    eq(m.affected_order_ids, [], 'ไม่มีออเดอร์ที่ประมวลผลใหม่ได้ (ตัดสต๊อกไปแล้ว)');
    eq(m.held_stock.length, 1);
    const h = m.held_stock[0];
    eq([h.product_id, h.sku, h.held_qty, h.oversold_qty, h.order_count, h.order_refs], [w.pid.BLUE, w.sku('BLUE'), 3, 0, 2, ['O-1', 'O-2']]);
    ok(typeof h.label === 'string' && h.label.includes(`เสื้อทดสอบ ${w.tag}`), `ชื่อสินค้าเดิม: ${h.label}`);
    eq([await stockOf(w, 'BLUE'), await stockOf(w, 'RED')], [7, 10], 'ไม่ย้ายสต๊อกให้เอง');
    const after = await snapshot(ctx);
    eq([after.lines, after.orders, after.products, after.moves], [before.lines, before.orders, before.products, before.moves],
      'ออเดอร์/บรรทัด/สต๊อก/ประวัติสต๊อกไม่เปลี่ยน');
    const log = await ctx.pg.one(`select detail from public.integration_sync_log where channel_id = $1 order by id desc limit 1`, [w.cid]);
    eq(log.detail.held_elsewhere_qty, 3, 'บันทึกการซิงก์จำจำนวนชิ้นที่ยังตัดจากสินค้าเดิม');
    // ผลตรวจซ้ำ: กดเลือกสินค้าเดิมซ้ำ (RED → RED) = ไม่ได้เปลี่ยนสินค้า → ไม่เตือนซ้ำ (คืนค่าเหมือนฐานเดิม) และไม่มีบันทึก held
    const same = await setMapping(w, 'VR', 'RED');
    ok(!('held_stock' in same), 'เลือกสินค้าเดิมซ้ำ = ไม่มีคีย์ held_stock');
    eq([same.mapping_status, same.product.sku, same.affected_order_ids], ['mapped', w.sku('RED'), []]);
    const log2 = await ctx.pg.one(`select detail from public.integration_sync_log where channel_id = $1 order by id desc limit 1`, [w.cid]);
    ok(!('held_elsewhere_qty' in log2.detail), 'บันทึกการซิงก์ไม่มีจำนวนที่ถือไว้');
    eq([await stockOf(w, 'BLUE'), await stockOf(w, 'RED')], [7, 10]);
    // จับคู่ซ้ำกับสินค้าเดิม (BLUE) = บรรทัดถือสินค้าเดียวกัน → ไม่เตือน
    await setMapping(w, 'VR', null);
    const back = await setMapping(w, 'VR', 'BLUE');
    ok(!('held_stock' in back), 'สินค้าเดียวกับที่ตัดไป = ไม่มีคีย์ held_stock');
  });

  test('R2-D0 ตัดได้บางส่วน (ขายเกิน) → held_stock บอกชิ้นค้างส่งด้วย ; ขายเกินทั้งบรรทัด (ยังไม่ได้ตัด) = ประมวลผลใหม่ได้ ไม่อยู่ในคำเตือน', async (ctx, st) => {
    const w = await world(ctx, st.admin, ['BLUE', 'RED', 'RED2', 'ZERO'], { stock: { BLUE: 1, RED: 10, RED2: 10, ZERO: 0 } });
    await fetchCatalog(w, [{ id: 'VP', sku: 'LINE-P' }, { id: 'VZ', sku: 'LINE-Z' }]);
    await setMapping(w, 'VP', 'BLUE');
    await setMapping(w, 'VZ', 'ZERO');
    await order(w, 'O-P', 'paid', [['VP', 2]]);
    await order(w, 'O-Z', 'paid', [['VZ', 2]]);
    const mp = await setMapping(w, 'VP', 'RED');
    eq(mp.held_stock.map((h) => [h.sku, h.held_qty, h.oversold_qty, h.order_refs]), [[w.sku('BLUE'), 1, 1, ['O-P']]]);
    eq(mp.affected_order_ids, []);
    const mz = await setMapping(w, 'VZ', 'RED2');
    ok(!('held_stock' in mz), 'บรรทัดที่ยังไม่ได้ตัดสต๊อก ไม่อยู่ในคำเตือน');
    eq(mz.affected_order_ids.length, 1, 'แต่ประมวลผลใหม่ได้เหมือนเดิม');
    await st.admin.rpc('resolve_channel_order', { p_order_id: mz.affected_order_ids[0], p_action: 'reprocess' });
    eq([await stockOf(w, 'RED2'), await stockOf(w, 'ZERO'), await stockOf(w, 'RED')], [8, 0, 10], 'ประมวลผลใหม่ตัดสินค้าใหม่ (แบบเดิม)');
  });

  test('R2-C32 ข้อความ "จับคู่กับรายการอื่นอยู่แล้ว" บอกชื่อ · ตัวเลือก (SKU) ของรายการนั้น (SKU เหมือนกันก็แยกได้)', async (ctx, st) => {
    const w = await world(ctx, st.admin, ['GREEN-M']);
    await fetchCatalog(w, [
      { id: 'V2', sku: w.sku('GREEN-M'), name: 'เสื้อเชิ้ตลายทาง', variant: 'เขียว · M' },
      { id: 'V3', sku: w.sku('GREEN-M'), name: 'เสื้อเชิ้ตลายทาง (โปรโมชัน)', variant: 'เขียว · M' },
    ]);
    eq([(await listingRow(w, 'V2')).mapping_status, (await listingRow(w, 'V3')).mapping_status], ['conflict', 'conflict']);
    await setMapping(w, 'V2', 'GREEN-M');
    await expectErr(() => setMapping(w, 'V3', 'GREEN-M'),
      `จับคู่กับรายการ "เสื้อเชิ้ตลายทาง · เขียว · M (SKU ${w.sku('GREEN-M')})" ของช่องทางนี้อยู่แล้ว — ยกเลิกการจับคู่รายการนั้นก่อน`);
    // รายการที่ไม่มีชื่อ = ใช้ SKU แบบเดิม
    const w2 = await world(ctx, st.admin, ['X']);
    await fetchCatalog(w2, [{ id: 'A', sku: 'PLAT-A', name: null }, { id: 'B', sku: 'PLAT-B', name: null }]);
    await ctx.pg.query(`update public.channel_listings set external_name = null where channel_id = $1`, [w2.cid]);
    await setMapping(w2, 'A', 'X');
    await expectErr(() => setMapping(w2, 'B', 'X'), 'จับคู่กับรายการ "PLAT-A" ของช่องทางนี้อยู่แล้ว');
  });

  test('R2-L19 ตัวกรอง "ส่งไม่สำเร็จ" = ตัวเลขบนปุ่ม (เฉพาะที่จับคู่แล้ว) ; ยกเลิกจับคู่แล้วล้างข้อความเก่า ; หายจากแพลตฟอร์ม = ไม่ขึ้น', async (ctx, st) => {
    const w = await world(ctx, st.admin, ['A', 'B']);
    await fetchCatalog(w, [{ id: 'VA', sku: w.sku('A') }, { id: 'VB', sku: w.sku('B') }]);
    await ctx.pg.query(`update public.channel_listings set last_error = 'ส่งไม่สำเร็จ (ทดสอบ)', last_error_at = now() where channel_id = $1`, [w.cid]);
    eq([(await counts(w)).push_errors, (await listPage(w, 'errors')).total], [2, 2]);
    const u = await setMapping(w, 'VA', null);
    eq([u.last_error, u.last_error_at], [null, null], 'ยกเลิกจับคู่แล้วล้างข้อความเก่า (เหมือนตอนตั้งไม่ซิงก์)');
    // รายการหายจากแพลตฟอร์ม (ข้อความเก่ายังอยู่ในฐานข้อมูล — ไม่ลบ) → ไม่ขึ้นในตัวกรอง
    await ctx.pg.query(`update public.channel_listings set mapping_status = 'gone', product_id = null, match_source = null
                         where channel_id = $1 and external_sku_id = $2`, [w.cid, `${w.tag}-VB`]);
    eq([(await counts(w)).push_errors, (await listPage(w, 'errors')).total], [0, 0], 'ตัวเลขกับรายการตรงกัน (เดิม: 0 กับ 1)');
    eq((await listingRow(w, 'VB')).last_error, 'ส่งไม่สำเร็จ (ทดสอบ)', 'ไม่ได้ลบข้อความเก่าของแถวเดิม');
    // กลับมาจับคู่แล้วส่งไม่สำเร็จอีก → ขึ้นทั้งตัวเลขและตัวกรอง
    await setMapping(w, 'VA', 'A');
    await ctx.pg.query(`update public.channel_listings set last_error = 'ส่งไม่สำเร็จ (ทดสอบ 2)', last_error_at = now()
                         where channel_id = $1 and external_sku_id = $2`, [w.cid, `${w.tag}-VA`]);
    const pg = await listPage(w, 'errors');
    eq([(await counts(w)).push_errors, pg.total, pg.rows.map((r) => r.external_sku_id)], [1, 1, [`${w.tag}-VA`]]);
  });

  test('R2-L20 "ออเดอร์วันนี้" นับตามวันที่สั่งบนแพลตฟอร์ม: นำเข้า CSV ออเดอร์เดือนก่อน = 0 ; สั่งวันนี้ = นับ ; ไม่มีวันที่สั่ง = เวลาที่บันทึก', async (ctx, st) => {
    const w = await world(ctx, st.admin, ['A'], { platform: 'shopee' });
    const { now, old, future } = await ctx.pg.one(`select now() as now, now() - interval '40 days' as old, now() + interval '3 days' as future`);
    const csv = (ext, created) => ctx.service.rpc('record_channel_order', {
      p_channel_id: w.cid, p_source: 'csv',
      p_order: { external_order_id: ext, status: 'completed', created_at: created, currency: 'THB', raw: { source: 'csv' },
                 lines: [{ sku: w.sku('A'), qty: 1 }] },
    });
    for (let i = 1; i <= 5; i++) await csv(`OLD-${i}`, new Date(old).toISOString());
    eq([(await counts(w)).orders_total, (await counts(w)).orders_today], [5, 0], 'ออเดอร์เก่าที่นำเข้าวันนี้ไม่นับเป็นของวันนี้ (เดิม 5)');
    await csv('NOW-1', new Date(now).toISOString());
    await csv('NODATE-1', null);
    await csv('FUTURE-1', new Date(future).toISOString());
    eq((await counts(w)).orders_today, 2, 'สั่งวันนี้ 1 + ไม่มีวันที่สั่ง (ใช้เวลาที่บันทึก) 1 ; วันที่ในอนาคตไม่นับ');
    // หน้ารวมช่องทางใช้ตัวนับเดียวกัน
    const all = await st.admin.rpc('list_integration_channels');
    eq(all.find((c) => c.id === w.cid).counts.orders_today, 2);
  });

  test('R2-L18 รายการ "SKU ซ้ำ" บอกสาเหตุ: SKU ซ้ำบนแพลตฟอร์ม / สินค้าจับคู่กับรายการอื่นแล้ว / SKU ตรงสินค้าในแอปหลายตัว / รายการจาก CSV ซ้อน', async (ctx, st) => {
    // ก) SKU ซ้ำกันบนแพลตฟอร์ม — สินค้าในแอปมีตัวเดียว
    const a = await world(ctx, st.admin, ['GREEN-M']);
    await fetchCatalog(a, [
      { id: 'V2', sku: a.sku('GREEN-M'), name: 'เสื้อเชิ้ต', variant: 'เขียว M' },
      { id: 'V3', sku: a.sku('GREEN-M'), name: 'เสื้อเชิ้ต ล็อตใหม่', variant: 'เขียว M' },
    ]);
    const pa = await listPage(a, 'conflict');
    eq(pa.rows.map((r) => [r.external_sku_id, r.conflict_reason]).sort(),
      [[`${a.tag}-V2`, 'platform_dup'], [`${a.tag}-V3`, 'platform_dup']]);
    eq(pa.rows.find((r) => r.external_sku_id === `${a.tag}-V2`).conflict_other, `เสื้อเชิ้ต ล็อตใหม่ · เขียว M (SKU ${a.sku('GREEN-M')})`);
    // ข) สินค้าในแอปที่ SKU ตรงกัน จับคู่กับรายการอื่นอยู่แล้ว (เลือกเองไว้)
    const b = await world(ctx, st.admin, ['TK']);
    await fetchCatalog(b, [{ id: 'OTHER', sku: 'PLAT-OTHER', name: 'กางเกงยีนส์', variant: '30' }]);
    await setMapping(b, 'OTHER', 'TK');
    await fetchCatalog(b, [{ id: 'OTHER', sku: 'PLAT-OTHER', name: 'กางเกงยีนส์', variant: '30' }, { id: 'V9', sku: b.sku('TK') }]);
    const r9 = (await listPage(b, 'conflict')).rows;
    const others = (await listPage(b, 'all')).rows.filter((r) => r.mapping_status !== 'conflict'); // รายการที่จับคู่แล้ว (OTHER)
    eq(r9.map((r) => [r.external_sku_id, r.conflict_reason, r.conflict_other]), [[`${b.tag}-V9`, 'product_taken', 'กางเกงยีนส์ · 30 (SKU PLAT-OTHER)']]);
    // ค) SKU ตรงสินค้าในแอปมากกว่า 1 ตัว (ตัวพิมพ์เล็ก-ใหญ่ต่างกัน)
    const c = await world(ctx, st.admin, ['MP']);
    await ctx.pg.query(`insert into public.products (name, sku, size, sell_price, cost_price, stock_qty, group_id)
                        select name, lower(sku), 'XL', 100, 40, 1, group_id from public.products where id = $1`, [c.pid.MP]);
    await fetchCatalog(c, [{ id: 'VM', sku: c.sku('MP') }]);
    eq((await listPage(c, 'conflict')).rows.map((r) => [r.conflict_reason, r.conflict_other]), [['multi_product', null]]);
    // ง) สถานะเก่า (สาเหตุหายไปแล้ว) = ว่าง → หน้าจอบอกให้กดจับคู่อัตโนมัติตรวจใหม่
    await ctx.pg.query(`update public.channel_listings set mapping_status = 'conflict', product_id = null, match_source = null
                         where channel_id = $1 and external_sku_id = $2`, [b.cid, `${b.tag}-OTHER`]);
    const stale = (await listPage(b, 'conflict')).rows.find((r) => r.external_sku_id === `${b.tag}-OTHER`);
    eq([stale.conflict_reason, stale.conflict_other], [null, null]);
    // รายการสถานะอื่น: ไม่มีคีย์ใหม่ (ค่าที่คืนเหมือนเดิมทุกคีย์)
    eq(others.map((r) => r.mapping_status), ['mapped'], 'มีรายการสถานะอื่นให้ตรวจ');
    ok(others.every((r) => !('conflict_reason' in r) && !('conflict_other' in r)), 'รายการที่ไม่ขัดแย้งไม่มีคีย์ conflict_*');
  });

  test('R2-L18 รายการจากไฟล์ CSV ซ้อนกับรายการจริงที่ตั้ง "ไม่ซิงก์" ไว้ → stand_in', async (ctx, st) => {
    const w = await world(ctx, st.admin, ['S1']);
    await fetchCatalog(w, [{ id: 'REAL', sku: w.sku('S1'), name: 'หมวกบักเก็ต', variant: 'ดำ' }]);
    await setMapping(w, 'REAL', null, true);
    // สภาพข้อมูลแบบนี้แทบไม่เกิดทางปกติ (รายการแทนถูกรวมเข้ารายการจริงตอนดึงรายการ) — สร้างตรงๆ เพื่อตรวจข้อความสาเหตุ
    await ctx.pg.query(`insert into public.channel_listings (channel_id, external_item_id, external_sku_id, external_sku, mapping_status)
                        values ($1, $2, $2, $3, 'conflict')`, [w.cid, `sku:${w.sku('S1').toLowerCase()}`, w.sku('S1')]);
    const rows = (await listPage(w, 'all')).rows;
    const si = rows.find((r) => r.external_sku_id.startsWith('sku:'));
    ok(si, 'มีรายการแทนจาก CSV');
    eq([si.mapping_status, si.conflict_reason, si.conflict_other], ['conflict', 'stand_in', `หมวกบักเก็ต · ดำ (SKU ${w.sku('S1')})`]);
  });

  test('ค่าที่คืนเหมือนฐานเดิมทุกคีย์เมื่อไม่มีเรื่องต้องเตือน (จับคู่/ไม่ซิงก์/รายการ) — หน้าจอเดิมและชุดทดสอบ fix-08 ไม่กระทบ', async (ctx, st) => {
    const ctx2 = await createDb({ upTo: BEFORE_FIX32 });
    try {
      const admin2 = await ctx2.makeUser({ name: 'แอดมินทดสอบ', role: 'admin' });
      const keysOf = async (c, adm) => {
        const w = await world(c, adm, ['K1', 'K2']);
        await fetchCatalog(w, [{ id: 'VK', sku: 'PLAT-K' }]);
        const m = await setMapping(w, 'VK', 'K1');
        const ig = await setMapping(w, 'VK', null, true);
        const pg = await listPage(w, 'all');
        const ch = await adm.rpc('get_integration_channel', { p_channel_id: w.cid });
        return [Object.keys(m).sort(), Object.keys(ig).sort(), Object.keys(pg.rows[0]).sort(), Object.keys(ch.counts).sort()];
      };
      eq(await keysOf(ctx, st.admin), await keysOf(ctx2, admin2));
    } finally {
      await ctx2.db.close();
    }
  });

  test('รัน fix-32 ซ้ำ 2 รอบ: ข้อมูลทุกแถวไม่เปลี่ยน + ตารางตรวจผลยัง "ถูกต้อง" + กติกาใหม่ยังทำงาน', async (ctx, st) => {
    const w = await world(ctx, st.admin, ['R1']);
    await fetchCatalog(w, [{ id: 'VR1', sku: w.sku('R1') }]);
    await order(w, 'O-RR', 'paid', [['VR1', 1]]);
    await setMapping(w, 'VR1', null);
    const before = await snapshot(ctx);
    await loadSqlFile(ctx, FIX32);
    const res = await loadSqlFile(ctx, FIX32);
    ok(allOk(checkRows(res)), `ตารางตรวจผลหลังรันซ้ำ: ${JSON.stringify(checkRows(res))}`);
    eq(await snapshot(ctx), before, 'ข้อมูลไม่เปลี่ยน');
    eq((await autoMatch(w)).changed, 0, 'ยังจำการยกเลิกจับคู่');
  });

  test('ยังไม่ได้รัน fix-03 → fix-32 หยุดทันทีพร้อมข้อความไทย และไม่สร้าง/แก้ฟังก์ชันใด', async () => {
    const ctx2 = await createDb({ upTo: 'supabase-fix-02.sql' });
    try {
      await expectErr(() => loadSqlFile(ctx2, FIX32), 'ต้องรัน supabase-fix-02.sql และ supabase-fix-03-integrations.sql ให้เสร็จก่อน');
      const r = await ctx2.pg.one(`select to_regprocedure('public.set_listing_mapping(uuid, uuid, boolean)') is null as nofn,
                                          (select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace
                                             and prosrc like '%fix-32%') as fn`);
      eq(r, { nofn: true, fn: 0 });
    } finally {
      await ctx2.db.close();
    }
  });

  test('รันต่อจาก fix-03 ได้ทันที ; รัน fix-03 ซ้ำภายหลัง → ตารางตรวจผลแถว 1–5 ขึ้น "ยังเป็นแบบเดิม" ; รัน fix-32 ซ้ำ → กลับมา "ถูกต้อง"', async () => {
    // fix-03 รันซ้ำได้เฉพาะก่อน fix-04 (หลังจากนั้นไฟล์นั้นหยุดเอง) — จำลองบนฐานที่รันถึง fix-03
    const ctx2 = await createDb({ upTo: 'supabase-fix-03-integrations.sql' });
    try {
      ok(allOk(checkRows(await loadSqlFile(ctx2, FIX32))), 'รันต่อจาก fix-03 ได้');
      await loadSqlFile(ctx2, 'supabase-fix-03-integrations.sql');
      const res = await ctx2.db.exec(await selfCheckSql());
      const rows = checkRows(res);
      eq(rows.filter(([n]) => n <= 5).map(([, v]) => String(v).startsWith('ยังเป็นแบบเดิม')), [true, true, true, true, true], JSON.stringify(rows));
      const again = await loadSqlFile(ctx2, FIX32);
      ok(allOk(checkRows(again)), JSON.stringify(checkRows(again)));
    } finally {
      await ctx2.db.close();
    }
  });
}
