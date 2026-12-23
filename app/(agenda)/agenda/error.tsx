'use client'
import { useEffect, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Loader2, RefreshCw, Store } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'

// หน้าข้อผิดพลาดของตารางงานประจำตัว (แบบเดียวกับ app/(seating)/seating/error.tsx)
// ข้อความอังกฤษ/ข้อความที่ Next ซ่อนใน production ไม่โชว์ให้ผู้ใช้
const THAI_CHARS = /[฀-๿]/

export default function AgendaError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  useEffect(() => { console.error(error) }, [error])

  const message = typeof error?.message === 'string' && THAI_CHARS.test(error.message) ? error.message : ''

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div role="alert" className="card w-full max-w-md p-5 sm:p-6 flex flex-col items-center text-center">
        <span className="icon-bubble icon-bubble-lg icon-bubble-err mb-3" aria-hidden="true">
          <AlertTriangle size={28} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h1 className="text-lg sm:text-xl font-semibold text-gray-900">เปิดตารางงานไม่สำเร็จ</h1>
        <p className="text-sm text-gray-600 mt-2 break-words">{message || 'งานที่บันทึกไว้แล้วยังอยู่ครบ กรุณาลองใหม่อีกครั้ง'}</p>
        {error?.digest && <p className="text-xs text-gray-500 mt-2 break-all tabular-nums">รหัสอ้างอิง: {error.digest}</p>}
        <div className="mt-5 w-full flex flex-col sm:flex-row gap-2 sm:justify-center">
          {/* โหลดข้อมูลฝั่งเซิร์ฟเวอร์ใหม่ แล้ว render หน้านี้อีกครั้ง */}
          <button type="button" onClick={() => startTransition(() => { router.refresh(); reset() })} disabled={pending} className="btn-primary">
            {pending ? <Loader2 {...ICON_SM} className="animate-spin" /> : <RefreshCw {...ICON_SM} />}
            {pending ? 'กำลังโหลด...' : 'ลองใหม่'}
          </button>
          <button type="button" onClick={() => window.location.assign('/select')} className="btn-secondary">
            <Store {...ICON_SM} />
            หน้าเลือกร้าน
          </button>
        </div>
      </div>
    </div>
  )
}
