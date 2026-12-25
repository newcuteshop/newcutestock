'use client'
// ===== รายการ & ยอดซอง: การ์ดยอดรวม (ฝ่าย/วิธีรับ/เฉลี่ย/ยกเลิก) · ค้นหา/กรอง/เรียง · แก้ไข/ยกเลิก/กู้คืน/ประวัติรายซอง =====
// เห็นของตัวเอง (own): ยอดเงินเฉพาะซองที่ตัวเองบันทึก + จำนวนซองรวมทั้งงาน (ฐานข้อมูลไม่ส่งยอดของคนอื่นมาเลย)
import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { AlertTriangle, Ban, FileSpreadsheet, History, Pencil, Printer, RotateCcw, Search } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { formatThaiDateTime, formatThaiTime } from '@/lib/format'
import { SIDE_LABEL, type SeatSide } from '@/lib/seating'
import {
  ENV_FILTER_LABEL, ENV_METHOD_LABEL, ENV_SORT_LABEL, envBaht, envFilterRows, envGroupTotals, envTotalsOf,
  type EnvFilter, type EnvSort, type SeatEnvelope,
} from '@/lib/seatingEnvelopes'
import { seatClean, seatNorm, thaiCollator } from '@/lib/seatingSearch'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import type { EnvBookState } from './useEnvelopeBook'
import EditEnvelopeDialog from './EditEnvelopeDialog'
import VoidEnvelopeDialog from './VoidEnvelopeDialog'
import EnvHistoryDialog from './EnvHistoryDialog'
import { downloadEnvCsv } from './envCsv'
import { ENV_SIDES, canEditEnvelope } from './envUi'
import CountUp from '@/components/motion/CountUp'

const PAGE = 200
const FILTERS: EnvFilter[] = ['all', 'groom', 'bride', 'both', 'cash', 'transfer', 'other', 'no_amount', 'mine', 'void']
const keyOf = (s: string) => seatNorm(seatClean(s))

export default function EnvelopeList({ book, onPrint }: { book: EnvBookState; onPrint(): void }) {
  const { event } = useSeatEvent()
  const readOnly = !event || event.archived || !!event.purged_at
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<EnvFilter>('all')
  const [sort, setSort] = useState<EnvSort>('new')
  const [limit, setLimit] = useState(PAGE)
  const [editId, setEditId] = useState<string | null>(null)
  const [voidTarget, setVoidTarget] = useState<{ id: string; mode: 'void' | 'unvoid' } | null>(null)
  const [historyFor, setHistoryFor] = useState<SeatEnvelope | 'all' | null>(null)
  const [toast, setToast] = useToast()

  const own = book.view === 'own'
  const manager = book.view === 'manager'
  const filters = own ? FILTERS.filter(f => f !== 'mine') : FILTERS
  const lastCountAt = book.totals?.last_count_at ?? null

  const counts = useMemo(() => {
    const m = new Map<EnvFilter, number>()
    for (const f of FILTERS) m.set(f, envFilterRows(book.envelopes, f, '', 'new', keyOf, thaiCollator).length)
    return m
  }, [book.envelopes])
  const rows = useMemo(() => envFilterRows(book.envelopes, filter, q, sort, keyOf, thaiCollator), [book.envelopes, filter, q, sort])
  const shownTotals = useMemo(() => envTotalsOf(rows), [rows])

  const editEnv = editId ? book.byId.get(editId) ?? null : null
  const voidEnv = voidTarget ? book.byId.get(voidTarget.id) ?? null : null

  return (
    <div className="space-y-4">
      {own ? <OwnTotals book={book} /> : <AllTotals book={book} />}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="relative min-w-0 flex-1">
          <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <label htmlFor="env-list-q" className="sr-only">ค้นหาซอง</label>
          <input
            id="env-list-q"
            type="search"
            className="input pl-10"
            value={q}
            placeholder="ค้นหาชื่อ / เลขซอง / หมายเหตุ"
            autoComplete="off"
            onChange={e => { setQ(e.target.value); setLimit(PAGE) }}
          />
        </div>
        <div>
          <label htmlFor="env-list-sort" className="sr-only">เรียง</label>
          <select id="env-list-sort" className="input" value={sort} onChange={e => setSort(e.target.value as EnvSort)}>
            {(Object.keys(ENV_SORT_LABEL) as EnvSort[]).map(s => <option key={s} value={s}>{ENV_SORT_LABEL[s]}</option>)}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="ตัวกรองซอง">
        {filters.map(f => (
          <button
            key={f}
            type="button"
            className="chip-toggle lift-hover lift-seg"
            aria-pressed={filter === f}
            onClick={() => { setFilter(f); setLimit(PAGE) }}
          >
            {ENV_FILTER_LABEL[f]} ({(counts.get(f) ?? 0).toLocaleString('en-US')})
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-700">
          แสดง {rows.length.toLocaleString('en-US')} ซอง
          {filter !== 'void' && ` · รวม ${envBaht(shownTotals.sum)}`}
        </p>
        <div className="flex flex-wrap gap-2">
          {!own && (
            <>
              <button type="button" className="btn-secondary" onClick={onPrint}>
                <Printer {...ICON_SM} />
                พิมพ์สรุปให้บ่าวสาว
              </button>
              <button type="button" className="btn-secondary" disabled={!event || rows.length === 0} onClick={() => event && downloadEnvCsv(event, rows)}>
                <FileSpreadsheet {...ICON_SM} />
                ส่งออก CSV (ที่แสดงอยู่ {rows.length} ซอง)
              </button>
            </>
          )}
          {manager && (
            <button type="button" className="btn-secondary" onClick={() => setHistoryFor('all')}>
              <History {...ICON_SM} />
              ประวัติการแก้ไข
            </button>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="empty-state">{book.envelopes.length === 0 ? (own ? 'ยังไม่มีซองที่คุณบันทึก' : 'ยังไม่มีบันทึกซอง') : 'ไม่พบซองตามที่ค้นหา/กรอง'}</p>
      ) : (
        <ul className="space-y-2">
          {rows.slice(0, limit).map(e => {
            const editable = !readOnly && canEditEnvelope(book.view, e, lastCountAt)
            return (
              <li key={e.id} className="card flex items-start gap-3 p-3">
                <p className={clsx('w-14 shrink-0 text-xl font-bold tabular-nums', e.voided ? 'text-gray-500 line-through' : 'text-gray-900')}>#{e.no}</p>
                <div className="min-w-0 flex-1">
                  <p className={clsx('break-words font-semibold', e.voided ? 'text-gray-500 line-through' : 'text-gray-900')}>
                    {e.giver_name}
                    {e.party_id && <span className="chip ml-2 bg-brand-50 align-middle text-xs font-normal text-brand-800 no-underline">ในรายชื่อแขก</span>}
                    {e.voided && <span className="chip ml-2 bg-gray-100 align-middle text-xs font-normal text-gray-700">ยกเลิก</span>}
                  </p>
                  <p className="text-sm text-gray-600 break-words">
                    {[SIDE_LABEL[e.side], ENV_METHOD_LABEL[e.method], `${formatThaiTime(e.received_at)} น.`, e.desk, e.recorded_by_name ? `โดย ${e.recorded_by_name}` : null,
                      e.edit_count > 0 ? `แก้ไขแล้ว ${e.edit_count} ครั้ง` : null].filter(Boolean).join(' · ')}
                  </p>
                  {e.note && <p className="text-sm text-gray-800 break-words">{e.note}</p>}
                  {e.voided && e.void_reason && <p className="text-sm text-gray-700 break-words">เหตุผล: {e.void_reason}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <p className={clsx('tabular-nums', e.voided ? 'text-gray-500 line-through' : e.amount === null ? 'text-gray-500' : 'font-semibold text-gray-900')}>
                    {envBaht(e.amount)}
                  </p>
                  <div className="flex">
                    {editable && (
                      <>
                        <button type="button" className="btn-icon btn-icon-plain" aria-label={`แก้ไขซองเลขที่ ${e.no}`} onClick={() => setEditId(e.id)}>
                          <Pencil {...ICON_SM} />
                        </button>
                        <button type="button" className="btn-icon btn-icon-danger" aria-label={`ยกเลิกซองเลขที่ ${e.no}`} onClick={() => setVoidTarget({ id: e.id, mode: 'void' })}>
                          <Ban {...ICON_SM} />
                        </button>
                      </>
                    )}
                    {manager && e.voided && !readOnly && (
                      <button type="button" className="btn-icon btn-icon-plain" aria-label={`กู้คืนซองเลขที่ ${e.no}`} onClick={() => setVoidTarget({ id: e.id, mode: 'unvoid' })}>
                        <RotateCcw {...ICON_SM} />
                      </button>
                    )}
                    {manager && (
                      <button type="button" className="btn-icon btn-icon-plain" aria-label={`ประวัติซองเลขที่ ${e.no}`} onClick={() => setHistoryFor(e)}>
                        <History {...ICON_SM} />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {rows.length > limit && (
        <button type="button" className="btn-secondary w-full" onClick={() => setLimit(l => l + PAGE)}>
          แสดงเพิ่มอีก {Math.min(PAGE, rows.length - limit)} ซอง
        </button>
      )}

      {editEnv && (
        <EditEnvelopeDialog
          key={editEnv.id}
          book={book}
          envelope={editEnv}
          onClose={() => setEditId(null)}
          onDone={t => { setEditId(null); setToast({ ok: true, text: t }) }}
        />
      )}
      {voidEnv && voidTarget && (
        <VoidEnvelopeDialog
          key={`${voidEnv.id}-${voidTarget.mode}`}
          book={book}
          envelope={voidEnv}
          mode={voidTarget.mode}
          onClose={() => setVoidTarget(null)}
          onDone={t => { setVoidTarget(null); setToast({ ok: true, text: t }) }}
        />
      )}
      {historyFor && event && (
        <EnvHistoryDialog eventId={event.id} envelope={historyFor === 'all' ? null : historyFor} onClose={() => setHistoryFor(null)} />
      )}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="stat-card p-3">
      <p className="text-sm text-gray-600">{label}</p>
      <p className="text-xl font-bold tabular-nums text-gray-900"><CountUp text={value} /></p>
      <p className="text-xs text-gray-600 break-words">{sub}</p>
    </div>
  )
}

function AllTotals({ book }: { book: EnvBookState }) {
  const t = book.totals
  if (!t) return null
  const g = envGroupTotals(t)
  const stale = t.after_count > 0 || t.changed_after_count > 0
  return (
    <section className="space-y-3" aria-label="ยอดรวมซอง">
      <div className="card p-4">
        <p className="text-sm text-gray-600">รวมทั้งหมด</p>
        <p className="text-3xl font-extrabold tabular-nums text-gray-900"><CountUp text={envBaht(t.sum ?? 0)} /></p>
        <p className="text-sm text-gray-700">
          {t.count.toLocaleString('en-US')} ซอง · ไม่ระบุยอด {t.no_amount}
          {t.avg !== null ? ` · เฉลี่ย ${envBaht(t.avg)} ต่อซอง (คิดเฉพาะซองที่ใส่ยอด)` : ''}
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {ENV_SIDES.map(s => (
          <Stat key={s} label={SIDE_LABEL[s]} value={envBaht(g.side[s].sum ?? 0)} sub={`${g.side[s].count} ซอง · ไม่ระบุยอด ${g.side[s].no_amount}`} />
        ))}
      </div>
      <p className="text-sm text-gray-700">
        {(['cash', 'transfer', 'other'] as const).map(m => `${ENV_METHOD_LABEL[m]} ${envBaht(g.method[m].sum ?? 0)}`).join(' · ')}
        {` · ยกเลิก ${t.void_count} ซอง (ไม่นับในยอด)`}
      </p>
      {t.last_count_at && stale && (
        <p className="alert-warn">
          <AlertTriangle {...ICON_SM} />
          <span>
            หลังนับเงินปิดยอดเมื่อ {formatThaiDateTime(t.last_count_at)} มีซองใหม่ {t.after_count} ซอง / แก้ไข {t.changed_after_count} รายการ — ควรนับใหม่
          </span>
        </p>
      )}
    </section>
  )
}

function OwnTotals({ book }: { book: EnvBookState }) {
  const t = book.totals
  const mine = useMemo(() => envTotalsOf(book.envelopes.filter(e => e.mine)), [book.envelopes])
  if (!t) return null
  const g = envGroupTotals(t)
  const sideCount = (s: SeatSide) => g.side[s].count
  return (
    <section className="card space-y-1 p-4" aria-label="ยอดของฉัน">
      <p className="text-gray-900">
        ทั้งงานมี {t.count.toLocaleString('en-US')} ซอง (เจ้าบ่าว {sideCount('groom')} · เจ้าสาว {sideCount('bride')} · ทั้งสองฝ่าย {sideCount('both')})
      </p>
      <p className="text-lg font-semibold text-gray-900">
        คุณบันทึก {mine.count.toLocaleString('en-US')} ซอง รวม {envBaht(mine.sum ?? 0)} (ไม่ระบุยอด {mine.no_amount})
      </p>
      <p className="text-sm text-gray-600">ยอดรวมทั้งงานดูได้เฉพาะผู้จัดการ</p>
    </section>
  )
}
