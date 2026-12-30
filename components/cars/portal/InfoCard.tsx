'use client'
// การ์ดข้อมูลผู้เช่าในหน้าหลัก: ให้กรอก / ส่งแล้ว / ร้านมีแล้ว ให้ตรวจ
import { ClipboardPen, Contact } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { carWhen } from '@/lib/cars'
import type { MyCar } from '@/lib/carsLink'
import { Section } from './parts'
import { infoStage } from './portalModel'

export default function InfoCard({ rent: r, onOpen }: { rent: MyCar; onOpen(): void }) {
  const stage = infoStage(r), wait = r.contract.state === 'wait'
  if (stage === 'none' || !r.info) return null
  if (stage === 'fill') {
    const again = r.info.miss.length <= 3 // กรอกไปบางส่วนแล้ว หรือร้านกรอกให้บางช่อง
    return (
      <Section id="info" icon={Contact} title="กรอกข้อมูลผู้เช่า">
        <p className="text-base text-gray-700">{again ? 'ยังขาดข้อมูลบางช่องที่ต้องใช้ทำสัญญาเช่า' : `ร้านใช้ทำสัญญาเช่า เตรียมบัตรประชาชน${r.info.lic ? 'และใบขับขี่' : ''}ไว้ใกล้ตัว ใช้เวลาราว 3 นาที`}</p>
        <button type="button" className="btn-primary min-h-[52px] w-full text-base" onClick={onOpen}><ClipboardPen {...ICON_SM} />{again ? 'กรอกส่วนที่ขาด' : 'กรอกข้อมูล'}</button>
      </Section>
    )
  }
  return (
    <Section id="info" icon={Contact} title="ข้อมูลผู้เช่า">
      <p className="text-base text-gray-700" role={stage === 'sent' ? 'status' : undefined}>
        {stage === 'sent' && r.info.at ? `ส่งให้ร้านแล้วเมื่อ ${carWhen(r.info.at)} น.${wait ? '' : ' ร้านจะตรวจ แล้วส่งสัญญามาให้อ่านและเซ็นในหน้านี้'}` : 'ร้านมีข้อมูลของคุณแล้ว ตรวจว่ายังถูกต้อง โดยเฉพาะที่อยู่และใบขับขี่'}
      </p>
      <button type="button" className="btn-secondary w-full" onClick={onOpen}><ClipboardPen {...ICON_SM} />ดูหรือแก้ข้อมูล</button>
    </Section>
  )
}
