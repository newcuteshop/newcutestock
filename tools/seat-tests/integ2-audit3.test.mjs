// ===== ระบบเชื่อมต่อแพลตฟอร์ม แท็บ "จับคู่สินค้า" — แก้จากผลตรวจรอบ 3 (12/12/2569) ฝั่งหน้าจอ =====
// บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
//   R2-C32 ข้อผิดพลาดตอนจับคู่ขึ้นในหน้าต่างเลือกสินค้า (เดิมอยู่บนการ์ดหลังหน้าต่าง มองไม่เห็น)
//   R2-C33 หลังกดจับคู่/ยกเลิก/ไม่ซิงก์ หน้าโหลดใหม่ต้องไม่ทิ้งแถวที่เพิ่งกด (พร้อมปุ่ม "ประมวลผลออเดอร์ที่ค้าง") และแถวที่โหลดเพิ่มมา
//   R2-C34 ยกเลิกจับคู่ = จำไว้ (บนฐานที่รัน fix-32) ; ฐานเดิมบอกตรงๆ ว่าระบบอาจจับคู่กลับ
//   R2-D0  เปลี่ยนสินค้าที่จับคู่ → เตือนออเดอร์ที่ตัดสต๊อกจากสินค้าเดิม + วิธีปรับเอง (ไม่ย้ายสต๊อกให้เอง)
//   R2-L18 ข้อความ "SKU ซ้ำ" ตามสาเหตุ · R2-L19 "ส่งไม่สำเร็จ" เฉพาะที่จับคู่อยู่ · R2-L21 "จะส่ง" เฉพาะที่ระบบส่งให้จริง
//   (ฝั่งฐานข้อมูล: tools/db-tests/tests/89-integ2-audit3.mjs)
// ข้อมูลสมมติทั้งหมด ไม่แตะเน็ต/ฐานข้อมูลจริง
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

const listing = (id, extra = {}) => ({
  id, channel_id: 'c1', external_item_id: 'I1', external_sku_id: `S-${id}`, external_sku: `SKU-${id}`,
  external_inventory_id: null, external_name: 'เสื้อยืดลายแมว', external_variant_name: 'ขาว · M', external_status: null,
  platform_qty: 3, platform_reserved: null, platform_qty_at: null, mapping_status: 'unmapped', match_source: null,
  push_enabled: true, buffer_override: null, last_seen_at: null, last_pushed_qty: null, last_pushed_at: null,
  last_error: null, last_error_at: null, updated_at: '2026-12-12T00:00:00Z', product: null, owed_qty: null, push_qty: null,
  ...extra,
})
const product = { id: 'p1', group_id: 'g1', sku: 'CAT-W-M', name: 'เสื้อยืดลายแมว', size: 'M', color: 'ขาว', label: 'เสื้อยืดลายแมว · M · ขาว', stock_qty: 7, is_active: true, is_archived: false }
const mapped = (id, extra = {}) => listing(id, { mapping_status: 'mapped', match_source: 'auto', product, push_qty: 5, ...extra })
const channel = (pushStock = true, dbPush = true) => ({ options: { push_stock: pushStock }, db_capabilities: { push_stock: dbPush, pull_orders: true } })

export default async function (t) {
  const V = await t.load('components/integrations/mappingView.ts')

  // ----- R2-C33 -----
  t.test('R2-C33 mergeListingRows: แถวที่เพิ่งกด/โหลดเพิ่มอยู่ที่เดิม ; แถวอื่นที่หลุดตัวกรองหายไป ; แถวที่ยังอยู่ใช้ข้อมูลใหม่', () => {
    const prev = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, v: 'old' }))
    const fresh = [{ id: 'a', v: 'new' }, { id: 'c', v: 'new' }, { id: 'e', v: 'new' }, { id: 'f', v: 'new' }]
    const out = V.mergeListingRows(prev, fresh, id => id === 'b')
    t.eq(out.map(r => `${r.id}:${r.v}`), ['a:new', 'b:old', 'c:new', 'e:new', 'f:new'], 'b (เพิ่งกด) อยู่หลัง a ; d (ไม่ได้กด) หายไป')
    // แถวที่โหลดเพิ่มมา (เกินหน้าแรก) ต่อท้ายตามลำดับเดิม
    const prev2 = [{ id: 'a' }, { id: 'b' }, { id: 'x1' }, { id: 'x2' }]
    t.eq(V.mergeListingRows(prev2, [{ id: 'a' }, { id: 'b' }], id => id.startsWith('x')).map(r => r.id), ['a', 'b', 'x1', 'x2'])
    // แถวที่เพิ่งกดอยู่บนสุด (ก่อนแถวใดของชุดใหม่) ยังอยู่บนสุด
    t.eq(V.mergeListingRows([{ id: 'p' }, { id: 'a' }], [{ id: 'a' }], id => id === 'p').map(r => r.id), ['p', 'a'])
    // ไม่มีอะไรต้องเก็บ = ชุดใหม่ตรงๆ (พฤติกรรมเดิม)
    t.eq(V.mergeListingRows(prev, fresh, () => false).map(r => r.id), ['a', 'c', 'e', 'f'])
  })

  t.test('R2-C33 ตัวกรอง/โหลดเพิ่ม: นับแถวจากเซิร์ฟเวอร์ หักแถวที่เพิ่งกด → ไม่ข้ามแถว ; บอกว่าย้ายไปตัวกรองไหน', () => {
    t.ok(V.listingInFilter(listing('1'), 'todo') && V.listingInFilter(listing('1', { mapping_status: 'conflict' }), 'todo'), 'todo = ยังไม่จับคู่ + SKU ซ้ำ')
    t.ok(!V.listingInFilter(mapped('1'), 'todo'))
    t.ok(V.listingInFilter(mapped('1', { last_error: 'x' }), 'errors'))
    t.ok(!V.listingInFilter(listing('1', { last_error: 'x' }), 'errors'), 'ส่งไม่สำเร็จ = เฉพาะที่จับคู่อยู่ (ตรงกับตัวเลขบนปุ่ม)')
    t.ok(V.listingInFilter(listing('1', { mapping_status: 'gone' }), 'all'))
    // หน้าแรก 100 แถวในตัวกรอง "ยังไม่จับคู่" ; จับคู่ไป 2 แถว (ยังแสดงไว้) → เริ่มที่ 98 (ไม่ข้ามแถวที่เลื่อนขึ้นมา)
    const rows = Array.from({ length: 100 }, (_, i) => listing(`r${i}`))
    rows[3] = mapped('r3'); rows[50] = mapped('r50')
    t.eq(V.loadMoreOffset(rows, new Set(['r3', 'r50'])), 98)
    // หลังโหลดหน้าใหม่: ชุดใหม่ 100 แถว (เลื่อนขึ้นมา 2) + แถวที่เพิ่งกด 2 แถว (หลุดตัวกรองแล้ว) → เริ่มที่ 100
    const merged = V.mergeListingRows(rows, Array.from({ length: 102 }, (_, i) => listing(`r${i}`)).filter(r => r.id !== 'r3' && r.id !== 'r50'),
      id => id === 'r3' || id === 'r50')
    t.eq([merged.length, V.loadMoreOffset(merged, new Set(['r3', 'r50']))], [102, 100])
    // ชุดใหม่ 100 แถว = เซิร์ฟเวอร์ยืนยัน ; แถวที่เพิ่งกด 2 แถวหลุดตัวกรอง (ไม่นับ) → แสดง 100 จาก 100 ไม่มีปุ่มโหลดเพิ่ม
    const fresh100 = new Set(merged.filter(r => r.id !== 'r3' && r.id !== 'r50').map(r => r.id))
    t.eq(V.shownInFilterCount(merged, 'unmapped', new Set(['r3', 'r50']), fresh100), 100)
    t.ok(V.listingIsOut(mapped('r3'), 'unmapped', new Set(['r3']), fresh100), 'แถวที่เพิ่งกดและเซิร์ฟเวอร์ไม่ส่งกลับมา = หลุดตัวกรอง')
    // ตัวกรอง "ทั้งหมด": แถวที่เพิ่งกดยังอยู่ในตัวกรองแต่อาจย้ายตำแหน่ง → ไม่นับ (อาจได้ซ้ำ แต่ไม่ข้าม)
    t.eq(V.loadMoreOffset(rows, new Set(['r3'])), 99)
    t.eq(V.loadMoreOffset(rows, new Set()), 100, 'ไม่ได้กดอะไร = ต่อจากแถวสุดท้าย (เหมือนเดิม)')
    t.eq(V.loadMoreOffset([], new Set(['zz'])), 0)
    t.eq(V.leftFilterNote(listing('1'), 'unmapped'), null)
    t.ok(/"จับคู่แล้ว"/.test(V.leftFilterNote(mapped('1'), 'unmapped')), 'บอกตัวกรองใหม่')
    t.ok(/"ไม่ซิงก์"/.test(V.leftFilterNote(listing('1', { mapping_status: 'ignored' }), 'todo')))
  })

  t.test('ผลตรวจซ้ำ R2-L19/C33 ฐานที่ยังไม่รัน fix-32: ตัวกรอง "ส่งไม่สำเร็จ" ส่งรายการที่ไม่ได้จับคู่มาด้วย → เชื่อเซิร์ฟเวอร์ (นับตรง ไม่มีปุ่มโหลดเพิ่มค้าง ไม่มีป้าย "ย้ายตัวกรอง" ผิดๆ)', () => {
    // ฐานเดิม: รายการที่หายจากแพลตฟอร์มแต่ข้อความส่งไม่สำเร็จเก่าค้าง ยังมาในตัวกรอง "ส่งไม่สำเร็จ" (total 1)
    const goneErr = listing('g1', { mapping_status: 'gone', last_error: 'boom' })
    t.eq(V.shownInFilterCount([goneErr], 'errors', new Set(), new Set(['g1'])), 1, 'แสดง 1 จาก 1 (เดิม: 0 จาก 1 + ปุ่มโหลดเพิ่มกดแล้วไม่มีอะไร)')
    t.ok(!V.listingIsOut(goneErr, 'errors', new Set(), new Set(['g1'])), 'ไม่ขึ้นป้าย "ย้ายไปตัวกรองอื่น"')
    t.ok(!V.listingIsOut(goneErr, 'errors', new Set(), new Set()), 'แถวจาก "โหลดเพิ่ม" ที่ไม่ได้กด = เชื่อเซิร์ฟเวอร์')
    t.eq(V.loadMoreOffset([goneErr], new Set()), 1, 'โหลดเพิ่มต่อจากแถวนี้ (ไม่ดึงแถวเดิมซ้ำไม่รู้จบ)')
    // กดยกเลิกจับคู่บนฐานเดิม (ข้อความเก่าไม่ถูกล้าง) แล้วเซิร์ฟเวอร์ยังส่งกลับมา = ยังอยู่ในตัวกรอง
    const unmappedErr = listing('u1', { last_error: 'boom' })
    t.ok(!V.listingIsOut(unmappedErr, 'errors', new Set(['u1']), new Set(['u1'])))
    // ฐานใหม่: ยกเลิกจับคู่แล้วเซิร์ฟเวอร์ไม่ส่งกลับมา = หลุดตัวกรอง (ป้ายบอกตัวกรองใหม่)
    t.ok(V.listingIsOut(listing('u2'), 'errors', new Set(['u2']), new Set()))
    t.ok(/"ยังไม่จับคู่"/.test(V.leftFilterNote(listing('u2'), 'errors')))
    // การ์ดบอกว่าเป็นข้อความเก่า (ไม่ใช่ "ส่งไม่สำเร็จ" สีแดง)
    t.ok(/ไม่ส่งสต๊อกรายการนี้แล้ว/.test(V.staleErrorNote(goneErr, 'errors')))
    t.eq(V.staleErrorNote(goneErr, 'all'), null, 'ตัวกรองอื่นไม่ต้องบอก')
    t.eq(V.staleErrorNote(mapped('m1', { last_error: 'x' }), 'errors'), null, 'ที่จับคู่อยู่ = ข้อความส่งไม่สำเร็จปกติ')
    t.eq(V.staleErrorNote(listing('u3'), 'errors'), null)
  })

  // ----- R2-C34 -----
  t.test('R2-C34 ยกเลิกจับคู่: ฐานที่รัน fix-32 (match_source=manual) = บอกว่าจำแล้ว ; ฐานเดิม (null) = บอกว่าอาจจับคู่กลับ + แนะนำ "ไม่ซิงก์"', () => {
    const kept = listing('1', { match_source: 'manual' })
    t.ok(V.isKeptUnmapped(kept) && !V.isKeptUnmapped(listing('1')) && !V.isKeptUnmapped(mapped('1', { match_source: 'manual' })))
    t.ok(/ไม่จับคู่อัตโนมัติให้รายการนี้อีก/.test(V.unmapDoneText(kept)))
    const old = V.unmapDoneText(listing('1'))
    t.ok(/อาจจับคู่ให้อีก/.test(old) && /"ไม่ซิงก์"/.test(old), old)
    t.eq(V.matchSourceText(kept), 'ยกเลิกจับคู่เอง (ไม่จับคู่อัตโนมัติ)')
    t.eq(V.matchSourceText(mapped('1')), 'จับคู่อัตโนมัติ')
    t.eq(V.matchSourceText(mapped('1', { match_source: 'manual' })), 'เลือกเอง')
    t.eq(V.matchSourceText(listing('1', { mapping_status: 'ignored', match_source: 'manual' })), 'ตั้งเอง')
    t.eq(V.matchSourceText(listing('1')), null)
    t.ok(/ไม่จับคู่อัตโนมัติ/.test(V.unmappedText(kept)) && /"เลือกสินค้า"/.test(V.unmappedText(kept)))
    t.eq(V.unmappedText(listing('1')), 'ยังไม่ได้เลือกสินค้าในแอป')
  })

  // ----- R2-L18 -----
  t.test('R2-L18 ข้อความ "SKU ซ้ำ" ตามสาเหตุ ; ฐานเดิม (ไม่มีคีย์) = ข้อความกลางที่ไม่ผิด', () => {
    const c = (reason, other) => V.unmappedText(listing('1', { mapping_status: 'conflict', conflict_reason: reason, conflict_other: other }))
    t.ok(/ซ้ำกับรายการอื่นบนช่องทางนี้ "เสื้อเชิ้ตลายทาง · เขียว · M \(SKU GRN-M\)"/.test(c('platform_dup', 'เสื้อเชิ้ตลายทาง · เขียว · M (SKU GRN-M)')))
    t.ok(!/มากกว่า 1 ตัว/.test(c('platform_dup', null)), 'SKU ซ้ำบนแพลตฟอร์มไม่ใช่ "ตรงสินค้าในแอปมากกว่า 1 ตัว" (บัคเดิม)')
    t.ok(/จับคู่กับรายการ "กางเกงยีนส์ · 30 \(SKU P-1\)" ของช่องทางนี้อยู่แล้ว/.test(c('product_taken', 'กางเกงยีนส์ · 30 (SKU P-1)')))
    t.ok(/จับคู่กับรายการอื่น ของช่องทางนี้อยู่แล้ว/.test(c('product_taken', null)))
    t.ok(/มากกว่า 1 ตัว/.test(c('multi_product', null)))
    t.ok(/มาจากไฟล์ CSV/.test(c('stand_in', 'หมวก · ดำ (SKU H-1)')))
    t.ok(/กด "จับคู่อัตโนมัติด้วย SKU" เพื่อตรวจใหม่/.test(c(null, null)))
    const legacy = V.unmappedText(listing('1', { mapping_status: 'conflict' }))
    t.ok(/ซ้ำกับรายการอื่นบนช่องทางนี้/.test(legacy) && /จับคู่กับรายการอื่นไปแล้ว/.test(legacy), legacy)
  })

  // ----- R2-L21 -----
  t.test('R2-L21 ช่อง "จะส่ง": ระบบส่งให้จริงเท่านั้น ; แพลตฟอร์มที่ยังส่งเองไม่ได้/รายการจาก CSV = "ตั้งเอง" ; ปิดส่ง = "ไม่ส่ง"', () => {
    t.eq(V.listingPushView(mapped('1'), channel(), true, 'LINE SHOPPING'), { kind: 'push', label: 'จะส่ง', qty: 5, note: null })
    const shopee = V.listingPushView(mapped('1'), channel(), false, 'Shopee')
    t.eq([shopee.kind, shopee.label, shopee.qty], ['manual', 'ตั้งเอง', 5])
    t.ok(/ส่งสต๊อกไป Shopee เองไม่ได้/.test(shopee.note) && /ส่งออก CSV สต๊อก/.test(shopee.note))
    t.eq(V.listingPushView(mapped('1'), channel(true, false), true, 'เว็บไซต์').kind, 'manual', 'ฐานบอกว่าส่งไม่ได้ (generic)')
    const csv = V.listingPushView(mapped('1', { external_sku_id: 'sku:cat-w-m' }), channel(), true, 'LINE SHOPPING')
    t.eq([csv.kind, csv.qty], ['manual', 5]); t.ok(/มาจากไฟล์ CSV/.test(csv.note))
    const offCh = V.listingPushView(mapped('1'), channel(false), true, 'LINE SHOPPING')
    t.eq([offCh.kind, offCh.label, offCh.qty], ['off', 'ไม่ส่ง', null]); t.ok(/ส่งสต๊อกไปแพลตฟอร์ม/.test(offCh.note))
    const offRow = V.listingPushView(mapped('1', { push_enabled: false }), channel(), true, 'LINE SHOPPING')
    t.eq([offRow.kind, offRow.qty], ['off', null]); t.ok(/ส่งสต๊อกรายการนี้/.test(offRow.note))
    t.eq(V.listingPushView(listing('1'), channel(), true, 'LINE SHOPPING'), { kind: 'none', label: 'จะส่ง', qty: null, note: null })
  })

  // ----- R2-D0 -----
  t.test('R2-D0 คำเตือนสต๊อกที่ตัดจากสินค้าเดิม: บอกจำนวน/เลขออเดอร์/วิธีปรับที่เมนูรับ-จ่ายสต๊อก — ไม่มีปุ่มย้ายสต๊อกอัตโนมัติ', () => {
    const h = { product_id: 'pb', label: 'เสื้อยืด · M · น้ำเงิน', sku: 'TS-BLUE-M', held_qty: 3, oversold_qty: 0, order_count: 2, order_refs: ['O-1', 'O-2'] }
    const lines = V.heldStockLines(h, 'เสื้อยืด · M · แดง')
    t.eq(lines.length, 3)
    t.ok(/ออเดอร์ที่ตัดสต๊อกไปแล้ว 2 รายการ \(#O-1, #O-2\) ยังตัดจาก "เสื้อยืด · M · น้ำเงิน" 3 ชิ้น$/.test(lines[0]), lines[0])
    t.ok(/ระบบไม่ย้ายสต๊อกที่ตัดไปแล้วให้เอง/.test(lines[1]) && /เมนูรับ-จ่ายสต๊อก/.test(lines[1]), lines[1])
    t.ok(/รับเข้า "เสื้อยืด · M · น้ำเงิน" 3 ชิ้น · จ่ายออก "เสื้อยืด · M · แดง" 3 ชิ้น/.test(lines[1]))
    t.ok(/ยกเลิก\/คืนของภายหลัง ระบบจะคืนสต๊อกเข้า "เสื้อยืด · M · น้ำเงิน"/.test(lines[2]), lines[2])
    t.ok(/รวมที่เคยปรับยอดเองไปแล้ว — ปรับแล้วไม่ต้องปรับซ้ำ/.test(lines[2]), 'บอกว่าคำเตือนนับรวมออเดอร์ที่ปรับไปแล้ว (เลือกสินค้าซ้ำ)')
    t.ok(!lines.some(l => /ไม่ต้องตัดชิ้นที่ขายเกิน/.test(l)), 'ไม่มีชิ้นค้างส่ง = ไม่ต้องกดปุ่มในแท็บออเดอร์')
    const many = V.heldStockLines({ ...h, oversold_qty: 1, order_count: 7, order_refs: ['A', 'B', 'C', 'D', 'E'] }, 'X')
    t.ok(/#E …\)/.test(many[0]) && /ค้างส่ง \(ขายเกิน\) อีก 1 ชิ้น/.test(many[0]), many[0])
    t.eq(many.length, 5); t.ok(/แท็บออเดอร์/.test(many[2]))
  })

  t.test('ผลตรวจซ้ำ R2-D0 ขายเกินบางส่วน: จ่ายออกสินค้าใหม่ = ชิ้นที่ตัด + ชิ้นค้างส่ง ; กด "ไม่ต้องตัดชิ้นที่ขายเกิน" ก่อนปรับยอด ; ทำตามแล้วสต๊อกถูกทั้ง 2 ตัว', () => {
    // BLUE มี 2 / RED มี 10 ; รายการ "แดง M" จับคู่ผิดกับ BLUE ; ออเดอร์ 5 ชิ้น → ตัด BLUE 2 ค้างส่ง 3 (BLUE เหลือ 0) ; ลูกค้าได้ RED 5 ชิ้น
    const h = { product_id: 'pb', label: 'BLUE', sku: 'TS-BLUE', held_qty: 2, oversold_qty: 3, order_count: 1, order_refs: ['O-1'] }
    const lines = V.heldStockLines(h, 'RED')
    t.eq(lines.length, 5)
    const waive = lines.findIndex(l => /กด "ไม่ต้องตัดชิ้นที่ขายเกิน"/.test(l))
    const adjust = lines.findIndex(l => /เมนูรับ-จ่ายสต๊อก: รับเข้า/.test(l))
    t.ok(waive > 0 && adjust > waive, `ลำดับ: กดยกเลิกยอดค้างส่งก่อน แล้วค่อยปรับยอด (${waive}, ${adjust})`)
    t.ok(/รับเข้า "BLUE" 2 ชิ้น · จ่ายออก "RED" 5 ชิ้น/.test(lines[adjust]), lines[adjust])
    t.ok(/รวมชิ้นค้างส่ง 3 ชิ้น/.test(lines[adjust]))
    t.ok(/ถูกหักออก 3 ชิ้น/.test(lines[waive]) && !lines.some(l => /ส่ง 0/.test(l)), 'บอกผลกับจำนวนที่ส่งให้ตรง (หัก N ชิ้น ไม่ใช่ "ส่ง 0" เสมอ)')
    t.ok(/"ประมวลผลใหม่"/.test(lines[waive]) && /ระบบจะตัด "BLUE" แทน/.test(lines[waive]), 'เตือนว่าถ้าไม่กด ระบบจะตัดสินค้าเดิม')
    t.ok(!lines.some(l => /ตัดสต๊อกจริง/.test(l)), 'ไม่แนะนำปุ่ม "ตัดสต๊อกจริง" (โหมดทดลอง)')
    // ทำตามคำแนะนำ: ยกเลิกยอดค้างส่ง 3 (ไม่ตัดอะไร) → รับเข้า BLUE / จ่ายออก RED ตามตัวเลขในข้อความ
    const [, inQty, outQty] = lines[adjust].match(/รับเข้า "BLUE" (\d+) ชิ้น · จ่ายออก "RED" (\d+) ชิ้น/).map(Number)
    const stock = { BLUE: 0 + inQty, RED: 10 - outQty }
    t.eq(stock, { BLUE: 2, RED: 5 }, 'BLUE กลับเป็นเหมือนไม่เคยขาย ; RED ลดตามที่ลูกค้าได้จริง 5 ชิ้น (เดิมแนะนำจ่ายออก 2 → RED เกินจริง 3)')
    // ชื่อปุ่มตรงกับปุ่มจริงในแท็บออเดอร์
    t.ok(t.readText('components/integrations/OrdersTab.tsx').includes('ไม่ต้องตัดชิ้นที่ขายเกิน'), 'ปุ่มนี้มีอยู่จริงในแท็บออเดอร์')
  })

  // ----- R2-C32 + ป้าย: render จริง -----
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToPipeableStream } = req('react-dom/server')
  const h = React.createElement
  const render = el => new Promise((resolve, reject) => {
    const chunks = []
    const sink = new Writable({
      write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb() },
      final(cb) { resolve(Buffer.concat(chunks).toString('utf8').replace(/\u0000/g, '')); cb() },
    })
    const s = renderToPipeableStream(el, { onAllReady() { s.pipe(sink) }, onShellError: reject, onError(err) { reject(err) } })
    setTimeout(() => reject(new Error('render timeout')), 10000).unref()
  })
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

  t.test('R2-C32 หน้าต่างเลือกสินค้าแสดงข้อผิดพลาดตอนจับคู่ (role=alert) ; กำลังบันทึก/ไม่มีข้อผิดพลาด = ไม่แสดง', async () => {
    const saved = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY }
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'dummy'
    try {
      const { default: ProductPicker } = await t.load('components/integrations/ProductPicker.tsx')
      const base = { open: true, title: 'เลือกสินค้าในแอปให้ เสื้อเชิ้ตลายทาง', initialQuery: 'GRN', onPick() {}, onClose() {} }
      const msg = 'สินค้า "เสื้อเชิ้ต · M" จับคู่กับรายการ "เสื้อเชิ้ตลายทาง · เขียว · M (SKU GRN-M)" ของช่องทางนี้อยู่แล้ว — ยกเลิกการจับคู่รายการนั้นก่อน'
      const withErr = await render(h(ProductPicker, { ...base, busy: false, mapError: msg }))
      t.ok(/role="alert"/.test(withErr), 'มี role=alert')
      t.ok(text(withErr).includes(`จับคู่ไม่สำเร็จ: ${msg}`), text(withErr))
      t.ok(!/จับคู่ไม่สำเร็จ/.test(text(await render(h(ProductPicker, { ...base, busy: true, mapError: msg })))), 'กำลังบันทึก = ซ่อนข้อผิดพลาดเก่า')
      t.ok(!/จับคู่ไม่สำเร็จ/.test(text(await render(h(ProductPicker, { ...base, busy: false })))), 'ไม่ส่ง mapError = เหมือนเดิม')
    } finally {
      for (const [k, v] of [['NEXT_PUBLIC_SUPABASE_URL', saved.url], ['NEXT_PUBLIC_SUPABASE_ANON_KEY', saved.key]]) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
    }
  })

  t.test('R2-L18 ป้ายสถานะ = "SKU ซ้ำ" (ตรงกับปุ่มตัวกรอง ไม่ใช่ "SKU ซ้ำหลายสินค้า")', async () => {
    const { MappingPill } = await t.load('components/integrations/bits.tsx')
    const out = text(await render(h(MappingPill, { status: 'conflict' })))
    t.ok(out.includes('SKU ซ้ำ') && !out.includes('หลายสินค้า'), out)
  })

  // ----- ต่อสายในหน้าจอ (MappingTab ใช้ server actions — ตรวจจากโค้ด) -----
  t.test('MappingTab ต่อสายครบ: mapError · รวมรายการ · ปักแถวที่กด · ยกเลิกจับคู่ · จะส่ง · ส่งไม่สำเร็จ · คำเตือนสต๊อก', () => {
    const src = t.readText('components/integrations/MappingTab.tsx')
    t.ok(/mapError=\{pickerFlash && !pickerFlash\.ok \? pickerFlash\.text : null\}/.test(src), 'ส่งข้อผิดพลาดของแถวที่เปิดหน้าต่างอยู่ให้หน้าต่าง')
    t.ok(/mergeListingRows\(prev, page\.rows,/.test(src) && !/setRows\(page\?\.rows \?\? \[\]\)/.test(src), 'ไม่ทับรายการทั้งชุดตอนโหลดใหม่')
    t.ok(/if \(!page\) return/.test(src), 'โหลดไม่สำเร็จ = คงรายการเดิม')
    const doMap = src.slice(src.indexOf('async function doMapping'), src.indexOf('async function onPick'))
    t.ok(/pinnedRef\.current\.add\(l\.id\)/.test(doMap), 'ปักแถวที่กดจับคู่')
    t.ok(/res\.heldStock/.test(doMap), 'อ่าน heldStock')
    for (const fn of ['onTogglePush', 'onSaveBuffer', 'onReprocess']) {
      const body = src.slice(src.indexOf(`async function ${fn}`), src.indexOf('await run(', src.indexOf(`async function ${fn}`)))
      t.ok(/pinnedRef\.current\.add\(l\.id\)/.test(body), `${fn} ปักแถว`)
    }
    t.ok(/onUnmap=\{\(\) => doMapping\(l, null, false, unmapDoneText\)\}/.test(src))
    t.ok(/p_offset: loadMoreOffset\(rows, pinnedRef\.current\)/.test(src))
    // ผลตรวจซ้ำ: แถวที่เซิร์ฟเวอร์ส่งมา (หน้าแรก + โหลดเพิ่ม) = เชื่อเซิร์ฟเวอร์ ; ป้าย "ย้ายตัวกรอง" เฉพาะแถวที่เพิ่งกด
    t.ok(/confirmedRef\.current = new Set\(page\.rows\.map\(r => r\.id\)\)/.test(src), 'โหลดหน้าใหม่ = ชุดที่เซิร์ฟเวอร์ยืนยัน')
    t.ok(/confirmedRef\.current\.add\(r\.id\)/.test(src.slice(src.indexOf('async function loadMore'))), 'โหลดเพิ่ม = ยืนยันด้วย')
    t.ok(/shownInFilterCount\(rows, filter, pinnedRef\.current, confirmedRef\.current\)/.test(src))
    t.ok(/movedNote=\{listingIsOut\(l, filter, pinnedRef\.current, confirmedRef\.current\) \? leftFilterNote\(l, filter\) : null\}/.test(src))
    t.ok(/staleNote=\{staleErrorNote\(l, filter\)\}/.test(src) && /\{staleNote && </.test(src))
    t.ok(/listingPushView\(l, channel, meta\.capabilities\.pushStock, meta\.label\)/.test(src))
    t.ok(/showPushError = !!l\.last_error && l\.mapping_status === 'mapped'/.test(src) && !/\{l\.last_error && \(/.test(src))
    t.ok(/heldStockLines\(h, held\.newLabel\)/.test(src))
    t.ok(!/มากกว่า 1 ตัว/.test(src), 'ข้อความ SKU ซ้ำแบบเดิมไม่อยู่ใน MappingTab แล้ว')
  })

  t.test('actions.setMapping คืน heldStock (ฐานเดิมไม่มีคีย์ = [])', () => {
    const src = t.readText('app/(dashboard)/settings/integrations/actions.ts')
    const body = src.slice(src.indexOf('export async function setMapping'), src.indexOf('\n}\n', src.indexOf('export async function setMapping')))
    t.ok(/const \{ affected_order_ids, held_stock, \.\.\.listing \} = r/.test(body), 'ไม่ปน held_stock ลงใน listing')
    t.ok(/heldStock: Array\.isArray\(held_stock\) \? held_stock : \[\]/.test(body))
  })
}
