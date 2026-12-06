'use client'
// ===== ตัวแก้ผัง (งาน): ใช้ผังสถานที่ต้นแบบแทนผังของงานนี้ — เลือกผัง (การ์ด+รูปย่อ) → ดูตัวอย่าง → seat_apply_venue =====
// โต๊ะรหัสเดียวกับผังเดิม = แขกยังนั่งโต๊ะเดิม ; โต๊ะที่หายไปแต่มีแขก → ถามยืนยันก่อน (unassign_required)
// ต้องไม่มีที่แก้ค้าง (บันทึกผังให้เสร็จก่อน) ; สำเร็จแล้ว ตัวแก้ใส่ผังใหม่เป็น 1 ขั้น (กดย้อนกลับ = บันทึกผังเดิมกลับ)
import { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Loader2, Map as MapIcon } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { formatThaiDate } from '@/lib/format'
import { parseSeatList, parseSeatVenue, tablesOf, type LayoutDoc, type SeatParty, type SeatVenue } from '@/lib/seating'
import { isLayoutConflict, seatClearRequired, seatErrorText, seatRpc, unassignChairs, unassignRequired, UNSURE_MSG } from '@/components/seating/rpc'
import { VenueThumb } from '@/components/seating/venues/VenueCard'

export default function ApplyVenueDialog({
  eventId, getRev, clean, partiesByTable, onApplied, onRecheck, onClose,
}: {
  eventId: string
  getRev: () => number
  /** ตัวแก้ไม่มีที่แก้ค้าง */
  clean: boolean
  partiesByTable: ReadonlyMap<string, readonly SeatParty[]>
  onApplied: (doc: LayoutDoc, rev: number, savedAt: string) => void
  /** ไม่รู้ผล → โหลดข้อมูลงานใหม่ */
  onRecheck: () => void
  onClose: () => void
}) {
  const sb = useMemo(() => createClient(), [])
  const [venues, setVenues] = useState<SeatVenue[] | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [confirmN, setConfirmN] = useState<number | null>(null)
  // fix-14: chairs = เก้าอี้ที่แขกเลือกไว้ไม่มีในผังใหม่ (แขกยังอยู่โต๊ะเดิม แต่ที่นั่งถูกล้าง)
  const [confirmKind, setConfirmKind] = useState<'tables' | 'chairs'>('tables')
  const [confirmChairs, setConfirmChairs] = useState(0)
  const busyRef = useRef(false)

  useEffect(() => {
    let alive = true
    void seatRpc(sb, 'seat_list_venues', { p_include_archived: false }).then(res => {
      if (!alive) return
      if (res.ok) setVenues(parseSeatList(res.data, parseSeatVenue))
      else setLoadErr(seatErrorText(res.error))
    })
    return () => { alive = false }
  }, [sb])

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
      const d = res.data as { rev?: unknown; saved_at?: unknown } | null
      const rev = Number(d?.rev)
      if (Number.isFinite(rev)) {
        onApplied(venue.layout, rev, typeof d?.saved_at === 'string' ? d.saved_at : '')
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

  return (
    <DialogShell
      title="ใช้ผังสถานที่"
      subtitle="แทนผังของงานนี้ด้วยผังต้นแบบ (แก้ต่อได้ และกดย้อนกลับได้)"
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
                {busy && <Loader2 {...ICON_SM} className="animate-spin" />}{confirmKind === 'chairs' ? `ใช้ผังนี้ และล้างที่นั่งของแขก ${confirmN} กลุ่ม` : <>ใช้ผังนี้ และย้ายแขก {confirmN} กลุ่มไป &quot;ยังไม่มีโต๊ะ&quot;</>}
              </button>
            ) : (
              <button type="button" className="btn-primary" disabled={busy || !venue || !clean} onClick={() => void apply(false)}>
                {busy && <Loader2 {...ICON_SM} className="animate-spin" />}ใช้ผังนี้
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
                <span className="block font-semibold text-gray-900 break-words">{v.name}</span>
                <span className="block text-xs text-gray-600">{`โต๊ะ ${v.tables} · ที่นั่ง ${v.seats} · แก้ล่าสุด ${formatThaiDate(v.updated_at)}`}</span>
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
        </section>
      )}
    </DialogShell>
  )
}
