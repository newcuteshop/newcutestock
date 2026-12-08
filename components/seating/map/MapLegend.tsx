'use client'
// ===== ร้านผังงานแต่ง: คำอธิบายสีของผัง (แบบ "2 มิติ สีสันชัด" — บอสเลือก 07/12/2569) =====
// - เฉพาะหมวดที่มีในผังนั้น (lib/seatingTheme.ts legendGroups) ; ตัวอย่างสีวาดด้วย ItemShape ชุดเดียวกับผัง (สี/ลวดลายตรงกันเสมอ)
// - layout 'responsive' (หน้าแขก): มือถือ = แถบย่อแถวเดียว + ปุ่มดูทั้งหมด ; จอ ≥ 768px = คำอธิบายเต็ม
//   'full' = เต็มเสมอ ; 'strip' = แถบย่ออย่างเดียว (หน้าจัดที่นั่ง: สีสถานะความเต็ม)
// - ใช้บนหน้าแขกได้: ภาษาไทยเท่านั้น ไม่มี lucide-react ไม่มีน้ำหนักฟอนต์ 500–700 (ใช้ 400/800)
// - memo + ชิ้นตัวอย่างเป็นค่าคงที่ระดับไฟล์: แผนที่แขกวาดใหม่ทุกเฟรมระหว่างเลื่อน/ถ่างนิ้ว — คำอธิบายสีไม่ต้องวาดตาม
// - รูปตัวอย่างไม่รับการแตะ/ปล่อยลาก (pointer-events: none) — data-table-id ของ ItemShape ในรูปตัวอย่างไม่ใช่เป้าวางแขกของหน้าจัดที่นั่ง
import { memo, useId, useMemo, useState } from 'react'
import type { LayoutItem, SeatPublicItem } from '@/lib/seating'
import {
  STATE_STYLE, SURFACE_KEYS, legendGroups, legendStrip, mapTheme,
  type AccentKey, type LegendInput, type LegendKey, type LegendRow, type MapVariant,
} from '@/lib/seatingTheme'
import ItemShape from './ItemShape'
import { MapPatterns } from './LayoutSvg'
import { mapPlan } from './mapPlan'

type AnyItem = LayoutItem | SeatPublicItem

export interface MapLegendProps {
  items: readonly AnyItem[]
  /** guest = หน้าแขก (โต๊ะรวมแถวเดียว ไม่มีครัว) · staff = หลังร้าน (สีเก้าอี้แยกโซน) · state = สีสถานะความเต็มของโต๊ะ */
  mode: 'guest' | 'staff' | 'state'
  /** มีโต๊ะของแขก (แถว "โต๊ะของคุณ") */
  mine?: boolean
  /** ข้อความแถวโต๊ะที่เน้น (เช่น สแกน QR โต๊ะ = "โต๊ะ A1 (กรอบแดง)") — ไม่ส่ง = "โต๊ะของคุณ (กรอบแดง)" */
  mineText?: string
  layout?: 'responsive' | 'full' | 'strip'
  variant?: MapVariant
  /** วางในแผงแคบ (แผงขวาของตัวแก้ผัง ~250px) = คอลัมน์เดียวเสมอ (ค่าเริ่มต้น: จอ ≥ 420px = 2 คอลัมน์) */
  narrow?: boolean
  className?: string
}

const VB = '-2.3 -1.6 4.6 3.2'
const NS = 'non-scaling-stroke'
const BG = '#E7E0D0'
const NO_POINTER = { background: BG, pointerEvents: 'none' } as const

function tableItem(id: string, letter: AccentKey | 'head', o: { x?: number; w?: number; h?: number; seats?: number } = {}): LayoutItem {
  return {
    id, type: 'table', x: o.x ?? 0, y: 0, w: o.w ?? 2.4, h: o.h ?? 1.0, rot: 0, shape: 'rect', seats: o.seats ?? 8,
    role: letter === 'head' ? 'head' : 'guest', prefix: letter === 'head' || letter === 'none' ? '' : letter, num: 1,
  }
}
const item = (id: string, type: LayoutItem['type'], w: number, h: number, x = 0, y = 0): LayoutItem => ({ id, type, x, y, w, h, rot: 0 })

// ชิ้นตัวอย่าง (ก้อนเดิมทุกครั้ง — ItemShape ที่ memo ไว้ไม่วาดใหม่)
const LETTERS: readonly AccentKey[] = ['A', 'B', 'C', 'D', 'E', 'F', 'none', 'head']
const S_ITEMS = {
  building: item('lg-b', 'building', 4.6, 3.2),
  tree: item('lg-t', 'tree', 2.1, 2.1, -0.9, -0.05),
  hedge: item('lg-h', 'plant', 0.75, 3, 1.35, 0),
  mine: tableItem('lg-m', 'A', { w: 2.2, h: 0.9 }),
  head: tableItem('lg-hd', 'head', { seats: 2 }),
  stage: item('lg-s', 'stage', 4.2, 2.6),
  buffet: item('lg-f', 'buffet', 4.2, 1.6),
  desk: item('lg-d', 'registration', 4.2, 1.6),
  restroom: item('lg-r', 'restroom', 4.2, 2.6),
  kitchen: item('lg-k', 'kitchen', 4.4, 3),
} as const
/** โต๊ะเดียวต่อสี (แถวสีโซน / แถบย่อ) */
const ZONE_TABLE = Object.fromEntries(LETTERS.map(l => [l, tableItem(`lg-${l}`, l)])) as Record<AccentKey, LayoutItem>
/** โต๊ะเล็กสูงสุด 3 ตัวเรียงกัน (แถว "โต๊ะ" ในคำอธิบายเต็ม) — ตามตำแหน่ง 0..2 จากจำนวน 1..3 */
const TRIO = new Map<string, LayoutItem>()
function trioTable(l: AccentKey, i: number, n: number): LayoutItem {
  const k = `${l}|${i}|${n}`
  let v = TRIO.get(k)
  if (!v) { v = tableItem(`lg-z${l}`, l, { x: (i - (n - 1) / 2) * 1.5, w: 1.0, h: 0.7, seats: 4 }); TRIO.set(k, v) }
  return v
}
const STATE_TABLE = Object.fromEntries((['free', 'near', 'full', 'over'] as const).map(st => [st, tableItem(`lg-${st}`, 'none')])) as Record<string, LayoutItem>

/** รูปตัวอย่างของแถวคำอธิบาย (หน่วยเมตร กรอบ 4.6 × 3.2) */
function Sample({ k, pid, variant, letters, small }: { k: LegendKey; pid: string; variant: MapVariant; letters: readonly AccentKey[]; small?: boolean }) {
  const T = mapTheme(variant)
  const common = { detail: 30, showLabel: false, objectLabels: false, variant, pid }
  if ((SURFACE_KEYS as readonly string[]).includes(k)) {
    const S = T.surface[k as keyof typeof T.surface]
    return <rect x={-2.3} y={-1.6} width={4.6} height={3.2} style={{ fill: `url(#${pid}-${k})`, stroke: S.edge }} strokeWidth={1.5} vectorEffect={NS} />
  }
  switch (k) {
    case 'building':
      return <ItemShape item={S_ITEMS.building} {...common} />
    case 'water':
      return <rect x={-2.3} y={-1.6} width={4.6} height={3.2} rx={1.2} style={{ fill: `url(#${pid}-water)`, stroke: T.water.edge }} strokeWidth={1.5} vectorEffect={NS} />
    case 'green':
      return (
        <>
          <ItemShape item={S_ITEMS.tree} {...common} />
          <ItemShape item={S_ITEMS.hedge} {...common} />
        </>
      )
    case 'mine': {
      const fr = { x: -1.75, y: -1.25, w: 3.5, h: 2.5 }
      return (
        <>
          <ItemShape item={S_ITEMS.mine} accent="A" mine {...common} />
          <rect x={fr.x} y={fr.y} width={fr.w} height={fr.h} rx={0.25} style={{ fill: 'none', stroke: '#FFFFFF' }} strokeWidth={5} vectorEffect={NS} />
          <rect x={fr.x} y={fr.y} width={fr.w} height={fr.h} rx={0.25} style={{ fill: 'none', stroke: '#DC2626' }} strokeWidth={3} vectorEffect={NS} />
        </>
      )
    }
    case 'tables': {
      const ls = letters.length ? letters.slice(0, 3) : (['none'] as AccentKey[])
      // แถบย่อ (24×17px): โต๊ะเดียวขนาดใหญ่ — สามตัวเล็กเกินจนดูไม่ออก
      if (small) return <ItemShape item={ZONE_TABLE[ls[0]]} accent={ls[0]} {...common} />
      const n = ls.length
      return (
        <>
          {ls.map((l, i) => <ItemShape key={l} item={trioTable(l, i, n)} accent={l} {...common} />)}
        </>
      )
    }
    case 'head':
      return <ItemShape item={S_ITEMS.head} accent="head" {...common} />
    case 'ceremony':
      return <ItemShape item={S_ITEMS.stage} {...common} />
    case 'food':
      return <ItemShape item={S_ITEMS.buffet} {...common} />
    case 'desk':
      return <ItemShape item={S_ITEMS.desk} {...common} />
    case 'facility':
      return <ItemShape item={S_ITEMS.restroom} {...common} />
    case 'backroom':
      return <ItemShape item={S_ITEMS.kitchen} {...common} />
    case 'entrance': {
      const s = 0.9
      const y = 1.25
      return (
        <g>
          <path d={`M0 ${y}c${-s * 0.55} ${-s * 0.75} ${-s * 0.6} ${-s * 1.05} ${-s * 0.6} ${-s * 1.3}a${s * 0.6} ${s * 0.6} 0 0 1 ${s * 1.2} 0c0 ${s * 0.25} ${-s * 0.05} ${s * 0.55} ${-s * 0.6} ${s * 1.3}z`}
            style={{ fill: T.entrance.pin, stroke: '#FFFFFF' }} strokeWidth={1.5} vectorEffect={NS} />
          <circle cx={0} cy={y - s * 1.3} r={s * 0.22} style={{ fill: '#FFFFFF' }} />
        </g>
      )
    }
    default: {
      if (k.startsWith('zone-')) {
        const l = k.slice(5) as AccentKey
        return <ItemShape item={ZONE_TABLE[l]} accent={l} {...common} />
      }
      if (k.startsWith('state-')) {
        const st = k.slice(6) as keyof typeof STATE_STYLE
        return <ItemShape item={STATE_TABLE[st]} state={st} {...common} />
      }
      return null
    }
  }
}

function Swatch({ k, pid, variant, letters, small }: { k: LegendKey; pid: string; variant: MapVariant; letters: readonly AccentKey[]; small?: boolean }) {
  return (
    <svg viewBox={VB} aria-hidden="true" className={small ? 'h-[17px] w-6 shrink-0 rounded' : 'h-8 w-[46px] shrink-0 rounded-md'} style={NO_POINTER}>
      <Sample k={k} pid={pid} variant={variant} letters={letters} small={small} />
    </svg>
  )
}

function MapLegend({ items, mode, mine = false, mineText, layout = 'full', variant = 'screen', narrow = false, className }: MapLegendProps) {
  const pid = `lg${useId().replace(/[^A-Za-z0-9_-]/g, '')}`
  const [open, setOpen] = useState(false)
  const plan = mapPlan(items)
  const input = useMemo<LegendInput>(
    () => ({ kinds: plan.kinds, surfaces: plan.legendSurfaces, letters: plan.letters, hasHead: plan.hasHead, types: plan.types, letterNames: plan.letterNames }),
    [plan],
  )
  const groups = useMemo(() => {
    const gs = legendGroups(input, mode, { mine })
    return mineText ? gs.map(g => ({ ...g, rows: g.rows.map(r => (r.key === 'mine' ? { ...r, th: mineText } : r)) })) : gs
  }, [input, mode, mine, mineText])
  const strip: LegendRow[] = useMemo(
    () => (mode === 'state' ? (groups.find(g => g.title === 'โต๊ะ')?.rows ?? []) : legendStrip(input)),
    [mode, groups, input],
  )
  const letters = useMemo(() => (['A', 'B', 'C', 'D', 'E', 'F'] as AccentKey[]).filter(l => plan.letters.has(l)), [plan])
  const patKeys = useMemo(() => [...Array.from(plan.legendSurfaces), ...(groups.some(g => g.rows.some(r => r.key === 'water')) ? ['water'] : [])].sort().join(','), [plan, groups])
  if (!groups.length) return null

  const stripEl = strip.length > 0 && (
    // หน้าแขก (มือถือ): แถวเดียวเสมอ — เรียงตามความสำคัญ อาคาร · ต้นไม้ · โต๊ะ · เวที · อาหาร · ห้องน้ำ ; จอแคบใส่ไม่พอ = ตัวท้ายตกไปแถวสองซึ่งถูกซ่อน
    //   (สูง 1 แถว + overflow hidden — ไม่ต้องวัดด้วยสคริปต์ ; ครบทุกแถวกด "ดูคำอธิบายสีทั้งหมด" ใต้แถบ) ; โปรแกรมอ่านหน้าจอยังอ่านครบ
    // สีสถานะ (4 อย่าง หน้าจัดที่นั่ง) = เรียงต่อกันชิดซ้าย ตกบรรทัดได้
    <div className="rounded-xl border border-gray-200 bg-white px-3 py-1.5">
      <ul className={mode === 'state'
        ? 'flex flex-wrap items-center gap-x-4 gap-y-1 text-xs'
        : 'flex h-[1.75em] flex-wrap items-center justify-between gap-x-3 gap-y-6 overflow-hidden text-xs'}
        aria-label="คำอธิบายสีแบบย่อ">
        {strip.map(r => (
          <li key={r.key} className="inline-flex items-center gap-1 whitespace-nowrap text-gray-700">
            <Swatch k={r.key} pid={pid} variant={variant} letters={letters} small />
            {r.th}
          </li>
        ))}
      </ul>
    </div>
  )

  const full = (
    <section className="rounded-xl border border-gray-200 bg-white p-3" aria-label="คำอธิบายสี">
      <h3 className="text-sm font-extrabold text-gray-900">คำอธิบายสี</h3>
      {groups.map(g => (
        <div key={g.title} className="mt-2">
          <p className="text-xs font-extrabold text-gray-500">{g.title}</p>
          <ul className={`mt-1 grid grid-cols-1 gap-x-3 gap-y-1${narrow ? '' : ' [@media(min-width:420px)]:grid-cols-2'}`}>
            {g.rows.map(r => (
              <li key={r.key} className="flex min-h-[32px] items-center gap-2 text-[13px] leading-snug text-gray-800">
                <Swatch k={r.key} pid={pid} variant={variant} letters={letters} />
                <span>{r.th}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )

  return (
    <div className={className}>
      {/* ลวดลายพื้นผิวของรูปตัวอย่าง (svg ขนาด 0 — ไม่ใช้ display:none ไม่งั้นลวดลายไม่ขึ้นบางเบราว์เซอร์) */}
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute', overflow: 'hidden', pointerEvents: 'none' }}>
        <MapPatterns pid={pid} keys={patKeys} variant={variant} />
      </svg>
      {layout === 'strip' && stripEl}
      {layout === 'full' && full}
      {layout === 'responsive' && (
        <>
          <div className="[@media(min-width:768px)]:hidden">
            {stripEl}
            <button type="button" className="mt-1 min-h-[44px] w-full rounded-xl text-sm text-gray-700 underline underline-offset-2"
              aria-expanded={open} onClick={() => setOpen(v => !v)}>
              {open ? 'ซ่อนคำอธิบายสี' : 'ดูคำอธิบายสีทั้งหมด'}
            </button>
          </div>
          <div className={open ? 'mt-1' : 'hidden [@media(min-width:768px)]:block'}>{full}</div>
        </>
      )}
    </div>
  )
}

export default memo(MapLegend)
