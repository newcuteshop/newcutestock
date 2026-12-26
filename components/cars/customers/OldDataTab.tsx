'use client'
// ข้อมูลที่ควรลบ: ลูกค้าที่ยังมีรูปบัตรในระบบ แต่เช่าครั้งสุดท้ายเกิน 1 ปีแล้ว (ผู้จัดการ, ลบทีละคน)
import { useRef, useState } from 'react'
import Link from 'next/link'
import { Info, Loader2, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react'
import type { CarCustomer } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { formatThaiDate } from '@/lib/format'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import type { ToastValue } from '@/components/wedding/settings/PageToast'
import RemoveDialog from './RemoveDialog'

export interface OldData { rows: CarCustomer[]; more: boolean }

export default function OldDataTab({ data, onChange, onToast }: { data: OldData | null; onChange(d: OldData): void; onToast(t: ToastValue): void }) {
  const [target, setTarget] = useState<CarCustomer | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)

  async function reload() {
    if (busy.current) return
    busy.current = true
    setLoading(true)
    setError('')
    const res = await carRpc<OldData>('car_customers', { p_old: true })
    busy.current = false
    setLoading(false)
    if (res.ok) onChange(res.data)
    else setError(res.error)
  }

  return (
    <div className="space-y-4">
      <div className="alert-info">
        <Info {...ICON_SM} />
        <p className="min-w-0">ร้านบอกลูกค้าไว้ว่าเก็บรูปบัตรไม่เกิน 1 ปีหลังคืนรถ รายชื่อนี้ครบกำหนดแล้ว ลบได้เลย ยกเว้นคนที่ยังมีเรื่องค้างกัน เช่น ค่าเสียหายหรือคดี</p>
      </div>
      <section className="card overflow-hidden" aria-busy={loading}>
        <div className="card-header">
          <h2 className="section-title"><ShieldCheck {...ICON} />ข้อมูลที่ควรลบ</h2>
          <button type="button" onClick={() => void reload()} disabled={loading} className="btn-icon btn-icon-plain" aria-label="โหลดใหม่">{loading ? <Loader2 {...ICON_SM} className="animate-spin" /> : <RefreshCw {...ICON_SM} />}</button>
        </div>
        {error && <div className="p-4"><DialogMessage tone="err" text={error} /></div>}
        {!data ? (
          <div className="empty-state"><p className="empty-state-title">ยังโหลดรายชื่อไม่ได้</p><button type="button" className="btn-soft mt-2" disabled={loading} onClick={() => void reload()}>ลองใหม่</button></div>
        ) : data.rows.length === 0 ? (
          <div className="empty-state">
            <span className="icon-bubble icon-bubble-lg icon-bubble-ok"><ShieldCheck size={28} strokeWidth={1.75} aria-hidden="true" /></span>
            <p className="empty-state-title">ไม่มีข้อมูลที่ถึงกำหนดลบ</p>
            <p className="text-sm text-gray-600">ครบ 1 ปีหลังเช่าครั้งสุดท้ายเมื่อไร ชื่อลูกค้าจะขึ้นที่นี่เอง</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-150">
            {data.rows.map(c => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-1 basis-48">
                  <Link href={`/cars/customers/${c.id}`} prefetch={false} className="font-medium text-gray-900 underline-offset-4 break-words [@media(hover:hover)]:hover:underline">{c.name}</Link>
                  <p className="text-sm text-gray-600">{c.last_at ? `เช่าครั้งสุดท้าย ${formatThaiDate(c.last_at)}` : `เพิ่มเมื่อ ${formatThaiDate(c.created_at)} ไม่เคยเช่า`}</p>
                  <p className="text-xs text-gray-600">มี{[c.id_photo && 'รูปบัตร', c.license_photo && 'รูปใบขับขี่'].filter(Boolean).join(' และ')}</p>
                </div>
                <button type="button" className="btn-danger-soft" onClick={() => setTarget(c)}><Trash2 {...ICON_SM} />ลบรูปและเลขบัตร</button>
              </li>
            ))}
          </ul>
        )}
        {data?.more && <p className="border-t border-gray-150 px-4 py-3 text-sm text-gray-600 sm:px-5">แสดง 100 คนแรก ลบแล้วกดโหลดใหม่เพื่อดูที่เหลือ</p>}
      </section>
      {target && data && (
        <RemoveDialog customer={target} mode="wipe" onClose={() => setTarget(null)} onDone={() => {
          onChange({ ...data, rows: data.rows.filter(x => x.id !== target.id) })
          setTarget(null)
          onToast({ ok: true, text: `ลบรูปบัตรและเลขบัตรของ ${target.name} แล้ว` })
        }} />
      )}
    </div>
  )
}
