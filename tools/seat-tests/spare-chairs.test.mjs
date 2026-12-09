// ===== เก้าอี้สำรอง: กลุ่มที่คนน้อยลงหลังเลือกที่นั่ง — 09/12/2569 (fix-19) =====
// บอส: "แก้เลยครับ" — เดิมกลุ่มที่ลดคน/เช็คอินมาไม่ครบ/เด็กไม่นับที่นั่ง ยังถือเก้าอี้ตัวที่เกินไว้
//   → โต๊ะเป็นสีเขียวแต่เก้าอี้ระบายเต็ม และเลือกเก้าอี้ตัวนั้นให้ใครไม่ได้
// กติกา (ตรงกับ seat_assign ใน fix-19): ใช้ N ที่ = N ตัวแรกตามลำดับที่เลือก ; ตัวที่เกิน = ว่างให้คนอื่น
// ไม่แตะเน็ต/ฐานข้อมูล — ข้อมูลสมมติทั้งหมด (ฝั่งฐานข้อมูล: tools/db-tests/tests/104-seat-spare-chairs.mjs)
import fs from 'node:fs'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const C = await t.load('lib/seatingChairs.ts')
  const CM = await t.load('components/seating/guests/chairMoves.ts')
  const PM = await t.load('components/seating/print/printModel.ts')
  let n = 0
  const party = (name, o = {}) => ({
    id: `p${++n}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 1, kids: 0, members: null,
    phone: null, line_name: null, note: null, vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'import', token: 't', table_id: null, chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const rb = { id: 'tC', type: 'table', x: 5, y: 5, rot: 0, shape: 'round', role: 'guest', w: 1.8, h: 1.8, seats: 4, code: 'C6' }
  const R = { ...rb, seatno: C.defaultSeatNo(rb, 1) } // r1..r4 = 1..4
  const doc = { room: { w: 20, d: 12 }, view_rot: 0, items: [R] }

  t.test('heldChairs / spareChairs: N ตัวแรกตามลำดับที่เลือก ; ไม่ใช้ที่นั่ง = ทุกตัว (แบบเดิม)', () => {
    t.eq(C.heldChairs(R, ['r3', 'r1', 'r2'], 2), ['r3', 'r1'], 'ตามลำดับที่เลือก ไม่ใช่ตามเลข')
    t.eq(C.spareChairs(R, ['r3', 'r1', 'r2'], 2), ['r2'])
    t.eq(C.heldChairs(R, ['r1', 'r2'], 3), ['r1', 'r2'], 'ยังเลือกไม่ครบ = เท่าที่มี')
    t.eq(C.spareChairs(R, ['r1', 'r2'], 3), [])
    t.eq(C.heldChairs(R, ['r1', 'r2'], 0), ['r1', 'r2'], 'ไม่ใช้ที่นั่ง = คืนทุกตัว (ผู้เรียกนับเป็นว่างอยู่แล้ว)')
    t.eq(C.spareChairs(R, ['r1', 'r2'], 0), [])
    t.eq(C.heldChairs(R, null, 2), [])
    t.eq(C.heldChairs(null, ['r1'], 1), [])
  })

  // กลุ่ม 3 คนเลือก 1–3 แล้วคนน้อยลงสามแบบ
  const fewer = {
    'ตอบรับลดคน': o => ({ ...o, rsvp: 'yes', rsvp_adults: 2, rsvp_kids: 0 }),
    'เช็คอินมาไม่ครบ': o => ({ ...o, checked_in_at: '2026-12-11T10:00:00Z', arrived_adults: 2, arrived_kids: 0 }),
    'เด็กไม่นับที่นั่ง': o => ({ ...o, adults: 2, kids: 1 }), // เลือก 3 ตัวตอนเด็กยังนับที่นั่ง แล้วปิด
  }
  for (const [why, make] of Object.entries(fewer)) {
    t.test(`partyChairs + จัดโต๊ะ (${why}): ตัวที่ 3 ว่างให้คนอื่น ไม่ทับ 2 ตัวแรก`, () => {
      const kts = why !== 'เด็กไม่นับที่นั่ง'
      const big = party('มานี มีนา', make({ adults: 3, table_id: 'tC', chairs: ['r1', 'r2', 'r3'] }))
      const me = party('ชูใจ รักเรียน')
      t.eq(CM.partyChairs(R, big, kts), ['r1', 'r2'])
      // แตะเก้าอี้ 3 (สำรอง) = ได้เก้าอี้ 3
      const m = CM.withChairsFrom(doc, [big, me], [{ party_id: me.id, table_id: 'tC' }], kts, 'tC', 'r3')
      t.eq(m[0].chairs, ['r3'], 'แตะเก้าอี้สำรอง = นั่งตรงนั้นได้')
      // ระบบเลือกให้: ไม่ทับ 2 ตัวแรก (ตัวที่ 3 ว่าง)
      const s = CM.withSuggestedChairs(doc, [big, me], [{ party_id: me.id, table_id: 'tC' }], kts)
      t.ok(s[0].chairs?.length === 1 && !['r1', 'r2'].includes(s[0].chairs[0]), `ไม่ทับคนที่ใช้อยู่ (${s[0].chairs})`)
      // 2 คนเข้า: ได้ 3 + 4 (เดิมได้แค่ 4 → "ที่นั่งไม่พอ")
      const two = party('ปิติ ยินดี', { adults: 2 })
      const m2 = CM.withChairsFrom(doc, [big, two], [{ party_id: two.id, table_id: 'tC' }], kts, 'tC', 'r3')
      t.eq(m2[0].chairs, ['r3', 'r4'])
      t.eq(CM.seatShortOf(doc, [big, two], m2, kts, 'tC'), 0, 'ไม่ขาดที่นั่ง')
      // ข้อความที่นั่ง = ที่ใช้อยู่จริง + หมายเหตุตัวสำรอง
      t.eq(CM.seatTextOf(doc, big, kts), '1–2')
      t.eq(CM.seatNoteOf(doc, big, kts)?.text, 'ใช้ 2 ที่ · ที่นั่ง 3 ว่างให้คนอื่นนั่งได้')
      t.eq(CM.unseatedAt(R, [big], kts), [], 'ไม่นับว่า "ยังไม่เลือกที่นั่ง"')
      t.eq(PM.partySeatText(R, big, kts), '1–2', 'เอกสารพิมพ์ = ที่ใช้อยู่จริง')
    })
  }

  t.test('คนกลับมาครบ (ยังไม่มีใครเลือกตัวสำรอง) = เก้าอี้ 3 ตัวเป็นของเขาเหมือนเดิม', () => {
    const big = party('มานี มีนา', { adults: 3, table_id: 'tC', chairs: ['r1', 'r2', 'r3'] })
    t.eq(CM.partyChairs(R, big, true), ['r1', 'r2', 'r3'])
    t.eq(CM.seatTextOf(doc, big, true), '1–3')
    t.eq(CM.seatNoteOf(doc, big, true), null)
    const me = party('ชูใจ รักเรียน')
    const m = CM.withChairsFrom(doc, [big, me], [{ party_id: me.id, table_id: 'tC' }], true, 'tC', 'r1')
    t.eq(m[0].chairs, ['r4'], 'เก้าอี้ 1–3 ไม่ว่าง → ได้ตัวที่ว่างถัดไป')
  })

  t.test('ตอบไม่มา (ใช้ 0 ที่) = แบบเดิม: เก้าอี้ว่างทั้งหมด + ข้อความเดิม', () => {
    const no = party('มานะ อดทน', { adults: 2, rsvp: 'no', table_id: 'tC', chairs: ['r1', 'r2'] })
    t.eq(CM.seatTextOf(doc, no, true), '1–2', 'ข้อความยังบอกเก้าอี้ที่ถืออยู่')
    t.eq(CM.seatNoteOf(doc, no, true)?.text, 'ตอบไม่มา แต่ยังถือที่นั่ง 2 ที่')
    const me = party('ชูใจ รักเรียน')
    t.eq(CM.withChairsFrom(doc, [no, me], [{ party_id: me.id, table_id: 'tC' }], true, 'tC', 'r1')[0].chairs, ['r1'])
  })

  t.test('ทุกหน้าที่นับ/แสดงเก้าอี้ของแขกใช้กติกาเดียวกัน (ไม่อ่าน p.chairs ตรงๆ)', () => {
    const src = f => fs.readFileSync(path.join(t.repo, f), 'utf8')
    const files = [
      'components/seating/guests/TablePicker.tsx', 'components/seating/guests/TableCards.tsx',
      'components/seating/guests/TableGuestsDialog.tsx', 'components/seating/guests/ChairPickerDialog.tsx',
      'components/seating/onsite/CheckinDialog.tsx', 'components/seating/onsite/OnsiteTab.tsx',
      'components/seating/print/printModel.ts',
    ]
    for (const f of files) {
      const s = src(f)
      t.ok(!/validChairs\([^)]*\bp\.chairs\)|chairsText\([^)]*\bp\.chairs\)|validChairs\([^)]*party\?\.chairs\)/.test(s), `${f}: ไม่อ่าน p.chairs ตรงๆ`)
    }
    t.ok(/partyChairs\(item, p, kts\)\) if \(!e\.chairs\.has\(k\)\)/.test(src('components/seating/guests/TablePicker.tsx')), 'ผัง 3 มิติระบายเฉพาะเก้าอี้ที่ใช้อยู่จริง')
    const sql = src('supabase-fix-19-seating-spare-chairs.sql')
    t.ok(sql.includes('k.ord <= greatest(public.seat_party_need(p, e.kids_take_seat), 0)'), 'เซิร์ฟเวอร์ใช้ลำดับที่เลือกเหมือนกัน')
  })
}
