'use client'
// ข้อความส่ง LINE ลูกค้า: เลือกแบบ แก้ได้ แล้วคัดลอกไปวางเอง
import { useId, useState } from 'react'
import { Check, Copy, MessageCircle } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import type { Car, CarSettings, Rental } from '@/lib/cars'
import { copyText } from '@/components/rental/booking/rpc'
import CarDialog from '@/components/cars/kit/CarDialog'
import { LINE_KIND_LABEL, lineKinds, lineText } from './lineText'

export default function LineDialog({ rental, car, settings, onClose }: { rental: Rental; car: Car | undefined; settings: CarSettings; onClose(): void }) {
  const id = useId()
  const kinds = lineKinds(rental)
  const [kind, setKind] = useState(kinds[0])
  const [text, setText] = useState(() => lineText(kinds[0], rental, car, settings))
  const [copied, setCopied] = useState<boolean | null>(null)
  return (
    <CarDialog title="ข้อความส่ง LINE" subtitle={`${rental.code} · ${rental.name}`} icon={<MessageCircle {...ICON_SM} />} onClose={onClose}
      footer={
        <>
          <p className="min-h-[1rem] text-xs text-gray-600" aria-live="polite">{copied === true ? 'คัดลอกแล้ว ไปวางในแชทของลูกค้าได้เลย' : copied === false ? 'คัดลอกให้ไม่ได้ กดค้างที่ข้อความแล้วเลือกคัดลอกเอง' : ''}</p>
          <button type="button" className="btn-primary w-full" onClick={() => void copyText(text).then(setCopied)}>{copied ? <Check {...ICON_SM} /> : <Copy {...ICON_SM} />}{copied ? 'คัดลอกแล้ว' : 'คัดลอกข้อความ'}</button>
        </>
      }>
      {kinds.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="แบบข้อความ">
          {kinds.map(k => <button key={k} type="button" className="chip-toggle" aria-pressed={k === kind} onClick={() => { setKind(k); setText(lineText(k, rental, car, settings)); setCopied(null) }}>{LINE_KIND_LABEL[k]}</button>)}
        </div>
      )}
      <div>
        <label htmlFor={id} className="field-label">ข้อความ (แก้ก่อนคัดลอกได้)</label>
        <textarea id={id} className="input" rows={14} spellCheck={false} value={text} onChange={e => { setText(e.target.value); setCopied(null) }} />
      </div>
    </CarDialog>
  )
}
