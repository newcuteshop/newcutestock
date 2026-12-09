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
}
