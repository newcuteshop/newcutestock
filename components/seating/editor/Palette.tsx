'use client'
// ===== ตัวแก้ผัง: แผงเลือกของ (หมวดตาม PALETTE_SECTIONS) =====
// แตะ = เพิ่มกลางมุมมองตอนนี้ (ดูดเข้ากริด เลื่อนหาที่ว่าง) · คอมพิวเตอร์: ลากจากแผงไปวางบนผังได้
// จอใหญ่ = แถบซ้ายของตัวแก้ ; แท็บเล็ต/มือถือ = อยู่ในชีตล่าง (เปิดจากปุ่ม "เพิ่ม")
import { useState } from 'react'
import clsx from 'clsx'
import { Search } from 'lucide-react'
import { ICON_XS } from '@/components/theme/icons'
import { ITEM_CATALOG, PALETTE_SECTIONS, type PaletteEntry } from '@/lib/seatingItems'
import { PALETTE_DRAG_TYPE } from './EditorCanvas'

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

export default function Palette({ onAdd, compact = false }: { onAdd: (kind: string) => void; compact?: boolean }) {
  const [q, setQ] = useState('')
  const key = q.trim().toLowerCase()
  const sections = PALETTE_SECTIONS.map(s => ({
    ...s,
    entries: key ? s.entries.filter(e => e.label.toLowerCase().includes(key) || ITEM_CATALOG[e.type].en.toLowerCase().includes(key)) : s.entries,
  })).filter(s => s.entries.length > 0)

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
        </section>
      ))}
    </div>
  )
}
