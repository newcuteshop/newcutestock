'use client'
// ===== ร้านผังงานแต่ง: แท็บ "ซอง" (บันทึกซองช่วยงานของบ่าวสาว) =====
// รับซอง · ใส่ยอดตามเลข · รายการ & ยอด · นับเงินปิดยอด (ผู้จัดการ / เมื่อผู้จัดการเปิดให้พนักงานเห็นยอดทั้งหมด)
// - ใครเห็นอะไรตัดสินที่ฐานข้อมูล (seat_env_get.view): ผู้จัดการ = ทั้งหมด / พนักงาน = เฉพาะซองที่ตัวเองบันทึก + จำนวนซองรวม
// - เงินในซองเป็นของบ่าวสาว ไม่ใช่รายได้ร้าน — ไม่เชื่อมระบบขาย/ปิดยอด/บัญชีใดๆ
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react'
import MigrationNotice from '@/components/pos/MigrationNotice'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { formatThaiDateTime, formatThaiTime } from '@/lib/format'
import { FIX12_MISSING_MSG } from '@/lib/seating'
import { parseSeatEnvSettings, type SeatEnvView } from '@/lib/seatingEnvelopes'
import { seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { useEnvelopeBook } from './useEnvelopeBook'
import EnvelopeDesk from './EnvelopeDesk'
import AmountByNumber from './AmountByNumber'
import EnvelopeList from './EnvelopeList'
import CountPanel from './CountPanel'
import EnvPrintDialog from './EnvPrintDialog'

type Section = 'desk' | 'amounts' | 'list' | 'count'

const VIEW_TEXT: Record<SeatEnvView, string> = {
  manager: 'ผู้จัดการ · เห็นยอดทั้งหมด',
  all: 'เห็นยอดทั้งหมด (ผู้จัดการเปิดให้)',
  own: 'เห็นเฉพาะซองที่คุณบันทึก',
}

export default function EnvelopesTab({ active }: { active: boolean }): JSX.Element {
  const { event, setPollMs } = useSeatEvent()
  const book = useEnvelopeBook(event?.id ?? '', active)
  const [section, setSection] = useState<Section>('desk')
  const [printOpen, setPrintOpen] = useState(false)
  const [toast, setToast] = useToast()

  // รายชื่อแขกใช้ค้นหาผู้ให้ซอง → อัปเดตรายชื่อทุก 60 วินาทีตอนแท็บนี้แสดงอยู่
  useEffect(() => {
    if (active) setPollMs(60000)
  }, [active, setPollMs])

  // มุมมองเปลี่ยนเป็น "เห็นของตัวเอง" → ส่วนนับเงินหายไป กลับไปหน้ารับซอง
  useEffect(() => {
    if (book.view === 'own' && section === 'count') setSection('desk')
  }, [book.view, section])

  if (!event) return <div className="empty-state">กำลังโหลด...</div>
  if (book.status === 'missing') return <MigrationNotice title="บันทึกซอง" message={FIX12_MISSING_MSG} />

  const own = book.view === 'own'
  const sections: { key: Section; label: string }[] = [
    { key: 'desk', label: 'รับซอง' },
    { key: 'amounts', label: 'ใส่ยอดตามเลข' },
    { key: 'list', label: own ? 'ซองของฉัน' : 'รายการ & ยอด' },
    ...(own ? [] : [{ key: 'count' as const, label: 'นับเงินปิดยอด' }]),
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">บันทึกซองช่วยงาน</h2>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {book.status === 'ready' && <span className="chip bg-gray-100 text-gray-800">{VIEW_TEXT[book.view]}</span>}
          {book.syncError ? (
            <button type="button" className="alert-warn !py-1.5" onClick={() => void book.sync()}>
              <RefreshCw {...ICON_SM} />
              <span>{book.syncError}</span>
            </button>
          ) : book.lastSyncAt ? (
            <span className="text-gray-600">อัปเดต {formatThaiTime(new Date(book.lastSyncAt))}</span>
          ) : null}
        </div>
      </div>

      {(book.status === 'idle' || book.status === 'loading') && (
        <p className="flex items-center gap-2 text-gray-600" role="status"><Loader2 {...ICON_SM} className="animate-spin" />กำลังโหลดบันทึกซอง...</p>
      )}
      {book.status === 'error' && (
        <div className="space-y-2">
          <p role="alert" className="alert-err"><AlertTriangle {...ICON_SM} /><span>{book.error ?? 'โหลดบันทึกซองไม่สำเร็จ'}</span></p>
          <button type="button" className="btn-secondary" onClick={() => void book.reload()}>
            <RefreshCw {...ICON_SM} />
            โหลดใหม่
          </button>
        </div>
      )}

      {(event.archived || event.purged_at) && (
        <p role="alert" className="alert-warn">
          <AlertTriangle {...ICON_SM} />
          <span>{event.purged_at ? 'ลบข้อมูลส่วนตัวแล้ว — ชื่อผู้ให้ซองถูกลบ เหลือเลขซองและยอดเงิน' : 'งานนี้ถูกเก็บถาวรแล้ว — ดูได้อย่างเดียว'}</span>
        </p>
      )}

      {book.status === 'ready' && (
        <>
          <div role="group" aria-label="ส่วนของแท็บจัดการซอง" className="grid grid-cols-2 gap-1 rounded-xl border border-gray-200 bg-white p-1 sm:grid-cols-4">
            {sections.map(s => (
              <button
                key={s.key}
                type="button"
                className="chip-toggle lift-hover lift-seg min-h-[44px]"
                aria-pressed={section === s.key}
                onClick={() => setSection(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>

          {section === 'desk' && <EnvelopeDesk book={book} />}
          {section === 'amounts' && <AmountByNumber book={book} />}
          {section === 'list' && <EnvelopeList book={book} onPrint={() => setPrintOpen(true)} />}
          {section === 'count' && !own && (
            <CountPanel book={book} onPrint={() => setPrintOpen(true)} onDone={t => setToast({ ok: true, text: t })} />
          )}
        </>
      )}

      {book.status === 'ready' && book.view === 'manager' && <ManagerCard eventId={event.id} archived={event.archived} book={book} onToast={t => setToast(t)} />}

      {printOpen && !own && <EnvPrintDialog book={book} onClose={() => setPrintOpen(false)} />}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

function ManagerCard({
  eventId, archived, book, onToast,
}: {
  eventId: string
  archived: boolean
  book: ReturnType<typeof useEnvelopeBook>
  onToast(t: { ok: boolean; text: string }): void
}) {
  const sb = useMemo(() => createClient(), [])
  const [busy, setBusy] = useState(false)
  const on = book.settings.staff_see_all

  async function toggle() {
    if (busy || archived) return
    setBusy(true)
    try {
      const res = await seatRpc(sb, 'seat_env_save_settings', { p_event_id: eventId, p: { staff_see_all: !on } })
      if (!res.ok) {
        onToast({ ok: false, text: res.answered ? seatErrorText(res.error) : 'ไม่แน่ใจว่าบันทึกแล้วหรือยัง — ดูค่าที่แสดงหลังโหลดใหม่ แล้วกดอีกครั้งได้' })
        void book.reload()
        return
      }
      book.applySettings(parseSeatEnvSettings(res.data))
      onToast({ ok: true, text: !on ? 'เปิดให้พนักงานเห็นยอดซอง และเห็น/แก้งบในแท็บวางแผนงานของงานนี้แล้ว' : 'ปิดแล้ว — พนักงานเห็นเฉพาะซองที่ตัวเองบันทึก และไม่เห็นงบ' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card space-y-1 p-4" aria-label="ตั้งค่าการมองเห็นยอดซอง">
      <button
        type="button"
        aria-pressed={on}
        onClick={() => void toggle()}
        disabled={busy || archived}
        className="flex w-full min-h-[44px] items-center justify-between gap-3 text-left text-sm font-medium text-gray-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className="min-w-0 break-words">ให้พนักงานเห็นยอดเงินและซองของทุกคนในงานนี้</span>
        <span className="flex shrink-0 items-center gap-2">
          {busy && <Loader2 {...ICON_SM} className="animate-spin" />}
          <span className="text-xs text-gray-600">{on ? 'เปิด' : 'ปิด'}</span>
          <span aria-hidden="true" className={on ? 'switch switch-on' : 'switch'}>
            <span className="switch-knob" />
          </span>
        </span>
      </button>
      <p className="field-hint">ค่าเริ่มต้นปิด — พนักงานเห็นเฉพาะซองที่ตัวเองบันทึก และจำนวนซองรวม · ถ้าเปิด พนักงานจะเห็นและแก้งบ รายการจ่าย ราคาเวนเดอร์ และสลิปในแท็บวางแผนงานของงานนี้ด้วย</p>
      {book.settings.settings_at && (
        <p className="text-xs text-gray-600">ตั้งค่าล่าสุดโดย {book.settings.settings_by_name ?? '-'} เมื่อ {formatThaiDateTime(book.settings.settings_at)}</p>
      )}
    </section>
  )
}
