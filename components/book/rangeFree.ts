// ===== หน้าจองออนไลน์: ชุดที่ "ว่างตลอดช่วง" (pure — ไม่มี hook ไม่เรียกเน็ต) =====
// 11/12/2569 (fix-25 · R1-C16): ปฏิทินรายวันนับว่าวันนั้นว่างกี่ตัว แต่ตอนส่งคำขอ ฐานข้อมูลต้องการ "ตัวเดียวกัน" ที่ว่างทุกวันในช่วง
//   เช่น ชุด 2 ตัว: ตัวที่ 1 ติดจองต้นช่วง ตัวที่ 2 ติดจองท้ายช่วง → ทุกวันว่าง 1 ตัว แต่ไม่มีตัวไหนว่างตลอด → ส่งคำขอไม่ผ่าน
//   หลังรัน supabase-fix-25 ใช้ rental_public_range_free (ตรงกับที่ส่งคำขอได้จริง)
//   ยังไม่รัน → ใช้ค่า available ของ rental_public_catalog แทน (บอกได้แน่แค่ "ไม่มีตัวว่าง" ; ว่าง = ใช้ผลรายวันตามเดิม)
import { sizeKey, type PublicCatalog, type RentalSize } from '@/lib/rental'

/** ผล rental_public_range_free → จำนวนชิ้นที่ว่างตลอดช่วง แยกตาม sizeKey (ไซส์ที่ไม่มีในผล = 0) ; ตอบผิดรูป → null */
export function parseRangeFree(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const sizes = (raw as { sizes?: unknown }).sizes
  if (!Array.isArray(sizes)) return null
  const out: Record<string, number> = {}
  for (const s of sizes) {
    if (!s || typeof s !== 'object') continue
    const o = s as { size?: unknown; free?: unknown }
    const size = typeof o.size === 'string' ? o.size : null
    const free = Number(o.free)
    if (!Number.isFinite(free)) continue
    const k = sizeKey(size)
    out[k] = (out[k] ?? 0) + Math.max(0, Math.floor(free))
  }
  return out
}

/** จำนวนที่ว่างตลอดช่วงของไซส์ที่ขอ จากผลแบบแม่นยำ (rental_public_range_free) */
export function exactFree(map: Record<string, number>, size: RentalSize): number {
  return map[sizeKey(size)] ?? 0
}

/**
 * ทางสำรองตอนยังไม่รัน fix-25: rental_public_catalog (ค้นด้วยรหัสชุด + ไซส์ + วันรับ/คืน) → ชุดนี้ available = false = ไม่มีตัวว่างตลอดช่วงแน่นอน (0)
 * ว่าง/ไม่พบชุดในผล/ยังไม่รู้ → null (ไม่รู้ — ใช้ผลรายวันตามเดิม ฐานข้อมูลตรวจซ้ำตอนส่งคำขออยู่แล้ว)
 */
export function catalogFallbackFree(catalog: PublicCatalog, itemId: string): number | null {
  const it = catalog.items.find(i => i.id === itemId)
  return it && it.available === false ? 0 : null
}

export type RangeLineState = 'ok' | 'full' | 'short' | 'unknown'

/**
 * รวมผลรายวัน (ขั้นต่ำของทุกวันในช่วง) กับจำนวนที่ว่างตลอดช่วง → สถานะของรายการ
 * split = ผลรายวันบอกว่าพอ แต่ไม่มีตัวที่ว่างตลอดช่วงพอ (ต้องบอกลูกค้าให้เลื่อนวัน ไม่ใช่ "ไม่ว่าง" เฉยๆ)
 */
export function combineRangeCheck(
  dayMin: number | null, rangeFree: number | null, need: number,
): { state: RangeLineState; free: number | null; split: boolean } {
  const n = Math.max(1, need)
  if (dayMin === null && rangeFree === null) return { state: 'unknown', free: null, split: false }
  const free = dayMin === null ? (rangeFree as number) : rangeFree === null ? dayMin : Math.min(dayMin, rangeFree)
  const split = rangeFree !== null && dayMin !== null && rangeFree < dayMin && rangeFree < n
  if (free <= 0) return { state: 'full', free: 0, split }
  if (free < n) return { state: 'short', free, split }
  return { state: 'ok', free, split: false }
}

/** ข้อความหน้าชุด เมื่อว่างรายวันแต่ไม่มีตัวที่ว่างตลอดช่วงพอ ; ไม่ติดเรื่องนี้ → null */
export function rangeSplitText(sizeText: string, rangeFree: number | null, dayMin: number | null, needed: number): string | null {
  if (rangeFree === null) return null
  const n = Math.max(1, needed)
  if (rangeFree >= n) return null
  if (dayMin !== null && rangeFree >= dayMin) return null // ผลรายวันบอกเหตุผลไว้แล้ว
  if (dayMin === null) {
    // ปฏิทินรายวันยังโหลดไม่ได้ — บอกตามจำนวนที่ว่างตลอดช่วง
    return rangeFree <= 0
      ? `ไซส์ ${sizeText} ไม่ว่างในช่วงนี้ — ลองเลือกวันอื่นหรือไซส์อื่น`
      : `ไซส์ ${sizeText} ว่างแค่ ${rangeFree} ตัวในช่วงนี้ (มีในรายการจองแล้ว ${n - 1} ตัว)`
  }
  if (rangeFree <= 0) {
    return `ไซส์ ${sizeText} ไม่มีตัวที่ว่างตลอดช่วงนี้ (ว่างสลับวันกัน) — ลองเลื่อนวันรับ/คืน หรือเลือกไซส์อื่น`
  }
  return `ไซส์ ${sizeText} ว่างตลอดช่วงนี้แค่ ${rangeFree} ตัว (มีในรายการจองแล้ว ${n - 1} ตัว) — ลองเลื่อนวันรับ/คืน หรือเลือกไซส์อื่น`
}
