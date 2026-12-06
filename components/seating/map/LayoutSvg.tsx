// ===== ร้านผังงานแต่ง: วาดผังทั้งห้องเป็น SVG (หน่วยเมตร) — ตัวแก้ผัง / จัดที่นั่ง / หน้างาน / พิมพ์ / แผนที่ของแขก =====
// - viewBox อยู่ใน "พิกัดมุมมอง" (ห้องหมุนตาม view_rot แล้ว — ผังร้านตั้งต้น 180° = ทางเข้าอยู่ล่างจอ) ; ของวาดในพิกัดผังภายใน <g> ที่หมุน
// - แบบสาธารณะ (publicMap) ไม่มีรูปพื้นหลังเลย ; รูปพื้นหลังวาดเฉพาะเมื่อส่ง bgUrl (ตัวแก้ผัง/พิมพ์ — ห้ามส่งในหน้าแขก)
// - เน้นโต๊ะ (highlightId): วงหนา 0.25 ม. สี brand-600 + ป้าย "โต๊ะของคุณ / Your table" + โต๊ะอื่นจางลง 45% — ไม่มีแอนิเมชัน
// - เน้นจุดหมายตา (landmark): วงหนารอบทุกชิ้นของจุดนั้น (ห้องน้ำทุกจุด ฯลฯ)
// - หมุด "ทางเข้า / Enter here" ที่ทางเข้าหลัก (main) หรือทางเข้าแรก
// - เข้าถึงได้: role="img" + <title> ; แตะชิ้นไหน → onItemClick(item) (หาจาก data-item-id ของจุดที่แตะ)
// ไม่มี hook — ใช้ได้ทั้ง server และ client component (ตัวจัดการคลิกต้องส่งมาจาก client)
import { forwardRef, type MouseEvent, type ReactNode, type SVGProps } from 'react'
import type { LayoutDoc, LayoutItem, SeatLandmark, SeatLang, SeatPublicItem, SeatTableFill } from '@/lib/seating'
import { tableTitle } from '@/lib/seating'
import { itemLandmark, itemPub } from '@/lib/seatingItems'
import { docBBox, fitViewBox, itemBBox, mainEntrance, viewBBox, viewTransform, type BBox } from '@/lib/seatingGeo'
import ItemShape from './ItemShape'

export type MapItem = LayoutItem | SeatPublicItem
export type PublicMap = { room: { w: number; d: number }; view_rot: 0 | 90 | 180 | 270; items: SeatPublicItem[] }

export interface LayoutSvgProps {
  /** ผังเต็ม (หลังร้าน) — ส่ง doc หรือ publicMap อย่างใดอย่างหนึ่ง */
  doc?: LayoutDoc | null
  /** แผนที่ของแขก (seat_pub_event.map) */
  publicMap?: PublicMap | null
  /** ใช้รายการของชุดนี้แทนของใน doc/publicMap (เช่น กรองแล้ว / กำลังลาก) */
  items?: readonly MapItem[] | null
  lang?: SeatLang
  /** ทิศของแผนที่ (ไม่ส่ง = view_rot ของผัง) */
  viewRotation?: 0 | 90 | 180 | 270
  /** ความเต็มของโต๊ะ (EventStore.fills) — มี = สีพื้นโต๊ะตามสถานะ + ข้อความ "8/10" */
  fills?: ReadonlyMap<string, SeatTableFill> | null
  /** แสดงข้อความ "8/10" ใต้รหัสโต๊ะ (ค่าเริ่มต้น = มี fills) */
  showFillText?: boolean
  highlightId?: string | null
  /** ป้ายเหนือโต๊ะที่เน้น (ค่าเริ่มต้น "โต๊ะของคุณ" / "Your table") ; '' = ไม่แสดงป้าย */
  highlightLabel?: string
  landmark?: SeatLandmark | null
  onItemClick?: (item: MapItem, e: MouseEvent<SVGSVGElement>) => void
  /** กรอบมุมมอง (พิกัดมุมมอง) ; ไม่ส่ง = ทั้งห้อง + ของทุกชิ้น */
  viewBox?: BBox | string | null
  className?: string
  ariaLabel: string
  /** วาดเฉพาะของที่ "แสดงในแผนที่ของแขก" (ใช้กับ doc เวลาพิมพ์แผนที่ให้แขก) */
  pubOnly?: boolean
  showGrid?: boolean
  /** ป้ายขนาดห้อง "56 ม." ที่ขอบบนและขอบซ้าย (ตัวแก้ผัง/พิมพ์แปลน) */
  showDimensions?: boolean
  showEntrance?: boolean
  showLabels?: boolean
  /** รูปพื้นหลังของผัง (doc.bg) — ตัวแก้ผัง/พิมพ์เท่านั้น */
  bgUrl?: string | null
  /** พิกเซลบนจอต่อ 1 เมตร (usePanZoom.pxPerM) — ใช้ซ่อนตัวอักษร/เก้าอี้ที่เล็กเกินไป ; ค่าเริ่มต้น 12 */
  pxPerM?: number
  /** ของเพิ่มเติมในพิกัดผัง (วาดทับของทั้งหมด เช่น กรอบที่เลือก/ที่จับย่อขยายของตัวแก้ผัง) */
  roomChildren?: ReactNode
  /** ของเพิ่มเติมในพิกัดมุมมอง (วาดบนสุด) */
  children?: ReactNode
  /** props เพิ่มของ <svg> (เช่น bind จาก usePanZoom ยกเว้น ref) */
  svgProps?: Omit<SVGProps<SVGSVGElement>, 'ref' | 'viewBox' | 'className' | 'role' | 'aria-label' | 'onClick'>
  style?: React.CSSProperties
}

function boxAttr(b: BBox): string {
  const r = (n: number) => Math.round(n * 1000) / 1000
  return `${r(b.x)} ${r(b.y)} ${r(b.w)} ${r(b.h)}`
}

function gridPath(w: number, d: number, step: number, every = 1): string {
  if (!(step > 0)) return ''
  const parts: string[] = []
  const nx = Math.floor(w / step)
  const ny = Math.floor(d / step)
  if (nx > 2000 || ny > 2000) return ''
  for (let i = 1; i <= nx; i++) {
    if (i % every !== 0) continue
    const x = Math.round(i * step * 1000) / 1000
    if (x < w) parts.push(`M${x} 0V${d}`)
  }
  for (let j = 1; j <= ny; j++) {
    if (j % every !== 0) continue
    const y = Math.round(j * step * 1000) / 1000
    if (y < d) parts.push(`M0 ${y}H${w}`)
  }
  return parts.join('')
}

const LayoutSvg = forwardRef<SVGSVGElement, LayoutSvgProps>(function LayoutSvg(
  {
    doc = null, publicMap = null, items: itemsOverride = null, lang = 'th', viewRotation, fills = null, showFillText,
    highlightId = null, highlightLabel, landmark = null, onItemClick, viewBox = null, className, ariaLabel,
    pubOnly = false, showGrid = false, showDimensions = false, showEntrance = true, showLabels = true,
    bgUrl = null, pxPerM = 12, roomChildren, children, svgProps, style,
  },
  ref,
) {
  const room = doc?.room ?? publicMap?.room ?? { w: 30, d: 20 }
  const baseRot = viewRotation ?? doc?.view_rot ?? publicMap?.view_rot ?? 0
  const view = viewTransform({ room, view_rot: baseRot })
  let items: readonly MapItem[] = itemsOverride ?? doc?.items ?? publicMap?.items ?? []
  if (pubOnly && !publicMap) items = items.filter(it => itemPub(it as LayoutItem))

  const vb: BBox = typeof viewBox === 'string' || viewBox
    ? (typeof viewBox === 'string' ? (() => {
        const n = viewBox.trim().split(/[\s,]+/).map(Number)
        return n.length === 4 && n.every(Number.isFinite) ? { x: n[0], y: n[1], w: n[2], h: n[3] } : { x: 0, y: 0, w: room.w, h: room.d }
      })() : viewBox)
    : fitViewBox(viewBBox(docBBox({ room, items: items as LayoutItem[] }), view), 0, 1)

  // ขนาดป้าย/หมุด: อ่านได้ทั้งตอนดูทั้งห้องและตอนซูมใกล้ (อย่างน้อย ~1/32 ของความกว้างมุมมอง)
  const markFs = Math.max(0.7, vb.w / 32)
  const showFill = showFillText ?? !!fills
  const grid = doc?.grid ?? 0.5

  const highlighted = highlightId ? items.find(i => i.id === highlightId) ?? null : null
  const entrance = showEntrance ? mainEntrance(items as (MapItem & { id: string })[]) : null

  function handleClick(e: MouseEvent<SVGSVGElement>) {
    if (!onItemClick) return
    const el = (e.target as Element | null)?.closest?.('[data-item-id]')
    const id = el?.getAttribute('data-item-id')
    if (!id) return
    const it = items.find(i => i.id === id)
    if (it) onItemClick(it, e)
  }

  // ป้ายเหนือโต๊ะที่เน้น (พิกัดมุมมอง)
  let badge: ReactNode = null
  if (highlighted) {
    const label = highlightLabel ?? (lang === 'en' ? 'Your table' : 'โต๊ะของคุณ')
    if (label) {
      const b = viewBBox(itemBBox(highlighted), view)
      const fs = markFs
      const wBadge = Math.max(Array.from(label).length * fs * 0.6 + fs * 1.2, fs * 4)
      const hBadge = fs * 1.6
      const cx = b.x + b.w / 2
      const top = b.y - fs * 0.6 - hBadge
      badge = (
        <g aria-hidden="true">
          <rect x={cx - wBadge / 2} y={top} width={wBadge} height={hBadge} rx={hBadge / 2} style={{ fill: 'rgb(var(--c-brand-600))' }} />
          <text x={cx} y={top + hBadge * 0.68} textAnchor="middle" fontSize={fs} fontWeight={700} style={{ fill: '#FFFFFF' }}>{label}</text>
        </g>
      )
    }
  }

  // หมุดทางเข้า (พิกัดมุมมอง)
  let entranceMark: ReactNode = null
  if (entrance) {
    const p = view.toView({ x: entrance.x, y: entrance.y })
    const s = markFs * 1.5
    const label = lang === 'en' ? 'Enter here' : 'ทางเข้า'
    entranceMark = (
      <g aria-hidden="true">
        <path
          d={`M${p.x} ${p.y}c${-s * 0.55} ${-s * 0.75} ${-s * 0.6} ${-s * 1.05} ${-s * 0.6} ${-s * 1.3}a${s * 0.6} ${s * 0.6} 0 0 1 ${s * 1.2} 0c0 ${s * 0.25} ${-s * 0.05} ${s * 0.55} ${-s * 0.6} ${s * 1.3}z`}
          style={{ fill: '#216641', stroke: '#FFFFFF' }} strokeWidth={1.5} vectorEffect="non-scaling-stroke"
        />
        <circle cx={p.x} cy={p.y - s * 1.3} r={s * 0.22} style={{ fill: '#FFFFFF' }} />
        <text x={p.x} y={p.y + markFs * 1.25} textAnchor="middle" fontSize={markFs} fontWeight={700}
          style={{ fill: '#216641', paintOrder: 'stroke', stroke: '#FFFFFF', strokeLinejoin: 'round' }} strokeWidth={markFs * 0.25}>
          {label}
        </text>
      </g>
    )
  }

  let dims: ReactNode = null
  if (showDimensions) {
    const vr = view.viewRoom
    const fs = Math.max(0.5, vb.w / 50)
    dims = (
      <g aria-hidden="true" style={{ fill: 'rgb(var(--c-gray-600))' }}>
        <text x={vr.w / 2} y={-fs * 0.6} textAnchor="middle" fontSize={fs} fontWeight={600}>{`${vr.w} ม.`}</text>
        <text x={-fs * 0.6} y={vr.d / 2} textAnchor="middle" fontSize={fs} fontWeight={600}
          transform={`rotate(-90 ${-fs * 0.6} ${vr.d / 2})`}>{`${vr.d} ม.`}</text>
      </g>
    )
  }

  const bg = bgUrl && doc?.bg ? doc.bg : null

  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={boxAttr(vb)}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={ariaLabel}
      className={className}
      style={style}
      onClick={onItemClick ? handleClick : undefined}
      {...svgProps}
    >
      <title>{ariaLabel}</title>
      {dims}
      <g transform={view.svgTransform || undefined}>
        <rect x={0} y={0} width={room.w} height={room.d} style={{ fill: '#FFFFFF', stroke: 'rgb(var(--c-gray-400))' }}
          strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        {bg && bgUrl && (
          // รูปพื้นหลังตกแต่ง (ผังจริงที่ร้านอัปโหลด) อยู่ใน <svg role="img"> ที่มีชื่อแล้ว
          <image href={bgUrl} x={bg.x} y={bg.y} width={bg.w} height={bg.h} opacity={bg.opacity} preserveAspectRatio="none" />
        )}
        {showGrid && (
          <>
            <path d={gridPath(room.w, room.d, grid)} style={{ fill: 'none', stroke: 'rgb(var(--c-gray-200))' }} strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
            <path d={gridPath(room.w, room.d, 5)} style={{ fill: 'none', stroke: 'rgb(var(--c-gray-300))' }} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          </>
        )}
        {items.map(it => {
          const isT = it.type === 'table'
          const f = isT && fills ? fills.get(it.id) ?? null : null
          const lmHit = !!landmark && itemLandmark(it as LayoutItem) === landmark
          return (
            <ItemShape
              key={it.id}
              item={it}
              lang={lang}
              state={f ? f.state : null}
              fill={f && showFill ? { fill: f.fill, seats: f.seats } : null}
              highlight={it.id === highlightId || lmHit}
              dim={!!highlightId && isT && it.id !== highlightId}
              showLabel={showLabels}
              detail={pxPerM}
              viewRot={view.rot}
            />
          )
        })}
        {roomChildren}
      </g>
      {entranceMark}
      {badge}
      {children}
    </svg>
  )
})

export default LayoutSvg

/** ชื่อเต็มของโต๊ะสำหรับ aria-label / ป้ายในแผนที่ (ใช้ร่วมกับ LayoutSvg) */
export function mapTableTitle(item: MapItem, lang: SeatLang = 'th'): string {
  return tableTitle(item as LayoutItem, lang)
}
