'use client'
// ===== ตัวแก้ผัง: แผงเพิ่มวัตถุ (หมวดตาม PALETTE_SECTIONS) =====
// แตะ = เพิ่มกลางมุมมองตอนนี้ (ดูดเข้ากริด เลื่อนหาที่ว่าง) · คอมพิวเตอร์: ลากจากแผงไปวางบนผังได้
// 08/12/2569 บอส: "ให้แถบทางซ้ายถูกย่อเก็บไว้เป็นไอคอนเพิ่มวัตถุ แล้วสามารถกดพิมค้นหาได้ ... อยากได้การจัดผังให้เกือบเต็มจอ"
//   - ค่าเริ่มต้น = ย่อเก็บเป็นปุ่ม "เพิ่มวัตถุ" ในแถบเครื่องมือ → กดแล้วแผงลอยทับมุมซ้ายของผัง (PalettePopover)
//     ค้นหาได้ทันที (searchPalette: ชื่อไทย/อังกฤษ/หมวด/คำพ้อง) · ฟอร์มโต๊ะอยู่บนสุด · เพิ่มแล้วปิดเอง · Esc / แตะนอกแผง = ปิด
//     ระหว่างลากของจากแผง แผงจางและไม่รับการแตะ (วางบนผังตรงที่แผงบังได้)
//   - จอกว้าง (≥ lg) กด "ปักไว้ข้างผัง" = แผงอยู่ซ้ายผังตลอด (PaletteDock) จำไว้ในเครื่อง ; "ย่อเก็บ" = กลับเป็นปุ่ม
// หมวดโต๊ะ (08/12/2569 บอส: "หัวข้อโต๊ะ ต้องการให้เลือกแค่รูปแบบโต๊ะและใส่จำนวนที่นั่งได้ ส่วนกว้างยาวเดี๋ยวมากำหนดเอง ...")
//   = ฟอร์มเล็ก: รูปแบบโต๊ะ (กลม/เหลี่ยม) · จำนวนที่นั่ง · การนั่ง (สองฝั่งตรงข้าม/รอบโต๊ะ) · ปุ่ม "เพิ่มโต๊ะ" (แตะ/ลากวางได้เหมือนเดิม)
//   แทนปุ่มโต๊ะสำเร็จรูป 11 แบบเดิม ; ขนาดเริ่มต้นตามจำนวนที่นั่ง (defaultTableSize) ; ประเภทโต๊ะ/เตาหมูกระทะ ตั้งในแผงรายละเอียด
import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import clsx from 'clsx'
import { Minus, PanelLeftClose, Pin, Plus, Search, X } from 'lucide-react'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import {
  defaultTableSize, ITEM_CATALOG, searchPalette, TABLE_SEATS_DEFAULT, TABLE_SEATS_MAX, tableKind, tableShapeOf,
  type PaletteEntry, type TableForm, type TableSeating,
} from '@/lib/seatingItems'
import { PALETTE_DRAG_TYPE } from './EditorCanvas'
import TableFormControls from './TableFormControls'

export function GlyphIcon({ glyph, size = 24, className }: { glyph: string; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={className}>
      <path d={glyph} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function entryKind(e: PaletteEntry): string {
  return e.preset ?? e.type
}

function m2(n: number): string {
  return String(Math.round(n * 100) / 100)
}

type DragFn = (dragging: boolean) => void

/** เริ่มลากของจากแผง — บอกแผงให้จาง "หลัง" เบราว์เซอร์เริ่มลากแล้ว (เปลี่ยนหน้าตาใน dragstart ทันทีบางเบราว์เซอร์ยกเลิกการลาก) */
function startDrag(ev: React.DragEvent, kind: string, onDrag?: DragFn) {
  ev.dataTransfer.setData(PALETTE_DRAG_TYPE, kind)
  ev.dataTransfer.effectAllowed = 'copy'
  if (onDrag) window.setTimeout(() => onDrag(true), 0)
}

/** ฟอร์มเพิ่มโต๊ะ (08/12/2569) — จำค่าที่เลือกไว้ระหว่างเพิ่มหลายโต๊ะ */
function TableAddForm({ onAdd, onDrag }: { onAdd: (kind: string) => void; onDrag?: DragFn }) {
  const id = useId()
  const [form, setForm] = useState<TableForm>('round')
  const [seating, setSeating] = useState<TableSeating>('facing')
  const [seatsText, setSeatsText] = useState(String(TABLE_SEATS_DEFAULT))
  const n = Number(seatsText.trim())
  const ok = seatsText.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= TABLE_SEATS_MAX
  const shape = tableShapeOf(form, seating)
  const kind = ok ? tableKind(shape, n) : null
  const size = ok ? defaultTableSize(shape, n) : null
  const step = (d: number) => setSeatsText(String(Math.min(TABLE_SEATS_MAX, Math.max(1, (ok ? n : TABLE_SEATS_DEFAULT) + d))))

  return (
    <div className="space-y-3 rounded-lg border border-gray-200 bg-white p-2.5">
      <TableFormControls form={form} seating={seating} onForm={setForm} onSeating={setSeating} />
      <div>
        <label htmlFor={`${id}-seats`} className="field-label">จำนวนที่นั่ง</label>
        <div className="flex items-center gap-1.5">
          <button type="button" className="btn-icon" aria-label="ลดที่นั่ง 1 ที่" disabled={ok && n <= 1} onClick={() => step(-1)}>
            <Minus {...ICON_SM} />
          </button>
          <input
            id={`${id}-seats`}
            className="input min-w-0 flex-1 text-center"
            type="number"
            inputMode="numeric"
            min={1}
            max={TABLE_SEATS_MAX}
            step={1}
            value={seatsText}
            onChange={e => setSeatsText(e.target.value)}
            aria-invalid={ok ? undefined : true}
            aria-describedby={`${id}-hint`}
          />
          <button type="button" className="btn-icon" aria-label="เพิ่มที่นั่ง 1 ที่" disabled={ok && n >= TABLE_SEATS_MAX} onClick={() => step(1)}>
            <Plus {...ICON_SM} />
          </button>
        </div>
        <p id={`${id}-hint`} className={clsx('field-hint', !ok && '!text-red-700')}>
          {size ? `ขนาดเริ่มต้น ${m2(size.w)} × ${m2(size.h)} ม. — แก้กว้าง/ยาวได้ในแผงรายละเอียด` : `ใส่จำนวนที่นั่ง 1–${TABLE_SEATS_MAX}`}
        </p>
      </div>
      <button
        type="button"
        className="btn-primary w-full"
        disabled={!kind}
        draggable={!!kind}
        onDragStart={ev => { if (kind) startDrag(ev, kind, onDrag) }}
        onDragEnd={() => onDrag?.(false)}
        onClick={() => kind && onAdd(kind)}
      >
        <Plus {...ICON_SM} />เพิ่มโต๊ะ
      </button>
    </div>
  )
}

/**
 * รายการของ + ช่องค้นหา — ช่องค้นหาอยู่บนตลอด รายการเลื่อนในกรอบ (ผู้เรียกกำหนดความสูงกรอบ)
 * cols 2 = แผงลอย ; 1 = แผงปักข้างผัง
 */
export default function Palette({ onAdd, cols = 2, autoFocus = false, onDrag }: {
  onAdd: (kind: string) => void
  cols?: 1 | 2
  /** โฟกัสช่องค้นหาตอนเปิด (เฉพาะเมาส์ — แท็บเล็ตไม่เด้งแป้นพิมพ์บังผัง) */
  autoFocus?: boolean
  onDrag?: DragFn
}) {
  const [q, setQ] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const sections = searchPalette(q)
  const found = sections.reduce((s, x) => s + (x.category === 'tables' ? 1 : x.entries.length), 0)

  useEffect(() => {
    if (!autoFocus) return
    if (typeof window.matchMedia === 'function' && !window.matchMedia('(pointer: fine)').matches) return
    searchRef.current?.focus()
  }, [autoFocus])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <label className="relative block shrink-0">
        <span className="sr-only">ค้นหาวัตถุ</span>
        <Search {...ICON_XS} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input
          ref={searchRef}
          className="input pl-9"
          type="search"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="ค้นหา เช่น ห้องน้ำ รั้ว โต๊ะ"
          enterKeyHint="search"
          autoComplete="off"
        />
      </label>
      <p className="sr-only" aria-live="polite">{q.trim() ? (found ? `พบ ${found} รายการ` : 'ไม่พบวัตถุที่ค้นหา') : ''}</p>
      <div className="relative -mr-1 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1" data-palette-list>
        {sections.length === 0 && (
          <p className="text-sm text-gray-600">{`ไม่พบ “${q.trim()}” — ลองคำอื่น เช่น ห้องน้ำ รั้ว เต็นท์ ซุ้ม`}</p>
        )}
        {sections.map(s => (
          <section key={s.category} aria-label={s.title}>
            <h3 className="mb-1.5 text-xs font-semibold text-gray-600">{s.title}</h3>
            {s.category === 'tables' ? (
              <TableAddForm onAdd={onAdd} onDrag={onDrag} />
            ) : (
              <ul className={clsx('grid gap-1.5', cols === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
                {s.entries.map(e => (
                  <li key={e.key}>
                    <button
                      type="button"
                      draggable
                      onDragStart={ev => startDrag(ev, entryKind(e), onDrag)}
                      onDragEnd={() => onDrag?.(false)}
                      onClick={() => onAdd(entryKind(e))}
                      className="flex min-h-[44px] w-full items-center gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-left text-sm text-gray-800 hover:border-gray-300 hover:bg-gray-50 active:bg-gray-100"
                      aria-label={`เพิ่ม ${e.label}`}
                    >
                      <GlyphIcon glyph={ITEM_CATALOG[e.type].glyph} size={22} className="shrink-0 text-brand-600" />
                      <span className="min-w-0 break-words leading-snug">{e.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}

/**
 * แผงเพิ่มวัตถุแบบลอยทับมุมซ้ายของผัง (ผู้เรียกวางไว้ในกรอบผังที่เป็น relative)
 * ปิดเมื่อ: เพิ่มของแล้ว (ผู้เรียกปิด) · Esc · แตะนอกแผง (ยกเว้นปุ่มเปิดในแถบเครื่องมือ — ปุ่มนั้นสลับเอง)
 */
export function PalettePopover({ id, anchorRef, onAdd, onClose, onDock }: {
  id: string
  anchorRef: RefObject<HTMLElement>
  onAdd: (kind: string) => void
  onClose: () => void
  /** ปักไว้ข้างผัง (จอกว้าง) */
  onDock: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null
      if (!t || ref.current?.contains(t) || anchorRef.current?.contains(t)) return
      closeRef.current()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [anchorRef])

  return (
    <div
      ref={ref}
      id={id}
      role="dialog"
      aria-label="เพิ่มวัตถุ"
      data-palette="popover"
      onKeyDown={e => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        onClose()
        anchorRef.current?.focus()
      }}
      className={clsx(
        'absolute bottom-2 left-2 top-2 z-20 flex w-[min(24rem,calc(100%-1rem))] flex-col gap-2 rounded-xl border border-gray-200 bg-white p-3 transition-opacity',
        dragging && 'pointer-events-none opacity-40',
      )}
    >
      <div className="flex shrink-0 items-center gap-1">
        <h2 className="min-w-0 flex-1 text-sm font-semibold text-gray-900">เพิ่มวัตถุ</h2>
        <button type="button" className="btn-ghost hidden min-h-[40px] px-2 text-sm lg:inline-flex" onClick={onDock} title="แผงอยู่ซ้ายผังตลอด (จำไว้ในเครื่องนี้)">
          <Pin {...ICON_XS} />ปักไว้ข้างผัง
        </button>
        <button type="button" className="btn-icon" aria-label="ปิดแผงเพิ่มวัตถุ" onClick={() => { onClose(); anchorRef.current?.focus() }}>
          <X {...ICON_SM} />
        </button>
      </div>
      <Palette onAdd={onAdd} cols={2} autoFocus onDrag={setDragging} />
    </div>
  )
}

/** แผงเพิ่มวัตถุแบบปักไว้ซ้ายผัง (จอกว้าง ≥ lg) — ไม่ปิดเองหลังเพิ่ม */
export function PaletteDock({ onAdd, onCollapse, className }: { onAdd: (kind: string) => void; onCollapse: () => void; className?: string }) {
  return (
    <aside className={clsx('card flex-col gap-2 p-3', className)} aria-label="เพิ่มวัตถุ" data-palette="dock">
      <div className="flex shrink-0 items-center gap-1">
        <h2 className="min-w-0 flex-1 text-sm font-semibold text-gray-900">เพิ่มวัตถุ</h2>
        <button type="button" className="btn-ghost min-h-[40px] px-2 text-sm" onClick={onCollapse} title="ย่อเก็บเป็นปุ่ม เพิ่มวัตถุ — ผังกว้างขึ้น">
          <PanelLeftClose {...ICON_XS} />ย่อเก็บ
        </button>
      </div>
      <Palette onAdd={onAdd} cols={1} />
    </aside>
  )
}
