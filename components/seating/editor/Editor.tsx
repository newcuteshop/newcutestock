'use client'
// ===== ตัวแก้ผัง (ใช้ได้ทั้งผังของงานและผังสถานที่ต้นแบบ) =====
// <Editor doc rev onSave onLoadLatest mode parties? canManage .../>
// - เอกสาร + ย้อนกลับ/ทำซ้ำ: useEditorState ; บันทึกอัตโนมัติ: useAutosave (ผู้เรียกส่ง onSave ที่คุยกับฐานข้อมูล)
// - ≥ lg: ผืนผ้าใบ + แผงรายละเอียดขวา ; แท็บเล็ต/มือถือ: ผืนผ้าใบ + ชีตล่าง (รายละเอียด)
// - แผงเพิ่มวัตถุ (08/12/2569 บอส: "ให้แถบทางซ้ายถูกย่อเก็บไว้เป็นไอคอนเพิ่มวัตถุ ... อยากได้การจัดผังให้เกือบเต็มจอ"):
//   ค่าเริ่มต้นย่อเก็บเป็นปุ่ม "เพิ่มวัตถุ" → แผงลอยทับมุมซ้ายผัง (ค้นหาได้) ; จอกว้างปักไว้ซ้ายผังได้ — จำไว้ในเครื่อง (localStorage)
// - ปุ่ม "เต็มจอ": ตัวแก้ทั้งชุดเต็มหน้าต่าง ซ่อนเมนู/หัวของแอป (Esc = ปิดแผง → เลิกเลือก → ออกจากเต็มจอ) — จำไว้ในเครื่อง
// - ผังถูกบันทึกจากเครื่องอื่นระหว่างที่เครื่องนี้ไม่มีที่แก้ค้าง → ใช้ผังใหม่ให้เลย (ล้างประวัติย้อนกลับ) ; มีที่แก้ค้าง → ชนตอนบันทึก → ConflictDialog
// - คีย์ลัด (เฉพาะตอนแท็บนี้แสดง และไม่ได้พิมพ์ในช่องกรอก): Ctrl/⌘+Z, Ctrl/⌘+Shift+Z, Ctrl+Y, Ctrl/⌘+D, Delete/Backspace, Esc, ลูกศร (Shift = 1 ม.)
// - 12/12/2569 (ผลตรวจรอบ 3): แก้จำนวนที่นั่ง/รูปทรง/ขนาดโต๊ะที่เปิดเลขที่นั่ง แล้วเลขของเก้าอี้เดิมเปลี่ยน → แถบเตือนเหนือผัง
//   "เลขเดิม → เลขใหม่" + ปุ่ม "คงเลขเดิม" (seatRelabel.ts) — เดิมเปลี่ยนเงียบๆ แขกที่เลือกเก้าอี้ไว้เห็นเลขใหม่โดยไม่มีใครรู้
//   (รอบทวน) เลขที่คงไว้ชนกับเลขอัตโนมัติหลังเพิ่มที่นั่งอีก = แถบบอกเลขซ้ำ ; "ใช้เลขใหม่" แก้เลขซ้ำให้ด้วย (เดิมแค่ปิดแถบ ผังบันทึกไม่ได้)
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { Copy, Download, ImageDown, ListOrdered, Loader2, LogOut, Map as MapIcon, Save, SlidersHorizontal, Trash2 } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { downloadBlob } from '@/lib/exportImage'
import {
  fillState, fillText, partyNeed, tableCode, tablesOf,
  type LayoutDoc, type SeatItemType, type SeatParty, type SeatTableFill, type SeatVenue,
} from '@/lib/seating'
import { ITEM_CATALOG, parseTableKind, TABLE_PRESETS, type TableKind, type TablePresetKey } from '@/lib/seatingItems'
import type { Pt } from '@/lib/seatingGeo'
import { seatPublicUrl } from '@/components/seating/storage'
import useEditorState from './useEditorState'
import useAutosave, { type LayoutSaveFn } from './useAutosave'
import { addItemAt, deleteItems, duplicateItems, layoutHash, moveItems, removedTableIds, restoreFrom, type LayoutRev } from './ops'
import EditorCanvas, { type CalibrateState, type CanvasApi } from './EditorCanvas'
import { PaletteDock, PalettePopover } from './Palette'
import PropertiesPanel from './PropertiesPanel'
import RoomPanel from './RoomPanel'
import TableListPanel from './TableListPanel'
import Toolbar from './Toolbar'
import Map3dButton from '@/components/seating/map3d/Map3dButton'
import RenumberDialog from './RenumberDialog'
import BgImageDialog from './BgImageDialog'
import CalibrateOverlay, { CALIBRATE_TOO_BIG, calibrateBgSafe } from './CalibrateOverlay'
import RemoveTablesDialog, { type RemovedTableInfo } from './RemoveTablesDialog'
import ConflictDialog from './ConflictDialog'
import ExportPngDialog from './ExportPngDialog'
import { autoRelabeled, keepRelabeled, liveRelabels, nextRelabels, relabelHeldCount, relabelText, type RelabelEntry } from './seatRelabel'
import ApplyVenueDialog, { briefText } from './ApplyVenueDialog'
import SaveAsVenueDialog from './SaveAsVenueDialog'

export type { LayoutSaveFn, LayoutSaveResult } from './useAutosave'
export type { LayoutRev } from './ops'

export interface EditorParties {
  byTable: ReadonlyMap<string, readonly SeatParty[]>
  kidsTakeSeat: boolean
}

export interface EditorProps {
  doc: LayoutDoc
  rev: LayoutRev
  /** เวลาบันทึกผังล่าสุดที่โหลดมา (แสดง "บันทึกแล้ว HH:MM") */
  savedAt?: string | null
  mode: 'event' | 'venue'
  /** แท็บนี้กำลังแสดง (คีย์ลัดทำงานเฉพาะตอนนี้) */
  active?: boolean
  onSave: LayoutSaveFn
  /** อ่านผังล่าสุดจากฐานข้อมูล (ใช้ตอนชนกับเครื่องอื่น) */
  onLoadLatest: () => Promise<{ doc: LayoutDoc; rev: LayoutRev } | { error: string }>
  onSaved?: (doc: LayoutDoc, rev: LayoutRev, savedAt: string) => void
  /** แขกตามโต๊ะ (เฉพาะผังของงาน) — ใช้แสดงความเต็มของโต๊ะ + เตือนก่อนลบโต๊ะที่มีแขก */
  parties?: EditorParties | null
  canManage: boolean
  /** งาน (เฉพาะโหมดงาน) — ใช้ใช้ผังต้นแบบ/เก็บเป็นผังต้นแบบ */
  eventId?: string | null
  /** ไม่รู้ผลของการใช้ผังต้นแบบ → โหลดข้อมูลงานใหม่ */
  onRecheck?: () => void
  exportTitle: string
  exportSubtitle: string
  exportFileBase: string
  saveAsVenueName?: string
  /** (งาน) ใช้ผังสถานที่แล้วผูกไว้ด้วย — ผู้จัดการ + งานยังไม่ปิด (fix-15) */
  canLink?: boolean
  /** (งาน) ผังสถานที่ที่งานนี้ผูกอยู่ (fix-15) */
  linkedVenueId?: string | null
  /** ข้อความบอกบริบทในกล่องยืนยันลบโต๊ะ/ล้างที่นั่ง — ผังสถานที่ที่ผูกกับงาน: แขกเป็นของงานนั้น (fix-15) */
  confirmNote?: string | null
  /** แถบบนตัวแก้ (สถานะการผูกผัง) — openApply เปิดหน้าต่าง "ใช้ผังสถานที่" โดยเลือกผังไว้ก่อน (fix-15) */
  renderTop?: (api: { openApply: (venueId?: string | null) => void; clean: boolean }) => ReactNode
}

type Dialog = 'renumber' | 'bg' | 'apply' | 'saveas' | 'export' | 'conflict' | 'remove' | null
type Sheet = 'details' | null

// ค่าที่จำไว้ในเครื่อง (08/12/2569) — อ่านไม่ได้ (โหมดส่วนตัว/ปิดพื้นที่เก็บ) = ค่าเริ่มต้น
export const PREF_PALETTE = 'seat-editor-palette' // 'docked' | 'collapsed' (ค่าเริ่มต้น = ย่อเก็บ)
export const PREF_FULLSCREEN = 'seat-editor-fullscreen' // '1' | '0'
function readPref(key: string): string | null {
  try { return window.localStorage.getItem(key) } catch { return null }
}
function writePref(key: string, value: string) {
  try { window.localStorage.setItem(key, value) } catch { /* เก็บไม่ได้ = ไม่จำ */ }
}

export default function Editor(props: EditorProps) {
  const { mode, canManage, parties } = props
  const ed = useEditorState(props.doc)
  const auto = useAutosave({ doc: ed.doc, rev: props.rev, save: props.onSave, onSaved: props.onSaved, savedAtInitial: props.savedAt ?? null })
  const [toast, setToast] = useToast()
  const canvasApi = useRef<CanvasApi | null>(null)

  const [snapOn, setSnapOn] = useState(true)
  // ชื่อโซน/วัตถุบนผัง: ปิดไว้ก่อน (บอสสั่ง 06/12/2569) — ดูชื่อที่แผงขวาตอนคลิก หรือชี้เมาส์
  const [showNames, setShowNames] = useState(false)
  const [boxMode, setBoxMode] = useState(false)
  const [freeRotate, setFreeRotate] = useState(false)
  const [stretchRound, setStretchRound] = useState(false)
  const [listView, setListView] = useState(false)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [calibrate, setCalibrate] = useState<CalibrateState | null>(null)
  // stale (09/12/2569) = ไม่มีโต๊ะ/เก้าอี้ให้คืน ทั้งในเครื่องนี้และผังล่าสุดในระบบ → กล่องบอกตรงๆ (เดิม "ไม่ลบ" วนถามซ้ำไม่จบ)
  const [removeInfo, setRemoveInfo] = useState<{ tables: RemovedTableInfo[]; count: number; pending: string[] | null; kind?: 'tables' | 'chairs'; chairsAlso?: number; stale?: boolean } | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [applyPreset, setApplyPreset] = useState<string | null>(null)
  // แผงเพิ่มวัตถุ (ลอย/ปักข้างผัง) + เต็มจอ — 08/12/2569
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [docked, setDocked] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const addBtnRef = useRef<HTMLButtonElement>(null)
  const paletteId = useId()
  useEffect(() => {
    setDocked(readPref(PREF_PALETTE) === 'docked')
    setFullscreen(readPref(PREF_FULLSCREEN) === '1')
  }, [])
  const dockPalette = useCallback((on: boolean) => {
    setDocked(on)
    setPaletteOpen(false)
    writePref(PREF_PALETTE, on ? 'docked' : 'collapsed')
  }, [])
  const setFull = useCallback((on: boolean) => {
    setFullscreen(on)
    writePref(PREF_FULLSCREEN, on ? '1' : '0')
  }, [])

  const { doc, sel } = ed
  const eventMode = mode === 'event'

  // ----- ผังจากภายนอกเปลี่ยน (บันทึกจากเครื่องอื่น / แก้ข้อมูลผังสถานที่) -----
  const autoRef = useRef(auto)
  autoRef.current = auto
  const edRef = useRef(ed)
  edRef.current = ed

  // ----- 12/12/2569 เลขที่นั่งเปลี่ยนเพราะแก้จำนวนที่นั่ง/รูปทรง/ขนาดโต๊ะ (แก้จากแผงรายละเอียด/ผืนผ้าใบ) → แถบเตือน -----
  const [relabel, setRelabel] = useState<RelabelEntry[] | null>(null)
  const userCommit = useCallback((next: LayoutDoc, nextSel?: string[]) => {
    const cur = edRef.current.doc
    edRef.current.commit(next, nextSel)
    setRelabel(prev => nextRelabels(prev, cur, next))
  }, [])
  useEffect(() => {
    const a = autoRef.current
    if (props.rev === a.rev()) return
    if (layoutHash(props.doc) === layoutHash(a.savedDoc())) { a.setRev(props.rev); return }
    if (a.isClean() && a.status === 'saved') {
      edRef.current.reset(props.doc)
      a.adopt(props.doc, props.rev)
      setAnnounce('โหลดผังล่าสุดจากอีกเครื่องแล้ว')
    }
  }, [props.rev, props.doc])

  // ----- ความเต็มของโต๊ะ (จากผังในเครื่อง + แขก) -----
  const fills = useMemo(() => {
    if (!parties) return null
    const m = new Map<string, SeatTableFill>()
    for (const t of tablesOf(doc)) {
      const seats = t.seats ?? 0
      const fill = (parties.byTable.get(t.id) ?? []).reduce((s, p) => s + partyNeed(p, parties.kidsTakeSeat), 0)
      m.set(t.id, { seats, fill, free: Math.max(0, seats - fill), state: fillState(fill, seats) })
    }
    return m
  }, [doc, parties])

  const bgUrl = doc.bg ? seatPublicUrl(doc.bg.path) || null : null
  // แถบเตือนเลขที่นั่งที่ยังตรงกับผังตอนนี้ (ย้อนกลับ/ตั้งเลขใหม่ = หายเอง)
  const relabelLive = useMemo(() => liveRelabels(relabel, doc), [relabel, doc])
  function keepOldSeatNumbers() {
    const r = keepRelabeled(doc, relabelLive)
    if (r.kept > 0) ed.commit(r.doc)
    setRelabel(null)
    setToast(r.failed > 0
      ? { ok: false, text: `คงเลขเดิมไม่ได้ ${r.failed} โต๊ะ (เลขจะซ้ำกัน) — แก้เลขเองในแผงเลขที่นั่งของโต๊ะนั้น` }
      : { ok: true, text: 'คงเลขที่นั่งเดิมแล้ว — เก้าอี้ที่เพิ่มได้เลขถัดไป (กดย้อนกลับได้)' })
  }
  // "ใช้เลขใหม่": เลขไม่ซ้ำ = ปิดแถบ ; เลขซ้ำ (เลขที่คงไว้/แก้เองชนเลขอัตโนมัติ) = เลขที่ชนกันกลับเป็นเลขอัตโนมัติ — ไม่งั้นผังบันทึกไม่ได้
  function acceptNewSeatNumbers() {
    const r = autoRelabeled(doc, relabelLive)
    if (r.fixed > 0) ed.commit(r.doc)
    setRelabel(null)
    if (r.fixed > 0) {
      const more = r.lines.length > 2 ? ` และอีก ${r.lines.length - 2} โต๊ะ` : ''
      const detail = r.lines.length > 0 ? ` — ${r.lines.slice(0, 2).join(' ; ')}${more}` : ''
      setToast({ ok: true, text: `ใช้เลขอัตโนมัติแทนเลขที่ซ้ำแล้ว${detail} (กดย้อนกลับได้)` })
    }
  }

  // ----- การกระทำ -----
  const addKind = useCallback((kind: string, at?: Pt) => {
    // ฟอร์มโต๊ะในแผงเลือกของส่ง "tbl:<รูปทรง>:<ที่นั่ง>" (08/12/2569) ; คีย์โต๊ะสำเร็จรูปเดิมยังรับได้
    const valid = kind in ITEM_CATALOG || TABLE_PRESETS.some(p => p.key === kind) || parseTableKind(kind) !== null
    if (!valid) return
    const pt = at ?? canvasApi.current?.center() ?? { x: doc.room.w / 2, y: doc.room.d / 2 }
    const r = addItemAt(doc, kind as SeatItemType | TablePresetKey | TableKind, pt, snapOn ? doc.grid : 0.1)
    ed.commit(r.doc, [r.id])
    setSheet(null)
    setPaletteOpen(false)
    const it = r.doc.items.find(i => i.id === r.id)
    if (it) setAnnounce(`เพิ่ม ${it.type === 'table' ? `โต๊ะ ${tableCode(it)}` : ITEM_CATALOG[it.type].th} แล้ว`)
  }, [doc, ed, snapOn])

  const tablesWithGuests = useCallback((ids: readonly string[]): RemovedTableInfo[] => {
    if (!parties) return []
    const out: RemovedTableInfo[] = []
    for (const it of doc.items) {
      if (it.type !== 'table' || !ids.includes(it.id)) continue
      const ps = parties.byTable.get(it.id) ?? []
      if (ps.length > 0) out.push({ id: it.id, code: tableCode(it), parties: ps })
    }
    return out
  }, [doc, parties])

  const deleteSel = useCallback(() => {
    const ids = doc.items.filter(i => sel.includes(i.id) && !i.locked).map(i => i.id)
    if (ids.length === 0) return
    const withGuests = tablesWithGuests(ids)
    if (withGuests.length > 0) {
      setRemoveInfo({ tables: withGuests, count: 0, pending: ids })
      setSheet(null)
      setDialog('remove')
      return
    }
    ed.commit(deleteItems(doc, ids), [])
    setSheet(null)
    setAnnounce(`ลบ ${ids.length} ชิ้นแล้ว (กดย้อนกลับได้)`)
  }, [doc, sel, ed, tablesWithGuests])

  const duplicateSel = useCallback(() => {
    if (sel.length === 0) return
    const r = duplicateItems(doc, sel, doc.grid)
    if (r.newIds.length) ed.commit(r.doc, r.newIds)
  }, [doc, sel, ed])

  const focusItem = useCallback((id: string) => {
    setListView(false)
    ed.select([id])
    setSheet(null)
    window.setTimeout(() => canvasApi.current?.focusItem(id), 0)
  }, [ed])

  // ฐานข้อมูลบอกว่ามีแขกนั่งโต๊ะที่ถูกลบ → แสดงรายการ (เทียบกับผังที่บันทึกล่าสุด)
  const prevStatus = useRef(auto.status)
  useEffect(() => {
    const was = prevStatus.current
    prevStatus.current = auto.status
    if (was === auto.status) return
    // กำลังจะออกจากหน้าแต่บันทึกแล้วชน/ต้องยืนยัน → ยกเลิกการออก แสดงกล่องของเรื่องนั้นแทน
    if ((auto.status === 'unassign' || auto.status === 'conflict') && auto.leaveTo) auto.cancelLeave()
    if (auto.status === 'unassign' && auto.unassignKind === 'chairs') {
      setRemoveInfo({ tables: [], count: auto.unassignCount, pending: null, kind: 'chairs' })
      setDialog('remove')
    } else if (auto.status === 'unassign') {
      const removed = removedTableIds(auto.savedDoc(), doc)
      const saved = auto.savedDoc()
      const tables: RemovedTableInfo[] = []
      for (const id of removed) {
        const ps = parties?.byTable.get(id) ?? []
        const it = saved.items.find(i => i.id === id)
        // หน้าผังสถานที่ไม่มีรายชื่อแขก (แขกเป็นของงานที่ผูกไว้) → บอกรหัสโต๊ะที่ลบทุกโต๊ะ
        if (it && (ps.length || !parties)) tables.push({ id, code: tableCode(it), parties: ps })
      }
      setRemoveInfo({ tables, count: auto.unassignCount, pending: null, chairsAlso: auto.unassignChairs })
      setDialog('remove')
    }
    if (auto.status === 'conflict') setDialog('conflict')
  }, [auto, doc, parties])

  // ----- คีย์ลัด -----
  const active = props.active !== false
  // เต็มจอเฉพาะตอนแท็บนี้แสดง (แท็บอื่นของงานไม่ถูกบัง)
  const fs = fullscreen && active
  useEffect(() => {
    if (!fs) return
    const el = document.documentElement
    const prev = el.style.overflow
    el.style.overflow = 'hidden'
    return () => { el.style.overflow = prev }
  }, [fs])
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (dialog || sheet || calibrate) {
        if (calibrate && e.key === 'Escape') setCalibrate(null)
        return
      }
      // Esc: ปิดแผงเพิ่มวัตถุก่อน (แม้โฟกัสอยู่ในช่องกรอกอื่น)
      if (e.key === 'Escape' && paletteOpen) { setPaletteOpen(false); return }
      const t = e.target as HTMLElement | null
      if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) ed.redo(); else ed.undo(); return }
      if (mod && k === 'y') { e.preventDefault(); ed.redo(); return }
      if (mod && k === 'd') { e.preventDefault(); duplicateSel(); return }
      if (mod) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length) { e.preventDefault(); deleteSel(); return }
      if (e.key === 'Escape') { if (sel.length) ed.select([]); else if (fs) setFull(false); return }
      const step = e.shiftKey ? 1 : 0.1
      const dir: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
      const d = dir[e.key]
      if (d && sel.length) {
        e.preventDefault()
        ed.commit(moveItems(doc, sel, d[0], d[1]))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, dialog, sheet, calibrate, paletteOpen, fs, setFull, sel, doc, ed, duplicateSel, deleteSel])

  // ----- ประกาศสิ่งที่เลือก (โปรแกรมอ่านจอ) -----
  useEffect(() => {
    if (sel.length === 0) return
    if (sel.length > 1) { setAnnounce(`เลือก ${sel.length} ชิ้น`); return }
    const it = doc.items.find(i => i.id === sel[0])
    if (it) setAnnounce(`เลือก ${it.type === 'table' ? `โต๊ะ ${tableCode(it)}` : it.label || ITEM_CATALOG[it.type].th}`)
    // ประกาศเฉพาะตอนการเลือกเปลี่ยน
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel])

  // ----- ผังชนกับเครื่องอื่น -----
  async function loadLatest(): Promise<string | null> {
    const r = await props.onLoadLatest()
    if ('error' in r) return r.error
    ed.reset(r.doc)
    auto.adopt(r.doc, r.rev)
    setDialog(null)
    setToast({ ok: true, text: 'โหลดผังล่าสุดแล้ว' })
    return null
  }
  async function overwrite(): Promise<string | null> {
    const r = await props.onLoadLatest()
    if ('error' in r) return r.error
    auto.setRev(r.rev)
    auto.resume()
    setDialog(null)
    return null
  }
  /**
   * 09/12/2569 แก้บั๊ก "ไม่ลบ (เก็บโต๊ะไว้)" วนถามซ้ำไม่จบ: ฐานข้อมูลนับแขกของทุกโต๊ะที่ไม่มีในผังที่ส่ง แต่ในเครื่องเทียบได้แค่กับผังที่บันทึกไว้ในเครื่อง
   * — โต๊ะที่ถูกเพิ่มจากที่อื่นโดยเวอร์ชันไม่ขยับ (เช่น SQL) / ผังสถานที่ที่ไม่ตรงกับงานที่ผูก / ข้อมูลค้าง = ในเครื่องไม่มีอะไรให้คืน
   * → บันทึกผังเดิมซ้ำ → ถามซ้ำ ; ทางออกเหลือแต่ปุ่มแดง (ลบโต๊ะ + แขกหลุดโต๊ะ)
   * ตอนนี้: ในเครื่องไม่มีอะไรให้คืน → โหลดผังล่าสุดในระบบมาเทียบ — มีโต๊ะ/เก้าอี้ให้คืน = ใส่คืนจากผังล่าสุด (ที่แก้ไว้ในเครื่องยังอยู่) แล้วบันทึกต่อ
   * ; ผังล่าสุดเวอร์ชันใหม่กว่า = กล่องผังชน ; ไม่มีให้คืนจริงๆ = กล่องบอกตรงๆ (stale) ให้เลือกเอง ไม่บันทึกวนซ้ำ
   */
  async function keepFromLatest(kind: 'tables' | 'chairs') {
    setRemoveBusy(true)
    let r: Awaited<ReturnType<typeof props.onLoadLatest>>
    try {
      r = await props.onLoadLatest()
    } catch {
      r = { error: 'โหลดผังล่าสุดไม่สำเร็จ — ลองใหม่อีกครั้ง' }
    } finally {
      setRemoveBusy(false)
    }
    if ('error' in r) { setToast({ ok: false, text: r.error }); return }
    if (String(r.rev) !== String(auto.rev())) { setRemoveInfo(null); setDialog('conflict'); return }
    const { ids, next } = restoreFrom(kind, r.doc, doc)
    if (ids.length === 0 || next === doc) { setRemoveInfo(cur => (cur ? { ...cur, stale: true } : cur)); return }
    auto.adopt(r.doc, r.rev)
    ed.commit(layoutHash(next) === layoutHash(r.doc) ? r.doc : next)
    setRemoveInfo(null)
    setDialog(null)
    setToast({ ok: true, text: kind === 'chairs' ? 'คืนเก้าอี้ของโต๊ะนั้นแล้ว (จากผังล่าสุดในระบบ)' : `ใส่โต๊ะคืนแล้ว ${ids.length} โต๊ะ (จากผังล่าสุดในระบบ)` })
  }
  function downloadJson() {
    const blob = new Blob([JSON.stringify(doc, null, 1)], { type: 'application/json' })
    downloadBlob(blob, `${props.exportFileBase.replace(/[\\/:*?"<>|]+/g, '-')}-สำรอง.json`)
  }

  function onStatusClick() {
    if (auto.status === 'error' || auto.status === 'unsure') auto.saveNow()
    else if (auto.status === 'conflict') setDialog('conflict')
    else if (auto.status === 'unassign') setDialog('remove')
  }

  // ----- เทียบสเกลรูปพื้นหลัง -----
  function onCalibratePoint(pt: Pt) {
    setCalibrate(c => (!c ? c : !c.a ? { a: pt, b: null } : !c.b ? { ...c, b: pt } : c))
  }
  function applyCalibrate(realM: number) {
    if (doc.bg && calibrate?.a && calibrate.b) {
      // 12/12/2569: ผลเกินขอบเขตของฐานข้อมูล = ไม่ปรับ (กล่องเทียบสเกลกันไว้แล้ว — ตรงนี้กันซ้ำ)
      const bg = calibrateBgSafe(doc.bg, calibrate.a, calibrate.b, realM)
      if (bg) {
        ed.commit({ ...doc, bg })
        setToast({ ok: true, text: 'ปรับขนาดรูปพื้นหลังแล้ว (กดย้อนกลับได้)' })
      } else setToast({ ok: false, text: CALIBRATE_TOO_BIG })
    }
    setCalibrate(null)
  }

  const clean = auto.status === 'saved'
  const tools = (
    <>
      <button type="button" className="btn-secondary justify-start" onClick={() => { setSheet(null); setDialog('renumber') }}>
        <ListOrdered {...ICON_SM} />เรียงเลขโต๊ะใหม่
      </button>
      {eventMode && props.eventId && (
        <button type="button" className="btn-secondary justify-start" onClick={() => { setSheet(null); setApplyPreset(null); setDialog('apply') }}>
          <MapIcon {...ICON_SM} />ใช้ผังสถานที่
        </button>
      )}
      {eventMode && props.eventId && canManage && (
        <button type="button" className="btn-secondary justify-start" onClick={() => { setSheet(null); setDialog('saveas') }}>
          <Save {...ICON_SM} />เก็บเป็นผังสถานที่
        </button>
      )}
      <button type="button" className="btn-secondary justify-start" onClick={() => { setSheet(null); setDialog('export') }}>
        <ImageDown {...ICON_SM} />บันทึกรูปผัง (PNG)
      </button>
      <button type="button" className="btn-ghost justify-start" onClick={downloadJson}>
        <Download {...ICON_SM} />ดาวน์โหลดไฟล์ผัง (.json)
      </button>
    </>
  )

  const panel = sel.length > 0 ? (
    <PropertiesPanel
      doc={doc} sel={sel} commit={userCommit} stretchRound={stretchRound} setStretchRound={setStretchRound}
      fills={fills} partiesByTable={parties?.byTable ?? null}
      onDuplicate={duplicateSel} onDelete={deleteSel} onFocus={focusItem}
    />
  ) : (
    <RoomPanel doc={doc} commit={ed.commit} fills={fills} eventMode={eventMode}
      onBg={() => { setSheet(null); setDialog('bg') }} tools={tools} />
  )

  const single = sel.length === 1 ? doc.items.find(i => i.id === sel[0]) ?? null : null
  const singleFill = single && single.type === 'table' && fills ? fills.get(single.id) ?? null : null
  const singleParties = single && parties ? parties.byTable.get(single.id) ?? [] : []
  const selLabel = sel.length > 1 ? `${sel.length} ชิ้น`
    : single ? (single.type === 'table' ? `โต๊ะ ${tableCode(single)}` : single.label || ITEM_CATALOG[single.type].th) : ''

  return (
    <div
      className={fs
        ? 'fixed inset-0 z-[45] !mt-0 flex flex-col gap-2 overflow-hidden overscroll-contain bg-gray-50 px-2 pb-[calc(0.5rem_+_env(safe-area-inset-bottom))] pt-[calc(0.5rem_+_env(safe-area-inset-top))]'
        : 'space-y-3'}
      data-editor-fullscreen={fs ? 'on' : undefined}
    >
      {!fs && props.renderTop?.({ openApply: (venueId) => { setSheet(null); setApplyPreset(venueId ?? null); setDialog('apply') }, clean })}
      <Toolbar
        status={auto.status} savedAt={auto.savedAt} unassignKind={auto.unassignKind} onStatusClick={onStatusClick}
        canUndo={ed.canUndo} canRedo={ed.canRedo} onUndo={ed.undo} onRedo={ed.redo}
        onZoomIn={() => canvasApi.current?.zoomBy(0.7)} onZoomOut={() => canvasApi.current?.zoomBy(1 / 0.7)} onFit={() => canvasApi.current?.fit()}
        snapOn={snapOn} onSnap={() => setSnapOn(v => !v)}
        showNames={showNames} onNames={() => setShowNames(v => !v)}
        boxMode={boxMode} onBox={() => setBoxMode(v => !v)}
        freeRotate={freeRotate} onFreeRotate={() => setFreeRotate(v => !v)}
        listView={listView} onList={() => setListView(v => !v)}
        onAdd={() => {
          if (listView) { setListView(false); setPaletteOpen(true) } else setPaletteOpen(v => !v)
        }}
        addOpen={paletteOpen} addControls={paletteId} addRef={addBtnRef} addDocked={docked}
        fullscreen={fs} onFullscreen={() => setFull(!fs)}
        extra={<Map3dButton source={{ kind: 'staff', doc, title: props.exportTitle }} className="btn-secondary" />}
      />

      {auto.status === 'invalid' && auto.errors.length > 0 && (
        <div className="alert-err" role="alert">
          <div className="min-w-0 text-sm">
            <p className="font-semibold">ยังบันทึกไม่ได้ — แก้จุดเหล่านี้ก่อน</p>
            <ul className="list-disc pl-5">
              {auto.errors.slice(0, 4).map(e => <li key={e} className="break-words">{e}</li>)}
            </ul>
          </div>
        </div>
      )}
      {relabelLive.length > 0 && (() => {
        const t = relabelText(relabelLive, doc, relabelHeldCount(relabelLive, parties?.byTable ?? null))
        return (
          <div className="alert-warn" role="status">
            <div className="min-w-0 flex-1 space-y-1 text-sm">
              <p className="font-semibold">{t.title}</p>
              <ul className="list-disc pl-5">
                {t.lines.slice(0, 4).map(l => <li key={l} className="break-words">{l}</li>)}
                {t.lines.length > 4 && <li>และอีก {t.lines.length - 4} โต๊ะ</li>}
              </ul>
              <p className="break-words">{t.note}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" className="btn-secondary min-h-[44px]" onClick={keepOldSeatNumbers}>คงเลขเดิม</button>
                <button type="button" className="btn-ghost min-h-[44px]" onClick={acceptNewSeatNumbers}>ใช้เลขใหม่</button>
              </div>
            </div>
          </div>
        )
      })()}
      {(auto.status === 'error' || auto.status === 'unsure') && auto.message && (
        <button type="button" className="alert-warn w-full text-left text-sm" onClick={() => auto.saveNow()}>
          <span className="min-w-0 break-words">{auto.message}</span>
        </button>
      )}

      <div className={clsx(
        'grid',
        docked ? 'lg:grid-cols-[14rem_minmax(0,1fr)_18rem]' : 'lg:grid-cols-[minmax(0,1fr)_18rem]',
        fs ? 'min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-2' : 'gap-3',
      )}>
        {docked && (
          <PaletteDock
            onAdd={k => addKind(k)} onCollapse={() => dockPalette(false)}
            className={clsx('hidden lg:flex', fs ? 'min-h-0' : 'max-h-[calc(100dvh-13rem)] min-h-[480px]')}
          />
        )}

        <div className={fs ? 'flex min-h-0 min-w-0 flex-col gap-2' : 'min-w-0 space-y-2'}>
          <div className={listView ? 'hidden' : clsx(
            'relative overflow-hidden rounded-xl border border-gray-200 bg-gray-100',
            fs ? 'min-h-0 flex-1' : 'h-[60dvh] min-h-[320px] lg:h-[calc(100dvh-13rem)] lg:min-h-[480px]',
          )}>
            <EditorCanvas
              doc={doc} sel={sel} onSelect={ed.select} onCommit={userCommit}
              snapOn={snapOn} showNames={showNames} boxMode={boxMode} freeRotate={freeRotate} stretchRound={stretchRound}
              fills={fills} bgUrl={bgUrl} calibrate={calibrate} onCalibratePoint={onCalibratePoint}
              onDropKind={(k, pt) => addKind(k, pt)} apiRef={canvasApi}
              className="absolute inset-0"
              ariaLabel={mode === 'event' ? 'ผังของงาน (แตะเพื่อเลือก ลากเพื่อย้าย)' : 'ผังสถานที่ (แตะเพื่อเลือก ลากเพื่อย้าย)'}
            />
            {calibrate && <CalibrateOverlay state={calibrate} bg={doc.bg} onCancel={() => setCalibrate(null)} onApply={applyCalibrate} />}
            {paletteOpen && !calibrate && (
              <PalettePopover
                id={paletteId} anchorRef={addBtnRef}
                onAdd={k => addKind(k)} onClose={() => setPaletteOpen(false)} onDock={() => dockPalette(true)}
              />
            )}
            {!calibrate && single && single.type === 'table' && singleFill && (
              <div className="pointer-events-none absolute inset-x-2 bottom-2 rounded-lg border border-gray-200 bg-white/95 px-3 py-2 text-sm text-gray-800">
                <p className="font-semibold text-gray-900">{`โต๊ะ ${tableCode(single)} · ${fillText(singleFill)}`}</p>
                {singleParties.length > 0 ? (
                  <p className="break-words">
                    {singleParties.slice(0, 8).map(p => p.nickname || p.name).join(', ')}
                    {singleParties.length > 8 ? ` และอีก ${singleParties.length - 8}` : ''}
                  </p>
                ) : <p className="text-gray-600">ยังไม่มีแขก</p>}
              </div>
            )}
          </div>
          {listView && (
            <div className={clsx('card relative overflow-y-auto overscroll-contain', fs ? 'min-h-0 flex-1' : 'max-h-[70dvh] lg:max-h-[calc(100dvh-13rem)]')}>
              <TableListPanel doc={doc} sel={sel} fills={fills} onPick={focusItem} />
            </div>
          )}

          {/* แท็บเล็ต/มือถือ: แถบของที่เลือก */}
          <div className="flex flex-wrap items-center gap-2 lg:hidden">
            {sel.length > 0 ? (
              <>
                <span className="min-w-0 flex-1 break-words text-sm font-semibold text-gray-900">เลือก: {selLabel}</span>
                <button type="button" className="btn-icon" aria-label="ทำซ้ำของที่เลือก" onClick={duplicateSel}><Copy {...ICON_SM} /></button>
                <button type="button" className="btn-icon btn-icon-danger" aria-label="ลบของที่เลือก" onClick={deleteSel}><Trash2 {...ICON_SM} /></button>
                <button type="button" className="btn-secondary" onClick={() => setSheet('details')}><SlidersHorizontal {...ICON_SM} />รายละเอียด</button>
              </>
            ) : (
              <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => setSheet('details')}>
                <SlidersHorizontal {...ICON_SM} />ห้อง พื้นหลัง และเครื่องมือ
              </button>
            )}
          </div>
        </div>

        {/* relative: ข้อความ sr-only (absolute) ในแผงต้องอยู่ในกรอบเลื่อนนี้ — ไม่งั้นดันหน้าเว็บให้ยาว แล้วจอกระโดดตอนเลือกโต๊ะ */}
        <aside className={clsx('card relative hidden overflow-y-auto overscroll-contain p-4 lg:block', fs ? 'min-h-0' : 'max-h-[calc(100dvh-13rem)] min-h-[480px]')} aria-label={sel.length ? 'รายละเอียดของที่เลือก' : 'ห้องและเครื่องมือ'}>
          {panel}
        </aside>
      </div>

      <p className="sr-only" aria-live="polite">{announce}</p>

      {sheet === 'details' && (
        <DialogShell title={sel.length ? `รายละเอียด: ${selLabel}` : 'ห้องและเครื่องมือ'} icon={<SlidersHorizontal {...ICON} />} onClose={() => setSheet(null)}>
          {panel}
        </DialogShell>
      )}

      {dialog === 'renumber' && <RenumberDialog doc={doc} sel={sel} onApply={d => ed.commit(d)} onClose={() => setDialog(null)} />}
      {dialog === 'bg' && (
        <BgImageDialog doc={doc} commit={d => ed.commit(d)} onClose={() => setDialog(null)}
          onCalibrate={() => { setDialog(null); setListView(false); setCalibrate({ a: null, b: null }) }} />
      )}
      {dialog === 'remove' && removeInfo && (
        <RemoveTablesDialog
          tables={removeInfo.tables}
          count={removeInfo.count}
          kind={removeInfo.kind}
          chairsAlso={removeInfo.chairsAlso ?? 0}
          context={props.confirmNote ?? null}
          stale={!!removeInfo.stale}
          busy={removeBusy}
          onConfirm={() => {
            if (removeBusy) return
            auto.allowUnassign()
            if (removeInfo.pending) ed.commit(deleteItems(doc, removeInfo.pending), [])
            else auto.resume()
            setRemoveInfo(null)
            setDialog(null)
          }}
          onCancel={() => {
            if (removeBusy) return
            // ไม่มีอะไรให้คืนแล้ว (stale) = ปิดกล่อง ยังไม่บันทึก — ไม่ส่งผังเดิมซ้ำให้ถามวน ; แตะสถานะบันทึกเพื่อเปิดกล่องนี้อีกครั้ง
            if (removeInfo.stale) { setDialog(null); return }
            // คืนแล้วผังเท่ากับที่บันทึกไว้ = ใช้ผังที่บันทึกไว้เลย (ไม่บันทึกซ้ำ — งาน/ผังสถานที่ที่ผูกไว้ไม่ขยับเวอร์ชันโดยไม่มีอะไรเปลี่ยน)
            const back = (next: LayoutDoc) => {
              const saved = auto.savedDoc()
              ed.commit(layoutHash(next) === layoutHash(saved) ? saved : next)
              auto.resume()
            }
            if (removeInfo.kind === 'chairs') {
              const { ids, next } = restoreFrom('chairs', auto.savedDoc(), doc)
              if (ids.length === 0) { void keepFromLatest('chairs'); return }
              back(next)
              setToast({ ok: true, text: 'คืนเก้าอี้ของโต๊ะนั้นแล้ว' })
            } else if (!removeInfo.pending) {
              const { ids, next } = restoreFrom('tables', auto.savedDoc(), doc)
              if (ids.length === 0) { void keepFromLatest('tables'); return }
              back(next)
              setToast({ ok: true, text: 'ใส่โต๊ะที่ลบกลับคืนแล้ว' })
            }
            setRemoveInfo(null)
            setDialog(null)
          }}
        />
      )}
      {dialog === 'conflict' && (
        <ConflictDialog onLoadLatest={loadLatest} onOverwrite={overwrite} onDownload={downloadJson} onClose={() => setDialog(null)} />
      )}
      {auto.leaveTo && (() => {
        const waiting = auto.status === 'dirty' || auto.status === 'saving'
        const why = auto.status === 'conflict' ? 'ผังนี้ถูกแก้ไขจากเครื่องอื่น บันทึกอัตโนมัติหยุดอยู่'
          : auto.status === 'unassign' ? (auto.unassignKind === 'chairs' ? 'รอยืนยันการล้างที่นั่งที่แขกเลือกไว้' : 'รอยืนยันการลบโต๊ะที่ยังมีแขกนั่ง')
          : auto.status === 'invalid' ? 'ผังมีข้อผิดพลาด ยังบันทึกไม่ได้'
          : auto.message ?? 'บันทึกผังไม่สำเร็จ'
        return (
          <DialogShell
            title={waiting ? 'กำลังบันทึกผังก่อนออกจากหน้านี้' : 'ผังยังไม่ได้บันทึก'}
            subtitle={waiting ? 'บันทึกเสร็จแล้วจะไปหน้าที่เลือกให้เอง' : 'ถ้าออกตอนนี้ สิ่งที่แก้หลังการบันทึกครั้งล่าสุดจะหายไป'}
            icon={waiting ? <Loader2 {...ICON} className="animate-spin" /> : <LogOut {...ICON} />}
            tone={waiting ? 'brand' : 'warn'}
            onClose={auto.cancelLeave}
            footer={
              <div className="grid gap-2">
                {!waiting && (auto.status === 'error' || auto.status === 'unsure') && (
                  <button type="button" className="btn-primary" onClick={() => auto.saveNow()}>
                    <Save {...ICON_SM} />
                    ลองบันทึกอีกครั้ง
                  </button>
                )}
                <button type="button" className="btn-secondary" onClick={auto.cancelLeave}>อยู่หน้านี้ต่อ</button>
                {!waiting && (
                  <button type="button" className="btn-danger" onClick={auto.forceLeave}>
                    <LogOut {...ICON_SM} />
                    ออกโดยไม่บันทึก
                  </button>
                )}
              </div>
            }
          >
            {waiting
              ? <p className="text-sm text-gray-700" role="status">กำลังบันทึกผัง…</p>
              : (
                <>
                  <p className="text-sm text-gray-700 break-words">{why}</p>
                  <button type="button" className="btn-ghost w-full justify-start" onClick={downloadJson}>
                    <Download {...ICON_SM} />
                    ดาวน์โหลดผังของเครื่องนี้ (.json) เก็บไว้ก่อน
                  </button>
                </>
              )}
          </DialogShell>
        )
      })()}
      {dialog === 'export' && (
        <ExportPngDialog doc={doc} title={props.exportTitle} subtitle={props.exportSubtitle} fileBase={props.exportFileBase}
          partiesByTable={parties?.byTable ?? null} fills={fills} onClose={() => setDialog(null)} />
      )}
      {dialog === 'apply' && props.eventId && (
        <ApplyVenueDialog
          eventId={props.eventId}
          getRev={() => Number(auto.rev())}
          clean={clean}
          partiesByTable={parties?.byTable ?? new Map()}
          canLink={!!props.canLink}
          initialVenueId={applyPreset}
          linkedVenueId={props.linkedVenueId ?? null}
          onApplied={(d, rev, savedAt, out) => {
            // ผูกแล้ว = ล้างประวัติย้อนกลับ (กดย้อนกลับแล้วบันทึก = ผังเดิมจะไปทับผังสถานที่ด้วย)
            if (out.linked) ed.reset(d)
            else ed.commit(d, [])
            auto.adopt(d, rev, savedAt)
            props.onSaved?.(d, rev, savedAt)
            props.onRecheck?.()
            setToast({
              ok: true,
              text: out.linked
                ? `ใช้ผังสถานที่ "${out.venueName}" และผูกไว้แล้ว — แก้ที่นี่ ผังสถานที่เปลี่ยนตาม${out.unlinked ? ` (งาน ${briefText(out.unlinked)} เลิกผูกแล้ว)` : ''}`
                : 'ใช้ผังสถานที่แล้ว (กดย้อนกลับเพื่อกลับไปผังเดิมได้)',
            })
          }}
          onRecheck={() => props.onRecheck?.()}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'saveas' && props.eventId && (
        <SaveAsVenueDialog
          eventId={props.eventId}
          defaultName={props.saveAsVenueName ?? props.exportTitle}
          clean={clean}
          onSaved={(v: SeatVenue) => setToast({ ok: true, text: `เก็บเป็นผังสถานที่ "${v.name}" แล้ว` })}
          onClose={() => setDialog(null)}
        />
      )}

      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
