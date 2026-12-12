'use client'
// ป็อปอัปเช็คอินแขก 1 กลุ่ม: ชื่อ · ฝ่าย/กลุ่ม · รหัสโต๊ะตัวใหญ่ + ผังย่อที่เน้นโต๊ะ · จำนวนที่มาจริง · ป้ายอาหาร/เก้าอี้เด็ก (บอกครัว)
// - seat_checkin ทำซ้ำได้ปลอดภัย: สองเครื่องกดพร้อมกัน = เช็คอินครั้งเดียว อีกเครื่องได้ already → "เช็คอินแล้วเมื่อ … โดย …"
// - ไม่รู้ผล (เน็ตหลุด) → บอกตรงๆ ให้กดอีกครั้งได้ (ระบบไม่นับซ้ำ) + อัปเดตข้อมูลทันที
// - fix-14: ที่นั่งที่เลือกไว้ "ที่นั่ง 5–8" ใต้รหัสโต๊ะ + เก้าอี้ในผังย่อ (พนักงานพาไปนั่ง)
// - เช็คอินแล้ว: แก้จำนวน (p_update) / ยกเลิกเช็คอิน (ต้องมีเหตุผล) / ย้ายโต๊ะ
// - 12/12/2569 (ผลตรวจรอบ 3): แก้จำนวนของกลุ่มที่เครื่องอื่นเพิ่งยกเลิกเช็คอิน → ฐานข้อมูล (fix-28) ไม่บันทึก (hint not_checked_in)
//   ปิดโหมดแก้จำนวน + อัปเดตข้อมูล + บอกให้ตรวจกับแขก (เดิม: ฐานข้อมูลเช็คอินกลับให้เงียบๆ — ยังรองรับกรณีฐานข้อมูลยังไม่รัน fix-28 ด้านล่าง)
import { useMemo, useRef, useState } from 'react'
import { ArrowRightLeft, CheckCircle2, Loader2, Pencil, Undo2 } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { formatThaiTime } from '@/lib/format'
import { SIDE_LABEL, RSVP_LABEL, parseSeatParty, partyNeed, tableCode, tableTitle, type SeatParty } from '@/lib/seating'
import { chairsText, heldChairs } from '@/lib/seatingChairs'
import type { ChairMark } from '@/components/seating/map/ItemShape'
import { focusViewBox, viewTransform } from '@/lib/seatingGeo'
import LayoutSvg from '@/components/seating/map/LayoutSvg'
import TableChart from '@/components/seating/map/TableChart'
import { mapPlan } from '@/components/seating/map/mapPlan'
import { isNotCheckedIn, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import Stepper from './Stepper'
import { expectedCounts, partyFlags, readDeskName, saveDeskName, sizeText } from './onsiteModel'

type Msg = { tone: 'err' | 'warn' | 'ok' | 'info'; text: string } | null

export const UNSURE_CHECKIN_MSG = 'ไม่แน่ใจว่าบันทึกแล้ว — กดอีกครั้งได้ ระบบไม่นับซ้ำ'

export default function CheckinDialog({
  partyId, onClose, onDone, onMove, onUndo,
}: {
  partyId: string
  onClose(): void
  onDone(text: string): void
  onMove(p: SeatParty): void
  onUndo(p: SeatParty): void
}) {
  const store = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const party = store.partiesById.get(partyId) ?? null
  const event = store.event
  const busyRef = useRef(false)
  const unsureRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  const [editing, setEditing] = useState(false)
  const init = useMemo(() => {
    if (!party) return { adults: 1, kids: 0 }
    if (party.checked_in_at) return { adults: party.arrived_adults ?? 0, kids: party.arrived_kids ?? 0 }
    const e = expectedCounts(party)
    return e.adults + e.kids > 0 ? e : { adults: 1, kids: 0 }
    // ค่าตั้งต้นครั้งเดียวตอนเปิด
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partyId])
  const [adults, setAdults] = useState(init.adults)
  const [kids, setKids] = useState(init.kids)
  const [desk, setDesk] = useState(() => readDeskName())
  const seatItem = party?.table_id && event ? event.layout.items.find(i => i.id === party.table_id && i.type === 'table') ?? null : null
  // 09/12/2569 เก้าอี้ที่ใช้อยู่จริงตามจำนวนคน (fix-19: ตัวที่เกินจำนวนคน = ว่างให้คนอื่น)
  //   ฟอร์มเปิดอยู่ (ยังไม่เช็คอิน / กำลังแก้จำนวน) = ตามตัวเลขที่กรอก → บอกแขกตรงกับที่ระบบจะกันไว้หลังกดเช็คอิน
  const kts = event?.kids_take_seat ?? true
  const formOpen = !!party && (!party.checked_in_at || editing)
  const formNeed = adults + (kts ? kids : 0)
  const seatKeys = useMemo(
    () => (party ? heldChairs(seatItem, party.chairs, formOpen ? formNeed : partyNeed(party, kts)) : []),
    [seatItem, party, kts, formOpen, formNeed],
  )
  const chairMarks = useMemo(() => {
    if (!seatItem || seatKeys.length === 0) return null
    const marks: Record<string, ChairMark> = {}
    // แดง = เก้าอี้ของกลุ่มนี้ (ตัดกับกรอบน้ำตาลของโต๊ะ — สีน้ำตาลเดิมกลืนกับกรอบ)
    for (const k of seatKeys) marks[k] = { tone: 'mine' }
    return { tableId: seatItem.id, marks }
  }, [seatItem, seatKeys])

  if (!party || !event) {
    return (
      <DialogShell title="ไม่พบแขกรายนี้" onClose={onClose}>
        <p className="text-gray-700">แขกรายนี้อาจถูกลบไปแล้วจากเครื่องอื่น</p>
      </DialogShell>
    )
  }

  const group = party.group_id ? store.groups.find(g => g.id === party.group_id) ?? null : null
  const table = party.table_id ? event.layout.items.find(i => i.id === party.table_id && i.type === 'table') ?? null : null
  const fill = table ? store.fills.get(table.id) ?? null : null
  const flags = partyFlags(party)
  const checked = !!party.checked_in_at
  const showForm = !checked || editing
  const inv = expectedCounts(party)
  const view = viewTransform(event.layout)
  const seatText = chairsText(table, seatKeys)
  const seatNeed = showForm ? formNeed : partyNeed(party, kts)

  // 11/12/2569 "แก้จำนวน" เริ่มจากจำนวนที่บันทึกไว้ล่าสุดเสมอ — เดิมค้างตัวเลขตอนเปิดหน้าต่าง (ก่อนเครื่องอื่นเช็คอิน) หรือตัวเลขที่แก้ค้างไว้แล้วยกเลิก
  function startEdit() {
    if (!party) return
    setMsg(null)
    setAdults(party.arrived_adults ?? 0)
    setKids(party.arrived_kids ?? 0)
    setEditing(true)
  }

  async function submit() {
    if (busyRef.current || !party || !event) return
    // 11/12/2569 กำลังแก้จำนวน แต่เครื่องอื่นยกเลิกเช็คอินกลุ่มนี้ไปแล้ว (ข้อมูลรอบล่าสุด) → ไม่เช็คอินกลับเงียบๆ ให้ตรวจกับแขกก่อน
    if (editing && !party.checked_in_at) {
      setEditing(false)
      setMsg({ tone: 'warn', text: 'กลุ่มนี้ถูกยกเลิกเช็คอินจากเครื่องอื่นแล้ว — ตรวจกับแขก ถ้ามาจริงกดเช็คอินใหม่' })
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
    const update = checked && editing
    try {
      const res = await seatRpc(sb, 'seat_checkin', {
        p_event_id: event.id, p_party_id: party.id, p_adults: adults, p_kids: kids,
        p_desk: desk.trim() ? desk.trim() : null, p_update: update,
      })
      if (!res.ok) {
        // 12/12/2569: เครื่องอื่นยกเลิกเช็คอินไปแล้ว (fix-28) — ไม่ได้บันทึกอะไร ; อัปเดตให้เห็นสถานะจริง
        if (res.answered && update && isNotCheckedIn(res.error)) {
          setEditing(false)
          setMsg({ tone: 'warn', text: seatErrorText(res.error) })
          void store.sync()
        } else if (res.answered) setMsg({ tone: 'err', text: seatErrorText(res.error) })
        else {
          unsureRef.current = true
          setMsg({ tone: 'warn', text: UNSURE_CHECKIN_MSG })
          void store.sync()
        }
        return
      }
      const data = (res.data ?? {}) as { already?: unknown; party?: unknown }
      const fresh = parseSeatParty(data.party)
      if (fresh) store.applyParties([fresh])
      if (data.already === true && !update && !unsureRef.current) {
        const who = fresh?.checked_in_by_name ? ` โดย ${fresh.checked_in_by_name}` : ''
        const at = fresh?.checked_in_at ? formatThaiTime(fresh.checked_in_at) : ''
        setMsg({ tone: 'warn', text: `กลุ่มนี้เช็คอินแล้วเมื่อ ${at} น.${who} — ระบบไม่นับซ้ำ` })
        setEditing(false)
        return
      }
      unsureRef.current = false
      // 11/12/2569 กด "บันทึกจำนวนใหม่" แต่ก่อนหน้านั้นเครื่องอื่นยกเลิกเช็คอิน (ยังไม่ถึงรอบอัปเดต) → ฐานข้อมูลเช็คอินใหม่ให้ (เวลาเช็คอินเปลี่ยน)
      //   บอกตรงๆ ไม่ขึ้น "แก้จำนวนแล้ว" — ให้ตรวจกับแขก ถ้าไม่ได้มาจริงกดยกเลิกเช็คอินอีกครั้ง
      if (update && fresh?.checked_in_at && party.checked_in_at) {
        const was = Date.parse(party.checked_in_at)
        const now = Date.parse(fresh.checked_in_at)
        if (Number.isFinite(was) && Number.isFinite(now) && was !== now) {
          setEditing(false)
          setMsg({ tone: 'warn', text: 'กลุ่มนี้ถูกยกเลิกเช็คอินจากเครื่องอื่นก่อนบันทึก — ระบบเช็คอินใหม่ตามจำนวนนี้แล้ว ตรวจกับแขกอีกครั้ง ถ้าไม่ได้มาจริงกด "ยกเลิกเช็คอิน"' })
          return
        }
      }
      // 09/12/2569 มาเพิ่ม แต่เก้าอี้สำรองถูกให้คนอื่นไปแล้ว (fix-19) = บันทึกแล้ว แต่ไม่ปิดหน้าต่าง — บอกให้หาที่นั่งเพิ่ม
      const after = fresh ?? party
      const needNow = partyNeed(after, event.kids_take_seat)
      const heldNow = heldChairs(seatItem, after.chairs, needNow)
      if (heldNow.length > 0 && heldNow.length < needNow) {
        setEditing(false)
        setMsg({ tone: 'warn', text: `${update ? 'แก้จำนวนแล้ว' : 'เช็คอินแล้ว'} — มา ${needNow} คน แต่มีที่นั่ง ${chairsText(seatItem, heldNow)} แค่ ${heldNow.length} ที่ (ขาด ${needNow - heldNow.length} ที่) — กด "ย้ายโต๊ะ" หรือเพิ่มที่นั่งที่แท็บ "จัดการแขก"` })
        return
      }
      const n = fresh ? (fresh.arrived_adults ?? 0) + (fresh.arrived_kids ?? 0) : adults + kids
      onDone(update ? `แก้จำนวนของ ${party.name} เป็น ${n} คนแล้ว` : `เช็คอิน ${party.name} แล้ว (${n} คน)`)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const footer = showForm ? (
    <>
      <DialogMessage tone={msg?.tone ?? 'info'} text={msg?.text ?? ''} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={editing ? () => setEditing(false) : onClose} disabled={busy}>
          {editing ? 'ยกเลิกการแก้' : 'ปิด'}
        </button>
        <button type="button" className="btn-primary sm:min-w-[10rem]" onClick={() => void submit()} disabled={busy}>
          {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <CheckCircle2 {...ICON_SM} />}
          {editing ? 'บันทึกจำนวนใหม่' : `เช็คอิน ${adults + kids} คน`}
        </button>
      </div>
    </>
  ) : (
    <>
      <DialogMessage tone={msg?.tone ?? 'info'} text={msg?.text ?? ''} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <button type="button" className="btn-secondary" onClick={startEdit}>
          <Pencil {...ICON_SM} />
          แก้จำนวน
        </button>
        <button type="button" className="btn-secondary" onClick={() => onMove(party)}>
          <ArrowRightLeft {...ICON_SM} />
          ย้ายโต๊ะ
        </button>
        <button type="button" className="btn-danger-soft" onClick={() => onUndo(party)}>
          <Undo2 {...ICON_SM} />
          ยกเลิกเช็คอิน
        </button>
      </div>
    </>
  )

  return (
    <DialogShell
      title={party.nickname ? `${party.name} (${party.nickname})` : party.name}
      subtitle={[SIDE_LABEL[party.side], group?.name, party.needs_review ? 'รอตรวจ (ตอบรับแบบเปิด)' : null].filter(Boolean).join(' · ')}
      busy={busy}
      wide
      onClose={onClose}
      footer={footer}
    >
      {checked && (
        <div role="status" className="alert-ok">
          <CheckCircle2 {...ICON_SM} />
          <p className="min-w-0 break-words">
            เช็คอินแล้วเมื่อ {formatThaiTime(party.checked_in_at)} น.
            {party.checked_in_by_name ? ` โดย ${party.checked_in_by_name}` : ''}
            {party.checkin_desk ? ` (${party.checkin_desk})` : ''} · มา {sizeText(party.arrived_adults ?? 0, party.arrived_kids ?? 0)} คน
          </p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="panel flex flex-col items-center justify-center p-3 text-center">
          <p className="text-sm font-medium text-gray-600">โต๊ะ</p>
          {table ? (
            <>
              <p className="text-6xl font-extrabold leading-tight text-brand-700 break-all">{tableCode(table) || '-'}</p>
              {seatText && <p className="text-2xl font-extrabold leading-tight text-gray-900 break-words">ที่นั่ง {seatText}</p>}
              {table.name && <p className="text-sm text-gray-700 break-words">{tableTitle(table)}</p>}
              {seatText && seatKeys.length < seatNeed && (
                <p className="text-xs text-gray-600">มา {seatNeed} คน เลือกที่นั่งไว้ {seatKeys.length} ที่ — เพิ่มที่นั่งได้ที่แท็บ "จัดการแขก"</p>
              )}
              {seatText && chairMarks && (
                <div className="mt-2 w-full max-w-[260px]">
                  <TableChart item={table} marks={chairMarks.marks} viewRot={view.rot} widthPx={260} maxHeightPx={150}
                    accent={mapPlan(event.layout.items).byId.get(table.id)?.accent}
                    ariaLabel={`ผังที่นั่งโต๊ะ ${tableCode(table)} ที่นั่ง ${seatText}`} />
                </div>
              )}
              {fill && <p className="text-sm text-gray-600">โต๊ะนี้ {fill.fill}/{fill.seats} คน{fill.state === 'over' ? ` (เกิน ${fill.fill - fill.seats})` : ''}</p>}
            </>
          ) : (
            <p className="py-3 text-lg font-semibold text-amber-800">ยังไม่มีโต๊ะ</p>
          )}
        </div>
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          {table ? (
            <LayoutSvg
              doc={event.layout}
              fills={store.fills}
              showFillText={false}
              highlightId={table.id}
              highlightLabel=""
              chairMarks={chairMarks}
              viewBox={focusViewBox(table, 9, view)}
              pxPerM={14}
              ariaLabel={`ผังรอบโต๊ะ ${tableCode(table)}`}
              className="block h-44 w-full sm:h-52"
            />
          ) : (
            <p className="grid h-44 place-items-center px-3 text-center text-sm text-gray-600">กด "ย้ายโต๊ะ" หลังเช็คอินเพื่อเลือกโต๊ะว่าง</p>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <dt className="text-gray-600">เชิญไว้</dt>
        <dd className="font-medium text-gray-900">{sizeText(party.adults, party.kids)} คน</dd>
        <dt className="text-gray-600">ตอบรับ</dt>
        <dd className="font-medium text-gray-900">
          {RSVP_LABEL[party.rsvp]}
          {party.rsvp === 'yes' && party.rsvp_adults !== null ? ` · ${sizeText(inv.adults, inv.kids)} คน` : ''}
        </dd>
      </dl>

      {flags.length > 0 && (
        <div>
          <p className="field-label">แจ้งครัว/ทีมงาน</p>
          <div className="flex flex-wrap gap-1.5">
            {flags.map(f => <span key={f} className="chip-outline">{f}</span>)}
          </div>
        </div>
      )}

      {showForm && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Stepper label="ผู้ใหญ่ที่มาจริง" value={adults} onChange={setAdults} disabled={busy} />
            <Stepper label="เด็กที่มาจริง" value={kids} onChange={setKids} disabled={busy} />
          </div>
          {!editing && (
            <div>
              <label htmlFor="seat-desk" className="field-label">ชื่อจุดลงทะเบียน (จำไว้ในเครื่องนี้)</label>
              <input
                id="seat-desk"
                className="input"
                value={desk}
                maxLength={40}
                placeholder="เช่น ฝั่งเจ้าบ่าว"
                onChange={e => setDesk(e.target.value)}
                disabled={busy}
              />
            </div>
          )}
        </div>
      )}
    </DialogShell>
  )
}
