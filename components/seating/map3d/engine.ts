// ===== ร้านผังงานแต่ง: ตัวขับผัง 3 มิติ (กล้อง / นิ้ว / เมาส์ / ป้ายบนจอ) — ต่อ DOM ของฉากจาก lib/seatingMap3d.ts =====
// ย้ายมาจากตัวอย่างที่บอสอนุมัติ (persp3d) ; React ดูแลปุ่ม/คำอธิบายสี ส่วนโลก 3 มิติ + ป้าย ตัวนี้แก้ DOM เองทั้งหมด (ไม่ re-render ทุกเฟรม)
// - นิ้วเดียว = เลื่อน · สองนิ้ว = ซูม + หมุน (บิดเกิน 12° จึงหมุน) · สองนิ้วลากขึ้น/ลงพร้อมกัน = เอียง (0–55°)
//   เมาส์: ลาก = เลื่อน · คลิกขวาลาก / Ctrl+ลาก = หมุน/เอียง · ล้อเมาส์ = ซูม ; คีย์บอร์ด: ลูกศร เลื่อน · Shift+ลูกศร หมุน/เอียง · + − ซูม
// - ทำงานเฉพาะตอนมีอะไรเปลี่ยน (requestAnimationFrame ทีละเฟรมเมื่อ invalidate) — ว่าง = ไม่ทำอะไรเลย ไม่มีแอนิเมชันค้าง
// - error ระหว่างทำงาน → onError (ตัวเปิดปิดผังแสดง "เปิดแบบ 3 มิติไม่ได้" แล้วปิด — หน้า 2 มิติไม่พัง)
// - destroy(): ถอดตัวฟังทุกตัว ยกเลิกเฟรม/ตัวจับเวลา ล้าง DOM ของฉาก
// - 07/12/2569 นิ้วค้าง (เหตุการณ์ปล่อยนิ้วหาย — แบบที่บอสเจอบนผัง 2 มิติของ iPhone): ตอนนิ้วใหม่ลง (touchstart) และหลังยกนิ้ว (touchend/cancel)
//   เทียบนิ้วที่เก็บไว้กับรายชื่อนิ้วจริงบนจอ (TouchEvent.touches ทั้งหน้า) ด้วยตัวจับคู่ชุดเดียวกับผัง 2 มิติ (judgeTouchList) — ไม่มีคู่ = ทิ้ง
//   (เดิมนิ้วค้าง 1 นิ้ว = ลากนิ้วเดียวกลายเป็นซูม/หมุนรอบจุดค้าง ; ค้าง 2 นิ้ว = เลื่อนไม่ได้จนปิดผัง)
//   รุ่นของรายชื่อนับต่อรายงานนิ้วของเครื่อง (TouchEvent ที่เวลาเท่ากัน = รายงานเดียว — เบราว์เซอร์แยกส่งตามชิ้นที่นิ้วแตะ) ;
//   ตัดสินหลัง touchend ด้วยตำแหน่งนิ้ว ณ เวลานั้น — ชุดทดสอบรันตัวนี้จริงบน DOM ปลอม (tools/seat-tests/map3d-engine.test.mjs)
import {
  clampState, cullOff, defYaw, fitAllZ, hiddenSides, layoutLabels, levelsFor, mineCam, openCam, perspOf, pickLevel, project, roofCss,
  safePad, tiltCam, topCam, unproject, viewModes, xrayBuildings, yawOff, zMaxFor,
  type Box, type Cam, type FitCtx, type Frame, type LabelRt, type MineRt, type Scene3d,
} from '@/lib/seatingMap3d'
import { judgeTouchList, type TouchPt } from '@/lib/seatingPanZoomCore'

const RAD = Math.PI / 180
const r3 = (n: number): number => Math.round(n * 1000) / 1000

export interface EngineView { top: boolean; rotated: boolean }
export interface EngineOpts {
  stage: HTMLElement
  world: HTMLElement
  labels: HTMLElement
  scene: Scene3d
  /** แผงคำอธิบายสีลอยทับแผนที่อยู่ไหม (จอแคบ + เปิดแผงอยู่) — ใช้เผื่อที่ตอนจัดกล้อง */
  legendOver: () => boolean
  /** กล่องที่มีปุ่ม/แผงบนแผนที่ ([data-hud]) — ป้ายหลบ ; ไม่ใส่ = ใน stage */
  hudRoot?: HTMLElement
  onView: (v: EngineView) => void
  onTap: (text: string | null) => void
  onInteract: () => void
  onError: (e: unknown) => void
}
export interface Engine {
  zoomBy(f: number): void
  rotateBy(deg: number): void
  home(): void
  top(): void
  tilt(): void
  mine(): void
  /** ปุ่ม/แผงบนแผนที่เปลี่ยน (เปิดปิดคำอธิบายสี/ข้อความ) → คำนวณที่หลบของป้ายใหม่ */
  hudChanged(): void
  destroy(): void
}

// ขนาดรหัสโต๊ะตามการซูม (12 → 18 px) เปลี่ยนเป็นขั้น มีช่วงกันกระพริบ
const CS_STEPS: [number, number][] = [[0, 12], [15, 13], [22, 14], [31, 16], [45, 18]]
const csFor = (Z: number): number => { let k = 0; for (let i = 0; i < CS_STEPS.length; i++) if (Z >= CS_STEPS[i][0]) k = i; return k }

/** tv = จำนวน TouchEvent ที่เห็นแล้วตอนนิ้วนี้ลง (นิ้วที่ลงก่อน TouchEvent ครั้งก่อน = นิ้วเก่า จับคู่กับนิ้วที่เพิ่งวางไม่ได้) */
type Ptr = { x: number; y: number; type: string; btn: number; mod: boolean; mv?: number; tv: number }
type Gest =
  | { kind: 'orbit'; x0: number; y0: number; s0: Cam }
  | { kind: 'pan'; g0: { x: number; y: number } | null }
  | { kind: 'two'; mode: '?' | 'tilt' | 'pinch'; a0: { x: number; y: number }; b0: { x: number; y: number }; d0: number; ang0: number; s0: Cam; g0: { x: number; y: number } | null; twist: number }

interface LbEl extends LabelRt { el: HTMLElement; tf: string; shown: boolean }
interface MineEl extends MineRt { el: HTMLElement; pill: HTMLElement; lead: MineRt['lead']; leadEl: HTMLElement; dotEl: HTMLElement; tf: [string, string, string]; shown: boolean; edgeNow: boolean }

export function createEngine(o: EngineOpts): Engine {
  const { stage, world, labels: labelsEl, scene } = o
  let dead = false
  const fail = (e: unknown): void => { if (dead) return; dead = true; try { o.onError(e) } catch { /* ไม่มีที่แจ้งต่อ */ } }
  const guard = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A): void => { if (dead) return; try { fn(...a) } catch (e) { fail(e) } }

  // ----- สร้าง DOM ของฉาก -----
  world.innerHTML = scene.worldHtml
  const style = document.createElement('style')
  style.textContent = roofCss(scene, '.m3d-world')
  stage.appendChild(style)
  const paintEls = new Map<number, Element>()
  for (const el of Array.from(world.querySelectorAll('[data-pz]'))) paintEls.set(Number(el.getAttribute('data-pz')), el)
  const PAINTS = scene.paints.map(p => ({ ...p, flip: false, el: paintEls.get(p.id) ?? null }))
  const TCODES = Array.from(world.querySelectorAll<HTMLElement>('.tcode'))
  const groupEls = new Map<number, HTMLElement>()
  for (const el of Array.from(world.querySelectorAll<HTMLElement>(':scope > b.g[data-i]'))) groupEls.set(Number(el.getAttribute('data-i')), el)
  const CULL = scene.cull.map(c => ({ c, el: groupEls.get(c.i) ?? null, off: false }))

  // ----- ป้าย -----
  const LB: LbEl[] = []
  let MINE: MineEl | null = null
  {
    const frag = document.createDocumentFragment()
    for (const s of scene.labels) {
      const el = document.createElement('div')
      if (s.kind === 'gate') {
        el.className = 'm3d-pin gate'
        const pill = document.createElement('div'); pill.className = 'pill'; pill.textContent = s.text
        const stem = document.createElement('div'); stem.className = 'stem'
        const dot = document.createElement('div'); dot.className = 'dot'
        el.append(pill, stem, dot)
      } else {
        el.className = 'm3d-lb ' + s.kind
        if ((s.kind === 'obj' || s.kind === 'bld') && s.mk) {
          const mk = document.createElement('i')
          mk.className = 'm3d-mk ' + s.mk
          mk.style.setProperty('--mc', s.mc || '#6F6358')
          el.appendChild(mk)
        }
        el.appendChild(document.createTextNode(s.text))
      }
      frag.appendChild(el)
      LB.push({ spec: s, el, w: 0, h: 0, on: false, x: 0, y: 0, alt: -1, tf: '', shown: false })
    }
    if (scene.hl) {
      const el = document.createElement('div')
      el.className = 'm3d-pin mine'
      const pill = document.createElement('div'); pill.className = 'pill'
      pill.appendChild(document.createTextNode(scene.hl.title))
      if (scene.hl.codeText) { const b = document.createElement('b'); b.textContent = scene.hl.codeText; pill.appendChild(b) }
      const lead = document.createElement('i'); lead.className = 'lead'
      const dot = document.createElement('i'); dot.className = 'dot'
      el.append(pill, lead, dot)
      frag.appendChild(el)
      MINE = { el, pill, leadEl: lead, dotEl: dot, w: 0, h: 0, on: false, cand: -1, edge: false, px: 0, py: 0, lead: null, dot: null, tf: ['', '', ''], shown: false, edgeNow: false }
    }
    labelsEl.textContent = ''
    labelsEl.appendChild(frag)
  }
  function measureLabels(codesOnly = false): void {
    for (const l of LB) { if (codesOnly && l.spec.kind !== 'code') continue; l.w = l.el.offsetWidth; l.h = l.el.offsetHeight }
    if (MINE && !codesOnly) { MINE.w = MINE.pill.offsetWidth; MINE.h = MINE.pill.offsetHeight }
  }

  // ----- กล้อง -----
  const W = scene.W, D = scene.D
  let VW = 1, VH = 1
  let rect = stage.getBoundingClientRect()
  const frame = (): Frame => ({ vw: VW, vh: VH, W, D })
  const ctx = (): FitCtx => ({ vw: VW, vh: VH, W, D, pad: safePad(VW, o.legendOver()), viewRot: scene.viewRot })
  const DPR = Math.max(1, Math.min(3, window.devicePixelRatio || 1))
  const LEVELS = levelsFor(DPR)
  const Z_MAX = zMaxFor(LEVELS)
  let ZFIT = 6
  const minZ = (): number => ZFIT * 0.95 // ซูมออกสุด = เห็นทั้งงาน (ไม่เล็กเป็นจุด)
  const S: Cam = { tx: W / 2, ty: D / 2, Z: 10, yaw: scene.viewRot + 15, tilt: 50 }
  let BAKE = 12
  const clamp = (st: Cam): Cam => clampState(st, frame(), minZ(), Z_MAX)
  function resize(): void {
    rect = stage.getBoundingClientRect()
    VW = Math.max(1, rect.width); VH = Math.max(1, rect.height)
  }

  let roofOn = false, lod0 = false, csIdx = -1, lastP = ''
  let XR = new Set<number>()
  const sideCls: Record<string, boolean> = {}
  let lastView = ''
  const setCls = (c: string, v: boolean): void => { if (v !== world.classList.contains(c)) world.classList.toggle(c, v) }
  let HUD: Box[] | null = null
  function hudRects(): Box[] {
    if (HUD) return HUD
    const sr = stage.getBoundingClientRect()
    HUD = Array.from((o.hudRoot || stage).querySelectorAll<HTMLElement>('[data-hud]'))
      .filter(el => !el.hidden && el.offsetParent !== null)
      .map(el => { const r = el.getBoundingClientRect(); return { x0: r.left - sr.left - 4, y0: r.top - sr.top - 4, x1: r.right - sr.left + 4, y1: r.bottom - sr.top + 4 } })
      .filter(r => r.x1 > 0 && r.x0 < VW && r.y1 > 0 && r.y0 < VH)
    return HUD
  }

  function applyCamera(): void {
    const f = frame()
    const Pv = perspOf(S, f), s = S.Z / BAKE
    const pv = r3(Pv) + 'px'
    if (pv !== lastP) { stage.style.perspective = pv; lastP = pv }
    world.style.transform = 'scale3d(' + r3(s) + ',' + r3(s) + ',' + r3(s) + ') rotateX(' + r3(S.tilt) + 'deg) rotateZ(' + r3(S.yaw) + 'deg) translate3d(' + r3(-S.tx * BAKE) + 'px,' + r3(-S.ty * BAKE) + 'px,0)'
    const m = viewModes(S, f, { roof: roofOn, lod0 })
    roofOn = m.roof; lod0 = m.lod0
    setCls('rf', roofOn); setCls('cut', m.cut); setCls('lod0', lod0)
    const xr = xrayBuildings(scene, S, f, Pv, roofOn, XR)
    XR.forEach(i => { if (!xr.has(i)) setCls('x' + i, false) })
    xr.forEach(i => { if (!XR.has(i)) setCls('x' + i, true) })
    XR = xr
    const hs = hiddenSides(S.yaw)
    for (const [k, v] of [['hN', hs.N], ['hS', hs.S], ['hW', hs.W], ['hE', hs.E]] as [string, boolean][]) if (sideCls[k] !== v) { sideCls[k] = v; setCls(k, v) }
    const off = cullOff(scene.cull, S, f, Pv)
    for (let k = 0; k < CULL.length; k++) {
      const c = CULL[k]
      if (c.el && off[k] !== c.off) { c.off = off[k]; c.el.classList.toggle('off', c.off) }
    }
    const k1 = csFor(S.Z * 1.06), k2 = csFor(S.Z / 1.06)
    if (csIdx < 0 || (k1 === k2 && k1 !== csIdx)) { csIdx = csFor(S.Z); labelsEl.style.setProperty('--cs', CS_STEPS[csIdx][1] + 'px'); measureLabels(true) }
    const v: EngineView = { top: S.tilt < 4, rotated: yawOff(S.yaw, scene.viewRot, VW) >= 20 }
    const vk = (v.top ? 1 : 0) + ':' + (v.rotated ? 1 : 0)
    if (vk !== lastView) { lastView = vk; o.onView(v) }
    placeLabels(Pv)
  }
  function placeLabels(Pv: number): void {
    layoutLabels(scene, LB, MINE, { st: S, f: frame(), Pv, roofOn, lod0, xray: XR, hud: hudRects() })
    for (const l of LB) {
      if (l.on) {
        const tf = 'translate3d(' + Math.round(l.x) + 'px,' + Math.round(l.y) + 'px,0)'
        if (tf !== l.tf) { l.el.style.transform = tf; l.tf = tf }
      }
      if (l.on !== l.shown) { l.shown = l.on; l.el.classList.toggle('on', l.on) }
    }
    const m = MINE
    if (m) {
      if (m.edge !== m.edgeNow) { m.edgeNow = m.edge; m.el.classList.toggle('edge', m.edge) }
      if (m.lead) {
        const t1 = 'translate3d(' + Math.round(m.lead.x) + 'px,' + Math.round(m.lead.y - 2.5) + 'px,0) rotate(' + r3(m.lead.ang) + 'deg)'
        const lw = Math.round(m.lead.len) + 'px'
        if (t1 !== m.tf[1] || lw !== m.leadEl.style.width) { m.leadEl.style.transform = t1; m.leadEl.style.width = lw; m.tf[1] = t1 }
      }
      if (m.dot) {
        const t2 = 'translate3d(' + Math.round(m.dot.x - 7) + 'px,' + Math.round(m.dot.y - 7) + 'px,0)'
        if (t2 !== m.tf[2]) { m.dotEl.style.transform = t2; m.tf[2] = t2 }
      }
      const t0 = 'translate3d(' + Math.round(m.px) + 'px,' + Math.round(m.py) + 'px,0)'
      if (t0 !== m.tf[0]) { m.pill.style.transform = t0; m.tf[0] = t0 }
      if (!m.shown) { m.shown = true; m.el.classList.add('on') }
    }
  }

  // ----- วาดใหม่ / แอนิเมชันตอบสนองปุ่ม -----
  let dirty = false, raf = 0
  let tween: { a: Cam; b: Cam; t0: number; ms: number } | null = null
  const RM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const invalidate = (): void => { if (!dirty && !dead) { dirty = true; raf = requestAnimationFrame(onFrame) } }
  const onFrame = guard((t: number): void => {
    dirty = false
    if (tween) {
      const k = Math.min(1, (t - tween.t0) / tween.ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
      for (const key of ['tx', 'ty', 'tilt', 'yaw'] as const) S[key] = tween.a[key] + (tween.b[key] - tween.a[key]) * e
      S.Z = Math.exp(Math.log(tween.a.Z) + (Math.log(tween.b.Z) - Math.log(tween.a.Z)) * e)
      if (k >= 1) { tween = null; settleSoon() } else { dirty = true; raf = requestAnimationFrame(onFrame) }
    }
    applyCamera()
  })
  function animateTo(b0: Partial<Cam>, ms?: number): void {
    const b = clamp({ ...S, ...b0 })
    const dy = ((b.yaw - S.yaw) % 360 + 540) % 360 - 180
    b.yaw = S.yaw + dy
    if (RM || ms === 0) { Object.assign(S, b); tween = null; invalidate(); settleSoon(); return }
    tween = { a: { ...S }, b, t0: performance.now(), ms: ms || 450 }
    invalidate()
  }
  let settleT: ReturnType<typeof setTimeout> | undefined
  /** หลังหยุดขยับ: วาดความคมระดับใหม่ (ถ้าข้ามระดับ) + กลับด้านตัวหนังสือบนพื้นให้อ่านได้ */
  function settleSoon(): void {
    clearTimeout(settleT)
    settleT = setTimeout(guard(() => {
      if (ptrs.size || tween) return
      const L = pickLevel(S.Z, BAKE, LEVELS)
      if (L !== BAKE) { BAKE = L; world.style.setProperty('--m', BAKE + 'px') }
      updateFlips(false)
      invalidate()
    }), 220)
  }
  /** ตัวหนังสือที่ทาบนพื้น/บนโต๊ะ: หมุนกลับ 180° เมื่อกลับหัวเมื่อเทียบกับกล้อง */
  function updateFlips(force: boolean): void {
    for (const p of PAINTS) {
      const c = Math.cos((p.ang + (p.flip ? 180 : 0) + S.yaw) * RAD)
      if (c < -0.2 || (force && c < 0)) {
        p.flip = !p.flip
        if (p.el) p.el.setAttribute('transform', 'translate(' + r3(p.x) + ' ' + r3(p.y) + ') rotate(' + r3(p.ang + (p.flip ? 180 : 0)) + ')')
      }
    }
    for (const el of TCODES) {
      const a = Number(el.getAttribute('data-a')) || 0, fl = el.classList.contains('fl')
      const c = Math.cos((a + (fl ? 180 : 0) + S.yaw) * RAD)
      if (c < -0.2 || (force && c < 0)) el.classList.toggle('fl', !fl)
    }
  }

  // ----- นิ้ว / เมาส์ (แบบแผนที่: นิ้วเดียว/ลากเมาส์ = เลื่อน) -----
  const ptrs = new Map<number, Ptr>()
  let gest: Gest | null = null, moved = 0, downT = 0, touched = false
  const interact = (): void => { if (!touched) { touched = true; o.onInteract() } }
  const loc = (p: { x: number; y: number }): [number, number] => [p.x - rect.left, p.y - rect.top]
  const un = (X: number, Y: number) => unproject(X, Y, S, frame())
  function anchorPan(g0: { x: number; y: number }, X: number, Y: number): void {
    for (let i = 0; i < 2; i++) { const g = un(X, Y); if (g) { S.tx += g0.x - g.x; S.ty += g0.y - g.y } }
  }
  function startGesture(): void {
    const pts = Array.from(ptrs.values())
    tween = null
    if (pts.length === 1) {
      const p = pts[0]
      const orbit = p.type === 'mouse' && (p.btn === 2 || p.btn === 1 || p.mod) // คลิกขวาลาก / Ctrl+ลาก = หมุน/เอียง
      gest = orbit ? { kind: 'orbit', x0: p.x, y0: p.y, s0: { ...S } } : { kind: 'pan', g0: un(...loc(p)) }
    } else if (pts.length >= 2) {
      const [a, b] = pts
      gest = {
        kind: 'two', mode: '?', a0: { x: a.x, y: a.y }, b0: { x: b.x, y: b.y }, d0: Math.max(10, Math.hypot(b.x - a.x, b.y - a.y)),
        ang0: Math.atan2(b.y - a.y, b.x - a.x), s0: { ...S }, g0: un((a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top), twist: 0,
      }
    }
  }
  const onDown = guard((e: PointerEvent): void => {
    const t = e.target as Element | null
    if (t && t.closest && t.closest('button, [data-hud]')) return
    rect = stage.getBoundingClientRect()
    try { stage.setPointerCapture(e.pointerId) } catch { /* นิ้วที่ปล่อยแล้ว */ }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType, btn: e.button, mod: e.ctrlKey || e.metaKey || e.altKey, tv: tver })
    if (ptrs.size === 1) { moved = 0; downT = performance.now() }
    stage.classList.add('drag')
    interact()
    startGesture()
    e.preventDefault()
  })
  const onMove = guard((e: PointerEvent): void => {
    const p = ptrs.get(e.pointerId)
    if (!p) return
    moved = Math.max(moved, Math.hypot(e.clientX - p.x, e.clientY - p.y) + (p.mv || 0))
    p.mv = moved; p.x = e.clientX; p.y = e.clientY
    if (!gest) return
    const pts = Array.from(ptrs.values())
    if (gest.kind === 'orbit') {
      S.yaw = gest.s0.yaw - (p.x - gest.x0) * 0.35
      S.tilt = gest.s0.tilt - (p.y - gest.y0) * 0.3
    } else if (gest.kind === 'pan') {
      if (gest.g0) anchorPan(gest.g0, ...loc(p))
    } else if (pts.length >= 2) {
      const g = gest
      const [a, b] = pts
      const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x)
      const ax = a.x - g.a0.x, ay = a.y - g.a0.y, bx = b.x - g.b0.x, by = b.y - g.b0.y
      if (g.mode === '?') { // ตัดสินใจหลังขยับ 10 px: สองนิ้วลากขึ้น/ลงพร้อมกัน = เอียง ; นอกนั้น = ซูม/หมุน/เลื่อน
        // เหตุการณ์ของแต่ละนิ้วมาแยกกัน → รอให้อีกนิ้วขยับด้วย (หรือนิ้วเดียวลากไกลจริง) ก่อนตัดสิน ไม่งั้นเอียงจะกลายเป็นซูม
        const ma = Math.hypot(ax, ay), mb = Math.hypot(bx, by)
        if (Math.max(ma, mb) > 10 && (Math.min(ma, mb) > 4 || Math.max(ma, mb) > 24)) {
          const vert = ay * by > 0 && Math.abs(ay) > 1.6 * Math.abs(ax) && Math.abs(by) > 1.6 * Math.abs(bx) && Math.min(Math.abs(ay), Math.abs(by)) > 6
          const side = Math.abs(Math.sin(g.ang0)) < 0.6
          g.mode = vert && side && Math.abs(d / g.d0 - 1) < 0.15 ? 'tilt' : 'pinch'
          g.a0 = { x: a.x, y: a.y }; g.b0 = { x: b.x, y: b.y }; g.d0 = Math.max(10, d); g.ang0 = ang
          g.s0 = { ...S }; g.g0 = un((a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top)
        }
      } else if (g.mode === 'tilt') {
        S.tilt = g.s0.tilt - ((ay + by) / 2) * 0.3
      } else {
        S.Z = Math.max(minZ(), Math.min(Z_MAX, g.s0.Z * d / g.d0))
        let da = (ang - g.ang0) / RAD
        da = ((da % 360) + 540) % 360 - 180
        if (!g.twist && Math.abs(da) > 12) g.twist = Math.sign(da) * 12 // บิดสองนิ้วเกิน 12° จึงหมุน
        S.yaw = g.s0.yaw + (g.twist ? da - g.twist : 0)
        if (g.g0) anchorPan(g.g0, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top)
      }
    }
    clamp(S)
    invalidate()
  })
  const onUp = guard((e: PointerEvent): void => {
    if (!ptrs.has(e.pointerId)) return
    const single = ptrs.size === 1
    const tap = single && moved < 8 && performance.now() - downT < 500 && e.type === 'pointerup'
    ptrs.delete(e.pointerId)
    if (ptrs.size) startGesture()
    else { gest = null; stage.classList.remove('drag'); settleSoon() }
    if (tap) onTap(e.clientX, e.clientY)
  })
  // ----- นิ้วค้าง: เทียบกับรายชื่อนิ้วจริงบนจอ (ดูหัวไฟล์) -----
  // tver = รุ่นของรายชื่อ นับ 1 ต่อ "รายงานนิ้ว" 1 ครั้งของเครื่อง (tts = เวลาของรายงานล่าสุด) — ดู onTouchList
  let tver = 0, tts = NaN, tsig = ''
  const timers = new Set<ReturnType<typeof setTimeout>>()
  /**
   * นิ้ว (touch) ที่ลงก่อนรายชื่อรุ่น v แต่ไม่อยู่ในรายชื่อ = ค้าง → ทิ้ง (ไม่นับแตะ) แล้วเริ่มท่าใหม่จากนิ้วที่เหลือ
   * at = ตำแหน่งนิ้วที่เก็บ ณ เวลาของรายชื่อ (ตัดสินทีหลัง: นิ้วที่เหลือขยับไปแล้วในเฟรมถัดไป — เทียบตำแหน่งเวลาเดียวกัน)
   */
  function dropStale(list: TouchPt[], v: number, at?: Map<number, { x: number; y: number }>): void {
    const tracked: { id: number; x: number; y: number; old: boolean }[] = []
    ptrs.forEach((p, id) => {
      if (p.type !== 'touch' || !(p.tv < v)) return
      const q = at?.get(id) ?? p
      tracked.push({ id, x: q.x, y: q.y, old: p.tv < v - 1 })
    })
    if (tracked.length === 0) return
    const stale = judgeTouchList(tracked, list).stale
    if (stale.length === 0) return
    for (const id of stale) {
      ptrs.delete(id)
      try { stage.releasePointerCapture(id) } catch { /* นิ้วนั้นไม่อยู่แล้ว */ }
    }
    if (ptrs.size) {
      // เหลือนิ้วเดียวที่เพิ่งวางในเหตุการณ์นี้ = ท่าใหม่จริง: นับแตะใหม่จากนิ้วนี้ (ระยะลากของท่าเก่าไม่ทำให้แตะแรกไม่ติด)
      const rest = Array.from(ptrs.values())
      if (rest.length === 1 && rest[0].tv === v - 1 && list.some(t => t.fresh)) { moved = 0; downT = performance.now() }
      startGesture()
    } else { gest = null; stage.classList.remove('drag'); settleSoon() }
  }
  // touchstart: ตัดสินทันที (pointerdown ของนิ้วใหม่มาก่อนแล้ว) ; touchend/cancel: หลังจบเหตุการณ์ชุดนั้น (pointerup ของนิ้วที่ยกจัดการแล้ว)
  // รุ่นนับต่อรายงานนิ้ว ไม่ใช่ต่อ TouchEvent: เบราว์เซอร์ (Safari/Chrome) ส่ง pointer event ของรายงานก่อน แล้วส่ง TouchEvent แยก 1 ตัวต่อชิ้นที่นิ้วแตะ
  //   (สองนิ้วลงเฟรมเดียวกันบนคนละหน้าของฉาก / ยกนิ้วหนึ่ง+วางอีกนิ้วในเฟรมเดียว) ทุกตัวเวลา (timeStamp) เดียวกัน — เดิมนับทุกตัว = นิ้วที่เพิ่งวาง
  //   กลายเป็น "นิ้วเก่า" ในตัวที่สอง จับคู่นิ้วที่เพิ่งวางไม่ได้ ถูกทิ้งทั้งที่ยังแตะอยู่ (ถ่างสองนิ้วไม่ติด) ; ไม่รู้เวลา = นับทุกตัวแบบเดิม
  const onTouchList = guard((e: TouchEvent): void => {
    // รายงานเดียวกัน = เวลาเท่ากัน "และ" รายชื่อนิ้วเหมือนกัน (เวลาค้าง/ปัดหยาบ = รุ่นไม่ขึ้น → นิ้วค้างไม่ถูกล้าง)
    const sig = Array.from(e.touches, t => t.identifier + ':' + Math.round(t.clientX) + ',' + Math.round(t.clientY)).join(' ')
    if (!(Number.isFinite(e.timeStamp) && e.timeStamp === tts && sig === tsig)) { tts = e.timeStamp; tver++ }
    tsig = sig
    const v = tver
    const fresh = e.type === 'touchstart' ? new Set(Array.from(e.changedTouches, t => t.identifier)) : null
    const list: TouchPt[] = Array.from(e.touches, t => (fresh && fresh.has(t.identifier) ? { x: t.clientX, y: t.clientY, fresh: true } : { x: t.clientX, y: t.clientY }))
    if (fresh) { dropStale(list, v); return }
    // ตัดสินหลังจบเหตุการณ์ชุดนี้ แต่เทียบตำแหน่งนิ้ว ณ เวลาของรายชื่อนี้ (เดิมใช้ตำแหน่งตอนตัวจับเวลาทำงาน: นิ้วที่เหลือลากเร็วเกิน 96px
    //   ในเฟรมถัดไปก่อนตัวจับเวลา = ถูกทิ้งทั้งที่ยังแตะอยู่)
    const at = new Map<number, { x: number; y: number }>()
    ptrs.forEach((p, pid) => at.set(pid, { x: p.x, y: p.y }))
    const id = setTimeout(guard(() => { timers.delete(id); dropStale(list, v, at) }), 0)
    timers.add(id)
  })
  const onContext = (e: Event): void => e.preventDefault()
  const onWheel = guard((e: WheelEvent): void => {
    e.preventDefault()
    interact()
    tween = null
    rect = stage.getBoundingClientRect()
    const mx = e.clientX - rect.left, my = e.clientY - rect.top
    const g0 = un(mx, my)
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
    S.Z = Math.max(minZ(), Math.min(Z_MAX, S.Z * Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015))))
    if (g0) anchorPan(g0, mx, my)
    clamp(S); invalidate(); settleSoon()
  })
  const onGesture = (e: Event): void => e.preventDefault() // Safari: กันซูมทั้งหน้า
  const onKey = guard((e: KeyboardEvent): void => {
    if (e.target !== stage) return
    const k = e.key, st: Partial<Cam> = {}
    if (e.shiftKey && (k === 'ArrowLeft' || k === 'ArrowRight')) st.yaw = S.yaw + (k === 'ArrowLeft' ? 10 : -10)
    else if (e.shiftKey && (k === 'ArrowUp' || k === 'ArrowDown')) st.tilt = S.tilt + (k === 'ArrowUp' ? 6 : -6)
    else if (k.startsWith('Arrow')) {
      const d = ({ ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] } as Record<string, [number, number]>)[k]
      if (!d) return
      const a = un(VW / 2, VH / 2), b = un(VW / 2 + d[0], VH / 2 + d[1])
      if (!a || !b) return
      st.tx = S.tx + b.x - a.x; st.ty = S.ty + b.y - a.y
    } else if (k === '+' || k === '=') st.Z = S.Z * 1.4
    else if (k === '-') st.Z = S.Z / 1.4
    else if (k === '0') { e.preventDefault(); animateTo(tiltCam(scene, ctx())); return }
    else return
    e.preventDefault()
    interact()
    animateTo(st, 180)
  })
  function onTap(cx: number, cy: number): void {
    // ชิ้นที่แตะ: ไล่ทุกชั้นใต้นิ้ว เลือกโต๊ะก่อน แล้วจึงของอื่น อาคาร และพื้นโซน
    const rank = (t: string): number => (t === 'table' ? 0 : t === 'zone' ? 3 : t === 'building' ? 2 : 1)
    let best = -1
    for (const el of document.elementsFromPoint(cx, cy)) {
      const g = el.closest ? el.closest('[data-i]') : null
      if (!g || !world.contains(g)) continue
      const i = Number(g.getAttribute('data-i'))
      const it = scene.items[i]
      if (it && (best < 0 || rank(it.type) < rank(scene.items[best].type))) best = i
    }
    o.onTap(best >= 0 && scene.info[best] ? scene.info[best] : null)
  }

  // ----- เริ่ม -----
  resize()
  measureLabels()
  ZFIT = fitAllZ(scene, ctx())
  Object.assign(S, openCam(scene, ctx()))
  clamp(S)
  BAKE = pickLevel(S.Z, 0, LEVELS)
  world.style.setProperty('--m', BAKE + 'px')
  updateFlips(true)
  invalidate()

  stage.addEventListener('pointerdown', onDown)
  stage.addEventListener('pointermove', onMove)
  stage.addEventListener('pointerup', onUp)
  stage.addEventListener('pointercancel', onUp)
  stage.addEventListener('lostpointercapture', onUp)
  stage.addEventListener('contextmenu', onContext)
  stage.addEventListener('wheel', onWheel, { passive: false })
  stage.addEventListener('keydown', onKey)
  document.addEventListener('gesturestart', onGesture)
  const TOUCH_OPT: AddEventListenerOptions = { capture: true, passive: true }
  for (const t of ['touchstart', 'touchend', 'touchcancel'] as const) window.addEventListener(t, onTouchList, TOUCH_OPT)
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(guard(() => {
    const ow = VW, oh = VH
    resize()
    HUD = null
    if (Math.abs(ow - VW) > 1 || Math.abs(oh - VH) > 1) {
      ZFIT = fitAllZ(scene, ctx())
      clamp(S)
      measureLabels()
      invalidate()
    }
  })) : null
  ro?.observe(stage)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(guard(() => { measureLabels(); invalidate() })).catch(() => { /* ไม่มีฟอนต์ = ใช้ขนาดเดิม */ })

  // ตัวช่วยตรวจ (QA): document.querySelector('.m3d-stage').m3d — ไม่ใส่ใน window ; เวอร์ชันจริงมีเฉพาะเมื่อแท็บนั้นตั้ง
  //   sessionStorage['m3d-qa'] = '1' ก่อนกด "ดู 3 มิติ" (ชุดทดสอบ QA ใช้) — ตอน dev มีเสมอ
  let qaOn = false
  try { qaOn = process.env.NODE_ENV !== 'production' || window.sessionStorage.getItem('m3d-qa') === '1' } catch { qaOn = false }
  const qa = {
    state: () => ({ ...S, bake: BAKE, P: perspOf(S, frame()), vw: VW, vh: VH, roof: roofOn, xray: Array.from(XR), lod0, cut: world.classList.contains('cut'), zmin: minZ(), zmax: Z_MAX, levels: LEVELS, ptrs: ptrs.size, gest: gest ? gest.kind : null }),
    stats: () => ({
      items: scene.items.length, faces: scene.faces, worldEls: world.querySelectorAll('*').length,
      facesRendered: Array.from(world.querySelectorAll('i.f')).filter(f => f.getClientRects().length > 0).length,
      culledGroups: CULL.filter(c => c.off).length, mode: roofOn ? 'roof' : world.classList.contains('cut') ? 'cut' : 'frame', lod: lod0 ? 'far' : 'near',
      labels: LB.length, labelsShown: LB.filter(l => l.on).length, domTotal: document.getElementsByTagName('*').length,
    }),
    shownLabels: () => LB.filter(l => l.on).map(l => l.spec.text),
    pinRect: () => { if (!MINE) return null; const r = MINE.pill.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, vis: MINE.on, edge: MINE.edge, text: MINE.pill.textContent } },
    project: (x: number, y: number, z = 0) => { const p = project(x, y, z, S, frame()); return p && { x: p.x + rect.left, y: p.y + rect.top, s: p.s } },
    hl: () => scene.hl,
    set: (st: Partial<Cam>) => { Object.assign(S, st); clamp(S); invalidate() },
    goMine: () => { const m = mineCam(scene, S, frame(), Z_MAX); if (m) animateTo(m, 0) },
    bake: () => { BAKE = pickLevel(S.Z, BAKE, LEVELS); world.style.setProperty('--m', BAKE + 'px'); invalidate(); return BAKE },
    bench: (n: number) => new Promise(res => {
      const ts: number[] = []; let i = 0; const y0 = S.yaw, t0 = S.tilt
      const step = (t: number): void => {
        ts.push(t); S.yaw = y0 + i * 3; S.tilt = Math.max(5, Math.min(55, t0 + 15 * Math.sin(i / 12))); applyCamera()
        if (++i < n) requestAnimationFrame(step)
        else { const d = ts.slice(1).map((v, k) => v - ts[k]).sort((a, b) => a - b); res({ frames: d.length, avg: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(2), p50: +d[Math.floor(d.length * 0.5)].toFixed(2), p95: +d[Math.floor(d.length * 0.95)].toFixed(2), max: +d[d.length - 1].toFixed(2) }) }
      }
      requestAnimationFrame(step)
    }),
  }
  if (qaOn) (stage as unknown as { m3d?: unknown }).m3d = qa

  return {
    zoomBy: guard((f: number) => { interact(); animateTo({ Z: S.Z * f }, 260) }),
    rotateBy: guard((d: number) => { interact(); animateTo({ yaw: S.yaw + d }, 380) }),
    home: guard(() => animateTo({ yaw: defYaw(scene.viewRot, VW) }, 420)),
    top: guard(() => animateTo(topCam(scene, ctx()))),
    tilt: guard(() => animateTo(tiltCam(scene, ctx()))),
    mine: guard(() => { const m = mineCam(scene, S, frame(), Z_MAX); if (m) animateTo(m) }),
    hudChanged: guard(() => { HUD = null; invalidate() }),
    destroy() {
      dead = true
      cancelAnimationFrame(raf)
      clearTimeout(settleT)
      ro?.disconnect()
      stage.removeEventListener('pointerdown', onDown)
      stage.removeEventListener('pointermove', onMove)
      stage.removeEventListener('pointerup', onUp)
      stage.removeEventListener('pointercancel', onUp)
      stage.removeEventListener('lostpointercapture', onUp)
      stage.removeEventListener('contextmenu', onContext)
      stage.removeEventListener('wheel', onWheel)
      stage.removeEventListener('keydown', onKey)
      document.removeEventListener('gesturestart', onGesture)
      for (const t of ['touchstart', 'touchend', 'touchcancel'] as const) window.removeEventListener(t, onTouchList, TOUCH_OPT)
      timers.forEach(id => clearTimeout(id))
      timers.clear()
      ptrs.clear()
      tween = null
      style.remove()
      world.innerHTML = ''
      labelsEl.textContent = ''
      delete (stage as unknown as { m3d?: unknown }).m3d
    },
  }
}
