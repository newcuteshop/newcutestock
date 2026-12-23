'use client'
import { useEffect } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'

// ตารางงานของเครื่องที่จำไว้พังระหว่างแสดงผล — ไม่พาไปหน้าหลังร้าน ไม่บอกรายละเอียดทางเทคนิค
export default function DayError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('day page error', error?.digest ?? error?.name)
  }, [error])

  return (
    <section className="card mx-auto w-full max-w-lg" role="alert">
      <div className="empty-state">
        <span className="icon-bubble icon-bubble-lg icon-bubble-warn" aria-hidden="true">
          <AlertTriangle size={28} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h1 className="empty-state-title">เปิดตารางงานไม่สำเร็จ</h1>
        <p className="max-w-sm text-sm text-gray-600">ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง งานที่บันทึกไว้แล้วยังอยู่ครบ</p>
        {error?.digest && <p className="break-all text-xs text-gray-400">รหัสอ้างอิง: {error.digest}</p>}
        <button type="button" onClick={() => reset()} className="btn-primary mt-3">
          <RefreshCw {...ICON_SM} />
          ลองอีกครั้ง
        </button>
      </div>
    </section>
  )
}
