// ===== 12/12/2569 ผลตรวจระบบรอบ 3 (กลุ่ม seat-ui) — บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ" =====
// - R1-C26 แก้จำนวนที่นั่ง/รูปทรงโต๊ะ → เลขของเก้าอี้เดิมเปลี่ยน: เตือน "เลขเดิม → เลขใหม่" + "คงเลขเดิม" (ไม่แตะรหัสเก้าอี้ของแขก)
//   รอบทวน: คงเลขเดิมแล้วเพิ่มที่นั่งอีก = เลขซ้ำ → แถบบอก + "ใช้เลขใหม่" แก้เลขซ้ำ (เดิมแค่ปิดแถบ ผังบันทึกไม่ได้)
//   รอบทวน R2-L5: อักขระมองไม่เห็นหัวท้ายชื่อ (ฐานข้อมูลตัดทิ้ง) ไม่ทำให้เตือนผิดว่า "ยังไม่ถูกบันทึก"
// - R1-C27 รูปพื้นหลังเกินขอบเขตของฐานข้อมูล: normalizeLayout บอกเป็นภาษาไทย ; เทียบสเกลไม่ปรับ ; ช่องความกว้างจำกัดตามสัดส่วน
// - R2-C27 จัดใหม่ทั้งหมด / จัดทั้งกลุ่ม: แขกที่จัดใหม่ไม่ลง = คงโต๊ะเดิม (ที่นั่งไม่ถูกนับเป็นที่ว่าง → ไม่เกินโต๊ะ)
// - R2-L0 ประวัติซองทั้งงานเกิน 1,000 รายการ = บอกว่าแสดงเฉพาะล่าสุด
// - R2-L2 บอร์ดรายชื่อ ก–ฮ: ชื่อขึ้นต้นด้วยเครื่องหมายคำพูด/วงเล็บ ไม่มีหัว "#" ซ้ำกลางหมวด
// - R2-L3 การ์ดงาน "จัดโต๊ะแล้ว X%" ตัวหารเฉพาะแขกที่ต้องมีที่นั่ง (fix-29) ; ฐานข้อมูลรุ่นก่อน = แบบเดิม
// - R2-L4 ลิงก์ "Https://" แปลงเป็น "https://" ก่อนส่ง (ฐานข้อมูลรับเฉพาะตัวเล็ก)
// - R2-L5 สร้างงานใหม่ซ้ำ (already_saved) แต่แก้ช่องไปแล้ว = บอกว่าช่องไหนยังไม่ถูกบันทึก
// ชื่อแขกในไฟล์นี้แต่งขึ้นทั้งหมด
import { installTsxHooks } from './lib/tsx-hooks.mjs'

export default async function seatUiAudit3(t) {
  installTsxHooks()

  const S = await t.load('lib/seating.ts')
  const C = await t.load('lib/seatingChairs.ts')
  const RL = await t.load('components/seating/editor/seatRelabel.ts')
  const CAL = await t.load('components/seating/editor/CalibrateOverlay.tsx')
  const BG = await t.load('components/seating/editor/BgImageDialog.tsx')
  const RT = await t.load('components/seating/editor/RemoveTablesDialog.tsx')
  const PI = await t.load('components/seating/guests/planInput.ts')
  const P = await t.load('components/seating/guests/plan.ts')
  const AS = await t.load('components/seating/guests/AutoSeatDialog.tsx')
  const PM = await t.load('components/seating/print/printModel.ts')
  const EH = await t.load('components/seating/envelopes/EnvHistoryDialog.tsx')
  // การ์ดงาน/ฟอร์มสร้างงานใช้ next/link, next/navigation — ตัวช่วยอยู่ในไฟล์ล้วน eventHelpers.ts
  const EC = await t.load('components/seating/events/eventHelpers.ts')
  const NE = EC

  let n = 0
  const party = (name, o = {}) => ({
    id: `p${String(++n).padStart(4, '0')}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null,
    adults: 1, kids: 0, members: null, phone: null, line_name: null, note: null,
    vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'yes', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'import', token: 't', table_id: null, chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const L1ID = '0c6f1d2e-5a7b-4c3d-9e8f-00000000a001'
  const layout = (items, over = {}) => ({ v: 1, room: { w: 30, d: 20 }, grid: 0.5, view_rot: 0, bg: null, items, ...over })
  const rectTable = (over = {}) => {
    const it = { id: L1ID, type: 'table', prefix: 'L', num: 1, shape: 'rect', role: 'guest', seats: 10, x: 6, y: 6, w: 3.6, h: 0.9, rot: 0, ...over }
    return { ...it, seatno: C.defaultSeatNo(it) }
  }
  const labelsOf = it => it.seatno.labels

  // ------------------------------------------------------------------ R1-C26
  t.test('R1-C26 โต๊ะยาว 10 → 12 ที่: เลขเก้าอี้ฝั่ง b เดิม 6–10 กลายเป็น 7–11 → ตรวจเจอ + ข้อความ "เลขเดิม → เลขใหม่"', () => {
    const L1 = rectTable()
    t.eq(C.chairKeys('rect', 10), ['a1', 'a2', 'a3', 'a4', 'a5', 'b1', 'b2', 'b3', 'b4', 'b5'])
    t.eq(['b1', 'b2', 'b3', 'b4', 'b5'].map(k => labelsOf(L1)[k]), ['6', '7', '8', '9', '10'], 'เลขเดิมฝั่ง b')
    const doc = layout([L1])
    const next = layout([{ ...L1, seats: 12 }])
    const after = C.syncDocSeatNo(next).items[0]
    t.eq(['b1', 'b2', 'b3', 'b4', 'b5'].map(k => labelsOf(after)[k]), ['7', '8', '9', '10', '11'], 'เลขใหม่ฝั่ง b (เดิมเปลี่ยนเงียบๆ)')

    const found = C.seatRelabels(doc.items, [after])
    t.eq(found.length, 1)
    t.eq(found[0].changes.map(c => [c.key, c.from, c.to]),
      [['b1', '6', '7'], ['b2', '7', '8'], ['b3', '8', '9'], ['b4', '9', '10'], ['b5', '10', '11']])

    const entries = RL.nextRelabels(null, doc, next)
    t.eq(entries.length, 1)
    const cur = C.syncDocSeatNo(next)
    // แขก 2 กลุ่ม: กลุ่มแรกนั่ง b2–b3 (เลขเปลี่ยน) · กลุ่มสองนั่ง a1 (เลขไม่เปลี่ยน)
    const byTable = new Map([[L1ID, [party('ครอบครัวสมมติ ใจงาม', { table_id: L1ID, chairs: ['b2', 'b3'] }),
      party('คุณทดสอบ สุขสันต์', { table_id: L1ID, chairs: ['a1'] })]]])
    t.eq(RL.relabelHeldCount(entries, byTable), 1, 'นับเฉพาะกลุ่มที่เลือกเก้าอี้ที่เลขเปลี่ยน')
    t.eq(RL.relabelHeldCount(entries, null), null, 'ไม่รู้รายชื่อแขก (ผังสถานที่)')
    const txt = RL.relabelText(entries, cur, 1)
    t.eq(txt.lines, ['โต๊ะ L1: เลข 6–10 → 7–11'])
    t.ok(txt.note.includes('แขก 1 กลุ่ม') && txt.note.includes('คงเลขเดิม'), txt.note)
    t.ok(RL.relabelText(entries, cur, null).note.includes('ถ้าผังนี้ผูกกับงาน'), 'ไม่รู้รายชื่อแขก = ข้อความทั่วไป')
  })

  t.test('R1-C26 "คงเลขเดิม": เก้าอี้เดิมได้เลขเดิม เก้าอี้ใหม่ได้เลขถัดไป ไม่ซ้ำ ; รหัสเก้าอี้ไม่เปลี่ยน ; แถบหายเอง', () => {
    const L1 = rectTable()
    const doc = layout([L1])
    const next = layout([{ ...L1, seats: 12 }])
    const cur = C.syncDocSeatNo(next)
    const entries = RL.nextRelabels(null, doc, next)
    const r = RL.keepRelabeled(cur, entries)
    t.eq([r.kept, r.failed], [1, 0])
    const kept = r.doc.items[0]
    for (const k of Object.keys(labelsOf(L1))) t.eq(labelsOf(kept)[k], labelsOf(L1)[k], `เก้าอี้ ${k} เลขเดิม`)
    t.eq([labelsOf(kept).a6, labelsOf(kept).b6], ['11', '12'], 'เก้าอี้ใหม่ = เลขถัดจากเลขมากสุด')
    t.eq(C.duplicateLabels(kept), [], 'ไม่มีเลขซ้ำ')
    t.eq(Object.keys(labelsOf(kept)).sort(), C.chairKeys('rect', 12).slice().sort(), 'เลขครบทุกเก้าอี้')
    t.ok(C.syncSeatNo(kept) === kept, 'ผ่าน syncSeatNo แล้วไม่เปลี่ยน (commit ถัดไปไม่ทับ)')
    // บันทึกได้: normalizeLayout ไม่มีข้อผิดพลาด
    t.eq(S.normalizeLayout(r.doc).errors, [], 'บันทึกได้')
    t.eq(RL.liveRelabels(entries, r.doc), [], 'คงเลขเดิมแล้ว = แถบหาย')
    t.eq(RL.liveRelabels(entries, doc), [], 'ย้อนกลับ = แถบหาย')
    t.eq(RL.liveRelabels(entries, cur).length, 1, 'ยังเป็นเลขใหม่ = แถบยังอยู่')
  })

  t.test('R1-C26 แก้ต่อเนื่อง 10 → 12 → 14 = เทียบกับก่อนเปลี่ยนครั้งแรก ; ตั้งเลขเอง/โต๊ะกลมเพิ่มที่นั่ง/ไม่มีเลข = ไม่เตือน', () => {
    const L1 = rectTable()
    const d10 = layout([L1])
    const n12 = layout([{ ...L1, seats: 12 }])
    const e1 = RL.nextRelabels(null, d10, n12)
    const d12 = C.syncDocSeatNo(n12)
    const n14 = layout([{ ...d12.items[0], seats: 14 }])
    const e2 = RL.nextRelabels(e1, d12, n14)
    t.eq(e2.length, 1)
    t.eq(e2[0].changes.map(c => c.from), ['6', '7', '8', '9', '10'], 'เลขเดิมก่อนเปลี่ยนครั้งแรก')
    t.eq(e2[0].changes.map(c => c.to), ['8', '9', '10', '11', '12'])
    // ตั้งเลขเริ่มเอง (รูปร่างไม่เปลี่ยน) = ไม่เตือน
    const renum = layout([{ ...L1, seatno: { ...L1.seatno, first: 101 } }])
    t.eq(RL.nextRelabels(null, d10, renum), null)
    // โต๊ะกลม 8 → 10: r1..r8 เลขเดิม = ไม่เตือน
    const R = { id: 't-r', type: 'table', prefix: 'A', num: 1, shape: 'round', role: 'guest', seats: 8, x: 3, y: 3, w: 1.8, h: 1.8, rot: 0 }
    const R8 = { ...R, seatno: C.defaultSeatNo(R) }
    t.eq(RL.nextRelabels(null, layout([R8]), layout([{ ...R8, seats: 10 }])), null)
    // โต๊ะไม่เปิดเลขที่นั่ง = ไม่เตือน
    const plain = { ...R, seatno: undefined }
    t.eq(RL.nextRelabels(null, layout([plain]), layout([{ ...plain, seats: 12 }])), null)
    // เปลี่ยนรูปทรง กลม 8 → เหลี่ยม 8: เตือนถ้าเลขของรหัสที่ยังอยู่เปลี่ยน (รหัสคนละชุด = ไม่มีให้เทียบ)
    const sq = RL.nextRelabels(null, layout([R8]), layout([{ ...R8, shape: 'square' }]))
    t.ok(sq === null || sq.every(e => e.changes.every(c => c.from !== c.to)), 'เปลี่ยนรูปทรงไม่พัง')
  })

  // 12/12/2569 รอบทวน: คงเลขเดิมที่ 12 ที่ → เพิ่มเป็น 14 ที่ = เลขที่คงไว้ชนกับเลขอัตโนมัติ (เดิม "ใช้เลขใหม่" แค่ปิดแถบ ผังบันทึกไม่ได้)
  const keptAt12 = () => {
    const L1 = rectTable()
    const d10 = layout([L1])
    const n12 = layout([{ ...L1, seats: 12 }])
    const d12 = C.syncDocSeatNo(n12)
    const r = RL.keepRelabeled(d12, RL.nextRelabels(null, d10, n12))
    t.eq([r.kept, r.failed], [1, 0], 'คงเลขเดิมที่ 12 ที่ได้')
    return { L1, kept: r.doc }
  }

  t.test('R1-C26 (รอบทวน) คงเลขเดิมแล้วเพิ่มที่นั่งอีก → แถบบอก "เลข X ซ้ำกัน" ; "ใช้เลขใหม่" ทำให้ไม่ซ้ำ บันทึกได้', () => {
    for (const seats of [13, 14, 16, 20]) {
      const { kept } = keptAt12()
      const next = layout([{ ...kept.items[0], seats }])
      const grown = C.syncDocSeatNo(next)
      t.ok(C.duplicateLabels(grown.items[0]).length > 0, `${seats} ที่: เลขที่คงไว้ชนกับเลขอัตโนมัติ (สภาพที่ทำให้บันทึกไม่ได้)`)
      t.ok(S.normalizeLayout(grown).errors.some(e => e.includes('ซ้ำกัน')), `${seats} ที่: normalizeLayout ไม่ให้บันทึก`)

      const entries = RL.nextRelabels(null, kept, next)
      t.ok(entries && entries.length === 1, `${seats} ที่: ขึ้นแถบ`)
      t.eq(entries[0].dups, C.duplicateLabels(grown.items[0]), `${seats} ที่: แถบรู้ว่าเลขไหนซ้ำ`)
      const txt = RL.relabelText(entries, grown, null)
      t.ok(txt.lines[0].includes('ซ้ำกัน') && txt.note.includes('ใช้เลขใหม่') && txt.title.includes('ซ้ำ'), txt.lines[0])

      // "ใช้เลขใหม่" = เลขที่ชนกันกลับเป็นเลขอัตโนมัติ → ไม่ซ้ำ บันทึกได้ ; รหัสเก้าอี้ครบเท่าเดิม
      const a = RL.autoRelabeled(grown, RL.liveRelabels(entries, grown))
      t.eq(a.fixed, 1, `${seats} ที่: แก้ 1 โต๊ะ`)
      const it = a.doc.items[0]
      t.eq(C.duplicateLabels(it), [], `${seats} ที่: ไม่มีเลขซ้ำหลัง "ใช้เลขใหม่"`)
      t.eq(S.normalizeLayout(a.doc).errors, [], `${seats} ที่: บันทึกได้`)
      t.eq(Object.keys(labelsOf(it)).sort(), C.chairKeys('rect', seats).slice().sort(), `${seats} ที่: เลขครบทุกเก้าอี้`)
      t.ok(C.syncSeatNo(it) === it, `${seats} ที่: commit ถัดไปไม่ทับ`)
      t.ok(a.lines.length === 1 && a.lines[0].startsWith('โต๊ะ L1: เลข '), a.lines.join(' / '))
      t.eq(RL.liveRelabels(entries, a.doc), [], `${seats} ที่: แถบหาย`)

      // "คงเลขเดิม" ก็ทำให้ไม่ซ้ำ: เก้าอี้เดิมได้เลขเดิม (ของ 12 ที่ที่คงไว้) เก้าอี้ใหม่ได้เลขถัดไป
      const k = RL.keepRelabeled(grown, entries)
      t.eq([k.kept, k.failed], [1, 0])
      const ki = k.doc.items[0]
      t.eq(C.duplicateLabels(ki), [], `${seats} ที่: คงเลขเดิมแล้วไม่ซ้ำ`)
      for (const key of Object.keys(labelsOf(kept.items[0]))) t.eq(labelsOf(ki)[key], labelsOf(kept.items[0])[key], `${seats} ที่: ${key} เลขเดิม`)
      t.eq(S.normalizeLayout(k.doc).errors, [], `${seats} ที่: คงเลขเดิมแล้วบันทึกได้`)
    }
  })

  t.test('R1-C26 (รอบทวน) autoLabelsForClashes: ตัดเฉพาะเลขที่แก้เองที่ชน ; เลขแก้เองที่ไม่ชนคงไว้ ; ไม่ซ้ำ = ชิ้นเดิม', () => {
    const R = { id: 't-r2', type: 'table', prefix: 'A', num: 2, shape: 'round', role: 'guest', seats: 10, x: 3, y: 3, w: 1.8, h: 1.8, rot: 0 }
    const base = { ...R, seatno: C.defaultSeatNo(R) }
    // ตั้งเอง r3 = "11" และ r5 = "V1" (ยังไม่มีเก้าอี้ตัวที่ 11) → ไม่ซ้ำ
    const manual = C.syncSeatNo({ ...base, seatno: { ...base.seatno, manual: { r3: '11', r5: 'V1' } } })
    t.eq([labelsOf(manual).r3, labelsOf(manual).r5], ['11', 'V1'])
    t.ok(C.autoLabelsForClashes(manual) === manual, 'ไม่ซ้ำ = คืนชิ้นเดิม')
    // โต๊ะกลมเพิ่มเป็น 12 ที่: r11 อัตโนมัติ = 11 ชนกับ r3 ที่ตั้งเอง — เลขของเก้าอี้เดิมไม่เปลี่ยนเลย แต่ซ้ำ → ต้องขึ้นแถบ
    const next = layout([{ ...manual, seats: 12 }])
    const grown = C.syncDocSeatNo(next).items[0]
    t.eq(C.duplicateLabels(grown), ['11'])
    const entries = RL.nextRelabels(null, layout([manual]), next)
    t.ok(entries && entries.length === 1 && entries[0].changes.length === 0 && entries[0].dups.join() === '11', 'เลขซ้ำอย่างเดียวก็ขึ้นแถบ')
    t.eq(RL.relabelText(entries, layout([grown]), null).lines, ['โต๊ะ A2: เลข 11 ซ้ำกัน (ยังบันทึกไม่ได้)'])
    const fixed = C.autoLabelsForClashes(grown)
    t.eq([labelsOf(fixed).r3, labelsOf(fixed).r5, labelsOf(fixed).r11], ['3', 'V1', '11'], 'r3 กลับเป็นอัตโนมัติ ; V1 คงไว้')
    t.eq(fixed.seatno.manual, { r5: 'V1' })
    t.eq(C.duplicateLabels(fixed), [])
    // ก่อนแก้ซ้ำอยู่แล้ว (กำลังแก้เลขเองในแผง) = ไม่ขึ้นแถบเพราะเลขซ้ำ
    const dupBefore = C.syncSeatNo({ ...base, seatno: { ...base.seatno, manual: { r3: '4' } } })
    t.eq(C.duplicateLabels(dupBefore), ['4'])
    t.eq(RL.nextRelabels(null, layout([dupBefore]), layout([{ ...dupBefore, x: 5 }])), null, 'ย้ายโต๊ะ (รูปร่างไม่เปลี่ยน) = ไม่ขึ้นแถบ')
    // ไม่มีเลขซ้ำ: "ใช้เลขใหม่" = ไม่แก้อะไร (แค่ปิดแถบ)
    const L1 = rectTable()
    const n12 = layout([{ ...L1, seats: 12 }])
    const cur = C.syncDocSeatNo(n12)
    const a = RL.autoRelabeled(cur, RL.nextRelabels(null, layout([L1]), n12))
    t.eq(a.fixed, 0)
    t.ok(a.doc === cur, 'ผังเดิม (ไม่ commit)')
  })

  t.test('R1-C26 (รอบทวน) ปุ่ม "ใช้เลขใหม่" ในตัวแก้ผังเรียก autoRelabeled (ไม่ใช่แค่ปิดแถบ)', () => {
    const ed = t.readText('components/seating/editor/Editor.tsx')
    t.ok(ed.includes('onClick={acceptNewSeatNumbers}>ใช้เลขใหม่</button>'), 'ปุ่มใช้เลขใหม่ผูกกับ acceptNewSeatNumbers')
    t.ok(!ed.includes('onClick={() => setRelabel(null)}>ใช้เลขใหม่'), 'ไม่ใช่แค่ปิดแถบแล้ว')
    const fn = ed.slice(ed.indexOf('function acceptNewSeatNumbers()'), ed.indexOf('function acceptNewSeatNumbers()') + 400)
    t.ok(fn.includes('autoRelabeled(doc, relabelLive)') && fn.includes('ed.commit(r.doc)'), 'แก้เลขซ้ำแล้ว commit (ย้อนกลับได้)')
  })

  t.test('R1-C26 ข้อความหน้าต่างล้างที่นั่งไม่บอกว่า "เลขไม่เปลี่ยน" แล้ว ; ตัวแก้ผังใช้แถบเตือน', () => {
    const src = t.readText('components/seating/editor/RemoveTablesDialog.tsx')
    t.ok(!src.includes('เลขที่นั่งของแขกกลุ่มอื่นไม่เปลี่ยน</p>'), 'ข้อความเดิมที่ไม่จริงต้องหายไป')
    t.ok(RT.RELABEL_NOTE.includes('อาจได้เลขใหม่') && RT.RELABEL_NOTE.includes('คงเลขเดิม'), RT.RELABEL_NOTE)
    const ed = t.readText('components/seating/editor/Editor.tsx')
    t.ok(ed.includes('commit={userCommit}') && ed.includes('onCommit={userCommit}'), 'แผงรายละเอียด + ผืนผ้าใบผ่านตัวตรวจเลข')
    t.ok(ed.includes('>คงเลขเดิม</button>'), 'มีปุ่มคงเลขเดิม')
  })

  // ------------------------------------------------------------------ R1-C27
  const BGV = { path: 'bg/plan-1.png', x: 0, y: 0, w: 30, h: 20, opacity: 0.5, locked: true }
  t.test('R1-C27 normalizeLayout: รูปพื้นหลังเกินขอบเขตของฐานข้อมูล = ข้อผิดพลาดภาษาไทย (เดิมผ่าน แล้วฐานข้อมูลปฏิเสธทุกครั้ง)', () => {
    t.eq(S.normalizeLayout(layout([], { bg: BGV })).errors, [], 'ปกติ = ไม่มีข้อผิดพลาด')
    const big = S.normalizeLayout(layout([], { bg: { ...BGV, w: 2500 } })).errors
    t.eq(big.length, 1)
    t.ok(big[0].includes('ความกว้างต้องอยู่ระหว่าง 0.001 ถึง 2000'), big[0])
    t.ok(S.normalizeLayout(layout([], { bg: { ...BGV, h: 2000.0004 } })).errors.length === 0, 'ปัด 3 ตำแหน่งแล้ว = 2000 พอดี (ผ่าน)')
    t.ok(S.normalizeLayout(layout([], { bg: { ...BGV, h: 2000.01 } })).errors[0].includes('ความสูง'), 'สูงเกิน')
    t.ok(S.normalizeLayout(layout([], { bg: { ...BGV, x: -1000.5 } })).errors[0].includes('ตำแหน่ง'), 'ตำแหน่งเกิน')
    t.ok(S.normalizeLayout(layout([], { bg: { ...BGV, y: 1000 } })).errors.length === 0, 'ขอบพอดี = ผ่าน')
    t.eq(S.bgLimitErrors({ x: 0, y: 0, w: 0.0004, h: 1 }).length, 1, 'เล็กเกิน (ปัดแล้ว 0)')
    t.eq(S.BG_LIMITS, { posMin: -1000, posMax: 1000, sizeMin: 0.001, sizeMax: 2000 })
    const sql = t.readText('supabase-fix-12-seating.sql')
    t.ok(sql.includes("'ความกว้าง', 0.001, 2000") && sql.includes("'ตำแหน่ง x', -1000, 1000"), 'ขอบเขตตรงกับฐานข้อมูล')
  })

  t.test('R1-C27 เทียบสเกล: กรอกเป็นเซนติเมตร (800 แทน 8) = ไม่ปรับ ; กรอกถูก = ปรับเหมือนเดิม', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 10, y: 0 }
    const ok = CAL.calibrateBgSafe(BGV, a, b, 8)
    t.eq(ok, CAL.calibrateBg(BGV, a, b, 8), 'ผลเหมือนเดิมเมื่ออยู่ในขอบเขต')
    t.eq([ok.w, ok.h], [24, 16])
    t.ok(CAL.calibrateBg(BGV, a, b, 800).w > 2000, 'เดิมได้รูปกว้าง 2,400 ม.')
    t.eq(CAL.calibrateBgSafe(BGV, a, b, 800), null, 'ตอนนี้ไม่ปรับ')
    t.ok(CAL.CALIBRATE_TOO_BIG.includes('กรอกเป็นเมตร ไม่ใช่เซนติเมตร'), CAL.CALIBRATE_TOO_BIG)
    const ed = t.readText('components/seating/editor/Editor.tsx')
    t.ok(ed.includes('calibrateBgSafe(doc.bg, calibrate.a, calibrate.b, realM)') && ed.includes('bg={doc.bg}'), 'ตัวแก้ผังใช้ผลที่ตรวจแล้ว')
  })

  t.test('R1-C27 ช่องความกว้างรูปพื้นหลัง: สูงสุดตามสัดส่วนรูป (ความสูงไม่เกิน 2000 ม.)', () => {
    t.eq(BG.bgMaxWidth(1.5), 1000, 'รูปแนวนอน = 1000 เหมือนเดิม')
    t.eq(BG.bgMaxWidth(0.4), 800, 'รูปแนวตั้ง 0.4 → กว้างได้ 800 (สูง 2000)')
    t.ok(BG.bgMaxWidth(0.4) / 0.4 <= 2000)
    t.eq(BG.bgMaxWidth(0.0001), 0.5, 'ไม่ต่ำกว่าช่องต่ำสุด')
    t.eq(BG.bgMaxWidth(NaN), 1000)
  })

  // ------------------------------------------------------------------ R2-C27
  t.test('R2-C27 จัดใหม่ทั้งหมด: ครอบครัว 10 คนที่ A1 (10 ที่ เผื่อ 1) จัดใหม่ไม่ลง = คงโต๊ะเดิม ; คนอื่นไม่ถูกจัดทับที่ของเขา', () => {
    n = 0
    const A1 = { id: 't-a1', type: 'table', prefix: 'A', num: 1, shape: 'round', role: 'guest', seats: 10, x: 3, y: 3, w: 1.8, h: 1.8, rot: 0 }
    const A2 = { ...A1, id: 't-a2', num: 2, x: 7 }
    const doc = layout([A1, A2])
    const fam = party('ครอบครัวสมมติ รักดี', { adults: 10, table_id: 't-a1' })
    const singles = Array.from({ length: 9 }, (_, i) => party(`แขกสมมติ ลำดับ${i + 1}`, { table_id: 't-a2' }))
    const all = [fam, ...singles]
    const groups = new Map()
    const run = (moving, list) => {
      const tables = PI.toPlanTables(doc, [A1, A2], all, moving, false, 'code')
      const plan = P.planAutoSeat({ parties: list.map(p => PI.toPlanParty(p, false, groups)), tables, spare: 1, stage: null })
      return { plan, tables }
    }
    // แบบเดิม (รอบเดียว): ครอบครัวจัดไม่ลง แต่ที่ A1 ถูกนับว่าว่าง → แขกเดี่ยวลง A1 → ยืนยันแล้ว A1 เกิน
    const old = run(new Set(all.map(p => p.id)), all)
    t.ok(old.plan.unplaced.includes(fam.id), 'ครอบครัวจัดไม่ลง (กลุ่มใหญ่กว่าโต๊ะที่เผื่อ 1)')
    t.ok((old.plan.byTable['t-a1'] ?? []).length > 0, 'แบบเดิม: มีคนถูกจัดลง A1 ทั้งที่ครอบครัวยังนั่งอยู่')

    const res = PI.planKeepingSeated(all, run)
    t.eq(res.kept, [{ id: fam.id, table_id: 't-a1' }], 'ครอบครัวคงโต๊ะเดิม')
    t.eq(res.plan.byTable['t-a1'] ?? [], [], 'ไม่มีใครถูกจัดลง A1')
    t.ok(!res.plan.moves.some(m => m.party_id === fam.id), 'ไม่ย้ายครอบครัว')
    // ทุกโต๊ะไม่เกินจำนวนที่นั่งหลังยืนยัน (คนที่คงโต๊ะเดิม + คนที่ถูกจัดลง)
    const seatOf = new Map(all.map(p => [p.id, S.partyNeed(p, false)]))
    for (const tb of res.tables) {
      const fill = tb.fill + (res.plan.byTable[tb.id] ?? []).reduce((s, id) => s + seatOf.get(id), 0)
      t.ok(fill <= tb.seats, `โต๊ะ ${tb.code}: ${fill}/${tb.seats}`)
    }
    t.eq(res.plan.unplaced, [], 'แขกเดี่ยวลงครบ')
    const notes = AS.planNotes(res.plan, res.kept, id => all.find(p => p.id === id)?.name ?? '?', id => (id === 't-a1' ? 'A1' : 'A2'))
    t.ok(notes.keptText.startsWith('คงโต๊ะเดิม 1 กลุ่ม') && notes.keptText.includes('ครอบครัวสมมติ รักดี (โต๊ะ A1)'), notes.keptText)
    t.eq(notes.unplacedText, null, 'ไม่มีคนจัดไม่ลงจริง')
    // ไม่มีใครมีโต๊ะ = เหมือนเดิมทุกอย่าง (รอบเดียว)
    const fresh = all.map(p => ({ ...p, table_id: null }))
    const r2 = PI.planKeepingSeated(fresh, (moving, list) => ({ plan: P.planAutoSeat({
      parties: list.map(p => PI.toPlanParty(p, false, groups)),
      tables: PI.toPlanTables(doc, [A1, A2], fresh, moving, false, 'code'), spare: 1, stage: null }) }))
    t.eq(r2.kept, [])
    t.ok(r2.plan.unplaced.includes(fam.id))
    const n2 = AS.planNotes(r2.plan, r2.kept, id => fresh.find(p => p.id === id)?.name ?? '?', () => '?')
    t.ok(n2.unplacedText.startsWith('จัดไม่ลง 1 กลุ่ม'), n2.unplacedText)
  })

  t.test('R2-C27 หน้าต่างจัดทั้งกลุ่ม/ให้ระบบจัดใช้ planKeepingSeated + ยังคัดแขกด้วย seatEligible เหมือนเดิม', () => {
    const a = t.readText('components/seating/guests/AutoSeatDialog.tsx')
    const g = t.readText('components/seating/guests/AssignGroupDialog.tsx')
    t.ok(a.includes('planKeepingSeated(todo') && g.includes('planKeepingSeated(chosen'), 'ใช้ตัววางแผนแบบคงโต๊ะเดิม')
    t.ok(a.includes('if (!seatEligible(p)) return false'), 'AutoSeat คัดแขก')
    t.ok(g.includes('.filter(p => seatEligible(p))'), 'AssignGroup คัดแขก')
  })

  // ------------------------------------------------------------------ R2-L0
  t.test('R2-L0 ประวัติซองครบ 1,000 รายการ = บอกว่าแสดงเฉพาะล่าสุด ; น้อยกว่า = เหมือนเดิม', () => {
    t.eq(EH.ENV_HISTORY_LIMIT, 1000)
    const few = EH.envHistoryNote(999, true)
    t.eq(few.partial, null)
    t.eq(few.subtitle, 'ใหม่สุดก่อน · 999 รายการ')
    const full = EH.envHistoryNote(1000, true)
    t.eq(full.subtitle, 'ใหม่สุดก่อน · 1,000 รายการล่าสุด')
    t.ok(full.partial.startsWith('แสดง 1,000 รายการล่าสุดเท่านั้น') && full.partial.includes('ปุ่มประวัติของซองนั้น'), full.partial)
    t.ok(!EH.envHistoryNote(1000, false).partial.includes('ปุ่มประวัติของซองนั้น'), 'ประวัติซองเดียว = ไม่ชี้ไปที่อื่น')
  })

  // ------------------------------------------------------------------ R2-L2
  t.test('R2-L2 บอร์ด ก–ฮ: ชื่อขึ้นต้นด้วยเครื่องหมายคำพูด/วงเล็บ อยู่หมวดตัวอักษรจริง ไม่มีหัว "#" ซ้ำกลางหมวด', () => {
    t.eq(PM.letterOf({ name: '"แขกพิเศษ" ใจดี' }), 'ข')
    t.eq(PM.letterOf({ name: '(ครอบครัว) มีสุข' }), 'ค')
    t.eq(PM.letterOf({ name: '“เพื่อนสมมติ” ทดสอบ' }), 'พ')
    t.eq(PM.letterOf({ name: '[Team] Alpha' }), 'T')
    t.eq(PM.letterOf({ name: 'คุณกมล สมมติ' }), 'ก', 'คำนำหน้าคุณ ตัดเหมือนเดิม')
    t.eq(PM.letterOf({ name: 'เมฆ ทดสอบ' }), 'ม', 'ข้ามสระหน้าเหมือนเดิม')
    t.eq(PM.letterOf({ name: '123 สมมติ' }), '#', 'ขึ้นต้นด้วยตัวเลข = # เหมือนเดิม')
    const names = ['ขวัญ สมมติ', '"แขกพิเศษ" ใจดี', 'ขนุน ทดสอบ', '(ครอบครัว) มีสุข', 'คมสัน สมมติ', 'กมล ทดสอบ', 'ครอบครัวสมมติ หนึ่ง']
    const sorted = names.map(name => party(name)).sort(PM.byThaiName)
    const letters = sorted.map(p => PM.letterOf(p))
    const runs = letters.filter((l, i) => i === 0 || letters[i - 1] !== l)
    t.eq(runs, Array.from(new Set(runs)), `หัวหมวดไม่ซ้ำ: ${letters.join(' ')}`)
    t.ok(!letters.includes('#'), 'ไม่มีหมวด #')
  })

  // ------------------------------------------------------------------ R2-L3
  t.test('R2-L3 การ์ดงาน: ตัวหาร = แขกที่ต้องมีที่นั่ง (fix-29) ; ฐานข้อมูลรุ่นก่อน = แบบเดิม', () => {
    const base = { parties: 11, assigned_parties: 7 }
    t.eq(EC.assignedPct({ ...base, seatable_parties: null, assigned_seatable: null }), 64, 'ยังไม่รัน fix-29 = 7/11 เหมือนเดิม')
    t.eq(EC.assignedPct({ ...base, seatable_parties: 7, assigned_seatable: 7 }), 100, 'คนที่ต้องมีที่นั่งมีโต๊ะครบ = 100%')
    t.eq(EC.assignedPct({ ...base, seatable_parties: 7, assigned_seatable: 6 }), 86)
    t.eq(EC.assignedPct({ parties: 400, assigned_parties: 399, seatable_parties: 400, assigned_seatable: 399 }), 99, 'ยังเหลือคน = ไม่ขึ้น 100%')
    t.eq(EC.assignedPct({ parties: 3, assigned_parties: 0, seatable_parties: 0, assigned_seatable: 0 }), 100, 'ทุกคนตอบไม่มา = ไม่มีใครต้องจัด')
    t.eq(EC.assignedPct({ parties: 0, assigned_parties: 0, seatable_parties: 0, assigned_seatable: 0 }), 0, 'ยังไม่มีแขก')
    const raw = { id: 'e1', slug: 's', name1: 'ก', name2: 'ข', event_date: '2027-01-01', parties: 11, assigned_parties: 7 }
    const old = S.parseSeatEventSummary(raw)
    t.eq([old.seatable_parties, old.assigned_seatable], [null, null], 'ไม่มีช่อง = null')
    const now = S.parseSeatEventSummary({ ...raw, seatable_parties: 7, assigned_seatable: 6 })
    t.eq([now.seatable_parties, now.assigned_seatable], [7, 6])
    const card = t.readText('components/seating/events/EventCard.tsx')
    t.ok(card.includes('const pct = assignedPct(e)') && card.includes("from './eventHelpers'"), 'การ์ดใช้ assignedPct')
  })

  // ------------------------------------------------------------------ R2-L4
  t.test('R2-L4 ลิงก์ขึ้นต้นตัวใหญ่ (Https://) แปลงเป็นตัวเล็กก่อนส่ง ทุกช่องลิงก์', () => {
    t.eq(S.httpsLower('Https://maps.example.com/A'), 'https://maps.example.com/A')
    t.eq(S.httpsLower('  HTTPS://line.example/Ab  '), 'https://line.example/Ab')
    t.eq(S.httpsLower('https://ok.example'), 'https://ok.example')
    t.eq(S.httpsLower('http://plain.example'), 'http://plain.example', 'http ไม่แตะ (ด่านเดิมปฏิเสธเหมือนเดิม)')
    t.ok(/^https:\/\/[^\s]+$/.test(S.httpsLower('HtTpS://x.example/Q')), 'ผ่านรูปแบบของฐานข้อมูล (ตัวเล็ก)')
    for (const f of ['components/seating/events/NewEventForm.tsx', 'components/seating/summary/EventInfoDialog.tsx',
      'components/seating/settings/SettingsClient.tsx', 'components/seating/venues/VenueInfoDialog.tsx']) {
      t.ok(t.readText(f).includes('httpsLower('), `${f} ใช้ httpsLower`)
    }
  })

  // ------------------------------------------------------------------ R2-L5
  t.test('R2-L5 สร้างงานซ้ำ (already_saved) แต่แก้ช่องไปแล้ว = บอกช่องที่ยังไม่ถูกบันทึก ; เหมือนเดิม = null', () => {
    const ev = { name1: 'บ่าวสมมติ', name2: 'สาวสมมติ', event_date: '2027-02-14', start_time: '18:00', venue_name: 'ห้องทดสอบ',
      venue_address: null, map_url: null }
    const p = { name1: 'บ่าวสมมติ', name2: 'สาวสมมติ', event_date: '2027-02-14', start_time: '18:00', venue_name: 'ห้องทดสอบ',
      map_url: null, venue_id: 'v1', room_w: 30, room_d: 20 }
    t.eq(NE.alreadyCreatedNote(ev, p, []), null, 'ข้อมูลเดียวกัน = ไม่มีอะไรต้องบอก')
    t.eq(NE.alreadyCreatedNote(ev, { ...p, name1: '  บ่าวสมมติ ' }, []), null, 'ต่างแค่เว้นวรรค = เหมือนกัน')
    const d = NE.alreadyCreatedNote(ev, { ...p, event_date: '2027-02-15', map_url: 'https://maps.example/x' }, [])
    t.ok(d.includes('วันงาน, ลิงก์แผนที่') && d.includes('ระบบไม่สร้างงานซ้ำ'), d)
    const s = NE.alreadyCreatedNote(ev, p, [{ ...p, venue_id: 'v2' }])
    t.ok(s.includes('ผังเริ่มต้น'), 'ผังเริ่มต้นที่ส่งครั้งก่อนต่างจากตอนนี้')
    t.eq(NE.alreadyCreatedNote(ev, p, [{ ...p }]), null, 'ส่งครั้งก่อนเหมือนกัน = ไม่บอก')
    // รอบทวน: ก๊อปชื่อมาติดอักขระมองไม่เห็นหัวท้าย (ฐานข้อมูลตัดทิ้งตอนเก็บ — product_clean_text) = ไม่ใช่การแก้ → ไม่เตือน
    const ZW = [0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x2060, 0x2064, 0x0085, 0x180e, 0x202a, 0x202e, 0xfeff, 0x00a0, 0x3000]
    for (const c of ZW) {
      const z = String.fromCharCode(c)
      t.eq(NE.alreadyCreatedNote(ev, { ...p, name1: `บ่าวสมมติ${z}`, venue_name: `${z}ห้องทดสอบ ${z}` }, []), null,
        `U+${c.toString(16).padStart(4, '0')} หัว/ท้าย = เหมือนกัน`)
    }
    // อักขระมองไม่เห็น "ข้างใน" ฐานข้อมูลไม่ตัด → ยังนับว่าต่าง (ไม่กลบการแก้จริง)
    const mid = NE.alreadyCreatedNote(ev, { ...p, name1: `บ่าว${String.fromCharCode(0x200b)}สมมติ` }, [])
    t.ok(mid !== null && mid.includes('ชื่อบ่าวสาว'), 'ข้างในต่าง = ยังเตือน')
    t.ok(NE.alreadyCreatedNote(ev, { ...p, name1: `บ่าวสมมติใหม่${String.fromCharCode(0x200b)}` }, []).includes('ชื่อบ่าวสาว'), 'แก้จริง = ยังเตือน')
    // ตัวกรองหัวท้ายในโค้ดเขียนเป็น \uXXXX (ไม่มีอักขระมองไม่เห็นจริงในไฟล์)
    const helperSrc = t.readText('components/seating/events/eventHelpers.ts')
    t.ok(![...helperSrc].some(ch => ZW.includes(ch.codePointAt(0))), 'ไม่มีอักขระมองไม่เห็นในซอร์ส')
    const src = t.readText('components/seating/events/NewEventForm.tsx')
    t.ok(src.includes('already_saved') && src.includes('เปิดงานที่สร้างไว้') && src.includes('alreadyCreatedNote('),
      'หน้าสร้างงานแสดงคำเตือน + ปุ่มเปิดงาน')
  })
}
