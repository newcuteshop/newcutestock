// โครงรอโหลดหน้าแก้ผังสถานที่ — หัวหน้า + แถบเครื่องมือ + พื้นที่ผัง
export default function Loading() {
  return (
    <div className="space-y-4" role="status" aria-busy="true">
      <span className="sr-only">กำลังโหลดผัง...</span>
      <div className="page-header">
        <div className="min-w-0 space-y-2">
          <div className="skeleton h-4 w-32" />
          <div className="skeleton h-7 sm:h-8 w-64 max-w-full" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {[...Array(8)].map((_, i) => <div key={i} className="skeleton h-11 w-11 rounded-lg" />)}
      </div>
      <div className="skeleton h-[60dvh] rounded-xl" />
    </div>
  )
}
