'use client'
// การ์ดสัญญาในหน้าหลัก: รอเซ็น / ร้านกำลังเตรียม / เซ็นแล้ว + ฉบับที่เซ็นไว้เดิม (ร้านแก้ใบเช่าหลังเซ็น) เปิดได้เสมอ
import { BookOpen, FileSignature, FileText, ImageDown } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { carWhen } from '@/lib/cars'
import type { MyCar } from '@/lib/carsLink'
import { Section } from './parts'
import { canSign, holdOver, infoStage, waiting, type ContractPage } from './portalModel'

export default function ContractCard({ rent: r, now, onOpen }: { rent: MyCar; now: number; onOpen(p: ContractPage): void }) {
  const open = (prev: boolean, read: string, save: string) => (
    <div className="grid gap-2 sm:grid-cols-2">
      <button type="button" className="btn-secondary w-full" onClick={() => onOpen({ prev, save: false })}><BookOpen {...ICON_SM} />{read}</button>
      <button type="button" className="btn-secondary w-full" onClick={() => onOpen({ prev, save: true })}><ImageDown {...ICON_SM} />{save}</button>
    </div>
  )
  const old = r.prev && (
    <div className="space-y-3 border-t border-gray-200 pt-4">
      <div>
        <h3 className="text-base font-semibold text-gray-900">สัญญาฉบับที่เซ็นไว้เดิม</h3>
        <p className="text-base text-gray-700">เซ็นเมื่อ {carWhen(r.prev.at)} น.</p>
      </div>
      {open(true, 'อ่านฉบับเดิม', 'บันทึกฉบับเดิมเป็นรูป')}
    </div>
  )
  if (canSign(r, now)) {
    return (
      <Section icon={FileSignature} title="สัญญาเช่ารถ รอคุณเซ็น">
        <p className="text-base text-gray-700">{old ? 'ร้านแก้ไขใบเช่าแล้ว อ่านฉบับใหม่ให้ครบ แล้วเซ็นชื่ออีกครั้ง' : 'อ่านให้ครบ แล้วเซ็นชื่อบนหน้าจอนี้ได้เลย'}</p>
        <button type="button" className="btn-primary min-h-[52px] w-full text-base" onClick={() => onOpen({ prev: false, save: false })}><FileSignature {...ICON_SM} />อ่านและเซ็นสัญญา</button>
        {old}
      </Section>
    )
  }
  if (r.contract.state === 'signed') {
    return (
      <Section icon={FileText} title="สัญญาเช่ารถ">
        <p className="text-base text-gray-900">เซ็นแล้วเมื่อ {carWhen(r.contract.at)} น.</p>
        {open(false, 'อ่านสัญญา', 'บันทึกเป็นรูป')}
      </Section>
    )
  }
  if (r.status === 'done') return old && <Section icon={FileText} title="สัญญาเช่ารถ">{old}</Section>
  return (
    <Section icon={FileText} title="สัญญาเช่ารถ">
      <p className="text-base text-gray-700">
        {waiting(r) || holdOver(r, now) ? 'เลยเวลาเก็บคิวรถแล้ว ติดต่อร้านก่อนเซ็นสัญญา' : old ? 'ร้านแก้ไขใบเช่าแล้ว และจะส่งสัญญาฉบับใหม่ให้คุณเซ็น' + (infoStage(r) === 'fill' ? ' กรอกข้อมูลผู้เช่าที่ขาดไว้ก่อนได้เลย' : '') : infoStage(r) === 'fill' ? 'กรอกข้อมูลผู้เช่าก่อน แล้วร้านจะส่งสัญญามาให้อ่านและเซ็นที่นี่' : 'ร้านกำลังเตรียมสัญญา จะส่งมาให้อ่านและเซ็นที่นี่'}
      </p>
      {old}
    </Section>
  )
}
