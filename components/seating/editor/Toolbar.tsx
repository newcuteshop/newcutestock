'use client'
// ===== ตัวแก้ผัง: แถบเครื่องมือ — เพิ่มวัตถุ, ย้อนกลับ/ทำซ้ำ, ซูม/พอดีจอ, ดูดเข้ากริด, เลือกหลายชิ้น, หมุนอิสระ, มุมมองรายการ, เต็มจอ + สถานะบันทึก =====
// ปุ่มไอคอนทุกปุ่มมี aria-label ภาษาไทย ; ปุ่มเปิด/ปิดใช้ aria-pressed
// 08/12/2569: ปุ่ม "เพิ่มวัตถุ" แสดงทุกขนาดจอ (แผงซ้ายย่อเก็บเป็นปุ่มนี้ — aria-expanded) ; ปุ่ม "เต็มจอ" = ผังเต็มหน้าต่าง ซ่อนเมนูของแอป (Esc ออก)
import type { Ref } from 'react'
import clsx from 'clsx'
import {
  AlertTriangle, BoxSelect, Check, CloudOff, Grid3x3, List, Loader2, Magnet, Type, Maximize, Maximize2, Minimize2, Plus, Redo2, RotateCw, Undo2, ZoomIn, ZoomOut,
} from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiTime } from '@/lib/format'
import type { SaveStatus } from './useAutosave'

export function saveStatusText(status: SaveStatus, savedAt: string | null, unassignKind: 'tables' | 'chairs' = 'tables'): string {
  switch (status) {
    case 'saved': return savedAt && formatThaiTime(savedAt) !== '-' ? `บันทึกแล้ว ${formatThaiTime(savedAt)}` : 'บันทึกแล้ว'
    case 'dirty': return 'ยังไม่ได้บันทึก'
    case 'saving': return 'กำลังบันทึก…'
    case 'error':
    case 'unsure': return 'บันทึกไม่สำเร็จ — แตะเพื่อลองใหม่'
    case 'conflict': return 'ผังถูกแก้จากเครื่องอื่น — แตะเพื่อเลือก'
    case 'unassign': return unassignKind === 'chairs' ? 'รอยืนยันล้างที่นั่งที่แขกเลือกไว้ — แตะ' : 'รอยืนยันลบโต๊ะที่มีแขก — แตะ'
    case 'invalid': return 'ผังมีจุดที่ต้องแก้ — ยังไม่ได้บันทึก'
  }
}

function Toggle({ on, onClick, label, children }: { on: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button type="button" className={clsx('btn-icon', on && '!border-brand-500 !bg-brand-100 !text-brand-700')} aria-pressed={on} aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  )
}

export default function Toolbar(p: {
  status: SaveStatus
  savedAt: string | null
  /** fix-14: status 'unassign' เพราะลบโต๊ะที่มีแขก หรือเพราะเก้าอี้ที่แขกเลือกไว้หายไป */
  unassignKind?: 'tables' | 'chairs'
  onStatusClick: () => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onFit: () => void
  snapOn: boolean
  onSnap: () => void
  showNames: boolean
  onNames: () => void
  boxMode: boolean
  onBox: () => void
  freeRotate: boolean
  onFreeRotate: () => void
  listView: boolean
  onList: () => void
  onAdd: () => void
  /** แผงเพิ่มวัตถุ (แบบลอย) เปิดอยู่ */
  addOpen: boolean
  /** id ของแผงเพิ่มวัตถุ (aria-controls) */
  addControls: string
  addRef: Ref<HTMLButtonElement>
  /** แผงปักไว้ข้างผังแล้ว → จอกว้างไม่ต้องมีปุ่มนี้ */
  addDocked: boolean
  fullscreen: boolean
  onFullscreen: () => void
  /** ปุ่มเพิ่มต่อท้าย (ปุ่ม "ดู 3 มิติ") */
  extra?: React.ReactNode
}) {
  const s = p.status
  const bad = s === 'error' || s === 'unsure' || s === 'conflict' || s === 'unassign' || s === 'invalid'
  const clickable = s === 'error' || s === 'unsure' || s === 'conflict' || s === 'unassign'
  const text = saveStatusText(s, p.savedAt, p.unassignKind)
  const icon = s === 'saving' ? <Loader2 {...ICON_SM} className="animate-spin" />
    : s === 'saved' ? <Check {...ICON_SM} />
    : bad ? (s === 'error' || s === 'unsure' ? <CloudOff {...ICON_SM} /> : <AlertTriangle {...ICON_SM} />)
    : <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-amber-500" />

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="เครื่องมือแก้ผัง">
      <button
        ref={p.addRef}
        type="button"
        className={clsx('btn-primary', p.addDocked && 'lg:hidden')}
        aria-expanded={p.addOpen}
        aria-controls={p.addOpen ? p.addControls : undefined}
        aria-haspopup="dialog"
        onClick={p.onAdd}
      >
        <Plus {...ICON_SM} />เพิ่มวัตถุ
      </button>
      <button type="button" className="btn-icon" aria-label="ย้อนกลับ" title="ย้อนกลับ (Ctrl+Z)" disabled={!p.canUndo} onClick={p.onUndo}><Undo2 {...ICON_SM} /></button>
      <button type="button" className="btn-icon" aria-label="ทำซ้ำ" title="ทำซ้ำ (Ctrl+Shift+Z)" disabled={!p.canRedo} onClick={p.onRedo}><Redo2 {...ICON_SM} /></button>
      <span className="mx-0.5 hidden h-6 w-px bg-gray-200 sm:block" aria-hidden="true" />
      <button type="button" className="btn-icon" aria-label="ซูมออก" title="ซูมออก" onClick={p.onZoomOut}><ZoomOut {...ICON_SM} /></button>
      <button type="button" className="btn-icon" aria-label="ซูมเข้า" title="ซูมเข้า" onClick={p.onZoomIn}><ZoomIn {...ICON_SM} /></button>
      <button type="button" className="btn-icon" aria-label="ดูทั้งผัง" title="ดูทั้งผัง" onClick={p.onFit}><Maximize {...ICON_SM} /></button>
      <span className="mx-0.5 hidden h-6 w-px bg-gray-200 sm:block" aria-hidden="true" />
      <Toggle on={p.snapOn} onClick={p.onSnap} label="ดูดเข้ากริด"><Magnet {...ICON_SM} /></Toggle>
      <Toggle on={p.showNames} onClick={p.onNames} label="แสดงชื่อโซน/วัตถุบนผัง"><Type {...ICON_SM} /></Toggle>
      <Toggle on={p.boxMode} onClick={p.onBox} label="เลือกหลายชิ้น (ลากกรอบ)"><BoxSelect {...ICON_SM} /></Toggle>
      <Toggle on={p.freeRotate} onClick={p.onFreeRotate} label="หมุนอิสระ (ไม่ล็อกทีละ 15°)"><RotateCw {...ICON_SM} /></Toggle>
      <Toggle on={p.listView} onClick={p.onList} label="มุมมองรายการโต๊ะ">{p.listView ? <Grid3x3 {...ICON_SM} /> : <List {...ICON_SM} />}</Toggle>
      {p.extra}
      <button
        type="button"
        className={clsx('btn-secondary', p.fullscreen && '!border-brand-500 !bg-brand-100 !text-brand-700')}
        aria-pressed={p.fullscreen}
        title={p.fullscreen ? 'ออกจากเต็มจอ (Esc)' : 'ผังเต็มหน้าจอ — ซ่อนเมนูของแอป'}
        onClick={p.onFullscreen}
      >
        {p.fullscreen ? <Minimize2 {...ICON_SM} /> : <Maximize2 {...ICON_SM} />}
        {p.fullscreen ? 'ออกจากเต็มจอ' : 'เต็มจอ'}
      </button>
      <button
        type="button"
        onClick={p.onStatusClick}
        disabled={!clickable}
        aria-live="polite"
        className={clsx(
          'ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium disabled:cursor-default',
          bad ? 'bg-red-50 text-red-700' : s === 'saved' ? 'text-green-700' : 'text-gray-700',
        )}
      >
        {icon}
        <span className="break-words text-left">{text}</span>
      </button>
    </div>
  )
}
