// ===== ร้านผังงานแต่ง: วาดผังทั้งห้องเป็น SVG (หน่วยเมตร) — ตัวแก้ผัง / จัดที่นั่ง / หน้างาน / พิมพ์ / แผนที่ของแขก =====
// - viewBox อยู่ใน "พิกัดมุมมอง" (ห้องหมุนตาม view_rot แล้ว — ผังร้านตั้งต้น 180° = ทางเข้าอยู่ล่างจอ) ; ของวาดในพิกัดผังภายใน <g> ที่หมุน
// - แบบสาธารณะ (publicMap) ไม่มีรูปพื้นหลังเลย ; รูปพื้นหลังวาดเฉพาะเมื่อส่ง bgUrl (ตัวแก้ผัง/พิมพ์ — ห้ามส่งในหน้าแขก)
// - เน้นโต๊ะ (highlightId): วงหนา 0.25 ม. สี brand-600 + ป้าย "โต๊ะของคุณ" + โต๊ะอื่นจางลง 45% — ไม่มีแอนิเมชัน
//   highlightTone='red' (หน้าแขกเท่านั้น): กรอบสี่เหลี่ยมสีแดง #DC2626 หนา 4px บนจอ (ไม่ย่อตามซูม) รอบกล่องโต๊ะ + ป้ายสีแดง
//   เห็นชัดแม้ดูทั้งห้องบนมือถือ 375px ; เรียบ ไม่มีเงา/เรืองแสง/แอนิเมชัน — หน้าหลังร้านไม่ส่ง = หน้าตาเดิม
// - เน้นจุดหมายตา (landmark): วงหนารอบทุกชิ้นของจุดนั้น (ห้องน้ำทุกจุด ฯลฯ)
// - หมุด "ทางเข้า" ที่ทางเข้าหลัก (main) หรือทางเข้าแรก
// - ตัวอักษรในผังเป็นภาษาไทยเท่านั้น (บอสสั่ง 06/12/2569: หน้าหาโต๊ะมีเฉพาะภาษาไทย)
// - fix-14: chairMarks = เก้าอี้ที่เน้นของโต๊ะเดียว (หน้าแขก = เก้าอี้ของแขกสีแดง) ; seatNumbers=false = ไม่วาดเลขบนเก้าอี้ (พิมพ์แปลน)
// - เข้าถึงได้: role="img" + <title> ; แตะชิ้นไหน → onItemClick(item) (หาจาก data-item-id ของจุดที่แตะ)
// - 07/12/2569 cullBox (แผนที่ที่เลื่อน/ซูมได้ — usePanZoom.cullBox): ชิ้นที่อยู่นอกช่วงนี้วาดแค่ตัวชิ้น ไม่มีชื่อ/เก้าอี้/ไอคอน
//   (ซูมใกล้ผังเต็ม ~1,300 ชิ้นเหลือเฉพาะรอบจอ — ถ่างนิ้วซ้ำๆ ไม่หนักขึ้นเรื่อยๆ บนมือถือรุ่นเก่า) ; โต๊ะที่เน้น/เก้าอี้ที่เน้น/จุดหมายตาวาดครบเสมอ
//   livePxPerM = พิกเซลต่อเมตรจริงตอนนี้ ใช้เฉพาะขนาดขั้นต่ำบนจอของเก้าอี้ที่เน้น/วงเน้น (pxPerM คงที่ระหว่างถ่าง — เก้าอี้แดงของแขกเคยบวมตอนถ่างเข้า)
// ไม่มี hook — ใช้ได้ทั้ง server และ client component (ตัวจัดการคลิกต้องส่งมาจาก client)
import { forwardRef, type MouseEvent, type ReactNode, type SVGProps } from 'react'
import type { LayoutDoc, LayoutItem, SeatLandmark, SeatPublicItem, SeatTableFill } from '@/lib/seating'
import { tableTitle } from '@/lib/seating'
import { itemLandmark, itemPub } from '@/lib/seatingItems'
import { docBBox, fitViewBox, itemBBox, mainEntrance, viewBBox, viewTransform, type BBox, type ViewTransform } from '@/lib/seatingGeo'
import { CHAIR_GAP, CHAIRS_PLAIN_MAX, chairRadius, hasSeatNumbers } from '@/lib/seatingChairs'
import ItemShape, { type ChairMark } from './ItemShape'

export type MapItem = LayoutItem | SeatPublicItem
export type PublicMap = { room: { w: number; d: number }; view_rot: 0 | 90 | 180 | 270; items: SeatPublicItem[] }

/** สีกรอบโต๊ะของแขก (แดงเข้ม — คอนทราสต์กับพื้นขาว/เทาอ่อน 4.8:1 และตัวอักษรขาวบนป้าย 4.8:1) */
export const GUEST_TABLE_RED = '#DC2626'

export interface LayoutSvgProps {
  /** ผังเต็ม (หลังร้าน) — ส่ง doc หรือ publicMap อย่างใดอย่างหนึ่ง */
  doc?: LayoutDoc | null
  /** แผนที่ของแขก (seat_pub_event.map) */
  publicMap?: PublicMap | null
  /** ใช้รายการของชุดนี้แทนของใน doc/publicMap (เช่น กรองแล้ว / กำลังลาก) */
  items?: readonly MapItem[] | null
  /** ทิศของแผนที่ (ไม่ส่ง = view_rot ของผัง) */
  viewRotation?: 0 | 90 | 180 | 270
  /** ความเต็มของโต๊ะ (EventStore.fills) — มี = สีพื้นโต๊ะตามสถานะ + ข้อความ "8/10" */
  fills?: ReadonlyMap<string, SeatTableFill> | null
  /** แสดงข้อความ "8/10" ใต้รหัสโต๊ะ (ค่าเริ่มต้น = มี fills) */
  showFillText?: boolean
  highlightId?: string | null
  /** ป้ายเหนือโต๊ะที่เน้น (ค่าเริ่มต้น "โต๊ะของคุณ") ; '' = ไม่แสดงป้าย */
  highlightLabel?: string
  /** สีการเน้นโต๊ะ: 'brand' (ค่าเริ่มต้น หน้าหลังร้าน) / 'red' = กรอบแดงหนา + ป้ายแดง (หน้าแขก) */
  highlightTone?: 'brand' | 'red'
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
  /** ชื่อโซน/วัตถุที่ไม่ใช่โต๊ะ (ตัวแก้ผังปิดได้ — ดู ItemShape.objectLabels) ; ค่าเริ่มต้น true */
  objectLabels?: boolean
  /** รูปพื้นหลังของผัง (doc.bg) — ตัวแก้ผัง/พิมพ์เท่านั้น */
  bgUrl?: string | null
  /** พิกเซลบนจอต่อ 1 เมตร (usePanZoom.detail — คงที่ระหว่างถ่างนิ้ว) — ใช้ซ่อนตัวอักษร/เก้าอี้ที่เล็กเกินไป ; ค่าเริ่มต้น 12 */
  pxPerM?: number
  /** พิกเซลต่อเมตรจริงตอนนี้ (usePanZoom.pxPerM) — ขนาดขั้นต่ำบนจอของเก้าอี้ที่เน้น/วงเน้นเท่านั้น ; ไม่ส่ง = pxPerM */
  livePxPerM?: number
  /** ช่วงที่วาดชื่อ/เก้าอี้ (พิกัดมุมมอง — usePanZoom.cullBox) ; ชิ้นที่ไม่ทับช่วงนี้วาดแค่ตัวชิ้น ; ไม่ส่ง = วาดครบทุกชิ้น (พิมพ์/ภาพ/ตัวอย่าง) */
  cullBox?: BBox | null
  /** ของเพิ่มเติมในพิกัดผัง (วาดทับของทั้งหมด เช่น กรอบที่เลือก/ที่จับย่อขยายของตัวแก้ผัง) */
  roomChildren?: ReactNode
  /** ของเพิ่มเติมในพิกัดมุมมอง (วาดบนสุด) */
  children?: ReactNode
  /** props เพิ่มของ <svg> (เช่น bind จาก usePanZoom ยกเว้น ref) */
  svgProps?: Omit<SVGProps<SVGSVGElement>, 'ref' | 'viewBox' | 'className' | 'role' | 'aria-label' | 'onClick'>
  style?: React.CSSProperties
  /** เก้าอี้ที่เน้นของโต๊ะเดียว (ผู้เรียกต้อง memo) */
  chairMarks?: { tableId: string; marks: Readonly<Record<string, ChairMark>> } | null
  /** เลขที่นั่งบนเก้าอี้ (ค่าเริ่มต้น true) */
  seatNumbers?: boolean
}

/** ขนาดตัวอักษรป้าย/หมุดในแผนที่ (เมตร) ที่ความกว้างมุมมอง vbW — อ่านได้ทั้งตอนดูทั้งห้องและตอนซูมใกล้ (อย่างน้อย ~1/32 ของความกว้างมุมมอง) */
export function mapMarkFs(vbW: number): number {
  return Math.max(0.7, vbW / 32)
}

/** ตำแหน่งกรอบ (โทนแดง) + ป้ายเหนือโต๊ะที่เน้น ในพิกัดมุมมอง — ใช้ทั้งตอนวาดและตอนแผนที่ของแขกขยับให้เห็นครบ
 *  b = กล่องโต๊ะ (viewBBox) ; label '' = ไม่มีป้าย ; โทน brand = ไม่มีกรอบ (frame = กล่องโต๊ะ) */
export function highlightGeometry(b: BBox, fs: number, label: string, red: boolean, minPad = 0): { frame: BBox; badge: BBox | null } {
  // กรอบ: ห่างขอบโต๊ะ ≥ 0.4 ม. และกว้างอย่างน้อย 2.2 เท่าตัวอักษรป้าย (ดูทั้งห้องบนมือถือยังเห็นเป็นกรอบ ไม่ใช่จุด)
  //   โต๊ะที่วาดเก้าอี้: ห่างพ้นเก้าอี้ (minPad = framePad(item)) กรอบไม่ตัดผ่านเก้าอี้
  const pad = red ? Math.max(0.4, minPad, fs * 0.45, (fs * 2.2 - Math.min(b.w, b.h)) / 2) : 0
  const frame = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }
  if (!label) return { frame, badge: null }
  const wBadge = Math.max(Array.from(label).length * fs * 0.6 + fs * 1.2, fs * 4)
  const hBadge = fs * 1.6
  const cx = b.x + b.w / 2
  return { frame, badge: { x: cx - wBadge / 2, y: frame.y - fs * 0.6 - hBadge, w: wBadge, h: hBadge } }
}

/** ระยะกรอบแดงที่พ้นเก้าอี้ของโต๊ะนี้ (เมตร) — โต๊ะที่ไม่วาดเก้าอี้ = 0 */
export function framePad(item: MapItem | null | undefined, marked = false): number {
  if (!item || item.type !== 'table') return 0
  const draws = hasSeatNumbers(item as LayoutItem) || marked || (item.seats ?? 0) <= CHAIRS_PLAIN_MAX
  return draws && (item.seats ?? 0) > 0 ? CHAIR_GAP + 2 * chairRadius(item) + 0.15 : 0
}

/** ป้ายเหนือโต๊ะที่เน้นเมื่อไม่ส่ง highlightLabel */
export const DEFAULT_HIGHLIGHT_LABEL = 'โต๊ะของคุณ'

// กล่องของชิ้นในพิกัดมุมมอง (ใช้ตัดชิ้นนอกจอ) — จำไว้ต่อชิ้น (ชิ้นเดิม = ก้อนเดิมทุกเฟรมระหว่างเลื่อน/ซูม ; ชิ้นที่กำลังลากเป็นก้อนใหม่ = คิดใหม่)
const VIEW_BOX_CACHE = new WeakMap<object, { key: string; box: BBox }>()

function itemViewBox(it: MapItem, view: ViewTransform, key: string): BBox {
  const hit = VIEW_BOX_CACHE.get(it)
  if (hit && hit.key === key) return hit.box
  const box = viewBBox(itemBBox(it), view)
  VIEW_BOX_CACHE.set(it, { key, box })
  return box
}

function overlaps(a: BBox, b: BBox): boolean {
  return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h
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
    doc = null, publicMap = null, items: itemsOverride = null, viewRotation, fills = null, showFillText,
    highlightId = null, highlightLabel, highlightTone = 'brand', landmark = null, onItemClick, viewBox = null, className, ariaLabel,
    pubOnly = false, showGrid = false, showDimensions = false, showEntrance = true, showLabels = true, objectLabels = true,
    bgUrl = null, pxPerM = 12, livePxPerM, cullBox = null, roomChildren, children, svgProps, style, chairMarks = null, seatNumbers = true,
  },
  ref,
) {
  const room = doc?.room ?? publicMap?.room ?? { w: 30, d: 20 }
  const baseRot = viewRotation ?? doc?.view_rot ?? publicMap?.view_rot ?? 0
  const view = viewTransform({ room, view_rot: baseRot })
  const viewKey = `${view.rot}|${room.w}|${room.d}`
  let items: readonly MapItem[] = itemsOverride ?? doc?.items ?? publicMap?.items ?? []
  if (pubOnly && !publicMap) items = items.filter(it => itemPub(it as LayoutItem))

  const vb: BBox = typeof viewBox === 'string' || viewBox
    ? (typeof viewBox === 'string' ? (() => {
        const n = viewBox.trim().split(/[\s,]+/).map(Number)
        return n.length === 4 && n.every(Number.isFinite) ? { x: n[0], y: n[1], w: n[2], h: n[3] } : { x: 0, y: 0, w: room.w, h: room.d }
      })() : viewBox)
    : fitViewBox(viewBBox(docBBox({ room, items: items as LayoutItem[] }), view), 0, 1)

  // ขนาดป้าย/หมุด: อ่านได้ทั้งตอนดูทั้งห้องและตอนซูมใกล้ (อย่างน้อย ~1/32 ของความกว้างมุมมอง)
  const markFs = mapMarkFs(vb.w)
  const showFill = showFillText ?? !!fills
  const grid = doc?.grid ?? 0.5

  const highlighted = highlightId ? items.find(i => i.id === highlightId) ?? null : null
  const entrance = showEntrance ? mainEntrance(items as (MapItem & { id: string })[]) : null

  function handleClick(e: MouseEvent<SVGSVGElement>) {
    if (!onItemClick) return
    // usePanZoom จับ pointer ไว้ที่ <svg> → คลิกเมาส์ (Chrome) มีเป้าเป็น <svg> เอง → หาชิ้นจากจุดที่คลิกแทน
    let el: Element | null = (e.target as Element | null)?.closest?.('[data-item-id]') ?? null
    if (!el && typeof document !== 'undefined' && typeof document.elementFromPoint === 'function') {
      el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-item-id]') ?? null
      if (el && !e.currentTarget.contains(el)) el = null
    }
    const id = el?.getAttribute('data-item-id')
    if (!id) return
    const it = items.find(i => i.id === id)
    if (it) onItemClick(it, e)
  }

  // ป้ายเหนือโต๊ะที่เน้น (พิกัดมุมมอง) ; โทนแดง = กรอบแดงรอบกล่องโต๊ะ + ป้ายแดงเหนือกรอบ
  const red = highlightTone === 'red'
  let badge: ReactNode = null
  let frame: ReactNode = null
  if (highlighted) {
    const b = viewBBox(itemBBox(highlighted), view)
    const fs = markFs
    const label = highlightLabel ?? DEFAULT_HIGHLIGHT_LABEL
    const g = highlightGeometry(b, fs, label, red, framePad(highlighted, chairMarks?.tableId === highlighted.id))
    const fr = g.frame
    if (red) {
      frame = (
        <rect x={fr.x} y={fr.y} width={fr.w} height={fr.h} rx={Math.min(fr.w, fr.h) * 0.08} aria-hidden="true"
          data-guest-frame="" style={{ fill: 'none', stroke: GUEST_TABLE_RED }} strokeWidth={4} vectorEffect="non-scaling-stroke" />
      )
    }
    if (g.badge) {
      const bd = g.badge
      badge = (
        <g aria-hidden="true">
          <rect x={bd.x} y={bd.y} width={bd.w} height={bd.h} rx={bd.h / 2}
            style={{ fill: red ? GUEST_TABLE_RED : 'rgb(var(--c-brand-600))' }} />
          <text x={b.x + b.w / 2} y={bd.y + bd.h * 0.68} textAnchor="middle" fontSize={fs} fontWeight={700} style={{ fill: '#FFFFFF' }}>{label}</text>
        </g>
      )
    }
  }

  // หมุดทางเข้า (พิกัดมุมมอง)
  let entranceMark: ReactNode = null
  if (entrance) {
    const p = view.toView({ x: entrance.x, y: entrance.y })
    const s = markFs * 1.5
    const label = 'ทางเข้า'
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
          const hl = (it.id === highlightId && !red) || lmHit
          const marks = chairMarks && chairMarks.tableId === it.id ? chairMarks.marks : null
          // ชิ้นที่ต้องเห็นเสมอ (โต๊ะที่เน้น/เก้าอี้ที่เน้น/จุดหมายตา) ไม่ถูกตัด ; ที่เหลือนอกช่วง cullBox = แค่ตัวชิ้น
          const keep = it.id === highlightId || hl || !!marks
          const lite = !!cullBox && !keep && !overlaps(itemViewBox(it, view, viewKey), cullBox)
          return (
            <ItemShape
              key={it.id}
              item={it}
              state={f ? f.state : null}
              fill={f && showFill ? f : null /* ส่งก้อนเดิม (ไม่สร้างใหม่ทุกครั้ง) — ItemShape ที่ memo ไว้ไม่ต้องวาดใหม่ตอนเลื่อน/ซูม */}
              highlight={hl}
              dim={!!highlightId && isT && it.id !== highlightId}
              showLabel={showLabels}
              objectLabels={objectLabels}
              detail={pxPerM}
              sizePx={(hl || marks) && livePxPerM ? livePxPerM : undefined}
              lite={lite}
              viewRot={view.rot}
              chairMarks={marks}
              seatNumbers={seatNumbers}
            />
          )
        })}
        {roomChildren}
      </g>
      {frame}
      {entranceMark}
      {badge}
      {children}
    </svg>
  )
})

export default LayoutSvg

/** ชื่อเต็มของโต๊ะสำหรับ aria-label / ป้ายในแผนที่ (ใช้ร่วมกับ LayoutSvg) */
export function mapTableTitle(item: MapItem): string {
  return tableTitle(item as LayoutItem)
}
