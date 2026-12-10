// ===== แท็บ "ผัง" ของงาน = ภาพรวมแขกตามโต๊ะ (ผัง 3 มิติ) — 10/12/2569 =====
// บอส: "หน้านี้จะแก้ไขผังไม่ได้ เพิ่มลบวัตถุไม่ได้ แต่จะใช้เป็นสำหรับดูรายชื่อแขกรวมตามโต๊ะได้ แบบ 3D เหมือนตอนเพิ่มแขกเข้าโต๊ะ"
//       + "การแก้ไขผังต่างๆได้ จะต้องเข้าไปที่เมนูผังสถานที่อย่างเดียว"
//       + "กดเข้าไปตามโต๊ะก็สามารถย้าย หรือเพิ่มแขกเข้าโต๊ะได้เลย"
// ไม่แตะเน็ต/ฐานข้อมูล — ชื่อสมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const C = await t.load('lib/seatingChairs.ts')
  let n = 0
  const party = (name, o = {}) => ({
    id: `p${++n}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 1, kids: 0, members: null,
    phone: null, line_name: null, note: null, vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'import', token: 't', table_id: null, chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const rb = { id: 'tC', type: 'table', x: 5, y: 5, rot: 0, shape: 'round', role: 'guest', w: 1.8, h: 1.8, seats: 8, code: 'C22' }
  const R = { ...rb, seatno: C.defaultSeatNo(rb, 1) }
  const doc = { room: { w: 20, d: 12 }, view_rot: 0, items: [R] }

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
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ')
  const count = (s, w) => s.split(w).length - 1

  t.test('แท็บผังไม่มีตัวแก้ผังแล้ว — ใช้ผัง 3 มิติของหน้าต่างเลือกโต๊ะ (browse) + ตัวจัดเดียวกับแท็บแขก', () => {
    const lt = t.readText('components/seating/editor/LayoutTab.tsx')
    t.ok(!/<Editor\b|from '\.\/Editor'|seat_save_layout/.test(lt), 'ไม่มี Editor / ไม่บันทึกผังจากแท็บนี้')
    t.ok(/<TablePicker\r?\n\s+browse\r?\n/.test(lt) && /ids=\{NO_IDS\}/.test(lt), 'TablePicker browse ไม่มีใครถูกเลือกไว้')
    t.ok(/onPick=\{\(ids, tableId, startChair\) => void runAssign\(ids, tableId, startChair\)\}/.test(lt), 'ย้ายโต๊ะ = runAssign (ตัวเดียวกับแท็บแขก)')
    t.ok(/onRemove=\{id => void runAssign\(\[id\], null\)\}/.test(lt), 'เอาออก = runAssign')
    t.ok(/onAdd=\{tableId => setAddFor\(\{ tableId \}\)\}/.test(lt) && /<TableGuestsDialog/.test(lt), 'เพิ่มแขกเข้าโต๊ะ = TableGuestsDialog')
    t.ok(/\{assignDialog\}/.test(lt) && /<ActionToast /.test(lt) && /<ChairPickerDialog /.test(lt), 'ถามก่อนจัดเกิน + ย้อนกลับ + เลือกที่นั่ง')
    const gt = t.readText('components/seating/guests/GuestsTab.tsx')
    t.ok(/useRunAssign\(\{/.test(gt) && !/async function saveNumbering/.test(gt), 'แท็บแขกใช้ hook เดียวกัน (ไม่มีสำเนา)')
    const sh = t.readText('components/seating/event/EventShell.tsx')
    t.ok(/layout: LayoutTab/.test(sh), 'แท็บผังยังเป็น LayoutTab')
  })

  t.test('TablePicker browse: แตะโต๊ะตอนไม่ได้ย้ายใคร = เพิ่มแขก ; ไม่มีโต๊ะแนะนำ ; ความสูงคงที่', () => {
    const tp = t.readText('components/seating/guests/TablePicker.tsx')
    t.ok(/if \(browse && !moveP\) \{ if \(tableId && !locked\) onAdd\?\.\(tableId\); return \}/.test(tp), 'pick: ไม่ได้ย้าย = onAdd')
    t.ok(/suggestions=\{q \|\| browse \? null : calc\.suggestions\}/.test(tp) && /!q && !browse && calc\.suggestions\.length > 0/.test(tp), 'ไม่มีโต๊ะแนะนำ')
    t.ok(/height=\{browse \? /.test(tp), 'กล่องผังสูงคงที่ในหน้า')
    t.ok(/browse \? \(\r?\n\s+<section aria-label="ผังแขกตามโต๊ะ"/.test(tp), 'ไม่ใช่หน้าต่าง')
    t.ok(/\|\| locked \|\| !canSeat\) \{ setSel\(hit\); return \}/.test(tp), 'เก้าอี้มีคน/งานล็อก = ดูการ์ด ; เก้าอี้ว่าง = เลือกแขกนั่ง (10/12/2569 บอส: กดตามเก้าอี้ได้เลย)')
    t.ok(/onRemove=\{removeParty\}\r?\n\s+onMove=\{startMove\}/.test(tp), 'การ์ดมีเอาออก/ย้ายโต๊ะทั้งสองแบบ')
    const p3 = t.readText('components/seating/guests/TablePick3d.tsx')
    t.ok(/if \(height\) \{ box\.style\.height = height; return \}/.test(p3), 'height = ไม่วัดตามหน้าต่าง')
  })

  t.test('การ์ดโต๊ะแบบ browse: รายชื่อ + เอาออก/ย้ายโต๊ะ + "เพิ่มแขกเข้าโต๊ะนี้" ; เก้าอี้ว่างกดไม่ได้', async () => {
    const { PickCard } = await t.load('components/seating/guests/TablePicker.tsx')
    const { tableInfoOf } = await t.load('components/seating/guests/TableButton.tsx')
    const info = tableInfoOf(doc).byId.get('tC')
    const a = party('สมชาย ใจดี', { table_id: 'tC', chairs: ['r1', 'r2'], adults: 2 })
    const b = party('มานี มีนา', { table_id: 'tC', chairs: ['r3'] })
    const list = [a, b]
    const chairs = new Map()
    for (const p of list) for (const k of C.validChairs(R, p.chairs)) chairs.set(k, p)
    const calls = []
    const props = (o = {}) => ({
      sel: { tableId: 'tC', chair: null }, t: info, fill: 3, need: 0, seats: { list, chairs }, item: R,
      movingIds: new Set(), current: false, locked: false, kts: true, mover: '', listAll: true, addMode: true,
      onTable() {}, onAssign: id => calls.push(['add', id]), onChair: (...x) => calls.push(['chair', ...x]), onClose() {},
      onRemove: id => calls.push(['remove', id]), onMove: id => calls.push(['move', id]), ...o,
    })
    const html = await render(h(PickCard, props()))
    const v = text(html)
    t.ok(v.includes('คนที่โต๊ะนี้ · 2 รายชื่อ'), 'รายชื่อทุกคน')
    t.eq([count(v, 'เอาออก'), count(v, 'ย้ายโต๊ะ')], [2, 2], 'เอาออก/ย้ายโต๊ะได้ทุกคน')
    t.ok(v.includes('เพิ่มแขกเข้าโต๊ะนี้') && !v.includes('จัดลงโต๊ะนี้') && !v.includes('อยู่โต๊ะนี้แล้ว'), 'ปุ่มล่าง = เพิ่มแขก')
    t.eq(count(html, 'disabled=""'), 5, 'เก้าอี้ว่าง 5 ตัว กดไม่ได้ (ไม่มีคนกำลังจัด)')
    const moving = text(await render(h(PickCard, props({ addMode: false, mover: 'มานี มีนา', movingIds: new Set([b.id]) }))))
    t.ok(moving.includes('จัดลงโต๊ะนี้') && !moving.includes('เพิ่มแขกเข้าโต๊ะนี้'), 'กำลังย้าย = ปุ่มจัดลงโต๊ะเดิม')
    const locked = text(await render(h(PickCard, props({ locked: true }))))
    t.ok(locked.includes('สมชาย ใจดี') && count(locked, 'เอาออก') === 0 && !locked.includes('เพิ่มแขกเข้าโต๊ะนี้'), 'งานล็อก = ดูรายชื่ออย่างเดียว')
  })

  t.test('แถบผังสถานที่: แก้ผังที่เมนูผังสถานที่เท่านั้น ; ไม่มีเลิกผูก', () => {
    // (ชุดทดสอบโหลด next/link ไม่ได้ — ตรวจจากโค้ด)
    const bar = t.readText('components/seating/editor/LayoutLinkBar.tsx')
    t.ok(/แก้ผังได้ที่เมนู &quot;ผังสถานที่&quot; เท่านั้น/.test(bar) && /href=\{`\/seating\/venues\/\$\{event\.venue_id\}`\}/.test(bar), 'ผูกอยู่: ปุ่มไปหน้าแก้ผังสถานที่นั้น')
    t.ok(!/เลิกผูก|seat_update_event/.test(bar.replace(/^\/\/.*$/gm, '')), 'ไม่มีปุ่มเลิกผูก')
    t.ok(/\{canLink && \(/.test(bar) && /ใช้ผังสถานที่ล่าสุด \+ ผูกไว้/.test(bar) && /ให้ผู้จัดการกดผูกผังสถานที่/.test(bar), 'ไม่ผูก: ผู้จัดการผูกได้ / คนอื่นเห็นคำบอก')
  })

  t.test('10/12/2569 การ์ดจำนวนคน: นับตามที่นั่งที่ใช้ · เรียงน้อย → มาก · โต๊ะว่าง = 0 · ต่อสายกรอบ + กล้อง', async () => {
    const { tableSizeGroups } = await t.load('components/seating/guests/TablePicker.tsx')
    const T = (id, code) => ({ id, code })
    const list = [T('a', 'A1'), T('b', 'A2'), T('c', 'A3'), T('d', 'B1'), T('e', 'B2')]
    const fills = new Map([['a', { fill: 4 }], ['b', { fill: 3 }], ['c', { fill: 4 }], ['e', { fill: 11 }]])
    const g = tableSizeGroups(list, fills)
    t.eq(g.map(x => [x.n, x.tables.map(y => y.code)]), [[0, ['B1']], [3, ['A2']], [4, ['A1', 'A3']], [11, ['B2']]], 'กลุ่มตามจำนวนคน (โต๊ะเกินก็นับจริง)')
    t.eq(tableSizeGroups([], fills), [], 'ไม่มีโต๊ะ = ไม่มีการ์ด')
    const tp = t.readText('components/seating/guests/TablePicker.tsx')
    t.ok(/browse && mode === '3d' && event && sizeGroups\.length > 0 && !mergeBase && \(/.test(tp), 'การ์ดเฉพาะแท็บผังภาพรวมงาน แบบผัง 3D')
    t.ok(/boxIds=\{boxIds\}\r?\n\s+boxFly=\{boxFly\}/.test(tp), 'ส่งกรอบ + กล้องให้ผัง')
    t.ok(/setBoxN\(n\); setSel\(null\); setFocus\(null\); setBoxFly\(f => f \+ 1\)/.test(tp) && /if \(n === boxN\) \{ setBoxN\(null\); return \}/.test(tp), 'แตะ = กรอบ + กล้อง ; แตะซ้ำ = ซ่อน')
    t.ok(/BOX_COLOR_UI = '#EA580C'/.test(tp) && /PICK_BOX_COLOR = '#EA580C'/.test(t.readText('lib/seatingMap3d.ts')), 'สีส้มเดียวกันทั้งการ์ดและผัง')
    const pv = t.readText('components/seating/map3d/PickViewer.tsx')
    t.ok(/engRef\.current\?\.fitItems\(boxRef\.current\)/.test(pv) && /boxes: boxIdx/.test(pv), 'PickViewer: กรอบ + กล้อง')
  })

  t.test('10/12/2569 การ์ดสรุปที่นั่ง: ทั้งหมด = ว่าง + มีแขกแล้ว · คนเกินเก้าอี้ = เก้าอี้เสริม (ไม่นับในที่นั่ง) · เฉพาะแท็บผังภาพรวมงาน', async () => {
    const { seatTotals } = await t.load('components/seating/guests/TablePicker.tsx')
    const T = (id, seats) => ({ id, seats })
    const list = [T('a', 10), T('b', 10), T('c', 8), T('d', 12)]
    const fills = new Map([['a', { fill: 10 }], ['b', { fill: 4 }], ['d', { fill: 14 }]])
    t.eq(seatTotals(list, fills), { tables: 4, seats: 40, taken: 26, free: 14, extra: 2 })
    t.eq(seatTotals([], fills), { tables: 0, seats: 0, taken: 0, free: 0, extra: 0 }, 'ไม่มีโต๊ะ')
    t.eq(seatTotals([T('x', 0)], new Map([['x', { fill: 3 }]])), { tables: 1, seats: 0, taken: 0, free: 0, extra: 3 }, 'โต๊ะ 0 ที่ = คนเป็นเก้าอี้เสริมทั้งหมด')
    const tp = t.readText('components/seating/guests/TablePicker.tsx')
    t.ok(/\{browse && event && totals && <SeatStats s=\{totals\} \/>\}/.test(tp), 'แสดงเฉพาะ browse (แท็บผังภาพรวมงาน)')
    t.ok(/seatTotals\(info\.list, fills\)/.test(tp), 'ใช้ fills ชุดเดียวกับสีโต๊ะ')
    for (const w of ['ที่นั่งทั้งหมด', 'ที่นั่งว่าง', 'ที่นั่งมีแขกแล้ว']) t.ok(tp.includes(`label: '${w}'`), `การ์ด "${w}"`)
  })
}
