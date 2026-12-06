// ===== ร้านผังงานแต่ง: การ์ดแจ้งสถานะของหน้าแขก (ไม่พบงาน / ยังไม่เปิด / จบแล้ว / ลิงก์ใช้ไม่ได้ / เชื่อมต่อไม่ได้) =====
// ใช้ได้ทั้ง server และ client component (ไม่มี hook) — หน้าแขกใช้การ์ดนี้แทน notFound() (หน้า 404 รากมีประตูเข้าระบบ)
// ลิงก์ในการ์ดเปิดหน้าต่างเดิม (ห้าม target=_blank — เบราว์เซอร์ใน LINE)
import type { ReactNode } from 'react'
import { CARD, Icon } from './ui'

export type NoticeTone = 'info' | 'warn' | 'error' | 'ok'

const TONE: Record<NoticeTone, string> = {
  info: 'bg-brand-100 text-brand-800',
  warn: 'bg-amber-50 text-amber-800',
  error: 'bg-red-50 text-red-700',
  ok: 'bg-green-50 text-green-700',
}

export default function Notice({
  tone = 'info',
  title,
  message,
  children,
  role,
}: {
  tone?: NoticeTone
  title: string
  message?: ReactNode
  children?: ReactNode
  role?: 'alert' | 'status'
}) {
  return (
    <section className={`${CARD} mx-auto w-full max-w-lg px-5 py-8 text-center`} role={role}>
      <span className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full ${TONE[tone]}`} aria-hidden="true">
        <Icon name={tone === 'ok' ? 'check' : tone === 'info' ? 'pin' : 'alert'} size={28} />
      </span>
      <h1 className="text-lg font-extrabold leading-snug text-gray-900">{title}</h1>
      {message && <div className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-gray-600">{message}</div>}
      {children && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </section>
  )
}

/** โครงหน้าแขกแบบย่อ (ไม่มีข้อมูลงาน) — ชื่อร้านเล็กๆ ด้านบน + เนื้อหากลางจอ */
export function GuestPlainShell({ shopName, children }: { shopName?: string; children: ReactNode }) {
  return (
    <main id="seat-main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 pb-10 pt-safe sm:px-6">
      <p className="pt-5 text-center text-sm text-gray-500">{shopName || ' '}</p>
      <div className="flex flex-1 flex-col justify-center pb-[10dvh]">{children}</div>
    </main>
  )
}
