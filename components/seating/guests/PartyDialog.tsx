'use client'
// ===== ร้านผังงานแต่ง: เพิ่ม/แก้แขก 1 กลุ่ม (seat_save_party) + ลิงก์ส่วนตัว (คัดลอก / ข้อความเชิญ LINE / สร้างลิงก์ใหม่) =====
// - เพิ่มใหม่ส่ง client_id เดิมทุกครั้งที่กดซ้ำ (ไม่สร้างซ้ำ) ; แก้ไขส่ง updated_at ที่โหลดมา + เฉพาะช่องที่เปลี่ยน
//   (สถานะตอบรับส่งเฉพาะเมื่อเปลี่ยน — ไม่ทับแหล่งที่มาของคำตอบจากแขก)
// - เครื่องอื่นแก้ก่อน → แจ้ง + ปุ่มโหลดข้อมูลล่าสุด ; ไม่รู้ผล → ตรวจจากเซิร์ฟเวอร์ก่อนบอกว่าบันทึกแล้ว
// 11/12/2569 แก้ก่อนงานจริง (ผลตรวจบัค):
// - เปลี่ยนจาก "ไม่มา" (จำนวนที่ตอบ 0/0) เป็นสถานะอื่น → ล้างช่องจำนวนที่ตอบ (ว่าง = ตามที่เชิญ) ; "มา" แต่ 0/0 = เตือน + ปุ่มล้างช่อง
// - เช็คอินแล้ว → บอกจำนวนที่มาจริง + แก้ผู้ใหญ่/เด็กในหน้านี้ไม่เปลี่ยนที่นั่ง (แก้จำนวนที่มาได้ที่แท็บจุดต้อนรับ)
// - เพิ่มใหม่ได้ "บันทึกไว้แล้ว" จากการกดครั้งก่อนแต่ไม่ตรงกับฟอร์ม → เปลี่ยนเป็นโหมดแก้ไขแถวที่บันทึกไว้ + แจ้งให้กดบันทึกอีกครั้ง
// 12/12/2569 (ผลตรวจรอบ 3):
// - เลือกโต๊ะ: เซิร์ฟเวอร์ (fix-28) ตรวจที่นั่งของโต๊ะปลายทางอีกชั้น (ตัวเลขโต๊ะในเครื่องอาจเก่า 15–60 วินาที)
//   ติ๊ก "จัดเกิน" = ส่ง force: true ; เซิร์ฟเวอร์บอกว่าเกิน (hint over_capacity) = อัปเดตตัวเลขโต๊ะ + ขึ้นช่องติ๊ก "จัดเกิน" ให้กดบันทึกอีกครั้ง
//   ฐานข้อมูลยังไม่รัน fix-28 = force ไม่มีผล (บันทึกได้แบบเดิม)
// - สร้างลิงก์ใหม่ระหว่างเปิดหน้าต่าง: เครื่องอื่นแก้แขกรายนี้ไปแล้ว = เปลี่ยนแค่ลิงก์ (กดบันทึกจะชนเวอร์ชัน) — เดิมทับที่เครื่องอื่นแก้เงียบๆ
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Copy, Link2, RefreshCw, UserPlus, UserRound } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { newUuid } from '@/lib/products'
import { formatThaiDateTime, formatThaiTime } from '@/lib/format'
import {
  RSVP_LABEL, SIDE_LABEL, parseSeatParty, partyNeed, seatAbsUrl, seatBaseUrl, seatBaseUrlWarning, seatPartyPath,
  type SeatParty, type SeatRsvp, type SeatSide,
} from '@/lib/seating'
import { copyText, isSeatOverCapacity, saveRecord, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { fetchPartyChangedSince, intIn, textOrNull } from './guestRpc'
import { SwitchRow, invitationText } from './partyBits'
import { PRIO_LETTERS, TONE, notePriority, prioTone, setNotePriority } from './guestUx'
import TableSelect, { useTableOptions } from './TableSelect'
import { seatTextOf } from './chairMoves'
import type { Notify } from './useAssign'

const SIDES: SeatSide[] = ['groom', 'bride', 'both']
const RSVPS: SeatRsvp[] = ['pending', 'yes', 'no', 'maybe']

interface Form {
  name: string; nickname: string; side: SeatSide; group_id: string | null
  adults: string; kids: string; members: string; phone: string; line_name: string; note: string
  vip: boolean; no_pork: boolean; vegetarian: boolean; wheelchair: boolean; allergy: string; high_chair: string
  rsvp: SeatRsvp; rsvp_adults: string; rsvp_kids: string; rsvp_message: string
  table_id: string | null; approve: boolean
}

function formOf(p: SeatParty | null): Form {
  return {
    name: p?.name ?? '', nickname: p?.nickname ?? '', side: p?.side ?? 'both', group_id: p?.group_id ?? null,
    adults: String(p?.adults ?? 1), kids: String(p?.kids ?? 0), members: p?.members ?? '', phone: p?.phone ?? '',
    line_name: p?.line_name ?? '', note: p?.note ?? '',
    vip: p?.vip ?? false, no_pork: p?.no_pork ?? false, vegetarian: p?.vegetarian ?? false, wheelchair: p?.wheelchair ?? false,
    allergy: p?.allergy ?? '', high_chair: String(p?.high_chair ?? 0),
    rsvp: p?.rsvp ?? 'pending', rsvp_adults: p?.rsvp_adults === null || p?.rsvp_adults === undefined ? '' : String(p.rsvp_adults),
    rsvp_kids: p?.rsvp_kids === null || p?.rsvp_kids === undefined ? '' : String(p.rsvp_kids), rsvp_message: p?.rsvp_message ?? '',
    table_id: p?.table_id ?? null, approve: false,
  }
}

const optInt = (s: string, max: number): number | null => (s.trim() === '' ? null : intIn(s, 0, max, 0))

/** ค่าของฟอร์มในรูปที่ส่งให้ RPC (ไม่รวม rsvp/table_id/needs_review — ส่งเฉพาะเมื่อเปลี่ยน) */
function valuesOf(f: Form): Record<string, unknown> {
  return {
    name: f.name.trim(), nickname: textOrNull(f.nickname), side: f.side, group_id: f.group_id,
    adults: intIn(f.adults, 0, 50, 1), kids: intIn(f.kids, 0, 50, 0), members: textOrNull(f.members),
    phone: textOrNull(f.phone), line_name: textOrNull(f.line_name), note: textOrNull(f.note),
    vip: f.vip, no_pork: f.no_pork, vegetarian: f.vegetarian, wheelchair: f.wheelchair, allergy: textOrNull(f.allergy),
    high_chair: intIn(f.high_chair, 0, 10, 0),
    rsvp_adults: optInt(f.rsvp_adults, 50), rsvp_kids: optInt(f.rsvp_kids, 50), rsvp_message: textOrNull(f.rsvp_message),
  }
}

/** 11/12/2569 จำนวนที่ตอบว่ามาเป็น 0 คน (แขกตอบ "ไม่มา" ทางลิงก์ = ระบบเก็บ 0/0) — ถ้าสถานะเป็น "มา" จะนับเป็น 0 ที่นั่ง ; ช่องผู้ใหญ่ว่าง = ตามที่เชิญ */
export function zeroRsvpCounts(rsvpAdults: string, rsvpKids: string): boolean {
  if (rsvpAdults.trim() === '') return false
  return (optInt(rsvpAdults, 50) ?? 0) + (optInt(rsvpKids, 50) ?? 0) === 0
}

/** 11/12/2569 กดเปลี่ยนสถานะตอบรับในฟอร์ม: ออกจาก "ไม่มา" ที่จำนวนที่ตอบเป็น 0/0 → ล้างช่องจำนวนที่ตอบ (ว่าง = ส่ง null = ตามที่เชิญ)
 *  จำนวนที่ตอบไว้จริง (มากกว่า 0) ไม่แตะ */
export function withRsvp<F extends { rsvp: SeatRsvp; rsvp_adults: string; rsvp_kids: string }>(f: F, r: SeatRsvp): F {
  if (f.rsvp === 'no' && r !== 'no' && zeroRsvpCounts(f.rsvp_adults, f.rsvp_kids)) return { ...f, rsvp: r, rsvp_adults: '', rsvp_kids: '' }
  return { ...f, rsvp: r }
}

/** 11/12/2569 เช็คอินแล้ว → จำนวนที่มาจริง (ใช้นับที่นั่ง/ตัวเลขหน้างานแทนผู้ใหญ่/เด็กในฟอร์มนี้) ; ยังไม่เช็คอิน → null */
export function arrivedInfo(p: Pick<SeatParty, 'checked_in_at' | 'arrived_adults' | 'arrived_kids'> | null): { at: string | null; adults: number; kids: number } | null {
  if (!p) return null
  const has = (p.arrived_adults !== null && p.arrived_adults !== undefined) || (p.arrived_kids !== null && p.arrived_kids !== undefined)
  if (!p.checked_in_at && !has) return null
  return { at: p.checked_in_at, adults: Math.max(0, p.arrived_adults ?? 0), kids: Math.max(0, p.arrived_kids ?? 0) }
}

/** 11/12/2569 ช่องจำนวนคนที่ส่งไปบันทึก (เช็คอินแล้ว = ไม่เปลี่ยนจำนวนที่นั่ง) */
export const COUNT_KEYS = ['adults', 'kids', 'rsvp_adults', 'rsvp_kids'] as const

/** 11/12/2569 แถวที่เซิร์ฟเวอร์เก็บไว้ตรงกับฟอร์มทุกช่องไหม (เพิ่มใหม่แล้วได้ "บันทึกไว้แล้ว" จากการกดครั้งก่อน) */
export function savedMatchesForm(saved: SeatParty, f: Form): boolean {
  const a = valuesOf(f)
  const b = valuesOf(formOf(saved))
  for (const k of Object.keys(a)) if (a[k] !== b[k]) return false
  return f.rsvp === saved.rsvp && (f.table_id ?? null) === (saved.table_id ?? null)
}

/**
 * 12/12/2569 สร้างลิงก์ใหม่ระหว่างเปิดหน้าต่าง: seat_rotate_party_token คืนแถวล่าสุด (updated_at ใหม่ + ที่เครื่องอื่นแก้ทั้งหมด)
 * ช่องที่แก้ได้ในหน้านี้ตรงกับที่เปิดมา = ใช้แถวใหม่ (บันทึกต่อได้ตามปกติ)
 * ต่างกัน (เครื่องอื่นแก้ระหว่างนั้น) = เปลี่ยนแค่ลิงก์ เก็บ updated_at เดิม → กดบันทึกจะชนเวอร์ชัน + ปุ่มโหลดข้อมูลล่าสุด
 *   (เดิมใช้แถวใหม่ทั้งแถวแต่ฟอร์มยังเป็นค่าตอนเปิด → บันทึกส่งค่าเก่าทับที่เครื่องอื่นแก้ โดยไม่ชนเวอร์ชัน)
 */
export function rotatedBase(base: SeatParty, fresh: SeatParty): { base: SeatParty; changedElsewhere: boolean } {
  const same = savedMatchesForm(fresh, formOf(base)) && !!base.needs_review === !!fresh.needs_review
  if (same) return { base: fresh, changedElsewhere: false }
  return { base: { ...base, token: fresh.token }, changedElsewhere: true }
}

/**
 * 12/12/2569 ช่อง force ที่ส่งไปกับ seat_save_party (fix-28) — ส่งเฉพาะตอนส่ง table_id
 * เพิ่มใหม่ลงโต๊ะ = ส่ง true/false เสมอ (เซิร์ฟเวอร์ตรวจที่นั่งเมื่อมีช่องนี้) ; ย้ายโต๊ะแขกเดิม = ส่งเฉพาะ true (ตรวจเสมออยู่แล้ว)
 */
export function forceArg(isNew: boolean, sentTable: unknown, confirmed: boolean): { force?: boolean } {
  if (typeof sentTable !== 'string' || !sentTable) return {}
  if (isNew) return { force: confirmed }
  return confirmed ? { force: true } : {}
}

export default function PartyDialog({
  party, onClose, notify, locked,
}: {
  /** null = เพิ่มแขกใหม่ */
  party: SeatParty | null
  onClose: () => void
  notify: Notify
  locked: boolean
}) {
  const store = useSeatEvent()
  const { event, groups, fills, settings } = store
  const sb = useMemo(() => createClient(), [])
  const tableOptions = useTableOptions(event?.layout, fills)
  const [base, setBase] = useState<SeatParty | null>(party)
  const [form, setForm] = useState<Form>(() => formOf(party))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn' | 'ok'; text: string } | null>(null)
  const [conflict, setConflict] = useState(false)
  const busyRef = useRef(false)
  const clientId = useRef(newUuid())
  const wasUnsure = useRef(false)
  // 11/12/2569: ตาม base (ไม่ใช่ prop) — เพิ่มใหม่ที่ได้ "บันทึกไว้แล้ว" แต่ไม่ตรงฟอร์ม = กลายเป็นแก้ไขแถวนั้น (กดต่อ = ส่งเฉพาะที่แก้ + updated_at)
  const isNew = base === null
  // เช็คอินดูจากแถวล่าสุดใน store (โต๊ะลงทะเบียนอาจเช็คอินให้ระหว่างเปิดหน้าต่างนี้)
  const arrived = arrivedInfo(party && base && party.id === base.id ? party : base)

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }))

  // จัดเกินที่นั่ง (เลือกโต๊ะ/แก้จำนวนคน) → ต้องติ๊กยืนยันก่อนบันทึก แบบเดียวกับ "จัดเกินไหม?" ของกระดานจัดโต๊ะ
  // ยืนยันผูกกับโต๊ะ + จำนวนที่จะมี (เปลี่ยนโต๊ะ/จำนวนหลังติ๊ก = ต้องยืนยันใหม่)
  const kts = event?.kids_take_seat ?? true
  const over = useMemo(() => {
    if (!form.table_id) return null
    const opt = tableOptions.find(o => o.id === form.table_id)
    if (!opt || !opt.fill) return null
    const draft = {
      rsvp: form.rsvp,
      needs_review: !!base?.needs_review && !form.approve,
      adults: intIn(form.adults, 0, 50, 1), kids: intIn(form.kids, 0, 50, 0),
      rsvp_adults: optInt(form.rsvp_adults, 50), rsvp_kids: optInt(form.rsvp_kids, 50),
      arrived_adults: base?.arrived_adults ?? null, arrived_kids: base?.arrived_kids ?? null,
    }
    const before = opt.fill.fill
    const after = before - (base && base.table_id === form.table_id ? partyNeed(base, kts) : 0) + partyNeed(draft, kts)
    if (after <= opt.fill.seats || after <= before) return null
    return { key: `${form.table_id}:${after}`, code: opt.code, seats: opt.fill.seats, need: after }
  }, [form, base, tableOptions, kts])
  const [overOk, setOverOk] = useState<string | null>(null)
  // 12/12/2569: เซิร์ฟเวอร์ (fix-28) บอกว่าโต๊ะนี้ที่นั่งไม่พอ ทั้งที่ตัวเลขในเครื่องยังว่าง (เครื่องอื่นเพิ่งจัดคนลง) → ขึ้นช่องติ๊ก "จัดเกิน" ของโต๊ะนี้
  const [srvOver, setSrvOver] = useState<{ table: string; text: string } | null>(null)
  const srvOverShown = !over && srvOver && srvOver.table === form.table_id ? srvOver : null
  const srvOverKey = srvOverShown ? `srv:${srvOverShown.table}` : null
  const overConfirmed = over ? overOk === over.key : srvOverKey !== null && overOk === srvOverKey

  async function reloadLatest() {
    if (!base || !event) return
    setBusy(true)
    try {
      const fresh = await fetchPartyChangedSince(sb, event.id, base.id, base.updated_at)
      if (fresh) {
        store.applyParties([fresh])
        setBase(fresh)
        setForm(formOf(fresh))
        setMsg({ tone: 'ok', text: 'โหลดข้อมูลล่าสุดแล้ว — ตรวจแล้วแก้ใหม่อีกครั้ง' })
      } else {
        await store.reload()
        setMsg({ tone: 'warn', text: 'โหลดใหม่แล้ว — ถ้าแขกรายนี้ยังอยู่ ปิดแล้วเปิดแก้ไขใหม่อีกครั้ง' })
      }
      setConflict(false)
      wasUnsure.current = false
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (busyRef.current || !event || locked) return
    const values = valuesOf(form)
    if (!values.name) { setMsg({ tone: 'err', text: 'กรุณาใส่ชื่อแขก' }); return }
    if (over && overOk !== over.key) {
      setMsg({ tone: 'warn', text: `โต๊ะ ${over.code} จะมี ${over.need} คน (นั่งได้ ${over.seats}) — ติ๊ก "จัดเกิน" ใต้ช่องโต๊ะก่อนบันทึก` })
      return
    }
    let args: Record<string, unknown>
    let sent: Record<string, unknown>
    if (!base) {
      sent = { ...values }
      if (form.rsvp !== 'pending') sent.rsvp = form.rsvp
      if (form.table_id) sent.table_id = form.table_id
      args = { event_id: event.id, client_id: clientId.current, ...sent, ...forceArg(true, sent.table_id, overConfirmed) }
    } else {
      const old = valuesOf(formOf(base))
      sent = {}
      for (const k of Object.keys(values)) if (values[k] !== old[k]) sent[k] = values[k]
      if (form.rsvp !== base.rsvp) sent.rsvp = form.rsvp
      if (form.table_id !== base.table_id) sent.table_id = form.table_id
      if (form.approve && base.needs_review) sent.needs_review = false
      if (Object.keys(sent).length === 0) { onClose(); return }
      args = { id: base.id, updated_at: base.updated_at, ...sent, ...forceArg(false, sent.table_id, overConfirmed) }
    }
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const baseNow = base
      const out = await saveRecord({
        sb, fn: 'seat_save_party', args: { p: args }, parse: parseSeatParty, wasUnsure: wasUnsure.current,
        reload: baseNow ? () => fetchPartyChangedSince(sb, event.id, baseNow.id, baseNow.updated_at) : undefined,
        matches: baseNow ? fresh => Object.keys(sent).every(k => (fresh as unknown as Record<string, unknown>)[k] === sent[k]) : undefined,
      })
      if (out.status === 'ok') {
        wasUnsure.current = false
        store.applyParties([out.value])
        // 11/12/2569: เพิ่มใหม่ + client_id เดิม = เซิร์ฟเวอร์คืนแถวจากการกดครั้งก่อน (ไม่ใช้ค่าที่แก้หลังจากนั้น)
        //   ไม่ตรงกับฟอร์ม → ไม่ปิด : เปลี่ยนเป็นแก้ไขแถวนั้น (ฟอร์มคงที่แก้ไว้) แล้วบอกให้กดบันทึกอีกครั้ง
        if (!baseNow && out.already && !savedMatchesForm(out.value, form)) {
          setBase(out.value)
          setMsg({ tone: 'warn', text: `รายการนี้บันทึกไว้แล้วจากการกดครั้งก่อน (${out.value.name} · ${out.value.adults + out.value.kids} คน) — ที่แก้ในฟอร์มหลังจากนั้นยังไม่ถูกบันทึก ตรวจแล้วกด "บันทึก" อีกครั้ง` })
          return
        }
        const countNote = baseNow && arrivedInfo(out.value) && COUNT_KEYS.some(k => k in sent)
          ? ' — เช็คอินแล้ว: จำนวนที่นั่งยังใช้จำนวนที่มาจริง (แก้จำนวนที่มาได้ที่แท็บ "จุดต้อนรับ")'
          : ''
        notify({ ok: true, text: (!baseNow ? `เพิ่ม ${out.value.name} แล้ว` : `บันทึก ${out.value.name} แล้ว`) + countNote })
        onClose()
        return
      }
      if (out.status === 'unsure') {
        wasUnsure.current = true
        setMsg({ tone: 'warn', text: out.message })
        return
      }
      wasUnsure.current = false
      // 12/12/2569: โต๊ะปลายทางที่นั่งไม่พอ (fix-28 — ตัวเลขในเครื่องเก่า) → อัปเดตตัวเลขโต๊ะ + ขึ้นช่องติ๊ก "จัดเกิน" (ยังไม่ได้บันทึก)
      if (isSeatOverCapacity(out.message) && form.table_id) {
        setSrvOver({ table: form.table_id, text: out.message })
        setOverOk(null)
        void store.sync()
        setMsg({ tone: 'warn', text: out.message })
        return
      }
      if (out.conflict) setConflict(true)
      setMsg({ tone: 'err', text: out.gone ? 'แขกรายนี้ถูกลบไปแล้วจากเครื่องอื่น' : out.message })
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const groupOptions = groups
  const showRsvpCounts = form.rsvp === 'yes' || form.rsvp === 'maybe' || form.rsvp_adults !== '' || form.rsvp_kids !== ''
  // 11/12/2569: "มา" แต่จำนวนที่ตอบ 0/0 (ยังไม่เช็คอิน) = นับ 0 ที่นั่ง → เตือน + ปุ่มล้างช่อง
  const zeroYes = !arrived && form.rsvp === 'yes' && zeroRsvpCounts(form.rsvp_adults, form.rsvp_kids)
  const arrivedHint = arrived ? 'เช็คอินแล้ว — แก้ตรงนี้ไม่เปลี่ยนจำนวนที่นั่ง' : null

  return (
    <DialogShell
      title={isNew ? 'เพิ่มแขก' : 'แก้ไขแขก'}
      subtitle={isNew ? 'แขก 1 รายการ = 1 กลุ่มที่มาด้วยกัน (เช่น ครอบครัว)' : base?.name}
      icon={isNew ? <UserPlus {...ICON} /> : <UserRound {...ICON} />}
      busy={busy}
      wide
      onClose={onClose}
      footer={
        <>
          {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
          {conflict && (
            <button type="button" className="btn-secondary w-full" onClick={() => void reloadLatest()} disabled={busy}>
              <RefreshCw {...ICON_SM} />
              โหลดข้อมูลล่าสุด (ทิ้งที่แก้ในเครื่องนี้)
            </button>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={busy || locked}>
              {busy ? 'กำลังบันทึก...' : isNew ? 'เพิ่มแขก' : 'บันทึก'}
            </button>
          </div>
        </>
      }
    >
      {locked && <DialogMessage tone="warn" text="งานนี้แก้ไขไม่ได้ (เก็บถาวรหรือลบข้อมูลส่วนตัวแล้ว)" />}
      {base?.needs_review && (
        <div className="alert-warn flex-col items-stretch">
          <p>แขกส่งชื่อมาเองจากหน้าตอบรับ — ตรวจก่อนจัดโต๊ะ</p>
          <SwitchRow label="อนุมัติเป็นแขก (เลิกรอตรวจ)" checked={form.approve} onChange={v => set('approve', v)} />
        </div>
      )}
      {arrived && (
        <div className="alert-info flex-col items-stretch gap-1">
          <p className="min-w-0 break-words font-semibold">
            เช็คอินแล้ว{arrived.at ? ` ${formatThaiTime(arrived.at)}` : ''} · มา {arrived.adults + arrived.kids} คน (ผู้ใหญ่ {arrived.adults} เด็ก {arrived.kids})
          </p>
          <p className="min-w-0 break-words text-xs">
            ที่นั่งและตัวเลขหน้างานใช้จำนวนที่มาจริงนี้ — แก้ผู้ใหญ่/เด็กในหน้านี้ไม่เปลี่ยนจำนวนที่นั่ง · แก้จำนวนที่มาได้ที่แท็บ &quot;จุดต้อนรับ&quot; → แตะชื่อแขก → แก้จำนวน
          </p>
        </div>
      )}

      <section className="space-y-3">
        <h4 className="section-title">ข้อมูลหลัก</h4>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="field-label" htmlFor="pd-name">ชื่อ (แสดงในรายชื่อ)*</label>
            <input id="pd-name" className="input" value={form.name} maxLength={120} autoComplete="off"
              placeholder="เช่น ลุงสมชายและครอบครัว" onChange={e => set('name', e.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="pd-nick">ชื่อเล่น</label>
            <input id="pd-nick" className="input" value={form.nickname} maxLength={60} autoComplete="off" onChange={e => set('nickname', e.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="pd-group">กลุ่ม</label>
            <select id="pd-group" className="input" value={form.group_id ?? ''} onChange={e => set('group_id', e.target.value || null)}>
              <option value="">ไม่มีกลุ่ม</option>
              {groupOptions.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
        </div>
        <div>
          <span className="field-label">ฝ่าย</span>
          <div className="grid grid-cols-3 gap-2">
            {SIDES.map(s => (
              <button key={s} type="button" className="choice" aria-pressed={form.side === s} onClick={() => set('side', s)}>
                {SIDE_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label" htmlFor="pd-adults">ผู้ใหญ่ (คน)</label>
            <input id="pd-adults" className="input" type="number" inputMode="numeric" min={0} max={50} value={form.adults} onChange={e => set('adults', e.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="pd-kids">เด็ก (คน)</label>
            <input id="pd-kids" className="input" type="number" inputMode="numeric" min={0} max={50} value={form.kids} onChange={e => set('kids', e.target.value)} />
          </div>
          {arrivedHint && <p className="field-hint col-span-2 -mt-2">{arrivedHint}</p>}
        </div>
        <div>
          <label className="field-label" htmlFor="pd-members">ชื่อคนที่มาด้วย</label>
          <textarea id="pd-members" className="input min-h-[72px]" rows={2} maxLength={1000} value={form.members}
            placeholder="คั่นด้วยจุลภาค เช่น ป้าศรี, น้องเอ — ใช้ค้นหาได้ด้วย" onChange={e => set('members', e.target.value)} />
        </div>
        <div>
          <label className="field-label" htmlFor="pd-table">โต๊ะ</label>
          <TableSelect id="pd-table" value={form.table_id} onChange={v => set('table_id', v)} options={tableOptions} />
          {base && base.chairs && seatTextOf(event?.layout, base, kts) && (
            <p className="field-hint">
              ที่นั่ง {seatTextOf(event?.layout, base, kts)}
              {form.table_id !== base.table_id ? ' — เปลี่ยนโต๊ะแล้วต้องเลือกที่นั่งใหม่' : ''}
            </p>
          )}
          {over && (
            <div className="alert-warn mt-2 flex-col items-stretch">
              <p className="min-w-0 break-words">โต๊ะ {over.code} จะมี {over.need} คน (นั่งได้ {over.seats}) — จัดเกินไหม?</p>
              <label className="flex min-h-[44px] items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5" checked={overOk === over.key}
                  onChange={e => setOverOk(e.target.checked ? over.key : null)} />
                จัดเกิน (เตรียมเก้าอี้เสริมไว้แล้ว)
              </label>
            </div>
          )}
          {srvOverShown && srvOverKey && (
            <div className="alert-warn mt-2 flex-col items-stretch">
              <p className="min-w-0 break-words">{srvOverShown.text}</p>
              <label className="flex min-h-[44px] items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5" checked={overOk === srvOverKey}
                  onChange={e => setOverOk(e.target.checked ? srvOverKey : null)} />
                จัดเกิน (เตรียมเก้าอี้เสริมไว้แล้ว)
              </label>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h4 className="section-title">ตอบรับ</h4>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {RSVPS.map(r => (
            <button key={r} type="button" className="choice" aria-pressed={form.rsvp === r} onClick={() => setForm(f => withRsvp(f, r))}>
              {RSVP_LABEL[r]}
            </button>
          ))}
        </div>
        {base?.rsvp_at && (
          <p className="text-xs text-gray-500">
            ตอบล่าสุด {formatThaiDateTime(base.rsvp_at)} {base.rsvp_source === 'guest' ? '(แขกตอบเอง)' : '(ทีมงานบันทึก)'}
          </p>
        )}
        {showRsvpCounts && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label" htmlFor="pd-radults">ผู้ใหญ่ที่ตอบว่ามา</label>
              <input id="pd-radults" className="input" type="number" inputMode="numeric" min={0} max={50} value={form.rsvp_adults}
                placeholder="ว่าง = ตามที่เชิญ" onChange={e => set('rsvp_adults', e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="pd-rkids">เด็กที่ตอบว่ามา</label>
              <input id="pd-rkids" className="input" type="number" inputMode="numeric" min={0} max={50} value={form.rsvp_kids}
                placeholder="ว่าง = ตามที่เชิญ" onChange={e => set('rsvp_kids', e.target.value)} />
            </div>
            {arrivedHint && <p className="field-hint col-span-2 -mt-2">{arrivedHint}</p>}
          </div>
        )}
        {zeroYes && (
          <div className="alert-warn flex-col items-stretch gap-2">
            <p className="min-w-0 break-words">
              ตอบว่า &quot;มา&quot; แต่จำนวนที่ตอบเป็น 0 คน — ระบบจะนับเป็น 0 ที่นั่ง (โต๊ะจะดูว่าง) · ล้างช่อง &quot;ผู้ใหญ่/เด็กที่ตอบว่ามา&quot; ให้ว่าง (= ตามที่เชิญ) หรือใส่จำนวนจริง แล้วกดบันทึก
            </p>
            <button type="button" className="btn-secondary min-h-[44px] self-start" disabled={busy || locked}
              onClick={() => setForm(f => ({ ...f, rsvp_adults: '', rsvp_kids: '' }))}>
              ใช้จำนวนตามที่เชิญ ({intIn(form.adults, 0, 50, 1) + intIn(form.kids, 0, 50, 0)} คน)
            </button>
          </div>
        )}
        <div>
          <label className="field-label" htmlFor="pd-rmsg">ข้อความจากแขก</label>
          <textarea id="pd-rmsg" className="input min-h-[60px]" rows={2} maxLength={500} value={form.rsvp_message} onChange={e => set('rsvp_message', e.target.value)} />
        </div>
      </section>

      <section className="space-y-1">
        <h4 className="section-title mb-2">อาหารและความต้องการ</h4>
        <SwitchRow label="VIP" hint="ให้ระบบจัดโต๊ะใกล้เวทีก่อน" checked={form.vip} onChange={v => set('vip', v)} />
        <SwitchRow label="ไม่ทานหมู" checked={form.no_pork} onChange={v => set('no_pork', v)} />
        <SwitchRow label="มังสวิรัติ" checked={form.vegetarian} onChange={v => set('vegetarian', v)} />
        <SwitchRow label="ใช้วีลแชร์" checked={form.wheelchair} onChange={v => set('wheelchair', v)} />
        <div className="grid gap-3 pt-2 sm:grid-cols-[1fr_10rem]">
          <div>
            <label className="field-label" htmlFor="pd-allergy">แพ้อาหาร</label>
            <input id="pd-allergy" className="input" maxLength={200} value={form.allergy} placeholder="เช่น กุ้ง ถั่ว" onChange={e => set('allergy', e.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="pd-chair">เก้าอี้เด็ก (ตัว)</label>
            <input id="pd-chair" className="input" type="number" inputMode="numeric" min={0} max={10} value={form.high_chair} onChange={e => set('high_chair', e.target.value)} />
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h4 className="section-title">ภายใน (แขกไม่เห็น)</h4>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="pd-phone">เบอร์โทร</label>
            <input id="pd-phone" className="input" type="tel" inputMode="tel" maxLength={30} value={form.phone} onChange={e => set('phone', e.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="pd-line">ชื่อ LINE</label>
            <input id="pd-line" className="input" maxLength={60} value={form.line_name} onChange={e => set('line_name', e.target.value)} />
          </div>
        </div>
        {/* 09/12/2569 บอส: ปุ่มตั้งความสำคัญ — เขียน "ความสำคัญ X" ในหมายเหตุ (ที่เดียวกับที่ตัวกรอง/เรียง/โต๊ะแนะนำอ่าน) ส่วนอื่นของหมายเหตุอยู่ครบ */}
        <div>
          <p className="field-label" id="pd-prio-label">ความสำคัญ</p>
          <div role="group" aria-labelledby="pd-prio-label" className="grid grid-cols-5 gap-2 sm:max-w-sm">
            {([null, ...PRIO_LETTERS] as (string | null)[]).map(l => {
              const on = notePriority(form.note) === l
              return (
                <button key={l ?? 'none'} type="button" className="choice min-h-[44px]" aria-pressed={on}
                  aria-label={l ? `ความสำคัญ ${l}` : 'ไม่มีความสำคัญ'}
                  onClick={() => set('note', setNotePriority(form.note, l) ?? '')}>
                  {l ? (
                    <span aria-hidden="true" className={clsx('inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-md border px-1 text-xs font-bold', TONE[prioTone(l)].chip)}>{l}</span>
                  ) : 'ไม่มี'}
                </button>
              )
            })}
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="pd-note">หมายเหตุ</label>
          <textarea id="pd-note" className="input min-h-[60px]" rows={2} maxLength={1000} value={form.note} onChange={e => set('note', e.target.value)} />
        </div>
      </section>

      {base && event && (
        <PersonalLink party={base} locked={locked} onRotated={fresh => {
          store.applyParties([fresh])
          // 12/12/2569: เครื่องอื่นแก้แขกรายนี้ระหว่างเปิดหน้าต่าง = เปลี่ยนแค่ลิงก์ (ไม่เอาแถวใหม่มาเป็นฐานของฟอร์มเดิม)
          const r = rotatedBase(base, fresh)
          setBase(r.base)
          if (r.changedElsewhere) {
            setConflict(true)
            setMsg({ tone: 'warn', text: 'สร้างลิงก์ใหม่แล้ว — แต่เครื่องอื่นเพิ่งแก้แขกรายนี้ กด "โหลดข้อมูลล่าสุด" ก่อนแก้ต่อ (ถ้ากดบันทึกเลยจะไม่ทับของเครื่องอื่น)' })
          }
        }} settingsBase={seatBaseUrl(settings)} configured={settings?.public_base_url ?? null} />
      )}
    </DialogShell>
  )
}

function PersonalLink({
  party, locked, onRotated, settingsBase, configured,
}: {
  party: SeatParty
  locked: boolean
  onRotated: (p: SeatParty) => void
  settingsBase: string
  configured: string | null
}) {
  const { event } = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const link = event ? seatAbsUrl(settingsBase, seatPartyPath(event.slug, party.token)) : ''
  const warn = seatBaseUrlWarning(settingsBase, configured)
  const [text, setText] = useState(() => (event ? invitationText(event, party, link) : ''))
  const [textFor, setTextFor] = useState(party.token)
  const [copied, setCopied] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (textFor !== party.token && event) {
    // ลิงก์ใหม่ → ข้อความเชิญใหม่
    setTextFor(party.token)
    setText(invitationText(event, party, link))
  }

  async function copy(v: string, what: string) {
    const ok = await copyText(v)
    setCopied(ok ? `คัดลอก${what}แล้ว` : 'คัดลอกไม่สำเร็จ — กดค้างที่ข้อความเพื่อคัดลอกเอง')
    window.setTimeout(() => setCopied(null), 4000)
  }

  async function rotate() {
    if (busy) return
    setBusy(true)
    setErr(null)
    try {
      const res = await seatRpc(sb, 'seat_rotate_party_token', { p_party_id: party.id })
      const fresh = res.ok ? parseSeatParty(res.data) : null
      if (fresh) {
        onRotated(fresh)
        setConfirm(false)
        setCopied('สร้างลิงก์ใหม่แล้ว — ลิงก์เดิมใช้ไม่ได้แล้ว')
      } else if (!res.ok && res.answered) {
        setErr(seatErrorText(res.error))
      } else {
        setErr('ไม่แน่ใจว่าสร้างลิงก์ใหม่แล้วหรือยัง — ปิดแล้วเปิดแขกรายนี้ใหม่เพื่อดูลิงก์ล่าสุด')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3">
      <h4 className="section-title flex items-center gap-2"><Link2 {...ICON_SM} />ลิงก์ส่วนตัวของแขก</h4>
      <p className="text-sm text-gray-600">เปิดแล้วเห็นโต๊ะทันทีและตอบรับได้ — ส่งให้แขกทาง LINE</p>
      {warn && <DialogMessage tone="warn" text={warn} />}
      <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm break-all text-gray-800">{link}</div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary" onClick={() => void copy(link, 'ลิงก์')}>
          <Copy {...ICON_SM} />
          คัดลอกลิงก์
        </button>
        <button type="button" className="btn-secondary" onClick={() => void copy(text, 'ข้อความเชิญ')}>
          <Copy {...ICON_SM} />
          คัดลอกข้อความเชิญ
        </button>
      </div>
      <div>
        <label className="field-label" htmlFor="pd-invite">ข้อความเชิญ (แก้ได้ก่อนคัดลอก)</label>
        <textarea id="pd-invite" className="input min-h-[96px]" rows={4} value={text} onChange={e => setText(e.target.value)} />
      </div>
      <p aria-live="polite" className={clsx('text-sm', copied ? 'text-gray-700' : 'sr-only')}>{copied ?? ''}</p>
      {!confirm ? (
        <button type="button" className="btn-ghost" onClick={() => setConfirm(true)} disabled={locked}>
          <RefreshCw {...ICON_SM} />
          สร้างลิงก์ใหม่
        </button>
      ) : (
        <div className="alert-warn flex-col items-stretch gap-2">
          <p>ลิงก์เดิม (และ QR ส่วนตัวที่ส่งไปแล้ว) จะใช้ไม่ได้ทันที ต้องส่งลิงก์ใหม่ให้แขกอีกครั้ง</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => setConfirm(false)} disabled={busy}>ไม่สร้าง</button>
            <button type="button" className="btn-danger-soft" onClick={() => void rotate()} disabled={busy}>
              {busy ? 'กำลังสร้าง...' : 'สร้างลิงก์ใหม่'}
            </button>
          </div>
        </div>
      )}
      {err && <DialogMessage tone="err" text={err} />}
    </section>
  )
}
