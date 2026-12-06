// โครงรอโหลดหน้างาน 1 งาน — หัวงาน + แถวแท็บ + พื้นที่เนื้อหา (ตรงกับ EventShell)
export default function Loading() {
  return (
    <div className="space-y-4 sm:space-y-5" role="status" aria-busy="true">
      <span className="sr-only">กำลังโหลดข้อมูลงาน...</span>
      <div className="page-header">
        <div className="min-w-0 space-y-2">
          <div className="skeleton h-7 sm:h-8 w-56 max-w-full" />
          <div className="skeleton h-4 w-72 max-w-full" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {[...Array(5)].map((_, i) => <div key={i} className="skeleton h-11 w-24 rounded-lg" />)}
      </div>
      <div className="skeleton h-[50dvh] rounded-xl" />
    </div>
  )
}
