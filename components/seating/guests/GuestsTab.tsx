'use client'
// ===== ร้านผังงานแต่ง: แท็บ "แขก" — สรุปตอบรับ · รอตรวจ · รายชื่อ (กรอง/ค้นหา/เลือกหลายรายการ) · จัดที่นั่ง =====
// อยู่ใน SeatEventProvider (useSeatEvent) ; active = แท็บนี้กำลังแสดง → อัปเดตข้อมูลทุก 60 วินาที
// ทุกการเขียนผ่าน RPC แล้วรวมผลเข้า store ทันที (ไม่ต้องรอรอบอัปเดต) ; งานเก็บถาวร/ลบข้อมูลส่วนตัวแล้ว = ดูอย่างเดียว
// 08/12/2569 (บอส: "การจัดแขกลงโต๊ะต้องง่ายและสะดวก สถานะต่างๆชัดเจนไม่งง"):
// - การ์ดสรุป = ตัวกรอง (แตะแล้วรายการตรงกับตัวเลขบนการ์ด) ; ตัวกรองแบ่งกลุ่ม ตอบรับ / โต๊ะ / ฝ่าย / อื่นๆ (guestUx)
// - เริ่มที่ "ยังไม่มีโต๊ะ" (WORK_FACETS) = คิวงานจัดที่นั่ง ; ไม่มีใครค้างแล้ว = เริ่มที่ทั้งหมด
// - จัดโต๊ะจากแถว/จากที่เลือกไว้ผ่านหน้าต่างเดียวกัน (TablePicker) → แสดงผลทันที (optimistic) + แถบ "ย้อนกลับ"
// - โต๊ะมีเลขที่นั่ง: ระบบเลือกที่นั่งติดกันให้ (withSuggestedChairs) ; อยากเลือกเอง = ปุ่ม "เลือกที่นั่ง" ในแถบแจ้ง
// - 09/12/2569 หน้าต่างเลือกโต๊ะเปิดเป็นผัง 3 มิติ: แตะเก้าอี้ว่าง = runAssign(…, startChair) → เก้าอี้ติดกันเริ่มที่ตัวนั้น (withChairsFrom)
// 09/12/2569 บอส "การค้นหาอยากได้แบบ Google Sheets จะได้รู้ว่าอยู่ตรงแถวไหน ไม่ใช่การกรองโชว์แค่ชื่อนั้น":
// - คำค้นไม่กรองรายการ (แถว = ตัวกรอง + การเรียงเท่านั้น) — แถวที่ตรง = ไฮไลต์ ; "1 จาก N" + ▲ ▼ / Enter เลื่อนไปทีละรายการ ตามลำดับในรายการ
// - พิมพ์เสร็จ (หยุด 0.3 วินาที) = ไปที่รายการแรกที่ตรงเอง ; ตรงแต่ตัวกรองซ่อน/อยู่ในรอตรวจ = บอกจำนวน + ปุ่มแสดงทุกรายชื่อ
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { AlertTriangle, Armchair, CheckSquare, FilterX, List, Upload, UserPlus, Users } from 'lucide-react'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { partyNeed, type LayoutDoc, type SeatParty } from '@/lib/seating'
import { createClient } from '@/lib/supabase/client'
import { isLayoutConflict, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { chairsContiguous, chairsText, hasSeatNumbers } from '@/lib/seatingChairs'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import ActionToast, { type ActionToastValue } from './ActionToast'
import BulkBar from './BulkBar'
import ChairPickerDialog from './ChairPickerDialog'
import DeleteDialog from './DeleteDialog'
import ExportMenu from './ExportMenu'
import FilterBar, { GuestSearch, applyFacetView, findHits, type FindState, type GuestSort } from './FilterBar'
import GroupsDialog from './GroupsDialog'
import GuestList from './GuestList'
import ImportDialog from './ImportDialog'
import LinksDialog from './LinksDialog'
import PartyDialog from './PartyDialog'
import ReviewList from './ReviewList'
import RsvpSummary from './RsvpSummary'
import AssignBoard from './AssignBoard'
import TablePicker from './TablePicker'
import { useTableInfo } from './TableButton'
import { numberTableAndSeat, replaceMoves, seatShortOf, seatTextOf, tableItemOf, withChairsFrom, withSuggestedChairs } from './chairMoves'
import {
  ALL_FACETS, WORK_FACETS, countText, facetCounts, isUnseated, notePriority, peopleOf, sameFacets, undoMoves,
  type GuestFacets, type SeatSnap,
} from './guestUx'
import { partyWords, tableCodeMap } from './partyBits'
import { dupNameCounts, dupNameGroups } from '@/lib/seatingSearch'
import { useSeatAssign, type AssignMove } from './useAssign'

type Dlg =
  | { kind: 'party'; party: SeatParty | null }
  | { kind: 'delete'; parties: SeatParty[] }
  | { kind: 'import' }
  | { kind: 'groups' }
  | { kind: 'links' }
  | null

const POLL_MS = 60000

/** ตัวกรองตอนเปิดแท็บ: ยังมีคนรอโต๊ะ = คิวงาน "ยังไม่มีโต๊ะ" ; จัดครบแล้ว = ทั้งหมด */
function startFacets(parties: readonly SeatParty[]): GuestFacets {
  return parties.some(isUnseated) ? { ...WORK_FACETS } : { ...ALL_FACETS }
}

export default function GuestsTab(props: { active: boolean }): JSX.Element {
  const { active } = props
  const store = useSeatEvent()
  const { event, parties, groups, partiesById, setPollMs, setLayoutLocal, sync } = store
  const [toast, setToast] = useToast()
  const notify = useCallback((t: { ok: boolean; text: string }) => setToast(t), [setToast])
  const { assign, pending, dialog: assignDialog } = useSeatAssign(notify)
  const sb = useMemo(() => createClient(), [])

  const [sub, setSub] = useState<'list' | 'assign'>('list')
  const [assignVisited, setAssignVisited] = useState(false)
  const [facets, setFacets] = useState<GuestFacets>(() => startFacets(parties))
  const startedRef = useRef(parties.length > 0)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<GuestSort>('file')
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [pickFor, setPickFor] = useState<string[] | null>(null)
  const [chairFor, setChairFor] = useState<{ tableId: string; partyId: string } | null>(null)
  const [action, setAction] = useState<ActionToastValue | null>(null)
  const [dlg, setDlg] = useState<Dlg>(null)
  const actionKey = useRef(0)

  // แท็บที่แสดงอยู่เป็นผู้ตั้งระยะอัปเดต
  useEffect(() => {
    if (active) setPollMs(POLL_MS)
  }, [active, setPollMs])

  // รายชื่อมาถึงหลังเปิดแท็บ (โหลดครั้งแรก) → ตั้งตัวกรองเริ่มต้นครั้งเดียว
  useEffect(() => {
    if (startedRef.current || parties.length === 0) return
    startedRef.current = true
    setFacets(startFacets(parties))
  }, [parties])

  const groupsById = useMemo(() => new Map(groups.map(g => [g.id, g])), [groups])
  const codes = useMemo(() => tableCodeMap(event?.layout), [event?.layout])
  const info = useTableInfo(event?.layout)
  const words = useMemo(() => new Map(parties.map(p => [p.id, partyWords(p)])), [parties])
  const dups = useMemo(() => dupNameCounts(parties), [parties])
  const dupGroups = useMemo(() => dupNameGroups(parties), [parties])
  const prio = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of parties) {
      const v = notePriority(p.note)
      if (v) m.set(p.id, v)
    }
    return m
  }, [parties])
  const prioLetters = useMemo(() => Array.from(new Set(prio.values())).sort(), [prio])
  const ctx = useMemo(() => ({ dups, prio }), [dups, prio])
  const counts = useMemo(() => facetCounts(parties, facets, ctx), [parties, facets, ctx])
  const totals = useMemo(() => facetCounts(parties, ALL_FACETS, ctx), [parties, ctx])
  // คำค้นไม่กรองรายการ (แบบ Google Sheets) — แถว = ตัวกรอง + การเรียงเท่านั้น
  const view = useMemo(() => applyFacetView(parties, facets, ctx, '', sort, words, codes), [parties, facets, ctx, sort, words, codes])
  const viewPeople = useMemo(() => view.rows.reduce((s, p) => s + peopleOf(p), 0), [view.rows])
  const hits = useMemo(() => findHits(parties, query, words), [parties, query, words])
  // ผลค้นหาในรายการ เรียงตามลำดับที่เห็น
  const matchIds = useMemo(() => (hits ? view.rows.filter(p => hits.has(p.id)).map(p => p.id) : []), [hits, view.rows])
  const [cur, setCur] = useState<string | null>(null)
  const [jump, setJump] = useState<{ id: string; n: number } | null>(null)
  const jumpSeq = useRef(0)
  const lastAt = useRef(0)
  const matchRef = useRef(matchIds)
  useEffect(() => { matchRef.current = matchIds })
  const goTo = useCallback((id: string) => {
    setCur(id)
    jumpSeq.current += 1
    setJump({ id, n: jumpSeq.current })
  }, [])
  // พิมพ์คำค้นแล้วหยุด → ไปที่รายการแรกที่ตรง ; ล้างคำค้น = เลิกไฮไลต์
  // กด ▲ ▼ / Enter ก่อนครบ 0.3 วินาที = ยกเลิกการไปรายการแรกเอง (ไม่ดึงกลับ)
  const autoJump = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    lastAt.current = 0
    if (!query.trim()) {
      setCur(null)
      setJump(null)
      return
    }
    autoJump.current = setTimeout(() => {
      autoJump.current = null
      const first = matchRef.current[0]
      if (first) goTo(first)
      else setCur(null)
    }, 300)
    return () => {
      if (autoJump.current) clearTimeout(autoJump.current)
      autoJump.current = null
    }
  }, [query, goTo])
  const curAt = cur ? matchIds.indexOf(cur) : -1
  useEffect(() => { if (curAt >= 0) lastAt.current = curAt }, [curAt])
  const step = useCallback((dir: 1 | -1) => {
    const ids = matchRef.current
    if (ids.length === 0) return
    if (autoJump.current) {
      clearTimeout(autoJump.current)
      autoJump.current = null
    }
    const at = cur ? ids.indexOf(cur) : -1
    let next: number
    if (at >= 0) next = (at + dir + ids.length) % ids.length
    // ผลที่ดูอยู่หายจากรายการ (จัดโต๊ะแล้ว/ถูกลบ) → ต่อจากตำแหน่งเดิม
    else next = dir === 1 ? Math.min(lastAt.current, ids.length - 1) : Math.max(Math.min(lastAt.current, ids.length) - 1, 0)
    goTo(ids[next])
  }, [cur, goTo])
  // "แสดงทุกรายชื่อ" (ผลที่ตัวกรองซ่อนไว้) → รายการยาวขึ้น → พากลับไปผลที่ดูอยู่ (ยังไม่มี = รายการแรกที่ตรง)
  const revealRef = useRef(false)
  const showAllMatches = useCallback(() => {
    revealRef.current = true
    setFacets({ ...ALL_FACETS })
  }, [])
  useEffect(() => {
    if (!revealRef.current) return
    revealRef.current = false
    const target = cur && matchIds.includes(cur) ? cur : matchIds[0]
    if (target) goTo(target)
  }, [matchIds, cur, goTo])
  const findNext = useCallback(() => step(1), [step])
  const findPrev = useCallback(() => step(-1), [step])
  const find = useMemo<FindState | null>(() => {
    if (!hits) return null
    const shown = new Set(view.rows.map(p => p.id))
    let hidden = 0
    let review = 0
    hits.forEach(id => {
      if (shown.has(id)) return
      if (partiesById.get(id)?.needs_review) review++
      else hidden++
    })
    return { n: matchIds.length, at: curAt, hidden, review }
  }, [hits, view.rows, matchIds.length, curAt, partiesById])
  // ช่องค้นหาติดบนจอตอนค้นหา → หัวตารางรายชื่อติดใต้ช่องค้นหา (--guest-search-h)
  const searchSticky = query.trim() !== ''
  const listBox = useRef<HTMLDivElement | null>(null)
  const searchBox = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const box = listBox.current
    const el = searchBox.current
    if (!box) return
    if (!searchSticky || !el || typeof ResizeObserver === 'undefined') {
      box.style.removeProperty('--guest-search-h')
      return
    }
    const set = () => box.style.setProperty('--guest-search-h', `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [searchSticky])
  const selectedParties = useMemo(
    () => Array.from(selected).map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p),
    [selected, partiesById],
  )
  const resetKey = `${JSON.stringify(facets)}|${sort}`

  // กลุ่มที่ถูกลบหายจากรายการ → ตัวกรองกลุ่มกลับเป็นทั้งหมด
  useEffect(() => {
    if (facets.group !== 'all' && facets.group !== 'none' && !groupsById.has(facets.group)) setFacets(f => ({ ...f, group: 'all' }))
  }, [facets.group, groupsById])

  const toggle = useCallback((id: string) => {
    setSelected(cur => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])
  const toggleAll = useCallback((ids: string[], on: boolean) => {
    setSelected(cur => {
      const next = new Set(cur)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }, [])
  const clearSelection = useCallback(() => setSelected(new Set()), [])
  const openParty = useCallback((p: SeatParty) => setDlg({ kind: 'party', party: p }), [])
  const deleteParty = useCallback((p: SeatParty) => setDlg({ kind: 'delete', parties: [p] }), [])
  const pickTable = useCallback((id: string) => setPickFor([id]), [])
  const closeAction = useCallback(() => setAction(null), [])

  if (!event) return <div />
  const ev = event
  const locked = ev.archived || !!ev.purged_at
  // คำค้นไม่ได้กรองแล้ว (09/12/2569) → "กรองอยู่" = ตัวกรองเท่านั้น
  const filtered = !sameFacets(facets, ALL_FACETS)
  // ลิงก์ส่วนตัว: คิวงานเริ่มต้นไม่นับเป็น "กรอง" (จัดครบแล้วคิวว่าง — ไม่ให้หน้าลิงก์ว่างตาม)
  const linksFiltered = !(sameFacets(facets, ALL_FACETS) || sameFacets(facets, WORK_FACETS))
  const allShownSelected = view.rows.length > 0 && view.rows.every(p => selected.has(p.id))

  function openSub(s: 'list' | 'assign') {
    setSub(s)
    if (s === 'assign') setAssignVisited(true)
  }

  function pickFacets(f: GuestFacets) {
    setFacets({ ...f })
    openSub('list')
  }

  /**
   * จัด (หรือเอาออก) แล้วแจ้งพร้อมปุ่มย้อนกลับ — แถวขยับทันที ไม่สำเร็จ = กลับที่เดิม
   * startChair (09/12/2569 แตะเก้าอี้ว่างในผัง 3 มิติของหน้าต่างเลือกโต๊ะ) = เก้าอี้ติดกันเริ่มที่ตัวนั้น (withChairsFrom) ;
   *   ไม่ส่ง = ระบบเลือกให้แบบเดิม (withSuggestedChairs) ; ที่นั่งว่างไม่พอ/ไม่ติดกัน = บอกในแถบแจ้ง (ไม่ทับใคร)
   */
  /**
   * 09/12/2569 เปิดเลขที่นั่งให้โต๊ะ 1 ตัว (ผังจาก numberTableAndSeat) — seat_save_layout ตัวเดียวกับแท็บผัง (rev ที่โหลดมา)
   * สำเร็จ = setLayoutLocal (แท็บผัง/การ์ดโต๊ะเห็นเลขที่นั่งทันที) ; ผังถูกแก้จากเครื่องอื่น / ไม่รู้ผล = ไม่จัดใคร ดึงผังล่าสุด ให้แตะใหม่
   */
  async function saveNumbering(doc: LayoutDoc, tableId: string | null): Promise<boolean> {
    const code = tableId ? info.byId.get(tableId)?.code ?? codes.get(tableId) ?? '' : ''
    setToast({ ok: true, text: `กำลังเปิดเลขที่นั่งโต๊ะ ${code}…` })
    const res = await seatRpc(sb, 'seat_save_layout', { p_id: ev.id, p_layout: doc, p_rev: ev.layout_rev, p_unassign_removed: false })
    if (res.ok) {
      const d = (res.data ?? {}) as { rev?: unknown; saved_at?: unknown }
      const r = Number(d.rev)
      if (Number.isFinite(r)) {
        setLayoutLocal(doc, r, typeof d.saved_at === 'string' ? d.saved_at : new Date().toISOString())
        setToast(null)
        return true
      }
    }
    void sync()
    if (!res.ok && res.answered && !isLayoutConflict(res.error)) {
      setToast({ ok: false, text: `เปิดเลขที่นั่งโต๊ะ ${code} ไม่สำเร็จ — ${seatErrorText(res.error)} (ยังไม่ได้จัดใคร)` })
    } else {
      setToast({ ok: false, text: 'ผังเพิ่งถูกแก้จากอีกเครื่อง หรือเน็ตหลุด — โหลดผังล่าสุดแล้ว ลองแตะเก้าอี้อีกครั้ง (ยังไม่ได้จัดใคร)' })
    }
    return false
  }

  /**
   * ที่นั่งก่อนจัด (สำหรับ "ย้อนกลับ") — 09/12/2569 เฉพาะเก้าอี้ที่ใช้อยู่จริง (fix-19)
   * seat_assign รับที่นั่งไม่เกินจำนวนคนตอนนี้ → ส่งตัวสำรองกลับไปด้วย = ย้อนกลับไม่ได้ทั้งชุด ; ไม่ใช้ที่นั่ง = ไม่ส่งเก้าอี้ (null)
   */
  function snapOf(p: SeatParty): SeatSnap {
    const need = partyNeed(p, ev?.kids_take_seat ?? true)
    return { party_id: p.id, table_id: p.table_id, chairs: need >= 1 && p.chairs ? p.chairs.slice(0, need) : null }
  }

  /** keepOpen (09/12/2569 ปุ่ม "เอาออก" ในการ์ดโต๊ะของหน้าต่างเลือกโต๊ะ) = หน้าต่างยังเปิดอยู่ จัดคนที่กำลังจัดต่อได้ */
  async function runAssign(ids: string[], tableId: string | null, startChair?: string, keepOpen = false) {
    if (!keepOpen) setPickFor(null)
    const moving = ids.map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p)
    if (moving.length === 0 || locked) return
    const snaps: SeatSnap[] = moving.map(snapOf)
    const base = moving.map(p => ({ party_id: p.id, table_id: tableId }))
    // 09/12/2569 แตะเก้าอี้ว่างของโต๊ะที่ยังไม่มีเลขที่นั่ง = เปิดเลขที่นั่งโต๊ะนี้ก่อน (บันทึกผัง) แล้วจัดลงเก้าอี้นั้น
    const plan = tableId && startChair ? numberTableAndSeat(ev.layout, parties, base, ev.kids_take_seat, tableId, startChair) : null
    let layout = ev.layout
    let opened = ''
    let moves: AssignMove[]
    if (plan) {
      if (!(await saveNumbering(plan.doc, tableId))) return
      layout = plan.doc
      moves = plan.moves
      opened = ` · เปิดเลขที่นั่งโต๊ะนี้แล้ว (${plan.range})`
    } else {
      moves = tableId && startChair
        ? withChairsFrom(ev.layout, parties, base, ev.kids_take_seat, tableId, startChair)
        : withSuggestedChairs(ev.layout, parties, base, ev.kids_take_seat)
    }
    const out = await assign(moves, undefined, { optimistic: true })
    if (out !== 'applied') return
    const movedIds = new Set(moving.map(p => p.id))
    setSelected(cur => (Array.from(cur).some(id => movedIds.has(id)) ? new Set(Array.from(cur).filter(id => !movedIds.has(id))) : cur))
    const people = moving.reduce((s, p) => s + peopleOf(p), 0)
    const who = moving.length === 1 ? moving[0].name : countText(moving.length, people)
    const t = tableId ? info.byId.get(tableId) : undefined
    const single = moving.length === 1 ? moving[0] : null
    // ที่นั่งของคนที่จัดเท่านั้น (ไม่รวมเก้าอี้ที่ตั้งให้แขกเดิมของโต๊ะตอนเปิดเลขที่นั่ง)
    const mineMoves = moves.filter(m => movedIds.has(m.party_id))
    const allChairs = mineMoves.flatMap(m => m.chairs ?? [])
    const seat = tableId && (single || startChair)
      ? chairsText(tableItemOf(layout, tableId), single ? mineMoves[0]?.chairs ?? null : allChairs)
      : ''
    let note = opened
    const item = tableId && startChair ? tableItemOf(layout, tableId) : null
    if (tableId && item && hasSeatNumbers(item)) {
      // 09/12/2569 ขาดกี่ที่ = นับเก้าอี้เดิมของคนที่นั่งโต๊ะนี้อยู่แล้วและคงไว้ด้วย (ว่างไม่พอ = เขาไม่ถูกย้ายที่ — withChairsFrom)
      const short = seatShortOf(layout, parties, mineMoves, ev.kids_take_seat, tableId)
      if (short > 0) note += ` · ที่นั่งว่างไม่พอ ขาด ${short} ที่`
      else if (!chairsContiguous(item, allChairs)) note += ' · ที่นั่งไม่ติดกัน'
    }
    const fromIds = Array.from(new Set(snaps.map(s => s.table_id).filter((x): x is string => !!x)))
    const from = fromIds.length === 1 ? info.byId.get(fromIds[0])?.code ?? codes.get(fromIds[0]) ?? '' : ''
    const text = tableId
      ? `จัด ${who} ลงโต๊ะ ${t?.code ?? codes.get(tableId) ?? ''}${seat ? ` · ที่นั่ง ${seat}` : ''} แล้ว${note}`
      : `เอา ${who} ออกจากโต๊ะ${from ? ` ${from} ` : ''}แล้ว`
    const sameList = (a: readonly string[] | null | undefined, b: readonly string[] | null | undefined): boolean =>
      (a ?? []).length === (b ?? []).length && (a ?? []).every((k, i) => k === (b ?? [])[i])
    const changed = snaps.some(s => s.table_id !== tableId)
      || (!!startChair && mineMoves.some(m => m.chairs !== undefined && !sameList(snaps.find(s => s.party_id === m.party_id)?.chairs, m.chairs)))
    actionKey.current += 1
    setAction({
      key: actionKey.current,
      text,
      undo: changed ? () => {
        setAction(null)
        void assign(undoMoves(snaps), 'ย้อนกลับแล้ว', { optimistic: true })
      } : undefined,
      seat: single && tableId && (t?.numbered || !!plan) ? () => {
        setAction(null)
        setChairFor({ tableId, partyId: single.id })
      } : undefined,
    })
  }

  /**
   * 09/12/2569 บอส: "เอาคนที่กดอยู่เข้าไปแทนได้ตามต้องการ" — เอา outId ออกจากโต๊ะ + จัด ids ลงโต๊ะเดิมของเขา
   * เก้าอี้: เริ่มที่เก้าอี้แรก (ตามเลขที่นั่ง) ของคนที่ออก ติดกันตามจำนวนคน (withChairsFrom — คิดเหมือนเขาลุกแล้ว)
   * ส่งครั้งเดียว (seat_assign ตรวจเก้าอี้ชนจากผลสุดท้าย) — ไม่สำเร็จ = ไม่เปลี่ยนใคร ; ย้อนกลับ = ทั้งสองฝั่งกลับที่เดิม
   */
  async function runReplace(outId: string, ids: string[]) {
    setPickFor(null)
    const out = partiesById.get(outId)
    const moving = ids.filter(id => id !== outId).map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p)
    const plan = out && !locked ? replaceMoves(ev.layout, parties, outId, moving.map(p => p.id), ev.kids_take_seat) : null
    if (!out || !plan || moving.length === 0) return
    const { tableId, moves, mine, rest } = plan
    const snaps: SeatSnap[] = [out, ...moving].map(snapOf)
    const item = tableItemOf(ev.layout, tableId)
    const res = await assign(moves, undefined, { optimistic: true })
    if (res !== 'applied') return
    const movedIds = new Set([outId, ...moving.map(p => p.id)])
    setSelected(cur => (Array.from(cur).some(id => movedIds.has(id)) ? new Set(Array.from(cur).filter(id => !movedIds.has(id))) : cur))
    const people = moving.reduce((s, p) => s + peopleOf(p), 0)
    const who = moving.length === 1 ? moving[0].name : countText(moving.length, people)
    const code = info.byId.get(tableId)?.code ?? codes.get(tableId) ?? ''
    const chairs = mine.flatMap(m => m.chairs ?? [])
    const seat = chairs.length > 0 ? chairsText(item, chairs) : ''
    const short = item && hasSeatNumbers(item) ? seatShortOf(ev.layout, rest, mine, ev.kids_take_seat, tableId) : 0
    const single = moving.length === 1 ? moving[0] : null
    actionKey.current += 1
    setAction({
      key: actionKey.current,
      text: `ให้ ${who} นั่งแทน ${out.name} ที่โต๊ะ ${code}${seat ? ` · ที่นั่ง ${seat}` : ''} แล้ว${short > 0 ? ` · ที่นั่งว่างไม่พอ ขาด ${short} ที่` : ''} · ${out.name} ยังไม่มีโต๊ะ`,
      undo: () => {
        setAction(null)
        void assign(undoMoves(snaps), 'ย้อนกลับแล้ว', { optimistic: true })
      },
      seat: single && info.byId.get(tableId)?.numbered ? () => {
        setAction(null)
        setChairFor({ tableId, partyId: single.id })
      } : undefined,
    })
  }

  return (
    <div className="space-y-4">
      {locked && (
        <div className="alert-warn" role="status">
          <AlertTriangle {...ICON_SM} />
          <p>{ev.purged_at ? 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว — ดูได้อย่างเดียว' : 'งานนี้เก็บถาวรแล้ว — เปิดกลับในแท็บ "สรุป & ตั้งค่างาน" ก่อนแก้ไข'}</p>
        </div>
      )}

      <RsvpSummary parties={parties} totals={totals} facets={facets} onPick={pickFacets} />

      <ReviewList
        onOpen={openParty}
        onDelete={ps => setDlg({ kind: 'delete', parties: ps })}
        notify={notify}
        locked={locked}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="มุมมองแท็บจัดการแขก" className="grid grid-cols-2 gap-1 rounded-xl border border-gray-200 bg-white p-1">
          {([['list', 'รายชื่อ', List], ['assign', 'จัดที่นั่ง', Armchair]] as const).map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              aria-pressed={sub === k}
              onClick={() => openSub(k)}
              className={clsx(
                'lift-hover lift-seg flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-4 text-sm whitespace-nowrap',
                sub === k ? 'bg-brand-100 font-semibold text-brand-700' : 'font-medium text-gray-700 active:bg-gray-150 [@media(hover:hover)]:hover:bg-gray-100',
              )}
            >
              <Icon {...ICON_XS} />
              {label}
            </button>
          ))}
        </div>
        <span className="hidden flex-1 sm:block" />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={() => setDlg({ kind: 'party', party: null })} disabled={locked}>
            <UserPlus {...ICON_SM} />
            เพิ่มแขก
          </button>
          <button type="button" className="btn-secondary" onClick={() => setDlg({ kind: 'import' })} disabled={locked}>
            <Upload {...ICON_SM} />
            นำเข้า
          </button>
          <button type="button" className="btn-secondary" onClick={() => setDlg({ kind: 'groups' })}>
            <Users {...ICON_SM} />
            กลุ่ม ({groups.length})
          </button>
          <ExportMenu
            event={ev}
            parties={parties}
            filtered={filtered ? view.rows : null}
            groupsById={groupsById}
            codes={codes}
            onLinks={() => setDlg({ kind: 'links' })}
          />
        </div>
      </div>

      <div ref={listBox} hidden={sub !== 'list'} className="space-y-3">
        {parties.length === 0 ? (
          <div className="card empty-state">
            <p className="empty-state-title">ยังไม่มีแขก</p>
            <p>เพิ่มทีละกลุ่ม หรือวางรายชื่อจาก LINE / Excel ได้ทีเดียว</p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <button type="button" className="btn-primary" onClick={() => setDlg({ kind: 'import' })} disabled={locked}>
                <Upload {...ICON_SM} />
                นำเข้ารายชื่อ
              </button>
              <button type="button" className="btn-secondary" onClick={() => setDlg({ kind: 'party', party: null })} disabled={locked}>
                <UserPlus {...ICON_SM} />
                เพิ่มแขก
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* ลูกโดยตรงของกล่องรายชื่อ — ติดบนจอได้ตลอดความยาวรายการ */}
            <GuestSearch
              boxRef={searchBox}
              query={query}
              onQuery={setQuery}
              sort={sort}
              onSort={setSort}
              prioLetters={prioLetters}
              find={find}
              onNext={findNext}
              onPrev={findPrev}
              onShowAll={showAllMatches}
              sticky={searchSticky}
            />
            <FilterBar
              facets={facets}
              onFacets={f => setFacets({ ...f })}
              counts={counts}
              totals={totals}
              groups={groups}
              prioLetters={prioLetters}
            />
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 text-sm text-gray-700" aria-live="polite">
                แสดง <span className="font-semibold text-gray-900 tabular-nums">{countText(view.rows.length, viewPeople)}</span>
                <span className="text-gray-500"> จาก {parties.length} รายชื่อ</span>
              </p>
              {filtered && (
                <button type="button" className="btn-ghost" onClick={() => setFacets({ ...ALL_FACETS })}>
                  <FilterX {...ICON_SM} />
                  ล้างตัวกรอง
                </button>
              )}
              {view.rows.length > 0 && (
                <button type="button" className="btn-secondary" aria-pressed={allShownSelected}
                  onClick={() => toggleAll(view.rows.map(p => p.id), !allShownSelected)}>
                  <CheckSquare {...ICON_SM} />
                  {allShownSelected ? 'เลิกเลือกที่แสดง' : `เลือกทั้งหมดที่แสดง (${view.rows.length})`}
                </button>
              )}
            </div>
            <GuestList
              rows={view.rows}
              resetKey={resetKey}
              doc={ev.layout ?? null}
              kts={ev.kids_take_seat}
              groupsById={groupsById}
              selected={selected}
              onToggle={toggle}
              onToggleAll={toggleAll}
              onOpen={openParty}
              onDelete={deleteParty}
              onPickTable={pickTable}
              pending={pending}
              dups={dups}
              dupGroups={dupGroups}
              prio={prio}
              info={info}
              locked={locked}
              hits={hits ?? undefined}
              current={cur}
              jump={jump}
            />
            {selectedParties.length > 0 && (
              <BulkBar
                parties={selectedParties}
                onClear={clearSelection}
                onDelete={ps => setDlg({ kind: 'delete', parties: ps })}
                onMoveTable={() => setPickFor(selectedParties.map(p => p.id))}
                notify={notify}
                locked={locked}
              />
            )}
          </>
        )}
      </div>

      {assignVisited && (
        <div hidden={sub !== 'assign'}>
          <AssignBoard assign={assign} pending={pending} locked={locked} />
        </div>
      )}

      {pickFor && (
        <TablePicker
          ids={pickFor}
          prio={prio}
          info={info}
          onPick={(ids, tableId, startChair) => void runAssign(ids, tableId, startChair)}
          onRemove={id => void runAssign([id], null, undefined, true)}
          onReplace={(outId, ids) => void runReplace(outId, ids)}
          notice={action}
          onClose={() => setPickFor(null)}
          locked={locked}
        />
      )}
      {chairFor && (
        <ChairPickerDialog
          tableId={chairFor.tableId}
          focusPartyId={chairFor.partyId}
          assign={assign}
          locked={locked}
          onClose={() => setChairFor(null)}
        />
      )}
      {dlg?.kind === 'party' && (
        <PartyDialog
          key={dlg.party?.id ?? 'new'}
          party={dlg.party ? partiesById.get(dlg.party.id) ?? dlg.party : null}
          onClose={() => setDlg(null)}
          notify={notify}
          locked={locked}
        />
      )}
      {dlg?.kind === 'delete' && (
        <DeleteDialog
          parties={dlg.parties}
          onClose={() => setDlg(null)}
          onDeleted={ids => setSelected(cur => {
            const next = new Set(cur)
            for (const id of ids) next.delete(id)
            return next
          })}
          notify={notify}
        />
      )}
      {dlg?.kind === 'import' && <ImportDialog onClose={() => setDlg(null)} notify={notify} locked={locked} />}
      {dlg?.kind === 'groups' && <GroupsDialog onClose={() => setDlg(null)} notify={notify} locked={locked} />}
      {dlg?.kind === 'links' && (
        <LinksDialog
          parties={linksFiltered ? view.rows : parties}
          filteredCount={linksFiltered ? view.rows.length : null}
          codes={codes}
          onClose={() => setDlg(null)}
        />
      )}
      {assignDialog}
      <ActionToast value={action} onClose={closeAction} raised={sub === 'list' && selectedParties.length > 0} />
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
