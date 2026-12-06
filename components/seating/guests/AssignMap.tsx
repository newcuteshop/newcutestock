'use client'
// ===== ร้านผังงานแต่ง: จัดที่นั่งบนผัง — โต๊ะมีสีตามความเต็ม + "8/10" ; แตะโต๊ะ = เลือกเป้าหมาย ; ลากชิปชื่อมาวางบนโต๊ะได้ =====
// เลื่อน/ซูม: ลากนิ้วเดียว/เมาส์ = เลื่อน, สองนิ้ว = ซูม, ปุ่ม +/− และ "ทั้งผัง"
import { useMemo } from 'react'
import { Maximize, Minus, Plus } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { isTable, type LayoutDoc, type SeatTableFill } from '@/lib/seating'
import { docBBox, viewBBox, viewTransform } from '@/lib/seatingGeo'
import LayoutSvg from '@/components/seating/map/LayoutSvg'
import usePanZoom from '@/components/seating/map/usePanZoom'

export default function AssignMap({
  doc, fills, highlightId, onTableTap,
}: {
  doc: LayoutDoc
  fills: ReadonlyMap<string, SeatTableFill>
  /** โต๊ะที่กำลังลากชิปไปทับ หรือโต๊ะที่แตะดูอยู่ */
  highlightId: string | null
  onTableTap: (tableId: string) => void
}) {
  const content = useMemo(() => viewBBox(docBBox(doc), viewTransform(doc)), [doc])
  const pz = usePanZoom({ content, pad: 1, minWidth: 4, wheel: 'ctrl' })
  const { ref, style, ...handlers } = pz.bind

  return (
    <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-white">
      <LayoutSvg
        ref={ref}
        style={{ ...style, height: 'min(64dvh, 640px)', width: '100%', display: 'block' }}
        svgProps={handlers}
        viewBox={pz.viewBox}
        pxPerM={pz.pxPerM}
        doc={doc}
        lang="th"
        fills={fills}
        highlightId={highlightId}
        highlightLabel=""
        showEntrance
        ariaLabel="ผังงาน — แตะโต๊ะเพื่อจัดแขกที่เลือก"
        onItemClick={it => { if (isTable(it)) onTableTap(it.id) }}
      />
      <div className="absolute right-2 top-2 flex flex-col gap-2">
        <button type="button" className="btn-icon bg-white" aria-label="ซูมเข้า" onClick={() => pz.zoomBy(0.7)}>
          <Plus {...ICON_SM} />
        </button>
        <button type="button" className="btn-icon bg-white" aria-label="ซูมออก" onClick={() => pz.zoomBy(1 / 0.7)}>
          <Minus {...ICON_SM} />
        </button>
        <button type="button" className="btn-icon bg-white" aria-label="ดูทั้งผัง" onClick={() => pz.fit()}>
          <Maximize {...ICON_SM} />
        </button>
      </div>
    </div>
  )
}
