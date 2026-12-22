// ===== ร้านผังงานแต่ง: เรขาคณิตของผัง (หน่วยเมตร) — หมุน, กรอบ, แตะโดนชิ้นไหน, มุมมองแขก, คำบอกทาง, ลำดับเลขโต๊ะ =====
// พิกัดผัง: x ตามความกว้างห้อง (w), y ตามความลึก (d), y ชี้ลง ; ของแต่ละชิ้น x,y = จุดกึ่งกลาง ; rot = องศาตามเข็มนาฬิกา
// "มุมมอง" (view) = ผังที่หมุนทั้งห้องตาม view_rot (แผนที่ของแขก เช่นผังร้านตั้งต้น 180° = ทางเข้าอยู่ด้านล่างจอ)
// ไฟล์นี้ไม่มี import ตอนรัน (ใช้แค่ import type) — Node โหลดตรงในชุดทดสอบได้
import type { LayoutDoc, LayoutItem, SeatLandmark } from './seating'

export interface Pt { x: number; y: number }
/** กรอบสี่เหลี่ยม: x,y = มุมซ้ายบน */
export interface BBox { x: number; y: number; w: number; h: number }
type ItemGeom = Pick<LayoutItem, 'x' | 'y' | 'w' | 'h' | 'rot'> & { type?: string; shape?: string }
type ViewRot = 0 | 90 | 180 | 270

const DEG = Math.PI / 180

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

/** หมุนจุด p รอบจุด c (ค่าเริ่มต้นจุดกำเนิด) deg องศาตามเข็มนาฬิกา (แกน y ชี้ลง) */
export function rotatePoint(p: Pt, deg: number, c: Pt = { x: 0, y: 0 }): Pt {
  const r = (((deg % 360) + 360) % 360)
  const dx = p.x - c.x
  const dy = p.y - c.y
  // มุมฉากคำนวณตรง (ไม่มีเศษทศนิยมเพี้ยน)
  if (r === 0) return { x: c.x + dx, y: c.y + dy }
  if (r === 90) return { x: c.x - dy, y: c.y + dx }
  if (r === 180) return { x: c.x - dx, y: c.y - dy }
  if (r === 270) return { x: c.x + dy, y: c.y - dx }
  const cos = Math.cos(r * DEG)
  const sin = Math.sin(r * DEG)
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos }
}

/** มุมทั้ง 4 ของชิ้น (ซ้ายบน, ขวาบน, ขวาล่าง, ซ้ายล่าง ก่อนหมุน) หลังหมุนแล้ว */
export function itemCorners(item: ItemGeom): Pt[] {
  const hw = item.w / 2
  const hh = item.h / 2
  const c = { x: item.x, y: item.y }
  return [
    { x: item.x - hw, y: item.y - hh },
    { x: item.x + hw, y: item.y - hh },
    { x: item.x + hw, y: item.y + hh },
    { x: item.x - hw, y: item.y + hh },
  ].map(p => rotatePoint(p, item.rot || 0, c))
}

function bboxOfPoints(pts: readonly Pt[]): BBox {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of pts) {
    if (p.x < x0) x0 = p.x
    if (p.y < y0) y0 = p.y
    if (p.x > x1) x1 = p.x
    if (p.y > y1) y1 = p.y
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** กรอบที่ครอบชิ้นนี้ (หลังหมุน) */
export function itemBBox(item: ItemGeom): BBox {
  return bboxOfPoints(itemCorners(item))
}

/** รวมกรอบหลายกรอบ */
export function unionBBox(boxes: readonly BBox[]): BBox {
  const pts: Pt[] = []
  for (const b of boxes) pts.push({ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y + b.h })
  return bboxOfPoints(pts)
}

/** กรอบของทั้งผัง: ห้อง (0,0)–(w,d) รวมของทุกชิ้น (ของที่วางเลยห้องก็ยังเห็น) */
export function docBBox(doc: Pick<LayoutDoc, 'room' | 'items'>, includeRoom = true): BBox {
  const boxes = doc.items.map(itemBBox)
  if (includeRoom || boxes.length === 0) boxes.push({ x: 0, y: 0, w: doc.room.w, h: doc.room.d })
  return unionBBox(boxes)
}

/** จุดอยู่ในชิ้นนี้ไหม (โต๊ะกลม = วงรี ; อื่นๆ = สี่เหลี่ยมที่หมุนแล้ว) */
export function pointInItem(item: ItemGeom, pt: Pt): boolean {
  const local = rotatePoint(pt, -(item.rot || 0), { x: item.x, y: item.y })
  const dx = local.x - item.x
  const dy = local.y - item.y
  const hw = item.w / 2
  const hh = item.h / 2
  if (item.type === 'table' && item.shape === 'round') {
    if (hw <= 0 || hh <= 0) return false
    return (dx * dx) / (hw * hw) + (dy * dy) / (hh * hh) <= 1
  }
  return Math.abs(dx) <= hw && Math.abs(dy) <= hh
}

// พื้นหลัง (แตะทีหลังของอื่น / ไม่นับว่าชิดกัน) — 08/12/2569 + พื้นถนน/ทางเดินสวน/สนามหญ้า/จุดโยนช่อดอกไม้ และหลังคา (เต็นท์/ศาลา/กันสาด)
export const BACKDROP_TYPES: ReadonlySet<string> = new Set(['zone', 'building', 'water', 'label', 'road', 'garden-path', 'lawn', 'bouquet-toss', 'tent', 'pavilion', 'canopy'])
/** ชิ้นที่เป็น "พื้นที่" ที่โต๊ะตั้งอยู่ข้างใน (คำบอกทาง "อยู่ใน …") — 08/12/2569 + เต็นท์/ศาลา/กันสาด/สนามหญ้า */
const AREA_TYPES = new Set(['zone', 'building', 'tent', 'pavilion', 'canopy', 'lawn'])

/**
 * ชิ้นที่แตะโดนที่จุด pt: โต๊ะมาก่อน → ของทั่วไป → โซน/อาคาร/บ่อน้ำ/ข้อความ (พื้นหลัง)
 * ในกลุ่มเดียวกันเลือกชิ้นที่อยู่บนสุดของภาพ: ชั้นการวาดสูงกว่า (rank — ผังสีวาดเป็นชั้น ไม่ใช่ตามลำดับในรายการ
 * เช่น โซนในอาคารอยู่บนหลังคา) แล้วจึงชิ้นที่อยู่ท้ายรายการ ; ไม่ส่ง rank = ตามลำดับในรายการอย่างเดียว ; ไม่โดนอะไร → null
 */
export function hitTest<T extends ItemGeom & { type: string }>(items: readonly T[], pt: Pt, rank?: (it: T) => number): T | null {
  let table: T | null = null
  let normal: T | null = null
  let back: T | null = null
  let normalRank = -Infinity
  let backRank = -Infinity
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]
    if (!pointInItem(it, pt)) continue
    if (it.type === 'table') { if (!table) table = it; break }
    const r = rank ? rank(it) : 0
    if (BACKDROP_TYPES.has(it.type)) { if (r > backRank) { back = it; backRank = r } }
    else if (r > normalRank) { normal = it; normalRank = r }
  }
  return table ?? normal ?? back
}

// ---------------------------------------------------------------------------
// มุมมองแขก (หมุนทั้งห้อง)
// ---------------------------------------------------------------------------
export interface ViewTransform {
  rot: ViewRot
  /** ขนาดห้องในมุมมอง (หมุน 90/270 = กว้าง/ลึกสลับกัน) */
  viewRoom: { w: number; d: number }
  toView: (p: Pt) => Pt
  fromView: (p: Pt) => Pt
  /** transform ของ SVG <g> ที่แปลงพิกัดผัง → มุมมอง */
  svgTransform: string
}

/** การแปลงพิกัดผัง → มุมมองแขก ตาม view_rot (หมุนตามเข็มนาฬิกาทั้งห้อง ผลยังอยู่ในจตุภาคบวก) */
export function viewTransform(doc: { room: { w: number; d: number }; view_rot?: number }, rotOverride?: number): ViewTransform {
  const raw = rotOverride ?? doc.view_rot ?? 0
  const rot = ([0, 90, 180, 270].includes(raw) ? raw : 0) as ViewRot
  const { w, d } = doc.room
  switch (rot) {
    case 90:
      return {
        rot, viewRoom: { w: d, d: w },
        toView: p => ({ x: d - p.y, y: p.x }),
        fromView: p => ({ x: p.y, y: d - p.x }),
        svgTransform: `translate(${d} 0) rotate(90)`,
      }
    case 180:
      return {
        rot, viewRoom: { w, d },
        toView: p => ({ x: w - p.x, y: d - p.y }),
        fromView: p => ({ x: w - p.x, y: d - p.y }),
        svgTransform: `translate(${w} ${d}) rotate(180)`,
      }
    case 270:
      return {
        rot, viewRoom: { w: d, d: w },
        toView: p => ({ x: p.y, y: w - p.x }),
        fromView: p => ({ x: w - p.y, y: p.x }),
        svgTransform: `translate(0 ${w}) rotate(270)`,
      }
    default:
      return { rot: 0, viewRoom: { w, d }, toView: p => ({ x: p.x, y: p.y }), fromView: p => ({ x: p.x, y: p.y }), svgTransform: '' }
  }
}

/** แปลงกรอบในพิกัดผัง → กรอบในมุมมอง */
export function viewBBox(b: BBox, view: ViewTransform): BBox {
  return bboxOfPoints([
    view.toView({ x: b.x, y: b.y }),
    view.toView({ x: b.x + b.w, y: b.y + b.h }),
  ])
}

/**
 * กรอบมุมมอง (viewBox) ที่ครอบ bbox + ขอบ pad (เมตร) และมีสัดส่วนกว้าง:สูง = aspect (≤ 0 = ไม่ปรับสัดส่วน)
 * ขยายด้านที่ขาด โดยคงจุดกึ่งกลาง
 */
export function fitViewBox(bbox: BBox, aspect: number, pad = 1): BBox {
  let w = Math.max(bbox.w + pad * 2, 0.5)
  let h = Math.max(bbox.h + pad * 2, 0.5)
  const cx = bbox.x + bbox.w / 2
  const cy = bbox.y + bbox.h / 2
  if (aspect > 0 && Number.isFinite(aspect)) {
    if (w / h < aspect) w = h * aspect
    else h = w / aspect
  }
  return { x: round3(cx - w / 2), y: round3(cy - h / 2), w: round3(w), h: round3(h) }
}

/** กรอบมุมมองรอบชิ้นเดียว (เช่น โต๊ะของแขก) รัศมี radiusM เมตร — ส่ง view มาด้วยเมื่อแผนที่หมุนตาม view_rot */
export function focusViewBox(item: Pick<LayoutItem, 'x' | 'y'>, radiusM = 10, view?: ViewTransform): BBox {
  const c = view ? view.toView({ x: item.x, y: item.y }) : { x: item.x, y: item.y }
  const r = Math.max(1, radiusM)
  return { x: round3(c.x - r), y: round3(c.y - r), w: round3(r * 2), h: round3(r * 2) }
}

// ---------------------------------------------------------------------------
// โซน / จุดหมายตา / คำบอกทาง
// ---------------------------------------------------------------------------
// ชนิดของที่เป็นจุดหมายตา — ชุดเดียวกับ ITEM_CATALOG[*].landmark ใน lib/seatingItems.ts (ไฟล์นี้ import ของจริงไม่ได้)
// tools/seat-tests/core.test.mjs ตรวจว่าตรงกัน
export const GEO_LANDMARK_OF: Readonly<Partial<Record<string, SeatLandmark>>> = {
  stage: 'stage', backdrop: 'photo', 'photo-booth': 'photo',
  buffet: 'food', 'food-station': 'food', dessert: 'food', refill: 'food', bar: 'drinks',
  registration: 'registration', entrance: 'entrance', exit: 'exit', 'emergency-exit': 'exit',
  restroom: 'restroom', parking: 'parking',
  // 08/12/2569 ชนิดใหม่ที่เป็นจุดหมายตาชัดเจน
  'water-station': 'drinks', coffee: 'drinks', grill: 'food', prewedding: 'photo',
}
// ชื่อจุดหมายตา (ใช้เมื่อชิ้นนั้นไม่มีป้าย) — ตรงกับ LANDMARK_BUTTONS (+ ทางเข้า)
export const GEO_LANDMARK_NAME: Readonly<Record<SeatLandmark, { th: string; en: string }>> = {
  restroom: { th: 'ห้องน้ำ', en: 'Restrooms' },
  food: { th: 'อาหาร', en: 'Food' },
  drinks: { th: 'เครื่องดื่ม', en: 'Drinks' },
  photo: { th: 'จุดถ่ายรูป', en: 'Photo spot' },
  stage: { th: 'เวที', en: 'Stage' },
  registration: { th: 'ลงทะเบียน', en: 'Registration' },
  parking: { th: 'ที่จอดรถ', en: 'Parking' },
  exit: { th: 'ทางออก', en: 'Exit' },
  entrance: { th: 'ทางเข้า', en: 'Entrance' },
}

type GeoItem = ItemGeom & { id: string; type: string; label?: string; label_en?: string; main?: boolean }

function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** โซน/อาคารที่เล็กที่สุดที่ครอบจุดกึ่งกลางของชิ้นนี้ ; ไม่มี → null */
export function zoneOf<T extends GeoItem>(item: Pick<LayoutItem, 'x' | 'y'> & { id?: string }, items: readonly T[]): T | null {
  let best: T | null = null
  let bestArea = Infinity
  for (const z of items) {
    if (!AREA_TYPES.has(z.type) || z.id === item.id) continue
    if (!pointInItem(z, { x: item.x, y: item.y })) continue
    const area = z.w * z.h
    if (area < bestArea) { best = z; bestArea = area }
  }
  return best
}

/** จุดหมายตาที่ใกล้ที่สุด (ไม่นับทางเข้า และไม่นับตัวเอง) ภายใน maxM เมตร ; ไม่มี → null */
export function nearestLandmark<T extends GeoItem>(item: Pick<LayoutItem, 'x' | 'y'> & { id?: string }, items: readonly T[], maxM = 10): T | null {
  let best: T | null = null
  let bestD = Infinity
  for (const it of items) {
    const lm = GEO_LANDMARK_OF[it.type]
    if (!lm || lm === 'entrance' || it.id === item.id) continue
    // ระยะถึงขอบของจุดหมายตา (เวทีกว้าง 6 ม. — วัดถึงกึ่งกลางจะไกลเกินจริง)
    const local = rotatePoint({ x: item.x, y: item.y }, -(it.rot || 0), { x: it.x, y: it.y })
    const dx = Math.max(0, Math.abs(local.x - it.x) - it.w / 2)
    const dy = Math.max(0, Math.abs(local.y - it.y) - it.h / 2)
    const d = Math.hypot(dx, dy)
    if (d <= maxM && d < bestD) { best = it; bestD = d }
  }
  return best
}

/** ทางเข้าหลัก (main) หรือทางเข้าแรกในผัง ; ไม่มี → null */
export function mainEntrance<T extends GeoItem>(items: readonly T[]): T | null {
  return items.find(i => i.type === 'entrance' && i.main) ?? items.find(i => i.type === 'entrance') ?? null
}

function nameOf(it: GeoItem, lang: 'th' | 'en'): string {
  const th = (it.label ?? '').trim()
  const en = (it.label_en ?? '').trim()
  if (lang === 'en' && en) return en
  if (lang === 'th' && th) return th
  const lm = GEO_LANDMARK_OF[it.type]
  if (lm) return GEO_LANDMARK_NAME[lm][lang]
  return lang === 'en' ? en || th : th
}

/**
 * คำบอกทางไปโต๊ะ: โซนที่อยู่ + จุดหมายตาใกล้ที่สุด + ระยะเดินจากทางเข้าหลัก (เส้นตรง ปัดทีละ 5 เมตร)
 * เช่น "อยู่ใน โถงหลัก โซน A · ใกล้ เวที · เดินจากทางเข้าประมาณ 35 เมตร" / "In Main hall · near Stage · about 35 m from the entrance"
 * ส่วนที่ไม่รู้ถูกละไว้ ; ไม่รู้อะไรเลย → ''
 */
export function directionText<T extends GeoItem>(table: Pick<LayoutItem, 'x' | 'y'> & { id?: string }, items: readonly T[], lang: 'th' | 'en' = 'th'): string {
  const parts: string[] = []
  const zone = zoneOf(table, items)
  const zoneName = zone ? nameOf(zone, lang) : ''
  if (zoneName) parts.push(lang === 'en' ? `In ${zoneName}` : `อยู่ใน ${zoneName}`)
  const lm = nearestLandmark(table, items, 10)
  const lmName = lm ? nameOf(lm, lang) : ''
  if (lmName) parts.push(lang === 'en' ? `near ${lmName}` : `ใกล้ ${lmName}`)
  const ent = mainEntrance(items)
  if (ent && ent.id !== table.id) {
    const m = Math.max(5, Math.round(dist(ent, table) / 5) * 5)
    parts.push(lang === 'en' ? `about ${m} m from the entrance` : `เดินจากทางเข้าประมาณ ${m} เมตร`)
  }
  if (lang === 'en' && parts.length > 0 && !zoneName) parts[0] = parts[0].charAt(0).toUpperCase() + parts[0].slice(1)
  return parts.join(' · ')
}

/**
 * ลำดับโต๊ะสำหรับเรียงเลขใหม่:
 * - 'rows'  = แถวจากบนลงล่าง (แถบละ 2 เมตรในมุมมอง) แล้วซ้ายไปขวา
 * - 'stage' = เริ่มจากโต๊ะที่ใกล้กึ่งกลางเวทีที่สุด (ไม่มีเวที = แบบ rows)
 * view = มุมมองที่ใช้ตัดสิน "บน/ซ้าย" (ไม่ส่ง = พิกัดผังตรงๆ)
 */
export function renumberOrder<T extends GeoItem>(tables: readonly T[], mode: 'rows' | 'stage', items: readonly GeoItem[], view?: ViewTransform): T[] {
  const pos = (t: T) => (view ? view.toView({ x: t.x, y: t.y }) : { x: t.x, y: t.y })
  const rows = (a: T, b: T) => {
    const pa = pos(a)
    const pb = pos(b)
    const ba = Math.floor(pa.y / 2)
    const bb = Math.floor(pb.y / 2)
    return ba - bb || pa.x - pb.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  }
  const list = tables.slice()
  const stage = mode === 'stage' ? items.find(i => i.type === 'stage') : undefined
  if (!stage) return list.sort(rows)
  return list.sort((a, b) => {
    const d = dist(a, stage) - dist(b, stage)
    return Math.abs(d) > 1e-6 ? d : rows(a, b)
  })
}

/** ดูดค่าเข้ากริด (grid ≤ 0 = ไม่ดูด) ปัด 3 ตำแหน่ง */
export function snap(v: number, grid: number): number {
  if (!(grid > 0)) return v
  return round3(Math.round(v / grid) * grid)
}

/** ระยะห่างระหว่างกรอบของสองชิ้น (เมตร ; ซ้อนกัน = 0) — ใช้เตือนทางเดินแคบ */
export function clearance(a: ItemGeom, b: ItemGeom): number {
  const A = itemBBox(a)
  const B = itemBBox(b)
  const dx = Math.max(0, Math.max(A.x - (B.x + B.w), B.x - (A.x + A.w)))
  const dy = Math.max(0, Math.max(A.y - (B.y + B.h), B.y - (A.y + A.h)))
  return Math.hypot(dx, dy)
}

/** ชิ้นที่ห่างจาก item น้อยกว่า minM เมตร (ไม่นับตัวเอง โซน อาคาร ข้อความ) */
export function tooClose<T extends GeoItem>(item: T, items: readonly T[], minM = 1): T[] {
  return items.filter(o => o.id !== item.id && !BACKDROP_TYPES.has(o.type) && clearance(item, o) < minM)
}
