// ===== ร้านผังงานแต่ง: รวมโต๊ะ / แยกโต๊ะ (ฟังก์ชันล้วน ; ทดสอบด้วย tools/seat-tests/merge-tables.test.mjs) =====
// supabase-fix-20 (10/12/2569) บอส: "เพิ่มปุ่มรวมโต๊ะด้วย โดยคลิกที่โต๊ะที่จะรวม การรวมโต๊ะได้ต้องเป็นโต๊ะรูปทรงเดียวกัน
//   ส่วนหมายเลขโต๊ะก็จะขึ้นว่า c22,c23 แล้วสามารถกดแยกโต๊ะได้อีกครั้ง แล้วเมนูผังสถานที่ก็ต้องเปลี่ยนไปตามนี้ด้วย"
//   บอสเลือก: ย้ายโต๊ะที่เลือกมาต่อกัน (แยก = กลับที่เดิม) · แต่ละโต๊ะคงเลขที่นั่ง/แขกของตัวเอง · รวมได้หลายโต๊ะ
//
// รวม: โต๊ะ (หรือทั้งกลุ่ม) ที่เลือกเลื่อนไปต่อข้างกลุ่มเดิม ฝั่งที่โต๊ะนั้นอยู่ (โต๊ะยาว = ต่อหัวท้ายชนกัน ;
//   กลม/เหลี่ยม = เว้นที่ให้เก้าอี้ แนวแถวหรือแนวตั้งตามที่โต๊ะนั้นอยู่ — โต๊ะกลมหมุนเท่าไหร่ก็ต่อตรงไปทางโต๊ะนั้นได้) ;
//   ฝั่งนั้นชนโต๊ะ/ของอื่น/ล้นห้อง → ลองอีกฝั่ง แล้วแนวตั้งฉาก ; ไม่มีที่ว่างเลย = ไม่รวม + บอกว่าชนอะไร (ไม่วางซ้อนกัน)
//   กลุ่มที่มีหลายโต๊ะแล้ว = แนวแถวเดิมก่อน แล้วแนวตั้งฉาก ; แต่ละแนวลองต่อข้างโต๊ะทุกตัวในกลุ่ม (แถว / ตัว L / 2×2)
//   แล้วเลือกที่ที่โต๊ะต้องเลื่อนน้อยที่สุด
//   ชนของที่โต๊ะเดิมในกลุ่มก็ชิด/เกยอยู่แล้ว (เช่น แถวข้างทางเดิน ชิดผนัง) ไม่เกินที่เกยอยู่เดิม = ไม่นับว่าชน
//   ของที่นับว่าชน = ทุกอย่างยกเว้นพื้น/โซน/อาคาร/หลังคา/ข้อความ (FLOOR) ; ตำแหน่งก่อนรวมเก็บไว้ใน merge.ox/oy/orot
//   โต๊ะที่ล็อกตำแหน่งไว้ = ไม่ถูกย้าย (เริ่มรวมจากโต๊ะนั้นได้ — โต๊ะหลักไม่ขยับ)
// แยก: โต๊ะกลับตำแหน่ง/มุมเดิม (ห้องเล็กลงจนตำแหน่งเดิมใช้ไม่ได้ = วางที่ขอบห้อง) ; กลุ่มที่เหลือตัวเดียวก็แยกด้วย
import { CHAIR_GAP, chairRadius } from './seatingChairs'
import {
  compareTableCodes, LAYOUT_LIMITS, mergeCodeOf, mergeGroupOf, MERGE_CODE_MAX, syncMerges, tableCode, textLen,
  type LayoutDoc, type LayoutItem, type SeatTableShape,
} from './seating'
import { ITEM_CATALOG } from './seatingItems'

const DEG = Math.PI / 180
const r3 = (n: number) => Math.round(n * 1000) / 1000
function normRot(n: number): number {
  const r = ((n % 360) + 360) % 360
  return r3(r) === 360 ? 0 : r3(r)
}
/** ฐานข้อมูลยังไม่ได้รัน fix-20 (ตัวตรวจผังทิ้งช่อง merge) */
export const FIX20_TEXT = 'ฐานข้อมูลยังไม่รองรับการรวมโต๊ะ — ให้ผู้ดูแลรันไฟล์ supabase-fix-20-seating-merge-tables.sql ใน Supabase ก่อน'
/** ระยะเว้นระหว่างเก้าอี้ของสองโต๊ะที่รวมกัน (เมตร) */
const CHAIR_SPACE = 0.05
/** ชิดกันได้ไม่เกินนี้ (เมตร) ยังไม่นับว่าชน */
const TOUCH = 0.05
/**
 * ของที่โต๊ะวางทับได้ (พื้น/โซน/อาคาร/หลังคา/ข้อความ/ทางเดินในสวน) — นอกนั้นนับว่าชนทั้งหมด
 *   (ทางเดินบ่าวสาว ฟลอร์ อาสน์สงฆ์ ชุดรดน้ำ ซุ้ม โต๊ะของขวัญ ต้นไม้ บ่อน้ำ ทางออก ฯลฯ = ห้ามทับ)
 */
const FLOOR: ReadonlySet<string> = new Set([
  'zone', 'building', 'label', 'road', 'garden-path', 'lawn', 'bouquet-toss', 'tent', 'pavilion', 'canopy', 'room',
  'string-lights', 'umbrella', 'parking', 'playground', 'smoking', 'bridge',
])

export const SHAPE_TH: Record<SeatTableShape, string> = { round: 'โต๊ะกลม', rect: 'โต๊ะยาว', square: 'โต๊ะเหลี่ยม' }
const shapeOf = (t: LayoutItem): SeatTableShape => t.shape ?? 'round'
const codeOf = (t: LayoutItem) => tableCode(t) || 'ไม่มีเลข'

/** ครึ่งความยาวของโต๊ะตามทิศ d (หน่วยเวกเตอร์) */
function halfAlong(t: LayoutItem, d: { x: number; y: number }): number {
  const a = { x: Math.cos(t.rot * DEG), y: Math.sin(t.rot * DEG) }
  const b = { x: -a.y, y: a.x }
  const ca = Math.abs(a.x * d.x + a.y * d.y)
  const cb = Math.abs(b.x * d.x + b.y * d.y)
  if (t.type === 'table' && shapeOf(t) === 'round') return Math.sqrt((t.w / 2 * ca) ** 2 + (t.h / 2 * cb) ** 2)
  return (t.w / 2) * ca + (t.h / 2) * cb
}
/** ที่เว้นให้เก้าอี้ที่ยื่นออกจากขอบโต๊ะ: โต๊ะยาวต่อหัวท้าย (ไม่มีเก้าอี้หัวโต๊ะ) = 0 */
function padOf(t: LayoutItem): number {
  return shapeOf(t) === 'rect' ? 0 : CHAIR_GAP + chairRadius(t) + CHAIR_SPACE
}
/** มุมแกนยาวของโต๊ะ (องศา): โต๊ะยาวที่ตั้ง (ยาว > กว้าง) = มุมโต๊ะ + 90 */
function axisDeg(t: LayoutItem): number {
  return shapeOf(t) === 'rect' && t.h > t.w ? t.rot + 90 : t.rot
}

// ----- ชนกันไหม (กล่องหมุนได้ ; โต๊ะกลม = วงกลม) -----
interface Box { x: number; y: number; a: number; hw: number; hh: number; r: number | null }
/** โต๊ะรวมที่เก้าอี้: กลม/เหลี่ยม = รอบตัว ; โต๊ะยาว = ด้านยาวสองข้าง (หัวท้ายไม่มีเก้าอี้) ; ของอื่น = ตัวมันเอง */
function boxOf(t: LayoutItem): Box {
  const b: Box = { x: t.x, y: t.y, a: t.rot * DEG, hw: t.w / 2, hh: t.h / 2, r: null }
  if (t.type !== 'table') return b
  const pad = CHAIR_GAP + chairRadius(t) + CHAIR_SPACE
  const s = shapeOf(t)
  if (s === 'round' && Math.abs(t.w - t.h) < 1e-6) return { ...b, r: t.w / 2 + pad }
  if (s === 'rect') return t.w >= t.h ? { ...b, hh: b.hh + pad } : { ...b, hw: b.hw + pad }
  return { ...b, hw: b.hw + pad, hh: b.hh + pad }
}
/** เกยกันลึกเท่าไหร่ (เมตร ; ≤ 0 = ไม่แตะกัน) */
function depth(p: Box, q: Box): number {
  if (p.r !== null && q.r !== null) return p.r + q.r - Math.hypot(p.x - q.x, p.y - q.y)
  if (p.r !== null || q.r !== null) {
    // วงกลมกับกล่อง: จุดในกล่องที่ใกล้ศูนย์กลางวงกลมที่สุด
    const c = p.r !== null ? p : q
    const b = p.r !== null ? q : p
    const dx = c.x - b.x
    const dy = c.y - b.y
    const lx = dx * Math.cos(b.a) + dy * Math.sin(b.a)
    const ly = -dx * Math.sin(b.a) + dy * Math.cos(b.a)
    const nx = Math.max(-b.hw, Math.min(b.hw, lx))
    const ny = Math.max(-b.hh, Math.min(b.hh, ly))
    if (nx === lx && ny === ly) return (c.r as number) + Math.min(b.hw - Math.abs(lx), b.hh - Math.abs(ly))
    return (c.r as number) - Math.hypot(lx - nx, ly - ny)
  }
  const ext = (b: Box, ux: number, uy: number) =>
    b.hw * Math.abs(Math.cos(b.a) * ux + Math.sin(b.a) * uy) + b.hh * Math.abs(-Math.sin(b.a) * ux + Math.cos(b.a) * uy)
  let min = Infinity
  for (const a of [p.a, p.a + Math.PI / 2, q.a, q.a + Math.PI / 2]) {
    const ux = Math.cos(a)
    const uy = Math.sin(a)
    min = Math.min(min, ext(p, ux, uy) + ext(q, ux, uy) - Math.abs((p.x - q.x) * ux + (p.y - q.y) * uy))
  }
  return min
}
/** เกยที่ยอมให้ตามที่โต๊ะเดิมเกยอยู่แล้ว ไม่เกินนี้ (เมตร) — มากกว่านี้ต้องจัดผังใหม่ */
const PRE_OVERLAP_MAX = 0.1
/** ระยะที่ล้นขอบห้อง (เมตร ; 0 = อยู่ในห้องทั้งตัว) */
function overflow(t: LayoutItem, room: LayoutDoc['room']): number {
  const ex = halfAlong(t, { x: 1, y: 0 })
  const ey = halfAlong(t, { x: 0, y: 1 })
  return Math.max(0, ex - t.x, t.x + ex - room.w, ey - t.y, t.y + ey - room.d)
}
function obstacleName(t: LayoutItem): string {
  if (t.type === 'table') return `โต๊ะ ${codeOf(t)}`
  return (t.label ?? '').trim() || ITEM_CATALOG[t.type]?.th || 'ของในผัง'
}
/** มุมเท่ากันไหม (แกนเดียวกัน ไม่สนทิศ) */
const sameAxis = (a: number, b: number) => Math.abs(Math.sin((a - b) * DEG)) < 1e-6

/** โต๊ะนี้รวมกับโต๊ะนั้นได้ไหม (ไม่ดูที่ว่างรอบโต๊ะ — ดูที่ mergeTables) — ได้ = null ; ไม่ได้ = ข้อความไทย */
export function mergeBlock(doc: Pick<LayoutDoc, 'items'>, baseId: string, addId: string): string | null {
  const base = doc.items.find(x => x.id === baseId)
  const add = doc.items.find(x => x.id === addId)
  if (!base || base.type !== 'table' || !add || add.type !== 'table') return 'ไม่พบโต๊ะ — โหลดหน้าใหม่แล้วลองอีกครั้ง'
  if (baseId === addId) return 'เลือกโต๊ะอื่นที่จะรวม'
  const gA = mergeGroupOf(doc.items, baseId)
  if (gA.some(t => t.id === addId)) return `โต๊ะ ${codeOf(add)} รวมอยู่กับโต๊ะนี้แล้ว`
  if (shapeOf(base) !== shapeOf(add)) {
    return `รวมได้เฉพาะโต๊ะทรงเดียวกัน — ${codeOf(base)} เป็น${SHAPE_TH[shapeOf(base)]} แต่ ${codeOf(add)} เป็น${SHAPE_TH[shapeOf(add)]}`
  }
  const gB = mergeGroupOf(doc.items, addId)
  const lockedT = gB.find(t => t.locked)
  if (lockedT) return `โต๊ะ ${codeOf(lockedT)} ล็อกตำแหน่งไว้ — ย้ายมาต่อไม่ได้ (ปลดล็อกที่เมนูผังสถานที่ หรือเริ่มรวมจากโต๊ะนั้นแทน)`
  const joined = [...gA, ...gB].map(t => tableCode(t) || '?').join(',')
  if (textLen(joined) > MERGE_CODE_MAX) return `รวมโต๊ะมากเกินไป (รหัสรวมยาวเกิน ${MERGE_CODE_MAX} ตัวอักษร)`
  return null
}

/**
 * รวมโต๊ะ addId (และกลุ่มของมัน) เข้ากับกลุ่มของ baseId — ย้ายโต๊ะที่เพิ่มมาต่อข้างกลุ่ม (ฝั่งที่มันอยู่ก่อน)
 * คืน doc ใหม่ (รหัสรวมคำนวณแล้ว) หรือ error ภาษาไทย (ไม่ย้ายอะไร)
 * ignore = ชิ้นที่ไม่นับว่าชน (รวมที่เลือกหลายตัว: โต๊ะที่เลือกไว้ซึ่งจะย้ายมาต่อเหมือนกัน)
 */
export function mergeTables(
  doc: LayoutDoc, baseId: string, addId: string, ignore?: ReadonlySet<string>,
): { doc: LayoutDoc } | { error: string } {
  const block = mergeBlock(doc, baseId, addId)
  if (block) return { error: block }
  const base = doc.items.find(x => x.id === baseId) as LayoutItem
  const add = doc.items.find(x => x.id === addId) as LayoutItem
  const gA = mergeGroupOf(doc.items, baseId)
  const gB = mergeGroupOf(doc.items, addId).slice().sort((p, q) => compareTableCodes(tableCode(p), tableCode(q)))
  const g = gA.length >= 2 && base.merge ? base.merge.g : base.id
  const anchor = gA.find(t => t.id === g) ?? base
  const rect = shapeOf(anchor) === 'rect'
  const center = (list: LayoutItem[]) => ({
    x: list.reduce((s, t) => s + t.x, 0) / list.length,
    y: list.reduce((s, t) => s + t.y, 0) / list.length,
  })
  const cB = center(gB)

  // แนวที่จะต่อ: โต๊ะยาว = แกนยาว ; กลุ่มที่มีแถวแล้ว = แนวแถวเดิม ; กลม/เหลี่ยมตัวเดียว = แกนที่ตรงกับทิศของโต๊ะที่เพิ่ม (อีกแกนสำรอง)
  const along = (deg: number, v: { x: number; y: number }) => Math.abs(Math.cos(deg * DEG) * v.x + Math.sin(deg * DEG) * v.y)
  const circle = shapeOf(anchor) === 'round' && Math.abs(anchor.w - anchor.h) < 1e-6
  // แกนที่ลองได้: โต๊ะกลม = แกนห้อง (0/90) ด้วย (หมุนโต๊ะกลมแค่ย้ายเก้าอี้ ตัวโต๊ะเหมือนเดิม)
  const base0 = circle ? [anchor.rot, anchor.rot + 90, 0, 90] : [anchor.rot, anchor.rot + 90]
  const v = { x: cB.x - anchor.x, y: cB.y - anchor.y }
  const byAlign = (list: number[], dir: { x: number; y: number }) => list.slice().sort((a, b) => along(b, dir) - along(a, dir))
  let axes: number[]
  if (rect) axes = [axisDeg(anchor)]
  else if (gA.length >= 2) {
    // กลุ่มที่มีแถวแล้ว = ต่อแนวเดิมก่อน ; ไม่มีที่ = แนวตั้งฉาก (ต่อเป็นตัว L / 2×2)
    let far = anchor
    let fd = 0
    for (const t of gA) {
      const dd = Math.hypot(t.x - anchor.x, t.y - anchor.y)
      if (dd > fd) { fd = dd; far = t }
    }
    const row = { x: (far.x - anchor.x) / (fd || 1), y: (far.y - anchor.y) / (fd || 1) }
    const r0 = fd > 1e-6 ? base0.find(a => along(a, row) > 0.999) ?? Math.atan2(row.y, row.x) / DEG : anchor.rot
    axes = [r0, r0 + 90]
  } else {
    // ตัวเดียว: แกนที่ตรงกับทิศของโต๊ะที่เพิ่มที่สุดก่อน ; โต๊ะกลม = ลองตรงไปหาโต๊ะนั้นด้วย
    axes = byAlign(base0, v)
    if (circle && Math.hypot(v.x, v.y) > 1e-6) axes.splice(1, 0, Math.atan2(v.y, v.x) / DEG)
  }
  axes = axes.filter((a, i) => axes.findIndex(b => sameAxis(a, b)) === i)

  // โต๊ะที่เพิ่มหมุนตามโต๊ะหลัก (โต๊ะยาว = แกนยาวขนานกัน)
  const turned = gB.map(t => ({ ...t, rot: normRot(rect ? axisDeg(anchor) - (t.h > t.w ? 90 : 0) : anchor.rot) }))
  const moving = new Set([...gA, ...gB].map(t => t.id))
  const others = doc.items.filter(t => !moving.has(t.id) && !ignore?.has(t.id) && !FLOOR.has(t.type))
  const slack = Math.max(0.01, ...gA.map(t => overflow(t, doc.room)))
  // เกยที่มีอยู่แล้ว: โต๊ะเดิมในกลุ่มเกยของชิ้นนั้นอยู่เท่าไหร่ = โต๊ะที่ต่อเกยได้เท่านั้น ;
  //   ผังที่ทุกโต๊ะชิดกันนิดหน่อยอยู่แล้ว (เกยไม่เกิน PRE_OVERLAP_MAX) = ยอมเท่าที่เกยมากสุด
  const boxes = new Map(others.map(o => [o.id, boxOf(o)]))
  let glob = 0
  for (const t of [...gA, ...gB]) {
    const p = boxOf(t)
    for (const o of others) glob = Math.max(glob, depth(p, boxes.get(o.id) as Box))
  }
  glob = Math.min(PRE_OVERLAP_MAX, glob)
  const allow = new Map(others.map(o => {
    const q = boxes.get(o.id) as Box
    return [o.id, Math.max(TOUCH, glob + 0.01, ...gA.map(t => depth(boxOf(t), q) + 0.01))]
  }))

  type Try = { list: LayoutItem[] } | { why: string }
  /** ต่อตามแนว ang ทาง dir ต่อจากโต๊ะในกลุ่มที่อยู่แนวเดียวกับ origin (โต๊ะตัวเดียว = ต่อจากตัวมันเอง) */
  const attempt = (ang: number, dir: 1 | -1, origin: LayoutItem): Try => {
    const d = { x: Math.cos(ang * DEG), y: Math.sin(ang * DEG) }
    const proj = (t: { x: number; y: number }) => (t.x - origin.x) * d.x + (t.y - origin.y) * d.y
    const perp = (t: { x: number; y: number }) => -(t.x - origin.x) * d.y + (t.y - origin.y) * d.x
    const lane = gA.filter(t => Math.abs(perp(t)) < 0.3)
    let hi = -Infinity
    let lo = Infinity
    for (const t of lane) {
      const ext = halfAlong(t, d) + padOf(t)
      hi = Math.max(hi, proj(t) + ext)
      lo = Math.min(lo, proj(t) - ext)
    }
    let edge = dir === 1 ? hi : lo
    const list = turned.map(t => {
      const half = halfAlong(t, d) + padOf(t)
      const s = edge + dir * half
      edge = s + dir * half
      return { ...t, x: r3(origin.x + s * d.x), y: r3(origin.y + s * d.y) }
    })
    if (list.some(t => overflow(t, doc.room) > slack + 1e-9)) return { why: 'ล้นขอบห้อง' }
    for (const t of list) {
      const p = boxOf(t)
      const hit = others.find(o => depth(p, boxes.get(o.id) as Box) > (allow.get(o.id) as number))
      if (hit) return { why: `ชน${obstacleName(hit)}` }
      const mate = gA.find(o => !lane.includes(o) && depth(p, boxOf(o)) > Math.max(TOUCH, glob + 0.01))
      if (mate) return { why: `ชนโต๊ะ ${codeOf(mate)}` }
    }
    return { list }
  }
  let placed: LayoutItem[] | null = null
  let why = ''
  const cA = center(gA)
  // กลุ่มหลายโต๊ะ: ต่อข้างโต๊ะตัวไหนก็ได้ในกลุ่ม → ในแนวแรกที่มีที่ เลือกที่ที่โต๊ะต้องเลื่อนน้อยที่สุด (เสมอกัน = ตามลำดับที่ลอง)
  const origins = gA.length >= 2 ? [anchor, ...gA.filter(t => t !== anchor)] : [anchor]
  for (const ang of axes) {
    let best = Infinity
    const d = { x: Math.cos(ang * DEG), y: Math.sin(ang * DEG) }
    // ฝั่งที่โต๊ะที่เพิ่มอยู่ก่อน (เทียบกึ่งกลางกลุ่มเดิม) ลองก่อน
    const pref: 1 | -1 = (cB.x - cA.x) * d.x + (cB.y - cA.y) * d.y < -1e-9 ? -1 : 1
    for (const origin of origins) {
      for (const dir of [pref, -pref as 1 | -1]) {
        const r = attempt(ang, dir, origin)
        if (!('list' in r)) {
          if (!why && origin === anchor) why = r.why
          continue
        }
        const c = center(r.list)
        const dist = Math.hypot(c.x - cB.x, c.y - cB.y)
        if (dist < best - 1e-6) { best = dist; placed = r.list }
        if (gA.length < 2) break
      }
      if (placed && gA.length < 2) break
    }
    if (placed) break
  }
  if (!placed) {
    return { error: `ต่อโต๊ะ ${codeOf(add)} ข้างโต๊ะ ${codeOf(base)} ไม่ได้ — ${why} · ย้ายโต๊ะให้มีที่ว่างที่เมนูผังสถานที่ก่อน แล้วค่อยรวม` }
  }
  const before = new Map(doc.items.map(t => [t.id, t]))
  const next = new Map<string, LayoutItem>()
  for (const t of gA) {
    next.set(t.id, { ...t, merge: t.merge && gA.length >= 2 ? { ...t.merge, g } : { g, ox: t.x, oy: t.y, orot: t.rot, code: '' } })
  }
  for (const t of placed) {
    const orig = before.get(t.id) as LayoutItem
    const keep = orig.merge && gB.length >= 2 ? orig.merge : null
    next.set(t.id, { ...t, merge: keep ? { ...keep, g } : { g, ox: orig.x, oy: orig.y, orot: orig.rot, code: '' } })
  }
  return { doc: { ...doc, items: syncMerges(doc.items.map(t => next.get(t.id) ?? t)) } }
}

/** โต๊ะที่จะถูกแยกจริง (ids + โต๊ะที่เหลือตัวเดียวในกลุ่ม) */
function splitSet(doc: LayoutDoc, ids: readonly string[]): Set<string> {
  const out = new Set(ids.filter(id => doc.items.some(t => t.id === id && t.type === 'table' && t.merge)))
  if (out.size === 0) return out
  const left = new Map<string, number>()
  for (const t of doc.items) if (t.type === 'table' && t.merge && !out.has(t.id)) left.set(t.merge.g, (left.get(t.merge.g) ?? 0) + 1)
  for (const t of doc.items) if (t.type === 'table' && t.merge && !out.has(t.id) && (left.get(t.merge.g) ?? 0) < 2) out.add(t.id)
  return out
}
/** ตำแหน่งก่อนรวม — ห้องเล็กลงจนตำแหน่งเดิมเกินระยะที่ผังรับได้ = วางที่ขอบห้อง */
function backPos(t: LayoutItem, room: LayoutDoc['room']): { x: number; y: number; rot: number } {
  const m = t.merge as NonNullable<LayoutItem['merge']>
  const fit = (v: number, max: number) => (v >= -LAYOUT_LIMITS.margin && v <= max + LAYOUT_LIMITS.margin ? v : Math.min(max, Math.max(0, v)))
  return { x: fit(m.ox, room.w), y: fit(m.oy, room.d), rot: m.orot }
}

/** แยกได้ไหม: โต๊ะที่ต้องย้ายกลับแต่ล็อกตำแหน่งไว้ = ข้อความไทย ; ได้ = null */
export function splitBlock(doc: LayoutDoc, ids: readonly string[]): string | null {
  for (const id of Array.from(splitSet(doc, ids))) {
    const t = doc.items.find(x => x.id === id)
    if (!t || !t.locked || !t.merge) continue
    const b = backPos(t, doc.room)
    if (b.x !== t.x || b.y !== t.y || b.rot !== t.rot) return `โต๊ะ ${codeOf(t)} ล็อกตำแหน่งไว้ — ปลดล็อกที่เมนูผังสถานที่ก่อน แล้วค่อยแยกโต๊ะ`
  }
  return null
}

/** แยกโต๊ะ ids ออกจากกลุ่ม (กลับตำแหน่ง/มุมเดิม) ; กลุ่มที่เหลือตัวเดียวก็แยกด้วย */
export function splitTables(doc: LayoutDoc, ids: readonly string[]): LayoutDoc {
  const out = splitSet(doc, ids)
  if (out.size === 0) return doc
  const items = doc.items.map(t => {
    if (!out.has(t.id) || !t.merge) return t
    const back: LayoutItem = { ...t, ...backPos(t, doc.room) }
    delete back.merge
    return back
  })
  return { ...doc, items: syncMerges(items) }
}

/** แยกทั้งกลุ่มของโต๊ะนี้ */
export function splitGroup(doc: LayoutDoc, tableId: string): LayoutDoc {
  return splitTables(doc, mergeGroupOf(doc.items, tableId).map(t => t.id))
}

/** รหัสรวมของกลุ่มถ้ารวมโต๊ะเหล่านี้ (ไว้แสดงก่อนกด) */
export function previewMergeCode(doc: Pick<LayoutDoc, 'items'>, ids: readonly string[]): string {
  const seen = new Set<string>()
  const list: LayoutItem[] = []
  for (const id of ids) for (const t of mergeGroupOf(doc.items, id)) if (!seen.has(t.id)) { seen.add(t.id); list.push(t) }
  return mergeCodeOf(list)
}

/**
 * รวมโต๊ะที่เลือกหลายตัว (เมนูผังสถานที่) — โต๊ะหลัก = ตัวที่ล็อกไว้ > ตัวที่รวมกลุ่มอยู่แล้ว > ตัวที่เลือกก่อน
 *   (กลุ่มที่มีอยู่แล้วไม่ถูกย้ายไปหาโต๊ะเดี่ยว) ; ตัวอื่นต่อเข้าไปทีละตัวตามลำดับที่เลือก ; ตัวไหนไม่ได้ = ไม่รวมเลย + บอกเหตุผล
 */
export function mergeSelected(doc: LayoutDoc, ids: readonly string[]): { doc: LayoutDoc; baseId: string } | { error: string } {
  const tables = ids.map(id => doc.items.find(t => t.id === id && t.type === 'table')).filter((t): t is LayoutItem => !!t)
  if (tables.length < 2) return { error: 'เลือกโต๊ะอย่างน้อย 2 ตัว' }
  const base = tables.find(t => t.locked) ?? tables.find(t => mergeGroupOf(doc.items, t.id).length >= 2) ?? tables[0]
  // ต่อตัวที่ใกล้โต๊ะหลักก่อน (แถวเรียงตามที่เห็น ไม่ใช่ตามลำดับที่แตะ) ; โต๊ะที่เลือกไว้ไม่นับว่าชนกันเอง (จะย้ายมาต่อเหมือนกัน)
  const rest = tables.filter(t => t.id !== base.id).sort((p, q) => Math.hypot(p.x - base.x, p.y - base.y) - Math.hypot(q.x - base.x, q.y - base.y))
  const ignore = new Set(tables.flatMap(t => mergeGroupOf(doc.items, t.id).map(x => x.id)))
  let next = doc
  for (const t of rest) {
    if (mergeGroupOf(next.items, base.id).some(x => x.id === t.id)) continue
    const r = mergeTables(next, base.id, t.id, ignore)
    if ('error' in r) return { error: r.error }
    next = r.doc
  }
  return { doc: next, baseId: base.id }
}
