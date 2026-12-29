// โครงรอโหลดหน้าลูกค้าเช่ารถ (ยังไม่รู้ว่าร้านไหน จึงไม่แสดงชื่อ)
export default function MyCarLoading() {
  return (
    <>
      <div className="surface-topbar pt-safe">
        <div className="mx-auto flex min-h-[56px] max-w-[40rem] items-center gap-2.5 px-4"><div className="skeleton h-10 w-10 rounded-lg" /><div className="skeleton h-4 w-40" /></div>
      </div>
      <div className="mx-auto w-full max-w-[40rem] flex-1 space-y-4 px-3 py-4 sm:px-4 sm:py-6" role="status">
        <span className="sr-only">กำลังโหลด</span>
        {[0, 1, 2].map(i => <div key={i} className="card space-y-3 p-4 sm:p-5"><div className="skeleton h-7 w-2/3" /><div className="skeleton h-4 w-full" /><div className="skeleton h-4 w-4/5" /></div>)}
      </div>
    </>
  )
}
