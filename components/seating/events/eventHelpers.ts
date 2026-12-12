// ===== รายการงาน/สร้างงาน: ตัวช่วยล้วน (ไม่มี React/Next — ชุดทดสอบโหลดตรงได้) — 12/12/2569 ผลตรวจรอบ 3 =====
import type { SeatEvent, SeatEventSummary } from '@/lib/seating'

/**
 * 12/12/2569 (ผลตรวจรอบ 3) "จัดโต๊ะแล้ว X%" นับเฉพาะแขกที่ต้องมีที่นั่ง — กติกาเดียวกับทั้งแอป (seatEligible / seat_party_need):
 *   เช็คอินแล้ว หรือ (ไม่ได้ตอบไม่มา และไม่รอตรวจ) ; เดิมตัวหาร = แขกทุกกลุ่ม → มีคนตอบไม่มา = ไม่ถึง 100% ตลอดไป
 * ฐานข้อมูลยังไม่รัน supabase-fix-29 (ไม่มี seatable_parties) = คิดแบบเดิม ; มีแขกแต่ไม่มีใครต้องจัด = 100%
 */
export function assignedPct(e: Pick<SeatEventSummary, 'parties' | 'assigned_parties' | 'seatable_parties' | 'assigned_seatable'>): number {
  if (typeof e.seatable_parties === 'number' && typeof e.assigned_seatable === 'number') {
    if (e.seatable_parties <= 0) return e.parties > 0 ? 100 : 0
    // ยังเหลือคนไม่มีโต๊ะ = ไม่ขึ้น 100% (ปัดเศษ 99.6 → 100 ทำให้ดูเหมือนจัดครบแล้ว)
    if (e.assigned_seatable >= e.seatable_parties) return 100
    return Math.min(99, Math.round((e.assigned_seatable / e.seatable_parties) * 100))
  }
  return e.parties > 0 ? Math.round((e.assigned_parties / e.parties) * 100) : 0
}

/**
 * 12/12/2569 (รอบทวน) ช่องว่าง + อักขระที่มองไม่เห็นหัวท้าย ชุดเดียวกับ product_clean_text (fix-02) ที่ seat_json_text ใช้ตัดชื่อ/สถานที่
 * (\s ของ JS ไม่รวม U+0085, U+180E, U+200B–U+200F, U+202A–U+202E, U+2060–U+2064 — ใส่ไว้ครบ)
 */
const EDGE_JUNK = /^[\s\u0085\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]+|[\s\u0085\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]+$/g

export type CreatedFields = Pick<SeatEvent, 'name1' | 'name2' | 'event_date' | 'start_time' | 'venue_name' | 'venue_address' | 'map_url'>
const SOURCE_KEYS = ['venue_id', 'layout_linked', 'copy_from_event_id', 'copy_guests', 'room_w', 'room_d'] as const

/**
 * 12/12/2569 ฐานข้อมูลตอบ "สร้างไว้แล้ว" (already_saved — client_id เดิมจากที่กดครั้งก่อนแล้วไม่รู้ผล):
 * เทียบงานที่สร้างไว้กับข้อมูลที่ส่งครั้งนี้ — ตรงทุกช่อง = null (ไปหน้างานได้เลย) ; ไม่ตรง = ข้อความบอกช่องที่ยังไม่ถูกบันทึก
 * sent = ข้อมูลที่เคยส่งด้วย client_id นี้แล้วไม่รู้ผล (ผังเริ่มต้นเก็บในงานไม่ได้เทียบตรงๆ → ต่างจากครั้งก่อน = เตือน)
 */
export function alreadyCreatedNote(ev: CreatedFields, p: Record<string, unknown>, sent: readonly Record<string, unknown>[]): string | null {
  // ตัดหัวท้ายแบบเดียวกับฐานข้อมูล (EDGE_JUNK) ก่อน แล้วค่อยยุบช่องว่างข้างใน — เดิม trim() ของ JS ไม่ตัด zero-width
  //   ชื่อที่ก๊อปจาก LINE/Facebook ติด U+200B ท้าย = ฐานข้อมูลเก็บแบบตัดแล้ว → เทียบว่า "ต่าง" ทั้งที่ไม่ได้แก้อะไร (เตือนผิด)
  const norm = (v: unknown) => (typeof v === 'string' ? v.replace(EDGE_JUNK, '').replace(/\s+/g, ' ') || null : v ?? null)
  const FIELDS: [keyof CreatedFields, string][] = [
    ['name1', 'ชื่อบ่าวสาว'], ['name2', 'ชื่อบ่าวสาว'], ['event_date', 'วันงาน'], ['start_time', 'เวลาเริ่มงาน'],
    ['venue_name', 'ชื่อสถานที่'], ['venue_address', 'ที่อยู่'], ['map_url', 'ลิงก์แผนที่'],
  ]
  const diff: string[] = []
  for (const [k, label] of FIELDS) {
    if (!(k in p)) continue
    if (norm(ev[k]) !== norm(p[k]) && !diff.includes(label)) diff.push(label)
  }
  const srcOf = (o: Record<string, unknown>) => JSON.stringify(SOURCE_KEYS.map(k => o[k] ?? null))
  if (sent.some(o => srcOf(o) !== srcOf(p))) diff.push('ผังเริ่มต้น')
  if (diff.length === 0) return null
  return `งานนี้ถูกสร้างไว้แล้วตั้งแต่ที่กดครั้งก่อน (ตอนนั้นไม่รู้ผล) ด้วยข้อมูลครั้งก่อน — ${diff.join(', ')} ที่แก้ทีหลังยังไม่ถูกบันทึก`
    + ' (ระบบไม่สร้างงานซ้ำ) — เปิดงานแล้วแก้ที่แท็บ "สรุป & ตั้งค่างาน" > แก้ไข (ผังเริ่มต้น: แท็บผัง > ใช้ผังสถานที่)'
}
