'use client'
// ===== ร้านผังงานแต่ง: แถบทำพร้อมกันหลายรายการ (แสดงเมื่อเลือกแขก — ติดล่างจอ) =====
// ย้ายไปโต๊ะ… (หน้าต่างเลือกโต๊ะเดียวกับในแถว — TablePicker) · ตั้งฝ่าย / กลุ่ม / ป้าย / สถานะตอบรับ / อนุมัติ (seat_bulk_update_parties) · ลบ (DeleteDialog)
// seat_bulk_update_parties ตอบแค่จำนวน → หลังสำเร็จอัปเดตข้อมูลจากเซิร์ฟเวอร์ (sync) ก่อนแจ้ง
// 08/12/2569: "เลือก N รายชื่อ · X คน" + ปุ่มหลัก "ย้ายไปโต๊ะ…" ใหญ่ชัด (iPad) ; มือถือ คำสั่งอื่นพับไว้ใต้ "คำสั่งอื่น"
// 09/12/2569 บอส: "ทำปุ่มตั้งความสำคัญเลยครับ" → "ความสำคัญ" A/B/C/D/เอาออก (seat_bulk_update_parties {priority} — supabase-fix-17)
//   ความสำคัญเก็บในหมายเหตุ "ความสำคัญ X" : เซิร์ฟเวอร์แทนที่ของเดิม หมายเหตุส่วนอื่นอยู่ครบ (ไม่เขียนหมายเหตุทั้งช่องจากเครื่องนี้)
// 11/12/2569 แก้ก่อนงานจริง (ผลตรวจบัค): ตั้ง "มา" หลายรายชื่อ ไม่ล้างจำนวนที่ตอบ (seat_bulk_update_parties รับแค่ rsvp)
//   แขกที่เคยตอบ "ไม่มา" ทางลิงก์ = จำนวนที่ตอบ 0/0 → ยังนับ 0 ที่นั่ง : บอกก่อนกด
//   (11/12/2569 รอบ 2) หลังตั้ง "มา" สำเร็จ → อ่านแถวล่าสุด (seat_event_changes) แล้วล้างจำนวนที่ตอบทีละราย (seat_save_party {id, updated_at, rsvp_adults: null, rsvp_kids: null})
//   เฉพาะรายการที่ยังเป็น "มา" + 0/0 + ยังไม่เช็คอิน ; จำนวนที่ตอบจริง (มากกว่า 0) ไม่แตะ ; ล้างไม่สำเร็จ = แจ้งชื่อค้างไว้ (แก้ในหน้าแก้ไขแขกทีละราย)
// 12/12/2569 (ผลตรวจรอบ 3): ฐานข้อมูลรัน supabase-fix-28 แล้ว = seat_bulk_update_parties ล้าง 0/0 ให้เองในคำสั่งเดียวกัน
//   → แถวที่อ่านกลับมาจำนวนที่ตอบว่างแล้ว นับว่าเปลี่ยนแล้ว (ไม่ส่ง seat_save_party ซ้ำ) ; ยังไม่รัน = ล้างทีละรายแบบเดิม
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { CheckCheck, ChevronDown, Flag, FolderInput, MoreHorizontal, MoveRight, Star, Tags, Trash2, Users, X } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { RSVP_LABEL, SIDE_LABEL, parseSeatChanges, parseSeatParty, type SeatParty, type SeatRsvp, type SeatSide } from '@/lib/seating'
import { UNSURE_MSG, seatErrorText, seatRpc, type RpcResult } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { PRIO_LETTERS, TONE, countText, peopleOf, prioTone } from './guestUx'
import type { Notify } from './useAssign'

type Kind = 'side' | 'group' | 'flags' | 'rsvp' | 'prio'

/** 11/12/2569 รายการที่ตั้ง "มา" แล้วจะนับ 0 ที่นั่ง: ยังไม่เช็คอิน + จำนวนที่ตอบไว้เป็น 0/0 (เช่น แขกตอบ "ไม่มา" ทางลิงก์) แต่เชิญไว้มากกว่า 0 คน
 *  จำนวนที่ตอบไว้จริง (มากกว่า 0) / ยังไม่ได้ตอบจำนวน (ว่าง = ตามที่เชิญ) ไม่นับ */
export function zeroAnswerParties<P extends Pick<SeatParty, 'adults' | 'kids' | 'rsvp_adults' | 'rsvp_kids' | 'arrived_adults' | 'arrived_kids'>>(parties: readonly P[]): P[] {
  return parties.filter(p => {
    const arrived = (p.arrived_adults !== null && p.arrived_adults !== undefined) || (p.arrived_kids !== null && p.arrived_kids !== undefined)
    if (arrived || p.rsvp_adults === null || p.rsvp_adults === undefined) return false
    return p.rsvp_adults + (p.rsvp_kids ?? 0) === 0 && (p.adults ?? 0) + (p.kids ?? 0) > 0
  })
}

/** 11/12/2569 ชื่อรายการ (ไม่เกิน 8 ชื่อ + "และอีก N รายการ") */
export function namesText(parties: readonly { name: string }[], max = 8): string {
  const head = parties.slice(0, max).map(p => p.name).join(', ')
  return parties.length > max ? `${head} และอีก ${parties.length - max} รายการ` : head
}

/** 11/12/2569 จุดเริ่มอ่านแถวล่าสุดหลังตั้ง "มา": เวลาเซิร์ฟเวอร์ของรอบอัปเดตล่าสุด (ก่อนกด) ถอย 2 วินาที
 *  ไม่มี = เวลาแก้ล่าสุดที่เก่าที่สุดของรายการนั้นถอย 1 วินาที ; อ่านไม่ได้เลย = null (ไม่ล้างอัตโนมัติ — แจ้งชื่อแทน) */
export function resetSince(serverNow: string | null, zero: readonly { updated_at: string }[]): string | null {
  const t = serverNow ? Date.parse(serverNow) : NaN
  if (Number.isFinite(t)) return new Date(t - 2000).toISOString()
  const ts = zero.map(p => Date.parse(p.updated_at)).filter(x => Number.isFinite(x))
  return ts.length > 0 ? new Date(Math.min(...ts) - 1000).toISOString() : null
}

export type ZeroReset = { fixed: SeatParty[]; left: { name: string }[] }

/** 12/12/2569 จำนวนที่ตอบว่างทั้งคู่ (= ตามที่เชิญ) + ยังไม่เช็คอิน */
function serverCleared(p: Pick<SeatParty, 'rsvp_adults' | 'rsvp_kids' | 'arrived_adults' | 'arrived_kids'>): boolean {
  const none = (v: number | null | undefined) => v === null || v === undefined
  return none(p.rsvp_adults) && none(p.rsvp_kids) && none(p.arrived_adults) && none(p.arrived_kids)
}

/** 11/12/2569 หลังตั้ง "มา" สำเร็จ: ล้างจำนวนที่ตอบ 0/0 → null (= ตามที่เชิญ) ทีละราย ด้วย seat_save_party เดิม (ไม่มี RPC ใหม่ / ไม่แก้ฐานข้อมูล)
 *  - อ่านแถวล่าสุดครั้งเดียว (seat_event_changes ตั้งแต่ since) เพื่อได้ updated_at หลัง bulk
 *  - ล้างเฉพาะแถวที่ยังเป็น "มา" + 0/0 + ยังไม่เช็คอิน (เครื่องอื่นแก้ไปแล้ว/เช็คอินแล้ว = ไม่แตะ)
 *  - ส่งแค่ rsvp_adults/rsvp_kids (ไม่ส่ง rsvp → ไม่ทับแหล่งที่มาของคำตอบ) ; ชนเวอร์ชัน/ไม่รู้ผล/ผิดพลาด = อยู่ใน left (แจ้งชื่อ) */
export async function resetZeroCounts(
  call: (fn: string, args: Record<string, unknown>) => Promise<RpcResult>,
  eventId: string,
  zero: readonly SeatParty[],
  since: string,
): Promise<ZeroReset> {
  const out: ZeroReset = { fixed: [], left: [] }
  const res = await call('seat_event_changes', { p_id: eventId, p_since: since })
  const ch = res.ok ? parseSeatChanges(res.data) : null
  if (!ch) { out.left.push(...zero); return out }
  const byId = new Map(ch.parties.map(p => [p.id, p]))
  for (const z of zero) {
    const f = byId.get(z.id)
    if (!f) { out.left.push(z); continue }
    // 12/12/2569: เซิร์ฟเวอร์ (fix-28) ล้างให้แล้ว — "มา" + จำนวนที่ตอบว่าง + ยังไม่เช็คอิน
    if (f.rsvp === 'yes' && serverCleared(f)) { out.fixed.push(f); continue }
    if (f.rsvp !== 'yes' || zeroAnswerParties([f]).length === 0) continue
    const r = await call('seat_save_party', { p: { id: f.id, updated_at: f.updated_at, rsvp_adults: null, rsvp_kids: null } })
    const row = r.ok ? parseSeatParty(r.data) : null
    if (row) out.fixed.push(row)
    else out.left.push(f)
  }
  return out
}

/** 11/12/2569 ข้อความหลังตั้ง "มา" ที่มีรายการ 0/0 : ล้างครบ = สำเร็จ (หายเอง) ; ยังเหลือ = ค้างไว้จนกดปิด พร้อมชื่อ */
export function zeroResetNotice(label: string, n: number, r: { fixed: readonly unknown[]; left: readonly { name: string }[] }): { ok: boolean; text: string } {
  const head = `${label} ${n} รายการแล้ว`
  const fixed = r.fixed.length > 0 ? ` · ${r.fixed.length} รายการที่เคยตอบ "ไม่มา" (0 คน) เปลี่ยนเป็นนับตามจำนวนที่เชิญแล้ว` : ''
  if (r.left.length === 0) return { ok: true, text: head + fixed }
  return {
    ok: false,
    text: `${head}${fixed} — แต่ ${r.left.length} รายการยังนับเป็น 0 ที่นั่ง (ล้างจำนวนที่ตอบไม่สำเร็จ): ${namesText(r.left)} · เปิดแก้ไขแขกทีละราย กด "ใช้จำนวนตามที่เชิญ" แล้วบันทึก`,
  }
}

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
  const zeroAnswer = useMemo(() => zeroAnswerParties(parties), [parties])

  async function patch(p: Record<string, unknown>, label: string): Promise<boolean> {
    if (busyRef.current || !store.event || locked) return false
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    // 11/12/2569: จำรายการ 0/0 + จุดเริ่มอ่านแถวล่าสุด ไว้ก่อนส่ง (bulk ตั้ง "มา" ไม่เปลี่ยนจำนวนที่ตอบ — ล้างทีละรายหลังสำเร็จ)
    const eventId = store.event.id
    const zeroAfter = p.rsvp === 'yes' ? zeroAnswerParties(parties) : []
    const since = zeroAfter.length > 0 ? resetSince(store.serverNow, zeroAfter) : null
    try {
      const res = await seatRpc(sb, 'seat_bulk_update_parties', { p_event_id: eventId, p_ids: parties.map(x => x.id), p_patch: p })
      if (res.ok) {
        const n = Number((res.data as { updated?: unknown } | null)?.updated) || 0
        await store.sync()
        if (zeroAfter.length > 0) {
          // 11/12/2569 รอบ 2: ล้างจำนวนที่ตอบ 0/0 ให้เลย (ตามที่เชิญ) ; ล้างไม่สำเร็จ = แจ้งชื่อค้างไว้จนกดปิด
          const r: ZeroReset = since
            ? await resetZeroCounts((fn, args) => seatRpc(sb, fn, args), eventId, zeroAfter, since)
            : { fixed: [], left: [...zeroAfter] }
          if (r.fixed.length > 0) store.applyParties(r.fixed)
          notify(zeroResetNotice(label, n, r))
        } else notify({ ok: true, text: `${label} ${n} รายการแล้ว` })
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
          zeroAnswer={zeroAnswer}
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
  kind, count, zeroAnswer, busy, msg, onClose, onPatch,
}: {
  kind: Kind
  count: number
  /** 11/12/2569 รายการที่จำนวนที่ตอบไว้เป็น 0/0 (ตั้ง "มา" แล้วล้างจำนวนที่ตอบให้ทีละราย — resetZeroCounts) */
  zeroAnswer: readonly SeatParty[]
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
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {(['yes', 'no', 'maybe', 'pending'] as SeatRsvp[]).map(r => (
              <button key={r} type="button" className="choice" disabled={busy} onClick={() => onPatch({ rsvp: r }, `ตั้งเป็น "${RSVP_LABEL[r]}"`)}>
                {RSVP_LABEL[r]}
              </button>
            ))}
          </div>
          {zeroAnswer.length > 0 && (
            <p className="alert-warn min-w-0 break-words">
              {zeroAnswer.length} รายการที่เลือกมีจำนวนที่ตอบไว้เป็น 0 คน (เช่น เคยตอบ &quot;ไม่มา&quot;): {namesText(zeroAnswer)} — กด &quot;มา&quot; แล้วระบบจะเปลี่ยนรายการเหล่านี้เป็นนับตามจำนวนที่เชิญให้ด้วย (ไม่อย่างนั้นจะนับ 0 ที่นั่ง)
            </p>
          )}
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
