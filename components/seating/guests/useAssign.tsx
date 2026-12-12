'use client'
// ===== ร้านผังงานแต่ง: จัด/ย้าย/เอาออกจากโต๊ะ (seat_assign) ใช้ร่วมกันทุกจุดของแท็บแขก =====
// - แสดงผลที่หน้าจอหลังเซิร์ฟเวอร์ยืนยันเท่านั้น (ระหว่างรอ แขกที่กำลังย้ายขึ้นสถานะ "กำลังย้าย")
//   ยกเว้นผู้เรียกที่ส่ง optimistic (รายชื่อแขก 08/12/2569) = แสดงผลทันที ไม่สำเร็จ = คืนค่าเดิม
// - โต๊ะจะเกิน → ถามก่อน (OverCapacityDialog) → ยืนยัน = ส่งซ้ำแบบ p_force
// - fix-14: move มี chairs ได้ (array = เลือกที่นั่ง, null/[] = ล้าง, ไม่ส่ง = ไม่แตะ) ; เก้าอี้ชนกับกลุ่มอื่น (chair_taken) = ไม่บันทึกอะไร + โหลดใหม่
// - ไม่รู้ผล (เน็ตหลุด) → แจ้ง + อัปเดตข้อมูลจากเซิร์ฟเวอร์ (การย้ายไปโต๊ะเดิมซ้ำไม่มีผลเสีย กดใหม่ได้)
import { useCallback, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { parseSeatList, parseSeatParty, type SeatParty } from '@/lib/seating'
import { UNSURE_MSG, isChairTaken, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import OverCapacityDialog, { type OverRow } from './OverCapacityDialog'

export interface AssignMove {
  party_id: string
  table_id: string | null
  chairs?: string[] | null
  /** เปลี่ยนที่นั่งอย่างเดียว (หน้าต่างเลือกที่นั่ง) — แขกถูกย้ายโต๊ะจากเครื่องอื่นแล้ว = เซิร์ฟเวอร์ไม่บันทึก (ไม่ย้ายกลับ) */
  same_table?: boolean
}

function sameChairs(a: readonly string[] | null | undefined, b: readonly string[] | null | undefined): boolean {
  const x = a ?? []
  const y = b ?? []
  return x.length === y.length && x.every((k, i) => k === y[i])
}
export type AssignOutcome = 'applied' | 'cancelled' | 'failed'
export type Notify = (t: { ok: boolean; text: string }) => void
/**
 * ตัวเลือกเพิ่มของ assign: notify = ส่งข้อความผล/ผิดพลาดไปที่ผู้เรียกแทนโทสต์ของหน้า (หน้าต่างที่บังโทสต์อยู่ เช่น หน้าต่างโต๊ะ)
 * optimistic (08/12/2569 รายชื่อแขก) = แสดงผลทันทีก่อนเซิร์ฟเวอร์ตอบ (ตัวเลข/ความเต็มโต๊ะเปลี่ยนทันที)
 *   ยกเลิก (ไม่จัดเกิน) / ผิดพลาด / ไม่รู้ผล = คืนข้อมูลเดิมของแถวนั้น (ถ้ายังไม่มีข้อมูลใหม่กว่าจากเซิร์ฟเวอร์) แล้วค่อยอัปเดตตามเดิม
 */
export interface AssignOpts {
  notify?: Notify
  optimistic?: boolean
  /** 11/12/2569 ข้อผิดพลาดเท่านั้นไปที่ผู้เรียก (หน้าต่างเลือกที่นั่งที่บังโทสต์) — ข้อความสำเร็จยังไปที่ notify/โทสต์ของหน้าเหมือนเดิม */
  onError?: (text: string) => void
}
export type AssignFn = (moves: AssignMove[], successText?: string, opts?: AssignOpts) => Promise<AssignOutcome>

function parseOver(raw: unknown): OverRow[] {
  if (!Array.isArray(raw)) return []
  const out: OverRow[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    if (typeof o.table_id !== 'string') continue
    out.push({ table_id: o.table_id, code: typeof o.code === 'string' ? o.code : '', seats: Number(o.seats) || 0, need: Number(o.need) || 0 })
  }
  return out
}

export function useSeatAssign(notify: Notify) {
  const store = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set())
  const pendingRef = useRef<Set<string>>(new Set())
  const [ask, setAsk] = useState<{ rows: OverRow[]; resolve: (force: boolean) => void } | null>(null)
  const [forcing, setForcing] = useState(false)
  const storeRef = useRef(store)
  storeRef.current = store
  const notifyRef = useRef(notify)
  notifyRef.current = notify

  const mark = useCallback((ids: string[], on: boolean) => {
    for (const id of ids) {
      if (on) pendingRef.current.add(id)
      else pendingRef.current.delete(id)
    }
    setPending(new Set(pendingRef.current))
  }, [])

  const call = useCallback(async (moves: AssignMove[], force: boolean) => {
    const ev = storeRef.current.event
    if (!ev) return { ok: false as const, error: null, answered: true }
    return seatRpc(sb, 'seat_assign', { p_event_id: ev.id, p_moves: moves, p_force: force })
  }, [sb])

  /** จัดแขกตาม moves (table_id null = เอาออกจากโต๊ะ) — คืนผลหลังเซิร์ฟเวอร์ตอบ */
  const assign = useCallback(async (moves: AssignMove[], successText?: string, opts?: AssignOpts): Promise<AssignOutcome> => {
    const st = storeRef.current
    const base: Notify = opts?.notify ?? (t => notifyRef.current(t))
    const onError = opts?.onError
    const say: Notify = t => { if (!t.ok && onError) onError(t.text); else base(t) }
    const ids = moves.map(m => m.party_id)
    if (ids.length === 0) return 'cancelled'
    if (ids.some(id => pendingRef.current.has(id))) {
      say({ ok: false, text: 'แขกบางรายการกำลังย้ายอยู่ รอสักครู่แล้วลองใหม่' })
      return 'cancelled'
    }
    // ไม่ส่งรายการที่อยู่โต๊ะนั้นแล้ว (และที่นั่งไม่เปลี่ยน)
    const real = moves.filter(m => {
      const cur = st.partiesById.get(m.party_id)
      if ((cur?.table_id ?? null) !== m.table_id) return true
      return m.chairs !== undefined && !sameChairs(cur?.chairs, m.chairs)
    })
    if (real.length === 0) return 'applied'
    const realIds = real.map(m => m.party_id)
    mark(realIds, true)
    // แสดงผลทันที (เฉพาะผู้เรียกที่ขอ) — เก็บแถวเดิมไว้คืนเมื่อไม่สำเร็จ ; updated_at เดิม → ข้อมูลจริงจากเซิร์ฟเวอร์ทับได้เสมอ
    const before: SeatParty[] = []
    if (opts?.optimistic) {
      const now: SeatParty[] = []
      for (const m of real) {
        const cur = st.partiesById.get(m.party_id)
        if (!cur) continue
        before.push(cur)
        const chairs = m.table_id === null ? null : m.chairs !== undefined ? m.chairs : cur.table_id === m.table_id ? cur.chairs : null
        now.push({ ...cur, table_id: m.table_id, chairs })
      }
      st.applyParties(now)
    }
    let done = false
    try {
      let res = await call(real, false)
      if (res.ok) {
        const data = (res.data ?? {}) as Record<string, unknown>
        if (data.applied !== true) {
          const rows = parseOver(data.over)
          const force = await new Promise<boolean>(resolve => setAsk({ rows, resolve }))
          if (!force) {
            setAsk(null)
            return 'cancelled'
          }
          setForcing(true)
          try {
            res = await call(real, true)
          } finally {
            setForcing(false)
            setAsk(null)
          }
        }
      }
      if (res.ok) {
        const data = (res.data ?? {}) as Record<string, unknown>
        if (data.applied === true) {
          done = true
          storeRef.current.applyParties(parseSeatList(data.parties, parseSeatParty))
          if (successText) say({ ok: true, text: successText })
          return 'applied'
        }
        say({ ok: false, text: 'ยังไม่ได้จัดโต๊ะ — ลองใหม่อีกครั้ง' })
        return 'failed'
      }
      if (res.answered) {
        say({ ok: false, text: seatErrorText(res.error) })
        if (isChairTaken(res.error)) void storeRef.current.sync()
      } else {
        say({ ok: false, text: UNSURE_MSG })
        void storeRef.current.sync()
      }
      return 'failed'
    } finally {
      // ไม่สำเร็จ (ยกเลิก/ผิดพลาด/ไม่รู้ผล) → คืนแถวเดิม ; ถ้าระหว่างนั้นได้ข้อมูลใหม่กว่าจากเซิร์ฟเวอร์ applyParties ไม่ทับ
      if (!done && before.length > 0) storeRef.current.applyParties(before)
      mark(realIds, false)
    }
  }, [call, mark])

  const dialog = ask ? (
    <OverCapacityDialog
      rows={ask.rows}
      busy={forcing}
      onCancel={() => { if (!forcing) ask.resolve(false) }}
      onConfirm={() => { if (!forcing) ask.resolve(true) }}
    />
  ) : null

  return { assign, pending, dialog }
}
