'use client'
// ชื่อคู่บ่าวสาว 2 ช่อง มี "&" คั่นตายตัว (แบบเดียวกับฟอร์มร้าน b.oncloud)
// วาง "ปลา & ต้น" ลงช่องแรก → แยกให้ 2 ช่องเอง (ช่องที่ 2 มีชื่ออยู่แล้วไม่ทับ)
import { useId } from 'react'

export default function CoupleNamesField({
  name1, name2, onChange, label = 'ชื่อบ่าวสาว *', hint, error, disabled = false, maxLength = 80, placeholders = ['เช่น ปลา', 'เช่น ต้น'],
  idBase,
}: {
  name1: string
  name2: string
  onChange: (name1: string, name2: string) => void
  label?: string
  hint?: string
  error?: string | null
  disabled?: boolean
  maxLength?: number
  placeholders?: [string, string]
  idBase?: string
}) {
  const auto = useId()
  const id = idBase ?? `couple-${auto.replace(/[^A-Za-z0-9_-]/g, '')}`
  const errId = `${id}-err`
  const noAmp = (s: string) => s.replace(/&/g, '')
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}</label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          className="input min-w-0 flex-1 font-semibold"
          value={name1}
          maxLength={maxLength}
          autoComplete="off"
          placeholder={placeholders[0]}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errId : undefined}
          onChange={e => {
            const v = e.target.value
            if (v.includes('&')) {
              const i = v.indexOf('&')
              const a = v.slice(0, i).trim()
              const b = noAmp(v.slice(i + 1)).trim()
              onChange(a, name2 || b)
            } else {
              onChange(v, name2)
            }
          }}
        />
        <span className="shrink-0 text-lg font-bold text-gray-500" aria-hidden="true">&amp;</span>
        <input
          id={`${id}-2`}
          className="input min-w-0 flex-1 font-semibold"
          value={name2}
          maxLength={maxLength}
          autoComplete="off"
          placeholder={placeholders[1]}
          disabled={disabled}
          aria-label={`${label.replace(/\s*\*$/, '')} คนที่ 2`}
          aria-invalid={error ? true : undefined}
          onChange={e => onChange(name1, noAmp(e.target.value))}
        />
      </div>
      {error ? (
        <p id={errId} className="mt-1 text-sm text-red-700">{error}</p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  )
}
