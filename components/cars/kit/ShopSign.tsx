'use client'
// ลายเซ็นฝั่งร้าน (สร้างลิงก์ให้ลูกค้า + เซ็นสัญญาที่ร้าน)
// มีชื่อและลายเซ็นที่บันทึกไว้ในตั้งค่า = ใส่ให้เลย ; ไม่มี หรือให้คนอื่นเซ็นครั้งนี้ = เซ็นสด (ผูกกับข้อความสัญญา ข้อความเปลี่ยน = เซ็นใหม่)
// ผู้จัดการติ๊กจำไว้ได้ : เก็บชื่อกับลายเซ็นคู่กันเสมอ ลายเซ็นของคนหนึ่งจึงไม่ไปอยู่ใต้ชื่ออีกคน
import { useState } from 'react'
import { PenLine, RotateCcw } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { SwitchRow } from '@/components/wedding/booking-form/fields'
import { isCompanyName, shopSign, type CarSettings, type Rental } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import SignaturePad, { SignatureView } from './Signature'
import { Field } from './ui'

export function useShopSign(r: Pick<Rental, 'send_by'>, s: CarSettings, key: string, manager: boolean) {
  const saved = shopSign(s)
  const [other, setOther] = useState(false)
  // จำไว้ถาวรต้องเป็นชื่อเจ้าของลายเซ็น : ไม่เติมชื่อพนักงานส่งรถให้ผู้จัดการที่เซ็นครั้งแรก
  const [name, setName] = useState(manager && !saved ? s.signer || (isCompanyName(s.lessor_name) ? '' : s.lessor_name) : r.send_by || s.signer)
  const [ink, setInk] = useState({ key: '', path: '' })
  const [keep, setKeep] = useState(!saved)
  const live = other || !saved
  const path = live ? (ink.key === key ? ink.path : '') : saved.ink
  return {
    saved: !!saved, live, name: live ? name.trim() : saved.name, ink: path, typed: name, keep, manager,
    drawn: live && !!path, // เซ็นสดบนข้อความชุดนี้แล้ว = ห้ามแก้ข้อความ
    setOther, setName, setKeep, setInk: (p: string) => setInk({ key, path: p }),
    /** จำไว้ใช้ทุกเอกสาร (ถ้าผู้จัดการติ๊กไว้) ; คืนข้อความผิดพลาด '' = ผ่าน */
    async remember(): Promise<string> {
      if (!manager || !live || !keep) return ''
      const res = await carRpc('car_save_settings', { p: { sign_name: name.trim(), sign_ink: path } })
      if (!res.ok) return `จำลายเซ็นไม่สำเร็จ ${res.error}`
      setKeep(false) // บันทึกสัญญาไม่ผ่านแล้วกดซ้ำ ไม่ต้องจำอีกรอบ
      return ''
    },
  }
}
export type ShopSignState = ReturnType<typeof useShopSign>

export default function ShopSign({ v, people, disabled, onTouch }: { v: ShopSignState; people: readonly string[]; disabled: boolean; onTouch(): void }) {
  if (!v.live) {
    return (
      <div className="space-y-3">
        <div className="panel space-y-2 p-3">
          <p className="text-sm text-gray-600">ใส่ลายเซ็นที่บันทึกไว้ให้แล้ว</p>
          <SignatureView path={v.ink} className="h-20 w-full rounded-lg border border-gray-200 bg-white" />
          <p className="break-words text-center font-semibold text-gray-900">{v.name}</p>
        </div>
        <button type="button" className="btn-secondary w-full" disabled={disabled} onClick={() => { v.setOther(true); onTouch() }}><PenLine {...ICON_SM} />เซ็นใหม่ หรือให้คนอื่นเซ็นแทน</button>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <Field label="ชื่อผู้เซ็นฝั่งร้าน" required>{p => <input {...p} className="input" value={v.typed} maxLength={120} autoComplete="off" disabled={disabled} onChange={e => v.setName(e.target.value)} />}</Field>
      {people.length > 1 && <div className="flex flex-wrap gap-2" role="group" aria-label="เลือกชื่อผู้เซ็นฝั่งร้าน">{people.map(n => <button key={n} type="button" className="chip-toggle" aria-pressed={v.typed === n} disabled={disabled} onClick={() => v.setName(n)}>{n}</button>)}</div>}
      <SignaturePad label="ลายเซ็นผู้ให้เช่า" value={v.ink} disabled={disabled} onChange={path => { v.setInk(path); onTouch() }} />
      {v.manager && <SwitchRow checked={v.keep} onChange={v.setKeep} disabled={disabled} label={v.saved ? 'ใช้แทนลายเซ็นที่บันทึกไว้' : 'จำชื่อและลายเซ็นนี้ไว้ใช้ทุกเอกสาร'} sub="ครั้งหน้าไม่ต้องเซ็นอีก เอกสารที่พนักงานออกให้ลูกค้าจะมีลายเซ็นนี้ด้วย แก้ได้ที่ตั้งค่า แท็บร้าน" />}
      {v.saved && <button type="button" className="btn-ghost w-full" disabled={disabled} onClick={() => { v.setOther(false); onTouch() }}><RotateCcw {...ICON_SM} />กลับไปใช้ลายเซ็นที่บันทึกไว้</button>}
    </div>
  )
}
