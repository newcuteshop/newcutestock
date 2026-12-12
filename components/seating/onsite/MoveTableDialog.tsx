'use client'
// ย้ายโต๊ะหน้างาน (แขก 1 กลุ่ม) — seat_assign ; โต๊ะปลายทางจะเกิน → ถามก่อน "จัดเกิน" (ส่งซ้ำด้วย p_force)
// แขกเห็นโต๊ะใหม่ทันทีที่กดรีเฟรชหน้าแขก ไม่ต้องพิมพ์ป้ายใหม่
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { ArrowRightLeft, Loader2 } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { FILL_STATE_LABEL, fillText, parseSeatList, parseSeatParty, partyNeed, tableCode, tableTitle, type SeatParty } from '@/lib/seating'
import { UNSURE_MSG, isChairTaken, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { sortedTables, suggestTables, waitFreshSync } from './onsiteModel'
import { seatTextOf, tableItemOf, withSuggestedChairs } from '@/components/seating/guests/chairMoves'
import { chairsText } from '@/lib/seatingChairs'

type Over = { code: string; seats: number; need: number }

export default function MoveTableDialog({
  party, onClose, onDone,
}: {
  party: SeatParty
  onClose(): void
  onDone(text: string): void
}) {
  const store = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const event = store.event
  const busyRef = useRef(false)
  // 11/12/2569 เวลาอัปเดตล่าสุดของ store (ref = อ่านค่าล่าสุดได้ระหว่างรอใน submit)
  const syncAtRef = useRef(store.lastSyncAt)
  syncAtRef.current = store.lastSyncAt
  const [busy, setBusy] = useState(false)
  const [target, setTarget] = useState<string | null | undefined>(undefined)
  const [over, setOver] = useState<Over[] | null>(null)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const [q, setQ] = useState('')

  const tables = useMemo(() => sortedTables(event?.layout), [event?.layout])
  const need = Math.max(1, partyNeed(party, event?.kids_take_seat ?? true))
  const suggestions = useMemo(
    () => suggestTables(event?.layout, store.parties, store.fills, need, party.group_id, party.side, 6)
      .filter(s => s.table.id !== party.table_id),
    [event?.layout, store.parties, store.fills, need, party.group_id, party.side, party.table_id],
  )
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase()
    return k ? tables.filter(t => tableCode(t).toLowerCase().includes(k) || (t.name ?? '').toLowerCase().includes(k)) : tables
  }, [tables, q])

  const targetCode = target ? tableCode(tables.find(t => t.id === target) ?? { type: 'table' }) : ''
  // fix-14: โต๊ะปลายทางมีเลขที่นั่ง → เสนอเก้าอี้ติดกัน ; ที่นั่งเดิมถูกล้างเมื่อย้ายโต๊ะ
  const move = useMemo(
    () => (target === undefined ? null : withSuggestedChairs(event?.layout, store.parties, [{ party_id: party.id, table_id: target }], event?.kids_take_seat ?? true)[0]),
    [target, event?.layout, event?.kids_take_seat, store.parties, party.id],
  )
  const newSeatText = move?.chairs && target ? chairsText(tableItemOf(event?.layout, target), move.chairs) : ''
  const oldSeatText = seatTextOf(event?.layout, party, event?.kids_take_seat ?? true)

  async function submit(force: boolean) {
    if (busyRef.current || target === undefined || !event) return
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const res = await seatRpc(sb, 'seat_assign', {
        p_event_id: event.id, p_moves: [move ?? { party_id: party.id, table_id: target }], p_force: force,
      })
      if (!res.ok) {
        if (res.answered && isChairTaken(res.error)) {
          // 11/12/2569 เครื่องอื่นเพิ่งเลือกที่นั่งตัวเดียวกันไป → อัปเดตข้อมูลก่อน (ที่นั่งที่เสนอคิดใหม่จากข้อมูลล่าสุด) แล้วให้กดย้ายอีกครั้ง
          //   เดิมกดซ้ำได้ที่นั่งชุดเดิม พลาดซ้ำจนกว่าจะถึงรอบอัปเดต 15 วินาที — และหน้าต่างนี้ไม่มีปุ่ม "โหลดใหม่" ตามที่ข้อความบอก
          //   11/12/2569 รอให้ได้ข้อมูลที่โหลดหลังถูกปฏิเสธจริง (store.sync() คืนทันทีถ้ามีรอบอัปเดตวิ่งอยู่ → ที่นั่งที่เสนออาจยังเป็นชุดเดิม)
          const fresh = await waitFreshSync({
            sync: store.sync,
            syncedAt: () => syncAtRef.current,
            now: Date.now,
            sleep: ms => new Promise<void>(r => window.setTimeout(r, ms)),
          })
          const why = seatErrorText(res.error).replace(/\s*—\s*โหลดใหม่แล้วเลือกอีกครั้ง\s*$/, '')
          setMsg({
            tone: 'warn',
            text: fresh
              ? `${why} — อัปเดตข้อมูลแล้ว ตรวจที่นั่งใหม่แล้วกดย้ายอีกครั้ง`
              : `${why} — ยังอัปเดตข้อมูลไม่ได้ (สัญญาณอาจไม่ดี) รอสักครู่แล้วกดย้ายอีกครั้ง`,
          })
        } else if (res.answered) setMsg({ tone: 'err', text: seatErrorText(res.error) })
        else {
          setMsg({ tone: 'warn', text: UNSURE_MSG })
          void store.sync()
        }
        return
      }
      const data = (res.data ?? {}) as { applied?: unknown; over?: unknown; parties?: unknown }
      if (data.applied !== true) {
        const list = Array.isArray(data.over) ? data.over : []
        setOver(list.map(o => {
          const r = (o ?? {}) as Record<string, unknown>
          return { code: String(r.code ?? ''), seats: Number(r.seats) || 0, need: Number(r.need) || 0 }
        }))
        return
      }
      const rows = parseSeatList(data.parties, parseSeatParty)
      if (rows.length > 0) store.applyParties(rows)
      else void store.sync()
      onDone(target ? `ย้าย ${party.name} ไปโต๊ะ ${targetCode} แล้ว` : `เอา ${party.name} ออกจากโต๊ะแล้ว`)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const choose = (id: string | null) => {
    setTarget(id)
    setOver(null)
    setMsg(null)
  }

  return (
    <DialogShell
      title="ย้ายโต๊ะ"
      subtitle={`${party.name} · ${need} ที่นั่ง`}
      icon={<ArrowRightLeft {...ICON_SM} />}
      busy={busy}
      wide
      onClose={onClose}
      footer={
        <>
          {over && over.length > 0 && (
            <DialogMessage
              tone="warn"
              text={over.map(o => `โต๊ะ ${o.code} จะมี ${o.need} คน (นั่งได้ ${o.seats})`).join('\n') + ' — จัดเกินไหม?'}
            />
          )}
          <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? ''} />
          {target !== undefined && target !== party.table_id && (newSeatText || oldSeatText) && (
            <p className="text-sm text-gray-700">
              {newSeatText ? `จะได้ที่นั่ง ${newSeatText}` : ''}
              {newSeatText && oldSeatText ? ' · ' : ''}
              {oldSeatText ? `ที่นั่งเดิม (${oldSeatText}) จะถูกล้าง` : ''}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            {over && over.length > 0 ? (
              <button type="button" className="btn-primary" onClick={() => void submit(true)} disabled={busy}>
                {busy && <Loader2 {...ICON_SM} className="animate-spin" />}
                จัดเกิน
              </button>
            ) : (
              <button type="button" className="btn-primary" onClick={() => void submit(false)} disabled={busy || target === undefined}>
                {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <ArrowRightLeft {...ICON_SM} />}
                {target === undefined ? 'เลือกโต๊ะก่อน' : target ? `ย้ายไปโต๊ะ ${targetCode}` : 'เอาออกจากโต๊ะ'}
              </button>
            )}
          </div>
        </>
      }
    >
      {suggestions.length > 0 && (
        <div>
          <p className="field-label">โต๊ะที่แนะนำ (ว่างพอ)</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map(s => (
              <button
                key={s.table.id}
                type="button"
                className="chip-toggle"
                aria-pressed={target === s.table.id}
                onClick={() => choose(s.table.id)}
              >
                {s.code} · ว่าง {s.free}
                {s.reason && <span className="text-xs text-gray-500">({s.reason})</span>}
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <label htmlFor="move-q" className="field-label">หาโต๊ะ</label>
        <input id="move-q" className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="พิมพ์รหัสโต๊ะ เช่น A3" autoComplete="off" />
      </div>
      <ul className="space-y-1.5" aria-label="โต๊ะทั้งหมด">
        <li>
          <button type="button" className="choice w-full !flex-row !justify-between !items-center text-left" aria-pressed={target === null} onClick={() => choose(null)}>
            <span>ไม่ระบุโต๊ะ</span>
            <span className="text-xs text-gray-500">เอาออกจากโต๊ะเดิม</span>
          </button>
        </li>
        {shown.map(t => {
          const f = store.fills.get(t.id)
          const current = t.id === party.table_id
          return (
            <li key={t.id}>
              <button
                type="button"
                className={clsx('choice w-full !flex-row !justify-between !items-center gap-3 text-left')}
                aria-pressed={target === t.id}
                onClick={() => choose(t.id)}
                disabled={current}
              >
                <span className="min-w-0">
                  <span className="text-base font-semibold">{tableCode(t)}</span>
                  {t.name ? <span className="ml-2 text-gray-500">{tableTitle(t)}</span> : null}
                  {current && <span className="ml-2 text-gray-500">(โต๊ะปัจจุบัน)</span>}
                </span>
                {f && (
                  <span className={clsx('shrink-0 text-sm', f.state === 'over' ? 'text-red-700' : 'text-gray-500')}>
                    {fillText(f)} · {FILL_STATE_LABEL[f.state]}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </DialogShell>
  )
}
