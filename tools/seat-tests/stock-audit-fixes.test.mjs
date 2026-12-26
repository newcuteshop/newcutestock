// 11/12/2569 NEWCUTE สต๊อก/สินค้า (ผลตรวจบัคทั้งแอป — บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
// - R1-C0 สินค้า/ไซส์ที่ "ปิดขาย" แต่ยังมีสต๊อก: หน้ารับ-จ่ายสต๊อกและหน้าตรวจนับต้องเห็น (ป้าย "ปิดขาย" + อยู่ท้ายรายการ)
//         เดิมกรอง is_active = true → ปรับยอดเป็น 0 ไม่ได้เลย ทั้งที่ข้อความตอนลบ/เอาไซส์ออกบอกให้ไปปรับที่เมนูนั้น
// - R1-L1 หน้าตรวจนับ: ผู้ไม่มีสิทธิ์ดูราคาทุน ไม่ได้รับราคาทุนของทุกสินค้าไปกับหน้า (เดิมส่งไปแล้วแค่ซ่อน)
// - รีวิวรอบ 2: สแกนต้องหาในตัวที่เปิดขายให้ครบ (บาร์โค้ด + SKU) ก่อนตัวที่ปิดขาย (findByCodeOpenFirst)
//   + ข้อความ "มีประวัติ" ในฟอร์มสินค้าบอกเหตุผล "อยู่ในรอบตรวจนับที่ยังเปิด" ด้วย (fix-22 นับเป็นประวัติ)
// ฝั่งฐานข้อมูล (R1-C1 / R1-C2) ทดสอบใน tools/db-tests/tests/81-stock-audit-fixes.mjs
// ข้อมูลสมมติทั้งหมด
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const STOCK_PAGE = 'app/(dashboard)/stock/page.tsx'
const STOCK_CLIENT = 'app/(dashboard)/stock/StockClient.tsx'
const COUNT_PAGE = 'app/(dashboard)/stock/count/[id]/page.tsx'
const COUNT_CLIENT = 'app/(dashboard)/stock/count/[id]/CountClient.tsx'
const PRODUCT_FORM = 'app/(dashboard)/products/ProductForm.tsx'
const SIZE_EDITOR = 'components/products/SizeEditor.tsx'

const prod = (id, is_active, extra = {}) => ({ id, name: `เสื้อทดสอบ ${id}`, sku: `T-${id}`, barcode: null, stock_qty: 0, is_active, ...extra })

export default async function (t) {
  installTsxHooks()
  const lib = await t.load('lib/products.ts')

  t.test('isClosedForSale: false และค่าว่างจากระบบเดิม = ปิดขาย (เหมือนตัวกรอง is_active = true เดิม)', () => {
    t.eq(lib.isClosedForSale({ is_active: true }), false)
    t.eq(lib.isClosedForSale({ is_active: false }), true)
    t.eq(lib.isClosedForSale({ is_active: null }), true, 'null = ปิดขาย')
    t.eq(lib.isClosedForSale({}), true, 'ไม่มีค่า = ปิดขาย')
  })

  t.test('openFirst: ที่เปิดขายขึ้นก่อน คงลำดับเดิมในแต่ละกลุ่ม ไม่แก้ array เดิม', () => {
    const list = [prod('a', false), prod('b', true), prod('c', null), prod('d', true), prod('e', false)]
    const copy = list.slice()
    t.eq(lib.openFirst(list).map(p => p.id), ['b', 'd', 'a', 'c', 'e'])
    t.eq(list, copy, 'array เดิมไม่ถูกแก้')
    const allOpen = [prod('x', true), prod('y', true)]
    t.ok(lib.openFirst(allOpen) === allOpen, 'ไม่มีตัวปิดขาย = คืนรายการเดิม (ไม่สร้างใหม่)')
    t.eq(lib.openFirst([]), [])
  })

  t.test('สแกนรหัสที่ซ้ำกันจากระบบเดิม (ตัวปิดขาย + ตัวเปิดขาย) → ได้ตัวที่เปิดขาย ; รหัสของตัวปิดขายอย่างเดียว → เจอ (เดิม "ไม่พบสินค้า")', async () => {
    const { findByCode } = await t.load('lib/barcode.ts')
    const list = [prod('old', false, { barcode: '8850000000011' }), prod('new', true, { barcode: '8850000000011' }), prod('only', false, { sku: 'CLOSED-1' })]
    t.eq(findByCode(lib.openFirst(list), '8850000000011')?.id, 'new')
    t.eq(findByCode(lib.openFirst(list), 'closed-1')?.id, 'only')
    t.eq(lib.findByCodeOpenFirst(list, '8850000000011')?.id, 'new')
    t.eq(lib.findByCodeOpenFirst(list, 'closed-1')?.id, 'only', 'รหัสของตัวปิดขายอย่างเดียว → เจอ')
    t.eq(lib.findByCodeOpenFirst(list, 'ไม่มีรหัสนี้'), undefined)
    t.eq(lib.findByCodeOpenFirst([], 'T-a'), undefined)
  })

  t.test('findByCodeOpenFirst: บาร์โค้ดของตัวปิดขายที่ตรงกับ SKU ของตัวเปิดขาย (ข้อมูลเก่าก่อน fix-02) → ได้ตัวที่เปิดขาย', async () => {
    const { findByCode } = await t.load('lib/barcode.ts')
    // ตัวเปิดขาย B: SKU 885123 ไม่มีบาร์โค้ด ; ตัวปิดขาย A: บาร์โค้ด 885123 สต๊อก 0
    const list = [prod('B', true, { sku: '885123' }), prod('A', false, { barcode: '885123' })]
    t.eq(findByCode(lib.openFirst(list), '885123')?.id, 'A', 'findByCode เทียบบาร์โค้ดทั้งรายการก่อน → ตัวปิดขายชนะ (บัคที่รีวิวเจอ)')
    t.eq(lib.findByCodeOpenFirst(list, '885123')?.id, 'B', 'หาในตัวที่เปิดขายครบก่อน → ได้ตัวที่เปิดขาย')
    t.eq(lib.findByCodeOpenFirst(list.slice().reverse(), '885123')?.id, 'B', 'ไม่ขึ้นกับลำดับรายการ')
    t.eq(lib.findByCodeOpenFirst(list, ' 885123 ')?.id, 'B', 'ตัดช่องว่างหัวท้ายเหมือนเดิม')
    // ภายในตัวที่เปิดขาย: บาร์โค้ดยังมาก่อน SKU เหมือนเดิม
    const open2 = [prod('C', true, { sku: '777' }), prod('D', true, { barcode: '777' })]
    t.eq(lib.findByCodeOpenFirst(open2, '777')?.id, 'D', 'ตัวเปิดขายด้วยกัน: บาร์โค้ดก่อน SKU (เหมือน findByCode)')
    t.eq(lib.findByCodeOpenFirst(open2, '777'), findByCode(open2, '777'), 'ไม่มีตัวปิดขาย = ผลเท่ากับ findByCode')
    // ค่าว่างจากระบบเดิม (is_active = null) = ปิดขาย → มาทีหลัง
    const nulls = [prod('N', null, { barcode: 'X-1' }), prod('O', true, { sku: 'X-1' })]
    t.eq(lib.findByCodeOpenFirst(nulls, 'x-1')?.id, 'O')
  })

  t.test('showInNotCounted: รายการ "ยังไม่นับ" มีตัวปิดขายเฉพาะที่ยังมีสต๊อก (รวมติดลบค้าง)', () => {
    t.eq(lib.showInNotCounted({ is_active: true, stock_qty: 0 }), true, 'เปิดขาย สต๊อก 0')
    t.eq(lib.showInNotCounted({ is_active: false, stock_qty: 5 }), true, 'ปิดขาย ยังมี 5')
    t.eq(lib.showInNotCounted({ is_active: false, stock_qty: -2 }), true, 'ปิดขาย ติดลบค้าง')
    t.eq(lib.showInNotCounted({ is_active: false, stock_qty: 0 }), false, 'ปิดขาย สต๊อก 0 ไม่รกรายการ (ยังสแกน/ค้นหานับได้)')
    t.eq(lib.showInNotCounted({ is_active: null, stock_qty: 0 }), false)
  })

  t.test('หน้ารับ-จ่ายสต๊อก: ดึงสินค้าที่ปิดขายด้วย (ไม่รวมไซส์ที่เลิกใช้) + ป้าย "ปิดขาย" + สแกน/ค้นหาจากรายการที่เปิดขายขึ้นก่อน', () => {
    const page = t.readText(STOCK_PAGE)
    const q = /supabase\.from\('products'\)([\s\S]*?)\.range\(from, to\)\)/.exec(page)?.[1] ?? ''
    t.ok(q.includes(".select('id, name, sku, barcode, size, color, stock_qty, is_active')"), 'ดึง is_active มาด้วย')
    t.ok(q.includes(".eq('is_archived', false)"), 'ไซส์ที่เลิกใช้ยังไม่แสดง')
    t.ok(!q.includes(".eq('is_active', true)"), 'ไม่กรองเฉพาะที่เปิดขายแล้ว')
    const c = t.readText(STOCK_CLIENT)
    t.ok(c.includes('const ordered = useMemo(() => openFirst(products), [products])'), 'เรียงที่เปิดขายขึ้นก่อน')
    t.ok(!/findByCode\(products,/.test(c), 'สแกน/Enter ใช้รายการที่เรียงแล้ว (ไม่ใช่ products ตรงๆ)')
    t.eq((c.match(/findByCodeOpenFirst\(ordered,/g) ?? []).length, 3, 'ค้นหา + Enter + กล้อง ใช้ findByCodeOpenFirst')
    t.ok(!/\bfindByCode\(/.test(c), 'ไม่มี findByCode ตรงๆ เหลือ (บาร์โค้ดตัวปิดขายจะชนะ SKU ตัวเปิดขาย)')
    t.ok(c.includes("import { findByCodeOpenFirst, isClosedForSale, openFirst } from '@/lib/products'"))
    t.ok(/if \(!q\) return ordered/.test(c), 'ไม่ได้พิมพ์ค้นหา: ที่ปิดขายอยู่ท้ายรายการ')
    t.eq((c.match(/>ปิดขาย<\/span>/g) ?? []).length, 2, 'ป้ายในรายการ + ในกล่องสินค้าที่เลือก')
    t.ok(c.includes('สินค้านี้ปิดขายอยู่ (ไม่ขึ้นหน้าขาย) — รับ-จ่าย/ปรับยอดสต๊อกได้ตามปกติ'))
    t.ok(c.includes('is_active: boolean | null'), 'ชนิดข้อมูลมี is_active')
  })

  t.test('หน้าตรวจนับ: นับสินค้าที่ปิดขายได้ + is_active จริง (เดิมใส่ true ตายตัว) + ไม่ส่งราคาทุนให้ผู้ไม่มีสิทธิ์', () => {
    const page = t.readText(COUNT_PAGE)
    const q = /supabase\.from\('products'\)([\s\S]*?)\.range\(from, to\)\)/.exec(page)?.[1] ?? ''
    t.ok(!q.includes(".eq('is_active', true)"), 'ไม่กรองเฉพาะที่เปิดขาย')
    t.ok(q.includes(".eq('is_archived', false)"), 'ไซส์ที่เลิกใช้ยังไม่ดึง')
    t.ok(q.includes("'id, group_id, name, sku, barcode, size, color, category_id, stock_qty, is_active')"), 'ไม่ดึงราคาทุนจากตารางเลย (fix-38: อ่านตรงไม่ได้)')
    t.ok(page.includes(': showCost ? await withProductCosts(supabase, loadRows(), r => [r.id])'), 'มีสิทธิ์: อ่านทุนผ่าน product_costs')
    t.ok(page.includes(': { rows: await loadRows(), costs: null }'), 'ไม่มีสิทธิ์: ไม่เรียกอ่านทุนเลย')
    t.ok(page.includes("const showCost = session.role === 'admin' || session.permissions.reports"), 'กติกาสิทธิ์เดิม')
    t.ok(page.includes('cost_price: costs?.get(r.id) ?? 0,'), 'ไม่มีสิทธิ์ = 0')
    t.ok(page.includes('is_active: r.is_active === true,'), 'ค่าว่าง = ปิดขาย')
    t.ok(page.includes('showCost={showCost}'))
    const c = t.readText(COUNT_CLIENT)
    t.ok(c.includes('is_active: p.is_active, //'), 'itemFromInfo ใช้ค่าจริง')
    t.ok(!/^\s+is_active: true,\s*$/m.test(c), 'ไม่มี is_active: true ตายตัวแล้ว')
    t.ok(c.includes('is_active: it.is_active,'), 'infoFromItem ส่งต่อค่าจริง')
    t.ok(c.includes('return openFirst(extra.length > 0 ? products.concat(extra) : products)'), 'สแกนรหัสซ้ำได้ตัวที่เปิดขายก่อน')
    t.ok(c.includes('const target = findByCodeOpenFirst(scanPool, raw) ??'), 'Enter ใช้ findByCodeOpenFirst')
    t.ok(c.includes('const p = findByCodeOpenFirst(scanPool, code)'), 'กล้องใช้ findByCodeOpenFirst')
    t.ok(!/\bfindByCode\(/.test(c), 'ไม่มี findByCode ตรงๆ เหลือ')
    t.ok(c.includes('!countedIds.has(p.id) && showInNotCounted(p)'), 'รายการ "ยังไม่นับ"')
    t.ok(c.includes('closed: isClosedForSale(p),') && c.includes('closed: isOpen && !it.is_archived && isClosedForSale(it),'), 'ป้ายในแถว เฉพาะรอบที่ยังเปิด (ไซส์ที่เลิกใช้มีข้อความของมันเอง)')
    t.ok(c.includes('{r.closed && <span className="chip-outline ml-1.5 align-middle text-amber-800">ปิดขาย</span>}'))
  })

  t.test('ฟอร์มสินค้า: ข้อความ "มีประวัติ" บอกเหตุผล "อยู่ในรอบตรวจนับที่ยังเปิด" ด้วย (fix-22 นับเป็นประวัติ)', () => {
    const f = t.readText(PRODUCT_FORM)
    t.ok(f.includes('`รายการเดิม (SKU ${old.sku}) เคยขาย/รับ-จ่ายสต๊อก หรืออยู่ในรอบตรวจนับที่ยังเปิดอยู่ — กำหนดไซส์ให้รายการนี้แทนการเอาออก`'))
    t.ok(!f.includes('เคยขายหรือรับ-จ่ายสต๊อกแล้ว — กำหนดไซส์'), 'ไม่เหลือข้อความเดิมที่บอกเหตุผลไม่ครบ')
    const z = t.readText(SIZE_EDITOR)
    t.ok(z.includes('มีประวัติ (หรืออยู่ในรอบตรวจนับที่ยังเปิด): จะเก็บไว้ใน "ไซส์ที่เลิกใช้"'))
  })
}
