// ===== widget "ตารางงาน" บนไอโฟน (แอป Scriptable) — โค้ดวาดหน้าตาและดึงงาน (24/12/2569) =====
// - ในไอโฟนมีแค่ตัวโหลดสั้นๆ (lib/agendaWidgetCode.ts) มันมาดึงไฟล์นี้ไปรันเอง → แก้ไฟล์นี้แล้ว deploy ทุกเครื่องได้ของใหม่ ไม่ต้องวางโค้ดซ้ำ
// - ทั้งไฟล์ต้องเป็นฟังก์ชันเดียว async (KEY, BASE) => widget : ห้าม import · โยน error = ตัวโหลดใช้ชุดเก่าที่เคยใช้ได้แทน
// - ไฟล์นี้ใครก็เปิดอ่านได้: ห้ามใส่กุญแจหรือข้อมูลจริง
// - ใช้เฉพาะคำสั่งที่มีในคู่มือ Scriptable (ตัวจำลองแบบเข้ม + ชุดทดสอบ: tools/scriptable-mock, tools/seat-tests/agenda-scriptable.test.mjs)
(async (KEY, BASE) => {
  // ---------- วันที่ (เวลาไทยเสมอ — ไอโฟนอาจตั้งเวลาประเทศอื่น จึงอ่านด้วย getUTC* หลังบวก 7 ชม. เท่านั้น) ----------
  const DAY = 86400000
  const TH = 7 * 3600000
  const DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
  const DAYS2 = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
  const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
  const MONTHS2 = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
  const now = Date.now()
  const keyOf = ms => new Date(ms).toISOString().slice(0, 10)
  const msOf = day => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10))
  const addDays = (day, n) => keyOf(msOf(day) + n * DAY)
  const weekday = day => new Date(msOf(day)).getUTCDay()
  const dateOf = day => +day.slice(8, 10)
  const short = day => `${dateOf(day)} ${MONTHS2[+day.slice(5, 7) - 1]}`
  const clock = (ms, n = 16) => new Date(ms + TH).toISOString().slice(11, n) // n = 19: ถึงวินาที
  const minutes = t => (t ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : null)
  const today = keyOf(now + TH)
  const nowMin = minutes(clock(now))
  const nextMidnight = (Math.floor((now + TH) / DAY) + 1) * DAY - TH
  /** 'พรุ่งนี้ พฤ. 24 ธ.ค.' */
  const dayLabel = day => {
    const near = day === today ? 'วันนี้ ' : day === addDays(today, 1) ? 'พรุ่งนี้ ' : ''
    return `${near}${DAYS2[weekday(day)]}. ${short(day)}`
  }

  // ---------- ดึงงาน + จำคำตอบล่าสุดไว้ในเครื่อง (เน็ตหลุดก็ยังเห็นงาน) ----------
  const fm = FileManager.local()
  const file = fm.joinPath(fm.libraryDirectory(), `newcute-agenda-jobs-${KEY.slice(-8)}.json`)
  const clean = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim()
  const jobOf = v => {
    if (!v || typeof v !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(v.day)) return null
    const time = t => (/^\d{2}:\d{2}$/.test(t) ? t : null)
    return {
      day: v.day, start: time(v.start), end: time(v.start) && time(v.end), title: clean(v.title), place: clean(v.place),
      color: v.color >= 0 && v.color <= 5 ? Math.floor(v.color) : 0, done: v.done === true, by: clean(v.by) || null,
    }
  }
  const parse = s => { try { return JSON.parse(s) } catch (e) { return null } }

  // ok = ล่าสุด · old = งานชุดที่จำไว้ (ต่อเซิร์ฟเวอร์ไม่ได้) · off = โค้ดถูกยกเลิก · denied = บัญชีไม่มีสิทธิ์แล้ว · down = ต่อไม่ได้และไม่มีชุดที่จำไว้
  let state = 'down'
  let data = null
  // แตะ ↻ (Scriptable 1.8): รันโค้ดนี้ 1 รอบ แล้ววาดใหม่อีก 1 รอบทันที → รอบวาดใช้งานที่รอบแรกเพิ่งดึงมา ไม่ต้องถามเซิร์ฟเวอร์ซ้ำ
  const tapped = !!args.widgetAction
  let echo = 0 // รอบวาดภายใน 15 วิหลังแตะ = เวลาที่ได้ผล (โชว์ให้รู้ว่ากดติดแล้ว ; ไอโฟนอาจวาดซ้ำ 2 รอบ จึงดูจากเวลา ไม่ใช่ใช้ครั้งเดียวทิ้ง)
  try {
    const c = !tapped && !config.runsInApp && fm.fileExists(file) ? parse(fm.readString(file)) : null
    if (c && Math.abs(now - c.tap) < 15000 && Array.isArray(c.jobs) && c.from <= today && today <= c.to) { data = { at: c.at, from: c.from, to: c.to, jobs: c.jobs }; state = c.fail ? 'old' : 'ok'; echo = c.tap }
  } catch (e) { /* อ่านไม่ได้ = ดึงใหม่ตามปกติ */ }
  if (!data) try {
    const r = new Request(`${BASE}/api/day/widget`)
    r.headers = { Authorization: `Bearer ${KEY}` }
    r.timeoutInterval = 10
    const j = parse(await r.loadString())
    const status = r.response.statusCode
    // เชื่อเฉพาะคำตอบของระบบเรา: หน้า error ของโฮสต์ (401/403 ที่ไม่ใช่ JSON ของเรา) = ต่อไม่ได้ ไม่ใช่ถูกยกเลิก
    if (j && status === 200 && j.ok === true && Array.isArray(j.jobs)) {
      data = { at: now, from: String(j.from), to: String(j.to), jobs: j.jobs.map(jobOf).filter(Boolean) }
      if (tapped) data.tap = Date.now()
      state = 'ok'
    } else if (j && j.ok === false && (status === 401 || status === 403)) {
      state = status === 401 ? 'off' : 'denied'
    }
  } catch (e) { /* ไม่มีเน็ต / เซิร์ฟเวอร์ล่ม */ }
  try {
    if (echo) { /* ใช้ชุดที่รอบแตะเพิ่งจำไว้ */ } else if (state === 'ok') fm.writeString(file, JSON.stringify(data))
    else if (state !== 'down') { if (fm.fileExists(file)) fm.remove(file) } // ถูกยกเลิก: ไม่เก็บงานไว้ในเครื่องอีก
    else if (fm.fileExists(file)) {
      const c = parse(fm.readString(file))
      if (c && c.at > 0 && Array.isArray(c.jobs) && c.from <= today && today <= c.to) {
        data = { at: c.at, from: c.from, to: c.to, jobs: c.jobs }
        state = 'old'
        if (tapped) fm.writeString(file, JSON.stringify({ ...data, tap: Date.now(), fail: true })) // รอบวาดบอกผลทันที ไม่ต้องรอเน็ตอีกรอบ
      }
    }
  } catch (e) { /* อ่าน/เขียนไฟล์ในเครื่องไม่ได้ = แค่ไม่มีชุดสำรอง */ }

  // ทุกครั้งที่ทำงาน (ในแอปหรือบน widget) = ให้รอบถัดไปมาเอาโค้ดชุดใหม่ ไม่ต้องรอครบ 1 ชม. ของตัวโหลด (แตะ ↻ = เว้นรอบวาดที่ตามมาทันที จะได้ขึ้นเร็ว) (ชุดเดิมยังเก็บไว้เป็นตัวสำรอง — ดู lib/agendaWidgetCode.ts)
  // ห้ามทำเฉพาะตอนรันในแอป: คู่มือไม่รับรองว่าแอปกับ widget ใช้โฟลเดอร์เดียวกัน — 24/12/2569 เครื่องหนึ่งค้างโค้ดเก่าเป็นชั่วโมง แตะแล้วเจอหน้ารหัส
  // ในแอป = ทุกขนาด · บน widget = ไฟล์ของขนาดตัวเองเท่านั้น (หน่วยความจำของ widget มีจำกัด)
  try {
    const dir = fm.libraryDirectory()
    for (const name of config.runsInApp ? fm.listContents(dir) : [`newcute-agenda-code-${config.widgetFamily}.json`]) {
      const path = fm.joinPath(dir, name)
      if (!name.startsWith('newcute-agenda-code-') || !fm.fileExists(path)) continue
      const kept = parse(fm.readString(path))
      if (kept && kept.code && kept.at) fm.writeString(path, JSON.stringify({ at: tapped ? now - 3590 * 1000 : 0, code: kept.code }))
    }
  } catch (e) { /* แค่ต้องรอครบชั่วโมงเหมือนเดิม */ }

  const jobs = data ? data.jobs : []
  const byDay = new Map()
  for (const j of jobs) byDay.set(j.day, (byDay.get(j.day) || []).concat(j))
  const openOf = day => (byDay.get(day) || []).filter(j => !j.done)
  /** เลิกไปแล้ว (ไม่มีเวลาเลิก = นับ 1 ชม. ; งาน b.oncloud เวลาเริ่มคือเวลาทีมถึง = นับ 8 ชม.) — งานของวันนี้เท่านั้น ; ข้ามเที่ยงคืน = ยังไม่เลิก */
  const past = j => {
    if (j.day !== today || !j.start) return false
    const a = minutes(j.start)
    const b = j.end ? minutes(j.end) : a + (j.by === 'b.oncloud' ? 480 : 60)
    return b > a && b <= nowMin
  }
  /** เลือก n งานที่ควรเห็น: ที่ยังไม่เลิกก่อน แล้วค่อยที่เพิ่งเลิก — เรียงตามเวลาเหมือนเดิม */
  const pick = (list, n) => {
    const best = list.filter(j => !past(j)).concat(list.filter(past).reverse()).slice(0, n)
    return list.filter(j => best.includes(j))
  }
  const openToday = openOf(today)
  const nextDays = [...byDay.keys()].filter(d => d > today && openOf(d).length > 0).sort()
  const noneToday = (byDay.get(today) || []).length > 0 ? 'วันนี้เสร็จครบแล้ว' : 'วันนี้ไม่มีงาน'
  const oldAt = data && state === 'old' ? data.at : null
  const oldText = withTime => {
    if (!oldAt) return ''
    if (echo) return heights[4] < 310 ? 'ดึงไม่ได้' : `ดึงไม่ได้ ${clock(echo, 19)}` // เพิ่งแตะ ↻ แต่ต่อไม่ได้
    const day = keyOf(oldAt + TH)
    return `ข้อมูลเมื่อ ${day === today ? clock(oldAt) : withTime ? `${short(day)} ${clock(oldAt)}` : short(day)}`
  }

  // ---------- สี (สว่าง/มืดตามไอโฟน) + ตัวช่วยวาด ----------
  const two = (light, dark, a = 1, b = a) => Color.dynamic(new Color(light, a), new Color(dark, b))
  const INK = two('#1C2230', '#F1F8FF')
  const GRAY = two('#3F4C63', '#D0DEEC')
  const BLUE = two('#084A8E', '#BCE4FF')
  const RED = two('#B3372A', '#FFB3A6')
  // พื้นทุกแผ่นต้องบาง (ไม่เกิน ~1 ใน 3): ถ้าตั้งไอคอนเป็นแบบ "ใส"/"ย้อมสี" ไอโฟนจะเอาพื้นหลังออก ใส่กระจกจริงแทน แล้วลงสีขาวให้ทุกอย่าง
  // เหลือแค่ความทึบ — แผ่นที่ทึบจะขาวทับตัวหนังสือขาวจนอ่านไม่ออก (ปุ่มและช่องวันนี้จึงเป็นแผ่นบาง + ขอบ ไม่ใช่สีทึบ)
  const GLASS = two('#FFFFFF', '#FFFFFF', 0.3, 0.1)
  const PRESS = two('#0A5FB4', '#8AD0FF', 0.1, 0.14)
  const EDGE = two('#0A5FB4', '#8AD0FF', 0.6, 0.7)
  const RIM = two('#FFFFFF', '#FFFFFF', 0.92, 0.26)
  // 6 สีเดียวกับในระบบ (AGENDA_COLORS): dot = จุดและขีดหน้าแถว (แบบบาง = พื้นแถวงาน) · deep = ตัวเลขเวลา
  const HUES = [
    ['#2F9BF2', '#4FB0FF', '#0E4F8C', '#D3EAFF'],
    ['#FF6B4A', '#FF9478', '#8A2C15', '#FFDDD3'],
    ['#18BFA6', '#3FD9C2', '#08594F', '#C6F8EF'],
    ['#FFAE1F', '#FFC65C', '#6B4300', '#FFE7B0'],
    ['#4DC35C', '#74DD80', '#1C5827', '#C9F7C8'],
    ['#7B7BF5', '#A3A2FF', '#3F3D9E', '#E4E3FF'],
  ].map(h => ({ hex: h[0], tint: (light, dark) => two(h[0], h[1], light, dark), dot: two(h[0], h[1]), fade: two(h[0], h[1], 0.38), deep: two(h[2], h[3]) }))

  const F = {
    plain: n => Font.mediumRoundedSystemFont(n),
    semi: n => Font.semiboldRoundedSystemFont(n),
    bold: n => Font.boldRoundedSystemFont(n),
  }
  const slope = (colors, x, y, stops) => {
    const g = new LinearGradient()
    g.colors = colors
    g.locations = stops || colors.map((c, i) => i / (colors.length - 1))
    g.startPoint = new Point(0, 0)
    g.endPoint = new Point(x, y)
    return g
  }
  const say = (box, s, font, color) => {
    const t = box.addText(s)
    t.font = font
    t.lineLimit = 1
    if (color) t.textColor = color
    return t
  }
  /** กล่องแนวนอน/แนวตั้ง ขนาด 0 = ตามเนื้อหา — ไม่ใส่ระยะขอบกับกล่องที่กำหนดขนาด (ลำดับการคิดไม่มีในคู่มือ) */
  const box = (parent, w, h, vertical) => {
    const s = parent.addStack()
    s.size = new Size(w, h)
    if (vertical) s.layoutVertically()
    else { s.layoutHorizontally(); s.centerAlignContent() }
    return s
  }
  const skin = (s, radius, fill, edge) => {
    s.backgroundColor = fill || GLASS
    s.cornerRadius = radius
    s.borderColor = edge || RIM
    s.borderWidth = 1
  }
  /** แผ่นสีทึบขนาดตายตัว (จุด/ขีด) — กล่องต้องมีของข้างในจึงใส่ช่องว่าง 1 */
  const chip = (parent, w, h, color) => {
    const s = box(parent, w, h)
    s.backgroundColor = color
    s.cornerRadius = Math.min(w, h) / 2
    s.addSpacer(1)
  }
  /** รูปพื้นใสขนาด w × h จากแผ่นสีมุมมน [x, y, กว้าง, สูง, รัศมี, สี, ความทึบ] — ใช้แทนกล่องสีหลายๆ ชิ้น ; เครื่องวาดไม่ได้ = null */
  const picture = (w, h, shapes) => {
    try {
      const d = new DrawContext()
      d.size = new Size(w, h)
      d.opaque = false
      d.respectScreenScale = true
      for (const [x, y, wide, high, r, hex, alpha] of shapes) {
        const p = new Path()
        p.addRoundedRect(new Rect(x, y, wide, high), r, r)
        d.addPath(p)
        d.setFillColor(new Color(hex, alpha))
        d.fillPath()
      }
      return d.getImage()
    } catch (e) { return null }
  }
  /** บรรทัดเดียวสูง h ชิดซ้าย */
  const line = (parent, h, s, font, color) => {
    const b = box(parent, 0, h)
    say(b, s, font, color)
    b.addSpacer()
    return b
  }
  /** ชื่อคนลงงานแบบสั้น (ไม่ตัดกลางสระ/วรรณยุกต์) */
  const name = (by, max) => {
    if (by === 'b.oncloud') return by // งานที่ขึ้นมาเองจากร้าน b.oncloud: ชื่อร้านต้องอ่านออกเต็มคำ
    const a = Array.from(by)
    let n = max
    while (n < a.length && /[ัิ-ฺ็-๎]/.test(a[n])) n++
    return a.length > n ? `${a.slice(0, n).join('')}…` : by
  }

  // กุญแจอยู่หลัง # : แตะแล้วเข้าตารางงานเลยไม่ต้องใส่รหัส (หน้าเว็บอ่านแล้วลบออกจากที่อยู่ทันที ส่วนหลัง # ไม่ถูกส่งไปกับคำขอ จึงไม่ติด log)
  const page = (day, add, off) => `${BASE}/day?d=${day}${add ? '&add=1' : ''}${off ? '&off=1' : ''}#k=${KEY}`
  const family = String(config.widgetFamily || 'medium')
  const lock = family.startsWith('accessory')
  // ช่อง Parameter ในหน้าแก้ไขวิดเจ็ต: ว่าง = หน้าตาปกติ เหมือนกันทุกเครื่อง · 1 = รายการล้วนไม่มีปฏิทิน · 2 = ตัวหนังสือล้วน · 5 = ปฏิทินพื้นสีแทนจุด แถวงานบรรทัดเดียว
  // 1/2/5 มีไว้เป็นทางสำรองของเครื่องที่ช่องขึ้นเป็นสีขาวเปล่า (หนักเกินหน่วยความจำของ widget): 24/12/2569 iPhone เครื่องหนึ่ง ~330 ชิ้น = ขาว · แบบ 1 ~135 ชิ้น กับแบบ 5 ~138 ชิ้น = ขึ้น
  // → แบบ 1/2/5 พิสูจน์แล้วบนเครื่องนั้น ห้ามทำให้หนักขึ้น ; แบบปกติ (บอสสั่งให้สองเครื่องเหมือนกันทุกอย่าง) ต้องไม่หนักกว่าแบบ 5 เกินราว 1 ใน 5 ; 3/4 เคยใช้ทดสอบ = แบบปกติ
  const digit = String(args.widgetParameter || '').trim().replace(/[๑-๕]/, c => c.charCodeAt(0) - 0x0e50)
  const level = ['1', '2', '5'].includes(digit) ? +digit : 0

  const w = new ListWidget()
  w.url = page(today, false, state === 'off') // ถูกยกเลิก: หน้าเว็บบอกเหตุและวิธีสร้างโค้ดใหม่ ไม่เด้งไปหน้ารหัสเฉยๆ
  // ไอโฟนเป็นคนตัดสินเวลาจริง: ขอใหม่อย่างเร็ว 15 นาที (ต่อไม่ได้เลย 5 นาที) และหลังเที่ยงคืนไทยทันที เพื่อให้วันที่ไม่ค้าง
  w.refreshAfterDate = new Date(Math.min(now + (state === 'down' ? 5 : 15) * 60000, nextMidnight + 20000))

  // ข้อความเมื่อไม่มีงานให้แสดง — แยกจาก "ไม่มีงาน" เสมอ
  const TROUBLE = {
    off: ['โค้ดถูกยกเลิก', 'แตะเพื่อสร้างโค้ดใหม่ มาวางแทนโค้ดเดิม', 'ยกเลิกแล้ว'],
    denied: ['ไม่มีสิทธิ์ใช้', 'ให้แอดมินเปิดสิทธิ์ให้บัญชีนี้ แล้วรอสักครู่', 'ไม่มีสิทธิ์'],
    down: ['ดึงงานไม่ได้', 'ตรวจอินเทอร์เน็ต แล้วแตะเพื่อเปิดตารางงาน', 'ต่อไม่ได้'],
  }[state]

  // ---------- หน้าจอล็อก (ไอโฟนลงสีให้เอง จึงไม่ตั้งสี) ----------
  if (lock) {
    const live = openToday.filter(j => !past(j))
    const next = live[0] || (nextDays.length ? openOf(nextDays[0])[0] : openToday[0])
    const when = j => `${j.day === today ? '' : j.day === addDays(today, 1) ? 'พรุ่งนี้ ' : `${short(j.day)} `}${j.start || 'ทั้งวัน'}`
    if (family === 'accessoryInline') {
      say(w, TROUBLE ? `ตารางงาน ${TROUBLE[2]}` : next ? `${when(next)} ${next.title}` : 'ยังไม่มีงาน', F.semi(14))
      return w
    }
    w.setPadding(0, 0, 0, 0)
    if (family === 'accessoryCircular') {
      w.addAccessoryWidgetBackground = true
      for (const [s, font, h] of [[TROUBLE ? '!' : String(openToday.length), F.bold(24), 29], [TROUBLE ? 'ตาราง' : 'งาน', F.semi(11), 15]]) {
        const b = box(w, 0, h)
        b.addSpacer()
        say(b, s, font)
        b.addSpacer()
      }
      return w
    }
    const rest = live.filter(j => j !== next).length
    const lines = TROUBLE ? ['ตารางงาน', TROUBLE[0], 'แตะเพื่อเปิด']
      : !next ? ['ตารางงาน', noneToday, oldText(true)]
        : [when(next), next.title, oldText(true) || [next.by && name(next.by, 12), rest > 0 && `อีก ${rest} งานวันนี้`].filter(Boolean).join(' · ') || next.place]
    line(w, 17, lines[0], F.semi(12))
    line(w, 22, lines[1], F.bold(15))
    if (lines[2]) line(w, 16, lines[2], F.plain(11))
    return w
  }

  // ---------- หน้าจอโฮม ----------
  // ความสูงของ widget ในแต่ละรุ่น [เล็ก/กลาง, ใหญ่, สูงเต็มจอ, เป็น iPad, ความกว้างของขนาดใหญ่] — ไม่รู้จัก/ถามไม่ได้ = ใช้ค่าเล็กของรุ่นใกล้เคียง (เหลือที่ว่าง ดีกว่าล้น)
  // สูงเต็มจอ (iOS 27 'extraLargePortrait') = ใหญ่ + กลาง + ช่องไฟ = ใหญ่ × 2 − กลาง ; จอ 440×956 วัดจากเครื่องจริง 24/12/2569 = 378 × 611
  const heights = (() => {
    let size = null
    try { size = Device.screenSize() } catch (e) { /* ใช้ค่ากลางด้านล่าง */ }
    const long = size ? Math.max(size.width, size.height) : 812
    const wide = size ? Math.min(size.width, size.height) : 375
    const add = (m, l, w, xl) => [m, l, xl || 2 * l - m, wide >= 700, w]
    if (wide >= 700) return add(141, 305, 305) // iPad
    if (wide < 350) return add(141, 311, 292)
    const row = [[956, 170, 382, 378, 611], [926, 170, 382, 364], [896, 169, 379, 360], [844, 158, 354, 338], [780, 155, 345, 329], [736, 157, 357, 348]].find(r => long >= r[0])
    return row ? add(...row.slice(1)) : add(148, 324, 321)
  })()
  const big = family.startsWith('large') || family.startsWith('extraLarge')
  const tall = family.startsWith('extraLarge') && !(family === 'extraLarge' && heights[3]) // 'extraLarge' ของ iPad = กว้าง ไม่ใช่สูง
  const calm = level === 5 && big && (tall || family !== 'extraLarge') // iPad แบบกว้างพิเศษใช้แบบ 1
  const PAD = tall ? 14 : big ? 10 : 11
  const room = heights[tall ? 2 : big ? 1 : 0] - 2 * PAD
  const EDGES = tall ? 14 : 12
  w.setPadding(PAD, EDGES, PAD, EDGES)
  if (level === 2) {
    // ตัวหนังสือล้วน: ไม่มีกล่อง ไม่มีไล่สี ไม่เกินราว 25 ชิ้น
    w.backgroundColor = two('#E6F3FF', '#101E38')
    w.spacing = 4
    const lines = [[TROUBLE ? TROUBLE[0] : dayLabel(today), INK]]
    if (TROUBLE) lines.push([TROUBLE[1], GRAY])
    else {
      for (const day of [today, ...nextDays]) {
        if (day !== today) lines.push([dayLabel(day), BLUE])
        for (const j of openOf(day)) lines.push([`${j.start || 'ทั้งวัน'} ${j.title || 'งาน'}`, INK])
        if (day === today && !openToday.length) lines.push([noneToday, GRAY])
      }
    }
    lines.slice(0, Math.min(20, Math.floor(room / 25))).forEach(([s, color], i) => say(w, s, i ? F.semi(14) : F.bold(16), color))
    w.addSpacer()
    return w
  }
  w.backgroundGradient = slope([two('#9BDAFC', '#0B3650'), two('#D4F6F3', '#0B4147'), two('#D5E8FF', '#16294E'), two('#FFD8C6', '#4A2C3B')], 1, 1)

  if (TROUBLE) {
    const p = box(w, 0, 0, true)
    const tight = family === 'small'
    const pad = tight ? 9 : 12
    p.setPadding(pad, pad, pad, pad)
    skin(p, 18)
    line(p, 20, 'ตารางงาน', F.bold(13), BLUE)
    p.addSpacer(2)
    line(p, 22, TROUBLE[0], F.bold(tight ? 14 : 15), INK)
    p.addSpacer(2)
    const t = say(p, TROUBLE[1], F.plain(12), GRAY)
    t.lineLimit = 3
    return w
  }

  /** ปุ่ม + เพิ่มงาน */
  const addButton = (parent, width, h) => {
    const b = box(parent, width, h)
    skin(b, h / 2, PRESS, EDGE)
    b.url = page(today, true)
    if (width) b.addSpacer()
    const pad = width ? '' : '\u00a0\u00a0\u00a0' // ช่องไฟในตัวหนังสือ แทนช่องว่างอีก 2 ชิ้น
    say(b, `${pad}+ เพิ่มงาน${pad}`, F.bold(13), BLUE)
    if (width) b.addSpacer()
  }

  // แถวงานของแบบปกติ จากสบายตาที่สุดไปประหยัดที่สุด: min/max = ความสูง · gap = ช่องไฟระหว่างแถว · parts = จำนวนชิ้น (กล่อง/ตัวหนังสือ/รูป/ช่องว่าง)
  // งานของวันลงไม่ครบ = เลื่อนไปใช้แบบถัดไป (ดู lay) — ตัวหนังสือไม่ต่ำกว่า 11 เสมอ
  const FULL = tall ? { min: 47, max: 47, gap: 5, parts: 9 } : { min: 24, max: 24, gap: 3, parts: 7 } // หน้าตาหลัก
  // แบบย่อ: ชื่อคนชิดขวาสุดเหมือน FULL (บอสสั่ง 25/12/2569) · parts ไม่รวมรูปขีดสี (ดู drawRows)
  const PAIR = { min: 38, max: 47, gap: 4, parts: 6 } // 2 บรรทัด: เวลา · สถานที่ / ชื่องาน
  const LINE = { min: big ? 20 : 19, max: tall ? 30 : 24, gap: 3, parts: 5 } // บรรทัดเดียว: เวลา ชื่องาน · สถานที่
  const THIN = { ...LINE, parts: 4 } // ทางสุดท้ายของ iPad กว้างพิเศษ: ชื่อคนต่อท้ายชื่องาน
  const WRAP = tall ? 23 : 19 // ชื่องานยาว: ขึ้นบรรทัดที่ 2 ถ้ามีที่ (เผื่อบรรทัดไทยบนเครื่องจริงสูงถึง 1.45 เท่าของตัวอักษร)
  const wide = heights[4] - 2 * EDGES
  /** จำนวนตัวอักษรที่กินความกว้าง (ไม่นับสระบน/ล่างและวรรณยุกต์) */
  const chars = s => Array.from(s).filter(c => !/[ัิ-ฺ็-๎]/.test(c)).length
  /** ตัดเหลือ n ตัวอักษรที่กินความกว้าง (ใส่ … ท้าย) */
  const clip = (s, n) => {
    if (chars(s) <= n) return s
    const all = Array.from(s)
    let k = all.length
    while (k > 0 && chars(all.slice(0, k).join('')) > n - 1) k--
    return `${all.slice(0, k).join('').trim()}…`
  }
  // ความกว้างข้อความ (จุด) โดยประมาณ: เท่าของขนาดตัวอักษรตามกลุ่มตัวอักษร — กว้างกว่าฟอนต์จริงบนไอโฟนราว 1 ใน 10 (เทียบภาพหน้าจอเครื่องจริง 25/12/2569)
  const EM = [[/[ัิ-ฺ็-๎]/, 0], [/[\s.,:·!'เijlI]/, 0.3], [/[ะโใไงรfrt()/-]/, 0.48], [/[าำวๆ]/, 0.53], [/[จธฐแฯอฮ–]/, 0.58], [/[mw]/, 0.96], [/[กคฅดตถบปยลศสฤฎฏภษมa-z0-9&]/, 0.64], [/[ขฃฉชซทนผฝหA-Z+]/, 0.72], [/[พฟฆฬฑ]/, 0.8]]
  const widths = new Map()
  const ink = (s, size) => {
    if (!widths.has(s)) widths.set(s, Array.from(s).reduce((n, c) => n + (EM.find(e => e[0].test(c)) || [0, 1])[1], 0))
    return widths.get(s) * size * 1.05
  }
  /** ชื่อคนที่ชิดขวาของแถวแบบย่อ (จอแคบ: ชื่อยาวย่อก่อน ไม่ให้เบียดเวลา) + ความกว้างที่ใช้ */
  const WHO = tall ? 13 : big ? 12 : 11 // ขนาดตัวอักษร
  const who = j => (j.by ? name(j.by, wide > 330 ? (big ? 12 : 8) : big && !j.end ? 8 : 7) : '')
  const whoWide = j => (j.by ? 7 + ink(`${who(j)}\u00a0\u00a0`, WHO) : 0)
  /** ชื่องานน่าจะยาวเกิน 1 บรรทัดของการ์ด (แบบใหญ่: มีเวลากับชื่อคนด้วย) · PAIR: ย่อตัวหนังสือเหลือ scale แล้วยังเกิน */
  const long = (j, kind, scale) => (kind === PAIR ? ink(j.title, 16) * scale > wide - 40 - whoWide(j)
    : tall ? chars(j.title) * 9.4 > wide - 36 : chars(j.title) * 8.7 > wide - (j.end ? 118 : 78) - (j.by ? 12 + chars(name(j.by, 12)) * 7 : 0))
  const timeOf = j => `${j.start || 'ทั้งวัน'}${big && j.end ? `–${j.end}` : ''}`
  /** แถวบรรทัดเดียว: text = ชื่องาน · สถานที่ (เมื่อลงได้ทั้งคำ) · by = ชื่อคนชิดขวา · lost = มีอะไรอ่านไม่ครบ */
  const oneLine = (j, size, kind) => {
    let text = j.title || 'งาน'
    const free = (big ? wide : family === 'medium' ? wide - 108 : heights[0] - 2 * EDGES) - 40 - ink(timeOf(j), big ? 13 : 12) // ที่ของชื่องาน + ชื่อคน
    const need = ink(text, size) * (big ? 0.8 : 0.86) // ย่อตัวหนังสือสุดแล้ว
    let by = kind === THIN || family === 'small' ? '' : who(j)
    if ((need > free - whoWide(j) && need <= free) || 2 * whoWide(j) - 7 > free) by = '' // ตัดชื่อคนเฉพาะเมื่อทำให้ชื่องานอ่านครบ หรือชื่อคนเองก็ลงไม่พอ
    const room = free - (by ? whoWide(j) : 0)
    let lost = need > room || (!by && !!j.by && kind !== THIN)
    for (const more of [kind === THIN && who(j), big && j.place]) {
      if (!more) continue
      if (ink(`${text} · ${more}`, size) <= room) text += ` · ${more}`
      else lost = true
    }
    return { text, by, lost }
  }

  /** แถวงาน 1 งาน: ใหญ่ = บรรทัดเดียว · อื่นๆ = เวลา+คนลงงาน อยู่บนชื่องาน (สูงเต็มจอ = ตัวใหญ่ขึ้น + สถานที่) · kind = แบบย่อเมื่องานเยอะ · edge = ขีดสีอยู่ในไล่สีของพื้นแถว ไม่ใช้รูป (เบาลง 1 ชิ้น) */
  const jobRow = (parent, j, h, tap, kind, wrap, edge) => {
    const c = HUES[j.color]
    const gone = past(j)
    const b = box(parent, 0, h)
    const left = gone ? c.tint(0.16, 0.12) : c.tint(0.34, 0.3)
    if (calm) {
      // 5 ชิ้นต่อแถว — เว้นขอบด้วยช่องไฟในตัวหนังสือ
      const S = '\u00a0\u00a0'
      b.backgroundColor = left
      b.cornerRadius = 9
      if (tap) b.url = page(j.day)
      const all = [say(b, S + (j.start || 'ทั้งวัน') + S, F.bold(tall ? 14 : 13), c.deep), say(b, j.title || 'งาน', F.semi(tall ? 15 : 14), INK)]
      b.addSpacer()
      all.push(say(b, (j.by ? name(j.by, 12) : '') + S, F.plain(11), GRAY))
      if (gone) for (const t of all) t.textOpacity = 0.62
      return
    }
    const fadeOut = [left, two('#FFFFFF', '#FFFFFF', 0.3, 0.1)] // ซ้าย = สีของงาน แล้วจางเป็นแก้วไปทางขวา
    const strip = gone ? c.fade : c.dot
    const glass = edge ? slope([strip, strip, ...fadeOut], 1, 0, [0, 5 / wide, 5.5 / wide, 1]) : slope(fadeOut, 1, 0)
    if (kind && kind !== FULL) {
      skin(b, kind === PAIR ? 12 : 9)
      b.backgroundGradient = glass
      if (tap) b.url = page(j.day)
      b.spacing = 7
      const high = h - (kind === PAIR ? 12 : 8)
      const bar = edge ? null : picture(11, high, [[7, 0, 4, high, 2, c.hex, gone ? 0.38 : 1]])
      if (bar) b.addImage(bar).imageSize = new Size(11, high)
      const put = (where, s, font, color, scale) => {
        const t = say(where, s, font, color)
        if (scale) t.minimumScaleFactor = scale // ชื่อยาว: ย่อตัวลงนิดหน่อยก่อนจะถูกตัด
        if (gone) t.textOpacity = 0.62
        return t
      }
      const time = timeOf(j)
      let by = who(j)
      if (kind === PAIR) {
        const roomy = h - (wrap ? WRAP : 0) >= 42 // แถวสูงพอสำหรับตัวหนังสือขนาดปกติ
        const v = box(b, 0, 0, true)
        if (!bar) v.setPadding(0, 13, 0, 0)
        put(v, j.place ? `${time} · ${j.place}` : time, F.bold(roomy ? 13 : 12), c.deep, 0.92) // สถานที่ยาวเกิน: ไอโฟนตัดให้เอง
        const t = put(v, j.title || 'งาน', F.semi(roomy ? 16 : 15), INK, 0.8)
        if (wrap) t.lineLimit = 2
      } else {
        put(b, (bar ? '' : '\u00a0\u00a0\u00a0\u00a0') + time, F.bold(big ? 13 : 12), c.deep, big && 0.85)
        const small = big ? 14 : 13
        const size = tall && h >= 26 && !oneLine(j, 15, kind).lost ? 15 : small
        const one = oneLine(j, size, kind)
        by = one.by
        put(b, one.text, F.semi(size), INK, big ? 0.8 : 0.86)
      }
      b.addSpacer()
      if (by) put(b, `${by}\u00a0\u00a0`, F.plain(WHO), GRAY)
      return
    }
    if (big && !level) {
      // ระยะห่างใช้ spacing กับช่องไฟในตัวหนังสือแทนการเพิ่มชิ้น
      skin(b, tall ? 13 : 9)
      b.backgroundGradient = glass
      b.url = page(j.day)
      b.spacing = tall ? 8 : 7
      const high = h - (tall ? 14 : 10)
      const shrink = t => { t.minimumScaleFactor = 0.8; if (wrap) t.lineLimit = 2 } // ชื่อยาว: ย่อตัวลงนิดหน่อยก่อนจะถูกตัด
      const bar = edge ? null : picture(12, high, [[8, 0, 4, high, 2, c.hex, gone ? 0.38 : 1]]) // ขีดสีหน้าแถว + ช่องว่างซ้าย 8
      if (bar) b.addImage(bar).imageSize = new Size(12, high)
      else b.addSpacer(6)
      const put = (where, s, font, color) => { const t = say(where, s, font, color); if (gone) t.textOpacity = 0.62; return t }
      const time = j.start || 'ทั้งวัน'
      const by = j.by ? `${name(j.by, tall || wide > 330 || !j.end ? 12 : 8)}\u00a0\u00a0` : ''
      if (tall) {
        const v = box(b, 0, 0, true)
        const top = box(v, 0, 18)
        put(top, j.end ? `${time}–${j.end}` : time, F.bold(13), c.deep)
        const free = Math.floor((wide - 52 - (j.end ? 90 : 46) - chars(by) * 7.6) / 7.6) // ที่ว่างระหว่างเวลากับชื่อคน (ตัวอักษร)
        if (j.place && free >= 5) put(top, `\u00a0\u00a0${wide < 340 ? clip(j.place, free) : j.place}`, F.plain(12), GRAY) // จอแคบ: ตัดให้ก่อน ไม่ให้เบียดเวลา
        top.addSpacer()
        if (by) put(top, by, F.plain(12), GRAY)
        shrink(put(v, j.title || 'งาน', F.semi(16), INK))
      } else {
        put(box(b, j.end ? 88 : 42, h), j.end ? `${time}–${j.end}` : time, F.bold(13), c.deep)
        const place = j.place && !long({ ...j, title: `${j.title} · ${j.place}` }) ? ` · ${j.place}` : ''
        shrink(put(b, (j.title || 'งาน') + place, F.semi(14), INK))
        b.addSpacer()
        if (by) put(b, by, F.plain(11), GRAY)
      }
      return
    }
    if (level) { b.backgroundColor = left; b.cornerRadius = 11 }
    else {
      skin(b, tall ? 13 : big ? 9 : 11)
      b.backgroundGradient = glass
    }
    if (tap) b.url = page(j.day)
    b.addSpacer(tall ? 8 : 6)
    chip(b, 4, h - (tall ? 14 : 10), gone ? c.fade : c.dot)
    b.addSpacer(tall ? 9 : 7)
    const from = j.start || 'ทั้งวัน'
    const by = j.by ? name(j.by, big ? 12 : tap && heights[0] > 141 ? 9 : 7) : ''
    const dim = t => { if (gone) t.textOpacity = 0.62 }
    if (big && !tall) {
      const t = box(b, 42, h)
      dim(say(t, from, F.bold(13), c.deep))
      dim(say(b, j.title || 'งาน', F.semi(14), INK))
      b.addSpacer()
      if (by) dim(say(b, by, F.plain(11), GRAY))
    } else {
      const v = box(b, 0, 0, true)
      const top = box(v, 0, tall ? 18 : tap ? 16 : 15)
      dim(say(top, tap && j.end ? `${from}–${j.end}` : from, F.bold(tall ? 13 : tap ? 12 : 11), c.deep))
      if (tall && j.place) {
        top.addSpacer(7)
        dim(say(top, name(j.place, 11), F.plain(12), GRAY))
      }
      top.addSpacer()
      if (by) dim(say(top, by, F.plain(tall ? 12 : 11), GRAY))
      const bottom = box(v, 0, tall ? 23 : 19)
      dim(say(bottom, j.title || 'งาน', F.semi(tall ? 16 : 14), INK))
      bottom.addSpacer()
    }
    b.addSpacer(8)
  }

  /**
   * จัดงานลงที่ว่างสูง space: groups = [{ label, day, jobs }] ทีละวันจนเต็ม (หัววันต้องมีงานตามอย่างน้อย 1)
   * วันที่ลงไม่ครบ: มีหัววัน = บอกจำนวนที่หัววัน ('… มี 5 งาน') · ไม่มีหัววัน = บรรทัดท้าย "อีก n งาน"
   * คืน { rows, more, foot, height } — height ไม่รวมบรรทัดท้าย
   */
  const LABEL = tall ? 21 : 16
  const FOOT = 16
  const GAP = tall ? 5 : 3
  const plan = (groups, space, rowH, foot) => {
    const fit = limit => {
      const rows = []
      let used = 0
      for (const g of groups) {
        const head = g.label ? LABEL + (used ? GAP : 0) : 0
        const n = Math.min(g.jobs.length, Math.floor((limit - used - head + (used || head ? 0 : GAP)) / (rowH + GAP)))
        if (g.jobs.length > 0 && n < 1) break
        const cut = n < g.jobs.length
        if (g.label) { rows.push({ label: cut ? `${g.brief || g.label} มี ${g.jobs.length} งาน` : g.label, day: g.day }); used += head }
        for (const job of pick(g.jobs, n)) { used += rowH + (used ? GAP : 0); rows.push({ job }) }
        if (cut) return { rows, more: g.label ? 0 : g.jobs.length - n, height: used }
      }
      return { rows, more: 0, height: used }
    }
    const all = fit(space)
    return foot || all.more ? { ...fit(space - FOOT - GAP), foot: true } : { ...all, foot: false }
  }
  /**
   * แบบปกติ (บอสสั่ง 25/12/2569: งานของวันต้องเห็นครบทุกงาน ไม่ว่ามากหรือน้อย): กลุ่มแรกที่มีงาน = วันนี้ หรือวันถัดไปที่มีงานถ้าวันนี้ว่าง ต้องลงครบ
   * ลงไม่ครบในที่สูง space หรือเกิน budget ชิ้น = คืน null ให้ลองแบบที่ประหยัดกว่า (loose = แบบสุดท้ายแล้ว: ลงเท่าที่ได้ และบอกว่าโชว์กี่งานจากทั้งหมด)
   * วันต่อๆ ไป = ของแถมในที่ที่เหลือ: ลงไม่ครบด้วยแถวแบบเดียวกัน → ใช้แถวบรรทัดเดียว → ยังไม่ครบ = โชว์บางส่วน บอกจำนวนที่หัววัน (เฉพาะตอนงานวันนี้ไม่แน่น)
   * คืน { rows: [{ label, day } | { job, h, kind, wrap }], height, gap, next, mine, lost, left } ; mine = จำนวนงานของกลุ่มแรกที่ลงได้ · lost = งานของกลุ่มแรกที่รายละเอียดอ่านไม่ครบ · left = จำนวนชิ้นที่ยังเหลือ · next = วันที่ต่อจากกลุ่มแรก: 'whole' ครบ · 'part' บางส่วน · '' ไม่ได้ลง/ไม่มี
   */
  const lay = (groups, space, kind, budget, loose) => {
    const { gap } = kind
    const rows = []
    let used = 0
    let parts = 0
    let must = true
    let next = ''
    let mine = 0
    let lost = 0
    for (const g of groups) {
      const n = g.jobs.length
      const head = g.label ? LABEL + (used ? gap : 0) : 0
      const cost = g.label ? 3 : 0
      const fits = k => Math.max(0, Math.min(n, Math.floor((space - used - head + (used || head ? 0 : gap)) / (k.min + gap)), Math.floor((budget - parts - cost) / k.parts)))
      let k = kind
      if (fits(k) < n) {
        if (must && !loose) return null
        if (!must && fits(LINE) > fits(k)) k = LINE
      }
      const m = fits(k)
      if (n > 0 ? m < 1 || (m < n && !must && kind !== FULL) : space - used < head) break
      if (n > 0 && !must && !next) next = m < n ? 'part' : 'whole'
      if (g.label) {
        const tail = m < n ? (must && big ? ` โชว์ ${m} จาก ${n} งาน` : ` มี ${n} งาน`) : g.count && n > 0 ? ` มี ${n} งาน` : ''
        rows.push({ label: (tail && g.brief ? g.brief : g.label) + tail, day: g.day })
        used += head
        parts += cost
      }
      for (const job of pick(g.jobs, m)) { used += k.min + (used ? gap : 0); parts += k.parts; rows.push({ job, h: k.min, kind: k }) }
      // ชื่องานยาวของวันนั้น: ขึ้นบรรทัดที่ 2 ก่อนเอาที่ไปให้วันถัดไป
      if (must && big) {
        for (const r of rows.filter(x => x.job)) {
          if (k === LINE || k === THIN) lost += oneLine(r.job, 14, k).lost ? 1 : 0
          else if (long(r.job, k, 0.9)) { if (space - used >= WRAP) { r.wrap = true; used += WRAP } else if (long(r.job, k, 0.75)) lost++ }
        }
      }
      if (must) mine = m
      if (m < n) break
      if (n > 0) must = false
    }
    return { rows, height: used, gap, next, mine, lost, left: budget - parts }
  }
  /** แบ่งที่เหลือ spare ให้แถวงานสูงขึ้นเท่าๆ กัน ไม่เกินค่าสูงสุดของแบบนั้น + extra → คืนที่ที่ยังเหลือ */
  const stretch = (rows, spare, extra) => {
    const per = rows.length ? Math.floor(spare / rows.length) : 0
    for (const r of rows) {
      const add = Math.max(0, Math.min(per, r.kind.max + extra - r.h))
      r.h += add
      spare -= add
    }
    return spare
  }
  const drawRows = (where, p, tap) => {
    const parent = box(where, 0, 0, true)
    parent.spacing = p.gap
    const edge = p.rows.filter(r => r.job && r.kind !== FULL).length > p.left // ที่ไม่พอใส่รูปขีดสีครบทุกแถว = ใช้ขีดในพื้นแถวทั้งหมด
    for (const r of p.rows) {
      if (r.job) jobRow(parent, r.job, r.h + (r.wrap ? WRAP : 0), tap, r.kind, r.wrap, edge)
      else {
        const b = line(parent, LABEL, r.label, F.bold(tall ? 15 : 12), r.day === today ? BLUE : GRAY)
        if (tap && r.day) b.url = page(r.day)
      }
    }
  }
  /** กลาง/เล็ก: แถวปกติลงงานของวันไม่ครบ = เปลี่ยนเป็นแถวบรรทัดเดียว (ยังไม่ครบอีก = บอก "อีก n งาน" ที่ท้าย) — วาดแล้วคืน true */
  const drawDense = (parent, groups, space, rowH, tap, footText) => {
    const list = level ? null : groups.find(g => g.jobs.length > 0)
    if (!list || plan(groups, space, rowH, !!oldAt).rows.filter(r => list.jobs.includes(r.job)).length === list.jobs.length) return false
    const foot = space - FOOT - GAP
    const p = lay(groups, oldAt ? foot : space, LINE, 60) || lay(groups, list.label && !oldAt ? space : foot, LINE, 60, true) // มีหัววัน = จำนวนอยู่ที่หัววันแล้ว ไม่ต้องเว้นท้าย
    const jobRows = p.rows.filter(r => r.job)
    const more = list.label ? 0 : list.jobs.length - p.mine
    const footer = !!oldAt || more > 0
    const spare = stretch(jobRows, (footer ? foot : space) - p.height, 0)
    drawRows(parent, p, tap)
    if (spare > 0) parent.addSpacer(spare)
    if (footer) {
      parent.addSpacer(GAP)
      const b = box(parent, 0, FOOT)
      if (more) say(b, `อีก ${more} งาน`, F.bold(12), BLUE)
      b.addSpacer()
      if (footText) say(b, more && family === 'small' ? footText.replace('ข้อมูล', '') : footText, F.plain(11), GRAY) // จอเล็กมีสองข้อความ: 'เมื่อ 10:40'
    }
    return true
  }

  const nextGroups = nextDays.map(d => ({ label: dayLabel(d), day: d, jobs: openOf(d) }))
  // งานวันนี้เลิกหมดแล้วแต่ไม่ได้กดเสร็จ → ให้ที่กับวันถัดไป (ไม่งั้นทุกเย็นจะเห็นแต่งานที่ผ่านไปแล้ว)
  const over = openToday.length > 0 && openToday.every(past) && nextGroups.length > 0
  const showToday = over ? [] : openToday
  const noneText = over ? 'วันนี้หมดงานแล้ว' : noneToday
  const EMPTY = { label: big ? 'ยังไม่มีงานใน 30 วันข้างหน้า' : 'ยังไม่มีงานข้างหน้า', day: null, jobs: [] }

  const drawPlan = (where, p, rowH, tap, footText) => {
    let first = true
    const tight = calm || (big && !level)
    const parent = tight ? box(where, 0, 0, true) : where
    if (tight) parent.spacing = GAP // ช่องไฟเท่ากันทุกแถว ไม่ต้องเพิ่มชิ้น
    for (const r of p.rows) {
      if (!first && !tight) parent.addSpacer(GAP)
      first = false
      if (r.job) jobRow(parent, r.job, rowH, tap)
      else {
        const b = line(parent, LABEL, r.label, F.bold(tall ? 15 : 12), r.day === today ? BLUE : GRAY)
        if (tap && r.day) b.url = page(r.day)
      }
    }
    if (p.foot) {
      parent.addSpacer(GAP)
      const b = box(parent, 0, FOOT)
      if (p.more) say(b, `อีก ${p.more} งาน`, F.bold(12), BLUE)
      b.addSpacer()
      if (footText) say(b, footText, F.plain(11), GRAY)
    }
  }

  /** วาดงานลงพื้นที่สูง space พอดี: ที่เหลือแบ่งให้แถวงานสูงขึ้นนิดหน่อย แล้วค่อยเว้นท้าย */
  const fill = (parent, p, space, rowH, tap, footText) => {
    const spare = space - p.height - (p.foot ? FOOT + GAP : 0)
    const n = p.rows.filter(r => r.job).length
    const add = n ? Math.min(6, Math.floor(spare / n)) : 0
    drawPlan(parent, p, rowH + add, tap, footText)
    if (spare - n * add > 0) parent.addSpacer(spare - n * add)
  }

  // ----- ใหญ่: ปฏิทินทั้งเดือน + งานถัดไป (iPad แบบกว้างพิเศษ = วางซ้าย/ขวา · สูงเต็มจอ = ช่องวันและแถวงานใหญ่ขึ้น) -----
  if (big) {
    const wideBox = family === 'extraLarge' && !tall
    const HEAD = tall ? 34 : 28
    const SPACE = tall ? 10 : 8
    const ROW = tall ? (calm ? 34 : 47) : 24
    const month = today.slice(0, 7)
    const first = addDays(`${month}-01`, -weekday(`${month}-01`))
    const last = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate()
    const weeks = Math.ceil((weekday(`${month}-01`) + last) / 7)
    const NAMES = tall ? 20 : 15
    const CAL = NAMES + 12 // หัวตาราง + ขอบบนล่าง 12
    const MIN = tall ? 36 : 23
    const MAX = tall ? 62 : wideBox ? 48 : 38

    const groups = [
      showToday.length ? { label: dayLabel(today), day: today, jobs: showToday, count: !level } : { label: noneText, day: today, jobs: [] },
      ...(nextGroups.length || openToday.length ? nextGroups : [EMPTY]),
    ]
    const under = room - HEAD - SPACE // ที่ใต้หัวเดือน
    const whole = [0, weeks] // สัปดาห์ที่โชว์ [แรก, ท้าย)
    let view = whole
    let least = MIN // ช่องวันเตี้ยสุด
    let p = null
    if (level) p = plan(groups, wideBox ? room : under - CAL - weeks * MIN - SPACE, ROW, false)
    else {
      // งานเยอะ = บีบทีละขั้นจนงานของวันลงครบ: การ์ดปกติ → 2 บรรทัดชิดขึ้น → บรรทัดเดียว (ปฏิทินยังครบเดือน)
      // → ซ่อนสัปดาห์ที่ผ่านไปแล้วทีละแถว → สัปดาห์ท้ายๆ → ไม่มีปฏิทิน (จอ 440×956 ลงได้ 22 งาน)
      // น้ำหนัก: 24/12/2569 เครื่องจริงทั้งสองขึ้นปกติที่ 150–154 ชิ้น → ห้ามเกิน LIMIT (ชุดทดสอบนับจริง ; 158 = เดิม 156 + ปุ่ม ↻ 2 ชิ้น)
      const LIMIT = wideBox ? 182 : 158
      const thisWeek = Math.floor((msOf(today) - msOf(first)) / DAY / 7)
      const views = [whole]
      if (!wideBox) {
        for (let i = 1; i <= thisWeek; i++) views.push([i, weeks])
        for (let i = weeks - 1; i > thisWeek; i--) views.push([thisWeek, i])
        views.push([0, 0])
      }
      const attempt = (v, kind, loose) => {
        const n = v[1] - v[0]
        const cellMin = tall && kind !== FULL ? 28 : MIN
        const space = wideBox ? room : under - (n ? CAL + n * cellMin + SPACE : 0)
        const got = lay(groups, space, kind, LIMIT - (wideBox ? 17 : 12) - (oldAt ? 1 : 0) - (n ? 19 + 15 * n : 0), loose)
        return got && { v, cellMin, got }
      }
      const usual = attempt(whole, FULL)
      const snug = attempt(whole, tall ? PAIR : LINE)
      const flat = attempt(whole, LINE)
      const later = tall ? views.filter(v => v[0] > 0 && v[1] === weeks).map(v => attempt(v, PAIR)).filter(Boolean) : [] // ซ่อนเฉพาะสัปดาห์ที่ผ่านไปแล้ว
      let best = usual
      if (usual && !usual.got.lost) {
        // วันถัดไปลงได้แค่บางส่วน: บีบ 1 ขั้นถ้าทำให้เห็นครบทั้งสองวัน
        if (usual.got.next === 'part' && snug && !snug.got.lost && snug.got.next === 'whole') best = snug
      } else {
        // แบบแรกที่ไม่มีรายละเอียดหาย (ชื่องาน คน สถานที่) ; ไม่มีเลย = แบบที่หายน้อยงานที่สุด
        best = [snug, flat, ...later].find(x => x && !x.got.lost) || best || [snug, ...later, flat].filter(Boolean).sort((a, b) => a.got.lost - b.got.lost)[0]
      }
      for (const v of views) for (const kind of wideBox ? [LINE, THIN] : [LINE]) best = best || attempt(v, kind)
      if (!best) {
        const [a, b] = [LINE, THIN].map(kind => attempt(views[views.length - 1], kind, true))
        best = wideBox && b.got.mine > a.got.mine ? b : a
      }
      view = best.v
      least = best.cellMin
      p = best.got
    }
    const lines = view[1] - view[0] // จำนวนสัปดาห์ที่โชว์
    const listed = level ? [] : p.rows.filter(r => r.job)
    const none = tall && !p.rows.some(r => r.job) // ไม่มีงานเลย = แผ่นข้อความ สูงอย่างน้อย 104
    const calNow = lines ? CAL + lines * least + SPACE : 0
    let spare = level || none ? 0 : (wideBox ? room : under - calNow) - p.height
    // ที่เหลือ: แถวงานสูงขึ้นก่อน แล้วค่อยช่องวันสูงขึ้น
    spare = stretch(listed, spare, 0)
    const cell = level || none || wideBox
      ? Math.min(MAX, Math.max(MIN, Math.floor((under - CAL - (wideBox ? 0 : (none ? 104 : p.height) + SPACE)) / weeks)))
      : Math.min(MAX, least + (lines ? Math.floor(spare / lines) : 0))
    if (!level && !none && !wideBox) spare -= lines * (cell - least)

    const outer = wideBox ? box(w, 0, room) : w
    const left = wideBox ? box(outer, 0, 0, true) : w

    const head = box(left, 0, HEAD)
    // ปุ่ม ↻ = ดึงงานล่าสุดแล้ววาดใหม่ทันทีโดยไม่เปิดแอป (แอป Scriptable ก่อน 1.8 ไม่มีคำสั่งนี้ = ไม่โชว์ ; แบบสำรอง 1/2/5 ห้ามหนักขึ้น จึงไม่มี)
    // วิดเจ็ตหมุนระหว่างรอไม่ได้ → บอกเวลาอัปเดตไว้บนปุ่ม และหลังแตะเปลี่ยนเป็น ✓ สีเขียวพร้อมเวลาถึงวินาที (แตะซ้ำก็เห็นว่าเปลี่ยน)
    let can = false
    try { can = !level && typeof head.setAction === 'function' } catch (e) { /* ไม่มีปุ่ม */ }
    const action = b => { try { b.setAction('อัปเดตงานล่าสุด', { id: 'refresh' }) } catch (e) { /* แตะไม่ได้ แต่ยังวาดได้ */ } }
    const inTitle = can && !!oldAt // ต่อไม่ได้: ที่ข้างๆ เป็น "ข้อมูลเมื่อ …" → ↻ อยู่ท้ายชื่อเดือน
    const hit = inTitle ? box(head, 0, HEAD) : head
    if (inTitle) action(hit)
    const full = `${MONTHS[+month.slice(5, 7) - 1]} ${+month.slice(0, 4) + 543}`
    const slim = heights[4] < 300 // จอแคบสุด: ปุ่มไม่มีวินาที
    const brief = can ? oldAt || wide < 300 || (wide < 330 && chars(full) > 11) : oldAt && wide < 330 // ที่แคบ: ชื่อเดือนย่อ
    const titleText = say(hit, `${brief ? `${MONTHS2[+month.slice(5, 7) - 1]} ${full.slice(-4)}` : full}${inTitle ? ' ↻' : can ? '\u00a0\u00a0' : ''}`, F.bold(tall ? 21 : 17), INK)
    if (can) titleText.minimumScaleFactor = 0.68 // จอแคบ: ย่อตัวหนังสือ ไม่ตัดท้าย
    if (can && !oldAt) {
      const b = box(head, echo && !slim ? 92 : 74, HEAD)
      if (echo) skin(b, HEAD / 2, HUES[4].tint(0.3, 0.3), HUES[4].dot)
      else skin(b, HEAD / 2, PRESS, EDGE)
      action(b)
      say(b, echo ? `✓ ${clock(echo, slim ? 16 : 19)}` : `↻ ${clock(data.at)}`, F.bold(13), echo ? HUES[4].deep : BLUE)
    }
    head.addSpacer()
    if (oldAt) { say(head, oldText(false), F.plain(11), echo ? RED : GRAY); head.addSpacer(8) }
    addButton(head, 0, HEAD)
    left.addSpacer(SPACE)
    if (level && !calm) {
      const rest = room - HEAD - SPACE
      fill(left, plan(groups, rest, ROW, false), rest, ROW, true, '')
      return w
    }

    const shown = Array.from({ length: lines * 7 }, (_, i) => addDays(first, view[0] * 7 + i))
    const roomy = tall && cell >= 34 // ช่องวันสูงพอสำหรับเลขใหญ่ + จุดใหญ่
    const RADIUS = tall ? 12 : 9
    const numFont = F.bold(roomy ? (heights[1] > 311 ? 17 : 14) : cell >= 28 ? 14 : 12)
    if (lines) drawMonth()

    /** ปฏิทิน: วันละ 2 ชิ้น (กล่องกว้างเท่ากัน + เลข) แตะได้ทุกวัน — จุดสีเป็นรูปพื้นหลังของช่อง จึงไม่เพิ่มชิ้นส่วนแม้มีงานทุกวัน */
    function drawMonth() {
      const cw = Math.floor((heights[4] - 2 * EDGES - 18) / 7) // เผื่อช่องว่างสองข้าง (หดได้ไม่ต่ำกว่า 8)
      const top = NAMES + 8
      const panel = box(left, 0, CAL + lines * cell)
      skin(panel, 16)
      panel.addSpacer()
      const grid = box(panel, 7 * cw, calm ? CAL + lines * cell : top + lines * cell, true) // แบบปกติ: กล่องพอดีเนื้อหา แผ่นข้างนอกจัดกลางให้ (ไม่ต้องมีช่องว่างท้าย)
      const names = box(grid, 7 * cw, top)
      DAYS2.forEach((s, i) => say(box(names, cw, top), s, F.semi(tall ? 13 : 11), i === 0 ? RED : GRAY))
      for (let i = 0; i < lines; i++) {
        const row = box(grid, 7 * cw, cell)
        for (let k = 0; k < 7; k++) {
          const day = shown[i * 7 + k]
          const inMonth = day.slice(0, 7) === month
          const c = box(row, cw, cell)
          c.url = page(day)
          if (calm) tint(c, day, inMonth)
          else mark(c, day, inMonth, cw)
          const t = say(c, String(dateOf(day)), numFont, day === today ? BLUE : k === 0 ? RED : INK)
          if (!inMonth) t.textOpacity = 0.42
        }
      }
      if (calm) grid.addSpacer(CAL - top)
      panel.addSpacer()
    }

    /** แบบ 5: วันนี้มีขอบ · มีงาน = พื้นสีของงานแรกที่ยังไม่เสร็จ */
    function tint(c, day, inMonth) {
      if (day === today) skin(c, RADIUS, PRESS, EDGE)
      const list = byDay.get(day)
      if (!list) return
      const j = list.find(x => !x.done) || list[0]
      c.backgroundColor = j.done || !inMonth ? HUES[j.color].tint(0.14, 0.12) : HUES[j.color].tint(0.34, 0.3)
      c.cornerRadius = RADIUS
    }

    /** แบบปกติ: วันนี้มีแผ่นสีบาง+ขอบ · มีงาน = จุดสีใต้เลข (สูงสุด 3 ; เสร็จแล้ว/นอกเดือน = จาง) */
    function mark(c, day, inMonth, cw) {
      if (day === today) { c.cornerRadius = RADIUS; c.borderColor = EDGE; c.borderWidth = 1 }
      const dots = (byDay.get(day) || []).slice(0, 3).map(j => ({ hex: HUES[j.color].hex, alpha: j.done || !inMonth ? 0.38 : 1 }))
      const size = roomy ? 6 : cell >= 28 ? 5 : 4
      const y = Math.floor(cell / 2 + (roomy ? 10 : cell >= 28 ? 7.5 : 6.5))
      const x = (cw - dots.length * (size + 2) + 2) / 2
      // คู่มือไม่บอกว่าสีพื้นกับรูปพื้นหลังใช้พร้อมกันได้ไหม → แผ่นสีของวันนี้วาดลงในรูปเลย
      const under = day === today ? [[0, 0, cw, cell, RADIUS, '#2F86D6', 0.16]] : []
      const image = dots.length ? picture(cw, cell, [...under, ...dots.map((o, i) => [x + i * (size + 2), y, size, size, size / 2, o.hex, o.alpha])]) : null
      if (image) c.backgroundImage = image
      else if (day === today) c.backgroundColor = PRESS
    }

    const used = HEAD + SPACE + CAL + lines * cell
    if (wideBox) {
      if (room > used) left.addSpacer(room - used)
      outer.addSpacer(14)
      const right = box(outer, 0, 0, true)
      drawRows(right, p, true)
      if (spare > 0) right.addSpacer(spare)
      return w
    }
    if (lines) w.addSpacer(SPACE)
    const space = room - used - SPACE
    if (none) {
      // ไม่มีงานเลย: แผ่นเดียวเต็มที่ที่เหลือ แตะตรงไหนก็เพิ่มงานได้
      const panel = box(w, 0, space, true)
      skin(panel, 16)
      panel.url = page(today, true)
      const free = space - 26 - 22 - 8 - 22
      panel.addSpacer(Math.floor(free / 2))
      for (const [s, h, font, color, gap] of [[noneText, 26, F.bold(18), INK, 0], [EMPTY.label, 22, F.plain(14), GRAY, 8], ['แตะเพื่อเพิ่มงาน', 22, F.bold(14), BLUE, 0]]) {
        const b = box(panel, 0, h)
        b.addSpacer()
        say(b, s, font, color)
        b.addSpacer()
        if (gap) panel.addSpacer(gap)
      }
      panel.addSpacer(free - Math.floor(free / 2))
    } else if (!level) {
      if (tall) spare = stretch(listed, spare, 6)
      drawRows(w, p, true)
      if (spare > 0) w.addSpacer(spare)
    } else if (tall) fill(w, p, space, ROW, true, '')
    else {
      drawPlan(w, p, ROW, true, '')
      if (space > p.height) w.addSpacer(space - p.height)
    }
    return w
  }

  // ----- กลาง: ซ้าย = วันนี้ + ปุ่มเพิ่มงาน · ขวา = งานวันนี้ แล้วต่อด้วยวันถัดไป -----
  if (family === 'medium') {
    const outer = box(w, 0, room)
    const left = box(outer, 98, room, true)
    skin(left, 18)
    const free = room - 18 - 44 - 17 - 28 - 8 // วัน 18 · เลขวันที่ 44 · เดือน 17 · ปุ่ม 28 · ขอบล่าง 8
    const side = Math.max(0, Math.floor(free / 2))
    left.addSpacer(side)
    for (const [s, font, color, h] of [
      [`วัน${DAYS[weekday(today)]}`, F.bold(13), weekday(today) === 0 ? RED : BLUE, 18],
      [String(dateOf(today)), F.bold(36), INK, 44],
      [`${MONTHS2[+today.slice(5, 7) - 1]} ${+today.slice(0, 4) + 543}`, F.semi(12), GRAY, 17],
    ]) {
      const b = box(left, 98, h)
      b.addSpacer()
      say(b, s, font, color)
      b.addSpacer()
    }
    left.addSpacer(Math.max(0, free - side))
    const foot = box(left, 98, 28)
    foot.addSpacer(8)
    addButton(foot, 82, 28)
    foot.addSpacer(8)
    left.addSpacer(8)

    outer.addSpacer(10)
    const right = box(outer, 0, room, true)
    const groups = showToday.length ? [{ label: '', day: today, jobs: showToday }, ...nextGroups]
      : [{ label: noneText, day: today, jobs: [] }, ...(nextGroups.length ? nextGroups : [EMPTY])]
    if (!drawDense(right, groups, room, 36, true, oldText(true))) fill(right, plan(groups, room, 36, !!oldAt), room, 36, true, oldText(true))
    return w
  }

  // ----- เล็ก: วันนี้ + 2 งาน (แตะตรงไหนก็เปิดวันนี้) -----
  const HEAD = 34
  const head = box(w, 0, HEAD)
  say(head, String(dateOf(today)), F.bold(28), INK)
  head.addSpacer(7)
  const side = box(head, 0, 0, true)
  line(side, 18, `วัน${DAYS[weekday(today)].replace('บดี', '')}`, /* จอเล็ก: 'วันพฤหัส' */ F.bold(13), weekday(today) === 0 ? RED : BLUE)
  line(side, 15, `${MONTHS2[+today.slice(5, 7) - 1]} ${+today.slice(0, 4) + 543}`, F.plain(11), GRAY)
  const soon = nextGroups.slice(0, 1).map(g => ({ ...g, brief: g.day === addDays(today, 1) ? 'พรุ่งนี้' : short(g.day) })) // จอแคบ: 'พรุ่งนี้ มี 3 งาน' / '28 ธ.ค. มี 3 งาน'
  const groups = showToday.length ? [{ label: '', day: today, jobs: showToday }, ...(showToday.length === 1 ? soon : [])]
    : [{ label: noneText, day: today, jobs: [] }, ...(soon.length ? soon : [EMPTY])]
  const space = room - HEAD - 6
  w.addSpacer(6)
  if (!drawDense(w, groups, space, 34, false, oldText(false))) fill(w, plan(groups, space, 34, !!oldAt), space, 34, false, oldText(false))
  return w
})
