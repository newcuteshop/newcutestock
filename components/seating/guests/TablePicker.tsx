'use client'
// ===== ร้านผังงานแต่ง (แท็บแขก): หน้าต่างเลือกโต๊ะแบบเร็ว — 08/12/2569 บอส "การจัดแขกลงโต๊ะต้องง่ายและสะดวก" =====
// เปิดจากปุ่มโต๊ะในแถว (1 รายชื่อ) หรือแถบล่าง "ย้ายไปโต๊ะ…" (หลายรายชื่อ) — แตะโต๊ะครั้งเดียว = จัดทันที (ย้อนกลับได้ที่โทสต์)
// - พิมพ์รหัส/ชื่อโต๊ะเพื่อกรอง (Enter = โต๊ะแรกที่ตรง) ; โต๊ะแบ่งตามโซน สีโซนเดียวกับเก้าอี้ในผัง
// - ทุกโต๊ะมี "ใช้/ทั้งหมด" + แถบความเต็มสีเดียวกับผัง (ว่าง เขียว · ใกล้เต็ม อำพัน · เต็ม น้ำตาล · เกิน แดง) — ไม่นับคนที่กำลังย้าย
// - "แนะนำ" ด้านบน (guestUx.suggestTables): ตามไฟล์ > กลุ่มเดียวกัน > ฝ่ายเดียวกัน > ความสำคัญเดียวกัน > เติมโต๊ะให้เต็มพอดี > โต๊ะว่าง
// - รายชื่อที่อยู่ในกลุ่ม → เลือก "ทั้งกลุ่ม (N คน)" ได้ (คนในกลุ่มที่ยังไม่มีโต๊ะ)
// - โต๊ะที่นั่งไม่พอยังแตะได้ → ระบบถามก่อนจัดเกิน (OverCapacityDialog เดิม) ; โต๊ะมีเลขที่นั่ง = ระบบเลือกเก้าอี้ติดกันให้ (เลือกเองได้ทีหลัง)
import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { Armchair, Lock, MoveRight, Search, Sparkles, UserMinus, X } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { partyNeed, type SeatParty } from '@/lib/seating'
import { fileTableCodes } from '@/lib/seatingFileCode'
import { STATE_STYLE } from '@/lib/seatingTheme'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import {
  commonValue, countText, fillKey, fillPct, filterTables, groupMoveIds, peopleOf, suggestTables, tableOccupancy,
  zoneGroups, zoneTitle, type Suggestion,
} from './guestUx'
import { partyLabel } from './partyBits'
import type { TableInfo, TableInfoSet } from './TableButton'

export default function TablePicker({
  ids, prio, info, onPick, onClose, locked,
}: {
  /** รายชื่อที่กำลังจัด (1 = จากแถว · หลายรายการ = เลือกไว้) */
  ids: readonly string[]
  prio: ReadonlyMap<string, string>
  info: TableInfoSet
  onPick: (ids: string[], tableId: string | null) => void
  onClose: () => void
  locked: boolean
}) {
  const { event, parties, partiesById, fills, groups } = useSeatEvent()
  const kts = event?.kids_take_seat ?? true
  const [scope, setScope] = useState<'one' | 'group'>('one')
  const [query, setQuery] = useState('')
  const base = useMemo(() => ids.map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p), [ids, partiesById])
  const single = base.length === 1 ? base[0] : null
  const groupIds = useMemo(() => (single?.group_id ? groupMoveIds(single, parties) : []), [single, parties])
  const canGroup = groupIds.length > 1
  const groupName = single?.group_id ? groups.find(g => g.id === single.group_id)?.name ?? '' : ''

  const moving = useMemo(
    () => (scope === 'group' && canGroup ? groupIds.map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p) : base),
    [scope, canGroup, groupIds, partiesById, base],
  )
  const groupPeople = useMemo(
    () => groupIds.reduce((s, id) => { const p = partiesById.get(id); return s + (p ? peopleOf(p) : 0) }, 0),
    [groupIds, partiesById],
  )

  const calc = useMemo(() => {
    const movingSet = new Set(moving.map(p => p.id))
    const need = moving.reduce((s, p) => s + partyNeed(p, kts), 0)
    const people = moving.reduce((s, p) => s + peopleOf(p), 0)
    const movingAt = new Map<string, number>()
    for (const p of moving) if (p.table_id) movingAt.set(p.table_id, (movingAt.get(p.table_id) ?? 0) + partyNeed(p, kts))
    const fillEx = new Map<string, number>()
    for (const t of info.list) fillEx.set(t.id, Math.max(0, (fills.get(t.id)?.fill ?? 0) - (movingAt.get(t.id) ?? 0)))
    const current = new Set(moving.map(p => p.table_id).filter((x): x is string => !!x))
    const occ = tableOccupancy(parties, id => { const p = partiesById.get(id); return p ? partyNeed(p, kts) : 0 }, movingSet, prio)
    const fileCodes = Array.from(new Set(moving.flatMap(p => fileTableCodes(p.note))))
    const side = commonValue(moving.map(p => p.side))
    const suggestions = suggestTables({
      tables: info.list.map(t => ({ id: t.id, code: t.code, seats: t.seats, fill: fillEx.get(t.id) ?? 0, order: t.order, role: t.role })),
      occ,
      need,
      side: side === 'both' ? null : side,
      groupIds: Array.from(new Set(moving.map(p => p.group_id).filter((g): g is string => !!g))),
      prio: commonValue(moving.map(p => prio.get(p.id) ?? null)),
      fileCodes,
      exclude: current,
    })
    return { need, people, fillEx, current, suggestions, seated: moving.some(p => !!p.table_id) }
  }, [moving, kts, info.list, fills, parties, partiesById, prio])

  const q = query.trim()
  const matches = useMemo(() => filterTables(info.list, q), [info.list, q])
  const zones = useMemo(() => zoneGroups(matches), [matches])
  const onlyCurrent = calc.current.size === 1 ? Array.from(calc.current)[0] : null

  function pick(tableId: string | null) {
    if (locked || moving.length === 0) return
    if (tableId && calc.current.size === 1 && calc.current.has(tableId) && moving.every(p => p.table_id === tableId)) return
    onPick(moving.map(p => p.id), tableId)
  }

  const title = single ? `เลือกโต๊ะ — ${partyLabel(single)}` : `ย้าย ${base.length} รายชื่อไปโต๊ะ`
  const curInfo = onlyCurrent ? info.byId.get(onlyCurrent) : undefined
  const subtitle = (
    <>
      {countText(moving.length, calc.people)}
      {calc.need !== calc.people ? ` · ใช้ ${calc.need} ที่นั่ง` : ''}
      {curInfo ? ` · ตอนนี้อยู่โต๊ะ ${curInfo.code}` : calc.seated ? ' · บางรายชื่อมีโต๊ะแล้ว' : ''}
    </>
  )

  return (
    <DialogShell
      title={title}
      subtitle={subtitle}
      icon={<MoveRight {...ICON} />}
      wide
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-gray-600">แตะโต๊ะ = จัดทันที · ย้อนกลับได้ที่แถบแจ้งด้านล่าง</p>
          {calc.seated && !locked && (
            <button type="button" className="btn-secondary" onClick={() => pick(null)}>
              <UserMinus {...ICON_SM} />
              เอาออกจากโต๊ะ
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={onClose}>
            <X {...ICON_SM} />
            ปิด
          </button>
        </div>
      }
    >
      {locked && (
        <div className="alert-warn" role="status">
          <Lock {...ICON_SM} />
          <p>งานนี้แก้ไขไม่ได้ (เก็บถาวร/ลบข้อมูลส่วนตัวแล้ว) — ดูได้อย่างเดียว</p>
        </div>
      )}

      {canGroup && single && (
        <div role="group" aria-label="จัดใครบ้าง" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button type="button" className="choice !items-start text-left" aria-pressed={scope === 'one'} onClick={() => setScope('one')}>
            <span className="block font-semibold">เฉพาะรายชื่อนี้</span>
            <span className="block text-xs text-gray-600">{peopleOf(single)} คน</span>
          </button>
          <button type="button" className="choice !items-start text-left" aria-pressed={scope === 'group'} onClick={() => setScope('group')}>
            <span className="block font-semibold">ทั้งกลุ่ม ({groupPeople} คน)</span>
            <span className="block truncate text-xs text-gray-600">{groupName ? `กลุ่ม ${groupName} · ` : ''}{groupIds.length} รายชื่อที่ยังไม่มีโต๊ะ</span>
          </button>
        </div>
      )}

      <div className="relative">
        <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input
          type="search"
          className="input pl-10"
          placeholder="พิมพ์รหัสโต๊ะ เช่น A12"
          aria-label="ค้นหาโต๊ะ"
          autoComplete="off"
          enterKeyHint="go"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && q && matches.length > 0) {
              e.preventDefault()
              pick(matches[0].id)
            }
          }}
        />
      </div>

      {!q && calc.suggestions.length > 0 && (
        <section aria-label="โต๊ะแนะนำ" className="space-y-2">
          <h4 className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
            <Sparkles {...ICON_SM} className="text-brand-600" />
            แนะนำ
          </h4>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {calc.suggestions.map(s => {
              const t = info.byId.get(s.id)
              if (!t) return null
              return (
                <Tile key={s.id} t={t} fill={calc.fillEx.get(t.id) ?? 0} need={calc.need} current={false} suggestion={s}
                  disabled={locked} onPick={pick} />
              )
            })}
          </div>
        </section>
      )}

      {info.list.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state-title">ยังไม่มีโต๊ะในผัง</p>
          <p>เพิ่มโต๊ะในแท็บ &quot;ผัง&quot; ก่อน</p>
        </div>
      ) : zones.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-600">ไม่พบโต๊ะ &quot;{q}&quot;</p>
      ) : (
        zones.map(z => (
          <section key={z.zone} aria-label={zoneTitle(z.zone, info.zoneNames.get(z.zone))} className="space-y-2">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm" style={{ backgroundColor: z.tables[0].colors.swatch }} />
              {zoneTitle(z.zone, info.zoneNames.get(z.zone))}
              <span className="text-xs font-normal text-gray-600">{z.tables.length} โต๊ะ</span>
            </h4>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
              {z.tables.map(t => (
                <Tile key={t.id} t={t} fill={calc.fillEx.get(t.id) ?? 0} need={calc.need}
                  current={onlyCurrent === t.id && moving.every(p => p.table_id === t.id)} disabled={locked} onPick={pick} />
              ))}
            </div>
          </section>
        ))
      )}
    </DialogShell>
  )
}

function Tile({
  t, fill, need, current, suggestion, disabled, onPick,
}: {
  t: TableInfo
  fill: number
  need: number
  current: boolean
  suggestion?: Suggestion
  disabled: boolean
  onPick: (id: string) => void
}) {
  const st = STATE_STYLE[fillKey(fill, t.seats)]
  const free = t.seats - fill
  const short = Math.max(0, need - Math.max(0, free))
  const status = current ? 'อยู่โต๊ะนี้' : short > 0 ? `ไม่พอ ขาด ${short} ที่` : `ว่าง ${free} ที่`
  return (
    <button
      type="button"
      disabled={disabled || current}
      onClick={() => onPick(t.id)}
      aria-label={`โต๊ะ ${t.code}${t.title ? ` ${t.title}` : ''} · ${fill}/${t.seats} · ${status}${suggestion ? ` · ${suggestion.reasons.join(' · ')}` : ''}`}
      className={clsx(
        'flex min-h-[64px] min-w-0 flex-col gap-1 rounded-lg border bg-white py-2 pl-3 pr-2 text-left transition-colors',
        'border-gray-200 [@media(hover:hover)]:hover:border-gray-350 [@media(hover:hover)]:hover:bg-gray-50 active:bg-gray-100',
        'disabled:cursor-not-allowed',
        current && 'bg-gray-50 opacity-70',
      )}
      style={{ borderLeftWidth: 5, borderLeftColor: t.colors.swatch }}
    >
      <span className="flex w-full items-baseline justify-between gap-1">
        <span className="min-w-0 truncate text-base font-bold leading-tight" style={{ color: t.colors.text }}>{t.code}</span>
        <span className="shrink-0 text-xs font-semibold tabular-nums" style={{ color: st.text }}>{fill}/{t.seats}</span>
      </span>
      <span aria-hidden="true" className="block h-1.5 w-full overflow-hidden rounded-full bg-gray-150">
        <span className="block h-full rounded-full" style={{ width: `${fillPct(fill, t.seats)}%`, backgroundColor: st.rim }} />
      </span>
      <span className={clsx('flex w-full items-center gap-1 text-xs', short > 0 && !current ? 'font-semibold text-red-700' : 'text-gray-600')}>
        <span className="min-w-0 truncate">{status}</span>
        {t.numbered && <Armchair size={13} aria-hidden="true" className="ml-auto shrink-0 text-gray-500" />}
      </span>
      {t.title && !suggestion && <span className="w-full truncate text-xs text-gray-500">{t.title}</span>}
      {suggestion && suggestion.reasons.length > 0 && (
        <span className="w-full text-xs font-medium leading-snug text-brand-700">{suggestion.reasons.join(' · ')}</span>
      )}
    </button>
  )
}
