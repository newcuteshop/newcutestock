'use client'
// ===== หน้าจอตารางงานของฉัน (ใช้ทั้ง /agenda ในระบบ และ /day ที่ widget ไอโฟนเปิด) =====
// มือถือ: ปฏิทินเดือน (จุดสี) + รายการของวันที่เลือก + ปุ่ม "เพิ่มงาน" ลอยใกล้นิ้วโป้ง · คอม: ปฏิทินใหญ่ซ้าย + รายการของวันขวา
// ?d=วันที่ เปิดวันนั้น · ?add=1 เปิดแผ่นเพิ่มงานทันที (ครั้งเดียว) · หน้าตาแก้วใสอยู่ใน agenda.css (คลาสขึ้นต้น agd-)
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ChevronLeft, ChevronRight, ExternalLink, LogIn, Plus, RefreshCw, Search, X } from 'lucide-react'
import type { AgendaDraft, AgendaJob, AgendaResult } from '@/lib/agenda'
import { AGENDA_MISSING_MSG, runAgenda, type AgendaMode } from '@/lib/agendaClient'
import { formatThaiDayLong } from '@/lib/format'
import { addMonths } from '@/components/rental/calendar/dates'
import { ICON, ICON_SM } from '@/components/theme/icons'
import MigrationNotice from '@/components/pos/MigrationNotice'
import AgendaMark from './AgendaMark'
import DayList, { JobRow } from './DayList'
import JobSheet from './JobSheet'
import MonthGrid from './MonthGrid'
import OwnerSwitch from './OwnerSwitch'
import WedJobSheet from './WedJobSheet'
import { dayTitle, fullDayLabel, groupByDay, monthTitle } from './model'
import { useAgenda } from './useAgenda'
import './agenda.css'

type Toast = { id: number; text: string; err?: boolean; undo?: string[] }
const NO_DAYS: ReadonlySet<string> = new Set()

function SearchPane({ mode, today, onPick, onClose }: { mode: AgendaMode; today: string; onPick(day: string): void; onClose(): void }) {
  const [q, setQ] = useState('')
  const [again, setAgain] = useState(0)
  const [res, setRes] = useState<{ q: string; r: AgendaResult } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const text = q.trim()

  useEffect(() => { inputRef.current?.focus() }, [])
  useEffect(() => {
    if (text.length < 2) { setRes(null); return }
    let live = true // พิมพ์ต่อแล้ว คำตอบของคำเก่าไม่เอา
    const t = window.setTimeout(async () => {
      const r = await runAgenda(mode, { op: 'search', q: text })
      if (live) setRes({ q: text, r })
    }, 350)
    return () => { live = false; window.clearTimeout(t) }
  }, [mode, text, again])

  const jobs = res?.r.ok ? res.r.jobs : []
  const groups = groupByDay(jobs)
  const firstPast = groups.findIndex(g => g.day < today)
  return (
    <section className="agd-pane agd-day" aria-label="ค้นหางาน">
      <div className="agd-search">
        <Search {...ICON} />
        <input
          ref={inputRef}
          type="search"
          className="agd-in"
          value={q}
          placeholder="ค้นชื่องาน รายละเอียด สถานที่"
          aria-label="ค้นหางาน"
          autoComplete="off"
          enterKeyHint="search"
          onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); onClose() } else if (e.key === 'Enter') e.currentTarget.blur() }}
        />
        <button type="button" className="agd-round" aria-label="ปิดการค้นหา" onClick={onClose}><X {...ICON} /></button>
      </div>
      <div className="agd-scroll">
        <p className="agd-hint" role="status">
          {text.length < 2 ? 'พิมพ์อย่างน้อย 2 ตัวอักษร'
            : !res ? 'กำลังค้นหา...'
              : !res.r.ok ? ''
                : jobs.length === 0 ? `ไม่พบงานที่มีคำว่า "${res.q}"`
                  : jobs.length >= 100 ? 'พบมากกว่า 100 งาน แสดง 100 งานที่ใกล้วันนี้ที่สุด' : `พบ ${jobs.length} งาน`}
        </p>
        {res && !res.r.ok && (
          <div role="alert" className="agd-err">
            <p>{res.r.missing ? AGENDA_MISSING_MSG : res.r.message}</p>
            <button type="button" className="agd-key" onClick={() => { setRes(null); setAgain(n => n + 1) }}>ลองใหม่</button>
          </div>
        )}
        {groups.map((g, i) => (
          <div key={g.day} className="agd-found">
            {i === firstPast && <p className="agd-past">ผ่านไปแล้ว</p>}
            <h3>{formatThaiDayLong(g.day)}{g.day === today && <span className="agd-today">วันนี้</span>}</h3>
            <ul className="agd-jobs">{g.jobs.map(j => <JobRow key={j.id} job={j} onOpen={() => onPick(j.day)} />)}</ul>
          </div>
        ))}
      </div>
    </section>
  )
}

export default function AgendaApp({ mode, today: today0, initialDay, initialAdd, range, initial, banner }: {
  mode: AgendaMode
  today: string
  initialDay: string
  initialAdd: boolean
  range: { from: string; to: string }
  initial: AgendaResult
  banner?: ReactNode
}) {
  const [sheet, setSheet] = useState<{ job: AgendaJob | null; day: string } | null>(null)
  const ag = useAgenda({ mode, today: today0, initialDay, range, initial, sheetOpen: sheet !== null && !sheet.job?.wed })
  const { today, day, month, problem, jobsOf, goDay, goMonth } = ag
  const [searching, setSearching] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  // แถบ "จำเครื่องนี้" มากับหน้าแรกเท่านั้น (ตัด ?remember ออกจาก URL แล้วต้องไม่หาย)
  const [topBanner, setTopBanner] = useState(banner)
  const lastColor = useRef(0)
  const searchBtn = useRef<HTMLButtonElement>(null)
  const blocked = problem !== null && (problem.signin === true || problem.missing === true)
  const jobs = jobsOf(day)
  const title = monthTitle(month)

  // widget กด "เพิ่มงาน" → เปิดแผ่นพิมพ์ทันที ครั้งเดียว
  useEffect(() => {
    // ดูจากที่อยู่จริงด้วย: กดย้อนกลับมา Next ส่งค่าเดิม (initialAdd/banner) มาอีก ทั้งที่ใช้ไปแล้ว
    const q = new URLSearchParams(window.location.search)
    if (initialAdd && !blocked && q.has('add')) setSheet({ job: null, day: initialDay })
    if (!q.has('remember')) setTopBanner(undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // URL ตามวันที่เลือก (วันนี้ = ไม่ต้องมี ?d — เปิดแท็บเดิมวันพรุ่งนี้ได้วันใหม่) + ตัด ?add ?remember ที่ใช้แล้ว
  useEffect(() => {
    const home = window.location.pathname
    let t = 0
    const tidy = () => {
      if (window.location.pathname !== home) return // ย้อนกลับไปหน้าอื่นแล้ว
      const url = new URL(window.location.href)
      url.searchParams.delete('add')
      url.searchParams.delete('remember')
      url.searchParams.delete('via') // DayDoor ใช้ดูว่าคุกกี้ติดมาไหม
      url.hash = '' // กุญแจที่ widget แนบมา (#k=…) — เครื่องนี้เข้าได้อยู่แล้ว ไม่ให้ค้างในที่อยู่
      if (day === today) url.searchParams.delete('d')
      else url.searchParams.set('d', day)
      if (url.href !== window.location.href) window.history.replaceState((window.history.state as { agdSheet?: number } | null)?.agdSheet ? { agdSheet: 1 } : null, '', url.pathname + url.search) // Next เติมค่าของมันเอง คงไว้แต่ธงของ JobSheet
    }
    const soon = () => { window.clearTimeout(t); t = window.setTimeout(tidy, 0) }
    soon()
    window.addEventListener('popstate', soon) // แผ่นงานถอนประวัติที่ดันไว้ (JobSheet) → ที่อยู่กลับเป็นวันเดิม
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('popstate', soon)
    }
  }, [day, today])

  // เปิดแผ่นงานอยู่ = ข้อความรอไว้ก่อน (ไม่บังปุ่มในแผ่น) ปิดแผ่นแล้วค่อยโชว์และนับเวลา
  useEffect(() => {
    if (!toast || sheet) return
    const t = window.setTimeout(() => setToast(null), toast.undo || toast.err ? 10_000 : 5_000)
    return () => window.clearTimeout(t)
  }, [toast, sheet])

  const say = useCallback((text: string, o: { err?: boolean; undo?: string[] } = {}) => {
    setToast(t => ({ id: (t?.id ?? 0) + 1, text, ...o }))
  }, [])

  // แผ่นงาน b.oncloud เปิดค้างไว้: ที่ร้านแก้ = เปลี่ยนตาม ; เลื่อน/ยกเลิก = ปิดแผ่นแล้วบอก
  const wedJob = sheet?.job?.wed ? ag.live(sheet.job) : undefined
  useEffect(() => {
    if (wedJob === undefined || (wedJob && !blocked)) return
    setSheet(null)
    if (!blocked) say('งานนี้ไม่อยู่ในตารางแล้ว ร้าน b.oncloud เลื่อน ยกเลิก หรือย้ายวัน')
  }, [wedJob, blocked, say])

  // flushSync = ช่องชื่องานได้โฟกัสในจังหวะที่แตะ (ไอโฟนถึงยอมเปิดคีย์บอร์ดให้)
  const openAdd = useCallback((d: string) => flushSync(() => setSheet({ job: null, day: d })), [])
  const openJob = useCallback((job: AgendaJob) => setSheet({ job, day: job.day }), [])

  async function onTick(job: AgendaJob, done: boolean) {
    const fail = await ag.tick(job.id, done)
    if (fail) say(`บันทึกสถานะ "${job.title}" ไม่สำเร็จ — ${fail.message}`, { err: true })
  }

  async function onSave(req: string, draft: AgendaDraft, days: string[]): Promise<AgendaResult> {
    const r = await ag.save(req, draft, days)
    if (!r.ok) return r
    if (!draft.id) lastColor.current = draft.color // งานใหม่ครั้งถัดไปเริ่มที่สีล่าสุดที่ใช้
    setSheet(null)
    if (!days.includes(day)) goDay(days[0])
    if (r.left) say(`บันทึกได้ ${days.length - r.left} จาก ${days.length} วัน เน็ตสะดุด — เปิดงานนี้แล้วเลือกทำประจำแบบเดิมอีกครั้ง จะเพิ่มวันที่เหลือให้`, { err: true })
    else say(draft.id ? 'บันทึกแล้ว' : days.length > 1 ? `เพิ่มงาน ${days.length} วันแล้ว` : 'เพิ่มงานแล้ว')
    return r
  }

  async function onDelete(job: AgendaJob, scope: 'one' | 'group'): Promise<AgendaResult> {
    const r = await ag.remove(job.id, scope)
    if (!r.ok) return r
    setSheet(null)
    say(r.ids.length > 1 ? `ลบ "${job.title}" ${r.ids.length} วันแล้ว` : `ลบ "${job.title}" แล้ว`, { undo: r.ids })
    return r
  }

  async function onUndo(ids: string[]) {
    say('กำลังกู้คืน...')
    const r = await ag.restore(ids)
    if (r.ok) say('กู้คืนแล้ว')
    else say(`กู้คืนไม่สำเร็จ — ${r.message}`, { err: true, undo: ids })
  }

  function closeSearch() {
    flushSync(() => setSearching(false)) // มือถือ: ปุ่มค้นหากลับมาโชว์ก่อน แล้วค่อยโฟกัส
    searchBtn.current?.focus({ preventScroll: true })
  }

  const signinHref = mode === 'device' ? `/day?d=${day}` : `/login?next=${encodeURIComponent(`/agenda?d=${day}`)}`

  return (
    <div data-shop="agenda" className={mode === 'device' ? 'agd-root agd-device' : 'agd-root'}>
      <div className="agd-bg" aria-hidden="true"><i /><i /><i /></div>

      {mode === 'device' ? (
        <header className="agd-pane agd-top">
          <AgendaMark size="sm" />
          <h1>ตารางงาน</h1>
          <a href={`/agenda?d=${day}`}>เปิดระบบเต็ม<ExternalLink {...ICON_SM} /></a>
        </header>
      ) : <h1 className="sr-only">ตารางงานของฉัน</h1>}

      {topBanner && <div className="agd-banner">{topBanner}</div>}

      {problem?.missing ? (
        <MigrationNotice message={AGENDA_MISSING_MSG} />
      ) : problem?.signin ? (
        <div role="alert" className="agd-pane agd-box">
          <h2>ต้องเข้าสู่ระบบอีกครั้ง</h2>
          <p>{problem.message}</p>
          <a className="agd-btn agd-btn-main" href={signinHref}><LogIn {...ICON} />เข้าสู่ระบบ</a>
        </div>
      ) : (
        <>
          {problem && (
            <div role="alert" className="agd-err agd-err-top">
              <p>โหลดตารางงานไม่สำเร็จ — {problem.message}</p>
              <button type="button" className="agd-key" onClick={() => void ag.refresh()}><RefreshCw {...ICON_SM} />ลองใหม่</button>
            </div>
          )}
          <div className="agd-body" data-search={searching || undefined}>
            <section className="agd-pane agd-cal" aria-label="ปฏิทินเดือน" aria-busy={ag.loading}>
              <div className="agd-head">
                <h2 aria-live="polite">{title.name} <span>{title.year}</span></h2>
                <div className="agd-nav">
                  <button type="button" className="agd-round" aria-label="เดือนก่อน" onClick={() => goMonth(addMonths(month, -1))}><ChevronLeft {...ICON} /></button>
                  <button type="button" className="agd-key" onClick={() => goDay(today)}>วันนี้</button>
                  <button type="button" className="agd-round" aria-label="เดือนถัดไป" onClick={() => goMonth(addMonths(month, 1))}><ChevronRight {...ICON} /></button>
                  <button ref={searchBtn} type="button" className="agd-round" aria-label="ค้นหางาน" aria-expanded={searching} onClick={() => flushSync(() => setSearching(true))}><Search {...ICON} /></button>
                </div>
              </div>
              <MonthGrid month={month} today={today} day={day} jobsOf={jobsOf} onDay={goDay} onMonth={s => goMonth(addMonths(month, s))} onAdd={openAdd} />
            </section>

            {searching ? (
              <SearchPane mode={mode} today={today} onPick={d => { goDay(d); closeSearch() }} onClose={closeSearch} />
            ) : (
              <section className="agd-pane agd-day" aria-label="งานของวันที่เลือก">
                <div className="agd-day-head">
                  <h2>
                    {dayTitle(day)}
                    <span>
                      {day === today && <b className="agd-today">วันนี้</b>}
                      {jobs && jobs.length > 0 && `${jobs.length} งาน${jobs.some(j => j.done) ? ` เสร็จแล้ว ${jobs.filter(j => j.done).length}` : ''}`}
                    </span>
                  </h2>
                  <button type="button" className="agd-btn agd-btn-main agd-add-lg" onClick={() => openAdd(day)}><Plus {...ICON} />เพิ่มงาน</button>
                </div>
                <div className="agd-scroll">
                  <DayList jobs={jobs} failed={problem !== null && !ag.loading} onOpen={openJob} onTick={onTick} onAdd={() => openAdd(day)} />
                </div>
              </section>
            )}
          </div>
          {!searching && <button type="button" className="agd-fab" onClick={() => openAdd(day)}><Plus {...ICON} size={24} strokeWidth={2.5} />เพิ่มงาน</button>}
        </>
      )}

      <p className="sr-only" role="status">{!blocked && `${fullDayLabel(day)} ${jobs ? (jobs.length ? `มี ${jobs.length} งาน` : 'ไม่มีงาน') : ''}`}</p>

      <div className="agd-toasts" aria-live="polite">
        {toast && !sheet && (
          <div key={toast.id} className={toast.err ? 'agd-toast agd-toast-err' : 'agd-toast'} role={toast.err ? 'alert' : undefined}>
            <span>{toast.text}</span>
            {toast.undo && <button type="button" onClick={() => void onUndo(toast.undo ?? [])}>{toast.err ? 'ลองอีกครั้ง' : 'เลิกทำ'}</button>}
          </div>
        )}
      </div>

      {sheet?.job?.wed ? (
        <WedJobSheet job={wedJob ?? sheet.job} onClose={() => setSheet(null)} />
      ) : sheet && (
        <JobSheet
          job={sheet.job}
          day={sheet.day}
          color={lastColor.current}
          today={today}
          taken={sheet.job ? ag.groupDays(sheet.job) : NO_DAYS}
          signinHref={signinHref}
          onSave={onSave}
          onDelete={onDelete}
          onClose={() => setSheet(null)}
        />
      )}
      {mode === 'device' && <OwnerSwitch day={initialDay} add={initialAdd} />}
    </div>
  )
}
