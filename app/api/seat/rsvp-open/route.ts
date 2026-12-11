// POST /api/seat/rsvp-open {slug, form} — แขกที่ยังไม่มีชื่อตอบรับผ่าน QR งาน (seat_pub_rsvp_open)
// รายการใหม่เข้า "รอตรวจ" เสมอ ไม่แก้รายชื่อเดิม และไม่ตอบโต๊ะ/ข้อมูลของใครกลับ · client_id เดิมส่งซ้ำได้ (already_saved)
// จำกัด 60 ครั้ง / 10 นาที และ 300 ครั้ง / วัน ต่อ IP (+ เพดานต่องานต่อวันในฐานข้อมูล) · ไม่ log ชื่อ/เบอร์
// 11/12/2569 เดิม 10 / 30 — แขกในงานใช้ Wi-Fi ของสถานที่ = IP เดียวกัน
import type { RateRule } from '@/app/api/book/_lib/rateLimit'
import { MSG_BAD_LINK, MSG_RATE_SEND, bad, key32, optBool, optInt, optText, readJsonObject, runPub } from '../_lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const RULES: readonly RateRule[] = [
  { tag: 'm', limit: 60, windowSeconds: 600 },
  { tag: 'd', limit: 300, windowSeconds: 86400 },
]

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export async function POST(req: Request): Promise<Response> {
  const body = await readJsonObject(req)
  if (body instanceof Response) return body
  const slug = key32(body.slug)
  if (!slug) return bad(MSG_BAD_LINK)
  const f = body.form
  if (!f || typeof f !== 'object' || Array.isArray(f)) return bad()
  const o = f as Record<string, unknown>
  const clientId = typeof o.client_id === 'string' ? o.client_id.trim().toLowerCase() : ''
  if (!UUID_RE.test(clientId)) return bad('รหัสคำขอไม่ถูกต้อง กรุณาโหลดหน้าใหม่')
  const name = optText(o.name, 120)
  if (!name || name.length < 2) return bad('กรุณากรอกชื่ออย่างน้อย 2 ตัวอักษร')
  if (o.status !== 'yes' && o.status !== 'no') return bad('กรุณาเลือกว่าจะมาร่วมงานหรือไม่')
  if (o.side !== undefined && o.side !== 'groom' && o.side !== 'bride' && o.side !== 'both') return bad()
  const form: Record<string, unknown> = { client_id: clientId, name, status: o.status }
  if (o.side !== undefined) form.side = o.side
  const fields: [string, unknown][] = [
    ['nickname', optText(o.nickname, 60)],
    ['phone', optText(o.phone, 30)],
    ['allergy', optText(o.allergy, 200)],
    ['message', optText(o.message, 500)],
    ['adults', optInt(o.adults, 0, 20)],
    ['kids', optInt(o.kids, 0, 20)],
    ['no_pork', optBool(o.no_pork)],
    ['vegetarian', optBool(o.vegetarian)],
    ['consent', optBool(o.consent)],
  ]
  for (const [k, v] of fields) {
    if (v === null) return bad()
    if (v !== undefined) form[k] = v
  }
  return runPub(req, 'seat-o', RULES, MSG_RATE_SEND, 'seat_pub_rsvp_open', { p_slug: slug, p: form })
}
