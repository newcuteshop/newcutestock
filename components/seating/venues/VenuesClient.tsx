'use client'
// ===== ผังสถานที่ (ผู้จัดการ): รายการผังต้นแบบ — ผังร้านตั้งต้นอยู่บนสุด แล้วเรียงแก้ล่าสุดก่อน =====
// การ์ด: แก้ไข · ทำสำเนา (สร้างผังใหม่จากผังนี้) · เก็บ/เลิกเก็บ · ลบ (ต้องใส่เหตุผล)
// แก้ผังต้นแบบ: งานที่ผูกกับผังนี้ (fix-15 — ผูกได้ทีละงาน) เปลี่ยนตาม ; งานอื่นมีผังของตัวเอง ไม่กระทบ
// เขียนผ่าน RPC เท่านั้น ; ทำสำเนาส่ง client_id เดิมจนกว่าจะรู้ผล ; ไม่รู้ผล → โหลดรายการใหม่แล้วบอกผู้ใช้
import { useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { newUuid } from '@/lib/products'
import { parseSeatList, parseSeatVenue, type SeatVenue } from '@/lib/seating'
import { seatErrorText, seatRpc, UNSURE_MSG } from '@/components/seating/rpc'
import { briefText } from '@/components/seating/editor/ApplyVenueDialog'
import VenueCard from './VenueCard'
import NewVenueDialog from './NewVenueDialog'

function sortVenues(list: SeatVenue[]): SeatVenue[] {
  return list.slice().sort((a, b) => (a.is_seed === b.is_seed ? (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0) : a.is_seed ? -1 : 1))
}

export default function VenuesClient({ venues: initial }: { venues: SeatVenue[] }) {
  const sb = useMemo(() => createClient(), [])
  const [venues, setVenues] = useState(() => sortVenues(initial))
  const [showArchived, setShowArchived] = useState(false)
  const [busy, setBusy] = useState<{ id: string; kind: 'copy' | 'archive' } | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<SeatVenue | null>(null)
  const [toast, setToast] = useToast()
  const busyRef = useRef(false)
  const copyIds = useRef(new Map<string, string>())

  const archivedCount = venues.filter(v => v.archived).length
  const shown = venues.filter(v => showArchived || !v.archived)

  const upsert = (v: SeatVenue) => setVenues(cur => sortVenues([v, ...cur.filter(x => x.id !== v.id)]))

  async function reload(): Promise<SeatVenue[] | null> {
    const res = await seatRpc(sb, 'seat_list_venues', { p_include_archived: true })
    if (!res.ok) return null
    const list = sortVenues(parseSeatList(res.data, parseSeatVenue))
    setVenues(list)
    return list
  }

  async function copy(v: SeatVenue) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy({ id: v.id, kind: 'copy' })
    let cid = copyIds.current.get(v.id)
    if (!cid) { cid = newUuid(); copyIds.current.set(v.id, cid) }
    const p: Record<string, unknown> = { client_id: cid, name: `สำเนา ${v.name}`.slice(0, 120), layout: v.layout }
    if (v.address) p.address = v.address
    if (v.map_url) p.map_url = v.map_url
    if (v.note) p.note = v.note
    const res = await seatRpc(sb, 'seat_save_venue', { p })
    busyRef.current = false
    setBusy(null)
    if (res.ok) {
      const nv = parseSeatVenue(res.data)
      copyIds.current.delete(v.id)
      if (nv) { upsert(nv); setToast({ ok: true, text: `ทำสำเนาแล้ว: ${nv.name}` }) }
      else void reload()
      return
    }
    if (res.answered) {
      copyIds.current.delete(v.id)
      setToast({ ok: false, text: seatErrorText(res.error) })
      return
    }
    void reload()
    setToast({ ok: false, text: 'ไม่แน่ใจว่าทำสำเนาแล้วหรือยัง (เน็ตหลุด) — กด "ทำสำเนา" อีกครั้งได้ ระบบไม่สร้างซ้ำ' })
  }

  async function toggleArchive(v: SeatVenue) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy({ id: v.id, kind: 'archive' })
    const res = await seatRpc(sb, 'seat_set_venue_archived', { p_id: v.id, p_archived: !v.archived })
    busyRef.current = false
    setBusy(null)
    if (res.ok) {
      const nv = parseSeatVenue(res.data)
      if (nv) upsert(nv)
      setToast({ ok: true, text: v.archived ? 'เลิกเก็บแล้ว' : 'เก็บผังแล้ว (ไม่แสดงตอนสร้างงาน)' })
      return
    }
    if (res.answered) { setToast({ ok: false, text: seatErrorText(res.error) }); return }
    const list = await reload()
    const now = list?.find(x => x.id === v.id)
    if (now && now.archived !== v.archived) setToast({ ok: true, text: now.archived ? 'เก็บผังแล้ว' : 'เลิกเก็บแล้ว' })
    else setToast({ ok: false, text: UNSURE_MSG })
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-title">ผังสถานที่</h1>
          <p className="page-subtitle">ผังต้นแบบสำหรับสร้างงาน — งานที่ผูกไว้เปลี่ยนตามเมื่อแก้ที่นี่ งานอื่นไม่กระทบ</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn-primary whitespace-nowrap" onClick={() => setCreating(true)}>
            <Plus {...ICON_SM} />สร้างผังใหม่
          </button>
        </div>
      </div>

      {archivedCount > 0 && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="chip-toggle lift-hover lift-tab" aria-pressed={showArchived} onClick={() => setShowArchived(v => !v)}>
            แสดงที่เก็บแล้ว ({archivedCount})
          </button>
        </div>
      )}

      {shown.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state-title">ยังไม่มีผังสถานที่</p>
          <p>กด &quot;สร้างผังใหม่&quot; เพื่อเริ่มจากห้องเปล่า</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {shown.map(v => (
            <VenueCard
              key={v.id}
              venue={v}
              busy={busy?.id === v.id ? busy.kind : null}
              onCopy={() => void copy(v)}
              onArchive={() => void toggleArchive(v)}
              onDelete={() => setDeleting(v)}
            />
          ))}
        </ul>
      )}

      {creating && <NewVenueDialog venues={venues} onCreated={upsert} onClose={() => setCreating(false)} />}
      {deleting && (
        <DeleteVenueDialog
          venue={deleting}
          onDone={() => {
            setVenues(cur => cur.filter(x => x.id !== deleting.id))
            setToast({ ok: true, text: `ลบผัง "${deleting.name}" แล้ว` })
            setDeleting(null)
          }}
          onReload={reload}
          onClose={() => setDeleting(null)}
        />
      )}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

function DeleteVenueDialog({
  venue, onDone, onReload, onClose,
}: {
  venue: SeatVenue
  onDone: () => void
  onReload: () => Promise<SeatVenue[] | null>
  onClose: () => void
}) {
  const sb = useMemo(() => createClient(), [])
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const busyRef = useRef(false)
  const r = reason.trim()

  async function del() {
    if (busyRef.current) return
    if (r.length < 2) { setErr('กรุณาระบุเหตุผลที่ลบ (อย่างน้อย 2 ตัวอักษร)'); return }
    busyRef.current = true
    setBusy(true)
    setErr('')
    const res = await seatRpc(sb, 'seat_delete_venue', { p_id: venue.id, p_reason: r })
    busyRef.current = false
    setBusy(false)
    if (res.ok) { onDone(); return }
    if (res.answered) { setErr(seatErrorText(res.error)); return }
    const list = await onReload()
    if (list && !list.some(x => x.id === venue.id)) { onDone(); return }
    setErr(UNSURE_MSG)
  }

  return (
    <DialogShell
      title={`ลบผัง "${venue.name}"`}
      subtitle="งานที่สร้างจากผังนี้ไปแล้วยังมีผังของตัวเองครบ ไม่ได้รับผลกระทบ"
      icon={<Trash2 {...ICON} />}
      tone="err"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone="err" text={err} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-danger" onClick={() => void del()} disabled={busy || r.length < 2}>ลบผังนี้</button>
          </div>
        </>
      }
    >
      {venue.linked_event && (
        <p className="alert-warn text-sm">งาน {briefText(venue.linked_event)} ที่ผูกอยู่จะเลิกผูก (ผังของงานยังอยู่ครบ)</p>
      )}
      {venue.is_seed && (
        <p className="alert-warn text-sm">นี่คือผังร้านตั้งต้นที่ติดมากับระบบ — ถ้าแก้ไว้แล้ว ทำสำเนาเก็บไว้ก่อนลบได้</p>
      )}
      <div>
        <label className="field-label" htmlFor="dv-reason">เหตุผลที่ลบ (บันทึกในประวัติ)</label>
        <textarea id="dv-reason" className="input min-h-[88px]" maxLength={300} value={reason} onChange={e => setReason(e.target.value)}
          placeholder="เช่น ผังซ้ำ / ร้านปรับพื้นที่ใหม่แล้ว" />
      </div>
    </DialogShell>
  )
}
