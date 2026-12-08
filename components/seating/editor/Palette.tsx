'use client'
// ===== ตัวแก้ผัง: แผงเลือกของ (หมวดตาม PALETTE_SECTIONS) =====
// แตะ = เพิ่มกลางมุมมองตอนนี้ (ดูดเข้ากริด เลื่อนหาที่ว่าง) · คอมพิวเตอร์: ลากจากแผงไปวางบนผังได้
// จอใหญ่ = แถบซ้ายของตัวแก้ ; แท็บเล็ต/มือถือ = อยู่ในชีตล่าง (เปิดจากปุ่ม "เพิ่ม")
// หมวดโต๊ะ (08/12/2569 บอส: "หัวข้อโต๊ะ ต้องการให้เลือกแค่รูปแบบโต๊ะและใส่จำนวนที่นั่งได้ ส่วนกว้างยาวเดี๋ยวมากำหนดเอง ...")
//   = ฟอร์มเล็ก: รูปแบบโต๊ะ (กลม/เหลี่ยม) · จำนวนที่นั่ง · การนั่ง (สองฝั่งตรงข้าม/รอบโต๊ะ) · ปุ่ม "เพิ่มโต๊ะ" (แตะ/ลากวางได้เหมือนเดิม)
//   แทนปุ่มโต๊ะสำเร็จรูป 11 แบบเดิม ; ขนาดเริ่มต้นตามจำนวนที่นั่ง (defaultTableSize) ; ประเภทโต๊ะ/เตาหมูกระทะ ตั้งในแผงรายละเอียด
import { useId, useState } from 'react'
import clsx from 'clsx'
import { Minus, Plus, Search } from 'lucide-react'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import {
  defaultTableSize, ITEM_CATALOG, PALETTE_SECTIONS, TABLE_SEATS_DEFAULT, TABLE_SEATS_MAX, tableKind, tableShapeOf,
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

/** คำค้นที่ทำให้ฟอร์มโต๊ะยังแสดง */
const TABLE_WORDS = 'โต๊ะ table กลม เหลี่ยม ยาว round rect square ที่นั่ง seat'

function m2(n: number): string {
  return String(Math.round(n * 100) / 100)
}

/** ฟอร์มเพิ่มโต๊ะ (08/12/2569) — จำค่าที่เลือกไว้ระหว่างเพิ่มหลายโต๊ะ */
function TableAddForm({ onAdd }: { onAdd: (kind: string) => void }) {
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
        onDragStart={ev => {
          if (!kind) return
          ev.dataTransfer.setData(PALETTE_DRAG_TYPE, kind)
          ev.dataTransfer.effectAllowed = 'copy'
        }}
        onClick={() => kind && onAdd(kind)}
      >
        <Plus {...ICON_SM} />เพิ่มโต๊ะ
      </button>
    </div>
  )
}

export default function Palette({ onAdd, compact = false }: { onAdd: (kind: string) => void; compact?: boolean }) {
  const [q, setQ] = useState('')
  const key = q.trim().toLowerCase()
  const showTables = !key || TABLE_WORDS.includes(key) || key.includes('โต๊ะ') || key.includes('table')
  const sections = PALETTE_SECTIONS.map(s => ({
    ...s,
    entries: key ? s.entries.filter(e => e.label.toLowerCase().includes(key) || ITEM_CATALOG[e.type].en.toLowerCase().includes(key)) : s.entries,
  })).filter(s => (s.category === 'tables' ? showTables : s.entries.length > 0))

  return (
    <div className="space-y-3">
      <label className="relative block">
        <span className="sr-only">ค้นหาของในผัง</span>
        <Search {...ICON_XS} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input className="input pl-9" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="ค้นหา เช่น ห้องน้ำ เวที" />
      </label>
      {sections.length === 0 && <p className="text-sm text-gray-600">ไม่พบของที่ค้นหา</p>}
      {sections.map(s => (
        <section key={s.category} aria-label={s.title}>
          <h3 className="mb-1.5 text-xs font-semibold text-gray-600">{s.title}</h3>
          {s.category === 'tables' ? (
            <div className={clsx(compact && 'max-w-md')}>
              <TableAddForm onAdd={onAdd} />
            </div>
          ) : (
            <ul className={clsx('grid gap-1.5', compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1')}>
              {s.entries.map(e => (
                <li key={e.key}>
                  <button
                    type="button"
                    draggable
                    onDragStart={ev => {
                      ev.dataTransfer.setData(PALETTE_DRAG_TYPE, entryKind(e))
                      ev.dataTransfer.effectAllowed = 'copy'
                    }}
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
  )
}
