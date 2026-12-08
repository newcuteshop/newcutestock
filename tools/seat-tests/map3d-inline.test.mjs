// ===== ทดสอบผัง 3 มิติในหน้าแขก (08/12/2569) — บอสสั่ง "ผังของแขกให้โชว์เป็น 3D เท่านั้นครับ ไม่ต้องมีปุ่มกดเปลี่ยนรูปแบบ" =====
// 1) ตัวเลือกผัง + กันหน้าเว็บดับซ้ำ (lib/seatingMap3dGuard.ts — ฟังก์ชันล้วน) รวมลำดับ "ดับ → เปิดใหม่ → 2 มิติ 24 ชม. → กลับมา 3 มิติ"
// 2) จุด "อยู่ตรงไหน" ในฉาก (lm / landmarkHits / landmarkLabels / landmarkBuildings / landmarkRingHtml / landmarkCam) + มุมแรกที่โต๊ะของแขกทุกความกว้าง
// 3) ตัวขับจริงแบบ inline บน DOM ปลอม: ล้อเมาส์ซูมเฉพาะกด Ctrl/⌘ · กันซูมทั้งหน้าของ Safari เฉพาะตอนมีนิ้วบนผัง · นิ้วนอกกล่องร่วมถ่าง
//    · ไม่ดึงโฟกัสเอง (คลิกเมาส์ = โฟกัสแบบไม่เลื่อนหน้า) · เน้นจุด/เลิกเน้น · แจ้งเฟรมแรกครั้งเดียว · ปิดแล้วถอดตัวฟังที่ window ครบ
//    กรอบเต็มจอของหลังร้าน (ไม่ส่ง inline) ยังทำแบบเดิม
// 4) ตรวจโค้ด: ไม่มี autofocus / ไม่เลื่อนหน้าเอง · ผัง 2 มิติโหลดเฉพาะตอนสำรอง · คำแนะนำนับเวลาหลังเห็นบนจอ
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

// ---------- DOM ปลอม (เท่าที่ตัวขับใช้ — แบบเดียวกับ map3d-engine.test.mjs + จดการโฟกัส/ลูก/การถอด) ----------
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
    this.kids = []
    this.focusCalls = []
    this.removed = false
    this.innerHTML = ''
    this.textContent = ''
    this.className = ''
    this.offsetWidth = 40
    this.offsetHeight = 18
    this.offsetParent = null
    this.hidden = false
    this.rect = { left: 0, top: 0, width: 390, height: 480 }
  }
  addEventListener(t, fn) { if (!this.ls.has(t)) this.ls.set(t, new Set()); this.ls.get(t).add(fn) }
  removeEventListener(t, fn) { this.ls.get(t)?.delete(fn) }
  emit(t, e) { for (const fn of Array.from(this.ls.get(t) || [])) fn(e) }
  count(t) { return this.ls.get(t)?.size || 0 }
  querySelectorAll() { return [] }
  querySelector() { return null }
  appendChild(c) { this.kids.push(c); return c }
  append(...c) { this.kids.push(...c) }
  remove() { this.removed = true }
  setAttribute(k, v) { this.attrs[k] = String(v) }
  getAttribute(k) { return this.attrs[k] ?? null }
  getBoundingClientRect() { const r = this.rect; return { ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height } }
  getClientRects() { return [] }
  setPointerCapture(id) { this.captured.add(id) }
  releasePointerCapture(id) {
    if (!this.captured.delete(id)) return
    setTimeout(() => this.emit('lostpointercapture', { pointerId: id, type: 'lostpointercapture', target: this, clientX: 0, clientY: 0 }), 0)
  }
  focus(o) { this.focusCalls.push(o) }
  closest() { return null }
  contains(n) { return n === this }
}

const tick = () => new Promise(r => setTimeout(r, 0))
const flush = async () => { await tick(); await tick(); await tick() }

export default async function (t) {
  installTsxHooks()
  const G = await t.load('lib/seatingMap3dGuard.ts')
  const M = await t.load('lib/seatingMap3d.ts')
  const I = await t.load('lib/seatingItems.ts')
  const C = await t.load('lib/seatingChairs.ts')
  const deps = { catalog: I.ITEM_CATALOG, chairSlots: C.chairSlots, chairRadius: C.chairRadius }
  let seq = 0
  const item = (type, extra = {}) => {
    const d = I.ITEM_CATALOG[type]
    return { id: 'i' + (++seq), type, x: 20, y: 15, w: d ? d.w : 2, h: d ? d.h : 2, rot: 0, ...extra }
  }
  const table = (extra = {}) => item('table', { shape: 'rect', role: 'guest', seats: 10, w: 2.4, h: 1.4, prefix: 'A', num: 21, ...extra })

  // ฉากหน้าแขก: โต๊ะของแขก A21 + ห้องน้ำ 2 จุด (จุดหนึ่งในอาคาร) + บุฟเฟต์ + ทางเข้าหลัก + โต๊ะอื่น
  const tb = table({ x: 12, y: 12 })
  const bld = item('building', { x: 44, y: 10, w: 12, h: 10, label: 'ศาลา' })
  const wc1 = item('restroom', { x: 44, y: 10, label: 'ห้องน้ำหญิง' })
  const wc2 = item('restroom', { x: 4, y: 34, label: '' })
  const food = item('buffet', { x: 26, y: 22 })
  const gate = item('entrance', { x: 24, y: 39, main: true })
  const other = table({ x: 30, y: 6, num: 22 })
  const ITEMS = [tb, bld, wc1, wc2, food, gate, other]
  const scene = M.buildScene3d({ room: { w: 56, d: 40 }, viewRot: 0, items: ITEMS, mode: 'guest', highlightId: tb.id, highlightLabel: null, chairs: null }, deps)
  const idxOf = it => scene.items.findIndex(x => x.id === it.id)

  // =====================================================================
  t.test('ตัวเลือกผังหน้าแขก: อ่านธง (try/off:<เวลา>) ผิดรูปแบบ = ไม่มีธง ; ไฟล์ไม่มี import ตอนรัน', () => {
    t.eq(G.parseGuard('try:1700000000000'), { kind: 'try', t: 1700000000000 })
    t.eq(G.parseGuard(' off:5 '), { kind: 'off', t: 5 })
    for (const bad of [null, undefined, '', 'try', 'try:', 'try:abc', 'try:-5', 'try:0', 'boom:5', 'try:5x', 'try:12345678901234567', 42]) {
      t.eq(G.parseGuard(bad), null, `อ่าน ${JSON.stringify(bad)} ไม่ได้`)
    }
    t.eq(G.tryFlag(1234.6), 'try:1235')
    t.eq(G.offFlag(99), 'off:99')
    t.eq([G.GUARD_KEY, G.GUARD_RECENT_MS, G.GUARD_BLOCK_MS], ['seat-m3d-guard', 10 * 60 * 1000, 24 * 60 * 60 * 1000])
    t.ok(G.GUARD_CLEAR_MS >= 1000 && G.GUARD_CLEAR_MS <= 10000, `ล้างธงหลังเฟรมแรก 1–10 วินาที (${G.GUARD_CLEAR_MS})`)
    const src = t.readText('lib/seatingMap3dGuard.ts')
    t.ok(!/^import (?!type )/m.test(src), 'lib/seatingMap3dGuard.ts ห้าม import ตอนรัน')
  })

  t.test('ตัวเลือกผังหน้าแขก: 3 มิติเป็นค่าปกติ ; ไม่รองรับ CSS 3D / ดับระหว่างสร้างผัง / ยังอยู่ในช่วงพัก = 2 มิติ', () => {
    const now = 1_800_000_000_000
    const ch = (css3d, raw, at = now) => G.chooseGuestMap({ css3d, raw, now: at })
    t.eq(ch(true, null), { mode: '3d', reason: 'ok', write: undefined }, 'ไม่มีธง = 3 มิติ ไม่ต้องเขียน')
    t.eq(ch(false, null), { mode: '2d', reason: 'no-css3d', write: undefined }, 'ไม่รองรับ CSS 3D = 2 มิติ')
    t.eq(ch(true, 'try:' + (now - 5000)), { mode: '2d', reason: 'crashed', write: 'off:' + now }, 'ธง try ที่เพิ่งตั้ง = ดับมา → 2 มิติ + พัก 24 ชม.')
    t.eq(ch(true, 'try:' + (now - G.GUARD_RECENT_MS + 1)).reason, 'crashed', 'ธง try อายุไม่ถึง 10 นาที = ดับ')
    t.eq(ch(true, 'try:' + (now - G.GUARD_RECENT_MS - 1)), { mode: '3d', reason: 'ok', write: null }, 'ธง try เก่ากว่า 10 นาที = ลบทิ้ง ใช้ 3 มิติ')
    t.eq(ch(true, 'off:' + (now - 3600_000)), { mode: '2d', reason: 'cooldown', write: undefined }, 'พักอยู่ = 2 มิติ ไม่แตะธง')
    t.eq(ch(true, 'off:' + (now - G.GUARD_BLOCK_MS - 1)), { mode: '3d', reason: 'ok', write: null }, 'พักครบ 24 ชม. = ลบธง กลับมา 3 มิติ')
    t.eq(ch(false, 'off:' + (now - 5)).reason, 'cooldown', 'พักอยู่ + ไม่รองรับ = ยังเป็น 2 มิติ')
    t.eq(ch(false, 'try:' + (now - 5)), { mode: '2d', reason: 'crashed', write: 'off:' + now })
    t.eq(ch(true, 'garbage'), { mode: '3d', reason: 'ok', write: null }, 'ธงอ่านไม่ออก = ลบทิ้ง')
    t.eq(ch(true, 'try:' + (now + 30_000)).reason, 'crashed', 'นาฬิกาคลาดไม่เกิน 1 นาที = ยังนับ')
    t.eq(ch(true, 'try:' + (now + 3600_000)), { mode: '3d', reason: 'ok', write: null }, 'ธงจากอนาคต (ตั้งนาฬิกาใหม่) = ลบทิ้ง')
    t.eq(ch(true, 'off:' + (now + 3600_000)), { mode: '3d', reason: 'ok', write: null }, 'ธงพักจากอนาคต = ลบทิ้ง')
  })

  t.test('กันดับซ้ำทั้งลำดับ (localStorage จำลอง): ดับระหว่างสร้าง → เปิดใหม่ = 2 มิติ 24 ชม. → กลับมา 3 มิติ ; ใช้ปกติไม่เคยติด', () => {
    const store = new Map()
    const open = at => {
      const c = G.chooseGuestMap({ css3d: true, raw: store.has(G.GUARD_KEY) ? store.get(G.GUARD_KEY) : null, now: at })
      if (c.write === null) store.delete(G.GUARD_KEY)
      else if (c.write !== undefined) store.set(G.GUARD_KEY, c.write)
      return c.mode
    }
    let now = 1_800_000_000_000
    // ใช้ปกติ: ตั้งธงก่อนสร้าง → เฟรมแรก + 4 วิ → ล้าง
    for (let i = 0; i < 3; i++) {
      t.eq(open(now), '3d', `ครั้งที่ ${i + 1} ใช้ปกติ = 3 มิติ`)
      store.set(G.GUARD_KEY, G.tryFlag(now + 100))
      store.delete(G.GUARD_KEY)
      now += 60_000
    }
    // ดับระหว่างสร้าง (ธงค้าง) → LINE โหลดหน้าใหม่ใน 3 วินาที
    t.eq(open(now), '3d')
    store.set(G.GUARD_KEY, G.tryFlag(now + 50))
    now += 3000
    t.eq(open(now), '2d', 'เปิดใหม่หลังดับ = 2 มิติ')
    t.ok(String(store.get(G.GUARD_KEY)).startsWith('off:'), 'ตั้งธงพัก')
    t.eq(open(now + 3600_000), '2d', 'ชั่วโมงต่อมา = ยังพัก')
    t.eq(open(now + 23 * 3600_000), '2d', '23 ชั่วโมงต่อมา = ยังพัก')
    t.eq(open(now + 24 * 3600_000 + 1000), '3d', 'ครบ 24 ชั่วโมง = ลอง 3 มิติใหม่')
    t.ok(!store.has(G.GUARD_KEY), 'ลบธงพักแล้ว')
    // ปิดแอปทิ้งไว้นานหลังดับ (> 10 นาที) = ไม่นับว่าดับซ้ำ (อาจปิดเอง)
    store.set(G.GUARD_KEY, G.tryFlag(now))
    t.eq(open(now + 11 * 60_000), '3d', 'ธง try เก่ากว่า 10 นาที = 3 มิติ')
  })

  // =====================================================================
  t.test('จุด "อยู่ตรงไหน" ในฉาก: ประเภทตามแคตตาล็อก (ทางเข้าไม่นับ — มีหมุดของตัวเอง) ป้าย = ชื่อสั้นของชิ้น', () => {
    t.eq(scene.lm.length, scene.items.length, 'มีช่องต่อชิ้นครบ')
    const k = it => scene.lm[idxOf(it)]
    t.eq([k(wc1)?.key, k(wc2)?.key, k(food)?.key], ['restroom', 'restroom', 'food'])
    t.eq([k(tb), k(gate), k(bld), k(other)], [null, null, null, null], 'โต๊ะ/ทางเข้า/อาคาร ไม่ใช่จุด')
    t.eq(k(wc1).text, 'ห้องน้ำหญิง', 'ป้าย = ชื่อของชิ้น')
    t.eq(k(wc2).text, 'ห้องน้ำ', 'ไม่มีชื่อ = ชื่อชนิดภาษาไทย')
    t.ok(scene.lm.every(m => !m || (m.z >= 0.3 && Number.isFinite(m.z))), 'หมุดลอยเหนือของ')
    for (const b of I.LANDMARK_BUTTONS) {
      t.ok(Object.values(I.ITEM_CATALOG).some(d => d.landmark === b.key), `ปุ่ม "${b.th}" มีชนิดของที่ตรงกันในแคตตาล็อก`)
    }
    t.eq(M.landmarkHits(scene, 'restroom'), [idxOf(wc1), idxOf(wc2)].sort((a, b) => a - b))
    t.eq(M.landmarkHits(scene, null), [])
    t.eq(M.landmarkHits(scene, 'parking'), [], 'ไม่มีจุดประเภทนั้น')
    t.eq(M.landmarkHits(scene, 'entrance'), [], 'ทางเข้าไม่ซ้ำกับหมุด "ทางเข้า"')
  })

  t.test('จุด "อยู่ตรงไหน": หมุด (ความสำคัญสูง) + วงบนพื้น + อาคารที่ต้องเปิดหลังคา + กล้องเห็นทุกจุดพร้อมโต๊ะของแขก', () => {
    const idx = M.landmarkHits(scene, 'restroom')
    const lbs = M.landmarkLabels(scene, idx)
    t.eq(lbs.map(l => l.kind + '/' + l.anchor), ['lm/pin', 'lm/pin'], 'หมุดแบบ pin (ปักบนจุด)')
    t.eq(lbs.map(l => l.text).sort(), ['ห้องน้ำ', 'ห้องน้ำหญิง'].sort(), 'ป้ายทุกจุด')
    t.ok(lbs.every(l => l.pri >= 900), 'หมุดสำคัญกว่าป้ายทั่วไป')
    t.eq(M.landmarkBuildings(scene, idx), [scene.bldOf[idxOf(wc1)]], 'เปิดหลังคาอาคารที่มีห้องน้ำ')
    t.ok(scene.bldOf[idxOf(wc1)] >= 0 && scene.bldOf[idxOf(wc2)] === -1, 'ห้องน้ำหญิงอยู่ในศาลา ห้องน้ำอีกจุดอยู่นอกอาคาร')
    const ring = M.landmarkRingHtml(scene, idx)
    t.eq((ring.match(/data-lm="/g) ?? []).length, 2, 'วงละจุด')
    t.ok(ring.includes(M.LM_COLOR) && ring.includes('#FFFFFF') && !/NaN|undefined/.test(ring), 'วงขาว-น้ำเงิน ไม่มีค่าเสีย')
    t.ok(!/box-shadow|filter|animation/.test(ring), 'วงเรียบ ไม่มีเงา/เรืองแสง/แอนิเมชัน')
    const f = { vw: 390, vh: 420, W: scene.W, D: scene.D }
    const ctx = { ...f, pad: M.INLINE_PAD, viewRot: 0, focus: true }
    const cur = { tx: 12, ty: 12, Z: 24, yaw: 33, tilt: 46 }
    const cam = M.landmarkCam(scene, idx, ctx, cur)
    t.ok(cam, 'มีกล้อง')
    t.eq(cam.yaw, 33, 'ทิศเดิมของแขก (ไม่หมุนให้งง)')
    t.ok(cam.tilt >= 40 && cam.Z <= 30, `มุมเอียง ซูมไม่เกิน 30 (tilt ${cam.tilt}, Z ${cam.Z.toFixed(1)})`)
    for (const it of [wc1, wc2, tb]) {
      const p = M.project(it.x, it.y, 0, cam, f)
      t.ok(p && p.x > 0 && p.x < f.vw && p.y > 0 && p.y < f.vh, `${it.type} ${it.label || it.id} อยู่ในจอ (${p && p.x.toFixed(0)},${p && p.y.toFixed(0)})`)
    }
    const top = M.landmarkCam(scene, idx, ctx, { ...cur, tilt: 0 })
    t.eq(top.tilt, 0, 'ดูมุมบนอยู่ = มุมบนต่อ')
    const one = M.landmarkCam(scene, [idxOf(food)], ctx, cur)
    t.ok(one.Z <= 30, 'จุดเดียวไม่ซูมจนไม่รู้ว่าอยู่ตรงไหน (อย่างน้อย 14 ม.)')
    t.eq(M.landmarkCam(scene, [], ctx, cur), null, 'ไม่มีจุด = ไม่ขยับ')
  })

  t.test('มุมแรกของผังในหน้า: มีโต๊ะของแขก = ที่โต๊ะทุกความกว้าง (FitCtx.focus) ; ไม่มีโต๊ะ = ทั้งงานแบบเอียง', () => {
    const wide = { vw: 720, vh: 560, W: scene.W, D: scene.D }
    const a = M.openCam(scene, { ...wide, pad: M.INLINE_PAD, viewRot: 0, focus: true })
    const b = M.openCam(scene, { ...wide, pad: M.INLINE_PAD, viewRot: 0, focus: false })
    const pa = M.project(tb.x, tb.y, 0, a, wide)
    t.ok(pa && pa.x > 0 && pa.x < wide.vw && pa.y > 0 && pa.y < wide.vh, 'โต๊ะของแขกอยู่ในจอ')
    t.ok(a.Z > b.Z * 1.2, `กล่องกว้าง 720px ก็เปิดมาที่โต๊ะ (Z ${a.Z.toFixed(1)} > ทั้งงาน ${b.Z.toFixed(1)})`)
    t.ok(a.tilt > 30, 'มุมเอียง (เห็นความสูงของอาคาร/ของรอบโต๊ะ)')
    const plain = M.buildScene3d({ room: { w: 56, d: 40 }, viewRot: 0, items: ITEMS, mode: 'guest', highlightId: null, highlightLabel: null, chairs: null }, deps)
    const c = M.openCam(plain, { ...wide, pad: M.INLINE_PAD, viewRot: 0, focus: true })
    t.eq(c, M.tiltCam(plain, { ...wide, pad: M.INLINE_PAD, viewRot: 0, focus: true }), 'ไม่มีโต๊ะ = ทั้งงานแบบเอียง (เท่าปุ่ม "ทั้งผัง")')
    t.eq(M.INLINE_PAD, { l: 8, r: 60, t: 58, b: 12 }, 'ระยะเผื่อปุ่มของผังในหน้า (ปุ่มข้างขวา 44px + คำอธิบายสี/หมุดบนซ้าย)')
  })

  // =====================================================================
  installTsxHooks()
  const { createEngine } = await import(pathToFileURL(path.join(t.repo, 'components/seating/map3d/engine.ts')).href)

  /** ตัวขับบน DOM ปลอม: o.inline / o.landmark / o.scene ; fn(f) ; ทำลาย + คืนค่า global เดิม */
  async function withEngine(o, fn) {
    const KEYS = ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', 'matchMedia']
    const saved = KEYS.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
    const win = new El('window')
    win.devicePixelRatio = 3
    win.sessionStorage = { getItem: k => (k === 'm3d-qa' ? '1' : null) }
    const doc = new El('document')
    const made = []
    doc.createElement = tag => { const e = new El(tag); made.push(e); return e }
    doc.createDocumentFragment = () => new El('#frag')
    doc.createTextNode = text => ({ nodeType: 3, textContent: text })
    doc.elementsFromPoint = () => []
    doc.getElementsByTagName = () => []
    const rafs = new Map()
    let rafId = 0
    const GL = {
      window: win, document: doc,
      matchMedia: q => ({ matches: !!o.reduce && /reduce/.test(q) }),
      requestAnimationFrame: cb => { rafs.set(++rafId, cb); return rafId },
      cancelAnimationFrame: id => { rafs.delete(id) },
    }
    for (const k of KEYS) Object.defineProperty(globalThis, k, { value: GL[k], configurable: true, writable: true })
    const stage = new El('div'), world = new El('div'), labels = new El('div')
    const face = new El('i') // หน้าของชิ้นในฉาก
    const box = new El('div') // กล่องผังทั้งกล่อง (hudRoot)
    const barBtn = new El('button') // ปุ่มในแถบล่างของกล่อง
    const inBox = new Set([box, stage, world, labels, face, barBtn])
    box.contains = n => inBox.has(n)
    stage.contains = n => n === stage || n === face || n === world || n === labels
    const page = new El('p') // ข้อความของหน้าเว็บนอกกล่องผัง
    const errors = []
    const frames = []
    let eng = null
    try {
      eng = createEngine({
        stage, world, labels, scene: o.scene || scene, hudRoot: box, legendOver: () => false,
        onView() {}, onTap() {}, onInteract() {}, onError: e => errors.push(e),
        inline: o.inline, landmark: o.landmark ?? null, onFirstFrame: () => frames.push(1),
      })
      const down = new Map()
      let clock = 5000
      const ev = (type, id, x, y, target, extra = {}) => {
        let prevented = false
        const e = {
          type, pointerId: id, clientX: x, clientY: y, pointerType: 'touch', button: 0, buttons: 1, isPrimary: false,
          ctrlKey: false, metaKey: false, altKey: false, target, timeStamp: extra.ts ?? (clock += 16), preventDefault() { prevented = true }, ...extra,
        }
        return { e, prevented: () => prevented }
      }
      const f = {
        eng, stage, world, labels, box, win, doc, made, errors, frames, down, page, barBtn,
        state: () => stage.m3d.state(),
        now: () => { const s = stage.m3d.state(); return [s.ptrs, s.gest] },
        frame() { const cbs = Array.from(rafs.values()); rafs.clear(); for (const cb of cbs) cb(performance.now() + 10_000) },
        /** เหตุการณ์ของนิ้ว/เมาส์บนผัง: window (capture) ก่อน แล้วจึง stage — แบบเบราว์เซอร์จริง */
        pe(type, id, x, y, extra = {}) {
          const { e, prevented } = ev(type, id, x, y, extra.target || face, extra)
          win.emit(type, e); stage.emit(type, e)
          return prevented()
        },
        /** เหตุการณ์ของนิ้วนอกกล่องผัง: ถึงแค่ window (เป้าอยู่ในหน้าเว็บ) */
        po(type, id, x, y, extra = {}) {
          const { e, prevented } = ev(type, id, x, y, extra.target || page, extra)
          win.emit(type, e)
          return prevented()
        },
        te(type, changed, ts = (clock += 16)) {
          const T = Array.from(down, ([id, p]) => ({ identifier: id, clientX: p.x, clientY: p.y }))
          const CH = T.filter(q => changed.includes(q.identifier))
          if (type !== 'touchstart') for (const id of changed) if (!T.some(q => q.identifier === id)) CH.push({ identifier: id, clientX: 0, clientY: 0 })
          win.emit(type, { type, touches: T, changedTouches: CH, timeStamp: ts })
        },
        land(id, x, y, extra) { down.set(id, { x, y }); f.pe('pointerdown', id, x, y, extra); f.te('touchstart', [id]) },
        landOut(id, x, y, extra) { down.set(id, { x, y }); f.po('pointerdown', id, x, y, extra); f.te('touchstart', [id]) },
        lift(id) { const p = down.get(id); down.delete(id); f.pe('pointerup', id, p.x, p.y); f.te('touchend', [id]) },
        liftOut(id) { const p = down.get(id); down.delete(id); f.po('pointerup', id, p.x, p.y); f.te('touchend', [id]) },
        move(id, x, y) { down.set(id, { x, y }); f.pe('pointermove', id, x, y) },
        moveOut(id, x, y) { down.set(id, { x, y }); f.po('pointermove', id, x, y) },
        wheel(extra = {}) {
          let prevented = false
          stage.emit('wheel', { type: 'wheel', deltaY: -120, deltaMode: 0, clientX: 195, clientY: 240, ctrlKey: false, metaKey: false, target: face, preventDefault() { prevented = true }, ...extra })
          return prevented
        },
        gesture(type = 'gesturestart') {
          let prevented = false
          doc.emit(type, { type, preventDefault() { prevented = true } })
          return prevented
        },
      }
      f.frame()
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

  t.test('ตัวขับ inline: ล้อเมาส์เฉยๆ = เลื่อนหน้าเว็บ (ไม่กัน ไม่ซูม) ; Ctrl/⌘ + ล้อ / ถ่างทัชแพด = ซูม ; กรอบเต็มจอซูมด้วยล้อเหมือนเดิม', async () => {
    const e1 = await withEngine({ inline: true }, async f => {
      const z0 = f.state().Z
      t.eq(f.wheel(), false, 'ไม่ preventDefault — หน้าเว็บเลื่อนตามล้อ')
      t.eq(f.state().Z, z0, 'ผังไม่ซูม')
      t.eq(f.wheel({ ctrlKey: true }), true, 'Ctrl + ล้อ = กันหน้า')
      t.ok(f.state().Z > z0, 'Ctrl + ล้อ = ซูมผัง')
      const z1 = f.state().Z
      t.eq(f.wheel({ metaKey: true, deltaY: 120 }), true, '⌘ + ล้อ = กันหน้า')
      t.ok(f.state().Z < z1, '⌘ + ล้อลง = ซูมออก')
    })
    const e2 = await withEngine({ inline: false }, async f => {
      const z0 = f.state().Z
      t.eq(f.wheel(), true, 'กรอบเต็มจอ: ล้อเฉยๆ ซูมเหมือนเดิม')
      t.ok(f.state().Z > z0)
    })
    t.eq([e1.length, e2.length], [0, 0], 'ไม่มี error')
  })

  t.test('ตัวขับ inline: กันซูมทั้งหน้าของ Safari เฉพาะตอนมีนิ้วบนผัง (สองนิ้วนอกผัง = หน้าเว็บถ่างซูมได้) ; กรอบเต็มจอกันเสมอ', async () => {
    await withEngine({ inline: true }, async f => {
      t.eq(f.gesture(), false, 'ไม่มีนิ้วบนผัง: ไม่กัน gesturestart')
      f.landOut(7, 30, 700); f.landOut(8, 200, 760)
      t.eq([f.gesture(), f.gesture('gesturechange')], [false, false], 'สองนิ้วนอกผัง: หน้าเว็บถ่างซูมได้')
      t.eq(f.now(), [0, null], 'นิ้วนอกผังไม่ขยับผัง')
      f.liftOut(7); f.liftOut(8)
      f.land(1, 100, 200)
      t.eq([f.gesture(), f.gesture('gesturechange')], [true, true], 'มีนิ้วบนผัง: กัน gesturestart/gesturechange')
      f.lift(1)
      await flush()
      t.eq(f.gesture(), false, 'ยกนิ้วแล้ว: ไม่กันอีก')
    })
    await withEngine({ inline: false }, async f => {
      t.eq(f.gesture(), true, 'กรอบเต็มจอ: กันเสมอ')
      t.eq(f.doc.count('gesturechange'), 0, 'กรอบเต็มจอไม่ฟัง gesturechange (แบบเดิม)')
    })
  })

  t.test('ตัวขับ inline: นิ้วที่สองวางนอกกล่องร่วมถ่าง ; วางนอกก่อนไม่เกิน 350ms (ยังไม่ขยับ) ก็ร่วม ; ยกนิ้วบนผัง = นิ้วนอกเลื่อนต่อ ; นิ้วบนผังค้าง = ทิ้งนิ้วนอกด้วย', async () => {
    const errs = await withEngine({ inline: true }, async f => {
      f.land(1, 150, 300)
      f.landOut(9, 200, 520) // ใต้กล่องผัง (นิ้วถ่างเลยขอบล่าง)
      t.eq([f.now(), f.stage.m3d.outside()], [[2, 'two'], 1], 'นิ้วนอกกล่องร่วมเป็นท่าสองนิ้ว')
      t.ok(f.gesture(), 'มีนิ้วบนผัง = กันซูมทั้งหน้า (Safari)')
      f.frame()
      const z0 = f.state().Z
      f.move(1, 120, 250); f.moveOut(9, 240, 600); f.frame()
      t.ok(f.state().Z > z0 * 1.15, `ถ่างออก (นิ้วหนึ่งนอกกล่อง) = ซูมเข้า (Z ${z0.toFixed(1)} → ${f.state().Z.toFixed(1)})`)
      f.lift(1)
      await flush()
      t.eq(f.now(), [1, 'pan'], 'ยกนิ้วบนผังตามปกติ: นิ้วนอกยังลากเลื่อนต่อได้ (แบบผัง 2 มิติ)')
      f.liftOut(9)
      await flush()
      t.eq(f.now(), [0, null], 'ยกครบ = ไม่มีนิ้ว')
    })
    t.eq(errs.length, 0, 'ไม่มี error')
    await withEngine({ inline: true }, async f => {
      f.landOut(9, 200, 520, { ts: 1000 })
      f.land(1, 150, 300, { ts: 1200 })
      t.eq([f.now(), f.stage.m3d.outside()], [[2, 'two'], 1], 'นิ้วนอกที่วางก่อน 200ms ร่วมถ่าง')
    })
    await withEngine({ inline: true }, async f => {
      f.landOut(9, 200, 520, { ts: 1000 })
      f.land(1, 150, 300, { ts: 1500 })
      t.eq([f.now(), f.stage.m3d.outside()], [[1, 'pan'], 0], 'วางนอกก่อนนานเกิน 350ms = ไม่ร่วม (กำลังเลื่อนหน้าเว็บอยู่)')
    })
    await withEngine({ inline: true }, async f => {
      f.landOut(9, 200, 520, { ts: 1000 })
      f.moveOut(9, 200, 560)
      f.land(1, 150, 300, { ts: 1100 })
      t.eq(f.stage.m3d.outside(), 0, 'นิ้วนอกที่ขยับไปแล้ว (เลื่อนหน้าเว็บ) = ไม่ร่วม')
    })
    await withEngine({ inline: true }, async f => {
      f.land(1, 150, 300)
      f.down.delete(1) // pointerup + touchend ของนิ้วบนผังหายทั้งคู่ (นิ้วค้าง)
      f.landOut(9, 200, 520) // ร่วมกับนิ้วที่ตัวขับคิดว่ายังอยู่ → รายชื่อนิ้วจริงมีแค่นิ้วนี้
      await flush()
      t.eq([f.now(), f.stage.m3d.outside()], [[0, null], 0], 'นิ้วบนผังค้างถูกทิ้ง → เหลือแต่นิ้วนอก = ทิ้งด้วย (ไม่เลื่อนผังเอง)')
      f.land(2, 100, 100)
      t.eq(f.now(), [1, 'pan'], 'นิ้วใหม่บนผังลากเลื่อนตามปกติ')
    })
  })

  t.test('ตัวขับ inline: นิ้วบนปุ่มในกล่อง / ในหน้าต่าง modal อื่น ไม่ร่วมถ่าง ; สองนิ้วนอกกล่อง = ไม่ยุ่ง ; เมาส์นอกกล่องไม่ร่วม', async () => {
    await withEngine({ inline: true }, async f => {
      f.land(1, 150, 300)
      f.down.set(5, { x: 100, y: 470 }); f.po('pointerdown', 5, 100, 470, { target: f.barBtn }); f.te('touchstart', [5])
      t.eq([f.now(), f.stage.m3d.outside()], [[1, 'pan'], 0], 'นิ้วบนปุ่มในกล่องผัง ไม่ใช่ "นอกผัง" (ปุ่มทำงานของมันเอง)')
      const modal = new El('div')
      modal.contains = () => false
      const inModal = new El('button')
      inModal.closest = sel => (sel.includes('aria-modal') ? modal : null)
      f.landOut(6, 300, 700, { target: inModal })
      t.eq(f.stage.m3d.outside(), 0, 'นิ้วในหน้าต่าง modal อื่นไม่ร่วม')
      f.po('pointerdown', 11, 10, 10, { pointerType: 'mouse' })
      t.eq(f.stage.m3d.outside(), 0, 'เมาส์นอกกล่องไม่ร่วม')
    })
    await withEngine({ inline: true }, async f => {
      f.landOut(7, 30, 700); f.landOut(8, 200, 760)
      f.moveOut(7, 10, 650); f.moveOut(8, 260, 800)
      t.eq([f.now(), f.stage.m3d.outside()], [[0, null], 0], 'สองนิ้วนอกกล่อง = หน้าเว็บจัดการเอง')
    })
    await withEngine({ inline: false }, async f => {
      f.land(1, 150, 300)
      f.landOut(9, 200, 520)
      t.eq(f.now(), [1, 'pan'], 'กรอบเต็มจอ: ไม่มีตัวฟังนิ้วนอกกล่อง (ทั้งจอเป็นผังอยู่แล้ว)')
      t.eq(f.win.count('pointerdown'), 0, 'กรอบเต็มจอไม่ฟัง pointerdown ที่ window')
    })
  })

  t.test('ตัวขับ inline: ไม่ดึงโฟกัสเอง ; คลิกเมาส์ = โฟกัสผังแบบไม่เลื่อนหน้า ; นิ้วไม่ดึงโฟกัส', async () => {
    await withEngine({ inline: true }, async f => {
      t.eq(f.stage.focusCalls.length, 0, 'สร้างผังแล้วไม่โฟกัส (หน้าไม่กระโดด)')
      f.land(1, 100, 100); f.lift(1)
      await flush()
      t.eq(f.stage.focusCalls.length, 0, 'นิ้วแตะไม่ดึงโฟกัส (แป้นพิมพ์มือถือ/หน้าไม่เลื่อน)')
      f.pe('pointerdown', 3, 100, 100, { pointerType: 'mouse' }); f.pe('pointerup', 3, 100, 100, { pointerType: 'mouse' })
      t.eq(f.stage.focusCalls, [{ preventScroll: true }], 'คลิกเมาส์ = โฟกัส (คีย์บอร์ดใช้ได้) แบบไม่เลื่อนหน้า')
    })
  })

  t.test('ตัวขับ inline: เลือกจุด = หมุดน้ำเงินทุกจุด + วงบนพื้น + เปิดหลังคาอาคาร + กล้องเห็นครบ ; แตะซ้ำ (null) = ถอดออก ; ค่าเดิม = ไม่ทำอะไร', async () => {
    const errs = await withEngine({ inline: true, reduce: true }, async f => {
      t.eq(f.stage.m3d.lm(), null, 'ยังไม่เลือก')
      const before = f.state()
      f.eng.setLandmark('restroom')
      f.frame()
      const lm = f.stage.m3d.lm()
      t.eq(lm.key, 'restroom')
      t.eq(lm.all.slice().sort(), ['ห้องน้ำ', 'ห้องน้ำหญิง'], 'หมุดทุกจุดของประเภทนั้น')
      t.eq(lm.pins.slice().sort(), ['ห้องน้ำ', 'ห้องน้ำหญิง'], 'หมุดขึ้นจอครบ (ไม่ถูกป้ายอื่นเบียดหาย)')
      const rings = f.world.kids.filter(k => k.className === 'g lmring')
      t.eq(rings.length, 1, 'วางวงบนพื้นในโลก 3 มิติ')
      t.eq((rings[0].innerHTML.match(/data-lm="/g) ?? []).length, 2, 'วงละจุด')
      const pins = f.made.filter(e => /\bm3d-pin lm\b/.test(e.className))
      t.eq(pins.length, 2, 'สร้างหมุด 2 อัน')
      t.ok(lm.xray.includes(lm.blds[0]) || !f.state().roof, 'อาคารที่มีจุดเปิดหลังคา (เมื่อหลังคาแสดงอยู่)')
      const s = f.state()
      t.ok(s.tx !== before.tx || s.ty !== before.ty || s.Z !== before.Z, 'กล้องขยับให้เห็นทุกจุด')
      for (const it of [wc1, wc2]) {
        const p = f.stage.m3d.project(it.x, it.y, 0)
        t.ok(p && p.x > 0 && p.x < 390 && p.y > 0 && p.y < 480, `${it.label || 'ห้องน้ำ'} อยู่ในจอ`)
      }
      const nMade = f.made.length
      f.eng.setLandmark('restroom')
      t.eq(f.made.length, nMade, 'เลือกค่าเดิมซ้ำ = ไม่สร้างใหม่')
      const cam = f.state()
      f.eng.setLandmark(null)
      f.frame()
      t.eq(f.stage.m3d.lm(), null, 'แตะซ้ำ = เลิกเน้น')
      t.ok(rings[0].removed && pins.every(p => p.removed), 'ถอดวง + หมุดออกจากจอ')
      t.eq([f.state().tx, f.state().ty, f.state().Z], [cam.tx, cam.ty, cam.Z], 'เลิกเน้น = กล้องอยู่ที่เดิม')
      f.eng.setLandmark('food')
      f.frame()
      t.eq(f.stage.m3d.lm().all, [scene.lm[idxOf(food)].text], 'เปลี่ยนประเภท = จุดใหม่')
      t.eq(f.made.filter(e => /\bm3d-pin lm\b/.test(e.className) && !e.removed).length, 1, 'หมุดเก่าถอดหมด เหลือของใหม่')
      f.eng.setLandmark('parking')
      t.eq(f.stage.m3d.lm(), null, 'ไม่มีจุดประเภทนั้น = ไม่เน้นอะไร ไม่ error')
    })
    t.eq(errs.length, 0, 'ไม่มี error')
    // เปิดมาพร้อมจุดที่เลือก (หน้าแขกเลือก "ลงทะเบียน" ให้เอง) → มุมแรก = เห็นทุกจุดนั้น
    await withEngine({ inline: true, landmark: 'restroom' }, async f => {
      const lm = f.stage.m3d.lm()
      t.eq(lm && lm.all.length, 2, 'เปิดมาพร้อมหมุด')
      for (const it of [wc1, wc2]) {
        const p = f.stage.m3d.project(it.x, it.y, 0)
        t.ok(p && p.x > 0 && p.x < 390 && p.y > 0 && p.y < 480, `มุมแรกเห็น ${it.label || 'ห้องน้ำ'}`)
      }
    })
  })

  t.test('ตัวขับ inline: แจ้งเฟรมแรกครั้งเดียว (ตัวกันดับซ้ำล้างธง) ; ปิดผัง = ถอดตัวฟังที่ window/document ครบ', async () => {
    let win = null, doc = null
    await withEngine({ inline: true }, async f => {
      win = f.win; doc = f.doc
      t.eq(f.frames.length, 1, 'เฟรมแรก = แจ้ง 1 ครั้ง')
      f.eng.zoomBy(1.5); f.frame(); f.frame()
      t.eq(f.frames.length, 1, 'เฟรมต่อไปไม่แจ้งซ้ำ')
      for (const ty of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel']) t.ok(win.count(ty) >= 1, `ฟัง ${ty} ที่ window`)
      t.ok(doc.count('gesturestart') === 1 && doc.count('gesturechange') === 1, 'ฟัง gesturestart/gesturechange')
      f.eng.destroy()
      for (const ty of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel']) t.eq(win.count(ty), 0, `ถอด ${ty} ที่ window`)
      t.eq([doc.count('gesturestart'), doc.count('gesturechange')], [0, 0], 'ถอด gesture ที่ document')
      t.eq(f.stage.count('wheel') + f.stage.count('pointerdown') + f.stage.count('keydown'), 0, 'ถอดตัวฟังที่ผัง')
    })
  })

  // =====================================================================
  t.test('ตรวจโค้ด: ผังในหน้าไม่ดึงโฟกัส/ไม่เลื่อนหน้าเอง ; คำแนะนำนับเวลาหลังเห็นบนจอ ; ผัง 2 มิติโหลดเฉพาะตอนสำรอง ; ก้อนผังโหลดทันทีที่หน้ามีผัง', () => {
    const strip = s => s.split(/\r?\n/).filter(l => !l.trim().startsWith('//')).join('\n')
    const viewer = strip(t.readText('components/seating/map3d/Map3dViewer.tsx'))
    const host = strip(t.readText('components/seating/guest/GuestMap3d.tsx'))
    const block = strip(t.readText('components/seating/guest/MapBlock.tsx'))
    const app = strip(t.readText('components/seating/guest/GuestApp.tsx'))
    const load = strip(t.readText('components/seating/map3d/load.ts'))
    for (const [name, src] of [['GuestMap3d', host], ['MapBlock', block]]) {
      t.ok(!/autoFocus|\.focus\(|scrollIntoView|scrollTo\(/.test(src), `${name}: ห้ามดึงโฟกัส/เลื่อนหน้า`)
    }
    t.ok(/if \(!inline\) stage\.focus\(\{ preventScroll: true \}\)/.test(viewer), 'Map3dViewer: โฟกัสผังตอนเปิดเฉพาะกรอบเต็มจอ')
    t.ok(!/autoFocus/.test(viewer), 'Map3dViewer: ไม่มี autoFocus')
    t.ok(/if \(!hint \|\| !seen\) return/.test(viewer) && /threshold: 0\.5/.test(viewer), 'คำแนะนำนับเวลาเมื่อกล่องเห็นบนจอครึ่งหนึ่งแล้ว (ไม่หมดก่อนแขกเลื่อนมาเห็น)')
    t.ok(/onInteract: \(\) => setHint\(false\)/.test(viewer), 'แตะผัง = คำแนะนำหายทันที')
    t.ok(/rootMargin: '300px 0px'/.test(viewer), 'สร้างฉากเมื่อกล่องเข้าใกล้จอ 300px')
    t.ok(/return \(\) => \{ eng\?\.destroy\(\); engRef\.current = null \}/.test(viewer), 'ถอดผัง = ทำลายตัวขับ')
    t.ok(/setLandmark\(landmark \?\? null\)/.test(viewer), 'ปุ่ม "อยู่ตรงไหน" ส่งต่อตัวขับ (ไม่สร้างฉากใหม่)')
    t.ok(/lazy\(load2d\)/.test(host) && !/^import GuestMap from/m.test(host), 'ผัง 2 มิติโหลดแยก เฉพาะตอนสำรอง')
    t.ok(/lazy\(loadMap3dViewer\)/.test(host) && /from '@\/components\/seating\/map3d\/load'/.test(host), 'ผัง 3 มิติใช้ตัวโหลดเดียวกับที่โหลดล่วงหน้า')
    t.ok(/chooseGuestMap\(/.test(host) && /componentDidCatch/.test(host) && /onError=\{fail\}/.test(host), 'สลับเป็น 2 มิติเอง: ตัวเลือก + ErrorBoundary + onError')
    t.ok(/onBuild=\{onBuild\}/.test(host) && /onFirstFrame=\{onFirstFrame\}/.test(host) && /GUARD_CLEAR_MS/.test(host), 'ตัวกันดับซ้ำ: ตั้งธงก่อนสร้าง ล้างหลังเฟรมแรก')
    t.ok(/'pagehide'/.test(host) && /'visibilitychange'/.test(host), 'ออกจากหน้า/สลับแอป = ล้างธง')
    t.ok(/catch\(\(\) => new Promise<void>\(res => setTimeout\(res, 700\)\)\.then\(\(\) => import\('\.\/Map3dViewer'\)\)\)/.test(load), 'โหลดก้อนไม่ได้ = ลองใหม่ 1 ครั้ง')
    t.ok(/prefetchGuestMap3d\(\)/.test(app) && /hasMap = ok && !!ev\?\.map && mode !== 'rsvp'/.test(app), 'GuestApp เริ่มโหลดก้อนผัง 3 มิติทันทีที่หน้ามีผัง')
    t.ok(/MAP3D_BOX/.test(app) && /MAP3D_BOX/.test(host), 'โครงรอโหลดขนาดเดียวกับกล่องผัง')
    const ui = t.readText('components/seating/guest/ui.tsx')
    t.ok(/export const MAP3D_BOX = 'h-\[min\(66dvh,620px\)\] min-h-\[360px\]'/.test(ui), 'ขนาดกล่องผัง')
    t.ok(t.readText('app/seat/[slug]/loading.tsx').includes('h-[min(66dvh,620px)] min-h-[360px]'), 'หน้ารอโหลดใช้ขนาดเดียวกัน')
    const styles = t.readText('components/seating/map3d/styles.ts')
    t.ok(/\.m3d-v\.inl \.m3d-bar\{touch-action:pan-y/.test(styles), 'แถบล่างของผังในหน้า: ปัดขึ้นลง = เลื่อนหน้าเว็บ')
  })
}
