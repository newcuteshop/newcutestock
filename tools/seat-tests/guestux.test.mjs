// ===== แท็บแขก (บอสสั่ง 08/12/2569 "การจัดแขกลงโต๊ะต้องง่ายและสะดวก สถานะต่างๆ ชัดเจนไม่ งง และลายตา") =====
// ทดสอบส่วนที่เป็นฟังก์ชันล้วน (components/seating/guests/guestUx.ts): สีสถานะ · ตัวกรองแบบกลุ่ม + จำนวนคน · โต๊ะแนะนำ · โซน · ย้อนกลับ
export default async function guestux(t) {
  const U = await t.load('components/seating/guests/guestUx.ts')
  const S = await t.load('lib/seating.ts')
  const Th = await t.load('lib/seatingTheme.ts')

  let n = 0
  const party = (o = {}) => ({
    id: `p${String(++n).padStart(3, '0')}`, name: `แขก ${n}`, nickname: null, side: 'groom', group_id: null,
    adults: 1, kids: 0, rsvp: 'yes', rsvp_adults: null, rsvp_kids: null, arrived_adults: null, arrived_kids: null,
    needs_review: false, table_id: null, chairs: null, checked_in_at: null, vip: false, no_pork: false, vegetarian: false,
    note: null, ...o,
  })

  t.test('สีสถานะ: ทุกสถานะมีสีของตัวเอง (พื้นอ่อน + ตัวอักษรเข้ม) ไม่ซ้ำกัน', () => {
    t.eq(U.rsvpTone('yes'), 'yes', 'มา = เขียว')
    t.eq(U.rsvpTone('no'), 'no', 'ไม่มา = แดง')
    t.eq(U.rsvpTone('pending'), 'pending', 'ยังไม่ตอบ = อำพัน')
    t.eq(U.rsvpTone('maybe'), 'pending', 'ยังไม่แน่ใจ = อำพันเดียวกับยังไม่ตอบ')
    t.eq(U.sideTone('groom'), 'groom', 'เจ้าบ่าว')
    t.eq(U.sideTone('bride'), 'bride', 'เจ้าสาว')
    t.eq(U.sideTone('both'), 'both', 'ทั้งสองฝ่าย = กลาง')
    t.eq([U.prioTone('A'), U.prioTone('B'), U.prioTone('C'), U.prioTone(null)], ['prioA', 'prioB', 'prioC', 'prioC'], 'ความสำคัญ A/B/C')
    const fam = k => (U.TONE[k].chip.match(/bg-([a-z]+)-/) ?? [])[1]
    t.eq(fam('yes'), 'green', 'มา เขียว')
    t.eq(fam('no'), 'red', 'ไม่มา แดง')
    t.eq(fam('pending'), 'amber', 'ยังไม่ตอบ อำพัน')
    t.eq(fam('groom'), 'blue', 'เจ้าบ่าว น้ำเงิน')
    t.eq(fam('bride'), 'pink', 'เจ้าสาว ชมพู')
    t.eq(fam('checked'), 'teal', 'เช็คอินแล้ว ฟ้าอมเขียว')
    t.eq(fam('review'), 'violet', 'รอตรวจ ม่วง')
    t.eq(fam('dup'), 'orange', 'ชื่อซ้ำ ส้ม')
    t.eq(fam('unseated'), 'orange', 'ยังไม่มีโต๊ะ ส้ม')
    const keys = ['yes', 'no', 'pending', 'groom', 'bride', 'checked', 'review', 'unseated']
    t.eq(new Set(keys.map(k => U.TONE[k].chip)).size, keys.length, 'สถานะหลักไม่ใช้คลาสสีซ้ำกัน')
    for (const k of Object.keys(U.TONE)) {
      const tn = U.TONE[k]
      t.ok(/\bbg-/.test(tn.chip) && /\btext-/.test(tn.chip) && /\bborder-/.test(tn.chip), `${k}: ป้ายมีพื้น/ตัวอักษร/ขอบ`)
      t.ok(/\bring-1\b/.test(tn.on) && /\bborder-/.test(tn.on), `${k}: ตอนเลือกมีขอบเข้ม 2 ชั้น (เห็นชัดว่าเลือกอยู่)`)
      t.ok(/^bg-/.test(tn.dot) && /^text-/.test(tn.text), `${k}: จุดสี/ตัวอักษร`)
      // พื้นอ่อน (50/100) + ตัวอักษรเข้ม (700+) — ยกเว้นป้ายความสำคัญ A ที่เป็นพื้นทึบตัวอักษรขาว
      if (k !== 'prioA' && k !== 'prioC') t.ok(/bg-[a-z]+-(50|100)\b/.test(tn.chip) && /text-[a-z]+-(7|8|9)00\b/.test(tn.chip), `${k}: พื้นอ่อน ตัวอักษรเข้ม (ไม่ลายตา)`)
    }
    t.ok(/bg-brand-700 text-white/.test(U.TONE.prioA.chip), 'ความสำคัญ A = ทึบเข้ม (เด่นสุด)')
  })

  t.test('ความสำคัญจากหมายเหตุ + หมายเหตุที่เหลือ', () => {
    t.eq(U.notePriority('ความสำคัญ A · โต๊ะในไฟล์ A21'), 'A', 'แบบจากไฟล์')
    t.eq(U.notePriority('ความสำคัญ b'), 'B', 'ตัวเล็ก → ตัวใหญ่')
    t.eq(U.notePriority('ความสำคัญ: C'), 'C', 'มีโคลอน')
    t.eq(U.notePriority('ความสำคัญ AB'), null, 'ไม่ใช่อักษรเดี่ยว')
    t.eq(U.notePriority(null), null, 'ไม่มีหมายเหตุ')
    t.eq(U.noteWithoutPriority('ความสำคัญ A · โต๊ะในไฟล์ A21'), 'โต๊ะในไฟล์ A21', 'ตัดหัว')
    t.eq(U.noteWithoutPriority('เชิญแล้ว · ความสำคัญ B · โทรก่อน'), 'เชิญแล้ว · โทรก่อน', 'ตัดกลาง')
    t.eq(U.noteWithoutPriority('ความสำคัญ B'), '', 'เหลือแต่ความสำคัญ = ว่าง')
    t.eq(U.noteWithoutPriority(' แพ้กุ้ง '), 'แพ้กุ้ง', 'ไม่มีความสำคัญ = เดิม (ตัดช่องว่าง)')
  })

  t.test('นับเป็นคน: มาจริง > ตอบรับ > เชิญ ; ตัวเลขสรุปตรงกับของเดิม', () => {
    t.eq(U.peopleOf(party({ adults: 2, kids: 1 })), 3, 'เชิญ 2+1')
    t.eq(U.peopleOf(party({ adults: 2, rsvp: 'yes', rsvp_adults: 4, rsvp_kids: 1 })), 5, 'ตอบรับ 4+1')
    t.eq(U.peopleOf(party({ adults: 2, rsvp: 'pending', rsvp_adults: 4 })), 2, 'ยังไม่ตอบ = จำนวนเชิญ')
    t.eq(U.peopleOf(party({ adults: 2, arrived_adults: 3, arrived_kids: null })), 3, 'มาจริง')
    t.eq(U.countText(12, 15), '12 รายชื่อ · 15 คน', 'ข้อความจำนวน')
    const rows = [
      party({ adults: 2, rsvp: 'yes', table_id: 'T1', no_pork: true }),
      party({ adults: 1, kids: 1, rsvp: 'pending' }),
      party({ adults: 3, rsvp: 'no', no_pork: true }),
      party({ adults: 1, rsvp: 'maybe', vegetarian: true }),
      party({ adults: 2, rsvp: 'yes', needs_review: true }),
    ]
    const c = U.rsvpCounts(rows)
    t.eq([c.total, c.yes, c.no, c.pending, c.maybe, c.people, c.noPork, c.veg, c.review, c.assigned, c.rows], [8, 2, 3, 2, 1, 5, 2, 1, 1, 2, 4], 'rsvpCounts')
  })

  t.test('ตัวกรองแบบกลุ่ม: AND ข้ามกลุ่ม · รอตรวจแยก · อาหารไม่นับไม่มา', () => {
    const dupA = party({ name: 'ซ้ำ' })
    const dupB = party({ name: 'ซ้ำ', side: 'bride' })
    const rows = [
      party({ adults: 2, side: 'groom', rsvp: 'yes' }), // ยังไม่มีโต๊ะ
      party({ adults: 3, side: 'bride', rsvp: 'yes', table_id: 'T1' }),
      party({ adults: 1, side: 'bride', rsvp: 'pending', group_id: 'g1' }),
      party({ adults: 4, side: 'bride', rsvp: 'no', no_pork: true }),
      party({ adults: 2, side: 'both', rsvp: 'yes', needs_review: true }),
      party({ adults: 1, side: 'groom', rsvp: 'maybe', no_pork: true, checked_in_at: '2026-12-11T11:00:00Z', arrived_adults: 1, arrived_kids: 1 }),
      dupA, dupB,
    ]
    const ctx = { dups: new Map([[dupA.id, 2], [dupB.id, 2]]), prio: new Map([[rows[0].id, 'A'], [rows[1].id, 'B']]) }
    const ALL = U.ALL_FACETS
    const view = f => rows.filter(p => U.matchFacets(p, f, ctx)).map(p => p.id)
    t.eq(view(ALL).length, 7, 'ทั้งหมด = ไม่รวมรอตรวจ')
    t.eq(view({ ...ALL, other: 'review' }), [rows[4].id], 'รอตรวจเฉพาะตัวกรองรอตรวจ')
    t.ok(rows.filter(p => U.matchFacets(p, ALL, ctx, true)).length === 8, 'ค้นหาชื่ออยู่ = รอตรวจโผล่ได้')
    t.eq(view(U.WORK_FACETS), [rows[0].id, rows[2].id, rows[5].id, dupA.id, dupB.id], 'ยังไม่มีโต๊ะ = ไม่รวมไม่มา/รอตรวจ/มีโต๊ะ')
    t.eq(view({ ...U.WORK_FACETS, rsvp: 'yes' }), [rows[0].id, dupA.id, dupB.id], 'ยังไม่มีโต๊ะ + มา')
    t.eq(view({ ...ALL, rsvp: 'pending' }), [rows[2].id, rows[5].id], 'ยังไม่ตอบ รวมยังไม่แน่ใจ')
    t.eq(view({ ...ALL, side: 'bride', table: 'seated' }), [rows[1].id], 'ฝ่าย + มีโต๊ะ')
    t.eq(view({ ...ALL, group: 'g1' }), [rows[2].id], 'กลุ่ม')
    t.eq(view({ ...ALL, group: 'none' }).length, 6, 'ไม่มีกลุ่ม')
    t.eq(view({ ...ALL, prio: 'A' }), [rows[0].id], 'ความสำคัญ A')
    t.eq(view({ ...ALL, other: 'dup' }), [dupA.id, dupB.id], 'ชื่อซ้ำ')
    t.eq(view({ ...ALL, other: 'no_pork' }), [rows[5].id], 'ไม่ทานหมู ไม่นับคนตอบไม่มา')
    t.eq(view({ ...ALL, other: 'checked' }), [rows[5].id], 'เช็คอินแล้ว')
    t.eq(view({ ...ALL, other: 'kids' }), [rows[5].id], 'มีเด็ก (นับจากมาจริง)')
    t.eq(U.activeFacetCount(ALL), 0, 'ไม่มีตัวกรอง')
    t.eq(U.activeFacetCount({ ...U.WORK_FACETS, rsvp: 'yes' }), 2, 'ตัวกรอง 2 กลุ่ม')
    t.ok(U.sameFacets(U.WORK_FACETS, { ...ALL, table: 'unseated' }), 'sameFacets')
  })

  t.test('จำนวนในชิป = จำนวนคน "ถ้าเลือกชิปนั้น" (กลุ่มอื่นคงไว้) และตรงกับการ์ดสรุป', () => {
    const rows = [
      party({ adults: 2, side: 'groom', rsvp: 'yes' }),
      party({ adults: 3, side: 'bride', rsvp: 'yes', table_id: 'T1' }),
      party({ adults: 1, kids: 1, side: 'bride', rsvp: 'pending' }),
      party({ adults: 4, side: 'bride', rsvp: 'no' }),
      party({ adults: 5, side: 'groom', rsvp: 'yes', needs_review: true }),
    ]
    const all = U.facetCounts(rows, U.ALL_FACETS)
    const c = U.rsvpCounts(rows)
    t.eq(U.facetPeople(all, 'rsvp', 'all'), c.total, 'ทั้งหมด = การ์ด "แขกทั้งหมด"')
    t.eq(U.facetPeople(all, 'rsvp', 'yes'), c.yes, 'มา = การ์ด')
    t.eq(U.facetPeople(all, 'rsvp', 'no'), c.no, 'ไม่มา = การ์ด')
    t.eq(U.facetPeople(all, 'rsvp', 'pending'), c.pending + c.maybe, 'ยังไม่ตอบ = การ์ด')
    t.eq(U.facetPeople(all, 'table', 'unseated'), 4, 'ยังไม่มีโต๊ะ 4 คน')
    t.eq(U.facetPeople(all, 'table', 'seated'), 3, 'มีโต๊ะแล้ว 3 คน')
    t.eq(U.facetPeople(all, 'other', 'review'), 5, 'รอตรวจ 5 คน')
    t.eq(all.other.get('review').rows, 1, 'รอตรวจ 1 รายชื่อ')
    // เลือก "ยังไม่มีโต๊ะ": ชิปตอบรับ/ฝ่ายนับเฉพาะคนที่ยังไม่มีโต๊ะ ; ชิปโต๊ะยังนับทุกค่า
    const work = U.facetCounts(rows, U.WORK_FACETS)
    t.eq(U.facetPeople(work, 'rsvp', 'all'), 4, 'ตอบรับ ทั้งหมด (ยังไม่มีโต๊ะ)')
    t.eq(U.facetPeople(work, 'rsvp', 'yes'), 2, 'มา (ยังไม่มีโต๊ะ)')
    t.eq(U.facetPeople(work, 'rsvp', 'no'), 0, 'ไม่มา ไม่ต้องจัดโต๊ะ')
    t.eq(U.facetPeople(work, 'side', 'bride'), 2, 'เจ้าสาว (ยังไม่มีโต๊ะ)')
    t.eq(U.facetPeople(work, 'table', 'all'), 11, 'ชิปกลุ่มโต๊ะเองไม่ถูกกรองด้วยตัวเอง')
    t.eq(U.facetPeople(work, 'table', 'seated'), 3, 'มีโต๊ะแล้ว')
    // ผลรวมของค่าในกลุ่มเดียวกัน = ค่า "ทั้งหมด" ของกลุ่มนั้น
    const sum = ['yes', 'no', 'pending'].reduce((s, v) => s + U.facetPeople(work, 'rsvp', v), 0)
    t.eq(sum, U.facetPeople(work, 'rsvp', 'all'), 'มา + ไม่มา + ยังไม่ตอบ = ทั้งหมด')
    const list = rows.filter(p => U.matchFacets(p, U.WORK_FACETS)).reduce((s, p) => s + U.peopleOf(p), 0)
    t.eq(list, U.facetPeople(work, 'rsvp', 'all'), 'จำนวนในรายการ = ตัวเลขในชิปที่เลือกอยู่')
  })

  t.test('โต๊ะแนะนำ: ตามไฟล์ > กลุ่มเดียวกัน > ฝ่ายเดียวกัน > เติมพอดี > โต๊ะว่าง', () => {
    const tables = [
      { id: 'A1', code: 'A1', seats: 10, fill: 8, order: 0 }, // เจ้าบ่าว เหลือ 2
      { id: 'A2', code: 'A2', seats: 10, fill: 3, order: 1 }, // กลุ่ม g1
      { id: 'A3', code: 'A3', seats: 10, fill: 4, order: 2 }, // เจ้าสาวล้วน
      { id: 'A4', code: 'A4', seats: 10, fill: 0, order: 3 },
      { id: 'A5', code: 'A5', seats: 10, fill: 0, order: 4 },
      { id: 'A6', code: 'A6', seats: 10, fill: 0, order: 5 },
      { id: 'A21', code: 'A21', seats: 10, fill: 10, order: 6 }, // ตามไฟล์ แต่เต็ม
      { id: 'H', code: 'H', seats: 2, fill: 0, order: 7, role: 'head' },
      { id: 'A7', code: 'A7', seats: 10, fill: 1, order: 8 }, // ฝ่ายเดียวกัน แต่เหลือเยอะ
    ]
    const occ = new Map([
      ['A1', { people: 8, groups: new Map(), sides: { groom: 8, bride: 0, both: 0 }, prio: new Map([['A', 8]]) }],
      ['A2', { people: 3, groups: new Map([['g1', 3]]), sides: { groom: 0, bride: 3, both: 0 }, prio: new Map() }],
      ['A3', { people: 4, groups: new Map(), sides: { groom: 0, bride: 4, both: 0 }, prio: new Map() }],
      ['A21', { people: 10, groups: new Map(), sides: { groom: 10, bride: 0, both: 0 }, prio: new Map() }],
      ['A7', { people: 1, groups: new Map(), sides: { groom: 1, bride: 0, both: 0 }, prio: new Map() }],
    ])
    const base = { tables, occ, need: 2, side: 'groom', groupIds: ['g1'], prio: 'A', fileCodes: ['a21'] }
    const s = U.suggestTables(base)
    t.eq(s.map(x => x.id), ['A21', 'A2', 'A1', 'A7', 'A4', 'A5'], 'ลำดับแนะนำ')
    t.eq(s[0].reasons, ['ตามไฟล์', 'ฝ่ายเจ้าบ่าว'], 'ตามไฟล์ (ไม่สนตัวพิมพ์)')
    t.ok(!s[0].fits, 'ตามไฟล์แต่เต็ม = แนะนำพร้อมบอกว่าไม่พอ')
    t.eq(s[1].reasons[0], 'กลุ่มเดียวกัน 3 คน', 'กลุ่มเดียวกัน (แม้เป็นโต๊ะอีกฝ่าย)')
    t.eq(s[2].reasons, ['ฝ่ายเจ้าบ่าว', 'ความสำคัญ A', 'เต็มพอดี'], 'ฝ่ายเดียวกัน + ความสำคัญเดียวกัน + เติมโต๊ะให้เต็ม')
    t.ok(!s.some(x => x.id === 'A3'), 'โต๊ะของอีกฝ่ายล้วน ไม่แนะนำ')
    t.ok(!s.some(x => x.id === 'H'), 'โต๊ะบ่าวสาวไม่แนะนำ')
    t.ok(!s.some(x => x.id === 'A6'), 'โต๊ะว่างแนะนำแค่ 2 ตัว')
    const big = U.suggestTables({ ...base, need: 3, fileCodes: [] })
    t.ok(!big.some(x => x.id === 'A1'), 'นั่งไม่พอ = ไม่แนะนำ')
    const ex = U.suggestTables({ ...base, exclude: new Set(['A2']) })
    t.ok(!ex.some(x => x.id === 'A2'), 'ไม่แนะนำโต๊ะปัจจุบัน')
    const noSide = U.suggestTables({ ...base, side: null, groupIds: [], prio: null, fileCodes: [] })
    t.eq(noSide[0].id, 'A1', 'ไม่รู้ฝ่าย = เติมโต๊ะที่ใกล้เต็มก่อน')
    t.eq(U.suggestTables({ ...base, limit: 2 }).length, 2, 'จำกัดจำนวน')
  })

  t.test('คนที่นั่งแต่ละโต๊ะ (ไม่นับคนที่กำลังย้าย / ไม่ต้องใช้ที่นั่ง)', () => {
    const rows = [
      party({ id: 'a', table_id: 'T1', group_id: 'g', side: 'bride' }),
      party({ id: 'b', table_id: 'T1', side: 'groom' }),
      party({ id: 'c', table_id: 'T2' }),
      party({ id: 'd', table_id: 'T1' }),
    ]
    const need = id => (id === 'b' ? 3 : id === 'd' ? 0 : 1)
    const occ = U.tableOccupancy(rows, need, new Set(['c']), new Map([['a', 'B']]))
    t.eq(occ.get('T1').people, 4, 'T1 = 1 + 3 (d ไม่ใช้ที่นั่ง)')
    t.eq(occ.get('T1').sides, { groom: 3, bride: 1, both: 0 }, 'ฝ่าย')
    t.eq(occ.get('T1').groups.get('g'), 1, 'กลุ่ม')
    t.eq(occ.get('T1').prio.get('B'), 1, 'ความสำคัญ')
    t.ok(!occ.has('T2'), 'คนที่กำลังย้ายไม่นับ')
  })

  t.test('โซนโต๊ะ: เรียงบ่าวสาว → A–F → อื่นๆ + หัวข้อ + สีตรงกับผัง', () => {
    const g = U.zoneGroups([{ id: 1, zone: 'C' }, { id: 2, zone: 'A' }, { id: 3, zone: 'none' }, { id: 4, zone: 'head' }, { id: 5, zone: 'A' }, { id: 6, zone: 'Q' }])
    t.eq(g.map(x => x.zone), ['head', 'A', 'C', 'none'], 'ลำดับโซน')
    t.eq(g[1].tables.map(x => x.id), [2, 5], 'คงลำดับในโซน')
    t.eq(g[3].tables.map(x => x.id), [3, 6], 'โซนแปลก = อื่นๆ')
    t.eq(U.zoneTitle('A'), 'โซน A', 'หัวข้อโซน')
    t.eq(U.zoneTitle('A', ['A']), 'โซน A', 'ชื่อเดียวกับอักษร')
    t.eq(U.zoneTitle('C', ['C', 'VIP']), 'โซน C, VIP', 'หลายชื่อ')
    t.eq(U.zoneTitle('head'), 'โต๊ะบ่าวสาว', 'บ่าวสาว')
    t.eq(U.zoneTitle('none'), 'โต๊ะอื่นๆ', 'อื่นๆ')
    const [chair, rim] = Th.SCREEN_THEME.chair.B
    const z = U.zoneChipColors(chair, rim)
    t.eq(z.text, rim, 'ตัวอักษร = สีขอบเก้าอี้ของโซนในผัง')
    t.eq(z.swatch, chair, 'จุดสี = สีเก้าอี้ของโซนในผัง')
    t.ok(/^#[0-9A-F]{6}$/.test(z.bg) && z.bg !== chair, 'พื้นอ่อนจากสีเก้าอี้')
    t.eq(U.zoneChipColors('#000000', '#000000').bg, '#DBDBDB', 'ผสมขาว 86%')
  })

  t.test('ค้นโต๊ะด้วยรหัส/ชื่อ', () => {
    const tabs = [
      { code: 'A1', title: '', order: 0 }, { code: 'A10', title: '', order: 1 }, { code: 'A2', title: '', order: 2 },
      { code: 'B1', title: 'โต๊ะญาติ', order: 3 }, { code: 'VIP1', title: '', order: 4 },
    ]
    t.eq(U.filterTables(tabs, 'a1').map(x => x.code), ['A1', 'A10'], 'ตรงก่อน แล้วขึ้นต้นด้วย')
    t.eq(U.filterTables(tabs, ' b 1 ').map(x => x.code), ['B1'], 'ไม่สนช่องว่าง/ตัวพิมพ์')
    t.eq(U.filterTables(tabs, 'ญาติ').map(x => x.code), ['B1'], 'ค้นชื่อโต๊ะ')
    t.eq(U.filterTables(tabs, 'p1').map(x => x.code), ['VIP1'], 'มีอยู่ในรหัส')
    t.eq(U.filterTables(tabs, '').length, 5, 'ไม่พิมพ์ = ทุกโต๊ะ')
  })

  t.test('ความเต็มของโต๊ะ = กติกาเดียวกับผัง (fillState) + แถบ', () => {
    for (const seats of [0, 1, 2, 4, 8, 10, 12, 18]) {
      for (let fill = 0; fill <= seats + 3; fill++) t.eq(U.fillKey(fill, seats), S.fillState(fill, seats), `fillKey ${fill}/${seats}`)
    }
    t.eq(U.fillPct(5, 10), 50, '50%')
    t.eq(U.fillPct(12, 10), 100, 'เกิน = เต็มแถบ')
    t.eq(U.fillPct(0, 0), 0, 'ไม่มีที่นั่ง')
    t.eq(Object.keys(Th.STATE_STYLE), ['free', 'near', 'full', 'over'], 'สีสถานะชุดเดียวกับผัง')
  })

  t.test('ทั้งกลุ่ม + ย้อนกลับ', () => {
    const rows = [
      party({ id: 'a', group_id: 'g' }),
      party({ id: 'b', group_id: 'g' }),
      party({ id: 'c', group_id: 'g', table_id: 'T9' }),
      party({ id: 'd', group_id: 'g', rsvp: 'no' }),
      party({ id: 'e', group_id: 'g', needs_review: true }),
      party({ id: 'f', group_id: 'h' }),
    ]
    t.eq(U.groupMoveIds(rows[0], rows), ['a', 'b'], 'รายชื่อนี้ + คนในกลุ่มที่ยังไม่มีโต๊ะ')
    t.eq(U.groupMoveIds(rows[5], rows), ['f'], 'กลุ่มคนเดียว')
    t.eq(U.groupMoveIds({ id: 'x', group_id: null }, rows), ['x'], 'ไม่มีกลุ่ม')
    t.eq(U.undoMoves([
      { party_id: 'a', table_id: null, chairs: null },
      { party_id: 'b', table_id: 'T1', chairs: ['c1', 'c2'] },
      { party_id: 'c', table_id: 'T2', chairs: [] },
    ]), [
      { party_id: 'a', table_id: null },
      { party_id: 'b', table_id: 'T1', chairs: ['c1', 'c2'] },
      { party_id: 'c', table_id: 'T2', chairs: null },
    ], 'คืนโต๊ะ/ที่นั่งเดิม')
    t.eq(U.commonValue(['bride', 'bride']), 'bride', 'ค่าเดียวกัน')
    t.eq(U.commonValue(['bride', 'groom']), null, 'ปนกัน')
    t.eq(U.commonValue([]), null, 'ว่าง')
  })

  t.test('ไฟล์ทดสอบได้ไม่มี import ตอนรัน', () => {
    const src = t.readText('components/seating/guests/guestUx.ts')
    t.ok(!/^import (?!type )/m.test(src), 'guestUx.ts มีแต่ import type')
  })
}
