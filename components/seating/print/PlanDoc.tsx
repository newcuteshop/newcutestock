// แปลนจัดโต๊ะ (A3/A4 แนวนอน, บันทึกเป็นรูปได้): ผังทั้งห้องพร้อมตาราง ขนาดห้อง รหัสโต๊ะ + ที่นั่ง (จัดแล้ว/ที่นั่ง)
// ตัวเลือก: ชื่อแขกใต้โต๊ะ (ชื่อเล่น/ชื่อต้น) · รูปพื้นหลังของผัง (เฉพาะเมื่อติ๊ก)
import { forwardRef } from 'react'
import { coupleTitle, type SeatEvent, type SeatParty, type SeatTableFill } from '@/lib/seating'
import { formatThaiDayLong } from '@/lib/format'
import { itemBBox, viewBBox, viewTransform } from '@/lib/seatingGeo'
import LayoutSvg from '@/components/seating/map/LayoutSvg'
import { seatPublicUrl } from '@/components/seating/storage'
import { DocHead, SeatDocFrame, u, type PaperSize } from './SeatDocKit'
import { byThaiName, shortName, type TableInfo } from './printModel'

const PlanDoc = forwardRef<HTMLDivElement, {
  event: SeatEvent
  parties: readonly SeatParty[]
  tables: readonly TableInfo[]
  fills: ReadonlyMap<string, SeatTableFill>
  paper: PaperSize
  names: boolean
  showFill: boolean
  bg: boolean
}>(function PlanDoc({ event, parties, tables, fills, paper, names, showFill, bg }, ref) {
  const doc = event.layout
  const view = viewTransform(doc)
  let seats = 0
  for (const t of tables) seats += t.table.seats ?? 0
  const seated = tables.reduce((n, t) => n + (fills.get(t.table.id)?.fill ?? 0), 0)

  let labels: JSX.Element | null = null
  if (names) {
    const fs = 0.32
    labels = (
      <g aria-hidden="true" style={{ fill: '#222222' }}>
        {tables.map(t => {
          const ps = parties.filter(p => p.table_id === t.table.id).sort(byThaiName).map(shortName).filter(Boolean)
          if (ps.length === 0) return null
          const b = viewBBox(itemBBox(t.table), view)
          const perLine = Math.max(2, Math.floor((b.w + 1) / (fs * 3.2)))
          const lines: string[] = []
          for (let i = 0; i < ps.length && lines.length < 4; i += perLine) lines.push(ps.slice(i, i + perLine).join(', '))
          const shown = lines.join(', ').split(', ').length
          if (shown < ps.length) lines[lines.length - 1] += ` +${ps.length - shown}`
          const cx = b.x + b.w / 2
          return (
            <text key={t.table.id} x={cx} y={b.y + b.h + fs * 1.2} fontSize={fs} textAnchor="middle"
              style={{ paintOrder: 'stroke', stroke: '#FFFFFF', strokeLinejoin: 'round' }} strokeWidth={fs * 0.3}>
              {lines.map((l, i) => <tspan key={i} x={cx} dy={i === 0 ? 0 : fs * 1.15}>{l}</tspan>)}
            </text>
          )
        })}
      </g>
    )
  }

  return (
    <SeatDocFrame ref={ref} paper={paper} orientation="landscape" label="แปลนจัดโต๊ะ">
      <DocHead
        title={`แปลนจัดโต๊ะ · ${coupleTitle(event)}`}
        sub={`${formatThaiDayLong(event.event_date)}${event.venue_name ? ` · ${event.venue_name}` : ''}`}
        meta={<>ห้อง {doc.room.w} × {doc.room.d} ม.<br />{tables.length} โต๊ะ · {seats} ที่นั่ง · จัดแล้ว {seated} คน</>}
      />
      <LayoutSvg
        seatNumbers={false}
        doc={doc}
        fills={fills}
        showFillText={showFill}
        showGrid
        showDimensions
        pxPerM={30}
        variant="print"
        bgUrl={bg && doc.bg ? seatPublicUrl(doc.bg.path) : null}
        ariaLabel={`แปลนจัดโต๊ะ ${coupleTitle(event)}`}
        style={{ display: 'block', width: '100%', height: u(148) }}
      >
        {labels}
      </LayoutSvg>
      <p className="sdoc-small" style={{ marginTop: u(2) }}>
        ตารางช่องเล็ก = {doc.grid} ม. · ช่องใหญ่ = 5 ม.{showFill ? ' · ตัวเลขใต้รหัสโต๊ะ = คนที่จัดแล้ว/ที่นั่ง' : ''}
        {' '}· สีพื้นโต๊ะ: เขียว ว่าง · เหลือง ใกล้เต็ม · น้ำตาล เต็ม · แดง เกิน
      </p>
    </SeatDocFrame>
  )
})

export default PlanDoc
