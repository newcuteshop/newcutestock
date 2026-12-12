'use client'
// ===== ร้านผังงานแต่ง: จัดทั้งกลุ่ม/ทั้งฝ่ายลงโต๊ะในครั้งเดียว =====
// เลือกกลุ่มหรือฝ่าย → เลือกโต๊ะตามลำดับ (แตะเรียงเอง หรือ "โต๊ะว่างถัดไปอัตโนมัติ" ตามแถวบนลงล่าง) → เว้นที่ว่างต่อโต๊ะ
// → ดูตัวอย่าง → บันทึกด้วย seat_assign ครั้งเดียว (โต๊ะจะเกิน = ถามก่อน)
// 12/12/2569 (ผลตรวจรอบ 3): ปิด "เฉพาะที่ยังไม่มีโต๊ะ" — แขกที่มีโต๊ะแล้วแต่จัดใหม่ไม่ลง = คงโต๊ะเดิม และนับที่นั่งของเขาที่โต๊ะนั้น
//   (planKeepingSeated) — เดิมนับเป็นที่ว่าง ตัวอย่างดูพอดีแต่ยืนยันแล้วโต๊ะเกิน
import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { FolderInput } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON } from '@/components/theme/icons'
import { SIDE_LABEL, partyNeed, tableCode, type SeatSide } from '@/lib/seating'
import { thaiCollator } from '@/lib/seatingSearch'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { planGroupAssign } from './plan'
import { planKeepingSeated, plannableTables, toPlanParty, toPlanTables } from './planInput'
import { PlanPreview } from './AutoSeatDialog'
import { SwitchRow } from './partyBits'
import { intIn } from './guestRpc'
import type { AssignMove, AssignOutcome } from './useAssign'
import { withSuggestedChairs } from './chairMoves'
import { seatEligible } from './guestUx'
import { hasSeatNumbers } from '@/lib/seatingChairs'

export default function AssignGroupDialog({
  onClose, assign, locked, initialGroupId,
}: {
  onClose: () => void
  assign: (moves: AssignMove[], successText?: string) => Promise<AssignOutcome>
  locked: boolean
  initialGroupId?: string | null
}) {
  const { event, parties, partiesById, groups, fills } = useSeatEvent()
  const [by, setBy] = useState<'group' | 'side'>(groups.length > 0 ? 'group' : 'side')
  const [groupId, setGroupId] = useState<string>(initialGroupId ?? groups[0]?.id ?? '')
  const [side, setSide] = useState<SeatSide>('groom')
  const [onlyUnassigned, setOnlyUnassigned] = useState(true)
  const [mode, setMode] = useState<'auto' | 'pick'>('auto')
  const [picked, setPicked] = useState<string[]>([])
  const [spare, setSpare] = useState(String(event?.spare_seats ?? 1))
  const [busy, setBusy] = useState(false)
  const [seatNos, setSeatNos] = useState(true)
  const groupsById = useMemo(() => new Map(groups.map(g => [g.id, g])), [groups])

  const computed = useMemo(() => {
    if (!event) return null
    const doc = event.layout
    const kts = event.kids_take_seat
    const chosen = parties
      // 11/12/2569 รอตรวจ/ตอบไม่มา ไม่จัด — ยกเว้นเช็คอินแล้ว (มาแล้วนั่งจริง)
      .filter(p => seatEligible(p))
      .filter(p => (by === 'group' ? p.group_id === groupId && !!groupId : p.side === side))
      .filter(p => !onlyUnassigned || !p.table_id)
      .sort((a, b) => partyNeed(b, kts) - partyNeed(a, kts) || thaiCollator.compare(a.name, b.name))
    const allTables = plannableTables(doc, mode === 'pick')
    const needs = new Map(chosen.map(p => [p.id, partyNeed(p, kts)]))
    // 12/12/2569: แขกที่มีโต๊ะแล้วแต่จัดใหม่ไม่ลง = คงโต๊ะเดิม (นับที่นั่งที่โต๊ะเดิม แล้ววางแผนใหม่ — ลำดับแขกเหมือนเดิม)
    const { ordered, tables, plan, kept } = planKeepingSeated(chosen, (moving, list) => {
      const ordered = toPlanTables(doc, allTables, parties, moving, kts, 'rows')
      const tables = mode === 'pick'
        ? picked.map(id => ordered.find(t => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t).map((t, i) => ({ ...t, order: i }))
        : ordered
      const plan = planGroupAssign(list.map(p => toPlanParty(p, kts, groupsById)), tables, intIn(spare, 0, 10, event.spare_seats))
      return { ordered, tables, plan }
    })
    const codes = new Map(doc.items.filter(i => i.type === 'table').map(i => [i.id, tableCode(i) || '?']))
    return { chosen, ordered, tables, plan, needs, kept, codes }
  }, [event, parties, by, groupId, side, onlyUnassigned, mode, picked, spare, groupsById])

  if (!event || !computed) return null
  const { chosen, ordered, tables, plan, needs, kept, codes } = computed
  const people = chosen.reduce((s, p) => s + (needs.get(p.id) ?? 0), 0)
  // fix-14: โต๊ะที่มีเลขที่นั่ง → เลือกเก้าอี้ติดกันให้ด้วย
  const anyNumbered = event.layout.items.some(i => i.type === 'table' && hasSeatNumbers(i))
  const moves: AssignMove[] = anyNumbered && seatNos ? withSuggestedChairs(event.layout, parties, plan.moves, event.kids_take_seat) : plan.moves

  function togglePick(id: string) {
    setPicked(cur => (cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]))
  }

  async function apply() {
    if (busy || plan.moves.length === 0 || locked) return
    setBusy(true)
    try {
      const out = await assign(moves, `จัดที่นั่ง ${plan.moves.length} กลุ่มแล้ว`)
      if (out === 'applied') onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title="จัดทั้งกลุ่มลงโต๊ะ"
      subtitle="ดูตัวอย่างก่อน — ยังไม่บันทึกจนกว่าจะกดยืนยัน"
      icon={<FolderInput {...ICON} />}
      busy={busy}
      wide
      onClose={onClose}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
          <button type="button" className="btn-primary" onClick={() => void apply()} disabled={busy || plan.moves.length === 0 || locked}>
            {busy ? 'กำลังบันทึก...' : `ยืนยันจัด ${plan.moves.length} กลุ่ม`}
          </button>
        </div>
      }
    >
      <div>
        <span className="field-label">จัดตาม</span>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="choice" aria-pressed={by === 'group'} onClick={() => setBy('group')} disabled={groups.length === 0}>กลุ่ม</button>
          <button type="button" className="choice" aria-pressed={by === 'side'} onClick={() => setBy('side')}>ฝ่าย</button>
        </div>
      </div>
      {by === 'group' ? (
        <div>
          <label className="field-label" htmlFor="ag-group">กลุ่ม</label>
          <select id="ag-group" className="input" value={groupId} onChange={e => setGroupId(e.target.value)}>
            {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(['groom', 'bride', 'both'] as SeatSide[]).map(s => (
            <button key={s} type="button" className="choice" aria-pressed={side === s} onClick={() => setSide(s)}>{SIDE_LABEL[s]}</button>
          ))}
        </div>
      )}
      <SwitchRow label="เฉพาะที่ยังไม่มีโต๊ะ" checked={onlyUnassigned} onChange={setOnlyUnassigned} />
      {anyNumbered && <SwitchRow label="จัดเลขที่นั่งให้ด้วย (โต๊ะที่มีเลขที่นั่ง)" checked={seatNos} onChange={setSeatNos} />}
      <p className="text-sm text-gray-700">แขก {chosen.length} กลุ่ม · {people} ที่นั่ง</p>

      <div>
        <span className="field-label">โต๊ะปลายทาง</span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button type="button" className="choice" aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}>โต๊ะว่างถัดไปอัตโนมัติ</button>
          <button type="button" className="choice" aria-pressed={mode === 'pick'} onClick={() => setMode('pick')}>เลือกโต๊ะเอง (ตามลำดับที่แตะ)</button>
        </div>
      </div>
      {mode === 'pick' && (
        <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto rounded-lg border border-gray-200 p-2" role="group" aria-label="เลือกโต๊ะตามลำดับ">
          {ordered.map(t => {
            const i = picked.indexOf(t.id)
            const f = fills.get(t.id)
            return (
              <button key={t.id} type="button" aria-pressed={i >= 0} onClick={() => togglePick(t.id)}
                className={clsx('chip-toggle', i >= 0 && 'font-semibold')}>
                {i >= 0 && <span className="rounded bg-white/70 px-1 text-xs">{i + 1}</span>}
                {t.code}
                <span className="text-gray-500">ว่าง {f ? f.free : t.seats}</span>
              </button>
            )
          })}
        </div>
      )}
      <div className="max-w-xs">
        <label className="field-label" htmlFor="ag-spare">เว้นที่ว่างต่อโต๊ะ (ที่)</label>
        <input id="ag-spare" className="input" type="number" inputMode="numeric" min={0} max={10} value={spare} onChange={e => setSpare(e.target.value)} />
      </div>
      {mode === 'pick' && picked.length === 0 && <DialogMessage tone="info" text="แตะโต๊ะตามลำดับที่ต้องการให้แขกนั่ง" />}
      {chosen.length === 0 ? (
        <DialogMessage tone="info" text="ไม่มีแขกตามที่เลือก" />
      ) : (
        <PlanPreview plan={plan} tables={tables} partiesById={partiesById} needs={needs} kept={kept} codeOf={id => codes.get(id) ?? '?'} />
      )}
    </DialogShell>
  )
}
