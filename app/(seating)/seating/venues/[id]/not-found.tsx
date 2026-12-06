import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'

// ลิงก์ผังสถานที่ผิด/ผังถูกลบแล้ว — แสดงในกรอบหลังร้าน (ยังมีเมนู)
export default function SeatVenueNotFound() {
  return (
    <div className="card p-5 sm:p-6 max-w-lg space-y-3" role="alert">
      <h1 className="page-title">ไม่พบผังสถานที่นี้</h1>
      <p className="text-gray-600">ลิงก์ไม่ถูกต้อง หรือผังนี้อาจถูกลบไปแล้ว</p>
      <Link href="/seating/venues" className="btn-secondary w-fit">
        <ArrowLeft {...ICON_SM} />
        กลับไปผังสถานที่
      </Link>
    </div>
  )
}
