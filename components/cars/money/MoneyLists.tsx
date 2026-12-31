'use client'
// รายการเงินรับ-คืน และค่าใช้จ่าย (มือถือ = การ์ดซ้อน, จอกว้าง = 4 คอลัมน์ จากโครงเดียวกัน)
import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { Ban, ImageIcon, Inbox, Pencil } from 'lucide-react'
import { PhotoViewer, useCarUrls } from '@/components/cars/kit/Photos'
import { ICON_SM } from '@/components/theme/icons'
import { CAR_EXPENSE_LABEL, CAR_PAY_KIND_LABEL, CAR_PAY_METHOD_LABEL, carTitle, type Car, type CarExpense, type CarPayment } from '@/lib/cars'
import { baht, bangkokDateKey, formatThaiDate, formatThaiDateTime, formatThaiTime } from '@/lib/format'
import { effectOf } from './moneySum'

const PAGE = 60

export function SlipButton({ path, alt }: { path: string; alt: string }) {
  const [open, setOpen] = useState(false)
  const url = useCarUrls(open ? [path] : [])[path]
  return (
    <>
      <button type="button" className="btn-ghost px-2.5 text-sm" onClick={() => setOpen(o => !o)}>
        <ImageIcon {...ICON_SM} />{!open || url ? `ดู${alt}` : url === undefined ? 'กำลังเปิดรูป...' : 'เปิดรูปไม่ได้'}
      </button>
      {open && url && <PhotoViewer url={url} alt={alt} onClose={() => setOpen(false)} />}
    </>
  )
}

function Row({ title, meta, amount, tone, tag, voided, children, actions }: {
  title: string; meta: string; amount: string; tone: string; tag?: string
  voided: { void_at: string | null; void_by: string; void_reason: string }
  children?: ReactNode; actions: ReactNode
}) {
  const off = !!voided.void_at
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 px-4 py-3 sm:px-5 w1150:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_9rem_17rem] w1150:items-center">
      <div className="min-w-0">
        <p className={clsx('break-words text-sm font-medium', off ? 'text-gray-500 line-through' : 'text-gray-900')}>{title}</p>
        <p className="break-words text-xs tabular-nums text-gray-600">{meta}</p>
      </div>
      <div className="text-right w1150:col-start-3 w1150:row-start-1">
        <p className={clsx('money whitespace-nowrap', off ? 'text-gray-500 line-through' : tone)}>{amount}</p>
        {off ? <span className="badge-out">ยกเลิกแล้ว</span> : tag ? <span className="text-xs text-gray-600">{tag}</span> : null}
      </div>
      <div className="col-span-2 min-w-0 break-words text-sm text-gray-700 w1150:col-span-1 w1150:col-start-2 w1150:row-start-1">
        {children}
        {off && <p className="text-xs text-gray-600">ยกเลิกโดย {voided.void_by || '-'} {formatThaiDateTime(voided.void_at)} เพราะ {voided.void_reason || '-'}</p>}
      </div>
      <div className="col-span-2 -mx-2.5 flex flex-wrap items-center empty:hidden w1150:col-span-1 w1150:col-start-4 w1150:row-start-1 w1150:justify-end">{actions}</div>
    </li>
  )
}

function List<T extends { id: string }>({ rows, empty, children }: { rows: readonly T[]; empty: ReactNode; children(r: T): ReactNode }) {
  const [max, setMax] = useState(PAGE)
  if (rows.length === 0) return <div className="empty-state"><span className="icon-bubble icon-bubble-lg"><Inbox size={28} strokeWidth={1.75} aria-hidden="true" /></span>{empty}</div>
  return (
    <>
      <ul className="divide-y divide-gray-150">{rows.slice(0, max).map(children)}</ul>
      {rows.length > max && <div className="border-t border-gray-150 p-3"><button type="button" className="btn-secondary w-full" onClick={() => setMax(m => m + PAGE)}>แสดงเพิ่ม (เหลืออีก {(rows.length - max).toLocaleString('en-US')} รายการ)</button></div>}
    </>
  )
}

/** เวลาที่ลงรายการ: ลงวันเดียวกับวันที่เงินเข้า = เวลาอย่างเดียว ; ลงย้อนหลัง = บอกวันที่ลงด้วย */
function savedAt(created: string, day: string, single: boolean, by: string): string {
  const when = bangkokDateKey(created) === day ? `${single ? '' : `${formatThaiDate(day)} `}${formatThaiTime(created)} น.` : `${formatThaiDate(day)} (ลงย้อนหลังเมื่อ ${formatThaiDateTime(created)})`
  return by ? `${when} โดย ${by}` : when
}

const FILTERS: { label: string; ok(p: CarPayment): boolean }[] = [
  { label: 'ทั้งหมด', ok: () => true },
  { label: 'ค่าเช่า', ok: p => !p.void_at && (p.kind === 'rent' || p.kind === 'refund' || p.kind === 'deposit_use') },
  { label: 'เงินประกัน', ok: p => !p.void_at && p.kind.startsWith('deposit') },
  { label: 'เงินสด', ok: p => p.method === 'cash' && effectOf(p).cash !== 0 },
  { label: 'ยกเลิกแล้ว', ok: p => !!p.void_at },
]

export function PaymentList({ rows, cars, single, canVoid, onVoid }: {
  rows: readonly CarPayment[]; cars: readonly Car[]; single: boolean
  canVoid(p: CarPayment): boolean
  onVoid(p: CarPayment): void
}) {
  const [filter, setFilter] = useState(FILTERS[0])
  const list = rows.filter(filter.ok)
  return (
    <>
      {rows.length > 0 && <div className="border-b border-gray-150 px-4 py-3 sm:px-5">
        <div className="lift-scroll flex gap-2 overflow-x-auto scrollbar-none sm:flex-wrap" role="group" aria-label="กรองรายการเงิน">
          {FILTERS.map(f => <button key={f.label} type="button" className="chip-toggle lift-hover lift-tab" aria-pressed={f === filter} onClick={() => setFilter(f)}>{f.label}</button>)}
        </div>
      </div>}
      <List key={filter.label} rows={list} empty={
        rows.length > 0 ? <p className="empty-state-title">ไม่มีรายการแบบที่เลือก</p> : (
          <>
            <p className="empty-state-title">ยังไม่มีเงินเข้า-ออก</p>
            <p className="text-sm text-gray-600">รับเงินและคืนเงินทำที่ใบเช่าของลูกค้า</p>
            <Link href="/cars/rentals" className="btn-secondary mt-3">ไปที่จอง/สัญญาเช่า</Link>
          </>
        )
      }>
        {p => {
          const e = effectOf(p), minus = p.kind === 'refund' || p.kind === 'deposit_out'
          return (
            <Row key={p.id} voided={p}
              title={`${CAR_PAY_KIND_LABEL[p.kind]}${p.kind === 'deposit_use' ? '' : ` · ${CAR_PAY_METHOD_LABEL[p.method]}`}`}
              meta={savedAt(p.created_at, p.paid_on, single, p.by_name)}
              amount={`${minus ? '-' : ''}${baht(p.amount)}`} tone={minus ? 'text-red-700' : 'text-gray-900'}
              tag={e.cash === 0 ? 'ไม่มีเงินเข้าร้าน' : e.income === 0 ? 'ไม่ใช่รายได้' : undefined}
              actions={(p.slip || canVoid(p)) && (
                <>
                  {p.slip && <SlipButton path={p.slip} alt="สลิป" />}
                  {canVoid(p) && <button type="button" className="btn-ghost px-2.5 text-sm" onClick={() => onVoid(p)}><Ban {...ICON_SM} />ยกเลิกรายการ</button>}
                </>
              )}>
              <Link href={`/cars/rentals/${p.booking_id}`} prefetch={false} className="flex min-h-[44px] flex-col justify-center">
                <span className="break-words"><span className="whitespace-nowrap font-medium text-brand-700">{p.code || 'เปิดใบเช่า'}</span> {p.name}</span>
                {cars.length > 1 && <span className="break-words text-xs text-gray-600">{carTitle(cars.find(c => c.id === p.car_id))}</span>}
              </Link>
              {p.note && <p className="text-xs text-gray-600">{p.note}</p>}
            </Row>
          )
        }}
      </List>
    </>
  )
}

export function ExpenseList({ rows, cars, single, canEdit, onEdit, onVoid, onAdd }: {
  rows: readonly CarExpense[]; cars: readonly Car[]; single: boolean
  canEdit(e: CarExpense): boolean
  onEdit(e: CarExpense): void
  onVoid(e: CarExpense): void
  onAdd(): void
}) {
  return (
    <List rows={rows} empty={
      <>
        <p className="empty-state-title">ยังไม่มีค่าใช้จ่าย</p>
        <p className="text-sm text-gray-600">ลงทุกครั้งที่จ่าย เช่น ชาร์จไฟ ล้างรถ ซ่อม จะได้เห็นกำไรจริง</p>
        <button type="button" className="btn-secondary mt-3" onClick={onAdd}>ลงค่าใช้จ่าย</button>
      </>
    }>
      {e => (
        <Row key={e.id} voided={e} title={CAR_EXPENSE_LABEL[e.cat]} meta={savedAt(e.created_at, e.day, single, e.by_name)} amount={baht(e.amount)} tone="text-gray-900"
          actions={(e.slip || canEdit(e)) && (
            <>
              {e.slip && <SlipButton path={e.slip} alt="บิล" />}
              {canEdit(e) && <button type="button" className="btn-ghost px-2.5 text-sm" onClick={() => onEdit(e)}><Pencil {...ICON_SM} />แก้ไข</button>}
              {canEdit(e) && <button type="button" className="btn-ghost px-2.5 text-sm" onClick={() => onVoid(e)}><Ban {...ICON_SM} />ยกเลิก</button>}
            </>
          )}>
          <p>{e.car_id ? carTitle(cars.find(c => c.id === e.car_id)) : 'ส่วนกลางของร้าน'}</p>
          {(e.vendor || e.note) && <p className="text-xs text-gray-600">{[e.vendor, e.note].filter(Boolean).join(' · ')}</p>}
        </Row>
      )}
    </List>
  )
}
