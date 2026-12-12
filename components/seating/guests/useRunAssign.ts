'use client'
// ===== จัดแขกลงโต๊ะ (หรือเอาออก) + แถบแจ้งพร้อม "ย้อนกลับ" — ใช้ร่วมกัน: แท็บแขก (GuestsTab) และแท็บผังของงาน (LayoutTab) =====
// 10/12/2569 ย้ายมาจาก GuestsTab (ตัวเดิมทุกบรรทัด) — บอส: "ผังที่อยู่เมนูงานทั้งหมด จะไว้ใช้ดูภาพรวมงานทั้งหมดที่มีรายชื่อแขก
//   แล้วกดเข้าไปตามโต๊ะก็สามารถย้าย หรือเพิ่มแขกเข้าโต๊ะได้เลย" → แท็บผังจัด/ย้ายแขกด้วยทางเดียวกับแท็บแขก
// - ผู้เรียกถือ useSeatAssign (assign + กล่องถามก่อนจัดเกิน) แล้วส่ง assign มา ; hook ถือแถบแจ้ง (action) — แสดงด้วย ActionToast / notice ของหน้าต่างเลือกโต๊ะ
// - onApplied = จัดสำเร็จ (แท็บแขก: เอาออกจากรายการที่เลือกไว้) ; onSeat = ปุ่ม "เลือกที่นั่ง" ในแถบแจ้ง (ไม่ส่ง = ไม่มีปุ่ม)
import { useCallback, useMemo, useRef, useState } from 'react'
import { partyNeed, type LayoutDoc, type SeatParty } from '@/lib/seating'
import { createClient } from '@/lib/supabase/client'
import { isLayoutConflict, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { chairsContiguous, chairsText, hasSeatNumbers } from '@/lib/seatingChairs'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import type { ActionToastValue } from './ActionToast'
import type { TableInfoSet } from './TableButton'
import { numberTableAndSeat, seatShortOf, tableItemOf, withChairsFrom, withSuggestedChairs } from './chairMoves'
import { countText, peopleOf, undoMoves, type SeatSnap } from './guestUx'
import type { AssignMove, AssignOpts, AssignOutcome } from './useAssign'

type AssignFn = (moves: AssignMove[], successText?: string, opts?: AssignOpts) => Promise<AssignOutcome>

export function useRunAssign({ assign, info, codes, setToast, onApplied, onSeat }: {
  assign: AssignFn
  info: TableInfoSet
  codes: ReadonlyMap<string, string>
  setToast: (t: { ok: boolean; text: string } | null) => void
  onApplied?: (movedIds: ReadonlySet<string>) => void
  onSeat?: (tableId: string, partyId: string) => void
}) {
  const { event, parties, partiesById, setLayoutLocal, sync } = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const [action, setAction] = useState<ActionToastValue | null>(null)
  const actionKey = useRef(0)
  const closeAction = useCallback(() => setAction(null), [])
  // 11/12/2569 rev ที่ได้จากการเปิดเลขที่นั่ง (ผังที่ส่ง → rev ใหม่) — ใช้ตอนปิดเลขกลับเมื่อจัดไม่สำเร็จ
  const savedRevs = useRef(new WeakMap<LayoutDoc, number>())
  // 11/12/2569 (ตรวจซ้ำรอบ 2) รหัสโต๊ะที่กำลัง เปิดเลขที่นั่ง → จัด → (ไม่สำเร็จ) ปิดเลขกลับ อยู่ ; null = ไม่มี
  //   ระหว่างนี้ผังในเครื่องเป็น "เปิดเลขชั่วคราว" — ถ้าจัดอีกชุดลงเก้าอี้ของโต๊ะนั้นไปก่อน = ปิดเลขกลับไม่ได้ แขกเดิมของโต๊ะไม่มีเก้าอี้
  //   → runAssign อื่นรอให้เสร็จก่อน (ปล่อยเสมอใน finally ; RPC หมดเวลา 30 วินาที / คำถามจัดเกินเป็นหน้าต่างบังทั้งจออยู่แล้ว)
  const numberingRef = useRef<string | null>(null)

  /**
   * จัด (หรือเอาออก) แล้วแจ้งพร้อมปุ่มย้อนกลับ — แถวขยับทันที ไม่สำเร็จ = กลับที่เดิม
   * startChair (09/12/2569 แตะเก้าอี้ว่างในผัง 3 มิติของหน้าต่างเลือกโต๊ะ) = เก้าอี้ติดกันเริ่มที่ตัวนั้น (withChairsFrom) ;
   *   ไม่ส่ง = ระบบเลือกให้แบบเดิม (withSuggestedChairs) ; ที่นั่งว่างไม่พอ/ไม่ติดกัน = บอกในแถบแจ้ง (ไม่ทับใคร)
   */
  /**
   * 09/12/2569 เปิดเลขที่นั่งให้โต๊ะ 1 ตัว (ผังจาก numberTableAndSeat) — seat_save_layout ตัวเดียวกับแท็บผัง (rev ที่โหลดมา)
   * สำเร็จ = setLayoutLocal (แท็บผัง/การ์ดโต๊ะเห็นเลขที่นั่งทันที) ; ผังถูกแก้จากเครื่องอื่น / ไม่รู้ผล = ไม่จัดใคร ดึงผังล่าสุด ให้แตะใหม่
   */
  async function saveNumbering(doc: LayoutDoc, tableId: string | null): Promise<boolean> {
    const ev = event
    if (!ev) return false
    const code = tableId ? info.byId.get(tableId)?.code ?? codes.get(tableId) ?? '' : ''
    setToast({ ok: true, text: `กำลังเปิดเลขที่นั่งโต๊ะ ${code}…` })
    const res = await seatRpc(sb, 'seat_save_layout', { p_id: ev.id, p_layout: doc, p_rev: ev.layout_rev, p_unassign_removed: false })
    if (res.ok) {
      const d = (res.data ?? {}) as { rev?: unknown; saved_at?: unknown }
      const r = Number(d.rev)
      if (Number.isFinite(r)) {
        savedRevs.current.set(doc, r)
        setLayoutLocal(doc, r, typeof d.saved_at === 'string' ? d.saved_at : new Date().toISOString())
        setToast(null)
        return true
      }
    }
    void sync()
    if (!res.ok && res.answered && !isLayoutConflict(res.error)) {
      setToast({ ok: false, text: `เปิดเลขที่นั่งโต๊ะ ${code} ไม่สำเร็จ — ${seatErrorText(res.error)} (ยังไม่ได้จัดใคร)` })
    } else {
      setToast({ ok: false, text: 'ผังเพิ่งถูกแก้จากอีกเครื่อง หรือเน็ตหลุด — โหลดผังล่าสุดแล้ว ลองแตะเก้าอี้อีกครั้ง (ยังไม่ได้จัดใคร)' })
    }
    return false
  }

  /**
   * 11/12/2569 (ผลตรวจก่อนงานจริง R2-C5) เปิดเลขที่นั่งแล้ว แต่จัดไม่สำเร็จ (กด "ยกเลิก" ตอนถามจัดเกิน / ผิดพลาด / ไม่รู้ผล)
   * → ปิดเลขที่นั่งโต๊ะนี้กลับ (บันทึกผังก่อนแตะ) — เดิมโต๊ะค้างเลขที่นั่ง แขกเดิมของโต๊ะไม่มีเก้าอี้ ("ยังไม่เลือกที่นั่ง") หายจากผังโดยไม่มีใครรู้
   * seat_save_layout ตัวเดียวกัน: rev ที่เพิ่งได้ + ไม่ยอมให้แขกหลุดโต๊ะ/ไม่ล้างเก้าอี้ของใคร
   *   (ถ้าจริงๆ จัดสำเร็จแล้ว เช่น เน็ตหลุดตอนรอผล = มีคนได้เก้าอี้ที่โต๊ะนี้ → เซิร์ฟเวอร์ไม่ยอม = คงเลขไว้ + บอกให้ตรวจ)
   * ทำไม่ได้ (ผังถูกแก้จากอีกเครื่อง / เน็ตหลุด) = ดึงข้อมูลล่าสุด + บอกตรงๆ ว่าโต๊ะนี้ยังเปิดเลขที่นั่งอยู่
   */
  async function undoNumbering(prev: LayoutDoc, rev: number, tableId: string | null, why: string): Promise<void> {
    const ev = event
    if (!ev) return
    const code = tableId ? info.byId.get(tableId)?.code ?? codes.get(tableId) ?? '' : ''
    setToast({ ok: true, text: `กำลังปิดเลขที่นั่งโต๊ะ ${code} กลับ…` })
    const res = await seatRpc(sb, 'seat_save_layout', { p_id: ev.id, p_layout: prev, p_rev: rev, p_unassign_removed: false })
    if (res.ok) {
      const d = (res.data ?? {}) as { rev?: unknown; saved_at?: unknown }
      const r = Number(d.rev)
      if (Number.isFinite(r)) {
        setLayoutLocal(prev, r, typeof d.saved_at === 'string' ? d.saved_at : new Date().toISOString())
        setToast({ ok: false, text: why ? `${why} · ปิดเลขที่นั่งโต๊ะ ${code} กลับแล้ว (ยังไม่ได้จัดใคร)` : `ยังไม่ได้จัดใคร — ปิดเลขที่นั่งโต๊ะ ${code} กลับแล้ว` })
        return
      }
    }
    void sync()
    setToast({
      ok: false,
      text: `${why ? `${why} · ` : ''}โต๊ะ ${code} ยังเปิดเลขที่นั่งอยู่ (ปิดกลับไม่ได้: ผังถูกแก้จากอีกเครื่อง หรือเน็ตหลุด) — ตรวจที่นั่งของแขกโต๊ะนี้อีกครั้ง`,
    })
  }

  /**
   * ที่นั่งก่อนจัด (สำหรับ "ย้อนกลับ") — 09/12/2569 เฉพาะเก้าอี้ที่ใช้อยู่จริง (fix-19)
   * seat_assign รับที่นั่งไม่เกินจำนวนคนตอนนี้ → ส่งตัวสำรองกลับไปด้วย = ย้อนกลับไม่ได้ทั้งชุด ; ไม่ใช้ที่นั่ง = ไม่ส่งเก้าอี้ (null)
   */
  function snapOf(p: SeatParty): SeatSnap {
    const need = partyNeed(p, event?.kids_take_seat ?? true)
    return { party_id: p.id, table_id: p.table_id, chairs: need >= 1 && p.chairs ? p.chairs.slice(0, need) : null }
  }

  async function runAssign(ids: string[], tableId: string | null, startChair?: string): Promise<void> {
    const ev = event
    if (!ev) return
    const locked = ev.archived || !!ev.purged_at
    const moving = ids.map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p)
    if (moving.length === 0 || locked) return
    const busyCode = numberingRef.current
    if (busyCode !== null) {
      setToast({ ok: false, text: `รอเปิด/ปิดเลขที่นั่ง${busyCode ? `โต๊ะ ${busyCode} ` : ''}ให้เสร็จก่อน แล้วลองใหม่ (ยังไม่ได้จัดใคร)` })
      return
    }
    const snaps: SeatSnap[] = moving.map(snapOf)
    const base = moving.map(p => ({ party_id: p.id, table_id: tableId }))
    // 09/12/2569 แตะเก้าอี้ว่างของโต๊ะที่ยังไม่มีเลขที่นั่ง = เปิดเลขที่นั่งโต๊ะนี้ก่อน (บันทึกผัง) แล้วจัดลงเก้าอี้นั้น
    // ไม่มีใครในชุดนี้ใช้ที่นั่ง (ตอบไม่มา/เด็กไม่นับ) = ไม่เปิดเลขที่นั่งให้โต๊ะ (ไม่มีใครได้นั่งเก้าอี้ที่แตะอยู่ดี)
    const seats = moving.some(p => partyNeed(p, ev.kids_take_seat) > 0)
    const plan = tableId && startChair && seats ? numberTableAndSeat(ev.layout, parties, base, ev.kids_take_seat, tableId, startChair) : null
    let layout = ev.layout
    let opened = ''
    let moves: AssignMove[]
    // 11/12/2569 กันการจัดอื่นตั้งแต่เริ่มเปิดเลขจนจัดเสร็จ/ปิดเลขกลับเสร็จ (numberingRef) — ตั้งก่อน await แรก ปล่อยใน finally
    if (plan) numberingRef.current = tableId ? info.byId.get(tableId)?.code ?? codes.get(tableId) ?? '' : ''
    try {
      if (plan) {
        if (!(await saveNumbering(plan.doc, tableId))) return
        layout = plan.doc
        moves = plan.moves
        opened = ` · เปิดเลขที่นั่งโต๊ะนี้แล้ว (${plan.range})`
      } else {
        moves = tableId && startChair
          ? withChairsFrom(ev.layout, parties, base, ev.kids_take_seat, tableId, startChair)
          : withSuggestedChairs(ev.layout, parties, base, ev.kids_take_seat)
      }
      // 11/12/2569 เปิดเลขที่นั่งไปแล้ว: จำข้อความผิดพลาดไว้ (ส่งไปโทสต์ของหน้าเหมือนเดิม) → ไม่สำเร็จ = ปิดเลขกลับ + บอกพร้อมเหตุผล
      let failText = ''
      const out = await assign(moves, undefined, plan
        ? { optimistic: true, notify: t => { if (!t.ok) failText = t.text; setToast(t) } }
        : { optimistic: true })
      if (out !== 'applied') {
        if (plan) await undoNumbering(ev.layout, savedRevs.current.get(plan.doc) ?? ev.layout_rev + 1, tableId, failText)
        return
      }
    } finally {
      if (plan) numberingRef.current = null
    }
    const movedIds = new Set(moving.map(p => p.id))
    onApplied?.(movedIds)
    const people = moving.reduce((s, p) => s + peopleOf(p), 0)
    const who = moving.length === 1 ? moving[0].name : countText(moving.length, people)
    const t = tableId ? info.byId.get(tableId) : undefined
    const single = moving.length === 1 ? moving[0] : null
    // ที่นั่งของคนที่จัดเท่านั้น (ไม่รวมเก้าอี้ที่ตั้งให้แขกเดิมของโต๊ะตอนเปิดเลขที่นั่ง)
    const mineMoves = moves.filter(m => movedIds.has(m.party_id))
    const allChairs = mineMoves.flatMap(m => m.chairs ?? [])
    const seat = tableId && (single || startChair)
      ? chairsText(tableItemOf(layout, tableId), single ? mineMoves[0]?.chairs ?? null : allChairs)
      : ''
    let note = opened
    const item = tableId && startChair ? tableItemOf(layout, tableId) : null
    if (tableId && item && hasSeatNumbers(item)) {
      // 09/12/2569 ขาดกี่ที่ = นับเก้าอี้เดิมของคนที่นั่งโต๊ะนี้อยู่แล้วและคงไว้ด้วย (ว่างไม่พอ = เขาไม่ถูกย้ายที่ — withChairsFrom)
      const short = seatShortOf(layout, parties, mineMoves, ev.kids_take_seat, tableId)
      if (short > 0) note += ` · ที่นั่งว่างไม่พอ ขาด ${short} ที่`
      else if (!chairsContiguous(item, allChairs)) note += ' · ที่นั่งไม่ติดกัน'
    }
    const fromIds = Array.from(new Set(snaps.map(s => s.table_id).filter((x): x is string => !!x)))
    const from = fromIds.length === 1 ? info.byId.get(fromIds[0])?.code ?? codes.get(fromIds[0]) ?? '' : ''
    const sameList = (a: readonly string[] | null | undefined, b: readonly string[] | null | undefined): boolean =>
      (a ?? []).length === (b ?? []).length && (a ?? []).every((k, i) => k === (b ?? [])[i])
    const changed = snaps.some(s => s.table_id !== tableId)
      || (!!startChair && mineMoves.some(m => m.chairs !== undefined && !sameList(snaps.find(s => s.party_id === m.party_id)?.chairs, m.chairs)))
    // 10/12/2569 แตะเก้าอี้แล้วกด "นั่งที่นี่" แต่ไม่มีอะไรเปลี่ยน (ไม่ใช้ที่นั่ง / ว่างไม่พอ) = บอกตรงๆ ไม่ขึ้นว่า "จัด … แล้ว"
    const text = tableId && startChair && !changed
      ? `ยังไม่ได้เปลี่ยนที่นั่งของ ${who}${seats ? '' : ' (ไม่ใช้ที่นั่ง)'}${note}`
      : tableId
        ? `จัด ${who} ลงโต๊ะ ${t?.code ?? codes.get(tableId) ?? ''}${seat ? ` · ที่นั่ง ${seat}` : ''} แล้ว${note}`
        : `เอา ${who} ออกจากโต๊ะ${from ? ` ${from} ` : ''}แล้ว`
    actionKey.current += 1
    setAction({
      key: actionKey.current,
      text,
      undo: changed ? () => {
        setAction(null)
        void assign(undoMoves(snaps), 'ย้อนกลับแล้ว', { optimistic: true })
      } : undefined,
      seat: onSeat && single && tableId && (t?.numbered || !!plan) ? () => {
        setAction(null)
        onSeat(tableId, single.id)
      } : undefined,
    })
  }

  return { runAssign, action, closeAction }
}
