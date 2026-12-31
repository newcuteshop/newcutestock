// ตัวเลขที่รถแต่ละคันเก็บของตัวเอง (เติมจากค่าร้านตอนเพิ่มรถ) : แก้ค่าร้านแล้วรถไม่เปลี่ยนตามเอง
import { baht } from '@/lib/format'
import type { Car, CarSettings } from '@/lib/cars'

type OwnKey = 'deposit' | 'km_per_day' | 'over_km_fee' | 'late_fee_hour' | 'deductible'
export const OWN: readonly [OwnKey, string][] = [
  ['deposit', 'เงินประกัน'], ['km_per_day', 'กม.ต่อวัน'], ['over_km_fee', 'ค่ากิโลเมตรเกิน'], ['late_fee_hour', 'ค่าคืนช้า'], ['deductible', 'ค่าเสียหายส่วนแรก'],
]
export interface CarFollow { car: Car; patch: Partial<Record<OwnKey, number | null>>; text: string }

const say = (k: OwnKey, v: number | null) => (k === 'km_per_day' ? (v ? v.toLocaleString('en-US') : 'ไม่จำกัด') : baht(v ?? 0))
/** หลังบันทึกค่าร้าน: รถที่ค่าเดิมเท่ากับค่าเดิมของร้าน = น่าจะตั้งใจใช้ค่าร้าน */
export function sameAsShop(cars: readonly Car[], was: Pick<CarSettings, OwnKey>, now: Pick<CarSettings, OwnKey>): CarFollow[] {
  const keys = OWN.filter(([k]) => (was[k] ?? null) !== (now[k] ?? null))
  return cars.filter(c => c.status !== 'off').flatMap(car => {
    const hit = keys.filter(([k]) => (car[k] ?? null) === (was[k] ?? null))
    return hit.length === 0 ? [] : [{ car, patch: Object.fromEntries(hit.map(([k]) => [k, now[k] ?? null])), text: hit.map(([k, name]) => `${name} ${say(k, was[k] ?? null)} เป็น ${say(k, now[k] ?? null)}`).join(', ') }]
  })
}
