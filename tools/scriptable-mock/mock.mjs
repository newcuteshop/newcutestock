// ===== Scriptable จำลองแบบเข้ม (24/12/2569) — รันโค้ด widget ไอโฟนใน Node โดยไม่มีไอโฟน =====
// ทำตามคู่มือ https://scriptable.app/docs/ (อ่าน 24/12/2569): คำสั่ง/ช่องที่ไม่มีในรายการ SPEC = โยน error + จดใน violations
//   ชนิดค่าผิด · เขียนช่องที่อ่านได้อย่างเดียว · เรียก class โดยไม่มี new ก็เช่นกัน (จดไว้แม้โค้ด widget จะ catch error ไปแล้ว)
// - เวลา: Date ปลอมเดินตาม env.now และ "ห้ามอ่านเวลาตามเครื่อง" (getHours, getDate, toLocale… = violation) เพราะไอโฟนอาจตั้งเวลาประเทศอื่น
// - เน็ต: Request วิ่งเข้า server(url, { method, headers }) ที่ชุดทดสอบส่งมาเท่านั้น ; ไฟล์: Map ในหน่วยความจำ (ส่งต่อระหว่างการรันได้)
// - โค้ดรันใน vm context ที่มีแต่ภาษา JavaScript กับของในคู่มือ → ใช้ console / fetch / setTimeout = ReferenceError เหมือนของที่ไม่มีจริง
// ใช้คู่กับ layout.mjs (คำนวณตำแหน่งแบบ SwiftUI) และ render.mjs (HTML ไว้ดูด้วยตา)
import vm from 'node:vm'

const KIND = Symbol('kind')
const RAW = Symbol('raw')
/** ข้อมูลดิบของของจำลอง (โครง widget / สี / ฟอนต์) */
export const raw = v => (v && typeof v === 'object' ? v[RAW] ?? v : v)

const num = v => typeof v === 'number' && Number.isFinite(v)
const pos = v => num(v) && v >= 0
const unit = v => num(v) && v >= 0 && v <= 1
const str = v => typeof v === 'string'
const text = v => typeof v === 'string' && v !== ''
const bool = v => typeof v === 'boolean'
const url = v => str(v) && /^(https?:\/\/[^\s]+|[a-z]+:\/\/\/[^\s]*)$/.test(v)
const date = v => Object.prototype.toString.call(v) === '[object Date]' && Number.isFinite(v.getTime())
const is = kind => v => !!v && typeof v === 'object' && v[KIND] === kind
const listOf = f => v => Array.isArray(v) && v.length > 0 && v.every(f)
const opt = f => v => v === undefined || v === null || f(v)
const headers = v => !!v && typeof v === 'object' && Object.entries(v).every(([k, x]) => str(k) && str(x) && !/[\r\n]/.test(x))

const boxProps = { backgroundColor: is('Color'), backgroundGradient: is('LinearGradient'), backgroundImage: is('Image'), spacing: pos, url }
const SPEC = {
  ListWidget: { ...boxProps, addAccessoryWidgetBackground: bool, refreshAfterDate: date },
  WidgetStack: { ...boxProps, borderColor: is('Color'), borderWidth: pos, cornerRadius: pos, size: is('Size') },
  WidgetText: { font: is('Font'), lineLimit: num, minimumScaleFactor: unit, shadowColor: is('Color'), shadowOffset: is('Point'), shadowRadius: pos, text: str, textColor: is('Color'), textOpacity: unit, url },
  WidgetImage: { borderColor: is('Color'), borderWidth: pos, containerRelativeShape: bool, cornerRadius: pos, image: is('Image'), imageOpacity: unit, imageSize: is('Size'), resizable: bool, tintColor: is('Color'), url },
  WidgetSpacer: { length: opt(pos) },
  LinearGradient: { colors: listOf(is('Color')), locations: listOf(unit), startPoint: is('Point'), endPoint: is('Point') },
  DrawContext: { opaque: bool, respectScreenScale: bool, size: is('Size') },
  Request: { allowInsecureRequest: bool, body: str, headers, method: str, timeoutInterval: num, url },
}
const FONT_WEIGHTS = ['black', 'bold', 'heavy', 'light', 'medium', 'regular', 'semibold', 'thin', 'ultraLight']
export const WIDGET_FAMILIES = ['small', 'medium', 'large', 'extraLarge', 'extraLargePortrait', 'accessoryRectangular', 'accessoryInline', 'accessoryCircular']

/**
 * โทรศัพท์จำลอง 1 เครื่อง — files อยู่ข้ามการรัน ; param = ช่อง Parameter ของ widget (ไม่ใส่ = null) ; action = { id } ตอนรันเพราะแตะปุ่มบน widget ; old = แอปรุ่นก่อน 1.8
 * o = { now (ms), family (null = รันในแอป), server(url, req) => { status, body } | throw, screen: { width, height } | null (null = ไม่มี Device) }
 */
export function createPhone(o = {}) {
  const phone = { files: new Map(), now: o.now ?? Date.UTC(2026, 11, 23, 7, 0), server: o.server ?? (() => { throw new Error('offline') }), screen: o.screen ?? null, param: o.param ?? null, action: null }
  phone.run = (code, family = null) => runScript(phone, code, family)
  phone.timers = []
  /** เวลาผ่านไประหว่างรอเน็ต: ตัวจับเวลาที่ครบกำหนดจะทำงาน (เรียกจาก server ของชุดทดสอบ หลัง await 1 ครั้ง) */
  phone.elapse = ms => { phone.now += ms; for (const x of phone.timers.splice(0)) if (x.at <= phone.now) x.f(); else phone.timers.push(x) }
  return phone
}

async function runScript(phone, code, family) {
  const out = { widget: null, presented: null, completed: false, error: null, violations: [], requests: [], url: null }
  const bad = msg => { out.violations.push(msg); return new Error(`Scriptable: ${msg}`) }
  const check = (name, tests, args) => {
    if (args.length > tests.length) throw bad(`${name}: ส่งค่ามา ${args.length} ตัว (รับ ${tests.length})`)
    tests.forEach((f, i) => { if (!f(args[i])) throw bad(`${name}: ค่าที่ ${i + 1} ผิดชนิด (${String(args[i] && typeof args[i] === 'object' ? args[i][KIND] ?? 'object' : args[i])})`) })
  }

  /** ของ 1 ชิ้น: data = ค่าที่ตั้ง · methods = คำสั่ง · spec = ช่องที่ตั้งได้ */
  function thing(kind, data, methods = {}, readonly = {}) {
    const spec = SPEC[kind] ?? {}
    return new Proxy({}, {
      get(_, k) {
        if (k === KIND) return kind
        if (k === RAW) return data
        if (typeof k === 'symbol' || k === 'then') return undefined // await / แปลงเป็นข้อความ ของ JavaScript เอง
        if (Object.hasOwn(methods, k)) return methods[k]
        if (Object.hasOwn(readonly, k)) return readonly[k]()
        if (Object.hasOwn(spec, k)) return data[k]
        throw bad(`${kind}.${k} ไม่มีในคู่มือ`)
      },
      set(_, k, v) {
        if (typeof k === 'symbol' || !Object.hasOwn(spec, k)) throw bad(`ตั้งค่า ${kind}.${String(k)} ไม่ได้`)
        if (!spec[k](v)) throw bad(`${kind}.${k}: ค่าผิดชนิด`)
        data[k] = v
        return true
      },
      deleteProperty(_, k) { throw bad(`ลบ ${kind}.${String(k)} ไม่ได้`) },
    })
  }
  /** class: เรียกด้วย new เท่านั้น ; statics = คำสั่งของ class */
  function cls(name, build, statics = {}) {
    return new Proxy(function () {}, {
      construct(_, args) { if (!build) throw bad(`new ${name}() ไม่มีในคู่มือ`); return build(...args) },
      apply() { throw bad(`${name}() ต้องมี new`) },
      get(_, k) {
        if (typeof k === 'symbol') return undefined
        if (Object.hasOwn(statics, k)) return statics[k]
        throw bad(`${name}.${String(k)} ไม่มีในคู่มือ`)
      },
      set(_, k) { throw bad(`ตั้งค่า ${name}.${String(k)} ไม่ได้`) },
    })
  }
  const method = (name, tests, f) => (...args) => { check(name, tests, args); return f(...args) }

  // ---------- ค่าพื้นฐาน ----------
  const point = (x, y) => thing('Point', { x, y }, {}, { x: () => x, y: () => y })
  const size = (width, height) => thing('Size', { width, height }, {}, { width: () => width, height: () => height })
  const color = data => thing('Color', data)
  const font = data => thing('Font', data)
  const fonts = {}
  for (const w of FONT_WEIGHTS) {
    for (const [mid, shape] of [['', 'plain'], ['Rounded', 'rounded'], ['Monospaced', 'mono']]) {
      const n = `${w}${mid}SystemFont`
      fonts[n] = method(`Font.${n}`, [v => num(v) && v > 0], s => font({ weight: w, shape, size: s }))
    }
  }
  fonts.systemFont = method('Font.systemFont', [v => num(v) && v > 0], s => font({ weight: 'regular', shape: 'plain', size: s }))

  // ---------- กล่องของ widget ----------
  function container(kind) {
    const data = { kind, children: [] }
    const add = child => { data.children.push(raw(child)); return child }
    const m = {
      addText: method(`${kind}.addText`, [text], s => add(thing('WidgetText', { kind: 'WidgetText', text: s, lineLimit: 0, textOpacity: 1 }, {
        centerAlignText: () => {}, leftAlignText: () => {}, rightAlignText: () => {},
      }))),
      addImage: method(`${kind}.addImage`, [is('Image')], image => add(thing('WidgetImage', { kind: 'WidgetImage', image }))),
      addSpacer: method(`${kind}.addSpacer`, [opt(pos)], length => add(thing('WidgetSpacer', { kind: 'WidgetSpacer', length: length ?? null }))),
      addStack: method(`${kind}.addStack`, [], () => add(container('WidgetStack'))),
      setPadding: method(`${kind}.setPadding`, [pos, pos, pos, pos], (...p) => { data.padding = p }),
      useDefaultPadding: method(`${kind}.useDefaultPadding`, [], () => { delete data.padding }),
    }
    if (kind === 'WidgetStack') {
      data.axis = 'h'
      data.align = 'top'
      Object.assign(m, {
        layoutHorizontally: method('layoutHorizontally', [], () => { data.axis = 'h' }),
        layoutVertically: method('layoutVertically', [], () => { data.axis = 'v' }),
        topAlignContent: method('topAlignContent', [], () => { data.align = 'top' }),
        centerAlignContent: method('centerAlignContent', [], () => { data.align = 'center' }),
        bottomAlignContent: method('bottomAlignContent', [], () => { data.align = 'bottom' }),
      })
      m.setAction = phone.old ? undefined : method('setAction', [opt(str), opt(v => !!v && typeof v === 'object' && text(v.id))], (title, options) => { data.action = title ? { title, id: options?.id } : null })
    } else {
      data.axis = 'v'
      for (const f of ['Small', 'Medium', 'Large', 'ExtraLarge', 'AccessoryRectangular', 'AccessoryInline', 'AccessoryCircular']) {
        m[`present${f}`] = method(`present${f}`, [], async () => {
          if (family !== null) throw bad(`present${f} ใช้ในแอปเท่านั้น`)
          out.presented = f[0].toLowerCase() + f.slice(1)
        })
      }
    }
    return thing(kind, data, m)
  }

  // ---------- เน็ต / ไฟล์ ----------
  function request(u) {
    check('new Request', [url], [u])
    const data = { url: u, method: 'GET', headers: {}, timeoutInterval: 60 }
    let response = null // คู่มือ: ยังไม่มีค่าจนกว่าคำขอเสร็จ
    const load = async () => {
      const req = { method: data.method, headers: { ...data.headers }, timeout: data.timeoutInterval, ...(data.body === undefined ? {} : { body: data.body }) }
      out.requests.push({ url: data.url, ...req })
      const r = await phone.server(data.url, req) // ไม่มีเน็ต = ฟังก์ชันนี้ throw
      response = { statusCode: r.status, headers: {} }
      return String(r.body)
    }
    return thing('Request', data, { loadString: method('loadString', [], load), loadJSON: method('loadJSON', [], async () => JSON.parse(await load())) }, { response: () => response })
  }
  const dir = n => method(`FileManager.${n}`, [], () => `/local/${n}`)
  const missing = p => new Error(`The file “${p}” couldn’t be opened because there is no such file.`)
  const local = () => thing('FileManager', {}, {
    libraryDirectory: dir('libraryDirectory'), documentsDirectory: dir('documentsDirectory'), cacheDirectory: dir('cacheDirectory'), temporaryDirectory: dir('temporaryDirectory'),
    joinPath: method('joinPath', [text, text], (a, b) => `${a}/${b}`),
    fileExists: method('fileExists', [text], p => phone.files.has(p)),
    listContents: method('listContents', [text], p => [...phone.files.keys()].filter(f => f.startsWith(`${p}/`)).map(f => f.slice(p.length + 1))),
    readString: method('readString', [text], p => { if (!phone.files.has(p)) throw missing(p); return phone.files.get(p) }),
    writeString: method('writeString', [text, str], (p, s) => { if (phone.readOnly) throw new Error('disk full'); phone.files.set(p, s) }),
    remove: method('remove', [text], p => { if (!phone.files.delete(p)) throw missing(p) }),
  })

  // ---------- วาดรูป (จำว่าวาดอะไรไว้ ให้ render.mjs วาดซ้ำเป็น SVG) ----------
  const rect = (x, y, width, height) => thing('Rect', { x, y, width, height }, {}, { x: () => x, y: () => y, width: () => width, height: () => height })
  /** Path: จำเป็นคำสั่งแบบ SVG (ops) ; มุมมนเกินครึ่งของแผ่น = CoreGraphics หยุดแอปทันที */
  function path2() {
    const data = { ops: [] }
    const started = f => (...a) => { if (!data.ops.length) throw bad('Path: ต้อง move ก่อนลากเส้น'); return f(...a) }
    const p = v => [raw(v).x, raw(v).y]
    return thing('Path', data, {
      addRoundedRect: method('Path.addRoundedRect', [is('Rect'), pos, pos], (r, rx, ry) => {
        const o = raw(r)
        if (2 * rx > o.width || 2 * ry > o.height) throw bad('Path.addRoundedRect: รัศมีเกินครึ่งของแผ่น')
        data.ops.push(['R', o.x, o.y, o.width, o.height, rx])
      }),
      move: method('Path.move', [is('Point')], a => { data.ops.push(['M', ...p(a)]) }),
      addLine: method('Path.addLine', [is('Point')], started(a => { data.ops.push(['L', ...p(a)]) })),
      addLines: method('Path.addLines', [listOf(is('Point'))], list => { list.forEach((a, n) => data.ops.push([n ? 'L' : 'M', ...p(a)])) }),
      addCurve: method('Path.addCurve', [is('Point'), is('Point'), is('Point')], started((to, a, b) => { data.ops.push(['C', ...p(a), ...p(b), ...p(to)]) })),
      closeSubpath: method('Path.closeSubpath', [], started(() => { data.ops.push(['Z']) })),
    })
  }
  function drawing() {
    const data = { opaque: true, respectScreenScale: false }
    const shapes = []
    let fill = null
    let path = null
    let font = null
    let ink = null
    let side = 'left'
    const ready = () => { if (!data.size) throw bad('DrawContext: ต้องตั้ง size ก่อนวาด') }
    const paint = shape => {
      ready()
      if (!fill) throw bad('DrawContext: ต้อง setFillColor ก่อนวาด')
      shapes.push({ ...shape, fill })
    }
    const inside = r => {
      ready()
      const s = raw(data.size)
      if (r.x < 0 || r.y < 0 || r.x + r.width > s.width + 0.01 || r.y + r.height > s.height + 0.01) throw bad('DrawContext: วาดเลยขอบรูป')
    }
    let pen = null
    let thick = 1
    const align = v => method('setTextAligned', [], () => { side = v })
    return thing('DrawContext', data, {
      setFillColor: method('setFillColor', [is('Color')], c => { fill = raw(c) }),
      fillEllipse: method('fillEllipse', [is('Rect')], r => { inside(raw(r)); paint({ ...raw(r), ellipse: true }) }),
      setStrokeColor: method('setStrokeColor', [is('Color')], c => { pen = raw(c) }),
      setLineWidth: method('setLineWidth', [pos], v => { thick = v }),
      strokeEllipse: method('strokeEllipse', [is('Rect')], r => { inside(raw(r)); if (!pen) throw bad('DrawContext: ต้อง setStrokeColor ก่อนลากเส้น'); shapes.push({ ...raw(r), ellipse: true, line: thick, fill: pen }) }),
      fillRect: method('fillRect', [is('Rect')], r => paint({ ...raw(r) })),
      addPath: method('addPath', [is('Path')], p => { path = raw(p) }),
      fillPath: method('fillPath', [], () => {
        if (!path) throw bad('fillPath: ยังไม่ได้ addPath')
        const rounds = path.ops.every(o => o[0] === 'R')
        // รูปพื้นใสเล็กๆ (จุด/แผ่น) ต้องอยู่ในกรอบรูป ; รูปทึบเต็มใบ (เงา) ล้นขอบได้ ไอโฟนตัดให้
        if (rounds) for (const [, x, y, width, height, rx] of path.ops) { const r = { x, y, width, height, rx, ry: rx }; if (!data.opaque) inside(r); paint(r) }
        else paint({ ops: path.ops.slice() })
      }),
      setFont: method('setFont', [is('Font')], f => { font = raw(f) }),
      setTextColor: method('setTextColor', [is('Color')], c => { ink = raw(c) }),
      setTextAlignedLeft: align('left'), setTextAlignedCenter: align('center'), setTextAlignedRight: align('right'),
      drawTextInRect: method('drawTextInRect', [text, is('Rect')], (s, r) => {
        ready()
        if (!font || !ink) throw bad('drawTextInRect: ต้องตั้งฟอนต์และสีก่อน')
        shapes.push({ ...raw(r), text: s, font, fill: ink, side })
      }),
      getImage: method('getImage', [], () => { ready(); return thing('Image', { kind: 'Image', width: raw(data.size).width, height: raw(data.size).height, opaque: data.opaque, scale: data.respectScreenScale ? 3 : 1, shapes: shapes.slice() }) }),
    })
  }

  const hex = v => str(v) && /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)
  const flag = (k, v) => ({ [k]: () => v })
  const globals = {
    ListWidget: cls('ListWidget', (...a) => { check('new ListWidget', [], a); return container('ListWidget') }),
    LinearGradient: cls('LinearGradient', (...a) => { check('new LinearGradient', [], a); return thing('LinearGradient', { kind: 'LinearGradient' }) }),
    Point: cls('Point', (...a) => { check('new Point', [num, num], a); return point(...a) }),
    Size: cls('Size', (...a) => { check('new Size', [num, num], a); return size(...a) }),
    Color: cls('Color', (...a) => { check('new Color', [hex, opt(unit)], a); return color({ hex: a[0], alpha: a[1] ?? 1 }) }, {
      dynamic: method('Color.dynamic', [v => is('Color')(v) && !raw(v).light, v => is('Color')(v) && !raw(v).light], (light, dark) => color({ light: raw(light), dark: raw(dark) })),
      white: () => color({ hex: '#ffffff', alpha: 1 }), black: () => color({ hex: '#000000', alpha: 1 }), clear: () => color({ hex: '#000000', alpha: 0 }),
    }),
    Font: cls('Font', null, fonts),
    Rect: cls('Rect', (...a) => { check('new Rect', [num, num, pos, pos], a); return rect(...a) }),
    Path: cls('Path', (...a) => { check('new Path', [], a); return path2() }),
    DrawContext: cls('DrawContext', (...a) => { check('new DrawContext', [], a); return drawing() }),
    Request: cls('Request', request),
    Timer: cls('Timer', null, { schedule: method('Timer.schedule', [pos, bool, f => typeof f === 'function'], (ms, again, f) => { phone.timers.push({ at: phone.now + ms, f }); return thing('Timer', {}) }) }),
    FileManager: cls('FileManager', null, { local: method('FileManager.local', [], local) }),
    Script: cls('Script', null, {
      setWidget: method('Script.setWidget', [is('ListWidget')], w => { out.widget = raw(w) }),
      complete: method('Script.complete', [], () => { out.completed = true }),
      name: method('Script.name', [], () => 'ตารางงาน'),
    }),
    args: thing('args', {}, {}, { widgetParameter: () => (family === null ? null : phone.param), widgetAction: () => (family === null || phone.old ? null : phone.action) }),
    config: thing('config', {}, {}, {
      ...flag('runsInApp', family === null), ...flag('runsInWidget', family !== null), ...flag('runsFromHomeScreen', false),
      ...flag('runsInAccessoryWidget', String(family).startsWith('accessory')), ...flag('widgetFamily', family),
    }),
  }
  if (phone.screen) globals.Device = cls('Device', null, { screenSize: method('Device.screenSize', [], () => size(phone.screen.width, phone.screen.height)) })

  const ctx = vm.createContext({ ...globals, __now: () => phone.now, __bad: msg => { throw bad(msg) } })
  vm.runInContext(FAKE_DATE, ctx)
  try {
    await vm.runInContext(`(async () => {${code}\n})()`, ctx, { filename: 'scriptable.js' })
  } catch (e) {
    out.error = e
  }
  if (out.widget) out.url = out.widget.url ?? null
  return out
}

// เวลาตามเครื่อง (ไม่ใช่ UTC) ใช้ไม่ได้ทั้งหมด
const FAKE_DATE = `(() => {
  const Real = Date, now = globalThis.__now, bad = globalThis.__bad
  delete globalThis.__now; delete globalThis.__bad
  class FakeDate extends Real {
    constructor(...a) {
      if (a.length > 1 || (typeof a[0] === 'string' && !/Z$/.test(a[0]))) bad('new Date(...) แบบเวลาเครื่อง')
      if (a.length === 0) super(now()); else super(a[0])
    }
    static now() { return now() }
  }
  for (const k of Object.getOwnPropertyNames(Real.prototype)) {
    if (/^(get|set)(?!UTC|Time$)|^to(Locale|String$|DateString|TimeString)/.test(k)) FakeDate.prototype[k] = () => bad('Date.' + k + ' ขึ้นกับเวลาของเครื่อง')
  }
  FakeDate.UTC = Real.UTC
  globalThis.Date = FakeDate
})()`
