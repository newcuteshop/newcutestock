'use client'
// ===== ผังสถานที่: การ์ด 1 ผัง (รูปย่อ LayoutSvg, ชื่อ, โต๊ะ/ที่นั่ง, วันที่แก้ล่าสุด, ปุ่ม แก้ไข/ทำสำเนา/เก็บ/ลบ) + รูปย่อที่ใช้ซ้ำในหน้าต่างเลือกผัง =====
import Link from 'next/link'
import clsx from 'clsx'
import { Archive, ArchiveRestore, Copy, Loader2, Pencil, Trash2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiDate } from '@/lib/format'
import { coupleTitle, type SeatVenue } from '@/lib/seating'
import LayoutSvg from '@/components/seating/map/LayoutSvg'

export const SEED_CHIP = 'ผังร้านในวันสุข อยุธยา (โดยประมาณ)'

/** รูปย่อของผัง (มุมมองเดียวกับตัวแก้ — ไม่หมุนตามแผนที่แขก) */
export function VenueThumb({ venue, className, detail = false }: { venue: Pick<SeatVenue, 'name' | 'layout'>; className?: string; detail?: boolean }) {
  return (
    <div className={clsx('relative w-full overflow-hidden rounded-lg border border-gray-200 bg-gray-50', className)}>
      <LayoutSvg
        doc={venue.layout}
        viewRotation={0}
        ariaLabel={`ผัง ${venue.name}`}
        className="absolute inset-0 h-full w-full"
        showLabels={detail}
        showEntrance={detail}
        pxPerM={detail ? 8 : 3}
      />
    </div>
  )
}

export default function VenueCard({
  venue, busy, onCopy, onArchive, onDelete,
}: {
  venue: SeatVenue
  busy: 'copy' | 'archive' | null
  onCopy: () => void
  onArchive: () => void
  onDelete: () => void
}) {
  const off = busy !== null
  return (
    <li className={clsx('card flex flex-col gap-3 p-3 sm:p-4', venue.archived && 'opacity-80')}>
      <Link href={`/seating/venues/${venue.id}`} className="block" aria-label={`แก้ไขผัง ${venue.name}`}>
        <VenueThumb venue={venue} className="h-40" />
      </Link>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {venue.is_seed && <span className="chip bg-brand-100 text-brand-700 border-transparent">{SEED_CHIP}</span>}
          {venue.archived && <span className="chip">เก็บแล้ว</span>}
          {venue.linked_event && <span className="chip">ผูกกับงาน {coupleTitle(venue.linked_event)}</span>}
        </div>
        <h2 className="font-semibold text-gray-900 break-words">{venue.name}</h2>
        <p className="text-sm text-gray-600">{`โต๊ะ ${venue.tables} · ที่นั่ง ${venue.seats} · ห้อง ${venue.layout.room.w} × ${venue.layout.room.d} ม.`}</p>
        <p className="text-xs text-gray-500">แก้ล่าสุด {formatThaiDate(venue.updated_at)}</p>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Link href={`/seating/venues/${venue.id}`} className="btn-primary px-2"><Pencil {...ICON_SM} />แก้ไข</Link>
        <button type="button" className="btn-secondary px-2" onClick={onCopy} disabled={off}>
          {busy === 'copy' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Copy {...ICON_SM} />}ทำสำเนา
        </button>
        <button type="button" className="btn-secondary px-2" onClick={onArchive} disabled={off}>
          {busy === 'archive' ? <Loader2 {...ICON_SM} className="animate-spin" /> : venue.archived ? <ArchiveRestore {...ICON_SM} /> : <Archive {...ICON_SM} />}
          {venue.archived ? 'เลิกเก็บ' : 'เก็บ'}
        </button>
        <button type="button" className="btn-danger-soft px-2" onClick={onDelete} disabled={off}>
          <Trash2 {...ICON_SM} />ลบ
        </button>
      </div>
    </li>
  )
}
