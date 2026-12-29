'use client'
// อ่านสัญญาจนจบ แล้วเซ็นชื่อ (ช่องเซ็นเปิดหลังกด "อ่านจบแล้ว" ท้ายข้อความเท่านั้น)
import { useEffect, useRef, useState } from 'react'
import { BookOpen, Check, ChevronUp, Loader2, PenLine } from 'lucide-react'
import ContractText from '@/components/cars/docs/ContractText'
import SignaturePad from '@/components/cars/kit/Signature'
import { Field } from '@/components/cars/kit/ui'
import { ICON_SM } from '@/components/theme/icons'
import type { ContractSnap } from '@/lib/carsContract'
import { Message } from './parts'
import { signerOf, type SignDraft } from './portalModel'

export default function SignForm({ snap, rentName, draft: d, busy, msg, onChange, onSubmit }: {
  snap: ContractSnap; rentName: string; draft: SignDraft; busy: boolean; msg: { tone: 'warn' | 'err'; text: string } | null; onChange(p: Partial<SignDraft>): void; onSubmit(): void
}) {
  const [open, setOpen] = useState(false) // เปิดอ่านซ้ำหลังอ่านจบแล้ว
  const signAt = useRef<HTMLElement>(null)
  const jump = useRef(false)
  const who = signerOf(snap, rentName), name = d.name ?? who.name
  useEffect(() => {
    if (!d.read || !jump.current) return
    jump.current = false
    signAt.current?.scrollIntoView({ block: 'start' })
    signAt.current?.focus({ preventScroll: true })
  }, [d.read, open])

  function finish() {
    jump.current = true
    setOpen(false)
    // ชื่อที่เติมให้ต้องอยู่ในชุดที่ส่งด้วย
    onChange({ read: true, name })
  }

  return (
    <>
      {msg && !d.read && <Message tone={msg.tone}>{msg.text}</Message>}
      {d.read && !open ? (
        <button type="button" className="btn-secondary min-h-[52px] w-full" disabled={busy} onClick={() => setOpen(true)}><BookOpen {...ICON_SM} />อ่านสัญญาอีกครั้ง</button>
      ) : (
        <section className="card space-y-5 p-4 sm:p-5" aria-label="ข้อความในสัญญา">
          <ContractText snap={snap} />
          <button type="button" className="btn-primary min-h-[52px] w-full text-base" onClick={finish}>{d.read ? <ChevronUp {...ICON_SM} /> : <Check {...ICON_SM} />}{d.read ? 'ปิดข้อความ กลับไปเซ็นชื่อ' : 'อ่านจบแล้ว ไปเซ็นชื่อ'}</button>
        </section>
      )}
      {d.read && (
        <section ref={signAt} tabIndex={-1} className="card scroll-mt-20 space-y-4 p-4 outline-none sm:p-5" aria-label="เซ็นชื่อ">
          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-base text-gray-900">
            <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-brand-600" checked={d.agree} disabled={busy} onChange={e => onChange({ agree: e.target.checked })} />
            <span className="min-w-0">อ่านแล้วและยอมรับข้อตกลงทั้งฉบับ ให้การเซ็นบนหน้านี้เป็นลายเซ็นของผู้เช่า</span>
          </label>
          <Field label="ชื่อผู้เซ็น" hint={who.company ? 'ใส่ชื่อคนที่เซ็นแทนบริษัท' : undefined}>{p => <input {...p} className="input md:text-base" value={name} maxLength={120} autoComplete="off" disabled={busy} onChange={e => onChange({ name: e.target.value })} />}</Field>
          <SignaturePad label="ลายเซ็นผู้เช่า" value={d.ink} disabled={busy} onChange={ink => onChange({ ink })} />
          <p className="text-sm text-gray-600">เมื่อกดส่ง ระบบจะเก็บเวลา หมายเลข IP และชนิดอุปกรณ์ที่ใช้ ไว้เป็นหลักฐานการเซ็น</p>
          {msg && <Message tone={msg.tone}>{msg.text}</Message>}
          <button type="button" className="btn-primary min-h-[52px] w-full text-base" disabled={busy} onClick={onSubmit}>{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <PenLine {...ICON_SM} />}{busy ? 'กำลังส่งสัญญา' : 'ส่งสัญญาที่เซ็นแล้ว'}</button>
        </section>
      )}
    </>
  )
}
