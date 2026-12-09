// ชุดทดสอบเรนเดอร์หน้าแขกจริง (react-dom/server รอจนก้อนที่โหลดแยกครบ) — บอสสั่ง 06/12/2569:
//   1) ค้นชื่อแล้วขึ้นโต๊ะ → กรอบสีแดงรอบโต๊ะในแผนที่ + ป้ายแดง "โต๊ะของคุณ" ; หน้าหลังร้าน (ไม่ส่ง highlightTone) หน้าตาเดิม
//   2) ต้องขึ้นว่ามีใครนั่งโต๊ะร่วมกับเรา → "เพื่อนร่วมโต๊ะ (N)" + ชื่อสั้น + "และอีก N รายชื่อ" เมื่อเกิน 12 ชื่อ
//   3) ลิงก์หาโต๊ะมีเฉพาะภาษาไทย → ทุกหน้า/ทุกสถานะ/ฟอร์ม/แผนที่ ไม่มีคำภาษาอังกฤษที่แขกเห็น และไม่แสดงช่อง *_en ของงาน
// 08/12/2569 บอสสั่ง "ผังของแขกให้โชว์เป็น 3D เท่านั้นครับ ไม่ต้องมีปุ่มกดเปลี่ยนรูปแบบ" → หน้าแขกจากเซิร์ฟเวอร์มีโครงกล่องผัง 3 มิติ
//   (data-guest-map="wait" — เลือก 3 มิติ/2 มิติหลังเปิดในเบราว์เซอร์) ไม่มีผัง 2 มิติใน HTML แล้ว ; ผัง 2 มิติสำรอง (GuestMap) ตรวจด้วยการเรนเดอร์ตรง
//   ทุกหน้าห้ามมีปุ่ม "ดู 3 มิติ" / ปุ่มสลับแบบผัง
// ไม่แตะเน็ต/ฐานข้อมูล — ข้อมูลงานเป็นข้อมูลสมมติที่ผ่านตัวอ่านคำตอบ (parse.ts) แบบเดียวกับของจริง
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

// คำละตินที่ยอมให้แขกเห็น — ไม่มีแล้ว (ไวไฟ / คิวอาร์โค้ด / ไลน์ / จาวาสคริปต์ เป็นภาษาไทย) ; ตัวอักษรเดี่ยว (A, A+, รหัสโต๊ะ A1) ไม่นับเป็นคำ
const ALLOWED = []
// ข้อความภาษาอังกฤษในข้อมูลสมมติ (ช่อง *_en ของงาน) — ต้องไม่โผล่ในหน้าแขกเลย
const EN_DATA = ['Pla', 'Tonkla', 'Welcome friends', 'Dinner served', 'Bride table', 'Near stage', 'Ladies room', 'Main hall', 'Lucky table']

export default async function (t) {
  installTsxHooks()
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToPipeableStream } = req('react-dom/server')
  const h = React.createElement

  /** เรนเดอร์จนทุก Suspense/lazy เสร็จ (เหมือนผู้ใช้เห็นหลังโหลดครบ) */
  function render(el) {
    return new Promise((resolve, reject) => {
      // เก็บเป็นไบต์แล้วถอดรหัสทีเดียว (ถอดทีละก้อนจะตัดอักษรไทย 3 ไบต์ที่คร่อมรอยต่อ)
      // + ตัดไบต์ 0 ทิ้ง: react-dom/server.node 18.3.1 ส่งบัฟเฟอร์ 2 KB ทั้งก้อนเมื่ออักษรหลายไบต์ล้นท้ายบัฟเฟอร์ (writeStringChunk)
      //   ไบต์ที่ยังไม่ได้เขียนเป็น 0 แทรกกลางคำไทย — เฉพาะตัวเรนเดอร์ของชุดทดสอบนี้ (Next.js ใช้ React ของตัวเอง)
      const chunks = []
      const sink = new Writable({
        write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb() },
        final(cb) { resolve(Buffer.concat(chunks).toString('utf8').replace(/\u0000/g, '')); cb() },
      })
      const s = renderToPipeableStream(el, {
        onAllReady() { s.pipe(sink) },
        onShellError: reject,
        onError(err) { reject(err) },
      })
      setTimeout(() => reject(new Error('render timeout')), 10000).unref()
    })
  }

  /** สิ่งที่แขกเห็น/ได้ยิน: ข้อความ + aria-label/title/placeholder/alt */
  function visible(html) {
    const clean = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '')
    const attrs = [...clean.matchAll(/\s(?:aria-label|title|placeholder|alt)="([^"]*)"/g)].map(m => m[1])
    const text = clean.replace(/<[^>]+>/g, ' ')
    return [text, ...attrs].join(' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
  }
  function englishWords(html) {
    let v = visible(html)
    for (const w of ALLOWED) v = v.split(w).join(' ')
    return v.match(/[A-Za-z]{2,}/g) ?? []
  }
  function thaiOnly(html, where) {
    const words = englishWords(html)
    t.eq(words, [], `${where}: มีคำภาษาอังกฤษที่แขกเห็น`)
    t.ok(!/\slang="en"/.test(html), `${where}: มี lang="en"`)
    for (const s of EN_DATA) t.ok(!html.includes(s), `${where}: แสดงช่องภาษาอังกฤษของงาน "${s}"`)
  }
  // ปุ่ม/คำที่หมายถึงการสลับแบบผัง — หน้าแขกต้องไม่มี (ผัง 3 มิติเท่านั้น สำรอง 2 มิติเองเงียบๆ)
  const TOGGLE_WORDS = ['ดู 3 มิติ', 'ดู 2 มิติ', 'แบบ 2 มิติ', 'ผัง 2 มิติ', 'สลับมุมมอง', 'สลับเป็น', 'เปลี่ยนรูปแบบ', 'มุมเอียง']
  function noToggle(html, where) {
    const v = visible(html)
    for (const w of TOGGLE_WORDS) t.ok(!v.includes(w), `${where}: หน้าแขกมี "${w}" (ห้ามมีปุ่มสลับแบบผัง)`)
    t.ok(!/aria-haspopup="dialog"/.test(html), `${where}: หน้าแขกมีปุ่มเปิดกรอบผัง`)
  }
  /** กล่องผัง 3 มิติจากเซิร์ฟเวอร์: โครงรอโหลดขนาดเท่ากล่องจริง + คำแนะนำนิ้วใต้กล่อง */
  function box3d(html, where) {
    t.eq((html.match(/data-guest-map="wait"/g) ?? []).length, 1, `${where}: ต้องมีกล่องผัง 3 มิติ 1 กล่อง`)
    const tag = /<div[^>]*data-guest-map="wait"[^>]*>/.exec(html)?.[0] ?? ''
    t.ok(tag.includes('h-[min(66dvh,620px)]') && tag.includes('min-h-[360px]'), `${where}: กล่องผังต้องสูงตาม MAP3D_BOX: ${tag}`)
    t.ok(visible(html).includes('นิ้วเดียวลากเลื่อนผัง'), `${where}: ไม่มีคำแนะนำใต้ผัง 3 มิติ`)
    t.ok(!html.includes('data-guest-frame'), `${where}: ไม่ควรมีผัง 2 มิติใน HTML (ผัง 3 มิติเท่านั้น)`)
    noToggle(html, where)
  }

  const parse = await t.load('components/seating/guest/parse.ts')
  const T1 = '11111111-1111-4111-8111-111111111111'
  const T2 = '22222222-2222-4222-8222-222222222222'
  const rawEvent = (state = 'ok') => ({
    state,
    shop: { name: 'ในวันสุข อยุธยา', logo_url: null },
    names: { name1: 'ปลา', name2: 'ต้นกล้า', name1_en: 'Pla', name2_en: 'Tonkla' },
    event_date: '2026-12-12',
    start_time: '18:00',
    venue: { name: 'ห้องจัดเลี้ยง', address: 'อยุธยา', map_url: 'https://maps.example/x' },
    welcome: { th: 'ยินดีต้อนรับทุกท่าน', en: 'Welcome friends' },
    announcement: { th: 'อาหารเสิร์ฟ 19:00', en: 'Dinner served at 7pm' },
    schedule: [{ time: '18:00', label: 'เปิดงาน', label_en: 'Dinner served' }],
    wifi: { name: 'งานเรา', pass: '12345678' },
    flags: { lookup: true, rsvp: true, rsvp_open: true, rsvp_deadline: '2026-12-01', en: true, tablemates: true },
    map: {
      room: { w: 40, d: 30 },
      view_rot: 180,
      items: [
        { id: T1, type: 'table', x: 10, y: 10, w: 1.8, h: 1.8, rot: 0, shape: 'round', code: 'A1', name: 'โต๊ะโชคดี', name_en: 'Lucky table', hint: 'ใกล้เวที', hint_en: 'Near stage', seats: 10 },
        { id: T2, type: 'table', x: 14, y: 10, w: 1.8, h: 1.8, rot: 0, shape: 'round', code: 'A2', seats: 10 },
        { id: '33333333-3333-4333-8333-333333333333', type: 'entrance', x: 20, y: 29, w: 3, h: 1, rot: 0, main: true },
        { id: '44444444-4444-4444-8444-444444444444', type: 'restroom', x: 35, y: 5, w: 3, h: 3, rot: 0, label: 'ห้องน้ำหญิง', label_en: 'Ladies room' },
        { id: '55555555-5555-4555-8555-555555555555', type: 'zone', x: 12, y: 12, w: 16, h: 12, rot: 0, label: 'โถงกลาง', label_en: 'Main hall' },
      ],
    },
  })
  const ev = parse.parsePubEvent(rawEvent())
  const mates14 = Array.from({ length: 12 }, (_, i) => `เพื่อน${String(14 - i).padStart(2, '0')}`)
  const party = parse.parsePubParty({
    name: 'นาย สมชาย ใจดี', nickname: 'ชาย', side: 'groom', group: 'เพื่อนที่ทำงาน', size: 2,
    table: { id: T1, code: 'A1', title: 'โต๊ะโชคดี', title_en: 'Bride table', hint: 'ใกล้เวที', hint_en: 'Near stage', seats: 10, free: 2 },
    tablemates: mates14, tablemates_total: 14,
    invited: { adults: 2, kids: 0 }, checked_in: true,
    rsvp: { status: 'yes', adults: 2, kids: 0, no_pork: false, vegetarian: false, allergy: null, message: null, answered_at: '2026-12-01T05:00:00Z' },
    rsvp_editable: true, rsvp_allow_more: false,
  })

  t.test('ตัวอ่านคำตอบทิ้งช่องภาษาอังกฤษ + อ่านจำนวนเพื่อนร่วมโต๊ะ (tablemates_total)', () => {
    t.eq([ev.names.name1_en, ev.names.name2_en, ev.welcome.en, ev.announcement.en, ev.schedule[0].label_en, ev.flags.en], [null, null, null, null, null, false])
    t.ok(ev.map.items.every(i => !('label_en' in i) && !('name_en' in i) && !('hint_en' in i)), 'ของในผังยังมีช่อง *_en')
    t.eq([party.table.title_en, party.table.hint_en], [null, null])
    t.eq([party.tablemates.length, party.tablemates_total], [12, 14])
    const s = parse.parsePubSearch({ state: 'ok', results: [{ name: 'ก', side: 'both', size: 1, table: null, tablemates: ['ข'], tablemates_total: 'x' }] })
    t.eq(s.results[0].tablemates_total, 1, 'จำนวนผิดรูปแบบ = เท่าจำนวนรายชื่อ')
    const off = parse.parsePubSearch({ state: 'ok', results: [{ name: 'ก', side: 'both', size: 1, table: null }] })
    t.ok(!('tablemates' in off.results[0]) && !('tablemates_total' in off.results[0]), 'เจ้าภาพปิดแล้วยังมีเพื่อนร่วมโต๊ะ')
  })

  const { default: GuestApp } = await t.load('components/seating/guest/GuestApp.tsx')
  const SLUG = '0123456789abcdef0123456789abcdef'
  const TOKEN = 'fedcba9876543210fedcba9876543210'

  t.test('ลิงก์ส่วนตัว: เพื่อนร่วมโต๊ะ (14) + 12 ชื่อเรียงตามชื่อ + "และอีก 2 รายชื่อ" ; กรอบแดงรอบโต๊ะ A1 ; ไทยล้วน', async () => {
    const html = await render(h(GuestApp, { slug: SLUG, mode: 'party', initial: ev, logoUrl: null, token: TOKEN, initialParty: party }))
    const v = visible(html)
    t.ok(v.includes('เพื่อนร่วมโต๊ะ (14)'), 'ไม่มีหัวข้อ "เพื่อนร่วมโต๊ะ (14)"')
    t.ok(v.includes('และอีก 2 รายชื่อ'), 'ไม่มี "และอีก 2 รายชื่อ"')
    const order = [...html.matchAll(/>(เพื่อน\d\d)</g)].map(m => m[1])
    t.eq(order, [...mates14].sort((a, b) => a.localeCompare(b, 'th')), 'ชื่อเพื่อนร่วมโต๊ะไม่เรียงตามชื่อ')
    box3d(html, 'ลิงก์ส่วนตัว')
    t.ok(v.includes('โต๊ะของคุณ'), 'ไม่มีป้าย "โต๊ะของคุณ"')
    // ผัง 2 มิติสำรอง (เครื่องที่ใช้ 3 มิติไม่ได้): กรอบแดงรอบโต๊ะ A1 + หมุดทางเข้า + ไม่มีปุ่ม "ดู 3 มิติ"
    const { default: GuestMap } = await t.load('components/seating/guest/GuestMap.tsx')
    const flat = await render(h(GuestMap, { map: ev.map, highlightId: T1, landmark: null, ariaLabel: 'ผังสถานที่จัดงาน' }))
    t.ok(/<rect[^>]*data-guest-frame=""[^>]*>/.test(flat) && /<rect[^>]*data-guest-frame=""[^>]*stroke:#DC2626/.test(flat), 'ผัง 2 มิติสำรอง: ไม่มีกรอบแดงรอบโต๊ะ')
    t.eq((flat.match(/data-guest-frame/g) ?? []).length, 1, 'ผัง 2 มิติสำรอง: กรอบแดงต้องมี 1 กรอบ (โต๊ะของแขก)')
    t.ok(visible(flat).includes('โต๊ะของคุณ') && visible(flat).includes('ทางเข้า'), 'ผัง 2 มิติสำรอง: ไม่มีป้าย "โต๊ะของคุณ" / หมุด "ทางเข้า"')
    noToggle(flat, 'ผัง 2 มิติสำรอง')
    thaiOnly(flat, 'ผัง 2 มิติสำรอง')
    t.ok(v.includes('วันเสาร์ที่ 12 ธ.ค. 2569'), 'วันงานต้องเป็น พ.ศ.')
    t.ok(v.includes('ตอบได้ถึง 01/12/2569'), 'วันปิดตอบรับต้องเป็น พ.ศ.')
    t.ok(v.includes('ปลา & ต้นกล้า'), 'ชื่อบ่าวสาวภาษาไทย')
    t.ok(!/glow|drop-shadow|animate-|filter=/.test(html), 'กรอบ/ป้ายต้องเรียบ ไม่มีเงา/เรืองแสง/แอนิเมชัน')
    thaiOnly(html, 'ลิงก์ส่วนตัว')
  })

  t.test('fix-14 เลขที่นั่ง: "ที่นั่งของคุณ 5–6" + รูปโต๊ะเก้าอี้แดงพร้อมเลข + เก้าอี้แดงในแผนที่ ; ไม่มีเลขของคนอื่น ; ไทยล้วน', async () => {
    const seated = parse.parsePubParty({
      ...JSON.parse(JSON.stringify(party)), table: { id: T1, code: 'A1', title: 'โต๊ะโชคดี', title_en: null, hint: null, hint_en: null, seats: 10, free: 2 },
      chairs: [{ key: 'r6', label: '6' }, { key: 'r5', label: '5' }, { key: 'zz', label: '9' }, { key: 'r7', label: 'ยาวเกินแปดตัวอักษร' }],
    })
    t.eq(seated.chairs, [{ key: 'r6', label: '6' }, { key: 'r5', label: '5' }], 'ตัวอ่านคำตอบต้องทิ้งรหัสเก้าอี้/เลขที่ผิดรูปแบบ')
    // fix-18 (09/12/2569): เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว — ชื่อว่าง/เก้าอี้ผิดรูปแบบทิ้ง ; ไม่เหลือเก้าอี้ = ทิ้งทั้งคน ; ไม่มีคีย์ = ไม่มี
    const withMates = parse.parsePubParty({ ...JSON.parse(JSON.stringify(party)), mates: [
      { n: 'สมชาย', c: [{ key: 'r1', label: '1' }, { key: 'x!', label: '2' }] }, { n: '', c: [{ key: 'r2', label: '2' }] },
      { n: 'มานี', c: [{ key: 'zz', label: '3' }] }, { n: 'ต่าย', c: 'r4' }, 'ผิด',
    ] })
    t.eq(withMates.mates, [{ name: 'สมชาย', chairs: [{ key: 'r1', label: '1' }] }], 'ตัวอ่าน mates')
    t.ok(!('mates' in seated), 'ไม่มีคีย์ mates = ไม่มี')
    const html = await render(h(GuestApp, { slug: SLUG, mode: 'party', initial: ev, logoUrl: null, token: TOKEN, initialParty: seated }))
    const v = visible(html)
    t.ok(v.includes('ที่นั่งของคุณ') && v.includes('5–6'), 'ไม่มี "ที่นั่งของคุณ 5–6"')
    t.ok(v.includes('เก้าอี้สีแดง = ที่นั่งของคุณ'), 'ไม่มีคำอธิบายเก้าอี้สีแดง')
    // หน้าจากเซิร์ฟเวอร์: รูปโต๊ะ (2 ตัว) ; ผังเป็นกล่อง 3 มิติ (เก้าอี้แดงในผัง 3 มิติตรวจใน map3d.test.mjs)
    const red = html.match(/<g data-chair-key="r[56]"><circle[^>]*fill:#DC2626/g) ?? []
    t.eq(red.length, 2, 'เก้าอี้ของแขกต้องเป็นสีแดงในรูปโต๊ะ (2 ตัว)')
    t.ok(!/data-chair-key="r[1-47-9]0?"><circle[^>]*fill:#DC2626/.test(html), 'เก้าอี้ของคนอื่นต้องไม่เป็นสีแดง')
    box3d(html, 'ลิงก์ส่วนตัว (เลขที่นั่ง)')
    const { default: GuestMap } = await t.load('components/seating/guest/GuestMap.tsx')
    const flat = await render(h(GuestMap, { map: ev.map, highlightId: T1, landmark: null, ariaLabel: 'ผัง', chairs: seated.chairs }))
    const redMap = flat.match(/<g data-chair-key="r[56]"><circle[^>]*fill:#DC2626/g) ?? []
    t.eq(redMap.length, 2, 'ผัง 2 มิติสำรอง: เก้าอี้ของแขกต้องเป็นสีแดง (2 ตัว)')
    t.ok(!/data-chair-key="r[1-47-9]0?"><circle[^>]*fill:#DC2626/.test(flat), 'ผัง 2 มิติสำรอง: เก้าอี้ของคนอื่นต้องไม่เป็นสีแดง')
    thaiOnly(html, 'ลิงก์ส่วนตัว (เลขที่นั่ง)')
    const plain = visible(await render(h(GuestApp, { slug: SLUG, mode: 'party', initial: ev, logoUrl: null, token: TOKEN, initialParty: party })))
    t.ok(!plain.includes('ที่นั่งของคุณ'), 'กลุ่มที่ยังไม่เลือกที่นั่ง ต้องไม่มีบรรทัดที่นั่ง')
  })

  t.test('ไม่มีเพื่อนร่วมโต๊ะ = "เพื่อนร่วมโต๊ะ (0)" + บอกว่ายังไม่มีใคร ; เจ้าภาพปิด = ไม่มีส่วนนี้', async () => {
    const alone = { ...party, tablemates: [], tablemates_total: 0 }
    const v1 = visible(await render(h(GuestApp, { slug: SLUG, mode: 'party', initial: ev, logoUrl: null, token: TOKEN, initialParty: alone })))
    t.ok(v1.includes('เพื่อนร่วมโต๊ะ (0)') && v1.includes('ยังไม่มีแขกคนอื่นที่โต๊ะนี้'), 'ไม่บอกว่ายังไม่มีเพื่อนร่วมโต๊ะ')
    const off = { ...party }
    delete off.tablemates
    delete off.tablemates_total
    const v2 = visible(await render(h(GuestApp, { slug: SLUG, mode: 'party', initial: ev, logoUrl: null, token: TOKEN, initialParty: off })))
    t.ok(!v2.includes('เพื่อนร่วมโต๊ะ'), 'เจ้าภาพปิดแล้วยังแสดงเพื่อนร่วมโต๊ะ')
  })

  t.test('ทุกโหมด/สถานะของหน้าแขกเป็นภาษาไทยล้วน', async () => {
    const cases = [
      ['หน้าค้นหา', { mode: 'event', initial: ev }],
      ['QR โต๊ะ', { mode: 'table', initial: ev, tableId: T1 }],
      ['QR โต๊ะที่ไม่พบ', { mode: 'table', initial: ev, tableId: '99999999-9999-4999-8999-999999999999' }],
      ['ตอบรับแบบเปิด', { mode: 'rsvp', initial: ev }],
      ['ลิงก์ส่วนตัวใช้ไม่ได้', { mode: 'party', initial: ev, token: TOKEN, initialParty: null }],
      ['ยังไม่เปิด', { mode: 'event', initial: parse.parsePubEvent(rawEvent('draft')) }],
      ['จบแล้ว', { mode: 'event', initial: parse.parsePubEvent(rawEvent('closed')) }],
      ['ไม่พบงาน', { mode: 'event', initial: parse.parsePubEvent({ state: 'not_found', shop: { name: 'ร้าน' } }) }],
      ['เชื่อมต่อไม่ได้', { mode: 'event', initial: null }],
    ]
    for (const [name, props] of cases) {
      const html = await render(h(GuestApp, { slug: SLUG, logoUrl: null, ...props }))
      thaiOnly(html, name)
      noToggle(html, name)
      if (name === 'หน้าค้นหา') box3d(html, name)
      if (name === 'จบแล้ว') t.ok(visible(html).includes('12/12/2569'), 'จบแล้ว: วันที่ต้องเป็น พ.ศ.')
      if (name === 'QR โต๊ะ') {
        t.ok(visible(html).includes('คุณอยู่ที่โต๊ะ A1'), 'QR โต๊ะ: ต้องมีหัวข้อ')
        box3d(html, name)
        const { default: GuestMap } = await t.load('components/seating/guest/GuestMap.tsx')
        const flat = await render(h(GuestMap, { map: ev.map, highlightId: T1, highlightLabel: 'โต๊ะ A1', landmark: 'restroom', ariaLabel: 'ผัง' }))
        t.ok(flat.includes('data-guest-frame') && visible(flat).includes('โต๊ะ A1'), 'QR โต๊ะ (ผัง 2 มิติสำรอง): ต้องมีกรอบแดง + ป้ายโต๊ะ')
        noToggle(flat, 'QR โต๊ะ (ผัง 2 มิติสำรอง)')
        thaiOnly(flat, 'QR โต๊ะ (ผัง 2 มิติสำรอง)')
      }
    }
  })

  t.test('ฟอร์มตอบรับ / อยู่ตรงไหน / คำบอกทาง / หน้าแจ้งของ /seat เป็นภาษาไทยล้วน', async () => {
    const { default: RsvpForm } = await t.load('components/seating/guest/RsvpForm.tsx')
    thaiOnly(await render(h(RsvpForm, { slug: SLUG, token: TOKEN, party, deadline: '2026-12-01', onSaved() {} })), 'ฟอร์มตอบรับ')
    const { default: OpenRsvpForm } = await t.load('components/seating/guest/OpenRsvpForm.tsx')
    thaiOnly(await render(h(OpenRsvpForm, { slug: SLUG })), 'ฟอร์มตอบรับแบบเปิด')
    const { default: WhereIsBar } = await t.load('components/seating/guest/WhereIsBar.tsx')
    const where = await render(h(WhereIsBar, { items: ev.map.items, value: 'restroom', onChange() {} }))
    t.ok(visible(where).includes('ห้องน้ำ: ห้องน้ำหญิง'), 'อยู่ตรงไหน: ต้องบอกชื่อจุดภาษาไทย')
    thaiOnly(where, 'อยู่ตรงไหน')
    const { default: DirectionBox } = await t.load('components/seating/guest/DirectionBox.tsx')
    const dir = await render(h(DirectionBox, { tableId: T1, items: ev.map.items, hint: 'ใกล้เวที' }))
    t.ok(visible(dir).includes('อยู่ใน โถงกลาง'), 'คำบอกทางต้องเป็นภาษาไทย')
    thaiOnly(dir, 'คำบอกทาง')
    for (const rel of ['app/seat/page.tsx', 'app/seat/error.tsx', 'app/seat/[slug]/loading.tsx']) {
      const { default: Page } = await t.load(rel)
      thaiOnly(await render(h(Page, { error: Object.assign(new Error('x'), { digest: '123' }), reset() {} })), rel)
    }
    // pageKit.tsx (ระบบยังไม่พร้อม) โหลดใน Node ไม่ได้ (ใช้ cache ของ React Server) — ข้อความตรวจแบบอ่านไฟล์ใน i18n.test.mjs
  })

  t.test('ข้อมูลสำรองตอนสัญญาณอ่อน (localStorage) เก็บจำนวนเพื่อนร่วมโต๊ะทั้งหมด — "และอีก N รายชื่อ" ไม่หาย ; ของเสียถูกตัดทิ้ง', async () => {
    const { default: useGuestCache } = await t.load('components/seating/guest/useGuestCache.ts')
    const i18n = await t.load('components/seating/guest/i18n.ts')
    const store = new Map()
    const hadWindow = 'window' in globalThis
    const oldWindow = globalThis.window
    globalThis.window = { localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) } }
    try {
      let got = null
      let bad = null
      function Probe() {
        const c = useGuestCache(SLUG)
        c.saveResult(party)
        got = c.load().result
        store.set(`seat:${SLUG}`, JSON.stringify({ result: { ...party, tablemates: 'x', tablemates_total: 'y' } }))
        bad = c.load().result
        return null
      }
      await render(h(Probe))
      t.eq([got.tablemates.length, got.tablemates_total], [12, 14])
      const view = i18n.tablematesView(got.tablemates, got.tablemates_total)
      t.eq([view.total, view.more], [14, 2], 'ใช้ข้อมูลสำรองแล้วต้องยังขึ้น เพื่อนร่วมโต๊ะ (14) + และอีก 2 รายชื่อ')
      t.ok(bad && bad.name === party.name && !('tablemates' in bad) && !('tablemates_total' in bad), 'ข้อมูลสำรองผิดรูปแบบต้องตัดช่องนั้นทิ้ง')
      const { default: ResultCard } = await t.load('components/seating/guest/ResultCard.tsx')
      const html = await render(h(ResultCard, { result: got, items: ev.map.items, shareUrl: 'https://x.example/', shareTitle: 'โต๊ะ', onRefresh() {}, refreshing: false, updatedText: '' }))
      t.ok(visible(html).includes('เพื่อนร่วมโต๊ะ (14)') && visible(html).includes('และอีก 2 รายชื่อ'), 'การ์ดผลจากข้อมูลสำรองต้องมี (14) และ "และอีก 2 รายชื่อ"')
    } finally {
      if (hadWindow) globalThis.window = oldWindow
      else delete globalThis.window
    }
  })

  t.test('แผนที่หลังร้าน (ไม่ส่ง highlightTone) หน้าตาเดิม: วงสีร้าน ไม่มีกรอบแดง', async () => {
    const { default: LayoutSvg } = await t.load('components/seating/map/LayoutSvg.tsx')
    const staff = await render(h(LayoutSvg, { publicMap: ev.map, highlightId: T1, ariaLabel: 'ผัง' }))
    t.ok(!staff.includes('data-guest-frame') && !staff.includes('#DC2626'), 'หน้าหลังร้านไม่ควรมีกรอบแดง')
    t.ok(staff.includes('rgb(var(--c-brand-600))'), 'หน้าหลังร้านต้องเน้นด้วยสีร้านเหมือนเดิม')
    const guest = await render(h(LayoutSvg, { publicMap: ev.map, highlightId: T1, highlightTone: 'red', ariaLabel: 'ผัง' }))
    t.eq((guest.match(/data-guest-frame/g) ?? []).length, 1)
    const frame = /<rect[^>]*data-guest-frame=""[^>]*>/.exec(guest)?.[0] ?? ''
    t.ok(frame.includes('stroke-width="4"') && frame.includes('vector-effect="non-scaling-stroke"') && frame.includes('stroke:#DC2626'), `กรอบแดงหนา 4px ไม่ย่อตามซูม: ${frame}`)
    t.ok(/<rect[^>]*fill:#DC2626/.test(guest), 'ป้าย "โต๊ะของคุณ" ต้องเป็นสีแดง')
    t.ok(!/data-guest-frame/.test(staff), 'หน้าหลังร้านไม่มีกรอบแดง')
  })
}
