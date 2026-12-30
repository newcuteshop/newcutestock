// ตัวอย่างใต้ช่องกติกาเช่า: คิดด้วยสูตรจริงของระบบ (lib/cars.ts) จากค่าที่กำลังพิมพ์ — ตัวเลขที่เห็นตรงกับที่จะเก็บลูกค้าจริง
import { carWhen, dayPriceFor, returnCharges, settleDeposit, type Car, type CarRate, type CarSettings } from '@/lib/cars'
import { addDaysToKey, baht, formatThaiDate } from '@/lib/format'
import type { NumKey } from './settingsForm'

/** ราคาของรถคันแรกที่ตั้งราคาแล้ว ; ยังไม่มีรถ = ราคาสมมุติ */
export function sampleRates(cars: readonly Pick<Car, 'rates' | 'status'>[]): readonly CarRate[] {
  return cars.find(c => c.status !== 'off' && dayPriceFor(c.rates, 1) > 0)?.rates ?? [{ min: 1, price: 1500 }]
}

export function ruleExample(k: NumKey, s: CarSettings, rates: readonly CarRate[], today: string): string {
  const due = Date.parse(`${today}T10:00:00+07:00`), iso = (h: number) => new Date(due + h * 3600_000).toISOString(), when = (h: number) => carWhen(iso(h), true)
  const price = dayPriceFor(rates, 3), trip = { end_at: iso(0), days: 3, day_price: price, late_fee_hour: s.late_fee_hour, km_per_day: s.km_per_day, over_km_fee: s.over_km_fee, out_info: { odo: 0, energy: 90 } }
  const late = (h: number) => {
    const c = returnCharges(trip, { at: iso(h) }, s).find(x => x.key === 'late')
    return `เช่น คืนช้า ${h} ชม. ${c ? `คิด ${c.name.replace('คืนรถช้า ', '')} เป็นเงิน ${baht(c.amount)}` : 'ไม่คิดเงิน'}`
  }
  switch (k) {
    case 'grace_hours': return s.grace_hours > 0 ? `เช่น นัดคืน ${when(0)} คืนไม่เกิน ${when(s.grace_hours)} ไม่คิดเงิน` : 'คืนช้าเมื่อไร เริ่มคิดเงินทันที'
    case 'late_fee_hour': return late(Math.floor(s.grace_hours) + 2)
    case 'late_day_after': return late(s.late_day_after + 1)
    case 'buffer_hours': return s.buffer_hours > 0 ? `เช่น รถคืน ${when(0)} คันเดิมควรนัดรับรอบถัดไปตั้งแต่ ${when(s.buffer_hours)}` : 'รับรอบถัดไปต่อได้ทันทีโดยไม่เตือน'
    case 'hold_hours': return `เช่น ล็อกคิว ${when(0)} ถ้าไม่มีเงินเข้าถึง ${when(s.hold_hours)} คนอื่นจองคิวนี้ได้`
    case 'booking_money': return `เช่น เช่า 3 วัน ${baht(price * 3)} จ่ายตอนจอง ${baht(Math.min(s.booking_money, price * 3))} เหลือจ่ายวันรับรถ ${baht(Math.max(0, price * 3 - s.booking_money))}`
    case 'deposit': {
      const x = settleDeposit(1200, s.deposit)
      return `เช่น ถ้าต้องหัก ${baht(1200)} ${x.more > 0 ? `เงินประกันไม่พอ ต้องเก็บเพิ่ม ${baht(x.more)}` : `ลูกค้าได้คืน ${baht(x.back)}`}`
    }
    case 'deposit_return_days': return `เช่น คืนรถ ${formatThaiDate(today)} ต้องคืนเงินเข้าบัตรภายใน ${formatThaiDate(addDaysToKey(today, s.deposit_return_days))}`
    case 'km_per_day': return s.km_per_day ? `เช่น เช่า 3 วัน ขับได้ ${(s.km_per_day * 3).toLocaleString('en-US')} กม.` : 'ไม่จำกัดระยะทาง ไม่คิดค่ากิโลเมตร'
    case 'over_km_fee': {
      if (!s.km_per_day) return 'ไม่ได้ใช้ เพราะตั้งเป็นไม่จำกัดระยะทาง'
      const c = returnCharges(trip, { at: iso(0), odo: s.km_per_day * 3 + 100 }, s).find(x => x.key === 'km')
      return `เช่น ขับเกิน 100 กม. คิด ${baht(c?.amount ?? 0)}`
    }
    case 'energy_min': return s.energy_min > 0 ? `เช่น ส่งรถ 100% คืนมา ${s.energy_min}% ไม่คิดเงิน` : `รถไฟฟ้าใช้ข้อตกลง "${s.energy_rule}"`
    case 'energy_fee': {
      const c = returnCharges(trip, { at: iso(0), energy: 70 }, s).find(x => x.key === 'energy')
      return c ? `เช่น รถน้ำมันส่ง 90% คืนมา 70% คิด ${baht(c.amount)}` : 'ระบบไม่คิดให้ พนักงานใส่ยอดตามใบเสร็จเอง'
    }
    case 'clean_fee': return `เช่น ค่าซักพิเศษ ${baht(s.clean_fee + 300)} เก็บลูกค้าได้ ${baht(s.clean_fee)}`
    case 'smoke_fee': return `เช่น ค่าอบกำจัดกลิ่น ${baht(s.smoke_fee + 500)} เก็บลูกค้าได้ ${baht(s.smoke_fee)}`
    case 'scratch_fee': return s.scratch_fee > 0 ? `เช่น พบรอยใหม่ 3 รอย คิด ${baht(s.scratch_fee * 3)}` : 'ไม่คิดตามจำนวนรอย ใส่ค่าซ่อมจริงเองตอนรับคืน'
    case 'deductible': return `เช่น ลูกค้าเป็นฝ่ายผิด ค่าซ่อม ${baht(s.deductible + 20_000)} ลูกค้าจ่าย ${baht(s.deductible)} ที่เหลือประกันจ่าย`
    case 'min_photos': return ''
  }
}
