import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isGoogleMapUrl, isShortMapLink } from '@/lib/carsPlace'

// POST /api/cars/place-link {url} → {url} : ลิงก์ย่อ maps.app.goo.gl ที่ลูกค้าส่งมา ชี้ไปที่ไหน
// เฉพาะคนที่มีสิทธิ์ร้านเช่ารถ ; ถามแค่ "ปลายทางของลิงก์" จาก goo.gl ไม่เปิดหน้าปลายทาง และไม่ตามไปเว็บอื่นนอกจาก Google Maps
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const HOPS = 3
const no = (status: number) => NextResponse.json({ url: '' }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as { url?: unknown } | null
  let url = typeof body?.url === 'string' ? body.url.trim() : ''
  if (url.length > 500 || !isShortMapLink(url)) return no(400)
  const { error } = await createClient().rpc('car_brand')
  if (error) return no(403)
  try {
    for (let i = 0; i < HOPS && isShortMapLink(url); i++) {
      const res = await fetch(url.replace(/^http:/i, 'https:'), { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(6_000), headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'th' } })
      const next = res.headers.get('location')
      if (!next) break
      url = new URL(next, url).toString()
    }
  } catch { return no(502) }
  return isGoogleMapUrl(url) ? NextResponse.json({ url }, { headers: { 'Cache-Control': 'no-store' } }) : no(404)
}
