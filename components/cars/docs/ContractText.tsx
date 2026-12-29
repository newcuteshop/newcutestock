// ข้อความในสัญญาแบบอ่านบนมือถือ (เซ็นที่ร้าน: ContractSign · ลูกค้าเปิดจากลิงก์: components/cars/portal)
import clsx from 'clsx'
import { baht } from '@/lib/format'
import { bahtText } from './carDocKit'
import { snapMoney, snapParts, type DocSnap } from './contractData'

/** ข้อความเดียวกับฉบับกระดาษ จัดให้อ่านบนมือถือ */
export default function ContractText({ snap }: { snap: DocSnap }) {
  return (
    <div className="space-y-5 break-words text-base leading-relaxed text-gray-900">
      <p>สัญญานี้ทำขึ้นระหว่างผู้ให้เช่า (เรียกว่า ร้าน) กับผู้เช่า ตกลงเช่ารถตามรายละเอียดและข้อตกลงต่อไปนี้</p>
      {snapParts(snap).map(p => (
        <section key={p.title}>
          <h3 className="mb-1 font-semibold text-brand-800">{p.title}</h3>
          {p.rows.map((x, i) => <p key={i}><span className="text-gray-600">{x.label}</span> {x.value}</p>)}
        </section>
      ))}
      <section>
        <h3 className="mb-1 font-semibold text-brand-800">ค่าเช่า เงินประกัน และค่าปรับ</h3>
        {snapMoney(snap).map((l, i) => (
          <div key={i} className="border-b border-gray-100 py-1.5">
            <p className={clsx('flex justify-between gap-3', l.strong && 'font-semibold')}><span className="min-w-0">{l.name}</span><span className="shrink-0 tabular-nums">{baht(l.amount)}</span></p>
            <p className="text-sm text-gray-600">{bahtText(l.amount)}</p>
          </div>
        ))}
      </section>
      <section className="space-y-3">
        <h3 className="font-semibold text-brand-800">ข้อตกลงการเช่า</h3>
        {snap.clauses.map((c, i) => <div key={i}><p className="font-semibold">ข้อ {i + 1} {c.title}</p><p className="whitespace-pre-line">{c.body}</p></div>)}
      </section>
      <p>เอกสารแนบท้าย: ใบตรวจสภาพรถตอนส่งมอบและตอนรับคืน เลขที่ {snap.code} พร้อมรูปถ่าย เป็นส่วนหนึ่งของสัญญานี้</p>
    </div>
  )
}
