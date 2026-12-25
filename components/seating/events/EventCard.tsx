// การ์ดงาน 1 งานในรายการ /seating — แตะทั้งใบ = เปิดงาน
// ข้อความสถานะเป็นตัวหนังสือเสมอ (ไม่ใช้สีอย่างเดียว) · วันงานวันนี้แสดง "เช็คอินแล้ว N/N คน"
import Link from 'next/link'
import clsx from 'clsx'
import { CalendarDays, MapPin } from 'lucide-react'
import { ICON_XS } from '@/components/theme/icons'
import { formatThaiDayLong } from '@/lib/format'
import { coupleTitle, type SeatEventSummary } from '@/lib/seating'
import { assignedPct } from './eventHelpers'

// 12/12/2569 assignedPct อยู่ใน eventHelpers.ts (ไฟล์ล้วน ชุดทดสอบโหลดได้) — ส่งต่อชื่อเดิมไว้
export { assignedPct }

export function eventStateText(e: Pick<SeatEventSummary, 'archived' | 'status' | 'public_state'>): { text: string; tone: 'ok' | 'muted' | 'warn' } {
  if (e.archived) return { text: 'เก็บถาวร', tone: 'muted' }
  if (e.status === 'draft') return { text: 'ฉบับร่าง (แขกยังเปิดไม่ได้)', tone: 'warn' }
  if (e.status === 'closed') return { text: 'ปิดงานแล้ว', tone: 'muted' }
  if (e.public_state === 'ok') return { text: 'เปิดให้แขกดูแล้ว', tone: 'ok' }
  return { text: 'หน้าแขกปิดแล้ว (เลยกำหนด)', tone: 'muted' }
}

export default function EventCard({ e, today }: { e: SeatEventSummary; today: string }) {
  const st = eventStateText(e)
  const pct = assignedPct(e)
  const isToday = e.event_date === today
  return (
    <li>
      <Link
        href={`/seating/events/${encodeURIComponent(e.id)}`}
        className={clsx('card block h-full space-y-2 p-4 hover:border-brand-300 sm:p-5', isToday && 'border-brand-500')}
      >
        <div className="flex items-start justify-between gap-2">
          <h2 className="min-w-0 text-lg font-semibold leading-snug text-gray-900 break-words">{coupleTitle(e)}</h2>
          {e.needs_review > 0 && <span className="chip-strong shrink-0">รอตรวจ {e.needs_review}</span>}
        </div>
        <p className="flex items-center gap-1.5 text-sm text-gray-700">
          <CalendarDays {...ICON_XS} />
          <span>
            {isToday ? 'วันนี้ · ' : ''}
            {formatThaiDayLong(e.event_date)}
            {e.start_time ? ` · ${e.start_time} น.` : ''}
          </span>
        </p>
        {e.venue_name && (
          <p className="flex items-center gap-1.5 text-sm text-gray-700">
            <MapPin {...ICON_XS} />
            <span className="min-w-0 break-words">{e.venue_name}</span>
          </p>
        )}
        <p className="text-sm text-gray-600">
          แขก {e.people_expected} คน · จัดโต๊ะแล้ว {pct}% ของรายชื่อ
        </p>
        {isToday && (
          <p className="text-sm font-semibold text-gray-900">เช็คอินแล้ว {e.checked_in_people}/{e.people_expected} คน</p>
        )}
        <span
          className={clsx(
            'chip',
            st.tone === 'ok' && '!border-green-200 !bg-green-50 !text-green-800',
            st.tone === 'warn' && '!border-amber-200 !bg-amber-50 !text-amber-900',
          )}
        >
          {st.text}
        </span>
      </Link>
    </li>
  )
}
