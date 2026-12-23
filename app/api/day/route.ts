// POST /api/day — คำสั่งของหน้า /day (เครื่องที่จำไว้) : ตัวคำขอ = AgendaOp (lib/agenda.ts) คำตอบ = AgendaResult
// ไม่ต้องเข้าสู่ระบบ แต่ต้องมีคุกกี้ nc_day ของเครื่องนี้ และต้องมาจากหน้าเว็บของเราเอง — ทุกอย่างอยู่ใน handleDayRequest (lib/agendaServer.ts)
// middleware/ประตูเข้าระบบข้ามเส้นทางนี้ (lib/auth/entry-gate.ts isPublicPath + matcher)
import { agendaDb, dayLimiter, handleDayRequest } from '@/lib/agendaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function POST(req: Request): Promise<Response> {
  return handleDayRequest(req, agendaDb, dayLimiter)
}
