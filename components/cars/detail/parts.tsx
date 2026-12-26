'use client'
// ชิ้นส่วนเล็กของหน้าใบเช่า: กล่องหัวข้อ แถวป้าย-ค่า ปุ่มเปิดรูปส่วนตัว และการบันทึกของป็อปอัป
import { useId, useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { Image as ImageIcon, Loader2, RefreshCw, type LucideIcon } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import type { Rental } from '@/lib/cars'
import type { CarResult } from '@/lib/carsRpc'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { PhotoViewer, useCarUrls } from '@/components/cars/kit/Photos'

export function Block({ title, icon: Icon, action, className, children }: { title: string; icon: LucideIcon; action?: ReactNode; className?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className={clsx('card min-w-0', className)} aria-labelledby={id}>
      <div className="card-header flex-wrap">
        <h2 id={id} className="section-title"><Icon {...ICON} />{title}</h2>
        {action}
      </div>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  )
}

export function Row({ label, sub, children, className }: { label: ReactNode; sub?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={clsx('flex items-baseline justify-between gap-3', className)}>
      <dt className="min-w-0 break-words">{label}{sub && <span className="block text-xs font-normal text-gray-600">{sub}</span>}</dt>
      <dd className="shrink-0 whitespace-nowrap text-right tabular-nums">{children}</dd>
    </div>
  )
}

/** ปุ่มเปิดรูปส่วนตัว (บัตร สลิป) เต็มจอ ; ขอลิงก์รูปเมื่อกดเท่านั้น */
export function PhotoButton({ path, label }: { path: string; label: string }) {
  const [open, setOpen] = useState(false)
  const url = useCarUrls(open ? [path] : [])[path]
  return (
    <>
      {/* เปิดไม่ได้: กดหนึ่งครั้งล้าง กดอีกครั้งลองใหม่ */}
      <button type="button" className="btn-secondary px-3" disabled={open && url === undefined} onClick={() => setOpen(!(open && url === ''))}>
        {open && url === undefined ? <Loader2 {...ICON_SM} className="animate-spin" /> : <ImageIcon {...ICON_SM} />}{open && url === '' ? `${label} (เปิดรูปไม่ได้)` : label}
      </button>
      {open && url && <PhotoViewer url={url} alt={label} onClose={() => setOpen(false)} />}
    </>
  )
}

/** บันทึกจากป็อปอัป: กันกดซ้ำ + เก็บข้อความผิดพลาด (ฟอร์มยังเปิดอยู่) */
export function useSave(onSaved: (r: Rental) => void) {
  const [busy, setBusy] = useState(false)
  const [fail, setFail] = useState<{ error: string; stale: boolean; clash: boolean } | null>(null)
  const lock = useRef(false)
  async function run(call: () => Promise<CarResult<Rental>>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setFail(null)
    const res = await call()
    lock.current = false
    setBusy(false)
    if (res.ok) onSaved(res.data)
    else setFail(res)
  }
  return { busy, fail, setFail, run }
}

export function SaveFooter({ save, label, disabled, onSave, onClose, onReload }: {
  save: ReturnType<typeof useSave>; label: string; disabled?: boolean; onSave(): void; onClose(): void; onReload(): void
}) {
  return (
    <>
      {save.fail && <DialogMessage tone="err" text={save.fail.error} />}
      {save.fail?.stale && <button type="button" className="btn-soft w-full" onClick={onReload}><RefreshCw {...ICON_SM} />โหลดข้อมูลล่าสุดแล้วแก้ใหม่</button>}
      <div className="flex gap-2 sm:justify-end">
        <button type="button" className="btn-secondary px-5" disabled={save.busy} onClick={onClose}>ยกเลิก</button>
        <button type="button" className="btn-primary flex-1 sm:flex-none sm:min-w-[180px]" disabled={save.busy || disabled} onClick={onSave}>
          {save.busy && <Loader2 {...ICON_SM} className="animate-spin" />}{save.busy ? 'กำลังบันทึก...' : label}
        </button>
      </div>
    </>
  )
}
