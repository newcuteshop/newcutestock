import Link from 'next/link'
import { SearchX } from 'lucide-react'

export default function CarCustomerNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="card w-full max-w-md p-5 sm:p-6 flex flex-col items-center text-center">
        <span className="icon-bubble icon-bubble-lg mb-3"><SearchX size={28} strokeWidth={1.75} aria-hidden="true" /></span>
        <h1 className="text-lg sm:text-xl font-semibold text-gray-900">ไม่พบลูกค้าคนนี้</h1>
        <p className="text-sm text-gray-600 mt-2">ลิงก์อาจผิด หรือผู้จัดการลบลูกค้าคนนี้ไปแล้ว</p>
        <Link href="/cars/customers" className="btn-primary mt-5 w-full sm:w-auto">ไปหน้าลูกค้า</Link>
      </div>
    </div>
  )
}
