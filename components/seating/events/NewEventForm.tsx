'use client'
// ฟอร์มสร้างงาน (seat_create_event) — ตั้งใจให้เสร็จในไม่ถึง 1 นาที:
//   ชื่อบ่าวสาว 2 ช่อง (& คั่น) → วันงาน (+ พ.ศ. ใต้ช่อง) → เวลา → เริ่มจาก: ผังร้าน (ผังตั้งต้นของร้านเลือกไว้ก่อน) / ห้องเปล่า / คัดลอกงานเดิม
//   ชื่อ/ที่อยู่/ลิงก์แผนที่ของสถานที่เติมจากผังร้านให้เอง (แก้ได้)
// - client_id เดิมทุกครั้งที่กดซ้ำ (เน็ตหลุดแล้วกดใหม่ = ได้งานเดิม ไม่เกิดงานซ้ำ) ; สำเร็จ → ไปแท็บผังของงานใหม่
//   12/12/2569 (ผลตรวจรอบ 3): กดครั้งก่อนไม่รู้ผล แล้วแก้ชื่อ/วัน/เวลา/สถานที่/ผังเริ่มต้นก่อนกดใหม่ → ฐานข้อมูลตอบ "สร้างไว้แล้ว"
//   ด้วยข้อมูลครั้งก่อน (already_saved) — เดิมพาไปหน้างานเงียบๆ ที่แก้ทีหลังหายโดยไม่รู้ตัว ; ตอนนี้เทียบก่อน ไม่ตรง = บอกว่าช่องไหน
//   ยังไม่ถูกบันทึก + ปุ่มเปิดงานที่สร้างไว้ (ไม่สร้างงานใหม่ซ้ำ — ใช้ client_id เดิมเหมือนเดิม)
// - fix-15: เริ่มจากผังร้าน (ผู้จัดการ) = ผูกผังของงานกับผังร้านไว้เป็นค่าเริ่มต้น (แก้ฝั่งไหน อีกฝั่งเปลี่ยนตาม — เอาติ๊กออกได้)
//   ผังร้านผูกได้ทีละงาน → บอกก่อนกดว่างานไหนจะเลิกผูก ; สร้างแล้วงานอื่นถูกเลิกผูกจริง → ฝากข้อความให้แท็บผังของงานใหม่ (sessionStorage)
import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import { AlertTriangle, CalendarPlus, Link2, Loader2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { DialogMessage } from '@/components/rental/booking/DialogShell'
import { createClient } from '@/lib/supabase/client'
import { formatThaiDate, formatThaiDayLong, isDayKey } from '@/lib/format'
import { newUuid } from '@/lib/products'
import { coupleTitle, httpsLower, parseSeatEvent, parseSeatEventBrief, seatLinkFlashKey, type SeatEventBrief, type SeatEventSummary, type SeatVenue } from '@/lib/seating'
import LayoutSvg from '@/components/seating/map/LayoutSvg'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import CoupleNamesField from './CoupleNamesField'
import { alreadyCreatedNote } from './eventHelpers'
import { UnitBox, UnitSr, unitInputClass } from '@/components/seating/editor/fields'

type Source = 'venue' | 'blank' | 'copy'

const briefLine = (e: SeatEventBrief) => `${coupleTitle(e)}${e.event_date ? ` (${formatThaiDate(e.event_date)})` : ''}`

export default function NewEventForm({
  venues, events, copyId, today, loadError, canManage = false,
}: {
  venues: SeatVenue[]
  events: SeatEventSummary[]
  copyId: string | null
  today: string
  loadError: string | null
  /** ผู้จัดการ = ผูกผังกับผังร้านได้ (fix-15) */
  canManage?: boolean
}) {
  const router = useRouter()
  const sb = useMemo(() => createClient(), [])
  const sortedVenues = useMemo(() => venues.slice().sort((a, b) => Number(b.is_seed) - Number(a.is_seed)), [venues])
  const copyOk = !!copyId && events.some(e => e.id === copyId)
  const firstVenue = sortedVenues[0] ?? null

  const [name1, setName1] = useState('')
  const [name2, setName2] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [source, setSource] = useState<Source>(copyOk ? 'copy' : firstVenue ? 'venue' : 'blank')
  const [venueId, setVenueId] = useState<string | null>(firstVenue?.id ?? null)
  const [roomW, setRoomW] = useState('30')
  const [roomD, setRoomD] = useState('20')
  const [copyFrom, setCopyFrom] = useState<string>(copyOk && copyId ? copyId : events[0]?.id ?? '')
  const [copyGuests, setCopyGuests] = useState(false)
  const [linkVenue, setLinkVenue] = useState(true)
  const [place, setPlace] = useState(() => ({
    name: firstVenue && !copyOk ? firstVenue.name : '',
    address: firstVenue && !copyOk ? firstVenue.address ?? '' : '',
    map: firstVenue && !copyOk ? firstVenue.map_url ?? '' : '',
  }))
  const [placeTouched, setPlaceTouched] = useState(false)
  const [err, setErr] = useState<{ field?: string; text: string; tone: 'err' | 'warn' } | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const clientId = useRef(newUuid())
  // 12/12/2569: ข้อมูลที่เคยส่งด้วย client_id นี้แล้วไม่รู้ผล + งานที่สร้างไว้แล้วแต่ข้อมูลไม่ตรงกับที่แก้ทีหลัง
  const sentRef = useRef<Record<string, unknown>[]>([])
  const [already, setAlready] = useState<{ id: string; text: string } | null>(null)

  function pickVenue(v: SeatVenue) {
    setVenueId(v.id)
    if (!placeTouched) setPlace({ name: v.name, address: v.address ?? '', map: v.map_url ?? '' })
  }

  function pickSource(s: Source) {
    setSource(s)
    if (placeTouched) return
    if (s === 'venue') {
      const v = sortedVenues.find(x => x.id === venueId)
      setPlace(v ? { name: v.name, address: v.address ?? '', map: v.map_url ?? '' } : { name: '', address: '', map: '' })
    } else if (s === 'copy') {
      const ev = events.find(e => e.id === copyFrom)
      setPlace({ name: ev?.venue_name ?? '', address: '', map: '' })
    } else {
      setPlace({ name: '', address: '', map: '' })
    }
  }

  function editPlace(k: 'name' | 'address' | 'map', v: string) {
    setPlaceTouched(true)
    setPlace(p => ({ ...p, [k]: v }))
  }

  async function submit() {
    if (busyRef.current) return
    if (!name1.trim() || !name2.trim()) { setErr({ field: 'couple', text: 'กรุณาใส่ชื่อบ่าวสาวทั้ง 2 ช่อง', tone: 'err' }); return }
    if (!isDayKey(date)) { setErr({ field: 'date', text: 'กรุณาเลือกวันงาน', tone: 'err' }); return }
    if (place.map.trim() && !/^https:\/\//i.test(place.map.trim())) { setErr({ field: 'map', text: 'ลิงก์แผนที่ต้องขึ้นต้นด้วย https://', tone: 'err' }); return }
    const p: Record<string, unknown> = {
      client_id: clientId.current,
      name1: name1.trim(), name2: name2.trim(),
      event_date: date, start_time: time || null,
    }
    if (source === 'venue') {
      if (!venueId) { setErr({ text: 'เลือกผังสถานที่ก่อน', tone: 'err' }); return }
      p.venue_id = venueId
      p.layout_linked = canManage && linkVenue
    } else if (source === 'copy') {
      if (!copyFrom) { setErr({ text: 'เลือกงานที่จะคัดลอกก่อน', tone: 'err' }); return }
      p.copy_from_event_id = copyFrom
      p.copy_guests = copyGuests
    } else {
      const w = Number(roomW)
      const d = Number(roomD)
      if (!(w >= 2 && w <= 300 && d >= 2 && d <= 300)) { setErr({ text: 'ขนาดห้องต้องอยู่ระหว่าง 2–300 เมตร', tone: 'err' }); return }
      p.room_w = w
      p.room_d = d
    }
    // คัดลอกงานเดิม: ไม่ส่งช่องสถานที่ที่ไม่ได้แก้ → ใช้ของงานต้นแบบ
    if (source !== 'copy' || placeTouched) {
      p.venue_name = place.name.trim() || null
      p.venue_address = place.address.trim() || null
      p.map_url = place.map.trim() ? httpsLower(place.map) : null // 12/12/2569: "Https://" → "https://" (ฐานข้อมูลรับเฉพาะตัวเล็ก)
    }

    busyRef.current = true
    setBusy(true)
    setErr(null)
    setAlready(null)
    try {
      const res = await seatRpc(sb, 'seat_create_event', { p })
      if (!res.ok) {
        // ไม่รู้ผล = อาจสร้างงานแล้วด้วยข้อมูลชุดนี้ (จำไว้เทียบตอนกดใหม่)
        if (!res.answered) sentRef.current.push(p)
        setErr(res.answered ? { text: seatErrorText(res.error), tone: 'err' } : { text: UNSURE_MSG, tone: 'warn' })
        return
      }
      const ev = parseSeatEvent(res.data)
      if (!ev) {
        setErr({ text: 'สร้างงานแล้วแต่อ่านผลไม่ได้ — เปิดรายการงานเพื่อดูงานใหม่', tone: 'warn' })
        return
      }
      // 12/12/2569: สร้างไว้แล้วตั้งแต่ครั้งก่อน + ข้อมูลไม่ตรงกับที่แก้ทีหลัง → บอกก่อน ไม่พาไปหน้างานเงียบๆ
      if ((res.data as { already_saved?: unknown } | null)?.already_saved === true) {
        const note = alreadyCreatedNote(ev, p, sentRef.current)
        if (note) { setAlready({ id: ev.id, text: note }); return }
      }
      const unlinked = parseSeatEventBrief((res.data as { unlinked_event?: unknown } | null)?.unlinked_event)
      if (ev.layout_linked || unlinked) {
        try {
          window.sessionStorage.setItem(seatLinkFlashKey(ev.id), ev.layout_linked
            ? `สร้างงานแล้ว และผูกผังกับผังสถานที่ "${ev.layout_venue_name ?? ''}" ไว้${unlinked ? ` — งาน ${briefLine(unlinked)} เลิกผูกแล้ว (ผังของงานนั้นไม่หาย แต่จะแก้ผังไม่ได้จนกว่าจะผูกใหม่)` : ''}`
            : `สร้างงานแล้ว (ไม่ผูกผัง)`)
        } catch {
          // sessionStorage ใช้ไม่ได้ — ข้ามข้อความฝาก (แถบสถานะในแท็บผังยังบอกการผูกอยู่)
        }
      }
      router.push(`/seating/events/${encodeURIComponent(ev.id)}?tab=layout`)
      router.refresh()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const SOURCES: { key: Source; label: string }[] = [
    { key: 'venue', label: 'ผังสถานที่' },
    { key: 'blank', label: 'ห้องเปล่า' },
    { key: 'copy', label: 'คัดลอกจากงานเดิม' },
  ]

  return (
    <form
      className="card max-w-3xl space-y-5 p-4 sm:p-6"
      onSubmit={e => { e.preventDefault(); void submit() }}
      noValidate
    >
      {loadError && (
        <p role="alert" className="alert-warn">
          <AlertTriangle {...ICON_SM} />
          <span className="min-w-0 break-words">โหลดผังสถานที่/งานเดิมไม่ครบ: {loadError}</span>
        </p>
      )}

      <CoupleNamesField
        name1={name1}
        name2={name2}
        onChange={(a, b) => { setName1(a); setName2(b) }}
        error={err?.field === 'couple' ? err.text : null}
        hint="แสดงบนหน้าแขกและป้ายที่พิมพ์ — ระบบใส่ & ให้เอง"
        disabled={busy}
        idBase="new-couple"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="new-date" className="field-label">วันงาน *</label>
          <input id="new-date" type="date" className="input" value={date} onChange={e => setDate(e.target.value)} disabled={busy}
            aria-invalid={err?.field === 'date' ? true : undefined} />
          <p className={clsx('mt-1 text-sm', err?.field === 'date' ? 'text-red-700' : 'text-gray-600')}>
            {err?.field === 'date' ? err.text : isDayKey(date) ? `${formatThaiDayLong(date)} (${formatThaiDate(date)})${date < today ? ' — วันที่ผ่านมาแล้ว' : ''}` : 'เลือกวันจากปฏิทิน'}
          </p>
        </div>
        <div>
          <label htmlFor="new-time" className="field-label">เวลาเริ่มงาน</label>
          <input id="new-time" type="time" className="input" value={time} onChange={e => setTime(e.target.value)} disabled={busy} />
        </div>
      </div>

      <fieldset className="space-y-3">
        <legend className="field-label">เริ่มผังจาก</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1" role="group" aria-label="เริ่มผังจาก">
          {SOURCES.map(s => (
            <button
              key={s.key}
              type="button"
              className="chip-toggle lift-hover lift-seg min-w-0 whitespace-normal px-2 text-center leading-tight"
              aria-pressed={source === s.key}
              onClick={() => pickSource(s.key)}
              disabled={busy}
            >
              {s.label}
            </button>
          ))}
        </div>

        {source === 'venue' && (
          sortedVenues.length === 0 ? (
            <p className="text-sm text-gray-600">{canManage ? 'ยังไม่มีผังสถานที่ — สร้างผังที่เมนูผังสถานที่ก่อน' : 'ยังไม่มีผังสถานที่ — แจ้งผู้จัดการให้สร้างผังก่อน'}</p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label="ผังสถานที่">
              {sortedVenues.map(v => (
                <li key={v.id}>
                  <button
                    type="button"
                    className="choice h-full w-full !items-stretch !justify-start gap-2 p-2 text-left"
                    aria-pressed={venueId === v.id}
                    onClick={() => pickVenue(v)}
                    disabled={busy}
                  >
                    <span className="block overflow-hidden rounded-md border border-gray-200 bg-white">
                      <LayoutSvg doc={v.layout} ariaLabel={`ผัง ${v.name}`} showEntrance={false} showLabels={false} pxPerM={4} className="block h-28 w-full" />
                    </span>
                    <span className="block font-semibold break-words">{v.name}</span>
                    <span className="block text-xs text-gray-500">
                      {v.is_seed ? 'ผังตั้งต้นของร้าน · ' : ''}{v.tables} โต๊ะ · {v.seats} ที่นั่ง
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )
        )}

        {source === 'venue' && sortedVenues.length > 0 && (() => {
          const sel = sortedVenues.find(v => v.id === venueId) ?? null
          if (!canManage) {
            return <p className="field-hint">ผังของงานคัดลอกจากผังสถานที่ — ถ้าต้องแก้ผัง ให้แจ้งผู้จัดการ (ผู้จัดการผูกให้งานเปลี่ยนตามได้ในแท็บผังภาพรวมงาน)</p>
          }
          return (
            <div className="space-y-2">
              <label className="flex min-h-[44px] items-center gap-3 text-sm text-gray-800">
                <input type="checkbox" className="h-5 w-5 shrink-0" checked={linkVenue} onChange={e => setLinkVenue(e.target.checked)} disabled={busy} />
                <span className="min-w-0">
                  <Link2 {...ICON_SM} className="mr-1 inline-block align-[-3px]" aria-hidden="true" />
                  ผูกผังของงานกับผังสถานที่นี้ — แก้ผังที่เมนูผังสถานที่ แล้วงานนี้เปลี่ยนตามทันที
                </span>
              </label>
              {linkVenue && sel?.linked_event && (
                <p className="alert-warn text-sm">
                  ผังสถานที่นี้ผูกกับงาน {briefLine(sel.linked_event)} อยู่ — ผังสถานที่ผูกได้ทีละงาน สร้างงานนี้แล้วงานนั้นจะเลิกผูก (ผังของงานนั้นไม่หาย แต่จะแก้ผังไม่ได้จนกว่าจะผูกใหม่) ถ้าไม่ต้องการ ให้เอาติ๊กออก
                </p>
              )}
            </div>
          )
        })()}

        {source === 'blank' && (
          <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
            <div>
              <label htmlFor="new-w" className="field-label">กว้าง<UnitSr unit="m" /></label>
              <UnitBox unit="m">
                <input id="new-w" className={unitInputClass('m')} inputMode="decimal" value={roomW} onChange={e => setRoomW(e.target.value)} disabled={busy} />
              </UnitBox>
            </div>
            <div>
              <label htmlFor="new-d" className="field-label">ลึก<UnitSr unit="m" /></label>
              <UnitBox unit="m">
                <input id="new-d" className={unitInputClass('m')} inputMode="decimal" value={roomD} onChange={e => setRoomD(e.target.value)} disabled={busy} />
              </UnitBox>
            </div>
          </div>
        )}

        {source === 'copy' && (
          events.length === 0 ? (
            <p className="text-sm text-gray-600">ยังไม่มีงานเดิมให้คัดลอก</p>
          ) : (
            <div className="space-y-2">
              <label htmlFor="new-copy" className="field-label">งานต้นแบบ</label>
              <select
                id="new-copy"
                className="input"
                value={copyFrom}
                onChange={e => {
                  const id = e.target.value
                  setCopyFrom(id)
                  if (!placeTouched) setPlace({ name: events.find(x => x.id === id)?.venue_name ?? '', address: '', map: '' })
                }}
                disabled={busy}
              >
                {events.map(e => (
                  <option key={e.id} value={e.id}>{coupleTitle(e)} · {formatThaiDate(e.event_date)}</option>
                ))}
              </select>
              <label className="flex min-h-[44px] items-center gap-3 text-sm text-gray-800">
                <input type="checkbox" className="h-5 w-5 shrink-0" checked={copyGuests} onChange={e => setCopyGuests(e.target.checked)} disabled={busy} />
                คัดลอกรายชื่อแขกด้วย (ไม่รวมโต๊ะ/การตอบรับ/เช็คอิน)
              </label>
            </div>
          )
        )}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="field-label">สถานที่จัดงาน</legend>
        {source === 'copy' && !placeTouched && <p className="field-hint -mt-1">ไม่แก้ = ใช้ชื่อ/ที่อยู่/แผนที่ของงานต้นแบบ</p>}
        <div>
          <label htmlFor="new-place" className="field-label">ชื่อสถานที่</label>
          <input id="new-place" className="input" value={place.name} maxLength={120} onChange={e => editPlace('name', e.target.value)} disabled={busy} />
        </div>
        <div>
          <label htmlFor="new-addr" className="field-label">ที่อยู่</label>
          <input id="new-addr" className="input" value={place.address} maxLength={300} onChange={e => editPlace('address', e.target.value)} disabled={busy} />
        </div>
        <div>
          <label htmlFor="new-map" className="field-label">ลิงก์แผนที่ (https://)</label>
          <input id="new-map" className="input" inputMode="url" value={place.map} maxLength={500} onChange={e => editPlace('map', e.target.value)} disabled={busy}
            aria-invalid={err?.field === 'map' ? true : undefined} />
        </div>
      </fieldset>

      {err && !['couple', 'date'].includes(err.field ?? '') && <DialogMessage tone={err.tone} text={err.text} />}
      {already && (
        <div className="space-y-2">
          <DialogMessage tone="warn" text={already.text} />
          <button type="button" className="btn-secondary w-full sm:w-auto"
            onClick={() => { router.push(`/seating/events/${encodeURIComponent(already.id)}?tab=summary`); router.refresh() }}>
            เปิดงานที่สร้างไว้
          </button>
        </div>
      )}

      <div className="flex justify-end border-t border-gray-150 pt-4">
        <button type="submit" className="btn-primary w-full sm:w-auto sm:min-w-[12rem]" disabled={busy}>
          {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <CalendarPlus {...ICON_SM} />}
          {busy ? 'กำลังสร้าง...' : 'สร้างงาน'}
        </button>
      </div>
    </form>
  )
}
