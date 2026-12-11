// POST /api/seat/search {slug, q} — แขกค้นหาโต๊ะด้วยชื่อ/ชื่อเล่น (seat_pub_search: ตรงทั้งคำก่อน ไม่เกิน 8 ชื่อ ; คล้ายกันเกิน 8 = too_many)
// จำกัด 400 ครั้ง / 10 นาที และ 5000 ครั้ง / วัน ต่อ IP — 11/12/2569 เดิม 40 / 300: แขกทั้งงานใช้ Wi-Fi ของสถานที่ = IP เดียวกัน
//   (แขกราว 20 คนในสิบนาทีก็ถูกบล็อกทั้งงาน และครบวันแล้วค้างถึง 07:00 วันถัดไป) ; กันการไล่ดึงรายชื่อแขกทั้งงานด้วยเพดานต่องานในฐานข้อมูล
//   (seat_pub_search: ค้นแบบคล้าย 3000 ครั้ง/ชม. ต่องาน · แต่ละครั้งได้ไม่เกิน 8 ชื่อ)
// ไม่ log คำค้น (เป็นชื่อคน)
import type { RateRule } from '@/app/api/book/_lib/rateLimit'
import { MSG_BAD_LINK, MSG_RATE_SEARCH, bad, key32, readJsonObject, reply, runPub } from '../_lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const RULES: readonly RateRule[] = [
  { tag: 'm', limit: 400, windowSeconds: 600 },
  { tag: 'd', limit: 5000, windowSeconds: 86400 },
]

export async function POST(req: Request): Promise<Response> {
  const body = await readJsonObject(req)
  if (body instanceof Response) return body
  const slug = key32(body.slug)
  if (!slug) return bad(MSG_BAD_LINK)
  if (typeof body.q !== 'string') return bad()
  const q = body.q.trim()
  if (q.length > 60) return bad('คำค้นยาวเกินไป (สูงสุด 60 ตัวอักษร)')
  // สั้นเกิน: ตอบเลยโดยไม่นับครั้ง/ไม่แตะฐานข้อมูล (ฐานข้อมูลตัดสินด้วยคีย์หลังตัดคำนำหน้าอีกชั้น)
  if (q.length < 2) return reply(200, { ok: true, data: { state: 'too_short', results: [], more: false, too_many: false } })
  return runPub(req, 'seat-q', RULES, MSG_RATE_SEARCH, 'seat_pub_search', { p_slug: slug, p_q: q })
}
