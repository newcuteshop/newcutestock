// โครงรอโหลดหน้าแขก (ยังไม่รู้ชื่อร้าน/บ่าวสาว) — แถบบน + ชื่อ + ช่องค้นหา + แผนที่ สีเทาอ่อน
export default function SeatLoading() {
  return (
    <div className="flex flex-1 flex-col pt-safe" role="status" aria-busy="true">
      <span className="sr-only">กำลังโหลด…</span>
      <div className="mx-auto flex w-full max-w-3xl items-center gap-2.5 px-4 pt-3 sm:px-6">
        <div className="skeleton h-9 w-9 rounded-lg" />
        <div className="skeleton h-4 w-32" />
      </div>
      <div className="mx-auto w-full max-w-3xl space-y-5 px-4 pt-6 sm:px-6">
        <div className="mx-auto skeleton h-8 w-3/4 max-w-sm" />
        <div className="mx-auto skeleton h-4 w-1/2 max-w-xs" />
        <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <div className="skeleton h-5 w-48" />
          <div className="skeleton h-11 w-full rounded-lg" />
        </div>
        {/* ขนาดเดียวกับกล่องผัง 3 มิติ (MAP3D_BOX ใน components/seating/guest/ui.tsx — 08/12/2569) */}
        <div className="skeleton h-[min(66dvh,620px)] min-h-[360px] w-full rounded-xl" />
      </div>
    </div>
  )
}
