'use client'
// ===== ร้านผังงานแต่ง: จัดที่นั่ง — รายชื่อ (ซ้าย/บน) + โต๊ะ (การ์ด หรือ ผัง) =====
// สองวิธี (ใช้ได้ทั้งคู่): (ก) ลากชิปชื่อไปวางที่โต๊ะ (มือถือ: กดค้างแล้วลาก) (ข) แตะชื่อเพื่อเลือก (หลายคนได้) แล้วแตะโต๊ะ
// วางกลับที่รายชื่อ / กด × = เอาออกจากโต๊ะ ; ทุกการย้ายผ่าน seat_assign (โต๊ะจะเกิน = ถามก่อน) แสดงผลหลังเซิร์ฟเวอร์ยืนยัน
// fix-14: โต๊ะที่มีเลขที่นั่ง → ระบบเลือกเก้าอี้ติดกันให้ตอนจัดลงโต๊ะ ; ปุ่ม "ผังที่นั่ง" เปิดหน้าต่างเลือก/สลับเก้าอี้
// แตะโต๊ะ (ผัง/การ์ด) โดยยังไม่ได้เลือกชื่อ = หน้าต่างโต๊ะ (TableGuestsDialog): ดูคนที่นั่ง + ติ๊กเลือกแขกลงโต๊ะนั้น (ทางเดียวกับ move ด้านล่าง)
// 08/12/2569 สีชุดเดียวกับแท็บรายชื่อ: รายชื่อกรองตาม ฝ่าย / ตอบรับ / กลุ่ม (ชิปมีจำนวนคน) · ชิปแขกแถบสีฝ่าย + วงตอบรับ
//            การ์ดโต๊ะสีสถานะเดียวกับผัง + รหัสสีโซน · เลือกชื่อไว้ = แถบล่างเด่น "เลือก N รายชื่อ · X คน — แตะโต๊ะในผังหรือการ์ด"
import { useCallback, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { CheckSquare, FolderInput, LayoutGrid, Map as MapIcon, MousePointerClick, Search, Sparkles, X } from 'lucide-react'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import type { SeatParty } from '@/lib/seating'
import { partyNeed, tablesOf } from '@/lib/seating'
import { byFileOrder, searchParties } from '@/lib/seatingSearch'
import { formatSeatLabels } from '@/lib/seatingChairs'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import AssignMap from './AssignMap'
import AssignGroupDialog from './AssignGroupDialog'
import AutoSeatDialog from './AutoSeatDialog'
import ChairPickerDialog from './ChairPickerDialog'
import { seatNoteOf, seatTextOf, tableItemOf, withSuggestedChairs } from './chairMoves'
import PartyChip from './PartyChip'
import TableCards, { type TableCardData } from './TableCards'
import TableGuestsDialog from './TableGuestsDialog'
import { useTableOptions } from './TableSelect'
import { FillChip, partyWords } from './partyBits'
import { useDragParty, type DropTarget } from './useDragParty'
import type { AssignFn, AssignOutcome, Notify } from './useAssign'
import { FacetChip, RSVP_CHIPS, SIDE_CHIPS } from './FilterBar'
import { ZoneCode, useTableInfo } from './TableButton'
import { ALL_FACETS, countText, facetCounts, facetPeople, hasArrived, isUnseated, matchFacets, peopleOf, type GuestFacets, type RsvpFacet, type SideFacet } from './guestUx'

type ListMode = 'unassigned' | 'all'

export default function AssignBoard({
  assign, pending, locked,
}: {
  assign: AssignFn
  pending: ReadonlySet<string>
  locked: boolean
}) {
  const { event, parties, groups, fills, partiesById } = useSeatEvent()
  const [view, setView] = useState<'cards' | 'map'>('cards')
  const [listMode, setListMode] = useState<ListMode>('unassigned')
  const [query, setQuery] = useState('')
  const [side, setSide] = useState<SideFacet>('all')
  const [rsvp, setRsvp] = useState<RsvpFacet>('all')
  const [group, setGroup] = useState('all')
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [focusTable, setFocusTable] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'group' | 'auto' | null>(null)
  const [pickerFor, setPickerFor] = useState<{ tableId: string; partyId?: string; notify?: Notify } | null>(null)
  const [tableDialog, setTableDialog] = useState<string | null>(null)
  // ปิดหน้าต่างโต๊ะ/ผังที่นั่งแล้วคืนโฟกัสให้ปุ่มที่เปิด (ผู้ใช้คีย์บอร์ด/โปรแกรมอ่านจอไม่หลุดไปบนสุดของหน้า)
  const tableReturnFocus = useRef<HTMLElement | null>(null)
  const pickerReturnFocus = useRef<HTMLElement | null>(null)
  const groupsById = useMemo(() => new Map(groups.map(g => [g.id, g])), [groups])
  const options = useTableOptions(event?.layout, fills)
  const info = useTableInfo(event?.layout)
  const kts = event?.kids_take_seat ?? true

  // 11/12/2569 รอตรวจที่เช็คอินแล้ว = นั่งโต๊ะจริง → อยู่ในรายชื่อ/การ์ดโต๊ะ (ชื่อใต้โต๊ะตรงกับตัวเลขความเต็ม)
  const active = useMemo(() => parties.filter(p => !p.needs_review || hasArrived(p)), [parties])
  const words = useMemo(() => new Map(active.map(p => [p.id, partyWords(p)])), [active])
  // กลุ่มที่ถูกลบ = กลับเป็นทุกกลุ่ม
  const groupKey = group !== 'all' && group !== 'none' && !groupsById.has(group) ? 'all' : group
  const facets: GuestFacets = useMemo(
    () => ({ ...ALL_FACETS, table: listMode === 'unassigned' ? 'unseated' : 'all', side, rsvp, group: groupKey }),
    [listMode, side, rsvp, groupKey],
  )
  const counts = useMemo(() => facetCounts(active, facets), [active, facets])
  // 11/12/2569 คิว "ยังไม่มีโต๊ะ" มีคนตอบไม่มาแต่เช็คอินแล้วได้ → ชิป "ไม่มา" ต้องเลือกได้ (ไม่ล้างตัวกรองตอนสลับมาคิว)
  const noInQueue = useMemo(() => active.some(p => p.rsvp === 'no' && isUnseated(p)), [active])

  const listRows = useMemo(() => {
    const base = active.filter(p => matchFacets(p, facets))
    if (query.trim()) {
      const hits = searchParties(base, p => words.get(p.id) ?? [], query)
      if (hits.length > 0 || query.trim().length >= 2) return hits.map(h => h.row)
    }
    return base.slice().sort(byFileOrder)
  }, [active, facets, query, words])

  const byTable = useMemo(() => {
    const m = new Map<string, SeatParty[]>()
    for (const p of active) {
      if (!p.table_id) continue
      const list = m.get(p.table_id) ?? []
      list.push(p)
      m.set(p.table_id, list)
    }
    for (const list of Array.from(m.values())) list.sort(byFileOrder)
    return m
  }, [active])

  const roles = useMemo(() => new Map(tablesOf(event?.layout).map(t => [t.id, t.role])), [event?.layout])
  const cards: TableCardData[] = useMemo(
    () => options.map(o => ({ ...o, role: roles.get(o.id), parties: byTable.get(o.id) ?? [], item: tableItemOf(event?.layout, o.id), zone: info.byId.get(o.id) })),
    [options, roles, byTable, event?.layout, info],
  )

  const selectedList = useMemo(() => Array.from(selected).map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p), [selected, partiesById])
  const selectedSeats = selectedList.reduce((s, p) => s + partyNeed(p, kts), 0)
  const selectedPeople = selectedList.reduce((s, p) => s + peopleOf(p), 0)

  const toggle = useCallback((id: string) => {
    setSelected(cur => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])
  const clear = useCallback(() => setSelected(new Set()), [])

  const move = useCallback(async (ids: string[], tableId: string | null, opts?: { successText?: string; notify?: Notify }): Promise<AssignOutcome> => {
    const code = tableId ? options.find(o => o.id === tableId)?.code ?? '' : ''
    const moves = withSuggestedChairs(event?.layout, parties, ids.map(id => ({ party_id: id, table_id: tableId })), kts)
    const withSeats = moves.filter(m => m.chairs && m.chairs.length > 0)
    const item = tableItemOf(event?.layout, tableId)
    const seatText = withSeats.length === 1 && item?.seatno
      ? formatSeatLabels((withSeats[0].chairs ?? []).map(k => item.seatno?.labels[k] ?? '').filter(Boolean))
      : ''
    const text = opts?.successText ?? (tableId ? `จัดลงโต๊ะ ${code} แล้ว${seatText ? ` · ที่นั่ง ${seatText}` : ''}` : 'เอาออกจากโต๊ะแล้ว')
    const out = await assign(moves, text, opts?.notify ? { notify: opts.notify } : undefined)
    if (out === 'applied') setSelected(cur => {
      if (!ids.some(id => cur.has(id))) return cur
      const next = new Set(cur)
      for (const id of ids) next.delete(id)
      return next
    })
    return out
  }, [assign, options, event?.layout, parties, kts])
  const seatNote = useCallback((p: SeatParty) => seatNoteOf(event?.layout, p, kts), [event?.layout, kts])
  const openSeatChart = useCallback((tableId: string, notify?: Notify) => {
    pickerReturnFocus.current = activeEl()
    setPickerFor(notify ? { tableId, notify } : { tableId })
  }, [])
  const closePicker = useCallback(() => {
    setPickerFor(null)
    restoreFocus(pickerReturnFocus)
  }, [])
  const closeTableDialog = useCallback(() => {
    setTableDialog(null)
    restoreFocus(tableReturnFocus)
  }, [])

  const drag = useDragParty({
    disabled: locked,
    idsFor: id => (selected.has(id) ? Array.from(selected) : [id]),
    labelFor: ids => {
      const first = partiesById.get(ids[0])
      return ids.length > 1 ? `${first?.name ?? ''} และอีก ${ids.length - 1}` : first?.name ?? ''
    },
    onDrop: (ids, t: DropTarget) => {
      // ปล่อยบนสิ่งที่ไม่ใช่โต๊ะในผังนี้ (เช่น รูปตัวอย่างในคำอธิบายสี) = ไม่ทำอะไร — ไม่ส่งรหัสโต๊ะปลอมไปที่เซิร์ฟเวอร์
      if (t.kind === 'table' && !options.some(o => o.id === t.tableId)) return
      void move(ids, t.kind === 'table' ? t.tableId : null)
    },
  })

  const onChipTap = useCallback((id: string) => {
    if (drag.consumeDragClick()) return
    toggle(id)
  }, [drag, toggle])

  const onTableTap = useCallback((tableId: string) => {
    if (selected.size > 0 && !locked) void move(Array.from(selected), tableId)
    else {
      tableReturnFocus.current = activeEl()
      setFocusTable(tableId)
      setTableDialog(tableId)
    }
  }, [selected, locked, move])
  const codes = useMemo(() => new Map(options.map(o => [o.id, o.code])), [options])

  if (!event) return null
  const focus = focusTable ? cards.find(c => c.id === focusTable) ?? null : null
  const dialogTable = tableDialog ? cards.find(c => c.id === tableDialog) ?? null : null
  const unseatedPeople = facetPeople(counts, 'table', 'unseated')
  const allShown = listRows.slice(0, 400)
  const allShownSelected = allShown.length > 0 && allShown.every(p => selected.has(p.id))
  // ชิป "ทั้งหมด" สองแถวอ่านแยกไม่ออก → ทุกฝ่าย / ทุกสถานะ
  const sideChips = SIDE_CHIPS.map(c => (c.value === 'all' ? { ...c, label: 'ทุกฝ่าย' } : c))
  // คิว "ยังไม่มีโต๊ะ": ซ่อนชิป "ไม่มา" เฉพาะตอนไม่มีใครในคิว (11/12/2569 ตอบไม่มาแต่เช็คอินแล้ว = อยู่ในคิว → ตัวเลขชิปรวมกันครบ)
  const rsvpChips = RSVP_CHIPS
    .filter(c => listMode === 'all' || c.value !== 'no' || rsvp === 'no' || facetPeople(counts, 'rsvp', 'no') > 0)
    .map(c => (c.value === 'all' ? { ...c, label: 'ทุกสถานะ' } : c))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="มุมมองโต๊ะ" className="grid grid-cols-2 gap-1 rounded-xl border border-gray-200 bg-white p-1">
          {([['cards', 'การ์ดโต๊ะ', LayoutGrid], ['map', 'ผัง', MapIcon]] as const).map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              aria-pressed={view === k}
              onClick={() => setView(k)}
              className={clsx(
                'lift-hover lift-seg flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-4 text-sm whitespace-nowrap',
                view === k ? 'bg-brand-100 font-semibold text-brand-700' : 'font-medium text-gray-700 active:bg-gray-150 [@media(hover:hover)]:hover:bg-gray-100',
              )}
            >
              <Icon {...ICON_XS} />
              {label}
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <button type="button" className="btn-secondary" onClick={() => setDialog('group')} disabled={locked}>
          <FolderInput {...ICON_SM} />
          จัดทั้งกลุ่ม…
        </button>
        <button type="button" className="btn-secondary" onClick={() => setDialog('auto')} disabled={locked}>
          <Sparkles {...ICON_SM} />
          ให้ระบบจัดให้…
        </button>
      </div>

      <p className="text-sm text-gray-600">
        แตะโต๊ะเพื่อเลือกแขกลงโต๊ะนั้น · หรือแตะชื่อเพื่อเลือก (หลายคนได้) แล้วแตะโต๊ะ · หรือลากชื่อไปวางที่โต๊ะ (มือถือ: กดค้างแล้วลาก) · ลากกลับมาที่รายชื่อ = เอาออกจากโต๊ะ
      </p>

      <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        {/* รายชื่อ (วางที่นี่ = เอาออกจากโต๊ะ) */}
        <section
          data-drop-unassign=""
          aria-label="รายชื่อแขก"
          className={clsx(
            'card p-3 space-y-2 lg:sticky lg:top-2 lg:self-start',
            drag.over === 'unassign' && 'border-brand-600 bg-brand-50 ring-2 ring-brand-600',
          )}
        >
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-gray-200 p-1" role="group" aria-label="รายชื่อที่แสดง">
            <button type="button" aria-pressed={listMode === 'unassigned'} onClick={() => { setListMode('unassigned'); if (rsvp === 'no' && !noInQueue) setRsvp('all') }}
              className={clsx('min-h-[44px] rounded-md px-2 text-sm', listMode === 'unassigned' ? 'bg-brand-100 font-semibold text-brand-700' : 'text-gray-700')}>
              ยังไม่มีโต๊ะ
              <span className="ml-1.5 inline-block min-w-[1.5rem] rounded-full bg-white/80 px-1.5 text-xs font-semibold tabular-nums">{unseatedPeople}</span>
              <span className="sr-only"> คน</span>
            </button>
            <button type="button" aria-pressed={listMode === 'all'} onClick={() => setListMode('all')}
              className={clsx('min-h-[44px] rounded-md px-2 text-sm', listMode === 'all' ? 'bg-brand-100 font-semibold text-brand-700' : 'text-gray-700')}>
              ทั้งหมด
            </button>
          </div>
          <div className="relative">
            <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input type="search" className="input pl-10" placeholder="ค้นหาชื่อ" aria-label="ค้นหาแขกเพื่อจัดโต๊ะ" autoComplete="off"
              value={query} onChange={e => setQuery(e.target.value)} />
          </div>
          <div role="group" aria-label="ฝ่าย" className="flex flex-wrap gap-1.5">
            {sideChips.map(c => (
              <FacetChip key={c.value} def={c} on={side === c.value} n={facetPeople(counts, 'side', c.value)} onClick={() => setSide(c.value as SideFacet)} />
            ))}
          </div>
          <div role="group" aria-label="ตอบรับ" className="flex flex-wrap gap-1.5">
            {rsvpChips.map(c => (
              <FacetChip key={c.value} def={c} on={rsvp === c.value} n={facetPeople(counts, 'rsvp', c.value)} onClick={() => setRsvp(c.value as RsvpFacet)} />
            ))}
          </div>
          {groups.length > 0 && (
            <select className="input" aria-label="กลุ่ม" value={groupKey} onChange={e => setGroup(e.target.value)}>
              <option value="all">ทุกกลุ่ม ({facetPeople(counts, 'group', 'all')} คน)</option>
              <option value="none">ไม่มีกลุ่ม ({facetPeople(counts, 'group', 'none')} คน)</option>
              {groups.map(g => <option key={g.id} value={g.id}>{g.name} ({facetPeople(counts, 'group', g.id)} คน)</option>)}
            </select>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 text-xs text-gray-600" aria-live="polite">
              {countText(listRows.length, listRows.reduce((n, p) => n + peopleOf(p), 0))}
            </p>
            {allShown.length > 0 && !locked && (
              <button type="button" className="btn-ghost" aria-pressed={allShownSelected}
                onClick={() => setSelected(cur => {
                  const next = new Set(cur)
                  for (const p of allShown) {
                    if (allShownSelected) next.delete(p.id)
                    else next.add(p.id)
                  }
                  return next
                })}>
                <CheckSquare {...ICON_XS} />
                {allShownSelected ? 'เลิกเลือกที่แสดง' : 'เลือกทั้งหมดที่แสดง'}
              </button>
            )}
          </div>
          <ul className="max-h-[40dvh] space-y-1.5 overflow-y-auto overscroll-contain pr-1 lg:max-h-[calc(100dvh-16rem)]">
            {listRows.length === 0 && (
              <li className="px-2 py-6 text-center text-sm text-gray-500">
                {listMode === 'unassigned' && !query ? 'จัดโต๊ะครบทุกคนแล้ว' : 'ไม่พบชื่อ'}
              </li>
            )}
            {listRows.slice(0, 400).map(p => (
              <li key={p.id}>
                <PartyChip
                  p={p}
                  selected={selected.has(p.id)}
                  pending={pending.has(p.id)}
                  onClick={() => onChipTap(p.id)}
                  drag={drag.bind(p.id)}
                  groupColor={p.group_id ? groupsById.get(p.group_id)?.color : undefined}
                  disabled={locked}
                />
                {listMode === 'all' && p.table_id && (
                  <p className="flex items-center gap-1 px-2 pt-0.5 text-xs text-gray-600">อยู่โต๊ะ <ZoneCode info={info.byId.get(p.table_id)} /></p>
                )}
              </li>
            ))}
            {listRows.length > 400 && <li className="px-2 py-2 text-xs text-gray-600">แสดง 400 รายการแรก — ค้นหาชื่อเพื่อหาคนที่เหลือ</li>}
          </ul>
        </section>

        {/* โต๊ะ */}
        <section aria-label="โต๊ะ" className="min-w-0 space-y-3">
          {view === 'cards' ? (
            <TableCards
              tables={cards}
              selectedCount={selected.size}
              selectedNeed={selectedSeats}
              selected={selected}
              pending={pending}
              over={drag.over}
              groupsById={groupsById}
              onTableTap={onTableTap}
              onChipTap={onChipTap}
              onRemove={p => void move([p.id], null)}
              dragBind={drag.bind}
              locked={locked}
              onSeatChart={openSeatChart}
              seatNote={seatNote}
              kts={kts}
            />
          ) : (
            <>
              <AssignMap
                doc={event.layout}
                fills={fills}
                highlightId={drag.over && drag.over !== 'unassign' ? drag.over : tableDialog ?? focusTable}
                onTableTap={onTableTap}
              />
              {focus && (
                <div className="card p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex flex-wrap items-center gap-1.5 text-lg font-extrabold text-gray-900">
                      โต๊ะ <ZoneCode info={focus.zone} />{focus.title ? <span className="font-semibold text-gray-700">· {focus.title}</span> : null}
                    </p>
                    <FillChip fill={focus.fill} />
                  </div>
                  {focus.item?.seatno && (
                    <button type="button" className="btn-secondary min-h-[44px]" onClick={() => setPickerFor({ tableId: focus.id })}>
                      ผังที่นั่ง
                    </button>
                  )}
                  {focus.parties.length === 0 ? (
                    <p className="text-sm text-gray-500">ยังไม่มีแขก</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {focus.parties.map(p => (
                        <li key={p.id}>
                          <PartyChip p={p} selected={selected.has(p.id)} pending={pending.has(p.id)} onClick={() => onChipTap(p.id)}
                            drag={drag.bind(p.id)} onRemove={() => void move([p.id], null)}
                            groupColor={p.group_id ? groupsById.get(p.group_id)?.color : undefined} disabled={locked}
                            seatText={seatTextOf(event.layout, p, kts)} seatNote={seatNote(p)} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* แถบล่าง: เลือกอยู่ */}
      {selected.size > 0 && (
        <div className="bottom-bar sticky bottom-0 z-20 -mx-3 flex flex-wrap items-center gap-2 px-3 pt-2.5 sm:-mx-4 sm:px-4 md:mx-0 md:rounded-xl md:border md:border-brand-300"
          style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }} role="status">
          <MousePointerClick {...ICON_SM} className="shrink-0 text-brand-700" />
          <p className="min-w-0 flex-1 text-base text-gray-900">
            <span className="font-bold tabular-nums">เลือก {countText(selectedList.length, selectedPeople)}</span>
            {selectedSeats !== selectedPeople ? <span className="text-sm text-gray-600"> · ใช้ {selectedSeats} ที่นั่ง</span> : null}
            <span className="block text-sm font-semibold text-brand-700">แตะโต๊ะในผังหรือการ์ดเพื่อจัด</span>
          </p>
          <button type="button" className="btn-secondary" disabled={locked || selectedList.every(p => !p.table_id)}
            onClick={() => void move(Array.from(selected), null)}>
            เอาออกจากโต๊ะ
          </button>
          <button type="button" className="btn-ghost" onClick={clear}>
            <X {...ICON_SM} />
            เลิกเลือก
          </button>
        </div>
      )}

      {/* ชิปที่กำลังลาก */}
      {drag.drag && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[70] max-w-[16rem] truncate rounded-lg border border-brand-600 bg-white px-3 py-2 text-sm font-semibold text-gray-900"
          style={{ left: drag.drag.x + 12, top: drag.drag.y + 12 }}
        >
          {drag.drag.label}
        </div>
      )}

      {dialog === 'group' && <AssignGroupDialog onClose={() => setDialog(null)} assign={assign} locked={locked} />}
      {dialog === 'auto' && <AutoSeatDialog onClose={() => setDialog(null)} assign={assign} locked={locked} />}
      {dialogTable && (
        <TableGuestsDialog
          table={dialogTable}
          locked={locked}
          pending={pending}
          covered={!!pickerFor}
          codes={codes}
          onMove={move}
          onSeatChart={openSeatChart}
          onClose={closeTableDialog}
        />
      )}
      {pickerFor && (
        <ChairPickerDialog tableId={pickerFor.tableId} focusPartyId={pickerFor.partyId} assign={assign} locked={locked} onClose={closePicker}
          notify={pickerFor.notify} />
      )}
    </div>
  )
}

function activeEl(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const el = document.activeElement
  return el instanceof HTMLElement && el !== document.body ? el : null
}

/** คืนโฟกัสหลังหน้าต่างปิด (รอให้ DialogShell ถอดออกก่อน) — ปุ่มที่หายไปแล้ว = ไม่ทำอะไร */
function restoreFocus(ref: { current: HTMLElement | null }) {
  const el = ref.current
  ref.current = null
  if (!el || typeof window === 'undefined') return
  window.setTimeout(() => {
    if (el.isConnected) el.focus({ preventScroll: true })
  }, 0)
}
