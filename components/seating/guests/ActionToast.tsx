'use client'
// ===== ร้านผังงานแต่ง (แท็บแขก): แถบแจ้งหลังจัดโต๊ะ + ปุ่ม "ย้อนกลับ" (และ "เลือกที่นั่ง" เมื่อโต๊ะมีเลขที่นั่ง) — 08/12/2569 =====
// หายเองใน 8 วินาที (ข้อความใหม่ = นับใหม่) ; raised = มีแถบเลือกหลายรายการอยู่ล่างจอ → ยกขึ้นไม่ให้ทับ
// 09/12/2569 จอแคบ (390px) + ปุ่ม 2 ปุ่ม: ข้อความเคยถูกบีบเหลือตัวอักษรละบรรทัด → ข้อความกว้างอย่างน้อย 10rem ปุ่มขึ้นบรรทัดใหม่แทน
import { useEffect } from 'react'
import clsx from 'clsx'
import { Armchair, Check, Undo2, X } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'

export interface ActionToastValue {
  /** เปลี่ยนทุกครั้งที่แจ้งใหม่ (ตั้งเวลาปิดใหม่) */
  key: number
  text: string
  undo?: () => void
  seat?: () => void
}

export default function ActionToast({ value, onClose, raised }: { value: ActionToastValue | null; onClose: () => void; raised: boolean }) {
  useEffect(() => {
    if (!value) return
    const t = window.setTimeout(onClose, 8000)
    return () => window.clearTimeout(t)
  }, [value, onClose])
  if (!value) return null
  return (
    <div
      role="status"
      aria-live="polite"
      className={clsx(
        'pointer-events-none fixed inset-x-3 z-40 flex justify-center md:left-[calc(var(--nav-w)_+_1rem)]',
        raised ? 'bottom-[calc(9.5rem_+_env(safe-area-inset-bottom))] md:bottom-28' : 'bottom-[calc(1rem_+_env(safe-area-inset-bottom))] lg:bottom-6',
      )}
    >
      <div className="toast-ok pointer-events-auto !max-w-xl flex-wrap !py-2">
        <span className="toast-icon"><Check size={18} strokeWidth={2.4} aria-hidden="true" /></span>
        <span className="min-w-[10rem] flex-1 break-words">{value.text}</span>
        <span className="flex shrink-0 items-center gap-1">
          {value.seat && (
            <button type="button" className="btn-secondary min-h-[44px] !px-3" onClick={() => { value.seat?.(); onClose() }}>
              <Armchair {...ICON_SM} />
              เลือกที่นั่ง
            </button>
          )}
          {value.undo && (
            <button type="button" className="btn-secondary min-h-[44px] !px-3" onClick={() => { value.undo?.(); onClose() }}>
              <Undo2 {...ICON_SM} />
              ย้อนกลับ
            </button>
          )}
          <button type="button" onClick={onClose} className="btn-icon btn-icon-plain -my-1 text-current" aria-label="ปิดข้อความ">
            <X {...ICON_SM} />
          </button>
        </span>
      </div>
    </div>
  )
}
