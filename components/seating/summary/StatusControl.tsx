'use client'
// สถานะหน้าแขก: ฉบับร่าง → เปิดให้แขกดู → ปิดหน้าแขก (เปิดใหม่ได้) — seat_set_event_status (ส่ง updated_at กันเขียนทับ)
// ยืนยันใน DialogShell ก่อนเปลี่ยนทุกครั้ง (อธิบายผลกับ QR/ลิงก์) ; ไม่รู้ผล → โหลดงานล่าสุดแล้วดูว่าเปลี่ยนแล้วหรือยัง
import { useMemo, useRef, useState } from 'react'
import { Eye, EyeOff, Loader2, Pencil } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { STATUS_LABEL, parseSeatBundle, parseSeatEvent, type SeatEventStatus } from '@/lib/seating'
import { seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'

type Action = { to: SeatEventStatus; label: string; title: string; detail: string; tone: 'brand' | 'warn' }

const ACTIONS: Record<SeatEventStatus, Action[]> = {
  draft: [{
    to: 'published', label: 'เปิดให้แขกดู', title: 'เปิดหน้าแขก',
    detail: 'QR ทางเข้า ลิงก์หน้าแขก และลิงก์ส่วนตัวที่ส่งไปจะเริ่มใช้งานได้ทันที แขกค้นหาชื่อแล้วเห็นโต๊ะของตัวเอง',
    tone: 'brand',
  }],
  published: [
    {
      to: 'closed', label: 'ปิดหน้าแขก', title: 'ปิดหน้าแขก',
      detail: 'แขกที่สแกน QR หรือเปิดลิงก์จะเห็นข้อความ "งานนี้จบแล้ว ขอบคุณที่มาร่วมงาน" แทนผัง (เปิดใหม่ได้ภายหลัง)',
      tone: 'warn',
    },
    {
      to: 'draft', label: 'กลับเป็นฉบับร่าง', title: 'กลับเป็นฉบับร่าง',
      detail: 'แขกจะเห็นข้อความ "ผังงานนี้ยังไม่เปิดให้ดู" จนกว่าจะกดเปิดอีกครั้ง',
      tone: 'warn',
    },
  ],
  closed: [{
    to: 'published', label: 'เปิดหน้าแขกอีกครั้ง', title: 'เปิดหน้าแขกอีกครั้ง',
    detail: 'QR และลิงก์ทั้งหมดใช้ได้อีกครั้ง (ถ้ายังไม่เลยจำนวนวันที่ตั้งไว้หลังวันงาน)',
    tone: 'brand',
  }],
}

export default function StatusControl({ onDone }: { onDone(text: string): void }) {
  const store = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const event = store.event
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Action | null>(null)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  if (!event) return null

  const actions = event.archived ? [] : event.purged_at ? [] : ACTIONS[event.status]
  const stateText = event.archived
    ? 'เก็บถาวรแล้ว — หน้าแขกปิดอยู่ (เปิดกลับได้ในส่วนผู้จัดการด้านล่าง)'
    : event.public_state === 'closed' && event.status === 'published'
      ? 'เปิดอยู่ แต่เลยจำนวนวันที่ให้ดูหลังวันงานแล้ว — แขกเห็นว่างานจบแล้ว (เพิ่มจำนวนวันได้ในแก้ไขข้อมูลงาน)'
      : STATUS_LABEL[event.status]

  async function run(a: Action) {
    if (busyRef.current || !event) return
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const res = await seatRpc(sb, 'seat_set_event_status', { p_id: event.id, p_status: a.to, p_updated_at: event.updated_at })
      if (res.ok) {
        const e = parseSeatEvent(res.data)
        if (e) store.applyEvent(e)
        else void store.sync()
        setPending(null)
        onDone(`${a.label}แล้ว`)
        return
      }
      if (res.answered) {
        setMsg({ tone: 'err', text: seatErrorText(res.error) })
        return
      }
      // ไม่รู้ผล → ดูสถานะจริง
      const r = await seatRpc(sb, 'seat_get_event', { p_id: event.id })
      const fresh = r.ok ? parseSeatBundle(r.data)?.event ?? null : null
      if (fresh && fresh.status === a.to) {
        store.applyEvent(fresh)
        setPending(null)
        onDone(`${a.label}แล้ว`)
        return
      }
      setMsg({ tone: 'warn', text: 'ไม่แน่ใจว่าเปลี่ยนสถานะแล้วหรือยัง (เน็ตหลุด) — กดอีกครั้งได้' })
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="seat-status-h">
      <h2 id="seat-status-h" className="section-title">
        {event.public_state === 'ok' ? <Eye {...ICON_SM} /> : <EyeOff {...ICON_SM} />}
        สถานะหน้าแขก
      </h2>
      <p className="text-gray-800">{stateText}</p>
      {event.purged_at && <p className="text-sm text-gray-600">ลบข้อมูลส่วนตัวแล้ว — งานนี้ปิดถาวร</p>}
      {actions.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {actions.map(a => (
            <button
              key={a.to}
              type="button"
              className={a.to === 'published' ? 'btn-primary' : 'btn-secondary'}
              onClick={() => { setMsg(null); setPending(a) }}
            >
              {a.to === 'published' ? <Eye {...ICON_SM} /> : a.to === 'draft' ? <Pencil {...ICON_SM} /> : <EyeOff {...ICON_SM} />}
              {a.label}
            </button>
          ))}
        </div>
      )}
      {pending && (
        <DialogShell
          title={pending.title}
          tone={pending.tone}
          busy={busy}
          onClose={() => setPending(null)}
          footer={
            <>
              <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? ''} />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button type="button" className="btn-secondary" onClick={() => setPending(null)} disabled={busy}>ยกเลิก</button>
                <button type="button" className="btn-primary" onClick={() => void run(pending)} disabled={busy}>
                  {busy && <Loader2 {...ICON_SM} className="animate-spin" />}
                  {pending.label}
                </button>
              </div>
            </>
          }
        >
          <p className="text-gray-800">{pending.detail}</p>
        </DialogShell>
      )}
    </section>
  )
}
