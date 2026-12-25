'use client'
// ===== ตัวแก้ผัง (งาน): ใช้ผังสถานที่ต้นแบบแทนผังของงานนี้ — เลือกผัง (การ์ด+รูปย่อ) → ดูตัวอย่าง → seat_apply_venue =====
// โต๊ะรหัสเดียวกับผังเดิม = แขกยังนั่งโต๊ะเดิม ; โต๊ะที่หายไปแต่มีแขก → ถามยืนยันก่อน (unassign_required)
// ต้องไม่มีที่แก้ค้าง (บันทึกผังให้เสร็จก่อน)
// fix-15: ผู้จัดการ (งานยังไม่ปิด) ใช้ผัง = ผูกไว้ด้วย (แก้ฝั่งไหน อีกฝั่งเปลี่ยนตาม) — ผังนั้นผูกกับงานอื่นอยู่ = บอกก่อนว่างานนั้นจะเลิกผูก
//   ผูกแล้ว ตัวแก้ล้างประวัติย้อนกลับ (กันกดย้อนกลับแล้วผังเดิมไปทับผังสถานที่) ; ไม่ผูก = ใส่ผังใหม่เป็น 1 ขั้น (กดย้อนกลับได้เหมือนเดิม)
//   ตัวแก้ใช้ "ผังที่ฐานข้อมูลบันทึกจริง" (seat_apply_venue ตอบ layout — อ่านผังสถานที่ล่าสุดตอนกด) ไม่ใช่สำเนาที่โหลดไว้ตอนเปิดหน้าต่าง
//   (อีกเครื่องแก้ผังสถานที่ระหว่างหน้าต่างเปิดอยู่ → สำเนาเก่า ถ้าใช้สำเนาแล้วบันทึกต่อ ผังของอีกเครื่องจะหายจากทั้งงานและผังสถานที่)
//   ผังสถานที่ที่เก็บถาวรแล้ว: แสดงเฉพาะผังที่งานนี้ใช้อยู่/ผูกอยู่ (ติดป้าย "เก็บแล้ว") — ผูกกลับได้โดยไม่ต้องคืนผังก่อน
import { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Loader2, Map as MapIcon } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { formatThaiDate } from '@/lib/format'
import { coupleTitle, parseLayoutDoc, parseSeatEventBrief, parseSeatList, parseSeatVenue, tablesOf, type LayoutDoc, type SeatEventBrief, type SeatParty, type SeatVenue } from '@/lib/seating'
import { isLayoutConflict, seatClearRequired, seatErrorText, seatRpc, unassignChairs, unassignRequired, UNSURE_MSG } from '@/components/seating/rpc'
import { VenueThumb } from '@/components/seating/venues/VenueCard'

/** ผลของการใช้ผังสถานที่ (fix-15) — linked = ผูกไว้แล้ว ; unlinked = งานที่เคยผูกกับผังนั้นและถูกเลิกผูก */
export interface ApplyVenueOutcome { linked: boolean; unlinked: SeatEventBrief | null; venueName: string }

export function briefText(e: SeatEventBrief): string {
  return `${coupleTitle(e)}${e.event_date ? ` (${formatThaiDate(e.event_date)})` : ''}`
}

export default function ApplyVenueDialog({
  eventId, getRev, clean, partiesByTable, canLink, initialVenueId = null, linkedVenueId = null, onApplied, onRecheck, onClose,
}: {
  eventId: string
  getRev: () => number
  /** ตัวแก้ไม่มีที่แก้ค้าง */
  clean: boolean
  partiesByTable: ReadonlyMap<string, readonly SeatParty[]>
  /** ใช้ผังแล้วผูกไว้ด้วย (ผู้จัดการ + งานยังไม่ปิด/ไม่ได้ลบข้อมูล) */
  canLink: boolean
  /** เลือกผังนี้ไว้ก่อน (ปุ่ม "ใช้ผังสถานที่ล่าสุด + ผูกไว้") */
  initialVenueId?: string | null
  /** งานนี้ผูกกับผังสถานที่นี้อยู่ */
  linkedVenueId?: string | null
  onApplied: (doc: LayoutDoc, rev: number, savedAt: string, outcome: ApplyVenueOutcome) => void
  /** ไม่รู้ผล → โหลดข้อมูลงานใหม่ */
  onRecheck: () => void
  onClose: () => void
}) {
  const sb = useMemo(() => createClient(), [])
  const [venues, setVenues] = useState<SeatVenue[] | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [picked, setPicked] = useState<string | null>(initialVenueId)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [confirmN, setConfirmN] = useState<number | null>(null)
  // fix-14: chairs = เก้าอี้ที่แขกเลือกไว้ไม่มีในผังใหม่ (แขกยังอยู่โต๊ะเดิม แต่ที่นั่งถูกล้าง)
  const [confirmKind, setConfirmKind] = useState<'tables' | 'chairs'>('tables')
  const [confirmChairs, setConfirmChairs] = useState(0)
  const busyRef = useRef(false)

  useEffect(() => {
    let alive = true
    // รวมผังที่เก็บแล้วมาด้วย แต่แสดงเฉพาะผังที่งานนี้ใช้อยู่/ผูกอยู่ (ปุ่ม "ใช้ผังสถานที่ล่าสุด + ผูกไว้" เลือกผังนั้นไว้)
    void seatRpc(sb, 'seat_list_venues', { p_include_archived: true }).then(res => {
      if (!alive) return
      if (res.ok) {
        const list = parseSeatList(res.data, parseSeatVenue)
          .filter(v => !v.archived || v.id === initialVenueId || v.id === linkedVenueId)
        setVenues(list)
        // ผังที่เลือกไว้ก่อนถูกเก็บถาวร/ลบ → ให้เลือกเอง
        setPicked(p => (p && list.some(v => v.id === p) ? p : null))
      } else setLoadErr(seatErrorText(res.error))
    })
    return () => { alive = false }
  }, [sb, initialVenueId, linkedVenueId])

  const venue = venues?.find(v => v.id === picked) ?? null
  const lost = useMemo(() => {
    if (!venue) return 0
    const keep = new Set(tablesOf(venue.layout).map(t => t.id))
    let n = 0
    partiesByTable.forEach((ps, tid) => { if (!keep.has(tid)) n += ps.length })
    return n
  }, [venue, partiesByTable])

  async function apply(unassign: boolean) {
    if (!venue || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setErr('')
    const res = await seatRpc(sb, 'seat_apply_venue', { p_id: eventId, p_venue_id: venue.id, p_rev: getRev(), p_unassign_removed: unassign })
    busyRef.current = false
    setBusy(false)
    if (res.ok) {
      const d = res.data as { rev?: unknown; saved_at?: unknown; layout_linked?: unknown; unlinked_event?: unknown; layout?: unknown } | null
      const rev = Number(d?.rev)
      // ผังที่บันทึกจริง — ไม่มี/อ่านไม่ได้ = โหลดข้อมูลงานใหม่ (ห้ามใช้สำเนาในหน้าต่าง)
      const saved = d?.layout && typeof d.layout === 'object' && !Array.isArray(d.layout) ? parseLayoutDoc(d.layout) : null
      if (Number.isFinite(rev) && saved) {
        onApplied(saved, rev, typeof d?.saved_at === 'string' ? d.saved_at : '', {
          linked: d?.layout_linked === true,
          unlinked: parseSeatEventBrief(d?.unlinked_event),
          venueName: venue.name,
        })
        onClose()
        return
      }
      onRecheck()
      setErr('ใช้ผังแล้วแต่อ่านผลไม่ได้ — กำลังโหลดผังล่าสุด')
      return
    }
    if (res.answered) {
      const n = unassignRequired(res.error)
      if (n !== null) { setConfirmN(n); setConfirmKind('tables'); setConfirmChairs(unassignChairs(res.error)); return }
      const c = seatClearRequired(res.error)
      if (c !== null) { setConfirmN(c); setConfirmKind('chairs'); return }
      setErr(isLayoutConflict(res.error) ? 'ผังของงานนี้ถูกแก้จากเครื่องอื่น — ปิดหน้าต่างนี้ โหลดผังล่าสุดแล้วลองใหม่' : seatErrorText(res.error))
      return
    }
    onRecheck()
    setErr(UNSURE_MSG)
  }

  const otherLinked = canLink && venue?.linked_event && venue.linked_event.id !== eventId ? venue.linked_event : null
  const dropsLink = !canLink && !!linkedVenueId && !!venue && venue.id !== linkedVenueId
  return (
    <DialogShell
      title="ใช้ผังสถานที่"
      subtitle={canLink
        ? 'แทนผังของงานนี้ด้วยผังสถานที่ล่าสุด แล้วผูกไว้ — แก้ผังที่เมนูผังสถานที่ งานนี้เปลี่ยนตามทันที'
        : 'แทนผังของงานนี้ด้วยผังสถานที่ (คัดลอกมา ไม่ผูก — แก้ต่อได้ และกดย้อนกลับได้)'}
      icon={<MapIcon {...ICON} />}
      wide
      busy={busy}
      onClose={onClose}
      footer={
        <>
          {!clean && <DialogMessage tone="warn" text='ผังมีที่แก้ยังไม่ได้บันทึก — รอให้ขึ้น "บันทึกแล้ว" ก่อน' />}
          {confirmN !== null && (
            <DialogMessage tone="warn" text={confirmKind === 'chairs'
              ? `แขก ${confirmN} กลุ่มเลือกที่นั่งที่ไม่มีในผังใหม่ — ที่นั่งจะถูกล้าง (ยังอยู่โต๊ะเดิม)`
              : `แขก ${confirmN} กลุ่มนั่งโต๊ะที่ไม่มีในผังใหม่ — จะกลายเป็นยังไม่มีโต๊ะ${confirmChairs > 0 ? ` และแขก ${confirmChairs} กลุ่มต้องเลือกที่นั่งใหม่ (ยังอยู่โต๊ะเดิม)` : ''}`} />
          )}
          <DialogMessage tone="err" text={err} />
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            {confirmN !== null ? (
              <button type="button" className="btn-danger" disabled={busy || !clean} onClick={() => void apply(true)}>
                {busy && <Loader2 {...ICON_SM} className="animate-spin" />}{canLink ? 'ใช้ผังนี้ + ผูกไว้' : 'ใช้ผังนี้'}{confirmKind === 'chairs' ? ` และล้างที่นั่งของแขก ${confirmN} กลุ่ม` : <> และย้ายแขก {confirmN} กลุ่มไป &quot;ยังไม่มีโต๊ะ&quot;</>}
              </button>
            ) : (
              <button type="button" className="btn-primary" disabled={busy || !venue || !clean} onClick={() => void apply(false)}>
                {busy && <Loader2 {...ICON_SM} className="animate-spin" />}{canLink ? 'ใช้ผังนี้ + ผูกไว้' : 'ใช้ผังนี้'}
              </button>
            )}
          </div>
        </>
      }
    >
      {loadErr && <DialogMessage tone="err" text={loadErr} />}
      {!venues && !loadErr && <p className="text-sm text-gray-600">กำลังโหลดผังสถานที่…</p>}
      {venues && venues.length === 0 && <p className="text-sm text-gray-600">ยังไม่มีผังสถานที่</p>}
      {venues && venues.length > 0 && (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {venues.map(v => (
            <li key={v.id}>
              <button
                type="button"
                aria-pressed={picked === v.id}
                onClick={() => { setPicked(v.id); setConfirmN(null); setErr('') }}
                className={clsx('card w-full space-y-2 p-2.5 text-left', picked === v.id ? 'border-brand-500 bg-brand-50' : 'hover:border-gray-300')}
              >
                <VenueThumb venue={v} className="h-28" />
                <span className="block font-semibold text-gray-900 break-words">
                  {v.name}{v.archived && <span className="chip ml-2 align-middle">เก็บแล้ว</span>}
                </span>
                <span className="block text-xs text-gray-600">{`โต๊ะ ${v.tables} · ที่นั่ง ${v.seats} · แก้ล่าสุด ${formatThaiDate(v.updated_at)}`}</span>
                {v.linked_event && (
                  <span className="block text-xs font-semibold text-brand-700">
                    {v.linked_event.id === eventId ? 'ผูกกับงานนี้อยู่' : `ผูกกับงาน ${coupleTitle(v.linked_event)}`}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {venue && (
        <section className="space-y-2" aria-label="ตัวอย่างผังที่เลือก">
          <p className="field-label">ตัวอย่าง: {venue.name}</p>
          <VenueThumb venue={venue} className="h-64" detail />
          <p className="text-sm text-gray-700">
            {lost > 0 ? `แขก ${lost} กลุ่มนั่งโต๊ะที่ไม่มีในผังนี้ — จะต้องจัดโต๊ะใหม่` : 'แขกที่จัดโต๊ะไว้แล้วยังอยู่โต๊ะเดิม (หรือยังไม่มีแขกนั่ง)'}
          </p>
          {canLink && (
            <p className="text-sm text-gray-700">ผูกแล้ว: แก้ผังสถานที่ &quot;{venue.name}&quot; ที่เมนูผังสถานที่ งานนี้เปลี่ยนตามทันที</p>
          )}
          {otherLinked && (
            <p className="alert-warn text-sm">ผังนี้ผูกกับงาน {briefText(otherLinked)} อยู่ — ผังสถานที่ผูกได้ทีละงาน กดใช้แล้วงานนั้นจะเลิกผูก (ผังของงานนั้นไม่หาย แต่จะแก้ผังไม่ได้จนกว่าจะผูกใหม่)</p>
          )}
          {dropsLink && (
            <p className="alert-warn text-sm">งานนี้ผูกกับผังสถานที่อื่นอยู่ — ใช้ผังนี้แล้วจะเลิกผูก (ผังสถานที่เดิมไม่เปลี่ยน)</p>
          )}
        </section>
      )}
    </DialogShell>
  )
}
