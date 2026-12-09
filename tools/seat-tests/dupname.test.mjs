// ===== ป้าย "ชื่อซ้ำ" ในรายชื่อแขก: ซ้ำทุกตัวอักษรเท่านั้น (ช่องว่างหัวท้าย/ช่องว่างซ้อนไม่นับ) =====
export default async function dupname(t) {
  const Q = await t.load('lib/seatingSearch.ts')

  t.test('ชื่อซ้ำ: ตรงทุกตัวอักษร = ซ้ำ, ต่างกันตัวเดียว = ไม่ซ้ำ', () => {
    const rows = [
      { id: 'a', name: 'แฟน' }, { id: 'b', name: ' แฟน ' }, { id: 'c', name: 'แฟน' },
      { id: 'd', name: 'พี่อ้อม' }, { id: 'e', name: 'อ้อม' },          // คำนำหน้าต่าง = ไม่ซ้ำ
      { id: 'f', name: 'มิ้ก' }, { id: 'g', name: 'มิ๊ก' },              // วรรณยุกต์ต่าง = ไม่ซ้ำ
      { id: 'h', name: 'น้าชาติ  บาร์เบอร์' }, { id: 'i', name: 'น้าชาติ บาร์เบอร์' },
      { id: 'j', name: 'Mint' }, { id: 'k', name: 'mint' },             // ตัวพิมพ์ใหญ่เล็กต่าง = ไม่ซ้ำ
      { id: 'l', name: '' }, { id: 'm', name: '' },
    ]
    const m = Q.dupNameCounts(rows)
    t.eq([...m.entries()].sort(), [['a', 3], ['b', 3], ['c', 3], ['h', 2], ['i', 2]], 'เฉพาะชื่อที่ตรงกันทุกตัวอักษร')
    t.eq(Q.exactNameKey('  ลูก   1 '), 'ลูก 1', 'ช่องว่างซ้อนนับเป็นช่องเดียว')
    t.eq(Q.dupNameCounts([]).size, 0, 'ไม่มีแขก = ไม่มีชื่อซ้ำ')
  })

  t.test('dupNameGroups: ทุกรายการที่ชื่อเดียวกัน (รวมตัวเอง ตามลำดับเดิม) — ชื่อไม่ซ้ำ/ชื่อว่าง ไม่อยู่ใน Map', () => {
    const rows = [
      { id: 'a', name: 'แชมป์' }, { id: 'b', name: 'ทวี' }, { id: 'c', name: ' แชมป์ ' }, { id: 'd', name: 'แชมป์' },
      { id: 'e', name: '' }, { id: 'f', name: '' }, { id: 'g', name: 'แชมป' },
    ]
    const g = Q.dupNameGroups(rows)
    t.eq([...g.keys()].sort(), ['a', 'c', 'd'], 'เฉพาะชื่อที่ซ้ำ')
    t.eq(g.get('c').map(r => r.id), ['a', 'c', 'd'], 'ทั้งกลุ่ม ตามลำดับเดิม')
    t.ok(g.get('a') === g.get('d'), 'กลุ่มเดียวกันใช้รายการเดียวกัน')
    const counts = Q.dupNameCounts(rows)
    for (const [id, list] of g) t.eq(list.length, counts.get(id), 'จำนวนตรงกับป้าย ' + id)
  })
  t.test('byFileOrder: ฝ่ายเจ้าบ่าว → เจ้าสาว → ทั้งสองฝ่าย ; ในฝ่าย = ลำดับแถวในไฟล์ (เวลาที่เพิ่ม) ไม่สลับตามชื่อ', () => {
    const T = ms => new Date(Date.UTC(2026, 11, 7, 1, 15, 0, ms)).toISOString().replace('Z', '+00:00')
    // นำเข้าแบบไฟล์: แถวที่ 1 บ่าว/สาว, แถวที่ 2 บ่าว/สาว ... (เว้น 1 ms ต่อแถว) + แขกที่ทีมงานเพิ่มทีหลัง
    const rows = [
      { id: 'g1', name: 'พ่อแม็ก', side: 'groom', created_at: T(0) },
      { id: 'b1', name: 'พ่อบิว', side: 'bride', created_at: T(1) },
      { id: 'g2', name: 'แม่ม็ก', side: 'groom', created_at: T(2) },
      { id: 'b2', name: 'แม่บิว', side: 'bride', created_at: T(3) },
      { id: 'g3', name: 'กข', side: 'groom', created_at: T(4) },
      { id: 'x1', name: 'ก่อนใคร', side: 'both', created_at: T(5) },
      { id: 'b3', name: 'ฮ', side: 'bride', created_at: '2026-12-08T10:00:00.5+00:00' },
      { id: 'g4', name: 'ข้อ', side: 'groom', created_at: '2026-12-08T10:00:00+00:00' },
    ]
    const shuffled = [rows[6], rows[2], rows[5], rows[0], rows[7], rows[3], rows[4], rows[1]]
    t.eq(shuffled.slice().sort(Q.byFileOrder).map(r => r.id), ['g1', 'g2', 'g3', 'g4', 'b1', 'b2', 'b3', 'x1'], 'ตามไฟล์ ไม่ใช่ตามชื่อ')
    const same = [{ id: 'b', side: 'groom', created_at: T(9) }, { id: 'a', side: 'groom', created_at: T(9) }]
    t.eq(same.sort(Q.byFileOrder).map(r => r.id), ['a', 'b'], 'เวลาเท่ากัน = id (ผลเดิมทุกครั้ง)')
    // เวลาไม่มีเศษวินาที / เศษไม่เท่ากัน (ฐานข้อมูลตัดเลข 0 ท้าย) ยังเรียงถูก
    const fr = [{ id: 'c', side: 'bride', created_at: '2026-12-07T01:15:00.12+00:00' }, { id: 'b', side: 'bride', created_at: '2026-12-07T01:15:00.1+00:00' }, { id: 'a', side: 'bride', created_at: '2026-12-07T01:15:00+00:00' }, { id: 'd', side: 'bride', created_at: '2026-12-07T01:15:00.123456+00:00' }]
    t.eq(fr.sort(Q.byFileOrder).map(r => r.id), ['a', 'b', 'c', 'd'], 'เศษวินาทีหลายแบบ')
  })

  t.test('filePositions: ลำดับที่ในรายชื่อทั้งหมด + ในฝ่าย + ต่อจากใคร/ถัดไปในฝ่ายเดียวกัน (ไม่ข้ามฝ่าย)', () => {
    const T = ms => new Date(Date.UTC(2026, 11, 7, 1, 15, 0, ms)).toISOString()
    const rows = [
      { id: 'b2', name: 'แฟน', side: 'bride', created_at: T(4) },
      { id: 'g1', name: 'พี่เอ', side: 'groom', created_at: T(0) },
      { id: 'g2', name: 'แฟน', side: 'groom', created_at: T(1) },
      { id: 'b1', name: 'พี่บี', side: 'bride', created_at: T(3) },
      { id: 'x1', name: 'ครู', side: 'both', created_at: T(2) },
    ]
    const before = rows.map(r => r.id).join()
    const pos = Q.filePositions(rows)
    t.eq(rows.map(r => r.id).join(), before, 'ไม่แก้ลำดับของผู้เรียก')
    t.eq(pos.size, 5, 'ครบทุกคน')
    const g2 = pos.get('g2')
    t.eq([g2.n, g2.total, g2.sideN, g2.sideTotal], [2, 5, 2, 2], 'แฟนฝ่ายบ่าว = ลำดับที่ 2/5 · ฝ่ายบ่าวคนที่ 2/2')
    t.eq(g2.prev, { id: 'g1', name: 'พี่เอ' }, 'ต่อจาก พี่เอ (รู้ว่าแฟนของใคร)')
    t.eq(g2.next, null, 'คนถัดไปเป็นฝ่ายอื่น = ไม่โชว์ (ไม่ข้ามฝ่าย)')
    const b2 = pos.get('b2')
    t.eq([b2.n, b2.sideN, b2.sideTotal], [4, 2, 2], 'แฟนฝ่ายสาว = ลำดับที่ 4 · ฝ่ายสาวคนที่ 2')
    t.eq(b2.prev && b2.prev.name, 'พี่บี', 'ต่อจาก พี่บี')
    const b1 = pos.get('b1')
    t.eq([b1.n, b1.sideN, b1.prev], [3, 1, null], 'คนแรกของฝ่าย = ไม่มีคนก่อนหน้า')
    t.eq(b1.next && b1.next.id, 'b2', 'ถัดไป = แฟน')
    const x1 = pos.get('x1')
    t.eq([x1.n, x1.sideN, x1.sideTotal, x1.prev, x1.next], [5, 1, 1, null, null], 'ทั้งสองฝ่ายอยู่ท้ายสุด')
    t.eq(Q.filePositions([]).size, 0, 'ไม่มีแขก = ว่าง')
  })
}
