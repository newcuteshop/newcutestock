// ===== ร้านผังงานแต่ง: ชุดสีของผัง "แบบ 1: 2 มิติ สีสันชัด (มองจากด้านบน)" — บอสเลือก 07/12/2569 =====
// "ต้องการสีสันที่ผังให้ดูสวยกว่านี้ แบ่งชัดเจนว่าอันไหนคืออาคาร ต้นไม้ โต๊ะ" → ทุกผังในระบบใช้ชุดนี้ (แขก/จัดที่นั่ง/ตัวแก้ผัง/พิมพ์/รูป)
// - พื้นผิวโซน (สนามหญ้า/ลานกรวด/พื้นใต้หลังคา/ลานจอดรถ/ทางเดิน/คันดิน) + บ่อน้ำ: สีพื้น + ลายเรียบ (pattern ชุดเดียวต่อผัง)
// - อาคาร = หลังคาเทาฟ้า + ด้านข้างหลังคาที่ขอบล่าง/ขวาของจอ ; ต้นไม้ = พุ่มกลมเขียวซ้อนชั้น ; โต๊ะ = ท็อปขาว + เก้าอี้สีตามโซน
// - เวที/พิธี = ชมพู · อาหาร/เครื่องดื่ม = เหลืองอำพัน · จุดต้อนรับ = ฟ้าอมเขียว · สิ่งอำนวยความสะดวก = เทา + ไอคอน
// - สีตระกูลแดงใช้กับ "โต๊ะของคุณ" (หน้าแขก) และสถานะ "เกิน" ของหน้าหลังร้านเท่านั้น
// - variant 'print' = สีอ่อนลง ไม่มีเงา (ประหยัดหมึก) แต่ยังมีลวดลาย + เส้นขอบเข้ม → พิมพ์ขาวดำยังแยกพื้นผิว/อาคาร/ต้นไม้/โต๊ะได้
// - ไม่มีสีที่ซ้ำสีประจำร้านอื่น (NEWCUTE/ร้านเช่า/b.oncloud — ชุดทดสอบ map-style.test.mjs เทียบกับ app/globals.css)
// ไฟล์นี้ไม่มี import ตอนรัน (ใช้แค่ import type) — Node โหลดตรงในชุดทดสอบได้
import type { SeatItemType } from './seating'

// ---------------------------------------------------------------------------
// ชนิดของ → แบบวาด (kind)
// ---------------------------------------------------------------------------
export type MapKind =
  | 'table' | 'zone' | 'water' | 'building' | 'label' | 'wall' | 'pillar' | 'door'
  | 'tree' | 'plant' | 'entrance' | 'backroom' | 'ceremony' | 'food' | 'desk' | 'facility'

/** แบบวาดของทุกชนิด (92 ชนิด) — ต้นไม้/กระถางที่ยาว = แนวพุ่มไม้ (ดู mapKind) */
export const TYPE_KIND: Readonly<Record<SeatItemType, MapKind>> = {
  table: 'table',
  stage: 'ceremony', aisle: 'ceremony', arch: 'ceremony', 'dance-floor': 'ceremony', backdrop: 'ceremony',
  'photo-booth': 'ceremony', 'monk-seats': 'ceremony', 'water-pouring': 'ceremony',
  'led-screen': 'ceremony', speaker: 'ceremony', dj: 'ceremony',
  buffet: 'food', 'food-station': 'food', bar: 'food', dessert: 'food', refill: 'food', 'dish-return': 'food', cake: 'food',
  registration: 'desk', gift: 'desk', souvenir: 'desk', guestbook: 'desk', sign: 'desk',
  entrance: 'entrance', exit: 'entrance', 'emergency-exit': 'entrance',
  restroom: 'facility', parking: 'facility', kitchen: 'backroom', cashier: 'facility', smoking: 'facility', playground: 'facility',
  building: 'building', wall: 'wall', pillar: 'pillar', door: 'door', tree: 'tree', plant: 'plant', water: 'water',
  zone: 'zone', label: 'label',
  // 08/12/2569 +50 ชนิด → แบบวาดที่มีอยู่ (สีตามหมวดเดิม ; พื้นถนน/ทางเดิน/หญ้า = พื้นผิวโซนตามชนิด TYPE_SURFACE)
  road: 'zone', 'garden-path': 'zone', lawn: 'zone', 'flower-bed': 'plant', fence: 'wall', gate: 'door', fountain: 'water',
  bench: 'facility', umbrella: 'facility', tent: 'building', pavilion: 'building', bridge: 'facility', 'lamp-post': 'pillar',
  'string-lights': 'facility', palm: 'tree',
  window: 'door', stairs: 'facility', ramp: 'facility', elevator: 'facility', canopy: 'building', partition: 'wall',
  room: 'backroom', storeroom: 'backroom',
  counter: 'food', 'hand-sink': 'facility', fridge: 'food', 'water-station': 'food', 'ice-bucket': 'food', trash: 'facility',
  'staff-point': 'facility', grill: 'food', 'service-station': 'food', 'high-chair': 'facility', coffee: 'food',
  'money-gate': 'ceremony', altar: 'ceremony', 'elders-seat': 'ceremony', 'bride-room': 'backroom', prewedding: 'ceremony',
  podium: 'ceremony', band: 'ceremony', champagne: 'ceremony', 'wedding-car': 'ceremony', 'bouquet-toss': 'ceremony',
  'first-aid': 'facility', 'nursing-room': 'backroom', charging: 'facility', security: 'facility', generator: 'facility', 'cooling-fan': 'facility',
}

/** พื้นผิวตามชนิด (08/12/2569) — ชนิดที่วาดแบบโซนแต่รู้พื้นผิวจากชนิดเลย ไม่ต้องพึ่งคำในชื่อ */
export const TYPE_SURFACE: Readonly<Partial<Record<string, SurfaceKey>>> = { road: 'parking', 'garden-path': 'path', lawn: 'lawn' }

/** ต้นไม้/กระถางที่ยาว (≥ 2 ม. และยาวกว่ากว้าง 3 เท่า) = แนวพุ่มไม้ */
export function isHedge(item: { type: string; w: number; h: number }): boolean {
  if (item.type !== 'tree' && item.type !== 'plant') return false
  const long = Math.max(item.w, item.h)
  const short = Math.min(item.w, item.h)
  return long >= 2 && long >= short * 3
}

/** แบบวาดของชิ้นนี้ (ชนิดที่ไม่รู้จัก = สิ่งอำนวยความสะดวก) */
export function mapKind(item: { type: string }): MapKind {
  return (TYPE_KIND as Record<string, MapKind | undefined>)[item.type] ?? 'facility'
}

/** ชั้นการวาด (น้อย = ล่าง): พื้นผิวนอกอาคาร → หลังคา → พื้นในอาคาร/ห้องหลังร้าน → ต้นไม้ → ของ → โต๊ะ/ข้อความ */
export const LAYER = { ground: 0, roof: 1, indoor: 2, green: 3, fixture: 4, top: 5 } as const
export type MapLayer = typeof LAYER[keyof typeof LAYER]

// ---------------------------------------------------------------------------
// สี
// ---------------------------------------------------------------------------
export type SurfaceKey = 'lawn' | 'gravel' | 'floor' | 'parking' | 'path' | 'bank'
export const SURFACE_KEYS: readonly SurfaceKey[] = ['floor', 'gravel', 'lawn', 'parking', 'path', 'bank']
export type AccentKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'none' | 'head'
export const ZONE_LETTERS: readonly AccentKey[] = ['A', 'B', 'C', 'D', 'E', 'F']
export type CatKey = 'ceremony' | 'food' | 'desk' | 'facility'

export interface SurfaceStyle { th: string; base: string; alt?: string; mark: string; mark2?: string; edge: string; ink: string }
export interface MapTheme {
  room: { fill: string; stroke: string }
  surface: Record<SurfaceKey, SurfaceStyle>
  water: { th: string; base: string; mark: string; edge: string; ink: string }
  building: {
    light: string; dark: string; rib: string; ridge: string; sideB: string; sideR: string; edge: string
    eaveBand: string; plate: string; plateInk: string; shadow: string | null
  }
  backroom: { badge: string; ink: string }
  green: { canopy: string; light: string; rim: string; shadow: string | null }
  table: { top: string; ink: string; inkSoft: string; mineTop: string; shadow: string | null }
  /** [สีเก้าอี้, สีขอบโต๊ะ/ขอบเก้าอี้] */
  chair: Record<AccentKey, readonly [string, string]>
  /** เก้าอี้ตอนแสดงสถานะความเต็ม (สีเดียว ไม่แย่งความหมายกับสีสถานะ) */
  chairState: readonly [string, string]
  cat: Record<CatKey, { th: string; fill: string; inner?: string; runner?: string; stroke: string; badge: string; mark?: string; ink: string }>
  ledScreen: string
  entrance: { fill: string; stroke: string; pin: string }
  wall: string
  pillar: string
  grid: { minor: string; major: string }
  halo: string
}

/** ชื่อสีเก้าอี้ของแต่ละโซน (คำอธิบายสีหลังร้าน) */
export const ACCENT_TH: Readonly<Record<AccentKey, string>> = {
  A: 'เขียวน้ำทะเล', B: 'น้ำเงิน', C: 'น้ำตาลทอง', D: 'ม่วง', E: 'เขียวมะกอก', F: 'เทาน้ำเงิน', none: 'น้ำตาล', head: 'ม่วงชมพู',
}

export const SCREEN_THEME: MapTheme = {
  room: { fill: '#E4DCC8', stroke: '#A89C84' },
  surface: {
    lawn: { th: 'สนามหญ้า', base: '#A5D586', alt: '#99CD79', mark: '#84BC69', edge: '#5A9842', ink: '#24501A' },
    gravel: { th: 'ลานกรวด', base: '#EFDBB0', mark: '#C9A86F', mark2: '#DEC58F', edge: '#B89660', ink: '#5E4320' },
    floor: { th: 'พื้นใต้หลังคา', base: '#F4F0E9', mark: '#DBD2C4', edge: '#A8916F', ink: '#5A4630' },
    parking: { th: 'ลานจอดรถ', base: '#CDD2D8', mark: '#FFFFFF', edge: '#97A0AA', ink: '#353E48' },
    path: { th: 'ทางเดิน', base: '#E6DFD0', mark: '#CEC2AA', edge: '#A99B82', ink: '#4F4535' },
    bank: { th: 'คันดิน ตลิ่ง', base: '#D8D29E', mark: '#ABA368', edge: '#958F56', ink: '#4C4819' },
  },
  water: { th: 'บ่อน้ำ', base: '#9FD3F1', mark: '#6CB3DF', edge: '#3584BC', ink: '#17527C' },
  building: {
    light: '#B6C0CD', dark: '#8995A8', rib: 'rgba(28,36,50,0.12)', ridge: '#55627A', sideB: '#6E7B90', sideR: '#58647A',
    edge: '#3A4456', eaveBand: 'rgba(58,68,86,0.20)', plate: '#2B3440', plateInk: '#FFFFFF', shadow: 'rgba(30,38,50,0.16)',
  },
  backroom: { badge: '#57524A', ink: '#3F3A33' },
  green: { canopy: '#3F8F46', light: '#6CB863', rim: '#24602B', shadow: 'rgba(20,50,20,0.18)' },
  table: { top: '#FFFFFF', ink: '#2A2019', inkSoft: '#5C5148', mineTop: '#FFF5F5', shadow: 'rgba(40,30,20,0.26)' },
  // A/B/C ต่างกันแม้ตาบอดสีแดง-เขียว (ฟ้าอมเขียว / น้ำเงิน / น้ำตาลทอง)
  chair: {
    A: ['#0F7C77', '#09524F'], B: ['#2E5BD0', '#1C3D93'], C: ['#8A5A00', '#5C3C00'],
    D: ['#7A45C2', '#55298F'], E: ['#5B7D1C', '#3E5711'], F: ['#4B5A6E', '#313C4B'],
    none: ['#6B5A4A', '#463A2F'], head: ['#A03C9C', '#6E2470'],
  },
  chairState: ['#CBC2B6', '#857867'],
  cat: {
    ceremony: { th: 'เวที พิธี จุดถ่ายรูป', fill: '#F8C8E2', inner: '#FDE4F1', runner: '#FCE6F2', stroke: '#B4327F', badge: '#B4327F', mark: '#E38BC0', ink: '#73164F' },
    food: { th: 'อาหาร เครื่องดื่ม', fill: '#FFDB94', stroke: '#C07D08', badge: '#A86800', ink: '#663F00' },
    desk: { th: 'จุดต้อนรับ ลงทะเบียน', fill: '#D2ECF6', stroke: '#1F7FA6', badge: '#1F7FA6', ink: '#0F4F6B' },
    facility: { th: 'ห้องน้ำ สูบบุหรี่ เด็กเล่น', fill: '#E4E7EB', stroke: '#6E7783', badge: '#4D5561', ink: '#323942' },
  },
  ledScreen: '#3B2F36',
  entrance: { fill: '#D3EEDD', stroke: '#1F7A4D', pin: '#216641' },
  wall: '#3D3832',
  pillar: '#6A635A',
  grid: { minor: 'rgba(40,30,20,0.10)', major: 'rgba(40,30,20,0.24)' },
  halo: '#FFFFFF',
}

// ---------------------------------------------------------------------------
// ผสมสี (สีทึบ ไม่ใช้ความโปร่งใส)
// ---------------------------------------------------------------------------
function hexRgb(h: string): [number, number, number] {
  const s = h.replace('#', '')
  return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)) as [number, number, number]
}
/** สี a → b สัดส่วน t (0 = a, 1 = b) — เฉพาะ #RRGGBB */
export function mixHex(a: string, b: string, t: number): string {
  const A = hexRgb(a)
  const B = hexRgb(b)
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}
const W = '#FFFFFF'
const lite = (c: string, t: number) => mixHex(c, W, t)

/**
 * ชุดสีงานพิมพ์ (แปลนจัดโต๊ะ/ใบสรุปต่อโต๊ะ): พื้นผิวอ่อนลง ~70% · หลังคา/พุ่มไม้อ่อนลง ~55% · ไม่มีเงา · พื้นห้องขาว
 * ลวดลาย (จุดหญ้า กรวด เส้นพื้น เส้นช่องจอด ระลอกน้ำ) และเส้นขอบเข้มคงไว้ → พิมพ์ขาวดำยังแยกได้ด้วยลายและขอบ ไม่ต้องพึ่งสี
 */
export const PRINT_THEME: MapTheme = (() => {
  const S = SCREEN_THEME
  const surf = {} as Record<SurfaceKey, SurfaceStyle>
  for (const k of SURFACE_KEYS) {
    const s = S.surface[k]
    surf[k] = {
      th: s.th, base: lite(s.base, 0.7), alt: s.alt ? lite(s.alt, 0.7) : undefined,
      // ลานจอดรถ: เส้นช่องจอดสีขาวมองไม่เห็นบนพื้นอ่อน → ใช้สีขอบ
      mark: k === 'parking' ? s.edge : lite(s.mark, 0.25), mark2: s.mark2 ? lite(s.mark2, 0.35) : undefined,
      edge: s.edge, ink: s.ink,
    }
  }
  return {
    room: { fill: W, stroke: '#8C8274' },
    surface: surf,
    water: { th: S.water.th, base: lite(S.water.base, 0.7), mark: lite(S.water.mark, 0.2), edge: S.water.edge, ink: S.water.ink },
    building: {
      light: lite(S.building.light, 0.6), dark: lite(S.building.dark, 0.55), rib: 'rgba(28,36,50,0.16)', ridge: S.building.ridge,
      sideB: lite(S.building.sideB, 0.45), sideR: lite(S.building.sideR, 0.4), edge: S.building.edge,
      eaveBand: 'rgba(58,68,86,0.10)', plate: S.building.plate, plateInk: W, shadow: null,
    },
    backroom: S.backroom,
    green: { canopy: lite(S.green.canopy, 0.6), light: lite(S.green.light, 0.7), rim: S.green.rim, shadow: null },
    table: { top: W, ink: S.table.ink, inkSoft: S.table.inkSoft, mineTop: S.table.mineTop, shadow: null },
    chair: Object.fromEntries(Object.entries(S.chair).map(([k, v]) => [k, [lite(v[0], 0.55), v[1]] as const])) as Record<AccentKey, readonly [string, string]>,
    chairState: ['#E3DED7', '#857867'],
    cat: {
      ceremony: { ...S.cat.ceremony, fill: lite(S.cat.ceremony.fill, 0.55), inner: lite(S.cat.ceremony.inner ?? W, 0.5), runner: lite(S.cat.ceremony.runner ?? W, 0.5) },
      food: { ...S.cat.food, fill: lite(S.cat.food.fill, 0.6) },
      // 0.45 (ไม่ใช่ 0.5): ผสมครึ่งได้ #E9F6FB = สีหลักร้านเช่า
      desk: { ...S.cat.desk, fill: lite(S.cat.desk.fill, 0.45) },
      facility: { ...S.cat.facility, fill: lite(S.cat.facility.fill, 0.5) },
    },
    ledScreen: '#6B5F66',
    entrance: { fill: lite(S.entrance.fill, 0.5), stroke: S.entrance.stroke, pin: S.entrance.pin },
    wall: S.wall,
    pillar: lite(S.pillar, 0.3),
    grid: { minor: 'rgba(40,30,20,0.12)', major: 'rgba(40,30,20,0.28)' },
    halo: W,
  }
})()

export type MapVariant = 'screen' | 'print'
export function mapTheme(variant: MapVariant = 'screen'): MapTheme {
  return variant === 'print' ? PRINT_THEME : SCREEN_THEME
}

/** สีเก้าอี้/ขอบของโต๊ะที่ "จางลง" (โต๊ะอื่นตอนเน้นโต๊ะเดียว) — ผสมขาวแทนความโปร่งใส (ไม่ทำให้พื้นหญ้า/หลังคาขุ่น และวาดเร็วกว่า) */
const SOFT_CACHE = new Map<string, string>()
export function softColor(c: string, t: number): string {
  if (!c.startsWith('#') || c.length !== 7) return c
  const k = `${c}|${t}`
  let v = SOFT_CACHE.get(k)
  if (!v) { v = lite(c, t); SOFT_CACHE.set(k, v) }
  return v
}

// ---------------------------------------------------------------------------
// สีสถานะความเต็มของโต๊ะ (หน้าจัดที่นั่ง/ตัวแก้ผังของงาน/พิมพ์แปลน) — เขียว ว่าง · อำพัน ใกล้เต็ม · น้ำตาล เต็ม · แดง เกิน
// ท็อปโต๊ะสีอ่อน + ขอบโต๊ะสีเข้มของสถานะ + ข้อความ "8/10" สีเดียวกัน ; เก้าอี้สีกลาง (chairState) ไม่แย่งความหมาย
// ---------------------------------------------------------------------------
// แก้ 07/12/2569 (QA): "เต็ม" = สีหลักร้านเข้มขึ้น (brand-300 #DFB98C + ขอบ brand-700) — brand-200 เดิมกลืนกับพื้นกรวด (#EFDBB0)
//   และเข้มกว่า "เกิน" (ชมพูอ่อน) ชัด → ตาบอดสีแดง-เขียวยังแยก เต็ม/เกิน ได้ด้วยความสว่าง ; "เกิน" มีขอบหนากว่าด้วย (stateRimBoost)
// 09/12/2569 บอส: "โต๊ะไหนเต็มแล้วให้ขึ้นเป็นโต๊ะสีแดง ตัวหนังสือขาวครับ"
//   เต็ม = แดงสด ตัวขาว · เกิน = แดงเข้ม (เลือดหมู) ตัวขาว + ขอบหนากว่า — แดงทั้งคู่ = ไม่มีที่ว่างแล้ว ; ว่าง/ใกล้เต็ม สีอ่อนเหมือนเดิม
//   ตาบอดสีแดง-เขียวยังแยกได้ด้วยความสว่าง (ว่าง/ใกล้เต็ม สว่าง · เต็ม กลาง · เกิน มืด) ; ink = สีตัวหนังสือบนพื้นสถานะ (รหัสโต๊ะ / "8/10")
//   text = สีตัวหนังสือสถานะบนพื้นขาว (การ์ด/รายการ) ; dark = พื้นเข้ม (ตัวขาว — ขอบตัวอักษรใช้สีขอบโต๊ะแทนขาว)
export type FillStateKey = 'free' | 'near' | 'full' | 'over'
export interface FillStateStyle { th: string; fill: string; rim: string; text: string; ink: string; dark: boolean }
export const STATE_STYLE: Readonly<Record<FillStateKey, FillStateStyle>> = {
  free: { th: 'ว่าง', fill: '#D9F2E3', rim: '#2A7D50', text: '#1F6B43', ink: '#1F6B43', dark: false },
  near: { th: 'ใกล้เต็ม', fill: '#FFE7B8', rim: '#B7700D', text: '#874F0F', ink: '#874F0F', dark: false },
  full: { th: 'เต็ม', fill: '#D12F2F', rim: '#8E1C1C', text: '#B42323', ink: '#FFFFFF', dark: true },
  over: { th: 'เกิน', fill: '#7A1515', rim: '#3F0A0A', text: '#8E1414', ink: '#FFFFFF', dark: true },
}
export const FILL_STATES: readonly FillStateKey[] = ['free', 'near', 'full', 'over']
/** ขอบโต๊ะ (px บนจอ) ที่เพิ่มตามสถานะ — "เกิน" หนากว่า (ไม่พึ่งสีอย่างเดียว) */
export function stateRimBoost(state: FillStateKey | null | undefined): number {
  return state === 'over' ? 1.25 : 0
}

// ---------------------------------------------------------------------------
// สีที่ผู้ใช้เลือกเอง (ช่อง "สี" ของตัวแก้ผัง) — แบบเดิม (ก่อน 07/12/2569) ทุกชิ้นที่ไม่ใช่โต๊ะใช้สีนี้ ; หน้าตาใหม่ยังเคารพสีที่เลือก
// ---------------------------------------------------------------------------
/** สีเริ่มต้นของโซนใหม่ (lib/seatingItems.ts newItem) = ยังไม่ได้เลือกสี (พื้นผิวตามชื่อโซน) */
export const DEFAULT_ZONE_COLOR = '#B9823F'
const HEX6 = /^#[0-9A-F]{6}$/

/** สีที่เลือกเอง (#RRGGBB ตัวใหญ่) ; ไม่ได้เลือก / สีเริ่มต้นของโซน = null */
export function pickedColor(item: { type: string; color?: unknown }): string | null {
  const c = typeof item.color === 'string' ? item.color.toUpperCase() : ''
  if (!HEX6.test(c)) return null
  if (item.type === 'zone' && c === DEFAULT_ZONE_COLOR) return null
  return c
}

const SHADE = (c: string, t: number) => mixHex(c, '#000000', t)
const PICK_CACHE = new Map<string, unknown>()
function pickCached<V>(key: string, make: () => V): V {
  let v = PICK_CACHE.get(key) as V | undefined
  if (v === undefined) {
    if (PICK_CACHE.size > 300) PICK_CACHE.clear()
    v = make()
    PICK_CACHE.set(key, v)
  }
  return v
}

/** หลังคาอาคาร/ห้องหลังร้านสีที่เลือก (หลังคาสองด้าน + ด้านข้าง + สัน + ขอบ จากสีเดียว) ; ใบพิมพ์อ่อนลง */
export function roofTheme(T: MapTheme, c: string, variant: MapVariant): MapTheme['building'] {
  return pickCached(`roof|${c}|${variant}`, () => {
    const p = variant === 'print'
    return {
      ...T.building,
      light: lite(c, p ? 0.7 : 0.45), dark: lite(c, p ? 0.55 : 0.2), ridge: SHADE(c, 0.35),
      sideB: p ? lite(c, 0.35) : SHADE(c, 0.2), sideR: p ? lite(c, 0.25) : SHADE(c, 0.32), edge: SHADE(c, 0.5),
    }
  })
}
/** พุ่มไม้สีที่เลือก */
export function greenTheme(T: MapTheme, c: string, variant: MapVariant): MapTheme['green'] {
  return pickCached(`green|${c}|${variant}`, () => {
    const p = variant === 'print'
    return { ...T.green, canopy: p ? lite(c, 0.6) : c, light: lite(c, p ? 0.75 : 0.35), rim: SHADE(c, 0.35) }
  })
}
/** บ่อน้ำสีที่เลือก (สีพื้นเรียบ + ขอบเข้ม) */
export function waterTheme(c: string, variant: MapVariant): { base: string; edge: string } {
  return pickCached(`water|${c}|${variant}`, () => ({ base: lite(c, variant === 'print' ? 0.75 : 0.5), edge: SHADE(c, 0.25) }))
}

// ---------------------------------------------------------------------------
// พื้นผิวของโซน: สีโซนที่ตรงกับสีขอบของพื้นผิว (ตัวแก้ผังเลือกได้) → ในอาคาร = พื้นใต้หลังคา → คำในชื่อโซน → โซนธรรมดา (เส้นประ)
// ---------------------------------------------------------------------------
export const SURFACE_BY_COLOR: Readonly<Record<string, SurfaceKey>> = Object.fromEntries(
  SURFACE_KEYS.map(k => [SCREEN_THEME.surface[k].edge.toUpperCase(), k]),
) as Record<string, SurfaceKey>

const SURFACE_WORDS: readonly [SurfaceKey, RegExp][] = [
  ['parking', /จอดรถ/], ['lawn', /หญ้า|สวน/], ['path', /ทางเดิน|ทางเท้า/], ['bank', /คันดิน|ตลิ่ง|เนิน/],
  ['floor', /โถง|ห้อง|ในร่ม|อาคาร|หลังคา/], ['gravel', /กรวด|ลาน|ทราย/],
]

/** ชื่อสั้นของโซน/อาคาร: ตัดวงเล็บ และส่วนหลังขีด (–, " - ") ออก — "ลานหน้าร้าน (กรวด) – ทางเดิน…" → "ลานหน้าร้าน" */
export function shortLabel(s: string | null | undefined): string {
  const t = (s ?? '').trim()
  const i = t.search(/\s*[(（]/)
  const head = i > 0 ? t.slice(0, i) : t
  return head.replace(/\s*–\s*.*$|\s+-\s+.*$/, '').trim()
}

function surfaceWord(s: string): SurfaceKey | null {
  for (const [k, re] of SURFACE_WORDS) if (re.test(s)) return k
  return null
}

/**
 * พื้นผิวของโซน ('plain' = โซนธรรมดา เส้นประสีโซน) ; indoor = โซนนี้อยู่ในอาคาร
 * สีที่เลือกเองซึ่งไม่ใช่สีขอบของพื้นผิว (และไม่ใช่สีเริ่มต้นของโซนใหม่) = โซนธรรมดาสีนั้น — เหมือนก่อน 07/12/2569 (ช่อง "สี" ยังมีผล)
 */
export function zoneSurface(zone: { label?: string; color?: string; type?: string }, indoor = false): SurfaceKey | 'plain' {
  const c = typeof zone.color === 'string' ? zone.color.toUpperCase() : ''
  const byColor = SURFACE_BY_COLOR[c]
  if (byColor) return byColor
  if (HEX6.test(c) && c !== DEFAULT_ZONE_COLOR) return 'plain'
  if (indoor) return 'floor'
  const byType = zone.type ? TYPE_SURFACE[zone.type] : undefined
  if (byType) return byType
  const label = zone.label ?? ''
  return surfaceWord(shortLabel(label)) ?? surfaceWord(label) ?? 'plain'
}

// ---------------------------------------------------------------------------
// สีเก้าอี้ของโต๊ะ: โต๊ะบ่าวสาว → อักษรนำหน้ารหัสโต๊ะ → อักษร "โซน X" ของโซนที่โต๊ะตั้งอยู่ → ไม่มี
// ---------------------------------------------------------------------------
export function letterAccent(letter: string): AccentKey {
  const L = letter.toUpperCase()
  if ((ZONE_LETTERS as readonly string[]).includes(L)) return L as AccentKey
  return ZONE_LETTERS[L.charCodeAt(0) % 6]
}

/** อักษรนำหน้ารหัสโต๊ะ (A21 → A) ; ไม่มี = null */
export function codeLetter(code: string | null | undefined): string | null {
  const m = /^([A-Za-z])/.exec((code ?? '').trim())
  return m ? m[1].toUpperCase() : null
}

/** อักษรนำหน้ารหัสโต๊ะทั้งชุด (VIP3 → VIP, A21 → A) ; ไม่มี = null — ชื่อโซนในคำอธิบายสีหลังร้าน */
export function codePrefix(code: string | null | undefined): string | null {
  const m = /^([A-Za-z]+)/.exec((code ?? '').trim())
  return m ? m[1].toUpperCase() : null
}

/** อักษรโซนจากชื่อโซน ("สนามหญ้า โซน C ฝั่งตะวันตก" → C) */
export function zoneLetter(label: string | null | undefined): string | null {
  const m = /โซน\s*([A-Za-z])(?![A-Za-z])/.exec(label ?? '')
  return m ? m[1].toUpperCase() : null
}

export function tableAccent(table: { role?: string }, code: string | null | undefined, zoneLabel?: string | null): AccentKey {
  if (table.role === 'head') return 'head'
  const l = codeLetter(code) ?? zoneLetter(zoneLabel)
  return l ? letterAccent(l) : 'none'
}

// ---------------------------------------------------------------------------
// ตัวอักษร (ไม่หมุนตะแคง) — ความกว้างโดยประมาณ (สระ/วรรณยุกต์บนล่างไม่กินความกว้าง)
// ---------------------------------------------------------------------------
const COMBINING = /[ัิ-ฺ็-๎]/
/** ความกว้างข้อความไทย (เมตร) ที่ขนาด fs ≈ 0.58 em ต่อตัวที่กินที่ */
export function textWidth(s: string, fs: number): number {
  let n = 0
  for (const c of Array.from(s)) if (!COMBINING.test(c)) n++
  return n * fs * 0.58
}
/** ความกว้างรหัสโต๊ะ (อักษรละติน/ตัวเลข Prompt หนา ≈ 0.6 em ต่อตัว) */
export function codeWidth(s: string, fs: number): number {
  return Array.from(s).length * fs * 0.6
}
/** รหัสโต๊ะแบบ A21 / 12 / VIP3 (ไม่ใช่ชื่อภาษาไทย) */
export const TABLE_CODE_RE = /^[A-Za-z]{0,3}\d+[A-Za-z]?$/

// ---------------------------------------------------------------------------
// คำอธิบายสี (คำอธิบายใต้ผัง) — เฉพาะหมวดที่มีในผังนั้น
// ---------------------------------------------------------------------------
export type LegendKey =
  | 'building' | SurfaceKey | 'water' | 'green'
  | 'mine' | 'tables' | `zone-${'A' | 'B' | 'C' | 'D' | 'E' | 'F'}` | 'head'
  | CatKey | 'backroom' | 'entrance'
  | `state-${FillStateKey}`

export interface LegendRow { key: LegendKey; th: string }
export interface LegendGroup { title: string; rows: LegendRow[] }

export const LEGEND_TEXT: Readonly<Record<string, string>> = {
  building: 'อาคาร หลังคา',
  water: SCREEN_THEME.water.th,
  green: 'ต้นไม้ พุ่มไม้',
  mine: 'โต๊ะของคุณ (กรอบแดง)',
  tables: 'โต๊ะ (สีเก้าอี้บอกโซน)',
  // หน้าแขก: ดูทั้งผัง/เปิดมา = ชิปโต๊ะ (ไม่มีเก้าอี้) สีโซนอยู่ที่ขอบ → บอกตามที่แขกเห็น
  tablesGuest: 'โต๊ะ (สีขอบบอกโซน)',
  head: 'โต๊ะบ่าวสาว',
  ceremony: SCREEN_THEME.cat.ceremony.th,
  food: SCREEN_THEME.cat.food.th,
  desk: SCREEN_THEME.cat.desk.th,
  facility: SCREEN_THEME.cat.facility.th,
  backroom: 'ครัว หลังร้าน (แขกไม่เห็น)',
  entrance: 'ทางเข้า ทางออก',
}

export interface LegendInput {
  kinds: ReadonlySet<MapKind>
  surfaces: ReadonlySet<SurfaceKey>
  letters: ReadonlySet<AccentKey>
  hasHead: boolean
  /** ชนิดชิ้นที่มีในผัง (แถบย่อ: "ห้องน้ำ" เฉพาะเมื่อมีห้องน้ำ) ; ไม่ส่ง = ถือว่ามี */
  types?: ReadonlySet<string>
  /** ชื่อโซนจริงของแต่ละสีเก้าอี้ (อักษรนอก A–F ใช้สีวนซ้ำ เช่น H = สีเดียวกับ A → "โต๊ะโซน A, H") ; ไม่ส่ง = อักษรของสีนั้น */
  letterNames?: ReadonlyMap<AccentKey, readonly string[]>
}

/**
 * กลุ่มคำอธิบายสี: mode 'guest' = หน้าแขก (โต๊ะของคุณ + โต๊ะรวมแถวเดียว) · 'staff' = หลังร้าน (สีเก้าอี้แยกโซน)
 * · 'state' = หน้าจัดที่นั่ง (สีสถานะความเต็มแทนสีโซน)
 */
export function legendGroups(input: LegendInput, mode: 'guest' | 'staff' | 'state', opts: { mine?: boolean } = {}): LegendGroup[] {
  const out: LegendGroup[] = []
  const area: LegendRow[] = []
  if (input.kinds.has('building') || input.kinds.has('backroom')) area.push({ key: 'building', th: LEGEND_TEXT.building })
  for (const k of SURFACE_KEYS) if (input.surfaces.has(k)) area.push({ key: k, th: SCREEN_THEME.surface[k].th })
  if (input.kinds.has('water')) area.push({ key: 'water', th: LEGEND_TEXT.water })
  if (input.kinds.has('tree') || input.kinds.has('plant')) area.push({ key: 'green', th: LEGEND_TEXT.green })
  if (area.length) out.push({ title: 'พื้นที่และสิ่งปลูกสร้าง', rows: area })

  const tables: LegendRow[] = []
  if (mode === 'state') {
    for (const s of FILL_STATES) tables.push({ key: `state-${s}`, th: `โต๊ะ${STATE_STYLE[s].th}` })
  } else if (input.kinds.has('table')) {
    if (opts.mine) tables.push({ key: 'mine', th: LEGEND_TEXT.mine })
    const letters = ZONE_LETTERS.filter(l => input.letters.has(l))
    if (mode === 'guest') tables.push({ key: 'tables', th: LEGEND_TEXT.tablesGuest })
    else if (letters.length === 0) tables.push({ key: 'tables', th: LEGEND_TEXT.tables })
    else {
      for (const l of letters) {
        const names = input.letterNames?.get(l)
        tables.push({ key: `zone-${l}` as LegendKey, th: `โต๊ะโซน ${names && names.length ? names.join(', ') : l} · เก้าอี้สี${ACCENT_TH[l]}` })
      }
    }
    if (input.hasHead) tables.push({ key: 'head', th: LEGEND_TEXT.head })
  }
  if (tables.length) out.push({ title: 'โต๊ะ', rows: tables })

  const spots: LegendRow[] = []
  for (const k of ['ceremony', 'food', 'desk', 'facility'] as const) {
    if (!input.kinds.has(k)) continue
    // ไม่มีห้องน้ำในผัง = ไม่เขียนว่าห้องน้ำ (ตรงกับแถบย่อ legendStrip)
    const th = k === 'facility' && input.types && !input.types.has('restroom') ? 'จุดบริการ (สูบบุหรี่ เด็กเล่น ฯลฯ)' : LEGEND_TEXT[k]
    spots.push({ key: k, th })
  }
  if (mode !== 'guest' && input.kinds.has('backroom')) spots.push({ key: 'backroom', th: LEGEND_TEXT.backroom })
  if (input.kinds.has('entrance')) spots.push({ key: 'entrance', th: LEGEND_TEXT.entrance })
  if (spots.length) out.push({ title: 'จุดต่างๆ', rows: spots })
  return out
}

/**
 * แถบย่อ (มือถือ): อาคาร · ต้นไม้ · โต๊ะ · เวที · อาหาร · ห้องน้ำ — เฉพาะที่มีในผัง (ไม่เกิน 6)
 * หมวดสีเทามีห้องน้ำ = "ห้องน้ำ" ; ไม่มีห้องน้ำ (มีแต่ที่สูบบุหรี่/เด็กเล่น/แคชเชียร์…) = "บริการ" (ไม่บอกแขกว่ากล่องเทาเป็นห้องน้ำ)
 */
export function legendStrip(input: LegendInput): LegendRow[] {
  const out: LegendRow[] = []
  if (input.kinds.has('building') || input.kinds.has('backroom')) out.push({ key: 'building', th: 'อาคาร' })
  if (input.kinds.has('tree') || input.kinds.has('plant')) out.push({ key: 'green', th: 'ต้นไม้' })
  if (input.kinds.has('table')) out.push({ key: 'tables', th: 'โต๊ะ' })
  if (input.kinds.has('ceremony')) out.push({ key: 'ceremony', th: 'เวที' })
  if (input.kinds.has('food')) out.push({ key: 'food', th: 'อาหาร' })
  if (input.kinds.has('facility')) out.push({ key: 'facility', th: !input.types || input.types.has('restroom') ? 'ห้องน้ำ' : 'บริการ' })
  if (out.length < 6 && input.surfaces.has('lawn')) out.push({ key: 'lawn', th: 'สนามหญ้า' })
  if (out.length < 6 && input.kinds.has('water')) out.push({ key: 'water', th: 'บ่อน้ำ' })
  return out.slice(0, 6)
}
