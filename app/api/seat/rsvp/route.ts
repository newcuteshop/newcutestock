// POST /api/seat/rsvp {slug, token, answer} — แขกตอบรับผ่านลิงก์ส่วนตัว (seat_pub_rsvp เขียนทับคำตอบของตัวเอง ส่งซ้ำได้)
// answer = {status:'yes'|'no'|'maybe', adults, kids, no_pork, vegetarian, allergy?, message?} — ส่งต่อเฉพาะช่องเหล่านี้
// จำกัด 200 ครั้ง / 10 นาที และ 2000 ครั้ง / วัน ต่อ IP (ฐานข้อมูลจำกัดแก้คำตอบไม่เกิน 30 ครั้งต่อกลุ่มอีกชั้น)
// 11/12/2569 เดิม 20 / 60 — แขกในงานใช้ Wi-Fi ของสถานที่ = IP เดียวกัน (ต้องมีลิงก์ส่วนตัวจึงส่งได้)
import type { RateRule } from '@/app/api/book/_lib/rateLimit'
import { MSG_BAD_LINK, MSG_RATE_SEND, bad, key32, optBool, optInt, optText, readJsonObject, runPub } from '../_lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const RULES: readonly RateRule[] = [
  { tag: 'm', limit: 200, windowSeconds: 600 },
  { tag: 'd', limit: 2000, windowSeconds: 86400 },
]

export async function POST(req: Request): Promise<Response> {
  const body = await readJsonObject(req)
  if (body instanceof Response) return body
  const slug = key32(body.slug)
  const token = key32(body.token)
  if (!slug || !token) return bad(MSG_BAD_LINK)
  const a = body.answer
  if (!a || typeof a !== 'object' || Array.isArray(a)) return bad()
  const o = a as Record<string, unknown>
  if (o.status !== 'yes' && o.status !== 'no' && o.status !== 'maybe') return bad('กรุณาเลือกว่าจะมาร่วมงานหรือไม่')
  const answer: Record<string, unknown> = { status: o.status }
  const adults = optInt(o.adults, 0, 50)
  const kids = optInt(o.kids, 0, 50)
  const noPork = optBool(o.no_pork)
  const veg = optBool(o.vegetarian)
  const allergy = optText(o.allergy, 200)
  const message = optText(o.message, 500)
  if (adults === null || kids === null || noPork === null || veg === null || allergy === null || message === null) return bad()
  if (adults !== undefined) answer.adults = adults
  if (kids !== undefined) answer.kids = kids
  if (noPork !== undefined) answer.no_pork = noPork
  if (veg !== undefined) answer.vegetarian = veg
  if (allergy !== undefined) answer.allergy = allergy
  if (message !== undefined) answer.message = message
  return runPub(req, 'seat-r', RULES, MSG_RATE_SEND, 'seat_pub_rsvp', { p_slug: slug, p_token: token, p: answer })
}
