'use client'
// ช่องยอดเงินตัวใหญ่ของซอง: พิมพ์ได้ (1,000 / ๑๐๐๐ / 1000.50) · ปุ่มลัด 500 / 1,000 / 2,000 · "ไม่ระบุยอด" = ล้างช่อง
// ใต้ช่องแสดงยอดที่ระบบอ่านได้จริง (฿1,000 / ไม่ระบุยอด) หรือข้อความผิดพลาด — Enter = onEnter (บันทึก)
import type { RefObject } from 'react'
import clsx from 'clsx'
import { ENV_LIMITS, ENV_NO_AMOUNT, ENV_QUICK_AMOUNTS, envBaht } from '@/lib/seatingEnvelopes'
import { readAmount } from './envUi'

export default function AmountField({
  id, label = 'ยอดเงิน', value, onChange, onEnter, quick = true, compact = false, disabled, inputRef, max = ENV_LIMITS.amountMax,
  errorLabel = 'ยอดเงิน', blankText = ENV_NO_AMOUNT, zeroText = ENV_NO_AMOUNT, autoFocus,
}: {
  id: string
  label?: string
  value: string
  onChange: (v: string) => void
  onEnter?: () => void
  quick?: boolean
  compact?: boolean
  disabled?: boolean
  inputRef?: RefObject<HTMLInputElement>
  max?: number
  errorLabel?: string
  /** ข้อความใต้ช่องเมื่อว่าง */
  blankText?: string
  /** ข้อความใต้ช่องเมื่อพิมพ์ 0 (ซอง = ไม่ระบุยอด / ช่องนับเงิน = ฿0) */
  zeroText?: string
  autoFocus?: boolean
}) {
  const r = readAmount(value, max, errorLabel)
  const hintId = `${id}-hint`
  return (
    <div>
      {label && <label htmlFor={id} className="field-label">{label}</label>}
      <div className="relative">
        <input
          id={id}
          ref={inputRef}
          type="text"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          autoFocus={autoFocus}
          className={clsx(
            'input pr-14 font-bold tabular-nums',
            compact ? 'h-12 !text-xl' : 'h-16 !text-3xl',
            r.error && 'border-red-500',
          )}
          value={value}
          placeholder="0"
          aria-invalid={r.error ? true : undefined}
          aria-describedby={hintId}
          disabled={disabled}
          onChange={e => onChange(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              onEnter?.()
            }
          }}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-base text-gray-600">บาท</span>
      </div>
      <p id={hintId} aria-live="polite" className={clsx('mt-1 text-sm', r.error ? 'font-medium text-red-700' : 'text-gray-600')}>
        {r.error ?? (r.empty ? blankText : r.value === null ? zeroText : envBaht(r.value))}
      </p>
      {quick && (
        <div className="mt-2 grid grid-cols-4 gap-2" role="group" aria-label="ยอดที่ใช้บ่อย">
          {ENV_QUICK_AMOUNTS.map(n => (
            <button
              key={n}
              type="button"
              className="choice min-h-[48px] text-base tabular-nums"
              aria-pressed={r.value === n}
              disabled={disabled}
              onClick={() => { onChange(String(n)); inputRef?.current?.focus() }}
            >
              {n.toLocaleString('en-US')}
            </button>
          ))}
          <button type="button" className="choice min-h-[48px]" aria-pressed={r.empty} disabled={disabled} onClick={() => { onChange(''); inputRef?.current?.focus() }}>
            {ENV_NO_AMOUNT}
          </button>
        </div>
      )}
    </div>
  )
}
