'use client'
// ===== ร้านผังงานแต่ง: ส่วนแผนที่ของหน้าแขก = ปุ่ม "อยู่ตรงไหน" + แผนที่ (โหลดแยกจากหน้าแรกด้วย React.lazy) =====
// ตัววาดผัง (LayoutSvg/ItemShape/usePanZoom + lib ผัง) ใหญ่ที่สุดของหน้า → แยกเป็นก้อนที่เริ่มโหลดทันทีตอนหน้าเปิด
// (เซิร์ฟเวอร์วาด SVG มาใน HTML แล้ว แขกเห็นผังก่อน JavaScript มาถึง) ; ช่องค้นหา/การ์ดโต๊ะใช้งานได้โดยไม่ต้องรอก้อนนี้
import type { PublicMap } from '@/components/seating/map/LayoutSvg'
import type { SeatLandmark } from '@/lib/seating'
import GuestMap from './GuestMap'
import type { GuestLang } from './i18n'
import WhereIsBar from './WhereIsBar'

export default function MapBlock({
  map,
  lang,
  highlightId,
  highlightLabel,
  landmark,
  onLandmark,
  ariaLabel,
  showTableButton = true,
}: {
  map: PublicMap
  lang: GuestLang
  highlightId: string | null
  highlightLabel?: string
  landmark: SeatLandmark | null
  onLandmark: (v: SeatLandmark | null) => void
  ariaLabel: string
  showTableButton?: boolean
}) {
  return (
    <div className="space-y-3">
      <WhereIsBar items={map.items} lang={lang} value={landmark} onChange={onLandmark} />
      <GuestMap
        map={map}
        lang={lang}
        highlightId={highlightId}
        highlightLabel={highlightLabel}
        landmark={landmark}
        showTableButton={showTableButton}
        ariaLabel={ariaLabel}
      />
    </div>
  )
}
