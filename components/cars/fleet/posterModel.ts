// ===== รูปโฆษณา: ข้อความตั้งต้นจากข้อมูลรถ + ตั้งค่าร้าน (ฟังก์ชันล้วน ; ราคามาจากตารางราคาของรถเท่านั้น) =====
import { baht } from '@/lib/format'
import { num } from '@/lib/money'
import { formatPhone, phoneDigits } from '@/lib/rental'
import { CAR_FUEL_LABEL, CAR_GEAR_LABEL, carName, rateLabel, type Car, type CarSettings } from '@/lib/cars'
import { splitFeatures } from './fleetModel'

export const POSTER_SIZE = { post: { h: 1350, label: 'โพสต์ 1080 x 1350' }, story: { h: 1920, label: 'สตอรี่ 1080 x 1920' } } as const
export type PosterKind = keyof typeof POSTER_SIZE
export const MAX_RATES = 6
export const MAX_SHOTS = 4 // รูปใหญ่ 1 + รูปเล็ก 3
export const MAX_CHIPS = 6

export interface PosterText { headline: string; tagline: string; chips: string[]; rates: number[]; lead: string; contact: string; foot: string }

export function posterDefaults(car: Car, s: CarSettings): PosterText {
  const kind = car.fuel === 'ev' || car.fuel === 'hybrid' ? `ให้เช่ารถ${CAR_FUEL_LABEL[car.fuel]}` : 'ให้เช่ารถ'
  const n = phoneDigits(s.phone).length, phone = n === 9 || n === 10 ? formatPhone(s.phone) : s.phone.trim()
  return {
    headline: carName(car),
    tagline: `${kind} | ${car.seats} ที่นั่ง`,
    chips: (splitFeatures(car.features).length > 0 ? splitFeatures(car.features) : [CAR_GEAR_LABEL[car.gear], ...(car.km_per_day ? [] : ['ไม่จำกัดระยะทาง'])]).slice(0, 4),
    rates: car.rates.slice(0, 4).map((_, i) => i),
    lead: 'สนใจเช่า',
    contact: [s.line_id.trim() && `LINE ${s.line_id.trim()}`, phone && `โทร ${phone}`].filter(Boolean).join('  '),
    foot: '',
  }
}

export interface PosterRate { label: string; price: string; best: boolean }
/** ช่องราคาที่เลือกแสดง ; best = ราคาต่ำสุดของช่องที่แสดง (ราคาเท่ากันหมด/ช่องเดียว = ไม่เน้น) */
export function posterRates(car: Pick<Car, 'rates'>, picked: readonly number[]): PosterRate[] {
  const list = [...picked].filter(i => car.rates[i]).sort((a, b) => a - b)
  const low = Math.min(...list.map(i => num(car.rates[i].price)))
  const best = list.some(i => num(car.rates[i].price) !== low) ? list.filter(i => num(car.rates[i].price) === low).pop() : undefined
  return list.map(i => ({ label: rateLabel(car.rates, i), price: baht(car.rates[i].price), best: i === best }))
}

/** ข้อความสำหรับวางคู่กับรูปตอนโพสต์ */
export function posterCaption(t: PosterText, rates: readonly PosterRate[], shopName: string): string {
  return [
    t.headline, t.tagline, '',
    ...(rates.length > 0 ? [...rates.map(r => `${r.label} วันละ ${r.price}`), ''] : []),
    ...(t.chips.length > 0 ? [...t.chips.map(c => `- ${c}`), ''] : []),
    `${t.lead} ${t.contact}`.trim(), shopName,
  ].join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
