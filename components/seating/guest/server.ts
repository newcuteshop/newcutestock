// ===== ร้านผังงานแต่ง: โหลดข้อมูลหน้าแขกฝั่งเซิร์ฟเวอร์ (server component เท่านั้น) =====
// ห่อด้วย cache() ของ React → generateMetadata กับ page ในคำขอเดียวกันเรียกฐานข้อมูลครั้งเดียว (ข้ามคำขอไม่แชร์ — ข้อมูลต้องสด)
// ไม่ throw: ok:false + missing (ระบบยังไม่พร้อม) / ไม่ missing (เชื่อมต่อฐานข้อมูลไม่ได้ชั่วคราว)
// ไม่จำกัดจำนวนครั้ง: เปิดหน้าได้ต้องรู้ slug 122 บิตอยู่แล้ว และการค้นชื่อทำผ่าน /api/seat/search เท่านั้น
import { cache } from 'react'
import { SEAT_KEY_RE, type SeatPublicEvent, type SeatPublicParty } from '@/lib/seating'
import { absolutizeShopLogo, adminOrNull, callSeatPub } from './pubCore'
import { parsePubEvent, parsePubPartyResult } from './parse'

export type ServerLoad<T> = { ok: true; data: T } | { ok: false; missing: boolean }

/** ทำความสะอาด slug/โทเคนจาก URL (ตัวพิมพ์เล็ก ไม่มีช่องว่าง) */
export function cleanKey(raw: unknown): string {
  return String(raw ?? '').trim().toLowerCase()
}

export const getPubEvent = cache(async (slug: string): Promise<ServerLoad<SeatPublicEvent>> => {
  if (!SEAT_KEY_RE.test(slug)) return { ok: true, data: { state: 'not_found', shop: { name: '', logo_url: null } } }
  const r = await callSeatPub(adminOrNull(), 'seat_pub_event', { p_slug: slug })
  if (!r.ok) return { ok: false, missing: r.kind === 'missing' }
  const ev = parsePubEvent(absolutizeShopLogo(r.data))
  return ev ? { ok: true, data: ev } : { ok: false, missing: false }
})

export const getPubParty = cache(async (slug: string, token: string): Promise<ServerLoad<{ state: SeatPublicEvent['state']; party: SeatPublicParty | null }>> => {
  if (!SEAT_KEY_RE.test(slug)) return { ok: true, data: { state: 'not_found', party: null } }
  if (!SEAT_KEY_RE.test(token)) return { ok: true, data: { state: 'not_found', party: null } }
  const r = await callSeatPub(adminOrNull(), 'seat_pub_party', { p_slug: slug, p_token: token })
  if (!r.ok) return { ok: false, missing: r.kind === 'missing' }
  const p = parsePubPartyResult(r.data)
  return p ? { ok: true, data: p } : { ok: false, missing: false }
})
