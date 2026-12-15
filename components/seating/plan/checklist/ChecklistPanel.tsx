'use client'
// ===== แท็บวางแผนงาน › เช็คลิสต์ =====
// งานแยกตามช่วงเวลาก่อนวันงาน (PLAN_PERIODS) · ติ๊กเสร็จ/ยกเลิกเสร็จ · กรองสถานะ/ผู้รับผิดชอบ/หมวด · เลื่อนขึ้นลง · เพิ่ม/แก้/ลบ
// ความคืบหน้า (เสร็จ ÷ (ทั้งหมด − ไม่จำเป็น)) อ่านจาก summary ของเซิร์ฟเวอร์ · รายการเริ่มต้นเพิ่มเมื่อกดปุ่มเท่านั้น (wplan_import)
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import {
  ArrowDown, ArrowUp, Ban, ChevronDown, ClipboardPaste, History, Hourglass, ListChecks, Loader2, MoreVertical, Pencil, Plus,
  Printer, Sparkles, Tags, Trash2, Undo2,
} from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { formatThaiDate } from '@/lib/format'
import { newUuid } from '@/lib/products'
import {
  PLAN_DEFAULT_TASKS, PLAN_OWNERS, PLAN_OWNER_LABEL, PLAN_PERIOD_LABEL, PLAN_TASK_STATUS_LABEL,
  planCategoryName, planPeriodDue, planPeriodForDue,
  type PlanChecklistProps, type PlanPeriod, type PlanTask, type PlanTaskStatus,
} from '../contract'
import {
  CHECKLIST_QUERY_ALL, CHECKLIST_STATUS_FILTERS, CHECKLIST_STATUS_FILTER_LABEL,
  checklistQueryActive, checklistSeedInput, groupTasks, periodProgress, periodTaskIds, seedResultText, taskIsOpen,
  taskOwnerText, taskStatusInput, toggledStatus,
  type ChecklistOwnerFilter, type ChecklistQuery,
} from './checklistModel'
import { planMoveStep, planNeighborId } from './listUtil'
import {
  PlanActionSheet, PlanBar, PlanCheck, PlanConfirm, PlanPrintDialog, PlanSwitch, dialogErrorOf,
  usePlanPending, type PlanAction, type PlanDialogError,
} from './planBits'
import ChecklistDoc from './ChecklistDoc'
import TaskDialog from './TaskDialog'

type Editor = { task: PlanTask | null; period: PlanPeriod; categoryId: string | null }

export default function ChecklistPanel({
  event, data, locked, run, notify, openCategories, openImport, openHistory,
}: PlanChecklistProps) {
  const [query, setQuery] = useState<ChecklistQuery>(CHECKLIST_QUERY_ALL)
  const [closed, setClosed] = useState<ReadonlySet<PlanPeriod>>(() => new Set())
  const [editor, setEditor] = useState<Editor | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [del, setDel] = useState<PlanTask | null>(null)
  const [delBusy, setDelBusy] = useState(false)
  const [delErr, setDelErr] = useState<PlanDialogError | null>(null)
  const [printOpen, setPrintOpen] = useState(false)
  const [printOnlyOpen, setPrintOnlyOpen] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const seedClientId = useRef(newUuid())
  const { pending, withPending } = usePlanPending()

  const eventId = data.event_id
  const s = data.summary.tasks
  const categories = useMemo(
    () => data.categories.slice().sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'th')),
    [data.categories],
  )
  // หมวดที่เลือกกรองไว้ถูกลบไปแล้ว → กลับเป็นทุกหมวด
  const q: ChecklistQuery = useMemo(() => {
    const c = query.category
    return c === 'all' || c === 'none' || categories.some(x => x.id === c) ? query : { ...query, category: 'all' }
  }, [query, categories])
  const groups = useMemo(() => groupTasks(data.tasks, q), [data.tasks, q])
  const currentPeriod: PlanPeriod = planPeriodForDue(event.event_date, data.today)
  const menuTask = menuId ? data.tasks.find(t => t.id === menuId) ?? null : null

  const openNew = (period: PlanPeriod = currentPeriod) => {
    const cat = q.category !== 'all' && q.category !== 'none' ? q.category : null
    setEditor({ task: null, period, categoryId: cat })
  }

  function setStatus(t: PlanTask, status: PlanTaskStatus) {
    if (locked) return
    void withPending(t.id, async () => {
      const r = await run('wplan_save_task', { p_event_id: eventId, p: taskStatusInput(t, status) })
      if (!r.ok) { notify({ ok: false, text: r.error }) }
    })
  }

  function visibleIds(period: PlanPeriod): string[] {
    return groups.find(g => g.period === period)?.tasks.map(t => t.id) ?? []
  }

  function canMove(t: PlanTask, dir: 'up' | 'down'): boolean {
    return !locked && planNeighborId(visibleIds(t.period), t.id, dir) !== null
  }

  function move(t: PlanTask, dir: 'up' | 'down') {
    if (locked) return
    const ids = planMoveStep(periodTaskIds(data.tasks, t.period), visibleIds(t.period), t.id, dir)
    if (!ids) return
    void withPending(`reorder:${t.period}`, async () => {
      const r = await run('wplan_reorder', { p_event_id: eventId, p_kind: 'task', p_ids: ids })
      if (!r.ok) { notify({ ok: false, text: r.error }) }
    })
  }

  async function seed() {
    if (locked || seeding) return
    setSeeding(true)
    try {
      const r = await run('wplan_import', { p_event_id: eventId, p: checklistSeedInput(seedClientId.current) })
      if (!r.ok) {
        notify({ ok: false, text: r.error })
        return
      }
      seedClientId.current = newUuid()
      notify({ ok: true, text: seedResultText(r.data.created, r.data.counts.duplicate, 'งาน') })
    } finally {
      setSeeding(false)
    }
  }

  async function doDelete() {
    if (!del || delBusy) return
    setDelBusy(true)
    setDelErr(null)
    try {
      const r = await run('wplan_delete', { p_kind: 'task', p_id: del.id, p_updated_at: del.updated_at })
      if (!r.ok) {
        if (r.missing) { setDel(null); return }
        setDelErr(dialogErrorOf(r))
        return
      }
      notify({ ok: true, text: 'ลบงานแล้ว' })
      setDel(null)
    } finally {
      setDelBusy(false)
    }
  }

  const askDelete = (t: PlanTask) => {
    setEditor(null)
    setDelErr(null)
    setDel(t)
  }

  const toggleGroup = (p: PlanPeriod) =>
    setClosed(prev => {
      const next = new Set(prev)
      if (next.has(p)) next.delete(p)
      else next.add(p)
      return next
    })

  const counts: Record<(typeof CHECKLIST_STATUS_FILTERS)[number], number> = {
    all: s.total,
    open: s.todo + s.doing,
    overdue: s.overdue,
    done: s.done,
  }

  const moreActions: PlanAction[] = [
    {
      key: 'seed',
      label: 'เพิ่มรายการเริ่มต้นที่ยังไม่มี',
      hint: `${PLAN_DEFAULT_TASKS.length} งานตัวอย่าง — ข้ามงานที่มีอยู่แล้ว`,
      icon: <Sparkles {...ICON_SM} />,
      onClick: () => void seed(),
      disabled: locked || seeding,
    },
    { key: 'import', label: 'นำเข้าจากชีต', icon: <ClipboardPaste {...ICON_SM} />, onClick: () => openImport('tasks'), disabled: locked },
    { key: 'cats', label: 'จัดการหมวด', icon: <Tags {...ICON_SM} />, onClick: openCategories },
    { key: 'print', label: 'พิมพ์เช็คลิสต์ (A4)', icon: <Printer {...ICON_SM} />, onClick: () => setPrintOpen(true) },
    { key: 'history', label: 'ประวัติการแก้ไขเช็คลิสต์', icon: <History {...ICON_SM} />, onClick: () => openHistory('task', null, 'เช็คลิสต์') },
    closed.size > 0
      ? { key: 'expand', label: 'ขยายทุกช่วงเวลา', icon: <ChevronDown {...ICON_SM} />, onClick: () => setClosed(new Set()) }
      : {
          key: 'collapse',
          label: 'ย่อทุกช่วงเวลา',
          icon: <ChevronDown {...ICON_SM} className="rotate-180" />,
          onClick: () => setClosed(new Set(groups.map(g => g.period))),
        },
  ]

  function rowActions(t: PlanTask): PlanAction[] {
    const out: PlanAction[] = [
      { key: 'edit', label: 'แก้ไข', icon: <Pencil {...ICON_SM} />, onClick: () => setEditor({ task: t, period: t.period, categoryId: null }), disabled: locked },
    ]
    if (t.status === 'todo') {
      out.push({ key: 'doing', label: 'กำลังทำ', icon: <Hourglass {...ICON_SM} />, onClick: () => setStatus(t, 'doing'), disabled: locked })
    }
    out.push(
      t.status === 'skip'
        ? { key: 'unskip', label: 'กลับมาทำ', hint: 'ตั้งสถานะเป็น "ยังไม่เริ่ม"', icon: <Undo2 {...ICON_SM} />, onClick: () => setStatus(t, 'todo'), disabled: locked }
        : { key: 'skip', label: 'ไม่จำเป็น', hint: 'ไม่นับในความคืบหน้า', icon: <Ban {...ICON_SM} />, onClick: () => setStatus(t, 'skip'), disabled: locked },
      { key: 'up', label: 'เลื่อนขึ้น', icon: <ArrowUp {...ICON_SM} />, onClick: () => move(t, 'up'), disabled: !canMove(t, 'up') },
      { key: 'down', label: 'เลื่อนลง', icon: <ArrowDown {...ICON_SM} />, onClick: () => move(t, 'down'), disabled: !canMove(t, 'down') },
      { key: 'history', label: 'ประวัติ', icon: <History {...ICON_SM} />, onClick: () => openHistory('task', t.id, t.title) },
      { key: 'delete', label: 'ลบงานนี้', icon: <Trash2 {...ICON_SM} />, onClick: () => askDelete(t), danger: true, disabled: locked },
    )
    return out
  }

  return (
    <div className="space-y-4">
      {data.tasks.length === 0 ? (
        <section className="card empty-state" aria-label="เช็คลิสต์ยังว่าง">
          <span className="icon-bubble" aria-hidden="true"><ListChecks {...ICON} /></span>
          <p className="empty-state-title">ยังไม่มีรายการในเช็คลิสต์</p>
          <p style={{ maxWidth: '28rem' }}>
            เริ่มจากรายการตัวอย่าง {PLAN_DEFAULT_TASKS.length} งาน แยกตามช่วงเวลาก่อนวันงาน (วันครบกำหนดคิดจากวันงานให้เอง)
            แล้วแก้ไข/ลบได้ตามต้องการ หรือเพิ่มเอง/นำเข้าจากชีตของบ่าวสาว
          </p>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <button type="button" className="btn-primary" onClick={() => void seed()} disabled={locked || seeding}>
              {seeding ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Sparkles {...ICON_SM} />}
              เพิ่มรายการเริ่มต้น ({PLAN_DEFAULT_TASKS.length} รายการ)
            </button>
            <button type="button" className="btn-secondary" onClick={() => openNew()} disabled={locked}>
              <Plus {...ICON_SM} />
              เพิ่มเอง
            </button>
            <button type="button" className="btn-secondary" onClick={() => openImport('tasks')} disabled={locked}>
              <ClipboardPaste {...ICON_SM} />
              นำเข้าจากชีต
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* ---------- ความคืบหน้ารวม ---------- */}
          <section className="card space-y-3 p-4" aria-label="ความคืบหน้าเช็คลิสต์">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="section-title">เช็คลิสต์งานแต่ง</h2>
                <p className="text-sm text-gray-700">
                  เสร็จแล้ว <span className="font-semibold tabular-nums">{s.done}</span> จาก{' '}
                  <span className="tabular-nums">{s.countable}</span> งาน
                  {s.percent !== null && <span className="tabular-nums"> ({s.percent}%)</span>}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" className="btn-primary" onClick={() => openNew()} disabled={locked}>
                  <Plus {...ICON_SM} />
                  เพิ่มงาน
                </button>
                <button type="button" className="btn-icon" aria-label="เมนูเช็คลิสต์" onClick={() => setMoreOpen(true)}>
                  <MoreVertical {...ICON} />
                </button>
              </div>
            </div>
            <PlanBar percent={s.percent} label="ความคืบหน้าเช็คลิสต์ทั้งหมด" />
            {(s.overdue > 0 || s.doing > 0 || s.skip > 0) && (
              <div className="flex flex-wrap gap-1">
                {s.overdue > 0 && <span className="chip border-red-200 bg-red-50 text-red-700">เลยกำหนด {s.overdue} งาน</span>}
                {s.doing > 0 && <span className="chip border-amber-200 bg-amber-50 text-amber-800">กำลังทำ {s.doing} งาน</span>}
                {s.skip > 0 && <span className="chip">ไม่จำเป็น {s.skip} งาน (ไม่นับ)</span>}
              </div>
            )}
          </section>

          {/* ---------- ตัวกรอง ---------- */}
          <section className="space-y-2" aria-label="ตัวกรองเช็คลิสต์">
            <div className="flex flex-wrap gap-1" role="group" aria-label="กรองตามสถานะ">
              {CHECKLIST_STATUS_FILTERS.map(f => (
                <button
                  key={f}
                  type="button"
                  className="chip-toggle lift-hover lift-seg min-h-[44px]"
                  aria-pressed={q.status === f}
                  onClick={() => setQuery(prev => ({ ...prev, status: f }))}
                >
                  {CHECKLIST_STATUS_FILTER_LABEL[f]}
                  <span className="tabular-nums text-xs text-gray-500">{counts[f]}</span>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <select
                className="input sm:w-48"
                aria-label="กรองตามผู้รับผิดชอบ"
                value={q.owner}
                onChange={e => setQuery(prev => ({ ...prev, owner: e.target.value as ChecklistOwnerFilter }))}
              >
                <option value="all">ทุกผู้รับผิดชอบ</option>
                {PLAN_OWNERS.map(o => <option key={o} value={o}>{PLAN_OWNER_LABEL[o]}</option>)}
              </select>
              <select
                className="input sm:w-56"
                aria-label="กรองตามหมวด"
                value={q.category}
                onChange={e => setQuery(prev => ({ ...prev, category: e.target.value }))}
              >
                <option value="all">ทุกหมวด</option>
                <option value="none">ไม่ระบุหมวด</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}{c.hidden ? ' (ซ่อน)' : ''}</option>)}
              </select>
              {checklistQueryActive(q) && (
                <button type="button" className="btn-ghost col-span-2 min-h-[44px] sm:col-span-1" onClick={() => setQuery(CHECKLIST_QUERY_ALL)}>
                  ล้างตัวกรอง
                </button>
              )}
            </div>
          </section>

          {/* ---------- กลุ่มตามช่วงเวลา ---------- */}
          {groups.length === 0 ? (
            <p className="card empty-state">ไม่มีงานตามตัวกรองนี้</p>
          ) : (
            groups.map(g => {
              const prog = periodProgress(data.summary, g.period)
              const due = planPeriodDue(event.event_date, g.period)
              const open = !closed.has(g.period)
              const listId = `plan-tasks-${g.period}`
              const reordering = pending.has(`reorder:${g.period}`)
              return (
                <section key={g.period} className="card overflow-hidden p-0" aria-label={PLAN_PERIOD_LABEL[g.period]}>
                  <div className="flex items-center gap-1 px-2 pt-1 sm:px-3">
                    <button
                      type="button"
                      className="flex min-h-[48px] min-w-0 flex-1 items-center gap-2 text-left"
                      aria-expanded={open}
                      aria-controls={listId}
                      onClick={() => toggleGroup(g.period)}
                    >
                      <ChevronDown {...ICON_SM} className={clsx('shrink-0 text-gray-500 transition-transform', !open && '-rotate-90')} />
                      <span className="min-w-0">
                        <span className="block font-semibold text-gray-900 break-words">{g.label}</span>
                        <span className="block text-xs text-gray-600">
                          {due ? `ครบกำหนด ${formatThaiDate(due)} · ` : ''}
                          เสร็จ <span className="tabular-nums">{prog.done}/{prog.countable}</span>
                          {prog.overdue > 0 && <span className="text-red-700"> · เลยกำหนด {prog.overdue}</span>}
                          {checklistQueryActive(q) && g.tasks.length !== g.all && <span> · แสดง {g.tasks.length} จาก {g.all}</span>}
                        </span>
                      </span>
                    </button>
                    {reordering && <Loader2 {...ICON_SM} className="shrink-0 animate-spin text-gray-500" />}
                    <button
                      type="button"
                      className="btn-icon btn-icon-plain"
                      aria-label={`เพิ่มงานในช่วง ${g.label}`}
                      onClick={() => openNew(g.period)}
                      disabled={locked}
                    >
                      <Plus {...ICON_SM} />
                    </button>
                  </div>
                  <div className="px-3 pb-2">
                    <PlanBar percent={prog.percent} label={`ความคืบหน้าช่วง ${g.label}`} />
                  </div>
                  {open && (
                    <ul id={listId} className="divide-y divide-gray-150 border-t border-gray-150">
                      {g.tasks.map(t => {
                        const done = t.status === 'done'
                        const busy = pending.has(t.id)
                        return (
                          <li key={t.id} className={clsx('flex items-start gap-1 py-1 pl-1 pr-1 sm:pr-2', t.status === 'skip' && 'opacity-70')}>
                            <PlanCheck
                              checked={done}
                              label={`${done ? 'ทำเครื่องหมายว่ายังไม่เสร็จ' : 'ทำเครื่องหมายว่าเสร็จแล้ว'}: ${t.title}`}
                              disabled={locked}
                              busy={busy}
                              onChange={() => setStatus(t, toggledStatus(t.status))}
                            />
                            <div className="min-w-0 flex-1 py-2">
                              {locked ? (
                                <p className={clsx('break-words text-base md:text-sm', done ? 'text-gray-500 line-through' : 'text-gray-900')}>{t.title}</p>
                              ) : (
                                <button
                                  type="button"
                                  className={clsx(
                                    '-my-2 block w-full break-words py-2 text-left text-base hover:underline md:my-0 md:py-0 md:text-sm',
                                    done ? 'text-gray-500 line-through' : 'text-gray-900',
                                  )}
                                  onClick={() => setEditor({ task: t, period: t.period, categoryId: null })}
                                >
                                  {t.title}
                                </button>
                              )}
                              <div className="mt-1 flex flex-wrap gap-1">
                                {t.category_id && <span className="chip">{planCategoryName(data.categories, t.category_id)}</span>}
                                <span className="chip-outline">{taskOwnerText(t)}</span>
                                {t.due && (
                                  <span className={clsx('chip', t.overdue && taskIsOpen(t) && 'border-red-200 bg-red-50 text-red-700')}>
                                    {t.overdue && taskIsOpen(t) ? 'เลยกำหนด ' : 'ครบกำหนด '}
                                    {formatThaiDate(t.due)}
                                    {t.due_date && <span className="font-semibold"> · ตั้งเอง</span>}
                                  </span>
                                )}
                                {t.status === 'doing' && <span className="chip border-amber-200 bg-amber-50 text-amber-800">{PLAN_TASK_STATUS_LABEL.doing}</span>}
                                {t.status === 'skip' && <span className="chip">{PLAN_TASK_STATUS_LABEL.skip}</span>}
                              </div>
                              {t.note && <p className="mt-1 whitespace-pre-line break-words text-xs text-gray-600">{t.note}</p>}
                            </div>
                            <div className="flex shrink-0 items-center">
                              <button
                                type="button"
                                className="btn-icon btn-icon-plain hidden sm:inline-grid"
                                aria-label={`เลื่อนขึ้น: ${t.title}`}
                                onClick={() => move(t, 'up')}
                                disabled={reordering || !canMove(t, 'up')}
                              >
                                <ArrowUp {...ICON_SM} />
                              </button>
                              <button
                                type="button"
                                className="btn-icon btn-icon-plain hidden sm:inline-grid"
                                aria-label={`เลื่อนลง: ${t.title}`}
                                onClick={() => move(t, 'down')}
                                disabled={reordering || !canMove(t, 'down')}
                              >
                                <ArrowDown {...ICON_SM} />
                              </button>
                              <button
                                type="button"
                                className="btn-icon btn-icon-plain"
                                aria-label={`เมนูของงาน: ${t.title}`}
                                onClick={() => setMenuId(t.id)}
                              >
                                <MoreVertical {...ICON_SM} />
                              </button>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              )
            })
          )}

        </>
      )}

      {/* ---------- ป็อปอัป ---------- */}
      {moreOpen && <PlanActionSheet title="เมนูเช็คลิสต์" actions={moreActions} onClose={() => setMoreOpen(false)} />}
      {menuTask && (
        <PlanActionSheet
          title={menuTask.title}
          subtitle={`${PLAN_PERIOD_LABEL[menuTask.period]} · ${PLAN_TASK_STATUS_LABEL[menuTask.status]}`}
          actions={rowActions(menuTask)}
          onClose={() => setMenuId(null)}
        />
      )}
      {editor && (
        <TaskDialog
          eventId={eventId}
          eventDate={event.event_date}
          task={editor.task}
          period={editor.period}
          categoryId={editor.categoryId}
          categories={data.categories}
          locked={locked}
          run={run}
          notify={notify}
          onClose={() => setEditor(null)}
          onDelete={askDelete}
          onHistory={t => { setEditor(null); openHistory('task', t.id, t.title) }}
          openCategories={openCategories}
        />
      )}
      {del && (
        <PlanConfirm
          title="ลบงานนี้?"
          message={<><p className="font-medium">{del.title}</p><p className="mt-1 text-gray-600">ลบแล้วกู้คืนไม่ได้ (มีบันทึกในประวัติ) — ถ้าแค่ไม่ต้องทำ เลือก &quot;ไม่จำเป็น&quot; แทนได้</p></>}
          confirmLabel="ลบงาน"
          busy={delBusy}
          error={delErr}
          onConfirm={() => void doDelete()}
          onClose={() => { if (!delBusy) setDel(null) }}
        />
      )}
      {printOpen && (
        <PlanPrintDialog
          title="พิมพ์เช็คลิสต์"
          subtitle="A4 แนวตั้ง · แยกตามช่วงเวลา มีช่องติ๊ก"
          docLabel="เช็คลิสต์"
          onClose={() => setPrintOpen(false)}
          options={
            <PlanSwitch label="เฉพาะงานที่ยังไม่เสร็จ" on={printOnlyOpen} onToggle={() => setPrintOnlyOpen(v => !v)} />
          }
          renderDoc={at => (
            <ChecklistDoc
              event={event}
              tasks={data.tasks}
              categories={data.categories}
              summary={data.summary.tasks}
              onlyOpen={printOnlyOpen}
              printedAt={at}
            />
          )}
        />
      )}
    </div>
  )
}
