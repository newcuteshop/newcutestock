import clsx from 'clsx'
import type { LucideIcon } from 'lucide-react'
import CountUp from '@/components/motion/CountUp'
import { ICON } from '@/components/theme/icons'

/** การ์ดตัวเลข 1 ใบ — วางใน <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:gap-6"> ; hot = ใบเด่นใบเดียวต่อแถว */
export default function StatCard({ label, value, sub, icon: Icon, hot, tone }: {
  label: string; value: string; sub?: string; icon: LucideIcon; hot?: boolean; tone?: 'neg' | 'warn'
}) {
  return (
    <div className={clsx('stat-card', hot && 'stat-card-hot')}>
      <div className="flex items-start justify-between gap-2">
        <span className={clsx('stat-label min-w-0 pt-1', hot && 'text-gray-600')}>{label}</span>
        <span className={clsx('icon-bubble', hot && 'icon-bubble-strong')}><Icon {...ICON} /></span>
      </div>
      <div className="min-w-0">
        <p className={clsx('stat-value', tone === 'neg' && 'text-red-700', tone === 'warn' && 'text-amber-800')}><CountUp className="whitespace-nowrap" text={value} /></p>
        {sub && <p className={clsx('stat-sub mt-1', hot && 'text-gray-600')}>{sub}</p>}
      </div>
    </div>
  )
}
