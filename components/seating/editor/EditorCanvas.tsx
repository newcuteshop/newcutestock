'use client'
// ===== ตัวแก้ผัง: ผืนผ้าใบ SVG (หน่วยเมตร) — เลื่อน/ซูม + เลือก/ลาก/ย่อขยาย/หมุน/ลากกรอบเลือกหลายชิ้น =====
// มุมมองของตัวแก้ = พิกัดผังตรงๆ (ไม่หมุนตาม view_rot ของแขก) → พิกัดจอ ↔ พิกัดผัง ผ่าน usePanZoom.clientToView
// นิ้วเดียว/เมาส์บนที่ว่าง = เลื่อนผัง · บนของ = ลากของ · สองนิ้ว = ถ่างซูม (นิ้วที่สองมาระหว่างลากของ → ยกเลิกการลาก เปลี่ยนเป็นซูม)
// ของที่ล็อก: ลากไม่ได้ (ลากผ่าน = เลื่อนผัง) แต่แตะเพื่อเลือกได้ (ไปปลดล็อกในแผงรายละเอียด)
// ระหว่างลาก: แสดงผลชั่วคราว (อัปเดตไม่เกิน 1 ครั้งต่อเฟรม) → ปล่อยนิ้ว = commit ครั้งเดียว (ย้อนกลับได้ 1 ขั้น)
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type MutableRefObject, type PointerEvent as ReactPointerEvent } from 'react'
import type { LayoutDoc, LayoutItem, SeatTableFill } from '@/lib/seating'
import { docBBox, focusViewBox, hitTest, itemBBox, rotatePoint, snap, type BBox, type Pt } from '@/lib/seatingGeo'
import LayoutSvg from '@/components/seating/map/LayoutSvg'
import usePanZoom from '@/components/seating/map/usePanZoom'
import { patchItems, r3 } from './ops'
import { CHAIR_GAP, chairRadius, chairSlots } from '@/lib/seatingChairs'

export interface CanvasApi {
  fit: () => void
  zoomBy: (factor: number) => void
  focusItem: (id: string) => void
  /** จุดกึ่งกลางของมุมมองตอนนี้ (พิกัดผัง) */
  center: () => Pt
}

export interface CalibrateState {
  a: Pt | null
  b: Pt | null
}

export const PALETTE_DRAG_TYPE = 'application/x-seat-item'

type Gesture =
  | { kind: 'move'; pid: number; ids: string[]; start: Pt; startClient: Pt; moved: boolean; primary: LayoutItem; orig: Map<string, LayoutItem> }
  | { kind: 'resize'; pid: number; hx: number; hy: number; orig: LayoutItem; moved: boolean }
  | { kind: 'rotate'; pid: number; orig: LayoutItem; moved: boolean }
  | { kind: 'box'; pid: number; start: Pt; cur: Pt; additive: boolean }
  | { kind: 'tap'; pid: number; id: string | null; startClient: Pt; t: number; additive: boolean }

type Live = { items: Map<string, LayoutItem> } | { box: BBox } | null

const HANDLES: readonly [number, number][] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]
const CURSORS: Record<string, string> = {
  '-1,-1': 'nwse-resize', '1,1': 'nwse-resize', '1,-1': 'nesw-resize', '-1,1': 'nesw-resize',
  '0,-1': 'ns-resize', '0,1': 'ns-resize', '-1,0': 'ew-resize', '1,0': 'ew-resize',
}
const LOCK_PATH = 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z'

function quantize(px: number): number {
  if (!(px > 0)) return 12
  return Math.round(Math.pow(2, Math.round(Math.log2(px) * 4) / 4) * 100) / 100
}

export default function EditorCanvas({
  doc, sel, onSelect, onCommit, snapOn, boxMode, freeRotate, stretchRound, showNames = false, fills, bgUrl,
  calibrate, onCalibratePoint, onDropKind, apiRef, className, ariaLabel,
}: {
  doc: LayoutDoc
  sel: string[]
  onSelect: (ids: string[]) => void
  onCommit: (doc: LayoutDoc, sel?: string[]) => void
  snapOn: boolean
  /** ชื่อโซน/วัตถุบนผัง (ค่าเริ่มต้นปิด — บอสสั่ง 06/12/2569 รกตา ; ชื่อดูที่แผงขวาตอนคลิก / ชี้เมาส์) */
  showNames?: boolean
  boxMode: boolean
  freeRotate: boolean
  stretchRound: boolean
  fills: ReadonlyMap<string, SeatTableFill> | null
  bgUrl: string | null
  calibrate: CalibrateState | null
  onCalibratePoint: (pt: Pt) => void
  onDropKind: (kind: string, pt: Pt) => void
  apiRef: MutableRefObject<CanvasApi | null>
  className?: string
  ariaLabel: string
}) {
  const content = useMemo(() => docBBox(doc), [doc])
  const decision = useRef<'pan' | 'mine'>('pan')
  // ขอบ 2.5 ม. = เว้นที่ให้เลขเมตรขอบซ้าย (เช่น "15") และป้ายขนาดห้องด้านบน ไม่ถูกตัดตอนพอดีจอ
  const pz = usePanZoom({ content, pad: 2.5, minWidth: 2, panFilter: () => decision.current === 'pan', wheel: 'ctrl' })
  const px = pz.pxPerM
  const detail = quantize(px)

  const svgEl = useRef<SVGSVGElement | null>(null)
  const pzRef = pz.bind.ref
  const setRef = useCallback((el: SVGSVGElement | null) => {
    svgEl.current = el
    pzRef(el)
  }, [pzRef])

  const docRef = useRef(doc)
  docRef.current = doc
  const selRef = useRef(sel)
  selRef.current = sel
  const optsRef = useRef({ snapOn, boxMode, freeRotate, stretchRound, calibrate })
  optsRef.current = { snapOn, boxMode, freeRotate, stretchRound, calibrate }

  const g = useRef<Gesture | null>(null)
  const pointers = useRef(new Map<number, Pt>())
  const [live, setLive] = useState<Live>(null)
  const pendingLive = useRef<Live | undefined>(undefined)
  const frame = useRef<number | null>(null)

  const scheduleLive = useCallback((v: Live) => {
    pendingLive.current = v
    if (frame.current !== null) return
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null
      if (pendingLive.current !== undefined) setLive(pendingLive.current)
      pendingLive.current = undefined
    })
  }, [])
  const clearLive = useCallback(() => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current)
    frame.current = null
    pendingLive.current = undefined
    setLive(null)
  }, [])
  useEffect(() => () => { if (frame.current !== null) window.cancelAnimationFrame(frame.current) }, [])

  // ปุ่มบนแถบเครื่องมือเรียกผ่าน apiRef
  const fit = pz.fit
  const zoomBy = pz.zoomBy
  const focus = pz.focus
  const viewBox = pz.viewBox
  useEffect(() => {
    apiRef.current = {
      fit,
      zoomBy: f => zoomBy(f),
      focusItem: id => {
        const it = docRef.current.items.find(i => i.id === id)
        if (!it) return
        const b = itemBBox(it)
        focus(focusViewBox(it, Math.max(6, Math.max(b.w, b.h))))
      },
      center: () => ({ x: viewBox.x + viewBox.w / 2, y: viewBox.y + viewBox.h / 2 }),
    }
  }, [apiRef, fit, zoomBy, focus, viewBox])

  const toPt = (e: { clientX: number; clientY: number }): Pt | null => pz.clientToView(e.clientX, e.clientY)

  function cancelGesture() {
    g.current = null
    clearLive()
  }

  // นิ้วที่สองมาระหว่างลากของ → ยกเลิกการลาก แล้วส่งนิ้วแรกให้ตัวเลื่อน/ซูมแผนที่ (ถ่างซูมต่อได้ทันที)
  function handOverToPanZoom(firstPid: number) {
    const p = pointers.current.get(firstPid)
    const el = svgEl.current
    cancelGesture()
    decision.current = 'pan'
    if (!p || !el) return
    const fake = {
      pointerId: firstPid, clientX: p.x, clientY: p.y, timeStamp: performance.now(), pointerType: 'touch', button: 0,
      target: el, currentTarget: el,
    } as unknown as ReactPointerEvent<SVGSVGElement>
    pz.bind.onPointerDown(fake)
  }

  function onDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) { decision.current = 'mine'; return }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const cur = g.current
    if (cur && cur.kind !== 'tap') {
      handOverToPanZoom(cur.pid)
      return
    }
    if (pointers.current.size > 1) {
      g.current = null
      decision.current = 'pan'
      return
    }
    const pt = toPt(e)
    const o = optsRef.current
    const d = docRef.current
    if (!pt) { decision.current = 'pan'; return }
    const additive = e.shiftKey || e.ctrlKey || e.metaKey
    const target = e.target as Element | null
    const handle = target?.closest?.('[data-handle]')?.getAttribute('data-handle') ?? null
    if (handle && !o.calibrate && selRef.current.length === 1) {
      const it = d.items.find(i => i.id === selRef.current[0])
      if (it && !it.locked) {
        decision.current = 'mine'
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* จับ pointer ไม่ได้ ยังลากได้ */ }
        if (handle === 'rot') g.current = { kind: 'rotate', pid: e.pointerId, orig: it, moved: false }
        else {
          const [hx, hy] = handle.split(',').map(Number)
          g.current = { kind: 'resize', pid: e.pointerId, hx, hy, orig: it, moved: false }
        }
        return
      }
    }
    if (o.calibrate) {
      decision.current = 'pan'
      g.current = { kind: 'tap', pid: e.pointerId, id: null, startClient: { x: e.clientX, y: e.clientY }, t: e.timeStamp, additive: false }
      return
    }
    const hit = hitTest(d.items, pt)
    if (hit && !hit.locked && !o.boxMode) {
      decision.current = 'mine'
      if (additive) {
        const s = selRef.current
        onSelect(s.includes(hit.id) ? s.filter(x => x !== hit.id) : [...s, hit.id])
        g.current = null
        return
      }
      const selected = selRef.current.includes(hit.id) ? selRef.current : [hit.id]
      if (!selRef.current.includes(hit.id)) onSelect([hit.id])
      const ids = selected.filter(id => {
        const it = d.items.find(i => i.id === id)
        return !!it && !it.locked
      })
      const orig = new Map(d.items.filter(i => ids.includes(i.id)).map(i => [i.id, i]))
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ไม่เป็นไร */ }
      g.current = { kind: 'move', pid: e.pointerId, ids, start: pt, startClient: { x: e.clientX, y: e.clientY }, moved: false, primary: hit, orig }
      return
    }
    if (o.boxMode || (e.shiftKey && e.pointerType === 'mouse')) {
      decision.current = 'mine'
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ไม่เป็นไร */ }
      g.current = { kind: 'box', pid: e.pointerId, start: pt, cur: pt, additive: e.shiftKey }
      return
    }
    decision.current = 'pan'
    g.current = { kind: 'tap', pid: e.pointerId, id: hit ? hit.id : null, startClient: { x: e.clientX, y: e.clientY }, t: e.timeStamp, additive }
  }

  function onMove(e: ReactPointerEvent<SVGSVGElement>) {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const cur = g.current
    if (!cur || cur.pid !== e.pointerId || cur.kind === 'tap') return
    const pt = toPt(e)
    if (!pt) return
    const o = optsRef.current
    const grid = docRef.current.grid
    if (cur.kind === 'move') {
      if (!cur.moved) {
        const dist = Math.hypot(e.clientX - cur.startClient.x, e.clientY - cur.startClient.y)
        if (dist < (e.pointerType === 'mouse' ? 3 : 6)) return
        cur.moved = true
      }
      const p = cur.primary
      const rawX = p.x + (pt.x - cur.start.x)
      const rawY = p.y + (pt.y - cur.start.y)
      const nx = o.snapOn ? snap(rawX, grid) : r3(rawX)
      const ny = o.snapOn ? snap(rawY, grid) : r3(rawY)
      const dx = nx - p.x
      const dy = ny - p.y
      const m = new Map<string, LayoutItem>()
      cur.orig.forEach((it, id) => m.set(id, { ...it, x: r3(it.x + dx), y: r3(it.y + dy) }))
      scheduleLive({ items: m })
      return
    }
    if (cur.kind === 'resize') {
      cur.moved = true
      scheduleLive({ items: new Map([[cur.orig.id, resized(cur.orig, cur.hx, cur.hy, pt, o.snapOn ? grid : 0, o.stretchRound)]]) })
      return
    }
    if (cur.kind === 'rotate') {
      cur.moved = true
      const it = cur.orig
      let deg = (Math.atan2(pt.y - it.y, pt.x - it.x) * 180) / Math.PI + 90
      if (!o.freeRotate && !e.altKey) deg = Math.round(deg / 15) * 15
      deg = r3(((deg % 360) + 360) % 360)
      if (deg === 360) deg = 0
      scheduleLive({ items: new Map([[it.id, { ...it, rot: deg }]]) })
      return
    }
    if (cur.kind === 'box') {
      cur.cur = pt
      scheduleLive({ box: boxOf(cur.start, pt) })
    }
  }

  function onUp(e: ReactPointerEvent<SVGSVGElement>, cancelled: boolean) {
    pointers.current.delete(e.pointerId)
    const cur = g.current
    if (!cur || cur.pid !== e.pointerId) return
    g.current = null
    const d = docRef.current
    if (cancelled) { clearLive(); return }
    if (cur.kind === 'move') {
      if (cur.moved) {
        const pending = pendingLive.current !== undefined ? pendingLive.current : live
        const m = pending && 'items' in pending ? pending.items : null
        const pt = toPt(e)
        let moves = m
        if (pt) {
          // ใช้ตำแหน่งตอนปล่อยจริง (เฟรมสุดท้ายอาจยังไม่ถูกวาด)
          const o = optsRef.current
          const p = cur.primary
          const nx = o.snapOn ? snap(p.x + (pt.x - cur.start.x), d.grid) : r3(p.x + (pt.x - cur.start.x))
          const ny = o.snapOn ? snap(p.y + (pt.y - cur.start.y), d.grid) : r3(p.y + (pt.y - cur.start.y))
          const dx = nx - p.x
          const dy = ny - p.y
          moves = new Map()
          cur.orig.forEach((it, id) => moves?.set(id, { ...it, x: r3(it.x + dx), y: r3(it.y + dy) }))
        }
        if (moves && moves.size > 0) {
          const mm = moves
          onCommit(patchItems(d, new Set(mm.keys()), it => mm.get(it.id) ?? it))
        }
      } else if (selRef.current.length > 1) {
        onSelect([cur.primary.id])
      }
      clearLive()
      return
    }
    if (cur.kind === 'resize' || cur.kind === 'rotate') {
      const pending = pendingLive.current !== undefined ? pendingLive.current : live
      const it = pending && 'items' in pending ? pending.items.get(cur.orig.id) : null
      if (cur.moved && it) onCommit(patchItems(d, new Set([it.id]), () => it))
      clearLive()
      return
    }
    if (cur.kind === 'box') {
      const b = boxOf(cur.start, cur.cur)
      const ids = b.w < 0.05 && b.h < 0.05
        ? []
        : d.items.filter(it => !it.locked && it.x >= b.x && it.x <= b.x + b.w && it.y >= b.y && it.y <= b.y + b.h).map(it => it.id)
      onSelect(cur.additive ? Array.from(new Set([...selRef.current, ...ids])) : ids)
      clearLive()
      return
    }
    // แตะ (ไม่ได้เลื่อนผัง): เลือกของที่ล็อก / ล้างการเลือก / จุดเทียบสเกล
    const moved = Math.hypot(e.clientX - cur.startClient.x, e.clientY - cur.startClient.y)
    if (moved > 8 || e.timeStamp - cur.t > 600 || pointers.current.size > 0) return
    if (optsRef.current.calibrate) {
      const pt = toPt(e)
      if (pt) onCalibratePoint({ x: r3(pt.x), y: r3(pt.y) })
      return
    }
    if (cur.id) {
      const s = selRef.current
      onSelect(cur.additive ? (s.includes(cur.id) ? s.filter(x => x !== cur.id) : [...s, cur.id]) : [cur.id])
    } else if (!cur.additive) onSelect([])
  }

  const h = pz.bind
  const svgProps = {
    onPointerDown: (e: ReactPointerEvent<SVGSVGElement>) => { onDown(e); h.onPointerDown(e) },
    onPointerMove: (e: ReactPointerEvent<SVGSVGElement>) => { onMove(e); h.onPointerMove(e) },
    onPointerUp: (e: ReactPointerEvent<SVGSVGElement>) => { onUp(e, false); h.onPointerUp(e) },
    onPointerCancel: (e: ReactPointerEvent<SVGSVGElement>) => { onUp(e, true); h.onPointerCancel(e) },
    onDoubleClick: h.onDoubleClick,
    onClickCapture: h.onClickCapture,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  }

  // ของที่วาด (รวมผลชั่วคราวระหว่างลาก)
  const liveItems = live && 'items' in live ? live.items : null
  const items = useMemo(
    () => (liveItems ? doc.items.map(it => liveItems.get(it.id) ?? it) : doc.items),
    [doc.items, liveItems],
  )
  const byId = useMemo(() => new Map(items.map(i => [i.id, i])), [items])
  const selItems = sel.map(id => byId.get(id)).filter((x): x is LayoutItem => !!x)
  const single = selItems.length === 1 ? selItems[0] : null
  const unit = 1 / Math.max(px, 0.01)

  const overlay = (
    <g aria-hidden="true">
      <RulerMarks w={doc.room.w} d={doc.room.d} unit={unit} />
      {items.map(it => (it.locked || it.fixed) && <LockBadge key={`l-${it.id}`} item={it} unit={unit} />)}
      {selItems.map(it => (
        <g key={`s-${it.id}`} transform={`translate(${it.x} ${it.y})${it.rot ? ` rotate(${it.rot})` : ''}`} style={{ pointerEvents: 'none' }}>
          <rect x={-it.w / 2 - 3 * unit} y={-it.h / 2 - 3 * unit} width={it.w + 6 * unit} height={it.h + 6 * unit}
            style={{ fill: 'none', stroke: 'rgb(var(--c-brand-600))' }} strokeWidth={1.5} strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
      {single && !single.locked && !calibrate && <Handles item={single} unit={unit} />}
      {live && 'box' in live && (
        <rect x={live.box.x} y={live.box.y} width={live.box.w} height={live.box.h}
          style={{ fill: 'rgb(var(--c-brand-400) / 0.12)', stroke: 'rgb(var(--c-brand-600))', pointerEvents: 'none' }}
          strokeWidth={1} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      )}
      {calibrate?.a && <CalMark p={calibrate.a} label="A" unit={unit} />}
      {calibrate?.b && <CalMark p={calibrate.b} label="B" unit={unit} />}
      {calibrate?.a && calibrate.b && (
        <line x1={calibrate.a.x} y1={calibrate.a.y} x2={calibrate.b.x} y2={calibrate.b.y}
          style={{ stroke: '#BF2B2B' }} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      )}
    </g>
  )

  function onDragOver(e: DragEvent<HTMLDivElement>) {
    if (Array.from(e.dataTransfer.types).includes(PALETTE_DRAG_TYPE)) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }
  function onDrop(e: DragEvent<HTMLDivElement>) {
    const kind = e.dataTransfer.getData(PALETTE_DRAG_TYPE)
    if (!kind) return
    e.preventDefault()
    const pt = pz.clientToView(e.clientX, e.clientY)
    if (pt) onDropKind(kind, pt)
  }

  const pzStyle = h.style

  return (
    <div className={className} onDragOver={onDragOver} onDrop={onDrop}>
      <LayoutSvg
        ref={setRef}
        doc={doc}
        items={items}
        viewRotation={0}
        fills={fills}
        bgUrl={bgUrl}
        showGrid
        showEntrance
        objectLabels={showNames}
        viewBox={pz.viewBox}
        pxPerM={detail}
        ariaLabel={ariaLabel}
        className="absolute inset-0 h-full w-full select-none"
        style={{ ...pzStyle, cursor: calibrate ? 'crosshair' : undefined }}
        svgProps={svgProps}
        roomChildren={overlay}
      />
    </div>
  )
}

function boxOf(a: Pt, b: Pt): BBox {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
}

/** ย่อขยายโดยขอบตรงข้ามอยู่กับที่ (ในกรอบของชิ้นก่อนหมุน) ; โต๊ะกลมคงกว้าง = ยาว เว้นแต่เปิด "ยืดได้" */
function resized(o: LayoutItem, hx: number, hy: number, pt: Pt, grid: number, stretch: boolean): LayoutItem {
  const local = rotatePoint(pt, -(o.rot || 0), { x: o.x, y: o.y })
  const lx = local.x - o.x
  const ly = local.y - o.y
  const min = 0.1
  const fit = (v: number) => Math.min(300, Math.max(min, grid > 0 ? snap(v, grid) || grid : v))
  let w = o.w
  let h = o.h
  const fx = -hx * o.w / 2
  const fy = -hy * o.h / 2
  if (hx) w = fit(hx * (lx - fx))
  if (hy) h = fit(hy * (ly - fy))
  if (o.type === 'table' && o.shape === 'round' && !stretch) {
    const s = hx && hy ? Math.max(w, h) : hx ? w : h
    w = s
    h = s
  }
  const cx = hx ? fx + hx * w / 2 : 0
  const cy = hy ? fy + hy * h / 2 : 0
  const c = rotatePoint({ x: o.x + cx, y: o.y + cy }, o.rot || 0, { x: o.x, y: o.y })
  return { ...o, x: r3(c.x), y: r3(c.y), w: r3(w), h: r3(h) }
}

function Handles({ item, unit }: { item: LayoutItem; unit: number }) {
  const hw = item.w / 2
  const hh = item.h / 2
  const vis = 6 * unit
  const hit = 22 * unit
  // โต๊ะที่มีเก้าอี้ (fix-14): ปุ่มหมุนอยู่นอกแถวเก้าอี้ ไม่บังเลขที่นั่งตัวกลาง
  const chairOut = item.type === 'table' && chairSlots(item).length > 0 ? CHAIR_GAP + 2 * chairRadius(item) : 0
  const rotY = -hh - Math.max(30 * unit, chairOut + 14 * unit)
  return (
    <g transform={`translate(${item.x} ${item.y})${item.rot ? ` rotate(${item.rot})` : ''}`}>
      <line x1={0} y1={-hh - chairOut} x2={0} y2={rotY} style={{ stroke: 'rgb(var(--c-brand-600))', pointerEvents: 'none' }}
        strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      {HANDLES.map(([hx, hy]) => (
        <g key={`${hx},${hy}`} data-handle={`${hx},${hy}`} style={{ cursor: CURSORS[`${hx},${hy}`] }}>
          <circle cx={hx * hw} cy={hy * hh} r={hit} style={{ fill: 'transparent' }} />
          <rect x={hx * hw - vis} y={hy * hh - vis} width={vis * 2} height={vis * 2}
            style={{ fill: '#FFFFFF', stroke: 'rgb(var(--c-brand-600))' }} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
      <g data-handle="rot" style={{ cursor: 'grab' }}>
        <circle cx={0} cy={rotY} r={hit} style={{ fill: 'transparent' }} />
        <circle cx={0} cy={rotY} r={vis * 1.2} style={{ fill: 'rgb(var(--c-brand-400))', stroke: 'rgb(var(--c-brand-600))' }}
          strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </g>
    </g>
  )
}

function LockBadge({ item, unit }: { item: LayoutItem; unit: number }) {
  const b = itemBBox(item)
  if (Math.min(b.w, b.h) / unit < 18) return null
  const s = 14 * unit
  return (
    <g transform={`translate(${b.x + b.w - s * 1.1} ${b.y + s * 0.1}) scale(${s / 24})`} style={{ pointerEvents: 'none' }}>
      <rect x={0} y={0} width={24} height={24} rx={5} style={{ fill: 'rgb(var(--c-gray-700))' }} />
      <path d={LOCK_PATH} transform="translate(2.4 1.6) scale(0.8)" style={{ fill: 'none', stroke: '#FFFFFF' }} strokeWidth={2.4}
        strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
}

function CalMark({ p, label, unit }: { p: Pt; label: string; unit: number }) {
  const r = 9 * unit
  return (
    <g style={{ pointerEvents: 'none' }}>
      <circle cx={p.x} cy={p.y} r={r} style={{ fill: '#BF2B2B', stroke: '#FFFFFF' }} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      <text x={p.x} y={p.y + r * 0.4} textAnchor="middle" fontSize={r * 1.2} fontWeight={700} style={{ fill: '#FFFFFF' }}>{label}</text>
    </g>
  )
}

/** ตัวเลขเมตรทุก 5 ม. ที่ขอบบน/ซ้ายของห้อง + ขนาดห้อง */
function RulerMarks({ w, d, unit }: { w: number; d: number; unit: number }) {
  const fs = 11 * unit
  const step = 5 / unit >= 34 ? 5 : 10 / unit >= 34 ? 10 : 25
  const xs: number[] = []
  for (let x = 0; x <= w + 1e-6; x += step) xs.push(r3(x))
  const ys: number[] = []
  for (let y = step; y <= d + 1e-6; y += step) ys.push(r3(y))
  const color = { fill: 'rgb(var(--c-gray-500))' }
  return (
    <g style={{ pointerEvents: 'none' }}>
      <text x={0} y={-fs * 2} fontSize={fs * 1.15} fontWeight={700} style={{ fill: 'rgb(var(--c-gray-700))' }}>
        {`${r3(w)} ม. × ${r3(d)} ม.`}
      </text>
      {xs.map(x => <text key={`x${x}`} x={x} y={-fs * 0.5} textAnchor="middle" fontSize={fs} style={color}>{x}</text>)}
      {ys.map(y => <text key={`y${y}`} x={-fs * 0.4} y={y + fs * 0.35} textAnchor="end" fontSize={fs} style={color}>{y}</text>)}
    </g>
  )
}
