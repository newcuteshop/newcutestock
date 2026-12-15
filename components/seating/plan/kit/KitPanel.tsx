'use client'
// ===== แท็บวางแผนงาน › ของที่ต้องเตรียม =====
// แยกกลุ่มตาม PLAN_KIT_GROUPS · ติ๊ก "เตรียมแล้ว" · จำนวน/หมายเหตุ · เลื่อนขึ้นลงในกลุ่ม · เพิ่มต่อกลุ่ม · พิมพ์ A4
// รายการเริ่มต้นเพิ่มเมื่อกดปุ่มเท่านั้น (wplan_import kind 'kit' — seed_key กันซ้ำเมื่อกดซ้ำ)
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import {
  ArrowDown, ArrowUp, Backpack, ClipboardPaste, History, Loader2, MoreVertical, Pencil, Plus, Printer, Sparkles, Trash2,
} from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { newUuid } from '@/lib/products'
import {
  PLAN_DEFAULT_KIT, PLAN_KIT_GROUP_LABEL, PLAN_LIMITS, planPercent,
  type PlanKitGroup, type PlanKitItem, type PlanKitProps,
} from '../contract'
import { seedResultText } from '../checklist/checklistModel'
import { planMoveStep, planNeighborId } from '../checklist/listUtil'
import {
  PlanActionSheet, PlanBar, PlanCheck, PlanConfirm, PlanPrintDialog, PlanSwitch, dialogErrorOf,
  usePlanPending, type PlanAction, type PlanDialogError,
} from '../checklist/planBits'
import KitDialog from './KitDialog'
import KitDoc from './KitDoc'
import {
  KIT_FILTERS, KIT_FILTER_LABEL, groupKit, kitGroupIds, kitPreparedInput, kitProgress, kitQtyText, kitSeedInput,
  type KitFilter,
} from './kitModel'

type Editor = { item: PlanKitItem | null; grp: PlanKitGroup }

export default function KitPanel({ event, data, locked, run, notify, openImport, openHistory }: PlanKitProps) {
  const [filter, setFilter] = useState<KitFilter>('all')
  const [editor, setEditor] = useState<Editor | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [del, setDel] = useState<PlanKitItem | null>(null)
  const [delBusy, setDelBusy] = useState(false)
  const [delErr, setDelErr] = useState<PlanDialogError | null>(null)
  const [printOpen, setPrintOpen] = useState(false)
  const [printTodo, setPrintTodo] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const seedClientId = useRef(newUuid())
  const { pending, withPending } = usePlanPending()

  const eventId = data.event_id
  const items = data.kit
  const progress = useMemo(() => kitProgress(items), [items])
  const groups = useMemo(() => groupKit(items, filter), [items, filter])
  const full = items.length >= PLAN_LIMITS.kit
  const menuItem = menuId ? items.find(i => i.id === menuId) ?? null : null
  const counts: Record<KitFilter, number> = {
    all: progress.total,
    todo: progress.total - progress.prepared,
    done: progress.prepared,
  }

  function setPrepared(i: PlanKitItem, prepared: boolean) {
    if (locked) return
    void withPending(i.id, async () => {
      const r = await run('wplan_save_kit_item', { p_event_id: eventId, p: kitPreparedInput(i, prepared) })
      if (!r.ok) { notify({ ok: false, text: r.error }) }
    })
  }

  function visibleIds(grp: PlanKitGroup): string[] {
    return groups.find(g => g.grp === grp)?.items.map(i => i.id) ?? []
  }

  function canMove(i: PlanKitItem, dir: 'up' | 'down'): boolean {
    return !locked && planNeighborId(visibleIds(i.grp), i.id, dir) !== null
  }

  function move(i: PlanKitItem, dir: 'up' | 'down') {
    if (locked) return
    const ids = planMoveStep(kitGroupIds(items, i.grp), visibleIds(i.grp), i.id, dir)
    if (!ids) return
    void withPending(`reorder:${i.grp}`, async () => {
      const r = await run('wplan_reorder', { p_event_id: eventId, p_kind: 'kit', p_ids: ids })
      if (!r.ok) { notify({ ok: false, text: r.error }) }
    })
  }

  async function seed() {
    if (locked || seeding) return
    setSeeding(true)
    try {
      const r = await run('wplan_import', { p_event_id: eventId, p: kitSeedInput(seedClientId.current) })
      if (!r.ok) {
        notify({ ok: false, text: r.error })
        return
      }
      seedClientId.current = newUuid()
      notify({ ok: true, text: seedResultText(r.data.created, r.data.counts.duplicate, 'รายการ') })
    } finally {
      setSeeding(false)
    }
  }

  async function doDelete() {
    if (!del || delBusy) return
    setDelBusy(true)
    setDelErr(null)
    try {
      const r = await run('wplan_delete', { p_kind: 'kit', p_id: del.id, p_updated_at: del.updated_at })
      if (!r.ok) {
        if (r.missing) { setDel(null); return }
        setDelErr(dialogErrorOf(r))
        return
      }
      notify({ ok: true, text: 'ลบรายการแล้ว' })
      setDel(null)
    } finally {
      setDelBusy(false)
    }
  }

  const askDelete = (i: PlanKitItem) => {
    setEditor(null)
    setDelErr(null)
    setDel(i)
  }

  const moreActions: PlanAction[] = [
    {
      key: 'seed',
      label: 'เพิ่มรายการเริ่มต้นที่ยังไม่มี',
      hint: `${PLAN_DEFAULT_KIT.length} รายการตัวอย่าง — ข้ามรายการที่มีอยู่แล้ว`,
      icon: <Sparkles {...ICON_SM} />,
      onClick: () => void seed(),
      disabled: locked || seeding,
    },
    { key: 'import', label: 'นำเข้าจากชีต', icon: <ClipboardPaste {...ICON_SM} />, onClick: () => openImport('kit'), disabled: locked },
    { key: 'print', label: 'พิมพ์รายการของ (A4)', icon: <Printer {...ICON_SM} />, onClick: () => setPrintOpen(true) },
    { key: 'history', label: 'ประวัติการแก้ไขรายการของ', icon: <History {...ICON_SM} />, onClick: () => openHistory('kit', null, 'ของที่ต้องเตรียม') },
  ]

  function rowActions(i: PlanKitItem): PlanAction[] {
    return [
      { key: 'edit', label: 'แก้ไข', icon: <Pencil {...ICON_SM} />, onClick: () => setEditor({ item: i, grp: i.grp }), disabled: locked },
      { key: 'up', label: 'เลื่อนขึ้น', icon: <ArrowUp {...ICON_SM} />, onClick: () => move(i, 'up'), disabled: !canMove(i, 'up') },
      { key: 'down', label: 'เลื่อนลง', icon: <ArrowDown {...ICON_SM} />, onClick: () => move(i, 'down'), disabled: !canMove(i, 'down') },
      { key: 'history', label: 'ประวัติ', icon: <History {...ICON_SM} />, onClick: () => openHistory('kit', i.id, i.name) },
      { key: 'delete', label: 'ลบรายการนี้', icon: <Trash2 {...ICON_SM} />, onClick: () => askDelete(i), danger: true, disabled: locked },
    ]
  }

  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <section className="card empty-state" aria-label="ของที่ต้องเตรียมยังว่าง">
          <span className="icon-bubble" aria-hidden="true"><Backpack {...ICON} /></span>
          <p className="empty-state-title">ยังไม่มีรายการของที่ต้องเตรียม</p>
          <p style={{ maxWidth: '28rem' }}>
            เริ่มจากรายการตัวอย่าง {PLAN_DEFAULT_KIT.length} รายการ (ของในพิธี ชุด แต่งหน้า ชุดฉุกเฉิน เอกสาร จุดต้อนรับ)
            แล้วติ๊กเมื่อเตรียมเสร็จ แก้ไข/ลบได้ตามต้องการ
          </p>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <button type="button" className="btn-primary" onClick={() => void seed()} disabled={locked || seeding}>
              {seeding ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Sparkles {...ICON_SM} />}
              เพิ่มรายการเริ่มต้น ({PLAN_DEFAULT_KIT.length} รายการ)
            </button>
            <button type="button" className="btn-secondary" onClick={() => setEditor({ item: null, grp: 'other' })} disabled={locked}>
              <Plus {...ICON_SM} />
              เพิ่มเอง
            </button>
            <button type="button" className="btn-secondary" onClick={() => openImport('kit')} disabled={locked}>
              <ClipboardPaste {...ICON_SM} />
              นำเข้าจากชีต
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="card space-y-3 p-4" aria-label="ความคืบหน้าของที่ต้องเตรียม">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="section-title">ของที่ต้องเตรียม</h2>
                <p className="text-sm text-gray-700">
                  เตรียมแล้ว <span className="font-semibold tabular-nums">{progress.prepared}</span> /{' '}
                  <span className="tabular-nums">{progress.total}</span>
                  {progress.percent !== null && <span className="tabular-nums"> ({progress.percent}%)</span>}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" className="btn-primary" onClick={() => setEditor({ item: null, grp: 'other' })} disabled={locked || full}>
                  <Plus {...ICON_SM} />
                  เพิ่มของ
                </button>
                <button type="button" className="btn-icon" aria-label="พิมพ์รายการของ (A4)" onClick={() => setPrintOpen(true)}>
                  <Printer {...ICON} />
                </button>
                <button type="button" className="btn-icon" aria-label="เมนูของที่ต้องเตรียม" onClick={() => setMoreOpen(true)}>
                  <MoreVertical {...ICON} />
                </button>
              </div>
            </div>
            <PlanBar percent={progress.percent} label="ความคืบหน้าของที่ต้องเตรียม" />
            {full && <p className="field-hint">งานหนึ่งมีรายการของได้ไม่เกิน {PLAN_LIMITS.kit} รายการ</p>}
          </section>

          <div className="flex flex-wrap gap-1" role="group" aria-label="กรองรายการของ">
            {KIT_FILTERS.map(f => (
              <button
                key={f}
                type="button"
                className="chip-toggle lift-hover lift-seg min-h-[44px]"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {KIT_FILTER_LABEL[f]}
                <span className="tabular-nums text-xs text-gray-500">{counts[f]}</span>
              </button>
            ))}
          </div>

          {groups.length === 0 ? (
            <p className="card empty-state">{filter === 'todo' ? 'เตรียมครบทุกรายการแล้ว' : 'ยังไม่มีรายการที่เตรียมแล้ว'}</p>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {groups.map(g => {
                const reordering = pending.has(`reorder:${g.grp}`)
                return (
                  <section key={g.grp} className="card overflow-hidden p-0" aria-label={g.label}>
                    <div className="flex items-center gap-2 px-3 pt-2 sm:px-4">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-gray-900 break-words">{g.label}</h3>
                        <p className="text-xs text-gray-600">เตรียมแล้ว <span className="tabular-nums">{g.prepared}/{g.total}</span></p>
                      </div>
                      {reordering && <Loader2 {...ICON_SM} className="shrink-0 animate-spin text-gray-500" />}
                      <button
                        type="button"
                        className="btn-ghost min-h-[44px] shrink-0"
                        onClick={() => setEditor({ item: null, grp: g.grp })}
                        disabled={locked || full}
                        aria-label={`เพิ่มของในกลุ่ม ${g.label}`}
                      >
                        <Plus {...ICON_SM} />
                        เพิ่ม
                      </button>
                    </div>
                    <div className="px-3 pb-2 pt-1 sm:px-4">
                      <PlanBar percent={planPercent(g.prepared, g.total)} label={`ความคืบหน้ากลุ่ม ${g.label}`} />
                    </div>
                    <ul className="divide-y divide-gray-150 border-t border-gray-150">
                      {g.items.map(i => (
                        <li key={i.id} className="flex items-start gap-1 py-1 pl-1 pr-1 sm:pr-2">
                          <PlanCheck
                            checked={i.prepared}
                            label={`${i.prepared ? 'ทำเครื่องหมายว่ายังไม่ได้เตรียม' : 'ทำเครื่องหมายว่าเตรียมแล้ว'}: ${i.name}`}
                            disabled={locked}
                            busy={pending.has(i.id)}
                            onChange={next => setPrepared(i, next)}
                          />
                          <div className="min-w-0 flex-1 py-2">
                            <div className="flex flex-wrap items-baseline gap-x-2">
                              {locked ? (
                                <span className={clsx('break-words text-base md:text-sm', i.prepared ? 'text-gray-500 line-through' : 'text-gray-900')}>{i.name}</span>
                              ) : (
                                <button
                                  type="button"
                                  className={clsx(
                                    '-my-2 break-words py-2 text-left text-base hover:underline md:my-0 md:py-0 md:text-sm',
                                    i.prepared ? 'text-gray-500 line-through' : 'text-gray-900',
                                  )}
                                  onClick={() => setEditor({ item: i, grp: i.grp })}
                                >
                                  {i.name}
                                </button>
                              )}
                              {i.qty !== null && <span className="text-sm font-semibold tabular-nums text-gray-700">{kitQtyText(i.qty)}</span>}
                            </div>
                            {i.note && <p className="mt-0.5 whitespace-pre-line break-words text-xs text-gray-600">{i.note}</p>}
                          </div>
                          <div className="flex shrink-0 items-center">
                            <button
                              type="button"
                              className="btn-icon btn-icon-plain hidden sm:inline-grid"
                              aria-label={`เลื่อนขึ้น: ${i.name}`}
                              onClick={() => move(i, 'up')}
                              disabled={reordering || !canMove(i, 'up')}
                            >
                              <ArrowUp {...ICON_SM} />
                            </button>
                            <button
                              type="button"
                              className="btn-icon btn-icon-plain hidden sm:inline-grid"
                              aria-label={`เลื่อนลง: ${i.name}`}
                              onClick={() => move(i, 'down')}
                              disabled={reordering || !canMove(i, 'down')}
                            >
                              <ArrowDown {...ICON_SM} />
                            </button>
                            <button
                              type="button"
                              className="btn-icon btn-icon-plain"
                              aria-label={`เมนูของรายการ: ${i.name}`}
                              onClick={() => setMenuId(i.id)}
                            >
                              <MoreVertical {...ICON_SM} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          )}
        </>
      )}

      {moreOpen && <PlanActionSheet title="เมนูของที่ต้องเตรียม" actions={moreActions} onClose={() => setMoreOpen(false)} />}
      {menuItem && (
        <PlanActionSheet
          title={menuItem.name}
          subtitle={`${PLAN_KIT_GROUP_LABEL[menuItem.grp]} · ${menuItem.prepared ? 'เตรียมแล้ว' : 'ยังไม่ได้เตรียม'}`}
          actions={rowActions(menuItem)}
          onClose={() => setMenuId(null)}
        />
      )}
      {editor && (
        <KitDialog
          eventId={eventId}
          item={editor.item}
          grp={editor.grp}
          locked={locked}
          run={run}
          notify={notify}
          onClose={() => setEditor(null)}
          onDelete={askDelete}
          onHistory={i => { setEditor(null); openHistory('kit', i.id, i.name) }}
        />
      )}
      {del && (
        <PlanConfirm
          title="ลบรายการนี้?"
          message={<><p className="font-medium">{del.name}</p><p className="mt-1 text-gray-600">ลบแล้วกู้คืนไม่ได้ (มีบันทึกในประวัติ)</p></>}
          confirmLabel="ลบรายการ"
          busy={delBusy}
          error={delErr}
          onConfirm={() => void doDelete()}
          onClose={() => { if (!delBusy) setDel(null) }}
        />
      )}
      {printOpen && (
        <PlanPrintDialog
          title="พิมพ์รายการของที่ต้องเตรียม"
          subtitle="A4 แนวตั้ง · แยกตามกลุ่ม มีช่องติ๊ก"
          docLabel="รายการของที่ต้องเตรียม"
          onClose={() => setPrintOpen(false)}
          options={<PlanSwitch label="เฉพาะที่ยังไม่ได้เตรียม" on={printTodo} onToggle={() => setPrintTodo(v => !v)} />}
          renderDoc={at => <KitDoc event={event} items={items} onlyTodo={printTodo} printedAt={at} />}
        />
      )}
    </div>
  )
}
