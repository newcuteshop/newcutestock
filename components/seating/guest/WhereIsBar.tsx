'use client'
// ===== ร้านผังงานแต่ง: ปุ่ม "อยู่ตรงไหน" ของแขก (ห้องน้ำ อาหาร เครื่องดื่ม จุดถ่ายรูป เวที ลงทะเบียน ที่จอดรถ ทางออก) =====
// แสดงเฉพาะประเภทที่มีในผังของงานนี้ · แตะ = เน้นทุกจุดของประเภทนั้นในแผนที่ + รายชื่อจุด ("ห้องน้ำ: อาคารฝั่งตะวันออก") ; แตะซ้ำ = ปิด
// ข้อความแสดงคู่กับสีเสมอ (ปุ่มที่เลือกมีกรอบหนา + aria-pressed)
import { useMemo } from 'react'
import type { LayoutItem, SeatLandmark, SeatPublicItem } from '@/lib/seating'
import { LANDMARK_BUTTONS, itemLabel, itemLandmark } from '@/lib/seatingItems'
import { t } from './i18n'
import { BTN_CHOICE } from './ui'

export default function WhereIsBar({
  items,
  value,
  onChange,
}: {
  items: readonly SeatPublicItem[]
  value: SeatLandmark | null
  onChange: (v: SeatLandmark | null) => void
}) {
  const present = useMemo(() => {
    const set = new Set<SeatLandmark>()
    for (const it of items) {
      const lm = itemLandmark(it as LayoutItem)
      if (lm) set.add(lm)
    }
    return LANDMARK_BUTTONS.filter(b => set.has(b.key))
  }, [items])

  const places = useMemo(() => {
    if (!value) return ''
    const btn = LANDMARK_BUTTONS.find(b => b.key === value)
    const plain = btn?.th ?? ''
    const names: string[] = []
    for (const it of items) {
      if (itemLandmark(it as LayoutItem) !== value) continue
      const n = itemLabel(it, 'th')
      // ป้ายที่ซ้ำกับชื่อปุ่ม ("ห้องน้ำ: ห้องน้ำ") ไม่ต้องแสดง
      if (n && n !== plain && !names.includes(n)) names.push(n)
    }
    return names.join(', ')
  }, [items, value])

  if (present.length === 0) return null
  const current = present.find(b => b.key === value)
  return (
    <section aria-labelledby="seat-where-title">
      <h2 id="seat-where-title" className="mb-2 text-base font-extrabold text-gray-900">
        {t('where_is')}
      </h2>
      <div className="flex flex-wrap gap-2">
        {present.map(b => (
          <button
            key={b.key}
            type="button"
            className={`${BTN_CHOICE} px-3 text-sm`}
            aria-pressed={value === b.key}
            onClick={() => onChange(value === b.key ? null : b.key)}
          >
            {b.th}
          </button>
        ))}
      </div>
      <p className="mt-2 min-h-[1.25rem] text-sm text-gray-700" aria-live="polite">
        {current && places ? t('places_of', { name: current.th, places }) : ''}
      </p>
    </section>
  )
}
