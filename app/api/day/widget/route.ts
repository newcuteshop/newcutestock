// GET /api/day/widget — งานให้ widget ของแอป Scriptable บนไอโฟน (public/widget/agenda.js)
// ไม่ต้องเข้าสู่ระบบ แต่ต้องมีกุญแจของเจ้าของในหัว Authorization (สร้าง/ยกเลิกที่หน้า /agenda/connect) — ทุกอย่างอยู่ใน handleWidgetRequest (lib/agendaServer.ts)
// middleware/ประตูเข้าระบบข้ามเส้นทางนี้ (lib/auth/entry-gate.ts isPublicPath + matcher)
import { agendaDb, handleWidgetRequest, widgetLimiter } from '@/lib/agendaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function GET(req: Request): Promise<Response> {
  return handleWidgetRequest(req, agendaDb, widgetLimiter)
}
