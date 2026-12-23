// /api/mcp/agenda/<โทเคน> — ลิงก์เชื่อมที่เจ้าของสร้างในหน้า /agenda/connect แล้วใส่ในแอป Claude (custom connector) ให้ widget อ่านงาน/ติ๊กเสร็จ
// ลิงก์นี้คือกุญแจ: ใครมีก็อ่าน/ติ๊ก/เพิ่มงานของเจ้าของได้ (แก้/ลบไม่ได้) จนกว่าจะกดยกเลิกในหน้าเดิม
// ทุก method ผ่านตัวจัดการเดียว: โทเคนผิด = 404 · ถูกแต่ไม่ใช่ POST = 405 (lib/agendaServer.ts)
import { agendaDb, handleMcpRequest, mcpLimiter } from '@/lib/agendaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function handle(req: Request, { params }: { params: { token: string } }): Promise<Response> {
  return handleMcpRequest(req, params.token, agendaDb, mcpLimiter)
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE, handle as OPTIONS }
