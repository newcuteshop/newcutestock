// 11/12/2569 แก้ก่อนงานจริง (ผลตรวจบัคทั้งแอป):
// - เพดานต่อ IP ของหน้าแขก (/api/seat/search · event · party) — แขกทั้งงานใช้ Wi-Fi ของสถานที่ = IP เดียวกัน
// - กดค้นหาคำเดิมหลังค้นอัตโนมัติ = ใช้ผลเดิม ไม่ส่งซ้ำ ; เปิดการ์ด "โต๊ะของคุณ" เองเฉพาะพิมพ์ชื่อจริงเต็มตรงกับคนเดียวที่เจอ
// - หลุดออกจากระบบ ("permission denied for function") → บอกให้รีเฟรชแล้วเข้าสู่ระบบใหม่ (ไม่ใช่ "ไม่มีสิทธิ์")
// - สแกน QR ที่โต๊ะลงทะเบียนระหว่างเครื่องกำลังอัปเดต → ลองซ้ำก่อนบอกว่าไม่พบ
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const rulesOf = src => Array.from(src.matchAll(/\{ tag: '(\w)', limit: (\d+), windowSeconds: (\d+) \}/g)).map(m => [m[1], +m[2], +m[3]])

export default async function (t) {
  installTsxHooks()
  t.test('เพดานต่อ IP หน้าแขกพอสำหรับ Wi-Fi ของสถานที่ (ไม่กระทบ /api/book)', () => {
    t.eq(rulesOf(t.readText('app/api/seat/search/route.ts')), [['m', 400, 600], ['d', 5000, 86400]])
    t.eq(rulesOf(t.readText('app/api/seat/event/route.ts')), [['m', 400, 600], ['d', 5000, 86400]])
    t.eq(rulesOf(t.readText('app/api/seat/party/route.ts')), [['m', 400, 600]])
    t.eq(rulesOf(t.readText('app/api/seat/rsvp/route.ts')), [['m', 200, 600], ['d', 2000, 86400]])
    t.eq(rulesOf(t.readText('app/api/seat/rsvp-open/route.ts')), [['m', 60, 600], ['d', 300, 86400]])
    const book = t.readText('app/api/book/_lib/rateLimit.ts')
    t.ok(/REQUEST_RATE_RULES[\s\S]*limit: 15, windowSeconds: 600[\s\S]*limit: 60, windowSeconds: 86400/.test(book), 'กฎของการจองออนไลน์คงเดิม')
    t.ok(t.readText('app/api/seat/_lib/http.ts').includes("MSG_RATE_SEARCH = 'ระบบค้นหามีผู้ใช้พร้อมกันมาก กรุณารอสักครู่แล้วลองใหม่ หรือสอบถามที่โต๊ะลงทะเบียน'"))
  })

  t.test('เปิดการ์ดเองเฉพาะชื่อจริงเต็มตรงกัน (ชื่อเล่นของคนอื่น = ต้องแตะเอง)', async () => {
    const { openOne } = await t.load('components/seating/guest/GuestApp.tsx')
    const res = (rows, more = false, too_many = false, state = 'ok') => ({ state, more, too_many, results: rows.map(([name, nickname]) => ({ name, nickname })) })
    t.eq(openOne(res([['คนที่หนึ่ง ทดสอบ', 'ฝน']]), 'ฝน'), false, 'ชื่อเล่นตรงกับคนอื่น')
    t.eq(openOne(res([['คนที่หนึ่ง ทดสอบ', 'ฝน']]), 'คนที่หนึ่ง ทดสอบ'), true, 'ชื่อจริงเต็ม')
    t.eq(openOne(res([['คนที่หนึ่ง ทดสอบ', 'ฝน']]), ' คนที่หนึ่งทดสอบ '), true, 'ช่องว่างไม่มีผล')
    t.eq(openOne(res([['คนที่หนึ่ง ทดสอบ', null]]), 'คนที่หนึ่ง'), false, 'ชื่อบางส่วน')
    t.eq(openOne(res([['นายคนที่หนึ่ง ทดสอบ', null]]), 'คนที่หนึ่ง ทดสอบ'), true, 'คำนำหน้าในรายชื่อ')
    t.eq(openOne(res([['คุณคนที่หนึ่ง ทดสอบ และครอบครัว', null]]), 'คนที่หนึ่ง ทดสอบ'), true, 'คำนำหน้า + คำท้าย')
    t.eq(openOne(res([['คนที่หนึ่ง ทดสอบ +2', null]]), 'คุณคนที่หนึ่ง ทดสอบ'), true, 'แขกพิมพ์คำนำหน้าเอง')
    t.eq(openOne(res([['คนที่หนึ่ง ทดสอบ', null]], true), 'คนที่หนึ่ง ทดสอบ'), false, 'ยังมีผลอีก')
    t.eq(openOne(res([['คนที่หนึ่ง ทดสอบ', null], ['คนที่สอง ทดสอบ', null]]), 'คนที่หนึ่ง ทดสอบ'), false, '2 คน')
    t.eq(openOne(res([], false, false, 'closed'), 'คนที่หนึ่ง ทดสอบ'), false, 'ปิดอยู่')
    const g = t.readText('components/seating/guest/GuestApp.tsx')
    t.ok(/if \(explicit && key === lastKey\.current && prev && prev\.key === key && prev\.data\.state === 'ok' && Date\.now\(\) - prev\.at < REUSE_MS\) \{\r?\n\s+if \(openOne\(prev\.data, q\)\) showResult\(prev\.data\.results\[0\], true\)\r?\n\s+return/.test(g), 'กดค้นหาคำเดิมทันที = ไม่ส่งซ้ำ')
    const { REUSE_MS } = await t.load('components/seating/guest/GuestApp.tsx')
    t.eq(REUSE_MS, 10000, 'ใช้ผลเดิมได้ไม่เกิน 10 วินาที (เกินนั้นค้นใหม่ — เจ้าหน้าที่อาจเพิ่งย้ายโต๊ะ)')
    t.ok(/lastRes\.current = \{ key, data: r\.data, at: Date\.now\(\) \}/.test(g) && /lastRes\.current = null/.test(g), 'จำผลสำเร็จ / ล้างเมื่อพลาด')
    t.ok(/const q0 = lastQuery\.current\r?\n\s+const seq0 = searchSeq\.current\r?\n\s+const s = await searchPub\(slug, q0\)\r?\n\s+if \(seq0 !== searchSeq\.current\) return/.test(g), 'รีเฟรชไม่ทับผลของคำค้นใหม่')
    t.ok(/if \(explicit && openOne\(r\.data, q\)\) showResult/.test(g), 'ผลใหม่ใช้เงื่อนไขเดียวกัน')
    t.ok(/if \(mode !== 'party' && !lastQuery\.current && searchKey\(nm\)\.length >= 2 && nm\.length <= 60\) lastQuery\.current = nm/.test(g), 'ผลที่จำไว้ตรวจใหม่ได้')
  })

  t.test('หลุดออกจากระบบ ≠ ไม่มีสิทธิ์', async () => {
    const { thaiError } = await t.load('lib/format.ts')
    const lost = thaiError({ code: '42501', message: 'permission denied for function seat_checkin' })
    t.ok(lost.includes('หลุดออกจากระบบ') && lost.includes('รีเฟรช'), lost)
    t.eq(thaiError({ code: '42501', message: 'permission denied for table rental_items' }), 'ไม่มีสิทธิ์ทำรายการนี้', 'ตาราง = สิทธิ์จริง')
    t.eq(thaiError({ code: '42501', message: 'ไม่มีสิทธิ์จัดการงานนี้' }), 'ไม่มีสิทธิ์ทำรายการนี้', 'ข้อความไทยจากฐานข้อมูล')
    t.eq(thaiError({ code: 'P0001', message: 'งานนี้ปิดแล้ว' }), 'งานนี้ปิดแล้ว')
  })

  t.test('สแกน QR ระหว่างอัปเดต: ลองซ้ำ 5 ครั้งก่อนบอกว่าไม่พบ', () => {
    const o = t.readText('components/seating/onsite/OnsiteTab.tsx')
    t.ok(/const look = \(left: number\) =>/.test(o) && /void sync\(\)\.then\(\(\) => window\.setTimeout\(\(\) => look\(5\), 60\)\)/.test(o))
    t.ok(/const gen = \+\+scanGen\.current/.test(o) && /if \(gen !== scanGen\.current \|\| !scanningRef\.current\) return/.test(o), 'สแกนใหม่/ปิดกล้อง = เลิกหารอบก่อน')
    t.ok(/window\.setTimeout\(\(\) => \{ void sync\(\)\.then\(\(\) => window\.setTimeout\(\(\) => look\(left - 1\), 60\)\) \}, 1000\)/.test(o))
    t.eq((o.match(/ไม่พบแขกจาก QR นี้/g) ?? []).length, 1)
  })
}
