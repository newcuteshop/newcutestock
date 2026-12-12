'use client'
// ===== ร้านผังงานแต่ง: "ผังที่นั่ง" ของโต๊ะ 1 ตัว — เลือก/สลับ/ล้างเก้าอี้ของแขกแต่ละกลุ่ม (fix-14) =====
// - เลือกกลุ่ม (ชิปด้านบน) แล้วแตะเก้าอี้ (รูปโต๊ะ หรือปุ่มเลขด้านล่าง — มือถือใช้ปุ่มสะดวกกว่า)
//   ว่าง = เพิ่มให้กลุ่มนี้ (ไม่เกินจำนวนที่ใช้) · ของกลุ่มนี้ = ปล่อย · ของกลุ่มอื่น = สลับไปเลือกกลุ่มนั้น
// - ทุกอย่างเป็นร่างในเครื่องจนกด "บันทึกที่นั่ง" = seat_assign ครั้งเดียว (สลับเก้าอี้ระหว่างกลุ่มได้ในครั้งเดียว)
// - เครื่องอื่นเลือกเก้าอี้เดียวกันไปก่อน / ย้ายแขกไปโต๊ะอื่นแล้ว (same_table) → เซิร์ฟเวอร์ไม่บันทึกอะไร + ปุ่ม "โหลดใหม่"
// - ข้อมูลจากเครื่องอื่นที่เข้ามาระหว่างเปิดอยู่: กลุ่มที่ยังไม่ได้แตะในหน้านี้ = อัปเดตตามทันที (กลุ่มที่แตะแล้ว = คงร่างไว้)
// - ชื่อซ้ำในโต๊ะเดียวกัน (เช่น "สุดา" สองกลุ่ม) = ต่อท้ายด้วยอักษรแรกของนามสกุล/ชื่อจริง จนไม่ซ้ำ
// - เก้าอี้ของกลุ่มที่ไม่ต้องใช้ที่นั่งแล้ว (ตอบไม่มา/รอตรวจ/เด็กไม่นับ) = ว่าง : แตะให้กลุ่มอื่น = คืนที่นั่งของกลุ่มนั้นทั้งหมด
// - 11/12/2569 (ผลตรวจก่อนงานจริง) เลือกกลุ่มนั้นแล้วแตะเก้าอี้ของเขา = คืนทั้งหมดเหมือนกัน (คืนบางตัว = เซิร์ฟเวอร์ปฏิเสธทั้งชุด)
//   ข้อผิดพลาดแสดงในหน้าต่างนี้เสมอ (โทสต์ของหน้าถูกหน้าต่างบังบนมือถือ) ; กลุ่มที่มีที่นั่งไม่ครบ (เช็คอินมาเพิ่ม) = "ขาด N" + นับว่ายังเลือกไม่ครบ + เรียงอัตโนมัติเติมให้
import { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Armchair, Loader2, RefreshCw, Sparkles } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { partyNeed, tableCode, type SeatParty } from '@/lib/seating'
import { chairSlots, chairsText, heldChairs } from '@/lib/seatingChairs'
import { byFileOrder } from '@/lib/seatingSearch'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { UNSURE_MSG } from '@/components/seating/rpc'
import type { ChairMark } from '@/components/seating/map/ItemShape'
import TableChart from '@/components/seating/map/TableChart'
import { mapPlan } from '@/components/seating/map/mapPlan'
import ChairButtonGrid, { useBoxWidth } from '@/components/seating/map/ChairButtonGrid'
import { autoArrangeChairs, needZeroReason, tableItemOf } from './chairMoves'
import type { AssignMove, AssignOpts, AssignOutcome, Notify } from './useAssign'

function shortName(p: SeatParty): string {
  return p.nickname || p.name.trim().split(/\s+/)[0] || p.name
}
/** ชื่อสั้นที่ไม่ซ้ำกันในโต๊ะ: ชื่อเล่น/ชื่อแรก → + อักษรแรกของคำถัดไป (นามสกุล / ชื่อจริงเมื่อใช้ชื่อเล่น) → ชื่อเต็ม → ชื่อเต็ม (ลำดับ) */
export function distinctShortNames(list: readonly SeatParty[]): Map<string, string> {
  const out = new Map<string, string>()
  const count = (names: Map<string, string>) => {
    const c = new Map<string, number>()
    names.forEach(v => c.set(v, (c.get(v) ?? 0) + 1))
    return c
  }
  for (const p of list) out.set(p.id, shortName(p))
  const steps: ((p: SeatParty) => string)[] = [
    p => {
      const words = p.name.trim().split(/\s+/)
      if (p.nickname) return `${p.nickname} (${words[0] ?? p.name})`
      return words.length > 1 ? `${words[0]} ${Array.from(words[1])[0]}.` : p.name
    },
    p => (p.nickname ? `${p.name} (${p.nickname})` : p.name),
  ]
  for (const step of steps) {
    const c = count(out)
    for (const p of list) if ((c.get(out.get(p.id) as string) ?? 0) > 1) out.set(p.id, step(p))
  }
  const c = count(out)
  const seen = new Map<string, number>()
  for (const p of list) {
    const v = out.get(p.id) as string
    if ((c.get(v) ?? 0) > 1) {
      const i = (seen.get(v) ?? 0) + 1
      seen.set(v, i)
      out.set(p.id, `${v} #${i}`)
    }
  }
  return out
}
function same(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((k, i) => k === b[i])
}

export default function ChairPickerDialog({
  tableId, focusPartyId, assign, locked, onClose, notify,
}: {
  tableId: string
  focusPartyId?: string
  assign: (moves: AssignMove[], successText?: string, opts?: AssignOpts) => Promise<AssignOutcome>
  locked: boolean
  onClose: () => void
  /** เปิดจากหน้าต่างโต๊ะ: ข้อความสำเร็จส่งกลับไปแสดงในหน้าต่างโต๊ะ ; ข้อผิดพลาดแสดงในหน้าต่างนี้ (โทสต์ของหน้าถูกฉากหลังบัง) */
  notify?: Notify
}) {
  const store = useSeatEvent()
  const { event, parties, groups } = store
  const item = tableItemOf(event?.layout, tableId)
  const kts = event?.kids_take_seat ?? true
  const groupColor = useMemo(() => new Map(groups.map(g => [g.id, g.color])), [groups])
  const atTable = useMemo(
    () => parties.filter(p => p.table_id === tableId).sort(byFileOrder),
    [parties, tableId],
  )
  const names = useMemo(() => distinctShortNames(atTable), [atTable])
  const nameOf = (id: string) => names.get(id) ?? ''
  // 09/12/2569 เก้าอี้ที่ใช้อยู่จริง (heldChairs) — ตัวที่เลือกไว้เกินจำนวนคนตอนนี้ = ว่าง เลือกให้กลุ่มอื่นได้ (เซิร์ฟเวอร์ถอดให้เอง fix-19)
  const heldOf = (p: SeatParty): string[] => heldChairs(item, p.chairs, partyNeed(p, kts))
  const initDraft = () => new Map(atTable.map(p => [p.id, heldOf(p)]))
  const [base, setBase] = useState<Map<string, string[]>>(initDraft)
  const [draft, setDraft] = useState<Map<string, string[]>>(initDraft)
  const baseRef = useRef(base)
  const draftRef = useRef(draft)
  baseRef.current = base
  draftRef.current = draft
  // ข้อมูลจากเครื่องอื่น (store sync) ระหว่างเปิดอยู่: กลุ่มใหม่ที่โต๊ะนี้ / ที่นั่งของกลุ่มที่ยังไม่ได้แตะ → ตามข้อมูลล่าสุด
  useEffect(() => {
    const b = baseRef.current
    const d = draftRef.current
    let nb: Map<string, string[]> | null = null
    let nd: Map<string, string[]> | null = null
    for (const p of atTable) {
      const fresh = heldChairs(item, p.chairs, partyNeed(p, kts))
      const bv = b.get(p.id)
      if (bv === undefined) {
        (nb ??= new Map(b)).set(p.id, fresh)
        if (!d.has(p.id)) (nd ??= new Map(d)).set(p.id, fresh)
        continue
      }
      if (same(bv, fresh)) continue
      const dv = d.get(p.id)
      if (dv === undefined || same(dv, bv)) {
        (nb ??= new Map(b)).set(p.id, fresh)
        ;(nd ??= new Map(d)).set(p.id, fresh)
      }
    }
    if (nb) setBase(nb)
    if (nd) setDraft(nd)
  }, [atTable, item, kts])
  const [chartBox, chartW] = useBoxWidth<HTMLDivElement>(320)
  const [active, setActive] = useState<string | null>(() => {
    if (focusPartyId && atTable.some(p => p.id === focusPartyId)) return focusPartyId
    // 11/12/2569 เริ่มที่กลุ่มแรกที่ยังเลือกไม่ครบ (รวมกลุ่มที่มีบางตัวแล้วแต่เช็คอินมาเพิ่ม — เดิมเฉพาะกลุ่มที่ยังไม่มีเลย)
    return atTable.find(p => heldOf(p).length < partyNeed(p, kts))?.id ?? atTable[0]?.id ?? null
  })
  const [hint, setHint] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [errText, setErrText] = useState('')
  const [reinit, setReinit] = useState(false)
  // โหลดใหม่แล้ว → ตั้งร่างใหม่จากข้อมูลล่าสุดของ store
  useEffect(() => {
    if (!reinit) return
    setReinit(false)
    const fresh = new Map(atTable.map(p => [p.id, heldChairs(item, p.chairs, partyNeed(p, kts))]))
    setBase(fresh)
    setDraft(fresh)
  }, [reinit, atTable, item, kts])

  const chairsOf = (id: string) => draft.get(id) ?? base.get(id) ?? []
  const owner = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of atTable) for (const k of draft.get(p.id) ?? base.get(p.id) ?? []) m.set(k, p.id)
    return m
  }, [atTable, draft, base])
  const byId = useMemo(() => new Map(atTable.map(p => [p.id, p])), [atTable])

  /** กลุ่มที่ไม่ต้องใช้ที่นั่งแล้วแต่ยังถือเก้าอี้ — เก้าอี้ของเขานับเป็นว่าง (ยกเว้นตอนเลือกกลุ่มนั้นอยู่) */
  const noSeat = useMemo(() => new Set(atTable.filter(p => partyNeed(p, kts) <= 0).map(p => p.id)), [atTable, kts])
  const marks = useMemo(() => {
    const m: Record<string, ChairMark> = {}
    owner.forEach((pid, k) => {
      if (pid === active) m[k] = { tone: 'picked' }
      else if (!noSeat.has(pid)) m[k] = { tone: 'taken' }
    })
    return m
  }, [owner, active, noSeat])

  if (!event || !item) return null
  const code = tableCode(item)
  const slots = chairSlots(item)
  const seats = slots.length
  let pickedTotal = 0
  owner.forEach(pid => { if (!noSeat.has(pid)) pickedTotal++ })
  // 11/12/2569 นับกลุ่มที่มีเก้าอี้น้อยกว่าที่ต้องใช้ด้วย (ตรงกับรายชื่อแขก "ยังไม่เลือกที่นั่ง N ที่")
  const notPicked = atTable.filter(p => chairsOf(p.id).length < partyNeed(p, kts)).length
  const changed = atTable.filter(p => !same(chairsOf(p.id), base.get(p.id) ?? [])).map(p => p.id)

  function setChairs(id: string, keys: string[]) {
    setDraft(cur => {
      const next = new Map(cur)
      next.set(id, keys)
      return next
    })
  }

  function tap(key: string) {
    setHint('')
    const own = owner.get(key)
    if (own && own === active) {
      // 11/12/2569 กลุ่มที่ไม่ต้องใช้ที่นั่งแล้ว = คืนทั้งหมดในครั้งเดียว (เซิร์ฟเวอร์ไม่รับการคืนบางตัว → ทั้งชุดบันทึกไม่ได้ รวมกลุ่มอื่นด้วย)
      setChairs(own, noSeat.has(own) ? [] : chairsOf(own).filter(k => k !== key))
      return
    }
    if (own && !noSeat.has(own)) {
      setActive(own)
      return
    }
    if (!active) { setHint('เลือกกลุ่มแขกด้านบนก่อน แล้วแตะเก้าอี้'); return }
    const p = byId.get(active)
    if (!p) return
    const need = partyNeed(p, kts)
    if (need <= 0) { setHint(`กลุ่มนี้ไม่ต้องใช้ที่นั่ง (${needZeroReason(p, kts)}) — แตะที่นั่งของกลุ่มนี้เพื่อคืนทั้งหมด`); return }
    const mine = chairsOf(active)
    if (mine.length >= need) { setHint(`ครบ ${need} ที่แล้ว — แตะที่นั่งของกลุ่มนี้เพื่อปล่อยก่อน`); return }
    // เก้าอี้ของกลุ่มที่ไม่ต้องใช้ที่นั่งแล้ว → คืนที่นั่งของกลุ่มนั้นทั้งหมด (เซิร์ฟเวอร์ไม่รับการลดเหลือบางตัว)
    if (own) setChairs(own, [])
    setChairs(active, [...mine, key])
  }

  function autoArrange() {
    setHint('')
    if (!item) return
    // กลุ่มที่ไม่ต้องใช้ที่นั่ง: คืนเก้าอี้ ([]) ; 11/12/2569 กลุ่มที่มีเก้าอี้แต่ยังไม่ครบ = เติมติดกับเก้าอี้เดิม (autoArrangeChairs)
    const plan = autoArrangeChairs(item, atTable.map(p => ({ id: p.id, need: partyNeed(p, kts), chairs: chairsOf(p.id) })))
    setDraft(cur => {
      const next = new Map(cur)
      plan.forEach((keys, id) => next.set(id, keys))
      return next
    })
  }

  function clearAll() {
    setHint('')
    setDraft(new Map(atTable.map(p => [p.id, [] as string[]])))
  }

  async function reloadNow() {
    setBusy(true)
    try {
      await store.sync()
    } finally {
      setBusy(false)
    }
    setFailed(false)
    setErrText('')
    setReinit(true)
  }

  async function save() {
    if (changed.length === 0 || locked || busy) return
    setBusy(true)
    setFailed(false)
    setErrText('')
    // 11/12/2569 กลุ่มที่ไม่ต้องใช้ที่นั่ง: ส่งได้แค่ "คืนทั้งหมด" ([]) — ส่งบางตัว = เซิร์ฟเวอร์ปฏิเสธทั้งชุด (กลุ่มอื่นไม่ถูกบันทึกด้วย)
    const moves: AssignMove[] = changed.map(id => ({ party_id: id, table_id: tableId, chairs: noSeat.has(id) ? [] : chairsOf(id), same_table: true }))
    let err = ''
    // ไม่ได้เปิดจากหน้าต่างโต๊ะ (ไม่มี notify): สำเร็จ → โทสต์ของหน้า (หน้าต่างนี้ปิดแล้ว) ; ผิดพลาด → แสดงในหน้าต่างนี้ (11/12/2569 เดิมไปที่โทสต์ที่ถูกบัง)
    const out = await assign(moves, 'บันทึกที่นั่งแล้ว', notify ? { notify: t => { if (t.ok) notify(t); else err = t.text } } : { onError: text => { err = text } })
    setBusy(false)
    if (out === 'applied') onClose()
    else {
      if (err) setErrText(err)
      if (out === 'failed') setFailed(true)
    }
  }

  const activeParty = active ? byId.get(active) ?? null : null

  return (
    <DialogShell
      title={`ที่นั่งโต๊ะ ${code}`}
      subtitle={`${seats} ที่ · เลือกแล้ว ${pickedTotal} · ยังเลือกไม่ครบ ${notPicked} กลุ่ม`}
      icon={<Armchair {...ICON} />}
      wide
      busy={busy}
      onClose={onClose}
      footer={
        <>
          {/* 11/12/2569 มีข้อความจริงจากเซิร์ฟเวอร์ = แสดงข้อความนั้น (เช่น เลือกเกินจำนวน) ; ไม่มี = ให้โหลดใหม่แบบเดิม
              ไม่รู้ผล (เน็ตหลุด — อาจบันทึกไปแล้ว) = ข้อความ "ไม่แน่ใจ" อย่างเดียว ไม่ขึ้นต้นว่า "ยังไม่ได้บันทึก" */}
          {errText && <DialogMessage tone="warn" text={failed && errText !== UNSURE_MSG ? `ยังไม่ได้บันทึก — ${errText}` : errText} />}
          {failed && !errText && <DialogMessage tone="warn" text="ยังไม่ได้บันทึก — โหลดข้อมูลล่าสุดแล้วเลือกใหม่อีกครั้ง" />}
          <div className="flex flex-wrap justify-end gap-2">
            {failed && (
              <button type="button" className="btn-secondary" onClick={() => void reloadNow()} disabled={busy}>
                <RefreshCw {...ICON_SM} />
                โหลดใหม่
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={busy || locked || changed.length === 0}>
              {busy && <Loader2 {...ICON_SM} className="animate-spin" />}
              บันทึกที่นั่ง
            </button>
          </div>
        </>
      }
    >
      {atTable.length === 0 ? (
        <p className="text-sm text-gray-600">ยังไม่มีแขกที่โต๊ะนี้ — จัดแขกลงโต๊ะก่อน แล้วค่อยเลือกที่นั่ง</p>
      ) : (
        <div role="radiogroup" aria-label="เลือกกลุ่มแขก" className="flex flex-wrap gap-1.5">
          {atTable.map(p => {
            const need = partyNeed(p, kts)
            const c = chairsOf(p.id)
            const text = chairsText(item, c)
            const over = c.length - need
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active === p.id}
                onClick={() => { setActive(p.id); setHint('') }}
                className={clsx(
                  'flex min-h-[44px] max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1 text-left text-sm',
                  active === p.id ? 'border-brand-600 bg-brand-50 font-semibold text-brand-800' : 'border-gray-300 bg-white text-gray-800',
                )}
              >
                {p.group_id && groupColor.get(p.group_id) && (
                  <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: groupColor.get(p.group_id) }} />
                )}
                <span className="min-w-0">
                  <span className="flex min-w-0 items-baseline gap-1">
                    <span className="max-w-[12rem] truncate">{p.name}{p.nickname ? ` (${p.nickname})` : ''}</span>
                    <span className="shrink-0">· {need} ที่</span>
                  </span>
                  <span className="block truncate text-xs font-normal text-gray-600">
                    {need <= 0 && <span className="font-semibold text-amber-800">{needZeroReason(p, kts)} · </span>}
                    {text ? `ที่ ${text}` : 'ยังไม่เลือก'}
                    {over > 0 && <span className="font-semibold text-amber-800"> · {need <= 0 ? 'ยังถือไว้' : `เกิน ${over}`}</span>}
                    {c.length > 0 && over < 0 && <span className="font-semibold text-amber-800"> · ขาด {-over}</span>}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}

      <div ref={chartBox} className="rounded-lg border border-gray-200 bg-white p-2">
        <TableChart item={item} marks={marks} interactive sideTags onChairTap={tap} accent={event ? mapPlan(event.layout.items).byId.get(item.id)?.accent : null} ariaLabel={`ผังที่นั่งโต๊ะ ${code}`}
          widthPx={Math.min(420, chartW)} maxHeightPx={360} />
      </div>

      <p className="text-sm text-gray-700" aria-live="polite">
        {activeParty
          ? `กำลังเลือกให้ ${nameOf(activeParty.id)} (${chairsOf(activeParty.id).length}/${partyNeed(activeParty, kts)} ที่)`
          : 'เลือกกลุ่มแขกด้านบนก่อน แล้วแตะเก้าอี้'}
      </p>
      {hint && <p className="alert-warn text-sm" role="status">{hint}</p>}
      {!kts && <p className="text-xs text-gray-600">เด็กไม่นับที่นั่ง (ตั้งค่าในงาน)</p>}

      <ChairButtonGrid
        item={item}
        onTap={tap}
        stateOf={(k, label) => {
          const own = owner.get(k)
          const mine = !!own && own === active
          if (mine) return { tone: 'active', pressed: true, ariaLabel: `ที่นั่ง ${label} ของ ${nameOf(own as string)} (กำลังเลือก)` }
          if (own && !noSeat.has(own)) return { tone: 'taken', pressed: false, sub: nameOf(own), ariaLabel: `ที่นั่ง ${label} ของ ${nameOf(own)}` }
          if (own) return { tone: 'free', pressed: false, ariaLabel: `ที่นั่ง ${label} ว่าง (${nameOf(own)} ไม่ใช้ที่นั่งแล้ว)` }
          return { tone: 'free', pressed: false, ariaLabel: `ที่นั่ง ${label} ว่าง` }
        }}
      />

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary" onClick={autoArrange} disabled={busy || atTable.length === 0}>
          <Sparkles {...ICON_SM} />
          เรียงให้อัตโนมัติ
        </button>
        <button type="button" className="btn-secondary" onClick={clearAll} disabled={busy || pickedTotal === 0}>
          ล้างทั้งโต๊ะ
        </button>
      </div>
    </DialogShell>
  )
}
