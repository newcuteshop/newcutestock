// POST /api/seat/party {slug, token} — ข้อมูลโต๊ะ/คำตอบรับของแขกจากลิงก์ส่วนตัว (ใช้ตอนกดรีเฟรชในหน้า /seat/<slug>/p/<token>)
// จำกัด 400 ครั้ง / 10 นาที ต่อ IP (11/12/2569 เดิม 60 — Wi-Fi สถานที่ใช้ IP เดียวกันทั้งงาน) · slug/โทเคนผิดรูปแบบ → not_found โดยไม่แตะฐานข้อมูล
import type { RateRule } from '@/app/api/book/_lib/rateLimit'
import { MSG_RATE_SEARCH, key32, readJsonObject, reply, runPub } from '../_lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const RULES: readonly RateRule[] = [{ tag: 'm', limit: 400, windowSeconds: 600 }]

export async function POST(req: Request): Promise<Response> {
  const body = await readJsonObject(req)
  if (body instanceof Response) return body
  const slug = key32(body.slug)
  const token = key32(body.token)
  if (!slug || !token) return reply(200, { ok: true, data: { state: 'not_found', party: null } })
  return runPub(req, 'seat-p', RULES, MSG_RATE_SEARCH, 'seat_pub_party', { p_slug: slug, p_token: token })
}
