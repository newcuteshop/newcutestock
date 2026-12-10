// ===== หน้าต่างโต๊ะในหน้าจัดที่นั่ง (บอสสั่ง 07/12/2569: แตะโต๊ะในผังแล้วเลือกรายชื่อแขกให้นั่งได้เลย) =====
// เรนเดอร์ TableGuestsDialog จริง (react-dom/server) ด้วยข้อมูลสมมติ — ไม่แตะเน็ต/ฐานข้อมูล
// ตรวจ: หัว "โต๊ะ A21" + ความเต็ม/ที่ว่าง · คนที่นั่งโต๊ะนี้ + "เอาออก" · ปุ่มติ๊กแขกที่ไฟล์ระบุโต๊ะ · แขกที่ไฟล์ระบุขึ้นก่อน
//       ไม่แสดงรอตรวจ/ตอบไม่มา/คนที่นั่งโต๊ะนี้แล้ว · ป้าย "ชื่อซ้ำ" · แสดงทีละ 100 แถว + "แสดงเพิ่ม" · งานล็อก = ดูอย่างเดียว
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
  const { default: TableGuestsDialog } = await t.load('components/seating/guests/TableGuestsDialog.tsx')

  const T1 = '11111111-1111-4111-8111-111111111111'
  const T2 = '22222222-2222-4222-8222-222222222222'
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
  const seated = [
    party('สมชาย ใจดี', { table_id: T1, adults: 2, rsvp: 'yes', rsvp_adults: 2, rsvp_kids: 0 }),
    party('สมหญิง รักดี', { table_id: T1, adults: 3, nickname: 'หญิง' }),
  ]
  const fileGuests = [
    party('ฮานะ ไฟล์หนึ่ง', { note: 'ความสำคัญ A · โต๊ะในไฟล์ A21' }),
    party('ฮิโระ ไฟล์สอง', { note: 'เชิญแล้ว รอตอบ · โต๊ะในไฟล์ a21', side: 'bride' }),
    party('ฮาจิ ไฟล์สาม', { note: 'โต๊ะในไฟล์ A21 · เชิญทาง LINE', adults: 2 }),
  ]
  const others = [
    party('ไม่ตรง ไฟล์ A210', { note: 'โต๊ะในไฟล์ A210' }),
    party('รอตรวจ ซ่อนไว้', { note: 'โต๊ะในไฟล์ A21', needs_review: true }),
    party('ตอบไม่มา ซ่อนไว้', { note: 'โต๊ะในไฟล์ A21', rsvp: 'no' }),
    party('นั่งโต๊ะอื่น อยู่แล้ว', { table_id: T2, note: 'โต๊ะในไฟล์ A21' }),
    party('ชื่อซ้ำ เหมือนกัน'),
    party('ชื่อซ้ำ เหมือนกัน', { side: 'bride' }),
  ]
  const bulk = Array.from({ length: 150 }, (_, i) => party(`ฮัลโหล แขก${String(i + 1).padStart(3, '0')}`))
  const parties = [...seated, ...fileGuests, ...others, ...bulk]
  const store = {
    event: { id: 'e1', kids_take_seat: true, layout: { room: { w: 30, d: 20 }, view_rot: 0, items: [] } },
    parties,
    partiesById: new Map(parties.map(p => [p.id, p])),
    groups: [],
    fills: new Map(),
  }
  const item = { id: T1, type: 'table', x: 5, y: 5, w: 1.8, h: 1.8, rot: 0, shape: 'round', code: 'A21', seats: 10 }
  const table = {
    id: T1, code: 'A21', title: '', fill: { seats: 10, fill: 5, free: 5, state: 'free' }, role: 'guest', parties: seated, item,
  }
  const codes = new Map([[T1, 'A21'], [T2, 'B3']])
  const props = (o = {}) => ({
    table, locked: false, pending: new Set(), covered: false, codes,
    onMove: async () => 'applied', onSeatChart: () => {}, onClose: () => {}, ...o,
  })
  const view = o => render(h(SeatEventContext.Provider, { value: store }, h(TableGuestsDialog, props(o))))

  t.test('หัว + คนที่นั่งโต๊ะนี้ + ปุ่มติ๊กตามไฟล์ + รายชื่อเพิ่ม (100 แถวแรก)', async () => {
    const html = await view()
    const v = text(html)
    t.ok(v.includes('โต๊ะ A21'), 'หัว "โต๊ะ A21"')
    t.ok(v.includes('5/10 · ว่าง') && v.includes('ว่าง 5 ที่'), 'ความเต็ม 5/10 + ว่าง 5 ที่')
    t.ok(v.includes('นั่งโต๊ะนี้ (2)'), '"นั่งโต๊ะนี้ (2)"')
    t.ok(v.includes('สมหญิง รักดี (หญิง)'), 'ชื่อ (ชื่อเล่น)')
    t.eq((v.match(/เอาออก/g) ?? []).length, 2, 'ปุ่ม "เอาออก" ทุกกลุ่มที่นั่งอยู่')
    t.ok(!v.includes('เลือกเลขที่นั่ง'), 'โต๊ะไม่มีเลขที่นั่ง = ไม่มีปุ่มเลือกเลขที่นั่ง')
    t.ok(v.includes('เลือกแขกที่ไฟล์ระบุโต๊ะ A21 (3)'), 'ปุ่มติ๊กแขกที่ไฟล์ระบุ (3) — ไม่นับ A210/รอตรวจ/ไม่มา/นั่งโต๊ะอื่นแล้ว')
    t.ok(v.includes('เพิ่มแขกลงโต๊ะนี้'), 'หัวข้อเพิ่มแขก')
    // ยังไม่มีโต๊ะ: 3 ไฟล์ + A210 + ชื่อซ้ำ 2 + 150 = 156 ; ทั้งหมด = + นั่งโต๊ะอื่น 1 = 157
    t.ok(v.includes('ยังไม่มีโต๊ะ (156)') && v.includes('ทั้งหมด (157)'), 'จำนวนในตัวกรอง')
    const boxes = html.match(/type="checkbox"/g) ?? []
    t.eq(boxes.length, 100, 'แสดง 100 แถวแรก')
    t.ok(v.includes('แสดงเพิ่ม (เหลืออีก 56)'), 'ปุ่มแสดงเพิ่ม')
    const rows = [...html.matchAll(/type="checkbox"[\s\S]*?<span class="block break-words text-sm font-medium text-gray-900">([^<]+)</g)].map(m => m[1])
    t.eq(rows.slice(0, 3).sort(), ['ฮาจิ ไฟล์สาม', 'ฮานะ ไฟล์หนึ่ง', 'ฮิโระ ไฟล์สอง'], 'แขกที่ไฟล์ระบุโต๊ะนี้ขึ้นก่อน')
    t.ok(!v.includes('รอตรวจ ซ่อนไว้') && !v.includes('ตอบไม่มา ซ่อนไว้'), 'ไม่แสดงรอตรวจ/ตอบไม่มา')
    t.ok(!v.includes('นั่งโต๊ะอื่น อยู่แล้ว'), 'โหมด "ยังไม่มีโต๊ะ" ไม่แสดงคนที่มีโต๊ะแล้ว')
    t.eq((v.match(/สมชาย ใจดี/g) ?? []).length, 1, 'คนที่นั่งโต๊ะนี้ไม่อยู่ในรายชื่อเพิ่ม')
    t.eq((v.match(/ชื่อซ้ำ 2 รายการ/g) ?? []).length, 2, 'ป้ายชื่อซ้ำ')
    t.eq((v.match(/ไฟล์ระบุโต๊ะนี้/g) ?? []).length, 3, 'ป้าย "ไฟล์ระบุโต๊ะนี้" 3 แถว')
    t.ok(v.includes('ความสำคัญ A · โต๊ะในไฟล์ A21'), 'หมายเหตุบรรทัดเดียว')
    t.ok(v.includes('เลือก 0 รายชื่อ (0 คน) · ว่าง 5 ที่'), 'แถบล่าง')
    t.ok(v.includes('จัดลงโต๊ะนี้'), 'ปุ่มจัดลงโต๊ะนี้')
    t.ok(/<input[^>]*type="search"[^>]*class="input/.test(html), 'ช่องค้นหาใช้ .input (16px)')
    t.ok(!/[A-Za-z]{3,}/.test(v.replace(/LINE|A210|A21|B3/g, '')), 'ข้อความภาษาไทยเท่านั้น')
  })

  t.test('10/12/2569 แตะเก้าอี้ว่าง (ผังภาพรวมงาน): หน้าต่าง "เลือกแขกนั่งที่นั่ง N" + ปุ่ม "นั่งที่นี่" ของคนที่นั่งโต๊ะนี้ ; ไม่ส่งเก้าอี้ = แบบเดิม', async () => {
    const html = await view({ chair: { key: 'r3', label: '3' }, onChairPick() {} })
    const v = text(html)
    t.ok(v.includes('โต๊ะ A21 · ที่นั่ง 3'), 'หัว = โต๊ะ + ที่นั่งที่แตะ')
    t.ok(v.includes('เลือกแขกนั่งที่นั่ง 3'), 'หัวข้อเลือกแขก')
    t.eq((html.match(/aria-label="ให้ [^"]+ นั่งที่นั่ง 3"/g) ?? []).length, 2, 'คนที่นั่งโต๊ะนี้อยู่แล้ว = ปุ่ม "นั่งที่นี่" ทุกกลุ่ม')
    t.ok(v.includes('ให้นั่งที่นั่ง 3') && !v.includes('จัดลงโต๊ะนี้'), 'ปุ่มล่าง = "ให้นั่งที่นั่ง 3"')
    const plain = text(await view({ chair: { key: 'r3', label: '' }, onChairPick() {} }))
    t.ok(plain.includes('โต๊ะ A21 · เก้าอี้ที่แตะ') && plain.includes('ให้นั่งเก้าอี้ที่แตะ'), 'โต๊ะยังไม่มีเลข = "เก้าอี้ที่แตะ"')
    const old = text(await view())
    t.ok(!old.includes('นั่งที่นี่') && old.includes('จัดลงโต๊ะนี้') && !old.includes('· ที่นั่ง'), 'ไม่ส่งเก้าอี้ = เหมือนเดิม')
    const lock = text(await view({ locked: true, chair: { key: 'r3', label: '3' }, onChairPick() {} }))
    t.ok(!lock.includes('นั่งที่นี่') && !lock.includes('ให้นั่ง'), 'งานล็อก = ไม่มีปุ่มจัด')
    const src = t.readText('components/seating/guests/TableGuestsDialog.tsx')
    t.ok(/if \(chairMode\) \{\s+if \(ids\.length > 0 && !busyRef\.current && !locked && !chairTakenBy\) onChairPick\?\.\(ids\)\s+return/.test(src), 'กดปุ่ม = ส่งรายชื่อให้ผู้เรียกจัดลงเก้าอี้นั้น')
  })

  t.test('10/12/2569 แตะเก้าอี้: มีคนนั่งตัวนั้นแล้วระหว่างเปิดหน้าต่าง = เตือน + กดจัดไม่ได้ ; กลุ่มที่ไม่ใช้ที่นั่ง = ไม่มีปุ่ม "นั่งที่นี่"', async () => {
    const CH = await t.load('lib/seatingChairs.ts')
    const nItem = { ...item, seatno: CH.defaultSeatNo(item) }
    const keys = CH.perimeterKeys(nItem)
    const sitA = { ...seated[0], chairs: [keys[0], keys[1]] }
    const decl = { ...seated[1], rsvp: 'no' }
    const nTable = { ...table, item: nItem, parties: [sitA, decl] }
    const lab = CH.seatLabel(nItem, keys[0])
    const html = await view({ table: nTable, chair: { key: keys[0], label: lab }, onChairPick() {} })
    const v = text(html)
    t.ok(v.includes(`ที่นั่ง ${lab}เพิ่งมี ${sitA.name} นั่งแล้ว`), 'เตือนว่าเก้าอี้มีคนนั่งแล้ว')
    t.ok(/<button[^>]*disabled=""[^>]*>[^<]*ให้นั่งที่นั่ง/.test(html) || /disabled=""[^>]*>(<[^>]+>)*ให้นั่งที่นั่ง/.test(html), 'ปุ่ม "ให้นั่ง…" กดไม่ได้')
    t.eq((html.match(/aria-label="ให้ [^"]+ นั่งที่นั่ง/g) ?? []).length, 1, 'ตอบไม่มา = ไม่มีปุ่ม "นั่งที่นี่" (เหลือ 1 กลุ่ม)')
    const free = text(await view({ table: nTable, chair: { key: keys[5], label: CH.seatLabel(nItem, keys[5]) }, onChairPick() {} }))
    t.ok(!free.includes('นั่งแล้ว — ปิดหน้าต่างนี้'), 'เก้าอี้ว่าง = ไม่เตือน')
    // กลุ่มที่ตอบไม่มาแต่ยังถือเก้าอี้ (ผังแสดงว่าว่าง) = ไม่บล็อก
    const declHold = { ...decl, chairs: [keys[6]] }
    const dv = text(await view({ table: { ...nTable, parties: [sitA, declHold] }, chair: { key: keys[6], label: CH.seatLabel(nItem, keys[6]) }, onChairPick() {} }))
    t.ok(!dv.includes('นั่งแล้ว — ปิดหน้าต่างนี้'), 'เก้าอี้ของกลุ่มที่ไม่ใช้ที่นั่ง = ว่าง ไม่เตือน')
  })

  t.test('งานล็อก = ดูอย่างเดียว (ไม่มีเพิ่ม/เอาออก)', async () => {
    const v = text(await view({ locked: true }))
    t.ok(v.includes('ดูรายชื่อได้อย่างเดียว'), 'แจ้งว่าล็อก')
    t.ok(v.includes('นั่งโต๊ะนี้ (2)'), 'ยังเห็นคนที่นั่ง')
    t.ok(!v.includes('เอาออก') && !v.includes('จัดลงโต๊ะนี้') && !v.includes('เพิ่มแขกลงโต๊ะนี้'), 'ไม่มีปุ่มแก้ไข')
  })

  t.test('โต๊ะมีเลขที่นั่ง → ปุ่ม "เลือกเลขที่นั่ง"', async () => {
    const numbered = { ...item, seatno: { scheme: 'cw', start: 1, labels: { c0: '1', c1: '2', c2: '3' } } }
    const v = text(await view({ table: { ...table, item: numbered } }))
    t.ok(v.includes('เลือกเลขที่นั่ง'), 'มีปุ่มเลือกเลขที่นั่ง')
  })

  t.test('โต๊ะเกินอยู่แล้ว + ยังไม่ติ๊ก = ไม่เตือน "จะเกิน" (แจ้งแยกว่าเกินอยู่แล้ว)', async () => {
    const over = { ...table, fill: { seats: 10, fill: 11, free: 0, state: 'over' } }
    const v = text(await view({ table: over }))
    t.ok(v.includes('เลือก 0 รายชื่อ (0 คน) · ว่าง 0 ที่'), 'แถบล่าง 0 รายชื่อ')
    t.ok(!v.includes('จะเกินที่นั่ง'), 'ไม่มีคำเตือน "จะเกินที่นั่ง" ตอนยังไม่ติ๊ก')
    t.ok(v.includes('โต๊ะนี้เกินที่นั่งอยู่แล้ว 1 ที่'), 'แจ้งว่าเกินอยู่แล้ว')
  })

  t.test('ตัวกรองฝ่าย / ติ๊กที่ถูกย้ายจากเครื่องอื่น / ช่องค้นหาสั้น (ตรวจโค้ด)', () => {
    const src = t.readText('components/seating/guests/TableGuestsDialog.tsx')
    t.eq((src.match(/p\.side === side \|\| p\.side === 'both'/g) ?? []).length, 2, 'ฝ่ายเจ้าบ่าว/เจ้าสาว รวมแขกทั้งสองฝ่าย (ตัวกรอง + จำนวน)')
    t.ok(/placeholder="ค้นหาชื่อ ชื่อเล่น เบอร์"/.test(src), 'placeholder สั้นพอสำหรับจอ 375px')
    t.ok(/useState<ReadonlyMap<string, string \| null>>/.test(src), 'ติ๊กจำโต๊ะของแขกตอนติ๊ก')
    t.ok(/\(p\.table_id \?\? null\) !== at\) gone \+= 1/.test(src), 'แขกถูกย้ายโต๊ะหลังติ๊ก = ไม่นับ')
    t.ok(/ย้ายจากโต๊ะอื่น \{movingCount\} รายชื่อ/.test(src), 'แถบล่างบอกจำนวนที่จะย้ายจากโต๊ะอื่นก่อนกด')
    t.ok(/tickedSeats > 0[\s\S]{0,40}\? Math\.max\(0, Math\.min\(tickedSeats/.test(src), 'คำเตือนเกินคิดเฉพาะส่วนที่ติ๊ก')
    const picker = t.readText('components/seating/guests/ChairPickerDialog.tsx')
    t.ok(/notify \? \{ notify: t => \{ if \(t\.ok\) notify\(t\); else err = t\.text \} \}/.test(picker), 'ผังที่นั่งที่เปิดจากหน้าต่างโต๊ะ: สำเร็จ → หน้าต่างโต๊ะ ; ผิดพลาด → ในผังที่นั่ง')
    const board = t.readText('components/seating/guests/AssignBoard.tsx')
    t.ok(/notify=\{pickerFor\.notify\}/.test(board), 'ส่ง notify ให้ผังที่นั่ง')
    t.ok(/restoreFocus\(tableReturnFocus\)/.test(board) && /restoreFocus\(pickerReturnFocus\)/.test(board), 'ปิดหน้าต่างแล้วคืนโฟกัส')
  })

  t.test('ผังในหน้าจัดที่นั่ง = หน้าตา/ทิศเดียวกับตัวแก้ผัง + คลิกเมาส์โดนโต๊ะ', () => {
    const src = t.readText('components/seating/guests/AssignMap.tsx')
    t.ok(/objectLabels=\{false\}/.test(src), 'AssignMap ส่ง objectLabels={false}')
    t.ok(/viewRotation=\{0\}/.test(src), 'ไม่หมุนตาม view_rot (เหมือนแท็บผัง)')
    t.ok(/useMemo\(\(\) => docBBox\(doc\), \[doc\]\)/.test(src) && !/viewTransform/.test(src), 'กรอบซูม = docBBox แบบตัวแก้ผัง')
    t.ok(/bgUrl=\{bgUrl\}/.test(src) && /showGrid/.test(src), 'รูปพื้นหลัง + ตาราง เหมือนตัวแก้ผัง')
    t.ok(/TAP_SLOP_PX/.test(src), 'แตะพลาดใกล้โต๊ะ = โต๊ะที่ใกล้ที่สุด')
    const svg = t.readText('components/seating/map/LayoutSvg.tsx')
    t.ok(/document\.elementFromPoint\(e\.clientX, e\.clientY\)/.test(svg), 'LayoutSvg หาชิ้นจากจุดคลิก (pointer capture ทำให้เป้าคลิกเป็น <svg>)')
    const board = t.readText('components/seating/guests/AssignBoard.tsx')
    t.ok(/setTableDialog\(tableId\)/.test(board), 'แตะโต๊ะโดยไม่เลือกชื่อ = เปิดหน้าต่างโต๊ะ')
    t.ok(/selected\.size > 0 && !locked\) void move\(Array\.from\(selected\), tableId\)/.test(board), 'เลือกชื่อไว้แล้วแตะโต๊ะ = ย้ายเหมือนเดิม')
  })
}
