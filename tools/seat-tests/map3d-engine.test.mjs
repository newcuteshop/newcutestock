// ===== ทดสอบตัวขับผัง 3 มิติตัวจริง (components/seating/map3d/engine.ts → createEngine) บน DOM ปลอม — ไม่ใช้เบราว์เซอร์/เน็ต =====
// เน้นนิ้ว: ส่ง pointer event ที่ stage + TouchEvent ที่ window ตามลำดับของเบราว์เซอร์จริง แล้วดูว่าตัวขับยังจำนิ้วกี่นิ้ว/ท่าอะไร (qa.state())
// - 07/12/2569 Safari/Chrome ส่ง pointer event ของรายงานนิ้ว 1 ครั้งก่อน แล้วส่ง TouchEvent แยก "1 ตัวต่อชิ้นที่นิ้วแตะ" เวลาเดียวกัน
//   (สองนิ้วลงพร้อมกันบนคนละหน้าของฉาก) — เดิมนับรุ่นทุกตัว นิ้วจริงถูกทิ้ง = ถ่างซูมบน iPhone ไม่ติด
// - นิ้วค้าง (เหตุการณ์ปล่อยหาย) ยังถูกทิ้งเหมือนเดิม ; ตัดสินหลัง touchend ใช้ตำแหน่ง ณ เวลานั้น (นิ้วที่เหลือลากเร็วไม่ถูกทิ้ง)
// ไฟล์ engine.ts มี import ตอนรัน (@/lib/…) → โหลดผ่าน tsx-hooks (sucrase) แบบเดียวกับชุดทดสอบปุ่ม 3 มิติ
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

// ---------- DOM ปลอม (เท่าที่ตัวขับใช้) ----------
class El {
  constructor(tag = 'div') {
    this.tagName = tag
    this.style = { setProperty() {}, removeProperty() {} }
    this.cls = new Set()
    this.classList = {
      add: (...c) => c.forEach(x => this.cls.add(x)),
      remove: (...c) => c.forEach(x => this.cls.delete(x)),
      toggle: (c, v) => { const on = v === undefined ? !this.cls.has(c) : v; if (on) this.cls.add(c); else this.cls.delete(c); return on },
      contains: c => this.cls.has(c),
    }
    this.ls = new Map()
    this.captured = new Set()
    this.attrs = {}
    this.innerHTML = ''
    this.textContent = ''
    this.offsetWidth = 40
    this.offsetHeight = 18
    this.offsetParent = null
    this.hidden = false
    this.rect = { left: 0, top: 0, width: 390, height: 600 }
  }
  addEventListener(t, fn) { if (!this.ls.has(t)) this.ls.set(t, new Set()); this.ls.get(t).add(fn) }
  removeEventListener(t, fn) { this.ls.get(t)?.delete(fn) }
  emit(t, e) { for (const fn of Array.from(this.ls.get(t) || [])) fn(e) }
  count(t) { return this.ls.get(t)?.size || 0 }
  querySelectorAll() { return [] }
  querySelector() { return null }
  appendChild(c) { return c }
  append() {}
  remove() {}
  setAttribute(k, v) { this.attrs[k] = String(v) }
  getAttribute(k) { return this.attrs[k] ?? null }
  getBoundingClientRect() { const r = this.rect; return { ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height } }
  getClientRects() { return [] }
  setPointerCapture(id) { this.captured.add(id) }
  // เบราว์เซอร์ส่ง lostpointercapture ตามหลัง (คนละรอบ) — ตัวขับนับเหมือน pointerup
  releasePointerCapture(id) {
    if (!this.captured.delete(id)) return
    setTimeout(() => this.emit('lostpointercapture', { pointerId: id, type: 'lostpointercapture', target: this, clientX: 0, clientY: 0 }), 0)
  }
  focus() {}
  closest() { return null }
  contains() { return false }
}

const tick = () => new Promise(r => setTimeout(r, 0))
/** รอให้ตัวจับเวลา 0 ms (ตัวตัดสินหลัง touchend + lostpointercapture) ทำงานครบ */
const flush = async () => { await tick(); await tick(); await tick() }

export default async function (t) {
  installTsxHooks()
  const M = await t.load('lib/seatingMap3d.ts')
  const I = await t.load('lib/seatingItems.ts')
  const C = await t.load('lib/seatingChairs.ts')
  const { createEngine } = await import(pathToFileURL(path.join(t.repo, 'components/seating/map3d/engine.ts')).href)
  const deps = { catalog: I.ITEM_CATALOG, chairSlots: C.chairSlots, chairRadius: C.chairRadius }
  const items = [
    { id: 't1', type: 'round', x: 10, y: 10, w: 1.8, h: 1.8, rot: 0, label: 'A1', pub: true },
    { id: 't2', type: 'round', x: 20, y: 12, w: 1.8, h: 1.8, rot: 0, label: 'A2', pub: true },
  ]
  const scene = M.buildScene3d({ room: { w: 40, d: 30 }, viewRot: 0, items, mode: 'staff' }, deps)

  /** สร้างตัวขับบน DOM ปลอม → fn(f) → ทำลาย + คืนค่า global เดิม */
  async function withEngine(fn) {
    const KEYS = ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', 'matchMedia']
    const saved = KEYS.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
    const win = new El('window')
    win.devicePixelRatio = 3
    win.sessionStorage = { getItem: k => (k === 'm3d-qa' ? '1' : null) }
    const doc = new El('document')
    doc.createElement = tag => new El(tag)
    doc.createDocumentFragment = () => new El('#frag')
    doc.elementsFromPoint = () => []
    doc.getElementsByTagName = () => []
    let rafs = new Map(), rafId = 0
    const G = {
      window: win, document: doc, matchMedia: () => ({ matches: false }),
      requestAnimationFrame: cb => { rafs.set(++rafId, cb); return rafId },
      cancelAnimationFrame: id => { rafs.delete(id) },
    }
    for (const k of KEYS) Object.defineProperty(globalThis, k, { value: G[k], configurable: true, writable: true })
    const stage = new El('div'), world = new El('div'), labels = new El('div')
    const errors = []
    let eng = null
    try {
      eng = createEngine({ stage, world, labels, scene, legendOver: () => false, onView() {}, onTap() {}, onInteract() {}, onError: e => errors.push(e) })
      const face = new El('i') // หน้าของชิ้นในฉาก (ไม่ใช่ปุ่ม/[data-hud])
      const down = new Map() // นิ้วที่แตะกระจกอยู่จริง: id → { x, y }
      let clock = 5000
      const f = {
        eng, stage, win, errors, down,
        state: () => stage.m3d.state(),
        /** [จำนวนนิ้วที่ตัวขับจำ, ท่า] */
        now: () => { const s = stage.m3d.state(); return [s.ptrs, s.gest] },
        /** เรียกเฟรมที่รอ (วาดกล้อง) */
        frame() { const cbs = Array.from(rafs.values()); rafs.clear(); for (const cb of cbs) cb(performance.now()) },
        pe(type, id, x, y, o = {}) {
          stage.emit(type, {
            type, pointerId: id, clientX: x, clientY: y, pointerType: o.pointerType || 'touch', button: 0,
            ctrlKey: false, metaKey: false, altKey: false, target: o.target || face, preventDefault() {},
          })
        },
        /** TouchEvent ที่ window: touches = นิ้วที่แตะอยู่ (down) ; changed = รหัสที่เปลี่ยน ; ts = เวลาของรายงาน (ไม่ใส่ = รายงานใหม่) */
        te(type, changed, ts = (clock += 16)) {
          const T = Array.from(down, ([id, p]) => ({ identifier: id, clientX: p.x, clientY: p.y }))
          const CH = T.filter(q => changed.includes(q.identifier))
          if (type !== 'touchstart') for (const id of changed) if (!T.some(q => q.identifier === id)) CH.push({ identifier: id, clientX: 0, clientY: 0 })
          win.emit(type, { type, touches: T, changedTouches: CH, timeStamp: ts })
        },
        /** นิ้วลงทีละนิ้ว (รายงานของตัวเอง): pointerdown แล้ว touchstart */
        land(id, x, y) { down.set(id, { x, y }); f.pe('pointerdown', id, x, y); f.te('touchstart', [id]) },
        /** ยกนิ้วตามปกติ: pointerup แล้ว touchend (รายงานเดียวกัน) */
        lift(id) { const p = down.get(id); down.delete(id); f.pe('pointerup', id, p.x, p.y); f.te('touchend', [id]) },
        move(id, x, y) { down.set(id, { x, y }); f.pe('pointermove', id, x, y) },
      }
      await fn(f)
    } finally {
      try { eng?.destroy() } catch { /* ทดสอบที่ทำลายเองแล้ว */ }
      for (const [k, d] of saved) {
        if (d) Object.defineProperty(globalThis, k, d)
        else delete globalThis[k]
      }
    }
    return errors
  }

  t.test('นิ้วลงทีละรายงาน / สองนิ้วลงพร้อมกันใน TouchEvent ตัวเดียว = จำครบสองนิ้ว ท่าสองนิ้ว', async () => {
    const e1 = await withEngine(async f => {
      f.land(1, 100, 300)
      f.land(2, 250, 300)
      t.eq(f.now(), [2, 'two'], 'ลงทีละนิ้ว')
    })
    const e2 = await withEngine(async f => {
      f.down.set(1, { x: 100, y: 300 }); f.down.set(2, { x: 250, y: 300 })
      f.pe('pointerdown', 1, 100, 300); f.pe('pointerdown', 2, 250, 300)
      f.te('touchstart', [1, 2])
      t.eq(f.now(), [2, 'two'], 'ลงพร้อมกัน TouchEvent เดียว')
    })
    t.eq([e1.length, e2.length], [0, 0], 'ไม่มี error')
  })

  t.test('สองนิ้วลงพร้อมกันบนคนละชิ้น: TouchEvent แยกต่อชิ้น เวลาเดียวกัน = ไม่ทิ้งนิ้วจริง และถ่างซูมได้ (เดิมทิ้งทั้งคู่/ทิ้ง 1 นิ้ว)', async () => {
    // Chrome/WebKit: changedTouches ของทุกตัว = ทุกนิ้วที่ลงในรายงานนั้น
    await withEngine(async f => {
      f.down.set(1, { x: 100, y: 300 }); f.down.set(2, { x: 250, y: 300 })
      f.pe('pointerdown', 1, 100, 300); f.pe('pointerdown', 2, 250, 300)
      f.te('touchstart', [1, 2], 7000)
      t.eq(f.now(), [2, 'two'], 'หลัง TouchEvent ตัวแรก')
      f.te('touchstart', [1, 2], 7000)
      t.eq(f.now(), [2, 'two'], 'หลัง TouchEvent ตัวที่สอง (ชิ้นของนิ้วที่ 2) — ยังจำสองนิ้ว')
      f.frame()
      const z0 = f.state().Z
      f.move(1, 60, 300); f.move(2, 300, 300); f.frame()
      t.ok(f.state().Z > z0 * 1.2, `ถ่างนิ้วออก = ซูมเข้า (Z ${z0.toFixed(2)} → ${f.state().Z.toFixed(2)})`)
    })
    // แบบที่ changedTouches ของแต่ละตัว = เฉพาะนิ้วบนชิ้นนั้น
    await withEngine(async f => {
      f.down.set(1, { x: 100, y: 300 }); f.down.set(2, { x: 250, y: 300 })
      f.pe('pointerdown', 1, 100, 300); f.pe('pointerdown', 2, 250, 300)
      f.te('touchstart', [1], 7100); f.te('touchstart', [2], 7100)
      t.eq(f.now(), [2, 'two'], 'changedTouches แยกต่อชิ้น — ยังจำสองนิ้ว')
    })
    // ยกนิ้วหนึ่ง + วางอีกนิ้วในรายงานเดียวกัน (touchend กับ touchstart เวลาเดียวกัน)
    await withEngine(async f => {
      f.land(1, 100, 300)
      f.land(2, 250, 300)
      f.down.delete(2); f.pe('pointerup', 2, 250, 300)
      f.down.set(3, { x: 220, y: 480 }); f.pe('pointerdown', 3, 220, 480)
      f.te('touchend', [2], 7200)
      f.te('touchstart', [3], 7200)
      await flush()
      t.eq(f.now(), [2, 'two'], 'ยก+วางในรายงานเดียว: นิ้ว 1 และ 3 ยังอยู่')
    })
  })

  t.test('นิ้วค้าง (เหตุการณ์ปล่อยหาย) ยังถูกทิ้ง: หลัง touchend / ตอนนิ้วใหม่ลง / นิ้วค้างอยู่ติดนิ้วใหม่', async () => {
    await withEngine(async f => {
      f.land(1, 100, 300)
      f.down.delete(1); f.te('touchend', [1]) // pointerup หาย
      await flush()
      t.eq(f.now(), [0, null], 'pointerup หาย: ทิ้งหลัง touchend')
      f.land(2, 200, 200)
      t.eq(f.now(), [1, 'pan'], 'นิ้วใหม่ลากเลื่อนตามปกติ')
    })
    await withEngine(async f => {
      f.land(1, 100, 300)
      f.down.delete(1) // pointerup และ touchend หายทั้งคู่
      f.down.set(2, { x: 300, y: 500 }); f.pe('pointerdown', 2, 300, 500)
      t.eq(f.now(), [2, 'two'], 'ก่อน touchstart: นิ้วค้าง + นิ้วใหม่')
      f.te('touchstart', [2])
      t.eq(f.now(), [1, 'pan'], 'touchstart ทิ้งนิ้วค้าง → เลื่อนด้วยนิ้วใหม่')
    })
    await withEngine(async f => {
      f.land(1, 100, 300)
      f.down.delete(1)
      f.land(2, 110, 305)
      t.eq(f.now(), [1, 'pan'], 'นิ้วค้างห่างนิ้วใหม่ 11px ก็ยังทิ้ง (นิ้วเก่าจับคู่นิ้วที่เพิ่งวางไม่ได้)')
    })
    await withEngine(async f => {
      f.land(1, 100, 300); f.land(2, 200, 300); f.land(3, 320, 300)
      f.down.delete(2); f.te('touchend', [2]) // pointerup ของนิ้วกลางหาย
      await flush()
      t.eq(f.now(), [2, 'two'], 'สามนิ้ว นิ้วกลางค้าง → เหลือสองนิ้วจริง ถ่างต่อได้')
    })
    // นิ้วค้างคนละรายงานแต่บังเอิญเวลาเดียวกับรายงานถัดไปไม่ได้ — รายงานใหม่ (เวลาใหม่) นับรุ่นใหม่เสมอ
    await withEngine(async f => {
      f.land(1, 100, 300)
      f.down.delete(1) // หายหมด
      f.down.set(2, { x: 300, y: 500 }); f.pe('pointerdown', 2, 300, 500)
      f.te('touchstart', [2], 9000)
      f.te('touchstart', [2], 9000) // ตัวที่สองของรายงานเดียวกัน
      t.eq(f.now(), [1, 'pan'], 'TouchEvent ซ้ำในรายงานเดียวกันไม่ทำให้นิ้วค้างรอด/นิ้วใหม่หลุด')
    })
  })

  t.test('ยกนิ้วหนึ่งระหว่างถ่าง แล้วนิ้วที่เหลือลากเร็วก่อนตัวตัดสินหลัง touchend ทำงาน = ไม่ถูกทิ้ง (เดิมเกิน 96px = หลุด)', async () => {
    for (const jump of [40, 120, 200]) {
      await withEngine(async f => {
        f.land(1, 100, 300); f.land(2, 250, 300)
        f.lift(2)
        f.move(1, 100 + jump, 300) // pointermove ของเฟรมถัดไปมาก่อนตัวจับเวลา
        await flush()
        t.eq(f.now(), [1, 'pan'], `นิ้วที่เหลือลาก ${jump}px ก่อนตัดสิน → ยังเลื่อนต่อ`)
      })
    }
  })

  t.test('นิ้วบนปุ่ม/แผงบนแผนที่ไม่ยุ่งกับนิ้วที่เลื่อนอยู่ ; ระบบยกเลิกท่า (touchcancel) = ล้างหมด ; ปิดผัง = ถอดตัวฟังที่ window', async () => {
    await withEngine(async f => {
      f.land(1, 100, 300)
      const hud = new El('button'); hud.closest = () => hud
      f.down.set(9, { x: 360, y: 40 }); f.pe('pointerdown', 9, 360, 40, { target: hud }); f.te('touchstart', [9])
      f.down.delete(9); f.pe('pointerup', 9, 360, 40, { target: hud }); f.te('touchend', [9])
      await flush()
      t.eq(f.now(), [1, 'pan'], 'นิ้วบนปุ่มไม่รบกวน')
    })
    const errs = await withEngine(async f => {
      f.land(1, 100, 300); f.land(2, 250, 300)
      f.pe('pointercancel', 1, 100, 300); f.pe('pointercancel', 2, 250, 300)
      f.down.clear(); f.te('touchcancel', [1, 2])
      await flush()
      t.eq(f.now(), [0, null], 'touchcancel ล้างหมด')
    })
    t.eq(errs.length, 0, 'ไม่มี error')
    const errs2 = await withEngine(async f => {
      t.eq(['touchstart', 'touchend', 'touchcancel'].map(k => f.win.count(k)), [1, 1, 1], 'เปิดอยู่: ฟัง TouchEvent ที่ window อย่างละ 1')
      f.land(1, 100, 300)
      f.down.delete(1); f.te('touchend', [1]) // ตัวตัดสินรออยู่
      f.eng.destroy()
      t.eq(['touchstart', 'touchend', 'touchcancel'].map(k => f.win.count(k)), [0, 0, 0], 'ปิดแล้ว: ถอดครบ')
      await flush()
    })
    t.eq(errs2.length, 0, 'ตัวตัดสินที่รออยู่ไม่ทำงานหลังปิด (ไม่มี error)')
  })
}
