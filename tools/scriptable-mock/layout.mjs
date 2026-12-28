// ===== คำนวณตำแหน่งของ widget แบบ SwiftUI อย่างย่อ (24/12/2569) — ใช้ตรวจว่าทุกอย่างลงพอดีในจอจริงทุกรุ่น =====
// กติกาที่ใช้ (มองโลกแง่ร้ายไว้ก่อนเมื่อคู่มือ Scriptable ไม่ได้บอก):
// - กล่องแบ่งที่ให้ลูกที่ยืดได้น้อยก่อน ; ช่องว่างยืดได้ (addSpacer()) ได้ที่เหลือ และหดได้ไม่ต่ำกว่า 8
// - ตัวหนังสือ 1 บรรทัดที่ที่ไม่พอ = ถูกตัด (…) ; ความสูงบรรทัด ไทย 1.35 เท่า / อังกฤษ-ตัวเลข 1.2 เท่าของขนาดตัวอักษร
// - ความกว้างตัวอักษร = ฟอนต์ไทยตัวหนา × 1.05 (ฟอนต์จริงของไอโฟนแคบกว่าหรือใกล้เคียง)
import { raw } from './mock.mjs'

const W = {}
const put = (s, w) => { for (const c of s) W[c] = w }
put('งรเ', 0.5); put('เ', 0.31); put('ะ', 0.38); put('โ', 0.45); put('ใไ', 0.49); put('าำวๆ', 0.53); put('จธฐแฯอฮ', 0.58)
put('กคฅดตถบปยลศสฤฎฏภษม', 0.64); put('ขฃฉชซทนผฝห', 0.72); put('พฟฆฬฑ', 0.8); put('ญณฒฌ', 1)
put(' \u00a0.,:·!\'', 0.28); put('ijlI', 0.3); put('frt()-/', 0.42); put('–', 0.55); put('…', 0.92); put('mwMW', 0.96); put('+', 0.72)
const isMark = c => /[ัิ-ฺ็-๎]/.test(c)
const isThai = s => /[฀-๿]/.test(s)

export function textWidth(s, size, shape) {
  let em = 0
  if (shape === 'mono') { // ฟอนต์กว้างเท่ากันทุกตัว (SF Mono 0.62) ; ตัวไทยใช้ฟอนต์ไทยเดิม
    for (const c of s) em += isMark(c) ? 0 : c === '\u00a0' ? 0.28 /* วัดจากเครื่องจริง 28/12/2569: ช่องไฟไม่กว้างเท่าตัวเลข */ : isThai(c) ? W[c] ?? 0.66 : 0.62
    return em * size
  }
  for (const c of s) em += isMark(c) ? 0 : W[c] ?? (/[A-Z]/.test(c) ? 0.72 : /[฀-๿]/.test(c) ? 0.66 : 0.63)
  return em * size * 1.05
}
export const lineHeight = (s, size, thai = 1.35) => size * (isThai(s) ? thai : 1.2)
const MIN_SPACER = 8

/**
 * tree = โครงดิบของ ListWidget (out.widget) ; คืน { boxes: [{ node, x, y, w, h, depth, scale }], issues: [ข้อความ], cut: [ข้อความที่ถูกตัด] }
 * issues = ของล้นกรอบ/ถูกบีบ (ต้องว่างเสมอ)
 */
export function layoutWidget(tree, width, height, { thai } = {}) { // thai = ความสูงบรรทัดไทย (เท่าของตัวอักษร) ไว้ลองกรณีเครื่องจริงสูงกว่าที่คิด
  const issues = []
  const cut = []
  const boxes = []
  const memo = new Map()

  function measure(node, pw, ph, axis) {
    const key = `${pw}|${ph}|${axis}`
    let m = memo.get(node)
    if (!m) memo.set(node, m = new Map())
    if (!m.has(key)) m.set(key, measure0(node, pw, ph, axis))
    return m.get(key)
  }
  function measure0(node, pw, ph, axis) {
    if (node.kind === 'WidgetSpacer') {
      const p = axis === 'h' ? pw : ph
      const n = node.length ?? Math.max(MIN_SPACER, p)
      return axis === 'h' ? { w: n, h: 0 } : { w: 0, h: n }
    }
    if (node.kind === 'WidgetImage') { // ไม่ตั้งขนาด = เท่ารูป
      const s = raw(node.imageSize) ?? raw(node.image)
      // วางรูปตรงๆ บน ListWidget: แอปเติมช่องว่าง (หดได้ไม่ต่ำกว่า 8) ไว้ท้ายรูปเพื่อชิดซ้าย — วัดจากภาพหน้าจอเครื่องจริง 28/12/2569 (รูปกว้างเต็ม = ทั้งแถวเลื่อนซ้าย 4)
      return { w: s.width + (tree.children.includes(node) ? MIN_SPACER : 0), h: s.height }
    }
    if (node.kind === 'WidgetText') {
      const size = raw(node.font)?.size ?? 16
      const ideal = textWidth(node.text, size, raw(node.font)?.shape)
      const lh = lineHeight(node.text, size, thai)
      const limit = node.lineLimit > 0 ? node.lineLimit : Infinity
      const least = limit === 1 && node.minimumScaleFactor > 0 ? node.minimumScaleFactor : 1 // บรรทัดเดียว: ย่อตัวหนังสือลงได้ถึงเท่านี้ก่อนจะถูกตัด
      if (pw < ideal && pw >= ideal * least) return { w: Math.max(0, pw), h: lh, cut: false, lines: 1, scale: pw / ideal }
      const need = pw >= ideal ? 1 : Math.ceil(ideal / Math.max(1, pw * 0.88)) // ตัดบรรทัดภาษาไทยไม่ได้เต็มความกว้างทุกบรรทัด
      return { w: Math.min(ideal, Math.max(0, pw)), h: Math.min(need, limit) * lh, cut: need > limit, lines: Math.min(need, limit), scale: need > limit ? least : 1 }
    }
    const pad = node.padding ?? [0, 0, 0, 0]
    const s = raw(node.size)
    const fw = s && s.width > 0 ? s.width : null
    const fh = s && s.height > 0 ? s.height : null
    const c = stack(node, (fw ?? pw) - pad[1] - pad[3], (fh ?? ph) - pad[0] - pad[2])
    return { w: fw ?? c.w + pad[1] + pad[3], h: fh ?? c.h + pad[0] + pad[2] }
  }
  /** ขนาดของลูกทุกตัวในกล่อง */
  function stack(node, pw, ph) {
    const h = node.axis === 'h'
    const major = v => (h ? v.w : v.h)
    const minor = v => (h ? v.h : v.w)
    const ask = (child, p) => (h ? measure(child, p, ph, 'h') : measure(child, pw, p, 'v'))
    const kids = node.children
    const gap = (node.spacing ?? 0) * Math.max(0, kids.length - 1)
    const flex = kids.filter(k => k.kind === 'WidgetSpacer' && k.length === null)
    const rest = kids.filter(k => !flex.includes(k)).map(k => ({ k, give: major(ask(k, 1e6)) - major(ask(k, 0)) })).sort((a, b) => a.give - b.give)
    const sizes = new Map()
    let left = (h ? pw : ph) - gap - flex.length * MIN_SPACER
    rest.forEach(({ k }, i) => {
      const got = ask(k, Math.max(0, left / (rest.length - i)))
      sizes.set(k, got)
      left -= major(got)
    })
    for (const k of flex) sizes.set(k, ask(k, MIN_SPACER + Math.max(0, left) / flex.length))
    const list = kids.map(k => sizes.get(k))
    const total = list.reduce((a, b) => a + major(b), gap)
    const cross = list.reduce((a, b) => Math.max(a, minor(b)), 0)
    return h ? { w: total, h: cross, list } : { w: cross, h: total, list }
  }
  const label = node => (node.kind === 'WidgetText' ? `"${node.text}"` : node.children?.length ? `[${node.children.map(label).join(' ')}]`.slice(0, 80) : node.kind)

  function place(node, x, y, w, h, depth) {
    const at0 = { node, x, y, w, h, depth }
    boxes.push(at0)
    if (node.kind === 'WidgetText') {
      const m = measure(node, w, h, 'h')
      at0.scale = m.scale
      if (m.cut) cut.push(node.text)
      return
    }
    if (!node.children) return
    // ตัวหนังสือที่วาดไว้ในรูปพื้นหลังของกล่อง (ชื่อคนข้างวงกลมติ๊ก เลขวันที่ตัวใหญ่ ชื่อวัน) = นับเป็นข้อความด้วย
    for (const s of (depth && raw(node.backgroundImage)?.shapes) || []) {
      if (!s.text) continue
      const w1 = textWidth(s.text, s.font.size, s.font.shape)
      const x1 = x + s.x + (s.side === 'right' ? s.width - w1 : s.side === 'center' ? (s.width - w1) / 2 : 0)
      boxes.push({ node: { kind: 'WidgetText', text: s.text, font: s.font, textOpacity: s.fill.alpha ?? 1, drawn: node }, x: x1, y: y + s.y, w: w1, h: lineHeight(s.text, s.font.size, thai), depth: depth + 1 })
      if (s.side === 'right' && x1 < x - 0.5) issues.push(`ชื่อในรูปล้นซ้าย ${(x - x1).toFixed(1)}: ${s.text}`)
    }
    if (node.padding && node.padding.some(Boolean) && node.kind === 'WidgetStack' && raw(node.size) && (raw(node.size).width > 0 || raw(node.size).height > 0)) {
      issues.push(`ใส่ทั้งขนาดและระยะขอบในกล่องเดียว ${label(node)}`)
    }
    const pad = node.padding ?? [0, 0, 0, 0]
    const iw = w - pad[1] - pad[3]
    const ih = h - pad[0] - pad[2]
    const c = stack(node, iw, ih)
    if (c.w > iw + 0.5) issues.push(`กว้างเกิน ${(c.w - iw).toFixed(1)}: ${label(node)}`)
    if (c.h > ih + 0.5) issues.push(`สูงเกิน ${(c.h - ih).toFixed(1)}: ${label(node)}`)
    const hz = node.axis === 'h'
    // กล่องแนวนอนที่กำหนดความกว้างแต่ของข้างในแคบกว่า = ของอยู่กลาง (.frame ของ SwiftUI ; ปฏิทิน Scriptable ที่คนใช้กันทั่วไปก็วางเลขวันแบบนี้)
    const slack = hz && node.kind === 'WidgetStack' && raw(node.size)?.width > 0 ? Math.max(0, iw - c.w) / 2 : 0
    let at = hz ? x + pad[1] + slack : y + pad[0] + (node.kind === 'ListWidget' ? (ih - c.h) / 2 : 0)
    node.children.forEach((k, i) => {
      const m = c.list[i]
      const cy = hz ? y + pad[0] + (node.align === 'center' ? (ih - m.h) / 2 : node.align === 'bottom' ? ih - m.h : 0) : at
      place(k, hz ? at : x + pad[1], cy, m.w, m.h, depth + 1)
      at += (hz ? m.w : m.h) + (node.spacing ?? 0)
    })
  }
  place(tree, 0, 0, width, height, 0)
  return { boxes, issues, cut }
}

/** ขนาด widget จริงของไอโฟนแต่ละจอ (หน่วยจุด — ตารางขนาดของ Apple) : จอ → [เล็ก, กลาง, ใหญ่] */
export const PHONES = {
  '430x932': [[170, 170], [364, 170], [364, 382]],
  '428x926': [[170, 170], [364, 170], [364, 382]],
  '414x896': [[169, 169], [360, 169], [360, 379]],
  '393x852': [[158, 158], [338, 158], [338, 354]],
  '390x844': [[158, 158], [338, 158], [338, 354]],
  '375x812': [[155, 155], [329, 155], [329, 345]],
  '360x780': [[155, 155], [329, 155], [329, 345]],
  '414x736': [[159, 159], [348, 157], [348, 357]],
  '375x667': [[148, 148], [321, 148], [321, 324]],
  '320x568': [[141, 141], [292, 141], [292, 311]],
}
/** แบบสูงเต็มจอ (iOS 27 extraLargePortrait) : กว้างเท่าขนาดใหญ่ สูง = ใหญ่ × 2 − กลาง ; 440×956 วัดจากภาพหน้าจอเครื่องจริง */
export const TALL = { '440x956': [378, 611], ...Object.fromEntries(Object.entries(PHONES).map(([k, [, m, l]]) => [k, [l[0], 2 * l[1] - m[1]]])) }
/** iPad แต่ละจอ → [เล็ก, กลาง, ใหญ่, กว้างพิเศษ] */
export const PADS = {
  '744x1133': [[141, 141], [305.5, 141], [305.5, 305.5], [634.5, 305.5]],
  '810x1080': [[146, 146], [320.5, 146], [320.5, 320.5], [669, 320.5]],
  '834x1194': [[155, 155], [342, 155], [342, 342], [715.5, 342]],
  '1024x1366': [[170, 170], [378.5, 170], [378.5, 378.5], [795, 378.5]],
}
export const ACCESSORY = { accessoryRectangular: [157, 72], accessoryCircular: [72, 72], accessoryInline: [234, 26] }
