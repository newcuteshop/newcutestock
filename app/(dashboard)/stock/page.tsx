import { createClient } from '@/lib/supabase/server'
import { requirePermission } from '@/lib/auth/permissions'
import { thaiError } from '@/lib/format'
import { fetchAllRows } from '@/lib/fetchAllRows'
import ExportMovementsButton from '@/components/pos/ExportMovementsButton'
import StockClient, { type MoveType, type StockProduct, type StockMovementRow } from './StockClient'

// ?action=in|out|adjust|return เลือกประเภทรายการให้ตั้งแต่เปิดหน้า (ค่าเริ่มต้น = รับเข้า)
function parseAction(raw: string | string[] | undefined): MoveType {
  const v = Array.isArray(raw) ? raw[0] : raw
  return v === 'out' || v === 'adjust' || v === 'return' ? v : 'in'
}

export default async function StockPage({ searchParams }: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  await requirePermission('stock')
  const supabase = createClient()
  const initialType = parseAction(searchParams?.action)

  // สินค้าเกิน 1,000 รายการ (หลายไซส์/สี) ต้องดึงทีละหน้า ไม่งั้นสแกนตัวที่เกินแล้วขึ้น "ไม่พบสินค้า"
  // 11/12/2569: รวมสินค้าที่ "ปิดขาย" ด้วย (StockClient ติดป้าย + เรียงไว้ท้าย) — เดิมกรอง is_active = true
  //   สต๊อกที่ค้างบนสินค้าที่ปิดขายจึงปรับยอด/รับคืนไม่ได้เลย ทั้งที่ข้อความตอนลบสินค้า/เอาไซส์ออกบอกให้มาปรับที่เมนูนี้
  //   ไซส์ที่เลิกใช้ (is_archived) ยังไม่แสดงเหมือนเดิม (นำกลับมาใช้ได้ที่หน้าแก้ไขสินค้า)
  const [products, movementsRes] = await Promise.all([
    fetchAllRows<StockProduct>((from, to) => supabase.from('products')
      .select('id, name, sku, barcode, size, color, stock_qty, is_active')
      .eq('is_archived', false)
      .order('name')
      .order('id')
      .range(from, to)),
    supabase.from('stock_movements')
      .select('id, type, qty, qty_before, qty_after, note, created_at, products(name, sku, size, color)')
      .order('created_at', { ascending: false })
      .limit(100),
  ])

  if (movementsRes.error) throw new Error(thaiError(movementsRes.error))

  const movements = (movementsRes.data ?? []) as unknown as StockMovementRow[]

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-title">รับ-จ่ายสต๊อก</h1>
          <p className="page-subtitle">บันทึกการเคลื่อนไหวของสินค้า</p>
        </div>
        {/* ส่งออกประวัติทั้งช่วงวันที่เป็น CSV (หน้านี้บังคับสิทธิ์ stock อยู่แล้ว ซึ่ง RPC ส่งออกยอมรับ) */}
        <div className="page-actions">
          <ExportMovementsButton />
        </div>
      </div>
      <StockClient products={products} movements={movements} initialType={initialType} />
    </div>
  )
}
