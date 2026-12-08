// ===== ร้านผังงานแต่ง: แผนการวาดผังแบบ "2 มิติ สีสันชัด" (บอสเลือก 07/12/2569) — คำนวณล้วน ไม่มี React =====
// - mapPlan(items): ชนิดการวาด/ชั้น/พื้นผิวโซน/สีเก้าอี้ของโต๊ะ/โซนในอาคาร — จำไว้ต่อก้อน items (เลื่อน/ซูมไม่คิดใหม่)
// - ชิปโต๊ะ (ซูมไกล): กล่องโต๊ะ+เก้าอี้ ขยายด้านกว้างให้รหัส 9px พอดีถ้าไม่ชนโต๊ะข้างๆ (chipGrowSet — คิดใหม่เมื่อ detail เปลี่ยน)
// - ไอคอน+ชื่อของในตัวชิ้น (annotLayout) และจัดวางป้ายชื่อโซน/อาคาร/บ่อน้ำ/ป้ายแปะข้างชิ้น (placeMapLabels) ไม่ทับโต๊ะ/ของ/ป้ายอื่น
//   ตัวอักษรไทยไม่หมุนตะแคง ไม่เล็กกว่า 10px บนจอ (เล็กกว่านั้นไม่วาด) ; รหัสโต๊ะไม่เล็กกว่า 9px
// ItemShape และ LayoutSvg ใช้ฟังก์ชันชุดเดียวกัน → สิ่งที่วาดในตัวชิ้นกับป้ายที่จัดวางตรงกันเสมอ
import type { LayoutItem, SeatPublicItem } from '@/lib/seating'
import { tableCode } from '@/lib/seating'
import { itemBBox, pointInItem, rotatePoint, viewBBox, type BBox, type ViewTransform } from '@/lib/seatingGeo'
import { chairRadius, chairSlots, hasSeatNumbers, CHAIRS_PLAIN_MAX } from '@/lib/seatingChairs'
import { ITEM_CATALOG } from '@/lib/seatingItems'
import {
  LAYER, codePrefix, isHedge, mapKind, shortLabel, tableAccent, textWidth, codeWidth, zoneLetter, zoneSurface, TABLE_CODE_RE,
  type AccentKey, type CatKey, type MapKind, type MapLayer, type MapVariant, type SurfaceKey,
} from '@/lib/seatingTheme'

export type PlanItem = LayoutItem | SeatPublicItem

/**
 * ลวดลายพื้นผิว (จุดกรวด เส้นพื้น ลายทางเดิน ขีดคันดิน เส้นช่องจอด ระลอกน้ำ จุดหญ้า):
 * - ตั้งแต่ PATTERN_FINE_PX (9 px/ม.) และใบพิมพ์ = ลายละเอียดตามแบบ
 * - PATTERN_MIN_PX–9 px/ม. (ดูทั้งผังบนมือถือ ~5–6, จอคอม ~8.7) = "ลายหยาบ": เส้น/จุดหนาพอ ~1px บนจอ และห่างขึ้นเท่าตัว
 *   (แก้ 07/12/2569 จาก QA: เดิมต่ำกว่า 9 = สีพื้นเรียบ → ภาพรวมที่แขกเห็นแบนกว่าแบบที่บอสเลือก ; วัดแล้วลายไม่ทำให้ถ่างนิ้วช้า)
 * - ต่ำกว่า PATTERN_MIN_PX (รูปย่อ) = สีพื้นเรียบ ; สนามหญ้า (แถบสลับ 2 ม.) และฟลอร์เต้นรำ = มีลายเสมอ
 * detail คงที่ระหว่างถ่างนิ้ว → ลายไม่สลับกลางนิ้ว
 */
export const PATTERN_MIN_PX = 4
export const PATTERN_FINE_PX = 9
export function patternOn(key: string, detail: number, variant: MapVariant = 'screen'): boolean {
  return variant === 'print' || key === 'lawn' || key === 'dance' || detail >= PATTERN_MIN_PX
}
/** ขนาดลาย: 'fine' ละเอียด · 'coarse' หยาบ (เส้น/จุด ~1px ห่างขึ้น) · 'off' สีพื้น (สนามหญ้าเหลือแถบสลับ) */
export function patternGrade(detail: number, variant: MapVariant = 'screen'): 'fine' | 'coarse' | 'off' {
  if (variant === 'print' || detail >= PATTERN_FINE_PX) return 'fine'
  return detail >= PATTERN_MIN_PX ? 'coarse' : 'off'
}

/** ขนาดตัวอักษรบนจอ (px) — ป้ายไทยไม่ต่ำกว่า 10 ; รหัสโต๊ะไม่ต่ำกว่า 9 */
export const LABEL_PX = { zone: 18, building: 15, water: 18, object: 11, landmark: 12, objectIn: 15, min: 10, code: 9, codeMax: 26 } as const
/** โต๊ะที่ไม่วาดเก้าอี้: ต่ำกว่า 16 px/เมตร = ชิป */
export const CHIP_PX = 16

export function r3(n: number): number {
  return Math.round(n * 1000) / 1000
}
export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n))
}
export function grow(b: BBox, d: number): BBox {
  return { x: b.x - d, y: b.y - d, w: b.w + 2 * d, h: b.h + 2 * d }
}
export function hits(a: BBox, b: BBox): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}
function inside(a: BBox, b: BBox): boolean {
  return a.x >= b.x - 1e-6 && a.y >= b.y - 1e-6 && a.x + a.w <= b.x + b.w + 1e-6 && a.y + a.h <= b.y + b.h + 1e-6
}
function bboxOf(pts: readonly { x: number; y: number }[]): BBox {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of pts) {
    if (p.x < x0) x0 = p.x
    if (p.y < y0) y0 = p.y
    if (p.x > x1) x1 = p.x
    if (p.y > y1) y1 = p.y
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 }
}

/** องศารวม (ชิ้น + แผนที่) 0–359 และ "ตะแคง" (กว้าง/สูงบนจอสลับกัน) */
export function totalRot(rot: number | undefined, viewRot: number): { total: number; sideways: boolean } {
  const total = ((((rot || 0) + viewRot) % 360) + 360) % 360
  return { total, sideways: (total > 45 && total < 135) || (total > 225 && total < 315) }
}

// ---------------------------------------------------------------------------
// แผนการวาด (ต่อก้อน items)
// ---------------------------------------------------------------------------
export interface ItemPlan {
  kind: MapKind
  layer: MapLayer
  /** โซน: พื้นผิว ('plain' = โซนธรรมดาเส้นประ) */
  surface: SurfaceKey | 'plain' | null
  /** โซนที่อยู่ในอาคาร (พื้นใต้หลังคา วาดทับหลังคา) */
  indoor: boolean
  /** โต๊ะ: สีเก้าอี้/ขอบ */
  accent: AccentKey | null
  hedge: boolean
}

export interface BuildingEdge {
  id: string
  item: PlanItem
  /** แถบเงาชายคา (พิกัดผัง) ตรงที่พื้นในอาคารชนขอบอาคาร */
  bands: BBox[]
}

export interface MapPlan {
  byId: ReadonlyMap<string, ItemPlan>
  /** ของแต่ละชั้น (ตามลำดับเดิมในผัง) — LAYER.ground … LAYER.top */
  layers: readonly (readonly PlanItem[])[]
  buildings: readonly BuildingEdge[]
  kinds: ReadonlySet<MapKind>
  surfaces: ReadonlySet<SurfaceKey>
  /** พื้นผิวที่ขึ้นในคำอธิบายสี (ไม่นับพื้นของถนน) */
  legendSurfaces: ReadonlySet<SurfaceKey>
  letters: ReadonlySet<AccentKey>
  /** ชื่อโซนจริงต่อสีเก้าอี้ (อักษรนำหน้ารหัส / อักษร "โซน X") — คำอธิบายสีหลังร้าน */
  letterNames: ReadonlyMap<AccentKey, readonly string[]>
  /** ชนิดชิ้นที่มีในผัง */
  types: ReadonlySet<string>
  hasHead: boolean
  hasDance: boolean
}

const PLAN_CACHE = new WeakMap<object, MapPlan>()

function insideItem(a: PlanItem, b: PlanItem): boolean {
  return inside(itemBBox(a), grow(itemBBox(b), 0.1))
}

/** ชั้นการวาดของชิ้น */
export function layerOf(kind: MapKind, indoor: boolean): MapLayer {
  switch (kind) {
    case 'zone': return indoor ? LAYER.indoor : LAYER.ground
    case 'water': return LAYER.ground
    case 'building': return LAYER.roof
    case 'backroom': return LAYER.indoor
    case 'tree': case 'plant': return LAYER.green
    case 'table': case 'label': return LAYER.top
    default: return LAYER.fixture
  }
}

export function mapPlan(items: readonly PlanItem[]): MapPlan {
  const hit = PLAN_CACHE.get(items)
  if (hit) return hit
  const buildings = items.filter(i => i.type === 'building')
  const zones = items.filter(i => i.type === 'zone')
  const byId = new Map<string, ItemPlan>()
  const layers: PlanItem[][] = [[], [], [], [], [], []]
  const kinds = new Set<MapKind>()
  const surfaces = new Set<SurfaceKey>()
  const legendSurfaces = new Set<SurfaceKey>()
  const letters = new Set<AccentKey>()
  const names = new Map<AccentKey, Set<string>>()
  const types = new Set<string>()
  const zoneBuilding = new Map<string, string>()
  let hasHead = false
  let hasDance = false
  for (const it of items) {
    types.add(it.type)
    const kind = mapKind(it)
    let surface: SurfaceKey | 'plain' | null = null
    let indoor = false
    let accent: AccentKey | null = null
    if (kind === 'zone') {
      const inB = buildings.find(b => insideItem(it, b)) ?? null
      indoor = !!inB
      if (inB) zoneBuilding.set(it.id, inB.id)
      surface = zoneSurface({ label: it.label, color: it.color, type: it.type }, indoor)
      if (surface !== 'plain') {
        surfaces.add(surface)
        // ถนน (08/12/2569) ใช้สีพื้นแบบลานจอดรถ แต่ไม่ขึ้นคำอธิบายสี "ลานจอดรถ" (เข้าใจผิด)
        if (it.type !== 'road') legendSurfaces.add(surface)
      }
    } else if (kind === 'table') {
      if (it.role === 'head') hasHead = true
      let zl: string | null = null
      const code = tableCode(it as LayoutItem)
      if (!/^[A-Za-z]/.test(code.trim())) {
        // ไม่มีอักษรนำหน้า → อักษร "โซน X" ของโซนเล็กสุดที่โต๊ะตั้งอยู่
        let area = Infinity
        for (const z of zones) {
          if (!pointInItem(z, { x: it.x, y: it.y })) continue
          if (z.w * z.h < area) { area = z.w * z.h; zl = z.label ?? null }
        }
      }
      accent = tableAccent(it, code, zl)
      if (accent !== 'head' && accent !== 'none') {
        letters.add(accent)
        const nm = codePrefix(code) ?? zoneLetter(zl)
        if (nm) {
          const s = names.get(accent)
          if (s) s.add(nm)
          else names.set(accent, new Set([nm]))
        }
      }
    }
    if (it.type === 'dance-floor') hasDance = true
    const hedge = isHedge(it)
    kinds.add(kind)
    const layer = layerOf(kind, indoor)
    byId.set(it.id, { kind, layer, surface, indoor, accent, hedge })
    layers[layer].push(it)
  }
  // ขอบอาคาร + แถบเงาชายคา 0.5 ม. ตรงที่เปิดให้เห็นพื้นข้างใน (เฉพาะอาคารที่ตั้งฉาก — หมุนเอียงไม่มีแถบ)
  const edges: BuildingEdge[] = buildings.map(b => {
    const bands: BBox[] = []
    if ((b.rot || 0) % 90 === 0) {
      const bb = itemBBox(b)
      const e = 0.5
      const tol = 0.25
      for (const z of zones) {
        if (zoneBuilding.get(z.id) !== b.id) continue
        const zb = itemBBox(z)
        if (Math.abs(zb.y - bb.y) < tol) bands.push({ x: zb.x, y: zb.y, w: zb.w, h: e })
        if (Math.abs(zb.y + zb.h - bb.y - bb.h) < tol) bands.push({ x: zb.x, y: zb.y + zb.h - e, w: zb.w, h: e })
        if (Math.abs(zb.x - bb.x) < tol) bands.push({ x: zb.x, y: zb.y, w: e, h: zb.h })
        if (Math.abs(zb.x + zb.w - bb.x - bb.w) < tol) bands.push({ x: zb.x + zb.w - e, y: zb.y, w: e, h: zb.h })
      }
    }
    return { id: b.id, item: b, bands }
  })
  const letterNames = new Map<AccentKey, readonly string[]>()
  names.forEach((s, k) => letterNames.set(k, Array.from(s).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0))))
  const plan: MapPlan = { byId, layers, buildings: edges, kinds, surfaces, legendSurfaces, letters, letterNames, types, hasHead, hasDance }
  PLAN_CACHE.set(items, plan)
  return plan
}

// ---------------------------------------------------------------------------
// โต๊ะ: กล่องโต๊ะ+เก้าอี้ / ชิป
// ---------------------------------------------------------------------------
/** โต๊ะนี้วาดเก้าอี้ทีละตัวไหม (ไม่นับเก้าอี้ที่เน้น) */
export function drawsChairs(t: PlanItem): boolean {
  const n = Math.floor(t.seats ?? 0)
  return t.type === 'table' && n > 0 && (hasSeatNumbers(t as LayoutItem) || n <= CHAIRS_PLAIN_MAX)
}

/** โต๊ะเป็น "ชิป" ที่ detail นี้ไหม (เก้าอี้เล็กกว่า 6px บนจอ / โต๊ะไม่มีเก้าอี้ต่ำกว่า 16 px/ม.) */
export function isChip(t: PlanItem, detail: number): boolean {
  if (t.type !== 'table') return false
  return drawsChairs(t) ? chairRadius(t) * 2 * detail < 6 : detail < CHIP_PX
}

const SEATBOX_CACHE = new WeakMap<object, BBox>()
/** กล่องโต๊ะ + เก้าอี้ (พิกัดของชิ้น ก่อนหมุน) */
export function seatBox(t: PlanItem): BBox {
  const hit = SEATBOX_CACHE.get(t)
  if (hit) return hit
  const pts = [{ x: -t.w / 2, y: -t.h / 2 }, { x: t.w / 2, y: t.h / 2 }]
  if (drawsChairs(t)) {
    const r = chairRadius(t)
    for (const p of chairSlots(t)) pts.push({ x: p.x - r, y: p.y - r }, { x: p.x + r, y: p.y + r })
  }
  const b = bboxOf(pts)
  SEATBOX_CACHE.set(t, b)
  return b
}

/** กล่องในพิกัดของชิ้น → กล่องในมุมมอง */
export function localToView(it: PlanItem, lb: BBox, view: ViewTransform): BBox {
  const c = { x: it.x, y: it.y }
  const corners = [
    { x: lb.x, y: lb.y }, { x: lb.x + lb.w, y: lb.y }, { x: lb.x + lb.w, y: lb.y + lb.h }, { x: lb.x, y: lb.y + lb.h },
  ].map(q => view.toView(rotatePoint({ x: it.x + q.x, y: it.y + q.y }, it.rot || 0, c)))
  return bboxOf(corners)
}

/** รหัสโต๊ะแบ่ง 2 บรรทัด (อักษร / เลข: A21 → A | 21) — ชิปแคบที่ตั้ง (โต๊ะยาวตอนแผนที่หมุน 90°/270°, โต๊ะเล็กติดกัน) */
const CODE_SPLIT = /^([A-Za-z]{1,3})(\d+[A-Za-z]?)$/
export function splitCode(code: string): [string, string] | null {
  const m = CODE_SPLIT.exec(code)
  return m ? [m[1], m[2]] : null
}

/** ชิปที่ขยายได้ (ลองตามลำดับ) — box = กล่องชิปหลังขยาย (พิกัดของชิ้น) ; growPx = ขยายด้านกว้างบนจอกี่พิกเซล */
export interface ChipWant { box: BBox; lines: readonly string[]; growPx: number }
export interface ChipGeom {
  /** กล่องชิป (พิกัดของชิ้น) */
  lb: BBox
  /** ขนาดรหัสโต๊ะ (เมตร) ; 0 = ไม่วาดรหัส */
  fs: number
  /** บรรทัดของรหัส: [รหัส] หรือ [อักษร, เลข] */
  lines: readonly string[]
  /** รหัสไม่พอดีชิปเดิม: แบบที่ลองขยายได้ตามลำดับ (แถวเดียว → สองบรรทัดในชิปเดิม → สองบรรทัดขยาย) */
  wants: readonly ChipWant[]
}
const NO_LINES: readonly string[] = []
const NO_WANTS: readonly ChipWant[] = []
// ขนาดบนจอ (px): ขอบซ้ายขวาของรหัสแถวเดียว / สองบรรทัด ; สองบรรทัดสูง 1.8 em + 2px (ระยะบรรทัด 1 em)
const ONE_PAD = 4
const TWO_PAD = 3
const TWO_EM = 1.8

/**
 * ชิปของโต๊ะ: รหัสพอดี (9–13px) ในกล่องโต๊ะ+เก้าอี้ แถวเดียว ; ไม่พอดี:
 *   grow = -1 (ตัวแก้ผัง — ชิปต้องตรงกับที่จับ): สองบรรทัดในชิปเดิมถ้าพอ ไม่งั้นไม่มีรหัส
 *   grow = k ≥ 1: แบบที่ k ของ wants (tableBoxes ตรวจแล้วว่าไม่ชนโต๊ะข้างๆ) ; 0 = ไม่มีแบบที่ลงได้ = ไม่มีรหัส
 * ตัวอักษรตั้งตรงตามจอเสมอ ความกว้าง/สูงคิดตามจอ (ถูกทุก view_rot)
 */
export function chipGeom(t: PlanItem, detail: number, viewRot: number, grow = -1): ChipGeom {
  const sb = seatBox(t)
  const { sideways } = totalRot(t.rot, viewRot)
  const code = tableCode(t as LayoutItem)
  const px = Math.max(detail, 0.01)
  const swPx = (sideways ? sb.h : sb.w) * px
  const shPx = (sideways ? sb.w : sb.h) * px
  if (!code || !TABLE_CODE_RE.test(code)) return { lb: sb, fs: 0, lines: NO_LINES, wants: NO_WANTS }
  const one = [code]
  const fit1 = Math.min(13, shPx * 0.6, (swPx - ONE_PAD) / codeWidth(code, 1))
  if (fit1 >= LABEL_PX.code) return { lb: sb, fs: fit1 / px, lines: one, wants: NO_WANTS }
  const sp = splitCode(code)
  const longer = sp ? (codeWidth(sp[0], 1) >= codeWidth(sp[1], 1) ? sp[0] : sp[1]) : ''
  const fit2 = sp ? Math.min(13, (shPx - 2) / TWO_EM, (swPx - TWO_PAD) / codeWidth(longer, 1)) : 0
  if (grow < 0) {
    return sp && fit2 >= LABEL_PX.code ? { lb: sb, fs: fit2 / px, lines: sp, wants: NO_WANTS } : { lb: sb, fs: 0, lines: NO_LINES, wants: NO_WANTS }
  }
  // กล่องกึ่งกลางเดิม กว้าง × สูงบนจอ (px) อย่างน้อยเท่าชิปเดิม → พิกัดของชิ้น
  const boxPx = (wPx: number, hPx: number): BBox => {
    const w = Math.max(wPx, swPx) / px
    const h = Math.max(hPx, shPx) / px
    const lw = sideways ? h : w
    const lh = sideways ? w : h
    return { x: r3(sb.x + sb.w / 2 - lw / 2), y: r3(sb.y + sb.h / 2 - lh / 2), w: r3(lw), h: r3(lh) }
  }
  const wants: ChipWant[] = []
  if (shPx >= 11) {
    const need = codeWidth(code, LABEL_PX.code) + ONE_PAD
    wants.push({ box: boxPx(need, 0), lines: one, growPx: need - swPx })
  }
  if (sp) {
    if (fit2 >= LABEL_PX.code) wants.push({ box: sb, lines: sp, growPx: 0 })
    else {
      const needW = codeWidth(longer, LABEL_PX.code) + TWO_PAD
      const needH = LABEL_PX.code * TWO_EM + 2
      wants.push({ box: boxPx(needW, needH), lines: sp, growPx: Math.max(0, needW - swPx) + Math.max(0, needH - shPx) })
    }
  }
  const w = grow > 0 ? wants[grow - 1] : undefined
  if (!w) return { lb: sb, fs: 0, lines: NO_LINES, wants }
  const fs = w.lines.length === 2 && w.box === sb ? fit2 : LABEL_PX.code
  return { lb: w.box, fs: fs / px, lines: w.lines, wants }
}

interface TableBoxes { key: string; boxes: Map<string, BBox>; grown: ReadonlyMap<string, number> }
const TABLEBOX_CACHE = new WeakMap<object, Map<string, TableBoxes>>()

/** แคชต่อก้อน items เก็บได้ 3 ค่า (ผังเดียวกันวาดหลายขนาดในหน้าเดียว เช่น ตัวแก้ผัง + รูปย่อ — ไม่คิดสลับไปมา) */
function cacheGet<V>(store: WeakMap<object, Map<string, V>>, items: object, key: string): V | undefined {
  return store.get(items)?.get(key)
}
function cacheSet<V>(store: WeakMap<object, Map<string, V>>, items: object, key: string, v: V): V {
  let m = store.get(items)
  if (!m) { m = new Map(); store.set(items, m) }
  if (m.size >= 3) m.delete(m.keys().next().value as string)
  m.set(key, v)
  return v
}
const NO_GROW: ReadonlyMap<string, number> = new Map()

/**
 * กล่องโต๊ะในมุมมอง (ชิปที่ขยายแล้ว / โต๊ะ+เก้าอี้) + แบบที่แต่ละโต๊ะขยายชิปได้ (เลขลำดับใน chipGeom.wants) — คิดใหม่เมื่อ items/detail/ทิศแผนที่เปลี่ยน
 * โต๊ะที่ขยายน้อยกว่าได้ก่อน (ชิปกว้างอย่าง A18 ไม่เสียรหัสให้โต๊ะแคบข้างๆ) ; แต่ละโต๊ะลองแบบตามลำดับ รับแบบแรกที่ไม่ชนชิปอื่น
 * (ชิปเดิมหรือที่ขยายแล้ว) — ไม่มีแบบไหนลงได้ = ชิปไม่มีรหัส
 */
export function tableBoxes(items: readonly PlanItem[], detail: number, view: ViewTransform, growChips = true): TableBoxes {
  const key = `${detail}|${view.rot}|${view.viewRoom.w}|${view.viewRoom.d}|${growChips}`
  const hit = cacheGet(TABLEBOX_CACHE, items, key)
  if (hit) return hit
  const tabs = items.filter(t => t.type === 'table')
  const boxes = new Map<string, BBox>()
  const wants: [PlanItem, readonly ChipWant[], number][] = []
  tabs.forEach((t, i) => {
    boxes.set(t.id, localToView(t, seatBox(t), view))
    if (growChips && isChip(t, detail)) {
      const g = chipGeom(t, detail, view.rot, 0)
      if (g.wants.length) wants.push([t, g.wants, i])
    }
  })
  const grown = new Map<string, number>()
  if (wants.length) {
    wants.sort((a, b) => a[1][0].growPx - b[1][0].growPx || a[2] - b[2])
    // ตารางช่อง 4 ม. — ไม่ต้องเทียบทุกคู่ (ผังใหญ่หลายร้อยโต๊ะ)
    const cell = 4
    const grid = new Map<string, string[]>()
    const cellsOf = (b: BBox) => {
      const out: string[] = []
      for (let i = Math.floor(b.x / cell); i <= Math.floor((b.x + b.w) / cell); i++) {
        for (let j = Math.floor(b.y / cell); j <= Math.floor((b.y + b.h) / cell); j++) out.push(`${i},${j}`)
      }
      return out
    }
    boxes.forEach((b, id) => { for (const c of cellsOf(b)) { const l = grid.get(c); if (l) l.push(id); else grid.set(c, [id]) } })
    for (const [t, opts] of wants) {
      for (let k = 0; k < opts.length; k++) {
        // สองบรรทัดในชิปเดิม (ไม่ขยาย) = ลงได้เสมอ
        if (opts[k].box === seatBox(t)) { grown.set(t.id, k + 1); break }
        const vb2 = localToView(t, opts[k].box, view)
        const g = grow(vb2, 1 / Math.max(detail, 0.01))
        let clash = false
        for (const c of cellsOf(g)) {
          for (const id of grid.get(c) ?? []) {
            if (id !== t.id && hits(g, boxes.get(id) as BBox)) { clash = true; break }
          }
          if (clash) break
        }
        if (clash) continue
        grown.set(t.id, k + 1)
        boxes.set(t.id, vb2)
        for (const c of cellsOf(vb2)) { const l = grid.get(c); if (l) { if (!l.includes(t.id)) l.push(t.id) } else grid.set(c, [t.id]) }
        break
      }
    }
  }
  return cacheSet(TABLEBOX_CACHE, items, key, { key, boxes, grown: grown.size ? grown : NO_GROW })
}

const SEATVIEW_CACHE = new WeakMap<object, Map<string, readonly BBox[]>>()
/** กล่องโต๊ะ+เก้าอี้ของทุกโต๊ะในมุมมอง (ไม่ขยายชิป) — ป้าย "โต๊ะของคุณ" เลือกด้านที่ไม่ทับโต๊ะอื่น (ไม่รวมโต๊ะที่เน้น) */
export function otherTableBoxes(items: readonly PlanItem[], view: ViewTransform, exceptId: string | null): readonly BBox[] {
  const key = `${view.rot}|${view.viewRoom.w}|${view.viewRoom.d}|${exceptId ?? ''}`
  const hit = cacheGet(SEATVIEW_CACHE, items, key)
  if (hit) return hit
  const out: BBox[] = []
  for (const t of items) if (t.type === 'table' && t.id !== exceptId) out.push(localToView(t, seatBox(t), view))
  return cacheSet(SEATVIEW_CACHE, items, key, out)
}

// ---------------------------------------------------------------------------
// ไอคอน + ชื่อ ในตัวชิ้น (ของตกแต่ง/บริการ/ห้องหลังร้าน/ทางเข้า)
// ---------------------------------------------------------------------------
/** ชื่อสั้นของป้ายแปะข้างชิ้น (เมื่อเขียนชื่อในตัวชิ้นไม่พอ) */
export const SHORT_BY_TYPE: Readonly<Partial<Record<string, string>>> = {
  bar: 'บาร์', kitchen: 'ครัว', dessert: 'ของหวาน', registration: 'ลงทะเบียน', gift: 'รับซอง', 'photo-booth': 'บูธถ่ายรูป',
  backdrop: 'ฉากถ่ายรูป', cashier: 'แคชเชียร์', smoking: 'สูบบุหรี่', playground: 'เด็กเล่น', restroom: 'ห้องน้ำ',
}

/** ความยาวข้อความ (จำนวนตัวที่กินที่) */
export function thLen(s: string): number {
  return textWidth(s, 1) / 0.58
}

/** ตัดข้อความให้พอดีความกว้าง (…) */
export function fitText(s: string, widthM: number, fs: number): string {
  if (textWidth(s, fs) <= widthM * 0.96) return s
  const ch = Array.from(s)
  while (ch.length > 1 && textWidth(`${ch.join('')}…`, fs) > widthM * 0.96) ch.pop()
  return `${ch.join('')}…`
}

export function nameVariants(type: string, label: string): string[] {
  const v: string[] = []
  const add = (s: string | undefined) => { const t = (s ?? '').trim(); if (t && !v.includes(t)) v.push(t) }
  add(label)
  add(label.split(/\s*(?:\/|\s\+\s|:)\s*/)[0])
  if (label.includes(':')) add(label.split(':').pop()?.split('/')[0])
  add(SHORT_BY_TYPE[type])
  return v.filter(s => thLen(s) <= 22)
}

export function pillName(type: string, label: string): string {
  const s = SHORT_BY_TYPE[type]
  if (s) return s
  const v = nameVariants(type, label).filter(x => thLen(x) <= 12)
  return v[0] ?? (ITEM_CATALOG[type as keyof typeof ITEM_CATALOG]?.th ?? '')
}

/** รัศมีไอคอน (6–13px บนจอ) */
export function badgeR(minSide: number, px: number): number {
  const p = Math.max(px, 0.01)
  return Math.max(Math.min(clamp(minSide * 0.36, 0.3, 0.9), 13 / p), 6 / p)
}
/** ไอคอนเห็นได้ไหม (ชิ้นไม่เล็กเกินจนไอคอนกลายเป็นจุดเกะกะตอนดูทั้งห้อง) */
export function badgeVisible(minSide: number, px: number): boolean {
  return px >= 4 && minSide * px >= 3
}

/**
 * พิกเซลต่อเมตรที่ใช้คิดขนาดตัวอักษร: ใบพิมพ์ (variant 'print') วาดรายละเอียดเหมือนซูม 30 px/ม. แต่หน้ากระดาษจริงเล็กกว่ามาก
 * → ตัวอักษร (ชื่อโซน/ของ/รหัสโต๊ะ) คิดที่ครึ่งหนึ่ง = ใหญ่ขึ้น 2 เท่าในหน่วยเมตร อ่านได้บนกระดาษ ; เก้าอี้/ชิปยังใช้ detail เดิม
 */
export function textPx(detail: number, variant: 'screen' | 'print' = 'screen'): number {
  return variant === 'print' ? detail * 0.5 : detail
}

export interface Annot {
  mode: 'inline' | 'stacked' | 'badge'
  r: number
  fs: number
  name: string
  tw: number
  /** ต้องแปะป้ายชื่อข้างชิ้น (ชื่อไม่พอดีในตัวชิ้น) */
  pill: boolean
}

/** วางไอคอน + ชื่อ (แนวนอนเสมอ): แถวเดียว → ไอคอนบน/ชื่อล่าง → ไอคอนอย่างเดียว + ป้ายแปะข้างชิ้น */
export function annotLayout(type: string, label: string, minSide: number, vw: number, vh: number, px: number, withName: boolean): Annot {
  const p = Math.max(px, 0.01)
  const r = badgeR(minSide, p)
  const gap = r * 0.35
  if (withName && label) {
    const names = nameVariants(type, label)
    for (const nm of names) {
      for (const size of [LABEL_PX.objectIn, 13, 11.5, LABEL_PX.min]) {
        const fs = size / p
        if (fs > Math.max(minSide * 0.5, LABEL_PX.min / p) + 1e-9) continue
        const tw = textWidth(nm, fs)
        if (2 * r + gap + tw <= vw * 0.94 && vh >= fs * 1.1) return { mode: 'inline', r, fs, name: nm, tw, pill: false }
        if (vh >= 2 * r + fs * 1.5 && tw <= vw * 0.94) return { mode: 'stacked', r, fs, name: nm, tw, pill: false }
      }
    }
  }
  return { mode: 'badge', r, fs: 0, name: '', tw: 0, pill: withName && !!label }
}

/** กล่องไอคอน+ชื่อในตัวชิ้น (พิกัดมุมมอง กึ่งกลาง c) — ตรงกับที่ ItemShape วาด */
export function annotBox(a: Annot, c: { x: number; y: number }): BBox {
  const gap = a.r * 0.35
  const w = a.mode === 'inline' ? 2 * a.r + gap + a.tw : a.mode === 'stacked' ? Math.max(2 * a.r, a.tw) : 2 * a.r
  const h = a.mode === 'inline' ? Math.max(2 * a.r, a.fs * 1.2) : a.mode === 'stacked' ? 2 * a.r + 0.15 + a.fs * 1.1 : 2 * a.r
  return { x: c.x - w / 2, y: c.y - h / 2, w, h }
}

/** ชนิดที่มีไอคอน+ชื่อในตัวชิ้น */
export function hasAnnot(kind: MapKind): boolean {
  return kind === 'ceremony' || kind === 'food' || kind === 'desk' || kind === 'facility' || kind === 'backroom' || kind === 'entrance'
}

// ---------------------------------------------------------------------------
// ตัดบรรทัดภาษาไทย (ขอบคำ) — ใช้กับป้ายชื่อโซน/อาคาร
// ---------------------------------------------------------------------------
type Seg = { segment(s: string): Iterable<{ segment: string }> }
let SEG: Seg | null | undefined
function segmenter(): Seg | null {
  if (SEG !== undefined) return SEG
  const I = Intl as unknown as { Segmenter?: new (l: string, o: { granularity: string }) => Seg }
  SEG = typeof I.Segmenter === 'function' ? new I.Segmenter('th', { granularity: 'word' }) : null
  return SEG
}
const NOBREAK = ['ตะวัน|ออก', 'ตะวัน|ตก', 'เครื่อง|ดื่ม', 'สนาม|หญ้า', 'ทาง|เดิน', 'หลัง|ร้าน', 'หลัง|โถง', 'คัน|ดิน', 'ห้อง|น้ำ', 'บ่าว|สาว']
const TOKEN_CACHE = new Map<string, string[]>()
function tokens(s: string): string[] {
  const hit = TOKEN_CACHE.get(s)
  if (hit) return hit
  const sg = segmenter()
  const t = sg ? Array.from(sg.segment(s), x => x.segment) : s.split(/(\s+|\/)/).filter(Boolean)
  const out: string[] = []
  for (const x of t) {
    if (out.length && NOBREAK.includes(`${out[out.length - 1]}|${x}`)) out[out.length - 1] += x
    else out.push(x)
  }
  // "โซน B" ไม่แยกบรรทัด
  for (let i = out.length - 3; i >= 0; i--) {
    if (/โซน$/.test(out[i]) && /^\s+$/.test(out[i + 1]) && /^[A-Za-z0-9]+$/.test(out[i + 2])) out.splice(i, 3, `${out[i]} ${out[i + 2]}`)
  }
  if (TOKEN_CACHE.size > 500) TOKEN_CACHE.clear()
  TOKEN_CACHE.set(s, out)
  return out
}

/** ตัดเป็น 1–maxLines บรรทัดให้บรรทัดยาวสุดสั้นที่สุด ; กว้างเกิน maxW = null (ตัดที่เว้นวรรค/เครื่องหมายก่อน แล้วค่อยขอบคำไทย) */
export function wrapLines(s: string, maxW: number, fs: number, maxLines: number): string[] | null {
  if (textWidth(s, fs) <= maxW) return [s]
  const tk = tokens(s)
  const n = tk.length
  const line = (i: number, j: number) => tk.slice(i, j).join('').trim()
  const soft = (x: string) => /^\s+$|^[/+·:]$/.test(x)
  for (const spaced of [true, false]) {
    const okStart = (i: number) => i === 0 || (!/^\s*$/.test(tk[i]) && (!spaced || soft(tk[i - 1]) || soft(tk[i])))
    for (let L = 2; L <= maxLines; L++) {
      const memo = new Map<string, { w: number; lines: string[] } | null>()
      const solve = (i: number, l: number): { w: number; lines: string[] } | null => {
        const key = `${i},${l}`
        if (memo.has(key)) return memo.get(key) ?? null
        let res: { w: number; lines: string[] } | null = null
        if (l === 1) {
          const s1 = line(i, n)
          res = s1 ? { w: textWidth(s1, fs), lines: [s1] } : null
        } else {
          for (let j = i + 1; j < n; j++) {
            if (!okStart(j)) continue
            const a = line(i, j)
            if (!a || /^[/+·]$/.test(a)) continue
            const rest = solve(j, l - 1)
            if (!rest) continue
            const w = Math.max(textWidth(a, fs), rest.w)
            if (!res || w < res.w) res = { w, lines: [a, ...rest.lines] }
          }
        }
        memo.set(key, res)
        return res
      }
      const best = solve(0, L)
      if (best && best.w <= maxW) return best.lines
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// ป้ายชื่อที่จัดวาง (พิกัดมุมมอง) — ไม่ทับโต๊ะ ของ ต้นไม้ และป้ายอื่น ; ไม่หมุนตัวอักษร
//   โซน: ชื่อเต็มในโซน (1–3 บรรทัด) → ชื่อสั้น → ป้ายแปะขอบโซน → "โซน X" → ไม่วาด
//   อาคาร: แผ่นป้ายเข้มบนหลังคาส่วนที่เห็น (ไม่ทับพื้นในอาคาร/ครัว) → แปะขอบอาคาร
//   ของชิ้นแคบ: ป้ายแนวนอนแปะข้างชิ้นด้วยชื่อสั้น ; โต๊ะชื่อภาษาไทย (โต๊ะบ่าวสาว): ป้ายข้างโต๊ะ
// ---------------------------------------------------------------------------
export type LabelKind = 'zone' | 'water' | 'building' | 'object' | 'landmark'
export type LabelMode = 'in' | 'tab' | 'beside' | 'beside2'
/** แหล่งสีของป้าย: พื้นผิวโซน / หมวดของ / ห้องหลังร้าน / ทางเข้า */
export type LabelTone = SurfaceKey | 'plain' | 'water' | 'building' | CatKey | 'backroom' | 'entrance'

export interface MapLabel {
  id: string
  kind: LabelKind
  mode: LabelMode
  tone: LabelTone
  /** จุดกึ่งกลาง + ขนาด (มุมมอง) */
  x: number
  y: number
  w: number
  h: number
  fs: number
  lh: number
  lines: string[]
}

interface Cand {
  id: string
  kind: LabelKind
  tone: LabelTone
  text: string
  variants?: string[]
  box: BBox
  edge?: BBox
  fs?: number
  prio: number
  area: number
}
interface Obstacle { box: BBox; for?: LabelKind; except?: LabelKind; id?: string; table?: boolean }
interface Try { text: string; k: number; mode: LabelMode; nowrap: boolean; relaxed?: boolean }

function areaVariants(s: string): string[] {
  const v = [s]
  const add = (x: string | undefined) => { const t = (x ?? '').trim(); if (t && !v.includes(t)) v.push(t) }
  add(s.replace(/\s*ฝั่ง\S*$/, '').replace(/\s+หน้า\S*$/, ''))
  add(s.split(/\s*(?:\/|\s\+\s)\s*/)[0])
  return v
}
function shortTag(s: string): string | null {
  const m = /โซน\s*[A-Za-z0-9ก-ฮ]+/.exec(s)
  return m && m[0] !== s ? m[0].replace(/\s+/, ' ') : null
}

function labelTries(c: Cand): Try[] {
  const t: Try[] = []
  const v = c.variants ?? [c.text]
  const tag = c.kind === 'zone' ? shortTag(c.text) : null
  const add = (text: string, k: number, mode: LabelMode, nowrap = false) => t.push({ text, k, mode, nowrap })
  if (c.kind === 'zone' || c.kind === 'building') {
    for (const s of v) { add(s, 1, 'in'); add(s, 0.85, 'in') }
    const tk = c.kind === 'zone' ? 0.85 : 1
    add(v[0], tk, 'tab', true)
    if (v.length > 1) add(v[v.length - 1], tk, 'tab', true)
    if (tag) { add(tag, 0.85, 'in', true); add(tag, 0.85, 'tab', true) }
    for (const s of v) add(s, 0.72, 'in')
    if (tag) add(tag, 0.72, 'in', true)
  } else if (c.kind === 'water') {
    add(c.text, 1, 'in'); add(c.text, 0.85, 'in'); add(c.text, 0.72, 'in')
  } else {
    const kMin = LABEL_PX.min / LABEL_PX[c.kind]
    add(c.text, 1, 'beside', true); add(c.text, kMin, 'beside', true)
    if (c.kind === 'landmark') {
      // ป้ายแถวเดียว (ยอมทับขอบเวที/ทางเดิน/ต้นไม้ได้ ยังไม่ทับโต๊ะ) ก่อน แล้วค่อย 2 บรรทัด — แบบที่บอสเลือกเป็นป้ายแถวเดียว
      const one = t.slice()
      for (const x of one) t.push({ ...x, relaxed: true })
      add(c.text, 1, 'beside2'); add(c.text, kMin, 'beside2')
      for (const x of t.slice(one.length * 2)) t.push({ ...x, relaxed: true })
    }
  }
  return t
}

function candidates(box: BBox, W: number, H: number, pad: number, kind: LabelKind): { x: number; y: number }[] {
  const x0 = box.x + pad + W / 2
  const x1 = box.x + box.w - pad - W / 2
  const xc = box.x + box.w / 2
  const y0 = box.y + pad + H / 2
  const y1 = box.y + box.h - pad - H / 2
  const yc = box.y + box.h / 2
  if (x1 < x0 - 1e-6 || y1 < y0 - 1e-6) return []
  const out = kind === 'zone'
    ? [{ x: xc, y: y0 }, { x: x0, y: y0 }, { x: x1, y: y0 }, { x: xc, y: y1 }, { x: x0, y: y1 }, { x: x1, y: y1 }, { x: xc, y: yc }]
    : [{ x: xc, y: yc }, { x: xc, y: y0 }, { x: xc, y: y1 }]
  const grid: { x: number; y: number }[] = []
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) grid.push({ x: x0 + ((x1 - x0) * i) / 6, y: y0 + ((y1 - y0) * j) / 6 })
  grid.sort((a, b) => Math.hypot(a.x - xc, a.y - yc) - Math.hypot(b.x - xc, b.y - yc))
  return out.concat(grid)
}

function tabCandidates(zone: BBox, W: number, H: number, sides: boolean, gap: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  const x0 = zone.x + W / 2 + 0.2
  const x1 = zone.x + zone.w - W / 2 - 0.2
  const y0 = zone.y + H / 2 + 0.2
  const y1 = zone.y + zone.h - H / 2 - 0.2
  const spread = (a: number, b: number) => {
    const xs: number[] = []
    const c = (a + b) / 2
    for (let i = 0; i <= 8; i++) xs.push(a + ((b - a) * i) / 8)
    return xs.sort((p, q) => Math.abs(p - c) - Math.abs(q - c))
  }
  // คร่อมเส้นขอบก่อน แล้วชิดนอก/ชิดในเส้นขอบ (หลบแถวโต๊ะที่อยู่ติดขอบ)
  for (const o of [0, 1, -1]) {
    const dy = o * (H / 2 + gap + 0.06)
    const dx = o * (W / 2 + gap + 0.06)
    if (x1 >= x0) for (const x of spread(x0, x1)) out.push({ x, y: zone.y - dy }, { x, y: zone.y + zone.h + dy })
    if (sides && y1 >= y0) for (const y of spread(y0, y1)) out.push({ x: zone.x - dx, y }, { x: zone.x + zone.w + dx, y })
  }
  return out
}

function besideCandidates(b: BBox, W: number, H: number, g: number): { x: number; y: number }[] {
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const R = b.x + b.w + g + W / 2
  const Lx = b.x - g - W / 2
  const Bt = b.y + b.h + g + H / 2
  const T = b.y - g - H / 2
  return [
    { x: R, y: cy }, { x: Lx, y: cy }, { x: cx, y: Bt }, { x: cx, y: T },
    { x: R, y: b.y + H / 2 }, { x: R, y: b.y + b.h - H / 2 }, { x: Lx, y: b.y + H / 2 }, { x: Lx, y: b.y + b.h - H / 2 },
    { x: b.x + W / 2, y: Bt }, { x: b.x + b.w - W / 2, y: Bt }, { x: b.x + W / 2, y: T }, { x: b.x + b.w - W / 2, y: T },
  ]
}

function placeLabels(cands: Cand[], obstacles: Obstacle[], px: number, room: BBox): MapLabel[] {
  const placed: BBox[] = []
  const out: MapLabel[] = []
  const sorted = cands.slice().sort((a, b) => a.prio - b.prio || b.area - a.area)
  let pending = sorted.map(c => ({ c, tries: labelTries(c) }))
  // รอบ 1: ทุกป้ายได้ลองชื่อเต็ม/ชื่อสั้นขนาดปกติในพื้นที่ของตัวเองก่อน ; รอบ 2: ที่เหลือลองแปะขอบ/แปะข้าง/"โซน X"/ย่อ
  //   (ชื่อโต๊ะภาษาไทย/จุดหมายตา: รอบ 1 = ป้ายแถวเดียวทุกขนาด — แถวเดียวที่เล็กลงดีกว่ากล่อง 2 บรรทัดที่หนา)
  for (const phase of [0, 1]) {
    pending = pending.filter(p => !placeOne(p.c, phase === 0
      ? p.tries.filter(t => p.c.kind === 'landmark'
        ? t.mode === 'beside'
        : t.k >= 0.85 && !t.relaxed && t.mode !== 'tab' && !(t.mode === 'beside' && p.c.kind === 'object') && !(t.nowrap && t.mode === 'in'))
      : p.tries))
  }
  return out

  function placeOne(c: Cand, tries: Try[]): boolean {
    const minFs = LABEL_PX.min / px
    const cap = LABEL_PX[c.kind] / px
    const fs0 = c.fs ? clamp(c.fs, minFs, cap) : cap
    const mine = obstacles.filter(ob => (!ob.for || ob.for === c.kind) && ob.except !== c.kind && !(ob.id && ob.id === c.id))
    const gap = 2 / px
    const A = c.box
    const seen = new Set<string>()
    for (const tr of tries) {
      const fs = Math.max(fs0 * tr.k, minFs)
      const sk = `${tr.text}|${tr.mode}|${r3(fs)}|${!!tr.relaxed}`
      if (seen.has(sk)) continue
      seen.add(sk)
      const beside = tr.mode === 'beside' || tr.mode === 'beside2'
      const plate = c.kind === 'building' || tr.mode !== 'in'
      const lh = fs * (plate ? 1.4 : 1.22)
      const padX = plate ? fs * 0.55 : fs * 0.15
      const edgePad = 0.1 + fs * 0.1
      let lines: string[] | null
      if (tr.mode === 'in') {
        const avail = A.w - edgePad * 2 - padX * 2
        const tall = A.h > A.w * 1.4
        lines = tr.nowrap ? (textWidth(tr.text, fs) <= avail ? [tr.text] : null) : wrapLines(tr.text, avail, fs, tall ? 3 : 2)
      } else if (tr.mode === 'beside2') {
        lines = wrapLines(tr.text, textWidth(tr.text, fs) * 0.7, fs, 2)
        if (lines && lines.length < 2) lines = null
      } else lines = [tr.text]
      if (!lines) continue
      const tw = Math.max(...lines.map(l => textWidth(l, fs)))
      const W = tw + padX * 2
      const H = lines.length * lh + (plate ? fs * 0.12 : 0)
      const pos = tr.mode === 'tab'
        ? tabCandidates(c.edge ?? c.box, W, H, c.kind === 'building', gap)
        : beside ? besideCandidates(c.box, W, H, 3 / px) : candidates(A, W, H, edgePad, c.kind)
      if (!pos.length) continue
      // สิ่งกีดขวางเฉพาะแถวนี้ (กรองครั้งเดียวต่อการลอง — ผังใหญ่ไม่ช้า)
      const reach = grow(c.edge ?? c.box, W + H + gap)
      const obs: BBox[] = []
      for (const ob of mine) {
        if (tr.relaxed && ob.id && !ob.table) continue
        if (hits(ob.box, reach)) obs.push(ob.box)
      }
      const near = placed.filter(p => hits(p, reach))
      for (const q of pos) {
        const b = { x: q.x - W / 2, y: q.y - H / 2, w: W, h: H }
        if (tr.mode === 'in' ? !inside(b, A) : !inside(b, room)) continue
        const g = grow(b, gap)
        if (obs.some(o => hits(g, o)) || near.some(p => hits(g, p))) continue
        placed.push(b)
        out.push({ id: c.id, kind: c.kind, mode: tr.mode, tone: c.tone, x: r3(q.x), y: r3(q.y), w: r3(W), h: r3(H), fs: r3(fs), lh: r3(lh), lines })
        return true
      }
    }
    return false
  }
}

export interface LabelOpts {
  detail: number
  /** พิกเซลต่อเมตรสำหรับขนาดตัวอักษร (textPx) ; ไม่ส่ง = detail */
  textPx?: number
  view: ViewTransform
  /** ชื่อโซน/อาคาร/ของ (false = ไม่จัดป้ายชื่อเลย ยกเว้นชื่อโต๊ะภาษาไทย) */
  objectLabels: boolean
  /** กล่องรอบโต๊ะที่เน้น (มุมมอง) — ป้ายไม่ทับ */
  avoid?: BBox | null
  /** ชิ้นที่ไม่มีไอคอน (ทางเข้าหลักที่มีหมุดแล้ว) */
  pinnedId?: string | null
  growChips?: boolean
}

const LABEL_CACHE = new WeakMap<object, Map<string, readonly MapLabel[]>>()
const NO_LABELS: readonly MapLabel[] = []

/** ป้ายชื่อของทั้งผัง (จำไว้ต่อ items + detail + ทิศ + ตัวเลือก — เลื่อน/ถ่างนิ้วไม่จัดใหม่) */
export function placeMapLabels(items: readonly PlanItem[], o: LabelOpts): readonly MapLabel[] {
  const av = o.avoid ? `${r3(o.avoid.x)},${r3(o.avoid.y)},${r3(o.avoid.w)},${r3(o.avoid.h)}` : ''
  const key = `${o.detail}|${o.textPx ?? ''}|${o.view.rot}|${o.view.viewRoom.w}|${o.view.viewRoom.d}|${o.objectLabels}|${av}|${o.pinnedId ?? ''}|${o.growChips !== false}`
  const hit = cacheGet(LABEL_CACHE, items, key)
  if (hit) return hit
  const labels = computeLabels(items, o)
  return cacheSet(LABEL_CACHE, items, key, labels.length ? labels : NO_LABELS)
}

function computeLabels(items: readonly PlanItem[], o: LabelOpts): MapLabel[] {
  const plan = mapPlan(items)
  const px = Math.max(o.textPx ?? o.detail, 0.01)
  const view = o.view
  const tb = tableBoxes(items, o.detail, view, o.growChips !== false)
  const cands: Cand[] = []
  const obstacles: Obstacle[] = []
  const allBoxes: BBox[] = [{ x: 0, y: 0, w: view.viewRoom.w, h: view.viewRoom.d }]
  for (const it of items) {
    const p = plan.byId.get(it.id)
    if (!p) continue
    const vbox = viewBBox(itemBBox(it), view)
    allBoxes.push(vbox)
    const minSide = Math.min(it.w, it.h)
    const { sideways } = totalRot(it.rot, view.rot)
    const vw = sideways ? it.h : it.w
    const vh = sideways ? it.w : it.h
    const label = shortLabel(it.label)
    // ทางเข้าหลักที่มีหมุด "ทางเข้า" แล้ว = ไม่มีไอคอน/ชื่อซ้ำ
    const kind: MapKind | 'pinned' = p.kind === 'entrance' && it.id === o.pinnedId ? 'pinned' : p.kind
    switch (kind) {
      case 'zone':
        if (p.indoor) obstacles.push({ box: vbox, for: 'building' })
        if (o.objectLabels && label) {
          cands.push({ id: it.id, kind: 'zone', tone: p.surface ?? 'plain', text: label, variants: areaVariants(label), box: vbox, fs: clamp(minSide * 0.12, 0.5, 1.6), prio: 2, area: it.w * it.h })
        }
        break
      case 'water':
        obstacles.push({ box: vbox, for: 'zone' })
        if (o.objectLabels && label) {
          cands.push({ id: it.id, kind: 'water', tone: 'water', text: label, variants: areaVariants(label), box: grow(vbox, -Math.min(vbox.w, vbox.h) * 0.15), fs: clamp(minSide * 0.12, 0.5, 1.4), prio: 1, area: 1e9 })
        }
        break
      case 'building':
        if (o.objectLabels && label) {
          cands.push({ id: it.id, kind: 'building', tone: 'building', text: label, variants: areaVariants(label), box: grow(vbox, -0.3), edge: vbox, fs: clamp(minSide * 0.1, 0.55, 1.0), prio: 3, area: it.w * it.h })
        }
        break
      case 'tree': case 'plant': {
        if (p.hedge) obstacles.push({ box: vbox, id: it.id })
        else {
          const R = Math.max(it.w, it.h) * (p.kind === 'tree' ? 0.6 : 0.5)
          obstacles.push({ box: grow(vbox, R - Math.max(it.w, it.h) / 2), id: it.id })
        }
        break
      }
      case 'table': {
        const box = tb.boxes.get(it.id) ?? vbox
        const chip = isChip(it, o.detail)
        obstacles.push({ box: grow(box, chip ? 0 : 0.05), id: it.id, table: true })
        const code = tableCode(it as LayoutItem)
        if (code && !TABLE_CODE_RE.test(code)) {
          // ชื่อภาษาไทย (เช่น โต๊ะบ่าวสาว): ในตัวโต๊ะถ้าได้ ≥ 10px (ItemShape วาด) ไม่งั้นป้ายแปะข้างโต๊ะ
          if (chip || !tableNameFits(code, minSide, vw, px)) {
            cands.push({ id: it.id, kind: 'landmark', tone: 'ceremony', text: code, box, prio: 0, area: 0 })
          }
        }
        break
      }
      case 'label': case 'wall': case 'pillar': case 'pinned':
        obstacles.push({ box: vbox, id: it.id })
        break
      case 'door':
        break
      default: {
        // ของตกแต่ง/บริการ/ห้องหลังร้าน: ไอคอนวงกลมล้นชิ้นเล็กได้
        const a = annotLayout(it.type, label, minSide, vw, vh, px, o.objectLabels)
        if (p.kind === 'backroom') {
          // ห้องหลังร้าน (ครัว) = หลังคาของอาคารเดียวกัน: แผ่นป้ายชื่ออาคารวางบนหลังคาครัวได้ แต่ไม่ทับไอคอน/ชื่อครัว
          obstacles.push({ box: grow(vbox, Math.max(0, a.r - minSide / 2)), id: it.id, except: 'building' })
          obstacles.push({ box: grow(annotBox(a, view.toView({ x: it.x, y: it.y })), 2 / px), for: 'building' })
        } else {
          obstacles.push({ box: grow(vbox, Math.max(0, a.r - minSide / 2)), id: it.id })
        }
        if (a.pill && o.objectLabels) {
          const tone: LabelTone = p.kind === 'backroom' ? 'backroom' : p.kind === 'entrance' ? 'entrance' : (p.kind as CatKey)
          // จุดพิธี (ซุ้มดอกไม้ ฉาก บูธถ่ายรูป) ได้ที่วางป้ายก่อนของอื่น — งานแต่งแขกมองหาจุดเหล่านี้
          cands.push({ id: it.id, kind: 'object', tone, text: pillName(it.type, label), box: vbox, prio: p.kind === 'ceremony' ? 3.9 : 4, area: it.w * it.h })
        }
      }
    }
  }
  if (!cands.length) return []
  if (o.avoid) obstacles.push({ box: o.avoid })
  const room = bboxOf(allBoxes.flatMap(b => [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y + b.h }]))
  return placeLabels(cands, obstacles, px, room)
}

/** ชื่อโต๊ะภาษาไทยเขียนในตัวโต๊ะได้ไหม (≥ 10px และพอดีความกว้าง) — ItemShape ใช้ตัดสินแบบเดียวกัน */
export function tableNameFits(name: string, minSide: number, vw: number, px: number): boolean {
  const nfs = Math.min(LABEL_PX.landmark / px, minSide * 0.6)
  return nfs * px >= LABEL_PX.min && textWidth(name, nfs) <= vw * 0.92
}
export function tableNameFs(minSide: number, px: number): number {
  return Math.min(LABEL_PX.landmark / Math.max(px, 0.01), minSide * 0.6)
}

/** แปลงพิกัดมุมมอง → พิกัดผัง เป็น matrix ของ SVG (วาดป้ายพิกัดมุมมองไว้ใน <g> ของห้อง) */
export function viewToRoomMatrix(view: ViewTransform): string {
  const o = view.fromView({ x: 0, y: 0 })
  const ax = view.fromView({ x: 1, y: 0 })
  const ay = view.fromView({ x: 0, y: 1 })
  if (view.rot === 0) return ''
  return `matrix(${r3(ax.x - o.x)} ${r3(ax.y - o.y)} ${r3(ay.x - o.x)} ${r3(ay.y - o.y)} ${r3(o.x)} ${r3(o.y)})`
}
