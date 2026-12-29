// การ์ดเดียวเต็มหน้า เมื่อยังไม่มีรายละเอียดให้ดู (ใช้ได้ทั้ง server และ client component)
import clsx from 'clsx'
import { CalendarX2, Link2Off, LockKeyhole, RefreshCw, WifiOff, Wrench } from 'lucide-react'
import ContactButtons from '@/components/book/ContactButtons'
import { ICON_SM } from '@/components/theme/icons'
import type { MyCarShop } from '@/lib/carsLink'
import { shopContact } from './Shell'

/** short = ลิงก์ไม่มีรหัส ; none = ไม่พบ/ร้านเปลี่ยนลิงก์ ; closed = ร้านปิดหรือจบเกิน 30 วัน ; cancelled = ยกเลิก ; notReady = ระบบยังไม่ติดตั้ง ; error = โหลดไม่ได้ */
export type NoticeKind = 'short' | 'none' | 'closed' | 'cancelled' | 'notReady' | 'error'
const TEXT: Readonly<Record<NoticeKind, { icon: typeof WifiOff; title: string; body: string }>> = {
  short: { icon: Link2Off, title: 'ลิงก์ไม่ครบ', body: 'เปิดลิงก์ที่ร้านส่งให้ทาง LINE อีกครั้ง โดยแตะที่ลิงก์ในแชตโดยตรง' },
  none: { icon: Link2Off, title: 'ลิงก์นี้ใช้ไม่ได้', body: 'ร้านอาจส่งลิงก์ใหม่ให้แล้ว เปิดลิงก์ล่าสุดในแชต หรือขอลิงก์ใหม่จากร้าน' },
  closed: { icon: LockKeyhole, title: 'ลิงก์นี้ปิดแล้ว', body: 'ถ้าต้องการดูสัญญาหรือรายละเอียดการเช่า ติดต่อร้านได้เลย' },
  cancelled: { icon: CalendarX2, title: 'ใบเช่านี้ยกเลิกแล้ว', body: 'ถ้ามีเรื่องเงินคืนหรือสงสัยอะไร ติดต่อร้านได้เลย' },
  notReady: { icon: Wrench, title: 'หน้านี้ยังไม่พร้อมใช้งาน', body: 'ติดต่อร้านโดยตรงก่อน แล้วค่อยเปิดลิงก์นี้ใหม่ภายหลัง' },
  error: { icon: WifiOff, title: 'โหลดข้อมูลไม่ได้', body: 'ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง ถ้ายังไม่ได้ ติดต่อร้านโดยตรง' },
}

export default function Notice({ kind, shop = null, code, retryHref }: { kind: NoticeKind; shop?: MyCarShop | null; code?: string; retryHref?: string }) {
  const { icon: Icon, title, body } = TEXT[kind]
  return (
    <section className="card" aria-labelledby="my-car-notice">
      <div className="empty-state">
        <span className={clsx('icon-bubble icon-bubble-lg', kind !== 'closed' && 'icon-bubble-warn')} aria-hidden="true"><Icon size={28} strokeWidth={1.75} /></span>
        <h1 id="my-car-notice" className="text-xl font-extrabold text-gray-900">{title}</h1>
        {code && <p className="text-base text-gray-700">เลขที่ {code}</p>}
        <p className="max-w-sm break-words text-base text-gray-700">{body}</p>
        {retryHref && <a href={retryHref} className="btn-primary mt-2"><RefreshCw {...ICON_SM} />ลองอีกครั้ง</a>}
        {shop && <ContactButtons contact={shopContact(shop)} className="mt-3 w-full justify-center" />}
      </div>
    </section>
  )
}
