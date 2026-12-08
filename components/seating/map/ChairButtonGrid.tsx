'use client'
// ===== ร้านผังงานแต่ง: ปุ่มเลขที่นั่งแยกตามฝั่ง (44px — แตะง่ายกว่ารูปโต๊ะบนมือถือ/iPad) (fix-14) =====
// ใช้ที่: หน้าต่างเลือกที่นั่ง (ChairPickerDialog) · แผงเลขที่นั่งในตัวแก้ผัง (SeatNumbersPanel)
// ลำดับปุ่ม = ตำแหน่งจริงรอบโต๊ะ ; หัวข้อ "ฝั่ง A/ฝั่ง B" ตรงกับป้าย A/B ข้างรูปโต๊ะ (หลังร้านเท่านั้น)
// โต๊ะเหลี่ยมนั่งรอบโต๊ะ: กลุ่ม = ด้านที่เก้าอี้วางจริง (slot.side — 08/12/2569 โต๊ะยาวแบ่งเก้าอี้ตามความยาวด้าน ; รหัส b1 อาจอยู่ "ด้านบน")
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import type { LayoutItem } from '@/lib/seating'
import { chairSlots, seatLabel, type ChairSide } from '@/lib/seatingChairs'

const SIDE_TITLE_RECT: Partial<Record<ChairSide, string>> = { a: 'ฝั่ง A', b: 'ฝั่ง B' }
const SIDE_TITLE_SQUARE: Partial<Record<ChairSide, string>> = { a: 'ด้านบน', b: 'ด้านขวา', c: 'ด้านล่าง', d: 'ด้านซ้าย' }

export type ChairButtonTone = 'active' | 'taken' | 'free' | 'start' | 'dup'
export interface ChairButtonState {
  tone: ChairButtonTone
  pressed?: boolean
  /** บรรทัดที่สองเล็กๆ (เช่น ชื่อเจ้าของเก้าอี้) */
  sub?: string
  ariaLabel: string
}

/** กลุ่มเก้าอี้ตามฝั่ง (ลำดับตามตำแหน่งจริง) */
export function chairSides(item: LayoutItem): { side: ChairSide; title: string; keys: string[] }[] {
  const slots = chairSlots(item)
  const sides: { side: ChairSide; title: string; keys: string[] }[] = []
  for (const s of slots) {
    let g = sides.find(x => x.side === s.side)
    if (!g) {
      const title = s.side === 'r' ? 'รอบโต๊ะ'
        : item.shape === 'square' && slots.length >= 4 ? SIDE_TITLE_SQUARE[s.side] ?? '' : SIDE_TITLE_RECT[s.side] ?? ''
      g = { side: s.side, title, keys: [] }
      sides.push(g)
    }
    g.keys.push(s.key)
  }
  return sides
}

export default function ChairButtonGrid({
  item, stateOf, onTap, disabled = false,
}: {
  item: LayoutItem
  stateOf: (key: string, label: string) => ChairButtonState
  onTap: (key: string) => void
  disabled?: boolean
}) {
  return (
    <div className="space-y-3">
      {chairSides(item).map(g => (
        <fieldset key={g.side}>
          {g.title && <legend className="field-label">{g.title}</legend>}
          <div className="flex flex-wrap gap-1.5">
            {g.keys.map(k => {
              const label = seatLabel(item, k) ?? k
              const st = stateOf(k, label)
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={st.pressed}
                  aria-label={st.ariaLabel}
                  disabled={disabled}
                  onClick={() => onTap(k)}
                  className={clsx(
                    'flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-lg border px-1.5 text-sm font-semibold leading-tight',
                    st.tone === 'active' ? 'border-brand-700 bg-brand-600 text-white'
                      : st.tone === 'taken' ? 'border-gray-300 bg-gray-100 text-gray-800'
                      : st.tone === 'start' ? 'border-2 border-brand-700 bg-brand-50 text-brand-800'
                      : st.tone === 'dup' ? 'border-2 border-red-700 bg-red-50 text-red-800'
                      : 'border-gray-300 bg-white text-gray-900',
                  )}
                >
                  <span>{label}</span>
                  {st.sub && <span className={clsx('max-w-[6rem] truncate text-[11px] leading-4 font-normal', st.tone === 'active' ? 'text-white' : 'text-gray-600')}>{st.sub}</span>}
                </button>
              )
            })}
          </div>
        </fieldset>
      ))}
    </div>
  )
}

/** ความกว้างจริงของกล่อง (px) — ให้รูปโต๊ะคำนวณขนาดเลขบนเก้าอี้จากขนาดที่วาดจริง (callback ref: กล่องที่โผล่ทีหลังก็วัดได้) */
export function useBoxWidth<T extends HTMLElement>(fallback: number): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null)
  const [w, setW] = useState(fallback)
  useEffect(() => {
    if (!el) return
    const read = () => {
      const cs = getComputedStyle(el)
      const inner = el.clientWidth - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0')
      if (inner > 0) setW(Math.round(inner))
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [setEl, w]
}
