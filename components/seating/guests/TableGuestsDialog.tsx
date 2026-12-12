'use client'
// ===== ร้านผังงานแต่ง: หน้าต่าง "โต๊ะ A21" (จัดที่นั่ง) — แตะโต๊ะในผัง/การ์ดโดยยังไม่ได้เลือกชื่อ → ดูคนที่นั่ง + ติ๊กเลือกแขกลงโต๊ะนี้ =====
// - บน: คนที่นั่งโต๊ะนี้ (เอาออกได้) + ปุ่ม "เลือกเลขที่นั่ง" (โต๊ะที่มีเลขที่นั่ง → ChairPickerDialog เดิม)
// - ล่าง: ค้นหา (กติกาเดียวกับรายชื่อแขก) + ตัวกรอง ยังไม่มีโต๊ะ/ทั้งหมด · ฝ่ายเจ้าบ่าว/เจ้าสาว → ติ๊กหลายคน → "จัดลงโต๊ะนี้"
//   ไม่แสดงแขกรอตรวจ / ตอบไม่มา (เหมือนรายชื่อในหน้าจัดที่นั่ง) ; แขกที่อยู่โต๊ะอื่น = ติ๊กแล้วย้ายมาโต๊ะนี้
//   11/12/2569 ยกเว้นเช็คอินแล้ว (มาแล้วนั่งจริง แม้เคยตอบไม่มา/ยังรอตรวจ) = เพิ่มลงโต๊ะได้ (guestUx.seatEligible)
// - แขกที่หมายเหตุระบุ "โต๊ะในไฟล์ <รหัสโต๊ะนี้>" ขึ้นก่อน + ปุ่มติ๊กทั้งหมดในครั้งเดียว (lib/seatingFileCode.ts)
// - จัดผ่านทางเดียวกับการแตะ/ลากในหน้าจัดที่นั่ง (seat_assign + ถามก่อนจัดเกิน + เสนอเก้าอี้ให้โต๊ะที่มีเลขที่นั่ง)
// - ผล/ข้อผิดพลาดแสดงในหน้าต่างนี้ (โทสต์ของหน้าถูกฉากหลังบัง) ; ระหว่างบันทึกกดซ้ำ/ปิดไม่ได้
// - งานล็อก = ดูได้อย่างเดียว ; แสดงทีละ 100 แถว + "แสดงเพิ่ม" (แขก 800+ คน)
// - 10/12/2569 บอส: "โต๊ะต้องทำให้จัดแขกนั่งตามตำแหน่งได้ โดยการกดตามเก้าอี้ได้เลย" — แตะเก้าอี้ว่างในผังภาพรวมงาน = หน้าต่างนี้แบบ "เลือกแขกนั่งที่นั่ง N"
//   (chair + onChairPick): ติ๊กแล้วกด "ให้นั่งที่นั่ง N" (หลายรายชื่อ = นั่งติดกันเริ่มที่ตัวนี้) ; คนที่นั่งโต๊ะนี้อยู่แล้ว = ปุ่ม "นั่งที่นี่"
//   ผู้เรียกปิดหน้าต่างแล้วจัดผ่าน runAssign(ids, โต๊ะ, เก้าอี้) ตัวเดียวกับแตะเก้าอี้ตอนย้ายแขก (โต๊ะยังไม่มีเลข = เปิดเลขที่นั่งให้ก่อน)
import { useCallback, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Armchair, FileText, Loader2, Lock, Search, X } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { SIDE_LABEL, partyNeed, type SeatParty, type SeatSide } from '@/lib/seating'
import { dupNameCounts, seatQueryKey } from '@/lib/seatingSearch'
import { fileCodeKey, noteNamesTable } from '@/lib/seatingFileCode'
import { TABLE_ROLE_LABEL } from '@/lib/seatingItems'
import { chairsText, hasSeatNumbers, heldChairs } from '@/lib/seatingChairs'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { applyGuestView } from './FilterBar'
import { FillChip, RsvpChip, partyLabel, partyWords, sizeText } from './partyBits'
import { seatEligible } from './guestUx'
import type { TableCardData } from './TableCards'
import type { AssignOutcome, Notify } from './useAssign'

export type TableMoveFn = (ids: string[], tableId: string | null, opts: { successText?: string; notify?: Notify }) => Promise<AssignOutcome>

type Mode = 'unassigned' | 'all'
type Msg = { tone: 'ok' | 'err' | 'info'; text: string }
const PAGE = 100

export default function TableGuestsDialog({
  table, locked, pending, covered, codes, onMove, onSeatChart, onClose, chair, onChairPick,
}: {
  /** ข้อมูลโต๊ะล่าสุด (คนที่นั่งอยู่ ความเต็ม) — ผู้เรียกส่งใหม่ทุกครั้งที่ข้อมูลเปลี่ยน */
  table: TableCardData
  locked: boolean
  pending: ReadonlySet<string>
  /** มีหน้าต่างอื่นเปิดทับอยู่ (ผังที่นั่ง) — Esc/แตะฉากหลังไม่ปิดหน้าต่างนี้ */
  covered: boolean
  codes: ReadonlyMap<string, string>
  onMove: TableMoveFn
  /** เปิดผังที่นั่ง — notify = ส่งผล/ข้อผิดพลาดของผังที่นั่งกลับมาแสดงในหน้าต่างนี้ (โทสต์ของหน้าถูกบัง) */
  onSeatChart: (tableId: string, notify: Notify) => void
  onClose: () => void
  /** แตะเก้าอี้ว่าง: เก้าอี้ที่แตะ (label = เลขที่นั่ง ; '' = โต๊ะยังไม่มีเลขที่นั่ง) — ไม่ส่ง = เพิ่มแขกลงโต๊ะแบบเดิม */
  chair?: { key: string; label: string }
  /** เลือกแขกนั่งเก้าอี้ที่แตะ (ผู้เรียกปิดหน้าต่างแล้วจัด) */
  onChairPick?: (ids: string[]) => void
}) {
  const { event, parties, partiesById } = useSeatEvent()
  const kts = event?.kids_take_seat ?? true
  const [mode, setMode] = useState<Mode>('unassigned')
  const [side, setSide] = useState<SeatSide | null>(null)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  // ติ๊ก: id → โต๊ะของแขกตอนติ๊ก (เครื่องอื่นย้ายโต๊ะหลังติ๊ก = ไม่นับ ต้องติ๊กใหม่ — ไม่ย้ายแขกออกจากโต๊ะอื่นโดยไม่รู้ตัว)
  const [ticked, setTicked] = useState<ReadonlyMap<string, string | null>>(() => new Map())
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [msg, setMsg] = useState<Msg | null>(null)

  const code = table.code
  const chairMode = !!chair && !!onChairPick
  const seatName = chair ? (chair.label ? `ที่นั่ง ${chair.label}` : 'เก้าอี้ที่แตะ') : ''
  const fileKey = code && code !== '?' ? fileCodeKey(code) : ''
  const numbered = !!table.item && hasSeatNumbers(table.item)
  const role = table.role && table.role !== 'guest' ? TABLE_ROLE_LABEL[table.role] : null
  // 10/12/2569 เก้าอี้ที่แตะมีคนนั่งแล้วระหว่างเปิดหน้าต่างนี้ (เครื่องอื่น / เลือกเลขที่นั่ง) = ไม่จัด (กันแขกไปนั่งตัวอื่นโดยไม่รู้ตัว)
  const chairTakenBy = chairMode && numbered && chair
    ? table.parties.find(p => partyNeed(p, kts) > 0 && heldChairs(table.item, p.chairs, partyNeed(p, kts)).includes(chair.key)) ?? null
    : null

  // แขกที่เพิ่มลงโต๊ะนี้ได้: ไม่รอตรวจ ไม่ตอบไม่มา (ยกเว้นเช็คอินแล้ว) ไม่ได้นั่งโต๊ะนี้อยู่แล้ว
  const candidates = useMemo(
    () => parties.filter(p => seatEligible(p) && p.table_id !== table.id),
    [parties, table.id],
  )
  const words = useMemo(() => new Map(candidates.map(p => [p.id, partyWords(p)])), [candidates])
  const dups = useMemo(() => dupNameCounts(parties), [parties])
  const fileHits = useMemo(
    () => (fileKey ? candidates.filter(p => !p.table_id && noteNamesTable(p.note, code)) : []),
    [candidates, fileKey, code],
  )
  const fileHitIds = useMemo(() => new Set(fileHits.map(p => p.id)), [fileHits])

  // ฝ่ายเจ้าบ่าว/เจ้าสาว รวมแขก "ทั้งสองฝ่าย" ด้วย (นั่งโต๊ะฝ่ายไหนก็ได้)
  const counts = useMemo(() => {
    const bySide = side ? candidates.filter(p => p.side === side || p.side === 'both') : candidates
    return { unassigned: bySide.filter(p => !p.table_id).length, all: bySide.length }
  }, [candidates, side])

  const view = useMemo(() => {
    const base = side ? candidates.filter(p => p.side === side || p.side === 'both') : candidates
    const res = applyGuestView(base, mode, query, 'name', words, codes)
    if (res.searching || fileHitIds.size === 0) return res
    // ไม่ได้ค้นหา: แขกที่ไฟล์ระบุโต๊ะนี้ขึ้นก่อน (ลำดับคงที่ — ติ๊กแล้วไม่กระโดด)
    const first = res.rows.filter(p => fileHitIds.has(p.id))
    const rest = res.rows.filter(p => !fileHitIds.has(p.id))
    return { rows: first.concat(rest), searching: false }
  }, [candidates, side, mode, query, words, codes, fileHitIds])

  const shortQuery = query.trim() !== '' && seatQueryKey(query).length < 2 && !/^[\d\s+-]{3,}$/.test(query.trim())

  // ติ๊กที่ยังใช้ได้ (ข้อมูลอาจเปลี่ยนจากเครื่องอื่นระหว่างเปิด) ; stale = ถูกย้ายโต๊ะหลังติ๊ก → ไม่นับ + แจ้ง
  const { tickedList, stale } = useMemo(() => {
    const out: SeatParty[] = []
    let gone = 0
    ticked.forEach((at, id) => {
      const p = partiesById.get(id)
      if (!p || !seatEligible(p) || p.table_id === table.id) return
      if ((p.table_id ?? null) !== at) gone += 1
      else out.push(p)
    })
    return { tickedList: out, stale: gone }
  }, [ticked, partiesById, table.id])
  const isTicked = (p: SeatParty) => ticked.has(p.id) && ticked.get(p.id) === (p.table_id ?? null)
  const tickedSeats = tickedList.reduce((s, p) => s + partyNeed(p, kts), 0)
  const movingCount = tickedList.filter(p => p.table_id).length
  const free = table.fill ? table.fill.free : 0
  // เตือนเกินเฉพาะเมื่อมีที่ติ๊ก และนับเฉพาะส่วนที่ติ๊กทำให้เกิน (โต๊ะเกินอยู่แล้ว = แจ้งแยก)
  const alreadyOver = table.fill ? Math.max(0, table.fill.fill - table.fill.seats) : 0
  const overBy = table.fill && tickedSeats > 0
    ? Math.max(0, Math.min(tickedSeats, table.fill.fill + tickedSeats - table.fill.seats))
    : 0

  const resetPage = () => setLimit(PAGE)
  const toggle = useCallback((p: SeatParty) => {
    const at = p.table_id ?? null
    setTicked(cur => {
      const next = new Map(cur)
      if (next.has(p.id) && next.get(p.id) === at) next.delete(p.id)
      else next.set(p.id, at)
      return next
    })
  }, [])
  const tickFileHits = () => {
    setTicked(cur => {
      const next = new Map(cur)
      for (const p of fileHits) next.set(p.id, p.table_id ?? null)
      return next
    })
    setMsg({ tone: 'info', text: `ติ๊กแขกที่ไฟล์ระบุโต๊ะ ${code} แล้ว ${fileHits.length} รายชื่อ — ตรวจรายชื่อแล้วกด "จัดลงโต๊ะนี้"` })
  }

  const run = async (ids: string[], tableId: string | null, successText: string, onApplied?: () => void) => {
    if (busyRef.current || locked || ids.length === 0) return
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    let said = false
    try {
      const out = await onMove(ids, tableId, {
        successText,
        notify: t => {
          said = true
          setMsg({ tone: t.ok ? 'ok' : 'err', text: t.text })
        },
      })
      if (out === 'applied') {
        onApplied?.()
        if (!said) setMsg({ tone: 'ok', text: successText })
      } else if (out === 'cancelled' && !said) {
        setMsg({ tone: 'info', text: 'ยกเลิกแล้ว — ยังไม่ได้เปลี่ยนโต๊ะ' })
      } else if (out === 'failed' && !said) {
        setMsg({ tone: 'err', text: 'ยังไม่ได้บันทึก — ลองใหม่อีกครั้ง' })
      }
    } catch {
      setMsg({ tone: 'err', text: 'ยังไม่ได้บันทึก — ลองใหม่อีกครั้ง' })
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const submit = () => {
    const ids = tickedList.map(p => p.id)
    if (chairMode) {
      if (ids.length > 0 && !busyRef.current && !locked && !chairTakenBy) onChairPick?.(ids)
      return
    }
    const moved = tickedList.filter(p => p.table_id).length
    void run(
      ids,
      table.id,
      `จัดลงโต๊ะ ${code} แล้ว ${ids.length} รายชื่อ (${tickedSeats} คน)${moved > 0 ? ` · ย้ายจากโต๊ะอื่น ${moved} รายชื่อ` : ''}`,
      () => setTicked(new Map()),
    )
  }
  const removeOne = (p: SeatParty) => {
    void run([p.id], null, `เอา ${p.name} ออกจากโต๊ะ ${code} แล้ว`)
  }

  const shown = view.rows.slice(0, limit)
  const subtitle = (
    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
      {table.fill && <FillChip fill={table.fill} />}
      {table.fill && <span className="text-sm font-semibold text-gray-800">ว่าง {free} ที่</span>}
      {(table.title || role) && <span className="text-xs text-gray-600">{[table.title, role].filter(Boolean).join(' · ')}</span>}
    </span>
  )

  return (
    <DialogShell
      title={chairMode ? `โต๊ะ ${code} · ${seatName}` : `โต๊ะ ${code}`}
      subtitle={subtitle}
      wide
      busy={busy || covered}
      onClose={onClose}
      footer={
        locked ? (
          <div className="flex justify-end">
            <button type="button" className="btn-secondary w-full sm:w-auto" onClick={onClose}>ปิด</button>
          </div>
        ) : (
          <>
            {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
            {chairTakenBy && (
              <DialogMessage tone="warn" text={`${seatName}เพิ่งมี ${chairTakenBy.name} นั่งแล้ว — ปิดหน้าต่างนี้แล้วแตะเก้าอี้ตัวอื่น`} />
            )}
            <p className="text-sm font-semibold text-gray-900" aria-live="polite">
              เลือก {tickedList.length} รายชื่อ ({tickedSeats} คน) · ว่าง {free} ที่
              {movingCount > 0 && <span className="text-amber-800"> · ย้ายจากโต๊ะอื่น {movingCount} รายชื่อ</span>}
            </p>
            {overBy > 0 && (
              <p className="text-xs font-semibold text-amber-800">จะเกินที่นั่ง {overBy} ที่ — ระบบจะถามยืนยันก่อนจัดเกิน</p>
            )}
            {overBy === 0 && alreadyOver > 0 && (
              <p className="text-xs text-gray-600">โต๊ะนี้เกินที่นั่งอยู่แล้ว {alreadyOver} ที่</p>
            )}
            {stale > 0 && (
              <p className="text-xs font-semibold text-amber-800">
                มี {stale} รายชื่อที่ติ๊กไว้ถูกย้ายโต๊ะจากเครื่องอื่นแล้ว — ไม่นับรวม ติ๊กใหม่ถ้ายังต้องการ
              </p>
            )}
            <div className="flex gap-2">
              <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={() => setTicked(new Map())} disabled={busy || (tickedList.length === 0 && stale === 0)}>
                ล้างที่ติ๊ก
              </button>
              <button type="button" className="btn-primary flex-[2] sm:flex-none" onClick={submit} disabled={busy || tickedList.length === 0 || !!chairTakenBy}>
                {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : null}
                {busy ? 'กำลังบันทึก...' : chairMode ? (tickedSeats > 1 ? `นั่งติดกันเริ่ม${seatName}` : `ให้นั่ง${seatName}`) : 'จัดลงโต๊ะนี้'}
              </button>
            </div>
          </>
        )
      }
    >
      {locked && (
        <div className="alert-info">
          <Lock {...ICON_SM} />
          <p className="min-w-0 break-words">งานนี้ล็อกอยู่ — ดูรายชื่อได้อย่างเดียว</p>
        </div>
      )}

      {/* คนที่นั่งโต๊ะนี้ */}
      <section aria-label="นั่งโต๊ะนี้" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-base font-semibold text-gray-900">นั่งโต๊ะนี้ ({table.parties.length})</h4>
          {numbered && (
            <button type="button" className="btn-secondary min-h-[44px]" onClick={() => onSeatChart(table.id, t => setMsg({ tone: t.ok ? 'ok' : 'err', text: t.text }))} disabled={busy}>
              <Armchair {...ICON_XS} />
              เลือกเลขที่นั่ง
            </button>
          )}
        </div>
        {table.parties.length === 0 ? (
          <p className="rounded-lg border border-dashed border-gray-300 px-3 py-3 text-sm text-gray-500">ยังไม่มีแขกที่โต๊ะนี้</p>
        ) : (
          <ul className="space-y-1.5">
            {table.parties.map(p => {
              const seat = numbered ? chairsText(table.item, heldChairs(table.item, p.chairs, partyNeed(p, kts))) : ''
              const isPending = pending.has(p.id)
              return (
                <li key={p.id} className={clsx('flex min-h-[44px] items-center gap-2 rounded-lg border border-gray-200 bg-white py-1.5 pl-3 pr-1.5', isPending && 'opacity-60')}>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-medium text-gray-900">{partyLabel(p)}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-gray-600">
                      <span>{sizeText(p)} คน</span>
                      {seat && <span>· ที่นั่ง {seat}</span>}
                      <RsvpChip p={p} />
                    </p>
                  </div>
                  {isPending && <Loader2 {...ICON_XS} className="shrink-0 animate-spin text-gray-500" />}
                  {!locked && chairMode && partyNeed(p, kts) > 0 && (
                    <button
                      type="button"
                      className="btn-secondary min-h-[44px] shrink-0 px-3 text-sm"
                      aria-label={`ให้ ${p.name} นั่ง${seatName}`}
                      onClick={() => onChairPick?.([p.id])}
                      disabled={busy || isPending || !!chairTakenBy}
                    >
                      นั่งที่นี่
                    </button>
                  )}
                  {!locked && (
                    <button
                      type="button"
                      className="btn-ghost min-h-[44px] shrink-0 px-3 text-sm"
                      aria-label={`เอา ${p.name} ออกจากโต๊ะ ${code}`}
                      onClick={() => removeOne(p)}
                      disabled={busy || isPending}
                    >
                      เอาออก
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* เพิ่มแขกลงโต๊ะนี้ */}
      {!locked && (
        <section aria-label="เพิ่มแขกลงโต๊ะนี้" className="space-y-2 border-t border-gray-200 pt-4">
          <h4 className="text-base font-semibold text-gray-900">{chairMode ? `เลือกแขกนั่ง${seatName}` : 'เพิ่มแขกลงโต๊ะนี้'}</h4>
          {chairMode && (
            <p className="text-sm text-gray-700">
              ติ๊กแขกแล้วกด &quot;ให้นั่ง{seatName}&quot; — ติ๊กหลายรายชื่อ (หรือกลุ่มหลายคน) = นั่งเก้าอี้ติดกันเริ่มที่ตัวนี้
              {table.parties.length > 0 ? ' · คนที่นั่งโต๊ะนี้อยู่แล้ว กด "นั่งที่นี่" ด้านบน' : ''}
            </p>
          )}

          {fileHits.length > 0 && (
            <button type="button" className="btn-secondary min-h-[44px] w-full justify-start text-left" onClick={tickFileHits} disabled={busy}>
              <FileText {...ICON_XS} className="shrink-0" />
              <span className="min-w-0 break-words">เลือกแขกที่ไฟล์ระบุโต๊ะ {code} ({fileHits.length})</span>
            </button>
          )}

          <div className="sticky -top-4 z-10 -mx-4 space-y-2 bg-white px-4 pb-2 pt-2 sm:-mx-5 sm:px-5">
            <div className="relative">
              <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="search"
                className="input pl-10 pr-11"
                placeholder="ค้นหาชื่อ ชื่อเล่น เบอร์"
                aria-label="ค้นหาแขกเพื่อเพิ่มลงโต๊ะนี้"
                autoComplete="off"
                enterKeyHint="search"
                value={query}
                onChange={e => { setQuery(e.target.value); resetPage() }}
              />
              {query && (
                <button type="button" className="btn-icon btn-icon-plain absolute right-0 top-1/2 -translate-y-1/2" aria-label="ล้างคำค้นหา" onClick={() => { setQuery(''); resetPage() }}>
                  <X {...ICON_SM} />
                </button>
              )}
            </div>
            {shortQuery && <p className="text-xs text-gray-600">พิมพ์อย่างน้อย 2 ตัวอักษร</p>}
            <div className="flex flex-wrap gap-2" role="group" aria-label="ตัวกรองแขก">
              {([['unassigned', 'ยังไม่มีโต๊ะ', counts.unassigned], ['all', 'ทั้งหมด', counts.all]] as const).map(([k, label, n]) => (
                <button key={k} type="button" aria-pressed={mode === k} className="chip-toggle"
                  onClick={() => { setMode(k); resetPage() }}>
                  {label} <span className={mode === k ? '' : 'text-gray-500'}>({n})</span>
                </button>
              ))}
              {(['groom', 'bride'] as const).map(s => (
                <button key={s} type="button" aria-pressed={side === s} className="chip-toggle"
                  onClick={() => { setSide(cur => (cur === s ? null : s)); resetPage() }}>
                  {SIDE_LABEL[s]}
                </button>
              ))}
            </div>
          </div>

          <ul className="space-y-1.5">
            {view.rows.length === 0 && (
              <li className="px-2 py-6 text-center text-sm text-gray-500">
                {mode === 'unassigned' && !query.trim() && !side ? 'จัดโต๊ะครบทุกคนแล้ว' : 'ไม่พบชื่อ'}
              </li>
            )}
            {shown.map(p => {
              const on = isTicked(p)
              const isPending = pending.has(p.id)
              const dup = dups.get(p.id)
              return (
                <li key={p.id}>
                  <label
                    className={clsx(
                      'flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg border px-3 py-2',
                      on ? 'border-brand-600 bg-brand-50' : 'border-gray-300 bg-white',
                      isPending && 'opacity-60',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-6 w-6 shrink-0"
                      checked={on}
                      onChange={() => toggle(p)}
                      disabled={busy || isPending}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium text-gray-900">{partyLabel(p)}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-gray-600">
                        <span>{SIDE_LABEL[p.side]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{sizeText(p)} คน</span>
                        <RsvpChip p={p} />
                        {dup && dup > 1 && <span className="chip border-red-200 bg-red-50 text-red-700">ชื่อซ้ำ {dup} รายการ</span>}
                        {fileHitIds.has(p.id) && <span className="chip border-brand-200 bg-brand-100 text-brand-700">ไฟล์ระบุโต๊ะนี้</span>}
                        {p.table_id && (
                          <span className="font-semibold text-amber-800">อยู่โต๊ะ {codes.get(p.table_id) ?? '?'}{on ? ' → ย้ายมาโต๊ะนี้' : ''}</span>
                        )}
                      </span>
                      {p.note && <span className="block truncate text-xs text-gray-600" title={p.note}>{p.note}</span>}
                    </span>
                    {isPending && <Loader2 {...ICON_XS} className="mt-0.5 shrink-0 animate-spin text-gray-500" />}
                  </label>
                </li>
              )
            })}
          </ul>
          {view.rows.length > shown.length && (
            <button type="button" className="btn-secondary min-h-[44px] w-full" onClick={() => setLimit(l => l + PAGE)}>
              แสดงเพิ่ม (เหลืออีก {view.rows.length - shown.length})
            </button>
          )}
        </section>
      )}
    </DialogShell>
  )
}
