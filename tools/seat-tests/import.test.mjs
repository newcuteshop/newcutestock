// ===== ทดสอบการอ่านรายชื่อแขกที่วางมา (components/seating/guests/importParse.ts) =====
export default async function importTests(t) {
  const P = await t.load('components/seating/guests/importParse.ts')
  const line = txt => P.parseLineText(txt).map(r => r.data)

  t.test('LINE: +N / xN / N คน / (N) / เลขท้าย', () => {
    t.eq(line('ป้าแดง +3'), [{ row: 1, name: 'ป้าแดง', adults: 4 }], 'ป้าแดง +3 → ผู้ใหญ่ 4')
    t.eq(line('ลุงชัย x2')[0], { row: 1, name: 'ลุงชัย', adults: 2 }, 'xN')
    t.eq(line('พี่หมี 3 คน')[0], { row: 1, name: 'พี่หมี', adults: 3 }, 'N คน')
    t.eq(line('น้องฟ้า (2)')[0], { row: 1, name: 'น้องฟ้า', adults: 2 }, '(N)')
    t.eq(line('เอ (เพื่อนที่ทำงาน) 2')[0], { row: 1, name: 'เอ', group_name: 'เพื่อนที่ทำงาน', adults: 2 }, 'วงเล็บข้อความ = กลุ่ม + เลขท้าย')
    t.eq(line('สมชาย')[0], { row: 1, name: 'สมชาย' }, 'ไม่มีจำนวน = ใช้ค่าเริ่มต้นของฐานข้อมูล')
  })

  t.test('LINE: เด็ก N / ไม่ทานหมู / มังสวิรัติ / แท็ก', () => {
    t.eq(line('ป้าแดง +3 เด็ก 2')[0], { row: 1, name: 'ป้าแดง', adults: 4, kids: 2 }, 'เด็ก N ถูกตัดออกจากชื่อ')
    t.eq(line('ครอบครัวสมใจ เด็ก 1 คน 4 คน')[0], { row: 1, name: 'ครอบครัวสมใจ', adults: 4, kids: 1 }, 'เด็ก 1 คน + 4 คน')
    t.eq(line('อาลี ไม่ทานหมู')[0], { row: 1, name: 'อาลี', no_pork: true }, 'ไม่ทานหมู')
    t.eq(line('ฟาติมา ฮาลาล +1')[0], { row: 1, name: 'ฟาติมา', adults: 2, no_pork: true }, 'ฮาลาล')
    t.eq(line('ใบเตย มังสวิรัติ')[0], { row: 1, name: 'ใบเตย', vegetarian: true }, 'มังสวิรัติ')
    t.eq(line('ท่านประธาน [VIP]')[0], { row: 1, name: 'ท่านประธาน', vip: true }, '[VIP]')
    t.eq(line('ลุงเฉลิม [ผู้ใหญ่] x2')[0], { row: 1, name: 'ลุงเฉลิม', vip: true, adults: 2 }, '[ผู้ใหญ่] = VIP')
    t.eq(line('เก่ง [บ่าว]')[0], { row: 1, name: 'เก่ง', side: 'groom' }, '[บ่าว]')
    t.eq(line('จอย [สาว]')[0], { row: 1, name: 'จอย', side: 'bride' }, '[สาว]')
    t.eq(line('ต้น 081-234-5678')[0], { row: 1, name: 'ต้น', phone: '081-234-5678' }, 'เบอร์โทรในบรรทัด')
    // เบอร์ตามด้วยจำนวนคน — เบอร์ต้องไม่กินเลขจำนวนคน
    t.eq(line('สมชาย 0812345678 2 คน')[0], { row: 1, name: 'สมชาย', adults: 2, phone: '0812345678' }, 'เบอร์ + N คน')
    t.eq(line('สมชาย 081-234-5678 3')[0], { row: 1, name: 'สมชาย', adults: 3, phone: '081-234-5678' }, 'เบอร์ + เลขท้าย')
    t.eq(line('สมชาย 081 234 5678 x2')[0], { row: 1, name: 'สมชาย', adults: 2, phone: '081 234 5678' }, 'เบอร์มีเว้นวรรค + xN')
    t.eq(line('ป้าแดง 0891234567 +2')[0], { row: 1, name: 'ป้าแดง', adults: 3, phone: '0891234567' }, 'เบอร์ + +N')
    t.eq(line('ร้านทอง 02-123-4567 2')[0], { row: 1, name: 'ร้านทอง', adults: 2, phone: '02-123-4567' }, 'เบอร์บ้าน 9 หลัก + เลขท้าย')
    t.eq(line('จอห์น +66 81 234 5678')[0], { row: 1, name: 'จอห์น', phone: '+66 81 234 5678' }, 'เบอร์ +66')
  })

  t.test('LINE: หัวข้อฝ่าย/กลุ่ม + หัวข้อย่อย/เลขลำดับ', () => {
    const rows = line([
      'ฝ่ายเจ้าบ่าว:',
      'เพื่อนมหาลัย:',
      '- นุ่น',
      '• บอย +1',
      '1. แบงค์',
      '2) เก่ง [สาว]',
      '',
      'เจ้าสาว:',
      '* นุ่น x2',
      'ทั้งสองฝ่าย :',
      'ครูสมศรี',
    ].join('\n'))
    t.eq(rows.length, 6, 'หัวข้อ/บรรทัดว่างไม่นับเป็นแขก')
    t.eq(rows[0], { row: 1, name: 'นุ่น', side: 'groom', group_name: 'เพื่อนมหาลัย' }, 'ฝ่าย+กลุ่มจากหัวข้อ')
    t.eq(rows[1], { row: 2, name: 'บอย', side: 'groom', group_name: 'เพื่อนมหาลัย', adults: 2 }, 'หัวข้อย่อย •')
    t.eq(rows[2], { row: 3, name: 'แบงค์', side: 'groom', group_name: 'เพื่อนมหาลัย' }, 'เลขลำดับ 1.')
    t.eq(rows[3], { row: 4, name: 'เก่ง', side: 'bride', group_name: 'เพื่อนมหาลัย' }, '[สาว] ทับฝ่ายของหัวข้อ')
    t.eq(rows[4], { row: 5, name: 'นุ่น', side: 'bride', adults: 2 }, 'หัวข้อฝ่ายใหม่ล้างกลุ่ม')
    t.eq(rows[5], { row: 6, name: 'ครูสมศรี', side: 'both' }, 'ทั้งสองฝ่าย')
  })

  t.test('LINE: แถวที่ไม่มีชื่อ = มีปัญหา', () => {
    const r = P.parseLineText('[VIP]')
    t.eq(r.length, 1, 'ยังแสดงในตัวอย่าง')
    t.eq(r[0].problems, ['ไม่มีชื่อ'], 'ต้องแก้ก่อนนำเข้า')
  })

  t.test('ตรวจชนิดข้อมูลที่วาง', () => {
    t.eq(P.detectImportFormat('ชื่อ\tผู้ใหญ่\nนุ่น\t2'), 'tsv', 'มีแท็บ = ตาราง')
    t.eq(P.detectImportFormat('a,b', 'guests.CSV'), 'csv', 'ไฟล์ .csv')
    t.eq(P.detectImportFormat('นุ่น +1\nบอย'), 'line', 'ข้อความ LINE')
  })

  t.test('ตาราง: หัวตาราง + จับคู่คอลัมน์', () => {
    const table = [
      ['ชื่อ', 'ชื่อเล่น', 'ฝ่าย', 'กลุ่ม', 'ผู้ใหญ่', 'เด็ก', 'เบอร์โทร', 'VIP', 'ไม่ทานหมู', 'โต๊ะ', 'อื่นๆ'],
      ['สมชาย ใจดี', 'ชาย', 'เจ้าบ่าว', 'ญาติ', '2', '1', '0812345678', 'ใช่', '', 'A1', 'x'],
      ['สมศรี', '', 'ฝ่ายเจ้าสาว', '', 'สอง', '', '', '', 'ไม่', 'โต๊ะ B2', ''],
      ['', '', '', '', '', '', '', '', '', '', 'y'],
    ]
    const g = P.guessMapping(table)
    t.eq(g.hasHeader, true, 'มีหัวตาราง')
    t.eq(g.mapping, ['name', 'nickname', 'side', 'group_name', 'adults', 'kids', 'phone', 'vip', 'no_pork', 'table_code', 'skip'], 'จับคู่ตามหัว')
    const rows = P.rowsFromTable(table, g.mapping, g.hasHeader)
    t.eq(rows.length, 2, 'แถวที่ช่องที่ใช้ว่างหมดถูกข้าม')
    t.eq(rows[0].data, {
      row: 1, name: 'สมชาย ใจดี', nickname: 'ชาย', side: 'groom', group_name: 'ญาติ', adults: 2, kids: 1,
      phone: '0812345678', vip: true, table_code: 'A1',
    }, 'แถวครบ')
    t.eq(rows[0].problems, [], 'ไม่มีปัญหา')
    t.eq(rows[1].data, { row: 2, name: 'สมศรี', side: 'bride', table_code: 'B2' }, 'ตัดคำว่าโต๊ะ / ไม่ = false')
    t.eq(rows[1].problems, ['ผู้ใหญ่ "สอง" ต้องเป็นตัวเลข 0–50'], 'ตัวเลขผิด')
  })

  t.test('ตาราง: ไม่มีหัว → เดาจากค่า', () => {
    const table = [['นุ่น', '2', '0', 'เจ้าสาว'], ['บอย', '1', '1', 'เจ้าบ่าว']]
    const g = P.guessMapping(table)
    t.eq(g.hasHeader, false, 'ไม่มีหัว')
    t.eq(g.mapping, ['name', 'adults', 'kids', 'side'], 'เดาคอลัมน์')
    const rows = P.rowsFromTable(table, g.mapping, false)
    t.eq(rows.map(r => r.data), [
      { row: 1, name: 'นุ่น', adults: 2, kids: 0, side: 'bride' },
      { row: 2, name: 'บอย', adults: 1, kids: 1, side: 'groom' },
    ], 'อ่านครบทุกแถว')
  })
}
