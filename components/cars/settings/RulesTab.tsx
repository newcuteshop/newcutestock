'use client'
// แท็บ "กติกาเช่า": เวลา เงิน ระยะทาง ค่าใช้จ่ายตอนคืนรถ — ทุกช่องมีตัวอย่างที่คิดจากค่าที่กำลังพิมพ์
import Link from 'next/link'
import { CalendarClock, Clock, FileText, Gauge, Wallet } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { carTitle, energyRule, type Car } from '@/lib/cars'
import { NumField, SectionCard, TextField, useSettings } from './parts'
import { ruleExample, sampleRates } from './ruleExamples'
import type { NumKey } from './settingsForm'

const LABEL: Readonly<Partial<Record<NumKey, [label: string, hint: string]>>> = {
  grace_hours: ['ผ่อนผันคืนช้า', 'คืนช้าไม่เกินนี้ไม่คิดเงิน (ครึ่งชั่วโมง = 0.5)'],
  late_fee_hour: ['ค่าคืนช้า ชั่วโมงละ', 'รวมทั้งหมดไม่เกินค่าเช่า 1 วัน'],
  late_day_after: ['ช้าเกินกี่ชั่วโมงคิดเป็น 1 วัน', 'พ้นเวลานี้คิดค่าเช่าเต็มวันแทนรายชั่วโมง'],
  buffer_hours: ['เวลาเตรียมรถก่อนคันถัดไป', 'นัดชิดกว่านี้ระบบเตือน แต่ยังจองได้'],
  hold_hours: ['ล็อกคิวรอมัดจำ', 'หมดเวลาแล้วคิวว่างเอง'],
  booking_money: ['เงินมัดจำจอง', 'ยอดตั้งต้นที่เก็บตอนจอง นับเป็นค่าเช่า'],
  deposit: ['เงินประกันรถ', 'รับวันส่งรถ คืนเมื่อรับรถคืน ไม่นับเป็นรายได้'],
  deposit_return_days: ['คืนเงินประกันที่รับผ่านบัตรเครดิตภายใน', 'กฎหมายให้ไม่เกิน 45 วัน · รับเป็นเงินสดหรือโอน ต้องคืนในวันที่รับรถคืน'],
  km_per_day: ['ระยะทางที่รวมในค่าเช่า', 'เฉลี่ยต่อวัน · ใส่ 0 = ไม่จำกัด'],
  over_km_fee: ['ค่ากิโลเมตรเกิน', 'คิดจากเลขไมล์ตอนส่งและตอนคืน'],
  energy_min: ['รถไฟฟ้า คืนแบตได้ตั้งแต่', 'เหลือเท่านี้ขึ้นไปไม่ต้องชาร์จและไม่คิดเงิน · ใส่ 0 = ใช้ข้อตกลงเดียวกับรถน้ำมัน'],
  energy_fee: ['แบต/น้ำมันขาด คิดต่อ 1%', 'เก็บได้ไม่เกินค่าไฟหรือค่าน้ำมันที่จ่ายจริง · ใส่ 0 = ไม่คิดอัตโนมัติ'],
  clean_fee: ['ค่าทำความสะอาด สูงสุด', 'เก็บตามใบเสร็จจริง แต่ไม่เกินยอดนี้'],
  smoke_fee: ['ค่ากำจัดกลิ่นบุหรี่ สูงสุด', 'เก็บตามใบเสร็จจริง แต่ไม่เกินยอดนี้'],
  scratch_fee: ['ค่าซ่อมรอยใหม่ รอยละ', 'ลูกค้าเซ็นตกลงก่อนรับรถ ตอนรับคืนระบบคิดให้ตามจำนวนรอย · ใส่ 0 = ไม่ใช้'],
  deductible: ['ค่าเสียหายส่วนแรก สูงสุด', 'ส่วนที่ลูกค้าจ่ายเองเมื่อเป็นฝ่ายผิด ต่อ 1 เหตุการณ์'],
}
const OWN: readonly [keyof Pick<Car, 'deposit' | 'km_per_day' | 'over_km_fee' | 'late_fee_hour' | 'deductible'>, string][] = [
  ['deposit', 'เงินประกัน'], ['km_per_day', 'กม.ต่อวัน'], ['over_km_fee', 'ค่ากิโลเมตรเกิน'], ['late_fee_hour', 'ค่าคืนช้า'], ['deductible', 'ค่าเสียหายส่วนแรก'],
]

export default function RulesTab() {
  const { live, boot } = useSettings()
  const rates = sampleRates(boot.cars)
  const fields = (...keys: NumKey[]) => (
    <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
      {keys.map(k => { const [label, hint] = LABEL[k] ?? [k, '']; return <NumField key={k} k={k} label={label} hint={hint} example={ruleExample(k, live, rates, boot.today)} /> })}
    </div>
  )
  const own = boot.cars.filter(c => c.status !== 'off').map(c => ({ car: c, diff: OWN.filter(([k]) => (c[k] ?? 0) !== (live[k] ?? 0)).map(([, name]) => name) })).filter(x => x.diff.length > 0)

  return (
    <div className="space-y-4 sm:space-y-6">
      {own.length > 0 && (
        <div className="alert-info">
          <Gauge {...ICON_SM} />
          <div className="min-w-0 space-y-1">
            <p>รถเหล่านี้ตั้งค่าของตัวเองไว้ แก้หน้านี้แล้วรถไม่เปลี่ยนตาม ต้องแก้ที่รถคันนั้น</p>
            <ul>{own.map(({ car, diff }) => <li key={car.id} className="break-words"><Link href={`/cars/fleet/${car.id}`} className="link inline-flex min-h-[44px] items-center">{carTitle(car)}</Link> ({diff.join(', ')})</li>)}</ul>
          </div>
        </div>
      )}
      <SectionCard icon={Clock} title="คืนรถช้า" note="1 วัน = 24 ชั่วโมงนับจากเวลารับรถ">{fields('grace_hours', 'late_fee_hour', 'late_day_after')}</SectionCard>
      <SectionCard icon={CalendarClock} title="คิวรถ">{fields('buffer_hours', 'hold_hours')}</SectionCard>
      <SectionCard icon={Wallet} title="มัดจำและเงินประกัน">{fields('booking_money', 'deposit', 'deposit_return_days')}</SectionCard>
      <SectionCard icon={Gauge} title="ระยะทางและค่าใช้จ่ายตอนคืนรถ">
        <DialogMessage tone="warn" text="ค่ากิโลเมตรเกิน ค่าทำความสะอาด ค่ากลิ่นบุหรี่ ค่าซ่อมรอยใหม่ และค่าเสียหายส่วนแรก ไม่มีอยู่ในแบบสัญญาของ สคบ. ควรถาม สคบ. (โทร 1166) หรือทนายก่อนเก็บจริง ถ้าไม่เก็บให้ใส่ 0 และเอาข้อความออกจากข้อสัญญาด้วย" />
        {fields('km_per_day', 'over_km_fee', 'energy_min', 'energy_fee', 'clean_fee', 'smoke_fee', 'scratch_fee', 'deductible')}
      </SectionCard>
      <SectionCard icon={FileText} title="ข้อความที่ใส่ในสัญญา">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField k="energy_rule" label="ข้อตกลงแบต/น้ำมัน" placeholder="รับเต็ม คืนเต็ม"
            hint={live.energy_min > 0 ? `ใช้กับรถที่เติมน้ำมัน ส่วนรถไฟฟ้าลูกค้าเห็นว่า "${energyRule(live, 'ev')}"` : 'ใช้กับรถทุกคัน แบบสัญญาของ สคบ. ให้รับเต็มและคืนเต็ม'} />
          <TextField k="area" label="พื้นที่ใช้รถ" placeholder="ทั่วราชอาณาจักรไทย" hint="ออกนอกพื้นที่นี้ลูกค้าต้องขอร้านก่อน" />
        </div>
      </SectionCard>
    </div>
  )
}
