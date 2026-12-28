// ===== วาด widget จำลองเป็น HTML ไว้ดูด้วยตา (24/12/2569) — ตำแหน่งจาก layout.mjs =====
// สีเป็นคู่สว่าง/มืดตาม Color.dynamic ; กล่องที่แตะได้มี title = ที่อยู่ ; ฟอนต์เป็นฟอนต์ไทยในเครื่อง (ไม่ใช่ฟอนต์จริงของไอโฟน)
import { raw } from './mock.mjs'
import { layoutWidget } from './layout.mjs'

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** สี → [r, g, b, a] ตามโหมด */
export function rgba(color, dark) {
  let c = raw(color) ?? color
  if (dark === 'clear') return [255, 255, 255, rgba(color, true)[3]] // ไอคอนแบบใส/ย้อมสี: ไอโฟนลงสีขาวให้ทุกอย่าง เหลือแค่ความทึบ
  if (c.light) c = dark ? c.dark : c.light
  let h = c.hex.replace('#', '')
  if (h.length === 3) h = h.replace(/./g, '$&$&')
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(h.length === 8 ? parseInt(h.slice(6), 16) / 255 : c.alpha ?? 1)
}
const css = (color, dark) => `rgba(${rgba(color, dark).map((v, i) => (i < 3 ? v : +v.toFixed(3))).join(',')})`
function gradient(g, dark) {
  const d = raw(g)
  const [a, b] = [raw(d.startPoint), raw(d.endPoint)]
  const dir = b.y - a.y === 0 ? 'to right' : b.x - a.x === 0 ? 'to bottom' : 'to bottom right'
  return `linear-gradient(${dir},${d.colors.map((c, i) => `${css(c, dark)} ${+((d.locations?.[i] ?? i / (d.colors.length - 1)) * 100).toFixed(2)}%`).join(',')})`
}
const WEIGHT = { ultraLight: 200, thin: 200, light: 300, regular: 400, medium: 500, semibold: 600, bold: 700, heavy: 800, black: 900 }

const n2 = v => +v.toFixed(2)
/** รูปที่วาดด้วย DrawContext → พื้นหลัง SVG */
function picture(img, dark) {
  const d = raw(img)
  const draw = s => {
    const paint = `fill="${css(s.fill, dark)}"`
    if (s.text) {
      const x = s.side === 'left' ? s.x : s.side === 'right' ? s.x + s.width : s.x + s.width / 2
      const [weight, size] = [WEIGHT[s.font.weight], s.font.size]
      return `<text x="${n2(x)}" y="${n2(s.y + size * (/[฀-๿]/.test(s.text) ? 1.02 : 0.952))}" text-anchor="${{ left: 'start', center: 'middle', right: 'end' }[s.side]}" font-family="Segoe UI,Leelawadee UI,sans-serif" font-size="${size}" font-weight="${weight}" ${paint}>${esc(s.text)}</text>`
    }
    if (s.ops) return `<path d="${s.ops.map(([c, ...v]) => c + v.map(n2).join(' ')).join('')}" ${paint}/>`
    if (s.line) return `<ellipse cx="${n2(s.x + s.width / 2)}" cy="${n2(s.y + s.height / 2)}" rx="${n2(s.width / 2)}" ry="${n2(s.height / 2)}" fill="none" stroke="${css(s.fill, dark)}" stroke-width="${s.line}"/>`
    if (s.ellipse) return `<ellipse cx="${s.x + s.width / 2}" cy="${s.y + s.height / 2}" rx="${s.width / 2}" ry="${s.height / 2}" ${paint}/>`
    return `<rect x="${n2(s.x)}" y="${n2(s.y)}" width="${n2(s.width)}" height="${n2(s.height)}" rx="${n2(s.rx ?? 0)}" ${paint}/>`
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${d.width} ${d.height}">${d.shapes.map(draw).join('')}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") center/100% 100%`
}

/** จุด (x, y) อยู่ในเส้นรอบ ops ไหม (นับรอบแบบ nonzero เหมือน CoreGraphics ; เส้นโค้งแตกเป็นเส้นสั้น) */
function within(ops, x, y) {
  let wind = 0
  let at = [0, 0]
  let start = at
  const line = to => {
    if ((at[1] <= y) !== (to[1] <= y)) {
      const cross = (to[0] - at[0]) * (y - at[1]) - (x - at[0]) * (to[1] - at[1])
      if (to[1] > at[1] ? cross > 0 : cross < 0) wind += to[1] > at[1] ? 1 : -1
    }
    at = to
  }
  for (const [c, ...v] of ops) {
    if (c === 'M') { at = v; start = v } else if (c === 'L') line(v)
    else if (c === 'Z') line(start)
    else {
      const a = at
      for (let i = 1; i <= 8; i++) { const t = i / 8; const u = 1 - t; line([0, 1].map(k => u ** 3 * a[k] + 3 * u * u * t * v[k] + 3 * u * t * t * v[2 + k] + t ** 3 * v[4 + k])) }
    }
  }
  return wind !== 0
}
/** สีของรูปที่จุด (x, y) ในหน่วยของรูป ทับบนสี base — ไว้ตรวจว่าตัวหนังสือตัดกับพื้นพอ */
export function colorAt(img, x, y, base = [255, 255, 255], dark = false) {
  let out = base
  for (const s of raw(img).shapes) {
    if (s.text || s.line) continue
    let hit
    if (s.ops) hit = within(s.ops, x, y)
    else {
      const r = s.rx ?? 0
      const [dx, dy] = [Math.max(s.x + r - x, x - (s.x + s.width - r), 0), Math.max(s.y + r - y, y - (s.y + s.height - r), 0)]
      hit = x >= s.x && x <= s.x + s.width && y >= s.y && y <= s.y + s.height && dx * dx + dy * dy <= r * r + 1e-6
    }
    if (!hit) continue
    const [cr, cg, cb, a] = rgba(s.fill, dark)
    out = [cr, cg, cb].map((v, i) => out[i] + (v - out[i]) * a)
  }
  return out
}

/** out.widget → { html, issues, cut } ขนาด w×h */
export function renderWidget(tree, w, h, { dark = false, accessory = false } = {}) {
  const { boxes, issues, cut } = layoutWidget(tree, w, h)
  const ink = accessory ? '#fff' : dark ? '#fff' : '#000'
  const parts = boxes.map(({ node, x, y, w: bw, h: bh, scale = 1 }, i) => {
    if (node.kind === 'WidgetSpacer' || node.drawn) return '' // drawn = อยู่ในรูปพื้นหลังแล้ว
    const st = [`left:${x.toFixed(2)}px`, `top:${y.toFixed(2)}px`, `width:${bw.toFixed(2)}px`, `height:${bh.toFixed(2)}px`]
    if (node.kind === 'WidgetText') {
      const f = raw(node.font) ?? { size: 16, weight: 'regular' }
      st.push(`font:${WEIGHT[f.weight]} ${+(f.size * scale).toFixed(2)}px/${bh.toFixed(2)}px ${f.shape === 'mono' ? 'Consolas,' : ''}var(--f)`, `color:${node.textColor ? css(node.textColor, dark) : ink}`)
      if (/^\d{1,2}$|^\+$/.test(node.text)) st.push('text-align:center')
      if (node.lineLimit === 1) st.push('white-space:nowrap')
      else st.push(`line-height:${(f.size * 1.35).toFixed(2)}px`)
      if (cut.includes(node.text)) st.push('overflow:hidden', 'text-overflow:ellipsis')
      if (node.textOpacity < 1) st.push(`opacity:${node.textOpacity}`)
      return `<span style="${st.join(';')}">${esc(node.text).replace(/\u00a0/g, '<b style="display:inline-block;width:.28em"></b>')}</span>`
    }
    if (i === 0) return ''
    if (node.kind === 'WidgetImage') return `<i style="${st.join(';')};background:${esc(picture(node.image, dark))}"></i>`
    if (node.backgroundImage) st.push(`background:${esc(picture(node.backgroundImage, dark))}`)
    else if (node.backgroundGradient) st.push(`background:${gradient(node.backgroundGradient, dark)}`)
    else if (node.backgroundColor) st.push(`background:${css(node.backgroundColor, dark)}`)
    if (node.cornerRadius) st.push(`border-radius:${node.cornerRadius}px`)
    if (node.borderWidth) st.push(`box-shadow:inset 0 0 0 ${node.borderWidth}px ${css(node.borderColor, dark)}`)
    return `<i style="${st.join(';')}"${node.url ? ` title="${esc(node.url)}"` : ''}></i>`
  })
  const bg = dark === 'clear' ? 'linear-gradient(150deg,rgba(120,140,165,.5),rgba(50,64,86,.55))' : tree.backgroundImage ? esc(picture(tree.backgroundImage, dark)) : tree.backgroundGradient ? gradient(tree.backgroundGradient, dark) : tree.backgroundColor ? css(tree.backgroundColor, dark) : accessory ? (tree.addAccessoryWidgetBackground ? 'rgba(255,255,255,.22)' : 'transparent') : '#fff'
  const round = accessory ? (tree.addAccessoryWidgetBackground ? h / 2 : 0) : 26
  return { html: `<div class="w" style="width:${w}px;height:${h}px;border-radius:${round}px;background:${bg}">${parts.join('')}</div>`, issues, cut }
}

export const PAGE_CSS = `:root{--f:"Segoe UI","Leelawadee UI","Sukhumvit Set",sans-serif}
body{margin:0;padding:24px;font:14px var(--f);background:#6f7f95;color:#fff}
h2{margin:18px 0 8px;font-size:16px}.r{display:flex;flex-wrap:wrap;gap:22px;align-items:flex-start}
figure{margin:0}figcaption{margin:6px 0 0;font-size:12px;max-width:364px;opacity:.9}
.w{position:relative;overflow:hidden}.w>*{position:absolute;display:block}
.lock{padding:18px;border-radius:18px;background:linear-gradient(160deg,#33506e,#7a5570)}`
