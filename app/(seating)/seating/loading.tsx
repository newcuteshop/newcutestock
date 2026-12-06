// โครงรอโหลดหน้าในร้านผังงานแต่ง (ใช้กับทุกหน้าใต้ /seating ที่ไม่มี loading.tsx ของตัวเอง)
// หัวหน้า → การ์ดรายการ — กันหน้ากระโดดตอนข้อมูลมา · .skeleton = เทาอ่อน กะพริบจางช้าๆ (หยุดเองเมื่อ "ลดการเคลื่อนไหว")
export default function Loading() {
  return (
    <div className="space-y-4 sm:space-y-6" role="status" aria-busy="true">
      <span className="sr-only">กำลังโหลด...</span>
      <div className="page-header">
        <div className="min-w-0 space-y-2">
          <div className="skeleton h-7 sm:h-8 w-44" />
          <div className="skeleton h-4 w-60 max-w-full" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="card p-4 sm:p-5 space-y-3">
            <div className="skeleton h-5 w-40 max-w-full" />
            <div className="skeleton h-4 w-56 max-w-full" />
            <div className="skeleton h-4 w-32" />
          </div>
        ))}
      </div>
    </div>
  )
}
