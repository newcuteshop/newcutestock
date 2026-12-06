'use client'
// ===== ร้านผังงานแต่ง: หัวหน้าแขก — แถบบน (โลโก้/ชื่อร้าน + ขนาดตัวอักษร) แล้วชื่อบ่าวสาวตัวใหญ่ วันเวลา สถานที่ =====
// ภาษาไทยเท่านั้น (บอสสั่ง 06/12/2569 — ไม่มีปุ่มภาษา ไม่ใช้ชื่อ name*_en) ; วันที่ = พ.ศ. (thaiDayLong)
// โลโก้: รูปเดียวของหน้าแขก (โหลดแบบ lazy มี width/height) ไม่มีโลโก้ → สัญลักษณ์ร้าน
// แสดงผลจากเซิร์ฟเวอร์ได้ครบแม้ปิด JavaScript (ปุ่มขนาดตัวอักษรใช้ไม่ได้เท่านั้น)
import type { SeatPublicEvent } from '@/lib/seating'
import SeatingMark from '@/components/seating/SeatingMark'
import { t, thaiDayLong } from './i18n'
import type { TextSize } from './usePrefs'
import { Icon } from './ui'

const TOP_BTN =
  'inline-flex h-11 min-w-[44px] items-center justify-center rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 hover:bg-gray-50 ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 aria-pressed:border-brand-600 aria-pressed:bg-brand-100 aria-pressed:font-extrabold'

export function coupleOf(ev: SeatPublicEvent): string {
  const n = ev.names
  if (!n) return ''
  const a = n.name1.trim()
  const b = n.name2.trim()
  return a && b ? `${a} & ${b}` : a || b
}

export function eventDateText(ev: SeatPublicEvent): string {
  return ev.event_date ? thaiDayLong(ev.event_date) : ''
}

export default function GuestHeader({
  ev,
  logoUrl,
  size,
  onSize,
  compact = false,
}: {
  ev: SeatPublicEvent | null
  logoUrl: string | null
  size: TextSize
  onSize: (s: TextSize) => void
  /** ไม่แสดงชื่อบ่าวสาวตัวใหญ่ (หน้าแจ้งสถานะ) */
  compact?: boolean
}) {
  const shopName = ev?.shop.name || ''
  const couple = ev ? coupleOf(ev) : ''
  const date = ev ? eventDateText(ev) : ''
  const time = ev?.start_time ? t('starts_at', { time: ev.start_time }) : ''
  const venue = ev?.venue
  return (
    <header className="pt-safe">
      <div className="mx-auto flex max-w-3xl items-center gap-2.5 px-4 pt-3 sm:px-6">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- โลโก้ร้านจาก Supabase Storage (ไม่ผ่านตัวย่อรูปของ Next เพื่อให้หน้าแขกเบา)
          <img src={logoUrl} alt="" width={36} height={36} loading="lazy" decoding="async" className="h-9 w-9 shrink-0 rounded-lg bg-white object-contain" />
        ) : (
          <SeatingMark size="sm" className="shrink-0" />
        )}
        <span className="min-w-0 flex-1 truncate text-sm text-gray-600">{shopName}</span>
        <div className="flex gap-1" role="group" aria-label={t('size_group_aria')}>
          <button type="button" className={TOP_BTN} aria-pressed={size === 'normal'} aria-label={t('size_normal_aria')} onClick={() => onSize('normal')}>
            A
          </button>
          <button type="button" className={`${TOP_BTN} text-base`} aria-pressed={size === 'large'} aria-label={t('size_large_aria')} onClick={() => onSize('large')}>
            A+
          </button>
        </div>
      </div>
      {!compact && ev && ev.state === 'ok' && (
        <div className="mx-auto max-w-3xl px-4 pb-1 pt-5 text-center sm:px-6">
          <h1 className="break-words text-[1.875rem] font-extrabold leading-tight text-ink sm:text-4xl">{couple}</h1>
          {(date || time) && (
            <p className="mt-2 text-[15px] text-gray-700">
              {date}
              {date && time ? ' ' : ''}
              {time}
            </p>
          )}
          {venue && (venue.name || venue.address) && (
            <p className="mt-1 text-sm text-gray-600">
              {venue.name}
              {venue.name && venue.address ? ' · ' : ''}
              {venue.address}
            </p>
          )}
          {venue?.map_url && (
            <a href={venue.map_url} rel="noopener noreferrer" referrerPolicy="no-referrer" className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 text-sm text-brand-700 underline underline-offset-4">
              <Icon name="pin" size={18} />
              {t('open_map')}
            </a>
          )}
        </div>
      )}
    </header>
  )
}
