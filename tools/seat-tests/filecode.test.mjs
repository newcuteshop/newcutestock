// ===== "โต๊ะในไฟล์ A21" ในหมายเหตุของแขก → ปุ่ม "เลือกแขกที่ไฟล์ระบุโต๊ะ A21" ในหน้าต่างโต๊ะ (จัดที่นั่ง) =====
export default async function filecode(t) {
  const F = await t.load('lib/seatingFileCode.ts')

  t.test('อ่านรหัสโต๊ะจากหมายเหตุ', () => {
    t.eq(F.fileTableCodes('ความสำคัญ A · โต๊ะในไฟล์ A21'), ['A21'], 'รูปแบบจากไฟล์ PDF')
    t.eq(F.fileTableCodes('เชิญแล้ว รอตอบ · โต๊ะในไฟล์ l19'), ['l19'], 'เลขที่นั่งฝ่ายเจ้าสาว (l19)')
    t.eq(F.fileTableCodes('โต๊ะในไฟล์ C34 · เชิญทาง LINE'), ['C34'], 'มีข้อความต่อท้าย')
    t.eq(F.fileTableCodes('โต๊ะในไฟล์: A8, โทร 081'), ['A8'], 'มีโคลอน/จุลภาค')
    t.eq(F.fileTableCodes('โต๊ะในไฟล์ A4. '), ['A4'], 'จุดท้ายประโยคไม่นับเป็นรหัส')
    t.eq(F.fileTableCodes('โต๊ะในไฟล์ A1 · โต๊ะในไฟล์ a1 · โต๊ะในไฟล์ B2'), ['A1', 'B2'], 'หลายรหัส ไม่ซ้ำ')
    t.eq(F.fileTableCodes('ความสำคัญ A'), [], 'ไม่มีโต๊ะในไฟล์')
    t.eq(F.fileTableCodes('โต๊ะในไฟล์ '), [], 'ไม่มีรหัสต่อท้าย')
    t.eq(F.fileTableCodes(null), [], 'ไม่มีหมายเหตุ')
    t.eq(F.fileTableCodes('เลขโต๊ะในไฟล์ → อยู่ในหมายเหตุ'), ['→'], 'ข้อความอธิบายทั่วไป (ไม่ใช่รหัสโต๊ะจริง — ไม่ตรงกับโต๊ะใด)')
  })

  t.test('เทียบรหัสโต๊ะ: ไม่สนตัวพิมพ์ใหญ่เล็ก ทั้งคำเท่านั้น', () => {
    t.ok(F.noteNamesTable('ความสำคัญ A · โต๊ะในไฟล์ A21', 'A21'), 'ตรงทุกตัว')
    t.ok(F.noteNamesTable('ความสำคัญ A · โต๊ะในไฟล์ A21', 'a21'), 'ตัวพิมพ์เล็ก')
    t.ok(F.noteNamesTable('โต๊ะในไฟล์ l19', 'L19'), 'l19 = L19')
    t.ok(F.noteNamesTable('โต๊ะในไฟล์ A21', ' A21 '), 'ช่องว่างรอบรหัสโต๊ะ')
    t.ok(!F.noteNamesTable('โต๊ะในไฟล์ A21', 'A2'), 'A2 ไม่ตรง A21')
    t.ok(!F.noteNamesTable('โต๊ะในไฟล์ A2', 'A21'), 'A21 ไม่ตรง A2')
    t.ok(!F.noteNamesTable('ความสำคัญ A21', 'A21'), 'ต้องมีคำว่า "โต๊ะในไฟล์"')
    t.ok(!F.noteNamesTable('โต๊ะในไฟล์ A21', ''), 'รหัสโต๊ะว่าง = ไม่ตรง')
    t.ok(!F.noteNamesTable('โต๊ะในไฟล์ ', '?'), 'รหัส ? ไม่ตรงอะไร')
  })

  t.test('แขกที่เสนอ: ยังไม่มีโต๊ะ ไม่รอตรวจ ไม่ตอบไม่มา', () => {
    const rows = [
      { id: 'a', note: 'ความสำคัญ A · โต๊ะในไฟล์ A21', table_id: null, needs_review: false, rsvp: 'yes' },
      { id: 'b', note: 'โต๊ะในไฟล์ a21', table_id: null, needs_review: false, rsvp: 'pending' },
      { id: 'c', note: 'โต๊ะในไฟล์ A21', table_id: 't1', needs_review: false, rsvp: 'yes' },
      { id: 'd', note: 'โต๊ะในไฟล์ A21', table_id: null, needs_review: true, rsvp: 'yes' },
      { id: 'e', note: 'โต๊ะในไฟล์ A21', table_id: null, needs_review: false, rsvp: 'no' },
      { id: 'f', note: 'โต๊ะในไฟล์ A210', table_id: null, needs_review: false, rsvp: 'yes' },
      { id: 'g', note: null, table_id: null, needs_review: false, rsvp: 'yes' },
    ]
    t.eq(F.fileTableSuggestions(rows, 'A21').map(r => r.id), ['a', 'b'], 'เฉพาะ a, b')
    t.eq(F.fileTableSuggestions(rows, '').length, 0, 'รหัสว่าง = ไม่เสนอ')
  })

  t.test('ไฟล์ helper ไม่มี import (โหลดตรงใน Node ได้)', () => {
    const src = t.readText('lib/seatingFileCode.ts')
    t.ok(!/^\s*import\s/m.test(src), 'ไม่มี import')
  })
}
