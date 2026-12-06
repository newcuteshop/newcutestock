'use client'
// ===== ร้านผังงานแต่ง: แขกที่ส่งชื่อมาเองจากหน้าตอบรับแบบเปิด ("รอตรวจ") =====
// ไม่เคยทับข้อมูลแขกเดิม — ถ้าชื่อ/เบอร์ตรงกับแขกที่มีอยู่จะบอก "อาจซ้ำกับ: …" ให้ทีมงานตัดสินเอง
// อนุมัติ = เลิกรอตรวจ (seat_save_party needs_review:false พร้อมตัวล็อก updated_at) · ลบ = ต้องมีเหตุผล · เปิดแก้ไข = PartyDialog
import { useMemo, useRef, useState } from 'react'
import { CheckCheck, Inbox, Pencil, Trash2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { formatThaiDateTime } from '@/lib/format'
import { RSVP_LABEL, SIDE_LABEL, parseSeatParty, type SeatParty } from '@/lib/seating'
import { saveRecord } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { thaiCollator } from '@/lib/seatingSearch'
import { fetchPartyChangedSince } from './guestRpc'
import { FlagChips, partyLabel, sizeText } from './partyBits'
import type { Notify } from './useAssign'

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
    <section className="card p-3 sm:p-4 space-y-3" aria-labelledby="seat-review-title">
      <h3 id="seat-review-title" className="section-title"><Inbox {...ICON_SM} />รอตรวจ ({rows.length})</h3>
      <p className="text-sm text-gray-600">แขกส่งชื่อมาเองจาก QR หน้างาน/ลิงก์ตอบรับ — ยังไม่นับที่นั่งจนกว่าจะอนุมัติ</p>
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
    </section>
  )
}
