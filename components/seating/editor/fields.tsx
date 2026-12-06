'use client'
// ===== ตัวแก้ผัง: ช่องกรอกในแผงรายละเอียด — พิมพ์ได้อิสระ บันทึกเข้าผังเมื่อออกจากช่อง/กด Enter (1 ครั้ง = ย้อนกลับได้ 1 ขั้น) =====
import { useEffect, useId, useState, type ReactNode } from 'react'
import clsx from 'clsx'

function fmt(n: number, decimals: number): string {
  if (!Number.isFinite(n)) return ''
  return String(Math.round(n * 10 ** decimals) / 10 ** decimals)
}

/** ช่องตัวเลข (เมตร/องศา/จำนวน) — ค่าผิดช่วง = แสดงข้อความ ไม่บันทึก ; ออกจากช่อง = กลับเป็นค่าเดิม */
export function NumField({
  label, value, onCommit, min, max, decimals = 2, integer = false, suffix, allowEmpty = false, className, hint,
}: {
  label: string
  value: number | null
  onCommit: (n: number | null) => void
  min?: number
  max?: number
  decimals?: number
  integer?: boolean
  suffix?: string
  allowEmpty?: boolean
  className?: string
  hint?: string
}) {
  const id = useId()
  const shown = value === null ? '' : fmt(value, integer ? 0 : decimals)
  const [draft, setDraft] = useState(shown)
  const [focused, setFocused] = useState(false)
  // พิมพ์แล้วยังไม่ได้บันทึก — ไม่พิมพ์ = ตามค่าในผังเสมอ แม้ยังโฟกัสอยู่ (โหลดผังจากอีกเครื่องแล้วออกจากช่อง ต้องไม่เอาค่าเก่ากลับมาทับ)
  const [dirty, setDirty] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (!focused || !dirty) setDraft(shown)
  }, [shown, focused, dirty])

  function commit(): boolean {
    const t = draft.trim().replace(',', '.')
    if (t === '') {
      if (allowEmpty) {
        setErr(null)
        if (value !== null) onCommit(null)
        return true
      }
      setErr('กรุณากรอกตัวเลข')
      return false
    }
    const n = Number(t)
    if (!Number.isFinite(n) || (integer && !Number.isInteger(n))) { setErr(integer ? 'ต้องเป็นจำนวนเต็ม' : 'ต้องเป็นตัวเลข'); return false }
    if ((min !== undefined && n < min) || (max !== undefined && n > max)) { setErr(`ต้องอยู่ระหว่าง ${min ?? '−'}–${max ?? '−'}`); return false }
    setErr(null)
    const v = integer ? n : Math.round(n * 1000) / 1000
    if (v !== value) onCommit(v)
    return true
  }

  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">{label}{suffix ? <span className="font-normal text-gray-500"> ({suffix})</span> : null}</label>
      <input
        id={id}
        className="input"
        inputMode="decimal"
        value={draft}
        aria-invalid={err ? true : undefined}
        aria-describedby={err || hint ? `${id}-h` : undefined}
        onFocus={() => { setFocused(true); setDirty(false) }}
        onChange={e => { setDraft(e.target.value); setDirty(true) }}
        onBlur={() => {
          setFocused(false)
          const typed = dirty
          setDirty(false)
          if (!typed) { setErr(null); return }
          if (!commit()) {
            setDraft(shown)
          }
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault()
            if (commit()) setDirty(false)
          }
          if (e.key === 'Escape') {
            setDraft(shown)
            setErr(null)
            setDirty(false)
          }
        }}
      />
      {(err || hint) && <p id={`${id}-h`} className={clsx('field-hint', err && '!text-red-700')}>{err ?? hint}</p>}
    </div>
  )
}

/** ช่องข้อความ — ว่าง = ลบค่า ; validate คืนข้อความผิด (ไม่บันทึก) */
export function TextField({
  label, value, onCommit, max, className, placeholder, validate, hint,
}: {
  label: string
  value: string | undefined
  onCommit: (v: string) => void
  max: number
  className?: string
  placeholder?: string
  validate?: (v: string) => string | null
  hint?: string
}) {
  const id = useId()
  const shown = value ?? ''
  const [draft, setDraft] = useState(shown)
  const [focused, setFocused] = useState(false)
  // พิมพ์แล้วยังไม่ได้บันทึก — ไม่พิมพ์ = ตามค่าในผังเสมอ แม้ยังโฟกัสอยู่ (โหลดผังจากอีกเครื่องแล้วออกจากช่อง ต้องไม่เอาค่าเก่ากลับมาทับ)
  const [dirty, setDirty] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (!focused || !dirty) setDraft(shown)
  }, [shown, focused, dirty])

  function commit(): boolean {
    const v = draft.trim()
    const e = validate ? validate(v) : null
    if (e) { setErr(e); return false }
    setErr(null)
    if (v !== shown.trim()) onCommit(v)
    return true
  }

  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">{label}</label>
      <input
        id={id}
        className="input"
        value={draft}
        maxLength={max}
        placeholder={placeholder}
        aria-invalid={err ? true : undefined}
        aria-describedby={err || hint ? `${id}-h` : undefined}
        onFocus={() => { setFocused(true); setDirty(false) }}
        onChange={e => { setDraft(e.target.value); setDirty(true) }}
        onBlur={() => {
          setFocused(false)
          const typed = dirty
          setDirty(false)
          if (!typed) { setErr(null); return }
          if (!commit()) setDraft(shown)
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault()
            if (commit()) setDirty(false)
          }
        }}
      />
      {(err || hint) && <p id={`${id}-h`} className={clsx('field-hint', err && '!text-red-700')}>{err ?? hint}</p>}
    </div>
  )
}

export function SwitchRow({ label, on, onToggle, note, disabled }: { label: string; on: boolean; onToggle: () => void; note?: ReactNode; disabled?: boolean }) {
  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={onToggle}
        disabled={disabled}
        className="flex w-full min-h-[44px] items-center justify-between gap-3 text-left text-sm font-medium text-gray-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className="min-w-0 break-words">{label}</span>
        <span aria-hidden="true" className={clsx('switch', on && 'switch-on')}>
          <span className="switch-knob" />
        </span>
      </button>
      {note && <p className="field-hint -mt-1">{note}</p>}
    </div>
  )
}

/** ปุ่มเลือกแบบแบ่งช่อง (เลือกได้ทีละอัน) */
export function Segmented<T extends string | number>({
  label, value, options, onChange,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <fieldset>
      <legend className="field-label">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map(o => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className="chip-toggle lift-hover lift-seg"
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
