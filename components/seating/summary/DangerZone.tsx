'use client'
// ส่วนผู้จัดการ (seating_manage): เก็บถาวร/เปิดกลับ · เปลี่ยนลิงก์หน้าแขก (QR เดิมใช้ไม่ได้) · ลบงาน · ลบข้อมูลส่วนตัวหลังงาน
// ทุกอย่างยืนยันใน DialogShell (ห้าม window.confirm) ; ลบ/เปลี่ยนลิงก์/ลบข้อมูลส่วนตัว ต้องใส่เหตุผล (เก็บในประวัติ)
// ลบงาน = ต้องพิมพ์ชื่อบ่าวสาวให้ตรงก่อนปุ่มจะกดได้
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Archive, ArchiveRestore, Download, Link2, Loader2, ShieldAlert, Trash2, UserX } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { bangkokTodayKey, formatThaiDate } from '@/lib/format'
import { coupleTitle, parseSeatEvent, type SeatEvent } from '@/lib/seating'
import { seatNorm } from '@/lib/seatingSearch'
import { seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { downloadAttendanceCsv, downloadNoShowCsv } from './PostEvent'

type Kind = 'archive' | 'rotate' | 'delete' | 'purge'

export default function DangerZone({ onDone }: { onDone(text: string): void }) {
  const store = useSeatEvent()
  const router = useRouter()
  const sb = useMemo(() => createClient(), [])
  const event = store.event
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [kind, setKind] = useState<Kind | null>(null)
  const [reason, setReason] = useState('')
  const [typed, setTyped] = useState('')
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn' | 'ok'; text: string } | null>(null)
  if (!event || !store.canManage) return null

  const ev: SeatEvent = event
  const after = ev.event_date < bangkokTodayKey()
  const couple = coupleTitle(ev)
  const reasonOk = reason.trim().length >= 2
  const typedOk = seatNorm(typed) !== '' && seatNorm(typed) === seatNorm(couple)

  const open = (k: Kind) => {
    setKind(k)
    setReason('')
    setTyped('')
    setMsg(null)
  }

  async function exists(): Promise<boolean | null> {
    const r = await seatRpc(sb, 'seat_get_event', { p_id: ev.id })
    if (r.ok) return true
    if (r.answered && /ไม่พบงานนี้/.test(seatErrorText(r.error))) return false
    return null
  }

  async function run() {
    if (busyRef.current || !kind) return
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      if (kind === 'delete') {
        const res = await seatRpc(sb, 'seat_delete_event', { p_id: ev.id, p_reason: reason.trim().slice(0, 300) })
        let deleted = res.ok
        if (!res.ok && res.answered) {
          setMsg({ tone: 'err', text: seatErrorText(res.error) })
          return
        }
        if (!res.ok) deleted = (await exists()) === false
        if (!deleted) {
          setMsg({ tone: 'warn', text: 'ไม่แน่ใจว่าลบแล้วหรือยัง (เน็ตหลุด) — กดอีกครั้งได้' })
          return
        }
        setKind(null)
        router.replace('/seating')
        router.refresh()
        return
      }
      const call = kind === 'archive'
        ? seatRpc(sb, 'seat_set_event_archived', { p_id: ev.id, p_archived: !ev.archived })
        : kind === 'rotate'
          ? seatRpc(sb, 'seat_rotate_event_slug', { p_id: ev.id, p_reason: reason.trim().slice(0, 300) })
          : seatRpc(sb, 'seat_purge_event_personal', { p_id: ev.id, p_reason: reason.trim().slice(0, 300) })
      const res = await call
      if (!res.ok) {
        if (res.answered) setMsg({ tone: 'err', text: seatErrorText(res.error) })
        else {
          await store.reload()
          setMsg({ tone: 'warn', text: 'ไม่แน่ใจว่าทำรายการสำเร็จหรือยัง (เน็ตหลุด) — โหลดข้อมูลล่าสุดแล้ว ตรวจด้านบนก่อนกดอีกครั้ง' })
        }
        return
      }
      const e = parseSeatEvent(res.data)
      if (e) store.applyEvent(e)
      if (kind === 'purge') await store.reload()
      else if (!e) void store.reload()
      const text = kind === 'archive'
        ? (ev.archived ? 'เปิดงานกลับจากที่เก็บถาวรแล้ว' : 'เก็บงานนี้ถาวรแล้ว')
        : kind === 'rotate' ? 'เปลี่ยนลิงก์หน้าแขกแล้ว — QR/ลิงก์เดิมใช้ไม่ได้ พิมพ์ QR ใหม่ในแท็บ "QR รายละเอียดของงานต่างๆ"' : 'ลบข้อมูลส่วนตัวของแขกแล้ว'
      setKind(null)
      router.refresh()
      onDone(text)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  let dialog: ReactNode = null
  if (kind) {
    const conf = {
      archive: {
        title: ev.archived ? 'เปิดงานกลับ' : 'เก็บงานนี้ถาวร', label: ev.archived ? 'เปิดงานกลับ' : 'เก็บถาวร', danger: false,
        body: ev.archived
          ? 'งานจะกลับมาแก้ไขได้ (สถานะหน้าแขกเหมือนก่อนเก็บ)'
          : 'งานจะหายจากรายการปกติ แก้ไขไม่ได้ และหน้าแขกจะปิด — ข้อมูลยังอยู่ครบ เปิดกลับได้ทุกเมื่อ',
        needReason: false,
      },
      rotate: {
        title: 'เปลี่ยนลิงก์หน้าแขก', label: 'เปลี่ยนลิงก์', danger: true,
        body: 'QR ที่พิมพ์ไว้แล้วและลิงก์หน้าแขกเดิมจะใช้ไม่ได้ทันที ต้องพิมพ์โปสเตอร์/ป้าย QR ใหม่ (ลิงก์ส่วนตัวของแขกแต่ละกลุ่มก็เปลี่ยนตาม)',
        needReason: true,
      },
      delete: {
        title: 'ลบงานนี้', label: 'ลบงานถาวร', danger: true,
        body: `ลบงาน "${couple}" พร้อมรายชื่อแขก กลุ่ม ผัง การเช็คอิน และซองที่ยกเลิกแล้ว — ย้อนกลับไม่ได้ (งานที่ยังมีซองที่ไม่ได้ยกเลิก ระบบจะไม่ให้ลบ)`,
        needReason: true,
      },
      purge: {
        title: 'ลบข้อมูลส่วนตัวของแขก', label: 'ลบข้อมูลส่วนตัว', danger: true,
        body: 'เบอร์โทร ชื่อ LINE หมายเหตุ ชื่อคนที่มาด้วย ข้อมูลแพ้อาหาร และข้อความตอบรับจะถูกลบ ชื่อแขกเปลี่ยนเป็น "แขก 1, 2, …" ลิงก์ส่วนตัวใช้ไม่ได้ และงานถูกปิด — ตัวเลขจำนวนคน/โต๊ะ/เช็คอินยังอยู่ ย้อนกลับไม่ได้ · บันทึกซอง: ชื่อผู้ให้ซอง หมายเหตุ และชื่อพยานจะถูกลบ (เลขซองและยอดเงินยังอยู่) — พิมพ์สรุปซองให้บ่าวสาวก่อนลบ · หลังลบแล้วจะยกเลิกซองไม่ได้ งานที่ยังมีซองจึงลบงานไม่ได้อีก (เก็บถาวรได้)',
        needReason: true,
      },
    }[kind]
    const canRun = (!conf.needReason || reasonOk) && (kind !== 'delete' || typedOk)
    dialog = (
      <DialogShell
        title={conf.title}
        subtitle={couple}
        icon={<ShieldAlert {...ICON_SM} />}
        tone={conf.danger ? 'err' : 'warn'}
        busy={busy}
        onClose={() => setKind(null)}
        footer={
          <>
            <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? ''} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-secondary" onClick={() => setKind(null)} disabled={busy}>ยกเลิก</button>
              <button type="button" className={conf.danger ? 'btn-danger' : 'btn-primary'} onClick={() => void run()} disabled={busy || !canRun}>
                {busy && <Loader2 {...ICON_SM} className="animate-spin" />}
                {conf.label}
              </button>
            </div>
          </>
        }
      >
        <p className="text-gray-800">{conf.body}</p>
        {kind === 'purge' && (
          <div className="panel space-y-2 p-3">
            <p className="text-sm text-gray-700">แนะนำ: ดาวน์โหลดรายชื่อเก็บไว้ก่อนลบ</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" className="btn-secondary" disabled={busy}
                onClick={() => setMsg({ tone: 'ok', text: `ดาวน์โหลดรายชื่อผู้มาร่วมงาน ${downloadAttendanceCsv(ev, store.parties, store.groups)} กลุ่มแล้ว` })}>
                <Download {...ICON_SM} />
                ผู้มาร่วมงาน (CSV)
              </button>
              <button type="button" className="btn-secondary" disabled={busy}
                onClick={() => setMsg({ tone: 'ok', text: `ดาวน์โหลดรายชื่อที่ไม่มา ${downloadNoShowCsv(ev, store.parties, store.groups)} กลุ่มแล้ว` })}>
                <Download {...ICON_SM} />
                ที่ไม่มา (CSV)
              </button>
            </div>
          </div>
        )}
        {conf.needReason && (
          <div>
            <label htmlFor="dz-reason" className="field-label">เหตุผล *</label>
            <textarea id="dz-reason" className="input min-h-[80px]" value={reason} maxLength={300} disabled={busy} onChange={e => setReason(e.target.value)} />
          </div>
        )}
        {kind === 'delete' && (
          <div>
            <label htmlFor="dz-typed" className="field-label">พิมพ์ชื่อบ่าวสาว &quot;{couple}&quot; เพื่อยืนยัน</label>
            <input id="dz-typed" className="input" value={typed} autoComplete="off" disabled={busy} onChange={e => setTyped(e.target.value)} />
          </div>
        )}
      </DialogShell>
    )
  }

  return (
    <section className="card space-y-3 border-red-200 p-4 sm:p-5" aria-labelledby="seat-danger-h">
      <h2 id="seat-danger-h" className="section-title">
        <ShieldAlert {...ICON_SM} />
        ส่วนผู้จัดการ
      </h2>
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" className="btn-secondary justify-start" onClick={() => open('archive')}>
          {ev.archived ? <ArchiveRestore {...ICON_SM} /> : <Archive {...ICON_SM} />}
          {ev.archived ? 'เปิดงานกลับจากที่เก็บถาวร' : 'เก็บงานนี้ถาวร'}
        </button>
        <button type="button" className="btn-secondary justify-start" onClick={() => open('rotate')} disabled={!!ev.purged_at}>
          <Link2 {...ICON_SM} />
          เปลี่ยนลิงก์หน้าแขก (QR เดิมใช้ไม่ได้)
        </button>
        <button type="button" className="btn-danger-soft justify-start" onClick={() => open('purge')} disabled={!after || !!ev.purged_at}>
          <UserX {...ICON_SM} />
          ลบข้อมูลส่วนตัวของแขก
        </button>
        <button type="button" className="btn-danger-soft justify-start" onClick={() => open('delete')}>
          <Trash2 {...ICON_SM} />
          ลบงานนี้
        </button>
      </div>
      <p className="text-xs text-gray-600">
        {ev.purged_at
          ? `ลบข้อมูลส่วนตัวแล้วเมื่อ ${formatThaiDate(ev.purged_at)}`
          : after
            ? `แนะนำให้ลบข้อมูลส่วนตัวภายใน ${store.settings?.default_retention_days ?? 90} วันหลังวันงาน`
            : 'ลบข้อมูลส่วนตัวได้หลังวันงานเท่านั้น'}
      </p>
      {dialog}
    </section>
  )
}
