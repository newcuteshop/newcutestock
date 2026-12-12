'use client'
// ===== ร้านผังงานแต่ง: ให้ระบบจัดที่นั่งให้ (plan.ts) — ดูตัวอย่างก่อน แล้วบันทึกด้วย seat_assign ครั้งเดียว =====
// VIP ก่อน (โต๊ะใกล้เวที) → ฝ่าย → กลุ่ม → กลุ่มใหญ่ก่อน ; ไม่แยกกลุ่มแขก ; เว้นที่ว่างต่อโต๊ะตามที่ตั้ง ; จัดไม่ลง = แจ้งรายชื่อ
// 12/12/2569 (ผลตรวจรอบ 3): "จัดใหม่ทั้งหมด" — แขกที่มีโต๊ะแล้วแต่จัดใหม่ไม่ลง = คงโต๊ะเดิม และนับที่นั่งของเขาที่โต๊ะนั้น
//   (planKeepingSeated) — เดิมนับเป็นที่ว่าง ตัวอย่างดูพอดีแต่ยืนยันแล้วโต๊ะเกิน ; ตัวอย่างแยกรายชื่อ "คงโต๊ะเดิม" กับ "จัดไม่ลง"
import { useMemo, useState } from 'react'
import { Sparkles } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON } from '@/components/theme/icons'
import { partyNeed, tableCode, type SeatParty } from '@/lib/seating'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { planAutoSeat, stagePoint, type PlanResult, type PlanTable } from './plan'
import { isSpecialTable, planKeepingSeated, plannableTables, toPlanParty, toPlanTables, type KeptParty } from './planInput'
import { SwitchRow, namesPreview } from './partyBits'
import { intIn } from './guestRpc'
import type { AssignMove, AssignOutcome } from './useAssign'
import { withSuggestedChairs } from './chairMoves'
import { seatEligible } from './guestUx'
import { hasSeatNumbers } from '@/lib/seatingChairs'

/**
 * 12/12/2569 ข้อความใต้ตัวอย่าง: แขกที่มีโต๊ะแล้วแต่จัดใหม่ไม่ลง = "คงโต๊ะเดิม (โต๊ะ X)" (ไม่ถูกย้าย ไม่หลุดโต๊ะ)
 * แยกจาก "จัดไม่ลง" (ยังไม่มีโต๊ะ — จัดเองได้ภายหลัง) ; เดิมรวมกันเป็น "จัดไม่ลง … (จัดเองได้ภายหลัง)" ทั้งที่เขายังนั่งโต๊ะเดิม
 */
export function planNotes(
  plan: Pick<PlanResult, 'unplaced'>,
  kept: readonly KeptParty[],
  nameOf: (id: string) => string,
  codeOf: (tableId: string) => string,
): { keptText: string | null; unplacedText: string | null } {
  const keptIds = new Set(kept.map(k => k.id))
  const unplaced = plan.unplaced.filter(id => !keptIds.has(id))
  return {
    keptText: kept.length > 0
      ? `คงโต๊ะเดิม ${kept.length} กลุ่ม (จัดใหม่ไม่ลง — ไม่ย้าย ยังนั่งโต๊ะเดิม): ${namesPreview(kept.map(k => `${nameOf(k.id)} (โต๊ะ ${codeOf(k.table_id)})`), 15)}`
      : null,
    unplacedText: unplaced.length > 0
      ? `จัดไม่ลง ${unplaced.length} กลุ่ม: ${namesPreview(unplaced.map(nameOf), 15)} — ที่นั่งไม่พอหรือกลุ่มใหญ่กว่าโต๊ะ (จัดเองได้ภายหลัง)`
      : null,
  }
}

/** ตัวอย่างผลการจัด: โต๊ะ → ชื่อแขก + ที่นั่งหลังจัด ; จัดไม่ลง = รายชื่อ ; คงโต๊ะเดิม = รายชื่อ (12/12/2569) */
export function PlanPreview({
  plan, tables, partiesById, needs, kept = [], codeOf,
}: {
  plan: PlanResult
  tables: readonly PlanTable[]
  partiesById: ReadonlyMap<string, SeatParty>
  /** ที่นั่งของแต่ละแขก (partyNeed) */
  needs: ReadonlyMap<string, number>
  /** แขกที่มีโต๊ะแล้วแต่จัดใหม่ไม่ลง = คงโต๊ะเดิม (นับใน fill ของโต๊ะแล้ว) */
  kept?: readonly KeptParty[]
  /** รหัสโต๊ะ (รวมโต๊ะที่ไม่อยู่ในรายการวางแผน เช่น โต๊ะพิเศษ) */
  codeOf?: (tableId: string) => string
}) {
  const rows = tables.filter(t => (plan.byTable[t.id] ?? []).length > 0)
  const notes = planNotes(plan, kept, id => partiesById.get(id)?.name ?? '?',
    id => codeOf?.(id) ?? tables.find(t => t.id === id)?.code ?? '?')
  return (
    <div className="space-y-3">
      {rows.length === 0 ? (
        <p className="text-sm text-gray-600">ไม่มีแขกที่จัดลงได้</p>
      ) : (
        <ul className="divide-y divide-gray-150 rounded-lg border border-gray-200">
          {rows.map(t => {
            const ids = plan.byTable[t.id] ?? []
            const names = ids.map(id => partiesById.get(id)?.name ?? '?')
            const after = t.fill + ids.reduce((s, id) => s + (needs.get(id) ?? 0), 0)
            return (
              <li key={t.id} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:gap-3">
                <span className="w-16 shrink-0 font-bold text-gray-900">{t.code}</span>
                <span className="min-w-0 flex-1 text-sm text-gray-700 break-words">{namesPreview(names, 12)}</span>
                <span className="shrink-0 text-sm text-gray-600">{after}/{t.seats} ที่</span>
              </li>
            )
          })}
        </ul>
      )}
      {notes.keptText && <DialogMessage tone="info" text={notes.keptText} />}
      {notes.unplacedText && <DialogMessage tone="warn" text={notes.unplacedText} />}
    </div>
  )
}

export default function AutoSeatDialog({
  onClose, assign, locked,
}: {
  onClose: () => void
  assign: (moves: AssignMove[], successText?: string) => Promise<AssignOutcome>
  locked: boolean
}) {
  const { event, parties, partiesById, groups } = useSeatEvent()
  const [scope, setScope] = useState<'unassigned' | 'all'>('unassigned')
  const [special, setSpecial] = useState(false)
  const [spare, setSpare] = useState(String(event?.spare_seats ?? 1))
  const [busy, setBusy] = useState(false)
  const [seatNos, setSeatNos] = useState(true)
  const groupsById = useMemo(() => new Map(groups.map(g => [g.id, g])), [groups])

  const computed = useMemo(() => {
    if (!event) return null
    const doc = event.layout
    const tablesAll = plannableTables(doc, special)
    const headIds = new Set(doc.items.filter(i => i.type === 'table' && isSpecialTable(i)).map(i => i.id))
    const todo = parties.filter(p => {
      // 11/12/2569 รอตรวจ/ตอบไม่มา ไม่จัด — ยกเว้นเช็คอินแล้ว (มาแล้วนั่งจริง)
      if (!seatEligible(p)) return false
      if (scope === 'unassigned') return !p.table_id
      // ทั้งหมด: ไม่ย้ายคนที่นั่งโต๊ะบ่าวสาว/โต๊ะพิเศษอยู่แล้ว (ยกเว้นเลือกให้ใช้โต๊ะพิเศษ)
      return special || !p.table_id || !headIds.has(p.table_id)
    })
    const needs = new Map(todo.map(p => [p.id, partyNeed(p, event.kids_take_seat)]))
    // 12/12/2569: แขกที่มีโต๊ะแล้วแต่จัดใหม่ไม่ลง = คงโต๊ะเดิม (นับที่นั่งที่โต๊ะเดิม แล้ววางแผนใหม่)
    const { plan, tables, kept } = planKeepingSeated(todo, (moving, list) => {
      const tables = toPlanTables(doc, tablesAll, parties, moving, event.kids_take_seat, 'code')
      const plan = planAutoSeat({
        parties: list.map(p => toPlanParty(p, event.kids_take_seat, groupsById)),
        tables,
        spare: intIn(spare, 0, 10, event.spare_seats),
        stage: stagePoint(doc.items),
      })
      return { plan, tables }
    })
    const codes = new Map(doc.items.filter(i => i.type === 'table').map(i => [i.id, tableCode(i) || '?']))
    return { plan, tables, todo, needs, kept, codes }
  }, [event, parties, scope, special, spare, groupsById])

  if (!event || !computed) return null
  const { plan, tables, todo, needs, kept, codes } = computed
  // ทั้งหมด: แขกที่จัดไม่ลงจะไม่ถูกย้าย (คงโต๊ะเดิม)
  const baseMoves: AssignMove[] = plan.moves.map(m => ({ party_id: m.party_id, table_id: m.table_id }))
  // fix-14: โต๊ะที่มีเลขที่นั่ง → เลือกเก้าอี้ติดกันให้ด้วย
  const anyNumbered = event.layout.items.some(i => i.type === 'table' && hasSeatNumbers(i))
  const moves: AssignMove[] = anyNumbered && seatNos ? withSuggestedChairs(event.layout, parties, baseMoves, event.kids_take_seat) : baseMoves

  async function apply() {
    if (busy || moves.length === 0 || locked) return
    setBusy(true)
    try {
      const out = await assign(moves, `จัดที่นั่ง ${moves.length} กลุ่มแล้ว`)
      if (out === 'applied') onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title="ให้ระบบจัดที่นั่งให้"
      subtitle="ดูตัวอย่างก่อน — ยังไม่บันทึกจนกว่าจะกดยืนยัน"
      icon={<Sparkles {...ICON} />}
      busy={busy}
      wide
      onClose={onClose}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
          <button type="button" className="btn-primary" onClick={() => void apply()} disabled={busy || moves.length === 0 || locked}>
            {busy ? 'กำลังบันทึก...' : `ยืนยันจัด ${moves.length} กลุ่ม`}
          </button>
        </div>
      }
    >
      <div>
        <span className="field-label">แขกที่จะจัด</span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button type="button" className="choice" aria-pressed={scope === 'unassigned'} onClick={() => setScope('unassigned')}>
            เฉพาะที่ยังไม่มีโต๊ะ
          </button>
          <button type="button" className="choice" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
            จัดใหม่ทั้งหมด (ยกเว้นโต๊ะบ่าวสาว)
          </button>
        </div>
      </div>
      <SwitchRow label="ใช้โต๊ะพิเศษด้วย" hint="โต๊ะบ่าวสาว / ค็อกเทล / โซฟา" checked={special} onChange={setSpecial} />
      {anyNumbered && <SwitchRow label="จัดเลขที่นั่งให้ด้วย (โต๊ะที่มีเลขที่นั่ง)" hint="เลือกเก้าอี้ติดกันให้แต่ละกลุ่ม" checked={seatNos} onChange={setSeatNos} />}
      <div className="max-w-xs">
        <label className="field-label" htmlFor="auto-spare">เว้นที่ว่างต่อโต๊ะ (ที่)</label>
        <input id="auto-spare" className="input" type="number" inputMode="numeric" min={0} max={10} value={spare} onChange={e => setSpare(e.target.value)} />
        <p className="field-hint">เผื่อแขกมาเพิ่มหน้างาน</p>
      </div>
      <p className="text-sm text-gray-700">
        แขก {todo.length} กลุ่ม · โต๊ะ {tables.length} ตัว — VIP ได้โต๊ะใกล้เวทีก่อน แล้วจัดตามฝ่าย กลุ่ม และขนาด โดยไม่แยกคนในกลุ่มเดียวกัน
      </p>
      <PlanPreview plan={plan} tables={tables} partiesById={partiesById} needs={needs} kept={kept} codeOf={id => codes.get(id) ?? '?'} />
    </DialogShell>
  )
}
