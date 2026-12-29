// รูปตัวอย่างตามรุ่นรถ: ใช้เฉพาะคันที่ร้านยังไม่ได้ใส่รูปจริง (ใส่รูปที่หน้าแก้ไขรถแล้ว รูปจริงขึ้นแทนทันที)
// เพิ่มรุ่นใหม่: วางไฟล์ 4:3 กับไฟล์แชร์ 1200x630 ใน public/cars/models แล้วเพิ่มแถวใน MODELS
// credit = ที่มาตามสัญญาอนุญาต (CC BY ต้องบอกชื่อเจ้าของภาพ) ห้ามเอาออกตราบใดที่ยังใช้รูปนั้น
import type { Car } from '@/lib/cars'

export interface ModelPhoto { src: string; share: string; credit: string }
export const MODEL_PHOTO_DIR = '/cars/models/'
const MODELS: readonly (ModelPhoto & { name: RegExp })[] = [
  {
    name: /^byd sealion 7(?!\d)/, src: `${MODEL_PHOTO_DIR}byd-sealion-7.jpg`, share: `${MODEL_PHOTO_DIR}byd-sealion-7-share.jpg`,
    credit: 'iMoD Official (CC BY 3.0), RuinDig/Yuki Uchida (CC BY 4.0), Agratsa ดัดแปลงฉากหลัง',
  },
]
type Named = Pick<Car, 'brand' | 'model'>
/** "BYD" + "Sea Lion7 Premium" → "byd sealion 7 premium" ; ยี่ห้อพิมพ์ซ้ำในช่องรุ่นได้ */
const nameOf = (c: Named) => {
  const s = (x: unknown) => String(x ?? '').toLowerCase().replace(/[\s\-_]+/g, ' ').trim()
  const brand = s(c.brand), model = s(c.model)
  return (model.startsWith(`${brand} `) ? model : `${brand} ${model}`).trim().replace(/\bsea ?lion ?/, 'sealion ')
}
export function modelPhoto(car: Named | null | undefined): ModelPhoto | null {
  if (!car) return null
  const name = nameOf(car)
  return MODELS.find(m => m.name.test(name)) ?? null
}
type Shown = Named & { photos: readonly string[] }
/** รูปหน้าปกของรถ: รูปจริงใบแรก → รูปตัวอย่างตามรุ่น → '' (ไอคอนรถ) */
export const coverPath = (car: Shown | null | undefined): string => car?.photos[0] || modelPhoto(car)?.src || ''
/** คันนี้กำลังใช้รูปตัวอย่าง = ข้อความที่ต้องแสดงคู่กับรูป ; ใช้รูปจริง/ไม่มีรูป = '' */
export function sampleNote(car: Shown | null | undefined): string {
  const m = car && !car.photos[0] ? modelPhoto(car) : null
  return m ? `ภาพตัวอย่างรุ่น ไม่ใช่รูปคันจริง · ภาพ: ${m.credit}` : ''
}
