'use client'
// ===== ร้านผังงานแต่ง: แท็บ "แขก" — สรุปตอบรับ · รอตรวจ · รายชื่อ (กรอง/ค้นหา/เลือกหลายรายการ) · จัดที่นั่ง =====
// อยู่ใน SeatEventProvider (useSeatEvent) ; active = แท็บนี้กำลังแสดง → อัปเดตข้อมูลทุก 60 วินาที
// ทุกการเขียนผ่าน RPC แล้วรวมผลเข้า store ทันที (ไม่ต้องรอรอบอัปเดต) ; งานเก็บถาวร/ลบข้อมูลส่วนตัวแล้ว = ดูอย่างเดียว
// 08/12/2569 (บอส: "การจัดแขกลงโต๊ะต้องง่ายและสะดวก สถานะต่างๆชัดเจนไม่งง"):
// - การ์ดสรุป = ตัวกรอง (แตะแล้วรายการตรงกับตัวเลขบนการ์ด) ; ตัวกรองแบ่งกลุ่ม ตอบรับ / โต๊ะ / ฝ่าย / อื่นๆ (guestUx)
// - เริ่มที่ "ยังไม่มีโต๊ะ" (WORK_FACETS) = คิวงานจัดที่นั่ง ; ไม่มีใครค้างแล้ว = เริ่มที่ทั้งหมด
// - จัดโต๊ะจากแถว/จากที่เลือกไว้ผ่านหน้าต่างเดียวกัน (TablePicker) → แสดงผลทันที (optimistic) + แถบ "ย้อนกลับ"
// - โต๊ะมีเลขที่นั่ง: ระบบเลือกที่นั่งติดกันให้ (withSuggestedChairs) ; อยากเลือกเอง = ปุ่ม "เลือกที่นั่ง" ในแถบแจ้ง
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { AlertTriangle, Armchair, CheckSquare, FilterX, List, Search, Upload, UserPlus, Users } from 'lucide-react'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import type { SeatParty } from '@/lib/seating'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import ActionToast, { type ActionToastValue } from './ActionToast'
import BulkBar from './BulkBar'
import ChairPickerDialog from './ChairPickerDialog'
import DeleteDialog from './DeleteDialog'
import ExportMenu from './ExportMenu'
import FilterBar, { applyFacetView, type GuestSort } from './FilterBar'
import GroupsDialog from './GroupsDialog'
import GuestList from './GuestList'
import ImportDialog from './ImportDialog'
import LinksDialog from './LinksDialog'
import PartyDialog from './PartyDialog'
import ReviewList from './ReviewList'
import RsvpSummary from './RsvpSummary'
import AssignBoard from './AssignBoard'
import TablePicker from './TablePicker'
import { useTableInfo } from './TableButton'
import { seatTextOf, withSuggestedChairs } from './chairMoves'
import {
  ALL_FACETS, WORK_FACETS, countText, facetCounts, isUnseated, notePriority, peopleOf, sameFacets, undoMoves,
  type GuestFacets, type SeatSnap,
} from './guestUx'
import { partyWords, tableCodeMap } from './partyBits'
import { dupNameCounts, dupNameGroups, filePositions } from '@/lib/seatingSearch'
import { useSeatAssign } from './useAssign'

type Dlg =
  | { kind: 'party'; party: SeatParty | null }
  | { kind: 'delete'; parties: SeatParty[] }
  | { kind: 'import' }
  | { kind: 'groups' }
  | { kind: 'links' }
  | null

const POLL_MS = 60000

/** ตัวกรองตอนเปิดแท็บ: ยังมีคนรอโต๊ะ = คิวงาน "ยังไม่มีโต๊ะ" ; จัดครบแล้ว = ทั้งหมด */
function startFacets(parties: readonly SeatParty[]): GuestFacets {
  return parties.some(isUnseated) ? { ...WORK_FACETS } : { ...ALL_FACETS }
}

export default function GuestsTab(props: { active: boolean }): JSX.Element {
  const { active } = props
  const store = useSeatEvent()
  const { event, parties, groups, partiesById, setPollMs } = store
  const [toast, setToast] = useToast()
  const notify = useCallback((t: { ok: boolean; text: string }) => setToast(t), [setToast])
  const { assign, pending, dialog: assignDialog } = useSeatAssign(notify)

  const [sub, setSub] = useState<'list' | 'assign'>('list')
  const [assignVisited, setAssignVisited] = useState(false)
  const [facets, setFacets] = useState<GuestFacets>(() => startFacets(parties))
  const startedRef = useRef(parties.length > 0)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<GuestSort>('file')
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [pickFor, setPickFor] = useState<string[] | null>(null)
  const [chairFor, setChairFor] = useState<{ tableId: string; partyId: string } | null>(null)
  const [action, setAction] = useState<ActionToastValue | null>(null)
  const [dlg, setDlg] = useState<Dlg>(null)
  const actionKey = useRef(0)

  // แท็บที่แสดงอยู่เป็นผู้ตั้งระยะอัปเดต
  useEffect(() => {
    if (active) setPollMs(POLL_MS)
  }, [active, setPollMs])

  // รายชื่อมาถึงหลังเปิดแท็บ (โหลดครั้งแรก) → ตั้งตัวกรองเริ่มต้นครั้งเดียว
  useEffect(() => {
    if (startedRef.current || parties.length === 0) return
    startedRef.current = true
    setFacets(startFacets(parties))
  }, [parties])

  const groupsById = useMemo(() => new Map(groups.map(g => [g.id, g])), [groups])
  const codes = useMemo(() => tableCodeMap(event?.layout), [event?.layout])
  const info = useTableInfo(event?.layout)
  const words = useMemo(() => new Map(parties.map(p => [p.id, partyWords(p)])), [parties])
  const dups = useMemo(() => dupNameCounts(parties), [parties])
  const dupGroups = useMemo(() => dupNameGroups(parties), [parties])
  // ตำแหน่งในไฟล์รายชื่อ (ต่อจากใคร / ลำดับที่) — รายการชื่อซ้ำใช้ (09/12/2569)
  const filePos = useMemo(() => filePositions(parties), [parties])
  const prio = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of parties) {
      const v = notePriority(p.note)
      if (v) m.set(p.id, v)
    }
    return m
  }, [parties])
  const prioLetters = useMemo(() => Array.from(new Set(prio.values())).sort(), [prio])
  const ctx = useMemo(() => ({ dups, prio }), [dups, prio])
  const counts = useMemo(() => facetCounts(parties, facets, ctx), [parties, facets, ctx])
  const totals = useMemo(() => facetCounts(parties, ALL_FACETS, ctx), [parties, ctx])
  const view = useMemo(() => applyFacetView(parties, facets, ctx, query, sort, words, codes), [parties, facets, ctx, query, sort, words, codes])
  const viewPeople = useMemo(() => view.rows.reduce((s, p) => s + peopleOf(p), 0), [view.rows])
  // ค้นหาอยู่แต่ตัวกรองซ่อนบางคน (เช่น ค้นคนที่มีโต๊ะแล้วในคิว "ยังไม่มีโต๊ะ") → บอกจำนวน + ปุ่มค้นทุกรายชื่อ
  const outside = useMemo(() => {
    if (!view.searching || sameFacets(facets, ALL_FACETS)) return 0
    return applyFacetView(parties, ALL_FACETS, ctx, query, sort, words, codes).rows.length - view.rows.length
  }, [view, facets, parties, ctx, query, sort, words, codes])
  const selectedParties = useMemo(
    () => Array.from(selected).map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p),
    [selected, partiesById],
  )
  const resetKey = `${JSON.stringify(facets)}|${query}|${sort}`

  // กลุ่มที่ถูกลบหายจากรายการ → ตัวกรองกลุ่มกลับเป็นทั้งหมด
  useEffect(() => {
    if (facets.group !== 'all' && facets.group !== 'none' && !groupsById.has(facets.group)) setFacets(f => ({ ...f, group: 'all' }))
  }, [facets.group, groupsById])

  const toggle = useCallback((id: string) => {
    setSelected(cur => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])
  const toggleAll = useCallback((ids: string[], on: boolean) => {
    setSelected(cur => {
      const next = new Set(cur)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }, [])
  const clearSelection = useCallback(() => setSelected(new Set()), [])
  const openParty = useCallback((p: SeatParty) => setDlg({ kind: 'party', party: p }), [])
  const deleteParty = useCallback((p: SeatParty) => setDlg({ kind: 'delete', parties: [p] }), [])
  const pickTable = useCallback((id: string) => setPickFor([id]), [])
  // "ดูตำแหน่ง" ไปแถวที่ตัวกรอง/คำค้นซ่อนอยู่ → เห็นทุกรายชื่อ (การเรียงคงเดิม) ; รายการรอตรวจไม่อยู่ใน "ทั้งหมด" → ตัวกรอง "รอตรวจ"
  const revealAll = useCallback((id: string) => {
    setFacets(partiesById.get(id)?.needs_review ? { ...ALL_FACETS, other: 'review' } : { ...ALL_FACETS })
    setQuery('')
  }, [partiesById])
  const closeAction = useCallback(() => setAction(null), [])

  if (!event) return <div />
  const ev = event
  const locked = ev.archived || !!ev.purged_at
  const filtered = !sameFacets(facets, ALL_FACETS) || query.trim() !== ''
  // ลิงก์ส่วนตัว: คิวงานเริ่มต้นไม่นับเป็น "กรอง" (จัดครบแล้วคิวว่าง — ไม่ให้หน้าลิงก์ว่างตาม)
  const linksFiltered = query.trim() !== '' || !(sameFacets(facets, ALL_FACETS) || sameFacets(facets, WORK_FACETS))
  const allShownSelected = view.rows.length > 0 && view.rows.every(p => selected.has(p.id))

  function openSub(s: 'list' | 'assign') {
    setSub(s)
    if (s === 'assign') setAssignVisited(true)
  }

  function pickFacets(f: GuestFacets) {
    setFacets({ ...f })
    setQuery('')
    openSub('list')
  }

  /** จัด (หรือเอาออก) แล้วแจ้งพร้อมปุ่มย้อนกลับ — แถวขยับทันที ไม่สำเร็จ = กลับที่เดิม */
  async function runAssign(ids: string[], tableId: string | null) {
    setPickFor(null)
    const moving = ids.map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p)
    if (moving.length === 0 || locked) return
    const snaps: SeatSnap[] = moving.map(p => ({ party_id: p.id, table_id: p.table_id, chairs: p.chairs }))
    const moves = withSuggestedChairs(ev.layout, parties, moving.map(p => ({ party_id: p.id, table_id: tableId })), ev.kids_take_seat)
    const out = await assign(moves, undefined, { optimistic: true })
    if (out !== 'applied') return
    const movedIds = new Set(moving.map(p => p.id))
    setSelected(cur => (Array.from(cur).some(id => movedIds.has(id)) ? new Set(Array.from(cur).filter(id => !movedIds.has(id))) : cur))
    const people = moving.reduce((s, p) => s + peopleOf(p), 0)
    const who = moving.length === 1 ? moving[0].name : countText(moving.length, people)
    const t = tableId ? info.byId.get(tableId) : undefined
    const single = moving.length === 1 ? moving[0] : null
    const seat = single && tableId ? seatTextOf(ev.layout, { table_id: tableId, chairs: moves[0].chairs ?? null }) : ''
    const text = tableId
      ? `จัด ${who} ลงโต๊ะ ${t?.code ?? codes.get(tableId) ?? ''}${seat ? ` · ที่นั่ง ${seat}` : ''} แล้ว`
      : `เอา ${who} ออกจากโต๊ะแล้ว`
    const changed = snaps.some(s => s.table_id !== tableId)
    actionKey.current += 1
    setAction({
      key: actionKey.current,
      text,
      undo: changed ? () => {
        setAction(null)
        void assign(undoMoves(snaps), 'ย้อนกลับแล้ว', { optimistic: true })
      } : undefined,
      seat: single && tableId && t?.numbered ? () => {
        setAction(null)
        setChairFor({ tableId, partyId: single.id })
      } : undefined,
    })
  }

  return (
    <div className="space-y-4">
      {locked && (
        <div className="alert-warn" role="status">
          <AlertTriangle {...ICON_SM} />
          <p>{ev.purged_at ? 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว — ดูได้อย่างเดียว' : 'งานนี้เก็บถาวรแล้ว — เปิดกลับในแท็บ "สรุป & ตั้งค่างาน" ก่อนแก้ไข'}</p>
        </div>
      )}

      <RsvpSummary parties={parties} totals={totals} facets={facets} onPick={pickFacets} />

      <ReviewList
        onOpen={openParty}
        onDelete={ps => setDlg({ kind: 'delete', parties: ps })}
        notify={notify}
        locked={locked}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="มุมมองแท็บจัดการแขก" className="grid grid-cols-2 gap-1 rounded-xl border border-gray-200 bg-white p-1">
          {([['list', 'รายชื่อ', List], ['assign', 'จัดที่นั่ง', Armchair]] as const).map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              aria-pressed={sub === k}
              onClick={() => openSub(k)}
              className={clsx(
                'lift-hover lift-seg flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-4 text-sm whitespace-nowrap',
                sub === k ? 'bg-brand-100 font-semibold text-brand-700' : 'font-medium text-gray-700 active:bg-gray-150 [@media(hover:hover)]:hover:bg-gray-100',
              )}
            >
              <Icon {...ICON_XS} />
              {label}
            </button>
          ))}
        </div>
        <span className="hidden flex-1 sm:block" />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={() => setDlg({ kind: 'party', party: null })} disabled={locked}>
            <UserPlus {...ICON_SM} />
            เพิ่มแขก
          </button>
          <button type="button" className="btn-secondary" onClick={() => setDlg({ kind: 'import' })} disabled={locked}>
            <Upload {...ICON_SM} />
            นำเข้า
          </button>
          <button type="button" className="btn-secondary" onClick={() => setDlg({ kind: 'groups' })}>
            <Users {...ICON_SM} />
            กลุ่ม ({groups.length})
          </button>
          <ExportMenu
            event={ev}
            parties={parties}
            filtered={filtered ? view.rows : null}
            groupsById={groupsById}
            codes={codes}
            onLinks={() => setDlg({ kind: 'links' })}
          />
        </div>
      </div>

      <div hidden={sub !== 'list'} className="space-y-3">
        {parties.length === 0 ? (
          <div className="card empty-state">
            <p className="empty-state-title">ยังไม่มีแขก</p>
            <p>เพิ่มทีละกลุ่ม หรือวางรายชื่อจาก LINE / Excel ได้ทีเดียว</p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <button type="button" className="btn-primary" onClick={() => setDlg({ kind: 'import' })} disabled={locked}>
                <Upload {...ICON_SM} />
                นำเข้ารายชื่อ
              </button>
              <button type="button" className="btn-secondary" onClick={() => setDlg({ kind: 'party', party: null })} disabled={locked}>
                <UserPlus {...ICON_SM} />
                เพิ่มแขก
              </button>
            </div>
          </div>
        ) : (
          <>
            <FilterBar
              facets={facets}
              onFacets={f => setFacets({ ...f })}
              counts={counts}
              totals={totals}
              groups={groups}
              prioLetters={prioLetters}
              query={query}
              onQuery={setQuery}
              sort={sort}
              onSort={setSort}
            />
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 text-sm text-gray-700" aria-live="polite">
                แสดง <span className="font-semibold text-gray-900 tabular-nums">{countText(view.rows.length, viewPeople)}</span>
                <span className="text-gray-500"> จาก {parties.length} รายชื่อ</span>
                {view.searching ? <span className="text-gray-500"> (เรียงตามความตรงของชื่อ)</span> : null}
              </p>
              {filtered && (
                <button type="button" className="btn-ghost" onClick={() => { setFacets({ ...ALL_FACETS }); setQuery('') }}>
                  <FilterX {...ICON_SM} />
                  ล้างตัวกรอง
                </button>
              )}
              {view.rows.length > 0 && (
                <button type="button" className="btn-secondary" aria-pressed={allShownSelected}
                  onClick={() => toggleAll(view.rows.map(p => p.id), !allShownSelected)}>
                  <CheckSquare {...ICON_SM} />
                  {allShownSelected ? 'เลิกเลือกที่แสดง' : `เลือกทั้งหมดที่แสดง (${view.rows.length})`}
                </button>
              )}
            </div>
            {outside > 0 && (
              <div className="alert-info flex flex-wrap items-center gap-2" role="status">
                <Search {...ICON_SM} />
                <p className="min-w-0 flex-1">พบชื่อนี้อีก {outside} รายชื่อที่ตัวกรองซ่อนไว้</p>
                <button type="button" className="btn-secondary" onClick={() => setFacets({ ...ALL_FACETS })}>ค้นทุกรายชื่อ</button>
              </div>
            )}
            <GuestList
              rows={view.rows}
              resetKey={resetKey}
              doc={ev.layout ?? null}
              groupsById={groupsById}
              selected={selected}
              onToggle={toggle}
              onToggleAll={toggleAll}
              onOpen={openParty}
              onDelete={deleteParty}
              onPickTable={pickTable}
              pending={pending}
              dups={dups}
              dupGroups={dupGroups}
              filePos={filePos}
              onReveal={revealAll}
              prio={prio}
              info={info}
              locked={locked}
            />
            {selectedParties.length > 0 && (
              <BulkBar
                parties={selectedParties}
                onClear={clearSelection}
                onDelete={ps => setDlg({ kind: 'delete', parties: ps })}
                onMoveTable={() => setPickFor(selectedParties.map(p => p.id))}
                notify={notify}
                locked={locked}
              />
            )}
          </>
        )}
      </div>

      {assignVisited && (
        <div hidden={sub !== 'assign'}>
          <AssignBoard assign={assign} pending={pending} locked={locked} />
        </div>
      )}

      {pickFor && (
        <TablePicker
          ids={pickFor}
          prio={prio}
          info={info}
          onPick={(ids, tableId) => void runAssign(ids, tableId)}
          onClose={() => setPickFor(null)}
          locked={locked}
        />
      )}
      {chairFor && (
        <ChairPickerDialog
          tableId={chairFor.tableId}
          focusPartyId={chairFor.partyId}
          assign={assign}
          locked={locked}
          onClose={() => setChairFor(null)}
        />
      )}
      {dlg?.kind === 'party' && (
        <PartyDialog
          key={dlg.party?.id ?? 'new'}
          party={dlg.party ? partiesById.get(dlg.party.id) ?? dlg.party : null}
          onClose={() => setDlg(null)}
          notify={notify}
          locked={locked}
        />
      )}
      {dlg?.kind === 'delete' && (
        <DeleteDialog
          parties={dlg.parties}
          onClose={() => setDlg(null)}
          onDeleted={ids => setSelected(cur => {
            const next = new Set(cur)
            for (const id of ids) next.delete(id)
            return next
          })}
          notify={notify}
        />
      )}
      {dlg?.kind === 'import' && <ImportDialog onClose={() => setDlg(null)} notify={notify} locked={locked} />}
      {dlg?.kind === 'groups' && <GroupsDialog onClose={() => setDlg(null)} notify={notify} locked={locked} />}
      {dlg?.kind === 'links' && (
        <LinksDialog
          parties={linksFiltered ? view.rows : parties}
          filteredCount={linksFiltered ? view.rows.length : null}
          codes={codes}
          onClose={() => setDlg(null)}
        />
      )}
      {assignDialog}
      <ActionToast value={action} onClose={closeAction} raised={sub === 'list' && selectedParties.length > 0} />
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
