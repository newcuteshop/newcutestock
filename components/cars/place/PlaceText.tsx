// สถานที่บนจอ: ชื่อ + ปุ่มเปิด Google Maps (อ่านอย่างเดียว ใช้ได้ทั้งหลังร้านและหน้าลูกค้า)
import { MapPin, Navigation } from 'lucide-react'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { placeHref, placeName, placeNav } from '@/lib/carsPlace'

/** ชื่อเป็นลิงก์แผนที่ในตัว + นำทาง (มีหมุดเท่านั้น) */
export function PlaceText({ place }: { place: string }) {
  const name = placeName(place), href = placeHref(place), nav = placeNav(place)
  if (!name && !href) return <span className="text-gray-600">ยังไม่ได้ระบุสถานที่</span>
  if (!href) return <>{name}</>
  return (
    <span className="flex flex-wrap items-center gap-x-4">
      <a href={href} target="_blank" rel="noopener noreferrer" className="link min-w-0 max-w-full"><MapPin {...ICON_XS} className="shrink-0" /><span className="min-w-0 break-words">{name || 'จุดที่ปักหมุดไว้'}</span></a>
      {nav && <a href={nav} target="_blank" rel="noopener noreferrer" className="link shrink-0"><Navigation {...ICON_XS} className="shrink-0" />นำทาง</a>}
    </span>
  )
}

/** ปุ่มเปิดแผนที่/นำทาง ; pinOnly = เฉพาะที่ร้านปักหมุดหรือวางลิงก์ไว้ (ไม่เดาจากชื่อให้ลูกค้า) */
export function PlaceButtons({ place, pinOnly, className = 'btn-secondary px-3' }: { place: string; pinOnly?: boolean; className?: string }) {
  const nav = placeNav(place), href = pinOnly && !/https?:\/\//i.test(place) ? '' : placeHref(place)
  return (
    <>
      {href && <a href={href} target="_blank" rel="noopener noreferrer" className={className}><MapPin {...ICON_SM} />เปิดแผนที่</a>}
      {nav && <a href={nav} target="_blank" rel="noopener noreferrer" className={className}><Navigation {...ICON_SM} />นำทาง</a>}
    </>
  )
}
