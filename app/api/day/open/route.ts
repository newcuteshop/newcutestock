// POST /api/day/open — แตะ widget แล้วเข้าตารางงานเลย: แลกกุญแจของ widget เป็นคุกกี้ของเครื่องนี้ — ทุกอย่างอยู่ใน handleDayOpen (lib/agendaServer.ts)
// middleware/ประตูเข้าระบบข้ามเส้นทางนี้ (lib/auth/entry-gate.ts isPublicPath + matcher)
import { agendaDb, dayLimiter, handleDayOpen } from '@/lib/agendaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function POST(req: Request): Promise<Response> {
  return handleDayOpen(req, agendaDb, dayLimiter)
}
