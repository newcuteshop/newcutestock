// ===== ร้านผังงานแต่ง: โหลดค่าที่หลายหน้าใช้ร่วมกัน (หน้าเลือกร้าน /select, layout หลังร้าน /seating/*, หน้าแขก /seat/*) =====
// รับ supabase client จากผู้เรียก (แบบเดียวกับ lib/weddingServer.ts) — ไม่ throw เด็ดขาด:
// อ่านไม่ได้ (ยังไม่รัน supabase-fix-12-seating.sql / ไม่มีสิทธิ์ / เน็ตหลุด) → ค่าเริ่มต้น/null
import type { Metadata } from 'next'
import type { ShopSupabase } from '@/lib/shop'
import { isMigrationMissing } from '@/lib/migration'
import { DEFAULT_SEAT_SETTINGS, DEFAULT_SEATING_SHOP_NAME, parseSeatSettings, type SeatSettings } from '@/lib/seating'
import { seatPublicUrl } from '@/components/seating/storage'

/**
 * ชื่อร้าน + ลิงก์โลโก้ (seat_settings.shop_name, logo_path) ในคำขอเดียว — เมนูหลังร้าน / หน้าเลือกร้าน / ไอคอนแท็บ
 * อ่านจากตาราง (นโยบาย select = seat_staff()) — ไม่มีสิทธิ์/อ่านไม่ได้ = ชื่อเริ่มต้น + ไม่มีโลโก้ ('' = ใช้สัญลักษณ์ SeatingMark)
 * ไม่แคชข้ามคำขอ: อัปโหลดโลโก้ใหม่ (ชื่อไฟล์ใหม่ทุกครั้ง) แล้วหน้าตั้งค่าสั่ง router.refresh() → layout อ่านลิงก์ใหม่ทันที
 */
export async function loadSeatingBrand(sb: ShopSupabase): Promise<{ shopName: string; logoUrl: string }> {
  try {
    const { data, error } = await sb.from('seat_settings').select('shop_name, logo_path').limit(1).maybeSingle()
    if (error || !data) return { shopName: DEFAULT_SEATING_SHOP_NAME, logoUrl: '' }
    const row = data as Record<string, unknown>
    const name = typeof row.shop_name === 'string' ? row.shop_name.trim() : ''
    const path = typeof row.logo_path === 'string' ? row.logo_path : ''
    return { shopName: name || DEFAULT_SEATING_SHOP_NAME, logoUrl: seatPublicUrl(path) }
  } catch {
    return { shopName: DEFAULT_SEATING_SHOP_NAME, logoUrl: '' }
  }
}

/** ตัวเลขบนเมนู (seat_badges) — rsvp_review = คำตอบรับแบบเปิดที่รอตรวจ ; อ่านไม่ได้ → null (ไม่แสดงตัวเลข) */
export async function loadSeatingBadges(sb: ShopSupabase): Promise<{ rsvp_review: number } | null> {
  try {
    const { data, error } = await sb.rpc('seat_badges')
    if (error || !data || typeof data !== 'object') return null
    const n = Number((data as { rsvp_review?: unknown }).rsvp_review)
    return { rsvp_review: Number.isFinite(n) && n > 0 ? Math.floor(n) : 0 }
  } catch {
    return null
  }
}

/**
 * ตั้งค่าร้านทั้งชุด (seat_get_settings) — โหลดไม่ได้ = ค่าเริ่มต้น
 * missing = ฐานข้อมูลยังไม่ได้รัน supabase-fix-12-seating.sql (หน้าแสดง MigrationNotice + FIX12_MISSING_MSG)
 * error = ข้อผิดพลาดอื่น — หน้าตั้งค่าต้องไม่เปิดฟอร์มเมื่อมี error (กันบันทึกค่าเริ่มต้นทับค่าจริง)
 */
export async function loadSeatingSettings(
  sb: ShopSupabase,
): Promise<{ settings: SeatSettings; missing: boolean; error: unknown | null }> {
  try {
    const { data, error } = await sb.rpc('seat_get_settings')
    if (error) return { settings: { ...DEFAULT_SEAT_SETTINGS }, missing: isMigrationMissing(error), error }
    return { settings: parseSeatSettings(data), missing: false, error: null }
  } catch (err) {
    return { settings: { ...DEFAULT_SEAT_SETTINGS }, missing: isMigrationMissing(err), error: err }
  }
}

/**
 * ไอคอนแท็บของหน้าแขก /seat/* (generateMetadata ของหน้านั้นอ่านข้อมูลร้านอยู่แล้ว) = โลโก้ร้าน ; ไม่มีโลโก้ → undefined
 * (แบบเดียวกับ weddingTabIcons — ใส่ apple-icon เดิมกลับเพราะตั้ง icons แล้ว Next.js ไม่ใส่ไอคอนไฟล์ของแอปให้)
 */
export function seatingTabIcons(logoUrl: string): Metadata['icons'] | undefined {
  if (!logoUrl) return undefined
  return {
    shortcut: [{ url: logoUrl }],
    icon: [{ url: logoUrl }],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  }
}
