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
// - 07/12/2569 หน้าตาแบบ "2 มิติ สีสันชัด (มองจากด้านบน)" ที่บอสเลือก (lib/seatingTheme.ts + ./mapPlan.ts):
//   วาดเป็นชั้น (รูปพื้นหลัง) → พื้นผิวนอกอาคาร → หลังคา → พื้นในอาคาร/ครัว → ขอบอาคาร+เงาชายคา → เส้นตาราง → ต้นไม้ → ของ → โต๊ะ/ข้อความ → ป้ายชื่อ
//   มีรูปพื้นหลัง (ตัวแก้ผัง/พิมพ์) = ชั้นพื้นผิวถึงขอบอาคารโปร่ง 55% (เห็นทั้งรูปและโซนที่วาด)
//   (ลำดับการเลือกชิ้นเดียวกับ hitTest ของตัวแก้ผัง: โต๊ะ → ของ → โซน/อาคาร/บ่อน้ำ) ; ลวดลายพื้นผิว <defs> ชุดเดียวต่อผัง (id จาก useId — หลายผังในหน้าเดียวไม่ชนกัน)
//   ป้ายชื่อโซน/อาคาร/บ่อน้ำ/ป้ายแปะข้างชิ้น จัดวางไม่ทับโต๊ะ (คิดใหม่เมื่อ detail เปลี่ยน ไม่คิดระหว่างเลื่อน/ถ่างนิ้ว) ; pointer-events: none
//   variant 'print' = สีอ่อน ไม่มีเงา (ใบพิมพ์) ; fitCodes=false = ชิปโต๊ะไม่ขยายตามรหัส (ตัวแก้ผัง — ขนาดชิ้นตรงกับที่จับ)
// ใช้ useId (ใช้ได้ทั้ง server/client render) — ตัวจัดการคลิกต้องส่งมาจาก client
import { forwardRef, memo, useId, useMemo, type MouseEvent, type ReactNode, type SVGProps } from 'react'
import type { LayoutDoc, LayoutItem, SeatLandmark, SeatPublicItem, SeatTableFill } from '@/lib/seating'
import { tableCode, tableTitle } from '@/lib/seating'
import { itemLandmark, itemPub } from '@/lib/seatingItems'
import { docBBox, fitViewBox, itemBBox, mainEntrance, viewBBox, viewTransform, type BBox, type ViewTransform } from '@/lib/seatingGeo'
import { CHAIR_GAP, CHAIRS_PLAIN_MAX, chairRadius, hasSeatNumbers } from '@/lib/seatingChairs'
import { LAYER, TABLE_CODE_RE, mapTheme, pickedColor, roofTheme, textWidth, type MapTheme, type MapVariant, type SurfaceKey } from '@/lib/seatingTheme'
import ItemShape, { ZOOM_HIDE, type ChairMark } from './ItemShape'
import {
  grow, hits, mapPlan, otherTableBoxes, patternGrade, patternOn, placeMapLabels, r3, tableBoxes, textPx, viewToRoomMatrix, type MapLabel, type MapPlan,
} from './mapPlan'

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
  /**
   * <title> ของทั้งผัง (ค่าเริ่มต้น true) — ตัวแก้ผัง/หน้าจัดที่นั่งส่ง false (08/12/2569): เบราว์เซอร์โชว์ป้ายลอย
   * "ผังสถานที่ (แตะเพื่อเลือก ลากเพื่อย้าย)" ทับผังทุกครั้งที่ชี้เมาส์ ; ชื่อสำหรับโปรแกรมอ่านจอยังอยู่ที่ aria-label
   */
  svgTitle?: boolean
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
  /** 'print' = สีอ่อน ไม่มีเงา (ใบพิมพ์ — ประหยัดหมึก ขาวดำยังแยกด้วยลวดลาย/ขอบ) ; ค่าเริ่มต้น 'screen' */
  variant?: MapVariant
  /** ชิปโต๊ะตอนซูมไกลขยายให้รหัสพอดีได้ (ค่าเริ่มต้น true ; ตัวแก้ผัง = false ให้ขนาดชิ้นตรงกับกรอบเลือก/ที่จับ) */
  fitCodes?: boolean
  /**
   * ป้ายชื่อโซน/อาคาร/ป้ายแปะข้างชิ้น (ค่าเริ่มต้น true) — หน้าแขกส่ง false จนกว่าจะรู้ขนาดจอ (หลัง hydrate):
   * การตัดบรรทัดภาษาไทยใช้ Intl.Segmenter ซึ่งเซิร์ฟเวอร์กับเบราว์เซอร์ (iPhone/Firefox รุ่นเก่า) ตัดต่างกันได้ → HTML ไม่ตรง = React วาดแผนที่ใหม่ทั้งก้อน
   */
  placeLabels?: boolean
  /** ใช้รายการนี้จัดป้ายชื่อแทน items (ตัวแก้ผังระหว่างลาก = ผังก่อนลาก ไม่จัดป้ายใหม่ทุกเฟรม — ป้ายของชิ้นที่ลากอยู่ที่เดิมจนปล่อย) */
  labelItems?: readonly MapItem[] | null
  /**
   * กำลังถ่างนิ้ว (usePanZoom.zooming) → <svg data-zooming> ; ผู้เรียกซ่อนตัวอักษร class ZOOM_HIDE ('zoom-hide') ด้วย CSS ระหว่างนั้น:
   * ป้ายชื่อโซน/อาคาร/ป้ายแปะ · รหัสบนชิปโต๊ะ · ชื่อในตัวของ · คำว่า "ทางเข้า" (หมุด/กรอบแดง/ป้ายโต๊ะของคุณ/เก้าอี้แดงยังอยู่)
   * สลับแค่ attribute — ไม่วาดชิ้นใหม่ ; ตัวอักษรแต่ละขนาดต้องสร้างฟอนต์ใหม่ทุกเฟรมที่ซูมเปลี่ยน = ต้นทุนหลักบนมือถือรุ่นเก่า
   */
  zooming?: boolean
}

/** ขนาดตัวอักษรป้าย/หมุดในแผนที่ (เมตร) ที่ความกว้างมุมมอง vbW — อ่านได้ทั้งตอนดูทั้งห้องและตอนซูมใกล้ (อย่างน้อย ~1/32 ของความกว้างมุมมอง) */
export function mapMarkFs(vbW: number): number {
  return Math.max(0.7, vbW / 32)
}

/**
 * ขนาดตัวอักษรขั้นต่ำบนจอ (px): ป้าย "โต๊ะของคุณ" ต้องใหญ่กว่ารหัสโต๊ะ (9–13px) และชื่อโซน ; คำว่า "ทางเข้า" ≥ 11px
 * (แก้ 07/12/2569 จาก QA: มุมมองที่เปิดมาเป็นกรอบแคบสูง vbW/32 เหลือ 7.4px — ตอนนี้คิดจากพิกเซลจริงต่อเมตร)
 */
export const BADGE_MIN_PX = 14
export const ENTRANCE_MIN_PX = 11

/** ขนาดตัวอักษรป้ายเน้นโต๊ะ (เมตร) ที่มุมมองกว้าง vbW และพิกเซลจริงต่อเมตร px */
export function highlightFs(vbW: number, px: number): number {
  return Math.max(mapMarkFs(vbW), BADGE_MIN_PX / Math.max(px, 0.01))
}
/** ขนาดคำว่า "ทางเข้า" + หมุด (เมตร) */
export function entranceFs(vbW: number, px: number): number {
  return Math.max(mapMarkFs(vbW), ENTRANCE_MIN_PX / Math.max(px, 0.01))
}

/**
 * บรรทัดของป้ายโต๊ะที่เน้น: ป้ายค่าเริ่มต้น "โต๊ะของคุณ" + รหัสโต๊ะบรรทัดที่สอง (A21) แบบที่บอสเลือก ;
 * ป้ายที่ส่งมาเอง (QR โต๊ะ "โต๊ะ A1") / โต๊ะชื่อภาษาไทย = บรรทัดเดียวตามนั้น ; '' = ไม่มีป้าย
 */
export function highlightLines(label: string, item: MapItem | null | undefined): string[] {
  if (!label) return []
  if (label !== DEFAULT_HIGHLIGHT_LABEL || !item || item.type !== 'table') return [label]
  const code = 'code' in item && typeof item.code === 'string' && item.code ? item.code : tableCode(item as LayoutItem)
  return code && TABLE_CODE_RE.test(code) ? [label, code] : [label]
}

export interface HighlightOpts {
  /** ขนาดตัวอักษรป้าย (เมตร — highlightFs) */
  fs: number
  /** บรรทัดของป้าย (highlightLines) ; ว่าง = ไม่มีป้าย */
  lines: readonly string[]
  red: boolean
  /** ระยะกรอบที่พ้นเก้าอี้ (framePad) */
  minPad?: number
  /** กล่องโต๊ะอื่น (otherTableBoxes) — ป้ายไปด้านที่ไม่ทับโต๊ะอื่น */
  avoid?: readonly BBox[]
  /** ขอบเขตห้อง (มุมมอง) — ป้ายอยู่ในห้องถ้าได้ */
  bounds?: BBox | null
}

/** ตำแหน่งกรอบ (โทนแดง) + ป้ายข้างโต๊ะที่เน้น ในพิกัดมุมมอง — ใช้ทั้งตอนวาดและตอนแผนที่ของแขกขยับให้เห็นครบ (ต้องส่งค่าชุดเดียวกัน)
 *  b = กล่องโต๊ะ (viewBBox) ; โทน brand = ไม่มีกรอบ (frame = กล่องโต๊ะ)
 *  ป้าย: ด้านบน → ซ้าย → ขวา → ล่าง ด้านแรกที่ไม่ทับโต๊ะอื่นและอยู่ในห้อง (เดิมอยู่บนเสมอ ทับโต๊ะแถวถัดไป เช่น A24) */
export function highlightGeometry(b: BBox, o: HighlightOpts): { frame: BBox; badge: BBox | null } {
  const { fs, lines, red } = o
  // กรอบ: ห่างขอบโต๊ะ ≥ 0.4 ม. และกว้างอย่างน้อย 2.2 เท่าตัวอักษรป้าย (ดูทั้งห้องบนมือถือยังเห็นเป็นกรอบ ไม่ใช่จุด)
  //   โต๊ะที่วาดเก้าอี้: ห่างพ้นเก้าอี้ (minPad = framePad(item)) กรอบไม่ตัดผ่านเก้าอี้
  const pad = red ? Math.max(0.4, o.minPad ?? 0, fs * 0.45, (fs * 2.2 - Math.min(b.w, b.h)) / 2) : 0
  const frame = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }
  if (!lines.length) return { frame, badge: null }
  const tw = Math.max(...lines.map(l => textWidth(l, fs)))
  const w = Math.max(tw + fs * 1.3, fs * 4)
  const h = lines.length * fs * 1.2 + fs * 0.45
  const gap = fs * 0.35
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const cands: BBox[] = [
    { x: cx - w / 2, y: frame.y - gap - h, w, h },
    { x: frame.x - gap - w, y: cy - h / 2, w, h },
    { x: frame.x + frame.w + gap, y: cy - h / 2, w, h },
    { x: cx - w / 2, y: frame.y + frame.h + gap, w, h },
  ]
  const avoid = o.avoid ?? []
  const bd = o.bounds
  const inB = (c: BBox) => !bd || (c.x >= bd.x - 1e-6 && c.y >= bd.y - 1e-6 && c.x + c.w <= bd.x + bd.w + 1e-6 && c.y + c.h <= bd.y + bd.h + 1e-6)
  const cover = (c: BBox) => {
    let a = 0
    for (const t of avoid) {
      if (!hits(c, t)) continue
      a += (Math.min(c.x + c.w, t.x + t.w) - Math.max(c.x, t.x)) * (Math.min(c.y + c.h, t.y + t.h) - Math.max(c.y, t.y))
    }
    return a
  }
  let best = cands[0]
  let bestScore = Infinity
  cands.forEach((c, i) => {
    // สัดส่วนที่ทับโต๊ะอื่น (ทับ ≥ 20% แย่กว่าหลุดขอบห้อง) ; เสมอกัน = ลำดับเดิม
    const score = (cover(c) / (w * h)) * 1e4 + (inB(c) ? 0 : 2e3) + i
    if (score < bestScore) { bestScore = score; best = c }
  })
  return { frame, badge: best }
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

// ---------------------------------------------------------------------------
// ลวดลายพื้นผิว (หน่วยเมตร) — เฉพาะที่ผังนี้ใช้ ; จุด/ขีดรวมเป็น path เดียวต่อสี (โหนดน้อย)
// ---------------------------------------------------------------------------
function dots(list: readonly (readonly [number, number, number])[]): string {
  return list.map(([x, y, r]) => `M${r3(x - r)} ${y}a${r} ${r} 0 1 0 ${r3(2 * r)} 0a${r} ${r} 0 1 0 ${r3(-2 * r)} 0`).join('')
}
const clump = (x: number, y: number): [number, number, number][] => [[x, y, 0.055], [r3(x + 0.16), r3(y + 0.07), 0.045], [r3(x + 0.05), r3(y + 0.17), 0.05]]
const dash = (x: number, y: number, a: number) => {
  const dx = r3(Math.cos(a) * 0.11)
  const dy = r3(Math.sin(a) * 0.11)
  return `M${r3(x - dx)} ${r3(y - dy)}L${r3(x + dx)} ${r3(y + dy)}`
}
type Dot = readonly [number, number, number]
const LAWN_CLUMPS: readonly Dot[] = [...clump(0.5, 0.7), ...clump(2.6, 1.3), ...clump(1.3, 2.8), ...clump(3.3, 3.3)]
const LAWN_DOTS = dots(LAWN_CLUMPS)
const LAWN_DASH = dash(3.3, 0.5, 0.4) + dash(1.9, 0.4, 2.1) + dash(0.4, 3.5, 1.2) + dash(2.3, 3.6, 2.7) + dash(3.6, 2.2, 0.9)
const GRAVEL_PTS_A: readonly Dot[] = [[0.15, 0.2, 0.06], [0.95, 0.55, 0.07], [0.78, 0.95, 0.05], [0.5, 0.42, 0.035]]
const GRAVEL_PTS_B: readonly Dot[] = [[0.62, 0.12, 0.045], [0.35, 0.7, 0.05], [0.1, 1.05, 0.04]]
const GRAVEL_A = dots(GRAVEL_PTS_A)
const GRAVEL_B = dots(GRAVEL_PTS_B)

/** จุดของลายหยาบ: ตำแหน่งห่างขึ้น k เท่า รัศมีอย่างน้อย rMin (≈ 1px บนจอ) */
function coarseDots(list: readonly Dot[], k: number, rMin: number): string {
  return dots(list.map(([x, y, r]) => [r3(x * k), r3(y * k), r3(Math.max(r, rMin))] as const))
}

/**
 * ลวดลายพื้นผิว 1 ชุด ; grade 'coarse' (ดูทั้งผัง 4–9 px/ม.) = ช่องลายใหญ่ขึ้น 2 เท่า เส้น/จุดหนาอย่างน้อย ~1px บนจอ (px = พิกเซลต่อเมตร)
 * 'off' = สีพื้น (สนามหญ้าเหลือแถบสลับ)
 */
function patternOf(pid: string, key: string, T: MapTheme, grade: 'fine' | 'coarse' | 'off', px: number): ReactNode {
  const S = T.surface
  const pat = (k: string, w: number, h: number, body: ReactNode) => (
    <pattern key={k} id={`${pid}-${k}`} patternUnits="userSpaceOnUse" width={w} height={h}>{body}</pattern>
  )
  const coarse = grade === 'coarse'
  const k = coarse ? 2 : 1
  // ความหนาขั้นต่ำบนจอ (เมตร) ของลายหยาบ: เส้นหลัก ~0.9px · เส้นรอง ~0.6px · รัศมีจุด ~0.5px
  const line = (w: number) => (coarse ? r3(Math.max(w, 0.9 / px)) : w)
  const thin = (w: number) => (coarse ? r3(Math.max(w, 0.6 / px)) : w)
  const rMin = coarse ? 0.5 / px : 0
  switch (key) {
    case 'lawn':
      return pat('lawn', 4, 4, <>
        <rect width={4} height={4} style={{ fill: S.lawn.base }} />
        <rect width={4} height={2} style={{ fill: S.lawn.alt ?? S.lawn.base }} />
        {grade !== 'off' && <path d={coarse ? coarseDots(LAWN_CLUMPS, 1, rMin) : LAWN_DOTS} style={{ fill: S.lawn.mark }} />}
        {grade !== 'off' && <path d={LAWN_DASH} style={{ fill: 'none', stroke: S.lawn.mark }} strokeWidth={thin(0.055)} strokeLinecap="round" />}
      </>)
    case 'gravel':
      return pat('gravel', 1.2 * k, 1.2 * k, <>
        <rect width={1.2 * k} height={1.2 * k} style={{ fill: S.gravel.base }} />
        <path d={coarse ? coarseDots(GRAVEL_PTS_A, k, rMin) : GRAVEL_A} style={{ fill: S.gravel.mark }} />
        <path d={coarse ? coarseDots(GRAVEL_PTS_B, k, rMin) : GRAVEL_B} style={{ fill: S.gravel.mark2 ?? S.gravel.mark }} />
      </>)
    case 'floor':
      return pat('floor', k, k, <>
        <rect width={k} height={k} style={{ fill: S.floor.base }} />
        <path d={`M0 0H${k}M0 0V${k}`} style={{ fill: 'none', stroke: S.floor.mark }} strokeWidth={thin(0.035)} />
      </>)
    case 'parking':
      return pat('parking', 2.5, 6, <>
        <rect width={2.5} height={6} style={{ fill: S.parking.base }} />
        <path d="M0.05 0.6V5.4" style={{ fill: 'none', stroke: S.parking.mark }} strokeWidth={line(0.1)} />
      </>)
    case 'path':
      return pat('path', 1.2 * k, 0.6 * k, <>
        <rect width={1.2 * k} height={0.6 * k} style={{ fill: S.path.base }} />
        <path d={coarse ? 'M0 0H2.4M0 0.6H2.4M0 0V0.6M1.2 0.6V1.2' : 'M0 0H1.2M0 0.3H1.2M0 0V0.3M0.6 0.3V0.6'}
          style={{ fill: 'none', stroke: S.path.mark }} strokeWidth={thin(0.035)} />
      </>)
    case 'bank':
      return pat('bank', 1.5 * k, 1.5 * k, <>
        <rect width={1.5 * k} height={1.5 * k} style={{ fill: S.bank.base }} />
        <path d={coarse ? 'M0.4 0.5l0.6 0.6M1.9 1.9l0.6 0.6M1.9 0.2l0.6 0.6M0.4 2l0.6 0.6' : 'M0.2 0.25l0.3 0.3M0.95 0.95l0.3 0.3M0.95 0.1l0.3 0.3M0.2 1l0.3 0.3'}
          style={{ fill: 'none', stroke: S.bank.mark }} strokeWidth={line(0.06)} strokeLinecap="round" />
      </>)
    case 'water':
      return pat('water', 3, 1.2 * k, <>
        <rect width={3} height={1.2 * k} style={{ fill: T.water.base }} />
        <path d={`M0 ${0.6 * k}q0.375 -0.22 0.75 0t0.75 0t0.75 0t0.75 0`} style={{ fill: 'none', stroke: T.water.mark }} strokeWidth={line(0.07)} strokeLinecap="round" />
      </>)
    case 'dance':
      return pat('dance', 2, 2, <>
        <rect width={2} height={2} style={{ fill: T.cat.ceremony.inner ?? '#FFFFFF' }} />
        <path d="M0 0h1v1h-1zM1 1h1v1h-1z" style={{ fill: T.cat.ceremony.fill }} />
      </>)
    default:
      return null
  }
}

/**
 * <defs> ลวดลายที่ผังนี้ใช้ (keys = รายการคั่นจุลภาค — memo ไม่วาดใหม่ระหว่างเลื่อน/ซูม)
 * px = ระดับรายละเอียด (พิกเซลต่อเมตร — คงที่ระหว่างถ่างนิ้ว) → patternGrade ; ไม่ส่ง = ลายละเอียด (คำอธิบายสี)
 */
export const MapPatterns = memo(function MapPatterns({ pid, keys, variant = 'screen', px }: { pid: string; keys: string; variant?: MapVariant; px?: number }) {
  if (!keys) return null
  const T = mapTheme(variant)
  const grade = px === undefined ? 'fine' : patternGrade(px, variant)
  return <defs>{keys.split(',').map(k => patternOf(pid, k, T, grade, px ?? 30))}</defs>
})

/** รายการลวดลายที่ผังใช้ (ส่ง detail = เฉพาะที่วาดเป็นลายที่ระดับซูมนี้ — ตรงกับ patternOn ใน ItemShape) */
export function patternKeys(plan: Pick<MapPlan, 'surfaces' | 'kinds' | 'hasDance'>, detail?: number, variant: MapVariant = 'screen'): string {
  const keys: string[] = []
  plan.surfaces.forEach((k: SurfaceKey) => keys.push(k))
  if (plan.kinds.has('water')) keys.push('water')
  if (plan.hasDance) keys.push('dance')
  return keys.filter(k => detail === undefined || patternOn(k, detail, variant)).sort().join(',')
}

/** ขอบหลังคาอาคาร (เส้นเข้ม) + แถบเงาชายคา 0.5 ม. ตรงที่เปิดให้เห็นพื้นข้างใน — วาดทับพื้นในอาคาร */
const BuildingEdges = memo(function BuildingEdges({ plan, variant }: { plan: MapPlan; variant: MapVariant }) {
  if (!plan.buildings.length) return null
  const T = mapTheme(variant)
  const B = T.building
  return (
    <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
      {plan.buildings.map(b => {
        // อาคารที่เลือกสีเอง = ขอบเข้มของสีนั้น (ตรงกับหลังคาใน ItemShape)
        const pc = pickedColor(b.item)
        const edge = pc ? roofTheme(T, pc, variant).edge : B.edge
        return (
          <g key={b.id}>
            {b.bands.map((r, i) => <rect key={i} x={r3(r.x)} y={r3(r.y)} width={r3(r.w)} height={r3(r.h)} style={{ fill: B.eaveBand }} />)}
            <rect x={r3(b.item.x - b.item.w / 2)} y={r3(b.item.y - b.item.h / 2)} width={b.item.w} height={b.item.h}
              transform={b.item.rot ? `rotate(${b.item.rot} ${b.item.x} ${b.item.y})` : undefined}
              style={{ fill: 'none', stroke: edge }} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          </g>
        )
      })}
    </g>
  )
})

/** สีของป้ายตามแหล่งสี */
function labelColors(l: MapLabel, T: MapTheme): { ink: string; fill: string; stroke: string } {
  const t = l.tone
  if (t === 'water') return { ink: T.water.ink, fill: T.water.base, stroke: T.water.edge }
  if (t === 'building') return { ink: T.building.plateInk, fill: T.building.plate, stroke: T.building.plate }
  if (t === 'backroom') return { ink: T.backroom.ink, fill: '#FFFFFF', stroke: T.building.edge }
  if (t === 'entrance') return { ink: T.entrance.pin, fill: '#FFFFFF', stroke: T.entrance.stroke }
  if (t === 'plain') return { ink: T.table.ink, fill: '#FFFFFF', stroke: '#8A7A66' }
  if (t === 'ceremony' || t === 'food' || t === 'desk' || t === 'facility') {
    const C = T.cat[t]
    return l.kind === 'landmark' ? { ink: C.ink, fill: C.inner ?? '#FFFFFF', stroke: C.stroke } : { ink: C.ink, fill: '#FFFFFF', stroke: C.stroke }
  }
  const S = T.surface[t]
  return { ink: S.ink, fill: S.base, stroke: S.edge }
}

/** ป้ายชื่อที่จัดวางแล้ว (พิกัดมุมมอง ; วาดใน <g> ของห้องผ่าน matrix) — ตัวอักษรไม่หมุน ไม่รับการแตะ */
const MapLabels = memo(function MapLabels({ labels, matrix, variant }: { labels: readonly MapLabel[]; matrix: string; variant: MapVariant }) {
  if (!labels.length) return null
  const T = mapTheme(variant)
  return (
    <g className={ZOOM_HIDE} aria-hidden="true" style={{ pointerEvents: 'none' }} transform={matrix || undefined}>
      {labels.map(l => {
        const c = labelColors(l, T)
        const n = l.lines.length
        const top = -(n * l.lh) / 2
        const plate = l.kind === 'building'
        const boxed = plate || l.mode !== 'in'
        const rx = plate ? Math.min(l.w, l.h) * 0.3 : l.mode === 'tab' ? l.h / 2 : Math.min(l.h / 2, l.fs * 0.7)
        return (
          <g key={`${l.id}-${l.mode}`} transform={`translate(${l.x} ${l.y})`}>
            {boxed && (
              <rect x={r3(-l.w / 2)} y={r3(-l.h / 2)} width={l.w} height={l.h} rx={r3(rx)}
                style={plate ? { fill: c.fill } : { fill: l.mode === 'tab' && l.tone !== 'plain' ? c.fill : l.kind === 'landmark' ? c.fill : '#FFFFFF', stroke: c.stroke }}
                strokeWidth={plate ? undefined : 1.5} vectorEffect={plate ? undefined : 'non-scaling-stroke'} />
            )}
            {l.lines.map((line, i) => {
              const y = r3(top + l.lh * i + l.lh * 0.5 + l.fs * 0.36)
              return boxed
                ? <text key={i} x={0} y={y} textAnchor="middle" fontSize={l.fs} fontWeight={700} style={{ fill: c.ink }}>{line}</text>
                : <text key={i} x={0} y={y} textAnchor="middle" fontSize={l.fs} fontWeight={700}
                    style={{ fill: c.ink, paintOrder: 'stroke', stroke: T.halo, strokeLinejoin: 'round' }} strokeWidth={r3(l.fs * 0.24)}>{line}</text>
            })}
          </g>
        )
      })}
    </g>
  )
})

// ตัวกรองของแผนที่แขก (pubOnly) — ก้อนเดิมต่อ items เดิม (แผนการวาด/ป้ายที่จำไว้ใช้ต่อได้)
const PUB_CACHE = new WeakMap<object, readonly MapItem[]>()
function pubItems(items: readonly MapItem[]): readonly MapItem[] {
  let v = PUB_CACHE.get(items)
  if (!v) { v = items.filter(it => itemPub(it as LayoutItem)); PUB_CACHE.set(items, v) }
  return v
}
/** ขนาดตัวอักษรของป้ายขนาดห้อง ("30 ม.") ตามความกว้างมุมมอง (เมตร) */
export function dimsFontSize(vbW: number): number {
  return Math.max(0.5, vbW / 50)
}
/**
 * มุมมองที่เผื่อที่ให้ป้ายขนาดห้อง (อยู่นอกกรอบห้อง: เหนือขอบบน + ซ้ายของขอบซ้าย) — ขอบบน/ซ้ายของมุมมองอย่างน้อย 2 เท่าของตัวอักษรนอกห้อง
 * (07/12/2569: ใบพิมพ์แปลน fit พอดีผัง + ขอบ 1 ม. → ผังกว้าง ตัวอักษรใหญ่กว่าขอบ "30 ม." ด้านบนขาดครึ่งตัว)
 */
export function roomForDims(vb: BBox, fs: number): BBox {
  const need = fs * 2
  const x = Math.min(vb.x, -need)
  const y = Math.min(vb.y, -need)
  return { x: r3(x), y: r3(y), w: r3(vb.x + vb.w - x), h: r3(vb.y + vb.h - y) }
}
const NO_GROW: ReadonlyMap<string, number> = new Map()
const NO_LABELS: readonly MapLabel[] = []

/** ป้ายที่ทับช่วงที่วาด (cullBox) — ซูมใกล้ไม่วาดป้ายของทั้งผัง (ป้ายนอกจอไกลๆ ไม่ต้องจัดตัวอักษรทุกเฟรม) */
function cullLabels(labels: readonly MapLabel[], cull: BBox | null): readonly MapLabel[] {
  if (!cull || !labels.length) return labels
  const out = labels.filter(l => overlaps({ x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h }, cull))
  return out.length === labels.length ? labels : out.length ? out : NO_LABELS
}
/** ความทึบของพื้นผิว/หลังคาเมื่อมีรูปพื้นหลัง (ตัวแก้ผัง/พิมพ์/ภาพ PNG ที่ติ๊กรูปพื้นหลัง) */
const BG_SURFACE_OPACITY = 0.55

const LayoutSvg = forwardRef<SVGSVGElement, LayoutSvgProps>(function LayoutSvg(
  {
    doc = null, publicMap = null, items: itemsOverride = null, viewRotation, fills = null, showFillText,
    highlightId = null, highlightLabel, highlightTone = 'brand', landmark = null, onItemClick, viewBox = null, className, ariaLabel, svgTitle = true,
    pubOnly = false, showGrid = false, showDimensions = false, showEntrance = true, showLabels = true, objectLabels = true,
    bgUrl = null, pxPerM = 12, livePxPerM, cullBox = null, roomChildren, children, svgProps, style, chairMarks = null, seatNumbers = true,
    variant = 'screen', fitCodes = true, placeLabels = true, labelItems = null, zooming = false,
  },
  ref,
) {
  // id ลวดลายไม่ชนกันเมื่อมีหลายผังในหน้าเดียว (ตัวอักษรเฉพาะที่ใช้ใน url(#…) ได้)
  const pid = `mp${useId().replace(/[^A-Za-z0-9_-]/g, '')}`
  const T = mapTheme(variant)
  const room = doc?.room ?? publicMap?.room ?? { w: 30, d: 20 }
  const baseRot = viewRotation ?? doc?.view_rot ?? publicMap?.view_rot ?? 0
  const view = viewTransform({ room, view_rot: baseRot })
  const viewKey = `${view.rot}|${room.w}|${room.d}`
  let items: readonly MapItem[] = itemsOverride ?? doc?.items ?? publicMap?.items ?? []
  if (pubOnly && !publicMap) items = pubItems(items)
  const plan = mapPlan(items)

  const ownView = !(typeof viewBox === 'string' || viewBox)
  const vb: BBox = !ownView
    ? (typeof viewBox === 'string' ? (() => {
        const n = viewBox.trim().split(/[\s,]+/).map(Number)
        return n.length === 4 && n.every(Number.isFinite) ? { x: n[0], y: n[1], w: n[2], h: n[3] } : { x: 0, y: 0, w: room.w, h: room.d }
      })() : viewBox as BBox)
    : fitViewBox(viewBBox(docBBox({ room, items: items as LayoutItem[] }), view), 0, 1)
  // ป้ายขนาดห้อง: ขนาดตัวอักษรตามมุมมอง (เท่าเดิม) ; มุมมองที่คำนวณเอง (ใบพิมพ์แปลน) เผื่อที่ด้านบน/ซ้ายให้ป้ายไม่ถูกตัด
  //   (เฉพาะ viewBox ของ <svg> — ขนาดป้าย/หมุดอื่นยังคิดจาก vb เดิม)
  const dimFs = dimsFontSize(vb.w)
  const svgVb = showDimensions && ownView ? roomForDims(vb, dimFs) : vb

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
    // ขนาดป้ายตามพิกเซลจริงตอนนี้ (≥ 14px บนจอ) ; แผนที่แขกขยับมุมมองด้วยค่าชุดเดียวกัน (GuestMap.markBox)
    const fs = highlightFs(vb.w, livePxPerM ?? pxPerM)
    const lines = highlightLines(highlightLabel ?? DEFAULT_HIGHLIGHT_LABEL, highlighted)
    const g = highlightGeometry(b, {
      fs, lines, red,
      minPad: framePad(highlighted, chairMarks?.tableId === highlighted.id),
      avoid: lines.length ? otherTableBoxes(items, view, highlighted.id) : undefined,
      bounds: { x: 0, y: 0, w: view.viewRoom.w, h: view.viewRoom.d },
    })
    const fr = g.frame
    if (red) {
      // ขอบขาวบางใต้กรอบแดง: กรอบเด่นทั้งบนสนามหญ้า หลังคาเทา และพื้นกรวด (ผังมีสีแล้ว)
      const rx = Math.min(fr.w, fr.h) * 0.08
      frame = (
        <>
          <rect x={fr.x} y={fr.y} width={fr.w} height={fr.h} rx={rx} aria-hidden="true"
            style={{ fill: 'none', stroke: '#FFFFFF' }} strokeWidth={7} vectorEffect="non-scaling-stroke" />
          <rect x={fr.x} y={fr.y} width={fr.w} height={fr.h} rx={rx} aria-hidden="true"
            data-guest-frame="" style={{ fill: 'none', stroke: GUEST_TABLE_RED }} strokeWidth={4} vectorEffect="non-scaling-stroke" />
        </>
      )
    }
    if (g.badge) {
      const bd = g.badge
      const lh = fs * 1.2
      const top = bd.y + (bd.h - lines.length * lh) / 2
      badge = (
        <g aria-hidden="true">
          <rect x={r3(bd.x)} y={r3(bd.y)} width={r3(bd.w)} height={r3(bd.h)} rx={r3(Math.min(bd.h / 2, fs * 0.8))}
            style={{ fill: red ? GUEST_TABLE_RED : 'rgb(var(--c-brand-600))', stroke: '#FFFFFF' }} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          {lines.map((ln, i) => (
            <text key={i} x={r3(bd.x + bd.w / 2)} y={r3(top + lh * i + lh * 0.5 + fs * 0.36)} textAnchor="middle" fontSize={r3(fs)} fontWeight={700}
              style={{ fill: '#FFFFFF' }}>{ln}</text>
          ))}
        </g>
      )
    }
  }

  // หมุดทางเข้า (พิกัดมุมมอง)
  let entranceMark: ReactNode = null
  if (entrance) {
    const p = view.toView({ x: entrance.x, y: entrance.y })
    // คำว่า "ทางเข้า" ≥ 11px บนจอ (ดูทั้งห้องบนมือถือเท่าเดิม ~11px ; มุมมองแคบสูงที่เปิดมาเคยเหลือ 7px)
    const ef = entranceFs(vb.w, livePxPerM ?? pxPerM)
    const s = ef * 1.5
    const label = 'ทางเข้า'
    entranceMark = (
      <g aria-hidden="true">
        <path
          d={`M${p.x} ${p.y}c${-s * 0.55} ${-s * 0.75} ${-s * 0.6} ${-s * 1.05} ${-s * 0.6} ${-s * 1.3}a${s * 0.6} ${s * 0.6} 0 0 1 ${s * 1.2} 0c0 ${s * 0.25} ${-s * 0.05} ${s * 0.55} ${-s * 0.6} ${s * 1.3}z`}
          style={{ fill: T.entrance.pin, stroke: '#FFFFFF' }} strokeWidth={1.5} vectorEffect="non-scaling-stroke"
        />
        <circle cx={p.x} cy={p.y - s * 1.3} r={s * 0.22} style={{ fill: '#FFFFFF' }} />
        <text className={ZOOM_HIDE} x={p.x} y={p.y + ef * 1.25} textAnchor="middle" fontSize={ef} fontWeight={700}
          style={{ fill: T.entrance.pin, paintOrder: 'stroke', stroke: '#FFFFFF', strokeLinejoin: 'round' }} strokeWidth={ef * 0.25}>
          {label}
        </text>
      </g>
    )
  }

  let dims: ReactNode = null
  if (showDimensions) {
    const vr = view.viewRoom
    const fs = dimFs
    dims = (
      <g aria-hidden="true" style={{ fill: 'rgb(var(--c-gray-600))' }}>
        <text x={vr.w / 2} y={-fs * 0.6} textAnchor="middle" fontSize={fs} fontWeight={600}>{`${vr.w} ม.`}</text>
        <text x={-fs * 0.6} y={vr.d / 2} textAnchor="middle" fontSize={fs} fontWeight={600}
          transform={`rotate(-90 ${-fs * 0.6} ${vr.d / 2})`}>{`${vr.d} ม.`}</text>
      </g>
    )
  }

  const bg = bgUrl && doc?.bg ? doc.bg : null

  // ชิปโต๊ะที่ขยายให้รหัสพอดีได้ + ป้ายชื่อที่จัดวาง (จำไว้ต่อ items + detail — ไม่คิดใหม่ระหว่างเลื่อน/ถ่างนิ้ว)
  const grown = showLabels && fitCodes ? tableBoxes(items, pxPerM, view, true).grown : NO_GROW
  let avoid: BBox | null = null
  if (highlighted && red) avoid = grow(viewBBox(itemBBox(highlighted), view), Math.max(0.4, framePad(highlighted, chairMarks?.tableId === highlighted.id)) + 0.4)
  // ตัวแก้ผังระหว่างลาก: จัดป้ายจากผังก่อนลาก (labelItems) — ไม่คิดใหม่ทุกเฟรม
  let labelSrc: readonly MapItem[] = labelItems ?? items
  if (labelItems && pubOnly && !publicMap) labelSrc = pubItems(labelItems)
  const labels = showLabels && placeLabels
    ? placeMapLabels(labelSrc, { detail: pxPerM, textPx: textPx(pxPerM, variant), view, objectLabels, avoid, pinnedId: entrance?.id ?? null, growChips: fitCodes })
    : NO_LABELS
  const cullKey = cullBox ? boxAttr(cullBox) : ''
  // eslint-disable-next-line react-hooks/exhaustive-deps -- cullKey แทน cullBox (ก้อนใหม่ทุกครั้งที่ไม่ได้คงไว้)
  const shownLabels = useMemo(() => cullLabels(labels, cullBox), [labels, cullKey])
  const patKeys = patternKeys(plan, pxPerM, variant)

  const renderItem = (it: MapItem) => {
    const isT = it.type === 'table'
    const f = isT && fills ? fills.get(it.id) ?? null : null
    const lmHit = !!landmark && itemLandmark(it as LayoutItem) === landmark
    const hl = (it.id === highlightId && !red) || lmHit
    const marks = chairMarks && chairMarks.tableId === it.id ? chairMarks.marks : null
    // ชิ้นที่ต้องเห็นเสมอ (โต๊ะที่เน้น/เก้าอี้ที่เน้น/จุดหมายตา) ไม่ถูกตัด ; ที่เหลือนอกช่วง cullBox = แค่ตัวชิ้น
    const keep = it.id === highlightId || hl || !!marks
    const lite = !!cullBox && !keep && !overlaps(itemViewBox(it, view, viewKey), cullBox)
    const p = plan.byId.get(it.id)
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
        kind={p?.kind}
        surface={p?.surface}
        indoor={p?.indoor}
        accent={p?.accent}
        chipGrow={isT ? (fitCodes ? grown.get(it.id) ?? 0 : -1) : 0}
        mine={isT && red && it.id === highlightId}
        pinned={!!entrance && entrance.id === it.id}
        variant={variant}
        pid={patKeys ? pid : null}
      />
    )
  }

  // เส้นตาราง: เส้นย่อยเมื่อห่างกันบนจอ ≥ 6px (ซูมไกลมากไม่เป็นฝ้า) ; ใบพิมพ์มีเสมอ (เหมือนเดิม) ; สีเข้มโปร่งใส เห็นบนทุกพื้นผิว
  const gridEls = showGrid && (
    <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
      {(variant === 'print' || grid * pxPerM >= 6) && (
        <path d={gridPath(room.w, room.d, grid)} style={{ fill: 'none', stroke: T.grid.minor }} strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
      )}
      <path d={gridPath(room.w, room.d, 5)} style={{ fill: 'none', stroke: T.grid.major }} strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </g>
  )

  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={boxAttr(svgVb)}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={ariaLabel}
      className={className}
      style={style}
      onClick={onItemClick ? handleClick : undefined}
      data-zooming={zooming ? '' : undefined}
      {...svgProps}
    >
      {svgTitle && <title>{ariaLabel}</title>}
      <MapPatterns pid={pid} keys={patKeys} variant={variant} px={pxPerM} />
      {dims}
      <g transform={view.svgTransform || undefined}>
        <rect x={0} y={0} width={room.w} height={room.d} style={{ fill: T.room.fill, stroke: T.room.stroke }}
          strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        {bg && bgUrl && (
          // รูปพื้นหลังตกแต่ง (ผังจริงที่ร้านอัปโหลด) อยู่ใน <svg role="img"> ที่มีชื่อแล้ว — ใต้ของทุกชิ้นเหมือนเดิม
          <image href={bgUrl} x={bg.x} y={bg.y} width={bg.w} height={bg.h} opacity={bg.opacity} preserveAspectRatio="none" style={{ pointerEvents: 'none' }} />
        )}
        {bg && bgUrl ? (
          // มีรูปพื้นหลัง: พื้นผิว/หลังคา/พื้นในอาคาร (ทึบ) โปร่งครึ่งหนึ่ง — เห็นทั้งรูป (ลอกแบบได้) และโซน/ขอบอาคารที่วาด ทุกความทึบของรูป
          <g style={{ opacity: BG_SURFACE_OPACITY }}>
            {plan.layers[LAYER.ground].map(renderItem)}
            {plan.layers[LAYER.roof].map(renderItem)}
            {plan.layers[LAYER.indoor].map(renderItem)}
            <BuildingEdges plan={plan} variant={variant} />
          </g>
        ) : (
          <>
            {plan.layers[LAYER.ground].map(renderItem)}
            {plan.layers[LAYER.roof].map(renderItem)}
            {plan.layers[LAYER.indoor].map(renderItem)}
            <BuildingEdges plan={plan} variant={variant} />
          </>
        )}
        {gridEls}
        {plan.layers[LAYER.green].map(renderItem)}
        {plan.layers[LAYER.fixture].map(renderItem)}
        {plan.layers[LAYER.top].map(renderItem)}
        <MapLabels labels={shownLabels} matrix={viewToRoomMatrix(view)} variant={variant} />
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
