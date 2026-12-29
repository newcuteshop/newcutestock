// ชิ้นส่วนร่วมของหน้าลูกค้า: การ์ดหัวข้อ แถวข้อมูล ข้อความแจ้งผล
import { useId, type ReactNode } from 'react'
import clsx from 'clsx'
import { AlertTriangle, CheckCircle2, Info, type LucideIcon } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'

export function Section({ id, icon: Icon, title, children }: { id?: string; icon: LucideIcon; title: string; children: ReactNode }) {
  const h = useId()
  return (
    <section id={id} className="card scroll-mt-20 space-y-4 p-4 sm:p-5" aria-labelledby={h}>
      <h2 id={h} className="section-title text-lg"><Icon {...ICON} className="shrink-0" />{title}</h2>
      {children}
    </section>
  )
}

/** ป้ายสั้นด้านบน ค่าตัวใหญ่ด้านล่าง: ข้อความยาวไม่เบียดกันบนจอแคบ */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <dt className="text-sm text-gray-600">{label}</dt>
      <dd className="mt-0.5 min-w-0 break-words text-base text-gray-900">{children}</dd>
    </div>
  )
}

export function Message({ tone, children }: { tone: 'ok' | 'warn' | 'err' | 'info'; children: ReactNode }) {
  const Icon = tone === 'ok' ? CheckCircle2 : tone === 'info' ? Info : AlertTriangle
  return (
    <div role={tone === 'err' || tone === 'warn' ? 'alert' : 'status'} className={clsx(`alert-${tone}`, 'text-base')}>
      <Icon {...ICON_SM} />
      <div className="min-w-0 flex-1 whitespace-pre-line break-words">{children}</div>
    </div>
  )
}
