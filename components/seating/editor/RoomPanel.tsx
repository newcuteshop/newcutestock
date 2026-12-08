'use client'
// ===== ตัวแก้ผัง: แผงห้อง (ไม่ได้เลือกชิ้นใด) — ขนาดห้อง, ช่องกริด, ทิศแผนที่ของแขก (+ตัวอย่าง), สรุปโต๊ะ/ที่นั่ง, พื้นหลัง, เครื่องมือ, คำอธิบายสี =====
import type { ReactNode } from 'react'
import { ImageIcon } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { LAYOUT_LIMITS, tablesOf, type LayoutDoc, type SeatTableFill } from '@/lib/seating'
import { mainEntrance, viewTransform } from '@/lib/seatingGeo'
import LayoutSvg from '@/components/seating/map/LayoutSvg'
import MapLegend from '@/components/seating/map/MapLegend'
import { NumField, Segmented } from './fields'

const GRIDS = [{ value: 0.25, label: '0.25 ม.' }, { value: 0.5, label: '0.5 ม.' }, { value: 1, label: '1 ม.' }] as const
const ROTS = [{ value: 0, label: '0°' }, { value: 90, label: '90°' }, { value: 180, label: '180°' }, { value: 270, label: '270°' }] as const

/** ทางเข้าอยู่ด้านไหนของจอแขก */
export function entranceSideText(doc: LayoutDoc): string {
  const ent = mainEntrance(doc.items)
  if (!ent) return 'ยังไม่มีทางเข้าในผัง — เพิ่ม "ทางเข้า" เพื่อให้แขกเห็นหมุดทางเข้า'
  const v = viewTransform(doc)
  const p = v.toView({ x: ent.x, y: ent.y })
  const dx = p.x / v.viewRoom.w - 0.5
  const dy = p.y / v.viewRoom.d - 0.5
  const side = Math.abs(dy) >= Math.abs(dx) ? (dy > 0 ? 'ล่าง' : 'บน') : dx > 0 ? 'ขวา' : 'ซ้าย'
  return `แขกจะเห็นทางเข้าอยู่ด้าน${side}ของจอ`
}

export default function RoomPanel({
  doc, commit, fills, eventMode, onBg, tools,
}: {
  doc: LayoutDoc
  commit: (doc: LayoutDoc) => void
  fills: ReadonlyMap<string, SeatTableFill> | null
  eventMode: boolean
  onBg: () => void
  tools: ReactNode
}) {
  const tables = tablesOf(doc)
  const seats = tables.reduce((s, t) => s + (t.seats ?? 0), 0)
  let filled = 0
  let free = 0
  if (fills) for (const t of tables) {
    const f = fills.get(t.id)
    if (f) { filled += f.fill; free += f.free }
  }
  const L = LAYOUT_LIMITS

  return (
    <div className="space-y-4">
      <section className="panel p-3 text-sm text-gray-800" aria-label="สรุปผัง">
        <p className="font-semibold text-gray-900">{`ห้อง ${doc.room.w} × ${doc.room.d} ม.`}</p>
        <p>
          {`โต๊ะ ${tables.length} · ที่นั่ง ${seats}`}
          {eventMode && fills ? ` · จัดแล้ว ${filled} ที่ · ว่าง ${free} ที่` : ''}
        </p>
      </section>

      <fieldset className="space-y-3">
        <legend className="field-label">ขนาดห้อง</legend>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="กว้าง" unit="m" value={doc.room.w} min={L.roomMin} max={L.roomMax} onCommit={n => n !== null && commit({ ...doc, room: { ...doc.room, w: n } })} />
          <NumField label="ลึก" unit="m" value={doc.room.d} min={L.roomMin} max={L.roomMax} onCommit={n => n !== null && commit({ ...doc, room: { ...doc.room, d: n } })} />
        </div>
      </fieldset>

      <Segmented label="ช่องกริด" value={doc.grid} options={GRIDS} onChange={v => commit({ ...doc, grid: v })} />

      <div className="space-y-2">
        <Segmented label="ทิศแผนที่ของแขก (หมุนทั้งผัง)" value={doc.view_rot} options={ROTS} onChange={v => commit({ ...doc, view_rot: v })} />
        <p className="field-hint !mt-0">{entranceSideText(doc)}</p>
        <div className="relative h-36 overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
          <LayoutSvg doc={doc} ariaLabel="ตัวอย่างแผนที่ที่แขกเห็น" className="absolute inset-0 h-full w-full" pubOnly showLabels={false} pxPerM={3} />
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="field-label">รูปพื้นหลัง (แปลนจริง)</span>
        <button type="button" className="btn-secondary w-full" onClick={onBg}>
          <ImageIcon {...ICON_SM} />
          {doc.bg ? 'ปรับรูปพื้นหลัง / เทียบสเกล' : 'ใส่รูปแปลนเป็นพื้นหลัง'}
        </button>
        <p className="field-hint">รูปพื้นหลังใช้ในหน้านี้และงานพิมพ์เท่านั้น แขกไม่เห็น</p>
      </div>

      <div className="space-y-2">
        <span className="field-label">เครื่องมือ</span>
        <div className="grid gap-2">{tools}</div>
      </div>

      {/* 07/12/2569 คำอธิบายสีของผังแบบ "2 มิติ สีสันชัด" — ผังของงานที่มีแขก = สีสถานะโต๊ะ (เหมือนในผัง) ; ผังสถานที่ = สีเก้าอี้ตามโซน */}
      <MapLegend items={doc.items} mode={eventMode && fills ? 'state' : 'staff'} layout="full" narrow />
    </div>
  )
}
