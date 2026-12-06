'use client'
// ===== ตัวแก้ผัง (งาน, ผู้จัดการ): เก็บผังของงานนี้เป็นผังสถานที่ — ผังใหม่ หรือทับผังเดิม (ล็อกเวอร์ชันของผังนั้น) =====
// ฐานข้อมูลใช้ผังที่บันทึกแล้วของงาน → ต้องไม่มีที่แก้ค้างก่อน
import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, Save } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { parseSeatList, parseSeatVenue, type SeatVenue } from '@/lib/seating'
import { isVersionConflictText, seatErrorText, seatRpc } from '@/components/seating/rpc'

export default function SaveAsVenueDialog({
  eventId, defaultName, clean, onSaved, onClose,
}: {
  eventId: string
  defaultName: string
  clean: boolean
  onSaved: (v: SeatVenue) => void
  onClose: () => void
}) {
  const sb = useMemo(() => createClient(), [])
  const [mode, setMode] = useState<'new' | 'overwrite'>('new')
  const [name, setName] = useState(defaultName.slice(0, 120))
  const [venues, setVenues] = useState<SeatVenue[] | null>(null)
  const [target, setTarget] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const busyRef = useRef(false)

  useEffect(() => {
    let alive = true
    void seatRpc(sb, 'seat_list_venues', { p_include_archived: true }).then(res => {
      if (!alive) return
      if (res.ok) setVenues(parseSeatList(res.data, parseSeatVenue))
      else setErr(seatErrorText(res.error))
    })
    return () => { alive = false }
  }, [sb])

  const tv = venues?.find(v => v.id === target) ?? null

  async function save() {
    if (busyRef.current) return
    const n = name.trim()
    if (mode === 'new' && !n) { setErr('กรุณาตั้งชื่อผังสถานที่'); return }
    if (mode === 'overwrite' && !tv) { setErr('เลือกผังที่จะบันทึกทับ'); return }
    busyRef.current = true
    setBusy(true)
    setErr('')
    const res = await seatRpc(sb, 'seat_save_venue_from_event', {
      p_event_id: eventId,
      p_name: mode === 'new' ? n : (n || tv?.name || ''),
      p_venue_id: mode === 'overwrite' ? tv?.id ?? null : null,
      p_venue_updated_at: mode === 'overwrite' ? tv?.updated_at ?? null : null,
    })
    busyRef.current = false
    setBusy(false)
    if (res.ok) {
      const v = parseSeatVenue(res.data)
      if (v) { onSaved(v); onClose(); return }
      setErr('บันทึกแล้วแต่อ่านผลไม่ได้ — ตรวจในหน้า "ผังสถานที่"')
      return
    }
    if (res.answered) {
      const msg = seatErrorText(res.error)
      setErr(isVersionConflictText(msg) ? 'ผังสถานที่นี้ถูกแก้จากเครื่องอื่น — ปิดแล้วเปิดหน้าต่างนี้ใหม่เพื่อโหลดล่าสุด' : msg)
      return
    }
    setErr('ไม่แน่ใจว่าเก็บแล้วหรือยัง (เน็ตหลุด) — ตรวจในหน้า "ผังสถานที่" ก่อนกดอีกครั้ง เพื่อไม่ให้ได้ผังซ้ำ')
  }

  return (
    <DialogShell
      title="เก็บเป็นผังสถานที่"
      subtitle="ใช้ผังนี้สร้างงานครั้งต่อไปได้ (งานนี้ไม่เปลี่ยน)"
      icon={<Save {...ICON} />}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          {!clean && <DialogMessage tone="warn" text='ผังมีที่แก้ยังไม่ได้บันทึก — รอให้ขึ้น "บันทึกแล้ว" ก่อน' />}
          <DialogMessage tone="err" text={err} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={busy || !clean}>
              {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
              {mode === 'new' ? 'เก็บเป็นผังใหม่' : 'บันทึกทับผังเดิม'}
            </button>
          </div>
        </>
      }
    >
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={mode === 'new'} onClick={() => setMode('new')}>ผังใหม่</button>
        <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={mode === 'overwrite'} onClick={() => setMode('overwrite')}>ทับผังเดิม</button>
      </div>
      {mode === 'overwrite' && (
        <div>
          <label className="field-label" htmlFor="sav-target">ผังที่จะบันทึกทับ</label>
          <select id="sav-target" className="input" value={target} onChange={e => {
            setTarget(e.target.value)
            const v = venues?.find(x => x.id === e.target.value)
            if (v) setName(v.name)
          }}>
            <option value="">{venues ? 'เลือกผัง' : 'กำลังโหลด…'}</option>
            {(venues ?? []).map(v => <option key={v.id} value={v.id}>{v.name}{v.archived ? ' (เก็บแล้ว)' : ''}</option>)}
          </select>
          {tv?.is_seed && <p className="field-hint">นี่คือผังร้านตั้งต้น — งานที่สร้างไปแล้วไม่เปลี่ยน</p>}
        </div>
      )}
      <div>
        <label className="field-label" htmlFor="sav-name">ชื่อผังสถานที่</label>
        <input id="sav-name" className="input" maxLength={120} value={name} onChange={e => setName(e.target.value)} />
      </div>
    </DialogShell>
  )
}
