// ===== 11/12/2569 แก้ก่อนงานจริง (กลุ่ม ev-assign: หน้าจัดที่นั่ง) =====
// - แขกที่ตอบไม่มา/รอตรวจ แต่เช็คอินแล้ว = นั่งโต๊ะจริง (partyNeed นับที่นั่งแล้ว) → ต้องอยู่ในคิว "ยังไม่มีโต๊ะ" · ตัวเลข
//   · รายชื่อเพิ่มลงโต๊ะ · จัดอัตโนมัติ/จัดทั้งกลุ่ม · ชื่อใต้การ์ดโต๊ะ (guestUx.seatEligible) ; คนที่ยังไม่มาถึง = กติกาเดิม
// - โต๊ะที่คนเกินที่นั่งอยู่แล้ว: เคยขึ้น "ว่าง -2 ที่" → "เกิน 2 ที่" สีเตือน (TablePicker.tableStatus)
// - รอบ 2: การ์ด "แขกทั้งหมด" บอกคนที่ตอบไม่มาแต่เช็คอินแล้ว · แท็บสรุปนับรอตรวจที่เช็คอินแล้ว · ชิป "ไม่มา" ในคิวจัดที่นั่ง
// ไม่แตะเน็ต/ฐานข้อมูล — ชื่อสมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

export default async function (t) {
  installTsxHooks()
  const U = await t.load('components/seating/guests/guestUx.ts')
  const S = await t.load('lib/seating.ts')

  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToPipeableStream } = req('react-dom/server')
  const h = React.createElement
  const render = el => new Promise((resolve, reject) => {
    const chunks = []
    const sink = new Writable({
      write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb() },
      final(cb) { resolve(Buffer.concat(chunks).toString('utf8').replace(/\u0000/g, '')); cb() },
    })
    const s = renderToPipeableStream(el, { onAllReady() { s.pipe(sink) }, onShellError: reject, onError(err) { reject(err) } })
    setTimeout(() => reject(new Error('render timeout')), 10000).unref()
  })
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')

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
  const AT = '2026-12-11T09:00:00Z'
  const arrived = (a, k = 0) => ({ checked_in_at: AT, arrived_adults: a, arrived_kids: k })

  // ตัวอย่างจากผลตรวจ: A ตอบไม่มาแต่มา 2 · B รอตรวจเช็คอิน 3 · C ปกติ 2 · D รอตรวจเช็คอิน 2 นั่ง T1 · E ปกติ 4 นั่ง T1
  // + ของเดิม: F ตอบไม่มา (ยังไม่มา) · G รอตรวจ (ยังไม่มา)
  const mk = () => {
    const A = party('ทดสอบ ตอบไม่มาแต่มา', { rsvp: 'no', adults: 2, group_id: 'g1', no_pork: true, ...arrived(2) })
    const B = party('ทดสอบ รอตรวจมาแล้ว', { needs_review: true, rsvp: 'yes', adults: 3, ...arrived(3) })
    const C = party('ทดสอบ ปกติ', { rsvp: 'yes', adults: 2, group_id: 'g1' })
    const D = party('ทดสอบ รอตรวจนั่งแล้ว', { needs_review: true, rsvp: 'yes', adults: 2, table_id: 'T1', ...arrived(2) })
    const E = party('ทดสอบ นั่งแล้ว', { rsvp: 'yes', adults: 4, table_id: 'T1' })
    const F = party('ทดสอบ ไม่มาจริง', { rsvp: 'no', adults: 3, group_id: 'g1', no_pork: true })
    const G = party('ทดสอบ รอตรวจยังไม่มา', { needs_review: true, rsvp: 'yes', adults: 5 })
    return { A, B, C, D, E, F, G, rows: [A, B, C, D, E, F, G] }
  }

  t.test('seatEligible / hasArrived: เช็คอินแล้วต้องมีที่นั่ง แม้ตอบไม่มา/รอตรวจ ; ยังไม่มา = กติกาเดิม', () => {
    t.eq(U.hasArrived({ arrived_adults: null, arrived_kids: null }), false, 'ยังไม่มา')
    t.eq(U.hasArrived({}), false, 'ไม่มีช่องมาจริง')
    t.eq(U.hasArrived({ arrived_adults: 0, arrived_kids: null }), true, 'มา 0 คน = เช็คอินแล้ว (เหมือน partyNeed)')
    t.eq(U.hasArrived({ arrived_adults: null, arrived_kids: 2 }), true, 'มาแต่เด็ก')
    const { A, B, C, D, E, F, G } = mk()
    t.eq([A, B, C, D, E, F, G].map(p => U.seatEligible(p)), [true, true, true, true, true, false, false], 'seatEligible')
    t.eq([A, B, C, D, E, F, G].map(p => U.isUnseated(p)), [true, true, true, false, false, false, false], 'isUnseated')
    // กติกาเดียวกับ partyNeed: ต้องใช้ที่นั่ง ↔ seatEligible (จำนวนคน > 0)
    for (const p of [A, B, C, D, E, F, G]) t.eq(S.partyNeed(p, true) > 0, U.seatEligible(p), `partyNeed ตรงกับ seatEligible: ${p.name}`)
    // ยังไม่มา = เหมือนเดิมทุกอย่าง
    t.eq(U.isUnseated(party('x', { rsvp: 'no' })), false, 'ตอบไม่มา (ยังไม่มา)')
    t.eq(U.isUnseated(party('x', { needs_review: true })), false, 'รอตรวจ (ยังไม่มา)')
    t.eq(U.isUnseated(party('x', { rsvp: 'maybe' })), true, 'ยังไม่แน่ใจ')
    t.eq(U.isUnseated(party('x', { rsvp: 'no', checked_in_at: AT, arrived_adults: 1, table_id: 'T9' })), false, 'มีโต๊ะแล้ว')
  })

  t.test('คิว "ยังไม่มีโต๊ะ" + ตัวเลข: นับคนที่เช็คอินแล้วที่ยังไม่มีโต๊ะ (ตัวอย่างผลตรวจ 7 คน) ; การ์ด = ชิป = รายการ', () => {
    const { A, B, C, D, E, F, G, rows } = mk()
    const all = U.facetCounts(rows, U.ALL_FACETS)
    t.eq(U.facetPeople(all, 'table', 'unseated'), 7, 'ยังไม่มีโต๊ะ 7 คน (เดิมขึ้น 2)')
    const view = f => rows.filter(p => U.matchFacets(p, f)).map(p => p.id)
    t.eq(view(U.WORK_FACETS), [A.id, B.id, C.id], 'คิวงานเริ่มต้น = A, B, C')
    const work = U.facetCounts(rows, U.WORK_FACETS)
    const listed = rows.filter(p => U.matchFacets(p, U.WORK_FACETS)).reduce((s, p) => s + U.peopleOf(p), 0)
    t.eq(listed, U.facetPeople(work, 'rsvp', 'all'), 'จำนวนในรายการ = ตัวเลขในชิป')
    t.eq(U.facetPeople(work, 'rsvp', 'no'), 2, 'ตอบไม่มาแต่มาแล้ว = อยู่ในคิว')
    t.eq(view({ ...U.ALL_FACETS, other: 'review' }), [B.id, D.id, G.id], 'ตัวกรองรอตรวจยังเห็นครบ (รวมที่เช็คอินแล้ว)')
    t.ok(!view(U.ALL_FACETS).includes(G.id) && view(U.ALL_FACETS).includes(B.id) && view(U.ALL_FACETS).includes(D.id), 'ทั้งหมด: รอตรวจที่มาแล้วอยู่ในรายการ ; ยังไม่มา = ไม่อยู่ (เดิม)')
    t.eq(view({ ...U.ALL_FACETS, other: 'checked' }), [A.id, B.id, D.id], 'เช็คอินแล้ว')
    t.eq(view({ ...U.ALL_FACETS, other: 'no_pork' }), [A.id], 'ไม่ทานหมู: ตอบไม่มาแต่มาแล้ว = นับ ; ไม่มาจริง = ไม่นับ')
    const c = U.rsvpCounts(rows)
    t.eq(U.facetPeople(all, 'rsvp', 'all'), c.total, 'การ์ด "แขกทั้งหมด" = ชิปทั้งหมด')
    t.eq(U.facetPeople(all, 'rsvp', 'no'), c.no, 'การ์ด "ไม่มา" = ชิป')
    t.eq(U.facetPeople(all, 'rsvp', 'yes'), c.yes, 'การ์ด "มา" = ชิป')
    t.eq(c.review, 3, 'รอตรวจ 3 รายชื่อ (ยังนับในช่องรอตรวจ)')
    t.eq(c.people, 2 + 3 + 2 + 2 + 4, 'ไม่นับไม่มา: แต่นับคนที่มาแล้ว')
    t.eq(c.assigned, 2 + 4, 'มีโต๊ะแล้ว (รวมรอตรวจที่นั่งแล้ว)')
    t.eq(c.noPork, 2, 'ไม่ทานหมู (ตอบไม่มาแต่มาแล้ว)')
    // ความเต็มของโต๊ะ (partyNeed) = คนที่อยู่ในรายชื่อโต๊ะ
    const atT1 = rows.filter(p => p.table_id === 'T1' && (!p.needs_review || U.hasArrived(p)))
    t.eq(atT1.reduce((s, p) => s + S.partyNeed(p, true), 0), rows.filter(p => p.table_id === 'T1').reduce((s, p) => s + S.partyNeed(p, true), 0), 'ชื่อใต้โต๊ะ = ความเต็ม')
    t.eq(atT1.map(p => p.id), [D.id, E.id], 'รอตรวจที่เช็คอินแล้วอยู่ใต้โต๊ะด้วย')
  })

  t.test('ทั้งกลุ่ม: รวมคนในกลุ่มที่ตอบไม่มาแต่มาแล้ว ; ไม่มาจริง = ไม่รวม', () => {
    const { A, C, F, rows } = mk()
    t.eq(U.groupMoveIds(C, rows), [C.id, A.id], 'C + A (F ไม่มาจริง)')
    t.ok(!U.groupMoveIds(C, rows).includes(F.id), 'ไม่รวมคนที่ไม่มาจริง')
  })

  t.test('ตัวกรองค่าเดียว "ยังไม่มีโต๊ะ" (หน้าต่างโต๊ะ) = กติกาเดียวกับคิว', async () => {
    const { matchFilter } = await t.load('components/seating/guests/FilterBar.tsx')
    const { rows } = mk()
    t.eq(rows.map(p => matchFilter(p, 'unassigned')), rows.map(p => U.isUnseated(p)), 'matchFilter unassigned = isUnseated')
    t.ok(/case 'unassigned': return isUnseated\(p\)/.test(t.readText('components/seating/guests/FilterBar.tsx')), 'ใช้ฟังก์ชันเดียวกัน')
  })

  t.test('หน้าต่าง "เพิ่มแขกเข้าโต๊ะนี้": มีคนที่เช็คอินแล้ว (ตอบไม่มา/รอตรวจ) ; ยังไม่มา = ซ่อนเหมือนเดิม', async () => {
    const { SeatEventContext } = await t.load('components/seating/store/EventStore.tsx')
    const { default: TableGuestsDialog } = await t.load('components/seating/guests/TableGuestsDialog.tsx')
    const { A, B, C, D, E, F, G, rows } = mk()
    const T1 = 'T1'
    const store = {
      event: { id: 'e1', kids_take_seat: true, layout: { room: { w: 30, d: 20 }, view_rot: 0, items: [] } },
      parties: rows, partiesById: new Map(rows.map(p => [p.id, p])), groups: [], fills: new Map(),
    }
    const item = { id: T1, type: 'table', x: 5, y: 5, w: 1.8, h: 1.8, rot: 0, shape: 'round', code: 'A1', seats: 10 }
    const table = { id: T1, code: 'A1', title: '', fill: { seats: 10, fill: 6, free: 4, state: 'free' }, role: 'guest', parties: [D, E], item }
    const props = { table, locked: false, pending: new Set(), covered: false, codes: new Map([[T1, 'A1']]), onMove: async () => 'applied', onSeatChart() {}, onClose() {} }
    const v = text(await render(h(SeatEventContext.Provider, { value: store }, h(TableGuestsDialog, props))))
    t.ok(v.includes(A.name) && v.includes(B.name) && v.includes(C.name), 'A, B, C เพิ่มลงโต๊ะได้')
    t.ok(!v.includes(F.name) && !v.includes(G.name), 'ไม่มาจริง/รอตรวจที่ยังไม่มา = ไม่แสดง (เดิม)')
    t.ok(v.includes('ยังไม่มีโต๊ะ (3)') && v.includes('ทั้งหมด (3)'), 'จำนวนในตัวกรอง')
    t.ok(v.includes('นั่งโต๊ะนี้ (2)') && v.includes(D.name), 'รอตรวจที่นั่งแล้วอยู่ในรายชื่อโต๊ะ')
    const src = t.readText('components/seating/guests/TableGuestsDialog.tsx')
    t.ok(/parties\.filter\(p => seatEligible\(p\) && p\.table_id !== table\.id\)/.test(src), 'รายชื่อเพิ่ม = seatEligible')
    t.ok(/if \(!p \|\| !seatEligible\(p\) \|\| p\.table_id === table\.id\) return/.test(src), 'ติ๊กที่ยังใช้ได้ = กติกาเดียวกัน (ไม่ทิ้งคนที่ติ๊กไว้)')
  })

  t.test('หน้าจัดที่นั่ง / จัดอัตโนมัติ / จัดทั้งกลุ่ม / แท็บผัง ใช้กติกาเดียวกัน', () => {
    const ab = t.readText('components/seating/guests/AssignBoard.tsx')
    t.ok(/const active = useMemo\(\(\) => parties\.filter\(p => !p\.needs_review \|\| hasArrived\(p\)\), \[parties\]\)/.test(ab), 'AssignBoard: รอตรวจที่มาแล้วอยู่ในรายชื่อ/การ์ดโต๊ะ')
    const auto = t.readText('components/seating/guests/AutoSeatDialog.tsx')
    t.ok(/if \(!seatEligible\(p\)\) return false/.test(auto) && !/p\.needs_review \|\| p\.rsvp === 'no'/.test(auto), 'จัดอัตโนมัติ = seatEligible')
    const grp = t.readText('components/seating/guests/AssignGroupDialog.tsx')
    t.ok(/\.filter\(p => seatEligible\(p\)\)/.test(grp) && !/!p\.needs_review && p\.rsvp !== 'no'/.test(grp), 'จัดทั้งกลุ่ม = seatEligible')
    const lt = t.readText('components/seating/editor/LayoutTab.tsx')
    t.ok(/if \(!p\.table_id \|\| \(p\.needs_review && !hasArrived\(p\)\)\) continue/.test(lt), 'แท็บผัง byTable: รอตรวจที่มาแล้วอยู่ใต้โต๊ะ')
    t.ok(!/<Editor\b|from '\.\/Editor'/.test(lt), 'ไม่มีตัวแก้ผังในแท็บงาน (คงเดิม)')
  })

  t.test('รายการรอตรวจ: บอกว่าเช็คอินแล้วนับที่นั่งทันที + แถวที่มาแล้วบอก "ยังไม่มีโต๊ะ"', async () => {
    const env = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'].map(k => [k, process.env[k]])
    process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://127.0.0.1:9'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'dummy'
    try {
      const { SeatEventContext } = await t.load('components/seating/store/EventStore.tsx')
      const { default: ReviewList } = await t.load('components/seating/guests/ReviewList.tsx')
      const { B, D, G, rows } = mk()
      const store = {
        event: { id: 'e1', kids_take_seat: true, layout: { room: { w: 30, d: 20 }, view_rot: 0, items: [] }, archived: false, purged_at: null },
        parties: rows, partiesById: new Map(rows.map(p => [p.id, p])), groups: [], fills: new Map(),
        applyParties() {}, sync: async () => {},
      }
      const v = text(await render(h(SeatEventContext.Provider, { value: store }, h(ReviewList, { onOpen() {}, onDelete() {}, notify() {}, locked: false }))))
      t.ok(v.includes('ยังไม่นับที่นั่งจนกว่าจะอนุมัติหรือเช็คอิน'), 'คำอธิบายใหม่')
      t.ok(!v.includes('ยังไม่นับที่นั่งจนกว่าจะอนุมัติ —') && !/อนุมัติ\s*$/.test(v), 'ไม่มีคำเดิมที่ผิด')
      t.eq((v.match(/เช็คอินแล้ว · นับที่นั่งแล้ว/g) ?? []).length, 2, 'B และ D (G ยังไม่มา)')
      t.eq((v.match(/เช็คอินแล้ว · นับที่นั่งแล้ว · ยังไม่มีโต๊ะ/g) ?? []).length, 1, 'B ยังไม่มีโต๊ะ')
      t.ok(v.includes(B.name) && v.includes(D.name) && v.includes(G.name), 'รอตรวจทุกรายการยังอยู่')
    } finally {
      for (const [k, val] of env) if (val === undefined) delete process.env[k]; else process.env[k] = val
    }
  })

  t.test('โต๊ะเกิน: "เกิน N ที่" สีเตือน (ไม่ใช่ "ว่าง -N ที่") ; ว่างไม่ต่ำกว่า 0', async () => {
    const TP = await t.load('components/seating/guests/TablePicker.tsx')
    const st = TP.tableStatus
    t.eq(st({ seats: 10 }, 12, 0, false, 12), { text: 'เกิน 2 ที่', short: 0, free: 0, over: 2, warn: true }, 'browse: 12/10')
    t.eq(st({ seats: 10 }, 6, 0, false, 6), { text: 'ว่าง 4 ที่', short: 0, free: 4, over: 0, warn: false }, 'ปกติ (เดิม)')
    t.eq(st({ seats: 10 }, 10, 0, false, 10), { text: 'ว่าง 0 ที่', short: 0, free: 0, over: 0, warn: false }, 'เต็มพอดี (เดิม)')
    t.eq(st({ seats: 10 }, 9, 3, false, 9).text, 'ไม่พอ ขาด 2 ที่', 'กำลังจัด: ขาด (เดิม)')
    t.eq(st({ seats: 10 }, 12, 2, false, 12).text, 'ไม่พอ ขาด 2 ที่', 'โต๊ะเกินอยู่แล้ว + กำลังจัด = ขาด')
    t.eq(st({ seats: 10 }, 12, 0, true, 12), { text: 'อยู่โต๊ะนี้', short: 0, free: 0, over: 2, warn: false }, 'โต๊ะปัจจุบันไม่เตือน')
    // การ์ดโต๊ะในผังภาพรวมงาน (browse, need = 0)
    const C = await t.load('lib/seatingChairs.ts')
    const { tableInfoOf } = await t.load('components/seating/guests/TableButton.tsx')
    const rb = { id: 'tX', type: 'table', x: 5, y: 5, rot: 0, shape: 'round', role: 'guest', w: 1.8, h: 1.8, seats: 10, code: 'C6' }
    const R = { ...rb, seatno: C.defaultSeatNo(rb, 1) }
    const info = tableInfoOf({ room: { w: 20, d: 12 }, view_rot: 0, items: [R] }).byId.get('tX')
    const list = [party('ทดสอบ โต๊ะเกิน', { table_id: 'tX', adults: 12, rsvp: 'yes' })]
    const html = await render(h(TP.PickCard, {
      sel: { tableId: 'tX', chair: null }, t: info, fill: 12, need: 0, seats: { list, chairs: new Map() }, item: R,
      movingIds: new Set(), current: false, locked: true, kts: true, mover: '', listAll: true, addMode: true,
      onTable() {}, onAssign() {}, onChair() {}, onClose() {},
    }))
    const v = text(html)
    t.ok(v.includes('12/10') && v.includes('เกิน 2 ที่'), 'การ์ด: 12/10 เกิน 2 ที่')
    t.ok(!/ว่าง -\d/.test(v), 'ไม่มี "ว่าง -N"')
    t.ok(/<span class="ml-1\.5 font-semibold text-red-700">เกิน 2 ที่<\/span>/.test(html), 'สีเตือน')
    const src = t.readText('components/seating/guests/TablePicker.tsx')
    t.ok(src.includes("s.over > 0 ? `เกิน ${s.over}` : `ว่าง ${s.free}`"), 'ชิปโต๊ะ (ค้นรหัส) ก็ขึ้น "เกิน N"')
    t.ok(/clsx\('text-xs', s\.warn \?/.test(src) && /const \{ text: status, warn \} = tableStatus/.test(src), 'ชิป/ไทล์ใช้สีเตือนเดียวกัน')
  })

  // ===== ผลตรวจรอบ 2 (11/12/2569) =====
  t.test('รอบ 2: การ์ด "แขกทั้งหมด" บอกคนที่ตอบไม่มาแต่เช็คอินแล้ว (ตัวเลขบวกลบลงตัว) ; ไม่มีคนแบบนี้ = ข้อความเดิม', async () => {
    const { default: RsvpSummary } = await t.load('components/seating/guests/RsvpSummary.tsx')
    const { A, rows } = mk()
    const c = U.rsvpCounts(rows)
    t.eq(c.noArrived, 2, 'ตอบไม่มาแต่เช็คอินแล้ว 2 คน (A ; F ยังไม่มา = ไม่นับ)')
    t.eq([c.total, c.no, c.people], [16, 5, 13], 'ทั้งหมด 16 · ไม่มา 5 · ไม่นับไม่มา 13 (รวม A ที่มาแล้ว)')
    t.eq(c.people - c.noArrived, c.total - c.no, 'ไม่นับไม่มา − ตอบไม่มาแต่มาแล้ว = ทั้งหมด − ไม่มา')
    const v = text(await render(h(RsvpSummary, { parties: rows, totals: U.facetCounts(rows, U.ALL_FACETS), facets: { ...U.ALL_FACETS }, onPick() {} })))
    t.ok(v.includes('แขกทั้งหมด 16 คน') && v.includes('ไม่มา 5 คน'), `การ์ดตัวเลขเดิม — ${v.slice(0, 160)}`)
    t.ok(v.includes('ตัดคนไม่มาแล้ว เหลือ 13 คน (รวมตอบไม่มาแต่เช็คอินแล้ว 2 คน)'), 'บอกที่มาของส่วนต่าง')
    const plain = rows.filter(p => p.id !== A.id)
    t.eq(U.rsvpCounts(plain).noArrived, 0, 'ไม่มีคนตอบไม่มาแต่มาแล้ว')
    const v2 = text(await render(h(RsvpSummary, { parties: plain, totals: U.facetCounts(plain, U.ALL_FACETS), facets: { ...U.ALL_FACETS }, onPick() {} })))
    t.ok(v2.includes(`ตัดคนไม่มาแล้ว เหลือ ${U.rsvpCounts(plain).people} คน`) && !v2.includes('รวมตอบไม่มา'), 'ข้อความเดิมทุกตัวอักษร')
  })

  t.test('รอบ 2: แท็บสรุป — รอตรวจที่เช็คอินแล้วนับในแขก/ยังไม่มีโต๊ะ ตรงกับแท็บแขก ; ยังไม่มา = เดิม', async () => {
    const { eventStats } = await t.load('components/seating/summary/stats.ts')
    const { G, rows } = mk()
    const s = eventStats(null, rows, new Map())
    const all = U.facetCounts(rows, U.ALL_FACETS)
    t.eq(s.unassignedPeople, 7, 'ยังไม่มีโต๊ะ 7 คน (เดิม 4 — ขาด B 3 คน)')
    t.eq(s.unassignedPeople, U.facetPeople(all, 'table', 'unseated'), '= การ์ด "ยังไม่มีโต๊ะ" แท็บแขก')
    t.eq(s.people, U.rsvpCounts(rows).people, '"แขก (ไม่นับที่ตอบไม่มา)" = ตัวเลขแท็บแขก')
    t.eq(s.assignedPeople, 2 + 4, 'มีโต๊ะแล้ว D + E')
    t.eq([s.review, s.parties], [3, 6], 'รอตรวจยังนับ 3 รายการ ; รายชื่อปกติ + รอตรวจที่มาแล้ว')
    const s2 = eventStats(null, [G], new Map())
    t.eq([s2.review, s2.parties, s2.people, s2.unassignedPeople], [1, 0, 0, 0], 'รอตรวจที่ยังไม่มา = ไม่นับ (เดิม)')
  })

  t.test('รอบ 2: หน้าจัดที่นั่ง คิว "ยังไม่มีโต๊ะ" มีชิป "ไม่มา" เมื่อมีคนตอบไม่มาแต่เช็คอินแล้วในคิว (ตัวเลขชิปรวมครบ)', async () => {
    const { SeatEventContext } = await t.load('components/seating/store/EventStore.tsx')
    const { default: AssignBoard } = await t.load('components/seating/guests/AssignBoard.tsx')
    const item = { id: 'T1', type: 'table', x: 5, y: 5, w: 1.8, h: 1.8, rot: 0, shape: 'round', code: 'A1', seats: 10 }
    const chipsOf = async rows => {
      const store = {
        event: { id: 'e1', kids_take_seat: true, layout: { room: { w: 30, d: 20 }, view_rot: 0, items: [item] } },
        parties: rows, partiesById: new Map(rows.map(p => [p.id, p])), groups: [],
        fills: new Map([['T1', { seats: 10, fill: 6, free: 4, state: 'free' }]]),
      }
      const html = await render(h(SeatEventContext.Provider, { value: store }, h(AssignBoard, { assign: async () => 'applied', pending: new Set(), locked: false })))
      const g = /<div role="group" aria-label="ตอบรับ"[^>]*>([\s\S]*?)<\/div>/.exec(html)
      t.ok(!!g, 'มีกลุ่มชิปตอบรับ')
      return Array.from((g ? g[1] : '').matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)).map(m => text(m[1]).trim())
    }
    const { A, rows } = mk()
    t.eq(await chipsOf(rows), ['ทุกสถานะ 7', 'มา 5', 'ไม่มา 2', 'ยังไม่ตอบ 0'], 'คิว 7 = มา 5 + ไม่มา 2 + ยังไม่ตอบ 0')
    t.eq(await chipsOf(rows.filter(p => p.id !== A.id)), ['ทุกสถานะ 5', 'มา 5', 'ยังไม่ตอบ 0'], 'ไม่มีคนแบบนี้ = ซ่อนชิป "ไม่มา" เหมือนเดิม')
    const src = t.readText('components/seating/guests/AssignBoard.tsx')
    t.ok(src.includes("if (rsvp === 'no' && !noInQueue) setRsvp('all')"), 'สลับมาคิว: ล้างตัวกรอง "ไม่มา" เฉพาะเมื่อไม่มีคนในคิว')
    t.ok(/active\.some\(p => p\.rsvp === 'no' && isUnseated\(p\)\)/.test(src), 'คนในคิว = isUnseated (กติกาเดียวกับคิว)')
  })
}
