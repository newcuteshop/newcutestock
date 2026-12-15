'use client'
// ===== แท็บ "วางแผนงาน": จัดการหมวด (ใช้ร่วม เช็คลิสต์ / เวนเดอร์ / งบ) =====
// เพิ่ม · เปลี่ยนชื่อ · เรียง ▲▼ (wplan_reorder ทั้งชุด) · ซ่อน (ยังนับในยอด แต่ไม่ให้เลือกในรายการใหม่) · ลบ (เฉพาะหมวดที่ไม่มีรายการใช้)
// "เพิ่มหมวดเริ่มต้น" = กดเองเท่านั้น (wplan_import kind categories — หมวดที่มีอยู่แล้วข้าม) ; ไม่มีงบตั้งต้นให้
// ชื่อซ้ำ (ไม่สนตัวพิมพ์เล็ก/ใหญ่) / หมวดที่ยังมีรายการใช้ → เซิร์ฟเวอร์ปฏิเสธพร้อมข้อความไทย (ตรวจซ้ำเสมอ)
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Loader2, Pencil, Plus, Tags, Trash2, X } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { newUuid } from '@/lib/products'
import {
  PLAN_DEFAULT_CATEGORIES, PLAN_LIMITS, PLAN_TEXT_MAX, planDefaultCategoryRows, planNorm,
  type PlanCategory, type PlanCategoryManagerProps,
} from '../contract'
import { sortCategories } from '../usePlan'
import { DialogError, dialogErr, type DialogErr } from './budgetBits'

/** เพิ่มหมวดซ้ำด้วย client_id เดิมแต่เปลี่ยนชื่อแล้ว — หมวดชื่อเดิมถูกบันทึกไปแล้วจากครั้งก่อน ชื่อใหม่ยังไม่ได้เพิ่ม */
export function categoryAlreadySavedText(savedName: string, typed: string): string {
  return `หมวด "${savedName}" บันทึกไว้แล้วจากการกดครั้งก่อน — "${typed}" ยังไม่ได้เพิ่ม กด "เพิ่ม" อีกครั้งถ้าต้องการหมวดนี้ด้วย (หรือเปลี่ยนชื่อหมวด "${savedName}" จากรายการด้านล่าง)`
}

/** จำนวนรายการที่ใช้หมวดนี้ (ที่หน้าจอเห็น — รายการจ่ายเห็นเฉพาะผู้มีสิทธิ์ยอดเงิน ; เซิร์ฟเวอร์ตรวจซ้ำ) */
export function categoryUsage(
  id: string,
  data: { tasks: readonly { category_id: string | null }[]; vendors: readonly { category_id: string | null }[]; payments: readonly { category_id: string | null }[] },
): { tasks: number; vendors: number; payments: number; total: number } {
  const tasks = data.tasks.filter(x => x.category_id === id).length
  const vendors = data.vendors.filter(x => x.category_id === id).length
  const payments = data.payments.filter(x => x.category_id === id).length
  return { tasks, vendors, payments, total: tasks + vendors + payments }
}

/** ลำดับใหม่หลังกด ▲ (dir -1) / ▼ (dir +1) — ขอบบน/ล่าง = null (กดไม่ได้) */
export function moveId(ids: readonly string[], id: string, dir: -1 | 1): string[] | null {
  const i = ids.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= ids.length) return null
  const out = ids.slice()
  out[i] = ids[j]
  out[j] = ids[i]
  return out
}

export default function CategoryManagerDialog({ data, locked, run, notify, onClose }: PlanCategoryManagerProps) {
  const cats = useMemo(() => sortCategories(data.categories), [data.categories])
  const [name, setName] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  /** หมวดตอนกดเปลี่ยนชื่อ (ส่ง updated_at ของตอนนั้น) */
  const [editBase, setEditBase] = useState<PlanCategory | null>(null)
  const [editName, setEditName] = useState('')
  const [confirmDel, setConfirmDel] = useState<PlanCategory | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<DialogErr | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const busyRef = useRef(false)
  const addId = useRef<string | null>(null)
  const seedId = useRef<string | null>(null)

  const full = cats.length >= PLAN_LIMITS.categories
  const missingSeeds = PLAN_DEFAULT_CATEGORIES.filter(d => !cats.some(c => c.seed_key === d.key)).length

  async function guard(key: string, fn: () => Promise<void>) {
    if (busyRef.current || locked) return
    busyRef.current = true
    setBusy(key)
    setErr(null)
    setInfo(null)
    try {
      await fn()
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  function add() {
    const n = name.trim()
    if (!n) { setErr({ text: 'กรุณาใส่ชื่อหมวด', warn: false, conflict: false }); return }
    if (n.length > PLAN_TEXT_MAX.categoryName) { setErr({ text: `ชื่อหมวดยาวได้ไม่เกิน ${PLAN_TEXT_MAX.categoryName} ตัวอักษร`, warn: false, conflict: false }); return }
    void guard('add', async () => {
      if (!addId.current) addId.current = newUuid()
      const res = await run('wplan_save_category', { p_event_id: data.event_id, p: { client_id: addId.current, name: n } })
      if (!res.ok) { setErr(dialogErr(res)); return }
      addId.current = null
      if (res.data.already_saved && planNorm(res.data.row.name) !== planNorm(n)) {
        // ครั้งก่อน (เน็ตหลุด) บันทึกชื่อเดิมไปแล้ว แต่ตอนนี้พิมพ์ชื่ออื่น → ชื่อใหม่ยังไม่ได้เพิ่ม: คงชื่อไว้ในช่อง ให้กดเพิ่มอีกครั้ง
        setErr({ text: categoryAlreadySavedText(res.data.row.name, n), warn: true, conflict: false })
        return
      }
      setName('')
      setInfo(res.data.already_saved ? `มีหมวด "${res.data.row.name}" แล้ว` : `เพิ่มหมวด "${res.data.row.name}" แล้ว`)
    })
  }

  function addDefaults() {
    void guard('seed', async () => {
      if (!seedId.current) seedId.current = newUuid()
      const res = await run('wplan_import', {
        p_event_id: data.event_id,
        p: {
          client_id: seedId.current, kind: 'categories', rows: planDefaultCategoryRows(), dry_run: false,
          create_categories: false, create_vendors: false,
        },
      })
      if (!res.ok) { setErr(dialogErr(res)); return }
      seedId.current = null
      const text = `เพิ่มแล้ว ${res.data.created} หมวด (มีอยู่แล้ว ${res.data.counts.duplicate})`
      setInfo(text)
      notify({ ok: true, text })
    })
  }

  function rename(cur: PlanCategory) {
    const c = editBase && editBase.id === cur.id ? editBase : cur
    const n = editName.trim()
    if (!n) { setErr({ text: 'กรุณาใส่ชื่อหมวด', warn: false, conflict: false }); return }
    if (n.length > PLAN_TEXT_MAX.categoryName) { setErr({ text: `ชื่อหมวดยาวได้ไม่เกิน ${PLAN_TEXT_MAX.categoryName} ตัวอักษร`, warn: false, conflict: false }); return }
    if (n === c.name) { setEditId(null); return }
    void guard(`rename:${c.id}`, async () => {
      const res = await run('wplan_save_category', { p_event_id: data.event_id, p: { id: c.id, updated_at: c.updated_at, name: n } })
      if (!res.ok) { setErr(dialogErr(res)); return }
      setEditId(null)
      setInfo(`เปลี่ยนชื่อเป็น "${res.data.row.name}" แล้ว`)
    })
  }

  function toggleHidden(c: PlanCategory) {
    void guard(`hide:${c.id}`, async () => {
      const res = await run('wplan_save_category', { p_event_id: data.event_id, p: { id: c.id, updated_at: c.updated_at, hidden: !c.hidden } })
      if (!res.ok) { setErr(dialogErr(res)); return }
      setInfo(res.data.row.hidden ? `ซ่อนหมวด "${c.name}" แล้ว — ยอดเดิมยังนับอยู่` : `แสดงหมวด "${c.name}" แล้ว`)
    })
  }

  function move(c: PlanCategory, dir: -1 | 1) {
    const ids = moveId(cats.map(x => x.id), c.id, dir)
    if (!ids) return
    void guard(`move:${c.id}`, async () => {
      const res = await run('wplan_reorder', { p_event_id: data.event_id, p_kind: 'category', p_ids: ids })
      if (!res.ok) setErr(dialogErr(res))
    })
  }

  function remove(c: PlanCategory) {
    void guard(`del:${c.id}`, async () => {
      const res = await run('wplan_delete', { p_kind: 'category', p_id: c.id, p_updated_at: c.updated_at })
      setConfirmDel(null)
      if (!res.ok) { setErr(dialogErr(res)); return }
      setInfo(`ลบหมวด "${c.name}" แล้ว`)
    })
  }

  return (
    <DialogShell
      title="จัดการหมวด"
      subtitle="ใช้ร่วมกันทั้งเช็คลิสต์ เวนเดอร์ และงบ & การจ่ายเงิน"
      icon={<Tags {...ICON_SM} />}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          <DialogError err={err} onReload={onClose} />
          {info && !err && <DialogMessage tone="ok" text={info} />}
          <div className="flex justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>ปิด</button>
          </div>
        </div>
      }
    >
      {locked && <p className="alert-warn">งานนี้แก้ไขไม่ได้แล้ว — ดูได้อย่างเดียว</p>}

      <form
        className="flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={e => { e.preventDefault(); add() }}
      >
        <div className="min-w-0 flex-1">
          <label htmlFor="plan-cat-new" className="field-label">เพิ่มหมวด</label>
          <input
            id="plan-cat-new"
            className="input text-base"
            value={name}
            maxLength={PLAN_TEXT_MAX.categoryName}
            placeholder="เช่น ค่ารถตู้รับส่งญาติ"
            disabled={locked || full}
            onChange={e => setName(e.target.value)}
          />
        </div>
        <button type="submit" className="btn-primary" disabled={locked || full || busy !== null}>
          {busy === 'add' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Plus {...ICON_SM} />}
          เพิ่มหมวด
        </button>
      </form>
      {full && <p className="field-hint">งานหนึ่งมีหมวดได้ไม่เกิน {PLAN_LIMITS.categories} หมวด</p>}

      {missingSeeds > 0 && (
        <div className="rounded-xl border border-gray-200 p-3 space-y-2">
          <p className="text-sm text-gray-700">
            {cats.length === 0 ? 'ยังไม่มีหมวด — ' : ''}เพิ่มหมวดพื้นฐาน {PLAN_DEFAULT_CATEGORIES.length} หมวด (สถานที่และอาหาร ชุดและการแต่งหน้า ภาพนิ่งและวิดีโอ ฯลฯ) — หมวดที่มีอยู่แล้วจะข้าม ไม่มีการตั้งงบให้
          </p>
          <button type="button" className="btn-secondary" disabled={locked || busy !== null} onClick={addDefaults}>
            {busy === 'seed' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Plus {...ICON_SM} />}
            เพิ่มหมวดเริ่มต้น
          </button>
        </div>
      )}

      {cats.length === 0 ? (
        <p className="empty-state">ยังไม่มีหมวด</p>
      ) : (
        <ul className="space-y-2" aria-label="รายการหมวด">
          {cats.map((c, i) => {
            const use = categoryUsage(c.id, data)
            const editing = editId === c.id
            const delTitle = use.total > 0
              ? `ยังมีรายการใช้อยู่ (เช็คลิสต์ ${use.tasks} · เวนเดอร์ ${use.vendors}${data.access.can_money ? ` · รายการจ่าย ${use.payments}` : ''}) — ย้ายรายการออกหรือซ่อนหมวดแทน`
              : 'ลบหมวด'
            return (
              <li key={c.id} className={clsx('card p-3 space-y-2', c.hidden && 'bg-gray-50')}>
                {editing ? (
                  <form className="flex flex-col gap-2 sm:flex-row" onSubmit={e => { e.preventDefault(); rename(c) }}>
                    <label htmlFor={`plan-cat-${c.id}`} className="sr-only">ชื่อหมวดใหม่</label>
                    <input
                      id={`plan-cat-${c.id}`}
                      className="input min-w-0 flex-1 text-base"
                      value={editName}
                      maxLength={PLAN_TEXT_MAX.categoryName}
                      autoFocus
                      onChange={e => setEditName(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <button type="submit" className="btn-primary" disabled={busy !== null}>
                        <Check {...ICON_SM} />บันทึก
                      </button>
                      <button type="button" className="btn-ghost" onClick={() => setEditId(null)}>
                        <X {...ICON_SM} />ยกเลิก
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={clsx('min-w-0 flex-1 break-words font-medium', c.hidden ? 'text-gray-500' : 'text-gray-900')}>
                      {c.name}
                      {c.hidden && <span className="ml-2 text-xs font-normal text-gray-600">(ซ่อน)</span>}
                    </span>
                    <span className="text-xs text-gray-600">
                      ใช้อยู่ {use.total.toLocaleString('en-US')} รายการ
                    </span>
                  </div>
                )}
                {!editing && (
                  <div className="flex flex-wrap gap-1">
                    <button type="button" className="btn-icon" aria-label={`เลื่อน ${c.name} ขึ้น`} disabled={locked || busy !== null || i === 0} onClick={() => move(c, -1)}>
                      <ArrowUp {...ICON_XS} />
                    </button>
                    <button type="button" className="btn-icon" aria-label={`เลื่อน ${c.name} ลง`} disabled={locked || busy !== null || i === cats.length - 1} onClick={() => move(c, 1)}>
                      <ArrowDown {...ICON_XS} />
                    </button>
                    <button type="button" className="btn-ghost min-h-[44px]" disabled={locked || busy !== null} onClick={() => { setEditId(c.id); setEditBase(c); setEditName(c.name); setErr(null) }}>
                      <Pencil {...ICON_XS} />เปลี่ยนชื่อ
                    </button>
                    <button type="button" className="btn-ghost min-h-[44px]" disabled={locked || busy !== null} onClick={() => toggleHidden(c)}>
                      {c.hidden ? <Eye {...ICON_XS} /> : <EyeOff {...ICON_XS} />}
                      {c.hidden ? 'แสดง' : 'ซ่อน'}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost min-h-[44px] text-red-700"
                      title={delTitle}
                      aria-label={use.total > 0 ? `ลบ ${c.name} ไม่ได้: ${delTitle}` : `ลบ ${c.name}`}
                      disabled={locked || busy !== null || use.total > 0}
                      onClick={() => setConfirmDel(c)}
                    >
                      <Trash2 {...ICON_XS} />ลบ
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <p className="field-hint">หมวดที่ซ่อนยังนับในยอดงบ แต่ไม่ให้เลือกในรายการใหม่ · ลบได้เฉพาะหมวดที่ไม่มีรายการใช้</p>

      {confirmDel && (
        <DialogShell
          title="ลบหมวดนี้?"
          subtitle={confirmDel.name}
          tone="err"
          icon={<Trash2 {...ICON_SM} />}
          busy={busy !== null}
          onClose={() => setConfirmDel(null)}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-secondary" onClick={() => setConfirmDel(null)} disabled={busy !== null}>ไม่ลบ</button>
              <button type="button" className="btn-danger" onClick={() => remove(confirmDel)} disabled={busy !== null}>
                {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Trash2 {...ICON_SM} />}
                ลบหมวด
              </button>
            </div>
          }
        >
          <p className="text-sm text-gray-700">ลบแล้วเลือกหมวดนี้ไม่ได้อีก (ประวัติการลบยังอยู่)</p>
        </DialogShell>
      )}
    </DialogShell>
  )
}
