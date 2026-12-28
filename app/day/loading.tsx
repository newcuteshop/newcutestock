// แตะ widget แล้วเห็นโครงหน้านี้ทันที ไม่ต้องรอฐานข้อมูลก่อนจอจึงขึ้น (28/12/2569) — โครงเดียวกับ app/(agenda)/agenda/loading.tsx + หัวของ AgendaApp แบบเครื่องที่จำไว้
import AgendaMark from '@/components/agenda/AgendaMark'
import '@/components/agenda/agenda.css'

export default function Loading() {
  return (
    <div data-shop="agenda" className="agd-root agd-device" role="status" aria-busy="true">
      <span className="sr-only">กำลังโหลด...</span>
      <div className="agd-bg" aria-hidden="true"><i /><i /><i /></div>
      <header className="agd-pane agd-top"><AgendaMark size="sm" /><h1>ตารางงาน</h1></header>
      <div className="agd-body">
        <div className="agd-pane agd-cal">
          <div className="agd-head"><span className="skeleton h-8 w-40" /></div>
          <div className="agd-grid">
            {Array.from({ length: 35 }, (_, i) => <span key={i} className="agd-cell"><span className="skeleton h-7 w-7 rounded-full" /></span>)}
          </div>
        </div>
        <div className="agd-pane agd-day">
          <div className="agd-day-head"><span className="skeleton h-7 w-44" /></div>
          <div className="agd-wait"><span className="skeleton" /><span className="skeleton" /></div>
        </div>
      </div>
    </div>
  )
}
