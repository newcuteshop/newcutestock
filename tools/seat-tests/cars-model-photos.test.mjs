// รูปตัวอย่างตามรุ่นรถ (lib/carModelPhotos.ts): รูปจริงมาก่อนเสมอ และต้องบอกที่มาของภาพทุกครั้งที่ใช้รูปตัวอย่าง
import fs from 'node:fs'
import path from 'node:path'

export default async function run(t) {
  const M = await t.load('lib/carModelPhotos.ts'), { carPublicUrl } = await t.load('lib/carsServer.ts')
  const car = (brand, model, photos = []) => ({ brand, model, photos }), SEA = '/cars/models/byd-sealion-7.jpg'
  t.test('จับคู่รุ่น: พิมพ์ต่างกันเล็กน้อยก็เจอ รุ่นอื่นไม่ปน', () => {
    for (const c of [['BYD', 'SEALION 7'], ['byd', 'Sealion7'], ['BYD', 'Sea Lion 7 Premium'], ['BYD', 'SEALION-7'], ['BYD', 'BYD SEALION 7'], [' BYD ', '  sealion  7 ']]) t.eq(M.coverPath(car(...c)), SEA, c.join('|'))
    for (const c of [['BYD', 'SEALION 6'], ['BYD', 'SEAL'], ['BYD', 'SEALION 70'], ['BYD', 'ATTO 3'], ['Honda', 'SEALION 7'], ['', ''], [null, undefined]]) t.eq([M.coverPath(car(...c)), M.sampleNote(car(...c))], ['', ''], c.join('|'))
    t.eq([M.coverPath(null), M.coverPath(undefined), M.modelPhoto(null), M.sampleNote(null)], ['', '', null, ''])
  })
  t.test('มีรูปจริงแล้ว ใช้รูปจริงและไม่ขึ้นข้อความรูปตัวอย่าง', () => {
    const real = car('BYD', 'SEALION 7', ['cars/a/b.jpg'])
    t.eq([M.coverPath(real), M.sampleNote(real)], ['cars/a/b.jpg', ''])
    const note = M.sampleNote(car('BYD', 'SEALION 7'))
    for (const x of ['ภาพตัวอย่างรุ่น', 'ไม่ใช่รูปคันจริง', 'CC BY 3.0', 'CC BY 4.0', 'ดัดแปลง']) t.ok(note.includes(x), x)
  })
  t.test('ไฟล์รูปมีจริง และลิงก์รูปอยู่ในเว็บนี้ ไม่ใช่ถังรูป', () => {
    const m = M.modelPhoto(car('BYD', 'SEALION 7'))
    for (const p of [m.src, m.share]) { t.eq(carPublicUrl(p), p); const size = fs.statSync(path.join(t.repo, 'public', p)).size; t.ok(size > 20_000 && size < 200_000, `${p} ${size}`) }
    t.ok(carPublicUrl('cars/a/b.jpg').includes('/storage/v1/object/public/'), 'รูปจริงยังมาจากถังรูป')
  })
}
