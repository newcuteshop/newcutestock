'use client'
// ===== แท็บวางแผนงาน › ลำดับงานวันจริง =====
// แถวเรียงตามเวลา (ไม่ระบุเวลาอยู่ท้าย) · เพิ่มด่วน (เวลา + กิจกรรม, Enter = เพิ่ม) · แตะแถว = แก้ไข · ลบ · พิมพ์ A4
// ว่าง: "เพิ่มตัวอย่างลำดับงาน" / "ดึงจากกำหนดการหน้าแขก" (เมื่อมีกำหนดการ) — ผ่าน wplan_import เมื่อกดเท่านั้น
import { useMemo, useRef, useState, type FormEvent } from 'react'
import clsx from 'clsx'
import {
  CalendarClock, ClipboardPaste, Clock, History, Loader2, MoreVertical, Phone, Plus, Printer, Sparkles, Trash2,
} from 'lucide-react'
import { ICON, ICON_SM, ICON_XS } from '@/components/theme/icons'
import { formatThaiDayLong } from '@/lib/format'
import { newUuid } from '@/lib/products'
import {
  PLAN_DEFAULT_TIMELINE, PLAN_LIMITS, PLAN_TEXT_MAX, planDefaultTimelineRows, planScheduleRows,
  type PlanImportTimelineRow, type PlanTimelineRow, type PlanTimetableProps,
} from '../contract'
import {
  PlanActionSheet, PlanConfirm, PlanPrintDialog, PlanSwitch, dialogErrorOf,
  type PlanAction, type PlanDialogError,
} from '../checklist/planBits'
import TimelineDialog from './TimelineDialog'
import TimetableDoc from './TimetableDoc'
import {
  planTelHref, quickAddError, quickAddInput, sortTimeline, timelineImportInput, timelineOvernight, timelineTimeText,
} from './timetableModel'

type Editor = { row: PlanTimelineRow | null }
type Source = 'examples' | 'schedule'

export default function TimetablePanel({
  event, data, locked, run, notify, openImport, openHistory,
}: PlanTimetableProps) {
  const [editor, setEditor] = useState<Editor | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [del, setDel] = useState<PlanTimelineRow | null>(null)
  const [delBusy, setDelBusy] = useState(false)
  const [delErr, setDelErr] = useState<PlanDialogError | null>(null)
  const [printOpen, setPrintOpen] = useState(false)
  const [printPhone, setPrintPhone] = useState(true)
  const [importing, setImporting] = useState<Source | null>(null)
  const importIds = useRef<Record<Source, string>>({ examples: newUuid(), schedule: newUuid() })
  // เพิ่มด่วน: client_id เดิมจนกว่าจะสำเร็จหรือแก้ข้อความ (กด Enter ซ้ำ/เน็ตหลุดแล้วกดใหม่ = ไม่เกิดแถวซ้ำ)
  const [qaTime, setQaTime] = useState('')
  const [qaText, setQaText] = useState('')
  const [qaBusy, setQaBusy] = useState(false)
  const [qaErr, setQaErr] = useState<string | null>(null)
  const qaId = useRef(newUuid())
  const qaInput = useRef<HTMLInputElement>(null)

  const eventId = data.event_id
  const rows = useMemo(() => sortTimeline(data.timeline), [data.timeline])
  const scheduleRows = useMemo(() => planScheduleRows(event.schedule), [event.schedule])
  const full = data.timeline.length >= PLAN_LIMITS.timeline

  const qaChange = (time: string, text: string) => {
    setQaTime(time)
    setQaText(text)
    setQaErr(null)
    qaId.current = newUuid()
  }

  async function quickAdd(e: FormEvent) {
    e.preventDefault()
    if (locked || qaBusy) return
    const bad = quickAddError(qaTime, qaText)
    if (bad) { setQaErr(bad); return }
    setQaBusy(true)
    setQaErr(null)
    try {
      const r = await run('wplan_save_timeline', { p_event_id: eventId, p: quickAddInput(qaId.current, qaTime, qaText) })
      if (!r.ok) {
        setQaErr(r.error)
        return
      }
      // ช่องไม่ถูกปิดระหว่างบันทึก (readOnly) → โฟกัส/คีย์บอร์ดมือถือค้างอยู่ พิมพ์แถวถัดไปได้ทันที
      setQaText('')
      qaId.current = newUuid()
      notify({ ok: true, text: r.data.already_saved ? 'แถวนี้บันทึกไว้แล้ว' : `เพิ่ม "${r.data.row.activity}" แล้ว` })
      qaInput.current?.focus()
    } finally {
      setQaBusy(false)
    }
  }

  async function importFrom(source: Source) {
    if (locked || importing) return
    const list: PlanImportTimelineRow[] = source === 'examples' ? planDefaultTimelineRows() : scheduleRows
    if (list.length === 0) return
    setImporting(source)
    try {
      const r = await run('wplan_import', { p_event_id: eventId, p: timelineImportInput(importIds.current[source], list) })
      if (!r.ok) {
        notify({ ok: false, text: r.error })
        return
      }
      importIds.current = { ...importIds.current, [source]: newUuid() }
      const dup = r.data.counts.duplicate
      notify({
        ok: true,
        text: r.data.created > 0
          ? `เพิ่มในลำดับงาน ${r.data.created} แถว${dup > 0 ? ` (มีอยู่แล้ว ${dup} แถว)` : ''}`
          : `มีครบแล้ว ไม่ได้เพิ่มแถวใหม่ (${dup} แถว)`,
      })
    } finally {
      setImporting(null)
    }
  }

  async function doDelete() {
    if (!del || delBusy) return
    setDelBusy(true)
    setDelErr(null)
    try {
      const r = await run('wplan_delete', { p_kind: 'timeline', p_id: del.id, p_updated_at: del.updated_at })
      if (!r.ok) {
        if (r.missing) { setDel(null); return }
        setDelErr(dialogErrorOf(r))
        return
      }
      notify({ ok: true, text: 'ลบแถวแล้ว' })
      setDel(null)
    } finally {
      setDelBusy(false)
    }
  }

  const askDelete = (row: PlanTimelineRow) => {
    setEditor(null)
    setDelErr(null)
    setDel(row)
  }

  const moreActions: PlanAction[] = [
    { key: 'add', label: 'เพิ่มแถว (ระบุครบทุกช่อง)', icon: <Plus {...ICON_SM} />, onClick: () => setEditor({ row: null }), disabled: locked || full },
    {
      key: 'examples',
      label: 'เพิ่มตัวอย่างลำดับงาน',
      hint: `${PLAN_DEFAULT_TIMELINE.length} แถวตัวอย่าง — ข้ามแถวที่มีอยู่แล้ว`,
      icon: <Sparkles {...ICON_SM} />,
      onClick: () => void importFrom('examples'),
      disabled: locked || !!importing,
    },
    ...(scheduleRows.length > 0
      ? [{
          key: 'schedule',
          label: 'ดึงจากกำหนดการหน้าแขก',
          hint: `${scheduleRows.length} แถวจากกำหนดการที่แขกเห็น — ข้ามแถวที่มีอยู่แล้ว`,
          icon: <CalendarClock {...ICON_SM} />,
          onClick: () => void importFrom('schedule'),
          disabled: locked || !!importing,
        }]
      : []),
    { key: 'import', label: 'นำเข้าจากชีต', icon: <ClipboardPaste {...ICON_SM} />, onClick: () => openImport('timeline'), disabled: locked },
    { key: 'print', label: 'พิมพ์ลำดับงาน (A4)', icon: <Printer {...ICON_SM} />, onClick: () => setPrintOpen(true) },
    { key: 'history', label: 'ประวัติการแก้ไขลำดับงาน', icon: <History {...ICON_SM} />, onClick: () => openHistory('timeline', null, 'ลำดับงานวันจริง') },
  ]

  return (
    <div className="space-y-4">
      <section className="card space-y-3 p-4" aria-label="ลำดับงานวันจริง">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="section-title">ลำดับงานวันจริง</h2>
            <p className="text-sm text-gray-700">
              {formatThaiDayLong(event.event_date)}
              {rows.length > 0 && <> · <span className="tabular-nums">{rows.length}</span> แถว</>}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" className="btn-secondary" onClick={() => setPrintOpen(true)} disabled={rows.length === 0}>
              <Printer {...ICON_SM} />
              <span className="hidden sm:inline">พิมพ์ลำดับงาน (A4)</span>
              <span className="sm:hidden">พิมพ์</span>
            </button>
            <button type="button" className="btn-icon" aria-label="เมนูลำดับงาน" onClick={() => setMoreOpen(true)}>
              <MoreVertical {...ICON} />
            </button>
          </div>
        </div>

        {!locked && (
          <form onSubmit={e => void quickAdd(e)} className="space-y-2" aria-label="เพิ่มลำดับงานด่วน">
            <div className="flex flex-wrap gap-2">
              <label className="sr-only" htmlFor="plan-tl-qa-time">เวลา</label>
              <input
                id="plan-tl-qa-time"
                type="time"
                className="input w-32 shrink-0"
                value={qaTime}
                onChange={e => qaChange(e.target.value, qaText)}
                readOnly={qaBusy}
                disabled={full}
              />
              <label className="sr-only" htmlFor="plan-tl-qa-text">กิจกรรม</label>
              <input
                id="plan-tl-qa-text"
                ref={qaInput}
                className="input min-w-0 flex-1"
                style={{ flexBasis: '10rem' }}
                value={qaText}
                maxLength={PLAN_TEXT_MAX.activity + 20}
                onChange={e => qaChange(qaTime, e.target.value)}
                placeholder="กิจกรรม เช่น พิธีรดน้ำสังข์"
                enterKeyHint="done"
                readOnly={qaBusy}
                disabled={full}
              />
              <button type="submit" className="btn-primary w-full sm:w-auto" disabled={qaBusy || full || !qaText.trim()}>
                {qaBusy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Plus {...ICON_SM} />}
                เพิ่ม
              </button>
            </div>
            {qaErr && <p role="alert" className="alert-err">{qaErr}</p>}
            {full && <p className="field-hint">งานหนึ่งมีลำดับงานได้ไม่เกิน {PLAN_LIMITS.timeline} แถว</p>}
          </form>
        )}
      </section>

      {rows.length === 0 ? (
        <section className="card empty-state" aria-label="ลำดับงานยังว่าง">
          <span className="icon-bubble" aria-hidden="true"><Clock {...ICON} /></span>
          <p className="empty-state-title">ยังไม่มีลำดับงานวันจริง</p>
          <p style={{ maxWidth: '28rem' }}>
            พิมพ์เวลาและกิจกรรมด้านบนแล้วกด &quot;เพิ่ม&quot; หรือเริ่มจากตัวอย่าง {PLAN_DEFAULT_TIMELINE.length} แถว
            {scheduleRows.length > 0 ? ' / ดึงจากกำหนดการที่ตั้งไว้ให้แขกเห็น' : ''} แล้วแก้ไขต่อได้
          </p>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <button type="button" className="btn-secondary" onClick={() => void importFrom('examples')} disabled={locked || !!importing}>
              {importing === 'examples' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Sparkles {...ICON_SM} />}
              เพิ่มตัวอย่างลำดับงาน
            </button>
            {scheduleRows.length > 0 && (
              <button type="button" className="btn-secondary" onClick={() => void importFrom('schedule')} disabled={locked || !!importing}>
                {importing === 'schedule' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <CalendarClock {...ICON_SM} />}
                ดึงจากกำหนดการหน้าแขก ({scheduleRows.length})
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={() => openImport('timeline')} disabled={locked}>
              <ClipboardPaste {...ICON_SM} />
              นำเข้าจากชีต
            </button>
          </div>
        </section>
      ) : (
        <ol className="card divide-y divide-gray-150 overflow-hidden p-0" aria-label="ลำดับงานตามเวลา">
          {rows.map(r => {
            const tel = planTelHref(r.phone)
            const noTime = !r.time_at && !r.time_end
            return (
              <li key={r.id} className="flex items-start gap-2 py-2 pl-3 pr-1 sm:gap-3 sm:pl-4">
                <div className={clsx('w-24 shrink-0 pt-2.5 text-sm font-semibold tabular-nums sm:w-28', noTime ? 'text-gray-500' : 'text-brand-800')}>
                  {timelineTimeText(r)}
                  {timelineOvernight(r) && <span className="block text-xs font-normal text-gray-500">(ข้ามคืน)</span>}
                </div>
                <div className="min-w-0 flex-1 py-2">
                  {locked ? (
                    <p className="break-words text-base font-medium text-gray-900 md:text-sm">{r.activity}</p>
                  ) : (
                    <button
                      type="button"
                      className="-my-2 block w-full break-words py-2 text-left text-base font-medium text-gray-900 hover:underline md:my-0 md:py-0 md:text-sm"
                      onClick={() => setEditor({ row: r })}
                    >
                      {r.activity}
                    </button>
                  )}
                  {(r.person || r.phone) && (
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-gray-700">
                      {r.person && <span className="break-words">{r.person}</span>}
                      {r.phone && (tel ? (
                        <a href={tel} className="link inline-flex min-h-[44px] items-center gap-1 tabular-nums lg:min-h-0">
                          <Phone {...ICON_XS} />
                          {r.phone}
                        </a>
                      ) : (
                        <span className="tabular-nums">{r.phone}</span>
                      ))}
                    </p>
                  )}
                  {r.note && <p className="mt-0.5 whitespace-pre-line break-words text-xs text-gray-600">{r.note}</p>}
                </div>
                {!locked && (
                  <button
                    type="button"
                    className="btn-icon btn-icon-plain btn-icon-danger shrink-0"
                    aria-label={`ลบ: ${r.activity}`}
                    onClick={() => askDelete(r)}
                  >
                    <Trash2 {...ICON_SM} />
                  </button>
                )}
              </li>
            )
          })}
        </ol>
      )}

      {moreOpen && <PlanActionSheet title="เมนูลำดับงานวันจริง" actions={moreActions} onClose={() => setMoreOpen(false)} />}
      {editor && (
        <TimelineDialog
          eventId={eventId}
          row={editor.row}
          locked={locked}
          run={run}
          notify={notify}
          onClose={() => setEditor(null)}
          onDelete={askDelete}
          onHistory={r => { setEditor(null); openHistory('timeline', r.id, r.activity) }}
        />
      )}
      {del && (
        <PlanConfirm
          title="ลบแถวนี้?"
          message={<><p className="font-medium">{timelineTimeText(del)} · {del.activity}</p><p className="mt-1 text-gray-600">ลบแล้วกู้คืนไม่ได้ (มีบันทึกในประวัติ)</p></>}
          confirmLabel="ลบแถว"
          busy={delBusy}
          error={delErr}
          onConfirm={() => void doDelete()}
          onClose={() => { if (!delBusy) setDel(null) }}
        />
      )}
      {printOpen && (
        <PlanPrintDialog
          title="พิมพ์ลำดับงานวันจริง"
          subtitle="A4 แนวตั้ง · เวลา กิจกรรม ผู้ดูแล โทร หมายเหตุ"
          docLabel="ลำดับงานวันจริง"
          onClose={() => setPrintOpen(false)}
          options={
            <PlanSwitch
              label="แสดงเบอร์โทร"
              on={printPhone}
              onToggle={() => setPrintPhone(v => !v)}
              note="ปิดไว้เมื่อจะติดประกาศให้คนทั่วไปเห็น"
            />
          }
          renderDoc={at => <TimetableDoc event={event} rows={data.timeline} showPhone={printPhone} printedAt={at} />}
        />
      )}
    </div>
  )
}
