'use client'
// สัญญาที่เซ็นแล้ว: อ่านซ้ำ ดูผู้เซ็น และบันทึกเป็นรูป (ตัววาดเอกสารโหลดเมื่อกดเท่านั้น)
import { useState } from 'react'
import dynamic from 'next/dynamic'
import { ImageDown, Loader2 } from 'lucide-react'
import ContractText from '@/components/cars/docs/ContractText'
import { SignatureView } from '@/components/cars/kit/Signature'
import { ICON_SM } from '@/components/theme/icons'
import { carWhen } from '@/lib/cars'
import { Message } from './parts'
import type { SignedDoc } from './portalModel'

const SaveContract = dynamic(() => import('./SaveContract'), { ssr: false, loading: () => <p role="status" className="flex items-center gap-2 text-base text-gray-700"><Loader2 {...ICON_SM} className="animate-spin" />กำลังเตรียมเอกสาร</p> })

export default function SignedContract({ doc, fresh, save }: { doc: SignedDoc; fresh: boolean; save: boolean }) {
  const [saving, setSaving] = useState(save)
  const { snap, signs: s, old } = doc, names = s?.names, at = carWhen(doc.at), label = old ? 'บันทึกฉบับเดิมเป็นรูป' : 'บันทึกเป็นรูป'
  const people = ([['ผู้เช่า', names?.customer || snap.customer.name, s?.customer], ['ผู้ให้เช่า', names?.shop || snap.shop.name, s?.shop], ['พยาน', names?.witness1, s?.witness1], ['พยาน', names?.witness2, s?.witness2]] as const).filter(([, name, ink]) => name && ink)
  return (
    <>
      {old ? <Message tone="warn">นี่คือฉบับเดิม เซ็นเมื่อ {at} น. หลังจากนั้นร้านแก้ไขใบเช่าแล้ว</Message>
        : fresh ? <Message tone="ok">เซ็นสัญญาเรียบร้อย ร้านได้รับแล้ว บันทึกเป็นรูปเก็บไว้ได้เลย</Message>
          : <p className="text-base text-gray-900">เซ็นแล้วเมื่อ {at} น.</p>}
      {saving
        ? <section className="card space-y-4 p-4 sm:p-5" aria-label={label}><SaveContract doc={doc} /></section>
        : <button type="button" className="btn-primary min-h-[52px] w-full text-base" onClick={() => setSaving(true)}><ImageDown {...ICON_SM} />{label}</button>}
      <section className="card space-y-5 p-4 sm:p-5" aria-label="ข้อความในสัญญา">
        <ContractText snap={snap} />
        <div className="grid gap-4 border-t border-gray-200 pt-4 sm:grid-cols-2">
          {people.map(([role, name, ink], i) => (
            <div key={i} className="min-w-0 text-center text-base text-gray-900">
              <SignatureView path={ink} className="mx-auto h-20 max-w-full" />
              <p className="break-words font-semibold">{name}</p>
              <p className="text-gray-600">{role}</p>
            </div>
          ))}
        </div>
        <p className="text-base text-gray-700">เซ็นเมื่อ {at} น.</p>
      </section>
    </>
  )
}
