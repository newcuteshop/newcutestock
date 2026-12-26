'use client'
// ชิ้นส่วนที่ทุกส่วนของฟอร์มจองใช้ร่วมกัน
import { useId, type ReactNode } from 'react'
import { Field } from '@/components/cars/kit/ui'
import type { CarBoot, Rental } from '@/lib/cars'
import type { BookingDraft, BookingKey, Worked } from './bookingModel'

export interface FormBits {
  d: BookingDraft
  w: Worked
  boot: CarBoot
  rental: Rental | null
  now: number
  busy: boolean
  set(p: Partial<BookingDraft> | ((d: BookingDraft) => Partial<BookingDraft>)): void
  err(k: BookingKey | 'pay'): string | undefined // ขึ้นหลังกดบันทึกครั้งแรกเท่านั้น
  can(k: BookingKey): boolean
}

export function Section({ icon, title, note, children }: { icon: ReactNode; title: string; note?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className="card" aria-labelledby={id}>
      <div className="card-header">
        <div className="min-w-0">
          <h2 id={id} className="section-title">{icon}{title}</h2>
          {note && <p className="mt-0.5 text-xs text-gray-600">{note}</p>}
        </div>
      </div>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  )
}

/** ช่องตัวเลข/เงิน (เก็บเป็นข้อความจนกว่าจะบันทึก: ว่างไม่เท่ากับ 0) */
export function NumField({ label, value, onChange, error, hint, disabled, required, whole, className }: {
  label: string; value: string; onChange(v: string): void; error?: string; hint?: ReactNode; disabled?: boolean; required?: boolean; whole?: boolean; className?: string
}) {
  return (
    <Field label={label} error={error} hint={hint} required={required} className={className ?? 'min-w-0'}>
      {p => <input {...p} type="text" inputMode={whole ? 'numeric' : 'decimal'} autoComplete="off" maxLength={14} className="input text-right font-semibold tabular-nums" value={value} disabled={disabled} onFocus={e => e.currentTarget.select()} onChange={e => onChange(e.target.value)} />}
    </Field>
  )
}

/** พิมพ์เองหรือแตะตัวเลือกที่ร้านตั้งไว้ (แตะซ้ำ = เอาออก) */
export function ChoiceInput({ label, value, onChange, choices, hint, placeholder, disabled }: {
  label: string; value: string; onChange(v: string): void; choices: readonly string[]; hint?: ReactNode; placeholder?: string; disabled?: boolean
}) {
  const now = value.trim()
  return (
    <Field label={label} hint={hint} className="min-w-0">
      {p => (
        <>
          <input {...p} className="input" autoComplete="off" maxLength={500} placeholder={placeholder} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} />
          {choices.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`ตัวเลือก${label}`}>
              {choices.map(c => <button key={c} type="button" className="chip-toggle min-w-0 max-w-full" aria-pressed={now === c} disabled={disabled} onClick={() => onChange(now === c ? '' : c)}><span className="truncate">{c}</span></button>)}
            </div>
          )}
        </>
      )}
    </Field>
  )
}
