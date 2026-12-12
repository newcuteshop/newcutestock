// supabase-fix-22 (11/12/2569): NEWCUTE สต๊อก/สินค้า — บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
//   R1-C1 เอาไซส์ที่ไม่เคยเคลื่อนไหวออก / ลบทั้งสินค้า ระหว่างที่ไซส์นั้นอยู่ในรอบตรวจนับที่ยังเปิด
//         → บรรทัดที่นับไว้ต้องไม่หายเงียบๆ (เดิมแถวสินค้าถูกลบ แล้ว FK on delete cascade ลบบรรทัดนับตาม)
//   R1-C2 move_stock: ไซส์ที่เลิกใช้ (is_archived) รับ-จ่าย/ปรับยอดไม่ได้ ; สินค้าที่แค่ปิดขายยังทำได้ (R1-C0 ฝั่งฐานข้อมูล)
//   + ตารางตรวจผลท้ายไฟล์ "ถูกต้อง" ทุกแถว · รันซ้ำได้ ข้อมูลไม่เปลี่ยน · ยังไม่รัน fix-08 = หยุดพร้อมข้อความไทย
//   + ฐานที่ยังไม่รัน fix-22 ต้องเห็นบัคจริง (ยืนยันว่าชุดทดสอบจับได้)
// ข้อมูลสมมติทั้งหมด (ชื่อสินค้า/ผู้ใช้ไม่ใช่ของจริง)
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid, REPO } from '../run.mjs';

const FIX22 = 'supabase-fix-22-stock.sql';
const BEFORE_FIX22 = 'supabase-fix-20-seating-merge-tables.sql';
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
// ตารางตรวจผลท้ายไฟล์ (หลัง commit;) — รันแยกได้ อ่านอย่างเดียว
const selfCheckSql = async () => (await readFile(path.join(REPO, FIX22), 'utf8')).replace(/\r\n/g, '\n').split('\ncommit;\n')[1];

async function makeUsers(ctx) {
  return {
    mgr: await ctx.makeUser({ name: 'ผู้จัดการทดสอบ', perms: { products: true, stock: true } }),
    stock: await ctx.makeUser({ name: 'พนักงานสต๊อกทดสอบ', perms: { stock: true } }),
  };
}

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
}

let seq = 0;
// แบบสินค้ามีไซส์ผ่าน RPC จริง — sizes = [['M', 5], ['XL', 0]] (ไซส์, ยอดยกมา)
async function makeGroup(u, sizes) {
  seq += 1;
  const tag = `TS${seq}${uuid().slice(0, 4)}`.toUpperCase();
  return u.mgr.rpc('save_product_group', {
    p_group: { client_id: uuid(), name: `เสื้อทดสอบ ${tag}`, has_sizes: true, is_active: true },
    p_variants: sizes.map(([size, open]) => ({ size, sku: `${tag}-${size}`, sell_price: 100, cost_price: 40, opening_qty: open })),
  });
}
const vid = (g, size) => {
  const v = g.variants.find((x) => x.size === size) ?? g.archived_variants.find((x) => x.size === size);
  if (!v) throw new Error(`ไม่พบไซส์ ${size}`);
  return v.id;
};
const reload = (u, g) => u.mgr.rpc('get_product_group', { p_group_id: g.id });
// บันทึกแบบเดิม ส่งเฉพาะไซส์ที่ระบุ (ไซส์ปัจจุบัน + ไซส์ที่เลิกใช้ที่ระบุ = นำกลับมาใช้)
function saveSizes(u, g, sizes) {
  const all = [...g.variants, ...g.archived_variants].filter((v) => sizes.includes(v.size));
  return u.mgr.rpc('save_product_group', {
    p_group: { id: g.id, updated_at: g.updated_at, name: g.name, has_sizes: true, is_active: g.is_active },
    p_variants: all.map((v) => ({ id: v.id, size: v.size, sku: v.sku, sell_price: v.sell_price, cost_price: v.cost_price, is_active: true })),
  });
}
const openCount = (u, name) => u.stock.rpc('create_stock_count', { p_client_id: uuid(), p_name: name });
const setCount = (u, countId, pid, qty) => u.stock.rpc('set_stock_count_item', { p_count_id: countId, p_product_id: pid, p_qty: qty, p_mode: 'set' });
const lines = async (u, countId) => (await u.stock.rpc('get_stock_count', { p_count_id: countId })).items
  .map((i) => [i.sku.replace(/^.*-/, ''), i.counted_qty, i.is_archived]);
const productRow = (ctx, id) => ctx.pg.one(`select is_active, is_archived, stock_qty from public.products where id = $1`, [id]);
const exists = async (ctx, id) => (await ctx.pg.one(`select count(*)::int as n from public.products where id = $1`, [id])).n === 1;

// สถานะทุกตารางที่เกี่ยวกับสินค้า/สต๊อก (ใช้เทียบก่อน-หลังรันไฟล์ซ้ำ)
async function snapshot(ctx) {
  const q = async (sql) => JSON.stringify((await ctx.pg.all(sql)));
  return {
    products: await q(`select id, group_id, sku, size, stock_qty, is_active, is_archived, updated_at from public.products order by id`),
    groups: await q(`select id, name, is_active, updated_at from public.product_groups order by id`),
    moves: await q(`select id, product_id, type, qty, qty_before, qty_after from public.stock_movements order by id`),
    counts: await q(`select id, status, updated_at from public.stock_counts order by id`),
    lines: await q(`select count_id, product_id, counted_qty, system_qty_at_count, updated_at from public.stock_count_items order by count_id, product_id`),
  };
}

export function register(test) {
  test('ตารางตรวจผลท้าย fix-22 ขึ้น "ถูกต้อง" ทุกแถว', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX22]);
    eq(rows.map(([n]) => n), [1, 2, 3, 4, 5], 'ครบ 5 แถว');
    ok(rows.every(([, v]) => v === 'ถูกต้อง'), `ตารางตรวจผล: ${JSON.stringify(rows)}`);
  });

  test('R1-C1 เอาไซส์ที่นับไว้ในรอบที่ยังเปิดออก = เก็บเป็นไซส์ที่เลิกใช้ บรรทัดนับอยู่ครบ + ปรับยอดถูกกันจนกว่าจะจัดการ', async (ctx, st) => {
    const { u } = st;
    const g = await makeGroup(u, [['M', 5], ['XL', 0], ['S', 0]]);
    const xl = vid(g, 'XL');
    const s = vid(g, 'S');
    eq(g.variants.find((v) => v.size === 'XL').has_history, false, 'ก่อนนับ: XL ไม่มีประวัติ (เอาออก = ลบ)');
    const c = await openCount(u, 'นับกลางเดือนทดสอบ');
    await setCount(u, c.id, vid(g, 'M'), 5);
    await setCount(u, c.id, xl, 3);
    const g1 = await reload(u, g);
    eq(g1.variants.find((v) => v.size === 'XL').has_history, true, 'ฟอร์มบอกว่าจะเก็บเป็นไซส์ที่เลิกใช้');
    eq(g1.variants.find((v) => v.size === 'S').has_history, false, 'S ไม่ได้นับ = ยังลบได้');

    const g2 = await saveSizes(u, g1, ['M']);
    eq(g2.variants.map((v) => v.size), ['M']);
    eq(g2.archived_variants.map((v) => [v.size, v.is_active]), [['XL', false]], 'XL เก็บเป็นไซส์ที่เลิกใช้');
    eq(await productRow(ctx, xl), { is_active: false, is_archived: true, stock_qty: 0 });
    eq(await exists(ctx, s), false, 'S ไม่ได้อยู่ในรอบนับ = ลบทิ้งเหมือนเดิม');
    eq(await lines(u, c.id), [['M', 5, false], ['XL', 3, true]], 'บรรทัดที่นับ 3 ชิ้นยังอยู่ (ติดธงไซส์ที่เลิกใช้)');

    // ปรับยอดถูกกัน (ไม่งั้นของ 3 ชิ้นที่นับเจอจะหายไปเงียบๆ) → ผู้นับเห็นเหตุผลชัดเจน
    await expectErr(() => u.stock.rpc('apply_stock_count', { p_count_id: c.id }), 'ถูกเอาไซส์ออกจากสินค้าระหว่างนับ');
    // ทางแก้ 1: นำไซส์กลับมาใช้ (ข้อมูลเดิม/บรรทัดนับเดิมอยู่ครบ) แล้วปรับยอด → XL ได้ 3 ชิ้นจริง
    const g3 = await saveSizes(u, g2, ['M', 'XL']);
    eq(g3.variants.map((v) => v.size), ['M', 'XL'], 'นำกลับมาใช้ได้');
    const applied = await u.stock.rpc('apply_stock_count', { p_count_id: c.id });
    eq(applied.status, 'applied');
    eq((await productRow(ctx, xl)).stock_qty, 3, 'ของที่นับเจอถูกบันทึกเข้าสต๊อก');
  });

  test('R1-C1 บรรทัดของไซส์ที่เลิกใช้ลบออกจากรอบนับได้ แล้วปรับยอดผ่าน ; รอบที่ยกเลิกแล้วไม่กันการลบไซส์', async (ctx, st) => {
    const { u } = st;
    const g = await makeGroup(u, [['M', 2], ['L', 0], ['XL', 0]]);
    const l = vid(g, 'L');
    const xl = vid(g, 'XL');
    const c = await openCount(u, 'รอบลบบรรทัดทดสอบ');
    await setCount(u, c.id, vid(g, 'M'), 2);
    await setCount(u, c.id, l, 1);
    const g1 = await saveSizes(u, await reload(u, g), ['M', 'XL']);
    eq(g1.archived_variants.map((v) => v.size), ['L']);
    await expectErr(() => u.stock.rpc('apply_stock_count', { p_count_id: c.id }), 'ถูกเอาไซส์ออกจากสินค้าระหว่างนับ');
    await setCount(u, c.id, l, null);
    eq(await lines(u, c.id), [['M', 2, false]], 'ลบบรรทัดของไซส์ที่เลิกใช้ได้เสมอ');
    const applied = await u.stock.rpc('apply_stock_count', { p_count_id: c.id });
    eq(applied.status, 'applied');

    // รอบที่ยกเลิกแล้ว = ไม่ใช่ "ยังเปิดอยู่" → ไซส์ที่ไม่เคยเคลื่อนไหวยังลบทิ้งได้ตามเดิม
    const c2 = await openCount(u, 'รอบยกเลิกทดสอบ');
    await setCount(u, c2.id, xl, 4);
    await u.stock.rpc('cancel_stock_count', { p_count_id: c2.id });
    const g2 = await reload(u, g);
    eq(g2.variants.find((v) => v.size === 'XL').has_history, false, 'รอบที่ยกเลิกไม่นับเป็นประวัติ');
    await saveSizes(u, g2, ['M']);
    eq(await exists(ctx, xl), false, 'XL ลบทิ้งได้');
  });

  test('R1-C1 ลบทั้งสินค้าไม่ได้ระหว่างมีไซส์อยู่ในรอบตรวจนับที่ยังเปิด (บอกชื่อรอบ) — เอาบรรทัดออกแล้วลบได้', async (ctx, st) => {
    const { u } = st;
    const g = await makeGroup(u, [['M', 0], ['L', 0]]);
    const c = await openCount(u, 'รอบลบสินค้าทดสอบ');
    await setCount(u, c.id, vid(g, 'L'), 2);
    await expectErr(() => u.mgr.rpc('delete_product_group', { p_group_id: g.id }),
      'สินค้านี้อยู่ในรอบตรวจนับ "รอบลบสินค้าทดสอบ" ที่ยังเปิดอยู่');
    eq((await ctx.pg.one(`select count(*)::int as n from public.products where group_id = $1`, [g.id])).n, 2, 'สินค้ายังอยู่ครบ');
    eq(await lines(u, c.id), [['L', 2, false]], 'บรรทัดที่นับยังอยู่');
    await setCount(u, c.id, vid(g, 'L'), null);
    const d = await u.mgr.rpc('delete_product_group', { p_group_id: g.id });
    eq(d.deleted, true, 'เอาบรรทัดออกแล้วลบได้');

    // ยังมีสต๊อก → ข้อความเดิม (ตรวจก่อนเรื่องรอบนับ)
    const g2 = await makeGroup(u, [['M', 1]]);
    const c2 = await openCount(u, 'รอบสต๊อกค้างทดสอบ');
    await setCount(u, c2.id, vid(g2, 'M'), 1);
    await expectErr(() => u.mgr.rpc('delete_product_group', { p_group_id: g2.id }), 'สินค้านี้ยังมีสต๊อกเหลืออยู่');
  });

  test('R1-C1 ข้อความบอกเหตุผลตรงความจริง: เปลี่ยนเป็นแบบมีไซส์ตอนรายการเดิมอยู่ในรอบนับ = บอกชื่อรอบ ; เคยรับ-จ่าย = ข้อความเดิม ; เพิ่มไซส์ซ้ำไซส์ที่เลิกใช้ = บอกทั้งสองเหตุผล', async (ctx, st) => {
    const { u } = st;
    // สินค้าไม่มีไซส์ ผ่าน RPC จริง (ยอดยกมา 0 = ไม่เคยรับ-จ่าย)
    const makeNoSize = async (label, opening) => {
      seq += 1;
      const tag = `NS${seq}${uuid().slice(0, 4)}`.toUpperCase();
      return u.mgr.rpc('save_product_group', {
        p_group: { client_id: uuid(), name: `${label} ${tag}`, has_sizes: false, is_active: true },
        p_variants: [{ sku: `${tag}-ONE`, sell_price: 100, cost_price: 40, opening_qty: opening }],
      });
    };
    const toSized = (g, variants) => u.mgr.rpc('save_product_group', {
      p_group: { id: g.id, updated_at: g.updated_at, name: g.name, has_sizes: true, is_active: true },
      p_variants: variants.map((v) => ({ sell_price: 100, cost_price: 40, is_active: true, ...v })),
    });

    // 1) ไม่เคยขาย/รับ-จ่าย แต่นับไว้ 2 ชิ้นในรอบที่ยังเปิด → บอกชื่อรอบ (เดิมบอกว่า "เคยขายหรือรับ-จ่ายสต๊อกแล้ว" ซึ่งไม่จริง)
    const g = await makeNoSize('กระเป๋าทดสอบ', 0);
    const old = g.variants[0];
    eq([old.size, old.has_history], [null, false], 'ยังไม่มีประวัติ');
    const c = await openCount(u, 'รอบนับกระเป๋าทดสอบ');
    await setCount(u, c.id, old.id, 2);
    const g1 = await reload(u, g);
    eq(g1.variants[0].has_history, true, 'อยู่ในรอบนับที่ยังเปิด = มีประวัติ');
    const tag = old.sku.replace(/-ONE$/, '');
    let msg = '';
    try {
      await toSized(g1, [{ size: 'S', sku: `${tag}-S` }, { size: 'M', sku: `${tag}-M` }]);
    } catch (e) {
      msg = String(e.message);
    }
    ok(msg.includes(`สินค้าเดิม (SKU "${old.sku}") อยู่ในรอบตรวจนับ "รอบนับกระเป๋าทดสอบ" ที่ยังเปิดอยู่ ลบไม่ได้ — ตอนเปลี่ยนเป็นแบบมีไซส์ ให้กำหนดไซส์ให้รายการเดิมด้วย`), msg);
    ok(!msg.includes('เคยขายหรือรับ-จ่าย'), `ไม่บอกเหตุผลที่ไม่จริง: ${msg}`);
    ok(await exists(ctx, old.id), 'รายการเดิมยังอยู่');
    eq(await lines(u, c.id), [['ONE', 2, false]], 'บรรทัดที่นับยังอยู่');
    // ทำตามข้อความ: กำหนดไซส์ให้รายการเดิม → บันทึกผ่าน บรรทัดนับเดิมอยู่ครบ
    const g2 = await toSized(g1, [{ id: old.id, size: 'S', sku: old.sku }, { size: 'M', sku: `${tag}-M` }]);
    eq(g2.variants.map((v) => v.size), ['S', 'M']);
    eq(g2.variants.find((v) => v.size === 'S').id, old.id, 'SKU เดิมได้ไซส์ S');
    eq(await lines(u, c.id), [['ONE', 2, false]], 'บรรทัดที่นับยังอยู่หลังกำหนดไซส์');

    // 2) เคยรับ-จ่ายจริง (และอยู่ในรอบนับด้วย) → ข้อความเดิม (เป็นความจริง)
    const h = await makeNoSize('ร่มทดสอบ', 0);
    const hv = h.variants[0];
    await u.stock.rpc('move_stock', { p_product_id: hv.id, p_type: 'in', p_qty: 1 });
    await u.stock.rpc('move_stock', { p_product_id: hv.id, p_type: 'out', p_qty: 1 });
    await setCount(u, c.id, hv.id, 0);
    const htag = hv.sku.replace(/-ONE$/, '');
    await expectErr(() => toSized(h, [{ size: 'S', sku: `${htag}-S` }]),
      `สินค้าเดิม (SKU "${hv.sku}") เคยขายหรือรับ-จ่ายสต๊อกแล้ว ลบไม่ได้ — ตอนเปลี่ยนเป็นแบบมีไซส์`);
    ok(await exists(ctx, hv.id));

    // 3) ไซส์ M ถูกเก็บเป็นไซส์ที่เลิกใช้เพราะอยู่ในรอบนับ แล้วส่ง M มาเป็นแถวใหม่ → บอกทั้งสองเหตุผล
    await setCount(u, c.id, vid(g2, 'M'), 1);
    const g3 = await saveSizes(u, await reload(u, g2), ['S']);
    eq(g3.archived_variants.map((v) => v.size), ['M']);
    await expectErr(() => toSized(g3, [{ id: old.id, size: 'S', sku: old.sku }, { size: 'M', sku: `${tag}-M2` }]),
      `ไซส์ "M" มีอยู่แล้ว (SKU "${tag}-M" ปิดใช้งานอยู่เพราะเคยขาย/รับ-จ่ายสต๊อก หรืออยู่ในรอบตรวจนับที่ยังเปิดอยู่)`);
    const after = (await lines(u, c.id)).map((l) => l.join(':')).sort();
    eq(after, ['M:1:true', 'ONE:0:false', 'ONE:2:false'], 'บรรทัดนับอยู่ครบ (M เป็นไซส์ที่เลิกใช้)');
  });

  test('R1-C2 move_stock: ไซส์ที่เลิกใช้ทำรายการไม่ได้ทุกประเภท (สต๊อก/ประวัติไม่เปลี่ยน) ; นำกลับมาใช้แล้วทำได้', async (ctx, st) => {
    const { u } = st;
    const g = await makeGroup(u, [['M', 5], ['L', 3]]);
    const l = vid(g, 'L');
    await u.stock.rpc('move_stock', { p_product_id: l, p_type: 'out', p_qty: 3 }); // L มีประวัติ สต๊อก 0
    const g1 = await saveSizes(u, await reload(u, g), ['M']);
    eq(g1.archived_variants.map((v) => v.size), ['L']);
    const moves = async () => (await ctx.pg.one(`select count(*)::int as n from public.stock_movements where product_id = $1`, [l])).n;
    const before = await moves();
    for (const [type, qty] of [['in', 7], ['return', 1], ['out', 1], ['adjust', 4], ['adjust', 0]]) {
      await expectErr(() => u.stock.rpc('move_stock', { p_product_id: l, p_type: type, p_qty: qty }),
        'ไซส์นี้ถูกเอาออกจากสินค้าแล้ว — โหลดหน้าใหม่');
    }
    eq(await productRow(ctx, l), { is_active: false, is_archived: true, stock_qty: 0 }, 'สต๊อกไม่ไปอยู่บนไซส์ที่มองไม่เห็น');
    eq(await moves(), before, 'ไม่มีประวัติใหม่');
    // แอดมินก็ทำไม่ได้ (ไม่ใช่เรื่องสิทธิ์)
    const admin = await ctx.makeUser({ name: 'แอดมินทดสอบ', role: 'admin' });
    await expectErr(() => admin.rpc('move_stock', { p_product_id: l, p_type: 'in', p_qty: 1 }), 'ไซส์นี้ถูกเอาออกจากสินค้าแล้ว');

    await saveSizes(u, g1, ['M', 'L']);
    const r = await u.stock.rpc('move_stock', { p_product_id: l, p_type: 'in', p_qty: 2 });
    eq([r.qty_before, r.qty_after], [0, 2], 'นำกลับมาใช้แล้วรับเข้าได้');
  });

  test('R1-C0 สินค้าที่ปิดขาย (ไม่ได้เลิกใช้) ยังรับ-จ่าย/ปรับยอด/นับได้ — ปรับสต๊อกค้างเป็น 0 แล้วลบสินค้าได้', async (ctx, st) => {
    const { u } = st;
    const g = await makeGroup(u, [['M', 5]]);
    const m = vid(g, 'M');
    await u.mgr.rpc('set_product_group_active', { p_group_id: g.id, p_active: false });
    eq(await productRow(ctx, m), { is_active: false, is_archived: false, stock_qty: 5 });
    await expectErr(() => u.mgr.rpc('delete_product_group', { p_group_id: g.id }), 'ปรับยอดสต๊อกเป็น 0 ที่เมนูรับ-จ่ายสต๊อกก่อน');
    const steps = [['in', 2, 5, 7], ['return', 1, 7, 8], ['out', 3, 8, 5], ['adjust', 0, 5, 0]];
    for (const [type, qty, b, a] of steps) {
      const r = await u.stock.rpc('move_stock', { p_product_id: m, p_type: type, p_qty: qty });
      eq([r.qty_before, r.qty_after], [b, a], `${type} ${qty}`);
    }
    // รอบตรวจนับก็นับสินค้าที่ปิดขายได้
    await u.stock.rpc('move_stock', { p_product_id: m, p_type: 'in', p_qty: 4 });
    const c = await openCount(u, 'รอบนับของปิดขายทดสอบ');
    await setCount(u, c.id, m, 0);
    const applied = await u.stock.rpc('apply_stock_count', { p_count_id: c.id });
    eq(applied.status, 'applied');
    eq((await productRow(ctx, m)).stock_qty, 0, 'นับเหลือ 0');
    const d = await u.mgr.rpc('delete_product_group', { p_group_id: g.id });
    eq(d.deleted, true, 'สต๊อกเป็น 0 แล้วลบได้');
  });

  test('รัน fix-22 ซ้ำ 2 รอบ: ข้อมูลทุกแถวไม่เปลี่ยน + ตารางตรวจผลยัง "ถูกต้อง"', async (ctx, st) => {
    const { u } = st;
    const g = await makeGroup(u, [['M', 3], ['XL', 0]]);
    const c = await openCount(u, 'รอบรันซ้ำทดสอบ');
    await setCount(u, c.id, vid(g, 'XL'), 1);
    const before = await snapshot(ctx);
    await loadSqlFile(ctx, FIX22);
    const res = await loadSqlFile(ctx, FIX22);
    ok(checkRows(res).every(([, v]) => v === 'ถูกต้อง'), 'ตารางตรวจผลหลังรันซ้ำ');
    eq(await snapshot(ctx), before, 'ข้อมูลไม่เปลี่ยน');
    eq((await reload(u, g)).variants.find((v) => v.size === 'XL').has_history, true, 'ยังใช้กติกาใหม่');
  });

  test('SQL Editor เก็บไฟล์เป็น CRLF: รันทั้งไฟล์แบบ CRLF แล้วตารางตรวจผลยังถูกต้องทุกแถว', async () => {
    const ctx2 = await createDb({ upTo: BEFORE_FIX22 });
    try {
      const text = (await readFile(path.join(REPO, FIX22), 'utf8')).replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
      const rows = checkRows(await ctx2.db.exec(text));
      ok(rows.length === 5 && rows.every(([, v]) => v === 'ถูกต้อง'), JSON.stringify(rows));
    } finally {
      await ctx2.db.close();
    }
  });

  test('รัน fix-08 ซ้ำภายหลัง (move_stock กลับเป็นแบบเดิม) → ตารางตรวจผลของ fix-22 จับได้ ; รัน fix-22 ซ้ำแล้วกลับมาถูกต้อง', async (ctx) => {
    // จำลองการรัน fix-08 ซ้ำ: เขียน move_stock กลับเป็นต้นฉบับของ fix-08 (ส่วนอื่นของไฟล์ไม่เกี่ยว)
    const fix08 = (await readFile(path.join(REPO, 'supabase-fix-08-lock-order.sql'), 'utf8')).replace(/\r\n/g, '\n');
    const start = fix08.indexOf('create or replace function public.move_stock(');
    const end = fix08.indexOf('\n$$;', start);
    ok(start > 0 && end > start, 'พบ move_stock ใน fix-08');
    await ctx.db.exec(fix08.slice(start, end + 4));
    const rows = checkRows(await ctx.db.exec(await selfCheckSql()));
    eq(rows.map(([n, v]) => [n, v.startsWith('ถูกต้อง')]), [[1, true], [2, true], [3, false], [4, true], [5, true]], 'แถว 3 (move_stock) ขึ้นว่ายังเป็นแบบเดิม');
    ok(checkRows(await loadSqlFile(ctx, FIX22)).every(([, v]) => v === 'ถูกต้อง'), 'รันซ้ำแล้วถูกต้อง');
  });

  test('ยังไม่ได้รัน fix-08 → fix-22 หยุดทันทีพร้อมข้อความไทย และไม่แก้ฟังก์ชันใดเลย', async () => {
    const ctx2 = await createDb({ upTo: 'supabase-fix-04-pos.sql' });
    try {
      await expectErr(() => loadSqlFile(ctx2, FIX22), 'ต้องรัน supabase-fix-08-lock-order.sql ให้เสร็จก่อน');
      const r = await ctx2.pg.one(`select count(*)::int as n from pg_proc
                                    where pronamespace = 'public'::regnamespace and prosrc like '%fix-22%'`);
      eq(r.n, 0);
    } finally {
      await ctx2.db.close();
    }
  });

  test('ฐานที่ยังไม่รัน fix-22 มีบัคจริง (ชุดทดสอบนี้จับได้): บรรทัดนับหายเงียบๆ + รับเข้าไซส์ที่เลิกใช้ได้', async () => {
    const ctx2 = await createDb({ upTo: BEFORE_FIX22 });
    try {
      const u = await makeUsers(ctx2);
      const g = await makeGroup(u, [['M', 5], ['XL', 0], ['L', 3]]);
      const c = await openCount(u, 'รอบก่อนแก้ทดสอบ');
      await setCount(u, c.id, vid(g, 'XL'), 3);
      await u.stock.rpc('move_stock', { p_product_id: vid(g, 'L'), p_type: 'out', p_qty: 3 });
      await saveSizes(u, await reload(u, g), ['M']);
      eq(await lines(u, c.id), [], 'แบบเดิม: บรรทัดที่นับ 3 ชิ้นหายไปเงียบๆ');
      const r = await u.stock.rpc('move_stock', { p_product_id: vid(g, 'L'), p_type: 'in', p_qty: 7 });
      eq([r.qty_before, r.qty_after], [0, 7], 'แบบเดิม: รับเข้าไซส์ที่เลิกใช้ได้');
    } finally {
      await ctx2.db.close();
    }
  });
}
