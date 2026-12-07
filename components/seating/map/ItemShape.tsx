// ===== ร้านผังงานแต่ง: วาดของ 1 ชิ้นในผัง (SVG <g> หน่วยเมตร) — ใช้ร่วมกันทุกหน้า (ตัวแก้ผัง/แขก/หน้างาน/พิมพ์/หน้าแขก) =====
// - ตัวของ: โต๊ะกลม = วงรี w×h ; โต๊ะยาว/สี่เหลี่ยม = สี่เหลี่ยมมุมมน ; ของอื่น = สี่เหลี่ยมตามหมวด + ไอคอนเส้นกลางชิ้น
// - เก้าอี้ (จุดกลมรอบโต๊ะกลม / สองข้างยาวของโต๊ะยาว) เมื่อที่นั่ง ≤ 24 และเห็นบนจอได้ (ขนาดจริงบนจอ ≥ 6px ตาม detail)
//   fix-14: โต๊ะที่เปิดเลขที่นั่ง วาดเก้าอี้ได้ถึง 60 ที่ + เลขบนเก้าอี้เมื่อเลขใหญ่พอ (≥ 7px บนจอ) ;
//   chairMarks = เก้าอี้ที่ต้องเน้น (ที่นั่งของแขก = แดง / เลือกอยู่ / มีคนนั่ง / เลขซ้ำ / จุดเริ่ม) — ตอนซูมไกลยังวาดเฉพาะเก้าอี้ที่เน้น
// - ตัวอักษรตั้งตรงเสมอ ไม่ว่าชิ้นนั้นหมุนกี่องศาหรือแผนที่หมุนตาม view_rot (ส่ง viewRot มาให้ตรงกับ LayoutSvg)
// - สีจากตัวแปร CSS ของร้าน (style ไม่ใช่ attribute — attribute ของ SVG ใช้ var() ไม่ได้) → พิมพ์/บันทึกรูปได้สีของร้าน
//   สีสถานะ (เขียว/อำพัน/แดง) เป็นสีตามความหมาย hex ตายตัวแบบเดียวกับ tailwind.config.ts ; สถานะมีข้อความกำกับเสมอ ("8/10")
// - data-item-id ทุกชิ้น + data-table-id เฉพาะโต๊ะ (ใช้หาชิ้นที่แตะ/ปล่อยลาก: closest('[data-table-id]'))
// - lite = ชิ้นไกลนอกจอ (LayoutSvg.cullBox) วาดแค่ตัวชิ้น ; sizePx = พิกเซลต่อเมตรจริงสำหรับขนาดขั้นต่ำบนจอ (detail คงที่ระหว่างถ่างนิ้ว)
// ไม่มี hook — ใช้ได้ทั้ง server และ client component
import { memo } from 'react'
import type { LayoutItem, SeatFillState, SeatPublicItem } from '@/lib/seating'
import { tableCode } from '@/lib/seating'
import { ITEM_CATALOG, type ItemCategory } from '@/lib/seatingItems'
import { chairSlots, chairRadius, hasSeatNumbers, CHAIRS_PLAIN_MAX } from '@/lib/seatingChairs'

type AnyItem = LayoutItem | SeatPublicItem

/** สถานะเก้าอี้ที่เน้น: mine = ที่นั่งของแขก (แดง) · picked = กำลังเลือก · taken = กลุ่มอื่นนั่ง · dup = เลขซ้ำ · start = จุดเริ่มเลข */
export type ChairTone = 'mine' | 'picked' | 'taken' | 'dup' | 'start'
export interface ChairMark { tone: ChairTone; label?: string }

export interface ItemShapeProps {
  item: AnyItem
  /** สถานะความเต็มของโต๊ะ (สีพื้นโต๊ะ) */
  state?: SeatFillState | null
  /** จำนวนคน/ที่นั่ง — แสดงข้อความ "8/10" ใต้รหัสโต๊ะ */
  fill?: { fill: number; seats: number } | null
  /** วงเน้นหนา (โต๊ะของแขก / จุดหมายตาที่เลือก) */
  highlight?: boolean
  /** จางลง 45% (โต๊ะอื่นตอนเน้นโต๊ะเดียว) */
  dim?: boolean
  showLabel?: boolean
  /**
   * ชื่อโซน/วัตถุ (ที่ไม่ใช่โต๊ะ) บนผัง — false = ไม่วาดชื่อ เหลือไอคอน + ชื่อขึ้นตอนชี้เมาส์ (title)
   * (บอสสั่ง 06/12/2569 ตัวแก้ผังรกตา — ดูชื่อที่แผงขวาตอนคลิกแทน) ; รหัสโต๊ะและป้ายข้อความ (label) ยังแสดงเสมอ
   */
  objectLabels?: boolean
  /** พิกเซลบนจอต่อ 1 เมตร (ใช้ซ่อนตัวอักษร/เก้าอี้ที่เล็กเกินมองเห็น) — ค่าเริ่มต้น 20 */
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
}

// สีพื้น/เส้นตามหมวด (ตัวแปรของร้าน หรือสีตามความหมายแบบเดียวกับ tailwind.config.ts)
const C = {
  ink: 'rgb(var(--c-ink))',
  white: '#FFFFFF',
  b50: 'rgb(var(--c-brand-50))',
  b100: 'rgb(var(--c-brand-100))',
  b200: 'rgb(var(--c-brand-200))',
  b500: 'rgb(var(--c-brand-500))',
  b600: 'rgb(var(--c-brand-600))',
  b700: 'rgb(var(--c-brand-700))',
  g50: 'rgb(var(--c-gray-50))',
  g100: 'rgb(var(--c-gray-100))',
  g150: 'rgb(var(--c-gray-150))',
  g400: 'rgb(var(--c-gray-400))',
  g500: 'rgb(var(--c-gray-500))',
  g700: 'rgb(var(--c-gray-700))',
} as const

const STATE_STYLE: Record<SeatFillState, { fill: string; text: string }> = {
  free: { fill: '#EFF8F2', text: '#2A7D50' }, // green-50 / green-600
  near: { fill: '#FFF7EA', text: '#874F0F' }, // amber-50 / amber-700
  full: { fill: C.b100, text: C.b700 },
  over: { fill: '#FFF1F1', text: '#BF2B2B' }, // red-50 / red-600
}

const CAT_STYLE: Record<ItemCategory, { fill: string; stroke: string; glyph: string }> = {
  tables: { fill: C.white, stroke: C.b600, glyph: C.b600 },
  ceremony: { fill: C.b50, stroke: C.b500, glyph: C.b700 },
  av: { fill: C.g100, stroke: C.g500, glyph: C.g700 },
  food: { fill: '#FFF7EA', stroke: '#C97F1C', glyph: '#874F0F' },
  desk: { fill: C.b50, stroke: C.b600, glyph: C.b700 },
  facility: { fill: C.g50, stroke: C.g400, glyph: C.g700 },
  structure: { fill: C.g150, stroke: C.g400, glyph: C.g700 },
  other: { fill: 'none', stroke: C.g400, glyph: C.g700 },
}

function typeStyle(type: string): { fill: string; stroke: string; glyph: string; opacity?: number } {
  switch (type) {
    case 'entrance':
    case 'exit':
    case 'emergency-exit':
      return { fill: '#EFF8F2', stroke: '#2A7D50', glyph: '#216641' }
    case 'water':
      return { fill: '#E4F0F7', stroke: '#5D93B5', glyph: '#356C8E' }
    case 'tree':
    case 'plant':
    case 'playground':
      return { fill: '#DCF1E3', stroke: '#3A9662', glyph: '#216641' }
    case 'wall':
      return { fill: C.g700, stroke: C.g700, glyph: C.white }
    case 'pillar':
      return { fill: C.g500, stroke: C.g700, glyph: C.white }
    case 'stage':
    case 'dance-floor':
      return { fill: C.b200, stroke: C.b600, glyph: C.b700 }
    default: {
      const def = ITEM_CATALOG[type as keyof typeof ITEM_CATALOG]
      return CAT_STYLE[def?.category ?? 'facility']
    }
  }
}

const NO_GLYPH = new Set(['table', 'zone', 'label', 'wall', 'pillar', 'door', 'building'])

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n))
}
function r3(n: number): number {
  return Math.round(n * 1000) / 1000
}

/** หมุนเวกเตอร์ (dx,dy) กลับ deg องศา — ใช้วางตัวอักษร "ด้านบนในมุมมอง" ในพิกัดของชิ้น */
function unrotate(dx: number, dy: number, deg: number): { x: number; y: number } {
  const r = (-deg * Math.PI) / 180
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  return { x: r3(dx * cos - dy * sin), y: r3(dx * sin + dy * cos) }
}

/** ตัดข้อความให้พอดีความกว้าง (ประมาณ 0.55 em ต่อตัวอักษร) */
function fitText(s: string, widthM: number, fs: number): string {
  const max = Math.max(2, Math.floor((widthM * 0.94) / (fs * 0.55)))
  const chars = Array.from(s)
  return chars.length <= max ? s : `${chars.slice(0, max - 1).join('')}…`
}

// สีเก้าอี้ตามสถานะ — แดงเดียวกับกรอบโต๊ะแขก (GUEST_TABLE_RED ใน LayoutSvg ; import ข้ามไฟล์ไม่ได้)
const CHAIR_RED = '#DC2626'
const CHAIR_TONE: Record<ChairTone | 'plain', { fill: string; stroke: string; text: string; sw: number }> = {
  plain: { fill: C.b200, stroke: C.b600, text: C.ink, sw: 0.75 },
  mine: { fill: CHAIR_RED, stroke: '#991B1B', text: '#FFFFFF', sw: 1.5 },
  picked: { fill: C.b600, stroke: C.b700, text: '#FFFFFF', sw: 1.5 },
  taken: { fill: C.g150, stroke: C.g500, text: C.ink, sw: 0.75 },
  dup: { fill: '#FFF1F1', stroke: '#BF2B2B', text: '#BF2B2B', sw: 2.5 },
  start: { fill: C.b100, stroke: C.b700, text: C.b700, sw: 2.5 },
}

function ItemShapeImpl({
  item, state = null, fill = null, highlight = false, dim = false, showLabel = true, objectLabels = true, detail = 20, sizePx, lite = false,
  viewRot = 0, chairMarks = null, seatNumbers = true,
}: ItemShapeProps) {
  const px = sizePx ?? detail
  const isTable = item.type === 'table'
  const hw = item.w / 2
  const hh = item.h / 2
  const rot = item.rot || 0
  const total = (((rot + viewRot) % 360) + 360) % 360
  // ความกว้าง/สูงของชิ้น "ตามแนวจอ" (หมุน ~90/270 = สลับกัน)
  const sideways = (total > 45 && total < 135) || (total > 225 && total < 315)
  const viewW = sideways ? item.h : item.w
  const viewH = sideways ? item.w : item.h
  const textRot = r3(-total)
  const minSide = Math.min(item.w, item.h)

  const st = isTable ? { fill: state ? STATE_STYLE[state].fill : C.white, stroke: C.b600, glyph: C.b600 } : typeStyle(item.type)
  const strokeW = isTable && (item.role === 'head' || item.role === 'vip') ? 2 : 1.25
  const color = 'color' in item && typeof item.color === 'string' ? item.color : null

  let body: JSX.Element | null = null
  if (isTable && (item.shape === 'round' || !item.shape)) {
    body = <ellipse rx={hw} ry={hh} style={{ fill: st.fill, stroke: st.stroke }} strokeWidth={strokeW} vectorEffect="non-scaling-stroke" />
  } else if (item.type === 'zone') {
    const zc = color ?? C.b500
    body = (
      <rect x={-hw} y={-hh} width={item.w} height={item.h} rx={0.3}
        style={{ fill: zc, fillOpacity: 0.1, stroke: zc }} strokeWidth={1.25} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
    )
  } else if (item.type === 'label') {
    body = null
  } else {
    const rx = item.type === 'water' ? Math.min(hw, hh) * 0.6 : isTable ? 0.12 : Math.min(0.15, minSide / 4)
    const fillColor = color && !isTable ? color : st.fill
    body = (
      <rect x={-hw} y={-hh} width={item.w} height={item.h} rx={rx}
        style={{ fill: fillColor, stroke: st.stroke, fillOpacity: color && !isTable ? 0.25 : undefined }}
        strokeWidth={strokeW} vectorEffect="non-scaling-stroke" />
    )
  }

  // เก้าอี้ (โต๊ะเปิดเลขที่นั่ง = ถึง 60 ที่ ; ไม่เปิด = ≤ 24 แบบเดิม) — เล็กเกินมองเห็น = วาดเฉพาะเก้าอี้ที่เน้น
  const numbered = isTable && hasSeatNumbers(item as LayoutItem)
  const labels = numbered ? (item as LayoutItem).seatno?.labels ?? null : null
  const drawChairs = !lite && isTable && (numbered || !!chairMarks || (item.seats ?? 0) <= CHAIRS_PLAIN_MAX)
  const chairR0 = drawChairs ? chairRadius(item) : 0
  const allChairs = chairR0 * 2 * detail >= 6
  const chairR = allChairs ? chairR0 : Math.max(chairR0, 2.5 / Math.max(px, 0.1))
  const chairDots = drawChairs ? chairSlots(item).filter(p => allChairs || !!chairMarks?.[p.key]) : []
  const chairFs = chairR * 1.15

  // วงเน้น 0.25 ม. (บางสุด 3px บนจอ) ห่างจากขอบ 0.35 ม.
  const ringW = Math.max(0.25, 3 / Math.max(px, 0.1))
  const ringPad = 0.35 + ringW / 2
  const ring = highlight
    ? isTable && (item.shape === 'round' || !item.shape)
      ? <ellipse rx={hw + ringPad} ry={hh + ringPad} style={{ fill: 'none', stroke: C.b600 }} strokeWidth={ringW} />
      : <rect x={-hw - ringPad} y={-hh - ringPad} width={item.w + ringPad * 2} height={item.h + ringPad * 2} rx={0.3}
          style={{ fill: 'none', stroke: C.b600 }} strokeWidth={ringW} />
    : null

  // ตัวอักษร
  const texts: JSX.Element[] = []
  const halo = { paintOrder: 'stroke' as const, stroke: '#FFFFFF', strokeLinejoin: 'round' as const }
  let glyphEl: JSX.Element | null = null
  if (isTable) {
    const code = 'code' in item && item.code ? item.code : tableCode(item as LayoutItem)
    const fs = clamp(minSide * 0.36, 0.3, 0.95)
    if (!lite && showLabel && code && fs * detail >= 6) {
      const hasFill = !!fill && fs * 0.72 * detail >= 6
      const dy = hasFill ? -fs * 0.15 : fs * 0.35
      const p = unrotate(0, dy, total)
      texts.push(
        <text key="code" x={p.x} y={p.y} transform={textRot ? `rotate(${textRot} ${p.x} ${p.y})` : undefined}
          textAnchor="middle" fontSize={fs} fontWeight={700} style={{ fill: C.ink }}>
          {fitText(code, viewW, fs)}
        </text>,
      )
      if (hasFill && fill) {
        const fs2 = fs * 0.72
        const q = unrotate(0, fs * 0.15 + fs2 * 0.95, total)
        texts.push(
          <text key="fill" x={q.x} y={q.y} transform={textRot ? `rotate(${textRot} ${q.x} ${q.y})` : undefined}
            textAnchor="middle" fontSize={fs2} fontWeight={600} style={{ fill: state ? STATE_STYLE[state].text : C.g700 }}>
            {`${fill.fill}/${fill.seats}`}
          </text>,
        )
      }
    }
  } else {
    const def = ITEM_CATALOG[item.type as keyof typeof ITEM_CATALOG]
    // ป้ายในผังเป็นภาษาไทยเท่านั้น (label_en ยังเก็บในผังเดิมได้ แต่ไม่แสดง)
    const label = (item.label ?? '').trim()
    const big = item.type === 'zone' || item.type === 'building'
    const fs = big ? clamp(minSide * 0.12, 0.5, 1.6) : clamp(minSide * 0.42, 0.3, 1.0)
    const showText = !lite && showLabel && (objectLabels || item.type === 'label') && !!label && fs * detail >= 6
    const gs = clamp(minSide * 0.62, 0.3, 2.2)
    const showGlyph = !lite && !!def && !NO_GLYPH.has(item.type) && gs * detail >= 10
    const stacked = showText && showGlyph && viewH >= gs + fs * 1.4 && !big
    if (showGlyph && (!showText || stacked)) {
      const gy = stacked ? -fs * 0.6 : 0
      const c = unrotate(0, gy, total)
      const s = r3(gs / 24)
      glyphEl = (
        <g transform={`translate(${c.x} ${c.y}) rotate(${textRot}) scale(${s}) translate(-12 -12)`} aria-hidden="true">
          <path d={def.glyph} style={{ fill: 'none', stroke: st.glyph }} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )
    }
    if (showText) {
      // โซน/อาคาร: ชื่อชิดขอบบน (ตามแนวจอ) ไม่ทับโต๊ะกลางโซน ; ของอื่น: กลางชิ้น (หรือใต้ไอคอน)
      const dy = big ? -viewH / 2 + fs * 1.2 : stacked ? gs / 2 + fs * 0.35 : fs * 0.35
      const p = unrotate(0, dy, total)
      texts.push(
        <text key="label" x={p.x} y={p.y} transform={textRot ? `rotate(${textRot} ${p.x} ${p.y})` : undefined}
          textAnchor="middle" fontSize={fs} fontWeight={big ? 700 : 600}
          style={{ fill: item.type === 'wall' || item.type === 'pillar' ? C.ink : C.ink, ...halo }} strokeWidth={fs * 0.22}>
          {fitText(label, big ? viewW : Math.max(viewW, 1.5), fs)}
        </text>,
      )
    }
  }

  return (
    <g
      data-item-id={item.id}
      data-table-id={isTable ? item.id : undefined}
      transform={`translate(${item.x} ${item.y})${rot ? ` rotate(${rot})` : ''}`}
      style={dim ? { opacity: 0.45 } : undefined}
    >
      {!objectLabels && !isTable && item.type !== 'label' && (item.label ?? '').trim() && <title>{(item.label ?? '').trim()}</title>}
      {chairDots.map(p => {
        const mark = chairMarks?.[p.key]
        const tone = CHAIR_TONE[mark?.tone ?? 'plain']
        const label = mark?.label ?? (seatNumbers && labels ? labels[p.key] : undefined)
        const showNo = !!label && chairFs * detail >= 7
        return (
          <g key={p.key} data-chair-key={p.key}>
            <circle cx={p.x} cy={p.y} r={chairR} style={{ fill: tone.fill, stroke: tone.stroke }} strokeWidth={tone.sw} vectorEffect="non-scaling-stroke" />
            {showNo && label && (
              <text x={p.x} y={r3(p.y + chairFs * 0.36)} transform={textRot ? `rotate(${textRot} ${p.x} ${p.y})` : undefined}
                textAnchor="middle" fontSize={chairFs} fontWeight={700} style={{ fill: tone.text }}>
                {fitText(label, chairR * 2.2, chairFs)}
              </text>
            )}
          </g>
        )
      })}
      {body}
      {ring}
      {glyphEl}
      {texts}
    </g>
  )
}

const ItemShape = memo(ItemShapeImpl)
export default ItemShape
