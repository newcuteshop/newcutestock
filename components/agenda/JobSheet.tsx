'use client'
// แผ่นเพิ่ม/แก้งาน: มือถือ = แผ่นล่าง (ยกหนีคีย์บอร์ด ปุ่มบันทึกเห็นเสมอ) · คอม = หน้าต่างกลางจอ 2 คอลัมน์
// - ข้อความที่พิมพ์ไม่หาย: แตะนอกแผ่น/Esc ถามก่อน · บันทึกไม่สำเร็จ = แผ่นเปิดค้าง กดซ้ำได้ (รหัสคำขอเดิม ไม่เพิ่มซ้ำ)
// - ทำประจำ (บอสสั่งแทนสวิตช์ "ทั้งวัน" 24/12/2569): เลือกจากเมนู ได้วันทั้งชุดในครั้งเดียว · ไม่ใส่เวลาเริ่ม = ทั้งวัน
// - งานที่เป็นชุดหลายวัน ถาม "เฉพาะวันนี้ / ทุกวันในชุด" ตอนบันทึกและตอนลบ
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AlertTriangle, Check, ChevronsUpDown, Loader2, MapPin, Trash2, UserRound, X } from 'lucide-react'
import {
  AGENDA_COLORS, AGENDA_NOTE_MAX, AGENDA_PLACE_MAX, AGENDA_TITLE_MAX, minutesOf,
  type AgendaDraft, type AgendaJob, type AgendaResult,
} from '@/lib/agenda'
import { ICON, ICON_SM, ICON_XS } from '@/components/theme/icons'
import { shortDayLabel, weekdayDayLabel } from '@/components/rental/calendar/dates'
import DayPicker from './DayPicker'
import {
  REPEATS, colorVars, draftOf, formDays, formError, formOf, isDirty, repeatEnd, reqFor, saveDays, spanName, spansOf, wasOf,
  type JobForm, type RepeatKey, type ReqSlot,
} from './model'

const FOCUSABLE = 'button:not([disabled]):not([tabindex="-1"]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]'

function newReq(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // เบราว์เซอร์เก่า / เปิดผ่าน http ในวงแลน
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** ช่องเวลาของเครื่อง + ปุ่มล้าง (ช่องว่างของไอโฟนไม่มีข้อความ → วางป้าย none ทับให้เอง) */
function TimeField({ label, field, none, value, onChange }: { label: string; field: string; none: string; value: string; onChange(v: string): void }) {
  return (
    <div className="agd-timebox">
      <label>
        <span className="agd-label">{label}</span>
        <span className="agd-timein">
          <input type="time" data-field={field} className="agd-in" value={value} onChange={e => onChange(e.target.value.slice(0, 5))} />
          {value === '' && <span className="agd-time-none" aria-hidden="true">{none}</span>}
        </span>
      </label>
      {value !== '' && <button type="button" className="agd-clear" aria-label={`ล้างเวลา${label}`} onClick={() => onChange('')}><X {...ICON_SM} /></button>}
    </div>
  )
}

/** แถวเมนู: select ของเครื่องวางใสทับทั้งแถว → ไอโฟนเปิดเมนูแบบเดียวกับแอปเตือนความจำ */
function MenuRow({ label, value, shown, options, disabled, onChange }: {
  label: string; value: string; shown: string; options: readonly { value: string; text: string }[]; disabled: boolean; onChange(v: string): void
}) {
  return (
    <label className="agd-menu">
      <span>{label}</span>
      <b aria-hidden="true">{shown}<ChevronsUpDown {...ICON_SM} /></b>
      <select aria-label={label} value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>
        {options.map(o => <option key={o.value} value={o.value}>{o.text}</option>)}
      </select>
    </label>
  )
}

type Ask = 'close' | 'save' | 'delete'

export default function JobSheet({ job, day, color, today, taken, signinHref, onSave, onDelete, onClose }: {
  /** งานที่แก้ ; null = งานใหม่ของวัน day */
  job: AgendaJob | null
  day: string
  color: number
  today: string
  taken: ReadonlySet<string>
  signinHref: string
  /** สำเร็จ = ผู้เรียกปิดแผ่นเอง ; ไม่สำเร็จ = แผ่นเปิดค้างพร้อมเหตุผล */
  onSave(req: string, draft: AgendaDraft, days: string[]): Promise<AgendaResult>
  onDelete(job: AgendaJob, scope: 'one' | 'group'): Promise<AgendaResult>
  onClose(): void
}) {
  const [first] = useState<JobForm>(() => formOf(job, day, color))
  const [form, setForm] = useState<JobForm>(first)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null)
  const [error, setError] = useState<{ text: string; signin?: boolean } | null>(null)
  const reqRef = useRef<ReqSlot | null>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const askRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const alive = useRef(true)

  const dirty = isDirty(form, first, job === null)
  const inGroup = job !== null && job.group !== null && job.group_size > 1
  const days = useMemo(() => formDays(form), [form])
  const daysChanged = days.join() !== first.days.join()
  const start = form.days[0] ?? day
  const spans = useMemo(() => spansOf(start, form.repeat), [start, form.repeat])
  const repeatName = (key: RepeatKey) => (key === 'none' && inGroup ? `ชุดเดิม ${job.group_size} วัน` : REPEATS[key].name)
  const overnight = form.start !== '' && form.end !== '' && (minutesOf(form.end) ?? 0) < (minutesOf(form.start) ?? 0)

  function set(patch: Partial<JobForm>) {
    setForm(f => ({ ...f, ...patch }))
    setError(null)
  }

  function setRepeat(repeat: RepeatKey) {
    const can = spansOf(start, repeat)
    const usual = REPEATS[repeat].span
    set({ repeat, span: can.includes(usual) ? usual : can[can.length - 1] ?? usual })
  }

  // เปิด: งานใหม่ = เคอร์เซอร์อยู่ที่ชื่องานพร้อมพิมพ์ (โฟกัสในจังหวะแตะ คีย์บอร์ดไอโฟนจึงขึ้น) ; ปิด: โฟกัสกลับที่เดิม
  useLayoutEffect(() => {
    alive.current = true
    const back = document.activeElement
    const html = document.documentElement
    const overflow = html.style.overflow
    html.style.overflow = 'hidden'
    if (job === null) titleRef.current?.focus({ preventScroll: true })
    else sheetRef.current?.focus({ preventScroll: true })
    return () => {
      alive.current = false
      html.style.overflow = overflow
      if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // กล่องถามเปิด → โฟกัสปุ่มแรก ; ปิด → กลับมาที่แผ่น
  const asked = useRef(false)
  useEffect(() => {
    if (ask) askRef.current?.querySelector<HTMLElement>('button')?.focus()
    else if (asked.current) sheetRef.current?.focus({ preventScroll: true })
    asked.current = ask !== null
  }, [ask])

  // คีย์บอร์ดมือถือขึ้น: หดแผ่นให้อยู่เหนือคีย์บอร์ดพอดี (iPhone ไม่หดหน้าเว็บให้เอง)
  useEffect(() => {
    const vv = window.visualViewport
    const el = layerRef.current
    if (!vv || !el) return
    let open = false
    function fit() {
      if (!vv || !el) return
      const kb = vv.scale < 1.05 && document.documentElement.clientHeight - vv.height > 120
      el.style.top = kb ? `${vv.offsetTop}px` : ''
      el.style.height = kb ? `${vv.height}px` : ''
      el.toggleAttribute('data-kb', kb)
      if (kb && !open) document.activeElement?.scrollIntoView({ block: 'nearest' })
      open = kb
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => {
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
    }
  }, [])

  // ปิดแท็บ/โหลดใหม่ทั้งที่ยังไม่บันทึก → เบราว์เซอร์ถามก่อน
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // ปุ่มย้อนกลับ / ปัดขอบจอ ทั้งที่ยังไม่บันทึก → ถามก่อน (พิมพ์แล้วดันประวัติไว้หนึ่งขั้น ปิดแผ่นแล้วถอนออก)
  const held = useRef(false)
  const now = useRef({ dirty, busy, onClose })
  now.current = { dirty, busy, onClose }
  useEffect(() => {
    if (!dirty || held.current) return
    held.current = true
    window.history.pushState({ agdSheet: 1 }, '', window.location.href)
  }, [dirty])
  useEffect(() => {
    function onPop() {
      if (!held.current) return
      if (!now.current.dirty && !now.current.busy) {
        held.current = false
        now.current.onClose()
        return
      }
      window.history.pushState({ agdSheet: 1 }, '', window.location.href)
      if (!now.current.busy) setAsk('close')
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      if (held.current && (window.history.state as { agdSheet?: number } | null)?.agdSheet) window.history.back()
      held.current = false
    }
  }, [])

  // ช่องรายละเอียดสูงตามข้อความ
  useLayoutEffect(() => {
    const el = noteRef.current
    if (!el) return
    const box = el.closest('.agd-sheet-body')
    const top = box?.scrollTop ?? 0
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
    if (box) box.scrollTop = top
  }, [form.note])

  function requestClose() {
    if (busy) return
    if (dirty) setAsk('close')
    else onClose()
  }

  async function submit(scope?: 'one' | 'group') {
    if (busy) return
    // คอม: พิมพ์เวลาแค่ครึ่งเดียว (มีแต่ชั่วโมง) เบราว์เซอร์คืนค่าว่าง — ห้ามเงียบแล้วบันทึกเป็นทั้งวัน
    const half = Array.from(sheetRef.current?.querySelectorAll<HTMLInputElement>('input[type="time"]') ?? []).find(x => x.validity.badInput)
    if (half) {
      setAsk(null)
      setError({ text: 'ใส่เวลาให้ครบทั้งชั่วโมงและนาที' })
      half.focus()
      return
    }
    const bad = formError(form)
    if (bad) {
      setAsk(null)
      setError({ text: bad.text })
      sheetRef.current?.querySelector<HTMLElement>(`[data-field="${bad.field}"]`)?.focus()
      return
    }
    if (job && !isDirty(form, first, false)) { onClose(); return }
    // เปลี่ยนวันแล้ว = แก้ได้เฉพาะวันนี้ (ทุกวันในชุดไม่เปลี่ยนวันที่) → ไม่ต้องถาม
    if (inGroup && !daysChanged && !scope) { setAsk('save'); return }
    const draft: AgendaDraft = { ...draftOf(form, job?.id, scope), ...(job ? { was: wasOf(first) } : {}) }
    const list = saveDays(job?.day ?? null, days, inGroup && form.repeat !== 'none')
    const slot = reqFor(reqRef.current, draft, list, newReq)
    reqRef.current = slot
    setAsk(null)
    setError(null)
    setBusy('save')
    const r = await onSave(slot.req, draft, list)
    if (!alive.current) return
    setBusy(null)
    if (!r.ok) setError({ text: r.message, signin: r.signin })
  }

  async function del(scope: 'one' | 'group') {
    if (!job || busy) return
    setAsk(null)
    setError(null)
    setBusy('delete')
    const r = await onDelete(job, scope)
    if (!alive.current) return
    setBusy(null)
    if (!r.ok) setError({ text: r.message, signin: r.signin })
  }

  function onKey(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (ask) setAsk(null)
      else requestClose()
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      if (!ask) void submit()
    } else if (e.key === 'Tab') {
      const box = ask ? askRef.current : sheetRef.current
      const list = Array.from(box?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(x => x.offsetParent !== null)
      if (list.length === 0) return
      const at = list.indexOf(document.activeElement as HTMLElement)
      const go = e.shiftKey ? (at <= 0 ? list[list.length - 1] : null) : (at === -1 || at === list.length - 1 ? list[0] : null)
      if (go) { e.preventDefault(); go.focus() }
    }
  }

  const n = days.length
  const saveText = n > 1 ? `บันทึก ${n} วัน` : 'บันทึก'

  return (
    <div className="agd-modal" onKeyDown={onKey}>
      <div className="agd-scrim" />
      <div ref={layerRef} className="agd-layer" onClick={e => { if (e.target === e.currentTarget) requestClose() }}>
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label={job ? `แก้ไขงาน${job.by ? ` ลงโดย ${job.by}` : ''}` : 'เพิ่มงาน'}
          aria-hidden={ask !== null || undefined}
          tabIndex={-1}
          className="agd-sheet"
          style={colorVars(form.color)}
        >
          <div className="agd-sheet-head">
            <div>
              <h2>{job ? 'แก้ไขงาน' : 'เพิ่มงาน'}</h2>
              {job?.by && <p className="agd-by"><UserRound {...ICON_XS} /><span>ลงโดย {job.by}</span></p>}
            </div>
            <button type="button" className="agd-round" aria-label="ปิด" onClick={requestClose} disabled={busy !== null}><X {...ICON} /></button>
          </div>

          <div className="agd-sheet-body">
            <div className="agd-sec">
              <label className="agd-field">
                <span className="agd-label">ชื่องาน</span>
                <input
                  ref={titleRef}
                  data-field="title"
                  className="agd-in agd-in-title"
                  value={form.title}
                  maxLength={AGENDA_TITLE_MAX}
                  placeholder="เช่น ประชุมทีม"
                  autoComplete="off"
                  enterKeyHint="next"
                  readOnly={busy !== null}
                  onChange={e => set({ title: e.target.value })}
                  onKeyDown={e => {
                    // Enter = ไปช่องรายละเอียด (คีย์บอร์ดมือถือไม่หุบ)
                    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return
                    e.preventDefault()
                    noteRef.current?.focus()
                  }}
                />
              </label>
              <label className="agd-field">
                <span className="agd-label">รายละเอียด</span>
                <textarea
                  ref={noteRef}
                  data-field="note"
                  className="agd-in"
                  rows={2}
                  value={form.note}
                  maxLength={AGENDA_NOTE_MAX}
                  placeholder="พิมพ์รายละเอียดงาน สิ่งที่ต้องเตรียม เบอร์ติดต่อ"
                  readOnly={busy !== null}
                  onChange={e => set({ note: e.target.value })}
                />
              </label>
              <div className="agd-field">
                <div className="agd-menus">
                  <MenuRow
                    label="ทำประจำ"
                    value={form.repeat}
                    shown={repeatName(form.repeat)}
                    options={(Object.keys(REPEATS) as RepeatKey[]).map(key => ({ value: key, text: repeatName(key) }))}
                    disabled={busy !== null}
                    onChange={v => setRepeat(v as RepeatKey)}
                  />
                  {form.repeat !== 'none' && (
                    <MenuRow
                      label="ทำซ้ำนาน"
                      value={String(form.span)}
                      shown={spanName(form.span)}
                      options={spans.map(m => { const end = repeatEnd(start, m); return { value: String(m), text: `${spanName(m)} (ถึง ${shortDayLabel(end)} ${Number(end.slice(0, 4)) + 543})` } })}
                      disabled={busy !== null}
                      onChange={v => set({ span: Number(v) })}
                    />
                  )}
                </div>
                <div className="agd-times">
                  <TimeField label="เริ่ม" field="start" none="ทั้งวัน" value={form.start} onChange={v => set({ start: v })} />
                  <TimeField label="ถึง" field="end" none="ไม่ระบุ" value={form.end} onChange={v => set({ end: v })} />
                </div>
                {overnight && <p className="agd-hint">ถึงเวลา {form.end} ของวันถัดไป</p>}
              </div>
            </div>

            <div className="agd-sec agd-sec-days">
              <DayPicker days={form.days} repeat={form.repeat === 'none' ? null : days} today={today} editDay={job?.day ?? null} taken={taken} onDays={picked => set({ days: picked })} />
              {inGroup && daysChanged && <p className="agd-hint">เปลี่ยนวันที่แล้ว จะบันทึกเฉพาะงานที่เปิดอยู่ ไม่กระทบวันอื่นในชุด</p>}
            </div>

            <div className="agd-sec">
              <div className="agd-field">
                <span className="agd-label" id="agd-color-label">สี</span>
                <div role="radiogroup" aria-labelledby="agd-color-label" className="agd-colors">
                  {AGENDA_COLORS.map((c, i) => (
                    <button key={c.name} type="button" role="radio" aria-checked={form.color === i} aria-label={c.name} title={c.name} style={colorVars(i)} onClick={() => set({ color: i })}>
                      <span>{form.color === i && <Check {...ICON_SM} strokeWidth={3} />}</span>
                    </button>
                  ))}
                </div>
              </div>
              <label className="agd-field">
                <span className="agd-label">สถานที่</span>
                <span className="agd-withicon">
                  <MapPin {...ICON_SM} />
                  <input
                    data-field="place"
                    className="agd-in"
                    value={form.place}
                    maxLength={AGENDA_PLACE_MAX}
                    placeholder="ไม่ใส่ก็ได้"
                    autoComplete="off"
                    enterKeyHint="done"
                    readOnly={busy !== null}
                    onChange={e => set({ place: e.target.value })}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.nativeEvent.isComposing) e.currentTarget.blur() }}
                  />
                </span>
              </label>
            </div>
          </div>

          <div className="agd-sheet-foot">
            {error && (
              <div role="alert" className="agd-err">
                <AlertTriangle {...ICON_SM} />
                <p>
                  {error.text}
                  {error.signin && <> — <a href={signinHref} target="_blank" rel="noopener">เข้าสู่ระบบในแท็บใหม่</a>{signinHref.startsWith('/day') ? ' กด "จำเครื่องนี้ไว้"' : ''} แล้วกลับมากดบันทึกอีกครั้ง ข้อความยังอยู่</>}
                </p>
              </div>
            )}
            <div className="agd-foot-row">
              {job && (
                <button type="button" className="agd-btn agd-btn-del" onClick={() => setAsk('delete')} disabled={busy !== null}>
                  {busy === 'delete' ? <Loader2 {...ICON} className="animate-spin" /> : <Trash2 {...ICON} />}ลบ
                </button>
              )}
              <button type="button" className="agd-btn agd-btn-main" onClick={() => void submit()} disabled={busy !== null}>
                {busy === 'save' ? <Loader2 {...ICON} className="animate-spin" /> : <Check {...ICON} />}
                {busy === 'save' ? 'กำลังบันทึก' : saveText}
              </button>
            </div>
          </div>
        </div>

        {ask && (
          <div className="agd-ask-layer" onClick={e => { if (e.target === e.currentTarget) setAsk(null) }}>
            <div ref={askRef} role="alertdialog" aria-modal="true" aria-labelledby="agd-ask-title" className="agd-ask">
              <h3 id="agd-ask-title">
                {ask === 'close' ? 'ยังไม่ได้บันทึก' : ask === 'save' ? 'บันทึกการแก้ไขกับวันไหน' : inGroup ? 'ลบงานนี้วันไหน' : 'ลบงานนี้?'}
              </h3>
              {ask === 'close' && (
                <>
                  <button type="button" className="agd-btn agd-btn-main" onClick={() => setAsk(null)}>กลับไปพิมพ์ต่อ</button>
                  <button type="button" className="agd-btn agd-btn-del" onClick={onClose}>ทิ้งที่พิมพ์ไว้</button>
                </>
              )}
              {ask !== 'close' && job && (
                <>
                  <p>{job.title} · {weekdayDayLabel(job.day)}{job.by && ` · ลงโดย ${job.by}`}</p>
                  {ask === 'save' && (
                    <>
                      <button type="button" className="agd-btn agd-btn-main" onClick={() => void submit('one')}>{`เฉพาะ ${weekdayDayLabel(job.day)}`}</button>
                      <button type="button" className="agd-btn" onClick={() => void submit('group')}>ทุกวันในชุด ({job.group_size} วัน)</button>
                    </>
                  )}
                  {ask === 'delete' && (
                    <>
                      <button type="button" className="agd-btn agd-btn-del" onClick={() => void del('one')}>{inGroup ? `เฉพาะ ${weekdayDayLabel(job.day)}` : 'ลบงาน'}</button>
                      {inGroup && <button type="button" className="agd-btn agd-btn-del" onClick={() => void del('group')}>ทุกวันในชุด ({job.group_size} วัน)</button>}
                    </>
                  )}
                  <button type="button" className="agd-btn" onClick={() => setAsk(null)}>{ask === 'save' ? 'กลับไปแก้ต่อ' : 'ไม่ลบ'}</button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
