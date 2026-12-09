// ===== หน้าต่างเลือกโต๊ะ: เกือบเต็มจอ + เอาคนออก / ย้ายโต๊ะ — 09/12/2569 =====
// (บอส 09/12/2569: "ยกเลิกปุ่ม ให้ชื่อแขกนั่งแทน แล้วเปลี่ยนเป็นปุ่มย้ายโต๊ะ" — ปุ่มนั่งแทนเอาออกแล้ว)
// บอส: "ขยายป็อปอัพนี้ให้เกือบเต็มจอเลยครับ สามารถกดเข้าไปที่โต๊ะนั้น แล้วเอาคนออกจากโต๊ะนั้นได้
//       และสามารถเอาคนที่กดอยู่เข้าไปแทนได้ตามต้องการ"
// ไม่แตะเน็ต/ฐานข้อมูล — ข้อมูลสมมติทั้งหมด (ฝั่งฐานข้อมูล: tools/db-tests/tests/103-seat-replace-swap.mjs)
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const C = await t.load('lib/seatingChairs.ts')
  const CM = await t.load('components/seating/guests/chairMoves.ts')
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
  const R = { ...rb, seatno: C.defaultSeatNo(rb, 1) } // r1..r8 = 1..8
  const doc = { room: { w: 20, d: 12 }, view_rot: 0, items: [R] }
  const plain = { ...rb, id: 'tP', code: 'P1', seatno: null }
  const docPlain = { room: { w: 20, d: 12 }, view_rot: 0, items: [plain] }

  t.test('replaceMoves: คนที่ออกล้างที่นั่ง + คนที่เข้าได้เก้าอี้ของเขา (ส่งครั้งเดียว)', () => {
    const a = party('สมชาย ใจดี', { table_id: 'tC', chairs: ['r1', 'r2'], adults: 2 })
    const out = party('มานี มีนา', { table_id: 'tC', chairs: ['r3', 'r4'], adults: 2 })
    const b = party('ปิติ ยินดี', { table_id: 'tC', chairs: ['r6'] })
    const m1 = party('ชูใจ รักเรียน')
    const all = [a, out, b, m1]
    const r = CM.replaceMoves(doc, all, out.id, [m1.id], true)
    t.eq(r.tableId, 'tC')
    t.eq(r.moves[0], { party_id: out.id, table_id: null, chairs: null }, 'ข้อแรก = คนที่ออก ล้างที่นั่ง')
    const mine = r.moves.find(m => m.party_id === m1.id)
    t.eq([mine.table_id, mine.chairs], ['tC', ['r3']], '1 คน = เก้าอี้แรกของคนที่ออก (เลข 3)')
    t.eq(r.rest.find(p => p.id === out.id).table_id, null, 'rest = หลังคนนั้นลุก')
    // 3 คนเข้าแทน 2 ที่: ได้ 3, 4 แล้วต่อเก้าอี้ว่างถัดไป ไม่ทับใคร
    const big = party('วีระ กล้าหาญ', { adults: 3 })
    const r3 = CM.replaceMoves(doc, [...all, big], out.id, [big.id], true)
    const ch = r3.moves.find(m => m.party_id === big.id).chairs
    t.ok(ch.length === 3 && ch.includes('r3') && ch.includes('r4'), `ได้เก้าอี้ของคนที่ออกครบ + อีก 1 (${ch})`)
    t.ok(!ch.some(k => ['r1', 'r2', 'r6'].includes(k)), 'ไม่ทับคนที่ยังนั่งอยู่')
    // คนที่กำลังจัดนั่งโต๊ะนี้อยู่แล้ว (เก้าอี้ 8) → ย้ายมาเก้าอี้ของคนที่ออก
    const here = party('สมศรี มีสุข', { table_id: 'tC', chairs: ['r8'] })
    const rh = CM.replaceMoves(doc, [...all, here], out.id, [here.id], true)
    t.eq(rh.moves.find(m => m.party_id === here.id).chairs, ['r3'], 'ย้ายในโต๊ะเดิมไปเก้าอี้ของคนที่ออก')
    // คนที่ออกยังไม่เลือกที่นั่ง = ระบบเลือกให้ (ไม่ทับใคร)
    const noCh = party('ดวงใจ ใจงาม', { table_id: 'tC', chairs: null })
    const rn = CM.replaceMoves(doc, [a, b, noCh, m1], noCh.id, [m1.id], true)
    const cn = rn.moves.find(m => m.party_id === m1.id)
    t.ok(cn.table_id === 'tC' && cn.chairs.length === 1 && !['r1', 'r2', 'r6'].includes(cn.chairs[0]), `เลือกให้ ${cn.chairs}`)
    // โต๊ะไม่มีเลขที่นั่ง = จัดลงโต๊ะอย่างเดียว
    const po = party('มานะ อดทน', { table_id: 'tP' })
    const rp = CM.replaceMoves(docPlain, [po, m1], po.id, [m1.id], true)
    t.eq(rp.moves, [{ party_id: po.id, table_id: null, chairs: null }, { party_id: m1.id, table_id: 'tP' }])
    // ทำไม่ได้
    t.eq(CM.replaceMoves(doc, all, out.id, [out.id], true), null, 'แทนตัวเอง = ไม่ทำ')
    t.eq(CM.replaceMoves(doc, all, m1.id, [b.id], true), null, 'คนที่ออกไม่มีโต๊ะ = ไม่ทำ')
    t.eq(CM.replaceMoves(doc, all, out.id, ['ไม่มี'], true), null, 'ไม่มีคนเข้าแทน = ไม่ทำ')
  })

  // ---------- การ์ดโต๊ะ (เรนเดอร์จริง) ----------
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
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
  const count = (s, w) => s.split(w).length - 1

  t.test('การ์ดโต๊ะ: ทุกรายชื่อมี "เอาออก" ; "ย้ายโต๊ะ" ทุกคนยกเว้นคนที่กำลังจัด ; ไม่มีปุ่ม "นั่งแทน" แล้ว', async () => {
    const { PickCard } = await t.load('components/seating/guests/TablePicker.tsx')
    const { tableInfoOf } = await t.load('components/seating/guests/TableButton.tsx')
    const info = tableInfoOf(doc).byId.get('tC')
    const a = party('สมชาย ใจดี', { table_id: 'tC', chairs: ['r1', 'r2'], adults: 2 })
    const out = party('มานี มีนา', { table_id: 'tC', chairs: ['r3'], adults: 2 })
    const no = party('ไม่มา เลย', { table_id: 'tC', rsvp: 'no' })
    const me = party('ชูใจ รักเรียน', { table_id: 'tC', chairs: ['r6'] })
    const list = [no, out, me, a]
    const chairs = new Map()
    for (const p of list) if (p.rsvp !== 'no') for (const k of C.validChairs(R, p.chairs)) chairs.set(k, p)
    const calls = []
    const props = (o = {}) => ({
      sel: { tableId: 'tC', chair: null }, t: info, fill: 5, need: 1, seats: { list, chairs }, item: R,
      movingIds: new Set([me.id]), current: true, locked: false, kts: true, mover: 'ชูใจ รักเรียน',
      onTable() {}, onAssign() {}, onChair: (...x) => calls.push(['chair', ...x]), onClose() {},
      onRemove: id => calls.push(['remove', id]), onMove: id => calls.push(['move', id]), ...o,
    })
    const v = text(await render(h(PickCard, props())))
    t.ok(v.includes('คนที่โต๊ะนี้ · 4 รายชื่อ'), 'หัวรายชื่อ')
    t.eq(count(v, 'เอาออก'), 4, 'เอาออกได้ทุกคน (รวมคนตอบไม่มาที่ยังค้างโต๊ะ)')
    t.eq(count(v, 'ย้ายโต๊ะ'), 3, 'ย้ายโต๊ะได้ สมชาย + มานี + คนตอบไม่มา (ไม่ใช่คนที่กำลังจัดเอง)')
    t.eq(count(v, 'นั่งแทน'), 0, 'ไม่มีปุ่มนั่งแทนแล้ว')
    t.ok(v.indexOf('สมชาย ใจดี') < v.indexOf('มานี มีนา') && v.indexOf('มานี มีนา') < v.indexOf('ไม่มา เลย'), 'เรียงตามเลขที่นั่ง คนไม่ใช้ที่นั่งท้ายสุด')
    t.ok(v.includes('2 คน · ที่นั่ง 3 · ยังขาด 1 ที่'), 'บอกที่นั่ง + ที่ขาด')
    t.ok(v.includes('ตอบไม่มา') && v.includes('(กำลังจัด)'), 'บอกสถานะ')
    t.ok(!v.includes('ยังไม่เลือกที่นั่ง:'), 'ไม่ซ้ำกับบรรทัดแบบเดิม')
    const locked = text(await render(h(PickCard, props({ locked: true }))))
    t.eq(count(locked, 'เอาออก') + count(locked, 'ย้ายโต๊ะ'), 0, 'งานล็อก = ไม่มีปุ่ม')
    const noMove = text(await render(h(PickCard, props({ onMove: undefined }))))
    t.eq([count(noMove, 'เอาออก'), count(noMove, 'ย้ายโต๊ะ')], [4, 0], 'ไม่ส่ง onMove = เอาออกได้อย่างเดียว')
  })

  t.test('การ์ดเก้าอี้: มีคน = เอาออก/ย้ายโต๊ะ ; เก้าอี้ว่าง (เพิ่งเอาออก) = "ให้ ชูใจ รักเรียน นั่งที่นั่ง 3"', async () => {
    const { PickCard } = await t.load('components/seating/guests/TablePicker.tsx')
    const { tableInfoOf } = await t.load('components/seating/guests/TableButton.tsx')
    const info = tableInfoOf(doc).byId.get('tC')
    const out = party('มานี มีนา', { table_id: 'tC', chairs: ['r3'] })
    const base = {
      t: info, fill: 1, need: 1, item: R, movingIds: new Set(), current: false, locked: false, kts: true, mover: 'ชูใจ รักเรียน',
      onTable() {}, onAssign() {}, onChair() {}, onClose() {}, onRemove() {}, onMove() {},
    }
    const v = text(await render(h(PickCard, { ...base, sel: { tableId: 'tC', chair: 'r3' }, seats: { list: [out], chairs: new Map([['r3', out]]) } })))
    t.ok(v.includes('เอาออก') && v.includes('ย้ายโต๊ะ') && !v.includes('นั่งแทน'), 'เก้าอี้มีคน = เอาออก + ย้ายโต๊ะ')
    t.ok(!v.includes('ไม่ย้ายใคร'), 'ไม่มีข้อความเดิม "ไม่ย้ายใคร"')
    const e = text(await render(h(PickCard, { ...base, sel: { tableId: 'tC', chair: 'r3' }, seats: { list: [], chairs: new Map() } })))
    t.ok(e.includes('ให้ ชูใจ รักเรียน นั่งที่นั่ง 3'), 'เก้าอี้ว่าง = นั่งตรงนี้ได้เลย')
  })

  t.test('กล่องผังแบบเต็ม (fitBox fill): สูงเต็มที่เหลือ เว้นที่ให้คำอธิบายสี ; ไม่ต่ำกว่า 200', async () => {
    const H = await t.load('components/seating/guests/TablePick3d.tsx')
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'getComputedStyle')
    Object.defineProperty(globalThis, 'getComputedStyle', { value: el => el.cs, configurable: true, writable: true })
    try {
      const mk = (clientHeight, boxTop, boxH, lastBottom) => {
        const last = { getBoundingClientRect: () => ({ bottom: 66 + lastBottom }) }
        const sc = { cs: { overflowY: 'auto', paddingBottom: '16px' }, parentElement: null, clientHeight, scrollTop: 0, lastElementChild: last, getBoundingClientRect: () => ({ top: 66 }) }
        const mid = { cs: { overflowY: 'visible' }, parentElement: sc }
        return { style: {}, parentElement: mid, offsetHeight: boxH, getBoundingClientRect: () => ({ top: 66 + boxTop }) }
      }
      const desk = mk(800, 150, 400, 150 + 400 + 40) // ใต้ผัง 40px (คำอธิบายสี)
      H.fitBox(desk, true)
      t.eq(desk.style.height, '594px', 'ขยายเต็ม: 800 − 150 − 16 − 40')
      const side = mk(800, 150, 400, 150 + 400) // จอกว้าง: ผังเป็นของสุดท้าย
      H.fitBox(side, true)
      t.eq(side.style.height, '634px', 'ไม่มีอะไรใต้ผัง = ถึงขอบล่าง')
      const tiny = mk(300, 150, 400, 590)
      H.fitBox(tiny, true)
      t.eq(tiny.style.height, '200px', 'ไม่ต่ำกว่า BOX_MIN')
    } finally {
      if (saved) Object.defineProperty(globalThis, 'getComputedStyle', saved)
      else delete globalThis.getComputedStyle
    }
  })

  t.test('ต่อสายครบ: หน้าต่างเต็มจอ + ผังเต็ม + เอาออก/ย้ายโต๊ะไม่ปิดหน้าต่าง + แตะโต๊ะตอนย้าย = ย้ายทันที', () => {
    const tp = t.readText('components/seating/guests/TablePicker.tsx')
    t.ok(/\r?\n {6}full\r?\n/.test(tp) && /\r?\n {16}fill=\{!browse\}\r?\n/.test(tp), 'DialogShell full + TablePick3d fill (หน้าต่าง)')
    t.ok(/card=\{wide \? null : card\}/.test(tp), 'จอกว้าง: การ์ดอยู่แผงขวา ไม่ซ้อนในผัง')
    t.ok(/shownNotice\.undo\?\.\(\)/.test(tp), 'ย้อนกลับได้ในหน้าต่าง')
    const gt = t.readText('components/seating/guests/GuestsTab.tsx')
    t.ok(/onRemove=\{id => void runAssign\(\[id\], null, undefined, true\)\}/.test(gt), 'เอาออก = keepOpen')
    t.ok(/if \(!keepOpen\) setPickFor\(null\)/.test(gt), 'keepOpen ไม่ปิดหน้าต่าง')
    t.ok(/onPick=\{\(ids, tableId, startChair, keepOpen\) => void runAssign\(ids, tableId, startChair, keepOpen\)\}/.test(gt), 'ย้ายโต๊ะ = keepOpen')
    t.ok(!/runReplace|onReplace/.test(gt) && !/onReplace|{mover} นั่งแทน/.test(tp), 'ไม่มีนั่งแทนเหลือ')
    t.ok(/if \(moveP\) \{ onPick\(\[moveP\.id\], tableId, undefined, true\); setMoveOne\(null\); return \}/.test(tp), 'แตะโต๊ะ = ย้ายคนนั้น แล้วกลับไปจัดรายชื่อเดิม')
    t.ok(/if \(moveP\) \{ onPick\(\[moveP\.id\], tableId, chair, true\); setMoveOne\(null\); return \}/.test(tp), 'แตะเก้าอี้ว่าง = ย้ายลงที่นั่งนั้น')
    t.ok(/if \(moveP && !locked && moveP\.table_id !== hit\.tableId\) \{ focusTable\(hit\.tableId\); pick\(hit\.tableId\); return \}/.test(tp), 'ผัง: แตะโต๊ะอื่น = ย้ายทันที')
    t.ok(/!moveP && scope === 'group'/.test(tp), 'ย้ายคนเดียว ไม่ใช้ตัวเลือกทั้งกลุ่ม')
    const ds = t.readText('components/rental/booking/DialogShell.tsx')
    t.ok(/full \? 'h-\[96dvh\] max-h-\[96dvh\]/.test(ds), 'สูง 96dvh')
  })
}
