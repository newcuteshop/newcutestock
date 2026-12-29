// ===== ร้านเช่ารถ: โหลดค่าที่หลายหน้าใช้ร่วมกัน (หน้าเลือกร้าน /select, layout หลังร้าน /cars/*) =====
// รับ supabase client จากผู้เรียก (server: lib/supabase/server · client: lib/supabase/client) แบบเดียวกับ loadWeddingBrand
// ไม่ throw เด็ดขาด: อ่านไม่ได้ (ยังไม่รันไฟล์ SQL ของร้านนี้ / ไม่มีสิทธิ์ / เน็ตหลุด) → ค่าเริ่มต้น/null
// ไม่มี 'use client' และไม่ import ของฝั่งเซิร์ฟเวอร์ — ชื่อไฟล์บอกว่าใช้หลักๆ ใน server component
import type { ShopSupabase } from '@/lib/shop'
import { MODEL_PHOTO_DIR } from '@/lib/carModelPhotos'
import { CAR_PUBLIC_BUCKET, DEFAULT_CAR_SHOP_NAME, carShopName } from '@/lib/cars'

/** ลิงก์รูปในถัง car-public (โลโก้ร้าน / รูปรถ) — รูปบัตร รูปรับ-คืนรถ สลิป อยู่ถังส่วนตัว car-files ห้ามใช้ฟังก์ชันนี้
 *  path = '<โฟลเดอร์>/<ไฟล์>' ; path ว่าง/ใช้ไม่ได้ → '' ; เป็นลิงก์ http(s) อยู่แล้ว → ตามนั้น */
export function carPublicUrl(path: string | null | undefined): string {
  const raw = String(path ?? '').trim()
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw)) {
    try {
      return new URL(raw).toString()
    } catch {
      return ''
    }
  }
  if (raw.startsWith(MODEL_PHOTO_DIR)) return raw // รูปตัวอย่างตามรุ่น อยู่ในเว็บนี้เอง
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '')
  // ได้ path แบบเต็มของ storage มา ('/storage/v1/object/public/...') → ต่อท้ายโดเมนเลย
  if (raw.startsWith('/storage/v1/object/public/')) return `${base}${raw}`
  const encoded = raw
    .replace(new RegExp(`^/?${CAR_PUBLIC_BUCKET}/`), '')
    .split('/')
    .filter(part => part !== '' && part !== '.' && part !== '..')
    .map(part => encodeURIComponent(part))
    .join('/')
  return encoded ? `${base}/storage/v1/object/public/${CAR_PUBLIC_BUCKET}/${encoded}` : ''
}

const isRow = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/**
 * ชื่อร้าน + ลิงก์โลโก้ร้าน (car_brand() → {shop_name, logo_path}) ในคำขอเดียว — ใช้กับเมนูหลังร้าน / หน้าเลือกร้าน / ไอคอนแท็บ
 * ไม่มีสิทธิ์/อ่านไม่ได้ = ชื่อเริ่มต้น + ไม่มีโลโก้ ('' = ใช้สัญลักษณ์ CarMark)
 * ไม่แคชข้ามคำขอ: อัปโหลดโลโก้ใหม่ (ชื่อไฟล์ใหม่ทุกครั้ง) แล้วหน้าตั้งค่าสั่ง router.refresh() → layout อ่านลิงก์ใหม่ทันที
 */
export async function loadCarBrand(supabase: ShopSupabase): Promise<{ shopName: string; logoUrl: string }> {
  try {
    const { data, error } = await supabase.rpc('car_brand')
    if (error || !isRow(data)) return { shopName: DEFAULT_CAR_SHOP_NAME, logoUrl: '' }
    const path = typeof data.logo_path === 'string' ? data.logo_path : ''
    return { shopName: carShopName(data.shop_name), logoUrl: carPublicUrl(path) }
  } catch {
    return { shopName: DEFAULT_CAR_SHOP_NAME, logoUrl: '' }
  }
}

/** ตัวเลขบนเมนู (car_badges() → {jobs, rentals, docs}) — jobs = งานส่ง/รับรถของวันนี้และที่เลยเวลา, rentals = จอง/สัญญาที่ต้องจัดการ, docs = เอกสารรถใกล้หมดอายุ ; อ่านไม่ได้ → null (ไม่แสดงตัวเลข) */
export async function loadCarBadges(supabase: ShopSupabase): Promise<{ jobs: number; rentals: number; docs: number } | null> {
  try {
    const { data, error } = await supabase.rpc('car_badges')
    if (error || !isRow(data)) return null
    const count = (v: unknown) => {
      const n = Number(v)
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
    }
    return { jobs: count(data.jobs), rentals: count(data.rentals), docs: count(data.docs) }
  } catch {
    return null
  }
}
