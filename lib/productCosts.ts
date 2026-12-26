import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/fetchAllRows'
import { thaiError } from '@/lib/format'
import { isMigrationMissing } from '@/lib/migration'

// ===== ราคาทุน (supabase-fix-38-newcute-read.sql) =====
// คอลัมน์ products.cost_price อ่านตรงไม่ได้แล้ว — อ่านผ่าน product_costs() ซึ่งตรวจสิทธิ์ "สินค้า" หรือ "รายงาน" ในฐานข้อมูล
// ห้ามใส่ cost_price ใน .select() ของตาราง products อีก (ฐานข้อมูลตอบ permission denied ทั้งคำขอ)
// ฐานข้อมูลที่ยังไม่ได้รันไฟล์นั้น ไม่มีฟังก์ชันนี้ → อ่านจากตารางแบบเดิม

type Row = { id: string; cost_price: number | string | null }

function toCost(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/** ราคาทุนของสินค้าทุกตัว (รหัสสินค้า → บาท) ; อ่านไม่ได้ = โยน error ไม่คืนค่าว่างเงียบ ๆ (ทุน 0 = มูลค่าสต๊อกผิด) */
export async function loadProductCosts(supabase: SupabaseClient): Promise<Map<string, number>> {
  const res = await supabase.rpc('product_costs')
  if (!res.error) {
    const data: unknown = res.data
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('อ่านราคาทุนไม่สำเร็จ กรุณาโหลดหน้าใหม่')
    return new Map(Object.entries(data as Record<string, unknown>).map(([id, v]) => [id, toCost(v)]))
  }
  if (!isMigrationMissing(res.error)) throw new Error(thaiError(res.error))
  // แนบ signal = Next ไม่เอาคำตอบเดิมของคำขอหน้าตาเดียวกันมาใช้ซ้ำในหน้าเดียวกัน (อ่านทุนรอบสองต้องได้ของใหม่จริง)
  const rows = await fetchAllRows<Row>((from, to) => supabase
    .from('products')
    .select('id, cost_price')
    .order('id')
    .range(from, to)
    .abortSignal(new AbortController().signal))
  return new Map(rows.map(r => [r.id, toCost(r.cost_price)]))
}

/**
 * โหลดรายการพร้อมราคาทุน (ยิงคู่กัน) — idsOf = รหัสสินค้าที่อยู่ในแถวนั้น
 * สินค้าที่เพิ่งเพิ่มระหว่างสองคำขอจะยังไม่มีทุนในชุดแรก → อ่านทุนใหม่อีกครั้ง ไม่ปล่อยให้โชว์/ส่งออกเป็น 0
 */
export async function withProductCosts<T>(
  supabase: SupabaseClient, load: Promise<T[]>, idsOf: (row: T) => string[],
): Promise<{ rows: T[]; costs: Map<string, number> }> {
  const [rows, first] = await Promise.all([load, loadProductCosts(supabase)])
  const missing = rows.some(r => idsOf(r).some(id => !first.has(id)))
  return { rows, costs: missing ? await loadProductCosts(supabase) : first }
}
