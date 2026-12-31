// ลิงก์แผนที่ที่วางมา → ข้อความที่เก็บ ; ลิงก์ย่อถามปลายทางผ่านเซิร์ฟเวอร์ของเรา ; ถามไม่ได้ = เก็บลิงก์เดิม (ยังเปิดได้)
import { isShortMapLink, joinPlace, placeFromUrl } from '@/lib/carsPlace'

export async function resolveLink(typed: string, link: string): Promise<string> {
  if (!isShortMapLink(link)) return placeFromUrl(typed, link)
  try {
    const res = await fetch('/api/cars/place-link', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: link }), signal: AbortSignal.timeout(12_000) })
    const full = ((await res.json()) as { url?: unknown }).url
    return placeFromUrl(typed, link, res.ok && typeof full === 'string' && full ? full : link)
  } catch { return joinPlace(typed, link) }
}
