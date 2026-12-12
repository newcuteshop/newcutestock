// ===== ร้านผังงานแต่ง: ตัวช่วยเรียก RPC + แปลข้อผิดพลาด (ฝั่งเบราว์เซอร์) =====
// หลักเดียวกับร้านเช่า/b.oncloud: สร้างใหม่ส่ง client_id เดิมทุกครั้งที่ลองซ้ำ · แก้ไขส่ง updated_at (ผังส่ง rev) ที่โหลดมา
// "ไม่รู้ผล" (เน็ตหลุด/หมดเวลา) → อ่านข้อมูลจริงก่อนบอกผู้ใช้ ห้ามบอก "บันทึกแล้ว" ถ้าเซิร์ฟเวอร์ยังไม่ยืนยัน
import { isMigrationMissing } from '@/lib/migration'
import type { BrowserSupabase } from '@/lib/products'
import { FIX12_MISSING_MSG } from '@/lib/seating'
import { callRpc, type RpcResult } from '@/components/rental/booking/rpc'
import { rentalErrorText } from '@/components/rental/money/moneyRows'

export { saveRecord, isVersionConflictText, copyText, type SaveOutcome } from '@/components/wedding/settings/wedRpc'
export { UNSURE_MSG, serverAnswered, type RpcResult } from '@/components/rental/booking/rpc'

/** เรียก RPC ของร้านนี้ (หมดเวลา 30 วินาที) — ไม่ throw ; answered = เซิร์ฟเวอร์ตอบจริง */
export function seatRpc(sb: BrowserSupabase, fn: string, args: Record<string, unknown> = {}, timeoutMs?: number): Promise<RpcResult> {
  return callRpc(sb, fn, args, timeoutMs)
}

/** ข้อความผิดพลาดภาษาไทย — ยังไม่รัน fix-12 → บอกไฟล์ที่ต้องรัน ; ข้อความไทยจาก RPC ใช้ตามเดิม */
export function seatErrorText(err: unknown): string {
  if (isMigrationMissing(err)) return FIX12_MISSING_MSG
  if (err && typeof err === 'object') {
    const msg = (err as { message?: unknown }).message
    // ข้อความ raise exception ภาษาไทยของ RPC ร้านนี้ (ทุกรหัส) — บอกผู้ใช้ตรงๆ ชัดกว่าข้อความกลาง
    if (typeof msg === 'string' && /[฀-๿]/.test(msg) && !/^\s*(TypeError|Error):/.test(msg)) return msg.trim()
  }
  return rentalErrorText(err, FIX12_MISSING_MSG)
}

/** ฐานข้อมูลยังไม่มีระบบร้านผังงานแต่ง (ยังไม่ได้รัน supabase-fix-12-seating.sql) */
export function seatMissing(err: unknown): boolean {
  return isMigrationMissing(err)
}

/** ถูกปฏิเสธเพราะเครื่องอื่นบันทึกผังก่อน (rev ไม่ตรง) */
export function isLayoutConflict(err: unknown): boolean {
  const msg = err && typeof err === 'object' ? (err as { message?: unknown }).message : err
  return typeof msg === 'string' && /ผังนี้ถูกแก้ไขจากเครื่องอื่น/.test(msg)
}

/**
 * ลบโต๊ะที่ยังมีแขกนั่ง: seat_save_layout / seat_apply_venue ตอบ hint 'unassign_required:N' → N (จำนวนกลุ่มแขก)
 * ไม่ใช่กรณีนี้ → null
 */
export function unassignRequired(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null
  const hint = (err as { hint?: unknown }).hint
  const m = typeof hint === 'string' ? /unassign_required:(\d+)/.exec(hint) : null
  return m ? Number(m[1]) : null
}

/**
 * ลบโต๊ะที่มีแขก + เก้าอี้ที่แขกโต๊ะอื่นเลือกไว้จะหายไปในการบันทึกเดียวกัน (fix-14): hint 'unassign_required:N;chairs:M' → M
 * ไม่มีส่วน chairs → 0
 */
export function unassignChairs(err: unknown): number {
  if (!err || typeof err !== 'object') return 0
  const hint = (err as { hint?: unknown }).hint
  const m = typeof hint === 'string' ? /unassign_required:\d+;chairs:(\d+)/.exec(hint) : null
  return m ? Number(m[1]) : 0
}

/**
 * แก้ผังจนเก้าอี้ที่แขกเลือกไว้หายไป (ลดที่นั่ง/ปิดเลขที่นั่ง/เปลี่ยนรูปทรง — fix-14): hint 'seat_clear_required:N' → N (จำนวนกลุ่มแขก)
 * ไม่ใช่กรณีนี้ → null
 */
export function seatClearRequired(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null
  const hint = (err as { hint?: unknown }).hint
  const m = typeof hint === 'string' ? /seat_clear_required:(\d+)/.exec(hint) : null
  return m ? Number(m[1]) : null
}

/** seat_assign: มีแขกกลุ่มอื่นเลือกเก้าอี้ตัวนี้ไปแล้ว (fix-14 hint 'chair_taken') */
export function isChairTaken(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { hint?: unknown }).hint === 'chair_taken'
}

/** ข้อความของ fix-28 "โต๊ะ X ที่นั่งไม่พอ: จะมี N คน (นั่งได้ M) …" (saveRecord ส่งต่อแค่ข้อความ ไม่มี hint) */
const OVER_CAPACITY_RE = /^\s*โต๊ะ .*ที่นั่งไม่พอ(แล้ว)?: จะมี \d+ คน/

/**
 * seat_save_party (ส่ง table_id) / seat_walkin ลงโต๊ะ: โต๊ะปลายทางจะเกินที่นั่ง (fix-28 hint 'over_capacity') — 12/12/2569
 * รับ error ของ RPC (ดู hint) หรือข้อความที่แปลแล้ว ; ฐานข้อมูลยังไม่รัน fix-28 = ไม่มีกรณีนี้ (บันทึกได้แบบเดิม)
 */
export function isSeatOverCapacity(err: unknown): boolean {
  if (typeof err === 'string') return OVER_CAPACITY_RE.test(err)
  return !!err && typeof err === 'object' && (err as { hint?: unknown }).hint === 'over_capacity'
}

/** seat_checkin แก้จำนวน: เครื่องอื่นเพิ่งยกเลิกเช็คอินกลุ่มนี้ (fix-28 hint 'not_checked_in') — 12/12/2569 */
export function isNotCheckedIn(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { hint?: unknown }).hint === 'not_checked_in'
}
