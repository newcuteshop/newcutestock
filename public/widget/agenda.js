// ===== widget "ตารางงาน" บนไอโฟน (แอป Scriptable) — โค้ดวาดหน้าตาและดึงงาน (24/12/2569) =====
// - ในไอโฟนมีแค่ตัวโหลดสั้นๆ (lib/agendaWidgetCode.ts) มันมาดึงไฟล์นี้ไปรันเอง → แก้ไฟล์นี้แล้ว deploy ทุกเครื่องได้ของใหม่ ไม่ต้องวางโค้ดซ้ำ
// - ทั้งไฟล์ต้องเป็นฟังก์ชันเดียว async (KEY, BASE) => widget : ห้าม import · โยน error = ตัวโหลดใช้ชุดเก่าที่เคยใช้ได้แทน
// - ไฟล์นี้ใครก็เปิดอ่านได้: ห้ามใส่กุญแจหรือข้อมูลจริง
// - หน้าตาปกติ (28/12/2569 ตามรูปที่บอสส่งมา) = ผิวสีเดียวนูน/บุ๋มนุ่มๆ สว่างเสมอทั้งสองเครื่อง: เงาทั้งหมดอยู่ในรูปพื้นหลังรูปเดียว (ดู paint) จึงไม่เพิ่มชิ้นส่วน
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
      id: /^[0-9a-f-]{36}$/i.test(v.id) ? v.id : null, day: v.day, start: time(v.start), end: time(v.start) && time(v.end), title: clean(v.title), place: clean(v.place),
      color: v.color >= 0 && v.color <= 5 ? Math.floor(v.color) : 0, done: v.done === true, by: clean(v.by) || null,
    }
  }
  const parse = s => { try { return JSON.parse(s) } catch (e) { return null } }

  // ok = ล่าสุด · old = งานชุดที่จำไว้ (ต่อเซิร์ฟเวอร์ไม่ได้) · off = โค้ดถูกยกเลิก · denied = บัญชีไม่มีสิทธิ์แล้ว · down = ต่อไม่ได้และไม่มีชุดที่จำไว้
  let state = 'down'
  let data = null
  let live = null // คำตอบของเซิร์ฟเวอร์ในรอบนี้
  // แตะบน widget (Scriptable 1.8) = รันโค้ดนี้ 1 รอบ แล้วไอโฟนวาดใหม่อีก 1 รอบทันที — มีคนรอดูอยู่ทุกครั้ง รอบแตะจึงทำเท่าที่จำเป็นแล้วจบ (บอสสั่ง 28/12/2569: ต้องไวที่สุด)
  // - ภาพของรอบแตะไม่มีใครเห็น → ไม่วาด ; รอบวาดที่ตามมาใช้ชุดที่จำไว้ ไม่ใช้เน็ต
  // - ↻: ดึงงานล่าสุด (ปุ่มที่ไม่รู้จัก เช่น สัปดาห์/เดือน ที่ยังค้างบนภาพเก่า = เหมือน ↻ ; บอสให้คงแบบเดือนตลอด 28/12/2569)
  // - วงกลมท้ายแถว 'done:<id>' / 'undo:<id>': จำติ๊กในเครื่องก่อน แล้วรอเซิร์ฟเวอร์ไม่เกิน WAIT ; ช้ากว่านั้นหรือไม่มีเน็ต = ค้างใน wait รอบถัดไปส่งให้เอง (ปุ่มบอก "รอส่ง" วงกลมเป็นสีส้ม)
  const WAIT = 800
  const HOLD = 600000 // เพิ่งติ๊กเสร็จ: ยังโชว์ต่ออีก 10 นาที ให้เห็นผลและแตะซ้ำเพื่อเอาออกได้
  const LATE = 12 * 3600000 // ส่งไม่ได้นานกว่านี้ = เลิกส่ง
  const act = args.widgetAction ? String(args.widgetAction.id) : ''
  const mark = /^(done|undo):([0-9a-f-]{36})$/i.exec(act)
  const recent = (o, age) => Object.fromEntries(Object.entries(o || {}).filter(([, k]) => k && Math.abs(now - k.at) < age))
  /** ชุดที่จำไว้ { at, from, to, jobs, ticks, wait, tap?, fail?, note? } (อ่านไม่ได้ / ไม่ครอบคลุมวันนี้ = ไม่มี) ; ticks = ที่เพิ่งติ๊ก { id: { at, done } } · wait = ที่ยังไม่รู้ว่าถึงเซิร์ฟเวอร์ { …, day, again? = คำสั่งตรงข้ามก่อนหน้าอาจไปถึงทีหลัง, lost? = รู้แน่ว่าส่งไม่ถึง } */
  const recall = () => {
    try {
      const c = fm.fileExists(file) ? parse(fm.readString(file)) : null
      return c && c.at > 0 && Array.isArray(c.jobs) && c.from <= today && today <= c.to ? { ...c, ticks: recent(c.ticks, HOLD), wait: recent(c.wait, LATE) } : null
    } catch (e) { return null }
  }
  /** อ่าน-แก้-เขียนรวดเดียว ไม่มีการรอเน็ตคั่น: ติ๊ก 2 งานติดๆ กัน (2 รอบวิ่งพร้อมกัน) จึงไม่ทับกัน */
  const amend = change => {
    const c = recall()
    if (c) try { change(c); fm.writeString(file, JSON.stringify(c)) } catch (e) { return null }
    return c
  }
  const forget = () => { try { if (fm.fileExists(file)) fm.remove(file) } catch (e) { /* ลบไม่ได้ */ } } // ถูกยกเลิก: ไม่เก็บงานไว้ในเครื่องอีก
  /** ถามเซิร์ฟเวอร์: ได้คำตอบ = { ok: true, … } ; ไม่ได้ = { cut: 'off' | 'denied' | '' } — เชื่อเฉพาะคำตอบของระบบเรา (หน้า error ของโฮสต์ = ต่อไม่ได้ ไม่ใช่ถูกยกเลิก) */
  const ask = async (tick, secs) => {
    try {
      const r = new Request(`${BASE}/api/day/widget`)
      r.headers = Object.assign(tick ? { 'Content-Type': 'application/json' } : {}, { Authorization: `Bearer ${KEY}` })
      r.timeoutInterval = secs
      if (tick) { r.method = 'POST'; r.body = JSON.stringify(tick) }
      const j = parse(await r.loadString())
      const status = r.response.statusCode
      if (j && status === 200 && j.ok === true && (tick || Array.isArray(j.jobs))) return j
      return { cut: j && j.ok === false ? { 401: 'off', 403: 'denied' }[status] || '' : '' }
    } catch (e) { return { cut: '' } } // ไม่มีเน็ต / เซิร์ฟเวอร์ล่ม
  }
  const refusal = (why, done) => (done ? `ติ๊กไม่ได้ ${why}` : why.includes('b.oncloud') ? 'เอาติ๊กออกไม่ได้ ถ่ายเสร็จแล้วใน b.oncloud' : `เอาติ๊กออกไม่ได้ ${why}`)
  /** รายการจากเซิร์ฟเวอร์ → ชุดที่จำไว้ ; ติ๊กที่ยังส่งไม่ถึง หรือสำเร็จหลังรอบนี้เริ่ม (คำตอบนี้อาจออกมาก่อน) ห้ามเปลี่ยนกลับ */
  const adopt = (c, j, jobs) => {
    for (const x of jobs) {
      const k = c.wait[x.id] || c.ticks[x.id]
      if (k && (k === c.wait[x.id] || k.at >= now)) x.done = k.done
    }
    return { at: now, from: String(j.from), to: String(j.to), jobs, ticks: c.ticks, wait: c.wait }
  }
  let note = '' // เซิร์ฟเวอร์ไม่รับติ๊ก = ข้อความบอกเหตุ

  /** ส่งติ๊ก 1 งาน */
  const tickJob = async (id, want) => {
    let had = null
    const kept = amend(c => {
      const job = c.jobs.find(j => j.id === id)
      if (!job) return
      const prev = c.wait[id]
      const was = { done: job.done, tick: c.ticks[id], again: !!prev && (prev.again === true || prev.done !== want) }
      job.done = want
      c.ticks[id] = { at: now, done: want }
      c.wait[id] = { at: now, done: want, day: job.day, again: was.again }
      c.tap = now
      delete c.fail
      delete c.note
      had = was
    })
    if (!kept) had = null // เครื่องเต็ม จำไว้ไม่ได้: ต้องรอคำตอบจริง
    const sent = ask({ id, done: want }, 10)
    const j = await (had ? Promise.race([sent, new Promise(ok => { try { Timer.schedule(WAIT, false, () => ok(null)) } catch (e) { /* จับเวลาไม่ได้ = รอคำตอบ */ } })]) : sent)
    if (!j) return // ยังไม่ตอบ: ค้างใน wait
    if (j.cut) return forget()
    amend(c => {
      const mine = !!had && !!c.wait[id] && c.wait[id].at === now // แตะงานเดิมซ้ำระหว่างรอ = รอบหลังเป็นคนตัดสิน
      const why = j.ok ? clean(j.note) : ''
      if (had || why) c.tap = Date.now()
      if (why) {
        c.note = refusal(why, want)
        if (mine) {
          delete c.wait[id]
          if (had.tick) c.ticks[id] = had.tick
          else delete c.ticks[id]
          for (const x of c.jobs) if (x.id === id) x.done = had.done
        }
        if (Array.isArray(j.jobs)) Object.assign(c, adopt(c, j, j.jobs.map(jobOf).filter(Boolean)))
      } else if (j.ok && mine) {
        c.ticks[id] = { at: Date.now(), done: want }
        if (!had.again) delete c.wait[id] // คำสั่งก่อนหน้าของงานนี้ยังค้างอยู่ อาจไปถึงทีหลัง: ให้รอบถัดไปตรวจอีกครั้ง
      } else if (!j.ok && mine) c.wait[id].lost = true
    })
  }

  /** ดึงงานล่าสุด + ส่งติ๊กที่ค้าง (ติ๊กที่ไม่รู้ผลอาจบันทึกไปแล้ว แล้วมีคนแก้ต่อ: คนที่แก้ทีหลังชนะเสมอ ห้ามส่งไปทับ) */
  const sync = async secs => {
    live = await ask(null, secs)
    if (live.cut) { state = live.cut; return forget() }
    const jobs = (live.jobs || []).map(jobOf).filter(Boolean)
    const c1 = live.ok && recall()
    const over = {} // ติ๊กที่จบแล้ว: เซิร์ฟเวอร์มีแล้ว / เพิ่งรับ / ไม่รับ / มีคนแก้ทีหลัง
    const ages = Object.fromEntries((live.jobs || []).filter(v => v && v.age >= 0).map(v => [v.id, v.age]))
    const got = Date.now()
    if (c1) await Promise.all(jobs.filter(x => c1.wait[x.id]).map(async x => {
      const k = c1.wait[x.id]
      const past = got - k.at
      if (x.done === k.done) { if (k.again && past < 15000) return } // คำสั่งตรงข้ามอาจยังเดินทางอยู่ (รอได้ถึง 10 วิ): ดูอีกทีรอบหน้า
      else if (x.day === k.day && (x.id in ages ? ages[x.id] > past - (k.again ? 15000 : 5000) : k.lost || past < 900000)) {
        const r = await ask({ id: x.id, done: k.done }, secs)
        if (!r.ok) return
        const why = clean(r.note)
        if (why) note = refusal(why, k.done)
        else x.done = k.done
      }
      over[x.id] = k.at
    }))
    const c = recall() || { ticks: {}, wait: {} }
    if (live.ok) {
      for (const id of Object.keys(c.wait)) if (over[id] === c.wait[id].at || !jobs.some(x => x.id === id)) delete c.wait[id]
      data = adopt(c, live, jobs)
      state = 'ok'
    } else if (c.jobs) {
      data = c
      state = 'old'
    } else return
    if (act || live.ok) try {
      fm.writeString(file, JSON.stringify(act ? { ...data, tap: Date.now(), fail: state === 'old', note } : data)) // tap = รอบวาดบอกผลทันที ไม่ต้องรอเน็ตอีกรอบ
    } catch (e) { /* เขียนไฟล์ในเครื่องไม่ได้ = แค่ไม่มีชุดสำรอง */ }
  }

  let echo = 0 // รอบวาดภายใน 15 วิหลังแตะ = เวลาที่ได้ผล (โชว์ให้รู้ว่ากดติดแล้ว ; ไอโฟนอาจวาดซ้ำ 2 รอบ จึงดูจากเวลา ไม่ใช่ใช้ครั้งเดียว)
  const c0 = act || config.runsInApp ? null : recall()
  const just = !!c0 && Math.abs(now - c0.tap) < 15000
  if (mark) await tickJob(mark[2], mark[1] === 'done')
  else if (just) {
    data = c0
    state = c0.fail ? 'old' : 'ok'
    note = c0.note || ''
    echo = note ? 0 : c0.tap // ติ๊กไม่ได้: ไม่ขึ้น ✓
  } else await sync(act ? 6 : 10)
  // โค้ดที่กำลังรันมาจากชุดที่จำไว้ (เคยวาดสำเร็จแล้ว) หรือเพิ่งโหลดมา : ชุดที่เพิ่งโหลดมาในรอบแตะต้องวาดเต็มก่อน 1 ครั้ง เพราะตัวโหลดจะจำมันแทนชุดเดิมทันทีที่จบโดยไม่พัง
  // (ถ้าไม่วาด แล้วชุดใหม่พังตอนวาด จะไม่เหลือชุดดีให้ถอยกลับ) — ต้องดูก่อนเขียนเวลาใหม่ข้างล่าง
  let mine = null
  try { mine = parse(fm.readString(fm.joinPath(fm.libraryDirectory(), `newcute-agenda-code-${config.widgetFamily}.json`))) } catch (e) { /* ยังไม่มีไฟล์ = เพิ่งโหลดมา */ }
  const proven = !!mine && Math.abs(now - mine.at) < 3590000
  if (act && !proven && !data) { data = recall(); if (data) state = 'ok' }
  const ticks = data ? data.ticks : {}
  const wait = data ? data.wait : {}
  const lag = Object.keys(wait).length > 0 // มีติ๊กที่ยังส่งไม่ถึง

  // โค้ดชุดนี้ยังเป็นชุดล่าสุดไหม (เซิร์ฟเวอร์ส่งลายเซ็นของไฟล์นี้มากับรายการงาน): ใช่ = ให้ตัวโหลดใช้ต่อได้ ~2 ชม. การแตะจึงไม่ต้องรอโหลดโค้ด · ไม่ใช่ = รอบถัดไปมาเอาเลย
  // (ตัวโหลดใช้ชุดที่จำไว้เมื่อ |ตอนนี้ − at| < 1 ชม. จึงตั้ง at ล่วงหน้าได้ ; เขียนเฉพาะไฟล์ของขนาดตัวเอง หน่วยความจำของ widget มีจำกัด)
  // กดรันในแอป = ทุกขนาดมาเอาใหม่ : คู่มือไม่รับรองว่าแอปกับ widget ใช้โฟลเดอร์เดียวกัน — 24/12/2569 เครื่องหนึ่งค้างโค้ดเก่าเป็นชั่วโมงแม้กดรันในแอปแล้ว
  const sign = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return `${(h >>> 0).toString(36)}-${s.length}` }
  // tried = ชุดใหม่ที่เคยสั่งให้โหลดแล้วแต่ยังเป็นชุดเดิมอยู่ (ชุดใหม่พังในเครื่องนี้) : เว้น ~15 นาทีค่อยลองอีก ไม่โหลดทุกครั้งที่แตะ — รอบที่ไม่ได้ถามเซิร์ฟเวอร์ก็เว้น (ถ้าชุดใหม่ใช้ได้ ตัวโหลดเขียนทับให้เองตอนจบ)
  try {
    const keep = (name, old, at, tried) => fm.writeString(fm.joinPath(fm.libraryDirectory(), name), JSON.stringify({ at, tried, code: old.code }))
    if (config.runsInApp) {
      for (const name of fm.listContents(fm.libraryDirectory())) {
        const old = name.startsWith('newcute-agenda-code-') ? parse(fm.readString(fm.joinPath(fm.libraryDirectory(), name))) : null
        if (old && old.code) keep(name, old, 0)
      }
    } else if (mine && mine.code && ((live && live.ok) || !proven)) {
      const newest = live && live.ok ? live.code : mine.tried
      const same = !!newest && sign(mine.code) === newest
      keep(`newcute-agenda-code-${config.widgetFamily}.json`, mine, same ? now + 3000000 : live && live.ok && newest && newest !== mine.tried ? now - 3600000 : now - 2760000, newest)
    }
  } catch (e) { /* แค่ต้องรอครบชั่วโมงของตัวโหลด */ }

  if (act && proven) {
    // รอบแตะจบตรงนี้ ; ถ้าไอโฟนเอาภาพนี้ขึ้นจอ (ไม่ควรเกิด) ยังเห็นงานวันนี้เป็นตัวหนังสือ
    const c = recall()
    const plain = new ListWidget()
    plain.refreshAfterDate = new Date(now)
    for (const s of ['ตารางงาน', ...(c ? c.jobs.filter(j => j.day === today && !j.done).slice(0, 5).map(j => `${j.start || 'ทั้งวัน'} ${j.title}`) : [])]) plain.addText(s).lineLimit = 1
    return plain
  }

  const jobs = data ? data.jobs : []
  const byDay = new Map()
  for (const j of jobs) byDay.set(j.day, (byDay.get(j.day) || []).concat(j))
  const openOf = day => (byDay.get(day) || []).filter(j => !j.done)
  const held = j => j.done && (!!wait[j.id] || !!ticks[j.id])
  /** เลิกไปแล้ว (ไม่มีเวลาเลิก = นับ 1 ชม. ; งาน b.oncloud เวลาเริ่มคือเวลาทีมถึง = นับ 8 ชม.) — งานของวันนี้เท่านั้น ; ข้ามเที่ยงคืน = ยังไม่เลิก */
  const past = j => {
    if (j.day !== today || !j.start) return false
    const a = minutes(j.start)
    const b = j.end ? minutes(j.end) : a + (j.by === 'b.oncloud' ? 480 : 60)
    return b > a && b <= nowMin
  }
  /** เลือก n งานที่ควรเห็น: ที่ยังไม่เลิกก่อน แล้วค่อยที่เพิ่งเลิก — เรียงตามเวลาเหมือนเดิม */
  const pick = (list, n) => {
    const best = list.filter(j => !past(j)).concat(list.filter(past).reverse()).slice(0, n) // ที่เพิ่งติ๊กไม่เสียที่: แถวต้องไม่เลื่อนใต้นิ้ว
    return list.filter(j => best.includes(j))
  }
  const openToday = openOf(today)
  /** งานในรายการ: ยังไม่เสร็จ + ที่เพิ่งติ๊กบน widget นี้ (หน้าจอล็อก/เล็ก/แบบสำรอง ไม่มีปุ่มติ๊ก = เฉพาะที่ยังไม่เสร็จ) */
  const listOf = day => (soft && !lock && family !== 'small' ? (byDay.get(day) || []).filter(j => !j.done || held(j)) : openOf(day))
  const noneToday = (byDay.get(today) || []).length > 0 ? 'วันนี้เสร็จครบแล้ว' : 'วันนี้ไม่มีงาน'
  const oldAt = data && state === 'old' ? data.at : null
  const oldText = withTime => {
    if (!oldAt) return ''
    if (echo && !lock) return heights[4] < 310 ? 'ดึงไม่ได้' : `ดึงไม่ได้ ${clock(echo, 19)}` // เพิ่งแตะ ↻ แต่ต่อไม่ได้
    const day = keyOf(oldAt + TH)
    return `ข้อมูลเมื่อ ${day === today ? clock(oldAt) : withTime ? `${short(day)} ${clock(oldAt)}` : short(day)}`
  }

  const family = String(config.widgetFamily || 'medium')
  const lock = family.startsWith('accessory')
  // ช่อง Parameter ในหน้าแก้ไขวิดเจ็ต: ว่าง = หน้าตาปกติ เหมือนกันทุกเครื่อง · 1 = รายการล้วนไม่มีปฏิทิน · 2 = ตัวหนังสือล้วน · 5 = ปฏิทินพื้นสีแทนจุด แถวงานบรรทัดเดียว
  // 1/2/5 มีไว้เป็นทางสำรองของเครื่องที่ช่องขึ้นเป็นสีขาวเปล่า (หนักเกินหน่วยความจำของ widget): 24/12/2569 iPhone เครื่องหนึ่ง ~330 ชิ้น = ขาว · แบบ 1 ~135 ชิ้น กับแบบ 5 ~138 ชิ้น = ขึ้น
  // → แบบ 1/2/5 พิสูจน์แล้วบนเครื่องนั้น ห้ามทำให้หนักขึ้น ; แบบปกติ (บอสสั่งให้สองเครื่องเหมือนกันทุกอย่าง) ต้องไม่หนักกว่าแบบ 5 เกินราว 1 ใน 5 ; 3/4 เคยใช้ทดสอบ = แบบปกติ
  const digit = String(args.widgetParameter || '').trim().replace(/[๑-๕]/, c => c.charCodeAt(0) - 0x0e50)
  const level = ['1', '2', '5'].includes(digit) ? +digit : 0

  const soft = !level // หน้าตาปกติ
  const nextDays = [...byDay.keys()].filter(d => d > today && listOf(d).length > 0).sort()

  // ---------- สี + ตัวช่วยวาด (แบบปกติ = สีเดียวตลอดวัน เพราะรูปพื้นหลังสลับสว่าง/มืดเองไม่ได้ ; แบบสำรอง = สว่าง/มืดตามไอโฟน) ----------
  const two = (light, dark, a = 1, b = a) => Color.dynamic(new Color(light, a), new Color(dark, b))
  const [INK, GRAY, BLUE, RED] = soft ? ['#2F343D', '#565D6B', '#A33F0C', '#A93226'].map(h => new Color(h)) // แบบปกติ: BLUE = สีเน้น (ส้ม)
    : [two('#1C2230', '#F1F8FF'), two('#3F4C63', '#D0DEEC'), two('#084A8E', '#BCE4FF'), two('#B3372A', '#FFB3A6')]
  const GREEN = new Color('#1C6B36')
  const HOT = new Color('#BC480D') // ส้มสดกว่า BLUE: เฉพาะตัวใหญ่ (เลขวันนี้ เครื่องหมาย +)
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

  const F = soft ? { plain: n => Font.mediumSystemFont(n), semi: n => Font.semiboldSystemFont(n), bold: n => Font.boldSystemFont(n), thin: n => Font.lightSystemFont(n), mono: n => Font.mediumMonospacedSystemFont(n) }
    : { plain: n => Font.mediumRoundedSystemFont(n), semi: n => Font.semiboldRoundedSystemFont(n), bold: n => Font.boldRoundedSystemFont(n) }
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
  /** ข้อความหลายชิ้นในรูปพื้นใสรูปเดียว: [ข้อความ, ฟอนต์, สี, x, y ขอบบนของบรรทัด, กว้าง, 'Left'|'Center'|'Right'] ; วาดไม่ได้ = null */
  const letters = (w, h, list) => {
    try {
      const d = new DrawContext()
      d.size = new Size(w, h)
      d.opaque = false
      d.respectScreenScale = true
      for (const [s, font, color, x, y, wide, side] of list) {
        d.setFont(font)
        d.setTextColor(color)
        d[`setTextAligned${side}`]()
        d.drawTextInRect(s, new Rect(x, y, wide, h + 30))
      }
      return d.getImage()
    } catch (e) { return null }
  }

  // ---------- ผิวนูน/บุ๋ม: จดตำแหน่งไว้ตอนวางกล่อง แล้ววาดเงาทั้งหมดลงรูปพื้นหลังรูปเดียวตอนจบ (ดู finish) ----------
  // ไอคอนแบบ "ใส"/"ย้อมสี" ไอโฟนเอารูปพื้นหลังออก: เหลือตัวหนังสือกับจุดบนกระจก จึงห้ามมีข้อมูลที่อยู่ในรูปพื้นหลังอย่างเดียว
  const dents = []
  const sink = (s, x, y, w, h, r, bar) => dents.push({ s, x, y, w, h, r, bar }) // bar = ขีดสีหน้าแถว { x, h, hex, alpha }
  const rise = (s, x, y, w, h, r, bar, gap) => dents.push({ s, x, y, w, h, r, bar, gap, up: true }) // gap = แผ่นที่เรียงติดกัน (แถวงาน) ห่างกันเท่านี้
  /** รูปพื้นหลังทั้งใบ W × H — คำสั่งวาดของ Scriptable ไม่มีเงาฟุ้ง จึงซ้อนแผ่นบางๆ ทีละชั้น */
  const paint = (W, H) => {
    // ความละเอียด: รูปใหญ่เกินเพดานของไอโฟน = widget ไม่ขึ้นเลย (เพดานต่ำสุดที่มีคนรายงาน ~718,000 จุดภาพ) ; เงานุ่มไม่ต้องคมเท่าตัวหนังสือ
    const S = Math.min(3, Math.sqrt(700000 / (W * H)))
    const d = new DrawContext()
    d.size = new Size(Math.floor(W * S), Math.floor(H * S))
    d.opaque = true
    d.respectScreenScale = false
    const at = (x, y) => new Point(x * S, y * S)
    const fill = (p, hex, alpha) => { d.addPath(p); d.setFillColor(new Color(hex, alpha)); d.fillPath() }
    const plate = (x, y, w, h, r, hex, alpha) => {
      const p = new Path()
      const c = Math.max(0, Math.min(r, w / 2, h / 2) - 0.02) * S // รัศมีเกินครึ่งของแผ่น = แอปพังทันที
      p.addRoundedRect(new Rect(x * S, y * S, w * S, h * S), c, c)
      fill(p, hex, alpha)
    }
    /** เส้นรอบแผ่นมุมมน — back = เดินย้อนทาง ใช้เจาะรูในแผ่นที่ใหญ่กว่า */
    const ring = (p, x, y, w, h, r, back) => {
      const [X, Y, c] = [x + w, y + h, r * 0.4477]
      p.move(at(x + r, y))
      for (const q of back
        ? [[x, y + r, x + c, y, x, y + c], [x, Y - r], [x + r, Y, x, Y - c, x + c, Y], [X - r, Y], [X, Y - r, X - c, Y, X, Y - c], [X, y + r], [X - r, y, X, y + c, X - c, y]]
        : [[X - r, y], [X, y + r, X - c, y, X, y + c], [X, Y - r], [X - r, Y, X, Y - c, X - c, Y], [x + r, Y], [x, Y - r, x + c, Y, x, Y - c], [x, y + r], [x + r, y, x, y + c, x + c, y]]) {
        if (q.length === 2) p.addLine(at(q[0], q[1]))
        else p.addCurve(at(q[0], q[1]), at(q[2], q[3]), at(q[4], q[5]))
      }
      p.closeSubpath()
    }
    /** เสี้ยวเงาชิดขอบในของแผ่น o หนา k — end = ฝั่งล่าง-ขวา ไม่งั้นฝั่งบน-ซ้าย */
    const edge = (o, k, end, hex, alpha) => {
      const p = new Path()
      const r = Math.min(o.r, o.w / 2, o.h / 2)
      ring(p, o.x, o.y, o.w, o.h, r)
      ring(p, o.x + (end ? 0 : k), o.y + (end ? 0 : k), o.w - k, o.h - k, Math.min(r, (o.h - k) / 2, (o.w - k) / 2), true)
      fill(p, hex, alpha)
    }
    // ผิว: สว่างบนซ้าย → เข้มขึ้นล่างขวา (สีทึบทีละแถบ แถบละ 1 ระดับสี ; ซ้อนสีโปร่งหลายชั้นแล้วสีเพี้ยนจากการปัดเศษ)
    const steps = 18
    for (let i = 0; i <= steps; i++) {
      const c = [[0xDF, 0xF2], [0xE3, 0xF4], [0xEC, 0xF8]].map(([a, b]) => Math.round(a + (b - a) * i / steps).toString(16)).join('')
      d.setFillColor(new Color(`#${c}`))
      if (!i) { d.fillRect(new Rect(0, 0, W * S, H * S)); continue }
      const k = 2 * (1 - i / (steps + 1))
      const p = new Path()
      p.addLines([at(0, 0), at(W * k, 0), at(0, H * k)])
      p.closeSubpath()
      d.addPath(p)
      d.fillPath()
    }
    const layers = (o, n, f) => { const z = o.h < 32 ? 2 : 1; for (let i = 0; i < n; i += z) f(i, z) } // แผ่นเตี้ยใช้ครึ่งเดียวของจำนวนชั้น
    const depth = o => Math.min(1.2, Math.max(0.5, o.h / 40)) // แผ่นเตี้ย = เงาตื้นลง
    /** เงานอกแผ่นนูน: เข้มล่างขวา สว่างบนซ้าย (แถวงานชิดกัน = เงาสั้นลง ไม่ไปเปื้อนแถวข้างๆ) */
    const cast = o => {
      const { x, y, w, h, r } = o
      const m = o.gap ? Math.min(depth(o), Math.max(0.42, o.gap / 8)) : depth(o)
      layers(o, 12, (i, z) => { const e = (5.5 - i * 0.8) * m; plate(x + 3 * m - e, y + 3.6 * m - e, w + 2 * e, h + 2 * e, r + e, '#74819F', (0.012 + i * 0.006) * z * (o.gap ? 1.4 : 1)) })
      layers(o, 10, (i, z) => { const e = (4 - i * 0.62) * m; plate(x - 2 * m - e, y - 2.2 * m - e, w + 2 * e, h + 2 * e, r + e, '#FFFFFF', (0.05 + i * 0.03) * z) })
    }
    for (const o of dents) if (o.gap) cast(o) // เงาของทุกแถวก่อน แล้วค่อยวางแผ่น
    for (const o of dents) {
      const { x, y, w, h, r, bar } = o
      const m = depth(o)
      if (o.up) {
        if (!o.gap) cast(o)
        plate(x, y, w, h, r, '#EBEEF4', 1)
        layers(o, 6, (i, z) => edge(o, (0.5 + i * 1.6) * m, false, '#FFFFFF', (i ? 0.075 : 0.4 / z) * z))
        layers(o, 6, (i, z) => edge(o, (1 + i * 1.7) * m, true, '#8793AD', 0.02 * z))
      } else {
        plate(x + 0.9, y + 0.9, w, h, r, '#FFFFFF', 0.7)
        plate(x, y, w, h, r, '#DEE2EA', 1)
        layers(o, 9, (i, z) => edge(o, (0.7 + i * 1.15) * m, false, '#76839F', (i ? 0.075 - i * 0.007 : 0.2 / z) * z))
        layers(o, 7, (i, z) => edge(o, (0.7 + i * 1.2) * m, true, '#FFFFFF', (i ? 0.19 - i * 0.018 : 0.4 / z) * z))
      }
      if (bar) plate(bar.x, y + (h - bar.h) / 2, 3, bar.h, 1.5, bar.hex, bar.alpha)
    }
    return d.getImage()
  }
  /** จบการวาด: ใส่รูปพื้นหลัง ; วาดไม่ได้ หรือไม่รู้ขนาดจอแน่นอน (iPad) = แผ่นบางมีขอบแทนเงา หน้าตาเรียบลงแต่อ่านได้ครบ */
  const finish = (W, H) => {
    let image = null
    if (soft && !heights[3]) try { image = paint(W, H) } catch (e) { /* ใช้แผ่นบาง */ }
    if (image) (frame || home).backgroundImage = image
    if (frame || !image) home.backgroundGradient = slope([new Color('#F2F4F8'), new Color('#DFE3EC')], 1, 1)
    // สีอยู่ในรูปแล้ว: ให้กล่องมีพื้นบางจนมองไม่เห็น แตะตรงที่ว่างข้างตัวหนังสือก็ติด
    if (image) { for (const { s } of dents) if (s && !s.backgroundImage) s.backgroundColor = new Color('#FFFFFF', 0.01); return home }
    for (const { s, w: wide, r, up, bar } of dents) {
      if (!s) continue
      const pale = new Color(up ? '#FFFFFF' : '#8E9AB4', up ? 0.3 : 0.16)
      if (bar) { const c = new Color(bar.hex, bar.alpha); s.backgroundGradient = slope([c, c, pale, pale], 1, 0, [0, 4 / wide, 4.5 / wide, 1]) }
      else s.backgroundColor = pale
      s.cornerRadius = r
      s.borderColor = new Color('#FFFFFF', 0.8)
      s.borderWidth = 1
    }
    return home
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
  const home = new ListWidget()
  let w = home
  let frame = null
  w.url = page(today, false, state === 'off') // ถูกยกเลิก: หน้าเว็บบอกเหตุและวิธีสร้างโค้ดใหม่ ไม่เด้งไปหน้ารหัสเฉยๆ
  // ไอโฟนเป็นคนตัดสินเวลาจริง: ขอใหม่อย่างเร็ว 15 นาที (ต่อไม่ได้เลย 5 นาที) และหลังเที่ยงคืนไทยทันที เพื่อให้วันที่ไม่ค้าง
  w.refreshAfterDate = new Date(Math.min(now + (state === 'down' || lag || (state === 'ok' && now - data.at > 900000) ? 5 : 15) * 60000, nextMidnight + 20000, ...jobs.filter(j => held(j) && ticks[j.id]).map(j => ticks[j.id].at + HOLD + 5000)))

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
    const add = (m, l, w, xl) => [m, l, xl || 2 * l - m, wide >= 700, w, !!xl]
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
  // เงาอยู่ในรูปพื้นหลัง ตัวหนังสืออยู่ข้างบน: ขนาดที่ยังไม่เคยวัดจากเครื่องจริงให้อยู่ในกรอบขนาดตายตัวด้วยกัน
  // ไม่งั้นไอโฟนยืดรูปตามขนาดจริง แล้วเงาเลื่อนหนีตัวหนังสือ (สูงเต็มจอ 440×956 วัดแล้วตรงทั้งสองเครื่อง ไม่ต้องใช้กรอบ)
  if (soft && !heights[3] && !(tall && heights[5])) {
    home.setPadding(0, 0, 0, 0)
    frame = box(home, family === 'small' ? heights[0] : heights[4], room + 2 * PAD, true)
    w = box(frame, 0, 0, true)
  }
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
  if (level) w.backgroundGradient = slope([two('#9BDAFC', '#0B3650'), two('#D4F6F3', '#0B4147'), two('#D5E8FF', '#16294E'), two('#FFD8C6', '#4A2C3B')], 1, 1)

  const across = (family === 'small' ? heights[0] : heights[4]) // ความกว้างของ widget นี้
  // ปุ่มบนวิดเจ็ต (แตะแล้วไม่เปิดแอป) มีใน Scriptable 1.8 ขึ้นไป ; รุ่นเก่ากว่า = ไม่มีปุ่ม
  let can = false
  try { can = soft && typeof new ListWidget().addStack().setAction === 'function' } catch (e) { /* ไม่มีปุ่ม */ }
  const done = () => (soft ? finish(across, room + 2 * PAD) : w)
  if (TROUBLE) {
    const tight = family === 'small'
    const pad = tight ? 9 : 12
    const outer = soft ? box(w, 0, room) : null
    if (soft) { sink(outer, EDGES, PAD, across - 2 * EDGES, room, 18); outer.addSpacer(pad) }
    const p = box(outer || w, 0, 0, true)
    if (level) { p.setPadding(pad, pad, pad, pad); skin(p, 18) }
    line(p, 20, 'ตารางงาน', F.bold(13), BLUE)
    p.addSpacer(2)
    line(p, 22, TROUBLE[0], F.bold(tight ? 14 : 15), INK)
    p.addSpacer(2)
    const t = say(p, TROUBLE[1], F.plain(12), GRAY)
    t.lineLimit = 3
    if (soft) outer.addSpacer(pad)
    return done()
  }

  /** ปุ่ม + เพิ่มงาน (x, y = ตำแหน่งบน widget ของแบบปกติ) */
  const addButton = (parent, width, h, x, y) => {
    const b = box(parent, width, h)
    if (soft) rise(b, x, y, width, h, h / 2)
    else skin(b, h / 2, PRESS, EDGE)
    b.url = page(today, true)
    if (width) b.addSpacer()
    const pad = width ? '' : '\u00a0\u00a0\u00a0' // ช่องไฟในตัวหนังสือ แทนช่องว่างอีก 2 ชิ้น
    say(b, `${pad}+ เพิ่มงาน${pad}`, F.bold(13), BLUE)
    if (width) b.addSpacer()
  }

  // แถวงานของแบบปกติ จากสบายตาที่สุดไปประหยัดที่สุด: min/max = ความสูง · gap = ช่องไฟระหว่างแถว · parts = จำนวนชิ้น (กล่อง/ตัวหนังสือ/ช่องว่าง)
  // size/time = ตัวอักษรของชื่องาน/เวลา · r = มุมมน · inset = ที่ของขีดสีหน้าเวลา (ช่องว่างจริง 1 ชิ้น)
  // · lead = เว้นที่ด้วยช่องไฟในตัวหนังสือแทน เฉพาะตอนชิ้นส่วนไม่พอ : เครื่องจริงช่องไฟกว้างแค่ราว 0.26 เท่าของตัวอักษร (28/12/2569 เคยใช้ 2 ตัว ขีดสีทับตัวเลข)
  // งานของวันลงไม่ครบ หรือชื่องานยาวเกินบรรทัด = เลื่อนไปใช้แบบถัดไป (ดู softBig) — ตัวหนังสือไม่ต่ำกว่า 11 เสมอ ; ชื่อคนชิดขวาสุดทุกแบบ (บอสสั่ง 25/12/2569)
  const CARD = tall ? { min: 40, max: 46, gap: 8, parts: 8, size: heights[4] > 350 ? 16 : 15, time: heights[4] > 350 ? 13 : 12, inset: 23, r: 16 } : { min: 25, max: 30, gap: 5, parts: 8, size: 14, time: 12, inset: 18, r: 10 } // บรรทัดเดียว ตัวใหญ่ สถานที่สีจาง
  const PAIR = { min: 40, max: 48, gap: 7, parts: 7, r: 15, two: true, size: 16 } // 2 บรรทัด: เวลา · สถานที่ / ชื่องาน
  const LARGE = { ...PAIR, min: 52, max: 62, gap: 6, r: 17, size: 19, wrap: 27 } // สูงเต็มจอ: แบบแรกที่ลอง ตัวใหญ่สุด (บอสสั่ง 28/12/2569: วันที่เหลือบรรทัดเดียว เอาที่ไปขยายงานของวัน)
  const SLIM = { ...PAIR, r: 11, slim: true } // PAIR ที่แทรกอยู่ในรายการแบบ LINE: เฉพาะงานที่บรรทัดเดียวใส่ไม่ครบ
  const LINE = { min: big ? 20 : 19, max: tall ? 32 : 24, gap: 3, parts: 7, size: big ? 14 : 13, time: big ? 12 : 11, inset: 18, r: 9, flat: true } // บรรทัดเดียว: เวลา ชื่องาน · สถานที่
  const DENSE = { ...LINE, parts: 6, inset: 0, lead: 5 } // เหมือน LINE แต่ประหยัด 1 ชิ้น (วันที่งานเยอะมาก)
  const THIN = { ...DENSE, parts: 4 } // ทางสุดท้ายของ iPad กว้างพิเศษ: ชื่อคนต่อท้ายชื่องาน ไม่มีวงกลมติ๊ก
  const WRAP = tall ? 23 : 19 // ชื่องานยาว: ขึ้นบรรทัดที่ 2 (และ 3) ถ้ามีที่ (เผื่อบรรทัดไทยบนเครื่องจริงสูงถึง 1.45 เท่าของตัวอักษร)
  const wrapOf = kind => (kind && kind.wrap) || WRAP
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
  // วงกลมติ๊กท้ายแถว: ขนาด d ห่างขอบขวา pad (ชื่อคนอยู่ซ้ายของวงกลม เป็นปุ่มเดียวกันทั้งชิ้น) — ไม่มีใน Scriptable รุ่นเก่า และขนาดเล็ก (แตะได้ที่เดียว)
  const DOT = kind => (kind === LARGE ? { d: 26, pad: 11, who: 13 } : tall && !kind.flat && kind !== SLIM ? { d: 22, pad: 11, who: WHO } : { d: 17, pad: 7, who: WHO })
  const tickWide = (kind, by) => Math.ceil(Math.max(38, DOT(kind).d + DOT(kind).pad + 6 + (by ? ink(by, DOT(kind).who) + 2 : 0)))
  /** ที่ทางขวาของชื่องาน: ช่องไฟ + ปุ่มติ๊ก (มีชื่อคนอยู่ในตัว) หรือชื่อคนเปล่าๆ */
  const tailWide = (j, kind, by) => (can && j.id && kind !== THIN ? 26 + tickWide(kind, by) : by ? 27 + ink(`${by}\u00a0\u00a0`, WHO) : 21)
  /** แถว 2 บรรทัด: ที่ของชื่องาน 1 บรรทัด · long = ย่อตัวหนังสือเหลือ scale แล้วยังเกิน 1 บรรทัด */
  const span = (j, kind) => wide - 17 - tailWide(j, kind, who(j))
  const long = (j, scale, kind) => ink(j.title, kind.size) * scale > span(j, kind)
  const timeOf = j => `${j.start || 'ทั้งวัน'}${big && j.end ? `–${j.end}` : ''}`
  /**
   * แถวบรรทัดเดียว: when = เวลา · text = ชื่องาน · สถานที่ (เมื่อลงได้ทั้งคำ ; CARD แยกเป็น place) · by = ชื่อคนชิดขวา
   * ที่ไม่พอให้ชื่องานอ่านครบ: ตัดสถานที่ → เวลาจบ → ชื่อคน ตามลำดับ · lost = 2 ชื่องานอ่านไม่ครบ · 1 ขาดอย่างอื่น · 0 ครบ
   */
  const oneLine = (j, size, kind) => {
    let text = j.title || 'งาน'
    let place = ''
    const total = big ? wide : family === 'medium' ? wide - 108 : heights[0] - 2 * EDGES
    const clock = when => (kind.inset || 0) + (chars(when) * 0.63 + (kind.lead || 0) * 0.28) * kind.time
    const space = (when, by) => total - clock(when) - tailWide(j, kind, by) // ที่ของชื่องาน
    const need = ink(text, size) * (kind === CARD ? 0.92 : big ? 0.8 : 0.86) // ย่อตัวหนังสือสุดแล้ว
    let when = timeOf(j)
    let by = kind === THIN || family === 'small' ? '' : who(j)
    const tight = () => by && (space(when, by) < ink(by, WHO) || space(when, by) < clock(when) * (big ? 0.88 : 1)) // เบียดจนเวลาหรือชื่อคนเองก็ลงไม่พอ
    if (by && big && j.end && (tight() || need > space(when, by)) && need <= space(j.start, by)) when = j.start
    if (tight() || (need > space(when, by) && need <= space(when, ''))) by = '' // ตัดชื่อคนเฉพาะเมื่อทำให้ชื่องานอ่านครบ
    const room = space(when, by)
    let lost = need > room ? 2 : when !== timeOf(j) || (!by && j.by && kind !== THIN) ? 1 : 0
    for (const more of [kind === THIN && who(j), big && j.place]) {
      if (!more) continue
      if (ink(`${text} · ${more}`, size) > room) lost = lost || 1
      else if (kind === CARD) place = more
      else text += ` · ${more}`
    }
    return { when, text, place, by, lost }
  }

  /**
   * ปุ่มติ๊กท้ายแถว (สูงเต็มแถว ชิดขวา): ชื่อคน + วงกลม วาดเป็นรูปเดียว = 2 ชิ้นไม่ว่ามีชื่อหรือไม่ ; ติ๊กแล้ว = วงเขียวทึบ + เครื่องหมายถูก
   * วงกลมมีเส้นขอบในรูปนี้เสมอ (ไอคอนแบบใสไม่มีรูปพื้นหลัง) ส่วนหลุมบุ๋มข้างใต้อยู่ในรูปพื้นหลัง — คืน false = วาดไม่ได้ ให้ใส่ชื่อเป็นตัวหนังสือแทน
   */
  const tickBox = (b, j, h, kind, by, x, y, wd, dim) => {
    const { d, pad, who: font } = DOT(kind)
    const W = tickWide(kind, by)
    let image = null
    try {
      const c = new DrawContext()
      c.size = new Size(W, h)
      c.opaque = false
      c.respectScreenScale = true
      const [cx, cy] = [W - pad - d, (h - d) / 2]
      if (by) {
        c.setFont(F.plain(font))
        c.setTextColor(new Color('#565D6B', dim))
        c.setTextAlignedRight()
        c.drawTextInRect(by, new Rect(0, (h - font * 1.193) / 2, cx - 6, font * 1.5))
      }
      if (j.done) {
        // เครื่องหมายถูก = รูทะลุวงกลม (เดินย้อนทาง) : ไอคอนแบบใสทำทุกสีเป็นขาว ถ้าทาสีขาวทับจะมองไม่เห็น
        const p = new Path()
        const at = (a, e) => new Point(cx + a * d, cy + e * d)
        const k = 0.2239 // จุดคุมโค้งของวงกลม
        p.move(at(1, 0.5))
        p.addCurve(at(0.5, 1), at(1, 1 - k), at(1 - k, 1))
        p.addCurve(at(0, 0.5), at(k, 1), at(0, 1 - k))
        p.addCurve(at(0.5, 0), at(0, k), at(k, 0))
        p.addCurve(at(1, 0.5), at(1 - k, 0), at(1, k))
        p.closeSubpath()
        p.addLines([[0.44, 0.72], [0.76, 0.37], [0.685, 0.305], [0.435, 0.575], [0.32, 0.46], [0.25, 0.53]].map(([a, e]) => at(a, e)))
        p.closeSubpath()
        c.addPath(p)
        c.setFillColor(new Color(wait[j.id] ? '#B4690E' : '#2B9A4B')) // ส้ม = ยังส่งไม่ถึงเซิร์ฟเวอร์
        c.fillPath()
      } else {
        c.setStrokeColor(new Color('#74809D'))
        c.setLineWidth(1.5)
        c.strokeEllipse(new Rect(cx + 0.75, cy + 0.75, d - 1.5, d - 1.5))
      }
      image = c.getImage()
    } catch (e) { return false }
    const s = box(b, W, h)
    s.backgroundImage = image
    s.addSpacer(1)
    if (!j.done) sink(null, x + wd - pad - d, y + (h - d) / 2, d, d, d / 2)
    try { s.setAction(`${j.done ? 'เอาติ๊กออก' : 'ทำเสร็จแล้ว'} ${j.title}`, { id: `${j.done ? 'undo' : 'done'}:${j.id}` }) } catch (e) { /* แตะไม่ได้ แต่ยังวาดได้ */ }
    return true
  }

  /** แถวงานของแบบปกติ: แผ่นนูน + ขีดสี (อยู่ในรูปพื้นหลัง) ที่ x, y กว้าง wd ห่างแถวถัดไป gap — kind null = 2 บรรทัดของขนาดกลาง/เล็ก (เวลา+คน / ชื่องาน) */
  const softRow = (parent, j, h, tap, kind, wrap, x, y, wd, gap) => {
    const dim = j.done ? 0.5 : past(j) ? 0.62 : 1
    const b = box(parent, 0, h)
    const roomy = tall && kind && !kind.flat && !kind.slim
    rise(b, x, y, wd, h, Math.min(kind ? kind.r : 12, h / 2), { x: x + (roomy ? 11 : 8), h: Math.round(h * (roomy ? 0.46 : 0.56)), hex: HUES[j.color].hex, alpha: dim < 1 ? 0.4 : 1 }, gap)
    // งานวันนี้ไม่ต้องมีลิงก์ของตัวเอง (แตะพื้นที่ว่างของ widget = เปิดวันนี้อยู่แล้ว) ปุ่มติ๊กจึงไม่ซ้อนอยู่ในลิงก์
    if (tap && j.day !== today) b.url = page(j.day)
    const put = (where, s, font, color, scale) => {
      const t = say(where, s, font, color)
      if (scale) t.minimumScaleFactor = scale // ชื่อยาว: ย่อตัวลงนิดหน่อยก่อนจะถูกตัด
      if (dim < 1) t.textOpacity = dim
      return t
    }
    const tick = by => tap && can && j.id && kind !== THIN && tickBox(b, j, h, kind, by, x, y, wd, dim)
    if (!kind) {
      const v = box(b, 0, 0, true)
      v.setPadding(0, 17, 0, tap && can && j.id ? 0 : 10)
      const top = box(v, 0, tap ? 16 : 15)
      const size = tap && heights[0] > 141 ? 12 : 11
      const by = j.by ? name(j.by, size === 12 ? 9 : 7) : ''
      const till = tap && j.end && (chars(timeOf(j)) + 6) * size * 0.63 < wd - 66 - ink(by, 11) ? `–${j.end}` : '' // จอแคบ + ชื่อยาว: เหลือแต่เวลาเริ่ม
      put(top, timeOf(j) + till, F.mono(size), GRAY)
      top.addSpacer()
      if (by) put(top, by, F.plain(11), GRAY)
      put(v, j.title || 'งาน', F.semi(14), INK)
      tick('')
      return
    }
    b.spacing = 6
    let by = who(j)
    if (kind.two) {
      const v = box(b, 0, 0, true)
      // ตัวหนังสือ [ชื่องาน, เวลา, แถวสูงอย่างน้อย] ใหญ่สุดที่แถวสูงพอ และชื่องานจบในบรรทัดที่มี
      const [size, small] = [[19, 15, 50], [16, 13, 42], [15, 12, 0]].find(([a, b, least], i) => a <= kind.size && (i === 2 || (h - wrap * wrapOf(kind) >= least && 1.35 * (b + a * (1 + wrap)) <= h && (a === 16 || ink(j.title || '', a) <= span(j, kind) * (wrap ? 0.88 * (1 + wrap) : 1.25)))))
      // เผื่อขอบบน/ล่างเท่าที่มีที่ (ไม่เกิน 3): กล่องตัดของที่เลยขอบ วรรณยุกต์สองชั้นของบรรทัดแรก ('ทั้งวัน') เคยแหว่งบนเครื่องจริง
      const air = Math.max(0, Math.min(3, (h - 1.35 * (small + size * (1 + wrap))) / 2))
      v.setPadding(air, roomy ? 23 : 18, air, 0)
      put(v, j.place ? `${timeOf(j)} · ${j.place}` : timeOf(j), F.plain(small), GRAY, Math.ceil(1100 / small) / 100) // ย่อได้ถึง 11 ; สถานที่ยาวเกินกว่านั้น: ไอโฟนตัดให้เอง
      const t = put(v, j.title || 'งาน', F.semi(size), INK, 0.8)
      if (wrap) t.lineLimit = 1 + wrap
    } else {
      const size = (kind.flat && tall && [[16, 29], [15, 26]].filter(([s, least]) => h >= least && !oneLine(j, s, kind).lost).map(([s]) => s)[0]) || kind.size // แถวสูงขึ้น = ตัวหนังสือใหญ่ขึ้น
      const one = oneLine(j, size, kind)
      by = one.by
      if (kind.inset) b.addSpacer(kind.inset - b.spacing)
      put(b, '\u00a0'.repeat(kind.lead || 0) + one.when + (j.start ? '' : '\u00a0\u00a0'), /* 'ทั้งวัน' กว้างเท่า '09:00' : ชื่องานตรงแนวกัน */ F.mono(kind.time), GRAY, big && (heights[4] < 300 ? 0.85 : Math.max(0.85, 11 / kind.time)))
      put(b, one.text, F.semi(size), INK, kind === CARD ? 0.9 : big ? 0.8 : 0.86)
      if (one.place) put(b, one.place, F.plain(size - 2), GRAY)
    }
    b.addSpacer()
    if (!tick(by) && by) put(b, `${by}\u00a0\u00a0`, F.plain(WHO), GRAY)
  }

  /** แถวงาน 1 งานของแบบสำรอง (1/5): ใหญ่ = บรรทัดเดียว · สูงเต็มจอ = เวลา+คนลงงาน อยู่บนชื่องาน */
  const jobRow = (parent, j, h, tap) => {
    const c = HUES[j.color]
    const gone = past(j)
    const b = box(parent, 0, h)
    b.backgroundColor = gone ? c.tint(0.16, 0.12) : c.tint(0.34, 0.3)
    if (tap) b.url = page(j.day)
    const dim = t => { if (gone) t.textOpacity = 0.62 }
    const from = j.start || 'ทั้งวัน'
    if (calm) {
      // 5 ชิ้นต่อแถว — เว้นขอบด้วยช่องไฟในตัวหนังสือ
      const S = '\u00a0\u00a0'
      b.cornerRadius = 9
      dim(say(b, S + from + S, F.bold(tall ? 14 : 13), c.deep))
      dim(say(b, j.title || 'งาน', F.semi(tall ? 15 : 14), INK))
      b.addSpacer()
      dim(say(b, (j.by ? name(j.by, 12) : '') + S, F.plain(11), GRAY))
      return
    }
    b.cornerRadius = 11
    b.addSpacer(tall ? 8 : 6)
    chip(b, 4, h - (tall ? 14 : 10), gone ? c.fade : c.dot)
    b.addSpacer(tall ? 9 : 7)
    const by = j.by ? name(j.by, big ? 12 : tap && heights[0] > 141 ? 9 : 7) : ''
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
  const GAP = tall ? 5 : soft ? 4 : 3
  const undone = g => g.jobs.filter(j => !j.done).length // ที่เพิ่งติ๊กยังอยู่ในรายการแต่ไม่นับ
  const plan = (groups, space, rowH, foot) => {
    const fit = limit => {
      const rows = []
      let used = 0
      for (const g of groups) {
        const head = g.label ? LABEL + (used ? GAP : 0) : 0
        const n = Math.min(g.jobs.length, Math.floor((limit - used - head + (used || head ? 0 : GAP)) / (rowH + GAP)))
        if (g.jobs.length > 0 && n < 1) break
        const cut = n < g.jobs.length
        if (g.label) { rows.push({ label: cut ? `${g.brief || g.label} มี ${undone(g)} งาน` : g.label, day: g.day, first: !rows.length }); used += head }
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
   * คืน { rows: [{ label, day } | { job, h, kind, wrap = จำนวนบรรทัดที่เพิ่มให้ชื่องาน }], height, gap, next, mine, lost, left } ; mine = จำนวนงานของกลุ่มแรกที่ลงได้ · lost = งานของกลุ่มแรกที่รายละเอียดอ่านไม่ครบ · left = จำนวนชิ้นที่ยังเหลือ · next = วันที่ต่อจากกลุ่มแรก: 'whole' ครบ · 'part' บางส่วน · '' ไม่ได้ลง/ไม่มี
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
        if (!must) for (const less of kind === LARGE ? [PAIR, LINE, DENSE] : [LINE, DENSE]) if (fits(less) > fits(k)) k = less
      }
      const m = fits(k)
      if (n > 0 ? m < 1 || (m < n && !must && kind !== CARD && !kind.two) : space - used < head) break
      if (n > 0 && !must && !next) next = m < n ? 'part' : 'whole'
      if (g.label) {
        const count = undone(g) ? ` มี ${undone(g)} งาน` : ' เสร็จครบแล้ว'
        const tail = m < n ? (must && big ? ` โชว์ ${m} จาก ${n} งาน` : count) : g.count && n > 0 ? count : ''
        rows.push({ label: (tail && g.brief ? g.brief : g.label) + tail, day: g.day, first: !rows.length })
        used += head
        parts += cost
      }
      for (const job of pick(g.jobs, m)) { used += k.min + (used ? gap : 0); parts += k.parts; rows.push({ job, h: k.min, kind: !must && k === CARD && k.min === PAIR.min && oneLine(job, k.size, k).lost ? PAIR : k }) } // วันถัดไปที่บรรทัดเดียวไม่พอ = สองบรรทัด สูงเท่ากัน
      // ชื่องานยาวของวันนั้น: ขึ้นบรรทัดที่ 2 ก่อนเอาที่ไปให้วันถัดไป
      if (must && big) {
        const short = r => (k.two ? 0 : oneLine(r.job, k.size, k).lost) // 2 = ชื่องานเองอ่านไม่ครบ (ได้ที่ก่อน) · 1 = ขาดสถานที่/ชื่อคน
        for (const r of rows.filter(x => x.job).sort((a, b) => short(b) - short(a))) {
          if (!k.two && !short(r)) continue
          const more = SLIM.min - k.min
          const room = space - used - more - (long(r.job, 0.75, SLIM) ? WRAP : 0) // ชื่องานต้องอ่านครบด้วย ไม่งั้นบรรทัดเดียวแบบไม่มีชื่อคนดีกว่า
          if ((k === LINE || k === DENSE) && !heights[3] && room >= 0 && parts + SLIM.parts - k.parts <= budget) { r.kind = SLIM; r.h = SLIM.min; used += more; parts += SLIM.parts - k.parts }
          if (!r.kind.two) lost++
          else if (long(r.job, r.kind === LARGE ? 0.8 : 0.9, r.kind)) { // ตัวใหญ่ย่อได้มากกว่า : ดีกว่าขึ้นบรรทัดใหม่กลางชื่อ
            if (space - used >= wrapOf(r.kind)) { r.wrap = 1; used += wrapOf(r.kind) } else if (long(r.job, 0.75, r.kind)) lost++ }
        }
        for (const r of rows) if (r.wrap && space - used >= wrapOf(r.kind) && ink(r.job.title, r.kind.size) > 1.7 * span(r.job, r.kind)) { r.wrap = 2; used += wrapOf(r.kind) } // ยังไม่จบใน 2 บรรทัดและมีที่เหลือ
          else if (r.wrap && r.kind === LARGE && ink(r.job.title, 16) > 1.76 * span(r.job, LARGE)) lost++ // 2 บรรทัดยังไม่จบ: ใช้แบบที่แถวเตี้ยกว่า
      }
      if (must) mine = m
      if (m < n) break
      if (n > 0) must = false
    }
    for (const r of rows) if (r.job && !r.wrap && (r.kind === PAIR || r.kind === LARGE) && long(r.job, 0.8, r.kind) && space - used >= wrapOf(r.kind)) { r.wrap = 1; used += wrapOf(r.kind) } // วันถัดๆ ไป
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
  /** หัววัน */
  const dayLine = (parent, r, tap) => {
    const warn = soft && r.first ? note : '' // บอกเหตุแทนหัววันแรก จนกว่าจะวาดใหม่
    const b = box(parent, 0, LABEL)
    const t = say(b, warn || r.label, (soft ? F.semi : F.bold)(tall ? (soft ? 14 : 15) : 12), warn ? RED : r.day === today ? (soft ? INK : BLUE) : GRAY)
    if (warn) t.minimumScaleFactor = tall ? 0.79 : 0.92
    b.addSpacer()
    if (soft && tall && r.first && oldAt && !warn) say(b, oldText(true), F.plain(12), echo ? RED : GRAY).minimumScaleFactor = 0.92 // งานชุดนี้เก่าแค่ไหน
    if (tap && r.day) b.url = page(r.day)
  }
  /** วาดแถวจาก lay ที่ x, y กว้าง wd */
  const drawRows = (where, p, tap, x, y, wd) => {
    const parent = box(where, 0, 0, true)
    parent.spacing = p.gap
    for (const r of p.rows) {
      const h = r.job ? r.h + (r.wrap || 0) * wrapOf(r.kind) : LABEL
      if (r.job) softRow(parent, r.job, h, tap, r.kind, r.wrap || 0, x, y, wd, p.gap)
      else dayLine(parent, r, tap)
      y += h + p.gap
    }
  }
  /** กลาง/เล็ก: แถวปกติลงงานของวันไม่ครบ = เปลี่ยนเป็นแถวบรรทัดเดียว (ยังไม่ครบอีก = บอก "อีก n งาน" ที่ท้าย) — วาดแล้วคืน true */
  const drawDense = (parent, groups, space, rowH, tap, footText, x, y, wd) => {
    const list = level ? null : groups.find(g => g.jobs.length > 0)
    if (!list) return false
    const easy = plan(groups, space, rowH, !!oldAt).rows.filter(r => r.job)
    if (easy.filter(r => list.jobs.includes(r.job)).length === list.jobs.length && !(dusk && easy.length === list.jobs.length)) return false
    const foot = space - FOOT - GAP
    const p = lay(groups, oldAt ? foot : space, LINE, 60) || lay(groups, list.label && !oldAt ? space : foot, LINE, 60, true) // มีหัววัน = จำนวนอยู่ที่หัววันแล้ว ไม่ต้องเว้นท้าย
    const jobRows = p.rows.filter(r => r.job)
    const more = list.label ? 0 : list.jobs.length - p.mine
    const footer = !!oldAt || more > 0
    const spare = stretch(jobRows, (footer ? foot : space) - p.height, 0)
    drawRows(parent, p, tap, x, y, wd)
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

  const nextGroups = nextDays.map(d => ({ label: dayLabel(d), day: d, jobs: listOf(d) }))
  // งานวันนี้เลิกหมดแล้วแต่ไม่ได้กดเสร็จ: ติ๊กบน widget ได้ = ยังโชว์ให้ติ๊ก แต่จัดที่ให้เห็นวันถัดไปด้วยถ้าลงได้ (dusk) · ติ๊กไม่ได้ = ให้ที่กับวันถัดไป (over)
  const listToday = listOf(today)
  const ended = listToday.length > 0 && listToday.every(past) && nextGroups.length > 0
  const dusk = ended && can && family !== 'small' && listToday.some(j => j.id)
  const over = ended && !dusk
  const showToday = over ? [] : listToday
  const noneText = over ? 'วันนี้หมดงานแล้ว' : noneToday
  const EMPTY = { label: big ? 'ยังไม่มีงานใน 30 วันข้างหน้า' : 'ยังไม่มีงานข้างหน้า', day: null, jobs: [] }

  const drawPlan = (where, p, rowH, tap, footText, x, y, wd) => {
    let first = true
    const tight = calm
    const parent = tight ? box(where, 0, 0, true) : where
    if (tight) parent.spacing = GAP // ช่องไฟเท่ากันทุกแถว ไม่ต้องเพิ่มชิ้น
    for (const r of p.rows) {
      if (!first && !tight) parent.addSpacer(GAP)
      first = false
      if (!r.job) dayLine(parent, r, tap)
      else if (soft) softRow(parent, r.job, rowH, tap, null, false, x, y, wd, GAP)
      else jobRow(parent, r.job, rowH, tap)
      y += (r.job ? rowH : LABEL) + GAP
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
  const fill = (parent, p, space, rowH, tap, footText, x, y, wd) => {
    const spare = space - p.height - (p.foot ? FOOT + GAP : 0)
    const n = p.rows.filter(r => r.job).length
    const add = n ? Math.min(6, Math.floor(spare / n)) : 0
    drawPlan(parent, p, rowH + add, tap, footText, x, y, wd)
    if (spare - n * add > 0) parent.addSpacer(spare - n * add)
  }

  // ----- ใหญ่: ปฏิทิน + งานถัดไป (iPad แบบกว้างพิเศษ = วางซ้าย/ขวา · สูงเต็มจอ = ช่องวันและแถวงานใหญ่ขึ้น) -----
  if (big) {
    const wideBox = family === 'extraLarge' && !tall
    const month = today.slice(0, 7)
    const full = `${MONTHS[+month.slice(5, 7) - 1]} ${+month.slice(0, 4) + 543}`
    const first = addDays(`${month}-01`, -weekday(`${month}-01`))
    const last = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate()
    const weeks = Math.ceil((weekday(`${month}-01`) + last) / 7)
    const groups = [
      showToday.length ? { label: dayLabel(today), day: today, jobs: showToday, count: !level } : { label: noneText, day: today, jobs: [] },
      ...(nextGroups.length || openToday.length ? nextGroups : [EMPTY]),
    ]
    const outer = wideBox ? box(w, 0, room) : w
    const left = wideBox ? box(outer, 0, 0, true) : w
    /** วาดแผ่นข้อความตอนไม่มีงานเลย: แตะตรงไหนก็เพิ่มงานได้ */
    const nothing = (space, y) => {
      const panel = box(w, 0, space, true)
      if (soft) sink(panel, EDGES, y, wide, space, 18)
      else skin(panel, 16)
      panel.url = page(today, true)
      const free = space - 26 - 22 - 8 - 22
      panel.addSpacer(Math.floor(free / 2))
      for (const [s, h, font, color, gap] of [soft && note ? [note, 26, F.semi(13), RED, 0] : [noneText, 26, soft ? F.semi(17) : F.bold(18), INK, 0], [(soft && oldText(true)) || EMPTY.label, 22, F.plain(14), soft && echo && oldAt ? RED : GRAY, 8], ['แตะเพื่อเพิ่มงาน', 22, soft ? F.semi(14) : F.bold(14), BLUE, 0]]) {
        const b = box(panel, 0, h)
        b.addSpacer()
        say(b, s, font, color)
        b.addSpacer()
        if (gap) panel.addSpacer(gap)
      }
      panel.addSpacer(free - Math.floor(free / 2))
    }
    return soft ? softBig() : plainBig()

    /**
     * แบบปกติ — จากบนลงล่าง: วันที่ (บรรทัดเดียว) · ↻ · + / ปฏิทินในร่องบุ๋ม / งาน (สูงเต็มจอ) ; ขนาดใหญ่ = ชื่อเดือนแทนวันที่
     * งานเยอะ = บีบทีละขั้นจนงานของวันลงครบ (ดู options) ; น้ำหนัก: 24–25/12/2569 เครื่องจริงทั้งสองขึ้นปกติที่ 150–158 ชิ้น → ห้ามเกิน LIMIT (ชุดทดสอบนับจริง)
     */
    function softBig() {
      const HEAD = tall ? 36 : 30
      const SPACE = tall ? 10 : 8
      const TOP = tall ? 28 : 20 // ขอบบนของปฏิทิน + ชื่อวัน
      const CAL = TOP + (tall ? 6 : 4)
      const MIN = tall ? 32 : 23 // ช่องวันเตี้ยสุด/สูงสุด
      const MAX = tall ? 54 : wideBox ? 44 : 34
      const TIGHT = tall ? 28 : MIN
      const LIMIT = wideBox ? 182 : 158
      const BASE_PARTS = (tall ? 13 : wideBox ? 19 : 14) + (frame ? 2 : 0)

      const head = box(left, 0, HEAD)
      const action = (b, title, id) => { try { b.setAction(title, { id }) } catch (e) { /* แตะไม่ได้ แต่ยังวาดได้ */ } }
      const thisWeek = Math.floor((msOf(today) - msOf(first)) / DAY / 7)
      const whole = [0, weeks] // สัปดาห์ที่โชว์ [แรก, ท้าย)

      const under = room - HEAD - SPACE
      const attempt = (v, kind, min, loose) => {
        const n = v[1] - v[0]
        const space = wideBox ? room : under - (n ? CAL + n * min + SPACE : 0)
        const got = lay(groups, space, kind, LIMIT - BASE_PARTS - (n ? 1 + 15 * n : 0), loose)
        return got && { v, kind, min, got }
      }
      const hidden = [] // ซ่อนสัปดาห์ที่ผ่านไปแล้วทีละแถว → สัปดาห์ท้ายๆ → ไม่มีปฏิทิน
      if (!wideBox) {
        for (let i = 1; i <= thisWeek; i++) hidden.push([i, weeks])
        for (let i = weeks - 1; i > thisWeek; i--) hidden.push([thisWeek, i])
      }
      if (!wideBox) hidden.push([0, 0])
      const options = tall ? [[LARGE, MIN], [LARGE, TIGHT], [CARD, MIN], [PAIR, MIN], [CARD, TIGHT], [PAIR, TIGHT], [LINE, MIN], [LINE, TIGHT], [DENSE, TIGHT]] : [[CARD, MIN], [LINE, MIN], [DENSE, MIN]]
      const tries = options.map(o => attempt(whole, ...o))
      if (tall) for (const v of hidden) if (v[0] > 0 && v[1] === weeks) tries.push(attempt(v, PAIR, TIGHT), attempt(v, LINE, TIGHT), attempt(v, DENSE, TIGHT))
      const fit = tries.filter(Boolean)
      // แบบแรกที่ไม่มีรายละเอียดหาย (ชื่องาน คน สถานที่) ; ไม่มีเลย = แบบที่หายน้อยงานที่สุด
      let best = fit.find(x => !x.got.lost) || fit.slice().sort((a, b) => a.got.lost - b.got.lost)[0]
      // วันถัดไปลงได้แค่บางส่วน: บีบลงถ้าทำให้เห็นครบทั้งสองวัน (สูงเต็มจอ: บีบได้แต่ช่องวันในปฏิทิน งานของวันนี้ยังตัวใหญ่เท่าเดิม)
      if (best && best.got.next === 'part') best = fit.find(x => x.v === best.v && (!tall || x.kind === best.kind) && !x.got.lost && x.got.next === 'whole') || best
      // งานวันนี้เลิกหมดแล้ว (รอติ๊ก): เลือกแบบที่เห็นงานวันถัดไปด้วย ถ้ามี
      if (dusk && best && !best.got.next) best = fit.find(x => !x.got.lost && x.got.next) || fit.find(x => x.got.lost <= best.got.lost && x.got.next) || best
      for (const v of [whole, ...hidden]) for (const kind of wideBox ? [LINE, DENSE, THIN] : [LINE, DENSE]) best = best || attempt(v, kind, TIGHT)
      if (!best) {
        const [a, b] = [DENSE, THIN].map(kind => attempt(hidden.length ? [0, 0] : whole, kind, TIGHT, true))
        best = wideBox && b.got.mine > a.got.mine ? b : a
      }
      const p = best.got
      const lines = best.v[1] - best.v[0]
      const listed = p.rows.filter(r => r.job)
      const none = tall && !listed.length
      let spare = (wideBox ? room : under - (lines ? CAL + lines * best.min + SPACE : 0)) - (none ? 104 : p.height)
      // ที่เหลือ: แถวห่างกัน 6 → แถวงานสูงขึ้น → ช่องวันสูงขึ้น
      const joints = p.rows.length - 1
      if (tall && joints > 0 && p.gap < 6) { const add = Math.min(6 - p.gap, Math.floor(Math.max(0, spare) / joints)); p.gap += add; spare -= add * joints }
      spare = stretch(listed, stretch(listed.filter(r => r.kind.flat), spare, 0), 0) // แถวบรรทัดเดียว (ตัวเล็กกว่า) ได้ที่ก่อน
      const room4 = wideBox ? under - CAL - lines * best.min : spare
      const cell = Math.min(MAX, best.min + (lines ? Math.max(0, Math.floor(room4 / lines)) : 0))
      if (!wideBox) spare -= lines * (cell - best.min)

      let y = PAD
      const text = (parent, s, font, color) => { const t = say(parent, s, font, color); t.minimumScaleFactor = 0.68; return t } // จอแคบ: ย่อตัวหนังสือ ไม่ตัดท้าย
      // ปุ่ม ↻ = ดึงงานล่าสุดแล้ววาดใหม่ทันทีโดยไม่เปิดแอป ; วิดเจ็ตหมุนระหว่างรอไม่ได้ → บอกเวลาอัปเดตไว้บนปุ่ม และหลังแตะเปลี่ยนเป็น ✓ สีเขียวพร้อมเวลาถึงวินาที
      const slim = heights[4] < 300 // จอแคบสุด: ปุ่มไม่มีวินาที
      const pill = !can ? 0 : oldAt ? 84 : echo && !slim ? (tall ? 92 : 98) : 76
      const right = across - EDGES - HEAD // ปุ่ม + อยู่ขวาสุด
      head.spacing = 11
      if (tall) {
        // วันที่บรรทัดเดียว: "28 จันทร์ ธันวาคม 2569" ; ที่ไม่พอ = ย่อเดือน → ตัดปี (คิดจากปุ่มแบบกว้างสุด ข้อความจึงไม่เปลี่ยนตอนแตะ ↻)
        const free = p => wide - HEAD - head.spacing - (can ? p + head.spacing : 0)
        const digits = String(dateOf(today))
        const x = digits.length * 20 + 7
        const day = slim && weekday(today) === 4 ? 'พฤหัสฯ' : DAYS[weekday(today)]
        const x2 = x + ink(day, 17) * 0.95 + 6
        const brief = MONTHS2[+month.slice(5, 7) - 1]
        const mon = [full, `${brief} ${full.slice(-4)}`].find(m => x2 + ink(m, 14) <= free(slim ? 84 : 92)) || brief
        const art = letters(free(pill), HEAD, [[digits, F.thin(35), INK, -1, -3, 60, 'Left'], [day, F.semi(17), INK, x, 8, 200, 'Left'], [mon, F.plain(14), GRAY, x2, 10, 200, 'Left']])
        if (art) {
          const s = box(head, free(pill), HEAD)
          s.backgroundImage = art
          s.addSpacer(1)
        } else {
          text(head, `${day} ${digits} ${mon}`, F.semi(17), INK)
          head.addSpacer()
        }
      } else if (oldAt) text(head, heights[4] < 330 ? oldText(!slim) : `${MONTHS2[+month.slice(5, 7) - 1]} ${full.slice(-4)} · ${oldText(false)}`, F.plain(12), echo ? RED : GRAY) // ขนาดใหญ่ไม่มีเลขวันที่ข้างล่าง ต้องบอกเดือนตรงนี้
      else text(head, can && (wide < 300 || (wide < 330 && chars(full) > 11)) ? `${MONTHS2[+month.slice(5, 7) - 1]} ${full.slice(-4)}` : full, F.semi(18), INK)
      if (!tall) head.addSpacer()
      if (can) {
        const b = box(head, pill, HEAD)
        rise(b, right - 11 - pill, y, pill, HEAD, HEAD / 2)
        action(b, 'อัปเดตงานล่าสุด', 'refresh')
        say(b, oldAt ? 'ลองใหม่ ↻' : lag ? 'รอส่ง ↻' : echo ? `✓ ${clock(echo, slim ? 16 : 19)}` : `↻ ${clock(data.at)}`, F.semi(13), oldAt || lag ? BLUE : echo ? GREEN : GRAY)
      }
      const add = box(head, HEAD, HEAD)
      rise(add, right, y, HEAD, HEAD, HEAD / 2)
      add.url = page(today, true)
      say(add, '+', F.plain(tall ? 24 : 21), HOT)
      y += HEAD + SPACE

      // ข้อความในรูป (ชื่อวันในปฏิทิน และวันที่บนสุด) = พื้นหลังของกล่องขนาดตายตัวกล่องเดียว ไม่ใช้ addImage: ไอโฟนเติมช่องว่าง 8 ไว้ท้ายรูปที่วางตรงๆ
      // กว้างเกินขอบ แล้วดันตัวหนังสือทั้ง widget ไปทางซ้าย 4 (วัดจากภาพหน้าจอเครื่องจริง 28/12/2569: เงาอยู่ถูกที่ ตัวหนังสือเลื่อน)
      const strip = []
      let deep = SPACE
      if (tall) for (const r of p.rows) if (r.label && r.day === today) r.label = r.label.replace(dayLabel(today), 'วันนี้') // วันที่อยู่บนสุดแล้ว

      const cw = wide / 7
      if (lines) {
        strip.push(...DAYS2.map((s, i) => [s, F.semi(tall ? 12 : 11), i % 6 ? GRAY : BLUE, i * cw, deep + (tall ? 8 : 4), cw, 'Center']))
        deep += TOP
      }
      const art = strip.length ? letters(wide, deep, strip) : null
      if (art) {
        const s = box(left, wide, deep)
        s.backgroundImage = art
        s.addSpacer(1)
      } else {
        left.addSpacer(SPACE)
        if (lines) line(left, TOP, DAYS2.join('          '), F.semi(11), GRAY)
      }
      if (lines) {
        // ปฏิทิน: วันละ 2 ชิ้น (กล่อง + เลข) แตะได้ทุกวัน — จุดสีเป็นรูปพื้นหลังของช่อง จึงไม่เพิ่มชิ้นส่วนแม้มีงานทุกวัน
        sink(null, EDGES, y, wide, CAL + lines * cell, tall ? 20 : 14)
        const roomy = tall && cell >= 32 // ช่องวันสูงพอสำหรับเลขใหญ่ + จุดใหญ่
        for (let i = 0; i < lines; i++) {
          const row = box(left, 0, cell)
          for (let k = 0; k < 7; k++) {
            const day = addDays(first, (best.v[0] + i) * 7 + k)
            const inMonth = day.slice(0, 7) === month
            const now1 = day === today
            const c = box(row, cw, cell)
            c.url = page(day)
            // จุดสีใต้เลข (สูงสุด 3 ; เสร็จแล้ว/นอกเดือน = จาง) ; วันนี้ = แผ่นนูน (+ แผ่นบางในช่องเอง เผื่อไอคอนแบบใส)
            const dots = openOf(day).concat((byDay.get(day) || []).filter(j => j.done)).slice(0, 3) // งานที่ยังไม่เสร็จก่อน
            const size = roomy ? 5 : 4
            const top = Math.floor(cell / 2 + (roomy ? 10.5 : cell >= 28 ? 8.5 : 6.5))
            const x = (cw - dots.length * (size + 2.5) + 2.5) / 2
            const face = [Math.min(cw - 4, 36), Math.min(42, cell - (tall ? 0 : 1))]
            const shapes = now1 ? [[(cw - face[0]) / 2, (cell - face[1]) / 2, face[0], face[1], tall ? 11 : 8, '#FFFFFF', 0.3]] : []
            dots.forEach((j, n) => shapes.push([x + n * (size + 2.5), top, size, size, size / 2, HUES[j.color].hex, j.done || !inMonth ? 0.4 : 1]))
            const image = shapes.length ? picture(cw, cell, shapes) : null
            if (image) c.backgroundImage = image
            if (now1) rise(null, EDGES + k * cw + (cw - face[0]) / 2, y + TOP + i * cell + (cell - face[1]) / 2, face[0], face[1], tall ? 11 : 8)
            const t = say(c, String(dateOf(day)), (now1 ? F.bold : F.plain)(roomy ? (heights[1] > 311 ? 17 : 14) : cell >= 28 ? 14 : 12), now1 ? HOT : INK)
            if (!inMonth) t.textOpacity = 0.4
          }
        }
        y += CAL + lines * cell + SPACE
        left.addSpacer(CAL - TOP + (wideBox ? 0 : SPACE))
      }
      if (wideBox) {
        const used = HEAD + CAL + lines * cell + SPACE
        if (room > used) left.addSpacer(room - used)
        outer.addSpacer(14)
        const side = box(outer, 0, 0, true)
        drawRows(side, p, true, 0, 0, wide)
        if (spare > 0) side.addSpacer(spare)
        return done()
      }
      if (none) nothing(PAD + room - y, y)
      else {
        if (tall) spare = stretch(listed, spare, 6)
        drawRows(w, p, true, EDGES, y, wide)
        if (spare > 0) w.addSpacer(spare)
      }
      return done()
    }

    /** แบบสำรอง 1 (รายการล้วน) และ 5 (ปฏิทินพื้นสี) — พิสูจน์แล้วบนเครื่องจริง ห้ามทำให้หนักขึ้น */
    function plainBig() {
      const HEAD = tall ? 34 : 28
      const SPACE = tall ? 10 : 8
      const ROW = tall ? (calm ? 34 : 47) : 24
      const NAMES = tall ? 20 : 15
      const CAL = NAMES + 12 // หัวตาราง + ขอบบนล่าง 12
      const MIN = tall ? 36 : 23
      const MAX = tall ? 62 : wideBox ? 48 : 38
      const under = room - HEAD - SPACE // ที่ใต้หัวเดือน
      const p = plan(groups, wideBox ? room : under - CAL - weeks * MIN - SPACE, ROW, false)
      const none = tall && !p.rows.some(r => r.job) // ไม่มีงานเลย = แผ่นข้อความ สูงอย่างน้อย 104
      const cell = Math.min(MAX, Math.max(MIN, Math.floor((under - CAL - (wideBox ? 0 : (none ? 104 : p.height) + SPACE)) / weeks)))

      const head = box(left, 0, HEAD)
      say(head, oldAt && wide < 330 ? `${MONTHS2[+month.slice(5, 7) - 1]} ${full.slice(-4)}` : full, F.bold(tall ? 21 : 17), INK)
      head.addSpacer()
      if (oldAt) { say(head, oldText(false), F.plain(11), echo ? RED : GRAY); head.addSpacer(8) }
      addButton(head, 0, HEAD)
      left.addSpacer(SPACE)
      if (!calm) {
        const rest = room - HEAD - SPACE
        fill(left, plan(groups, rest, ROW, false), rest, ROW, true, '')
        return w
      }
      const RADIUS = tall ? 12 : 9
      const cw = Math.floor((heights[4] - 2 * EDGES - 18) / 7) // เผื่อช่องว่างสองข้าง (หดได้ไม่ต่ำกว่า 8)
      const top = NAMES + 8
      const panel = box(left, 0, CAL + weeks * cell)
      skin(panel, 16)
      panel.addSpacer()
      const grid = box(panel, 7 * cw, CAL + weeks * cell, true)
      const names = box(grid, 7 * cw, top)
      DAYS2.forEach((s, i) => say(box(names, cw, top), s, F.semi(tall ? 13 : 11), i === 0 ? RED : GRAY))
      for (let i = 0; i < weeks; i++) {
        const row = box(grid, 7 * cw, cell)
        for (let k = 0; k < 7; k++) {
          const day = addDays(first, i * 7 + k)
          const inMonth = day.slice(0, 7) === month
          const c = box(row, cw, cell)
          c.url = page(day)
          // วันนี้มีขอบ · มีงาน = พื้นสีของงานแรกที่ยังไม่เสร็จ
          if (day === today) skin(c, RADIUS, PRESS, EDGE)
          const list = byDay.get(day)
          if (list) {
            const j = list.find(x => !x.done) || list[0]
            c.backgroundColor = j.done || !inMonth ? HUES[j.color].tint(0.14, 0.12) : HUES[j.color].tint(0.34, 0.3)
            c.cornerRadius = RADIUS
          }
          const t = say(c, String(dateOf(day)), F.bold(tall && cell >= 34 ? (heights[1] > 311 ? 17 : 14) : cell >= 28 ? 14 : 12), day === today ? BLUE : k === 0 ? RED : INK)
          if (!inMonth) t.textOpacity = 0.42
        }
      }
      grid.addSpacer(CAL - top)
      panel.addSpacer()

      w.addSpacer(SPACE)
      const space = room - HEAD - 2 * SPACE - CAL - weeks * cell
      if (none) nothing(space)
      else if (tall) fill(w, p, space, ROW, true, '')
      else {
        drawPlan(w, p, ROW, true, '')
        if (space > p.height) w.addSpacer(space - p.height)
      }
      return w
    }
  }

  // ----- กลาง: ซ้าย = วันนี้ + ปุ่มเพิ่มงาน · ขวา = งานวันนี้ แล้วต่อด้วยวันถัดไป -----
  if (family === 'medium') {
    const outer = box(w, 0, room)
    const left = box(outer, 98, room, true)
    rise(left, EDGES, PAD, 98, room, 20)
    if (level) skin(left, 18)
    const free = room - 18 - 44 - 17 - 28 - 8 // วัน 18 · เลขวันที่ 44 · เดือน 17 · ปุ่ม 28 · ขอบล่าง 8
    const side = Math.max(0, Math.floor(free / 2))
    left.addSpacer(side)
    for (const [s, font, color, h] of [
      [`วัน${DAYS[weekday(today)]}`, soft ? F.semi(13) : F.bold(13), soft ? INK : weekday(today) === 0 ? RED : BLUE, 18],
      [String(dateOf(today)), soft ? F.thin(36) : F.bold(36), INK, 44],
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
    addButton(foot, 82, 28, EDGES + 8, PAD + room - 36)
    foot.addSpacer(8)
    left.addSpacer(8)

    outer.addSpacer(10)
    const right = box(outer, 0, room, true)
    const groups = showToday.length ? [{ label: soft && note ? 'วันนี้' : '', day: today, jobs: showToday }, ...nextGroups]
      : [{ label: noneText, day: today, jobs: [] }, ...(nextGroups.length ? nextGroups : [EMPTY])]
    const where = [EDGES + 108, PAD, across - 2 * EDGES - 108]
    if (!drawDense(right, groups, room, 36, true, oldText(true), ...where)) fill(right, plan(groups, room, 36, !!oldAt), room, 36, true, oldText(true), ...where)
    return done()
  }

  // ----- เล็ก: วันนี้ + 2 งาน (แตะตรงไหนก็เปิดวันนี้) -----
  const HEAD = 34
  const head = box(w, 0, HEAD)
  say(head, String(dateOf(today)), soft ? F.thin(28) : F.bold(28), INK)
  head.addSpacer(7)
  const side = box(head, 0, 0, true)
  line(side, 18, `วัน${DAYS[weekday(today)].replace('บดี', '')}`, /* จอเล็ก: 'วันพฤหัส' */ soft ? F.semi(13) : F.bold(13), soft ? INK : weekday(today) === 0 ? RED : BLUE)
  line(side, 15, `${MONTHS2[+today.slice(5, 7) - 1]} ${+today.slice(0, 4) + 543}`, F.plain(11), GRAY)
  const soon = nextGroups.slice(0, 1).map(g => ({ ...g, brief: g.day === addDays(today, 1) ? 'พรุ่งนี้' : short(g.day) })) // จอแคบ: 'พรุ่งนี้ มี 3 งาน' / '28 ธ.ค. มี 3 งาน'
  const groups = showToday.length ? [{ label: '', day: today, jobs: showToday }, ...(showToday.length === 1 ? soon : [])]
    : [{ label: noneText, day: today, jobs: [] }, ...(soon.length ? soon : [EMPTY])]
  const space = room - HEAD - 6
  w.addSpacer(6)
  const where = [EDGES, PAD + HEAD + 6, across - 2 * EDGES]
  if (!drawDense(w, groups, space, 34, false, oldText(false), ...where)) fill(w, plan(groups, space, 34, !!oldAt), space, 34, false, oldText(false), ...where)
  return done()
})
