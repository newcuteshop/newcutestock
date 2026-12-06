'use client'
// ปุ่ม − ตัวเลข + (แตะได้ 44px) สำหรับจำนวนผู้ใหญ่/เด็กที่หน้างาน — พิมพ์ตัวเลขเองได้ด้วย
import { useId } from 'react'
import { Minus, Plus } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'

export default function Stepper({
  label, value, min = 0, max = 99, onChange, disabled = false,
}: {
  label: string
  value: number
  min?: number
  max?: number
  onChange: (v: number) => void
  disabled?: boolean
}) {
  const id = useId()
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)))
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="field-label">{label}</label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn-secondary h-11 w-11 shrink-0 px-0"
          onClick={() => onChange(clamp(value - 1))}
          disabled={disabled || value <= min}
          aria-label={`ลด${label}`}
        >
          <Minus {...ICON_SM} />
        </button>
        <input
          id={id}
          className="input w-16 min-w-0 text-center text-lg font-semibold"
          inputMode="numeric"
          value={String(value)}
          disabled={disabled}
          onChange={e => {
            const n = Number(e.target.value.replace(/\D+/g, ''))
            onChange(clamp(Number.isFinite(n) ? n : min))
          }}
        />
        <button
          type="button"
          className="btn-secondary h-11 w-11 shrink-0 px-0"
          onClick={() => onChange(clamp(value + 1))}
          disabled={disabled || value >= max}
          aria-label={`เพิ่ม${label}`}
        >
          <Plus {...ICON_SM} />
        </button>
      </div>
    </div>
  )
}
