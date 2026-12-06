'use client'
// ===== ร้านผังงานแต่ง: แถบทำพร้อมกันหลายรายการ (แสดงเมื่อเลือกแขก) =====
// ย้ายไปโต๊ะ (seat_assign) · ตั้งฝ่าย / กลุ่ม / ป้าย / สถานะตอบรับ / อนุมัติ (seat_bulk_update_parties) · ลบ (DeleteDialog)
// seat_bulk_update_parties ตอบแค่จำนวน → หลังสำเร็จอัปเดตข้อมูลจากเซิร์ฟเวอร์ (sync) ก่อนแจ้ง
import { useMemo, useRef, useState } from 'react'
import { CheckCheck, Flag, FolderInput, MoveRight, Tags, Trash2, Users, X } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { RSVP_LABEL, SIDE_LABEL, type SeatParty, type SeatRsvp, type SeatSide } from '@/lib/seating'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import TableSelect, { useTableOptions } from './TableSelect'
import type { AssignMove, AssignOutcome, Notify } from './useAssign'

type Kind = 'table' | 'side' | 'group' | 'flags' | 'rsvp'

export default function BulkBar({
  parties, onClear, onDelete, notify, assign, locked,
}: {
  parties: SeatParty[]
  onClear: () => void
  onDelete: (parties: SeatParty[]) => void
  notify: Notify
  assign: (moves: AssignMove[], successText?: string) => Promise<AssignOutcome>
  locked: boolean
}) {
  const store = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const [kind, setKind] = useState<Kind | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const busyRef = useRef(false)
  const reviewCount = parties.filter(p => p.needs_review).length

  async function patch(p: Record<string, unknown>, label: string): Promise<boolean> {
    if (busyRef.current || !store.event || locked) return false
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const res = await seatRpc(sb, 'seat_bulk_update_parties', { p_event_id: store.event.id, p_ids: parties.map(x => x.id), p_patch: p })
      if (res.ok) {
        const n = Number((res.data as { updated?: unknown } | null)?.updated) || 0
        await store.sync()
        notify({ ok: true, text: `${label} ${n} รายการแล้ว` })
        setKind(null)
        onClear()
        return true
      }
      if (res.answered) setMsg({ tone: 'err', text: seatErrorText(res.error) })
      else {
        setMsg({ tone: 'warn', text: UNSURE_MSG })
        void store.sync()
      }
      return false
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  async function approve() {
    await patch({ needs_review: false }, 'อนุมัติ')
  }

  return (
    <>
      <div
        className="bottom-bar sticky bottom-0 z-20 -mx-3 px-3 pt-2 sm:-mx-4 sm:px-4 md:mx-0 md:rounded-xl md:border md:px-3"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
        role="region"
        aria-label="ทำกับแขกที่เลือก"
      >
        <div className="flex items-center justify-between gap-2 pb-2">
          <p className="text-sm font-semibold text-gray-900">เลือกแล้ว {parties.length} รายการ</p>
          <button type="button" className="btn-ghost" onClick={onClear}>
            <X {...ICON_SM} />
            เลิกเลือก
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button type="button" className="btn-secondary shrink-0" disabled={locked} onClick={() => setKind('table')}>
            <MoveRight {...ICON_SM} />ย้ายไปโต๊ะ…
          </button>
          <button type="button" className="btn-secondary shrink-0" disabled={locked} onClick={() => setKind('side')}>
            <Users {...ICON_SM} />ตั้งฝ่าย
          </button>
          <button type="button" className="btn-secondary shrink-0" disabled={locked} onClick={() => setKind('group')}>
            <FolderInput {...ICON_SM} />ตั้งกลุ่ม
          </button>
          <button type="button" className="btn-secondary shrink-0" disabled={locked} onClick={() => setKind('flags')}>
            <Tags {...ICON_SM} />ป้าย
          </button>
          <button type="button" className="btn-secondary shrink-0" disabled={locked} onClick={() => setKind('rsvp')}>
            <Flag {...ICON_SM} />ตอบรับ
          </button>
          {reviewCount > 0 && (
            <button type="button" className="btn-secondary shrink-0" disabled={locked || busy} onClick={() => void approve()}>
              <CheckCheck {...ICON_SM} />อนุมัติ ({reviewCount})
            </button>
          )}
          <button type="button" className="btn-danger-soft shrink-0" disabled={locked} onClick={() => onDelete(parties)}>
            <Trash2 {...ICON_SM} />ลบ
          </button>
        </div>
        {msg && !kind && <DialogMessage tone={msg.tone} text={msg.text} />}
      </div>

      {kind && (
        <BulkDialog
          kind={kind}
          count={parties.length}
          busy={busy}
          msg={msg}
          onClose={() => { if (!busy) { setKind(null); setMsg(null) } }}
          onPatch={(p, label) => void patch(p, label)}
          onMove={async tableId => {
            setBusy(true)
            try {
              const out = await assign(parties.map(p => ({ party_id: p.id, table_id: tableId })), tableId ? 'ย้ายโต๊ะแล้ว' : 'เอาออกจากโต๊ะแล้ว')
              if (out === 'applied') { setKind(null); onClear() }
            } finally {
              setBusy(false)
            }
          }}
        />
      )}
    </>
  )
}

function BulkDialog({
  kind, count, busy, msg, onClose, onPatch, onMove,
}: {
  kind: Kind
  count: number
  busy: boolean
  msg: { tone: 'err' | 'warn'; text: string } | null
  onClose: () => void
  onPatch: (p: Record<string, unknown>, label: string) => void
  onMove: (tableId: string | null) => Promise<void>
}) {
  const { event, groups, fills } = useSeatEvent()
  const options = useTableOptions(event?.layout, fills)
  const [table, setTable] = useState<string | null>(null)
  const [group, setGroup] = useState<string>('')
  const titles: Record<Kind, string> = {
    table: 'ย้ายไปโต๊ะ', side: 'ตั้งฝ่าย', group: 'ตั้งกลุ่ม', flags: 'ตั้งป้าย', rsvp: 'ตั้งสถานะตอบรับ',
  }
  const flagRows: { key: 'vip' | 'no_pork' | 'vegetarian'; label: string }[] = [
    { key: 'vip', label: 'VIP' }, { key: 'no_pork', label: 'ไม่ทานหมู' }, { key: 'vegetarian', label: 'มังสวิรัติ' },
  ]

  return (
    <DialogShell
      title={`${titles[kind]} (${count} รายการ)`}
      icon={<CheckCheck {...ICON} />}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
          {(kind === 'table' || kind === 'group') ? (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={() => {
                  if (kind === 'table') void onMove(table)
                  else onPatch({ group_id: group || null }, group ? 'ตั้งกลุ่ม' : 'เอาออกจากกลุ่ม')
                }}
              >
                {busy ? 'กำลังบันทึก...' : 'บันทึก'}
              </button>
            </div>
          ) : (
            <div className="flex justify-end">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            </div>
          )}
        </>
      }
    >
      {kind === 'table' && (
        <div>
          <label className="field-label" htmlFor="bulk-table">โต๊ะปลายทาง</label>
          <TableSelect id="bulk-table" value={table} onChange={setTable} options={options} noneLabel="เอาออกจากโต๊ะ (ยังไม่มีโต๊ะ)" />
          <p className="field-hint">โต๊ะจะเกินที่นั่ง ระบบจะถามก่อนบันทึก</p>
        </div>
      )}
      {kind === 'side' && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(['groom', 'bride', 'both'] as SeatSide[]).map(s => (
            <button key={s} type="button" className="choice" disabled={busy} onClick={() => onPatch({ side: s }, `ตั้ง${SIDE_LABEL[s]}`)}>
              {SIDE_LABEL[s]}
            </button>
          ))}
        </div>
      )}
      {kind === 'group' && (
        <div>
          <label className="field-label" htmlFor="bulk-group">กลุ่ม</label>
          <select id="bulk-group" className="input" value={group} onChange={e => setGroup(e.target.value)}>
            <option value="">ไม่มีกลุ่ม</option>
            {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
      )}
      {kind === 'flags' && (
        <ul className="space-y-2">
          {flagRows.map(f => (
            <li key={f.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 p-2">
              <span className="font-medium text-gray-900">{f.label}</span>
              <span className="flex gap-2">
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => onPatch({ [f.key]: true }, `ติดป้าย ${f.label}`)}>ติดป้าย</button>
                <button type="button" className="btn-ghost" disabled={busy} onClick={() => onPatch({ [f.key]: false }, `เอาป้าย ${f.label} ออก`)}>เอาออก</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {kind === 'rsvp' && (
        <div className="grid grid-cols-2 gap-2">
          {(['yes', 'no', 'maybe', 'pending'] as SeatRsvp[]).map(r => (
            <button key={r} type="button" className="choice" disabled={busy} onClick={() => onPatch({ rsvp: r }, `ตั้งเป็น "${RSVP_LABEL[r]}"`)}>
              {RSVP_LABEL[r]}
            </button>
          ))}
        </div>
      )}
    </DialogShell>
  )
}
