// ===== ร้านผังงานแต่ง: แคตตาล็อกของที่วางในผัง (42 ชนิดตามรายการ §4.10 — สเปกเขียน 45 แต่รายการจริงมี 42) + โต๊ะสำเร็จรูป + ปุ่ม "อยู่ตรงไหน" ของแขก =====
// รายการชนิด SEAT_ITEM_TYPES ต้องตรงกับอาร์เรย์ในฐานข้อมูล (seat_check_layout ใน supabase-fix-12-seating.sql — db-test 92 เทียบ)
// ไอคอน (glyph) = เส้นเรียบง่ายวาดใหม่ทั้งหมดในกรอบ 24×24 (ใช้เส้นหนา 1.75 ปลายมน) — ไม่ลอกภาพจากที่ไหน
// ไฟล์นี้ไม่มี import ตอนรัน (ใช้แค่ import type) — Node โหลดตรงในชุดทดสอบได้
import type { LayoutItem, SeatItemType, SeatLandmark, SeatTableRole, SeatTableShape } from './seating'

export type ItemCategory = 'tables' | 'ceremony' | 'av' | 'food' | 'desk' | 'facility' | 'structure' | 'other'

export interface ItemDef {
  type: SeatItemType
  th: string
  en: string
  category: ItemCategory
  w: number            // ขนาดเริ่มต้น (เมตร) ตามแกน x
  h: number            // ขนาดเริ่มต้น (เมตร) ตามแกน y
  pub: boolean         // ค่าเริ่มต้น "แสดงในแผนที่ของแขก"
  landmark: SeatLandmark | null
  glyph: string        // path SVG ในกรอบ 24×24 (เส้น ไม่เติมสี)
  named: boolean       // ของที่ควรมีชื่อกำกับบนผัง (ของใหม่ได้ชื่อจากแคตตาล็อกเป็นป้ายเริ่มต้น)
}

/** ชนิดของทั้งหมดตามลำดับในสเปก §4.10 (42 ชนิด) */
export const SEAT_ITEM_TYPES: readonly SeatItemType[] = [
  'table',
  'stage', 'aisle', 'arch', 'dance-floor', 'backdrop', 'photo-booth', 'monk-seats', 'water-pouring',
  'led-screen', 'speaker', 'dj',
  'buffet', 'food-station', 'bar', 'dessert', 'refill', 'dish-return', 'cake',
  'registration', 'gift', 'souvenir', 'guestbook', 'sign',
  'entrance', 'exit', 'emergency-exit', 'restroom', 'parking', 'kitchen', 'cashier', 'smoking', 'playground',
  'building', 'wall', 'pillar', 'door', 'tree', 'plant', 'water',
  'zone', 'label',
]

function def(
  type: SeatItemType, th: string, en: string, category: ItemCategory, w: number, h: number,
  glyph: string, opts: { pub?: boolean; landmark?: SeatLandmark; named?: boolean } = {},
): ItemDef {
  return { type, th, en, category, w, h, pub: opts.pub ?? true, landmark: opts.landmark ?? null, glyph, named: opts.named ?? true }
}

// ไอคอนเส้น (24×24)
const G = {
  table: 'M12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9M12 2.5v1.5M12 20v1.5M2.5 12H4M20 12h1.5M5.3 5.3l1 1M17.7 17.7l1 1M5.3 18.7l1-1M17.7 6.3l1-1',
  stage: 'M3 15h18v4H3zM5 15l2-6h10l2 6M9 9V6M15 9V6',
  aisle: 'M8 3v18M16 3v18M12 5v2M12 11v2M12 17v2',
  arch: 'M5 21V11a7 7 0 0 1 14 0v10M8 21v-9a4 4 0 0 1 8 0v9',
  'dance-floor': 'M4 4h16v16H4zM4 12h16M12 4v16',
  backdrop: 'M3 5h18v11H3zM7 20h10M12 16v4M8 12l2.5-3 2 2 1.5-1.5L17 12',
  'photo-booth': 'M4 8h4l1.5-2h5L16 8h4v11H4zM12 11a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  'monk-seats': 'M3 17h18M5 17v-4h14v4M8 13V9a4 4 0 0 1 8 0v4',
  'water-pouring': 'M6 10h9a3 3 0 0 1 0 6H6zM15 12h3l2-2M9 16v4M6 20h7',
  'led-screen': 'M3 4h18v12H3zM8 20h8M12 16v4',
  speaker: 'M7 3h10v18H7zM12 7.5a1 1 0 1 0 0 .01M12 11.5a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  dj: 'M3 9h18v9H3zM8 13.5a2 2 0 1 0 0 .01M16 13.5a2 2 0 1 0 0 .01M8 9V6h8v3',
  buffet: 'M3 15h18M5 15a7 7 0 0 1 14 0M12 8V6M4 19h16',
  'food-station': 'M4 10h16v10H4zM4 10l2-5h12l2 5M9 14h6',
  bar: 'M6 4h12l-6 8zM12 12v7M8 20h8',
  dessert: 'M5 12h14l-1.5 8h-11zM8 12a4 4 0 0 1 8 0M12 5v3',
  refill: 'M6 9h12v9a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3zM9 9c0-2 1.5-2.5 1.5-4.5M13.5 9c0-2 1.5-2.5 1.5-4.5',
  'dish-return': 'M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M3 5l2 2-2 2',
  cake: 'M4 20h16M5 20v-6h14v6M7 14v-3h10v3M12 11V7M12 4.5v.5',
  registration: 'M4 5h12v15H4zM7 9h6M7 12h6M7 15h4M16 8l4 4-5 5-2 .5.5-2z',
  gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-2-4-6-3-4 0M12 7c2-4 6-3 4 0',
  souvenir: 'M7 8h10l1 12H6zM9 8a3 3 0 0 1 6 0',
  guestbook: 'M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h11M9 8h5',
  sign: 'M12 3v18M5 6h12l2 2.5-2 2.5H5zM8 21h8',
  entrance: 'M14 4h5v16h-5M3 12h11M10 8l4 4-4 4',
  exit: 'M10 4H5v16h5M10 12h11M17 8l4 4-4 4',
  'emergency-exit': 'M4 4h16v16H4zM9 8l3-1 2 3 3 1M12 7l-1 5 3 2v4M11 12l-3 4',
  restroom: 'M8 3.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3M16 3.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3M6 9h4v6H9v6H7v-6H6zM16 9l3 7h-6zM15 16v5M17 16v5M12 3v18',
  parking: 'M5 3h14v18H5zM9 17V7h3.5a3 3 0 0 1 0 6H9',
  kitchen: 'M6 10a3 3 0 0 1 1-5.8a4 4 0 0 1 7.5-1A3.5 3.5 0 0 1 18 10v3H6zM6 13h12v7H6z',
  cashier: 'M4 9h16v11H4zM7 9V5h10v4M8 13h2M12 13h2M16 13h0M8 16h8',
  smoking: 'M3 14h13v4H3zM16 14h2v4h-2M19 14h2v4h-2M17 11c0-2 2-2 2-4M20 11c0-2 1-2.5 1-4',
  playground: 'M4 21V9l4-5 4 5v12M12 12h8M20 21V12M4 14h8M14 21l3-9',
  building: 'M4 21V5l8-2v18M12 7l8 2v12M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2M2 21h20',
  wall: 'M3 8h18v8H3zM3 12h18M9 8v4M15 8v4M6 12v4M12 12v4M18 12v4',
  pillar: 'M8 3h8v18H8zM6 3h12M6 21h12',
  door: 'M6 21V3h12v18M3 21h18M14 12h.01',
  tree: 'M12 3a5 5 0 0 1 5 5a4 4 0 0 1-1 7H8a4 4 0 0 1-1-7a5 5 0 0 1 5-5zM12 15v6M9 21h6',
  plant: 'M7 14h10l-1.5 7h-7zM12 14V9M12 9c0-3 2-5 5-5c0 3-2 5-5 5zM12 11c0-2.5-1.7-4-4-4c0 2.5 1.7 4 4 4z',
  water: 'M3 9c3-2 6 2 9 0s6-2 9 0M3 14c3-2 6 2 9 0s6-2 9 0M3 19c3-2 6 2 9 0s6-2 9 0',
  zone: 'M4 4h4M12 4h4M20 4v4M20 12v4M20 20h-4M12 20H8M4 20v-4M4 12V8',
  label: 'M5 6V4h14v2M12 4v16M9 20h6',
} as const

/** แคตตาล็อกทั้ง 42 ชนิด (ชื่อไทย/อังกฤษ หมวด ขนาดเริ่มต้น แสดงให้แขกไหม จุดหมายตา ไอคอน) */
export const ITEM_CATALOG: Record<SeatItemType, ItemDef> = {
  table: def('table', 'โต๊ะ', 'Table', 'tables', 1.8, 1.8, G.table, { named: false }),
  stage: def('stage', 'เวที', 'Stage', 'ceremony', 6, 3, G.stage, { landmark: 'stage' }),
  aisle: def('aisle', 'ทางเดินบ่าวสาว', 'Aisle', 'ceremony', 1.5, 10, G.aisle),
  arch: def('arch', 'ซุ้มดอกไม้', 'Flower arch', 'ceremony', 3, 0.6, G.arch),
  'dance-floor': def('dance-floor', 'ฟลอร์เต้นรำ', 'Dance floor', 'ceremony', 6, 5, G['dance-floor']),
  backdrop: def('backdrop', 'ฉากถ่ายรูป', 'Photo backdrop', 'ceremony', 4, 0.4, G.backdrop, { landmark: 'photo' }),
  'photo-booth': def('photo-booth', 'บูธถ่ายรูป', 'Photo booth', 'ceremony', 3, 2, G['photo-booth'], { landmark: 'photo' }),
  'monk-seats': def('monk-seats', 'อาสน์สงฆ์', 'Monk seating', 'ceremony', 4, 1, G['monk-seats']),
  'water-pouring': def('water-pouring', 'จุดรดน้ำสังข์', 'Water blessing', 'ceremony', 2, 1.2, G['water-pouring']),
  'led-screen': def('led-screen', 'จอ LED', 'LED screen', 'av', 4, 0.3, G['led-screen']),
  speaker: def('speaker', 'ลำโพง', 'Speaker', 'av', 0.6, 0.6, G.speaker, { pub: false, named: false }),
  dj: def('dj', 'ดีเจ/เครื่องเสียง', 'DJ & sound', 'av', 2.5, 1.5, G.dj),
  buffet: def('buffet', 'ไลน์บุฟเฟต์', 'Buffet', 'food', 4, 0.9, G.buffet, { landmark: 'food' }),
  'food-station': def('food-station', 'ซุ้มอาหาร', 'Food station', 'food', 2, 0.9, G['food-station'], { landmark: 'food' }),
  bar: def('bar', 'บาร์เครื่องดื่ม', 'Drinks bar', 'food', 3, 0.9, G.bar, { landmark: 'drinks' }),
  dessert: def('dessert', 'ของหวาน', 'Desserts', 'food', 2, 0.9, G.dessert, { landmark: 'food' }),
  refill: def('refill', 'จุดเติมถ่าน/น้ำซุป', 'Charcoal & soup refill', 'food', 1.2, 0.8, G.refill, { landmark: 'food' }),
  'dish-return': def('dish-return', 'จุดคืนจาน', 'Dish return', 'food', 1.2, 0.8, G['dish-return']),
  cake: def('cake', 'โต๊ะเค้ก', 'Cake table', 'food', 1.2, 1.2, G.cake),
  registration: def('registration', 'โต๊ะลงทะเบียน', 'Registration', 'desk', 2.4, 0.8, G.registration, { landmark: 'registration' }),
  gift: def('gift', 'โต๊ะรับซอง/ของขวัญ', 'Gift table', 'desk', 1.8, 0.8, G.gift),
  souvenir: def('souvenir', 'ของชำร่วย', 'Souvenirs', 'desk', 1.8, 0.8, G.souvenir),
  guestbook: def('guestbook', 'สมุดอวยพร', 'Guestbook', 'desk', 1.2, 0.6, G.guestbook),
  sign: def('sign', 'ป้าย', 'Sign', 'desk', 1.2, 0.4, G.sign),
  entrance: def('entrance', 'ทางเข้า', 'Entrance', 'facility', 3, 1, G.entrance, { landmark: 'entrance' }),
  exit: def('exit', 'ทางออก', 'Exit', 'facility', 2, 0.6, G.exit, { landmark: 'exit' }),
  'emergency-exit': def('emergency-exit', 'ทางออกฉุกเฉิน', 'Emergency exit', 'facility', 1.5, 0.6, G['emergency-exit'], { landmark: 'exit' }),
  restroom: def('restroom', 'ห้องน้ำ', 'Restrooms', 'facility', 3, 3, G.restroom, { landmark: 'restroom' }),
  parking: def('parking', 'ที่จอดรถ', 'Parking', 'facility', 6, 5, G.parking, { landmark: 'parking' }),
  kitchen: def('kitchen', 'ครัว', 'Kitchen', 'facility', 4, 4, G.kitchen, { pub: false }),
  cashier: def('cashier', 'แคชเชียร์', 'Cashier', 'facility', 1.5, 0.8, G.cashier, { pub: false }),
  smoking: def('smoking', 'จุดสูบบุหรี่', 'Smoking area', 'facility', 3, 3, G.smoking),
  playground: def('playground', 'สนามเด็กเล่น', 'Playground', 'facility', 5, 5, G.playground),
  building: def('building', 'อาคาร', 'Building', 'structure', 10, 8, G.building),
  wall: def('wall', 'ผนัง/รั้ว', 'Wall', 'structure', 4, 0.2, G.wall, { named: false }),
  pillar: def('pillar', 'เสา', 'Pillar', 'structure', 0.5, 0.5, G.pillar, { named: false }),
  door: def('door', 'ประตู', 'Door', 'structure', 1, 0.2, G.door, { named: false }),
  tree: def('tree', 'ต้นไม้', 'Tree', 'structure', 1.4, 1.4, G.tree, { named: false }),
  plant: def('plant', 'กระถางต้นไม้', 'Plant', 'structure', 0.6, 0.6, G.plant, { named: false }),
  water: def('water', 'บ่อน้ำ/สระ', 'Pond', 'structure', 6, 3, G.water),
  zone: def('zone', 'โซน', 'Zone', 'other', 8, 6, G.zone),
  label: def('label', 'ข้อความ', 'Text label', 'other', 3, 0.8, G.label),
}

// ---------------------------------------------------------------------------
// โต๊ะสำเร็จรูป
// ---------------------------------------------------------------------------
export type TablePresetKey =
  | 'round8' | 'round10' | 'round12' | 'rect8' | 'square4' | 'grill8' | 'head2' | 'vip10' | 'kids8' | 'cocktail4' | 'sofa4'

export interface TablePreset {
  key: TablePresetKey
  th: string
  en: string
  shape: SeatTableShape
  role: SeatTableRole
  w: number
  h: number
  seats: number
  stoves?: number
}

export const TABLE_PRESETS: readonly TablePreset[] = [
  { key: 'round8', th: 'โต๊ะกลม 8 ที่', en: 'Round table (8)', shape: 'round', role: 'guest', w: 1.6, h: 1.6, seats: 8 },
  { key: 'round10', th: 'โต๊ะกลม 10 ที่', en: 'Round table (10)', shape: 'round', role: 'guest', w: 1.8, h: 1.8, seats: 10 },
  { key: 'round12', th: 'โต๊ะกลม 12 ที่', en: 'Round table (12)', shape: 'round', role: 'guest', w: 2.1, h: 2.1, seats: 12 },
  { key: 'rect8', th: 'โต๊ะยาว 8 ที่', en: 'Long table (8)', shape: 'rect', role: 'guest', w: 2.4, h: 0.9, seats: 8 },
  { key: 'square4', th: 'โต๊ะสี่เหลี่ยม 4 ที่', en: 'Square table (4)', shape: 'square', role: 'guest', w: 1.2, h: 1.2, seats: 4 },
  { key: 'grill8', th: 'โต๊ะหมูกระทะ', en: 'Grill table (8)', shape: 'rect', role: 'guest', w: 1.6, h: 1.4, seats: 8, stoves: 2 },
  { key: 'head2', th: 'โต๊ะบ่าวสาว', en: 'Couple table', shape: 'rect', role: 'head', w: 2.4, h: 0.9, seats: 2 },
  { key: 'vip10', th: 'โต๊ะ VIP', en: 'VIP table', shape: 'round', role: 'vip', w: 1.8, h: 1.8, seats: 10 },
  { key: 'kids8', th: 'โต๊ะเด็ก', en: 'Kids table', shape: 'rect', role: 'kids', w: 1.6, h: 0.9, seats: 8 },
  { key: 'cocktail4', th: 'โต๊ะค็อกเทล', en: 'Cocktail table', shape: 'round', role: 'cocktail', w: 0.7, h: 0.7, seats: 4 },
  { key: 'sofa4', th: 'โซฟา/เลานจ์', en: 'Lounge sofa', shape: 'rect', role: 'lounge', w: 2.0, h: 0.9, seats: 4 },
]

const PRESET_BY_KEY: ReadonlyMap<string, TablePreset> = new Map(TABLE_PRESETS.map(p => [p.key, p]))

/** ป้ายประเภทโต๊ะ */
export const TABLE_ROLE_LABEL: Record<SeatTableRole, string> = {
  guest: 'โต๊ะแขก', head: 'โต๊ะบ่าวสาว', vip: 'โต๊ะ VIP', kids: 'โต๊ะเด็ก', cocktail: 'โต๊ะค็อกเทล', lounge: 'โซฟา/เลานจ์',
}
/** ป้ายรูปทรงโต๊ะ (08/12/2569: รูปแบบโต๊ะ + การนั่ง) */
export const TABLE_SHAPE_LABEL: Record<SeatTableShape, string> = { round: 'กลม', rect: 'เหลี่ยม · นั่งสองฝั่ง', square: 'เหลี่ยม · นั่งรอบโต๊ะ' }

// ---------------------------------------------------------------------------
// ฟอร์มโต๊ะ (08/12/2569) บอส: "หัวข้อโต๊ะ ต้องการให้เลือกแค่รูปแบบโต๊ะและใส่จำนวนที่นั่งได้ ส่วนกว้างยาวเดี๋ยวมากำหนดเอง
//   เลือกรูปแบบการนั่งได้ ว่าจะนั่งคนละฝั่งตรงกันข้ามตามความยาวที่ยาวที่สุด หรือให้นั่งรอบโต๊ะ"
// ไม่แก้ฐานข้อมูล — ใช้รูปทรงเดิม 3 แบบ: กลม = 'round' · เหลี่ยม + นั่งสองฝั่ง = 'rect' · เหลี่ยม + นั่งรอบโต๊ะ = 'square'
// ขนาดเริ่มต้นคิดจากจำนวนที่นั่ง (เก้าอี้พอดีโต๊ะ) — บอสแก้กว้าง/ยาวเองในแผงรายละเอียด
// ---------------------------------------------------------------------------
export type TableForm = 'round' | 'rect'
export type TableSeating = 'facing' | 'around'
export const TABLE_FORM_LABEL: Record<TableForm, string> = { round: 'กลม', rect: 'เหลี่ยม' }
export const TABLE_SEATING_LABEL: Record<TableSeating, string> = { facing: 'นั่งสองฝั่งตรงข้าม (ตามด้านยาว)', around: 'นั่งรอบโต๊ะ' }
/** ที่นั่งสูงสุด (= LAYOUT_LIMITS.seatsMax ใน lib/seating.ts — ไฟล์นี้ import ค่าตอนรันไม่ได้ ; ชุดทดสอบเทียบให้) */
export const TABLE_SEATS_MAX = 60
export const TABLE_SEATS_DEFAULT = 10

/** รูปแบบโต๊ะ + การนั่ง → รูปทรงในผัง (กลมนั่งรอบโต๊ะเสมอ) */
export function tableShapeOf(form: TableForm, seating: TableSeating): SeatTableShape {
  if (form === 'round') return 'round'
  return seating === 'around' ? 'square' : 'rect'
}

/** รูปทรงในผัง → รูปแบบโต๊ะ + การนั่ง (ไม่ระบุ = กลม เหมือน ItemShape) */
export function tableFormOf(shape: SeatTableShape | undefined): { form: TableForm; seating: TableSeating } {
  if (shape === 'rect') return { form: 'rect', seating: 'facing' }
  if (shape === 'square') return { form: 'rect', seating: 'around' }
  return { form: 'round', seating: 'around' }
}

/**
 * ขนาดเริ่มต้น (เมตร) ให้เก้าอี้พอดีโต๊ะ — คิดเป็นเซนติเมตรจำนวนเต็ม (ไม่มีเศษทศนิยมลอย)
 * กลม: เส้นผ่านศูนย์กลาง 0.6 + 0.12 × ที่นั่ง ปัดขึ้นทีละ 10 ซม. (8 → 1.6 · 10 → 1.8 · 12 → 2.1 = โต๊ะสำเร็จรูปเดิม)
 * เหลี่ยม: ลึก 0.9 ม. ; ยาว = เก้าอี้ด้านยาว × 0.6 ม. อย่างน้อย 1.2 ม.
 *   นั่งสองฝั่ง: ด้านยาวละ ⌈ที่นั่ง/2⌉ ตัว (8 ที่ → 2.4 × 0.9 = โต๊ะยาวเดิม)
 *   นั่งรอบโต๊ะ (≥ 4 ที่): หัวโต๊ะละ 1 ตัว ที่เหลือแบ่งสองด้านยาว ⌈(ที่นั่ง − 2)/2⌉ ตัว (10 ที่ → 2.4 × 0.9 = 4-1-4-1)
 *     ที่นั่งคี่ ≥ 11: เก้าอี้แบ่งตามความยาวด้าน (squareSideCounts ใน lib/seatingChairs.ts) — โต๊ะต้องยาวกว่า 0.36 × ที่นั่ง − 0.9 ม.
 *     เก้าอี้ตัวเศษจึงไปอยู่ด้านยาว ไม่ใช่หัวโต๊ะ (ยาวขึ้นทีละ 10 ซม. ; ชุดทดสอบตรวจทุกจำนวน 4–60 ว่าได้หัวโต๊ะละ 1)
 */
export function defaultTableSize(shape: SeatTableShape, seats: number): { w: number; h: number } {
  const n = Math.min(TABLE_SEATS_MAX, Math.max(1, Math.floor(Number.isFinite(seats) ? seats : TABLE_SEATS_DEFAULT)))
  if (shape === 'round') {
    const d = Math.ceil((60 + 12 * n) / 10) * 10
    return { w: d / 100, h: d / 100 }
  }
  if (shape === 'square' && n >= 4) {
    let w = Math.max(120, Math.ceil((n - 2) / 2) * 60)
    if (n % 2 === 1) w = Math.max(w, Math.floor((36 * n - 90) / 10) * 10 + 10)
    return { w: w / 100, h: 0.9 }
  }
  return { w: Math.max(120, Math.ceil(n / 2) * 60) / 100, h: 0.9 }
}

/** ชนิดของที่วางจากฟอร์มโต๊ะ: "tbl:<รูปทรง>:<ที่นั่ง>" (ส่งผ่าน onAdd/ลากวางของแผงเลือกของ) */
export type TableKind = `tbl:${SeatTableShape}:${number}`
const TABLE_KIND_RE = /^tbl:(round|rect|square):([1-9][0-9]?)$/

export function tableKind(shape: SeatTableShape, seats: number): TableKind {
  return `tbl:${shape}:${Math.min(TABLE_SEATS_MAX, Math.max(1, Math.floor(seats)))}`
}

/** อ่าน "tbl:<รูปทรง>:<ที่นั่ง>" — ผิดรูปแบบ/ที่นั่งนอก 1–60 = null */
export function parseTableKind(kind: string): { shape: SeatTableShape; seats: number } | null {
  const m = TABLE_KIND_RE.exec(kind)
  if (!m) return null
  const seats = Number(m[2])
  return seats >= 1 && seats <= TABLE_SEATS_MAX ? { shape: m[1] as SeatTableShape, seats } : null
}

// ---------------------------------------------------------------------------
// แผงเลือกของ (ตัวแก้ผัง)
// ---------------------------------------------------------------------------
export interface PaletteEntry {
  key: string                 // ไม่ซ้ำ: 'table' / 'stage'
  label: string               // ชื่อไทยที่แสดงในแผง
  type: SeatItemType
  preset?: TablePresetKey      // (เดิม) โต๊ะสำเร็จรูป — 08/12/2569 แผงใช้ฟอร์มโต๊ะแทน ไม่มีรายการนี้แล้ว
}
export interface PaletteSection { category: ItemCategory; title: string; entries: PaletteEntry[] }

const SECTION_TITLES: Record<ItemCategory, string> = {
  tables: 'โต๊ะ',
  ceremony: 'เวทีและพิธี',
  av: 'แสงสีเสียง',
  food: 'อาหารและเครื่องดื่ม',
  desk: 'จุดต้อนรับ',
  facility: 'สิ่งอำนวยความสะดวก',
  structure: 'โครงสร้าง',
  other: 'อื่นๆ',
}
const SECTION_ORDER: readonly ItemCategory[] = ['tables', 'ceremony', 'av', 'food', 'desk', 'facility', 'structure', 'other']

// หมวดโต๊ะ = รายการเดียว ('table') — แผงวาดเป็นฟอร์มโต๊ะ (รูปแบบโต๊ะ + ที่นั่ง + การนั่ง) แทนปุ่มโต๊ะสำเร็จรูป 11 แบบเดิม (08/12/2569)
//   ประเภทโต๊ะ (บ่าวสาว/VIP/เด็ก/…) และเตาหมูกระทะ ตั้งในแผงรายละเอียดหลังวางโต๊ะ
export const PALETTE_SECTIONS: readonly PaletteSection[] = SECTION_ORDER.map(category => ({
  category,
  title: SECTION_TITLES[category],
  entries: SEAT_ITEM_TYPES.filter(t => ITEM_CATALOG[t].category === category).map(t => ({ key: t, label: ITEM_CATALOG[t].th, type: t })),
}))

// ---------------------------------------------------------------------------
// สร้างของใหม่
// ---------------------------------------------------------------------------
function uuid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const b = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** เลขโต๊ะถัดไปที่ยังว่าง (เลขน้อยสุดตั้งแต่ 1) ของอักษรนำหน้าที่ระบุ */
export function nextTableNum(existing: readonly LayoutItem[], prefix = ''): number {
  const used = new Set<number>()
  for (const it of existing) {
    if (it.type === 'table' && typeof it.num === 'number' && (it.prefix ?? '') === prefix) used.add(it.num)
  }
  let n = 1
  while (used.has(n)) n++
  return n
}

function isPresetKey(v: string): v is TablePresetKey {
  return PRESET_BY_KEY.has(v)
}

function isTableKind(v: string): v is TableKind {
  return v.startsWith('tbl:')
}

/**
 * ของชิ้นใหม่ วางกึ่งกลางที่ at (เมตร — ผู้เรียกดูดเข้ากริดเอง) — รหัสใหม่ (uuid) ทุกครั้ง
 * โต๊ะ ('table' = โต๊ะกลม 10 ที่ หรือคีย์โต๊ะสำเร็จรูป หรือ "tbl:<รูปทรง>:<ที่นั่ง>" จากฟอร์มโต๊ะ) ได้เลขโต๊ะถัดไปที่ว่าง ;
 * ของที่มีชื่อได้ชื่อจากแคตตาล็อกเป็นป้ายเริ่มต้น
 */
export function newItem(kind: SeatItemType | TablePresetKey | TableKind, at: { x: number; y: number }, existing: readonly LayoutItem[]): LayoutItem {
  const x = Math.round(at.x * 1000) / 1000
  const y = Math.round(at.y * 1000) / 1000
  if (isTableKind(kind)) {
    // ฟอร์มโต๊ะ: โต๊ะแขก ขนาดตามจำนวนที่นั่ง (รูปแบบผิด = โต๊ะกลม 10 ที่ — ผู้เรียกตรวจด้วย parseTableKind ก่อนแล้ว)
    const spec = parseTableKind(kind) ?? { shape: 'round' as SeatTableShape, seats: TABLE_SEATS_DEFAULT }
    const size = defaultTableSize(spec.shape, spec.seats)
    return {
      id: uuid(), type: 'table', x, y, w: size.w, h: size.h, rot: 0,
      shape: spec.shape, role: 'guest', seats: spec.seats, num: nextTableNum(existing, ''),
    }
  }
  if (kind === 'table' || isPresetKey(kind)) {
    const p = PRESET_BY_KEY.get(kind === 'table' ? 'round10' : kind) as TablePreset
    const it: LayoutItem = {
      id: uuid(), type: 'table', x, y, w: p.w, h: p.h, rot: 0,
      shape: p.shape, role: p.role, seats: p.seats, num: nextTableNum(existing, ''),
    }
    if (p.stoves) it.stoves = p.stoves
    if (p.role === 'head') it.name = 'โต๊ะบ่าวสาว'
    return it
  }
  const d = ITEM_CATALOG[kind]
  const it: LayoutItem = { id: uuid(), type: kind, x, y, w: d.w, h: d.h, rot: 0 }
  if (d.named) {
    it.label = d.th
    it.label_en = d.en
  }
  if (kind === 'zone') it.color = '#B9823F'
  if (kind === 'entrance' && !existing.some(e => e.type === 'entrance' && e.main)) it.main = true
  return it
}

/** แสดงในแผนที่ของแขกไหม (ไม่ได้ตั้ง = ค่าเริ่มต้นของชนิด) */
export function itemPub(item: Pick<LayoutItem, 'type' | 'pub'>): boolean {
  return typeof item.pub === 'boolean' ? item.pub : ITEM_CATALOG[item.type]?.pub ?? true
}

/** จุดหมายตาของของชิ้นนี้ (ห้องน้ำ/อาหาร/…) หรือ null */
export function itemLandmark(item: Pick<LayoutItem, 'type'>): SeatLandmark | null {
  return ITEM_CATALOG[item.type]?.landmark ?? null
}

/** ชื่อที่แสดงของของชิ้นนี้: ป้ายที่ตั้งไว้ (อังกฤษใช้ label_en ถ้ามี) — ไม่มีป้ายคืน '' (ผู้เรียกเลือกใช้ชื่อแคตตาล็อกเอง) */
export function itemLabel(item: Pick<LayoutItem, 'label' | 'label_en'>, lang: 'th' | 'en' = 'th'): string {
  const th = (item.label ?? '').trim()
  const en = (item.label_en ?? '').trim()
  return lang === 'en' ? en || th : th
}

// ---------------------------------------------------------------------------
// ปุ่ม "อยู่ตรงไหน" ของแขก (ลำดับตามนี้) — ทางเข้าแสดงเป็นหมุด "ทางเข้า" แยกต่างหาก
// ---------------------------------------------------------------------------
export const LANDMARK_BUTTONS: readonly { key: SeatLandmark; th: string; en: string }[] = [
  { key: 'restroom', th: 'ห้องน้ำ', en: 'Restrooms' },
  { key: 'food', th: 'อาหาร', en: 'Food' },
  { key: 'drinks', th: 'เครื่องดื่ม', en: 'Drinks' },
  { key: 'photo', th: 'จุดถ่ายรูป', en: 'Photo spot' },
  { key: 'stage', th: 'เวที', en: 'Stage' },
  { key: 'registration', th: 'ลงทะเบียน', en: 'Registration' },
  { key: 'parking', th: 'ที่จอดรถ', en: 'Parking' },
  { key: 'exit', th: 'ทางออก', en: 'Exit' },
]
