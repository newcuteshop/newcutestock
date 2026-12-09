'use client'
// ===== ร้านผังงานแต่ง: หน้าจอผัง 3 มิติ (โหลดทีหลังด้วย React.lazy จาก Map3dButton เมื่อกดปุ่ม "ดู 3 มิติ" เท่านั้น — ไม่เรนเดอร์ฝั่งเซิร์ฟเวอร์ ไม่เพิ่ม JS ของหน้าแขกตอนเปิด) =====
// แบบ 3 ที่บอสอนุมัติ (persp3d): ฉากจาก lib/seatingMap3d.ts + ตัวขับ engine.ts ; ส่วนนี้ = ปุ่ม/คำอธิบายสี/ข้อความ (React)
// - ปุ่มข้าง: ซูมเข้า/ออก · หมุนซ้าย/ขวา 45° · "หันกลับ" (โผล่เมื่อหมุนไปเกิน 20°)
// - แถบล่าง: "โต๊ะของคุณ" (หน้าแขก + มีโต๊ะเท่านั้น) · "มุมบน" · "มุมเอียง"
// - คำอธิบายสี: จอกว้าง ≥ 1180px = แถบข้างแผนที่ ; จอแคบกว่า (มือถือ/iPad) = แผงเปิดปิด (ปุ่ม "คำอธิบายสี")
// - สร้างฉาก + ต่อ DOM 3 มิติ หลังจากกรอบ + "กำลังเปิดผัง 3 มิติ" ขึ้นจอแล้วเสมอ (ไม่ทำตอน render → กดปุ่มแล้วเห็นผลในเฟรมแรก แม้มือถือช้า
//   — ต่อ DOM ฉากงานจริงยังใช้ ~0.3 วิ ที่ CPU ช้าลง 4 เท่า แม้มีฉากในแคชแล้ว)
//   ฉากที่สร้างแล้วเก็บไว้ต่อผังชุดเดิม (หน้าแขก: WeakMap ตามออบเจกต์ map ; หลังร้าน: ช่องเดียว = ผังล่าสุด) → ปิดแล้วเปิดใหม่ไม่ต้องสร้างซ้ำ ;
//   ผังเปลี่ยน = ออบเจกต์ใหม่ = สร้างใหม่
// - ข้อความบนจอเป็นภาษาไทยล้วน (หน้าแขกห้ามคำอังกฤษ — ชุดทดสอบ map3d ตรวจ)
// - หลังร้านเปิดในทิศเดียวกับผัง 2 มิติของหลังร้าน (ตัวแก้ผัง/แท็บผัง/หน้าจัดที่นั่ง วาดแบบไม่หมุน) ; หน้าแขก = view_rot ของผัง
// - error ตอนสร้างฉาก → onError ; error ใน render → ErrorBoundary ของ Map3dButton ; ตอนทำงาน (เฟรม/นิ้ว) → onError
// - 08/12/2569 บอสสั่ง "ผังของแขกให้โชว์เป็น 3D เท่านั้นครับ ไม่ต้องมีปุ่มกดเปลี่ยนรูปแบบ" → variant="inline" = ผังในหน้าแขก
//   (GuestMap3d.tsx เป็นตัววาง ; กรอบเต็มจอของปุ่ม "ดู 3 มิติ" เหลือแต่หลังร้าน — variant ไม่ส่ง = แบบเดิมทุกอย่าง) ต่างกัน:
//   · ไม่ดึงโฟกัสไปที่ผังตอนเปิด (หน้าไม่กระโดด) ; คำอธิบายสี = แผงเปิดปิดทุกความกว้าง (กล่องผังกว้างแค่ ~720px บนคอมพิวเตอร์)
//   · รอกล่องเข้าใกล้จอ (≤ 300px) ก่อนสร้างฉาก/ต่อ DOM — ผังทั้งหมดใต้ช่องค้นหาไม่กินเครื่องตอนแขกยังพิมพ์ชื่อ
//   · คำแนะนำนิ้ว: นับเวลาเมื่อกล่องเห็นบนจอครึ่งหนึ่งแล้ว (เดิม 4 วิ นับตั้งแต่เปิด — ผังที่อยู่ล่างจอหมดเวลาก่อนแขกเลื่อนมาเห็น) ; แตะผัง = หายทันที
//   · แถบล่าง: "โต๊ะของคุณ" · "ทั้งผัง" (กลับไปเห็นทั้งงาน — แทนปุ่ม "ดูผังทั้งหมด" ของผัง 2 มิติ) · "มุมบน" (กดซ้ำ = กลับมุมเอียง)
//   · landmark (ปุ่ม "อยู่ตรงไหน") ส่งต่อให้ตัวขับ — เปลี่ยนจุดไม่สร้างฉากใหม่ ; ฉากสร้างใหม่เมื่อ source เปลี่ยน (โต๊ะ/ที่นั่ง/ผัง) — ตัวขับเดิมถูกทำลาย
//   · onBuild = ก่อนสร้างฉาก/ต่อ DOM ; onFirstFrame = วาดเฟรมแรกแล้ว (ตัวกันหน้าเว็บดับซ้ำของหน้าแขก)
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ITEM_CATALOG } from '@/lib/seatingItems'
import { chairRadius, chairSlots } from '@/lib/seatingChairs'
import { buildScene3d, floorSwatches, legendRows, type Map3dDeps, type Map3dInput, type Scene3d } from '@/lib/seatingMap3d'
import { createEngine, type Engine, type EngineView } from './engine'
import { M3D_CSS } from './styles'
import type { Map3dHeading, Map3dSource } from './types'

const DEPS: Map3dDeps = { catalog: ITEM_CATALOG, chairSlots, chairRadius }

function toInput(s: Map3dSource): Map3dInput {
  if (s.kind === 'guest') {
    return {
      room: s.map.room, viewRot: s.map.view_rot, items: s.map.items, mode: 'guest',
      highlightId: s.highlightId, highlightLabel: s.highlightLabel ?? null, chairs: s.chairs ?? null, mates: s.mates ?? null,
    }
  }
  // หลังร้าน: ทิศเดียวกับผัง 2 มิติที่ทีมงานดูอยู่ (viewRotation 0 ทุกหน้า) — อยากให้หันแบบแขก เปลี่ยนเป็น s.doc.view_rot
  return { room: s.doc.room, viewRot: 0, items: s.doc.items, mode: 'staff' }
}

/**
 * ฉากที่สร้างแล้ว — หน้าแขก: ต่อออบเจกต์ map (+ ค่าที่ใช้สร้าง) เก็บแค่ชุดล่าสุดต่อออบเจกต์
 * หลังร้าน: ช่องเดียว (ผังล่าสุดที่เปิด) — ตัวแก้ผังส่ง doc ตัวจริงที่ประวัติย้อนกลับเก็บไว้ถึง 200 ชุด ;
 *   ผูกฉากไว้กับ doc แต่ละชุด (WeakMap) = ฉากเก่าทุกชุดที่เคยเปิดค้างในหน่วยความจำตามประวัติ (งานจริง ~0.7 MB ต่อฉาก)
 */
const SCENES = new WeakMap<object, { key: string; scene: Scene3d }>()
let STAFF: { doc: object; scene: Scene3d } | null = null
/** เนื้อหาของเพื่อนร่วมโต๊ะ (ชื่อ + เก้าอี้) — ใช้เป็นกุญแจฉาก/เมโม */
export function mateKey(mates: readonly { name: string; chairs: readonly { key: string; label: string }[] }[] | null | undefined): string {
  return (mates ?? []).map(m => m.name + ':' + m.chairs.map(c => c.key + '=' + c.label).join(',')).join('|')
}
function guestKey(s: Extract<Map3dSource, { kind: 'guest' }>): string {
  const ch = (s.chairs ?? []).map(c => c.key + '=' + c.label).join(',')
  return JSON.stringify(['g', s.highlightId, s.highlightLabel ?? '', ch, mateKey(s.mates)])
}
function sceneFor(s: Map3dSource): Scene3d {
  if (s.kind === 'staff') {
    if (STAFF && STAFF.doc === s.doc) return STAFF.scene
    const scene = buildScene3d(toInput(s), DEPS)
    STAFF = { doc: s.doc, scene }
    return scene
  }
  const key = guestKey(s)
  const hit = SCENES.get(s.map)
  if (hit && hit.key === key) return hit.scene
  const scene = buildScene3d(toInput(s), DEPS)
  SCENES.set(s.map, { key, scene })
  return scene
}

const NARROW_Q = '(max-width: 1179px)'
const isNarrow = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(NARROW_Q).matches

const SVG = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', 'aria-hidden': true, focusable: false } as const
const IconX = () => (<svg {...SVG} strokeWidth={2.4}><path d="M6 6l12 12M18 6L6 18" /></svg>)

interface ViewerProps {
  source: Map3dSource
  onError: (e: unknown) => void
  onHeading?: (h: Map3dHeading) => void
  /** 'inline' = ผังในหน้าแขก (ดูหัวไฟล์) ; ไม่ส่ง = กรอบเต็มจอของปุ่ม "ดู 3 มิติ" */
  variant?: 'modal' | 'inline'
  /** ปุ่ม "อยู่ตรงไหน" ที่เลือกอยู่ (ผังในหน้า) */
  landmark?: string | null
  /** ก่อนสร้างฉาก/ต่อ DOM 3 มิติ */
  onBuild?: () => void
  /** วาดเฟรมแรกของฉากแล้ว */
  onFirstFrame?: () => void
  /** ชื่อผังสำหรับโปรแกรมอ่านหน้าจอ (ผังในหน้า: "ผังสถานที่จัดงาน เน้นโต๊ะ A21") */
  ariaLabel?: string
}

const LOADING_TEXT = 'กำลังเปิดผัง 3 มิติ'

export default function Map3dViewer({ source, onError, onHeading, variant = 'modal', landmark = null, onBuild, onFirstFrame, ariaLabel }: ViewerProps) {
  const inline = variant === 'inline'
  const [built, setBuilt] = useState<{ src: Map3dSource; scene: Scene3d } | null>(null)
  // ผังในหน้า: สร้างฉากเมื่อกล่องเข้าใกล้จอ (กรอบเต็มจอ = ทันที)
  const [near, setNear] = useState(!inline)
  const holdRef = useRef<HTMLDivElement>(null)
  const errRef = useRef(onError)
  errRef.current = onError
  const buildRef = useRef(onBuild)
  buildRef.current = onBuild
  const ready = !!built && built.src === source
  useEffect(() => {
    if (near) return
    const el = holdRef.current
    if (!el || typeof IntersectionObserver !== 'function') { setNear(true); return }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) setNear(true) }, { rootMargin: '300px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  // ยังไม่มีฉาก (หรือ source เปลี่ยน): รอให้กรอบ + ข้อความกำลังเปิดขึ้นจอก่อน (rAF → setTimeout) แล้วจึงสร้าง ; สำรอง 150ms กันแท็บที่ไม่วาด rAF
  useEffect(() => {
    if (ready || !near) return
    let done = false, t1: ReturnType<typeof setTimeout> | undefined
    const go = (): void => {
      if (done) return
      done = true
      try {
        buildRef.current?.()
        setBuilt({ src: source, scene: sceneFor(source) })
      } catch (e) { errRef.current(e) }
    }
    const raf = requestAnimationFrame(() => { t1 = setTimeout(go, 0) })
    const t2 = setTimeout(go, 150)
    return () => { done = true; cancelAnimationFrame(raf); clearTimeout(t1); clearTimeout(t2) }
  }, [ready, near, source])
  if (!built || !ready) {
    // ผังในหน้า: ไม่กันนิ้ว (ปัดผ่านกล่องที่ยังโหลดอยู่ = เลื่อนหน้าได้)
    return <div ref={holdRef} className={'flex flex-1 items-center justify-center bg-[#FAF7F3] text-[15px] text-[#5E5245]' + (inline ? '' : ' touch-none')} role="status">{LOADING_TEXT}</div>
  }
  return (
    <Map3dScene
      scene={built.scene} guest={source.kind === 'guest'} inline={inline} landmark={landmark}
      onError={onError} onHeading={onHeading} onFirstFrame={onFirstFrame} ariaLabel={ariaLabel}
    />
  )
}

interface SceneProps {
  scene: Scene3d
  guest: boolean
  inline: boolean
  landmark: string | null
  onError: (e: unknown) => void
  onHeading?: (h: Map3dHeading) => void
  onFirstFrame?: () => void
  ariaLabel?: string
}

function Map3dScene({ scene, guest, inline, landmark, onError, onHeading, onFirstFrame, ariaLabel }: SceneProps) {
  const legend = useMemo(() => ({ rows: legendRows().filter(r => scene.hl || !r.text.startsWith('โต๊ะของคุณ')), floor: floorSwatches() }), [scene])
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const worldRef = useRef<HTMLDivElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const legBtnRef = useRef<HTMLButtonElement>(null)
  const legCloseRef = useRef<HTMLButtonElement>(null)
  const engRef = useRef<Engine | null>(null)
  const errRef = useRef(onError)
  errRef.current = onError
  const headRef = useRef(onHeading)
  headRef.current = onHeading
  const frameRef = useRef(onFirstFrame)
  frameRef.current = onFirstFrame
  const lmRef = useRef(landmark)
  lmRef.current = landmark
  // ผังในหน้า: คำอธิบายสีเป็นแผงเปิดปิดลอยทับทุกความกว้าง
  const narrow = (): boolean => inline || isNarrow()
  const [view, setView] = useState<EngineView>({ top: false, rotated: false })
  const [legOpen, setLegOpen] = useState(() => !narrow())
  const legOpenRef = useRef(legOpen)
  legOpenRef.current = legOpen
  const [hint, setHint] = useState(true)
  // ผังในหน้า: เริ่มนับเวลาคำแนะนำเมื่อกล่องผังเห็นบนจออย่างน้อยครึ่งหนึ่ง ; กรอบเต็มจอ = เห็นทันที
  const [seen, setSeen] = useState(!inline)
  const [info, setInfo] = useState<string | null>(null)
  const touch = useMemo(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches, [])
  const srId = useId()

  useLayoutEffect(() => {
    const stage = stageRef.current, world = worldRef.current, labels = labelsRef.current, root = rootRef.current
    if (!stage || !world || !labels || !root) return
    let eng: Engine | null = null
    try {
      eng = createEngine({
        stage, world, labels, scene, hudRoot: root,
        legendOver: () => legOpenRef.current && narrow(),
        onView: v => setView(p => (p.top === v.top && p.rotated === v.rotated ? p : v)),
        onTap: t => setInfo(t),
        onInteract: () => setHint(false),
        onError: e => errRef.current(e),
        inline,
        landmark: lmRef.current,
        onFirstFrame: () => frameRef.current?.(),
      })
    } catch (e) {
      errRef.current(e)
      return
    }
    engRef.current = eng
    // กรอบเต็มจอ: โฟกัสที่ผัง (คีย์บอร์ดใช้ได้ทันที) ; ผังในหน้า: ไม่ดึงโฟกัส (หน้าไม่กระโดด — แขกกด Tab/คลิกเองได้)
    if (!inline) stage.focus({ preventScroll: true })
    return () => { eng?.destroy(); engRef.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- inline คงที่ตลอดอายุของผัง
  }, [scene])

  // ปุ่ม "อยู่ตรงไหน" เปลี่ยน → ตัวขับเน้นจุดใหม่ + ขยับกล้อง (ค่าเดิม = ไม่ทำอะไร — ตอนเปิดส่งไปกับ createEngine แล้ว)
  useEffect(() => { engRef.current?.setLandmark(landmark ?? null) }, [landmark])

  // ผังในหน้า: กล่องเห็นบนจอครึ่งหนึ่ง = แขกเห็นคำแนะนำแล้ว เริ่มนับเวลา
  useEffect(() => {
    if (seen) return
    const el = rootRef.current
    if (!el || typeof IntersectionObserver !== 'function') { setSeen(true); return }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) setSeen(true) }, { threshold: 0.5 })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])

  // คำแนะนำหายเองใน 4 วินาที (ผังในหน้า 6 วินาทีหลังเห็นบนจอ) หรือเมื่อแตะแผนที่
  useEffect(() => {
    if (!hint || !seen) return
    const t = setTimeout(() => setHint(false), inline ? 6000 : 4000)
    return () => clearTimeout(t)
  }, [hint, seen, inline])

  // ปุ่ม/แผงบนแผนที่เปลี่ยน → ป้ายหลบใหม่
  useLayoutEffect(() => { engRef.current?.hudChanged() }, [legOpen, hint, info, view.rotated])

  // หัวจอ: "มองจากทางเข้า" เฉพาะตอนทิศเริ่มต้นมองจากทางเข้าจริง และยังไม่หมุนออกไป
  useEffect(() => { headRef.current?.({ fromGate: scene.fromGate, rotated: view.rotated }) }, [scene, view.rotated])

  const eng = (): Engine | null => engRef.current
  const setLegend = (open: boolean): void => {
    setLegOpen(open)
    requestAnimationFrame(() => {
      if (open && narrow()) legCloseRef.current?.focus({ preventScroll: true })
      else if (!open) legBtnRef.current?.focus({ preventScroll: true })
    })
  }
  const hl = scene.hl
  const srText = hl
    ? (hl.codeText ? 'โต๊ะของคุณคือ ' + hl.codeText : hl.title) + ' มีกรอบสีแดงขาวและหมุดสีแดงในแผนผัง ใช้ปุ่ม "โต๊ะของคุณ" เพื่อซูมไปที่โต๊ะ' + (inline ? ' และปุ่ม "ทั้งผัง" เพื่อดูทั้งงาน' : '')
    : inline ? 'ใช้ปุ่มซูม หมุน ทั้งผัง และมุมบน เพื่อดูแผนผัง' : 'ใช้ปุ่มซูม หมุน มุมบน และมุมเอียง เพื่อดูแผนผัง'
  const hintText = touch
    ? 'นิ้วเดียว = เลื่อน · สองนิ้ว = ซูม/หมุน · สองนิ้วลากขึ้นลง = เอียง'
    : inline ? 'ลากเมาส์ = เลื่อน · คลิกขวาลาก = หมุน/เอียง · ปุ่ม + − = ซูม' : 'ลากเมาส์ = เลื่อน · คลิกขวาลาก = หมุน/เอียง · ล้อเมาส์ = ซูม'

  return (
    <div className={inline ? 'm3d-v inl' : 'm3d-v'} ref={rootRef}>
      <style>{M3D_CSS}</style>
      <div className="m3d-wrap">
        <aside className="m3d-legend" id={srId + 'leg'} aria-label="คำอธิบายสี" hidden={!legOpen} data-hud="">
          <div className="hd">
            <h2>คำอธิบายสี</h2>
            <button ref={legCloseRef} className="m3d-btn close" type="button" aria-label="ปิดคำอธิบายสี" onClick={() => setLegend(false)}>
              <IconX />
            </button>
          </div>
          <ul>
            {legend.rows.map(r => (
              <li key={r.text}>
                <span className="ico" dangerouslySetInnerHTML={{ __html: r.svg }} />
                <span>{r.text}</span>
                {r.mk && <i className={'m3d-mk ' + r.mk.cls} style={{ ['--mc' as string]: r.mk.color } as CSSProperties} aria-hidden="true" />}
              </li>
            ))}
          </ul>
          <h3>พื้น</h3>
          <div className="floor">
            {legend.floor.map(f => (
              <div key={f.text}>
                <span className="ico" dangerouslySetInnerHTML={{ __html: f.svg }} />
                {f.text}
              </div>
            ))}
          </div>
          <p className="note">ซูมออก = เห็นหลังคาอาคาร · ซูมเข้า = ตัดหลังคาออกให้เห็นโต๊ะข้างใน{scene.fromGate ? ' · ภาพเริ่มต้นหันแบบมองจากทางเข้า' : ''}</p>
        </aside>
        <div
          ref={stageRef}
          className="m3d-stage"
          tabIndex={0}
          role="application"
          aria-roledescription="แผนผัง 3 มิติ"
          aria-label={inline && ariaLabel ? ariaLabel + ' แบบ 3 มิติ' : 'แผนผังสถานที่จัดงานแบบ 3 มิติ'}
          aria-describedby={srId}
        >
          <div ref={worldRef} className="m3d-world" />
          <div ref={labelsRef} className="m3d-labels" aria-hidden="true" />
          {!legOpen && (
            <button ref={legBtnRef} className="m3d-btn m3d-legbtn" type="button" aria-controls={srId + 'leg'} aria-expanded="false" data-hud="" onClick={() => setLegend(true)}>
              คำอธิบายสี
            </button>
          )}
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
            <button className="m3d-btn m3d-home" type="button" hidden={!view.rotated} aria-label={scene.fromGate ? 'หันกลับ มองจากทางเข้า' : 'หันกลับทิศเริ่มต้น'} onClick={() => eng()?.home()}>
              <svg {...SVG} strokeWidth={2.2} strokeLinejoin="round"><path d="M12 3v11" /><path d="M7.5 9.5L12 14l4.5-4.5" /><path d="M5 20h14" /></svg>
              หันกลับ
            </button>
          </div>
          <div className="m3d-hint" hidden={!hint || !!info} data-hud="">
            {hintText}
          </div>
          <div className="m3d-info" hidden={!info} data-hud="" aria-live="polite">
            <span>{info}</span>
            <button className="m3d-btn" type="button" aria-label="ปิดข้อความ" onClick={() => { setInfo(null); stageRef.current?.focus({ preventScroll: true }) }}>
              <IconX />
            </button>
          </div>
          <p className="m3d-sr" id={srId}>{srText}</p>
        </div>
      </div>
      <nav className="m3d-bar" aria-label="มุมมองแผนผัง">
        {guest && hl && (
          <button className="m3d-btn red" type="button" onClick={() => eng()?.mine()}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" /></svg>
            โต๊ะของคุณ
          </button>
        )}
        {inline && (
          <button className="m3d-btn" type="button" onClick={() => eng()?.tilt()}>
            <svg {...SVG} strokeWidth={2} strokeLinejoin="round"><path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" /></svg>
            ทั้งผัง
          </button>
        )}
        <button className="m3d-btn" type="button" aria-pressed={view.top} onClick={() => (inline && view.top ? eng()?.tilt() : eng()?.top())}>
          <svg {...SVG} strokeWidth={2}><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 12h16M12 4v16" /></svg>
          มุมบน
        </button>
        {!inline && (
          <button className="m3d-btn" type="button" aria-pressed={!view.top} onClick={() => eng()?.tilt()}>
            <svg {...SVG} strokeWidth={2} strokeLinejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" /></svg>
            มุมเอียง
          </button>
        )}
      </nav>
    </div>
  )
}
