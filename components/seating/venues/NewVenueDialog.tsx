'use client'
// ===== ผังสถานที่: สร้างผังใหม่ — ห้องเปล่า (กว้าง × ลึก) หรือคัดลอกจากผังอื่น =====
// ส่ง client_id เดิมทุกครั้งที่ลองซ้ำ (ฐานข้อมูลคืนผังเดิม ไม่สร้างซ้ำ) ; สำเร็จ → เปิดตัวแก้ผังนั้น
import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Plus } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { newUuid } from '@/lib/products'
import { emptyLayout, LAYOUT_LIMITS, parseSeatVenue, type SeatVenue } from '@/lib/seating'
import { seatErrorText, seatRpc } from '@/components/seating/rpc'
import { UnitBox, UnitSr, unitInputClass } from '@/components/seating/editor/fields'

export default function NewVenueDialog({ venues, onCreated, onClose }: { venues: SeatVenue[]; onCreated: (v: SeatVenue) => void; onClose: () => void }) {
  const router = useRouter()
  const sb = useMemo(() => createClient(), [])
  const clientId = useRef(newUuid())
  const busyRef = useRef(false)
  const [source, setSource] = useState<'blank' | 'copy'>('blank')
  const [name, setName] = useState('')
  const [w, setW] = useState('30')
  const [d, setD] = useState('20')
  const [from, setFrom] = useState(venues[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [warn, setWarn] = useState('')

  async function create() {
    if (busyRef.current) return
    const n = name.trim()
    if (!n) { setErr('กรุณาตั้งชื่อผังสถานที่'); return }
    const payload: Record<string, unknown> = { client_id: clientId.current, name: n }
    if (source === 'blank') {
      const ww = Number(w)
      const dd = Number(d)
      const L = LAYOUT_LIMITS
      if (!(ww >= L.roomMin && ww <= L.roomMax) || !(dd >= L.roomMin && dd <= L.roomMax)) {
        setErr(`กว้างและลึกต้องเป็น ${L.roomMin}–${L.roomMax} เมตร`)
        return
      }
      payload.layout = emptyLayout(ww, dd)
    } else {
      const src = venues.find(v => v.id === from)
      if (!src) { setErr('เลือกผังที่จะคัดลอก'); return }
      payload.layout = src.layout
      if (src.address) payload.address = src.address
      if (src.map_url) payload.map_url = src.map_url
      if (src.note) payload.note = src.note
    }
    busyRef.current = true
    setBusy(true)
    setErr('')
    setWarn('')
    const res = await seatRpc(sb, 'seat_save_venue', { p: payload })
    busyRef.current = false
    setBusy(false)
    if (res.ok) {
      const v = parseSeatVenue(res.data)
      if (v) {
        onCreated(v)
        router.push(`/seating/venues/${v.id}`)
        return
      }
      setErr('สร้างแล้วแต่อ่านผลไม่ได้ — โหลดหน้าใหม่เพื่อดูรายการ')
      return
    }
    if (res.answered) { setErr(seatErrorText(res.error)); return }
    setWarn('ไม่แน่ใจว่าสร้างแล้วหรือยัง (เน็ตหลุด) — กดสร้างอีกครั้งได้ ระบบไม่สร้างซ้ำ')
  }

  return (
    <DialogShell
      title="สร้างผังสถานที่ใหม่"
      icon={<Plus {...ICON} />}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone="warn" text={warn} />
          <DialogMessage tone="err" text={err} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-primary" onClick={() => void create()} disabled={busy}>
              {busy && <Loader2 {...ICON_SM} className="animate-spin" />}สร้างและเปิดแก้ไข
            </button>
          </div>
        </>
      }
    >
      <div>
        <label className="field-label" htmlFor="nv-name">ชื่อผังสถานที่</label>
        <input id="nv-name" className="input" maxLength={120} value={name} onChange={e => setName(e.target.value)} placeholder="เช่น ลานสนามหญ้า (งานกลางแจ้ง)" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={source === 'blank'} onClick={() => setSource('blank')}>ห้องเปล่า</button>
        <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={source === 'copy'} disabled={venues.length === 0} onClick={() => setSource('copy')}>คัดลอกจากผังอื่น</button>
      </div>
      {source === 'blank' ? (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label" htmlFor="nv-w">กว้าง<UnitSr unit="m" /></label>
            <UnitBox unit="m">
              <input id="nv-w" className={unitInputClass('m')} inputMode="decimal" value={w} onChange={e => setW(e.target.value)} />
            </UnitBox>
          </div>
          <div>
            <label className="field-label" htmlFor="nv-d">ลึก<UnitSr unit="m" /></label>
            <UnitBox unit="m">
              <input id="nv-d" className={unitInputClass('m')} inputMode="decimal" value={d} onChange={e => setD(e.target.value)} />
            </UnitBox>
          </div>
        </div>
      ) : (
        <div>
          <label className="field-label" htmlFor="nv-from">คัดลอกจาก</label>
          <select id="nv-from" className="input" value={from} onChange={e => setFrom(e.target.value)}>
            {venues.map(v => <option key={v.id} value={v.id}>{v.name}{v.archived ? ' (เก็บแล้ว)' : ''}</option>)}
          </select>
        </div>
      )}
    </DialogShell>
  )
}
