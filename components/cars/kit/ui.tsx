'use client'
// ชิ้นส่วนเล็กที่ทุกหน้าของร้านเช่ารถใช้ร่วมกัน
import { useId, type ReactNode } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { AlertTriangle, Contact, FileWarning, MessageCircle, Phone, Plus, ReceiptText, ShieldAlert, Trash2 } from 'lucide-react'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { baht } from '@/lib/format'
import { parseMoneyInput } from '@/lib/money'
import { RENTAL_STATUS_LABEL, carSpan, carTitle, carWhen, rentalFlag, type Car, type MoneyLine, type RentalRow, type RentalStatus } from '@/lib/cars'

/** สีประจำสถานะ (ป้าย แถบปฏิทิน) — มีคำกำกับเสมอ ไม่ใช้สีอย่างเดียว */
export const STATUS_TONE: Readonly<Record<RentalStatus, string>> = {
  hold: 'bg-amber-100 text-amber-900 border-amber-300',
  booked: 'bg-sky-100 text-sky-900 border-sky-300',
  out: 'bg-brand-400 text-[rgb(var(--c-on-primary))] border-brand-500',
  done: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  cancelled: 'bg-gray-100 text-gray-600 border-gray-300',
}
export function StatusBadge({ status, className }: { status: RentalStatus; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold', STATUS_TONE[status], className)}>
      {RENTAL_STATUS_LABEL[status]}
    </span>
  )
}

/** ป้ายเตือนของใบเช่า: เลยกำหนดคืน / ค้างเงิน / ถือประกัน / ยังไม่เซ็นสัญญา / บัญชีดำ */
export function RentalAlerts({ row, now }: { row: RentalRow; now: number }) {
  const flag = rentalFlag(row, now)
  const items: { text: string; tone: 'err' | 'warn' | 'info'; icon?: ReactNode }[] = []
  if (flag === 'overdue') items.push({ text: `เลยกำหนดคืน ${carSpan(now - Date.parse(row.end_at))}`, tone: 'err', icon: <AlertTriangle {...ICON_XS} size={13} /> })
  if (row.slip) items.push({ text: 'รอตรวจสลิป', tone: 'warn', icon: <ReceiptText {...ICON_XS} size={13} /> })
  if (row.info) items.push({ text: 'รอตรวจข้อมูลลูกค้า', tone: 'warn', icon: <Contact {...ICON_XS} size={13} /> })
  if (flag === 'late_pickup') items.push({ text: 'ถึงเวลารับรถแล้ว', tone: 'warn' })
  if (flag === 'hold_expired') items.push({ text: 'ล็อกคิวหมดเวลา', tone: 'warn' })
  if (row.status !== 'cancelled' && row.due > 0) items.push({ text: `ค้าง ${baht(row.due)}`, tone: row.status === 'done' ? 'err' : 'warn' })
  if (row.status !== 'cancelled' && row.due < 0) items.push({ text: `ต้องคืนเงิน ${baht(-row.due)}`, tone: 'err' })
  if ((row.status === 'done' || row.status === 'cancelled') && row.held > 0) items.push({ text: `คืนประกัน ${baht(row.held)}`, tone: 'err' })
  if ((row.status === 'booked' || row.status === 'out') && !row.contract_ok) items.push({ text: 'ยังไม่เซ็นสัญญา', tone: row.status === 'out' ? 'err' : 'info', icon: <FileWarning {...ICON_XS} size={13} /> })
  if (row.black) items.push({ text: 'บัญชีดำ', tone: 'err', icon: <ShieldAlert {...ICON_XS} size={13} /> })
  if (items.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map(i => (
        <span
          key={i.text}
          className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
            i.tone === 'err' ? 'bg-red-50 text-red-800' : i.tone === 'warn' ? 'bg-amber-50 text-amber-900' : 'bg-gray-100 text-gray-700')}
        >
          {i.icon}{i.text}
        </span>
      ))}
    </div>
  )
}

/** การ์ดใบเช่า 1 ใบ (หน้าแรก รายการ ประวัติรถ ประวัติลูกค้า) — แตะทั้งใบ = เปิดรายละเอียด */
export function RentalCard({ row, car, now, right }: { row: RentalRow; car: Pick<Car, 'brand' | 'model' | 'plate'> | undefined; now: number; right?: ReactNode }) {
  return (
    <Link prefetch={false} href={`/cars/rentals/${row.id}`} className="card card-hover block p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{row.name}</p>
          <p className="truncate text-sm text-gray-600">{carTitle(car)}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusBadge status={row.status} />
          <span className="text-xs text-gray-500">{row.code}</span>
        </div>
      </div>
      <p className="mt-2 text-sm text-gray-700">{carWhen(row.start_at, true)} → {carWhen(row.end_at, true)} <span className="text-gray-500">({row.days} วัน)</span></p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <RentalAlerts row={row} now={now} />
        <span className="money ml-auto font-semibold text-gray-900">{right ?? baht(row.total)}</span>
      </div>
    </Link>
  )
}

/** ปุ่มโทร / LINE ของลูกค้า */
export function ContactButtons({ phone, line, className }: { phone?: string; line?: string; className?: string }) {
  const tel = (phone ?? '').replace(/[^0-9+]/g, '')
  const id = (line ?? '').trim()
  if (!tel && !id) return null
  return (
    <div className={clsx('flex flex-wrap gap-2', className)}>
      {tel && <a href={`tel:${tel}`} className="btn-secondary px-3"><Phone {...ICON_SM} />{phone}</a>}
      {id && <a href={`https://line.me/R/ti/p/~${encodeURIComponent(id.replace(/^@/, '%40').replace('%40', '@'))}`} target="_blank" rel="noopener noreferrer" className="btn-secondary px-3"><MessageCircle {...ICON_SM} />LINE {id}</a>}
    </div>
  )
}

/** ช่องกรอก: ป้าย + คำอธิบาย + ข้อความผิดพลาด ผูก id ให้เอง — children รับ props ที่ต้องใส่ใน input */
export function Field({ label, hint, error, required, className, children }: {
  label: string
  hint?: ReactNode
  error?: string
  required?: boolean
  className?: string
  children(p: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }): ReactNode
}) {
  const id = useId()
  const note = error || hint
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">{label}{required && <span className="text-red-700"> *</span>}</label>
      {children({ id, ...(error ? { 'aria-invalid': true as const } : {}), ...(note ? { 'aria-describedby': `${id}-n` } : {}) })}
      {note && <p id={`${id}-n`} className={error ? 'mt-1 text-xs font-medium text-red-700' : 'field-hint'}>{note}</p>}
    </div>
  )
}

/** รายการเงินหลายบรรทัด {ชื่อ, บาท} ที่กำลังพิมพ์ (จำนวนเงินเป็นข้อความจนกว่าจะบันทึก) */
export interface LineDraft { key: string; name: string; amount: string }
let seq = 0
export const newLine = (name = '', amount: number | '' = ''): LineDraft => ({ key: `l${++seq}`, name, amount: amount === '' ? '' : String(amount) })
export const toDrafts = (lines: readonly MoneyLine[]): LineDraft[] => lines.map(l => newLine(l.name, l.amount))
/** แปลงกลับเป็นรายการจริง (บรรทัดที่ว่างทั้งสองช่องถูกข้าม) ; กรอกไม่ครบ/ไม่ใช่ตัวเลข → null */
export function fromDrafts(lines: readonly LineDraft[]): MoneyLine[] | null {
  const out: MoneyLine[] = []
  for (const l of lines) {
    if (!l.name.trim() && !l.amount.trim()) continue
    const n = parseMoneyInput(l.amount)
    if (!l.name.trim() || n === null || n < 0) return null
    out.push({ name: l.name.trim(), amount: n })
  }
  return out
}
export function LinesEditor({ lines, onChange, presets = [], addLabel = 'เพิ่มรายการ', disabled }: {
  lines: LineDraft[]
  onChange(next: LineDraft[]): void
  presets?: readonly MoneyLine[]
  addLabel?: string
  disabled?: boolean
}) {
  const set = (key: string, patch: Partial<LineDraft>) => onChange(lines.map(l => (l.key === key ? { ...l, ...patch } : l)))
  const left = presets.filter(p => !lines.some(l => l.name.trim() === p.name))
  return (
    <div className="space-y-2">
      {lines.map((l, i) => (
        <div key={l.key} className="flex items-center gap-2">
          <input className="input min-w-0 flex-1" value={l.name} disabled={disabled} maxLength={120} placeholder="ชื่อรายการ" aria-label={`ชื่อรายการที่ ${i + 1}`} onChange={e => set(l.key, { name: e.target.value })} />
          <input className="input w-28 shrink-0 text-right" inputMode="decimal" value={l.amount} disabled={disabled} placeholder="บาท" aria-label={`จำนวนเงินรายการที่ ${i + 1}`} aria-invalid={l.amount.trim() !== '' && parseMoneyInput(l.amount) === null ? true : undefined} onChange={e => set(l.key, { amount: e.target.value })} />
          <button type="button" className="btn-icon btn-icon-plain shrink-0" disabled={disabled} aria-label={`ลบรายการที่ ${i + 1}`} onClick={() => onChange(lines.filter(x => x.key !== l.key))}><Trash2 {...ICON_SM} /></button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {left.map(p => (
          <button key={p.name} type="button" className="chip-toggle" disabled={disabled} onClick={() => onChange([...lines, newLine(p.name, p.amount)])}>+ {p.name} {baht(p.amount)}</button>
        ))}
        <button type="button" className="btn-dashed px-3" disabled={disabled} onClick={() => onChange([...lines, newLine()])}><Plus {...ICON_SM} />{addLabel}</button>
      </div>
    </div>
  )
}
