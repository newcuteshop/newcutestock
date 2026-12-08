'use client'
// ===== ร้านผังงานแต่ง: จัดที่นั่งบนผัง — โต๊ะมีสีตามความเต็ม + "8/10" ; แตะโต๊ะ = จัดแขกที่เลือก / เปิดหน้าต่างโต๊ะ ; ลากชิปชื่อมาวางบนโต๊ะได้ =====
// หน้าตาเดียวกับแท็บ "ผัง" (ตัวแก้ผัง): ทิศตามที่วางผัง (viewRotation 0 — ไม่หมุนตาม view_rot ของแผนที่แขก) + รูปพื้นหลัง + ตาราง
//   ไม่วาดชื่อโซน/วัตถุ (เหมือนค่าเริ่มต้นของตัวแก้ผัง) ; รหัสโต๊ะ/ความเต็ม/ป้ายข้อความยังแสดง
// แตะพลาดโต๊ะเล็กน้อย (มือถือดูทั้งผัง โต๊ะเล็กราว 10px) = เลือกโต๊ะที่ใกล้จุดแตะที่สุดภายใน TAP_SLOP_PX บนจอ
// เลื่อน/ซูม: ลากนิ้วเดียว/เมาส์ = เลื่อน, สองนิ้ว = ซูม, ปุ่ม +/− และ "ทั้งผัง"
// ซูมใกล้ = วาดชื่อ/เก้าอี้เฉพาะรอบจอ (pz.cullBox — คงที่ระหว่างนิ้วแตะ) ; โต๊ะนอกจอยังมีตัวโต๊ะ + data-table-id (วางชิปได้ตามเดิม)
import { useCallback, useMemo, useRef, type MouseEvent } from 'react'
import { Maximize, Minus, Plus } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { isTable, type LayoutDoc, type SeatTableFill } from '@/lib/seating'
import { docBBox, itemBBox } from '@/lib/seatingGeo'
import LayoutSvg from '@/components/seating/map/LayoutSvg'
import MapLegend from '@/components/seating/map/MapLegend'
import usePanZoom from '@/components/seating/map/usePanZoom'
import { seatPublicUrl } from '@/components/seating/storage'

/** ระยะแตะพลาดที่ยังนับว่าแตะโต๊ะ (พิกเซลบนจอ วัดจากขอบกล่องโต๊ะ) */
const TAP_SLOP_PX = 22

export default function AssignMap({
  doc, fills, highlightId, onTableTap,
}: {
  doc: LayoutDoc
  fills: ReadonlyMap<string, SeatTableFill>
  /** โต๊ะที่กำลังลากชิปไปทับ หรือโต๊ะที่แตะดูอยู่ */
  highlightId: string | null
  onTableTap: (tableId: string) => void
}) {
  // มุมมองตัวแก้ผัง = พิกัดผังตรงๆ (ไม่หมุน) → กรอบ content = docBBox เหมือน EditorCanvas
  const content = useMemo(() => docBBox(doc), [doc])
  const pz = usePanZoom({ content, pad: 1, minWidth: 4, wheel: 'ctrl' })
  const { ref: pzRef, style, ...handlers } = pz.bind
  const svgEl = useRef<SVGSVGElement | null>(null)
  const setRef = useCallback((el: SVGSVGElement | null) => {
    svgEl.current = el
    pzRef(el)
  }, [pzRef])
  const bgUrl = doc.bg ? seatPublicUrl(doc.bg.path) || null : null
  const tables = useMemo(() => doc.items.filter(isTable).map(it => ({ id: it.id, box: itemBBox(it) })), [doc.items])

  // แตะไม่โดนโต๊ะพอดี → โต๊ะที่ใกล้ที่สุดภายในระยะ TAP_SLOP_PX (คลิกหลังลาก/ถ่างถูก usePanZoom กันไว้แล้ว ; แตะโดนโต๊ะ = onItemClick กันซ้ำด้วย preventDefault)
  function onNearMiss(e: MouseEvent<HTMLDivElement>) {
    if (e.defaultPrevented) return
    const svg = svgEl.current
    if (!svg || !(e.target instanceof Element) || !svg.contains(e.target)) return
    const p = pz.clientToView(e.clientX, e.clientY)
    if (!p || !(pz.pxPerM > 0)) return
    const slop = TAP_SLOP_PX / pz.pxPerM
    let best: string | null = null
    let bestD = Infinity
    for (const t of tables) {
      const dx = Math.max(t.box.x - p.x, 0, p.x - (t.box.x + t.box.w))
      const dy = Math.max(t.box.y - p.y, 0, p.y - (t.box.y + t.box.h))
      const d = Math.hypot(dx, dy)
      if (d <= slop && d < bestD) {
        bestD = d
        best = t.id
      }
    }
    if (best) onTableTap(best)
  }

  return (
    <div>
      <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-white" onClick={onNearMiss}>
        <LayoutSvg
          ref={setRef}
          style={{ ...style, height: 'min(64dvh, 640px)', width: '100%', display: 'block', cursor: 'grab' }}
          svgProps={{
            ...handlers,
            // 08/12/2569 เมาส์: ลากตรงไหนก็เลื่อนผัง (โต๊ะในหน้านี้ลากย้ายไม่ได้ — แค่แตะเลือก) → มือ / มือกำตอนกดค้าง
            onPointerDown: e => {
              if (e.pointerType === 'mouse' && e.button === 0) e.currentTarget.style.cursor = 'grabbing'
              handlers.onPointerDown(e)
            },
            onPointerUp: e => { e.currentTarget.style.cursor = 'grab'; handlers.onPointerUp(e) },
            onPointerCancel: e => { e.currentTarget.style.cursor = 'grab'; handlers.onPointerCancel(e) },
          }}
          viewBox={pz.viewBox}
          pxPerM={pz.detail}
          livePxPerM={pz.pxPerM}
          cullBox={pz.cullBox}
          doc={doc}
          viewRotation={0}
          bgUrl={bgUrl}
          showGrid
          fills={fills}
          highlightId={highlightId}
          highlightLabel=""
          showEntrance
          objectLabels={false}
          ariaLabel="ผังงาน — แตะโต๊ะเพื่อเลือกแขกลงโต๊ะ หรือจัดแขกที่เลือกไว้"
          svgTitle={false}
          onItemClick={(it, e) => {
            if (!isTable(it)) return
            e.preventDefault()
            onTableTap(it.id)
          }}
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
      {/* 07/12/2569 คำอธิบายสีสถานะโต๊ะ (ว่าง/ใกล้เต็ม/เต็ม/เกิน) — สีเดียวกับพื้นโต๊ะในผัง */}
      <MapLegend items={doc.items} mode="state" layout="strip" className="mt-1.5" />
    </div>
  )
}
