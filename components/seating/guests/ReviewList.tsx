'use client'
// ===== ร้านผังงานแต่ง: แขกที่ส่งชื่อมาเองจากหน้าตอบรับแบบเปิด ("รอตรวจ") =====
// ไม่เคยทับข้อมูลแขกเดิม — ถ้าชื่อ/เบอร์ตรงกับแขกที่มีอยู่จะบอก "อาจซ้ำกับ: …" ให้ทีมงานตัดสินเอง
// อนุมัติ = เลิกรอตรวจ (seat_save_party needs_review:false พร้อมตัวล็อก updated_at) · ลบ = ต้องมีเหตุผล · เปิดแก้ไข = PartyDialog
// 09/12/2569 บอส "ทำให้รายการรอตรวจพับเก็บได้": หัวข้อเป็นปุ่มพับ/กาง (จำไว้ในเครื่อง seat-review-open) ;
//   พับอยู่ = เหลือแถบเดียว "รอตรวจ N รายการ" สีม่วง + ชื่อตัวอย่าง → รายชื่อแขกขึ้นมาอยู่บนสุด
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { CheckCheck, ChevronDown, Inbox, Pencil, Trash2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { formatThaiDateTime } from '@/lib/format'
import { RSVP_LABEL, SIDE_LABEL, parseSeatParty, type SeatParty } from '@/lib/seating'
import { saveRecord } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { thaiCollator } from '@/lib/seatingSearch'
import { fetchPartyChangedSince } from './guestRpc'
import { FlagChips, partyLabel, sizeText } from './partyBits'
import { TONE, hasArrived } from './guestUx'
import type { Notify } from './useAssign'

/** จำการพับ/กางรายการรอตรวจไว้ในเครื่อง: '0' = พับ ; ไม่มีค่า/อื่นๆ = กาง (ค่าเริ่มต้น — รายการใหม่ไม่หลุดสายตา) */
export const PREF_REVIEW_OPEN = 'seat-review-open'

function readOpen(): boolean {
  try { return window.localStorage.getItem(PREF_REVIEW_OPEN) !== '0' } catch { return true }
}
function saveOpen(open: boolean) {
  try { window.localStorage.setItem(PREF_REVIEW_OPEN, open ? '1' : '0') } catch { /* โหมดส่วนตัว — ไม่จำก็ได้ */ }
}

export default function ReviewList({
  onOpen, onDelete, notify, locked,
}: {
  onOpen: (p: SeatParty) => void
  onDelete: (parties: SeatParty[]) => void
  notify: Notify
  locked: boolean
}) {
  const store = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const [busy, setBusy] = useState<string | null>(null)
  const unsure = useRef<Set<string>>(new Set())
  const [open, setOpen] = useState(true)
  const bodyId = useId()
  useEffect(() => { setOpen(readOpen()) }, [])
  const toggle = () => setOpen(o => { saveOpen(!o); return !o })
  const rows = useMemo(
    () => store.parties.filter(p => p.needs_review).sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : thaiCollator.compare(a.name, b.name))),
    [store.parties],
  )
  if (rows.length === 0) return null

  async function approve(p: SeatParty) {
    if (busy || !store.event || locked) return
    setBusy(p.id)
    try {
      const eventId = store.event.id
      const out = await saveRecord({
        sb, fn: 'seat_save_party', args: { p: { id: p.id, updated_at: p.updated_at, needs_review: false } },
        parse: parseSeatParty, wasUnsure: unsure.current.has(p.id),
        reload: () => fetchPartyChangedSince(sb, eventId, p.id, p.updated_at),
        matches: fresh => fresh.needs_review === false,
      })
      if (out.status === 'ok') {
        unsure.current.delete(p.id)
        store.applyParties([out.value])
        notify({ ok: true, text: `อนุมัติ ${out.value.name} แล้ว — จัดโต๊ะได้เลย` })
      } else if (out.status === 'unsure') {
        unsure.current.add(p.id)
        notify({ ok: false, text: out.message })
      } else {
        unsure.current.delete(p.id)
        notify({ ok: false, text: out.conflict ? 'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว — ข้อมูลล่าสุดโหลดให้แล้ว ลองอีกครั้ง' : out.message })
        if (out.conflict) void store.sync()
      }
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className={clsx('card p-3 sm:p-4', open && 'space-y-3')} aria-labelledby="seat-review-title">
      <h3 id="seat-review-title" className="m-0">
        <button
          type="button"
          className="-m-1.5 flex min-h-[44px] w-[calc(100%+0.75rem)] items-center gap-2 rounded-lg p-1.5 text-left [@media(hover:hover)]:hover:bg-gray-50"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={toggle}
        >
          <Inbox {...ICON_SM} className={clsx('shrink-0', TONE.review.text)} />
          <span className="section-title !m-0 shrink-0">รอตรวจ</span>
          <span className={clsx('chip shrink-0 !font-semibold', TONE.review.chip)}>{rows.length} รายการ</span>
          {!open && (
            <span className="min-w-0 flex-1 truncate text-sm text-gray-600">
              {rows.slice(0, 3).map(p => p.name).join(', ')}{rows.length > 3 ? ` และอีก ${rows.length - 3}` : ''}
            </span>
          )}
          <span className={clsx('ml-auto flex shrink-0 items-center gap-1 text-sm font-medium', TONE.review.text)}>
            {open ? 'พับเก็บ' : 'ดูรายการ'}
            <ChevronDown size={18} aria-hidden="true" className={clsx('transition-transform', open && 'rotate-180')} />
          </span>
        </button>
      </h3>
      {open && <div id={bodyId} className="space-y-3">
      {/* 11/12/2569 เช็คอินแล้ว = นับที่นั่งทันที (partyNeed) แม้ยังไม่อนุมัติ — ต้องจัดโต๊ะให้ */}
      <p className="text-sm text-gray-600">แขกส่งชื่อมาเองจาก QR หน้างาน/ลิงก์ตอบรับ — ยังไม่นับที่นั่งจนกว่าจะอนุมัติหรือเช็คอิน (เช็คอินแล้ว = นับที่นั่งแล้ว ต้องจัดโต๊ะให้)</p>
      <ul className="space-y-2">
        {rows.map(p => {
          const dup = p.dup_of ? store.partiesById.get(p.dup_of) : undefined
          return (
            <li key={p.id} className="rounded-lg border border-gray-200 p-3 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 break-words">{partyLabel(p)}</p>
                  <p className="text-sm text-gray-600">
                    {SIDE_LABEL[p.side]} · {RSVP_LABEL[p.rsvp]} · {sizeText(p)} คน
                    {p.phone ? ` · โทร ${p.phone}` : ''}
                  </p>
                  <p className="text-xs text-gray-500">ส่งเมื่อ {formatThaiDateTime(p.created_at)}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1"><FlagChips p={p} /></div>
              {hasArrived(p) && (
                <p className={clsx('text-sm font-semibold', p.table_id ? TONE.checked.text : TONE.unseated.text)}>
                  เช็คอินแล้ว · นับที่นั่งแล้ว{p.table_id ? '' : ' · ยังไม่มีโต๊ะ'}
                </p>
              )}
              {p.rsvp_message && <p className="text-sm text-gray-700 break-words">ข้อความ: {p.rsvp_message}</p>}
              {p.dup_of && (
                <p className="alert-warn text-sm">
                  อาจซ้ำกับ: {dup ? partyLabel(dup) : 'แขกที่ถูกลบไปแล้ว'}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-primary" disabled={busy !== null || locked} onClick={() => void approve(p)}>
                  <CheckCheck {...ICON_SM} />
                  {busy === p.id ? 'กำลังบันทึก...' : 'อนุมัติเป็นแขกใหม่'}
                </button>
                <button type="button" className="btn-secondary" onClick={() => onOpen(p)}>
                  <Pencil {...ICON_SM} />
                  เปิดแก้ไข
                </button>
                <button type="button" className="btn-danger-soft" disabled={busy !== null || locked} onClick={() => onDelete([p])}>
                  <Trash2 {...ICON_SM} />
                  ลบ
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      </div>}
    </section>
  )
}
