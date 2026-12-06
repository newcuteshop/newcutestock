// โครงรอโหลดหน้าผังสถานที่ — หัวหน้า + การ์ดรูปย่อ
export default function Loading() {
  return (
    <div className="space-y-4 sm:space-y-5" role="status" aria-busy="true">
      <span className="sr-only">กำลังโหลดผังสถานที่...</span>
      <div className="page-header">
        <div className="min-w-0 space-y-2">
          <div className="skeleton h-7 sm:h-8 w-44" />
          <div className="skeleton h-4 w-72 max-w-full" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="card space-y-3 p-4">
            <div className="skeleton h-40 rounded-lg" />
            <div className="skeleton h-5 w-48 max-w-full" />
            <div className="skeleton h-4 w-36" />
          </div>
        ))}
      </div>
    </div>
  )
}
