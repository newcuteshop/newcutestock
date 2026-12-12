'use client'
// แขกที่ไม่มีชื่อในรายการ (walk-in): ชื่อ · ฝ่าย · กลุ่ม · ผู้ใหญ่/เด็ก · โต๊ะแนะนำที่ว่างพอ (กลุ่มเดียวกัน → ฝ่ายเดียวกัน → ว่างมากสุด)
// seat_walkin = เพิ่มแขก + ตอบมา + เช็คอิน ในครั้งเดียว ; client_id เดิมทุกครั้งที่กดซ้ำ (เน็ตหลุดแล้วกดใหม่ไม่เกิดแขกซ้ำ)
// 12/12/2569 (ผลตรวจรอบ 3): ลงโต๊ะ = ฐานข้อมูล (fix-28) ตรวจที่นั่งอีกชั้น — โต๊ะเพิ่งเต็มจากเครื่องอื่น (hint over_capacity) = ไม่บันทึก
//   อัปเดตตัวเลขโต๊ะทันที (โต๊ะที่ไม่ว่างพอหลุดจากรายการแนะนำเอง) + บอกให้เลือกโต๊ะอื่น ; ฐานข้อมูลยังไม่รัน fix-28 = แบบเดิม
import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, UserPlus } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { newUuid } from '@/lib/products'
import { SIDE_LABEL, parseSeatParty, tableCode, type SeatSide } from '@/lib/seating'
import { isSeatOverCapacity, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import Stepper from './Stepper'
import { readDeskName, saveDeskName, suggestTables } from './onsiteModel'
import { UNSURE_CHECKIN_MSG } from './CheckinDialog'

const SIDES: SeatSide[] = ['groom', 'bride', 'both']

export default function WalkinDialog({ onClose, onDone }: { onClose(): void; onDone(text: string): void }) {
  const store = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const event = store.event
  const clientId = useRef(newUuid())
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const [name, setName] = useState('')
  const [nickname, setNickname] = useState('')
  const [side, setSide] = useState<SeatSide>('both')
  const [groupId, setGroupId] = useState<string>('')
  const [adults, setAdults] = useState(1)
  const [kids, setKids] = useState(0)
  const [tableId, setTableId] = useState<string | null>(null)
  const [desk, setDesk] = useState(() => readDeskName())

  const kidsSeat = event?.kids_take_seat ?? true
  const need = Math.max(1, adults + (kidsSeat ? kids : 0))
  const suggestions = useMemo(
    () => suggestTables(event?.layout, store.parties, store.fills, need, groupId || null, side, 8),
    [event?.layout, store.parties, store.fills, need, groupId, side],
  )
  // โต๊ะที่เลือกไว้ไม่ว่างพอแล้ว (เพิ่มจำนวนคน / เครื่องอื่นจัดคนลง) → ยกเลิกการเลือก ไม่ให้เลือกค้างโดยมองไม่เห็น
  useEffect(() => {
    if (tableId && !suggestions.some(s => s.table.id === tableId)) setTableId(null)
  }, [tableId, suggestions])

  async function submit() {
    if (busyRef.current || !event) return
    const n = name.trim()
    if (n.length < 1) {
      setMsg({ tone: 'err', text: 'กรุณาใส่ชื่อแขก' })
      return
    }
    if (adults + kids < 1) {
      setMsg({ tone: 'err', text: 'จำนวนคนที่มาต้องอย่างน้อย 1 คน' })
      return
    }
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    saveDeskName(desk)
    try {
      const res = await seatRpc(sb, 'seat_walkin', {
        p_event_id: event.id,
        p: {
          client_id: clientId.current, name: n.slice(0, 120), nickname: nickname.trim() || null, side,
          group_id: groupId || null, adults, kids, table_id: tableId, desk: desk.trim() || null,
        },
      })
      if (!res.ok) {
        // 12/12/2569: โต๊ะที่เลือกเพิ่งเต็ม (fix-28) — ยังไม่ได้บันทึก ; อัปเดตตัวเลขโต๊ะ ให้เลือกโต๊ะอื่น
        if (res.answered && isSeatOverCapacity(res.error)) {
          setMsg({ tone: 'warn', text: seatErrorText(res.error) })
          void store.sync()
        } else if (res.answered) setMsg({ tone: 'err', text: seatErrorText(res.error) })
        else {
          setMsg({ tone: 'warn', text: UNSURE_CHECKIN_MSG })
          void store.sync()
        }
        return
      }
      const p = parseSeatParty(res.data)
      if (p) store.applyParties([p])
      else void store.sync()
      clientId.current = newUuid()
      // ข้อความสรุปจากสิ่งที่ฐานข้อมูลบันทึกจริง (กดซ้ำหลังเน็ตหลุด = ได้รายการเดิม ไม่ใช่ค่าที่แก้ในฟอร์มทีหลัง)
      const already = !!res.data && typeof res.data === 'object' && (res.data as { already_saved?: unknown }).already_saved === true
      const savedName = p?.name ?? n
      const savedPeople = p ? (p.arrived_adults ?? 0) + (p.arrived_kids ?? 0) : adults + kids
      const savedTable = p ? p.table_id : tableId
      const tbl = savedTable ? event.layout.items.find(i => i.id === savedTable) : undefined
      const code = tbl ? tableCode(tbl) : ''
      const summary = `${savedName} (${savedPeople} คน)${code ? ` · โต๊ะ ${code}` : ' · ยังไม่มีโต๊ะ'}`
      if (already && p && (p.name !== n.slice(0, 120) || p.arrived_adults !== adults || p.arrived_kids !== kids || p.table_id !== tableId)) {
        onDone(`รายการนี้บันทึกไว้แล้วตั้งแต่ครั้งก่อน: ${summary} — ที่แก้ในฟอร์มหลังจากนั้นยังไม่ถูกบันทึก แก้จำนวน/ย้ายโต๊ะได้ที่รายชื่อเช็คอิน`)
      } else {
        onDone(`เพิ่มและเช็คอิน ${summary} แล้ว`)
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title="แขกไม่มีชื่อในรายการ"
      subtitle="เพิ่ม + เช็คอินทันที"
      icon={<UserPlus {...ICON_SM} />}
      busy={busy}
      wide
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? ''} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-primary" onClick={() => void submit()} disabled={busy}>
              {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <UserPlus {...ICON_SM} />}
              เพิ่มและเช็คอิน {adults + kids} คน
            </button>
          </div>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="walk-name" className="field-label">ชื่อ *</label>
          <input id="walk-name" className="input" value={name} maxLength={120} autoComplete="off" onChange={e => setName(e.target.value)} disabled={busy} />
        </div>
        <div>
          <label htmlFor="walk-nick" className="field-label">ชื่อเล่น</label>
          <input id="walk-nick" className="input" value={nickname} maxLength={60} autoComplete="off" onChange={e => setNickname(e.target.value)} disabled={busy} />
        </div>
      </div>
      <div>
        <p className="field-label">ฝ่าย</p>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="ฝ่าย">
          {SIDES.map(s => (
            <button key={s} type="button" className="choice" aria-pressed={side === s} onClick={() => setSide(s)} disabled={busy}>
              {SIDE_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      {store.groups.length > 0 && (
        <div>
          <label htmlFor="walk-group" className="field-label">กลุ่ม</label>
          <select id="walk-group" className="input" value={groupId} onChange={e => setGroupId(e.target.value)} disabled={busy}>
            <option value="">ไม่ระบุกลุ่ม</option>
            {store.groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Stepper label="ผู้ใหญ่" value={adults} onChange={setAdults} disabled={busy} />
        <Stepper label="เด็ก" value={kids} onChange={setKids} disabled={busy} />
      </div>
      <div>
        <p className="field-label">โต๊ะ (แนะนำโต๊ะที่ว่างอย่างน้อย {need} ที่)</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="chip-toggle" aria-pressed={tableId === null} onClick={() => setTableId(null)} disabled={busy}>
            ยังไม่ระบุโต๊ะ
          </button>
          {suggestions.map(s => (
            <button
              key={s.table.id}
              type="button"
              className="chip-toggle"
              aria-pressed={tableId === s.table.id}
              onClick={() => setTableId(s.table.id)}
              disabled={busy}
            >
              {s.code} · ว่าง {s.free}
              {s.reason && <span className="text-xs text-gray-500">({s.reason})</span>}
            </button>
          ))}
        </div>
        {suggestions.length === 0 && <p className="field-hint">ไม่มีโต๊ะที่ว่างพอ — เพิ่มโดยยังไม่ระบุโต๊ะ แล้วจัดทีหลังได้</p>}
      </div>
      <div>
        <label htmlFor="walk-desk" className="field-label">ชื่อจุดลงทะเบียน</label>
        <input id="walk-desk" className="input" value={desk} maxLength={40} placeholder="เช่น ฝั่งเจ้าบ่าว" onChange={e => setDesk(e.target.value)} disabled={busy} />
      </div>
    </DialogShell>
  )
}
