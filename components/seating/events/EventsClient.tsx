'use client'
// รายการงาน (/seating): ตัวกรอง ทั้งหมด / กำลังจะถึง / ผ่านไปแล้ว / เก็บถาวร (ผู้จัดการ) + ค้นหาชื่อบ่าวสาว/สถานที่
// ข้อมูลมาจากหน้า server (seat_list_events เรียงวันงานล่าสุดก่อน) — กรองในเครื่อง ไม่โหลดใหม่
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, PlusCircle, RefreshCw, Search } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import type { SeatEventSummary } from '@/lib/seating'
import { seatNorm } from '@/lib/seatingSearch'
import EventCard from './EventCard'

type Filter = 'all' | 'upcoming' | 'past' | 'archived'

export default function EventsClient({
  events, manager, today, error,
}: {
  events: SeatEventSummary[]
  manager: boolean
  today: string
  error: string | null
}) {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')

  const counts = useMemo(() => {
    const live = events.filter(e => !e.archived)
    return {
      all: live.length,
      upcoming: live.filter(e => e.event_date >= today).length,
      past: live.filter(e => e.event_date < today).length,
      archived: events.length - live.length,
    }
  }, [events, today])

  const shown = useMemo(() => {
    const key = seatNorm(q)
    return events.filter(e => {
      if (filter === 'archived' ? !e.archived : e.archived) return false
      if (filter === 'upcoming' && e.event_date < today) return false
      if (filter === 'past' && e.event_date >= today) return false
      if (key && !seatNorm(`${e.name1} ${e.name2} ${e.venue_name ?? ''}`).includes(key)) return false
      return true
    })
  }, [events, filter, q, today])

  if (error) {
    return (
      <div className="space-y-3">
        <div role="alert" className="alert-err">
          <AlertTriangle {...ICON_SM} />
          <p className="min-w-0 break-words">{error}</p>
        </div>
        <button type="button" className="btn-secondary" onClick={() => router.refresh()}>
          <RefreshCw {...ICON_SM} />
          ลองใหม่
        </button>
      </div>
    )
  }

  if (events.length === 0) {
    return (
      <div className="card empty-state">
        <p className="empty-state-title">ยังไม่มีงาน</p>
        <p>สร้างงานแรกจากผังสถานที่ได้ในไม่ถึง 1 นาที</p>
        <Link href="/seating/events/new" className="btn-primary mt-2">
          <PlusCircle {...ICON_SM} />
          สร้างงานแรก
        </Link>
      </div>
    )
  }

  const FILTERS: { key: Filter; label: string; n: number }[] = [
    { key: 'all', label: 'ทั้งหมด', n: counts.all },
    { key: 'upcoming', label: 'กำลังจะถึง', n: counts.upcoming },
    { key: 'past', label: 'ผ่านไปแล้ว', n: counts.past },
    ...(manager ? [{ key: 'archived' as const, label: 'เก็บถาวร', n: counts.archived }] : []),
  ]

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="lift-scroll -mx-1 overflow-x-auto px-1">
          <div className="flex gap-2" role="group" aria-label="กรองงาน">
            {FILTERS.map(f => (
              <button
                key={f.key}
                type="button"
                className="chip-toggle lift-hover lift-tab"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
              >
                {f.label} ({f.n})
              </button>
            ))}
          </div>
        </div>
        <div className="relative lg:w-80">
          <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <label htmlFor="ev-q" className="sr-only">ค้นหางาน</label>
          <input id="ev-q" type="search" className="input pl-10" value={q} onChange={e => setQ(e.target.value)} placeholder="ค้นหาชื่อบ่าวสาว หรือสถานที่" autoComplete="off" />
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="card empty-state">ไม่พบงานที่ตรงกับตัวกรอง</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {shown.map(e => <EventCard key={e.id} e={e} today={today} />)}
        </ul>
      )}
    </div>
  )
}
