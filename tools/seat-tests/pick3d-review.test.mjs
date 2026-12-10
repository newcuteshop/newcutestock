// ===== หน้าต่างเลือกโต๊ะแบบผัง 3 มิติ — แก้ตามผลตรวจทาน 09/12/2569 (10 ข้อที่ยืนยันแล้ว) =====
// 1) แตะเก้าอี้ที่โต๊ะเดิมของแขก = same_table (ข้อมูลบนเครื่องเก่า → เซิร์ฟเวอร์ไม่บันทึก + "โหลดใหม่")
// 2) ที่นั่งไม่พอ = แขกที่นั่งโต๊ะนี้อยู่แล้วคงเก้าอี้เดิม (ไม่ส่ง chairs [] ให้ใคร) · ขาดกี่ที่นับถูก
// 3) แตะ = เมาส์ปุ่มซ้ายล้วน + นิ้วเดียวตลอดท่า (คลิกขวา/กลาง/Ctrl/Shift/สองนิ้ว ≠ แตะ) — ผังอื่นแบบเดิม
// 4) แตะป้ายชื่อ = ดูข้อมูล (ไม่ทะลุไปเก้าอี้ว่างที่ป้ายบัง) · แตะเลขเก้าอี้ว่าง = เก้าอี้ตัวนั้น
// 5) โต๊ะกลมยืดเป็นวงรี: จุดแตะ = เก้าอี้ที่วาดจริง (3 มิติบนวงกลม · แบนบนวงรี)
// 6) มุมกล้องที่จำไว้ = งานเดียวกันห้องขนาดเดิมเท่านั้น
// 7) กันถ่างซูมทั้งหน้า (Safari) เฉพาะตอนมีนิ้วบนผัง · 8) ล้อบนการ์ด = เลื่อนการ์ด ไม่ซูมผัง
// 9) กล่องผังเตี้ยได้ถึง 200px + การ์ดเปิด = เลื่อนให้เห็น · 10) การ์ดโต๊ะมีเลขที่นั่งบอกคนที่ยังไม่เลือกที่นั่ง
// ไม่แตะเน็ต/ฐานข้อมูล — ข้อมูลสมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const range = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`)

// ---------- DOM ปลอม (แบบเดียวกับ pick3d.test.mjs) ----------
class El {
  constructor(tag = 'div') {
    this.tagName = tag
    this.style = { setProperty() {}, removeProperty() {} }
    this.cls = new Set()
    this.classList = {
      add: (...c) => c.forEach(x => this.cls.add(x)),
      remove: (...c) => c.forEach(x => this.cls.delete(x)),
      toggle: (c, v) => { const on = v === undefined ? !this.cls.has(c) : v; if (on) this.cls.add(c); else this.cls.delete(c); return on },
      contains: c => this.cls.has(c),
    }
    this.ls = new Map()
    this.captured = new Set()
    this.attrs = {}
    this.kids = []
    this.innerHTML = ''
    this.textContent = ''
    this.className = ''
    this.offsetWidth = 40
    this.offsetHeight = 18
    this.offsetParent = null
    this.hidden = false
    this.rect = { left: 0, top: 0, width: 390, height: 600 }
  }
  addEventListener(t, fn) { if (!this.ls.has(t)) this.ls.set(t, new Set()); this.ls.get(t).add(fn) }
  removeEventListener(t, fn) { this.ls.get(t)?.delete(fn) }
  count(t) { return this.ls.get(t)?.size ?? 0 }
  emit(t, e) { for (const fn of Array.from(this.ls.get(t) || [])) fn(e) }
  querySelectorAll() { return [] }
  querySelector() { return null }
  appendChild(c) { this.kids.push(c); return c }
  append() {}
  remove() {}
  setAttribute(k, v) { this.attrs[k] = String(v) }
  getAttribute(k) { return this.attrs[k] ?? null }
  getBoundingClientRect() { const r = this.rect; return { ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height } }
  getClientRects() { return [] }
  setPointerCapture(id) { this.captured.add(id) }
  releasePointerCapture(id) { this.captured.delete(id) }
  focus() {}
  closest() { return null }
  contains() { return false }
}
const tick = () => new Promise(r => setTimeout(r, 0))
const flush = async () => { await tick(); await tick(); await tick() }

export default async function (t) {
  installTsxHooks()
  const M = await t.load('lib/seatingMap3d.ts')
  const I = await t.load('lib/seatingItems.ts')
  const C = await t.load('lib/seatingChairs.ts')
  const CM = await t.load('components/seating/guests/chairMoves.ts')
  const deps = { catalog: I.ITEM_CATALOG, chairSlots: C.chairSlots, chairRadius: C.chairRadius }

  let n = 0
  const party = (name, o = {}) => ({
    id: `p${++n}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 1, kids: 0, members: null,
    phone: null, line_name: null, note: null, vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'import', token: 't', table_id: null, chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const tid = 'tR'
  const rb = { id: tid, type: 'table', x: 5, y: 5, rot: 0, shape: 'round', role: 'guest', w: 1.8, h: 1.8, seats: 10 }
  const R = { ...rb, seatno: C.defaultSeatNo(rb) } // r1..r10 = เลข 1..10
  const doc = { room: { w: 30, d: 20 }, view_rot: 0, items: [R, { ...rb, id: 'tU', x: 12 }] }
  const mv = (list, table = tid) => list.map(p => ({ party_id: p.id, table_id: table }))

  // ---------------------------------------------------------------------------
  t.test('ข้อ 1: แตะเก้าอี้ที่โต๊ะเดิมของแขก = same_table (คนที่ย้ายโต๊ะจริง = move ปกติ)', () => {
    const B = party('บี นั่งอยู่', { table_id: tid, chairs: ['r1', 'r2'], adults: 2 })
    const A = party('เอ ย้ายเข้า', { table_id: 'tU', chairs: null, adults: 2 })
    const Z = party('ซี ยังไม่มีโต๊ะ')
    const all = [A, B, Z]
    const m1 = CM.withChairsFrom(doc, all, mv([B]), true, tid, 'r5')
    t.eq(m1, [{ party_id: B.id, table_id: tid, chairs: ['r5', 'r6'], same_table: true }], 'ย้ายที่นั่งในโต๊ะเดิม = same_table: true + เก้าอี้ใหม่')
    const m2 = CM.withChairsFrom(doc, all, mv([A, B, Z]), true, tid, 'r5')
    t.eq(m2.map(m => m.same_table === true), [false, true, false], 'เฉพาะคนที่นั่งโต๊ะนี้อยู่แล้ว (ตามข้อมูลบนเครื่อง)')
    t.ok(m2.every(m => m.same_table === undefined || m.same_table === true), 'คนที่ย้ายโต๊ะจริงไม่มี same_table (ไม่ใช่ false)')
    t.eq(m2.map(m => m.chairs), [['r5', 'r6'], ['r7', 'r8'], ['r9']], 'เก้าอี้ยังแบ่งตามลำดับรายชื่อแบบเดิม')
    // เครื่องอื่นย้าย B ไปโต๊ะ U แล้ว แต่เครื่องนี้ยังเห็น B ที่โต๊ะเดิม → move ของ B ต้องบอก same_table (เซิร์ฟเวอร์จึงไม่ย้ายกลับ)
    const stale = CM.withChairsFrom(doc, all, mv([B]), true, tid, 'r9')
    t.ok(stale[0].same_table === true && stale[0].table_id === tid, 'ข้อมูลเก่าบนเครื่อง → ยังส่ง same_table ให้เซิร์ฟเวอร์ตรวจ')
    // โต๊ะไม่มีเลขที่นั่ง / รหัสเก้าอี้ผิด = withSuggestedChairs เดิม (ย้ายในโต๊ะเดิมไม่มี chairs → ไม่ถูกส่ง)
    t.eq(CM.withChairsFrom(doc, all, mv([B], 'tU'), true, 'tU', 'r1'), CM.withSuggestedChairs(doc, all, mv([B], 'tU'), true), 'โต๊ะไม่มีเลขที่นั่ง = แบบเดิม')
    const g = t.readText('components/seating/guests/useRunAssign.ts') // 10/12/2569 ตัวจัดย้ายจาก GuestsTab มาที่ hook (ใช้ร่วมกับแท็บผัง)
    t.ok(/withChairsFrom\(ev\.layout, parties, base, ev\.kids_take_seat, tableId, startChair\)/.test(g), 'แตะเก้าอี้ (startChair) ใช้ withChairsFrom → move ที่มี same_table ไปถึง seat_assign')
  })

  // ---------------------------------------------------------------------------
  t.test('ข้อ 2: ที่นั่งไม่พอ = คนที่นั่งโต๊ะนี้อยู่แล้วคงเก้าอี้เดิม · ไม่ส่ง chairs [] · ขาดกี่ที่นับถูก', () => {
    // ตัวอย่างจากผลตรวจ: B (2) r1–2 · C (4) r3–6 · D r9–10 · A (4) ยังไม่มีโต๊ะ — เลือก A แล้ว B แตะเก้าอี้ 7
    // (09/12/2569 fix-19: เดิม C เป็น "ตอนนี้ 2 คน แต่ถือ r3–6" — ตัวที่เกินว่างให้คนอื่นแล้ว จึงตั้ง C ใช้ครบ 4 ; กรณีถือเกินอยู่ท้ายข้อนี้)
    const B = party('บี', { table_id: tid, chairs: ['r1', 'r2'], adults: 2 })
    const Cp = party('ซี', { table_id: tid, chairs: ['r3', 'r4', 'r5', 'r6'], adults: 4 })
    const D = party('ดี', { table_id: tid, chairs: ['r9', 'r10'], adults: 2 })
    const A = party('เอ', { adults: 4 })
    const all = [A, B, Cp, D]
    const m = CM.withChairsFrom(doc, all, mv([A, B]), true, tid, 'r7')
    t.eq(m[0].chairs, ['r7', 'r8'], 'A ได้เท่าที่ว่างจริง (7–8) ไม่เอาเก้าอี้ของ B')
    t.eq(m[1].chairs, undefined, 'B ไม่ส่ง chairs = คงที่นั่ง 1–2 (เดิมได้ [] = ถูกล้าง)')
    t.eq(m[1].same_table, true, 'B ยังเป็น same_table')
    t.eq(CM.seatShortOf(doc, all, m, true, tid), 2, 'ขาด 2 ที่ (A) — ไม่นับ B ที่คงเก้าอี้เดิม')
    // ตัวอย่างที่ 2: ยืนยันจัดเกินแล้ว (B r1–2 · D 6 คน r3–8 · แตะ 9 กับ A 4 คน)
    const D6 = party('ดีหก', { table_id: tid, chairs: range('r', 8).slice(2), adults: 6 })
    const m2 = CM.withChairsFrom(doc, [A, B, D6], mv([A, B]), true, tid, 'r9')
    t.eq([m2[0].chairs, m2[1].chairs], [['r9', 'r10'], undefined], 'A ได้ 9–10 · B คง 1–2')
    t.eq(CM.seatShortOf(doc, [A, B, D6], m2, true, tid), 2, 'ขาด 2 ที่')
    // ว่างพอ = คนที่นั่งอยู่แล้วย้ายไปเก้าอี้ใหม่ตามที่แตะเหมือนเดิม
    const A2 = party('เอสอง', { adults: 2 })
    const m3 = CM.withChairsFrom(doc, [A2, B], mv([A2, B]), true, tid, 'r5')
    t.eq(m3.map(x => x.chairs), [['r5', 'r6'], ['r7', 'r8']], 'ว่างพอ: แบ่งตามลำดับ (B ย้ายไป 7–8)')
    t.eq(CM.seatShortOf(doc, [A2, B], m3, true, tid), 0, 'ไม่ขาด')
    // คนเดียวที่นั่งอยู่แล้ว ต้องการ 4 ถือ 2 — ว่างไม่พอ (10/12/2569 "นั่งที่นี่"): ได้เก้าอี้ที่แตะ + เก้าอี้เดิมของเขา (ไม่เสียที่ ไม่ทิ้งที่แตะ)
    const P = party('พี', { table_id: tid, chairs: ['r1', 'r2'], adults: 4 })
    const full = party('เต็ม', { table_id: tid, chairs: ['r3', 'r4', 'r5', 'r6', 'r8', 'r9', 'r10'], adults: 7 })
    const m4 = CM.withChairsFrom(doc, [P, full], mv([P]), true, tid, 'r7')
    t.eq((m4[0].chairs ?? []).slice().sort(), ['r1', 'r2', 'r7'], 'ว่างแค่ 7 (+1–2 ของเขาเอง) ไม่พอ 4 = ได้ 7 เพิ่ม และคง 1–2')
    t.eq(CM.seatShortOf(doc, [P, full], m4, true, tid), 1, 'ขาด 1 ที่ (ได้ 3 จาก 4)')
    // ถือ 0 ตัว (รอที่นั่ง/เสริม) ว่างตัวเดียว = ได้ตัวที่แตะ (เดิมไม่ได้อะไรเลย แต่ขึ้นว่าจัดแล้ว)
    const P0 = party('พีศูนย์', { table_id: tid, chairs: null, adults: 2 })
    const m6 = CM.withChairsFrom(doc, [P0, P, full], mv([P0]), true, tid, 'r7')
    t.eq(m6[0].chairs, ['r7'], 'ได้ตัวที่แตะ')
    // สองกลุ่มที่นั่งโต๊ะนี้อยู่แล้ว ว่างไม่พอ = ยังคงเก้าอี้เดิมทั้งคู่ (ไม่แย่งกันเอง)
    const Q = party('คิว', { table_id: tid, chairs: ['r8'], adults: 2 })
    const full2 = party('เต็มสอง', { table_id: tid, chairs: ['r3', 'r4', 'r5', 'r6', 'r9', 'r10'], adults: 6 })
    const m7 = CM.withChairsFrom(doc, [P, Q, full2], mv([P, Q]), true, tid, 'r7')
    t.eq(m7.map(x => x.chairs), [undefined, undefined], 'สองกลุ่ม = คงที่นั่งเดิม')
    // ไม่มีคนที่นั่งอยู่แล้ว: ตัวเลขเท่ากับสูตรเดิม (ความต้องการรวม − เก้าอี้ที่ได้)
    const big = party('กลุ่มใหญ่', { adults: 12 })
    const m5 = CM.withChairsFrom(doc, [big, P], mv([big]), true, tid, 'r5')
    t.eq(CM.seatShortOf(doc, [big, P], m5, true, tid), 12 - m5[0].chairs.length, 'คนย้ายเข้าอย่างเดียว = สูตรเดิม')
    t.eq(CM.seatShortOf(doc, [big], mv([big], 'tU'), true, 'tU'), 0, 'โต๊ะไม่มีเลขที่นั่ง = 0')
    // 09/12/2569 fix-19: C ตอนนี้ 2 คนแต่ถือ r3–6 → r5–6 เป็นสำรอง ว่างให้ A — A ได้ครบ 4 ไม่ทับ B/D/2 ตัวแรกของ C
    const C2 = { ...Cp, adults: 2 }
    const ms = CM.withChairsFrom(doc, [A, B, C2, D], mv([A, B]), true, tid, 'r7')
    const gotA = ms[0].chairs ?? []
    t.ok(gotA.length === 4 && !gotA.some(k => ['r3', 'r4', 'r9', 'r10'].includes(k)), `A ได้ครบ 4 รวมเก้าอี้สำรองของ C (${gotA})`)
    t.ok(!gotA.some(k => (ms[1].chairs ?? ['r1', 'r2']).includes(k)), 'ไม่ทับ B')
    t.eq(CM.seatShortOf(doc, [A, B, C2, D], ms, true, tid), 0, 'ไม่ขาดที่นั่ง')
  })

  t.test('ข้อ 2 (สุ่ม 400 แบบ): ไม่มี chairs [] · ไม่ทับใคร · คนที่นั่งอยู่แล้วไม่เสียที่ (≥ min(ต้องใช้, ที่ถืออยู่))', () => {
    let seed = 20261209 // mulberry32 — ผลเดิมทุกครั้ง
    const rnd = k => {
      seed = (seed + 0x6D2B79F5) | 0
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
      return (((x ^ (x >>> 14)) >>> 0) / 4294967296 * k) | 0
    }
    let bad = 0, shortCases = 0
    for (let run = 0; run < 400; run++) {
      const free = range('r', 10)
      const ps = []
      // คนที่นั่งอยู่ (บางคนถือเกิน/ขาด) + คนยังไม่มีโต๊ะ
      for (let j = 0; j < 1 + rnd(4); j++) {
        const take = 1 + rnd(3)
        const chairs = []
        for (let q = 0; q < take && free.length; q++) chairs.push(free.splice(rnd(free.length), 1)[0])
        ps.push(party('นั่ง' + j, { table_id: tid, chairs, adults: 1 + rnd(4), rsvp: rnd(7) === 0 ? 'no' : 'pending' }))
      }
      for (let j = 0; j < 1 + rnd(3); j++) ps.push(party('ใหม่' + j, { adults: 1 + rnd(4) }))
      const moving = ps.filter(() => rnd(2) === 0)
      if (moving.length === 0) moving.push(ps[ps.length - 1])
      const startKey = free.length ? free[rnd(free.length)] : 'r' + (1 + rnd(10))
      const moves = CM.withChairsFrom(doc, ps, mv(moving), true, tid, startKey)
      const movingSet = new Set(moving.map(p => p.id))
      // 09/12/2569 fix-19: กันเฉพาะเก้าอี้ที่ใช้อยู่จริง (N ตัวแรกตามจำนวนคน) — ตัวที่ถือเกินว่างให้คนอื่น
      const heldOf = p => (p.rsvp === 'no' ? [] : C.heldChairs(R, p.chairs, p.adults))
      const others = new Set(ps.filter(p => !movingSet.has(p.id)).flatMap(heldOf))
      const given = moves.flatMap(m => m.chairs ?? [])
      if (moves.some(m => Array.isArray(m.chairs) && m.chairs.length === 0)) bad++
      if (given.some(k => others.has(k)) || new Set(given).size !== given.length) bad++
      // หลังจัด: ใครถือเก้าอี้อะไร (ไม่ส่ง chairs = คงเดิม) — ห้ามชนกัน
      const after = new Map()
      for (const m of moves) {
        const p = ps.find(x => x.id === m.party_id)
        const keys = m.chairs !== undefined ? m.chairs : (p.table_id === tid ? heldOf(p) : [])
        for (const k of keys) { if (after.has(k) || others.has(k)) bad++; after.set(k, p.id) }
        if (p.table_id === tid && p.rsvp !== 'no') {
          const need = p.adults, have = heldOf(p).length
          if (keys.length < Math.min(need, have)) bad++
        }
        if (m.same_table !== (p.table_id === tid ? true : undefined)) bad++
      }
      if (CM.seatShortOf(doc, ps, moves, true, tid) > 0) shortCases++
    }
    t.eq(bad, 0, 'ทุกแบบผ่านเงื่อนไข')
    t.ok(shortCases > 20, `มีกรณีที่นั่งไม่พอให้ทดสอบจริง (${shortCases})`)
  })

  // ---------------------------------------------------------------------------
  t.test('ข้อ 10: คนที่นั่งโต๊ะมีเลขที่นั่งแต่ยังไม่เลือกที่นั่ง (unseatedAt)', () => {
    const none = party('สมชาย ใจดี', { table_id: tid, chairs: null, adults: 4 })
    const part = party('มานี มีนา', { table_id: tid, chairs: ['r5', 'zz'], adults: 3 })
    const ok = party('ครบ แล้ว', { table_id: tid, chairs: ['r1', 'r2'], adults: 2 })
    const no = party('ไม่มา', { table_id: tid, chairs: null, rsvp: 'no' })
    const away = party('โต๊ะอื่น', { table_id: 'tU', chairs: null })
    const got = CM.unseatedAt(R, [none, part, ok, no, away], true)
    t.eq(got.map(u => [u.party.id, u.missing]), [[none.id, 4], [part.id, 2]], 'ไม่มีเก้าอี้ = ขาดทั้งหมด · ถือไม่ครบ (รหัสผิดไม่นับ) = ขาดที่เหลือ ; ตอบไม่มา/ครบ/โต๊ะอื่น = ไม่แสดง')
    t.eq(CM.unseatedAt({ ...rb, seatno: null }, [none], true), [], 'โต๊ะไม่มีเลขที่นั่ง = ไม่มี')
    t.eq(CM.unseatedAt(null, [none], true), [], 'ไม่มีโต๊ะ = ไม่มี')
    const kid = party('เด็ก ล้วน', { table_id: tid, chairs: null, adults: 0, kids: 2 })
    t.eq(CM.unseatedAt(R, [kid], false), [], 'งานที่เด็กไม่นับที่นั่ง = ไม่ต้องเลือก')
  })

  t.test('ข้อ 10: การ์ดโต๊ะมีเลขที่นั่ง (เรนเดอร์จริง) บอก "ยังไม่เลือกที่นั่ง: ชื่อ (N ที่)" ใต้ตาราง', async () => {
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
    const { PickCard } = await t.load('components/seating/guests/TablePicker.tsx')
    const { tableInfoOf } = await t.load('components/seating/guests/TableButton.tsx')
    const t1 = { ...R, id: 'tA3', code: 'A3' }
    const layout = { room: { w: 20, d: 12 }, view_rot: 0, items: [t1] }
    const info = tableInfoOf(layout).byId.get('tA3')
    const sat = party('สมศรี มีที่', { table_id: 'tA3', chairs: ['r1', 'r2'], adults: 2 })
    const fam = party('สมชาย ใจดี', { table_id: 'tA3', chairs: null, adults: 4 })
    const half = party('มานี มีนา', { table_id: 'tA3', chairs: ['r5'], adults: 3 })
    const gone = party('ไม่มา เลย', { table_id: 'tA3', chairs: null, rsvp: 'no' })
    const card = list => {
      const chairs = new Map()
      for (const p of list) if (p.rsvp !== 'no') for (const k of C.validChairs(t1, p.chairs)) chairs.set(k, p)
      return h(PickCard, {
        sel: { tableId: 'tA3', chair: null }, t: info, fill: 9, need: 1, seats: { list, chairs }, item: t1,
        movingIds: new Set(), current: false, locked: false, kts: true,
        onTable() {}, onAssign() {}, onChair() {}, onClose() {},
      })
    }
    const v = text(await render(card([sat, fam, half, gone])))
    t.ok(v.includes('ยังไม่เลือกที่นั่ง: สมชาย (4 ที่) · มานี (2 ที่)'), `บอกชื่อคนที่ยังไม่มีที่นั่ง (${v.slice(v.indexOf('ยังไม่เลือก'), v.indexOf('ยังไม่เลือก') + 60)})`)
    t.ok(!v.includes('ไม่มา'), 'คนตอบไม่มาไม่อยู่ในรายชื่อ')
    t.ok(/1 สมศรี/.test(v) && /5 มานี/.test(v), 'ตารางเลขที่นั่ง → ชื่อยังอยู่')
    const v2 = text(await render(card([sat])))
    t.ok(!v2.includes('ยังไม่เลือกที่นั่ง'), 'ทุกคนมีที่นั่งครบ = ไม่มีบรรทัดนี้')
  })

  t.test('ข้อ 11 (09/12/2569 บอส: "C6 ครบ 4 คนแล้วนะตามที่นั่งทำไมถึงยังไม่เป็นสีแดง"): สีโต๊ะ/ตัวเลข = คนที่นั่งอยู่จริง (นับคนที่กำลังจัด) ; ว่าง/ขาด ยังไม่นับเขา', async () => {
    const req = createRequire(path.join(t.repo, 'package.json'))
    const React = req('react')
    const { renderToStaticMarkup } = req('react-dom/server')
    const h = React.createElement
    const { PickCard } = await t.load('components/seating/guests/TablePicker.tsx')
    const { tableInfoOf } = await t.load('components/seating/guests/TableButton.tsx')
    const { STATE_STYLE } = await t.load('lib/seatingTheme.ts')
    const b4 = { ...rb, id: 'tC6', seats: 4 }
    const T4 = { ...b4, code: 'C6', seatno: C.defaultSeatNo(b4) }
    const info = tableInfoOf({ room: { w: 20, d: 12 }, view_rot: 0, items: [T4] }).byId.get('tC6')
    const four = ['ทดสอบ หนึ่ง', 'ทดสอบ สอง', 'ทดสอบ สาม', 'ทดสอบ สี่'].map((nm, i) => party(nm, { table_id: 'tC6', chairs: [`r${i + 1}`] }))
    const chairs = new Map(four.map((p, i) => [`r${i + 1}`, p]))
    const card = (o) => renderToStaticMarkup(h(PickCard, {
      sel: { tableId: 'tC6', chair: null }, t: info, need: 1, item: T4, locked: false, kts: true,
      onTable() {}, onAssign() {}, onChair() {}, onClose() {}, ...o,
    }))
    const count = (st, a, b) => new RegExp(`style="color:${STATE_STYLE[st].text}">${a}(<!-- -->)?/(<!-- -->)?${b}<`)
    // คนที่ 1 กำลังถูกจัด (เปิดหน้าต่างเลือกโต๊ะจากแถวของเขา) — โต๊ะเดิมของเขามี 4 คนครบ
    const html = card({ fill: 3, seated: 4, seats: { list: four, chairs }, movingIds: new Set([four[0].id]), current: true })
    t.ok(count('full', 4, 4).test(html), 'การ์ด C6: "4/4" สีเต็ม (เดิม 3/4 สีว่าง เพราะหักคนที่กำลังจัดออก)')
    t.ok(html.includes('อยู่โต๊ะนี้'), 'โต๊ะของคนที่กำลังจัด = "อยู่โต๊ะนี้"')
    // ไม่ส่ง seated = ใช้ fill (ที่เรียกแบบเดิมได้ผลเดิม)
    const old = card({ fill: 2, seats: { list: four.slice(0, 2), chairs: new Map() }, movingIds: new Set(), current: false })
    t.ok(count('free', 2, 4).test(old), 'ไม่ส่ง seated = ใช้ fill')
    // ย้ายทั้งกลุ่ม: คนหนึ่งนั่งโต๊ะนี้อยู่ (2 ที่) + อีกคนยังไม่มีโต๊ะ (3 ที่) → ไม่ใช่ "อยู่โต๊ะนี้"
    // ตัวเลข "ใช้/ทั้งหมด" กับ "ว่าง N ที่" ต้องบวกกันได้พอดี ; "ขาด" คิดแบบที่เดิมของเขาว่างให้ตัวเอง
    const b10 = { ...rb, id: 'tC9', seats: 10 }
    const T10 = { ...b10, code: 'C9', seatno: C.defaultSeatNo(b10) }
    const info10 = tableInfoOf({ room: { w: 20, d: 12 }, view_rot: 0, items: [T10] }).byId.get('tC9')
    const grp = (fill, seated, need) => renderToStaticMarkup(h(PickCard, {
      sel: { tableId: 'tC9', chair: null }, t: info10, item: T10, locked: false, kts: true,
      onTable() {}, onAssign() {}, onChair() {}, onClose() {},
      fill, seated, need, seats: { list: [], chairs: new Map() }, movingIds: new Set(), current: false,
    }))
    const g1 = grp(4, 6, 5)
    t.ok(count('free', 6, 10).test(g1) && g1.includes('ว่าง 4 ที่') && !g1.includes('ขาด'), 'ย้ายทั้งกลุ่ม: "6/10 · ว่าง 4 ที่" (เดิม "6/10 · ว่าง 6 ที่" บวกเกิน 10)')
    const g2 = grp(7, 9, 5)
    t.ok(count('near', 9, 10).test(g2) && g2.includes('ไม่พอ ขาด 2 ที่'), 'ขาด = ต้องใช้ 5 − ว่างหลังคืนที่เดิม 3 = 2')
    const src = t.readText('components/seating/guests/TablePicker.tsx')
    t.ok(/fillKey\(fills\.get\(t\.id\)\?\.fill \?\? 0, t\.seats\)/.test(src), 'สีโต๊ะในผัง 3 มิติ = fills (คนที่นั่งอยู่จริง)')
    t.ok(!/fillKey\((calc\.)?fillEx|fillKey\(fill,/.test(src), 'ไม่มีที่ไหนเอาความเต็มที่หักคนที่กำลังจัดไปทำสีโต๊ะ')
  })

  // ---------------------------------------------------------------------------
  const items = [
    { id: 't0', type: 'table', shape: 'round', role: 'guest', x: 10, y: 10, w: 1.8, h: 1.8, rot: 0, seats: 10, code: 'A1' },
    { id: 'tO', type: 'table', shape: 'round', role: 'guest', x: 22, y: 10, w: 2.4, h: 1.2, rot: 0, seats: 10, code: 'O1' },
    { id: 'tO2', type: 'table', shape: '', role: 'guest', x: 22, y: 20, w: 1.2, h: 2.6, rot: 30, seats: 12, code: 'O2' },
  ]
  const scene = M.buildScene3d({ room: { w: 40, d: 30 }, viewRot: 0, items, mode: 'staff', highlightId: null, highlightLabel: null, chairs: null }, deps)
  const chairs = M.pickChairs(scene, deps)
  const frame = { vw: 390, vh: 600, W: scene.W, D: scene.D }

  t.test('ข้อ 5: โต๊ะกลมยืดเป็นวงรี — จุดแตะ = เก้าอี้ที่วาด (3 มิติบนวงกลม · แบนบนวงรี) ; โต๊ะกลมปกติไม่เปลี่ยน', () => {
    for (const c of chairs.filter(q => q.i === 0)) t.ok(c.x === c.fx && c.y === c.fy, `โต๊ะกลมปกติ ${c.key}: จุด 3 มิติ = จุดแบน`)
    // จุดที่ฉากวาดจริง (คำนวณเองจากสูตรของฉาก ไม่ใช้ผลของ pickChairs): 3 มิติ = วงกลมรัศมี ด้านสั้น/2 + 0.22 ที่มุมของช่อง ; แบน = ช่องจริงบนวงรี
    const drawn = new Map()
    for (const [i, it] of [[1, items[1]], [2, items[2]]]) {
      const rc = Math.min(it.w, it.h) / 2 + C.CHAIR_GAP
      const co = Math.cos(it.rot * Math.PI / 180), so = Math.sin(it.rot * Math.PI / 180)
      const slots = C.chairSlots({ type: 'table', shape: it.shape || undefined, seats: it.seats, w: it.w, h: it.h })
      let off = 0
      for (const [k, q] of slots.entries()) {
        const a = (k / it.seats) * 2 * Math.PI - Math.PI / 2 // มุมเดียวกับวงเก้าอี้ 3 มิติ (conic gradient เริ่มด้านบน ตามเข็ม)
        const d = {
          x: it.x + rc * Math.cos(a) * co - rc * Math.sin(a) * so, y: it.y + rc * Math.cos(a) * so + rc * Math.sin(a) * co,
          fx: it.x + q.x * co - q.y * so, fy: it.y + q.x * so + q.y * co,
        }
        drawn.set(i + ':' + q.key, d)
        const c = chairs.find(x => x.i === i && x.key === q.key)
        t.ok(Math.abs(c.x - d.x) < 2e-3 && Math.abs(c.y - d.y) < 2e-3, `${it.code} ${q.key}: จุด 3 มิติบนวงกลมที่ฉากวาด`)
        t.ok(Math.abs(c.fx - d.fx) < 2e-3 && Math.abs(c.fy - d.fy) < 2e-3, `${it.code} ${q.key}: จุดแบน = ช่องจริงบนวงรี`)
        off = Math.max(off, Math.hypot(d.x - d.fx, d.y - d.fy))
      }
      t.ok(off > 0.3, `${it.code}: วงรีต่างจากวงกลมจริง (${off.toFixed(2)} ม.) — ทดสอบมีความหมาย`)
    }
    // แตะเก้าอี้ที่วาด: มุมเอียง (เก้าอี้ 3 มิติ) และมุมบน (เก้าอี้แบน) — ได้ตัวเองหรือโต๊ะ ไม่เคยได้เก้าอี้ตัวอื่น
    for (const [i, it] of [[1, items[1]], [2, items[2]]]) {
      const near = { tx: it.x, ty: it.y, Z: 36, yaw: 0, tilt: 46 }
      t.eq(M.viewModes(near, frame, { roof: false, lod0: false }).lod0, false, 'มุมเอียงใกล้ = เก้าอี้ 3 มิติ')
      let self = 0
      for (const c of chairs.filter(q => q.i === i)) {
        const d = drawn.get(i + ':' + c.key)
        const p = M.project(d.x, d.y, M.PICK_CHAIR_Z, near, frame)
        const hit = M.pickAt(scene, chairs, near, frame, p.x, p.y)
        t.ok(hit && (hit.kind === 'table' ? hit.i === i : hit.key === c.key), `${it.code} เอียง ${c.key}: ${JSON.stringify(hit)}`)
        if (hit && hit.kind === 'chair') self++
      }
      t.ok(self >= 8, `${it.code} เอียง: แตะเก้าอี้ได้ตัวเองเกือบทุกตัว (${self})`)
      const top = { tx: it.x, ty: it.y, Z: 36, yaw: 0, tilt: 0 }
      for (const c of chairs.filter(q => q.i === i)) {
        const d = drawn.get(i + ':' + c.key)
        const p = M.project(d.fx, d.fy, 0, top, frame)
        t.eq(M.pickAt(scene, chairs, top, frame, p.x, p.y, { chairZ: 0 }), { kind: 'chair', i, key: c.key }, `${it.code} มุมบน ${c.key} (เก้าอี้แบน)`)
      }
    }
    // ชั้นเก้าอี้มีคน: โต๊ะวงรี = เครื่องหมาย 3 มิติกับแบนคนละจุด (2 กลุ่ม) ; โต๊ะกลมปกติ = กลุ่มเดียวแบบเดิม
    const groups = html => (html.match(/<b class="g/g) ?? []).length
    t.eq(groups(M.pickOverlayHtml(scene, chairs, { tables: [], taken: [{ i: 0, key: 'r3' }], focus: -1 })), 1, 'โต๊ะกลม: กลุ่มเดียว')
    const oh = M.pickOverlayHtml(scene, chairs, { tables: [], taken: [{ i: 1, key: 'r3' }], focus: -1 })
    t.ok(groups(oh) === 2 && oh.includes('f2 rd ch') && oh.includes('pkl'), 'โต๊ะวงรี: 3 มิติ + แบน แยกจุด')
  })

  // ---------------------------------------------------------------------------
  t.test('ข้อ 4: แตะป้าย (pickLabelAt) — ป้ายชื่อ = info ของกลุ่มนั้น · เลขเก้าอี้ว่าง = เก้าอี้ตัวนั้น · ป้ายซ่อน/ชนิดอื่น = ไม่นับ', () => {
    const lb = (kind, key, x, y, on = true, i = 0) => ({ spec: { i, text: 'x', kind, x: 0, y: 0, z: 0, pri: 1, anchor: 'c', bi: -1, key }, w: 60, h: 20, on, x, y, alt: -1 })
    const L = [lb('pk', 'r6', 100, 100), lb('pkf', 'r8', 150, 104), lb('pkf', 'r9', 300, 300, false), lb('code', 'r1', 0, 0)]
    t.eq(M.pickLabelAt(L, 110, 110), { kind: 'chair', i: 0, key: 'r6', info: true }, 'ป้ายชื่อ = เก้าอี้ของกลุ่มนั้นแบบ info')
    t.eq(M.pickLabelAt(L, 98.5, 110), { kind: 'chair', i: 0, key: 'r6', info: true }, 'เผื่อขอบ 2px')
    t.eq(M.pickLabelAt(L, 205, 110), { kind: 'chair', i: 0, key: 'r8' }, 'ป้ายทับกัน = ป้ายที่วางทีหลัง (อยู่บน) ; เลขเก้าอี้ว่าง = ตัวนั้น')
    t.eq(M.pickLabelAt(L, 310, 310), null, 'ป้ายที่ซ่อนอยู่ไม่นับ')
    t.eq(M.pickLabelAt(L, 10, 10), null, 'ป้ายรหัสโต๊ะไม่นับ (ไปที่ pickAt)')
    t.eq(M.pickLabelAt(L, 50, 50), null, 'ไม่โดนป้าย')
    const specs = M.pickSeatLabels(scene, chairs, [{ i: 0, key: 'r6', label: '6', name: 'สมชาย', party: 'p1' }, { i: 0, key: 'r7', label: '7', name: 'สมชาย', party: 'p1' }], 0, { r1: '1', r8: '8' })
    t.eq(specs.map(s => [s.kind, s.key]), [['pk', 'r6'], ['pkf', 'r1'], ['pkf', 'r8']], 'ป้ายรู้รหัสเก้าอี้ของตัวเอง')
  })

  t.test('ข้อ 4: ตัวอย่างจากผลตรวจ (โต๊ะกลม 10 ที่ ป้าย "6–7 สมชาย ใจดี") — ทุกจุดบนป้ายชื่อ = info ไม่เคยได้เก้าอี้ว่าง', () => {
    for (const w of [1.5, 1.8]) {
      const t0 = { id: 't0', type: 'table', shape: 'round', role: 'guest', x: 10, y: 10, w, h: w, rot: 0, seats: 10, code: 'A1' }
      const sc = M.buildScene3d({ room: { w: 30, d: 20 }, viewRot: 0, items: [t0], mode: 'staff', highlightId: null, highlightLabel: null, chairs: null }, deps)
      const ch = M.pickChairs(sc, deps)
      const f = { vw: 390, vh: 420, W: sc.W, D: sc.D }
      const cam = M.pickFocusCam(sc, ch, 0, { ...f, pad: M.safePad(390, false), viewRot: 0 }, { tx: 10, ty: 10, Z: 20, yaw: 0, tilt: 46 }, 36, 0)
      const nums = Object.fromEntries(range('r', 10).map((k, j) => [k, String(j + 1)]))
      const specs = M.pickSeatLabels(sc, ch, ['r6', 'r7'].map(k => ({ i: 0, key: k, label: nums[k], name: 'สมชาย ใจดี', party: 'p1' })), 0, nums)
      const lbs = specs.map(spec => ({ spec, w: spec.kind === 'pk' ? 96 : 24, h: 20, on: false, x: 0, y: 0, alt: -1 }))
      M.layoutLabels(sc, lbs, null, { st: cam, f, Pv: M.perspOf(cam, f), roofOn: false, lod0: false, xray: new Set(), hud: [] })
      const pk = lbs.find(l => l.spec.kind === 'pk')
      t.ok(pk.on, 'ป้ายชื่อแสดง')
      let fell = 0, wrong = 0
      for (let fx = 0.05; fx < 1; fx += 0.1) for (let fy = 0.2; fy < 1; fy += 0.3) {
        const X = pk.x + pk.w * fx, Y = pk.y + pk.h * fy
        const old = M.pickAt(sc, ch, cam, f, X, Y)
        if (old && old.kind === 'chair' && old.key !== 'r6' && old.key !== 'r7') fell++
        const hit = M.pickLabelAt(lbs, X, Y) ?? old
        if (!(hit && hit.kind === 'chair' && hit.info === true && hit.key === 'r6')) wrong++
      }
      t.ok(fell > 0, `โต๊ะ ${w} ม.: เดิมแตะป้ายแล้วทะลุไปเก้าอี้ว่าง ${fell}/30 จุด (ยืนยันปัญหา)`)
      t.eq(wrong, 0, `โต๊ะ ${w} ม.: ตอนนี้ทุกจุดบนป้าย = ดูข้อมูลกลุ่มนั้น`)
    }
  })

  // ---------------------------------------------------------------------------
  t.test('ข้อ 3, 4, 7, 8: ตัวขับจริง (DOM ปลอม) — แตะเฉพาะปุ่มซ้าย/นิ้วเดียว · แตะป้าย · กันถ่างเฉพาะนิ้วบนผัง · ล้อบนการ์ด', async () => {
    const { createEngine } = await import(pathToFileURL(path.join(t.repo, 'components/seating/map3d/engine.ts')).href)
    const KEYS = ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', 'matchMedia']
    const saved = KEYS.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
    const win = new El('window')
    win.devicePixelRatio = 3
    win.sessionStorage = { getItem: k => (k === 'm3d-qa' ? '1' : null) }
    const doc = new El('document')
    doc.createElement = tag => new El(tag)
    doc.createDocumentFragment = () => new El('#frag')
    doc.createTextNode = s => { const e = new El('#text'); e.textContent = s; return e }
    doc.elementsFromPoint = () => []
    doc.getElementsByTagName = () => []
    const rafs = new Map()
    let rafId = 0
    const G = {
      window: win, document: doc, matchMedia: () => ({ matches: false }),
      requestAnimationFrame: cb => { rafs.set(++rafId, cb); return rafId },
      cancelAnimationFrame: id => { rafs.delete(id) },
    }
    for (const k of KEYS) Object.defineProperty(globalThis, k, { value: G[k], configurable: true, writable: true })
    const runFrames = () => { const cbs = Array.from(rafs.values()); rafs.clear(); for (const cb of cbs) cb(performance.now()) }
    const engines = []
    try {
      const face = new El('i')
      const hud = new El('div')
      hud.closest = sel => (sel.includes('data-hud') ? hud : null) // การ์ด/ปุ่มบนผัง
      const make = (pick, cam) => {
        const stage = new El('div'), world = new El('div'), labels = new El('div')
        const errors = [], taps = []
        const eng = createEngine({ stage, world, labels, scene, legendOver: () => false, onView() {}, onTap: x => taps.push(x), onInteract() {}, onError: e => errors.push(e), pick, cam })
        engines.push(eng)
        const pe = (type, id, x, y, o = {}) => stage.emit(type, {
          type, pointerId: id, clientX: x, clientY: y, pointerType: 'mouse', button: 0, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
          target: face, preventDefault() {}, ...o,
        })
        const click = (id, x, y, o = {}) => { pe('pointerdown', id, x, y, o); pe('pointerup', id, x, y, o) }
        const wheel = target => {
          let prevented = false
          stage.emit('wheel', { type: 'wheel', deltaY: -120, deltaMode: 0, clientX: 195, clientY: 300, ctrlKey: false, metaKey: false, target, preventDefault() { prevented = true } })
          return prevented
        }
        const gesture = type => { let p = false; doc.emit(type, { type, preventDefault() { p = true } }); return p }
        return { eng, stage, world, labels, errors, taps, qa: stage.m3d, pe, click, wheel, gesture }
      }
      const hits = []
      const E = make({ chairs, onPick: h => hits.push(h) }, { tx: 10, ty: 10, Z: 30, yaw: 0, tilt: 50 })
      runFrames()
      const p = E.qa.chairXY(0, 'r3')
      // ----- ข้อ 3: เมาส์ -----
      for (const [o, what] of [[{ button: 2 }, 'คลิกขวา'], [{ button: 1 }, 'คลิกกลาง'], [{ ctrlKey: true }, 'Ctrl+คลิก'], [{ metaKey: true }, '⌘+คลิก'], [{ altKey: true }, 'Alt+คลิก'], [{ shiftKey: true }, 'Shift+คลิก']]) {
        const n0 = hits.length
        E.click(10, p.x, p.y, o)
        await flush()
        t.eq(hits.length, n0, `${what} บนเก้าอี้ว่าง = ไม่ใช่แตะ (ไม่จัดแขก)`)
      }
      E.click(11, p.x, p.y)
      await flush()
      t.eq(hits.at(-1), { kind: 'chair', i: 0, key: 'r3' }, 'คลิกซ้ายล้วน = แตะเก้าอี้')
      // ----- ข้อ 3: สองนิ้ว (ยกไม่พร้อมกัน ไม่ขยับ) -----
      const T = { pointerType: 'touch' }
      let n0 = hits.length
      E.pe('pointerdown', 21, p.x - 30, p.y, T); E.pe('pointerdown', 22, p.x, p.y, T)
      E.pe('pointerup', 21, p.x - 30, p.y, T); E.pe('pointerup', 22, p.x, p.y, T)
      await flush()
      t.eq(hits.length, n0, 'สองนิ้วลงแล้วยกทีละนิ้ว = ไม่ใช่แตะ (นิ้วที่ยกทีหลังไม่จัดแขก)')
      E.pe('pointerdown', 23, p.x, p.y, T); E.pe('pointerup', 23, p.x, p.y, T)
      await flush()
      t.eq(hits.at(-1), { kind: 'chair', i: 0, key: 'r3' }, 'ท่าใหม่นิ้วเดียว = แตะได้ตามปกติ')
      n0 = hits.length
      E.pe('pointerdown', 24, p.x, p.y, T); E.pe('pointerdown', 25, p.x + 40, p.y, T); E.pe('pointerup', 25, p.x + 40, p.y, T); E.pe('pointerup', 24, p.x, p.y, T)
      await flush()
      t.eq(hits.length, n0, 'นิ้วแรกยกทีหลังก็ไม่นับ')
      // ----- ข้อ 4: แตะป้าย -----
      const nums = Object.fromEntries(range('r', 10).map((k, j) => [k, String(j + 1)]))
      const labels = M.pickSeatLabels(scene, chairs, [{ i: 0, key: 'r1', label: '1', name: 'สมชาย', party: 'p1' }, { i: 0, key: 'r2', label: '2', name: 'สมชาย', party: 'p1' }], 0, nums)
      E.eng.setPick({ tables: [{ i: 0, fill: '#FDE68A', rim: '#B45309' }], taken: [{ i: 0, key: 'r1' }, { i: 0, key: 'r2' }], focus: 0, labels })
      runFrames()
      const boxes = E.qa.pickBoxes()
      const pkb = boxes.find(b => b.kind === 'pk'), pkf = boxes.find(b => b.kind === 'pkf')
      t.ok(!!pkb && !!pkf, `ป้ายแสดง (${boxes.map(b => b.text).join(', ')})`)
      E.click(30, pkb.x + pkb.w / 2, pkb.y + pkb.h / 2)
      await flush()
      t.eq(hits.at(-1), { kind: 'chair', i: 0, key: 'r1', info: true }, 'แตะป้ายชื่อ = info ของกลุ่มนั้น')
      E.click(31, pkf.x + pkf.w / 2, pkf.y + pkf.h / 2)
      await flush()
      t.eq(hits.at(-1), { kind: 'chair', i: 0, key: pkf.key }, `แตะเลขเก้าอี้ว่าง ${pkf.text} = เก้าอี้ตัวนั้น`)
      // ----- ข้อ 8: ล้อ -----
      const z0 = E.qa.state().Z
      t.eq(E.wheel(hud), false, 'ล้อบนการ์ด/ปุ่ม = ไม่กัน (การ์ด/หน้าต่างเลื่อน)')
      t.eq(E.qa.state().Z, z0, 'ล้อบนการ์ด = ผังไม่ซูม')
      t.eq(E.wheel(face), true, 'ล้อบนผัง = ซูมผังเหมือนเดิม')
      t.ok(E.qa.state().Z > z0, 'ซูมเข้า')
      // ----- ข้อ 7: Safari ถ่างซูม -----
      t.eq([E.gesture('gesturestart'), E.gesture('gesturechange')], [false, false], 'ไม่มีนิ้วบนผัง = ถ่างซูมหน้าเว็บได้ (ช่องค้นหา/การ์ด/คำอธิบายสี)')
      E.pe('pointerdown', 40, 100, 100, T)
      t.eq([E.gesture('gesturestart'), E.gesture('gesturechange')], [true, true], 'มีนิ้วบนผัง = กันซูมทั้งหน้า')
      E.pe('pointerup', 40, 100, 100, T)
      await flush()
      t.eq(E.gesture('gesturestart'), false, 'ยกนิ้วแล้ว = ไม่กันอีก')
      t.eq(E.errors, [], 'ไม่มี error')

      // ----- ผังแบบเดิม (ไม่ส่ง pick): คลิกขวายังเป็นแตะ (ข้อความ) · ล้อบน hud ซูม · กันถ่างเสมอ -----
      const P = make(undefined, null)
      runFrames()
      P.click(50, 100, 100, { button: 2 })
      await flush()
      t.eq(P.taps, [null], 'ผังเดิม: คลิกขวาแบบเดิม (onTap)')
      t.eq(P.wheel(hud), true, 'ผังเดิม: ล้อซูมแบบเดิม')
      t.eq(P.gesture('gesturestart'), true, 'กรอบเต็มจอ: กันถ่างเสมอ (แบบเดิม)')
      const gc = doc.count('gesturechange')
      E.eng.destroy()
      t.eq(doc.count('gesturechange'), gc - 1, 'ทำลายแล้วถอดตัวฟัง gesturechange ของหน้าต่างเลือกโต๊ะ')
    } finally {
      for (const e of engines) { try { e.destroy() } catch { /* ทำลายแล้ว */ } }
      for (const [k, d] of saved) {
        if (d) Object.defineProperty(globalThis, k, d)
        else delete globalThis[k]
      }
    }
  })

  // ---------------------------------------------------------------------------
  t.test('ข้อ 6: มุมกล้องที่จำไว้ = งานเดียวกันห้องขนาดเดิม (carryCam / buildPick)', async () => {
    const V = await t.load('components/seating/map3d/PickViewer.tsx')
    const cam = { tx: 35, ty: 20, Z: 36, yaw: 15, tilt: 46 }
    const room = { w: 40, d: 30 }
    t.eq(V.carryCam({ scope: 'e1', room, cam }, 'e1', { w: 40, d: 30 }), cam, 'งานเดิม ห้องเดิม = มุมเดิม')
    t.eq(V.carryCam({ scope: 'e1', room, cam }, 'e2', room), null, 'คนละงาน = มุมเริ่มต้น')
    t.eq(V.carryCam({ scope: 'e1', room, cam }, 'e1', { w: 25, d: 18 }), null, 'ห้องขนาดเปลี่ยน = มุมเริ่มต้น')
    t.eq(V.carryCam(null, 'e1', room), null, 'ยังไม่เคยเปิด = มุมเริ่มต้น')
    const tbl = (id, x) => ({ id, type: 'table', shape: 'round', role: 'guest', x, y: 5, w: 1.8, h: 1.8, rot: 0, seats: 10, code: id })
    const A = { v: 1, room, grid: 0.5, view_rot: 0, bg: null, items: [tbl('a1', 5)] }
    const b1 = V.buildPick(A, 'kA', 'e1')
    t.eq(b1.cam, null, 'เปิดครั้งแรก')
    b1.cam = cam // ปิดหน้าต่าง = จำมุม
    t.ok(V.buildPick(A, 'kA', 'e1') === b1, 'เปิดซ้ำ = ฉากเดิม')
    const A2 = { ...A, items: [tbl('a1', 6)] }
    t.eq(V.buildPick(A2, 'kA2', 'e1').cam, cam, 'งานเดิมแก้ผัง (ห้องเดิม) = มุมเดิม')
    const B = { ...A, room: { w: 25, d: 18 }, items: [tbl('b1', 4)] }
    const b3 = V.buildPick(B, 'kB', 'e2')
    t.eq(b3.cam, null, 'เปลี่ยนไปอีกงาน = มุมเริ่มต้น (ไม่ซูมค้างที่จุดของงานก่อน)')
    b3.cam = cam
    const b4 = V.buildPick(B, 'kB', 'e3')
    t.ok(b4.cam === null && b4.scene === b3.scene && b4.scope === 'e3', 'ผังหน้าตาเดียวกันแต่คนละงาน = ฉากเดิม กล้องเริ่มใหม่')
    b4.cam = cam
    t.eq(V.buildPick({ ...B, room: { w: 30, d: 18 } }, 'kB2', 'e3').cam, null, 'งานเดิมแต่ขยายห้อง = มุมเริ่มต้น')
    const tp = t.readText('components/seating/guests/TablePicker.tsx')
    t.ok(/scope=\{event\.id\}/.test(tp), 'หน้าต่างเลือกโต๊ะส่ง id งานให้ผัง')
  })

  // ---------------------------------------------------------------------------
  t.test('ข้อ 9: กล่องผังเตี้ยได้ถึง 200px (fitBox) + การ์ดเปิด = เลื่อนให้เห็นการ์ด', async () => {
    const H = await t.load('components/seating/guests/TablePick3d.tsx')
    t.eq(H.BOX_MIN, 200, 'ต่ำสุด 200px (เดิม 300)')
    const savedGcs = Object.getOwnPropertyDescriptor(globalThis, 'getComputedStyle')
    Object.defineProperty(globalThis, 'getComputedStyle', { value: el => el.cs, configurable: true, writable: true })
    try {
      const mk = (clientHeight, scrollHeight, boxTop) => {
        const sc = { cs: { overflowY: 'auto', paddingBottom: '16px' }, parentElement: null, clientHeight, scrollHeight, scrollTop: 0, getBoundingClientRect: () => ({ top: 66 }) }
        const mid = { cs: { overflowY: 'visible' }, parentElement: sc }
        return { style: {}, parentElement: mid, offsetHeight: 300, getBoundingClientRect: () => ({ top: 66 + boxTop }) }
      }
      const se = mk(380, 900, 140) // iPhone SE ใน Safari: ที่เหลือ 380 − 140 − 16 = 224
      H.fitBox(se)
      t.eq(se.style.height, '224px', 'iPhone SE: กล่องพอดีที่เหลือ (เดิมค้าง 300 = จมใต้ขอบ ~76px)')
      const grp = mk(380, 1000, 200) // + ปุ่ม "ทั้งกลุ่ม": ที่เหลือ 164
      H.fitBox(grp)
      t.eq(grp.style.height, '200px', 'ที่เหลือน้อยกว่า 200 = 200 (การ์ดเปิดแล้วเลื่อนให้เห็นเอง)')
      const big = mk(700, 600, 140) // ไม่ล้น = ความสูงปกติ
      H.fitBox(big)
      t.ok(/^clamp\(/.test(big.style.height), 'หน้าต่างไม่ล้น = ความสูงปกติ')
    } finally {
      if (savedGcs) Object.defineProperty(globalThis, 'getComputedStyle', savedGcs)
      else delete globalThis.getComputedStyle
    }
    const v = t.readText('components/seating/map3d/PickViewer.tsx')
    t.ok(/scrollIntoView\?\.\(\{ block: 'nearest'/.test(v), 'การ์ดเปิด/เปลี่ยน = scrollIntoView แบบ nearest')
    t.ok(/\}, \[cardKey, hasCard\]\)/.test(v), 'เลื่อนทุกครั้งที่การ์ดเปิดหรือเปลี่ยน')
  })

  t.test('ข้อ 4 (หน้าต่าง): แตะป้ายชื่อ (info) = การ์ดอย่างเดียว ไม่เรียก pickChair', () => {
    const src = t.readText('components/seating/guests/TablePicker.tsx')
    const body = src.slice(src.indexOf('function onPick3d'), src.indexOf('const title ='))
    const iInfo = body.indexOf('if (hit.info)'), iChair = body.indexOf('pickChair(hit.tableId, hit.chair)')
    t.ok(iInfo > 0 && iChair > iInfo, 'ตรวจ info ก่อนจัดลงเก้าอี้')
    const block = body.slice(iInfo, body.indexOf('if (!t.numbered)', iInfo + 20))
    t.ok(!/pick\(|pickChair\(|onPick\(/.test(block), 'ทาง info ไม่จัดใคร')
  })

  // ---------------------------------------------------------------------------
  t.test('09/12/2569 บอส: โต๊ะไม่มีเลขที่นั่ง — จัดแล้วเห็นชื่อ + เก้าอี้มีคนในผัง 3 มิติ (tableSeatMarks)', () => {
    const U = doc.items[1]
    const ring = C.perimeterKeys(U)
    const a = party('พ่อแม็ก', { table_id: 'tU', adults: 2 })
    const b = party('แม่แม็ก', { table_id: 'tU', adults: 1, kids: 1 })
    const no = party('ตอบไม่มา', { table_id: 'tU', rsvp: 'no' })
    const away = party('โต๊ะอื่น', { table_id: tid })
    const names = new Map([[a.id, 'แม็ก']])
    const m = CM.tableSeatMarks(U, new Map(), [a, no, b, away], true, names)
    t.eq(m.map(x => x.key), ring.slice(0, 4), 'ระบายเก้าอี้รอบโต๊ะตามเข็มเท่าที่ใช้จริง (2 + 2) ติดกัน')
    t.eq(m.map(x => x.party), [a.id, a.id, b.id, b.id], 'กลุ่มเดียวกันนั่งติดกัน ตามลำดับรายชื่อ')
    t.eq(m.map(x => x.name), ['แม็ก', 'แม็ก', 'แม่แม็ก', 'แม่แม็ก'], 'ชื่อสั้นที่ไม่ซ้ำกันในโต๊ะ (ไม่มี = ชื่อเต็ม)')
    t.ok(m.every(x => x.label === ''), 'โต๊ะไม่มีเลข = ป้ายไม่มีเลขที่นั่ง')
    t.eq(CM.tableSeatMarks(U, new Map(), [b], false, new Map()).length, 1, 'งานที่เด็กไม่นับที่นั่ง = ระบายเฉพาะผู้ใหญ่')
    const big = party('ญาติเยอะ', { table_id: 'tU', adults: 13 })
    t.eq(CM.tableSeatMarks(U, new Map(), [big], true, new Map()).length, 10, 'ใช้ที่เกินเก้าอี้ = ระบายเต็มโต๊ะ ไม่เกินจำนวนเก้าอี้')
    t.eq(CM.tableSeatMarks(null, new Map(), [a], true, names), [], 'ไม่มีโต๊ะในผัง = ไม่มี')
    // โต๊ะมีเลขที่นั่ง = เก้าอี้จริงแบบเดิม
    const s1 = party('สมชาย', { table_id: tid, chairs: ['r3'] })
    const real = CM.tableSeatMarks(R, new Map([['r3', s1]]), [s1, a], true, new Map())
    t.eq(real, [{ key: 'r3', label: '3', name: 'สมชาย', party: s1.id }], 'โต๊ะมีเลข = เก้าอี้ที่เลือกไว้ + เลข (ไม่ระบายเพิ่ม)')
    // ป้ายในผัง: โต๊ะไม่มีเลข = ชื่ออย่างเดียว (ไม่มีช่องว่าง/เลขนำหน้า)
    t.eq(M.seatRange(['']), '', 'ไม่มีเลข = ข้อความเลขว่าง')
    const chairs = ring.map((key, k) => ({ i: 0, key, x: 1 + k * 0.6, y: 1, fx: 1 + k * 0.6, fy: 1, r: 0.2 }))
    const lbs = M.pickSeatLabels({ items: [], bldOf: [-1] }, chairs, m.map(x => ({ i: 0, ...x })), -1, null)
    t.eq(lbs.map(l => l.text), ['แม็ก', 'แม่แม็ก'], 'ป้ายละกลุ่ม: ชื่ออย่างเดียว')
    t.ok(lbs.every(l => l.kind === 'pk' && l.key), 'ป้ายแตะได้ (ดูโต๊ะ) เหมือนป้ายชื่อโต๊ะมีเลข')
    const src = t.readText('components/seating/guests/TablePicker.tsx')
    const mk = src.slice(src.indexOf('const marks = useMemo'), src.indexOf('function pick('))
    t.ok(/tableSeatMarks\(item, at\.chairs, at\.list, kts,/.test(mk) && !/t\.numbered/.test(mk), 'ทุกโต๊ะส่งที่นั่งเข้าผัง (ไม่จำกัดเฉพาะโต๊ะมีเลข)')
  })
  // ---------------------------------------------------------------------------
  t.test('09/12/2569 บอส: "ต้องเลือกนั่งได้ตามจุดของเก้าอี้ด้วย" — โต๊ะไม่มีเลข: แตะเก้าอี้ว่าง = เปิดเลขที่นั่งโต๊ะนี้ + จัดลงเก้าอี้นั้น', () => {
    const U = doc.items[1]
    const ring = C.perimeterKeys(U)
    const a = party('พ่อแม็ก', { table_id: 'tU', adults: 2 })
    const no = party('ตอบไม่มา', { table_id: 'tU', rsvp: 'no' })
    const b = party('แม่แม็ก', { table_id: 'tU', adults: 1, kids: 1 })
    const x = party('แขกใหม่', { adults: 2 })
    const all = [a, no, b, x]
    const start = ring[6]
    const plan = CM.numberTableAndSeat(doc, all, mv([x], 'tU'), true, 'tU', start)
    t.ok(plan, 'มีแผน')
    const nu = plan.doc.items.find(i => i.id === 'tU')
    t.ok(C.hasSeatNumbers(nu), 'โต๊ะนี้มีเลขที่นั่งแล้ว')
    t.eq(nu.seatno, C.defaultSeatNo(U, 1), 'ค่าเริ่มต้นเดียวกับปุ่มเปิดในแท็บผัง (เริ่มที่ 1)')
    // 09/12/2569 บอส: "แต่ในโต๊ะก็มีแค่ 4 ที่นั่งนะ" (C23 4 ที่ ขึ้น "ที่นั่ง 8") — มีโต๊ะก่อนหน้าที่เปิดเลขแล้ว ก็ยังเริ่มที่ 1
    const prev = { ...doc.items[0], prefix: 'C', num: 18 }
    const cur = { ...U, prefix: 'C', num: 23 }
    const doc2 = { ...doc, items: [prev, cur, ...doc.items.slice(2)] }
    t.ok(C.hasSeatNumbers(prev) && C.nextFirstNumber(doc2, cur) > 1, `มีโต๊ะก่อนหน้าที่มีเลขแล้ว (เดิมจะต่อเป็น ${C.nextFirstNumber(doc2, cur)})`)
    const p4 = CM.numberTableAndSeat(doc2, all, mv([x], 'tU'), true, 'tU', ring[0])
    const nums4 = Object.values(p4.doc.items.find(i => i.id === 'tU').seatno.labels).map(Number)
    t.eq([Math.min(...nums4), Math.max(...nums4)], [1, nums4.length], 'เลขที่นั่ง 1 ถึงจำนวนที่นั่งของโต๊ะนี้')
    t.ok(p4.range.startsWith('1'), `ข้อความแจ้งเริ่มที่ 1 (${p4.range})`)
    const panel = t.readText('components/seating/editor/SeatNumbersPanel.tsx')
    t.ok(panel.includes('defaultSeatNo(item, 1)') && panel.includes('ต่อจากโต๊ะก่อนหน้า'), 'แท็บผัง: เปิดเลขที่นั่ง = เริ่มที่ 1 ; ปุ่มต่อจากโต๊ะก่อนหน้ายังอยู่')
    t.eq(plan.doc.items[0], doc.items[0], 'โต๊ะอื่นไม่ถูกแตะ')
    t.ok(!C.hasSeatNumbers(doc.items[1]), 'ผังเดิมไม่ถูกแก้ (สร้างผังใหม่)')
    const byId = new Map(plan.moves.map(m => [m.party_id, m]))
    t.eq(byId.get(x.id), { party_id: x.id, table_id: 'tU', chairs: [ring[6], ring[7]] }, 'แขกที่จัดได้เก้าอี้ที่แตะ + ตัวถัดไป (ติดกัน)')
    const marks = CM.tableSeatMarks(U, new Map(), all, true, new Map())
    t.eq(byId.get(a.id), { party_id: a.id, table_id: 'tU', chairs: marks.filter(m => m.party === a.id).map(m => m.key), same_table: true }, 'แขกเดิมได้เก้าอี้ตัวที่เห็นในผังตอนนี้ (same_table)')
    t.eq(byId.get(b.id).chairs, marks.filter(m => m.party === b.id).map(m => m.key), 'แขกเดิมคนที่ 2 ด้วย')
    t.ok(!byId.has(no.id), 'คนที่ไม่ใช้ที่นั่งไม่ได้เก้าอี้')
    t.eq(plan.held, 2, 'นับแขกเดิมที่ได้เก้าอี้')
    t.ok(plan.range.length > 0, `ช่วงเลขสำหรับแจ้ง (${plan.range})`)
    // แตะเก้าอี้ที่ติดกับคนเดิม = ไม่ทับใคร
    const p2 = CM.numberTableAndSeat(doc, all, mv([x], 'tU'), true, 'tU', ring[3])
    const got = new Map(p2.moves.map(m => [m.party_id, m])).get(x.id).chairs
    t.ok(got.every(k => !marks.some(m => m.key === k)), 'ไม่ทับเก้าอี้ของแขกเดิม')
    // ย้ายคนเดิมของโต๊ะนี้ไปเก้าอี้ใหม่ = เก้าอี้เดิมของเขาว่าง ; คนอื่นคงที่
    const p3 = CM.numberTableAndSeat(doc, all, mv([a], 'tU'), true, 'tU', ring[8])
    const m3 = new Map(p3.moves.map(m => [m.party_id, m]))
    t.eq(m3.get(a.id), { party_id: a.id, table_id: 'tU', chairs: [ring[8], ring[9]], same_table: true }, 'คนที่ย้ายในโต๊ะเดิม = เก้าอี้ใหม่ + same_table')
    t.eq(m3.get(b.id).chairs, marks.filter(m => m.party === b.id).map(m => m.key), 'คนอื่นคงที่เดิมที่เห็น')
    // ไม่ใช่กรณีนี้ = null (ใช้ทางเดิม)
    t.eq(CM.numberTableAndSeat(doc, all, mv([x]), true, tid, 'r3'), null, 'โต๊ะมีเลขอยู่แล้ว = null')
    t.eq(CM.numberTableAndSeat(doc, all, mv([x], 'tU'), true, 'tU', 'zz9'), null, 'เก้าอี้ไม่มีในโต๊ะ = null')
    t.eq(CM.numberTableAndSeat(doc, all, mv([x], 'tU'), true, 'nope', ring[0]), null, 'ไม่มีโต๊ะ = null')
    // ต่อสาย: แตะเก้าอี้ว่างโต๊ะไม่มีเลข = pickChair ; เก้าอี้ที่ระบายว่ามีคน = ดูโต๊ะ ; GuestsTab บันทึกผังก่อนจัด
    const src = t.readText('components/seating/guests/TablePicker.tsx')
    const body = src.slice(src.indexOf('if (!t.numbered) {', src.indexOf('function onPick3d')), src.indexOf('setFocus(hit.tableId)\n    // เก้าอี้มีคนแล้ว'))
    t.ok(/shown\.some\(m => m\.key === hit\.chair\)\) focusTable/.test(body) && /else pickChair\(hit\.tableId, hit\.chair\)/.test(body), 'โต๊ะไม่มีเลข: เก้าอี้ว่าง = pickChair')
    const gt = t.readText('components/seating/guests/useRunAssign.ts')
    const ra = gt.slice(gt.indexOf('async function runAssign'), gt.indexOf('const out = await assign(moves'))
    t.ok(/numberTableAndSeat\(/.test(ra) && /if \(!\(await saveNumbering\(plan\.doc, tableId\)\)\) return/.test(ra), 'บันทึกผัง (เปิดเลขที่นั่ง) สำเร็จก่อน ถึงจัด — ไม่สำเร็จ = ไม่จัดใคร')
    const sv = gt.slice(gt.indexOf('async function saveNumbering'), gt.indexOf('async function runAssign'))
    t.ok(/'seat_save_layout', \{ p_id: ev\.id, p_layout: doc, p_rev: ev\.layout_rev, p_unassign_removed: false \}/.test(sv), 'ใช้ rev ที่โหลดมา + ไม่ยอมให้แขกหลุดโต๊ะ')
    t.ok(/setLayoutLocal\(doc, r,/.test(sv), 'สำเร็จ = แท็บอื่นเห็นผังใหม่ทันที')
  })
}
