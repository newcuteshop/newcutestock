'use client'
// ===== ร้านผังงานแต่ง: แท็บ "สรุป & ตั้งค่างาน" =====
// ข้อมูลงาน + แก้ไข (EventInfoDialog) · สถานะหน้าแขก · ลิงก์/QR หน้าแขก · ตัวเลขสรุป · ทำสำเนางาน · หลังจบงาน (CSV) · ส่วนผู้จัดการ
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, BarChart3, CalendarDays, Copy, CopyPlus, ExternalLink, Pencil, QrCode } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import QrImage from '@/components/rental/QrImage'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { bangkokTodayKey, formatThaiDate, formatThaiDayLong } from '@/lib/format'
import {
  RSVP_LABEL, coupleTitle, seatAbsUrl, seatBaseUrl, seatBaseUrlWarning, seatEventPath, seatRsvpPath, type SeatRsvp,
} from '@/lib/seating'
import { copyText } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import EventInfoDialog from './EventInfoDialog'
import StatusControl from './StatusControl'
import DangerZone from './DangerZone'
import PostEvent from './PostEvent'
import { eventStats } from './stats'
import CountUp from '@/components/motion/CountUp'
import GrowBar from '@/components/motion/GrowBar'

const RSVP_ORDER: SeatRsvp[] = ['yes', 'pending', 'maybe', 'no']

export default function SummaryTab({ active }: { active: boolean }): JSX.Element {
  const store = useSeatEvent()
  const { event, parties, groups, fills, settings, setPollMs } = store
  const [editing, setEditing] = useState(false)
  const [toast, setToast] = useToast()

  useEffect(() => {
    if (active) setPollMs(60000)
  }, [active, setPollMs])

  const stats = useMemo(() => eventStats(event?.layout, parties, fills), [event?.layout, parties, fills])

  if (!event) return <div className="empty-state">กำลังโหลด...</div>

  const base = seatBaseUrl(settings)
  const warn = seatBaseUrlWarning(base, settings?.public_base_url)
  const guestUrl = event.slug ? seatAbsUrl(base, seatEventPath(event.slug)) : ''
  const rsvpUrl = event.slug && event.rsvp_open_enabled ? seatAbsUrl(base, seatRsvpPath(event.slug)) : ''
  const after = event.event_date <= bangkokTodayKey()
  const seatable = stats.assignedPeople + stats.unassignedPeople
  // ยังเหลือคนไม่มีโต๊ะ = ไม่ขึ้น 100% (กติกาเดียวกับการ์ดงาน — assignedPct)
  const pct = seatable <= 0 ? 0 : stats.unassignedPeople > 0 ? Math.min(99, Math.round((stats.assignedPeople / seatable) * 100)) : 100

  async function copy(url: string, what: string) {
    const ok = await copyText(url)
    setToast(ok ? { ok: true, text: `คัดลอก${what}แล้ว` } : { ok: false, text: 'คัดลอกไม่สำเร็จ — กดค้างที่ลิงก์เพื่อคัดลอกเอง' })
  }

  const flags = [
    event.lookup_enabled ? 'แขกค้นหาโต๊ะได้' : 'ปิดการค้นหาโต๊ะ',
    event.rsvp_enabled ? `รับตอบรับผ่านลิงก์ส่วนตัว${event.rsvp_deadline ? ` ถึง ${formatThaiDate(event.rsvp_deadline)}` : ''}` : 'ไม่รับตอบรับ',
    event.rsvp_open_enabled ? 'เปิดตอบรับแบบเปิด' : null,
    event.show_tablemates ? 'แสดงเพื่อนร่วมโต๊ะ' : null,
    `เปิดหน้าแขกถึง ${event.guest_window_days} วันหลังงาน`,
    `เผื่อที่ว่าง ${event.spare_seats} ที่/โต๊ะ`,
    event.kids_take_seat ? 'เด็กนับที่นั่ง' : 'เด็กไม่นับที่นั่ง',
  ].filter(Boolean) as string[]

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="seat-info-h">
          <div className="flex items-start justify-between gap-2">
            <h2 id="seat-info-h" className="section-title">
              <CalendarDays {...ICON_SM} />
              ข้อมูลงาน
            </h2>
            <button type="button" className="btn-secondary shrink-0" onClick={() => setEditing(true)} disabled={event.archived}>
              <Pencil {...ICON_SM} />
              แก้ไข
            </button>
          </div>
          <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-gray-600">บ่าวสาว</dt>
            <dd className="font-semibold text-gray-900 break-words">
              {coupleTitle(event)}
            </dd>
            <dt className="text-gray-600">วันเวลา</dt>
            <dd className="text-gray-900">{formatThaiDayLong(event.event_date)}{event.start_time ? ` · ${event.start_time} น.` : ''}</dd>
            <dt className="text-gray-600">สถานที่</dt>
            <dd className="text-gray-900 break-words">
              {event.venue_name || '-'}
              {event.venue_address && <span className="block text-gray-600">{event.venue_address}</span>}
              {event.map_url && <a href={event.map_url} className="link" rel="noreferrer">เปิดแผนที่</a>}
            </dd>
            <dt className="text-gray-600">กำหนดการ</dt>
            <dd className="text-gray-900">
              {event.schedule.length === 0 ? '-' : (
                <ul>{event.schedule.map((r, i) => <li key={i}>{r.time} {r.label}</li>)}</ul>
              )}
            </dd>
            {event.note && (
              <>
                <dt className="text-gray-600">หมายเหตุ</dt>
                <dd className="text-gray-900 whitespace-pre-line break-words">{event.note}</dd>
              </>
            )}
          </dl>
          <div className="flex flex-wrap gap-1.5">
            {flags.map(f => <span key={f} className="chip">{f}</span>)}
          </div>
        </section>

        <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="seat-link-h">
          <h2 id="seat-link-h" className="section-title">
            <QrCode {...ICON_SM} />
            ลิงก์และ QR หน้าแขก
          </h2>
          {warn && (
            <p role="alert" className="alert-warn">
              <AlertTriangle {...ICON_SM} />
              <span className="min-w-0 break-words">{warn}</span>
            </p>
          )}
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            {guestUrl && <QrImage text={guestUrl} size={150} label="QR หน้าแขก" className="shrink-0" />}
            <div className="min-w-0 space-y-2">
              <p className="break-all text-sm text-gray-800">{guestUrl || '-'}</p>
              {event.public_state !== 'ok' && (
                <p className="text-sm text-amber-800">หน้าแขกยังไม่เปิด — QR จะใช้ได้เมื่อกด &quot;เปิดให้แขกดู&quot;</p>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-secondary" onClick={() => void copy(guestUrl, 'ลิงก์หน้าแขก')} disabled={!guestUrl}>
                  <Copy {...ICON_SM} />
                  คัดลอกลิงก์
                </button>
                {event.public_state === 'ok' && (
                  <a href={seatEventPath(event.slug)} className="btn-secondary">
                    <ExternalLink {...ICON_SM} />
                    เปิดหน้าแขก
                  </a>
                )}
              </div>
              {rsvpUrl && (
                <div className="space-y-1">
                  <p className="text-sm text-gray-700">ลิงก์ตอบรับแบบเปิด: <span className="break-all">{rsvpUrl}</span></p>
                  <button type="button" className="btn-secondary" onClick={() => void copy(rsvpUrl, 'ลิงก์ตอบรับ')}>
                    <Copy {...ICON_SM} />
                    คัดลอกลิงก์ตอบรับ
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      <StatusControl onDone={t => setToast({ ok: true, text: t })} />

      <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="seat-stats-h">
        <h2 id="seat-stats-h" className="section-title">
          <BarChart3 {...ICON_SM} />
          ตัวเลขสรุป
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="แขก (ไม่นับที่ตอบไม่มา)" value={`${stats.people} คน`} sub={`ผู้ใหญ่ ${stats.adults} · เด็ก ${stats.kids}`} />
          <Stat label="จัดโต๊ะแล้ว" value={`${pct}%`} sub={`${stats.assignedPeople} จาก ${seatable} คน · ยังไม่มีโต๊ะ ${stats.unassignedPeople} คน`} pct={pct} />
          <Stat label="โต๊ะ" value={`${stats.tables} โต๊ะ`} sub={`${stats.seats} ที่ · ใช้ ${stats.seated} · ว่าง ${stats.free}`} />
          <Stat label="เช็คอินแล้ว" value={`${stats.checkedPeople} คน`} sub={`${stats.checkedParties} รายชื่อ · walk-in ${stats.walkins} รายชื่อ`} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="field-label">การตอบรับ</p>
            <ul className="space-y-1 text-sm">
              {RSVP_ORDER.map(r => (
                <li key={r} className="flex justify-between gap-2">
                  <span className="text-gray-700">{RSVP_LABEL[r]}</span>
                  <span className="font-medium text-gray-900">{stats.rsvp[r].people} คน</span>
                </li>
              ))}
              <li className="flex justify-between gap-2">
                <span className="text-gray-700">รอตรวจ (ตอบรับแบบเปิด)</span>
                <span className="font-medium text-gray-900">{stats.review} รายการ</span>
              </li>
            </ul>
          </div>
          <div>
            <p className="field-label">อาหารและความต้องการ (คนที่มา)</p>
            <ul className="space-y-1 text-sm">
              <li className="flex justify-between gap-2"><span className="text-gray-700">ไม่ทานหมู</span><span className="font-medium text-gray-900">{stats.noPork} คน</span></li>
              <li className="flex justify-between gap-2"><span className="text-gray-700">มังสวิรัติ</span><span className="font-medium text-gray-900">{stats.vegetarian} คน</span></li>
              <li className="flex justify-between gap-2"><span className="text-gray-700">แพ้อาหาร</span><span className="font-medium text-gray-900">{stats.allergy} คน</span></li>
              <li className="flex justify-between gap-2"><span className="text-gray-700">เก้าอี้เด็ก</span><span className="font-medium text-gray-900">{stats.highChair} ตัว</span></li>
              <li className="flex justify-between gap-2"><span className="text-gray-700">VIP</span><span className="font-medium text-gray-900">{stats.vip} คน</span></li>
            </ul>
          </div>
        </div>
      </section>

      <section className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <h2 className="section-title">
            <CopyPlus {...ICON_SM} />
            ทำสำเนางาน
          </h2>
          <p className="text-sm text-gray-600">สร้างงานใหม่จากผังและกลุ่มของงานนี้ (เลือกคัดลอกรายชื่อแขกได้)</p>
        </div>
        <Link href={`/seating/events/new?copy=${encodeURIComponent(event.id)}`} className="btn-secondary shrink-0">
          <CopyPlus {...ICON_SM} />
          ทำสำเนา
        </Link>
      </section>

      {after && <PostEvent event={event} parties={parties} groups={groups} onDone={t => setToast({ ok: true, text: t })} />}

      <DangerZone onDone={t => setToast({ ok: true, text: t })} />

      {editing && <EventInfoDialog onClose={() => setEditing(false)} onSaved={t => { setEditing(false); setToast({ ok: true, text: t }) }} />}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

function Stat({ label, value, sub, pct }: { label: string; value: string; sub: string; pct?: number }) {
  return (
    <div className="stat-card p-3">
      <p className="text-sm text-gray-600">{label}</p>
      <p className="text-xl font-bold text-gray-900"><CountUp text={value} /></p>
      {pct !== undefined && <GrowBar pct={pct} trackClass="h-1.5 bg-gray-150" barClass={pct >= 100 ? 'bg-green-500' : 'bg-brand-500'} />}
      <p className="text-xs text-gray-600 break-words">{sub}</p>
    </div>
  )
}
