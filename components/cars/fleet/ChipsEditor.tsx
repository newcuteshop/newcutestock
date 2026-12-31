'use client'
// รายการคำสั้นๆ (จุดเด่นของรถ): แตะคำที่แนะนำ หรือพิมพ์เอง ; แตะกากบาท = เอาออก
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'

export default function ChipsEditor({ value, onChange, suggestions = [], max = 20, placeholder, label, disabled }: {
  value: string[]; onChange(next: string[]): void; suggestions?: readonly string[]; max?: number; placeholder?: string; label: string; disabled?: boolean
}) {
  const [text, setText] = useState('')
  const full = value.length >= max
  // จุลภาคคือตัวคั่นตอนบันทึก → พิมพ์หลายคำคั่นด้วยจุลภาคได้
  function add(raw: string) {
    const next = Array.from(new Set([...value, ...raw.split(',').map(x => x.trim()).filter(Boolean)])).slice(0, max)
    if (next.length > value.length) onChange(next)
    setText('')
  }
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map(v => (
            <li key={v} className="inline-flex min-w-0 max-w-full items-center rounded-lg border border-brand-300 bg-brand-50 pl-3 text-sm font-medium text-gray-900">
              <span className="min-w-0 break-words py-1">{v}</span>
              <button type="button" disabled={disabled} onClick={() => onChange(value.filter(x => x !== v))} aria-label={`เอา ${v} ออก`} className="flex h-11 w-11 shrink-0 items-center justify-center text-gray-600"><X {...ICON_SM} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input className="input min-w-0 flex-1" value={text} maxLength={60} disabled={disabled || full} placeholder={full ? `ใส่ได้ไม่เกิน ${max} คำ` : placeholder} aria-label={label}
          onChange={e => setText(e.target.value)} onBlur={() => { if (text.trim()) add(text) }} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); add(text) } }} />
        <button type="button" className="btn-secondary shrink-0" disabled={disabled || full || !text.trim()} onClick={() => add(text)}><Plus {...ICON_SM} />เพิ่ม</button>
      </div>
      {!full && suggestions.some(s => !value.includes(s)) && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="คำแนะนำ">
          {suggestions.filter(s => !value.includes(s)).map(s => <button key={s} type="button" className="chip-toggle" disabled={disabled} onClick={() => add(s)}>+ {s}</button>)}
        </div>
      )}
    </div>
  )
}
