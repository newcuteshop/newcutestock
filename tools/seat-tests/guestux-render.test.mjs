// ===== แท็บแขก (ทำใหม่ 08/12/2569 — บอส: "การจัดแขกลงโต๊ะต้องง่ายและสะดวก สถานะต่างๆชัดเจนไม่งง") =====
// เรนเดอร์ของจริง (react-dom/server) ด้วยข้อมูลสมมติ — ไม่แตะเน็ต/ฐานข้อมูล
// ตรวจ: การ์ดสรุป = ตัวกรอง (ตัวเลขตรง + การ์ดที่เลือกอยู่กดค้าง) · ตัวกรองแบ่งกลุ่ม ไม่มีแถบเลื่อนแนวนอน
//       แถวรายชื่อ: ปุ่มส้ม "เลือกโต๊ะ" / ป้ายโต๊ะสีโซน · ตอบรับมีไอคอน+ข้อความ · ความสำคัญเป็นป้าย ไม่ใช่ข้อความหมายเหตุ
//       หน้าต่างเลือกโต๊ะ: "ทั้งกลุ่ม (N คน)" · แนะนำ (ตามไฟล์/กลุ่มเดียวกัน) · แบ่งโซน · ที่ว่าง/ไม่พอ · งานล็อก = กดไม่ได้
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

export default async function (t) {
  installTsxHooks()
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToPipeableStream } = req('react-dom/server')
  const h = React.createElement

  function render(el) {
    return new Promise((resolve, reject) => {
      const chunks = []
      const sink = new Writable({
        write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb() },
        final(cb) { resolve(Buffer.concat(chunks).toString('utf8').replace(/\u0000/g, '')); cb() },
      })
      const s = renderToPipeableStream(el, { onAllReady() { s.pipe(sink) }, onShellError: reject, onError(err) { reject(err) } })
      setTimeout(() => reject(new Error('render timeout')), 10000).unref()
    })
  }
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')

  const { SeatEventContext } = await t.load('components/seating/store/EventStore.tsx')
  const { default: RsvpSummary } = await t.load('components/seating/guests/RsvpSummary.tsx')
  const { default: FilterBar } = await t.load('components/seating/guests/FilterBar.tsx')
  const { default: GuestList } = await t.load('components/seating/guests/GuestList.tsx')
  const { default: TablePicker } = await t.load('components/seating/guests/TablePicker.tsx')
  const { tableInfoOf } = await t.load('components/seating/guests/TableButton.tsx')
  const ux = await t.load('components/seating/guests/guestUx.ts')

  const tbl = (id, code, x, seats = 10) => ({ id, type: 'table', x, y: 5, w: 1.8, h: 1.8, rot: 0, shape: 'round', code, seats })
  const items = [tbl('tA1', 'A1', 3), tbl('tA2', 'A2', 6), tbl('tA3', 'A3', 9), tbl('tB1', 'B1', 14, 8), tbl('tB2', 'B2', 17, 8)]
  const layout = { room: { w: 30, d: 20 }, view_rot: 0, items }
  const info = tableInfoOf(layout)

  let n = 0
  const party = (name, o = {}) => ({
    id: `p${String(++n).padStart(4, '0')}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null,
    adults: 1, kids: 0, members: null, phone: null, line_name: null, note: null,
    vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'import', token: 't', table_id: null, chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const G = 'g-work'
  const parties = [
    party('สมชาย ทดสอบ', { table_id: 'tA1', adults: 2, rsvp: 'yes', rsvp_adults: 2, rsvp_kids: 0, group_id: G, note: 'ความสำคัญ A' }),
    party('สมศรี ทดสอบ', { group_id: G, rsvp: 'yes', rsvp_adults: 3, rsvp_kids: 0, adults: 3, note: 'ความสำคัญ A · โต๊ะในไฟล์ B2' }),
    party('สมปอง ทดสอบ', { group_id: G, note: 'ความสำคัญ B' }),
    party('มานี ไม่มา', { rsvp: 'no', side: 'bride' }),
    party('ปิติ รอตรวจ', { needs_review: true }),
    party('ชูใจ ยังไม่ตอบ', { side: 'bride', kids: 1, nickname: 'ใจ' }),
  ]
  const byId = new Map(parties.map(p => [p.id, p]))
  const groups = [{ id: G, event_id: 'e1', name: 'เพื่อนที่ทำงาน', color: '#3B82F6', sort: 0 }]
  const fills = new Map(items.map(it => [it.id, { seats: it.seats, fill: it.id === 'tA1' ? 2 : 0, free: it.seats - (it.id === 'tA1' ? 2 : 0), state: 'free' }]))
  const store = {
    event: { id: 'e1', kids_take_seat: true, layout, archived: false, purged_at: null },
    parties, partiesById: byId, groups, fills,
  }
  const prio = new Map(parties.map(p => [p.id, ux.notePriority(p.note)]).filter(([, v]) => v))
  const ctx = { dups: new Map(), prio }
  const totals = ux.facetCounts(parties, ux.ALL_FACETS, ctx)
  const inStore = el => h(SeatEventContext.Provider, { value: store }, el)

  t.test('การ์ดสรุป = ตัวกรอง: ตัวเลข (คน) ตรงกับข้อมูล · การ์ด "ยังไม่มีโต๊ะ" กดค้างตอนใช้ตัวกรองเริ่มต้น', async () => {
    const html = await render(h(RsvpSummary, { parties, totals, facets: { ...ux.WORK_FACETS }, onPick() {} }))
    const v = text(html)
    t.ok(/แขกทั้งหมด 9 คน/.test(v), `แขกทั้งหมด 9 คน (ไม่นับรอตรวจ) — ${v.slice(0, 200)}`)
    t.ok(/ตัดคนไม่มาแล้ว เหลือ 8 คน/.test(v), 'ตัดคนไม่มาแล้ว เหลือ 8 คน')
    t.ok(/มา 5\b/.test(v), 'มา 5 คน')
    t.ok(/ไม่มา 1\b/.test(v), 'ไม่มา 1 คน')
    t.ok(/ยังไม่ตอบ 3\b/.test(v), 'ยังไม่ตอบ 3 คน (สมปอง 1 + ชูใจ 2)')
    t.ok(/ยังไม่มีโต๊ะ 6\b/.test(v), 'ยังไม่มีโต๊ะ 6 คน (สมศรี 3 + สมปอง 1 + ชูใจ 2)')
    t.ok(/มีโต๊ะแล้ว 2\b/.test(v), 'มีโต๊ะแล้ว 2 คน')
    const pressed = Array.from(html.matchAll(/<button[^>]*aria-pressed="true"[^>]*>([\s\S]*?)<\/button>/g)).map(m => text(m[1]))
    t.eq(pressed.length, 1, 'กดค้างการ์ดเดียว')
    t.ok(pressed[0].includes('ยังไม่มีโต๊ะ'), 'การ์ดที่กดค้าง = ยังไม่มีโต๊ะ')
  })

  t.test('ตัวกรองแบ่งกลุ่ม (ตอบรับ/โต๊ะ/ฝ่าย/ความสำคัญ) มีจำนวนในชิป · ไม่มีแถบเลื่อนแนวนอน', async () => {
    const facets = { ...ux.WORK_FACETS }
    const html = await render(h(FilterBar, {
      facets, onFacets() {}, counts: ux.facetCounts(parties, facets, ctx), totals, groups, prioLetters: ['A', 'B'],
    }))
    const v = text(html)
    for (const label of ['ตอบรับ', 'โต๊ะ', 'ฝ่าย', 'ความสำคัญ']) t.ok(v.includes(label), `มีกลุ่ม ${label}`)
    t.ok(!/overflow-x-auto|overflow-x-scroll/.test(html), 'ไม่มีแถบเลื่อนแนวนอน')
    const on = Array.from(html.matchAll(/<button[^>]*aria-pressed="true"[^>]*>([\s\S]*?)<\/button>/g)).map(m => text(m[1]).trim())
    t.ok(on.some(s => s.startsWith('ยังไม่มีโต๊ะ') && /\b6\b/.test(s)), `ชิป "ยังไม่มีโต๊ะ 6" กดค้าง — ${on.join(' | ')}`)
    t.ok(on.some(s => s.startsWith('ทั้งหมด')), 'ตอบรับ = ทั้งหมด กดค้าง')
  })

  t.test('ค้นหาแบบ Google Sheets (09/12/2569): ไม่กรองรายการ · ไฮไลต์แถวที่ตรง · "1 จาก N" + ▲ ▼ · ตัวกรองซ่อน = บอกจำนวน', async () => {
    const fb = await t.load('components/seating/guests/FilterBar.tsx')
    const words = new Map(parties.map(p => [p.id, p.name.split(/\s+/).concat(p.name.replace(/\s+/g, ''), p.nickname ? [p.nickname] : [])]))
    // ค้น "ทดสอบ" = 3 รายการ (สมชาย สมศรี สมปอง) ; ค้นสั้นเกิน/ว่าง = null (ไม่ได้ค้น)
    const hits = fb.findHits(parties, 'ทดสอบ', words)
    t.eq(hits ? [...hits].sort().join(',') : null, [parties[0].id, parties[1].id, parties[2].id].join(','), 'findHits("ทดสอบ") = 3 รายการ')
    t.eq(fb.findHits(parties, '', words), null, 'คำค้นว่าง = null')
    t.eq(fb.findHits(parties, 'ท', words), null, 'สั้นกว่า 2 ตัว = null')
    t.eq(fb.findHits(parties, 'ไม่มีชื่อนี้', words)?.size, 0, 'ไม่ตรงใครเลย = ชุดว่าง (ไม่ใช่ null)')
    const withPhone = parties.map((p, i) => (i === 3 ? { ...p, phone: '081-234-5678' } : p))
    t.eq([...(fb.findHits(withPhone, '2345', words) ?? [])].join(','), parties[3].id, 'ค้นเบอร์ (≥ 3 หลัก) เจอ')

    // คำค้นไม่กรอง: applyFacetView ด้วยคำค้นว่าง = ทุกแถวตามตัวกรอง
    const all = fb.applyFacetView(parties, ux.ALL_FACETS, ctx, '', 'file', words, new Map())
    t.eq(all.rows.length, parties.filter(p => !p.needs_review).length, 'แถว = ตามตัวกรองเท่านั้น (ไม่ใช่แค่ที่ค้นเจอ)')

    const box = async (props) => text(await render(h(fb.GuestSearch, {
      query: 'ทดสอบ', onQuery() {}, sort: 'file', onSort() {}, prioLetters: [], onNext() {}, onPrev() {}, onShowAll() {}, ...props,
    })))
    const s1 = await box({ find: { n: 3, at: 1, hidden: 0, review: 0 }, sticky: true })
    t.ok(/2 จาก 3/.test(s1), `ตัวนับ "2 จาก 3" — ${s1}`)
    const sHtml = await render(h(fb.GuestSearch, {
      query: 'ทดสอบ', onQuery() {}, sort: 'file', onSort() {}, prioLetters: [], onNext() {}, onPrev() {}, onShowAll() {},
      find: { n: 3, at: 0, hidden: 2, review: 1 }, sticky: true,
    }))
    t.ok(/aria-label="ผลก่อนหน้า"/.test(sHtml) && /aria-label="ผลถัดไป"/.test(sHtml), 'มีปุ่ม ▲ ผลก่อนหน้า / ▼ ผลถัดไป')
    t.ok(/class="[^"]*sticky top-0/.test(sHtml), 'กำลังค้นหา = ช่องค้นหาติดบนจอ')
    const sv = text(sHtml)
    t.ok(/พบอีก 2 รายชื่อที่ตัวกรองซ่อนไว้/.test(sv) && sv.includes('แสดงทุกรายชื่อ'), 'ตัวกรองซ่อนผลไว้ = บอกจำนวน + ปุ่มแสดงทุกรายชื่อ')
    t.ok(/รอตรวจด้านบน 1 รายชื่อ/.test(sv), 'ผลที่อยู่ในรอตรวจ = บอกว่าอยู่ด้านบน')
    t.ok(/ไม่พบ/.test(await box({ find: { n: 0, at: -1, hidden: 0, review: 0 } })), 'ไม่ตรงใคร = "ไม่พบ"')
    const idle = await render(h(fb.GuestSearch, {
      query: '', onQuery() {}, sort: 'file', onSort() {}, prioLetters: [], onNext() {}, onPrev() {}, onShowAll() {}, find: null,
    }))
    t.ok(!/ผลถัดไป|จาก \d|sticky top-0/.test(idle), 'ไม่ได้ค้น = ไม่มีตัวนับ/ปุ่ม ▲ ▼ และไม่ติดบนจอ')

    // รายชื่อ: แถวที่ตรง = พื้นเหลืองอ่อน · ผลที่กำลังดู = กรอบส้ม + aria-current · แถวอื่นไม่เปลี่ยน
    const rows = all.rows
    const lHtml = await render(h(GuestList, {
      rows, resetKey: 'k', doc: layout, groupsById: new Map(groups.map(g => [g.id, g])), selected: new Set(),
      onToggle() {}, onToggleAll() {}, onOpen() {}, onPickTable() {}, pending: new Set(), dups: new Map(), prio, info, locked: false,
      hits, current: parties[1].id, jump: null,
    }))
    t.eq(rows.length, (lHtml.match(/<li[^>]*id="guest-row-/g) ?? []).length, 'แสดงครบทุกแถว (ไม่กรองตามคำค้น)')
    const li = id => (lHtml.match(new RegExp(`<li[^>]*id="guest-row-${id}"[^>]*>`)) ?? [''])[0]
    t.ok(/aria-current="true"/.test(li(parties[1].id)) && /outline-orange-500/.test(li(parties[1].id)), 'ผลที่กำลังดู = กรอบส้ม + aria-current')
    t.ok(/bg-amber-50/.test(li(parties[0].id)) && !/aria-current/.test(li(parties[0].id)), 'แถวที่ตรงอื่นๆ = พื้นเหลืองอ่อน')
    t.ok(!/amber|aria-current/.test(li(parties[3].id)), 'แถวที่ไม่ตรง = ปกติ')
    t.eq((lHtml.match(/aria-current="true"/g) ?? []).length, 1, 'ผลที่กำลังดูมีแถวเดียว')
  })

  t.test('แถวรายชื่อ: ปุ่มส้ม "เลือกโต๊ะ" · ป้ายโต๊ะ A1 สีโซน · ตอบรับมีข้อความ · ความสำคัญเป็นป้าย', async () => {
    const rows = parties.filter(p => !p.needs_review)
    const html = await render(h(GuestList, {
      rows, resetKey: 'k', doc: layout, groupsById: new Map(groups.map(g => [g.id, g])), selected: new Set([parties[1].id]),
      onToggle() {}, onToggleAll() {}, onOpen() {}, onPickTable() {}, pending: new Set(), dups: new Map(), prio, info, locked: false,
    }))
    const v = text(html)
    t.eq((v.match(/เลือกโต๊ะ/g) ?? []).length >= 3, true, 'ปุ่มเลือกโต๊ะ ≥ 3 (สมศรี สมปอง ชูใจ)')
    t.ok(/โต๊ะ A1\b/.test(v), 'ป้ายโต๊ะ A1')
    const a1 = info.byId.get('tA1')
    t.ok(html.includes(a1.colors.text) || html.includes(a1.colors.text.toLowerCase()), 'ป้ายโต๊ะใช้สีโซน')
    t.ok(/bg-orange-/.test(html), 'ปุ่มยังไม่มีโต๊ะเป็นสีส้ม')
    t.ok(v.includes('มา') && v.includes('ไม่มา') && v.includes('ยังไม่ตอบ'), 'ตอบรับเป็นข้อความ')
    t.ok(!v.includes('ความสำคัญ A ·') && !/หมายเหตุ[^]*ความสำคัญ A/.test(v), 'ไม่โชว์ "ความสำคัญ A" เป็นข้อความหมายเหตุ')
    t.ok(/ความสำคัญ\s*A/.test(v), 'มีป้ายความสำคัญ A (อ่านด้วยโปรแกรมอ่านจอได้)')
    t.ok(v.includes('โต๊ะในไฟล์ B2'), 'หมายเหตุอื่นยังอยู่')
    t.ok(/aria-label="เลือก สมศรี ทดสอบ"[^>]*checked=""|checked=""[^>]*aria-label="เลือก สมศรี ทดสอบ"/.test(html), 'ช่องติ๊กของที่เลือกไว้ถูกติ๊ก')
    t.ok(v.includes('(ใจ)'), 'ชื่อเล่นอยู่ใต้ชื่อ')
  })

  t.test('ชื่อซ้ำ: ป้ายเป็นปุ่มดร็อปดาวน์ (ปิดอยู่) · กางแล้วเห็นทุกรายการ + จุดต่าง + ปุ่มแก้ไข', async () => {
    const { DupPanel } = await t.load('components/seating/guests/GuestList.tsx')
    const { dupNameGroups, dupNameCounts } = await t.load('lib/seatingSearch.ts')
    const d1 = party('แชมป์', { table_id: 'tA1', rsvp: 'yes', phone: '0812345678', created_at: '2026-12-01T03:00:00Z' })
    const d2 = party('แชมป์', { side: 'bride', nickname: 'แชมป์เล็ก', source: 'rsvp_open', created_at: '2026-12-05T10:30:00Z' })
    const all = [...parties, d1, d2]
    const dupGroups = dupNameGroups(all)
    const gm = new Map(groups.map(g => [g.id, g]))
    const html = await render(h(GuestList, {
      rows: [d1, d2], resetKey: 'k', doc: layout, groupsById: gm, selected: new Set(),
      onToggle() {}, onToggleAll() {}, onOpen() {}, onPickTable() {}, pending: new Set(), dups: dupNameCounts(all), dupGroups, prio, info, locked: false,
    }))
    const btns = html.match(/<button[^>]*aria-expanded="false"[^>]*>[\s\S]*?<\/button>/g) ?? []
    t.eq(btns.filter(b => text(b).includes('ชื่อซ้ำ 2 รายการ')).length, 2, 'ป้ายชื่อซ้ำเป็นปุ่ม aria-expanded=false ทั้ง 2 แถว')
    t.ok(btns.every(b => /aria-controls="dup-/.test(b)), 'ปุ่มชี้ไปที่แผงรายการซ้ำ')
    t.ok(!html.includes('รายการที่ 1'), 'ยังไม่กาง = ไม่มีแผง')
    const opened = []
    const panel = text(await render(h(DupPanel, { id: 'dup-x', self: d2, rows: dupGroups.get(d2.id), groupsById: gm, infoSet: info, locked: false, onOpen: p => opened.push(p.id) })))
    t.ok(panel.includes('รายการที่ 1') && panel.includes('รายการที่ 2'), 'เห็นทุกรายการ')
    t.eq((panel.match(/แถวนี้/g) ?? []).length, 1, 'บอกว่ารายการไหนคือแถวนี้')
    t.ok(/รายการที่ 2 แถวนี้/.test(panel), 'แถวนี้ = รายการที่ 2')
    t.ok(panel.includes('โต๊ะ A1') && panel.includes('ยังไม่มีโต๊ะ'), 'โต๊ะของแต่ละรายการ')
    t.ok(panel.includes('โทร 0812345678'), 'เบอร์โทร')
    t.ok(panel.includes('(แชมป์เล็ก)'), 'ชื่อเล่น')
    t.ok(panel.includes('แขกลงชื่อเองจากลิงก์') && panel.includes('นำเข้าจากไฟล์'), 'เพิ่มจากไหน')
    t.ok(panel.includes('เจ้าบ่าว') && panel.includes('เจ้าสาว'), 'ฝ่าย')
    t.eq((panel.match(/แก้ไข/g) ?? []).length, 2, 'ปุ่มแก้ไขทุกรายการ')
    t.eq((panel.match(/>ลบ</g) ?? []).length, 0, 'ไม่ส่ง onDelete = ไม่มีปุ่มลบ')
    const deleted = []
    const withDel = await render(h(DupPanel, { id: 'dup-z', self: d2, rows: dupGroups.get(d2.id), groupsById: gm, infoSet: info, locked: false, onOpen() {}, onDelete: p => deleted.push(p.id) }))
    t.eq((withDel.match(/aria-label="ลบ รายการที่ \d"/g) ?? []).length, 2, 'ปุ่มลบติดกับปุ่มแก้ไขทุกรายการ')
    t.ok(/aria-label="แก้ไข รายการที่ 1"[^]*?aria-label="ลบ รายการที่ 1"[^]*?aria-label="แก้ไข รายการที่ 2"/.test(withDel), 'ลบอยู่ถัดจากแก้ไขในรายการเดียวกัน')
    const lockedDel = await render(h(DupPanel, { id: 'dup-w', self: d2, rows: dupGroups.get(d2.id), groupsById: gm, infoSet: info, locked: true, onOpen() {}, onDelete() {} }))
    t.ok(!/aria-label="ลบ /.test(lockedDel), 'งานล็อก = ไม่มีปุ่มลบ')
    t.ok(panel.includes('คนเดียวกัน') && panel.includes('คนละคน'), 'คำแนะนำ ลบ/แก้ชื่อ')
    const locked = text(await render(h(DupPanel, { id: 'dup-y', self: d1, rows: dupGroups.get(d1.id), groupsById: gm, infoSet: info, locked: true, onOpen() {} })))
    t.ok(!locked.includes('แก้ไข') && (locked.match(/ดู/g) ?? []).length >= 2, 'งานล็อก = ปุ่ม "ดู"')
  })

  t.test('รอตรวจ: หัวข้อเป็นปุ่มพับ/กาง (ค่าเริ่มต้นกาง) · ไม่มีรอตรวจ = ไม่แสดง', async () => {
    const env = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'].map(k => [k, process.env[k]])
    process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://127.0.0.1:9'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'dummy'
    try {
      const { default: ReviewList } = await t.load('components/seating/guests/ReviewList.tsx')
      const props = { onOpen() {}, onDelete() {}, notify() {}, locked: false }
      const html = await render(inStore(h(ReviewList, props)))
      const btn = (html.match(/<button[^>]*aria-expanded="(true|false)"[^>]*aria-controls="([^"]+)"[^>]*>[\s\S]*?<\/button>/) ?? [])
      t.eq(btn[1], 'true', 'ค่าเริ่มต้น = กาง')
      t.ok(btn[2] && html.includes(`id="${btn[2]}"`), 'ปุ่มชี้ไปที่เนื้อหาที่พับ')
      t.ok(/รอตรวจ\s*1 รายการ/.test(text(btn[0] ?? '')) && /พับเก็บ/.test(text(btn[0] ?? '')), 'หัวข้อบอกจำนวน + "พับเก็บ"')
      t.ok(text(html).includes('อนุมัติเป็นแขกใหม่'), 'กางอยู่ = เห็นปุ่มอนุมัติ')
      const none = await render(h(SeatEventContext.Provider, { value: { ...store, parties: parties.filter(p => !p.needs_review) } }, h(ReviewList, props)))
      t.eq(none, '', 'ไม่มีรอตรวจ = ไม่แสดงอะไร')
    } finally {
      for (const [k, v] of env) if (v === undefined) delete process.env[k]; else process.env[k] = v
    }
  })

  t.test('หน้าต่างเลือกโต๊ะ: ทั้งกลุ่ม (N คน) · แนะนำตามไฟล์ก่อน + กลุ่มเดียวกัน · แบ่งโซน · ที่ว่าง', async () => {
    const somsri = parties[1]
    const html = await render(inStore(h(TablePicker, { ids: [somsri.id], prio, info, onPick() {}, onClose() {}, locked: false })))
    const v = text(html)
    t.ok(v.includes('เลือกโต๊ะ — สมศรี ทดสอบ'), 'หัวเรื่องมีชื่อ')
    t.ok(/ทั้งกลุ่ม \(4 คน\)/.test(v), `ทั้งกลุ่ม (4 คน) = สมศรี 3 + สมปอง 1 (ไม่รวมคนที่มีโต๊ะแล้ว) — ${v.slice(0, 300)}`)
    const sug = html.match(/<section aria-label="โต๊ะแนะนำ"[\s\S]*?<\/section>/)
    t.ok(!!sug, 'มีส่วนแนะนำ')
    const sv = text(sug[0])
    const first = sv.indexOf('B2')
    const second = sv.indexOf('A1')
    t.ok(first >= 0 && second > first, `แนะนำ B2 (ตามไฟล์) ก่อน A1 (กลุ่มเดียวกัน) — ${sv}`)
    t.ok(sv.includes('ตามไฟล์') && sv.includes('กลุ่มเดียวกัน'), 'บอกเหตุผลที่แนะนำ')
    t.ok(/โซน A/.test(v) && /โซน B/.test(v), 'แบ่งโซน A / B')
    t.ok(/ว่าง 8 ที่/.test(v), 'A1 ว่าง 8 ที่')
    t.ok(!/disabled=""/.test(html.replace(/<input[^>]*>/g, '')), 'งานไม่ล็อก = ปุ่มกดได้')
  })

  t.test('หน้าต่างเลือกโต๊ะ: ที่นั่งไม่พอบอก "ไม่พอ" · งานล็อก = ปุ่มโต๊ะกดไม่ได้', async () => {
    const big = party('กลุ่มใหญ่ ทดสอบ', { adults: 9, rsvp: 'yes', rsvp_adults: 9, rsvp_kids: 0 })
    const s2 = { ...store, parties: [...parties, big], partiesById: new Map([...byId, [big.id, big]]) }
    const html = await render(h(SeatEventContext.Provider, { value: s2 }, h(TablePicker, { ids: [big.id], prio, info, onPick() {}, onClose() {}, locked: true })))
    const v = text(html)
    t.ok(/ไม่พอ ขาด 1 ที่/.test(v), `B1 (8 ที่) ขาด 1 ที่ — ${v.slice(0, 400)}`)
    const tiles = Array.from(html.matchAll(/<button[^>]*aria-label="โต๊ะ [^"]*"[^>]*>/g)).map(m => m[0])
    t.ok(tiles.length >= 5, 'มีปุ่มโต๊ะครบ')
    t.ok(tiles.every(b => /disabled=""/.test(b)), 'งานล็อก = ทุกปุ่มโต๊ะกดไม่ได้')
  })

  t.test('หน้าจัดที่นั่ง: การ์ดโต๊ะสีสถานะเดียวกับผัง + รหัสสีโซน · เลือกไว้เกินที่ว่าง = "ที่ไม่พอ" · ชิปแขกมีฝ่าย + ตอบรับ', async () => {
    const { default: TableCards } = await t.load('components/seating/guests/TableCards.tsx')
    const { STATE_STYLE } = await t.load('lib/seatingTheme.ts')
    const near = { seats: 10, fill: 8, free: 2, state: 'near' }
    const card = {
      id: 'tA1', code: 'A1', title: '', fill: near, role: 'guest', item: items[0], zone: info.byId.get('tA1'),
      parties: [parties[0], { ...parties[5], table_id: 'tA1' }],
    }
    const props = {
      tables: [card], selectedCount: 2, selectedNeed: 5, selected: new Set(), pending: new Set(), over: null,
      groupsById: new Map(groups.map(g => [g.id, g])), onTableTap() {}, onChipTap() {}, onRemove() {},
      dragBind: () => ({ onPointerDown() {}, onContextMenu() {}, style: {} }), locked: false,
    }
    const html = await render(h(TableCards, props))
    const v = text(html)
    const lower = html.toLowerCase()
    t.ok(lower.includes(`border-top-color:${STATE_STYLE.near.rim.toLowerCase()}`), 'ขอบบนการ์ด = สีใกล้เต็มของผัง')
    t.ok(lower.includes(info.byId.get('tA1').colors.text.toLowerCase()), 'รหัสโต๊ะสีโซน')
    t.ok(/8\/10 · ใกล้เต็ม/.test(v), 'ป้าย 8/10 · ใกล้เต็ม')
    t.ok(/ที่ไม่พอ ขาด 3 ที่/.test(v), `เลือกไว้ 5 ที่ ว่าง 2 → ขาด 3 — ${v.slice(0, 300)}`)
    t.ok(/2 คน · เจ้าบ่าว/.test(v) && /เจ้าสาว/.test(v), 'ชิปแขกบอกฝ่ายเป็นข้อความ')
    t.ok(/border-l-blue-500/.test(html) && /border-l-pink-500/.test(html), 'แถบซ้ายสีฝ่าย')
    t.ok(/sr-only">มา</.test(html) && /sr-only">ยังไม่ตอบ</.test(html), 'วงตอบรับมีข้อความสำหรับโปรแกรมอ่านจอ')
    const ok = await render(h(TableCards, { ...props, selectedNeed: 2 }))
    t.ok(text(ok).includes('แตะเพื่อจัดลงโต๊ะนี้') && !text(ok).includes('ที่ไม่พอ'), 'ที่พอ = แตะเพื่อจัด')
  })
}
