// ===== ร้านผังงานแต่ง: เรียกฟังก์ชันหน้าแขก seat_pub_* ด้วย service role (ฝั่งเซิร์ฟเวอร์เท่านั้น) =====
// ใช้ร่วมกันโดยหน้า SSR (components/seating/guest/server.ts) และ API /api/seat/* — ห้าม import ในไฟล์ 'use client'
// seat_pub_* ให้สิทธิ์เฉพาะ service_role (supabase-fix-12-seating.sql §8.1) → ต้องผ่านเซิร์ฟเวอร์ของแอปเสมอ
// ไม่ throw: แยกผลเป็น ok / missing (ยังไม่รัน SQL หรือยังไม่ตั้ง env) / thai (ข้อความไทยจาก RPC) / unsure (ไม่ได้คำตอบ) / error
// ไม่ log ข้อมูลแขก — log แค่ชื่อฟังก์ชัน + รหัสข้อผิดพลาด
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isMigrationMissing } from '@/lib/migration'
import { seatPublicUrl } from '@/components/seating/storage'

export type PubFn = 'seat_pub_event' | 'seat_pub_search' | 'seat_pub_party' | 'seat_pub_rsvp' | 'seat_pub_rsvp_open'

export type PubCall =
  | { ok: true; data: unknown }
  | { ok: false; kind: 'missing' | 'thai' | 'unsure' | 'error'; message: string }

const THAI = /[฀-๿]/

// fetch ของ Next.js ฝั่งเซิร์ฟเวอร์แคชผลไว้ได้ (ตรวจแล้ว: เปลี่ยนงานเป็นฉบับร่างแล้วหน้าแขกยังได้ผลเดิม) → บังคับไม่แคชทุกคำขอ + หมดเวลา 15 วินาที
const noStoreFetch: typeof fetch = (input, init) => {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 15000)
  return fetch(input, { ...init, cache: 'no-store', signal: init?.signal ?? ctl.signal }).finally(() => clearTimeout(timer))
}

/**
 * service-role client สำหรับหน้าแขก หรือ null (ยังไม่ตั้ง env) — ตั้งค่าเหมือน createAdminClient (lib/supabase/admin.ts)
 * ต่างแค่ fetch แบบไม่แคช (ข้อมูลหน้าแขกต้องสดทุกครั้ง: ย้ายโต๊ะ/ปิดงานแล้วต้องเห็นทันที)
 */
export function adminOrNull(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  try {
    return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: noStoreFetch } })
  } catch {
    return null
  }
}

function logFail(fn: string, err: unknown) {
  const e = err && typeof err === 'object' ? (err as { code?: unknown; message?: unknown }) : null
  const code = e?.code ?? ''
  // ข้อความไทยจาก RPC (เช่น "ปิดรับการตอบรับแล้ว") ไม่มีข้อมูลแขก ; ข้อความอื่นตัดสั้น
  const msg = typeof e?.message === 'string' ? e.message.slice(0, 160) : String(err).slice(0, 160)
  console.error(`[seat-public] ${fn} failed`, String(code), msg)
}

export async function callSeatPub(admin: SupabaseClient | null, fn: PubFn, args: Record<string, unknown>): Promise<PubCall> {
  if (!admin) return { ok: false, kind: 'missing', message: '' }
  let data: unknown = null
  let err: unknown = null
  try {
    const res = await admin.rpc(fn, args)
    data = res.data
    err = res.error
  } catch (e) {
    err = e
  }
  if (!err) return { ok: true, data }
  if (isMigrationMissing(err)) {
    logFail(fn, err)
    return { ok: false, kind: 'missing', message: '' }
  }
  const e = err && typeof err === 'object' ? (err as { code?: unknown; message?: unknown }) : null
  const code = e && e.code !== null && e.code !== undefined ? String(e.code) : ''
  const message = typeof e?.message === 'string' ? e.message.trim() : ''
  // ข้อความไทยที่ตั้งใจส่งถึงแขก (P0001 จาก raise exception) — ไม่ต้อง log เป็นความผิดพลาดของระบบ
  if (code && THAI.test(message) && code !== '42501') return { ok: false, kind: 'thai', message: message.slice(0, 300) }
  logFail(fn, err)
  if (!code) return { ok: false, kind: 'unsure', message: '' }
  if (code === '42501') return { ok: false, kind: 'missing', message: '' }
  if (/^(08|40|53|57|58|XX)/.test(code)) return { ok: false, kind: 'unsure', message: '' }
  return { ok: false, kind: 'error', message: '' }
}

/** แปลงลิงก์โลโก้ร้าน ('/storage/v1/object/public/…' จาก RPC) เป็นลิงก์เต็มของ Supabase — แก้ในก้อนเดิม */
export function absolutizeShopLogo(data: unknown): unknown {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data
  const shop = (data as { shop?: unknown }).shop
  if (shop && typeof shop === 'object' && !Array.isArray(shop)) {
    const s = shop as { logo_url?: unknown }
    s.logo_url = typeof s.logo_url === 'string' && s.logo_url ? seatPublicUrl(s.logo_url) || null : null
  }
  return data
}
