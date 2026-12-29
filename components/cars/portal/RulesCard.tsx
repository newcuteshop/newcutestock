// เรื่องที่ต้องรู้ระหว่างใช้รถ (ตัวเลขของใบเช่านี้เท่านั้น)
import { ClipboardList } from 'lucide-react'
import type { MyCar } from '@/lib/carsLink'
import { Fact, Section } from './parts'
import { ruleRows } from './portalModel'

export default function RulesCard({ rent }: { rent: MyCar }) {
  return (
    <Section icon={ClipboardList} title="เรื่องที่ต้องรู้ระหว่างใช้รถ">
      <dl className="divide-y divide-gray-100">
        {ruleRows(rent).map(x => <Fact key={x.label} label={x.label}>{x.lines.map((l, i) => <p key={l} className={i === 0 && x.lines.length > 1 ? 'font-semibold' : undefined}>{l}</p>)}</Fact>)}
      </dl>
    </Section>
  )
}
