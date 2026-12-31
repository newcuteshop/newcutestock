'use client'
// ช่องเซ็นชื่อด้วยนิ้ว/ปากกา/เมาส์ — เก็บเป็นเส้น SVG (path) ในกรอบ 600×200 : เล็ก คมชัดทุกขนาด พิมพ์ได้
import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { Eraser } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'

const W = 600
const H = 200

/** เส้นที่เก็บเป็นจุดต่อจุด → วาดเป็นเส้นโค้งผ่านกึ่งกลางของแต่ละช่วง ไม่ให้เห็นเป็นเหลี่ยม (ข้อมูลที่เก็บไม่เปลี่ยน) */
export function smooth(path: string): string {
  const strokes = path.split('M').slice(1).map(s => s.split('L').map(p => p.trim().split(/\s+/).map(Number)))
  if (!strokes.every(s => s.every(p => p.length === 2 && p.every(Number.isFinite)))) return path
  const mid = (a: number[], b: number[]) => `${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}`
  return strokes.map(s => {
    if (s.length < 3) return `M${s.map(p => p.join(' ')).join('L')}`
    const last = s[s.length - 1]
    return `M${s[0].join(' ')}L${mid(s[0], s[1])}${s.slice(1, -1).map((p, i) => `Q${p.join(' ')} ${mid(p, s[i + 2])}`).join('')}L${last.join(' ')}`
  }).join('')
}

/** แสดงลายเซ็น (รับเฉพาะ path ที่ช่องเซ็นสร้าง) */
export function SignatureView({ path, className }: { path?: string | null; className?: string }) {
  if (!path || !/^[ML0-9 .-]+$/.test(path)) return null
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label="ลายเซ็น">
      <path d={smooth(path)} fill="none" stroke="#12263A" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function SignaturePad({ label, value, onChange, disabled }: { label: string; value: string; onChange(path: string): void; disabled?: boolean }) {
  const box = useRef<SVGSVGElement>(null)
  const live = useRef<{ id: number; d: string; x: number; y: number } | null>(null)
  const valueRef = useRef(value)
  valueRef.current = value
  const [drawing, setDrawing] = useState('')

  // iPhone: เลื่อนหน้าขณะเซ็น (touch-action ไม่พอใน Safari รุ่นเก่า)
  useEffect(() => {
    const el = box.current
    const stop = (e: TouchEvent) => { if (live.current) e.preventDefault() }
    el?.addEventListener('touchmove', stop, { passive: false })
    return () => el?.removeEventListener('touchmove', stop)
  }, [])

  function point(e: React.PointerEvent): [number, number] {
    const r = box.current!.getBoundingClientRect()
    const k = (v: number, max: number) => Math.round(Math.min(max, Math.max(0, v)))
    return [k(((e.clientX - r.left) / r.width) * W, W), k(((e.clientY - r.top) / r.height) * H, H)]
  }
  function end(e: React.PointerEvent) {
    const l = live.current
    if (!l || l.id !== e.pointerId) return
    live.current = null
    setDrawing('')
    onChange(`${valueRef.current}${valueRef.current ? ' ' : ''}${l.d}`)
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-gray-700">{label}</span>
        <button type="button" className={clsx('btn-ghost px-3', !value && 'invisible')} disabled={disabled || !value} onClick={() => onChange('')}><Eraser {...ICON_SM} />เซ็นใหม่</button>
      </div>
      <svg
        ref={box}
        viewBox={`0 0 ${W} ${H}`}
        className={clsx('block w-full rounded-2xl border-2 bg-white', value ? 'border-brand-500' : 'border-dashed border-gray-300', disabled && 'opacity-60')}
        style={{ touchAction: 'none', aspectRatio: `${W} / ${H}` }}
        role="img"
        aria-label={`${label} ${value ? 'เซ็นแล้ว' : 'ยังไม่ได้เซ็น'}`}
        onPointerDown={e => {
          if (disabled || live.current || (e.pointerType === 'mouse' && e.button !== 0)) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const [x, y] = point(e)
          live.current = { id: e.pointerId, d: `M${x} ${y}L${x} ${y}`, x, y }
          setDrawing(live.current.d)
        }}
        onPointerMove={e => {
          const l = live.current
          if (!l || l.id !== e.pointerId) return
          const [x, y] = point(e)
          if (Math.abs(x - l.x) + Math.abs(y - l.y) < 4) return
          l.d += `L${x} ${y}`
          l.x = x
          l.y = y
          setDrawing(l.d)
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <line x1={40} x2={W - 40} y1={160} y2={160} stroke="#C9D6D6" strokeWidth={2} strokeDasharray="6 8" />
        {!value && !drawing && <text x={W / 2} y={110} textAnchor="middle" fontSize={26} fill="#6B7C80">เซ็นชื่อในกรอบนี้</text>}
        <path d={smooth(`${value} ${drawing}`)} fill="none" stroke="#12263A" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}
