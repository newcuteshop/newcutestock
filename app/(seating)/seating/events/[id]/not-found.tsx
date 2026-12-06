import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'

// ลิงก์งานผิดรูปแบบ (ไม่ใช่รหัสงาน) — แสดงในกรอบหลังร้าน (ยังมีเมนู) ไม่ใช่หน้า 404 ของทั้งระบบ
export default function SeatEventNotFound() {
  return (
    <div className="card p-5 sm:p-6 max-w-lg space-y-3" role="alert">
      <h1 className="page-title">ไม่พบงานนี้</h1>
      <p className="text-gray-600">ลิงก์งานไม่ถูกต้อง หรืองานนี้อาจถูกลบไปแล้ว</p>
      <Link href="/seating" className="btn-secondary w-fit">
        <ArrowLeft {...ICON_SM} />
        กลับไปรายการงาน
      </Link>
    </div>
  )
}
