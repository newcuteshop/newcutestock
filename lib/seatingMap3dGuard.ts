// ===== ร้านผังงานแต่ง: เลือกผังของหน้าแขก (3 มิติในหน้า / สำรอง 2 มิติ) + กันหน้าเว็บดับซ้ำ — ฟังก์ชันล้วน ไม่มี import ตอนรัน =====
// บอสสั่ง 08/12/2569 "ผังของแขกให้โชว์เป็น 3D เท่านั้นครับ ไม่ต้องมีปุ่มกดเปลี่ยนรูปแบบ" → ผัง 3 มิติเป็นผังเดียวของแขก
//   ใช้ 3 มิติไม่ได้ = สลับไปผัง 2 มิติเองเงียบๆ (ไม่ใช่ปุ่มให้แขกเลือก) — ตัวเลือกอยู่ที่นี่ ตัวต่อเบราว์เซอร์อยู่ใน components/seating/guest/GuestMap3d.tsx
// - เบราว์เซอร์ไม่รองรับ CSS 3D (transform-style: preserve-3d) → 2 มิติ
// - กันดับซ้ำ (iPhone หน่วยความจำไม่พอ → แอป LINE/Safari ปิดหน้าเว็บแล้วโหลดใหม่เอง): ตั้งธง "try:<เวลา>" ใน localStorage ก่อนสร้างฉาก/ต่อ DOM 3 มิติ
//   ล้างธงหลังวาดเฟรมแรกได้ GUARD_CLEAR_MS (หรือออกจากหน้า/ปิดผังตามปกติ) ; เปิดหน้าใหม่แล้วเจอธง try ที่ตั้งไม่ถึง GUARD_RECENT_MS
//   = ครั้งก่อนหน้าเว็บน่าจะดับระหว่างสร้างผัง → ใช้ 2 มิติบนเครื่องนี้ GUARD_BLOCK_MS (ธง "off:<เวลา>") แล้วค่อยลอง 3 มิติใหม่
//   ธงเก่าเกินกำหนด / อ่านไม่ออก / เวลาอยู่ในอนาคต (ตั้งนาฬิกาเครื่องใหม่) = ล้างทิ้ง ใช้ 3 มิติตามปกติ
// - tools/seat-tests/map3d-inline.test.mjs โหลดไฟล์นี้ตรงด้วย Node (ห้าม import ตอนรัน)

export const GUARD_KEY = 'seat-m3d-guard'
/**
 * 09/12/2569 หน้าต่างเลือกโต๊ะของหลังร้าน (แท็บแขก) ใช้ตัวเลือก/ตัวกันดับซ้ำชุดเดียวกัน แต่ธงแยกช่อง (ไม่ปนกับหน้าแขกบนเครื่องเดียวกัน)
 *   — ตัวต่อเบราว์เซอร์อยู่ใน components/seating/guests/TablePick3d.tsx ; ใช้ไม่ได้ = รายการโต๊ะแบบเดิม
 */
export const PICK_GUARD_KEY = 'seat-m3d-guard-pick'
/** ธง try ที่อายุไม่ถึงเท่านี้ตอนเปิดหน้า = ครั้งก่อนดับระหว่างสร้างผัง (คนเปิดใหม่หลังดับภายในไม่กี่วินาที–นาที) */
export const GUARD_RECENT_MS = 10 * 60 * 1000
/** ดับแล้วใช้ 2 มิติบนเครื่องนั้นนานเท่านี้ */
export const GUARD_BLOCK_MS = 24 * 60 * 60 * 1000
/** วาดเฟรมแรกแล้วรอเท่านี้ก่อนล้างธง (ช่วงที่หน่วยความจำพุ่งสุดคือตอนเบราว์เซอร์สร้างชั้นภาพของฉากครั้งแรก) */
export const GUARD_CLEAR_MS = 4000
/** นาฬิกาเครื่องคลาดได้เท่านี้ก่อนถือว่าธงมาจากอนาคต (อ่านไม่ได้) */
const SKEW_MS = 60 * 1000

export interface GuardFlag { kind: 'try' | 'off'; t: number }
export type GuestMapReason = 'ok' | 'no-css3d' | 'crashed' | 'cooldown'
/** write: ค่าที่ต้องเขียนลง localStorage — undefined = ไม่ต้องแตะ, null = ลบ, ข้อความ = ตั้งค่านี้ */
export interface GuestMapChoice { mode: '3d' | '2d'; reason: GuestMapReason; write: string | null | undefined }

export const tryFlag = (now: number): string => 'try:' + Math.round(now)
export const offFlag = (now: number): string => 'off:' + Math.round(now)

/** อ่านธง ("try:<ms>" / "off:<ms>") — ผิดรูปแบบ = null */
export function parseGuard(raw: string | null | undefined): GuardFlag | null {
  if (typeof raw !== 'string') return null
  const m = /^(try|off):(\d{1,16})$/.exec(raw.trim())
  if (!m) return null
  const t = Number(m[2])
  return Number.isFinite(t) && t > 0 ? { kind: m[1] as 'try' | 'off', t } : null
}

/**
 * เลือกผังของหน้าแขกตอนเปิดหน้า: css3d = เบราว์เซอร์รองรับ CSS 3D ; raw = ค่าธงใน localStorage (อ่านไม่ได้ = null) ; now = Date.now()
 * ลำดับ: ธง off ยังไม่หมดเวลา → 2 มิติ · ธง try ที่เพิ่งตั้ง → ดับมาแล้ว: 2 มิติ + ตั้งธง off · ไม่รองรับ CSS 3D → 2 มิติ · นอกนั้น 3 มิติ
 */
export function chooseGuestMap(o: { css3d: boolean; raw: string | null | undefined; now: number }): GuestMapChoice {
  const now = o.now
  const f = parseGuard(o.raw)
  const hasRaw = o.raw !== null && o.raw !== undefined
  if (f && f.t <= now + SKEW_MS) {
    const age = Math.max(0, now - f.t)
    if (f.kind === 'off' && age < GUARD_BLOCK_MS) return { mode: '2d', reason: 'cooldown', write: undefined }
    if (f.kind === 'try' && age < GUARD_RECENT_MS) return { mode: '2d', reason: 'crashed', write: offFlag(now) }
  }
  // ไม่มีธง / ธงหมดเวลา / อ่านไม่ออก → ล้างของเก่าทิ้ง
  const write = hasRaw ? null : undefined
  if (!o.css3d) return { mode: '2d', reason: 'no-css3d', write }
  return { mode: '3d', reason: 'ok', write }
}
