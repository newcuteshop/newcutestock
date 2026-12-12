'use client'
// ===== ผังสถานที่: แก้ข้อมูลผัง (ชื่อ ที่อยู่ ลิงก์แผนที่ หมายเหตุ) — ล็อกเวอร์ชันด้วย updated_at ล่าสุดที่เครื่องนี้รู้ =====
import { useMemo, useRef, useState } from 'react'
import { Loader2, Pencil } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { httpsLower, parseSeatVenue, type SeatVenue } from '@/lib/seating'
import { saveRecord, seatRpc } from '@/components/seating/rpc'

export default function VenueInfoDialog({ venue, onSaved, onClose }: { venue: SeatVenue; onSaved: (v: SeatVenue) => void; onClose: () => void }) {
  const sb = useMemo(() => createClient(), [])
  const [name, setName] = useState(venue.name)
  const [address, setAddress] = useState(venue.address ?? '')
  const [mapUrl, setMapUrl] = useState(venue.map_url ?? '')
  const [note, setNote] = useState(venue.note ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [warn, setWarn] = useState('')
  const busyRef = useRef(false)
  const unsure = useRef(false)

  async function save() {
    if (busyRef.current) return
    const n = name.trim()
    if (!n) { setErr('กรุณาใส่ชื่อผังสถานที่'); return }
    // 12/12/2569: "Https://" → "https://" (ฐานข้อมูลรับเฉพาะตัวเล็ก — เดิมช่องนี้ผ่านแต่บันทึกไม่ได้)
    const url = httpsLower(mapUrl)
    if (url && !/^https:\/\//i.test(url)) { setErr('ลิงก์แผนที่ต้องขึ้นต้นด้วย https://'); return }
    busyRef.current = true
    setBusy(true)
    setErr('')
    setWarn('')
    const want = { name: n, address: address.trim() || null, map_url: url || null, note: note.trim() || null }
    const out = await saveRecord<SeatVenue>({
      sb,
      fn: 'seat_save_venue',
      args: { p: { id: venue.id, updated_at: venue.updated_at, ...want } },
      parse: parseSeatVenue,
      wasUnsure: unsure.current,
      reload: async () => {
        const r = await seatRpc(sb, 'seat_get_venue', { p_id: venue.id })
        return r.ok ? parseSeatVenue(r.data) : null
      },
      matches: v => v.name === want.name && v.address === want.address && v.map_url === want.map_url && v.note === want.note,
    })
    busyRef.current = false
    setBusy(false)
    if (out.status === 'ok') { unsure.current = false; onSaved(out.value); onClose(); return }
    if (out.status === 'unsure') { unsure.current = true; setWarn(out.message); return }
    setErr(out.conflict ? 'ผังนี้เพิ่งถูกบันทึก (อาจเป็นการบันทึกผังอัตโนมัติ) — รอให้ขึ้น "บันทึกแล้ว" แล้วกดบันทึกอีกครั้ง' : out.message)
  }

  return (
    <DialogShell
      title="ข้อมูลผังสถานที่"
      icon={<Pencil {...ICON} />}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone="warn" text={warn} />
          <DialogMessage tone="err" text={err} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={busy}>
              {busy && <Loader2 {...ICON_SM} className="animate-spin" />}บันทึก
            </button>
          </div>
        </>
      }
    >
      <div>
        <label className="field-label" htmlFor="vi-name">ชื่อผัง</label>
        <input id="vi-name" className="input" maxLength={120} value={name} onChange={e => setName(e.target.value)} />
      </div>
      <div>
        <label className="field-label" htmlFor="vi-addr">ที่อยู่สถานที่</label>
        <textarea id="vi-addr" className="input min-h-[72px]" maxLength={300} value={address} onChange={e => setAddress(e.target.value)} />
      </div>
      <div>
        <label className="field-label" htmlFor="vi-map">ลิงก์แผนที่ (Google Maps)</label>
        <input id="vi-map" className="input" inputMode="url" maxLength={500} value={mapUrl} onChange={e => setMapUrl(e.target.value)} placeholder="https://" />
      </div>
      <div>
        <label className="field-label" htmlFor="vi-note">หมายเหตุ (ทีมงานเห็นเท่านั้น)</label>
        <textarea id="vi-note" className="input min-h-[88px]" maxLength={2000} value={note} onChange={e => setNote(e.target.value)} />
      </div>
    </DialogShell>
  )
}
