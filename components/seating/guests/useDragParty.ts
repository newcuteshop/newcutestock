'use client'
// ===== ร้านผังงานแต่ง: ลากชื่อแขกไปวางที่โต๊ะ (เขียนเอง ไม่ใช้ไลบรารี) =====
// - เมาส์/ปากกา: กดแล้วลากเกิน 5px = เริ่มลาก
// - นิ้ว: กดค้าง 250ms ก่อน (ขยับนิ้วก่อนครบเวลา = เลื่อนหน้าตามปกติ) แล้วจึงลาก — ระหว่างลากกันหน้าเลื่อน
// - จุดวาง = document.elementFromPoint → [data-table-id] (การ์ดโต๊ะ / โต๊ะบนผัง) หรือ [data-drop-unassign] (รายชื่อ = เอาออกจากโต๊ะ)
// - ลากแล้วปล่อย → กันคลิกที่ตามมา (ไม่สลับการเลือกโดยไม่ตั้งใจ)
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'

export type DropTarget = { kind: 'table'; tableId: string } | { kind: 'unassign' }

export interface DragState { ids: string[]; label: string; x: number; y: number }

interface Pending {
  id: string
  pointerId: number
  touch: boolean
  x0: number
  y0: number
  armed: boolean
  dragging: boolean
  timer: number | null
}

function targetAt(x: number, y: number): DropTarget | null {
  const el = document.elementFromPoint(x, y)
  const hit = el?.closest?.('[data-table-id],[data-drop-unassign]')
  if (!hit) return null
  const tid = hit.getAttribute('data-table-id')
  if (tid) return { kind: 'table', tableId: tid }
  return { kind: 'unassign' }
}

export function targetKey(t: DropTarget | null): string | null {
  if (!t) return null
  return t.kind === 'table' ? t.tableId : 'unassign'
}

export function useDragParty(opts: {
  /** รหัสแขกที่ลากไปด้วยเมื่อเริ่มลากที่ id (เช่น ทั้งชุดที่เลือกอยู่) */
  idsFor: (id: string) => string[]
  labelFor: (ids: string[]) => string
  onDrop: (ids: string[], target: DropTarget) => void
  disabled?: boolean
}) {
  const optsRef = useRef(opts)
  optsRef.current = opts
  const pend = useRef<Pending | null>(null)
  const justDragged = useRef(false)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [over, setOver] = useState<string | null>(null)

  const cleanup = useCallback(() => {
    const p = pend.current
    if (p?.timer) window.clearTimeout(p.timer)
    pend.current = null
    setDrag(null)
    setOver(null)
  }, [])

  useEffect(() => {
    function startDrag(p: Pending, x: number, y: number) {
      p.dragging = true
      const ids = optsRef.current.idsFor(p.id)
      setDrag({ ids, label: optsRef.current.labelFor(ids), x, y })
    }
    function onMove(e: PointerEvent) {
      const p = pend.current
      if (!p || e.pointerId !== p.pointerId) return
      const dist = Math.hypot(e.clientX - p.x0, e.clientY - p.y0)
      if (!p.dragging) {
        if (p.touch) {
          if (!p.armed) {
            // ขยับก่อนครบเวลากดค้าง = ผู้ใช้กำลังเลื่อนหน้า
            if (dist > 8) cleanup()
            return
          }
          startDrag(p, e.clientX, e.clientY)
        } else {
          if (dist < 5) return
          startDrag(p, e.clientX, e.clientY)
        }
      }
      setDrag(d => (d ? { ...d, x: e.clientX, y: e.clientY } : d))
      setOver(targetKey(targetAt(e.clientX, e.clientY)))
    }
    function onUp(e: PointerEvent) {
      const p = pend.current
      if (!p || e.pointerId !== p.pointerId) return
      if (p.dragging) {
        const t = targetAt(e.clientX, e.clientY)
        const ids = optsRef.current.idsFor(p.id)
        justDragged.current = true
        window.setTimeout(() => { justDragged.current = false }, 60)
        if (t) optsRef.current.onDrop(ids, t)
      }
      cleanup()
    }
    function onCancel(e: PointerEvent) {
      const p = pend.current
      if (!p || e.pointerId !== p.pointerId) return
      cleanup()
    }
    // นิ้วกำลังลาก → กันหน้าเลื่อน (ต้องเป็นตัวฟังแบบ passive:false)
    function onTouchMove(e: TouchEvent) {
      const p = pend.current
      if (p && p.touch && (p.armed || p.dragging) && e.cancelable) e.preventDefault()
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && pend.current) cleanup()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('keydown', onKey)
    }
  }, [cleanup])

  /** props สำหรับชิปชื่อแขกที่ลากได้ */
  const bind = useCallback((id: string) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (optsRef.current.disabled || e.button !== 0 || pend.current) return
      const touch = e.pointerType === 'touch'
      const p: Pending = { id, pointerId: e.pointerId, touch, x0: e.clientX, y0: e.clientY, armed: !touch, dragging: false, timer: null }
      if (touch) {
        // กดค้างครบเวลา → ยกชิปขึ้นทันที (ยังไม่ต้องขยับ) ให้ผู้ใช้รู้ว่าลากได้แล้ว
        p.timer = window.setTimeout(() => {
          if (pend.current !== p) return
          p.armed = true
          p.dragging = true
          const ids = optsRef.current.idsFor(p.id)
          setDrag({ ids, label: optsRef.current.labelFor(ids), x: p.x0, y: p.y0 })
        }, 250)
      }
      pend.current = p
    },
    onContextMenu: (e: ReactMouseEvent<HTMLElement>) => { if (pend.current) e.preventDefault() },
    style: { WebkitTouchCallout: 'none' } as CSSProperties,
  }), [])

  /** เรียกใน onClick ของชิป: true = คลิกนี้มาจากการปล่อยลาก (ไม่ต้องทำอะไร) */
  const consumeDragClick = useCallback(() => {
    if (!justDragged.current) return false
    justDragged.current = false
    return true
  }, [])

  return { bind, drag, over, consumeDragClick }
}
