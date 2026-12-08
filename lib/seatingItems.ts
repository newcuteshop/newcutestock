// ===== ร้านผังงานแต่ง: แคตตาล็อกของที่วางในผัง (42 ชนิดตามรายการ §4.10 — สเปกเขียน 45 แต่รายการจริงมี 42) + โต๊ะสำเร็จรูป + ปุ่ม "อยู่ตรงไหน" ของแขก =====
// 08/12/2569 บอส: "ใส่วัตถุทุกอย่างที่เกี่ยวกับที่ดิน อาคาร ร้านอาหาร เกี่ยวกับงานแต่งเพิ่มมาให้ครบๆ" → +50 ชนิด ต่อท้าย (รวม 92)
// รายการชนิด SEAT_ITEM_TYPES ต้องตรงกับอาร์เรย์ในฐานข้อมูล public.seat_item_types() ทุกตัว ลำดับเดียวกัน
//   (42 ชนิดแรก = supabase-fix-12-seating.sql ; ทั้ง 92 ชนิด = supabase-fix-16-seating-more-items.sql — db-test 92 + seat-test core เทียบ)
//   ชนิดที่ค่าเริ่มต้นไม่แสดงให้แขก (pub: false) = public.seat_item_hidden_types() ลำดับตามรายการนี้
// ไอคอน (glyph) = เส้นเรียบง่ายวาดใหม่ทั้งหมดในกรอบ 24×24 (ใช้เส้นหนา 1.75 ปลายมน) — ไม่ลอกภาพจากที่ไหน
// ไฟล์นี้ไม่มี import ตอนรัน (ใช้แค่ import type) — Node โหลดตรงในชุดทดสอบได้
import type { LayoutItem, SeatItemType, SeatLandmark, SeatTableRole, SeatTableShape } from './seating'

export type ItemCategory = 'tables' | 'ceremony' | 'av' | 'food' | 'desk' | 'facility' | 'structure' | 'outdoor' | 'other'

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

/** ชนิดของทั้งหมด: 42 ชนิดตามลำดับในสเปก §4.10 + 50 ชนิดใหม่ (08/12/2569) ต่อท้าย — ห้ามสลับลำดับ (ฐานข้อมูลเทียบทั้งรายการ) */
export const SEAT_ITEM_TYPES: readonly SeatItemType[] = [
  'table',
  'stage', 'aisle', 'arch', 'dance-floor', 'backdrop', 'photo-booth', 'monk-seats', 'water-pouring',
  'led-screen', 'speaker', 'dj',
  'buffet', 'food-station', 'bar', 'dessert', 'refill', 'dish-return', 'cake',
  'registration', 'gift', 'souvenir', 'guestbook', 'sign',
  'entrance', 'exit', 'emergency-exit', 'restroom', 'parking', 'kitchen', 'cashier', 'smoking', 'playground',
  'building', 'wall', 'pillar', 'door', 'tree', 'plant', 'water',
  'zone', 'label',
  // 08/12/2569 — ที่ดินและสวน
  'road', 'garden-path', 'lawn', 'flower-bed', 'fence', 'gate', 'fountain', 'bench', 'umbrella', 'tent', 'pavilion', 'bridge',
  'lamp-post', 'string-lights', 'palm',
  // อาคาร
  'window', 'stairs', 'ramp', 'elevator', 'canopy', 'partition', 'room', 'storeroom',
  // ร้านอาหาร/งานบริการ
  'counter', 'hand-sink', 'fridge', 'water-station', 'ice-bucket', 'trash', 'staff-point', 'grill', 'service-station', 'high-chair', 'coffee',
  // งานแต่ง
  'money-gate', 'altar', 'elders-seat', 'bride-room', 'prewedding', 'podium', 'band', 'champagne', 'wedding-car', 'bouquet-toss',
  // บริการแขก
  'first-aid', 'nursing-room', 'charging', 'security', 'generator', 'cooling-fan',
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
  // 08/12/2569 — ที่ดินและสวน
  road: 'M8 3L5 21M16 3l3 18M12 4v3M12 10v3M12 16v3',
  'garden-path': 'M6 18a2 1.3 0 1 0 4 0a2 1.3 0 1 0-4 0M12 12a2 1.3 0 1 0 4 0a2 1.3 0 1 0-4 0M8 6a2 1.3 0 1 0 4 0a2 1.3 0 1 0-4 0',
  lawn: 'M3 20h18M5 20l1-5M8 20l-1-4M10.5 20l1-6M13.5 20l-1-4M16 20l1-5M19 20l-1-4',
  'flower-bed': 'M4 15h16l-1.5 5h-13zM8 15v-3M12 15V9M16 15v-3M8 10.5a1.5 1.5 0 1 0 0 .01M12 7.5a1.5 1.5 0 1 0 0 .01M16 10.5a1.5 1.5 0 1 0 0 .01',
  fence: 'M5 21V7l1.5-2L8 7v14M11 21V7l1.5-2L14 7v14M17 21V7l1.5-2L20 7v14M3 10h18M3 16h18',
  gate: 'M4 21V4M20 21V4M4 8h16M8 8v13M12 8v13M16 8v13',
  fountain: 'M5 17h14l-1 4H6zM12 17V9M12 9c-2-3-5-3-6 0M12 9c2-3 5-3 6 0M12 9V5',
  bench: 'M4 10h16v3H4zM6 13v5M18 13v5M4 7h16',
  umbrella: 'M3 11a9 7 0 0 1 18 0zM12 11v8a2 2 0 0 0 4 0M12 4V3',
  tent: 'M3 20L12 4l9 16zM12 4v16M9 20l3-5 3 5',
  pavilion: 'M2 9l10-5 10 5zM5 9v11M19 9v11M3 20h18M9.5 9v4M14.5 9v4',
  bridge: 'M3 16c4-6 14-6 18 0M3 16v4M21 16v4M3 12h18M7 12v2.5M12 12v1.5M17 12v2.5',
  'lamp-post': 'M12 21V8M9 21h6M8 8h8l-1.5-4h-5zM12 3v1',
  'string-lights': 'M3 6c5 5 13 5 18 0M7 9.5v2M12 10.5v2M17 9.5v2M7 13a1 1 0 1 0 0 .01M12 14a1 1 0 1 0 0 .01M17 13a1 1 0 1 0 0 .01',
  palm: 'M12 21c0-5 1-9 3-12M15 9c-2-3-6-3-8-1M15 9c1-3 4-4 7-3M15 9c3 0 5 2 5 5M15 9c-3 1-5 3-5 6',
  // อาคาร
  window: 'M4 4h16v16H4zM12 4v16M4 12h16',
  stairs: 'M3 20h4v-4h4v-4h4V8h5M3 20h18',
  ramp: 'M3 19h18L3 10zM6 16h3',
  elevator: 'M5 3h14v18H5zM12 3v18M7 10l1.5-2 1.5 2M14 14l1.5 2 1.5-2',
  canopy: 'M3 9l9-5 9 5M3 9h18M5 9v11M19 9v11',
  partition: 'M4 5h4v14H4zM10 5h4v14h-4zM16 5h4v14h-4zM3 21h18',
  room: 'M3 4h18v16H3zM13 20v-6h5v6',
  storeroom: 'M4 9l8-5 8 5v11H4zM8 20v-6h8v6M8 17h8',
  // ร้านอาหาร/งานบริการ
  counter: 'M3 9h18v3H3zM5 12v8h14v-8M9 16h6',
  'hand-sink': 'M4 12h16a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6zM12 12V6a2 2 0 0 1 4 0M10 21h4',
  fridge: 'M6 3h12v18H6zM6 10h12M9 6v2M9 13v3',
  'water-station': 'M8 3h8v3l-1 2H9L8 6zM7 8h10v13H7zM12 12c-1.5 2-2 3-2 4a2 2 0 0 0 4 0c0-1-.5-2-2-4z',
  'ice-bucket': 'M5 8h14l-2 13H7zM4 8h16M9 12h2v2H9zM13 14h2v2h-2z',
  trash: 'M5 7h14M10 7V4h4v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  'staff-point': 'M12 3.5a3 3 0 1 0 0 6a3 3 0 1 0 0-6M5 21a7 7 0 0 1 14 0M10 13l2 3 2-3',
  grill: 'M4 11h16a8 6 0 0 1-16 0zM7 16l-2 5M17 16l2 5M8 8c0-1.5 1-2 1-3.5M12 8c0-1.5 1-2 1-3.5M16 8c0-1.5 1-2 1-3.5',
  'service-station': 'M4 14h16v6H4zM6 14a6 6 0 0 1 12 0M12 8V6M10 6h4',
  'high-chair': 'M8 3h8v7H8zM6 10h12M8 10l-2 11M16 10l2 11M7 16h10',
  coffee: 'M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 11h2a2 2 0 0 1 0 4h-2M8 6c0-1 1-1.5 1-3M12 6c0-1 1-1.5 1-3M4 21h14',
  // งานแต่ง
  'money-gate': 'M4 21V8M10 21V8M14 21V8M20 21V8M3 8h8M13 8h8M7 5v3M17 5v3M5 5h4M15 5h4',
  altar: 'M3 21h18M5 21v-6h14v6M7 15v-4h10v4M9 11V7h6v4M12 7V4',
  'elders-seat': 'M4 14h16v3H4zM6 17v4M18 17v4M6 14V9a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5',
  'bride-room': 'M6 21V8l6-5 6 5v13zM12 9a2 2 0 1 0 0 4a2 2 0 1 0 0-4M9 21l3-7 3 7',
  prewedding: 'M4 5h16v12H4zM8 21l4-4 4 4M8 13l3-3 2 2 1.5-1.5L17 13',
  podium: 'M7 10h10l-1 11H8zM5 7h14v3H5zM12 7V4M10 4h4',
  band: 'M9 18V5l10-2v13M9 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M19 16a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M9 9l10-2',
  champagne: 'M6 3h4l-.5 5a1.5 1.5 0 0 1-3 0zM8 9.5v6M6 15.5h4M14 3h4l-.5 5a1.5 1.5 0 0 1-3 0zM16 9.5v6M14 15.5h4M4 20h16',
  'wedding-car': 'M3 15h18v4H3zM5 15l2-5h10l2 5M7 19v2M17 19v2M12 6.5c-1-1.5-3-1-3 .5 0 1.5 3 3 3 3s3-1.5 3-3c0-1.5-2-2-3-.5',
  'bouquet-toss': 'M12 13l-3 8M12 13l3 8M12 13a3 3 0 1 0 0-6a3 3 0 1 0 0 6M8 8a2 2 0 1 0 0-.01M16 8a2 2 0 1 0 0-.01M5 4l2 1M19 4l-2 1',
  // บริการแขก
  'first-aid': 'M4 6h16v14H4zM9 6V4h6v2M12 10v6M9 13h6',
  'nursing-room': 'M10 3h4v3h-4zM9 6h6l1 3v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9zM9 12h6',
  charging: 'M7 3h10v18H7zM11 6h2M13 9l-3 5h4l-3 5',
  security: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  generator: 'M3 8h18v11H3zM6 19v2M18 19v2M13 10l-3 4.5h4L11 18M6 5h4',
  'cooling-fan': 'M12 12a1.5 1.5 0 1 0 0 .01M12 10.5c0-3 1-6 3-6s2 3-1.5 5M13.5 12c3 0 6 1 6 3s-3 2-5-1.5M12 13.5c0 3-1 6-3 6s-2-3 1.5-5M10.5 12c-3 0-6-1-6-3s3-2 5 1.5',
} as const

/** แคตตาล็อกทั้ง 92 ชนิด (ชื่อไทย/อังกฤษ หมวด ขนาดเริ่มต้น แสดงให้แขกไหม จุดหมายตา ไอคอน) */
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
  // 08/12/2569: มี "รั้ว" แยกแล้ว → ชื่อนี้เหลือ "ผนัง/กำแพง" (ชนิดเดิม ข้อมูลเดิมไม่เปลี่ยน)
  wall: def('wall', 'ผนัง/กำแพง', 'Wall', 'structure', 4, 0.2, G.wall, { named: false }),
  pillar: def('pillar', 'เสา', 'Pillar', 'structure', 0.5, 0.5, G.pillar, { named: false }),
  door: def('door', 'ประตู', 'Door', 'structure', 1, 0.2, G.door, { named: false }),
  // 08/12/2569: ต้นไม้/กระถาง/บ่อน้ำ ย้ายไปหมวด "ที่ดินและสวน" (แค่ที่อยู่ในแผงเลือกของ — หน้าตาเหมือนเดิม)
  tree: def('tree', 'ต้นไม้', 'Tree', 'outdoor', 1.4, 1.4, G.tree, { named: false }),
  plant: def('plant', 'กระถางต้นไม้', 'Plant', 'outdoor', 0.6, 0.6, G.plant, { named: false }),
  water: def('water', 'บ่อน้ำ/สระ', 'Pond', 'outdoor', 6, 3, G.water),
  zone: def('zone', 'โซน', 'Zone', 'other', 8, 6, G.zone),
  label: def('label', 'ข้อความ', 'Text label', 'other', 3, 0.8, G.label),
  // ----- 08/12/2569: ที่ดินและสวน -----
  road: def('road', 'ถนน/ทางรถ', 'Road', 'outdoor', 12, 4, G.road),
  'garden-path': def('garden-path', 'ทางเดินในสวน', 'Garden path', 'outdoor', 1.5, 8, G['garden-path']),
  lawn: def('lawn', 'สนามหญ้า', 'Lawn', 'outdoor', 10, 8, G.lawn),
  'flower-bed': def('flower-bed', 'แปลงดอกไม้', 'Flower bed', 'outdoor', 3, 1, G['flower-bed']),
  fence: def('fence', 'รั้ว', 'Fence', 'outdoor', 6, 0.15, G.fence, { named: false }),
  gate: def('gate', 'ประตูรั้ว', 'Gate', 'outdoor', 3, 0.3, G.gate),
  fountain: def('fountain', 'น้ำพุ', 'Fountain', 'outdoor', 2.5, 2.5, G.fountain),
  bench: def('bench', 'ม้านั่ง', 'Bench', 'outdoor', 1.5, 0.5, G.bench, { named: false }),
  umbrella: def('umbrella', 'ร่มสนาม', 'Garden umbrella', 'outdoor', 2.5, 2.5, G.umbrella, { named: false }),
  tent: def('tent', 'เต็นท์', 'Tent', 'outdoor', 6, 6, G.tent),
  pavilion: def('pavilion', 'ศาลา', 'Pavilion', 'outdoor', 4, 4, G.pavilion),
  bridge: def('bridge', 'สะพาน', 'Bridge', 'outdoor', 2, 6, G.bridge),
  'lamp-post': def('lamp-post', 'เสาไฟ', 'Lamp post', 'outdoor', 0.4, 0.4, G['lamp-post'], { named: false }),
  'string-lights': def('string-lights', 'ไฟประดับ', 'String lights', 'outdoor', 8, 0.2, G['string-lights'], { named: false }),
  palm: def('palm', 'ต้นปาล์ม/มะพร้าว', 'Palm tree', 'outdoor', 1.2, 1.2, G.palm, { named: false }),
  // ----- อาคาร -----
  window: def('window', 'หน้าต่าง', 'Window', 'structure', 1.5, 0.15, G.window, { named: false }),
  stairs: def('stairs', 'บันได', 'Stairs', 'structure', 1.5, 3, G.stairs),
  ramp: def('ramp', 'ทางลาด', 'Ramp', 'structure', 1.5, 4, G.ramp),
  elevator: def('elevator', 'ลิฟต์', 'Elevator', 'structure', 2, 2, G.elevator),
  canopy: def('canopy', 'กันสาด/หลังคา', 'Canopy', 'structure', 6, 3, G.canopy),
  partition: def('partition', 'ฉากกั้น', 'Partition', 'structure', 3, 0.1, G.partition, { named: false }),
  room: def('room', 'ห้อง', 'Room', 'structure', 4, 4, G.room),
  storeroom: def('storeroom', 'ห้องเก็บของ', 'Storeroom', 'structure', 3, 3, G.storeroom, { pub: false }),
  // ----- ร้านอาหาร/งานบริการ -----
  counter: def('counter', 'เคาน์เตอร์', 'Counter', 'food', 3, 0.7, G.counter),
  'hand-sink': def('hand-sink', 'อ่างล้างมือ', 'Hand-wash sink', 'facility', 1.2, 0.6, G['hand-sink']),
  fridge: def('fridge', 'ตู้แช่', 'Fridge', 'food', 1.2, 0.8, G.fridge, { pub: false }),
  'water-station': def('water-station', 'จุดน้ำดื่ม', 'Drinking water', 'food', 1.2, 0.6, G['water-station'], { landmark: 'drinks' }),
  'ice-bucket': def('ice-bucket', 'ถังน้ำแข็ง', 'Ice bucket', 'food', 0.6, 0.6, G['ice-bucket'], { pub: false, named: false }),
  trash: def('trash', 'ถังขยะ', 'Trash bin', 'facility', 0.5, 0.5, G.trash, { pub: false, named: false }),
  'staff-point': def('staff-point', 'จุดพนักงาน', 'Staff point', 'facility', 2, 1.5, G['staff-point'], { pub: false }),
  grill: def('grill', 'เตาปิ้งย่าง', 'Grill station', 'food', 2, 1, G.grill, { landmark: 'food' }),
  'service-station': def('service-station', 'สเตชั่นบริการ', 'Service station', 'food', 1.5, 0.7, G['service-station'], { pub: false }),
  'high-chair': def('high-chair', 'เก้าอี้เด็ก', 'High chair', 'facility', 0.5, 0.5, G['high-chair'], { named: false }),
  coffee: def('coffee', 'ซุ้มกาแฟ', 'Coffee station', 'food', 2, 0.9, G.coffee, { landmark: 'drinks' }),
  // ----- งานแต่ง -----
  'money-gate': def('money-gate', 'ประตูเงินประตูทอง', 'Silver & gold gates', 'ceremony', 4, 0.5, G['money-gate']),
  altar: def('altar', 'โต๊ะหมู่บูชา', 'Buddhist altar', 'ceremony', 1.6, 0.8, G.altar),
  'elders-seat': def('elders-seat', 'จุดไหว้ผู้ใหญ่', 'Elders\' blessing seats', 'ceremony', 3, 1.2, G['elders-seat']),
  'bride-room': def('bride-room', 'ห้องแต่งตัวเจ้าสาว', 'Bridal room', 'ceremony', 4, 4, G['bride-room'], { pub: false }),
  prewedding: def('prewedding', 'จุดแสดงรูปพรีเวดดิ้ง', 'Pre-wedding photos', 'ceremony', 3, 0.5, G.prewedding, { landmark: 'photo' }),
  podium: def('podium', 'โพเดียมพิธีกร', 'MC podium', 'av', 0.6, 0.5, G.podium),
  band: def('band', 'วงดนตรี', 'Live band', 'av', 5, 3, G.band),
  champagne: def('champagne', 'ทาวเวอร์แชมเปญ', 'Champagne tower', 'ceremony', 1.2, 1.2, G.champagne),
  'wedding-car': def('wedding-car', 'รถเจ้าบ่าว/รถแต่งงาน', 'Wedding car', 'ceremony', 4.8, 1.9, G['wedding-car']),
  'bouquet-toss': def('bouquet-toss', 'จุดโยนช่อดอกไม้', 'Bouquet toss', 'ceremony', 4, 4, G['bouquet-toss']),
  // ----- บริการแขก -----
  'first-aid': def('first-aid', 'ปฐมพยาบาล', 'First aid', 'facility', 2, 2, G['first-aid']),
  'nursing-room': def('nursing-room', 'ห้องให้นม', 'Nursing room', 'facility', 3, 3, G['nursing-room']),
  charging: def('charging', 'จุดชาร์จแบต', 'Phone charging', 'facility', 1, 0.6, G.charging),
  security: def('security', 'จุด รปภ.', 'Security', 'facility', 1.5, 1.5, G.security),
  generator: def('generator', 'เครื่องปั่นไฟ', 'Generator', 'facility', 2, 1.2, G.generator, { pub: false }),
  'cooling-fan': def('cooling-fan', 'พัดลมไอเย็น', 'Mist fan', 'facility', 0.6, 0.6, G['cooling-fan'], { pub: false, named: false }),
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
  structure: 'อาคารและโครงสร้าง',
  outdoor: 'ที่ดินและสวน',
  other: 'อื่นๆ',
}
const SECTION_ORDER: readonly ItemCategory[] = ['tables', 'ceremony', 'av', 'food', 'desk', 'facility', 'structure', 'outdoor', 'other']

// หมวดโต๊ะ = รายการเดียว ('table') — แผงวาดเป็นฟอร์มโต๊ะ (รูปแบบโต๊ะ + ที่นั่ง + การนั่ง) แทนปุ่มโต๊ะสำเร็จรูป 11 แบบเดิม (08/12/2569)
//   ประเภทโต๊ะ (บ่าวสาว/VIP/เด็ก/…) และเตาหมูกระทะ ตั้งในแผงรายละเอียดหลังวางโต๊ะ
export const PALETTE_SECTIONS: readonly PaletteSection[] = SECTION_ORDER.map(category => ({
  category,
  title: SECTION_TITLES[category],
  entries: SEAT_ITEM_TYPES.filter(t => ITEM_CATALOG[t].category === category).map(t => ({ key: t, label: ITEM_CATALOG[t].th, type: t })),
}))

// ---------------------------------------------------------------------------
// ค้นหาในแผงเพิ่มวัตถุ (08/12/2569) — พิมพ์ส่วนใดของชื่อไทย/อังกฤษ/ชื่อหมวด/คำเรียกอื่น ; หลายคำ = ต้องเจอทุกคำ
// ---------------------------------------------------------------------------
/** คำเรียกอื่นที่คนพิมพ์หา (ชื่อในแผงไม่มีคำนี้) */
export const ITEM_ALIASES: Partial<Record<SeatItemType, string>> = {
  table: 'โต๊ะจีน โต๊ะกลม โต๊ะยาว ที่นั่ง',
  arch: 'ซุ้ม ดอกไม้',
  aisle: 'พรมแดง ทางเดิน',
  restroom: 'สุขา ส้วม ห้องสุขา toilet wc',
  wall: 'กำแพง',
  tree: 'ต้นไม้ใหญ่',
  road: 'ทางรถ ถนน driveway',
  'garden-path': 'ทางเดิน สวน',
  lawn: 'หญ้า สนาม',
  'flower-bed': 'ดอกไม้ สวน',
  fence: 'รั้วไม้ รั้วเหล็ก',
  gate: 'ประตู รั้ว',
  fountain: 'น้ำ',
  umbrella: 'ร่ม',
  tent: 'เต้นท์ เตนท์ เต๊นท์',
  pavilion: 'ซุ้ม ศาลาไทย',
  'lamp-post': 'ไฟ โคมไฟ',
  'string-lights': 'ไฟ ไฟระย้า ไฟกระพริบ',
  palm: 'ต้นไม้ มะพร้าว',
  elevator: 'ลิฟท์',
  canopy: 'หลังคา ชายคา',
  partition: 'ฉาก กั้น',
  storeroom: 'โกดัง สโตร์',
  counter: 'เคาเตอร์',
  'hand-sink': 'อ่าง ล้างมือ',
  fridge: 'ตู้เย็น',
  'water-station': 'น้ำดื่ม น้ำเปล่า',
  'ice-bucket': 'น้ำแข็ง',
  trash: 'ขยะ',
  'staff-point': 'พนักงาน สตาฟ staff',
  grill: 'ปิ้ง ย่าง บาร์บีคิว bbq',
  'service-station': 'สเตชั่น สถานีบริการ',
  'high-chair': 'เก้าอี้ทารก',
  coffee: 'กาแฟ',
  'money-gate': 'กั้นประตู ขันหมาก',
  altar: 'พระ บูชา',
  'elders-seat': 'ผู้ใหญ่ ไหว้ รับไหว้',
  'bride-room': 'แต่งหน้า เจ้าสาว',
  prewedding: 'พรีเวดดิ้ง รูป',
  podium: 'พิธีกร mc',
  band: 'ดนตรี นักร้อง',
  champagne: 'แชมเปญ',
  'wedding-car': 'รถ เจ้าบ่าว',
  'bouquet-toss': 'ช่อดอกไม้ โยนช่อ แจกช่อ',
  'first-aid': 'พยาบาล ยา',
  'nursing-room': 'ให้นม แม่และเด็ก',
  charging: 'ชาร์จ แบตเตอรี่ ปลั๊ก',
  security: 'รปภ ยาม',
  generator: 'ปั่นไฟ ไฟฟ้า',
  'cooling-fan': 'พัดลม',
}

/** คำค้นที่ทำให้ฟอร์มโต๊ะแสดง (หมวดโต๊ะ) */
const TABLE_SEARCH = 'โต๊ะ table กลม เหลี่ยม ยาว round rect square ที่นั่ง seat ' + (ITEM_ALIASES.table ?? '')

function searchWords(q: string): string[] {
  return q.toLowerCase().replace(/[.,/()]+/g, ' ').split(/\s+/).filter(Boolean)
}

/**
 * หมวดในแผงเพิ่มวัตถุที่ตรงกับคำค้น — ว่าง = ทุกหมวด ; หมวดโต๊ะ (ฟอร์มโต๊ะ) แสดงเมื่อคำค้นเกี่ยวกับโต๊ะ
 * ไม่พบอะไร = []
 */
export function searchPalette(q: string): PaletteSection[] {
  const words = searchWords(q)
  if (words.length === 0) return PALETTE_SECTIONS.slice()
  const hit = (hay: string) => { const h = hay.toLowerCase(); return words.every(w => h.includes(w)) }
  const out: PaletteSection[] = []
  for (const s of PALETTE_SECTIONS) {
    if (s.category === 'tables') {
      if (hit(`${s.title} ${TABLE_SEARCH}`)) out.push(s)
      continue
    }
    const entries = s.entries.filter(e => {
      const d = ITEM_CATALOG[e.type]
      return hit(`${d.th} ${d.en} ${s.title} ${ITEM_ALIASES[e.type] ?? ''}`)
    })
    if (entries.length) out.push({ ...s, entries })
  }
  return out
}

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
