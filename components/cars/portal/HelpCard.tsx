// เกิดเหตุหรือรถเสีย: ทำอะไรก่อนหลัง และเบอร์ที่กดโทรได้เลย
import { LifeBuoy, Phone } from 'lucide-react'
import { telHref } from '@/components/book/links'
import { ICON_SM } from '@/components/theme/icons'
import type { MyCar } from '@/lib/carsLink'
import { formatPhone } from '@/lib/rental'
import { Section } from './parts'

const STEPS = [
  'จอดในที่ปลอดภัย เปิดไฟฉุกเฉิน',
  'มีคนเจ็บ โทร 1669 ก่อน',
  'ถ่ายรูปรถทุกคัน ป้ายทะเบียน และจุดเกิดเหตุ',
  'โทรแจ้งประกันและร้าน',
  'อย่าเพิ่งตกลงว่าใครผิด หรือเซ็นเอกสารกับอีกฝ่าย จนกว่าเจ้าหน้าที่ประกันจะมาถึง',
]
const LINES = [['1669', 'เจ็บป่วยฉุกเฉิน'], ['191', 'ตำรวจ'], ['1193', 'ตำรวจทางหลวง'], ['1155', 'ตำรวจท่องเที่ยว']] as const

export default function HelpCard({ rent: r }: { rent: MyCar }) {
  const shop = telHref(r.shop.phone), { ins_company: company, ins_policy: policy, ins_class: level } = r.car
  return (
    <Section id="my-car-help" icon={LifeBuoy} title="เกิดอุบัติเหตุหรือรถเสีย">
      <ol className="list-decimal space-y-1.5 pl-6 text-base text-gray-900">{STEPS.map(s => <li key={s} className="pl-1">{s}</li>)}</ol>
      {shop && <a href={shop} className="btn-primary min-h-[52px] w-full"><Phone {...ICON_SM} />โทรหาร้าน {formatPhone(r.shop.phone)}</a>}
      <ul className="grid grid-cols-2 gap-2">
        {LINES.map(([no, who]) => (
          <li key={no}><a href={`tel:${no}`} className="btn-secondary h-full w-full flex-col gap-0 px-2"><span className="flex items-center gap-1.5 text-lg"><Phone {...ICON_SM} />{no}</span><span className="text-sm font-normal text-gray-700">{who}</span></a></li>
        ))}
      </ul>
      {(company.trim() || policy.trim()) && (
        <div className="border-t border-gray-100 pt-4 text-base text-gray-900">
          <p className="text-sm text-gray-600">ประกันของรถคันนี้</p>
          <p className="break-words font-semibold">{[company.trim(), level.trim() && `ชั้น ${level.trim().replace(/^ชั้น\s*/, '')}`].filter(Boolean).join(' ')}</p>
          {policy.trim() && <p className="break-all">เลขกรมธรรม์ {policy.trim()}</p>}
        </div>
      )}
    </Section>
  )
}
