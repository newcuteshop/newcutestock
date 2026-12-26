// ร้านเปิดใหม่ (ยังไม่มีรถ): 3 ขั้นแรก — พนักงานตั้งค่าร้าน/เพิ่มรถไม่ได้ จึงบอกให้ผู้จัดการทำแทนลิงก์
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'

export default function StartGuide({ manager, setup }: { manager: boolean; setup: boolean }) {
  const steps = [
    { title: 'ตั้งค่าร้าน', text: 'ชื่อร้าน ชื่อผู้ให้เช่า บัญชีรับเงิน และข้อสัญญา', href: '/cars/settings', label: 'ไปตั้งค่าร้าน', done: setup },
    { title: 'เพิ่มรถ', text: 'รูปรถ ทะเบียน ราคาเช่าต่อวัน และวันหมดอายุภาษี พ.ร.บ. ประกัน', href: '/cars/fleet/new', label: 'เพิ่มรถคันแรก', done: false },
    { title: 'รับจองแรก', text: 'เลือกรถ เลือกวัน ใส่ข้อมูลลูกค้า ทำได้หลังเพิ่มรถแล้ว', href: '', label: '', done: false },
  ]
  const next = steps.findIndex(s => !s.done)
  return (
    <section className="card" aria-labelledby="car-start-title">
      <div className="card-header"><h2 id="car-start-title" className="section-title">เริ่มใช้งานใน 3 ขั้น</h2></div>
      <ol className="divide-y divide-gray-200">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:px-5">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span className={s.done ? 'icon-bubble icon-bubble-ok shrink-0' : 'icon-bubble shrink-0 font-semibold'} aria-hidden="true">{s.done ? <Check {...ICON_SM} /> : i + 1}</span>
              <div className="min-w-0"><p className="font-semibold text-gray-900">{s.title}{s.done && <span className="ml-2 text-sm font-medium text-emerald-800">ทำแล้ว</span>}</p><p className="text-sm text-gray-600">{s.text}</p></div>
            </div>
            {s.href && manager && <Link href={s.href} className={i === next ? 'btn-primary shrink-0 px-5' : 'btn-secondary shrink-0 px-5'}>{s.done ? 'ดูการตั้งค่า' : s.label}<ArrowRight {...ICON_SM} /></Link>}
            {s.href && !manager && !s.done && <span className="chip shrink-0 self-start sm:self-center">ให้ผู้จัดการร้านทำ</span>}
          </li>
        ))}
      </ol>
    </section>
  )
}
