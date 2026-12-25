'use client'
// ===== แท็บ "วางแผนงาน": ชิ้นส่วนหน้าจอใช้ร่วม (ข้อความผิดพลาดในป็อปอัป / ช่องเงิน / ช่องติ๊ก 44px / ปุ่มเปิดสวิตช์) =====
// ข้อความผิดพลาด: เครื่องอื่นแก้ก่อน (conflict) = เตือนสีเหลือง + ปุ่ม "โหลดข้อมูลล่าสุด" (runner โหลดใหม่ให้แล้ว ปุ่มแค่ปิดป็อปอัป)
import type { ReactNode } from 'react'
import clsx from 'clsx'
import { RefreshCw } from 'lucide-react'
import { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { planMoney } from '../contract'
import { readPlanMoney } from './budgetUi'

export interface DialogErr {
  text: string
  /** เครื่องอื่นแก้ไปแล้ว / ไม่รู้ผล → เตือน (ไม่ใช่ผิด) */
  warn: boolean
  conflict: boolean
}

/** ผลไม่สำเร็จของ runner → ข้อความในป็อปอัป */
export function dialogErr(res: { error: string; conflict: boolean; answered: boolean }): DialogErr {
  return { text: res.error, warn: res.conflict || !res.answered, conflict: res.conflict }
}

export function DialogError({ err, onReload }: { err: DialogErr | null; onReload?: () => void }) {
  if (!err) return null
  return (
    <div className="space-y-2">
      <DialogMessage tone={err.warn ? 'warn' : 'err'} text={err.text} />
      {err.conflict && onReload && (
        <button type="button" className="btn-secondary w-full sm:w-auto" onClick={onReload}>
          <RefreshCw {...ICON_SM} />
          โหลดข้อมูลล่าสุด
        </button>
      )}
    </div>
  )
}

/** ช่องจำนวนเงิน: พิมพ์ได้หลายแบบ (1,000 / ๑๐๐๐ / 100.-) ใต้ช่องบอกยอดที่ระบบอ่านได้จริงหรือข้อผิดพลาด */
export function MoneyField({
  id, label, value, onChange, disabled, zero = 'allow', blankText = 'ยังไม่ตั้ง', required = false,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  disabled?: boolean
  zero?: 'allow' | 'deny'
  blankText?: string
  required?: boolean
}) {
  const r = readPlanMoney(value, { label: label.replace(/\s*\*$/, ''), zero })
  const hintId = `${id}-hint`
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}</label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className={clsx('input pr-14 text-base tabular-nums', r.error && 'border-red-500')}
          value={value}
          placeholder="0"
          aria-invalid={r.error ? true : undefined}
          aria-required={required || undefined}
          aria-describedby={hintId}
          disabled={disabled}
          onChange={e => onChange(e.target.value)}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-base text-gray-600">บาท</span>
      </div>
      <p id={hintId} aria-live="polite" className={clsx('mt-1 text-sm', r.error ? 'font-medium text-red-700' : 'text-gray-600')}>
        {r.error ?? (r.empty ? blankText : planMoney(r.value))}
      </p>
    </div>
  )
}

/** ช่องติ๊กขนาดแตะง่าย (44px) พร้อมข้อความ */
export function CheckRow({
  checked, onChange, disabled, children, className,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <label className={clsx('flex min-h-[44px] items-center gap-3 text-sm text-gray-800', disabled && 'opacity-60', className)}>
      <input type="checkbox" className="h-5 w-5 shrink-0" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
      <span className="min-w-0 break-words">{children}</span>
    </label>
  )
}

/** สวิตช์เปิด/ปิด (ปุ่ม aria-pressed) */
export function SwitchRow({
  on, onToggle, disabled, children,
}: {
  on: boolean
  onToggle: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      disabled={disabled}
      className="flex w-full min-h-[44px] items-center justify-between gap-3 text-left text-sm font-medium text-gray-800 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="min-w-0 break-words">{children}</span>
      <span aria-hidden="true" className={on ? 'switch switch-on shrink-0' : 'switch shrink-0'}>
        <span className="switch-knob" />
      </span>
    </button>
  )
}

/** แถบความคืบหน้า/ใช้งบ (CSS ล้วน) — pct 0–100 */
export function Bar({ pct, tone = 'brand', label }: { pct: number; tone?: 'brand' | 'red' | 'green'; label?: string }) {
  const w = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0))
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-gray-100"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <div
        className={clsx('grow-x h-2 rounded-full', tone === 'red' ? 'bg-red-500' : tone === 'green' ? 'bg-green-500' : 'bg-brand-500')}
        style={{ width: `${w}%` }}
      />
    </div>
  )
}
