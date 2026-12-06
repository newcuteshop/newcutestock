// ===== ทดสอบบันทึกซองช่วยงาน (lib/seatingEnvelopes.ts) + หน้าแขกไม่แตะข้อมูลซองเลย =====
import fs from 'node:fs'
import path from 'node:path'

export default async function envelopeTests(t) {
  const E = await t.load('lib/seatingEnvelopes.ts')

  const env = (no, over = {}) => ({
    id: `id${no}`, event_id: 'ev', client_id: `c${no}`, no, party_id: null, giver_name: `ผู้ให้ ${no}`, side: 'groom',
    amount: 1000, method: 'cash', note: null, desk: null, received_at: '2026-12-06T10:00:00Z', recorded_by_name: 'ก',
    mine: false, voided: false, void_at: null, void_by_name: null, void_reason: null, edit_count: 0,
    created_at: '2026-12-06T10:00:00Z', updated_at: '2026-12-06T10:00:00Z', ...over,
  })

  t.test('ตัวอ่าน JSON ไม่ throw + ค่าเริ่มต้น + ยอด 0/ติดลบ/ข้อความเสีย = ไม่ระบุยอด', () => {
    t.eq(E.parseSeatEnvelope(null), null)
    t.eq(E.parseSeatEnvelope({ no: 1 }), null, 'ไม่มี id')
    const e = E.parseSeatEnvelope({ id: 'a', no: '7', amount: '1500.5', side: 'x', method: 'y', mine: 'true' })
    t.eq([e.no, e.amount, e.side, e.method, e.mine, e.voided], [7, 1500.5, 'both', 'cash', false, false])
    t.eq(E.parseSeatEnvelope({ id: 'a', amount: 0 }).amount, null)
    t.eq(E.parseSeatEnvelope({ id: 'a', amount: 'abc' }).amount, null)
    const tot = E.parseSeatEnvTotals({ count: 2, sum: null, cells: [{ side: 'bride', method: 'cash', count: 2, no_amount: 1, sum: null }] })
    t.eq([tot.cells.length, tot.sum, tot.avg, tot.cells[3].count, tot.cells[3].sum], [9, null, null, 2, null])
    t.eq(E.parseSeatEnvBook({ event_id: 'e' }), null, 'ไม่มี totals')
    const b = E.parseSeatEnvBook({ event_id: 'e', view: 'weird', totals: {}, envelopes: [{ id: 'x', no: 1 }, { no: 2 }], counts: 'x' })
    t.eq([b.view, b.envelopes.length, b.counts.length, b.settings.staff_see_all], ['own', 1, 0, false])
    const c = E.parseSeatEnvCount({ id: 'c', mode: 'sides', counted_groom: '2000', counted_total: 3990, recorded: { groom: { sum: 1500, count: 3, no_amount: 1 } }, recorded_total: 3500, diff_total: 490 })
    t.eq([c.counted_groom, c.counted_bride, c.recorded.groom, c.recorded.bride], [2000, null, { sum: 1500, count: 3, no_amount: 1 }, { sum: 0, count: 0, no_amount: 0 }])
    t.eq(E.parseEnvRecordResult({ envelope: { id: 'z', no: 3 }, already_saved: true, same_giver_nos: [1, 'x', 2] }).same_giver_nos, [1, 2])
  })

  t.test('ยอดรวมจากรายการในเครื่อง = สูตรเดียวกับฐานข้อมูล (ไม่นับซองที่ยกเลิก)', () => {
    const rows = [
      env(1, { amount: 1000 }), env(2, { amount: 500 }), env(3, { amount: null }),
      env(4, { side: 'bride', amount: 2000 }), env(5, { side: 'bride', amount: 3000, method: 'transfer' }),
      env(6, { side: 'bride', amount: 999, voided: true }),
    ]
    const tot = E.envTotalsOf(rows)
    t.eq([tot.count, tot.void_count, tot.no_amount, tot.sum, tot.avg], [5, 1, 1, 6500, 1625])
    const g = E.envGroupTotals(tot)
    t.eq([g.side.groom.sum, g.side.groom.count, g.side.groom.no_amount, g.side.bride.sum, g.method.transfer.sum, g.all.sum], [1500, 3, 1, 5000, 3000, 6500])
    const rec = E.envRecordedCash(tot)
    t.eq([rec.groom, rec.bride, rec.total], [{ sum: 1500, count: 3, no_amount: 1 }, { sum: 2000, count: 1, no_amount: 0 }, { sum: 3500, count: 4, no_amount: 1 }])
    // ตัวอย่างผลการนับ = ตัวเลขเดียวกับ db-test 96 (sides: เจ้าบ่าว 2000 + เจ้าสาว 1990 → ในระบบ 3500 เกิน 490)
    const pv = E.envCountPreview('sides', { groom: 2000, bride: 1990, both: null, total: null }, tot)
    t.eq([pv.counted_total, pv.recorded_total, pv.diff, pv.state, pv.text, pv.ready], [3990, 3500, 490, 'over', 'เงินเกิน ฿490', true])
    t.eq(E.envCountPreview('total', { groom: null, bride: null, both: null, total: null }, tot).ready, false)
    t.eq(E.envCountPreview('total', { groom: null, bride: null, both: null, total: 3410 }, tot).text, 'เงินขาด ฿90')
    t.eq(E.envDiff(100.004, 100).text, 'ตรงกัน')
    const hidden = E.parseSeatEnvTotals({ count: 1, sum: null, cells: [] })
    t.eq(E.envGroupTotals(hidden).all.sum, null, 'ไม่มีสิทธิ์ดูยอด = null ไม่ใช่ 0')
  })

  t.test('รูปแบบเงินและตรวจยอดที่พิมพ์ (ข้อความเดียวกับฐานข้อมูล)', () => {
    t.eq([E.envBaht(1000), E.envBaht(1500.5), E.envBaht(null), E.envBaht(1234567.891)], ['฿1,000', '฿1,500.50', 'ไม่ระบุยอด', '฿1,234,567.89'])
    t.eq(E.envAmountError(null), null)
    t.eq(E.envAmountError(0), null)
    t.eq(E.envAmountError(-1), 'ยอดเงินต้องไม่ติดลบ')
    t.eq(E.envAmountError(1.234), 'ยอดเงินใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง')
    t.eq(E.envAmountError(10000000.01), 'ยอดเงินต้องไม่เกิน 10,000,000 บาท')
    t.eq(E.envAmountError(10000000), null)
    t.eq(E.ENV_QUICK_AMOUNTS, [500, 1000, 2000])
    t.eq(Object.keys(E.ENV_METHOD_LABEL), ['cash', 'transfer', 'other'])
  })

  t.test('รวมรายการแบบเฉพาะที่เปลี่ยน + กรอง/ค้นหา/เรียง', () => {
    const cur = [env(1), env(2, { updated_at: '2026-12-06T10:05:00Z', note: 'ใหม่' })]
    const merged = E.mergeEnvelopes(cur, [env(2, { updated_at: '2026-12-06T10:01:00Z', note: 'เก่ากว่า' }), env(3)])
    t.eq(merged.map(r => [r.no, r.note]), [[3, null], [2, 'ใหม่'], [1, null]], 'ของเก่ากว่าไม่ทับ / ใหม่สุดก่อน')
    const rows = [
      env(1, { giver_name: 'คุณสมศรี', amount: 500 }), env(2, { giver_name: 'ลุงชัย', side: 'bride', amount: null, mine: true }),
      env(3, { giver_name: 'กมล', amount: 2000, method: 'transfer', note: 'โอนกสิกร' }), env(4, { giver_name: 'ยกเลิก', voided: true }),
    ]
    const key = s => s.toLowerCase().replace(/^คุณ/, '').replace(/[่-๋]/g, '')
    const th = new Intl.Collator('th')
    const ids = (f, q = '', s = 'new') => E.envFilterRows(rows, f, q, s, key, th).map(r => r.no)
    t.eq(ids('all'), [3, 2, 1], 'ไม่แสดงซองที่ยกเลิก')
    t.eq(ids('void'), [4])
    t.eq([ids('bride'), ids('transfer'), ids('no_amount'), ids('mine')], [[2], [3], [2], [2]])
    t.eq([ids('all', '#3'), ids('all', '1'), ids('all', 'สมศรี'), ids('all', 'กสิกร')], [[3], [1], [1], [3]])
    t.eq([ids('all', '', 'no'), ids('all', '', 'amount'), ids('all', '', 'name')], [[1, 2, 3], [3, 1, 2], [3, 1, 2]])
  })

  t.test('หน้าแขก/API สาธารณะไม่แตะข้อมูลซองเลย (ไม่มี seat_env_ / seatingEnvelopes / components/seating/envelopes)', () => {
    const roots = ['app/seat', 'app/api/seat', 'components/seating/guest']
    const bad = /seat_env_|seatingEnvelopes|seating\/envelopes|seat_envelopes/
    let files = 0
    const walk = dir => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, ent.name)
        if (ent.isDirectory()) walk(p)
        else if (/\.(ts|tsx)$/.test(ent.name)) {
          files++
          t.ok(!bad.test(fs.readFileSync(p, 'utf8')), `${path.relative(t.repo, p)} อ้างถึงข้อมูลซอง`)
        }
      }
    }
    for (const r of roots) walk(path.join(t.repo, r))
    t.ok(files >= 20, `ตรวจไฟล์หน้าแขกน้อยผิดปกติ (${files})`)
  })
}
