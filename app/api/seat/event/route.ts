// GET /api/seat/event?slug=<32 ตัว> — ข้อมูลงานสำหรับหน้าแขก (ชื่อบ่าวสาว วันเวลา ผังที่แสดงได้ กำหนดการ) ไม่ต้องเข้าสู่ระบบ
// ใช้ตอนกด "รีเฟรช" และตอนกลับมาที่แท็บ (หน้าแรกโหลดจากเซิร์ฟเวอร์อยู่แล้ว) · จำกัด 400 ครั้ง / 10 นาที และ 5000 ครั้ง / วัน ต่อ IP
// (11/12/2569 เดิม 60 / 600 — แขกทั้งงานใช้ Wi-Fi ของสถานที่ = IP เดียวกัน)
// slug ผิดรูปแบบ → ตอบ not_found แบบเดียวกับไม่พบงาน (ไม่แตะฐานข้อมูล)
import type { RateRule } from '@/app/api/book/_lib/rateLimit'
import { MSG_RATE_SEARCH, key32, reply, runPub } from '../_lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const RULES: readonly RateRule[] = [
  { tag: 'm', limit: 400, windowSeconds: 600 },
  { tag: 'd', limit: 5000, windowSeconds: 86400 },
]

export async function GET(req: Request): Promise<Response> {
  let raw = ''
  try {
    raw = new URL(req.url).searchParams.get('slug') ?? ''
  } catch {
    raw = ''
  }
  const slug = key32(raw)
  if (!slug) return reply(200, { ok: true, data: { state: 'not_found', shop: { name: '', logo_url: null } } })
  return runPub(req, 'seat-ev', RULES, MSG_RATE_SEARCH, 'seat_pub_event', { p_slug: slug })
}
