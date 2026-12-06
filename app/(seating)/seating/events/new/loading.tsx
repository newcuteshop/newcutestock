// โครงรอโหลดหน้าสร้างงาน: หัวหน้า → การ์ดฟอร์ม (ชื่อบ่าวสาว / วันเวลา / ผังร้าน)
export default function Loading() {
  return (
    <div className="space-y-4 sm:space-y-6" role="status" aria-busy="true">
      <span className="sr-only">กำลังโหลด...</span>
      <div className="page-header">
        <div className="min-w-0 space-y-2">
          <div className="skeleton h-7 sm:h-8 w-40" />
          <div className="skeleton h-4 w-72 max-w-full" />
        </div>
      </div>
      <div className="card max-w-3xl space-y-4 p-4 sm:p-6">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="space-y-1.5">
            <div className="skeleton h-4 w-28" />
            <div className="skeleton h-11 rounded-lg" />
          </div>
        ))}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {[...Array(2)].map((_, i) => <div key={i} className="skeleton h-40 rounded-lg" />)}
        </div>
      </div>
    </div>
  )
}
