// ===== 11/12/2569 ผลตรวจระบบ (กลุ่ม seat-ec): ค้นชื่อไทยที่สะกด "เเ" (สระเอ 2 ตัว) / "ํา" (นิคหิต + สระอา) ฝั่งพนักงาน =====
// บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
// - seatFold = seat_fold ในฐานข้อมูล (supabase-fix-21) — ชุดตัวอย่างร่วม tools/db-tests/tests/lib/seat-fold-vectors.json
// - seatNorm / seatQueryKey / seatSearchWords ไม่เปลี่ยน (ชุดทดสอบร่วม seat-norm-vectors.json ยังผ่านใน core.test.mjs)
// - matchTier พับทั้งคีย์และคำ → searchParties (เช็คอิน/รับซอง/จัดโต๊ะ) · searchSeated (เลือกโต๊ะ) · findHits/searchAndSort (จัดการแขก) เจอครบ
// - รายการซอง (envFilterRows ใน lib/seatingEnvelopes.ts) พับเหมือนกัน — เจอชุดเดียวกับช่องเลือกผู้ให้ซอง
// ชื่อแขกในไฟล์นี้แต่งขึ้นทั้งหมด ; อักษรที่บนจอหน้าตาเหมือนกันเขียนเป็นรหัสอักษร
import fs from 'node:fs'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const EE = String.fromCharCode(0x0e40, 0x0e40) // สระเอ 2 ตัว
const AE = String.fromCharCode(0x0e41) // สระแอ
const NA = String.fromCharCode(0x0e4d, 0x0e32) // นิคหิต + สระอา
const AM = String.fromCharCode(0x0e33) // สระอำ
const THO = String.fromCharCode(0x0e49) // ไม้โท

export default async function seatEcAuditFixes(t) {
  installTsxHooks()
  const Q = await t.load('lib/seatingSearch.ts')
  const F = await t.load('components/seating/guests/FilterBar.tsx')
  const O = await t.load('components/seating/onsite/onsiteModel.ts')
  const E = await t.load('lib/seatingEnvelopes.ts')

  t.test('seatFold = seat_fold ของฐานข้อมูล: ทุกตัวอย่างใน seat-fold-vectors.json (พับซ้ำได้ผลเดิม)', () => {
    const file = path.join(t.repo, 'tools/db-tests/tests/lib/seat-fold-vectors.json')
    t.ok(fs.existsSync(file), 'ไม่พบ seat-fold-vectors.json')
    const V = JSON.parse(fs.readFileSync(file, 'utf8')).cases
    t.ok(V.length >= 10, 'ชุดตัวอย่างน้อยผิดปกติ')
    for (const [q, want, note] of V) {
      t.eq(Q.seatFold(Q.seatQueryKey(q)), want, note)
      t.eq(Q.seatFold(Q.seatFold(Q.seatQueryKey(q))), want, `พับซ้ำ: ${note}`)
    }
    t.eq(Q.seatFold(null), '', 'null = ว่าง')
    t.eq(Q.seatFold(undefined), '', 'undefined = ว่าง')
  })

  t.test('ตัวทำคำค้นเดิมไม่เปลี่ยน (ชุดทดสอบร่วมกับฐานข้อมูล) — พับตอนเทียบเท่านั้น', () => {
    t.eq(Q.seatNorm(EE + 'พรว'), EE + 'พรว', 'seatNorm ไม่พับ')
    t.eq(Q.seatQueryKey('ก' + NA + 'ธร'), 'ก' + NA + 'ธร', 'seatQueryKey ไม่พับ')
    t.eq(Q.seatSearchWords(EE + 'พรวพรรณ ทดสอบ', '', ''), [EE + 'พรวพรรณทดสอบ', EE + 'พรวพรรณ', 'ทดสอบ'], 'คำค้นเหมือน seat_search_words')
  })

  t.test('matchTier: "เเ" = "แ" / "ํา" = "ำ" ทั้ง 3 ระดับ ทั้งสองทิศ ; ความยาวคีย์นับหลังพับ', () => {
    const v = Q.seatSearchWords(EE + 'พรวพรรณ ทดสอบ', '', '')
    const k = Q.seatSearchWords('ก' + NA + 'ธร ลองดู', 'น' + THO + NA + 'ฝน', '')
    const ok = Q.seatSearchWords(AE + 'พรวา ตัวอย่าง', '', '')
    t.eq(Q.matchTier(v, Q.seatQueryKey(AE + 'พรวพรรณ')), 1, 'แพรวพรรณ (แอ) ตรงทั้งคำกับที่เก็บแบบ เเ')
    t.eq(Q.matchTier(v, Q.seatQueryKey(EE + 'พรวพรรณ')), 1, 'พิมพ์แบบ เเ ก็ตรง')
    t.eq(Q.matchTier(v, Q.seatQueryKey(AE + 'พรว')), 2, 'ขึ้นต้นด้วย')
    t.eq(Q.matchTier(v, Q.seatQueryKey('พรรณ')), 3, 'มีอยู่ในคำ')
    t.eq(Q.matchTier(ok, Q.seatQueryKey(EE + 'พรวา')), 1, 'พิมพ์ เเ เจอชื่อที่เก็บแบบ แ')
    t.eq(Q.matchTier(k, Q.seatQueryKey('ก' + AM + 'ธร')), 1, 'กำธร (อำ) ตรงกับที่เก็บแบบ ํา')
    t.eq(Q.matchTier(k, Q.seatQueryKey('ก' + AM)), 2, 'กำ (2 ตัว) ขึ้นต้นด้วย')
    t.eq(Q.matchTier(k, Q.seatQueryKey(AM + 'ธร')), 3, 'ำธร มีอยู่ในคำ')
    t.eq(Q.matchTier(k, Q.seatQueryKey('น' + THO + AM + 'ฝน')), 1, 'ชื่อเล่น น้ำฝน ตรงกับที่เก็บแบบ ้ํา')
    t.eq(Q.matchTier(v, Q.seatQueryKey(EE)), 0, 'เหลือ 1 ตัวหลังพับ = สั้นเกิน')
    t.eq(Q.matchTier(v, ''), 0, 'คีย์ว่าง')
    t.eq(Q.matchTier(v, Q.seatQueryKey('ทดสอบ')), 1, 'คำที่ไม่มีสระ 2 แบบเหมือนเดิม')
    t.eq(Q.matchTier(v, Q.seatQueryKey('แพรวา')), 0, 'คนละชื่อยังไม่ตรง')
  })

  const rows = [
    { id: 'p1', name: EE + 'พรวพรรณ ทดสอบ', nickname: null, members: null, phone: null, table_id: 't1' },
    { id: 'p2', name: 'ก' + NA + 'ธร ลองดู', nickname: null, members: null, phone: null, table_id: 't2' },
    { id: 'p3', name: AE + 'พรวา ตัวอย่าง', nickname: null, members: null, phone: null, table_id: 't1' },
    { id: 'p4', name: 'สายฝน ทดลอง', nickname: 'น' + THO + NA + 'ฝน', members: null, phone: '0800000004', table_id: null },
  ]
  const words = new Map(rows.map(r => [r.id, Q.seatSearchWords(r.name, r.nickname, r.members)]))
  const ids = list => list.map(r => r.id)

  t.test('searchParties (เช็คอินหน้างาน/รับซอง/จัดโต๊ะ): เจอชื่อที่สะกด เเ / ํา ; ตรงทั้งคำมาก่อน', () => {
    const s = q => ids(Q.searchParties(rows, r => words.get(r.id) ?? [], q).map(x => x.row))
    t.eq(s(AE + 'พรวพรรณ'), ['p1'])
    t.eq(s(EE + 'พรวพรรณ'), ['p1'])
    t.eq(s(AE + 'พรว').sort(), ['p1', 'p3'], 'แพรว → ทั้ง 2 คน')
    t.eq(s(EE + 'พรวา'), ['p3'])
    t.eq(s('ก' + AM + 'ธร'), ['p2'])
    t.eq(s('น' + THO + AM + 'ฝน'), ['p4'])
    t.eq(s(EE), [], 'สั้นเกิน')
    const tiers = Q.searchParties(rows, r => words.get(r.id) ?? [], AE + 'พรวา').map(x => [x.row.id, x.tier])
    t.eq(tiers, [['p3', 1]], 'แพรวา ตรงทั้งคำกับ p3 เท่านั้น')
  })

  t.test('searchSeated (หน้าต่างเลือกโต๊ะ): พับเหมือนกัน', () => {
    const got = Q.searchSeated(rows, r => words.get(r.id) ?? [], AE + 'พรวพรรณ', () => true, () => true)
    t.eq(ids(got), ['p1'])
  })

  t.test('จัดการแขก (FilterBar findHits / searchAndSort) + เช็คอินหน้างาน (partyWordsMap) ใช้ตัวค้นเดียวกัน', () => {
    const hits = F.findHits(rows, 'ก' + AM + 'ธร', words)
    t.eq(hits ? [...hits] : null, ['p2'])
    const r = F.searchAndSort(rows, AE + 'พรวพรรณ', 'file', words, new Map())
    t.eq([ids(r.rows), r.searching], [['p1'], true])
    const om = O.partyWordsMap(rows, new Map([['t1', 'A1'], ['t2', 'A2']]))
    const s = q => ids(Q.searchParties(rows, p => om.get(p.id) ?? [], q).map(x => x.row))
    t.eq(s(AE + 'พรวพรรณ'), ['p1'], 'โต๊ะลงทะเบียนค้นเจอ')
    t.eq(s('a1').sort(), ['p1', 'p3'], 'รหัสโต๊ะยังใช้ได้')
    t.eq(s('0800000004'), ['p4'], 'เบอร์โทรยังใช้ได้')
  })

  t.test('ไฟล์ SQL กับแอปใช้กติกาเดียวกัน (รหัสอักษรเดียวกัน)', () => {
    const src = t.readText('lib/seatingSearch.ts')
    t.ok(src.includes('/\\u0e40\\u0e40/g') && src.includes('/\\u0e4d\\u0e32/g'), 'seatFold เขียนเป็นรหัสอักษร')
    const sql = t.readText('supabase-fix-21-seating-search.sql')
    t.ok(sql.includes("replace(replace(coalesce(s, ''), chr(3648) || chr(3648), chr(3649)), chr(3661) || chr(3634), chr(3635))"), 'seat_fold ใน fix-21')
    // 11/12/2569 รอบแก้จากผู้ตรวจ: ตัวค้นชื่อพับคำของแขกด้วย replace() สูตรเดียวกันเขียนตรงๆ (เร็ว — ไม่เรียก seat_fold ทีละคำ)
    const fw = '(select replace(replace(w0, chr(3648) || chr(3648), chr(3649)), chr(3661) || chr(3634), chr(3635)) as w from unnest(p.search_words) as w0) as f'
    const i0 = sql.indexOf('create or replace function public.seat_pub_search(')
    const body = sql.slice(i0, sql.indexOf('\n$$;', i0))
    t.ok(i0 > 0 && body.length > 1000, 'พบ seat_pub_search ใน fix-21')
    t.eq(body.split(fw).length - 1, 5, 'ค้นชื่อ 3 ชั้น = 5 จุด')
    t.ok(!body.includes('seat_fold(w0)'), 'ไม่เรียก seat_fold ทีละคำ')
    t.eq(body.split('public.seat_fold(').length - 1, 1, 'เรียก seat_fold ครั้งเดียว (คำค้น)')
    // รายการซองเขียนซ้ำ (import ตอนรันไม่ได้) — รหัสอักษรเดียวกัน
    const envSrc = t.readText('lib/seatingEnvelopes.ts')
    t.ok(envSrc.includes("s.replace(/\\u0e40\\u0e40/g, '\\u0e41').replace(/\\u0e4d\\u0e32/g, '\\u0e33')"), 'envFold เขียนเป็นรหัสอักษร')
    t.ok(!/^import (?!type )/m.test(envSrc), 'seatingEnvelopes.ts ยังไม่มี import ตอนรัน')
  })

  // 11/12/2569 รอบแก้จากผู้ตรวจ: ช่องค้นหาในรายการซอง (EnvelopeList → envFilterRows) พับเหมือนช่องเลือกผู้ให้ซอง
  t.test('รายการซอง (envFilterRows): ค้นชื่อผู้ให้/หมายเหตุ/จุดรับซองที่สะกด เเ / ํา ด้วยตัวสะกดไหนก็เจอ — เหมือนช่องเลือกผู้ให้ซอง', () => {
    const keyOf = s => Q.seatNorm(Q.seatClean(s)) // ตัวเดียวกับ components/seating/envelopes/EnvelopeList.tsx
    const th = Q.thaiCollator
    const env = (no, o = {}) => ({
      id: 'e' + no, event_id: 'ev', client_id: 'c' + no, no, giver_name: 'ผู้ให้ ' + no, side: 'both', method: 'cash',
      amount: 500, note: null, desk: null, voided: false, mine: true, ...o,
    })
    const list = [
      env(1, { giver_name: EE + 'พรวพรรณ ทดสอบ' }),
      env(2, { giver_name: 'ก' + NA + 'ธร ลองดู' }),
      env(3, { giver_name: AE + 'พรวา ตัวอย่าง' }),
      env(4, { giver_name: 'สายฝน ทดลอง', note: 'ฝาก' + EE + 'ทนคุณ' + AE + 'ม่' }),
      env(5, { giver_name: 'ลุงทดสอบ', desk: 'โต๊ะ' + NA + 'นวย' }),
    ]
    const snap = JSON.stringify(list)
    const s = (q, sort = 'no') => E.envFilterRows(list, 'all', q, sort, keyOf, th).map(r => r.no)
    t.eq(s(AE + 'พรวพรรณ'), [1], 'พิมพ์ แ เจอผู้ให้ที่เก็บแบบ เเ')
    t.eq(s(EE + 'พรวพรรณ'), [1], 'พิมพ์ เเ ก็เจอ')
    t.eq(s(AE + 'พรว'), [1, 3], 'แพรว → ทั้ง 2 ซอง')
    t.eq(s(EE + 'พรวา'), [3], 'พิมพ์ เเ เจอผู้ให้ที่เก็บแบบ แ')
    t.eq(s('ก' + AM + 'ธร'), [2], 'กำธร (อำ) เจอที่เก็บแบบ ํา')
    t.eq(s('ก' + NA + 'ธร'), [2], 'พิมพ์แบบ ํา ก็เจอ')
    t.eq(s(AE + 'ทน'), [4], 'หมายเหตุพับด้วย')
    t.eq(s(AM + 'นวย'), [5], 'จุดรับซองพับด้วย')
    t.eq([s('ทดสอบ'), s('#2'), s('5'), s('')], [[1, 5], [2], [5], [1, 2, 3, 4, 5]], 'ค้นแบบเดิม/เลขซองเหมือนเดิม')
    t.eq(JSON.stringify(list), snap, 'ไม่แก้ข้อมูลซอง')
    // ช่องเลือกผู้ให้ซอง (searchParties) กับรายการซองเจอชุดเดียวกัน
    const party = { id: 'p1', name: EE + 'พรวพรรณ ทดสอบ', nickname: null, members: null }
    const pw = Q.seatSearchWords(party.name, null, null)
    t.eq(Q.searchParties([party], () => pw, AE + 'พรวพรรณ').length, 1, 'ช่องเลือกผู้ให้ซองเจอ')
    t.eq(E.envFilterRows([env(9, { giver_name: party.name })], 'all', AE + 'พรวพรรณ', 'new', keyOf, th).length, 1, 'รายการซองก็เจอ')
    // ทุกตัวอย่างร่วม (seat-fold-vectors.json): ชื่อที่เก็บแบบไหน ค้นอีกแบบก็เจอ
    const V = JSON.parse(fs.readFileSync(path.join(t.repo, 'tools/db-tests/tests/lib/seat-fold-vectors.json'), 'utf8')).cases
    for (const [q, want, note] of V) {
      if (want.length < 2) continue
      const one = name => E.envFilterRows([env(7, { giver_name: name })], 'all', q, 'new', keyOf, th).length
      t.eq(one(q), 1, `ค้นด้วยตัวเอง: ${note}`)
      t.eq(E.envFilterRows([env(7, { giver_name: q })], 'all', want, 'new', keyOf, th).length, 1, `เก็บแบบที่พิมพ์ ค้นแบบพับแล้ว: ${note}`)
      t.eq(one(want), 1, `เก็บแบบพับแล้ว ค้นแบบที่พิมพ์: ${note}`)
    }
  })
}
