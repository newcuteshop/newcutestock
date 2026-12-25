'use client'
// ===== ชิ้นส่วนหน้าจอที่ใช้ร่วมกันในเช็คลิสต์ / ลำดับงานวันจริง / ของที่ต้องเตรียม (แท็บวางแผนงาน ส่วนที่ 2) =====
// แถบความคืบหน้า (CSS ล้วน) · ช่องติ๊ก 44px · ปุ่มแบ่งช่อง · สวิตช์ · เมนูของแถว · ยืนยันลบ · ข้อความผิดพลาดในป็อปอัป · หน้าต่างพิมพ์ A4
import { useCallback, useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { Loader2, Printer, RefreshCw } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import PrintPortal from '@/components/pos/PrintPortal'
import ScaledPreview from '@/components/wedding/docs/ScaledPreview'
import { ICON_SM } from '@/components/theme/icons'
import { SeatPageStyle, frameWidthPx } from '@/components/seating/print/SeatDocKit'
import type { PlanCallResult } from '../contract'

/** ผลที่ล้มเหลวของ runner */
export type PlanFail = Extract<PlanCallResult<unknown>, { ok: false }>

/** ข้อความผิดพลาดที่ค้างไว้ในป็อปอัป (conflict = เครื่องอื่นแก้ไปแล้ว — runner โหลดใหม่ให้แล้ว) */
export interface PlanDialogError {
  text: string
  conflict: boolean
  /** เตือน (สีเหลือง) แทนข้อผิดพลาด — เช่น "บันทึกไว้แล้วจากครั้งก่อน แต่ข้อมูลต่าง" */
  warn?: boolean
}
export function dialogErrorOf(r: PlanFail): PlanDialogError {
  return { text: r.error, conflict: r.conflict }
}

/** ข้อความผิดพลาดท้ายป็อปอัป + ปุ่ม "โหลดข้อมูลล่าสุด" (ปิดป็อปอัป) เมื่อข้อมูลเปลี่ยนจากเครื่องอื่น */
export function PlanDialogErrorBox({ error, onClose }: { error: PlanDialogError | null; onClose: () => void }) {
  if (!error) return null
  if (!error.conflict) return <DialogMessage tone={error.warn ? 'warn' : 'err'} text={error.text} />
  return (
    <div className="space-y-2">
      <DialogMessage tone="warn" text={error.text} />
      <button type="button" className="btn-secondary w-full sm:w-auto" onClick={onClose}>
        <RefreshCw {...ICON_SM} />
        โหลดข้อมูลล่าสุด
      </button>
    </div>
  )
}

/** แถบความคืบหน้า (CSS ล้วน) — ครบ 100% เป็นสีเขียว */
export function PlanBar({ percent, label, className }: { percent: number | null; label: string; className?: string }) {
  const p = percent === null || !Number.isFinite(percent) ? 0 : Math.max(0, Math.min(100, percent))
  return (
    <div
      className={clsx('h-2 w-full overflow-hidden rounded-full bg-gray-100', className)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent ?? undefined}
    >
      <div className={clsx('grow-x h-full rounded-full', p >= 100 ? 'bg-green-500' : 'bg-brand-500')} style={{ width: `${p}%` }} />
    </div>
  )
}

/** ช่องติ๊กพื้นที่แตะ 44px (กำลังบันทึก = วงหมุน) */
export function PlanCheck({
  checked, label, disabled, busy, onChange,
}: {
  checked: boolean
  label: string
  disabled?: boolean
  busy?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <label className={clsx('relative flex h-11 w-11 shrink-0 items-center justify-center', disabled || busy ? 'cursor-not-allowed' : 'cursor-pointer')}>
      <input
        type="checkbox"
        className={clsx('h-5 w-5', busy && 'opacity-0')}
        checked={checked}
        disabled={disabled || busy}
        aria-label={label}
        onChange={e => onChange(e.target.checked)}
      />
      {busy && <Loader2 {...ICON_SM} className="absolute animate-spin text-gray-500" />}
    </label>
  )
}

/** ปุ่มเลือกแบบแบ่งช่อง (เลือกได้ทีละอัน) */
export function PlanSeg<V extends string>({
  label, value, options, onChange, disabled, hideLabel,
}: {
  label: string
  value: V
  options: readonly { v: V; t: string }[]
  onChange: (v: V) => void
  disabled?: boolean
  hideLabel?: boolean
}) {
  return (
    <div>
      {!hideLabel && <p className="field-label">{label}</p>}
      <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
        {options.map(o => (
          <button
            key={o.v}
            type="button"
            className="chip-toggle lift-hover lift-seg min-h-[44px]"
            aria-pressed={value === o.v}
            onClick={() => onChange(o.v)}
            disabled={disabled}
          >
            {o.t}
          </button>
        ))}
      </div>
    </div>
  )
}

/** สวิตช์เปิด/ปิด แบบแถวเต็มความกว้าง */
export function PlanSwitch({
  label, on, onToggle, disabled, note,
}: {
  label: string
  on: boolean
  onToggle: () => void
  disabled?: boolean
  note?: ReactNode
}) {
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

export interface PlanAction {
  key: string
  label: string
  icon?: ReactNode
  onClick: () => void
  danger?: boolean
  disabled?: boolean
  hint?: string
}

/** เมนูของแถว/ของส่วน (ชีตล่างบนมือถือ) — กดรายการ = ปิดเมนูแล้วทำ */
export function PlanActionSheet({
  title, subtitle, actions, onClose,
}: {
  title: string
  subtitle?: ReactNode
  actions: readonly PlanAction[]
  onClose: () => void
}) {
  return (
    <DialogShell title={title} subtitle={subtitle} onClose={onClose}>
      <ul className="-mx-2 space-y-1">
        {actions.map(a => (
          <li key={a.key}>
            <button
              type="button"
              disabled={a.disabled}
              onClick={() => { onClose(); a.onClick() }}
              className={clsx(
                'flex w-full min-h-[48px] items-center gap-3 rounded-lg px-3 py-2 text-left text-base font-medium md:text-sm',
                'hover:bg-gray-50 active:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50',
                a.danger ? 'text-red-700' : 'text-gray-800',
              )}
            >
              {a.icon && <span className="shrink-0" aria-hidden="true">{a.icon}</span>}
              <span className="min-w-0">
                <span className="block break-words">{a.label}</span>
                {a.hint && <span className="block text-xs font-normal text-gray-500">{a.hint}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </DialogShell>
  )
}

/** ยืนยันก่อนทำสิ่งที่ย้อนไม่ได้ (ลบ) */
export function PlanConfirm({
  title, message, confirmLabel, busy, error, onConfirm, onClose,
}: {
  title: string
  message: ReactNode
  confirmLabel: string
  busy: boolean
  error: PlanDialogError | null
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <DialogShell
      title={title}
      tone="warn"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <PlanDialogErrorBox error={error} onClose={onClose} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ไม่ใช่</button>
            <button type="button" className="btn-danger" onClick={onConfirm} disabled={busy || !!error?.conflict}>
              {busy && <Loader2 {...ICON_SM} className="animate-spin" />}
              {confirmLabel}
            </button>
          </div>
        </>
      }
    >
      <div className="text-sm text-gray-800 break-words">{message}</div>
    </DialogShell>
  )
}

/** id ที่กำลังบันทึก (กันกดซ้ำแถวเดิมระหว่างรอ) */
export function usePlanPending(): { pending: ReadonlySet<string>; withPending: (id: string, fn: () => Promise<void>) => Promise<void> } {
  const ref = useRef<Set<string>>(new Set())
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set())
  const withPending = useCallback(async (id: string, fn: () => Promise<void>) => {
    if (ref.current.has(id)) return
    ref.current.add(id)
    setPending(new Set(ref.current))
    try {
      await fn()
    } finally {
      ref.current.delete(id)
      setPending(new Set(ref.current))
    }
  }, [])
  return { pending, withPending }
}

/** หน้าต่างพิมพ์ A4 แนวตั้ง: ตัวเลือก + ตัวอย่างย่อ → พิมพ์ / บันทึกเป็น PDF (แบบเดียวกับพิมพ์สรุปซอง) */
export function PlanPrintDialog({
  title, subtitle, docLabel, options, renderDoc, onClose,
}: {
  title: string
  subtitle?: string
  docLabel: string
  options?: ReactNode
  renderDoc: (printedAt: Date) => ReactNode
  onClose: () => void
}) {
  const [printing, setPrinting] = useState(false)
  const [printedAt, setPrintedAt] = useState(() => new Date())
  return (
    <DialogShell
      title={title}
      subtitle={subtitle ?? 'A4 แนวตั้ง'}
      icon={<Printer {...ICON_SM} />}
      wide
      onClose={onClose}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose}>ปิด</button>
          <button
            type="button"
            className="btn-primary"
            disabled={printing}
            onClick={() => { setPrintedAt(new Date()); setPrinting(true) }}
          >
            <Printer {...ICON_SM} />
            พิมพ์ / บันทึกเป็น PDF
          </button>
        </div>
      }
    >
      {options}
      <p className="field-hint">ในหน้าต่างพิมพ์ เลือกเครื่องพิมพ์ หรือ &quot;บันทึกเป็น PDF&quot; · ปิด &quot;หัวกระดาษและท้ายกระดาษ&quot;</p>
      <div className="overflow-y-auto rounded-lg border border-gray-200 bg-gray-100 p-2" style={{ maxHeight: '50dvh' }}>
        <div className="bg-white">
          <ScaledPreview docWidth={frameWidthPx('A4', 'portrait')} label={`ตัวอย่าง${docLabel}`}>
            {renderDoc(printedAt)}
          </ScaledPreview>
        </div>
      </div>
      <PrintPortal open={printing} paper="a4" onDone={() => setPrinting(false)}>
        <div data-shop="seating">
          <SeatPageStyle paper="A4" orientation="portrait" />
          {printing ? renderDoc(printedAt) : null}
        </div>
      </PrintPortal>
    </DialogShell>
  )
}
