// โครงรอโหลดตั้งค่าร้านผังงานแต่ง: หัวหน้า → การ์ดโลโก้ → การ์ดฟอร์ม
export default function Loading() {
  return (
    <div className="space-y-4 sm:space-y-6" role="status" aria-busy="true">
      <span className="sr-only">กำลังโหลด...</span>
      <div className="page-header">
        <div className="min-w-0 space-y-2">
          <div className="skeleton h-7 sm:h-8 w-36" />
          <div className="skeleton h-4 w-80 max-w-full" />
        </div>
      </div>
      <div className="card max-w-3xl space-y-4 p-4 sm:p-6">
        <div className="skeleton h-24 w-full rounded-lg" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="space-y-1.5">
              <div className="skeleton h-4 w-28" />
              <div className="skeleton h-11 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
