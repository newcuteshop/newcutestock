'use client'
// ===== แท็บวางแผนงาน › เวนเดอร์ =====
// การ์ดสรุปรายหมวด (มี · จองแล้ว · งานค้าง — ตัวเลขจาก summary ของเซิร์ฟเวอร์ ; แตะ = กรองหมวด) · กรองสถานะ · ค้นหา
// มือถือ = การ์ดซ้อน ; จอใหญ่ (lg) = ตาราง · เปลี่ยนสถานะได้ทันทีจากแต่ละแถว · เพิ่ม/แก้ไข/ลบ · นำเข้าจากชีต
// ราคาที่เสนอเห็นเฉพาะผู้มีสิทธิ์ยอดเงิน ; งานที่เก็บถาวร/ลบข้อมูลส่วนตัวแล้ว (locked) = ดูได้อย่างเดียว
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import {
  Ban, CheckCircle2, FileSpreadsheet, Globe, History, Info, MapPin, MessageCircle, Pencil, Phone, Plus, Search, Store, Tags,
  Trash2, UserRound, Users,
} from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM, ICON_XS } from '@/components/theme/icons'
import {
  PLAN_HINT, PLAN_NO_MONEY_MSG, PLAN_VENDOR_STATUSES, PLAN_VENDOR_STATUS_LABEL, planCategoryOptions, planMoney, planSafeUrl,
  type PlanCategory, type PlanRunner, type PlanVendor, type PlanVendorStatus, type PlanVendorsProps,
} from '../contract'
import VendorDialog from './VendorDialog'
import {
  VENDOR_CAT_ALL, VENDOR_CAT_NONE, filterVendors, planPhoneHref, vendorCategoryCards, vendorStatusClass, vendorWebsiteLabel,
  type VendorStatusFilter,
} from './vendorUi'

type Editing = { vendor: PlanVendor | null; seq: number }

export default function VendorsPanel(props: PlanVendorsProps) {
  const { event, data, locked, run, notify, openCategories, openImport, openHistory } = props
  const canMoney = data.access.can_money
  const [status, setStatus] = useState<VendorStatusFilter>('all')
  const [cat, setCat] = useState<string>(VENDOR_CAT_ALL)
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<Editing | null>(null)
  const [deleting, setDeleting] = useState<PlanVendor | null>(null)
  const [pending, setPending] = useState<Readonly<Record<string, PlanVendorStatus>>>({})
  const seq = useRef(0)

  const catName = useMemo(() => {
    const m = new Map<string, PlanCategory>()
    data.categories.forEach(c => m.set(c.id, c))
    return m
  }, [data.categories])
  const cards = useMemo(() => vendorCategoryCards(data.summary.vendors.by_category, data.categories), [data.summary.vendors.by_category, data.categories])
  const rows = useMemo(() => filterVendors(data.vendors, data.categories, { status, category: cat, q }), [data.vendors, data.categories, status, cat, q])
  const catOptions = useMemo(() => planCategoryOptions(data.categories, cat !== VENDOR_CAT_ALL && cat !== VENDOR_CAT_NONE ? cat : null), [data.categories, cat])
  const byStatus = data.summary.vendors.by_status
  const total = data.summary.vendors.total
  const filtered = status !== 'all' || cat !== VENDOR_CAT_ALL || q.trim() !== ''

  const categoryLabel = (id: string | null) => {
    if (!id) return 'ไม่ระบุหมวด'
    const c = catName.get(id)
    return c ? `${c.name}${c.hidden ? ' (ซ่อน)' : ''}` : 'หมวดที่ถูกลบ'
  }

  function openNew() {
    seq.current++
    setEditing({ vendor: null, seq: seq.current })
  }
  function openEdit(v: PlanVendor) {
    seq.current++
    setEditing({ vendor: v, seq: seq.current })
  }

  async function quickStatus(v: PlanVendor, s: PlanVendorStatus) {
    if (locked || s === v.status || pending[v.id]) return
    setPending(p => ({ ...p, [v.id]: s }))
    try {
      const res = await run('wplan_save_vendor', { p_event_id: event.id, p: { id: v.id, updated_at: v.updated_at, status: s } })
      if (res.ok) notify({ ok: true, text: `"${res.data.row.name}" → ${PLAN_VENDOR_STATUS_LABEL[res.data.row.status]}` })
      else notify({ ok: false, text: res.error })
    } finally {
      setPending(p => {
        const next = { ...p }
        delete next[v.id]
        return next
      })
    }
  }

  const statusSelect = (v: PlanVendor, className?: string) => (
    <select
      className={clsx('input', className)}
      aria-label={`สถานะของ ${v.name}`}
      value={pending[v.id] ?? v.status}
      disabled={locked || !!pending[v.id]}
      onChange={e => void quickStatus(v, e.target.value as PlanVendorStatus)}
    >
      {PLAN_VENDOR_STATUSES.map(s => <option key={s} value={s}>{PLAN_VENDOR_STATUS_LABEL[s]}</option>)}
    </select>
  )

  const actions = (v: PlanVendor) => (
    <div className="flex shrink-0">
      <button type="button" className="btn-icon btn-icon-plain" aria-label={`แก้ไข ${v.name}`} disabled={locked} onClick={() => openEdit(v)}>
        <Pencil {...ICON_SM} />
      </button>
      <button type="button" className="btn-icon btn-icon-plain" aria-label={`ประวัติของ ${v.name}`} onClick={() => openHistory('vendor', v.id, v.name)}>
        <History {...ICON_SM} />
      </button>
      <button type="button" className="btn-icon btn-icon-plain btn-icon-danger" aria-label={`ลบ ${v.name}`} disabled={locked} onClick={() => setDeleting(v)}>
        <Trash2 {...ICON_SM} />
      </button>
    </div>
  )

  return (
    <section className="space-y-4" aria-label="เวนเดอร์">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="section-title">
          <Store {...ICON} />
          เวนเดอร์
          <span className="text-sm font-normal text-gray-600">
            {total.toLocaleString('en-US')} ราย · จองแล้ว {byStatus.booked.toLocaleString('en-US')}
          </span>
        </h3>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={locked} onClick={openNew}>
            <Plus {...ICON_SM} />
            เพิ่มเวนเดอร์
          </button>
          <button type="button" className="btn-secondary" disabled={locked} onClick={() => openImport('vendors')}>
            <FileSpreadsheet {...ICON_SM} />
            นำเข้าจากชีต
          </button>
          <button type="button" className="btn-secondary" onClick={openCategories}>
            <Tags {...ICON_SM} />
            จัดการหมวด
          </button>
          <button type="button" className="btn-ghost" onClick={() => openHistory('vendor', null, 'เวนเดอร์ทั้งหมด')}>
            <History {...ICON_SM} />
            ประวัติ
          </button>
        </div>
      </div>

      {!canMoney && (
        <p className="alert-info">
          <Info {...ICON_SM} />
          <span className="min-w-0 break-words">{PLAN_NO_MONEY_MSG}</span>
        </p>
      )}

      {cards.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6" role="group" aria-label="สรุปเวนเดอร์ตามหมวด (แตะเพื่อกรอง)">
          {cards.map(c => {
            const key = c.categoryId ?? VENDOR_CAT_NONE
            const pressed = cat === key
            return (
              <button
                key={key}
                type="button"
                aria-pressed={pressed}
                onClick={() => setCat(pressed ? VENDOR_CAT_ALL : key)}
                className={clsx(
                  'card card-hover min-h-[44px] min-w-0 p-3 text-left',
                  pressed && 'border-brand-400 ring-2 ring-brand-300',
                  c.hidden && 'opacity-75',
                )}
              >
                <span className="flex items-start gap-1.5 text-sm font-semibold text-gray-900">
                  {c.booked > 0 && <CheckCircle2 {...ICON_XS} className="mt-0.5 shrink-0 text-green-700" />}
                  <span className="min-w-0 break-words">{c.name}{c.hidden ? ' (ซ่อน)' : ''}</span>
                </span>
                <span className="mt-1 block text-xs text-gray-600">
                  มี {c.listed} · จองแล้ว {c.booked} ·{' '}
                  <span className={c.openTasks > 0 ? 'text-amber-800' : undefined}>งานค้าง {c.openTasks}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="กรองตามสถานะ">
        <button type="button" className="chip-toggle lift-hover lift-seg min-h-[44px]" aria-pressed={status === 'all'} onClick={() => setStatus('all')}>
          ทั้งหมด ({total.toLocaleString('en-US')})
        </button>
        {PLAN_VENDOR_STATUSES.map(s => (
          <button
            key={s}
            type="button"
            className="chip-toggle lift-hover lift-seg min-h-[44px]"
            aria-pressed={status === s}
            onClick={() => setStatus(status === s ? 'all' : s)}
          >
            {PLAN_VENDOR_STATUS_LABEL[s]} ({(byStatus[s] ?? 0).toLocaleString('en-US')})
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <label htmlFor="plan-vendor-q" className="sr-only">ค้นหาเวนเดอร์</label>
          <input
            id="plan-vendor-q"
            type="search"
            className="input pl-10"
            value={q}
            placeholder="ค้นหาชื่อ / ผู้ติดต่อ / เบอร์ / หมายเหตุ"
            autoComplete="off"
            onChange={e => setQ(e.target.value)}
          />
        </div>
        <div className="sm:w-64">
          <label htmlFor="plan-vendor-cat" className="sr-only">กรองตามหมวด</label>
          <select id="plan-vendor-cat" className="input" value={cat} onChange={e => setCat(e.target.value)}>
            <option value={VENDOR_CAT_ALL}>ทุกหมวด</option>
            {catOptions.map(c => <option key={c.id} value={c.id}>{c.name}{c.hidden ? ' (ซ่อน)' : ''}</option>)}
            <option value={VENDOR_CAT_NONE}>ไม่ระบุหมวด</option>
          </select>
        </div>
      </div>

      {data.vendors.length === 0 ? (
        <div className="card empty-state">
          <Store {...ICON} className="text-gray-400" />
          <p className="empty-state-title">ยังไม่มีเวนเดอร์</p>
          <p>จดร้าน/ทีมที่ติดต่อไว้ (สถานที่ ช่างภาพ ชุด ดอกไม้ …) แล้วเปลี่ยนสถานะเมื่อจองแล้ว — เวนเดอร์ที่จองแล้วจะเลือกได้ในรายการจ่ายเงิน</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <button type="button" className="btn-primary" disabled={locked} onClick={openNew}>
              <Plus {...ICON_SM} />
              เพิ่มเวนเดอร์
            </button>
            <button type="button" className="btn-secondary" disabled={locked} onClick={() => openImport('vendors')}>
              <FileSpreadsheet {...ICON_SM} />
              นำเข้าจากชีต
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-gray-700" aria-live="polite">
              แสดง {rows.length.toLocaleString('en-US')} จาก {data.vendors.length.toLocaleString('en-US')} ราย
            </p>
            {filtered && (
              <button type="button" className="btn-ghost" onClick={() => { setStatus('all'); setCat(VENDOR_CAT_ALL); setQ('') }}>
                ล้างตัวกรอง
              </button>
            )}
          </div>

          {rows.length === 0 ? (
            <p className="card empty-state">ไม่พบเวนเดอร์ตามที่ค้นหา/กรอง</p>
          ) : (
            <>
              {/* มือถือ/แท็บเล็ต: การ์ด */}
              <ul className="space-y-2 lg:hidden">
                {rows.map(v => (
                  <li key={v.id} className={clsx('card space-y-2 p-3', v.status === 'declined' && 'opacity-80')}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words font-semibold text-gray-900">{v.name}</p>
                        <p className="break-words text-sm text-gray-600">{categoryLabel(v.category_id)}</p>
                      </div>
                      <span className={clsx('chip shrink-0 text-xs', vendorStatusClass(v.status))}>{PLAN_VENDOR_STATUS_LABEL[v.status]}</span>
                    </div>
                    <VendorFacts v={v} canMoney={canMoney} />
                    {v.note && <p className="whitespace-pre-line break-words text-sm text-gray-800">{v.note}</p>}
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">{statusSelect(v)}</div>
                      {actions(v)}
                    </div>
                  </li>
                ))}
              </ul>

              {/* จอใหญ่: ตาราง */}
              <div className="card hidden lg:block">
                <div className="table-wrap">
                  <table className="table-soft">
                    <thead>
                      <tr>
                        <th>เวนเดอร์</th>
                        <th>หมวด</th>
                        <th>สถานะ</th>
                        <th>ติดต่อ</th>
                        <th className="text-right">รับแขกได้</th>
                        {canMoney && <th className="text-right">ราคาที่เสนอ</th>}
                        <th className="w-px"><span className="sr-only">จัดการ</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(v => (
                        <tr key={v.id} className={clsx(v.status === 'declined' && 'opacity-80')}>
                          <td className="min-w-[12rem] align-top">
                            <p className="break-words font-semibold text-gray-900">{v.name}</p>
                            {v.contact_name && <p className="break-words text-sm text-gray-600">ติดต่อ {v.contact_name}</p>}
                            {v.note && <p className="mt-1 whitespace-pre-line break-words text-xs text-gray-700">{v.note}</p>}
                          </td>
                          <td className="align-top text-sm text-gray-700">{categoryLabel(v.category_id)}</td>
                          <td className="w-48 align-top">{statusSelect(v)}</td>
                          <td className="min-w-[12rem] align-top">
                            <VendorFacts v={v} canMoney={false} compact />
                          </td>
                          <td className="align-top text-right tabular-nums text-gray-800">
                            {v.capacity !== null ? v.capacity.toLocaleString('en-US') : '—'}
                          </td>
                          {canMoney && (
                            <td className="align-top text-right tabular-nums text-gray-900">
                              {planMoney(v.price)}
                              {(v.payments_count ?? 0) > 0 && <p className="text-xs text-gray-600">มีรายการจ่าย {v.payments_count} รายการ</p>}
                            </td>
                          )}
                          <td className="align-top">{actions(v)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {editing && (
        <VendorDialog
          key={editing.seq}
          eventId={event.id}
          data={data}
          locked={locked}
          run={run}
          vendor={editing.vendor}
          defaults={!editing.vendor && cat !== VENDOR_CAT_ALL && cat !== VENDOR_CAT_NONE ? { category_id: cat } : undefined}
          onClose={() => setEditing(null)}
          onSaved={text => { setEditing(null); notify({ ok: true, text }) }}
        />
      )}
      {deleting && (
        <DeleteVendorDialog
          key={deleting.id}
          eventId={event.id}
          vendor={deleting}
          locked={locked}
          canMoney={canMoney}
          run={run}
          onClose={() => setDeleting(null)}
          onDone={text => { setDeleting(null); notify({ ok: true, text }) }}
        />
      )}
    </section>
  )
}

/** ข้อมูลติดต่อ: ผู้ติดต่อ · โทร (ลิงก์ tel:) · LINE · เว็บไซต์ (ลิงก์เฉพาะ http/https) · ที่อยู่ · รับแขก · ราคา */
function VendorFacts({ v, canMoney, compact = false }: { v: PlanVendor; canMoney: boolean; compact?: boolean }) {
  const tel = planPhoneHref(v.phone)
  const web = planSafeUrl(v.website)
  const items: JSX.Element[] = []
  if (!compact && v.contact_name) {
    items.push(
      <span key="c" className="inline-flex items-center gap-1 text-gray-700">
        <UserRound {...ICON_XS} />
        {v.contact_name}
      </span>,
    )
  }
  if (v.phone) {
    items.push(tel ? (
      <a key="p" href={tel} className="inline-flex min-h-[44px] items-center gap-1 font-medium text-brand-700 underline-offset-2 hover:underline lg:min-h-0">
        <Phone {...ICON_XS} />
        {v.phone}
      </a>
    ) : (
      <span key="p" className="inline-flex items-center gap-1 text-gray-700"><Phone {...ICON_XS} />{v.phone}</span>
    ))
  }
  if (v.line_id) {
    items.push(
      <span key="l" className="inline-flex items-center gap-1 break-all text-gray-700">
        <MessageCircle {...ICON_XS} />
        LINE {v.line_id}
      </span>,
    )
  }
  if (v.website) {
    items.push(web ? (
      <a
        key="w"
        href={web}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-[44px] min-w-0 items-center gap-1 break-all text-brand-700 underline-offset-2 hover:underline lg:min-h-0"
      >
        <Globe {...ICON_XS} />
        {vendorWebsiteLabel(web)}
      </a>
    ) : (
      <span key="w" className="inline-flex items-center gap-1 break-all text-gray-700"><Globe {...ICON_XS} />{v.website}</span>
    ))
  }
  if (v.address) {
    items.push(
      <span key="a" className="inline-flex min-w-0 items-start gap-1 break-words text-gray-700">
        <MapPin {...ICON_XS} className="mt-0.5 shrink-0" />
        <span className="min-w-0 whitespace-pre-line">{v.address}</span>
      </span>,
    )
  }
  if (!compact && v.capacity !== null) {
    items.push(
      <span key="cap" className="inline-flex items-center gap-1 text-gray-700">
        <Users {...ICON_XS} />
        รับแขกได้ {v.capacity.toLocaleString('en-US')} คน
      </span>,
    )
  }
  if (!compact && canMoney && v.price !== null) {
    items.push(
      <span key="price" className="tabular-nums text-gray-900">
        ราคาที่เสนอ <span className="font-semibold">{planMoney(v.price)}</span>
      </span>,
    )
  }
  if (!compact && canMoney && (v.payments_count ?? 0) > 0) {
    items.push(
      <span key="pay" className="text-gray-700">มีรายการจ่าย {v.payments_count} รายการ</span>,
    )
  }
  if (items.length === 0) return compact ? <span className="text-sm text-gray-500">—</span> : null
  return <div className={clsx('flex text-sm', compact ? 'flex-col gap-1' : 'flex-wrap gap-x-4 gap-y-0.5')}>{items}</div>
}

/**
 * ข้อความเมื่อลบเวนเดอร์ไม่ได้ — ผู้ไม่มีสิทธิ์ดูยอดเงินห้ามรู้ว่ามีรายการจ่าย/ราคาผูกอยู่ (ข้อความกลาง แบบเดียวกับเซิร์ฟเวอร์)
 */
export function vendorDeleteBlockedText(canMoney: boolean): string {
  const declined = `"${PLAN_VENDOR_STATUS_LABEL.declined}"`
  return canMoney
    ? `เวนเดอร์นี้มีรายการจ่ายเงินอยู่ — ลบไม่ได้ ให้เปลี่ยนสถานะเป็น ${declined} แทน (ประวัติการจ่ายยังอยู่ครบ)`
    : `เวนเดอร์นี้ยังมีข้อมูลที่ผูกอยู่ — ลบไม่ได้ ให้เปลี่ยนสถานะเป็น ${declined} แทน`
}

/** ยืนยันลบเวนเดอร์ — มีข้อมูลผูกอยู่ (รายการจ่ายเงิน) = ลบไม่ได้ (เสนอเปลี่ยนเป็น "ไม่เลือก" แทน) */
function DeleteVendorDialog({
  eventId, vendor, locked, canMoney, run, onClose, onDone,
}: {
  eventId: string
  vendor: PlanVendor
  locked: boolean
  canMoney: boolean
  run: PlanRunner
  onClose: () => void
  onDone: (text: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const [inUse, setInUse] = useState(canMoney && (vendor.payments_count ?? 0) > 0)
  const [conflict, setConflict] = useState(false)
  const busyRef = useRef(false)

  async function guard(fn: () => Promise<void>) {
    if (busyRef.current || locked) return
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try { await fn() } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const remove = () => guard(async () => {
    const res = await run('wplan_delete', { p_kind: 'vendor', p_id: vendor.id, p_updated_at: vendor.updated_at })
    if (res.ok) { onDone(`ลบเวนเดอร์ "${vendor.name}" แล้ว`); return }
    if (res.hint === PLAN_HINT.vendorInUse) setInUse(true)
    if (res.conflict) setConflict(true)
    setMsg({ tone: res.answered && !res.conflict ? 'err' : 'warn', text: res.error })
  })

  const decline = () => guard(async () => {
    const res = await run('wplan_save_vendor', { p_event_id: eventId, p: { id: vendor.id, updated_at: vendor.updated_at, status: 'declined' } })
    if (res.ok) { onDone(`"${vendor.name}" → ${PLAN_VENDOR_STATUS_LABEL.declined}`); return }
    if (res.conflict) setConflict(true)
    setMsg({ tone: res.answered && !res.conflict ? 'err' : 'warn', text: res.error })
  })

  return (
    <DialogShell
      title="ลบเวนเดอร์"
      subtitle={vendor.name}
      icon={<Trash2 {...ICON} />}
      tone="err"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
              {conflict ? 'โหลดข้อมูลล่าสุด' : 'ยกเลิก'}
            </button>
            {!conflict && vendor.status !== 'declined' && (
              <button type="button" className="btn-secondary" onClick={() => void decline()} disabled={busy || locked}>
                <Ban {...ICON_SM} />
                เปลี่ยนเป็น &quot;{PLAN_VENDOR_STATUS_LABEL.declined}&quot;
              </button>
            )}
            {!conflict && (
              <button type="button" className="btn-danger" onClick={() => void remove()} disabled={busy || locked || inUse}>
                <Trash2 {...ICON_SM} />
                {busy ? 'กำลังลบ...' : 'ลบเวนเดอร์'}
              </button>
            )}
          </div>
        </>
      }
    >
      {inUse ? (
        <p className="alert-warn">
          <Info {...ICON_SM} />
          <span className="min-w-0 break-words">{vendorDeleteBlockedText(canMoney)}</span>
        </p>
      ) : (
        <p className="break-words text-gray-800">
          ลบ &quot;{vendor.name}&quot; ออกจากรายการเวนเดอร์? ถ้าแค่ไม่ได้เลือกร้านนี้ แนะนำให้เปลี่ยนสถานะเป็น
          &quot;{PLAN_VENDOR_STATUS_LABEL.declined}&quot; แทน เพื่อเก็บข้อมูลการติดต่อไว้ดูภายหลัง
        </p>
      )}
    </DialogShell>
  )
}
