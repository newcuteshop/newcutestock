'use client'
// ===== ร้านผังงานแต่ง: แท็บ "แขก" — สรุปตอบรับ · รอตรวจ · รายชื่อ (กรอง/ค้นหา/เลือกหลายรายการ) · จัดที่นั่ง =====
// อยู่ใน SeatEventProvider (useSeatEvent) ; active = แท็บนี้กำลังแสดง → อัปเดตข้อมูลทุก 60 วินาที
// ทุกการเขียนผ่าน RPC แล้วรวมผลเข้า store ทันที (ไม่ต้องรอรอบอัปเดต) ; งานเก็บถาวร/ลบข้อมูลส่วนตัวแล้ว = ดูอย่างเดียว
import { useCallback, useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import { AlertTriangle, Armchair, ListChecks, List, Upload, UserPlus, Users } from 'lucide-react'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import type { SeatParty } from '@/lib/seating'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import BulkBar from './BulkBar'
import DeleteDialog from './DeleteDialog'
import ExportMenu from './ExportMenu'
import FilterBar, { applyGuestView, type GuestFilter, type GuestSort } from './FilterBar'
import GroupsDialog from './GroupsDialog'
import GuestList from './GuestList'
import ImportDialog from './ImportDialog'
import LinksDialog from './LinksDialog'
import PartyDialog from './PartyDialog'
import ReviewList from './ReviewList'
import RsvpSummary from './RsvpSummary'
import AssignBoard from './AssignBoard'
import { partyWords, tableCodeMap } from './partyBits'
import { dupNameCounts } from '@/lib/seatingSearch'
import { useSeatAssign } from './useAssign'

type Dlg =
  | { kind: 'party'; party: SeatParty | null }
  | { kind: 'delete'; parties: SeatParty[] }
  | { kind: 'import' }
  | { kind: 'groups' }
  | { kind: 'links' }
  | null

const POLL_MS = 60000

export default function GuestsTab(props: { active: boolean }): JSX.Element {
  const { active } = props
  const store = useSeatEvent()
  const { event, parties, groups, partiesById, setPollMs } = store
  const [toast, setToast] = useToast()
  const notify = useCallback((t: { ok: boolean; text: string }) => setToast(t), [setToast])
  const { assign, pending, dialog: assignDialog } = useSeatAssign(notify)

  const [sub, setSub] = useState<'list' | 'assign'>('list')
  const [assignVisited, setAssignVisited] = useState(false)
  const [filter, setFilter] = useState<GuestFilter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<GuestSort>('name')
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [selectMode, setSelectMode] = useState(false)
  const [dlg, setDlg] = useState<Dlg>(null)

  // แท็บที่แสดงอยู่เป็นผู้ตั้งระยะอัปเดต
  useEffect(() => {
    if (active) setPollMs(POLL_MS)
  }, [active, setPollMs])

  const groupsById = useMemo(() => new Map(groups.map(g => [g.id, g])), [groups])
  const codes = useMemo(() => tableCodeMap(event?.layout), [event?.layout])
  const words = useMemo(() => new Map(parties.map(p => [p.id, partyWords(p)])), [parties])
  const dups = useMemo(() => dupNameCounts(parties), [parties])
  const view = useMemo(() => applyGuestView(parties, filter, query, sort, words, codes, dups), [parties, filter, query, sort, words, codes, dups])
  const selectedParties = useMemo(
    () => Array.from(selected).map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p),
    [selected, partiesById],
  )

  // กลุ่มที่ถูกลบหายจากรายการ → ตัวกรองกลุ่มนั้นกลับเป็นทั้งหมด
  useEffect(() => {
    if (filter.startsWith('g:') && !groupsById.has(filter.slice(2))) setFilter('all')
  }, [filter, groupsById])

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
  const clearSelection = useCallback(() => {
    setSelected(new Set())
    setSelectMode(false)
  }, [])

  if (!event) return <div />
  const locked = event.archived || !!event.purged_at
  const filtered = filter !== 'all' || query.trim() !== ''

  function openSub(s: 'list' | 'assign') {
    setSub(s)
    if (s === 'assign') setAssignVisited(true)
  }

  return (
    <div className="space-y-4">
      {locked && (
        <div className="alert-warn" role="status">
          <AlertTriangle {...ICON_SM} />
          <p>{event.purged_at ? 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว — ดูได้อย่างเดียว' : 'งานนี้เก็บถาวรแล้ว — เปิดกลับในแท็บ "สรุป & ตั้งค่างาน" ก่อนแก้ไข'}</p>
        </div>
      )}

      <RsvpSummary parties={parties} />

      <ReviewList
        onOpen={p => setDlg({ kind: 'party', party: p })}
        onDelete={ps => setDlg({ kind: 'delete', parties: ps })}
        notify={notify}
        locked={locked}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="มุมมองแท็บแขก" className="grid grid-cols-2 gap-1 rounded-xl border border-gray-200 bg-white p-1">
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
            event={event}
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
              parties={parties}
              dups={dups}
              groups={groups}
              filter={filter}
              onFilter={setFilter}
              query={query}
              onQuery={setQuery}
              sort={sort}
              onSort={setSort}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-gray-600" aria-live="polite">
                แสดง {view.rows.length} จาก {parties.length} รายการ{view.searching ? ' (เรียงตามความตรงของชื่อ)' : ''}
              </p>
              <button type="button" className="btn-ghost md:hidden" aria-pressed={selectMode}
                onClick={() => (selectMode ? clearSelection() : setSelectMode(true))}>
                <ListChecks {...ICON_SM} />
                {selectMode ? 'เลิกเลือก' : 'เลือกหลายรายการ'}
              </button>
            </div>
            <GuestList
              rows={view.rows}
              dups={dups}
              groupsById={groupsById}
              codes={codes}
              selected={selected}
              selectMode={selectMode}
              onToggle={toggle}
              onToggleAll={toggleAll}
              onSelectMode={setSelectMode}
              onOpen={p => setDlg({ kind: 'party', party: p })}
              pending={pending}
            />
            {selectedParties.length > 0 && (
              <BulkBar
                parties={selectedParties}
                onClear={clearSelection}
                onDelete={ps => setDlg({ kind: 'delete', parties: ps })}
                notify={notify}
                assign={assign}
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
          parties={filtered ? view.rows : parties}
          filteredCount={filtered ? view.rows.length : null}
          codes={codes}
          onClose={() => setDlg(null)}
        />
      )}
      {assignDialog}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
