// ===== ร้านผังงานแต่ง (แท็บแขก): อ่านแขกล่าสุดจากเซิร์ฟเวอร์ (ใช้ตรวจผลตอน "ไม่รู้ผล" ก่อนบอกผู้ใช้) =====
import type { BrowserSupabase } from '@/lib/products'
import { parseSeatChanges, type SeatParty } from '@/lib/seating'
import { seatRpc } from '@/components/seating/rpc'

/**
 * แขกรายนี้ถ้าถูกแก้หลัง since (ISO) — ใช้ seat_event_changes (เบากว่าโหลดทั้งงาน)
 * ไม่เปลี่ยน/อ่านไม่ได้ → null (ไม่ throw)
 */
export async function fetchPartyChangedSince(sb: BrowserSupabase, eventId: string, partyId: string, since: string): Promise<SeatParty | null> {
  const res = await seatRpc(sb, 'seat_event_changes', { p_id: eventId, p_since: since })
  if (!res.ok) return null
  const ch = parseSeatChanges(res.data)
  return ch?.parties.find(p => p.id === partyId) ?? null
}

/** ข้อความว่าง → null (ฐานข้อมูลเก็บ null แทนข้อความว่าง) */
export function textOrNull(s: string): string | null {
  const v = s.trim()
  return v === '' ? null : v
}

/** ช่องตัวเลขในฟอร์ม → จำนวนเต็มในช่วง ; ว่าง/ผิด → fallback */
export function intIn(s: string, min: number, max: number, fallback: number): number {
  const n = Number(String(s).trim())
  if (!Number.isFinite(n) || !Number.isInteger(n)) return fallback
  return Math.min(max, Math.max(min, n))
}
