'use client'
// ===== ร้านผังงานแต่ง: ส่วนแผนที่ของหน้าแขก = ปุ่ม "อยู่ตรงไหน" + แผนที่ (โหลดแยกจากหน้าแรกด้วย React.lazy) =====
// ช่องค้นหา/การ์ดโต๊ะใช้งานได้โดยไม่ต้องรอก้อนนี้
// 08/12/2569 (บอสสั่ง "ผังของแขกให้โชว์เป็น 3D เท่านั้นครับ ไม่ต้องมีปุ่มกดเปลี่ยนรูปแบบ"): แผนที่ = GuestMap3d (ผัง 3 มิติในหน้า)
//   ก้อนนี้เหลือแค่ปุ่ม "อยู่ตรงไหน" + ตัววางผัง ; ตัวผัง 3 มิติเป็นก้อนแยกที่ GuestApp เริ่มโหลดทันทีตอนหน้ามีผัง (prefetchGuestMap3d)
//   ผัง 2 มิติเดิม (GuestMap) โหลดเฉพาะตอนต้องใช้แทน 3 มิติ ; เซิร์ฟเวอร์วาดโครงรอโหลดขนาดเท่ากล่องผังมาใน HTML
import type { PublicMap } from '@/components/seating/map/LayoutSvg'
import type { SeatLandmark, SeatPublicChair, SeatPublicMate } from '@/lib/seating'
import GuestMap3d from './GuestMap3d'
import WhereIsBar from './WhereIsBar'

export default function MapBlock({
  map,
  highlightId,
  highlightLabel,
  landmark,
  onLandmark,
  ariaLabel,
  showTableButton = true,
  chairs = null,
  mates = null,
}: {
  map: PublicMap
  highlightId: string | null
  highlightLabel?: string
  landmark: SeatLandmark | null
  onLandmark: (v: SeatLandmark | null) => void
  ariaLabel: string
  showTableButton?: boolean
  /** ที่นั่งของแขกเอง (fix-14) */
  chairs?: readonly SeatPublicChair[] | null
  /** 09/12/2569 เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว (fix-18) */
  mates?: readonly SeatPublicMate[] | null
}) {
  return (
    <div className="space-y-3">
      <WhereIsBar items={map.items} value={landmark} onChange={onLandmark} />
      <GuestMap3d
        map={map}
        highlightId={highlightId}
        highlightLabel={highlightLabel}
        landmark={landmark}
        showTableButton={showTableButton}
        chairs={chairs}
        mates={mates}
        ariaLabel={ariaLabel}
      />
    </div>
  )
}
