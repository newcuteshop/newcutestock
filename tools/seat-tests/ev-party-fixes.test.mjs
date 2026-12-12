// ===== 11/12/2569 แก้ก่อนงานจริง (ผลตรวจบัค กลุ่ม ev-party) — หน้าแก้ไขแขก / ตั้งตอบรับหลายรายชื่อ / แก้ข้อมูลงาน =====
// - แขกตอบ "ไม่มา" ทางลิงก์ (ระบบเก็บจำนวนที่ตอบ 0/0) แล้วทีมงานเปลี่ยนเป็น "มา" → เดิมนับ 0 ที่นั่ง
//   หน้าแก้ไขแขก: ออกจาก "ไม่มา" ที่ 0/0 = ล้างช่องจำนวนที่ตอบ (ว่าง = ตามที่เชิญ) ; "มา" แต่ 0/0 = เตือน + ปุ่มล้าง
//   ตั้งหลายรายชื่อ: seat_bulk_update_parties รับแค่ rsvp → บอกก่อนกด + หลังสำเร็จล้างจำนวนที่ตอบทีละราย (seat_save_party เดิม)
//   ล้างไม่สำเร็จ = แจ้งชื่อรายการที่ยังนับ 0 ที่นั่ง (ค้างจนกดปิด) ; ล้างครบ = โทสต์สำเร็จ (ไม่ใช่สีแดง)
// - เช็คอินแล้ว: หน้าแก้ไขแขกบอกจำนวนที่มาจริง + แก้ผู้ใหญ่/เด็กตรงนี้ไม่เปลี่ยนที่นั่ง (แก้ที่แท็บจุดต้อนรับ)
// - เพิ่มแขกใหม่ หลัง "ไม่แน่ใจว่าบันทึกแล้ว" แล้วแก้ฟอร์มก่อนกดซ้ำ → เดิมปิดหน้าต่างทั้งที่ที่แก้ไม่ถูกบันทึก
// - แก้ข้อมูลงาน: เดิมส่ง updated_at ล่าสุดของ store + ทุกช่องจากตอนเปิด = เขียนทับเครื่องอื่นเงียบ
// ไม่แตะเน็ต/ฐานข้อมูล — ชื่อสมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const PD = await t.load('components/seating/guests/PartyDialog.tsx')
  const BB = await t.load('components/seating/guests/BulkBar.tsx')
  const EI = await t.load('components/seating/summary/EventInfoDialog.tsx')
  const S = await t.load('lib/seating.ts')

  let n = 0
  const party = (name, o = {}) => ({
    id: `p${++n}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 3, kids: 1, members: null,
    phone: null, line_name: null, note: null, vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'staff', token: 't', table_id: 'tA', chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  // ฟอร์มของหน้าแก้ไขแขก (รูปเดียวกับ formOf ใน PartyDialog)
  const formFrom = p => ({
    name: p.name, nickname: p.nickname ?? '', side: p.side, group_id: p.group_id,
    adults: String(p.adults), kids: String(p.kids), members: p.members ?? '', phone: p.phone ?? '', line_name: p.line_name ?? '', note: p.note ?? '',
    vip: p.vip, no_pork: p.no_pork, vegetarian: p.vegetarian, wheelchair: p.wheelchair, allergy: p.allergy ?? '', high_chair: String(p.high_chair),
    rsvp: p.rsvp, rsvp_adults: p.rsvp_adults === null ? '' : String(p.rsvp_adults), rsvp_kids: p.rsvp_kids === null ? '' : String(p.rsvp_kids),
    rsvp_message: p.rsvp_message ?? '', table_id: p.table_id, approve: false,
  })

  t.test('R2-C9 หน้าแก้ไขแขก: ออกจาก "ไม่มา" ที่ตอบ 0/0 = ล้างช่องจำนวนที่ตอบ ; จำนวนที่ตอบจริงไม่แตะ', () => {
    t.eq(PD.zeroRsvpCounts('0', '0'), true)
    t.eq(PD.zeroRsvpCounts('0', ''), true, 'ผู้ใหญ่ 0 เด็กว่าง = 0 คน')
    t.eq(PD.zeroRsvpCounts('', '0'), false, 'ผู้ใหญ่ว่าง = ตามที่เชิญ (ไม่ใช่ 0)')
    t.eq(PD.zeroRsvpCounts('', ''), false)
    t.eq(PD.zeroRsvpCounts('0', '1'), false)
    t.eq(PD.zeroRsvpCounts('3', '1'), false)

    const declined = formFrom(party('ครอบครัวสมมติ ก', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0, rsvp_source: 'guest' }))
    const toYes = PD.withRsvp(declined, 'yes')
    t.eq([toYes.rsvp, toYes.rsvp_adults, toYes.rsvp_kids], ['yes', '', ''], 'ไม่มา 0/0 → มา = ช่องว่าง (ส่ง null = ตามที่เชิญ)')
    t.eq(toYes.name, declined.name, 'ช่องอื่นอยู่ครบ')
    t.eq(toYes.adults, '3')
    const toMaybe = PD.withRsvp(declined, 'maybe')
    t.eq([toMaybe.rsvp_adults, toMaybe.rsvp_kids], ['', ''], 'ไม่มา 0/0 → ยังไม่แน่ใจ = ล้างเหมือนกัน')
    const stay = PD.withRsvp(declined, 'no')
    t.eq([stay.rsvp, stay.rsvp_adults, stay.rsvp_kids], ['no', '0', '0'], 'กดไม่มาซ้ำ = ไม่แตะ')

    const realNo = formFrom(party('ครอบครัวสมมติ ข', { rsvp: 'no', rsvp_adults: 2, rsvp_kids: 1 }))
    const back = PD.withRsvp(realNo, 'yes')
    t.eq([back.rsvp, back.rsvp_adults, back.rsvp_kids], ['yes', '2', '1'], 'จำนวนที่ตอบไว้จริง (มากกว่า 0) ไม่ถูกล้าง')
    const yesReal = formFrom(party('ครอบครัวสมมติ ค', { rsvp: 'yes', rsvp_adults: 4, rsvp_kids: 0 }))
    const toNo = PD.withRsvp(yesReal, 'no')
    t.eq([toNo.rsvp, toNo.rsvp_adults, toNo.rsvp_kids], ['no', '4', '0'], 'มา → ไม่มา ไม่แตะจำนวน')
  })

  t.test('R2-C9 ผลกับที่นั่ง: มา + 0/0 = 0 ที่นั่ง (เหตุของบัค) ; ล้างแล้ว (null) = ตามที่เชิญ', () => {
    const bug = party('ครอบครัวสมมติ ง', { rsvp: 'yes', rsvp_adults: 0, rsvp_kids: 0 })
    t.eq(S.partyNeed(bug, true), 0, 'ก่อนแก้: นับ 0 ที่นั่ง')
    const fixed = { ...bug, rsvp_adults: null, rsvp_kids: null }
    t.eq(S.partyNeed(fixed, true), 4, 'ล้างช่อง = ตามที่เชิญ 3+1')
    t.eq(S.partySize(fixed), 4)
  })

  t.test('R2-C9 หน้าแก้ไขแขก: ปุ่มสถานะใช้ withRsvp + เตือน "มา" 0/0 พร้อมปุ่มใช้จำนวนตามที่เชิญ (44px)', () => {
    const pd = t.readText('components/seating/guests/PartyDialog.tsx')
    t.ok(/onClick=\{\(\) => setForm\(f => withRsvp\(f, r\)\)\}/.test(pd), 'กดสถานะ = withRsvp')
    t.ok(!/onClick=\{\(\) => set\('rsvp', r\)\}/.test(pd), 'ไม่ตั้ง rsvp ตรงๆ แล้ว')
    t.ok(/const zeroYes = !arrived && form\.rsvp === 'yes' && zeroRsvpCounts\(form\.rsvp_adults, form\.rsvp_kids\)/.test(pd), 'เงื่อนไขเตือน')
    t.ok(/\{zeroYes && \(/.test(pd) && /ระบบจะนับเป็น 0 ที่นั่ง/.test(pd), 'ข้อความเตือน')
    t.ok(/className="btn-secondary min-h-\[44px\] self-start"[^>]*\r?\n\s+onClick=\{\(\) => setForm\(f => \(\{ \.\.\.f, rsvp_adults: '', rsvp_kids: '' \}\)\)\}/.test(pd), 'ปุ่มล้างช่อง 44px')
  })

  t.test('R2-C9 ตั้ง "มา" หลายรายชื่อ: หารายการ 0/0 ถูกตัว + บอกก่อนกด + ล้างจำนวนที่ตอบหลังบันทึก', () => {
    const A = party('แขกสมมติ ก', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0 })
    const B = party('แขกสมมติ ข', { rsvp: 'yes', rsvp_adults: 3, rsvp_kids: 1 })
    const C = party('แขกสมมติ ค')
    const D = party('แขกสมมติ ง', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0, checked_in_at: '2026-12-11T09:00:00Z', arrived_adults: 2, arrived_kids: 0 })
    const E = party('แขกสมมติ จ', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0, adults: 0, kids: 0 })
    const F = party('แขกสมมติ ฉ', { rsvp: 'yes', rsvp_adults: 0, rsvp_kids: null })
    t.eq(BB.zeroAnswerParties([A, B, C, D, E, F]).map(p => p.name), ['แขกสมมติ ก', 'แขกสมมติ ฉ'],
      'เฉพาะ 0/0 ที่ยังไม่เช็คอิน + เชิญไว้มากกว่า 0 (ตอบจริง/ยังไม่ตอบจำนวน/เช็คอินแล้ว ไม่นับ)')
    const many = Array.from({ length: 10 }, (_, i) => ({ name: `แขกสมมติ ${i + 1}` }))
    t.eq(BB.namesText(many), 'แขกสมมติ 1, แขกสมมติ 2, แขกสมมติ 3, แขกสมมติ 4, แขกสมมติ 5, แขกสมมติ 6, แขกสมมติ 7, แขกสมมติ 8 และอีก 2 รายการ')
    t.eq(BB.namesText([A]), 'แขกสมมติ ก')
    const label = 'ตั้งเป็น "มา"'
    const ok = BB.zeroResetNotice(label, 5, { fixed: [A, F], left: [] })
    t.eq(ok.ok, true, 'ล้างครบ = โทสต์สำเร็จ (ไม่ใช่สีแดง)')
    t.ok(ok.text.startsWith('ตั้งเป็น "มา" 5 รายการแล้ว') && ok.text.includes('2 รายการที่เคยตอบ "ไม่มา" (0 คน) เปลี่ยนเป็นนับตามจำนวนที่เชิญแล้ว'), ok.text)
    const part = BB.zeroResetNotice(label, 5, { fixed: [A], left: [F] })
    t.eq(part.ok, false, 'ล้างไม่ครบ = ค้างไว้จนกดปิด')
    t.ok(part.text.includes('1 รายการที่เคยตอบ') && part.text.includes('แต่ 1 รายการยังนับเป็น 0 ที่นั่ง') && part.text.includes('แขกสมมติ ฉ') && part.text.includes('ใช้จำนวนตามที่เชิญ'), part.text)
    t.ok(!part.text.includes('แขกสมมติ ก'), 'ไม่ใส่ชื่อที่ล้างสำเร็จแล้วในรายการที่ต้องแก้')
    const none = BB.zeroResetNotice(label, 5, { fixed: [], left: [] })
    t.eq(none, { ok: true, text: 'ตั้งเป็น "มา" 5 รายการแล้ว' }, 'เครื่องอื่นแก้ไปแล้วทั้งหมด = ข้อความปกติ')

    const bulk = t.readText('components/seating/guests/BulkBar.tsx')
    t.ok(/const zeroAfter = p\.rsvp === 'yes' \? zeroAnswerParties\(parties\) : \[\]/.test(bulk), 'จำรายการก่อนส่ง เฉพาะตั้ง "มา"')
    t.ok(/const since = zeroAfter\.length > 0 \? resetSince\(store\.serverNow, zeroAfter\) : null/.test(bulk), 'จุดเริ่มอ่านแถวล่าสุดจำไว้ก่อนส่ง bulk')
    t.ok(/await resetZeroCounts\(\(fn, args\) => seatRpc\(sb, fn, args\), eventId, zeroAfter, since\)/.test(bulk), 'หลัง bulk สำเร็จ = ล้างทีละราย')
    t.ok(/if \(r\.fixed\.length > 0\) store\.applyParties\(r\.fixed\)\r?\n\s+notify\(zeroResetNotice\(label, n, r\)\)/.test(bulk), 'อัปเดตแถวที่ล้างแล้ว + แจ้งผล')
    t.ok(!/zeroYesWarning/.test(bulk), 'ไม่มีโทสต์สีแดงทั้งที่บันทึกสำเร็จแล้ว')
    t.ok(/\{zeroAnswer\.length > 0 && \(/.test(bulk) && /zeroAnswer=\{zeroAnswer\}/.test(bulk), 'บอกในหน้าต่างก่อนกด')
    t.ok(/กด &quot;มา&quot; แล้วระบบจะเปลี่ยนรายการเหล่านี้เป็นนับตามจำนวนที่เชิญให้ด้วย/.test(bulk), 'ข้อความก่อนกดตรงกับที่ระบบทำ')
    t.ok(!/onPatch\(\{[^}]*rsvp_adults/.test(bulk), 'ไม่ส่งจำนวนที่ตอบผ่าน bulk (ฐานข้อมูลไม่รับ)')
    t.ok(!/note:/.test(bulk), 'ยังไม่ส่งหมายเหตุทั้งช่อง (กติกาเดิม)')
    const sql = t.readText('supabase-fix-17-seating-priority.sql')
    t.ok(/if v_k not in \('side', 'group_id', 'vip', 'no_pork', 'vegetarian', 'rsvp', 'needs_review', 'priority'\) then/.test(sql),
      'seat_bulk_update_parties ยังไม่รับ rsvp_adults/rsvp_kids → ล้างทีละรายด้วย seat_save_party แทน')
  })

  t.test('R2-C9 รอบ 2: ล้างจำนวนที่ตอบทีละราย (seat_save_party เดิม) — ส่งเฉพาะ id/updated_at ใหม่/จำนวน null ; เครื่องอื่นแก้แล้ว = ไม่แตะ', async () => {
    // จุดเริ่มอ่านแถวล่าสุด
    t.eq(BB.resetSince('2026-12-11T09:00:10.000Z', []), '2026-12-11T09:00:08.000Z', 'เวลาเซิร์ฟเวอร์รอบล่าสุด ถอย 2 วินาที')
    t.eq(BB.resetSince(null, [{ updated_at: '2026-12-05T01:00:00.123456Z' }, { updated_at: '2026-12-03T01:00:00Z' }]), '2026-12-03T00:59:59.000Z',
      'ไม่มีเวลาเซิร์ฟเวอร์ = แก้ล่าสุดที่เก่าสุดถอย 1 วินาที')
    t.eq(BB.resetSince('', [{ updated_at: 'x' }]), null, 'อ่านไม่ได้เลย = ไม่ล้างอัตโนมัติ')

    // จำลองเซิร์ฟเวอร์ (ไม่แตะเน็ต) — หลัง bulk แถวได้ updated_at ใหม่
    const A = party('แขกสมมติ ป', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0, rsvp_source: 'guest' })
    const B = party('แขกสมมติ ผ', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0 })
    const C = party('แขกสมมติ ฝ', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0 })
    const D = party('แขกสมมติ พ', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0 })
    const E = party('แขกสมมติ ฟ', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0 })
    const after = {
      [A.id]: { ...A, rsvp: 'yes', rsvp_source: 'staff', updated_at: '2026-12-11T09:01:00.000001Z' },
      [B.id]: { ...B, rsvp: 'yes', updated_at: '2026-12-11T09:01:00.000002Z' },
      // เครื่องอื่นเปลี่ยนกลับเป็นไม่มาแล้ว → ไม่แตะ
      [C.id]: { ...C, rsvp: 'no', updated_at: '2026-12-11T09:01:05Z' },
      // โต๊ะลงทะเบียนเช็คอินให้แล้ว → ไม่แตะ
      [D.id]: { ...D, rsvp: 'yes', checked_in_at: '2026-12-11T09:01:06Z', arrived_adults: 2, arrived_kids: 0, updated_at: '2026-12-11T09:01:06Z' },
      // E ไม่อยู่ในผล (เช่น ถูกลบ) → แจ้งชื่อ
    }
    const calls = []
    const call = async (fn, args) => {
      calls.push([fn, args])
      if (fn === 'seat_event_changes') return { ok: true, data: { server_now: '2026-12-11T09:01:10Z', event: null, groups: null, parties: Object.values(after), deleted_party_ids: [] } }
      if (fn === 'seat_save_party') {
        const cur = Object.values(after).find(x => x.id === args.p.id)
        if (cur.id === B.id) return { ok: false, error: { message: 'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดใหม่' }, answered: true }
        return { ok: true, data: { ...cur, rsvp_adults: args.p.rsvp_adults, rsvp_kids: args.p.rsvp_kids, updated_at: '2026-12-11T09:01:11Z', already_saved: false } }
      }
      throw new Error('ไม่ควรเรียก ' + fn)
    }
    const r = await BB.resetZeroCounts(call, 'e1', [A, B, C, D, E], '2026-12-11T09:00:58.000Z')
    t.eq(calls[0], ['seat_event_changes', { p_id: 'e1', p_since: '2026-12-11T09:00:58.000Z' }], 'อ่านแถวล่าสุดครั้งเดียว')
    const saves = calls.filter(c => c[0] === 'seat_save_party').map(c => c[1].p)
    t.eq(saves, [
      { id: A.id, updated_at: '2026-12-11T09:01:00.000001Z', rsvp_adults: null, rsvp_kids: null },
      { id: B.id, updated_at: '2026-12-11T09:01:00.000002Z', rsvp_adults: null, rsvp_kids: null },
    ], 'ส่งเฉพาะ id + updated_at หลัง bulk + จำนวน null (ไม่ส่ง rsvp → ไม่ทับแหล่งที่มา)')
    t.eq(r.fixed.map(p => [p.name, p.rsvp_adults, p.rsvp_kids]), [['แขกสมมติ ป', null, null]], 'ล้างสำเร็จ')
    t.eq(S.partyNeed(r.fixed[0], true), 4, 'หลังล้าง = นับตามที่เชิญ 3+1')
    t.eq(r.left.map(p => p.name), ['แขกสมมติ ผ', 'แขกสมมติ ฟ'], 'ชนเวอร์ชัน / ไม่พบ = แจ้งชื่อ (เครื่องอื่นแก้แล้ว/เช็คอินแล้ว ไม่นับ)')

    // อ่านแถวล่าสุดไม่ได้ = ไม่ส่งอะไรต่อ แจ้งชื่อทั้งหมด
    const calls2 = []
    const r2 = await BB.resetZeroCounts(async (fn, args) => { calls2.push(fn); return { ok: false, error: new Error('timeout'), answered: false } }, 'e1', [A, B], 'x')
    t.eq(calls2, ['seat_event_changes'])
    t.eq(r2.left.map(p => p.name), ['แขกสมมติ ป', 'แขกสมมติ ผ'])
    // ไม่รู้ผลตอนบันทึก = แจ้งชื่อ (ไม่บอกว่าสำเร็จ)
    const r3 = await BB.resetZeroCounts(async fn => fn === 'seat_event_changes'
      ? { ok: true, data: { server_now: 'n', parties: [after[A.id]], deleted_party_ids: [] } }
      : { ok: false, error: new Error('network'), answered: false }, 'e1', [A], 's')
    t.eq([r3.fixed.length, r3.left.map(p => p.name)], [0, ['แขกสมมติ ป']])

    // ฝั่งฐานข้อมูล (ไม่แก้ SQL): seat_save_party รับ {id, updated_at, rsvp_adults: null, rsvp_kids: null} ได้อยู่แล้ว
    const sql = t.readText('supabase-fix-12-seating.sql')
    t.ok(/if p \? 'rsvp_adults' then r\.rsvp_adults := public\.seat_json_int\(p -> 'rsvp_adults'/.test(sql), 'ส่ง null = ล้างเป็น null (ไม่มี coalesce)')
    t.ok(/if p \? 'rsvp' then\s+v_rsvp :=[\s\S]{0,200}r\.rsvp_source := 'staff';/.test(sql), 'แหล่งที่มาของคำตอบเปลี่ยนเฉพาะเมื่อส่ง rsvp')
    t.ok(/perform public\.seat_check_version\(r\.updated_at, p ->> 'updated_at'\);\r?\n\s+end if;\r?\n\s+r := public\.seat_read_party\(p, r, e, v_new\);/.test(sql), 'ตรวจเวอร์ชัน (ชน = แจ้งชื่อ ไม่เขียนทับ)')
    t.ok(/if p_value is null or jsonb_typeof\(p_value\) = 'null' then\s+return null;/.test(sql), 'seat_json_int(null) = null')
    for (const f of ['13-seating-tablemates', '14-seating-seatnumbers', '15-seating-venue-link', '16-seating-more-items', '17-seating-priority',
      '18-seating-mate-chairs', '19-seating-spare-chairs', '20-seating-merge-tables']) {
      const s = t.readText(`supabase-fix-${f}.sql`)
      t.ok(!/function public\.seat_(save|read)_party\(/.test(s), `fix-${f} ไม่ได้เปลี่ยน seat_save_party/seat_read_party`)
    }
  })

  t.test('R2-C11 เช็คอินแล้ว: บอกจำนวนที่มาจริง + แก้ตรงนี้ไม่เปลี่ยนที่นั่ง + บอกที่แก้ (แท็บจุดต้อนรับ)', () => {
    t.eq(PD.arrivedInfo(null), null)
    t.eq(PD.arrivedInfo(party('แขกสมมติ ช')), null, 'ยังไม่เช็คอิน')
    t.eq(PD.arrivedInfo(party('แขกสมมติ ซ', { checked_in_at: '2026-12-11T09:05:00Z', arrived_adults: 3, arrived_kids: 1 })),
      { at: '2026-12-11T09:05:00Z', adults: 3, kids: 1 })
    t.eq(PD.arrivedInfo(party('แขกสมมติ ฌ', { arrived_adults: 2, arrived_kids: null })), { at: null, adults: 2, kids: 0 }, 'มีตัวเลขมาจริง = เช็คอินแล้ว (ตรงกับ partyNeed)')
    // จำนวนที่นั่งใช้ตัวเลขมาจริงเสมอ (เหตุที่ต้องบอก)
    const checked = party('แขกสมมติ ญ', { rsvp: 'yes', rsvp_adults: 3, rsvp_kids: 1, checked_in_at: '2026-12-11T09:05:00Z', arrived_adults: 3, arrived_kids: 1 })
    t.eq(S.partyNeed({ ...checked, adults: 5, rsvp_adults: 5 }, true), 4, 'แก้ผู้ใหญ่ในหน้าแก้ไขแขก ไม่เปลี่ยนที่นั่ง')
    t.eq([...PD.COUNT_KEYS], ['adults', 'kids', 'rsvp_adults', 'rsvp_kids'])

    const pd = t.readText('components/seating/guests/PartyDialog.tsx')
    t.ok(/const arrived = arrivedInfo\(party && base && party\.id === base\.id \? party : base\)/.test(pd), 'ดูจากแถวล่าสุดใน store (เช็คอินระหว่างเปิดหน้าต่าง)')
    t.ok(/\{arrived && \(\r?\n\s+<div className="alert-info/.test(pd) && /เช็คอินแล้ว\{arrived\.at \?/.test(pd), 'กล่องเช็คอินแล้วบนสุด')
    t.ok(/แท็บ &quot;จุดต้อนรับ&quot; → แตะชื่อแขก → แก้จำนวน/.test(pd), 'บอกที่แก้จำนวนที่มา (ชื่อแท็บจริง)')
    t.eq((pd.match(/\{arrivedHint && <p className="field-hint/g) ?? []).length, 2, 'คำใบ้ใต้ช่องผู้ใหญ่/เด็ก + ช่องที่ตอบว่ามา')
    t.ok(/const countNote = baseNow && arrivedInfo\(out\.value\) && COUNT_KEYS\.some\(k => k in sent\)/.test(pd), 'บันทึกจำนวนของคนที่เช็คอินแล้ว = บอกในข้อความผล')
    const sh = t.readText('components/seating/event/EventShell.tsx')
    t.ok(/\{ key: 'onsite', label: 'จุดต้อนรับ'/.test(sh), 'ชื่อแท็บที่อ้างถึงมีจริง')
    t.ok(/แก้จำนวน/.test(t.readText('components/seating/onsite/CheckinDialog.tsx')), 'ปุ่มแก้จำนวนมีจริง')
  })

  t.test('หน้าแก้ไขแขก (เรนเดอร์จริง): เช็คอินแล้ว = กล่องบอกจำนวนที่มา ; มา 0/0 = เตือน + ปุ่ม ; ปกติ = ไม่มีทั้งสอง', async () => {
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
    const env = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'].map(k => [k, process.env[k]])
    process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://127.0.0.1:9'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'dummy'
    try {
      const { SeatEventContext } = await t.load('components/seating/store/EventStore.tsx')
      const store = {
        event: { id: 'e1', slug: 's1', name1: 'บ่าวสมมติ', name2: 'สาวสมมติ', event_date: '2026-12-11', kids_take_seat: true, archived: false, purged_at: null,
          layout: { room: { w: 30, d: 20 }, view_rot: 0, items: [] } },
        parties: [], partiesById: new Map(), groups: [], fills: new Map(), settings: null,
        applyParties() {}, sync: async () => {}, reload: async () => {},
      }
      const show = async p => text(await render(h(SeatEventContext.Provider, { value: store }, h(PD.default, { party: p, onClose() {}, notify() {}, locked: false }))))
      const checked = await show(party('แขกสมมติ ฏ', { rsvp: 'yes', rsvp_adults: 3, rsvp_kids: 1, checked_in_at: '2026-12-11T09:05:00Z', arrived_adults: 2, arrived_kids: 1 }))
      t.ok(checked.includes('เช็คอินแล้ว 16:05 · มา 3 คน (ผู้ใหญ่ 2 เด็ก 1)'), 'กล่องเช็คอินแล้ว (เวลาไทย)')
      t.ok(checked.includes('แท็บ "จุดต้อนรับ" → แตะชื่อแขก → แก้จำนวน'), 'บอกที่แก้จำนวนที่มา')
      t.eq((checked.match(/เช็คอินแล้ว — แก้ตรงนี้ไม่เปลี่ยนจำนวนที่นั่ง/g) ?? []).length, 2, 'คำใบ้ใต้ช่องจำนวน 2 ที่')
      const zero = await show(party('แขกสมมติ ฐ', { rsvp: 'yes', rsvp_adults: 0, rsvp_kids: 0 }))
      t.ok(zero.includes('ระบบจะนับเป็น 0 ที่นั่ง') && zero.includes('ใช้จำนวนตามที่เชิญ (4 คน)'), 'มา 0/0 = เตือน + ปุ่ม')
      t.ok(!zero.includes('เช็คอินแล้ว'), 'ยังไม่เช็คอิน = ไม่มีกล่องเช็คอิน')
      const normal = await show(party('แขกสมมติ ฑ', { rsvp: 'yes', rsvp_adults: 3, rsvp_kids: 1 }))
      t.ok(!normal.includes('ระบบจะนับเป็น 0 ที่นั่ง') && !normal.includes('เช็คอินแล้ว'), 'ปกติ = ไม่มีทั้งสอง')
      const declined = await show(party('แขกสมมติ ฒ', { rsvp: 'no', rsvp_adults: 0, rsvp_kids: 0 }))
      t.ok(!declined.includes('ระบบจะนับเป็น 0 ที่นั่ง'), 'ไม่มา 0/0 = ไม่ต้องเตือน (ไม่มาจริง)')
      const fresh = await show(null)
      t.ok(fresh.includes('เพิ่มแขก') && !fresh.includes('เช็คอินแล้ว'), 'เพิ่มแขกใหม่ยังเหมือนเดิม')
    } finally {
      for (const [k, val] of env) if (val === undefined) delete process.env[k]; else process.env[k] = val
    }
  })

  t.test('R2-C13 เพิ่มแขกใหม่: "บันทึกไว้แล้ว" แต่ไม่ตรงฟอร์ม = เปลี่ยนเป็นแก้ไขแถวนั้น (ไม่ปิด ไม่สร้างซ้ำ)', () => {
    const saved = party('แขกสมมติ ฎ', { adults: 2, kids: 0, table_id: 'tA' })
    t.eq(PD.savedMatchesForm(saved, formFrom(saved)), true, 'ตรงกัน = ปิดได้ตามเดิม')
    t.eq(PD.savedMatchesForm(saved, { ...formFrom(saved), table_id: 'tB' }), false, 'เปลี่ยนโต๊ะหลังกดครั้งแรก')
    t.eq(PD.savedMatchesForm(saved, { ...formFrom(saved), adults: '4', kids: '1' }), false, 'เปลี่ยนจำนวน')
    t.eq(PD.savedMatchesForm(saved, { ...formFrom(saved), rsvp: 'yes' }), false, 'เปลี่ยนสถานะตอบรับ')
    t.eq(PD.savedMatchesForm(saved, { ...formFrom(saved), name: '  แขกสมมติ ฎ  ' }), true, 'ช่องว่างหัวท้ายไม่นับ')
    t.eq(PD.savedMatchesForm(saved, { ...formFrom(saved), note: 'แพ้ถั่ว' }), false, 'ช่องอื่นก็นับ')

    const pd = t.readText('components/seating/guests/PartyDialog.tsx')
    t.ok(/const isNew = base === null/.test(pd), 'เพิ่ม/แก้ ตาม base')
    t.ok(/if \(!base\) \{\r?\n\s+sent = \{ \.\.\.values \}/.test(pd), 'มี base แล้ว = ทางแก้ไข (ไม่ส่ง client_id เดิมซ้ำ)')
    t.ok(/if \(!baseNow && out\.already && !savedMatchesForm\(out\.value, form\)\) \{\r?\n\s+setBase\(out\.value\)\r?\n\s+setMsg\(\{ tone: 'warn', text: `รายการนี้บันทึกไว้แล้วจากการกดครั้งก่อน[^`]*ยังไม่ถูกบันทึก[^`]*` \}\)\r?\n\s+return\r?\n/.test(pd),
      'ไม่ปิด : setBase + แจ้งให้กดบันทึกอีกครั้ง')
    t.ok(/const clientId = useRef\(newUuid\(\)\)/.test(pd), 'ไม่สร้าง client_id ใหม่ (กันสร้างแขกซ้ำ)')
  })

  t.test('R2-C29 แก้ข้อมูลงาน: ส่ง updated_at ตอนเปิด + เฉพาะช่องที่แก้ (ไม่เขียนทับเครื่องอื่นเงียบ)', () => {
    const v1 = {
      id: 'e1', slug: 's', name1: 'บ่าวสมมติ', name2: 'สาวสมมติ', name1_en: null, name2_en: null, event_date: '2026-12-11', start_time: '16:00',
      venue_id: null, venue_name: 'สถานที่สมมติ', venue_address: null, map_url: null, status: 'published', archived: false,
      layout: { room: { w: 20, d: 12 }, view_rot: 0, items: [] }, layout_rev: 1, layout_saved_at: '2026-12-01T00:00:00Z',
      lookup_enabled: true, rsvp_enabled: true, rsvp_open_enabled: false, rsvp_deadline: null, rsvp_allow_more: false,
      show_tablemates: true, en_enabled: false, welcome_text: null, welcome_text_en: null,
      schedule: [{ time: '16:00', label: 'พิธีสมมติ', label_en: null }], announcement: null, announcement_en: null, wifi_name: null, wifi_pass: null,
      guest_window_days: 30, spare_seats: 1, kids_take_seat: true, note: null, purged_at: null, public_state: 'ok',
      created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-11T01:00:00.000001Z', layout_linked: false, layout_venue_name: null,
    }
    const opened = { id: v1.id, updated_at: v1.updated_at, form: EI.formOf(v1) }
    t.eq(EI.changedPayload(opened, EI.formOf(v1)), { id: 'e1', updated_at: v1.updated_at }, 'ไม่ได้แก้ = ไม่มีช่องอื่น')

    // เครื่อง B บันทึก v2 (ปิดค้นชื่อ + รหัส Wi-Fi) ; store ของเครื่อง A ได้ v2 ระหว่างเปิดหน้าต่าง — ฟอร์มของ A ยังเป็นค่าตอนเปิด
    const formA = { ...EI.formOf(v1), announcement: 'ประกาศสมมติ' }
    const p = EI.changedPayload(opened, formA)
    t.eq(p, { id: 'e1', updated_at: v1.updated_at, announcement: 'ประกาศสมมติ' }, 'ส่งแค่ประกาศ + updated_at ตอนเปิด')
    t.ok(!('lookup_enabled' in p) && !('wifi_pass' in p) && !('spare_seats' in p) && !('schedule' in p), 'ช่องที่ไม่ได้แก้ไม่ถูกส่ง (ไม่ทับของเครื่อง B)')

    t.eq(EI.changedPayload(opened, { ...EI.formOf(v1), name1: '  บ่าวสมมติ ' }), { id: 'e1', updated_at: v1.updated_at }, 'ช่องว่างหัวท้าย = ไม่ได้แก้')
    const sch = EI.changedPayload(opened, { ...EI.formOf(v1), schedule: [...EI.formOf(v1).schedule, { key: 999, time: '18:00', label: 'งานเลี้ยงสมมติ', label_en: '' }] })
    t.eq(sch.schedule, [{ time: '16:00', label: 'พิธีสมมติ', label_en: null }, { time: '18:00', label: 'งานเลี้ยงสมมติ', label_en: null }], 'แก้กำหนดการ = ส่งทั้งรายการ')
    t.eq(Object.keys(sch).sort(), ['id', 'schedule', 'updated_at'])
    const sw = EI.changedPayload(opened, { ...EI.formOf(v1), lookup_enabled: false, spare_seats: '2' })
    t.eq([sw.lookup_enabled, sw.spare_seats], [false, 2], 'สวิตช์/ตัวเลข')

    const src = t.readText('components/seating/summary/EventInfoDialog.tsx')
    t.ok(/const \[opened\] = useState\(\(\) => \(\{ id: event\.id, updated_at: event\.updated_at, form: formOf\(event\) \}\)\)/.test(src), 'จำตอนเปิดหน้าต่าง')
    t.ok(/const payload = changedPayload\(opened, form\)/.test(src), 'บันทึกจากภาพตอนเปิด')
    t.ok(!/payloadOf\(event, form\)/.test(src), 'ไม่ใช้ updated_at ล่าสุดของ store แล้ว')
    t.ok(/matches: fresh => matches\(fresh, payload\)/.test(src), 'ไม่รู้ผล = เทียบเฉพาะช่องที่ส่ง (เหมือนเดิม)')
    t.ok(/out\.conflict \? 'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว — โหลดข้อมูลล่าสุดก่อนแก้'/.test(src), 'ชนเวอร์ชัน = ข้อความเดิม')
  })
}
