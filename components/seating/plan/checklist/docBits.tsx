// ===== ชิ้นส่วนเอกสารพิมพ์ของแท็บวางแผนงาน ส่วนที่ 2 (เช็คลิสต์ / ลำดับงาน / ของที่ต้องเตรียม) =====
// ไม่มี hook — เรนเดอร์ฝั่งเซิร์ฟเวอร์/ชุดทดสอบได้
import { formatThaiDayLong } from '@/lib/format'
import { coupleTitle } from '@/lib/seating'
import { u } from '@/components/seating/print/SeatDocKit'
import type { PlanEventInfo } from '../contract'

/** บรรทัดรองของหัวเอกสาร: "ชื่อบ่าวสาว · วันงาน" */
export function planDocSub(event: Pick<PlanEventInfo, 'name1' | 'name2' | 'event_date'>): string {
  const names = coupleTitle(event)
  const day = formatThaiDayLong(event.event_date)
  return names ? `${names} · ${day}` : day
}

/** ช่องสี่เหลี่ยมให้ติ๊กบนกระดาษ (✓ = ทำแล้ว/เตรียมแล้ว) */
export function DocTick({ on, label }: { on: boolean; label: string }) {
  return (
    <span
      className="sdoc-box"
      role="img"
      aria-label={label}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: u(3.4), lineHeight: 1, fontWeight: 700 }}
    >
      {on ? '✓' : ''}
    </span>
  )
}
