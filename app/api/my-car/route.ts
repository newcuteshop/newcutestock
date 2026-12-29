import { handleMyCar } from '@/lib/carsLinkServer'

// POST /api/my-car — ทุกคำสั่งของหน้าลูกค้าเช่ารถ /my-car/<โทเคน> (ไม่ต้องเข้าสู่ระบบ ตรวจโทเคนและเบอร์เอง ดู lib/carsLinkServer.ts)
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export function POST(req: Request) {
  return handleMyCar(req)
}
