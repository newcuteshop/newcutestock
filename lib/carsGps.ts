// ===== ร้านเช่ารถ: GPS ที่ตัวรถ (คนละเรื่องกับตำแหน่งมือถือที่ลูกค้าแชร์จากลิงก์) =====
import type { Car } from '@/lib/cars'

/** ลิงก์ดู GPS ที่ร้านวาง → ลิงก์ที่เปิดได้ ; null = ใช้ไม่ได้ ; ไม่รับลิงก์ที่มีชื่อผู้ใช้หรือรหัสผ่านอยู่ในตัว */
export function gpsUrl(text: string): string | null {
  const t = text.trim()
  if (!t || /\s/.test(t) || t.length > 1000) return null
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[^/:]+:\d/.test(t) ? t : `https://${t}`)
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password || !/[.:]/.test(u.hostname)) return null
    return u.href.length > 1000 ? null : u.href
  } catch { return null }
}

export const isByd = (car: Pick<Car, 'brand' | 'model'>): boolean => /\bbyd\b/i.test(`${car.brand} ${car.model}`)
export type Device = 'ios' | 'android' | 'pc'
/** iPad บอกตัวเองว่าเป็น Mac แต่มีจอสัมผัส */
export const deviceOf = (n: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): Device =>
  /iPhone|iPad|iPod/.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1) ? 'ios' : /Android/.test(n.userAgent) ? 'android' : 'pc'
/** หน้าแอป BYD ในร้านค้าแอปของเครื่อง (มีแอปอยู่แล้ว = ปุ่มในหน้านั้นคือ "เปิด") ; BYD ไม่ได้บอกลิงก์เปิดแอปตรงๆ */
export const BYD_APP: Readonly<Record<'ios' | 'android', string>> = {
  ios: 'https://apps.apple.com/th/app/byd/id1492400299',
  android: 'https://play.google.com/store/apps/details?id=com.byd.bydautolink',
}
