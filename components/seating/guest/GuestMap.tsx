'use client'
// ===== ร้านผังงานแต่ง: แผนที่ของแขก (LayoutSvg แบบสาธารณะ + เลื่อน/ถ่างซูมด้วยนิ้ว) =====
// - หมุนตาม view_rot ของผัง (ผังร้านตั้งต้น: ทางเข้าอยู่ล่างจอ) · หมุด "ทางเข้า / Enter here" มาจาก LayoutSvg
// - มีโต๊ะที่ต้องเน้น → เปิดมาที่โต๊ะนั้นพร้อมหมุดทางเข้า (ไกลเกิน 50 ม. = รอบโต๊ะ 20 ม.) + วงหนา + ป้าย "โต๊ะของคุณ" (ป้ายเปลี่ยนได้ เช่น QR โต๊ะ)
// - ปุ่ม "อยู่ตรงไหน" (landmark) → เน้นทุกจุดของประเภทนั้นและขยับมุมมองให้เห็นครบ
// - ไม่มีรูปพื้นหลัง/ของที่ร้านซ่อนไว้ (ข้อมูลจาก seat_pub_event คัดมาแล้ว)
// - ตัวอักษรในแผนที่บังคับน้ำหนัก 800 (หน้าแขกใช้ Prompt แค่ 400/800)
import { useEffect, useMemo, useRef } from 'react'
import type { LayoutItem, SeatLandmark } from '@/lib/seating'
import { itemLandmark } from '@/lib/seatingItems'
import { docBBox, fitViewBox, focusViewBox, itemBBox, mainEntrance, unionBBox, viewBBox, viewTransform, type BBox } from '@/lib/seatingGeo'
import LayoutSvg, { type PublicMap } from '@/components/seating/map/LayoutSvg'
import usePanZoom from '@/components/seating/map/usePanZoom'
import { t, type GuestLang } from './i18n'
import { BTN_SECONDARY, Icon, ICON_BTN } from './ui'

export default function GuestMap({
  map,
  lang,
  highlightId,
  highlightLabel,
  landmark,
  ariaLabel,
  showTableButton = true,
}: {
  map: PublicMap
  lang: GuestLang
  highlightId: string | null
  /** ป้ายเหนือโต๊ะที่เน้น (ไม่ส่ง = "โต๊ะของคุณ") */
  highlightLabel?: string
  landmark: SeatLandmark | null
  ariaLabel: string
  showTableButton?: boolean
}) {
  const view = useMemo(() => viewTransform(map), [map])
  const content = useMemo(() => viewBBox(docBBox({ room: map.room, items: map.items as LayoutItem[] }), view), [map, view])
  const target = highlightId ? map.items.find(i => i.id === highlightId && i.type === 'table') ?? null : null
  // เปิดมาให้เห็นทั้งโต๊ะและหมุดทางเข้า (แขกเห็นทางเดินจากทางเข้า) ; ทางเข้าไกลเกิน 50 ม. → เฉพาะรอบโต๊ะ (โต๊ะเล็กเกินบนมือถือ)
  const tableBox = useMemo<BBox | null>(() => {
    if (!target) return null
    const near = focusViewBox(target, 10, view)
    const ent = mainEntrance(map.items)
    if (!ent) return near
    const u = unionBBox([focusViewBox(target, 5, view), viewBBox(itemBBox(ent), view)])
    if (u.w > 50 || u.h > 50) return near
    return fitViewBox(u, 0, 2)
  }, [target, view, map.items])

  const pz = usePanZoom({ content, pad: 1, initial: tableBox, minWidth: 4, wheel: 'ctrl' })

  // เปลี่ยนโต๊ะที่เน้น (ผลค้นหาใหม่/รีเฟรชแล้วย้ายโต๊ะ) → ไปที่โต๊ะนั้น
  const tableKey = tableBox ? `${tableBox.x}|${tableBox.y}` : ''
  const lastTable = useRef(tableKey)
  useEffect(() => {
    if (tableKey === lastTable.current) return
    lastTable.current = tableKey
    if (tableBox) pz.focus(tableBox)
    else pz.fit()
    // pz.focus/fit คงที่ (useCallback) — ขึ้นกับตำแหน่งโต๊ะเท่านั้น
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableKey])

  // ปุ่ม "อยู่ตรงไหน" → ขยับให้เห็นทุกจุดของประเภทนั้น (+ โต๊ะของแขกถ้ามี ให้เห็นทางระหว่างกัน)
  useEffect(() => {
    if (!landmark) return
    const hits = map.items.filter(i => itemLandmark(i as LayoutItem) === landmark)
    if (hits.length === 0) return
    const boxes = hits.map(i => viewBBox(itemBBox(i), view))
    if (target) boxes.push(viewBBox(itemBBox(target), view))
    const u = unionBBox(boxes)
    const grow = Math.max(0, 14 - u.w) / 2
    const growH = Math.max(0, 14 - u.h) / 2
    pz.focus(fitViewBox({ x: u.x - grow, y: u.y - growH, w: u.w + grow * 2, h: u.h + growH * 2 }, 0, 3))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landmark])

  const { ref, style, ...handlers } = pz.bind
  return (
    <div>
      <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
        <LayoutSvg
          ref={ref}
          style={style}
          svgProps={handlers}
          publicMap={map}
          lang={lang}
          viewBox={pz.viewBox}
          pxPerM={pz.pxPerM}
          highlightId={target ? target.id : null}
          highlightLabel={highlightLabel}
          landmark={landmark}
          ariaLabel={ariaLabel}
          className="block h-[min(56dvh,560px)] min-h-[300px] w-full select-none [&_text]:font-extrabold"
        />
        <div className="absolute right-2 top-2 flex flex-col gap-1.5">
          <button type="button" className={ICON_BTN} aria-label={t('zoom_in', lang)} onClick={() => pz.zoomBy(0.7)}>
            <Icon name="plus" />
          </button>
          <button type="button" className={ICON_BTN} aria-label={t('zoom_out', lang)} onClick={() => pz.zoomBy(1 / 0.7)}>
            <Icon name="minus" />
          </button>
        </div>
      </div>
      <p className="mt-1.5 text-center text-xs text-gray-500">{t('map_hint', lang)}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button type="button" className={BTN_SECONDARY} onClick={() => pz.fit()}>
          <Icon name="fit" />
          {t('view_all', lang)}
        </button>
        {target && tableBox && showTableButton && (
          <button type="button" className={BTN_SECONDARY} onClick={() => pz.focus(tableBox)}>
            <Icon name="target" />
            {t('back_to_table', lang)}
          </button>
        )}
      </div>
    </div>
  )
}
