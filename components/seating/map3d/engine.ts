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
// - 08/12/2569 ผังในหน้าแขก (inline — บอสสั่งให้หน้าแขกเหลือแต่ผัง 3 มิติ ไม่มีปุ่มสลับ) ต่างจากกรอบเต็มจอ:
//   · ล้อเมาส์ซูมเฉพาะกด Ctrl/⌘ (หรือถ่างทัชแพด — ส่ง ctrlKey) ; เลื่อนล้อเฉยๆ = เลื่อนหน้าเว็บ (แบบผัง 2 มิติ wheel:'ctrl')
//   · กันซูมทั้งหน้าของ Safari (gesturestart/gesturechange) เฉพาะตอนมีนิ้วอยู่บนผัง — สองนิ้วนอกผังถ่างซูมหน้าเว็บได้ตามปกติ
//   · นิ้วที่วางนอกกล่องผังระหว่างมีนิ้วบนผัง (หรือวางก่อนนิ้วบนผังไม่เกิน 350ms และยังไม่ขยับ) ร่วมถ่าง — กล่องเตี้ยกว่าจอ ถ่างออกนิ้วมักเลยขอบ
//     (แบบเดียวกับ outsideTouches ของผัง 2 มิติ: ติดป้าย out ; นิ้วบนผังถูกทิ้งเพราะค้างจนเหลือแต่นิ้วนอกผัง = ทิ้งด้วย ; นิ้วในหน้าต่าง modal อื่นไม่ร่วม)
//   · ไม่ดึงโฟกัสเอง ; คลิกเมาส์ที่ผัง = โฟกัสผัง (ไม่เลื่อนหน้า) ให้คีย์บอร์ดใช้ได้ ; มีโต๊ะของแขก = เปิดมาที่โต๊ะทุกความกว้าง (FitCtx.focus)
//   · ปุ่ม "อยู่ตรงไหน" (setLandmark): หมุดสีน้ำเงิน + วงบนพื้นทุกจุดของประเภทนั้น เปิดหลังคาอาคารที่มีจุดนั้น แล้วขยับกล้องให้เห็นครบ
//   · onFirstFrame: วาดเฟรมแรกแล้ว (ตัวกันหน้าเว็บดับซ้ำของหน้าแขกล้างธง)
// - 09/12/2569 หน้าต่างเลือกโต๊ะของหลังร้าน (PickViewer — บอส "กดเลือกตามที่นั่งได้เลย") ส่ง pick มา (ไม่ส่ง = ทุกอย่างแบบเดิม):
//   · แตะ (นิ้วเดียว ขยับ < 8px ภายใน 0.5 วิ — ตัวแยกแตะ/ลากเดิม) = หาเก้าอี้/โต๊ะเองด้วย pickAt (เก้าอี้เป็นแถบรวม ไม่มี DOM ทีละตัว) → pick.onPick
//   · setPick: สีโต๊ะตามความเต็ม + เก้าอี้ที่มีคน + วงโต๊ะที่เลือก (ชั้น <b class="g pkov"> ในโลก) + ป้าย "เลข ชื่อ" — ไม่สร้างฉากใหม่
//   · focus(i): ขยับกล้องไปที่โต๊ะ (เปิดหลังคาอาคารของโต๊ะนั้น) ; cam(): มุมกล้องตอนนี้ — เปิดหน้าต่างใหม่ส่ง cam กลับมา = มุมเดิม
//   ตรวจทาน 09/12/2569 (แตะ = จัดแขกลงเก้าอี้ทันที จึงต้องแน่ใจว่าตั้งใจแตะ):
//   · แตะ = เมาส์ปุ่มซ้ายไม่กด Ctrl/⌘/Alt/Shift และนิ้วเดียวตลอดท่า — คลิกขวา/กลาง/Ctrl+คลิก/สองนิ้วที่ยกไม่พร้อมกัน ≠ แตะ
//   · แตะโดนป้ายที่แสดงอยู่ก่อน (pickLabelAt): ป้ายชื่อ = ดูข้อมูลเก้าอี้ของกลุ่มนั้น (ไม่ทะลุไปเก้าอี้ว่างที่ป้ายบัง) · เลขเก้าอี้ว่าง = เก้าอี้ตัวนั้น
//   · ล้อเมาส์บนการ์ด/ปุ่ม ([data-hud]) = เลื่อนการ์ด ไม่ซูมผัง ; กันซูมทั้งหน้าของ Safari เฉพาะตอนมีนิ้วบนผัง (แบบผังในหน้า)
import {
  clampState, cullOff, defYaw, fitAllZ, hiddenSides, INLINE_PAD, landmarkBuildings, landmarkCam, landmarkHits, landmarkLabels, landmarkRingHtml,
  layoutLabels, levelsFor, mineCam, openCam, perspOf, pickAt, PICK_CHAIR_Z, pickFocusCam, pickLabelAt, pickLevel, pickOverlayHtml, project, roofCss, safePad, tiltCam, topCam,
  unproject, viewModes, xrayBuildings, yawOff, zMaxFor,
  type Box, type Cam, type FitCtx, type Frame, type LabelRt, type MineRt, type PickChair, type PickHit, type PickMarks, type Scene3d,
} from '@/lib/seatingMap3d'
import { judgeTouchList, OUTSIDE_JOIN_MS, type TouchPt } from '@/lib/seatingPanZoomCore'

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
  /** ผังในหน้าแขก (ดูหัวไฟล์) — ไม่ส่ง = กรอบเต็มจอของปุ่ม "ดู 3 มิติ" (หลังร้าน) แบบเดิม */
  inline?: boolean
  /** จุด "อยู่ตรงไหน" ที่เลือกไว้ตอนเปิด → มุมแรก = เห็นทุกจุดนั้น */
  landmark?: string | null
  /** วาดเฟรมแรกเสร็จ */
  onFirstFrame?: () => void
  /** หน้าต่างเลือกโต๊ะ (ดูหัวไฟล์) — แตะ = pickAt แทนข้อความ onTap */
  pick?: { chairs: readonly PickChair[]; onPick: (hit: PickHit | null) => void }
  /** มุมกล้องตอนเปิด (หน้าต่างเลือกโต๊ะเปิดซ้ำ = มุมเดิม) ; ไม่ส่ง = มุมเริ่มต้น */
  cam?: Cam | null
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
  /** ปุ่ม "อยู่ตรงไหน": เน้นทุกจุดของประเภทนั้นแล้วขยับกล้องให้เห็นครบ ; null = เลิกเน้น (กล้องอยู่ที่เดิม) ; ค่าเดิม = ไม่ทำอะไร */
  setLandmark(key: string | null): void
  /** หน้าต่างเลือกโต๊ะ: สีโต๊ะ/เก้าอี้ที่มีคน/โต๊ะที่เลือก/ป้าย (เขียนชั้นเพิ่มใหม่ทั้งชั้น) */
  setPick(m: PickMarks): void
  /** หน้าต่างเลือกโต๊ะ: กล้องไปที่โต๊ะ i (bottom = ความสูงการ์ดที่ทับล่างผัง px) */
  focus(i: number, bottom?: number): void
  /** 10/12/2569 แท็บผังภาพรวมงาน: ขยับกล้องให้เห็นโต๊ะเหล่านี้ครบ (กรอบตามการ์ดจำนวนคน) — กติกาเดียวกับปุ่ม "อยู่ตรงไหน" */
  fitItems(idx: readonly number[]): void
  /** มุมกล้องตอนนี้ */
  cam(): Cam
  destroy(): void
}

// ขนาดรหัสโต๊ะตามการซูม (12 → 18 px) เปลี่ยนเป็นขั้น มีช่วงกันกระพริบ
const CS_STEPS: [number, number][] = [[0, 12], [15, 13], [22, 14], [31, 16], [45, 18]]
const csFor = (Z: number): number => { let k = 0; for (let i = 0; i < CS_STEPS.length; i++) if (Z >= CS_STEPS[i][0]) k = i; return k }

/**
 * tv = จำนวน TouchEvent ที่เห็นแล้วตอนนิ้วนี้ลง (นิ้วที่ลงก่อน TouchEvent ครั้งก่อน = นิ้วเก่า จับคู่กับนิ้วที่เพิ่งวางไม่ได้)
 * out = นิ้วนอกกล่องผังที่ร่วมถ่าง (ผังในหน้าเท่านั้น) — เหตุการณ์ของนิ้วนี้มาทางตัวฟังที่ window
 * sh = กด Shift ตอนลง (หน้าต่างเลือกโต๊ะ: Shift+คลิก ไม่นับเป็นแตะ)
 */
type Ptr = { x: number; y: number; type: string; btn: number; mod: boolean; sh?: boolean; mv?: number; tv: number; out?: boolean }
type Gest =
  | { kind: 'orbit'; x0: number; y0: number; s0: Cam }
  | { kind: 'pan'; g0: { x: number; y: number } | null }
  | { kind: 'two'; mode: '?' | 'tilt' | 'pinch'; a0: { x: number; y: number }; b0: { x: number; y: number }; d0: number; ang0: number; s0: Cam; g0: { x: number; y: number } | null; twist: number }

interface LbEl extends LabelRt { el: HTMLElement; tf: string; shown: boolean; stemEl?: HTMLElement; stemNow?: string }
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
  // ----- จุด "อยู่ตรงไหน" ที่เลือก (หมุด + วงบนพื้น — สร้างตอนเลือก ถอดตอนเลิก) -----
  let LM: { key: string; lbs: LbEl[]; blds: number[]; hide: Set<number>; ring: HTMLElement } | null = null
  let lmKey: string | null = null
  // ----- หน้าต่างเลือกโต๊ะ: ชั้นสี/เก้าอี้ที่มีคน (ov) + ป้าย "เลข ชื่อ" + โต๊ะที่เลือก (สร้างตอน setPick ครั้งแรก) -----
  let PK: { ov: HTMLElement; lbs: LbEl[]; focus: number } | null = null
  function pinEl(cls: string, text: string): HTMLElement {
    const el = document.createElement('div')
    el.className = 'm3d-pin ' + cls
    const pill = document.createElement('div'); pill.className = 'pill'; pill.textContent = text
    const stem = document.createElement('div'); stem.className = 'stem'
    const dot = document.createElement('div'); dot.className = 'dot'
    el.append(pill, stem, dot)
    return el
  }
  function measureLabels(codesOnly = false): void {
    for (const l of LB) { if (codesOnly && l.spec.kind !== 'code') continue; l.w = l.el.offsetWidth; l.h = l.el.offsetHeight }
    if (LM && !codesOnly) for (const l of LM.lbs) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight }
    if (PK && !codesOnly) for (const l of PK.lbs) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight }
    if (MINE && !codesOnly) { MINE.w = MINE.pill.offsetWidth; MINE.h = MINE.pill.offsetHeight }
  }

  // ----- กล้อง -----
  const W = scene.W, D = scene.D
  let VW = 1, VH = 1
  let rect = stage.getBoundingClientRect()
  const frame = (): Frame => ({ vw: VW, vh: VH, W, D })
  // ผังในหน้า: ระยะเผื่อปุ่มแบบมือถือทุกความกว้าง + เปิดมาที่โต๊ะของแขกเสมอ
  const ctx = (): FitCtx => (o.inline
    ? { vw: VW, vh: VH, W, D, pad: INLINE_PAD, viewRot: scene.homeRot, focus: true }
    : { vw: VW, vh: VH, W, D, pad: safePad(VW, o.legendOver()), viewRot: scene.homeRot })
  const DPR = Math.max(1, Math.min(3, window.devicePixelRatio || 1))
  const LEVELS = levelsFor(DPR)
  const Z_MAX = zMaxFor(LEVELS)
  let ZFIT = 6
  const minZ = (): number => ZFIT * 0.95 // ซูมออกสุด = เห็นทั้งงาน (ไม่เล็กเป็นจุด)
  const S: Cam = { tx: W / 2, ty: D / 2, Z: 10, yaw: scene.homeRot + 15, tilt: 50 }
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
    if (roofOn && LM) for (const b of LM.blds) xr.add(b) // อาคารที่มีจุดที่เลือก = เปิดหลังคา
    if (roofOn && PK && PK.focus >= 0 && (scene.bldOf[PK.focus] ?? -1) >= 0) xr.add(scene.bldOf[PK.focus]) // อาคารของโต๊ะที่เลือก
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
    const v: EngineView = { top: S.tilt < 4, rotated: yawOff(S.yaw, scene.homeRot, VW) >= 20 }
    const vk = (v.top ? 1 : 0) + ':' + (v.rotated ? 1 : 0)
    if (vk !== lastView) { lastView = vk; o.onView(v) }
    placeLabels(Pv)
  }
  function placeLabels(Pv: number): void {
    let all = LM ? LB.concat(LM.lbs) : LB
    if (PK && PK.lbs.length) all = all.concat(PK.lbs)
    layoutLabels(scene, all, MINE, { st: S, f: frame(), Pv, roofOn, lod0, xray: XR, hud: hudRects(), hideObj: LM ? LM.hide : undefined })
    for (const l of all) {
      if (l.on) {
        const tf = 'translate3d(' + Math.round(l.x) + 'px,' + Math.round(l.y) + 'px,0)'
        if (tf !== l.tf) { l.el.style.transform = tf; l.tf = tf }
        // 09/12/2569 ป้ายชื่อที่นั่งที่ถูกดันออกไปแถวถัดไป: เส้นโยงลงเก้าอี้ (ลูกของป้าย — ขยับไปพร้อมป้าย)
        const sv = Math.round(l.stem ?? 0)
        const sx = sv ? Math.round(Math.max(4, Math.min(l.w - 4, l.sx ?? l.w / 2))) : 0
        const sk = sv ? sv + '|' + sx : ''
        if (sk !== (l.stemNow ?? '')) {
          l.stemNow = sk
          if (!l.stemEl && sv) { l.stemEl = document.createElement('i'); l.stemEl.className = 'stm'; l.el.appendChild(l.stemEl) }
          if (l.stemEl) {
            const e = l.stemEl.style
            e.display = sv ? 'block' : 'none'
            e.height = Math.abs(sv) + 'px'
            e.left = sx + 'px'
            e.top = sv > 0 ? '100%' : 'auto'
            e.bottom = sv < 0 ? '100%' : 'auto'
          }
        }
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
  let framed = false
  const onFrame = guard((t: number): void => {
    dirty = false
    if (tween) {
      const k = Math.min(1, (t - tween.t0) / tween.ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
      for (const key of ['tx', 'ty', 'tilt', 'yaw'] as const) S[key] = tween.a[key] + (tween.b[key] - tween.a[key]) * e
      S.Z = Math.exp(Math.log(tween.a.Z) + (Math.log(tween.b.Z) - Math.log(tween.a.Z)) * e)
      if (k >= 1) { tween = null; settleSoon() } else { dirty = true; raf = requestAnimationFrame(onFrame) }
    }
    applyCamera()
    if (!framed) { framed = true; try { o.onFirstFrame?.() } catch (e) { console.error('[map3d] onFirstFrame', e) } }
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
  // multi = ท่านี้เคยมีมากกว่า 1 นิ้ว/ตัวชี้ (นับจากนิ้วแรกลงจนยกหมด) — หน้าต่างเลือกโต๊ะไม่นับเป็นแตะ
  let gest: Gest | null = null, moved = 0, downT = 0, touched = false, multi = false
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
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType, btn: e.button, mod: e.ctrlKey || e.metaKey || e.altKey, sh: !!e.shiftKey, tv: tver })
    if (ptrs.size === 1) { moved = 0; downT = performance.now(); multi = false } else multi = true
    // ผังในหน้า: นิ้วแรกบนผัง → นิ้วนอกผังที่เพิ่งวาง (≤ 350ms ยังไม่ขยับ) ร่วมถ่างด้วย
    if (o.inline && e.pointerType === 'touch' && ptrs.size === 1) joinOutside(e.timeStamp)
    // ผังในหน้า + เมาส์: โฟกัสผัง (คีย์บอร์ดใช้ได้) โดยไม่เลื่อนหน้า — pointerdown ที่กันไว้ข้างล่างทำให้เบราว์เซอร์ไม่โฟกัสให้
    if (o.inline && e.pointerType === 'mouse') { try { stage.focus({ preventScroll: true }) } catch { /* เบราว์เซอร์เก่า */ } }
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
    const p = ptrs.get(e.pointerId)
    if (!p) return
    const single = ptrs.size === 1
    // หน้าต่างเลือกโต๊ะ (แตะ = จัดแขกทันที): ต้องเป็นนิ้วเดียวตลอดท่า + เมาส์ปุ่มซ้ายล้วน ; ผังอื่นแบบเดิม (แตะ = ข้อความ)
    const primary = !o.pick || (!multi && (p.type !== 'mouse' || (p.btn === 0 && !p.mod && !p.sh)))
    const tap = single && primary && moved < 8 && performance.now() - downT < 500 && e.type === 'pointerup'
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
    // เหลือแต่นิ้วนอกผังที่ร่วมถ่าง (นิ้วบนผังค้าง/หายหมด) = ทิ้งด้วย — นิ้วพวกนี้ไม่เลื่อนผังเอง
    if (ptrs.size && Array.from(ptrs.values()).every(p => p.out)) ptrs.clear()
    if (ptrs.size) {
      // เหลือนิ้วเดียวที่เพิ่งวางในเหตุการณ์นี้ = ท่าใหม่จริง: นับแตะใหม่จากนิ้วนี้ (ระยะลากของท่าเก่าไม่ทำให้แตะแรกไม่ติด)
      const rest = Array.from(ptrs.values())
      if (rest.length === 1 && rest[0].tv === v - 1 && list.some(t => t.fresh)) { moved = 0; downT = performance.now(); multi = false }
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
  // ----- นิ้วนอกกล่องผัง (ผังในหน้าเท่านั้น — ดูหัวไฟล์) -----
  const box = o.hudRoot || stage // กล่องผังทั้งกล่อง: นิ้วบนปุ่ม/แถบ/แผงในกล่องไม่นับเป็น "นอกผัง"
  const outside = new Map<number, { x: number; y: number; x0: number; y0: number; t: number; tv: number }>()
  const onMap = (): boolean => { let yes = false; ptrs.forEach(p => { if (p.type === 'touch' && !p.out) yes = true }); return yes }
  const inForeignModal = (t: EventTarget | null): boolean => {
    const m = (t as Element | null)?.closest?.('[aria-modal="true"]')
    return !!m && !m.contains(stage)
  }
  function joinOutside(now: number): void {
    let n = 0
    outside.forEach((q, id) => {
      outside.delete(id)
      if (now - q.t > OUTSIDE_JOIN_MS || Math.hypot(q.x - q.x0, q.y - q.y0) > 12) return
      ptrs.set(id, { x: q.x, y: q.y, type: 'touch', btn: 0, mod: false, tv: q.tv, out: true })
      n++
    })
    if (n) moved = 99 // ท่าสองนิ้ว — ไม่ใช่แตะ
  }
  const onDownAny = guard((e: PointerEvent): void => {
    if (e.pointerType !== 'touch') return
    const t = e.target as Node | null
    if (t && box.contains(t)) return // ในกล่องผัง: stage จัดการเอง / ปุ่มในกล่อง
    if (inForeignModal(e.target)) return
    if (onMap()) {
      // มีนิ้วบนผังอยู่แล้ว → นิ้วนี้ร่วมถ่าง
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, type: 'touch', btn: 0, mod: false, tv: tver, out: true })
      moved = 99
      startGesture()
      invalidate()
    } else {
      outside.forEach((q, id) => { if (e.timeStamp - q.t > 10000) outside.delete(id) })
      outside.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, tv: tver })
    }
  })
  const onMoveAny = guard((e: PointerEvent): void => {
    const q = outside.get(e.pointerId)
    if (q) { q.x = e.clientX; q.y = e.clientY }
    if (ptrs.get(e.pointerId)?.out) onMove(e)
  })
  const onUpAny = guard((e: PointerEvent): void => {
    outside.delete(e.pointerId)
    if (ptrs.get(e.pointerId)?.out) onUp(e)
  })

  const onContext = (e: Event): void => e.preventDefault()
  const onWheel = guard((e: WheelEvent): void => {
    // ผังในหน้า: ล้อเฉยๆ = เลื่อนหน้าเว็บ (ไม่กัน) ; Ctrl/⌘ + ล้อ หรือถ่างทัชแพด (ctrlKey) = ซูมผัง
    if (o.inline && !e.ctrlKey && !e.metaKey) return
    // หน้าต่างเลือกโต๊ะ (09/12/2569): ล้อบนการ์ด/ปุ่ม ([data-hud]) = เลื่อนการ์ด (ส่วนล่างของการ์ดถึงได้ด้วยล้อ) ไม่ซูมผัง
    if (o.pick) { const t = e.target as Element | null; if (t && t.closest && t.closest('[data-hud]')) return }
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
  // Safari: กันซูมทั้งหน้า — กรอบเต็มจอ = เสมอ ; ผังในหน้า = เฉพาะตอนมีนิ้วบนผัง (สองนิ้วนอกผังถ่างซูมหน้าเว็บได้)
  // 09/12/2569 หน้าต่างเลือกโต๊ะ (กล่องผังในหน้าต่างที่มีช่องค้นหา/การ์ด/คำอธิบายสี) = แบบผังในหน้า — ถ่างนอกผังซูมหน้าเว็บได้
  const scoped = !!(o.inline || o.pick)
  const onGesture = (e: Event): void => { if (!scoped || onMap()) e.preventDefault() }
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
    if (o.pick) {
      // หน้าต่างเลือกโต๊ะ: เก้าอี้/โต๊ะจากการฉายจุดลงจอ (ไกล/มุมบน เก้าอี้แบนบนพื้น) ; โต๊ะใต้หลังคาที่ปิดอยู่แตะไม่ได้
      // ป้ายที่แสดงอยู่ทับบนสุด → ลองป้ายก่อน (ป้ายชื่อ = ดูข้อมูล · เลขเก้าอี้ว่าง = เก้าอี้ตัวนั้น)
      const r = stage.getBoundingClientRect(), X = cx - r.left, Y = cy - r.top
      const lab = PK ? pickLabelAt(PK.lbs, X, Y) : null
      o.pick.onPick(lab ?? pickAt(scene, o.pick.chairs, S, frame(), X, Y, { hidden: bi => roofOn && !XR.has(bi), chairZ: lod0 ? 0 : PICK_CHAIR_Z }))
      return
    }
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

  // ----- จุด "อยู่ตรงไหน" -----
  /** เน้นจุดประเภท key (move = ขยับกล้องให้เห็นครบ) — คืนกล้องที่ควรไป (null = ไม่มีจุด/เลิกเน้น) */
  function applyLandmark(key: string | null): Cam | null {
    if (LM) {
      for (const l of LM.lbs) l.el.remove()
      LM.ring.remove()
      LM = null
      HUD = null
    }
    lmKey = key || null
    const idx = landmarkHits(scene, lmKey)
    if (!idx.length) return null
    const ring = document.createElement('b')
    ring.className = 'g lmring'
    ring.innerHTML = landmarkRingHtml(scene, idx)
    world.appendChild(ring)
    const lbs: LbEl[] = []
    for (const spec of landmarkLabels(scene, idx)) {
      const el = pinEl('lm', spec.text)
      labelsEl.appendChild(el)
      lbs.push({ spec, el, w: 0, h: 0, on: false, x: 0, y: 0, alt: -1, tf: '', shown: false })
    }
    LM = { key: lmKey as string, lbs, blds: landmarkBuildings(scene, idx), hide: new Set(idx), ring }
    for (const l of lbs) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight }
    return landmarkCam(scene, idx, ctx(), S)
  }

  // ----- หน้าต่างเลือกโต๊ะ (pick) -----
  /** เขียนชั้นสี/เก้าอี้ที่มีคน/วงโต๊ะที่เลือกใหม่ + ป้ายใหม่ + ขอบ/พื้นป้ายรหัสโต๊ะตามสีความเต็ม */
  function applyPick(m: PickMarks): void {
    if (!o.pick) return
    if (!PK) {
      const ov = document.createElement('b')
      ov.className = 'g pkov'
      world.appendChild(ov)
      PK = { ov, lbs: [], focus: -1 }
    }
    PK.ov.innerHTML = pickOverlayHtml(scene, o.pick.chairs, m)
    for (const l of PK.lbs) l.el.remove()
    const lbs: LbEl[] = []
    for (const spec of m.labels) {
      const el = document.createElement('div')
      el.className = 'm3d-lb ' + spec.kind + (spec.hit ? ' hit' : '') // 09/12/2569 ชื่อตรงคำค้น = พื้นเหลือง
      el.textContent = spec.text
      labelsEl.appendChild(el)
      lbs.push({ spec, el, w: 0, h: 0, on: false, x: 0, y: 0, alt: -1, tf: '', shown: false })
    }
    for (const l of lbs) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight }
    PK.lbs = lbs
    PK.focus = m.focus
    const tint = new Map(m.tables.map(t => [t.i, t]))
    for (const l of LB) {
      if (l.spec.kind !== 'code') continue
      const t = l.spec.merged ? undefined : tint.get(l.spec.i) // โต๊ะที่รวมกัน = สีกลาง (ดูความเต็มในการ์ดโต๊ะ)
      l.el.style.background = t ? t.fill : ''
      l.el.style.borderColor = t ? t.rim : ''
      l.el.style.color = t?.ink ?? '' // 09/12/2569 โต๊ะเต็ม/เกิน = พื้นแดง ตัวขาว
    }
    HUD = null
    invalidate()
  }

  // ----- เริ่ม -----
  resize()
  measureLabels()
  ZFIT = fitAllZ(scene, ctx())
  Object.assign(S, openCam(scene, ctx()))
  if (o.landmark) {
    // เปิดมาพร้อมจุดที่เลือก (หน้าแขกเลือก "ลงทะเบียน" ให้เองเมื่อยังไม่มีโต๊ะ) → มุมแรก = เห็นทุกจุดนั้น ทิศเริ่มต้น
    const cam = applyLandmark(o.landmark)
    if (cam) Object.assign(S, cam)
  }
  if (o.cam) Object.assign(S, { tx: o.cam.tx, ty: o.cam.ty, Z: o.cam.Z, yaw: o.cam.yaw, tilt: o.cam.tilt })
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
  if (scoped) document.addEventListener('gesturechange', onGesture)
  const TOUCH_OPT: AddEventListenerOptions = { capture: true, passive: true }
  for (const t of ['touchstart', 'touchend', 'touchcancel'] as const) window.addEventListener(t, onTouchList, TOUCH_OPT)
  const CAP: AddEventListenerOptions = { capture: true }
  if (o.inline) {
    window.addEventListener('pointerdown', onDownAny, CAP)
    window.addEventListener('pointermove', onMoveAny, CAP)
    window.addEventListener('pointerup', onUpAny, CAP)
    window.addEventListener('pointercancel', onUpAny, CAP)
  }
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
    lm: () => (LM ? { key: LM.key, pins: LM.lbs.filter(l => l.on).map(l => l.spec.text), all: LM.lbs.map(l => l.spec.text), blds: LM.blds.slice(), xray: Array.from(XR) } : null),
    outside: () => Array.from(ptrs.values()).filter(p => p.out).length,
    // หน้าต่างเลือกโต๊ะ: จุดบนจอของเก้าอี้ (สำหรับแตะในชุดทดสอบ QA) + ป้ายที่เห็น
    chairXY: (i: number, key: string) => {
      const c = o.pick?.chairs.find(q => q.i === i && q.key === key)
      const p = c && (lod0 ? project(c.fx, c.fy, 0, S, frame()) : project(c.x, c.y, PICK_CHAIR_Z, S, frame()))
      const sr = stage.getBoundingClientRect()
      return p ? { x: p.x + sr.left, y: p.y + sr.top, s: p.s } : null
    },
    pick: () => (PK ? { focus: PK.focus, labels: PK.lbs.filter(l => l.on).map(l => l.spec.text), all: PK.lbs.length } : null),
    // ป้ายที่แสดงอยู่ (กล่องบนจอ — สำหรับแตะป้ายในชุดทดสอบ)
    pickBoxes: () => {
      const sr = stage.getBoundingClientRect()
      return PK ? PK.lbs.filter(l => l.on).map(l => ({ text: l.spec.text, kind: l.spec.kind, key: l.spec.key ?? null, x: l.x + sr.left, y: l.y + sr.top, w: l.w, h: l.h })) : []
    },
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
    home: guard(() => animateTo({ yaw: defYaw(scene.homeRot, VW) }, 420)),
    top: guard(() => animateTo(topCam(scene, ctx()))),
    tilt: guard(() => animateTo(tiltCam(scene, ctx()))),
    mine: guard(() => { const m = mineCam(scene, S, frame(), Z_MAX); if (m) animateTo(m) }),
    hudChanged: guard(() => { HUD = null; invalidate() }),
    setLandmark: guard((key: string | null) => {
      if ((key || null) === lmKey) return
      const cam = applyLandmark(key)
      if (cam) animateTo(cam, 520)
      else invalidate()
    }),
    setPick: guard((m: PickMarks) => applyPick(m)),
    focus: guard((i: number, bottom?: number) => {
      const c = pickFocusCam(scene, o.pick ? o.pick.chairs : [], i, ctx(), S, Z_MAX, bottom)
      if (c) { interact(); animateTo(c, 520) }
    }),
    fitItems: guard((idx: readonly number[]) => {
      const c = landmarkCam(scene, idx, ctx(), S)
      if (c) { interact(); animateTo(c, 520) }
    }),
    cam: () => ({ tx: S.tx, ty: S.ty, Z: S.Z, yaw: S.yaw, tilt: S.tilt }),
    destroy() {
      dead = true
      cancelAnimationFrame(raf)
      clearTimeout(settleT)
      ro?.disconnect()
      if (scoped) document.removeEventListener('gesturechange', onGesture)
      if (o.inline) {
        window.removeEventListener('pointerdown', onDownAny, CAP)
        window.removeEventListener('pointermove', onMoveAny, CAP)
        window.removeEventListener('pointerup', onUpAny, CAP)
        window.removeEventListener('pointercancel', onUpAny, CAP)
      }
      outside.clear()
      LM = null
      PK = null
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
