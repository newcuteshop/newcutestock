'use client'
// วันเวลาและสถานที่รับ-คืนรถ
// สถานที่ที่ไม่ใช่จุดของร้าน (เช่น บ้านหรือห้องพักของลูกค้า) เห็นหลังใส่เบอร์ 4 ตัวท้าย
import { useState } from 'react'
import { CalendarClock, MapPin } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { carWhen } from '@/lib/cars'
import type { MyCar } from '@/lib/carsLink'
import { placeName } from '@/lib/carsPlace'
import { PlaceButtons } from '@/components/cars/place/PlaceText'
import { Fact, Section } from './parts'
import PinStep from './PinStep'
import type { MyCarApi } from './useMyCar'

const NO_PLACE = 'ยังไม่กำหนดสถานที่ สอบถามร้านได้'

export default function TripCard({ rent: r, late, api }: { rent: MyCar; late: boolean; api: Pick<MyCarApi, 'checkPin'> }) {
  const [ask, setAsk] = useState(false)
  const before = r.status === 'hold' || r.status === 'booked', done = r.status === 'done'
  // go = ยังต้องไปที่จุดนี้อยู่ : รับรถไปแล้ว ปุ่มนำทางของที่รับพาไปผิดที่ได้
  const row = (label: string, when: string, place: string, go: boolean, note?: string) => (
    <Fact label={label}>
      <p className="text-lg font-semibold">{carWhen(when)} น.</p>
      {place.trim() ? (
        <>
          <p>{placeName(place)}</p>
          {go && /https?:\/\//i.test(place) && <div className="mt-2 flex flex-wrap gap-2"><PlaceButtons place={place} pinOnly /></div>}
        </>
      ) : go && !r.place_hidden && <p>{NO_PLACE}</p>}
      {note && <p className="mt-1 text-gray-700">{note}</p>}
    </Fact>
  )
  return (
    <Section icon={CalendarClock} title={`รับและคืนรถ (เช่า ${r.days} วัน)`}>
      <dl className="divide-y divide-gray-100">
        {row(before ? 'รับรถ' : 'รับรถแล้วเมื่อ', (!before && r.out_at) || r.start_at, r.pickup_place, before, before ? 'วันรับรถ นำบัตรประชาชนและใบขับขี่ตัวจริงมาด้วย' : undefined)}
        {row(done ? 'คืนรถแล้วเมื่อ' : 'คืนรถภายใน', (done && r.in_at) || r.end_at, r.return_place, !done, done || late ? undefined : 'ถ้าจะใช้รถต่อ แจ้งร้านก่อนถึงเวลาคืน')}
      </dl>
      {r.place_hidden && (ask
        ? <PinStep locked={r.pin === 'locked'} onCheck={api.checkPin} />
        : <button type="button" className="btn-secondary w-full" onClick={() => setAsk(true)}><MapPin {...ICON_SM} />ดูสถานที่รับและคืนรถ</button>)}
    </Section>
  )
}
