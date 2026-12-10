'use client'
// ===== ร้านผังงานแต่ง: ผัง 3 มิติในหน้าต่างเลือกโต๊ะ (แท็บแขกของหลังร้าน) — โหลดทีหลังด้วย React.lazy จาก guests/TablePick3d.tsx เท่านั้น =====
// 09/12/2569 บอส: "ตอนกดเลือกโต๊ะให้เด้งเป็นป็อปอัพผัง 3D ขึ้นมาครับ แล้วกดเลือกตามที่นั่งได้เลย แล้วก็แสดงด้วยว่าที่นั่งนั้นมีชื่อใครแล้วบ้าง"
// - ฉากหลังร้านจากผังของงาน (ทิศเดียวกับผัง 2 มิติของหลังร้าน: viewRot 0 แบบ Map3dViewer) + ตัวขับ engine.ts แบบ pick
//   (แตะ = หาเก้าอี้/โต๊ะเองด้วย pickAt ; ลาก/ถ่าง = เลื่อน/ซูม/หมุนตามเดิม — ตัวแยกแตะกับลากของตัวขับ)
// - สีโต๊ะ/เก้าอี้ที่มีคน/ป้าย "เลข ชื่อ" มาจาก marks (TablePicker คำนวณจากข้อมูลงานชุดเดียวกับรายการ) → engine.setPick (ไม่สร้างฉากใหม่)
// - ฉากเก็บไว้ช่องเดียวตามเนื้อหาผัง (ข้อมูลรีเฟรชมาเนื้อหาเดิม = ฉากเดิม) — เปิดหน้าต่างซ้ำไม่สร้างใหม่ + กล้องอยู่มุมเดิม ; ผังเปลี่ยน = สร้างใหม่
//   (กล้องมุมเดิมเฉพาะงานเดียวกันห้องขนาดเดิม — เปลี่ยนงาน = มุมเริ่มต้น เห็นทั้งผัง ; carryCam 09/12/2569)
// - การ์ดเปิด/เปลี่ยน = เลื่อนหน้าต่างให้เห็นการ์ดทั้งใบ (จอ iPhone เตี้ย ล่างผังจมใต้ขอบหน้าต่าง) ; แตะป้ายชื่อ = info (ดูอย่างเดียว)
// - ปุ่ม: ซูม/หมุน (ขวา) · "ทั้งผัง" / "มุมบน" (ซ้ายบน) ; การ์ดของผู้เรียกลอยทับล่างผัง (data-hud — ป้ายหลบ, นิ้วบนการ์ดไม่เลื่อนผัง)
// - สร้างฉากหลังกรอบ + "กำลังเปิดผัง 3 มิติ" ขึ้นจอแล้ว (แบบ Map3dViewer) ; error → onError (ผู้เรียกสลับเป็นรายการโต๊ะ)
// - ข้อความบนจอเป็นภาษาไทยล้วน
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { LayoutDoc } from '@/lib/seating'
import { ITEM_CATALOG } from '@/lib/seatingItems'
import { chairRadius, chairSlots } from '@/lib/seatingChairs'
import {
  buildScene3d, pickChairs, pickSeatLabels,
  type Cam, type Map3dDeps, type PickChair, type PickExtra, type PickMarks, type PickSeat, type Scene3d,
} from '@/lib/seatingMap3d'
import { createEngine, type Engine, type EngineView } from './engine'
import { M3D_CSS, M3D_PICK_CSS } from './styles'
import type { PickTableMark, PickTarget } from './types'

const DEPS: Map3dDeps = { catalog: ITEM_CATALOG, chairSlots, chairRadius }

type Room = { w: number; d: number }
/** scope = งานไหน (id งาน) · room = ขนาดห้องตอนสร้าง — มุมกล้องใช้ต่อได้เฉพาะงานเดียวกันห้องขนาดเดิม (carryCam) */
interface Built { key: string; scope: string; room: Room; scene: Scene3d; chairs: PickChair[]; byId: Map<string, number>; cam: Cam | null }
/** ฉากล่าสุด (ช่องเดียว) + มุมกล้องตอนปิดหน้าต่าง */
let LAST: Built | null = null

function docKey(doc: Pick<LayoutDoc, 'room' | 'items'>): string {
  try { return JSON.stringify([doc.room, doc.items]) } catch { return String(Math.random()) }
}
/**
 * 09/12/2569 (ตรวจทาน) มุมกล้องที่จำไว้ใช้ต่อได้ไหม: งานเดียวกัน + ห้องขนาดเดิม เท่านั้น — ไม่ได้ = null (มุมเริ่มต้น เห็นทั้งผัง)
 * (เดิมเปลี่ยนไปอีกงาน = เปิดมาซูมค้างที่จุดของงานก่อน ถูกบีบเข้าขอบห้องใหม่ — เห็นแต่พื้นว่าง ต้องกด "ทั้งผัง" เอง)
 */
export function carryCam(prev: { scope: string; room: Room; cam: Cam | null } | null, scope: string, room: Room): Cam | null {
  if (!prev || !prev.cam || prev.scope !== scope) return null
  return prev.room.w === room.w && prev.room.d === room.d ? prev.cam : null
}
/** ฉากของผัง (ช่องเดียว): เนื้อหาเดิม + งานเดิม = ฉากเดิม (มุมกล้องเดิม) — export ให้ชุดทดสอบ */
export function buildPick(doc: LayoutDoc, key: string, scope: string): Built {
  if (LAST && LAST.key === key) {
    if (LAST.scope === scope) return LAST
    // ผังหน้าตาเดียวกันทุกอย่างแต่คนละงาน (คัดลอกผังมา) = ใช้ฉากเดิม แต่กล้องเริ่มใหม่
    LAST = { ...LAST, scope, cam: null }
    return LAST
  }
  const scene = buildScene3d({ room: doc.room, viewRot: 0, items: doc.items, mode: 'staff' }, DEPS)
  const byId = new Map<string, number>()
  for (const it of scene.items) if (it.type === 'table') byId.set(it.id, it.i)
  // ผังเปลี่ยน (แก้ผังจากเครื่องอื่น) งานเดิมห้องขนาดเดิม = กล้องมุมเดิม ; เปลี่ยนงาน/ขนาดห้อง = มุมเริ่มต้น
  const room = { w: doc.room.w, d: doc.room.d }
  LAST = { key, scope, room, scene, chairs: pickChairs(scene, DEPS), byId, cam: carryCam(LAST, scope, room) }
  return LAST
}

export interface PickViewerProps {
  doc: LayoutDoc
  /** งานไหน (id งาน) — มุมกล้องที่จำไว้ใช้ต่อเฉพาะงานเดียวกัน */
  scope: string
  /** tableId → สีความเต็ม + เก้าอี้ที่มีคนแล้ว */
  marks: ReadonlyMap<string, PickTableMark>
  /** โต๊ะที่เลือก (วงน้ำเงิน + ป้ายเลขที่นั่งครบทุกตัว) */
  focusId: string | null
  /** เพิ่มขึ้น = ขยับกล้องไปที่ focusId */
  fly: number
  /** 10/12/2569 แท็บผังภาพรวมงาน: กรอบสี่เหลี่ยมสีส้มรอบโต๊ะเหล่านี้ */
  boxIds?: readonly string[]
  /** เพิ่มขึ้น = ขยับกล้องให้เห็นโต๊ะใน boxIds ครบ */
  boxFly?: number
  onPick: (hit: PickTarget | null) => void
  onError: (e: unknown) => void
  onBuild?: () => void
  onFirstFrame?: () => void
  /** การ์ดที่ลอยทับล่างผัง (ข้อมูลโต๊ะ/ที่นั่งที่แตะ) ; cardKey เปลี่ยน = ป้ายหลบที่ใหม่ */
  card?: ReactNode
  cardKey?: string
}

const LOADING_TEXT = 'กำลังเปิดผัง 3 มิติ'

export default function PickViewer(props: PickViewerProps) {
  const { doc, scope, onError, onBuild } = props
  const key = useMemo(() => docKey(doc), [doc])
  const [built, setBuilt] = useState<Built | null>(null)
  const errRef = useRef(onError)
  errRef.current = onError
  const buildRef = useRef(onBuild)
  buildRef.current = onBuild
  const docRef = useRef(doc)
  docRef.current = doc
  const ready = !!built && built.key === key && built.scope === scope
  // รอให้กรอบ + ข้อความกำลังเปิดขึ้นจอก่อน (rAF → setTimeout) แล้วจึงสร้าง ; สำรอง 150ms กันแท็บที่ไม่วาด rAF
  useEffect(() => {
    if (ready) return
    let done = false, t1: ReturnType<typeof setTimeout> | undefined
    const go = (): void => {
      if (done) return
      done = true
      try {
        buildRef.current?.()
        setBuilt(buildPick(docRef.current, key, scope))
      } catch (e) { errRef.current(e) }
    }
    const raf = requestAnimationFrame(() => { t1 = setTimeout(go, 0) })
    const t2 = setTimeout(go, 150)
    return () => { done = true; cancelAnimationFrame(raf); clearTimeout(t1); clearTimeout(t2) }
  }, [ready, key, scope])
  if (!built || !ready) {
    return <div className="flex flex-1 touch-none items-center justify-center bg-[#FAF7F3] text-[15px] text-[#5E5245]" role="status">{LOADING_TEXT}</div>
  }
  return <PickScene {...props} built={built} />
}

const SVG = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', 'aria-hidden': true, focusable: false } as const

function PickScene({ built, doc, marks, focusId, fly, boxIds, boxFly = 0, onPick, onError, onFirstFrame, card, cardKey }: PickViewerProps & { built: Built }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const worldRef = useRef<HTMLDivElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const engRef = useRef<Engine | null>(null)
  const errRef = useRef(onError)
  errRef.current = onError
  const pickRef = useRef(onPick)
  pickRef.current = onPick
  const frameRef = useRef(onFirstFrame)
  frameRef.current = onFirstFrame
  const [view, setView] = useState<EngineView>({ top: false, rotated: false })
  const [hint, setHint] = useState(true)
  const touch = useMemo(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches, [])
  const srId = useId()
  const focusI = focusId ? built.byId.get(focusId) ?? -1 : -1
  const focusRef = useRef(focusI)
  focusRef.current = focusI
  // กรอบโต๊ะตามการ์ดจำนวนคน (ดัชนีในฉาก) — รายการเดิม = อาร์เรย์เดิม (ไม่เขียนชั้นใหม่ทุกครั้งที่เรนเดอร์)
  const boxKey = (boxIds ?? []).join('|')
  const boxIdx = useMemo(() => (boxKey ? boxKey.split('|').map(id => built.byId.get(id)).filter((i): i is number => i !== undefined) : []), [boxKey, built])
  const boxRef = useRef(boxIdx)
  boxRef.current = boxIdx
  const flyRef = useRef(fly)
  flyRef.current = fly

  useLayoutEffect(() => {
    const stage = stageRef.current, world = worldRef.current, labels = labelsRef.current, root = rootRef.current
    if (!stage || !world || !labels || !root) return
    let eng: Engine | null = null
    try {
      eng = createEngine({
        stage, world, labels, scene: built.scene, hudRoot: root,
        legendOver: () => false,
        onView: v => setView(p => (p.top === v.top && p.rotated === v.rotated ? p : v)),
        onTap: () => { /* แบบ pick ไม่ใช้ข้อความ */ },
        onInteract: () => setHint(false),
        onError: e => errRef.current(e),
        onFirstFrame: () => frameRef.current?.(),
        cam: built.cam,
        pick: {
          chairs: built.chairs,
          onPick: hit => {
            const it = hit ? built.scene.items[hit.i] : null
            if (!it || !hit) { pickRef.current(null); return }
            // แตะป้ายชื่อ (info) = ดูข้อมูลอย่างเดียว — ผู้เรียกไม่จัดใคร
            pickRef.current(hit.kind === 'chair' ? { tableId: it.id, chair: hit.key, ...(hit.info ? { info: true } : {}) } : { tableId: it.id, chair: null })
          },
        },
      })
    } catch (e) {
      errRef.current(e)
      return
    }
    engRef.current = eng
    // เลือกโต๊ะไว้ก่อนผังขึ้น (แตะโต๊ะแนะนำระหว่างโหลด) = ไปที่โต๊ะนั้นเลย
    if (flyRef.current > 0 && focusRef.current >= 0) eng.focus(focusRef.current, cardRef.current?.offsetHeight ?? 0)
    const e2 = eng
    return () => {
      try { built.cam = e2.cam() } catch { /* ไม่จำมุม */ }
      e2.destroy()
      engRef.current = null
    }
  }, [built])

  // สี/เก้าอี้ที่มีคน/ป้าย → ตัวขับ (ทุกครั้งที่ข้อมูลงานหรือโต๊ะที่เลือกเปลี่ยน)
  const pickMarks = useMemo<PickMarks>(() => {
    const tables: { i: number; fill: string; rim: string; ink?: string }[] = []
    const taken: { i: number; key: string }[] = []
    const seats: PickSeat[] = []
    const extras: PickExtra[] = []
    marks.forEach((m, id) => {
      const i = built.byId.get(id)
      if (i === undefined) return
      tables.push({ i, fill: m.fill, rim: m.rim, ...(m.ink ? { ink: m.ink } : {}) })
      for (const s of m.seats) {
        taken.push({ i, key: s.key })
        seats.push({ i, key: s.key, label: s.label, name: s.name, party: s.party, ...(s.hit ? { hit: true } : {}) })
      }
      for (const x of m.extra ?? []) extras.push({ i, name: x.name, party: x.party, n: x.n, full: x.full, ...(x.hit ? { hit: true } : {}) })
    })
    const item = focusId ? doc.items.find(x => x.id === focusId && x.type === 'table') : undefined
    const nums = item?.seatno?.labels ?? null
    return { tables, taken, focus: focusI, boxes: boxIdx, labels: pickSeatLabels(built.scene, built.chairs, seats, focusI, nums, extras) }
  }, [built, marks, focusI, focusId, doc, boxIdx])
  useLayoutEffect(() => { engRef.current?.setPick(pickMarks) }, [pickMarks])

  // แตะโต๊ะ / โต๊ะแนะนำ / พิมพ์รหัส → กล้องไปที่โต๊ะ (เผื่อที่ให้การ์ดด้านล่าง)
  useLayoutEffect(() => {
    if (!fly || focusRef.current < 0) return
    engRef.current?.focus(focusRef.current, cardRef.current ? cardRef.current.offsetHeight + 8 : 0)
  }, [fly])

  // แตะการ์ดจำนวนคน → กล้องให้เห็นโต๊ะที่มีกรอบครบ
  useLayoutEffect(() => {
    if (!boxFly || boxRef.current.length === 0) return
    engRef.current?.fitItems(boxRef.current)
  }, [boxFly])

  // ปุ่ม/การ์ด/คำแนะนำเปลี่ยน → ป้ายหลบที่ใหม่
  useLayoutEffect(() => { engRef.current?.hudChanged() }, [cardKey, !!card, hint, view.rotated])

  // 09/12/2569 (ตรวจทาน) การ์ดเปิด/เปลี่ยน → เลื่อนหน้าต่างให้เห็นการ์ดทั้งใบ — จอ iPhone เตี้ย (แถบ Safari + ปุ่ม "ทั้งกลุ่ม") ล่างผังจมใต้ขอบหน้าต่าง
  //   และนิ้วบนผัง/การ์ดเลื่อนหน้าต่างไม่ได้ → ตารางที่นั่ง/ปุ่ม "จัดลงโต๊ะนี้" ต้องขึ้นมาให้ถึง ; เห็นครบอยู่แล้ว = ไม่เลื่อน (nearest)
  const hasCard = !!card
  useEffect(() => {
    if (!hasCard) return
    try { cardRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }) } catch { /* เบราว์เซอร์เก่า — ไม่เลื่อน */ }
  }, [cardKey, hasCard])

  // คำแนะนำหายเองใน 6 วินาที หรือเมื่อแตะผัง
  useEffect(() => {
    if (!hint) return
    const t = setTimeout(() => setHint(false), 6000)
    return () => clearTimeout(t)
  }, [hint])

  const eng = (): Engine | null => engRef.current
  const hintText = touch
    ? 'แตะเก้าอี้ว่าง = จัดลงที่นั่งนั้น · แตะโต๊ะ = ดูว่าใครนั่ง · สองนิ้ว = ซูม/หมุน'
    : 'คลิกเก้าอี้ว่าง = จัดลงที่นั่งนั้น · คลิกโต๊ะ = ดูว่าใครนั่ง · ล้อเมาส์ = ซูม · คลิกขวาลาก = หมุน'

  return (
    <div className="m3d-v pk" ref={rootRef}>
      <style>{M3D_CSS + M3D_PICK_CSS}</style>
      <div className="m3d-wrap">
        <div
          ref={stageRef}
          className="m3d-stage"
          tabIndex={0}
          role="application"
          aria-roledescription="แผนผัง 3 มิติ"
          aria-label="ผังงานแบบ 3 มิติ สำหรับเลือกโต๊ะและที่นั่ง"
          aria-describedby={srId}
        >
          <div ref={worldRef} className="m3d-world" />
          <div ref={labelsRef} className="m3d-labels" aria-hidden="true" />
          <div className="m3d-tl" data-hud="">
            <button className="m3d-btn" type="button" onClick={() => eng()?.tilt()}>
              <svg {...SVG} strokeWidth={2} strokeLinejoin="round"><path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" /></svg>
              ทั้งผัง
            </button>
            <button className="m3d-btn" type="button" aria-pressed={view.top} onClick={() => (view.top ? eng()?.tilt() : eng()?.top())}>
              <svg {...SVG} strokeWidth={2}><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 12h16M12 4v16" /></svg>
              มุมบน
            </button>
          </div>
          <div className="m3d-side" data-hud="">
            <button className="m3d-btn ic" type="button" aria-label="ซูมเข้า" onClick={() => eng()?.zoomBy(1.6)}>
              <svg {...SVG} strokeWidth={2.4}><path d="M12 5v14M5 12h14" /></svg>
            </button>
            <button className="m3d-btn ic" type="button" aria-label="ซูมออก" onClick={() => eng()?.zoomBy(1 / 1.6)}>
              <svg {...SVG} strokeWidth={2.4}><path d="M5 12h14" /></svg>
            </button>
            <button className="m3d-btn ic" type="button" aria-label="หมุนซ้าย 45 องศา" onClick={() => eng()?.rotateBy(45)}>
              <svg {...SVG} strokeWidth={2.2} strokeLinejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4.5h4.5" /></svg>
            </button>
            <button className="m3d-btn ic" type="button" aria-label="หมุนขวา 45 องศา" onClick={() => eng()?.rotateBy(-45)}>
              <svg {...SVG} strokeWidth={2.2} strokeLinejoin="round"><path d="M20 12a8 8 0 1 1-2.4-5.7" /><path d="M20 4v4.5h-4.5" /></svg>
            </button>
            <button className="m3d-btn m3d-home" type="button" hidden={!view.rotated} aria-label="หันกลับทิศเริ่มต้น" onClick={() => eng()?.home()}>
              <svg {...SVG} strokeWidth={2.2} strokeLinejoin="round"><path d="M12 3v11" /><path d="M7.5 9.5L12 14l4.5-4.5" /><path d="M5 20h14" /></svg>
              หันกลับ
            </button>
          </div>
          <div className="m3d-hint" hidden={!hint || !!card} data-hud="">
            {hintText}
          </div>
          {card && (
            <div ref={cardRef} className="m3d-card" data-hud="" aria-live="polite">
              {card}
            </div>
          )}
          <p className="m3d-sr" id={srId}>
            สีโต๊ะบอกความเต็ม เก้าอี้สีเข้มมีคนนั่งแล้ว ป้ายบนเก้าอี้บอกเลขที่นั่งและชื่อ ใช้ช่องค้นหาหรือรายการโต๊ะแทนผังได้
          </p>
        </div>
      </div>
    </div>
  )
}
