// ===== ร้านผังงานแต่ง: ตัวโหลดก้อนผัง 3 มิติของหน้าแขก + ตัวอ่าน/เขียนธงกันดับซ้ำ (ไฟล์เล็ก — อยู่ในก้อนแรกของหน้าแขกได้) =====
// 08/12/2569 หน้าแขกเหลือแต่ผัง 3 มิติ (บอสสั่ง) → GuestApp เริ่มโหลดก้อนผัง 3 มิติทันทีที่หน้ามีผัง (prefetchGuestMap3d)
//   ขนานกับก้อนแผนที่ (MapBlock) ; ผังในหน้า (GuestMap3d) ใช้ตัวโหลดตัวเดียวกัน → ก้อนเดียว โหลดครั้งเดียว
// - โหลดไม่ได้ = ลองใหม่เอง 1 ครั้งหลัง 700ms (เน็ตหลุดชั่วครู่ในแอป LINE) ; ยังไม่ได้ = โยน error (ผังในหน้าสลับเป็น 2 มิติเงียบๆ)
//   ผลที่สำเร็จจำไว้ (เรียกซ้ำไม่โหลดซ้ำ) ; ที่พังไม่จำ
// - หลังร้านยังใช้ตัวโหลดของ Map3dButton เอง (ไม่แตะ)
import { chooseGuestMap, GUARD_KEY } from '@/lib/seatingMap3dGuard'

type ViewerModule = typeof import('./Map3dViewer')

let loaded: Promise<ViewerModule> | null = null

export function loadMap3dViewer(): Promise<ViewerModule> {
  if (loaded) return loaded
  const p = import('./Map3dViewer').catch(() => new Promise<void>(res => setTimeout(res, 700)).then(() => import('./Map3dViewer')))
  loaded = p
  p.catch(() => { if (loaded === p) loaded = null })
  return p
}

/** เบราว์เซอร์รองรับ CSS 3D ไหม (ไม่รองรับ = ผัง 2 มิติ) */
export function css3d(): boolean {
  try {
    return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('transform-style', 'preserve-3d')
  } catch {
    return false
  }
}

/** ธงกันดับซ้ำใน localStorage (อ่านไม่ได้ เช่น โหมดส่วนตัว/เบราว์เซอร์บล็อก = null) */
export function readGuard(): string | null {
  try { return window.localStorage.getItem(GUARD_KEY) } catch { return null }
}

/** เขียนธง (null = ลบ) — เขียนไม่ได้ = ข้าม (ตัวกันดับซ้ำทำงานไม่ได้บนเครื่องนั้น แต่ผังยังใช้ได้) */
export function writeGuard(v: string | null): void {
  try {
    if (v === null) window.localStorage.removeItem(GUARD_KEY)
    else window.localStorage.setItem(GUARD_KEY, v)
  } catch { /* ไม่มีที่เก็บ */ }
}

/** หน้าแขกที่มีผัง: เริ่มโหลดก้อนผัง 3 มิติทันที (เฉพาะเครื่องที่จะได้ผัง 3 มิติ — อ่านธงอย่างเดียว ไม่เขียน) */
export function prefetchGuestMap3d(): void {
  try {
    if (chooseGuestMap({ css3d: css3d(), raw: readGuard(), now: Date.now() }).mode !== '3d') return
    loadMap3dViewer().catch(() => { /* ผังในหน้าลองโหลดเองอีกครั้ง แล้วสลับเป็น 2 มิติถ้ายังไม่ได้ */ })
  } catch { /* ไม่เป็นไร — ผังในหน้าโหลดเอง */ }
}
