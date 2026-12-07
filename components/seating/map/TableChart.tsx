// ===== ร้านผังงานแต่ง: ผังโต๊ะเดียว + เก้าอี้ทุกตัว (fix-14 เลขที่นั่ง) =====
// ใช้ที่: แผงเลขที่นั่งในตัวแก้ผัง (แตะเก้าอี้) · หน้าต่างเลือกที่นั่ง · ใบสรุปต่อโต๊ะ (พิมพ์) · หน้าแขก (เก้าอี้ของแขกสีแดง)
// - กว้างตายตัวตาม widthPx (ไม่เลื่อนข้าง) ; โต๊ะอยู่กลาง (0,0) หมุนตาม rot ของโต๊ะ + viewRot
// - interactive: วงแตะโปร่งใสบนเก้าอี้ทุกตัว (role=button, Enter/Space) → onChairTap(key) ; เลขบนเก้าอี้มาจาก ItemShape
// - sideTags: ป้าย A/B ข้างโต๊ะยาว (ตรงกับหัวข้อกลุ่มปุ่ม "ฝั่ง A/ฝั่ง B") — หลังร้านเท่านั้น (หน้าแขกห้ามมีอักษรอังกฤษ)
// ไม่มี hook — ใช้ได้ทั้ง server และ client component
import type { KeyboardEvent, MouseEvent } from 'react'
import type { LayoutItem } from '@/lib/seating'
import { CHAIR_GAP, chairRadius, chairSlots, seatLabel } from '@/lib/seatingChairs'
import { itemBBox } from '@/lib/seatingGeo'
import type { AccentKey, MapVariant } from '@/lib/seatingTheme'
import ItemShape, { type ChairMark } from './ItemShape'

export interface TableChartProps {
  item: LayoutItem
  marks?: Readonly<Record<string, ChairMark>> | null
  viewRot?: number
  widthPx?: number
  /** สูงไม่เกิน (px) — โต๊ะยาวที่หมุนตั้ง ไม่ให้รูปสูงเกินจอ (ย่อทั้งรูปลง) */
  maxHeightPx?: number
  interactive?: boolean
  onChairTap?: (key: string) => void
  seatNumbers?: boolean
  sideTags?: boolean
  ariaLabel: string
  className?: string
  /** 'print' = ใบพิมพ์ (หมึกน้อย ขอบเข้ม อ่านได้แม้พิมพ์ขาวดำ) */
  variant?: MapVariant
  /** สีโซนของโต๊ะจากผังทั้งงาน (mapPlan(...).byId.get(id).accent) — โต๊ะรหัสตัวเลขในโซนได้สีเดียวกับบนแผนที่ ; ไม่ส่ง = ดูจากรหัสโต๊ะอย่างเดียว */
  accent?: AccentKey | null
}

function r3(n: number): number {
  return Math.round(n * 1000) / 1000
}

export default function TableChart({
  item, marks = null, viewRot = 0, widthPx = 320, maxHeightPx, interactive = false, onChairTap, seatNumbers = true, sideTags = false, ariaLabel, className,
  variant = 'screen', accent = null,
}: TableChartProps) {
  const r = chairRadius(item)
  const grow = 2 * (CHAIR_GAP + 2 * r) + 0.3 + (sideTags ? 0.8 : 0)
  const box = itemBBox({ x: 0, y: 0, w: item.w + grow, h: item.h + grow, rot: (item.rot || 0) + viewRot })
  const pxPerM = Math.min(160, widthPx / Math.max(box.w, 0.5), maxHeightPx ? maxHeightPx / Math.max(box.h, 0.5) : Infinity)
  // จำกัดความสูง = จำกัดความกว้างที่วาดด้วย (สัดส่วนเดิม) ; ไม่จำกัด = กว้างเต็ม widthPx เหมือนเดิม
  const drawW = maxHeightPx ? Math.min(widthPx, Math.round(box.w * pxPerM)) : widthPx
  const local: LayoutItem = { ...item, x: 0, y: 0 }
  const slots = interactive ? chairSlots(item) : []
  // วงแตะ: ไม่เกินครึ่งระยะเก้าอี้ที่ใกล้สุด (ไม่ทับกัน) และไม่เกิน 0.35 ม. ; อย่างน้อยเท่าเก้าอี้ที่วาด
  let hitR = 0.35
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const d = Math.hypot(slots[i].x - slots[j].x, slots[i].y - slots[j].y)
      if (d / 2 < hitR) hitR = d / 2
    }
  }
  hitR = Math.max(r, hitR)

  function keyOf(target: EventTarget | null): string | null {
    const el = (target as Element | null)?.closest?.('[data-hit-key]')
    return el?.getAttribute('data-hit-key') ?? null
  }
  function onClick(e: MouseEvent<SVGSVGElement>) {
    if (!interactive || !onChairTap) return
    const k = keyOf(e.target)
    if (k) onChairTap(k)
  }
  function onKey(e: KeyboardEvent<SVGGElement>, k: string) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onChairTap?.(k)
    }
  }

  const rot = item.rot || 0
  const long = item.w >= item.h
  const tagOff = (long ? item.h : item.w) / 2 + CHAIR_GAP + 2 * r + 0.3
  const tagFs = 0.32
  const tagPos = (sign: -1 | 1) => (long ? { x: -item.w / 2 - 0.05, y: sign * tagOff } : { x: sign * tagOff, y: -item.h / 2 - 0.05 })

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`${r3(box.x)} ${r3(box.y)} ${r3(box.w)} ${r3(box.h)}`}
      preserveAspectRatio="xMidYMid meet"
      role={interactive ? 'group' : 'img'}
      aria-label={ariaLabel}
      className={className}
      style={{ width: '100%', maxWidth: drawW, height: 'auto', display: 'block', margin: '0 auto' }}
      onClick={interactive ? onClick : undefined}
    >
      <title>{ariaLabel}</title>
      <g transform={viewRot ? `rotate(${viewRot})` : undefined}>
        <ItemShape item={local} detail={pxPerM} viewRot={viewRot} chairMarks={marks} seatNumbers={seatNumbers} variant={variant} accent={accent} />
        {sideTags && item.shape === 'rect' && (
          <g transform={rot ? `rotate(${rot})` : undefined} aria-hidden="true">
            {([-1, 1] as const).map(sign => {
              const p = tagPos(sign)
              return (
                <text key={sign} x={r3(p.x)} y={r3(p.y + tagFs * 0.35)} textAnchor="middle" fontSize={tagFs} fontWeight={700}
                  transform={rot + viewRot ? `rotate(${-(rot + viewRot)} ${r3(p.x)} ${r3(p.y)})` : undefined}
                  style={{ fill: 'rgb(var(--c-gray-500))' }}>
                  {sign < 0 ? 'A' : 'B'}
                </text>
              )
            })}
          </g>
        )}
        {interactive && (
          <g transform={rot ? `rotate(${rot})` : undefined}>
            {slots.map(s => {
              const label = marks?.[s.key]?.label ?? seatLabel(item, s.key) ?? ''
              return (
                <g key={s.key} data-hit-key={s.key} role="button" tabIndex={0} aria-label={`ที่นั่ง ${label}`}
                  onKeyDown={e => onKey(e, s.key)} style={{ cursor: 'pointer', outline: 'none' }}>
                  <circle cx={s.x} cy={s.y} r={r3(hitR)} style={{ fill: 'transparent' }} />
                </g>
              )
            })}
          </g>
        )}
      </g>
    </svg>
  )
}
