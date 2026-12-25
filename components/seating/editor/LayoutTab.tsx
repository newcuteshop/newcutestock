'use client'
// ===== แท็บ "ผัง" ของงาน — ภาพรวมแขกทั้งงานตามโต๊ะ (ผัง 3 มิติ) =====
// 10/12/2569 บอส: "ปรับเปลี่ยนการทำงานของผังที่หน้านี้ใหม่ โดยที่หน้านี้จะแก้ไขผังไม่ได้ เพิ่มลบวัตถุไม่ได้
//   แต่จะใช้เป็นสำหรับดูรายชื่อแขกรวมตามโต๊ะได้ แบบ 3D เหมือนตอนเพิ่มแขกเข้าโต๊ะ"
//   + "การแก้ไขผังต่างๆได้ จะต้องเข้าไปที่เมนูผังสถานที่อย่างเดียว"
//   + "ผังที่อยู่เมนูงานทั้งหมด จะไว้ใช้ดูภาพรวมงานทั้งหมดที่มีรายชื่อแขก แล้วกดเข้าไปตามโต๊ะก็สามารถย้าย หรือเพิ่มแขกเข้าโต๊ะได้เลย"
// - ผัง 3 มิติตัวเดียวกับหน้าต่างเลือกโต๊ะ (TablePicker browse): ค้นชื่อแขก · สีโต๊ะตามความเต็ม · ป้าย "เลข ชื่อ" / "เสริม ชื่อ"
//   แตะโต๊ะ = รายชื่อทุกคน + เลขที่นั่ง + เอาออก/ย้ายโต๊ะ ; "เพิ่มแขกเข้าโต๊ะนี้" = TableGuestsDialog (ตัวเดียวกับหน้าจัดที่นั่ง)
//   10/12/2569 บอส: "โต๊ะต้องทำให้จัดแขกนั่งตามตำแหน่งได้ โดยการกดตามเก้าอี้ได้เลย" — แตะเก้าอี้ว่าง = TableGuestsDialog แบบเลือกแขกนั่งเก้าอี้นั้น
//   → ปิดหน้าต่าง แล้ว runAssign(ids, โต๊ะ, เก้าอี้) (ตัวเดียวกับแตะเก้าอี้ตอนย้ายแขก ; โต๊ะยังไม่มีเลข = เปิดเลขที่นั่งให้ก่อน ; แถบแจ้งมีย้อนกลับ)
//   จัด/ย้าย/เอาออก = useRunAssign (ทางเดียวกับแท็บแขก: ถามก่อนจัดเกิน · แถบแจ้ง "ย้อนกลับ" · เลือกที่นั่ง)
// - แก้ผัง (เพิ่ม/ลบ/ย้ายโต๊ะ วัตถุ) = เมนู "ผังสถานที่" เท่านั้น — แถบ LayoutLinkBar มีปุ่มไปหน้านั้น
//   งานไม่ได้ผูก: ผู้จัดการ "ใช้ผังสถานที่ + ผูกไว้" (ApplyVenueDialog เดิม — โต๊ะที่หายไปแต่มีแขก ถามก่อน)
//   (แตะเก้าอี้ว่างของโต๊ะที่ยังไม่มีเลขที่นั่งตอนย้าย = เปิดเลขที่นั่งให้โต๊ะนั้นก่อน — เหมือนแท็บแขก ไม่ใช่การแก้ผัง)
// - แท็บนี้แสดงอยู่ → อัปเดตข้อมูลทุก 60 วินาที ; งานเก็บถาวร/ลบข้อมูลส่วนตัวแล้ว → ผังแบบเดิม (ดูอย่างเดียว)
// - 10/12/2569 บอส: "เพิ่มปุ่มรวมโต๊ะด้วย ... หมายเลขโต๊ะก็จะขึ้นว่า c22,c23 แล้วสามารถกดแยกโต๊ะได้อีกครั้ง"
//   การ์ดโต๊ะ: "รวมโต๊ะ" แล้วแตะโต๊ะทรงเดียวกัน (หลายโต๊ะได้) / "แยกโต๊ะ" = useMergeTables (บันทึกผังของงาน → ผังสถานที่ที่ผูกเปลี่ยนตาม)
// - สร้างงานใหม่แล้วมีงานอื่นถูกเลิกผูก → ฟอร์มสร้างงานฝากข้อความไว้ (sessionStorage, ไม่ใส่ใน URL) แสดงครั้งเดียวที่นี่
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Info, Lock, X } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { coupleTitle, seatLinkFlashKey, tablesOf, type SeatParty } from '@/lib/seating'
import { formatSeatLabels, hasSeatNumbers, seatLabel } from '@/lib/seatingChairs'
import { byFileOrder } from '@/lib/seatingSearch'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import LayoutSvg from '@/components/seating/map/LayoutSvg'
import Map3dButton from '@/components/seating/map3d/Map3dButton'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import ActionToast from '@/components/seating/guests/ActionToast'
import ChairPickerDialog from '@/components/seating/guests/ChairPickerDialog'
import TableGuestsDialog, { type TableMoveFn } from '@/components/seating/guests/TableGuestsDialog'
import TablePicker from '@/components/seating/guests/TablePicker'
import { useTableInfo } from '@/components/seating/guests/TableButton'
import { useTableOptions } from '@/components/seating/guests/TableSelect'
import type { TableCardData } from '@/components/seating/guests/TableCards'
import { tableItemOf, withSuggestedChairs } from '@/components/seating/guests/chairMoves'
import { hasArrived, notePriority } from '@/components/seating/guests/guestUx'
import { tableCodeMap } from '@/components/seating/guests/partyBits'
import { useSeatAssign, type Notify } from '@/components/seating/guests/useAssign'
import { useRunAssign } from '@/components/seating/guests/useRunAssign'
import ApplyVenueDialog, { briefText } from './ApplyVenueDialog'
import LayoutLinkBar from './LayoutLinkBar'
import { useMergeTables } from './useMergeTables'

const NO_IDS: readonly string[] = []
const noop = (): void => {}

export default function LayoutTab(props: { active: boolean }): JSX.Element {
  const { active } = props
  const store = useSeatEvent()
  const { event, parties, fills, setPollMs, setLayoutLocal, sync } = store
  const [toast, setToast] = useToast()
  const notify = useCallback((t: { ok: boolean; text: string }) => setToast(t), [setToast])
  const { assign, pending, dialog: assignDialog } = useSeatAssign(notify)

  useEffect(() => {
    if (active) setPollMs(60000)
  }, [active, setPollMs])

  const flashId = event?.id ?? ''
  const [flash, setFlash] = useState<string | null>(null)
  useEffect(() => {
    if (!flashId) return
    try {
      const k = seatLinkFlashKey(flashId)
      const v = window.sessionStorage.getItem(k)
      if (v) { setFlash(v); window.sessionStorage.removeItem(k) }
    } catch {
      // sessionStorage ใช้ไม่ได้ (โหมดส่วนตัวบางเครื่อง) — ไม่มีข้อความฝาก
    }
  }, [flashId])

  const kts = event?.kids_take_seat ?? true
  // แขกต่อโต๊ะ (ไม่นับรอตรวจ — เหมือนหน้าจัดที่นั่ง) — หน้าต่างเพิ่มแขก + หน้าต่างใช้ผังสถานที่
  // 11/12/2569 รอตรวจที่เช็คอินแล้ว = นั่งจริง (ความเต็มนับแล้ว) → อยู่ในรายชื่อโต๊ะด้วย
  const byTable = useMemo(() => {
    const m = new Map<string, SeatParty[]>()
    for (const p of parties) {
      if (!p.table_id || (p.needs_review && !hasArrived(p))) continue
      const list = m.get(p.table_id)
      if (list) list.push(p)
      else m.set(p.table_id, [p])
    }
    m.forEach(list => list.sort(byFileOrder))
    return m
  }, [parties])
  const info = useTableInfo(event?.layout)
  const codes = useMemo(() => tableCodeMap(event?.layout), [event?.layout])
  const options = useTableOptions(event?.layout, fills)
  const roles = useMemo(() => new Map(tablesOf(event?.layout).map(t => [t.id, t.role])), [event?.layout])
  const prio = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of parties) {
      const v = notePriority(p.note)
      if (v) m.set(p.id, v)
    }
    return m
  }, [parties])

  // เลือกที่นั่ง (แถบแจ้งหลังจัด / หน้าต่างเพิ่มแขก) ; notify = ผลไปแสดงในหน้าต่างเพิ่มแขก (โทสต์ของหน้าถูกบัง)
  const [chairFor, setChairFor] = useState<{ tableId: string; partyId?: string; notify?: Notify } | null>(null)
  const { runAssign, action, closeAction } = useRunAssign({
    assign, info, codes, setToast,
    onSeat: (tableId, partyId) => setChairFor({ tableId, partyId }),
  })
  const { onMerge, onSplit } = useMergeTables(setToast)

  // หน้าต่าง "เพิ่มแขกเข้าโต๊ะนี้" — ข้อมูลโต๊ะคิดใหม่ทุกครั้งที่ข้อมูลเปลี่ยน
  // chair = แตะเก้าอี้ว่าง (เลือกแขกนั่งเก้าอี้ตัวนี้)
  const [addFor, setAddFor] = useState<{ tableId: string; chair?: string } | null>(null)
  const addTable: TableCardData | null = useMemo(() => {
    const o = addFor ? options.find(x => x.id === addFor.tableId) : undefined
    if (!o) return null
    return { ...o, role: roles.get(o.id), parties: byTable.get(o.id) ?? [], item: tableItemOf(event?.layout, o.id), zone: info.byId.get(o.id) }
  }, [addFor, options, roles, byTable, event?.layout, info])
  const move: TableMoveFn = useCallback(async (ids, tableId, opts) => {
    const code = tableId ? codes.get(tableId) ?? '' : ''
    const moves = withSuggestedChairs(event?.layout, parties, ids.map(id => ({ party_id: id, table_id: tableId })), kts)
    const withSeats = moves.filter(m => m.chairs && m.chairs.length > 0)
    const item = tableItemOf(event?.layout, tableId)
    const seatText = withSeats.length === 1 && item?.seatno
      ? formatSeatLabels((withSeats[0].chairs ?? []).map(k => item.seatno?.labels[k] ?? '').filter(Boolean))
      : ''
    const text = opts?.successText ?? (tableId ? `จัดลงโต๊ะ ${code} แล้ว${seatText ? ` · ที่นั่ง ${seatText}` : ''}` : 'เอาออกจากโต๊ะแล้ว')
    return assign(moves, text, opts?.notify ? { notify: opts.notify } : undefined)
  }, [assign, codes, event?.layout, parties, kts])

  // หน้าต่างใช้ผังสถานที่: null = ปิด ; { venueId } = เปิด (เลือกผังนั้นไว้ก่อน)
  const [apply, setApply] = useState<{ venueId: string | null } | null>(null)

  if (!event) return <div className="empty-state">กำลังโหลดผัง…</div>

  const title = coupleTitle(event)

  if (event.archived || event.purged_at) {
    return (
      <div className="space-y-3">
        <p className="alert-info">
          <Lock {...ICON_SM} />
          <span>{event.archived ? 'งานนี้ถูกเก็บถาวรแล้ว — ดูผังได้อย่างเดียว (เปิดกลับในแท็บ "สรุป & ตั้งค่างาน" ก่อนจัดแขก)' : 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว — ดูผังได้อย่างเดียว'}</span>
        </p>
        <div className="relative h-[60dvh] min-h-[320px] overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
          {/* ดูอย่างเดียว: ลากไม่ได้ = เคอร์เซอร์ปกติ ; ไม่มี <title> ลอยทับผัง (08/12/2569) — ชื่อผังอยู่ที่ aria-label */}
          <LayoutSvg doc={event.layout} viewRotation={0} fills={store.fills} showGrid ariaLabel={`ผังของงาน ${title}`} svgTitle={false} className="absolute inset-0 h-full w-full" />
        </div>
        <Map3dButton source={{ kind: 'staff', doc: event.layout, title }} className="btn-secondary" />
      </div>
    )
  }

  const canLink = store.canManage && event.status !== 'closed' && !event.purged_at

  return (
    <div className="space-y-3">
      {flash && (
        <div className="alert-info items-center" role="status">
          <Info {...ICON_SM} />
          <p className="min-w-0 flex-1 break-words">{flash}</p>
          <button type="button" className="btn-icon" aria-label="ปิดข้อความ" onClick={() => setFlash(null)}><X {...ICON_SM} /></button>
        </div>
      )}
      <LayoutLinkBar event={event} canManage={store.canManage} canLink={canLink} openApply={venueId => setApply({ venueId })} />
      <TablePicker
        browse
        locked={false}
        ids={NO_IDS}
        prio={prio}
        info={info}
        onPick={(ids, tableId, startChair) => void runAssign(ids, tableId, startChair)}
        onRemove={id => void runAssign([id], null)}
        onAdd={tableId => setAddFor({ tableId })}
        onAddChair={(tableId, chair) => setAddFor({ tableId, chair })}
        onMerge={onMerge}
        onSplit={id => void onSplit(id)}
        notice={action}
        onClose={noop}
      />
      {addTable && (
        <TableGuestsDialog
          table={addTable}
          locked={false}
          pending={pending}
          covered={!!chairFor}
          codes={codes}
          onMove={move}
          onSeatChart={(tableId, n) => setChairFor({ tableId, notify: n })}
          onClose={() => setAddFor(null)}
          chair={addFor?.chair ? { key: addFor.chair, label: hasSeatNumbers(addTable.item) ? seatLabel(addTable.item, addFor.chair) ?? '' : '' } : undefined}
          onChairPick={ids => {
            const f = addFor
            setAddFor(null)
            if (f?.chair) void runAssign(ids, f.tableId, f.chair)
          }}
        />
      )}
      {chairFor && (
        <ChairPickerDialog tableId={chairFor.tableId} focusPartyId={chairFor.partyId} assign={assign} locked={false}
          onClose={() => setChairFor(null)} notify={chairFor.notify} />
      )}
      {apply && (
        <ApplyVenueDialog
          eventId={event.id}
          getRev={() => event.layout_rev}
          clean
          partiesByTable={byTable}
          canLink={canLink}
          initialVenueId={apply.venueId}
          linkedVenueId={event.layout_linked ? event.venue_id : null}
          onApplied={(d, rev, savedAt, out) => {
            setLayoutLocal(d, rev, savedAt)
            void sync()
            setToast({
              ok: true,
              text: out.linked
                ? `ใช้ผังสถานที่ "${out.venueName}" และผูกไว้แล้ว — แก้ผังที่เมนูผังสถานที่ งานนี้เปลี่ยนตาม${out.unlinked ? ` (งาน ${briefText(out.unlinked)} เลิกผูกแล้ว)` : ''}`
                : `ใช้ผังสถานที่ "${out.venueName}" แล้ว`,
            })
          }}
          onRecheck={() => void sync()}
          onClose={() => setApply(null)}
        />
      )}
      {assignDialog}
      {!addTable && <ActionToast value={action} onClose={closeAction} raised={false} />}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
