// ===== ตัวช่วยชุดทดสอบ: รัน hook ของ React ตัวเดียว (usePanZoom) ใน Node โดยไม่มีเบราว์เซอร์ =====
// - React ปลอม: useState / useRef / useMemo / useCallback / useEffect แบบเรียบง่าย (เรนเดอร์ใหม่ทันทีที่ state เปลี่ยน — คล้าย act())
// - window ปลอม: ตัวฟังเหตุการณ์ + requestAnimationFrame + setTimeout ที่เดินด้วยมือ (frame() / tick(ms)) + Node / <svg> ปลอม
// ใช้ผ่าน installHookHarness() (ชุดทดสอบ) → import ไฟล์ที่ลงท้าย '?harness' : import 'react' ของไฟล์นั้นจะได้ไฟล์นี้แทน
// ไม่แตะเน็ต/ฐานข้อมูล ; ตัวแปรระดับ global (window / Node) ติดตั้งเฉพาะระหว่าง withDom() แล้วถอดคืน
import { registerHooks } from 'node:module'

// ---------- React ปลอม ----------
let slots = []
let idx = 0
let effects = []
let dirty = false
let current = null

export function useState(init) {
  const i = idx++
  if (!(i in slots)) slots[i] = { v: typeof init === 'function' ? init() : init }
  const slot = slots[i]
  if (!slot.set) {
    slot.set = next => {
      const v = typeof next === 'function' ? next(slot.v) : next
      if (Object.is(v, slot.v)) return
      slot.v = v
      dirty = true
    }
  }
  return [slot.v, slot.set]
}

export function useRef(init) {
  const i = idx++
  if (!(i in slots)) slots[i] = { current: init }
  return slots[i]
}

const changed = (a, b) => !a || !b || a.length !== b.length || a.some((x, k) => !Object.is(x, b[k]))

export function useMemo(fn, deps) {
  const i = idx++
  if (!(i in slots) || changed(slots[i].deps, deps)) slots[i] = { v: fn(), deps }
  return slots[i].v
}

export function useCallback(fn, deps) {
  return useMemo(() => fn, deps)
}

export const useLayoutEffect = (fn, deps) => useEffect(fn, deps)
export function useEffect(fn, deps) {
  const i = idx++
  if (i in slots && !changed(slots[i].deps, deps)) return
  const old = slots[i]
  const slot = { deps, cleanup: null }
  slots[i] = slot
  effects.push(() => {
    if (old && typeof old.cleanup === 'function') old.cleanup()
    const c = fn()
    slot.cleanup = typeof c === 'function' ? c : null
  })
}

/** เรนเดอร์ซ้ำจนนิ่ง (state ที่ตั้งใน effect/ตัวจัดการเหตุการณ์ = เรนเดอร์ใหม่) */
function settle(force) {
  let n = 0
  while (force || dirty) {
    force = false
    dirty = false
    if (++n > 100) throw new Error('hook-harness: เรนเดอร์วนไม่จบ')
    idx = 0
    effects = []
    current.result = current.fn(current.props)
    const run = effects
    effects = []
    for (const e of run) e()
  }
}

/** เริ่มรัน hook: คืน { result, update(props), flush() , unmount() } */
export function mountHook(fn, props) {
  slots = []
  dirty = false
  current = { fn, props, result: null }
  settle(true)
  return {
    get result() { return current.result },
    update(p) { current.props = p; settle(true) },
    flush() { settle(false) },
    unmount() {
      for (const s of slots) if (s && typeof s.cleanup === 'function') s.cleanup()
      slots = []
    },
  }
}

// ---------- DOM ปลอม ----------
class FakeNode {
  constructor(name, parent = null) {
    this.name = name
    this.parent = parent
  }
  contains(n) {
    for (let p = n; p; p = p.parent) if (p === this) return true
    return false
  }
}

/**
 * <svg> ปลอม: กล่องบนจอ + จับ/ปล่อย pointer (จดไว้ให้ตรวจ)
 * ปล่อยการจับ (releasePointerCapture / ปล่อยเองหลัง pointerup — implicitRelease) ของ pointer ที่จับอยู่จริง = คิว lostpointercapture
 * ตัวขับส่งคิวนั้นให้ตัวจัดการของ <svg> ด้วย takeLost() หลังจบแต่ละเหตุการณ์ (แบบเบราว์เซอร์: ส่งก่อน pointer event ถัดไป)
 */
export class FakeSvg extends FakeNode {
  constructor(rect) {
    super('svg')
    this.rect = rect
    this.captured = new Set()
    this.lost = []
    this.child = new FakeNode('text', this)
    /** style.cursor ที่ตัวแก้ผังตั้งตรงๆ (08/12/2569 เคอร์เซอร์มือ/ลูกศรย่อขยาย) */
    this.style = {}
  }
  getBoundingClientRect() { return { left: this.rect.left, top: this.rect.top, width: this.rect.w, height: this.rect.h } }
  addEventListener() {}
  removeEventListener() {}
  setPointerCapture(id) { this.captured.add(id) }
  releasePointerCapture(id) { if (this.captured.delete(id)) this.lost.push(id) }
  /** เบราว์เซอร์ปล่อยการจับเองหลัง pointerup/pointercancel */
  implicitRelease(id) { if (this.captured.delete(id)) this.lost.push(id) }
  /** lostpointercapture ที่รอส่ง (ล้างคิว) */
  takeLost() {
    const out = this.lost
    this.lost = []
    return out
  }
}

/** ชิ้นในผังปลอม (เป้าของ pointer event) — data = attribute data-* ของชิ้นนี้ (เช่น { handle: '1,1' }) ; closest('[data-x]') ไล่ขึ้นหา */
export class FakeEl extends FakeNode {
  constructor(name, parent, data = {}) {
    super(name, parent)
    this.data = data
  }
  getAttribute(n) { return n.startsWith('data-') ? this.data[n.slice(5)] ?? null : null }
  closest(sel) {
    const m = /^\[data-([a-z-]+)\]$/.exec(sel)
    for (let p = this; p; p = p.parent) if (m && p.data && m[1] in p.data) return p
    return null
  }
}

/**
 * ติดตั้ง window/Node ปลอมระหว่าง fn แล้วถอดคืน — คืนตัวควบคุม: listeners, frame() = เรียก rAF ที่รอ, tick(ms) = เดินเวลา setTimeout
 */
export async function withDom(fn) {
  const saved = { window: globalThis.window, Node: globalThis.Node }
  const listeners = new Map()
  const rafs = new Map()
  const timers = new Map()
  let seq = 0
  let now = 0
  const win = {
    addEventListener(type, cb) {
      if (!listeners.has(type)) listeners.set(type, [])
      listeners.get(type).push(cb)
    },
    removeEventListener(type, cb) {
      const l = listeners.get(type)
      if (!l) return
      const i = l.indexOf(cb)
      if (i >= 0) l.splice(i, 1)
    },
    requestAnimationFrame(cb) { const id = ++seq; rafs.set(id, cb); return id },
    cancelAnimationFrame(id) { rafs.delete(id) },
    setTimeout(cb, ms = 0) { const id = ++seq; timers.set(id, { cb, at: now + ms }); return id },
    clearTimeout(id) { timers.delete(id) },
  }
  const dom = {
    window: win,
    page: new FakeNode('body'),
    emit(type, e) { for (const cb of [...(listeners.get(type) ?? [])]) cb({ type, ...e }) },
    count(type) { return (listeners.get(type) ?? []).length },
    /** เรียก requestAnimationFrame ที่รออยู่ทั้งหมด (1 เฟรม) */
    frame() {
      const list = [...rafs.values()]
      rafs.clear()
      for (const cb of list) cb(now)
    },
    pendingFrames: () => rafs.size,
    /** เดินเวลา ms มิลลิวินาที — setTimeout ที่ถึงเวลาทำงานตามลำดับ */
    tick(ms = 0) {
      const end = now + ms
      for (;;) {
        let next = null
        for (const [id, tm] of timers) if (tm.at <= end && (!next || tm.at < next[1].at || (tm.at === next[1].at && id < next[0]))) next = [id, tm]
        if (!next) break
        timers.delete(next[0])
        now = Math.max(now, next[1].at)
        next[1].cb()
      }
      now = end
    },
  }
  globalThis.window = win
  globalThis.Node = FakeNode
  try {
    return await fn(dom)
  } finally {
    if (saved.window === undefined) delete globalThis.window
    else globalThis.window = saved.window
    if (saved.Node === undefined) delete globalThis.Node
    else globalThis.Node = saved.Node
  }
}

let installed = false
/** import 'react' จากไฟล์ที่โหลดด้วย '?harness' → ไฟล์นี้ (React ปลอม) */
export function installHookHarness() {
  if (installed) return
  installed = true
  const self = import.meta.url
  registerHooks({
    resolve(specifier, context, next) {
      const harnessed = !!context.parentURL && context.parentURL.includes('?harness')
      if (specifier === 'react' && harnessed) return { url: self, format: 'module', shortCircuit: true }
      // ไฟล์ของโปรเจกต์ที่ไฟล์ '?harness' import ต่อ → ใช้ชุดเดียวกับที่ชุดทดสอบอื่นโหลด (ไม่ต้องติด ?harness)
      // ยกเว้น hook (ไฟล์ชื่อขึ้นต้น use… เช่น usePanZoom ที่ EditorCanvas ใช้) → ติด ?harness ต่อ (ใช้ React ปลอมชุดเดียวกับคอมโพเนนต์)
      const res = next(specifier, context)
      if (harnessed && res && typeof res.url === 'string' && res.url.startsWith('file:') && !res.url.includes('?') &&
        /\/use[A-Z][A-Za-z]*\.tsx?$/.test(res.url) && !res.url.includes('/node_modules/')) {
        return { ...res, url: `${res.url}?harness` }
      }
      return res
    },
  })
}
