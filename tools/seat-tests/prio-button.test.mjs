// ===== ปุ่มตั้งความสำคัญ (09/12/2569) — บอส: "ทำปุ่มตั้งความสำคัญเลยครับ" =====
// setNotePriority (แอป) ต้องได้ผลเดียวกับ seat_note_with_priority (SQL fix-17) — ชุดทดสอบร่วม tools/db-tests/tests/lib/seat-prio-vectors.json
// + ตั้งแล้วอ่านกลับได้อักษรเดิม · หมายเหตุส่วนอื่นไม่เปลี่ยน · หน้าจอส่ง {priority} (ไม่เขียนหมายเหตุทั้งช่องจากหลายรายชื่อ)
// ไม่แตะเน็ต/ฐานข้อมูล
import fs from 'node:fs'
import path from 'node:path'

export default async function (t) {
  const U = await t.load('components/seating/guests/guestUx.ts')
  const V = JSON.parse(fs.readFileSync(path.join(t.repo, 'tools/db-tests/tests/lib/seat-prio-vectors.json'), 'utf8')).cases

  t.test('setNotePriority = ชุดทดสอบร่วมกับ SQL ทุกตัวอย่าง', () => {
    t.ok(V.length >= 20, `มีตัวอย่างพอ (${V.length})`)
    for (const [note, letter, want] of V) t.eq(U.setNotePriority(note, letter), want, JSON.stringify([note, letter]))
  })

  t.test('ตั้งแล้วอ่านกลับได้อักษรเดิม · ส่วนอื่นของหมายเหตุไม่เปลี่ยน · ตั้งซ้ำ = เท่าเดิม', () => {
    for (const [note] of V) {
      for (const l of [...U.PRIO_LETTERS, null]) {
        const out = U.setNotePriority(note, l)
        t.eq(U.notePriority(out), l, `อ่านกลับ ${JSON.stringify([note, l])}`)
        t.eq(U.noteWithoutPriority(out), U.noteWithoutPriority(note), `ส่วนอื่นอยู่ครบ ${JSON.stringify([note, l])}`)
        t.eq(U.setNotePriority(out, l), out, `ตั้งซ้ำไม่เปลี่ยน ${JSON.stringify([note, l])}`)
      }
    }
    t.eq(U.setNotePriority('ญาติ', 'b'), 'ความสำคัญ B · ญาติ', 'ตัวเล็ก = ตัวใหญ่')
    t.eq([...U.PRIO_LETTERS], ['A', 'B', 'C', 'D'])
  })

  t.test('หน้าจอ: หลายรายชื่อส่ง {priority} ผ่าน seat_bulk_update_parties · หน้าแก้ไขแขกแก้ผ่าน setNotePriority', () => {
    const bulk = t.readText('components/seating/guests/BulkBar.tsx')
    t.ok(/onPatch\(\{ priority: l \}/.test(bulk) && /onPatch\(\{ priority: null \}/.test(bulk), 'ตั้ง A–D / เอาออก = {priority}')
    t.ok(!/note:/.test(bulk), 'แถบหลายรายชื่อไม่ส่งหมายเหตุทั้งช่อง')
    t.ok(/fix17Missing\(res\.error\) \? FIX17_MISSING_MSG/.test(bulk), 'ฐานข้อมูลยังไม่รัน fix-17 = บอกให้รันไฟล์ (ไม่ใช่ข้อความกลาง)')
    const pd = t.readText('components/seating/guests/PartyDialog.tsx')
    t.ok(/set\('note', setNotePriority\(form\.note, l\) \?\? ''\)/.test(pd), 'หน้าแก้ไขแขก: ปุ่มแก้ช่องหมายเหตุในฟอร์ม (บันทึกตามปกติ)')
    t.ok(/aria-pressed=\{on\}/.test(pd) && /notePriority\(form\.note\) === l/.test(pd), 'ปุ่มที่เลือกอยู่ = ตามหมายเหตุตอนนี้')
  })
}
