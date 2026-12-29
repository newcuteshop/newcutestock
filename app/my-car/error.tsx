'use client'
import { useEffect } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import Shell from '@/components/cars/portal/Shell'
import { ICON_SM } from '@/components/theme/icons'

// หน้าลูกค้าพังระหว่างแสดงผล — โหลดหน้าใหม่ทั้งหน้า (ไม่ใช้ reset: ชิ้นส่วนที่โหลดไม่สำเร็จเพราะเน็ตหลุดจะพังซ้ำ)
export default function MyCarError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    // เฉพาะรหัสอ้างอิง (ข้อความผิดพลาดอาจมีที่อยู่หน้าซึ่งมีโทเคน)
    console.error('my-car page error', error?.digest ?? error?.name)
  }, [error])
  return (
    <Shell shop={null}>
      <section className="card" role="alert">
        <div className="empty-state">
          <span className="icon-bubble icon-bubble-lg icon-bubble-warn" aria-hidden="true"><AlertTriangle size={28} strokeWidth={1.75} /></span>
          <h1 className="text-xl font-extrabold text-gray-900">เปิดหน้านี้ไม่สำเร็จ</h1>
          <p className="max-w-sm text-base text-gray-700">ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง ถ้ายังไม่ได้ ติดต่อร้านโดยตรง</p>
          {error?.digest && <p className="break-all text-xs text-gray-500">รหัสอ้างอิง {error.digest}</p>}
          <button type="button" className="btn-primary mt-2" onClick={() => window.location.reload()}><RefreshCw {...ICON_SM} />ลองอีกครั้ง</button>
        </div>
      </section>
    </Shell>
  )
}
