// ===== ร้านผังงานแต่ง: วาดของ 1 ชิ้นในผัง (SVG <g> หน่วยเมตร) — ใช้ร่วมกันทุกหน้า (ตัวแก้ผัง/แขก/หน้างาน/พิมพ์/หน้าแขก) =====
// 07/12/2569 หน้าตาแบบ "2 มิติ สีสันชัด (มองจากด้านบน)" ที่บอสเลือก — สีจาก lib/seatingTheme.ts (แบบพิมพ์ = variant 'print')
// - โซน = พื้นผิว (สนามหญ้า/ลานกรวด/พื้นใต้หลังคา/ลานจอดรถ/ทางเดิน/คันดิน — ลวดลายจาก <defs> ของ LayoutSvg ผ่าน pid) ; บ่อน้ำ = ระลอกน้ำ
// - อาคาร = หลังคาจั่วเทาฟ้า + ด้านข้างหลังคาที่ขอบล่าง/ขวาของจอ (คิดในกรอบจอ → ถูกทุก view_rot) + เงาเรียบ
// - ต้นไม้ = พุ่มกลมขอบหยักซ้อนชั้น ; ต้นไม้/กระถางยาว = แนวพุ่มไม้
// - โต๊ะ = ท็อปขาว + เก้าอี้สีตามโซน (อักษรนำหน้ารหัส) + ขอบสีเข้มของโซน ; ซูมไกล (เก้าอี้ < 6px) = ชิปขาวขนาดโต๊ะ+เก้าอี้ + รหัส
//   มีสถานะความเต็ม (state) = ท็อปสีสถานะ + ขอบสีสถานะ + เก้าอี้สีกลาง (สีโซนไม่แย่งความหมาย)
// - ของ = สีตามหมวด (พิธีชมพู · อาหารอำพัน · ต้อนรับฟ้า · บริการเทา) + ไอคอนวงกลม + ชื่อ (ไม่พอดี → ป้ายแปะข้างชิ้นที่ LayoutSvg จัดวาง)
// - เก้าอี้ (fix-14): โต๊ะเปิดเลขที่นั่งวาดได้ถึง 60 ที่ + เลขบนเก้าอี้ ; chairMarks = เก้าอี้ที่เน้น (ที่นั่งของแขก = แดง / เลือก / มีคนนั่ง / เลขซ้ำ / จุดเริ่ม)
//   ตอนซูมไกลยังวาดเฉพาะเก้าอี้ที่เน้น (ขั้นต่ำ 2.5px บนจอ)
// - ตัวอักษรตั้งตรงเสมอ ไม่ว่าชิ้นนั้นหมุนกี่องศาหรือแผนที่หมุนตาม view_rot
// - data-item-id ทุกชิ้น + data-table-id เฉพาะโต๊ะ ; <g data-chair-key><circle/></g> ต่อเก้าอี้ (หาชิ้นที่แตะ/ปล่อยลาก)
// - lite = ชิ้นไกลนอกจอ (LayoutSvg.cullBox) วาดแค่ตัวชิ้น ; sizePx = พิกเซลต่อเมตรจริงสำหรับขนาดขั้นต่ำบนจอ (detail คงที่ระหว่างถ่างนิ้ว)
// - จางลง (dim) = สีอ่อนลงแทนความโปร่งใส (วาดเร็วกว่า ไม่ทำให้พื้นหญ้า/หลังคาขุ่น) ; ไม่มีเงา filter/เรืองแสง/แอนิเมชัน
// - ตัวอักษร/ไอคอน/หลังคาที่ต้องตั้งตรงตามจอ หมุนที่ตัวมันเอง (ไม่มี <g> ครอบเพิ่ม — ผังทั้งห้องหลายร้อยชิ้น โหนดน้อยลง)
// - ลวดลายละเอียด (กรวด/เส้นพื้น/ระลอกน้ำ…) เฉพาะเมื่อซูมพอเห็น (patternOn) — ซูมไกลบนมือถือ = สีพื้นเรียบ วาดเร็วตอนถ่างนิ้ว
// ไม่มี hook — ใช้ได้ทั้ง server และ client component
import { Fragment, cloneElement, memo } from 'react'
import type { LayoutItem, SeatFillState, SeatPublicItem } from '@/lib/seating'
import { tableCode } from '@/lib/seating'
import { ITEM_CATALOG } from '@/lib/seatingItems'
import { chairSlots, chairRadius, hasSeatNumbers } from '@/lib/seatingChairs'
import { rotatePoint } from '@/lib/seatingGeo'
import {
  STATE_STYLE, greenTheme, isHedge, mapKind, mapTheme, mixHex, pickedColor, roofTheme, shortLabel, softColor, stateRimBoost, tableAccent,
  waterTheme, zoneSurface, codeWidth, TABLE_CODE_RE,
  type AccentKey, type MapKind, type MapTheme, type MapVariant, type SurfaceKey,
} from '@/lib/seatingTheme'
import {
  LABEL_PX, annotLayout, badgeVisible, chipGeom, clamp, drawsChairs, fitText, hasAnnot, isChip, patternOn, r3, tableNameFits, tableNameFs, textPx, totalRot,
} from './mapPlan'

type AnyItem = LayoutItem | SeatPublicItem

/** สถานะเก้าอี้ที่เน้น: mine = ที่นั่งของแขก (แดง) · picked = กำลังเลือก · taken = กลุ่มอื่นนั่ง · dup = เลขซ้ำ · start = จุดเริ่มเลข */
export type ChairTone = 'mine' | 'picked' | 'taken' | 'dup' | 'start'
export interface ChairMark { tone: ChairTone; label?: string }

export interface ItemShapeProps {
  item: AnyItem
  /** สถานะความเต็มของโต๊ะ (ท็อป/ขอบโต๊ะสีสถานะ) */
  state?: SeatFillState | null
  /** จำนวนคน/ที่นั่ง — แสดงข้อความ "8/10" ใต้รหัสโต๊ะ */
  fill?: { fill: number; seats: number } | null
  /** วงเน้นหนา (โต๊ะที่เลือก / จุดหมายตาที่เลือก) */
  highlight?: boolean
  /** จางลง (โต๊ะอื่นตอนเน้นโต๊ะเดียว) */
  dim?: boolean
  showLabel?: boolean
  /**
   * ชื่อโซน/วัตถุ (ที่ไม่ใช่โต๊ะ) บนผัง — false = ไม่วาดชื่อ เหลือไอคอน + ชื่อขึ้นตอนชี้เมาส์ (title)
   * (บอสสั่ง 06/12/2569 ตัวแก้ผังรกตา — ดูชื่อที่แผงขวาตอนคลิกแทน) ; รหัสโต๊ะและป้ายข้อความ (label) ยังแสดงเสมอ
   */
  objectLabels?: boolean
  /** พิกเซลบนจอต่อ 1 เมตร (ใช้ซ่อนตัวอักษร/เก้าอี้ที่เล็กเกินมองเห็น และขนาดตัวอักษรบนจอ) — ค่าเริ่มต้น 20 */
  detail?: number
  /**
   * พิกเซลต่อเมตรจริงตอนนี้ — ใช้คิดขนาดขั้นต่ำบนจอ (เก้าอี้ที่เน้นตอนซูมไกล 2.5px, วงเน้น 3px) ; ไม่ส่ง = detail
   * (detail คงที่ระหว่างถ่างนิ้ว — ใช้ตัดสินว่าวาดอะไร ; ขนาดใช้ค่านี้ เก้าอี้แดงของแขกจึงไม่บวมตอนถ่างเข้า)
   */
  sizePx?: number
  /** วาดแค่ตัวชิ้น (+ วงเน้น) ไม่มีเก้าอี้/ตัวอักษร/ไอคอน — ชิ้นที่อยู่ไกลนอกจอ (LayoutSvg.cullBox) */
  lite?: boolean
  /** องศาที่แผนที่หมุนทั้งห้อง (view_rot) — ให้ตัวอักษรตั้งตรง */
  viewRot?: number
  /** เก้าอี้ที่เน้น (รหัสเก้าอี้ → สถานะ/เลข) — ผู้เรียกต้อง memo ไว้ */
  chairMarks?: Readonly<Record<string, ChairMark>> | null
  /** แสดงเลขที่นั่งบนเก้าอี้ (ค่าเริ่มต้น true) */
  seatNumbers?: boolean
  // ----- จาก mapPlan ของ LayoutSvg (ไม่ส่ง = คิดจากชิ้นเดียว) -----
  kind?: MapKind
  /** โซน: พื้นผิว ; 'plain' = โซนธรรมดา (เส้นประสีโซน) */
  surface?: SurfaceKey | 'plain' | null
  /** โซนในอาคาร (พื้นใต้หลังคา ไม่มีมุมมน) */
  indoor?: boolean
  /** โต๊ะ: สีเก้าอี้/ขอบตามโซน */
  accent?: AccentKey | null
  /**
   * ชิปโต๊ะ (ซูมไกล) — แบบที่ใช้ (mapPlan.chipGeom): -1 = ไม่ขยาย (ตัวแก้ผัง/ค่าเริ่มต้น — ชิปตรงกับที่จับ) ;
   * k ≥ 1 = แบบที่ k ที่ LayoutSvg ตรวจแล้วว่าไม่ชนโต๊ะอื่น ; 0 = ไม่มีแบบที่ลงได้ (ไม่มีรหัส)
   */
  chipGrow?: number
  /** โต๊ะของแขก (หน้าแขก — ท็อปแดงอ่อน ขอบหนาขึ้น ; กรอบแดงวาดโดย LayoutSvg) */
  mine?: boolean
  /** ทางเข้าหลักที่มีหมุด "ทางเข้า" แล้ว (ไม่วาดไอคอน/ชื่อซ้ำ) */
  pinned?: boolean
  /** 'print' = สีอ่อน ไม่มีเงา (ประหยัดหมึก) */
  variant?: MapVariant
  /** คำนำหน้า id ของลวดลายใน <defs> ของ LayoutSvg ; ไม่ส่ง = สีพื้นเรียบ */
  pid?: string | null
}

const BRAND600 = 'rgb(var(--c-brand-600))'
/**
 * class ของตัวอักษรที่หน้าแขกซ่อนระหว่างถ่างนิ้ว (LayoutSvg.zooming): รหัส/ตัวเลขบนชิปโต๊ะ (ซูมไกล) + ชื่อในตัวของ (ไอคอนยังอยู่)
 * ขึ้นใหม่ตอนนิ่ง/ปล่อยนิ้ว ; รหัสบนท็อปโต๊ะ (ซูมใกล้) และเลขเก้าอี้ไม่ซ่อน
 */
export const ZOOM_HIDE = 'zoom-hide'
const BRAND500 = 'rgb(var(--c-brand-500))'
const WHITE = '#FFFFFF'
const NS = 'non-scaling-stroke'

// สีเก้าอี้ตามสถานะ — แดงเดียวกับกรอบโต๊ะแขก (GUEST_TABLE_RED ใน LayoutSvg ; import ข้ามไฟล์ไม่ได้)
const CHAIR_RED = '#DC2626'
const CHAIR_TONE: Record<ChairTone, { fill: string; stroke: string; text: string; sw: number }> = {
  mine: { fill: CHAIR_RED, stroke: '#991B1B', text: WHITE, sw: 1.5 },
  picked: { fill: BRAND600, stroke: 'rgb(var(--c-brand-700))', text: WHITE, sw: 1.5 },
  taken: { fill: 'rgb(var(--c-gray-150))', stroke: 'rgb(var(--c-gray-500))', text: 'rgb(var(--c-ink))', sw: 0.75 },
  dup: { fill: '#FFF1F1', stroke: '#BF2B2B', text: '#BF2B2B', sw: 2.5 },
  start: { fill: 'rgb(var(--c-brand-100))', stroke: 'rgb(var(--c-brand-700))', text: 'rgb(var(--c-brand-700))', sw: 2.5 },
}

// ---------------------------------------------------------------------------
// รูปทรงย่อย
// ---------------------------------------------------------------------------
const PATH_CACHE = new Map<string, string>()
function cached(key: string, make: () => string): string {
  let v = PATH_CACHE.get(key)
  if (v === undefined) {
    if (PATH_CACHE.size > 2000) PATH_CACHE.clear()
    v = make()
    PATH_CACHE.set(key, v)
  }
  return v
}

/** ทรงพุ่มไม้กลมขอบหยัก (ต้นไม้) รัศมีนอกประมาณ R */
function scallop(R: number, n: number): string {
  return cached(`s${R}|${n}`, () => {
    const ri = R * 0.84
    const rb = r3(ri * Math.sin(Math.PI / n) * 1.08)
    let d = ''
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2 - Math.PI / 2
      const x = r3(ri * Math.cos(a))
      const y = r3(ri * Math.sin(a))
      d += k === 0 ? `M${x} ${y}` : `A${rb} ${rb} 0 0 1 ${x} ${y}`
    }
    return `${d}Z`
  })
}

/** แนวพุ่มไม้ยาว (แนวนอน ยาว L หนา t) ขอบหยักสองด้าน */
function hedgePath(L: number, t: number): string {
  return cached(`h${L}|${t}`, () => {
    const m = Math.max(2, Math.round((L - t) / (t * 0.9)))
    const sp0 = (L - t) / m
    const e = Math.max(t * 0.18, t / 2 - (0.642 * sp0) / 2)
    const x0 = -L / 2 + e
    const x1 = L / 2 - e
    const sp = (x1 - x0) / m
    const rb = r3((sp / 2) * 1.1)
    const rc = r3(e)
    let d = `M${r3(x0)} ${r3(-e)}`
    for (let k = 1; k <= m; k++) d += `A${rb} ${rb} 0 0 1 ${r3(x0 + sp * k)} ${r3(-e)}`
    d += `A${rc} ${rc} 0 0 1 ${r3(x1)} ${r3(e)}`
    for (let k = m - 1; k >= 0; k--) d += `A${rb} ${rb} 0 0 1 ${r3(x0 + sp * k)} ${r3(e)}`
    return `${d}A${rc} ${rc} 0 0 1 ${r3(x0)} ${r3(-e)}Z`
  })
}

/** หลังคาจั่วแบบนูน (กรอบจอ vw×vh กึ่งกลาง 0,0): ผิวหลังคา 2 ด้าน + ลอนหลังคา + สัน + ด้านข้างหลังคาที่ขอบล่าง/ขวา (แสงจากซ้ายบนของจอ) */
function gableRoof(vw: number, vh: number, B: MapTheme['building']): JSX.Element[] {
  const X = vw / 2
  const Y = vh / 2
  const s = Math.min(0.75, Math.min(vw, vh) * 0.14)
  const x1 = X - s
  const y1 = Y - s
  const tw = vw - s
  const th = vh - s
  const cx = -X + tw / 2
  const cy = -Y + th / 2
  const horiz = tw >= th
  const ribs = cached(`r${vw}|${vh}`, () => {
    let d = ''
    const step = 0.7
    if (horiz) for (let t = -X + step; t < x1 - 1e-6; t += step) d += `M${r3(t)} ${r3(-Y)}V${r3(y1)}`
    else for (let t = -Y + step; t < y1 - 1e-6; t += step) d += `M${r3(-X)} ${r3(t)}H${r3(x1)}`
    return d
  })
  const P = (pts: [number, number][]) => `M${pts.map(p => `${r3(p[0])} ${r3(p[1])}`).join('L')}Z`
  return [
    horiz
      ? <rect key="f1" x={r3(-X)} y={r3(-Y)} width={r3(tw)} height={r3(th / 2)} style={{ fill: B.light }} />
      : <rect key="f1" x={r3(-X)} y={r3(-Y)} width={r3(tw / 2)} height={r3(th)} style={{ fill: B.light }} />,
    horiz
      ? <rect key="f2" x={r3(-X)} y={r3(cy)} width={r3(tw)} height={r3(th / 2)} style={{ fill: B.dark }} />
      : <rect key="f2" x={r3(cx)} y={r3(-Y)} width={r3(tw / 2)} height={r3(th)} style={{ fill: B.dark }} />,
    ribs ? <path key="rb" d={ribs} style={{ fill: 'none', stroke: B.rib }} strokeWidth={1} vectorEffect={NS} /> : <g key="rb" />,
    <path key="rg" d={horiz ? `M${r3(-X)} ${r3(cy)}H${r3(x1)}` : `M${r3(cx)} ${r3(-Y)}V${r3(y1)}`}
      style={{ fill: 'none', stroke: B.ridge }} strokeWidth={2.5} vectorEffect={NS} />,
    <path key="sb" d={P([[-X, y1], [x1, y1], [X, Y], [-X, Y]])} style={{ fill: B.sideB }} />,
    <path key="sr" d={P([[x1, -Y], [X, -Y], [X, Y], [x1, y1]])} style={{ fill: B.sideR }} />,
    <path key="ed" d={`M${r3(-X)} ${r3(y1)}H${r3(x1)}V${r3(-Y)}M${r3(x1)} ${r3(y1)}L${r3(X)} ${r3(Y)}`}
      style={{ fill: 'none', stroke: B.edge, strokeOpacity: 0.7 }} strokeWidth={0.75} vectorEffect={NS} />,
  ]
}

/** ไอคอนวงกลมสีหมวด + เส้นไอคอนสีขาว */
function badge(key: string, cx: number, cy: number, r: number, type: string, color: string): JSX.Element {
  const d = ITEM_CATALOG[type as keyof typeof ITEM_CATALOG]?.glyph
  const s = r3((r * 1.25) / 24)
  return (
    <g key={key} aria-hidden="true">
      <circle cx={r3(cx)} cy={r3(cy)} r={r3(r)} style={{ fill: color, stroke: WHITE }} strokeWidth={1.25} vectorEffect={NS} />
      {d && (
        <path transform={`translate(${r3(cx)} ${r3(cy)}) scale(${s}) translate(-12 -12)`} d={d}
          style={{ fill: 'none', stroke: WHITE }} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </g>
  )
}

/** สีเลขบนเก้าอี้สีอ่อน: สีขอบของโซนเข้มขึ้น (ยังเป็นโทนของโซน) */
export function chairInk(rim: string): string {
  return /^#[0-9A-Fa-f]{6}$/.test(rim) ? mixHex(rim, '#000000', 0.35) : rim
}

function txt(
  key: string, x: number, y: number, s: string, fs: number, fill: string,
  opts: { weight?: number; halo?: string | null; haloW?: number; className?: string } = {},
): JSX.Element {
  const halo = opts.halo
  return (
    <text key={key} className={opts.className} x={r3(x)} y={r3(y)} textAnchor="middle" fontSize={r3(fs)} fontWeight={opts.weight ?? 700}
      style={halo ? { fill, paintOrder: 'stroke', stroke: halo, strokeLinejoin: 'round' } : { fill }}
      strokeWidth={halo ? r3(opts.haloW ?? fs * 0.24) : undefined}>
      {s}
    </text>
  )
}

function ItemShapeImpl({
  item, state = null, fill = null, highlight = false, dim = false, showLabel = true, objectLabels = true, detail = 20, sizePx, lite = false,
  viewRot = 0, chairMarks = null, seatNumbers = true,
  kind: kindProp, surface: surfaceProp, indoor = false, accent: accentProp, chipGrow = -1, mine = false, pinned = false,
  variant = 'screen', pid = null,
}: ItemShapeProps) {
  const T = mapTheme(variant)
  // ขนาดตัวอักษรคิดจาก textPx (ใบพิมพ์ = ตัวอักษรใหญ่ขึ้น) ; เก้าอี้/ชิปใช้ detail
  const px = Math.max(textPx(detail, variant), 0.01)
  const sizeP = Math.max(sizePx ?? detail, 0.1)
  const isTable = item.type === 'table'
  const kind: MapKind = kindProp ?? mapKind(item)
  const hw = item.w / 2
  const hh = item.h / 2
  const rot = item.rot || 0
  const { total, sideways } = totalRot(rot, viewRot)
  const vw = sideways ? item.h : item.w
  const vh = sideways ? item.w : item.h
  const textRot = r3(-total)
  const minSide = Math.min(item.w, item.h)
  const right = total % 90 === 0
  const color = 'color' in item && typeof item.color === 'string' && item.color ? item.color : null
  // สีที่เลือกเอง (#RRGGBB) ของอาคาร/ครัว/บ่อน้ำ/ต้นไม้ — ผสมเป็นหลังคา/พุ่มไม้/น้ำโทนสีนั้น
  const picked = isTable ? null : pickedColor(item)
  const label = (item.label ?? '').trim()
  // กลุ่มในกรอบจอ (ตัวอักษร/ไอคอน/หลังคา/เงา ตั้งตรงตามจอ)
  // หมุนที่ชิ้นย่อยแต่ละชิ้น (rotate นำหน้า transform เดิม = เท่ากับ <g rotate> ครอบ) — Fragment ข้างในหมุนเองไม่ได้ จึงครอบ <g> แทน
  const screen = (key: string, children: JSX.Element | JSX.Element[] | null) => {
    if (children === null) return null
    if (!textRot) return <Fragment key={key}>{children}</Fragment>
    const list = Array.isArray(children) ? children : [children]
    if (list.some(c => c.type === Fragment)) return <g key={key} transform={`rotate(${textRot})`}>{children}</g>
    return (
      <Fragment key={key}>
        {list.map((c, i) => cloneElement(c, {
          key: c.key ?? `${key}${i}`,
          transform: `rotate(${textRot})${c.props.transform ? ` ${c.props.transform}` : ''}`,
        }))}
      </Fragment>
    )
  }

  const parts: (JSX.Element | null)[] = []
  let groupStyle: React.CSSProperties | undefined

  // วงเน้น (โต๊ะที่เลือก/จุดหมายตา) 0.25 ม. (บางสุด 3px บนจอ) ห่างจากขอบ 0.35 ม.
  const ringW = Math.max(0.25, 3 / sizeP)
  const ringPad = 0.35 + ringW / 2

  if (isTable) {
    const code = 'code' in item && item.code ? item.code : tableCode(item as LayoutItem)
    const isCode = !!code && TABLE_CODE_RE.test(code)
    const round = item.shape === 'round' || !item.shape
    const head = item.role === 'head'
    const cer = T.cat.ceremony
    const acc: AccentKey = accentProp ?? tableAccent(item, code, null)
    const stateMode = !!state
    const soft = dim && !stateMode
    if (dim && stateMode) groupStyle = { opacity: 0.45 }
    const [cf, cr] = T.chair[acc]
    const st = state ? STATE_STYLE[state] : null
    const rimC = st ? st.rim : head ? cer.stroke : soft ? softColor(cr, 0.2) : cr
    const topFill = st ? st.fill : mine ? T.table.mineTop : head ? cer.fill : T.table.top
    // 09/12/2569 โต๊ะเต็ม/เกิน = พื้นแดง ตัวขาว (st.dark) — ขอบตัวอักษรตอนตัวเล็กใช้สีขอบโต๊ะแทนขาว (ไม่งั้นตัวขาวหาย)
    const ink = st?.dark ? st.ink : soft ? T.table.inkSoft : head && !st ? cer.ink : T.table.ink
    const fillInk = st ? st.ink : T.table.inkSoft
    const haloC = st?.dark ? st.rim : WHITE
    // เก้าอี้ปกติ: สีโซน ; มีสถานะ = สีกลาง ; จางลง/โต๊ะที่มีเก้าอี้เน้น = สีโซนอ่อน (เก้าอี้ที่เน้นเด่นขึ้น)
    //   เลขบนเก้าอี้สีอ่อน/ใบพิมพ์ = สีขอบเข้มขึ้น 35% (คอนทราสต์ ≥ 4.5:1 ทุกโซน — ชุดทดสอบ map-style)
    const plainChair = st
      ? { fill: T.chairState[0], stroke: T.chairState[1], text: T.table.ink }
      : soft || chairMarks
        ? { fill: softColor(cf, soft ? 0.5 : 0.55), stroke: softColor(cr, 0.3), text: chairInk(cr) }
        : variant === 'print'
          ? { fill: cf, stroke: cr, text: chairInk(cr) }
          : { fill: cf, stroke: cr, text: WHITE }

    const chip = isChip(item, detail)
    const numbered = hasSeatNumbers(item as LayoutItem)
    const labels = numbered ? (item as LayoutItem).seatno?.labels ?? null : null
    const hasChairs = !lite && (drawsChairs(item) || !!chairMarks)
    const chairR0 = hasChairs ? chairRadius(item) : 0
    const allChairs = !chip && chairR0 * 2 * detail >= 6
    const chairR = allChairs ? chairR0 : Math.max(chairR0, 2.5 / sizeP)
    const chairDots = hasChairs ? chairSlots(item).filter(p => allChairs || !!chairMarks?.[p.key]) : []
    const chairFs = chairR * 1.15
    const dPx = chairR0 * 2 * detail
    const chairEls = chairDots.map(p => {
      const mark = chairMarks?.[p.key]
      const tone = mark ? CHAIR_TONE[mark.tone] : null
      const cfill = tone ? tone.fill : plainChair.fill
      const cstroke = tone ? tone.stroke : plainChair.stroke
      const sw = tone ? tone.sw : dPx >= 7 ? 0.75 : 0
      const lab = mark?.label ?? (seatNumbers && labels ? labels[p.key] : undefined)
      const showNo = !!lab && chairFs * detail >= 7
      return (
        <g key={p.key} data-chair-key={p.key}>
          <circle cx={p.x} cy={p.y} r={chairR} style={{ fill: cfill, stroke: cstroke }} strokeWidth={sw} vectorEffect={NS} />
          {showNo && lab && (
            <text x={p.x} y={r3(p.y + chairFs * 0.36)} transform={textRot ? `rotate(${textRot} ${p.x} ${p.y})` : undefined}
              textAnchor="middle" fontSize={chairFs} fontWeight={700} style={{ fill: tone ? tone.text : plainChair.text }}>
              {fitText(lab, chairR * 2.2, chairFs)}
            </text>
          )}
        </g>
      )
    })
    const texts: JSX.Element[] = []
    const fillTxt = fill ? `${fill.fill}/${fill.seats}` : ''

    if (chip) {
      // ---- ซูมไกล: ชิปขาวขนาดโต๊ะ+เก้าอี้ ขอบสีโซน (หรือสีสถานะ) + รหัส
      const g = chipGeom(item, detail, viewRot, chipGrow)
      const lb = g.lb
      const rr = round ? Math.min(lb.w, lb.h) / 2 : Math.min(lb.w, lb.h) * 0.22
      parts.push(
        <rect key="chip" x={r3(lb.x)} y={r3(lb.y)} width={r3(lb.w)} height={r3(lb.h)} rx={r3(rr)}
          style={{ fill: topFill, stroke: rimC }} strokeWidth={(mine ? 3 : 2.25) + stateRimBoost(state)} vectorEffect={NS} />,
      )
      if (head && !lite) {
        parts.push(
          <rect key="hd" x={r3(lb.x + 0.14)} y={r3(lb.y + 0.14)} width={r3(Math.max(0, lb.w - 0.28))} height={r3(Math.max(0, lb.h - 0.28))}
            rx={r3(Math.max(0, rr - 0.14))} style={{ fill: 'none', stroke: cer.stroke }} strokeWidth={1} vectorEffect={NS} />,
        )
      }
      parts.push(...chairEls)
      if (!lite && showLabel && isCode && g.fs) {
        const c = rotatePoint({ x: lb.x + lb.w / 2, y: lb.y + lb.h / 2 }, total)
        const shPx = (sideways ? lb.w : lb.h) * detail
        const two = !!fill && shPx >= g.fs * detail * 2.5
        // ZOOM_HIDE: หน้าแขกซ่อนระหว่างถ่างนิ้ว (LayoutSvg.zooming) — ขึ้นใหม่ตอนนิ่ง/ปล่อยนิ้ว
        if (g.lines.length === 2) {
          // ชิปแคบที่ตั้ง: อักษร / เลข สองบรรทัด (A | 21) — ไม่มีที่ให้ "8/10"
          texts.push(txt('code', c.x, c.y - g.fs * 0.14, g.lines[0], g.fs, ink, { weight: 800, className: ZOOM_HIDE }))
          texts.push(txt('code2', c.x, c.y + g.fs * 0.86, g.lines[1], g.fs, ink, { weight: 800, className: ZOOM_HIDE }))
        } else if (two) {
          const fs2 = g.fs * 0.8
          texts.push(txt('code', c.x, c.y - g.fs * 0.15, code, g.fs, ink, { weight: 800, className: ZOOM_HIDE }))
          texts.push(txt('fill', c.x, c.y + g.fs * 0.15 + fs2 * 0.95, fillTxt, fs2, fillInk, { className: ZOOM_HIDE }))
        } else {
          texts.push(txt('code', c.x, c.y + g.fs * 0.36, code, g.fs, ink, { weight: 800, className: ZOOM_HIDE }))
        }
      } else if (!lite && showLabel && !isCode && fill) {
        // ชิปของโต๊ะชื่อภาษาไทย (ชื่อแปะข้างโต๊ะ) — จำนวนจัดแล้ว/ที่นั่งในชิปถ้าได้ ≥ 9px
        const swPx = (sideways ? lb.h : lb.w) * detail
        const shPx = (sideways ? lb.w : lb.h) * detail
        const fit = Math.min(13, shPx * 0.6, (swPx - 4) / codeWidth(fillTxt, 1))
        if (fit >= LABEL_PX.code) {
          const c = rotatePoint({ x: lb.x + lb.w / 2, y: lb.y + lb.h / 2 }, total)
          const f2 = fit / detail
          texts.push(txt('fill', c.x, c.y + f2 * 0.36, fillTxt, f2, fillInk, { className: ZOOM_HIDE }))
        }
      }
    } else {
      // ---- ซูมใกล้: เงาเรียบ + เก้าอี้ทีละตัว + ท็อปโต๊ะ
      if (!lite && T.table.shadow && !soft) {
        const sx = r3(1.5 / px)
        const sy = r3(2 / px)
        parts.push(screen('sh', round
          ? <ellipse cx={sx} cy={sy} rx={r3(vw / 2)} ry={r3(vh / 2)} style={{ fill: T.table.shadow }} />
          : <rect x={r3(-vw / 2 + sx)} y={r3(-vh / 2 + sy)} width={r3(vw)} height={r3(vh)} rx={0.12} style={{ fill: T.table.shadow }} />))
      }
      parts.push(...chairEls)
      const sw = (mine ? 2.5 : head || item.role === 'vip' ? 2 : 1.5) + stateRimBoost(state)
      parts.push(round
        ? <ellipse key="top" rx={hw} ry={hh} style={{ fill: topFill, stroke: rimC }} strokeWidth={sw} vectorEffect={NS} />
        : <rect key="top" x={-hw} y={-hh} width={item.w} height={item.h} rx={0.12} style={{ fill: topFill, stroke: rimC }} strokeWidth={sw} vectorEffect={NS} />)
      if (head && !lite) {
        parts.push(
          <rect key="hd" x={r3(-hw + 0.1)} y={r3(-hh + 0.1)} width={r3(Math.max(0, item.w - 0.2))} height={r3(Math.max(0, item.h - 0.2))} rx={0.08}
            style={{ fill: 'none', stroke: cer.stroke }} strokeWidth={1} vectorEffect={NS} />,
        )
      }
      if (!lite && showLabel && code) {
        let fs = 0
        let halo: string | null = null
        if (isCode) {
          fs = clamp(Math.min(minSide * 0.45, (vw * 0.86) / codeWidth(code, 1)), 0.3, Math.min(0.95, LABEL_PX.codeMax / px))
          if (fs * px < LABEL_PX.code) { fs = LABEL_PX.code / px; halo = haloC }
        } else if (tableNameFits(code, minSide, vw, px)) {
          fs = tableNameFs(minSide, px)
        }
        if (fs) {
          const fs2 = fs * 0.72
          // เกณฑ์เดิม (fs2 × detail ≥ 6) — ใบพิมพ์แปลนที่ติ๊ก "แสดงจำนวนที่จัดแล้ว/ที่นั่ง" ต้องขึ้นเสมอ (px ของใบพิมพ์ = ครึ่งหนึ่ง)
          const hasFill = !!fill && fs2 * detail >= 6
          if (hasFill) {
            texts.push(txt('code', 0, -fs * 0.15, code, fs, ink, { weight: isCode ? 800 : 700, halo, haloW: 3 / px }))
            texts.push(txt('fill', 0, fs * 0.15 + fs2 * 0.95, fillTxt, fs2, fillInk, { weight: 700, halo, haloW: 3 / px }))
          } else {
            texts.push(txt('code', 0, fs * 0.36, code, fs, ink, { weight: isCode ? 800 : 700, halo, haloW: 3 / px }))
          }
        } else if (fill) {
          // ชื่อภาษาไทยไม่พอดีในตัวโต๊ะ (ป้ายชื่อแปะข้างโต๊ะ — LayoutSvg) → จำนวนจัดแล้ว/ที่นั่งยังอยู่ในตัวโต๊ะ (เหมือนเดิม)
          let f2 = clamp(Math.min(minSide * 0.45, (vw * 0.86) / codeWidth(fillTxt, 1)), 0.3, Math.min(0.95, LABEL_PX.codeMax / px))
          let h2: string | null = null
          if (f2 * px < LABEL_PX.code) { f2 = LABEL_PX.code / px; h2 = haloC }
          texts.push(txt('fill', 0, f2 * 0.36, fillTxt, f2, fillInk, { weight: 700, halo: h2, haloW: 3 / px }))
        }
      }
    }
    if (highlight) {
      const b = chip ? chipGeom(item, detail, viewRot, chipGrow).lb : null
      parts.push(b
        ? <rect key="ring" x={r3(b.x - ringPad)} y={r3(b.y - ringPad)} width={r3(b.w + ringPad * 2)} height={r3(b.h + ringPad * 2)} rx={0.3}
            style={{ fill: 'none', stroke: BRAND600 }} strokeWidth={ringW} />
        : round
          ? <ellipse key="ring" rx={hw + ringPad} ry={hh + ringPad} style={{ fill: 'none', stroke: BRAND600 }} strokeWidth={ringW} />
          : <rect key="ring" x={-hw - ringPad} y={-hh - ringPad} width={item.w + ringPad * 2} height={item.h + ringPad * 2} rx={0.3}
              style={{ fill: 'none', stroke: BRAND600 }} strokeWidth={ringW} />)
    }
    if (texts.length) parts.push(screen('tx', texts))
  } else {
    // ---------------- ของที่ไม่ใช่โต๊ะ ----------------
    const withName = showLabel && objectLabels
    switch (kind) {
      case 'zone': {
        const surf = surfaceProp !== undefined && surfaceProp !== null ? surfaceProp : zoneSurface({ label: item.label, color: color ?? undefined, type: item.type }, indoor)
        if (surf !== 'plain') {
          const S = T.surface[surf]
          parts.push(
            <rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} rx={indoor ? 0 : 0.25}
              style={{ fill: pid && patternOn(surf, detail, variant) ? `url(#${pid}-${surf})` : S.base, stroke: S.edge }} strokeWidth={1} vectorEffect={NS} />,
          )
        } else {
          const zc = color ?? BRAND500
          parts.push(
            <rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} rx={0.3}
              style={{ fill: zc, fillOpacity: 0.12, stroke: zc }} strokeWidth={1.25} strokeDasharray="6 4" vectorEffect={NS} />,
          )
        }
        break
      }
      case 'water': {
        // สีที่เลือกเองในตัวแก้ผัง = สีพื้นเรียบ + ขอบเข้มของสีนั้น (ไม่มีระลอก) ; ไม่ได้เลือก = สีน้ำ + ระลอก
        const wc = picked ? waterTheme(picked, variant) : null
        parts.push(
          <rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} rx={r3(Math.min(hw, hh) * 0.6)}
            style={{ fill: wc ? wc.base : pid && patternOn('water', detail, variant) ? `url(#${pid}-water)` : T.water.base, stroke: wc ? wc.edge : T.water.edge }}
            strokeWidth={1.5} vectorEffect={NS} />,
        )
        break
      }
      case 'building': {
        // สีที่เลือกเอง = หลังคาโทนสีนั้น (ด้านข้าง/สัน/ขอบเข้มขึ้นจากสีเดียว)
        const B = picked ? roofTheme(T, picked, variant) : T.building
        if (lite || !right) {
          parts.push(<rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} style={{ fill: B.light }} />)
        } else {
          if (B.shadow) parts.push(screen('sh', <rect x={r3(-vw / 2 + 0.3)} y={r3(-vh / 2 + 0.4)} width={r3(vw)} height={r3(vh)} rx={0.08} style={{ fill: B.shadow }} />))
          parts.push(screen('roof', gableRoof(vw, vh, B)))
        }
        break
      }
      case 'backroom': {
        // ห้องปิดที่แขกเข้าไม่ได้ (ครัว) = หลังคานูนของห้องนั้น + ขอบ + ไอคอน/ชื่อ
        const B = picked ? roofTheme(T, picked, variant) : T.building
        if (lite || !right) parts.push(<rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} style={{ fill: B.light }} />)
        else parts.push(screen('roof', gableRoof(vw, vh, B)))
        parts.push(<rect key="e" x={-hw} y={-hh} width={item.w} height={item.h} style={{ fill: 'none', stroke: B.edge }} strokeWidth={1} vectorEffect={NS} />)
        break
      }
      case 'tree':
      case 'plant': {
        const G = picked ? greenTheme(T, picked, variant) : T.green
        if (isHedge(item)) {
          const horiz = item.w >= item.h
          const L = horiz ? item.w : item.h
          const t = horiz ? item.h : item.w
          const hb = [
            <path key="c" d={hedgePath(r3(L), r3(t))} style={{ fill: G.canopy, stroke: G.rim }} strokeWidth={1} vectorEffect={NS} />,
            ...(lite ? [] : [
              <path key="l" d={`M${r3(-L / 2 + t * 0.6)} ${r3(-t * 0.12)}H${r3(L / 2 - t * 0.6)}`}
                style={{ fill: 'none', stroke: G.light }} strokeWidth={r3(t * 0.22)} strokeLinecap="round" />,
            ]),
          ]
          parts.push(horiz ? <g key="h">{hb}</g> : <g key="h" transform="rotate(90)">{hb}</g>)
        } else {
          const R = r3(Math.max(item.w, item.h) * (kind === 'tree' ? 0.6 : 0.5))
          const n = kind === 'tree' ? 9 : 7
          const body: JSX.Element[] = []
          // เงาเรียบของพุ่ม (เห็นเมื่อพุ่มใหญ่บนจอ ≥ 10px — ซูมไกลไม่วาด โหนดน้อยลง)
          if (!lite && G.shadow && R * detail >= 10) body.push(<path key="s" d={scallop(R, n)} transform={`translate(${r3(R * 0.12)} ${r3(R * 0.18)})`} style={{ fill: G.shadow }} />)
          body.push(<path key="c" d={scallop(R, n)} style={{ fill: G.canopy, stroke: G.rim }} strokeWidth={1} vectorEffect={NS} />)
          if (!lite) body.push(<path key="l" d={scallop(r3(R * 0.5), 7)} transform={`translate(${r3(-R * 0.2)} ${r3(-R * 0.22)})`} style={{ fill: G.light }} />)
          parts.push(screen('t', body))
        }
        break
      }
      // ผนัง/เสา/ประตู: สีที่เลือกเอง = สีพื้นของชิ้น (เหมือนก่อน 07/12/2569 — ประตูโปร่ง 30%)
      case 'wall':
        parts.push(<rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} style={{ fill: color ?? T.wall }} />)
        break
      case 'pillar':
        parts.push(<rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} rx={0.05} style={{ fill: color ?? T.pillar, stroke: T.wall }} strokeWidth={1} vectorEffect={NS} />)
        break
      case 'door':
        parts.push(<rect key="b" x={-hw} y={-hh} width={item.w} height={item.h}
          style={{ fill: color ?? WHITE, fillOpacity: color ? 0.3 : undefined, stroke: T.wall }} strokeWidth={1} strokeDasharray="3 2" vectorEffect={NS} />)
        break
      case 'label':
        break
      case 'entrance': {
        const E = T.entrance
        const horiz = item.w >= item.h
        parts.push(<rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} rx={r3(Math.min(0.2, minSide / 4))}
          style={{ fill: color ?? E.fill, fillOpacity: color ? 0.3 : undefined, stroke: E.stroke }} strokeWidth={1.5} vectorEffect={NS} />)
        if (!lite) {
          parts.push(<path key="d" d={horiz ? `M${r3(-hw * 0.5)} 0H${r3(hw * 0.5)}` : `M0 ${r3(-hh * 0.5)}V${r3(hh * 0.5)}`}
            style={{ fill: 'none', stroke: E.stroke }} strokeWidth={1.5} strokeDasharray="4 3" vectorEffect={NS} />)
        }
        break
      }
      default: {
        // ของตกแต่ง/บริการ: เวทีและพิธี · อาหาร · จุดต้อนรับ · สิ่งอำนวยความสะดวก
        const C = T.cat[kind === 'ceremony' || kind === 'food' || kind === 'desk' ? kind : 'facility']
        const fillC = color ?? C.fill
        const fo = color ? 0.3 : undefined
        if (item.type === 'stage') {
          const ins = Math.min(0.4, minSide * 0.12)
          parts.push(<rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} rx={0.15} style={{ fill: fillC, fillOpacity: fo, stroke: C.stroke }} strokeWidth={1.75} vectorEffect={NS} />)
          if (!lite) parts.push(<rect key="i" x={r3(-hw + ins)} y={r3(-hh + ins)} width={r3(item.w - ins * 2)} height={r3(item.h - ins * 2)} rx={0.1} style={{ fill: C.inner ?? WHITE }} />)
        } else if (item.type === 'aisle') {
          const vert = item.h > item.w
          parts.push(<rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} rx={0.1} style={{ fill: color ?? C.runner ?? C.fill, fillOpacity: fo, stroke: C.stroke }} strokeWidth={1} vectorEffect={NS} />)
          if (!lite) {
            parts.push(<path key="m" d={vert ? `M0 ${r3(-hh + 0.3)}V${r3(hh - 0.3)}` : `M${r3(-hw + 0.3)} 0H${r3(hw - 0.3)}`}
              style={{ fill: 'none', stroke: C.mark ?? C.stroke }} strokeWidth={0.1} strokeDasharray="0.5 0.35" />)
          }
        } else if (item.type === 'dance-floor') {
          parts.push(<rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} rx={0.1}
            style={{ fill: color ?? (pid ? `url(#${pid}-dance)` : C.inner ?? C.fill), fillOpacity: fo, stroke: C.stroke }} strokeWidth={1.5} vectorEffect={NS} />)
        } else if (item.type === 'led-screen') {
          parts.push(<rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} rx={0.05} style={{ fill: color ?? T.ledScreen, stroke: C.stroke }} strokeWidth={1.25} vectorEffect={NS} />)
        } else {
          parts.push(<rect key="b" x={-hw} y={-hh} width={item.w} height={item.h} rx={r3(Math.min(0.15, minSide / 4))}
            style={{ fill: fillC, fillOpacity: fo, stroke: C.stroke }} strokeWidth={1.25} vectorEffect={NS} />)
          // เส้นขอบคู่ = หมวดพิธี
          if (!lite && kind === 'ceremony' && minSide >= 0.9) {
            parts.push(<rect key="i" x={r3(-hw + 0.18)} y={r3(-hh + 0.18)} width={r3(item.w - 0.36)} height={r3(item.h - 0.36)} rx={0.08}
              style={{ fill: 'none', stroke: C.stroke }} strokeWidth={0.75} vectorEffect={NS} />)
          }
        }
      }
    }

    // ไอคอน + ชื่อ (แนวนอน) — ชื่อไม่พอดี = ไอคอนอย่างเดียว (ป้ายแปะข้างชิ้นวาดโดย LayoutSvg)
    if (!lite && hasAnnot(kind) && !(kind === 'entrance' && pinned)) {
      const tone = kind === 'backroom'
        ? { badge: T.backroom.badge, ink: T.backroom.ink }
        : kind === 'entrance'
          ? { badge: T.entrance.pin, ink: T.entrance.pin }
          : T.cat[kind === 'ceremony' || kind === 'food' || kind === 'desk' ? kind : 'facility']
      const a = annotLayout(item.type, shortLabel(label), minSide, vw, vh, px, withName)
      const gap = a.r * 0.35
      let ann: JSX.Element[] | null = null
      if (a.mode === 'inline') {
        const s0 = -(2 * a.r + gap + a.tw) / 2
        ann = [badge('bd', s0 + a.r, 0, a.r, item.type, tone.badge), txt('nm', s0 + 2 * a.r + gap + a.tw / 2, a.fs * 0.35, a.name, a.fs, tone.ink, { halo: T.halo, className: ZOOM_HIDE })]
      } else if (a.mode === 'stacked') {
        const tot = 2 * a.r + 0.15 + a.fs * 1.1
        const cy = -tot / 2 + a.r
        ann = [badge('bd', 0, cy, a.r, item.type, tone.badge), txt('nm', 0, cy + a.r + 0.15 + a.fs * 0.85, a.name, a.fs, tone.ink, { halo: T.halo, className: ZOOM_HIDE })]
      } else if (badgeVisible(minSide, px)) {
        ann = [badge('bd', 0, 0, a.r, item.type, tone.badge)]
      }
      if (ann) parts.push(screen('an', ann))
    }

    if (item.type === 'label' && !lite && showLabel && label) {
      const fs = clamp(minSide * 0.42, 0.3, 1.0)
      if (fs * detail >= 6) {
        parts.push(screen('lb', txt('label', 0, fs * 0.35, fitText(label, Math.max(vw, 1.5), fs), fs, T.table.ink, { halo: T.halo, haloW: fs * 0.22, className: ZOOM_HIDE })))
      }
    }

    if (highlight) {
      parts.push(
        <rect key="ring" x={-hw - ringPad} y={-hh - ringPad} width={item.w + ringPad * 2} height={item.h + ringPad * 2} rx={0.3}
          style={{ fill: 'none', stroke: BRAND600 }} strokeWidth={ringW} />,
      )
    }
  }

  return (
    <g
      data-item-id={item.id}
      data-table-id={isTable ? item.id : undefined}
      transform={`translate(${item.x} ${item.y})${rot ? ` rotate(${rot})` : ''}`}
      style={groupStyle}
    >
      {!objectLabels && !isTable && item.type !== 'label' && label && <title>{label}</title>}
      {parts}
    </g>
  )
}

const ItemShape = memo(ItemShapeImpl)
export default ItemShape
