'use client'
// ===== ร้านผังงานแต่ง: รูปโต๊ะของแขก + เก้าอี้ของแขกสีแดงพร้อมเลข (fix-14 เลขที่นั่ง) =====
// โหลดแยก (React.lazy) คู่กับก้อนแผนที่ — เก้าอี้อื่นไม่มีเลข (แผนที่สาธารณะไม่มีเลขที่นั่งของคนอื่น) ; ภาษาไทยเท่านั้น
import { useMemo } from 'react'
import type { LayoutItem, SeatPublicChair, SeatPublicItem } from '@/lib/seating'
import type { ChairMark } from '@/components/seating/map/ItemShape'
import TableChart from '@/components/seating/map/TableChart'
import { mapPlan } from '@/components/seating/map/mapPlan'
import { t } from './i18n'

export default function SeatChartBox({
  item,
  chairs,
  viewRot = 0,
  items = null,
}: {
  item: SeatPublicItem | null
  chairs: readonly SeatPublicChair[]
  viewRot?: number
  /** ของทั้งผัง (สีโซนของโต๊ะให้ตรงกับแผนที่) */
  items?: readonly SeatPublicItem[] | null
}) {
  const marks = useMemo(() => {
    const m: Record<string, ChairMark> = {}
    for (const c of chairs) m[c.key] = { tone: 'mine', label: c.label }
    return m
  }, [chairs])
  if (!item || item.type !== 'table' || !(item.seats && item.seats > 0)) return null
  return (
    <figure className="mx-auto mt-3 max-w-md rounded-lg border border-gray-200 bg-white px-2 py-3">
      <TableChart
        item={item as unknown as LayoutItem}
        marks={marks}
        viewRot={viewRot}
        widthPx={300}
        maxHeightPx={240}
        seatNumbers={false}
        accent={items ? mapPlan(items).byId.get(item.id)?.accent : null}
        ariaLabel={t('seat_chart_note')}
        className="[&_text]:font-extrabold"
      />
      <figcaption className="mt-2 text-center text-[15px] text-gray-700">{t('seat_chart_note')}</figcaption>
    </figure>
  )
}
