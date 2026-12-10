// ===== ร้านผังงานแต่ง: ผัง 3 มิติ (ปุ่ม "ดู 3 มิติ") — ตัวสร้างฉาก + คณิตกล้อง + ตัดชิ้น + วางป้าย (ฟังก์ชันล้วน ไม่แตะ DOM) =====
// บอสเลือก 07/12/2569: ผังหลัก = แบบ 1 (2 มิติสีสันชัด) + ปุ่มดู 3 มิติแบบ 3 → ไฟล์นี้คือแบบ 3 ที่บอสอนุมัติ (ตัวอย่าง persp3d/template.html)
//   ย้ายมาเป็นโค้ดของแอป: ฉาก = ข้อความ HTML/SVG (CSS 3D ล้วน ไม่มีไลบรารี) ; ตัวขับ (กล้อง/นิ้ว/ป้ายบนจอ) อยู่ใน components/seating/map3d/engine.ts
// - ข้อมูลชุดเดียวกับผัง 2 มิติ: หน้าแขก = seat_pub_event.map (ของที่ร้านซ่อนจากแขกไม่มีมาแต่แรก ; pub:false ที่หลุดมาก็ซ่อน, ไม่มีเตา, ไม่มีชื่อแขก)
//   หลังร้าน = LayoutDoc ทั้งผัง (รวมของที่ซ่อนจากแขก) ไม่มีโต๊ะเน้น
// - ทิศเริ่มต้นของกล้อง = view_rot ของผัง (มองจากทางเข้า เหมือนผัง 2 มิติ) + เอียงเล็กน้อยให้เห็นความลึก
// - ทุกข้อความจากผัง (ชื่อโซน/ของ/รหัสโต๊ะ) ผ่าน esc() ก่อนต่อเป็น HTML ; สีจากผังรับเฉพาะ #RRGGBB ; ตัวเลขที่ไม่ใช่ตัวเลขจริง = 0
// - ประสิทธิภาพ (มือถือเก่า/ในแอป LINE): ด้านที่หันหนีกล้องซ่อนทั้งชุด (dN/dS/dE/dW), ระยะไกลเก้าอี้แบนบนพื้น (lod0),
//   ชิ้นนอกจอไม่วาด (cullOff), ความคมของภาพ 3 ระดับคงที่ เปลี่ยนเฉพาะตอนข้ามระดับ (pickLevel มีช่วงกันสลับไปมา)
// ไฟล์นี้ไม่มี import ตอนรัน (ใช้แค่ import type) — tools/seat-tests/map3d.test.mjs โหลดตรงด้วย Node
//   แคตตาล็อกของ + ตำแหน่งเก้าอี้รับเข้ามาทาง deps (ITEM_CATALOG / chairSlots / chairRadius ของจริง — ไม่มีสำเนาให้ต่างกัน)
import type { LayoutItem, SeatPublicItem } from './seating'

const RAD = Math.PI / 180

// ---------------------------------------------------------------------------
// ข้อมูลเข้า
// ---------------------------------------------------------------------------
export type Map3dSourceItem = LayoutItem | SeatPublicItem
export interface Map3dCatalogEntry {
  th: string; category: string; pub: boolean; named: boolean
  /** ปุ่ม "อยู่ตรงไหน" ที่ของชนิดนี้นับเป็น (ห้องน้ำ/อาหาร/…) — 08/12/2569 เน้นในผัง 3 มิติ */
  landmark?: string | null
}
export interface Map3dChairSlot { key: string; x: number; y: number }
export interface Map3dChairItem { type?: string; shape?: string; seats?: number; w: number; h: number }
export interface Map3dDeps {
  catalog: Readonly<Record<string, Map3dCatalogEntry | undefined>>
  chairSlots: (item: Map3dChairItem) => readonly Map3dChairSlot[]
  chairRadius: (item: Map3dChairItem) => number
}
export interface Map3dInput {
  room: { w: number; d: number }
  viewRot: number
  items: readonly Map3dSourceItem[]
  /** guest = หน้าแขก (ของ pub:false ซ่อน, ไม่มีเตา) ; staff = หลังร้าน (ทุกชิ้น) */
  mode: 'guest' | 'staff'
  /** โต๊ะที่เน้น (หน้าแขก) */
  highlightId?: string | null
  /** ป้ายหมุดแทน "โต๊ะของคุณ · รหัส" (หน้า QR โต๊ะ = "โต๊ะ A21") */
  highlightLabel?: string | null
  /** ที่นั่งของแขกเอง (รหัสเก้าอี้ + เลข) — เก้าอี้สีแดง + ป้ายเลขที่นั่ง */
  chairs?: readonly { key: string; label: string }[] | null
  /** 09/12/2569 เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว (หน้าแขก, โต๊ะที่เน้นเท่านั้น) — ป้าย "เลข ชื่อ" ที่เก้าอี้ของเขา */
  mates?: readonly { name: string; chairs: readonly { key: string; label: string }[] }[] | null
}

/** ของในฉาก (อ่านแล้ว ตัวเลขจริงทุกช่อง) */
export interface Item3d {
  i: number; id: string; type: string
  x: number; y: number; w: number; h: number; rot: number
  label: string; name: string; code: string
  shape: string; role: string; seats: number; stoves: number; color: string | null; main: boolean
  /** 10/12/2569 รวมโต๊ะ (fix-20): ป้ายรหัสรวม "C22,C23" ที่กลางกลุ่ม (mx,my) บนโต๊ะหลัก ; โต๊ะอื่นในกลุ่ม = '' (ไม่มีป้าย) ; ไม่ได้รวม = ไม่มีช่องนี้ */
  mcode?: string; mx?: number; my?: number
}

const fin = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const HEX_RE = /^#[0-9a-fA-F]{6}$/

/** อ่านของในผังเป็นของในฉาก — ข้อมูลเสีย (ไม่มีชนิด/ขนาด ≤ 0) ข้ามไป ; หน้าแขกซ่อน pub:false และไม่มีเตา */
export function normalizeItems(input: Pick<Map3dInput, 'items' | 'mode'>): Item3d[] {
  const out: Item3d[] = []
  /** out[k] มาจาก input.items[srcIdx[k]] */
  const srcIdx: number[] = []
  for (let si = 0; si < input.items.length; si++) {
    const src = input.items[si]
    const o = src as unknown as Record<string, unknown>
    if (!o || typeof o !== 'object') continue
    const type = str(o.type)
    const w = fin(o.w)
    const h = fin(o.h)
    if (!type || !(w > 0) || !(h > 0)) continue
    if (input.mode === 'guest' && o.pub === false) continue
    const isTable = type === 'table'
    const num = o.num
    const code = !isTable ? ''
      : str(o.code) || (typeof num === 'number' && Number.isFinite(num) ? `${str(o.prefix)}${num}` : '') || str(o.name).trim()
    const seats = Math.max(0, Math.min(60, Math.floor(fin(o.seats))))
    const color = str(o.color)
    srcIdx.push(si)
    out.push({
      i: out.length, id: str(o.id), type,
      x: fin(o.x), y: fin(o.y), w, h, rot: fin(o.rot),
      label: str(o.label).trim(), name: str(o.name).trim(), code,
      shape: str(o.shape), role: str(o.role), seats,
      stoves: input.mode === 'guest' ? 0 : Math.max(0, Math.min(12, Math.floor(fin(o.stoves)))),
      color: HEX_RE.test(color) ? color : null, main: o.main === true,
    })
  }
  // 10/12/2569 รวมโต๊ะ (fix-20): กลุ่มที่มี ≥ 2 โต๊ะ = ป้ายเดียว "C22,C23" กลางกลุ่ม (หน้าแขกไม่มี merge — ไม่เปลี่ยน)
  const groups = new Map<string, Item3d[]>()
  out.forEach((it, k) => {
    if (it.type !== 'table') return
    const m = (input.items[srcIdx[k]] as unknown as { merge?: { g?: unknown; code?: unknown } }).merge
    const g = m && typeof m === 'object' ? str(m.g) : ''
    if (!g || !str(m?.code)) return
    const list = groups.get(g)
    if (list) list.push(it)
    else groups.set(g, [it])
  })
  for (const [g, list] of Array.from(groups.entries())) {
    if (list.length < 2) continue
    // โต๊ะในกลุ่มถูกลากแยกไปไกล (ผังสถานที่) = ไม่ใช้ป้ายเดียว (ป้ายกลางกลุ่มจะลอยไปอยู่ข้างโต๊ะอื่น) — ต่างคนต่างป้ายเดิม
    const reach = (t: Item3d) => Math.max(t.w, t.h) / 2 + 0.9
    const apart = list.some(t => list.every(o => o === t || Math.hypot(o.x - t.x, o.y - t.y) > reach(o) + reach(t) + 0.3))
    if (apart) continue
    // ป้ายรวมอยู่บนโต๊ะที่มีป้ายรหัสจริง (โต๊ะบ่าวสาว/โต๊ะไม่มีเลข ไม่มีป้ายรหัส) — โต๊ะหลักก่อน ; ไม่มีสักตัว = ต่างคนต่างป้ายเดิม
    const can = (t: Item3d) => t.role !== 'head' && t.code !== ''
    const head = list.find(t => t.id === g && can(t)) ?? list.find(can)
    if (!head) continue
    const src = input.items[srcIdx[head.i]] as unknown as { merge: { code: string } }
    const mx = list.reduce((a, t) => a + t.x, 0) / list.length
    const my = list.reduce((a, t) => a + t.y, 0) / list.length
    for (const t of list) {
      if (t === head) { t.mcode = src.merge.code; t.mx = mx; t.my = my }
      else if (can(t)) t.mcode = ''
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// สี / พื้น
// ---------------------------------------------------------------------------
/** ทิศแสง (คงที่ในโลก) และเงาเรียบบนพื้น (เมตรต่อความสูง 1 เมตร) */
const SUN: [number, number] = (() => { const x = -0.45, y = 0.89, l = Math.hypot(x, y); return [x / l, y / l] })()
const SHADOW: [number, number] = [-SUN[0] * 0.45, -SUN[1] * 0.45]

function hex2rgb(h: string): number[] {
  const s = h.replace('#', '')
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]
}
/** สีเข้ม/อ่อนลง f เท่า — ผลเป็น #RRGGBB (ส่งต่อเข้า shade/sideCol ได้อีก ; ตัวอย่างเดิมคืน rgb() แล้วด้านข้างคานอาคาร/ประตูกลายเป็นสีเสีย) */
export function shade(h: string, f: number): string {
  const c = hex2rgb(h).map(v => Math.max(0, Math.min(255, Math.round((Number.isFinite(v) ? v : 128) * f))))
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase()
}
/** สีด้านข้างตามทิศที่หันเทียบกับแสง (ด้านรับแสงสว่างกว่า) — n = เวกเตอร์ตั้งฉากในพิกัดของชิ้น */
function sideCol(h: string, nx: number, ny: number, rot: number): string {
  const c = Math.cos(rot * RAD), s = Math.sin(rot * RAD)
  const wx = nx * c - ny * s, wy = nx * s + ny * c
  return shade(h, 0.8 + 0.15 * (wx * SUN[0] + wy * SUN[1]))
}

export interface CatColor { top?: string; side?: string; mc: string; mk: string }
/** หมวดของ (สี + รูปเครื่องหมายบนป้าย/คำอธิบายสี — แยกได้ด้วยรูปทรง ไม่ใช่สีอย่างเดียว) */
export const CC: Record<string, CatColor> = {
  ceremony: { top: '#F7BACA', side: '#D9789A', mc: '#D9467A', mk: 'c-diamond' },
  food: { top: '#FFD68C', side: '#E59F38', mc: '#D97706', mk: 'c-circle' },
  desk: { top: '#DACEF8', side: '#8E78D4', mc: '#7C5CD6', mk: 'c-square' },
  facility: { top: '#BFE3DE', side: '#4E9C95', mc: '#2F8F86', mk: 'c-tri' },
  av: { top: '#CDD2DA', side: '#7D8694', mc: '#4B5563', mk: 'c-square' },
  structure: { top: '#E9DCC4', side: '#C4AE86', mc: '#B5532F', mk: 'c-house' },
  water: { mc: '#2F7FC0', mk: 'c-wave' },
  other: { top: '#E6DED4', side: '#B8AB9C', mc: '#6F6358', mk: 'c-square' },
}
const ccOf = (cat: string): CatColor => CC[cat] ?? CC.other

export type Surface = 'parking' | 'lawn' | 'bank' | 'hall' | 'gravel' | 'path' | 'plain'
interface SurfStyle { fill: string; stroke: string; paint: string; po: number }
/** พื้นโซน: ลานจอดรถ < หญ้า < กระเบื้องในอาคาร < พื้นปูน < กรวด ≈ ทางเดิน (ความสว่าง) + ลายต่างกัน */
const SURF: Record<Surface, SurfStyle> = {
  parking: { fill: 'url(#m3d-park)', stroke: '#6E6B66', paint: '#FFFFFF', po: 0.8 },
  lawn: { fill: 'url(#m3d-lawn)', stroke: '#4F8F3A', paint: '#1F4417', po: 0.5 },
  bank: { fill: 'url(#m3d-bank)', stroke: '#4F8F3A', paint: '#1F4417', po: 0.5 },
  hall: { fill: 'url(#m3d-hall)', stroke: '#B97A45', paint: '#6A280C', po: 0.5 },
  gravel: { fill: 'url(#m3d-gravel)', stroke: '#C2AB7E', paint: '#5E431B', po: 0.55 },
  path: { fill: 'url(#m3d-path)', stroke: '#AEB5BD', paint: '#3F4852', po: 0.6 },
  plain: { fill: '#E2DACB', stroke: '#C4B89F', paint: '#4A3B28', po: 0.55 },
}
export const TABLE_COL = { top: '#FFFFFF', line: '#5B4630', side: '#DCD2C0', seat: '#A8733F', back: '#7E522B', flat: '#8E6236' }
const MINE_SEAT = '#E5484D', MINE_BACK = '#B91C1C', MINE_FLAT = '#C81E1E'
const SURF_KEYS: readonly [string, Surface][] = [
  ['ลานจอดรถ', 'parking'], ['จอดรถ', 'parking'], ['สนามหญ้า', 'lawn'], ['หญ้า', 'lawn'], ['คันดิน', 'bank'], ['ตลิ่ง', 'bank'],
  ['โถง', 'hall'], ['ในอาคาร', 'hall'], ['ห้องจัดเลี้ยง', 'hall'], ['ทางเดิน', 'path'], ['หลังร้าน', 'path'], ['กรวด', 'gravel'], ['ลาน', 'gravel'],
]
/** ชนิดพื้นของโซนจากชื่อโซน (คำที่เจอก่อนชนะ ; ตำแหน่งเดียวกัน = คำยาวกว่าชนะ) */
export function surfaceOf(label: string): Surface {
  const s = label || ''
  let best: Surface | null = null, bi = 1e9, bl = 0
  for (const [k, v] of SURF_KEYS) {
    const i = s.indexOf(k)
    if (i >= 0 && (i < bi || (i === bi && k.length > bl))) { best = v; bi = i; bl = k.length }
  }
  return best ?? 'plain'
}
/** ชื่อสั้นสำหรับป้าย: ตัดวงเล็บ คำอธิบายหลังขีด และส่วนต่อท้ายหลัง + */
export function shortLabel(s: string): string {
  return (s || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+[–-]\s.*$/, '').replace(/\s+\+\s.*$/, '').trim()
}
export function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
}
/** ประมาณความกว้างข้อความไทย (เมตร) ที่ขนาดตัวอักษร f เมตร — สระบน/ล่าง วรรณยุกต์ไม่กินที่ */
export const textW = (s: string, f: number): number => s.replace(/[ัิ-ฺ็-๎]/g, '').length * 0.64 * f

// ---------------------------------------------------------------------------
// ตัวช่วยสร้าง HTML (หน่วยเมตร → calc(var(--m) * n))
// ---------------------------------------------------------------------------
const r3 = (n: number): number => Math.round(n * 1000) / 1000
const M = (v: number): string => (v === 0 ? '0px' : 'calc(var(--m)*' + r3(v) + ')')
const T3 = (x: number, y: number, z: number): string => 'translate3d(' + M(x) + ',' + M(y) + ',' + M(z) + ')'
/** หน้า 1 แผ่น (<i class="f">) */
function F(w: number, h: number, tf: string, bg: string, cls?: string, extra?: string, inner?: string): string {
  return '<i class="f' + (cls ? ' ' + cls : '') + '" style="width:' + M(w) + ';height:' + M(h) + ';transform:' + tf + ';background:' + bg + (extra ? ';' + extra : '') + '">' + (inner || '') + '</i>'
}
/** กลุ่มของ 1 ชิ้น (เลื่อน + หมุน) */
function G(x: number, y: number, rot: number, inner: string, attrs?: string, cls?: string): string {
  return '<b class="g' + (cls ? ' ' + cls : '') + '"' + (attrs || '') + ' style="transform:' + T3(x, y, 0) + (rot ? ' rotateZ(' + r3(rot) + 'deg)' : '') + '">' + inner + '</b>'
}
/** กลุ่มย่อย (เลื่อนอย่างเดียว) ในพิกัดของชิ้น */
const G0 = (x: number, y: number, inner: string, cls?: string): string => '<b class="g' + (cls ? ' ' + cls : '') + '" style="transform:' + T3(x, y, 0) + '">' + inner + '</b>'
/** ทิศในโลกของด้านที่ตั้งฉาก (nx,ny) หลังหมุน rot — เฉพาะของที่หมุนเป็นมุมฉาก (มุมอื่น = ไม่ติดป้าย = วาดเสมอ) */
export function dirTag(nx: number, ny: number, rot: number): '' | 'dN' | 'dS' | 'dE' | 'dW' {
  const r = ((Math.round(rot || 0) % 360) + 360) % 360
  if (r % 90 !== 0) return ''
  const c = Math.round(Math.cos(r * RAD)), sn = Math.round(Math.sin(r * RAD))
  const wx = nx * c - ny * sn, wy = nx * sn + ny * c
  return wy < 0 ? 'dN' : wy > 0 ? 'dS' : wx < 0 ? 'dW' : 'dE'
}
interface BoxOpt { top?: boolean; tc?: string; tExtra?: string; tInner?: string; sc?: string; skip?: string; ends?: '' | 'x' | 'y'; sideBg?: ((nx: number, ny: number, up: string) => string) | null }
/** กล่อง: บน + 4 ด้าน (พิกัดของชิ้น จุดกลาง 0,0) — ด้านข้างติดป้ายทิศในโลก ด้านที่หันหนีกล้องซ่อนทั้งชุด */
function boxFaces(w: number, h: number, z0: number, H: number, topBg: string | null, side: string, rot: number, o: BoxOpt = {}): string {
  let s = ''
  if (o.top !== false && topBg) s += F(w, h, T3(-w / 2, -h / 2, z0 + H), topBg, o.tc || '', o.tExtra || '', o.tInner || '')
  const sc = o.sc || '', skip = o.skip || ''
  const cls = (nx: number, ny: number, end: boolean): string => [sc, dirTag(nx, ny, rot), end ? 'te' : ''].filter(Boolean).join(' ')
  const ex = o.ends === 'x', ey = o.ends === 'y'
  const bg = (nx: number, ny: number, up: string): string => (o.sideBg ? o.sideBg(nx, ny, up) : sideCol(side, nx, ny, rot))
  if (!skip.includes('n')) s += F(w, H, T3(-w / 2, -h / 2, z0) + ' rotateX(90deg)', bg(0, -1, 'to bottom'), cls(0, -1, ey))
  if (!skip.includes('s')) s += F(w, H, T3(-w / 2, h / 2, z0 + H) + ' rotateX(-90deg)', bg(0, 1, 'to top'), cls(0, 1, ey))
  if (!skip.includes('w')) s += F(h, H, T3(-w / 2, -h / 2, z0 + H) + ' rotateZ(90deg) rotateX(-90deg)', bg(-1, 0, 'to top'), cls(-1, 0, ex))
  if (!skip.includes('e')) s += F(h, H, T3(w / 2, -h / 2, z0) + ' rotateZ(90deg) rotateX(90deg)', bg(1, 0, 'to bottom'), cls(1, 0, ex))
  return s
}
/** แผ่นตั้งตามแกน x / y (ฉาก ซุ้ม จอ พนักเก้าอี้ — แผ่นเดี่ยว ไม่ตัดกับแผ่นอื่น) */
const planeX = (len: number, H: number, x0: number, y0: number, z0: number, bg: string, cls?: string, extra?: string): string =>
  F(len, H, T3(x0, y0, z0 + H) + ' rotateX(-90deg)', bg, 'f2' + (cls ? ' ' + cls : ''), extra)
const planeY = (len: number, H: number, x0: number, y0: number, z0: number, bg: string, cls?: string, extra?: string): string =>
  F(len, H, T3(x0, y0, z0 + H) + ' rotateZ(90deg) rotateX(-90deg)', bg, 'f2' + (cls ? ' ' + cls : ''), extra)
/** เสา = กล่องสี่เหลี่ยม (ไม่มีระนาบตัดกัน → Safari เรียงภาพถูก) */
const boxPost = (x: number, y: number, wd: number, H: number, col: string, rot?: number, cls?: string, z0?: number): string =>
  G0(x, y, boxFaces(wd, wd, z0 || 0, H, null, col, rot || 0, { top: false }), cls)
/** กระเบื้องซ้ำตามแกนยาวของแผ่น: n ช่อง แต่ละช่องมีแถบสี frac ของช่องตรงกลาง */
function tiles(n: number, frac: number, col: string): string {
  const L = r3((1 - frac) / 2 * 100), R = r3(100 - L)
  return 'linear-gradient(90deg,transparent ' + L + '%,' + col + ' ' + L + '%,' + col + ' ' + R + '%,transparent ' + R + '%) 0 0/calc(100% / ' + n + ') 100% repeat-x'
}

// ---------------------------------------------------------------------------
// เรขาคณิต
// ---------------------------------------------------------------------------
export type Pt = [number, number]
export interface Box { x0: number; y0: number; x1: number; y1: number }
type Rect = Pick<Item3d, 'x' | 'y' | 'w' | 'h' | 'rot'>
export function corners(it: Rect, grow = 0): Pt[] {
  const hw = it.w / 2 + grow, hh = it.h / 2 + grow, c = Math.cos((it.rot || 0) * RAD), s = Math.sin((it.rot || 0) * RAD)
  return ([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]] as Pt[]).map(([x, y]) => [it.x + x * c - y * s, it.y + x * s + y * c] as Pt)
}
export function bbox(it: Rect, grow = 0): Box {
  const p = corners(it, grow), xs = p.map(q => q[0]), ys = p.map(q => q[1])
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
}
export function hull(pts: readonly Pt[]): Pt[] {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cr = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lo: Pt[] = [], up: Pt[] = []
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q) }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q) }
  return lo.slice(0, -1).concat(up.slice(0, -1))
}
export function inPoly(poly: readonly Pt[], x: number, y: number): boolean {
  let sg = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], cr = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])
    if (cr !== 0) { const t = cr > 0 ? 1 : -1; if (sg && t !== sg) return false; sg = t }
  }
  return true
}
function localOf(b: Rect, x: number, y: number): Pt {
  const c = Math.cos(-(b.rot || 0) * RAD), s = Math.sin(-(b.rot || 0) * RAD), dx = x - b.x, dy = y - b.y
  return [dx * c - dy * s, dx * s + dy * c]
}

// ---------------------------------------------------------------------------
// ฉาก
// ---------------------------------------------------------------------------
/** ความสูง (เมตร) */
/** ชนิดที่เป็นอาคาร/หลังคาเปิดโล่ง (พื้น + เสา + หลังคาที่ซ่อนเองเมื่อซูมเข้า) — 08/12/2569 + เต็นท์/ศาลา/กันสาด */
export const BLD_TYPES: ReadonlySet<string> = new Set(['building', 'tent', 'pavilion', 'canopy'])

export const H3 = {
  table: 0.75, seat: 0.45, back: 0.92, counter: 0.9, bar: 1.1, desk: 0.75, stage: 0.8, hedge: 1.15,
  closed: 2.8, panel: 2.4, arch: 2.6, booth: 2.3, gate: 3.0, awning: 2.35,
} as const

/**
 * lm = หมุดจุด "อยู่ตรงไหน" ที่แขกเลือก (ตัวขับสร้างตอนเลือก — ไม่อยู่ใน scene.labels)
 * pk / pkf = หน้าต่างเลือกโต๊ะของหลังร้าน (09/12/2569): ป้าย "เลขที่นั่ง ชื่อ" บนเก้าอี้ที่มีคนแล้ว / เลขเก้าอี้ว่างของโต๊ะที่เลือก (ตัวขับสร้างตอน setPick)
 */
export type LabelKind = 'code' | 'obj' | 'bld' | 'seat' | 'gate' | 'lm' | 'pk' | 'pkf' | 'mate'
export interface Label3d {
  /** ของชิ้นไหน (ดัชนีใน items) ; -1 = ไม่ผูก */
  i: number
  text: string
  kind: LabelKind
  x: number; y: number; z: number
  /** ลำดับความสำคัญ (มาก = วางก่อน ชนกันแล้วตัวน้อยกว่าหลบ) */
  pri: number
  anchor: 'c' | 'b' | 'pin'
  mk?: string; mc?: string
  /** อยู่ในอาคารไหน (ใต้หลังคา = ซ่อน) */
  bi: number
  /** ป้ายชื่ออาคาร: อาคารของตัวเอง + จุดบนสันหลังคา */
  own?: number; rx?: number; ry?: number; rz?: number
  /** ป้ายเลขที่นั่ง: แสดงเฉพาะตอนซูมใกล้ */
  minScale?: number
  /** 09/12/2569 ป้ายของหน้าต่างเลือกโต๊ะ: รหัสเก้าอี้ที่ป้ายนี้หมายถึง (pk = เก้าอี้ตัวแรกของกลุ่ม · pkf = เก้าอี้ตัวนั้น) — แตะป้าย = pickLabelAt */
  key?: string
  /** 10/12/2569 ป้ายรหัสของโต๊ะที่รวมกัน ("C22,C23") — สีกลาง (สีความเต็มของโต๊ะเดียวจะทำให้เข้าใจผิดทั้งกลุ่ม) */
  merged?: boolean
  /** 09/12/2569 ป้าย pk ของแขกที่ชื่อตรงคำค้น (คลาส "hit" = พื้นเหลือง) */
  hit?: boolean
}
export interface Paint3d { id: number; x: number; y: number; ang: number }
export interface Cull3d { i: number; pts: [number, number, number][] }
export interface Bld3d { i: number; H: number; rise: number }
export interface Hl3d {
  i: number; x: number; y: number; z: number; bi: number
  code: string
  /** หมุด: หัวข้อ + รหัส (หน้า QR โต๊ะ = ป้ายที่ส่งมา ไม่มีรหัสแยก) */
  title: string; codeText: string
  /** ที่นั่งของแขก (พิกัดโลก) */
  chairs: { key: string; label: string; x: number; y: number }[]
}
export interface Scene3d {
  W: number; D: number; viewRot: 0 | 90 | 180 | 270
  items: Item3d[]
  /** หน้าตา 3 มิติของแต่ละชิ้น (ตรงกับ items) — ใช้ทดสอบว่าทุกชนิดมีหน้าตา */
  looks: string[]
  /** HTML ด้านในของโลก 3 มิติ: พื้น SVG + ฐาน + กล่องของ (data-i = ดัชนีของ) */
  worldHtml: string
  labels: Label3d[]
  paints: Paint3d[]
  heights: number[]
  cull: Cull3d[]
  buildings: Bld3d[]
  /** โต๊ะอื่น (ไม่ใช่โต๊ะที่เน้น) สำหรับหลบป้ายหมุด */
  tables: { i: number; bi: number; c: Pt[] }[]
  hl: Hl3d | null
  gate: { x: number; y: number } | null
  /** ทิศเริ่มต้นของกล้อง (0/90/180/270) — หน้าแขกที่มีทางเข้าหลัก = หมุนให้ทางเข้าอยู่ขอบล่างจอเสมอ ; นอกนั้น = view_rot */
  homeRot: 0 | 90 | 180 | 270
  /** ทิศเริ่มต้น (homeRot) = มองจากทางเข้า (ทางเข้าหลักอยู่ฝั่งใกล้กล้อง) — ใช้กับคำว่า "มองจากทางเข้า" บนหัวจอ/คำอธิบายสี */
  fromGate: boolean
  /** ส่วนที่แขกใช้ (ไม่รวมลานจอดรถ/บ่อน้ำ) — จัดกล้องตอนเปิด */
  core: Box
  /** จำนวนหน้า (<i class="f">) ทั้งฉาก */
  faces: number
  /** อาคารที่ของชิ้นนี้อยู่ข้างใน (-1 = ไม่อยู่) */
  bldOf: number[]
  /** ข้อความเมื่อแตะชิ้นนั้น (ชื่อโต๊ะ + จำนวนที่นั่ง / ชื่อของ) — '' = ไม่แสดง */
  info: string[]
  /** จุด "อยู่ตรงไหน" ของแต่ละชิ้น (ตรงกับ items ; ทางเข้า/ของอื่น = null) — ปุ่มในหน้าแขกเน้นทุกชิ้นของประเภทนั้น */
  lm: (Lm3d | null)[]
}
/** ชิ้นที่เป็นจุด "อยู่ตรงไหน": key = ประเภท (restroom/food/…) ; text = ป้ายหมุด (ชื่อสั้นของชิ้น หรือชื่อชนิด) ; z = ความสูงที่ปักหมุด */
export interface Lm3d { key: string; text: string; z: number }

/** ข้อความเลขที่นั่ง: ตัวเลขเรียงกัน 3 ตัวขึ้นไปย่อเป็นช่วง ("ที่นั่ง 1–4") นอกนั้นคั่นด้วยจุลภาค — 09/12/2569 เขียนเต็มคำ (บอสถาม "ที่ แล้วตามด้วยตัวเลข หมายถึงอะไร") */
export function seatText(labels: readonly string[]): string {
  const ls = labels.map(l => String(l).trim()).filter(Boolean)
  if (!ls.length || !ls.every(l => /^\d+$/.test(l))) return 'ที่นั่ง ' + ls.join(', ')
  const s = Array.from(new Set(ls.map(Number))).sort((a, b) => a - b), out: string[] = []
  for (let i = 0; i < s.length;) {
    let j = i
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++
    out.push(j - i >= 2 ? s[i] + '–' + s[j] : s.slice(i, j + 1).join(', '))
    i = j + 1
  }
  return 'ที่นั่ง ' + out.join(', ')
}

/** รวมเก้าอี้ของแขกที่อยู่ติดกัน (ห่างกันไม่ถึง 1 ม. ต่อกันเป็นสาย) เป็นกลุ่มละป้าย วางที่จุดกึ่งกลางกลุ่ม */
export function seatGroups(chairs: readonly { label: string; x: number; y: number }[]): { text: string; x: number; y: number }[] {
  const cs = chairs.filter(c => c.label && Number.isFinite(c.x) && Number.isFinite(c.y))
  const root = cs.map((_, i) => i)
  const find = (i: number): number => { while (root[i] !== i) i = root[i] = root[root[i]]; return i }
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    if (Math.hypot(cs[i].x - cs[j].x, cs[i].y - cs[j].y) < 1) root[find(j)] = find(i)
  }
  const groups = new Map<number, typeof cs>()
  cs.forEach((c, i) => { const k = find(i); const g = groups.get(k); if (g) g.push(c); else groups.set(k, [c]) })
  return Array.from(groups.values()).map(g => ({
    text: seatText(g.map(c => c.label)),
    x: g.reduce((a, c) => a + c.x, 0) / g.length,
    y: g.reduce((a, c) => a + c.y, 0) / g.length,
  }))
}

/**
 * 09/12/2569 ป้ายเพื่อนร่วมโต๊ะ (หน้าแขก): ต่อคน รวมเก้าอี้ที่อยู่ติดกัน (ห่าง < 1 ม.) เป็นป้ายเดียว "5–6 ต่าย"
 * at = ตำแหน่งเก้าอี้ของโต๊ะที่เน้น ; เก้าอี้ที่ไม่มีในโต๊ะ / เป็นของแขกเอง / ซ้ำกับคนก่อน = ข้าม
 */
export function mateGroups(
  mates: Map3dInput['mates'],
  at: ReadonlyMap<string, { x: number; y: number }>,
  mine: ReadonlyMap<string, string>,
): { text: string; x: number; y: number }[] {
  const out: { text: string; x: number; y: number }[] = []
  const used = new Set<string>()
  for (const m of mates ?? []) {
    const name = String(m?.name ?? '').trim()
    if (!name || !Array.isArray(m.chairs)) continue
    const cs: { label: string; x: number; y: number }[] = []
    for (const ch of m.chairs) {
      const key = String(ch?.key ?? '')
      const q = at.get(key)
      if (!q || used.has(key) || mine.has(key)) continue
      used.add(key)
      cs.push({ label: String(ch?.label ?? ''), x: q.x, y: q.y })
    }
    if (cs.length === 0) continue
    const root = cs.map((_, k) => k)
    const find = (k: number): number => { while (root[k] !== k) k = root[k] = root[root[k]]; return k }
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) if (Math.hypot(cs[a].x - cs[b].x, cs[a].y - cs[b].y) < 1) root[find(b)] = find(a)
    const parts = new Map<number, typeof cs>()
    cs.forEach((q, k) => { const r = find(k); const g = parts.get(r); if (g) g.push(q); else parts.set(r, [q]) })
    parts.forEach(g => out.push({
      text: (seatRange(g.map(q => q.label)) + ' ' + clipName(name, 12)).trim(),
      x: r3(g.reduce((a, q) => a + q.x, 0) / g.length),
      y: r3(g.reduce((a, q) => a + q.y, 0) / g.length),
    }))
  }
  return out
}

/** สร้างฉาก 3 มิติจากผัง (ฟังก์ชันล้วน — ผลเป็นข้อความ HTML + ข้อมูลป้าย/ตัดชิ้น) */
export function buildScene3d(input: Map3dInput, deps: Map3dDeps): Scene3d {
  const ITEMS = normalizeItems(input)
  const vr = Math.round(fin(input.viewRot))
  const viewRot = (vr === 90 || vr === 180 || vr === 270 ? vr : 0) as 0 | 90 | 180 | 270
  const W = Math.max(2, fin(input.room?.w, 30)), D = Math.max(2, fin(input.room?.d, 20))
  const CAT = (t: string): Map3dCatalogEntry | undefined => deps.catalog[t]
  const thOf = (t: string): string => CAT(t)?.th ?? ''
  const catOf = (it: Item3d): string => CAT(it.type)?.category ?? 'other'

  const looks: string[] = ITEMS.map(() => '')
  const HEIGHT: number[] = ITEMS.map(() => 0)
  const LABELS: Label3d[] = []
  const SHADOWS: string[] = []
  const CHAIRS2D: string[] = []
  const PAINTS: Paint3d[] = []
  let ground = '', paint = '', nosing = '', hlFrame = '', html3d = ''
  let hl: Hl3d | null = null
  let mainGate: Item3d | null = null
  let CORE: Box = { x0: 0, y0: 0, x1: W, y1: D }

  const hlId = input.highlightId || null
  const myKeys = new Map<string, string>()
  for (const c of input.chairs ?? []) if (c && typeof c.key === 'string') myKeys.set(c.key, String(c.label ?? ''))

  // ----- อาคาร ----- (08/12/2569: เต็นท์/ศาลา/กันสาด = อาคารเปิดโล่งแบบเดียวกัน — โต๊ะข้างในเห็นได้เมื่อซูมเข้า)
  const BLDS = ITEMS.filter(it => BLD_TYPES.has(it.type))
  const BINFO: Bld3d[] = []
  const bldOfPoint = (x: number, y: number): number => {
    for (let k = 0; k < BLDS.length; k++) { const b = BLDS[k]; const [u, v] = localOf(b, x, y); if (Math.abs(u) <= b.w / 2 && Math.abs(v) <= b.h / 2) return k }
    return -1
  }
  const bldOf = (it: Item3d): number => (BLD_TYPES.has(it.type) || it.type === 'zone' ? -1 : bldOfPoint(it.x, it.y))
  const BLDOF = ITEMS.map(bldOf)
  const inCls = (bi: number): string => (bi >= 0 ? 'inB i' + bi : '')
  const dataI = (it: Item3d): string => ' data-i="' + it.i + '"'

  function roofShade(nx: number, ny: number, rot: number): number {
    const c = Math.cos(rot * RAD), s = Math.sin(rot * RAD)
    return 0.84 + 0.16 * ((nx * c - ny * s) * SUN[0] + (nx * s + ny * c) * SUN[1])
  }
  /** ลายหลังคา: กระเบื้องเป็นแถว + รอยต่อ + ครอบสัน ; หลังคาขาว = เมทัลชีทลอนตั้ง */
  function roofTex(col: string, f: number, rdir: string, metal: boolean): string {
    const ridge = 'linear-gradient(' + rdir + ',transparent calc(100% - ' + M(0.4) + '),' + shade(col, f * 0.68) + ' calc(100% - ' + M(0.4) + '))'
    if (metal) return ridge + ',repeating-linear-gradient(90deg,' + shade(col, f) + ' 0 ' + M(0.62) + ',' + shade(col, f * 0.88) + ' ' + M(0.62) + ' ' + M(0.76) + ')'
    return ridge + ',repeating-linear-gradient(90deg,transparent 0 ' + M(0.52) + ',rgba(80,28,8,.16) ' + M(0.52) + ' ' + M(0.6) + '),repeating-linear-gradient(' + rdir + ',' + shade(col, f) + ' 0 ' + M(0.64) + ',' + shade(col, f * 0.8) + ' ' + M(0.64) + ' ' + M(0.78) + ')'
  }
  function pavilionHtml(it: Item3d, bi: number): string {
    const w = it.w, h = it.h, rot = it.rot
    const big = w * h > 150
    const H = big ? 3.4 : 3.0
    const white = /หลังคาขาว/.test(it.label) || it.type === 'tent' || it.type === 'canopy'
    const roofC = it.color ?? (white ? '#E6E9EC' : '#C65D36')
    const POST = '#F4E9D4', CAP = white ? '#AEB5BE' : '#8E4426', SLAB = '#9C8164', CUT = '#5A3F2C'
    let s = ''
    // 1) พื้นยก 25 ซม. — ยื่นเลยแนวอาคาร 12 ซม.
    s += G0(0, 0, boxFaces(w + 0.24, h + 0.24, 0, 0.25, null, SLAB, rot, { top: false }), 'slab')
    // 2) เสา 35 ซม. มีบัวหัวเสา (pf = เต็มความสูง ; pc = ตอเสาตัดที่ 1.2 ม. หัวสีเข้ม = รอยตัด)
    const inset = 0.32, pw = 0.35, sp = 6, rh = 0.42, Hp = H - rh, CUTH = 1.2
    const nx = Math.max(1, Math.min(40, Math.round((w - 2 * inset) / sp))), ny = Math.max(1, Math.min(40, Math.round((h - 2 * inset) / sp)))
    const xs: number[] = [], ys: number[] = []
    for (let i = 0; i <= nx; i++) xs.push(-w / 2 + inset + (w - 2 * inset) * i / nx)
    for (let j = 0; j <= ny; j++) ys.push(-h / 2 + inset + (h - 2 * inset) * j / ny)
    const pts: Pt[] = []
    for (const x of xs) pts.push([x, ys[0]], [x, ys[ny]])
    for (let j = 1; j < ny; j++) pts.push([xs[0], ys[j]], [xs[nx], ys[j]])
    const capBg = (a: number, b: number, up: string): string => 'linear-gradient(' + up + ',' + sideCol(POST, a, b, rot) + ' 0 calc(100% - ' + M(0.26) + '),' + sideCol(CAP, a, b, rot) + ' calc(100% - ' + M(0.26) + '))'
    for (const [x, y] of pts) {
      s += G0(x, y, boxFaces(pw, pw, 0, Hp, null, POST, rot, { top: false, sideBg: capBg }), 'pf')
      s += G0(x, y, boxFaces(pw, pw, 0, CUTH, CUT, POST, rot), 'pc')
    }
    // 3) คานรอบ (ขอบชายคา) วางบนหัวเสา
    const ro = 0.15, rd = 0.8
    const rimTop = shade(roofC, 0.96), rimSide = white ? '#C3C9D0' : shade(roofC, 0.74)
    const beam = (x: number, y: number, bw: number, bh: number, skip: string): string => G0(x, y, boxFaces(bw, bh, Hp, rh, rimTop, rimSide, rot, { skip }), 'rim')
    s += beam(0, -h / 2 - ro + rd / 2, w + 2 * ro, rd, '') + beam(0, h / 2 + ro - rd / 2, w + 2 * ro, rd, '')
    s += beam(-w / 2 - ro + rd / 2, 0, rd, h + 2 * ro - 2 * rd, 'ns') + beam(w / 2 + ro - rd / 2, 0, rd, h + 2 * ro - 2 * rd, 'ns')
    // 4) หลังคาปั้นหยา (แสดงเองเมื่อซูมออก) — 4 ผืน ลายกระเบื้อง สันเข้ม
    const along = w >= h, L = along ? w : h, S2 = along ? h : w, o = 0.55, pitch = big ? 16 : 18
    const run = S2 / 2 + o, rise = run * Math.tan(pitch * RAD), sl = run / Math.cos(pitch * RAD)
    const a = r3(run / (L + 2 * o) * 100)
    const rr = rot + (along ? 0 : 90)
    const tex = (nx_: number, ny_: number, rdir: string): string => roofTex(roofC, roofShade(nx_, ny_, rr), rdir, white)
    let r = ''
    r += F(L + 2 * o, sl, T3(-(L / 2 + o), -(S2 / 2 + o), H) + ' rotateX(' + pitch + 'deg)', tex(0, -1, 'to bottom'), '', 'clip-path:polygon(0 0,100% 0,' + r3(100 - a) + '% 100%,' + a + '% 100%)')
    r += F(L + 2 * o, sl, T3(-(L / 2 + o), 0, H + rise) + ' rotateX(' + (-pitch) + 'deg)', tex(0, 1, 'to top'), '', 'clip-path:polygon(' + a + '% 0,' + r3(100 - a) + '% 0,100% 100%,0 100%)')
    r += '<b class="g" style="transform:rotateZ(90deg)">' +
      F(S2 + 2 * o, sl, T3(-(S2 / 2 + o), -(L / 2 + o), H) + ' rotateX(' + pitch + 'deg)', tex(1, 0, 'to bottom'), '', 'clip-path:polygon(0 0,100% 0,50% 100%)') +
      F(S2 + 2 * o, sl, T3(-(S2 / 2 + o), (L - S2) / 2, H + rise) + ' rotateX(' + (-pitch) + 'deg)', tex(-1, 0, 'to top'), '', 'clip-path:polygon(50% 0,100% 100%,0 100%)') + '</b>'
    s += '<b class="g roofg"' + (along ? '' : ' style="transform:rotateZ(90deg)"') + '>' + r + '</b>'
    HEIGHT[it.i] = H + rise
    // ชื่ออาคาร (+ โซนที่อยู่ข้างใน)
    const zl: string[] = []
    for (const z of ITEMS) {
      if (z.type === 'zone' && bldOfPoint(z.x, z.y) === bi) {
        const m = /โซน\s*([A-Za-z])(?![A-Za-z])/.exec(z.label)
        if (m && !zl.includes(m[1].toUpperCase())) zl.push(m[1].toUpperCase())
      }
    }
    const name = (shortLabel(it.label) || 'อาคาร') + (zl.length ? ' · โซน ' + zl.join('/') : '')
    BINFO[bi] = { i: it.i, H, rise }
    LABELS.push({ i: it.i, text: name, kind: 'bld', x: it.x, y: it.y, z: 0.3, rx: it.x, ry: it.y, rz: H + rise + 0.2, pri: 300, anchor: 'b', mk: CC.structure.mk, mc: CC.structure.mc, bi: -1, own: bi })
    return G(it.x, it.y, rot, s, dataI(it), 'B' + bi)
  }

  // ----- เงา / พื้น / ป้ายของ -----
  function addShadow(it: Rect, H: number, grow = 0): void {
    if (!(H > 0)) return
    const c = corners(it, grow), off = c.map(([x, y]) => [x + SHADOW[0] * H, y + SHADOW[1] * H] as Pt)
    SHADOWS.push('<polygon points="' + hull(c.concat(off)).map(p => r3(p[0]) + ',' + r3(p[1])).join(' ') + '"/>')
  }
  function rectSvg(it: Rect, fill: string, extra?: string, rx?: number): string {
    return '<rect x="' + r3(it.x - it.w / 2) + '" y="' + r3(it.y - it.h / 2) + '" width="' + r3(it.w) + '" height="' + r3(it.h) + '"' +
      (rx ? ' rx="' + r3(rx) + '"' : '') + (it.rot ? ' transform="rotate(' + r3(it.rot) + ' ' + r3(it.x) + ' ' + r3(it.y) + ')"' : '') + ' fill="' + fill + '"' + (extra || '') + '/>'
  }
  function objLabel(it: Item3d, text: string, z: number, pri: number, cat: string): void {
    if (!text) return
    const c = ccOf(cat)
    LABELS.push({ i: it.i, text, kind: 'obj', x: it.x, y: it.y, z, pri, anchor: 'b', mk: c.mk, mc: c.mc, bi: BLDOF[it.i] })
  }

  // ----- โต๊ะ -----
  function chairStrip(len: number, x0: number, sideSign: number, along: 'x' | 'y', cnt: number, frac: number, seatC: string, backC: string, rc: number, r: number): string {
    // along = 'x' : เก้าอี้เรียงตามแกน x ที่ y = rc ; 'y' : เรียงตามแกน y ที่ x = rc ; 2 แผ่นต่อฝั่ง (ที่นั่ง + พนักพิงด้านนอก)
    const c = 2 * r
    const seat = tiles(cnt, frac, seatC), back = tiles(cnt, frac, backC)
    if (along === 'x') return F(len, c, T3(x0, rc - r, H3.seat), seat, 'f2 ch') + planeX(len, H3.back, x0, rc + sideSign * r, 0, back, 'ch')
    return F(len, c, T3(rc + r, x0, H3.seat) + ' rotateZ(90deg)', seat, 'f2 ch') + planeY(len, H3.back, rc + sideSign * r, x0, 0, back, 'ch')
  }
  function rectChairs(it: Item3d, n: number, r: number, seatC: string, backC: string): string {
    const long = it.w >= it.h, len = long ? it.w : it.h, top = Math.ceil(n / 2), bot = n - top
    const half = (long ? it.h : it.w) / 2
    let s = ''
    for (const [cnt, sign] of [[top, -1], [bot, 1]] as [number, number][]) {
      if (!cnt) continue
      s += chairStrip(len, -len / 2, sign, long ? 'x' : 'y', cnt, (2 * r) / (len / cnt), seatC, backC, sign * (half + 0.22), r)
    }
    return s
  }
  function squareChairs(it: Item3d, n: number, slots: readonly Map3dChairSlot[], r: number, seatC: string, backC: string): string {
    // จำนวนเก้าอี้ต่อด้าน [บน ขวา ล่าง ซ้าย] นับจากตำแหน่งจริงของ deps.chairSlots (08/12/2569 โต๊ะเหลี่ยมนั่งรอบโต๊ะที่ยาว
    //   แบ่งตามความยาวด้าน — ตรงกับผัง 2 มิติทุกตัว ; โต๊ะจัตุรัส = ด้านละเท่าๆ กันเหมือนเดิม) ; ระยะในด้าน = ยาว/(จำนวน+1) แบบเดียวกับ 2 มิติ
    const hw = it.w / 2, hh = it.h / 2, g = 0.22
    const per = [0, 0, 0, 0]
    for (const q of slots) per[q.y < -hh ? 0 : q.x > hw ? 1 : q.y > hh ? 2 : 3]++
    if (slots.length === 0) for (let i = 0; i < n; i++) per[i % 4]++ // ที่นั่งนอกช่วงที่ chairSlots วาด (ข้อมูลเสีย) = แบบเดิม
    let s = ''
    const sides: [number, 'x' | 'y', number, number, number][] = [[per[0], 'x', -1, it.w, -(hh + g)], [per[1], 'y', 1, it.h, hw + g], [per[2], 'x', 1, it.w, hh + g], [per[3], 'y', -1, it.h, -(hw + g)]]
    for (const [cnt, along, sign, L, rc] of sides) {
      if (!cnt) continue
      const step = L / (cnt + 1), len = step * cnt
      s += chairStrip(len, -len / 2, sign, along, cnt, (2 * r) / step, seatC, backC, rc, r)
    }
    return s
  }
  /** เก้าอี้ทีละตัว (เฉพาะโต๊ะที่เน้นเมื่อแขกมีเลขที่นั่ง): ที่นั่งของแขกสีแดง ตัวอื่นสีไม้ */
  function singleChairs(it: Item3d, slots: readonly Map3dChairSlot[], r: number): string {
    const round = it.shape === 'round' || !it.shape
    const hw = it.w / 2, hh = it.h / 2
    let s = ''
    for (const q of slots) {
      let deg: number
      if (round) deg = Math.atan2(q.y / (hh + 0.22), q.x / (hw + 0.22)) / RAD
      else deg = q.y < -hh ? -90 : q.y > hh ? 90 : q.x > hw ? 0 : 180
      const mine = myKeys.has(q.key)
      const sc = mine ? MINE_SEAT : TABLE_COL.seat, bc = mine ? MINE_BACK : TABLE_COL.back
      const rot = it.rot + deg - 90
      const inner = boxFaces(2 * r, 2 * r, 0, H3.seat, sc, shade(sc, 0.8), rot) + planeX(2 * r, H3.back - H3.seat, -r, r - 0.02, H3.seat, bc)
      s += '<b class="g ch" style="transform:' + T3(q.x, q.y, 0) + ' rotateZ(' + r3(deg - 90) + 'deg)">' + inner + '</b>'
    }
    return s
  }
  function tableHtml(it: Item3d): string {
    const code = it.code
    const isHl = !!hlId && it.id === hlId && !hl
    const head = it.role === 'head'
    const n = it.seats
    const round = it.shape === 'round' || !it.shape
    const rot = it.rot
    const slots = n > 0 ? deps.chairSlots({ type: 'table', shape: it.shape || undefined, seats: n, w: it.w, h: it.h }) : []
    const perChair = isHl && myKeys.size > 0 && slots.some(q => myKeys.has(q.key))
    const topBase = head ? '#FFF1F5' : TABLE_COL.top
    const side = head ? '#EE9DB3' : TABLE_COL.side
    const seatC = isHl && !perChair ? MINE_SEAT : head ? '#EE8FAA' : TABLE_COL.seat
    const backC = isHl && !perChair ? MINE_BACK : head ? '#D96C8C' : TABLE_COL.back
    const st = it.stoves
    const long = it.w >= it.h
    let topBg = topBase
    if (st > 0) {
      const g = 'radial-gradient(circle closest-side,#4B5563 0 40%,#A7ADB5 42% 58%,transparent 61%)'
      topBg = round
        ? g + ' center/' + (st === 1 ? '45% 45%' : 'calc(100% / ' + st + ') 34%') + ' ' + (st === 1 ? 'no-repeat' : 'repeat-x') + ',' + topBase
        : g + ' 0 0/' + (long ? 'calc(100% / ' + st + ') 100% repeat-x' : '100% calc(100% / ' + st + ') repeat-y') + ',' + topBase
    }
    // ขอบบนโต๊ะเส้นเข้ม ; โต๊ะที่เน้น = ขอบแดงหนา + ผ้าปูลายทางแดงขาว + รหัสบนโต๊ะ
    const line = 'box-sizing:border-box;border:' + (isHl ? M(0.15) + ' solid #DC2626' : 'max(1px,' + M(0.045) + ') solid ' + (head ? '#B4466A' : TABLE_COL.line))
    const inner = isHl && code ? '<span class="tcode" data-a="' + r3(rot) + '">' + esc(code) + '</span>' : ''
    const stripe = isHl ? (a: number, b: number): string => 'repeating-linear-gradient(90deg,' + sideCol('#DC2626', a, b, rot) + ' 0 ' + M(0.26) + ',' + sideCol('#FFFFFF', a, b, rot) + ' ' + M(0.26) + ' ' + M(0.52) + ')' : null
    const r = n > 0 ? deps.chairRadius({ type: 'table', shape: it.shape || undefined, seats: n, w: it.w, h: it.h }) : 0.17
    let s = ''
    const H = H3.table
    if (round) {
      const R = Math.min(it.w, it.h) / 2
      s += F(2 * R, 2 * R, T3(-R, -R, H), topBg, 'rd', line, inner)
      const a = R * Math.cos(Math.PI / 6), fw = R // หกเหลี่ยมรอบ (ผ้าปูโต๊ะ)
      for (let k = 0; k < 6; k++) {
        const ang = k * 60 + 30
        s += F(fw, H, 'rotateZ(' + ang + 'deg) ' + T3(-fw / 2, a, H) + ' rotateX(-90deg)', stripe ? stripe(0, 1) : sideCol(side, 0, 1, rot + ang))
      }
      if (n > 0 && !perChair) {
        const rc = R + 0.22, ri = rc - r, ro = rc + r
        const half = Math.asin(Math.min(1, r / rc)) / RAD
        const ring = (col: string): string => 'repeating-conic-gradient(from ' + r3(-half) + 'deg,' + col + ' 0deg ' + r3(2 * half) + 'deg,transparent ' + r3(2 * half) + 'deg ' + r3(360 / n) + 'deg)'
        const mask = (a0: number, a1: number): string => '-webkit-mask:radial-gradient(circle closest-side,transparent ' + a0 + '%,#000 ' + a0 + '%,#000 ' + a1 + '%,transparent ' + a1 + '%);mask:radial-gradient(circle closest-side,transparent ' + a0 + '%,#000 ' + a0 + '%,#000 ' + a1 + '%,transparent ' + a1 + '%)'
        s += F(2 * ro, 2 * ro, T3(-ro, -ro, H3.seat), ring(seatC), 'f2 rd ch', mask(r3(ri / ro * 100), 100))
        s += F(2 * ro, 2 * ro, T3(-ro, -ro, H3.back), ring(backC), 'f2 rd ch', mask(r3((ro - 0.07) / ro * 100), 100))
      }
    } else {
      s += boxFaces(it.w, it.h, 0, H, topBg, side, rot, { ends: it.shape === 'square' ? '' : long ? 'x' : 'y', tExtra: line, tInner: inner, sideBg: stripe })
      if (n > 0 && !perChair) s += it.shape === 'square' && n >= 4 ? squareChairs(it, n, slots, r, seatC, backC) : rectChairs(it, n, r, seatC, backC)
    }
    if (perChair) s += singleChairs(it, slots, r)
    looks[it.i] = 'table'
    if (isHl) {
      // กรอบบนพื้น: ขาว-แดง-ขาว (เส้นคู่ เห็นได้แม้ตาบอดสี) — วาดในพื้น SVG ไม่ตัดกับเก้าอี้ 3 มิติ
      const pad = 0.22 + 2 * r + 0.38
      const fw = (round ? Math.min(it.w, it.h) : it.w) + 2 * pad, fh = (round ? Math.min(it.w, it.h) : it.h) + 2 * pad
      const fr = { x: it.x, y: it.y, w: fw, h: fh, rot }
      hlFrame = rectSvg(fr, 'rgba(220,38,38,.13)', ' stroke="#FFFFFF" stroke-width="0.62"', 0.55) + rectSvg(fr, 'none', ' stroke="#DC2626" stroke-width="0.32"', 0.55) +
        rectSvg({ ...fr, w: fw - 0.62, h: fh - 0.62 }, 'none', ' stroke="#FFFFFF" stroke-width="0.06" stroke-dasharray="0.5 0.3"', 0.3)
      const c = Math.cos(rot * RAD), sn = Math.sin(rot * RAD)
      const custom = (input.highlightLabel ?? '').trim()
      hl = {
        i: it.i, x: it.x, y: it.y, z: H + 0.05, bi: BLDOF[it.i], code,
        title: custom || 'โต๊ะของคุณ', codeText: custom ? '' : code,
        chairs: perChair ? slots.filter(q => myKeys.has(q.key)).map(q => ({ key: q.key, label: myKeys.get(q.key) || '', x: it.x + q.x * c - q.y * sn, y: it.y + q.x * sn + q.y * c })) : [],
      }
      // เก้าอี้ติดกัน (ห่าง < 1 ม.) รวมเป็นป้ายเดียว "ที่ 1, 2" — ป้ายแยกจะชนกันเองจนเห็นแค่ใบเดียว
      for (const g of seatGroups(hl.chairs)) LABELS.push({ i: it.i, text: g.text, kind: 'seat', x: g.x, y: g.y, z: H3.back + 0.12, pri: 900, anchor: 'b', bi: BLDOF[it.i], minScale: 16 })
      // 09/12/2569 เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว: ป้าย "เลข ชื่อ" ที่เก้าอี้ของเขา (เก้าอี้ติดกันของคนเดียวกัน = ป้ายเดียว)
      const at = new Map(slots.map(q => [q.key, { x: it.x + q.x * c - q.y * sn, y: it.y + q.x * sn + q.y * c }]))
      for (const m of mateGroups(input.mates, at, myKeys)) {
        LABELS.push({ i: it.i, text: m.text, kind: 'mate', x: m.x, y: m.y, z: H3.back + 0.12, pri: 880, anchor: 'b', bi: BLDOF[it.i], minScale: 16 })
      }
    }
    HEIGHT[it.i] = H
    addShadow(it, H)
    if (n > 0) {
      CHAIRS2D.push('<g transform="translate(' + r3(it.x) + ' ' + r3(it.y) + ')' + (rot ? ' rotate(' + r3(rot) + ')' : '') + '" fill="' + (isHl && !perChair ? MINE_FLAT : head ? '#D96C8C' : TABLE_COL.flat) + '">' +
        slots.map(q => '<rect x="' + r3(q.x - r) + '" y="' + r3(q.y - r) + '" width="' + r3(2 * r) + '" height="' + r3(2 * r) + '" rx="' + r3(r * 0.35) + '"' + (perChair && myKeys.has(q.key) ? ' fill="' + MINE_FLAT + '"' : '') + '/>').join('') + '</g>')
    }
    const bi = BLDOF[it.i]
    if (head) LABELS.push({ i: it.i, text: it.name || 'โต๊ะบ่าวสาว', kind: 'obj', x: it.x, y: it.y, z: H + 0.05, pri: 800, anchor: 'b', mk: CC.ceremony.mk, mc: CC.ceremony.mc, bi })
    else if (code && !isHl && it.mcode !== '') LABELS.push({ i: it.i, text: it.mcode || code, kind: 'code', x: it.mx ?? it.x, y: it.my ?? it.y, z: H + 0.05, pri: 700, anchor: 'c', bi, ...(it.mcode ? { merged: true } : {}) })
    return G(it.x, it.y, rot, s, dataI(it), inCls(bi))
  }

  // ----- ของอื่น -----
  function closedHtml(it: Item3d, wall: string, roof: string, H: number, cat: string, pri: number): string {
    HEIGHT[it.i] = H; addShadow(it, H)
    objLabel(it, shortLabel(it.label) || thOf(it.type), H + 0.2, pri, cat)
    looks[it.i] = 'closed'
    return G(it.x, it.y, it.rot, boxFaces(it.w, it.h, 0, H, roof, wall, it.rot), dataI(it), inCls(BLDOF[it.i]))
  }
  /** ต้นไม้: ลำต้นกล่อง + ทรงพุ่ม 3 ชั้น (จานนอนซ้อน เล็กลงทีละชั้น ใต้จานสีเข้ม) — ไม่มีระนาบตัดกัน */
  function treeHtml(it: Item3d, k: number): string {
    const v = 0.92 + 0.16 * (((k * 7) % 5) / 4)
    const Dm = Math.max(3.6, Math.max(it.w, it.h) * 2.6) * v
    const t = 1.75
    let s = G0(0, 0, boxFaces(0.34, 0.34, 0, t - 0.3, null, '#7A4E2C', 0, { top: false }))
    const tiers: [number, number][] = [[1, t], [0.74, t + 0.82], [0.46, t + 1.5]]
    tiers.forEach(([f, z], j) => {
      const d = Dm * f, j2 = j * 0.1
      if (j < 2) s += F(d * 0.98, d * 0.98, T3(-d * 0.49 - j2, -d * 0.49 - j2, z - 0.3), j ? '#2E6A32' : '#2A6130', 'rd ud')
      s += F(d, d, T3(-d / 2 - j2, -d / 2 - j2, z), 'radial-gradient(circle at 40% 36%,#97D274 0,#73B957 42%,#529C46 78%,#3E8338 100%)', 'rd')
    })
    HEIGHT[it.i] = t + 1.5
    SHADOWS.push('<ellipse cx="' + r3(it.x + SHADOW[0] * (t + 0.6)) + '" cy="' + r3(it.y + SHADOW[1] * (t + 0.6)) + '" rx="' + r3(Dm * 0.5) + '" ry="' + r3(Dm * 0.46) + '"/>')
    looks[it.i] = 'tree'
    return G(it.x, it.y, 0, s, dataI(it))
  }
  function plantHtml(it: Item3d, flowers = false): string {
    const long = Math.max(it.w, it.h) / Math.max(0.01, Math.min(it.w, it.h)) >= 3 && Math.max(it.w, it.h) >= 2
    // แปลงดอกไม้ (08/12/2569) = จุดดอกสีชมพู/เหลืองบนพุ่ม
    const bloom = flowers ? 'radial-gradient(circle,#F48FB1 0 20%,transparent 24%) 0 0/' + M(0.45) + ' ' + M(0.45) + ',radial-gradient(circle,#FFD54F 0 18%,transparent 22%) ' + M(0.22) + ' ' + M(0.22) + '/' + M(0.45) + ' ' + M(0.45) + ',' : ''
    if (!long) { // กระถาง
      const Dm = Math.max(it.w, it.h)
      HEIGHT[it.i] = 1.0
      looks[it.i] = 'pot'
      return G(it.x, it.y, 0, boxFaces(Dm * 0.6, Dm * 0.6, 0, 0.45, '#B86B45', '#A55A36', 0) + F(Dm, Dm, T3(-Dm / 2, -Dm / 2, 0.95), bloom + 'radial-gradient(circle closest-side,#6DBA65 0 60%,#4E9A4E 100%)', 'rd'), dataI(it))
    }
    const leaf = bloom + 'radial-gradient(circle,rgba(255,255,255,.14) 0 28%,transparent 32%) 0 0/' + M(0.55) + ' ' + M(0.55) + ',#4F9A47'
    HEIGHT[it.i] = H3.hedge; addShadow(it, H3.hedge)
    looks[it.i] = 'hedge'
    return G(it.x, it.y, it.rot, boxFaces(it.w, it.h, 0, H3.hedge, leaf, '#3A7A37', it.rot), dataI(it))
  }
  /** ซุ้มอาหาร: เคาน์เตอร์ + ผ้าใบลายทาง + เสากล่อง 2 ต้นที่หัวท้าย */
  function stallHtml(it: Item3d): string {
    const long = it.w >= it.h, L = long ? it.w : it.h, Dp = long ? it.h : it.w, rot = it.rot
    const c = CC.food
    let s = boxFaces(it.w, it.h, 0, H3.counter, c.top as string, c.side as string, rot)
    const aw = L + 0.5, ad = Dp + 0.7
    const stripes = 'repeating-linear-gradient(90deg,#F29A2E 0 ' + M(0.45) + ',#FFF4DE ' + M(0.45) + ' ' + M(0.9) + ')'
    s += long ? F(aw, ad, T3(-aw / 2, -ad / 2, H3.awning), stripes, 'f2') : F(aw, ad, T3(ad / 2, -aw / 2, H3.awning) + ' rotateZ(90deg)', stripes, 'f2')
    const e = L / 2 + 0.14
    s += long ? boxPost(-e, 0, 0.12, H3.awning, '#9A6B3C', rot) + boxPost(e, 0, 0.12, H3.awning, '#9A6B3C', rot) : boxPost(0, -e, 0.12, H3.awning, '#9A6B3C', rot) + boxPost(0, e, 0.12, H3.awning, '#9A6B3C', rot)
    HEIGHT[it.i] = H3.awning; addShadow(it, H3.awning, 0.3)
    objLabel(it, shortLabel(it.label) || thOf(it.type), H3.awning + 0.2, 600, 'food')
    looks[it.i] = 'stall'
    return G(it.x, it.y, rot, s, dataI(it), inCls(BLDOF[it.i]))
  }
  function lowBox(it: Item3d, cat: string, H: number, pri: number, topOverride?: string, look = 'box'): string {
    const c = ccOf(cat)
    HEIGHT[it.i] = H; addShadow(it, H)
    const def = CAT(it.type)
    const name = shortLabel(it.label) || def?.th || ''
    if (name && (!def || def.named !== false || it.label) && pri > 0) objLabel(it, name, H + 0.2, pri, cat)
    looks[it.i] = look
    return G(it.x, it.y, it.rot, boxFaces(it.w, it.h, 0, H, topOverride || (c.top as string), c.side as string, it.rot), dataI(it), inCls(BLDOF[it.i]))
  }
  /** ซุ้มดอกไม้ / ฉาก / บูธถ่ายรูป / จอ — แผ่นตั้งตามแกนยาว */
  function standingHtml(it: Item3d, kind: 'arch' | 'booth' | 'screen' | 'panel'): string {
    const long = it.w >= it.h, L = long ? it.w : it.h
    let H: number, bg: string, extra = '', z0 = 0
    if (kind === 'arch') { H = H3.arch; bg = 'transparent'; extra = 'box-sizing:border-box;border:' + M(0.24) + ' solid #E0668E;border-bottom:0;border-radius:50% 50% 0 0/42% 42% 0 0' }
    else if (kind === 'booth') { H = H3.booth; bg = '#FDE7EE'; extra = 'box-sizing:border-box;border:' + M(0.16) + ' solid #E0668E' }
    else if (kind === 'screen') { H = 2.0; z0 = 1.0; bg = '#2E3440'; extra = 'box-sizing:border-box;border:' + M(0.08) + ' solid #6B7280' }
    else { H = H3.panel; bg = 'repeating-linear-gradient(90deg,#F7C3D1 0 ' + M(0.35) + ',#FDE6ED ' + M(0.35) + ' ' + M(0.7) + ')' }
    const s = long ? planeX(L, H, -L / 2, 0, z0, bg, '', extra) : planeY(L, H, 0, -L / 2, z0, bg, '', extra)
    HEIGHT[it.i] = z0 + H; addShadow(it, (z0 + H) * 0.6)
    objLabel(it, shortLabel(it.label) || thOf(it.type), z0 + H + 0.2, kind === 'booth' ? 420 : kind === 'arch' ? 340 : 320, kind === 'screen' ? 'av' : 'ceremony')
    looks[it.i] = 'standing'
    return G(it.x, it.y, it.rot, s, dataI(it), inCls(BLDOF[it.i]))
  }
  /** ซุ้มประตู: เสากล่อง 2 ต้น + คานกล่อง */
  function gateHtml(it: Item3d): string {
    // ประตูรั้ว = ไม้สีน้ำตาล เตี้ยกว่า ; ประตูเงินประตูทอง = สีทอง (08/12/2569)
    const t = it.type, low = t === 'gate'
    const long = it.w >= it.h, L = long ? it.w : it.h, H = low ? 2.0 : H3.gate, rot = it.rot, pw = low ? 0.22 : 0.34
    const col = t === 'emergency-exit' ? '#B45309' : t === 'gate' ? '#7A5C3A' : t === 'money-gate' ? '#C9A227' : '#216641'
    let s = ''
    for (const u of [-L / 2, L / 2]) s += long ? boxPost(u, 0, pw, H - 0.45, col, rot) : boxPost(0, u, pw, H - 0.45, col, rot)
    s += long ? G0(0, 0, boxFaces(L + pw + 0.3, 0.42, H - 0.45, 0.45, shade(col, 1.3), shade(col, 1.05), rot))
      : G0(0, 0, boxFaces(0.42, L + pw + 0.3, H - 0.45, 0.45, shade(col, 1.3), shade(col, 1.05), rot))
    HEIGHT[it.i] = H
    if (t !== 'entrance') objLabel(it, shortLabel(it.label) || thOf(t), H + 0.2, t === 'emergency-exit' ? 520 : t === 'money-gate' ? 440 : 500, t === 'money-gate' ? 'ceremony' : 'facility')
    looks[it.i] = 'gate'
    return G(it.x, it.y, rot, s, dataI(it))
  }
  function playgroundHtml(it: Item3d): string {
    const rot = it.rot, tw = Math.min(2, it.w * 0.3), th = 1.8
    const tx = -it.w / 2 + tw / 2 + 1.0, ty = 0
    let s = G0(tx, ty, boxFaces(tw, tw, 0, th, '#F6C945', '#4C7FE0', rot))
    const run = Math.max(0.3, Math.min(2.6, it.w / 2 - 0.4)), len = Math.hypot(run, th), ang = Math.atan2(th, run) / RAD
    s += F(len, 0.7, T3(tx + tw / 2, ty - 0.35, th) + ' rotateY(' + r3(ang) + 'deg)', 'linear-gradient(90deg,#F59E0B,#F7B93E)', 'f2')
    const sx0 = tx + tw / 2 + run + 1.4, sx1 = sx0 + 1.8
    if (sx1 < it.w / 2) s += boxPost(sx0, 0, 0.14, 2.1, '#5B6B7A', rot) + boxPost(sx1, 0, 0.14, 2.1, '#5B6B7A', rot) + G0((sx0 + sx1) / 2, 0, boxFaces(sx1 - sx0 + 0.3, 0.14, 2.1, 0.12, '#7B8A98', '#5B6B7A', rot))
    HEIGHT[it.i] = 2.2
    objLabel(it, shortLabel(it.label) || thOf(it.type), th + 0.4, 580, 'facility')
    looks[it.i] = 'playground'
    return G(it.x, it.y, rot, s, dataI(it))
  }

  // ----- ชื่อโซนทาสีบนพื้น -----
  /**
   * หาที่ทาสีชื่อโซน: กล่องข้อความ (len × hgt หมุน ang) ในโซน ห่างโต๊ะ/ของมากที่สุด ค่อนไปทางกลาง
   * คะแนน = ระยะห่างของสิ่งกีดขวางที่ใกล้สุด (ไม่เกิน 3 ม.) − 0.06 × ระยะจากกลางโซน ; เสมอกัน = จุดที่มาก่อนในตาราง 13×13 (แถวบน→ล่าง ซ้าย→ขวา)
   * เร็วขึ้นแต่ผลเท่าเดิมทุกจุด (fix-up 07/12: สร้างฉากงานจริงใช้ ~100 ms ที่ CPU เต็ม = ค้าง ~0.7 วิ ในมือถือเก่า):
   *   ลองจุดใกล้กลางโซนก่อน (ได้คะแนนตั้งต้นดีเร็ว → จุดอื่นเลิกเร็ว) · ต่อจุด คัดเฉพาะสิ่งกีดขวางในรัศมีกล่องข้อความ + 3 ม.
   *   (ไกลกว่านั้นไม่มีทางทำให้ระยะต่ำกว่า 3) · ตัดคู่ที่ห่างเกินระยะต่ำสุดตอนนั้นก่อนคำนวณ hypot · เริ่มที่จุดตัวอย่างที่ใกล้สิ่งกีดขวางสุดของรอบก่อน
   */
  function freeRect(z: Rect, len: number, hgt: number, ang: number, avoid0: readonly Box[], cover: readonly Box[]): { x: number; y: number; d: number } | null {
    const b = bbox(z), c = Math.cos(ang * RAD), s = Math.sin(ang * RAD)
    const hx = Math.abs(c) * len / 2 + Math.abs(s) * hgt / 2, hy = Math.abs(s) * len / 2 + Math.abs(c) * hgt / 2
    if (b.x1 - b.x0 < 2 * hx + 0.4 || b.y1 - b.y0 < 2 * hy + 0.4) return null
    const na = Math.max(2, Math.ceil(len / 0.9)), nc = Math.max(1, Math.ceil(hgt / 0.8))
    // จุดตัวอย่างในกล่องข้อความ (เก็บผลคูณไว้ — ลำดับการบวกเหมือนเดิม: x + u·c − v·s)
    const SUC: number[] = [], SVS: number[] = [], SUS: number[] = [], SVC: number[] = []
    for (let i = 0; i <= na; i++) for (let j = 0; j <= nc; j++) {
      const u = -len / 2 + len * i / na, v = -hgt / 2 + hgt * j / nc
      SUC.push(u * c); SVS.push(v * s); SUS.push(u * s); SVC.push(v * c)
    }
    const ns = SUC.length
    const avoid = avoid0.filter(q => q.x1 > b.x0 - 3 && q.x0 < b.x1 + 3 && q.y1 > b.y0 - 3 && q.y0 < b.y1 + 3)
    const reach = Math.hypot(len / 2, hgt / 2) + 3 + 1e-6
    // จุดที่ลอง: ตาราง 13×13 เรียงตามระยะจากกลางโซน (ใกล้ก่อน) ; idx = ลำดับในตาราง (ใช้ตัดสินเสมอแบบเดิม)
    const nx = 12, ny = 12
    const cands: { x: number; y: number; pen: number; idx: number }[] = []
    for (let iy = 0; iy <= ny; iy++) for (let ix = 0; ix <= nx; ix++) {
      const x = b.x0 + hx + 0.2 + (b.x1 - b.x0 - 2 * hx - 0.4) * ix / nx, y = b.y0 + hy + 0.2 + (b.y1 - b.y0 - 2 * hy - 0.4) * iy / ny
      cands.push({ x, y, pen: 0.06 * Math.hypot(x - z.x, y - z.y), idx: iy * (nx + 1) + ix })
    }
    cands.sort((p, q) => p.pen - q.pen || p.idx - q.idx)
    let best: { x: number; y: number; d: number } | null = null, bs = -1e9, bidx = -1, hot = 0
    const near: Box[] = []
    for (const { x, y, pen, idx } of cands) {
      // ต่อจุด: สิ่งกีดขวางที่อาจอยู่ใกล้กว่า 3 ม. จากจุดใดจุดหนึ่งในกล่องข้อความ
      near.length = 0
      for (const q of avoid) {
        const dx = Math.max(q.x0 - x, 0, x - q.x1), dy = Math.max(q.y0 - y, 0, y - q.y1)
        if (dx < reach && dy < reach && Math.hypot(dx, dy) < reach) near.push(q)
      }
      let dmin = 3, bad = false, worst = hot
      for (let k = 0; k < ns; k++) {
        const si = (hot + k) % ns
        const px = x + SUC[si] - SVS[si], py = y + SUS[si] + SVC[si]
        let hitCover = false
        for (const q of cover) if (px > q.x0 && px < q.x1 && py > q.y0 && py < q.y1) { hitCover = true; break }
        if (hitCover) { bad = true; break }
        for (const q of near) {
          const dx = Math.max(q.x0 - px, 0, px - q.x1)
          if (dx >= dmin) continue
          const dy = Math.max(q.y0 - py, 0, py - q.y1)
          if (dy >= dmin) continue
          const d = Math.hypot(dx, dy)
          if (d < dmin) { dmin = d; worst = si }
        }
        const run = dmin - pen
        if (run < bs || (run === bs && idx > bidx)) { bad = true; break }
      }
      hot = worst
      if (bad) continue
      const sc = dmin - pen
      if (sc > bs || (sc === bs && idx < bidx)) { bs = sc; bidx = idx; best = { x, y, d: dmin } }
    }
    return best
  }
  interface PaintOpt { letter?: boolean; fmin?: number; fmax?: number; dmin?: number; lo?: number }
  /** ทาสีชื่อโซนลงบนพื้น (ตัวใหญ่ สีจาง) + ตัวอักษรโซนขนาดใหญ่ (A/B/C) ; คืนค่า SVG */
  function paintText(z: Rect, name: string, sf: { paint: string; po: number }, avoid: readonly Box[], cover: readonly Box[], opt: PaintOpt = {}): string {
    const m = opt.letter === false ? null : /โซน\s*([A-Za-z])(?![A-Za-z])/.exec(name)
    const letter = m ? m[1].toUpperCase() : ''
    const rot = z.rot || 0, horiz = z.w >= z.h * 0.85
    const ang = (horiz ? 0 : 90) + rot, alongL = horiz ? z.w : z.h, acrossL = horiz ? z.h : z.w
    const names = [name]
    if (letter && name.trim() !== 'โซน ' + letter) names.push('โซน ' + letter)
    for (const nm of names) {
      const short = nm !== name
      let f = Math.max(short ? 0.75 : opt.fmin || 1.1, Math.min(opt.fmax || 2.2, acrossL * 0.2))
      if (textW(nm, f) > alongL - 1.2) f = (alongL - 1.2) / textW(nm, 1)
      if (!(f >= (short ? 0.75 : opt.fmin || 0.8) * 0.85)) continue
      const LtBig = Math.max(3, Math.min(7, acrossL * 0.42))
      for (const Lt of letter ? (short ? [LtBig, 2.4, 0] : [LtBig, 0]) : [0]) {
        for (const k of short ? [1, 0.82, 0.68, 0.55, 0.45, 0.36] : [1, 0.82, 0.68]) {
          const ff = f * k
          if (short && ff < 0.75) break
          const tw = Math.max(textW(nm, ff) * 1.04, Lt * 0.8), Ht = 1.25 * ff + (Lt ? Lt * 0.92 : 0)
          const spot = freeRect(z, tw, Ht, ang, avoid, cover)
          if (!spot || spot.d < (opt.dmin == null ? 0.25 : opt.dmin)) continue
          const id = PAINTS.length
          PAINTS.push({ id, x: spot.x, y: spot.y, ang })
          let g = '<g data-pz="' + id + '" transform="translate(' + r3(spot.x) + ' ' + r3(spot.y) + ') rotate(' + r3(ang) + ')" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="' + sf.paint + '">'
          if (Lt) g += '<text y="' + r3(-Ht / 2 + Lt * 0.46) + '" font-size="' + r3(Lt) + '" fill-opacity="' + (opt.lo || 0.2) + '">' + esc(letter) + '</text>'
          g += '<text y="' + r3(Ht / 2 - ff * 0.62) + '" font-size="' + r3(ff) + '" letter-spacing="' + r3(ff * 0.06) + '" fill-opacity="' + sf.po + '">' + esc(nm) + '</text></g>'
          return g
        }
      }
    }
    return ''
  }

  // ----- สร้างทุกชิ้น -----
  interface ZoneName { it: Rect & { i: number }; name: string; sf: { paint: string; po: number }; water?: boolean; aisle?: boolean; free?: boolean }
  const zones: ZoneName[] = []
  let treeK = 0
  for (const it of ITEMS) {
    const cat = catOf(it), t = it.type
    switch (t) {
      case 'zone': {
        const sf = SURF[surfaceOf(it.label)]
        ground += rectSvg(it, sf.fill, ' stroke="' + sf.stroke + '" stroke-width="0.12"', 0.25)
        const name = shortLabel(it.label)
        if (name) zones.push({ it, name, sf })
        looks[it.i] = 'zone'
        break
      }
      case 'building': case 'tent': case 'pavilion': case 'canopy': {
        const bi = BLDS.indexOf(it)
        ground += rectSvg(it, 'url(#m3d-floor)', ' stroke="#8C735A" stroke-width="0.08"')
        nosing += rectSvg({ ...it, w: it.w - 0.2, h: it.h - 0.2 }, 'none', ' stroke="#F7F1E6" stroke-width="0.2"')
        html3d += pavilionHtml(it, bi)
        looks[it.i] = 'pavilion'
        break
      }
      case 'water': case 'fountain': {
        const rx = Math.min(it.w, it.h) * 0.32
        ground += rectSvg(it, 'url(#m3d-water)', ' stroke="#3F7FB0" stroke-width="0.18"', rx) + rectSvg(it, 'url(#m3d-ripple)', '', rx)
        if (t === 'fountain') {
          // น้ำพุ: เสากลาง + จานน้ำ 2 ชั้น (ชื่อเป็นป้ายลอย — บ่อเล็กทาชื่อบนน้ำไม่พอ)
          const d = Math.min(it.w, it.h)
          html3d += G(it.x, it.y, 0, boxPost(0, 0, 0.24, 1.3, '#D9D4CC') + F(d * 0.5, d * 0.5, T3(-d * 0.25, -d * 0.25, 0.8), 'radial-gradient(circle closest-side,#9FD3F1 0 70%,#E7E2DA 72%)', 'rd') + F(d * 0.28, d * 0.28, T3(-d * 0.14, -d * 0.14, 1.3), 'radial-gradient(circle closest-side,#BFE3F7 0 65%,#E7E2DA 68%)', 'rd'), dataI(it))
          HEIGHT[it.i] = 1.3
          objLabel(it, shortLabel(it.label) || thOf(t), 1.5, 420, 'water')
          looks[it.i] = 'fountain'
          break
        }
        zones.push({ it, name: shortLabel(it.label) || 'บ่อน้ำ', sf: { paint: '#FFFFFF', po: 0.88 }, water: true })
        looks[it.i] = 'water'
        break
      }
      case 'table': html3d += tableHtml(it); break
      case 'tree': html3d += treeHtml(it, treeK++); break
      case 'plant': html3d += plantHtml(it); break
      case 'flower-bed': html3d += plantHtml(it, true); break
      case 'palm': html3d += treeHtml(it, treeK++); break
      case 'stage': case 'dance-floor': case 'monk-seats': {
        const H = t === 'stage' ? H3.stage : t === 'monk-seats' ? 0.45 : 0.12
        const top = t === 'dance-floor' ? 'repeating-conic-gradient(#FBE3EA 0 25%,#F2B3C4 0 50%) 0 0/' + M(1.2) + ' ' + M(1.2)
          : 'repeating-linear-gradient(90deg,#F7BACA 0 ' + M(0.46) + ',#EFA9BC ' + M(0.46) + ' ' + M(0.5) + ')'
        html3d += lowBox(it, 'ceremony', H, t === 'stage' ? 800 : 420, top, 'platform')
        break
      }
      case 'water-pouring': html3d += lowBox(it, 'ceremony', 0.9, 420, undefined, 'box'); break
      case 'aisle':
        ground += rectSvg(it, '#F3A8BA', ' stroke="#FFFFFF" stroke-width="0.14"')
        zones.push({ it, name: shortLabel(it.label) || thOf(t), sf: { paint: '#FFFFFF', po: 0.95 }, aisle: true })
        looks[it.i] = 'aisle'
        break
      case 'arch': ground += rectSvg(it, '#FBE3EA'); html3d += standingHtml(it, 'arch'); break
      case 'backdrop': case 'sign': ground += rectSvg(it, '#FBE3EA'); html3d += standingHtml(it, 'panel'); break
      case 'photo-booth': ground += rectSvg(it, '#FBE3EA'); html3d += standingHtml(it, 'booth'); break
      case 'led-screen': html3d += standingHtml(it, 'screen'); break
      case 'speaker': html3d += lowBox(it, 'av', 1.4, it.label ? 300 : 0, '#4B5563'); break
      case 'dj': html3d += lowBox(it, 'av', 1.0, 400); break
      case 'buffet': case 'food-station': case 'dessert': html3d += stallHtml(it); break
      case 'bar': html3d += lowBox(it, 'food', H3.bar, 620, '#F7C26B', 'counter'); break
      case 'refill': case 'dish-return': case 'cake': html3d += lowBox(it, 'food', H3.counter, 560, undefined, 'counter'); break
      case 'registration': case 'gift': case 'souvenir': case 'guestbook': html3d += lowBox(it, 'desk', H3.desk, t === 'registration' ? 600 : 540, undefined, 'desk'); break
      case 'gate': case 'money-gate': html3d += gateHtml(it); break
      case 'entrance': case 'exit': case 'emergency-exit':
        ground += rectSvg(it, t === 'emergency-exit' ? '#FCE7C8' : '#D7EEDD', ' stroke="' + (t === 'emergency-exit' ? '#B45309' : '#2E8B57') + '" stroke-width="0.1"')
        html3d += gateHtml(it)
        if (!mainGate && t === 'entrance' && it.main) mainGate = it
        break
      case 'restroom': html3d += closedHtml(it, '#D5EAE7', '#4E9C95', H3.closed, 'facility', 820); break
      case 'kitchen': case 'cashier': html3d += closedHtml(it, '#F1E3C8', '#A9A39A', t === 'kitchen' ? 3.0 : 1.1, 'facility', 380); break
      case 'playground':
        ground += rectSvg(it, 'url(#m3d-play)', ' stroke="#3FA796" stroke-width="0.12"', 0.4)
        html3d += playgroundHtml(it)
        break
      case 'smoking': case 'parking':
        ground += rectSvg(it, t === 'parking' ? 'url(#m3d-park)' : '#D2E8E4', ' stroke="#4E9C95" stroke-width="0.12"', 0.3)
        if (t === 'smoking') {
          html3d += G(it.x, it.y, 0, boxPost(0, 0, 0.18, 1.0, '#5F6B76') + F(0.5, 0.5, T3(-0.25, -0.25, 1.0), '#8C96A1', 'rd'), dataI(it))
          HEIGHT[it.i] = 1.0
        }
        objLabel(it, shortLabel(it.label) || thOf(t), 1.2, 450, 'facility')
        looks[it.i] = t
        break
      case 'wall': html3d += lowBox(it, 'av', 2.2, 0, undefined, 'wall'); break
      case 'pillar': html3d += lowBox(it, 'structure', 3.0, 0, undefined, 'pillar'); break
      case 'door': ground += rectSvg(it, '#8A6A3D'); looks[it.i] = 'door'; break
      // ----- 08/12/2569: ชนิดใหม่ (ที่ดิน/อาคาร/ร้านอาหาร/งานแต่ง/บริการ) — ใช้หน้าตาชุดเดิม (กล่อง/ห้องปิด/ซุ้ม/แผ่นตั้ง/พื้น) -----
      case 'road': case 'garden-path': case 'lawn': {
        const sf = SURF[t === 'road' ? 'parking' : t === 'lawn' ? 'lawn' : 'path']
        ground += rectSvg(it, sf.fill, ' stroke="' + sf.stroke + '" stroke-width="0.12"', t === 'road' ? 0.1 : 0.25)
        const name = shortLabel(it.label)
        if (name) zones.push({ it, name, sf })
        looks[it.i] = 'ground'
        break
      }
      case 'bouquet-toss':
        ground += rectSvg(it, '#FBE3EA', ' stroke="#D9789A" stroke-width="0.1" stroke-dasharray="0.4 0.3"', Math.min(it.w, it.h) / 2)
        objLabel(it, shortLabel(it.label) || thOf(t), 0.4, 420, 'ceremony')
        looks[it.i] = 'ground'
        break
      case 'window': ground += rectSvg(it, '#BFDDF2', ' stroke="#5B8DB8" stroke-width="0.04"'); looks[it.i] = 'door'; break
      case 'fence': html3d += lowBox(it, 'structure', 1.2, 0, '#B08B5B', 'wall'); break
      case 'partition': html3d += lowBox(it, 'av', 1.8, 0, undefined, 'wall'); break
      case 'bench': html3d += lowBox(it, 'structure', 0.45, 0, '#B9875A'); break
      case 'bridge': html3d += lowBox(it, 'structure', 0.35, 300, '#C9A27A'); break
      case 'stairs':
        html3d += lowBox(it, 'structure', 0.6, 300, 'repeating-linear-gradient(' + (it.w >= it.h ? '90deg' : '0deg') + ',#E9DCC4 0 ' + M(0.28) + ',#C4AE86 ' + M(0.28) + ' ' + M(0.3) + ')')
        break
      case 'ramp': html3d += lowBox(it, 'structure', 0.2, 300); break
      case 'umbrella': case 'lamp-post': {
        // ร่มสนาม = เสา + ผ้าร่มกลม ; เสาไฟ = เสาสูง + โคม
        const um = t === 'umbrella', d = um ? Math.max(it.w, it.h) : 0.45, H = um ? 2.3 : 3.2
        html3d += G(it.x, it.y, 0, boxPost(0, 0, um ? 0.08 : 0.14, H, um ? '#8C96A1' : '#4B5563') +
          F(d, d, T3(-d / 2, -d / 2, H), um ? 'repeating-conic-gradient(#F7F4EE 0 30deg,#E9A4B7 30deg 60deg)' : 'radial-gradient(circle closest-side,#FFF3B0 0 55%,#F2C94C 100%)', 'rd'), dataI(it))
        HEIGHT[it.i] = H + 0.05
        looks[it.i] = t
        break
      }
      case 'string-lights': {
        // ไฟประดับ = เสา 2 ต้นที่หัวท้าย + สายไฟจุดเหลืองที่ความสูง 2.8 ม.
        const long = it.w >= it.h, L = long ? it.w : it.h, e = L / 2
        const dots = 'radial-gradient(circle,#FFE680 0 35%,#F59E0B 45%,transparent 50%) 0 0/' + M(0.5) + ' 100%,#6B7280'
        let sl = long ? boxPost(-e, 0, 0.1, 2.9, '#6B7280', it.rot) + boxPost(e, 0, 0.1, 2.9, '#6B7280', it.rot) : boxPost(0, -e, 0.1, 2.9, '#6B7280', it.rot) + boxPost(0, e, 0.1, 2.9, '#6B7280', it.rot)
        sl += G0(0, 0, boxFaces(long ? L : 0.08, long ? 0.08 : L, 2.8, 0.06, dots, '#F59E0B', it.rot))
        html3d += G(it.x, it.y, it.rot, sl, dataI(it))
        HEIGHT[it.i] = 2.9
        looks[it.i] = 'lights'
        break
      }
      case 'elevator': html3d += closedHtml(it, '#D9DEE5', '#8995A8', H3.closed, 'facility', 420); break
      case 'room': case 'storeroom': html3d += closedHtml(it, '#F1E3C8', '#A9A39A', H3.closed, 'facility', t === 'room' ? 420 : 380); break
      case 'bride-room': html3d += closedHtml(it, '#FBE3EA', '#D9789A', H3.closed, 'ceremony', 420); break
      case 'nursing-room': html3d += closedHtml(it, '#D5EAE7', '#4E9C95', H3.closed, 'facility', 640); break
      case 'fridge': html3d += closedHtml(it, '#E5E9EE', '#B8C0CA', 1.9, 'food', 380); break
      case 'counter': case 'service-station': html3d += lowBox(it, 'food', t === 'counter' ? 1.05 : H3.counter, t === 'counter' ? 560 : 420, undefined, 'counter'); break
      case 'water-station': html3d += lowBox(it, 'food', H3.counter, 600, '#BFE3F5', 'counter'); break
      case 'grill': html3d += lowBox(it, 'food', H3.counter, 600, 'repeating-linear-gradient(90deg,#4B5563 0 ' + M(0.08) + ',#9CA3AF ' + M(0.08) + ' ' + M(0.14) + ')', 'counter'); break
      case 'coffee': html3d += stallHtml(it); break
      case 'ice-bucket': html3d += lowBox(it, 'food', 0.7, 0, '#DDF0FA'); break
      case 'champagne': html3d += lowBox(it, 'food', 1.2, 420, '#F7E7A1'); break
      case 'hand-sink': html3d += lowBox(it, 'facility', 0.85, 420, '#E8F1F5'); break
      case 'trash': html3d += lowBox(it, 'facility', 0.9, 0, '#6B7280'); break
      case 'high-chair': html3d += lowBox(it, 'facility', 0.9, 0); break
      case 'staff-point': case 'security': case 'first-aid': html3d += lowBox(it, 'facility', H3.desk, t === 'first-aid' ? 600 : 420, t === 'first-aid' ? '#FFFFFF' : undefined, 'desk'); break
      case 'charging': html3d += lowBox(it, 'facility', 1.1, 420); break
      case 'generator': html3d += lowBox(it, 'av', 1.3, 300, '#6B7280'); break
      case 'cooling-fan': html3d += lowBox(it, 'av', 1.6, 0, '#9CA3AF'); break
      case 'altar': html3d += lowBox(it, 'ceremony', 1.2, 420, '#F2C94C'); break
      case 'elders-seat': html3d += lowBox(it, 'ceremony', 0.45, 420, undefined, 'platform'); break
      case 'prewedding': ground += rectSvg(it, '#FBE3EA'); html3d += standingHtml(it, 'panel'); break
      case 'wedding-car': html3d += lowBox(it, 'other', 1.4, 420, '#FFFFFF'); break
      case 'podium': html3d += lowBox(it, 'av', 1.1, 300); break
      case 'band': html3d += lowBox(it, 'av', 0.5, 420, undefined, 'platform'); break
      case 'label':
        if (it.label) zones.push({ it: { ...it, w: Math.max(it.w, textW(it.label, 1.2) + 1.4), h: Math.max(it.h, 2.2) }, name: it.label, sf: SURF.plain, free: true })
        looks[it.i] = 'label'
        break
      // ชนิดที่ไม่รู้จัก (ผังจากเวอร์ชันใหม่กว่า) = กล่องเตี้ยธรรมดา ไม่มีป้าย
      default: html3d += lowBox(it, cat, cat === 'av' ? 1.2 : 0.8, CAT(t) ? 420 : 0, undefined, 'box')
    }
  }
  if (!mainGate) mainGate = ITEMS.find(it => it.type === 'entrance') ?? null
  // ส่วนที่แขกใช้ (ตัดลานจอดรถ และบ่อน้ำ) — ใช้จัดกล้องตอนเปิด
  {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
    for (const it of ITEMS) {
      if (it.type === 'water' || it.type === 'parking' || (it.type === 'zone' && /parking|bank/.test(surfaceOf(it.label)))) continue
      const b = bbox(it); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1)
    }
    if (x1 > x0) CORE = { x0: Math.max(0, x0 - 1), y0: Math.max(0, y0 - 2.5), x1: Math.min(W, x1 + 1), y1: Math.min(D, y1 + 3.5) }
    if (!(CORE.x1 - CORE.x0 > 1 && CORE.y1 - CORE.y0 > 1)) CORE = { x0: 0, y0: 0, x1: W, y1: D }
  }
  // ชื่อโซน → ทาสีบนพื้น ; หลบโต๊ะ/ของ/บ่อน้ำ และโซนที่วาดทับทีหลัง
  const solids = ITEMS.filter(it => !['zone', 'building', 'aisle', 'label', 'door', 'road', 'garden-path', 'lawn', 'window', 'bouquet-toss', 'tent', 'pavilion', 'canopy'].includes(it.type)).map(it => bbox(it, it.type === 'table' ? 0.6 : it.type === 'tree' ? 1.2 : 0.2))
  const waterB = ITEMS.filter(it => it.type === 'water').map(it => bbox(it, 0.3))
  for (const zo of zones) {
    const z = zo.it
    const cover = zo.water || zo.aisle || zo.free ? [] : ITEMS.filter(o => (o.type === 'zone' || o.type === 'water') && o.i > z.i).map(o => bbox(o))
    if (zo.water) paint += paintText(z, zo.name, zo.sf, [], [], { fmax: 2.4, letter: false })
    else if (zo.aisle) paint += paintText(z, zo.name, zo.sf, [], [], { fmin: 0.6, fmax: 0.85, letter: false, dmin: -1 })
    else {
      const g = paintText(z, zo.name, zo.sf, solids.concat(waterB), cover, {})
      paint += g
      // ข้อความอิสระ (ชนิด label เช่น "ฝั่งเจ้าสาว" "ทางไปห้องน้ำ") ที่ทาบนพื้นไม่ได้เพราะชิดโต๊ะ/ของ → ป้ายลอยตรงจุดที่วางไว้
      // (ผัง 2 มิติแสดงข้อความเสมอ ; สำคัญรองจากรหัสโต๊ะ 700 — แขกต้องไม่เสียเลขโต๊ะให้ป้ายนี้ — แต่มาก่อนชื่อของ/อาคารอื่น)
      if (!g && zo.free) {
        const it = ITEMS[z.i]
        LABELS.push({ i: it.i, text: zo.name, kind: 'obj', x: it.x, y: it.y, z: 0.15, pri: 660, anchor: 'c', bi: BLDOF[it.i] })
      }
    }
  }
  // ป้ายชื่ออาคาร (ตอนไม่มีหลังคา): จุดว่างในอาคาร
  for (const l of LABELS) {
    if (l.kind !== 'bld') continue
    const it = ITEMS[l.i], b = bbox(it)
    let best: Pt = [it.x, it.y], bs = -1e9
    const stepX = Math.max(1, (b.x1 - b.x0) / 60), stepY = Math.max(1, (b.y1 - b.y0) / 60)
    for (let y = b.y0 + 1; y <= b.y1 - 1; y += stepY) for (let x = b.x0 + 2; x <= b.x1 - 2; x += stepX) {
      let dmin = 3
      for (const q of solids) { const dx = Math.max(q.x0 - x, 0, x - q.x1), dy = Math.max(q.y0 - y, 0, y - q.y1); dmin = Math.min(dmin, Math.hypot(dx, dy)) }
      const sc = dmin - 0.05 * Math.hypot(x - it.x, y - it.y)
      if (sc > bs) { bs = sc; best = [x, y] }
    }
    l.x = best[0]; l.y = best[1]
  }
  if (mainGate) LABELS.push({ i: mainGate.i, text: 'ทางเข้า', kind: 'gate', x: mainGate.x, y: mainGate.y, z: 0.1, pri: 950, anchor: 'pin', bi: -1 })

  const svg = '<svg class="m3d-ground" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r3(W) + ' ' + r3(D) + '" style="width:calc(var(--m)*' + r3(W) + ');height:calc(var(--m)*' + r3(D) + ')" aria-hidden="true" focusable="false">' +
    groundDefs() + '<rect width="' + r3(W) + '" height="' + r3(D) + '" fill="#D9D2C5"/>' + ground + nosing + paint + '<g fill="rgba(38,46,28,.17)">' + SHADOWS.join('') + '</g>' + CHAIRS2D.join('') + hlFrame + '</svg>'
  // ฐานดิน (ขอบหนา 0.7 ม. ใต้พื้น) ให้เห็นเป็นโมเดลวางบนโต๊ะ
  const base = '<b class="g" style="transform:' + T3(W / 2, D / 2, 0) + '">' + boxFaces(W, D, -0.7, 0.7, null, '#A98258', 0, { top: false }) + '</b>'
  const worldHtml = svg + base + html3d

  // ตัดชิ้นนอกจอ: กล่องรอบชิ้น (พื้น + ความสูง) ต่อกลุ่มที่มี data-i
  const cull: Cull3d[] = []
  const withGroup = new Set<number>()
  const GRP_RE = /<b class="g[^"]*" data-i="(\d+)"/g
  for (let m = GRP_RE.exec(worldHtml); m; m = GRP_RE.exec(worldHtml)) withGroup.add(Number(m[1]))
  for (const it of ITEMS) {
    if (!withGroup.has(it.i)) continue
    const grow = it.type === 'table' ? 0.8 : it.type === 'tree' || it.type === 'palm' ? Math.max(it.w, it.h) * 1.5 : BLD_TYPES.has(it.type) ? 1.0 : 0.5
    const H = HEIGHT[it.i] || 1
    const pts: [number, number, number][] = []
    for (const [x, y] of corners(it, grow)) pts.push([x, y, 0], [x, y, H])
    cull.push({ i: it.i, pts })
  }
  const hlNow = hl as Hl3d | null
  const tables = ITEMS.filter(it => it.type === 'table' && (!hlNow || it.i !== hlNow.i)).map(it => ({ i: it.i, bi: BLDOF[it.i], c: corners(it, 0.5) }))
  for (const it of ITEMS) if (!looks[it.i]) looks[it.i] = 'unknown'
  const info = ITEMS.map(it => {
    if (it.type === 'table') {
      const t = it.name || (it.code ? 'โต๊ะ ' + it.code : it.role === 'head' ? 'โต๊ะบ่าวสาว' : 'โต๊ะ')
      return t + (it.seats ? ' · ' + it.seats + ' ที่นั่ง' : '') + (hlNow && hlNow.i === it.i ? ' · ' + hlNow.title : '')
    }
    return it.label || thOf(it.type)
  })
  // ทิศเริ่มต้นของกล้อง — 09/12/2569 บอส "เมื่อแขกสแกนลิงก์ ต้องทำให้ 3D ทางเข้าอยู่ด้านล่างเริ่มต้นทุกครั้งเสมอ":
  //   หน้าแขก + มีทางเข้าหลัก = หมุนทีละ 90° จาก view_rot ให้ทางเข้าอยู่ขอบล่างจอ (ฝั่งใกล้กล้อง) — เลือกขอบที่ทางเข้าชิดที่สุด
  //   (ระยะจากกลางส่วนที่แขกใช้ ÷ ครึ่งความกว้าง/ลึกด้านนั้น ; เท่ากัน = ทิศใกล้ view_rot ก่อน)
  //   หลังร้าน/ไม่มีทางเข้า = view_rot เดิม (ทิศเดียวกับผัง 2 มิติที่ทีมงานดู)
  const gate0 = mainGate as Item3d | null
  const gcx = (CORE.x0 + CORE.x1) / 2, gcy = (CORE.y0 + CORE.y1) / 2
  const nearCam = (g: Item3d, rot: number): number => (g.x - gcx) * Math.sin(rot * RAD) + (g.y - gcy) * Math.cos(rot * RAD)
  let homeRot: 0 | 90 | 180 | 270 = viewRot
  if (gate0 && input.mode === 'guest') {
    const hw = Math.max(0.5, (CORE.x1 - CORE.x0) / 2), hd = Math.max(0.5, (CORE.y1 - CORE.y0) / 2)
    let best = -Infinity
    for (const k of [0, 1, 3, 2]) {
      const rot = ((viewRot + 90 * k) % 360) as 0 | 90 | 180 | 270
      const s = nearCam(gate0, rot) / (rot % 180 ? hw : hd)
      if (s > best + 1e-6) { best = s; homeRot = rot }
    }
  }
  const fromGate = !!gate0 && nearCam(gate0, homeRot) > 0.5
  // จุด "อยู่ตรงไหน" (08/12/2569): ประเภทตามแคตตาล็อก (ทางเข้ามีหมุด "ทางเข้า" ของตัวเองอยู่แล้ว — ไม่มีปุ่ม) ; ป้าย = ชื่อสั้นของชิ้น
  const lm = ITEMS.map((it): Lm3d | null => {
    const key = CAT(it.type)?.landmark
    if (!key || key === 'entrance') return null
    return { key, text: shortLabel(it.label) || thOf(it.type) || it.type, z: Math.max(0.3, (HEIGHT[it.i] || 0) + 0.2) }
  })
  return {
    W, D, viewRot, items: ITEMS, looks, worldHtml, labels: LABELS, paints: PAINTS, heights: HEIGHT, cull,
    buildings: BINFO, tables, hl: hlNow, gate: gate0 ? { x: gate0.x, y: gate0.y } : null, homeRot, fromGate,
    core: CORE, faces: (worldHtml.match(/<i class="f/g) ?? []).length, bldOf: BLDOF, info, lm,
  }
}

function groundDefs(): string {
  return '<defs>' +
    '<pattern id="m3d-lawn" patternUnits="userSpaceOnUse" width="6" height="6"><rect width="6" height="6" fill="#6FB552"/><rect width="6" height="3" fill="#64A947"/></pattern>' +
    '<pattern id="m3d-bank" patternUnits="userSpaceOnUse" width="1.6" height="1.6"><rect width="1.6" height="1.6" fill="#86BD68"/><path d="M0.3 0.6l0.15 -0.3l0.15 0.3M1.1 1.4l0.15 -0.3l0.15 0.3" stroke="#5E9A48" stroke-width="0.07" fill="none"/></pattern>' +
    '<pattern id="m3d-gravel" patternUnits="userSpaceOnUse" width="0.9" height="0.9"><rect width="0.9" height="0.9" fill="#EFE3C6"/><circle cx="0.2" cy="0.25" r="0.075" fill="#C9B48A"/><circle cx="0.65" cy="0.55" r="0.065" fill="#BFA97C"/><circle cx="0.35" cy="0.75" r="0.05" fill="#C9B48A"/></pattern>' +
    '<pattern id="m3d-park" patternUnits="userSpaceOnUse" width="2.6" height="8.4"><rect width="2.6" height="8.4" fill="#8E8B86"/><path d="M0 0.8v5" stroke="#F4F4F2" stroke-width="0.12"/></pattern>' +
    '<pattern id="m3d-path" patternUnits="userSpaceOnUse" width="1.2" height="1.2"><rect width="1.2" height="1.2" fill="#E4E6E8"/><path d="M0 0H1.2M0 0V1.2" stroke="#C3C9D0" stroke-width="0.05"/></pattern>' +
    '<pattern id="m3d-hall" patternUnits="userSpaceOnUse" width="1" height="1"><rect width="1" height="1" fill="#EDBE8F"/><path d="M0 0H1M0 0V1" stroke="#CF9663" stroke-width="0.05"/></pattern>' +
    '<pattern id="m3d-floor" patternUnits="userSpaceOnUse" width="2" height="2"><rect width="2" height="2" fill="#D9D3C9"/><path d="M0 0H2M0 0V2" stroke="#C6BEB1" stroke-width="0.04"/></pattern>' +
    '<pattern id="m3d-play" patternUnits="userSpaceOnUse" width="1" height="1"><rect width="1" height="1" fill="#86D3C6"/><circle cx="0.5" cy="0.5" r="0.09" fill="#69C0B2"/></pattern>' +
    '<pattern id="m3d-ripple" patternUnits="userSpaceOnUse" width="4" height="1.6"><path d="M0 0.8q1 -0.45 2 0t2 0" stroke="#CDE8F8" stroke-width="0.09" fill="none" opacity="0.85"/></pattern>' +
    '<linearGradient id="m3d-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6CB4E6"/><stop offset="1" stop-color="#3F8BC9"/></linearGradient>' +
    '</defs>'
}

/** CSS ต่ออาคาร: .rf = โหมดมีหลังคา ; .x{i} = อาคาร i เปิดหลังคา (ตัดครึ่ง) เพราะบังโต๊ะที่เน้น — root = ตัวเลือกของโลก 3 มิติ */
export function roofCss(scene: Pick<Scene3d, 'buildings'>, root: string): string {
  let c = ''
  for (let i = 0; i < scene.buildings.length; i++) {
    const n = root + '.rf:not(.x' + i + ')', y = root + '.rf.x' + i + ' .B' + i
    c += n + ' .B' + i + ' .roofg{display:block}' + n + ' .i' + i + '{display:none}' + y + ' .pc{display:block}' + y + ' .pf,' + y + ' .rim{display:none}'
  }
  return c
}

// ---------------------------------------------------------------------------
// กล้อง
// ---------------------------------------------------------------------------
export interface Cam { tx: number; ty: number; Z: number; yaw: number; tilt: number }
/** ขนาดจอ (px) + ขนาดห้อง (เมตร) */
export interface Frame { vw: number; vh: number; W: number; D: number }
export interface Proj { x: number; y: number; k: number; s: number }
export const TILT_MAX = 55
const H_MAX = 9

/** ความคมของภาพ 3 ระดับคงที่ (px ต่อเมตรที่วาดจริง): จอ DPR 3 = 6/12/18 ; DPR 1 = 18/36/54 → พิกเซลจริงเท่ากันทุกเครื่อง */
export function levelsFor(dpr: number): number[] {
  const d = Math.max(1, Math.min(3, dpr || 1))
  return [6, 12, 18].map(v => Math.round(v * 3 / d * 10) / 10)
}
/**
 * ซูมได้ไม่เกิน 3 เท่าของความคมสูงสุด (เดิม 2 เท่า) ไม่เกิน 135 px/ม.
 * 09/12/2569 บอส: "ต้องทำให้ซูมเข้าไปได้อีก ให้เห็นชื่อคนที่นั่งให้ครบๆ" — ป้ายชื่อเป็นตัวหนังสือบนจอ (คมเสมอ) ; ภาพโต๊ะ/พื้นนุ่มลงเล็กน้อยตอนซูมสุด
 * (ไม่เพิ่มระดับความคม — ภาพใหญ่ขึ้น = หน่วยความจำมือถือมากขึ้น เสี่ยงหน้าแขกค้าง)
 */
export const zMaxFor = (levels: readonly number[]): number => Math.min(135, levels[levels.length - 1] * 3)
/** ระดับความคมที่ใช้ที่ซูม Z — ยังอยู่ในช่วงของระดับเดิม (×0.55–×1.5) = ไม่วาดใหม่ (กันสลับไปมา) */
export function pickLevel(Z: number, cur: number, levels: readonly number[]): number {
  if (cur && Z <= cur * 1.5 && Z >= cur * 0.55) return cur
  for (const L of levels) if (L * 1.3 >= Z) return L
  return levels[levels.length - 1]
}
export function perspOf(st: Cam, f: Frame): number {
  const P0 = 1.15 * Math.max(f.vw, f.vh)
  let R = 0
  for (const [x, y] of [[0, 0], [f.W, 0], [f.W, f.D], [0, f.D]]) R = Math.max(R, Math.hypot(x - st.tx, y - st.ty))
  const need = 1.35 * st.Z * (R * Math.sin(st.tilt * RAD) + H_MAX * Math.cos(st.tilt * RAD))
  if (need <= P0) return P0
  // ขั้น 4% ; กล้องไม่เข้าใกล้ฉากเกินขอบห้อง (Safari วาดชิ้นที่ข้ามระนาบกล้องเพี้ยน)
  return P0 * Math.pow(1.04, Math.ceil(Math.log(need / P0) / Math.log(1.04)))
}
export function project(x: number, y: number, z: number, st: Cam, f: Frame, Pp?: number): Proj | null {
  const Pv = Pp || perspOf(st, f)
  const dx = x - st.tx, dy = y - st.ty, cy = Math.cos(st.yaw * RAD), sy = Math.sin(st.yaw * RAD)
  const ux = dx * cy - dy * sy, uy = dx * sy + dy * cy
  const ct = Math.cos(st.tilt * RAD), stl = Math.sin(st.tilt * RAD)
  const qy = (uy * ct - z * stl) * st.Z, qz = (uy * stl + z * ct) * st.Z
  if (qz >= Pv * 0.98) return null
  const k = Pv / (Pv - qz)
  return { x: f.vw / 2 + ux * st.Z * k, y: f.vh / 2 + qy * k, k, s: st.Z * k }
}
export function unproject(X: number, Y: number, st: Cam, f: Frame, Pp?: number): { x: number; y: number } | null {
  const Pv = Pp || perspOf(st, f)
  const a = X - f.vw / 2, b = Y - f.vh / 2, ct = Math.cos(st.tilt * RAD), stl = Math.sin(st.tilt * RAD)
  const den = Pv * ct + b * stl
  if (den <= 1e-6) return null
  const B = b * Pv / den, k = Pv / (Pv - B * stl)
  const ux = a / (k * st.Z), uy = B / st.Z, cy = Math.cos(st.yaw * RAD), sy = Math.sin(st.yaw * RAD)
  return { x: st.tx + ux * cy + uy * sy, y: st.ty - ux * sy + uy * cy }
}
export function clampState(st: Cam, f: Frame, zmin: number, zmax: number): Cam {
  st.tilt = Math.max(0, Math.min(TILT_MAX, st.tilt))
  st.Z = Math.max(zmin, Math.min(zmax, st.Z))
  st.tx = Math.max(-2, Math.min(f.W + 2, st.tx))
  st.ty = Math.max(-2, Math.min(f.D + 2, st.ty))
  return st
}

/** โหมดภาพตามระยะ (มีช่วงกันสลับ): roof = มีหลังคา (ซูมออก+เอียง) · cut = ตัดหลังคา (ซูมเข้า+เอียง) · มุมบน = โครงเสา+คาน ; lod0 = เก้าอี้แบน */
export function viewModes(st: Cam, f: Frame, prev: { roof: boolean; lod0: boolean }): { roof: boolean; lod0: boolean; cut: boolean } {
  const span = Math.min(f.vw, f.vh) / st.Z
  const tilted = st.tilt >= 12
  const roof = tilted && (prev.roof ? span >= 31 : span >= 35)
  const lod0 = st.tilt < 8 || (prev.lod0 ? span >= 31 : span >= 35)
  return { roof, lod0, cut: tilted && !roof }
}
/** ด้านที่หันหนีกล้อง (เผื่อ 8°) → ซ่อนทั้งชุด */
export function hiddenSides(yaw: number): { N: boolean; S: boolean; E: boolean; W: boolean } {
  const vx = Math.sin(yaw * RAD), vy = Math.cos(yaw * RAD), tol = -0.14
  return { N: -vy < tol, S: vy < tol, W: -vx < tol, E: vx < tol }
}
/** ชิ้นที่อยู่นอกจอ (เผื่อขอบ 80px) — true = ไม่ต้องวาด */
export function cullOff(cull: readonly Cull3d[], st: Cam, f: Frame, Pv: number): boolean[] {
  const mg = 80
  return cull.map(c => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
    for (const q of c.pts) {
      const p = project(q[0], q[1], q[2], st, f, Pv)
      if (!p) return false
      if (p.x < x0) x0 = p.x
      if (p.x > x1) x1 = p.x
      if (p.y < y0) y0 = p.y
      if (p.y > y1) y1 = p.y
    }
    return x1 < -mg || y1 < -mg || x0 > f.vw + mg || y0 > f.vh + mg
  })
}

function roofPts(scene: Scene3d, bi: number): [number, number, number][] {
  const b = scene.buildings[bi], it = scene.items[b.i]
  const o = 0.55, along = it.w >= it.h, L = along ? it.w : it.h, S2 = along ? it.h : it.w, hr = Math.max(0, L / 2 - S2 / 2)
  const c = Math.cos(it.rot * RAD), sn = Math.sin(it.rot * RAD)
  const loc: [number, number, number][] = [[-it.w / 2 - o, -it.h / 2 - o, b.H], [it.w / 2 + o, -it.h / 2 - o, b.H], [it.w / 2 + o, it.h / 2 + o, b.H], [-it.w / 2 - o, it.h / 2 + o, b.H]]
  if (along) loc.push([-hr, 0, b.H + b.rise], [hr, 0, b.H + b.rise])
  else loc.push([0, -hr, b.H + b.rise], [0, hr, b.H + b.rise])
  return loc.map(([u, v, z]) => [it.x + u * c - v * sn, it.y + u * sn + v * c, z])
}
/** อาคารที่ต้องเปิดหลังคา: อาคารที่มีโต๊ะที่เน้น + อาคารที่หลังคาบังโต๊ะที่เน้นบนจอ (prev = ชุดเดิม เผื่อขอบกว้างกว่า กันกระพริบ) */
export function xrayBuildings(scene: Scene3d, st: Cam, f: Frame, Pv: number, roofOn: boolean, prev: ReadonlySet<number>): Set<number> {
  const out = new Set<number>()
  const hl = scene.hl
  if (!roofOn || !hl) return out
  const hItem = scene.items[hl.i]
  const cy = Math.cos(st.yaw * RAD), sy = Math.sin(st.yaw * RAD)
  const uy = (x: number, y: number): number => (x - st.tx) * sy + (y - st.ty) * cy // มากขึ้น = ใกล้กล้อง (ล่างจอ)
  const tu = uy(hl.x, hl.y)
  for (let i = 0; i < scene.buildings.length; i++) {
    let x = i === hl.bi
    if (!x) {
      const b = scene.items[scene.buildings[i].i]
      const near = Math.max(...corners(b, 0.55).map(([a, c]) => uy(a, c)))
      if (tu < near) {
        const sp: Pt[] = []
        let ok = true
        for (const [a, c, z] of roofPts(scene, i)) { const p = project(a, c, z, st, f, Pv); if (!p) { ok = false; break } sp.push([p.x, p.y]) }
        if (ok) {
          const poly = hull(sp), g = prev.has(i) ? 1.6 : 0.5
          const pts = corners(hItem, g).concat([[hl.x, hl.y]])
          x = pts.some(([a, c]) => { const p = project(a, c, H3.table, st, f, Pv); return !!p && inPoly(poly, p.x, p.y) })
        }
      }
    }
    if (x) out.add(i)
  }
  return out
}

// ---------------------------------------------------------------------------
// จัดมุมกล้อง (พอดีจอ)
// ---------------------------------------------------------------------------
export interface Pad { l: number; r: number; t: number; b: number }
export interface FitCtx extends Frame {
  pad: Pad; viewRot: number
  /**
   * มีโต๊ะที่เน้น → เปิดมา/มุมบน = รอบโต๊ะของแขก (ไม่ส่ง = เฉพาะจอแคบ ≤ 700px แบบกรอบเต็มจอเดิม)
   * ผังในหน้าแขก (08/12/2569) ส่ง true เสมอ — จอคอมพิวเตอร์ก็เปิดมาที่โต๊ะของแขก (กล่องผังกว้างแค่ ~720px)
   */
  focus?: boolean
}
/** ระยะเผื่อของปุ่มบนแผนที่: มือถือ = ปุ่มคำอธิบายสีซ้ายบน + คอลัมน์ปุ่มขวา ; จอกว้าง = แผงคำอธิบายสีลอย (จอแคบกว่า 1000) */
export function safePad(vw: number, legendOver: boolean): Pad {
  return vw <= 700 ? { l: 8, r: 60, t: 58, b: 12 } : { l: legendOver ? 276 : 16, r: 64, t: 16, b: 16 }
}
/** ผังในหน้าแขก: ปุ่ม "คำอธิบายสี" ซ้ายบน + คอลัมน์ปุ่มขวาเสมอ (ทุกความกว้าง — แผงคำอธิบายสีเป็นแผงเปิดปิดลอยทับ ไม่กินที่) */
export const INLINE_PAD: Pad = { l: 8, r: 60, t: 58, b: 12 }
const focusMine = (ctx: FitCtx): boolean => ctx.focus ?? ctx.vw <= 700
export const defYaw = (viewRot: number, vw: number): number => viewRot + (vw <= 700 ? 10 : 15)

function boxOf(st: Cam, f: Frame, pts: readonly (Pt | [number, number, number])[]): Box | null {
  const Pv = perspOf(st, f)
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (const q of pts) {
    const p = project(q[0], q[1], q[2] || 0, st, f, Pv)
    if (!p) return null
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y)
  }
  return { x0, y0, x1, y1 }
}
/** กล้องที่เห็นจุด pts พอดีพื้นที่ว่างของจอ (ไม่นับใต้ปุ่ม) ที่มุมเอียง/ทิศของ base */
export function fitCam(pts: readonly Pt[], base: Partial<Cam> & { tilt: number; yaw: number }, ctx: FitCtx, from?: Cam): Cam {
  const pad = ctx.pad
  const st: Cam = { tx: from?.tx ?? ctx.W / 2, ty: from?.ty ?? ctx.D / 2, Z: from?.Z ?? 10, ...base }
  const ax0 = pad.l, ay0 = pad.t, ax1 = ctx.vw - pad.r, ay1 = ctx.vh - pad.b
  for (let pass = 0; pass < 4; pass++) {
    let lo = 0.3, hi = 400
    for (let i = 0; i < 32; i++) {
      st.Z = Math.sqrt(lo * hi)
      const b = boxOf(st, ctx, pts)
      if (b && b.x1 - b.x0 <= ax1 - ax0 && b.y1 - b.y0 <= ay1 - ay0) lo = st.Z
      else hi = st.Z
    }
    st.Z = lo
    const b = boxOf(st, ctx, pts)
    if (!b) break
    const g = unproject(ctx.vw / 2 + ((b.x0 + b.x1) / 2 - (ax0 + ax1) / 2), ctx.vh / 2 + ((b.y0 + b.y1) / 2 - (ay0 + ay1) / 2), st, ctx)
    if (g) { st.tx = g.x; st.ty = g.y }
  }
  return st
}
/** สัดส่วนพื้นที่จอที่เป็นที่ว่าง (ฟ้า/นอกส่วนที่แขกใช้) */
function voidFrac(st: Cam, ctx: FitCtx, core: Box): number {
  const Pv = perspOf(st, ctx), pad = ctx.pad
  let v = 0, n = 0
  for (let i = 0; i < 8; i++) for (let j = 0; j < 14; j++) {
    const g = unproject(pad.l + (ctx.vw - pad.l - pad.r) * (i + 0.5) / 8, pad.t + (ctx.vh - pad.t - pad.b) * (j + 0.5) / 14, st, ctx, Pv)
    n++
    if (!g || g.x < core.x0 || g.x > core.x1 || g.y < core.y0 || g.y > core.y1) v++
  }
  return v / n
}
/** เลื่อนกล้องให้จอเต็มไปด้วยพื้นที่งาน โดยจุดสำคัญ (pts) ยังอยู่ในจอ */
function settleView(st: Cam, pts: readonly Pt[], ctx: FitCtx, core: Box): Cam {
  const pad = ctx.pad
  const inside = (s2: Cam): boolean => { const b = boxOf(s2, ctx, pts); return !!b && b.x0 >= pad.l - 1 && b.x1 <= ctx.vw - pad.r + 1 && b.y0 >= pad.t - 1 && b.y1 <= ctx.vh - pad.b + 1 }
  let best = st, bv = voidFrac(st, ctx, core)
  for (let i = -6; i <= 6; i++) for (let j = -12; j <= 12; j++) {
    if (!i && !j) continue
    const g = unproject(ctx.vw / 2 + i * 16, ctx.vh / 2 + j * 16, st, ctx)
    if (!g) continue
    const s2 = { ...st, tx: g.x, ty: g.y }
    if (!inside(s2)) continue
    const v = voidFrac(s2, ctx, core) + 0.0004 * Math.hypot(i, j)
    if (v < bv - 0.004) { bv = v; best = s2 }
  }
  return best
}
const boxPts = (b: Box): Pt[] => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]]
/** จุดสำคัญของแขก: โต๊ะที่เน้น (+ โซนของโต๊ะ) + ทางเข้า (กว้างอย่างน้อย minW เมตร) */
function minePts(scene: Scene3d, minW: number, zoneToo: boolean): Pt[] {
  const hl = scene.hl as Hl3d
  const b = bbox(scene.items[hl.i], 2.2)
  if (zoneToo) {
    let zb: Box | null = null, za = 1e9
    for (const z of scene.items) {
      if (z.type !== 'zone' || /parking|bank/.test(surfaceOf(z.label))) continue
      const q = bbox(z)
      if (hl.x >= q.x0 && hl.x <= q.x1 && hl.y >= q.y0 && hl.y <= q.y1 && z.w * z.h < za) { za = z.w * z.h; zb = q }
    }
    if (zb) { b.x0 = Math.min(b.x0, zb.x0); b.y0 = Math.min(b.y0, zb.y0); b.x1 = Math.max(b.x1, zb.x1); b.y1 = Math.max(b.y1, zb.y1) }
  }
  const cx = (b.x0 + b.x1) / 2, hw = Math.max(minW / 2, (b.x1 - b.x0) / 2)
  b.x0 = Math.max(0, cx - hw); b.x1 = Math.min(scene.W, cx + hw)
  const pts = boxPts(b)
  const g = scene.gate
  if (g && Math.hypot(g.x - hl.x, g.y - hl.y) <= 60) for (const [u, v] of [[-2.5, -2], [2.5, -2], [2.5, 2], [-2.5, 2]]) pts.push([g.x + u, g.y + v])
  return pts
}
/** มุมที่เปิดมา: มือถือ + มีโต๊ะที่เน้น = รอบโต๊ะ + ทางเข้า (เอียง 46°) ; นอกนั้น = ทั้งงาน เอียง 50° — ทิศ = homeRot (หน้าแขก: ทางเข้าอยู่ล่างจอ) */
export function openCam(scene: Scene3d, ctx: FitCtx): Cam {
  const yaw = defYaw(scene.homeRot, ctx.vw)
  if (focusMine(ctx) && scene.hl) {
    const pts = minePts(scene, 18, false)
    const st = fitCam(pts, { tilt: 46, yaw }, ctx)
    st.Z = Math.min(st.Z, 24)
    return settleView(st, pts, ctx, scene.core)
  }
  return fitCam(boxPts(scene.core), { tilt: 50, yaw }, ctx)
}
/** มุมบน (มองตรงลง ทิศ = homeRot) */
export function topCam(scene: Scene3d, ctx: FitCtx): Cam {
  if (focusMine(ctx) && scene.hl) { const pts = minePts(scene, 16, true); return settleView(fitCam(pts, { tilt: 0, yaw: scene.homeRot }, ctx), pts, ctx, scene.core) }
  return fitCam(boxPts(scene.core), { tilt: 0, yaw: scene.homeRot }, ctx)
}
/** มุมเอียง (ทั้งงาน) */
export const tiltCam = (scene: Scene3d, ctx: FitCtx): Cam => fitCam(boxPts(scene.core), { tilt: ctx.vw <= 700 ? 46 : 50, yaw: defYaw(scene.homeRot, ctx.vw) }, ctx)
/** ซูมออกสุด = เห็นทั้งห้องจากมุมบน */
export const fitAllZ = (scene: Scene3d, ctx: FitCtx): number => fitCam([[0, 0], [scene.W, 0], [scene.W, scene.D], [0, scene.D]], { tilt: 0, yaw: scene.homeRot }, ctx).Z
/** ไปที่โต๊ะที่เน้น */
export function mineCam(scene: Scene3d, st: Cam, f: Frame, zmax: number): Partial<Cam> | null {
  if (!scene.hl) return null
  const Z = Math.max(18, Math.min(zmax, Math.min(60, Math.min(f.vw, f.vh) / 15)))
  return { tx: scene.hl.x, ty: scene.hl.y, Z, tilt: Math.min(48, Math.max(35, st.tilt || 45)) }
}
/** มุมต่างจากทิศเริ่มต้น (องศา 0–180) — ≥ 20° แสดงปุ่ม "หันกลับ" */
export function yawOff(yaw: number, viewRot: number, vw: number): number {
  return Math.abs(((yaw - defYaw(viewRot, vw)) % 360 + 540) % 360 - 180)
}

// ---------------------------------------------------------------------------
// ปุ่ม "อยู่ตรงไหน" ในผัง 3 มิติ (08/12/2569 — หน้าแขกเหลือแต่ผัง 3 มิติ) : เน้นทุกชิ้นของประเภทนั้น = หมุดสีน้ำเงิน + วงบนพื้น
// แล้วขยับกล้องให้เห็นครบ (+ โต๊ะของแขกถ้ามี ให้เห็นทางระหว่างกัน — แบบเดียวกับผัง 2 มิติ) ; แตะซ้ำ = เลิกเน้น กล้องอยู่ที่เดิม
// ---------------------------------------------------------------------------
/** ดัชนีของชิ้นที่เป็นจุดประเภท key */
export function landmarkHits(scene: Pick<Scene3d, 'lm'>, key: string | null | undefined): number[] {
  const out: number[] = []
  if (!key) return out
  scene.lm.forEach((m, i) => { if (m && m.key === key) out.push(i) })
  return out
}
/** หมุดของจุดที่เลือก (ความสำคัญเหนือป้ายอื่นทุกตัว ยกเว้นหมุดโต๊ะของแขก — ดู layoutLabels) */
export function landmarkLabels(scene: Pick<Scene3d, 'lm' | 'items' | 'bldOf'>, idx: readonly number[]): Label3d[] {
  const out: Label3d[] = []
  for (const i of idx) {
    const m = scene.lm[i], it = scene.items[i]
    if (!m || !it) continue
    out.push({ i, text: m.text, kind: 'lm', x: it.x, y: it.y, z: m.z, pri: 940, anchor: 'pin', bi: scene.bldOf[i] ?? -1 })
  }
  return out
}
/** อาคารที่มีจุดที่เลือกอยู่ข้างใน — ตัวขับเปิดหลังคาอาคารพวกนี้ (ไม่งั้นหลังคาบังทั้งวงและของข้างใน) */
export function landmarkBuildings(scene: Pick<Scene3d, 'bldOf'>, idx: readonly number[]): number[] {
  const out: number[] = []
  for (const i of idx) { const b = scene.bldOf[i]; if (b >= 0 && !out.includes(b)) out.push(b) }
  return out
}
export const LM_COLOR = '#1D4ED8'
/** วงบนพื้นรอบชิ้นที่เลือก (ขาว-น้ำเงิน เห็นได้บนหญ้า/พื้น/กรวด) — HTML ของกลุ่ม 3 มิติ วางเพิ่มในโลกตอนเลือก */
export function landmarkRingHtml(scene: Pick<Scene3d, 'items'>, idx: readonly number[]): string {
  let s = ''
  for (const i of idx) {
    const it = scene.items[i]
    if (!it) continue
    const g = 0.45, w = it.w + 2 * g, h = it.h + 2 * g
    const outer = F(w + 0.28, h + 0.28, T3(-(w + 0.28) / 2, -(h + 0.28) / 2, 0.05), 'transparent', 'f2 lmr', 'box-sizing:border-box;border:' + M(0.14) + ' solid #FFFFFF;border-radius:' + M(0.6))
    const ring = F(w, h, T3(-w / 2, -h / 2, 0.06), 'rgba(29,78,216,.14)', 'f2 lmr', 'box-sizing:border-box;border:' + M(0.24) + ' solid ' + LM_COLOR + ';border-radius:' + M(0.5))
    s += G(it.x, it.y, it.rot, outer + ring, ' data-lm="' + i + '"')
  }
  return s
}
/**
 * กล้องที่เห็นทุกจุดที่เลือก (+ โต๊ะของแขก) — อย่างน้อย 14 × 14 ม. (จุดเดียวไม่ซูมจนไม่รู้ว่าอยู่ตรงไหน) ซูมไม่เกิน 30 px/ม.
 * ทิศ = ทิศที่แขกหันอยู่ (cur) ไม่หมุนให้งง ; ดูมุมบนอยู่ = มุมบนต่อ ; นอกนั้นเอียงแบบมุมเริ่มต้น
 */
export function landmarkCam(scene: Scene3d, idx: readonly number[], ctx: FitCtx, cur: Cam): Cam | null {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  const add = (b: Box): void => { x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1) }
  for (const i of idx) if (scene.items[i]) add(bbox(scene.items[i], 0.8))
  if (!(x1 > x0)) return null
  if (scene.hl && scene.items[scene.hl.i]) add(bbox(scene.items[scene.hl.i], 1.2))
  const gx = Math.max(0, 14 - (x1 - x0)) / 2, gy = Math.max(0, 14 - (y1 - y0)) / 2
  const b: Box = { x0: x0 - gx, y0: y0 - gy, x1: x1 + gx, y1: y1 + gy }
  const top = cur.tilt < 4
  const st = fitCam(boxPts(b), { tilt: top ? 0 : ctx.vw <= 700 ? 46 : 50, yaw: cur.yaw }, ctx)
  st.Z = Math.min(st.Z, 30)
  return st
}

// ---------------------------------------------------------------------------
// หน้าต่างเลือกโต๊ะของหลังร้าน (แท็บแขก) แบบผัง 3 มิติ — 09/12/2569 บอส: "ตอนกดเลือกโต๊ะให้เด้งเป็นป็อปอัพผัง 3D ขึ้นมาครับ
//   แล้วกดเลือกตามที่นั่งได้เลย แล้วก็แสดงด้วยว่าที่นั่งนั้นมีชื่อใครแล้วบ้าง"
// - เก้าอี้ในฉากเป็นแถบรวมต่อฝั่ง (chairStrip) ไม่ใช่ชิ้น DOM ทีละตัว → หาเก้าอี้ที่แตะด้วยการฉายจุดกลางเก้าอี้ลงจอ (project)
//   แล้วเลือกตัวใกล้สุดในรัศมี PICK_RADIUS px (เป้าแตะกว้าง 44px) ; เก้าอี้บนจอเล็กกว่า PICK_MIN_CHAIR_PX (ซูมออกไกล) = แตะได้แค่โต๊ะ
// - แตะบนหน้าโต๊ะ = โต๊ะเสมอ (ไม่ใช่เก้าอี้ใกล้ขอบ) ; โต๊ะใต้หลังคาที่ยังปิดอยู่ = แตะไม่ได้ (มองไม่เห็น)
// - ชั้นเพิ่มในโลก (pickOverlayHtml): สีหน้าโต๊ะตามความเต็ม (สีชุดเดียวกับรายการ — ผู้เรียกส่งมา) · เก้าอี้ที่มีคนแล้วสีเข้ม · วงน้ำเงินรอบโต๊ะที่เลือก
// - ป้าย (pickSeatLabels): "เลขที่นั่ง ชื่อสั้น" ต่อกลุ่มเก้าอี้ติดกันของแต่ละกลุ่มแขก — โต๊ะที่เลือกแสดงเสมอ + เลขเก้าอี้ว่าง ; โต๊ะอื่นเมื่อซูมใกล้
// ---------------------------------------------------------------------------
/**
 * เก้าอี้ 1 ตัว: โต๊ะ (ดัชนีของ) + รหัสเก้าอี้ + จุดกลาง (พิกัดโลก) + รัศมี
 * x/y = เก้าอี้ 3 มิติ (ใกล้) · fx/fy = เก้าอี้แบนบนพื้น (ไกล/มุมบน — lod0) ; ต่างกันเฉพาะโต๊ะกลมที่ยืดเป็นวงรี (ดู pickChairs)
 */
export interface PickChair { i: number; key: string; x: number; y: number; fx: number; fy: number; r: number }
/** info = แตะป้าย "เลข ชื่อ" ของเก้าอี้ที่มีคนแล้ว — ดูข้อมูลอย่างเดียว (ผู้เรียกห้ามจัดใครลงเก้าอี้นี้) */
export type PickHit = { kind: 'chair'; i: number; key: string; info?: boolean } | { kind: 'table'; i: number }
/** สีโต๊ะ/เก้าอี้ที่มีคน/โต๊ะที่เลือก (focus -1 = ไม่มี) */
export interface PickPaint {
  tables: readonly { i: number; fill: string; rim: string; ink?: string }[]
  taken: readonly { i: number; key: string }[]
  focus: number
  /** 10/12/2569 แท็บผังภาพรวมงาน: กรอบสี่เหลี่ยมสีส้มรอบโต๊ะเหล่านี้ (แตะการ์ด "3 คน · 4 โต๊ะ") */
  boxes?: readonly number[]
}
export interface PickMarks extends PickPaint { labels: readonly Label3d[] }
/** ที่นั่งที่มีคนแล้ว 1 ตัว (party = กลุ่มแขก — ป้ายรวมเก้าอี้ติดกันของกลุ่มเดียวกัน) */
export interface PickSeat {
  i: number; key: string; label: string; name: string; party: string
  /** 09/12/2569 ชื่อตรงคำค้นในหน้าต่างเลือกโต๊ะ — ป้ายสีเหลือง (เจอไม่เกิน PICK_HIT_FORCE กลุ่ม = ไม่ต้องซูม) */
  hit?: boolean
}
/** 09/12/2569 คนที่โต๊ะ i ที่ไม่มีเก้าอี้ในผัง (โต๊ะเกิน) — ป้ายกลางโต๊ะ "เสริม ชื่อ" (full) / "รอที่นั่ง ชื่อ" (ยังมีเก้าอี้ว่าง) ; n = ขาดกี่ที่ */
export interface PickExtra { i: number; name: string; party: string; n: number; full: boolean; hit?: boolean }
export const PICK_RADIUS = 22
/** ชื่อที่ตรงคำค้นไม่เกินกี่กลุ่มจึงขึ้นป้ายโดยไม่ต้องซูม (หน้าต่างเลือกโต๊ะ) */
export const PICK_HIT_FORCE = 5
export const PICK_MIN_CHAIR_PX = 7
export const PICK_COLOR = '#1D4ED8'
/** 10/12/2569 กรอบโต๊ะที่ตรงการ์ดจำนวนคน (แท็บผังภาพรวมงาน) — คนละสีกับวงน้ำเงินของโต๊ะที่เลือก */
export const PICK_BOX_COLOR = '#EA580C'
export const PICK_TAKEN = '#3F3F46'
/**
 * ความสูงของ "จุดเก้าอี้" ตอนแตะ/วางเลขเก้าอี้ว่าง/วางเครื่องหมายเก้าอี้มีคน (เมตร) — ระหว่างที่นั่งกับขอบพนัก เหนือหน้าโต๊ะ (0.75)
 * ที่นั่งจริง (0.45) ของเก้าอี้ฝั่งไกลถูกหน้าโต๊ะบัง และของฝั่งใกล้ถูกพนักบัง → แตะ/เห็นที่ความสูงนี้แทน (ตรวจในเบราว์เซอร์ 09/12/2569)
 */
export const PICK_CHAIR_Z = H3.back - 0.1
/** ระยะเก้าอี้จากขอบโต๊ะ (เมตร) — CHAIR_GAP ของ lib/seatingChairs.ts (ไฟล์นี้ import ตอนรันไม่ได้) */
const PK_GAP = 0.22
const isRound = (it: Pick<Item3d, 'shape'>): boolean => it.shape === 'round' || !it.shape

/**
 * เก้าอี้ทุกตัวของทุกโต๊ะ (ตำแหน่งเดียวกับที่ฉากวาด — deps.chairSlots ชุดเดียวกัน)
 * 09/12/2569 (ตรวจทาน) โต๊ะกลมที่ยืดเป็นวงรี (ตัวเลือก "ยืดได้" ในหน้าแก้ผัง): ฉาก 3 มิติวาดหน้าโต๊ะเป็นวงกลม (เส้นผ่าศูนย์กลาง = ด้านสั้น)
 *   และวงเก้าอี้ 3 มิติบนวงกลมรัศมี ด้านสั้น/2 + 0.22 ที่มุมเดียวกับช่อง — แต่เก้าอี้แบนบนพื้น (ไกล/มุมบน) อยู่ที่ช่องจริงบนวงรี
 *   → x/y = บนวงกลม (ตรงเก้าอี้ 3 มิติ) · fx/fy = ช่องจริง (ตรงเก้าอี้แบน) ; โต๊ะอื่นทุกแบบ x/y = fx/fy เหมือนเดิม
 */
export function pickChairs(scene: Pick<Scene3d, 'items'>, deps: Pick<Map3dDeps, 'chairSlots' | 'chairRadius'>): PickChair[] {
  const out: PickChair[] = []
  for (const it of scene.items) {
    if (it.type !== 'table' || !(it.seats > 0)) continue
    const ci = { type: 'table', shape: it.shape || undefined, seats: it.seats, w: it.w, h: it.h }
    const r = deps.chairRadius(ci)
    const c = Math.cos(it.rot * RAD), sn = Math.sin(it.rot * RAD)
    const oval = isRound(it) && Math.abs(it.w - it.h) > 1e-6
    const rc = Math.min(it.w, it.h) / 2 + PK_GAP
    for (const q of deps.chairSlots(ci)) {
      const fx = r3(it.x + q.x * c - q.y * sn), fy = r3(it.y + q.x * sn + q.y * c)
      if (!oval) { out.push({ i: it.i, key: q.key, x: fx, y: fy, fx, fy, r }); continue }
      const a = Math.atan2(q.y / (it.h / 2 + PK_GAP), q.x / (it.w / 2 + PK_GAP)) // มุมเดียวกับที่ฉากหมุนเก้าอี้
      const lx = rc * Math.cos(a), ly = rc * Math.sin(a)
      out.push({ i: it.i, key: q.key, x: r3(it.x + lx * c - ly * sn), y: r3(it.y + lx * sn + ly * c), fx, fy, r })
    }
  }
  return out
}

/** ขอบหน้าโต๊ะ (โต๊ะกลม = 16 เหลี่ยม) ขยายออก grow เมตร */
function topPoly(it: Item3d, grow = 0): Pt[] {
  if (!isRound(it)) return corners(it, grow)
  const R = Math.min(it.w, it.h) / 2 + grow, out: Pt[] = []
  for (let k = 0; k < 16; k++) { const a = (k / 16) * 2 * Math.PI; out.push([it.x + R * Math.cos(a), it.y + R * Math.sin(a)]) }
  return out
}

/**
 * แตะที่ (X, Y) บนจอ (px จากมุมซ้ายบนของผัง) โดนอะไร: 1) หน้าโต๊ะ → โต๊ะ 2) เก้าอี้ใกล้สุดในรัศมี → เก้าอี้ 3) รอบโต๊ะ (แถวเก้าอี้) → โต๊ะ ; ไม่โดน = null
 * hidden(bi) = อาคาร bi ยังปิดหลังคาอยู่ (ของข้างในมองไม่เห็น) ; chairZ = ความสูงของเก้าอี้ที่เห็น (ระยะไกล/มุมบนเก้าอี้แบนบนพื้น = 0)
 * chairZ ≤ 0 = เก้าอี้แบน → ใช้ตำแหน่งเก้าอี้แบน (fx/fy — โต๊ะกลมยืดเป็นวงรีต่างจากเก้าอี้ 3 มิติ ดู pickChairs)
 * ป้ายบนจอ (ไม่รับนิ้ว) ทับอยู่บนสุด — ผู้เรียกลอง pickLabelAt ก่อน
 */
export function pickAt(
  scene: Pick<Scene3d, 'items' | 'bldOf'>, chairs: readonly PickChair[], st: Cam, f: Frame, X: number, Y: number,
  o: { hidden?: (bi: number) => boolean; chairZ?: number; radius?: number } = {},
): PickHit | null {
  const Pv = perspOf(st, f)
  const off = (i: number): boolean => { const b = scene.bldOf[i] ?? -1; return b >= 0 && !!o.hidden && o.hidden(b) }
  const onScreen = (poly: readonly Pt[], z: number): Pt[] | null => {
    const out: Pt[] = []
    for (const [x, y] of poly) { const p = project(x, y, z, st, f, Pv); if (!p) return null; out.push([p.x, p.y]) }
    return out
  }
  const tables = scene.items.filter(it => it.type === 'table' && !off(it.i))
  const closest = (list: readonly Item3d[]): number => {
    let best = list[0].i, bd = Infinity
    for (const it of list) {
      const p = project(it.x, it.y, H3.table, st, f, Pv)
      const d = p ? Math.hypot(p.x - X, p.y - Y) : Infinity
      if (d < bd) { bd = d; best = it.i }
    }
    return best
  }
  const onTop = tables.filter(it => { const sp = onScreen(topPoly(it), H3.table); return !!sp && inPoly(sp, X, Y) })
  if (onTop.length) return { kind: 'table', i: closest(onTop) }
  const R = o.radius ?? PICK_RADIUS, z = o.chairZ ?? PICK_CHAIR_Z, flat = z <= 0
  let best: PickChair | null = null, bd = Infinity
  for (const c of chairs) {
    if (off(c.i)) continue
    const p = flat ? project(c.fx, c.fy, z, st, f, Pv) : project(c.x, c.y, z, st, f, Pv)
    if (!p || 2 * c.r * p.s < PICK_MIN_CHAIR_PX) continue
    const d = Math.hypot(p.x - X, p.y - Y)
    if (d <= Math.max(R, 1.2 * c.r * p.s) && d < bd) { bd = d; best = c }
  }
  if (best) return { kind: 'chair', i: best.i, key: best.key }
  const reach = new Map<number, number>()
  for (const c of chairs) reach.set(c.i, Math.max(reach.get(c.i) ?? 0, PK_GAP + 2 * c.r + 0.15))
  const near = tables.filter(it => { const sp = onScreen(topPoly(it, reach.get(it.i) ?? 0.3), z); return !!sp && inPoly(sp, X, Y) })
  return near.length ? { kind: 'table', i: closest(near) } : null
}

/**
 * กล้องไปที่โต๊ะ i (แตะโต๊ะ / แตะโต๊ะแนะนำ / พิมพ์รหัส): ทั้งโต๊ะ + เก้าอี้ + ป้ายอยู่กลางพื้นที่เหนือการ์ดด้านล่าง (bottom px)
 * ซูมให้เก้าอี้ห่างกันบนจอราว 40px (ไม่เกิน zmax = ความคมของภาพ ; ไม่ล้นพื้นที่) ; ทิศเดิม ; มุมบนอยู่ = มุมบนต่อ ; นอกนั้นเอียง 34–48°
 */
export function pickFocusCam(scene: Pick<Scene3d, 'items'>, chairs: readonly PickChair[], i: number, ctx: FitCtx, cur: Cam, zmax: number, bottom = 0): Cam | null {
  const it = scene.items[i]
  if (!it) return null
  const mine = chairs.filter(c => c.i === i)
  let reach = Math.hypot(it.w, it.h) / 2
  for (const c of mine) reach = Math.max(reach, Math.hypot(c.x - it.x, c.y - it.y) + c.r)
  let pitch = Infinity
  for (let a = 0; a < mine.length; a++) for (let b = a + 1; b < mine.length; b++) pitch = Math.min(pitch, Math.hypot(mine[a].x - mine[b].x, mine[a].y - mine[b].y))
  if (!(pitch > 0.2 && Number.isFinite(pitch))) pitch = 0.6
  const R = reach + 0.6
  const pad = { ...ctx.pad, b: ctx.pad.b + Math.max(0, Math.min(ctx.vh * 0.55, bottom || 0)) }
  const c2: FitCtx = { ...ctx, pad }
  const tilt = cur.tilt < 4 ? 0 : Math.min(48, Math.max(34, cur.tilt))
  const fit = fitCam([[it.x - R, it.y - R], [it.x + R, it.y - R], [it.x + R, it.y + R], [it.x - R, it.y + R]], { tilt, yaw: cur.yaw }, c2)
  const st: Cam = { tx: it.x, ty: it.y, Z: Math.max(4, Math.min(zmax, fit.Z, Math.max(16, 40 / pitch))), tilt, yaw: cur.yaw }
  const X0 = (pad.l + ctx.vw - pad.r) / 2, Y0 = (pad.t + ctx.vh - pad.b) / 2
  for (let k = 0; k < 3; k++) {
    const p = project(it.x, it.y, H3.table, st, ctx)
    if (!p) break
    const g = unproject(ctx.vw / 2 + (p.x - X0), ctx.vh / 2 + (p.y - Y0), st, ctx)
    if (!g) break
    st.tx = g.x; st.ty = g.y
  }
  return st
}

/** สีจากผู้เรียก (#hex / rgb(...) / rgba(...) รวม var(--…)) — อื่นๆ = ค่าสำรอง (กันข้อความแปลกปลอมใน style) */
const PK_COL_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\([0-9a-zA-Z\s,.%()_-]*\))$/
const pkCol = (c: unknown, d: string): string => (typeof c === 'string' && PK_COL_RE.test(c.trim()) ? c.trim() : d)
const pkIn = (scene: Pick<Scene3d, 'bldOf'>, i: number): string => { const b = scene.bldOf[i] ?? -1; return b >= 0 ? 'inB i' + b : '' }

/** วงน้ำเงินบนพื้นรอบโต๊ะที่เลือก (นอกแถวเก้าอี้ — ขาว-น้ำเงิน เห็นได้บนทุกพื้น) */
function pickRingHtml(scene: Pick<Scene3d, 'items' | 'bldOf'>, chairs: readonly PickChair[], i: number): string {
  const it = scene.items[i]
  let ext = 0.35
  for (const c of chairs) if (c.i === i) ext = Math.max(ext, PK_GAP + 2 * c.r + 0.2)
  const round = isRound(it)
  const w = (round ? Math.min(it.w, it.h) : it.w) + 2 * ext, h = (round ? Math.min(it.w, it.h) : it.h) + 2 * ext
  const rad = (v: number): string => M(round ? v / 2 : 0.5)
  const outer = F(w + 0.28, h + 0.28, T3(-(w + 0.28) / 2, -(h + 0.28) / 2, 0.05), 'transparent', 'f2 pkr', 'box-sizing:border-box;border:' + M(0.14) + ' solid #FFFFFF;border-radius:' + rad(w + 0.28))
  const ring = F(w, h, T3(-w / 2, -h / 2, 0.06), 'rgba(29,78,216,.12)', 'f2 pkr', 'box-sizing:border-box;border:' + M(0.2) + ' solid ' + PICK_COLOR + ';border-radius:' + rad(w))
  return G(it.x, it.y, it.rot, outer + ring, ' data-pkf="' + i + '"', pkIn(scene, i))
}

/**
 * 10/12/2569 บอส: "กดไปก็จะบอกตำแหน่งพิกัดโต๊ะเหล่านี้ว่าอยู่ตรงไหนโดยทำเป็นสี่เหลี่ยมรอบโต๊ะใน 3D"
 * กรอบสี่เหลี่ยม (มุมมนนิดเดียว แม้โต๊ะกลม) รอบโต๊ะ i รวมเก้าอี้ — ขอบขาวด้านนอกให้เห็นบนพื้นทุกสี
 */
function pickBoxHtml(scene: Pick<Scene3d, 'items' | 'bldOf'>, chairs: readonly PickChair[], i: number): string {
  const it = scene.items[i]
  let ext = 0.45
  for (const c of chairs) if (c.i === i) ext = Math.max(ext, PK_GAP + 2 * c.r + 0.3)
  const round = isRound(it)
  const w = (round ? Math.min(it.w, it.h) : it.w) + 2 * ext, h = (round ? Math.min(it.w, it.h) : it.h) + 2 * ext
  const outer = F(w + 0.3, h + 0.3, T3(-(w + 0.3) / 2, -(h + 0.3) / 2, 0.05), 'transparent', 'f2 pkr', 'box-sizing:border-box;border:' + M(0.15) + ' solid #FFFFFF;border-radius:' + M(0.3))
  const box = F(w, h, T3(-w / 2, -h / 2, 0.06), 'rgba(234,88,12,.14)', 'f2 pkr', 'box-sizing:border-box;border:' + M(0.22) + ' solid ' + PICK_BOX_COLOR + ';border-radius:' + M(0.22))
  return G(it.x, it.y, it.rot, outer + box, ' data-pkb="' + i + '"', pkIn(scene, i))
}

/** HTML ของชั้นเพิ่มในโลก (ตัวขับใส่ไว้ใน <b class="g pkov"> — เปลี่ยนสถานะ = เขียนชั้นนี้ใหม่ ไม่สร้างฉากใหม่) */
export function pickOverlayHtml(scene: Pick<Scene3d, 'items' | 'bldOf'>, chairs: readonly PickChair[], m: PickPaint): string {
  let s = ''
  for (const t of m.tables) {
    const it = scene.items[t.i]
    if (!it || it.type !== 'table') continue
    const line = 'box-sizing:border-box;border:' + M(0.12) + ' solid ' + pkCol(t.rim, TABLE_COL.line)
    const fill = pkCol(t.fill, TABLE_COL.top), z = H3.table + 0.04
    const R = Math.min(it.w, it.h) / 2
    const face = isRound(it) ? F(2 * R, 2 * R, T3(-R, -R, z), fill, 'f2 rd', line) : F(it.w, it.h, T3(-it.w / 2, -it.h / 2, z), fill, 'f2', line)
    s += G(it.x, it.y, it.rot, face, ' data-pk="' + it.i + '"', pkIn(scene, it.i))
  }
  const pos = new Map<string, PickChair>()
  for (const c of chairs) pos.set(c.i + ':' + c.key, c)
  for (const t of m.taken) {
    const c = pos.get(t.i + ':' + t.key)
    if (!c) continue
    const r = c.r * 0.92
    const disc = (z: number, cls: string): string => F(2 * r, 2 * r, T3(-r, -r, z), PICK_TAKEN, cls, 'box-sizing:border-box;border:' + M(0.04) + ' solid #FFFFFF')
    // ใกล้ = ลอยเหนือที่นั่งที่ความสูงจุดเก้าอี้ (ไม่ถูกหน้าโต๊ะ/พนักบัง — ซ่อนพร้อมเก้าอี้ 3 มิติ) ; ไกล/มุมบน = แบนบนพื้นทับเก้าอี้แบน (.pkl — CSS ของหน้าต่างเลือกโต๊ะ)
    // โต๊ะกลมยืดเป็นวงรี: เก้าอี้แบนคนละจุดกับเก้าอี้ 3 มิติ (fx/fy) → แยกเป็น 2 กลุ่ม
    const near = disc(PICK_CHAIR_Z, 'f2 rd ch'), low = disc(0.04, 'f2 rd pkl')
    s += c.fx === c.x && c.fy === c.y ? G0(c.x, c.y, near + low, pkIn(scene, c.i)) : G0(c.x, c.y, near, pkIn(scene, c.i)) + G0(c.fx, c.fy, low, pkIn(scene, c.i))
  }
  for (const i of m.boxes ?? []) if (scene.items[i] && scene.items[i].type === 'table') s += pickBoxHtml(scene, chairs, i)
  if (m.focus >= 0 && scene.items[m.focus]) s += pickRingHtml(scene, chairs, m.focus)
  return s
}

/** เลขที่นั่งแบบสั้นบนป้าย: ["5","6","7"] → "5–7" ; ["1","3"] → "1, 3" ; ["5","6"] → "5–6" ; ไม่ใช่ตัวเลขล้วน = คั่นด้วยจุลภาค */
export function seatRange(labels: readonly string[]): string {
  const ls = Array.from(new Set(labels.map(l => String(l).trim()).filter(Boolean)))
  if (!ls.every(l => /^\d+$/.test(l))) return ls.join(', ')
  const s = ls.map(Number).sort((a, b) => a - b), out: string[] = []
  for (let i = 0; i < s.length;) {
    let j = i
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++
    out.push(j > i ? s[i] + '–' + s[j] : String(s[i]))
    i = j + 1
  }
  return out.join(', ')
}
const clipName = (s: string, n: number): string => { const a = Array.from(s.trim()); return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join('') }

/**
 * ป้ายของหน้าต่างเลือกโต๊ะ: เก้าอี้ที่มีคนแล้ว = "เลข ชื่อ" ต่อกลุ่มเก้าอี้ติดกัน (ห่าง < 1 ม.) ของกลุ่มแขกเดียวกัน
 * โต๊ะที่เลือก (focus) แสดงเสมอ ความสำคัญเหนือรหัสโต๊ะ + เลขเก้าอี้ว่างทุกตัว (focusNums = รหัสเก้าอี้ → เลข) ;
 * โต๊ะอื่นแสดงเมื่อซูมใกล้ (minScale) และหลบรหัสโต๊ะ
 */
export function pickSeatLabels(
  scene: Pick<Scene3d, 'items' | 'bldOf'>, chairs: readonly PickChair[], seats: readonly PickSeat[], focus: number,
  focusNums?: Readonly<Record<string, string>> | null, extras: readonly PickExtra[] = [],
): Label3d[] {
  const pos = new Map<string, PickChair>()
  for (const c of chairs) pos.set(c.i + ':' + c.key, c)
  const used = new Set<string>()
  const groups = new Map<string, { i: number; name: string; hit: boolean; list: { label: string; x: number; y: number; key: string }[] }>()
  for (const s of seats) {
    const id = s.i + ':' + s.key
    const c = pos.get(id)
    if (!c || used.has(id)) continue
    used.add(id)
    const gk = s.i + '|' + s.party
    const g = groups.get(gk)
    if (g) { g.list.push({ label: s.label, x: c.x, y: c.y, key: s.key }); if (s.hit) g.hit = true }
    else groups.set(gk, { i: s.i, name: s.name, hit: !!s.hit, list: [{ label: s.label, x: c.x, y: c.y, key: s.key }] })
  }
  // 09/12/2569 ชื่อที่ตรงคำค้น: เจอไม่เกิน PICK_HIT_FORCE กลุ่ม = ขึ้นโดยไม่ต้องซูม ; เจอเยอะ = ซูมก่อนเหมือนป้ายอื่น (ไม่บังรหัสโต๊ะทั้งผัง)
  const hitParties = new Set(seats.filter(s => s.hit).map(s => s.party).concat(extras.filter(e => e.hit).map(e => e.party)))
  const force = hitParties.size > 0 && hitParties.size <= PICK_HIT_FORCE
  const out: Label3d[] = []
  groups.forEach(g => {
    const cs = g.list
    const root = cs.map((_, k) => k)
    const find = (k: number): number => { while (root[k] !== k) k = root[k] = root[root[k]]; return k }
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) if (Math.hypot(cs[a].x - cs[b].x, cs[a].y - cs[b].y) < 1) root[find(b)] = find(a)
    const parts = new Map<number, typeof cs>()
    cs.forEach((c, k) => { const r = find(k); const p = parts.get(r); if (p) p.push(c); else parts.set(r, [c]) })
    const f = g.i === focus
    parts.forEach(p => {
      const spec: Label3d = {
        i: g.i, text: (seatRange(p.map(c => c.label)) + ' ' + clipName(g.name, 12)).trim(), kind: 'pk',
        x: r3(p.reduce((a, c) => a + c.x, 0) / p.length), y: r3(p.reduce((a, c) => a + c.y, 0) / p.length), z: H3.back + 0.12,
        // โต๊ะที่เลือก: ชื่อตรง 960 > ชื่ออื่น 930 ; โต๊ะอื่น: ชื่อตรง 890 (ต่ำกว่าป้ายของโต๊ะที่เลือก + เลขเก้าอี้ว่าง 900 — ไม่บังที่นั่งที่จะแตะ) > รหัสโต๊ะ 700 > ชื่ออื่น 690
        pri: f ? (g.hit ? 960 : 930) : g.hit ? 890 : 690, anchor: 'b', bi: scene.bldOf[g.i] ?? -1, key: p[0].key,
      }
      if (g.hit) spec.hit = true
      if (!f && !(g.hit && force)) spec.minScale = 22
      out.push(spec)
    })
  })
  // 09/12/2569 บอส: "ต้องเห็นชื่ออยู่ในโต๊ะให้ครบทุกคน" — คนที่เกินเก้าอี้ = ป้ายกลางโต๊ะ (ไม่ผูกเก้าอี้ แตะแล้วเป็นการแตะโต๊ะ)
  //   ความสำคัญต่ำกว่ารหัสโต๊ะ (700) นิดเดียว → รหัสโต๊ะวางก่อน ป้ายนี้หลบขึ้น/ลงเป็นแถว (เหมือนป้ายชื่อที่นั่ง)
  const at = new Map<number, Pick<Item3d, 'x' | 'y'>>()
  for (const it of scene.items) at.set(it.i, it)
  for (const e of extras) {
    const it = at.get(e.i)
    if (!it || !(e.n > 0)) continue
    const f = e.i === focus
    const spec: Label3d = {
      i: e.i, text: ((e.full ? 'เสริม' : 'รอที่นั่ง') + (e.n > 1 ? ' ×' + e.n : '') + ' ' + clipName(e.name, 12)).trim(), kind: 'pk',
      x: it.x, y: it.y, z: H3.back + 0.12, pri: f ? (e.hit ? 699.5 : 699) : e.hit ? 889 : 689, anchor: 'b', bi: scene.bldOf[e.i] ?? -1,
    }
    if (e.hit) spec.hit = true
    if (!f && !(e.hit && force)) spec.minScale = 22
    out.push(spec)
  }
  if (focus >= 0 && focusNums) {
    for (const c of chairs) {
      if (c.i !== focus || used.has(c.i + ':' + c.key)) continue
      const label = focusNums[c.key]
      if (typeof label !== 'string' || !label) continue
      out.push({ i: c.i, text: label, kind: 'pkf', x: c.x, y: c.y, z: PICK_CHAIR_Z, pri: 900, anchor: 'c', bi: scene.bldOf[c.i] ?? -1, key: c.key })
    }
  }
  return out
}

/**
 * 09/12/2569 (ตรวจทาน) แตะโดนป้ายของหน้าต่างเลือกโต๊ะที่แสดงอยู่ไหม — ป้ายวาดทับบนสุดแต่ไม่รับนิ้ว (pointer-events:none)
 * เดิมแตะป้ายชื่อ = ทะลุไปหาเก้าอี้ใต้ป้าย ซึ่งอาจเป็นเก้าอี้ว่างข้างๆ ที่เลขถูกป้ายชื่อบังไว้ → จัดแขกลงเก้าอี้ที่มองไม่เห็นเลข
 * - ป้าย "เลข ชื่อ" (pk) = เก้าอี้ที่มีคนของกลุ่มนั้น แบบ info (ดูข้อมูลอย่างเดียว — ไม่จัดใคร)
 * - เลขเก้าอี้ว่าง (pkf) = เก้าอี้ตัวนั้นเอง (เลขที่ผู้ใช้เห็นและแตะ)
 * ป้ายที่วางทีหลังอยู่บนกว่า → ไล่จากท้าย ; ขอบเผื่อ 2px ; ไม่โดนป้าย = null (ผู้เรียกใช้ pickAt ต่อ)
 */
export function pickLabelAt(lbs: readonly LabelRt[], X: number, Y: number): PickHit | null {
  for (let k = lbs.length - 1; k >= 0; k--) {
    const l = lbs[k], s = l.spec
    if (!l.on || (s.kind !== 'pk' && s.kind !== 'pkf') || !s.key) continue
    if (X < l.x - 2 || X > l.x + l.w + 2 || Y < l.y - 2 || Y > l.y + l.h + 2) continue
    return s.kind === 'pk' ? { kind: 'chair', i: s.i, key: s.key, info: true } : { kind: 'chair', i: s.i, key: s.key }
  }
  return null
}

// ---------------------------------------------------------------------------
// ป้ายบนจอ (2 มิติ ทับภาพ 3 มิติ) — ความสำคัญ + หลบกัน
// ---------------------------------------------------------------------------
/** สถานะป้ายตอนวาง (ขนาดวัดจาก DOM) — layoutLabels เขียน on/x/y/alt */
/** stem (09/12/2569) = ป้ายชื่อที่นั่งที่ถูกดันออกไปแถวถัดไป: ความยาวเส้นโยงลงเก้าอี้ (px ; + = เส้นอยู่ใต้ป้าย, − = เหนือป้าย, 0 = ไม่มี) ; sx = ตำแหน่งเส้นในป้าย (px จากขอบซ้าย = ตรงเก้าอี้) */
export interface LabelRt { spec: Label3d; w: number; h: number; on: boolean; x: number; y: number; alt: number; stem?: number; sx?: number }
/** หมุดโต๊ะที่เน้น: ป้าย (pill) + เส้นโยง + จุด ; edge = โต๊ะอยู่นอกจอ ป้ายติดขอบ */
export interface MineRt {
  w: number; h: number; on: boolean; cand: number; edge: boolean
  px: number; py: number
  lead: { x: number; y: number; ang: number; len: number } | null
  dot: { x: number; y: number } | null
}
export interface LabelCtx {
  st: Cam; f: Frame; Pv: number; roofOn: boolean; lod0: boolean; xray: ReadonlySet<number>; hud: readonly Box[]
  /** ชิ้นที่ป้ายชื่อ (obj) ซ่อนไว้ — ชิ้นที่มีหมุด "อยู่ตรงไหน" อยู่แล้ว (ข้อความเดียวกันไม่ขึ้นสองที่) */
  hideObj?: ReadonlySet<number>
}

const ov = (a: Box, b: Box): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0
// หมุดโต๊ะที่เน้น: ลองวางป้ายรอบโต๊ะ 6 ทิศ เลือกทิศที่ไม่บังโต๊ะอื่น (มีเส้นโยงไปที่โต๊ะ)
const DIRS: Pt[] = [[0, -1], [0.77, -0.64], [-0.77, -0.64], [1, 0], [-1, 0], [0, 1]]
const LEAD = 26
const CANDS: [number, number, number][] = DIRS.map(d => [d[0], d[1], LEAD] as [number, number, number]).concat(DIRS.map(d => [d[0], d[1], LEAD * 2.4] as [number, number, number]))
function segHits(x0: number, y0: number, x1: number, y1: number, r: Box): boolean {
  let t0 = 0, t1 = 1
  const dx = x1 - x0, dy = y1 - y0
  for (const [p, q] of [[-dx, x0 - r.x0], [dx, r.x1 - x0], [-dy, y0 - r.y0], [dy, r.y1 - y0]]) {
    if (p === 0) { if (q < 0) return false; continue }
    const t = q / p
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t } else { if (t < t0) return false; if (t < t1) t1 = t }
  }
  return true
}
/** ย้ายกล่อง r ออกจากปุ่ม/แผงบนจอ (ขึ้น/ลง/ซ้าย/ขวา ระยะน้อยสุด ไม่ล้นจอ) — ทับทุกทางเลือก = คืนที่เดิม */
function dodgeBoxes(r: Box, avoid: readonly Box[], f: Frame): Box {
  let cur = r
  for (let pass = 0; pass < 3; pass++) {
    const h = avoid.find(q => ov(cur, q))
    if (!h) return cur
    const w = cur.x1 - cur.x0, hh = cur.y1 - cur.y0
    const opts: Box[] = [
      { x0: cur.x0, x1: cur.x1, y0: h.y0 - hh - 2, y1: h.y0 - 2 },
      { x0: cur.x0, x1: cur.x1, y0: h.y1 + 2, y1: h.y1 + hh + 2 },
      { x0: h.x0 - w - 2, x1: h.x0 - 2, y0: cur.y0, y1: cur.y1 },
      { x0: h.x1 + 2, x1: h.x1 + w + 2, y0: cur.y0, y1: cur.y1 },
    ].filter(b => b.x0 >= 3 && b.y0 >= 3 && b.x1 <= f.vw - 3 && b.y1 <= f.vh - 3)
    if (!opts.length) return cur
    const cost = (b: Box): number => Math.abs(b.x0 - r.x0) + Math.abs(b.y0 - r.y0) + (avoid.some(q => ov(b, q)) ? 1e4 : 0)
    opts.sort((a, b) => cost(a) - cost(b))
    cur = opts[0]
  }
  return avoid.some(q => ov(cur, q)) ? r : cur
}
/**
 * คืนกล่องของกรอบโต๊ะที่เน้น + จุดหมุด (ป้ายอื่นห้ามทับ ยกเว้นเลขที่นั่งของแขกเองที่อยู่บนเก้าอี้ในกรอบ)
 * block = หมุด "ทางเข้า" บนจอ — ป้ายของแขกเลี่ยงไม่ทับ (ไม่งั้นหมุดทางเข้าถูกซ่อน ทั้งที่เป็นจุดหลักที่แขกใช้หาทาง)
 * ป้ายห้ามอยู่ใต้ปุ่ม/แผงบนจอ (ข้อความตอนแตะ/คำแนะนำ/ปุ่มข้าง) — เลือกทิศที่ไม่ทับก่อน ทับทุกทิศ = ขยับออกแล้วโยงเส้นใหม่
 */
function placeMine(scene: Scene3d, l: MineRt, c: LabelCtx, placed: Box[], block: readonly Box[] = []): Box[] {
  const hl = scene.hl as Hl3d, hItem = scene.items[hl.i]
  const { st, f, Pv } = c
  const roofed = (bi: number) => bi >= 0 && c.roofOn && !c.xray.has(bi)
  const p = project(hl.x, hl.y, hl.z, st, f, Pv), pad = 6
  let bx = 0, by = 0, edge = false
  const soft: Box[] = []
  if (p && p.x > pad && p.x < f.vw - pad && p.y > pad && p.y < f.vh - pad) {
    const tabs: Box[] = []
    for (const t of scene.tables) {
      if (roofed(t.bi)) continue
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, ok = true
      for (const [x, y] of t.c) { const q = project(x, y, H3.table, st, f, Pv); if (!q) { ok = false; break } x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y) }
      if (ok && x1 > -50 && x0 < f.vw + 50 && y1 > -50 && y0 < f.vh + 50) tabs.push({ x0, y0, x1, y1 })
    }
    // เลขที่นั่งของแขก (แสดงเมื่อซูมใกล้) — หมุดหลบเหมือนหลบโต๊ะอื่น
    for (const ch of hl.chairs) {
      const q = project(ch.x, ch.y, H3.back + 0.12, st, f, Pv)
      if (q && q.s >= 16) tabs.push({ x0: q.x - 24, y0: q.y - 26, x1: q.x + 24, y1: q.y })
    }
    let hx = 0, hy = 0
    if (!c.lod0 && p.s >= 20) for (const [x, y] of corners(hItem, 0.1)) { const q = project(x, y, H3.table, st, f, Pv); if (q) { hx = Math.max(hx, Math.abs(q.x - p.x)); hy = Math.max(hy, Math.abs(q.y - p.y)) } }
    // กรอบโต๊ะที่เน้น: ป้ายอื่นห้ามทับ
    {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
      for (const [x, y] of corners(hItem, 0.9)) { const q = project(x, y, 0.1, st, f, Pv); if (q) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y) } }
      if (x1 > x0) { const fb = { x0, y0, x1, y1 }; soft.push(fb); placed.push(fb) }
    }
    const rim = (dx: number, dy: number): number => (hx ? Math.min(Math.abs(dx) > 1e-3 ? hx / Math.abs(dx) : 1e9, Math.abs(dy) > 1e-3 ? hy / Math.abs(dy) : 1e9) : 0)
    let bs = 1e9, bk = 0
    const area = Math.max(1, l.w * l.h)
    for (let k = 0; k < CANDS.length; k++) {
      const [dx, dy, ld] = CANDS[k], ext = Math.abs(dx) * l.w / 2 + Math.abs(dy) * l.h / 2
      const e0 = rim(dx, dy), cx = p.x + dx * (e0 + ld + ext), cy = p.y + dy * (e0 + ld + ext)
      const r: Box = { x0: cx - l.w / 2, y0: cy - l.h / 2, x1: cx + l.w / 2, y1: cy + l.h / 2 }
      let sc = (k % DIRS.length) * 0.8 + (ld > LEAD ? 6 : 0)
      if (r.x0 < 3 || r.y0 < 3 || r.x1 > f.vw - 3 || r.y1 > f.vh - 3) sc += 100
      for (const h of c.hud) if (ov(r, h)) sc += 150 // อยู่ใต้ปุ่ม/แผง = มองไม่เห็นเลย (แย่กว่าล้นขอบจอ)
      for (const g of block) if (ov(r, g)) sc += 90 // ทับหมุดทางเข้า (น้อยกว่าล้นจอ — ป้ายของแขกเองสำคัญกว่า)
      const lx0 = p.x + dx * e0, ly0 = p.y + dy * e0, lx1 = p.x + dx * (e0 + ld), ly1 = p.y + dy * (e0 + ld)
      for (const t of tabs) {
        const ow = Math.min(r.x1, t.x1) - Math.max(r.x0, t.x0), oh = Math.min(r.y1, t.y1) - Math.max(r.y0, t.y0)
        if (ow > 3 && oh > 3) sc += 20 + 30 * ow * oh / area // ทับโต๊ะอื่น = แย่ (ยิ่งทับมากยิ่งแย่)
        else if (ld > LEAD && segHits(lx0, ly0, lx1, ly1, { x0: t.x0 + (t.x1 - t.x0) * 0.25, y0: t.y0 + (t.y1 - t.y0) * 0.25, x1: t.x1 - (t.x1 - t.x0) * 0.25, y1: t.y1 - (t.y1 - t.y0) * 0.25 })) sc += 9
      }
      if (k === l.cand) sc -= 6
      if (sc < bs) { bs = sc; bk = k; bx = r.x0; by = r.y0 }
    }
    l.cand = bk
    const [dx, dy, ld] = CANDS[bk], ang = Math.atan2(dy, dx) / RAD, e0 = rim(dx, dy), ox = p.x + dx * e0, oy = p.y + dy * e0
    const ext = Math.abs(dx) * l.w / 2 + Math.abs(dy) * l.h / 2, exitD = Math.min(Math.abs(dx) > 1e-3 ? l.w / 2 / Math.abs(dx) : 1e9, Math.abs(dy) > 1e-3 ? l.h / 2 / Math.abs(dy) : 1e9)
    l.lead = { x: ox, y: oy, ang, len: ld + ext - exitD + 3 }
    // ทุกทิศทับปุ่ม/แผง → ขยับป้ายออก แล้วโยงเส้นจากโต๊ะไปที่ขอบป้ายที่ใกล้สุด
    const r0: Box = { x0: bx, y0: by, x1: bx + l.w, y1: by + l.h }
    if (c.hud.some(h => ov(r0, h))) {
      const r1 = dodgeBoxes(r0, c.hud, f)
      if (r1 !== r0) {
        bx = r1.x0; by = r1.y0
        const nx = Math.max(r1.x0, Math.min(r1.x1, ox)), ny = Math.max(r1.y0, Math.min(r1.y1, oy))
        l.lead = { x: ox, y: oy, ang: Math.atan2(ny - oy, nx - ox) / RAD, len: Math.hypot(nx - ox, ny - oy) + 3 }
      }
    }
    l.dot = { x: ox, y: oy }
    const db = { x0: ox - 9, y0: oy - 9, x1: ox + 9, y1: oy + 9 }
    soft.push(db)
    placed.push(db)
  } else { // นอกจอ → ป้ายติดขอบจอด้านที่โต๊ะอยู่
    edge = true
    l.cand = -1; l.lead = null; l.dot = null
    const rx = f.vw - 58
    if (!p) { bx = f.vw / 2 - l.w / 2; by = f.vh - l.h - pad }
    else { bx = Math.max(pad, Math.min(rx - l.w, p.x - l.w / 2)); by = Math.max(pad, Math.min(f.vh - pad - l.h, p.y - l.h / 2)) }
    // ติดขอบแล้วไปอยู่ใต้ข้อความ/คำแนะนำด้านล่าง หรือทับหมุดทางเข้า → ขยับออก
    const r1 = dodgeBoxes({ x0: bx, y0: by, x1: bx + l.w, y1: by + l.h }, c.hud.concat(block), f)
    bx = r1.x0; by = r1.y0
  }
  l.edge = edge
  l.px = bx; l.py = by; l.on = true
  placed.push({ x0: bx - 2, y0: by - 2, x1: bx + l.w + 2, y1: by + l.h + 2 })
  return soft
}
/** ที่วางชื่ออาคาร (ไม่มีหลังคา): ขอบด้านไกลกล้อง กลาง/ซ้าย/ขวา แล้วขอบด้านใกล้ — ไม่ทับโต๊ะข้างใน */
function bldAnchors(b: Item3d, yaw: number): [number, number, 'b' | 't'][] {
  const [du, dv] = localOf({ x: 0, y: 0, w: 0, h: 0, rot: b.rot }, -Math.sin(yaw * RAD), -Math.cos(yaw * RAD))
  const hw = b.w / 2, hh = b.h / 2, onU = Math.abs(du) * hh > Math.abs(dv) * hw
  const t = Math.min(Math.abs(du) > 1e-6 ? hw / Math.abs(du) : 1e9, Math.abs(dv) > 1e-6 ? hh / Math.abs(dv) : 1e9)
  const c = Math.cos(b.rot * RAD), sn = Math.sin(b.rot * RAD), out: [number, number, 'b' | 't'][] = []
  for (const sg of [1, -1]) for (const fr of [0, -0.3, 0.3]) {
    let u = sg * t * du, v = sg * t * dv
    if (onU) v = Math.max(-hh, Math.min(hh, v + fr * b.h)); else u = Math.max(-hw, Math.min(hw, u + fr * b.w))
    out.push([b.x + u * c - v * sn, b.y + u * sn + v * c, sg > 0 ? 'b' : 't'])
  }
  return out
}
/**
 * วางป้ายทุกตัว: หมุดโต๊ะที่เน้นก่อน แล้วเรียงตามความสำคัญ (ป้ายที่แสดงอยู่ได้เปรียบ +30 กันกระพริบตอนหมุน)
 * ป้ายที่ชนป้ายที่วางแล้ว/ปุ่มบนจอ/ล้นจอ = ซ่อน ; ใต้หลังคา = ซ่อน ; รหัสโต๊ะเล็กกว่า 7 px/ม. = ซ่อน ; เลขที่นั่งต้องซูมใกล้
 * 08/12/2569 หมุดจุด "อยู่ตรงไหน" (lm): วางต่อจากหมุดโต๊ะของแขก แสดงเสมอเมื่อจุดอยู่ในจอ (ไม่ซ่อนเพราะชนกันเอง — แขกต้องเห็นครบทุกจุด)
 *   หมุดโต๊ะของแขกเลี่ยงไม่ทับหมุดพวกนี้ (แบบหมุดทางเข้า) ; ป้ายอื่นหลบหมุด ; ป้ายชื่อของชิ้นเดียวกัน (hideObj) ซ่อน
 */
/** ป้ายชื่อที่นั่งชนกัน: ดันออกได้อีกกี่แถว (เหนือ/ใต้จุด ข้างละ) + เลื่อนซ้าย/ขวาในแถว (สัดส่วนความกว้างป้าย) */
export const STACK_ROWS = 3
export const STACK_SHIFT: readonly number[] = [0, -0.42, 0.42]
export function layoutLabels(scene: Scene3d, lbs: LabelRt[], mine: MineRt | null, c: LabelCtx): void {
  const { st, f, Pv } = c
  const placed: Box[] = c.hud.slice()
  const roofed = (bi: number) => bi >= 0 && c.roofOn && !c.xray.has(bi)
  const hit = (r: Box, m: number, skip: readonly Box[] | null): boolean => { for (const q of placed) if (!(skip && skip.includes(q)) && r.x0 - m < q.x1 && r.x1 + m > q.x0 && r.y0 - m < q.y1 && r.y1 + m > q.y0) return true; return false }
  // หมุดทางเข้า + หมุดจุดที่เลือก บนจอ — หมุดของแขกเลี่ยงไม่ทับ
  const pinBox = (l: LabelRt, q: Proj): Box => ({ x0: q.x - l.w / 2 - 2, y0: q.y - l.h + 5, x1: q.x + l.w / 2 + 2, y1: q.y + 9 })
  const gateBox: Box[] = []
  if (mine && scene.hl) {
    for (const l of lbs) {
      if (l.spec.kind !== 'gate' && l.spec.kind !== 'lm') continue
      const q = project(l.spec.x, l.spec.y, l.spec.z, st, f, Pv)
      if (q) gateBox.push(pinBox(l, q))
    }
  }
  const hlSoft = mine && scene.hl ? placeMine(scene, mine, c, placed, gateBox) : null
  // หมุดจุดที่เลือก: อยู่ในจอ = แสดงเสมอ แล้วจองที่ให้ป้ายอื่นหลบ
  for (const l of lbs) {
    if (l.spec.kind !== 'lm') continue
    const q = project(l.spec.x, l.spec.y, l.spec.z, st, f, Pv)
    if (!q || q.x < 0 || q.x > f.vw || q.y < 0 || q.y > f.vh) { l.on = false; continue }
    l.on = true; l.x = q.x - l.w / 2; l.y = q.y - l.h + 7
    placed.push(pinBox(l, q))
  }
  type Alt = { p: Proj; an: 'b' | 't' } | null
  const cand: { pri: number; l: LabelRt; p: Proj | null; alts: Alt[] | null; k0: number }[] = []
  for (const l of lbs) {
    const s = l.spec
    if (s.kind === 'lm') continue
    if (s.kind === 'obj' && c.hideObj && c.hideObj.has(s.i)) { l.on = false; continue }
    let pri = s.pri, x = s.x, y = s.y, z = s.z
    if (s.kind === 'bld') {
      const own = s.own ?? -1
      if (roofed(own)) { pri = 790; x = s.rx ?? x; y = s.ry ?? y; z = s.rz ?? z }
      else {
        pri = c.roofOn ? 650 : 560
        const b = scene.items[scene.buildings[own].i]
        const alts: Alt[] = bldAnchors(b, st.yaw).map(([ax, ay, an]) => { const q = project(ax, ay, 0.3, st, f, Pv); return q && { p: q, an } })
        const k = l.alt >= 0 && alts[l.alt] ? l.alt : alts.findIndex(a => !!a)
        if (k < 0) { l.on = false; continue }
        cand.push({ pri: pri + (l.on ? 30 : 0), l, p: null, alts, k0: k })
        continue
      }
    } else if (roofed(s.bi)) { l.on = false; continue } // อยู่ใต้หลังคา
    const p = project(x, y, z, st, f, Pv)
    if (!p || (s.kind === 'code' && p.s < 7) || (s.minScale && p.s < s.minScale)) { l.on = false; continue }
    cand.push({ pri: pri + (l.on ? 30 : 0), l, p, alts: null, k0: -1 })
  }
  cand.sort((a, b) => b.pri - a.pri)
  const pos = (l: LabelRt, p: Proj, an: string): Pt => (an === 'pin' ? [p.x - l.w / 2, p.y - l.h + 7] : an === 'b' ? [p.x - l.w / 2, p.y - l.h - 2] : an === 't' ? [p.x - l.w / 2, p.y + 2] : [p.x - l.w / 2, p.y - l.h / 2])
  const fits = (l: LabelRt, x: number, y: number): boolean => {
    if (x < 2 || y < 2 || x + l.w > f.vw - 2 || y + l.h > f.vh - 2) return false
    const r = { x0: x, y0: y, x1: x + l.w, y1: y + l.h }
    // ป้ายเลขที่นั่ง/เพื่อนร่วมโต๊ะ (09/12/2569) อยู่บนโต๊ะที่เน้นได้ — ป้ายอื่นหลบโต๊ะนั้น
    if (hit(r, l.on ? 0 : 4, l.spec.kind === 'seat' || l.spec.kind === 'mate' ? hlSoft : null)) return false
    placed.push(r)
    return true
  }
  for (const { l, p, alts, k0 } of cand) {
    if (alts) { // ชื่ออาคาร: ลองที่เดิมก่อน แล้วที่อื่นตามลำดับ
      let done = false
      for (const k of [k0].concat(alts.map((_, i) => i).filter(i => i !== k0))) {
        const a = alts[k]
        if (!a) continue
        const [x, y] = pos(l, a.p, a.an)
        if (fits(l, x, y)) { l.alt = k; l.on = true; l.x = x; l.y = y; done = true; break }
      }
      if (!done) l.on = false
      continue
    }
    // 09/12/2569 ป้าย "เลข ชื่อ" ของที่นั่ง (pk = หน้าต่างเลือกโต๊ะ, mate = เพื่อนร่วมโต๊ะในหน้าแขก):
    //   บอส "ให้เห็นชื่อคนที่นั่งให้ครบๆ" — ชนป้ายข้างๆ = สลับเหนือ/ใต้จุด แล้วดันออกไปทีละแถว (STACK_ROWS) พร้อมเส้นโยงลงเก้าอี้ ; ป้ายอื่นที่เดิมที่เดียว
    let show = false
    l.stem = 0
    if (l.spec.kind === 'pk' || l.spec.kind === 'mate') {
      // แต่ละแถว: ตรงจุดก่อน แล้วเลื่อนซ้าย/ขวาเกือบครึ่งป้าย (เส้นโยงยังตกตรงเก้าอี้) — ใกล้เก้าอี้ที่สุดก่อน
      const P = p as Proj
      for (let k = 0; k <= STACK_ROWS && !show; k++) {
        const d = k * (l.h + 6) // ห่างกันเกินระยะกันชน 4 px ของป้ายใหม่
        for (const fx of STACK_SHIFT) {
          const x = P.x - l.w / 2 + fx * l.w
          const y = fits(l, x, P.y - l.h - 2 - d) ? P.y - l.h - 2 - d : fits(l, x, P.y + 2 + d) ? P.y + 2 + d : null
          if (y === null) continue
          l.x = x; l.y = y; l.stem = k ? (y < P.y ? d + 2 : -(d + 2)) : 0; l.sx = P.x - x; show = true
          break
        }
      }
    } else {
      const [x, y] = pos(l, p as Proj, l.spec.anchor)
      if (fits(l, x, y)) { l.x = x; l.y = y; show = true }
    }
    l.on = show
  }
}

// ---------------------------------------------------------------------------
// คำอธิบายสี (ไอคอน 3 มิติเล็ก สีเดียวกับในฉาก) — ข้อความ SVG คงที่
// ---------------------------------------------------------------------------
export interface LegendRow { svg: string; text: string; mk?: { cls: string; color: string } }
export function legendRows(): LegendRow[] {
  const k = 2.1, ox = 20, oy = 12
  const P2 = (x: number, y: number, z: number): string => r3(ox + (x - y) * 0.866 * k) + ',' + r3(oy + (x + y) * 0.5 * k - z * k)
  const poly = (pts: string[], fill: string, extra?: string): string => '<polygon points="' + pts.join(' ') + '" fill="' + fill + '"' + (extra || '') + '/>'
  const box = (x: number, y: number, z: number, w: number, d: number, h: number, top: string, l: string, r: string, ts?: string): string =>
    poly([P2(x, y + d, z), P2(x + w, y + d, z), P2(x + w, y + d, z + h), P2(x, y + d, z + h)], l) +
    poly([P2(x + w, y, z), P2(x + w, y + d, z), P2(x + w, y + d, z + h), P2(x + w, y, z + h)], r) +
    poly([P2(x, y, z + h), P2(x + w, y, z + h), P2(x + w, y + d, z + h), P2(x, y + d, z + h)], top, ts || '')
  const disc = (x: number, y: number, z: number, rr: number, fill: string): string => {
    const [cx, cy] = P2(x, y, z).split(',').map(Number)
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + r3(rr * 1.22 * k) + '" ry="' + r3(rr * 0.707 * k) + '" fill="' + fill + '"/>'
  }
  const sv = (inner: string): string => '<svg viewBox="0 0 40 30" aria-hidden="true" focusable="false">' + inner + '</svg>'
  const chairs = (col1: string, col2: string, ys: number[]): string => ys.map(y => [-2.3, 0, 2.3].map(x => box(x - 0.45, y, 0, 0.9, 0.8, 0.8, col1, col2, col2)).join('')).join('')
  const T = TABLE_COL
  const defs = '<defs><pattern id="m3d-lgStripe" patternUnits="userSpaceOnUse" width="2" height="4"><rect width="2" height="4" fill="#DC2626"/><rect width="1" height="4" fill="#FFFFFF"/></pattern>' +
    '<pattern id="m3d-lgAwn" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(30)"><rect width="3" height="3" fill="#FFF4DE"/><rect width="1.5" height="3" fill="#F29A2E"/></pattern></defs>'
  const table = sv(chairs(T.seat, T.back, [-2.9]) + box(-3.2, -1.6, 0, 6.4, 3.2, 1.3, '#FFFFFF', T.side, '#C9BEA9', ' stroke="' + T.line + '" stroke-width="0.7"') + chairs(T.seat, T.back, [2.1]))
  const mine = sv(defs + poly([P2(-4.6, -4.2, 0), P2(4.6, -4.2, 0), P2(4.6, 4.2, 0), P2(-4.6, 4.2, 0)], 'rgba(220,38,38,.14)', ' stroke="#FFFFFF" stroke-width="2.6"') +
    poly([P2(-4.6, -4.2, 0), P2(4.6, -4.2, 0), P2(4.6, 4.2, 0), P2(-4.6, 4.2, 0)], 'none', ' stroke="#DC2626" stroke-width="1.3"') +
    chairs(MINE_SEAT, MINE_BACK, [-2.9]) + box(-3.2, -1.6, 0, 6.4, 3.2, 1.3, '#FFFFFF', 'url(#m3d-lgStripe)', 'url(#m3d-lgStripe)', ' stroke="#DC2626" stroke-width="1.3"') + chairs(MINE_SEAT, MINE_BACK, [2.1]))
  const roof = (x0: number, y0: number, x1: number, y1: number, z: number, rz: number, c1: string, c2: string, c3: string, c4: string): string => {
    const cy = (y0 + y1) / 2, h = Math.min(x1 - x0, y1 - y0) / 2
    const a = P2(x0, y0, z), b = P2(x1, y0, z), c = P2(x1, y1, z), d = P2(x0, y1, z), r1 = P2(x0 + h, cy, z + rz), r2 = P2(x1 - h, cy, z + rz)
    return poly([a, b, r2, r1], c1) + poly([a, r1, d], c2) + poly([b, c, r2], c3) + poly([d, c, r2, r1], c4)
  }
  const bld = sv(box(-5, -4, 0, 10, 8, 0.5, '#EDBE8F', '#9C8164', '#86705A') +
    ([[-4.4, 3.4], [4.0, 3.4], [4.0, -3.4]] as Pt[]).map(([x, y]) => box(x, y, 0.5, 0.6, 0.6, 3.6, '#F4E9D4', '#E6D7BC', '#D3C3A6')).join('') +
    roof(-5.6, -4.6, 5.6, 4.6, 4.1, 3.0, '#D4714A', '#C65D36', '#A94A2A', '#B8532F'))
  const tree = sv(box(-0.3, -0.3, 0, 0.6, 0.6, 2.6, '#7A4E2C', '#7A4E2C', '#61401F') + disc(0, 0, 2.3, 3.2, '#2A6130') + disc(0, 0, 2.7, 3.2, '#5FAA4C') + disc(0, 0, 3.6, 2.3, '#2E6A32') + disc(0, 0, 4.0, 2.3, '#73B957') + disc(0, 0, 4.9, 1.4, '#8BCB69') +
    box(2.6, 2.2, 0, 4.2, 1.2, 1.2, '#4F9A47', '#3A7A37', '#326C30'))
  const stg = sv(box(-4.5, -3, 0, 9, 6, 1.3, '#F7BACA', '#D9789A', '#C2668A') + '<path d="M' + P2(-2, 1, 1.3) + ' C' + P2(-2, 1, 6.5) + ' ' + P2(2.2, 1, 6.5) + ' ' + P2(2.2, 1, 1.3) + '" fill="none" stroke="#E0668E" stroke-width="1.4"/>')
  const food = sv('<defs><pattern id="m3d-lgAwn2" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(30)"><rect width="3" height="3" fill="#FFF4DE"/><rect width="1.5" height="3" fill="#F29A2E"/></pattern></defs>' +
    box(-4, -1.2, 0, 8, 2.4, 1.6, '#FFD68C', '#E59F38', '#C9862A') + box(4.1, -0.2, 0, 0.4, 0.4, 4.2, '#9A6B3C', '#9A6B3C', '#7E5630') +
    poly([P2(-4.6, -2.2, 4.2), P2(4.6, -2.2, 4.2), P2(4.6, 2.2, 4.2), P2(-4.6, 2.2, 4.2)], 'url(#m3d-lgAwn2)', ' stroke="#E0882A" stroke-width="0.5"'))
  const desk = sv(box(-3.4, -1.4, 0, 6.8, 2.8, 1.4, '#DACEF8', '#8E78D4', '#7A64C0'))
  const fac = sv(box(-5, -2, 0, 4.4, 4, 4, '#4E9C95', '#BFE3DE', '#A5CFC9') + box(1.6, -1, 0, 2.4, 2.4, 2.4, '#F6C945', '#4C7FE0', '#3D6BC6'))
  const gate = sv(poly([P2(-4, -1.5, 0), P2(4, -1.5, 0), P2(4, 1.5, 0), P2(-4, 1.5, 0)], '#D7EEDD') + box(-3.4, -0.3, 0, 0.6, 0.6, 4.4, '#2D7A4F', '#216641', '#1A5233') + box(2.8, -0.3, 0, 0.6, 0.6, 4.4, '#2D7A4F', '#216641', '#1A5233') + box(-3.8, -0.4, 4.4, 7.6, 0.8, 0.8, '#3B8C5C', '#216641', '#1A5233'))
  const mk = (c: string) => ({ cls: CC[c].mk, color: CC[c].mc })
  return [
    { svg: table, text: 'โต๊ะแขก (ขอบบนเข้ม เก้าอี้สีไม้)' },
    { svg: mine, text: 'โต๊ะของคุณ (ลายแดงขาว กรอบคู่)' },
    { svg: bld, text: 'อาคาร', mk: mk('structure') },
    { svg: tree, text: 'ต้นไม้ / พุ่มไม้' },
    { svg: stg, text: 'เวที / พิธีการ', mk: mk('ceremony') },
    { svg: food, text: 'อาหาร / เครื่องดื่ม', mk: mk('food') },
    { svg: desk, text: 'ลงทะเบียน / รับซอง', mk: mk('desk') },
    { svg: fac, text: 'ห้องน้ำ / เด็กเล่น', mk: mk('facility') },
    { svg: gate, text: 'ทางเข้า (หมุดเขียว)' },
  ]
}
export function floorSwatches(): { svg: string; text: string }[] {
  const sw = (inner: string): string => '<svg viewBox="0 0 40 20" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + inner + '</svg>'
  return [
    { svg: sw('<rect width="40" height="20" fill="#6FB552"/><rect width="40" height="7" fill="#64A947"/><rect y="14" width="40" height="6" fill="#64A947"/>'), text: 'หญ้า' },
    { svg: sw('<rect width="40" height="20" fill="#EFE3C6"/>' + [[5, 5], [15, 12], [26, 6], [34, 14], [9, 16], [21, 3]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="1.5" fill="#C9B48A"/>').join('')), text: 'กรวด' },
    { svg: sw('<rect width="40" height="20" fill="#E4E6E8"/><path d="M0 7H40M0 14H40M10 0V20M20 0V20M30 0V20" stroke="#B9C0C8" stroke-width="1"/>'), text: 'ทางเดิน' },
    { svg: sw('<rect width="40" height="20" fill="#EDBE8F"/><path d="M0 5H40M0 10H40M0 15H40M5 0V20M10 0V20M15 0V20M20 0V20M25 0V20M30 0V20M35 0V20" stroke="#CF9663" stroke-width="0.9"/>'), text: 'ในอาคาร' },
    { svg: sw('<rect width="40" height="20" fill="#8E8B86"/><path d="M6 3V15M16 3V15M26 3V15M36 3V15" stroke="#F4F4F2" stroke-width="1.6"/>'), text: 'ที่จอดรถ' },
    { svg: sw('<rect width="40" height="20" fill="#4F9AD3"/><path d="M0 7q5-4 10 0t10 0t10 0t10 0M0 14q5-4 10 0t10 0t10 0t10 0" stroke="#CDE8F8" stroke-width="1.4" fill="none"/>'), text: 'บ่อน้ำ' },
  ]
}
