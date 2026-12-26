// 11/12/2569 ผลตรวจบัคทั้งแอป กลุ่ม app:
// - ไฟล์ส่งออก "รายการสินค้าที่ขาย" และ "รับ-จ่ายสต๊อก" เขียน SKU เป็น ="รหัส" (แบบเดียวกับไฟล์ส่งออกสินค้า)
//   Excel จะไม่แปลง '0012' → 12, '12-36' / 'SEP-01' → วันที่, เลข 13 หลัก → 8.85E+12 ; คอลัมน์อื่นเหมือนเดิมทุกช่อง
// - หน้านำเข้าสินค้า: ไม่มีลิงก์แท็บใหม่ (แท็บใหม่ไม่มีธงเข้าสู่ระบบ → ประตูเข้าระบบออกจากระบบทั้งเบราว์เซอร์)
//   เน็ตหลุดระหว่างบันทึก = ปุ่ม "นำเข้าอีกครั้ง" ในหน้าเดิม (รหัสการนำเข้าเดิม ไม่สร้างซ้ำ)
// - supabase-fix-27-grants.sql อยู่ในลำดับติดตั้งของ README และชุดทดสอบฐานข้อมูล
// ทดสอบฐานข้อมูลของ fix-27 อยู่ที่ tools/db-tests/tests/85-app-audit-fixes.mjs
import { installTsxHooks } from './lib/tsx-hooks.mjs'

// SKU ที่ Excel ชอบแปลงเอง + ตัวอย่างที่ต้องไม่พัง (เครื่องหมายคำพูด, ขึ้นต้นด้วย -, ว่าง, ยาวเกินสูตร Excel)
const SKUS = ['0012', '12-36', 'SEP-01', '8850001234567', 'A"B', '-50', 'TS-001-M', '', 'X'.repeat(300)]

export default async function (t) {
  installTsxHooks()
  const csv = await t.load('lib/csvCore.ts')
  const { formatThaiDateTime } = await t.load('lib/format.ts')
  const { movementTypeLabel, parseExportSaleItemRow, parseExportMovementRow } = await t.load('lib/pos.ts')

  // แถวในไฟล์ที่ส่งออก (ตัด BOM + แยกตาราง) — ใช้ parseCsvRecords ที่ไม่ตัดช่องว่าง เพื่อเทียบได้ทุกช่อง
  const cellsOf = text => csv.parseCsvRecords(text.replace(/^﻿/, '')).map(r => r.cells)

  t.test('รายการสินค้าที่ขาย: SKU เป็น ="รหัส" อ่านกลับได้รหัสเดิม ; คอลัมน์อื่นเหมือนเดิมทุกช่อง', async () => {
    const { itemsCsv } = await t.load('components/pos/ExportSalesButton.tsx')
    const rows = SKUS.map((sku, i) => parseExportSaleItemRow({
      sale_no: `S-20261211-00${i + 1}`, created_at: '2026-12-11T03:04:05Z', sku, product_name: `เสื้อทดสอบ ${i}`,
      size: i % 2 ? 'M' : null, color: i % 3 ? 'ดำ' : null, qty: i + 1, unit_price: 250.5, subtotal: 250.5 * (i + 1),
      unit_cost: i % 2 ? 100 : null, returned_qty: 0, bill_status: 'ปกติ',
    }))
    const out = itemsCsv(rows)
    t.ok(out.startsWith('﻿'), 'ยังมี BOM ให้ Excel อ่านภาษาไทยถูก')
    const got = cellsOf(out)
    t.eq(got[0], ['เลขที่บิล', 'วันเวลา', 'SKU', 'สินค้า', 'ไซส์', 'สี', 'จำนวน', 'ราคา/ชิ้น', 'รวม', 'ต้นทุน/ชิ้น', 'คืนแล้ว', 'สถานะบิล'], 'หัวตารางเดิม')
    t.eq(got.length, rows.length + 1, 'จำนวนแถวเดิม')
    t.eq(got[1][2], '="0012"', '0 ข้างหน้าไม่หาย')
    t.eq(got[2][2], '="12-36"', 'ไม่กลายเป็นวันที่')
    t.eq(got[3][2], '="SEP-01"', 'ไม่กลายเป็นวันที่')
    t.eq(got[4][2], '="8850001234567"', 'เลขยาวไม่กลายเป็น 8.85E+12')
    t.eq(got[5][2], '="A""B"', 'เครื่องหมายคำพูดในรหัสอยู่ในสตริงของสูตรเท่านั้น')
    t.eq(got[6][2], '="-50"', 'ขึ้นต้นด้วย - ก็เป็นข้อความ')
    t.eq(got[8][2], '', 'SKU ว่าง = ช่องว่าง')
    t.eq(got[9][2], 'X'.repeat(300), 'ยาวเกิน 255 ตัว (สูตร Excel รับไม่ได้) = ข้อความธรรมดา')
    t.eq(got.slice(1).map(r => csv.unguardCell(r[2])), SKUS, 'อ่านกลับ (unguardCell) ได้รหัสเดิมทุกแถว')

    // ไฟล์รุ่นก่อนแก้ (SKU เป็นข้อความธรรมดา) — ทุกคอลัมน์ยกเว้น SKU ต้องเหมือนกันทุกตัวอักษร
    const old = cellsOf(csv.toCsv([got[0], ...rows.map(r => [
      r.sale_no, formatThaiDateTime(r.created_at), r.sku, r.product_name, r.size, r.color,
      r.qty, r.unit_price, r.subtotal, r.unit_cost, r.returned_qty, r.bill_status,
    ])], { bom: true }))
    t.eq(got.map(r => r.filter((_, i) => i !== 2)), old.map(r => r.filter((_, i) => i !== 2)), 'คอลัมน์อื่นไม่เปลี่ยน')
    t.eq(got[1][7], '250.5', 'เงินยังเป็นตัวเลขล้วน (Excel SUM ได้)')
  })

  t.test('รับ-จ่ายสต๊อก: SKU เป็น ="รหัส" ; คอลัมน์อื่นเหมือนเดิมทุกช่อง', async () => {
    const { movementCsvRow } = await t.load('components/pos/ExportMovementsButton.tsx')
    const raws = SKUS.map((sku, i) => ({
      created_at: '2026-12-11T03:04:05Z', type: ['in', 'out', 'adjust', 'return', 'ไม่รู้จัก'][i % 5], sku,
      product_name: `กางเกงทดสอบ ${i}`, size: i % 2 ? 'L' : null, color: null,
      qty_before: 10, qty_after: 10 + i - 4, note: i === 3 ? '=1+1' : null, created_by_name: i % 2 ? 'พนักงานทดสอบ' : null,
    }))
    const rows = raws.map(r => movementCsvRow(parseExportMovementRow(r)))
    const header = ['วันเวลา', 'ประเภท', 'SKU', 'สินค้า', 'ไซส์', 'สี', 'เปลี่ยน', 'ก่อน', 'หลัง', 'หมายเหตุ', 'ผู้ทำรายการ']
    const got = cellsOf(csv.toCsv([header, ...rows], { bom: true }))
    t.eq(got.slice(1).map(r => r[2]), ['="0012"', '="12-36"', '="SEP-01"', '="8850001234567"', '="A""B"', '="-50"', '="TS-001-M"', '', 'X'.repeat(300)])
    t.eq(got.slice(1).map(r => csv.unguardCell(r[2])), SKUS, 'อ่านกลับได้รหัสเดิม')

    // แถวรุ่นก่อนแก้ (โค้ดเดิมใน ExportMovementsButton) — ทุกคอลัมน์ยกเว้น SKU ต้องเหมือนกัน
    const old = cellsOf(csv.toCsv([header, ...raws.map(raw => {
      const m = parseExportMovementRow(raw)
      return [formatThaiDateTime(m.created_at), movementTypeLabel(m.type), m.sku, m.product_name, m.size ?? '', m.color ?? '',
        m.qty_change, m.qty_before, m.qty_after, m.note ?? '', m.created_by_name ?? '']
    })], { bom: true }))
    t.eq(got.map(r => r.filter((_, i) => i !== 2)), old.map(r => r.filter((_, i) => i !== 2)), 'คอลัมน์อื่นไม่เปลี่ยน')
    t.eq(got[4][9], "'=1+1", 'หมายเหตุยังกันสูตรแบบเดิม')
    t.eq(got[1].slice(6, 9), ['-4', '10', '6'], 'จำนวนยังเป็นตัวเลขล้วน')

    const src = t.readText('components/pos/ExportMovementsButton.tsx')
    t.ok(/rows\.push\(movementCsvRow\(parseExportMovementRow\(raw\[i\]\)\)\)/.test(src), 'ปุ่มส่งออกใช้ movementCsvRow จริง')
    t.ok(/excelTextCell\(r\.sku\)/.test(t.readText('components/pos/ExportSalesButton.tsx')), 'ไฟล์รายการขายใช้ excelTextCell')
  })

  t.test('หน้านำเข้าสินค้า: ไม่มีลิงก์แท็บใหม่ (ไม่หลุดออกจากระบบ) ; เน็ตหลุด = กดนำเข้าอีกครั้งในหน้าเดิม', () => {
    const src = t.readText('app/(dashboard)/products/import/ImportClient.tsx')
    t.ok(!/target=["{']_blank/.test(src), 'ไม่มี target="_blank"')
    t.ok(!/rel="noopener"/.test(src), 'ไม่มี rel="noopener" (แท็บใหม่ไม่ได้ sessionStorage ของหน้าต่างนี้)')
    const code = src.split(/\r?\n/).filter(l => !l.trim().startsWith('//')).join('\n')
    t.ok(!code.includes('แท็บใหม่'), 'ไม่มีปุ่ม/ข้อความ "เปิดหน้าสินค้า (แท็บใหม่)" (นอกหมายเหตุในโค้ด)')

    // คำเตือน "ไม่แน่ใจว่านำเข้าสำเร็จ" → ปุ่มนำเข้าอีกครั้ง (ไม่ส่งออกไปหน้าอื่น)
    const unsure = src.match(/setNotice\(\{\s*tone: 'warn',\s*text: 'ไม่แน่ใจว่านำเข้าสำเร็จหรือไม่[\s\S]*?\}\)/)
    t.ok(!!unsure, 'มีคำเตือนกรณีเน็ตหลุดระหว่างบันทึก')
    if (unsure) {
      t.ok(/retry: true/.test(unsure[0]), 'มีปุ่มนำเข้าอีกครั้ง')
      t.ok(!/productsLink/.test(unsure[0]), 'ไม่พาออกไปหน้าอื่นตอนยังไม่แน่ใจ')
      t.ok(unsure[0].includes('ไฟล์นี้นำเข้าไปแล้ว'), 'บอกว่าถ้าบันทึกไปแล้วจะขึ้นอะไร')
      t.ok(unsure[0].includes('อย่าเพิ่งรีเฟรชหรือปิดหน้านี้'), 'เตือนว่ารหัสการนำเข้าอยู่ในหน้านี้เท่านั้น')
    }
    t.ok(/\{notice\.retry && \([\s\S]*?onClick=\{\(\) => setConfirmOpen\(true\)\} disabled=\{!canImport\}[\s\S]*?นำเข้าอีกครั้ง/.test(src), 'ปุ่มนำเข้าอีกครั้ง = ยืนยันแล้วส่งรหัสการนำเข้าเดิม')
    t.ok(/p_client_id: picked\.clientId, p_rows: picked\.rows, p_dry_run: false/.test(src), 'นำเข้าจริงใช้ client_id เดิมของไฟล์')
    t.ok(/\{notice\.productsLink && \([\s\S]*?<Link href="\/products" className="btn-secondary w-full sm:w-auto">/.test(src), 'ลิงก์หน้าสินค้า (บันทึกแล้วแน่นอน) เปิดในแท็บเดิม')
    t.ok(/\(notice\.recheck \|\| notice\.productsLink \|\| notice\.retry\) && picked/.test(src), 'แถบปุ่มแสดงเมื่อมีปุ่มใดปุ่มหนึ่ง')

    // เหตุผลที่ห้ามแท็บใหม่ยังจริงอยู่: ประตูเข้าระบบใช้ธงใน sessionStorage (ไม่ตามไปแท็บ noopener)
    const gate = t.readText('components/auth/EntryGate.tsx')
    t.ok(/leaveToLogin/.test(gate), 'ประตูเข้าระบบยังออกจากระบบเมื่อไม่มีธงของหน้าต่างนี้')
  })

  t.test('fix-27 อยู่ในลำดับติดตั้ง (README + ชุดทดสอบฐานข้อมูล)', () => {
    t.ok(t.readText('README.md').includes('`supabase-fix-27-grants.sql`'), 'README บอกให้รัน fix-27')
    // fix-27 ให้สิทธิ์อ่านทั้งตาราง → fix-38 (ปิดช่องราคาทุน) ต้องรันต่อท้ายเสมอ ไม่งั้นช่องที่ปิดไว้เปิดกลับ
    t.ok(/'supabase-fix-27-grants\.sql',\r?\n\s*'supabase-fix-38-newcute-read\.sql',\r?\n\];/.test(t.readText('tools/db-tests/run.mjs')), 'ท้าย MIGRATIONS = fix-27 แล้วตามด้วย fix-38')
    t.ok(/fix-27[\s\S]*`supabase-fix-38-newcute-read\.sql`/.test(t.readText('README.md')), 'README บอกให้รัน fix-38 ต่อจาก fix-27')
  })
}
