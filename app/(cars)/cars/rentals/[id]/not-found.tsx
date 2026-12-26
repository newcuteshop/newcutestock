import Link from 'next/link'
import { SearchX } from 'lucide-react'

export default function RentalNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="card w-full max-w-md p-5 sm:p-6 flex flex-col items-center text-center">
        <span className="icon-bubble icon-bubble-lg mb-3"><SearchX size={28} strokeWidth={1.75} aria-hidden="true" /></span>
        <h1 className="text-lg sm:text-xl font-semibold text-gray-900">ไม่พบใบเช่านี้</h1>
        <p className="text-sm text-gray-600 mt-2">ลิงก์อาจผิด หรือใบเช่านี้ไม่มีอยู่แล้ว</p>
        <Link href="/cars/rentals" className="btn-primary mt-5 w-full sm:w-auto">ไปหน้าจอง/สัญญาเช่า</Link>
      </div>
    </div>
  )
}
