// ===== ป้ายรายชื่อโต๊ะ (1 โต๊ะต่อ A4 ตั้งบนโต๊ะ) — 11/12/2569 =====
// บอส: "อยากได้ป้ายติดโต๊ะเป็นรายชื่อเลยว่าโต๊ะนี้มีใครนั่งบ้าง ตามผังงานเลย ขนาด A4 ต่อโต๊ะ" + "จะทำการปริ้นออกมาตั้งไว้ที่โต๊ะเลย"
//       + (บ่าย) "รายชื่อต้องเป็น A4 แนวนอนไม่ต้องมีรูปโต๊ะครับ แค่หมายเลขโต๊ะแล้วชื่อแขกตัวใหญ่ๆได้เลย"
// ไม่แตะเน็ต/ฐานข้อมูล — ชื่อสมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const C = await t.load('lib/seatingChairs.ts')
  const M = await t.load('components/seating/print/printModel.ts')
  const D = await t.load('components/seating/print/TableNamesDoc.tsx')
  let n = 0
  const party = (name, o = {}) => ({
    id: `p${++n}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 1, kids: 0, members: null,
    phone: null, line_name: null, note: null, vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'import', token: 't', table_id: null, chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const base = { type: 'table', rot: 0, role: 'guest', w: 1.8, h: 1.8 }
  const a1 = { ...base, id: 'tA1', x: 3, y: 3, shape: 'round', seats: 8, prefix: 'A', num: 1 }
  const A1 = { ...a1, seatno: C.defaultSeatNo(a1, 1) }
  const A2 = { ...base, id: 'tA2', x: 6, y: 3, shape: 'round', seats: 10, prefix: 'A', num: 2 }
  const merge = { g: 'tC22', ox: 0, oy: 0, orot: 0, code: 'C22,C23' }
  const C22 = { ...base, id: 'tC22', x: 10, y: 3, shape: 'round', seats: 10, prefix: 'C', num: 22, merge }
  const C23 = { ...base, id: 'tC23', x: 12, y: 3, shape: 'round', seats: 10, prefix: 'C', num: 23, merge }
  const LONG = { ...base, id: 'tLong', x: 5, y: 9, shape: 'rect', w: 9, h: 1, seats: 18 }
  const event = {
    id: 'e1', slug: 's', name1: 'แอน', name2: 'บอย', event_date: '2026-12-18', kids_take_seat: true,
    layout: { room: { w: 20, d: 12 }, view_rot: 0, items: [A1, A2, C22, C23, LONG] },
  }
  const parties = [
    party('สมชาย ทดลอง', { table_id: 'tA1', chairs: ['r3', 'r4'], adults: 2, nickname: 'ชาย' }),
    party('มาลี ตัวอย่าง', { table_id: 'tA1', chairs: ['r1'] }),
    party('ไม่มา ไม่ได้มา', { table_id: 'tA1', rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0 }),
    party('ตอบไม่มา แต่มา', { table_id: 'tA1', rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0, checked_in_at: '2026-12-18T09:00:00Z', arrived_adults: 2, arrived_kids: 0 }),
    party('รอตรวจ ลงชื่อเอง', { table_id: 'tA1', needs_review: true }),
    party('คณะเพื่อน ทดสอบ', { table_id: 'tC23', adults: 3, members: 'ก้อง ทดสอบ\nเก่ง ทดสอบ' }),
    party('ป้าน้อย ทดสอบ', { table_id: 'tC22' }),
    party('โต๊ะยาว คนแรก', { table_id: 'tLong' }),
  ]
  const tables = M.tableInfos(event)
  const units = D.nameSignUnits(event, parties, tables)
  const byCode = new Map(units.map(x => [x.code, x]))

  t.test('หน่วยป้าย: 1 แผ่นต่อโต๊ะ ; โต๊ะรวมกัน = แผ่นเดียว ; โต๊ะไม่มีเลข/ชื่อ = "โต๊ะยาว"', () => {
    t.eq(units.map(x => x.code).sort(), ['A1', 'A2', 'C22,C23', 'โต๊ะยาว'].sort())
    t.eq(byCode.get('C22,C23').tables.map(x => x.id), ['tC22', 'tC23'])
    const lg = byCode.get('โต๊ะยาว')
    t.ok(lg.noCode && /18 ที่นั่ง/.test(lg.sub), `โต๊ะยาว 18 ที่: ${lg.sub}`)
    t.eq(byCode.get('A2').rows.length, 0, 'โต๊ะว่าง = ไม่มีแถว')
  })

  t.test('ใครอยู่บนป้าย: ตอบไม่มา/รอตรวจ ไม่อยู่ ; ตอบไม่มาแต่เช็คอินแล้ว อยู่', () => {
    const names = byCode.get('A1').rows.map(r => r.name)
    t.ok(names.includes('ตอบไม่มา แต่มา'), 'เช็คอินแล้วอยู่บนป้าย')
    t.ok(!names.includes('ไม่มา ไม่ได้มา'), 'ตอบไม่มา ไม่อยู่')
    t.ok(!names.includes('รอตรวจ ลงชื่อเอง'), 'รอตรวจ ไม่อยู่')
  })

  t.test('เรียงตามเลขที่นั่ง (โต๊ะมีเลขที่นั่ง) — ยังไม่เลือกที่นั่งไว้ท้าย ; แถวขึ้นต้น "ที่ N"', () => {
    const rows = byCode.get('A1').rows
    t.eq(rows.map(r => r.name), ['มาลี ตัวอย่าง', 'สมชาย ทดลอง', 'ตอบไม่มา แต่มา'])
    t.eq(rows[0].seat, 'ที่ 1')
    t.ok(/^ที่ 3/.test(rows[1].seat), rows[1].seat)
    t.eq(rows[2].seat, '')
    t.eq(rows[1].nick, 'ชาย')
    t.eq(rows[1].size, 2)
    t.eq(rows[2].size, 2, 'เช็คอินแล้ว = จำนวนที่มาจริง')
  })

  t.test('โต๊ะรวม: แถวบอกโต๊ะย่อย ; คนที่มาด้วยรวมเป็นบรรทัดเดียว', () => {
    const rows = byCode.get('C22,C23').rows
    t.eq(rows.map(r => r.seat), ['C22', 'C23'])
    t.eq(rows[1].members, 'ก้อง ทดสอบ, เก่ง ทดสอบ')
  })

  t.test('fitNameList: คนน้อย = ตัวใหญ่ ; คนเยอะ = ตัวเล็กลง/หลายคอลัมน์ ; ความสูงที่ประมาณไม่เกินพื้นที่', () => {
    const row = i => ({ id: `r${i}`, seat: '', name: `แขกทดสอบ นามสกุลยาวพอสมควร ${i}`, nick: '', size: 1, members: '' })
    const few = D.fitNameList([1, 2, 3].map(row), 110, false)
    const ten = D.fitNameList(Array.from({ length: 10 }, (_, i) => row(i + 1)), 110, false)
    const many = D.fitNameList(Array.from({ length: 30 }, (_, i) => row(i + 1)), 110, false)
    t.ok(few.fs >= 12, `3 ชื่อ ตัวใหญ่: ${few.fs}`)
    t.ok(few.fs >= ten.fs && ten.fs >= many.fs, `${few.fs} ≥ ${ten.fs} ≥ ${many.fs}`)
    t.ok(many.cols >= 2 && many.fs >= D.NAME_FS_MIN, `30 ชื่อ: ${many.cols} คอลัมน์ ${many.fs}`)
    t.ok(D.fitNameList([], 110, false).fs >= D.NAME_FS_MIN, 'ว่างไม่พัง')
    t.eq(D.splitCols([1, 2, 3, 4, 5], 2), [[1, 2, 3], [4, 5]])
    t.eq(D.splitCols([1], 3), [[1]])
  })

  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToPipeableStream } = req('react-dom/server')
  const render = el => new Promise((resolve, reject) => {
    const chunks = []
    const sink = new Writable({
      write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb() },
      final(cb) { resolve(Buffer.concat(chunks).toString('utf8').replace(/\u0000/g, '')); cb() },
    })
    const s = renderToPipeableStream(el, { onAllReady() { s.pipe(sink) }, onShellError: reject, onError(err) { reject(err) } })
    setTimeout(() => reject(new Error('render timeout')), 10000).unref()
  })
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')

  t.test('ผลตรวจ: โต๊ะรวมที่ไม่มีเลข ไม่ขึ้น "?,?" ; ชื่อโต๊ะขึ้นต้น "โต๊ะ" ไม่ซ้ำคำ ; คนเยอะมาก = 3 คอลัมน์ + เตือนล้น', async () => {
    const mg = { g: 'tL1', ox: 0, oy: 0, orot: 0, code: '?,?' }
    const L1 = { ...base, id: 'tL1', x: 2, y: 2, shape: 'rect', w: 9, h: 1, seats: 18, merge: mg }
    const L2 = { ...base, id: 'tL2', x: 2, y: 3, shape: 'rect', w: 9, h: 1, seats: 18, merge: mg }
    const P1 = { ...base, id: 'tP1', x: 8, y: 8, shape: 'round', seats: 10, name: 'โต๊ะประธาน' }
    const ev2 = { ...event, layout: { ...event.layout, items: [L1, L2, P1] } }
    const ps2 = [party('แขก หนึ่ง', { table_id: 'tL1' }), party('แขก สอง', { table_id: 'tL2' }), party('ประธาน ทดสอบ', { table_id: 'tP1' })]
    const us = D.nameSignUnits(ev2, ps2, M.tableInfos(ev2))
    const lu = us.find(x => x.tables.length === 2)
    t.ok(lu && lu.noCode && lu.code === 'โต๊ะยาว' && /รวม 2 โต๊ะ · 36 ที่นั่ง/.test(lu.sub), `โต๊ะยาวรวม: ${lu && lu.code} | ${lu && lu.sub}`)
    t.eq(lu.rows.map(r => r.name), ['แขก หนึ่ง', 'แขก สอง'])
    const html = await render(React.createElement(D.default, { units: us, members: false }))
    const tx = text(html)
    t.ok(!tx.includes('?'), 'ไม่มี "?" บนป้าย')
    t.ok(tx.includes('โต๊ะประธาน') && !/โต๊ะ\s*\|\s*โต๊ะประธาน/.test(tx), `ไม่ขึ้น "โต๊ะ โต๊ะประธาน": ${tx.slice(0, 200)}`)
    const row = i => ({ id: `r${i}`, seat: '', name: `แขกทดสอบ นามสกุลยาว ${i}`, nick: '', size: 1, members: '' })
    const huge = D.fitNameList(Array.from({ length: 120 }, (_, i) => row(i)), 110, false)
    t.ok(huge.cols === 3, `120 ชื่อ = 3 คอลัมน์: ${huge.cols}`)
    t.ok(D.signOverflows({ id: 'x', tables: [], code: 'A1', noCode: false, sub: '', rows: Array.from({ length: 400 }, (_, i) => row(i)) }, false), '400 ชื่อ = ล้น (แท็บพิมพ์เตือน)')
    t.ok(!D.signOverflows(byCode.get('A1'), false), 'โต๊ะปกติไม่ล้น')
  })

  t.test('เรนเดอร์: A4 แนวนอน หน้าละโต๊ะ ; มีแค่เลขโต๊ะ + ชื่อแขก (ไม่มีรูปโต๊ะ/เลขที่นั่ง/จำนวนคน)', async () => {
    const html = await render(React.createElement(D.default, { event, units, members: false }))
    const tx = text(html)
    t.eq((html.match(/class="sdoc-sheet"/g) || []).length, 4)
    t.ok(/width:\s*277mm/.test(html), 'กว้าง 277 มม. = A4 แนวนอน (ขอบ 10 มม.)')
    t.ok(tx.includes('สมชาย ทดลอง') && tx.includes('มาลี ตัวอย่าง') && tx.includes('ตอบไม่มา แต่มา'), 'ชื่อแขก')
    t.ok(!/ผังที่นั่งโต๊ะ|<svg/.test(html), 'ไม่มีรูปโต๊ะ')
    t.ok(!/ที่ 1|ท่าน|\(ชาย\)|แอน & บอย/.test(tx), 'ไม่มีเลขที่นั่ง/จำนวนคน/ชื่อเล่น/ชื่อบ่าวสาว')
    t.ok(tx.includes('โต๊ะ A1') && tx.includes('C22,C23') && tx.includes('โต๊ะยาว') && tx.includes('18 ที่นั่ง'), 'หัวป้าย')
    t.ok(tx.includes('ยังไม่มีรายชื่อแขกที่โต๊ะนี้'), 'โต๊ะว่าง')
    const withMem = await render(React.createElement(D.default, { event, units, members: true }))
    t.ok(text(withMem).includes('ก้อง ทดสอบ, เก่ง ทดสอบ') && !tx.includes('ก้อง ทดสอบ, เก่ง'), 'คนที่มาด้วย = เลือกแสดงได้')
  })

  t.test('แท็บพิมพ์มีเอกสาร "ป้ายรายชื่อโต๊ะ" + เลือกโต๊ะได้ (ค่าเริ่ม = ทุกโต๊ะที่มีแขก)', () => {
    const pt = t.readText('components/seating/print/PrintTab.tsx')
    t.ok(/key: 'names', label: 'ป้ายรายชื่อโต๊ะ'/.test(pt), 'มีในรายการเอกสาร')
    t.ok(/case 'names':\r?\n\s+return <TableNamesDoc /.test(pt), 'เรนเดอร์ TableNamesDoc')
    t.ok(/nameUnits\.filter\(x => x\.rows\.length > 0\)/.test(pt), 'ค่าเริ่ม = โต๊ะที่มีแขก')
    t.ok(/doc === 'plan' \|\| doc === 'names' \? 'landscape'/.test(pt), 'พิมพ์แนวนอน')
    t.ok(!/namesChart/.test(pt), 'ไม่มีตัวเลือกรูปโต๊ะแล้ว')
  })
}
