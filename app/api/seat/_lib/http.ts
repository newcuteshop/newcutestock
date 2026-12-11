// ===== ร้านผังงานแต่ง: ตัวช่วยร่วมของ API หน้าแขก /api/seat/* (ไม่ต้องเข้าสู่ระบบ) =====
// - ตอบ JSON ภาษาไทยเสมอ: { ok: true, data } | { ok: false, message, rate_limited?, missing?, unsure? }
// - หัว no-store / noindex / nosniff ; ไม่ log เนื้อคำขอหรือชื่อแขก
// - ตัวคำขอ ≤ 4 KB (ทั้ง content-length และความยาวจริง) และต้องเป็น JSON
// - ตรวจ slug/โทเคน (32 ตัว 0-9a-f) ก่อนแตะฐานข้อมูลทุกครั้ง แล้วจึงนับจำนวนครั้งต่อ IP (rental_rate_hit — ตัวนับเสีย = ปล่อยผ่าน)
// middleware/ประตูเข้าระบบข้ามเส้นทาง /api/seat/ อยู่แล้ว (lib/auth/entry-gate.ts isPublicPath + matcher)
import { isRateLimited, type RateRule } from '@/app/api/book/_lib/rateLimit'
import { SEAT_KEY_RE } from '@/lib/seating'
import { absolutizeShopLogo, adminOrNull, callSeatPub, type PubFn } from '@/components/seating/guest/pubCore'

export const MAX_BODY_BYTES = 4 * 1024

export const MSG_BAD_INPUT = 'ข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง'
export const MSG_BAD_LINK = 'ลิงก์ไม่ถูกต้อง ตรวจลิงก์หรือสแกน QR ใหม่อีกครั้ง'
export const MSG_NOT_READY = 'ระบบหาโต๊ะยังไม่พร้อมใช้งาน กรุณาสอบถามที่โต๊ะลงทะเบียน'
export const MSG_GENERIC = 'ทำรายการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
export const MSG_UNSURE = 'ไม่แน่ใจว่าบันทึกแล้วหรือยัง กรุณาลองใหม่อีกครั้ง'
export const MSG_RATE_SEARCH = 'ระบบค้นหามีผู้ใช้พร้อมกันมาก กรุณารอสักครู่แล้วลองใหม่ หรือสอบถามที่โต๊ะลงทะเบียน'
export const MSG_RATE_SEND = 'ส่งบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่ หรือสอบถามที่โต๊ะลงทะเบียน'

type Body =
  | { ok: true; data: unknown }
  | { ok: false; message: string; rate_limited?: boolean; missing?: boolean; unsure?: boolean }

export function reply(status: number, body: Body): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export function bad(message = MSG_BAD_INPUT, status = 400): Response {
  return reply(status, { ok: false, message })
}

/** อ่าน JSON object ของคำขอ (≤ 4 KB) ; ผิดรูปแบบ → Response 4xx ที่ต้องตอบกลับทันที */
export async function readJsonObject(req: Request): Promise<Record<string, unknown> | Response> {
  const declared = Number(req.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return bad(MSG_BAD_INPUT, 413)
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return bad()
  let text = ''
  try {
    text = await req.text()
  } catch {
    return bad()
  }
  if (text.length > MAX_BODY_BYTES || new TextEncoder().encode(text).length > MAX_BODY_BYTES) return bad(MSG_BAD_INPUT, 413)
  try {
    const v: unknown = JSON.parse(text)
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  } catch {
    // ตกไปตอบ 400 ด้านล่าง
  }
  return bad()
}

/** slug/โทเคน 32 ตัว (ตัวพิมพ์เล็ก) ; ผิดรูปแบบ → null */
export function key32(v: unknown): string | null {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : ''
  return SEAT_KEY_RE.test(s) ? s : null
}

/**
 * นับจำนวนครั้งต่อ IP แล้วเรียก RPC หน้าแขก — คืน Response ที่พร้อมตอบ
 * ข้อความไทยจาก RPC (ปิดรับคำตอบ / เลยกำหนด ฯลฯ) ส่งต่อด้วย 409 ; ไม่ได้คำตอบ = 503 unsure ; ยังไม่พร้อม = 503 missing
 */
export async function runPub(
  req: Request,
  gate: string,
  rules: readonly RateRule[],
  rateMsg: string,
  fn: PubFn,
  args: Record<string, unknown>,
): Promise<Response> {
  const admin = adminOrNull()
  if (!admin) return reply(503, { ok: false, message: MSG_NOT_READY, missing: true })
  if (await isRateLimited(admin, gate, req, rules)) return reply(429, { ok: false, message: rateMsg, rate_limited: true })
  const r = await callSeatPub(admin, fn, args)
  if (r.ok) return reply(200, { ok: true, data: fn === 'seat_pub_event' ? absolutizeShopLogo(r.data) : r.data })
  if (r.kind === 'missing') return reply(503, { ok: false, message: MSG_NOT_READY, missing: true })
  if (r.kind === 'thai') return reply(409, { ok: false, message: r.message })
  if (r.kind === 'unsure') return reply(503, { ok: false, message: MSG_UNSURE, unsure: true })
  return reply(500, { ok: false, message: MSG_GENERIC })
}

// ----- ตัวกรองช่องของฟอร์ม (ฐานข้อมูลตรวจซ้ำอีกชั้น) -----
export function optText(v: unknown, max: number): string | null | undefined {
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'string') return null
  const s = v.trim()
  return s.length > max ? null : s
}
export function optInt(v: unknown, lo: number, hi: number): number | null | undefined {
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'number' || !Number.isInteger(v) || v < lo || v > hi) return null
  return v
}
export function optBool(v: unknown): boolean | null | undefined {
  if (v === undefined || v === null) return undefined
  return typeof v === 'boolean' ? v : null
}
