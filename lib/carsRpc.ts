// ===== ร้านเช่ารถ: เรียกฟังก์ชัน car_* ในฐานข้อมูลจากหน้าจอ + ข้อความผิดพลาดภาษาไทย =====
import { createClient } from '@/lib/supabase/client'
import { thaiError } from '@/lib/format'
import { isMigrationMissing } from '@/lib/migration'
import { CARS_MISSING_MSG } from '@/lib/cars'

const TIMEOUT_MS = 25_000
export type CarResult<T> = { ok: true; data: T } | { ok: false; error: string; stale: boolean; clash: boolean }

/** ข้อความผิดพลาดที่แสดงให้คนใช้อ่าน (ข้อความไทยจากฐานข้อมูลส่งต่อตรงๆ) */
export function carErrorText(err: unknown): string {
  if (isMigrationMissing(err)) return CARS_MISSING_MSG
  const msg = err && typeof err === 'object' && typeof (err as { message?: unknown }).message === 'string' ? (err as { message: string }).message : ''
  return /[ก-๙]/.test(msg) ? msg : thaiError(err)
}

/**
 * เรียก RPC ของร้านเช่ารถ — ไม่ throw ; ตัดเมื่อเกิน 25 วินาที
 * คำสั่งบันทึกทุกตัวส่งซ้ำได้ (id สร้างจากหน้าจอ) → กดใหม่หลังเน็ตหลุดไม่เกิดรายการซ้ำ ถ้าใช้ id เดิม
 * stale = มีคนแก้ไปก่อน (ให้โหลดใหม่) · clash = รถไม่ว่างช่วงนั้น
 */
export async function carRpc<T = unknown>(fn: `car_${string}`, args: Record<string, unknown> = {}): Promise<CarResult<T>> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  try {
    const { data, error } = await createClient().rpc(fn, args).abortSignal(ctl.signal)
    if (error) return { ok: false, error: ctl.signal.aborted ? 'เซิร์ฟเวอร์ตอบช้าเกินไป — กดอีกครั้งได้ ไม่เกิดรายการซ้ำ' : carErrorText(error), stale: error.code === 'CR409', clash: error.code === '23P01' }
    return { ok: true, data: data as T }
  } catch (err) {
    return { ok: false, error: ctl.signal.aborted ? 'เซิร์ฟเวอร์ตอบช้าเกินไป — กดอีกครั้งได้ ไม่เกิดรายการซ้ำ' : carErrorText(err), stale: false, clash: false }
  } finally {
    clearTimeout(timer)
  }
}
