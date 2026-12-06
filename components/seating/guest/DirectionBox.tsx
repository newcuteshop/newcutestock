'use client'
// ===== ร้านผังงานแต่ง: กล่องคำบอกทางไปโต๊ะ (โซน · จุดใกล้ · ระยะจากทางเข้า) + คำแนะนำที่ร้านเขียนเอง =====
// โหลดแยก (React.lazy) คู่กับก้อนแผนที่ — ใช้ directionText จาก lib/seatingGeo ; ไม่มีอะไรจะบอก → ไม่แสดงกล่อง
import type { SeatPublicItem } from '@/lib/seating'
import { directionText } from '@/lib/seatingGeo'
import type { GuestLang } from './i18n'

export default function DirectionBox({
  tableId,
  items,
  hint,
  lang,
}: {
  tableId: string
  items: readonly SeatPublicItem[]
  hint: string | null
  lang: GuestLang
}) {
  const item = items.find(i => i.id === tableId) ?? null
  const direction = item ? directionText(item, items, lang) : ''
  if (!direction && !hint) return null
  return (
    <div className="mx-auto mt-3 max-w-md rounded-lg bg-brand-50 px-3 py-2.5 text-left text-[15px] leading-relaxed text-gray-800">
      {direction && <p>{direction}</p>}
      {hint && <p className={direction ? 'mt-1' : ''}>{hint}</p>}
    </div>
  )
}
