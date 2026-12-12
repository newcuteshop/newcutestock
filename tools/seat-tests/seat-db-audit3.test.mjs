// 12/12/2569 ร้านผังงานแต่ง รอบแก้บัค 3 กลุ่ม seat-db (บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ")
// - R1-C25 อัปเดตเป็นระยะ: ขอย้อน 15 วินาที (เดิม 2) — แถวจากรายการยาว (นำเข้าหลายร้อยรายชื่อ) ได้เวลา = ตอนเริ่มรายการ เครื่องอื่นเคยพลาดถาวร
// - R2-C10 หน้าแก้ไขแขก/walk-in: เซิร์ฟเวอร์ (fix-28) ตรวจที่นั่งของโต๊ะปลายทาง → hint over_capacity ; ติ๊กจัดเกิน = ส่ง force
// - R2-C12/C25 แก้จำนวนที่โต๊ะลงทะเบียนหลังอีกเครื่องยกเลิกเช็คอิน → hint not_checked_in : ปิดโหมดแก้ + อัปเดต + บอกตรวจกับแขก
// - R2-C9 ตั้ง "มา" หลายรายชื่อ: ฐานข้อมูลที่รัน fix-28 ล้าง 0/0 ให้เอง → นับว่าเปลี่ยนแล้ว (ไม่ส่งซ้ำ) ; ยังไม่รัน = ล้างทีละรายแบบเดิม
// - R2-L1 สร้างลิงก์ใหม่ระหว่างเปิดหน้าแก้ไขแขก: เครื่องอื่นแก้แล้ว = เปลี่ยนแค่ลิงก์ (บันทึกจะชนเวอร์ชัน) ไม่ทับของเครื่องอื่นเงียบๆ
// - R1-C24 นำเข้า: เวลาเพิ่มห่างแถวละ 1 มิลลิวินาที (fix-28) → byFileOrder เรียงตามไฟล์ (รูปเวลาแบบที่ Postgres ส่งมา)
// - fix-28: ฟังก์ชันที่คัดลอกมา = บรรทัดเดิมทุกตัวอักษร (บรรทัดที่ไม่มี "fix-28" ต้องมาจากรุ่นล่าสุด ตามลำดับเดิม)
//   + seat_create_event (fix-15): คัดลอกแขกจากงานเดิม = เวลาเพิ่มเรียงตามงานเดิม ; ไฟล์หลัง fix-28 ที่เขียนฟังก์ชันเหล่านี้ทับต้องคงส่วน fix-28
// - ข้อความ "ที่นั่งไม่พอ" ของหน้าแก้ไขแขกบอกแอปรุ่นก่อนที่เปิดค้าง (ไม่ส่ง force) ให้โหลดหน้าใหม่ — ตัวอ่านข้อความยังจับได้
// ไม่แตะเน็ต/ฐานข้อมูล — ชื่อสมมติทั้งหมด (ข้อสมมติฝั่งฐานข้อมูลอยู่ใน tools/db-tests/tests/106-seat-db-audit3.mjs)
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const ES = await t.load('components/seating/store/EventStore.tsx')
  const RPC = await t.load('components/seating/rpc.ts')
  const PD = await t.load('components/seating/guests/PartyDialog.tsx')
  const BB = await t.load('components/seating/guests/BulkBar.tsx')
  const SS = await t.load('lib/seatingSearch.ts')

  let n = 0
  const party = (name, o = {}) => ({
    id: `p${++n}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 3, kids: 1, members: null,
    phone: null, line_name: null, note: null, vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'staff', token: 'tok-old', table_id: 'tA', chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
  })

  t.test('R1-C25 อัปเดตเป็นระยะขอย้อน 15 วินาที: แถวที่ได้เวลาตอนเริ่มรายการยาว (7 วินาที) ยังมาถึงเครื่องอื่น', () => {
    t.eq(ES.SEAT_SYNC_OVERLAP_MS, 15000)
    t.eq(ES.seatSyncSince('2026-12-12T10:00:20.000Z'), '2026-12-12T10:00:05.000Z')
    t.eq(ES.seatSyncSince('2026-12-12T10:00:20.123456+00:00'), '2026-12-12T10:00:05.123Z', 'รูปเวลาแบบ Postgres')
    t.eq(ES.seatSyncSince('อ่านไม่ได้'), 'อ่านไม่ได้', 'อ่านไม่ได้ = ส่งค่าเดิม (แบบเดิม)')
    // จำลอง: นำเข้าเริ่ม T0 ใช้เวลา 7 วินาที — เครื่อง B อัปเดตตอน T0+3 (ยังไม่เห็น) → รอบถัดไปต้องได้แถวที่ updated_at = T0
    const T0 = Date.parse('2026-12-12T10:00:00.000Z')
    const rowUpdatedAt = T0
    const serverNowAtPoll = new Date(T0 + 3000).toISOString()
    const since = Date.parse(ES.seatSyncSince(serverNowAtPoll))
    t.ok(rowUpdatedAt > since, 'updated_at > since (seat_event_changes ส่งแถวนี้มา)')
    t.ok(!(rowUpdatedAt > T0 + 3000 - 2000), 'แบบเดิม (− 2 วินาที) พลาดแถวนี้')
    const src = t.readText('components/seating/store/EventStore.tsx')
    t.ok(/p_since: seatSyncSince\(since\)/.test(src), 'รอบอัปเดตใช้ seatSyncSince')
    t.ok(!/t - 2000/.test(src), 'ไม่เหลือ − 2000 มิลลิวินาที')
  })

  t.test('R2-C10 / R2-C12: ตัวอ่าน hint ของ fix-28 (ฐานข้อมูลเก่าไม่มี hint = ไม่เข้าเงื่อนไข)', () => {
    t.eq(RPC.isSeatOverCapacity({ code: 'P0001', message: 'x', hint: 'over_capacity' }), true)
    t.eq(RPC.isSeatOverCapacity('โต๊ะ A1 ที่นั่งไม่พอ: จะมี 9 คน (นั่งได้ 8) — ติ๊ก "จัดเกิน" ใต้ช่องโต๊ะแล้วกดบันทึกอีกครั้ง หรือเลือกโต๊ะอื่น (ยังไม่ได้บันทึก ; ติ๊กแล้วยังขึ้นข้อความนี้ = โหลดหน้าใหม่ก่อน)'), true,
      'ข้อความจาก saveRecord (ไม่มี hint)')
    // ข้อความใน fix-28 จริง (ตัวอ่านต้องจับได้ทั้งหน้าแก้ไขแขกและ walk-in ; หน้าแก้ไขแขกบอกให้โหลดหน้าใหม่ถ้าติ๊กแล้วยังขึ้น)
    const sql28 = t.readText('supabase-fix-28-seating-post.sql')
    const raised = [...sql28.matchAll(/raise exception '(โต๊ะ % ที่นั่งไม่พอ[^']*)'/g)].map(m => m[1])
    t.eq(raised.length, 2, 'seat_save_party + seat_walkin')
    for (const m of raised) t.eq(RPC.isSeatOverCapacity(m.replace('%', 'A1').replace('%', '9').replace('%', '8')), true, m)
    t.ok(raised[0].includes('ติ๊กแล้วยังขึ้นข้อความนี้ = โหลดหน้าใหม่ก่อน'), 'แอปรุ่นก่อนที่เปิดค้าง (ติ๊กจัดเกินแต่ไม่ส่ง force) รู้ว่าต้องโหลดหน้าใหม่')
    t.eq(RPC.isSeatOverCapacity('โต๊ะ VIP 1 ที่นั่งไม่พอแล้ว: จะมี 12 คน (นั่งได้ 10) — เครื่องอื่นเพิ่งจัดคนลงโต๊ะนี้'), true)
    t.eq(RPC.isSeatOverCapacity('โต๊ะ  ที่นั่งไม่พอ: จะมี 3 คน (นั่งได้ 2)'), true, 'โต๊ะไม่มีรหัส')
    t.eq(RPC.isSeatOverCapacity({ hint: 'chair_taken' }), false)
    t.eq(RPC.isSeatOverCapacity('ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดใหม่'), false)
    t.eq(RPC.isSeatOverCapacity('จัดไม่ลง 2 กลุ่ม — ที่นั่งไม่พอหรือกลุ่มใหญ่กว่าโต๊ะ'), false, 'ข้อความอื่นที่มีคำว่าที่นั่งไม่พอ')
    t.eq(RPC.isSeatOverCapacity(null), false)
    t.eq(RPC.isNotCheckedIn({ code: 'P0001', hint: 'not_checked_in' }), true)
    t.eq(RPC.isNotCheckedIn({ code: 'P0001', hint: 'over_capacity' }), false)
    t.eq(RPC.isNotCheckedIn(new Error('timeout')), false)
    t.eq(RPC.seatErrorText({ code: 'P0001', message: 'กลุ่มนี้ถูกยกเลิกเช็คอินจากเครื่องอื่นแล้ว — ยังไม่ได้บันทึก ตรวจกับแขก ถ้ามาจริงกดเช็คอินใหม่', hint: 'not_checked_in' }),
      'กลุ่มนี้ถูกยกเลิกเช็คอินจากเครื่องอื่นแล้ว — ยังไม่ได้บันทึก ตรวจกับแขก ถ้ามาจริงกดเช็คอินใหม่', 'ข้อความไทยจากฐานข้อมูลขึ้นตรงๆ')
  })

  t.test('R2-C10 หน้าแก้ไขแขก: force ส่งเฉพาะตอนส่ง table_id (เพิ่มใหม่ = true/false เสมอ ; ย้ายโต๊ะ = เฉพาะ true) ; เซิร์ฟเวอร์บอกเกิน = ช่องติ๊กจัดเกิน', () => {
    t.eq(PD.forceArg(true, 'tA', false), { force: false })
    t.eq(PD.forceArg(true, 'tA', true), { force: true })
    t.eq(PD.forceArg(true, undefined, true), {}, 'ไม่ลงโต๊ะ = ไม่ส่ง')
    t.eq(PD.forceArg(false, 'tA', false), {}, 'ย้ายโต๊ะไม่ติ๊ก = ไม่ส่ง (เซิร์ฟเวอร์ตรวจเสมอ ; ประวัติฐานข้อมูลเก่าไม่มีช่องแปลก)')
    t.eq(PD.forceArg(false, 'tA', true), { force: true })
    t.eq(PD.forceArg(false, null, true), {}, 'ย้ายออกจากโต๊ะ = ไม่ส่ง')
    const src = t.readText('components/seating/guests/PartyDialog.tsx')
    t.ok(/args = \{ event_id: event\.id, client_id: clientId\.current, \.\.\.sent, \.\.\.forceArg\(true, sent\.table_id, overConfirmed\) \}/.test(src), 'เพิ่มใหม่ส่ง force')
    t.ok(/args = \{ id: base\.id, updated_at: base\.updated_at, \.\.\.sent, \.\.\.forceArg\(false, sent\.table_id, overConfirmed\) \}/.test(src), 'แก้ไขส่ง force')
    t.ok(/matches: baseNow \? fresh => Object\.keys\(sent\)\.every/.test(src), 'ตรวจผลตาม sent (force ไม่อยู่ใน sent)')
    t.ok(/if \(isSeatOverCapacity\(out\.message\) && form\.table_id\) \{\r?\n\s+setSrvOver\(\{ table: form\.table_id, text: out\.message \}\)\r?\n\s+setOverOk\(null\)\r?\n\s+void store\.sync\(\)/.test(src),
      'เซิร์ฟเวอร์บอกเกิน = จำโต๊ะ + ล้างติ๊ก + อัปเดตตัวเลขโต๊ะ')
    t.ok(/\{srvOverShown && srvOverKey && \(/.test(src) && /checked=\{overOk === srvOverKey\}/.test(src), 'ช่องติ๊กจัดเกินของโต๊ะที่เซิร์ฟเวอร์บอก')
    t.ok(/const overConfirmed = over \? overOk === over\.key : srvOverKey !== null && overOk === srvOverKey/.test(src), 'ติ๊กของกล่องที่แสดงอยู่เท่านั้น')
  })

  t.test('R2-L1 สร้างลิงก์ใหม่: แถวไม่เปลี่ยน = ใช้แถวใหม่ ; เครื่องอื่นแก้แล้ว = เปลี่ยนแค่ลิงก์ (updated_at เดิม → บันทึกชนเวอร์ชัน)', () => {
    const base = party('แขกสมมติ ลิงก์', { table_id: 'tA', rsvp: 'pending', updated_at: '2026-12-12T09:00:00.000001Z' })
    const rotatedOnly = { ...base, token: 'tok-new', updated_at: '2026-12-12T09:05:00.000002Z' }
    const r1 = PD.rotatedBase(base, rotatedOnly)
    t.eq([r1.changedElsewhere, r1.base.token, r1.base.updated_at], [false, 'tok-new', '2026-12-12T09:05:00.000002Z'], 'ไม่มีใครแก้ = บันทึกต่อได้ปกติ')
    // ที่นั่ง (chairs) ไม่ได้แก้ในหน้านี้ — เปลี่ยนจากเครื่องอื่นได้โดยไม่นับว่าชน
    t.eq(PD.rotatedBase(base, { ...rotatedOnly, chairs: ['a1'] }).changedElsewhere, false)
    for (const [label, change] of [
      ['ย้ายโต๊ะ', { table_id: 'tB' }], ['ตั้งตอบรับ', { rsvp: 'yes' }], ['จำนวนที่ตอบ', { rsvp_adults: 2 }],
      ['หมายเหตุ', { note: 'โน้ตจากเครื่องอื่น' }], ['อนุมัติ', { needs_review: true }],
    ]) {
      const r = PD.rotatedBase(base, { ...rotatedOnly, ...change })
      t.eq([r.changedElsewhere, r.base.token, r.base.updated_at, r.base.table_id, r.base.rsvp], [true, 'tok-new', base.updated_at, 'tA', 'pending'], label)
    }
    const src = t.readText('components/seating/guests/PartyDialog.tsx')
    t.ok(!/onRotated=\{fresh => \{ setBase\(fresh\); store\.applyParties\(\[fresh\]\) \}\}/.test(src), 'ไม่ใช้แถวใหม่เป็นฐานของฟอร์มเดิมตรงๆ แล้ว')
    t.ok(/const r = rotatedBase\(base, fresh\)\r?\n\s+setBase\(r\.base\)\r?\n\s+if \(r\.changedElsewhere\) \{\r?\n\s+setConflict\(true\)/.test(src), 'เครื่องอื่นแก้ = ปุ่มโหลดข้อมูลล่าสุด')
  })

  t.test('R2-C9 ตั้ง "มา" หลายรายชื่อหลังรัน fix-28: เซิร์ฟเวอร์ล้าง 0/0 แล้ว = นับว่าเปลี่ยนแล้ว ไม่ส่ง seat_save_party ซ้ำ', async () => {
    const A = party('แขกสมมติ ก', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0, rsvp_source: 'guest' })
    const B = party('แขกสมมติ ข', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0 })
    const C = party('แขกสมมติ ค', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0 })
    const after = [
      // fix-28: ล้างในคำสั่งเดียวกับ bulk
      { ...A, rsvp: 'yes', rsvp_source: 'staff', rsvp_adults: null, rsvp_kids: null, updated_at: '2026-12-12T09:01:00.000001Z' },
      // เช็คอินแล้ว (จำนวนที่มาจริง) = ไม่นับ
      { ...B, rsvp: 'yes', rsvp_adults: null, rsvp_kids: null, checked_in_at: '2026-12-12T09:01:01Z', arrived_adults: 2, arrived_kids: 0 },
      // เครื่องอื่นกลับเป็นไม่มา = ไม่แตะ
      { ...C, rsvp: 'no' },
    ]
    const calls = []
    const call = async (fn, args) => {
      calls.push(fn)
      if (fn === 'seat_event_changes') return { ok: true, data: { server_now: '2026-12-12T09:01:10Z', event: null, groups: null, parties: after, deleted_party_ids: [] } }
      return { ok: false, error: { message: 'ไม่ควรเรียก' }, answered: true }
    }
    const r = await BB.resetZeroCounts(call, 'e1', [A, B, C], '2026-12-12T09:00:58.000Z')
    t.eq(calls, ['seat_event_changes'], 'อ่านครั้งเดียว ไม่ส่งซ้ำ')
    t.eq(r.fixed.map(p => [p.name, p.rsvp_adults, p.rsvp_kids]), [['แขกสมมติ ก', null, null]])
    t.eq(r.left, [])
    t.eq(BB.zeroResetNotice('ตั้งเป็น "มา"', 3, r), { ok: true, text: 'ตั้งเป็น "มา" 3 รายการแล้ว · 1 รายการที่เคยตอบ "ไม่มา" (0 คน) เปลี่ยนเป็นนับตามจำนวนที่เชิญแล้ว' })
  })

  t.test('R2-C12/C25 โต๊ะลงทะเบียน: แก้จำนวนหลังอีกเครื่องยกเลิกเช็คอิน (not_checked_in) = ปิดโหมดแก้ + อัปเดต ; walk-in โต๊ะเพิ่งเต็ม = อัปเดตตัวเลขโต๊ะ', () => {
    const ci = t.readText('components/seating/onsite/CheckinDialog.tsx')
    t.ok(/if \(res\.answered && update && isNotCheckedIn\(res\.error\)\) \{\r?\n\s+setEditing\(false\)\r?\n\s+setMsg\(\{ tone: 'warn', text: seatErrorText\(res\.error\) \}\)\r?\n\s+void store\.sync\(\)/.test(ci),
      'ปิดโหมดแก้ + ข้อความเตือน + อัปเดต')
    t.ok(/if \(editing && !party\.checked_in_at\) \{/.test(ci), 'ด่านฝั่งเครื่อง (ข้อมูลรอบล่าสุด) ยังอยู่')
    t.ok(/if \(update && fresh\?\.checked_in_at && party\.checked_in_at\) \{/.test(ci), 'ฐานข้อมูลยังไม่รัน fix-28 = ยังจับเวลาเช็คอินที่เปลี่ยนได้แบบเดิม')
    const wi = t.readText('components/seating/onsite/WalkinDialog.tsx')
    t.ok(/if \(res\.answered && isSeatOverCapacity\(res\.error\)\) \{\r?\n\s+setMsg\(\{ tone: 'warn', text: seatErrorText\(res\.error\) \}\)\r?\n\s+void store\.sync\(\)/.test(wi),
      'walk-in: อัปเดตตัวเลขโต๊ะ (โต๊ะที่ไม่ว่างพอหลุดจากรายการแนะนำเอง)')
    t.ok(/if \(tableId && !suggestions\.some\(s => s\.table\.id === tableId\)\) setTableId\(null\)/.test(wi), 'โต๊ะที่เลือกไม่ว่างพอแล้ว = ยกเลิกการเลือก (เดิม)')
  })

  t.test('R1-C24 นำเข้า: เวลาเพิ่มห่าง 1 มิลลิวินาที (รูปแบบเวลาที่ Postgres ส่งมา) → byFileOrder เรียงตามไฟล์ แม้ข้ามวินาที', () => {
    // seat_party_json ส่งเวลาแบบ to_jsonb(timestamptz): ตัดศูนย์ท้าย + "+00:00"
    const stamps = ['2026-12-12T10:00:00.998+00:00', '2026-12-12T10:00:00.999+00:00', '2026-12-12T10:00:01+00:00',
      '2026-12-12T10:00:01.001+00:00', '2026-12-12T10:00:01.01+00:00', '2026-12-12T10:00:01.011+00:00', '2026-12-12T10:00:01.1+00:00',
      '2026-12-12T10:00:01.101+00:00']
    const rows = stamps.map((c, i) => ({ id: `z${9 - i}`, side: 'groom', created_at: c, name: `แถว${i + 1}` }))
    const shuffled = [rows[5], rows[2], rows[7], rows[0], rows[3], rows[6], rows[1], rows[4]]
    t.eq([...shuffled].sort(SS.byFileOrder).map(r => r.name), rows.map(r => r.name))
    const src = t.readText('lib/seatingSearch.ts')
    t.ok(/supabase-fix-28/.test(src), 'คำอธิบายบอกว่าเริ่มเว้น 1 มิลลิวินาทีเมื่อรัน fix-28')
  })

  t.test('fix-28: ฟังก์ชันที่คัดลอกมา — บรรทัดที่ไม่มี "fix-28" มาจากรุ่นล่าสุดทุกตัวอักษรตามลำดับเดิม ; ไม่มีฟังก์ชันใหม่', () => {
    const norm = s => s.replace(/\r\n/g, '\n')
    const fix28 = norm(t.readText('supabase-fix-28-seating-post.sql'))
    // รุ่นล่าสุดก่อน fix-28 = นิยามสุดท้ายตามลำดับ MIGRATIONS ของชุดทดสอบฐานข้อมูล
    const run = t.readText('tools/db-tests/run.mjs')
    const files = [...run.matchAll(/^\s*'(supabase-[^']+\.sql)',?\s*$/gm)].map(m => m[1])
    const at28 = files.indexOf('supabase-fix-28-seating-post.sql')
    t.ok(at28 > files.indexOf('supabase-fix-21-seating-search.sql'), 'fix-28 อยู่หลังไฟล์ผังงานแต่งทุกไฟล์')
    const texts = new Map()
    const textOf = (file) => {
      if (!texts.has(file)) {
        let x = ''
        try { x = norm(t.readText(file)) } catch { x = '' }
        texts.set(file, x)
      }
      return texts.get(file)
    }
    const lastDef = (text, name) => {
      const i = text.lastIndexOf(`create or replace function public.${name}(`)
      if (i < 0) return null
      return text.slice(i, text.indexOf('\n$$;', i) + 4)
    }
    const names = fix28.match(/create or replace function public\.([a-z_]+)\(/g).map(s => s.slice('create or replace function public.'.length, -1))
    t.eq(names, ['seat_purge_event_personal', 'seat_import_parties', 'seat_read_party', 'seat_bulk_update_parties', 'seat_save_party', 'seat_walkin', 'seat_checkin',
      'seat_create_event'])
    const FROM = { seat_bulk_update_parties: 'supabase-fix-17-seating-priority.sql', seat_create_event: 'supabase-fix-15-seating-venue-link.sql' }
    for (const name of names) {
      let src = null
      for (const file of files.slice(0, at28)) if (lastDef(textOf(file), name)) src = file
      t.eq(src, FROM[name] ?? 'supabase-fix-12-seating.sql', `${name}: รุ่นล่าสุดก่อน fix-28`)
      const orig = lastDef(textOf(src), name).split('\n')
      const mine = lastDef(fix28, name).split('\n').filter(l => !l.includes('fix-28') && !/^\s*--/.test(l))
      // mine ต้องเป็นลำดับย่อยของ orig (ทุกบรรทัดที่ไม่ได้ทำเครื่องหมาย = บรรทัดเดิม)
      let j = 0
      for (const l of orig) if (j < mine.length && l === mine[j]) j++
      t.eq(j, mine.length, `${name}: บรรทัดที่ไม่ได้ทำเครื่องหมาย fix-28 ไม่ตรงกับรุ่นเดิม (${mine[j]})`)
      const dropped = orig.filter(l => l.trim() !== '' && !/^\s*--/.test(l) && !mine.includes(l)).length
      t.ok(dropped <= 8, `${name}: แทนบรรทัดเดิม ${dropped} บรรทัด`)
      // ไฟล์หลัง fix-28 ที่เขียนฟังก์ชันนี้ทับ ต้องคัดลอกจาก fix-28 (บรรทัด fix-28 อยู่ครบ) ไม่งั้นแก้ของไฟล์นี้หายเงียบๆ
      const fix28Lines = lastDef(fix28, name).split('\n').filter(l => l.includes('-- fix-28'))
      for (const file of files.slice(at28 + 1)) {
        const later = lastDef(textOf(file), name)
        if (later) t.ok(fix28Lines.every(l => later.split('\n').includes(l)), `${file} เขียน ${name} ทับโดยไม่มีส่วน fix-28`)
      }
    }
    // คัดลอกแขกจากงานเดิม: แทนแค่ 2 บรรทัดของคำสั่งคัดลอกแขก (คอลัมน์ + ค่า created_at)
    const ce = lastDef(fix28, 'seat_create_event')
    t.ok(/source, created_by, updated_by,  -- fix-28: \+ created_at\n\s+created_at\)  -- fix-28\n/.test(ce), 'คอลัมน์ created_at')
    t.ok(ce.includes("now() - ((count(*) over () - row_number() over (order by x.created_at, x.id) + 1) * interval '1 millisecond')  -- fix-28"),
      'เวลาเพิ่มตามลำดับของงานเดิม (order by เดียวกับคำสั่งเดิม)')
    t.ok(/\n\s+order by x\.created_at, x\.id;\n/.test(ce), 'ลำดับของคำสั่งเดิมยังอยู่')
    t.ok(/^begin;$/m.test(fix28) && /^commit;$/m.test(fix28), 'ทั้งไฟล์ในรายการเดียว')
    t.ok(!/\b(insert into|delete from|drop |alter table)\b/i.test(fix28.slice(0, fix28.lastIndexOf('\ncommit;')).replace(/^\s*--.*$/gm, '').replace(/insert into public\.seat_(parties|groups|imports|events)[\s\S]*?;/g, '')),
      'ไม่มีคำสั่งแก้ข้อมูล/โครงสร้าง (insert ในตัวฟังก์ชันเดิมเท่านั้น)')
    t.ok(run.includes("'supabase-fix-28-seating-post.sql'"), 'ชุดทดสอบฐานข้อมูลโหลดไฟล์นี้')
  })
}
