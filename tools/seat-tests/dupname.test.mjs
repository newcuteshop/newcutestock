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
}
