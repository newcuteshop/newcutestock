import Link from 'next/link'
import { ArrowLeft, SearchX } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'

// notFound() ในหน้ารถ (รหัสผิด / รถถูกลบแล้ว)
export default function CarNotFound() {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center">
      <div className="card flex w-full max-w-md flex-col items-center p-5 text-center sm:p-6">
        <span className="icon-bubble icon-bubble-lg mb-3" aria-hidden="true"><SearchX size={28} strokeWidth={1.75} /></span>
        <h1 className="text-lg font-semibold text-gray-900 sm:text-xl">ไม่พบรถคันนี้</h1>
        <p className="mt-2 text-sm text-gray-600">ลิงก์อาจไม่ถูกต้อง หรือรถถูกลบไปแล้ว ดูรถทั้งหมดได้ที่รายการรถ</p>
        <Link href="/cars/fleet" className="btn-primary mt-5 w-full sm:w-auto"><ArrowLeft {...ICON_SM} />รายการรถ</Link>
      </div>
    </div>
  )
}
