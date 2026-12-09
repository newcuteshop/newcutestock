'use client'
// ===== ร้านผังงานแต่ง: แถบทำพร้อมกันหลายรายการ (แสดงเมื่อเลือกแขก — ติดล่างจอ) =====
// ย้ายไปโต๊ะ… (หน้าต่างเลือกโต๊ะเดียวกับในแถว — TablePicker) · ตั้งฝ่าย / กลุ่ม / ป้าย / สถานะตอบรับ / อนุมัติ (seat_bulk_update_parties) · ลบ (DeleteDialog)
// seat_bulk_update_parties ตอบแค่จำนวน → หลังสำเร็จอัปเดตข้อมูลจากเซิร์ฟเวอร์ (sync) ก่อนแจ้ง
// 08/12/2569: "เลือก N รายชื่อ · X คน" + ปุ่มหลัก "ย้ายไปโต๊ะ…" ใหญ่ชัด (iPad) ; มือถือ คำสั่งอื่นพับไว้ใต้ "คำสั่งอื่น"
// 09/12/2569 บอส: "ทำปุ่มตั้งความสำคัญเลยครับ" → "ความสำคัญ" A/B/C/D/เอาออก (seat_bulk_update_parties {priority} — supabase-fix-17)
//   ความสำคัญเก็บในหมายเหตุ "ความสำคัญ X" : เซิร์ฟเวอร์แทนที่ของเดิม หมายเหตุส่วนอื่นอยู่ครบ (ไม่เขียนหมายเหตุทั้งช่องจากเครื่องนี้)
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { CheckCheck, ChevronDown, Flag, FolderInput, MoreHorizontal, MoveRight, Star, Tags, Trash2, Users, X } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { RSVP_LABEL, SIDE_LABEL, type SeatParty, type SeatRsvp, type SeatSide } from '@/lib/seating'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { PRIO_LETTERS, TONE, countText, peopleOf, prioTone } from './guestUx'
import type { Notify } from './useAssign'

type Kind = 'side' | 'group' | 'flags' | 'rsvp' | 'prio'

export default function BulkBar({
  parties, onClear, onDelete, onMoveTable, notify, locked,
}: {
  parties: SeatParty[]
  onClear: () => void
  onDelete: (parties: SeatParty[]) => void
  /** เปิดหน้าต่างเลือกโต๊ะสำหรับรายชื่อที่เลือก */
  onMoveTable: () => void
  notify: Notify
  locked: boolean
}) {
  const store = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const [kind, setKind] = useState<Kind | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const [more, setMore] = useState(false)
  const busyRef = useRef(false)
  const reviewCount = parties.filter(p => p.needs_review).length
  const people = parties.reduce((s, p) => s + peopleOf(p), 0)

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
      if (res.answered) setMsg({ tone: 'err', text: 'priority' in p && fix17Missing(res.error) ? FIX17_MISSING_MSG : seatErrorText(res.error) })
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
        className="bottom-bar sticky bottom-0 z-20 -mx-3 px-3 pt-2.5 sm:-mx-4 sm:px-4 md:mx-0 md:rounded-xl md:border md:border-brand-300 md:px-3"
        style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}
        role="region"
        aria-label="ทำกับแขกที่เลือก"
      >
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-base font-bold text-gray-900 tabular-nums">
            เลือก {countText(parties.length, people)}
          </p>
          <button type="button" className="btn-primary min-h-[48px] px-5 text-base" disabled={locked} onClick={onMoveTable}>
            <MoveRight {...ICON_SM} />ย้ายไปโต๊ะ…
          </button>
          <button type="button" className="btn-secondary md:hidden" aria-expanded={more} onClick={() => setMore(v => !v)}>
            <MoreHorizontal {...ICON_SM} />คำสั่งอื่น
            <ChevronDown {...ICON_SM} className={clsx('transition-transform', more && 'rotate-180')} />
          </button>
          <button type="button" className="btn-ghost" onClick={onClear}>
            <X {...ICON_SM} />
            เลิกเลือก
          </button>
        </div>
        <div className={clsx('flex-wrap gap-2 pt-2', more ? 'flex' : 'hidden md:flex')}>
          <button type="button" className="btn-secondary" disabled={locked} onClick={() => setKind('side')}>
            <Users {...ICON_SM} />ตั้งฝ่าย
          </button>
          <button type="button" className="btn-secondary" disabled={locked} onClick={() => setKind('group')}>
            <FolderInput {...ICON_SM} />ตั้งกลุ่ม
          </button>
          <button type="button" className="btn-secondary" disabled={locked} onClick={() => setKind('prio')}>
            <Star {...ICON_SM} />ความสำคัญ
          </button>
          <button type="button" className="btn-secondary" disabled={locked} onClick={() => setKind('flags')}>
            <Tags {...ICON_SM} />ป้าย
          </button>
          <button type="button" className="btn-secondary" disabled={locked} onClick={() => setKind('rsvp')}>
            <Flag {...ICON_SM} />ตอบรับ
          </button>
          {reviewCount > 0 && (
            <button type="button" className="btn-secondary" disabled={locked || busy} onClick={() => void approve()}>
              <CheckCheck {...ICON_SM} />อนุมัติ ({reviewCount})
            </button>
          )}
          <button type="button" className="btn-danger-soft" disabled={locked} onClick={() => onDelete(parties)}>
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
        />
      )}
    </>
  )
}

function BulkDialog({
  kind, count, busy, msg, onClose, onPatch,
}: {
  kind: Kind
  count: number
  busy: boolean
  msg: { tone: 'err' | 'warn'; text: string } | null
  onClose: () => void
  onPatch: (p: Record<string, unknown>, label: string) => void
}) {
  const { groups } = useSeatEvent()
  const [group, setGroup] = useState<string>('')
  const titles: Record<Kind, string> = {
    side: 'ตั้งฝ่าย', group: 'ตั้งกลุ่ม', flags: 'ตั้งป้าย', rsvp: 'ตั้งสถานะตอบรับ', prio: 'ตั้งความสำคัญ',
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
          {kind === 'group' ? (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={() => onPatch({ group_id: group || null }, group ? 'ตั้งกลุ่ม' : 'เอาออกจากกลุ่ม')}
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
      {kind === 'prio' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRIO_LETTERS.map(l => (
              <button key={l} type="button" className="choice justify-center gap-2" disabled={busy} aria-label={`ความสำคัญ ${l}`}
                onClick={() => onPatch({ priority: l }, `ตั้งความสำคัญ ${l}`)}>
                <span aria-hidden="true" className={clsx('inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-md border px-1 text-sm font-bold', TONE[prioTone(l)].chip)}>{l}</span>
              </button>
            ))}
          </div>
          <button type="button" className="btn-ghost w-full" disabled={busy} onClick={() => onPatch({ priority: null }, 'เอาความสำคัญออก')}>
            เอาความสำคัญออก
          </button>
          <p className="text-xs text-gray-600">แทนที่ความสำคัญเดิมของทุกรายชื่อที่เลือก · หมายเหตุอื่นอยู่ครบ</p>
        </div>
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

/** 09/12/2569 ฐานข้อมูลยังไม่ได้รัน supabase-fix-17 (ตัวเก่าตอบ "แก้พร้อมกันได้เฉพาะ …" โดยไม่มีคำว่าความสำคัญ) */
const FIX17_MISSING_MSG = 'ฐานข้อมูลยังไม่รองรับการตั้งความสำคัญหลายรายชื่อ — ต้องรันไฟล์ supabase-fix-17-seating-priority.sql ก่อน (ยังไม่มีใครถูกแก้ · ตั้งทีละคนได้ที่หน้าแก้ไขแขก)'
function fix17Missing(err: unknown): boolean {
  const m = err && typeof err === 'object' ? (err as { message?: unknown }).message : null
  return typeof m === 'string' && m.includes('แก้พร้อมกันได้เฉพาะ') && !m.includes('ความสำคัญ')
}
